import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bot,
  Cog,
  Globe,
  Lock,
  Maximize2,
  Trash2,
  User,
  UserCheck,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { StepRunPhase } from '../../../data/s2pFlowData';
import {
  S2PNodeKind,
  S2PStageConnector,
  S2PStageNode,
  S2PStageWorkflow,
  STAGE_BOX_H_COMPACT,
  STAGE_BOX_H_WORKINGS,
  STAGE_BOX_W,
  STAGE_DIAMOND_H,
  STAGE_DIAMOND_W,
} from '../../../data/s2pStageWorkflows';

interface S2PStageCanvasProps {
  stage: S2PStageWorkflow;
  isEditing: boolean;
  showWorkings: boolean;
  stepPhases: Record<string, StepRunPhase>;
  selectedViewNodeId: string | null;
  selectedEditNodeId: string | null;
  selectedEditConnectorId: string | null;
  nodeErrors: Record<string, string[]>;
  connectMode: boolean;
  tourTargetId?: string;
  getCenterDropRef?: React.MutableRefObject<((kind: S2PNodeKind) => { x: number; y: number }) | null>;
  onSelectViewNode: (node: S2PStageNode) => void;
  onSelectEditNode: (nodeId: string | null) => void;
  onSelectEditConnector: (connectorId: string | null) => void;
  onMoveNode: (nodeId: string, x: number, y: number) => void;
  onDeleteNode: (nodeId: string) => void;
  onCreateConnector: (
    sourceId: string,
    targetId: string,
    sourceBranch: 'out' | 'yes' | 'no'
  ) => void;
  onDropPaletteNode: (kind: S2PNodeKind, x: number, y: number) => void;
}

function getNodeDimensions(node: S2PStageNode, showWorkings: boolean) {
  if (node.nodeKind === 'decision') {
    return { w: STAGE_DIAMOND_W, h: STAGE_DIAMOND_H };
  }
  return {
    w: STAGE_BOX_W,
    h: showWorkings ? STAGE_BOX_H_WORKINGS : STAGE_BOX_H_COMPACT,
  };
}

function getHandlePos(
  node: S2PStageNode,
  side: 'in' | 'out' | 'yes' | 'no',
  showWorkings: boolean
): { x: number; y: number } {
  const { w, h } = getNodeDimensions(node, showWorkings);
  if (side === 'in') return { x: node.x, y: node.y + h / 2 };
  if (side === 'no' && node.nodeKind === 'decision') {
    return { x: node.x + w / 2, y: node.y + h };
  }
  return { x: node.x + w, y: node.y + h / 2 };
}

function buildConnectorPath(
  conn: S2PStageConnector,
  sourceNode: S2PStageNode,
  targetNode: S2PStageNode,
  showWorkings: boolean,
  dashedBackIndex: number
): { d: string; labelX: number; labelY: number } {
  const srcDim = getNodeDimensions(sourceNode, showWorkings);
  const tgtDim = getNodeDimensions(targetNode, showWorkings);

  if (conn.dashed) {
    const sx = sourceNode.x + srcDim.w * 0.65;
    const sy = sourceNode.y + srcDim.h;
    const tx =
      sourceNode.id === targetNode.id
        ? targetNode.x + tgtDim.w * 0.35
        : targetNode.x + tgtDim.w * 0.5;
    const ty = targetNode.y + tgtDim.h;
    const laneY = Math.max(sy, ty) + 36 + dashedBackIndex * 36;
    return {
      d: `M ${sx} ${sy} L ${sx} ${laneY} L ${tx} ${laneY} L ${tx} ${ty + 6}`,
      labelX: (sx + tx) / 2,
      labelY: laneY,
    };
  }

  const branch = conn.sourceBranch ?? 'out';
  const start = getHandlePos(sourceNode, branch, showWorkings);
  const end = getHandlePos(targetNode, 'in', showWorkings);

  // Pull arrow end slightly short for crisp arrowhead
  const tx = end.x - 5;
  const ty = end.y;

  if (branch === 'no' && sourceNode.nodeKind === 'decision') {
    const c1x = start.x;
    const c1y = start.y + 52;
    const c2x = tx - Math.max(48, Math.abs(tx - start.x) * 0.4);
    const c2y = ty;
    const labelX = 0.125 * start.x + 0.375 * c1x + 0.375 * c2x + 0.125 * tx;
    const labelY = 0.125 * start.y + 0.375 * c1y + 0.375 * c2y + 0.125 * ty;
    return {
      d: `M ${start.x} ${start.y} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${tx} ${ty}`,
      labelX,
      labelY,
    };
  }

  // Standard forward/rightward or looping bezier
  if (tx >= start.x + 12) {
    const dx = Math.max(44, (tx - start.x) * 0.45);
    const c1x = start.x + dx;
    const c1y = start.y;
    const c2x = tx - dx;
    const c2y = ty;
    const labelX = (start.x + tx) / 2;
    const labelY = 0.125 * start.y + 0.375 * c1y + 0.375 * c2y + 0.125 * ty;
    return {
      d: `M ${start.x} ${start.y} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${tx} ${ty}`,
      labelX,
      labelY,
    };
  }

  // If target was dragged to the left of source, arc cleanly underneath/above
  const detourY = Math.max(sourceNode.y + srcDim.h, targetNode.y + tgtDim.h) + 46;
  return {
    d: `M ${start.x} ${start.y} L ${start.x + 28} ${start.y} L ${start.x + 28} ${detourY} L ${tx - 24} ${detourY} L ${tx - 24} ${ty} L ${tx} ${ty}`,
    labelX: (start.x + tx) / 2,
    labelY: detourY,
  };
}

