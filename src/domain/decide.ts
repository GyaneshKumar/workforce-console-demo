// Case types: the outcomes a person can choose on a case, when each is available, the state
// it leads to and what it writes to Activity (rohan-s2p-process.md section 4, prompt R6).
// Pure: no React, no clock. Who may decide stays in src/access (`can()`); this file says only
// what a decision does. Case type ids are the architect's `CaseType`; status words are the
// ones on screen (`CaseStatusName`).

import { findPerson } from '../data/workspacePeople';
import { ROLES_BY_ID } from '../data/access/roles';
import { PEOPLE } from '../data/mockData';
import { S2P_STORY, money } from '../data/s2pStory';
import { FIRST_CYCLE, FIRST_DAY_DUPLICATE, GO_LIVE_DAY_ISO } from '../data/firstDayCase';
import { addDays, dayShort } from '../utils/dayLabel';
import { HELD_DRAFT, SWITCH_ON_STORY } from '../data/switchOnCases';
import { addHoursIso, timeLimitHoursFor } from '../access/route';
import { moveUpRefusal } from '../access/peopleOnly';
import { joinAnd } from '../access/wording';
import type { CaseStatusName, CaseType, RoleId, S2PStage } from '../types/access';
import type { CaseActivityLine } from '../types/caseDetail';
import type { Department } from '../types/console';

/** What a case type's rules need to know about a case. */
export interface CaseState {
  caseType?: CaseType;
  /** K10: an access exception is approved only with a reason. */
  approveNeedsReason?: boolean;
  status: CaseStatusName;
  /** The case type's evidence is on the case (duty case: Tembusu's origin evidence). */
  evidenceComplete: boolean;
  /** Documents on the case, outstanding ones left out. */
  documentCount: number;
  /** K6: the second approver's role, when the authority row asks for one (A8). */
  secondApproverRoleId?: RoleId;
  /** K6: set once the first approver has approved; the next approval is the second. */
  firstApproval?: { personId: string; roleId: RoleId; at: string };
  /** R8: the call-back fields as the person filled them in ("Who you spoke to", "Time of call"). */
  callBack?: CallBack;
  /** The role that decides the case now: the role above after escalation or take-over. */
  actingRoleId?: RoleId;
  /** The case id, for a case type whose words name its own records (S2P-3102 or S2P-6123). */
  caseId?: string;
  /** Cases this one is held by or linked to when it was raised (S2P-6122 held by S2P-6109). */
  relatedIds?: readonly string[];
  /** EO-04: the digital employee whose 30-day first review this `agent-assignment` case is. */
  firstReviewOf?: string;
}

/** R8: a call-back to the number on the supplier record. */
export interface CallBack {
  spokeTo: string;
  time: string;
}

/** True when both call-back fields are filled. */
/** A call time as the time field gives it: 24-hour "HH:MM". */
export function isCallTime(time: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(time.trim());
}

export function callBackFilled(c: CallBack | undefined): c is CallBack {
  return Boolean(c && c.spokeTo.trim() && isCallTime(c.time));
}

/** The person deciding and the role they decide in. */
export interface DecisionActor {
  personId: string;
  roleId: RoleId;
}

export type OutcomeKind = 'carry-out' | 'send-back' | 'return';

export interface Availability {
  ok: boolean;
  /** Why not, when `ok` is false: "Opens when Tembusu's origin evidence is on the case." */
  why?: string;
  /** Not offered at all in this state (it will not open again), rather than shown unavailable. */
  hidden?: boolean;
}

/** A case a decision raises, built into a case record by the caller. */
export interface FollowOnCase {
  title: string;
  caseType: CaseType;
  stage: S2PStage;
  stageLine: string;
  amount?: number;
  raisedBy: { kind: 'digital'; id: string; runningUnderRoleId: RoleId };
  raisedByLabel: string;
  department: Department;
  summary: string;
  proposedAction: string;
}

export interface OutcomeDef {
  id: string;
  label: string;
  /** The decision button once this outcome is chosen: "File the refund claim · $10,500". */
  buttonLabel: string;
  kind: OutcomeKind;
  reasonRequired: boolean;
  /** What will happen, shown before the person presses. */
  sentence: (state: CaseState) => string;
  availableWhen: (state: CaseState) => Availability;
  /** Tag on the outcome while it is not available: "Not available yet". */
  unavailableTag?: string;
  resultState: CaseStatusName;
  /** R8: the outcome confirms a call-back; it opens only when both call-back fields are filled. */
  needsCallBack?: true;
  /** Activity lines, newest first. */
  activity: (actor: DecisionActor, reason: string, at: string, state: CaseState) => CaseActivityLine[];
  followOn?: FollowOnCase;
  /** Access spec section 10, R14: a request this outcome raises on the same case, to a role. */
  request?: OutcomeRequest;
}

/** A request an outcome raises (section 10.3 a: "Ask for a fix" goes to the Platform engineer). */
export interface OutcomeRequest {
  toRoleId: RoleId;
  /** The request text; the person's reason is appended by the lifecycle. */
  text: string;
}

export interface CaseTypeDef {
  id: CaseType;
  /** 14.1: a case type of one case only (a first-cycle case of a new organisation), by case id. */
  caseId?: string;
  /** Above the outcomes: "Whatever you choose, ...". */
  intro?: string;
  outcomes: readonly OutcomeDef[];
  /** The line under the state while the case is Sent back. */
  sentBackLine?: string;
  /** What a Sent back case waits for; the case page adds its return day from `returnsAt`. */
  sentBackWaiting?: string;
}

// ---- Duty refund claim (section 4.1) ----

const PO = S2P_STORY.po4471;
const DUTY = PO.entrySummary.duty;
const SUPPLIER = PO.supplier.shortName;
const LOT = PO.goodsReceipt.lot;
const CLAIMED_ORIGIN = PO.landedCost.assumedOrigin;
const DECLARED_ORIGIN = PO.entrySummary.declaredOrigin;
const TRADE_ANALYST = {
  kind: 'digital',
  employeeId: 'emp-trade-compliance-analyst',
  runningUnderRoleId: 'trade-compliance-lead',
} as const;

const personName = (id: string) => findPerson(id)?.name ?? id;
const roleName = (id: RoleId) => ROLES_BY_ID[id].name;
/** "Hannah Brooks (Category manager)". */
const named = (personId: string, roleId: RoleId) => `${personName(personId)} (${roleName(roleId)})`;
/** "Tembusu's", "Orrin Plastics'". */
const possessive = (name: string) => (name.endsWith('s') ? `${name}'` : `${name}'s`);
/** A reason as it ends a sentence: no doubled full stop. */
const clause = (reason: string) => reason.trim().replace(/[.\s]+$/, '');

/** "Opens when Tembusu's origin evidence is on the case." */
export const DUTY_EVIDENCE_WHY = `Opens when ${SUPPLIER}'s origin evidence is on the case.`;

/** Five working days after the case was raised (Tue 17 Nov): "Tue 24 Nov". */
const SENT_BACK_RETURN_DAY = S2P_STORY.sentBackReturnDay;

const FILE_CLAIM: OutcomeDef = {
  id: 'file-refund-claim',
  label: 'File the refund claim',
  buttonLabel: `File the refund claim · ${money(DUTY)}`,
  kind: 'carry-out',
  reasonRequired: false,
  sentence: (s) =>
    s.evidenceComplete
      ? `The customs broker files a post summary correction with the evidence attached. ${money(DUTY)} is recorded as a refund due.`
      : `${DUTY_EVIDENCE_WHY} The customs broker then files a post summary correction.`,
  availableWhen: (s) => (s.evidenceComplete ? { ok: true } : { ok: false, why: DUTY_EVIDENCE_WHY }),
  unavailableTag: 'Not available yet',
  resultState: 'Waiting for refund',
  activity: (actor, _reason, at, s) => [
    {
      at,
      actor: TRADE_ANALYST,
      text: `sent the post summary correction to the customs broker with ${s.documentCount} documents. Refund due ${money(DUTY)}.`,
    },
    { at, actor: { kind: 'person', ...actor }, text: 'approved filing the refund claim.' },
  ],
};

const WAIT_FOR_EVIDENCE: OutcomeDef = {
  id: 'wait-for-evidence',
  label: 'Wait for evidence',
  buttonLabel: 'Wait for evidence',
  kind: 'send-back',
  reasonRequired: true,
  sentence: () =>
    `The analyst chases ${SUPPLIER}. The case returns to you when the evidence arrives, or after five working days.`,
  availableWhen: (s) =>
    s.evidenceComplete
      ? { ok: false, hidden: true, why: `${SUPPLIER}'s origin evidence is already on the case.` }
      : { ok: true },
  resultState: 'Sent back',
  activity: (actor, reason, at) => [
    { at, actor: { kind: 'person', ...actor }, text: `chose to wait for evidence: ${clause(reason)}.` },
  ],
};

