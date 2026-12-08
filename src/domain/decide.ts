// Case types: the outcomes a person can choose on a case, when each is available, the state
// it leads to and what it writes to Activity (rohan-s2p-process.md section 4, prompt R6).
// Pure: no React, no clock. Who may decide stays in src/access (`can()`); this file says only
// what a decision does. Case type ids are the architect's `CaseType`; status words are the
// ones on screen (`CaseStatusName`).

import { ROLES_BY_ID } from '../data/access/roles';
import { PEOPLE } from '../data/mockData';
import { S2P_STORY, money } from '../data/s2pStory';
import { ROUTING_ROWS } from '../data/access/routing';
import { addHoursIso, timeLimitHoursFor } from '../access/route';
import type { CaseOutcome, CaseStatusName, CaseType, RoleId, S2PStage } from '../types/access';
import type { CaseActivityLine } from '../types/caseDetail';
import type { Department } from '../types/console';

/** What a case type's rules need to know about a case. */
export interface CaseState {
  caseType?: CaseType;
  status: CaseStatusName;
  /** The case type's evidence is on the case (duty case: Tembusu's origin evidence). */
  evidenceComplete: boolean;
  /** Documents on the case, outstanding ones left out. */
  documentCount: number;
  /** K6: the second approver's role, when the authority row asks for one (A8). */
  secondApproverRoleId?: RoleId;
  /** K6: set once the first approver has approved; the next approval is the second. */
  firstApproval?: { personId: string; roleId: RoleId; at: string };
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
  /** Activity lines, newest first. */
  activity: (actor: DecisionActor, reason: string, at: string, state: CaseState) => CaseActivityLine[];
  followOn?: FollowOnCase;
}

export interface CaseTypeDef {
  id: CaseType;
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

const personName = (id: string) => PEOPLE.find((p) => p.id === id)?.name ?? id;
const roleName = (id: RoleId) => ROLES_BY_ID[id].name;
/** "Hannah Brooks (Category manager)". */
const named = (personId: string, roleId: RoleId) => `${personName(personId)} (${roleName(roleId)})`;
/** A reason as it ends a sentence: no doubled full stop. */
const clause = (reason: string) => reason.trim().replace(/[.\s]+$/, '');

/** "Opens when Tembusu's origin evidence is on the case." */
export const DUTY_EVIDENCE_WHY = `Opens when ${SUPPLIER}'s origin evidence is on the case.`;

/** Five working days after the case was raised (Tue 17 Nov): "Tue 24 Nov". */
const SENT_BACK_RETURN_DAY = 'Tue 24 Nov';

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
  sentence: () =>
    `The duty stays paid. Landed cost rises to ${money(PO.landedCost.unitCostWithDuty)} a unit, the supplier record is corrected, and ${personName('hannah-brooks')} and the Controller are informed.`,
  availableWhen: () => ({ ok: true }),
  resultState: 'Returned',
  activity: (actor, reason, at) => [
    {
      at,
      text: `Landed cost for ${PO.part.number} updated to ${money(PO.landedCost.unitCostWithDuty)} a unit. ${SUPPLIER}'s origin corrected to ${DECLARED_ORIGIN}. ${named('hannah-brooks', 'category-manager')}, ${named('claire-bennett', 'controller')} and ${named('david-patel', 'ap-lead')} informed.`,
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

const CASE_TYPES: Partial<Record<CaseType, CaseTypeDef>> = {
  'duty-correction': DUTY_REFUND_CLAIM,
};

// ---- Generic outcomes (R6), for case types without their own ----

const GENERIC_OUTCOMES: Record<CaseOutcome, OutcomeDef> = {
  approve: {
    id: 'approve',
    label: 'Approve',
    buttonLabel: 'Approve',
    kind: 'carry-out',
    reasonRequired: false,
    sentence: () => 'The digital employee carries out the proposal.',
    availableWhen: () => ({ ok: true }),
    resultState: 'In progress',
    activity: (actor, reason, at) => [
      { at, actor: { kind: 'person', ...actor }, text: reason.trim() ? `approved: ${clause(reason)}.` : 'approved.' },
    ],
  },
  'send-back': {
    id: 'send-back',
    label: 'Send back',
    buttonLabel: 'Send back',
    kind: 'send-back',
    reasonRequired: true,
    sentence: () => 'The case goes back to whoever raised it, with five working days.',
    availableWhen: () => ({ ok: true }),
    resultState: 'Sent back',
    activity: (actor, reason, at) => [
      { at, actor: { kind: 'person', ...actor }, text: `sent the case back: ${clause(reason)}.` },
    ],
  },
  reject: {
    id: 'reject',
    label: 'Reject',
    buttonLabel: 'Reject',
    kind: 'return',
    reasonRequired: true,
    sentence: () => 'The proposal is not carried out and the case is returned.',
    availableWhen: () => ({ ok: true }),
    resultState: 'Returned',
    activity: (actor, reason, at) => [
      { at, actor: { kind: 'person', ...actor }, text: `rejected the proposal: ${clause(reason)}.` },
    ],
  },
};

/**
 * R6: Approve, Send back and Reject, limited to the outcomes the routing table allows for the
 * case type (A1). Used by decide() for every case type that has no outcomes of its own.
 */
export function genericCaseTypeDef(caseType: CaseType | undefined): CaseTypeDef | undefined {
  if (!caseType) return undefined;
  const row = ROUTING_ROWS.find((r) => r.caseType === caseType);
  if (!row) return undefined;
  return { id: caseType, outcomes: row.outcomes.map((o) => GENERIC_OUTCOMES[o]) };
}

/** The case type's own outcomes, or undefined when the type still uses the generic choices. */
export function caseTypeDef(caseType: CaseType | undefined): CaseTypeDef | undefined {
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
  const type = caseTypeDef(state.caseType) ?? genericCaseTypeDef(state.caseType);
  const outcome = type?.outcomes.find((o) => o.id === outcomeId);
  if (!type || !outcome) return { ok: false, why: 'This outcome does not belong to this case.' };
  if (state.status !== 'Needs a person') return { ok: false, why: 'This case is not waiting for a decision.' };
  const available = outcome.availableWhen(state);
  if (!available.ok) return { ok: false, why: available.why ?? 'This outcome is not available yet.' };
  if (outcome.reasonRequired && reason.trim().length === 0) {
    return { ok: false, why: `Give a reason to ${outcome.label.toLowerCase()}.` };
  }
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
      ],
      secondApproverRoleId: second,
    };
  }
  return {
    ok: true,
    outcome,
    status: outcome.resultState,
    activity: outcome.activity(actor, reason, at, state),
    ...(outcome.followOn ? { followOn: outcome.followOn } : {}),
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
  if (!state.caseType || !caseTypeDef(state.caseType) || state.evidenceComplete) return null;
  return {
    status: 'Needs a person',
    evidenceComplete: true,
    timeLimitAt: addHoursIso(atIso, timeLimitHoursFor(state.caseType)),
    activity: [
      {
        at: atIso.slice(11, 16),
        actor: TRADE_ANALYST,
        text: `received ${SUPPLIER}'s origin evidence and returned the case. The evidence supports ${CLAIMED_ORIGIN} origin.`,
      },
    ],
  };
}
