import { NoCaseRaisedError, findDecidingRow, ownerDecidingRoleId } from '../data/access/authority';
import { ROLES_BY_ID } from '../data/access/roles';
import { ROUTING_ROWS } from '../data/access/routing';
import { getCaseDetail } from '../data/caseDetails';
import type { AccessResource, CaseOutcome, CaseStatusName, RoleId } from '../types/access';
import type { CaseDetail, CaseFacts } from '../types/caseDetail';
import type { CaseDecisionOutcome, FlowId, OperationalCase } from '../types/console';

// Pure logic behind the case page (iris-ui-ux.md section 4, prompt UI-03).

const FACT_KEYS = [
  'caseType', 'stage', 'amount', 'category', 'entity', 'raisedAt', 'raisedBy', 'needsDecision',
  'decidingRoleId', 'concernsRoleId', 'informedRoleIds', 'claimedBy', 'timeLimitAt',
  'firstApproval', 'secondApproval',
] as const satisfies readonly (keyof CaseFacts)[];

/**
 * The access and routing facts of a case: the case page seed (`detail.facts`), overridden by
 * any of the same fields set on the case record itself, so records that carry them just work.
 */
export function caseFacts(record: CaseFacts & { id: string }, detail?: Pick<CaseDetail, 'facts'>): CaseFacts {
  const facts: CaseFacts = { ...detail?.facts };
  for (const key of FACT_KEYS) {
    if (record[key] !== undefined) Object.assign(facts, { [key]: record[key] });
  }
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
  const d = new Date(isoLocal);
  d.setHours(d.getHours() + hours);
  const p = (v: number) => String(v).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Who decides, who is informed and the time limit, from the authority and routing tables. */
export function routeCase(facts: CaseFacts): RoutedCase {
  const row = facts.caseType ? ROUTING_ROWS.find((r) => r.caseType === facts.caseType) : undefined;
  const informedRoleIds = facts.informedRoleIds ?? row?.informedRoleIds ?? [];
  if (facts.needsDecision === false) {
    return { decidingRoleId: null, informedRoleIds, timeLimitAt: null };
  }
  let decidingRoleId: RoleId | null | undefined = facts.decidingRoleId;
  let secondApproverRoleId: RoleId | undefined = facts.secondApproval?.roleId;
  if (decidingRoleId === undefined && facts.caseType) {
    try {
      const authority = findDecidingRow(facts.caseType, facts.amount ?? 0);
      secondApproverRoleId ??=
        authority.secondApproverWhen === 'always' ? authority.secondApproverRoleId : undefined;
      if (authority.decidingRoleId === 'digital-employee') decidingRoleId = null;
      else if (authority.decidingRoleId === 'owner-of-role-concerned') {
        decidingRoleId = facts.concernsRoleId ? ownerDecidingRoleId(facts.concernsRoleId, false) : undefined;
      } else decidingRoleId = authority.decidingRoleId;
    } catch (e) {
      if (!(e instanceof NoCaseRaisedError)) throw e;
    }
  }
  const timeLimitAt =
    decidingRoleId === null
      ? null
      : (facts.timeLimitAt ?? (facts.raisedAt && row ? addHours(facts.raisedAt, row.timeLimitHours) : null));
  return { decidingRoleId, informedRoleIds, secondApproverRoleId, timeLimitAt };
}

/** The third argument of can() for a case. */
export function caseAccessResource(caseId: string, facts: CaseFacts, routed: RoutedCase): AccessResource {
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
  const detail = getCaseDetail(record.id);
  const facts = caseFacts(record, detail);
  const routed = routeCase(facts);
  return { detail, facts, routed, resource: caseAccessResource(record.id, facts, routed) };
}

/** Whole hours from `now` to the time limit, rounded: "21h left". Both ISO local times. */
export function hoursLeft(timeLimitAt: string, now: string): number {
  return Math.round((new Date(timeLimitAt).getTime() - new Date(now).getTime()) / 3_600_000);
}

/** "21h left, then Controller". Null when there is no role above. */
export function timeLeftText(hours: number, roleAboveId: RoleId | null): string {
  const left = hours > 0 ? `${hours}h left` : 'Time limit passed';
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

// ---- Decision choices (generic until case types bring their own, UI-04) ----

export interface DecisionChoice {
  outcome: CaseOutcome;
  label: string;
  /** What will happen, shown before the person presses. */
  effect: string;
  reasonRequired: boolean;
}

const OUTCOME_ORDER: readonly CaseOutcome[] = ['approve', 'send-back', 'reject'];

/**
 * The generic choices, in the order Approve, Send back, Reject, limited to the case type's
 * outcomes. `proposer` is who raised the case as it reads in a sentence: "the Exceptions
 * analyst" for a digital employee, "Nadia Reyes" for a person.
 */
export function genericChoices(
  outcomes: readonly CaseOutcome[],
  proposer: string,
  proposedAction: string,
): DecisionChoice[] {
  const Proposer = proposer.charAt(0).toUpperCase() + proposer.slice(1);
  const all: Record<CaseOutcome, DecisionChoice> = {
    approve: {
      outcome: 'approve',
      label: 'Approve',
      effect: `${Proposer} carries out the proposal. ${proposedAction}`.trim(),
      reasonRequired: false,
    },
    'send-back': {
      outcome: 'send-back',
      label: 'Send back',
      effect: `The case goes back to ${proposer} with your reason. It returns to you when it is ready.`,
      reasonRequired: true,
    },
    reject: {
      outcome: 'reject',
      label: 'Reject',
      effect: `The proposal is not carried out. The case is returned to ${proposer} with your reason.`,
      reasonRequired: true,
    },
  };
  return OUTCOME_ORDER.filter((o) => outcomes.includes(o)).map((o) => all[o]);
}

/** The outcomes the routing table allows for a case type; all three when the type is unknown. */
export function outcomesFor(caseType: CaseFacts['caseType']): readonly CaseOutcome[] {
  return ROUTING_ROWS.find((r) => r.caseType === caseType)?.outcomes ?? OUTCOME_ORDER;
}

export const NO_CHOICE_LABEL = 'Choose an outcome to continue';

/** The decision button's text: the action once a choice is made. */
export function decisionButtonLabel(choice: DecisionChoice | null): string {
  return choice ? choice.label : NO_CHOICE_LABEL;
}

/** The reason line under the choices: when the reason is required. */
export function reasonHint(choices: readonly DecisionChoice[]): string {
  const needing = choices.filter((c) => c.reasonRequired).map((c) => c.label.toLowerCase());
  if (needing.length === 0) return 'optional';
  return `required to ${needing.join(' or ')}`;
}

/** True when the decision may be submitted. */
export function canSubmitDecision(choice: DecisionChoice | null, reason: string): boolean {
  if (!choice) return false;
  return !choice.reasonRequired || reason.trim().length > 0;
}

/** The outcome passed to the App handler for a choice. */
export function handlerOutcome(outcome: CaseOutcome): CaseDecisionOutcome {
  return outcome === 'approve' ? 'approved' : outcome === 'reject' ? 'rejected' : 'sent-back';
}

/** The case status after a decision (UI-03): Reject sets Returned, Send back sets Sent back. */
export function statusAfterDecision(decision: CaseDecisionOutcome): 'Resolved' | 'Sent back' | 'Returned' {
  if (decision === 'rejected') return 'Returned';
  if (decision === 'sent-back') return 'Sent back';
  return 'Resolved';
}

// ---- Step line ----

export type StepState = 'done' | 'current' | 'later';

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

/** The step line: Raised, Evidence gathered, Your decision, then the case type's two steps. */
export function stepLine(input: {
  status: CaseStatusName;
  raisedDetail?: string;
  evidenceDetail?: string;
  decidingRoleId: RoleId | null | undefined;
  laterSteps?: CaseDetail['laterSteps'];
}): StepView[] {
  const steps: Omit<StepView, 'state'>[] = [
    { label: 'Raised', detail: input.raisedDetail },
    { label: 'Evidence gathered', detail: input.evidenceDetail },
    {
      label: 'Your decision',
      detail: input.decidingRoleId ? ROLES_BY_ID[input.decidingRoleId].name : undefined,
    },
    ...(input.laterSteps ?? []),
  ];
  const states = stepStates(input.status, input.laterSteps ? 5 : 3);
  return steps.map((s, i) => ({ ...s, state: states[i] }));
}
