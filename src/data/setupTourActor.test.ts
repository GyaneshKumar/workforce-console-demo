import { describe, expect, it } from 'vitest';
import { TOUR_TRACKS } from './mockData';
import { isSetupTourAction, setGroupKeep, startSetup, type SetupState } from './setupData';
import { isSetupTourMove } from './setupTourMoves';
import { setupTourStartChoice, setupTourTrackFromState } from './setupTourStart';
import { carryOutSetupTourStep, setupTourStepPlan } from './setupTourActor';
import { connectSystems } from './setup/setupStory.testkit';
import type { TourStep, TourTrackConfig } from '../types/console';

// QA no-holder 3, tour stuck: from "Continue from stage N", for each state where a choice made by
// hand removed a holder or a system, the tour's moves reach the end card: no step waits forever,
// none repeats, and the end card says truthfully whether the organisation is live.

const base = TOUR_TRACKS.find((t) => t.id === 'new-organisation')!;
type Choice = { label: string; apply: (s: SetupState, step: TourStep) => SetupState };

const leaveGroup = (group: string): Choice => ({
  label: `${group} left out`,
  apply: (s) => (s.stage === 1 ? setGroupKeep(s, group, false) : s),
});
const CHOICES: Choice[] = [
  leaveGroup('SG-Finance-CFO'),
  leaveGroup('SG-Finance-Controllers'),
  leaveGroup('SG-AP-Leads'),
  { label: 'customs broker feed left out', apply: (s, step) => (step.action === 'setup-test-erp' ? connectSystems(s, ['customs-broker-feed']) : s) },
];

/** One Next on step `i`, as the app does it: the actor read from the workspace, or a skip. */
function next(s: SetupState, track: TourTrackConfig, i: number, choice: Choice | null): SetupState {
  const step = track.steps[i];
  let state = choice ? choice.apply(s, step) : s;
  if (choice && step.action === 'setup-test-erp' && state !== s) return state;
  const a = step.action;
  if (!a || !(isSetupTourAction(a) || isSetupTourMove(a))) return state;
  const plan = setupTourStepPlan(state, step, step.personaId ?? track.personaId!, null);
  if (plan.skip) {
    expect(plan.note, `step ${step.stepNumber}`).toMatch(/^This step expects .+\. .+ Next skips it\.$/);
    return state;
  }
  if (plan.standIn) expect(plan.note, `step ${step.stepNumber}`).toMatch(/Next carries it out as /);
  const r = carryOutSetupTourStep(state, step, plan, null);
  if (r?.ok) state = r.next;
  return state;
}

/** Set-up driven by the tour until "Continue from stage N" is offered. */
function toStage(choice: Choice, n: number): SetupState | null {
  let s = startSetup();
  for (let i = 0; i < base.steps.length; i += 1) {
    const c = setupTourStartChoice(s, base);
    if (c.kind === 'ask' && c.continueStage === n) return s;
    s = next(s, setupTourTrackFromState(base, s), i, choice);
  }
  return null;
}

describe('set-up tour from "Continue from stage N" with a holder or system left out (tour stuck)', () => {
  for (const choice of CHOICES) {
    for (let n = 2; n <= 8; n += 1) {
      it(`${choice.label}: continue from stage ${n} reaches a truthful end card`, () => {
        const start = toStage(choice, n);
        expect(start, `continue from stage ${n} is offered`).not.toBeNull();
        if (!start) return;
        const c = setupTourStartChoice(start, base);
        expect(c.kind).toBe('ask');
        if (c.kind !== 'ask' || c.continueIndex === null) return;
        let s = start;
        const seen = new Map<number, number>();
        let i = c.continueIndex;
        let budget = base.steps.length * 2;
        while (i < base.steps.length && budget-- > 0) {
          seen.set(i, (seen.get(i) ?? 0) + 1);
          s = next(s, setupTourTrackFromState(base, s), i, null);
          i += 1;
        }
        expect(i, 'terminates within the step budget').toBe(base.steps.length);
        for (const [k, count] of seen) expect(count, `card ${k + 1}`).toBe(1);
        const end = setupTourTrackFromState(base, s);
        if (s.goLive.carriedOutById) {
          expect(end.completionTitle).not.toMatch(/not live yet/);
        } else {
          expect(end.completionTitle).toMatch(/not live yet/);
          expect(end.completionBody).toMatch(/Go-live is blocked: \d+ checks? (is|are) open|Go-live has not been carried out yet/);
        }
      });
    }
  }

  it('no Controller: the review (step 25) goes to Elena Marsh as stand-in, and step 27 is carried out as her', () => {
    const choice = CHOICES[1];
    let s = startSetup();
    const at = (n: number) => base.steps.findIndex((st) => st.stepNumber === n);
    for (let i = 0; i < at(25); i += 1) s = next(s, setupTourTrackFromState(base, s), i, choice);
    const plan = setupTourStepPlan(s, base.steps[at(25)], base.steps[at(25)].personaId!, null);
    expect(plan.actorId).toBe('elena-marsh');
    expect(plan.note).toMatch(/^This step expects a Controller\. Nobody holds that role, so the case went to the .+, Elena Marsh\. Next carries it out as Elena Marsh\.$/);
    for (let i = at(25); i <= at(27); i += 1) s = next(s, setupTourTrackFromState(base, s), i, choice);
    expect(s.policy.approvedById).toBe('elena-marsh');
  });
});
