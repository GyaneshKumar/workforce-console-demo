import { FlowStage } from '../types/console';
import { money, S2P_STORY, S2PStageName } from './s2pStory';

export type S2PActorKind = 'digital' | 'person' | 'system' | 'external';

export type StepRunPhase = 'idle' | 'pending' | 'running' | 'done' | 'failed' | 'blocked';

export interface S2PStep {
  id: string;
  code: string;
  stageIndex: number;
  title: string;
  actorKind: S2PActorKind;
  jobTitle: string;
  secondaryRole?: string;
  /**
   * The digital employee that performs this step, or is designed to (build spec section 2,
   * "Performed by"). Equals `jobTitle` when `actorKind` is 'digital'.
   */
  digitalEmployee?: string;
  live: boolean;
  /**
   * Kiran 14.3 point 6: set while its digital employee is disabled (or paused until its owner
   * resumes it): "Digital employee disabled. Done by AP lead by hand." The published step is not edited.
   */
  disabledLine?: string;
  /** The chip shown in place of "Live" while `disabledLine` is set: "Disabled" or "Paused". */
  disabledChip?: string;
  /** A control point, marked with a "Control" label on the whole map (build spec section 2). */
  control?: boolean;
  /** Hand-off label shown above the arrow leaving this step to the next step in the stage */
  forwardHandOff?: string;
  /** Plain one-sentence explanation shown in the step detail panel */
  plainSentence: string;
  reads: string;
  produces: string;
  authorityLabel: 'May do alone' | 'Decision made here';
  authorityDetail: string;
  workings: string;
  countBeforeRun: string;
  countAfterRun: string;
  doneHeadline: string;
  postRunPhase?: 'done' | 'failed' | 'blocked';
  pendingDecisionsAfterRun?: number;
  blockedReason?: string;
}

export interface S2PBackArrow {
  id: string;
  fromStepId: string;
  toStepId: string;
  label: string;
}

export interface S2PStage {
  index: number;
  name: string;
  resultBeforeRun: string;
  resultAfterRun: string;
  incomingChip?: string;
  outgoingChip?: string;
  steps: S2PStep[];
  backArrows: S2PBackArrow[];
}

/** The six stage names, in order (build spec section 2). Import these wherever a stage name is data. */
export const S2P_STAGE_NAMES: readonly S2PStageName[] = [
  'Need',
  'Source and onboard',
  'Order',
  'Receive',
  'Invoice',
  'Pay',
];

/** The steps marked "Control" on the whole map (build spec section 2, notes for the Flow page). */
export const S2P_CONTROL_STEP_CODES: readonly string[] = ['1.3', '2.7', '2.9', '3.1', '5.2', '6.2'];

/**
 * Analyst answers 13.1: steps that keep active suppliers up to date. They are not on the path
 * of a purchase, so the whole map shows them as a separate pair under "Ongoing", with no arrows.
 */
export const S2P_ONGOING_STEP_IDS: readonly string[] = ['2.8', '2.9'];
export const S2P_ONGOING_HEADING = 'Ongoing';

/** Analyst answers 13.1: stage 2 is a branch off the main path from Need to Order. */
export const S2P_BRANCH_STAGE_INDEX = 2;
export const S2P_MAIN_PATH_LABEL = 'supplier and price already agreed';
export const S2P_BRANCH_IN_LABEL = 'new supplier or new price';
export const S2P_BRANCH_OUT_LABEL = 'supplier active';

export interface S2PMapEdge {
  from: string;
  to: string;
  label?: string;
  kind: 'main' | 'branch' | 'back';
}

export function isS2POngoingStep(stepId: string): boolean {
  return S2P_ONGOING_STEP_IDS.includes(stepId);
}

/**
 * The arrows of the whole map (analyst answers 13.1): each stage's path steps in sequence,
 * the main path from the end of Need straight to Order, stage 2 as a branch that rejoins it,
 * the back arrows dashed, and no arrow to or from the ongoing steps.
 */
