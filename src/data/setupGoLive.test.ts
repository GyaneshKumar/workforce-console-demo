import { enabledForTest } from './setup/enablement.testkit';
import { describe, expect, it } from 'vitest';
import {
  accessRequestDeciderRoleId,
  accessRequestId,
  accessRequestRoleIds,
  acceptGap,
  approveScreening,
  sendScreeningRequest,
  carryOutGoLive,
  claimFirstCase,
  completeDirectoryStage,
  runDirectorySync,
  completeDigitalStage,
  declineRecommendation,
  lateRecommendations,
  completePeopleStage,
  decideAccessRequest,
  decideAssignment,
  declineMoveUp,
  decideMoveUpRefusal,
  firstDayCaseRecords,
  firstDayCases,
  firstDayDecisionsFor,
  goLiveChecks,
  goLiveRoleGaps,
  leaveFirstDay,
  observeGoLive,
  openGoLiveChecks,
  proposeAssignment,
  proposeMoveUp,
  runDryRun,
  runFirstCycle,
  runStopTest,
  sendConflictToDecider,
  sendAccessRequests,
  setupRecommendations,
  setupStageStatus,
  SetupState,
  SetupStep,
  setupWaitingFor,
  signGoLive,
  signGoLiveRefusal,
  startSetup,
} from './setupData';
import { PEOPLE, POST_CYCLE_CASES } from './mockData';
import { homeCountsFor } from './cfoData';
import { casesInView, listedCases } from '../utils/casesInView';
import { casesVisibleTo } from '../utils/visibleCases';
import { JUN_CONFLICT, mapAsStory, withStoryMapping } from './setup/setupStory.testkit';
import { countNeedsAPerson } from '../utils/caseCounts';
import { getDecisionsForUser } from '../utils/inboxDecisions';

/** The Admin chooses to connect sanctions screening (SYS-0002 exists only once sent). */
const sentScreening = (st: SetupState): SetupState => {
  const r = sendScreeningRequest(st, 'morgan-ellis');
  return r.ok ? r.next : st;
};

const ADMIN = 'morgan-ellis';
const CONTROLLER = 'claire-bennett';
const CFO = 'elena-marsh';
const AUDITOR = 'ingrid-larsen';
const AP_LEAD = 'david-patel';

function ok(step: SetupStep): SetupState {
  if (!step.ok) throw new Error(step.reason);
  return step.next;
}

const holders: Record<string, string> = { controller: CONTROLLER, cfo: CFO, 'procurement-operations-lead': 'owen-carter' };

/** Stages 1 to 7 approved, with the Exceptions analyst approved in "proposes only". */
function atGoLive(): SetupState {
  const s0 = withStoryMapping(startSetup());
  let s: SetupState = {
    ...s0,
    stage: 5,
    roles: { ...s0.roles, mapping: 'approved', mappingApprovedById: CFO },
    systems: { erpTest: { source: 'simulated', counts: { suppliers: 86, purchaseOrders: 214, receipts: 190, bills: 208 }, note: null } },
    data: { snapshotAgreedById: CONTROLLER },
    policy: { loadedById: ADMIN, reviewedById: CONTROLLER, approvedById: CFO },
  };
  s = ok(sendAccessRequests(s, ADMIN));
  for (const roleId of accessRequestRoleIds(s)) s = ok(decideAccessRequest(s, accessRequestId(s, roleId), holders[accessRequestDeciderRoleId(roleId)], 'approve', ''));
  s = ok(completePeopleStage(s));
  s = ok(approveScreening(sentScreening(s), CONTROLLER));
  const rec = setupRecommendations(s).find((r) => r.employeeId === 'emp-match-assistant');
  if (!rec) throw new Error('no recommendation');
  s = ok(proposeAssignment(enabledForTest(s), ADMIN, rec));
  s = ok(decideAssignment(s, CONTROLLER, s.digital.assignments[0].id, 'approve', ''));
  s = ok(completeDigitalStage(s));
  // QA 4, item 3: this fixture assigns one digital employee only; any other recommended for Invoice is set aside with "Not now".
  for (const r of lateRecommendations(s)) s = ok(declineRecommendation(s, ADMIN, r, 'One digital employee for the first stage'));
  return s;
}

