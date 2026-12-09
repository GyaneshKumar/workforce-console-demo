// Access spec section 14 (Kiran, 9 December): enabling and disabling a digital employee for the
// organisation, in the open workspace. Enabling is a gate in front of the assignment layer and
// grants nothing. Disabling one that is assigned or live is immediate (section 14.3): it stops,
// waiting proposals about it are withdrawn, its work goes to the role it ran under as requests,
// that role's holders and owner are informed, and one log line gives the counts. Enabling again
// resumes nothing: each former assignment waits as an `agent-assignment` case for the owner of
// the role and returns in "proposes only". Pure: no React, no clock.

import { can, type AccessDecision } from '../access/can';
import { addHoursIso } from '../access/route';
import { STOP_CONFIRMATION_WORD, type Stops } from '../access/stops';
import { joinAnd } from '../access/wording';
import { ROLES_BY_ID } from '../data/access/roles';
import { DEFAULT_TIME_LIMIT_HOURS } from '../data/access/routing';
import { getDigitalEmployeeProfile, getDigitalEmployeeProfileByTitle } from '../data/employeeRoster';
import type { S2PWorkflowVersion } from '../data/s2pStageWorkflows';
import {
  carryOutByHandText,
  DESIGNED_CANNOT_ENABLE,
  DISABLED_CAUSE,
  disabledStepLine,
  isEnabledIn,
  notEnabledRefusal,
  ORGANISATION_SHORT_NAME,
  PAUSED_WAS_DISABLED,
  WITHDRAWN_DISABLED,
  type EmployeeEnablement,
  type PausedAssignment,
} from '../data/setup/enablement';
import {
  catalogueEntry,
  enableEmployee,
  setupAccessPerson,
  setupPersonWithRole,
  type SetupState,
} from '../data/setupData';
import { setupApprovalCase } from '../domain/setupApproval';
import { ALL_S2P_STAGES, type RoleId, type S2PStage } from '../types/access';
import type { LogDraft, OperationalCase } from '../types/console';
import { nextFreeCaseId } from '../utils/caseView';
import { dayShort } from '../utils/dayLabel';
import { sampleSetupReplay } from './replay';
import type { WorkspaceId } from './workspace';

export {
  carryOutByHandText,
  disabledStepLine,
  ORGANISATION_SHORT_NAME,
  PAUSED_WAS_DISABLED,
  WITHDRAWN_DISABLED,
};

/** The organisation's name on the switch: "Enabled for Norvik". Both workspaces set up Norvik. */
export function organisationName(_workspaceId: WorkspaceId): string {
  return ORGANISATION_SHORT_NAME;
}

/** What the enable and disable functions read and change in the open workspace. */
export interface EnablementState {
  setup: SetupState;
  cases: readonly OperationalCase[];
  stops: Stops;
  /** The process flow's versions: the last is the published one. */
  versions: readonly S2PWorkflowVersion[];
}

/** The person acting, as the log names them. */
export interface EnablementActor {
  id: string;
  name: string;
}

const roleName = (roleId: RoleId) => ROLES_BY_ID[roleId].name;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The record of one digital employee, or undefined when nobody ever enabled it here. */
export function enablementOf(setup: Pick<SetupState, 'enabledEmployees'>, employeeId: string): EmployeeEnablement | undefined {
  return setup.enabledEmployees[employeeId];
}

/** The catalogue name: "Exceptions analyst". */
export function employeeName(employeeId: string): string {
  return catalogueEntry(employeeId)?.name ?? getDigitalEmployeeProfile(employeeId)?.name ?? employeeId;
}

/**
 * The set-up state that holds the assignments: the new organisation's own; for the sample, its
 * set-up replayed with the default choices (as Organisation reads it).
 */
function assignmentState(setup: SetupState): SetupState {
  return setup.running ? setup : sampleSetupReplay().state;
}

/** The approved assignments of a digital employee in this workspace, with the steps it acted on within limits. */
export function approvedAssignmentsOf(setup: SetupState, employeeId: string): PausedAssignment[] {
  return assignmentState(setup)
    .digital.assignments.filter((a) => a.employeeId === employeeId && a.status === 'approved')
    .map((a) => ({
      assignmentId: a.id,
      roleId: a.roleId,
      ...(a.moveUp?.status === 'approved' && a.actsWithinLimitsFor ? { actsWithinLimitsFor: [...a.actsWithinLimitsFor] } : {}),
    }));
}

