import React, { memo, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  ViewportPortal,
  useInternalNode,
  useReactFlow,
  useStore,
  type EdgeProps,
  type InternalNode,
} from '@xyflow/react';
import { outcomeOfConnector } from '../../../data/flowObjects';
import { CONNECT_MESSAGES } from '../../../data/flowConnectionRules';
import type { S2PStageConnector } from '../../../data/s2pStageWorkflows';
import { EMPTY_SELECTION, useEditorState } from './editorStore';
import { useCanvasInsetRight, useFlowEditorContext } from './editorContext';
import { GHOST_PREFIX, type BoxNode, type ConnectorEdge } from './flowMapping';
import {
  alignBend,
  clampLabelAt,
  connectorGeometry,
  LABEL_ARROW_GAP,
  LABEL_BOX_GAP,
  fractionNearest,
  labelRect,
  midHandleClearOf,
  OPPOSITE_SIDE,
  arrivalSideToward,
  pointAtFraction,
  sidePoint,
  snapTarget,
  type Box,
  type Pt,
  type ShapedBox,
  type Side,
} from './connectorPath';
import { boxShape } from './boxGeometry';
import {
  connectVerdicts,
  insertBend,
  moveBend,
  reattachConnector,
  removeBend,
  setBends,
  setConnectorLabel,
  setLabelAt,
  sideSlot,
  straighten,
} from './connectorOps';
import { useConnectorUi, useConnectorUiState } from './connectorUi';
import { deleteObjects } from './stageOps';
import { useFlowChecksValue } from './flowChecksContext';
import { FlowUiContext } from './arrangeActions';
import './flowConnectors.css';

export const ARROW_MARKER_ID = 'fe-arrow';
export const ARROW_MARKER_ACTIVE_ID = 'fe-arrow-active';
export const ARROW_MARKER_MUTED_ID = 'fe-arrow-muted';

/** Pixels on screen a press must travel before it counts as a drag. */
const DRAG_PX = 3;
/** Within this many screen pixels a dragged bend lines up with its neighbours. */
const BEND_ALIGN_PX = 6;

/** A box's rectangle in canvas units, from React Flow's measured node. */
export function internalBox(n: Pick<InternalNode, 'internals' | 'measured' | 'width' | 'height'>): Box {
  return {
    x: n.internals.positionAbsolute.x,
    y: n.internals.positionAbsolute.y,
    w: n.measured?.width ?? n.width ?? 216,
    h: n.measured?.height ?? n.height ?? 88,
  };
}

/** A box's rectangle with the outline it is drawn with (pointed Decision, pill Start and End). */
export function shapedBox(n: InternalNode | undefined): ShapedBox | undefined {
  if (!n) return undefined;
  const data = n.data as Partial<BoxNode['data']> | undefined;
  return { ...internalBox(n), shape: data?.node ? boxShape(data.node) : 'rect' };
}

/** Within this many screen pixels of a box that can take it, a connector end snaps to that box. */
export const SNAP_PX = 24;

/** Every box on the canvas with its rectangle, for "finish anywhere on a box". */
export function canvasBoxes(getInternal: (id: string) => InternalNode | undefined, ids: readonly string[]): { id: string; box: Box }[] {
  const out: { id: string; box: Box }[] = [];
  for (const id of ids) {
    if (id.startsWith(GHOST_PREFIX)) continue;
    const n = getInternal(id);
    if (n) out.push({ id, box: internalBox(n) });
  }
  return out;
}

/**
 * The box (and side) a connector end being drawn or re-attached at `p` would attach to: the box
 * under the pointer, or the nearest box that can take it within 24 px on screen (FE-03 snapping).
 * The box it is drawn from is left out.
 */
export function findEndTarget(
  getInternal: (id: string) => InternalNode | undefined,
  ids: readonly string[],
  p: Pt,
  opts: { fixedId: string; from: Pt | null; zoom: number; accept: (id: string) => boolean }
): { id: string; box: ShapedBox; side: Side; inside: boolean } | null {
  const boxes = canvasBoxes(getInternal, ids)
    .filter((b) => b.id !== opts.fixedId)
    .map((b) => ({ id: b.id, box: shapedBox(getInternal(b.id)) ?? b.box }));
  const hit = snapTarget(boxes, p, opts.from, { pad: 4 / opts.zoom, radius: SNAP_PX / opts.zoom, accept: opts.accept });
  return hit ? { id: hit.item.id, box: hit.item.box, side: hit.side, inside: hit.inside } : null;
}

