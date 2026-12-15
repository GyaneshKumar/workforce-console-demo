import dagre from '@dagrejs/dagre';
import type { S2PBoxSide, S2PStageConnector, S2PStageNode, S2PStageWorkflow } from '../../../data/s2pStageWorkflows';
import { outcomeOfConnector, outcomesOf } from '../../../data/flowObjects';
import type { Rect } from './alignmentGuides';

/**
 * FE-04 auto arrange and the "Align" menu, as pure functions of the stage and the boxes' sizes.
 *
 * "Left to right" and "Top to bottom" lay the stage out from "Start" with @dagrejs/dagre: 80 px
 * between boxes across, 48 px down, a decision's "Yes" branch above (or left of) its "No" branch.
 * Connectors that go back (found by a walk from "Start") are left out of the layering so the
 * main path reads straight. Manual sizes (`w`, `h`) are kept; bend points on the connectors of the
 * boxes that moved are cleared, and those connectors are re-attached to the sides that suit the
 * direction. "Tidy the selection" does the same for the selected boxes only, in the place they were.
 */

export type ArrangeDirection = 'LR' | 'TB';

export const ARRANGE_GAP_ACROSS = 80;
export const ARRANGE_GAP_DOWN = 48;

export interface BoxSize {
  w: number;
  h: number;
}

export const DIRECTION_WORDS: Record<ArrangeDirection, string> = {
  LR: 'left to right',
  TB: 'top to bottom',
};

function isStart(n: S2PStageNode): boolean {
  return n.objectKind === 'start' || n.objectId === 'start' || n.nodeKind === 'start' || n.isStageStart === true;
}

/** A connector's place among its source's outcomes: 0 for "Yes", 1 for "No", others after. */
function branchRank(c: S2PStageConnector, source: S2PStageNode | undefined): number {
  if (!source) return 0;
  const outcomes = outcomesOf(source);
  if (!outcomes.length) return 0;
  const outcome = outcomeOfConnector(c, source);
  const i = outcome === undefined ? -1 : outcomes.indexOf(outcome);
  return i < 0 ? outcomes.length : i;
}

/** Ids of connectors that lead back to a box already on the path from "Start" (loops). */
export function backConnectorIds(nodes: S2PStageNode[], connectors: S2PStageConnector[]): Set<string> {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const out = new Map<string, S2PStageConnector[]>();
  for (const c of connectors) {
    if (!byId.has(c.sourceId) || !byId.has(c.targetId)) continue;
    const list = out.get(c.sourceId) ?? [];
    list.push(c);
    out.set(c.sourceId, list);
  }
  for (const [src, list] of out) list.sort((a, b) => branchRank(a, byId.get(src)) - branchRank(b, byId.get(src)));
  const hasIn = new Set(connectors.filter((c) => byId.has(c.sourceId)).map((c) => c.targetId));
  const roots = [
    ...nodes.filter(isStart),
    ...nodes.filter((n) => !isStart(n) && !hasIn.has(n.id)),
    ...nodes,
  ];
  const state = new Map<string, 'open' | 'done'>();
  const back = new Set<string>();
  const visit = (id: string) => {
    state.set(id, 'open');
    for (const c of out.get(id) ?? []) {
      const s = state.get(c.targetId);
      if (s === 'open') back.add(c.id);
      else if (!s) visit(c.targetId);
    }
    state.set(id, 'done');
  };
  for (const r of roots) if (!state.has(r.id)) visit(r.id);
  return back;
}

/** Boxes in flow order: from "Start", "Yes" before "No", then whatever is not reached. */
export function flowOrder(stage: Pick<S2PStageWorkflow, 'nodes' | 'connectors'>): string[] {
  const byId = new Map(stage.nodes.map((n) => [n.id, n]));
  const out = new Map<string, S2PStageConnector[]>();
  for (const c of stage.connectors) {
    if (!byId.has(c.sourceId) || !byId.has(c.targetId)) continue;
    const list = out.get(c.sourceId) ?? [];
    list.push(c);
    out.set(c.sourceId, list);
  }
  for (const [src, list] of out) list.sort((a, b) => branchRank(a, byId.get(src)) - branchRank(b, byId.get(src)));
  const order: string[] = [];
  const seen = new Set<string>();
  // Breadth first, so a step's two branches come before the steps after them.
  const walk = (start: string) => {
    const queue = [start];
    seen.add(start);
    while (queue.length) {
      const id = queue.shift()!;
      order.push(id);
      for (const c of out.get(id) ?? []) {
        if (!seen.has(c.targetId)) {
          seen.add(c.targetId);
          queue.push(c.targetId);
        }
      }
    }
  };
  const hasIn = new Set(stage.connectors.map((c) => c.targetId));
  for (const n of stage.nodes.filter(isStart)) if (!seen.has(n.id)) walk(n.id);
  for (const n of stage.nodes) if (!seen.has(n.id) && !hasIn.has(n.id)) walk(n.id);
  for (const n of stage.nodes) if (!seen.has(n.id)) walk(n.id);
  return order;
}

