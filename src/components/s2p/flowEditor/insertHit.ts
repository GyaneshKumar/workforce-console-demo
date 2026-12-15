/**
 * FE-02 "Insert here": which connector an object dragged from "Objects" would be inserted into.
 * The target is a corridor INSERT_CORRIDOR_PX wide (screen pixels, whatever the zoom) along the
 * whole drawn path, arrowhead included, plus the connector's label. It counts as soon as the
 * dragged box's centre is inside it. Pure geometry, so it can be tested without a browser; the
 * DOM reading is in `readInsertTargets`.
 */

export interface ScreenPt {
  x: number;
  y: number;
}

export interface ScreenRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface InsertTarget {
  id: string;
  /** The path as a polyline, in screen pixels. */
  points: ScreenPt[];
}

/** The corridor's full width: 8 px each side of the line. */
export const INSERT_CORRIDOR_PX = 16;

function distToSegment(p: ScreenPt, a: ScreenPt, b: ScreenPt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** The distance from a point to a polyline (Infinity for an empty one). */
export function distToPolyline(p: ScreenPt, points: readonly ScreenPt[]): number {
  if (points.length === 0) return Infinity;
  if (points.length === 1) return Math.hypot(p.x - points[0].x, p.y - points[0].y);
  let best = Infinity;
  for (let i = 1; i < points.length; i += 1) best = Math.min(best, distToSegment(p, points[i - 1], points[i]));
  return best;
}

const inside = (p: ScreenPt, r: ScreenRect) => p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom;

/**
 * The connector to insert into, or null. A centre on a label picks that label's connector (the
 * one whose line runs nearest the label's middle); otherwise the nearest line within half the
 * corridor's width.
 */
export function pickInsertTarget(
  centre: ScreenPt,
  targets: readonly InsertTarget[],
  labels: readonly ScreenRect[] = [],
  corridor = INSERT_CORRIDOR_PX
): string | null {
  if (!targets.length) return null;
  const label = labels.find((r) => inside(centre, r));
  if (label) {
    const mid = { x: (label.left + label.right) / 2, y: (label.top + label.bottom) / 2 };
    let id: string | null = null;
    let best = Infinity;
    for (const t of targets) {
      const d = distToPolyline(mid, t.points);
      if (d < best) {
        best = d;
        id = t.id;
      }
    }
    // A label sits on its line; one far from every line is not a connector's.
    if (id && best <= corridor * 2) return id;
  }
  let id: string | null = null;
  let best = corridor / 2;
  for (const t of targets) {
    const d = distToPolyline(centre, t.points);
    if (d <= best) {
      best = d;
      id = t.id;
    }
  }
  return id;
}

/** Path samples every few screen pixels; enough for a 16 px corridor on curves. */
const SAMPLE_SCREEN_PX = 6;

/**
 * Reads the canvas's connectors (their drawn paths, in screen pixels) and their labels. Ghost
 * connectors (a preview, ids starting "ghost:") are left out.
 */
export function readInsertTargets(canvas: HTMLElement): { targets: InsertTarget[]; labels: ScreenRect[] } {
  const targets: InsertTarget[] = [];
  canvas.querySelectorAll<SVGGElement>('.react-flow__edge[data-id]').forEach((edge) => {
    const id = edge.getAttribute('data-id');
    const path = edge.querySelector<SVGPathElement>('path.react-flow__edge-path');
    if (!id || id.startsWith('ghost:') || !path || typeof path.getTotalLength !== 'function') return;
    const ctm = path.getScreenCTM();
    if (!ctm) return;
    const length = path.getTotalLength();
    const scale = Math.hypot(ctm.a, ctm.b) || 1;
    const step = Math.max(1, SAMPLE_SCREEN_PX / scale);
    const points: ScreenPt[] = [];
    for (let s = 0; s < length; s += step) {
      const q = path.getPointAtLength(s);
      points.push({ x: ctm.a * q.x + ctm.c * q.y + ctm.e, y: ctm.b * q.x + ctm.d * q.y + ctm.f });
    }
    const end = path.getPointAtLength(length);
    points.push({ x: ctm.a * end.x + ctm.c * end.y + ctm.e, y: ctm.b * end.x + ctm.d * end.y + ctm.f });
    targets.push({ id, points });
  });
  const labels: ScreenRect[] = [];
  canvas.querySelectorAll<HTMLElement>('.fe-edge-label').forEach((el) => {
    const r = el.getBoundingClientRect();
    // The label's own box, grown to the corridor's half width so its edges count too.
    const pad = INSERT_CORRIDOR_PX / 2;
    labels.push({ left: r.left - pad, top: r.top - pad, right: r.right + pad, bottom: r.bottom + pad });
  });
  return { targets, labels };
}
