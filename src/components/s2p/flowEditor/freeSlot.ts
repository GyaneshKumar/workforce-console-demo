import type { S2PStageNode, S2PStageWorkflow } from '../../../data/s2pStageWorkflows';
import type { Rect } from './alignmentGuides';
import { BOX_ESTIMATED_H, PILL_MIN_H, boxShape, boxWidth } from './boxGeometry';

/**
 * New boxes find free space (polish round A, item 3): click-to-add, "Add next", paste, duplicate
 * and ready-made groups never land on top of an existing box. From where the box (or group) would
 * go, the search walks outward on a 24 px grid to the nearest offset where every new box keeps a
 * 48 px gap to every existing one. Pure, apart from the measured-size lookup the canvas registers.
 */

export const FREE_SLOT_GAP = 48;
export const FREE_SLOT_STEP = 24;
/** How far the search walks, in steps (80 x 24 = 1920 px each way). */
const MAX_STEPS = 80;

export interface Offset {
  dx: number;
  dy: number;
}

function hits(a: Rect, b: Rect, gap: number): boolean {
  return a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y;
}

/** True when none of `rects` comes within `gap` of any of `others`. */
export function isClear(rects: Rect[], others: Rect[], gap = FREE_SLOT_GAP): boolean {
  return !rects.some((r) => others.some((o) => hits(r, o, gap)));
}

let ORDER: Offset[] | null = null;

/** Grid offsets nearest first; on a tie, to the right before the left, down before up. */
function searchOrder(): Offset[] {
  if (ORDER) return ORDER;
  const list: { i: number; j: number; d: number }[] = [];
  for (let i = -MAX_STEPS; i <= MAX_STEPS; i += 1) {
    for (let j = -MAX_STEPS; j <= MAX_STEPS; j += 1) list.push({ i, j, d: i * i + j * j });
  }
  list.sort((a, b) => a.d - b.d || b.i - a.i || b.j - a.j);
  ORDER = list.map(({ i, j }) => ({ dx: i * FREE_SLOT_STEP, dy: j * FREE_SLOT_STEP }));
  return ORDER;
}

/**
 * The nearest offset that moves every rect in `rects` (one box, or a group kept together) clear
 * of `others` with `gap` all round. {0, 0} when they are clear already, or when nothing within
 * the search distance is free (the place asked for is kept).
 */
export function findFreeOffset(rects: Rect[], others: Rect[], gap = FREE_SLOT_GAP): Offset {
  if (!rects.length || !others.length || isClear(rects, others, gap)) return { dx: 0, dy: 0 };
  for (const o of searchOrder()) {
    const moved = rects.map((r) => ({ ...r, x: r.x + o.dx, y: r.y + o.dy }));
    if (isClear(moved, others, gap)) return o;
  }
  return { dx: 0, dy: 0 };
}

// ---- Box sizes on the canvas -------------------------------------------------------------------

type Measure = (nodeId: string) => { w: number; h: number } | null;
let measure: Measure | null = null;

/** The canvas registers what React Flow measured, so placement uses real heights (text wraps). */
export function registerBoxMeasure(fn: Measure | null): void {
  measure = fn;
}

/** A box's rectangle: measured when the canvas has drawn it, else its width and estimated height. */
export function stageBoxRect(node: S2PStageNode): Rect {
  const m = measure?.(node.id);
  if (m && m.w > 0 && m.h > 0) return { x: node.x, y: node.y, w: m.w, h: m.h };
  const h = node.h ?? (boxShape(node) === 'pill' ? PILL_MIN_H : BOX_ESTIMATED_H);
  return { x: node.x, y: node.y, w: boxWidth(node), h };
}

/**
 * Where new boxes (their rectangles, laid out as wanted) should go so they land clear of the
 * stage's boxes: the offset to add to every one. Boxes in `ignore` (the new ones, when they are
 * in the stage already) are not obstacles.
 */
export function freeOffsetFor(rects: Rect[], stage: S2PStageWorkflow, ignore: string[] = []): Offset {
  const skip = new Set(ignore);
  const others = stage.nodes.filter((n) => !skip.has(n.id)).map(stageBoxRect);
  return findFreeOffset(rects, others);
}

/** The rectangles of `nodes` moved so their top-left corner is at `at`. */
export function rectsAt(nodes: S2PStageNode[], at: { x: number; y: number }): Rect[] {
  const rects = nodes.map(stageBoxRect);
  const x0 = Math.min(...nodes.map((n) => n.x));
  const y0 = Math.min(...nodes.map((n) => n.y));
  return rects.map((r) => ({ ...r, x: at.x + (r.x - x0), y: at.y + (r.y - y0) }));
}

// ---- Second look once the new boxes are measured ------------------------------------------------
// A new box's height is only known once it is drawn (text wraps). The placers note what they
// placed; when the canvas has measured it and it comes within 48 px of a box after all, it moves
// on to the nearest free slot, merged into the same undo step (the same `coalesce` key).

export interface PendingSettle {
  key: string;
  label: string;
  ids: string[];
  /**
   * The new box sits between two connected boxes (makeRoom.ts): once measured, it makes room
   * again instead of moving to a free slot. `at`: the point on the connector it is centred on.
   */
  room?: { fromId: string; toId?: string; at?: { x: number; y: number }; sourceGap?: number };
}

let pending: PendingSettle | null = null;
let seq = 0;

/** Notes boxes about to be placed; returns the `coalesce` key to give their editor.apply. */
export function notePlaced(label: string, ids: string[], room?: PendingSettle['room']): string {
  seq += 1;
  const key = `place:${seq}`;
  pending = ids.length ? { key, label, ids, ...(room ? { room } : {}) } : null;
  return key;
}

/** The canvas takes the note when it has measured the boxes. */
export function takePlaced(): PendingSettle | null {
  const p = pending;
  pending = null;
  return p;
}

export function peekPlaced(): PendingSettle | null {
  return pending;
}
