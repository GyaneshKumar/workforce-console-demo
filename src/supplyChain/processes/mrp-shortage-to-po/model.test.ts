import { describe, expect, it } from 'vitest';
import { heldQty, proposeSplit, releaseCheck, releasedNow, SEED, totalShortage, withShortage } from './model';

describe('MRP shortage to PO', () => {
  it('seeds the deck story: 2,400 short across 14 planned orders', () => {
    expect(totalShortage(SEED)).toBe(2400);
    expect(SEED.plannedOrders).toHaveLength(14);
  });

  it('DP-1 keeps the 70/30 split: 1,680 to Calvera, 720 to Oshiro, $10,800 premium', () => {
    const split = proposeSplit(SEED);
    expect(split.adjustment).toBeNull();
    expect(split.buys.map((b) => b.qty)).toEqual([1680, 720]);
    expect(split.splitPremium).toBe(10800);
  });

  it('DP-1 moves 10 points of quota when Calvera falls below the on-time floor', () => {
    const split = proposeSplit({ ...SEED, primary: { ...SEED.primary, onTimePct: 65 } });
    expect(split.primaryShare).toBeCloseTo(0.6);
    expect(split.buys.map((b) => b.qty)).toEqual([1440, 960]);
    expect(split.adjustment).toMatch(/below the 70% floor/);
  });

  it('rounds buys to whole packs and never buys less than the shortage', () => {
    const input = withShortage(SEED, 2410);
    const split = proposeSplit(input);
    expect(split.buys.every((b) => b.qty % 40 === 0)).toBe(true);
    expect(split.buys[0].qty + split.buys[1].qty).toBeGreaterThanOrEqual(2410);
  });

  it('DP-2 releases 1,000 from Calvera Taiwan and holds 680 for the unapproved Penang site', () => {
    const lines = releaseCheck(SEED, proposeSplit(SEED));
    expect(lines.map((l) => [l.siteName, l.qty, l.check])).toEqual([
      ['Calvera Taiwan', 1000, 'Clear'],
      ['Calvera Penang (new site)', 680, 'Blocked'],
      ['Oshiro Osaka', 720, 'Clear'],
    ]);
    expect(releasedNow(lines)).toBe(1720);
    expect(heldQty(lines)).toBe(680);
  });

  it('DP-2 releases everything once Penang is approved', () => {
    const approved = { ...SEED, primary: { ...SEED.primary, sites: SEED.primary.sites.map((s) => ({ ...s, approved: true })) } };
    const lines = releaseCheck(approved, proposeSplit(approved));
    expect(heldQty(lines)).toBe(0);
  });

  it('DP-2 blocks a line with an open trade hold, even at an approved site', () => {
    const held = { ...SEED, tradeHolds: { 'oshiro-osaka': 'Origin declaration expired' } };
    const lines = releaseCheck(held, proposeSplit(held));
    expect(lines.find((l) => l.siteName === 'Oshiro Osaka')).toMatchObject({ check: 'Blocked', reason: 'Origin declaration expired' });
  });
});
