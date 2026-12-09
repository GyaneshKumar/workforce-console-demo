import { describe, expect, it } from 'vitest';
import {
  alignBend,
  arrivalSideToward,
  clampLabelAt,
  exitPoint,
  labelRect,
  midHandleClearOf,
  outlinePolygon,
  snapTarget,
  type ShapedBox,
  attachSide,
  boxAt,
  boxOriginForSide,
  connectorGeometry,
  fractionNearest,
  isNearPath,
  nearestSide,
  orthogonalRoute,
  pointAtFraction,
  segmentAxes,
  segmentCrossesBox,
  sidePoint,
  simplifyOrthogonal,
  STUB,
  type Box,
  type Pt,
} from './connectorPath';

const A: Box = { x: 0, y: 0, w: 200, h: 80 };
const B: Box = { x: 400, y: 0, w: 200, h: 80 };

/** Parses the numbers of an SVG path's commands. */
function commands(d: string): { cmd: string; pts: Pt[] }[] {
  const out: { cmd: string; pts: Pt[] }[] = [];
  const re = /([MLCQ])([^MLCQ]*)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(d))) {
    const nums = m[2].trim().split(/[\s,]+/).filter(Boolean).map(Number);
    const pts: Pt[] = [];
    for (let i = 0; i < nums.length; i += 2) pts.push({ x: nums[i], y: nums[i + 1] });
    out.push({ cmd: m[1], pts });
  }
  return out;
}

const lastTwo = (d: string): [Pt, Pt] => {
  const cs = commands(d);
  const all = cs.flatMap((c) => c.pts);
  return [all[all.length - 2], all[all.length - 1]];
};
const firstTwo = (d: string): [Pt, Pt] => {
  const all = commands(d).flatMap((c) => c.pts);
  return [all[0], all[1]];
};

describe('sides', () => {
  it('puts a side point at the middle of each side', () => {
    expect(sidePoint(A, 'top')).toEqual({ x: 100, y: 0 });
    expect(sidePoint(A, 'right')).toEqual({ x: 200, y: 40 });
    expect(sidePoint(A, 'bottom')).toEqual({ x: 100, y: 80 });
    expect(sidePoint(A, 'left')).toEqual({ x: 0, y: 40 });
  });

  it('finds the nearest side for a point inside or outside the box', () => {
    expect(nearestSide(A, { x: 100, y: 5 })).toBe('top');
    expect(nearestSide(A, { x: 190, y: 40 })).toBe('right');
    expect(nearestSide(A, { x: 60, y: 76 })).toBe('bottom');
    expect(nearestSide(A, { x: 3, y: 30 })).toBe('left');
    expect(nearestSide(A, { x: 100, y: -50 })).toBe('top');
    expect(nearestSide(A, { x: 260, y: 50 })).toBe('right');
  });

  it('attaches to the side nearest the pointer, or the side facing the source when released in the middle', () => {
    expect(attachSide(A, { x: 100, y: 4 }, { x: 900, y: 40 })).toBe('top');
    expect(attachSide(A, { x: 100, y: 40 }, { x: 900, y: 40 })).toBe('right');
    expect(attachSide(A, { x: 100, y: 40 }, { x: 100, y: 500 })).toBe('bottom');
    expect(attachSide(A, { x: 100, y: 40 }, { x: -300, y: 60 })).toBe('left');
    expect(attachSide(A, { x: 100, y: 40 }, null)).toBe('top');
  });

  it('enters a new box from the side facing where the line came from', () => {
    expect(arrivalSideToward({ x: 0, y: 0 }, { x: 100, y: 10 })).toBe('left');
    expect(arrivalSideToward({ x: 0, y: 0 }, { x: -100, y: 10 })).toBe('right');
    expect(arrivalSideToward({ x: 0, y: 0 }, { x: 10, y: 100 })).toBe('top');
    expect(arrivalSideToward({ x: 0, y: 0 }, { x: 10, y: -100 })).toBe('bottom');
  });

  it('places a box so that the chosen side sits on the point', () => {
    for (const side of ['top', 'right', 'bottom', 'left'] as const) {
      const o = boxOriginForSide({ x: 500, y: 300 }, side, 216, 88);
      expect(sidePoint({ x: o.x, y: o.y, w: 216, h: 88 }, side)).toEqual({ x: 500, y: 300 });
    }
  });

  it('finds the top-most box under a point, with padding', () => {
    const items = [
      { id: 'a', box: A },
      { id: 'b', box: { x: 150, y: 20, w: 100, h: 40 } },
    ];
    expect(boxAt(items, { x: 160, y: 30 })?.id).toBe('b');
    expect(boxAt(items, { x: 20, y: 20 })?.id).toBe('a');
    expect(boxAt(items, { x: 300, y: 300 })).toBeNull();
    expect(boxAt(items, { x: 253, y: 30 }, 4)?.id).toBe('b');
  });
});

