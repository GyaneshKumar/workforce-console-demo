import type { S2PBoxSide, S2PConnectorRouting } from '../../../data/s2pStageWorkflows';

/**
 * Connector geometry for the flow editor (iris-ui-ux.md FE-03). Pure functions, no React: where a
 * connector attaches to a box, the path it takes for each of the three routings (with any bend
 * points placed by hand), and where along that path its label, its midpoint handles and its
 * arrowhead sit. Every path leaves and arrives square to the side it is attached to; the
 * right-angled routing, and the curved one when a plain curve would cut through its own boxes,
 * go round the source and target boxes.
 */

export interface Pt {
  x: number;
  y: number;
}

/** A box in canvas units: top-left corner, width, height. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Side = S2PBoxSide;

/** The outline a box is drawn with: rounded rectangle, a Decision's pointed ends, a pill. */
export type Shape = 'rect' | 'decision' | 'pill';

export interface ShapedBox extends Box {
  shape?: Shape;
}

export const SIDE_LIST: readonly Side[] = ['top', 'right', 'bottom', 'left'];

/** The outward direction of each side. */
export const SIDE_NORMAL: Readonly<Record<Side, Pt>> = {
  top: { x: 0, y: -1 },
  right: { x: 1, y: 0 },
  bottom: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
};

export const OPPOSITE_SIDE: Readonly<Record<Side, Side>> = { top: 'bottom', right: 'left', bottom: 'top', left: 'right' };

/** How far a right-angled connector runs straight out of a side before it may turn. */
export const STUB = 20;
/** Corner radius of a right-angled connector. */
export const CORNER_RADIUS = 10;
/**
 * Corner radius used when a curved connector has to go round its boxes: as large as each corner's
 * two sides allow, so the way round is one smooth curve.
 */
const CURVED_DETOUR_RADIUS = 400;

const add = (a: Pt, b: Pt): Pt => ({ x: a.x + b.x, y: a.y + b.y });
const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y });
const mul = (a: Pt, k: number): Pt => ({ x: a.x * k, y: a.y * k });
export const dist = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y);
const same = (a: Pt, b: Pt, eps = 0.01): boolean => Math.abs(a.x - b.x) < eps && Math.abs(a.y - b.y) < eps;
const unit = (a: Pt): Pt => {
  const l = Math.hypot(a.x, a.y);
  return l < 1e-9 ? { x: 0, y: 0 } : { x: a.x / l, y: a.y / l };
};
const r1 = (n: number): number => Math.round(n * 10) / 10;
const fmt = (p: Pt): string => `${r1(p.x)} ${r1(p.y)}`;

/** The middle of one side of a box: where a connector attaches. */
export function sidePoint(box: Box, side: Side): Pt {
  switch (side) {
    case 'top':
      return { x: box.x + box.w / 2, y: box.y };
    case 'right':
      return { x: box.x + box.w, y: box.y + box.h / 2 };
    case 'bottom':
      return { x: box.x + box.w / 2, y: box.y + box.h };
    default:
      return { x: box.x, y: box.y + box.h / 2 };
  }
}

function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const ab = sub(b, a);
  const len2 = ab.x * ab.x + ab.y * ab.y;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * ab.x + (p.y - a.y) * ab.y) / len2));
  return dist(p, add(a, mul(ab, t)));
}

/** The side of the box nearest to a point, inside or outside the box ("finish anywhere on a box"). */
export function nearestSide(box: Box, p: Pt): Side {
  const tl = { x: box.x, y: box.y };
  const tr = { x: box.x + box.w, y: box.y };
  const br = { x: box.x + box.w, y: box.y + box.h };
  const bl = { x: box.x, y: box.y + box.h };
  const d: [Side, number][] = [
    ['top', distToSegment(p, tl, tr)],
    ['right', distToSegment(p, tr, br)],
    ['bottom', distToSegment(p, bl, br)],
    ['left', distToSegment(p, tl, bl)],
  ];
  let best = d[0];
  for (const item of d) if (item[1] < best[1] - 1e-9) best = item;
  return best[0];
}

/**
 * The side a connector attaches to when released on a box: the side nearest the pointer; when the
 * pointer is well inside the box (no side is clearly nearest), the side facing where the
 * connector comes from, so it does not wrap round the box.
 */
export function attachSide(box: Box, p: Pt, from: Pt | null): Side {
  const edge = Math.min(p.x - box.x, box.x + box.w - p.x, p.y - box.y, box.y + box.h - p.y);
  const inner = Math.min(box.w, box.h) * 0.3;
  if (!from || edge < inner) return nearestSide(box, p);
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  // Compare in units of the box's half-size, so a wide box is entered from the side the source is beyond.
  const dx = (from.x - cx) / (box.w / 2);
  const dy = (from.y - cy) / (box.h / 2);
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 'right' : 'left';
  return dy >= 0 ? 'bottom' : 'top';
}

