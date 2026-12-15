import { describe, expect, it } from 'vitest';
import { drawback, DRAWBACK, ftaSaving } from './model';

describe('duty recovery and FTA', () => {
  const lines = drawback(DRAWBACK.entries);

  it('refunds 99% of the duty on the exported share', () => {
    expect(lines.map((l) => l.refund)).toEqual([33_264, 10_989, 8732, 7425]);
  });

  it('only entries inside the window can be claimed', () => {
    expect(lines.filter((l) => l.inWindow).map((l) => l.entry)).toEqual(['E-2201', 'E-2207', 'E-2240']);
    expect(lines.filter((l) => l.inWindow).reduce((s, l) => s + l.refund, 0)).toBe(51_678);
  });

  it('qualifies for preferential duty at 40% regional value content', () => {
    expect(ftaSaving(55)).toEqual({ rvc: 45, qualifies: true, saving: 156_000 });
    expect(ftaSaving(60).qualifies).toBe(true);
    expect(ftaSaving(62)).toEqual({ rvc: 38, qualifies: false, saving: 0 });
  });
});
