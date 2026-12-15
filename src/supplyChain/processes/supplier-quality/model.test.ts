import { describe, expect, it } from 'vitest';
import { inspect, LOT, samplingPlan, skipLotEligible } from './model';

describe('supplier quality', () => {
  it('picks the AQL 0.65 sampling plan by lot size', () => {
    expect(samplingPlan(5000)).toEqual({ sample: 200, accept: 3, reject: 4 });
    expect(samplingPlan(900)).toEqual({ sample: 80, accept: 1, reject: 2 });
  });

  it('ten accepted lots in a row earn skip-lot', () => {
    expect(skipLotEligible(LOT.history)).toBe(true);
    expect(skipLotEligible(['Rejected', ...LOT.history])).toBe(false);
  });

  it('fails the lot above the acceptance number and prices the claim', () => {
    const r = inspect(LOT, 6);
    expect(r.passed).toBe(false);
    expect(r.defectRatePct).toBe(3);
    expect(r.expectedDefective).toBe(150);
    expect(r.rtvClaim).toBe(93_200);
    expect(r.sortCost).toBe(1750);
  });

  it('passes the lot at the acceptance number', () => {
    expect(inspect(LOT, 3).passed).toBe(true);
  });
});
