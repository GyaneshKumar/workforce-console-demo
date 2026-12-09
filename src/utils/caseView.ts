import { WithinDigitalEmployeeLimitError, addHoursIso, route } from '../access/route';
import { ROLES_BY_ID } from '../data/access/roles';
import { getCaseDetail } from '../data/caseDetails';
import { S2P_STORY } from '../data/s2pStory';
import { NORVIK_US } from '../data/access/assignments';
import { caseTypeLabel, timeLeftWords, withHolderNames, type NamedPerson } from '../data/s2pCases';
import {
  OUTCOME_ON_SCREEN,
  caseTypeDef,
  decide,
  FIRST_CYCLE_CASE_DEFS,
  receiveEvidence,
  type CaseState,
  type CaseTypeDef,
  type DecideResult,
  type DecisionActor,
  type FollowOnCase,
  type OutcomeDef,
  type OutcomeKind,
} from '../domain/decide';
import type { AccessResource, CaseOutcome, CaseStatusName, RoleId } from '../types/access';
import { getDigitalEmployeeProfile } from '../data/employeeRoster';
import type { CaseActivityLine, CaseCheckRow, CaseDetail, CaseDocumentRow, CaseFacts } from '../types/caseDetail';
import type { FlowId, LogEntry, OperationalCase } from '../types/console';
import { personNameIn } from '../data/workspacePeople';

// Pure logic behind the case page (iris-ui-ux.md section 4, prompt UI-03).

const FACT_KEYS = [
  'caseType', 'stage', 'amount', 'category', 'entity', 'raisedAt', 'raisedBy', 'needsDecision',
  'decidingRoleId', 'concernsRoleId', 'informedRoleIds', 'claimedBy', 'timeLimitAt',
  'firstApproval', 'secondApproval',
] as const satisfies readonly (keyof CaseFacts)[];

/** Copies one fact the record carries onto `facts`: a copy of what the record already holds, never a new value. */
function copyFact<K extends keyof CaseFacts>(facts: CaseFacts, record: CaseFacts, key: K): void {
  const value = record[key];
  if (value !== undefined) facts[key] = value;
}

/**
 * The access and routing facts of a case: the case page seed (`detail.facts`), overridden by
 * any of the same fields set on the case record itself, so records that carry them just work.
 */
export function caseFacts(record: CaseFacts & { id: string }, detail?: Pick<CaseDetail, 'facts'>): CaseFacts {
  const facts: CaseFacts = { ...detail?.facts };
  for (const key of FACT_KEYS) copyFact(facts, record, key);
  return facts;
}

export interface RoutedCase {
  /** Undefined when not known; null when the case needs no decision from a person. */
  decidingRoleId: RoleId | null | undefined;
  informedRoleIds: RoleId[];
  secondApproverRoleId?: RoleId;
  /** ISO local time "YYYY-MM-DDTHH:MM", or null. */
  timeLimitAt: string | null;
}

/** Adds hours to an ISO local time "YYYY-MM-DDTHH:MM". */
export function addHours(isoLocal: string, hours: number): string {
  return addHoursIso(isoLocal, hours);
}

/**
 * Who decides, who is informed and the time limit. `route()` is the only source (K4): a
 * record carries what the seed's route() call returned (and what escalation and second
 * approval changed since); a record without it is routed here when its facts are complete.
 * With too few facts the decider stays unknown; nothing is guessed from the authority table.
 */
export function routeCase(facts: CaseFacts): RoutedCase {
  const informed = facts.informedRoleIds;
  if (facts.needsDecision === false) {
    return { decidingRoleId: null, informedRoleIds: informed ?? [], timeLimitAt: null };
  }
  if (facts.decidingRoleId !== undefined) {
    return {
      decidingRoleId: facts.decidingRoleId,
      informedRoleIds: informed ?? [],
      ...(facts.secondApproval ? { secondApproverRoleId: facts.secondApproval.roleId } : {}),
      timeLimitAt: facts.decidingRoleId === null ? null : (facts.timeLimitAt ?? null),
    };
  }
  const { caseType, stage, entity, raisedAt, raisedBy } = facts;
  if (!caseType || !stage || !entity || !raisedAt || !raisedBy) {
    return { decidingRoleId: undefined, informedRoleIds: informed ?? [], timeLimitAt: null };
  }
  try {
    const routed = route({ ...facts, caseType, stage, entity, raisedAt, raisedBy });
    return {
      decidingRoleId: routed.decidingRoleId,
      informedRoleIds: informed ?? routed.informedRoleIds,
      ...(routed.secondApprover ? { secondApproverRoleId: routed.secondApprover } : {}),
      timeLimitAt: routed.timeLimitAt,
    };
  } catch (e) {
    // A band within the digital employee's limit: no person decides.
    if (e instanceof WithinDigitalEmployeeLimitError) {
      return { decidingRoleId: null, informedRoleIds: informed ?? [], timeLimitAt: null };
    }
    throw e;
  }
}

