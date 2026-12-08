import { S2P_STORY } from './s2pStory';
import { dayShort } from '../utils/dayLabel';

/** The new organisation's go-live day, ISO: every go-live date on screen is written from it. */
export const GO_LIVE_DAY_ISO = '2026-06-15';

/**
 * The first case after go-live (S2P-0001, Mon 15 June): an invoice that matches a bill already
 * paid on supplier, number and amount, but quotes no purchase order. Only some details match,
 * so it is not stopped without a person: it goes to the AP lead (R8, section 4.4 why line).
 * Placeholder figures (D5); the supplier is the story's duplicate-invoice supplier.
 */
export const FIRST_DAY_DUPLICATE = {
  caseId: 'S2P-0001',
  supplier: S2P_STORY.duplicateInvoice.supplier,
  invoice: '77318',
  amount: 8_900,
  /** The purchase order on the bill already paid; the new invoice quotes none. */
  po: S2P_STORY.duplicateInvoice.po,
  receivedAt: `${dayShort(GO_LIVE_DAY_ISO)} 08:14`,
  paidOn: 'Thu 28 May',
} as const;

/**
 * R9: the demo clock on the first day after go-live (Mon 15 June), after the first case was
 * raised (08:14) and taken (08:20). Decisions on the first day are written at this time, and
 * Home's header shows this date, so first-day mode reads the set-up date throughout.
 */
export const FIRST_DAY_CLOCK = `${GO_LIVE_DAY_ISO}T08:30`;
