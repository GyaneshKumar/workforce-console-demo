import type { ReactFlowInstance } from '@xyflow/react';
import type { EditorStore } from './editorStore';
import type { BoxNode, ConnectorEdge } from './flowMapping';
import { nodeRect } from './flowMapping';
import { OBJECT_REFUSED_EVENT, type FlowObjectItem, type ObjectRefusedDetail } from './objectTypes';
import { GAP_ACROSS, snapToGrid } from './boxGeometry';
import { freeOffsetFor, notePlaced, rectsAt, stageBoxRect } from './freeSlot';
import { addNodes, connect, createBlankNode, insertOnConnector } from './stageOps';
import { labelRoom, makeRoom, placeAfter, snapOntoConnector } from './makeRoom';
import type { Rect } from './alignmentGuides';
import type { S2PStageConnector, S2PStageNode, S2PStageWorkflow } from '../../../data/s2pStageWorkflows';

/**
 * FE-02: placing an object from "Objects" on the canvas. Each is one undo step, a ready-made group
 * included (its boxes and connectors land together). A refused drop changes nothing and says why.
 */

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

function refuse(message: string): void {
  window.dispatchEvent(new CustomEvent<ObjectRefusedDetail>(OBJECT_REFUSED_EVENT, { detail: { message } }));
}

/** The boxes and connectors an object makes at a point, or null (and the reason shown) when refused. */
function make(item: FlowObjectItem, stage: S2PStageWorkflow, at: { x: number; y: number }): { nodes: S2PStageNode[]; connectors: S2PStageConnector[] } | null {
  if (item.disabled) {
    if (item.disabledReason) refuse(item.disabledReason);
    return null;
  }
  if (!item.create) {
    return { nodes: [createBlankNode(item.kind, stage, at.x, at.y, { ...item.preset, objectId: item.id })], connectors: [] };
  }
  const created = item.create(stage, at);
  if (created.refused || created.nodes.length === 0) {
    refuse(created.refused ?? 'This object cannot be added here.');
    return null;
  }
  return created;
}

/** The first box of a ready-made group: the one no connector of the group leads into. */
function entryNode(made: { nodes: S2PStageNode[]; connectors: S2PStageConnector[] }): S2PStageNode {
  const targets = new Set(made.connectors.map((c) => c.targetId));
  return made.nodes.find((n) => !targets.has(n.id) && !n.attachedTo) ?? made.nodes[0];
}

/** Drop: the box lands where it was shown, selected, title in edit mode; on a connector it is wired in. */
export function dropObject(
  editor: EditorStore,
  item: FlowObjectItem,
  topLeft: { x: number; y: number },
  edgeId: string | null,
  snap: boolean,
  /** The dragged box's size as shown: its centre is the drop point. */
  shownSize?: { w: number; h: number }
): void {
  const stage = editor.getState().stage;
  const x = snap ? snapToGrid(topLeft.x) : Math.round(topLeft.x);
  const y = snap ? snapToGrid(topLeft.y) : Math.round(topLeft.y);
  let made = make(item, stage, { x, y });
  if (!made) return;
  if (made.nodes.length > 1) {
    // A ready-made group never lands on a box: it moves to the nearest free slot (freeSlot.ts).
    const free = freeOffsetFor(made.nodes.map(stageBoxRect), stage);
    if (free.dx || free.dy) made = make(item, stage, { x: x + free.dx, y: y + free.dy }) ?? made;
    const group = made;
    // A ready-made group: every box and connector in one step, all selected.
    const label = `add ${lowerFirst(item.name)}`;
    editor.apply(label, (s) => addNodes(s, group.nodes, group.connectors), {
      select: { nodeIds: group.nodes.map((n) => n.id), connectorIds: group.connectors.map((c) => c.id) },
      animateMs: 120,
      coalesce: notePlaced(label, group.nodes.map((n) => n.id)),
    });
    return;
  }
  const node = made.nodes[0];
  const select = { nodeIds: [node.id], connectorIds: [] };
  const conn = edgeId ? stage.connectors.find((c) => c.id === edgeId) : undefined;
  if (edgeId && conn) {
    // Fix round 3: at the drop point, snapped onto the line; the boxes downstream make room.
    const est = stageBoxRect(node);
    const size = { w: shownSize?.w ?? est.w, h: shownSize?.h ?? est.h };
    const drop = { x: topLeft.x + size.w / 2, y: topLeft.y + size.h / 2 };
    // Before it is drawn, the new box is as tall as it was shown while dragged.
    const rectOf = (n: S2PStageNode) => (n.id === node.id ? { x: n.x, y: n.y, w: size.w, h: size.h } : stageBoxRect(n));
    const at = snapOntoConnector(stage, edgeId, drop, size, rectOf);
    const placed = { ...node, x: at.x, y: at.y };
    const result = insertOnConnector(stage, edgeId, placed);
    // The connector's label stays on the first half, between the source and the new box: room for it.
    const room = makeRoom(result.stage, { newId: node.id, fromId: conn.sourceId, toId: conn.targetId, clearOfSource: true, sourceGap: labelRoom(conn.label) }, rectOf);
    const label = `insert ${lowerFirst(item.name)}`;
    const onLine = { x: at.x + size.w / 2, y: at.y + size.h / 2 };
    editor.apply(label, () => room.stage, {
      select,
      editTitle: node.id,
      animateMs: 120,
      coalesce: notePlaced(label, [node.id], room.fellBack ? undefined : { fromId: conn.sourceId, toId: conn.targetId, at: onLine, sourceGap: labelRoom(conn.label) }),
    });
    return;
  }
  editor.apply(`add ${lowerFirst(item.name)}`, (s) => addNodes(s, [node]), { select, editTitle: node.id });
}

