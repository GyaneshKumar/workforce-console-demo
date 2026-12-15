import { describe, expect, it } from 'vitest';
import { BATCH, CLEARED, NEW_CUSTOMER, nameSimilarity, ORDER, orderFlags, overallRisk, RESTRICTED_LIST, screenParty } from './model';

describe('Restricted party screening', () => {
  it('ignores company suffixes when comparing names', () => {
    expect(nameSimilarity('Corvane Holdings Ltd', 'Corvane')).toBe(1);
    expect(nameSimilarity('Harbourline Distribution Pte Ltd', 'Harbor Lynx Logistics')).toBe(0);
  });

  it('finds no name match for Harbourline, but a 60% listed owner', () => {
    const r = screenParty(NEW_CUSTOMER, RESTRICTED_LIST, CLEARED);
    expect(r.nameHits).toHaveLength(0);
    expect(r.listedOwners.map((o) => o.listed.id)).toEqual(['RL-0412']);
    expect(r.listedOwnershipPct).toBe(60);
    expect(r.status).toBe('Restricted by ownership');
  });

  it('stays below the ownership rule at 49%', () => {
    const party = { ...NEW_CUSTOMER, owners: [{ name: 'Corvane Holdings Ltd', sharePct: 49 }, { name: 'Tan Wei Ming', sharePct: 51 }] };
    expect(screenParty(party, RESTRICTED_LIST, CLEARED).status).toBe('Clear');
  });

  it('suppresses a match already cleared as false, and raises a new one', () => {
    const results = BATCH.map((p) => screenParty(p, RESTRICTED_LIST, CLEARED));
    expect(results.map((r) => r.status)).toEqual(['Clear', 'False match suppressed', 'Clear', 'Possible name match']);
  });

  it('flags an order two and a half times the forecast, shipped to a forwarder', () => {
    const f = orderFlags(ORDER);
    expect(f.multipleOfForecast).toBeCloseTo(2.5, 1);
    expect(f.flags).toHaveLength(2);
  });

  it('rates the new distributor high risk', () => {
    expect(overallRisk(screenParty(NEW_CUSTOMER, RESTRICTED_LIST, CLEARED), orderFlags(ORDER))).toBe('High');
    const small = { ...NEW_CUSTOMER, owners: [{ name: 'Tan Wei Ming', sharePct: 100 }] };
    expect(overallRisk(screenParty(small, RESTRICTED_LIST, CLEARED), orderFlags({ ...ORDER, qty: 160, shipToIsForwarder: false }))).toBe('Low');
  });
});
