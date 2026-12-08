import type { CaseDetail } from '../types/caseDetail';
import { NORVIK_US } from './access/assignments';
import { S2P_STORY, money } from './s2pStory';

// Case page content (iris-ui-ux.md section 4; rohan-s2p-process.md section 4.1) for the
// seeded Source to Pay cases, keyed by case id. Figures and names come from S2P_STORY.
// `facts` carries the access and routing facts each case needs for can() until the case
// record carries them itself (Kiran K4); fields on the case record win.
// [decide] UI-03: this file holds only what the case page needs. The seed-data owner may
// move it into the case records; the page reads it through `getCaseDetail()`.

const po = S2P_STORY.po4471;
const order = po.purchaseOrder;
const receipt = po.goodsReceipt;
const invoice = po.supplierInvoice;
const entry = po.entrySummary;
const landed = po.landedCost;
const n = (v: number) => v.toLocaleString('en-US');

/** The story's day (Tue 17 Nov), so times on case facts follow its clock. */
const DAY = S2P_STORY.now.slice(0, 10);

const DUTY_CASE: CaseDetail = {
  facts: {
    caseType: 'duty-correction',
    stage: 'invoice',
    amount: entry.duty,
    category: 'Semiconductors',
    entity: NORVIK_US,
    raisedAt: `${DAY}T08:22`,
    raisedBy: { kind: 'digital', id: 'emp-trade-compliance-analyst', runningUnderRoleId: 'trade-compliance-lead' },
    needsDecision: true,
    claimedBy: { personId: 'priya-raman', at: '08:24' },
  },
  stageCheck: 'Invoice 5.4 · Landed cost check',
  businessDates: [
    `Duty paid ${po.dutyPayment.paidOn} ${po.dutyPayment.basis}`,
    po.lastFilingDate.text,
  ],
  laterSteps: [
    { label: 'Claim filed', detail: 'With the customs broker' },
    { label: 'Refund received', detail: `Landed cost back to ${money(landed.unitCost)} a unit` },
  ],
  compared: {
    note: 'Three-way match passed · landed cost check failed',
    documents: [
      {
        kind: 'Purchase order',
        headline: `${order.number} · ${money(order.amount)}`,
        detail: `${order.incoterm} · ${order.paymentTermsDays}-day terms`,
        chip: 'Matches',
        tone: 'ok',
      },
      {
        kind: 'Goods receipt',
        headline: `${n(receipt.quantity)} units · ${receipt.lot}`,
        detail: `${receipt.location} · ${receipt.date}`,
        chip: 'Matches',
        tone: 'ok',
      },
      {
        kind: 'Supplier invoice',
        headline: `${invoice.supplier} · ${money(invoice.amount)}`,
        detail: invoice.paid ? 'Paid' : 'Not yet paid',
        chip: invoice.status,
        tone: 'ok',
      },
      {
        kind: 'Entry summary',
        headline: `Duty ${money(entry.duty)} · ${entry.declaredOrigin}`,
        detail: 'Landed cost check',
        chip: `Expected ${money(landed.assumedDuty)} · ${landed.assumedOrigin}`,
        tone: 'bad',
      },
    ],
  },
  reasons: {
    items: [
      [
        `${po.supplier.shortName} declared `,
        { strong: landed.assumedOrigin },
        ` origin on the supplier form. The entry summary for lot ${receipt.lot} declares `,
        { strong: entry.declaredOrigin },
        ' origin.',
      ],
      [
        `${entry.declaredOrigin} origin brings ${entry.dutyLabel} of `,
        { strong: money(entry.duty) },
        `, which lifts the landed cost from ${money(landed.unitCost)} to `,
        { strong: money(landed.unitCostWithDuty) },
        ` a unit. The landed cost for ${order.number} assumed ${money(landed.assumedDuty)}.`,
      ],
      [
        `The duty is paid on Friday ${po.dutyPayment.basis}. Norvik can claim it back only if ${po.supplier.shortName}'s origin evidence confirms ${landed.assumedOrigin}.`,
      ],
    ],
    notYetKnown: `${po.supplier.shortName} has not returned the origin evidence, requested 08:22. The refund claim cannot be filed until it is on the case.`,
    authorityLabel: 'duty claim',
  },
  activity: [
    {
      at: '08:22',
      actor: { kind: 'digital', employeeId: 'emp-trade-compliance-analyst', runningUnderRoleId: 'trade-compliance-lead' },
      text: `raised this case, flagged lot ${receipt.lot} as ${receipt.lotFlag} and asked ${po.supplier.shortName} for origin evidence.`,
    },
    {
      at: '08:20',
      actor: { kind: 'digital', employeeId: 'emp-match-assistant', runningUnderRoleId: 'ap-lead' },
      text: 'matched PO, receipt and invoice and scheduled the supplier invoice for 16 Dec.',
    },
    {
      at: '08:18',
      actor: { kind: 'digital', employeeId: 'emp-trade-compliance-analyst', runningUnderRoleId: 'trade-compliance-lead' },
      text: `found a ${money(entry.duty)} duty line on the entry summary that the landed cost did not include.`,
    },
    {
      at: 'Mon',
      actor: { kind: 'person', personId: 'tom-gallagher', roleId: 'receiving-clerk' },
      text: `recorded receipt of ${n(receipt.quantity)} units at ${receipt.location}.`,
    },
  ],
  documents: [
    { title: `Purchase order ${order.number}`, status: 'On the case' },
    { title: `Goods receipt ${receipt.lot}`, status: 'On the case' },
    { title: `${invoice.supplier} invoice for ${order.number}`, status: 'On the case' },
    { title: `Entry summary for lot ${receipt.lot}`, status: 'On the case' },
    { title: `${po.supplier.shortName} origin evidence`, status: 'requested 08:22 · not received', outstanding: true },
  ],
  related: [
    {
      title: order.number,
      lines: [
        `${n(order.quantity)} × ${po.part.number} · ${money(order.amount)}`,
        `${order.incoterm} · ${order.importer} is the importer`,
      ],
    },
    { title: po.supplier.name, lines: [`Supplier · ${po.supplier.status}`] },
    { title: 'Supplier activation', lines: ['Closed · Rafael Costa · Fri 6 Nov'] },
    { title: `${order.number} approval`, lines: ['Closed · Owen Carter · Tue 10 Nov'] },
  ],
  notes: [
    {
      by: 'Trade compliance analyst',
      text: 'The supplier form on file from 5 Nov states Malaysia. The entry summary was prepared from the shipping documents.',
    },
  ],
};

