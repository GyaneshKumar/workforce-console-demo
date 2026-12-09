import type { S2PStageNode, S2PStageWorkflow } from '../../../data/s2pStageWorkflows';
import type { Rect } from './alignmentGuides';
import { GRID } from './boxGeometry';
import { sidePoint, type Pt } from './connectorPath';
import { sourceSideOf, targetSideOf } from './flowMapping';
import { FREE_SLOT_GAP, findFreeOffset, isClear, stageBoxRect } from './freeSlot';
import { moveNodes } from './stageOps';

/**
 * A new box placed between two connected boxes makes room instead of landing on them (fix round 3).
 * Dropped on a connector, it goes where it was dropped, snapped onto the line, and every box
 * downstream of the connector's target (what the target leads on to) moves along by the space
 * needed, so every gap is at least 48 px. "Add next" and click-to-add do the same when the new box
 * comes down between a box and the box it leads to. When the downstream boxes cannot be pushed
 * sensibly (they lead back to the source: a loop), the new box goes to the nearest free slot
 * instead (freeSlot.ts). Pure, apart from the measured box sizes `stageBoxRect` reads.
 */

export type RectOf = (node: S2PStageNode) => Rect;

export interface RoomResult {
  stage: S2PStageWorkflow;
  /** The boxes pushed along, and by how much. Empty when nothing had to move. */
  pushed: string[];
  shift: { dx: number; dy: number };
  /** True when the boxes could not be pushed and the new box went to the nearest free slot. */
  fellBack: boolean;
}

interface Dir {
  x: number;
  y: number;
}

const centre = (r: Rect): Pt => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

function hits(a: Rect, b: Rect, gap: number): boolean {
  return a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y;
}

/** The line's direction from `a` to `b`, on its main axis: boxes are pushed straight along a row or a column. */
export function axisFrom(a: Rect, b: Rect): Dir {
  const ca = centre(a);
  const cb = centre(b);
  const dx = cb.x - ca.x;
  const dy = cb.y - ca.y;
  if (Math.abs(dx) >= Math.abs(dy)) return { x: dx < 0 ? -1 : 1, y: 0 };
  return { x: 0, y: dy < 0 ? -1 : 1 };
}

/** How far `b` must move along `dir` to keep `gap` clear of `n`; 0 when it already is. */
function pushNeeded(n: Rect, b: Rect, dir: Dir, gap: number): number {
  if (!hits(n, b, gap)) return 0;
  if (dir.x > 0) return n.x + n.w + gap - b.x;
  if (dir.x < 0) return b.x + b.w + gap - n.x;
  if (dir.y > 0) return n.y + n.h + gap - b.y;
  return b.y + b.h + gap - n.y;
}

/**
 * Every box reachable from `startId` by connectors that do not go back against `dir` (a return
 * arrow is not followed), with the boxes attached to them. Null when it reaches one of `stopAt`
 * (a loop back to the source or the new box).
 */
export function downstreamOf(
  stage: S2PStageWorkflow,
  startId: string,
  dir: Dir,
  stopAt: ReadonlySet<string>,
  rectOf: RectOf = stageBoxRect
): Set<string> | null {
  const byId = new Map(stage.nodes.map((n) => [n.id, n]));
  const rect = new Map(stage.nodes.map((n) => [n.id, rectOf(n)]));
  const seen = new Set<string>();
  const queue = [startId];
  while (queue.length) {
    const id = queue.shift()!;
    if (seen.has(id)) continue;
    if (stopAt.has(id)) return null;
    if (!byId.has(id)) continue;
    seen.add(id);
    const from = rect.get(id)!;
    for (const c of stage.connectors) {
      if (c.sourceId !== id || seen.has(c.targetId)) continue;
      const to = rect.get(c.targetId);
      if (!to) continue;
      const d = centre(to);
      const s = centre(from);
      // A connector drawn back against the push (a return arrow) is not followed.
      if ((d.x - s.x) * dir.x + (d.y - s.y) * dir.y < 0) continue;
      queue.push(c.targetId);
    }
    for (const n of stage.nodes) if (n.attachedTo === id && !seen.has(n.id)) queue.push(n.id);
  }
  return seen;
}

function shiftStage(stage: S2PStageWorkflow, ids: ReadonlySet<string>, dx: number, dy: number): S2PStageWorkflow {
  if (!dx && !dy) return stage;
  const positions: Record<string, { x: number; y: number }> = {};
  for (const n of stage.nodes) if (ids.has(n.id)) positions[n.id] = { x: n.x + dx, y: n.y + dy };
  const moved = moveNodes(stage, positions);
  // Bends of a connector between two pushed boxes go along with them.
  return {
    ...moved,
    connectors: moved.connectors.map((c) =>
      c.bends?.length && ids.has(c.sourceId) && ids.has(c.targetId)
        ? { ...c, bends: c.bends.map((b) => ({ x: b.x + dx, y: b.y + dy })) }
        : c
    ),
  };
}

