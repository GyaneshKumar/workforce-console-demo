import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useReactFlow, useStore } from '@xyflow/react';
import type { S2PStageWorkflow } from '../../../data/s2pStageWorkflows';
import { alignToNeighbours, GUIDE_THRESHOLD_PX, type Guide } from './alignmentGuides';
import { boxWidth } from './boxGeometry';
import { FlowBoxVisual } from './FlowBoxVisual';
import { nodeRect, type BoxNode, type ConnectorEdge } from './flowMapping';
import type { FlowObjectItem } from './objectTypes';
import { createBlankNode } from './stageOps';
import { pickInsertTarget, readInsertTargets, type InsertTarget, type ScreenRect } from './insertHit';

/**
 * FE-02: drag an object from "Objects" with pointer events (not the browser's drag and drop).
 * The real box, at the canvas's zoom, sits under the pointer from the first pixel; over the
 * canvas it shows alignment guides; with the box's centre in a 16 px corridor along a connector
 * (its label and arrowhead included) the connector highlights with "Insert here"; anywhere else
 * it fades and dropping does nothing. Escape cancels.
 */

export interface ObjectDragView {
  item: FlowObjectItem;
  overCanvas: boolean;
  edgeId: string | null;
  guides: Guide[];
}

interface Options {
  canvasRef: React.RefObject<HTMLDivElement | null>;
  getStage: () => S2PStageWorkflow;
  onDrop: (
    item: FlowObjectItem,
    topLeft: { x: number; y: number },
    edgeId: string | null,
    altKey: boolean,
    /** The dragged box's size as shown (canvas units): its centre is the drop point. */
    size?: { w: number; h: number }
  ) => void;
}

const DRAG_START_PX = 4;

