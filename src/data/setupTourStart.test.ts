import { describe, expect, it } from 'vitest';
import { TOUR_TRACKS } from './mockData';
import { isSetupTourAction, keptGroups, setGroupKeep, startSetup, type SetupState } from './setupData';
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
  });
});