/**
 * The side of a new box that faces back toward where the connector came from ("Add next": a box
 * created to the right of its source is entered from its left side).
 */
export function arrivalSideToward(from: Pt, to: Pt): Side {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 'left' : 'right';
  return dy >= 0 ? 'top' : 'bottom';
}

/** Top-left corner for a box of this size whose `side` midpoint sits on `at`. */
export function boxOriginForSide(at: Pt, side: Side, w: number, h: number): Pt {
  switch (side) {
    case 'top':
      return { x: at.x - w / 2, y: at.y };
    case 'right':
      return { x: at.x - w, y: at.y - h / 2 };
    case 'bottom':
      return { x: at.x - w / 2, y: at.y - h };
    default:
      return { x: at.x, y: at.y - h / 2 };
  }
}

export function inflate(box: Box, by: number): Box {
  return { x: box.x - by, y: box.y - by, w: box.w + by * 2, h: box.h + by * 2 };
}

export function containsPoint(box: Box, p: Pt, pad = 0): boolean {
  return p.x >= box.x - pad && p.x <= box.x + box.w + pad && p.y >= box.y - pad && p.y <= box.y + box.h + pad;
}

/** The top-most box under a point (the last one in drawing order), or null. */
export function boxAt<T extends { id: string; box: Box }>(items: readonly T[], p: Pt, pad = 0): T | null {
  for (let i = items.length - 1; i >= 0; i -= 1) if (containsPoint(items[i].box, p, pad)) return items[i];
  return null;
}

// ---------------------------------------------------------------------------------------------
// Polylines
// ---------------------------------------------------------------------------------------------

export function polylineLength(pts: readonly Pt[]): number {
  let l = 0;
  for (let i = 1; i < pts.length; i += 1) l += dist(pts[i - 1], pts[i]);
  return l;
}

/** The point at a fraction (0 to 1) of the polyline's length. */
export function pointAtFraction(pts: readonly Pt[], t: number): Pt {
  if (pts.length === 0) return { x: 0, y: 0 };
  if (pts.length === 1) return pts[0];
  const total = polylineLength(pts);
  let want = Math.max(0, Math.min(1, t)) * total;
  for (let i = 1; i < pts.length; i += 1) {
    const seg = dist(pts[i - 1], pts[i]);
    if (want <= seg || i === pts.length - 1) {
      const k = seg === 0 ? 0 : Math.min(1, want / seg);
      return add(pts[i - 1], mul(sub(pts[i], pts[i - 1]), k));
    }
    want -= seg;
  }
  return pts[pts.length - 1];
}

/** The fraction (0 to 1) along the polyline of the point on it nearest to `p`. */
export function fractionNearest(pts: readonly Pt[], p: Pt): number {
  if (pts.length < 2) return 0;
  const total = polylineLength(pts);
  if (total === 0) return 0;
  let best = Infinity;
  let bestAt = 0;
  let walked = 0;
  for (let i = 1; i < pts.length; i += 1) {
    const a = pts[i - 1];
    const b = pts[i];
    const ab = sub(b, a);
    const len2 = ab.x * ab.x + ab.y * ab.y;
    const seg = Math.sqrt(len2);
    const k = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * ab.x + (p.y - a.y) * ab.y) / len2));
    const d = dist(p, add(a, mul(ab, k)));
    if (d < best) {
      best = d;
      bestAt = walked + seg * k;
    }
    walked += seg;
  }
  return bestAt / total;
}

/** Drops repeated points and points in the middle of a straight run. */
export function simplifyOrthogonal(pts: readonly Pt[]): Pt[] {
  const out: Pt[] = [];
  for (const p of pts) {
    if (out.length && same(out[out.length - 1], p)) continue;
    out.push(p);
  }
  let i = 1;
  while (i < out.length - 1) {
    const a = out[i - 1];
    const b = out[i];
    const c = out[i + 1];
    const collinear = (Math.abs(a.x - b.x) < 0.01 && Math.abs(b.x - c.x) < 0.01) || (Math.abs(a.y - b.y) < 0.01 && Math.abs(b.y - c.y) < 0.01);
    if (collinear) {
      // A turn back on itself (a, b, c on one line but b outside a..c) is kept as a point.
      const between = (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y) >= 0;
      if (between) {
        out.splice(i, 1);
        continue;
      }
    }
    i += 1;
  }
  return out;
}

/** An SVG path through orthogonal points with rounded corners. */
export function roundedPolylinePath(pts: readonly Pt[], radius: number): string {
  if (pts.length === 0) return '';
  let d = `M ${fmt(pts[0])}`;
  for (let i = 1; i < pts.length - 1; i += 1) {
    const prev = pts[i - 1];
    const p = pts[i];
    const next = pts[i + 1];
    const r = Math.min(radius, dist(prev, p) / 2, dist(p, next) / 2);
    if (r < 0.5) {
      d += ` L ${fmt(p)}`;
      continue;
    }
    const a = add(p, mul(unit(sub(prev, p)), r));
    const b = add(p, mul(unit(sub(next, p)), r));
    d += ` L ${fmt(a)} Q ${fmt(p)} ${fmt(b)}`;
  }
  if (pts.length > 1) d += ` L ${fmt(pts[pts.length - 1])}`;
  return d;
}

