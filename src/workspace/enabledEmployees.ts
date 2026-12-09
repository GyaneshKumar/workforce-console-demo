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
  TOUR_DISABLE_EMPLOYEE_ID,
  WITHDRAWN_DISABLED,
  type EmployeeEnablement,
  type PausedAssignment,
} from '../data/setup/enablement';
import {
  catalogueEntry,
  enableEmployee,
  setupAccessPerson,
  setupInProgress,
  setupLogDay,
  setupPersonWithRole,
  type SetupState,
} from '../data/setupData';
import { switchedOnIds } from '../domain/switchOn';
import { setupApprovalCase } from '../domain/setupApproval';
import { ALL_S2P_STAGES, type RoleId, type S2PStage } from '../types/access';
import type { DigitalEmployeeMode, LogDraft, OperationalCase } from '../types/console';
import { FOR_INFORMATION_DECIDES, nextFreeCaseId } from '../utils/caseView';
import { dayShort } from '../utils/dayLabel';
import { sampleSetupReplay } from './replay';
import { activityTime } from '../domain/caseLifecycle';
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
export function isAssignedOrLive(setup: SetupState, employeeId: string, cases: readonly OperationalCase[] = []): boolean {
  // Live: also one the Demo controls switched on in this state (it raises cases at once).
  return switchedOnIds(cases).includes(employeeId) || approvedAssignmentsOf(setup, employeeId).length > 0 || (enablementOf(setup, employeeId)?.paused?.length ?? 0) > 0;
}

/** What the selectors below read: the records, and in a set-up its assignments (a resume there is its ASG proposal). */
export type EnablementSetup = Pick<SetupState, 'enabledEmployees'> & Partial<Pick<SetupState, 'digital'>>;

/**
 * Where a paused former assignment stands: waiting for its owner, resumed (approved, in "proposes
 * only"), or closed without resuming (its set-up proposal declined or withdrawn).
 */
function resumeStanding(setup: EnablementSetup, p: PausedAssignment): 'waiting' | 'resumed' | 'closed' {
  if (p.resumedById) return 'resumed';
  if (p.resumeCaseId && p.resumeCaseId === p.assignmentId) {
    const a = setup.digital?.assignments.find((x) => x.id === p.assignmentId);
    if (a && a.status === 'approved') return 'resumed';
    if (a && a.status !== 'waiting' && a.status !== 'sent-back') return 'closed';
  }
  return 'waiting';
}

/** The paused former assignments that wait for their owner's approval to resume. */
export function pausedAssignments(setup: EnablementSetup, employeeId: string): PausedAssignment[] {
  return (enablementOf(setup, employeeId)?.paused ?? []).filter((p) => resumeStanding(setup, p) === 'waiting');
}

/**
 * Section 14.1 and 14.3: may it run now? Never while not enabled; after it is enabled again, not
 * until the owner of each role it ran under approved resuming it.
 */
export function employeeRunRefusal(setup: EnablementSetup, employeeId: string): string | null {
  if (!isEnabledIn(setup, employeeId)) return notEnabledRefusal(employeeName(employeeId), 'run');
  if (pausedAssignments(setup, employeeId).length > 0) {
    return `${PAUSED_WAS_DISABLED}. The ${employeeName(employeeId)} runs again only when the owner of its role approves resuming it.`;
  }
  return null;
}