export function useObjectDrag({ canvasRef, getStage, onDrop }: Options) {
  const rf = useReactFlow<BoxNode, ConnectorEdge>();
  const [view, setView] = useState<ObjectDragView | null>(null);
  const viewRef = useRef<ObjectDragView | null>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const held = useRef({ dx: 0, dy: 0 });
  const previewRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  /** True right after a drag, so the click that follows pointerup does not add a second box. */
  const suppressClick = useRef(false);
  /** The connectors' drawn paths in screen pixels, read again when the view or the edges change. */
  const insertCache = useRef<{ key: string; targets: InsertTarget[]; labels: ScreenRect[] } | null>(null);

  const publish = (next: ObjectDragView | null) => {
    const prev = viewRef.current;
    const same =
      prev &&
      next &&
      prev.item === next.item &&
      prev.overCanvas === next.overCanvas &&
      prev.edgeId === next.edgeId &&
      JSON.stringify(prev.guides) === JSON.stringify(next.guides);
    if (same || (!prev && !next)) return;
    viewRef.current = next;
    setView(next);
  };

  const placePreview = () => {
    const el = previewRef.current;
    if (!el) return;
    const zoom = rf.getZoom();
    el.style.transform = `translate3d(${pointer.current.x + held.current.dx * zoom}px, ${pointer.current.y + held.current.dy * zoom}px, 0)`;
  };

  /** Where the box would land: its top-left in canvas units, before snapping. */
  const landing = (altKey: boolean) => {
    const inner = innerRef.current;
    const w = inner?.offsetWidth ?? 216;
    const h = inner?.offsetHeight ?? 88;
    const p = rf.screenToFlowPosition(pointer.current);
    const rect = { x: p.x - w / 2, y: p.y - h / 2, w, h };
    return { rect, altKey };
  };

  const evaluate = (item: FlowObjectItem, altKey: boolean) => {
    const { x, y } = pointer.current;
    const hit = document.elementFromPoint(x, y);
    const canvas = canvasRef.current;
    const overCanvas = Boolean(canvas && hit && canvas.contains(hit) && !hit.closest('.react-flow__node-toolbar'));
    // The preview is centred on the pointer, so the pointer is the dragged box's centre.
    // Over a box itself (not one of its side dots, which sit where a connector arrives) nothing is inserted.
    const overBox = Boolean(
      canvas &&
        Array.from(canvas.querySelectorAll<HTMLElement>('.react-flow__node')).some((el) => {
          const r = el.getBoundingClientRect();
          return x > r.left && x < r.right && y > r.top && y < r.bottom;
        })
    );
    const edgeId = overCanvas && canvas && !overBox ? insertTargetAt(canvas, { x, y }) : null;
    let guides: Guide[] = [];
    held.current = { dx: 0, dy: 0 };
    if (overCanvas && !edgeId && !altKey) {
      const { rect } = landing(altKey);
      const others = rf.getNodes().filter((n) => !n.id.startsWith('ghost:')).map(nodeRect);
      const res = alignToNeighbours(rect, others, GUIDE_THRESHOLD_PX / rf.getZoom());
      held.current = { dx: res.dx, dy: res.dy };
      guides = res.guides;
    }
    placePreview();
    publish({ item, overCanvas, edgeId, guides });
  };

  const insertTargetAt = (canvas: HTMLElement, centre: { x: number; y: number }): string | null => {
    const vp = rf.getViewport();
    const r = canvas.getBoundingClientRect();
    const key = `${vp.x}|${vp.y}|${vp.zoom}|${r.left}|${r.top}|${rf.getEdges().map((e) => e.id).join(',')}`;
    if (insertCache.current?.key !== key) insertCache.current = { key, ...readInsertTargets(canvas) };
    return pickInsertTarget(centre, insertCache.current.targets, insertCache.current.labels);
  };

  const end = () => {
    insertCache.current = null;
    cleanupRef.current?.();
    cleanupRef.current = null;
    document.body.classList.remove('fe-dragging-object');
    publish(null);
  };

  // Unmounting mid-drag removes the window listeners.
  useEffect(() => () => end(), []);

  const onItemPointerDown = useCallback(
    (item: FlowObjectItem, e: React.PointerEvent) => {
      if (e.button !== 0 || item.disabled) return;
      const startX = e.clientX;
      const startY = e.clientY;
      let active = false;
      suppressClick.current = false;

      const move = (ev: PointerEvent) => {
        pointer.current = { x: ev.clientX, y: ev.clientY };
        if (!active) {
          if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < DRAG_START_PX) return;
          active = true;
          suppressClick.current = true;
          document.body.classList.add('fe-dragging-object');
          window.getSelection()?.removeAllRanges();
        }
        ev.preventDefault();
        evaluate(item, ev.altKey);
      };
      const up = (ev: PointerEvent) => {
        if (active) {
          pointer.current = { x: ev.clientX, y: ev.clientY };
          evaluate(item, ev.altKey);
          const v = viewRef.current;
          if (v?.overCanvas) {
            const { rect } = landing(ev.altKey);
            onDrop(item, { x: rect.x + held.current.dx, y: rect.y + held.current.dy }, v.edgeId, ev.altKey, { w: rect.w, h: rect.h });
          }
          // The click event that follows this pointerup must not add the object again.
          window.setTimeout(() => {
            suppressClick.current = false;
          }, 0);
        }
        end();
      };
      const key = (ev: KeyboardEvent) => {
        if (ev.key === 'Escape' && active) {
          ev.preventDefault();
          ev.stopPropagation();
          window.setTimeout(() => {
            suppressClick.current = false;
          }, 0);
          end();
        }
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', end);
      window.addEventListener('keydown', key, true);
      cleanupRef.current = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', end);
        window.removeEventListener('keydown', key, true);
      };
    },
    // evaluate, landing and end read refs only.
    [onDrop]
  );

  const preview = view ? (
    <ObjectDragPreview
      item={view.item}
      getStage={getStage}
      faded={!view.overCanvas}
      insert={Boolean(view.edgeId)}
      previewRef={previewRef}
      innerRef={innerRef}
      initial={pointer.current}
    />
  ) : null;

  return { view, onItemPointerDown, preview, suppressClick };
}

const ObjectDragPreview: React.FC<{
  item: FlowObjectItem;
  getStage: () => S2PStageWorkflow;
  faded: boolean;
  insert: boolean;
  previewRef: React.MutableRefObject<HTMLDivElement | null>;
  innerRef: React.MutableRefObject<HTMLDivElement | null>;
  initial: { x: number; y: number };
}> = ({ item, getStage, faded, insert, previewRef, innerRef, initial }) => {
  const zoom = useStore((s) => s.transform[2]);
  // The box as it will be created: same kind defaults and preset, so what lands is what was dragged.
  const node = useMemo(
    () => createBlankNode(item.kind, getStage(), 0, 0, { ...item.preset, objectId: item.id }),
    [item, getStage]
  );
  return createPortal(
    <div
      ref={previewRef}
      className={`fe-drag-preview ${faded ? 'is-faded' : ''} ${insert ? 'is-inserting' : ''}`}
      style={{ transform: `translate3d(${initial.x}px, ${initial.y}px, 0)` }}
      aria-hidden="true"
    >
      <div ref={innerRef} className="fe-drag-preview-inner" style={{ width: boxWidth(node), transform: `translate(-50%, -50%) scale(${zoom})` }}>
        <FlowBoxVisual node={node} preview selected />
      </div>
      {insert && <div className="fe-drag-preview-caption">Insert here</div>}
    </div>,
    document.body
  );
};
