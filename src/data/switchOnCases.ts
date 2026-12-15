// rohan-digital-employees.md sections 4.1 to 4.3 and prompt D2 (section 8 wins): the four cases
// the Sourcing analyst, the Buying assistant and the Payments & close analyst raise when the
// presenter switches them on. They are not in the opening state: `switchOnCases()` builds them,
// through `seedCase()` and so through route(), from the state of the bank change S2P-6109 at the
// moment they are raised. Figures are illustrative (Rohan).

import { PURCHASING_CATEGORIES } from './access/assignments';
import { digitalRaiser, seedCase } from './s2pCases';
import { money, S2P_STORY } from './s2pStory';
import type { OperationalCase } from '../types/console';
import type { RoleId } from '../types/access';

const BANK = S2P_STORY.bankChange;
const RUN = S2P_STORY.paymentRun;

/** The figures of the four cases, in one place: pages and outcomes read them from here. */
export const SWITCH_ON_STORY = {
  sourcing: {
    caseId: 'S2P-6121',
    year: 2027,
    itemGroup: 'corrugated cartons',
    supplier: 'Halden Packaging',
    amount: 184_000,
    category: PURCHASING_CATEGORIES[1],
    agreementEnds: '31 Dec',
    todayPrice: 193_700,
    quotes: [
      { supplier: 'Halden Packaging', amount: 184_000, note: "5% below today's price", leadDays: 10, onTime: 98, recommended: true },
      { supplier: 'Orrin Plastics', amount: 191_500, leadDays: 12, onTime: 94 },
    ],
    didNotQuote: 'Corvane Electronics',
  },
  drafts: {
    caseId: 'S2P-6122',
    amount: 21_460,
    orders: [
      { number: 'PO-4511', supplier: 'Marlow Industrial Supply', amount: 6_240 },
      { number: 'PO-4512', supplier: 'Halden Packaging', amount: 3_980 },
      { number: 'PO-4513', supplier: 'Corvane Electronics', amount: 8_120 },
      { number: 'PO-4514', supplier: BANK.supplier, amount: 3_120 },
    ],
    buyerId: 'nadia-reyes',
  },
  aboveLimit: {
    caseId: 'S2P-6123',
    number: 'PO-4517',
    supplier: 'Marlow Industrial Supply',
    quantity: 2_100,
    part: 'NVK-HS-0420',
    partName: 'heat sinks',
    unitPrice: 13,
    amount: 27_300,
    requisitionApprovedOn: 'Mon 16 Nov',
    buyerId: 'nadia-reyes',
  },
  payments: {
    caseId: 'S2P-6124',
    runDate: RUN.date,
    matchedInvoices: RUN.invoices,
    matchedAmount: RUN.amount,
    held: RUN.held,
    heldAmount: RUN.heldAmount,
    proposedInvoices: RUN.invoices - RUN.held,
    proposedAmount: RUN.amount - RUN.heldAmount,
    newSupplierAmount: 2_180,
    newSupplierVerifiedOn: 'Thu 12 Nov',
    discounts: 2,
    discountSaved: 412,
    largestPayment: 38_900,
  },
} as const;

/** The three digital employees the Demo controls switch on, and the role each runs under. */
export const SWITCHED_ON_EMPLOYEES: readonly { id: string; runsUnderRoleId: RoleId }[] = [
  { id: 'emp-sourcing-analyst', runsUnderRoleId: 'category-manager' },
  { id: 'emp-buying-assistant', runsUnderRoleId: 'buyer' },
  { id: 'emp-payment-assistant', runsUnderRoleId: 'controller' },
];

/** The draft held while the bank change for its supplier is open. */
export const HELD_DRAFT = SWITCH_ON_STORY.drafts.orders[3];

const SOURCING = digitalRaiser('emp-sourcing-analyst');
const BUYING = digitalRaiser('emp-buying-assistant');
const PAYMENTS = digitalRaiser('emp-payment-assistant');

const RAISED_LINE = 'raised this case. It is in proposes only, so nothing is carried out without a person.';

export interface SwitchOnContext {
  /** ISO local time of the demo clock: every case is raised now, with the routing row's time limit. */
  raisedAt: string;
  /** Whether the bank change S2P-6109 is still open: it holds PO-4514 and three invoices. */
  bankChangeOpen: boolean;
}