const ACCEPT_CHINA_ORIGIN: OutcomeDef = {
  id: 'accept-declared-origin',
  label: `Accept ${DECLARED_ORIGIN} origin`,
  buttonLabel: `Accept ${DECLARED_ORIGIN} origin`,
  kind: 'return',
  reasonRequired: true,
  sentence: (s) => {
    // QA: the role deciding now (the Controller after an escalation) is not also "informed".
    const informed = [personName('hannah-brooks'), ...(s.actingRoleId === 'controller' ? [] : ['the Controller'])];
    return `The duty stays paid. Landed cost rises to ${money(PO.landedCost.unitCostWithDuty)} a unit, the supplier record is corrected, and ${joinAnd(informed)} ${informed.length === 1 ? 'is' : 'are'} informed.`;
  },
  availableWhen: () => ({ ok: true }),
  resultState: 'Returned',
  activity: (actor, reason, at) => [
    {
      at,
      text: `Landed cost for ${PO.part.number} updated to ${money(PO.landedCost.unitCostWithDuty)} a unit. ${SUPPLIER}'s origin corrected to ${DECLARED_ORIGIN}. ${joinAnd(
        ([['hannah-brooks', 'category-manager'], ['claire-bennett', 'controller'], ['david-patel', 'ap-lead']] as const)
          .filter(([, roleId]) => roleId !== actor.roleId)
          .map(([id, roleId]) => named(id, roleId)),
      )} informed.`,
    },
    {
      at,
      actor: { kind: 'person', ...actor },
      text: `accepted ${DECLARED_ORIGIN} origin: ${clause(reason)}.`,
    },
  ],
  followOn: {
    title: `Claim ${money(DUTY)} from ${SUPPLIER} for the duty on lot ${LOT}?`,
    caseType: 'supplier-claim',
    stage: 'invoice',
    stageLine: 'Invoice 5.3',
    amount: DUTY,
    raisedBy: { kind: 'digital', id: TRADE_ANALYST.employeeId, runningUnderRoleId: TRADE_ANALYST.runningUnderRoleId },
    raisedByLabel: 'Trade compliance analyst',
    department: 'Accounts payable',
    summary: `The Trade compliance lead accepted ${DECLARED_ORIGIN} origin for lot ${LOT}. ${SUPPLIER} declared ${CLAIMED_ORIGIN} origin on the supplier form, so Norvik may claim the ${money(DUTY)} duty from ${SUPPLIER}.`,
    proposedAction: `The AP lead decides whether Norvik claims ${money(DUTY)} from ${SUPPLIER}.`,
  },
};

export const DUTY_REFUND_CLAIM: CaseTypeDef = {
  id: 'duty-correction',
  intro: `Whatever you choose, the ${money(DUTY)} duty is paid on Friday ${PO.dutyPayment.basis}. You decide whether Norvik claims it back.`,
  outcomes: [FILE_CLAIM, WAIT_FOR_EVIDENCE, ACCEPT_CHINA_ORIGIN],
  sentBackLine: `Waiting for ${SUPPLIER}'s origin evidence · returns by ${SENT_BACK_RETURN_DAY}`,
  sentBackWaiting: `Waiting for ${SUPPLIER}'s origin evidence`,
};

// ---- Shared by the R8 case types ----

const ONBOARDING = {
  kind: 'digital',
  employeeId: 'emp-onboarding-assistant',
  runningUnderRoleId: 'supplier-master-lead',
} as const;
const EXCEPTIONS = {
  kind: 'digital',
  employeeId: 'emp-match-assistant',
  runningUnderRoleId: 'ap-lead',
} as const;
const person = (actor: DecisionActor) => ({ kind: 'person' as const, ...actor });

/** Helper text under the call-back fields (R8 step 2). */
export const CALL_BACK_HELP = 'Call the number on the supplier record, never a number from the request.';
/** Why a call-back outcome is not open yet. */
export const CALL_BACK_WHY = 'Opens when you fill in who you spoke to and the time of call.';

/** Open when both call-back fields are filled; the sentence stays the outcome's own. */
const callBackGate = (s: CaseState): Availability => (callBackFilled(s.callBack) ? { ok: true } : { ok: false, why: CALL_BACK_WHY });

/** "confirmed a call-back with Dana Wu at 11:20." (R8 step 2). */
const callBackLine = (actor: DecisionActor, at: string, s: CaseState): CaseActivityLine => ({
  at,
  actor: person(actor),
  text: `confirmed a call-back with ${clause(s.callBack?.spokeTo ?? '')} at ${clause(s.callBack?.time ?? '')}.`,
});

// ---- Supplier bank detail change (section 4.3) ----

const BANK = S2P_STORY.bankChange;
const RUN = S2P_STORY.paymentRun;
/** "3 invoices": the Orrin Plastics invoices in Friday's run. */
const HELD = `${RUN.held} invoices`;

const CONFIRM_CALL_BACK_AND_APPROVE: OutcomeDef = {
  id: 'confirm-call-back-and-approve',
  label: 'Confirm the call-back and approve',
  buttonLabel: 'Confirm the call-back and approve',
  kind: 'carry-out',
  reasonRequired: false,
  needsCallBack: true,
  // QA: the hand-over to the second approver is said once, by the case page, from the case's own route.
  sentence: () => `You confirm you spoke to ${BANK.supplier} on the number in the supplier record.`,
  // Only the first approver confirms the call-back.
  availableWhen: (s) => (s.firstApproval ? { ok: false, hidden: true } : callBackGate(s)),
  unavailableTag: 'Not available yet',
  resultState: 'Resolved',
  activity: (actor, _reason, at, s) => [callBackLine(actor, at, s)],
};

const APPROVE_BANK_CHANGE: OutcomeDef = {
  id: 'approve-bank-change',
  label: 'Approve the change',
  buttonLabel: 'Approve the change',
  kind: 'carry-out',
  reasonRequired: false,
  sentence: () =>
    `The Onboarding specialist updates the bank details in the ERP. The ${HELD} are released to the next payment run with a flag: first payment to a changed bank account.`,
  // The second approver's outcome: offered once the first approval is on the case.
  availableWhen: (s) => (s.firstApproval ? { ok: true } : { ok: false, hidden: true }),
  resultState: 'Resolved',
  activity: (actor, _reason, at) => [
    {
      at,
      actor: ONBOARDING,
      text: `updated the bank details for ${BANK.supplier} in the ERP. The ${HELD}, ${money(RUN.heldAmount)} together, are released to the next payment run with the flag "first payment to a changed bank account".`,
    },
    { at, actor: person(actor), text: 'approved the change as second approver.' },
  ],
};

const ASK_FOR_BANK_LETTER: OutcomeDef = {
  id: 'ask-for-bank-letter',
  label: 'Ask the supplier for a bank letter',
  buttonLabel: 'Ask the supplier for a bank letter',
  kind: 'send-back',
  reasonRequired: true,
  sentence: () => `The Onboarding specialist asks ${BANK.supplier} for a letter from the bank. The ${HELD} stay held.`,
  availableWhen: (s) => (s.firstApproval ? { ok: false, hidden: true } : { ok: true }),
  resultState: 'Sent back',
  activity: (actor, reason, at) => [
    { at, actor: ONBOARDING, text: `asked ${BANK.supplier} for a letter from the bank. The ${HELD} stay held.` },
    { at, actor: person(actor), text: `asked for a bank letter: ${clause(reason)}.` },
  ],
};

const REJECT_BANK_CHANGE: OutcomeDef = {
  id: 'reject-bank-change',
  label: 'Reject the change',
  buttonLabel: 'Reject the change',
  kind: 'return',
  reasonRequired: true,
  sentence: () =>
    `The bank details stay as they are. The ${HELD} are paid to the current account on Friday and ${BANK.supplier} is told.`,
  availableWhen: () => ({ ok: true }),
  resultState: 'Returned',
  activity: (actor, reason, at) => [
    {
      at,
      actor: ONBOARDING,
      text: `told ${BANK.supplier} that its bank details stay as they are. The ${HELD} are paid to the current account on Friday.`,
    },
    { at, actor: person(actor), text: `rejected the change: ${clause(reason)}.` },
  ],
};

export const BANK_DETAIL_CHANGE: CaseTypeDef = {
  id: 'supplier-bank-change',
  outcomes: [CONFIRM_CALL_BACK_AND_APPROVE, APPROVE_BANK_CHANGE, ASK_FOR_BANK_LETTER, REJECT_BANK_CHANGE],
  sentBackLine: `Waiting for ${possessive(BANK.supplier)} bank letter · returns by ${SENT_BACK_RETURN_DAY}`,
};

