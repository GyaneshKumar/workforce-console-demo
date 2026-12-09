import { enabledForTest } from './setup/enablement.testkit';
import { describe, expect, it } from 'vitest';
import { TOUR_TRACKS } from './mockData';
import {
  FIRST_DAY_CASE,
  byHandCandidates,
  decideAccessRequest,
  decideAssignment,
  declineRecommendation,
  firstCycleFigures,
  goLiveChecks,
  isSetupTourAction,
  keptGroups,
  lateRecommendations,
  proposeAssignment,
  proposeHolderByHand,
  setGroupKeep,
  startSetup,
  type SetupState,
} from './setupData';
import { openSetupInboxItems } from '../domain/setupInbox';
import { isSetupTourMove, runTourStepAction } from './setupTourMoves';
import { setupHasProgress, setupTourStartChoice, setupTourTrackFromState } from './setupTourStart';

// QA no-holder 3, item 1: starting the set-up tour never changes set-up state until the person
// chooses, at every stage, with the default mapping and with a role left without a holder.

const track = TOUR_TRACKS.find((t) => t.id === 'new-organisation')!;

/** Every state the tour's own moves pass through, with `leaveOut` left out by hand at stage 1. */
function statesAlongTheTour(leaveOut: string | null): SetupState[] {
  let s = startSetup();
  const seen: SetupState[] = [s];
  for (const step of track.steps) {
    if (!step.action || !(isSetupTourAction(step.action) || isSetupTourMove(step.action))) continue;
    if (leaveOut && s.stage === 1 && s.groups[leaveOut]?.keep !== false) s = setGroupKeep(s, leaveOut, false);
    const r = runTourStepAction(s, step.action, step.personaId ?? track.personaId);
    if (r.ok) {
      s = r.next;
      seen.push(s);
    }
  }
  return seen;
}

describe('starting the set-up tour asks first whenever set-up has progress (QA no-holder 3, item 1)', () => {
  for (const leaveOut of [null, 'SG-AP-Leads', 'SG-Finance-Controllers', 'SG-Finance-CFO']) {
    it(`${leaveOut ? `${leaveOut} left out` : 'default mapping'}: every stage asks, and asking changes nothing`, () => {
      const states = statesAlongTheTour(leaveOut);
      const stages = new Set<number>();
      for (const s of states) {
        const before = JSON.stringify(s);
        const choice = setupTourStartChoice(s, track);
        expect(JSON.stringify(s)).toBe(before);
        if (!setupHasProgress(s)) {
          expect(choice.kind).toBe('start');
          continue;
        }
        stages.add(s.stage);
        expect(choice.kind, `stage ${s.stage}`).toBe('ask');
        // Before go-live, the tour can always continue from where set-up stands.
        if (choice.kind === 'ask' && !s.goLive.carriedOutById) {
          expect(choice.continueIndex, `stage ${s.stage}`).not.toBeNull();
          expect(choice.continueStage).toBe(Math.min(s.stage + 1, 8));
        }
        // The group left out by hand stays left out, whatever the tour did.
        if (leaveOut && s.stage >= 1) expect(keptGroups(s).some((g) => g.id === leaveOut), `stage ${s.stage}`).toBe(false);
      }
      // Without a Controller the tour's own moves stop at stage 3 (SYS-0001 waits on the sponsor's Inbox).
      const reached = leaveOut === 'SG-Finance-Controllers' ? [1, 2] : [1, 2, 3, 4, 5, 6, 7];
      for (const stage of reached) expect(stages.has(stage), `stage ${stage} reached`).toBe(true);
    });
  }
});

describe('the set-up tour from go-live onward reads from state (QA no-holder 3, item 4)', () => {
  it('before go-live is carried out, the closing card and the first-day cards say what blocks it', () => {
    for (const s of statesAlongTheTour('SG-AP-Leads')) {
      if (s.goLive.carriedOutById || !s.running) continue;
      const shown = setupTourTrackFromState(track, s);
      expect(shown.completionTitle).not.toMatch(/is live for/);
      expect(shown.completionBody).not.toMatch(/signed live by two people/);
      const carry = shown.steps.findIndex((st) => st.action === 'setup-carry-out-go-live');
      for (const st of shown.steps.slice(carry + 1)) expect(st.body).toMatch(/^Go-live (is blocked|has not been carried out)/);
    }
  });
  it("once live, the closing card is the track's own", () => {
    const live = statesAlongTheTour(null).at(-1)!;
    expect(live.goLive.carriedOutById).toBeTruthy();
    expect(setupTourTrackFromState(track, live).completionTitle).toBe(track.completionTitle);
    // QA 4, item 2: the last card itself says the organisation is live.
    const last = setupTourTrackFromState(track, live).steps.at(-1)!;
    expect(last.body).toMatch(/Norvik Technologies is live for Invoice/);
    const notLive = statesAlongTheTour('SG-AP-Leads').at(-1)!;
    const blockedLast = setupTourTrackFromState(track, notLive).steps.at(-1)!;
    expect(blockedLast.title).toBe('Not live yet');
    expect(blockedLast.body).not.toMatch(/is live for/);
  });
});

