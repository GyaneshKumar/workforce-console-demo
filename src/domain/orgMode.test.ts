import { describe, expect, it } from 'vitest';
import { LOG_ENTRIES_BASE, PEOPLE, POST_CYCLE_CASES } from '../data/mockData';
import { SETUP_INITIAL, setupSignInIds, startSetup } from '../data/setupData';
import { withStoryMapping, MORGAN, ELENA } from '../data/setup/setupStory.testkit';
import { DAY_ZERO_PAGES, dayZeroLogEntries, dayZeroView, orgModeOf } from './orgMode';

/** Everything a day-zero page shows, as one string. */
const rendered = (v: ReturnType<typeof dayZeroView>) =>
  [v.dateLabel, v.title, v.status, v.empty, v.createdIn.label, ...v.people.map((p) => `${p.name} ${p.line}`)].join('\n');

describe('org mode: a new organisation reads only the set-up state', () => {
  it('is the daily story after Reset demo and a new organisation once set-up starts, until go-live', () => {
    expect(orgModeOf(SETUP_INITIAL).mode).toBe('daily-story');
    expect(orgModeOf(startSetup()).mode).toBe('new-organisation');
    const live = { ...startSetup(), goLive: { ...startSetup().goLive, carriedOutById: 'claire-bennett' } };
    expect(orgModeOf(live).mode).toBe('daily-story');
  });

  const caseIds = POST_CYCLE_CASES.map((c) => c.id);

  for (const state of [startSetup(), { ...withStoryMapping(startSetup()), stage: 1 }]) {
    // Only people who hold a set-up account exist; every other seeded person belongs to the daily story.
    const accountIds = new Set(setupSignInIds(state) ?? []);
    const storyPeople = PEOPLE.filter((p) => !accountIds.has(p.id)).map((p) => p.name);
    for (const page of DAY_ZERO_PAGES) {
      for (const viewer of [MORGAN, ELENA]) {
        it(`${page} as ${viewer} at stage ${state.stage} shows no seeded person, case or November date`, () => {
          const text = rendered(dayZeroView(page, state, viewer));
          for (const name of storyPeople) expect(text).not.toContain(name);
          for (const id of caseIds) expect(text).not.toContain(id);
          expect(text).not.toMatch(/S2P-\d+/);
          expect(text).not.toMatch(/Nov(ember)?\b/);
          expect(text).not.toMatch(/\d+ live digital employees?/);
          // QA: one set-up clock, which moves forward as stages are approved.
          expect(text).toContain(state.stage === 0 ? 'Monday 1 June' : 'Tuesday 2 June');
        });
      }
    }
  }

  it('Logs show only what set-up wrote, never the seeded daily story', () => {
    const seeded = new Set(LOG_ENTRIES_BASE.map((e) => e.id));
    const setupEntry = { id: 'log-setup-1' };
    expect(dayZeroLogEntries([...LOG_ENTRIES_BASE, setupEntry, { id: 'log-demo-reset-1' }], seeded)).toEqual([setupEntry]);
  });
});
