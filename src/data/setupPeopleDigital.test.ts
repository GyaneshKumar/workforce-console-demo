import { enabledForTest } from './setup/enablement.testkit';
import { describe, expect, it } from 'vitest';
import { resolveOwnerDecider } from './access/authority';
import {
  accessRequestDeciderRoleId,
  accessRequestId,
  accessRequestRoleIds,
  approveScreening,
  sendScreeningRequest,
  assignmentDeciderRoleId,
  completeDigitalRefusal,
  completeDigitalStage,
  completePeopleRefusal,
  completePeopleStage,
  decideAccessRequest,
  decideAssignment,
  declineRecommendation,
  groupMembers,
  moveUpDeciderRoleId,
  proposeAssignment,
  proposeMoveUp,
  roleAbilities,
  rolesNoDigitalEmployeeFits,
  sendAccessRequests,
  setupMatchedGroups,
  setupTourActorId,
  setupRecommendations,
  SetupState,
  SetupStep,
  startSetup,
  undoAssignmentDecision,
} from './setupData';
import { recommendDigitalEmployees } from '../utils/recommendDigitalEmployees';
import { withStoryMapping } from './setup/setupStory.testkit';

/** The Admin chooses to connect sanctions screening (SYS-0002 exists only once sent). */
const sentScreening = (st: SetupState): SetupState => {
  const r = sendScreeningRequest(st, 'morgan-ellis');
  return r.ok ? r.next : st;
};

function ok(step: SetupStep): SetupState {
  if (!step.ok) throw new Error(step.reason);
  return step.next;
}

/** A set-up with the first five stages approved and the conflict settled by keeping Jun as AP lead. */
function atPeople(): SetupState {
  const s = withStoryMapping(startSetup());
  return {
    ...s,
    stage: 5,
    roles: { ...s.roles, mapping: 'approved', mappingApprovedById: 'elena-marsh' },
    systems: { erpTest: { source: 'simulated', counts: { suppliers: 86, purchaseOrders: 214, receipts: 190, bills: 208 }, note: null } },
    data: { snapshotAgreedById: 'claire-bennett' },
    policy: { loadedById: 'morgan-ellis', reviewedById: 'claire-bennett', approvedById: 'elena-marsh' },
  };
}

/** Every request confirmed by its decider, then People approved. */
function atDigital(): SetupState {
  let s = ok(sendAccessRequests(atPeople(), 'morgan-ellis'));
  for (const roleId of accessRequestRoleIds(s)) {
    s = ok(decideAccessRequest(s, accessRequestId(s, roleId), setupTourActorId(s, accessRequestDeciderRoleId(roleId)), 'approve', ''));
  }
  return ok(completePeopleStage(s));
}

describe('People (stage 6)', () => {
  // K15: one request per mapped role, not per group, since several groups may give one role.
  it('has one request per mapped role, with members agreeing with the groups that give the role', () => {
    const s = atPeople();
    const matched = setupMatchedGroups(s);
    expect([...accessRequestRoleIds(s)].sort()).toEqual([...new Set(matched.map((g) => g.roleId))].sort());
    for (const roleId of accessRequestRoleIds(s)) {
      const people = matched.filter((g) => g.roleId === roleId).reduce((n, g) => n + g.people, 0);
      expect(groupMembers(s, roleId).length, roleId).toBe(people);
    }
    // K16: a request has an id once it is sent, numbered in board order.
    expect(accessRequestId(s, 'ap-lead')).toBe('');
    expect(accessRequestId(ok(sendAccessRequests(s, 'morgan-ellis')), 'ap-lead')).toBe('ACC-0004');
    expect(accessRequestRoleIds(s)).not.toContain('ap-clerk');
    expect(accessRequestRoleIds(s)).toContain('receiving-clerk');
  });

  it('routes each request to the decider from resolveOwnerDecider: the owner, or the next in line for the CFO role', () => {
    expect(accessRequestDeciderRoleId('ap-lead')).toBe('controller');
    expect(accessRequestDeciderRoleId('cfo')).toBe(resolveOwnerDecider('cfo', ['admin']).decidingRoleId);
    expect(accessRequestDeciderRoleId('cfo')).toBe('controller');
  });

  it('applies the settled conflict: Jun stays in one group only', () => {
    const s = atPeople();
    expect(groupMembers(s, 'ap-lead').map((m) => m.name)).toContain('Jun Ishikawa');
    expect(groupMembers(s, 'supplier-master-lead').map((m) => m.name)).not.toContain('Jun Ishikawa');
  });

  // K16: the owner approves or sends back with a reason; "reject" is gone (Kiran 9.5 and s6 have approve and send back).
  it('lets only the role owner decide; the Admin sends and cannot approve', () => {
    const s = ok(sendAccessRequests(atPeople(), 'morgan-ellis'));
    const id = accessRequestId(s, 'ap-lead');
    expect(decideAccessRequest(s, id, 'morgan-ellis', 'approve', '').ok).toBe(false);
    expect(decideAccessRequest(s, id, 'david-patel', 'approve', '').ok).toBe(false);
    expect(decideAccessRequest(s, id, 'claire-bennett', 'send-back', ' ').ok).toBe(false);
    expect(decideAccessRequest(s, id, 'claire-bennett', 'approve', '').ok).toBe(true);
  });

  it('opens Digital employees only when every request is approved', () => {
    const s = ok(sendAccessRequests(atPeople(), 'morgan-ellis'));
    expect(completePeopleRefusal(s)).not.toBeNull();
    expect(atDigital().stage).toBe(6);
  });

  it('says what the role can and cannot do, from the access data', () => {
    const { will, wont } = roleAbilities(atPeople(), 'ap-lead');
    expect(will.some((w) => w.startsWith('Decide') && w.includes('duplicate invoice'))).toBe(true);
    expect(wont).toEqual(expect.arrayContaining(['Create or change a supplier', 'Release a payment', 'Change rules or limits']));
  });
});

