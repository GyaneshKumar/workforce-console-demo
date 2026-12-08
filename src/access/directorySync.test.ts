import { afterEach, describe, expect, it } from 'vitest';
import { ROLE_ASSIGNMENTS } from '../data/access/assignments';
import {
  DIRECTORY_JOINER_ID,
  DIRECTORY_LEAVER_ID,
  DIRECTORY_MOVER_ID,
  NORVIK_DIRECTORY,
  NORVIK_GROUP_MAPPING,
  type DirectoryRecord,
} from '../data/access/directory';
import { ROLES } from '../data/access/roles';
import { resolveOwnerDecider } from '../data/access/authority';
import { withPeopleRequestCases } from './peopleRequestCases';

import { PEOPLE, POST_CYCLE_CASES } from '../data/mockData';
import type { RoleAssignment } from '../types/access';
import { can, holdersOf, rolesOf } from './can';
import {
  accessRequestDecider,
  decideAccessRequest,
  raiseAccessRequest,
  releaseClaimsOf,
  removeAccess,
  syncDirectory,
  type AccessRequest,
} from './directorySync';
import { applyLiveAccess, resetLiveAccess, seededAssignments } from './liveAccess';
import { ask } from './askFilter';
import { RECORDED_ANSWERS } from '../data/askAnswers';
import { queueFor } from './queue';

const NOW = '2026-11-17T11:30';
const morgan = { id: 'morgan-ellis' };
const claire = { id: 'claire-bennett' };
const elena = { id: 'elena-marsh' };
const owen = { id: 'owen-carter' };

afterEach(() => resetLiveAccess());

/** The directory as of the last sync: today's records without the three changes. */
const lastSync: DirectoryRecord[] = NORVIK_DIRECTORY.filter((r) => r.id !== DIRECTORY_JOINER_ID).map((r) => {
  if (r.id === DIRECTORY_LEAVER_ID) return { ...r, status: 'active' as const };
  if (r.id === DIRECTORY_MOVER_ID) return { ...r, groups: ['SG-Receiving'] };
  return r;
});

const joinerRequest = (raiser = morgan): AccessRequest => {
  const result = syncDirectory(NORVIK_DIRECTORY, NORVIK_GROUP_MAPPING, seededAssignments());
  const joiner = result.joiners[0];
  const raised = raiseAccessRequest({
    id: 'ACC-0101',
    kind: 'joiner',
    personId: joiner.personId,
    roleId: joiner.add[0].roleId,
    scope: joiner.add[0].scope,
    group: joiner.add[0].group,
    raiser,
    at: NOW,
    heldRoleIds: [],
  });
  if (!raised.ok) throw new Error(raised.why);
  return raised.request;
};