type EndDrag = { which: 'source' | 'target'; p: Pt; snap: { id: string; box: ShapedBox; side: Side } | null };
interface Live {
  bends?: Pt[];
  end?: EndDrag;
  labelAt?: number;
}

/**
 * A connector (FE-03): 1.5 px line in the edge colour, 2 px cobalt when selected or hovered,
 * arrowhead at the target, dashed for a "goes back" connector, a 12 px invisible hit area.
 * Selected, it shows a dot at each end (drag to re-attach), a handle at the middle of each stretch
 * (drag to add a bend point), its bend points (drag to move, double-click to remove), and a small
 * bar with "Label", "Straighten" and "Delete". Double-click the line to type its label on it; drag
 * the label along the line. Every gesture is one undo step, written when the pointer is released.
 */
function FlowConnectorEdgeComponent({
  id,
  source,
  target,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  selected,
  data,
}: EdgeProps<ConnectorEdge>) {
  const { editor } = useFlowEditorContext();
  const ui = useConnectorUi();
  const flowUi = useContext(FlowUiContext);
  const rf = useReactFlow<BoxNode, ConnectorEdge>();
  const sourceNode = useInternalNode<BoxNode>(source);
  const targetNode = useInternalNode<BoxNode>(target);
  const zoom = useStore((s) => s.transform[2]);
  const onlyThisSelected = useStore((s) => {
    let edges = 0;
    for (const e of s.edges) if (e.selected) edges += 1;
    let nodes = 0;
    for (const n of s.nodes) if (n.selected) nodes += 1;
    return edges === 1 && nodes === 0;
  });
  const editingLabel = useConnectorUiState((s) => s.editingLabelId === id);
  const [live, setLive] = useState<Live | null>(null);
  const [hovered, setHovered] = useState(false);

  const connector = data?.connector;
  const routing = data?.routing ?? 'curved';
  const bends = useMemo(() => live?.bends ?? connector?.bends ?? [], [live?.bends, connector?.bends]);

  // Where the two ends are: on the middle of their sides (several on one side fan out), or
  // following the pointer while re-attached. Taken from the boxes themselves, so the line ends
  // exactly on the box edge.
  const slots = useEditorState(editor, (st) => slotKey(st.stage, id));
  const [sourceSlot, sourceCount, targetSlot, targetCount] = slots.split('|').map(Number);
  const sourceShaped = shapedBox(sourceNode);
  const targetShaped = shapedBox(targetNode);
  let sSide = sourcePosition as Side;
  let tSide: Side | null = targetPosition as Side;
  let s: Pt = slotted(sourceShaped ? sidePoint(sourceShaped, sSide) : { x: sourceX, y: sourceY }, sSide, sourceSlot, sourceCount, sourceShaped ?? null);
  let t: Pt = slotted(targetShaped ? sidePoint(targetShaped, tSide) : { x: targetX, y: targetY }, tSide, targetSlot, targetCount, targetShaped ?? null);
  let sBox: ShapedBox | undefined = sourceShaped;
  let tBox: ShapedBox | undefined = targetShaped;
  const end = live?.end;
  if (end?.which === 'target') {
    if (end.snap) {
      t = sidePoint(end.snap.box, end.snap.side);
      tSide = end.snap.side;
      tBox = end.snap.box;
    } else {
      t = end.p;
      tSide = null;
      tBox = undefined;
    }
  } else if (end?.which === 'source') {
    if (end.snap) {
      s = sidePoint(end.snap.box, end.snap.side);
      sSide = end.snap.side;
      sBox = end.snap.box;
    } else {
      s = end.p;
      sSide = OPPOSITE_SIDE[arrivalSideToward(end.p, t)];
      sBox = undefined;
    }
  }
  const avoid: Box[] = [];
  const labelGaps: number[] = [];
  if (sBox) {
    avoid.push(sBox);
    labelGaps.push(LABEL_BOX_GAP);
  }
  if (tBox && source !== target) {
    avoid.push(tBox);
    labelGaps.push(LABEL_ARROW_GAP);
  }
  const boxKey = (b: ShapedBox | undefined) => (b ? `${b.x},${b.y},${b.w},${b.h},${b.shape}` : '');

  // Other boxes near the line: a right-angled line goes round them, a curved one bows away.
  const corridor = boundsOf([s, t, ...bends]);
  const obstacleKey = useStore((st) => {
    const out: string[] = [];
    const pad = 40;
    st.nodeLookup.forEach((n) => {
      if (n.id === source || n.id === target || n.id === end?.snap?.id || n.id.startsWith(GHOST_PREFIX)) return;
      const b = internalBox(n);
      if (b.x > corridor.x + corridor.w + pad || b.x + b.w < corridor.x - pad || b.y > corridor.y + corridor.h + pad || b.y + b.h < corridor.y - pad) return;
      out.push(`${Math.round(b.x)},${Math.round(b.y)},${Math.round(b.w)},${Math.round(b.h)}`);
    });
    return out.join('|');
  });
  const obstacles = useMemo<Box[]>(
    () =>
      obstacleKey
        ? obstacleKey.split('|').map((r) => {
            const [x, y, w, h] = r.split(',').map(Number);
            return { x, y, w, h };
          })
        : [],
    [obstacleKey]
  );

  const geo = useMemo(
    () =>
      connectorGeometry({
        source: s,
        sourceSide: sSide,
        target: t,
        targetSide: tSide,
        routing,
        bends,
        avoid,
        obstacles,
        sourceBox: sBox,
        targetBox: tSide ? tBox : undefined,
      }),
    // The points and boxes are rebuilt each render from these numbers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [s.x, s.y, sSide, t.x, t.y, tSide, routing, bends, avoid.map((b) => `${b.x},${b.y},${b.w},${b.h}`).join('|'), obstacles, boxKey(sBox), boxKey(tBox)]
  );
  const geoRef = useRef(geo);
  geoRef.current = geo;
  const ends = useRef({ s: geo.start, t: geo.end });
  ends.current = { s: geo.start, t: geo.end };

  // The label: measured, kept 11 px on screen down to 75% (lead review: legible at 75%), and
  // never under its own boxes (it stays on the visible part of the line).
  const inv = 1 / zoom;
  const hasLabel = Boolean(connector?.label);
  const labelScale = Math.min(LABEL_MAX_SCALE, Math.max(1, LABEL_MIN_SCREEN_PX / (LABEL_FONT_PX * zoom)));
  const labelRef = useRef<HTMLDivElement>(null);
  const [labelSize, setLabelSize] = useState<{ w: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const el = labelRef.current;
    if (!el) return;
    const measure = () =>
      setLabelSize((prev) => (prev && prev.w === el.offsetWidth && prev.h === el.offsetHeight ? prev : { w: el.offsetWidth, h: el.offsetHeight }));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [hasLabel, editingLabel]);
  const labelHalf = hasLabel || editingLabel
    ? {
        w: ((labelSize?.w ?? (connector?.label.length ?? 0) * 6.6 + 12) * labelScale) / 2,
        h: ((labelSize?.h ?? 20) * labelScale) / 2,
      }
    : { w: 0, h: 0 };
  const ownKey = `${avoid.map((b) => `${b.x},${b.y},${b.w},${b.h}`).join('|')}/${labelGaps.join(',')}`;
  const ownBoxes = useMemo(() => ({ boxes: avoid, gaps: labelGaps }), [ownKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const rawLabelAt = live?.labelAt ?? connector?.labelAt ?? 0.5;
  const labelAt = useMemo(
    () => (hasLabel ? clampLabelAt(geo.samples, rawLabelAt, labelHalf, ownBoxes.boxes, ownBoxes.gaps) : rawLabelAt),
    // labelHalf is rebuilt from these numbers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [geo, rawLabelAt, labelHalf.w, labelHalf.h, ownBoxes, hasLabel]
  );
  const labelAtRef = useRef({ half: labelHalf, boxes: ownBoxes });
  labelAtRef.current = { half: labelHalf, boxes: ownBoxes };
  const labelPoint = pointAtFraction(geo.samples, labelAt);
  const labelBox = hasLabel ? labelRect(labelPoint, labelHalf) : null;

  // "Things to fix" on a connector: the same small badge as a box, beside the line's middle (or its label).
  const checks = useFlowChecksValue();
  const issueLevel = checks?.result.connectorLevels[id];
  const issueMessages = checks?.result.connectorMessages?.[id] ?? [];
  const active = Boolean(selected || data?.insertTarget || live || hovered);
  const muted = Boolean(end && end.snap === null);
  const className = [
    'fe-edge-path',
    connector?.dashed ? 'is-dashed' : '',
    connector?.informs ? 'is-dotted' : '',
    active ? 'is-active' : '',
    data?.insertTarget ? 'is-insert-target' : '',
    live ? 'is-live' : '',
  ]
    .filter(Boolean)
    .join(' ');

  // Hover shows the bend handles too; leaving the line for a handle does not hide them.
  const hoverTimer = useRef<number | null>(null);
  const hoverOn = useCallback(() => {
    if (hoverTimer.current) window.clearTimeout(hoverTimer.current);
    hoverTimer.current = null;
    setHovered(true);
  }, []);
  const hoverOff = useCallback(() => {
    if (hoverTimer.current) window.clearTimeout(hoverTimer.current);
    hoverTimer.current = window.setTimeout(() => {
      hoverTimer.current = null;
      setHovered(false);
    }, 160);
  }, []);
  useEffect(
    () => () => {
      if (hoverTimer.current) window.clearTimeout(hoverTimer.current);
    },
    []
  );

  const toFlow = useCallback((e: { clientX: number; clientY: number }) => rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }), [rf]);
  const selectThis = useCallback(() => editor.select({ nodeIds: [], connectorIds: [id] }), [editor, id]);

  /** Runs a pointer gesture with window listeners; Escape cancels it. */
  const gesture = useCallback(
    (
      e: React.PointerEvent,
      handlers: { move: (ev: PointerEvent, dragging: boolean) => void; up: (ev: PointerEvent, dragged: boolean) => void; cancel?: () => void }
    ) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      e.preventDefault();
      const startX = e.clientX;
      const startY = e.clientY;
      let dragging = false;
      const move = (ev: PointerEvent) => {
        if (!dragging && Math.hypot(ev.clientX - startX, ev.clientY - startY) < DRAG_PX) return;
        dragging = true;
        handlers.move(ev, dragging);
      };
      const finish = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', cancel);
        window.removeEventListener('keydown', key, true);
        document.body.classList.remove('fe-connector-dragging');
      };
      const up = (ev: PointerEvent) => {
        finish();
        handlers.up(ev, dragging);
      };
      const cancel = () => {
        finish();
        handlers.cancel?.();
        setLive(null);
      };
      const key = (ev: KeyboardEvent) => {
        if (ev.key !== 'Escape') return;
        ev.preventDefault();
        ev.stopPropagation();
        cancel();
      };
      document.body.classList.add('fe-connector-dragging');
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', cancel);
      window.addEventListener('keydown', key, true);
    },
    []
  );

  // ---- Bend points ------------------------------------------------------------------------
  const startBend = (e: React.PointerEvent, mode: { insertAt: number } | { index: number }) => {
    if (!connector) return;
    const base = connector.bends ?? [];
    let latest: Pt[] | null = null;
    gesture(e, {
      move: (ev) => {
        const p = toFlow(ev);
        const index = 'insertAt' in mode ? mode.insertAt : mode.index;
        const raw = 'insertAt' in mode ? insertBend(base, mode.insertAt, p) : moveBend(base, mode.index, p);
        const way = [ends.current.s, ...raw, ends.current.t];
        const held = ev.altKey ? p : alignBend(p, way[index], way[index + 2], BEND_ALIGN_PX / rf.getZoom());
        latest = raw.map((b, i) => (i === index ? held : b));
        setLive({ bends: latest });
      },
      up: (_ev, dragged) => {
        setLive(null);
        if (!dragged || !latest) {
          selectThis();
          return;
        }
        const next = latest;
        editor.apply('insertAt' in mode ? 'add a bend point' : 'move a bend point', (st) => setBends(st, id, next), {
          select: { nodeIds: [], connectorIds: [id] },
        });
      },
    });
  };

  const removeBendAt = (index: number) => {
    if (!connector?.bends) return;
    const next = removeBend(connector.bends, index);
    editor.apply('remove a bend point', (st) => setBends(st, id, next), { select: { nodeIds: [], connectorIds: [id] } });
  };

  // ---- Re-attach either end -----------------------------------------------------------------
  const startReattach = (e: React.PointerEvent, which: 'source' | 'target') => {
    if (!connector) return;
    const stage = editor.getState().stage;
    const src = stage.nodes.find((n) => n.id === connector.sourceId);
    const outcome = src ? outcomeOfConnector(connector, src) : undefined;
    const fixedId = which === 'target' ? connector.sourceId : connector.targetId;
    const verdicts = connectVerdicts(stage, fixedId, which, {
      ignoreConnectorId: id,
      outcome,
      back: connector.dashed,
      informs: connector.informs,
    });
    let latest: EndDrag | null = null;
    gesture(e, {
      move: (ev) => {
        if (!latest) ui.startDrag(fixedId, verdicts);
        const p = toFlow(ev);
        const other = which === 'target' ? ends.current.s : ends.current.t;
        const hit = findEndTarget((nid) => rf.getInternalNode(nid), rf.getNodes().map((n) => n.id), p, {
          fixedId: '',
          from: other,
          zoom: rf.getZoom(),
          accept: (nid) => nid !== fixedId && Boolean(verdicts.get(nid)?.ok),
        });
        ui.setHover(hit?.id ?? null);
        latest = { which, p, snap: hit ? { id: hit.id, box: hit.box, side: hit.side } : null };
        setLive({ end: latest });
      },
      up: (ev, dragged) => {
        ui.endDrag();
        setLive(null);
        if (!dragged || !latest) {
          selectThis();
          return;
        }
        const snap = latest.snap;
        // Dropped on empty canvas: the end goes back where it was.
        if (!snap) return;
        const verdict = snap.id === fixedId ? { ok: false as const, message: CONNECT_MESSAGES.self } : verdicts.get(snap.id);
        if (!verdict) return;
        if (!verdict.ok) {
          ui.refuse(ev.clientX, ev.clientY, verdict.message);
          return;
        }
        const changed = editor.apply(
          `re-attach the connector's ${which === 'source' ? 'start' : 'end'}`,
          (st) => reattachConnector(st, id, which, snap.id, snap.side, verdict),
          { select: { nodeIds: [], connectorIds: [id] } }
        );
        if (changed && verdict.back && !connector.dashed) {
          flowUi.notify('Made a return arrow', { undo: true });
          if (!connector.label) ui.editLabel(id);
        }
      },
      cancel: () => ui.endDrag(),
    });
  };

  // ---- Label --------------------------------------------------------------------------------
  const startLabelDrag = (e: React.PointerEvent) => {
    if (editingLabel) return;
    let latest: number | null = null;
    gesture(e, {
      move: (ev) => {
        const { half, boxes } = labelAtRef.current;
        latest = clampLabelAt(geoRef.current.samples, fractionNearest(geoRef.current.samples, toFlow(ev)), half, boxes.boxes, boxes.gaps);
        setLive({ labelAt: latest });
      },
      up: (_ev, dragged) => {
        setLive(null);
        if (!dragged || latest === null) {
          selectThis();
          return;
        }
        const at = latest;
        editor.apply('move a label', (st) => setLabelAt(st, id, at), { select: { nodeIds: [], connectorIds: [id] } });
      },
    });
  };

  const commitLabel = (text: string) => {
    ui.editLabel(null);
    editor.apply(text.trim() ? 'label a connector' : 'clear a label', (st) => setConnectorLabel(st, id, text), {
      select: { nodeIds: [], connectorIds: [id] },
    });
  };

  const showControls = Boolean(selected && connector && !editingLabel);
  const showBar = showControls && onlyThisSelected && !live;
  const showMids = Boolean(connector && !editingLabel && !live?.end && (showControls || (hovered && !live)));
  const bounds = boundsOf([
    ...geo.samples,
    ...bends,
    ...(labelBox ? [{ x: labelBox.x, y: labelBox.y }, { x: labelBox.x + labelBox.w, y: labelBox.y + labelBox.h }] : []),
  ]);

  const handleR = HANDLE_CLEAR_PX * inv;
  const dragEndAt = live?.end ? (live.end.snap ? (live.end.which === 'target' ? geo.end : geo.start) : live.end.p) : null;

  return (
    <>
      <g onMouseEnter={hoverOn} onMouseLeave={hoverOff}>
        <BaseEdge
          id={id}
          path={geo.d}
          className={className}
          markerEnd={`url(#${muted ? ARROW_MARKER_MUTED_ID : active ? ARROW_MARKER_ACTIVE_ID : ARROW_MARKER_ID})`}
          interactionWidth={12}
        />
      </g>
      {(hasLabel || editingLabel) && (
        <EdgeLabelRenderer>
          <div
            ref={labelRef}
            className={`fe-edge-label nodrag nopan ${active ? 'is-active' : ''} ${editingLabel ? 'is-editing' : ''} ${live?.labelAt !== undefined ? 'is-dragging' : ''}`}
            style={{ transform: `translate(-50%, -50%) translate(${labelPoint.x}px, ${labelPoint.y}px) scale(${labelScale})` }}
            onPointerDown={startLabelDrag}
            onPointerEnter={hoverOn}
            onPointerLeave={hoverOff}
            onDoubleClick={(e) => {
              e.stopPropagation();
              selectThis();
              ui.editLabel(id);
            }}
            title={editingLabel ? undefined : 'Drag along the line · double-click to edit'}
          >
            {editingLabel ? <LabelInput initial={connector?.label ?? ''} onCommit={commitLabel} onCancel={() => ui.editLabel(null)} /> : connector?.label}
          </div>
        </EdgeLabelRenderer>
      )}
      {issueLevel && issueMessages.length > 0 && !live && (
        <EdgeLabelRenderer>
          <ConnectorIssueBadge
            level={issueLevel}
            messages={issueMessages}
            at={badgePoint(geo.samples, labelBox ? { point: labelPoint, halfW: labelHalf.w } : null)}
            onSelect={selectThis}
          />
        </EdgeLabelRenderer>
      )}
      {(showMids || (showControls && connector)) && connector && (
        <ViewportPortal>
          {showMids &&
            geo.midHandles.map((h, i) => {
              const at = midHandleClearOf(geo.spans[i] ?? [], labelBox, handleR);
              return (
                <div
                  key={`mid-${h.insertAt}`}
                  className={`fe-conn-handle fe-conn-mid nodrag nopan ${showControls ? '' : 'is-hover'}`}
                  style={{ transform: `translate(${at.x}px, ${at.y}px) scale(${inv}) translate(-50%, -50%)` }}
                  onPointerDown={(e) => startBend(e, { insertAt: h.insertAt })}
                  onPointerEnter={hoverOn}
                  onPointerLeave={hoverOff}
                  title="Drag to bend the line"
                  aria-hidden="true"
                />
              );
            })}
          {(showControls || showMids) &&
            bends.map((b, i) => (
              <div
                key={`bend-${i}`}
                className="fe-conn-handle fe-conn-bend nodrag nopan"
                style={{ transform: `translate(${b.x}px, ${b.y}px) scale(${inv}) translate(-50%, -50%)` }}
                onPointerDown={(e) => startBend(e, { index: i })}
                onPointerEnter={hoverOn}
                onPointerLeave={hoverOff}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  removeBendAt(i);
                }}
                title="Drag to move · double-click to remove"
                aria-hidden="true"
              />
            ))}
          {showControls && !live?.end && (
            <>
              <div
                className="fe-conn-handle fe-conn-end nodrag nopan"
                style={{ transform: `translate(${geo.start.x}px, ${geo.start.y}px) scale(${inv}) translate(-50%, -50%)` }}
                onPointerDown={(e) => startReattach(e, 'source')}
                title="Drag to another box or side to re-attach"
                aria-hidden="true"
              />
              <div
                className="fe-conn-handle fe-conn-end nodrag nopan"
                style={{ transform: `translate(${geo.end.x}px, ${geo.end.y}px) scale(${inv}) translate(-50%, -50%)` }}
                onPointerDown={(e) => startReattach(e, 'target')}
                title="Drag to another box or side to re-attach"
                aria-hidden="true"
              />
            </>
          )}
          {showBar && (
            <ConnectorBar
              bounds={bounds}
              zoom={zoom}
              connector={connector}
              onLabel={() => ui.editLabel(id)}
              onStraighten={() => editor.apply('straighten a connector', (st) => straighten(st, id), { select: { nodeIds: [], connectorIds: [id] } })}
              onDelete={() => editor.apply('delete connector', (st) => deleteObjects(st, [], [id]), { select: EMPTY_SELECTION })}
            />
          )}
        </ViewportPortal>
      )}
      {live?.end && dragEndAt && (
        <ViewportPortal>
          <div
            className={`fe-conn-handle fe-conn-end is-dragging nodrag nopan ${live.end.snap ? 'is-snapped' : ''}`}
            style={{ transform: `translate(${dragEndAt.x}px, ${dragEndAt.y}px) scale(${inv}) translate(-50%, -50%)` }}
            aria-hidden="true"
          />
        </ViewportPortal>
      )}
    </>
  );
}