/** Section 14.2: assigned to a role or live (its former assignments count while they are paused). */
export function isAssignedOrLive(setup: SetupState, employeeId: string): boolean {
  return approvedAssignmentsOf(setup, employeeId).length > 0 || (enablementOf(setup, employeeId)?.paused?.length ?? 0) > 0;
}

/** The paused former assignments that wait for their owner's approval to resume. */
export function pausedAssignments(setup: Pick<SetupState, 'enabledEmployees'>, employeeId: string): PausedAssignment[] {
  return (enablementOf(setup, employeeId)?.paused ?? []).filter((p) => !p.resumedById);
}

/**
 * Section 14.1 and 14.3: may it run now? Never while not enabled; after it is enabled again, not
 * until the owner of each role it ran under approved resuming it.
 */
export function employeeRunRefusal(setup: Pick<SetupState, 'enabledEmployees'>, employeeId: string): string | null {
  if (!isEnabledIn(setup, employeeId)) return notEnabledRefusal(employeeName(employeeId), 'run');
  if (pausedAssignments(setup, employeeId).length > 0) {
    return `${PAUSED_WAS_DISABLED}. The ${employeeName(employeeId)} runs again only when the owner of its role approves resuming it.`;
  }
  return null;
}

/** The names of catalogue digital employees that may not run now (Home's stage chips read this). */
export function notRunningEmployeeNames(setup: Pick<SetupState, 'enabledEmployees'>, employeeIds: readonly string[]): string[] {
  return employeeIds.filter((id) => employeeRunRefusal(setup, id) !== null).map(employeeName);
}

/** One step of the published flow done by the digital employee. */
export interface PublishedStepUse {
  stageIndex: number;
  stageName: string;
  code: string;
  title: string;
}

/** Section 14.3 point 6: the steps of the published flow it does (the last version is the one in use). */
export function publishedStepsUsing(versions: readonly S2PWorkflowVersion[], employeeId: string): PublishedStepUse[] {
  const published = versions[versions.length - 1];
  if (!published) return [];
  const name = employeeName(employeeId);
  return published.workflows.flatMap((w) =>
    w.nodes
      .filter((n) => n.performedBy === 'Digital employee' && n.digitalEmployee === name)
      .map((n) => ({ stageIndex: w.stageIndex, stageName: w.name, code: n.code, title: n.title })),
  );
}

/** Flows (stage workflows) among the steps. */
const flowCount = (steps: readonly PublishedStepUse[]) => new Set(steps.map((s) => s.stageIndex)).size;

/**
 * Section 14.3 point 6, for the flow view: the label of a step whose digital employee is disabled,
 * "Digital employee disabled. Done by AP lead by hand.", or null when it runs.
 */
export function disabledStepLabel(setup: SetupState, node: { performedBy?: string; digitalEmployee?: string }): string | null {
  if (node.performedBy !== 'Digital employee' || !node.digitalEmployee) return null;
  const profile = getDigitalEmployeeProfile(catalogueIdByName(node.digitalEmployee) ?? '');
  // A designed one on the flow is a planned step ("Designed, not live"), not a disabled one.
  if (!profile || catalogueEntry(profile.id)?.status !== 'live' || isEnabledIn(setup, profile.id)) return null;
  const roles = approvedAssignmentsOf(setup, profile.id).map((a) => a.roleId);
  return disabledStepLine(roleName(roles[0] ?? profile.runsUnderRoleId));
}

function catalogueIdByName(name: string): string | undefined {
  return getDigitalEmployeeProfileByTitle(name)?.id;
}

/** "Admin" from "Morgan Ellis (Admin)": the role the log shows beside the name. */
const roleWords = (who: string): string => /\(([^()]*)\)$/.exec(who)?.[1] ?? '';

const isOpen = (c: OperationalCase) => c.status !== 'Resolved' && c.closedOutcome === undefined && c.listed !== false && c.rehearsal !== true;
const raisedByIt = (c: OperationalCase, employeeId: string) => c.raisedBy?.kind === 'digital' && c.raisedBy.id === employeeId;

/** Section 14.3 point 2: open `agent-assignment` and `agent-move-up` cases about it, waiting for a person. */
function openProposalCases(cases: readonly OperationalCase[], employeeId: string): OperationalCase[] {
  return cases.filter(
    (c) =>
      isOpen(c) &&
      c.needsDecision !== false &&
      (c.caseType === 'agent-assignment' || c.caseType === 'agent-move-up') &&
      (c.enablement?.employeeId === employeeId || c.firstReview?.employeeId === employeeId),
  );
}

