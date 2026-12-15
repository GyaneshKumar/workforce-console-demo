import { describe, expect, it } from 'vitest';
import {
  accessRequestChecks,
  addPersonToRequest,
  removePersonFromRequest,
  accessRequestDeciderRoleId,
  accessRequestDifferences,
  accessRequestId,
  accessRequestRows,
  changeRoleScopeSource,
  completePeopleRefusal,
  completePeopleStage,
  confirmedMembers,
  decideAccessRequest,
  editAccessRequest,
  peopleBoardRoleIds,
  peopleBoardRows,
  setupRoleGaps,
  peopleCloseChecks,
  peopleFigures,
  peopleRowState,
  peopleWithNoRole,
  proposeByHand,
  proposedPeople,
  proposeMove,
  remindAccessRequest,
  reportWrongAssignment,
  resendAccessRequest,
  runSetupTourAction,
  SETUP_TOUR_SEND_BACK,
  sendAccessRequest,
  sendAccessRequests,
  setupHolderCount,
  setupHolds,
  setupRoleHolderIds,
  setupSignInIds,
  setupTourActorId,
  setupWaitingFor,
  startSetup,
  type SetupChange,
  type SetupState,
} from './setupData';
import { ok, withStoryMapping } from './setup/setupStory.testkit';
import { NORVIK_DE } from './setup/norvikDirectory';
import type { RoleId } from '../types/access';

const MORGAN = 'morgan-ellis';
const CLAIRE = 'claire-bennett';
const ELENA = 'elena-marsh';
const OWEN = 'owen-carter';

function done(change: SetupChange): SetupState {
  if (!change.ok) throw new Error(change.reason);
  return change.next;
}

/** Stages 1 to 5 approved on the story's mapping, with the role owners' accounts. */
function atPeople(): SetupState {
  const s = withStoryMapping(startSetup());
  return {
    ...s,
    stage: 5,
    roles: { ...s.roles, mapping: 'approved', mappingApprovedById: ELENA },
    accounts: [
      ...s.accounts,
      { personId: CLAIRE, kind: 'role-owner', since: 2 },
      { personId: OWEN, kind: 'role-owner', since: 2 },
    ],
  };
}

const keys = (s: SetupState, roleId: RoleId) => proposedPeople(s, roleId).map((p) => p.key);
const holderKeys = (s: SetupState, roleId: RoleId) => confirmedMembers(s, roleId).map((h) => h.key);

/** Every open request approved by its owner, as proposed. */
function approveAll(state: SetupState): SetupState {
  let s = state;
  for (const roleId of peopleBoardRoleIds()) {
    if (s.people.requests[roleId]?.status !== 'waiting') continue;
    const decider = setupTourActorId(s, accessRequestDeciderRoleId(roleId));
    s = ok(decideAccessRequest(s, accessRequestId(s, roleId), decider, 'approve', ''));
  }
  return s;
}

describe('People (K16): nothing is populated, people are proposed', () => {
  it('starts with no request sent and nobody with access beyond the invitation accounts and owners', () => {
    const s = atPeople();
    expect(Object.keys(s.people.requests)).toHaveLength(0);
    expect(peopleRowState(s, 'ap-lead')).toBe('not-sent');
    expect(peopleRowState(s, 'ap-clerk')).toBe('no-group');
    expect(setupSignInIds(s)).not.toContain('david-patel');
    const f = peopleFigures(s);
    expect(f.rolesApproved).toBe(0);
    expect(f.waiting).toBe(0);
    expect(f.noRole).toBe(peopleWithNoRole(s).length);
  });

  it('lets the first administrator move a person to another role, and only while neither request is with its owner', () => {
    const s = atPeople();
    expect(proposeMove(s, CLAIRE, 'kofi-mensah', 'trade-compliance-lead', 'ap-lead').ok).toBe(false);
    const moved = done(proposeMove(s, MORGAN, 'kofi-mensah', 'trade-compliance-lead', 'ap-lead'));
    expect(keys(moved, 'trade-compliance-lead')).not.toContain('kofi-mensah');
    expect(keys(moved, 'ap-lead')).toContain('kofi-mensah');
    expect(proposedPeople(moved, 'ap-lead').find((p) => p.key === 'kofi-mensah')?.origin).toBe('move');
    // Moving back undoes the move.
    const back = done(proposeMove(moved, MORGAN, 'kofi-mensah', 'ap-lead', 'trade-compliance-lead'));
    expect(back.people.moves).toHaveLength(0);
    const sent = ok(sendAccessRequest(moved, MORGAN, 'ap-lead'));
    expect(proposeMove(sent, MORGAN, 'david-patel', 'ap-lead', 'controller').ok).toBe(false);
    // The send log names the change from the mapping.
    const step = sendAccessRequest(moved, MORGAN, 'ap-lead');
    expect(step.ok && step.log.event).toMatch(/Kofi Mensah moved here from Trade compliance lead/);
  });

  it('proposes people by hand for a role no group gives, and sends a normal request', () => {
    const s = atPeople();
    const pick = peopleWithNoRole(s)[0];
    const byHand = done(proposeByHand(s, MORGAN, 'ap-clerk', [pick.key]));
    expect(peopleRowState(byHand, 'ap-clerk')).toBe('not-sent');
    expect(peopleWithNoRole(byHand).map((p) => p.key)).not.toContain(pick.key);
    expect(proposeByHand(s, MORGAN, 'ap-clerk', ['not-read']).ok).toBe(false);
    const sent = ok(sendAccessRequest(byHand, MORGAN, 'ap-clerk'));
    expect(peopleRowState(sent, 'ap-clerk')).toBe('waiting');
  });
});