/** The third argument of can() for a case: its facts, and what escalation and approvals changed. */
export function caseAccessResource(
  caseId: string,
  facts: CaseFacts,
  routed: RoutedCase,
  record?: Pick<OperationalCase, 'escalatedToRoleId' | 'escalatedBecause' | 'preparedByPersonId' | 'firstApproval' | 'requests'>,
): AccessResource {
  // Access spec section 10, R14: the role an open request is addressed to may view the case.
  const requested = [...new Set((record?.requests ?? []).filter((r) => !r.done).map((r) => r.toRoleId))];
  return {
    caseId,
    caseType: facts.caseType,
    stage: facts.stage,
    category: facts.category,
    entity: facts.entity,
    decidingRoleId: routed.decidingRoleId,
    informedRoleIds: routed.informedRoleIds,
    secondApproverRoleId: routed.secondApproverRoleId,
    raisedByPersonId: facts.raisedBy?.kind === 'person' ? facts.raisedBy.id : undefined,
    ...(record?.escalatedToRoleId ? { escalatedToRoleId: record.escalatedToRoleId } : {}),
    ...(record?.escalatedBecause ? { escalatedBecause: record.escalatedBecause } : {}),
    ...(record?.preparedByPersonId ? { preparedByPersonId: record.preparedByPersonId } : {}),
    ...(record?.firstApproval ? { firstApproverPersonId: record.firstApproval.personId } : {}),
    ...(requested.length ? { requestedRoleIds: requested } : {}),
  };
}

export interface CaseContext {
  detail?: CaseDetail;
  facts: CaseFacts;
  routed: RoutedCase;
  resource: AccessResource;
}

/** Everything the case page and Previous / Next need to know about one case record. */
export function caseContext(record: OperationalCase): CaseContext {
  const detail = getCaseDetail(record.id, record);
  const facts = caseFacts(record, detail);
  const routed = routeCase(facts);
  return { detail, facts, routed, resource: caseAccessResource(record.id, facts, routed, record) };
}

/** Whole hours from `now` to the time limit, rounded: "21h left". Both ISO local times. */
export function hoursLeft(timeLimitAt: string, now: string): number {
  return Math.round((new Date(timeLimitAt).getTime() - new Date(now).getTime()) / 3_600_000);
}

/** "21h left, then Controller". Null when there is no role above. */
export function timeLeftText(hours: number, roleAboveId: RoleId | null): string {
  const left = timeLeftWords(hours);
  return roleAboveId ? `${left}, then ${ROLES_BY_ID[roleAboveId].name}` : left;
}

/** "HH:MM" of an ISO local time. */
export function clockTime(isoLocal: string): string {
  return isoLocal.slice(11, 16);
}

// ---- Order of cases: the Cases list order, used by Previous and Next ----

const SEVERITY_ORDER: Record<OperationalCase['severity'], number> = { High: 0, Medium: 1, Low: 2 };

/** The cases of one process flow in the order of the Cases list: worst first, stable. */
export function caseListOrder<T extends Pick<OperationalCase, 'flowId' | 'severity'>>(
  cases: readonly T[],
  flowId: FlowId,
): T[] {
  return cases
    .filter((c) => c.flowId === flowId)
    .map((c, i) => ({ c, i }))
    .sort((a, b) => SEVERITY_ORDER[a.c.severity] - SEVERITY_ORDER[b.c.severity] || a.i - b.i)
    .map(({ c }) => c);
}

/** Previous and next ids around `id` in `ids`; null at either end or when `id` is not there. */
export function neighbours(ids: readonly string[], id: string): { previous: string | null; next: string | null } {
  const i = ids.indexOf(id);
  if (i < 0) return { previous: null, next: null };
  return { previous: i > 0 ? ids[i - 1] : null, next: i < ids.length - 1 ? ids[i + 1] : null };
}

// ---- Decision choices (from the case type, src/domain/decide.ts) ----

export interface DecisionChoice {
  /** Unique on the case: the case type's outcome id, or the generic outcome. */
  id: string;
  outcome: CaseOutcome;
  label: string;
  /** The decision button once chosen; the label when left out. */
  buttonLabel?: string;
  /** What will happen, shown before the person presses. */
  effect: string;
  reasonRequired: boolean;
  /** Set while the choice cannot be chosen: the tag and what opens it. */
  unavailable?: { tag: string; why: string };
  /** The case type's outcome id, passed to decide(). */
  typeOutcomeId: string;
  /** How the outcome acts: carry out, send back or return. */
  kind: OutcomeKind;
  /** R8: opens only when both call-back fields are filled ("Who you spoke to", "Time of call"). */
  callBackRequired?: true;
}

