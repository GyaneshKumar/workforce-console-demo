import { describe, expect, it } from 'vitest';
import type { Permission, RoleId } from '../../types/access';
import { NORVIK_US, ROLE_ASSIGNMENTS } from './assignments';
import { AUTHORITY_ROWS } from './authority';
import { ACCEPTED_CONFLICT_PAIRS, CONFLICT_PAIRS } from './conflicts';
import { ROLES } from './roles';
import { ROUTING_ROWS } from './routing';

// Value pins for the access data (K1, amended by K1b from section 7 of the access spec):
// explicit expected tables, no snapshot files. A wrongly edited value in authority.ts,
// routing.ts, conflicts.ts or roles.ts turns one of these red.
// To change a value on purpose, change it here as well, against the access spec.

describe('authority table values', () => {
  it('has exactly these rows: case type, min, max, deciding party, second approver (when)', () => {
    const rows = AUTHORITY_ROWS.map((r) => [
      r.caseType,
      r.min,
      r.max,
      r.decidingRoleId,
      r.secondApproverRoleId ?? null,
      r.secondApproverWhen ?? null,
    ]);
    expect(rows).toEqual([
      ['duty-correction', 0, 1_000, 'digital-employee', null, null],
      ['duty-correction', 1_000, 25_000, 'trade-compliance-lead', null, null],
      ['duty-correction', 25_000, 100_000, 'controller', 'trade-compliance-lead', 'always'],
      ['duty-correction', 100_000, null, 'cfo', null, null],
      ['po-above-buyer-cap', 0, 25_000, 'buyer', null, null],
      ['po-above-buyer-cap', 25_000, null, 'procurement-operations-lead', null, null],
      // Access spec section 10.1.
      ['draft-po-confirmation', 0, 25_000, 'buyer', null, null],
      ['draft-po-confirmation', 25_000, null, 'procurement-operations-lead', null, null],
      ['sourcing-recommendation', 0, null, 'category-manager', null, null],
      ['supplier-award', 0, null, 'category-manager', null, null],
      ['supplier-activation', 0, null, 'supplier-master-lead', null, null],
      ['supplier-bank-change', 0, null, 'supplier-master-lead', 'controller', 'always'],
      ['invoice-match-exception', 0, null, 'ap-lead', null, null],
      ['duplicate-invoice', 0, null, 'ap-lead', null, null],
      ['supplier-claim', 0, null, 'ap-lead', null, null],
      ['invoice-without-po', 0, 50_000, 'budget-owner', null, null],
      ['invoice-without-po', 50_000, null, 'cfo', null, null],
      ['payment-run-release', 0, 1_000_000, 'controller', 'cfo', 'changed-bank-account'],
      ['payment-run-release', 1_000_000, null, 'controller', 'cfo', 'always'],
      ['config-change', 0, null, 'owner-of-role-concerned', null, null],
      ['access-request', 0, null, 'owner-of-role-concerned', null, null],
      ['agent-assignment', 0, null, 'owner-of-role-concerned', null, null],
      ['agent-move-up', 0, null, 'owner-of-role-concerned', null, null],
      // Access spec section 10.3 a.
      ['agent-incident', 0, null, 'owner-of-role-concerned', null, null],
      ['go-live', 0, null, 'controller', 'cfo', 'always'],
    ]);
  });

  it('has exactly these notes and no-case flags', () => {
    const owner =
      'Owner of the role concerned; if the person who raised it holds the owner role, the role above it. ' +
      'A change concerning the CFO role is decided by the Controller';
    const notes = AUTHORITY_ROWS.map((r) => [r.caseType, r.max, r.note ?? null, r.noCaseRaised ?? false]);
    expect(notes).toEqual([
      ['duty-correction', 1_000, 'Digital employee within its limit', false],
      ['duty-correction', 25_000, null, false],
      ['duty-correction', 100_000, null, false],
      ['duty-correction', null, null, false],
      ['po-above-buyer-cap', 25_000, 'Within the buyer limit: the Buyer issues the PO and no case is raised', true],
      ['po-above-buyer-cap', null, null, false],
      // Access spec section 10.1.
      ['draft-po-confirmation', 25_000, null, false],
      ['draft-po-confirmation', null, 'Above the buyer limit: raised as a purchase order approval, not a draft confirmation', true],
      ['sourcing-recommendation', null, 'Category manager for the category', false],
      ['supplier-award', null, 'Category manager for the category', false],
      ['supplier-activation', null, null, false],
      ['supplier-bank-change', null, 'In practice: Treasury', false],
      ['invoice-match-exception', null, null, false],
      ['duplicate-invoice', null, null, false],
      ['supplier-claim', null, null, false],
      ['invoice-without-po', 50_000, null, false],
      ['invoice-without-po', null, null, false],
      ['payment-run-release', 1_000_000, 'CFO second approval if the run holds a first payment to a changed bank account', false],
      ['payment-run-release', null, null, false],
      ['config-change', null, owner, false],
      ['access-request', null, owner, false],
      ['agent-assignment', null, owner, false],
      ['agent-move-up', null, owner, false],
      ['agent-incident', null, owner, false],
      ['go-live', null, null, false],
    ]);
  });
});

