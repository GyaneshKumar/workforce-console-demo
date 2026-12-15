import { describe, expect, it } from 'vitest';
import { checkLot, LOTS, withYield } from './model';

describe('outside processing', () => {
  const checks = LOTS.map((l) => checkLot(l));

  it('claims the die short of the contract yield', () => {
    const k118 = checks[2];
    expect(k118.shortfallDie).toBe(750);
    expect(k118.yieldClaim).toBe(9000);
  });

  it('claims a wafer the subcontractor did not return', () => {
    const k119 = checks[3];
    expect(k119.missingWafers).toBe(1);
    expect(k119.missingClaim).toBe(6912);
    expect(k119.yieldClaim).toBe(0);
  });

  it('lots at or above the contract yield have no claim', () => {
    expect(checks[0].claim + checks[1].claim).toBe(0);
  });

  it('caps the yield claim per lot', () => {
    expect(checkLot(withYield(LOTS, 'K-118', 85)[2]).yieldClaim).toBe(15_000);
  });
});