export const NO_CHOICE_LABEL = 'Choose an outcome to continue';

/** The decision button's text: the action once a choice is made. */
export function decisionButtonLabel(choice: DecisionChoice | null): string {
  return choice ? (choice.buttonLabel ?? choice.label) : NO_CHOICE_LABEL;
}

/** A choice label inside a sentence: "accept China origin" (only the first letter is lowered). */
export function labelInSentence(label: string): string {
  return label.charAt(0).toLowerCase() + label.slice(1);
}

/** The reason line under the choices: when the reason is required (available choices only). */
export function reasonHint(choices: readonly DecisionChoice[]): string {
  const needing = choices.filter((c) => c.reasonRequired && !c.unavailable).map((c) => labelInSentence(c.label));
  if (needing.length === 0) return 'optional';
  return `required to ${needing.join(' or ')}`;
}

/** True when the decision may be submitted. */
export function canSubmitDecision(choice: DecisionChoice | null, reason: string): boolean {
  if (!choice || choice.unavailable) return false;
  return !choice.reasonRequired || reason.trim().length > 0;
}

// ---- Step line ----

/** 'not-needed': a later step the person's choice cancelled ("Not needed · the change was rejected"). */
export type StepState = 'done' | 'current' | 'later' | 'not-needed';

export interface StepView {
  label: string;
  detail?: string;
  state: StepState;
}

/** "4 documents · 1 outstanding" or "5 documents · complete"; undefined with no documents. */
export function evidenceSummary(documents: CaseDetail['documents']): string | undefined {
  if (!documents || documents.length === 0) return undefined;
  const outstanding = documents.filter((d) => d.outstanding).length;
  const onCase = documents.length - outstanding;
  const count = `${onCase} document${onCase === 1 ? '' : 's'}`;
  return outstanding > 0 ? `${count} · ${outstanding} outstanding` : `${count} · complete`;
}

/** States of the five steps (three when the case type names no later steps) for a status. */
export function stepStates(status: CaseStatusName, stepCount: 3 | 5): StepState[] {
  const states: Record<CaseStatusName, StepState[]> = {
    'Needs a person': ['done', 'done', 'current', 'later', 'later'],
    'In progress': ['done', 'done', 'later', 'later', 'later'],
    'Sent back': ['done', 'done', 'later', 'later', 'later'],
    Returned: ['done', 'done', 'done', 'later', 'later'],
    'Waiting for refund': ['done', 'done', 'done', 'done', 'later'],
    Resolved: ['done', 'done', 'done', 'done', 'done'],
  };
  return states[status].slice(0, stepCount);
}

/** What one of a case's two later steps becomes after an outcome. */
export interface AfterStep {
  state: StepState;
  label?: string;
  detail?: string;
}

const notNeeded = (why: string): AfterStep => ({ state: 'not-needed', detail: `Not needed · ${why}` });
const both = (step: AfterStep): readonly [AfterStep, AfterStep] => [step, step];
const DONE: AfterStep = { state: 'done' };
const LATER: AfterStep = { state: 'later' };

/**
 * QA: after a decision the step line shows only the steps that still apply given the choice.
 * Outcomes left out take the states of the status they lead to (Resolved: all done; Sent back:
 * still to come when the case returns). Every 'return' outcome on a case with later steps has an
 * entry (caseView.test.ts checks it).
 */
export const AFTER_OUTCOME: Record<string, readonly [AfterStep, AfterStep]> = {
  // Rohan 4.1: the analyst sends the post summary correction to the customs broker at the decision,
  // so the claim is filed (step 4 done); the case is carried out until the refund arrives.
  'file-refund-claim': [DONE, LATER],
  'accept-declared-origin': both(notNeeded(`${S2P_STORY.po4471.entrySummary.declaredOrigin} origin was accepted`)),
  'reject-bank-change': both(notNeeded('the change was rejected')),
  'reject-supplier': both(notNeeded('the supplier was rejected')),
  'reject-purchase-order': [notNeeded('the purchase order was rejected'), DONE],
  'confirm-duplicate': [{ state: 'done', label: 'Not posted', detail: 'A duplicate' }, DONE],
  'not-a-duplicate': [{ state: 'done', label: 'Posted', detail: 'Into the next payment proposal' }, notNeeded('the invoice was posted')],
  // First cycle after go-live (14.1)
  // A confirmed batch is scheduled on their due dates; nothing is paid yet.
  'confirm-matched-batch': [{ state: 'done', detail: 'On their due dates' }, { state: 'later', detail: 'On their due dates, in the payment runs' }],
  'accept-price-difference': [{ state: 'done', label: 'Posted' }, { state: 'later', detail: 'In the next payment proposal' }],
  'pay-for-received': [{ state: 'done', label: 'Posted', detail: 'For the quantity received' }, { state: 'later', detail: 'In the next payment proposal' }],
  'approve-without-po': [{ state: 'done', label: 'Posted' }, { state: 'later', detail: 'In the next payment proposal' }],
  'reject-price-difference': both(notNeeded('the invoice was rejected')),
  'reject-short-receipt': both(notNeeded('the invoice was rejected')),
  'reject-without-po': both(notNeeded('the invoice was rejected')),
  award: [DONE, LATER],
  'reject-recommendation': both(notNeeded('the recommendation was rejected')),
  'reject-drafts': both(notNeeded('the drafts were rejected')),
  'approve-proposal': [DONE, LATER],
  'reject-proposal': both({ state: 'later', detail: 'After the rebuilt proposal is approved' }),
};