describe('polylines', () => {
  const line: Pt[] = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 100 },
  ];
  it('walks a polyline by fraction of its length', () => {
    expect(pointAtFraction(line, 0)).toEqual({ x: 0, y: 0 });
    expect(pointAtFraction(line, 0.5)).toEqual({ x: 100, y: 0 });
    expect(pointAtFraction(line, 0.75)).toEqual({ x: 100, y: 50 });
    expect(pointAtFraction(line, 1)).toEqual({ x: 100, y: 100 });
  });
  it('finds the fraction nearest to a point (label dragged along the line)', () => {
    expect(fractionNearest(line, { x: 50, y: 20 })).toBeCloseTo(0.25);
    expect(fractionNearest(line, { x: 140, y: 50 })).toBeCloseTo(0.75);
  });
  it('drops collinear and repeated points but keeps turns back', () => {
    expect(
      simplifyOrthogonal([
        { x: 0, y: 0 },
        { x: 0, y: 0 },
        { x: 50, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 50 },
      ])
    ).toEqual([
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 50 },
    ]);
  });
  it('tests axis-aligned segments against boxes', () => {
    expect(segmentCrossesBox({ x: -10, y: 40 }, { x: 300, y: 40 }, A)).toBe(true);
    expect(segmentCrossesBox({ x: -10, y: 90 }, { x: 300, y: 90 }, A)).toBe(false);
    expect(segmentCrossesBox({ x: 0, y: -10 }, { x: 0, y: 100 }, A)).toBe(false);
  });
});

describe('right-angled routing', () => {
  it('runs square out of the source side and square into the target side', () => {
    const s = sidePoint(A, 'right');
    const t = sidePoint(B, 'left');
    const r = orthogonalRoute(s, 'right', t, 'left', [A, B]);
    expect(r[0]).toEqual(s);
    expect(r[r.length - 1]).toEqual(t);
    expect(segmentAxes(r).every((a) => a !== null)).toBe(true);
    // Straight across when the sides face each other on one line.
    expect(r).toHaveLength(2);
  });

  it('goes round its own boxes when the target is behind the source', () => {
    const s = sidePoint(B, 'right');
    const t = sidePoint(A, 'left');
    const r = orthogonalRoute(s, 'right', t, 'left', [B, A]);
    expect(r[1]).toEqual({ x: s.x + STUB, y: s.y });
    expect(r[r.length - 2]).toEqual({ x: t.x - STUB, y: t.y });
    for (let i = 2; i < r.length - 1; i += 1) {
      expect(segmentCrossesBox(r[i - 1], r[i], A)).toBe(false);
      expect(segmentCrossesBox(r[i - 1], r[i], B)).toBe(false);
    }
    expect(segmentAxes(r).every((a) => a !== null)).toBe(true);
  });

  it('leaves a bottom side downward and arrives at a top side from above', () => {
    const lower: Box = { x: 40, y: 300, w: 200, h: 80 };
    const s = sidePoint(A, 'bottom');
    const t = sidePoint(lower, 'top');
    const r = orthogonalRoute(s, 'bottom', t, 'top', [A, lower]);
    expect(r[1].y).toBeGreaterThan(s.y);
    expect(r[1].x).toBe(s.x);
    expect(r[r.length - 2].x).toBe(t.x);
    expect(r[r.length - 2].y).toBeLessThan(t.y);
  });
});

