import { describe, expect, it } from 'vitest';
import { allocate, ORDERS, summarise, SUPPLY } from './model';

const byOrder = (rule: Parameters<typeof allocate>[2]) => Object.fromEntries(allocate(ORDERS, SUPPLY, rule).map((p) => [p.order.order, p]));

describe('Order management', () => {
  it('never promises an order under a trade hold', () => {
    for (const rule of ['tier', 'first-come', 'pro-rata'] as const) {
      expect(byOrder(rule)['SO-7742']).toMatchObject({ status: 'Held', promisedQty: 0 });
    }
  });

  it('by tier: Halvard on time, Kestrel and Tanjong partly late, Meridia late', () => {
    const p = byOrder('tier');
    expect(p['SO-7801']).toMatchObject({ status: 'On time', onTimeQty: 800 });
    expect(p['SO-7803']).toMatchObject({ status: 'Partly late', onTimeQty: 100, lastWeek: 2 });
    expect(p['SO-7806']).toMatchObject({ status: 'Partly late', onTimeQty: 200, lastWeek: 4 });
    expect(p['SO-7809']).toMatchObject({ status: 'Late', lastWeek: 4 });
  });

  it('by tier earns the most on-time revenue', () => {
    const s = (rule: Parameters<typeof allocate>[2]) => summarise(allocate(ORDERS, SUPPLY, rule), SUPPLY);
    expect(s('tier').onTimeRevenue).toBe(1_711_000);
    expect(s('first-come').onTimeRevenue).toBe(1_395_000);
    expect(s('tier').onTimeRevenue).toBeGreaterThan(s('pro-rata').onTimeRevenue);
  });

  it('pro rata shares week 1 by open quantity, so Halvard gets 45% on time', () => {
    const s = summarise(allocate(ORDERS, SUPPLY, 'pro-rata'), SUPPLY);
    expect(s.strategicOnTimePct).toBeCloseTo(45, 0);
    expect(byOrder('pro-rata')['SO-7801'].lines[0]).toEqual({ week: 1, qty: 360 });
  });

  it('promises every unit when supply covers demand, and reports the gap when it does not', () => {
    expect(summarise(allocate(ORDERS, SUPPLY, 'tier'), SUPPLY).notPromisedQty).toBe(0);
    const short = [{ week: 1, qty: 900 }];
    expect(summarise(allocate(ORDERS, short, 'tier'), short).notPromisedQty).toBe(1100);
  });
});
