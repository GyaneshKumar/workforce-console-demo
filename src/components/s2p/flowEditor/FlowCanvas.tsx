import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  applyEdgeChanges,
  applyNodeChanges,
  Background,
  BackgroundVariant,
  ConnectionMode,
  NodeToolbar,
  Position,
  ReactFlow,
  SelectionMode,
  ViewportPortal,
  useReactFlow,
  useStore,
  type Connection,
  type EdgeChange,
  type NodeChange,
  type OnNodeDrag,
} from '@xyflow/react';
import type { S2PBoxSide } from '../../../data/s2pStageWorkflows';
import { useEditorState, objectsPhrase, type EditorStore } from './editorStore';
import {
  BoxDataCache,
  GHOST_PREFIX,
  nodeRect,
  SIDES,
  stageToEdges,
  stageToNodes,
  type BoxNode,
  type ConnectorEdge,
} from './flowMapping';
import { FlowBoxNode } from './FlowBoxNode';
import { FlowArrowMarkers, FlowConnectorEdge } from './FlowConnectorEdge';
import { FlowEditorContext, type FlowEditorContextValue } from './editorContext';
import { alignToNeighbours, GUIDE_THRESHOLD_PX, type Guide, type Rect } from './alignmentGuides';
import { BOX_ESTIMATED_H, snapToGrid } from './boxGeometry';
import { connect, copyFragment, moveNodes, pasteFragment, patchNode } from './stageOps';
import { FIT_PADDING, useCanvasKeyboard } from './useCanvasKeyboard';
import { deleteSelection, duplicateSelection } from './selectionActions';
import { SelectionArrangeButtons } from './FlowArrangeMenus';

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
}

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

function asSide(handle: string | null | undefined): S2PBoxSide | undefined {
  return SIDES.find((side) => side === handle);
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

  const onConnect = useCallback(
    (conn: Connection) => {
      const current = editor.getState().stage;
      const result = connect(current, {
        sourceId: conn.source,
        targetId: conn.target,
        sourceSide: asSide(conn.sourceHandle),
        targetSide: asSide(conn.targetHandle),
        routing: defaultRouting,
      });
      if (!result.connectorId) return;
      if (result.stage === current) {
        editor.select({ nodeIds: [], connectorIds: [result.connectorId] });
        return;
      }
      const a = current.nodes.find((n) => n.id === conn.source)?.title ?? '';
      const b = current.nodes.find((n) => n.id === conn.target)?.title ?? '';
      editor.apply(`connect "${a}" to "${b}"`, () => result.stage, {
        select: { nodeIds: [], connectorIds: [result.connectorId] },
      });
    },
    [defaultRouting, editor]
  );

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
      <div
        ref={canvasRef}
        className={`fe-canvas ${tool === 'pan' ? 'is-pan-tool' : ''}`}
        onPointerMove={onPointerMove}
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
          onConnect={onConnect}
          connectionMode={ConnectionMode.Loose}
          connectionRadius={28}
          isValidConnection={(c) => c.source !== c.target}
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
          fitView
          fitViewOptions={{ padding: FIT_PADDING, minZoom: 0.5, maxZoom: 1 }}
          proOptions={{ hideAttribution: false }}
        >
          <Background variant={BackgroundVariant.Dots} gap={16} size={1.4} color="var(--wc-line-strong)" bgColor="var(--wc-ground)" />
          <ViewportPortal>
            <GuideLines guides={guides} zoom={zoom} />
          </ViewportPortal>
          <NodeToolbar nodeId={toolbarIds} isVisible={showBar} position={Position.Top} offset={14} className="fe-floating-bar">
            <button type="button" onClick={() => duplicateSelection(editor)}>
              Duplicate
            </button>
            <button type="button" onClick={() => deleteSelection(editor)}>
              Delete
            </button>
            <SelectionArrangeButtons editor={editor} />
          </NodeToolbar>
          {children}
          {/* EXTENSION POINT (FE-05, things to fix): red outlines come in through nodeErrors already. */}
        </ReactFlow>
      </div>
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