describe('People (K16): the role owner edits, approves or sends back', () => {
  const sent = () => ok(sendAccessRequests(atPeople(), MORGAN));

  it('sends every unsent request at once, each with an id, waiting on its owner', () => {
    const s = sent();
    expect(peopleFigures(s).waiting).toBe(peopleBoardRoleIds().filter((id) => s.people.requests[id]).length);
    expect(accessRequestId(s, 'ap-lead')).toMatch(/^ACC-\d{4}$/);
    expect(setupWaitingFor(s, CLAIRE).some((i) => i.title === 'Who holds the AP lead role?')).toBe(true);
  });

  it('accepts the owner edits only from the owner, each with its checks, and logs each difference on approval', () => {
    let s = sent();
    const id = accessRequestId(s, 'ap-lead');
    expect(editAccessRequest(s, id, MORGAN, { kind: 'cover', key: 'marta-nowak', cover: true }).ok).toBe(false);
    expect(editAccessRequest(s, id, CLAIRE, { kind: 'leave-out', key: 'jun-ishikawa', reason: ' ' }).ok).toBe(false);
    s = done(editAccessRequest(s, id, CLAIRE, { kind: 'leave-out', key: 'jun-ishikawa', reason: 'Moves to supplier master next month' }));
    // Scope inside the role's own stages only.
    expect(editAccessRequest(s, id, CLAIRE, { kind: 'scope', key: 'marta-nowak', scope: { stages: ['source'], categories: 'all', entities: 'all' } }).ok).toBe(false);
    s = done(editAccessRequest(s, id, CLAIRE, { kind: 'scope', key: 'marta-nowak', scope: { stages: ['invoice', 'pay'], categories: 'all', entities: [NORVIK_DE] } }));
    s = done(editAccessRequest(s, id, CLAIRE, { kind: 'cover', key: 'marta-nowak', cover: true }));
    expect(editAccessRequest(s, id, CLAIRE, { kind: 'add-exception', key: 'tom-gallagher', reason: '' }).ok).toBe(false);
    s = done(editAccessRequest(s, id, CLAIRE, { kind: 'add-exception', key: 'tom-gallagher', reason: 'Covers invoice queries for the East plant on Fridays' }));
    expect(accessRequestDifferences(s, 'ap-lead')).toHaveLength(4);
    expect(accessRequestChecks(s, 'ap-lead').some((c) => c.text === 'The role has a holder and a cover')).toBe(true);
    // Tom Gallagher is also proposed as Receiving clerk: allowed with AP lead, so no blocking check.
    expect(accessRequestChecks(s, 'ap-lead').some((c) => c.blocks)).toBe(false);

    const step = decideAccessRequest(s, id, CLAIRE, 'approve', '');
    if (!step.ok) throw new Error(step.reason);
    expect(step.log.event).toMatch(/4 differences from the proposal/);
    expect(step.more?.map((l) => l.event).join('\n')).toMatch(/Jun Ishikawa left out. Reason: Moves to supplier master next month/);
    const after = step.next;
    expect(holderKeys(after, 'ap-lead')).toEqual(['david-patel', 'marta-nowak', 'tom-gallagher']);
    expect(confirmedMembers(after, 'ap-lead').find((h) => h.key === 'marta-nowak')).toMatchObject({ cover: true, scope: { entities: [NORVIK_DE] } });
    // Access at once: the approved people can sign in, the person left out cannot hold the role.
    expect(setupSignInIds(after)).toContain('david-patel');
    expect(setupRoleHolderIds(after, 'ap-lead')).toContain('tom-gallagher');
    expect(setupHolds(after, 'jun-ishikawa', 'ap-lead')).toBe(false);
    expect(peopleFigures(after).rolesApproved).toBe(1);
  });

  it('blocks approval when an exception would give a person a conflicting pair', () => {
    let s = sent();
    const id = accessRequestId(s, 'ap-lead');
    s = done(editAccessRequest(s, id, CLAIRE, { kind: 'add-exception', key: 'rafael-costa', reason: 'Knows the suppliers' }));
    expect(accessRequestChecks(s, 'ap-lead').find((c) => c.blocks)?.text).toMatch(/Rafael Costa also holds Supplier master lead/);
    expect(decideAccessRequest(s, id, CLAIRE, 'approve', '').ok).toBe(false);
    s = done(editAccessRequest(s, id, CLAIRE, { kind: 'leave-out', key: 'rafael-costa', reason: 'Conflict' }));
    expect(decideAccessRequest(s, id, CLAIRE, 'approve', '').ok).toBe(true);
  });

  it('sends back with the owner\'s own words; the first administrator changes the scope source and proposes again', () => {
    let s = sent();
    const id = accessRequestId(s, 'buyer');
    expect(decideAccessRequest(s, id, OWEN, 'send-back', '').ok).toBe(false);
    s = ok(decideAccessRequest(s, id, OWEN, 'send-back', 'Scope buyers by category'));
    expect(peopleRowState(s, 'buyer')).toBe('sent-back');
    expect(s.people.requests.buyer?.reason).toBe('Scope buyers by category');
    expect(peopleFigures(s).sentBack).toBe(1);
    expect(setupWaitingFor(s, MORGAN).some((i) => /Owen Carter asked for a change to Buyer/.test(i.title))).toBe(true);
    const before = proposedPeople(s, 'buyer').find((p) => p.key === 'buyer-na-2')?.scope.categories;
    s = done(changeRoleScopeSource(s, MORGAN, 'buyer', 'category'));
    expect(proposedPeople(s, 'buyer').find((p) => p.key === 'buyer-na-2')?.scope.categories).not.toEqual(before);
    s = ok(resendAccessRequest(s, MORGAN, 'buyer'));
    expect(s.people.requests.buyer).toMatchObject({ status: 'waiting', round: 2, id });
    expect(s.people.requests.buyer?.history[0].reason).toBe('Scope buyers by category');
  });

  it('reminds an owner, logged; only the first administrator', () => {
    const s = sent();
    expect(remindAccessRequest(s, CLAIRE, 'ap-lead').ok).toBe(false);
    const step = remindAccessRequest(s, MORGAN, 'ap-lead');
    expect(step.ok && step.log.event).toMatch(/reminded Claire Bennett/);
  });

  it('closes only when every role with people is approved; roles with none are listed as gaps', () => {
    const s = sent();
    expect(completePeopleRefusal(s)).toMatch(/^Waiting on/);
    const all = approveAll(s);
    expect(completePeopleRefusal(all)).toBeNull();
    expect(peopleCloseChecks(all).some((c) => /AP clerk/.test(c.text))).toBe(true);
    expect(ok(completePeopleStage(all)).stage).toBe(6);
  });
});