/** Section 14.3 point 2, in a set-up: proposals and move-ups waiting for the role owner. */
function waitingSetupProposals(setup: SetupState, employeeId: string): { assignmentIds: string[]; moveUpIds: string[] } {
  if (!setup.running) return { assignmentIds: [], moveUpIds: [] };
  const mine = setup.digital.assignments.filter((a) => a.employeeId === employeeId);
  return {
    assignmentIds: mine.filter((a) => a.status === 'waiting' || a.status === 'sent-back').map((a) => a.id),
    moveUpIds: mine.flatMap((a) => (a.moveUp?.status === 'waiting' ? [a.moveUp.id] : [])),
  };
}

/** What a disable will do, counted before the person confirms (section 14.3, last line). */
export interface DisablePreview {
  employeeId: string;
  name: string;
  assigned: boolean;
  /** The roles it ran under (the catalogue's role when it was never assigned). */
  roleIds: RoleId[];
  /** Point 4: cases In progress or Sent back to it, handed to the role it ran under as requests. */
  handedOver: OperationalCase[];
  /** Point 3: cases it raised that wait for a person: they stay where they are. */
  waitingForPeople: OperationalCase[];
  /** Point 5: open requests it raised: they stay open. */
  requestsRaised: number;
  /** Point 2: proposals waiting for approval, closed "Withdrawn, disabled". */
  proposalsWithdrawn: number;
  /** Point 6: its steps in published flows, now done by hand. */
  steps: PublishedStepUse[];
  flows: number;
}

export function disablePreview(state: EnablementState, employeeId: string): DisablePreview {
  const assigned = isAssignedOrLive(state.setup, employeeId);
  const fromAssignments = [...new Set([...approvedAssignmentsOf(state.setup, employeeId).map((a) => a.roleId), ...pausedAssignments(state.setup, employeeId).map((p) => p.roleId)])];
  const catalogueRole = catalogueEntry(employeeId)?.runsUnderRoleId ?? getDigitalEmployeeProfile(employeeId)?.runsUnderRoleId;
  const roleIds = fromAssignments.length ? fromAssignments : catalogueRole ? [catalogueRole] : [];
  const open = state.cases.filter((c) => isOpen(c) && raisedByIt(c, employeeId));
  const setupWaiting = waitingSetupProposals(state.setup, employeeId);
  const steps = publishedStepsUsing(state.versions, employeeId);
  return {
    employeeId,
    name: employeeName(employeeId),
    assigned,
    roleIds,
    handedOver: open.filter((c) => c.status === 'In progress' || c.status === 'Sent back'),
    waitingForPeople: open.filter((c) => c.status === 'Needs a person'),
    requestsRaised: open.reduce((n, c) => n + (c.requests ?? []).filter((r) => !r.done && r.raisedBy.kind === 'digital' && r.raisedBy.id === employeeId).length, 0),
    proposalsWithdrawn: openProposalCases(state.cases, employeeId).length + setupWaiting.assignmentIds.length + setupWaiting.moveUpIds.length,
    steps,
    flows: flowCount(steps),
  };
}

/** The confirmation's lines, each a count (section 14.3: shown before the person confirms). */
export function disablePreviewLines(p: DisablePreview): string[] {
  const role = joinAnd(p.roleIds.map(roleName)) || 'the role it runs under';
  return [
    `It stops at once: it raises nothing and carries out nothing.`,
    `${plural(p.handedOver.length, 'open case goes', 'open cases go')} to ${role} as ${p.handedOver.length === 1 ? 'a request' : 'requests'} to carry out by hand.`,
    `${plural(p.waitingForPeople.length, 'case it raised waits', 'cases it raised wait')} for a person and ${p.waitingForPeople.length === 1 ? 'stays' : 'stay'} where ${p.waitingForPeople.length === 1 ? 'it is' : 'they are'}. People can still decide.`,
    `${plural(p.requestsRaised, 'request it raised stays', 'requests it raised stay')} open. The result goes to ${role}.`,
    `${plural(p.steps.length, 'step', 'steps')} in ${plural(p.flows, 'flow', 'flows')} now ${p.steps.length === 1 ? 'reads' : 'read'} "${disabledStepLine(p.roleIds[0] ? roleName(p.roleIds[0]) : role)}"${p.steps.length ? `: ${p.steps.map((s) => s.code).join(', ')}` : ''}.`,
    `${plural(p.proposalsWithdrawn, 'proposal waiting for approval is', 'proposals waiting for approval are')} closed "${WITHDRAWN_DISABLED}".`,
    `The holders of ${role} and its owner get an information item.`,
  ];
}

