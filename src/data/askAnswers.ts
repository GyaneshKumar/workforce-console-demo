// Ask (K11, R9): recorded answers written from the seeded story. Each answer is a list of facts,
// and each fact says what a person must be able to see for it to be told (`needs`: a stage, a
// purchasing category, a case). src/access/askFilter.ts drops every fact the asker may not see
// with can(person, 'case.view', ...) before the answer is composed. Figures come from S2P_STORY.

import { PURCHASING_CATEGORIES } from './access/assignments';
import { money, S2P_STORY } from './s2pStory';
import type { S2PStage } from '../types/access';

export interface AskNeeds {
  stage: S2PStage;
  category?: string;
  /** The fact is about this case: shown only to people who may view the case. */
  caseId?: string;
}

export interface AskFact {
  text: string;
  needs: AskNeeds;
}

export interface RecordedAnswer {
  id: string;
  /** The suggested question, word for word. */
  prompt: string;
  /** Words that make a typed question this one. */
  keywords: string[];
  /** Said before the facts, from the number of facts the asker may see. */
  lead?: (shown: number) => string;
  facts: AskFact[];
  /** "Answered from ...": names only what the answer used. */
  sourceNote: string;
  /** The digital employee whose records the answer reads. */
  actorName: string;
}

const { po4471, paymentRun, weeklyInvoices, tolerance, waitingForReceipt, po4502, supplierActivation } = S2P_STORY;
const [SEMICONDUCTORS, PACKAGING] = PURCHASING_CATEGORIES;

