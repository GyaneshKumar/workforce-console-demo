import React, { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  applyEdgeChanges,
  applyNodeChanges,
  Background,
  BackgroundVariant,
  ConnectionMode,
  ReactFlow,
  SelectionMode,
  ViewportPortal,
  useNodesInitialized,
  useReactFlow,
  useStore,
  type EdgeChange,
  type FinalConnectionState,
  type IsValidConnection,
  type NodeChange,
  type OnConnectStart,
  type OnNodeDrag,
} from '@xyflow/react';
import { useEditorState, objectsPhrase, type EditorStore } from './editorStore';
import {
  BoxDataCache,
  GHOST_PREFIX,
  nodeRect,
  stageToEdges,
  stageToNodes,
  type BoxNode,
  type ConnectorEdge,
} from './flowMapping';
import { FlowBoxNode } from './FlowBoxNode';
import { findEndTarget, FlowArrowMarkers, FlowConnectorEdge, internalBox } from './FlowConnectorEdge';
import { ConnectorDraftLine, ConnectorRefusalTip, PendingConnector } from './ConnectorDraftLine';
import { AddNextMenu, placeNext, type AddNextItem, type AddNextRequest } from './AddNextMenu';
import { addConnector, connectVerdicts, outcomeForSide, sourceRefusal, type Verdict } from './connectorOps';
import { containsPoint, sidePoint, SIDE_LIST, type Pt, type Side } from './connectorPath';
import { ConnectorUiContext, createConnectorUi } from './connectorUi';
import { CONNECT_MESSAGES } from '../../../data/flowConnectionRules';
import { FlowEditorContext, type FlowEditorContextValue } from './editorContext';
import {
  coveredEdges,
  easeInOutCubic,
  keepScreenPositions,
  minimapRect,
  openingViewport,
  overflowSides,
  panClearOfPanels,
  panToReveal,
  type CoveredEdges,
  type Rect as ViewRect,
} from './openingView';
import { makeRoom, placeAfter } from './makeRoom';
import { findFreeOffset, isClear, notePlaced, peekPlaced, registerBoxMeasure, stageBoxRect, takePlaced } from './freeSlot';
import { placeFloatingBar } from './floatingBarPlace';
import { alignToNeighbours, GUIDE_THRESHOLD_PX, type Guide, type Rect } from './alignmentGuides';
import { BOX_ESTIMATED_H, snapToGrid } from './boxGeometry';
import { copyFragment, moveNodes, pasteFragment, patchNode } from './stageOps';
import { useCanvasKeyboard } from './useCanvasKeyboard';
import { deleteSelection, duplicateSelection } from './selectionActions';
import { SelectionArrangeButtons } from './FlowArrangeMenus';
import { FlowUiContext } from './arrangeActions';
import { tourDid } from '../../../utils/tourKeys';

const nodeTypes = { box: FlowBoxNode };
const edgeTypes = { connector: FlowConnectorEdge };

export type CanvasTool = 'select' | 'pan';

interface FlowCanvasProps {
  editor: EditorStore;
  nodeErrors: Record<string, string[]>;
  tool: CanvasTool;
  snap: boolean;
  /** FE-02: while an object is dragged from "Objects", the connector it would be inserted into. */
  insertEdgeId: string | null;
  /** FE-02: alignment guides of the object being dragged in. */
  externalGuides: Guide[];
  canvasRef: React.RefObject<HTMLDivElement | null>;
  /** The last pointer position over the canvas, in canvas units (Ctrl+V pastes there). */
  pointerRef: React.MutableRefObject<{ x: number; y: number } | null>;
  /** Drawn inside the canvas (the minimap, the empty stage, the toast): FlowEditor's. */
  children?: React.ReactNode;
  /** FE-03 "Add next": the six most used objects. Default from src/data/flowObjects.ts. */
  addNextItems?: AddNextItem[];
  /** FE-03 "Add next", "More…": the objects it searches. Default: every object that can follow a connector. */
  addNextMore?: AddNextItem[];
}

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

function asSide(handle: string | null | undefined): Side | undefined {
  return SIDE_LIST.find((side) => side === handle);
}

/** A connector being drawn from a side dot. */
interface DrawSession {
  sourceId: string;
  side: Side;
  outcome?: string;
  verdicts: Map<string, Verdict>;
  startX: number;
  startY: number;
}

interface AddNextState {
  request: AddNextRequest;
  /** Screen position relative to the canvas element. */
  x: number;
  y: number;
}

function clientPoint(event: MouseEvent | TouchEvent): { clientX: number; clientY: number } {
  if ('changedTouches' in event && event.changedTouches.length) {
    return { clientX: event.changedTouches[0].clientX, clientY: event.changedTouches[0].clientY };
  }
  const m = event as MouseEvent;
  return { clientX: m.clientX, clientY: m.clientY };
}

interface DragSession {
  anchorId: string;
  start: Map<string, { x: number; y: number }>;
  copy: boolean;
}

