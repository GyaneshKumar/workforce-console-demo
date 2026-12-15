import { describe, expect, it } from 'vitest';
import { annualSaving, RFQ, score, weights } from './model';

describe('supplier sourcing and qualification', () => {
  it('splits the weight left after price 40/35/25', () => {
    expect(weights(40)).toEqual({ price: 40, quality: 24, delivery: 21, risk: 15 });
  });

  it('at a 40% price weight the qualified incumbent wins', () => {
    const r = score(RFQ.bids, 40);
    expect(r[0].supplier).toBe('Halvorsen Substrates');
    expect(r[0].qualified).toBe(true);
  });

  it('at a 55% price weight the cheaper bidder with one open document wins', () => {
    const r = score(RFQ.bids, 55);
    expect(r.map((s) => s.supplier)).toEqual(['Kaito Materials', 'Halvorsen Substrates', 'Sunrise Electro']);
    expect(r[0].gaps).toEqual(['Conflict minerals declaration']);
  });

  it('the lowest bid never wins on its quality record', () => {
    for (const p of [20, 45, 70]) expect(score(RFQ.bids, p)[2].supplier).toBe('Sunrise Electro');
  });

  it('prices the saving against the highest bid', () => {
    expect(annualSaving(RFQ.bids, RFQ.bids[1], RFQ.annualQty)).toBe(432_000);
  });
});