/** How far (screen pixels) a bend handle's middle keeps from the label. */
const HANDLE_CLEAR_PX = 7;

/** The ends of a connector that shares its side with others move along the side, 20 px apart at most. */
function slotKey(stage: Parameters<typeof sideSlot>[0], id: string): string {
  const a = sideSlot(stage, id, 'source');
  const b = sideSlot(stage, id, 'target');
  return `${a.slot}|${a.count}|${b.slot}|${b.count}`;
}

function slotted(p: Pt, side: Side | null, slot: number, count: number, box: Box | null): Pt {
  if (!slot || !side || !box) return p;
  const across = side === 'top' || side === 'bottom';
  const len = across ? box.w : box.h;
  const gap = Math.min(20, (len * 0.7) / Math.max(1, count - 1));
  return across ? { x: p.x + slot * gap, y: p.y } : { x: p.x, y: p.y + slot * gap };
}

function boundsOf(pts: readonly Pt[]): Box {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  return pts.length ? { x: minX, y: minY, w: maxX - minX, h: maxY - minY } : { x: 0, y: 0, w: 0, h: 0 };
}

const BAR_GAP_PX = 8;
const LABEL_FONT_PX = 12;
const LABEL_MIN_SCREEN_PX = 11;
/** Up to 11 px at 75%; further out the label shrinks with the view, so it still fits between the boxes. */
const LABEL_MAX_SCALE = 11 / (12 * 0.75);
const BAR_H_PX = 38;

