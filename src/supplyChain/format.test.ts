import { describe, expect, it } from 'vitest';
import { money, num, pct, roundUpToPack } from './format';

describe('supply chain formatting', () => {
  it('formats money', () => {
    expect(money(10800)).toBe('$10,800');
    expect(money(2_400_000)).toBe('$2.4M');
    expect(money(-1900)).toBe('-$1,900');
  });
  it('formats numbers and percentages', () => {
    expect(num(2400)).toBe('2,400');
    expect(pct(78)).toBe('78%');
  });
  it('rounds up to packs', () => {
    expect(roundUpToPack(1681, 40)).toBe(1720);
    expect(roundUpToPack(1680, 40)).toBe(1680);
  });
});
