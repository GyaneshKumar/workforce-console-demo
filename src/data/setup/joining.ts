import { GO_LIVE_DAY_ISO } from '../firstDayCase';
import { addDays, dayShort } from '../../utils/dayLabel';
// iris-ui-ux.md EO-04 with Kiran's ruling: a digital employee's joining record. Seven steps from
// "proposed" to the first review after 30 days, so "assigned" is never a silent switch. The
// owner of the role, or any holder of it, can pause it at any step. The 30-day review is an
// `agent-assignment` case with `concernsRoleId` set, raised in the owner's Inbox on its date;
// its outcomes are "Keep as it is", "Pause" and "Propose a move up" (which raises the move-up
// case and does not perform it). Pure: no React, no clock.

import { ROLES_BY_ID } from '../access/roles';
import { joinAnd } from '../../access/wording';
import { setupApprovalCase } from '../../domain/setupApproval';
import { nextFreeCaseId } from '../../utils/caseView';
import type { RoleId } from '../../types/access';
import type { OperationalCase } from '../../types/console';
import {
  addMinutes,
  assignmentProposedDay,
  type AssignmentCase,
  catalogueEntry,
  DIGITAL_LOG_DAY,
  FIRST_DAY_LOG_DAY,
  GO_LIVE_PREP_DAY,
  GO_LIVE_SIGN_DAY,
  GO_LIVE_TIMES,
  latestAssignment,
  passFirstMonthEnd,
  personName,
  personWithRole,
  proposeMoveUp,
  proposeMoveUpRefusal,
  recommendSystems,
  type SetupLogDraft,
  setupHolds,
  setupPersonLabel,
  setupRoleHolderIds,
  setupRoleHolderNames,
  type SetupState,
  type SetupStep,
  SETUP_SYSTEMS,
} from '../setupData';

/* ---------- State ---------- */

export interface JoiningPause {
  assignmentId: string;
  byId: string;
  /** "Tue 9 Jun · 16:40". */
  at: string;
  reason: string;
  /** Steps done when it was paused: later steps stop. */
  doneAtPause: number;
}

export type FirstReviewOutcome = 'keep' | 'pause' | 'move-up';

export interface JoiningReview {
  assignmentId: string;
  /** The `agent-assignment` case in the owner's Inbox. */
  caseId: string;
  outcome: FirstReviewOutcome | null;
  decidedById: string | null;
}

export interface JoiningState {
  pauses: JoiningPause[];
  reviews: JoiningReview[];
}

export const NO_JOINING: JoiningState = { pauses: [], reviews: [] };

export function joiningOf(state: Pick<SetupState, 'joining'>): JoiningState {
  return state.joining ?? NO_JOINING;
}

/* ---------- Dates ---------- */

/** Go-live day: the digital employee starts work. */
export const STARTS_WORK_DAY = FIRST_DAY_LOG_DAY;
/** 30 days after go-live (Mon 15 Jun): the first review with the owner of the role. */
export const FIRST_REVIEW_AT = '09:00';
export const FIRST_REVIEW_ISO = `${addDays(GO_LIVE_DAY_ISO, 30)}T${FIRST_REVIEW_AT}`;
export const FIRST_REVIEW_DAY = dayShort(FIRST_REVIEW_ISO);
export const JOINING_STEP_COUNT = 7;

const roleName = (roleId: RoleId) => ROLES_BY_ID[roleId].name;
const article = (word: string) => (/^[aeiou]/i.test(word) ? 'an' : 'a');
const lowerFirst = (text: string) => (text ? text[0].toLowerCase() + text.slice(1) : text);

function refuse(reason: string): SetupStep {
  return { ok: false, reason };
}

/** The approved assignment of a digital employee, or undefined. */
export function approvedAssignmentOf(state: SetupState, employeeId: string): AssignmentCase | undefined {
  const a = latestAssignment(state, employeeId);
  return a?.status === 'approved' ? a : undefined;
}

/** The person who holds the owner role of `roleId` in this set-up, if any. */
export function roleOwnerId(state: SetupState, roleId: RoleId): string | undefined {
  return setupRoleHolderIds(state, ROLES_BY_ID[roleId].ownerRoleId)[0];
}

export function activePause(state: SetupState, assignmentId: string): JoiningPause | undefined {
  return joiningOf(state).pauses.find((p) => p.assignmentId === assignmentId);
}

export function reviewOf(state: SetupState, assignmentId: string): JoiningReview | undefined {
  return joiningOf(state).reviews.find((r) => r.assignmentId === assignmentId);
}