/** The step line: Raised, Evidence gathered, Your decision, then the case type's two steps. */
export function stepLine(input: {
  status: CaseStatusName;
  raisedDetail?: string;
  evidenceDetail?: string;
  decidingRoleId: RoleId | null | undefined;
  laterSteps?: CaseDetail['laterSteps'];
  /** R8: the first of two approvals is given; step 3 is done and step 4 (the second approval) is current. */
  firstApprovalRoleId?: RoleId;
  /**
   * QA: a case no person decides (4.4, 4.7) names step 3 by its panel ("No decision needed yet")
   * instead of "Your decision".
   */
  noDecisionLabel?: string;
  /**
   * QA: false for a person who can see the case but not decide it (a watcher). Step 3 then reads
   * "Decision" and names who decides, never "Your decision".
   */
  viewerDecides?: boolean;
  /** The outcome a person chose, while the case is in the state it led to (`decidedOutcome`). */
  decidedOutcomeId?: string;
  /** Who decided, "Elena Marsh (CFO)": a later step that said "As the AP lead decides" names them once decided. */
  decidedByLabel?: string;
}): StepView[] {
  const decider = input.firstApprovalRoleId ?? input.decidingRoleId;
  const steps: Omit<StepView, 'state'>[] = [
    { label: 'Raised', detail: input.raisedDetail },
    { label: 'Evidence gathered', detail: input.evidenceDetail },
    input.noDecisionLabel
      ? { label: input.noDecisionLabel }
      : {
          label: input.viewerDecides === false ? 'Decision' : 'Your decision',
          detail: decider ? (input.viewerDecides === false ? `${ROLES_BY_ID[decider].name} decides` : ROLES_BY_ID[decider].name) : undefined,
        },
    ...(input.laterSteps ?? []).map((s) =>
      input.decidedOutcomeId !== undefined && input.decidedByLabel && s.detail && /^As the .+ (decides|chooses)$/.test(s.detail)
        ? { ...s, detail: `As ${input.decidedByLabel} decided` }
        : s,
    ),
  ];
  const states =
    input.firstApprovalRoleId && input.status === 'Needs a person' && input.laterSteps
      ? (['done', 'done', 'done', 'current', 'later'] as StepState[])
      : stepStates(input.status, input.laterSteps ? 5 : 3);
  const decided = input.decidedOutcomeId !== undefined;
  // A decided case: the decision step is done whatever state the case is in now (In progress).
  if (decided && input.status !== 'Sent back') states[2] = 'done';
  const after = input.decidedOutcomeId ? AFTER_OUTCOME[input.decidedOutcomeId] : undefined;
  return steps.map((s, i) => {
    const override = after && i >= 3 ? after[i - 3] : undefined;
    return override ? { ...s, ...override } : { ...s, state: states[i] };
  });
}

// ---- Case types with their own outcomes (prompt R6) ----

/**
 * Selector: the case type's evidence is on the case. The case record wins over the seed in
 * caseDetails.ts. Prompt R7's "Tembusu evidence received" reads and sets this through
 * `isEvidenceReceived` and `withEvidenceReceived`.
 */
export function isEvidenceReceived(record: Pick<OperationalCase, 'id' | 'evidenceComplete'>): boolean {
  return record.evidenceComplete ?? getCaseDetail(record.id)?.evidence?.complete ?? false;
}

/** The Documents tab rows: once the evidence is on the case, it replaces the outstanding row. */
export function caseDocuments(record: Pick<OperationalCase, 'id' | 'evidenceComplete'>): CaseDocumentRow[] {
  const detail = getCaseDetail(record.id);
  const documents = detail?.documents ?? [];
  const evidence = detail?.evidence;
  if (!evidence || !isEvidenceReceived(record)) return documents;
  return [...documents.filter((d) => !d.outstanding), evidence.received];
}

/** What the case type's rules need to know about a case record. */
/** Case types whose outcomes read the case id or its related cases (D2). */
const NEEDS_CASE_REFS = new Set(['po-above-buyer-cap', 'sourcing-recommendation', 'draft-po-confirmation', 'payment-run-release']);

