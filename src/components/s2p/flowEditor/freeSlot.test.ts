import { describe, expect, it } from 'vitest';
import { FREE_SLOT_GAP, findFreeOffset, isClear } from './freeSlot';

const box = (x: number, y: number, w = 216, h = 88) => ({ x, y, w, h });

describe('findFreeOffset', () => {
  it('keeps a place that is already clear by 48 px', () => {
    expect(findFreeOffset([box(400, 0)], [box(0, 0)])).toEqual({ dx: 0, dy: 0 });
  });

  it('moves a box off one it would cover, to the nearest free place, keeping the gap', () => {
    const others = [box(0, 0)];
    const o = findFreeOffset([box(10, 10)], others);
    expect(o.dx !== 0 || o.dy !== 0).toBe(true);
    const moved = box(10 + o.dx, 10 + o.dy);
    expect(isClear([moved], others, FREE_SLOT_GAP)).toBe(true);
    // The nearest: straight down (88 + 48 - 10 = 126, on the 24 px grid 144) beats sideways (216 + 48 - 10).
    expect(o).toEqual({ dx: 0, dy: 144 });
  });

  it('treats a gap under 48 px as taken', () => {
    expect(isClear([box(250, 0)], [box(0, 0)])).toBe(false);
    expect(isClear([box(264, 0)], [box(0, 0)])).toBe(true);
  });

  it('searches outward past a row of boxes, nearest first', () => {
    // A row of boxes 264 apart (48 px gaps): no room inside the row; the box goes above or below it.
    const row = [0, 264, 528, 792].map((x) => box(x, 0));
    const o = findFreeOffset([box(264, 0)], row);
    const moved = box(264 + o.dx, o.dy);
    expect(isClear([moved], row)).toBe(true);
    expect(o.dx).toBe(0);
    expect(Math.abs(o.dy)).toBe(144);
  });

  it('moves a ready-made group as one, every box clear', () => {
    const group = [box(100, 100), box(380, 100), box(660, 100)];
    const others = [box(400, 120)];
    const o = findFreeOffset(group, others);
    const moved = group.map((r) => ({ ...r, x: r.x + o.dx, y: r.y + o.dy }));
    expect(isClear(moved, others)).toBe(true);
    // Kept together: same spacing.
    expect(moved[1].x - moved[0].x).toBe(280);
    expect(moved[2].x - moved[1].x).toBe(280);
  });

  it('prefers right over left, and down over up, at the same distance', () => {
    // A square exactly on another: right and down are as near (148 -> 168 on the grid); right wins.
    expect(findFreeOffset([box(0, 0, 100, 100)], [box(0, 0, 100, 100)])).toEqual({ dx: 168, dy: 0 });
    // Left and right blocked: down and up are as near; down wins.
    const walls = [box(0, 0, 100, 100), box(-300, -200, 200, 500), box(200, -200, 200, 500)];
    expect(findFreeOffset([box(0, 0, 100, 100)], walls)).toEqual({ dx: 0, dy: 168 });
    // A tall box: right is nearer than down; never left at the same distance.
    const o = findFreeOffset([box(0, 0, 40, 400)], [box(0, 0, 40, 400)]);
    expect(o.dx).toBeGreaterThan(0);
    expect(o.dy).toBe(0);
  });
});
