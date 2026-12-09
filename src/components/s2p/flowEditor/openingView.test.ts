import { describe, expect, it } from 'vitest';
import { OPENING_MIN_ZOOM, openingViewport } from './openingView';

describe('openingViewport', () => {
  it('fits a small stage at 100% at most, centred', () => {
    const v = openingViewport({ x: 0, y: 0, w: 400, h: 200 }, null, 1200, 800);
    expect(v.zoom).toBe(1);
    expect(v.x).toBe(400);
    expect(v.y).toBe(300);
  });

  it('fits a stage that fits between 75% and 100%', () => {
    const v = openingViewport({ x: 100, y: 0, w: 1300, h: 400 }, null, 1200, 800);
    expect(v.zoom).toBeCloseTo((1200 - 96) / 1300);
    expect(v.zoom).toBeGreaterThanOrEqual(OPENING_MIN_ZOOM);
  });

  it('never opens below 75%: a wide stage opens at 75% with its Start at the left', () => {
    const start = { x: 40, y: 300, w: 160, h: 60 };
    const v = openingViewport({ x: 40, y: 200, w: 3000, h: 300 }, start, 1000, 700);
    expect(v.zoom).toBe(OPENING_MIN_ZOOM);
    expect(start.x * v.zoom + v.x).toBe(48);
    // The whole height fits: centred down.
    expect(200 * v.zoom + v.y).toBeCloseTo((700 - 300 * 0.75) / 2);
  });

  it('a tall stage opens on the Start without a gap above the top box', () => {
    const start = { x: 0, y: 0, w: 160, h: 60 };
    const v = openingViewport({ x: 0, y: 0, w: 3000, h: 3000 }, start, 1000, 700);
    expect(v.zoom).toBe(OPENING_MIN_ZOOM);
    expect(v.y).toBe(48);
  });
});