/** The names of catalogue digital employees that may not run now (Home's stage chips read this). */
export function notRunningEmployeeNames(setup: EnablementSetup, employeeIds: readonly string[]): string[] {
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

/** The role a disabled (or paused) digital employee's steps fall back to: the role it ran under. */
function byHandRoleId(setup: SetupState, employeeId: string): RoleId {
  const paused = enablementOf(setup, employeeId)?.paused?.[0]?.roleId;
  return paused ?? approvedAssignmentsOf(setup, employeeId)[0]?.roleId ?? getDigitalEmployeeProfile(employeeId)?.runsUnderRoleId ?? 'ap-lead';
}

/** Section 14.2: a step whose digital employee is enabled again and waits for its owner to resume it. */
export const pausedStepLine = (role: string): string => `${PAUSED_WAS_DISABLED}. Done by ${role} by hand until its owner approves resuming it.`;

/**
 * Section 14.3 point 6, for every screen that shows a published step (the read-only Flow page in
 * both views and the step panel): "Digital employee disabled. Done by AP lead by hand." while it
 * is disabled, the paused line once enabled again until its owner approves resuming it, and null
 * when it runs (back to normal only after a resume is approved).
 */
export function disabledStepLabel(setup: SetupState, node: { performedBy?: string; digitalEmployee?: string }): string | null {
  if (node.performedBy !== 'Digital employee' || !node.digitalEmployee) return null;
  const profile = getDigitalEmployeeProfile(catalogueIdByName(node.digitalEmployee) ?? '');
  // A designed one on the flow is a planned step ("Designed, not live"), not a disabled one.
  if (!profile || catalogueEntry(profile.id)?.status !== 'live') return null;
  const role = roleName(byHandRoleId(setup, profile.id));
  if (!isEnabledIn(setup, profile.id)) return disabledStepLine(role);
  return pausedAssignments(setup, profile.id).length > 0 ? pausedStepLine(role) : null;
}

/**
 * QA item 3: the one mode every screen shows for a digital employee in this workspace (roster
 * card, profile, flow, `EmployeeMode`) and the steps it acts on within limits. After a resume it is
 * "proposes only" (section 14.2), whatever the job card or the replayed assignment says; getting
 * back to acting within limits is a move-up approved on the resumed assignment.
 */
export function workspaceMode(
  setup: EnablementSetup | undefined,
  employeeId: string,
  base: { mode: DigitalEmployeeMode; actsWithinLimitsFor?: readonly string[] },
): { mode: DigitalEmployeeMode; actsWithinLimitsFor?: readonly string[] } {
  if (!setup || !resumedInProposesOnly(setup, employeeId)) return base;
  // In a set-up the resumed assignment is its own record: a move-up approved on it since counts.
  const resumedIds = (enablementOf(setup, employeeId)?.paused ?? []).filter((p) => resumeStanding(setup, p) === 'resumed').map((p) => p.assignmentId);
  const movedUp = setup.digital?.assignments.find((a) => resumedIds.includes(a.id) && a.status === 'approved' && a.moveUp?.status === 'approved' && a.actsWithinLimitsFor);
  if (movedUp?.actsWithinLimitsFor) return { mode: 'acts-within-limits', actsWithinLimitsFor: movedUp.actsWithinLimitsFor };
  return { mode: 'proposes-only' };
}

/** What a published step needs for `withEnablementStep`: a flow node or a whole-map step. */
interface EnablementStepFields {
  digitalEmployee?: string;
  actorKind?: string;
  performedBy?: string;
  secondaryRole?: string;
  authorityLabel?: 'May do alone' | 'Decision made here';
  authorityDetail?: string;
  disabledLine?: string;
  disabledChip?: string;
}

/**
 * QA items 2 and 3, for the read-only Flow page (By stage, Whole map, the step panel): a step done
 * by a digital employee that is disabled reads "Digital employee disabled. Done by AP lead by
 * hand." (paused once enabled again, until the owner approves the resume); one that resumed reads
 * "proposes only". Back to normal only after a resume is approved and a move-up restores it.
 */
export function withEnablementStep<T extends EnablementStepFields>(setup: SetupState | undefined, step: T): T {
  if (!setup || !step.digitalEmployee) return step;
  const isDigital = step.actorKind === 'digital' || step.performedBy === 'Digital employee';
  if (!isDigital) return step;
  const label = disabledStepLabel(setup, { performedBy: 'Digital employee', digitalEmployee: step.digitalEmployee });
  if (label) {
    const id = catalogueIdByName(step.digitalEmployee) ?? '';
    return {
      ...step,
      disabledLine: label,
      disabledChip: isEnabledIn(setup, id) ? 'Paused' : 'Disabled',
      secondaryRole: label,
      authorityLabel: 'Decision made here',
      authorityDetail: `A person in the role it ran under does this step by hand. Nothing runs until ${isEnabledIn(setup, id) ? 'its owner approves resuming it' : 'it is enabled again and its owner approves resuming it'}.`,
    };
  }
  const id = catalogueIdByName(step.digitalEmployee);
  if (id && resumedInProposesOnly(setup, id) && workspaceMode(setup, id, { mode: 'acts-within-limits' }).mode === 'proposes-only') {
    return {
      ...step,
      secondaryRole: 'Digital employee · proposes only',
      authorityLabel: 'Decision made here',
      authorityDetail: 'Proposes only since it resumed: a person decides each case it prepares. A move-up approved by the role owner lets it act within limits again.',
    };
  }
  return step;
}

/** How a catalogue digital employee stands for Home's stage strip and totals (QA item 1). */
export interface EmployeeRunState {
  name: string;
  /** False while disabled, or enabled again and waiting for its owner to resume it. */
  running: boolean;
  /** "disabled" or "paused, was disabled", when it is not running. */
  why?: string;
  /** The role that does its steps by hand meanwhile: "AP lead". */
  byHandRole?: string;
  /** Running in "proposes only" since a resume. */
  proposesOnly?: boolean;
}

/**
 * QA item 1: the one source Home reads for its live-step counts and stage chips: each catalogue
 * digital employee that is not running now, or runs in "proposes only" since a resume.
 */
export function employeeRunStates(setup: SetupState, employeeIds: readonly string[]): EmployeeRunState[] {
  return employeeIds.flatMap((id): EmployeeRunState[] => {
    const name = employeeName(id);
    // A designed one nobody enabled has no live step to fall back from: nothing to say on Home.
    if (catalogueEntry(id)?.status !== 'live' && !enablementOf(setup, id)) return [];
    if (employeeRunRefusal(setup, id) !== null) {
      return [{ name, running: false, why: isEnabledIn(setup, id) ? PAUSED_WAS_DISABLED.toLowerCase() : 'disabled', byHandRole: roleName(byHandRoleId(setup, id)) }];
    }
    return resumedInProposesOnly(setup, id) && workspaceMode(setup, id, { mode: 'acts-within-limits' }).mode === 'proposes-only' ? [{ name, running: true, proposesOnly: true }] : [];
  });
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
  const assigned = isAssignedOrLive(state.setup, employeeId, state.cases);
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
export function disableAccess(setup: SetupState, personId: string, employeeId: string, cases: readonly OperationalCase[] = []): AccessDecision {
  return can(setupAccessPerson(setup, personId), 'agent.disable', { employeeAssigned: isAssignedOrLive(setup, employeeId, cases) });
}

/** "Only an Admin can change this." / the read-only line for a person without the right. */
export function whoCanChangeLine(setup: SetupState, employeeId: string, cases: readonly OperationalCase[] = []): string {
  return isAssignedOrLive(setup, employeeId, cases)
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
  const access = disableAccess(state.setup, personId, employeeId, state.cases);
  if (!access.allowed) return access.reason;
  if (!input.reason.trim()) return 'Give a reason to disable it.';
  if (isAssignedOrLive(state.setup, employeeId, state.cases) && input.confirmation.trim() !== DISABLE_CONFIRMATION_WORD) {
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
          text: carryOutByHandText(handOverAction(c, preview.steps), name, `${dayShort(at)} at ${clockWords(at)}`),
          raisedBy: { kind: 'person' as const, id: actor.id },
          raisedAt: at,
          dueAt,
          carryOutFor: employeeId,
        },
      ],
    };
  });

  // 7. Information for the holders of the role it ran under and that role's owner.
  const counts = `${plural(preview.handedOver.length, 'open case', 'open cases')} handed to ${joinAnd(preview.roleIds.map(roleName)) || roleName(runsUnder)}, ${plural(preview.steps.length, 'step', 'steps')} in ${plural(preview.flows, 'flow', 'flows')} now done by hand, ${plural(preview.proposalsWithdrawn, 'proposal', 'proposals')} withdrawn`;
  // QA noor2 item 2: one notice, never counted, for the holders of the role it ran under, that role's
  // owner and the roles route() informs. A person who is in more than one of these sees it once.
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
      decidesText: FOR_INFORMATION_DECIDES,
      assignedTo: FOR_INFORMATION_DECIDES,
      forInformationOf: [...new Set([runsUnder, ownerRoleId])],
      proposedAction: 'Nothing to decide. Disabling takes effect at once; its work in progress is in the Inbox of the role it ran under as requests.',
      enablement: { employeeId, kind: 'disabled-notice', roleId: runsUnder },
    },
  ];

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
  const liveNow = switchedOnIds(state.cases).includes(employeeId);
  if (entry.status === 'designed' && !liveNow) return { ok: false, why: DESIGNED_CANNOT_ENABLE };
  const step = enableEmployee(state.setup, actor.id, employeeId, reason, at, liveNow);
  if (!step.ok) return { ok: false, why: step.reason };
  let cases = [...state.cases];
  const who = setupPersonWithRole(state.setup, actor.id);
  const record = step.next.enabledEmployees[employeeId];
  const raised: string[] = [];
  // Item 3: during set-up a resume is the assignment's own set-up proposal, back with the role
  // owner: in the set-up Inbox and Cases like any proposal, decided on its set-up case page.
  const inSetUp = setupInProgress(state.setup) && !state.setup.goLive.carriedOutById;
  let assignments = step.next.digital.assignments;
  const paused = (record.paused ?? []).map((p) => {
    if (resumeStanding(step.next, p) !== 'waiting') return p;
    if (inSetUp) {
      const a = assignments.find((x) => x.id === p.assignmentId);
      if (!a) return p;
      if (a.status !== 'waiting') {
        assignments = assignments.map((x) =>
          x.id === a.id
            ? { ...x, status: 'waiting' as const, decidedById: null, reason: '', moveUp: null, actsWithinLimitsFor: undefined, proposedById: actor.id, proposedAt: at.slice(11, 16), proposedDay: setupLogDay(state.setup) }
            : x,
        );
      }
      raised.push(a.id);
      return { ...p, resumeCaseId: a.id };
    }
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
  // "Ask to enable": every open request about it closes, enabled.
  const asks = openAskCases(cases, employeeId);
  cases = cases.map((c) => (asks.some((a) => a.id === c.id) ? closeAsk(c, actor.id, at, 'done', ASK_CLOSED_ENABLED) : c));
  const setup: SetupState = {
    ...step.next,
    digital: { ...step.next.digital, assignments },
    enabledEmployees: { ...step.next.enabledEmployees, [employeeId]: { ...record, ...(paused.length ? { paused } : {}) } },
  };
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
    event: `${step.log.event}${raised.length ? `. ${plural(raised.length, 'resume case', 'resume cases')} raised for the role owner: ${raised.join(', ')}` : ''}${asks.length ? `. ${plural(asks.length, 'request to enable it', 'requests to enable it')} closed: ${asks.map((a) => a.id).join(', ')}` : ''}.`,
    outcome: 'Completed',
    ...(raised[0] ? { caseId: raised[0] } : asks[0] ? { caseId: asks[0].id } : {}),
  };
  return {
    ok: true,
    setup,
    cases,
    // A stop by a disable with nothing paused to resume (never assigned, or switched on) lifts now.
    stops: liftResumedStops(setup, state.stops),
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
export function resumedInProposesOnly(setup: EnablementSetup, employeeId: string): boolean {
  return (enablementOf(setup, employeeId)?.paused ?? []).some((p) => resumeStanding(setup, p) === 'resumed');
}

/**
 * Item 3: a stop recorded by a disable is lifted once the digital employee is enabled and no former
 * assignment waits to resume. The set-up path (the owner approves its ASG proposal) calls this after
 * each set-up step; the daily path lifts it in `applyResumeDecision`.
 */
export function liftResumedStops(setup: EnablementSetup, stops: Stops): Stops {
  const lift = stops.employees.filter(
    (id) => stops.causes?.[id] === DISABLED_CAUSE && isEnabledIn(setup, id) && pausedAssignments(setup, id).length === 0,
  );
  if (lift.length === 0) return stops;
  const causes = { ...(stops.causes ?? {}) };
  for (const id of lift) delete causes[id];
  return { ...stops, employees: stops.employees.filter((id) => !lift.includes(id)), causes };
}

/** The state line under an assignment: "Paused, was disabled" until its owner approves resuming it. */
export function assignmentEnablementLine(setup: EnablementSetup, employeeId: string): string | null {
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
  /** The switch's accessible name: "Enabled for Norvik, Exceptions analyst" (one switch per card). */
  switchName: string;
  on: boolean;
  designed: boolean;
  /** "On: can be used in flows and proposed for roles." or "Off: cannot be added to a flow. N published steps use it." */
  line: string;
  /** "Paused, was disabled · resuming is with the owner of AP lead (S2P-6111)", or null. */
  stateLine: string | null;
  /** Who set it, when and why: "Enabled since Tue 9 Jun · by Morgan Ellis (Admin) at 15:50. Reason: …". */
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
  /** Open "Ask to enable" requests about it: "S2P-6125 · asked by Ana Ruiz (Admin) at 10:42". */
  asks: { caseId: string; line: string }[];
  /** May this person decline them (the Admin, who may enable)? */
  mayDeclineAsks: boolean;
}

export function enableSwitchView(state: EnablementState, personId: string, employeeId: string): EnableSwitchView {
  const entry = catalogueEntry(employeeId);
  const designed = !entry || (entry.status === 'designed' && !switchedOnIds(state.cases).includes(employeeId));
  const on = isEnabledIn(state.setup, employeeId);
  const steps = publishedStepsUsing(state.versions, employeeId);
  const preview = disablePreview(state, employeeId);
  const access = designed ? { allowed: false, reason: DESIGNED_CANNOT_ENABLE } : on ? disableAccess(state.setup, personId, employeeId, state.cases) : enableAccess(state.setup, personId);
  const record = enablementOf(state.setup, employeeId);
  const by = record ? setupPersonWithRole(state.setup, record.by) : '';
  return {
    employeeId,
    name: employeeName(employeeId),
    org: ORGANISATION_SHORT_NAME,
    label: `Enabled for ${ORGANISATION_SHORT_NAME}`,
    switchName: `Enabled for ${ORGANISATION_SHORT_NAME}, ${employeeName(employeeId)}`,
    on,
    designed,
    line: designed ? DESIGNED_CANNOT_ENABLE : on ? 'On: can be used in flows and proposed for roles.' : `Off: cannot be added to a flow. ${steps.length} published ${steps.length === 1 ? 'step uses' : 'steps use'} it.`,
    stateLine: assignmentEnablementLine(state.setup, employeeId),
    lastChange: record ? `${record.enabled ? 'Enabled' : 'Disabled'} since ${dayShort(record.at)} · by ${by} at ${record.at.slice(11, 16)}. Reason: ${record.reason.trim().replace(/\.+$/, '')}.` : null,
    mayChange: access.allowed,
    readOnlyLine: access.allowed ? null : designed ? null : `${whoCanChangeLine(state.setup, employeeId, state.cases)}`,
    assigned: preview.assigned,
    preview,
    previewLines: disablePreviewLines(preview),
    confirmationWord: preview.assigned ? DISABLE_CONFIRMATION_WORD : null,
    asks: on
      ? []
      : openAskCases(state.cases, employeeId).map((c) => ({
          caseId: c.id,
          line: `${c.id} · asked by ${c.raisedByLabel ?? 'a person'} on ${dayShort(c.raisedAt ?? '')} at ${(c.raisedAt ?? '').slice(11, 16)}`,
        })),
    mayDeclineAsks: enableAccess(state.setup, personId).allowed,
  };
}

/** The element id of a digital employee's switch on the Digital employees page ("Enable" links go there). */
export const enableSwitchAnchor = (employeeId: string): string => `enable-switch-${employeeId}`;

/** What the switch needs: the open workspace's state, who is signed in, and the two actions. */
export interface EnablementControl {
  state: EnablementState;
  personId: string;
  /** Returns the refusal, or null when it was enabled. */
  onEnable: (employeeId: string, reason: string) => string | null;
  /** Returns the refusal, or null when it was disabled. */
  onDisable: (employeeId: string, reason: string, confirmation: string) => string | null;
  /** "Ask to enable" from the flow editor: returns the refusal, or null when the request was raised. */
  onAskToEnable: (employeeId: string) => string | null;
  /** An Admin declines an "Ask to enable" request with a reason: returns the refusal, or null. */
  onDeclineAsk: (caseId: string, reason: string) => string | null;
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
    onAskToEnable: (employeeId) => run(askToEnable(state, actor, employeeId, now())),
    onDeclineAsk: (caseId, reason) => run(declineAskToEnable(state, actor, caseId, reason, now())),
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

// ---- "Ask to enable" (Iris FE-06, Kiran 14.4): from the flow editor's "Objects" list ----

/** How an "Ask to enable" request closes. */
export const ASK_CLOSED_ENABLED = 'Enabled';
export const ASK_CLOSED_DECLINED = 'Declined';

/** The request's words in the Admin's Inbox. */
export const askToEnableText = (employeeName: string): string => `Enable the ${employeeName} for ${ORGANISATION_SHORT_NAME}`;

/** Open "Ask to enable" requests about a digital employee. */
export function openAskCases(cases: readonly OperationalCase[], employeeId?: string): OperationalCase[] {
  return cases.filter((c) => c.enablement?.kind === 'ask' && (employeeId === undefined || c.enablement.employeeId === employeeId) && c.status !== 'Resolved' && c.closedOutcome === undefined);
}

function closeAsk(c: OperationalCase, personId: string, at: string, outcome: 'done' | 'cannot', closedOutcome: string, reason?: string): OperationalCase {
  const text = outcome === 'done' ? `enabled it for ${ORGANISATION_SHORT_NAME}, which closed this request.` : `declined to enable it: ${reason ?? ''}.`;
  return {
    ...c,
    addedActivity: [{ at: activityTime(at), actor: { kind: 'person', personId, roleId: 'admin' }, text }, ...(c.addedActivity ?? [])],
    status: 'Resolved',
    closedOutcome,
    updatedAt: clockWords(at),
    requests: (c.requests ?? []).map((r) => (r.done ? r : { ...r, done: { personId, at, outcome, ...(reason ? { reason } : {}) } })),
  };
}

/**
 * Who sees "Ask to enable": a person with the right to edit the flow (flow.edit) and not to enable
 * (agent.enable). The Admin enables directly, so the link is not theirs.
 */
export function mayAskToEnable(setup: SetupState, personId: string): boolean {
  const person = setupAccessPerson(setup, personId);
  return can(person, 'flow.edit').allowed && !can(person, 'agent.enable').allowed;
}

/** Why this person may not ask to enable this one now, or null. */
export function askToEnableRefusal(state: EnablementState, personId: string, employeeId: string): string | null {
  const entry = catalogueEntry(employeeId);
  if (!entry) return 'Not in the catalogue.';
  if (entry.status === 'designed' && !switchedOnIds(state.cases).includes(employeeId)) return DESIGNED_CANNOT_ENABLE;
  if (isEnabledIn(state.setup, employeeId)) return `The ${entry.name} is already enabled for ${ORGANISATION_SHORT_NAME}.`;
  if (!mayAskToEnable(state.setup, personId)) {
    return can(setupAccessPerson(state.setup, personId), 'agent.enable').allowed
      ? 'You can enable it yourself.'
      : 'Only a person who can edit the process flow can ask to enable a digital employee.';
  }
  const open = openAskCases(state.cases, employeeId)[0];
  if (open) return `Already asked in ${open.id}. It closes when an Admin enables it or declines.`;
  return null;
}

/**
 * "Ask to enable": a request in the Admin's Inbox, on a case listed in Cases, logged. It closes when
 * an Admin enables the digital employee (`enableEmployeeInWorkspace`) or declines with a reason
 * (`declineAskToEnable`). Asking grants nothing.
 */
export function askToEnable(state: EnablementState, actor: EnablementActor, employeeId: string, at: string): EnablementResult {
  const refusal = askToEnableRefusal(state, actor.id, employeeId);
  if (refusal) return { ok: false, why: refusal };
  return raiseAskToEnable(state, actor, employeeId, at);
}

/**
 * The request itself, once `askToEnableRefusal` allowed it. [decide] Exported apart because no
 * seeded role holds flow.edit without agent.enable today, so tests raise it here directly.
 */
export function raiseAskToEnable(state: EnablementState, actor: EnablementActor, employeeId: string, at: string): EnablementResult {
  const open = openAskCases(state.cases, employeeId)[0];
  if (open) return { ok: false, why: `Already asked in ${open.id}. It closes when an Admin enables it or declines.` };
  if (isEnabledIn(state.setup, employeeId)) return { ok: false, why: `The ${employeeName(employeeId)} is already enabled for ${ORGANISATION_SHORT_NAME}.` };
  const name = employeeName(employeeId);
  const runsUnder = catalogueEntry(employeeId)?.runsUnderRoleId ?? getDigitalEmployeeProfile(employeeId)?.runsUnderRoleId ?? 'ap-lead';
  const who = setupPersonWithRole(state.setup, actor.id);
  const id = nextFreeCaseId(state.cases);
  const base = setupApprovalCase({
    id,
    kind: 'agent-assignment',
    question: `Ask to enable the ${name} for ${ORGANISATION_SHORT_NAME}`,
    concernsRoleId: runsUnder,
    raisedBy: { kind: 'person', id: actor.id },
    raisedByLabel: who,
    raisedAt: at,
    stage: stageOf(employeeId, publishedStepsUsing(state.versions, employeeId)),
    stageLine: 'Digital employees · Ask to enable',
    summary: `${who} asked an Admin to enable the ${name} for ${ORGANISATION_SHORT_NAME}, to use it in the process flow. Enabling grants nothing: the owner of ${roleName(runsUnder)} still approves any assignment.`,
  });
  const c: OperationalCase = {
    ...base,
    status: 'In progress',
    needsDecision: false,
    decidingRoleId: null,
    timeLimitAt: null,
    assignedTo: roleName('admin'),
    decidesText: roleName('admin'),
    proposedAction: 'Nothing to decide here. An Admin enables it, or declines with a reason.',
    enablement: { employeeId, kind: 'ask' },
    requests: [
      {
        id: `${id}-ASK`,
        toRoleId: 'admin',
        text: askToEnableText(name),
        raisedBy: { kind: 'person', id: actor.id },
        raisedAt: at,
        dueAt: addHoursIso(at, DEFAULT_TIME_LIMIT_HOURS),
      },
    ],
  };
  const log: LogDraft = {
    id: `log-ask-enable-${employeeId}-${at}`,
    tab: 'Change history',
    at,
    flow: 'Source to Pay',
    process: 'source-to-pay',
    department: 'Oversight',
    actor: actor.name,
    actorType: 'Person',
    actorPersonId: actor.id,
    actorRole: roleWords(who),
    event: `${who} asked an Admin to enable ${name} for ${ORGANISATION_SHORT_NAME} (${id}).`,
    outcome: 'Completed',
    caseId: id,
  };
  return { ok: true, setup: state.setup, cases: [...state.cases, c], stops: state.stops, logs: [log], toast: `Asked. ${id} is in the Admin's Inbox.` };
}

/** An Admin declines an "Ask to enable" request, with a reason. The asker sees why on the case. */
export function declineAskToEnable(state: EnablementState, actor: EnablementActor, caseId: string, reason: string, at: string): EnablementResult {
  const c = openAskCases(state.cases).find((x) => x.id === caseId);
  if (!c || !c.enablement) return { ok: false, why: 'This request is already closed.' };
  const access = enableAccess(state.setup, actor.id);
  if (!access.allowed) return { ok: false, why: access.reason };
  const trimmed = reason.trim().replace(/[.\s]+$/, '');
  if (!trimmed) return { ok: false, why: 'Give a reason to decline.' };
  const who = setupPersonWithRole(state.setup, actor.id);
  const name = employeeName(c.enablement.employeeId);
  const log: LogDraft = {
    id: `log-ask-decline-${caseId}-${at}`,
    tab: 'Change history',
    at,
    flow: 'Source to Pay',
    process: 'source-to-pay',
    department: 'Oversight',
    actor: actor.name,
    actorType: 'Person',
    actorPersonId: actor.id,
    actorRole: roleWords(who),
    event: `${who} declined to enable ${name} for ${ORGANISATION_SHORT_NAME} (${caseId}). Reason: ${trimmed}.`,
    outcome: 'Completed',
    caseId,
  };
  return {
    ok: true,
    setup: state.setup,
    cases: state.cases.map((x) => (x.id === caseId ? closeAsk(x, actor.id, at, 'cannot', ASK_CLOSED_DECLINED, trimmed) : x)),
    stops: state.stops,
    logs: [log],
    toast: `${caseId} declined. The ${name} stays not enabled.`,
  };
}

// ---- Demo controls: "Switch on three more digital employees" goes through enablement ----

export const SWITCH_ON_ENABLE_REASON = 'Live in the catalogue from today; enabled so it can start in "proposes only".';

/**
 * Item 4: the three designed digital employees the Demo control switches on become live, and each
 * is enabled for the organisation through `enableEmployeeInWorkspace`, by the signed-in Admin with a
 * reason, in the same state update. Anyone else is refused with the reason, and nothing changes.
 */
export function switchOnThroughEnablement(
  state: EnablementState,
  actor: EnablementActor,
  employeeIds: readonly string[],
  at: string,
): { ok: true; result: Extract<EnablementResult, { ok: true }> } | { ok: false; why: string } {
  const access = enableAccess(state.setup, actor.id);
  if (!access.allowed) {
    return { ok: false, why: `Switching them on enables them for ${ORGANISATION_SHORT_NAME}, and only an Admin does that. Switch person to an Admin, such as Morgan Ellis.` };
  }
  let cur: EnablementState = state;
  const logs: LogDraft[] = [];
  for (const id of employeeIds) {
    if (isEnabledIn(cur.setup, id)) continue;
    const r = enableEmployeeInWorkspace(cur, actor, id, SWITCH_ON_ENABLE_REASON, at);
    if (!r.ok) return { ok: false, why: r.why };
    cur = { ...cur, setup: r.setup, cases: r.cases, stops: r.stops };
    logs.push(...r.logs);
  }
  return { ok: true, result: { ok: true, setup: cur.setup, cases: [...cur.cases], stops: cur.stops, logs, toast: '' } };
}

/**
 * Section 14.3 points 4 and 5, for completing requests: a catalogue digital employee that may not
 * run now (disabled, or paused until its owner resumes it). Requests it raised wake nothing.
 */
export function isDisabledForRequests(setup: EnablementSetup, employeeId: string): boolean {
  return catalogueEntry(employeeId) !== undefined && employeeRunRefusal(setup, employeeId) !== null;
}

/** Item 6: what "Three more digital employees" disables, as the Admin, when the presenter has not. */
export const TOUR_DISABLE = {
  employeeId: TOUR_DISABLE_EMPLOYEE_ID,
  reason: 'Matching rules are being reviewed after the supplier price change.',
  confirmation: DISABLE_CONFIRMATION_WORD,
} as const;

export { TOUR_ENABLE_SWITCH_TARGET } from '../data/setup/enablement';
