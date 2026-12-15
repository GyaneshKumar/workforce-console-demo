import type { RoleId } from '../types/access';
import type { CaseCheckRow, CaseDetail } from '../types/caseDetail';
import type { OperationalCase } from '../types/console';
import { S2P_HISTORY_CASES } from './s2pCases';
import { SWITCH_ON_STORY } from './switchOnCases';
import { S2P_STORY, money } from './s2pStory';
import { FIRST_CYCLE, FIRST_DAY_DUPLICATE } from './firstDayCase';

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
  // PR 17: a chip must be true now. Claim back: the analyst files the claim at the decision
  // (Rohan 4.1), so the chip reads "Waiting for refund"; waiting for evidence: unchanged; do not
  // claim: no filing chip. ("Claim to be filed by <date>" would apply only between deciding and
  // filing, which the story never shows.)
  businessDatesAfter: {
    'file-refund-claim': [`Duty paid ${po.dutyPayment.paidOn} ${po.dutyPayment.basis}`, 'Waiting for refund'],
    'wait-for-evidence': [`Duty paid ${po.dutyPayment.paidOn} ${po.dutyPayment.basis}`, po.lastFilingDate.text],
    'accept-declared-origin': [`Duty paid ${po.dutyPayment.paidOn} ${po.dutyPayment.basis}`],
  },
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
  // PR 17: "Before Friday's run" is a deadline for the decision: removed once decided. Waiting on
  // the bank letter, the decision is still to come, so it stays.
  businessDatesAfter: { 'ask-for-bank-letter': ["Before Friday's run"] },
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
  // PR 17: activated, the first order is released; rejected, the requisition is still open and the
  // award was reopened, so it needs another supplier (amber); waiting on others, it keeps waiting.
  businessDatesAfter: {
    'confirm-call-back-and-activate': ['First order released'],
    'reject-supplier': [{ text: 'First order needs another supplier', tone: 'amber' }],
    'send-back-for-documents': ['First order waiting'],
  },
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
 * The first case after go-live (S2P-0001): the same two cards and chip as 4.4. It is an exact
 * duplicate, but the Exceptions analyst is in "proposes only", so a person confirms it (14.1).
 * The decision card shows the duplicate invoice's outcomes (`DUPLICATE_INVOICE` in decide.ts).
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
      lines: [firstDup.supplier, `invoice number ${firstDup.invoice}`, money(firstDup.amount), firstDup.po, `received ${firstDup.receivedAt} by email`],
    },
    right: {
      kind: 'Invoice already paid',
      lines: [firstDup.supplier, `invoice number ${firstDup.invoice}`, money(firstDup.amount), firstDup.po, `paid ${firstDup.paidOn}`],
    },
    chip: 'Same supplier, number, amount and purchase order',
    line: 'An exact duplicate. The Exceptions analyst is in "proposes only", so it was stopped before the payment proposal and a person confirms it. Once it acts within limits, an exact duplicate is stopped without a person.',
  },
  activity: [
    {
      at: firstDup.receivedAt.slice(-5),
      actor: EXCEPTIONS_ACTOR,
      text: `stopped invoice ${firstDup.invoice} before the payment proposal: it matches a bill paid on ${firstDup.paidOn} on supplier, number, amount and purchase order.`,
    },
  ],
};

// ---- The other cases of the first cycle (rohan-s2p-process.md 14.1) ----
// [decide] Evidence parts: the batch has no case type component of its own, so it uses the toned
// checks (R8); the two match exceptions use the document cards of "What was compared" (the duty
// case's three-way match); the invoice without a purchase order uses the toned checks.

const fc = FIRST_CYCLE;
const batch = fc.matched;
const price = fc.priceDifference;
const short = fc.shortReceipt;
const noPo = fc.withoutPo;
const shortUnit = short.amount / short.invoiced;