/**
 * The open canvas (FE-01): pan, zoom at the pointer, free-floating boxes that follow the pointer
 * 1:1 at any zoom, alignment guides, snap on release, marquee and multi-select, Alt+drag copy,
 * resize. During a gesture only React Flow's local nodes move (so twenty boxes stay at 60 frames
 * a second); the finished gesture is written to the model as one undo step.
 */
export const FlowCanvas: React.FC<FlowCanvasProps> = ({
  editor,
  nodeErrors,
  tool,
  snap,
  insertEdgeId,
  externalGuides,
  canvasRef,
  pointerRef,
  children,
  addNextItems,
  addNextMore,
}) => {
  const rf = useReactFlow<BoxNode, ConnectorEdge>();
  const stage = useEditorState(editor, (s) => s.stage);
  const selection = useEditorState(editor, (s) => s.selection);
  const editingTitleId = useEditorState(editor, (s) => s.editingTitleId);
  const transition = useEditorState(editor, (s) => s.transition);
  const revision = useEditorState(editor, (s) => s.revision);
  const defaultRouting = useEditorState(editor, (s) => s.defaultRouting);
  const zoom = useStore((s) => s.transform[2]);

  // Alt is read live: held at the start of a drag it copies, held at release it skips snapping and guides.
  const altKeyDown = useRef(false);
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Alt') altKeyDown.current = true;
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === 'Alt') altKeyDown.current = false;
    };
    const blur = () => {
      altKeyDown.current = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, []);

  const cacheRef = useRef(new BoxDataCache());
  const [nodes, setNodesState] = useState<BoxNode[]>([]);
  const nodesRef = useRef<BoxNode[]>([]);
  const ghostsRef = useRef<BoxNode[]>([]);
  const dragRef = useRef<DragSession | null>(null);
  const resizingRef = useRef(false);
  const tweenRef = useRef<number | null>(null);
  const [dragGuides, setDragGuides] = useState<Guide[]>([]);
  const [dragging, setDragging] = useState(false);

  const setNodes = useCallback((next: BoxNode[]) => {
    nodesRef.current = next;
    setNodesState(next);
  }, []);

  // Model to canvas. Keeps what React Flow measured, so boxes do not flicker on every change, and
  // glides boxes to their new places when the step asked for it (a drop, a snap, auto arrange).
  const lastRevisionRef = useRef(-1);
  useLayoutEffect(() => {
    const prevById = new Map(nodesRef.current.map((n) => [n.id, n]));
    const next = stageToNodes(stage, selection, nodeErrors, editingTitleId, cacheRef.current).map((n) => {
      const prev = prevById.get(n.id);
      return prev?.measured ? { ...n, measured: prev.measured } : n;
    });
    const withGhosts = [...next, ...ghostsRef.current];
    const animate = transition && transition.revision === revision && lastRevisionRef.current !== revision;
    lastRevisionRef.current = revision;
    if (tweenRef.current !== null) {
      cancelAnimationFrame(tweenRef.current);
      tweenRef.current = null;
    }
    if (!animate) {
      setNodes(withGhosts);
      return;
    }
    const from = new Map(nodesRef.current.map((n) => [n.id, n.position]));
    const started = performance.now();
    const ms = transition.ms;
    const frame = (now: number) => {
      const t = Math.min(1, (now - started) / ms);
      const e = easeOutCubic(t);
      setNodes(
        withGhosts.map((n) => {
          const f = from.get(n.id);
          if (!f || t >= 1) return n;
          return { ...n, position: { x: f.x + (n.position.x - f.x) * e, y: f.y + (n.position.y - f.y) * e } };
        })
      );
      tweenRef.current = t < 1 ? requestAnimationFrame(frame) : null;
    };
    frame(started);
  }, [stage, selection, nodeErrors, editingTitleId, transition, revision, setNodes]);

  useEffect(
    () => () => {
      if (tweenRef.current !== null) cancelAnimationFrame(tweenRef.current);
    },
    []
  );

  const edges = useMemo(() => stageToEdges(stage, selection, insertEdgeId), [stage, selection, insertEdgeId]);
  const edgesRef = useRef(edges);
  edgesRef.current = edges;

  const pushSelection = useCallback(
    (nodeList: BoxNode[], edgeList: ConnectorEdge[]) => {
      editor.select({
        nodeIds: nodeList.filter((n) => n.selected && !n.id.startsWith(GHOST_PREFIX)).map((n) => n.id),
        connectorIds: edgeList.filter((e) => e.selected).map((e) => e.id),
      });
    },
    [editor]
  );

  const onNodesChange = useCallback(
    (changes: NodeChange<BoxNode>[]) => {
      let list = changes.filter((c) => c.type !== 'remove' && c.type !== 'add' && c.type !== 'replace');
      const drag = dragRef.current;
      if (drag) {
        const anchor = list.find((c) => c.type === 'position' && c.id === drag.anchorId && c.position);
        if (anchor && anchor.type === 'position' && anchor.position) {
          const current = nodesRef.current.find((n) => n.id === drag.anchorId);
          const moving: Rect = current
            ? { ...nodeRect(current), x: anchor.position.x, y: anchor.position.y }
            : { x: anchor.position.x, y: anchor.position.y, w: 216, h: BOX_ESTIMATED_H };
          const others = nodesRef.current
            .filter((n) => !drag.start.has(n.id) && !n.id.startsWith(GHOST_PREFIX))
            .map(nodeRect);
          const zoomNow = rf.getZoom();
          const held = altKeyDown.current
            ? { dx: 0, dy: 0, guides: [] }
            : alignToNeighbours(moving, others, GUIDE_THRESHOLD_PX / zoomNow);
          setDragGuides(held.guides);
          if (held.dx || held.dy) {
            list = list.map((c) =>
              c.type === 'position' && c.position
                ? { ...c, position: { x: c.position.x + held.dx, y: c.position.y + held.dy } }
                : c
            );
          }
        }
      }
      let next = applyNodeChanges(list, nodesRef.current);
      // A box's height grows with its text: a resize sets the least height, never a fixed one.
      const resized = list.filter((c) => c.type === 'dimensions' && c.resizing && c.dimensions);
      if (resized.length) {
        const byId = new Map(resized.map((c) => [c.id, c]));
        next = next.map((n) => {
          const c = byId.get(n.id);
          if (!c || c.type !== 'dimensions' || !c.dimensions) return n;
          return { ...n, height: undefined, width: c.dimensions.width, data: { ...n.data, minH: c.dimensions.height } };
        });
      }
      // Keyboard moves from React Flow are not used: arrows are handled by useCanvasKeyboard.
      setNodes(next);
      if (list.some((c) => c.type === 'select')) pushSelection(next, edgesRef.current);
    },
    [pushSelection, rf, setNodes]
  );

  const onEdgesChange = useCallback(
    (changes: EdgeChange<ConnectorEdge>[]) => {
      const selects = changes.filter((c) => c.type === 'select');
      if (!selects.length) return;
      pushSelection(nodesRef.current, applyEdgeChanges(selects, edgesRef.current));
    },
    [pushSelection]
  );

  const onNodeDragStart: OnNodeDrag<BoxNode> = useCallback(
    (event, node, dragged) => {
      altKeyDown.current = event.altKey;
      const list = dragged.length ? dragged : [node];
      dragRef.current = {
        anchorId: node.id,
        start: new Map(list.map((n) => [n.id, { ...n.position }])),
        copy: event.altKey,
      };
      setDragging(true);
      if (event.altKey) {
        ghostsRef.current = list.map((n) => ({
          ...n,
          id: `${GHOST_PREFIX}${n.id}`,
          selected: false,
          draggable: false,
          selectable: false,
          focusable: false,
          data: { ...n.data, ghost: true, editingTitle: false },
        }));
        setNodes([...nodesRef.current, ...ghostsRef.current]);
      }
    },
    [setNodes]
  );

  const onNodeDragStop: OnNodeDrag<BoxNode> = useCallback(
    (event) => {
      const drag = dragRef.current;
      dragRef.current = null;
      setDragging(false);
      setDragGuides([]);
      const hadGhosts = ghostsRef.current.length > 0;
      ghostsRef.current = [];
      if (!drag) return;
      const useSnap = snap && !event.altKey;
      const targets: Record<string, { x: number; y: number }> = {};
      let moved = false;
      for (const n of nodesRef.current) {
        const start = drag.start.get(n.id);
        if (!start) continue;
        const x = useSnap ? snapToGrid(n.position.x) : Math.round(n.position.x);
        const y = useSnap ? snapToGrid(n.position.y) : Math.round(n.position.y);
        targets[n.id] = { x, y };
        if (x !== start.x || y !== start.y) moved = true;
      }
      const ids = Object.keys(targets);
      if (!moved) {
        if (hadGhosts) setNodes(nodesRef.current.filter((n) => !n.id.startsWith(GHOST_PREFIX)));
        return;
      }
      if (drag.copy) {
        const current = editor.getState().stage;
        const fragment = copyFragment(current, ids);
        if (!fragment) return;
        const at = {
          x: Math.min(...ids.map((id) => targets[id].x)),
          y: Math.min(...ids.map((id) => targets[id].y)),
        };
        const result = pasteFragment(current, fragment, at);
        editor.apply(`copy ${objectsPhrase(ids.length)}`, () => result.stage, {
          select: { nodeIds: result.nodeIds, connectorIds: [] },
        });
        return;
      }
      editor.apply(`move ${objectsPhrase(ids.length)}`, (s) => moveNodes(s, targets), {
        animateMs: useSnap ? 120 : undefined,
      });
    },
    [editor, setNodes, snap]
  );

  // ---- FE-03: connectors drawn by hand -------------------------------------------------------
  const [ui] = useState(createConnectorUi);
  const flowUi = useContext(FlowUiContext);
  useEffect(() => {
    ui.setCanvas(canvasRef.current);
  }, [ui, canvasRef]);
  const drawRef = useRef<DrawSession | null>(null);
  const [addNext, setAddNext] = useState<AddNextState | null>(null);

  const onConnectStart: OnConnectStart = useCallback(
    (event, params) => {
      const side = asSide(params.handleId);
      const stageNow = editor.getState().stage;
      const source = stageNow.nodes.find((n) => n.id === params.nodeId);
      if (!params.nodeId || !side || !source) return;
      const outcome = outcomeForSide(source, side);
      const verdicts = connectVerdicts(stageNow, source.id, 'target', { outcome });
      const { clientX, clientY } = clientPoint(event);
      drawRef.current = { sourceId: source.id, side, outcome, verdicts, startX: clientX, startY: clientY };
      setAddNext(null);
      ui.clearRefusal();
      ui.startDrag(source.id, verdicts);
    },
    [editor, ui]
  );

  const isValidConnection: IsValidConnection<ConnectorEdge> = useCallback(
    (c) => Boolean(drawRef.current?.verdicts.get(c.target)?.ok),
    []
  );

  const onConnectEnd = useCallback(
    (event: MouseEvent | TouchEvent, state: FinalConnectionState) => {
      const draw = drawRef.current;
      drawRef.current = null;
      ui.endDrag();
      if (!draw) return;
      const { clientX, clientY } = clientPoint(event);
      // A press on a dot without a drag draws nothing.
      if (Math.hypot(clientX - draw.startX, clientY - draw.startY) < 6) return;
      // Released outside the canvas: the line is dropped.
      const frame = canvasRef.current?.getBoundingClientRect();
      if (frame && (clientX < frame.left || clientX > frame.right || clientY < frame.top || clientY > frame.bottom)) return;
      const p = rf.screenToFlowPosition({ x: clientX, y: clientY });
      let hitId: string | null = null;
      let side: Side | null = null;
      if (state.toNode && state.toHandle && state.toNode.id !== draw.sourceId) {
        hitId = state.toNode.id;
        side = asSide(state.toHandle.id) ?? null;
      }
      if (!hitId) {
        // The same box and side the line showed while drawing (over a box, or snapped within 24 px).
        const from = rf.getInternalNode(draw.sourceId);
        const hit = findEndTarget((id) => rf.getInternalNode(id), rf.getNodes().map((n) => n.id), p, {
          fixedId: draw.sourceId,
          from: from ? sidePoint(internalBox(from), draw.side) : null,
          zoom: rf.getZoom(),
          accept: (id) => Boolean(draw.verdicts.get(id)?.ok),
        });
        if (hit) {
          hitId = hit.id;
          side = hit.side;
        } else {
          const own = rf.getInternalNode(draw.sourceId);
          if (own && containsPoint(internalBox(own), p)) hitId = draw.sourceId;
        }
      }
      const stageNow = editor.getState().stage;
      if (hitId === draw.sourceId) {
        ui.refuse(clientX, clientY, CONNECT_MESSAGES.self);
        return;
      }
      if (hitId && side) {
        const verdict: Verdict | undefined =
          hitId === draw.sourceId ? { ok: false, message: CONNECT_MESSAGES.self } : draw.verdicts.get(hitId);
        if (!verdict) return;
        if (!verdict.ok) {
          ui.refuse(clientX, clientY, verdict.message);
          return;
        }
        const result = addConnector(stageNow, {
          sourceId: draw.sourceId,
          targetId: hitId,
          sourceSide: draw.side,
          targetSide: side,
          routing: editor.getState().defaultRouting,
          verdict,
        });
        if (!result.connectorId) return;
        const select = { nodeIds: [], connectorIds: [result.connectorId] };
        if (result.stage === stageNow) {
          editor.select(select);
          return;
        }
        const a = stageNow.nodes.find((n) => n.id === draw.sourceId)?.title ?? '';
        const b = stageNow.nodes.find((n) => n.id === hitId)?.title ?? '';
        editor.apply(`connect "${a}" to "${b}"`, () => result.stage, { select });
        if (verdict.back) {
          // A loop drawn from a decision, a check or a wait becomes a return arrow (Rohan 15.2):
          // say so, offer Undo, and ask for its name (a return arrow carries a label, V17).
          flowUi.notify('Made a return arrow', { undo: true });
          ui.editLabel(result.connectorId);
        }
        return;
      }
      // Empty canvas: "Add next", unless the source can lead nowhere.
      const source = stageNow.nodes.find((n) => n.id === draw.sourceId);
      if (!source) return;
      const refusal = sourceRefusal(stageNow, source, { outcome: draw.outcome });
      if (refusal) {
        ui.refuse(clientX, clientY, refusal);
        return;
      }
      const internal = rf.getInternalNode(draw.sourceId);
      if (!internal) return;
      const box = canvasRef.current?.getBoundingClientRect();
      setAddNext({
        request: {
          sourceId: draw.sourceId,
          sourceSide: draw.side,
          sourcePoint: sidePoint(internalBox(internal), draw.side),
          outcome: draw.outcome,
          at: p,
          routing: editor.getState().defaultRouting,
        },
        x: clientX - (box?.left ?? 0),
        y: clientY - (box?.top ?? 0),
      });
    },
    [canvasRef, editor, rf, ui, flowUi]
  );

  const closeAddNext = useCallback(() => setAddNext(null), []);
  const chooseAddNext = useCallback(
    (item: AddNextItem) => {
      if (!addNext) return;
      const stageNow = editor.getState().stage;
      const result = placeNext(stageNow, addNext.request, item);
      if ('refused' in result) {
        const box = canvasRef.current?.getBoundingClientRect();
        ui.refuse((box?.left ?? 0) + addNext.x, (box?.top ?? 0) + addNext.y, result.refused);
        setAddNext(null);
        return;
      }
      setAddNext(null);
      // Never on top of a box: between the source and a box it leads to, those boxes make room
      // (makeRoom.ts); anywhere else, the nearest free slot, 48 px clear (freeSlot.ts).
      const room = placeAfter(result.stage, result.nodeId, addNext.request.sourceId);
      const label = `add ${item.name.charAt(0).toLowerCase()}${item.name.slice(1)}`;
      editor.apply(label, () => room.stage, {
        animateMs: room.pushed.length ? 120 : undefined,
        coalesce: notePlaced(label, [result.nodeId], room.pushed.length ? { fromId: addNext.request.sourceId } : undefined),
        select: { nodeIds: [result.nodeId], connectorIds: [] },
        editTitle: result.nodeId,
      });
      // Drawing a connector to empty canvas and choosing what comes next is the tour's step too.
      tourDid('flow-connect');
      // FlowCanvas's reveal effect pans gently to it once it is measured.
    },
    [addNext, canvasRef, editor, rf, ui]
  );

  const onEdgeDoubleClick = useCallback(
    (event: React.MouseEvent, edge: ConnectorEdge) => {
      event.stopPropagation();
      editor.select({ nodeIds: [], connectorIds: [edge.id] });
      ui.editLabel(edge.id);
    },
    [editor, ui]
  );

  const pendingFrom: Pt | null = addNext?.request.sourcePoint ?? null;
  const pendingAvoid = useMemo(() => {
    if (!addNext) return [];
    const n = rf.getInternalNode(addNext.request.sourceId);
    return n ? [internalBox(n)] : [];
  }, [addNext, rf]);

  const contextValue = useMemo<FlowEditorContextValue>(
    () => ({
      editor,
      onResizeStart: () => {
        resizingRef.current = true;
      },
      onResizeEnd: (nodeId, rect) => {
        resizingRef.current = false;
        const node = editor.getState().stage.nodes.find((n) => n.id === nodeId);
        if (!node) return;
        const patch = {
          x: Math.round(rect.x),
          y: Math.round(rect.y),
          w: Math.round(rect.width),
          h: Math.round(rect.height),
        };
        editor.apply(`resize "${node.title}"`, (s) => patchNode(s, nodeId, patch));
      },
    }),
    [editor]
  );

  useCanvasKeyboard({ editor, canvasRef, pointerRef });

  // Placement (freeSlot.ts) reads what React Flow measured, so boxes with wrapped text keep clear.
  useEffect(() => {
    registerBoxMeasure((id) => {
      const n = rf.getInternalNode(id);
      const w = n?.measured?.width;
      const h = n?.measured?.height;
      return w && h ? { w, h } : null;
    });
    return () => registerBoxMeasure(null);
  }, [rf]);

  // New boxes, once measured: still within 48 px of a box (their text wrapped taller than
  // estimated)? On to the nearest free slot, in the same undo step (freeSlot.ts notePlaced). A box
  // placed between two connected boxes makes room again with its measured size (makeRoom.ts).
  useEffect(() => {
    const note = peekPlaced();
    if (!note) return;
    const stageNow = editor.getState().stage;
    if (!note.ids.every((id) => stageNow.nodes.some((n) => n.id === id))) {
      if (note.ids.some((id) => !stageNow.nodes.some((n) => n.id === id))) takePlaced();
      return;
    }
    if (!note.ids.every((id) => rf.getInternalNode(id)?.measured?.height)) return;
    takePlaced();
    const ids = new Set(note.ids);
    const mine = stageNow.nodes.filter((n) => ids.has(n.id));
    if (note.room && mine.length === 1) {
      const newId = mine[0].id;
      const { fromId, toId, at, sourceGap } = note.room;
      let base = stageNow;
      if (at) {
        const r = stageBoxRect(mine[0]);
        base = moveNodes(base, { [newId]: { x: Math.round(at.x - r.w / 2), y: Math.round(at.y - r.h / 2) } });
      }
      const room = toId ? makeRoom(base, { newId, fromId, toId, clearOfSource: true, sourceGap }) : placeAfter(base, newId, fromId);
      if (room.stage !== stageNow) editor.apply(note.label, () => room.stage, { coalesce: note.key, animateMs: 120 });
      return;
    }
    const rects = mine.map(stageBoxRect);
    const others = stageNow.nodes.filter((n) => !ids.has(n.id)).map(stageBoxRect);
    if (isClear(rects, others)) return;
    const o = findFreeOffset(rects, others);
    if (!o.dx && !o.dy) return;
    const positions = Object.fromEntries(mine.map((n) => [n.id, { x: n.x + o.dx, y: n.y + o.dy }]));
    editor.apply(note.label, (s) => moveNodes(s, positions), { coalesce: note.key, animateMs: 160 });
  }, [nodes, editor, rf]);

  // Opening view (lead review; polish round A): fitted with 48 px padding when that is 75% or
  // more, clear of the minimap; else 75% on the Start, with the minimap and an edge fade as cues.
  const nodesReady = useNodesInitialized();
  const openedRef = useRef(false);
  useEffect(() => {
    if (openedRef.current || !nodesReady) return;
    const el = canvasRef.current;
    const list = rf.getNodes().filter((n) => !n.id.startsWith(GHOST_PREFIX));
    if (!el || !list.length) return;
    openedRef.current = true;
    const b = rf.getNodesBounds(list);
    const startNode = list.find((n) => n.data.node.isStageStart) ?? list.find((n) => n.data.node.objectKind === 'start') ?? null;
    const start = startNode ? nodeRect(startNode) : null;
    const frame = { w: el.clientWidth, h: el.clientHeight };
    const avoid = el.querySelector('.fe-minimap') ? minimapRect(frame) : null;
    void rf.setViewport(openingViewport({ x: b.x, y: b.y, w: b.width, h: b.height }, start, frame.w, frame.h, avoid));
  }, [nodesReady, rf, canvasRef]);

  // Panels push the canvas (polish round A; fix round 3): when "Properties" opens or closes or
  // "Objects" collapses, every box stays at the same screen position (the pan is compensated on
  // every frame of the 160 ms slide). Once the panel has settled, a selected box a panel now
  // covers pans the least amount that brings it 24 px clear, with a 160 ms ease; nothing else
  // moves. New boxes (paste, duplicate, add) are revealed once measured.
  const pointerDownRef = useRef(false);
  useEffect(() => {
    const up = () => {
      pointerDownRef.current = false;
    };
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', up, true);
    return () => {
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('pointercancel', up, true);
    };
  }, []);
  const revealCoveredSelection = useCallback(
    (edges: CoveredEdges) => {
      const el = canvasRef.current;
      if (!el) return;
      const ids = editor.getState().selection.nodeIds;
      const rects = ids
        .map((id) => rf.getInternalNode(id))
        .filter((n): n is NonNullable<typeof n> => Boolean(n))
        .map(internalBox);
      if (!rects.length) return;
      const x0 = Math.min(...rects.map((b) => b.x));
      const y0 = Math.min(...rects.map((b) => b.y));
      const bounds: ViewRect = {
        x: x0,
        y: y0,
        w: Math.max(...rects.map((b) => b.x + b.w)) - x0,
        h: Math.max(...rects.map((b) => b.y + b.h)) - y0,
      };
      const next = panClearOfPanels(bounds, rf.getViewport(), { w: el.clientWidth, h: el.clientHeight }, edges);
      if (next) void rf.setViewport(next, { duration: 160, ease: easeInOutCubic, interpolate: 'linear' });
    },
    [canvasRef, editor, rf]
  );
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    let prev = el.getBoundingClientRect();
    // The edges panels came in from during this slide, checked once it has settled.
    let covered: CoveredEdges = { left: false, right: false };
    let settle = 0;
    let onUp: (() => void) | null = null;
    const check = () => {
      const edges = covered;
      covered = { left: false, right: false };
      if (!edges.left && !edges.right) return;
      if (pointerDownRef.current) {
        // A box pressed and still held (about to be dragged) is not panned away under the pointer.
        if (onUp) window.removeEventListener('pointerup', onUp);
        onUp = () => {
          onUp = null;
          revealCoveredSelection(edges);
        };
        window.addEventListener('pointerup', onUp, { once: true });
        return;
      }
      revealCoveredSelection(edges);
    };
    const ro = new ResizeObserver(() => {
      const now = el.getBoundingClientRect();
      const was = prev;
      prev = now;
      if (now.width === was.width && now.height === was.height && now.left === was.left && now.top === was.top) return;
      if (now.width < 1 || was.width < 1) return;
      const c = coveredEdges(was, now);
      covered = { left: covered.left || c.left, right: covered.right || c.right };
      if (openedRef.current) {
        const vp = rf.getViewport();
        const next = keepScreenPositions(vp, was, now);
        if (next !== vp) void rf.setViewport(next);
      }
      window.clearTimeout(settle);
      settle = window.setTimeout(check, 60);
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      window.clearTimeout(settle);
      if (onUp) window.removeEventListener('pointerup', onUp);
    };
  }, [rf, canvasRef, revealCoveredSelection]);

  const lastAction = useEditorState(editor, (s) => s.lastAction);
  const selectedKey = selection.nodeIds.join('|');
  useEffect(() => {
    if (!selectedKey || !openedRef.current) return;
    const added = lastAction?.kind === 'apply' && /^(paste|duplicate|copy|add|insert)\b/.test(lastAction.label);
    if (!added) return;
    const reveal = () => {
      const el = canvasRef.current;
      if (!el) return;
      const vp = rf.getViewport();
      const frame = { w: el.clientWidth, h: el.clientHeight };
      // Where the new boxes end up (after their settle), not where a glide has them now.
      const ids = new Set(selectedKey.split('|'));
      const rects = editor.getState().stage.nodes.filter((n) => ids.has(n.id)).map(stageBoxRect);
      if (!rects.length) return;
      const rx = Math.min(...rects.map((r) => r.x));
      const ry = Math.min(...rects.map((r) => r.y));
      const target: ViewRect = {
        x: rx,
        y: ry,
        w: Math.max(...rects.map((r) => r.x + r.w)) - rx,
        h: Math.max(...rects.map((r) => r.y + r.h)) - ry,
      };
      const avoid = el.querySelector('.fe-minimap') ? minimapRect(frame) : null;
      const next = panToReveal(target, vp, frame, avoid, 24);
      if (next !== vp) void rf.setViewport(next, { duration: 240, interpolate: 'linear' });
    };
    // After the "Properties" slide (160 ms) and the new boxes' measured settle.
    const later = () => window.setTimeout(reveal, 320);
    if (pointerDownRef.current) {
      let t = 0;
      const onUp = () => {
        t = later();
      };
      window.addEventListener('pointerup', onUp, { once: true });
      return () => {
        window.removeEventListener('pointerup', onUp);
        window.clearTimeout(t);
      };
    }
    const t = later();
    return () => window.clearTimeout(t);
    // Runs when the selection changes; lastAction (same render) says why it changed.
  }, [selectedKey, rf, canvasRef, editor]);

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      // Not while a button is held (a drag, a marquee, a pan): reading the canvas's place on
      // screen on every move forces a layout per frame. Paste only needs the hover position.
      if (e.buttons !== 0) return;
      pointerRef.current = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
    },
    [pointerRef, rf]
  );

  const onNodeDoubleClick = useCallback(
    (_: React.MouseEvent, node: BoxNode) => {
      if (!node.id.startsWith(GHOST_PREFIX)) editor.setEditingTitle(node.id);
    },
    [editor]
  );

  const guides = dragGuides.length ? dragGuides : externalGuides;
  const toolbarIds = selection.nodeIds;
  const showBar = toolbarIds.length > 0 && !dragging && !editingTitleId;

  return (
    <FlowEditorContext.Provider value={contextValue}>
      <ConnectorUiContext.Provider value={ui}>
      <div
        ref={canvasRef}
        tabIndex={-1}
        className={`fe-canvas ${tool === 'pan' ? 'is-pan-tool' : ''}`}
        onPointerMove={onPointerMove}
        onPointerDownCapture={() => {
          pointerDownRef.current = true;
        }}
        onPointerLeave={() => {
          pointerRef.current = null;
        }}
      >
        <FlowArrowMarkers />
        <ReactFlow<BoxNode, ConnectorEdge>
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeDragStart={onNodeDragStart}
          onNodeDragStop={onNodeDragStop}
          onNodeDoubleClick={onNodeDoubleClick}
          onConnectStart={onConnectStart}
          onConnectEnd={onConnectEnd}
          onEdgeDoubleClick={onEdgeDoubleClick}
          connectionLineComponent={ConnectorDraftLine}
          connectionMode={ConnectionMode.Loose}
          connectionRadius={20}
          isValidConnection={isValidConnection}
          minZoom={0.25}
          maxZoom={2}
          panOnDrag={tool === 'pan' ? true : [1]}
          selectionOnDrag={tool === 'select'}
          selectionMode={SelectionMode.Partial}
          panOnScroll
          zoomOnScroll={false}
          zoomOnPinch
          zoomActivationKeyCode={['Meta', 'Control']}
          panActivationKeyCode="Space"
          multiSelectionKeyCode="Shift"
          selectionKeyCode={null}
          deleteKeyCode={null}
          snapToGrid={false}
          nodeDragThreshold={0}
          elevateNodesOnSelect
          zoomOnDoubleClick={false}
          defaultViewport={{ x: 0, y: 0, zoom: 1 }}
          proOptions={{ hideAttribution: false }}
        >
          <Background variant={BackgroundVariant.Dots} gap={16} size={1} color="var(--wc-line-strong)" bgColor="var(--wc-ground)" />
          <ViewportPortal>
            <GuideLines guides={guides} zoom={zoom} />
          </ViewportPortal>
          {addNext && pendingFrom && (
            <PendingConnector
              from={pendingFrom}
              fromSide={addNext.request.sourceSide}
              to={addNext.request.at}
              routing={addNext.request.routing}
              avoid={pendingAvoid}
            />
          )}
          {children}
          {/* EXTENSION POINT (FE-05, things to fix): red outlines come in through nodeErrors already. */}
        </ReactFlow>
        {addNext && (
          <AddNextMenu
            stage={stage}
            request={addNext.request}
            x={addNext.x}
            y={addNext.y}
            items={addNextItems}
            more={addNextMore}
            onChoose={chooseAddNext}
            onClose={closeAddNext}
          />
        )}
        <EdgeFade />
        {showBar && <SelectionBar editor={editor} nodeIds={toolbarIds} />}
        <ConnectorRefusalTip />
      </div>
      </ConnectorUiContext.Provider>
    </FlowEditorContext.Provider>
  );
};

