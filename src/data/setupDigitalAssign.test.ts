import { enabledForTest } from './setup/enablement.testkit';
import { describe, expect, it } from 'vitest';
import {
  accessRequestDeciderRoleId,
  accessRequestId,
  accessRequestRoleIds,
  approveScreening,
  sendScreeningRequest,
  completePeopleStage,
  decideAccessRequest,
  decideAssignment,
  decideAssignmentRefusal,
  declineRecommendation,
  digitalCounts,
  digitalRowState,
  goLiveChecks,
  PEOPLE_ONLY_REASON,
  proposeAssignment,
  proposeMove,
  proposeMoveUp,
  proposedPeople,
  proposeRefusal,
  roleCandidates,
  roleScopeOptions,
  rolesNoDigitalEmployeeFits,
  runUnderRoleOptions,
  sendAccessRequests,
  setGroupKeep,
  setupCatalogue,
  setupRecommendations,
  setupTourActorId,
  setupWaitingFor,
  startSetup,
  withdrawAssignment,
  type SetupState,
  type SetupStep,
} from './setupData';
import { DIGITAL_EMPLOYEES_ROSTER } from './employeeRoster';
import type { RoleId } from '../types/access';
import { withStoryMapping } from './setup/setupStory.testkit';

/** The Admin chooses to connect sanctions screening (SYS-0002 exists only once sent). */
const sentScreening = (st: SetupState): SetupState => {
  const r = sendScreeningRequest(st, 'morgan-ellis');
  return r.ok ? r.next : st;
};

/** K17 and EO-03: digital employees are recommended from real state, proposed by a person and approved by the role owner. */

const ADMIN = 'morgan-ellis';
const CONTROLLER = 'claire-bennett';
const EXCEPTIONS = 'emp-match-assistant';
const TRADE = 'emp-trade-compliance-analyst';
const ONBOARDING = 'emp-onboarding-assistant';

function ok(step: SetupStep): SetupState {
  if (!step.ok) throw new Error(step.reason);
  return step.next;
}

interface Variant {
  /** Stage 2: groups left out. */
  dropGroups?: string[];
  /** Stage 3: the ERP not tested. */
  noErp?: boolean;
  /** Stage 6: roles that end the stage with nobody approved (K16: nobody proposed for them). */
  reject?: RoleId[];
}

/** Stages 1 to 6 approved as the story makes them, with the differences of `v`. */
function atDigital(v: Variant = {}): SetupState {
  let s0 = withStoryMapping(startSetup());
  for (const g of v.dropGroups ?? []) s0 = setGroupKeep(s0, g, false);
  let s: SetupState = {
    ...s0,
    stage: 5,
    roles: { ...s0.roles, mapping: 'approved', mappingApprovedById: 'elena-marsh' },
    systems: { erpTest: v.noErp ? null : { source: 'simulated', counts: { suppliers: 86, purchaseOrders: 214, receipts: 190, bills: 208 }, note: null } },
    data: { snapshotAgreedById: CONTROLLER },
    policy: { loadedById: ADMIN, reviewedById: CONTROLLER, approvedById: 'elena-marsh' },
  };
  // K16 (merged into this branch before K17) has no "reject" outcome: an owner may not approve a request with nobody
  // left in it, and a request sent back keeps People open. A role ends stage 6 with nobody approved when the first
  // administrator proposes nobody for it, so the variant moves its people to the AP clerk proposal before sending.
  for (const roleId of v.reject ?? []) {
    for (const p of proposedPeople(s, roleId)) {
      const moved = proposeMove(s, ADMIN, p.key, roleId, 'ap-clerk');
      if (!moved.ok) throw new Error(moved.reason);
      s = moved.next;
    }
  }
  s = ok(sendAccessRequests(s, ADMIN));
  // K16: the owner decides a request by its id.
  for (const roleId of accessRequestRoleIds(s)) {
    s = ok(decideAccessRequest(s, accessRequestId(s, roleId), setupTourActorId(s, accessRequestDeciderRoleId(roleId)), 'approve', ''));
  }
  return ok(completePeopleStage(s));
}