/** Points along a rounded polyline, so labels and handles sit on the curve, not on the corners. */
function roundedPolylineSamples(pts: readonly Pt[], radius: number): Pt[] {
  if (pts.length < 3) return [...pts];
  const out: Pt[] = [pts[0]];
  for (let i = 1; i < pts.length - 1; i += 1) {
    const prev = pts[i - 1];
    const p = pts[i];
    const next = pts[i + 1];
    const r = Math.min(radius, dist(prev, p) / 2, dist(p, next) / 2);
    if (r < 0.5) {
      out.push(p);
      continue;
    }
    const a = add(p, mul(unit(sub(prev, p)), r));
    const b = add(p, mul(unit(sub(next, p)), r));
    for (let k = 0; k <= 6; k += 1) out.push(quad(a, p, b, k / 6));
  }
  out.push(pts[pts.length - 1]);
  return out;
}

function quad(a: Pt, c: Pt, b: Pt, t: number): Pt {
  const u = 1 - t;
  return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y };
}

function cubic(a: Pt, c1: Pt, c2: Pt, b: Pt, t: number): Pt {
  const u = 1 - t;
  return {
    x: u * u * u * a.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * b.x,
    y: u * u * u * a.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * b.y,
  };
}

// ---------------------------------------------------------------------------------------------
// Right-angled routing
// ---------------------------------------------------------------------------------------------

/** True when an axis-aligned segment passes through the inside of a box. */
export function segmentCrossesBox(a: Pt, b: Pt, box: Box): boolean {
  const eps = 0.5;
  const minX = Math.min(a.x, b.x);
  const maxX = Math.max(a.x, b.x);
  const minY = Math.min(a.y, b.y);
  const maxY = Math.max(a.y, b.y);
  return minX < box.x + box.w - eps && maxX > box.x + eps && minY < box.y + box.h - eps && maxY > box.y + eps;
}

function axisOf(a: Pt, b: Pt): 'h' | 'v' | null {
  if (Math.abs(a.y - b.y) < 0.01 && Math.abs(a.x - b.x) >= 0.01) return 'h';
  if (Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) >= 0.01) return 'v';
  return null;
}

/** The segment a to b without its first `by` units (null when nothing is left). */
function trimStart(a: Pt | null, b: Pt | null, by: number): Pt | null {
  if (!a || !b) return null;
  const l = dist(a, b);
  if (l <= by) return null;
  return add(a, mul(sub(b, a), by / l));
}

/** Cost of an orthogonal route: length, corners, boxes passed through and turns back on itself. */
function routeCost(pts: readonly Pt[], boxes: readonly Box[]): number {
  let cost = polylineLength(pts);
  for (let i = 1; i < pts.length - 1; i += 1) cost += 18;
  // The first and last STUB of the line run out of and into the boxes: they may touch them. The
  // rest of those segments (a stub merged with a long straight run) may not.
  const n = pts.length;
  for (let i = 1; i < n; i += 1) {
    let a: Pt | null = pts[i - 1];
    let b: Pt | null = pts[i];
    if (i === 1) a = trimStart(a, b, STUB);
    if (i === n - 1) b = trimStart(b, a, STUB);
    if (!a || !b) continue;
    for (const box of boxes) if (segmentCrossesBox(a, b, box)) cost += 4000;
  }
  for (let i = 1; i < pts.length - 1; i += 1) {
    const d1 = sub(pts[i], pts[i - 1]);
    const d2 = sub(pts[i + 1], pts[i]);
    if (d1.x * d2.x + d1.y * d2.y < -0.01) cost += 2500;
  }
  return cost;
}

/**
 * A right-angled route from `s` (leaving `sSide`) to `t` (arriving at `tSide`) that goes round the
 * given boxes where it can. Returns the corner points, starting with `s` and ending with `t`.
 */
