import { describe, expect, it } from 'vitest';
import { lastBuy, lastBuyQty, NOTICE, redesign } from './model';

describe('end-of-life buys', () => {
  it('sizes the last buy in whole reels after stock and open orders', () => {
    expect(lastBuyQty(NOTICE, 24)).toBe(80_000);
    expect(lastBuyQty(NOTICE, 6)).toBe(0);
  });

  it('costs the last buy with carrying cost', () => {
    expect(lastBuy(NOTICE, 24)).toEqual({ id: 'last-buy', qty: 80_000, buyCost: 148_000, carryCost: 29_600, otherCost: 0, total: 177_600 });
  });

  it('costs a redesign with a bridge buy for qualification', () => {
    const r = redesign(NOTICE, 24);
    expect(r.qty).toBe(12_500);
    expect(r.total).toBe(23_125 + 1734 + 180_000);
  });

  it('the redesign wins when the product runs long enough', () => {
    expect(lastBuy(NOTICE, 24).total).toBeLessThan(redesign(NOTICE, 24).total);
    expect(lastBuy(NOTICE, 36).total).toBeGreaterThan(redesign(NOTICE, 36).total);
  });
});