const CASE_DETAILS: Readonly<Record<string, CaseDetail>> = {
  'S2P-6105': DUTY_CASE,
  'S2P-6104': {
    facts: {
      caseType: 'supplier-activation',
      stage: 'source',
      category: 'Semiconductors',
      entity: NORVIK_US,
      raisedBy: { kind: 'digital', id: 'emp-onboarding-assistant' },
      needsDecision: true,
    },
  },
  'S2P-3102': {
    facts: {
      caseType: 'po-above-buyer-cap',
      stage: 'order',
      amount: order.amount,
      category: 'Semiconductors',
      entity: NORVIK_US,
      raisedBy: { kind: 'digital', id: 'emp-buying-assistant' },
      needsDecision: true,
    },
  },
  'S2P-6106': {
    facts: {
      caseType: 'invoice-match-exception',
      stage: 'invoice',
      category: 'Semiconductors',
      entity: NORVIK_US,
      needsDecision: false,
    },
  },
  'S2P-6107': {
    facts: {
      caseType: 'invoice-match-exception',
      stage: 'invoice',
      category: 'Semiconductors',
      entity: NORVIK_US,
      needsDecision: false,
    },
  },
};

/** The case page content for a case id, or undefined when there is none. */
export function getCaseDetail(caseId: string): CaseDetail | undefined {
  return CASE_DETAILS[caseId];
}