describe('connector geometry', () => {
  const base = { source: sidePoint(A, 'right'), sourceSide: 'right' as const, target: sidePoint(B, 'left'), targetSide: 'left' as const, avoid: [A, B] };

  it('curved: leaves and arrives square to the sides', () => {
    const g = connectorGeometry({ ...base, routing: 'curved' });
    const [p0, c1] = firstTwo(g.d);
    expect(p0).toEqual(base.source);
    expect(c1.y).toBeCloseTo(base.source.y);
    expect(c1.x).toBeGreaterThan(base.source.x);
    const [c2, end] = lastTwo(g.d);
    expect(end).toEqual(base.target);
    expect(c2.y).toBeCloseTo(base.target.y);
    expect(c2.x).toBeLessThan(base.target.x);
    expect(g.midHandles).toHaveLength(1);
  });

  it('curved: a top-to-bottom connector arrives vertically (arrowhead square to the side)', () => {
    const lower: Box = { x: 0, y: 300, w: 200, h: 80 };
    const g = connectorGeometry({
      source: sidePoint(A, 'bottom'),
      sourceSide: 'bottom',
      target: sidePoint(lower, 'top'),
      targetSide: 'top',
      routing: 'curved',
      avoid: [A, lower],
    });
    const [c2, end] = lastTwo(g.d);
    expect(c2.x).toBeCloseTo(end.x);
    expect(c2.y).toBeLessThan(end.y);
  });

  it('curved: does not cut through its own boxes when going backwards', () => {
    const g = connectorGeometry({ source: sidePoint(B, 'right'), sourceSide: 'right', target: sidePoint(A, 'left'), targetSide: 'left', routing: 'curved', avoid: [A, B] });
    const inner = g.samples.slice(3, -3);
    for (const box of [A, B]) {
      expect(inner.some((p) => p.x > box.x + 2 && p.x < box.x + box.w - 2 && p.y > box.y + 2 && p.y < box.y + box.h - 2)).toBe(false);
    }
  });

  it('passes through every bend point, with a midpoint handle per stretch', () => {
    const bends = [
      { x: 300, y: 200 },
      { x: 380, y: -60 },
    ];
    for (const routing of ['curved', 'straight', 'right-angled'] as const) {
      const g = connectorGeometry({ ...base, routing, bends });
      // A right-angled route turns at its bends with a rounded corner, so it passes within a few pixels.
      for (const b of bends) expect(isNearPath(g.samples, b, routing === 'right-angled' ? 4 : 1)).toBe(true);
      expect(g.midHandles.map((h) => h.insertAt)).toEqual([0, 1, 2]);
    }
  });

  it('right-angled with bends: every segment is horizontal or vertical', () => {
    const g = connectorGeometry({ ...base, routing: 'right-angled', bends: [{ x: 300, y: 200 }] });
    const pts = commands(g.d).flatMap((c) => c.pts);
    expect(pts[0]).toEqual(base.source);
    expect(pts[pts.length - 1]).toEqual(base.target);
    // Straight runs between the rounded corners: every L segment is horizontal or vertical.
    const cs = commands(g.d);
    for (let i = 1; i < cs.length; i += 1) {
      if (cs[i].cmd !== 'L') continue;
      const prev = cs[i - 1].pts[cs[i - 1].pts.length - 1];
      const p = cs[i].pts[0];
      expect(Math.abs(prev.x - p.x) < 0.2 || Math.abs(prev.y - p.y) < 0.2).toBe(true);
    }
    // It arrives horizontally into the left side and never doubles back on itself.
    const [prev, end] = pts.slice(-2);
    expect(prev.y).toBeCloseTo(end.y);
    expect(prev.x).toBeLessThan(end.x);
    const ys = g.samples.map((p) => p.y);
    expect(Math.max(...ys)).toBeLessThanOrEqual(200.01);
  });

  it('straight: a direct line, through bends', () => {
    const g = connectorGeometry({ ...base, routing: 'straight' });
    expect(g.d).toBe('M 200 40 L 400 40');
    expect(g.samples).toEqual([base.source, base.target]);
  });

  it('follows the pointer when the end is not attached', () => {
    const p = { x: 260, y: 220 };
    for (const routing of ['curved', 'straight', 'right-angled'] as const) {
      const g = connectorGeometry({ source: base.source, sourceSide: 'right', target: p, targetSide: null, routing, avoid: [A] });
      expect(g.samples[g.samples.length - 1].x).toBeCloseTo(p.x);
      expect(g.samples[g.samples.length - 1].y).toBeCloseTo(p.y);
    }
  });
});