describe('routing table values (A1)', () => {
  it('has exactly these rows: case type, scope from, informed roles, time limit hours, outcomes', () => {
    const ARS = ['approve', 'reject', 'send-back'];
    const AR = ['approve', 'reject'];
    expect(ROUTING_ROWS.map((r) => [r.caseType, r.scopeFrom, r.informedRoleIds, r.timeLimitHours, r.outcomes])).toEqual([
      ['sourcing-recommendation', 'category', ['procurement-operations-lead'], 24, ARS],
      ['supplier-award', 'category', ['supplier-master-lead'], 24, ARS],
      ['supplier-activation', 'process', ['category-manager'], 24, ARS],
      ['supplier-bank-change', 'process', ['ap-lead'], 24, ARS],
      ['po-above-buyer-cap', 'process', ['category-manager'], 24, ARS],
      ['invoice-match-exception', 'process', [], 24, ARS],
      ['duplicate-invoice', 'process', [], 24, AR],
      ['invoice-without-po', 'process', ['ap-lead'], 24, ARS],
      ['duty-correction', 'process', ['ap-lead'], 24, ARS],
      ['supplier-claim', 'process', ['category-manager'], 24, ARS],
      ['payment-run-release', 'process', ['ap-lead'], 24, AR],
      ['config-change', 'process', ['admin'], 24, AR],
      ['access-request', 'process', ['admin'], 24, AR],
      ['agent-assignment', 'process', ['admin'], 24, AR],
      ['agent-move-up', 'process', ['admin', 'auditor'], 24, AR],
      ['go-live', 'process', ['admin', 'auditor'], 24, AR],
      // Access spec section 10.1 and 10.3 a (the incident also informs the role concerned).
      ['draft-po-confirmation', 'process', ['procurement-operations-lead'], 24, ARS],
      ['agent-incident', 'process', ['admin'], 24, ARS],
    ]);
    expect(ROUTING_ROWS.filter((r) => r.informsRoleConcerned).map((r) => r.caseType)).toEqual(['agent-incident']);
  });
});

describe('conflict pair values', () => {
  it('has exactly these blocking pairs', () => {
    expect(CONFLICT_PAIRS.map((p) => [p.a, p.b])).toEqual([
      ['supplier-master-lead', 'ap-lead'],
      ['ap-lead', 'controller'],
      ['any-deciding-role', 'admin'],
      ['any-deciding-role', 'platform-engineer'],
      ['any-other-role', 'auditor'],
      ['buyer', 'receiving-clerk'],
      ['category-manager', 'supplier-master-lead'],
    ]);
  });

  it('has exactly these accepted (flagged, not blocking) pairs', () => {
    expect(ACCEPTED_CONFLICT_PAIRS.map((p) => [p.a, p.b, p.compensatingControl])).toEqual([
      [
        'supplier-master-lead',
        'controller',
        'A payment run holding a first payment to a changed bank account needs the CFO as second approver.',
      ],
    ]);
  });
});

