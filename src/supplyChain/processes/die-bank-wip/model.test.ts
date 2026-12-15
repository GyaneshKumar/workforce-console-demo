import { describe, expect, it } from 'vitest';
import { checkDieBank, PRODUCTS, totalWip } from './model';

describe('die bank and WIP', () => {
  it('measures the die bank without wafers on hold', () => {
    const c = checkDieBank(PRODUCTS[0], 4);
    expect(c.available).toBe(380);
    expect(c.target).toBe(240);
    expect(c.weeksOnHand).toBe(6.3);
    expect(c.action).toBe('Slow starts');
  });

  it('asks for more starts when the die bank is below target', () => {
    expect(checkDieBank(PRODUCTS[1], 4).action).toBe('Release more starts');
    expect(checkDieBank(PRODUCTS[1], 2).action).toBe('On target');
  });

  it('escalates old holds and values aged stock', () => {
    const c = checkDieBank(PRODUCTS[2], 4);
    expect(c.staleHolds.map((h) => h.days)).toEqual([210]);
    expect(c.agedValue).toBe(228_000);
    expect(checkDieBank(PRODUCTS[0], 4).staleHolds).toHaveLength(1);
  });

  it('adds up wafers by stage', () => {
    expect(totalWip(PRODUCTS)['Die bank']).toBe(630);
  });
});