/**
 * Where the connector's bar goes: clear of the connector itself (so it never covers the line, its
 * label or its handles), and of every box where it can be, inside the view (the open "Properties"
 * panel excluded), 8 px from it. Tries above, below,
 * right and left of the connector, in that order.
 */
function useBarPlace(bounds: Box, zoom: number, widthPx: number): Pt {
  const boxes = useStore((st) => {
    const out: string[] = [];
    st.nodeLookup.forEach((n) => out.push(`${n.internals.positionAbsolute.x},${n.internals.positionAbsolute.y},${n.measured?.width ?? 0},${n.measured?.height ?? 0}`));
    return out.join('|');
  });
  const insetRight = useCanvasInsetRight();
  const view = useStore((st) => `${st.transform[0]},${st.transform[1]},${st.width - insetRight},${st.height}`);
  return useMemo(() => {
    const rects: Box[] = boxes
      ? boxes.split('|').map((r) => {
          const [x, y, w, h] = r.split(',').map(Number);
          return { x, y, w, h };
        })
      : [];
    const [tx, ty, vw, vh] = view.split(',').map(Number);
    const w = widthPx / zoom;
    const h = BAR_H_PX / zoom;
    const g = BAR_GAP_PX / zoom;
    const b = bounds;
    const cands: Pt[] = [
      { x: b.x + b.w / 2 - w / 2, y: b.y - g - h },
      { x: b.x + b.w / 2 - w / 2, y: b.y + b.h + g },
      { x: b.x + b.w + g, y: b.y + b.h / 2 - h / 2 },
      { x: b.x - g - w, y: b.y + b.h / 2 - h / 2 },
    ];
    const inView = (p: Pt) => p.x * zoom + tx >= 4 && p.y * zoom + ty >= 4 && (p.x + w) * zoom + tx <= vw - 4 && (p.y + h) * zoom + ty <= vh - 4;
    const clear = (p: Pt) => !rects.some((r) => p.x < r.x + r.w && p.x + w > r.x && p.y < r.y + r.h && p.y + h > r.y);
    return cands.find((p) => inView(p) && clear(p)) ?? cands.find(inView) ?? cands[0];
  }, [boxes, view, bounds, zoom, widthPx]);
}

