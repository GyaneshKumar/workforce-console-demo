import { describe, expect, it } from 'vitest';
import { PEOPLE, TOUR_TRACKS } from './mockData';
import {
  approveMoveUp,
  approveMoveUpRefusal,
  FIRST_DAY_CASE,
  findSetupStage,
  isSetupTourAction,
  MOVE_UP_APPROVE_OPENS,
  passFirstMonthEnd,
  proposeMoveUp,
  roleMapGaps,
  runSetupTourAction,
  SETUP_STAGES,
  SETUP_TOUR_ACTION_ROLES,
  setupHolds,
  setupSignInIds,
  setupTourActorId,
  SetupLogDraft,
  SetupState,
  setupStageStatus,
  setupTourCaseId,
  startSetup,
} from './setupData';
import { tourChangesDemo } from '../utils/tourKeys';
import { isSetupTourMove, runTourStepAction } from './setupTourMoves';
import { setupInboxFor } from '../domain/setupInbox';

const track = TOUR_TRACKS.find((t) => t.id === 'new-organisation');
if (!track) throw new Error('missing onboarding track');
const steps = track.steps;
const personaOf = (i: number) => steps[i].personaId ?? track.personaId;

/** Walks the track as Next does: each step's action runs when the presenter leaves the step. */
function walk(): { states: SetupState[]; logs: SetupLogDraft[] } {
  let s = startSetup();
  const states: SetupState[] = [];
  const logs: SetupLogDraft[] = [];
  steps.forEach((step, i) => {
    states.push(s);
    // SU-07: a case step's action is what the case page does, as the person signed in.
    if (step.action && (isSetupTourAction(step.action) || isSetupTourMove(step.action))) {
      const r = runTourStepAction(s, step.action, personaOf(i));
      if (!r.ok) throw new Error(`step ${step.stepNumber} (${step.action}): ${r.reason}`);
      s = r.next;
      logs.push(r.log, ...(r.more ?? []));
    }
  });
  states.push(s);
  return { states, logs };
}

describe('Onboarding tour track (UI-14, K12)', () => {
  // K13: the Platform engineer no longer acts in stage 3, where only the invitation accounts and
  // the role owners exist, so the script has five people.
  it('starts as the first administrator and switches to the five people of the script', () => {
    expect(track.personaId).toBe('morgan-ellis');
    const who = new Set(steps.map((_, i) => personaOf(i)));
    for (const id of ['morgan-ellis', 'claire-bennett', 'elena-marsh', 'david-patel', 'ingrid-larsen']) {
      expect(who.has(id), id).toBe(true);
    }
    for (const id of who) expect(PEOPLE.some((p) => p.id === id), id).toBe(true);
  });

  // K15: who holds a role during set-up comes from the mapping the tour made.
  it('performs each action as the person signed in for that step', () => {
    const { states } = walk();
    steps.forEach((step, i) => {
      if (!step.action) return;
      expect(isSetupTourAction(step.action) || isSetupTourMove(step.action), `${step.stepNumber}`).toBe(true);
      // The tour's own moves run as the signed-in person; walk() fails when one is refused.
      if (!isSetupTourAction(step.action)) return;
      const role = SETUP_TOUR_ACTION_ROLES[step.action];
      if (!role) return;
      if (role === 'first-admin' || role === 'sponsor') expect(personaOf(i), `step ${step.stepNumber} ${step.action}`).toBe(setupTourActorId(states[i], role));
      else expect(setupHolds(states[i], personaOf(i), role), `step ${step.stepNumber} ${step.action}`).toBe(true);
    });
  });

  it('says who is signed in on a step exactly when the signed-in person changes', () => {
    steps.forEach((step, i) => {
      const changed = i > 0 && personaOf(i) !== personaOf(i - 1);
      expect(/^(Switch person to|Back to) /.test(step.body), `step ${step.stepNumber}`).toBe(changed);
    });
  });

  it('signs in only people who can sign in at that point of set-up (K13)', () => {
    const { states } = walk();
    steps.forEach((step, i) => {
      const allowed = setupSignInIds(states[i]);
      if (allowed) expect(allowed, `step ${step.stepNumber}`).toContain(personaOf(i));
    });
  });

  it('shows a set-up screen that is open at every step, from an empty console', () => {
    const { states } = walk();
    steps.forEach((step, i) => {
      if (step.route !== 'setup') return;
      if (step.setupStageId === null || step.setupStageId === undefined) return;
      expect(findSetupStage(step.setupStageId), `${step.stepNumber}`).toBeDefined();
      expect(setupStageStatus(states[i], step.setupStageId), `step ${step.stepNumber}`).not.toBe('locked');
    });
  });

  it('walks every stage in order, each action doing something, and ends live with the move-up approved', () => {
    const { states, logs } = walk();
    const end = states[states.length - 1];
    expect(end.stage).toBe(SETUP_STAGES.length);
    expect(end.goLive.carriedOutById).toBe('morgan-ellis');
    expect(end.goLive.firstCycleRan).toBe(true);
    expect(end.goLive.firstCaseClaimedById).toBe('david-patel');
    const assignment = end.digital.assignments.find((a) => a.status === 'approved');
    expect(assignment?.moveUp?.status).toBe('approved');
    expect(assignment?.moveUp?.decidedById).toBe('elena-marsh');
    // One "stage approved" entry per stage, in order (go-live is carried out, not "approved").
    const approvals = logs.filter((l) => /stage approved/.test(l.event));
    expect(approvals).toHaveLength(SETUP_STAGES.length - 1);
    expect(logs.some((l) => /carried out go-live/.test(l.event))).toBe(true);
  });

  it('ends with the Exceptions analyst and the Trade compliance analyst in "proposes only", and three role gaps (K12)', () => {
    const { states, logs } = walk();
    const end = states[states.length - 1];
    expect(end.digital.assignments.filter((a) => a.status === 'approved').map((a) => a.employeeId)).toEqual([
      'emp-match-assistant',
      'emp-trade-compliance-analyst',
    ]);
    expect(logs.some((l) => /Started the Exceptions analyst and Trade compliance analyst on Invoice, in "proposes only"/.test(l.event))).toBe(true);
    // K15: the gaps follow the story mapping: no kept group gives Requester, Budget owner or AP clerk.
    expect(roleMapGaps(end)).toEqual(['requester', 'budget-owner', 'ap-clerk']);
  });

  it('gives the same log on a second run', () => {
    expect(walk().logs).toEqual(walk().logs);
  });

  it('returns to the role map after stages 2, 5, 6 and 7', () => {
    const { states } = walk();
    const after = steps.flatMap((s, i) => (s.targetId === 'tour-setup-role-map' ? [states[i].stage] : []));
    expect(after).toEqual([2, 5, 6, 7]);
  });

  it('opens the role owner case and the move-up from the decider\'s Inbox (IN-01)', () => {
    const { states } = walk();
    const at = (kind: string) => steps.findIndex((s) => s.inbox?.at === 'case' && s.inbox.kind === kind);
    expect(setupInboxFor(states[at('agent-assignment')], 'claire-bennett').map((i) => i.id)).toContain('ASG-0001');
    expect(setupInboxFor(states[at('move-up')], 'elena-marsh').map((i) => i.id)).toContain('MUP-0001');
    expect(steps.some((s) => s.inbox?.fallback)).toBe(false);
  });

  it('follows the first case after go-live', () => {
    const caseStep = steps.find((s) => s.route === 's2p-cases');
    expect(caseStep?.caseId).toBe(FIRST_DAY_CASE.id);
  });

  it('ends on Logs as the Auditor and restarts from a reset demo', () => {
    expect(steps[steps.length - 1].route).toBe('logs');
    expect(personaOf(steps.length - 1)).toBe('ingrid-larsen');
    expect(tourChangesDemo(track)).toBe(true);
  });

  it('skips an action the presenter already took on the screen', () => {
    const { states } = walk();
    const i = steps.findIndex((s) => s.action === 'setup-send-conflict');
    const done = runSetupTourAction(states[i + 1], 'setup-send-conflict');
    expect(done.ok).toBe(false);
  });
});