const recOf = (s: SetupState, id: string) => {
  const r = setupRecommendations(s).find((x) => x.employeeId === id);
  if (!r) throw new Error(id);
  return r;
};

describe('K17: recommendations come from real set-up state', () => {
  it('opens at 0 proposed and 0 assigned, with every row "Not proposed" or short of an input', () => {
    const s = atDigital();
    expect(digitalCounts(s)).toEqual({ recommended: 3, proposed: 0, assigned: 0 });
    expect(digitalRowState(s, recOf(s, EXCEPTIONS)).kind).toBe('not-proposed');
    expect(digitalRowState(s, recOf(s, ONBOARDING)).kind).toBe('needs-system');
    expect(s.digital.assignments).toEqual([]);
  });

  it('stage 2: leaving the AP lead group out gives "Not recommended yet: nobody holds the AP lead role"', () => {
    const s = atDigital({ dropGroups: ['SG-AP-Leads'] });
    const r = recOf(s, EXCEPTIONS);
    expect(r.group).toBe('not-yet');
    expect(r.reason).toMatch(/nobody holds the AP lead role/);
    expect(proposeRefusal(s, ADMIN, r)).toMatch(/Nobody holds the AP lead role/);
  });

  it('stage 3: without the ERP connected it is "Ready when" a system is connected', () => {
    const s = atDigital({ noErp: true });
    expect(recOf(s, EXCEPTIONS).group).toBe('ready-when');
    expect(digitalRowState(s, recOf(s, EXCEPTIONS)).kind).toBe('needs-system');
  });

  it('stage 6: when nobody is approved for a role, its digital employee is no longer recommended', () => {
    const story = atDigital();
    const other = atDigital({ reject: ['ap-lead'] });
    expect(recOf(story, EXCEPTIONS).group).toBe('ready');
    expect(recOf(other, EXCEPTIONS).group).toBe('not-yet');
    expect(digitalCounts(other).recommended).toBe(digitalCounts(story).recommended - 1);
  });

  it('lists the designed digital employees from the roster, each not proposable', () => {
    const s = atDigital();
    const designedIds = DIGITAL_EMPLOYEES_ROSTER.filter((p) => p.state === 'Designed' && p.department !== 'Oversight').map((p) => p.id);
    const recs = setupRecommendations(s);
    for (const id of designedIds) {
      const r = recs.find((x) => x.employeeId === id);
      expect(r?.status, id).toBe('designed');
      expect(digitalRowState(s, r!).kind).toBe('designed');
      expect(proposeRefusal(s, ADMIN, r!)).toMatch(/^Designed, not live/);
    }
  });

  it('names as "nothing fits" only roles no catalogue entry runs under, designed ones included', () => {
    const covered = new Set(setupCatalogue().map((c) => c.runsUnderRoleId));
    for (const roleId of rolesNoDigitalEmployeeFits()) expect(covered.has(roleId), roleId).toBe(false);
    expect(rolesNoDigitalEmployeeFits()).toEqual(expect.arrayContaining(['requester', 'budget-owner']));
  });
});