describe('Recommended for Norvik (stage 7)', () => {
  const groupOf = (s: SetupState, name: string, holders?: Record<string, number>) =>
    setupRecommendations(s, { holders }).find((r) => r.name === name)?.group;

  it('groups the catalogue: Exceptions and Trade compliance analysts ready (K12), one waiting for a system, designed ones not yet with a reason', () => {
    const recs = setupRecommendations(atDigital());
    const by = Object.fromEntries(recs.map((r) => [r.name, r]));
    expect(by['Exceptions analyst'].group).toBe('ready');
    expect(by['Onboarding specialist'].group).toBe('ready-when');
    // The customs broker feed is connected read only in Systems, so it is ready now.
    expect(by['Trade compliance analyst'].group).toBe('ready');
    for (const name of ['Buying assistant', 'Payments and close analyst', 'Sourcing analyst']) {
      expect(by[name].group, name).toBe('not-yet');
      expect(by[name].reason, name).toMatch(/^Designed, not live\./);
    }
    // Only live employees are ready or ready-when (K12).
    expect(recs.filter((r) => r.group !== 'not-yet').map((r) => r.name).sort()).toEqual(
      ['Exceptions analyst', 'Onboarding specialist', 'Trade compliance analyst'].sort(),
    );
    expect(by['Exceptions analyst'].coversN).toBeLessThan(by['Exceptions analyst'].ofM);
  });

  it('moves a role with no holder to "Not recommended yet" with "No role to run under"', () => {
    const s = atDigital();
    const rec = setupRecommendations(s, { holders: { 'ap-lead': 0 } }).find((r) => r.name === 'Exceptions analyst')!;
    expect(rec.group).toBe('not-yet');
    expect(rec.reason).toMatch(/^No role to run under/);
    expect(groupOf(s, 'Trade compliance analyst', { 'trade-compliance-lead': 0 })).toBe('not-yet');
  });

  it('moves the Onboarding specialist to "Ready now" once sanctions screening is approved', () => {
    const s = atDigital();
    expect(approveScreening(sentScreening(s), 'morgan-ellis').ok).toBe(false);
    const after = ok(approveScreening(sentScreening(s), 'claire-bennett'));
    expect(groupOf(after, 'Onboarding specialist')).toBe('ready');
  });

  it('creates exactly one case for the role owner, with the same inputs, logged; the Admin never approves', () => {
    const s = atDigital();
    const rec = setupRecommendations(s).find((r) => r.name === 'Exceptions analyst')!;
    expect(proposeAssignment(enabledForTest(s), 'claire-bennett', rec).ok).toBe(false);
    const step = proposeAssignment(enabledForTest(s), 'morgan-ellis', rec);
    expect(step.ok && step.log.event).toMatch(/^ASG-0001: Morgan Ellis \(Admin\) proposed the Exceptions analyst/);
    const after = ok(step);
    expect(after.digital.assignments).toHaveLength(1);
    expect(after.digital.assignments[0]).toMatchObject({ id: 'ASG-0001', roleId: 'ap-lead', inputsKey: rec.inputsKey, status: 'waiting' });
    expect(proposeAssignment(enabledForTest(after), 'morgan-ellis', rec).ok).toBe(false);
    expect(assignmentDeciderRoleId('ap-lead')).toBe('controller');
    expect(decideAssignment(after, 'morgan-ellis', 'ASG-0001', 'approve', '').ok).toBe(false);
    expect(completeDigitalRefusal(after)).not.toBeNull();
    const approved = ok(decideAssignment(after, 'claire-bennett', 'ASG-0001', 'approve', ''));
    expect(approved.digital.assignments[0].status).toBe('approved');
    expect(ok(undoAssignmentDecision(approved, 'claire-bennett', 'ASG-0001')).digital.assignments[0].status).toBe('waiting');
    expect(ok(completeDigitalStage(approved)).stage).toBe(7);
  });

  it('hides a declined recommendation until an input changes', () => {
    const s = atDigital();
    const rec = setupRecommendations(s).find((r) => r.name === 'Onboarding specialist')!;
    expect(declineRecommendation(s, 'morgan-ellis', rec, '').ok).toBe(false);
    const declined = ok(declineRecommendation(s, 'morgan-ellis', rec, 'Not this quarter'));
    expect(setupRecommendations(declined).find((r) => r.name === 'Onboarding specialist')!.declined).toBe(true);
    // An input changes: sanctions screening is approved. It returns.
    const changed = ok(approveScreening(sentScreening(declined), 'claire-bennett'));
    const back = setupRecommendations(changed).find((r) => r.name === 'Onboarding specialist')!;
    expect(back.declined).toBe(false);
    expect(back.group).toBe('ready');
  });

  it('a role owner who declines the case also hides it until an input changes', () => {
    let s = atDigital();
    const rec = setupRecommendations(s).find((r) => r.name === 'Exceptions analyst')!;
    s = ok(proposeAssignment(enabledForTest(s), 'morgan-ellis', rec));
    expect(decideAssignment(s, 'claire-bennett', 'ASG-0001', 'decline', '').ok).toBe(false);
    s = ok(decideAssignment(s, 'claire-bennett', 'ASG-0001', 'decline', 'Wait for month-end'));
    expect(setupRecommendations(s).find((r) => r.name === 'Exceptions analyst')!.declined).toBe(true);
  });

  it('has the role owner propose a move-up, decided by the role above (K8, resolveOwnerDecider)', () => {
    let s = atDigital();
    const rec = setupRecommendations(s).find((r) => r.name === 'Exceptions analyst')!;
    s = ok(proposeAssignment(enabledForTest(s), 'morgan-ellis', rec));
    expect(proposeMoveUp(s, 'claire-bennett', 'ASG-0001').ok).toBe(false);
    s = ok(decideAssignment(s, 'claire-bennett', 'ASG-0001', 'approve', ''));
    expect(proposeMoveUp(s, 'morgan-ellis', 'ASG-0001').ok).toBe(false);
    s = ok(proposeMoveUp(s, 'claire-bennett', 'ASG-0001'));
    expect(s.digital.assignments[0].moveUp).toMatchObject({ id: 'MUP-0001', decidingRoleId: 'cfo' });
    expect(moveUpDeciderRoleId('ap-lead')).toBe('cfo');
  });

  // K17: designed digital employees count as fitting a role (Kiran 10.4 puts two under Buyer and Receiving clerk), so the
  // list follows the roster rather than naming those two roles.
  it('names the roles no digital employee fits', () => {
    expect(rolesNoDigitalEmployeeFits()).toEqual(expect.arrayContaining(['requester', 'budget-owner']));
    // D1 moved Buying assistant under Buyer and added Receiving assistant (designed) under Receiving clerk,
    // so neither Buyer nor Receiving clerk is a role no digital employee fits.
    expect(rolesNoDigitalEmployeeFits()).not.toContain('buyer');
    expect(rolesNoDigitalEmployeeFits()).not.toContain('receiving-clerk');
  });

  it('is a pure function: the same inputs give the same answer, with no score', () => {
    const inputs = {
      catalogue: [],
      roleMap: [],
      roles: {},
      systems: [],
      conflictPairs: [],
      declined: [],
    };
    expect(recommendDigitalEmployees(inputs)).toEqual([]);
    const a = setupRecommendations(atDigital());
    const b = setupRecommendations(atDigital());
    expect(a).toEqual(b);
    expect(JSON.stringify(a)).not.toMatch(/%|score|AI recommends/i);
  });
});