function sizeOf(n: S2PStageNode, sizes: Record<string, BoxSize>): BoxSize {
  return sizes[n.id] ?? { w: n.w ?? 216, h: n.h ?? 88 };
}

function bounds(rects: Rect[]): Rect {
  const x = Math.min(...rects.map((r) => r.x));
  const y = Math.min(...rects.map((r) => r.y));
  const r = Math.max(...rects.map((q) => q.x + q.w));
  const b = Math.max(...rects.map((q) => q.y + q.h));
  return { x, y, w: r - x, h: b - y };
}

/** The sides a connector attaches to after arranging, from where its two boxes ended up. */
function sidesFor(dir: ArrangeDirection, a: Rect, b: Rect, back: boolean): { sourceSide: S2PBoxSide; targetSide: S2PBoxSide } {
  const acx = a.x + a.w / 2;
  const acy = a.y + a.h / 2;
  const bcx = b.x + b.w / 2;
  const bcy = b.y + b.h / 2;
  if (dir === 'LR') {
    if (back || bcx < a.x) return bcy < a.y ? { sourceSide: 'top', targetSide: 'top' } : { sourceSide: 'bottom', targetSide: 'bottom' };
    if (bcy < a.y) return { sourceSide: 'top', targetSide: 'left' };
    if (bcy > a.y + a.h) return { sourceSide: 'bottom', targetSide: 'left' };
    if (acx === bcx) return { sourceSide: 'bottom', targetSide: 'top' };
    return { sourceSide: 'right', targetSide: 'left' };
  }
  if (back || bcy < a.y) return bcx < a.x ? { sourceSide: 'left', targetSide: 'left' } : { sourceSide: 'right', targetSide: 'right' };
  if (bcx < a.x) return { sourceSide: 'left', targetSide: 'top' };
  if (bcx > a.x + a.w) return { sourceSide: 'right', targetSide: 'top' };
  if (acy === bcy) return { sourceSide: 'right', targetSide: 'left' };
  return { sourceSide: 'bottom', targetSide: 'top' };
}

/** Mateo's labelled dots (connectorOps.sideTags): the first outcome on the right, the second at the bottom, more on top. */
const OUTCOME_SIDE_ORDER: readonly S2PBoxSide[] = ['right', 'bottom', 'top'];

/**
 * Left to right, a branch of a box with outcomes leaves by its outcome's dot, so the line starts
 * where the box shows "Yes" or "No"; the target side is the one that gives Mateo's right-angled
 * and curved routes a single clean turn. Other cases, and top to bottom, keep sidesFor.
 */
function branchSidesFor(
  dir: ArrangeDirection,
  a: Rect,
  b: Rect,
  back: boolean,
  outcomeIndex: number
): { sourceSide: S2PBoxSide; targetSide: S2PBoxSide } {
  const plain = sidesFor(dir, a, b, back);
  const side = OUTCOME_SIDE_ORDER[outcomeIndex];
  if (dir !== 'LR' || back || !side) return plain;
  const bcx = b.x + b.w / 2;
  const bcy = b.y + b.h / 2;
  const overlapsAcross = b.x < a.x + a.w && b.x + b.w > a.x;
  if (side === 'right') {
    if (bcx <= a.x + a.w) return plain;
    return { sourceSide: 'right', targetSide: 'left' };
  }
  if (side === 'bottom') {
    if (bcy <= a.y + a.h / 2) return plain;
    return { sourceSide: 'bottom', targetSide: overlapsAcross || (b.y > a.y + a.h + 8 && bcx < a.x + a.w) ? 'top' : 'left' };
  }
  if (bcy >= a.y + a.h / 2) return plain;
  return { sourceSide: 'top', targetSide: overlapsAcross ? 'bottom' : 'left' };
}

export interface ArrangeResult {
  stage: S2PStageWorkflow;
  /** Ids of the boxes that moved. */
  moved: string[];
}

/**
 * Lays out `nodeIds` (default: the whole stage) in `dir`. The arranged group keeps the top-left
 * corner it had. A box attached to another (a time limit on a decision) moves with its host.
 */