describe('syncDirectory (K10)', () => {
  it('finds nothing to change when the directory matches the last sync', () => {
    const r = syncDirectory(lastSync, NORVIK_GROUP_MAPPING, seededAssignments());
    expect([r.joiners, r.movers, r.leavers, r.conflicts]).toEqual([[], [], [], []]);
  });

  it('finds one joiner, one mover and one leaver in today\'s directory', () => {
    const r = syncDirectory(NORVIK_DIRECTORY, NORVIK_GROUP_MAPPING, seededAssignments());
    expect(r.joiners.map((c) => c.personId)).toEqual([DIRECTORY_JOINER_ID]);
    expect(r.joiners[0].add.map((a) => a.roleId)).toEqual(['ap-lead']);
    expect(r.joiners[0].add[0].scope).toEqual({ stages: ['invoice', 'pay'], categories: 'all', entities: ['Norvik Technologies Inc. (US)'] });
    expect(r.movers.map((c) => c.personId)).toEqual([DIRECTORY_MOVER_ID]);
    expect(r.movers[0].add.map((a) => a.roleId)).toEqual(['buyer']);
    expect(r.movers[0].remove).toEqual(['receiving-clerk']);
    expect(r.leavers.map((c) => c.personId)).toEqual([DIRECTORY_LEAVER_ID]);
    expect(r.leavers[0].remove).toEqual(['buyer']);
  });

  it('gives no access to people in no mapped group', () => {
    const r = syncDirectory(NORVIK_DIRECTORY, NORVIK_GROUP_MAPPING, seededAssignments());
    const changed = [...r.joiners, ...r.movers, ...r.leavers].map((c) => c.personId);
    for (const id of ['ben-okoro', 'ana-sousa', 'chloe-martin']) expect(changed).not.toContain(id);
  });

  it('reports a conflict when the directory puts one person in two groups a rule keeps apart', () => {
    const both = NORVIK_DIRECTORY.map((r) => (r.id === DIRECTORY_JOINER_ID ? { ...r, groups: [...r.groups, 'SG-SupplierMaster-Leads'] } : r));
    const r = syncDirectory(both, NORVIK_GROUP_MAPPING, seededAssignments());
    expect(r.conflicts).toHaveLength(1);
    expect(r.conflicts[0].personId).toBe(DIRECTORY_JOINER_ID);
    expect(r.conflicts[0].conflict.rule).toBe(1);
  });

  it('reports the roles with no group, and a role the leaver and the mover leave with no holder', () => {
    const r = syncDirectory(NORVIK_DIRECTORY, NORVIK_GROUP_MAPPING, seededAssignments());
    const noGroup = r.gaps.filter((g) => g.why === 'no-group').map((g) => g.roleId).sort();
    expect(noGroup).toEqual(ROLES.filter((x) => x.directoryGroups.length === 0).map((x) => x.id).sort());
    expect(r.gaps.filter((g) => g.why === 'no-holder').map((g) => g.roleId).sort()).toEqual(['buyer', 'receiving-clerk']);
  });

  it('never changes an assignment held as an exception', () => {
    const withException: RoleAssignment[] = [
      ...seededAssignments(),
      { personId: 'david-patel', roleId: 'requester', scope: { stages: ['need'], categories: 'all', entities: 'all' }, source: 'exception', approvedBy: 'elena-marsh' },
    ];
    const r = syncDirectory(lastSync, NORVIK_GROUP_MAPPING, withException);
    expect(r.movers).toEqual([]);
  });
});