describe('a role filled after Digital employees closed (QA no-holder 3, item 2)', () => {
  it('the go-live checklist shows the recommended digital employee not assigned, and it can be proposed and approved from there', () => {
    let s = statesAlongTheTour('SG-AP-Leads').at(-1)!;
    expect(s.stage).toBeGreaterThanOrEqual(7);
    expect(lateRecommendations(s)).toEqual([]);
    const candidate = byHandCandidates(s).find((c) => c.personId === 'david-patel')!;
    const proposed = proposeHolderByHand(s, 'morgan-ellis', 'ap-lead', [candidate.key]);
    expect(proposed.ok).toBe(true);
    if (!proposed.ok) return;
    s = proposed.next;
    const req = openSetupInboxItems(s).find((x) => x.kind === 'people' && x.roleId === 'ap-lead')!;
    const approved = decideAccessRequest(s, req.id, req.deciderIds[0], 'approve', '');
    expect(approved.ok).toBe(true);
    if (!approved.ok) return;
    s = approved.next;
    const late = lateRecommendations(s);
    expect(late.map((r) => r.name)).toContain('Exceptions analyst');
    const digital = goLiveChecks(s, null).find((c) => c.id === 'digital')!;
    expect(digital.status).toBe('open');
    expect(digital.detail).toContain('Exceptions analyst is not assigned: propose it');
    const r = late.find((x) => x.name === 'Exceptions analyst')!;
    const p = proposeAssignment(enabledForTest(s), 'morgan-ellis', { employeeId: r.employeeId, roleId: r.roleId });
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    s = p.next;
    const item = openSetupInboxItems(s).find((x) => x.kind === 'agent-assignment' && x.roleId === r.roleId)!;
    const d = decideAssignment(s, item.deciderIds[0], item.id, 'approve', '');
    expect(d.ok).toBe(true);
    if (!d.ok) return;
    expect(lateRecommendations(d.next)).toEqual([]);
  });

  it("QA 4, item 3, QA's exact state: David Patel approved as AP lead by hand at stage 8; the Exceptions analyst is listed with Propose it and Not now, and go-live is not ready", () => {
    let s = statesAlongTheTour('SG-AP-Leads').at(-1)!;
    const candidate = byHandCandidates(s).find((c) => c.personId === 'david-patel')!;
    const proposed = proposeHolderByHand(s, 'morgan-ellis', 'ap-lead', [candidate.key]);
    if (!proposed.ok) throw new Error(proposed.reason);
    const req = openSetupInboxItems(proposed.next).find((x) => x.kind === 'people' && x.roleId === 'ap-lead')!;
    const approved = decideAccessRequest(proposed.next, req.id, req.deciderIds[0], 'approve', '');
    if (!approved.ok) throw new Error(approved.reason);
    s = approved.next;
    // Nothing about who held which role when stage 7 closed is read: a state saved by an earlier build counts the same.
    const digital = goLiveChecks(s, null).find((c) => c.id === 'digital')!;
    expect(digital.status).toBe('open');
    expect(digital.detail).toContain('Exceptions analyst is not assigned: propose it');
    expect(goLiveChecks(s, null).every((c) => c.status === 'passed')).toBe(false);
    const r = lateRecommendations(s).find((x) => x.name === 'Exceptions analyst')!;
    // "Not now" needs a reason; with one it is logged and the check passes for this digital employee.
    expect(declineRecommendation(s, 'morgan-ellis', r, '  ').ok).toBe(false);
    const aside = declineRecommendation(s, 'morgan-ellis', r, 'Start with trade compliance only');
    if (!aside.ok) throw new Error(aside.reason);
    expect(aside.log.event).toContain('Reason: Start with trade compliance only');
    expect(lateRecommendations(aside.next)).toEqual([]);
    const after = goLiveChecks(aside.next, null).find((c) => c.id === 'digital')!;
    expect(after.status).toBe('passed');
    expect(after.detail).toContain('Exceptions analyst set aside ("Not now"): Start with trade compliance only');
  });

  it('in the default run no recommended digital employee is ever listed as not assigned', () => {
    for (const s of statesAlongTheTour(null)) expect(lateRecommendations(s)).toEqual([]);
  });

  it('on the first day with no digital employee checking exceptions, every invoice read is accounted for', () => {
    const s = statesAlongTheTour(null).at(-1)!;
    const without = { ...s, digital: { ...s.digital, assignments: s.digital.assignments.filter((a) => a.employeeId !== FIRST_DAY_CASE.employeeId) } };
    const f = Object.fromEntries(firstCycleFigures(without).map((x) => [x.label, x.value]));
    if (!s.goLive.firstCycleRan) return;
    // 14.2: 33 matched plus 8 that did not match, left in the ERP worklist; no case is raised.
    expect(Number(f['Matched in the ERP']) + Number(f["In the AP team's ERP worklist"])).toBe(f['Invoices read']);
    expect(f['Cases raised for a person']).toBe(0);
  });
});
