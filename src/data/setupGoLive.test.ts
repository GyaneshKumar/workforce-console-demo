import { describe, expect, it } from 'vitest';
import {
  accessRequestDeciderRoleId,
  accessRequestRoleIds,
  acceptGap,
  approveScreening,
  carryOutGoLive,
  claimFirstCase,
  completeDigitalStage,
  completePeopleStage,
  decideAccessRequest,
  decideAssignment,
  declineMoveUp,
  decideMoveUpRefusal,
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
  const s0 = startSetup();
  let s: SetupState = {
    ...s0,
    stage: 5,
    roles: { ...s0.roles, conflict: { sentToDecider: true, outcome: 'keep-ap-lead', reason: '', decidedById: CONTROLLER }, mapping: 'approved', mappingApprovedById: CFO },
    systems: { erpTest: { source: 'simulated', counts: { suppliers: 86, purchaseOrders: 214, receipts: 190, bills: 208 }, note: null } },
    data: { snapshotAgreedById: CONTROLLER },
    policy: { loadedById: ADMIN, reviewedById: CONTROLLER, approvedById: CFO },
  };
  s = ok(sendAccessRequests(s, ADMIN));
  for (const roleId of accessRequestRoleIds()) s = ok(decideAccessRequest(s, holders[accessRequestDeciderRoleId(roleId)], roleId, 'confirm', [], ''));
  s = ok(completePeopleStage(s));
  s = ok(approveScreening(s, CONTROLLER));
  const rec = setupRecommendations(s).find((r) => r.employeeId === 'emp-match-assistant');
  if (!rec) throw new Error('no recommendation');
  s = ok(proposeAssignment(s, ADMIN, rec));
  s = ok(decideAssignment(s, CONTROLLER, s.digital.assignments[0].id, 'approve', ''));
  return ok(completeDigitalStage(s));
}

/** Every check passed or accepted, ready to sign. */
function readyToSign(): SetupState {
  let s = atGoLive();
  s = ok(runDryRun(s, ADMIN));
  s = ok(runStopTest(s, CFO));
  s = ok(runStopTest(s, CONTROLLER));
  for (const roleId of goLiveRoleGaps()) s = ok(acceptGap(s, CFO, roleId, 'Capture stays in the ERP'));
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
    expect(goLiveRoleGaps()).toEqual(['ap-clerk']);
    expect(checks.find((c) => c.id === 'roles')?.status).toBe('open');
    expect(acceptGap(s, CONTROLLER, 'ap-clerk', 'x').ok).toBe(false);
    expect(acceptGap(s, CFO, 'ap-clerk', ' ').ok).toBe(false);
    const accepted = ok(acceptGap(s, CFO, 'ap-clerk', 'Capture stays in the ERP'));
    const roles = goLiveChecks(accepted, null).find((c) => c.id === 'roles');
    expect(roles?.status).toBe('gap-accepted');
    expect(roles?.detail).toContain('Gap accepted by Elena Marsh (CFO)');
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
    expect(cycle.ok && cycle.more?.length).toBe(1);
    s = ok(cycle);
    expect(s.goLive.firstDayShown).toBe(true);
    expect(firstDayDecisionsFor(s, AP_LEAD).map((c) => c.id)).toEqual(['S2P-0001']);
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
    if (rec && rec.group === 'ready') s = ok(proposeAssignment(s, ADMIN, rec));
    s = ok(proposeMoveUp(s, CONTROLLER, s.digital.assignments[0].id));
    const moveUpId = s.digital.assignments[0].moveUp?.id ?? '';
    expect(moveUpId).toBe('MUP-0001');
    expect(setupWaitingFor(s, CFO).map((i) => i.id)).toContain('MUP-0001');
    expect(setupWaitingFor(s, ADMIN).map((i) => i.id)).not.toContain('MUP-0001');
    if (rec && rec.group === 'ready') expect(setupWaitingFor(s, CONTROLLER).map((i) => i.id)).toContain('ASG-0002');
  });

  it('lists the conflict choice for the Controller once the Admin has sent it', () => {
    const s0 = startSetup();
    const s: SetupState = { ...s0, stage: 1, roles: { ...s0.roles, conflict: { ...s0.roles.conflict, sentToDecider: true } } };
    expect(setupWaitingFor(s, CONTROLLER).map((i) => i.stageId)).toContain('roles-and-scope');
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