/** Section 14.2 through can(): who may enable. */
export function enableAccess(setup: SetupState, personId: string): AccessDecision {
  return can(setupAccessPerson(setup, personId), 'agent.enable');
}

/** Section 14.2 through can(): who may disable this one (Admin alone when it is not assigned anywhere). */
export function disableAccess(setup: SetupState, personId: string, employeeId: string): AccessDecision {
  return can(setupAccessPerson(setup, personId), 'agent.disable', { employeeAssigned: isAssignedOrLive(setup, employeeId) });
}

/** "Only an Admin can change this." / the read-only line for a person without the right. */
export function whoCanChangeLine(setup: SetupState, employeeId: string): string {
  return isAssignedOrLive(setup, employeeId)
    ? 'Only an Admin can enable it. An Admin, the CFO or the Controller can disable it.'
    : 'Only an Admin can enable or disable it.';
}

/** The result of an enable or a disable in the open workspace. */
export type EnablementResult =
  | { ok: true; setup: SetupState; cases: OperationalCase[]; stops: Stops; logs: LogDraft[]; toast: string }
  | { ok: false; why: string };

/** Input of a disable: the reason, the typed confirmation (assigned or live only) and the demo clock. */
export interface DisableInput {
  reason: string;
  confirmation: string;
  /** ISO local time "YYYY-MM-DDTHH:MM". */
  at: string;
}

/** The word typed to confirm a disable of an assigned or live one: the stop control's (section 14.2). */
export const DISABLE_CONFIRMATION_WORD = STOP_CONFIRMATION_WORD;

/** Why the disable cannot go ahead yet, or null. */
export function disableProblem(state: EnablementState, personId: string, employeeId: string, input: Pick<DisableInput, 'reason' | 'confirmation'>): string | null {
  const profile = getDigitalEmployeeProfile(employeeId);
  if (!profile || !catalogueEntry(employeeId)) return 'Not in the catalogue.';
  if (!isEnabledIn(state.setup, employeeId)) return `The ${employeeName(employeeId)} is not enabled for ${ORGANISATION_SHORT_NAME}.`;
  const access = disableAccess(state.setup, personId, employeeId);
  if (!access.allowed) return access.reason;
  if (!input.reason.trim()) return 'Give a reason to disable it.';
  if (isAssignedOrLive(state.setup, employeeId) && input.confirmation.trim() !== DISABLE_CONFIRMATION_WORD) {
    return `Type ${DISABLE_CONFIRMATION_WORD} to confirm.`;
  }
  return null;
}

const STAGE_BY_INDEX: Record<number, S2PStage> = Object.fromEntries(ALL_S2P_STAGES.map((s, i) => [i + 1, s]));

/** The stage the digital employee works in, for the cases about it. */
function stageOf(employeeId: string, steps: readonly PublishedStepUse[]): S2PStage {
  const code = steps[0]?.code ?? catalogueEntry(employeeId)?.prepares[0]?.stepCode ?? '5.1';
  return STAGE_BY_INDEX[Number(code.split('.')[0])] ?? 'invoice';
}

/**
 * What it was due to carry out on a case, in words: the published step the case is at ("Three-way
 * match: purchase order, receipt, invoice (step 5.2) on S2P-6106"), or the case's proposed action.
 */
function handOverAction(c: OperationalCase, steps: readonly PublishedStepUse[]): string {
  const code = /(\d+\.\d+)/.exec(c.stageLine ?? '')?.[1];
  const step = steps.find((s) => s.code === code);
  return step ? `${step.title} (step ${step.code}) on ${c.id}` : `${c.proposedAction || c.title} on ${c.id}`;
}

/** "Mon 17 Nov · 10:42" from "2026-11-17T10:42". */
function clockWords(at: string): string {
  return at.slice(11, 16);
}

/**
 * Section 14.3: disable a digital employee for the organisation, in one state update. Assigned or
 * live: at once, by the Admin, CFO or Controller, with a reason and the typed confirmation. Not
 * assigned anywhere: the Admin alone, with a reason.
 */
