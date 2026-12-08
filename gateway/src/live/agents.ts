/**
 * The six digital employees. Each `run` reads real records from Odoo (and the outside
 * feeds in fixtures.ts), applies the policy, and either acts within policy (writing to
 * Odoo itself) or raises a case for a person. `decide` carries out a person's decision.
 * Decisions follow fixed rules, so every outcome can be checked against the evidence.
 */
import type { OdooClient } from '../odoo/client.ts';
import {
  AGENTS,
  BANK_CHANGE_REQUESTS,
  DOCK_SCANS,
  MAILBOX_INVOICES,
  MINUTES_BY_HAND,
  POLICY,
  PORTAL_SUBMISSIONS,
  REQUESTERS,
  ROLE_NAMES,
  SCREENING_LIST,
  SUPPLIER_SCORES,
  personById,
} from './fixtures.ts';
import type { LiveStore } from './store.ts';
import type { AgentId, AgentRun, Check, LiveCase, OdooRef, Person } from './types.ts';

type Row = Record<string, any>;

export const money = (n: number) =>
  `$${n.toLocaleString('en-US', { minimumFractionDigits: n % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}`;
const pct = (n: number) => `${n.toFixed(1)}%`;
const m2o = (v: unknown): [number, string] | null => (Array.isArray(v) ? (v as [number, string]) : null);
const today = () => new Date().toISOString().slice(0, 10);
const addDays = (iso: string, d: number) => {
  const t = new Date(`${iso}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + d);
  return t.toISOString().slice(0, 10);
};
const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);

export class AgentError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

export interface Ctx {
  odoo: OdooClient;
  store: LiveStore;
}

function agentActor(agentId: AgentId) {
  return { kind: 'agent' as const, id: agentId, name: AGENTS[agentId].name };
}

/** A note in the record's chatter, so the trail is visible inside Odoo too. */
async function note(odoo: OdooClient, model: string, id: number, text: string) {
  try {
    await odoo.call(model, 'message_post', { ids: [id], body: `<p>${esc(text)}</p>`, message_type: 'comment', subtype_xmlid: 'mail.mt_note' }, 'write');
  } catch {
    // A missing chatter note never blocks the work; the gateway's own audit has it.
  }
}

function baseCase(agentId: AgentId, extra: Partial<LiveCase>): Omit<LiveCase, 'id'> {
  return {
    agentId,
    kind: 'match',
    subjectKey: '',
    title: '',
    stageLine: '',
    status: 'To decide',
    tier: 'Recommends, person approves',
    summary: '',
    recommendation: '',
    checks: [],
    facts: [],
    records: [],
    createdAt: new Date().toISOString(),
    minutesReturned: 0,
    payload: {},
    ...extra,
  } as Omit<LiveCase, 'id'>;
}

function decider(roleId: string) {
  return { decidingRoleId: roleId, decidingRoleName: ROLE_NAMES[roleId] ?? roleId };
}

// ---------------------------------------------------------------------------
// Exceptions analyst: three-way match on draft bills

async function runExceptions(ctx: Ctx, run: AgentRun) {
  const { odoo, store } = ctx;
  const bills = await odoo.searchRead<Row>(
    'account.move',
    [['move_type', '=', 'in_invoice'], ['state', '=', 'draft']],
    ['id', 'name', 'ref', 'partner_id', 'invoice_date', 'amount_total', 'invoice_origin', 'invoice_line_ids'],
    { order: 'id asc' },
  );
  for (const bill of bills) {
    run.looked += 1;
    const key = `bill:${bill.id}`;
    if (store.hasSubject(key)) {
      run.skipped += 1;
      continue;
    }
    const partner = m2o(bill.partner_id);
    const lines = await odoo.searchRead<Row>(
      'account.move.line',
      [['id', 'in', bill.invoice_line_ids], ['display_type', '=', 'product']],
      ['id', 'product_id', 'quantity', 'price_unit', 'purchase_line_id', 'price_subtotal'],
    );
    const poLineIds = lines.map((l) => m2o(l.purchase_line_id)?.[0]).filter((x): x is number => Boolean(x));
    const poLines = poLineIds.length
      ? await odoo.searchRead<Row>('purchase.order.line', [['id', 'in', poLineIds]], ['id', 'order_id', 'product_qty', 'qty_received', 'price_unit', 'product_id'])
      : [];
    const dupes = bill.ref
      ? await odoo.searchRead<Row>(
          'account.move',
          [['move_type', '=', 'in_invoice'], ['partner_id', '=', partner?.[0] ?? 0], ['ref', '=', bill.ref], ['id', '!=', bill.id], ['state', '!=', 'cancel']],
          ['id', 'name', 'state', 'amount_total'],
        )
      : [];

    const checks: Check[] = [];
    let priceIssue = false;
    let qtyIssue = false;
    let noReceipt = false;
    const facts: { label: string; value: string }[] = [];
    const poRef = m2o(poLines[0]?.order_id);
    const linked = lines.every((l) => m2o(l.purchase_line_id));
    checks.push({ label: 'Bill links to a purchase order', result: linked ? 'pass' : 'fail', detail: linked ? `${bill.invoice_origin ?? poRef?.[1]}` : 'One or more lines have no order line' });

    for (const l of lines) {
      const pl = poLines.find((p) => p.id === m2o(l.purchase_line_id)?.[0]);
      if (!pl) continue;
      const product = m2o(l.product_id)?.[1] ?? 'Item';
      const diff = pl.price_unit ? ((l.price_unit - pl.price_unit) / pl.price_unit) * 100 : 0;
      const priceOk = Math.abs(diff) <= POLICY.priceTolerancePct;
      if (!priceOk) priceIssue = true;
      checks.push({
        label: 'Price matches the order',
        result: diff === 0 ? 'pass' : priceOk ? 'warn' : 'fail',
        detail: `${product}: billed ${money(l.price_unit)}, ordered at ${money(pl.price_unit)} (${diff >= 0 ? '+' : ''}${pct(diff)}; tolerance ${POLICY.priceTolerancePct}%)`,
      });
      if (pl.qty_received <= 0) noReceipt = true;
      const qtyOk = l.quantity <= pl.qty_received;
      if (!qtyOk) qtyIssue = true;
      checks.push({
        label: 'Quantity matches the goods receipt',
        result: qtyOk ? 'pass' : 'fail',
        detail: `Billed ${l.quantity.toLocaleString()}, received ${pl.qty_received.toLocaleString()} of ${pl.product_qty.toLocaleString()} ordered`,
      });
      facts.push({ label: 'Billed', value: `${l.quantity.toLocaleString()} × ${money(l.price_unit)}` });
      facts.push({ label: 'Ordered', value: `${pl.product_qty.toLocaleString()} × ${money(pl.price_unit)}` });
      facts.push({ label: 'Received', value: pl.qty_received.toLocaleString() });
    }
    const duplicate = dupes.length > 0;
    checks.push({
      label: 'Not a duplicate invoice',
      result: duplicate ? 'fail' : 'pass',
      detail: duplicate ? `Same supplier and invoice number as ${dupes.map((d) => `${d.name} (${d.state === 'posted' ? 'approved' : d.state})`).join(', ')}` : 'No other bill from this supplier carries this invoice number',
    });

    const records: OdooRef[] = [{ model: 'account.move', id: bill.id, label: `Bill ${bill.ref ?? bill.name}` }];
    if (poRef) records.push({ model: 'purchase.order', id: poRef[0], label: poRef[1] });
    const title = `${partner?.[1] ?? 'Supplier'} invoice ${bill.ref ?? ''}`.trim();
    const stageLine = `Pay 6.1 · ${poRef?.[1] ?? bill.invoice_origin ?? ''}`;

    if (linked && !priceIssue && !qtyIssue && !duplicate) {
      await odoo.action('account.move', [bill.id], 'action_post');
      await note(odoo, 'account.move', bill.id, `Approved by the Exceptions analyst (digital employee): order, receipt and bill agree within the ${POLICY.priceTolerancePct}% price tolerance.`);
      const c = store.addCase(baseCase('exceptions-analyst', {
        kind: 'match', subjectKey: key, title, stageLine, status: 'Done by agent', tier: 'Acts within policy',
        summary: 'Order, receipt and bill agree. Bill approved for payment.',
        recommendation: 'Approve the bill', checks, facts, amount: bill.amount_total, records,
        outcome: `Bill ${bill.ref} approved (posted) in Odoo`, minutesReturned: MINUTES_BY_HAND['match-clean'],
      }));
      store.audit({ actor: agentActor('exceptions-analyst'), action: 'Approved bill', caseId: c.id, detail: `${title}: three-way match passed; bill posted`, system: 'Odoo', records });
      run.doneByAgent += 1;
      continue;
    }

    let summary: string;
    let recommendation: string;
    let options: LiveCase['options'];
    let recommendedOptionId: string;
    if (duplicate) {
      summary = `This invoice number was already approved for ${partner?.[1]}. Paying it again would pay ${money(bill.amount_total)} twice.`;
      recommendation = 'Cancel the duplicate bill';
      options = [
        { id: 'cancel', label: 'Cancel the duplicate', effect: 'Cancels this draft bill in Odoo' },
        { id: 'post', label: 'Approve it anyway', effect: 'Posts the bill for payment' },
      ];
      recommendedOptionId = 'cancel';
    } else if (noReceipt) {
      summary = 'The bill arrived before the goods. Nothing has been received against the order yet.';
      recommendation = 'Hold the bill until the goods are received';
      options = [
        { id: 'hold', label: 'Hold until received', effect: 'Keeps the bill as a draft and leaves it out of payment runs' },
        { id: 'post', label: 'Approve and post', effect: 'Posts the bill for payment before receipt' },
      ];
      recommendedOptionId = 'hold';
    } else if (qtyIssue) {
      summary = 'The supplier billed for more than the dock received.';
      recommendation = 'Hold the bill and ask the supplier for a corrected invoice';
      options = [
        { id: 'hold', label: 'Hold and ask for a corrected invoice', effect: 'Keeps the bill as a draft, notes the request, leaves it out of payment runs' },
        { id: 'post', label: 'Approve and post as billed', effect: 'Posts the bill for the billed quantity' },
      ];
      recommendedOptionId = 'hold';
    } else {
      summary = `The billed price is above the order by more than the ${POLICY.priceTolerancePct}% tolerance.`;
      recommendation = 'Hold the bill and ask the supplier for a credit note';
      options = [
        { id: 'hold', label: 'Hold and ask for a credit note', effect: 'Keeps the bill as a draft, notes the request, leaves it out of payment runs' },
        { id: 'post', label: 'Accept the new price and post', effect: 'Posts the bill at the billed price' },
      ];
      recommendedOptionId = 'hold';
    }
    const c = store.addCase(baseCase('exceptions-analyst', {
      kind: 'match', subjectKey: key, title, stageLine, status: 'To decide', tier: 'Recommends, person approves',
      summary, recommendation, checks, facts, amount: bill.amount_total, records, options, recommendedOptionId,
      ...decider('ap-lead'), minutesReturned: MINUTES_BY_HAND['match-exception'], payload: { billId: bill.id },
    }));
    await note(odoo, 'account.move', bill.id, `Exceptions analyst (digital employee): ${summary} Sent to the AP lead with a recommendation: ${recommendation}.`);
    store.audit({ actor: agentActor('exceptions-analyst'), action: 'Raised exception', caseId: c.id, detail: `${title}: ${summary}`, system: 'Odoo', records });
    run.raised += 1;
  }
}

async function decideMatch(ctx: Ctx, c: LiveCase, option: string, person: Person): Promise<string> {
  const billId = c.payload.billId as number;
  if (option === 'post') {
    await ctx.odoo.action('account.move', [billId], 'action_post');
    await note(ctx.odoo, 'account.move', billId, `Approved by ${person.name} (${person.roleName}) in the Digital Workforce console.`);
    return 'Bill approved (posted) in Odoo';
  }
  if (option === 'cancel') {
    await ctx.odoo.action('account.move', [billId], 'button_cancel');
    await note(ctx.odoo, 'account.move', billId, `Cancelled as a duplicate by ${person.name} (${person.roleName}).`);
    return 'Duplicate bill cancelled in Odoo';
  }
  ctx.store.state.heldBillIds.push(billId);
  await note(ctx.odoo, 'account.move', billId, `On hold by ${person.name} (${person.roleName}): ${c.recommendation}.`);
  return 'Bill held as a draft in Odoo and left out of payment runs';
}

// ---------------------------------------------------------------------------
// Receiving & invoice clerk: dock scans become goods receipts; mailbox invoices become draft bills

async function findPo(odoo: OdooClient, name: string) {
  const [po] = await odoo.searchRead<Row>('purchase.order', [['name', '=', name]], ['id', 'name', 'partner_id', 'state', 'amount_total', 'order_line']);
  return po;
}

async function runReceiving(ctx: Ctx, run: AgentRun) {
  const { odoo, store } = ctx;
  for (const scan of DOCK_SCANS) {
    run.looked += 1;
    const key = `scan:${scan.id}`;
    if (store.hasSubject(key)) {
      run.skipped += 1;
      continue;
    }
    const po = await findPo(odoo, scan.po);
    if (!po) {
      run.skipped += 1;
      continue;
    }
    const [picking] = await odoo.searchRead<Row>('stock.picking', [['purchase_id', '=', po.id], ['state', 'not in', ['done', 'cancel']]], ['id', 'name']);
    if (!picking) {
      run.skipped += 1;
      continue;
    }
    const moves = await odoo.searchRead<Row>('stock.move', [['picking_id', '=', picking.id]], ['id', 'product_id', 'product_uom_qty']);
    const partner = m2o(po.partner_id)?.[1] ?? 'Supplier';
    const records: OdooRef[] = [
      { model: 'purchase.order', id: po.id, label: po.name },
      { model: 'stock.picking', id: picking.id, label: `Receipt ${picking.name}` },
    ];
    const lines = moves.map((m) => ({ id: m.id, product: m2o(m.product_id)?.[1] ?? 'Item', ordered: m.product_uom_qty, scanned: Math.round(m.product_uom_qty * scan.share) }));
    const checks: Check[] = lines.map((l) => ({
      label: 'Scanned quantity against the order',
      result: l.scanned === l.ordered ? 'pass' : l.scanned < l.ordered ? 'warn' : 'fail',
      detail: `${l.product}: scanned ${l.scanned.toLocaleString()} of ${l.ordered.toLocaleString()} ordered at ${scan.dock}`,
    }));
    const facts = lines.map((l) => ({ label: l.product, value: `${l.scanned.toLocaleString()} scanned / ${l.ordered.toLocaleString()} ordered` }));
    const over = lines.some((l) => l.scanned > l.ordered);
    if (over) {
      const c = store.addCase(baseCase('receiving-clerk', {
        kind: 'receipt', subjectKey: key, title: `Over-delivery from ${partner} on ${po.name}`, stageLine: `Receive 4.2 · ${po.name}`,
        status: 'To decide', tier: 'Recommends, person approves',
        summary: 'The dock scanned more than was ordered. Receiving it all would let the supplier bill for goods nobody asked for.',
        recommendation: 'Receive the ordered quantity and return the surplus', checks, facts, records,
        options: [
          { id: 'receive-ordered', label: 'Receive ordered quantity', effect: 'Posts a goods receipt for the ordered quantity in Odoo' },
          { id: 'receive-all', label: 'Receive everything scanned', effect: 'Posts a goods receipt for the full scanned quantity' },
        ],
        recommendedOptionId: 'receive-ordered', ...decider('receiving-clerk'), minutesReturned: MINUTES_BY_HAND.receipt,
        payload: { pickingId: picking.id, lines },
      }));
      store.audit({ actor: agentActor('receiving-clerk'), action: 'Raised over-delivery', caseId: c.id, detail: `${po.name}: scan above the ordered quantity`, system: 'Dock scanner', records });
      run.raised += 1;
      continue;
    }
    for (const l of lines) await odoo.write('stock.move', [l.id], { quantity: l.scanned, picked: true });
    await odoo.action('stock.picking', [picking.id], 'button_validate', { skip_backorder: false, picking_ids_not_to_backorder: [] });
    const short = lines.some((l) => l.scanned < l.ordered);
    await note(odoo, 'stock.picking', picking.id, `Goods receipt posted by the Receiving & invoice clerk (digital employee) from dock scan ${scan.id}.${short ? ' Short delivery: the rest stays open as a backorder.' : ''}`);
    const c = store.addCase(baseCase('receiving-clerk', {
      kind: 'receipt', subjectKey: key, title: `Goods received from ${partner} on ${po.name}`, stageLine: `Receive 4.2 · ${po.name}`,
      status: 'Done by agent', tier: 'Acts within policy',
      summary: short ? 'Short delivery received; the rest stays open as a backorder and the buyer is told.' : 'Full delivery received and posted.',
      recommendation: 'Post the goods receipt', checks, facts, records,
      outcome: short ? 'Partial goods receipt posted in Odoo, backorder kept open' : 'Goods receipt posted in Odoo',
      minutesReturned: MINUTES_BY_HAND.receipt,
    }));
    store.audit({ actor: agentActor('receiving-clerk'), action: 'Posted goods receipt', caseId: c.id, detail: `${po.name}: ${short ? 'partial' : 'full'} receipt from ${scan.id}`, system: 'Odoo', records });
    run.doneByAgent += 1;
  }

  for (const mail of MAILBOX_INVOICES) {
    run.looked += 1;
    const key = `mail:${mail.id}`;
    if (store.hasSubject(key)) {
      run.skipped += 1;
      continue;
    }
    const po = await findPo(odoo, mail.po);
    if (!po) {
      run.skipped += 1;
      continue;
    }
    const poLines = await odoo.searchRead<Row>('purchase.order.line', [['order_id', '=', po.id]], ['id', 'qty_received', 'price_unit', 'product_id']);
    if (!poLines.some((l) => l.qty_received > 0)) {
      run.skipped += 1; // waits until the goods are in
      continue;
    }
    await odoo.action('purchase.order', [po.id], 'action_create_invoice');
    const [bill] = await odoo.searchRead<Row>('account.move', [['invoice_origin', '=', po.name], ['move_type', '=', 'in_invoice'], ['state', '=', 'draft']], ['id', 'invoice_line_ids'], { order: 'id desc', limit: 1 });
    if (!bill) {
      run.skipped += 1;
      continue;
    }
    if (mail.priceFactor !== 1) {
      const lines = await odoo.searchRead<Row>('account.move.line', [['id', 'in', bill.invoice_line_ids], ['display_type', '=', 'product']], ['id', 'price_unit']);
      await odoo.write('account.move', [bill.id], { invoice_line_ids: lines.map((l) => [1, l.id, { price_unit: Math.round(l.price_unit * mail.priceFactor * 100) / 100 }]) });
    }
    await odoo.write('account.move', [bill.id], { ref: mail.ref, invoice_date: today(), narration: `Captured from AP mailbox email ${mail.id} (fictional).` });
    await note(odoo, 'account.move', bill.id, `Captured by the Receiving & invoice clerk (digital employee) from ${mail.id}. Waiting for the three-way match.`);
    const partner = m2o(po.partner_id)?.[1] ?? 'Supplier';
    const records: OdooRef[] = [{ model: 'account.move', id: bill.id, label: `Bill ${mail.ref}` }, { model: 'purchase.order', id: po.id, label: po.name }];
    const c = store.addCase(baseCase('receiving-clerk', {
      kind: 'invoice-capture', subjectKey: key, title: `Invoice ${mail.ref} captured for ${partner}`, stageLine: `Invoice 5.1 · ${po.name}`,
      status: 'Done by agent', tier: 'Acts within policy', summary: 'Supplier invoice read from the AP mailbox and entered as a draft bill against its order.',
      recommendation: 'Capture the invoice', checks: [{ label: 'Order found and goods received', result: 'pass', detail: po.name }], records,
      outcome: `Draft bill ${mail.ref} created in Odoo, ready for the match`, minutesReturned: MINUTES_BY_HAND['invoice-capture'],
    }));
    store.audit({ actor: agentActor('receiving-clerk'), action: 'Captured invoice', caseId: c.id, detail: `${mail.ref} for ${po.name}`, system: 'AP mailbox', records });
    run.doneByAgent += 1;
  }
}

async function decideReceipt(ctx: Ctx, c: LiveCase, option: string, person: Person): Promise<string> {
  const pickingId = c.payload.pickingId as number;
  const lines = c.payload.lines as { id: number; ordered: number; scanned: number }[];
  for (const l of lines) {
    await ctx.odoo.write('stock.move', [l.id], { quantity: option === 'receive-all' ? l.scanned : Math.min(l.scanned, l.ordered), picked: true });
  }
  await ctx.odoo.action('stock.picking', [pickingId], 'button_validate', { skip_backorder: true });
  await note(ctx.odoo, 'stock.picking', pickingId, `Receipt confirmed by ${person.name} (${person.roleName}): ${option === 'receive-all' ? 'full scanned quantity' : 'ordered quantity; surplus to be returned'}.`);
  return option === 'receive-all' ? 'Goods receipt posted for everything scanned' : 'Goods receipt posted for the ordered quantity; surplus marked for return';
}

// ---------------------------------------------------------------------------
// Onboarding specialist: supplier portal submissions

async function runOnboarding(ctx: Ctx, run: AgentRun) {
  const { odoo, store } = ctx;
  for (const s of PORTAL_SUBMISSIONS) {
    run.looked += 1;
    const key = `portal:${s.id}`;
    if (store.hasSubject(key)) {
      run.skipped += 1;
      continue;
    }
    const firstWord = s.name.split(/\s+/)[0];
    const similar = await odoo.searchRead<Row>('res.partner', [['name', 'ilike', firstWord], ['supplier_rank', '>', 0]], ['id', 'name']);
    const sameBank = await odoo.searchRead<Row>('res.partner.bank', [['acc_number', '=', s.bankAccount]], ['id', 'partner_id']);
    const hit = SCREENING_LIST.find((x) => x.name.toLowerCase() === s.name.toLowerCase());
    const missing = Object.entries(s.documents).filter(([, ok]) => !ok).map(([k]) => ({ taxForm: 'tax form', bankLetter: 'bank letter', insurance: 'insurance certificate', codeOfConduct: 'signed supplier code of conduct' })[k as keyof typeof s.documents]);
    const checks: Check[] = [
      { label: 'Restricted parties screening', result: hit ? 'fail' : 'pass', detail: hit ? `Match: ${hit.name} on the ${hit.list} since ${hit.since}` : 'No match on the screening list' },
      { label: 'Not already a supplier', result: similar.length ? 'warn' : 'pass', detail: similar.length ? `Similar names: ${similar.map((x) => x.name).join(', ')}` : 'No similar supplier in Odoo' },
      { label: 'Bank account not used by another supplier', result: sameBank.length ? 'fail' : 'pass', detail: sameBank.length ? `Already on ${m2o(sameBank[0].partner_id)?.[1]}` : `${s.bankAccount} is new` },
      { label: 'Documents complete', result: missing.length ? 'fail' : 'pass', detail: missing.length ? `Missing: ${missing.join(', ')}` : 'Tax form, bank letter, insurance and code of conduct received' },
      { label: 'Tax ID format', result: /^[A-Z]{2}-[0-9A-Z]{6,}$/.test(s.taxId) ? 'pass' : 'fail', detail: s.taxId },
    ];
    const requester = personById(s.requestedBy);
    const facts = [
      { label: 'Country', value: `${s.city}, ${s.countryCode}` },
      { label: 'Category', value: s.category },
      { label: 'Requested by', value: requester?.name ?? s.requestedBy },
      { label: 'Why', value: s.reason },
    ];
    const common = {
      kind: 'onboarding' as const, subjectKey: key, title: `New supplier: ${s.name}`, stageLine: `Source 2.7 · ${s.id}`, checks, facts,
      requestedBy: requester ? { personId: requester.personId, name: requester.name } : undefined, payload: { submissionId: s.id },
    };
    if (hit) {
      const c = store.addCase(baseCase('onboarding-specialist', {
        ...common, status: 'To decide', tier: 'People decide',
        summary: `${s.name} matches the restricted parties list. Nothing is created in the ERP.`,
        recommendation: 'Reject the supplier and tell the requester',
        options: [
          { id: 'reject', label: 'Reject the supplier', effect: 'Closes the request; nothing is created in Odoo' },
          { id: 'approve', label: 'Approve anyway', effect: 'Creates the vendor and bank account in Odoo' },
        ],
        recommendedOptionId: 'reject', ...decider('supplier-master-lead'), minutesReturned: MINUTES_BY_HAND.onboarding,
      }));
      store.audit({ actor: agentActor('onboarding-specialist'), action: 'Screening match', caseId: c.id, detail: `${s.name}: restricted parties match`, system: 'Screening' });
      run.raised += 1;
    } else if (missing.length) {
      const c = store.addCase(baseCase('onboarding-specialist', {
        ...common, status: 'Waiting on supplier', tier: 'Acts within policy',
        summary: `Screening is clear. The supplier still owes: ${missing.join(', ')}. The request for them went out through the portal.`,
        recommendation: 'Chase the missing documents', outcome: `Document request sent to ${s.email}`,
        minutesReturned: MINUTES_BY_HAND['onboarding-chase'],
      }));
      store.audit({ actor: agentActor('onboarding-specialist'), action: 'Requested documents', caseId: c.id, detail: `${s.name}: asked for ${missing.join(', ')}`, system: 'Supplier portal' });
      run.doneByAgent += 1;
    } else {
      const c = store.addCase(baseCase('onboarding-specialist', {
        ...common, status: 'To decide', tier: 'Recommends, person approves',
        summary: 'Screening is clear, documents are complete and the bank account is new. Ready to create in the ERP.',
        recommendation: 'Approve and create the vendor in Odoo',
        options: [
          { id: 'approve', label: 'Approve and create the vendor', effect: 'Creates the vendor, its bank account and Net 30 terms in Odoo' },
          { id: 'reject', label: 'Reject', effect: 'Closes the request; nothing is created in Odoo' },
        ],
        recommendedOptionId: 'approve', ...decider('supplier-master-lead'), minutesReturned: MINUTES_BY_HAND.onboarding,
      }));
      store.audit({ actor: agentActor('onboarding-specialist'), action: 'Prepared vendor', caseId: c.id, detail: `${s.name}: all checks passed, waiting for the supplier master lead`, system: 'Supplier portal' });
      run.raised += 1;
    }
  }
}

async function decideOnboarding(ctx: Ctx, c: LiveCase, option: string, person: Person): Promise<string> {
  if (option !== 'approve') return 'Request closed; nothing created in Odoo';
  const s = PORTAL_SUBMISSIONS.find((x) => x.id === c.payload.submissionId)!;
  const { odoo } = ctx;
  const [country] = await odoo.searchRead<Row>('res.country', [['code', '=', s.countryCode]], ['id']);
  const [term] = await odoo.searchRead<Row>('account.payment.term', [['name', 'ilike', '30 Days']], ['id']);
  const count = await odoo.searchCount('res.partner', [['ref', '=like', 'SUP-%']]);
  const ref = `SUP-${2001 + count}`;
  const [partnerId] = await odoo.create('res.partner', [{
    name: s.name, ref, is_company: true, supplier_rank: 1, email: s.email, city: s.city,
    country_id: country?.id, vat: s.taxId,
    comment: `Onboarded through the Digital Workforce (${s.id}). Approved by ${person.name}. Fictional supplier.`,
    ...(term ? { property_supplier_payment_term_id: term.id } : {}),
  }]);
  await odoo.create('res.partner.bank', [{ partner_id: partnerId, acc_number: s.bankAccount, allow_out_payment: true }]);
  await note(odoo, 'res.partner', partnerId, `Created by the Onboarding specialist (digital employee) after approval by ${person.name} (${person.roleName}).`);
  c.records.push({ model: 'res.partner', id: partnerId, label: `${s.name} (${ref})` });
  return `Vendor ${ref} ${s.name} created in Odoo with its bank account and Net 30 terms`;
}

// ---------------------------------------------------------------------------
// Buying assistant: purchase requests (draft quotations from REQ-*)

async function runBuying(ctx: Ctx, run: AgentRun) {
  const { odoo, store } = ctx;
  const reqs = await odoo.searchRead<Row>('purchase.order', [['state', '=', 'draft'], ['origin', '=like', 'REQ-%']], ['id', 'name', 'partner_id', 'amount_total', 'order_line', 'origin'], { order: 'id asc' });
  for (const po of reqs) {
    run.looked += 1;
    const key = `req:${po.id}`;
    if (store.hasSubject(key)) {
      run.skipped += 1;
      continue;
    }
    const [line] = await odoo.searchRead<Row>('purchase.order.line', [['order_id', '=', po.id]], ['id', 'product_id', 'product_qty', 'price_unit']);
    const [product] = await odoo.searchRead<Row>('product.product', [['id', '=', m2o(line.product_id)![0]]], ['id', 'product_tmpl_id', 'default_code', 'name']);
    const sellers = await odoo.searchRead<Row>('product.supplierinfo', [['product_tmpl_id', '=', m2o(product.product_tmpl_id)![0]]], ['partner_id', 'price', 'delay']);
    const contract = sellers[0];
    const partner = m2o(po.partner_id)!;
    const onContract = Boolean(contract && m2o(contract.partner_id)?.[0] === partner[0]);
    const priceOk = Boolean(contract && line.price_unit <= contract.price);
    const withinLimit = po.amount_total <= POLICY.buyerLimitUsd;
    const requester = personById(REQUESTERS[po.origin] ?? '');
    const checks: Check[] = [
      { label: 'Contract supplier', result: onContract ? 'pass' : 'fail', detail: onContract ? `${partner[1]} holds the contract for ${product.default_code}` : `${partner[1]} has no contract; ${contract ? `${m2o(contract.partner_id)?.[1]} holds it at ${money(contract.price)}` : 'no contract exists'}` },
      { label: 'Price at or below contract', result: priceOk ? 'pass' : 'fail', detail: `${money(line.price_unit)} requested${contract ? `, contract ${money(contract.price)}` : ''}` },
      { label: `Within the buyer limit (${money(POLICY.buyerLimitUsd)})`, result: withinLimit ? 'pass' : 'warn', detail: money(po.amount_total) },
    ];
    const facts = [
      { label: 'Item', value: `${product.default_code} ${product.name}` },
      { label: 'Quantity', value: line.product_qty.toLocaleString() },
      { label: 'Requested by', value: requester?.name ?? 'Requester' },
    ];
    const records: OdooRef[] = [{ model: 'purchase.order', id: po.id, label: `${po.name} (request)` }];
    const common = {
      kind: 'purchase-request' as const, subjectKey: key, title: `Purchase request ${po.name}: ${product.name}`, stageLine: `Order 3.2 · ${po.name}`,
      checks, facts, amount: po.amount_total, records, minutesReturned: MINUTES_BY_HAND['purchase-request'],
      requestedBy: requester ? { personId: requester.personId, name: requester.name } : undefined,
      payload: { poId: po.id, lineId: line.id, contractPartnerId: contract ? m2o(contract.partner_id)?.[0] : null, contractPrice: contract?.price ?? null },
    };
    if (onContract && priceOk && withinLimit) {
      await odoo.action('purchase.order', [po.id], 'button_confirm');
      await note(odoo, 'purchase.order', po.id, `Confirmed by the Buying assistant (digital employee): contract supplier, contract price, within the ${money(POLICY.buyerLimitUsd)} buyer limit.`);
      const c = store.addCase(baseCase('buying-assistant', {
        ...common, status: 'Done by agent', tier: 'Acts within policy', summary: 'Contract supplier at contract price, inside the buyer limit. Order confirmed and sent.',
        recommendation: 'Confirm the purchase order', outcome: `Purchase order ${po.name} confirmed in Odoo`,
      }));
      store.audit({ actor: agentActor('buying-assistant'), action: 'Confirmed purchase order', caseId: c.id, detail: `${po.name} ${money(po.amount_total)}`, system: 'Odoo', records });
      run.doneByAgent += 1;
    } else if (!onContract && contract) {
      const saving = (line.price_unit - contract.price) * line.product_qty;
      const c = store.addCase(baseCase('buying-assistant', {
        ...common, status: 'To decide', tier: 'Recommends, person approves',
        summary: `The request names ${partner[1]}, which has no contract. ${m2o(contract.partner_id)?.[1]} holds the contract at ${money(contract.price)}, saving ${money(Math.round(saving))}.`,
        recommendation: `Switch to ${m2o(contract.partner_id)?.[1]} at the contract price and confirm`,
        options: [
          { id: 'switch', label: 'Switch to the contract supplier', effect: `Changes the supplier and price, then confirms the order in Odoo` },
          { id: 'confirm', label: 'Keep the requested supplier', effect: 'Confirms the order as requested' },
          { id: 'reject', label: 'Reject the request', effect: 'Cancels the request in Odoo' },
        ],
        recommendedOptionId: 'switch', ...decider('procurement-operations-lead'),
      }));
      store.audit({ actor: agentActor('buying-assistant'), action: 'Recommended contract supplier', caseId: c.id, detail: `${po.name}: off-contract supplier`, system: 'Odoo', records });
      run.raised += 1;
    } else {
      const c = store.addCase(baseCase('buying-assistant', {
        ...common, status: 'To decide', tier: 'Recommends, person approves',
        summary: `On contract and at contract price, but ${money(po.amount_total)} is above the ${money(POLICY.buyerLimitUsd)} buyer limit.`,
        recommendation: 'Approve and confirm the purchase order',
        options: [
          { id: 'confirm', label: 'Approve and confirm', effect: 'Confirms the order in Odoo' },
          { id: 'reject', label: 'Reject the request', effect: 'Cancels the request in Odoo' },
        ],
        recommendedOptionId: 'confirm', ...decider('procurement-operations-lead'),
      }));
      store.audit({ actor: agentActor('buying-assistant'), action: 'Sent for approval', caseId: c.id, detail: `${po.name}: above the buyer limit`, system: 'Odoo', records });
      run.raised += 1;
    }
  }
}

async function decideBuying(ctx: Ctx, c: LiveCase, option: string, person: Person): Promise<string> {
  const poId = c.payload.poId as number;
  const { odoo } = ctx;
  if (option === 'reject') {
    await odoo.action('purchase.order', [poId], 'button_cancel');
    await note(odoo, 'purchase.order', poId, `Rejected by ${person.name} (${person.roleName}).`);
    return 'Request cancelled in Odoo';
  }
  if (option === 'switch') {
    await odoo.write('purchase.order', [poId], {
      partner_id: c.payload.contractPartnerId,
      order_line: [[1, c.payload.lineId, { price_unit: c.payload.contractPrice }]],
    });
  }
  await odoo.action('purchase.order', [poId], 'button_confirm');
  await note(odoo, 'purchase.order', poId, `Approved by ${person.name} (${person.roleName}) and confirmed by the Buying assistant.`);
  return option === 'switch' ? 'Supplier switched to the contract supplier; purchase order confirmed in Odoo' : 'Purchase order confirmed in Odoo';
}

// ---------------------------------------------------------------------------
// Sourcing analyst: quotes grouped by sourcing event (origin SRC-*)

async function runSourcing(ctx: Ctx, run: AgentRun) {
  const { odoo, store } = ctx;
  const quotes = await odoo.searchRead<Row>('purchase.order', [['state', '=', 'draft'], ['origin', '=like', 'SRC-%']], ['id', 'name', 'partner_id', 'amount_total', 'origin', 'date_order'], { order: 'id asc' });
  const events = new Map<string, Row[]>();
  for (const q of quotes) events.set(q.origin, [...(events.get(q.origin) ?? []), q]);
  for (const [origin, qs] of events) {
    run.looked += 1;
    const key = `src:${origin}`;
    if (store.hasSubject(key)) {
      run.skipped += 1;
      continue;
    }
    const scored = [];
    for (const q of qs) {
      const [line] = await odoo.searchRead<Row>('purchase.order.line', [['order_id', '=', q.id]], ['product_id', 'product_qty', 'price_unit', 'date_planned']);
      const [partner] = await odoo.searchRead<Row>('res.partner', [['id', '=', m2o(q.partner_id)![0]]], ['ref', 'name']);
      const lead = Math.max(1, Math.round((Date.parse(line.date_planned) - Date.parse(q.date_order)) / 86_400_000));
      const sc = SUPPLIER_SCORES[partner.ref] ?? { onTimePct: 85, qualityPct: 95 };
      scored.push({ q, line, partner, lead, sc });
    }
    const minPrice = Math.min(...scored.map((s) => s.line.price_unit));
    const minLead = Math.min(...scored.map((s) => s.lead));
    const w = POLICY.sourcingWeights;
    for (const s of scored as any[]) {
      s.score = Math.round(100 * (w.price * (minPrice / s.line.price_unit) + w.leadTime * (minLead / s.lead) + w.supplierScore * ((s.sc.onTimePct + s.sc.qualityPct) / 200)));
    }
    scored.sort((a: any, b: any) => b.score - a.score);
    const best = scored[0] as any;
    const cheapest = [...scored].sort((a, b) => a.line.price_unit - b.line.price_unit)[0] as any;
    const product = m2o(best.line.product_id)?.[1] ?? 'Item';
    const checks: Check[] = scored.map((s: any, i) => ({
      label: `${i === 0 ? 'Recommended: ' : ''}${s.partner.name}`,
      result: i === 0 ? 'pass' : 'warn',
      detail: `${money(s.line.price_unit)} each, ${s.lead} days lead time, ${s.sc.onTimePct}% on time, ${s.sc.qualityPct}% quality · score ${s.score}`,
    }));
    const why = best === cheapest
      ? 'It is the lowest price and scores best overall.'
      : `${cheapest.partner.name} is ${money(best.line.price_unit - cheapest.line.price_unit)} cheaper per unit, but quotes ${cheapest.lead} days and delivers on time ${cheapest.sc.onTimePct}% of the time. ${best.partner.name} delivers in ${best.lead} days.`;
    const c = store.addCase(baseCase('sourcing-analyst', {
      kind: 'sourcing-award', subjectKey: key, title: `Award ${origin}: ${product}`, stageLine: `Source 2.4 · ${origin}`,
      status: 'To decide', tier: 'Recommends, person approves',
      summary: `${scored.length} quotes compared on price (${w.price * 100}%), lead time (${w.leadTime * 100}%) and supplier record (${w.supplierScore * 100}%). ${why}`,
      recommendation: `Award to ${best.partner.name} at ${money(best.line.price_unit)} each`,
      checks, facts: [{ label: 'Quantity', value: best.line.product_qty.toLocaleString() }, { label: 'Award value', value: money(best.q.amount_total) }],
      amount: best.q.amount_total,
      records: scored.map((s: any) => ({ model: 'purchase.order', id: s.q.id, label: `${s.q.name} · ${s.partner.name}` })),
      options: [
        ...scored.map((s: any, i: number) => ({ id: `award:${s.q.id}`, label: `Award to ${s.partner.name}${i === 0 ? ' (recommended)' : ''}`, effect: `Confirms ${s.q.name} and cancels the other quotes in Odoo` })),
      ],
      recommendedOptionId: `award:${best.q.id}`, ...decider('category-manager'), minutesReturned: MINUTES_BY_HAND['sourcing-award'],
      payload: { quoteIds: scored.map((s: any) => s.q.id) },
    }));
    store.audit({ actor: agentActor('sourcing-analyst'), action: 'Recommended award', caseId: c.id, detail: `${origin}: ${best.partner.name}`, system: 'Odoo', records: c.records });
    run.raised += 1;
  }
}

async function decideSourcing(ctx: Ctx, c: LiveCase, option: string, person: Person): Promise<string> {
  const winner = Number(option.split(':')[1]);
  const ids = c.payload.quoteIds as number[];
  if (!ids.includes(winner)) throw new AgentError('That quote is not part of this award.');
  const { odoo } = ctx;
  await odoo.action('purchase.order', [winner], 'button_confirm');
  await note(odoo, 'purchase.order', winner, `Awarded by ${person.name} (${person.roleName}) on the Sourcing analyst's recommendation.`);
  for (const id of ids.filter((x) => x !== winner)) {
    await odoo.action('purchase.order', [id], 'button_cancel');
    await note(odoo, 'purchase.order', id, `Not awarded. Decision by ${person.name}.`);
  }
  const label = c.records.find((r) => r.id === winner)?.label ?? String(winner);
  return `Awarded: ${label} confirmed in Odoo; ${ids.length - 1} other quotes cancelled`;
}

// ---------------------------------------------------------------------------
// Payments & close analyst: bank detail changes and the payment run

async function pendingBankChangeSupplierIds(ctx: Ctx): Promise<number[]> {
  return ctx.store.state.cases
    .filter((c) => c.kind === 'bank-change' && c.status === 'To decide')
    .map((c) => c.payload.partnerId as number);
}

async function runPayments(ctx: Ctx, run: AgentRun) {
  const { odoo, store } = ctx;
  for (const r of BANK_CHANGE_REQUESTS) {
    run.looked += 1;
    const key = `bank:${r.id}`;
    if (store.hasSubject(key)) {
      run.skipped += 1;
      continue;
    }
    const [partner] = await odoo.searchRead<Row>('res.partner', [['ref', '=', r.supplierRef]], ['id', 'name', 'email', 'bank_ids']);
    if (!partner) {
      run.skipped += 1;
      continue;
    }
    const banks = partner.bank_ids?.length ? await odoo.searchRead<Row>('res.partner.bank', [['id', 'in', partner.bank_ids]], ['acc_number']) : [];
    const domainOnFile = String(partner.email ?? '').split('@')[1] ?? '';
    const domainOk = r.receivedFrom.endsWith(`@${domainOnFile}`);
    const used = await odoo.searchRead<Row>('res.partner.bank', [['acc_number', '=', r.newAccount]], ['partner_id']);
    const due = await odoo.searchRead<Row>('account.move', [['move_type', '=', 'in_invoice'], ['state', '=', 'posted'], ['payment_state', 'in', ['not_paid', 'partial']], ['partner_id', '=', partner.id]], ['amount_residual']);
    const exposure = Math.round(due.reduce((s, b) => s + b.amount_residual, 0) * 100) / 100;
    const countryMoved = Boolean(banks[0] && banks[0].acc_number.split('-')[1] !== r.newAccount.split('-')[1]);
    const signals = [
      !domainOk && 'the email comes from a look-alike domain',
      !r.callbackVerified && 'nobody has called the supplier back on a known number',
      used.length > 0 && 'the new account belongs to another supplier',
      countryMoved && 'the account moves to another country',
    ].filter((x): x is string => Boolean(x));
    const checks: Check[] = [
      { label: 'Sender matches the supplier record', result: domainOk ? 'pass' : 'fail', detail: `From ${r.receivedFrom}; supplier record uses @${domainOnFile}` },
      { label: 'Call-back to a known contact', result: r.callbackVerified ? 'pass' : 'fail', detail: r.callbackVerified ? 'Confirmed by phone to the number on file' : 'Not yet done' },
      { label: 'New account not used by another supplier', result: used.length ? 'fail' : 'pass', detail: r.newAccount },
      { label: 'Same country as the current account', result: countryMoved ? 'fail' : 'pass', detail: `Current ${banks[0]?.acc_number ?? 'none'} → new ${r.newAccount}` },
    ];
    const risky = signals.length > 0;
    const records: OdooRef[] = [{ model: 'res.partner', id: partner.id, label: partner.name }];
    const c = store.addCase(baseCase('payments-analyst', {
      kind: 'bank-change', subjectKey: key, title: `Bank detail change for ${partner.name}`, stageLine: `Pay 6.3 · ${r.id}`,
      status: 'To decide', tier: 'People decide',
      summary: risky
        ? `Signs of payment fraud: ${signals.join(', ')}. ${money(exposure)} of approved bills would go to the new account. Payments to this supplier are held until a person decides.`
        : 'All checks passed, including a call-back to a known contact.',
      recommendation: risky ? 'Reject the change and keep paying the account on file' : 'Approve the new bank account',
      checks, facts: [{ label: 'Received', value: `${r.receivedAt} via ${r.channel}` }, { label: 'Approved bills at stake', value: money(exposure) }],
      amount: exposure, records,
      options: [
        { id: 'reject', label: 'Reject the change', effect: 'Keeps the account on file; payments resume' },
        { id: 'approve', label: 'Approve the new account', effect: 'Adds the new account in Odoo and archives the old one' },
      ],
      recommendedOptionId: risky ? 'reject' : 'approve', ...decider('controller'), minutesReturned: MINUTES_BY_HAND['bank-change'],
      payload: { partnerId: partner.id, requestId: r.id, oldBankIds: partner.bank_ids ?? [] },
    }));
    await note(odoo, 'res.partner', partner.id, `Payments & close analyst (digital employee): bank change ${r.id} received${risky ? ' with fraud signals; payments held until the controller decides' : ''}.`);
    store.audit({ actor: agentActor('payments-analyst'), action: risky ? 'Held payments: suspicious bank change' : 'Bank change ready for approval', caseId: c.id, detail: `${partner.name}: ${r.id}`, system: 'Odoo', records });
    run.raised += 1;
  }

  // The payment run: one open proposal at a time.
  run.looked += 1;
  if (store.state.cases.some((c) => c.kind === 'payment-run' && c.status === 'To decide')) {
    run.skipped += 1;
    return;
  }
  const horizon = addDays(today(), POLICY.paymentHorizonDays);
  const bills = await odoo.searchRead<Row>(
    'account.move',
    [['move_type', '=', 'in_invoice'], ['state', '=', 'posted'], ['payment_state', 'in', ['not_paid', 'partial']], ['invoice_date_due', '<=', horizon]],
    ['id', 'name', 'ref', 'partner_id', 'invoice_date_due', 'amount_residual'],
    { order: 'invoice_date_due asc' },
  );
  const blocked = new Set(await pendingBankChangeSupplierIds(ctx));
  const held = new Set(store.state.heldBillIds);
  const include = bills.filter((b) => !blocked.has(m2o(b.partner_id)![0]) && !held.has(b.id));
  const excluded = bills.filter((b) => blocked.has(m2o(b.partner_id)![0]) || held.has(b.id));
  if (include.length === 0) {
    run.skipped += 1;
    return;
  }
  const total = Math.round(include.reduce((s, b) => s + b.amount_residual, 0) * 100) / 100;
  const suppliers = new Set(include.map((b) => m2o(b.partner_id)![0]));
  const overdue = include.filter((b) => b.invoice_date_due < today());
  const runNo = store.state.cases.filter((c) => c.kind === 'payment-run').length + 1;
  const c = store.addCase(baseCase('payments-analyst', {
    kind: 'payment-run', subjectKey: `run:${today()}:${runNo}`, title: `Payment run ${today()}: ${include.length} ${include.length === 1 ? 'bill' : 'bills'}, ${money(Math.round(total))}`, stageLine: `Pay 6.4 · RUN-${today().replaceAll('-', '')}-${runNo}`,
    status: 'To decide', tier: 'People decide',
    summary: `${include.length} approved ${include.length === 1 ? 'bill' : 'bills'} to ${suppliers.size} ${suppliers.size === 1 ? 'supplier' : 'suppliers'} due by ${horizon}${overdue.length ? `, ${overdue.length} already overdue` : ''}. ${excluded.length ? `${excluded.length} left out: held bills or a supplier with an open bank change.` : 'Nothing left out.'}`,
    recommendation: 'Release the payment run',
    checks: [
      { label: 'Every bill approved by the match', result: 'pass', detail: `${include.length} posted bills` },
      { label: 'No supplier with an open bank change', result: excluded.some((b) => blocked.has(m2o(b.partner_id)![0])) ? 'warn' : 'pass', detail: excluded.filter((b) => blocked.has(m2o(b.partner_id)![0])).map((b) => `${m2o(b.partner_id)![1]} ${b.ref ?? b.name} held`).join('; ') || 'None' },
      { label: 'No held bills', result: excluded.some((b) => held.has(b.id)) ? 'warn' : 'pass', detail: `${excluded.filter((b) => held.has(b.id)).length} held bills left out` },
    ],
    facts: [
      { label: 'Total', value: money(Math.round(total * 100) / 100) },
      { label: 'Bills', value: String(include.length) },
      { label: 'Suppliers', value: String(suppliers.size) },
      { label: 'Overdue in run', value: String(overdue.length) },
    ],
    amount: total,
    records: include.slice(0, 12).map((b) => ({ model: 'account.move', id: b.id, label: `${m2o(b.partner_id)![1]} ${b.ref ?? b.name}` })),
    options: [
      { id: 'release', label: 'Release the payment run', effect: `Registers ${include.length} ${include.length === 1 ? 'payment' : 'payments'} in Odoo` },
      { id: 'reject', label: 'Do not release', effect: 'Nothing is paid; the bills stay approved' },
    ],
    recommendedOptionId: 'release', ...decider('controller'), minutesReturned: MINUTES_BY_HAND['payment-run'],
    payload: { billIds: include.map((b) => b.id) },
  }));
  store.audit({ actor: agentActor('payments-analyst'), action: 'Proposed payment run', caseId: c.id, detail: `${include.length} bills, ${money(Math.round(total))}`, system: 'Odoo', records: c.records });
  run.raised += 1;
}

async function decidePayments(ctx: Ctx, c: LiveCase, option: string, person: Person): Promise<string> {
  const { odoo } = ctx;
  if (c.kind === 'bank-change') {
    if (option !== 'approve') {
      await note(odoo, 'res.partner', c.payload.partnerId as number, `Bank change ${c.payload.requestId} rejected by ${person.name} (${person.roleName}). Account on file kept.`);
      return 'Bank change rejected; account on file kept and payments resume';
    }
    const r = BANK_CHANGE_REQUESTS.find((x) => x.id === c.payload.requestId)!;
    await odoo.create('res.partner.bank', [{ partner_id: c.payload.partnerId, acc_number: r.newAccount, allow_out_payment: true }]);
    const old = c.payload.oldBankIds as number[];
    if (old.length) await odoo.write('res.partner.bank', old, { active: false });
    await note(odoo, 'res.partner', c.payload.partnerId as number, `Bank account changed to ${r.newAccount} after approval by ${person.name} (${person.roleName}).`);
    return `New bank account ${r.newAccount} added in Odoo; old account archived`;
  }
  if (option !== 'release') return 'Payment run not released; bills stay approved';
  const ids = c.payload.billIds as number[];
  const [wizard] = await odoo.call<number[]>('account.payment.register', 'create', {
    vals_list: [{ payment_date: today(), group_payment: true }],
    context: { active_model: 'account.move', active_ids: ids },
  }, 'write');
  await odoo.call('account.payment.register', 'action_create_payments', { ids: [wizard] }, 'write');
  return `${ids.length} bills paid in Odoo (payments registered ${today()})`;
}

// ---------------------------------------------------------------------------

const RUNNERS: Record<AgentId, (ctx: Ctx, run: AgentRun) => Promise<void>> = {
  'sourcing-analyst': runSourcing,
  'onboarding-specialist': runOnboarding,
  'buying-assistant': runBuying,
  'receiving-clerk': runReceiving,
  'exceptions-analyst': runExceptions,
  'payments-analyst': runPayments,
};

/** Order of a full cycle: upstream first, so each agent's work feeds the next. */
export const CYCLE_ORDER: AgentId[] = ['sourcing-analyst', 'onboarding-specialist', 'buying-assistant', 'receiving-clerk', 'exceptions-analyst', 'payments-analyst'];

export async function runAgent(ctx: Ctx, agentId: AgentId): Promise<AgentRun> {
  if (!RUNNERS[agentId]) throw new AgentError(`No digital employee called ${agentId}.`, 404);
  if (ctx.store.state.paused) throw new AgentError('The emergency stop is on. Digital employees do not act until it is lifted.', 409);
  const run: AgentRun = { agentId, at: new Date().toISOString(), looked: 0, doneByAgent: 0, raised: 0, skipped: 0, note: '' };
  try {
    await RUNNERS[agentId](ctx, run);
    run.note = `${run.doneByAgent} done within policy, ${run.raised} sent to a person`;
  } finally {
    ctx.store.state.runs.unshift(run);
    ctx.store.state.runs.length = Math.min(ctx.store.state.runs.length, 100);
    ctx.store.save();
  }
  return run;
}

export async function decideCase(ctx: Ctx, caseId: string, optionId: string, personId: string, note?: string): Promise<LiveCase> {
  const c = ctx.store.findCase(caseId);
  if (!c) throw new AgentError(`No case ${caseId}.`, 404);
  if (c.status !== 'To decide') throw new AgentError(`${caseId} is not waiting for a decision (it is ${c.status}).`, 409);
  if (ctx.store.state.paused) throw new AgentError('The emergency stop is on. No writes until it is lifted.', 409);
  const person = personById(personId);
  if (!person) throw new AgentError('Unknown person.', 403);
  if (c.decidingRoleId && person.roleId !== c.decidingRoleId) {
    throw new AgentError(`${person.name} is ${person.roleName}. This case is decided by the ${c.decidingRoleName}.`, 403);
  }
  if (c.requestedBy && c.requestedBy.personId === person.personId) {
    throw new AgentError(`Segregation of duties: ${person.name} raised this request, so someone else must decide it.`, 403);
  }
  const option = c.options?.find((o) => o.id === optionId);
  if (!option) throw new AgentError('That option is not offered on this case.');

  const decide = { 'exceptions-analyst': decideMatch, 'receiving-clerk': decideReceipt, 'onboarding-specialist': decideOnboarding, 'buying-assistant': decideBuying, 'sourcing-analyst': decideSourcing, 'payments-analyst': decidePayments }[c.agentId];
  try {
    const outcome = await decide(ctx, c, optionId, person);
    c.status = optionId === 'reject' ? 'Rejected' : 'Approved';
    c.decision = option.label;
    c.decisionNote = note;
    c.decidedBy = person;
    c.decidedAt = new Date().toISOString();
    c.outcome = outcome;
    ctx.store.audit({
      actor: { kind: 'person', id: person.personId, name: `${person.name} (${person.roleName})` },
      action: `Decided: ${option.label}`,
      caseId: c.id,
      detail: `${c.title}. ${outcome}${note ? `. Note: ${note}` : ''}`,
      system: 'Odoo',
      records: c.records,
    });
    return c;
  } catch (err) {
    if (err instanceof AgentError) throw err;
    ctx.store.audit({ actor: agentActor(c.agentId), action: 'Write failed', caseId: c.id, detail: (err as Error).message, system: 'Odoo' });
    throw new AgentError(`Odoo refused the change: ${(err as Error).message}`, 502);
  } finally {
    ctx.store.save();
  }
}