describe('bend alignment', () => {
  it('holds a bend in line with a neighbour within the threshold', () => {
    expect(alignBend({ x: 103, y: 57 }, { x: 100, y: 0 }, { x: 300, y: 60 }, 6)).toEqual({ x: 100, y: 60 });
    expect(alignBend({ x: 120, y: 30 }, { x: 100, y: 0 }, { x: 300, y: 60 }, 6)).toEqual({ x: 120, y: 30 });
  });
});

/** Distance from a point to a polygon's outline. */
function distToOutline(poly: Pt[], p: Pt): number {
  let best = Infinity;
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const l2 = abx * abx + aby * aby;
    const k = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.y - a.y) * aby) / l2));
    best = Math.min(best, Math.hypot(p.x - (a.x + abx * k), p.y - (a.y + aby * k)));
  }
  return best;
}
const strictlyInside = (b: Box, p: Pt, by = 1) => p.x > b.x + by && p.x < b.x + b.w - by && p.y > b.y + by && p.y < b.y + b.h - by;

describe('line ends on the box edge, arrowhead outside (polish 1)', () => {
  const low: Box = { x: 420, y: 260, w: 200, h: 80 };

  it('straight: clipped to both outlines, never ending inside the target', () => {
    // Attached to sides that do not face each other: the old line ran into the box to reach the side.
    const g = connectorGeometry({
      source: sidePoint(A, 'bottom'),
      sourceSide: 'bottom',
      target: sidePoint(low, 'left'),
      targetSide: 'left',
      routing: 'straight',
      sourceBox: A,
      targetBox: low,
    });
    expect(distToOutline(outlinePolygon(A), g.start)).toBeLessThan(0.01);
    expect(distToOutline(outlinePolygon(low), g.end)).toBeLessThan(0.01);
    // Every point of the line is outside both boxes (on their edge at most).
    for (let i = 0; i <= 20; i += 1) {
      const p = { x: g.start.x + ((g.end.x - g.start.x) * i) / 20, y: g.start.y + ((g.end.y - g.start.y) * i) / 20 };
      expect(strictlyInside(A, p) || strictlyInside(low, p)).toBe(false);
    }
  });

  it('straight: clipped to a pointed Decision and to a pill', () => {
    for (const shape of ['decision', 'pill'] as const) {
      const target: ShapedBox = { x: 420, y: 140, w: 220, h: 80, shape };
      const g = connectorGeometry({
        source: sidePoint(A, 'right'),
        sourceSide: 'right',
        target: sidePoint(target, 'top'),
        targetSide: 'top',
        routing: 'straight',
        sourceBox: A,
        targetBox: target,
      });
      const poly = outlinePolygon(target);
      expect(distToOutline(poly, g.end)).toBeLessThan(0.01);
      // Short of the rectangle around it: the corner is cut away by the point or the round end.
      expect(g.end.x).toBeGreaterThan(target.x);
      expect(g.end.y).toBeGreaterThan(target.y);
    }
  });

  it('exitPoint finds the outline from the middle in any direction', () => {
    const c = { x: 100, y: 40 };
    expect(exitPoint(A, c, { x: 1000, y: 40 })).toEqual({ x: 200, y: 40 });
    expect(exitPoint(A, c, { x: 100, y: -500 })).toEqual({ x: 100, y: 0 });
    const tip = exitPoint({ ...A, shape: 'decision' }, c, { x: 1000, y: 40 });
    expect(tip.x).toBeCloseTo(200);
  });

  it('curved and right-angled end exactly on the side point and arrive from outside the box', () => {
    for (const routing of ['curved', 'right-angled'] as const) {
      for (const side of ['left', 'top', 'bottom'] as const) {
        const t = sidePoint(low, side);
        const g = connectorGeometry({ source: sidePoint(A, 'right'), sourceSide: 'right', target: t, targetSide: side, routing, avoid: [A, low], sourceBox: A, targetBox: low });
        expect(g.end).toEqual(t);
        // The last 12 units of the line (where the arrowhead sits) are outside the target box.
        const tail = g.samples.filter((p) => Math.hypot(p.x - t.x, p.y - t.y) < 12);
        for (const p of tail) expect(strictlyInside(low, p, 0.5)).toBe(false);
      }
    }
  });
});