describe('Move-up after the first month-end (UI-14 after go-live)', () => {
  /** Just before the month-end, with the move-up proposed by the owner of the role (as a model: on screen it is proposed from the first review). */
  const beforeMonthEnd = () => {
    const { states } = walk();
    const s = states[steps.findIndex((x) => x.action === 'setup-pass-month-end')];
    const proposed = proposeMoveUp(s, 'claire-bennett', setupTourCaseId(s, 'assignment') ?? '');
    if (!proposed.ok) throw new Error(proposed.reason);
    return proposed.next;
  };

  it('has no first review before the month-end, and the move-up stays unavailable to approve until it has passed', () => {
    const { states } = walk();
    const s0 = states[steps.findIndex((x) => x.action === 'setup-pass-month-end')];
    expect(setupInboxFor(s0, 'claire-bennett').filter((i) => i.kind === 'first-review')).toEqual([]);
    const s = beforeMonthEnd();
    const id = setupTourCaseId(s, 'move-up') ?? '';
    expect(approveMoveUpRefusal(s, 'elena-marsh', id)).toBe(MOVE_UP_APPROVE_OPENS);
    expect(approveMoveUp(s, 'elena-marsh', id).ok).toBe(false);
  });

  it('opens once the month-end has passed, for the role above only, never the proposer', () => {
    const before = beforeMonthEnd();
    const passed = passFirstMonthEnd(before);
    if (!passed.ok) throw new Error(passed.reason);
    expect(passed.log.actor?.type).toBe('System');
    const s = passed.next;
    const id = setupTourCaseId(s, 'move-up') ?? '';
    expect(approveMoveUpRefusal(s, 'claire-bennett', id)).toMatch(/proposed the move-up cannot decide/);
    expect(approveMoveUpRefusal(s, 'morgan-ellis', id)).toMatch(/Only the CFO/);
    expect(approveMoveUpRefusal(s, 'elena-marsh', id)).toBeNull();
    expect(passFirstMonthEnd(s).ok).toBe(false);
  });

  it('cannot pass the month-end before the first cycle has run', () => {
    expect(passFirstMonthEnd(startSetup()).ok).toBe(false);
  });
});
