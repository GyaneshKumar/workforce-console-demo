import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  Connection,
  MarkerType,
  MiniMap,
  OnEdgesChange,
  OnNodeDrag,
  OnNodesChange,
  ReactFlow,
  ReactFlowProvider,
  ViewportPortal,
  useReactFlow,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  CheckCircle2,
  Eye,
  History,
  Maximize2,
  Redo2,
  Save,
  ShieldCheck,
  Undo2,
  UploadCloud,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { S2P_STAGES } from '../../../data/s2pFlowData';
import { pluralize } from '../../../utils/format';
import {
  BUILDER_COL_STEP,
  BUILDER_COL_W,
  PALETTE_DIGITAL_ROLES,
  PALETTE_PERSON_ROLES,
  PALETTE_SYSTEM_JOBS,
  S2PFlowEdge,
  S2PFlowNode,
  S2PGraphNodeData,
  ValidationIssue,
  WorkflowVersionRecord,
  computePublishDiff,
  getStageColumnX,
  getStageIndexFromX,
  renumberNodesByStage,
  validateWorkflowGraph,
} from '../../../data/s2pWorkflowGraph';
import { BuilderInspector } from './BuilderInspector';
import { S2PBuilderEdge, S2PBuilderNode } from './BuilderNodesAndEdges';
import { BuilderPalette, PaletteDragPayload } from './BuilderPalette';
import { BuilderValidationBar } from './BuilderValidationBar';
import { PublishDialog, VersionHistoryDrawer } from './PublishAndHistoryModals';

interface WorkflowBuilderProps {
  initialNodes: S2PFlowNode[];
  initialEdges: S2PFlowEdge[];
  publishedVersion: WorkflowVersionRecord;
  versions: WorkflowVersionRecord[];
  currentUserName: string;
  onSaveDraft: (nodes: S2PFlowNode[], edges: S2PFlowEdge[]) => void;
  onPreviewAsFlow: (nodes: S2PFlowNode[], edges: S2PFlowEdge[]) => void;
  onPublish: (
    nodes: S2PFlowNode[],
    edges: S2PFlowEdge[],
    reason: string
  ) => void;
  onRestoreVersionAsDraft: (ver: WorkflowVersionRecord) => {
    nodes: S2PFlowNode[];
    edges: S2PFlowEdge[];
  };
  onResetToV0: () => { nodes: S2PFlowNode[]; edges: S2PFlowEdge[] };
  onClose: () => void;
}

const NODE_TYPES = { s2pNode: S2PBuilderNode };
const EDGE_TYPES = { s2pEdge: S2PBuilderEdge };

interface HistorySnapshot {
  nodes: S2PFlowNode[];
  edges: S2PFlowEdge[];
}

interface PendingDropPicker {
  payload: PaletteDragPayload;
  position: { x: number; y: number };
  stageIndex: number;
}