// ---- Supplier activation (section 4.5) ----

const KESTREL = S2P_STORY.supplierActivation;

const CONFIRM_CALL_BACK_AND_ACTIVATE: OutcomeDef = {
  id: 'confirm-call-back-and-activate',
  label: 'Confirm the call-back and activate',
  buttonLabel: 'Confirm the call-back and activate',
  kind: 'carry-out',
  reasonRequired: false,
  needsCallBack: true,
  sentence: () => `${KESTREL.supplier} becomes an active supplier in the ERP and can receive purchase orders and payments.`,
  availableWhen: callBackGate,
  unavailableTag: 'Not available yet',
  resultState: 'Resolved',
  activity: (actor, _reason, at, s) => [
    { at, actor: ONBOARDING, text: `activated ${KESTREL.supplier} in the ERP. It can receive purchase orders and payments.` },
    callBackLine(actor, at, s),
  ],
};

const SEND_BACK_FOR_DOCUMENTS: OutcomeDef = {
  id: 'send-back-for-documents',
  label: 'Ask for documents',
  buttonLabel: 'Ask for documents',
  kind: 'send-back',
  reasonRequired: true,
  sentence: () => `The Onboarding specialist asks ${KESTREL.supplier} for what is missing. The first order keeps waiting.`,
  availableWhen: () => ({ ok: true }),
  resultState: 'Sent back',
  activity: (actor, reason, at) => [
    { at, actor: ONBOARDING, text: `asked ${KESTREL.supplier} for what is missing. The first order keeps waiting.` },
    { at, actor: person(actor), text: `asked for documents before deciding: ${clause(reason)}.` },
  ],
};

const REJECT_SUPPLIER: OutcomeDef = {
  id: 'reject-supplier',
  label: 'Reject the supplier',
  buttonLabel: 'Reject the supplier',
  kind: 'return',
  reasonRequired: true,
  sentence: () => `${KESTREL.supplier} is not set up. ${personName('hannah-brooks')} is told and the award is reopened.`,
  availableWhen: () => ({ ok: true }),
  resultState: 'Returned',
  activity: (actor, reason, at) => [
    {
      at,
      text: `${KESTREL.supplier} not set up. ${named('hannah-brooks', 'category-manager')} informed and the award reopened.`,
    },
    { at, actor: person(actor), text: `rejected the supplier: ${clause(reason)}.` },
  ],
};

export const SUPPLIER_ACTIVATION: CaseTypeDef = {
  id: 'supplier-activation',
  outcomes: [CONFIRM_CALL_BACK_AND_ACTIVATE, SEND_BACK_FOR_DOCUMENTS, REJECT_SUPPLIER],
  sentBackLine: `Waiting for ${possessive(KESTREL.supplier)} documents · returns by ${SENT_BACK_RETURN_DAY}`,
};

// ---- Purchase order above the buyer limit (section 4.6) ----

const PO_4502 = S2P_STORY.po4502;
const BUYER = named(PO_4502.buyerId, 'buyer');
const PO_4517 = SWITCH_ON_STORY.aboveLimit;

/** The purchase order a po-above-buyer-cap case is about: S2P-6123 (the Buying assistant's), else S2P-3102. */
function poOf(s: CaseState): { number: string; supplier: string; amount: number; backTo: string } {
  if (s.caseId === PO_4517.caseId) {
    return { number: PO_4517.number, supplier: PO_4517.supplier, amount: PO_4517.amount, backTo: `the Buying assistant and ${personName(PO_4517.buyerId)}` };
  }
  return { number: PO_4502.number, supplier: PO_4502.supplier, amount: PO_4502.amount, backTo: personName(PO_4502.buyerId) };
}

const APPROVE_PO: OutcomeDef = {
  id: 'approve-purchase-order',
  label: 'Approve the purchase order',
  buttonLabel: 'Approve the purchase order',
  kind: 'carry-out',
  reasonRequired: false,
  sentence: (s) => `${poOf(s).number} is issued to ${poOf(s).supplier} for ${money(poOf(s).amount)}.`,
  availableWhen: () => ({ ok: true }),
  resultState: 'Resolved',
  activity: (actor, _reason, at, s) => [
    { at, text: `${poOf(s).number} issued to ${poOf(s).supplier} for ${money(poOf(s).amount)}.` },
    { at, actor: person(actor), text: `approved ${poOf(s).number}.` },
  ],
};

const SEND_BACK_TO_BUYER: OutcomeDef = {
  id: 'send-back-to-buyer',
  label: 'Send back to the buyer',
  buttonLabel: 'Send back to the buyer',
  kind: 'send-back',
  reasonRequired: true,
  sentence: (s) => `${poOf(s).number} returns to ${poOf(s).backTo} to change. Nothing is issued.`,
  availableWhen: () => ({ ok: true }),
  resultState: 'Sent back',
  activity: (actor, reason, at, s) => [
    {
      at,
      actor: person(actor),
      text: `asked ${s.caseId === PO_4517.caseId ? poOf(s).backTo : BUYER} to change ${poOf(s).number}: ${clause(reason)}. Nothing is issued.`,
    },
  ],
};

// [decide] Section 4.6 names this outcome "Reject"; R8's QA asks that no case offers a plain
// "Reject", so it reads "Reject the purchase order", matching "Approve the purchase order".
const REJECT_PO: OutcomeDef = {
  id: 'reject-purchase-order',
  label: 'Reject the purchase order',
  buttonLabel: 'Reject the purchase order',
  kind: 'return',
  reasonRequired: true,
  sentence: (s) => `${poOf(s).number} is cancelled and the requester is told.`,
  availableWhen: () => ({ ok: true }),
  resultState: 'Returned',
  activity: (actor, reason, at, s) => [
    { at, text: `${poOf(s).number} cancelled. The requester is told.` },
    { at, actor: person(actor), text: `rejected ${poOf(s).number}: ${clause(reason)}.` },
  ],
};

export const PURCHASE_ORDER_APPROVAL: CaseTypeDef = {
  id: 'po-above-buyer-cap',
  outcomes: [APPROVE_PO, SEND_BACK_TO_BUYER, REJECT_PO],
  sentBackLine: `With ${personName(PO_4502.buyerId)} to change · returns by ${SENT_BACK_RETURN_DAY}`,
};

// ---- Supplier claim, the case "Accept China origin" raises (section 4.1) ----
// [decide] The spec gives this follow-on case no outcomes. R8 retires the generic Approve,
// Send back and Reject, so it gets three of its own, worded like the others. None of them
// says anything about Tembusu's payments.

const CLAIM_FROM_SUPPLIER: OutcomeDef = {
  id: 'claim-from-supplier',
  label: `Claim ${money(DUTY)} from ${SUPPLIER}`,
  buttonLabel: `Claim ${money(DUTY)} from ${SUPPLIER}`,
  kind: 'carry-out',
  reasonRequired: false,
  sentence: () => `The Exceptions analyst sends ${SUPPLIER} a claim for ${money(DUTY)} for the duty on lot ${LOT}.`,
  availableWhen: () => ({ ok: true }),
  resultState: 'In progress',
  activity: (actor, _reason, at) => [
    { at, actor: EXCEPTIONS, text: `sent ${SUPPLIER} a claim for ${money(DUTY)} for the duty on lot ${LOT}.` },
    { at, actor: person(actor), text: `approved claiming ${money(DUTY)} from ${SUPPLIER}.` },
  ],
};

const SEND_CLAIM_BACK: OutcomeDef = {
  id: 'send-back-to-analyst',
  label: 'Send back to the Trade compliance analyst',
  buttonLabel: 'Send back to the Trade compliance analyst',
  kind: 'send-back',
  reasonRequired: true,
  sentence: () => 'The case goes back to the Trade compliance analyst with your reason. It returns to you when it is ready.',
  availableWhen: () => ({ ok: true }),
  resultState: 'Sent back',
  activity: (actor, reason, at) => [
    { at, actor: person(actor), text: `asked the Trade compliance analyst for a revised claim: ${clause(reason)}.` },
  ],
};

const DO_NOT_CLAIM: OutcomeDef = {
  id: 'do-not-claim',
  label: 'Do not claim',
  buttonLabel: 'Do not claim',
  kind: 'return',
  reasonRequired: true,
  sentence: () => `Norvik does not claim the duty from ${SUPPLIER}, and the Trade compliance analyst is told.`,
  availableWhen: () => ({ ok: true }),
  resultState: 'Returned',
  activity: (actor, reason, at) => [
    { at, actor: person(actor), text: `chose not to claim the duty from ${SUPPLIER}: ${clause(reason)}.` },
  ],
};