describe('People (K16): every change flows to the later stages', () => {
  it('gives different holders, sign-ins and counts for two different runs', () => {
    const base = ok(sendAccessRequests(atPeople(), MORGAN));
    const id = accessRequestId(base, 'ap-lead');
    const runA = ok(completePeopleStage(approveAll(base)));
    let b = done(editAccessRequest(base, id, CLAIRE, { kind: 'leave-out', key: 'marta-nowak', reason: 'On leave' }));
    b = done(editAccessRequest(b, id, CLAIRE, { kind: 'leave-out', key: 'jun-ishikawa', reason: 'Moves team' }));
    const runB = ok(completePeopleStage(approveAll(b)));
    expect(setupHolderCount(runA, 'ap-lead')).toBe(3);
    expect(setupHolderCount(runB, 'ap-lead')).toBe(1);
    expect(setupRoleHolderIds(runB, 'ap-lead')).toEqual(['david-patel']);
    expect(runB.accounts.length).toBeLessThanOrEqual(runA.accounts.length);
  });
});

describe('People (K16), path B: managed in the IAM tool', () => {
  function iamAtPeople(): SetupState {
    const s = startSetup();
    return {
      ...s,
      stage: 5,
      directory: { ...s.directory, source: 'iam-roles', syncCount: 1 },
      roles: { ...s.roles, mapping: 'approved', mappingApprovedById: ELENA },
      iam: {
        tool: 'SailPoint',
        publishedRoleIds: ['ap-lead', 'controller'],
        people: [
          { key: CLAIRE, personId: CLAIRE, name: 'Claire Bennett', roleIds: ['controller'], scopeText: 'Norvik US' },
          { key: 'david-patel', personId: 'david-patel', name: 'David Patel', roleIds: ['ap-lead'], scopeText: 'Norvik US' },
        ],
      },
    };
  }

  it('is read only for everyone: no move, no edit, no send back; the owner acknowledges or reports a wrong assignment', () => {
    let s = iamAtPeople();
    expect(proposeMove(s, MORGAN, 'david-patel', 'ap-lead', 'controller').ok).toBe(false);
    s = ok(sendAccessRequests(s, MORGAN));
    const id = accessRequestId(s, 'ap-lead');
    expect(editAccessRequest(s, id, CLAIRE, { kind: 'cover', key: 'david-patel', cover: true }).ok).toBe(false);
    expect(decideAccessRequest(s, id, CLAIRE, 'send-back', 'Wrong').ok).toBe(false);
    const report = reportWrongAssignment(s, id, CLAIRE, 'david-patel', 'Should be AP clerk');
    expect(report.ok && report.log.event).toMatch(/sent to SailPoint/);
    if (!report.ok) return;
    const ack = decideAccessRequest(report.next, id, CLAIRE, 'approve', '');
    expect(ack.ok && ack.log.event).toMatch(/acknowledged David Patel/);
    expect(accessRequestRows(report.next, 'ap-lead')[0].origin).toBe('iam');
  });
});

