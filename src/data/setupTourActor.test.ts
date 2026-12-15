import { describe, expect, it } from 'vitest';
import { TOUR_TRACKS } from './mockData';
import {
  approvePolicy,
  decideAccessRequest,
  isSetupTourAction,
  policyChainBlock,
  proposeHolderByHand,
  reviewPolicy,
  reviewPolicyRefusal,
  setGroupKeep,
  startSetup,
  type SetupState,
} from './setupData';
import { openSetupInboxItems } from '../domain/setupInbox';
import { isSetupTourMove } from './setupTourMoves';
import { setupTourStartChoice, setupTourTrackFromState } from './setupTourStart';
import { carryOutSetupTourStep, setupTourCardBody, setupTourFailureLine, setupTourStepDoneFromState, setupTourStepPlan } from './setupTourActor';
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
  // QA 4, item 1: a case step Next carried out is seen done from state as the same actor, so the card is not shown again.
  if (r?.ok && step.inbox?.at === 'case') {
    expect(setupTourStepDoneFromState(state, step, plan.actorId, null, plan.caseAtStart ?? null), `step ${step.stepNumber} done after its move`).not.toBe(false);
  }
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
      // Kiran 14.7: without a Controller the tour cannot pass stage 5 (the policy needs a reviewer
      // and a different approver), so "Continue from stage 6" and later are never offered.
      if (choice.label === 'SG-Finance-Controllers left out' && n > 5) {
        it(`${choice.label}: continue from stage ${n} is not offered, set-up stops at stage 5`, () => {
          expect(toStage(choice, n)).toBeNull();
        });
        continue;
      }
      it(`${choice.label}: continue from stage ${n} reaches a truthful end card`, () => {
        const start = toStage(choice, n);
        expect(start, `continue from stage ${n} is offered`).not.toBeNull();
        if (!start) return;
        const c = setupTourStartChoice(start, base);
        expect(c.kind).toBe('ask');
        if (c.kind !== 'ask' || c.continueIndex === null) return;
        let s = start;
        const seen = new Map<number, number>();
        const cards = new Set<string>();
        let i = c.continueIndex;
        let budget = base.steps.length * 2;
        while (i < base.steps.length && budget-- > 0) {
          seen.set(i, (seen.get(i) ?? 0) + 1);
          const shown = setupTourTrackFromState(base, s);
          const st = shown.steps[i];
          const card = `${i}|${st.title}|${setupTourCardBody(s, st, st.personaId ? setupTourStepPlan(s, st, st.personaId, null) : null)}`;
          expect(cards.has(card), `card ${i + 1} shown twice`).toBe(false);
          cards.add(card);
          expect(card).not.toMatch(/[{}]/);
          s = next(s, shown, i, null);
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

  it('no Controller: the policy steps (24 to 27) are skipped with the gap and how to fill it; filled by hand, Grace Lindqvist reviews and Elena Marsh approves', () => {
    const choice = CHOICES[1];
    let s = startSetup();
    const at = (n: number) => base.steps.findIndex((st) => st.stepNumber === n);
    for (let i = 0; i < at(24); i += 1) s = next(s, setupTourTrackFromState(base, s), i, choice);
    for (const n of [24, 25, 26, 27]) {
      const st = base.steps[at(n)];
      const plan = setupTourStepPlan(s, st, st.personaId!, null);
      expect(plan.skip, `step ${n}`).toBe(true);
      expect(setupTourCardBody(s, st, plan)).toBe(
        "This step expects a Controller. It cannot be carried out in this workspace now. Policy needs a reviewer and a different approver. Nobody holds Controller. Give the Controller role a holder: propose one by hand from the request REQ-GAP-controller in Morgan Ellis's Inbox. The owner of the role approves, and the review then goes to the new holder. Next skips it.",
      );
      s = next(s, setupTourTrackFromState(base, s), at(n), choice);
    }
    expect(s.policy.reviewedById).toBeNull();
    expect(s.policy.approvedById).toBeNull();
    expect(reviewPolicyRefusal(s, 'elena-marsh')).toMatch(/^Policy needs a reviewer and a different approver\. Nobody holds Controller\./);
    // Filled by hand: Morgan proposes Grace Lindqvist, Elena (owner of Controller) approves.
    const proposed = proposeHolderByHand(s, 'morgan-ellis', 'controller', ['grace-lindqvist']);
    if (!proposed.ok) throw new Error(proposed.reason);
    const request = openSetupInboxItems(proposed.next).find((i) => i.kind === 'people' && i.roleId === 'controller')!;
    expect(request.deciderIds).toEqual(['elena-marsh']);
    const approved = decideAccessRequest(proposed.next, request.id, 'elena-marsh', 'approve', '');
    if (!approved.ok) throw new Error(approved.reason);
    s = approved.next;
    expect(policyChainBlock(s)).toBeNull();
    const review = openSetupInboxItems(s).find((i) => i.kind === 'policy')!;
    expect(review.question).toBe('Review approval policy version 1?');
    expect(review.deciderIds).toEqual(['grace-lindqvist']);
    const reviewed = reviewPolicy(s, 'grace-lindqvist');
    if (!reviewed.ok) throw new Error(reviewed.reason);
    const approval = openSetupInboxItems(reviewed.next).find((i) => i.kind === 'policy')!;
    expect(approval.deciderIds).toEqual(['elena-marsh']);
    const done = approvePolicy(reviewed.next, 'elena-marsh');
    if (!done.ok) throw new Error(done.reason);
    expect([done.next.policy.reviewedById, done.next.policy.approvedById]).toEqual(['grace-lindqvist', 'elena-marsh']);
  });
});

// QA 4, item 1: the default set-up tour, replayed as the app drives it. Each card's plan is
// resolved once when it opens; Next carries it out through the real move functions; the step is
// then done from state as that same actor, and the tour moves on. One card per step, one press each.
describe('default set-up tour, as the app drives it (QA 4, item 1)', () => {
  const FORBIDDEN = [/expects/i, /could not/i, /\{/, /skip/i];

  it('78 cards, no card twice, no stand-in, skip or failure text, card text unchanged by its own move', () => {
    let s = startSetup();
    const cards: { index: number; text: string }[] = [];
    let presses = 0;
    let i = 0;
    let budget = base.steps.length * 3;
    while (i < base.steps.length && budget-- > 0) {
      const track = setupTourTrackFromState(base, s);
      const step = track.steps[i];
      const named = step.personaId ?? track.personaId!;
      const plan = setupTourStepPlan(s, step, named, null);
      const text = `${step.title} | ${setupTourCardBody(s, step, plan)}`;
      cards.push({ index: i, text });
      expect(plan.actorId, `step ${step.stepNumber}`).toBe(named);
      presses += 1;
      const before = setupTourStepDoneFromState(s, step, plan.actorId, null);
      if (before !== true) {
        const r = carryOutSetupTourStep(s, step, plan, null);
        if (r?.ok) s = r.next;
      }
      // The card shown after its move, with the same frozen plan, says the same.
      const after = `${step.title} | ${setupTourCardBody(s, step, plan)}`;
      if (step.setupStageId !== 'go-live' && !step.action?.includes('go-live')) expect(after, `step ${step.stepNumber} after its move`).toBe(text);
      // A step Next carries out on a page (a case decision, presses) moves on when the app sees it
      // done from state; any other step moves on with the Next that ran its action.
      if ((step.inbox && step.inbox.at === 'case') || step.uiOps) {
        expect(setupTourStepDoneFromState(s, step, plan.actorId, null, plan.caseAtStart ?? null), `step ${step.stepNumber} done from state`).not.toBe(false);
      }
      i += 1;
    }
    expect(cards).toHaveLength(78);
    expect(presses).toBe(78);
    expect(new Set(cards.map((c) => c.index)).size).toBe(78);
    for (const c of cards) for (const f of FORBIDDEN) expect(c.text, `card ${c.index + 1}`).not.toMatch(f);
    expect(s.goLive.carriedOutById).toBeTruthy();
  });

  it('a plan read again after the move would have named the next decider: the frozen plan does not', () => {
    let s = startSetup();
    const at = base.steps.findIndex((st) => st.stepNumber === 25);
    for (let i = 0; i < at; i += 1) {
      const step = setupTourTrackFromState(base, s).steps[i];
      const plan = setupTourStepPlan(s, step, step.personaId ?? base.personaId!, null);
      const r = carryOutSetupTourStep(s, step, plan, null);
      if (r?.ok) s = r.next;
    }
    const step = base.steps[at];
    const plan = setupTourStepPlan(s, step, step.personaId!, null);
    expect(plan.actorId).toBe('claire-bennett');
    expect(plan.note).toBeNull();
    const r = carryOutSetupTourStep(s, step, plan, null);
    expect(r?.ok).toBe(true);
    if (!r?.ok) return;
    expect(setupTourStepDoneFromState(r.next, step, plan.actorId, null)).toBe(true);
    expect(setupTourCardBody(r.next, step, plan)).not.toMatch(/expects/);
  });

  it('failure lines are plain words: no braces, no internal names', () => {
    for (const w of ['case', 'page', 'time'] as const) {
      const line = setupTourFailureLine(w);
      expect(line).not.toMatch(/[{}"]|choose|setup-|uiOps/);
      expect(line).not.toMatch(/skip/i);
    }
  });
});