const WorkflowBuilderInner: React.FC<WorkflowBuilderProps> = ({
  initialNodes,
  initialEdges,
  publishedVersion,
  versions,
  onSaveDraft,
  onPreviewAsFlow,
  onPublish,
  onRestoreVersionAsDraft,
  onResetToV0,
  onClose,
}) => {
  const reactFlowWrapperRef = useRef<HTMLDivElement | null>(null);
  const { screenToFlowPosition, zoomIn, zoomOut, fitView, setCenter } =
    useReactFlow();

  const [nodes, setNodes] = useState<S2PFlowNode[]>(() =>
    renumberNodesByStage(initialNodes)
  );
  const [edges, setEdges] = useState<S2PFlowEdge[]>(() => initialEdges);

  // Undo / Redo stacks
  const [past, setPast] = useState<HistorySnapshot[]>([]);
  const [future, setFuture] = useState<HistorySnapshot[]>([]);

  const pushHistory = useCallback(
    (snapshotNodes: S2PFlowNode[], snapshotEdges: S2PFlowEdge[]) => {
      setPast((prev) => [...prev.slice(-29), { nodes: snapshotNodes, edges: snapshotEdges }]);
      setFuture([]);
    },
    []
  );

  // Drop target stage highlight & snap guides
  const [dropStageIndex, setDropStageIndex] = useState<number | null>(null);
  const [snapGuides, setSnapGuides] = useState<{ x: number | null; y: number | null }>({
    x: null,
    y: null,
  });

  // Modals / Drawers / Toasts / Validation
  const [validationOpen, setValidationOpen] = useState<boolean>(true);
  const [publishOpen, setPublishOpen] = useState<boolean>(false);
  const [versionsOpen, setVersionsOpen] = useState<boolean>(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [pendingPicker, setPendingPicker] = useState<PendingDropPicker | null>(null);
  const [customDigitalInput, setCustomDigitalInput] = useState<string>('');

  // Clipboard for Copy / Paste
  const clipboardRef = useRef<S2PFlowNode[]>([]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 2600);
  }, []);

  const handleUpdateEdge = useCallback(
    (edgeId: string, patch: { label?: string; dashed?: boolean }) => {
      pushHistory(nodes, edges);
      setEdges((prev) =>
        prev.map((e) =>
          e.id === edgeId
            ? {
                ...e,
                data: {
                  label: patch.label ?? e.data?.label ?? 'hand-off',
                  dashed:
                    patch.dashed !== undefined ? patch.dashed : Boolean(e.data?.dashed),
                },
              }
            : e
        )
      );
    },
    [nodes, edges, pushHistory]
  );

  // Attach callback onto edge data for inline editing
  const edgesWithCallbacks = useMemo(
    () =>
      edges.map((e) => ({
        ...e,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: e.selected ? '#1E3C53' : 'rgba(30, 60, 83, 0.55)',
        },
        data: {
          label: e.data?.label ?? 'hand-off',
          dashed: Boolean(e.data?.dashed),
          onUpdateEdge: handleUpdateEdge,
        },
      })),
    [edges, handleUpdateEdge]
  );

  // Auto-run validation on every change
  const { errors, warnings } = useMemo(
    () => validateWorkflowGraph(nodes, edges),
    [nodes, edges]
  );

  const selectedNodes = useMemo(() => nodes.filter((n) => n.selected), [nodes]);
  const selectedEdges = useMemo(() => edges.filter((e) => e.selected), [edges]);
  const selectedNode = selectedNodes.length === 1 ? selectedNodes[0] : null;
  const selectedEdge =
    selectedNodes.length === 0 && selectedEdges.length === 1 ? selectedEdges[0] : null;

  const draftVersionNumber = publishedVersion.versionNumber + 1;
  const versionBadge = `Draft v${draftVersionNumber} - based on ${publishedVersion.label}`;

  // Undo / Redo handlers
  const handleUndo = useCallback(() => {
    if (past.length === 0) return;
    const prev = past[past.length - 1];
    setPast((p) => p.slice(0, -1));
    setFuture((f) => [{ nodes, edges }, ...f]);
    setNodes(prev.nodes);
    setEdges(prev.edges);
  }, [past, nodes, edges]);

  const handleRedo = useCallback(() => {
    if (future.length === 0) return;
    const next = future[0];
    setFuture((f) => f.slice(1));
    setPast((p) => [...p, { nodes, edges }]);
    setNodes(next.nodes);
    setEdges(next.edges);
  }, [future, nodes, edges]);

  // Node & Edge change handlers (@xyflow/react v13 changeset.applyTo API)
  const onNodesChange: OnNodesChange<S2PFlowNode> = useCallback((changes) => {
    setNodes((nds) => changes.applyTo(nds));
  }, []);

  const onEdgesChange: OnEdgesChange<S2PFlowEdge> = useCallback((changes) => {
    setEdges((eds) => changes.applyTo(eds));
  }, []);

  const onConnect = useCallback(
    (connection: Connection) => {
      if (!connection.source || !connection.target) return;
      pushHistory(nodes, edges);
      const srcNode = nodes.find((n) => n.id === connection.source);
      const defaultLabel =
        connection.sourceHandle === 'out-a'
          ? srcNode?.data.branchOutputs?.[0] ?? 'within tolerance'
          : connection.sourceHandle === 'out-b'
            ? srcNode?.data.branchOutputs?.[1] ?? 'outside tolerance'
            : 'hand-off';

      const newEdge: S2PFlowEdge = {
        id: `edge-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        source: connection.source,
        target: connection.target,
        sourceHandle: connection.sourceHandle,
        targetHandle: connection.targetHandle,
        type: 's2pEdge',
        selected: true,
        data: { label: defaultLabel, dashed: false },
      };
      setEdges((eds) => [
        ...eds.map((e) => ({ ...e, selected: false })),
        newEdge,
      ]);
    },
    [nodes, edges, pushHistory]
  );

  // Snap guides + column drop highlight while dragging nodes
  const onNodeDrag: OnNodeDrag<S2PFlowNode> = useCallback(
    (_, draggedNode) => {
      const stageIdx = getStageIndexFromX(draggedNode.position.x);
      setDropStageIndex(stageIdx);

      let snapX: number | null = null;
      let snapY: number | null = null;
      for (const other of nodes) {
        if (other.id === draggedNode.id) continue;
        if (Math.abs(other.position.x - draggedNode.position.x) < 12) {
          snapX = other.position.x;
        }
        if (Math.abs(other.position.y - draggedNode.position.y) < 12) {
          snapY = other.position.y;
        }
      }
      setSnapGuides({ x: snapX, y: snapY });
    },
    [nodes]
  );

  const onNodeDragStop: OnNodeDrag<S2PFlowNode> = useCallback(
    (_, draggedNode) => {
      setDropStageIndex(null);
      setSnapGuides({ x: null, y: null });
      const newStage = getStageIndexFromX(draggedNode.position.x);
      pushHistory(nodes, edges);
      setNodes((prev) =>
        renumberNodesByStage(
          prev.map((n) =>
            n.id === draggedNode.id
              ? { ...n, data: { ...n.data, stageIndex: newStage } }
              : n
          )
        )
      );
    },
    [nodes, edges, pushHistory]
  );

  // Create a new node inside a specific stage & position
  const createNodeAt = useCallback(
    (
      payload: PaletteDragPayload,
      position: { x: number; y: number },
      stageIndex: number
    ) => {
      pushHistory(nodes, edges);
      const id = `node-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const isDigital = payload.kind === 'digital';
      const newNode: S2PFlowNode = {
        id,
        type: 's2pNode',
        position,
        selected: true,
        data: {
          title: payload.title,
          stepNumber: `${stageIndex}.1`,
          stageIndex,
          kind: payload.kind,
          jobTitle: payload.jobTitle,
          systemName: payload.systemName ?? 'Norvik ERP',
          reads: 'Upstream hand-off packet',
          produces: 'Completed step output',
          mayDoAlone: isDigital
            ? 'approve up to $5,000 illustrative'
            : 'Handles step decision',
          needsPersonWhen: isDigital
            ? 'Exception or value above limit'
            : 'Always handled by assigned role',
          status:
            payload.kind === 'start' ||
            payload.kind === 'end' ||
            payload.kind === 'person' ||
            payload.kind === 'external' ||
            payload.kind === 'system'
              ? 'Live'
              : 'Not onboarded',
          owner: 'Procurement operations lead',
          plainSentence: `${payload.title} handled by ${payload.jobTitle}.`,
          workings: 'Configured in Workflow Builder.',
          countBeforeRun: '0 today',
          countAfterRun: '1 completed',
          doneHeadline: 'Completed',
          gateAmount: payload.gateAmount,
          branchOutputs: payload.branchOutputs,
        },
      };

      setNodes((prev) =>
        renumberNodesByStage([
          ...prev.map((n) => ({ ...n, selected: false })),
          newNode,
        ])
      );
    },
    [nodes, edges, pushHistory]
  );

  // Palette Drag Over & Drop onto canvas
  const onDragOver = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      const flowPos = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      setDropStageIndex(getStageIndexFromX(flowPos.x));
    },
    [screenToFlowPosition]
  );

  const onDragLeave = useCallback(() => {
    setDropStageIndex(null);
  }, []);

  const onDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setDropStageIndex(null);
      const raw = e.dataTransfer.getData('application/s2p-node');
      if (!raw) return;

      const payload = JSON.parse(raw) as PaletteDragPayload;
      const flowPos = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      const snappedPos = {
        x: Math.round(flowPos.x / 16) * 16,
        y: Math.round(flowPos.y / 16) * 16,
      };
      const stageIndex = getStageIndexFromX(snappedPos.x);

      if (payload.requiresPicker) {
        setPendingPicker({ payload, position: snappedPos, stageIndex });
        return;
      }
      createNodeAt(payload, snappedPos, stageIndex);
    },
    [screenToFlowPosition, createNodeAt]
  );

  // Quick-add from palette click (places neatly at bottom of Stage 2 or Stage 1)
  const handleQuickAdd = useCallback(
    (payload: PaletteDragPayload) => {
      const targetStage = payload.kind === 'start' ? 1 : payload.kind === 'end' ? 6 : 2;
      const colNodes = nodes.filter((n) => n.data.stageIndex === targetStage);
      const maxY = colNodes.reduce((acc, n) => Math.max(acc, n.position.y), 60);
      const pos = { x: getStageColumnX(targetStage) + 46, y: maxY + 160 };
      createNodeAt(payload, pos, targetStage);
    },
    [nodes, createNodeAt]
  );

  // Inspector node updates
  const handleUpdateNode = useCallback(
    (nodeId: string, patch: Partial<S2PGraphNodeData>) => {
      pushHistory(nodes, edges);
      setNodes((prev) => {
        const updated = prev.map((n) => {
          if (n.id !== nodeId) return n;
          const nextStage = patch.stageIndex ?? n.data.stageIndex;
          const nextPos =
            patch.stageIndex && patch.stageIndex !== n.data.stageIndex
              ? {
                  x: getStageColumnX(patch.stageIndex) + 46,
                  y: n.position.y,
                }
              : n.position;
          return {
            ...n,
            position: nextPos,
            data: { ...n.data, ...patch, stageIndex: nextStage },
          };
        });
        return patch.stageIndex !== undefined ? renumberNodesByStage(updated) : updated;
      });
    },
    [nodes, edges, pushHistory]
  );

  const handleDuplicateNode = useCallback(
    (nodeId: string) => {
      const orig = nodes.find((n) => n.id === nodeId);
      if (!orig) return;
      pushHistory(nodes, edges);
      const copy: S2PFlowNode = {
        ...orig,
        id: `node-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        position: { x: orig.position.x + 32, y: orig.position.y + 160 },
        selected: true,
        data: {
          ...orig.data,
          title: `${orig.data.title} (copy)`,
        },
      };
      setNodes((prev) =>
        renumberNodesByStage([
          ...prev.map((n) => ({ ...n, selected: false })),
          copy,
        ])
      );
    },
    [nodes, edges, pushHistory]
  );

  const handleDeleteNode = useCallback(
    (nodeId: string) => {
      pushHistory(nodes, edges);
      setNodes((prev) => renumberNodesByStage(prev.filter((n) => n.id !== nodeId)));
      setEdges((prev) =>
        prev.filter((e) => e.source !== nodeId && e.target !== nodeId)
      );
    },
    [nodes, edges, pushHistory]
  );

  const handleDeleteEdge = useCallback(
    (edgeId: string) => {
      pushHistory(nodes, edges);
      setEdges((prev) => prev.filter((e) => e.id !== edgeId));
    },
    [nodes, edges, pushHistory]
  );

  // Keyboard shortcuts: Copy, Paste, Duplicate, Undo, Redo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
        e.preventDefault();
        handleRedo();
      } else if (mod && e.key.toLowerCase() === 'c') {
        if (selectedNodes.length > 0) {
          clipboardRef.current = selectedNodes;
          showToast(`Copied ${pluralize(selectedNodes.length, 'step')}`);
        }
      } else if (mod && e.key.toLowerCase() === 'v') {
        if (clipboardRef.current.length > 0) {
          e.preventDefault();
          pushHistory(nodes, edges);
          const pasted = clipboardRef.current.map((orig, idx) => ({
            ...orig,
            id: `node-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
            position: { x: orig.position.x + 32, y: orig.position.y + 144 },
            selected: true,
            data: { ...orig.data, title: `${orig.data.title} (copy)` },
          }));
          setNodes((prev) =>
            renumberNodesByStage([
              ...prev.map((n) => ({ ...n, selected: false })),
              ...pasted,
            ])
          );
        }
      } else if (mod && e.key.toLowerCase() === 'd') {
        if (selectedNode) {
          e.preventDefault();
          handleDuplicateNode(selectedNode.id);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleUndo,
    handleRedo,
    handleDuplicateNode,
    selectedNodes,
    selectedNode,
    nodes,
    edges,
    pushHistory,
    showToast,
  ]);

  const handleSelectValidationIssue = (issue: ValidationIssue) => {
    if (issue.nodeId) {
      const target = nodes.find((n) => n.id === issue.nodeId);
      setNodes((prev) =>
        prev.map((n) => ({ ...n, selected: n.id === issue.nodeId }))
      );
      setEdges((prev) => prev.map((e) => ({ ...e, selected: false })));
      if (target) {
        setCenter(target.position.x + 120, target.position.y + 60, {
          zoom: 0.9,
          duration: 300,
        });
      }
    } else if (issue.edgeId) {
      setEdges((prev) =>
        prev.map((e) => ({ ...e, selected: e.id === issue.edgeId }))
      );
      setNodes((prev) => prev.map((n) => ({ ...n, selected: false })));
    }
  };

  const publishDiff = useMemo(
    () =>
      computePublishDiff(
        publishedVersion.nodes,
        publishedVersion.edges,
        nodes,
        edges
      ),
    [publishedVersion, nodes, edges]
  );

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col"
      style={{ backgroundColor: 'var(--wc-ground)', color: 'var(--wc-navy)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Source to Pay Workflow Builder"
    >
      {/* Top Builder Toolbar */}
      <header
        className="px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0"
        style={{
          backgroundColor: 'var(--wc-card)',
          borderBottom: '1px solid var(--wc-border)',
        }}
      >
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 min-w-0">
          <h1 className="font-display text-[24px] sm:text-[28px] font-medium leading-none wc-wrap-anywhere">
            Source to Pay
          </h1>
          <span className="wc-badge-data">
            {versionBadge}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleUndo}
            disabled={past.length === 0}
            title="Undo"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[13px] font-medium wc-btn-outline cursor-pointer disabled:opacity-40"
          >
            <Undo2 size={16} />
            <span>Undo</span>
          </button>

          <button
            type="button"
            onClick={handleRedo}
            disabled={future.length === 0}
            title="Redo"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[13px] font-medium wc-btn-outline cursor-pointer disabled:opacity-40"
          >
            <Redo2 size={16} />
            <span>Redo</span>
          </button>

          <span className="h-5 w-px mx-1" style={{ backgroundColor: 'var(--wc-border)' }} />

          <button
            type="button"
            onClick={() => zoomIn({ duration: 150 })}
            aria-label="Zoom in"
            className="p-2 wc-btn-outline cursor-pointer"
          >
            <ZoomIn size={16} />
          </button>
          <button
            type="button"
            onClick={() => zoomOut({ duration: 150 })}
            aria-label="Zoom out"
            className="p-2 wc-btn-outline cursor-pointer"
          >
            <ZoomOut size={16} />
          </button>
          <button
            type="button"
            onClick={() => fitView({ padding: 0.14, duration: 200 })}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[13px] font-medium wc-btn-outline cursor-pointer"
          >
            <Maximize2 size={15} />
            <span>Fit</span>
          </button>

          <span className="h-5 w-px mx-1" style={{ backgroundColor: 'var(--wc-border)' }} />

          <button
            type="button"
            onClick={() => {
              setValidationOpen(true);
              showToast(
                errors.length === 0
                  ? `Validation passed (${pluralize(warnings.length, 'warning')})`
                  : `${pluralize(errors.length, 'error')} found`
              );
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[13px] font-medium wc-btn-outline cursor-pointer"
          >
            {errors.length > 0 && <span className="wc-dot wc-dot-brick" aria-hidden="true" />}
            <ShieldCheck size={16} />
            <span>Validate</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onSaveDraft(nodes, edges);
              showToast('Draft saved to browser storage');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[13px] font-medium wc-btn-outline cursor-pointer"
          >
            <Save size={16} />
            <span>Save draft</span>
          </button>

          <button
            type="button"
            onClick={() => onPreviewAsFlow(nodes, edges)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[13px] font-medium wc-btn-outline cursor-pointer"
          >
            <Eye size={16} />
            <span>Preview as flow</span>
          </button>

          <button
            type="button"
            disabled={errors.length > 0}
            title={
              errors.length > 0
                ? 'Fix validation errors before publishing'
                : 'Publish workflow'
            }
            onClick={() => setPublishOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[13px] font-medium wc-btn-primary cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <UploadCloud size={16} />
            <span>Publish</span>
          </button>

          <button
            type="button"
            onClick={() => setVersionsOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[13px] font-medium wc-btn-outline cursor-pointer"
          >
            <History size={16} />
            <span>Versions ({versions.length})</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[13px] font-medium wc-btn-outline cursor-pointer"
          >
            <X size={16} />
            <span>Close</span>
          </button>
        </div>
      </header>

      {/* Main 3-Pane Workspace: Palette | Canvas | Inspector */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        <BuilderPalette onQuickAdd={handleQuickAdd} />

        {/* Center React Flow Canvas */}
        <div
          ref={reactFlowWrapperRef}
          className="flex-1 min-w-0 min-h-[280px] relative"
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          onDrop={onDrop}
        >
          <ReactFlow
            nodes={nodes}
            edges={edgesWithCallbacks}
            nodeTypes={NODE_TYPES}
            edgeTypes={EDGE_TYPES}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onNodesDelete={() => setNodes((nds) => renumberNodesByStage(nds))}
            onConnect={onConnect}
            onNodeDrag={onNodeDrag}
            onNodeDragStop={onNodeDragStop}
            snapToGrid
            snapGrid={[16, 16]}
            selectionOnDrag
            panOnScroll={false}
            deleteKeyCode={['Delete', 'Backspace']}
            fitView
            fitViewOptions={{ padding: 0.12 }}
            minZoom={0.25}
            maxZoom={1.6}
          >
            <Background gap={16} size={1} color="rgba(30, 60, 83, 0.10)" />

            {/* Six labelled vertical stage column bands (alternating 40% tint) + snap guides */}
            <ViewportPortal>
              <div
                style={{
                  position: 'relative',
                  pointerEvents: 'none',
                  zIndex: -1,
                }}
              >
                {S2P_STAGES.map((st) => {
                  const x = getStageColumnX(st.index);
                  const isDropTarget = dropStageIndex === st.index;
                  const baseBg =
                    st.index % 2 === 1 ? 'var(--wc-band-white)' : 'var(--wc-band-grey)';
                  return (
                    <div
                      key={st.index}
                      style={{
                        position: 'absolute',
                        left: `${x}px`,
                        top: '12px',
                        width: `${BUILDER_COL_W}px`,
                        height: '1380px',
                        backgroundColor: baseBg,
                        border: isDropTarget
                          ? '2px dashed var(--wc-navy)'
                          : '1px solid var(--wc-border)',
                        borderRadius: '20px',
                        transition: 'border 120ms ease',
                      }}
                    >
                      <div
                        className="px-4 py-3 flex items-center justify-between"
                        style={{ borderBottom: '1px solid var(--wc-border)' }}
                      >
                        <span className="font-display text-[20px] font-medium">
                          Stage {st.index} · {st.name}
                        </span>
                        {isDropTarget && (
                          <span
                            className="px-2 py-0.5 text-[13px] font-medium wc-control"
                            style={{
                              backgroundColor: 'var(--wc-navy)',
                              color: 'var(--wc-card)',
                            }}
                          >
                            Drop here
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}

                {/* Snap alignment guides */}
                {snapGuides.x !== null && (
                  <div
                    style={{
                      position: 'absolute',
                      left: `${snapGuides.x}px`,
                      top: 0,
                      width: '1px',
                      height: '1420px',
                      borderLeft: '1.5px dashed var(--wc-navy)',
                    }}
                  />
                )}
                {snapGuides.y !== null && (
                  <div
                    style={{
                      position: 'absolute',
                      left: 0,
                      top: `${snapGuides.y}px`,
                      width: `${6 * BUILDER_COL_STEP + 60}px`,
                      height: '1px',
                      borderTop: '1.5px dashed var(--wc-navy)',
                    }}
                  />
                )}
              </div>
            </ViewportPortal>

            <MiniMap
              position="bottom-right"
              pannable
              zoomable
              style={{
                backgroundColor: 'var(--wc-card)',
                border: '1px solid var(--wc-border)',
                borderRadius: '14px',
              }}
              nodeColor={(n) => {
                const k = (n.data as S2PGraphNodeData | undefined)?.kind;
                if (k === 'person' || k === 'approval-gate') return 'rgba(30, 60, 83, 0.35)';
                return '#1E3C53';
              }}
            />
          </ReactFlow>

          {/* Toast feedback */}
          {toastMsg && (
            <div
              role="status"
              className="absolute top-4 left-1/2 -translate-x-1/2 z-30 inline-flex items-center gap-2 px-4 py-2 text-[13px] font-medium wc-control"
              style={{
                backgroundColor: 'var(--wc-card)',
                border: '1px solid var(--wc-border-strong)',
                color: 'var(--wc-navy)',
                boxShadow: 'var(--wc-shadow-hover)',
              }}
            >
              <CheckCircle2 size={16} />
              <span>{toastMsg}</span>
            </div>
          )}
        </div>

        <BuilderInspector
          selectedNode={selectedNode}
          selectedEdge={selectedEdge}
          allNodes={nodes}
          allEdges={edges}
          versionBadge={versionBadge}
          onUpdateNode={handleUpdateNode}
          onDuplicateNode={handleDuplicateNode}
          onDeleteNode={handleDeleteNode}
          onUpdateEdge={handleUpdateEdge}
          onDeleteEdge={handleDeleteEdge}
        />
      </div>

      {/* Collapsible Bottom Validation Panel */}
      <BuilderValidationBar
        errors={errors}
        warnings={warnings}
        open={validationOpen}
        onToggleOpen={() => setValidationOpen((p) => !p)}
        onSelectIssue={handleSelectValidationIssue}
      />

      {/* Job-Title / Role Picker Dialog when dragging generic Digital employee / Person / System card */}
      {pendingPicker && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Choose role or type"
        >
          <div
            className="fixed inset-0"
            style={{ backgroundColor: 'var(--wc-overlay-scrim)' }}
            onClick={() => setPendingPicker(null)}
          />
          <div
            className="relative z-10 w-full max-w-md wc-card p-4 sm:p-6 space-y-4"
            style={{ backgroundColor: 'var(--wc-card)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-[20px] font-medium wc-wrap-anywhere min-w-0">
                {pendingPicker.payload.kind === 'digital'
                  ? 'Pick a digital employee job title'
                  : pendingPicker.payload.kind === 'person'
                    ? 'Pick a person role'
                    : 'Pick a system job'}
              </h3>
              <button
                type="button"
                onClick={() => setPendingPicker(null)}
                className="p-1.5 wc-btn-outline cursor-pointer shrink-0"
              >
                <X size={16} />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-1.5">
              {pendingPicker.payload.kind === 'digital' &&
                PALETTE_DIGITAL_ROLES.map((role) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => {
                      createNodeAt(
                        { kind: 'digital', title: `${role} task`, jobTitle: role },
                        pendingPicker.position,
                        pendingPicker.stageIndex
                      );
                      setPendingPicker(null);
                    }}
                    className="text-left px-3 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer wc-wrap-anywhere"
                  >
                    {role}
                  </button>
                ))}

              {pendingPicker.payload.kind === 'digital' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const t = customDigitalInput.trim();
                    if (!t) return;
                    createNodeAt(
                      { kind: 'digital', title: `${t} step`, jobTitle: t },
                      pendingPicker.position,
                      pendingPicker.stageIndex
                    );
                    setCustomDigitalInput('');
                    setPendingPicker(null);
                  }}
                  className="flex flex-col sm:flex-row gap-2 pt-1"
                >
                  <input
                    type="text"
                    value={customDigitalInput}
                    onChange={(e) => setCustomDigitalInput(e.target.value)}
                    placeholder="New digital employee..."
                    className="flex-1 min-w-0 px-3 py-2 text-[13px] wc-control"
                    style={{
                      backgroundColor: 'var(--wc-card)',
                      border: '1px solid var(--wc-border-strong)',
                    }}
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-2 text-[13px] font-medium wc-btn-primary cursor-pointer shrink-0"
                  >
                    Add
                  </button>
                </form>
              )}

              {pendingPicker.payload.kind === 'person' &&
                PALETTE_PERSON_ROLES.map((role) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => {
                      createNodeAt(
                        { kind: 'person', title: `${role} review`, jobTitle: role },
                        pendingPicker.position,
                        pendingPicker.stageIndex
                      );
                      setPendingPicker(null);
                    }}
                    className="text-left px-3 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer"
                  >
                    {role}
                  </button>
                ))}

              {pendingPicker.payload.kind === 'system' &&
                PALETTE_SYSTEM_JOBS.map((sys) => (
                  <button
                    key={sys.label}
                    type="button"
                    onClick={() => {
                      createNodeAt(
                        {
                          kind: 'system',
                          title: `${sys.label} sync`,
                          jobTitle: 'System job',
                          systemName: sys.label,
                        },
                        pendingPicker.position,
                        pendingPicker.stageIndex
                      );
                      setPendingPicker(null);
                    }}
                    className="text-left px-3 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer"
                  >
                    {sys.label} — {sys.detail}
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Publish Dialog */}
      <PublishDialog
        open={publishOpen}
        nextVersionLabel={`v${draftVersionNumber} published`}
        diff={publishDiff}
        onCancel={() => setPublishOpen(false)}
        onConfirm={(reason) => {
          onPublish(nodes, edges, reason);
          setPublishOpen(false);
          showToast(`Published v${draftVersionNumber}`);
        }}
      />

      {/* Version History Drawer */}
      <VersionHistoryDrawer
        open={versionsOpen}
        versions={versions}
        onClose={() => setVersionsOpen(false)}
        onRestoreAsDraft={(ver) => {
          const restored = onRestoreVersionAsDraft(ver);
          setNodes(renumberNodesByStage(restored.nodes));
          setEdges(restored.edges);
          setVersionsOpen(false);
          showToast(`Restored ${ver.label} as draft`);
        }}
        onResetToV0={() => {
          const base = onResetToV0();
          setNodes(renumberNodesByStage(base.nodes));
          setEdges(base.edges);
          setVersionsOpen(false);
          showToast('Reset workflow to Version 1');
        }}
      />
    </div>
  );
};

export const WorkflowBuilder: React.FC<WorkflowBuilderProps> = (props) => (
  <ReactFlowProvider>
    <WorkflowBuilderInner {...props} />
  </ReactFlowProvider>
);
