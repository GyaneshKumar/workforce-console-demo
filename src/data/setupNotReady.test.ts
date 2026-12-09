import { enabledForTest } from './setup/enablement.testkit';
import { describe, expect, it } from 'vitest';
import { TOUR_TRACKS } from './mockData';
import {
  decideAssignment,
  goLiveChecks,
  isSetupTourAction,
  notReadyLine,
  proposeAssignment,
  setupRecommendations,
  startSetup,
  workingAssignments,
  type ConnectableSystemId,
  type SetupState,
} from './setupData';
import { isSetupTourMove, runTourStepAction, setupTourAdaptedBody, tourActionDone } from './setupTourMoves';
import { connectSystems, MORGAN } from './setup/setupStory.testkit';
import { firstDayView } from '../domain/orgMode';

const track = TOUR_TRACKS.find((t) => t.id === 'new-organisation');
if (!track) throw new Error('missing onboarding track');
const TRADE = 'emp-trade-compliance-analyst';

/**
 * QA item 2 (connectors per workspace): stage 3 done by hand with the customs broker feed left out,
 * then the tour's Next to the end. Each step's action runs as Next runs it; a step already done by
 * hand is passed over, as the tour notices it (tourActionDone).
 */
function walkWithLeftOut(leaveOut: ConnectableSystemId[]): { end: SetupState; failures: string[]; states: SetupState[] } {
  let s = startSetup();
  const failures: string[] = [];
  const states: SetupState[] = [];
  track!.steps.forEach((step) => {
    states.push(s);
    if (!step.action || !(isSetupTourAction(step.action) || isSetupTourMove(step.action))) return;
    const who = step.personaId ?? track!.personaId;
    if (step.action === 'setup-test-erp') {
      s = connectSystems(s, leaveOut);
      return;
    }
    const r = runTourStepAction(s, step.action, who);
    if (r.ok) s = r.next;
    else if (!tourActionDone(s, step.action, who)) failures.push(`${step.stepNumber} ${step.action}: ${r.reason}`);
  });
  states.push(s);
  return { end: s, failures, states };
}

describe('QA item 2: a digital employee whose system is not connected is never live', () => {
  const { end, failures, states } = walkWithLeftOut(['customs-broker-feed']);

  it('the tour reaches go-live after a by-hand choice, without forcing its default', () => {
    expect(failures).toEqual([]);
    expect(end.goLive.carriedOutById).toBeTruthy();
  });

  it('the go-live checklist names it as not ready', () => {
    const check = goLiveChecks(end, null).find((x) => x.id === 'digital')!;
    expect(check.detail).toMatch(/Trade compliance analyst not assigned\. Ready when a system is connected: Customs broker feed/);
  });

  it('the tour does not propose or assign the Trade compliance analyst', () => {
    expect(end.digital.assignments.some((a) => a.employeeId === TRADE)).toBe(false);
    expect(workingAssignments(end).map((a) => a.employeeId)).not.toContain(TRADE);
    expect(notReadyLine(end, TRADE)).toBe('Ready when a system is connected: Customs broker feed');
  });

  it('the tour card says it skips it and why', () => {
    const i = track!.steps.findIndex((st) => st.action === 'setup-propose-tour-employee');
    const body = setupTourAdaptedBody(states[i], 'setup-propose-tour-employee', track!.steps[i].body) ?? '';
    expect(body).toMatch(/skips the Trade compliance analyst \(ready when a system is connected: Customs broker feed\)/);
    expect(body).not.toMatch(/Trade compliance analyst too/);
  });

  it('PR 17 item 3: Home and the roster list the assigned ones as live, and it as "Ready when a system is connected", never live', () => {
    for (const page of ['home', 's2p-employees'] as const) {
      const view = firstDayView(page, end, MORGAN);
      const live = view.employees.filter((e) => e.id !== TRADE).map((e) => e.id).sort();
      expect(live).toEqual(workingAssignments(end).map((a) => a.employeeId).sort());
      const trade = view.employees.find((e) => e.id === TRADE);
      expect(trade?.live).toBe(false);
      expect(trade?.state).toBe('Ready when a system is connected: Customs broker feed');
      // The Admin gets the link; anyone else is told who can.
      expect(trade?.connect).toEqual({ names: 'Customs broker feed', mayConnect: true, who: 'Morgan Ellis (Admin)' });
      const other = end.accounts.find((a) => a.personId !== MORGAN)!.personId;
      expect(firstDayView(page, end, other).employees.find((e) => e.id === TRADE)?.connect?.mayConnect).toBe(false);
    }
  });

  it('proposed by hand anyway, the owner cannot approve it, and the go-live check stays open if it was', () => {
    const at = states[track!.steps.findIndex((st) => st.action === 'setup-approve-tour-assignment')];
    const rec = setupRecommendations(at).find((r) => r.employeeId === TRADE)!;
    expect(rec.group).toBe('ready-when');
    const proposed = proposeAssignment(enabledForTest(at), MORGAN, rec);
    expect(proposed.ok).toBe(true);
    if (!proposed.ok) return;
    const c = proposed.next.digital.assignments.find((a) => a.employeeId === TRADE)!;
    const anyDecider = ['claire-bennett', 'david-patel', 'elena-marsh', 'ingrid-larsen'];
    const results = anyDecider.map((p) => decideAssignment(proposed.next, p, c.id, 'approve', ''));
    expect(results.every((r) => !r.ok)).toBe(true);
    expect(results.some((r) => !r.ok && /Ready when a system is connected: Customs broker feed/.test(r.reason))).toBe(true);
    // A state that has it approved anyway (an older saved state): the go-live check names it and stays open.
    const forced: SetupState = {
      ...proposed.next,
      digital: { ...proposed.next.digital, assignments: proposed.next.digital.assignments.map((a) => (a.id === c.id ? { ...a, status: 'approved' as const } : a)) },
    };
    const check = goLiveChecks(forced, null).find((x) => x.id === 'digital')!;
    expect(check.status).toBe('open');
    expect(check.detail).toMatch(/Ready when a system is connected: Customs broker feed/);
    const row = firstDayView('home', forced, MORGAN).employees.find((e) => e.id === TRADE);
    expect(row).toMatchObject({ live: false, state: 'Ready when a system is connected: Customs broker feed' });
  });
});

describe('QA item 2: each system a digital employee needs, left out by hand', () => {
  for (const id of ['invoice-intake', 'customs-broker-feed'] as ConnectableSystemId[]) {
    it(`${id} left out: nobody needing it is live on the first day`, () => {
      const { end } = walkWithLeftOut([id]);
      for (const row of firstDayView('home', end, MORGAN).employees) {
        if (row.live) expect(notReadyLine(end, row.id), row.name).toBeNull();
      }
      for (const a of workingAssignments(end)) expect(notReadyLine(end, a.employeeId, a.roleId)).toBeNull();
    });
  }
});