/** What day it is in the set-up story now, for a pause written on the record. */
function nowLabel(state: SetupState): string {
  if (joiningOf(state).reviews.length > 0) return `${FIRST_REVIEW_DAY} · ${addMinutes(FIRST_REVIEW_AT, 30)}`;
  if (state.goLive.carriedOutById) return `${FIRST_DAY_LOG_DAY} · 09:00`;
  if (state.stage >= 7) return `${GO_LIVE_PREP_DAY} · 11:00`;
  return `${DIGITAL_LOG_DAY} · 16:40`;
}

/* ---------- The seven steps ---------- */

export type JoiningStepState = 'done' | 'current' | 'later' | 'stopped';

export interface JoiningStep {
  n: number;
  title: string;
  detail: string;
  /** "Fri 5 Jun · 11:42", or "Stage 8" before it happens. */
  when: string;
  state: JoiningStepState;
  /** A case the step links to (the first review). */
  caseId?: string;
}

export interface JoiningRecord {
  employeeId: string;
  name: string;
  assignment: AssignmentCase;
  roleId: RoleId;
  roleName: string;
  ownerId: string | undefined;
  steps: JoiningStep[];
  done: number;
  pause: JoiningPause | undefined;
  review: JoiningReview | undefined;
  /** "Its job in this role". */
  job: { label: string; value: string }[];
  whoAnswers: string;
  /** "Changed from the proposal", each with who made the change. */
  changes: string[];
}

/** Whether each step has happened, before a pause is applied. Steps 1 to 4 complete at approval. */
function rawDone(state: SetupState, a: AssignmentCase): boolean[] {
  const review = reviewOf(state, a.id);
  return [
    true,
    true,
    true,
    true,
    Boolean(state.goLive.dryRunById),
    Boolean(state.goLive.carriedOutById),
    Boolean(review?.outcome),
  ];
}