export function s2pWholeMapEdges(stages: readonly S2PStage[]): S2PMapEdge[] {
  const edges: S2PMapEdge[] = [];
  const pathOf = (st: S2PStage) => st.steps.filter((s) => !isS2POngoingStep(s.id));
  const isBranch = (st: S2PStage) => st.index === S2P_BRANCH_STAGE_INDEX;

  stages.forEach((st) => {
    const path = pathOf(st);
    path.forEach((step, i) => {
      const next = path[i + 1];
      if (next) edges.push({ from: step.id, to: next.id, label: step.forwardHandOff, kind: isBranch(st) ? 'branch' : 'main' });
    });
  });

  const mainStages = stages.filter((st) => !isBranch(st) && pathOf(st).length > 0);
  mainStages.forEach((st, i) => {
    const next = mainStages[i + 1];
    if (!next) return;
    const last = pathOf(st)[pathOf(st).length - 1];
    const first = pathOf(next)[0];
    const branch = stages.find((b) => isBranch(b) && b.index > st.index && b.index < next.index);
    const branchPath = branch ? pathOf(branch) : [];
    if (branchPath.length === 0) {
      edges.push({ from: last.id, to: first.id, label: last.forwardHandOff, kind: 'main' });
      return;
    }
    edges.push({ from: last.id, to: first.id, label: S2P_MAIN_PATH_LABEL, kind: 'main' });
    edges.push({ from: last.id, to: branchPath[0].id, label: S2P_BRANCH_IN_LABEL, kind: 'branch' });
    edges.push({ from: branchPath[branchPath.length - 1].id, to: first.id, label: S2P_BRANCH_OUT_LABEL, kind: 'branch' });
  });

  stages.forEach((st) => {
    st.backArrows.forEach((b) => {
      if (isS2POngoingStep(b.fromStepId) || isS2POngoingStep(b.toStepId)) return;
      edges.push({ from: b.fromStepId, to: b.toStepId, label: b.label, kind: 'back' });
    });
  });

  return edges;
}

export const S2P_MISSION =
  'Buy what Norvik needs from approved suppliers and pay it right the first time.';

export const S2P_STAGE_STRIP_NOTE =
  'Source and onboard is only for a new supplier or a new price. Most requisitions go from Need straight to Order.';

const STORY = S2P_STORY;
const PO = STORY.po4471;
const WEEK = STORY.weeklyInvoices;
const RUN = STORY.paymentRun;
const DUTY = money(PO.entrySummary.duty);
const LOT = PO.goodsReceipt.lot;
const BUYER_LIMIT = money(STORY.buyerLimit);
/** USD. Trade compliance lead decides a duty difference above this (build spec section 2, step 5.4). */
export const S2P_DUTY_DECISION_LIMIT = 1_000;
const DUTY_DECISION_LIMIT = money(S2P_DUTY_DECISION_LIMIT);
/** The CFO is second approver of a payment run above this (build spec section 2, step 6.2). */
const CFO_SECOND_APPROVER_LIMIT = money(1_000_000);
const PART_LINE = `${PO.purchaseOrder.quantity.toLocaleString('en-US')} × ${STORY.part.number}`;

function stageStripRow(name: S2PStageName) {
  const row = STORY.stageStrip.find((r) => r.stage === name);
  if (!row) throw new Error(`No stage strip row for ${name}`);
  return row;
}

function timelineWhen(stage: S2PStageName): string {
  const row = STORY.timeline.find((r) => r.stage === stage);
  if (!row) throw new Error(`No timeline row for ${stage}`);
  return row.when;
}

function resultAfter(name: S2PStageName): string {
  return stageStripRow(name).line;
}

const SCREENINGS = STORY.homeTiles.screenings;