export function disableEmployee(state: EnablementState, actor: EnablementActor, employeeId: string, input: DisableInput): EnablementResult {
  const problem = disableProblem(state, actor.id, employeeId, input);
  if (problem) return { ok: false, why: problem };
  const reason = input.reason.trim();
  const preview = disablePreview(state, employeeId);
  const name = preview.name;
  const runsUnder = preview.roleIds[0] ?? 'ap-lead';
  const ownerRoleId = ROLES_BY_ID[runsUnder].ownerRoleId;
  const who = setupPersonWithRole(state.setup, actor.id);
  const at = input.at;

  // 1. It stops: the stop path, with its cause.
  const stops: Stops = preview.assigned
    ? {
        ...state.stops,
        employees: [...state.stops.employees.filter((id) => id !== employeeId), employeeId],
        causes: { ...(state.stops.causes ?? {}), [employeeId]: DISABLED_CAUSE },
      }
    : state.stops;

  // 2. Proposals waiting for approval are withdrawn ("Withdrawn, disabled"); they leave the Inbox.
  const proposalIds = new Set(openProposalCases(state.cases, employeeId).map((c) => c.id));
  const setupWaiting = waitingSetupProposals(state.setup, employeeId);
  // 4. Its work in progress becomes requests to the role it ran under.
  const handIds = new Set(preview.handedOver.map((c) => c.id));
  const dueAt = addHoursIso(at, DEFAULT_TIME_LIMIT_HOURS);
  let cases: OperationalCase[] = state.cases.map((c) => {
    if (proposalIds.has(c.id)) return { ...c, status: 'Resolved' as const, needsDecision: false, closedOutcome: WITHDRAWN_DISABLED, updatedAt: clockWords(at) };
    if (!handIds.has(c.id)) return c;
    const toRoleId = c.raisedBy?.runningUnderRoleId ?? runsUnder;
    return {
      ...c,
      requests: [
        ...(c.requests ?? []),
        {
          id: `${c.id}-DIS-${(c.requests ?? []).length + 1}`,
          toRoleId,
          text: carryOutByHandText(handOverAction(c, preview.steps), name),
          raisedBy: { kind: 'person' as const, id: actor.id },
          raisedAt: at,
          dueAt,
        },
      ],
    };
  });

  // 7. Information for the holders of the role it ran under and that role's owner.
  const counts = `${plural(preview.handedOver.length, 'open case', 'open cases')} handed to ${joinAnd(preview.roleIds.map(roleName)) || roleName(runsUnder)}, ${plural(preview.steps.length, 'step', 'steps')} in ${plural(preview.flows, 'flow', 'flows')} now done by hand, ${plural(preview.proposalsWithdrawn, 'proposal', 'proposals')} withdrawn`;
  // One item for the holders of the role it ran under, one for that role's owner (never counted).
  for (const infoRoleId of [...new Set([runsUnder, ownerRoleId])]) {
    const notice = setupApprovalCase({
      id: nextFreeCaseId(cases),
      kind: 'agent-assignment',
      question: `${name} disabled for ${ORGANISATION_SHORT_NAME}`,
      concernsRoleId: runsUnder,
      raisedBy: { kind: 'person', id: actor.id },
      raisedByLabel: who,
      raiserRoleIds: ['admin'],
      raisedAt: at,
      stage: stageOf(employeeId, preview.steps),
      stageLine: 'Digital employees · For your information',
      summary: `${who} disabled the ${name} for ${ORGANISATION_SHORT_NAME} at ${clockWords(at)}. Reason: ${reason}. ${counts}.`,
    });
    cases = [
      ...cases,
      {
        ...notice,
        status: 'In progress',
        needsDecision: false,
        decidingRoleId: null,
        timeLimitAt: null,
        forInformationOf: infoRoleId,
        proposedAction: 'Nothing to decide. Disabling takes effect at once; its work in progress is in the Inbox of the role it ran under as requests.',
        enablement: { employeeId, kind: 'disabled-notice', roleId: runsUnder },
      },
    ];
  }

  // The record: disabled, with the assignments it had, paused until each owner approves resuming.
  const before = enablementOf(state.setup, employeeId);
  const keptPaused = (before?.paused ?? []).filter((p) => !p.resumedById);
  const pausedNow = approvedAssignmentsOf(state.setup, employeeId).filter((a) => !keptPaused.some((p) => p.assignmentId === a.assignmentId));
  const paused = [...keptPaused, ...pausedNow];
  const record: EmployeeEnablement = { enabled: false, by: actor.id, at, reason, ...(paused.length ? { paused } : {}) };
  const setup: SetupState = {
    ...state.setup,
    enabledEmployees: { ...state.setup.enabledEmployees, [employeeId]: record },
    digital: {
      ...state.setup.digital,
      assignments: state.setup.digital.assignments.map((a) => {
        if (setupWaiting.assignmentIds.includes(a.id)) return { ...a, status: 'withdrawn' as const, reason: WITHDRAWN_DISABLED };
        if (a.moveUp && setupWaiting.moveUpIds.includes(a.moveUp.id)) {
          return { ...a, moveUp: { ...a.moveUp, status: 'declined' as const, decidedById: actor.id, reason: WITHDRAWN_DISABLED } };
        }
        return a;
      }),
    },
  };

  // 8. One log line, naming the person.
  const log: LogDraft = {
    id: `log-disable-${employeeId}-${at}`,
    tab: 'Change history',
    at,
    flow: 'Source to Pay',
    process: 'source-to-pay',
    department: 'Oversight',
    actor: actor.name,
    actorType: 'Person',
    actorPersonId: actor.id,
    actorRole: roleWords(who),
    event: `${who} disabled ${name} for ${ORGANISATION_SHORT_NAME}. Reason: ${reason}. ${counts}.`,
    outcome: 'Blocked',
    caseId: cases[cases.length - 1].id,
  };
  return {
    ok: true,
    setup,
    cases,
    stops,
    logs: [log],
    toast: `${name} disabled for ${ORGANISATION_SHORT_NAME}. ${preview.handedOver.length ? `${plural(preview.handedOver.length, 'request', 'requests')} in the ${roleName(runsUnder)} Inbox.` : 'Nothing was in progress.'}`,
  };
}

