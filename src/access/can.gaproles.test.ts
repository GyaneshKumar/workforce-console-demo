import { describe, expect, it, vi } from 'vitest';
import type { RoleAssignment } from '../types/access';
import { EXPECTED_MATRIX, MATRIX_COLUMNS, probeCell } from './matrix.testkit';

// Requester, Budget owner and AP clerk have no seeded holder (gaps). To test their matrix
// rows through can(), this file adds three test-only holders to the assignments. Test ids
// only; the seed data is unchanged.
vi.mock('../data/access/assignments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../data/access/assignments')>();
  const scope = (stage: 'need' | 'invoice') => ({ stages: [stage], categories: 'all' as const, entities: [actual.NORVIK_US] });
  const extra: RoleAssignment[] = [
    { personId: 'test-requester', roleId: 'requester', scope: scope('need'), source: 'directory' },
    { personId: 'test-budget-owner', roleId: 'budget-owner', scope: scope('need'), source: 'directory' },
    { personId: 'test-ap-clerk', roleId: 'ap-clerk', scope: scope('invoice'), source: 'directory' },
  ];
  return { ...actual, ROLE_ASSIGNMENTS: [...actual.ROLE_ASSIGNMENTS, ...extra] };
});

describe('role and permission matrix for the gap roles (A6), one assertion per cell', () => {
  const holders = [
    ['requester', 'test-requester', 'need'],
    ['budget-owner', 'test-budget-owner', 'need'],
    ['ap-clerk', 'test-ap-clerk', 'invoice'],
  ] as const;
  for (const [roleId, personId, stage] of holders) {
    describe(`${roleId} (${personId})`, () => {
      it.each(MATRIX_COLUMNS)('%s', (column) => {
        expect(probeCell({ id: personId }, roleId, stage, column)).toEqual(EXPECTED_MATRIX[roleId][column]);
      });
    });
  }
});