/** Every check passed or accepted, ready to sign. */
function readyToSign(): SetupState {
  let s = atGoLive();
  s = ok(runDryRun(s, ADMIN));
  s = ok(runStopTest(s, CFO));
  s = ok(runStopTest(s, CONTROLLER));
  for (const roleId of goLiveRoleGaps(s)) s = ok(acceptGap(s, CFO, roleId, 'Capture stays in the ERP'));
  return s;
}

describe('Go-live (stage 8)', () => {
  it('opens once Digital employees is approved', () => {
    expect(setupStageStatus(atGoLive(), 'go-live')).toBe('current');
  });

  it('has ten checks; the AP clerk gap is open until its owner accepts it, then shows as accepted, never as passed', () => {
    const s = atGoLive();
    const checks = goLiveChecks(s, null);
    expect(checks).toHaveLength(10);
    expect(goLiveRoleGaps(s)).toEqual(['ap-clerk']);
    expect(checks.find((c) => c.id === 'roles')?.status).toBe('open');
    expect(acceptGap(s, CONTROLLER, 'ap-clerk', 'x').ok).toBe(false);
    expect(acceptGap(s, CFO, 'ap-clerk', ' ').ok).toBe(false);
    const accepted = ok(acceptGap(s, CFO, 'ap-clerk', 'Capture stays in the ERP'));
    const roles = goLiveChecks(accepted, null).find((c) => c.id === 'roles');
    expect(roles?.status).toBe('gap-accepted');
    expect(roles?.detail).toContain('Gap accepted by Elena Marsh (CFO)');
    // QA: the reason keeps its own capitals.
    const capital = ok(acceptGap(s, CFO, 'ap-clerk', 'AP clerk joins in July'));
    expect(goLiveChecks(capital, null).find((c) => c.id === 'roles')?.detail).toContain('Reason: AP clerk joins in July');
  });

  it('keeps the sign button unavailable until every check is passed or accepted, and the Controller signs first', () => {
    const s = atGoLive();
    expect(signGoLiveRefusal(s, CONTROLLER, null)).toMatch(/Every check must pass/);
    const ready = readyToSign();
    expect(openGoLiveChecks(goLiveChecks(ready, null))).toEqual([]);
    expect(signGoLiveRefusal(ready, CFO, null)).toMatch(/signs first/);
    const signed = ok(signGoLive(ready, CONTROLLER, null));
    expect(signGoLiveRefusal(signed, CFO, null)).toBeNull();
  });

  it('never lets the Admin sign, and a broken log chain blocks signing', () => {
    const ready = readyToSign();
    expect(signGoLiveRefusal(ready, ADMIN, null)).toMatch(/cannot sign/);
    expect(signGoLive(ready, ADMIN, null).ok).toBe(false);
    expect(signGoLiveRefusal(ready, CONTROLLER, { ok: false, recomputed: 40 })).toMatch(/log verifies/);
    expect(signGoLiveRefusal(ready, CONTROLLER, { ok: true, recomputed: 40 })).toBeNull();
  });

  it('needs two different people for the stop control test', () => {
    let s = atGoLive();
    s = ok(runStopTest(s, CFO));
    expect(runStopTest(s, CFO).ok).toBe(false);
    expect(runStopTest(s, ADMIN).ok).toBe(false);
    s = ok(runStopTest(s, CONTROLLER));
    expect(goLiveChecks(s, null).find((c) => c.id === 'stop')?.status).toBe('passed');
  });

  it('is carried out by the Admin after both signatures, approves stage 8, then the first case reaches the AP lead queue', () => {
    let s = ok(signGoLive(readyToSign(), CONTROLLER, null));
    expect(carryOutGoLive(s, ADMIN).ok).toBe(false);
    s = ok(signGoLive(s, CFO, null));
    expect(carryOutGoLive(s, CFO).ok).toBe(false);
    s = ok(carryOutGoLive(s, ADMIN));
    expect(s.stage).toBe(8);
    expect(setupStageStatus(s, 'go-live')).toBe('done');
    expect(firstDayCases(s)).toEqual([]);
    s = ok(observeGoLive(s, AUDITOR));
    const cycle = runFirstCycle(s);
    // 14.1: one log entry per case raised (five), then the cycle summary.
    expect(cycle.ok && cycle.more?.map((m) => m.event.split(':')[0])).toEqual([
      'Raised case S2P-0001 for the AP lead queue',
      'Raised case S2P-0003 for the AP lead queue',
      'Raised case S2P-0004 for the AP lead queue',
      'Raised case S2P-0005 for the Controller queue',
      'Raised case S2P-0002 for the AP lead queue',
      'First cycle on Invoice',
    ]);
    s = ok(cycle);
    expect(s.goLive.firstDayShown).toBe(true);
    expect(firstDayDecisionsFor(s, AP_LEAD).map((c) => c.id)).toEqual(['S2P-0001', 'S2P-0002', 'S2P-0003', 'S2P-0004']);
    expect(firstDayDecisionsFor(s, CONTROLLER).map((c) => c.id)).toEqual(['S2P-0005']);
    expect(firstDayDecisionsFor(s, CFO)).toEqual([]);
    expect(claimFirstCase(s, CFO).ok).toBe(false);
    s = ok(claimFirstCase(s, AP_LEAD));
    expect(s.goLive.firstCaseClaimedById).toBe(AP_LEAD);
    expect(leaveFirstDay(s).goLive.firstDayShown).toBe(false);
  });

  it('writes the go-live actions in time order', () => {
    const steps: SetupStep[] = [];
    let s = atGoLive();
    const take = (step: SetupStep) => {
      steps.push(step);
      s = ok(step);
    };
    take(runDryRun(s, ADMIN));
    take(runStopTest(s, CFO));
    take(runStopTest(s, CONTROLLER));
    take(acceptGap(s, CFO, 'ap-clerk', 'Capture stays in the ERP'));
    take(signGoLive(s, CONTROLLER, null));
    take(signGoLive(s, CFO, null));
    take(carryOutGoLive(s, ADMIN));
    take(runFirstCycle(s));
    const stamps = steps.flatMap((st) => (st.ok ? [st.log.timestamp] : []));
    expect(stamps[0]).toBe('Wed 10 Jun · 10:00');
    expect(stamps.slice(4)).toEqual(['Thu 11 Jun · 09:02', 'Thu 11 Jun · 09:30', 'Thu 11 Jun · 09:35', 'Mon 15 Jun · 08:00']);
  });
});