/** The question of a resume case. */
export function resumeQuestion(employeeId: string, roleId: RoleId): string {
  return `Resume the ${employeeName(employeeId)} under ${roleName(roleId)} in "proposes only"?`;
}

/**
 * Section 14.2: the Admin enables it, with a reason. Enabling grants nothing. When it was disabled
 * while assigned, each former assignment stays "Paused, was disabled" and an `agent-assignment`
 * case asks the owner of its role to resume it in "proposes only".
 */
export function enableEmployeeInWorkspace(state: EnablementState, actor: EnablementActor, employeeId: string, reason: string, at: string): EnablementResult {
  const entry = catalogueEntry(employeeId);
  if (!entry) return { ok: false, why: 'Not in the catalogue.' };
  if (entry.status === 'designed') return { ok: false, why: DESIGNED_CANNOT_ENABLE };
  const step = enableEmployee(state.setup, actor.id, employeeId, reason, at);
  if (!step.ok) return { ok: false, why: step.reason };
  let cases = [...state.cases];
  const who = setupPersonWithRole(state.setup, actor.id);
  const record = step.next.enabledEmployees[employeeId];
  const raised: string[] = [];
  const paused = (record.paused ?? []).map((p) => {
    if (p.resumedById) return p;
    const open = p.resumeCaseId ? cases.find((c) => c.id === p.resumeCaseId && isOpen(c)) : undefined;
    if (open) return p;
    const c = setupApprovalCase({
      id: nextFreeCaseId(cases),
      kind: 'agent-assignment',
      question: resumeQuestion(employeeId, p.roleId),
      concernsRoleId: p.roleId,
      raisedBy: { kind: 'person', id: actor.id },
      raisedByLabel: who,
      raiserRoleIds: ['admin'],
      raisedAt: at,
      stage: stageOf(employeeId, publishedStepsUsing(state.versions, employeeId)),
      stageLine: `Digital employees · ${PAUSED_WAS_DISABLED}`,
      summary: `${who} enabled the ${entry.name} for ${ORGANISATION_SHORT_NAME} again. Reason: ${reason.trim()}. Nothing resumed: its assignment under ${roleName(p.roleId)} is "${PAUSED_WAS_DISABLED}". Approving resumes it in "proposes only"${p.actsWithinLimitsFor?.length ? '; the steps it acted on within limits before stay in "proposes only" until a move-up is approved again' : ''}.`,
    });
    cases = [...cases, { ...c, enablement: { employeeId, kind: 'resume', assignmentId: p.assignmentId, roleId: p.roleId } }];
    raised.push(c.id);
    return { ...p, resumeCaseId: c.id };
  });
  const setup: SetupState = { ...step.next, enabledEmployees: { ...step.next.enabledEmployees, [employeeId]: { ...record, ...(paused.length ? { paused } : {}) } } };
  const log: LogDraft = {
    id: `log-enable-${employeeId}-${at}`,
    tab: 'Change history',
    at,
    flow: 'Source to Pay',
    process: 'source-to-pay',
    department: 'Oversight',
    actor: actor.name,
    actorType: 'Person',
    actorPersonId: actor.id,
    actorRole: roleWords(who),
    event: `${step.log.event}${raised.length ? `. ${plural(raised.length, 'resume case', 'resume cases')} raised for the role owner: ${raised.join(', ')}` : ''}.`,
    outcome: 'Completed',
    ...(raised[0] ? { caseId: raised[0] } : {}),
  };
  return {
    ok: true,
    setup,
    cases,
    stops: state.stops,
    logs: [log],
    toast: raised.length
      ? `${entry.name} enabled for ${ORGANISATION_SHORT_NAME}. Nothing resumed: ${raised.length === 1 ? 'its role owner decides' : 'the role owners decide'} in ${raised.join(', ')}.`
      : `${entry.name} enabled for ${ORGANISATION_SHORT_NAME}. Nothing is assigned until a role owner approves.`,
  };
}