describe('People (K16): the onboarding tour performs the edits on Next', () => {
  it('sends, has the owner mark a cover and approve, has another owner send back, then acts on the reason and closes', () => {
    let s = ok(runSetupTourAction(atPeople(), 'setup-send-requests'));
    expect(peopleFigures(s).waiting).toBeGreaterThan(0);
    s = ok(runSetupTourAction(s, 'setup-confirm-tour-request'));
    expect(confirmedMembers(s, 'ap-lead').find((h) => h.key === 'marta-nowak')?.cover).toBe(true);
    expect(s.people.requests[SETUP_TOUR_SEND_BACK.roleId]).toMatchObject({ status: 'sent-back', reason: SETUP_TOUR_SEND_BACK.reason });
    s = ok(runSetupTourAction(s, 'setup-confirm-other-requests'));
    expect(s.stage).toBe(6);
    expect(s.people.requests[SETUP_TOUR_SEND_BACK.roleId]).toMatchObject({ status: 'approved', round: 2 });
    expect(confirmedMembers(s, 'buyer').find((h) => h.key === 'buyer-na-2')?.scope.categories).not.toBe('all');
  });
});

describe('QA: a sent-back request can take back a person another role holds', () => {
  it('adds Johanna back to Buyer, which reopens the approved Receiving clerk request with the reason', () => {
    let s = done(proposeMove(atPeople(), MORGAN, 'buyer-eu-6', 'buyer', 'receiving-clerk'));
    s = ok(sendAccessRequests(s, MORGAN));
    const rc = accessRequestDeciderRoleId('receiving-clerk');
    const rcDecider = setupRoleHolderIds(s, rc)[0];
    s = ok(decideAccessRequest(s, accessRequestId(s, 'receiving-clerk'), rcDecider, 'approve', ''));
    const bd = setupRoleHolderIds(s, accessRequestDeciderRoleId('buyer'))[0];
    s = ok(decideAccessRequest(s, accessRequestId(s, 'buyer'), bd, 'send-back', 'keep her as Buyer'));
    expect(keys(s, 'buyer')).not.toContain('buyer-eu-6');
    s = ok(addPersonToRequest(s, MORGAN, 'buyer', 'buyer-eu-6'));
    expect(keys(s, 'buyer')).toContain('buyer-eu-6');
    expect(keys(s, 'receiving-clerk')).not.toContain('buyer-eu-6');
    const reopened = s.people.requests['receiving-clerk'];
    expect(reopened?.status).toBe('waiting');
    expect(reopened?.reopenedReason).toBe('Johanna Berg moved back to Buyer');
    // And the Admin can take a person out of the sent-back request again.
    s = ok(removePersonFromRequest(s, MORGAN, 'buyer', 'buyer-eu-6'));
    expect(keys(s, 'buyer')).not.toContain('buyer-eu-6');
    s = ok(addPersonToRequest(s, MORGAN, 'buyer', 'buyer-eu-6'));
    expect(keys(s, 'buyer')).toContain('buyer-eu-6');
  });
});

describe('stage 6 table and role gaps', () => {
  it("the table's gap rows equal setupRoleGaps, each with its reason", () => {
    const s = atPeople();
    const gapRows = peopleBoardRows(s).flatMap((r) => (r.gap ? [r.gap] : []));
    const byRole = (a: { roleId: string }, b: { roleId: string }) => a.roleId.localeCompare(b.roleId);
    expect([...gapRows].sort(byRole)).toEqual([...setupRoleGaps(s)].sort(byRole));
    expect(gapRows.length).toBeGreaterThan(0);
    for (const g of gapRows) expect(g.reason.length).toBeGreaterThan(0);
  });
});