describe('bend handle never on the label (polish 2)', () => {
  const span = [
    { x: 0, y: 0 },
    { x: 300, y: 0 },
  ];
  it('stays at the middle when the label is elsewhere', () => {
    expect(midHandleClearOf(span, labelRect({ x: 40, y: 0 }, { w: 30, h: 10 }), 7)).toEqual({ x: 150, y: 0 });
  });
  it('moves along the line, just clear of a label at the middle', () => {
    const label = labelRect({ x: 150, y: 0 }, { w: 50, h: 10 });
    const at = midHandleClearOf(span, label, 7);
    expect(at.y).toBe(0);
    expect(Math.abs(at.x - 150)).toBeGreaterThanOrEqual(50 + 7);
    expect(Math.abs(at.x - 150)).toBeLessThan(50 + 7 + 6);
  });
  it('on a line shorter than its label, goes as far from the label as the line allows', () => {
    const short = [
      { x: 0, y: 0 },
      { x: 80, y: 0 },
    ];
    const at = midHandleClearOf(short, labelRect({ x: 40, y: 0 }, { w: 50, h: 10 }), 7);
    expect(Math.abs(at.x - 40)).toBeGreaterThan(20);
  });
});

describe('labels stay on the visible part of the line (polish 3)', () => {
  const s = sidePoint(A, 'right');
  const t = sidePoint(B, 'left');
  const line = [s, t];
  const half = { w: 40, h: 10 };
  it('keeps a label where it is when it is clear of the boxes', () => {
    expect(clampLabelAt(line, 0.5, half, [A, B], [4, 14])).toBe(0.5);
  });
  it('cannot be dragged under its target (room left for the arrowhead) or its source', () => {
    const end = clampLabelAt(line, 0.99, half, [A, B], [4, 14]);
    const r1 = labelRect({ x: s.x + (t.x - s.x) * end, y: s.y }, half);
    expect(r1.x + r1.w).toBeLessThanOrEqual(B.x - 14 + 0.5);
    expect(r1.x + r1.w).toBeGreaterThan(B.x - 14 - 2);
    const start = clampLabelAt(line, 0.01, half, [A, B], [4, 14]);
    const r2 = labelRect({ x: s.x + (t.x - s.x) * start, y: s.y }, half);
    expect(r2.x).toBeGreaterThanOrEqual(A.x + A.w + 4 - 0.5);
  });
});

