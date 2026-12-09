import { describe, expect, it } from 'vitest';
import {
  OPENING_MIN_ZOOM,
  fitViewport,
  isInView,
  minimapRect,
  openingViewport,
  overflowSides,
  panToReveal,
  toScreen,
} from './openingView';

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

const overlaps = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

describe('opening view at the two checked window sizes (panels push the canvas)', () => {
  // The Invoice stage: four boxes in a row, 216 wide, 80 apart.
  const row = { x: 0, y: 0, w: 4 * 216 + 3 * 80, h: 104 };
  const start = { x: 0, y: 0, w: 216, h: 104 };

  it('1440 by 900 with "Objects" open (canvas 1176 by 844): fitted with 48 px padding, 75% or more', () => {
    const frame = { w: 1440 - 264, h: 900 - 56 };
    const v = openingViewport(row, start, frame.w, frame.h, minimapRect(frame));
    expect(v.zoom).toBeGreaterThanOrEqual(OPENING_MIN_ZOOM);
    const s = toScreen(row, v);
    expect(s.x).toBeGreaterThanOrEqual(48 - 0.01);
    expect(s.x + s.w).toBeLessThanOrEqual(frame.w - 48 + 0.01);
    expect(overlaps(s, minimapRect(frame))).toBe(false);
  });

  it('1024 by 768 with the rail (canvas 976 by 712): too wide at 75%, so 75% on the Start and the right edge cued', () => {
    const frame = { w: 1024 - 48, h: 768 - 56 };
    const wide = { ...row, w: 5 * 216 + 4 * 120 };
    const v = openingViewport(wide, start, frame.w, frame.h, minimapRect(frame));
    expect(v.zoom).toBe(OPENING_MIN_ZOOM);
    expect(start.x * v.zoom + v.x).toBe(48);
    expect(overflowSides(wide, v, frame)).toEqual({ left: false, right: true, top: false, bottom: false });
  });
});

describe('fitViewport', () => {
  it('keeps the boxes off the minimap: fitted beside or above it when centring would cover it', () => {
    const frame = { w: 1000, h: 600 };
    const avoid = minimapRect(frame);
    // A tall block that, centred, would reach the bottom right.
    const content = { x: 0, y: 0, w: 1400, h: 900 };
    const v = fitViewport(content, frame, { pad: 48, avoid });
    expect(overlaps(toScreen(content, v), avoid)).toBe(false);
    const plain = fitViewport(content, frame, { pad: 48 });
    expect(overlaps(toScreen(content, plain), avoid)).toBe(true);
  });

  it('never zooms past 100%', () => {
    expect(fitViewport({ x: 0, y: 0, w: 100, h: 50 }, { w: 1000, h: 800 }).zoom).toBe(1);
  });
});

describe('panToReveal', () => {
  const frame = { w: 800, h: 600 };
  it('leaves the view alone when the box is in view', () => {
    const vp = { x: 0, y: 0, zoom: 1 };
    expect(panToReveal({ x: 100, y: 100, w: 216, h: 88 }, vp, frame)).toBe(vp);
  });

  it('pans the least distance to bring a box past the right edge in, zoom kept', () => {
    const vp = { x: 0, y: 0, zoom: 0.75 };
    const box = { x: 1000, y: 100, w: 216, h: 88 };
    const next = panToReveal(box, vp, frame, null, 48);
    expect(next.zoom).toBe(0.75);
    expect(isInView(box, next, frame, null, 47.99)).toBe(true);
    expect(toScreen(box, next).x + 216 * 0.75).toBeCloseTo(800 - 48);
  });

  it('moves a new box out from under the minimap', () => {
    const avoid = minimapRect(frame);
    const vp = { x: 0, y: 0, zoom: 1 };
    const box = { x: avoid.x + 10, y: avoid.y + 10, w: 120, h: 60 };
    const next = panToReveal(box, vp, frame, avoid, 24);
    expect(overlaps(toScreen(box, next), avoid)).toBe(false);
    expect(isInView(box, next, frame, avoid, 23.99)).toBe(true);
  });
});