/**
 * Section 14.2: the owner of the role approved a resume case: that assignment returns in
 * "proposes only". The stop is lifted once no former assignment is paused. A rejection changes nothing.
 */
export function applyResumeDecision(
  state: Pick<EnablementState, 'setup' | 'stops'>,
  resumeCase: Pick<OperationalCase, 'id' | 'enablement'>,
  approverId: string,
  approved: boolean,
): { setup: SetupState; stops: Stops } {
  const e = resumeCase.enablement;
  if (!approved || !e || e.kind !== 'resume' || !isEnabledIn(state.setup, e.employeeId)) return { setup: state.setup, stops: state.stops };
  const record = enablementOf(state.setup, e.employeeId)!;
  const paused = (record.paused ?? []).map((p) => (p.resumeCaseId === resumeCase.id ? { ...p, resumedById: approverId } : p));
  const setup: SetupState = { ...state.setup, enabledEmployees: { ...state.setup.enabledEmployees, [e.employeeId]: { ...record, paused } } };
  if (paused.some((p) => !p.resumedById)) return { setup, stops: state.stops };
  const causes = { ...(state.stops.causes ?? {}) };
  delete causes[e.employeeId];
  return { setup, stops: { ...state.stops, employees: state.stops.employees.filter((id) => id !== e.employeeId), causes } };
}

/** Its mode after a resume: always "proposes only" (section 14.2), whatever the job card says. */
export function resumedInProposesOnly(setup: Pick<SetupState, 'enabledEmployees'>, employeeId: string): boolean {
  return (enablementOf(setup, employeeId)?.paused ?? []).some((p) => p.resumedById);
}

/** The state line under an assignment: "Paused, was disabled" until its owner approves resuming it. */
export function assignmentEnablementLine(setup: Pick<SetupState, 'enabledEmployees'>, employeeId: string): string | null {
  // While disabled, the switch and the card's status already say so.
  if (!isEnabledIn(setup, employeeId)) return null;
  const waiting = pausedAssignments(setup, employeeId);
  if (waiting.length === 0) return resumedInProposesOnly(setup, employeeId) ? 'Resumed in "proposes only"' : null;
  return `${PAUSED_WAS_DISABLED} · resuming is with the owner of ${joinAnd(waiting.map((p) => roleName(p.roleId)))}${waiting[0].resumeCaseId ? ` (${waiting.map((p) => p.resumeCaseId).join(', ')})` : ''}`;
}

/** Everything the switch on a roster card or a profile shows, for one person (Iris FE-06, Kiran 14.2). */
export interface EnableSwitchView {
  employeeId: string;
  name: string;
  /** "Norvik". */
  org: string;
  /** "Enabled for Norvik". */
  label: string;
  on: boolean;
  designed: boolean;
  /** "On: can be used in flows and proposed for roles." or "Off: cannot be added to a flow. N published steps use it." */
  line: string;
  /** "Paused, was disabled · resuming is with the owner of AP lead (S2P-6111)", or null. */
  stateLine: string | null;
  /** Who set it, when and why: "Disabled by Morgan Ellis (Admin) at 10:42. Reason: …". */
  lastChange: string | null;
  /** May this person turn it on (when off) or off (when on)? */
  mayChange: boolean;
  /** Shown when the person may not change it: who can. */
  readOnlyLine: string | null;
  assigned: boolean;
  /** Turning it off: the counts and the flows and steps using it, shown before confirming. */
  preview: DisablePreview;
  previewLines: string[];
  /** The typed word, when one is needed to disable. */
  confirmationWord: string | null;
}