/** The joining record of a digital employee the role owner approved, or undefined before then. */
export function joiningRecord(state: SetupState, employeeId: string): JoiningRecord | undefined {
  const a = approvedAssignmentOf(state, employeeId);
  const entry = catalogueEntry(employeeId);
  if (!a || !entry) return undefined;
  const role = roleName(a.roleId);
  const ownerId = roleOwnerId(state, a.roleId);
  const owner = ownerId ? personName(ownerId) : `the ${roleName(ROLES_BY_ID[a.roleId].ownerRoleId)}`;
  const holders = setupRoleHolderNames(state, a.roleId);
  const pause = activePause(state, a.id);
  const review = reviewOf(state, a.id);
  const approvedAt = addMinutes(a.proposedAt, 38);
  const systems = recommendSystems(state).filter((s) => entry.needsSystemIds.includes(s.id));
  const reads = systems.map((s) => lowerFirst(SETUP_SYSTEMS.find((x) => x.name === s.name)?.reads ?? s.name));
  const raw = rawDone(state, a);

  const reviewDetail = review?.outcome
    ? `${personName(review.decidedById ?? '')} chose: ${review.outcome === 'keep' ? 'keep as it is' : review.outcome === 'pause' ? 'pause' : 'propose a move up'}.`
    : review
      ? `${review.caseId} is in ${owner}'s Inbox: keep as it is, pause, or propose a move up.`
      : `After 30 days ${owner} chooses: keep as it is, pause, or propose a move up. A case is raised in ${owner}'s Inbox on the day.`;

  const base: Omit<JoiningStep, 'state'>[] = [
    {
      n: 1,
      title: `Proposed for the ${role} role`,
      detail: `By ${personName(a.proposedById)}, ${setupPersonLabel(state, a.proposedById)}. ${a.changes.length ? `${a.changes.join('. ')}.` : 'As recommended.'}`,
      when: `${assignmentProposedDay(a)} · ${a.proposedAt}`,
    },
    {
      n: 2,
      title: 'Approved by the owner of the role',
      detail: `${personName(a.decidedById ?? '')} approved it in "proposes only", with no changes. Scope: ${lowerFirst(a.scope.label)}.`,
      when: `${DIGITAL_LOG_DAY} · ${approvedAt}`,
    },
    {
      n: 3,
      title: 'Access given',
      detail: `Read only, and only what ${article(role)} ${role} may read: ${joinAnd(reads)}. ${a.scope.label}.`,
      when: `${DIGITAL_LOG_DAY} · ${approvedAt}`,
    },
    {
      n: 4,
      title: 'Limits set',
      detail: `Proposes only. ${entry.writes ? '' : 'Writes nothing to any system. '}Sends every case it raises to a holder of ${role}.`,
      when: `${DIGITAL_LOG_DAY} · ${addMinutes(approvedAt, 1)}`,
    },
    {
      n: 5,
      title: "Dry run on last month's work",
      detail: `Runs in stage 8 on last month's work, changing nothing. The ${role} holders compare what it would have prepared with what they did.`,
      when: state.goLive.dryRunById ? `${GO_LIVE_PREP_DAY} · ${GO_LIVE_TIMES.dryRun}` : 'Stage 8',
    },
    {
      n: 6,
      title: 'Starts work at go-live',
      detail: `From the first invoice on ${STARTS_WORK_DAY}, in "proposes only".`,
      when: state.goLive.carriedOutById ? `${STARTS_WORK_DAY}` : `${STARTS_WORK_DAY}, if go-live is signed`,
    },
    {
      n: 7,
      title: `First review with ${owner}`,
      detail: reviewDetail,
      when: FIRST_REVIEW_DAY,
      ...(review ? { caseId: review.caseId } : {}),
    },
  ];

  let firstOpen = raw.findIndex((d) => !d);
  if (firstOpen === -1) firstOpen = JOINING_STEP_COUNT;
  const steps: JoiningStep[] = base.map((s, i) => {
    // A pause stops every step that had not happened when it was paused (a review's own "Pause" completes step 7).
    if (pause && i >= pause.doneAtPause && !(i === 6 && review?.outcome === 'pause')) return { ...s, state: 'stopped' };
    if (raw[i]) return { ...s, state: 'done' };
    return { ...s, state: i === firstOpen ? 'current' : 'later' };
  });
  const done = steps.filter((s) => s.state === 'done').length;

  const prepares = entry.prepares.map((p) => p.text);
  const stays = entry.staysWithPeople.map((p, i) => (i === 0 ? p.text : lowerFirst(p.text)));
  const job = [
    { label: 'Works under', value: `${role} · owner ${owner}` },
    { label: 'Scope', value: a.scope.label },
    { label: 'Prepares', value: joinAnd(prepares.map((p, i) => (i === 0 ? p : lowerFirst(p)))) },
    { label: 'Never does', value: `Decides nothing.${stays.length ? ` ${joinAnd(stays)} stay with people.` : ''}` },
    { label: 'Its cases go to', value: holders.length ? joinAnd(holders) : `Nobody holds ${role}: they go to the role above` },
    { label: 'Mode', value: 'Proposes only' },
  ];
  const whoAnswers = `${owner}, as owner of the ${role} role. Any holder of ${role} can pause it at once, at any step. The Supervisor watches it against its limits.`;
  const changes = a.changes.map((c) => `${c} (${personName(a.proposedById)})`);
  return { employeeId, name: entry.name, assignment: a, roleId: a.roleId, roleName: role, ownerId, steps, done, pause, review, job, whoAnswers, changes };
}

/** "Joining · 4 of 7 steps done", "Paused · 4 of 7 steps done", "Joined · 7 of 7 steps done". */
export function joiningChip(rec: Pick<JoiningRecord, 'done' | 'pause'>): { text: string; tone: 'amber' | 'bad' | 'ok' } {
  const count = `${rec.done} of ${JOINING_STEP_COUNT} steps done`;
  if (rec.pause) return { text: `Paused · ${count}`, tone: 'bad' };
  if (rec.done === JOINING_STEP_COUNT) return { text: `Joined · ${count}`, tone: 'ok' };
  return { text: `Joining · ${count}`, tone: 'amber' };
}

/* ---------- Pause and resume ---------- */

/** Why `personId` may not pause the joining, or null. The owner of the role or any holder of it may, at any step. */
export function pauseJoiningRefusal(state: SetupState, personId: string, employeeId: string): string | null {
  const a = approvedAssignmentOf(state, employeeId);
  if (!a) return 'It has not been approved for a role yet.';
  if (activePause(state, a.id)) return 'It is paused.';
  const owner = ROLES_BY_ID[a.roleId].ownerRoleId;
  if (!setupHolds(state, personId, a.roleId) && !setupHolds(state, personId, owner)) {
    return `Only the owner of the ${roleName(a.roleId)} role or a holder of it can pause it.`;
  }
  return null;
}

