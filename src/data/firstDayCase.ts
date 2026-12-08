import { S2P_STORY } from './s2pStory';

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
  receivedAt: 'Mon 15 Jun 08:14',
  paidOn: 'Thu 28 May',
} as const;