const GuideLines: React.FC<{ guides: Guide[]; zoom: number }> = ({ guides, zoom }) => {
  if (!guides.length) return null;
  const w = 1 / zoom;
  return (
    <>
      {guides.map((g, i) => (
        <div
          key={`${g.orientation}-${g.pos}-${i}`}
          className="fe-guide"
          style={
            g.orientation === 'v'
              ? { left: g.pos - w / 2, top: g.from, width: w, height: g.to - g.from }
              : { top: g.pos - w / 2, left: g.from, height: w, width: g.to - g.from }
          }
        />
      ))}
    </>
  );
};

/**
 * The floating bar over a box selection: "Duplicate", "Delete", "Align", "Tidy". Above the
 * selection's bounding box with an 8 px gap, below it when there is no room, never over it
 * (floatingBarPlace.ts). Screen pixels, so it stays the same size at any zoom.
 */
const SelectionBar: React.FC<{ editor: EditorStore; nodeIds: string[] }> = ({ editor, nodeIds }) => {
  const key = nodeIds.join('|');
  const rect = useStore(
    useCallback(
      (st) => {
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const id of key.split('|')) {
          const n = st.nodeLookup.get(id);
          if (!n) continue;
          const { x, y } = n.internals.positionAbsolute;
          minX = Math.min(minX, x);
          minY = Math.min(minY, y);
          maxX = Math.max(maxX, x + (n.measured?.width ?? 0));
          maxY = Math.max(maxY, y + (n.measured?.height ?? 0));
        }
        if (!Number.isFinite(minX)) return '';
        const [tx, ty, z] = st.transform;
        return [minX * z + tx, minY * z + ty, (maxX - minX) * z, (maxY - minY) * z, st.width, st.height].map(Math.round).join(',');
      },
      [key]
    )
  );
  const barRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const el = barRef.current;
    if (!el) return;
    const measure = () => setSize((prev) => (prev && prev.w === el.offsetWidth && prev.h === el.offsetHeight ? prev : { w: el.offsetWidth, h: el.offsetHeight }));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  if (!rect) return null;
  const [x, y, w, h, vw, vh] = rect.split(',').map(Number);
  const place = size ? placeFloatingBar({ x, y, w, h }, size, vw, vh) : null;
  return (
    <div
      ref={barRef}
      className={`fe-floating-bar fe-selection-bar nodrag nopan ${place ? `is-${place.side}` : ''}`}
      style={place ? { transform: `translate(${place.x}px, ${place.y}px)` } : { visibility: 'hidden' }}
      onPointerDown={(e) => e.stopPropagation()}
      data-side={place?.side}
    >
      <button type="button" onClick={() => duplicateSelection(editor)}>
        Duplicate
      </button>
      <button type="button" onClick={() => deleteSelection(editor)}>
        Delete
      </button>
      <SelectionArrangeButtons editor={editor} />
    </div>
  );
};

/**
 * A soft fade on each edge of the canvas that has boxes beyond it (polish round A): with the
 * minimap, the cue that more of the flow lies that way, so a box cut by the edge never looks
 * like a mistake.
 */
const EdgeFade: React.FC = () => {
  const flags = useStore(
    useCallback((st) => {
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const n of st.nodeLookup.values()) {
        if (n.id.startsWith(GHOST_PREFIX)) continue;
        const { x, y } = n.internals.positionAbsolute;
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x + (n.measured?.width ?? 0));
        maxY = Math.max(maxY, y + (n.measured?.height ?? 0));
      }
      if (!Number.isFinite(minX) || !st.width) return '';
      const [x, y, zoom] = st.transform;
      const o = overflowSides({ x: minX, y: minY, w: maxX - minX, h: maxY - minY }, { x, y, zoom }, { w: st.width, h: st.height });
      return (['left', 'right', 'top', 'bottom'] as const).filter((k) => o[k]).join(' ');
    }, [])
  );
  return (
    <>
      {(['left', 'right', 'top', 'bottom'] as const).map((side) => (
        <div key={side} aria-hidden="true" className={`fe-edge-fade is-${side} ${flags.includes(side) ? 'is-on' : ''}`} />
      ))}
    </>
  );
};