export const SUPPLIER_CLAIM: CaseTypeDef = {
  id: 'supplier-claim',
  outcomes: [CLAIM_FROM_SUPPLIER, SEND_CLAIM_BACK, DO_NOT_CLAIM],
  sentBackLine: `With the Trade compliance analyst · returns by ${SENT_BACK_RETURN_DAY}`,
};

// ---- Duplicate invoice that reached a person (S2P-0001, the first case after go-live) ----
// An exact duplicate (S2P-6108, 4.4) is stopped without a person and shows its panel. When only
// some details match, the case goes to the AP lead, who chooses one of the two outcomes the
// routing row allows (Kiran A1: approve, reject). [decide] Labels and sentences follow R8's
// wording for duplicates; the spec gives this case no outcome table of its own.

const FIRST_DUP = FIRST_DAY_DUPLICATE;

const CONFIRM_DUPLICATE: OutcomeDef = {
  id: 'confirm-duplicate',
  label: 'Confirm it is a duplicate',
  buttonLabel: 'Confirm it is a duplicate',
  kind: 'carry-out',
  reasonRequired: false,
  sentence: () =>
    `Invoice ${FIRST_DUP.invoice} is not posted. ${FIRST_DUP.supplier} is told that it was already paid on ${FIRST_DUP.paidOn}.`,
  availableWhen: () => ({ ok: true }),
  resultState: 'Resolved',
  activity: (actor, _reason, at) => [
    { at, actor: EXCEPTIONS, text: `did not post invoice ${FIRST_DUP.invoice} and told ${FIRST_DUP.supplier} it was paid on ${FIRST_DUP.paidOn}.` },
    { at, actor: person(actor), text: `confirmed invoice ${FIRST_DUP.invoice} is a duplicate.` },
  ],
};

const NOT_A_DUPLICATE: OutcomeDef = {
  id: 'not-a-duplicate',
  label: 'Post the invoice',
  buttonLabel: 'Post the invoice',
  kind: 'return',
  reasonRequired: true,
  sentence: () =>
    `It is not a duplicate: invoice ${FIRST_DUP.invoice} for ${money(FIRST_DUP.amount)} is posted and goes into the next payment proposal. The Exceptions analyst is told why.`,
  availableWhen: () => ({ ok: true }),
  resultState: 'Returned',
  activity: (actor, reason, at) => [
    { at, text: `Invoice ${FIRST_DUP.invoice} posted for the next payment proposal.` },
    { at, actor: person(actor), text: `decided invoice ${FIRST_DUP.invoice} is not a duplicate: ${clause(reason)}.` },
  ],
};

export const DUPLICATE_INVOICE: CaseTypeDef = {
  id: 'duplicate-invoice',
  intro: 'Nothing is paid until you decide.',
  outcomes: [CONFIRM_DUPLICATE, NOT_A_DUPLICATE],
};

// ---- The other cases of the first cycle after go-live (rohan-s2p-process.md 14.1) ----
// The Exceptions analyst is in "proposes only", so every finding waits for a person. Each case has
// its own outcomes (Kiran's routing table: approve, reject, send back); the batch has no reject.
// [decide] The batch is routed as an `invoice-match-exception` (AP lead, any amount): the case type
// list has no batch type. Labels and sentences of the three exception cases are written here; the
// spec gives them no outcome table.

const FC = FIRST_CYCLE;
const BATCH = FC.matched;
const PRICE = FC.priceDifference;
const SHORT = FC.shortReceipt;
const NO_PO = FC.withoutPo;
/** The short receipt's unit price and what the 480 received come to. */
const SHORT_UNIT = SHORT.amount / SHORT.invoiced;
const SHORT_RECEIVED_AMOUNT = Math.round(SHORT.received * SHORT_UNIT);
const SHORT_GAP = SHORT.invoiced - SHORT.received;
const RECEIVING_CLERK = 'the Receiving clerk';
/** Five working days after the first day (Mon 15 Jun): Mon 22 Jun. */
const FIRST_CYCLE_RETURN_DAY = dayShort(addDays(GO_LIVE_DAY_ISO, 7));

export const FIRST_CYCLE_BATCH: CaseTypeDef = {
  id: 'invoice-match-exception',
  caseId: BATCH.caseId,
  intro: `Nothing is scheduled for payment until you confirm. The Exceptions analyst is in "proposes only".`,
  outcomes: [
    {
      id: 'confirm-matched-batch',
      label: `Confirm the ${BATCH.count} invoices`,
      buttonLabel: `Confirm the ${BATCH.count} invoices · ${money(BATCH.amount)}`,
      kind: 'carry-out',
      reasonRequired: false,
      sentence: () => 'They are scheduled for payment on their due dates.',
      availableWhen: () => ({ ok: true }),
      resultState: 'Resolved',
      activity: (actor, _reason, at) => [
        { at, actor: EXCEPTIONS, text: `scheduled the ${BATCH.count} matched invoices, ${money(BATCH.amount)} together, for payment on their due dates.` },
        { at, actor: person(actor), text: `confirmed the ${BATCH.count} matched invoices.` },
      ],
    },
    {
      id: 'send-back-matched-batch',
      label: 'Send back',
      buttonLabel: 'Send back',
      kind: 'send-back',
      reasonRequired: true,
      sentence: () => 'The Exceptions analyst lists the invoices you question and returns the rest for confirmation.',
      availableWhen: () => ({ ok: true }),
      resultState: 'Sent back',
      activity: (actor, reason, at) => [{ at, actor: person(actor), text: `asked the Exceptions analyst to list the invoices questioned: ${clause(reason)}. Nothing is scheduled.` }],
    },
  ],
  sentBackLine: 'With the Exceptions analyst · the invoices you question are listed, the rest return for confirmation',
  sentBackWaiting: 'Waiting for the Exceptions analyst to list the invoices you question',
};

export const FIRST_CYCLE_PRICE_DIFFERENCE: CaseTypeDef = {
  id: 'invoice-match-exception',
  caseId: PRICE.caseId,
  intro: 'Nothing is paid until you decide.',
  outcomes: [
    {
      id: 'accept-price-difference',
      label: 'Accept the price difference',
      buttonLabel: `Accept the price difference · ${money(PRICE.difference)}`,
      kind: 'carry-out',
      reasonRequired: false,
      sentence: () => `Invoice ${PRICE.invoice} is posted for ${money(PRICE.amount)} and goes into the next payment proposal. The ${money(PRICE.difference)} is recorded against ${PRICE.po}.`,
      availableWhen: () => ({ ok: true }),
      resultState: 'Resolved',
      activity: (actor, _reason, at) => [
        { at, actor: EXCEPTIONS, text: `posted invoice ${PRICE.invoice} for ${money(PRICE.amount)} for the next payment proposal and recorded the ${money(PRICE.difference)} against ${PRICE.po}.` },
        { at, actor: person(actor), text: `accepted the price difference of ${money(PRICE.difference)} on invoice ${PRICE.invoice}.` },
      ],
    },
    {
      id: 'ask-for-credit-note',
      label: 'Ask the supplier for a credit note',
      buttonLabel: 'Ask the supplier for a credit note',
      kind: 'send-back',
      reasonRequired: true,
      sentence: () => `The Exceptions analyst asks ${PRICE.supplier} for a credit note of ${money(PRICE.difference)}. The invoice stays held, and the case returns to you when the credit note arrives.`,
      availableWhen: () => ({ ok: true }),
      resultState: 'Sent back',
      activity: (actor, reason, at) => [{ at, actor: person(actor), text: `asked ${PRICE.supplier} for a credit note of ${money(PRICE.difference)}: ${clause(reason)}. Invoice ${PRICE.invoice} stays held.` }],
    },
    {
      id: 'reject-price-difference',
      label: 'Reject the invoice',
      buttonLabel: 'Reject the invoice',
      kind: 'return',
      reasonRequired: true,
      sentence: () => `Invoice ${PRICE.invoice} is not posted. ${PRICE.supplier} is told why and asked to invoice at the purchase order price.`,
      availableWhen: () => ({ ok: true }),
      resultState: 'Returned',
      activity: (actor, reason, at) => [
        { at, text: `Invoice ${PRICE.invoice} not posted. ${PRICE.supplier} told why.` },
        { at, actor: person(actor), text: `rejected invoice ${PRICE.invoice}: ${clause(reason)}.` },
      ],
    },
  ],
  sentBackLine: `Waiting for ${possessive(PRICE.supplier)} credit note · returns by ${FIRST_CYCLE_RETURN_DAY}`,
  sentBackWaiting: `Waiting for ${possessive(PRICE.supplier)} credit note`,
};

