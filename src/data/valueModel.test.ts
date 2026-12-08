import { describe, expect, it } from 'vitest';
import { cashThisWeek, VALUE_ASSUMPTIONS, VALUE_HEADLINE, VALUE_NOT_YET_BANKED } from './valueModel';

describe('review items M1 and M2: the Value page adds up', () => {
  it('splits Home’s $3.10 cost per invoice into people and run cost', () => {
    expect(VALUE_ASSUMPTIONS.currentPeopleCostPerInvoice + VALUE_ASSUMPTIONS.runCostPerInvoice).toBeCloseTo(3.1);
    expect(VALUE_HEADLINE[1].value).toBe('$3.10 (was $9.40)');
  });

  it('shows hours returned, net saving and payback, each with a formula', () => {
    expect(VALUE_HEADLINE.map((f) => f.label)).toEqual([
      'Hours returned to the AP team this week',
      'Cost per invoice',
      'Net AP saving a year',
      'Payback',
    ]);
    for (const f of VALUE_HEADLINE) expect(f.formula.length).toBeGreaterThan(10);
    expect(VALUE_HEADLINE[0].value).toBe('23.7 hours');
    expect(VALUE_HEADLINE[2].value).toBe('$68,141');
    expect(VALUE_HEADLINE[3].value).toBe('7 months');
  });

  it('never counts unbanked duty in payback', () => {
    expect(VALUE_NOT_YET_BANKED.every((f) => !f.counted)).toBe(true);
  });

  it('cash out this week is the run less what the bank change holds', () => {
    expect(cashThisWeek(true).find((l) => l.label === 'Cash out this week')?.value).toBe('$594,160');
    expect(cashThisWeek(false).find((l) => l.label === 'Cash out this week')?.value).toBe('$612,400');
  });
});
