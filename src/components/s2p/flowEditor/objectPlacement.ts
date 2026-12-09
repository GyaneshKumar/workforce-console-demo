import type { ReactFlowInstance } from '@xyflow/react';
import type { EditorStore } from './editorStore';
import type { BoxNode, ConnectorEdge } from './flowMapping';
import { nodeRect } from './flowMapping';
import type { FlowObjectItem } from './objectTypes';
import { BOX_ESTIMATED_H, GAP_ACROSS, boxWidth, snapToGrid } from './boxGeometry';
import { addNodes, connect, createBlankNode, insertOnConnector } from './stageOps';
import type { Rect } from './alignmentGuides';

/** FE-02: placing an object from "Objects" on the canvas. Each is one undo step. */

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** Drop: the box lands where it was shown, selected, title in edit mode; on a connector it is wired in. */
export function dropObject(
  editor: EditorStore,
  item: FlowObjectItem,
  topLeft: { x: number; y: number },
  edgeId: string | null,
  snap: boolean
): void {
  if (item.disabled) return;
  const stage = editor.getState().stage;
  const x = snap ? snapToGrid(topLeft.x) : Math.round(topLeft.x);
  const y = snap ? snapToGrid(topLeft.y) : Math.round(topLeft.y);
  const node = createBlankNode(item.kind, stage, x, y, { ...item.preset, objectId: item.id });
  const select = { nodeIds: [node.id], connectorIds: [] };
  if (edgeId) {
    const result = insertOnConnector(stage, edgeId, node);
    editor.apply(`insert ${lowerFirst(item.name)}`, () => result.stage, { select, editTitle: node.id });
    return;
  }
  editor.apply(`add ${lowerFirst(item.name)}`, (s) => addNodes(s, [node]), { select, editTitle: node.id });
}

function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/** Moves a spot down until it does not cover another box. */
function freeSpot(spot: Rect, others: Rect[]): Rect {
  const r = { ...spot };
  for (let i = 0; i < 24 && others.some((o) => overlaps(r, o)); i += 1) r.y += 48;
  return r;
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
  if (item.disabled) return;
  const { stage, selection, defaultRouting } = editor.getState();
  const probe = createBlankNode(item.kind, stage, 0, 0, { ...item.preset, objectId: item.id });
  const w = boxWidth(probe);
  const others = rf.getNodes().filter((n) => !n.id.startsWith('ghost:')).map(nodeRect);
  const anchorId = selection.nodeIds.length === 1 ? selection.nodeIds[0] : null;
  const anchor = anchorId ? rf.getNode(anchorId) : undefined;
  let spot: Rect;
  if (anchor) {
    const a = nodeRect(anchor);
    spot = { x: a.x + a.w + GAP_ACROSS, y: a.y + (a.h - BOX_ESTIMATED_H) / 2, w, h: BOX_ESTIMATED_H };
  } else {
    const box = canvas?.getBoundingClientRect();
    const centre = box
      ? rf.screenToFlowPosition({ x: box.left + box.width / 2, y: box.top + box.height / 2 })
      : { x: 200, y: 120 };
    spot = { x: centre.x - w / 2, y: centre.y - BOX_ESTIMATED_H / 2, w, h: BOX_ESTIMATED_H };
  }
  spot = freeSpot(spot, others);
  const x = snap ? snapToGrid(spot.x) : Math.round(spot.x);
  const y = snap ? snapToGrid(spot.y) : Math.round(spot.y);
  const node = { ...probe, x, y };
  let next = addNodes(stage, [node]);
  if (anchorId) {
    next = connect(next, { sourceId: anchorId, targetId: node.id, routing: defaultRouting }).stage;
  }
  editor.apply(`add ${lowerFirst(item.name)}`, () => next, {
    select: { nodeIds: [node.id], connectorIds: [] },
    editTitle: node.id,
    animateMs: 120,
  });
  // Bring the new box into view if it landed outside it.
  window.requestAnimationFrame(() => {
    const vp = rf.getViewport();
    const el = canvas?.getBoundingClientRect();
    if (!el) return;
    const sx = x * vp.zoom + vp.x;
    const sy = y * vp.zoom + vp.y;
    if (sx < 0 || sy < 0 || sx + w * vp.zoom > el.width || sy + BOX_ESTIMATED_H * vp.zoom > el.height) {
      rf.setCenter(x + w / 2, y + BOX_ESTIMATED_H / 2, { zoom: vp.zoom, duration: 240 });
    }
  });
}
