import { describe, expect, it } from 'vitest';
import { checkEntry, checkOrigin, DECLARATION, EVIDENCE, landedCost, SHIPMENT } from './model';

describe('Import, duty and landed cost', () => {
  it('TC-4 finds the two-year-old declaration stale and Malaysia supported by the plant record', () => {
    const o = checkOrigin(DECLARATION, EVIDENCE);
    expect(o.declarationCurrent).toBe(false);
    expect(o.supportedOrigin).toBe('Malaysia');
    expect(o.conflicts).toHaveLength(2);
    expect(checkOrigin({ ...DECLARATION, ageMonths: 6 }, EVIDENCE).declarationCurrent).toBe(true);
  });

  it('TC-5 catches $10,500 of extra duty if the broker files China', () => {
    const e = checkEntry(SHIPMENT, 'China', checkOrigin(DECLARATION, EVIDENCE), 5);
    expect(e.mismatch).toBe(true);
    expect(e.dutyAtRisk).toBe(10_500);
  });

  it('builds the landed cost finance accrues', () => {
    const lc = landedCost(SHIPMENT, 'Malaysia', 5);
    expect(lc).toMatchObject({ goodsValue: 210_000, freight: 6300, insurance: 630, duty: 5250, fees: 1185 });
    expect(lc.total).toBe(223_365);
    expect(lc.perUnit).toBeCloseTo(37.23, 2);
  });

  it('finds nothing at risk when the broker files the supported origin', () => {
    const e = checkEntry(SHIPMENT, 'Malaysia', checkOrigin(DECLARATION, EVIDENCE), 5);
    expect(e.mismatch).toBe(false);
    expect(e.dutyAtRisk).toBe(0);
  });
});