/**
 * Click or Enter on an object: to the right of the selected box, connected from it; with nothing
 * (or several) selected, at the centre of the view.
 */
export function addObjectByClick(
  editor: EditorStore,
  rf: ReactFlowInstance<BoxNode, ConnectorEdge>,
  item: FlowObjectItem,
  canvas: HTMLElement | null,
  snap: boolean
): void {
  const { stage, selection, defaultRouting } = editor.getState();
  const probeMade = make(item, stage, { x: 0, y: 0 });
  if (!probeMade) return;
  // The object's own layout at (0, 0): one box, or a ready-made group kept together.
  const probeRects = rectsAt(probeMade.nodes, { x: 0, y: 0 });
  const groupW = Math.max(...probeRects.map((r) => r.x + r.w));
  const groupH = Math.max(...probeRects.map((r) => r.y + r.h));
  const probeOrigin = { x: Math.min(...probeMade.nodes.map((n) => n.x)), y: Math.min(...probeMade.nodes.map((n) => n.y)) };
  const entryProbe = probeMade.nodes.length > 1 ? entryNode(probeMade) : probeMade.nodes[0];
  const entryRect = stageBoxRect(entryProbe);
  const anchorId = selection.nodeIds.length === 1 ? selection.nodeIds[0] : null;
  const anchor = anchorId ? rf.getNode(anchorId) : undefined;
  // Where the group's top-left corner should go: its first box right of the selected box, level
  // with it; with nothing (or several) selected, the group centred in the view.
  let wanted: { x: number; y: number };
  if (anchor) {
    const a = nodeRect(anchor);
    const entryTop = entryRect.y - probeOrigin.y;
    wanted = { x: a.x + a.w + GAP_ACROSS - (entryRect.x - probeOrigin.x), y: a.y + (a.h - entryRect.h) / 2 - entryTop };
  } else {
    const box = canvas?.getBoundingClientRect();
    const centre = box
      ? rf.screenToFlowPosition({ x: box.left + box.width / 2, y: box.top + box.height / 2 })
      : { x: 200, y: 120 };
    wanted = { x: centre.x - groupW / 2, y: centre.y - groupH / 2 };
  }
  // One box after the selected box goes right of it; when that is between the selected box and
  // the box it leads to, those boxes make room (makeRoom.ts, fix round 3). Otherwise (a group,
  // nothing selected) the nearest free slot, 48 px clear of every box (freeSlot.ts).
  const single = probeMade.nodes.length === 1 && Boolean(anchorId);
  const free = single ? { dx: 0, dy: 0 } : freeOffsetFor(rectsAt(probeMade.nodes, wanted), stage);
  const topLeft = { x: wanted.x + free.dx, y: wanted.y + free.dy };
  const x = (snap ? snapToGrid(topLeft.x) : Math.round(topLeft.x)) - probeOrigin.x;
  const y = (snap ? snapToGrid(topLeft.y) : Math.round(topLeft.y)) - probeOrigin.y;
  const made = make(item, stage, { x, y });
  if (!made) return;
  const node = made.nodes.length > 1 ? entryNode(made) : made.nodes[0];
  let next = addNodes(stage, made.nodes, made.connectors);
  if (anchorId) {
    next = connect(next, { sourceId: anchorId, targetId: node.id, routing: defaultRouting }).stage;
  }
  const room = single && anchorId ? placeAfter(next, node.id, anchorId) : null;
  if (room) next = room.stage;
  const label = `add ${lowerFirst(item.name)}`;
  editor.apply(label, () => next, {
    coalesce: notePlaced(
      label,
      made.nodes.map((n) => n.id),
      room && anchorId && room.pushed.length ? { fromId: anchorId } : undefined
    ),
    select:
      made.nodes.length > 1
        ? { nodeIds: made.nodes.map((n) => n.id), connectorIds: made.connectors.map((c) => c.id) }
        : { nodeIds: [node.id], connectorIds: [] },
    editTitle: made.nodes.length > 1 ? undefined : node.id,
    animateMs: 120,
  });
  // FlowCanvas pans gently to the new boxes once they are measured and settled.
}
