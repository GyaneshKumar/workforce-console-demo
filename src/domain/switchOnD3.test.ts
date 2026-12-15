import { describe, expect, it } from 'vitest';
import { badgeCount, queueFor } from '../access/queue';
import { homeCountsFor, homeDigitalEmployees, homeStages, liveStepsOf } from '../data/cfoData';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getDigitalEmployeeProfile } from '../data/employeeRoster';
import { PEOPLE, POST_CYCLE_CASES, TOUR_TRACKS } from '../data/mockData';
import { countWord, teamDecisionsFor } from '../data/s2pCases';
import { countNeedsAPerson } from '../utils/caseCounts';
import { tourChangesDemo } from '../utils/tourKeys';
import {
  employeeListsFor,
  isLive,
  isSwitchedOn,
  liveProfile,
  SWITCHED_ON_IDS,
  switchedOnIds,
  switchOnMoreDigitalEmployees,
} from './switchOn';

const NOW = '2026-11-17T11:30';
const after = (() => {
  const r = switchOnMoreDigitalEmployees({ cases: POST_CYCLE_CASES, now: NOW });
  if (!r.ok) throw new Error(r.why);
  return r.cases;
})();
const badge = (id: string, cases = POST_CYCLE_CASES) => badgeCount(queueFor({ id }, cases, NOW));

describe('D3: one selector for live status', () => {
  it('reads the three as designed at the opening state and live after the switch', () => {
    for (const id of SWITCHED_ON_IDS) {
      expect(isLive(id, POST_CYCLE_CASES)).toBe(false);
      expect(isLive(id, after)).toBe(true);
      expect(liveProfile(getDigitalEmployeeProfile(id)!, after)).toMatchObject({ state: 'Live', mode: 'proposes-only' });
    }
    expect(isLive('emp-match-assistant', POST_CYCLE_CASES)).toBe(true);
    expect(isLive('emp-requisition-assistant', after)).toBe(false);
    expect(isLive('no-such-employee', after)).toBe(false);
  });

  it('lists 3 live and 5 designed at the opening state, 6 and 2 after the switch', () => {
    expect([employeeListsFor(POST_CYCLE_CASES).live.length, employeeListsFor(POST_CYCLE_CASES).designed.length]).toEqual([3, 5]);
    expect([employeeListsFor(after).live.length, employeeListsFor(after).designed.length]).toEqual([6, 2]);
    expect(employeeListsFor(after).live.filter((e) => SWITCHED_ON_IDS.includes(e.id)).every((e) => e.catalogueStatus === 'live')).toBe(true);
  });

  it('a case numbered S2P-6121 by another action is not mistaken for the switch', () => {
    const other = { ...POST_CYCLE_CASES[0], id: 'S2P-6121', raisedBy: { kind: 'person' as const, id: 'morgan-ellis' } };
    expect(isSwitchedOn([...POST_CYCLE_CASES, other])).toBe(false);
  });

  it('the profile page reads live status as data, isLive(employeeId, cases), with no module-level state', () => {
    // A job card by id is the designed card; the state of the demo is passed in, so Reset needs nothing extra.
    expect(getDigitalEmployeeProfile('emp-payment-assistant')?.state).toBe('Designed');
    expect(liveProfile(getDigitalEmployeeProfile('emp-payment-assistant')!, after).state).toBe('Live');
    expect(liveProfile(getDigitalEmployeeProfile('emp-payment-assistant')!, POST_CYCLE_CASES).state).toBe('Designed');
    const app = readFileSync(join(__dirname, '../App.tsx'), 'utf8');
    expect(app).toMatch(/<EmployeeProfilePage[\s\S]*?live=\{isLive\(selectedEmployeeId, cases\)\}/);
    expect(switchedOnIds(after).length).toBe(3);
  });
});

