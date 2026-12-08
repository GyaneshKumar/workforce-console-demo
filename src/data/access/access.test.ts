import { describe, expect, it } from 'vitest';
import { ALL_CASE_TYPES, ALL_ROLE_IDS, type ConflictPair, type RoleId } from '../../types/access';
import { PEOPLE } from '../mockData';
import { ROLE_ASSIGNMENTS, S2P_PERSONA_IDS } from './assignments';
import { AUTHORITY_ROWS, CASE_TYPE_FLOOR } from './authority';
import { ACCEPTED_CONFLICT_PAIRS, CONFLICT_PAIRS } from './conflicts';
import { ROLES, ROLES_BY_ID } from './roles';
import { DEFAULT_TIME_LIMIT_HOURS, ROUTING_ROWS } from './routing';

const roleIds = new Set<string>(ROLES.map((r) => r.id));

function holdsPair(held: RoleId[], pair: ConflictPair): boolean {
  if (!held.includes(pair.b)) return false;
  const others = held.filter((r) => r !== pair.b);
  if (pair.a === 'any-other-role') return others.length > 0;
  if (pair.a === 'any-deciding-role') return others.some((r) => ROLES_BY_ID[r].decidesCases);
  return others.includes(pair.a);
}

function rolesOfPerson(personId: string): RoleId[] {
  return [...new Set(ROLE_ASSIGNMENTS.filter((a) => a.personId === personId).map((a) => a.roleId))];
}

describe('roles', () => {
  it('defines every role id exactly once', () => {
    expect(ROLES.map((r) => r.id).sort()).toEqual([...ALL_ROLE_IDS].sort());
  });

  it('every ownerRoleId and roleAboveId resolves to a role', () => {
    for (const role of ROLES) {
      expect(roleIds.has(role.ownerRoleId), `${role.id} owner ${role.ownerRoleId}`).toBe(true);
      if (role.roleAboveId !== null) {
        expect(roleIds.has(role.roleAboveId), `${role.id} above ${role.roleAboveId}`).toBe(true);
      }
    }
  });

  it('has owner, role above and group as in the Roles table', () => {
    const expected: Record<RoleId, [RoleId, RoleId | null, string | null, boolean]> = {
      cfo: ['cfo', null, 'SG-Finance-CFO', true],
      controller: ['cfo', 'cfo', 'SG-Finance-Controllers', true],
      'trade-compliance-lead': ['controller', 'controller', 'SG-TradeCompliance-Leads', true],
      'ap-lead': ['controller', 'controller', 'SG-AP-Leads', true],
      'category-manager': ['procurement-operations-lead', 'procurement-operations-lead', 'SG-Procurement-CategoryMgrs', true],
      'supplier-master-lead': ['controller', 'controller', 'SG-SupplierMaster-Leads', true],
      'procurement-operations-lead': ['cfo', 'controller', 'SG-Procurement-OpsLeads', true],
      buyer: ['procurement-operations-lead', 'procurement-operations-lead', 'SG-Procurement-Buyers', false],
      'receiving-clerk': ['procurement-operations-lead', 'procurement-operations-lead', 'SG-Receiving', false],
      admin: ['cfo', 'cfo', 'SG-WFC-Admins', false],
      auditor: ['cfo', null, 'SG-InternalAudit', false],
      requester: ['cfo', 'controller', null, false],
      'budget-owner': ['cfo', 'controller', null, true],
      'ap-clerk': ['cfo', 'controller', null, false],
    };
    for (const role of ROLES) {
      const [owner, above, group, decides] = expected[role.id];
      expect([role.ownerRoleId, role.roleAboveId, role.directoryGroup, role.decidesCases], role.id).toEqual([
        owner, above, group, decides,
      ]);
    }
  });

  it('auditor is read-only and only roles that decide cases can decide', () => {
    expect(ROLES_BY_ID.auditor.readOnly).toBe(true);
    for (const role of ROLES) {
      expect(role.permissions.includes('case.decide'), role.id).toBe(role.decidesCases);
      expect(new Set(role.permissions).size, `${role.id} duplicate permission`).toBe(role.permissions.length);
    }
  });
});

describe('assignments', () => {
  it('every assignment names a seeded person and a defined role', () => {
    const personIds = new Set(PEOPLE.map((p) => p.id));
    for (const a of ROLE_ASSIGNMENTS) {
      expect(personIds.has(a.personId), a.personId).toBe(true);
      expect(roleIds.has(a.roleId), a.roleId).toBe(true);
    }
  });

  it('Leila Haddad and Nadia Reyes are seeded people', () => {
    expect(PEOPLE.find((p) => p.id === 'leila-haddad')?.name).toBe('Leila Haddad');
    expect(PEOPLE.find((p) => p.id === 'nadia-reyes')?.name).toBe('Nadia Reyes');
  });

  it('every seeded Source to Pay persona has at least one assignment', () => {
    for (const personId of S2P_PERSONA_IDS) {
      expect(rolesOfPerson(personId).length, personId).toBeGreaterThan(0);
    }
  });

  it('every role in the Roles table with a seeded holder has one', () => {
    const held = new Set(ROLE_ASSIGNMENTS.map((a) => a.roleId));
    for (const role of ROLES) {
      if (role.id === 'requester' || role.id === 'budget-owner' || role.id === 'ap-clerk') continue;
      expect(held.has(role.id), role.id).toBe(true);
    }
  });

  it('Requester, Budget owner and AP clerk exist with no assignment', () => {
    for (const id of ['requester', 'budget-owner', 'ap-clerk'] as const) {
      expect(ROLES_BY_ID[id], id).toBeDefined();
      expect(ROLE_ASSIGNMENTS.filter((a) => a.roleId === id), id).toEqual([]);
    }
  });

  it('the two category managers each hold one purchasing category', () => {
    const cms = ROLE_ASSIGNMENTS.filter((a) => a.roleId === 'category-manager');
    expect(cms.map((a) => [a.personId, a.scope.categories])).toEqual([
      ['hannah-brooks', ['Semiconductors']],
      ['leila-haddad', ['Packaging and indirect']],
    ]);
  });
});