/** The new box moved to the nearest free slot, nothing else moving. */
function fallBack(stage: S2PStageWorkflow, newId: string, rectOf: RectOf): RoomResult {
  const node = stage.nodes.find((n) => n.id === newId);
  if (!node) return { stage, pushed: [], shift: { dx: 0, dy: 0 }, fellBack: true };
  const others = stage.nodes.filter((n) => n.id !== newId).map(rectOf);
  const o = findFreeOffset([rectOf(node)], others);
  const next = o.dx || o.dy ? moveNodes(stage, { [newId]: { x: node.x + o.dx, y: node.y + o.dy } }) : stage;
  return { stage: next, pushed: [], shift: { dx: 0, dy: 0 }, fellBack: true };
}

export interface RoomRequest {
  /** The new box, already in the stage. */
  newId: string;
  /** The box the new one follows. */
  fromId: string;
  /** The box after it, whose downstream is pushed along. */
  toId: string;
  /** Insert on a connector: the new box first moves along the line until it is 48 px clear of `fromId`. */
  clearOfSource?: boolean;
  /** The least gap between `fromId` and the new box (room for the connector's label); default `gap`. */
  sourceGap?: number;
  gap?: number;
}

/** Room a connector's label needs between two boxes: its estimated width and the gaps either side. */
export function labelRoom(label: string | undefined, gap = FREE_SLOT_GAP): number {
  const text = (label ?? '').trim();
  if (!text) return gap;
  return Math.max(gap, Math.round(text.length * 6.6 + 12) + 2 * 14);
}

/**
 * Makes room for the new box between `fromId` and `toId`: pushes `toId` and everything downstream
 * of it along the line by the least distance (rounded up to the 8 px grid) that leaves every gap
 * at the new box at least 48 px. A box in the way of the pushed ones is pushed too. When that
 * would push the source or the new box (a loop), or the new box would still be too close to a box
 * that is not pushed, the new box goes to the nearest free slot instead.
 */
export function makeRoom(stage: S2PStageWorkflow, req: RoomRequest, rectOf: RectOf = stageBoxRect): RoomResult {
  const gap = req.gap ?? FREE_SLOT_GAP;
  const byId = new Map(stage.nodes.map((n) => [n.id, n]));
  const newNode = byId.get(req.newId);
  const from = byId.get(req.fromId);
  const to = byId.get(req.toId);
  if (!newNode || !from || !to) return { stage, pushed: [], shift: { dx: 0, dy: 0 }, fellBack: false };
  const fromRect = rectOf(from);
  const dir = axisFrom(fromRect, rectOf(to));
  let work = stage;
  let n = rectOf(newNode);

  const sourceGap = Math.max(gap, req.sourceGap ?? gap);
  if (req.clearOfSource && hits(n, fromRect, sourceGap)) {
    const along = pushNeeded(fromRect, n, dir, sourceGap);
    if (along > 0) {
      const step = Math.ceil(along / GRID) * GRID;
      n = { ...n, x: n.x + dir.x * step, y: n.y + dir.y * step };
      work = moveNodes(work, { [req.newId]: { x: newNode.x + dir.x * step, y: newNode.y + dir.y * step } });
    }
  }

  const stop = new Set([req.fromId, req.newId]);
  const pushed = downstreamOf(work, req.toId, dir, stop, rectOf);
  if (!pushed) return fallBack(work, req.newId, rectOf);

  const rects = new Map(work.nodes.map((x) => [x.id, rectOf(x)]));
  let t = 0;
  // Boxes in the way of the pushed ones are pushed too (and what they lead on to); a box that
  // was already within the gap of a pushed one before the push does not count as in the way.
  for (let round = 0; round <= work.nodes.length; round += 1) {
    t = 0;
    for (const id of pushed) t = Math.max(t, pushNeeded(n, rects.get(id)!, dir, gap));
    t = Math.ceil(t / GRID) * GRID;
    if (t === 0) break;
    const dx = dir.x * t;
    const dy = dir.y * t;
    let grew = false;
    for (const other of work.nodes) {
      if (pushed.has(other.id) || other.id === req.newId) continue;
      const o = rects.get(other.id)!;
      const inWay = [...pushed].some((id) => {
        const p = rects.get(id)!;
        return !hits(p, o, gap) && hits({ ...p, x: p.x + dx, y: p.y + dy }, o, gap);
      });
      if (!inWay) continue;
      if (stop.has(other.id)) return fallBack(work, req.newId, rectOf);
      const more = downstreamOf(work, other.id, dir, stop, rectOf);
      if (!more) return fallBack(work, req.newId, rectOf);
      for (const id of more) pushed.add(id);
      grew = true;
    }
    if (!grew) break;
  }

  // Still too close to a box that does not move (the source, a box beside the line)? Free slot.
  const staying = work.nodes.filter((x) => !pushed.has(x.id) && x.id !== req.newId && x.attachedTo !== req.newId).map((x) => rects.get(x.id)!);
  if (!isClear([n], staying, gap)) return fallBack(work, req.newId, rectOf);

  const dx = dir.x * t;
  const dy = dir.y * t;
  return {
    stage: shiftStage(work, pushed, dx, dy),
    pushed: t ? [...pushed] : [],
    shift: { dx, dy },
    fellBack: false,
  };
}