export const RECORDED_ANSWERS: readonly RecordedAnswer[] = [
  {
    id: 'invoices-waiting',
    prompt: 'Which invoices are waiting on a person today?',
    keywords: ['waiting on a person', 'invoices are waiting', 'invoices waiting', 'invoice'],
    facts: [
      {
        text: `${weeklyInvoices.waitingForReceipt} invoices are waiting, both on ${waitingForReceipt.po} (${money(waitingForReceipt.amount)} together): they need the goods receipt from the Plant South dock before they can match (case S2P-6106).`,
        needs: { stage: 'invoice', caseId: 'S2P-6106' },
      },
      {
        text: `${weeklyInvoices.touchless} of this week's ${weeklyInvoices.total} invoices matched without a person, ${tolerance}, and the AP lead resolved ${weeklyInvoices.resolvedByPerson} match exceptions.`,
        needs: { stage: 'invoice' },
      },
      {
        text: `The ${po4471.supplier.shortName} invoice for ${po4471.purchaseOrder.number} (${money(po4471.supplierInvoice.amount)}) is matched and due 16 Dec; a matched invoice needs no approval.`,
        needs: { stage: 'invoice', caseId: 'S2P-6107' },
      },
      {
        text: `The next payment run, ${paymentRun.date}, has ${paymentRun.invoices} invoices for ${money(paymentRun.amount)}, with ${paymentRun.held} held for ${paymentRun.heldReason} that waits on the Supplier master lead (case S2P-6109).`,
        needs: { stage: 'pay' },
      },
    ],
    sourceNote: "Answered from this week's invoice match records",
    actorName: 'Exceptions analyst',
  },
  {
    id: 'duty-landed-cost',
    prompt: 'Why was the duty on lot L-2211 not in the landed cost?',
    keywords: ['l-2211', 'landed cost', 'duty'],
    facts: [
      {
        text: `The landed cost for ${po4471.purchaseOrder.number} assumed ${po4471.landedCost.assumedOrigin} origin, so it carried duty of ${money(po4471.landedCost.assumedDuty)} at ${money(po4471.landedCost.unitCost)} a unit.`,
        needs: { stage: 'invoice', category: SEMICONDUCTORS, caseId: 'S2P-6105' },
      },
      {
        text: `The entry summary, filed ${po4471.entrySummary.filedOn} by ${po4471.entrySummary.filedBy}, declares ${po4471.entrySummary.declaredOrigin} origin, which brings ${po4471.entrySummary.dutyLabel} of ${money(po4471.entrySummary.duty)}; with the duty the landed cost is ${money(po4471.landedCost.unitCostWithDuty)} a unit.`,
        needs: { stage: 'invoice', category: SEMICONDUCTORS, caseId: 'S2P-6105' },
      },
      {
        text: `The Trade compliance analyst found the difference this morning and raised case S2P-6105. The duty is paid as declared on ${po4471.dutyPayment.paidOn}; the Trade compliance lead decides whether Norvik claims it back once ${po4471.supplier.shortName}'s origin evidence is on the case. ${po4471.lastFilingDate.text}.`,
        needs: { stage: 'invoice', category: SEMICONDUCTORS, caseId: 'S2P-6105' },
      },
    ],
    sourceNote: 'Answered from the PO-4471 documents and case S2P-6105',
    actorName: 'Trade compliance analyst',
  },
  {
    id: 'suppliers-activation',
    prompt: 'Which suppliers are waiting for activation?',
    keywords: ['waiting for activation', 'suppliers are waiting', 'activation', 'kestrel'],
    facts: [
      {
        text: `${supplierActivation.supplier} is waiting for activation (case S2P-6104, Source and onboard 2.7), raised by the Onboarding specialist at 09:30 today. The Supplier master lead verifies the bank account by call-back and decides; the first order, ${money(supplierActivation.firstOrderAmount)}, is waiting.`,
        needs: { stage: 'source', category: SEMICONDUCTORS, caseId: 'S2P-6104' },
      },
      {
        text: `${po4471.supplier.name} is already active, with its bank account verified by call-back.`,
        needs: { stage: 'source', category: SEMICONDUCTORS, caseId: 'S2P-5980' },
      },
    ],
    sourceNote: 'Answered from the supplier onboarding records',
    actorName: 'Onboarding specialist',
  },
  {
    id: 'semiconductors-sourcing',
    prompt: 'Where does Semiconductors sourcing stand?',
    keywords: ['sourcing'],
    facts: [
      {
        text: `In Semiconductors, ${supplierActivation.supplier} was chosen as a new supplier and waits for activation before its first order of ${money(supplierActivation.firstOrderAmount)}.`,
        needs: { stage: 'source', category: SEMICONDUCTORS },
      },
      {
        text: 'The Power management ICs agreement ends 31 Dec, and no renewal has been started yet.',
        needs: { stage: 'source', category: SEMICONDUCTORS },
      },
    ],
    sourceNote: 'Answered from the Semiconductors sourcing records',
    actorName: 'Sourcing analyst',
  },
  {
    id: 'orders-waiting',
    prompt: 'Which purchase orders are waiting for approval?',
    keywords: ['purchase order', 'orders', 'po-4502', 'buyer limit'],
    facts: [
      {
        text: `${po4502.number} for ${money(po4502.amount)} to ${po4502.supplier} is above the ${money(S2P_STORY.buyerLimit)} buyer limit, so it waits for the Procurement operations lead (case S2P-3102).`,
        needs: { stage: 'order', category: SEMICONDUCTORS, caseId: 'S2P-3102' },
      },
    ],
    sourceNote: 'Answered from the purchase order records',
    actorName: 'Buying assistant',
  },
  {
    id: 'agreements-ending',
    prompt: 'Which supplier agreements end before 31 December?',
    keywords: ['agreement', 'agreements', 'contract'],
    lead: (n) => `${n === 1 ? 'One agreement' : `${n} agreements`} you can see ${n === 1 ? 'ends' : 'end'} before 31 December.`,
    facts: [
      { text: 'Corrugated cartons: the agreement ends 31 Dec. No case yet.', needs: { stage: 'source', category: PACKAGING } },
      { text: 'Stretch film: the agreement ends 15 Dec. No case yet.', needs: { stage: 'source', category: PACKAGING } },
      { text: 'Power management ICs: the agreement ends 31 Dec. No case yet.', needs: { stage: 'source', category: SEMICONDUCTORS } },
    ],
    sourceNote: 'Answered from the supplier agreements',
    actorName: 'Sourcing analyst',
  },
];

/** "Build the query yourself": each subject reads one recorded answer, filtered the same way. */
export const ASK_QUERY_SUBJECTS: readonly { label: string; answerId: string }[] = [
  { label: 'Supplier onboarding', answerId: 'suppliers-activation' },
  { label: 'Three-way match', answerId: 'invoices-waiting' },
  { label: 'Purchase orders', answerId: 'orders-waiting' },
];