describe('D3: counts after the switch, derived', () => {
  it('Inbox badges: Leila, Nadia, Owen and Claire rise by one; everybody else is unchanged; Elena stays at 0', () => {
    const rising = ['leila-haddad', 'nadia-reyes', 'owen-carter', 'claire-bennett'];
    for (const p of PEOPLE) {
      expect(badge(p.id, after), p.id).toBe(badge(p.id) + (rising.includes(p.id) ? 1 : 0));
    }
    expect(badge('elena-marsh', after)).toBe(0);
  });

  it('Cases "Needs a person" rises by four', () => {
    expect(countNeedsAPerson(after, 'source-to-pay')).toBe(countNeedsAPerson(POST_CYCLE_CASES, 'source-to-pay') + 4);
  });

  it('the CFO Home headline counts the open decisions with her team, four more than at the opening', () => {
    const elena = { id: 'elena-marsh' };
    const before = teamDecisionsFor(elena, POST_CYCLE_CASES).length;
    expect(teamDecisionsFor(elena, after).length).toBe(before + 4);
    expect(homeCountsFor(elena, after, 'your team').headline).toBe(
      `Nothing needs you right now. ${countWord(before + 4)} decisions are with your team.`,
    );
  });

  it('Order and Pay chips read "Digital employee · proposes only" after the switch, "Manual today" before', () => {
    const chips = (cases: typeof POST_CYCLE_CASES) => {
      const withOthers = homeCountsFor({ id: 'elena-marsh' }, cases, 'your team').withOthers;
      return Object.fromEntries(homeStages(cases, withOthers, PEOPLE).map((s) => [s.name, s.chip]));
    };
    expect(chips(POST_CYCLE_CASES)).toMatchObject({ Order: 'Manual today', Pay: 'Manual today', 'Source and onboard': 'Digital employee' });
    expect(chips(after)).toMatchObject({
      Order: 'Digital employee · proposes only',
      Pay: 'Digital employee · proposes only',
      'Source and onboard': 'Digital employee',
      Invoice: 'Digital employee',
    });
  });

  it('waiting lines add one on Category manager, Buyer, Procurement operations lead and Controller', () => {
    const lines = (cases: typeof POST_CYCLE_CASES) => {
      const withOthers = homeCountsFor({ id: 'elena-marsh' }, cases, 'your team').withOthers;
      return homeStages(cases, withOthers, PEOPLE).flatMap((s) => s.waiting.map((w) => `${s.name}: ${w.text}`));
    };
    const added = lines(after).filter((l) => !lines(POST_CYCLE_CASES).includes(l));
    expect(added).toEqual([
      'Source and onboard: 1 waiting on Category manager',
      'Order: 1 waiting on Buyer',
      'Order: 1 waiting on Procurement operations lead',
      'Pay: 1 waiting on Controller',
    ]);
  });

  it('Home and Flow credit the six steps of the three as live; the Home card lists six digital employees', () => {
    const codes = (cases: typeof POST_CYCLE_CASES) => liveStepsOf(cases).map((s) => s.code);
    expect(codes(after).filter((c) => !codes(POST_CYCLE_CASES).includes(c)).sort()).toEqual(['2.1', '2.6', '3.1', '3.2', '6.1', '6.4']);
    expect(liveStepsOf(after).find((s) => s.code === '3.2')?.secondaryRole).toBe('Buying assistant sends and chases · proposes only');
    expect(homeDigitalEmployees(false, POST_CYCLE_CASES)).toHaveLength(3);
    expect(homeDigitalEmployees(false, after)).toHaveLength(6);
  });
});

describe('D3: the short tour "Three more digital employees" (section 6)', () => {
  const t = TOUR_TRACKS.find((x) => x.id === 'more-digital-employees')!;

  it('has eight steps as Elena Marsh, the Admin presses the switch at step 2, opens S2P-6124 as Claire Bennett, returns to her Inbox, then disables one and shows its request in an Inbox', () => {
    expect(t.personaId).toBe('elena-marsh');
    expect(t.steps.map((s) => s.title)).toEqual([
      'Three live, five designed',
      'Switch three on',
      `${countWord(teamDecisionsFor({ id: 'elena-marsh' }, after).length)} decisions are with your team`,
      "The Controller's Inbox",
      'Prepared by a digital employee, released by a person',
      'Back to her Inbox',
      'Enabled for Norvik',
      'Its work is now a request to a person',
    ]);
    expect(t.steps.map((s) => s.action ?? null)).toEqual([null, 'switch-on', null, null, null, null, 'disable-tour-employee', null]);
    expect(t.steps[1].demoControlsOpen).toBe(true);
    // Access spec 14.1: switching on enables them for Norvik, which only an Admin does.
    expect(t.steps[1].personaId).toBe('morgan-ellis');
    expect(t.steps[6]).toMatchObject({ route: 's2p-employees', personaId: 'morgan-ellis', targetId: 'tour-enable-switch' });
    expect(t.steps[7]).toMatchObject({ route: 'inbox', personaId: 'david-patel', inboxRowId: 'S2P-6106' });
    expect(t.steps[3]).toMatchObject({ route: 'inbox', personaId: 'claire-bennett' });
    expect(t.steps[4]).toMatchObject({ route: 's2p-cases', caseId: 'S2P-6124', personaId: 'claire-bennett' });
    expect(t.steps[5]).toMatchObject({ route: 'inbox', personaId: 'claire-bennett', inboxRowId: 'S2P-6124' });
    expect(tourChangesDemo(t)).toBe(true);
  });
});