export function enableSwitchView(state: EnablementState, personId: string, employeeId: string): EnableSwitchView {
  const entry = catalogueEntry(employeeId);
  const designed = !entry || entry.status === 'designed';
  const on = isEnabledIn(state.setup, employeeId);
  const steps = publishedStepsUsing(state.versions, employeeId);
  const preview = disablePreview(state, employeeId);
  const access = designed ? { allowed: false, reason: DESIGNED_CANNOT_ENABLE } : on ? disableAccess(state.setup, personId, employeeId) : enableAccess(state.setup, personId);
  const record = enablementOf(state.setup, employeeId);
  const by = record ? setupPersonWithRole(state.setup, record.by) : '';
  return {
    employeeId,
    name: employeeName(employeeId),
    org: ORGANISATION_SHORT_NAME,
    label: `Enabled for ${ORGANISATION_SHORT_NAME}`,
    on,
    designed,
    line: designed ? DESIGNED_CANNOT_ENABLE : on ? 'On: can be used in flows and proposed for roles.' : `Off: cannot be added to a flow. ${steps.length} published ${steps.length === 1 ? 'step uses' : 'steps use'} it.`,
    stateLine: assignmentEnablementLine(state.setup, employeeId),
    lastChange: record ? `${record.enabled ? 'Enabled' : 'Disabled'} by ${by} on ${dayShort(record.at)} at ${record.at.slice(11, 16)}. Reason: ${record.reason}` : null,
    mayChange: access.allowed,
    readOnlyLine: access.allowed ? null : designed ? null : `${whoCanChangeLine(state.setup, employeeId)}`,
    assigned: preview.assigned,
    preview,
    previewLines: disablePreviewLines(preview),
    confirmationWord: preview.assigned ? DISABLE_CONFIRMATION_WORD : null,
  };
}

/** What the switch needs: the open workspace's state, who is signed in, and the two actions. */
export interface EnablementControl {
  state: EnablementState;
  personId: string;
  /** Returns the refusal, or null when it was enabled. */
  onEnable: (employeeId: string, reason: string) => string | null;
  /** Returns the refusal, or null when it was disabled. */
  onDisable: (employeeId: string, reason: string, confirmation: string) => string | null;
}

/**
 * The switch's control for the app: each action runs the domain function above on the open
 * workspace and hands the whole result to `apply` in one state update.
 */
export function enablementControl(
  state: EnablementState,
  actor: EnablementActor,
  now: () => string,
  apply: (result: Extract<EnablementResult, { ok: true }>) => void,
): EnablementControl {
  const run = (r: EnablementResult): string | null => {
    if (!r.ok) return r.why;
    apply(r);
    return null;
  };
  return {
    state,
    personId: actor.id,
    onEnable: (employeeId, reason) => run(enableEmployeeInWorkspace(state, actor, employeeId, reason, now())),
    onDisable: (employeeId, reason, confirmation) => run(disableEmployee(state, actor, employeeId, { reason, confirmation, at: now() })),
  };
}

/** One reason a published step cannot keep its digital employee (section 14.4, Iris FE-06). */
export interface FlowStepEnablementProblem {
  code: string;
  employeeId: string;
  kind: 'not-enabled' | 'not-assigned';
  message: string;
}

/**
 * Section 14.4, for the flow editor's "things to fix" and its publish check: each step done by a
 * digital employee that is not enabled for the organisation ("Step 5.2 uses the Exceptions analyst,
 * which is not enabled."), or that is enabled and not assigned to any role.
 */
export function flowStepEnablementProblems(
  setup: SetupState,
  workflows: readonly { nodes: readonly { code: string; performedBy?: string; digitalEmployee?: string }[] }[],
): FlowStepEnablementProblem[] {
  return workflows.flatMap((w) =>
    w.nodes.flatMap((n): FlowStepEnablementProblem[] => {
      if (n.performedBy !== 'Digital employee' || !n.digitalEmployee) return [];
      const id = catalogueIdByName(n.digitalEmployee);
      // A designed one is a planned step, outside the organisation's gate (it cannot be enabled).
      if (!id || catalogueEntry(id)?.status !== 'live') return [];
      const name = employeeName(id);
      if (!isEnabledIn(setup, id)) return [{ code: n.code, employeeId: id, kind: 'not-enabled', message: `Step ${n.code} uses the ${name}, which is not enabled.` }];
      if (approvedAssignmentsOf(setup, id).length === 0) {
        return [{ code: n.code, employeeId: id, kind: 'not-assigned', message: `Step ${n.code} uses the ${name}, which is not assigned to a role. Propose the assignment first.` }];
      }
      return [];
    }),
  );
}
