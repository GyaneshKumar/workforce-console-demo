import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TOUR_TRACKS } from './mockData';
import { isSetupTourAction, startSetup, type SetupState } from './setupData';
import { isSetupTourMove, runTourStepAction, tourActionDone, TOUR_DECISION_ACTIONS } from './setupTourMoves';
import { openSetupInboxItems, setupInboxFor } from '../domain/setupInbox';
import type { TourStep, TourTrackConfig } from '../types/console';

// SU-07 (the set-up tour is self-guided) and IN-01 in the tours (every decision passes through
// the decider's Inbox and is made on the case page).

const track = (id: string): TourTrackConfig => {
  const t = TOUR_TRACKS.find((x) => x.id === id);
  if (!t) throw new Error(`missing track ${id}`);
  return t;
};
const setupTrack = track('new-organisation');
const joinerTrack = track('new-person-joins');
const personaOf = (t: TourTrackConfig, i: number) => t.steps[i].personaId ?? t.personaId;
const isSetupStepAction = (a: TourStep['action']): a is Parameters<typeof runTourStepAction>[1] =>
  a !== undefined && (isSetupTourAction(a) || isSetupTourMove(a));

/** The set-up tour on Next only, as the runner does it: each step's action as its person. */
function walk(): SetupState[] {
  let s = startSetup();
  const states: SetupState[] = [];
  setupTrack.steps.forEach((step, i) => {
    states.push(s);
    if (isSetupStepAction(step.action)) {
      const r = runTourStepAction(s, step.action, personaOf(setupTrack, i));
      if (!r.ok) throw new Error(`step ${step.stepNumber} (${step.action}): ${r.reason}`);
      s = r.next;
    }
  });
  states.push(s);
  return states;
}

describe('SU-07: the set-up tours are self-guided', () => {
  it('uses the common overlay with "Do it yourself, or Next" on both set-up tracks, and not on the CFO and admin tours', () => {
    expect(setupTrack.selfGuided).toBe(true);
    expect(joinerTrack.selfGuided).toBe(true);
    expect(track('source-to-pay').selfGuided).toBeUndefined();
    expect(track('admin-workflow').selfGuided).toBeUndefined();
    const overlay = readFileSync(join(__dirname, '../components/TourOverlay.tsx'), 'utf8');
    expect(overlay).toContain('Do it yourself, or');
    expect(overlay).toContain('Leave tour');
  });

  it('notices each action done by hand: not done before its step, done after it', () => {
    const states = walk();
    setupTrack.steps.forEach((step, i) => {
      if (!isSetupStepAction(step.action)) return;
      const who = personaOf(setupTrack, i);
      expect(tourActionDone(states[i], step.action, who), `step ${step.stepNumber} before`).toBe(false);
      // Choosing groups has no end of its own by hand: reading the people (the next step) ends it.
      if (step.action === 'setup-choose-groups') return;
      expect(tourActionDone(states[i + 1], step.action, who), `step ${step.stepNumber} after`).toBe(true);
    });
  });

  it('gives the same states on a second run', () => {
    expect(walk()).toEqual(walk());
  });

  it('points an Inbox step that falls back to a set-up screen at an element that exists', () => {
    const src = ['../pages/setup/SetupDigitalEmployeesPage.tsx'].map((f) => readFileSync(join(__dirname, f), 'utf8')).join('\n');
    for (const step of setupTrack.steps) {
      const f = step.inbox?.fallback;
      if (f) expect(src.includes(`data-tour="${f.targetId}"`), `step ${step.stepNumber}`).toBe(true);
    }
  });
});