export function caseTypeState(record: OperationalCase): CaseState {
  const caseType = record.caseType ?? getCaseDetail(record.id)?.facts.caseType;
  return {
    caseType,
    status: record.status,
    evidenceComplete: isEvidenceReceived(record),
    documentCount: caseDocuments(record).filter((d) => !d.outstanding).length,
    ...(record.secondApproval ? { secondApproverRoleId: record.secondApproval.roleId } : {}),
    ...(record.firstApproval ? { firstApproval: record.firstApproval } : {}),
    ...(caseType && NEEDS_CASE_REFS.has(caseType) ? { caseId: record.id, relatedIds: record.relatedIds ?? [] } : FIRST_CYCLE_CASE_DEFS[record.id] ? { caseId: record.id } : {}),
    ...(record.firstReview ? { firstReviewOf: record.firstReview.employeeId } : {}),
    ...(record.peopleRequest?.reasonToApprove ? { approveNeedsReason: true } : {}),
  };
}

const KIND_TO_OUTCOME: Record<OutcomeKind, CaseOutcome> = {
  'carry-out': 'approve',
  'send-back': 'send-back',
  return: 'reject',
};

/** A call-back outcome's availability apart from the call-back fields, which the card checks. */
function availableOnceCalledBack(o: OutcomeDef, state: CaseState) {
  return o.availableWhen({ ...state, callBack: { spokeTo: 'filled', time: '00:00' } });
}

/** The case type's own choices, in its order; unavailable ones say what opens them. */
export function caseTypeChoices(def: CaseTypeDef, state: CaseState): DecisionChoice[] {
  return def.outcomes.flatMap((o) => {
    const available = o.needsCallBack && !state.callBack ? availableOnceCalledBack(o, state) : o.availableWhen(state);
    if (available.hidden) return [];
    const choice: DecisionChoice = {
      id: o.id,
      typeOutcomeId: o.id,
      outcome: KIND_TO_OUTCOME[o.kind],
      kind: o.kind,
      label: o.label,
      buttonLabel: o.buttonLabel,
      effect: o.sentence(state),
      reasonRequired: o.reasonRequired,
      // The call-back fields are filled in on the card, so the card opens this choice itself.
      ...(o.needsCallBack ? { callBackRequired: true as const } : {}),
      ...(available.ok ? {} : { unavailable: { tag: o.unavailableTag ?? 'Not available', why: available.why ?? '' } }),
    };
    return [choice];
  });
}

/** "S2P-6110": one above the highest numbered case id. */
export function nextFreeCaseId(cases: readonly Pick<OperationalCase, 'id'>[]): string {
  const numbers = cases.map((c) => Number(/^S2P-(\d+)$/.exec(c.id)?.[1] ?? NaN)).filter((v) => !Number.isNaN(v));
  return `S2P-${String(Math.max(0, ...numbers) + 1).padStart(4, '0')}`;
}

/** The case record a decision raises: open for a person, routed by the authority table. */
export function followOnRecord(
  spec: FollowOnCase,
  cases: readonly Pick<OperationalCase, 'id'>[],
  raisedAtIso: string,
  people: readonly NamedPerson[],
): OperationalCase {
  // K4: route() is the only source of the decider, the informed roles and the time limit.
  const routed = route({
    caseType: spec.caseType,
    stage: spec.stage,
    amount: spec.amount,
    entity: NORVIK_US,
    raisedAt: raisedAtIso,
    raisedBy: spec.raisedBy,
  });
  const decidingRoleId = routed.decidingRoleId;
  if (!decidingRoleId) throw new Error(`A follow-on ${spec.caseType} case must need a person`);
  const record: OperationalCase = {
    id: nextFreeCaseId(cases),
    flowId: 'source-to-pay',
    process: 'source-to-pay',
    department: spec.department,
    title: spec.title,
    scope: spec.stageLine,
    type: caseTypeLabel(spec.caseType),
    status: 'Needs a person',
    severity: 'Medium',
    assignedTo: ROLES_BY_ID[decidingRoleId].name,
    digitalEmployee: spec.raisedByLabel,
    summary: spec.summary,
    proposedAction: spec.proposedAction,
    updatedAt: clockTime(raisedAtIso),
    caseType: spec.caseType,
    stage: spec.stage,
    stageLine: spec.stageLine,
    ...(spec.amount === undefined ? {} : { amount: spec.amount }),
    entity: NORVIK_US,
    raisedAt: raisedAtIso,
    raisedBy: spec.raisedBy,
    raisedByLabel: spec.raisedByLabel,
    needsDecision: true,
    decidingRoleId,
    ...(routed.secondApprover ? { secondApproval: { roleId: routed.secondApprover } } : {}),
    informedRoleIds: routed.informedRoleIds,
    decidesText: ROLES_BY_ID[decidingRoleId].name,
    timeLimitAt: routed.timeLimitAt,
    businessDeadline: null,
    relatedIds: [],
    listed: true,
  };
  return withHolderNames(record, people);
}

