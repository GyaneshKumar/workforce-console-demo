import { describe, expect, it } from 'vitest';
import { planSupply, proposeReserve, scoreRisk, SEED, totalSupply } from './model';

describe('Inventory optimization', () => {
  it('starts at five months of cover', () => {
    expect(totalSupply(SEED)).toBe(2720);
    expect(scoreRisk(SEED, 0).coverBefore).toBeCloseTo(5);
    expect(scoreRisk(SEED, 0).excessWafers).toBe(0);
  });

  it('INV-2: a 40% cut leaves 762 wafers, $2.4M, above six months of cover', () => {
    const risk = scoreRisk(SEED, 40);
    expect(risk.coverAfter).toBeCloseTo(8.33, 1);
    expect(risk.excessWafers).toBe(762);
    expect(risk.excessValue).toBe(2_400_300);
    expect(risk.drivers).toEqual(['Forecast cut 40%', '400 open wafer starts']);
  });

  it('INV-4 and INV-3: cancel 250, defer 150, move 362 to NX-42, back to six months', () => {
    const plan = planSupply(SEED, scoreRisk(SEED, 40));
    expect(plan).toMatchObject({ cancelStarts: 250, deferStarts: 150, moveToSister: 362, residualExcess: 0 });
    expect(plan.coverAfterPlan).toBeCloseTo(6, 2);
    expect(plan.spendAvoided).toBe(1_260_000);
  });

  it('touches only as many starts as the excess needs', () => {
    const plan = planSupply(SEED, scoreRisk(SEED, 10));
    const risk = scoreRisk(SEED, 10);
    expect(plan.cancelStarts + plan.deferStarts + plan.moveToSister).toBe(risk.excessWafers);
  });

  it('leaves residual excess when the sister product cannot absorb it', () => {
    const plan = planSupply(SEED, scoreRisk(SEED, 60));
    expect(plan.moveToSister).toBe(600);
    expect(plan.residualExcess).toBeGreaterThan(0);
  });

  it('INV-6: reserves half the cost of 200 aged wafers, plus any residual excess', () => {
    const plan = planSupply(SEED, scoreRisk(SEED, 40));
    expect(proposeReserve(SEED, plan).amount).toBe(315_000);
    const heavy = planSupply(SEED, scoreRisk(SEED, 60));
    expect(proposeReserve(SEED, heavy).amount).toBe(315_000 + heavy.residualExcess * 3150);
  });
});
