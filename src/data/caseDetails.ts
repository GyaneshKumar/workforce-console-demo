import type { RoleId } from '../types/access';
import type { CaseDetail } from '../types/caseDetail';
import { S2P_HISTORY_CASES } from './s2pCases';
import { S2P_STORY, money } from './s2pStory';
import { FIRST_DAY_DUPLICATE } from './firstDayCase';

// Case page content (iris-ui-ux.md section 4; rohan-s2p-process.md section 4.1) for the
// seeded Source to Pay cases, keyed by case id. Figures and names come from S2P_STORY.
// The case records in s2pCases.ts carry type, stage, amount, raiser, claim and decider, so
// `facts` here holds only what they do not (the category); fields on the case record win.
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
/** "14:10": when Tembusu's origin evidence arrives (section 4.2). */
const EVIDENCE_AT = S2P_STORY.evidenceArrival.at.slice(11, 16);

const DUTY_CASE: CaseDetail = {
  facts: { category: 'Semiconductors' },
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
  // R6 seed: the evidence is not on the case at 11:30. Section 4.2 gives the received row.
  evidence: {
    complete: false,
    received: {
      title: `${po.supplier.shortName} origin evidence`,
      status: `certificate of origin and manufacturer's statement · received ${EVIDENCE_AT}`,
    },
    nowKnown: `${po.supplier.shortName}'s certificate of origin and manufacturer's statement are on the case.`,
    backWithYou: `Back with you. ${po.supplier.shortName}'s origin evidence arrived at ${EVIDENCE_AT} and supports ${landed.assumedOrigin} origin. You can now file the refund claim.`,
  },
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

// ---- The other case types (section 4.3 to 4.7, prompt R8) ----

const run = S2P_STORY.paymentRun;
const bank = S2P_STORY.bankChange;
const kestrel = S2P_STORY.supplierActivation;
const po4502 = S2P_STORY.po4502;
const dup = S2P_STORY.duplicateInvoice;
const firstDup = FIRST_DAY_DUPLICATE;
const waiting = S2P_STORY.waitingForReceipt;
const ONBOARDING_ACTOR = { kind: 'digital', employeeId: 'emp-onboarding-assistant', runningUnderRoleId: 'supplier-master-lead' } as const;
const EXCEPTIONS_ACTOR = { kind: 'digital', employeeId: 'emp-match-assistant', runningUnderRoleId: 'ap-lead' } as const;

/** Section 4.3: S2P-6109. */
const BANK_CHANGE_CASE: CaseDetail = {
  facts: {},
  businessDates: ["Before Friday's run"],
  laterSteps: [
    { label: 'Second approval', detail: 'Controller' },
    { label: 'Bank details updated', detail: 'Invoices released to the next run' },
  ],
  checks: {
    title: 'What the Onboarding specialist checked',
    rows: [
      { text: `Request received by email on ${bank.requestedOn}, four days before a payment run.`, tone: 'amber' },
      { text: "Sender's address matches the contact on the supplier record.", tone: 'ok' },
      { text: "New account is in the supplier's legal name, at a United States bank.", tone: 'ok' },
      { text: 'Sanctions screening of the supplier and the bank: no hits.', tone: 'ok' },
      {
        text: `${run.held} invoices for ${bank.supplier}, ${money(run.heldAmount)} in total, are in Friday's payment run.`,
        tone: 'amber',
      },
      {
        text: 'Call-back to the phone number on the supplier record: not done yet. Only a person may do it.',
        tone: 'bad',
        callBack: true,
      },
    ],
    line: `A bank change asked for by email shortly before a payment run is the most common pattern in payment fraud. The ${run.held} invoices are held out of Friday's run until this is decided.`,
    authorityLabel: 'bank detail change',
  },
  activity: [
    {
      at: '07:30',
      actor: ONBOARDING_ACTOR,
      text: `raised this case after ${bank.supplier} asked by email to change its bank details, and ran the checks on the request.`,
    },
  ],
};

/** Section 4.5: S2P-6104. */
const ACTIVATION_CASE: CaseDetail = {
  facts: { category: 'Semiconductors' },
  businessDates: ['First order waiting'],
  laterSteps: [
    { label: 'Supplier active', detail: 'In the ERP' },
    { label: 'Open for orders', detail: `First order of ${money(kestrel.firstOrderAmount)} can go ahead` },
  ],
  checks: {
    title: 'Checks before activation · 5 of 6 passed',
    rows: [
      { text: `Awarded by Hannah Brooks (Category manager) on ${kestrel.awardedOn}`, tone: 'ok' },
      { text: 'Tax ID matches the legal name', tone: 'ok' },
      { text: 'Sanctions screening: no hits', tone: 'ok' },
      { text: 'No duplicate of an existing supplier', tone: 'ok' },
      { text: `Insurance certificate valid to ${kestrel.insuranceValidTo}`, tone: 'ok' },
      { text: 'Bank account verified by call-back: not done yet. Only a person may do it.', tone: 'bad', callBack: true },
    ],
    line: `First order waiting: a requisition for ${money(kestrel.firstOrderAmount)} cannot become a purchase order until ${kestrel.supplier} is active.`,
    authorityLabel: 'supplier activation',
  },
  activity: [
    {
      at: '09:30',
      actor: ONBOARDING_ACTOR,
      text: `raised this case after the checks before activation of ${kestrel.supplier}: 5 of 6 passed.`,
    },
  ],
};

/** Section 4.6: S2P-3102. */
const PO_APPROVAL_CASE: CaseDetail = {
  facts: { category: 'Semiconductors' },
  laterSteps: [
    { label: 'Purchase order issued', detail: `To ${po4502.supplier}` },
    { label: 'Buyer told', detail: 'Nadia Reyes' },
  ],
  checks: {
    title: 'What Nadia Reyes prepared',
    rows: [
      {
        text: `${po4502.number} · ${po4502.supplier} · ${n(po4502.quantity)} × ${po4502.part} ${po4502.partName} at ${money(po4502.unitPrice)} · ${money(po4502.amount)}`,
        tone: 'neutral',
      },
      { text: `Requisition approved by the budget owner on ${po4502.requisitionApprovedOn}`, tone: 'ok' },
      { text: `Price matches the agreement with ${po4502.supplier}`, tone: 'ok' },
      { text: 'Supplier is active, bank verified', tone: 'ok' },
      {
        text: `Above the ${money(S2P_STORY.buyerLimit)} buyer limit, so the Procurement operations lead decides`,
        tone: 'amber',
      },
    ],
    authorityLabel: 'purchase order',
  },
  activity: [
    {
      at: '10:30',
      actor: { kind: 'person', personId: po4502.buyerId, roleId: 'buyer' },
      text: `raised this case: ${po4502.number} for ${money(po4502.amount)} is above the ${money(S2P_STORY.buyerLimit)} buyer limit.`,
    },
  ],
};

/** Section 4.4: S2P-6108. */
const DUPLICATE_CASE: CaseDetail = {
  facts: {},
  comparedPair: {
    left: {
      kind: 'Invoice received',
      lines: [dup.supplier, `invoice number ${dup.invoice}`, money(dup.amount), dup.po, `received ${dup.receivedAt} by email`],
    },
    right: {
      kind: 'Invoice already posted',
      lines: [dup.supplier, `invoice number ${dup.invoice}`, money(dup.amount), dup.po, `posted ${dup.postedOn} · due ${dup.dueOn}`],
    },
    chip: 'Same supplier, number, amount and purchase order',
    line: 'An exact duplicate is stopped without a person. If only some of the details had matched, the case would have gone to the AP lead.',
  },
  panel: {
    title: 'Stopped without a person',
    sentence: `The second invoice was not posted. ${dup.supplier} was told that ${dup.invoice} is already scheduled for ${dup.dueOn}.`,
  },
  activity: [
    {
      at: dup.receivedAt.slice(-5),
      actor: EXCEPTIONS_ACTOR,
      text: `stopped a duplicate of invoice ${dup.invoice} and told the supplier.`,
    },
  ],
};

/**
 * The first case after go-live (S2P-0001): the same two cards and chip as 4.4, but only some
 * details match, so a person decides (R8 why line). The decision card shows the duplicate
 * invoice's outcomes (`DUPLICATE_INVOICE` in decide.ts).
 */
const FIRST_DAY_DUPLICATE_CASE: CaseDetail = {
  facts: {},
  stageCheck: 'Invoice 5.1 · Capture and duplicate check',
  laterSteps: [
    { label: 'Not posted or posted', detail: 'As the AP lead decides' },
    { label: 'Supplier told', detail: firstDup.supplier },
  ],
  comparedPair: {
    left: {
      kind: 'Invoice received',
      lines: [firstDup.supplier, `invoice number ${firstDup.invoice}`, money(firstDup.amount), 'no purchase order quoted', `received ${firstDup.receivedAt} by email`],
    },
    right: {
      kind: 'Invoice already paid',
      lines: [firstDup.supplier, `invoice number ${firstDup.invoice}`, money(firstDup.amount), firstDup.po, `paid ${firstDup.paidOn}`],
    },
    chip: 'Same supplier, number and amount · purchase order not quoted',
    line: 'Only some of the details match, so the invoice was stopped before the payment proposal and the case went to the AP lead. An exact duplicate is stopped without a person.',
  },
  activity: [
    {
      at: firstDup.receivedAt.slice(-5),
      actor: EXCEPTIONS_ACTOR,
      text: `stopped invoice ${firstDup.invoice} before the payment proposal: it matches a bill paid on ${firstDup.paidOn} on supplier, number and amount.`,
    },
  ],
};

/** Section 4.7: S2P-6106. */
const WAITING_FOR_RECEIPT_CASE: CaseDetail = {
  facts: { category: 'Semiconductors' },
  panel: {
    title: 'No decision needed yet',
    sentence: `Two invoices for ${waiting.po}, ${money(waiting.amount)} together, match the purchase order. The ${waiting.dock} has not recorded the receipt. The Exceptions analyst asked the dock at ${waiting.askedAt} and will match the invoices when the receipt is recorded.`,
  },
  activity: [
    {
      at: waiting.askedAt,
      actor: EXCEPTIONS_ACTOR,
      text: `asked the ${waiting.dock} for the receipt for ${waiting.po}. It will match the two invoices when the receipt is recorded.`,
    },
  ],
};

/** Section 4.7: S2P-6107. */
const CLEARED_CASE: CaseDetail = {
  facts: { category: 'Semiconductors' },
  panel: {
    title: 'Cleared within limit',
    sentence: `Seven invoices, ${money(S2P_STORY.matchedInBatch0820Amount)} together, matched their purchase orders and receipts ${S2P_STORY.tolerance}, and were scheduled for payment on their due dates. The largest is ${po.supplier.shortName}'s ${money(invoice.amount)} invoice for ${order.number}, due 16 Dec.`,
  },
  activity: [
    {
      at: '08:20',
      actor: EXCEPTIONS_ACTOR,
      text: `matched ${S2P_STORY.matchedInBatch0820} invoices, ${money(S2P_STORY.matchedInBatch0820Amount)} together, ${S2P_STORY.tolerance}, and scheduled them for payment on their due dates.`,
    },
  ],
};

/**
 * R10: the two closed history cases the part timeline links to (section 3.3). Read-only: the
 * page shows the title, the decider, the date and this one Activity line; no outcome.
 */
function historyCase(caseId: string, personId: string, roleId: RoleId, did: string): CaseDetail {
  const record = S2P_HISTORY_CASES.find((c) => c.id === caseId);
  const when = record?.updatedAt ?? '';
  return {
    facts: { category: 'Semiconductors' },
    businessDates: [`Closed ${when}`],
    panel: { title: 'Closed', sentence: `${record?.proposedAction ?? ''}. A record of an earlier decision; nothing to decide.` },
    activity: [{ at: when, actor: { kind: 'person', personId, roleId }, text: did }],
  };
}

const CASE_DETAILS: Readonly<Record<string, CaseDetail>> = {
  'S2P-5980': historyCase(
    'S2P-5980',
    'rafael-costa',
    'supplier-master-lead',
    `verified the bank account by call-back and activated ${po.supplier.name}.`
  ),
  'S2P-3077': historyCase(
    'S2P-3077',
    'owen-carter',
    'procurement-operations-lead',
    `approved ${order.number} for ${money(order.amount)}, above the ${money(S2P_STORY.buyerLimit)} buyer limit. The Buyer issued it.`
  ),
  'S2P-6105': DUTY_CASE,
  [bank.caseId]: BANK_CHANGE_CASE,
  [kestrel.caseId]: ACTIVATION_CASE,
  [po4502.caseId]: PO_APPROVAL_CASE,
  [dup.caseId]: DUPLICATE_CASE,
  [firstDup.caseId]: FIRST_DAY_DUPLICATE_CASE,
  'S2P-6106': WAITING_FOR_RECEIPT_CASE,
  'S2P-6107': CLEARED_CASE,
};

/** The case page content for a case id, or undefined when there is none. */
export function getCaseDetail(caseId: string): CaseDetail | undefined {
  return CASE_DETAILS[caseId];
}