const FIRST_CYCLE_BATCH_CASE: CaseDetail = {
  facts: {},
  stageCheck: 'Invoice 5.3 · Three-way match',
  businessDates: ['Paid on their due dates once confirmed'],
  // Confirmed: scheduled, not paid yet. Sent back: still waits for confirmation.
  businessDatesAfter: {
    'confirm-matched-batch': ['Paid on their due dates'],
    'send-back-matched-batch': ['Paid on their due dates once confirmed'],
  },
  laterSteps: [
    { label: 'Scheduled for payment', detail: 'On their due dates' },
    { label: 'Paid', detail: 'In the payment runs' },
  ],
  checks: {
    title: 'What the Exceptions analyst checked',
    rows: [
      { text: `${batch.count} invoices · ${batch.suppliers} suppliers · largest ${money(batch.largest)} · all matched purchase order and receipt ${S2P_STORY.tolerance}`, tone: 'ok' },
      { text: `${money(batch.amount)} together. None is a duplicate of an invoice already posted.`, tone: 'ok' },
      {
        text: 'Nothing is scheduled for payment: the Exceptions analyst is in "proposes only".',
        tone: 'amber',
        after: { 'confirm-matched-batch': { text: `The ${batch.count} invoices are scheduled for payment on their due dates.`, tone: 'ok' } },
      },
    ],
    line: `Once the Exceptions analyst acts within limits, invoices that match ${S2P_STORY.tolerance} are scheduled without a person and this batch no longer appears.`,
    authorityLabel: 'matched invoices',
  },
  activity: [
    {
      at: batch.raisedAt,
      actor: EXCEPTIONS_ACTOR,
      text: `matched ${batch.count} invoices. It is in proposes only, so nothing is scheduled without a person.`,
    },
  ],
};

const FIRST_CYCLE_PRICE_CASE: CaseDetail = {
  facts: {},
  stageCheck: 'Invoice 5.3 · Three-way match',
  laterSteps: [
    { label: 'Posted or held', detail: 'As the AP lead decides' },
    { label: 'Paid', detail: 'In the next payment proposal' },
  ],
  compared: {
    note: `Price difference ${money(price.difference)} · outside ${S2P_STORY.tolerance.replace(/^within /, '')}`,
    documents: [
      { kind: 'Purchase order', headline: `${price.po} · ${money(price.poAmount)}`, detail: price.supplier, chip: 'Agreed price', tone: 'ok' },
      { kind: 'Goods receipt', headline: `${price.po} · received in full`, chip: 'Matches', tone: 'ok' },
      { kind: 'Supplier invoice', headline: `${price.invoice} · ${money(price.amount)}`, detail: `${money(price.difference)} above the purchase order`, chip: 'Price differs', tone: 'bad' },
    ],
  },
  activity: [
    {
      at: price.raisedAt,
      actor: EXCEPTIONS_ACTOR,
      text: `held invoice ${price.invoice} before the payment proposal: ${money(price.difference)} above the price on ${price.po}.`,
    },
  ],
};

const FIRST_CYCLE_SHORT_CASE: CaseDetail = {
  facts: {},
  stageCheck: 'Invoice 5.3 · Three-way match',
  laterSteps: [
    { label: 'Posted or held', detail: 'As the AP lead decides' },
    { label: 'Paid', detail: 'In the next payment proposal' },
  ],
  compared: {
    note: `Short receipt · ${short.invoiced - short.received} invoiced but not received`,
    documents: [
      { kind: 'Purchase order', headline: `${short.po} · ${short.invoiced} units`, detail: `${short.supplier} · ${money(shortUnit)} a unit`, chip: 'Matches', tone: 'ok' },
      { kind: 'Goods receipt', headline: `${short.po} · ${short.received} received`, chip: `${short.invoiced - short.received} short`, tone: 'bad' },
      { kind: 'Supplier invoice', headline: `${short.invoice} · ${money(short.amount)}`, detail: `${short.invoiced} units invoiced`, chip: 'Quantity differs', tone: 'amber' },
    ],
  },
  activity: [
    {
      at: short.raisedAt,
      actor: EXCEPTIONS_ACTOR,
      text: `held invoice ${short.invoice} before the payment proposal: ${short.invoiced} invoiced, ${short.received} received on ${short.po}.`,
    },
  ],
};