export const S2P_STAGES: S2PStage[] = [
  {
    index: 1,
    name: S2P_STAGE_NAMES[0],
    resultBeforeRun: 'Manual today',
    resultAfterRun: resultAfter('Need'),
    incomingChip: 'Purchase request',
    outgoingChip: 'To Order: approved requisition',
    steps: [
      {
        id: '1.1',
        code: '1.1',
        stageIndex: 1,
        title: 'Raise a purchase request',
        actorKind: 'person',
        jobTitle: 'Requester',
        digitalEmployee: 'Requisition assistant',
        secondaryRole: 'Requisition assistant · designed',
        live: false,
        forwardHandOff: 'purchase request',
        plainSentence: `A requester asks for what the business needs, for example ${PART_LINE} driver chips for Plant North.`,
        reads: 'Plant need, date needed',
        produces: 'Purchase request',
        authorityLabel: 'May do alone',
        authorityDetail: 'The requester states the need. No spend is committed here.',
        workings: 'Captures the part, quantity, cost centre and the date it is needed.',
        countBeforeRun: '0 requests today',
        countAfterRun: '12 requests today',
        doneHeadline: '12 requests',
      },
      {
        id: '1.2',
        code: '1.2',
        stageIndex: 1,
        title: 'Create the requisition and check budget',
        actorKind: 'person',
        jobTitle: 'Buyer',
        digitalEmployee: 'Requisition assistant',
        secondaryRole: 'Requisition assistant · designed',
        live: false,
        forwardHandOff: 'requisition',
        plainSentence: 'A buyer turns the request into a requisition and checks that the cost centre has budget for it.',
        reads: 'Purchase request, cost centre budget',
        produces: 'Requisition with budget checked',
        authorityLabel: 'May do alone',
        authorityDetail: 'The buyer prepares the requisition. The spend is approved in 1.3.',
        workings: 'Checks the cost centre budget for the requisition amount and flags any overrun to the budget owner.',
        countBeforeRun: '0 requisitions today',
        countAfterRun: stageStripRow('Need').line,
        doneHeadline: '12 requisitions',
      },
      {
        id: '1.3',
        code: '1.3',
        stageIndex: 1,
        title: 'Approve the spend',
        actorKind: 'person',
        jobTitle: 'Budget owner',
        live: false,
        control: true,
        plainSentence: `The budget owner approves the spend before anything is bought. The requisition for ${PART_LINE} was approved on ${timelineWhen('Need')}.`,
        reads: 'Requisition, amount bands',
        produces: 'Approved requisition',
        authorityLabel: 'Decision made here',
        authorityDetail: 'Budget owner decides, by amount band.',
        workings: 'Routes to the budget owner for the amount band of the requisition. A returned requisition goes back to the requester.',
        countBeforeRun: '0 approved today',
        countAfterRun: '9 approved today · 3 with budget owners',
        doneHeadline: 'Spend approved',
        pendingDecisionsAfterRun: 0,
      },
    ],
    backArrows: [
      { id: 'b-1', fromStepId: '1.3', toStepId: '1.1', label: 'asked for clarification' },
    ],
  },
  {
    index: 2,
    name: S2P_STAGE_NAMES[1],
    resultBeforeRun: 'Digital employee',
    resultAfterRun: resultAfter('Source and onboard'),
    incomingChip: 'Only for a new supplier or a new price',
    outgoingChip: 'To Order: active supplier and agreed price',
    steps: [
      {
        id: '2.1',
        code: '2.1',
        stageIndex: 2,
        title: 'Compare quotes and recommend an award',
        actorKind: 'digital',
        jobTitle: 'Sourcing analyst',
        digitalEmployee: 'Sourcing analyst',
        secondaryRole: 'Sourcing analyst recommends · Category manager awards in 2.2',
        live: false,
        forwardHandOff: 'award recommendation',
        plainSentence: 'The Sourcing analyst is designed to compare supplier quotes and recommend an award to the Category manager.',
        reads: 'Approved requisition, supplier quotes',
        produces: 'Award recommendation',
        authorityLabel: 'May do alone',
        authorityDetail: 'Recommends only. The Category manager awards the supplier in 2.2.',
        workings: 'Not onboarded yet. Category managers compare quotes by hand today.',
        countBeforeRun: 'Not onboarded yet',
        countAfterRun: 'Not onboarded yet',
        doneHeadline: 'Done by hand today',
      },
      {
        id: '2.2',
        code: '2.2',
        stageIndex: 2,
        title: 'Award the supplier',
        actorKind: 'person',
        jobTitle: 'Category manager',
        live: false,
        forwardHandOff: 'awarded supplier',
        plainSentence: `The Category manager awards the business. The second source for ${STORY.part.number} was awarded to ${PO.supplier.shortName}.`,
        reads: 'Award recommendation, supplier quotes',
        produces: 'Awarded supplier',
        authorityLabel: 'Decision made here',
        authorityDetail: 'Category manager decides.',
        workings: 'The Category manager for the category awards: Semiconductors, or Packaging and indirect.',
        countBeforeRun: '0 awards today',
        countAfterRun: 'No awards waiting',
        doneHeadline: 'Awarded',
        pendingDecisionsAfterRun: 0,
      },
      {
        id: '2.3',
        code: '2.3',
        stageIndex: 2,
        title: 'Collect supplier documents',
        actorKind: 'digital',
        jobTitle: 'Onboarding specialist',
        digitalEmployee: 'Onboarding specialist',
        live: true,
        forwardHandOff: 'onboarding pack',
        plainSentence: 'The Onboarding specialist sends the onboarding pack to the new supplier and collects its tax, bank and ownership documents.',
        reads: 'Awarded supplier, supplier contact record',
        produces: 'Supplier document pack',
        authorityLabel: 'May do alone',
        authorityDetail: 'Sends the standard pack and chases missing documents on its own.',
        workings: 'Sends the pack, tracks what has come back and chases what is missing.',
        countBeforeRun: '0 packs today',
        countAfterRun: stageStripRow('Source and onboard').line,
        doneHeadline: '3 in onboarding',
      },
      {
        id: '2.4',
        code: '2.4',
        stageIndex: 2,
        title: 'Complete the risk and origin form',
        actorKind: 'external',
        jobTitle: 'Supplier',
        live: false,
        forwardHandOff: 'completed form',
        plainSentence: 'The supplier completes the risk and origin form and declares where its goods are made.',
        reads: 'Onboarding pack',
        produces: 'Completed risk and origin form',
        authorityLabel: 'May do alone',
        authorityDetail: 'The supplier attests that its answers are true.',
        workings: 'Completed in the supplier portal with the documents attached.',
        countBeforeRun: '0 forms today',
        countAfterRun: '2 forms in progress · 1 complete',
        doneHeadline: '2 in progress',
      },
      {
        id: '2.5',
        code: '2.5',
        stageIndex: 2,
        title: 'Check tax ID, sanctions screening and duplicates',
        actorKind: 'digital',
        jobTitle: 'Onboarding specialist',
        digitalEmployee: 'Onboarding specialist',
        live: true,
        forwardHandOff: 'check results',
        plainSentence: 'The Onboarding specialist checks the tax ID, screens the supplier and its owners against sanctions lists and looks for a duplicate supplier record.',
        reads: 'Completed form, tax registry, sanctions lists, supplier master',
        produces: 'Check results',
        authorityLabel: 'May do alone',
        authorityDetail: 'Runs read-only checks. Any hit goes to the Supplier master lead.',
        workings: 'Tax ID against the registry, sanctions screening of the supplier and its owners, and a duplicate check on name, tax ID and bank account.',
        countBeforeRun: '0 checked today',
        countAfterRun: '1 new supplier checked today · 0 hits',
        doneHeadline: '1 checked',
      },
      {
        id: '2.6',
        code: '2.6',
        stageIndex: 2,
        title: 'Sign the price agreement',
        actorKind: 'person',
        jobTitle: 'Category manager and supplier',
        digitalEmployee: 'Sourcing analyst',
        secondaryRole: 'Sourcing analyst drafts the agreement · designed',
        live: false,
        forwardHandOff: 'signed price agreement',
        plainSentence: 'The Category manager and the supplier sign the price agreement that purchase orders will use.',
        reads: 'Award, agreed prices',
        produces: 'Signed price agreement',
        authorityLabel: 'May do alone',
        authorityDetail: 'Both parties sign. The agreed prices then apply to purchase orders.',
        workings: 'Signed electronically. The agreed prices are loaded to the ERP.',
        countBeforeRun: '0 signed today',
        countAfterRun: 'No agreements waiting',
        doneHeadline: 'Signed',
      },
      {
        id: '2.7',
        code: '2.7',
        stageIndex: 2,
        title: 'Verify the bank account by call-back and activate the supplier',
        actorKind: 'person',
        jobTitle: 'Supplier master lead',
        live: false,
        control: true,
        forwardHandOff: 'active supplier',
        plainSentence: `The Supplier master lead calls the supplier back on a known number to confirm the bank account, then activates the supplier. ${PO.supplier.shortName} was activated on Fri 6 Nov.`,
        reads: 'Check results, bank details, signed price agreement',
        produces: 'Active supplier, bank verified by call-back',
        authorityLabel: 'Decision made here',
        authorityDetail: 'Supplier master lead decides.',
        workings: 'No supplier can be paid before the call-back. A pack with gaps goes back to the supplier for documents.',
        countBeforeRun: '0 pending decisions',
        countAfterRun: '1 supplier waiting for activation',
        doneHeadline: '1 waiting',
        pendingDecisionsAfterRun: 1,
      },
      {
        id: '2.8',
        code: '2.8',
        stageIndex: 2,
        title: 'Re-screen active suppliers every week',
        actorKind: 'digital',
        jobTitle: 'Onboarding specialist',
        digitalEmployee: 'Onboarding specialist',
        live: true,
        forwardHandOff: 'screening results',
        plainSentence: 'The Onboarding specialist re-screens every active supplier against sanctions lists each week.',
        reads: 'Active suppliers, sanctions lists',
        produces: 'Weekly screening results',
        authorityLabel: 'May do alone',
        authorityDetail: 'Re-screens on its own. Any hit goes to the Supplier master lead.',
        workings: `${SCREENINGS.value} ${SCREENINGS.label} ${SCREENINGS.period} · ${SCREENINGS.note}.`,
        countBeforeRun: '0 screened today',
        countAfterRun: `${SCREENINGS.value} re-screened ${SCREENINGS.period} · 0 hits`,
        doneHeadline: `${SCREENINGS.value} passed`,
      },
      {
        id: '2.9',
        code: '2.9',
        stageIndex: 2,
        title: "Change a supplier's bank details",
        actorKind: 'digital',
        jobTitle: 'Onboarding specialist',
        digitalEmployee: 'Onboarding specialist',
        secondaryRole: 'Onboarding specialist prepares · Supplier master lead, then Controller decide',
        live: true,
        control: true,
        plainSentence: 'When a supplier asks to change its bank details, the Onboarding specialist prepares the change and the call-back. Two people approve it before any payment uses the new account.',
        reads: 'Change request, current bank details, call-back record',
        produces: 'Bank change ready for approval',
        authorityLabel: 'Decision made here',
        authorityDetail: 'Onboarding specialist prepares. Supplier master lead decides, then the Controller approves as second approver.',
        workings: `Payments to the supplier are held while the change is open: ${RUN.held} invoices in the ${RUN.date} run.`,
        countBeforeRun: '0 changes today',
        countAfterRun: '1 bank change waiting on Supplier master lead',
        doneHeadline: '1 waiting',
        pendingDecisionsAfterRun: 1,
      },
    ],
    backArrows: [
      { id: 'b-2', fromStepId: '2.7', toStepId: '2.3', label: 'asked for documents' },
    ],
  },
  {
    index: 3,
    name: S2P_STAGE_NAMES[2],
    resultBeforeRun: 'Manual today',
    resultAfterRun: resultAfter('Order'),
    incomingChip: 'From Need: approved requisition',
    outgoingChip: 'To Receive: issued purchase order',
    steps: [
      {
        id: '3.1',
        code: '3.1',
        stageIndex: 3,
        title: 'Create the purchase order and approve it above the buyer limit',
        actorKind: 'person',
        jobTitle: 'Buyer',
        digitalEmployee: 'Buying assistant',
        secondaryRole: 'Buying assistant designed',
        live: false,
        control: true,
        forwardHandOff: 'approved purchase order',
        plainSentence: `The buyer creates the purchase order from the approved requisition. Above the ${BUYER_LIMIT} buyer limit the Procurement operations lead approves it, as for ${PO.purchaseOrder.number} at ${money(PO.purchaseOrder.amount)}.`,
        reads: 'Approved requisition, price agreement, active supplier',
        produces: 'Approved purchase order',
        authorityLabel: 'Decision made here',
        authorityDetail: `Procurement operations lead decides above the ${BUYER_LIMIT} buyer limit.`,
        workings: `Up to ${BUYER_LIMIT} the buyer's purchase order goes straight to issue. Above it, it waits for the Procurement operations lead. The Buying assistant is designed to draft purchase orders.`,
        countBeforeRun: '0 pending decisions',
        countAfterRun: stageStripRow('Order').line,
        doneHeadline: '1 waiting',
        pendingDecisionsAfterRun: 1,
      },
      {
        id: '3.2',
        code: '3.2',
        stageIndex: 3,
        title: 'Issue the purchase order and confirm it with the supplier',
        actorKind: 'person',
        jobTitle: 'Buyer',
        digitalEmployee: 'Buying assistant',
        secondaryRole: 'Buying assistant sends and chases · designed',
        live: false,
        plainSentence: "The buyer sends the approved purchase order and records the supplier's confirmation of quantity, price and date.",
        reads: 'Approved purchase order',
        produces: 'Issued and confirmed purchase order',
        authorityLabel: 'May do alone',
        authorityDetail: 'The buyer issues approved purchase orders only.',
        workings: PO.purchaseOrder.text,
        countBeforeRun: '0 issued today',
        countAfterRun: 'Confirmations up to date',
        doneHeadline: 'Issued',
      },
    ],
    backArrows: [],
  },
  {
    index: 4,
    name: S2P_STAGE_NAMES[3],
    resultBeforeRun: 'Manual today',
    resultAfterRun: resultAfter('Receive'),
    incomingChip: 'From Order: issued purchase order',
    outgoingChip: 'To Invoice: goods receipt',
    steps: [
      {
        id: '4.1',
        code: '4.1',
        stageIndex: 4,
        title: 'Record the goods receipt',
        actorKind: 'person',
        jobTitle: 'Receiving clerk',
        digitalEmployee: 'Receiving assistant',
        secondaryRole: 'Receiving assistant · designed',
        live: false,
        plainSentence: `The receiving clerk records what arrived at the dock against the purchase order: ${PO.goodsReceipt.text}.`,
        reads: 'Purchase order, delivery note',
        produces: 'Goods receipt',
        authorityLabel: 'May do alone',
        authorityDetail: 'Records quantities received. A short or missing receipt holds the invoice at 5.2.',
        workings: 'Records quantity, lot and dock against the purchase order line.',
        countBeforeRun: '0 receipts today',
        countAfterRun: stageStripRow('Receive').line,
        doneHeadline: `Lot ${LOT} received`,
      },
    ],
    backArrows: [],
  },
  {
    index: 5,
    name: S2P_STAGE_NAMES[4],
    resultBeforeRun: 'Digital employee',
    resultAfterRun: resultAfter('Invoice'),
    incomingChip: 'From Receive: goods receipt',
    outgoingChip: 'To Pay: matched invoices',
    steps: [
      {
        id: '5.1',
        code: '5.1',
        stageIndex: 5,
        title: 'Capture the invoice and stop duplicates',
        actorKind: 'digital',
        jobTitle: 'Exceptions analyst',
        digitalEmployee: 'Exceptions analyst',
        live: true,
        forwardHandOff: 'captured invoice',
        plainSentence: 'The Exceptions analyst reads each supplier invoice and stops any invoice that was already received.',
        reads: 'Supplier invoices, invoices already received',
        produces: 'Captured invoice',
        authorityLabel: 'May do alone',
        authorityDetail: 'Captures invoices and stops duplicates without a person.',
        workings: 'Compares supplier, invoice number, amount and date with invoices already received.',
        countBeforeRun: '0 invoices today',
        countAfterRun: `${WEEK.duplicatesStopped} duplicate stopped today`,
        doneHeadline: `${WEEK.duplicatesStopped} duplicate stopped`,
      },
      {
        id: '5.2',
        code: '5.2',
        stageIndex: 5,
        title: 'Three-way match: purchase order, receipt, invoice',
        actorKind: 'digital',
        jobTitle: 'Exceptions analyst',
        digitalEmployee: 'Exceptions analyst',
        live: true,
        control: true,
        forwardHandOff: 'match exception',
        plainSentence: `The Exceptions analyst matches each invoice to its purchase order and goods receipt. An invoice that agrees ${STORY.tolerance}, is scheduled for payment without a person.`,
        reads: 'Purchase order, goods receipt, captured invoice',
        produces: 'Matched invoice scheduled for payment, or a match exception',
        authorityLabel: 'May do alone',
        authorityDetail: 'Schedules a matched invoice at any amount, because the purchase order was approved. A difference outside the tolerance goes to the AP lead.',
        workings: `Tolerance: ${STORY.tolerance}. ${PO.purchaseOrder.number}: ${PO.supplierInvoice.status}.`,
        countBeforeRun: 'Not run yet today',
        countAfterRun: `${WEEK.touchless} matched this week, of ${WEEK.total}`,
        doneHeadline: 'Three-way match',
        postRunPhase: 'done',
      },
      {
        id: '5.3',
        code: '5.3',
        stageIndex: 5,
        title: 'Decide match exceptions',
        actorKind: 'person',
        jobTitle: 'AP lead',
        live: false,
        forwardHandOff: 'resolved invoice',
        plainSentence: 'The AP lead decides each invoice that did not match: accept the difference, ask for a credit note, or wait for the receipt.',
        reads: 'Match exception, purchase order, goods receipt',
        produces: 'Resolved match exception',
        authorityLabel: 'Decision made here',
        authorityDetail: 'AP lead decides.',
        workings: `${WEEK.resolvedByPerson} resolved this week. ${WEEK.waitingForReceipt} invoices wait for a receipt.`,
        countBeforeRun: '0 decided today',
        countAfterRun: `${WEEK.resolvedByPerson} resolved this week`,
        doneHeadline: `${WEEK.resolvedByPerson} resolved`,
        pendingDecisionsAfterRun: 0,
      },
      {
        id: '5.4',
        code: '5.4',
        stageIndex: 5,
        title: 'Landed cost check: duty on the entry summary against the landed cost',
        actorKind: 'digital',
        jobTitle: 'Trade compliance analyst',
        digitalEmployee: 'Trade compliance analyst',
        secondaryRole: 'Trade compliance analyst checks · Trade compliance lead decides',
        live: true,
        plainSentence: `The Trade compliance analyst compares the duty on each entry summary with the landed cost. It found ${DUTY} of ${PO.entrySummary.dutyLabel} on lot ${LOT} that the landed cost did not include.`,
        reads: 'Entry summary, landed cost, goods receipt',
        produces: 'Duty difference raised as a case',
        authorityLabel: 'Decision made here',
        authorityDetail: `Trade compliance lead decides above ${DUTY_DECISION_LIMIT}.`,
        workings: `Landed cost: ${PO.landedCost.text}. Entry summary: ${PO.entrySummary.text}. The duty is paid as declared; the decision is whether Norvik claims it back.`,
        countBeforeRun: '0 checked today',
        countAfterRun: `1 duty difference found · ${DUTY}`,
        doneHeadline: '1 duty difference',
        postRunPhase: 'blocked',
        blockedReason: `Waiting on the Trade compliance lead: claim back ${DUTY} duty on lot ${LOT}?`,
        pendingDecisionsAfterRun: 1,
      },
    ],
    backArrows: [
      { id: 'b-5', fromStepId: '5.3', toStepId: '4.1', label: 'receipt missing or short' },
    ],
  },
  {
    index: 6,
    name: S2P_STAGE_NAMES[5],
    resultBeforeRun: 'Manual today',
    resultAfterRun: resultAfter('Pay'),
    incomingChip: 'From Invoice: matched invoices',
    steps: [
      {
        id: '6.1',
        code: '6.1',
        stageIndex: 6,
        title: 'Prepare the payment proposal',
        actorKind: 'person',
        jobTitle: 'AP lead',
        digitalEmployee: 'Payments & close analyst',
        secondaryRole: 'Payments & close analyst designed',
        live: false,
        forwardHandOff: 'payment proposal',
        plainSentence: 'The AP lead prepares the weekly payment proposal from matched invoices that fall due, and holds any supplier with an open bank change.',
        reads: 'Matched invoices due, supplier holds',
        produces: 'Payment proposal',
        authorityLabel: 'May do alone',
        authorityDetail: 'Prepares the proposal only. Release is a separate decision in 6.2.',
        workings: `Runs are weekly on Friday. ${RUN.held} invoices are held for ${RUN.heldReason}.`,
        countBeforeRun: 'Proposal not started',
        countAfterRun: stageStripRow('Pay').line,
        doneHeadline: 'Proposal ready',
      },
      {
        id: '6.2',
        code: '6.2',
        stageIndex: 6,
        title: 'Release the payment run',
        actorKind: 'person',
        jobTitle: 'Controller',
        live: false,
        control: true,
        forwardHandOff: 'released run',
        plainSentence: `The Controller reviews and releases the payment run. A run above ${CFO_SECOND_APPROVER_LIMIT} also needs the CFO.`,
        reads: 'Payment proposal, cash position',
        produces: 'Released payment run',
        authorityLabel: 'Decision made here',
        authorityDetail: `Controller decides; the CFO approves as second approver above ${CFO_SECOND_APPROVER_LIMIT}.`,
        workings: `Next run ${RUN.date}: ${RUN.invoices} invoices, ${money(RUN.amount)}.`,
        countBeforeRun: '0 pending decisions',
        countAfterRun: `Next run ${RUN.date} · ${RUN.invoices} invoices · ${money(RUN.amount)}`,
        doneHeadline: 'Due Friday',
        pendingDecisionsAfterRun: 0,
      },
      {
        id: '6.3',
        code: '6.3',
        stageIndex: 6,
        title: 'Send the payment file and record payment status',
        actorKind: 'system',
        jobTitle: 'System job',
        live: false,
        forwardHandOff: 'payment status',
        plainSentence: "A system job sends the released run to the bank and records each payment's status on its invoice.",
        reads: 'Released payment run, bank status file',
        produces: 'Payments sent, status recorded',
        authorityLabel: 'May do alone',
        authorityDetail: 'Sends released runs only.',
        workings: 'Runs after release, and again when the bank returns the status file.',
        countBeforeRun: "Waiting for Friday's release",
        countAfterRun: "Waiting for Friday's release",
        doneHeadline: "Waiting for Friday's release",
      },
      {
        id: '6.4',
        code: '6.4',
        stageIndex: 6,
        title: 'Reconcile the bank statement',
        actorKind: 'person',
        jobTitle: 'Controller',
        digitalEmployee: 'Payments & close analyst',
        secondaryRole: 'Payments & close analyst matches the statement · designed',
        live: false,
        plainSentence: 'The Controller matches the bank statement to the recorded payments and clears any difference.',
        reads: 'Bank statement, payment status',
        produces: 'Reconciled bank account',
        authorityLabel: 'May do alone',
        authorityDetail: 'Reconciles. An unexplained difference is investigated before close.',
        workings: 'Daily statement, matched to payments by amount and reference.',
        countBeforeRun: '0 reconciled today',
        countAfterRun: 'Reconciled to Mon 16 Nov',
        doneHeadline: 'Reconciled',
      },
    ],
    backArrows: [
      { id: 'b-6', fromStepId: '6.2', toStepId: '6.1', label: 'asked for changes' },
    ],
  },
];

