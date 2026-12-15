import { describe, expect, it } from 'vitest';
import { blendedForecast, forecastBias, net, SEED } from './model';

describe('Demand and supply planning', () => {
  it('PL-1 finds demand running 12% above the statistical forecast', () => {
    expect(forecastBias(SEED.history)).toBeCloseTo(12, 0);
  });

  it('PL-1 keeps the firm weeks and lifts weeks 3 to 8', () => {
    expect(blendedForecast(SEED, 15)).toEqual([300, 300, 345, 345, 345, 345, 345, 345]);
  });

  it('PL-2 plans lots to hold safety stock, flagging those inside lead time', () => {
    const { rows, orders } = net(SEED, blendedForecast(SEED, 15), 400);
    expect(rows.every((r) => r.projected >= 400)).toBe(true);
    expect(orders.map((o) => [o.needWeek, o.qty, o.insideLeadTime])).toEqual([
      [6, 200, false],
      [7, 400, false],
      [8, 200, false],
    ]);
  });

  it('flags a lot needed inside the three-week lead time as an expedite', () => {
    const { orders } = net(SEED, blendedForecast(SEED, 40), 600);
    expect(orders[0]).toMatchObject({ needWeek: 3, insideLeadTime: true });
  });

  it('plans nothing when stock and receipts cover demand', () => {
    const { orders } = net({ ...SEED, onHand: 5000 }, blendedForecast(SEED, 0), 400);
    expect(orders).toHaveLength(0);
  });
});
