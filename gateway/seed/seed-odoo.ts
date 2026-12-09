/**
 * Loads the Norvik seed into the Odoo sandbox: npm run seed:odoo
 * Uses ODOO_SEED_API_KEY (administrator), never the gateway's own key.
 * Safe to re-run: records are matched by their Norvik reference and skipped if present.
 */
import { CallLog } from '../src/callLog.ts';
import { isAllowedHost, loadEnvFiles, readConfig } from '../src/config.ts';
import { OdooClient } from '../src/odoo/client.ts';
import { ALL_SEED_ORDERS as ORDERS, ALL_SEED_PRODUCTS as PRODUCTS, ALL_SEED_SUPPLIERS as SUPPLIERS, DUPLICATE_BILL } from './norvik-volume.ts';

type Row = Record<string, any>;

function isoDay(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function main() {
  loadEnvFiles();
  const config = readConfig();
  const seedKey = process.env.ODOO_SEED_API_KEY;
  if (!config.odoo.url || !seedKey) {
    throw new Error('ODOO_URL and ODOO_SEED_API_KEY are needed. Run npm run odoo:setup first.');
  }
  if (!isAllowedHost(config.odoo.url, config.sandboxHosts)) {
    throw new Error(`Refusing to seed ${config.odoo.url}: its host is not on SANDBOX_HOSTS. Seed data goes to sandboxes only.`);
  }
  const odoo = new OdooClient({
    url: config.odoo.url,
    db: config.odoo.db,
    apiKey: seedKey,
    sandboxHosts: config.sandboxHosts,
    log: new CallLog(),
    connectorId: 'odoo-seed',
    timeoutMs: 60_000,
  });

  // Countries
  const countryIds: Record<string, number> = {};
  for (const code of new Set(SUPPLIERS.map((s) => s.countryCode))) {
    const [c] = await odoo.searchRead<Row>('res.country', [['code', '=', code]], ['id']);
    countryIds[code] = c.id;
  }

  // Net 30 for every supplier, so approved bills fall due through the coming weeks.
  const [term] = await odoo.searchRead<Row>('account.payment.term', [['name', '=', '30 Days']], ['id']);

  // Suppliers and their (fictional) bank accounts
  const partnerIds: Record<string, number> = {};
  for (const s of SUPPLIERS) {
    const [found] = await odoo.searchRead<Row>('res.partner', [['ref', '=', s.ref]], ['id']);
    if (found) {
      partnerIds[s.ref] = found.id;
      continue;
    }
    const [id] = await odoo.create('res.partner', [{
      name: s.name, ref: s.ref, is_company: true, supplier_rank: 1,
      email: s.email, city: s.city, country_id: countryIds[s.countryCode],
      comment: 'Fictional supplier for the Norvik Technologies demo.',
      ...(term ? { property_supplier_payment_term_id: term.id } : {}),
    }]);
    await odoo.create('res.partner.bank', [{ partner_id: id, acc_number: s.bankAccount, allow_out_payment: true }]);
    partnerIds[s.ref] = id;
    console.log(`Supplier ${s.ref} ${s.name}`);
  }

  // Products, billed on received quantities, with contract prices per supplier
  const productIds: Record<string, number> = {};
  for (const p of PRODUCTS) {
    const [found] = await odoo.searchRead<Row>('product.product', [['default_code', '=', p.code]], ['id']);
    if (found) {
      productIds[p.code] = found.id;
      continue;
    }
    const [tmplId] = await odoo.create('product.template', [{
      name: p.name, default_code: p.code, type: 'consu', is_storable: true,
      purchase_ok: true, sale_ok: false, standard_price: p.standardPrice,
      purchase_method: 'receive',
      seller_ids: p.supplierRef
        ? [[0, 0, { partner_id: partnerIds[p.supplierRef], price: p.contractPrice, delay: p.leadDays }]]
        : [],
    }]);
    const [variant] = await odoo.searchRead<Row>('product.product', [['product_tmpl_id', '=', tmplId]], ['id']);
    productIds[p.code] = variant.id;
    console.log(`Product ${p.code}`);
  }

  // Purchase orders, receipts and bills
  const codeOf = (productId: number) => PRODUCTS.find((p) => productIds[p.code] === productId)!.code;
  const poIds: Record<string, number> = {};
  let n = 0;
  for (const o of ORDERS) {
    n += 1;
    const [found] = await odoo.searchRead<Row>('purchase.order', [['name', '=', o.name]], ['id']);
    if (found) {
      poIds[o.name] = found.id;
      continue;
    }
    const ordered = isoDay(o.daysAgo);
    const [poId] = await odoo.create('purchase.order', [{
      name: o.name,
      partner_id: partnerIds[o.supplierRef],
      ...(o.supplierQuoteRef ? { partner_ref: o.supplierQuoteRef } : {}),
      ...(o.origin ? { origin: o.origin } : {}),
      ...(term ? { payment_term_id: term.id } : {}),
      date_order: `${ordered} 09:00:00`,
      order_line: o.lines.map((l) => [0, 0, {
        product_id: productIds[l.code], product_qty: l.qty, price_unit: l.price,
        date_planned: `${isoDay(o.daysAgo - (o.planDays ?? 14))} 09:00:00`,
      }]),
    }]);
    poIds[o.name] = poId;
    if (o.confirm === false) {
      if (n % 20 === 0) console.log(`${n}/${ORDERS.length} ${o.name}`);
      continue;
    }
    await odoo.action('purchase.order', [poId], 'button_confirm');
    // Keep the order date the story gives (confirming stamps today).
    await odoo.write('purchase.order', [poId], { date_order: `${ordered} 09:00:00`, date_approve: `${ordered} 09:30:00` });

    if (o.received) {
      const pickings = await odoo.searchRead<Row>('stock.picking', [['purchase_id', '=', poId], ['state', 'not in', ['done', 'cancel']]], ['id']);
      for (const pk of pickings) {
        const moves = await odoo.searchRead<Row>('stock.move', [['picking_id', '=', pk.id]], ['id', 'product_id']);
        for (const m of moves) {
          await odoo.write('stock.move', [m.id], { quantity: o.received[codeOf(m.product_id[0])] ?? 0, picked: true });
        }
        // Partial receipts keep the rest open as a backorder.
        await odoo.action('stock.picking', [pk.id], 'button_validate', { skip_backorder: true });
        if (o.bill) {
          await odoo.write('stock.picking', [pk.id], { date_done: `${isoDay(o.bill.daysAgo + 2)} 11:00:00` });
        }
      }
    }

    if (o.bill) {
      let billId: number;
      if (o.received) {
        await odoo.action('purchase.order', [poId], 'action_create_invoice');
        const [bill] = await odoo.searchRead<Row>('account.move', [['invoice_origin', '=', o.name], ['move_type', '=', 'in_invoice']], ['id']);
        if (!bill) throw new Error(`No bill was created for ${o.name}`);
        billId = bill.id;
      } else {
        // The bill arrived before the goods: captured by hand against the order lines.
        billId = await manualBill(odoo, poId, o.name, partnerIds[o.supplierRef]);
      }
      const [bill] = await odoo.searchRead<Row>('account.move', [['id', '=', billId]], ['invoice_line_ids']);
      const lines = await odoo.searchRead<Row>('account.move.line', [['id', 'in', bill.invoice_line_ids], ['display_type', '=', 'product']], ['id', 'product_id']);
      const lineUpdates = lines.map((ln) => {
        const billed = o.bill!.lines.find((b) => b.code === codeOf(ln.product_id[0]))!;
        return [1, ln.id, { quantity: billed.qty, price_unit: billed.price }];
      });
      await odoo.write('account.move', [billId], {
        ref: o.bill.ref,
        invoice_date: isoDay(o.bill.daysAgo),
        date: isoDay(o.bill.daysAgo),
        narration: `Fictional supplier invoice for the Norvik demo. ${o.story}.`,
        invoice_line_ids: lineUpdates,
        ...(term ? { invoice_payment_term_id: term.id } : {}),
      });
      if (o.bill.status === 'posted' || o.bill.status === 'paid') {
        await odoo.action('account.move', [billId], 'action_post');
      }
      if (o.bill.status === 'paid') {
        const [wizard] = await odoo.call<number[]>('account.payment.register', 'create', {
          vals_list: [{ payment_date: isoDay(Math.max(o.bill.daysAgo - 30, 0)) }],
          context: { active_model: 'account.move', active_ids: [billId] },
        }, 'write');
        await odoo.call('account.payment.register', 'action_create_payments', { ids: [wizard] }, 'write');
      }
    }
    if (n % 20 === 0) console.log(`${n}/${ORDERS.length} ${o.name}`);
  }

  // The same invoice sent twice: a second draft carrying the ref of a bill already approved.
  const [dupFound] = await odoo.searchRead<Row>('account.move', [['ref', '=', DUPLICATE_BILL.ref], ['state', '=', 'draft']], ['id']);
  if (!dupFound) {
    const [po] = await odoo.searchRead<Row>('purchase.order', [['id', '=', poIds[DUPLICATE_BILL.sourcePo]]], ['partner_id']);
    const dupId = await manualBill(odoo, poIds[DUPLICATE_BILL.sourcePo], DUPLICATE_BILL.sourcePo, po.partner_id[0]);
    await odoo.write('account.move', [dupId], {
      ref: DUPLICATE_BILL.ref,
      invoice_date: isoDay(DUPLICATE_BILL.daysAgo),
      narration: 'Fictional supplier invoice for the Norvik demo. Sent a second time by the supplier.',
      ...(term ? { invoice_payment_term_id: term.id } : {}),
    });
    console.log(`Duplicate of ${DUPLICATE_BILL.ref} captured`);
  }
  console.log('Norvik seed loaded.');
}

/** A draft vendor bill built by hand from the order lines (no receipt needed). */
async function manualBill(odoo: OdooClient, poId: number, poName: string, partnerId: number): Promise<number> {
  const poLines = await odoo.searchRead<Row>('purchase.order.line', [['order_id', '=', poId]], ['id', 'product_id', 'product_qty', 'price_unit']);
  const [id] = await odoo.create('account.move', [{
    move_type: 'in_invoice',
    partner_id: partnerId,
    invoice_origin: poName,
    invoice_line_ids: poLines.map((l) => [0, 0, {
      product_id: l.product_id[0], quantity: l.product_qty, price_unit: l.price_unit, purchase_line_id: l.id,
    }]),
  }]);
  return id;
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
