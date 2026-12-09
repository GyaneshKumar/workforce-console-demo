import { enabledForTest } from '../data/setup/enablement.testkit';
import { describe, expect, it } from 'vitest';
import { LOG_ENTRIES_BASE, PEOPLE, POST_CYCLE_CASES } from '../data/mockData';
import {
  acceptGap,
  accessRequestDeciderRoleId,
  accessRequestId,
  accessRequestRoleIds,
  approveScreening,
  carryOutGoLive,
  firstCycleFigures,
  firstDayCaseRecords,
  firstDayDecisionsFor,
  completeDigitalStage,
  declineRecommendation,
  lateRecommendations,
  completePeopleStage,
  decideAccessRequest,
  decideAssignment,
  goLiveRoleGaps,
  proposeAssignment,
  runDryRun,
  runFirstCycle,
  runStopTest,
  passFirstMonthEnd,
  requestTimerText,
  setupEscalation,
  setupRoleHolderIds,
  FIRST_DAY_LABEL,
  FIRST_DAY_LOG_DAY,
  GO_LIVE_STARTS,
  sendAccessRequests,
  sendScreeningRequest,
  SETUP_INITIAL,
  setupRecommendations,
  setupSignInIds,
  signGoLive,
  startSetup,
  type SetupState,
  type SetupStep,
} from '../data/setupData';
import { withStoryMapping, MORGAN, ELENA } from '../data/setup/setupStory.testkit';
import { DAY_ZERO_PAGES, dayZeroLogEntries, dayZeroView, firstDayView, firstDayWaitingCount, orgModeOf } from './orgMode';
import { welcomePerson } from '../data/setup/welcome';
import { casesInView } from '../utils/casesInView';
import { queueFor } from '../access/queue';
import { workspacePillLabel } from '../workspace/workspace';
import { ROLES_BY_ID } from '../data/access/roles';
import { openSetupInboxItems, setupInboxFor } from './setupInbox';

/** Everything a day-zero page shows, as one string. */
const rendered = (v: ReturnType<typeof dayZeroView>) =>
  [v.dateLabel, v.title, v.status, v.empty, v.createdIn.label, ...v.people.map((p) => `${p.name} ${p.line}`)].join('\n');