describe('access requests (K10 walk-through)', () => {
  it('a joiner becomes a request for the owner of the role: AP lead goes to the Controller', () => {
    const req = joinerRequest();
    expect(req.deciderRoleId).toBe('controller');
    expect(req.raisedByRoleIds).toEqual(['admin']);
    expect(req.status).toBe('waiting');
  });

  it('only a holder of people.propose may raise one', () => {
    const r = raiseAccessRequest({
      id: 'x', kind: 'add-role', personId: DIRECTORY_JOINER_ID, roleId: 'ap-lead',
      scope: { stages: ['invoice'], categories: 'all', entities: 'all' }, group: 'SG-AP-Leads', raiser: claire, at: NOW, heldRoleIds: [],
    });
    expect(r.ok).toBe(false);
  });

  it('Supplier master lead is refused for the same person, with the rule\'s reason', () => {
    const r = raiseAccessRequest({
      id: 'x', kind: 'add-role', personId: DIRECTORY_JOINER_ID, roleId: 'supplier-master-lead',
      scope: { stages: ['source'], categories: 'all', entities: 'all' }, group: 'SG-SupplierMaster-Leads', raiser: morgan, at: NOW,
      heldRoleIds: ['ap-lead'],
    });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.why).toContain('Supplier master lead cannot be added.');
    expect(r.conflict?.rule).toBe(1);
  });

  it('an exception to a conflict rule needs a reason and goes to the role owner, as a case', () => {
    const base = {
      id: 'x', kind: 'exception' as const, personId: DIRECTORY_JOINER_ID, roleId: 'supplier-master-lead' as const,
      scope: { stages: ['source' as const], categories: 'all' as const, entities: 'all' as const }, group: null, raiser: morgan, at: NOW,
      heldRoleIds: ['ap-lead' as const],
    };
    expect(raiseAccessRequest(base).ok).toBe(false);
    const r = raiseAccessRequest({ ...base, reason: 'Covers leave for four weeks.' });
    if (!r.ok) throw new Error(r.why);
    const morganRoles = rolesOf(morgan);
    const owner = resolveOwnerDecider('supplier-master-lead', morganRoles).decidingRoleId;
    expect(r.request.deciderRoleId).toBe(owner);
    expect(r.request.overridesRule?.rule).toBe(1);
    expect(accessRequestDecider('exception', 'supplier-master-lead', ['controller'])).toBe(resolveOwnerDecider('supplier-master-lead', ['controller']).decidingRoleId);
    // Routed like any other request: one open case, decided by the role route() gives it.
    const cases = withPeopleRequestCases([], [r.request], (id) => id);
    expect(cases).toHaveLength(1);
    expect(cases?.[0].peopleRequest?.requestId).toBe('x');
    expect(cases?.[0].decidingRoleId).toBe(owner);
  });

  it('the Admin who raised it cannot approve it; another role owner cannot either', () => {
    const req = joinerRequest();
    expect(decideAccessRequest(req, morgan, 'approve', '', NOW, seededAssignments()).ok).toBe(false);
    expect(decideAccessRequest(req, owen, 'approve', '', NOW, seededAssignments()).ok).toBe(false);
    expect(decideAccessRequest(req, elena, 'approve', '', NOW, seededAssignments()).ok).toBe(false);
  });

  it('rejecting needs a reason and changes no assignment', () => {
    const req = joinerRequest();
    expect(decideAccessRequest(req, claire, 'reject', '', NOW, seededAssignments()).ok).toBe(false);
    const r = decideAccessRequest(req, claire, 'reject', 'Starts next month.', NOW, seededAssignments());
    expect(r.ok && r.request.status).toBe('rejected');
    expect(r.ok && r.assignments).toEqual(seededAssignments());
  });

  it('the owner approves, and the new person sees the AP lead queue', () => {
    const req = joinerRequest();
    const r = decideAccessRequest(req, claire, 'approve', '', NOW, seededAssignments());
    if (!r.ok) throw new Error(r.why);
    expect(r.request.decision).toMatchObject({ personId: 'claire-bennett', roleId: 'controller' });
    applyLiveAccess(r.assignments, []);
    expect(holdersOf('ap-lead')).toEqual(['david-patel', DIRECTORY_JOINER_ID]);
    const amara = queueFor({ id: DIRECTORY_JOINER_ID }, POST_CYCLE_CASES);
    const david = queueFor({ id: 'david-patel' }, POST_CYCLE_CASES);
    const ids = (q: typeof amara) => [q.toDecide, q.information, q.readOnly].map((l) => l.map((c) => c.id));
    expect(ids(amara)).toEqual(ids(david));
    expect(amara.information.length).toBeGreaterThan(0);
    // The assignment records its directory group.
    const added = ROLE_ASSIGNMENTS.find((a) => a.personId === DIRECTORY_JOINER_ID);
    expect(added?.source).toBe('directory');
    // K10: every assignment shows its source group, and an approved request its approver.
    expect(added?.approvedBy).toBe('claire-bennett');
  });

  it('K10 with K11: once approved, Amara Osei gets Ask answers within her AP lead access, as David does', () => {
    const r = decideAccessRequest(joinerRequest(), claire, 'approve', '', NOW, seededAssignments());
    if (!r.ok) throw new Error(r.why);
    expect(ask({ id: DIRECTORY_JOINER_ID }, 'Which invoices are waiting on a person today?', POST_CYCLE_CASES).kind).toBe('refusal');
    applyLiveAccess(r.assignments, []);
    for (const a of RECORDED_ANSWERS) {
      expect(ask({ id: DIRECTORY_JOINER_ID }, a.prompt, POST_CYCLE_CASES), a.id).toEqual(ask({ id: 'david-patel' }, a.prompt, POST_CYCLE_CASES));
    }
    expect(ask({ id: DIRECTORY_JOINER_ID }, 'Which invoices are waiting on a person today?', POST_CYCLE_CASES).kind).toBe('answer');
    expect(ask({ id: DIRECTORY_JOINER_ID }, 'Where does Semiconductors sourcing stand?', POST_CYCLE_CASES).kind).toBe('refusal');
  });

  it('an approved exception is labelled with its approver', () => {
    const raised = raiseAccessRequest({
      id: 'x', kind: 'exception', personId: 'david-patel', roleId: 'supplier-master-lead',
      scope: { stages: ['source'], categories: 'all', entities: 'all' }, group: null, raiser: morgan, at: NOW,
      heldRoleIds: ['ap-lead'], reason: 'Covers leave.',
    });
    if (!raised.ok) throw new Error(raised.why);
    expect(decideAccessRequest(raised.request, claire, 'approve', '', NOW, seededAssignments()).ok).toBe(false);
    const r = decideAccessRequest(raised.request, claire, 'approve', 'Four weeks only.', NOW, seededAssignments());
    expect(r.ok && r.assignments.find((a) => a.personId === 'david-patel' && a.roleId === 'supplier-master-lead')).toMatchObject({
      source: 'exception',
      approvedBy: 'claire-bennett',
    });
  });

  it('a mover\'s old role ends when the new one is approved, decided by the owner of the new role', () => {
    const r = syncDirectory(NORVIK_DIRECTORY, NORVIK_GROUP_MAPPING, seededAssignments());
    const mover = r.movers[0];
    const raised = raiseAccessRequest({
      id: 'x', kind: 'mover', personId: mover.personId, roleId: 'buyer', scope: mover.add[0].scope, removeRoleIds: mover.remove,
      group: mover.add[0].group, raiser: morgan, at: NOW, heldRoleIds: ['receiving-clerk'],
    });
    if (!raised.ok) throw new Error(raised.why);
    expect(raised.request.deciderRoleId).toBe('procurement-operations-lead');
    const d = decideAccessRequest(raised.request, owen, 'approve', '', NOW, seededAssignments());
    if (!d.ok) throw new Error(d.why);
    expect(d.assignments.filter((a) => a.personId === DIRECTORY_MOVER_ID).map((a) => a.roleId)).toEqual(['buyer']);
  });
});