export const FIRST_CYCLE_SHORT_RECEIPT: CaseTypeDef = {
  id: 'invoice-match-exception',
  caseId: SHORT.caseId,
  intro: 'Nothing is paid until you decide.',
  outcomes: [
    {
      id: 'pay-for-received',
      label: `Pay for the ${SHORT.received} received`,
      buttonLabel: `Pay for the ${SHORT.received} received · ${money(SHORT_RECEIVED_AMOUNT)}`,
      kind: 'carry-out',
      reasonRequired: false,
      sentence: () => `Invoice ${SHORT.invoice} is posted for the ${SHORT.received} received, ${money(SHORT_RECEIVED_AMOUNT)}. ${SHORT.supplier} is asked for a credit note for the other ${SHORT_GAP}, ${money(SHORT.amount - SHORT_RECEIVED_AMOUNT)}.`,
      availableWhen: () => ({ ok: true }),
      resultState: 'Resolved',
      activity: (actor, _reason, at) => [
        { at, actor: EXCEPTIONS, text: `posted invoice ${SHORT.invoice} for the ${SHORT.received} received, ${money(SHORT_RECEIVED_AMOUNT)}, and asked ${SHORT.supplier} for a credit note for the other ${SHORT_GAP}.` },
        { at, actor: person(actor), text: `chose to pay for the ${SHORT.received} received on invoice ${SHORT.invoice}.` },
      ],
    },
    {
      id: 'ask-receiving-to-check',
      label: 'Ask receiving to check the count',
      buttonLabel: 'Ask receiving to check the count',
      kind: 'send-back',
      reasonRequired: true,
      sentence: () => `${RECEIVING_CLERK.replace(/^t/, 'T')} is asked to check the count on ${SHORT.po}. The invoice stays held, and the case returns to you when the receipt is confirmed.`,
      availableWhen: () => ({ ok: true }),
      resultState: 'Sent back',
      activity: (actor, reason, at) => [{ at, actor: person(actor), text: `asked ${RECEIVING_CLERK} to check the count on ${SHORT.po}: ${clause(reason)}. Invoice ${SHORT.invoice} stays held.` }],
    },
    {
      id: 'reject-short-receipt',
      label: 'Reject the invoice',
      buttonLabel: 'Reject the invoice',
      kind: 'return',
      reasonRequired: true,
      sentence: () => `Invoice ${SHORT.invoice} is not posted. ${SHORT.supplier} is told why and asked to invoice the ${SHORT.received} received.`,
      availableWhen: () => ({ ok: true }),
      resultState: 'Returned',
      activity: (actor, reason, at) => [
        { at, text: `Invoice ${SHORT.invoice} not posted. ${SHORT.supplier} told why.` },
        { at, actor: person(actor), text: `rejected invoice ${SHORT.invoice}: ${clause(reason)}.` },
      ],
    },
  ],
  sentBackLine: `Waiting for ${RECEIVING_CLERK} to check the count on ${SHORT.po} · returns by ${FIRST_CYCLE_RETURN_DAY}`,
  sentBackWaiting: `Waiting for ${RECEIVING_CLERK} to check the count on ${SHORT.po}`,
};

export const FIRST_CYCLE_WITHOUT_PO: CaseTypeDef = {
  id: 'invoice-without-po',
  caseId: NO_PO.caseId,
  intro: 'Nothing is paid until you decide. The AP lead is informed.',
  outcomes: [
    {
      id: 'approve-without-po',
      label: 'Approve the invoice',
      buttonLabel: `Approve the invoice · ${money(NO_PO.amount)}`,
      kind: 'carry-out',
      reasonRequired: false,
      sentence: () => `Invoice ${NO_PO.invoice} for ${money(NO_PO.amount)} is posted without a purchase order and goes into the next payment proposal.`,
      availableWhen: () => ({ ok: true }),
      resultState: 'Resolved',
      activity: (actor, _reason, at) => [
        { at, actor: EXCEPTIONS, text: `posted invoice ${NO_PO.invoice} for ${money(NO_PO.amount)} for the next payment proposal.` },
        { at, actor: person(actor), text: `approved invoice ${NO_PO.invoice} without a purchase order.` },
      ],
    },
    {
      id: 'ask-for-purchase-order',
      label: 'Ask for a purchase order',
      buttonLabel: 'Ask for a purchase order',
      kind: 'send-back',
      reasonRequired: true,
      sentence: () => `The Exceptions analyst asks the requester to raise a purchase order for ${NO_PO.supplier}. The invoice stays held, and the case returns to you when the order is raised.`,
      availableWhen: () => ({ ok: true }),
      resultState: 'Sent back',
      activity: (actor, reason, at) => [{ at, actor: person(actor), text: `asked for a purchase order for invoice ${NO_PO.invoice}: ${clause(reason)}. The invoice stays held.` }],
    },
    {
      id: 'reject-without-po',
      label: 'Reject the invoice',
      buttonLabel: 'Reject the invoice',
      kind: 'return',
      reasonRequired: true,
      sentence: () => `Invoice ${NO_PO.invoice} is not posted. ${NO_PO.supplier} is told why.`,
      availableWhen: () => ({ ok: true }),
      resultState: 'Returned',
      activity: (actor, reason, at) => [
        { at, text: `Invoice ${NO_PO.invoice} not posted. ${NO_PO.supplier} told why.` },
        { at, actor: person(actor), text: `rejected invoice ${NO_PO.invoice}: ${clause(reason)}.` },
      ],
    },
  ],
  sentBackLine: `Waiting for a purchase order for ${NO_PO.supplier} · returns by ${FIRST_CYCLE_RETURN_DAY}`,
  sentBackWaiting: `Waiting for a purchase order for ${NO_PO.supplier}`,
};

/** The first cycle's own case types, by case id (S2P-0001 reads the duplicate invoice type). */
export const FIRST_CYCLE_CASE_DEFS: Readonly<Record<string, CaseTypeDef>> = {
  [BATCH.caseId]: FIRST_CYCLE_BATCH,
  [PRICE.caseId]: FIRST_CYCLE_PRICE_DIFFERENCE,
  [SHORT.caseId]: FIRST_CYCLE_SHORT_RECEIPT,
  [NO_PO.caseId]: FIRST_CYCLE_WITHOUT_PO,
};

// The two cases with no decision (4.7) have no outcomes: no person decides them, and the case
// page shows their panel instead of a decision card. So does an exact duplicate (4.4), which is
// Resolved when it is raised.

// ---- Configuration change (access spec R11, prompt K9) ----

/** K9: a proposed workflow, limit or tool-access change. It has no effect until the owner approves. */
export const CONFIG_CHANGE: CaseTypeDef = {
  id: 'config-change',
  intro: 'Nothing changes until you approve. The person who proposed this change cannot approve it.',
  outcomes: [
    {
      id: 'approve-config-change',
      label: 'Approve the change',
      buttonLabel: 'Approve the change',
      kind: 'carry-out',
      reasonRequired: false,
      sentence: () => 'The proposed change becomes active at once. The version it replaces stays in the history.',
      availableWhen: () => ({ ok: true }),
      resultState: 'Resolved',
      activity: (actor, reason, at) => [
        {
          at,
          actor: { kind: 'person', ...actor },
          text: `approved the change. It is active from now${reason.trim() ? `: ${clause(reason)}` : ''}.`,
        },
      ],
    },
    {
      id: 'reject-config-change',
      label: 'Reject the change',
      buttonLabel: 'Reject the change',
      kind: 'return',
      reasonRequired: true,
      sentence: () => 'Nothing changes: the version in use stays active, and the person who proposed it sees your reason.',
      availableWhen: () => ({ ok: true }),
      resultState: 'Returned',
      activity: (actor, reason, at) => [
        { at, actor: { kind: 'person', ...actor }, text: `rejected the change: ${clause(reason)}. The version in use stays active.` },
      ],
    },
  ],
};

// ---- Supervisor incident (access spec section 10.3 a) ----
// Decided by the owner of the role the digital employee runs under. Approve reads "Resume",
// reject "Keep paused", send back "Ask for a fix", which raises a request to the Platform engineer.

const INCIDENT_EMPLOYEE = 'the digital employee';