export function arrangeStage(
  stage: S2PStageWorkflow,
  sizes: Record<string, BoxSize>,
  dir: ArrangeDirection,
  nodeIds?: string[]
): ArrangeResult {
  const wanted = nodeIds ? new Set(nodeIds) : null;
  const all = new Map(stage.nodes.map((n) => [n.id, n]));
  const isAttached = (n: S2PStageNode) => Boolean(n.attachedTo && all.has(n.attachedTo) && n.attachedTo !== n.id);
  const nodes = stage.nodes.filter((n) => (!wanted || wanted.has(n.id)) && !isAttached(n));
  if (nodes.length === 0) return { stage, moved: [] };
  const ids = new Set(nodes.map((n) => n.id));
  const conns = stage.connectors.filter((c) => ids.has(c.sourceId) && ids.has(c.targetId) && c.sourceId !== c.targetId);
  const back = backConnectorIds(nodes, conns);
  const order = flowOrder({ nodes, connectors: conns.filter((c) => !back.has(c.id)) });

  const g = new dagre.graphlib.Graph({ multigraph: true });
  g.setGraph({
    rankdir: dir,
    nodesep: dir === 'LR' ? ARRANGE_GAP_DOWN : ARRANGE_GAP_ACROSS,
    ranksep: dir === 'LR' ? ARRANGE_GAP_ACROSS : ARRANGE_GAP_DOWN,
    marginx: 0,
    marginy: 0,
  });
  g.setDefaultEdgeLabel(() => ({}));
  for (const id of order) {
    const s = sizeOf(all.get(id)!, sizes);
    g.setNode(id, { width: s.w, height: s.h });
  }
  // Edges in branch order ("Yes" first), so dagre's first ordering already puts "Yes" first.
  const forward = conns
    .filter((c) => !back.has(c.id))
    .sort((a, b) => order.indexOf(a.sourceId) - order.indexOf(b.sourceId) || branchRank(a, all.get(a.sourceId)) - branchRank(b, all.get(b.sourceId)));
  // Left to right, a labelled connector gets two gaps, so its label is not hidden under the boxes.
  const minlenOf = (c: S2PStageConnector) => (dir === 'LR' && c.label?.trim() ? 2 : 1);
  for (const c of forward) g.setEdge(c.sourceId, c.targetId, { minlen: minlenOf(c), weight: 1 }, c.id);

  // "Yes" above "No" (left of it, top to bottom): an ordering constraint per pair of branches.
  const constraints: { left: string; right: string }[] = [];
  const bySource = new Map<string, S2PStageConnector[]>();
  for (const c of forward) bySource.set(c.sourceId, [...(bySource.get(c.sourceId) ?? []), c]);
  for (const [src, list] of bySource) {
    const source = all.get(src);
    if (!source || outcomesOf(source).length < 2) continue;
    const targets = [...new Set(list.map((c) => c.targetId))];
    for (let i = 1; i < targets.length; i += 1) constraints.push({ left: targets[i - 1], right: targets[i] });
  }

  dagre.layout(g, { constraints });

  const laid: Record<string, Rect> = {};
  for (const id of order) {
    const n = g.node(id);
    const s = sizeOf(all.get(id)!, sizes);
    laid[id] = { x: (n.x ?? 0) - s.w / 2, y: (n.y ?? 0) - s.h / 2, w: s.w, h: s.h };
  }
  enforceBranchOrder(laid, bySource, all, dir);

  // Keep the group where it was: its top-left corner stays put.
  const before = bounds(nodes.map((n) => ({ x: n.x, y: n.y, ...sizeOf(n, sizes) })));
  const after = bounds(Object.values(laid));
  const dx = before.x - after.x;
  const dy = before.y - after.y;
  const positions: Record<string, { x: number; y: number }> = {};
  for (const id of order) positions[id] = { x: Math.round(laid[id].x + dx), y: Math.round(laid[id].y + dy) };
  // Attached boxes keep their offset from the host.
  for (const n of stage.nodes) {
    if (!isAttached(n) || !positions[n.attachedTo!]) continue;
    const host = all.get(n.attachedTo!)!;
    const p = positions[n.attachedTo!];
    positions[n.id] = { x: n.x + (p.x - host.x), y: n.y + (p.y - host.y) };
  }

  const moved = Object.keys(positions).filter((id) => {
    const n = all.get(id)!;
    return n.x !== positions[id].x || n.y !== positions[id].y;
  });
  const rectOf = (id: string): Rect => {
    const n = all.get(id)!;
    const p = positions[id] ?? { x: n.x, y: n.y };
    return { ...p, ...sizeOf(n, sizes) };
  };
  const nextNodes = stage.nodes.map((n) => {
    const p = positions[n.id];
    return p && (p.x !== n.x || p.y !== n.y) ? { ...n, x: p.x, y: p.y } : n;
  });
  const touched = new Set(Object.keys(positions));
  const nextConnectors = stage.connectors.map((c) => {
    if (!touched.has(c.sourceId) && !touched.has(c.targetId)) return c;
    if (!all.has(c.sourceId) || !all.has(c.targetId)) return c;
    const both = touched.has(c.sourceId) && touched.has(c.targetId) && c.sourceId !== c.targetId;
    const source = all.get(c.sourceId)!;
    const outcomes = outcomesOf(source);
    const outcome = outcomes.length > 1 ? outcomeOfConnector(c, source) : undefined;
    const outcomeIndex = outcome ? outcomes.indexOf(outcome) : -1;
    const sides = both
      ? outcomeIndex >= 0
        ? branchSidesFor(dir, rectOf(c.sourceId), rectOf(c.targetId), back.has(c.id), outcomeIndex)
        : sidesFor(dir, rectOf(c.sourceId), rectOf(c.targetId), back.has(c.id))
      : {};
    const next: S2PStageConnector = { ...c, ...sides };
    delete next.bends;
    return next;
  });
  return { stage: { ...stage, nodes: nextNodes, connectors: nextConnectors }, moved };
}

