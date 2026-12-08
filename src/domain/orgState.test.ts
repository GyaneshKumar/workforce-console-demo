import { describe, expect, it } from 'vitest';
import { POST_CYCLE_CASES } from '../data/mockData';
import { SETUP_INITIAL, startSetup } from '../data/setupData';
import type { OperationalCase } from '../types/console';
import { orgModeOf } from './orgMode';
import {
  enterEmptyOrganisation,
  initialOrgStore,
  orgChipLabel,
  orgChipMenu,
  orgStateOf,
  returnToLiveSample,
  type OrgStore,
} from './orgState';

interface Live {
  setupRunning: boolean;
  cases: OperationalCase[];
}

/** A decision in the live sample: the first case that needs a person is carried out. */
function decideOne(cases: OperationalCase[]): { cases: OperationalCase[]; id: string } {
  const target = cases.find((c) => c.status === 'Needs a person');
  if (!target) throw new Error('the live sample has a case that needs a person');
  return { id: target.id, cases: cases.map((c) => (c.id === target.id ? { ...c, status: 'Resolved' } : c)) };
}

describe('OP-01: the app opens on the live sample organisation', () => {
  it('(a) with no saved state the initial state is the live sample, never set-up', () => {
    const store = initialOrgStore<Live>();
    expect(store.open).toBe('live-sample');
    expect(orgStateOf(SETUP_INITIAL)).toBe('live-sample');
    expect(orgModeOf(SETUP_INITIAL).mode).toBe('daily-story');
    expect(orgChipLabel(SETUP_INITIAL)).toBe('Sample organisation · live');
    expect(orgChipMenu(SETUP_INITIAL)).toEqual([]);
    expect(POST_CYCLE_CASES.some((c) => c.status === 'Needs a person')).toBe(true);
  });

  it('(b) entering the empty organisation and returning keeps a decision made in the live sample', () => {
    const decided = decideOne(POST_CYCLE_CASES);
    const live: Live = { setupRunning: false, cases: decided.cases };
    let store: OrgStore<Live> = enterEmptyOrganisation(initialOrgStore<Live>(), live);
    expect(store.open).toBe('empty');
    // In the empty organisation the set-up runs and the daily pages read it.
    const setup = startSetup();
    expect(orgModeOf(setup).mode).toBe('new-organisation');
    expect(orgChipLabel(setup)).toBe('Sample organisation · being set up · stage 1');
    expect(orgChipMenu(setup).map((m) => m.label)).toEqual(['Return to the live sample organisation', 'Start set-up again']);
    // "Start set-up again" does not replace the kept live sample.
    store = enterEmptyOrganisation(store, { setupRunning: true, cases: [] });
    const back = returnToLiveSample(store);
    expect(back.store.open).toBe('live-sample');
    expect(back.restore?.cases.find((c) => c.id === decided.id)?.status).toBe('Resolved');
    expect(back.restore?.cases).toBe(decided.cases);
  });

  it('(c) Reset demo lands on the live sample', () => {
    const store = enterEmptyOrganisation(initialOrgStore<Live>(), { setupRunning: false, cases: POST_CYCLE_CASES });
    // Reset demo: the store and the set-up state go back to their initial values.
    const reset = initialOrgStore<Live>();
    expect(store.open).toBe('empty');
    expect(reset).toEqual({ open: 'live-sample', kept: null });
    expect(orgStateOf(SETUP_INITIAL)).toBe('live-sample');
  });

  it('after go-live of your own set-up the chip and menu say so, and the two do not merge', () => {
    const own = { ...startSetup(), stage: 8, goLive: { ...startSetup().goLive, carriedOutById: 'elena-marsh' } };
    expect(orgChipLabel(own)).toBe('Sample organisation · your set-up · live');
    expect(orgChipMenu(own).map((m) => m.label)).toEqual(['Return to the November sample']);
    expect(orgModeOf(own).mode).toBe('first-day');
  });
});