export const AGENT_INCIDENT: CaseTypeDef = {
  id: 'agent-incident',
  intro: 'The Supervisor holds the digital employee\'s work until you decide. The holders of the role it runs under and the Admin are informed.',
  outcomes: [
    {
      id: 'resume-digital-employee',
      label: 'Resume',
      buttonLabel: 'Resume',
      kind: 'carry-out',
      reasonRequired: false,
      sentence: () => `The Supervisor releases ${INCIDENT_EMPLOYEE}'s held work and it carries on under the same rules.`,
      availableWhen: () => ({ ok: true }),
      resultState: 'Resolved',
      activity: (actor, reason, at) => [
        {
          at,
          actor: { kind: 'person', ...actor },
          text: `resumed the digital employee${reason.trim() ? `: ${clause(reason)}` : ''}.`,
        },
      ],
    },
    {
      id: 'ask-for-a-fix',
      label: 'Ask for a fix',
      buttonLabel: 'Ask for a fix',
      kind: 'send-back',
      reasonRequired: true,
      sentence: () => 'A request goes to the Platform engineer with your reason. The work stays held, and the case comes back to you after five working days.',
      availableWhen: () => ({ ok: true }),
      resultState: 'Sent back',
      activity: (actor, reason, at) => [
        { at, actor: { kind: 'person', ...actor }, text: `asked the Platform engineer for a fix: ${clause(reason)}.` },
      ],
      request: { toRoleId: 'platform-engineer', text: 'Fix the digital employee named in this Supervisor incident' },
    },
    {
      id: 'keep-paused',
      label: 'Keep paused',
      buttonLabel: 'Keep paused',
      kind: 'return',
      reasonRequired: true,
      sentence: () => `${INCIDENT_EMPLOYEE.charAt(0).toUpperCase()}${INCIDENT_EMPLOYEE.slice(1)} stays paused for this work. People do it by hand until someone resumes it.`,
      availableWhen: () => ({ ok: true }),
      resultState: 'Returned',
      activity: (actor, reason, at) => [
        { at, actor: { kind: 'person', ...actor }, text: `kept the digital employee paused: ${clause(reason)}.` },
      ],
    },
  ],
  sentBackLine: `With the Platform engineer for a fix · returns by ${SENT_BACK_RETURN_DAY}`,
};


// ---- The cases raised when three more digital employees are switched on (rohan-digital-employees.md 4.1 to 4.3, D2) ----

const SOURCING = SWITCH_ON_STORY.sourcing;
const DRAFTS = SWITCH_ON_STORY.drafts;
const PAYMENTS = SWITCH_ON_STORY.payments;
const SOURCING_ANALYST = { kind: 'digital', employeeId: 'emp-sourcing-analyst', runningUnderRoleId: 'category-manager' } as const;
const BUYING_ASSISTANT = { kind: 'digital', employeeId: 'emp-buying-assistant', runningUnderRoleId: 'buyer' } as const;
const PAYMENTS_ANALYST = { kind: 'digital', employeeId: 'emp-payment-assistant', runningUnderRoleId: 'controller' } as const;

export const SOURCING_RECOMMENDATION: CaseTypeDef = {
  id: 'sourcing-recommendation',
  outcomes: [
    {
      id: 'award',
      label: `Award to ${SOURCING.supplier}`,
      buttonLabel: `Award to ${SOURCING.supplier}`,
      kind: 'carry-out',
      reasonRequired: false,
      sentence: () => `The Sourcing analyst drafts the ${SOURCING.year} price agreement at ${money(SOURCING.amount)} a year for you and ${SOURCING.supplier} to sign.`,
      availableWhen: () => ({ ok: true }),
      resultState: 'Resolved',
      activity: (actor, _reason, at) => [
        { at, actor: SOURCING_ANALYST, text: `is drafting the ${SOURCING.year} price agreement with ${SOURCING.supplier} at ${money(SOURCING.amount)} a year, for people to sign.` },
        { at, actor: person(actor), text: `awarded ${SOURCING.year} ${SOURCING.itemGroup} to ${SOURCING.supplier} at ${money(SOURCING.amount)} a year.` },
      ],
    },
    {
      id: 'send-back-for-quote',
      label: 'Send back for another quote',
      buttonLabel: 'Send back for another quote',
      kind: 'send-back',
      reasonRequired: true,
      sentence: () => 'The Sourcing analyst asks for one more quote and brings the case back within five working days.',
      availableWhen: () => ({ ok: true }),
      resultState: 'Sent back',
      activity: (actor, reason, at) => [{ at, actor: person(actor), text: `asked for another quote: ${clause(reason)}.` }],
    },
    {
      id: 'reject-recommendation',
      label: 'Reject the recommendation',
      buttonLabel: 'Reject the recommendation',
      kind: 'return',
      reasonRequired: true,
      sentence: () => `Nothing is awarded. Today's agreement runs to ${SOURCING.agreementEnds}.`,
      availableWhen: () => ({ ok: true }),
      resultState: 'Returned',
      activity: (actor, reason, at) => [{ at, actor: person(actor), text: `rejected the recommendation: ${clause(reason)}. Nothing is awarded.` }],
    },
  ],
  sentBackLine: `With the Sourcing analyst for another quote · returns by ${SENT_BACK_RETURN_DAY}`,
};

/** S2P-6122: PO-4514 is held while the bank change for its supplier was open when the drafts were raised. */
const draftHeld = (s: CaseState) => (s.relatedIds ?? []).includes(S2P_STORY.bankChange.caseId);
const issuedDrafts = (s: CaseState) => DRAFTS.orders.filter((o) => !draftHeld(s) || o.number !== HELD_DRAFT.number);

export const DRAFT_PO_CONFIRMATION: CaseTypeDef = {
  id: 'draft-po-confirmation',
  outcomes: [
    {
      id: 'confirm-and-issue',
      label: 'Confirm and issue',
      buttonLabel: 'Confirm and issue',
      kind: 'carry-out',
      reasonRequired: false,
      sentence: (s) =>
        draftHeld(s)
          ? `The ${issuedDrafts(s).length} purchase orders without a hold are sent to their suppliers. ${HELD_DRAFT.number} waits until the bank change is decided.`
          : `The ${issuedDrafts(s).length} purchase orders are sent to their suppliers.`,
      availableWhen: () => ({ ok: true }),
      resultState: 'Resolved',
      activity: (actor, _reason, at, s) => [
        ...(draftHeld(s)
          ? [{ at, text: `${HELD_DRAFT.number} stays held while ${S2P_STORY.bankChange.caseId}, the bank change for ${HELD_DRAFT.supplier}, is open. It is issued once that case is decided.` }]
          : []),
        { at, actor: BUYING_ASSISTANT, text: `sent ${joinAnd(issuedDrafts(s).map((o) => o.number))} to their suppliers.` },
        { at, actor: person(actor), text: `confirmed ${DRAFTS.orders.length} draft purchase orders, ${money(DRAFTS.amount)} together.` },
      ],
    },
    {
      id: 'send-back-to-change',
      label: 'Send back to change',
      buttonLabel: 'Send back to change',
      kind: 'send-back',
      reasonRequired: true,
      sentence: () => 'The drafts return to the Buying assistant with your note.',
      availableWhen: () => ({ ok: true }),
      resultState: 'Sent back',
      activity: (actor, reason, at) => [{ at, actor: person(actor), text: `asked the Buying assistant to change the drafts: ${clause(reason)}. Nothing is issued.` }],
    },
    {
      id: 'reject-drafts',
      label: 'Reject the drafts',
      buttonLabel: 'Reject the drafts',
      kind: 'return',
      reasonRequired: true,
      sentence: () => 'Nothing is issued. The requisitions return to you to order by hand.',
      availableWhen: () => ({ ok: true }),
      resultState: 'Returned',
      activity: (actor, reason, at) => [{ at, actor: person(actor), text: `rejected the drafts: ${clause(reason)}. Nothing is issued.` }],
    },
  ],
  sentBackLine: `With the Buying assistant to change · returns by ${SENT_BACK_RETURN_DAY}`,
};

/** S2P-6124: the proposal as raised. With the CFO as second approver it is the variant after S2P-6109 was approved. */
const proposal = (s: CaseState) =>
  s.secondApproverRoleId
    ? { invoices: PAYMENTS.matchedInvoices, amount: PAYMENTS.matchedAmount, held: 0 }
    : { invoices: PAYMENTS.proposedInvoices, amount: PAYMENTS.proposedAmount, held: PAYMENTS.held };