describe('K17: the Admin proposes, the role owner decides', () => {
  it('proposes as recommended: one case for the owner, nothing assigned until approved', () => {
    let s = atDigital();
    s = ok(proposeAssignment(enabledForTest(s), ADMIN, { employeeId: EXCEPTIONS, roleId: 'ap-lead' }));
    expect(s.digital.assignments[0]).toMatchObject({ status: 'waiting', changes: [], shortfalls: [], mode: 'proposes-only', scope: { id: 'all' } });
    expect(digitalCounts(s)).toMatchObject({ proposed: 1, assigned: 0 });
    expect(setupWaitingFor(s, CONTROLLER).map((i) => i.id)).toContain('ASG-0001');
    s = ok(decideAssignment(s, CONTROLLER, 'ASG-0001', 'approve', ''));
    expect(digitalCounts(s)).toMatchObject({ proposed: 0, assigned: 1 });
    expect(digitalRowState(s, recOf(s, EXCEPTIONS)).kind).toBe('assigned');
  });

  it('proposes with changes: a narrower scope and another role that owns its steps, both named for the owner', () => {
    let s = atDigital();
    const scopes = roleScopeOptions(s, 'ap-lead');
    expect(scopes[0].id).toBe('all');
    const narrow = scopes.find((o) => o.id !== 'all')!;
    s = ok(proposeAssignment(enabledForTest(s), ADMIN, { employeeId: EXCEPTIONS, roleId: 'ap-lead', scopeId: narrow.id }));
    expect(s.digital.assignments[0].changes.join(' ')).toMatch(new RegExp(`Scope narrowed to ${narrow.label}`));

    expect(runUnderRoleOptions(TRADE)).toContain('controller');
    const step = proposeAssignment(enabledForTest(s), ADMIN, { employeeId: TRADE, roleId: 'controller' });
    expect(step.ok && step.log.event).toMatch(/with changes: Runs under Controller, not Trade compliance lead as recommended/);
    s = ok(step);
    // The owner of the Controller role decides it, not the owner of Trade compliance lead.
    expect(s.digital.assignments[1].roleId).toBe('controller');
    expect(decideAssignmentRefusal(s, ADMIN, 'ASG-0002')).toMatch(/^Only the owner of the Controller role/);
  });

  it('refuses a role that owns none of its steps, and a scope wider than the role', () => {
    const s = atDigital();
    expect(proposeRefusal(s, ADMIN, { employeeId: EXCEPTIONS, roleId: 'buyer' })).toMatch(/Only a role that owns steps/);
    expect(proposeRefusal(s, ADMIN, { employeeId: EXCEPTIONS, roleId: 'ap-lead', scopeId: 'entity:Elsewhere' })).toMatch(/within the role's scope/);
    expect(proposeRefusal(s, CONTROLLER, { employeeId: EXCEPTIONS, roleId: 'ap-lead' })).toMatch(/Only an Admin proposes/);
  });

  it('lets the Admin propose a live one that is not ready, and the owner sees what falls short', () => {
    let s = atDigital();
    expect(recOf(s, ONBOARDING).group).toBe('ready-when');
    s = ok(proposeAssignment(enabledForTest(s), ADMIN, { employeeId: ONBOARDING, roleId: 'supplier-master-lead' }));
    expect(s.digital.assignments[0].shortfalls.join(' ')).toMatch(/sanctions screening/);
  });

  it('withdraws a proposal: the owner no longer has the case', () => {
    let s = atDigital();
    s = ok(proposeAssignment(enabledForTest(s), ADMIN, { employeeId: EXCEPTIONS, roleId: 'ap-lead' }));
    expect(withdrawAssignment(s, CONTROLLER, 'ASG-0001').ok).toBe(false);
    s = ok(withdrawAssignment(s, ADMIN, 'ASG-0001'));
    expect(setupWaitingFor(s, CONTROLLER).map((i) => i.id)).not.toContain('ASG-0001');
    expect(decideAssignment(s, CONTROLLER, 'ASG-0001', 'approve', '').ok).toBe(false);
    expect(digitalRowState(s, recOf(s, EXCEPTIONS)).kind).toBe('not-proposed');
  });

  it('the owner sends one back with a reason; the Admin may propose again with changes', () => {
    let s = atDigital();
    s = ok(proposeAssignment(enabledForTest(s), ADMIN, { employeeId: EXCEPTIONS, roleId: 'ap-lead' }));
    expect(decideAssignment(s, CONTROLLER, 'ASG-0001', 'send-back', ' ').ok).toBe(false);
    s = ok(decideAssignment(s, CONTROLLER, 'ASG-0001', 'send-back', 'Start with semiconductors only'));
    const row = digitalRowState(s, recOf(s, EXCEPTIONS));
    expect(row.kind).toBe('sent-back');
    expect(row.kind === 'sent-back' && row.assignment.reason).toBe('Start with semiconductors only');
    expect(digitalCounts(s)).toMatchObject({ proposed: 0, assigned: 0 });
    s = ok(proposeAssignment(enabledForTest(s), ADMIN, { employeeId: EXCEPTIONS, roleId: 'ap-lead', scopeId: 'category:Semiconductors' }));
    expect(s.digital.assignments[1]).toMatchObject({ id: 'ASG-0002', status: 'waiting' });
  });

  it('"Not now" and an owner decline each hold only while the inputs are the same', () => {
    let s = atDigital();
    s = ok(declineRecommendation(s, ADMIN, recOf(s, ONBOARDING), 'After the first month-end'));
    expect(digitalRowState(s, recOf(s, ONBOARDING))).toMatchObject({ kind: 'not-now', reason: 'After the first month-end' });
    s = ok(approveScreening(sentScreening(s), CONTROLLER));
    expect(digitalRowState(s, recOf(s, ONBOARDING)).kind).toBe('not-proposed');

    s = ok(proposeAssignment(enabledForTest(s), ADMIN, { employeeId: EXCEPTIONS, roleId: 'ap-lead' }));
    s = ok(decideAssignment(s, CONTROLLER, 'ASG-0001', 'decline', 'Not before the audit'));
    expect(digitalRowState(s, recOf(s, EXCEPTIONS)).kind).toBe('declined');
  });

  it('shows in the go-live check only what a role owner approved, with the scope and the changes', () => {
    let s = atDigital();
    const check = () => goLiveChecks(s, null).find((c) => c.id === 'digital')!;
    expect(check().status).toBe('open');
    s = ok(proposeAssignment(enabledForTest(s), ADMIN, { employeeId: EXCEPTIONS, roleId: 'ap-lead', scopeId: 'category:Semiconductors' }));
    expect(check().status).toBe('open');
    s = ok(decideAssignment(s, CONTROLLER, 'ASG-0001', 'approve', ''));
    expect(check().status).toBe('passed');
    expect(check().detail).toMatch(/Exceptions analyst, under AP lead, Semiconductors only/);
    expect(check().proof.join(' ')).toMatch(/with changes \(Scope narrowed/);
  });

  it('offers the candidates for a role, the recommended one first, each with why it is not first', () => {
    const s = atDigital();
    const c = roleCandidates(s, 'controller');
    expect(c[0].rec.roleId).toBe('controller');
    for (const x of c.slice(1)) expect(x.whyNotFirst, x.rec.name).toBeTruthy();
    expect(c.map((x) => x.rec.employeeId)).toContain(TRADE);
  });

  it('never moves up a digital employee whose work ends in an action that stays with people (Kiran 10.2)', () => {
    let s = atDigital();
    s = ok(proposeAssignment(enabledForTest(s), ADMIN, { employeeId: EXCEPTIONS, roleId: 'ap-lead' }));
    s = ok(decideAssignment(s, CONTROLLER, 'ASG-0001', 'approve', ''));
    expect(proposeMoveUp(s, CONTROLLER, 'ASG-0001').ok).toBe(true);
    const payments = setupCatalogue().find((c) => c.employeeId === 'emp-payment-assistant');
    expect(payments?.maxMode).toBe('proposes-only');
    // A case forced to approved for the Payments and close analyst still gets no move-up path.
    const forced: SetupState = {
      ...s,
      digital: { ...s.digital, assignments: [...s.digital.assignments, { ...s.digital.assignments[0], id: 'ASG-0009', employeeId: 'emp-payment-assistant', roleId: 'controller', moveUp: null }] },
    };
    const step = proposeMoveUp(forced, 'elena-marsh', 'ASG-0009');
    expect(step.ok).toBe(false);
    expect(!step.ok && step.reason).toBe(PEOPLE_ONLY_REASON);
  });
});