describe('Set-up cases reach the person who decides them', () => {
  it('lists the role owner case for the Controller and the move-up for the CFO, not for the Admin', () => {
    let s = atGoLive();
    // A second assignment waiting: the Onboarding specialist for the Supplier master lead's owner.
    const rec = setupRecommendations(s).find((r) => r.employeeId === 'emp-onboarding-assistant');
    if (rec && rec.group === 'ready') s = ok(proposeAssignment(enabledForTest(s), ADMIN, rec));
    s = ok(proposeMoveUp(s, CONTROLLER, s.digital.assignments[0].id));
    const moveUpId = s.digital.assignments[0].moveUp?.id ?? '';
    expect(moveUpId).toBe('MUP-0001');
    expect(setupWaitingFor(s, CFO).map((i) => i.id)).toContain('MUP-0001');
    expect(setupWaitingFor(s, ADMIN).map((i) => i.id)).not.toContain('MUP-0001');
    if (rec && rec.group === 'ready') expect(setupWaitingFor(s, CONTROLLER).map((i) => i.id)).toContain('ASG-0002');
  });

  // K13: the sponsor decides the stage 2 conflict; no Controller exists yet.
  it('lists the conflict choice for the sponsor once the first administrator has sent it', () => {
    const s0 = ok(completeDirectoryStage(runDirectorySync(startSetup()).next));
    const s = ok(sendConflictToDecider(mapAsStory(s0), ADMIN, JUN_CONFLICT));
    expect(setupWaitingFor(s, 'elena-marsh').map((i) => i.stageId)).toContain('roles-and-scope');
    expect(setupWaitingFor(s, CONTROLLER).some((i) => i.id === 'Conflict')).toBe(false);
    expect(setupWaitingFor(s, ADMIN).some((i) => i.id === 'Conflict')).toBe(false);
  });

  it('lets only the role above decide the move-up, never its proposer; approving waits for a month-end', () => {
    let s = atGoLive();
    s = ok(proposeMoveUp(s, CONTROLLER, s.digital.assignments[0].id));
    expect(decideMoveUpRefusal(s, CONTROLLER, 'MUP-0001')).toMatch(/proposed/);
    expect(decideMoveUpRefusal(s, ADMIN, 'MUP-0001')).toMatch(/Only the CFO/);
    expect(declineMoveUp(s, CFO, 'MUP-0001', '').ok).toBe(false);
    s = ok(declineMoveUp(s, CFO, 'MUP-0001', 'Wait for the first month-end'));
    expect(s.digital.assignments[0].moveUp?.status).toBe('declined');
    expect(setupWaitingFor(s, CFO).map((i) => i.id)).not.toContain('MUP-0001');
  });
});

