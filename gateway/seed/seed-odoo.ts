/**
 * Loads the Norvik seed into the Odoo sandbox: npm run seed:odoo
 * Uses ODOO_SEED_API_KEY (administrator), never the gateway's own key.
 * Safe to re-run: records are matched by their Norvik reference and skipped if present.
 */
import { CallLog } from '../src/callLog.ts';
import { isAllowedHost, loadEnvFiles, readConfig } from '../src/config.ts';
import { OdooClient } from '../src/odoo/client.ts';
import { ORDERS, PRODUCTS, SUPPLIERS } from './norvik.ts';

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
      seller_ids: [[0, 0, { partner_id: partnerIds[p.supplierRef], price: p.contractPrice, delay: p.leadDays }]],
    }]);
    const [variant] = await odoo.searchRead<Row>('product.product', [['product_tmpl_id', '=', tmplId]], ['id']);
    productIds[p.code] = variant.id;
    console.log(`Product ${p.code}`);
  }

  // Purchase orders, receipts and draft bills
  for (const o of ORDERS) {
    const [found] = await odoo.searchRead<Row>('purchase.order', [['name', '=', o.name]], ['id']);
    if (found) {
      console.log(`${o.name} already present, skipped`);
      continue;
    }
    const ordered = isoDay(o.daysAgo);
    const [poId] = await odoo.create('purchase.order', [{
      name: o.name,
      partner_id: partnerIds[o.supplierRef],
      partner_ref: o.supplierQuoteRef,
      date_order: `${ordered} 09:00:00`,
      order_line: o.lines.map((l) => [0, 0, {
        product_id: productIds[l.code], product_qty: l.qty, price_unit: l.price,
        date_planned: `${isoDay(Math.max(o.daysAgo - 14, 0))} 09:00:00`,
      }]),
    }]);
    await odoo.action('purchase.order', [poId], 'button_confirm');

    if (o.received) {
      const pickings = await odoo.searchRead<Row>('stock.picking', [['purchase_id', '=', poId], ['state', 'not in', ['done', 'cancel']]], ['id']);
      for (const pk of pickings) {
        const moves = await odoo.searchRead<Row>('stock.move', [['picking_id', '=', pk.id]], ['id', 'product_id', 'product_uom_qty']);
        for (const m of moves) {
          const code = PRODUCTS.find((p) => productIds[p.code] === m.product_id[0])!.code;
          await odoo.write('stock.move', [m.id], { quantity: o.received[code] ?? 0, picked: true });
        }
        // Partial receipts keep the rest open as a backorder.
        await odoo.action('stock.picking', [pk.id], 'button_validate', { skip_backorder: true });
      }
    }

    if (o.bill) {
      await odoo.action('purchase.order', [poId], 'action_create_invoice');
      const [bill] = await odoo.searchRead<Row>('account.move', [['invoice_origin', '=', o.name], ['move_type', '=', 'in_invoice']], ['id', 'invoice_line_ids']);
      if (!bill) throw new Error(`No bill was created for ${o.name}`);
      const lines = await odoo.searchRead<Row>('account.move.line', [['id', 'in', bill.invoice_line_ids], ['display_type', '=', 'product']], ['id', 'product_id']);
      const lineUpdates = lines.map((ln) => {
        const code = PRODUCTS.find((p) => productIds[p.code] === ln.product_id[0])!.code;
        const billed = o.bill!.lines.find((b) => b.code === code)!;
        return [1, ln.id, { quantity: billed.qty, price_unit: billed.price }];
      });
      await odoo.write('account.move', [bill.id], {
        ref: o.bill.ref,
        invoice_date: isoDay(o.bill.daysAgo),
        narration: `Fictional supplier invoice for the Norvik demo. ${o.story}.`,
        invoice_line_ids: lineUpdates,
      });
    }
    console.log(`${o.name}: ${o.story}`);
  }
  console.log('Norvik seed loaded.');
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