/**
 * Where a box dropped on a connector goes: centred on the drop point, snapped onto the line
 * between the connector's two ends (its main axis keeps the drop point; the other axis comes onto
 * the line). Returns the box's top-left corner.
 */
export function snapOntoConnector(
  stage: S2PStageWorkflow,
  connectorId: string,
  drop: Pt,
  size: { w: number; h: number },
  rectOf: RectOf = stageBoxRect
): Pt {
  const c = stage.connectors.find((x) => x.id === connectorId);
  const a = c && stage.nodes.find((n) => n.id === c.sourceId);
  const b = c && stage.nodes.find((n) => n.id === c.targetId);
  if (!c || !a || !b) return { x: Math.round(drop.x - size.w / 2), y: Math.round(drop.y - size.h / 2) };
  const ra = rectOf(a);
  const rb = rectOf(b);
  const p = sidePoint(ra, sourceSideOf(c));
  const q = sidePoint(rb, targetSideOf(c));
  const dir = axisFrom(ra, rb);
  let at: Pt;
  if (dir.x !== 0) {
    const span = q.x - p.x;
    const f = span ? Math.min(1, Math.max(0, (drop.x - p.x) / span)) : 0.5;
    at = { x: drop.x, y: p.y + (q.y - p.y) * f };
  } else {
    const span = q.y - p.y;
    const f = span ? Math.min(1, Math.max(0, (drop.y - p.y) / span)) : 0.5;
    at = { x: p.x + (q.x - p.x) * f, y: drop.y };
  }
  return { x: Math.round(at.x - size.w / 2), y: Math.round(at.y - size.h / 2) };
}

/**
 * "Add next" and click-to-add: when the new box (connected from `fromId`) comes down on or too
 * close to a box that `fromId` leads to, or one downstream of it, that box and its downstream make
 * room. Otherwise, when it is too close to any box, it goes to the nearest free slot as before.
 */
export function placeAfter(stage: S2PStageWorkflow, newId: string, fromId: string, rectOf: RectOf = stageBoxRect): RoomResult {
  const gap = FREE_SLOT_GAP;
  const node = stage.nodes.find((x) => x.id === newId);
  if (!node) return { stage, pushed: [], shift: { dx: 0, dy: 0 }, fellBack: false };
  const n = rectOf(node);
  const others = stage.nodes.filter((x) => x.id !== newId && x.attachedTo !== newId);
  const near = others.filter((x) => hits(n, rectOf(x), gap));
  if (!near.length) return { stage, pushed: [], shift: { dx: 0, dy: 0 }, fellBack: false };
  const nc = centre(n);
  const successors = stage.connectors
    .filter((c) => c.sourceId === fromId && c.targetId !== newId)
    .map((c) => stage.nodes.find((x) => x.id === c.targetId))
    .filter((x): x is S2PStageNode => Boolean(x))
    .sort((p, q) => {
      const cp = centre(rectOf(p));
      const cq = centre(rectOf(q));
      return Math.hypot(cp.x - nc.x, cp.y - nc.y) - Math.hypot(cq.x - nc.x, cq.y - nc.y);
    });
  const from = stage.nodes.find((x) => x.id === fromId);
  for (const to of successors) {
    if (!from) break;
    const down = downstreamOf(stage, to.id, axisFrom(rectOf(from), rectOf(to)), new Set([fromId, newId]), rectOf);
    if (!down || !near.some((x) => down.has(x.id))) continue;
    const r = makeRoom(stage, { newId, fromId, toId: to.id }, rectOf);
    if (!r.fellBack) return r;
  }
  return fallBack(stage, newId, rectOf);
}