/**
 * Adds the case a decision raises to `cases`: its first Activity line says where it came from
 * ("Raised from S2P-6105 by Priya Raman (Trade compliance lead)."), and the two cases list each
 * other under Related.
 */
export function raiseFollowOn(
  cases: readonly OperationalCase[],
  parentId: string,
  spec: FollowOnCase,
  nowIso: string,
  people: readonly NamedPerson[],
  by: DecisionActor,
): { cases: OperationalCase[]; followOn: OperationalCase; line: string } {
  const base = followOnRecord(spec, cases, nowIso, people);
  const who = `${personNameIn(people, by.personId)} (${ROLES_BY_ID[by.roleId].name})`;
  const line = `Raised from ${parentId} by ${who}.`;
  const followOn: OperationalCase = {
    ...base,
    raisedFromId: parentId,
    relatedIds: [parentId],
    addedActivity: [{ at: clockTime(nowIso), text: line }],
  };
  const linked = cases.map((c) =>
    c.id === parentId ? { ...c, relatedIds: [...(c.relatedIds ?? []), followOn.id] } : c,
  );
  return { cases: [...linked, followOn], followOn, line };
}

export type CaseDecisionApplied =
  | { ok: true; cases: OperationalCase[]; result: Extract<DecideResult, { ok: true }>; followOnId?: string }
  | { ok: false; why: string };

/**
 * Applies a case type decision to the cases: new status, Activity lines, and any follow-on
 * case. Pure; App calls it when the 10-second undo has passed.
 */
export function applyCaseTypeDecision(
  cases: readonly OperationalCase[],
  caseId: string,
  outcomeId: string,
  actor: DecisionActor,
  reason: string,
  nowIso: string,
  people: readonly NamedPerson[],
): CaseDecisionApplied {
  const target = cases.find((c) => c.id === caseId);
  if (!target) return { ok: false, why: 'This case no longer exists.' };
  const result = decide(caseTypeState(target), outcomeId, actor, reason, clockTime(nowIso));
  if (!result.ok) return result;
  const next = cases.map((c) =>
    c.id === caseId
      ? {
          ...c,
          status: result.status,
          updatedAt: clockTime(nowIso),
          addedActivity: [...result.activity, ...(c.addedActivity ?? [])],
        }
      : c,
  );
  if (!result.followOn) return { ok: true, cases: next, result };
  const raised = raiseFollowOn(next, caseId, result.followOn, nowIso, people, actor);
  return { ok: true, cases: raised.cases, result, followOnId: raised.followOn.id };
}

/**
 * The R7 setter: the case's evidence arrives at `atIso`. The case returns to Needs a person
 * with a new time limit and one Activity line. Returns the cases unchanged when the case has
 * nothing to receive, so pressing twice writes one line.
 */
export function withEvidenceReceived(
  cases: readonly OperationalCase[],
  caseId: string,
  atIso: string,
): OperationalCase[] {
  return cases.map((c) => {
    if (c.id !== caseId) return c;
    const received = receiveEvidence(caseTypeState(c), atIso);
    if (!received) return c;
    const { returnsAt: _returnsAt, ...rest } = c;
    return {
      ...rest,
      status: received.status,
      evidenceComplete: true,
      timeLimitAt: received.timeLimitAt,
      updatedAt: clockTime(atIso),
      addedActivity: [...received.activity, ...(c.addedActivity ?? [])],
    };
  });
}

/**
 * Logs rows for a case type's Activity lines, newest first: every line names its actor and
 * the role it acted in, as on the case page.
 */
export function activityLogEntries(
  target: Pick<OperationalCase, 'id' | 'process' | 'department'>,
  lines: readonly CaseActivityLine[],
  timestamp: string,
  people: readonly NamedPerson[],
  /** Outcome shown on a person's line: 'Approved', 'Sent back', 'Returned'. */
  personOutcome: LogEntry['outcome'] = 'Completed',
): LogEntry[] {
  const stamp = Date.now();
  return lines.map((line, i) => {
    const event = `${target.id} · ${line.text.charAt(0).toUpperCase()}${line.text.slice(1)}`;
    const checksum = `chk-${Math.abs(event.split('').reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) | 0, 13))
      .toString(16)
      .slice(0, 4)
      .padStart(4, '0')}`;
    const base = {
      id: `log-case-${target.id}-${stamp}-${i}`,
      tab: 'Activity' as const,
      timestamp,
      flow: 'Source to Pay',
      process: target.process,
      department: target.department,
      event,
      checksum,
    };
    const actor = line.actor;
    if (!actor) return { ...base, actor: 'Source to Pay', actorType: 'System', outcome: 'Completed' };
    if (actor.kind === 'digital') {
      return {
        ...base,
        actor: getDigitalEmployeeProfile(actor.employeeId)?.name ?? actor.employeeId,
        actorType: 'Digital',
        actorRole: `running under ${ROLES_BY_ID[actor.runningUnderRoleId].name}`,
        outcome: 'Completed',
      };
    }
    return {
      ...base,
      actor: personNameIn(people, actor.personId),
      actorType: 'Person',
      actorPersonId: actor.personId,
      actorRole: ROLES_BY_ID[actor.roleId].name,
      outcome: personOutcome,
    };
  });
}

