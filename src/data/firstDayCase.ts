import { S2P_STORY } from './s2pStory';
import { dayShort } from '../utils/dayLabel';

/** The new organisation's go-live day, ISO: every go-live date on screen is written from it. */
export const GO_LIVE_DAY_ISO = '2026-06-15';

/**
 * The first case after go-live (S2P-0001, Mon 15 June): an exact duplicate of an invoice already
 * posted and paid, same supplier, number, amount and purchase order. In "proposes only" even an
 * exact duplicate is confirmed by a person, the AP lead (rohan-s2p-process.md 14.1).
 * Placeholder figures (D5); the supplier is the story's duplicate-invoice supplier.
 */
export const FIRST_DAY_DUPLICATE = {
  caseId: 'S2P-0001',
  supplier: S2P_STORY.duplicateInvoice.supplier,
  invoice: '77318',
  amount: 8_900,
  /** The purchase order on the bill already paid, quoted again on the new invoice. */
  po: S2P_STORY.duplicateInvoice.po,
  receivedAt: `${dayShort(GO_LIVE_DAY_ISO)} 08:14`,
  paidOn: 'Thu 28 May',
} as const;

/**
 * rohan-s2p-process.md 14.1: every invoice the first cycle read, accounted for. 41 invoices,
 * $146,810: 33 matched (one batch case), 1 exact duplicate (S2P-0001), 2 match exceptions, 1
 * without a purchase order, 4 waiting for a receipt. Illustrative figures (D5).
 */
export const FIRST_CYCLE = {
  read: 41,
  total: 146_810,
  /** 33 matched within tolerance: one batch case for the AP lead while in "proposes only". */
  matched: { caseId: 'S2P-0002', count: 33, amount: 118_400, suppliers: 21, largest: 14_200, raisedAt: '08:18' },
  duplicate: { count: 1, amount: FIRST_DAY_DUPLICATE.amount },
  /** A price difference: invoiced above the purchase order price. */
  priceDifference: { caseId: 'S2P-0003', supplier: 'Corvane Electronics', invoice: 'CE-55120', po: 'PO-4391', amount: 6_200, poAmount: 5_890, difference: 310, raisedAt: '08:15' },
  /** A short receipt: 500 invoiced, 480 received. */
  shortReceipt: { caseId: 'S2P-0004', supplier: 'Orrin Plastics', invoice: 'OP-30944', po: 'PO-4396', amount: 1_150, invoiced: 500, received: 480, raisedAt: '08:16' },
  /** An invoice that quotes no purchase order. */
  withoutPo: { caseId: 'S2P-0005', supplier: 'Halvard Facility Services', invoice: 'HFS-1187', amount: 2_400, raisedAt: '08:17' },
  /** Match the purchase order; the goods receipt is not recorded yet. No case yet. */
  waiting: { count: 4, amount: 9_760, workingDays: 2 },
} as const;

/** The invoices the Exceptions analyst would check: everything not matched (14.2: 8 of 41). */
export const FIRST_CYCLE_NOT_MATCHED = FIRST_CYCLE.read - FIRST_CYCLE.matched.count;

/**
 * R9: the demo clock on the first day after go-live (Mon 15 June), after the first case was
 * raised (08:14) and taken (08:20). Decisions on the first day are written at this time, and
 * Home's header shows this date, so first-day mode reads the set-up date throughout.
 */
export const FIRST_DAY_CLOCK = `${GO_LIVE_DAY_ISO}T08:30`;

/** Lead ruling (14.3 B): what the set-up tour's month-end card says once the tour decided the first day's cases. */
export const FIRST_DAY_DECIDED_SENTENCE = "In the weeks before month-end the AP lead and the Controller decided the first day's five cases.";