describe('snapping while drawing (polish 8)', () => {
  const items = [
    { id: 'a', box: A },
    { id: 'b', box: B },
  ];
  const all = () => true;
  it('snaps to the nearest side of a box that can take it, within the radius', () => {
    const hit = snapTarget(items, { x: 380, y: 40 }, { x: 100, y: 40 }, { pad: 4, radius: 24, accept: all });
    expect(hit).toMatchObject({ item: { id: 'b' }, side: 'left', inside: false });
    expect(snapTarget(items, { x: 500, y: 100 }, null, { pad: 4, radius: 24, accept: all })).toMatchObject({ item: { id: 'b' }, side: 'bottom' });
  });
  it('does not snap beyond the radius, nor to a box that cannot take it', () => {
    expect(snapTarget(items, { x: 370, y: 40 }, null, { pad: 4, radius: 24, accept: all })).toBeNull();
    expect(snapTarget(items, { x: 380, y: 40 }, null, { pad: 4, radius: 24, accept: (id) => id !== 'b' })).toBeNull();
  });
  it('over a box that cannot take it, still reports it (so the refusal shows)', () => {
    expect(snapTarget(items, { x: 450, y: 40 }, null, { pad: 4, radius: 24, accept: () => false })).toMatchObject({ item: { id: 'b' }, inside: true });
  });
});

describe('lines avoid other boxes (polish 7)', () => {
  const far: Box = { x: 800, y: 0, w: 200, h: 80 };
  const middle: Box = { x: 400, y: 0, w: 200, h: 80 };
  const ends = { source: sidePoint(A, 'right'), sourceSide: 'right' as const, target: sidePoint(far, 'left'), targetSide: 'left' as const, avoid: [A, far] };
  /** Does the polyline through these samples run inside the box? (Each stretch checked at 1-unit steps.) */
  const crosses = (samples: Pt[], b: Box) =>
    samples.some((p, i) => {
      if (i === 0) return false;
      const q = samples[i - 1];
      const n = Math.max(1, Math.ceil(Math.hypot(p.x - q.x, p.y - q.y)));
      for (let k = 0; k <= n; k += 1) if (strictlyInside(b, { x: q.x + ((p.x - q.x) * k) / n, y: q.y + ((p.y - q.y) * k) / n }, 2)) return true;
      return false;
    });

  it('right-angled goes round a box in the direct path', () => {
    const plain = connectorGeometry({ ...ends, routing: 'right-angled' });
    expect(crosses(plain.samples, middle)).toBe(true);
    const g = connectorGeometry({ ...ends, routing: 'right-angled', obstacles: [middle] });
    expect(crosses(g.samples, middle)).toBe(false);
    expect(g.end).toEqual(ends.target);
  });

  it('curved bows away from a box on the line, ends still square to their sides', () => {
    const g = connectorGeometry({ ...ends, routing: 'curved', obstacles: [middle] });
    expect(crosses(g.samples, middle)).toBe(false);
    const [p0, c1] = firstTwo(g.d);
    expect(c1.y).toBeCloseTo(p0.y);
    const [c2, end] = lastTwo(g.d);
    expect(c2.y).toBeCloseTo(end.y);
  });

  it('moves smoothly while the box in the way is dragged: no flicker, one switch of side at most', () => {
    // The box slides down across the line, 2 units a step. The curve may switch from bowing
    // below to bowing above once (when the box's middle passes the line); every other step
    // moves it a little.
    let prev: Pt | null = null;
    const jumps: number[] = [];
    for (let dy = -120; dy <= 120; dy += 2) {
      const g = connectorGeometry({ ...ends, routing: 'curved', obstacles: [{ ...middle, y: middle.y + dy }] });
      expect(crosses(g.samples, { ...middle, y: middle.y + dy })).toBe(false);
      const mid = pointAtFraction(g.samples, 0.5);
      if (prev && Math.hypot(mid.x - prev.x, mid.y - prev.y) > 20) jumps.push(dy);
      prev = mid;
    }
    expect(jumps.length).toBeLessThanOrEqual(1);
  });

  it('a box away from the line changes nothing', () => {
    const plain = connectorGeometry({ ...ends, routing: 'curved' });
    const g = connectorGeometry({ ...ends, routing: 'curved', obstacles: [{ x: 400, y: 400, w: 200, h: 80 }] });
    expect(g.d).toBe(plain.d);
  });
});