export function orthogonalRoute(s: Pt, sSide: Side, t: Pt, tSide: Side | null, boxes: readonly Box[]): Pt[] {
  const a = add(s, mul(SIDE_NORMAL[sSide], STUB));
  const b = tSide ? add(t, mul(SIDE_NORMAL[tSide], STUB)) : t;
  const grown = boxes.map((bx) => inflate(bx, STUB - 4));
  const xs = new Set<number>([a.x, b.x, (a.x + b.x) / 2]);
  const ys = new Set<number>([a.y, b.y, (a.y + b.y) / 2]);
  for (const g of boxes.map((bx) => inflate(bx, STUB))) {
    xs.add(g.x);
    xs.add(g.x + g.w);
    ys.add(g.y);
    ys.add(g.y + g.h);
  }
  const mids: Pt[][] = [[{ x: a.x, y: b.y }], [{ x: b.x, y: a.y }]];
  for (const x of xs) mids.push([{ x, y: a.y }, { x, y: b.y }]);
  for (const y of ys) mids.push([{ x: a.x, y }, { x: b.x, y }]);
  for (const x of xs) {
    for (const y of ys) {
      mids.push([{ x: a.x, y }, { x, y }, { x, y: b.y }]);
      mids.push([{ x, y: a.y }, { x, y }, { x: b.x, y }]);
    }
  }
  let best: Pt[] | null = null;
  let bestCost = Infinity;
  for (const m of mids) {
    const full = simplifyOrthogonal([s, a, ...m, b, ...(tSide ? [t] : [])]);
    const cost = routeCost(full, grown);
    if (cost < bestCost - 1e-6) {
      bestCost = cost;
      best = full;
    }
  }
  return best ?? [s, t];
}

function reversals(pts: readonly Pt[]): number {
  let n = 0;
  for (let i = 1; i < pts.length - 1; i += 1) {
    const d1 = sub(pts[i], pts[i - 1]);
    const d2 = sub(pts[i + 1], pts[i]);
    if (d1.x * d2.x + d1.y * d2.y < -0.01) n += 1;
  }
  return n;
}

/**
 * A right-angled route through bend points: each stretch between two waypoints is an L, turned
 * so the whole route never doubles back on itself and has as few corners as it can. Returns one
 * list of points per stretch (the first starts at the source, the last ends at the target).
 */
function orthogonalThrough(s: Pt, sSide: Side, t: Pt, tSide: Side | null, bends: readonly Pt[]): Pt[][] {
  const a = add(s, mul(SIDE_NORMAL[sSide], STUB));
  const b = tSide ? add(t, mul(SIDE_NORMAL[tSide], STUB)) : t;
  const way = [a, ...bends, b];
  const legs = way.length - 1;
  const options = (i: number): Pt[][] => {
    const p = way[i];
    const q = way[i + 1];
    return [
      [p, { x: q.x, y: p.y }, q],
      [p, { x: p.x, y: q.y }, q],
    ];
  };
  const build = (choice: number[]): Pt[][] => choice.map((c, i) => options(i)[c]);
  const cost = (spans: Pt[][]): number => {
    const full = simplifyOrthogonal([s, ...spans.flat(), ...(tSide ? [t] : [])]);
    return reversals(full) * 1000 + full.length;
  };
  let best: number[] = new Array(legs).fill(0);
  if (legs <= 10) {
    let bestCost = Infinity;
    for (let mask = 0; mask < 1 << legs; mask += 1) {
      const choice = Array.from({ length: legs }, (_, i) => (mask >> i) & 1);
      const c = cost(build(choice));
      if (c < bestCost) {
        bestCost = c;
        best = choice;
      }
    }
  } else {
    // Many bends: choose each stretch in turn.
    for (let i = 0; i < legs; i += 1) {
      const zero = [...best];
      zero[i] = 0;
      const one = [...best];
      one[i] = 1;
      best = cost(build(one).slice(0, i + 1)) < cost(build(zero).slice(0, i + 1)) ? one : zero;
    }
  }
  const spans = build(best);
  spans[0] = [s, ...spans[0]];
  if (tSide) spans[spans.length - 1] = [...spans[spans.length - 1], t];
  return spans;
}

// ---------------------------------------------------------------------------------------------
// The connector path
// ---------------------------------------------------------------------------------------------

export interface ConnectorPathInput {
  source: Pt;
  sourceSide: Side;
  target: Pt;
  /** Null while the end follows the pointer: it arrives from whatever direction it comes. */
  targetSide: Side | null;
  routing: S2PConnectorRouting;
  bends?: readonly Pt[];
  /** The boxes the connector should not run under (its own source and target). */
  avoid?: readonly Box[];
  /**
   * Other boxes near the line. A right-angled connector goes round those in its direct path; a
   * curved one bows away from one that sits on the line between its ends.
   */
  obstacles?: readonly Box[];
  /**
   * The source and target boxes with their outlines. A straight connector runs between their
   * middles and is cut where it crosses each outline, so it ends exactly on the box edge.
   */
  sourceBox?: ShapedBox;
  targetBox?: ShapedBox;
}

export interface ConnectorGeometry {
  /** SVG path data. */
  d: string;
  /** Points along the drawn path, for labels and hit testing. */
  samples: Pt[];
  /**
   * One handle per stretch between two consecutive waypoints (source, bends, target): dragging
   * it adds a bend at `insertAt` in the bends list.
   */
  midHandles: { at: Pt; insertAt: number }[];
  /** The sampled points of each stretch, in the same order as `midHandles`. */
  spans: Pt[][];
  /** Where the drawn line starts and ends (on the box outlines when attached). */
  start: Pt;
  end: Pt;
}

function curvedOffset(a: Pt, b: Pt): number {
  return Math.max(28, Math.min(150, dist(a, b) * 0.45));
}