describe('role permission values', () => {
  const READ: Permission[] = ['case.view', 'log.view', 'ask.use'];
  // K1 (section 8): every role that owns a role approves for it; K3: and sees Integrations.
  const OWNER: Permission[] = ['config.approve', 'people.approve', 'agent.assign.approve', 'integrations.view', 'flow.publish.approve'];
  // Section 14.2: every role sees the process flow.
  const FLOW: Permission[] = ['flow.view'];
  const FINANCE_APPROVER: Permission[] = [
    ...READ,
    'case.claim', 'case.decide', 'case.takeover',
    ...OWNER,
    'stop.all', 'stop.process', 'stop.agent',
    'log.verify',
    // Section 14.2: the CFO and the Controller disable an assigned or live digital employee.
    'agent.disable',
  ];
  // A6: stop.all and stop.process for CFO, Controller and Admin only; other deciding roles stop.agent.
  // Access spec section 10, R14: request.complete for every role but Admin, Auditor and Platform engineer.
  const DECIDING: Permission[] = [...READ, 'case.claim', 'case.decide', 'case.takeover', 'stop.agent', 'request.complete'];
  const REQ: Permission[] = ['request.complete'];

  const expected: Record<RoleId, Permission[]> = {
    cfo: [...FINANCE_APPROVER, ...REQ, ...FLOW],
    controller: [...FINANCE_APPROVER, ...REQ, ...FLOW],
    'trade-compliance-lead': [...DECIDING, ...FLOW],
    'ap-lead': [...DECIDING, ...FLOW],
    'category-manager': [...DECIDING, ...FLOW],
    'supplier-master-lead': [...DECIDING, ...FLOW],
    'procurement-operations-lead': [...DECIDING, ...OWNER, ...FLOW],
    'budget-owner': [...DECIDING, ...FLOW],
    // Access spec section 10.1: the Buyer decides one row (draft-po-confirmation).
    buyer: [...DECIDING, ...FLOW],
    'receiving-clerk': [...READ, ...REQ, ...FLOW],
    requester: [...READ, ...REQ, ...FLOW],
    'ap-clerk': [...READ, ...REQ, ...FLOW],
    admin: [
      ...READ,
      'config.propose', 'people.propose', 'agent.assign.propose',
      'stop.all', 'stop.process', 'stop.agent',
      'log.verify',
      'integrations.view', 'integrations.manage',
      // Section 14.2: enable (Admin alone), disable, edit a draft flow, propose publishing it.
      'agent.enable', 'agent.disable', 'flow.edit', 'flow.publish.propose',
      ...FLOW,
    ],
    auditor: [...READ, 'log.verify', 'integrations.view', ...FLOW],
    'platform-engineer': ['integrations.view', 'integrations.manage', 'log.view', 'ask.use', ...FLOW],
  };

  it('every role has exactly its permission set', () => {
    const actual = Object.fromEntries(ROLES.map((r) => [r.id, [...r.permissions].sort()]));
    const want = Object.fromEntries(Object.entries(expected).map(([id, perms]) => [id, [...perms].sort()]));
    expect(actual).toEqual(want);
  });

  it('only CFO, Controller and Admin hold stop.all or stop.process; every role holds ask.use', () => {
    for (const perm of ['stop.all', 'stop.process'] as const) {
      expect(ROLES.filter((r) => r.permissions.includes(perm)).map((r) => r.id), perm).toEqual(['cfo', 'controller', 'admin']);
    }
    expect(ROLES.filter((r) => r.permissions.includes('stop.agent')).map((r) => r.id).sort()).toEqual(
      ROLES.filter((r) => r.decidesCases || r.id === 'admin').map((r) => r.id).sort(),
    );
    expect(ROLES.every((r) => r.permissions.includes('ask.use'))).toBe(true);
  });

  it('Integrations (section 8, K3): view for Admin, Platform engineer, Auditor and role owners; manage for Admin and Platform engineer', () => {
    const holders = (p: Permission) => ROLES.filter((r) => r.permissions.includes(p)).map((r) => r.id).sort();
    expect(holders('integrations.view')).toEqual(
      ['admin', 'auditor', 'cfo', 'controller', 'platform-engineer', 'procurement-operations-lead'].sort(),
    );
    expect(holders('integrations.manage')).toEqual(['admin', 'platform-engineer']);
  });
});

describe('role assignment values', () => {
  it('has exactly these assignments: person, role, scope (stages, categories, entities), source', () => {
    const US = [NORVIK_US];
    expect(
      ROLE_ASSIGNMENTS.map((a) => [
        a.personId,
        a.roleId,
        [a.scope.stages, a.scope.categories, a.scope.entities],
        a.source,
        a.cover ?? false,
        a.approvedBy ?? null,
      ]),
    ).toEqual([
      ['elena-marsh', 'cfo', ['all', 'all', 'all'], 'directory', false, null],
      ['claire-bennett', 'controller', ['all', 'all', US], 'directory', false, null],
      ['priya-raman', 'trade-compliance-lead', ['all', 'all', US], 'directory', false, null],
      ['david-patel', 'ap-lead', [['invoice', 'pay'], 'all', US], 'directory', false, null],
      ['hannah-brooks', 'category-manager', [['source'], ['Semiconductors'], US], 'directory', false, null],
      ['leila-haddad', 'category-manager', [['source'], ['Packaging and indirect'], US], 'directory', false, null],
      ['rafael-costa', 'supplier-master-lead', [['source'], 'all', US], 'directory', false, null],
      ['owen-carter', 'procurement-operations-lead', [['need', 'order'], 'all', US], 'directory', false, null],
      ['nadia-reyes', 'buyer', [['order'], 'all', US], 'directory', false, null],
      ['tom-gallagher', 'receiving-clerk', [['receive'], 'all', US], 'directory', false, null],
      ['morgan-ellis', 'admin', ['all', 'all', 'all'], 'directory', false, null],
      ['ingrid-larsen', 'auditor', ['all', 'all', 'all'], 'directory', false, null],
      ['sam-okafor', 'platform-engineer', ['all', 'all', 'all'], 'directory', false, null],
    ]);
    expect(NORVIK_US).toBe('Norvik Technologies Inc. (US)');
  });
});