/** Pauses the joining at once: every later step stops. Nobody else is asked. */
export function pauseJoining(state: SetupState, personId: string, employeeId: string, reason: string): SetupStep {
  const refusal = pauseJoiningRefusal(state, personId, employeeId);
  if (refusal) return refuse(refusal);
  const rec = joiningRecord(state, employeeId)!;
  const trimmed = reason.trim();
  if (!trimmed) return refuse('Give a reason to pause it.');
  const at = nowLabel(state);
  const pause: JoiningPause = { assignmentId: rec.assignment.id, byId: personId, at, reason: trimmed, doneAtPause: rec.done };
  const j = joiningOf(state);
  return {
    ok: true,
    next: { ...state, joining: { ...j, pauses: [...j.pauses, pause] } },
    log: {
      event: `${personWithRole(personId)} paused the joining of the ${rec.name} to the ${rec.roleName} role after step ${rec.done} of ${JOINING_STEP_COUNT}. Later steps stop. Reason: ${trimmed}`,
      timestamp: at,
    },
  };
}

/** Why `personId` may not resume the joining, or null. Only the owner of the role resumes. [decide] */
export function resumeJoiningRefusal(state: SetupState, personId: string, employeeId: string): string | null {
  const a = approvedAssignmentOf(state, employeeId);
  if (!a) return 'It has not been approved for a role yet.';
  if (!activePause(state, a.id)) return 'It is not paused.';
  const owner = ROLES_BY_ID[a.roleId].ownerRoleId;
  if (!setupHolds(state, personId, owner)) return `Only the owner of the ${roleName(a.roleId)} role resumes it.`;
  return null;
}

export function resumeJoining(state: SetupState, personId: string, employeeId: string): SetupStep {
  const refusal = resumeJoiningRefusal(state, personId, employeeId);
  if (refusal) return refuse(refusal);
  const a = approvedAssignmentOf(state, employeeId)!;
  const name = catalogueEntry(employeeId)?.name ?? employeeId;
  const j = joiningOf(state);
  const at = nowLabel(state);
  return {
    ok: true,
    next: { ...state, joining: { ...j, pauses: j.pauses.filter((p) => p.assignmentId !== a.id) } },
    log: { event: `${personWithRole(personId)} resumed the joining of the ${name} to the ${roleName(a.roleId)} role`, timestamp: at },
  };
}

/* ---------- The 30-day first review ---------- */

/** Assigned, not paused and with no review yet: the ones whose first review is due. */
function dueForReview(state: SetupState): AssignmentCase[] {
  return state.digital.assignments.filter(
    (a) =>
      a.status === 'approved' &&
      latestAssignment(state, a.employeeId)?.id === a.id &&
      !activePause(state, a.id) &&
      !reviewOf(state, a.id) &&
      // INT-11: one first review. Kept, or moved up, from the set-up Inbox after the month-end: reviewed.
      !a.moveUp &&
      !(state.digital.firstReviewKeptIds ?? []).includes(a.id),
  );
}

/** Why the demo cannot jump to the first review now, or null. */
export function firstReviewRefusal(state: SetupState): string | null {
  if (!state.running || !state.goLive.carriedOutById) return 'The first review comes 30 days after go-live. Carry out go-live first.';
  if (dueForReview(state).length === 0) {
    if (joiningOf(state).reviews.length) return 'The first reviews are raised.';
    if (state.digital.assignments.some((a) => a.moveUp || (state.digital.firstReviewKeptIds ?? []).includes(a.id))) return 'The first review was made from the Inbox after the month-end.';
    return 'No digital employee is working: none assigned, or all paused.';
  }
  return null;
}

export interface FirstReviewsRaised {
  next: SetupState;
  /** The `agent-assignment` cases for the owners' Inboxes. */
  records: OperationalCase[];
  logs: SetupLogDraft[];
}

/**
 * Demo control "Jump to the first review": the date moves to 30 days after go-live (passing the
 * first month-end on the way) and each working digital employee's first review is raised as an
 * `agent-assignment` case concerning its role, routed by route() to the owner of the role.
 */