function curvedControls(input: ConnectorPathInput): { c1: Pt; c2: Pt } {
  const { source: s, target: t, sourceSide, targetSide } = input;
  const ns = SIDE_NORMAL[sourceSide];
  let off = curvedOffset(s, t);
  // Going backwards (target behind the side it leaves from): swing out further.
  const along = (t.x - s.x) * ns.x + (t.y - s.y) * ns.y;
  if (along < 0) off = Math.max(off, 60 + Math.min(120, -along * 0.3));
  const c1 = add(s, mul(ns, off));
  const c2 = targetSide ? add(t, mul(SIDE_NORMAL[targetSide], off)) : add(t, mul(unit(sub(c1, t)), Math.min(off, dist(c1, t) / 2)));
  return { c1, c2 };
}

function curvedNoBends(input: ConnectorPathInput): { d: string; samples: Pt[] } {
  const { source: s, target: t } = input;
  const { c1, c2 } = curvedControls(input);
  const samples: Pt[] = [];
  for (let k = 0; k <= 32; k += 1) samples.push(cubic(s, c1, c2, t, k / 32));
  return { d: `M ${fmt(s)} C ${fmt(c1)} ${fmt(c2)} ${fmt(t)}`, samples };
}

/** True when the inner part of a sampled path runs through one of the boxes. */
function samplesCrossBoxes(samples: readonly Pt[], boxes: readonly Box[], skip = 3): boolean {
  const inner = samples.slice(skip, samples.length - skip);
  return boxes.some((b) => inner.some((p) => containsPoint(inflate(b, -2), p)));
}

function curvedThrough(points: readonly Pt[], sourceSide: Side, targetSide: Side | null): { d: string; spans: Pt[][] } {
  const n = points.length;
  const dirs: Pt[] = points.map((p, i) => {
    if (i === 0) return SIDE_NORMAL[sourceSide];
    if (i === n - 1) return targetSide ? mul(SIDE_NORMAL[targetSide], -1) : unit(sub(p, points[i - 1]));
    return unit(sub(points[i + 1], points[i - 1]));
  });
  let d = `M ${fmt(points[0])}`;
  const spans: Pt[][] = [];
  for (let i = 0; i < n - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    const l = dist(a, b);
    const ka = i === 0 ? Math.max(24, Math.min(120, l * 0.45)) : l * 0.36;
    const kb = i === n - 2 ? Math.max(24, Math.min(120, l * 0.45)) : l * 0.36;
    const c1 = add(a, mul(dirs[i], ka));
    const c2 = sub(b, mul(dirs[i + 1], kb));
    d += ` C ${fmt(c1)} ${fmt(c2)} ${fmt(b)}`;
    const span: Pt[] = [];
    for (let k = 0; k <= 20; k += 1) span.push(cubic(a, c1, c2, b, k / 20));
    spans.push(span);
  }
  return { d, spans };
}

function midHandlesOf(spans: readonly Pt[][]): { at: Pt; insertAt: number }[] {
  return spans.map((span, i) => ({ at: pointAtFraction(span, 0.5), insertAt: i }));
}

function joinSpans(spans: readonly Pt[][]): Pt[] {
  const out: Pt[] = [];
  for (const span of spans) for (const p of span) if (!out.length || !same(out[out.length - 1], p)) out.push(p);
  return out;
}

/** The drawn path of a connector, its sample points and its midpoint handles. */
export function connectorGeometry(input: ConnectorPathInput): ConnectorGeometry {
  const g = connectorGeometryCore(input);
  const start = g.samples[0] ?? input.source;
  const end = g.samples[g.samples.length - 1] ?? input.target;
  return { ...g, start, end };
}