/**
 * dagre honours the constraints within a rank; when branches land in different ranks or the
 * ordering still crossed them, swap the two branch boxes across so "Yes" reads first.
 */
function enforceBranchOrder(
  laid: Record<string, Rect>,
  bySource: Map<string, S2PStageConnector[]>,
  all: Map<string, S2PStageNode>,
  dir: ArrangeDirection
): void {
  const cross = (r: Rect) => (dir === 'LR' ? r.y + r.h / 2 : r.x + r.w / 2);
  for (const [src, list] of bySource) {
    const source = all.get(src);
    if (!source || outcomesOf(source).length < 2) continue;
    const sorted = [...list].sort((a, b) => branchRank(a, source) - branchRank(b, source));
    const yes = laid[sorted[0]?.targetId];
    const no = laid[sorted[1]?.targetId];
    if (!yes || !no || sorted[0].targetId === sorted[1].targetId) continue;
    if (cross(yes) > cross(no)) {
      if (dir === 'LR') {
        const yesC = no.y + no.h / 2;
        const noC = yes.y + yes.h / 2;
        yes.y = yesC - yes.h / 2;
        no.y = noC - no.h / 2;
      } else {
        const yesC = no.x + no.w / 2;
        const noC = yes.x + yes.w / 2;
        yes.x = yesC - yes.w / 2;
        no.x = noC - no.w / 2;
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Align and space evenly
// ---------------------------------------------------------------------------------------------

export type AlignMode = 'left' | 'centre' | 'right' | 'top' | 'middle' | 'bottom';
export type SpaceAxis = 'across' | 'down';

export const ALIGN_LABELS: Record<AlignMode, string> = {
  left: 'Left',
  centre: 'Centre',
  right: 'Right',
  top: 'Top',
  middle: 'Middle',
  bottom: 'Bottom',
};

/** New top-left corners that line the boxes up on the selection's edge or centre line. */
export function alignRects(rects: Record<string, Rect>, mode: AlignMode): Record<string, { x: number; y: number }> {
  const list = Object.entries(rects);
  if (list.length < 2) return {};
  const b = bounds(list.map(([, r]) => r));
  const out: Record<string, { x: number; y: number }> = {};
  for (const [id, r] of list) {
    let { x, y } = r;
    if (mode === 'left') x = b.x;
    else if (mode === 'right') x = b.x + b.w - r.w;
    else if (mode === 'centre') x = b.x + b.w / 2 - r.w / 2;
    else if (mode === 'top') y = b.y;
    else if (mode === 'bottom') y = b.y + b.h - r.h;
    else y = b.y + b.h / 2 - r.h / 2;
    out[id] = { x: Math.round(x), y: Math.round(y) };
  }
  return out;
}

/**
 * Equal gaps between the boxes, in their current order along the axis. The first and last keep
 * their place. When the boxes overlap along the axis, they are spread with the arrange gap.
 */
export function spaceRects(rects: Record<string, Rect>, axis: SpaceAxis): Record<string, { x: number; y: number }> {
  const list = Object.entries(rects);
  if (list.length < 3) return {};
  const pos = (r: Rect) => (axis === 'across' ? r.x : r.y);
  const len = (r: Rect) => (axis === 'across' ? r.w : r.h);
  list.sort((a, b) => pos(a[1]) - pos(b[1]) || a[0].localeCompare(b[0]));
  const first = list[0][1];
  const last = list[list.length - 1][1];
  const total = list.reduce((s, [, r]) => s + len(r), 0);
  let gap = (pos(last) + len(last) - pos(first) - total) / (list.length - 1);
  if (gap < 0) gap = axis === 'across' ? ARRANGE_GAP_ACROSS : ARRANGE_GAP_DOWN;
  const out: Record<string, { x: number; y: number }> = {};
  let at = pos(first);
  for (const [id, r] of list) {
    out[id] = axis === 'across' ? { x: Math.round(at), y: r.y } : { x: r.x, y: Math.round(at) };
    at += len(r) + gap;
  }
  return out;
}