export const PAYMENT_RUN_RELEASE: CaseTypeDef = {
  id: 'payment-run-release',
  outcomes: [
    {
      id: 'approve-proposal',
      label: 'Approve the proposal',
      buttonLabel: 'Approve the proposal',
      kind: 'carry-out',
      reasonRequired: false,
      sentence: (s) =>
        proposal(s).held
          ? `The ${proposal(s).invoices} invoices are released on ${PAYMENTS.runDate}. The ${proposal(s).held} held invoices stay held until the bank change is decided.`
          : `The ${proposal(s).invoices} invoices are released on ${PAYMENTS.runDate}.`,
      availableWhen: () => ({ ok: true }),
      resultState: 'Resolved',
      activity: (actor, _reason, at, s) => [
        { at, actor: person(actor), text: `approved Friday's payment proposal: ${proposal(s).invoices} invoices, ${money(proposal(s).amount)}.` },
      ],
    },
    {
      id: 'reject-proposal',
      label: 'Reject the proposal',
      buttonLabel: 'Reject the proposal',
      kind: 'return',
      reasonRequired: true,
      sentence: () => 'Nothing is released. The Payments & close analyst rebuilds the proposal with your note and returns it.',
      availableWhen: () => ({ ok: true }),
      resultState: 'Returned',
      activity: (actor, reason, at) => [
        { at, actor: PAYMENTS_ANALYST, text: 'is rebuilding the proposal with the note.' },
        { at, actor: person(actor), text: `rejected Friday's payment proposal: ${clause(reason)}. Nothing is released.` },
      ],
    },
  ],
};

// ---- Set-up approvals (access spec section 10, R14; iris-ui-ux.md IN-01) ----
// Set-up approvals are Inbox decisions like any other. Nothing changes until the decider
// approves; the caller carries out the approval. Raised by `setupApprovalCase()` in
// src/domain/setupApproval.ts.

function approvalType(id: CaseType, what: string, effect: string): CaseTypeDef {
  return {
    id,
    intro: 'Nothing changes until you approve. The person who proposed it cannot approve it.',
    outcomes: [
      {
        id: `approve-${id}`,
        label: `Approve the ${what}`,
        buttonLabel: `Approve the ${what}`,
        kind: 'carry-out',
        reasonRequired: false,
        sentence: () => effect,
        availableWhen: () => ({ ok: true }),
        resultState: 'Resolved',
        activity: (actor, reason, at) => [
          { at, actor: { kind: 'person', ...actor }, text: `approved the ${what}${reason.trim() ? `: ${clause(reason)}` : ''}.` },
        ],
      },
      {
        id: `reject-${id}`,
        label: `Reject the ${what}`,
        buttonLabel: `Reject the ${what}`,
        kind: 'return',
        reasonRequired: true,
        sentence: () => `Nothing changes, and the person who proposed the ${what} sees your reason.`,
        availableWhen: () => ({ ok: true }),
        resultState: 'Returned',
        activity: (actor, reason, at) => [
          { at, actor: { kind: 'person', ...actor }, text: `rejected the ${what}: ${clause(reason)}.` },
        ],
      },
    ],
  };
}

// IN-01: an access change (a joiner, a widened scope) waits for this approval; the wording never
// says the change is immediate, since giving or widening access always waits for the owner.
export const ACCESS_REQUEST = approvalType('access-request', 'access change', 'Approving gives the access as proposed, with the same checks as in set-up. Your decision is written to the log.');
export const AGENT_ASSIGNMENT = approvalType('agent-assignment', 'digital employee assignment', 'Approving lets it work under the role in "proposes only". Your decision is written to the log.');
export const GO_LIVE = approvalType('go-live', 'go-live', 'Approving records your signature. Your decision is written to the log.');

/**
 * EO-04 with Kiran's ruling: the 30-day first review is an `agent-assignment` case with its own
 * three outcomes. "Propose a move up" raises the move-up case and does not perform it; it is
 * refused for a digital employee whose work ends in a people-only action (section 10.2).
 */
export const FIRST_REVIEW: CaseTypeDef = {
  id: 'agent-assignment',
  intro: 'After 30 days in "proposes only", the owner of the role decides what happens next. Any holder of the role can still stop it at once.',
  outcomes: [
    {
      id: 'review-keep',
      label: 'Keep as it is',
      buttonLabel: 'Keep as it is',
      kind: 'carry-out',
      reasonRequired: false,
      sentence: () => 'It keeps working in "proposes only", within the same scope. Written to the log.',
      availableWhen: () => ({ ok: true }),
      resultState: 'Resolved',
      activity: (actor, reason, at) => [
        { at, actor: { kind: 'person', ...actor }, text: `kept it as it is after the first review${reason.trim() ? `: ${clause(reason)}` : ''}.` },
      ],
    },
    {
      id: 'review-pause',
      label: 'Pause',
      buttonLabel: 'Pause it',
      kind: 'carry-out',
      reasonRequired: true,
      sentence: () => 'It stops preparing work at once. Its open cases stay with the holders of the role.',
      availableWhen: () => ({ ok: true }),
      resultState: 'Resolved',
      activity: (actor, reason, at) => [
        { at, actor: { kind: 'person', ...actor }, text: `paused it after the first review: ${clause(reason)}.` },
      ],
    },
    {
      id: 'review-move-up',
      label: 'Propose a move up',
      buttonLabel: 'Propose a move up',
      kind: 'carry-out',
      reasonRequired: false,
      sentence: () => 'Raises a move-up case for the role above to decide. Nothing changes until it is approved.',
      availableWhen: (s) => {
        const why = s.firstReviewOf ? moveUpRefusal(s.firstReviewOf) : null;
        return why ? { ok: false, why } : { ok: true };
      },
      unavailableTag: 'Stays with people',
      resultState: 'Resolved',
      activity: (actor, reason, at) => [
        { at, actor: { kind: 'person', ...actor }, text: `proposed a move up after the first review${reason.trim() ? `: ${clause(reason)}` : ''}. A move-up case is raised; nothing changes until it is decided.` },
      ],
    },
  ],
};

const CASE_TYPES: Partial<Record<CaseType, CaseTypeDef>> = {
  'config-change': CONFIG_CHANGE,
  'agent-incident': AGENT_INCIDENT,
  'access-request': ACCESS_REQUEST,
  'agent-assignment': AGENT_ASSIGNMENT,
  'go-live': GO_LIVE,
  'duty-correction': DUTY_REFUND_CLAIM,
  'supplier-bank-change': BANK_DETAIL_CHANGE,
  'supplier-activation': SUPPLIER_ACTIVATION,
  'po-above-buyer-cap': PURCHASE_ORDER_APPROVAL,
  'supplier-claim': SUPPLIER_CLAIM,
  'duplicate-invoice': DUPLICATE_INVOICE,
  'sourcing-recommendation': SOURCING_RECOMMENDATION,
  'draft-po-confirmation': DRAFT_PO_CONFIRMATION,
  'payment-run-release': PAYMENT_RUN_RELEASE,
};

/**
 * PR 17 (iris-ui-ux.md, answers of 9 December 2026): how each outcome reads on screen once chosen.
 * `what` is the lower-case noun phrase after "Decided: "; `by` names who carries out the work that
 * follows while a later step remains (`caseScreenState` in src/utils/caseView.ts decides when);
 * `waitingOn` is who was asked for what, for an outcome that waits on others before the decision.
 * Every outcome of every case type has an entry (caseStates.test.ts checks it).
 */
export interface OutcomeOnScreen {
  what: string;
  by?: string;
  /** What follows while a later step remains, in place of "<by> is carrying it out": "Scheduled · paid on their due dates" (Rohan 14.3 point 4). */
  next?: string;
  waitingOn?: { who: string; what: string };
}

