import { describe, expect, it } from 'vitest';
import {
  ALL_CASE_STATUSES,
  ALL_CASE_TYPES,
  ALL_ROLE_IDS,
  OWNER_DECIDED_CASE_TYPES,
  type CaseType,
  type ConflictPair,
  type DecidingParty,
  type RoleId,
} from '../../types/access';
import { PEOPLE } from '../mockData';
import { S2P_STORY } from '../s2pStory';
import { ROLE_ASSIGNMENTS, S2P_PERSONA_IDS } from './assignments';
import {
  AUTHORITY_ROWS,
  authorityRowsInLookupOrder,
  findAuthorityRow,
  findDecidingRow,
  NoCaseRaisedError,
  NoValidDeciderError,
  ownerDecidingRoleId,
  resolveOwnerDecider,
} from './authority';
import {
  IN_PROGRESS_FILTER_STATUSES,
  ROHAN_CASE_TYPE_TO_CASE_TYPE,
  SECTION2_STATUS_TO_CASE_STATUS,
  TO_DECIDE_STATUS,
} from './caseNames';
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
    const expected: Record<RoleId, [RoleId, RoleId | null, string[], boolean]> = {
      cfo: ['cfo', null, ['SG-Finance-CFO'], true],
      controller: ['cfo', 'cfo', ['SG-Finance-Controllers'], true],
      'trade-compliance-lead': ['controller', 'controller', ['SG-TradeCompliance-Leads'], true],
      'ap-lead': ['controller', 'controller', ['SG-AP-Leads'], true],
      'category-manager': ['procurement-operations-lead', 'procurement-operations-lead', ['SG-Procurement-CategoryMgrs'], true],
      'supplier-master-lead': ['controller', 'controller', ['SG-SupplierMaster-Leads'], true],
      'procurement-operations-lead': ['cfo', 'controller', ['SG-Procurement-OpsLeads'], true],
      // Access spec section 10.1: the Buyer decides the draft-po-confirmation row.
      buyer: ['procurement-operations-lead', 'procurement-operations-lead', ['Procurement-Buyers-NA', 'SG-Procurement-Buyers-EU'], true],
      'receiving-clerk': ['procurement-operations-lead', 'procurement-operations-lead', ['SG-Receiving'], false],
      admin: ['cfo', 'cfo', ['SG-WFC-Admins'], false],
      auditor: ['cfo', null, ['SG-InternalAudit'], false],
      // Access spec section 8, K2 (group and role above as confirmed by the architect).
      'platform-engineer': ['cfo', 'cfo', ['SG-WFC-Engineers'], false],
      requester: ['cfo', 'controller', [], false],
      'budget-owner': ['cfo', 'controller', [], true],
      'ap-clerk': ['cfo', 'controller', [], false],
    };
    for (const role of ROLES) {
      const [owner, above, group, decides] = expected[role.id];
      expect([role.ownerRoleId, role.roleAboveId, role.directoryGroups, role.decidesCases], role.id).toEqual([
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
        // A band that raises no case (the Buyer's own POs) may name any role; every other band a
        // role that decides cases, and decides this case type (section 10.1: the Buyer's one row).
        if (!row.noCaseRaised) {
          const role = ROLES_BY_ID[row.decidingRoleId];
          expect(role.decidesCases, `${row.caseType} ${row.decidingRoleId}`).toBe(true);
          expect(!role.decidesOnlyCaseTypes || role.decidesOnlyCaseTypes.includes(row.caseType), `${row.caseType} ${row.decidingRoleId}`).toBe(true);
        }
      }
      if (row.secondApproverRoleId) {
        expect(roleIds.has(row.secondApproverRoleId)).toBe(true);
        expect(row.secondApproverWhen, row.caseType).toBeDefined();
      }
    }
  });

  it.each(ALL_CASE_TYPES)('bands for %s run from 0 with no overlap or hole and end open', (caseType) => {
    const rows = authorityRowsInLookupOrder(caseType);
    expect(rows.length).toBeGreaterThan(0);
    let previousMax = 0;
    rows.forEach((row, i) => {
      expect(row.min, `${caseType} band ${i} min is the previous max`).toBe(previousMax);
      if (i < rows.length - 1) {
        expect(row.max, `${caseType} band ${i} is bounded`).not.toBeNull();
        expect(row.max as number).toBeGreaterThan(row.min);
        previousMax = row.max as number;
      } else {
        expect(row.max, `${caseType} last band is open-ended`).toBeNull();
      }
    });
  });

  // Access spec section 10.1: above the buyer limit a draft is raised as a purchase order approval.
  it('only the Buyer band of po-above-buyer-cap and the band above it of draft-po-confirmation raise no case', () => {
    expect(AUTHORITY_ROWS.filter((r) => r.noCaseRaised).map((r) => [r.caseType, r.max, r.decidingRoleId])).toEqual([
      ['po-above-buyer-cap', 25_000, 'buyer'],
      ['draft-po-confirmation', null, 'procurement-operations-lead'],
    ]);
  });
});