// ---- The five case states on screen (iris-ui-ux.md, answers of 9 December 2026) ----

/**
 * The outcome a person chose on this case, while the case is still in the state it led to.
 * Undefined for a case no person has decided (or one that has since come back to decide).
 */
export function decidedOutcome(c: Pick<OperationalCase, 'caseType' | 'status' | 'decidedOutcomeId' | 'firstReview'> & { id?: string }): OutcomeDef | undefined {
  if (!c.decidedOutcomeId) return undefined;
  const outcome = caseTypeDef(c.caseType, { firstReview: Boolean(c.firstReview), caseId: c.id })?.outcomes.find((o) => o.id === c.decidedOutcomeId);
  return outcome && outcome.resultState === c.status ? outcome : undefined;
}

/** The five states a reader sees. The lifecycle's own names ("Sent back", "Returned") stay in code. */
export type ScreenState = 'Needs a person' | 'Waiting on others' | 'In progress' | 'Being carried out' | 'Resolved';

/** Filter order on Cases: the five states, then All. */
export const SCREEN_STATES: readonly ScreenState[] = ['Needs a person', 'Waiting on others', 'In progress', 'Being carried out', 'Resolved'];

/** Helper lines under the Cases filters. */
export const SCREEN_STATE_HELP: Partial<Record<ScreenState, string>> = {
  'Waiting on others': 'A person asked for something before deciding. The case comes back to them when it arrives, or on the date shown.',
  'Being carried out': 'A person has decided. The work that follows is under way.',
};

/** amber: a person is needed; amber-soft: waiting on others, never red; primary-soft: being carried out. */
export type ScreenTone = 'amber' | 'neutral' | 'amber-soft' | 'primary-soft' | 'ok';

export const SCREEN_STATE_TONE: Record<ScreenState, ScreenTone> = {
  'Needs a person': 'amber',
  'In progress': 'neutral',
  'Waiting on others': 'amber-soft',
  'Being carried out': 'primary-soft',
  Resolved: 'ok',
};

/** The chip class and dot class of each tone (shared classes in src/index.css). */
export const SCREEN_TONE_CHIP: Record<ScreenTone, string> = {
  amber: 'wc-chip wc-chip-amber',
  neutral: 'wc-chip wc-chip-neutral',
  'amber-soft': 'wc-chip wc-chip-amber-soft',
  'primary-soft': 'wc-chip wc-chip-primary',
  ok: 'wc-chip wc-chip-ok',
};
export const SCREEN_TONE_DOT: Record<ScreenTone, string> = {
  amber: 'wc-dot wc-dot-amber',
  neutral: 'wc-dot',
  'amber-soft': 'wc-dot wc-dot-amber',
  'primary-soft': 'wc-dot wc-dot-primary',
  ok: 'wc-dot wc-dot-ok',
};

export interface CaseScreenState {
  state: ScreenState;
  /** "Unclaimed", "Decided: supplier rejected · closed", "Waiting on Kestrel Components for a bank call-back · back by Tue 24 Nov". */
  text: string;
  tone: ScreenTone;
}

/** True when a later step remains that the chosen outcome did not cancel. */
export function laterStepRemains(outcomeId: string, status: CaseStatusName): boolean {
  const after = AFTER_OUTCOME[outcomeId];
  if (after) return after.some((s) => s.state === 'later' || s.state === 'current');
  return status === 'In progress' || status === 'Waiting for refund';
}

/** The checks rows as they read now: once an outcome is chosen, a row's `after` entry replaces or removes it. */
export function checkRowsAfter(rows: readonly CaseCheckRow[], outcomeId: string | undefined): CaseCheckRow[] {
  return rows.flatMap((row) => {
    if (!outcomeId || !row.after || !(outcomeId in row.after)) return [row];
    const next = row.after[outcomeId];
    return next ? [{ ...row, ...next }] : [];
  });
}

/** "Tue 24 Nov" for an ISO local time. */
function shortDay(iso: string): string {
  return new Date(`${iso.slice(0, 16)}:00Z`)
    .toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
    .replace(',', '');
}

type ScreenStateCase = Pick<OperationalCase, 'status' | 'caseType' | 'decidedOutcomeId' | 'firstReview' | 'claimedBy' | 'returnsAt'> &
  Partial<Pick<OperationalCase, 'enablement' | 'needsDecision'>> & { id?: string };