export const OUTCOME_ON_SCREEN: Record<string, OutcomeOnScreen> = {
  // Duty refund claim (S2P-6105)
  'file-refund-claim': { what: 'claim back the duty', by: 'Trade compliance analyst' },
  'wait-for-evidence': { what: 'wait for origin evidence', waitingOn: { who: SUPPLIER, what: 'origin evidence' } },
  'accept-declared-origin': { what: `${DECLARED_ORIGIN} origin accepted` },
  // Bank detail change (S2P-6109)
  'confirm-call-back-and-approve': { what: 'bank detail change approved' },
  'approve-bank-change': { what: 'bank detail change approved' },
  'ask-for-bank-letter': { what: 'bank letter asked for', waitingOn: { who: BANK.supplier, what: 'a bank letter' } },
  'reject-bank-change': { what: 'bank detail change rejected' },
  // Supplier activation (S2P-6104)
  'confirm-call-back-and-activate': { what: 'supplier activated' },
  'send-back-for-documents': { what: 'evidence asked for', waitingOn: { who: KESTREL.supplier, what: 'a bank call-back' } },
  'reject-supplier': { what: 'supplier rejected' },
  // Purchase order above the buyer's cap (S2P-3102)
  'approve-purchase-order': { what: 'purchase order approved' },
  'send-back-to-buyer': { what: 'changes asked for', waitingOn: { who: personName(PO_4502.buyerId), what: 'changes to the purchase order' } },
  'reject-purchase-order': { what: 'purchase order rejected' },
  // Claim from the supplier (raised from S2P-6105)
  'claim-from-supplier': { what: `duty claimed from ${SUPPLIER}`, by: 'Exceptions analyst' },
  'send-back-to-analyst': { what: 'revised claim asked for', waitingOn: { who: 'the Trade compliance analyst', what: 'a revised claim' } },
  'do-not-claim': { what: `duty not claimed from ${SUPPLIER}` },
  // Duplicate invoice
  'confirm-duplicate': { what: 'duplicate confirmed' },
  'not-a-duplicate': { what: 'invoice posted' },
  // First cycle after go-live (14.1)
  'confirm-matched-batch': { what: `${BATCH.count} matched invoices confirmed`, next: 'Scheduled · paid on their due dates' },
  'send-back-matched-batch': { what: 'questioned invoices asked for', waitingOn: { who: 'the Exceptions analyst', what: 'the invoices you question' } },
  'accept-price-difference': { what: 'price difference accepted', next: 'Paid in the next payment proposal' },
  'ask-for-credit-note': { what: 'credit note asked for', waitingOn: { who: PRICE.supplier, what: 'a credit note' } },
  'reject-price-difference': { what: 'invoice rejected' },
  'pay-for-received': { what: 'quantity received to be paid', next: 'Paid in the next payment proposal' },
  'ask-receiving-to-check': { what: 'count check asked for', waitingOn: { who: RECEIVING_CLERK, what: 'a count check' } },
  'reject-short-receipt': { what: 'invoice rejected' },
  'approve-without-po': { what: 'invoice approved without a purchase order', next: 'Paid in the next payment proposal' },
  'ask-for-purchase-order': { what: 'purchase order asked for', waitingOn: { who: 'the requester', what: 'a purchase order' } },
  'reject-without-po': { what: 'invoice rejected' },
  // Workflow change
  'approve-config-change': { what: 'workflow change approved' },
  'reject-config-change': { what: 'workflow change rejected' },
  // Digital employee paused (S2P-6103)
  'resume-digital-employee': { what: 'digital employee resumed' },
  'ask-for-a-fix': { what: 'fix asked for', waitingOn: { who: 'the Platform engineer', what: 'a fix' } },
  'keep-paused': { what: 'kept paused' },
  // Sourcing recommendation
  award: { what: `work awarded to ${SOURCING.supplier}`, by: 'Sourcing analyst' },
  'send-back-for-quote': { what: 'another quote asked for', waitingOn: { who: 'the Sourcing analyst', what: 'another quote' } },
  'reject-recommendation': { what: 'recommendation rejected' },
  // Draft purchase orders
  'confirm-and-issue': { what: 'draft purchase orders issued' },
  'send-back-to-change': { what: 'changes asked for', waitingOn: { who: 'the Buying assistant', what: 'changes to the drafts' } },
  'reject-drafts': { what: 'draft purchase orders rejected' },
  // Payment run release
  'approve-proposal': { what: 'payment proposal approved', by: 'Payment file job' },
  'reject-proposal': { what: 'payment proposal rejected', by: 'Payments & close analyst' },
  // Set-up approvals
  'approve-access-request': { what: 'access change approved' },
  'reject-access-request': { what: 'access change rejected' },
  'approve-agent-assignment': { what: 'digital employee assignment approved' },
  'reject-agent-assignment': { what: 'digital employee assignment rejected' },
  'approve-go-live': { what: 'go-live signed' },
  'reject-go-live': { what: 'go-live rejected' },
  // First review
  'review-keep': { what: 'kept as it is' },
  'review-pause': { what: 'paused' },
  'review-move-up': { what: 'move up proposed' },
};

/** Every case type with its own outcomes. */
export const CASE_TYPE_DEFS: readonly CaseTypeDef[] = [...Object.values(CASE_TYPES).filter((d): d is CaseTypeDef => Boolean(d)), ...Object.values(FIRST_CYCLE_CASE_DEFS)];

/** The case type's own outcomes, or undefined when no person chooses an outcome on it. */
export function caseTypeDef(caseType: CaseType | undefined, opts: { firstReview?: boolean; caseId?: string } = {}): CaseTypeDef | undefined {
  if (caseType === 'agent-assignment' && opts.firstReview) return FIRST_REVIEW;
  // 14.1: a first-cycle case of a new organisation has its own outcomes.
  const firstCycle = opts.caseId ? FIRST_CYCLE_CASE_DEFS[opts.caseId] : undefined;
  if (firstCycle && firstCycle.id === caseType) return firstCycle;
  return caseType ? CASE_TYPES[caseType] : undefined;
}

// ---- decide() ----

export type DecideResult =
  | {
      ok: true;
      outcome: OutcomeDef;
      status: CaseStatusName;
      /** New Activity lines, newest first. */
      activity: CaseActivityLine[];
      followOn?: FollowOnCase;
      /**
       * K6: set when this approval is the first of two. The case stays Needs a person and moves
       * to this role (A8); nothing is carried out yet.
       */
      secondApproverRoleId?: RoleId;
      /** R8: the call-back this outcome confirmed, to keep on the case. */
      callBack?: CallBack;
      /** Section 10, R14: a request the outcome raises on the case. */
      request?: OutcomeRequest;
    }
  | { ok: false; why: string };

/**
 * The next state of a case after a person chooses an outcome, or why it is refused.
 * `at` is the demo clock time written on the Activity lines ("11:30").
 */
export function decide(
  state: CaseState,
  outcomeId: string,
  actor: DecisionActor,
  reason: string,
  at: string,
): DecideResult {
  const type = caseTypeDef(state.caseType, { firstReview: Boolean(state.firstReviewOf), caseId: state.caseId });
  const outcome = type?.outcomes.find((o) => o.id === outcomeId);
  if (!type || !outcome) return { ok: false, why: 'This outcome does not belong to this case.' };
  if (state.status !== 'Needs a person') return { ok: false, why: 'This case is not waiting for a decision.' };
  const available = outcome.availableWhen(state);
  if (!available.ok) return { ok: false, why: available.why ?? 'This outcome is not available yet.' };
  if ((outcome.reasonRequired || (outcome.kind === 'carry-out' && state.approveNeedsReason)) && reason.trim().length === 0) {
    return { ok: false, why: `Give a reason to ${outcome.label.toLowerCase()}.` };
  }
  const callBack = outcome.needsCallBack && state.callBack ? { spokeTo: clause(state.callBack.spokeTo), time: clause(state.callBack.time) } : undefined;
  // K6: the first of two approvals records the approval and hands the case to the second approver.
  const second = state.secondApproverRoleId;
  if (outcome.kind === 'carry-out' && second && !state.firstApproval) {
    const why = reason.trim() ? `: ${clause(reason)}` : '';
    return {
      ok: true,
      outcome,
      status: 'Needs a person',
      activity: [
        {
          at,
          actor: { kind: 'person', ...actor },
          text: `gave the first approval${why}. The case goes to the ${roleName(second)} as second approver.`,
        },
        // The outcome's own lines (the call-back), older than the hand-over.
        ...outcome.activity(actor, reason, at, state),
      ],
      secondApproverRoleId: second,
      ...(callBack ? { callBack } : {}),
    };
  }
  return {
    ok: true,
    outcome,
    status: outcome.resultState,
    activity: outcome.activity(actor, reason, at, state),
    ...(outcome.followOn ? { followOn: outcome.followOn } : {}),
    ...(callBack ? { callBack } : {}),
    ...(outcome.request ? { request: outcome.request } : {}),
  };
}

// ---- Evidence arriving (section 4.2; the Demo control that calls it is prompt R7) ----

export interface EvidenceReceived {
  status: CaseStatusName;
  evidenceComplete: true;
  /** A new time limit from `atIso`: the routing row's hours for the case type, through route's table. */
  timeLimitAt: string;
  activity: CaseActivityLine[];
}

/**
 * The duty case when Tembusu's origin evidence arrives: back to Needs a person with a new
 * time limit (the routing row's hours, as route() sets it; 24 for a duty case) and one Activity line. Null when the case has nothing to receive.
 * `atIso` is the demo clock, "2026-11-17T14:10".
 */
export function receiveEvidence(state: CaseState, atIso: string): EvidenceReceived | null {
  if (state.caseType !== DUTY_REFUND_CLAIM.id || state.evidenceComplete) return null;
  return {
    status: 'Needs a person',
    evidenceComplete: true,
    timeLimitAt: addHoursIso(atIso, timeLimitHoursFor(state.caseType)),
    activity: [
      {
        at: atIso.slice(11, 16),
        actor: TRADE_ANALYST,
        text: `received ${SUPPLIER}'s origin evidence and put it on the case, which needs a decision again. The evidence supports ${CLAIMED_ORIGIN} origin.`,
      },
    ],
  };
}