describe('IN-01 in the tours: every decision goes through the Inbox and the case page', () => {
  it('writes a decision only on the case page of an Inbox item, opened from the row before it', () => {
    setupTrack.steps.forEach((step, i) => {
      if (!step.action || !TOUR_DECISION_ACTIONS.has(step.action)) return;
      expect(step.inbox?.at, `step ${step.stepNumber} ${step.action}`).toBe('case');
      const before = setupTrack.steps[i - 1];
      expect(before.inbox?.at, `step ${step.stepNumber}: the row comes first`).toBe('inbox');
      expect(before.inbox?.kind).toBe(step.inbox?.kind);
      expect(personaOf(setupTrack, i - 1)).toBe(personaOf(setupTrack, i));
      expect(step.inbox?.ops?.length, `step ${step.stepNumber}: Next chooses and confirms on the page`).toBeGreaterThan(0);
    });
  });

  it('finds each Inbox item in that person\'s Inbox when the tour reaches it, unless the kind is not an Inbox case yet', () => {
    const states = walk();
    setupTrack.steps.forEach((step, i) => {
      const inbox = step.inbox;
      if (!inbox) return;
      const routed = openSetupInboxItems(states[i]).some((x) => x.kind === inbox.kind);
      if (!routed && inbox.fallback) return;
      const mine = setupInboxFor(states[i], personaOf(setupTrack, i));
      const found = mine.some((x) => x.kind === inbox.kind && (inbox.roleId === undefined || x.roleId === inbox.roleId));
      expect(found, `step ${step.stepNumber} ${inbox.kind}`).toBe(true);
    });
  });

  it('decides every item of the kind in an "all" step, so the Inbox is empty of it afterwards', () => {
    const states = walk();
    setupTrack.steps.forEach((step, i) => {
      if (!step.inbox?.all) return;
      const left = setupInboxFor(states[i + 1], personaOf(setupTrack, i)).filter((x) => x.kind === step.inbox?.kind);
      expect(left, `step ${step.stepNumber}`).toEqual([]);
    });
  });

  it('lands on the Inbox whenever the tour switches to a person something is waiting for', () => {
    const states = walk();
    setupTrack.steps.forEach((step, i) => {
      if (i === 0 || personaOf(setupTrack, i) === personaOf(setupTrack, i - 1)) return;
      if (setupInboxFor(states[i], personaOf(setupTrack, i)).length === 0) return;
      expect(step.route, `step ${step.stepNumber}`).toBe('inbox');
    });
  });

  it('covers the four Inbox moments Iris names: mapping, AP lead, Exceptions analyst, go-live sign-off, and the sent-back request', () => {
    const kinds = setupTrack.steps.filter((s) => s.inbox?.at === 'inbox' || s.inbox?.at === 'row').map((s) => `${s.inbox?.kind}:${s.inbox?.roleId ?? ''}`);
    for (const k of ['role-mapping:', 'people:ap-lead', 'agent-assignment:', 'go-live:', 'sent-back:buyer']) expect(kinds, k).toContain(k);
    const goLive = setupTrack.steps.findIndex((s, i) => s.inbox?.kind === 'go-live' && personaOf(setupTrack, i) === 'elena-marsh');
    expect(goLive).toBeGreaterThan(0);
  });

  it('makes the joiner\'s approval with the page\'s own controls, never in state', () => {
    const step = joinerTrack.steps.find((s) => s.action === 'joiner-approve');
    // INT-11: on the case page opened from Owen Carter's Inbox row, not on the People and access card.
    expect(step?.route).toBe('s2p-cases');
    expect(step?.joinerCase).toBe(true);
    const i = joinerTrack.steps.indexOf(step!);
    expect(joinerTrack.steps[i - 1].route).toBe('inbox');
    expect(joinerTrack.steps[i - 1].joinerCase).toBe(true);
    expect(step?.uiOps?.map((o) => Object.keys(o)[0])).toEqual(['click', 'choose', 'confirm']);
  });

  it('runs a step\'s action from the runner only after the Inbox path was ruled out', () => {
    const app = readFileSync(join(__dirname, '../App.tsx'), 'utf8');
    const handler = app.slice(app.indexOf('const handleTourStepChange'), app.indexOf('// SU-07: the tour notices a step done by hand'));
    // Self-guided steps with an Inbox item or page controls go to tourDecide / tourPress first.
    expect(handler.indexOf('void tourDecide(leaving)')).toBeGreaterThan(0);
    expect(handler.indexOf('void tourDecide(leaving)')).toBeLessThan(handler.indexOf('runTourAction(leaving.action'));
    expect(handler.indexOf('void tourPress(leaving)')).toBeLessThan(handler.indexOf('runTourAction(leaving.action'));
    const decide = app.slice(app.indexOf('const tourDecide = async'), app.indexOf('const findOpen ='));
    // In tourDecide the action runs only where there is no item to open (or the kind is not routed yet).
    const guard = decide.indexOf("if (inbox.at === 'row' || !item || tourUsesFallback(step))");
    expect(guard).toBeGreaterThan(0);
    expect(decide.indexOf('runTourAction(')).toBeGreaterThan(guard);
    expect(decide.indexOf('runTourAction(')).toBeLessThan(decide.indexOf('tourBusyRef.current = true'));
    // INT-11: and never a decision action: with no Inbox item to open, Next only moves on.
    expect(decide).toMatch(/if \(step\.action && !TOUR_DECISION_ACTIONS\.has\(step\.action\)\) runTourAction\(step\.action, step\)/);
    expect(app).not.toMatch(/runSetupTourMove\(setup, 'setup-(approve|sign|accept|resume|stop|carry|first|observe|decide|confirm|send-back)/);
  });
});