describe('leaver and remove access (K10)', () => {
  it('removing access ends every role the person holds', () => {
    const next = removeAccess(seededAssignments(), DIRECTORY_LEAVER_ID);
    expect(next.some((a) => a.personId === DIRECTORY_LEAVER_ID)).toBe(false);
    expect(next).toHaveLength(seededAssignments().length - 1);
  });

  it('a claimed case is unclaimed and visible to the other holder', () => {
    // A second AP lead holds a claim on an AP lead case; their access is removed.
    const approved = decideAccessRequest(joinerRequest(), claire, 'approve', '', NOW, seededAssignments());
    if (!approved.ok) throw new Error(approved.why);
    applyLiveAccess(approved.assignments, []);
    const apCase = {
      ...POST_CYCLE_CASES.find((c) => c.id === 'S2P-6105')!,
      id: 'TEST-AP',
      caseType: 'invoice-match-exception' as const,
      decidingRoleId: 'ap-lead' as const,
      category: undefined,
      claimedBy: { personId: DIRECTORY_JOINER_ID, at: '11:00' },
    };
    const closed = { ...apCase, id: 'TEST-DONE', status: 'Resolved' as const };
    const { cases, released } = releaseClaimsOf([apCase, closed], DIRECTORY_JOINER_ID);
    expect(released).toEqual(['TEST-AP']);
    expect(cases[0].claimedBy).toBeUndefined();
    expect(cases[1].claimedBy).toBeDefined();
    applyLiveAccess(removeAccess(ROLE_ASSIGNMENTS, DIRECTORY_JOINER_ID), []);
    expect(queueFor({ id: 'david-patel' }, cases).toDecide.map((c) => c.id)).toContain('TEST-AP');
    expect(can({ id: DIRECTORY_JOINER_ID }, 'case.view', { caseId: 'TEST-AP', stage: 'invoice' }).allowed).toBe(false);
  });

  it('Reset puts back the seeded assignments and people', () => {
    applyLiveAccess(removeAccess(seededAssignments(), 'david-patel'), [{ ...PEOPLE[0], id: DIRECTORY_JOINER_ID }]);
    expect(PEOPLE.some((p) => p.id === DIRECTORY_JOINER_ID)).toBe(true);
    resetLiveAccess();
    expect(ROLE_ASSIGNMENTS).toEqual(seededAssignments());
    expect(PEOPLE.some((p) => p.id === DIRECTORY_JOINER_ID)).toBe(false);
  });
});