const ConnectorBar: React.FC<{
  bounds: Box;
  zoom: number;
  connector: S2PStageConnector;
  onLabel: () => void;
  onStraighten: () => void;
  onDelete: () => void;
}> = ({ bounds, zoom, connector, onLabel, onStraighten, onDelete }) => {
  const hasBends = Boolean(connector.bends?.length);
  // Measured once shown; until then, button widths at 13 px: "Edit label" ~86, "Straighten" ~92, "Delete" ~66.
  const barRef = useRef<HTMLDivElement>(null);
  const [measured, setMeasured] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = barRef.current;
    if (el && el.offsetWidth !== measured) setMeasured(el.offsetWidth);
  });
  const widthPx = measured ?? 8 + 88 + (hasBends ? 94 : 0) + 68;
  const at = useBarPlace(bounds, zoom, widthPx);
  return (
  <div
    ref={barRef}
    className="fe-floating-bar fe-conn-bar nodrag nopan"
    style={{ transform: `translate(${at.x}px, ${at.y}px) scale(${1 / zoom})` }}
    onPointerDown={(e) => e.stopPropagation()}
  >
    <button type="button" onClick={onLabel}>
      {connector.label ? 'Edit label' : 'Add label'}
    </button>
    {hasBends && (
      <button type="button" onClick={onStraighten}>
        Straighten
      </button>
    )}
    <button type="button" onClick={onDelete}>
      Delete
    </button>
  </div>
  );
};

