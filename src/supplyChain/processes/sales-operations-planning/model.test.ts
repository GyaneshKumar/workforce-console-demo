import { describe, expect, it } from 'vitest';
import { buildAhead, cheapest, constrain, demandWithGrowth, overtimeOnly, SEED, shortfall } from './model';

describe('sales and operations planning', () => {
  const d20 = demandWithGrowth(SEED, 20);

  it('grows the sales plan and finds the gap against capacity', () => {
    expect(d20).toEqual([9600, 10200, 11400, 12000, 12600, 11400]);
    expect(shortfall(SEED, d20)).toEqual([0, 200, 1400, 2000, 2600, 1400]);
  });

  it('costs overtime up to the monthly limit', () => {
    const r = overtimeOnly(SEED, d20);
    expect(r.overtimeUnits).toBe(6000);
    expect(r.lostUnits).toBe(1600);
    expect(r.addedCost).toBe(54_000);
    expect(r.total).toBe(121_200);
  });

  it('builds ahead only what later months need, then uses overtime', () => {
    const r = buildAhead(SEED, d20);
    expect(r.endStock).toEqual([400, 200, 0, 0, 0, 0]);
    expect(r.overtimeUnits).toBe(5600);
    expect(r.addedCost).toBe(51_300);
    expect(cheapest([r, overtimeOnly(SEED, d20), constrain(SEED, d20)]).id).toBe('build-ahead');
  });

  it('prices shipping to capacity as lost margin', () => {
    expect(constrain(SEED, d20).lostMargin).toBe(7600 * 42);
  });

  it('with no growth, building ahead covers the one short month', () => {
    const d0 = demandWithGrowth(SEED, 0);
    const r = buildAhead(SEED, d0);
    expect(r.lostUnits).toBe(0);
    expect(r.overtimeUnits).toBe(0);
    expect(r.addedCost).toBe(3000);
  });
});