const FIRST_CYCLE_NO_PO_CASE: CaseDetail = {
  facts: {},
  stageCheck: 'Invoice 5.2 · Invoice without a purchase order',
  laterSteps: [
    { label: 'Posted or held', detail: 'As the person deciding chooses' },
    { label: 'Paid', detail: 'In the next payment proposal' },
  ],
  checks: {
    title: 'What the Exceptions analyst checked',
    rows: [
      { text: `Invoice ${noPo.invoice} from ${noPo.supplier}, ${money(noPo.amount)}, quotes no purchase order.`, tone: 'amber' },
      { text: `${noPo.supplier} is an active supplier. Not a duplicate of an invoice already posted.`, tone: 'ok' },
      { text: 'An invoice without a purchase order is approved by the Budget owner, by amount band.', tone: 'neutral' },
    ],
    authorityLabel: 'invoice without a purchase order',
  },
  activity: [
    {
      at: noPo.raisedAt,
      actor: EXCEPTIONS_ACTOR,
      text: `held invoice ${noPo.invoice} before the payment proposal: it quotes no purchase order.`,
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


// ---- The four cases the switched-on digital employees raise (rohan-digital-employees.md 4.1 to 4.3, D2) ----

const SW = SWITCH_ON_STORY;
const SOURCING_ACTOR = { kind: 'digital', employeeId: 'emp-sourcing-analyst', runningUnderRoleId: 'category-manager' } as const;
const usd2 = (v: number) => `$${v.toFixed(2)}`;

/** Section 4.1: S2P-6121. */
const SOURCING_CASE: CaseDetail = {
  facts: {},
  businessDates: [`Agreement ends ${SW.sourcing.agreementEnds}`],
  // PR 17: the agreement's end date stays true whatever is chosen.
  businessDatesAfter: Object.fromEntries(
    ['award', 'send-back-for-quote', 'reject-recommendation'].map((id) => [id, [`Agreement ends ${SW.sourcing.agreementEnds}`]]),
  ),
  laterSteps: [
    { label: 'Price agreement drafted', detail: `${SW.sourcing.year}, at ${money(SW.sourcing.amount)} a year` },
    { label: 'Agreement signed', detail: `By you and ${SW.sourcing.supplier}` },
  ],
  checks: {
    title: 'Three quotes compared',
    rows: [
      ...SW.sourcing.quotes.map((q): CaseCheckRow => ({
        text: [q.supplier, `${money(q.amount)} a year`, ...('note' in q ? [q.note] : []), `${q.leadDays}-day lead time`, `${q.onTime}% on-time${'recommended' in q ? ' last year' : ''}`].join(' · '),
        tone: 'recommended' in q ? 'ok' : 'neutral',
      })),
      { text: `${SW.sourcing.didNotQuote} did not quote`, tone: 'neutral' },
    ],
    line: `Today's agreement with ${SW.sourcing.supplier} ends ${SW.sourcing.agreementEnds} at ${money(SW.sourcing.todayPrice)} a year. ${SW.sourcing.supplier} is an active supplier with a verified bank account.`,
    authorityLabel: 'sourcing award',
  },
  activity: [],
};

/** Section 4.2: S2P-6122. PO-4514 is held while the case is related to the open bank change. */
function draftsCase(held: boolean): CaseDetail {
  return {
    facts: {},
    laterSteps: [
      { label: 'Purchase orders issued', detail: 'To their suppliers' },
      { label: 'Confirmations chased', detail: 'By the Buying assistant' },
    ],
    checks: {
      title: 'What the Buying assistant drafted',
      rows: SW.drafts.orders.map((o, i): CaseCheckRow => {
        const holds = held && i === SW.drafts.orders.length - 1;
        const base = `${o.number} · ${o.supplier} · ${money(o.amount)} · price matches the agreement`;
        return holds
          ? { text: `${base} · held: a bank change for this supplier is open (${bank.caseId})`, tone: 'amber' }
          : { text: base, tone: 'neutral' };
      }),
      authorityLabel: 'draft purchase orders',
    },
    activity: [],
  };
}

/** Section 4.2: S2P-6123. */
const PO_4517_CASE: CaseDetail = {
  facts: {},
  laterSteps: [
    { label: 'Purchase order issued', detail: `To ${SW.aboveLimit.supplier}` },
    { label: 'Buyer told', detail: 'Nadia Reyes' },
  ],
  checks: {
    title: 'What the Buying assistant prepared',
    rows: [
      {
        text: `${SW.aboveLimit.number} · ${SW.aboveLimit.supplier} · ${n(SW.aboveLimit.quantity)} × ${SW.aboveLimit.part} ${SW.aboveLimit.partName} at ${usd2(SW.aboveLimit.unitPrice)} · ${money(SW.aboveLimit.amount)}`,
        tone: 'neutral',
      },
      { text: `Requisition approved by the budget owner on ${SW.aboveLimit.requisitionApprovedOn}`, tone: 'ok' },
      { text: `Price matches the agreement with ${SW.aboveLimit.supplier}`, tone: 'ok' },
      { text: 'Supplier is active, bank verified', tone: 'ok' },
      { text: `Above the ${money(S2P_STORY.buyerLimit)} buyer limit, so the Procurement operations lead decides`, tone: 'amber' },
    ],
    authorityLabel: 'purchase order',
  },
  activity: [],
};

/**
 * Section 4.3: S2P-6124. Two variants: raised while S2P-6109 is open (3 invoices held), or after
 * it was approved (no hold, a first payment to the changed account, and the CFO second).
 */
function paymentRunCase(bankChangeOpen: boolean): CaseDetail {
  const p = SW.payments;
  const rows: CaseCheckRow[] = [
    { text: `${p.matchedInvoices} invoices are matched and due by ${p.runDate} · ${money(p.matchedAmount)}`, tone: 'neutral' },
    ...(bankChangeOpen
      ? ([
          { text: `${p.held} invoices held · ${bank.supplier} · ${money(p.heldAmount)} · bank change ${bank.caseId} is open`, tone: 'amber' },
          { text: `${p.proposedInvoices} invoices proposed for payment · ${money(p.proposedAmount)}`, tone: 'ok' },
          { text: 'No first payment to a changed bank account', tone: 'ok' },
        ] satisfies CaseCheckRow[])
      : ([
          { text: `${p.matchedInvoices} invoices proposed for payment · ${money(p.matchedAmount)}`, tone: 'ok' },
          { text: `1 first payment to a changed bank account · ${bank.supplier} · ${money(p.heldAmount)}`, tone: 'amber' },
        ] satisfies CaseCheckRow[])),
    { text: `1 first payment to a new supplier · ${money(p.newSupplierAmount)} · bank verified by call-back on ${p.newSupplierVerifiedOn}`, tone: 'amber' },
    { text: `${p.discounts} early payment discounts taken · ${money(p.discountSaved)} saved`, tone: 'ok' },
    { text: `Largest payment · ${money(p.largestPayment)}`, tone: 'neutral' },
  ];
  return {
    facts: {},
    businessDates: [`Payment run ${p.runDate}`],
    // PR 17: the run date stays true whatever is chosen (a rejected proposal is rebuilt for the same run).
    businessDatesAfter: { 'approve-proposal': [`Payment run ${p.runDate}`], 'reject-proposal': [`Payment run ${p.runDate}`] },
    laterSteps: [
      { label: 'Payment file created', detail: 'By the system job, after release' },
      { label: 'Payments matched', detail: 'To the bank statement' },
    ],
    checks: {
      title: 'What is in the proposal',
      rows,
      line: `The ${money(po.dutyPayment.amount)} duty on lot ${receipt.lot} is paid separately through the customs broker and is not in this proposal.`,
      authorityLabel: 'payment run release',
    },
    activity: [],
  };
}

const SWITCH_ON_DETAILS: Readonly<Record<string, (record?: Pick<OperationalCase, 'relatedIds' | 'secondApproval'>) => CaseDetail>> = {
  [SW.sourcing.caseId]: () => SOURCING_CASE,
  [SW.drafts.caseId]: (record) => draftsCase((record?.relatedIds ?? [bank.caseId]).includes(bank.caseId)),
  [SW.aboveLimit.caseId]: () => PO_4517_CASE,
  // The changed-bank-account variant is the one route() gave a second approver (the CFO).
  [SW.payments.caseId]: (record) => paymentRunCase(!record?.secondApproval),
};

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
  [batch.caseId]: FIRST_CYCLE_BATCH_CASE,
  [price.caseId]: FIRST_CYCLE_PRICE_CASE,
  [short.caseId]: FIRST_CYCLE_SHORT_CASE,
  [noPo.caseId]: FIRST_CYCLE_NO_PO_CASE,
  'S2P-6106': WAITING_FOR_RECEIPT_CASE,
  'S2P-6107': CLEARED_CASE,
};

/**
 * The case page content for a case id, or undefined when there is none. The cases the
 * switched-on digital employees raise read their record (D2): S2P-6122's hold and S2P-6124's
 * variant depend on the bank change S2P-6109 at the time they were raised.
 */
export function getCaseDetail(
  caseId: string,
  record?: Pick<OperationalCase, 'relatedIds' | 'secondApproval'>,
): CaseDetail | undefined {
  return CASE_DETAILS[caseId] ?? SWITCH_ON_DETAILS[caseId]?.(record);
}