const LabelInput: React.FC<{ initial: string; onCommit: (text: string) => void; onCancel: () => void }> = ({ initial, onCommit, onCancel }) => {
  const [text, setText] = useState(initial);
  const ref = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  useLayoutEffect(() => {
    ref.current?.focus({ preventScroll: true });
    ref.current?.select();
  }, []);
  useEffect(
    () => () => {
      done.current = true;
    },
    []
  );
  const finish = (commit: boolean) => {
    if (done.current) return;
    done.current = true;
    if (commit && text !== initial) onCommit(text);
    else onCancel();
  };
  return (
    <input
      ref={ref}
      className="fe-edge-label-input"
      value={text}
      size={Math.max(6, text.length + 1)}
      aria-label="Connector label"
      placeholder="Label"
      onChange={(e) => setText(e.target.value)}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter') {
          e.preventDefault();
          finish(true);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          finish(false);
        }
      }}
      onBlur={() => finish(true)}
    />
  );
};

export const FlowConnectorEdge = memo(FlowConnectorEdgeComponent);

/** The arrowheads, drawn once per editor. Colours come from tokens. */
export const FlowArrowMarkers: React.FC = () => (
  <svg className="fe-markers" aria-hidden="true" width="0" height="0">
    <defs>
      {[
        { id: ARROW_MARKER_ID, size: 10, fill: 'var(--wc-edge)' },
        { id: ARROW_MARKER_ACTIVE_ID, size: 11, fill: 'var(--wc-primary)' },
        { id: ARROW_MARKER_MUTED_ID, size: 10, fill: 'var(--wc-line-strong)' },
      ].map((m) => (
        <marker
          key={m.id}
          id={m.id}
          viewBox="0 0 10 10"
          refX="9.5"
          refY="5"
          markerWidth={m.size}
          markerHeight={m.size}
          markerUnits="userSpaceOnUse"
          orient="auto-start-reverse"
        >
          <path d="M 0.5 1 L 9.5 5 L 0.5 9 L 2.6 5 z" style={{ fill: m.fill }} />
        </marker>
      ))}
    </defs>
  </svg>
);

