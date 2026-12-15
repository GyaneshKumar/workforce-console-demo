import { describe, expect, it } from 'vitest';
import { isSetupTourMove, runTourStepAction } from '../setupTourMoves';
import { queueFor } from '../../access/queue';
import { decide } from '../../domain/decide';
import { caseTypeState } from '../../utils/caseView';
import { PEOPLE, TOUR_TRACKS } from '../mockData';
import {
  isSetupTourAction,
  runSetupTourAction,
  SETUP_TOUR_EMPLOYEE_ID,
  setupRoleHolderIds,
  startSetup,
  type SetupState,
} from '../setupData';
import {
  applyFirstReviewOutcome,
  firstReviewRefusal,
  joiningChip,
  joiningRecord,
  pauseJoining,
  pauseJoiningRefusal,
  raiseFirstReviews,
  resumeJoining,
} from './joining';

const track = TOUR_TRACKS.find((t) => t.id === 'new-organisation');
if (!track) throw new Error('missing onboarding track');

/** The onboarding tour walked as Next does, until `until` holds. */
function walk(until: (s: SetupState) => boolean): SetupState {
  let s = startSetup();
  // SU-07: each step's action as the person signed in for it, as the tour runner does.
  for (const step of track!.steps) {
    if (until(s)) break;
    if (step.action && (isSetupTourAction(step.action) || isSetupTourMove(step.action))) {
      const r = runTourStepAction(s, step.action, step.personaId ?? track!.personaId);
      if (r.ok) s = r.next;
    }
  }
  expect(until(s)).toBe(true);
  return s;
}

const approved = (s: SetupState) => s.digital.assignments.some((a) => a.employeeId === SETUP_TOUR_EMPLOYEE_ID && a.status === 'approved');
const EMP = SETUP_TOUR_EMPLOYEE_ID;

describe('EO-04: a digital employee joining record', () => {
  it('has no record before the owner approves', () => {
    expect(joiningRecord(startSetup(), EMP)).toBeUndefined();
  });

  it('completes steps 1 to 4 at approval, and its scope and changes match the approved case', () => {
    const s = walk(approved);
    const rec = joiningRecord(s, EMP)!;
    expect(rec.steps.map((x) => x.state)).toEqual(['done', 'done', 'done', 'done', 'current', 'later', 'later']);
    expect(joiningChip(rec).text).toBe('Joining · 4 of 7 steps done');
    expect(rec.job.find((j) => j.label === 'Scope')?.value).toBe(rec.assignment.scope.label);
    expect(rec.changes.length).toBe(rec.assignment.changes.length);
    expect(rec.job.find((j) => j.label === 'Mode')?.value).toBe('Proposes only');
  });

  it('completes the dry run in stage 8 and starts work at go-live', () => {
    const dry = walk((s) => Boolean(s.goLive.dryRunById));
    expect(joiningRecord(dry, EMP)!.done).toBe(5);
    const live = walk((s) => Boolean(s.goLive.carriedOutById));
    const rec = joiningRecord(live, EMP)!;
    expect(rec.done).toBe(6);
    expect(rec.steps[6].state).toBe('current');
  });

  it('can be paused by a holder of the role at once, which stops later steps; an outsider cannot', () => {
    const s = walk(approved);
    const rec = joiningRecord(s, EMP)!;
    const holder = setupRoleHolderIds(s, rec.roleId)[0];
    expect(pauseJoiningRefusal(s, 'elena-marsh', EMP)).toMatch(/Only the owner/);
    const r = pauseJoining(s, holder, EMP, 'Wait for the new tolerance');
    if (!r.ok) throw new Error(r.reason);
    const paused = joiningRecord(r.next, EMP)!;
    expect(paused.steps.slice(4).every((x) => x.state === 'stopped')).toBe(true);
    expect(joiningChip(paused).text).toBe('Paused · 4 of 7 steps done');
    expect(r.log.event).toContain('paused the joining');
    // A paused one gets no first review.
    const owner = rec.ownerId!;
    const resumed = resumeJoining(r.next, owner, EMP);
    expect(resumed.ok).toBe(true);
  });
});

describe('EO-04: the first review after 30 days', () => {
  const live = walk((s) => Boolean(s.goLive.carriedOutById));

  it('is refused before go-live', () => {
    expect(firstReviewRefusal(walk(approved))).toMatch(/go-live/);
  });

  it('is an agent-assignment case concerning the role, in the owner Inbox', () => {
    const raised = raiseFirstReviews(live, []);
    if ('ok' in raised) throw new Error(raised.reason);
    const rev = raised.records.find((r) => r.firstReview?.employeeId === EMP)!;
    expect(rev.caseType).toBe('agent-assignment');
    expect(rev.concernsRoleId).toBe('ap-lead');
    const ownerId = joiningRecord(live, EMP)!.ownerId!;
    const owner = PEOPLE.find((p) => p.id === ownerId)!;
    expect(queueFor(owner, raised.records, '2026-07-15T09:30').toDecide.map((c) => c.id)).toContain(rev.id);
    expect(joiningRecord(raised.next, EMP)!.steps[6].caseId).toBe(rev.id);
    expect(raised.logs.some((l) => l.actor?.type === 'System')).toBe(true);
    expect(firstReviewRefusal(raised.next)).toMatch(/raised/);
  });

  it('offers keep, pause and propose a move up, and refuses the move-up for people-only work', () => {
    const raised = raiseFirstReviews(live, []);
    if ('ok' in raised) throw new Error(raised.reason);
    const rev = raised.records.find((r) => r.firstReview?.employeeId === EMP)!;
    const actor = { personId: 'claire-bennett', roleId: 'controller' as const };
    expect(decide(caseTypeState(rev), 'review-keep', actor, '', '09:20').ok).toBe(true);
    const payment = { ...rev, firstReview: { employeeId: 'emp-payment-assistant', assignmentId: 'x' } };
    const refused = decide(caseTypeState(payment), 'review-move-up', actor, '', '09:20');
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.why).toMatch(/always stay with people/);
  });

  it('applies keep and pause to the record', () => {
    const raised = raiseFirstReviews(live, []);
    if ('ok' in raised) throw new Error(raised.reason);
    const rev = raised.records.find((r) => r.firstReview?.employeeId === EMP)!;
    const ownerId = joiningRecord(live, EMP)!.ownerId!;
    const kept = applyFirstReviewOutcome(raised.next, rev.firstReview!, rev.id, 'review-keep', ownerId, '');
    if (!kept.ok) throw new Error(kept.reason);
    expect(joiningChip(joiningRecord(kept.next, EMP)!).text).toBe('Joined · 7 of 7 steps done');
    const paused = applyFirstReviewOutcome(raised.next, rev.firstReview!, rev.id, 'review-pause', ownerId, 'Too many false matches');
    if (!paused.ok) throw new Error(paused.reason);
    expect(joiningChip(joiningRecord(paused.next, EMP)!).text).toBe('Paused · 7 of 7 steps done');
    expect(applyFirstReviewOutcome(kept.next, rev.firstReview!, rev.id, 'review-keep', ownerId, '').ok).toBe(false);
  });
});