describe('findAuthorityRow (A3: "up to" includes the edge)', () => {
  const decides = (caseType: CaseType, amount: number): DecidingParty =>
    findAuthorityRow(caseType, amount).decidingRoleId;

  it.each<[CaseType, number, DecidingParty]>([
    ['duty-correction', 0, 'digital-employee'],
    ['duty-correction', 1_000, 'digital-employee'],
    ['duty-correction', 1_000.01, 'trade-compliance-lead'],
    ['duty-correction', 25_000, 'trade-compliance-lead'],
    ['duty-correction', 25_000.01, 'controller'],
    ['duty-correction', 100_000, 'controller'],
    ['duty-correction', 100_000.01, 'cfo'],
    ['duty-correction', 1_000_000, 'cfo'],
    ['duty-correction', 1_000_000.01, 'cfo'],
    ['po-above-buyer-cap', 25_000, 'buyer'],
    ['po-above-buyer-cap', 25_000.01, 'procurement-operations-lead'],
    ['po-above-buyer-cap', 100_000, 'procurement-operations-lead'],
    ['po-above-buyer-cap', 100_000.01, 'procurement-operations-lead'],
    ['invoice-without-po', 1_000, 'budget-owner'],
    ['invoice-without-po', 1_000.01, 'budget-owner'],
    ['invoice-without-po', 25_000, 'budget-owner'],
    ['invoice-without-po', 25_000.01, 'budget-owner'],
    ['invoice-without-po', 50_000, 'budget-owner'],
    ['invoice-without-po', 50_000.01, 'cfo'],
    ['payment-run-release', 1_000_000, 'controller'],
    ['payment-run-release', 1_000_000.01, 'controller'],
  ])('%s at %d: %s', (caseType, amount, party) => {
    expect(decides(caseType, amount)).toBe(party);
  });

  it('the second approver changes at the edges', () => {
    expect(findAuthorityRow('duty-correction', 25_000).secondApproverRoleId).toBeUndefined();
    expect(findAuthorityRow('duty-correction', 25_000.01).secondApproverRoleId).toBe('trade-compliance-lead');
    expect(findAuthorityRow('duty-correction', 100_000).secondApproverRoleId).toBe('trade-compliance-lead');
    expect(findAuthorityRow('duty-correction', 100_000.01).secondApproverRoleId).toBeUndefined();
    expect(findAuthorityRow('payment-run-release', 1_000_000).secondApproverWhen).toBe('changed-bank-account');
    expect(findAuthorityRow('payment-run-release', 1_000_000.01).secondApproverWhen).toBe('always');
  });

  it('exactly $25,000 raises no PO case; a cent more does', () => {
    expect(findAuthorityRow('po-above-buyer-cap', 25_000).noCaseRaised).toBe(true);
    expect(findAuthorityRow('po-above-buyer-cap', 25_000.01).noCaseRaised).toBeUndefined();
  });

  it('every case type finds a row (does not throw) at every probe amount', () => {
    for (const caseType of ALL_CASE_TYPES) {
      for (const amount of [0, 1_000, 1_000.01, 25_000, 25_000.01, 100_000, 100_000.01, 1_000_000, 1_000_000.01]) {
        expect(() => findAuthorityRow(caseType, amount), `${caseType} ${amount}`).not.toThrow();
      }
    }
  });

  it('throws when no row matches (a case type with no rows)', () => {
    expect(() => findAuthorityRow('no-such-type' as CaseType, 1)).toThrow(/No authority row/);
  });

  it.each([-0.01, -1, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    'throws on an amount that is not a finite number of 0 or more: %d',
    (amount) => {
      expect(() => findAuthorityRow('duty-correction', amount)).toThrow(RangeError);
    },
  );
});

describe('findDecidingRow (a raised case never routes to a no-case band)', () => {
  it('refuses the Buyer band of po-above-buyer-cap with NoCaseRaisedError', () => {
    expect(() => findDecidingRow('po-above-buyer-cap', 0)).toThrow(NoCaseRaisedError);
    expect(() => findDecidingRow('po-above-buyer-cap', 25_000)).toThrow(NoCaseRaisedError);
    try {
      findDecidingRow('po-above-buyer-cap', 25_000);
    } catch (e) {
      expect(e instanceof NoCaseRaisedError && e.row.decidingRoleId).toBe('buyer');
    }
  });

  it('returns the deciding row above the edge and for every other case type', () => {
    expect(findDecidingRow('po-above-buyer-cap', 25_000.01).decidingRoleId).toBe('procurement-operations-lead');
    // Access spec section 10.1: a draft above $25,000 raises no draft confirmation (tested in route.test.ts).
    for (const caseType of ALL_CASE_TYPES) {
      if (caseType === 'po-above-buyer-cap' || caseType === 'draft-po-confirmation') continue;
      for (const amount of [0, 1_000, 25_000, 100_000.01, 1_000_000.01]) {
        expect(findDecidingRow(caseType, amount).noCaseRaised, `${caseType} ${amount}`).toBeUndefined();
      }
    }
  });

  it('passes the amount check through', () => {
    expect(() => findDecidingRow('duty-correction', -5)).toThrow(RangeError);
  });
});

describe('cross-check with the Source to Pay story', () => {
  it('the story buyer limit is the upper edge of the Buyer band for po-above-buyer-cap', () => {
    const buyerBand = authorityRowsInLookupOrder('po-above-buyer-cap').find((r) => r.decidingRoleId === 'buyer');
    expect(buyerBand?.max).toBe(S2P_STORY.buyerLimit);
    expect(findAuthorityRow('po-above-buyer-cap', S2P_STORY.buyerLimit).decidingRoleId).toBe('buyer');
  });

  it('the $10,500 duty on S2P-6105 routes to the Trade compliance lead', () => {
    expect(S2P_STORY.po4471.entrySummary.duty).toBe(10_500);
    expect(findAuthorityRow('duty-correction', S2P_STORY.po4471.entrySummary.duty).decidingRoleId).toBe(
      'trade-compliance-lead',
    );
  });
});

describe('owner-decided cases (A2)', () => {
  it('are the four owner-decided case types, each decided by the owner of the role concerned', () => {
    expect([...OWNER_DECIDED_CASE_TYPES].sort()).toEqual(
      AUTHORITY_ROWS.filter((r) => r.decidingRoleId === 'owner-of-role-concerned').map((r) => r.caseType).sort(),
    );
  });

  it.each<[RoleId, boolean, RoleId]>([
    ['ap-lead', false, 'controller'],
    ['ap-lead', true, 'cfo'],
    ['category-manager', false, 'procurement-operations-lead'],
    ['category-manager', true, 'controller'],
    ['procurement-operations-lead', false, 'cfo'],
    ['procurement-operations-lead', true, 'controller'],
    ['controller', false, 'cfo'],
    ['cfo', false, 'controller'],
    ['cfo', true, 'controller'],
  ])('concerning %s, raised by an owner-role holder %s: %s decides', (concerns, raiserHoldsOwner, decider) => {
    expect(ownerDecidingRoleId(concerns, raiserHoldsOwner)).toBe(decider);
  });

  it.each<[RoleId, RoleId[], RoleId]>([
    ['ap-lead', [], 'controller'],
    ['ap-lead', ['auditor'], 'controller'],
    ['ap-lead', ['controller'], 'cfo'],
    ['category-manager', ['procurement-operations-lead'], 'controller'],
    ['category-manager', ['category-manager'], 'procurement-operations-lead'],
    ['cfo', ['cfo'], 'controller'],
    ['cfo', [], 'controller'],
    // Access spec section 8, K4: a change to the Controller role raised by the Admin goes to the CFO.
    ['controller', ['admin'], 'cfo'],
    // Resolution order: owner, owner's role above, Controller, CFO.
    ['category-manager', ['procurement-operations-lead', 'controller'], 'cfo'],
    ['platform-engineer', [], 'cfo'],
  ])('concerning %s, raised by a holder of %j: %s decides (role ids form)', (concerns, raiserRoles, decider) => {
    expect(ownerDecidingRoleId(concerns, raiserRoles)).toBe(decider);
  });

  // Interim ruling K4 (Lead), kept by the architect (access spec section 8, K4). This replaces
  // the old pin "concerning controller, raised by a CFO holder: controller decides", which let
  // the Controller decide a change to its own role.
  it.each<[RoleId, RoleId[]]>([
    ['controller', ['cfo']],
    ['controller', ['cfo', 'admin']],
    ['cfo', ['controller']],
  ])('concerning %s, raised by a holder of %j: no valid decider, throws NoValidDeciderError', (concerns, raiserRoles) => {
    expect(() => ownerDecidingRoleId(concerns, raiserRoles)).toThrow(NoValidDeciderError);
    try {
      ownerDecidingRoleId(concerns, raiserRoles);
    } catch (e) {
      expect(e instanceof NoValidDeciderError && [e.concernsRoleId, e.raiserRoleIds]).toEqual([concerns, raiserRoles]);
    }
  });

  it('never resolves to the role concerned or to a role the raiser holds', () => {
    const raisers: RoleId[][] = [[], ['admin'], ...ALL_ROLE_IDS.map((r) => [r])];
    for (const concerns of ALL_ROLE_IDS) {
      for (const raiser of raisers) {
        try {
          const decider = ownerDecidingRoleId(concerns, raiser);
          expect(decider, `${concerns} by ${raiser.join()}`).not.toBe(concerns);
          expect(raiser, `${concerns} by ${raiser.join()}`).not.toContain(decider);
        } catch (e) {
          expect(e, `${concerns} by ${raiser.join()}`).toBeInstanceOf(NoValidDeciderError);
        }
      }
    }
  });

  it('records why candidates were passed over', () => {
    expect(resolveOwnerDecider('cfo', [])).toEqual({
      concernsRoleId: 'cfo', ownerRoleId: 'cfo', decidingRoleId: 'controller',
      skipped: [{ roleId: 'cfo', because: 'role-concerned' }],
    });
    expect(resolveOwnerDecider('ap-lead', ['controller']).skipped).toEqual([{ roleId: 'controller', because: 'raiser-holds-it' }]);
    expect(resolveOwnerDecider('ap-lead', []).skipped).toEqual([]);
  });

  // Access spec section 8, K1: every role's owner can approve a change concerning it.
  it('every owner holds the three approve permissions (derived from ownerRoleId, K1)', () => {
    const owners = new Set(ROLES.map((r) => r.ownerRoleId));
    for (const role of ROLES) {
      const approves = (['config.approve', 'people.approve', 'agent.assign.approve'] as const).every((p) =>
        role.permissions.includes(p),
      );
      expect(approves, role.id).toBe(owners.has(role.id));
    }
    expect([...owners].sort()).toEqual(['cfo', 'controller', 'procurement-operations-lead']);
  });
});

describe('routing table', () => {
  it('has exactly one row per case type, with resolvable informed roles', () => {
    expect(ROUTING_ROWS.map((r) => r.caseType).sort()).toEqual([...ALL_CASE_TYPES].sort());
    for (const row of ROUTING_ROWS) {
      for (const id of row.informedRoleIds) expect(roleIds.has(id), `${row.caseType} ${id}`).toBe(true);
      expect(row.timeLimitHours).toBe(DEFAULT_TIME_LIMIT_HOURS);
      expect(row.outcomes.slice(0, 2), row.caseType).toEqual(['approve', 'reject']);
    }
  });

  it('informs the CFO nowhere and uses no cost-centre scope', () => {
    for (const row of ROUTING_ROWS) {
      expect(row.informedRoleIds, row.caseType).not.toContain('cfo');
      expect(['category', 'process'], row.caseType).toContain(row.scopeFrom);
    }
  });

  it('the role above every deciding role in the authority table resolves to a role (A1)', () => {
    for (const row of AUTHORITY_ROWS) {
      if (row.noCaseRaised || row.decidingRoleId === 'digital-employee' || row.decidingRoleId === 'owner-of-role-concerned') continue;
      const above = ROLES_BY_ID[row.decidingRoleId].roleAboveId;
      if (above !== null) expect(roleIds.has(above), row.caseType).toBe(true);
    }
    // A4: a Budget owner case goes to the Controller at the time limit.
    expect(ROLES_BY_ID['budget-owner'].roleAboveId).toBe('controller');
  });
});

describe('case names (A8)', () => {
  it('has the six on-screen statuses', () => {
    expect(ALL_CASE_STATUSES).toEqual(['Needs a person', 'In progress', 'Sent back', 'Returned', 'Waiting for refund', 'Resolved']);
  });

  it('maps every section 2 status', () => {
    const mapped = Object.fromEntries(
      Object.entries(SECTION2_STATUS_TO_CASE_STATUS).map(([from, m]) => [
        from,
        [m.status, m.statusByCaseType ?? null, m.claimedBy ?? null, m.firstApproval ?? null],
      ]),
    );
    expect(mapped).toEqual({
      'Waiting for a decision': ['Needs a person', null, 'empty', null],
      Claimed: ['Needs a person', null, 'set', null],
      'Waiting for second approver': ['Needs a person', null, null, 'filled'],
      Approved: ['In progress', { 'duty-correction': 'Waiting for refund' }, null, null],
      'Sent back': ['Sent back', null, null, null],
      Returned: ['Returned', null, null, null],
      Completed: ['Resolved', null, null, null],
    });
    expect(TO_DECIDE_STATUS).toBe('Needs a person');
    expect(IN_PROGRESS_FILTER_STATUSES).toEqual(['In progress', 'Waiting for refund']);
  });

  it("maps Rohan's case type names; no-decision is not a case type", () => {
    expect(ROHAN_CASE_TYPE_TO_CASE_TYPE).toEqual({
      'duty-refund-claim': 'duty-correction',
      'bank-detail-change': 'supplier-bank-change',
      'po-approval': 'po-above-buyer-cap',
      'supplier-activation': 'supplier-activation',
      'duplicate-invoice': 'duplicate-invoice',
      'no-decision': null,
    });
    for (const id of Object.values(ROHAN_CASE_TYPE_TO_CASE_TYPE)) {
      if (id !== null) expect(ALL_CASE_TYPES).toContain(id);
    }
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

  it('every accepted pair names its compensating control (A5)', () => {
    for (const pair of ACCEPTED_CONFLICT_PAIRS) expect(pair.compensatingControl.length, `${pair.a} ${pair.b}`).toBeGreaterThan(0);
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
