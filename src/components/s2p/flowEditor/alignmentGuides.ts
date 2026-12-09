/**
 * FE-01 alignment guides: while a box moves, its left, centre or right (top, middle or bottom)
 * holds to another box's matching line when within the threshold, and a thin line shows it.
 * Pure: works in canvas units; the caller passes the threshold already divided by the zoom.
 */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Guide {
  /** 'v' is a vertical line at x = pos; 'h' a horizontal line at y = pos. */
  orientation: 'v' | 'h';
  pos: number;
  from: number;
  to: number;
}

export interface AlignResult {
  dx: number;
  dy: number;
  guides: Guide[];
}

const xs = (r: Rect) => [r.x, r.x + r.w / 2, r.x + r.w];
const ys = (r: Rect) => [r.y, r.y + r.h / 2, r.y + r.h];

function bestOffset(moving: number[], others: number[][], threshold: number): number | null {
  let best: number | null = null;
  for (const lines of others) {
    for (const o of lines) {
      for (const m of moving) {
        const d = o - m;
        if (Math.abs(d) <= threshold && (best === null || Math.abs(d) < Math.abs(best))) best = d;
      }
    }
  }
  return best;
}

export function alignToNeighbours(moving: Rect, others: Rect[], threshold: number): AlignResult {
  if (others.length === 0) return { dx: 0, dy: 0, guides: [] };
  const dx = bestOffset(xs(moving), others.map(xs), threshold) ?? 0;
  const dy = bestOffset(ys(moving), others.map(ys), threshold) ?? 0;
  const held: Rect = { ...moving, x: moving.x + dx, y: moving.y + dy };
  const guides: Guide[] = [];
  const eps = 0.5;

  for (const mx of xs(held)) {
    const matching = others.filter((o) => xs(o).some((ox) => Math.abs(ox - mx) < eps));
    if (matching.length === 0) continue;
    const all = [held, ...matching];
    guides.push({
      orientation: 'v',
      pos: mx,
      from: Math.min(...all.map((r) => r.y)) - 12,
      to: Math.max(...all.map((r) => r.y + r.h)) + 12,
    });
  }
  for (const my of ys(held)) {
    const matching = others.filter((o) => ys(o).some((oy) => Math.abs(oy - my) < eps));
    if (matching.length === 0) continue;
    const all = [held, ...matching];
    guides.push({
      orientation: 'h',
      pos: my,
      from: Math.min(...all.map((r) => r.x)) - 12,
      to: Math.max(...all.map((r) => r.x + r.w)) + 12,
    });
  }
  return { dx, dy, guides };
}

/** The guide threshold of the spec, in screen pixels. */
export const GUIDE_THRESHOLD_PX = 6;