describe('org mode: a new organisation reads only the set-up state', () => {
  it('is the daily story after Reset demo and a new organisation once set-up starts, until go-live', () => {
    expect(orgModeOf(SETUP_INITIAL).mode).toBe('daily-story');
    expect(orgModeOf(startSetup()).mode).toBe('new-organisation');
    const live = { ...startSetup(), goLive: { ...startSetup().goLive, carriedOutById: 'claire-bennett' } };
    // Blocker: after go-live of a new organisation, the first day; never the daily story.
    expect(orgModeOf(live).mode).toBe('first-day');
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

const ok = (step: SetupStep): SetupState => {
  if (!step.ok) throw new Error(step.reason);
  return step.next;
};
const holders: Record<string, string> = { controller: 'claire-bennett', cfo: 'elena-marsh', 'procurement-operations-lead': 'owen-carter' };

/** A new organisation walked to go-live with one digital employee (the Exceptions analyst) assigned, then carried out. */
function liveNewOrganisation(): SetupState {
  const s0 = withStoryMapping(startSetup());
  let s: SetupState = {
    ...s0,
    stage: 5,
    roles: { ...s0.roles, mapping: 'approved', mappingApprovedById: 'elena-marsh' },
    systems: { erpTest: { source: 'simulated', counts: { suppliers: 86, purchaseOrders: 214, receipts: 190, bills: 208 }, note: null } },
    data: { snapshotAgreedById: 'claire-bennett' },
    policy: { loadedById: MORGAN, reviewedById: 'claire-bennett', approvedById: 'elena-marsh' },
  };
  s = ok(sendAccessRequests(s, MORGAN));
  for (const roleId of accessRequestRoleIds(s)) s = ok(decideAccessRequest(s, accessRequestId(s, roleId), holders[accessRequestDeciderRoleId(roleId)], 'approve', ''));
  s = ok(completePeopleStage(s));
  const screening = sendScreeningRequest(s, MORGAN);
  s = ok(approveScreening(screening.ok ? screening.next : s, 'claire-bennett'));
  const rec = setupRecommendations(s).find((r) => r.employeeId === 'emp-match-assistant');
  if (!rec) throw new Error('no recommendation');
  s = ok(proposeAssignment(enabledForTest(s), MORGAN, rec));
  s = ok(decideAssignment(s, 'claire-bennett', s.digital.assignments[0].id, 'approve', ''));
  s = ok(completeDigitalStage(s));
  // QA 4, item 3: this fixture assigns one digital employee only; any other recommended for Invoice is set aside with "Not now".
  for (const r of lateRecommendations(s)) s = ok(declineRecommendation(s, MORGAN, r, 'One digital employee for the first stage'));
  s = ok(runDryRun(s, MORGAN));
  s = ok(runStopTest(s, 'elena-marsh'));
  s = ok(runStopTest(s, 'claire-bennett'));
  for (const roleId of goLiveRoleGaps(s)) s = ok(acceptGap(s, 'elena-marsh', roleId, 'Capture stays in the ERP'));
  s = ok(signGoLive(s, 'claire-bennett', null));
  s = ok(signGoLive(s, 'elena-marsh', null));
  return ok(carryOutGoLive(s, MORGAN));
}

describe('org mode: after go-live a new organisation shows the first day, never the daily story', () => {
  const live = liveNewOrganisation();
  const states = [live, ok(runFirstCycle(live))];
  const seededCaseIds = POST_CYCLE_CASES.map((c) => c.id);

  it('is the first day after go-live, with the same people set-up confirmed', () => {
    for (const s of states) {
      expect(orgModeOf(s).mode).toBe('first-day');
      expect(setupSignInIds(s)).toEqual(s.accounts.map((a) => a.personId));
    }
  });

  for (const [i, s] of states.entries()) {
    const confirmed = new Set(s.accounts.map((a) => a.personId));
    const notConfirmed = PEOPLE.filter((p) => !confirmed.has(p.id)).map((p) => p.name);
    for (const page of DAY_ZERO_PAGES) {
      it(`${page} ${i === 0 ? 'before' : 'after'} the first cycle holds only what set-up created and what happened since go-live`, () => {
        const v = firstDayView(page, s, MORGAN);
        const text = JSON.stringify(v);
        for (const name of notConfirmed) expect(text).not.toContain(name);
        for (const id of seededCaseIds) expect(text).not.toContain(`"${id}"`);
        expect(text).not.toMatch(/Nov(ember)?\b/);
        expect(text).toContain('Monday 15 June');
        for (const e of v.employees) expect(e.live).toBe(e.id === 'emp-match-assistant');
        // 14.1: the five first-cycle cases, S2P-0001 to S2P-0005.
        for (const c of v.cases) expect(c.id).toMatch(/^S2P-000[1-5]$/);
        if (i === 0) expect(v.figures.every((f) => f.value === 0)).toBe(true);
        // Zero figures before the first cycle are not content: the page says nothing has happened yet.
        const content = v.people.length + v.employees.length + v.cases.length + (i === 1 ? v.figures.length : 0);
        expect(v.empty).toBe(content === 0 ? 'Nothing yet since go-live on Monday 15 June.' : null);
      });
    }
  }
});

describe('QA gate: before the first cycle every page agrees on zero, after it on the same figures', () => {
  const live = liveNewOrganisation();
  const ran = ok(runFirstCycle(live));

  it('the "First cycle" card reads zero until the first cycle runs', () => {
    expect(firstCycleFigures(live).every((f) => f.value === 0)).toBe(true);
    expect(firstCycleFigures(ran).find((f) => f.label === 'Invoices read')?.value).toBeGreaterThan(0);
  });

  for (const [label, s] of [['before', live], ['after', ran]] as const) {
    it(`Home, Flow, Brief and Ask show the Inbox card's figures ${label} the first cycle`, () => {
      const card = firstCycleFigures(s);
      for (const page of ['home', 's2p-flow', 's2p-brief', 'ask', 's2p-ask'] as const) {
        const v = firstDayView(page, s, MORGAN);
        // Brief and Ask answer from what happened: nothing before the cycle, the same figures after it.
        if (v.figures.length) expect(v.figures).toEqual(card);
        else expect(label === 'before' && page !== 'home' && page !== 's2p-flow').toBe(true);
        if (label === 'after' && page !== 's2p-flow') {
          expect(v.cases.map((c) => c.id)).toEqual(['S2P-0001', 'S2P-0002', 'S2P-0003', 'S2P-0004', 'S2P-0005']);
          expect(v.empty).toBeNull();
        }
      }
    });
  }
});

describe('QA gate: My role counts what the first-day Inbox shows, for every confirmed person', () => {
  const live = liveNewOrganisation();
  for (const [label, s] of [['before', live], ['after', ok(runFirstCycle(live))]] as const) {
    it(`agrees for every person ${label} the first cycle`, () => {
      const records = firstDayCaseRecords(s);
      const cases = casesInView(records, records.map((c) => c.id));
      for (const a of s.accounts) {
        const person = welcomePerson(s, a.personId);
        const count = firstDayWaitingCount(person, cases);
        // The Inbox's "Needs a decision" reads getDecisionsForUser, which is queueFor(...).toDecide: the same number.
        expect(count).toBe(queueFor(person, cases).toDecide.length);
        // And it is the set-up's own answer to who decides the first case.
        expect(count).toBe(firstDayDecisionsFor(s, a.personId).length);
      }
      if (label === 'after') expect(s.accounts.some((a) => firstDayDecisionsFor(s, a.personId).length === 1)).toBe(true);
    });
  }
});

describe('QA gate: every first-day page names the same go-live day, for every confirmed person', () => {
  const live = liveNewOrganisation();
  const ran = ok(runFirstCycle(live));
  const monthEnd = ok(passFirstMonthEnd(ran));
  const dayPattern = /(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]* \d{1,2} [A-Z][a-z]+/g;
  for (const [label, s] of [['on the first day', live], ['after the first cycle', ran], ['after the first month-end', monthEnd]] as const) {
    it(`reads ${FIRST_DAY_LABEL} ${label}`, () => {
      expect(GO_LIVE_STARTS.startsWith(FIRST_DAY_LOG_DAY.slice(0, 6))).toBe(true);
      expect(workspacePillLabel('new-org', { stage: 8, live: true, stages: 9 })).toContain(`live since ${FIRST_DAY_LOG_DAY}`);
      for (const a of s.accounts) {
        for (const page of DAY_ZERO_PAGES) {
          const v = firstDayView(page, s, a.personId);
          expect(v.status).toContain(`went live on ${FIRST_DAY_LABEL}:`);
          if (v.empty) expect(v.empty).toBe(`Nothing yet since go-live on ${FIRST_DAY_LABEL}.`);
          // Every date a page writes, other than today's heading, is the go-live day.
          const { dateLabel, ...rest } = v;
          void dateLabel;
          for (const d of JSON.stringify(rest).match(dayPattern) ?? []) expect(d).toBe(FIRST_DAY_LABEL);
        }
      }
    });
  }
});

describe('A set-up request never passes to the role it is trying to fill (Kiran 10.3 c)', () => {
  const s0 = withStoryMapping(startSetup());
  const s: SetupState = {
    ...s0,
    stage: 5,
    roles: { ...s0.roles, mapping: 'approved', mappingApprovedById: 'elena-marsh' },
    systems: { erpTest: { source: 'simulated', counts: { suppliers: 86, purchaseOrders: 214, receipts: 190, bills: 208 }, note: null } },
    data: { snapshotAgreedById: 'claire-bennett' },
    policy: { loadedById: MORGAN, reviewedById: 'claire-bennett', approvedById: 'elena-marsh' },
  };
  const sent = ok(sendAccessRequests(s, MORGAN));
  it('skips the role concerned and any role nobody holds, and stays with the sponsor at the top', () => {
    const roleIds = accessRequestRoleIds(sent);
    expect(roleIds).toContain('cfo');
    for (const roleId of roleIds) {
      const decider = accessRequestDeciderRoleId(roleId);
      const esc = setupEscalation(decider, { state: sent, concernedRoleId: roleId });
      expect(esc.roleId).not.toBe(roleId);
      if (esc.roleId) expect(setupRoleHolderIds(sent, esc.roleId).length).toBeGreaterThan(0);
      const text = requestTimerText(decider, { state: sent, concernedRoleId: roleId });
      expect(text).not.toMatch(new RegExp(`then ${ROLES_BY_ID[roleId].name}\\b`));
    }
    const cfo = requestTimerText(accessRequestDeciderRoleId('cfo'), { state: sent, concernedRoleId: 'cfo' });
    expect(cfo).toContain('stays with the sponsor, Elena Marsh');
    expect(cfo).toContain('This request is what fills the CFO role.');
  });

  it('a request whose deciding role nobody holds goes to the role that acts for it, and the gap is a request to the Admin (PR 17 item 1)', () => {
    // Stage 7: only people approved in stage 6 hold roles; none were approved here.
    const unheld: SetupState = { ...sent, stage: 6 };
    const items = openSetupInboxItems(unheld);
    const routedUp = items.filter((i) => i.noHolderOf);
    expect(routedUp.length).toBeGreaterThan(0);
    for (const i of routedUp) expect(i.deciderIds.length, i.id).toBeGreaterThan(0);
    const morgan = setupInboxFor(unheld, MORGAN).filter((i) => i.kind === 'role-gap');
    for (const i of routedUp) expect(morgan.map((g) => g.roleId)).toContain(i.noHolderOf);
    expect(morgan.every((i) => i.inboxKind === 'request')).toBe(true);
  });
});
