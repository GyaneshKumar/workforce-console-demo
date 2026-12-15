import { describe, expect, it } from 'vitest';
import { TEXT_BOOST_MAX, textBoost } from './FlowBoxVisual';

describe('box text at 75 to 82% zoom', () => {
  it('grows up to 15% below 100%, so the kind label is about 9.5 px on screen at 75%', () => {
    expect(textBoost(1)).toBe(1);
    expect(textBoost(1.5)).toBe(1);
    expect(textBoost(0.75)).toBe(TEXT_BOOST_MAX);
    expect(textBoost(0.82)).toBe(TEXT_BOOST_MAX);
    expect(11 * textBoost(0.75) * 0.75).toBeGreaterThanOrEqual(9.4);
    expect(textBoost(0.9)).toBeCloseTo(0.95 / 0.9, 3);
  });

  it('tapers to none under 60%, where an overview is read by its shapes', () => {
    expect(textBoost(0.55)).toBeCloseTo(1 + (TEXT_BOOST_MAX - 1) * 0.5, 3);
    expect(textBoost(0.5)).toBe(1);
    expect(textBoost(0.3)).toBe(1);
    expect(textBoost(0)).toBe(1);
  });
});
