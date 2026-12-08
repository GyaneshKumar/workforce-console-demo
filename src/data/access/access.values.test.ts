import { describe, expect, it } from 'vitest';
import type { Permission, RoleId } from '../../types/access';
import { AUTHORITY_ROWS } from './authority';
import { ACCEPTED_CONFLICT_PAIRS, CONFLICT_PAIRS } from './conflicts';
import { ROLES } from './roles';

// Value pins for the K1 access data: explicit expected tables, no snapshot files.
// A wrongly edited value in authority.ts, conflicts.ts or roles.ts turns one of these red.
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
      ['po-above-buyer-cap', 25_000, null, 'procurement-operations-lead', null, null],
      ['sourcing-recommendation', 0, null, 'category-manager', null, null],
      ['supplier-award', 0, null, 'category-manager', null, null],
      ['supplier-activation', 0, null, 'supplier-master-lead', null, null],
      ['supplier-bank-change', 0, null, 'supplier-master-lead', 'controller', 'always'],
      ['invoice-match-exception', 0, null, 'ap-lead', null, null],
      ['duplicate-invoice', 0, null, 'ap-lead', null, null],
      ['supplier-claim', 0, null, 'ap-lead', null, null],
      ['invoice-without-po', 0, 5_000, 'budget-owner', null, null],
      ['invoice-without-po', 5_000, 50_000, 'budget-owner', null, null],
      ['invoice-without-po', 50_000, null, 'cfo', null, null],
      ['payment-run-release', 0, 1_000_000, 'controller', 'cfo', 'changed-bank-account'],
      ['payment-run-release', 1_000_000, null, 'controller', 'cfo', 'always'],
      ['config-change', 0, null, 'owner-of-role-concerned', null, null],
      ['access-request', 0, null, 'owner-of-role-concerned', null, null],
      ['agent-assignment', 0, null, 'owner-of-role-concerned', null, null],
      ['agent-move-up', 0, null, 'owner-of-role-concerned', null, null],
      ['go-live', 0, null, 'controller', 'cfo', 'always'],
    ]);
  });
});

describe('conflict pair values', () => {
  it('has exactly these blocking pairs', () => {
    expect(CONFLICT_PAIRS.map((p) => [p.a, p.b])).toEqual([
      ['supplier-master-lead', 'ap-lead'],
      ['ap-lead', 'controller'],
      ['any-deciding-role', 'admin'],
      ['any-other-role', 'auditor'],
      ['buyer', 'receiving-clerk'],
      ['category-manager', 'supplier-master-lead'],
    ]);
  });

  it('has exactly these accepted (flagged, not blocking) pairs', () => {
    expect(ACCEPTED_CONFLICT_PAIRS.map((p) => [p.a, p.b])).toEqual([['supplier-master-lead', 'controller']]);
  });
});

describe('role permission values', () => {
  const READ: Permission[] = ['case.view', 'log.view', 'ask.use'];
  const FINANCE_APPROVER: Permission[] = [
    ...READ,
    'case.claim', 'case.decide', 'case.takeover',
    'config.approve', 'people.approve', 'agent.assign.approve',
    'stop.all', 'stop.process', 'stop.agent',
    'log.verify',
  ];
  const DECIDING: Permission[] = [...READ, 'case.claim', 'case.decide', 'case.takeover', 'stop.process', 'stop.agent'];

  const expected: Record<RoleId, Permission[]> = {
    cfo: FINANCE_APPROVER,
    controller: FINANCE_APPROVER,
    'trade-compliance-lead': DECIDING,
    'ap-lead': DECIDING,
    'category-manager': DECIDING,
    'supplier-master-lead': DECIDING,
    'procurement-operations-lead': DECIDING,
    'budget-owner': DECIDING,
    buyer: READ,
    'receiving-clerk': READ,
    requester: READ,
    'ap-clerk': READ,
    admin: [
      ...READ,
      'config.propose', 'people.propose', 'agent.assign.propose',
      'stop.all', 'stop.process', 'stop.agent',
      'log.verify',
    ],
    auditor: [...READ, 'log.verify'],
  };

  it('every role has exactly its permission set', () => {
    const actual = Object.fromEntries(ROLES.map((r) => [r.id, [...r.permissions].sort()]));
    const want = Object.fromEntries(Object.entries(expected).map(([id, perms]) => [id, [...perms].sort()]));
    expect(actual).toEqual(want);
  });
});
