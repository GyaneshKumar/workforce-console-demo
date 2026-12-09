/** Finance measures computed from the Odoo records themselves, plus what the agents did. */
import type { OdooClient } from '../odoo/client.ts';
import { POLICY } from './fixtures.ts';
import type { LiveState } from './types.ts';

type Row = Record<string, any>;
const m2oId = (v: unknown) => (Array.isArray(v) ? (v[0] as number) : null);

export interface Kpis {
  suppliers: number;
  spend90d: number;
  billsLast90d: number;
  /** Bills that passed the three-way match without a person, in the last 90 days. */
  touchlessPct: number;
  openExceptions: number;
  approvedUnpaid: number;
  approvedUnpaidCount: number;
  dueNext7d: number;
  paidLast30d: number;
  draftBills: number;
  openOrders: number;
  purchaseRequests: number;
  /** Illustrative: from the live cases' minutes returned. */
  hoursReturned: number;
  doneByAgent: number;
  sentToPeople: number;
}

const isoDaysAgo = (d: number) => {
  const t = new Date();
  t.setDate(t.getDate() - d);
  return t.toISOString().slice(0, 10);
};

const cents = (n: number) => Math.round(n * 100) / 100;

export async function computeKpis(odoo: OdooClient, state: LiveState): Promise<Kpis> {
  const since90 = isoDaysAgo(90);
  const [suppliers, orders, bills, draftBills, openOrders, purchaseRequests] = await Promise.all([
    odoo.searchCount('res.partner', [['supplier_rank', '>', 0], ['ref', '=like', 'SUP-%']]),
    odoo.searchRead<Row>('purchase.order', [['state', 'in', ['purchase', 'done']], ['date_order', '>=', since90]], ['amount_total']),
    odoo.searchRead<Row>('account.move', [['move_type', '=', 'in_invoice'], ['state', '=', 'posted'], ['invoice_date', '>=', since90]], ['id', 'invoice_line_ids', 'amount_residual', 'payment_state', 'invoice_date_due', 'invoice_date']),
    odoo.searchCount('account.move', [['move_type', '=', 'in_invoice'], ['state', '=', 'draft']]),
    odoo.searchCount('purchase.order', [['state', '=', 'purchase'], ['receipt_status', '!=', 'full']]),
    odoo.searchCount('purchase.order', [['state', '=', 'draft'], ['origin', '=like', 'REQ-%']]),
  ]);

  // Touchless: every product line within the price tolerance of its order line.
  const lineIds = bills.flatMap((b) => b.invoice_line_ids as number[]);
  const lines = lineIds.length
    ? await odoo.searchRead<Row>('account.move.line', [['id', 'in', lineIds], ['display_type', '=', 'product']], ['move_id', 'price_unit', 'quantity', 'purchase_line_id'])
    : [];
  const poLineIds = [...new Set(lines.map((l) => m2oId(l.purchase_line_id)).filter((x): x is number => Boolean(x)))];
  const poLines = poLineIds.length ? await odoo.searchRead<Row>('purchase.order.line', [['id', 'in', poLineIds]], ['id', 'price_unit', 'qty_received']) : [];
  const poById = new Map(poLines.map((p) => [p.id, p]));
  const humanTouched = new Set(
    state.cases.filter((c) => c.kind === 'match' && c.status !== 'Done by agent').map((c) => c.payload.billId as number),
  );
  let clean = 0;
  for (const b of bills) {
    const own = lines.filter((l) => m2oId(l.move_id) === b.id);
    const ok = own.length > 0 && !humanTouched.has(b.id) && own.every((l) => {
      const p = poById.get(m2oId(l.purchase_line_id) ?? -1);
      return p && Math.abs((l.price_unit - p.price_unit) / p.price_unit) * 100 <= POLICY.priceTolerancePct && l.quantity <= p.qty_received;
    });
    if (ok) clean += 1;
  }

  const in7 = isoDaysAgo(-7);
  const unpaid = bills.filter((b) => b.payment_state === 'not_paid' || b.payment_state === 'partial');
  const paidRecent = await odoo.searchRead<Row>('account.payment', [['payment_type', '=', 'outbound'], ['date', '>=', isoDaysAgo(30)]], ['amount']);

  const minutes = state.cases.reduce((s, c) => s + (c.status === 'Rejected' && c.kind === 'match' ? 0 : c.minutesReturned), 0);
  return {
    suppliers,
    spend90d: cents(orders.reduce((s, o) => s + o.amount_total, 0)),
    billsLast90d: bills.length,
    touchlessPct: bills.length ? Math.round((clean / bills.length) * 1000) / 10 : 0,
    openExceptions: state.cases.filter((c) => c.status === 'To decide').length,
    approvedUnpaid: cents(unpaid.reduce((s, b) => s + b.amount_residual, 0)),
    approvedUnpaidCount: unpaid.length,
    dueNext7d: cents(unpaid.filter((b) => b.invoice_date_due <= in7).reduce((s, b) => s + b.amount_residual, 0)),
    paidLast30d: cents(paidRecent.reduce((s, p) => s + p.amount, 0)),
    draftBills,
    openOrders,
    purchaseRequests,
    hoursReturned: Math.round((minutes / 60) * 10) / 10,
    doneByAgent: state.cases.filter((c) => c.status === 'Done by agent' || c.status === 'Waiting on supplier').length,
    sentToPeople: state.cases.filter((c) => c.tier !== 'Acts within policy').length,
  };
}