describe('authority table', () => {
  it('every deciding role and second approver resolves', () => {
    for (const row of AUTHORITY_ROWS) {
      if (row.decidingRoleId !== 'digital-employee' && row.decidingRoleId !== 'owner-of-role-concerned') {
        expect(roleIds.has(row.decidingRoleId), `${row.caseType} ${row.decidingRoleId}`).toBe(true);
        expect(ROLES_BY_ID[row.decidingRoleId].decidesCases, `${row.caseType} ${row.decidingRoleId}`).toBe(true);
      }
      if (row.secondApproverRoleId) {
        expect(roleIds.has(row.secondApproverRoleId)).toBe(true);
        expect(row.secondApproverWhen, row.caseType).toBeDefined();
      }
    }
  });

  it.each(ALL_CASE_TYPES)('bands for %s do not overlap and leave no hole from the floor upward', (caseType) => {
    const rows = AUTHORITY_ROWS.filter((r) => r.caseType === caseType).sort((x, y) => x.min - y.min);
    expect(rows.length).toBeGreaterThan(0);
    let next = CASE_TYPE_FLOOR[caseType] ?? 0;
    rows.forEach((row, i) => {
      expect(row.min, `${caseType} band ${i} starts where the last ended`).toBe(next);
      if (i < rows.length - 1) {
        expect(row.max, `${caseType} band ${i} is bounded`).not.toBeNull();
        expect(row.max as number).toBeGreaterThan(row.min);
        next = row.max as number;
      } else {
        expect(row.max, `${caseType} last band is open-ended`).toBeNull();
      }
    });
  });

  it('only po-above-buyer-cap starts above 0', () => {
    expect(Object.keys(CASE_TYPE_FLOOR)).toEqual(['po-above-buyer-cap']);
  });
});

describe('routing table', () => {
  it('has exactly one row per case type, with resolvable informed roles', () => {
    expect(ROUTING_ROWS.map((r) => r.caseType).sort()).toEqual([...ALL_CASE_TYPES].sort());
    for (const row of ROUTING_ROWS) {
      for (const id of row.informedRoleIds) expect(roleIds.has(id), `${row.caseType} ${id}`).toBe(true);
      expect(row.timeLimitHours).toBe(DEFAULT_TIME_LIMIT_HOURS);
      expect(row.outcomes).toEqual(['approve', 'reject', 'send-back']);
    }
  });

  it('informs the AP lead on invoice-without-po', () => {
    expect(ROUTING_ROWS.find((r) => r.caseType === 'invoice-without-po')?.informedRoleIds).toEqual(['ap-lead']);
  });
});

describe('conflict pairs', () => {
  it('every pair names defined roles', () => {
    for (const pair of [...CONFLICT_PAIRS, ...ACCEPTED_CONFLICT_PAIRS]) {
      if (pair.a !== 'any-deciding-role' && pair.a !== 'any-other-role') expect(roleIds.has(pair.a)).toBe(true);
      expect(roleIds.has(pair.b)).toBe(true);
    }
  });

  it('no seeded person holds a blocking conflict pair', () => {
    for (const person of PEOPLE) {
      const held = rolesOfPerson(person.id);
      for (const pair of CONFLICT_PAIRS) {
        expect(holdsPair(held, pair), `${person.id}: ${pair.a} with ${pair.b}`).toBe(false);
      }
    }
  });

  it('Supplier master lead with Controller is flagged, not blocking', () => {
    const smlController = (p: ConflictPair) =>
      (p.a === 'supplier-master-lead' && p.b === 'controller') || (p.a === 'controller' && p.b === 'supplier-master-lead');
    expect(ACCEPTED_CONFLICT_PAIRS.some(smlController)).toBe(true);
    expect(CONFLICT_PAIRS.some(smlController)).toBe(false);
  });

  it('the check catches a person holding a blocking pair', () => {
    const blocked = (held: RoleId[]) => CONFLICT_PAIRS.some((pair) => holdsPair(held, pair));
    expect(blocked(['ap-lead', 'controller'])).toBe(true);
    expect(blocked(['admin', 'budget-owner'])).toBe(true);
    expect(blocked(['auditor', 'buyer'])).toBe(true);
    expect(blocked(['buyer', 'receiving-clerk'])).toBe(true);
    expect(blocked(['supplier-master-lead', 'controller'])).toBe(false);
    expect(blocked(['admin'])).toBe(false);
    expect(blocked(['auditor'])).toBe(false);
  });
});
