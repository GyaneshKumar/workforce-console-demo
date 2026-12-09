import { describe, expect, it } from 'vitest';
import { TOUR_TRACKS } from './mockData';
import {
  declineRecommendation,
  isSetupTourAction,
  leaveSystemOut,
  policyRowValues,
  setGroupKeep,
  setPolicyRow,
  setupRecommendations,
  startSetup,
  startSuggestedPolicy,
  systemConnection,
  type SetupState,
} from './setupData';
import { isSetupTourMove, runTourStepAction, setupTourAdaptedBody } from './setupTourMoves';
import { NORVIK_STORY_GROUPS } from './setup/norvikDirectory';

// QA PR18 item 3: the tour never overwrites a by-hand choice silently. Each card at a step that
// carries something out acknowledges a choice the presenter made ahead of it.

const track = TOUR_TRACKS.find((t) => t.id === 'new-organisation')!;
const MORGAN = 'morgan-ellis';

/** Drives the tour's Next up to (not including) the step with `action`; returns the state there. */
function upTo(action: string, s0: SetupState = startSetup(), hand?: (s: SetupState) => SetupState): SetupState {
  let s = s0;
  for (const step of track.steps) {
    if (step.action === action) return hand ? hand(s) : s;
    if (!step.action || !(isSetupTourAction(step.action) || isSetupTourMove(step.action))) continue;
    const r = runTourStepAction(s, step.action, step.personaId ?? track.personaId);
    if (r.ok) s = r.next;
  }
  throw new Error(`no step ${action}`);
}
const stepOf = (action: string) => track.steps.find((st) => st.action === action)!;
const cardAt = (s: SetupState, action: string) => setupTourAdaptedBody(s, action, stepOf(action).body) ?? stepOf(action).body;

describe('the tour acknowledges by-hand choices (QA PR18 item 3)', () => {
  it('default run: no card carries a by-hand note', () => {
    let s = startSetup();
    for (const step of track.steps) {
      if (step.action) expect(setupTourAdaptedBody(s, step.action, step.body), `${step.stepNumber}`).toBeNull();
      if (!step.action || !(isSetupTourAction(step.action) || isSetupTourMove(step.action))) continue;
      const r = runTourStepAction(s, step.action, step.personaId ?? track.personaId);
      if (r.ok) s = r.next;
    }
  });

  it('the Exceptions analyst set aside at step 48: the card says Next proposes it again; only that press does', () => {
    const s = upTo('setup-propose-tour-employee', startSetup(), (st) => {
      const rec = setupRecommendations(st).find((r) => r.employeeId === 'emp-match-assistant')!;
      const r = declineRecommendation(st, MORGAN, rec, 'Checked in the ERP for now');
      if (!r.ok) throw new Error(r.reason);
      return r.next;
    });
    const card = cardAt(s, 'setup-propose-tour-employee');
    expect(card).toContain('You set the Exceptions analyst aside. The tour\'s next steps show the recommended run, so Next proposes it again: press Next to do that, or leave the tour to keep your choice.');
    // Nothing is proposed until Next is pressed.
    expect(s.digital.assignments).toEqual([]);
    const next = runTourStepAction(s, 'setup-propose-tour-employee', MORGAN);
    if (!next.ok) throw new Error(next.reason);
    expect(next.next.digital.assignments.some((a) => a.employeeId === 'emp-match-assistant')).toBe(true);
    // Once proposed again, the note is gone.
    expect(cardAt(next.next, 'setup-propose-tour-employee')).not.toContain('You set');
  });

  it('a policy limit edited before its step: the card says the tour keeps it, and Next keeps it', () => {
    const s = upTo('setup-load-policy', startSetup(), (st) => {
      const started = startSuggestedPolicy(st, MORGAN);
      if (!started.ok) throw new Error(started.reason);
      const r = setPolicyRow(started.next, MORGAN, 'supplier-claim', { ...policyRowValues(started.next, 'supplier-claim'), hoursAllowed: 72 });
      if (!r.ok) throw new Error(r.reason);
      return r.next;
    });
    expect(cardAt(s, 'setup-load-policy')).toContain('by hand. The tour keeps your values and does not set the 48h time limit on supplier claims');
    const r = runTourStepAction(s, 'setup-load-policy', MORGAN);
    if (!r.ok) throw new Error(r.reason);
    expect(policyRowValues(r.next, 'supplier-claim').hoursAllowed).toBe(72);
  });

  it('a system left out: the card says the tour keeps it out, and Next does not connect it', () => {
    const s = upTo('setup-test-erp', startSetup(), (st) => {
      const r = leaveSystemOut(st, MORGAN, 'customs-broker-feed', 'Not used yet');
      if (!r.ok) throw new Error(r.reason);
      return r.next;
    });
    expect(cardAt(s, 'setup-test-erp')).toContain('You left Customs broker feed not connected, with a reason. The tour keeps it out');
    const r = runTourStepAction(s, 'setup-test-erp', MORGAN);
    if (!r.ok) throw new Error(r.reason);
    expect(systemConnection(r.next, 'customs-broker-feed')?.leftOutReason).toBe('Not used yet');
  });

  it('groups chosen by hand: a group left out is acknowledged; a story group changed by hand says Next changes it', () => {
    const s = upTo('setup-choose-groups', startSetup(), (st) => setGroupKeep(setGroupKeep(st, 'SG-Finance-Controllers', false), NORVIK_STORY_GROUPS.supplierPortal, true));
    const card = cardAt(s, 'setup-choose-groups');
    expect(card).toContain('You left SG-Finance-Controllers out by hand. The tour keeps it out.');
    expect(card).toContain(`you kept ${NORVIK_STORY_GROUPS.supplierPortal}, and Next leaves it out`);
  });
});