export function raiseFirstReviews(
  state: SetupState,
  cases: readonly Pick<OperationalCase, 'id'>[],
  /** The demo clock the case's time limit runs from (the console's own clock after go-live). */
  raisedAtIso: string = FIRST_REVIEW_ISO,
): FirstReviewsRaised | { ok: false; reason: string } {
  const refusal = firstReviewRefusal(state);
  if (refusal) return { ok: false, reason: refusal };
  let next = state;
  const logs: SetupLogDraft[] = [];
  const monthEnd = passFirstMonthEnd(next);
  if (monthEnd.ok) {
    next = monthEnd.next;
    logs.push(monthEnd.log);
  }
  const records: OperationalCase[] = [];
  const reviews: JoiningReview[] = [];
  for (const a of dueForReview(state)) {
    const name = catalogueEntry(a.employeeId)?.name ?? a.employeeId;
    const id = nextFreeCaseId([...cases, ...records]);
    const ownerId = roleOwnerId(state, a.roleId);
    const question = `Keep, pause or propose a move up for the ${name}?`;
    const record = setupApprovalCase({
      id,
      kind: 'first-review',
      question,
      concernsRoleId: a.roleId,
      raisedBy: { kind: 'digital', id: a.employeeId, runningUnderRoleId: a.roleId },
      // QA PR18 item 3: the joining record raises the review, 30 days after go-live; the digital employee is what it is about.
      raisedByLabel: 'Joining record, 30 days after go-live',
      raisedAt: raisedAtIso,
      stage: 'invoice',
      stageLine: `First review after 30 days · ${roleName(a.roleId)}`,
      summary: `The ${name} has worked under the ${roleName(a.roleId)} role in "proposes only" since ${STARTS_WORK_DAY}, ${lowerFirst(a.scope.label)}. Choose: keep it as it is, pause it, or propose a move up.`,
    });
    records.push({ ...record, firstReview: { employeeId: a.employeeId, assignmentId: a.id }, proposedAction: 'Keep as it is, pause, or propose a move up.' });
    reviews.push({ assignmentId: a.id, caseId: id, outcome: null, decidedById: null });
    logs.push({
      event: `${id}: first review of the ${name} raised for ${ownerId ? personWithRole(ownerId) : `the owner of the ${roleName(a.roleId)} role`}, 30 days after go-live: keep as it is, pause, or propose a move up`,
      timestamp: `${FIRST_REVIEW_DAY} · ${FIRST_REVIEW_AT}`,
      actor: { name: 'Joining record', type: 'System', role: 'scheduled' },
    });
  }
  const j = joiningOf(next);
  next = { ...next, joining: { ...j, reviews: [...j.reviews, ...reviews] } };
  return { next, records, logs };
}

const OUTCOME_BY_ID: Readonly<Record<string, FirstReviewOutcome>> = {
  'review-keep': 'keep',
  'review-pause': 'pause',
  'review-move-up': 'move-up',
};

/**
 * What the owner's decision on the first review case does to the joining record, once the
 * decision is written (after its undo). "Propose a move up" raises the move-up case; it is
 * refused, and nothing is raised, for a digital employee whose work stays with people.
 */
export function applyFirstReviewOutcome(
  state: SetupState,
  review: { employeeId: string; assignmentId: string },
  caseId: string,
  outcomeId: string,
  personId: string,
  reason: string,
): SetupStep {
  const outcome = OUTCOME_BY_ID[outcomeId];
  if (!outcome) return refuse('Not a first review outcome.');
  const j = joiningOf(state);
  const existing = j.reviews.find((r) => r.assignmentId === review.assignmentId);
  if (!existing || existing.outcome) return refuse('This review is decided.');
  const name = catalogueEntry(review.employeeId)?.name ?? review.employeeId;
  const at = `${FIRST_REVIEW_DAY} · ${addMinutes(FIRST_REVIEW_AT, 20)}`;
  const reviews = j.reviews.map((r) => (r.assignmentId === review.assignmentId ? { ...r, outcome, decidedById: personId } : r));
  let next: SetupState = { ...state, joining: { ...j, reviews } };
  const more: SetupLogDraft[] = [];
  if (outcome === 'pause') {
    const rec = joiningRecord(state, review.employeeId);
    next = {
      ...next,
      joining: {
        reviews,
        pauses: [...j.pauses, { assignmentId: review.assignmentId, byId: personId, at, reason: reason.trim(), doneAtPause: rec?.done ?? JOINING_STEP_COUNT - 1 }],
      },
    };
  }
  if (outcome === 'move-up') {
    const refusal = proposeMoveUpRefusal(next, personId, review.assignmentId);
    if (refusal && !refusal.startsWith('The move-up is proposed')) return refuse(refusal);
    if (!refusal) {
      const raised = proposeMoveUp(next, personId, review.assignmentId);
      if (!raised.ok) return raised;
      next = raised.next;
      more.push({ ...raised.log, timestamp: at });
    }
  }
  const words = outcome === 'keep' ? 'kept it as it is' : outcome === 'pause' ? 'paused it' : 'proposed a move up';
  return {
    ok: true,
    next,
    log: { event: `${caseId}: ${personWithRole(personId)} ${words} at the first review of the ${name}${reason.trim() ? `. Reason: ${reason.trim()}` : ''}`, timestamp: at },
    more,
  };
}