/** The four cases as raised at `raisedAt`, from the state of S2P-6109 then. */
export function switchOnCases({ raisedAt, bankChangeOpen }: SwitchOnContext): OperationalCase[] {
  const time = raisedAt.slice(11, 16);
  const s = SWITCH_ON_STORY;
  const raised = (employeeId: string, runningUnderRoleId: RoleId) => [
    { at: time, actor: { kind: 'digital' as const, employeeId, runningUnderRoleId }, text: RAISED_LINE },
  ];
  const p = s.payments;
  const invoices = bankChangeOpen ? p.proposedInvoices : p.matchedInvoices;
  const amount = bankChangeOpen ? p.proposedAmount : p.matchedAmount;
  return [
    seedCase({
      id: s.sourcing.caseId,
      title: `Award ${s.sourcing.year} ${s.sourcing.itemGroup} to ${s.sourcing.supplier}?`,
      caseType: 'sourcing-recommendation',
      stage: 'source',
      stageLine: 'Source and onboard 2.1',
      department: 'Procurement',
      raisedBy: { ...SOURCING },
      raisedByLabel: 'Sourcing analyst',
      raisedAt,
      amount: s.sourcing.amount,
      category: s.sourcing.category,
      status: 'Needs a person',
      severity: 'Medium',
      needsDecision: true,
      businessDeadline: `Agreement ends ${s.sourcing.agreementEnds}`,
      summary: `Three quotes compared for ${s.sourcing.year} ${s.sourcing.itemGroup}. ${s.sourcing.supplier} is ${money(s.sourcing.amount)} a year, 5% below today's price.`,
      proposedAction: `The Sourcing analyst drafts the ${s.sourcing.year} price agreement at ${money(s.sourcing.amount)} a year.`,
      activity: raised('emp-sourcing-analyst', 'category-manager'),
    }),
    seedCase({
      id: s.drafts.caseId,
      title: `Confirm ${s.drafts.orders.length} draft purchase orders, ${money(s.drafts.amount)} together?`,
      caseType: 'draft-po-confirmation',
      stage: 'order',
      stageLine: 'Order 3.1',
      department: 'Procurement',
      raisedBy: { ...BUYING },
      raisedByLabel: 'Buying assistant',
      raisedAt,
      amount: s.drafts.amount,
      status: 'Needs a person',
      severity: 'Medium',
      needsDecision: true,
      businessDeadline: null,
      summary: `The Buying assistant drafted ${s.drafts.orders.length} purchase orders at agreed prices.${bankChangeOpen ? ` ${HELD_DRAFT.number} is held: a bank change for ${HELD_DRAFT.supplier} is open (${BANK.caseId}).` : ''}`,
      proposedAction: bankChangeOpen
        ? `The ${s.drafts.orders.length - 1} purchase orders without a hold are sent to their suppliers.`
        : `The ${s.drafts.orders.length} purchase orders are sent to their suppliers.`,
      // The hold is read from here: related to S2P-6109 only while that case is open.
      relatedIds: bankChangeOpen ? [BANK.caseId] : [],
      activity: raised('emp-buying-assistant', 'buyer'),
    }),
    seedCase({
      id: s.aboveLimit.caseId,
      title: `Approve ${s.aboveLimit.number} for ${money(s.aboveLimit.amount)}, above the ${money(S2P_STORY.buyerLimit)} buyer limit?`,
      caseType: 'po-above-buyer-cap',
      stage: 'order',
      stageLine: 'Order 3.1',
      department: 'Procurement',
      raisedBy: { ...BUYING },
      raisedByLabel: 'Buying assistant',
      raisedAt,
      amount: s.aboveLimit.amount,
      status: 'Needs a person',
      severity: 'Medium',
      needsDecision: true,
      businessDeadline: null,
      summary: `${s.aboveLimit.number} · ${s.aboveLimit.supplier} · ${s.aboveLimit.quantity.toLocaleString('en-US')} × ${s.aboveLimit.part} ${s.aboveLimit.partName} at ${money(s.aboveLimit.unitPrice)} · ${money(s.aboveLimit.amount)}. Above the ${money(S2P_STORY.buyerLimit)} buyer limit, so the Procurement operations lead decides.`,
      proposedAction: `${s.aboveLimit.number} is issued to ${s.aboveLimit.supplier} for ${money(s.aboveLimit.amount)}.`,
      activity: raised('emp-buying-assistant', 'buyer'),
    }),
    seedCase({
      id: p.caseId,
      title: `Approve Friday's payment proposal: ${invoices} invoices, ${money(amount)}?`,
      caseType: 'payment-run-release',
      stage: 'pay',
      stageLine: 'Pay 6.1',
      department: 'Finance',
      raisedBy: { ...PAYMENTS },
      raisedByLabel: 'Payments & close analyst',
      raisedAt,
      amount,
      // Section 4.3: after S2P-6109 is approved, the run holds a first payment to a changed bank account.
      holdsFirstPaymentToChangedBankAccount: !bankChangeOpen,
      status: 'Needs a person',
      severity: 'Medium',
      needsDecision: true,
      businessDeadline: `Payment run ${p.runDate}`,
      summary: `${invoices} invoices proposed for payment on ${p.runDate}, ${money(amount)}.`,
      proposedAction: `The ${invoices} invoices are released on ${p.runDate}.`,
      relatedIds: [BANK.caseId],
      activity: raised('emp-payment-assistant', 'controller'),
    }),
  ];
}

/** Rohan D2: the four cases as data, outside the opening list (S2P-6109 open, as at the opening state). */
export const SWITCH_ON_CASES: readonly OperationalCase[] = switchOnCases({ raisedAt: S2P_STORY.now, bankChangeOpen: true });