function connectorGeometryCore(input: ConnectorPathInput): Omit<ConnectorGeometry, 'start' | 'end'> {
  const bends = input.bends ?? [];
  const avoid = input.avoid ?? [];
  const obstacles = input.obstacles ?? [];
  const { sourceSide, targetSide, routing } = input;
  const { source: s, target: t } = input;

  if (routing === 'straight') {
    const pts = straightPoints(input);
    const spans = pts.slice(1).map((p, i) => [pts[i], p]);
    return { d: `M ${pts.map(fmt).join(' L ')}`, samples: pts, midHandles: midHandlesOf(spans), spans };
  }

  if (routing === 'right-angled') {
    if (!bends.length) {
      const route = orthogonalRoute(s, sourceSide, t, targetSide, [...avoid, ...obstacles]);
      const samples = roundedPolylineSamples(route, CORNER_RADIUS);
      return { d: roundedPolylinePath(route, CORNER_RADIUS), samples, midHandles: [{ at: pointAtFraction(samples, 0.5), insertAt: 0 }], spans: [samples] };
    }
    const spans = orthogonalThrough(s, sourceSide, t, targetSide, bends).map((sp) => simplifyOrthogonal(sp));
    const route = simplifyOrthogonal(joinSpans(spans));
    return {
      d: roundedPolylinePath(route, CORNER_RADIUS),
      samples: roundedPolylineSamples(route, CORNER_RADIUS),
      midHandles: midHandlesOf(spans),
      spans,
    };
  }

  // Curved.
  if (!bends.length) {
    const plain = curvedNoBends(input);
    if (!avoid.length || !samplesCrossBoxes(plain.samples, avoid)) {
      const bowed = obstacles.length ? bowAway(input, plain, avoid, obstacles) : plain;
      return { ...bowed, midHandles: [{ at: pointAtFraction(bowed.samples, 0.5), insertAt: 0 }], spans: [bowed.samples] };
    }
    // A plain curve would cut through its own boxes: find the way round, then draw one smooth
    // curve through the middles of its runs (ends square to their sides), so a curved connector
    // still reads as a curve and never as a right-angled line (QA: after undo a curved connector
    // "came back right-angled"). Only when that curve would still clip a box are the way's corners
    // rounded instead.
    const route = orthogonalRoute(s, sourceSide, t, targetSide, [...avoid, ...obstacles]);
    const smooth = curveAlong(route, sourceSide, targetSide);
    if (smooth && !samplesCrossBoxes(smooth.samples, avoid) && !samplesCrossBoxes(smooth.samples, obstacles, 0)) {
      return { ...smooth, midHandles: [{ at: pointAtFraction(smooth.samples, 0.5), insertAt: 0 }], spans: [smooth.samples] };
    }
    const samples = roundedPolylineSamples(route, CURVED_DETOUR_RADIUS);
    return { d: roundedPolylinePath(route, CURVED_DETOUR_RADIUS), samples, midHandles: [{ at: pointAtFraction(samples, 0.5), insertAt: 0 }], spans: [samples] };
  }
  const { d, spans } = curvedThrough([s, ...bends, t], sourceSide, targetSide);
  return { d, samples: joinSpans(spans), midHandles: midHandlesOf(spans), spans };
}

/**
 * A smooth curve that follows a right-angled way round: through the middle of each run between
 * two corners (not the first and last runs, which leave and enter the boxes), with its ends square
 * to their sides. Null when the way has no inner run.
 */
function curveAlong(route: readonly Pt[], sourceSide: Side, targetSide: Side | null): { d: string; samples: Pt[] } | null {
  if (route.length < 4) return null;
  const ways: Pt[] = [];
  for (let i = 2; i < route.length - 1; i += 1) ways.push(add(route[i - 1], mul(sub(route[i], route[i - 1]), 0.5)));
  const { d, spans } = curvedThrough([route[0], ...ways, route[route.length - 1]], sourceSide, targetSide);
  return { d, samples: joinSpans(spans) };
}

/**
 * The points of a straight connector: from the middle of its source box, through its bends, to
 * the middle of its target box, cut where it leaves and enters each box's outline. Without boxes
 * (or when the boxes overlap) it runs between the given points.
 */
function straightPoints(input: ConnectorPathInput): Pt[] {
  const bends = input.bends ?? [];
  const { sourceBox, targetBox } = input;
  let s = input.source;
  let t = input.target;
  const sc = sourceBox ? boxCenter(sourceBox) : null;
  const tc = targetBox && input.targetSide ? boxCenter(targetBox) : null;
  const firstToward = bends[0] ?? tc ?? t;
  const lastFrom = bends[bends.length - 1] ?? sc ?? s;
  if (sourceBox && sc && !containsPoint(sourceBox, firstToward)) s = exitPoint(sourceBox, sc, firstToward);
  if (targetBox && tc && !containsPoint(targetBox, lastFrom)) t = exitPoint(targetBox, tc, lastFrom);
  return [s, ...bends, t];
}

/**
 * A curved connector whose line would run through another box bows away from it: the curve is
 * drawn through one extra point beside the middle of the line, moved sideways (away from the
 * boxes in the way) as far as it takes to clear them. Its ends stay square to their sides. The
 * amount is worked out from the boxes, not searched, so the curve moves smoothly while a box is
 * dragged instead of jumping.
 */