/** The words an information item shows in place of a state: it is not a case to decide. */
export const FOR_INFORMATION_TEXT = 'For your information';
/** Who decides an information item: nobody. */
export const FOR_INFORMATION_DECIDES = 'Nobody: for your information only';

/**
 * QA item 4: an information item (the notice that a digital employee was disabled, Kiran 14.3
 * point 7) is not a case to decide. On screen it has nothing more to do, so it reads "For your
 * information" under Resolved (Iris's five states), never "In progress".
 */
export function isInformationItem(c: Partial<Pick<OperationalCase, 'enablement' | 'needsDecision'>>): boolean {
  return c.enablement?.kind === 'disabled-notice' && c.needsDecision === false;
}

/**
 * THE mapping from the lifecycle's states to the five on screen, used by the case header, the
 * Decision panel, the Cases row and filter, Inbox, Home, Brief and Ask. `viewerId` turns the
 * viewer's own claim into "Claimed by you"; `people` names other claimers.
 */
export function caseScreenState(
  c: ScreenStateCase,
  opts: { viewerId?: string; people?: readonly NamedPerson[] } = {},
): CaseScreenState {
  const make = (state: ScreenState, text: string): CaseScreenState => ({ state, text, tone: SCREEN_STATE_TONE[state] });
  if (isInformationItem(c)) return { state: 'Resolved', text: FOR_INFORMATION_TEXT, tone: 'neutral' };
  if (c.status === 'Needs a person') {
    const claimer = c.claimedBy?.personId;
    if (!claimer) return make('Needs a person', 'Unclaimed');
    if (claimer === opts.viewerId) return make('Needs a person', 'Claimed by you');
    return make('Needs a person', `Claimed by ${opts.people?.find((p) => p.id === claimer)?.name ?? claimer}`);
  }
  const outcome = decidedOutcome(c);
  if (c.status === 'Sent back') {
    const waiting = outcome ? OUTCOME_ON_SCREEN[outcome.id]?.waitingOn : undefined;
    const head = waiting ? `Waiting on ${waiting.who} for ${waiting.what}` : 'Waiting on others';
    return make('Waiting on others', c.returnsAt ? `${head} · back by ${shortDay(c.returnsAt)}` : head);
  }
  // A decision the record does not name (a set-up request decided elsewhere): its type's own words.
  const typeOutcome =
    outcome ??
    (c.status === 'Returned'
      ? caseTypeDef(c.caseType, { firstReview: Boolean(c.firstReview), caseId: c.id })?.outcomes.find((o) => o.kind === 'return')
      : undefined);
  if (typeOutcome) {
    const words = OUTCOME_ON_SCREEN[typeOutcome.id];
    const what = words?.what ?? 'not approved';
    if (laterStepRemains(typeOutcome.id, c.status) && (words?.next || words?.by)) {
      return make('Being carried out', `Decided: ${what} · ${words.next ?? `${words.by} is carrying it out`}`);
    }
    return make('Resolved', `Decided: ${what} · closed`);
  }
  if (c.status === 'Waiting for refund') return make('Being carried out', 'Waiting for refund');
  if (c.status === 'In progress') return make('In progress', 'In progress');
  if (c.status === 'Returned') return make('Resolved', 'Decided: not approved · closed');
  return make('Resolved', 'Resolved');
}

/** The Cases filter counts over the five states, and All. Unlisted history cases are left out. */
export function screenStateCounts(cases: readonly (ScreenStateCase & Pick<OperationalCase, 'listed'>)[]): Record<ScreenState | 'All', number> {
  const listed = cases.filter((c) => c.listed !== false);
  const counts = { 'Needs a person': 0, 'Waiting on others': 0, 'In progress': 0, 'Being carried out': 0, Resolved: 0, All: listed.length };
  for (const c of listed) counts[caseScreenState(c).state] += 1;
  return counts;
}

/**
 * PR 17: a header chip must be true now. Once a person has chosen an outcome, the chips are the
 * case type's entry for that outcome (`businessDatesAfter`); with no entry, every chip is removed,
 * so a chip naming a deadline for the decision goes once it is decided.
 */
export function businessDatesShown(
  detail: Pick<CaseDetail, 'businessDates' | 'businessDatesAfter'> | undefined,
  record: Pick<OperationalCase, 'caseType' | 'status' | 'decidedOutcomeId' | 'firstReview'>,
): { text: string; tone: 'neutral' | 'amber' | 'ok' | 'bad' }[] {
  const outcome = decidedOutcome(record);
  const chips = outcome ? (detail?.businessDatesAfter?.[outcome.id] ?? []) : (detail?.businessDates ?? []);
  return chips.map((c) => (typeof c === 'string' ? { text: c, tone: 'neutral' as const } : c));
}
