import { describe, expect, it } from 'vitest';
import { FLOATING_BAR_GAP_PX, placeFloatingBar } from './floatingBarPlace';

const bar = { w: 240, h: 38 };
const overlaps = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

describe('placeFloatingBar', () => {
  it('sits above the selection with an 8 px gap, centred', () => {
    const sel = { x: 300, y: 200, w: 200, h: 100 };
    const p = placeFloatingBar(sel, bar, 1000, 700);
    expect(p.side).toBe('above');
    expect(p.y + bar.h + FLOATING_BAR_GAP_PX).toBe(sel.y);
    expect(p.x + bar.w / 2).toBe(sel.x + sel.w / 2);
  });

  it('flips below when there is no room above', () => {
    const sel = { x: 300, y: 20, w: 200, h: 100 };
    const p = placeFloatingBar(sel, bar, 1000, 700);
    expect(p.side).toBe('below');
    expect(p.y).toBe(sel.y + sel.h + FLOATING_BAR_GAP_PX);
  });

  it('never covers the selection while the bar fits beside it', () => {
    const sel = { x: 100, y: 10, w: 300, h: 680 };
    const p = placeFloatingBar(sel, bar, 1000, 700);
    expect(p.side).toBe('right');
    expect(overlaps({ ...p, ...bar }, sel)).toBe(false);
  });

  it('stays inside the uncovered width', () => {
    const sel = { x: 820, y: 300, w: 160, h: 80 };
    const p = placeFloatingBar(sel, bar, 900, 700);
    expect(p.x + bar.w).toBeLessThanOrEqual(892);
  });
});