export const ALL_S2P_STEPS: S2PStep[] = S2P_STAGES.flatMap((stage) => stage.steps);

/** The step codes of the seeded process, in order. */
export const S2P_STEP_CODES: readonly string[] = ALL_S2P_STEPS.map((s) => s.code);

/** `FLOWS['source-to-pay'].stages`, derived from `S2P_STAGES` so there is one list of steps. */
export function s2pStagesAsFlowStages(): FlowStage[] {
  return S2P_STAGES.map((stage) => ({
    id: `s2p-stage-${stage.index}`,
    index: stage.index,
    name: stage.name,
    summary: stage.resultAfterRun,
    notOnboardedChips: stage.steps
      .filter((s) => s.digitalEmployee && !s.live)
      .map((s) => `${s.code} ${s.title} · Not onboarded yet`),
    steps: stage.steps.map((s, i) => {
      const next = stage.steps[i + 1];
      return {
        id: `s2p-${s.code.replace('.', '-')}`,
        code: s.code,
        title: s.title,
        actorKind: s.actorKind === 'digital' ? 'digital' : s.actorKind === 'system' ? 'system' : 'person',
        actorName: s.jobTitle,
        lane: s.actorKind === 'digital' ? 'Digital employee' : s.actorKind === 'system' ? 'System job' : 'Person',
        live: s.live,
        handOffTo: next?.code,
        handOffLabel: s.forwardHandOff,
        workings: s.workings,
      };
    }),
  }));
}

