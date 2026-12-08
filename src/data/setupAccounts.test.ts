import { describe, expect, it } from 'vitest';
import { canOpenRoute } from '../access/screens';
import { isSetupTourMove, runTourStepAction } from './setupTourMoves';
import { PEOPLE, TOUR_TRACKS } from './mockData';
import {
  isSetupTourAction,
  runSetupTourAction,
  SETUP_STAGES,
  setupPersonLine,
  setupSignInIds,
  SetupState,
  startSetup,
  whoActs,
} from './setupData';

// K13 (Kiran 9.2) and SU-02: who exists at each point of set-up, and the computed "done by".

const track = TOUR_TRACKS.find((t) => t.id === 'new-organisation');
if (!track) throw new Error('missing onboarding track');

/** The state after the tour has approved `stages` stages, walked as Next does. */
function atStage(stages: number): SetupState {
  let s = startSetup();
  for (const step of track!.steps) {
    if (s.stage >= stages) break;
    if (step.action && (isSetupTourAction(step.action) || isSetupTourMove(step.action))) {
      const r = runTourStepAction(s, step.action, step.personaId ?? track!.personaId);
      if (r.ok) s = r.next;
    }
  }
  expect(s.stage).toBe(stages);
  return s;
}

const allText = (s: SetupState) =>
  SETUP_STAGES.map((stage) => {
    const w = whoActs(s, stage.id);
    return `${w.doneBy} ${w.approvedBy}`;
  }).join(' | ');

describe('K13: who can sign in during set-up', () => {
  it('offers only the first administrator and the sponsor at stage 0 and 1', () => {
    expect(setupSignInIds(startSetup())).toEqual(['morgan-ellis', 'elena-marsh']);
    expect(setupSignInIds(atStage(1))).toEqual(['morgan-ellis', 'elena-marsh']);
  });

  it('adds the role owners named in stage 2 when it is approved, and nobody else', () => {
    const ids = setupSignInIds(atStage(2));
    expect(ids).toEqual(['morgan-ellis', 'elena-marsh', 'claire-bennett', 'owen-carter']);
    expect(ids).not.toContain('sam-okafor');
    expect(ids).not.toContain('david-patel');
  });

  it('adds the people confirmed in stage 6 when it is approved', () => {
    expect(setupSignInIds(atStage(5))).not.toContain('david-patel');
    const ids = setupSignInIds(atStage(6)) ?? [];
    expect(ids).toContain('david-patel');
    for (const id of ids) expect(PEOPLE.some((p) => p.id === id), id).toBe(true);
  });

  it('offers everyone outside set-up, and after go-live of a new organisation only the people set-up confirmed', () => {
    expect(setupSignInIds({ ...startSetup(), running: false })).toBeNull();
    const live = { ...startSetup(), stage: SETUP_STAGES.length };
    expect(setupSignInIds(live)).toEqual(live.accounts.map((a) => a.personId));
  });

  it('describes the invitation accounts by what they may do until a role is mapped', () => {
    const s = startSetup();
    expect(setupPersonLine(s, 'morgan-ellis')).toBe('First administrator · configures, approves nothing');
    expect(setupPersonLine(s, 'elena-marsh')).toBe('Sponsor · approves set-up steps, holds no role yet');
    expect(setupPersonLine(atStage(2), 'elena-marsh')).toBeNull();
  });
});

describe('K13, SU-02: "done by" is computed', () => {
  it('names only the two accounts before stage 2, and says when everyone else is named', () => {
    const s = startSetup();
    expect(whoActs(s, 'directory')).toMatchObject({ doneBy: 'Morgan Ellis · first administrator', exists: true });
    expect(whoActs(s, 'roles-and-scope')).toMatchObject({
      doneBy: 'Morgan Ellis · first administrator',
      approvedBy: 'Elena Marsh · sponsor',
      exists: true,
    });
    expect(whoActs(s, 'data-in-step')).toMatchObject({
      approvedBy: 'the holder of the Controller role (named in stage 2)',
      exists: false,
    });
    expect(whoActs(s, 'people').approvedBy).toBe('the owner of each role (named in stage 2)');
    const text = allText(s);
    for (const name of PEOPLE.filter((p) => !['morgan-ellis', 'elena-marsh'].includes(p.id)).map((p) => p.name)) {
      expect(text).not.toContain(name);
    }
    expect(text).not.toContain('CFO');
  });

  it('fills in the role owners from the role data once stage 2 is approved', () => {
    const s = atStage(2);
    expect(whoActs(s, 'data-in-step')).toMatchObject({ approvedBy: 'Claire Bennett · Controller', exists: true });
    expect(whoActs(s, 'process-and-policy').approvedBy).toBe('Claire Bennett · Controller; Elena Marsh · CFO');
    expect(whoActs(s, 'go-live').approvedBy).toBe('Claire Bennett · Controller and Elena Marsh · CFO');
    expect(allText(s)).not.toContain('named in stage 2');
  });
});

describe('K18: Organisation in the left pane', () => {
  it('is listed for the first administrator, the sponsor, role owners and the Auditor, not for every person', () => {
    for (const id of ['morgan-ellis', 'elena-marsh', 'claire-bennett', 'owen-carter', 'ingrid-larsen']) {
      expect(canOpenRoute({ id }, 'setup').allowed, id).toBe(true);
    }
    expect(canOpenRoute({ id: 'nadia-reyes' }, 'setup').allowed).toBe(false);
  });
});