function bowAway(
  input: ConnectorPathInput,
  plain: { d: string; samples: Pt[] },
  own: readonly Box[],
  obstacles: readonly Box[]
): { d: string; samples: Pt[] } {
  const hit = obstacles.filter((b) => samplesCrossBoxes(plain.samples, [b], 0));
  if (!hit.length) return plain;
  const { source: s, target: t } = input;
  const chord = sub(t, s);
  if (Math.hypot(chord.x, chord.y) < 1) return plain;
  const n = unit({ x: -chord.y, y: chord.x });
  // Which side to bow to: away from the middle of the boxes in the way.
  let sideSum = 0;
  for (const b of hit) sideSum += (boxCenter(b).x - s.x) * n.x + (boxCenter(b).y - s.y) * n.y;
  const dir = sideSum > 0 ? -1 : 1;
  // How far the boxes reach across the line on the side the curve goes to, plus a margin.
  let need = 0;
  for (const b of hit) {
    for (const c of corners(inflate(b, BOW_MARGIN))) need = Math.max(need, dir * ((c.x - s.x) * n.x + (c.y - s.y) * n.y));
  }
  const mid = add(s, mul(chord, 0.5));
  let best = plain;
  let k = Math.max(need, 0);
  for (let i = 0; i < 4; i += 1) {
    const m = add(mid, mul(n, dir * k));
    const { d, spans } = curvedThrough([s, m, t], input.sourceSide, input.targetSide);
    const samples = joinSpans(spans);
    best = { d, samples };
    if (!samplesCrossBoxes(samples, hit, 0) && !samplesCrossBoxes(samples, own)) break;
    k = k * 1.35 + 12;
  }
  return best;
}

const BOW_MARGIN = 14;

/**
 * Holds a dragged bend in line with its neighbours: within `threshold` of the previous or next
 * waypoint's x or y it takes that value, so straight runs are easy to make by hand.
 */
export function alignBend(p: Pt, prev: Pt, next: Pt, threshold: number): Pt {
  let { x, y } = p;
  const dxs = [prev.x, next.x].map((v) => ({ v, d: Math.abs(v - x) })).sort((a, b) => a.d - b.d);
  const dys = [prev.y, next.y].map((v) => ({ v, d: Math.abs(v - y) })).sort((a, b) => a.d - b.d);
  if (dxs[0].d <= threshold) x = dxs[0].v;
  if (dys[0].d <= threshold) y = dys[0].v;
  return { x, y };
}

/** Is this point within `tolerance` of the drawn path? */
export function isNearPath(samples: readonly Pt[], p: Pt, tolerance: number): boolean {
  for (let i = 1; i < samples.length; i += 1) if (distToSegment(p, samples[i - 1], samples[i]) <= tolerance) return true;
  return false;
}

/** The axis of each segment of an orthogonal route (for tests and checks). */
export function segmentAxes(pts: readonly Pt[]): ('h' | 'v' | null)[] {
  return pts.slice(1).map((p, i) => axisOf(pts[i], p));
}

// ---------------------------------------------------------------------------------------------
// Outlines, snapping, labels and handles
// ---------------------------------------------------------------------------------------------

export const boxCenter = (b: Box): Pt => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

function corners(b: Box): Pt[] {
  return [
    { x: b.x, y: b.y },
    { x: b.x + b.w, y: b.y },
    { x: b.x + b.w, y: b.y + b.h },
    { x: b.x, y: b.y + b.h },
  ];
}

/**
 * A box's outline as a polygon (clockwise): a rectangle; a Decision with pointed ends (the
 * polygon FlowBoxVisual draws: 9% in from each end); a pill with half-round ends.
 */
export function outlinePolygon(box: ShapedBox): Pt[] {
  const { x, y, w, h } = box;
  if (box.shape === 'decision') {
    const k = w * 0.09;
    return [
      { x: x + k, y },
      { x: x + w - k, y },
      { x: x + w, y: y + h / 2 },
      { x: x + w - k, y: y + h },
      { x: x + k, y: y + h },
      { x, y: y + h / 2 },
    ];
  }
  if (box.shape === 'pill') {
    const r = Math.min(h, w) / 2;
    const out: Pt[] = [];
    const steps = 12;
    // Right end, top to bottom; then left end, bottom to top.
    for (let i = 0; i <= steps; i += 1) {
      const a = -Math.PI / 2 + (Math.PI * i) / steps;
      out.push({ x: x + w - r + r * Math.cos(a), y: y + h / 2 + r * Math.sin(a) });
    }
    for (let i = 0; i <= steps; i += 1) {
      const a = Math.PI / 2 + (Math.PI * i) / steps;
      out.push({ x: x + r + r * Math.cos(a), y: y + h / 2 + r * Math.sin(a) });
    }
    return out;
  }
  return corners(box);
}

/**
 * Where a ray from `inside` toward `toward` crosses the box's outline (the farthest crossing,
 * so a point inside the box always finds its way out). `inside` should be within the box.
 */
export function exitPoint(box: ShapedBox, inside: Pt, toward: Pt): Pt {
  const poly = outlinePolygon(box);
  const d = sub(toward, inside);
  let best = -1;
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const e = sub(b, a);
    const den = d.x * e.y - d.y * e.x;
    if (Math.abs(den) < 1e-12) continue;
    const w = sub(a, inside);
    const tRay = (w.x * e.y - w.y * e.x) / den;
    const uSeg = (w.x * d.y - w.y * d.x) / den;
    if (tRay >= 0 && uSeg >= -1e-9 && uSeg <= 1 + 1e-9 && tRay > best) best = tRay;
  }
  if (best < 0) return inside;
  return add(inside, mul(d, best));
}