describe('The first day and the daily story read one set of cases (QA)', () => {
  function firstDay(): SetupState {
    let s = ok(signGoLive(readyToSign(), CONTROLLER, null));
    s = ok(signGoLive(s, CFO, null));
    s = ok(carryOutGoLive(s, ADMIN));
    return ok(runFirstCycle(s));
  }

  const views = (cases: ReturnType<typeof casesInView>, personId: string) => {
    const person = PEOPLE.find((p) => p.id === personId);
    if (!person) throw new Error(personId);
    const list = listedCases(casesVisibleTo(person, cases, 'source-to-pay'));
    return {
      badge: countNeedsAPerson(list, 'source-to-pay'),
      list: list.map((c) => c.id),
      inbox: getDecisionsForUser({ currentUser: person, cycleRan: true, cases }).map((c) => c.id),
      home: homeCountsFor(person, cases, 'others').needsAPerson,
    };
  };

  it('on the first day the AP lead sees his four cases in the badge, the Cases list, the Inbox and Home (14.1)', () => {
    const s = firstDay();
    const all = [...POST_CYCLE_CASES, ...firstDayCaseRecords(s)];
    const v = views(casesInView(all, firstDayCases(s).map((c) => c.id)), AP_LEAD);
    const mine = ['S2P-0001', 'S2P-0002', 'S2P-0003', 'S2P-0004'];
    // Cases' "Needs a person" counts every case he can see that waits on a person, the
    // Controller's S2P-0005 too (he is informed on it); Home reads the same number.
    expect(v.badge).toBe(5);
    expect(v.home).toBe(v.badge);
    expect([...v.inbox].sort()).toEqual(mine);
    for (const id of mine) expect(v.list).toContain(id);
    const controller = views(casesInView(all, firstDayCases(s).map((c) => c.id)), CONTROLLER);
    expect(controller.inbox).toEqual(['S2P-0005']);
    expect(controller.badge).toBe(5);
  });

  it('in the daily story S2P-0001 is in none of them, and the badge matches the list', () => {
    const s = firstDay();
    const all = [...POST_CYCLE_CASES, ...firstDayCaseRecords(s)];
    const v = views(casesInView(all, null), AP_LEAD);
    expect(v.list).not.toContain('S2P-0001');
    expect(v.inbox).not.toContain('S2P-0001');
    expect(v.home).toBe(v.badge);
  });
});

describe('QA: the first day routes by the policy approved in stage 5', () => {
  it('reads the edited limit and time limit', () => {
    const live = (policyDraft: SetupState['policy']['draft']) => {
      let s = readyToSign();
      s = { ...s, policy: { ...s.policy, draft: policyDraft } };
      s = ok(signGoLive(s, CONTROLLER, null));
      s = ok(signGoLive(s, CFO, null));
      s = ok(carryOutGoLive(s, ADMIN));
      return ok(runFirstCycle(s));
    };
    const asSuggested = live(null);
    expect(firstDayCases(asSuggested)).toHaveLength(5);
    expect(firstDayCases(asSuggested)[0].hoursLeft).toBe(24);
    const longer = live({ 'duplicate-invoice': { limit: 0, hoursAllowed: 48, status: 'edited' } });
    expect(firstDayCases(longer)[0].hoursLeft).toBe(48);
    expect(firstDayDecisionsFor(longer, AP_LEAD)).toHaveLength(4);
    // 14.1: in "proposes only" even an exact duplicate is confirmed by a person, whatever the
    // approved limit; the limit applies once the digital employee acts within limits.
    const higher = live({ 'duplicate-invoice': { limit: 10_000, hoursAllowed: 24, status: 'edited' } });
    expect(firstDayCases(higher).map((c) => c.id)).toContain('S2P-0001');
    expect(firstDayDecisionsFor(higher, AP_LEAD).map((c) => c.id)).toContain('S2P-0001');
  });
});