/** Codes of the live steps of one stage (1-based stage index), in order. */
export function s2pLiveStepCodes(stageIndex: number): string[] {
  return ALL_S2P_STEPS.filter((s) => s.stageIndex === stageIndex && s.live).map((s) => s.code);
}

/**
 * The steps that are not live, as runs of consecutive codes: "1.1–2.2, 2.4, 2.6–2.7, ...".
 * Derived from the status column so it cannot drift from the step table.
 */
export function s2pNotLiveStepsLabel(): string {
  const runs: string[][] = [];
  let current: string[] = [];
  for (const step of ALL_S2P_STEPS) {
    if (step.live) {
      if (current.length) runs.push(current);
      current = [];
    } else {
      current.push(step.code);
    }
  }
  if (current.length) runs.push(current);
  const parts = runs.map((r) => (r.length === 1 ? r[0] : `${r[0]}–${r[r.length - 1]}`));
  return `Steps ${parts.join(', ')}`;
}

/**
 * The Flow page line after today's run (build spec section 3): matched invoices, the duty
 * difference waiting on the Trade compliance lead, and the invoices held for the bank change.
 * The duty is never a payment hold.
 */
export function s2pRunSummary(held: number = RUN.held): string {
  return [
    // Section 13.2: no "matched today" figure; the 08:20 batch (S2P-6107) and the weekly figure.
    `08:20 batch of ${STORY.matchedInBatch0820} invoices matched and scheduled (S2P-6107)`,
    `${WEEK.touchless} of ${WEEK.total} matched without a person this week`,
    `1 duty difference of ${DUTY} waiting on the Trade compliance lead`,
    held > 0 ? `${held} invoices held for ${RUN.heldReason}` : 'no invoices held',
  ].join(' · ');
}

/**
 * QA: the step texts that name the invoices held for the bank change, for the number held now
 * (`heldForBankChange(cases)` in cfoData.ts): "3 invoices are held" while the change is open,
 * none once it is decided. Steps the bank change does not touch are returned unchanged.
 */
export function withHeldInvoices<T extends { id: string; workings?: string }>(step: T, held: number): T {
  if (held === RUN.held) return step;
  if (step.id === '2.9') {
    return { ...step, workings: held > 0 ? `Payments to the supplier are held while the change is open: ${held} invoices in the ${RUN.date} run.` : 'The bank change is decided, so no payments to the supplier are held.' };
  }
  if (step.id === '6.1') {
    return { ...step, workings: held > 0 ? `Runs are weekly on Friday. ${held} invoices are held for ${RUN.heldReason}.` : 'Runs are weekly on Friday. No invoices are held.' };
  }
  return step;
}