/** Lowest zoom of the editor canvas, shared by Zoom to fit and Zoom out. */
const MIN_ZOOM = 0.15;
/** Smallest zoom the editor opens at; a longer stage opens here with its first steps in view. */
const READABLE_ZOOM = 0.3;

export const S2PStageCanvas: React.FC<S2PStageCanvasProps> = ({
  stage,
  isEditing,
  showWorkings,
  stepPhases,
  selectedViewNodeId,
  selectedEditNodeId,
  selectedEditConnectorId,
  nodeErrors,
  connectMode,
  tourTargetId,
  getCenterDropRef,
  onSelectViewNode,
  onSelectEditNode,
  onSelectEditConnector,
  onMoveNode,
  onDeleteNode,
  onCreateConnector,
  onDropPaletteNode,
}) => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const viewScrollRef = useRef<HTMLDivElement | null>(null);
  const userAdjustedViewportRef = useRef<boolean>(false);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);

  // Edit mode viewport zoom & pan
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 24, y: 20 });

  // Node drag state
  const dragNodeRef = useRef<{
    nodeId: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  // Canvas pan drag state
  const panDragRef = useRef<{
    startClientX: number;
    startClientY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);

  // Connector draw drag state
  const [connectDraft, setConnectDraft] = useState<{
    sourceId: string;
    sourceBranch: 'out' | 'yes' | 'no';
    startX: number;
    startY: number;
    curX: number;
    curY: number;
  } | null>(null);
  const [hoverTargetNodeId, setHoverTargetNodeId] = useState<string | null>(null);
  const [pendingConnectSource, setPendingConnectSource] = useState<{
    sourceId: string;
    branch: 'out' | 'yes' | 'no';
  } | null>(null);

  useEffect(() => {
    if (!connectMode) {
      setPendingConnectSource(null);
    }
  }, [connectMode]);

  // Auto-scroll tour anchor into view in View Mode
  useEffect(() => {
    if (isEditing || !tourTargetId) return;
    const container = viewScrollRef.current;
    if (!container) return;
    const el = container.querySelector(`[data-tour="${tourTargetId}"]`);
    if (el instanceof HTMLElement) {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }, [isEditing, tourTargetId, stage.stageIndex]);

  const worldBounds = useMemo(() => {
    if (stage.nodes.length === 0) {
      return { minX: 0, minY: 0, maxX: 860, maxY: 380, width: 860, height: 380 };
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = 0;
    let maxY = 0;
    for (const node of stage.nodes) {
      const { w, h } = getNodeDimensions(node, showWorkings);
      minX = Math.min(minX, node.x);
      minY = Math.min(minY, node.y);
      maxX = Math.max(maxX, node.x + w);
      maxY = Math.max(maxY, node.y + h);
    }
    const dashedCount = stage.connectors.filter((c) => c.dashed).length;
    const extraBottom = dashedCount > 0 ? 52 + dashedCount * 36 : 44;
    return {
      minX,
      minY,
      maxX: maxX + 48,
      maxY: maxY + extraBottom,
      width: Math.max(820, maxX + 48),
      height: Math.max(330, maxY + extraBottom),
    };
  }, [stage.nodes, stage.connectors, showWorkings]);

  // "Zoom to fit" shows every step. On opening, a stage too long to fit at a readable size (stage 2
  // has nine steps in one row) opens at READABLE_ZOOM with its first steps in view, rather than
  // centred with both ends cut off (UI-15).
  const zoomToFit = useCallback((mode: 'fit' | 'open' = 'fit') => {
    const el = viewportRef.current;
    if (!el || stage.nodes.length === 0) {
      setZoom(1);
      setPan({ x: 20, y: 20 });
      return;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const minWorldX = Math.min(0, worldBounds.minX);
    const minWorldY = Math.min(0, worldBounds.minY);
    const contentW = Math.max(300, worldBounds.maxX - minWorldX);
    const contentH = Math.max(220, worldBounds.maxY - minWorldY);
    const pad = 28;
    const sx = (rect.width - pad * 2) / contentW;
    const sy = (rect.height - pad * 2) / contentH;
    const fit = Math.min(1.08, Math.min(sx, sy));
    const anchorStart = mode === 'open' && fit < READABLE_ZOOM;
    const nextZoom = Number(Math.max(anchorStart ? READABLE_ZOOM : MIN_ZOOM, fit).toFixed(2));
    const scaledW = contentW * nextZoom;
    const scaledH = contentH * nextZoom;
    setZoom(nextZoom);
    setPan({
      x: anchorStart
        ? Math.round(pad - Math.max(0, worldBounds.minX - pad) * nextZoom)
        : Math.round((rect.width - scaledW) / 2 - minWorldX * nextZoom),
      y: Math.round((rect.height - scaledH) / 2 - minWorldY * nextZoom),
    });
  }, [stage.nodes.length, worldBounds]);

  useEffect(() => {
    if (!isEditing) {
      userAdjustedViewportRef.current = false;
      return;
    }
    userAdjustedViewportRef.current = false;
    const fitNow = () => {
      if (!userAdjustedViewportRef.current) {
        zoomToFit('open');
      }
    };
    const rafId = window.requestAnimationFrame(fitNow);
    const settleId = window.setTimeout(fitNow, 60);
    const el = viewportRef.current;
    let ro: ResizeObserver | null = null;
    if (el && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => fitNow());
      ro.observe(el);
    }
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(settleId);
      ro?.disconnect();
    };
  }, [isEditing, stage.stageIndex, zoomToFit]);

  // Expose visible canvas center in world coordinates for palette quick-add
  useEffect(() => {
    if (!getCenterDropRef) return;
    getCenterDropRef.current = (kind: S2PNodeKind) => {
      const el = viewportRef.current;
      const w = kind === 'decision' ? STAGE_DIAMOND_W : STAGE_BOX_W;
      const h =
        kind === 'decision'
          ? STAGE_DIAMOND_H
          : showWorkings
            ? STAGE_BOX_H_WORKINGS
            : STAGE_BOX_H_COMPACT;
      if (!el) return { x: 160, y: 80 };
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return { x: 160, y: 80 };
      const worldCenterX = (rect.width / 2 - pan.x) / zoom;
      const worldCenterY = (rect.height / 2 - pan.y) / zoom;
      let x = Math.max(16, Math.round((worldCenterX - w / 2) / 8) * 8);
      let y = Math.max(16, Math.round((worldCenterY - h / 2) / 8) * 8);
      let attempts = 0;
      while (
        attempts < 8 &&
        stage.nodes.some((n) => Math.abs(n.x - x) < 28 && Math.abs(n.y - y) < 28)
      ) {
        x += 24;
        y += 24;
        attempts += 1;
      }
      return { x, y };
    };
    return () => {
      getCenterDropRef.current = null;
    };
  }, [getCenterDropRef, pan.x, pan.y, zoom, showWorkings, stage.nodes]);

  const clientToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const el = viewportRef.current;
      if (!el) return { x: 40, y: 40 };
      const rect = el.getBoundingClientRect();
      return {
        x: (clientX - rect.left - pan.x) / zoom,
        y: (clientY - rect.top - pan.y) / zoom,
      };
    },
    [pan.x, pan.y, zoom]
  );

  // Global pointer move & pointer up listeners during drag/connect/pan
  useEffect(() => {
    if (!isEditing) return;

    const handleWindowMove = (e: PointerEvent) => {
      if (dragNodeRef.current) {
        const drag = dragNodeRef.current;
        const dx = (e.clientX - drag.startClientX) / zoom;
        const dy = (e.clientY - drag.startClientY) / zoom;
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
          drag.moved = true;
        }
        const snappedX = Math.max(12, Math.round((drag.origX + dx) / 8) * 8);
        const snappedY = Math.max(12, Math.round((drag.origY + dy) / 8) * 8);
        onMoveNode(drag.nodeId, snappedX, snappedY);
        return;
      }

      if (panDragRef.current) {
        const p = panDragRef.current;
        if (
          Math.abs(e.clientX - p.startClientX) > 2 ||
          Math.abs(e.clientY - p.startClientY) > 2
        ) {
          userAdjustedViewportRef.current = true;
        }
        setPan({
          x: p.origPanX + (e.clientX - p.startClientX),
          y: p.origPanY + (e.clientY - p.startClientY),
        });
        return;
      }

      if (connectDraft) {
        const worldPt = clientToWorld(e.clientX, e.clientY);
        setConnectDraft((prev) =>
          prev ? { ...prev, curX: worldPt.x, curY: worldPt.y } : null
        );
        // Hit-test target nodes
        const hit = stage.nodes.find((n) => {
          if (n.id === connectDraft.sourceId) return false;
          const dim = getNodeDimensions(n, showWorkings);
          return (
            worldPt.x >= n.x - 14 &&
            worldPt.x <= n.x + dim.w + 14 &&
            worldPt.y >= n.y - 14 &&
            worldPt.y <= n.y + dim.h + 14
          );
        });
        setHoverTargetNodeId(hit ? hit.id : null);
      }
    };

    const handleWindowUp = () => {
      if (dragNodeRef.current) {
        dragNodeRef.current = null;
      }
      if (panDragRef.current) {
        panDragRef.current = null;
      }
      if (connectDraft) {
        if (hoverTargetNodeId && hoverTargetNodeId !== connectDraft.sourceId) {
          onCreateConnector(
            connectDraft.sourceId,
            hoverTargetNodeId,
            connectDraft.sourceBranch
          );
        }
        setConnectDraft(null);
        setHoverTargetNodeId(null);
      }
    };

    window.addEventListener('pointermove', handleWindowMove);
    window.addEventListener('pointerup', handleWindowUp);
    return () => {
      window.removeEventListener('pointermove', handleWindowMove);
      window.removeEventListener('pointerup', handleWindowUp);
    };
  }, [
    isEditing,
    zoom,
    connectDraft,
    hoverTargetNodeId,
    stage.nodes,
    showWorkings,
    clientToWorld,
    onMoveNode,
    onCreateConnector,
  ]);

  const nodeMap = useMemo(
    () => new Map(stage.nodes.map((n) => [n.id, n])),
    [stage.nodes]
  );

  const isConnectorHighlighted = (c: S2PStageConnector) => {
    if (isEditing) {
      return (
        selectedEditConnectorId === c.id ||
        selectedEditNodeId === c.sourceId ||
        selectedEditNodeId === c.targetId ||
        (hoveredNodeId !== null &&
          (hoveredNodeId === c.sourceId || hoveredNodeId === c.targetId))
      );
    }
    return (
      hoveredNodeId !== null &&
      (hoveredNodeId === c.sourceId || hoveredNodeId === c.targetId)
    );
  };

  let dashedCounter = 0;

  const renderConnectorsSvg = (width: number, height: number) => (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={`absolute inset-0 ${isEditing ? 'pointer-events-auto' : 'pointer-events-none'}`}
      style={{ overflow: 'visible' }}
      aria-hidden={!isEditing}
    >
      <defs>
        <marker
          id={`s2p-ed-arrow-def-${stage.stageIndex}`}
          markerWidth="8"
          markerHeight="8"
          refX="7"
          refY="4"
          orient="auto"
        >
          <path d="M0,1 L7,4 L0,7 Z" fill="var(--wc-edge)" />
        </marker>
        <marker
          id={`s2p-ed-arrow-act-${stage.stageIndex}`}
          markerWidth="9"
          markerHeight="9"
          refX="8"
          refY="4.5"
          orient="auto"
        >
          <path d="M0,1 L8,4.5 L0,8 Z" fill="var(--wc-ink)" />
        </marker>
      </defs>

      {stage.connectors.map((conn) => {
        const src = nodeMap.get(conn.sourceId);
        const tgt = nodeMap.get(conn.targetId);
        if (!src || !tgt) return null;

        const backIdx = conn.dashed ? dashedCounter++ : 0;
        const { d, labelX, labelY } = buildConnectorPath(
          conn,
          src,
          tgt,
          showWorkings,
          backIdx
        );
        const highlighted = isConnectorHighlighted(conn);
        const isSelected = isEditing && selectedEditConnectorId === conn.id;
        const displayLabel = conn.label || 'hand-off';
        const pillW = Math.min(220, Math.max(54, displayLabel.length * 7.2 + 20));

        return (
          <g
            key={conn.id}
            onClick={(e) => {
              if (!isEditing) return;
              e.stopPropagation();
              onSelectEditNode(null);
              onSelectEditConnector(conn.id);
            }}
            className={isEditing ? 'cursor-pointer' : undefined}
          >
            {isEditing && (
              <path
                d={d}
                fill="none"
                stroke="transparent"
                strokeWidth={16}
                style={{ pointerEvents: 'stroke' }}
              />
            )}
            <path
              d={d}
              fill="none"
              stroke={
                isSelected || highlighted
                  ? 'var(--wc-ink)'
                  : 'var(--wc-edge)'
              }
              strokeWidth={isSelected ? 2.6 : highlighted ? 2.2 : 1.5}
              strokeDasharray={conn.dashed ? '6 5' : undefined}
              markerEnd={
                isSelected || highlighted
                  ? `url(#s2p-ed-arrow-act-${stage.stageIndex})`
                  : `url(#s2p-ed-arrow-def-${stage.stageIndex})`
              }
            />
            {displayLabel && (
              <g style={{ pointerEvents: isEditing ? 'all' : 'none' }}>
                <rect
                  x={labelX - pillW / 2}
                  y={labelY - 12}
                  width={pillW}
                  height={23}
                  rx="6"
                  style={{ fill: 'var(--wc-card)' }}
                  fillOpacity="0.98"
                  stroke={
                    isSelected
                      ? 'var(--wc-ink)'
                      : highlighted
                        ? 'var(--wc-ink)'
                        : 'var(--wc-ink-faint)'
                  }
                  strokeWidth={isSelected ? 1.8 : highlighted ? 1.2 : 0.9}
                />
                <text
                  x={labelX}
                  y={labelY + 3.5}
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight={isSelected || highlighted ? '600' : '500'}
                  fill="var(--wc-ink)"
                >
                  {displayLabel}
                </text>
              </g>
            )}
          </g>
        );
      })}

      {/* Live drag-to-connect preview line */}
      {isEditing && connectDraft && (
        <path
          d={`M ${connectDraft.startX} ${connectDraft.startY} L ${connectDraft.curX} ${connectDraft.curY}`}
          fill="none"
          stroke="var(--wc-ink)"
          strokeWidth={2}
          strokeDasharray="5 4"
          markerEnd={`url(#s2p-ed-arrow-act-${stage.stageIndex})`}
          style={{ pointerEvents: 'none' }}
        />
      )}
    </svg>
  );

  const renderNodeCard = (node: S2PStageNode) => {
    const dim = getNodeDimensions(node, showWorkings);
    const phase: StepRunPhase = stepPhases[node.id] ?? 'idle';
    const errors = nodeErrors[node.id] ?? [];
    const hasError = isEditing && errors.length > 0;
    const isSelected = isEditing
      ? selectedEditNodeId === node.id
      : selectedViewNodeId === node.id;
    const isHovered = hoveredNodeId === node.id;
    const isConnectTarget = isEditing && hoverTargetNodeId === node.id;
    const isPendingConnectSource =
      isEditing && pendingConnectSource?.sourceId === node.id;

    const handleStartConnectorDrag = (
      e: React.PointerEvent,
      branch: 'out' | 'yes' | 'no'
    ) => {
      e.stopPropagation();
      e.preventDefault();
      if (connectMode) {
        setPendingConnectSource({ sourceId: node.id, branch });
        return;
      }
      const anchor = getHandlePos(node, branch, showWorkings);
      setConnectDraft({
        sourceId: node.id,
        sourceBranch: branch,
        startX: anchor.x,
        startY: anchor.y,
        curX: anchor.x,
        curY: anchor.y,
      });
    };

    // Selecting a step: shared by the pointer and the keyboard (Enter or Space on the focused step).
    // Returns true when the step was selected for editing, so the pointer path can start a drag.
    const selectNode = (): boolean => {
      if (!isEditing) {
        onSelectViewNode(node);
        return false;
      }

      if (connectMode || pendingConnectSource) {
        if (!pendingConnectSource) {
          setPendingConnectSource({
            sourceId: node.id,
            branch: node.nodeKind === 'decision' ? 'yes' : 'out',
          });
          onSelectEditNode(node.id);
          onSelectEditConnector(null);
        } else if (pendingConnectSource.sourceId !== node.id) {
          onCreateConnector(
            pendingConnectSource.sourceId,
            node.id,
            pendingConnectSource.branch
          );
          setPendingConnectSource(null);
        } else {
          setPendingConnectSource(null);
        }
        return false;
      }

      onSelectEditConnector(null);
      onSelectEditNode(node.id);
      return true;
    };

    // Keyboard path for the output handles: Enter or Space picks the handle as the start of a
    // connector, then Enter on another step finishes it (the same as Connect mode with a pointer).
    const keyboardConnectProps = (branch: 'out' | 'yes' | 'no') => ({
      onClick: (e: React.MouseEvent) => {
        if (e.detail !== 0) return;
        e.stopPropagation();
        setPendingConnectSource({ sourceId: node.id, branch });
      },
      'aria-pressed': pendingConnectSource?.sourceId === node.id && pendingConnectSource.branch === branch,
    });

    const handleNodePointerDown = (e: React.PointerEvent) => {
      if ((e.target as HTMLElement).closest('button[data-node-action="delete"]')) {
        return;
      }
      e.stopPropagation();
      if (!selectNode()) return;

      dragNodeRef.current = {
        nodeId: node.id,
        startClientX: e.clientX,
        startClientY: e.clientY,
        origX: node.x,
        origY: node.y,
        moved: false,
      };
    };

    const nodeKeyboardProps = {
      // View mode: a plain button. Edit mode holds the delete and connect buttons inside the step,
      // so the step is a focusable group rather than a button with buttons nested in it.
      role: isEditing ? ('group' as const) : ('button' as const),
      tabIndex: 0,
      'aria-label': `Step ${node.code}: ${node.title}${isEditing && isSelected ? ', selected' : ''}`,
      'aria-pressed': isEditing ? undefined : isSelected,
      onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectNode();
        }
      },
      onFocus: () => setHoveredNodeId(node.id),
      onBlur: () => setHoveredNodeId(null),
    };

    // DECISION DIAMOND RENDERING
    if (node.nodeKind === 'decision') {
      const condSummary = node.condition
        ? `${node.condition.field} ${node.condition.operator} ${node.condition.value}${node.condition.secondaryClause ? ` ${node.condition.secondaryClause}` : ''}`
        : '';

      return (
        <div
          key={node.id}
          data-tour={node.tourAnchorId}
          {...nodeKeyboardProps}
          onPointerDown={handleNodePointerDown}
          onMouseEnter={() => setHoveredNodeId(node.id)}
          onMouseLeave={() => setHoveredNodeId(null)}
          style={{
            position: 'absolute',
            left: `${node.x}px`,
            top: `${node.y}px`,
            width: `${dim.w}px`,
            height: `${dim.h}px`,
            userSelect: 'none',
          }}
          className={`${isEditing ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'} group`}
        >
          <svg
            width={dim.w}
            height={dim.h}
            viewBox={`0 0 ${dim.w} ${dim.h}`}
            className="absolute inset-0 overflow-visible"
            aria-hidden="true"
          >
            <polygon
              points={`${dim.w / 2},4 ${dim.w - 4},${dim.h / 2} ${dim.w / 2},${dim.h - 4} 4,${dim.h / 2}`}
              stroke={
                hasError
                  ? 'var(--wc-brick)'
                  : isSelected || isConnectTarget || isPendingConnectSource
                    ? 'var(--wc-ink)'
                    : 'var(--wc-ink)'
              }
              strokeWidth={isSelected || hasError ? 2.5 : 1.5}
              style={{
                fill: 'var(--wc-card)',
                filter: isSelected
                  ? 'drop-shadow(0 3px 10px var(--wc-tour-scrim))'
                  : 'drop-shadow(0 1px 4px var(--wc-shadow-color))',
              }}
            />
          </svg>

          <div className="relative z-10 w-full h-full flex flex-col items-center justify-center text-center px-9 py-4">
            <span
              className="text-[11px] font-medium tabular-nums"
              style={{ color: 'var(--wc-navy-muted)' }}
            >
              {node.code} · Decision
            </span>
            <div className="text-[13px] font-medium leading-tight mt-0.5 line-clamp-2">
              {node.title}
            </div>
            {showWorkings && condSummary && (
              <div
                className="text-[10.5px] leading-tight mt-1 line-clamp-1"
                style={{ color: 'var(--wc-navy-muted)' }}
              >
                {condSummary}
              </div>
            )}
          </div>

          {isEditing && isSelected && (
            <button
              type="button"
              data-node-action="delete"
              onClick={(e) => {
                e.stopPropagation();
                onDeleteNode(node.id);
              }}
              aria-label={`Delete ${node.title}`}
              title="Delete node"
              className="absolute -top-2 -right-2 z-20 w-6 h-6 rounded-full flex items-center justify-center cursor-pointer"
              style={{
                backgroundColor: 'var(--wc-card)',
                border: '1px solid var(--wc-border-strong)',
                color: 'var(--wc-navy)',
                boxShadow: 'var(--wc-shadow-card)',
              }}
            >
              <Trash2 size={12} />
            </button>
          )}

          {/* Input & Yes/No output handles in Edit mode */}
          {isEditing && (
            <>
              <div
                title="Input handle"
                className="absolute z-20 rounded-full"
                style={{
                  left: -6,
                  top: dim.h / 2 - 6,
                  width: 12,
                  height: 12,
                  backgroundColor: isConnectTarget ? 'var(--wc-primary)' : 'var(--wc-card)',
                  border: '2px solid var(--wc-primary)',
                }}
              />
              <button
                type="button"
                data-node-action="delete"
                onPointerDown={(e) => handleStartConnectorDrag(e, 'yes')}
                {...keyboardConnectProps('yes')}
                title={`Drag from ${node.yesLabel || 'Yes'} output`}
                aria-label={`Connect from ${node.title}, ${node.yesLabel || 'Yes'} branch`}
                className="absolute z-20 flex items-center gap-1 cursor-crosshair"
                style={{
                  right: -6,
                  top: dim.h / 2 - 7,
                }}
              >
                <span
                  className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[var(--wc-card)] border"
                  style={{
                    borderColor: 'var(--wc-border-strong)',
                    color: 'var(--wc-navy)',
                  }}
                >
                  {node.yesLabel || 'Yes'}
                </span>
                <span
                  className="w-3.5 h-3.5 rounded-full shrink-0"
                  style={{
                    backgroundColor: 'var(--wc-navy)',
                    border: '2px solid var(--wc-card)',
                  }}
                />
              </button>
              <button
                type="button"
                data-node-action="delete"
                onPointerDown={(e) => handleStartConnectorDrag(e, 'no')}
                {...keyboardConnectProps('no')}
                title={`Drag from ${node.noLabel || 'No'} output`}
                aria-label={`Connect from ${node.title}, ${node.noLabel || 'No'} branch`}
                className="absolute z-20 flex flex-col items-center gap-0.5 cursor-crosshair"
                style={{
                  left: dim.w / 2 - 14,
                  bottom: -18,
                }}
              >
                <span
                  className="w-3.5 h-3.5 rounded-full shrink-0"
                  style={{
                    backgroundColor: 'var(--wc-navy)',
                    border: '2px solid var(--wc-card)',
                  }}
                />
                <span
                  className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[var(--wc-card)] border"
                  style={{
                    borderColor: 'var(--wc-border-strong)',
                    color: 'var(--wc-navy)',
                  }}
                >
                  {node.noLabel || 'No'}
                </span>
              </button>
            </>
          )}

          {hasError && (
            <div
              className="mt-1 px-2 py-1 text-[11px] font-medium flex items-center gap-1 wc-control"
              style={{
                backgroundColor: 'var(--wc-card)',
                border: '1.5px solid var(--wc-brick)',
                color: 'var(--wc-brick)',
              }}
            >
              <AlertCircle size={12} className="shrink-0" />
              <span className="truncate" title={errors.join(' · ')}>
                {errors[0]}
              </span>
            </div>
          )}
        </div>
      );
    }

    // STANDARD RECTANGULAR / ROUNDED-RECTANGLE NODES (Process, Invoke digital employee, Approval)
    const isDigital =
      node.nodeKind === 'invoke-digital' ||
      (node.nodeKind === 'process' && node.performedBy === 'Digital employee');
    const isApproval = node.nodeKind === 'approval';
    const isPerson =
      isApproval || (node.nodeKind === 'process' && node.performedBy === 'Person');
    const isExternal = node.nodeKind === 'process' && node.performedBy === 'External';
    const isInactiveDigital = isDigital && !node.live;

    let borderStyle: 'solid' | 'dashed' = 'solid';
    let borderColor = 'var(--wc-border-strong)';
    let borderWidth = '1px';

    if (hasError) {
      borderColor = 'var(--wc-brick)';
      borderWidth = '2px';
    } else if (isInactiveDigital) {
      borderColor = 'var(--wc-border-dashed)';
      borderStyle = 'dashed';
      borderWidth = '1.5px';
    } else if (isDigital) {
      borderColor = 'var(--wc-navy)';
      borderWidth = '2px';
    } else if (isApproval) {
      borderColor = 'var(--wc-navy)';
      borderWidth = '1.5px';
    } else if (isPerson) {
      borderColor = 'var(--wc-navy)';
      borderWidth = '1px';
    } else if (isExternal) {
      borderColor = 'var(--wc-border-dashed)';
      borderStyle = 'dashed';
      borderWidth = '1.5px';
    }

    const Icon = isDigital
      ? Bot
      : isApproval
        ? UserCheck
        : isPerson
          ? User
          : isExternal
            ? Globe
            : Cog;

    // Kiran 14.3 point 6: the published step names its digital employee and how it is done now.
    const subtitle = node.nodeKind === 'invoke-digital'
        ? node.digitalEmployee || 'Digital employee'
        : node.nodeKind === 'approval'
          ? `Approver: ${node.approver || 'Unassigned'}`
          : node.performerName || node.performedBy || 'Process step';

    const secondaryLine = node.disabledLine
      ? null
      : node.nodeKind === 'invoke-digital' && node.action
        ? node.action
        : node.nodeKind === 'approval' && node.triggerCondition
          ? `If ${node.triggerCondition}`
          : null;

    const isFailed = phase === 'failed';
    const isBlocked = phase === 'blocked';
    const isRunning = phase === 'running';
    const isDone = phase === 'done';

    return (
      <div
        key={node.id}
        data-tour={node.tourAnchorId}
        {...nodeKeyboardProps}
        onPointerDown={handleNodePointerDown}
        onMouseEnter={() => setHoveredNodeId(node.id)}
        onMouseLeave={() => setHoveredNodeId(null)}
        style={{
          position: 'absolute',
          left: `${node.x}px`,
          top: `${node.y}px`,
          width: `${dim.w}px`,
          minHeight: `${dim.h}px`,
          userSelect: 'none',
        }}
        className={`${isEditing ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'}`}
      >
        <div
          className={`w-full h-full p-3 flex flex-col justify-between transition-shadow ${
            isRunning ? 'ring-2 ring-[var(--wc-primary)]/30 animate-pulse' : ''
          }`}
          style={{
            minHeight: `${dim.h}px`,
            borderRadius: isApproval ? '6px' : '14px',
            backgroundColor: 'var(--wc-card)',
            borderWidth,
            borderStyle,
            borderColor,
            boxShadow: isSelected
              ? '0 0 0 2px var(--wc-primary), var(--wc-shadow-hover)'
              : isConnectTarget || isPendingConnectSource
                ? '0 0 0 2px var(--wc-primary)'
                : isHovered
                  ? 'var(--wc-shadow-hover)'
                  : 'var(--wc-shadow-card)',
            color: isInactiveDigital ? 'var(--wc-navy-muted)' : 'var(--wc-navy)',
          }}
        >
          {/* Top metadata row */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-1.5 flex-wrap">
              <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium tabular-nums">
                <Icon size={15} aria-hidden="true" />
                <span>{node.code}</span>
              </span>

              <div className="flex items-center gap-1 flex-wrap">
                {node.nodeKind === 'approval' && (
                  <span className="wc-badge-data text-[11px] leading-none">
                    Approval
                  </span>
                )}
                {node.live && isDigital && !node.disabledLine && (
                  <span className="wc-badge text-[11px] leading-none">
                    <span className="wc-dot wc-dot-sage" aria-hidden="true" />
                    <span>Live</span>
                  </span>
                )}
                {node.disabledLine && isDigital && (
                  <span className="wc-chip wc-chip-amber text-[11px] leading-none" data-step-disabled>
                    {node.disabledChip ?? 'Disabled'}
                  </span>
                )}
                {isInactiveDigital && (
                  <span
                    className="wc-badge text-[11px] leading-none"
                    style={{
                      border: '1px dashed var(--wc-border-dashed)',
                      color: 'var(--wc-navy-muted)',
                      fontWeight: 400,
                    }}
                  >
                    Not onboarded
                  </span>
                )}
                {!isEditing && isBlocked && (
                  <span className="wc-badge text-[11px] leading-none">
                    <span className="wc-dot wc-dot-tan" aria-hidden="true" />
                    <Lock size={11} />
                    <span>Waiting on a person</span>
                  </span>
                )}
                {!isEditing && isFailed && (
                  <span className="wc-badge text-[11px] leading-none">
                    <span className="wc-dot wc-dot-brick" aria-hidden="true" />
                    <AlertCircle size={11} />
                    <span>Exception</span>
                  </span>
                )}
                {isEditing && isSelected && (
                  <button
                    type="button"
                    data-node-action="delete"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteNode(node.id);
                    }}
                    aria-label={`Delete ${node.title}`}
                    title="Delete node"
                    className="p-1 rounded hover:bg-[var(--wc-hover)] cursor-pointer"
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            </div>

            <div className="text-[14px] font-medium leading-snug break-words">
              {node.title}
            </div>

            <div
              className="text-[12.5px] leading-snug line-clamp-1"
              style={{ color: 'var(--wc-navy-muted)' }}
            >
              {subtitle}
            </div>

            {node.disabledLine && (
              <div className="text-[12px] font-medium leading-snug" style={{ color: 'var(--wc-accent-ink)' }} data-step-disabled-line>
                {node.disabledLine}
              </div>
            )}
            {secondaryLine && (
              <div
                className="text-[11.5px] leading-snug line-clamp-1"
                style={{ color: 'var(--wc-navy-muted)' }}
              >
                {secondaryLine}
              </div>
            )}
          </div>

          {/* Bottom footer: Run status or SLA/workings */}
          <div className="pt-1.5 space-y-1 min-w-0">
            {!isEditing && phase === 'pending' && (
              <div className="text-[12px]" style={{ color: 'var(--wc-navy-muted)' }}>
                Pending
              </div>
            )}
            {!isEditing && phase === 'running' && (
              <div className="text-[12px] font-medium" style={{ color: 'var(--wc-navy)' }}>
                Running...
              </div>
            )}
            {!isEditing && (isDone || isFailed || isBlocked) && (
              <div className="text-[12px] font-medium flex items-center justify-between gap-1.5 min-w-0">
                <span className="truncate">{node.doneHeadline || 'Completed'}</span>
                {node.pendingDecisionsAfterRun ? (
                  <span className="wc-badge tabular-nums shrink-0 leading-none">
                    <span className="wc-dot wc-dot-tan" aria-hidden="true" />
                    <span>{node.pendingDecisionsAfterRun}</span>
                  </span>
                ) : null}
              </div>
            )}
            {isEditing && (
              <div
                className="text-[11px] flex items-center justify-between gap-2 pt-1"
                style={{
                  borderTop: '1px solid var(--wc-border)',
                  color: 'var(--wc-navy-muted)',
                }}
              >
                <span className="truncate">{node.owner}</span>
                <span className="shrink-0 tabular-nums">SLA {node.slaHours}h</span>
              </div>
            )}
            {showWorkings && (
              <div
                className="mt-1 p-2 text-[11.5px] leading-snug wc-control line-clamp-3"
                style={{
                  backgroundColor: 'var(--wc-surface-subtle)',
                  border: '1px solid var(--wc-border)',
                  color: 'var(--wc-navy)',
                }}
              >
                {node.workings || node.description}
              </div>
            )}
          </div>
        </div>

        {/* Inline node validation error */}
        {hasError && (
          <div
            className="mt-1 px-2 py-1 text-[11px] font-medium flex items-center gap-1 wc-control"
            style={{
              backgroundColor: 'var(--wc-card)',
              border: '1.5px solid var(--wc-brick)',
              color: 'var(--wc-brick)',
            }}
          >
            <AlertCircle size={12} className="shrink-0" />
            <span className="truncate" title={errors.join(' · ')}>
              {errors[0]}
            </span>
          </div>
        )}

        {/* Input & Output handles in Edit mode */}
        {isEditing && (
          <>
            <div
              title="Input handle"
              className="absolute rounded-full"
              style={{
                left: -6,
                top: dim.h / 2 - 6,
                width: 12,
                height: 12,
                backgroundColor: isConnectTarget ? 'var(--wc-primary)' : 'var(--wc-card)',
                border: '2px solid var(--wc-primary)',
              }}
            />
            <button
              type="button"
              data-node-action="delete"
              onPointerDown={(e) => handleStartConnectorDrag(e, 'out')}
                {...keyboardConnectProps('out')}
              title="Drag to another node's input handle to connect"
              aria-label={`Connect from ${node.title}`}
              className="absolute rounded-full cursor-crosshair hover:scale-125 transition-transform"
              style={{
                right: -6,
                top: dim.h / 2 - 6,
                width: 13,
                height: 13,
                backgroundColor: 'var(--wc-primary)',
                border: '2px solid var(--wc-card)',
              }}
            />
          </>
        )}
      </div>
    );
  };

  // VIEW MODE CANVAS
  if (!isEditing) {
    return (
      <div
        className="relative wc-control overflow-hidden"
        style={{
          backgroundColor:
            stage.stageIndex % 2 === 1 ? 'var(--wc-band-white)' : 'var(--wc-band-grey)',
          border: '1px solid var(--wc-border)',
        }}
      >
        <div ref={viewScrollRef} className="overflow-x-auto pb-3">
          <div
            style={{
              width: `${worldBounds.width}px`,
              height: `${worldBounds.height}px`,
              position: 'relative',
              margin: '0 auto',
            }}
          >
            {renderConnectorsSvg(worldBounds.width, worldBounds.height)}
            {stage.nodes.map(renderNodeCard)}
          </div>
        </div>
      </div>
    );
  }

  // EDIT MODE CANVAS (Pan, Zoom, Zoom to Fit, Drag-and-drop nodes & connectors)
  return (
    <div
      ref={viewportRef}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }}
      onDrop={(e) => {
        e.preventDefault();
        const kind = e.dataTransfer.getData('application/s2p-node-kind') as S2PNodeKind;
        if (!kind) return;
        const pt = clientToWorld(e.clientX, e.clientY);
        const snappedX = Math.max(12, Math.round((pt.x - 110) / 8) * 8);
        const snappedY = Math.max(12, Math.round((pt.y - 60) / 8) * 8);
        onDropPaletteNode(kind, snappedX, snappedY);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && pendingConnectSource) {
          e.stopPropagation();
          setPendingConnectSource(null);
        }
      }}
      onPointerDown={(e) => {
        if (e.target !== e.currentTarget && !(e.target as HTMLElement).dataset.canvasBg) {
          return;
        }
        onSelectEditNode(null);
        onSelectEditConnector(null);
        setPendingConnectSource(null);
        panDragRef.current = {
          startClientX: e.clientX,
          startClientY: e.clientY,
          origPanX: pan.x,
          origPanY: pan.y,
        };
      }}
      className="relative flex-1 min-w-0 h-[540px] overflow-hidden cursor-grab active:cursor-grabbing"
      style={{
        backgroundColor: 'var(--wc-surface-subtle)',
        backgroundImage:
          'radial-gradient(var(--wc-ink-faint) 1px, transparent 1px)',
        backgroundSize: '18px 18px',
        touchAction: 'none',
      }}
      data-canvas-bg="true"
    >
      <div
        data-canvas-bg="true"
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          transformOrigin: '0 0',
          width: `${worldBounds.width}px`,
          height: `${worldBounds.height}px`,
          position: 'relative',
        }}
      >
        {renderConnectorsSvg(worldBounds.width, worldBounds.height)}
        {stage.nodes.map(renderNodeCard)}
      </div>

      {/* Bottom-left Zoom + Zoom to fit controls */}
      <div
        className="absolute left-3.5 bottom-3.5 z-20 flex items-center gap-1 p-1.5 wc-control"
        style={{
          backgroundColor: 'var(--wc-card)',
          border: '1px solid var(--wc-border)',
          boxShadow: 'var(--wc-shadow-card)',
        }}
      >
        <button
          type="button"
          onClick={() => {
            userAdjustedViewportRef.current = true;
            setZoom((z) => Number(Math.min(1.5, z + 0.1).toFixed(2)));
          }}
          aria-label="Zoom in"
          className="p-1.5 wc-btn-outline cursor-pointer"
        >
          <ZoomIn size={16} />
        </button>
        <button
          type="button"
          onClick={() => {
            userAdjustedViewportRef.current = true;
            setZoom((z) => Number(Math.max(MIN_ZOOM, z - 0.1).toFixed(2)));
          }}
          aria-label="Zoom out"
          className="p-1.5 wc-btn-outline cursor-pointer"
        >
          <ZoomOut size={16} />
        </button>
        <button
          type="button"
          onClick={() => {
            userAdjustedViewportRef.current = false;
            zoomToFit();
          }}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[12px] font-medium wc-btn-outline cursor-pointer"
        >
          <Maximize2 size={14} />
          <span>Zoom to fit</span>
        </button>
        <span
          className="px-2 text-[12px] font-medium tabular-nums"
          style={{ color: 'var(--wc-navy-muted)' }}
        >
          {Math.round(zoom * 100)}%
        </span>
      </div>

      {/* Connect mode helper banner */}
      {(connectMode || pendingConnectSource) && (
        <div
          role="status"
          className="absolute top-3 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1.5 text-[12px] font-medium wc-control"
          style={{
            backgroundColor: 'var(--wc-primary)',
            color: 'var(--wc-card)',
            boxShadow: 'var(--wc-shadow-card)',
          }}
        >
          {pendingConnectSource
            ? 'Now click the target node to finish drawing the connector'
            : 'Click a source node (or its Yes/No handle) to start a connector'}
        </div>
      )}
    </div>
  );
};