/**
 * Where a connector's problem badge sits: at the top right of its label when it has one;
 * otherwise 18 canvas units off the line's middle, to the side facing up (or right on an upright
 * line), so it never covers the bend handle in the middle.
 */
function badgePoint(samples: readonly Pt[], label: { point: Pt; halfW: number } | null): Pt {
  if (label) return { x: label.point.x + label.halfW + 2, y: label.point.y - 10 };
  const mid = pointAtFraction(samples, 0.5);
  const a = pointAtFraction(samples, 0.45);
  const b = pointAtFraction(samples, 0.55);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  let nx = -dy / len;
  let ny = dx / len;
  if (Math.abs(ny) < 0.3) {
    // Upright line: to the right.
    if (nx < 0) {
      nx = -nx;
      ny = -ny;
    }
  } else if (ny > 0) {
    nx = -nx;
    ny = -ny;
  }
  return { x: mid.x + nx * 18, y: mid.y + ny * 18 };
}

const ConnectorIssueBadge: React.FC<{ level: 'error' | 'warning'; messages: string[]; at: Pt; onSelect: () => void }> = ({
  level,
  messages,
  at,
  onSelect,
}) => (
  <span
    className={`fe-box-badge fe-conn-badge nodrag nopan ${level === 'warning' ? 'is-warning' : ''}`}
    style={{ transform: `translate(-50%, -50%) translate(${at.x}px, ${at.y}px)` }}
    title={messages.join(' ')}
    role="img"
    aria-label={`${messages.length} ${level === 'error' ? 'to fix' : 'to read'}: ${messages.join(' ')}`}
    onPointerDown={(e) => {
      e.stopPropagation();
      onSelect();
    }}
  >
    {level === 'error' && messages.length > 1 ? messages.length : '!'}
  </span>
);