/** Distance from a point to a box (0 inside it). */
export function distToBox(box: Box, p: Pt): number {
  const dx = Math.max(box.x - p.x, 0, p.x - (box.x + box.w));
  const dy = Math.max(box.y - p.y, 0, p.y - (box.y + box.h));
  return Math.hypot(dx, dy);
}

export interface SnapHit<T> {
  item: T;
  side: Side;
  /** The pointer is over the box itself (not only near it). */
  inside: boolean;
}

/**
 * The box a connector being drawn or re-attached would attach to, and the side. Over a box: that
 * box (top-most), whether or not it may take the connector (so a refusal can be shown). Otherwise
 * the nearest box that may take it within `radius` (24 px on screen), on its side nearest the
 * pointer: the line snaps to it before the pointer reaches it.
 */
export function snapTarget<T extends { id: string; box: Box }>(
  items: readonly T[],
  p: Pt,
  from: Pt | null,
  opts: { pad: number; radius: number; accept: (id: string) => boolean }
): SnapHit<T> | null {
  const over = boxAt(items, p, opts.pad);
  if (over) return { item: over, side: attachSide(over.box, p, from), inside: true };
  let best: T | null = null;
  let bestD = Infinity;
  for (const item of items) {
    if (!opts.accept(item.id)) continue;
    const d = distToBox(item.box, p);
    if (d <= opts.radius && d < bestD - 1e-9) {
      best = item;
      bestD = d;
    }
  }
  return best ? { item: best, side: nearestSide(best.box, p), inside: false } : null;
}

function overlapArea(a: Box, b: Box): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

/** The label's rectangle when its middle sits at `p`. */
export function labelRect(p: Pt, half: { w: number; h: number }): Box {
  return { x: p.x - half.w, y: p.y - half.h, w: half.w * 2, h: half.h * 2 };
}

/**
 * Where a label may sit along its line (0 to 1): the nearest place to `at` where the label keeps
 * `gaps[i]` clear of each of `boxes` (its own source and target; the target's gap leaves room
 * for the arrowhead), so it cannot be dragged under them. When the line is too short for that,
 * the place where it covers the boxes themselves least (the gaps count far less than the boxes).
 */
export function clampLabelAt(
  samples: readonly Pt[],
  at: number,
  half: { w: number; h: number },
  boxes: readonly Box[],
  gaps: readonly number[] = []
): number {
  if (samples.length < 2 || !boxes.length) return at;
  const covered = (f: number) => {
    const r = labelRect(pointAtFraction(samples, f), half);
    let cost = 0;
    boxes.forEach((b, i) => {
      cost += overlapArea(r, b) * 100 + overlapArea(r, inflate(b, gaps[i] ?? LABEL_BOX_GAP));
    });
    return cost;
  };
  if (covered(at) === 0) return at;
  let best = at;
  let bestCover = Infinity;
  let bestD = Infinity;
  for (let i = 0; i <= LABEL_STEPS; i += 1) {
    const f = i / LABEL_STEPS;
    const c = covered(f);
    const d = Math.abs(f - at);
    if (c < bestCover - 1e-6 || (Math.abs(c - bestCover) <= 1e-6 && d < bestD)) {
      best = f;
      bestCover = c;
      bestD = d;
    }
  }
  if (bestCover > 0) return best;
  // Refine to the edge of the free stretch, nearest to where the label was asked to go.
  let lo = best;
  let hi = at;
  for (let i = 0; i < 12; i += 1) {
    const mid = (lo + hi) / 2;
    if (covered(mid) === 0) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** Kept clear round a label's boxes by default. */
export const LABEL_BOX_GAP = 4;
/** Kept clear in front of the target box: the arrowhead (10) and a little air. */
export const LABEL_ARROW_GAP = 14;
const LABEL_STEPS = 100;

/**
 * Where a stretch's "add a bend" handle goes: its middle, or, when the label sits there, the
 * nearest place along the stretch where the handle (radius `r`) is clear of the label; when the
 * stretch has no such place, the place farthest from the label.
 */
export function midHandleClearOf(span: readonly Pt[], label: Box | null, r: number): Pt {
  const mid = pointAtFraction(span, 0.5);
  if (!label || span.length < 2) return mid;
  const clear = (p: Pt) => !containsPoint(label, p, r + 2);
  if (clear(mid)) return mid;
  const total = polylineLength(span);
  // Keep the handle off the very ends (the end dots sit there).
  const margin = total > 0 ? Math.min(0.45, (r * 2.5) / total) : 0;
  let best: Pt | null = null;
  let bestD = Infinity;
  let far = mid;
  let farD = -1;
  for (let i = 0; i <= 80; i += 1) {
    const f = margin + ((1 - 2 * margin) * i) / 80;
    const p = pointAtFraction(span, f);
    if (clear(p)) {
      const d = Math.abs(f - 0.5);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    const away = distToBox(label, p);
    if (away > farD) {
      farD = away;
      far = p;
    }
  }
  return best ?? far;
}
