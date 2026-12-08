import { describe, expect, it } from 'vitest';
import { POST_CYCLE_CASES } from '../data/mockData';
import { OperationalCase } from '../types/console';
import { countNeedsAPerson, needsAPerson, NEEDS_A_PERSON } from './caseCounts';

describe('case counts', () => {
  it('counts only cases that need a person', () => {
    expect(needsAPerson({ status: 'Needs a person' })).toBe(true);
    expect(needsAPerson({ status: 'In progress' })).toBe(false);
    expect(needsAPerson({ status: 'Resolved' })).toBe(false);
  });

  it('matches the seeded cases with status "Needs a person"', () => {
    const expected = POST_CYCLE_CASES.filter(
      (c) => c.flowId === 'source-to-pay' && c.status === NEEDS_A_PERSON
    ).length;
    expect(countNeedsAPerson(POST_CYCLE_CASES, 'source-to-pay')).toBe(expected);
    expect(expected).toBeGreaterThan(0);
    // An in-progress case is open but does not count.
    expect(POST_CYCLE_CASES.some((c) => c.status === 'In progress')).toBe(true);
  });

  it('drops by one when such a case is decided', () => {
    const first = POST_CYCLE_CASES.find(needsAPerson);
    expect(first).toBeDefined();
    const decided = POST_CYCLE_CASES.map(
      (c): OperationalCase => (c.id === first?.id ? { ...c, status: 'Resolved' } : c)
    );
    expect(countNeedsAPerson(decided, 'source-to-pay')).toBe(
      countNeedsAPerson(POST_CYCLE_CASES, 'source-to-pay') - 1
    );
  });
});
