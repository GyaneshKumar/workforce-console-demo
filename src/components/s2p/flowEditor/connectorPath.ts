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
/** Corner radius used when a curved connector has to go round its boxes. */
const CURVED_DETOUR_RADIUS = 36;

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

/** Cost of an orthogonal route: length, corners, boxes passed through and turns back on itself. */
function routeCost(pts: readonly Pt[], boxes: readonly Box[]): number {
  let cost = polylineLength(pts);
  for (let i = 1; i < pts.length - 1; i += 1) cost += 18;
  // The first and last segments are the stubs out of and into the boxes: they may touch them.
  for (let i = 2; i < pts.length - 1; i += 1) {
    for (const b of boxes) if (segmentCrossesBox(pts[i - 1], pts[i], b)) cost += 4000;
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
}

function curvedOffset(a: Pt, b: Pt): number {
  return Math.max(28, Math.min(150, dist(a, b) * 0.45));
}

function curvedNoBends(input: ConnectorPathInput): { d: string; samples: Pt[] } {
  const { source: s, target: t, sourceSide, targetSide } = input;
  const ns = SIDE_NORMAL[sourceSide];
  let off = curvedOffset(s, t);
  // Going backwards (target behind the side it leaves from): swing out further.
  const along = (t.x - s.x) * ns.x + (t.y - s.y) * ns.y;
  if (along < 0) off = Math.max(off, 60 + Math.min(120, -along * 0.3));
  const c1 = add(s, mul(ns, off));
  const c2 = targetSide ? add(t, mul(SIDE_NORMAL[targetSide], off)) : add(t, mul(unit(sub(c1, t)), Math.min(off, dist(c1, t) / 2)));
  const samples: Pt[] = [];
  for (let k = 0; k <= 32; k += 1) samples.push(cubic(s, c1, c2, t, k / 32));
  return { d: `M ${fmt(s)} C ${fmt(c1)} ${fmt(c2)} ${fmt(t)}`, samples };
}

/** True when the inner part of a sampled path runs through one of the boxes. */
function samplesCrossBoxes(samples: readonly Pt[], boxes: readonly Box[]): boolean {
  const inner = samples.slice(3, samples.length - 3);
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
  const bends = input.bends ?? [];
  const avoid = input.avoid ?? [];
  const { source: s, target: t, sourceSide, targetSide, routing } = input;

  if (routing === 'straight') {
    const pts = [s, ...bends, t];
    const spans = pts.slice(1).map((p, i) => [pts[i], p]);
    return { d: `M ${pts.map(fmt).join(' L ')}`, samples: pts, midHandles: midHandlesOf(spans), spans };
  }

  if (routing === 'right-angled') {
    if (!bends.length) {
      const route = orthogonalRoute(s, sourceSide, t, targetSide, avoid);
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
      return { ...plain, midHandles: [{ at: pointAtFraction(plain.samples, 0.5), insertAt: 0 }], spans: [plain.samples] };
    }
    // A plain curve would cut through its own boxes: follow the way round, with soft corners.
    const route = orthogonalRoute(s, sourceSide, t, targetSide, avoid);
    const samples = roundedPolylineSamples(route, CURVED_DETOUR_RADIUS);
    return { d: roundedPolylinePath(route, CURVED_DETOUR_RADIUS), samples, midHandles: [{ at: pointAtFraction(samples, 0.5), insertAt: 0 }], spans: [samples] };
  }
  const { d, spans } = curvedThrough([s, ...bends, t], sourceSide, targetSide);
  return { d, samples: joinSpans(spans), midHandles: midHandlesOf(spans), spans };
}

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

/**
 * Where a stretch's "add a bend" handle goes: its middle, or a quarter along when the label sits
 * there, so the handle never covers the label.
 */
export function midHandleAvoiding(span: readonly Pt[], label: Pt | null, clearance: number): Pt {
  const mid = pointAtFraction(span, 0.5);
  if (!label || Math.abs(mid.x - label.x) > clearance || Math.abs(mid.y - label.y) > 14) return mid;
  const options = [0.25, 0.75, 0.15, 0.85].map((f) => pointAtFraction(span, f));
  let best = options[0];
  let bestD = -1;
  for (const p of options) {
    const d = Math.max(Math.abs(p.x - label.x) - clearance, Math.abs(p.y - label.y) - 14);
    if (d > bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}
