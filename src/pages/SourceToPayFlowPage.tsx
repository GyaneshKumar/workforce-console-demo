import { heldForBankChange } from '../data/cfoData';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { switchedOnNames, withSwitchedOnStep } from '../domain/switchOn';
import {
  AlertCircle,
  History,
  Lock,
  Pencil,
  RotateCcw,
  Save,
  X,
} from 'lucide-react';
import { PartTimeline } from '../components/s2p/PartTimeline';
import { StepDetailPanel } from '../components/s2p/StepDetailPanel';
import { WholeMapCanvas } from '../components/s2p/WholeMapCanvas';
import { S2PEditorPalette } from '../components/s2p/editor/S2PEditorPalette';
import { S2PEditorProperties } from '../components/s2p/editor/S2PEditorProperties';
import { S2PStageCanvas } from '../components/s2p/editor/S2PStageCanvas';
import {
  S2P_MISSION,
  S2P_STAGE_STRIP_NOTE,
  S2PStep,
  s2pRunSummary,
  withHeldInvoices,
  StepRunPhase,
} from '../data/s2pFlowData';
import {
  createDefaultS2PStageWorkflows,
  nodeToS2PStep,
  S2PNodeKind,
  S2PStageConnector,
  S2PStageNode,
  S2PStageWorkflow,
  S2PWorkflowVersion,
  WorkflowProposal,
  StageValidationErrors,
  validateStageWorkflow,
  workflowsToS2PStages,
} from '../data/s2pStageWorkflows';
import { hashOpensPartTimeline, partStageRows } from '../data/s2pPartTimeline';
import { S2P_HISTORY_CASES } from '../data/s2pCases';
import { OperationalCase, PersonProfile, RouteId } from '../types/console';
import { pluralize } from '../utils/format';
import { canUseControl } from '../access/screens';
import { handleTabListKeyDown } from '../utils/tabListKeys';

interface SourceToPayFlowPageProps {
  currentUser: PersonProfile;
  cycleRan: boolean;
  emergencyStop: boolean;
  workflows: S2PStageWorkflow[];
  workflowVersions: S2PWorkflowVersion[];
  tourTargetId?: string;
  onRunCycle: () => void;
  /** Returns null when the signed-in person may not change the workflow; the App shows why. */
  /** K9: Save proposes; the result names the proposal and its approver, or null when refused. */
  onSaveStageWorkflow: (stageIndex: number, stageWorkflow: S2PStageWorkflow) => WorkflowProposal | null;
  onNavigate: (route: RouteId) => void;
  onOpenEmployeeProfile: (employeeIdOrTitle: string) => void;
  /** Live cases, for the part timeline's open row (R10). */
  cases: OperationalCase[];
  onOpenCase: (caseId: string) => void;
}

function cloneSingleStage(stage: S2PStageWorkflow): S2PStageWorkflow {
  return JSON.parse(JSON.stringify(stage)) as S2PStageWorkflow;
}

function createBlankNode(
  kind: S2PNodeKind,
  stage: S2PStageWorkflow,
  x: number,
  y: number
): S2PStageNode {
  const id = `node-${stage.stageIndex}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 5)}`;
  const nextNumber = stage.nodes.length + 1;
  const code = `${stage.stageIndex}.${nextNumber}`;

  if (kind === 'decision') {
    return {
      id,
      code,
      stageIndex: stage.stageIndex,
      nodeKind: 'decision',
      title: 'Check policy threshold?',
      description: 'Route work based on invoice, variance, or supplier risk rule.',
      owner: 'Owen Carter',
      slaHours: 1,
      x,
      y,
      live: true,
      condition: {
        field: 'Duty variance $',
        operator: '>',
        value: '$25',
      },
      yesLabel: 'Yes',
      noLabel: 'No',
    };
  }

  if (kind === 'approval') {
    return {
      id,
      code,
      stageIndex: stage.stageIndex,
      nodeKind: 'approval',
      title: 'Approve exception step',
      description: 'Human approver reviews evidence and decides whether to proceed.',
      owner: 'David Patel',
      slaHours: 24,
      x,
      y,
      live: false,
      approver: '',
      approvalLimit: '$25,000',
      triggerCondition: 'Above automated threshold',
      escalateTo: 'Claire Bennett',
      escalateAfterHours: 24,
      onRejectPath: 'Goes back to whoever raised it',
      authorityLabel: 'Decision made here',
    };
  }

  if (kind === 'invoke-digital') {
    return {
      id,
      code,
      stageIndex: stage.stageIndex,
      nodeKind: 'invoke-digital',
      title: 'Run digital employee check',
      description: 'Digital employee executes automated validation and prepares a packet.',
      owner: 'Priya Raman',
      slaHours: 1,
      x,
      y,
      live: true,
      digitalEmployee: 'Trade compliance analyst',
      action: 'Screen supplier',
      onFailure: 'Escalate to Priya Raman (Trade compliance lead)',
      authorityLabel: 'May do alone',
    };
  }

  return {
    id,
    code,
    stageIndex: stage.stageIndex,
    nodeKind: 'process',
    title: 'New process step',
    description: 'Operational step in the Source to Pay stage.',
    owner: 'Owen Carter',
    slaHours: 4,
    x,
    y,
    live: false,
    performedBy: 'Person',
    performerName: 'Owen Carter',
    authorityLabel: 'May do alone',
  };
}

export const SourceToPayFlowPage: React.FC<SourceToPayFlowPageProps> = ({
  currentUser,
  cycleRan,
  workflows,
  workflowVersions,
  tourTargetId,
  onSaveStageWorkflow,
  onNavigate,
  onOpenEmployeeProfile,
  cases,
  onOpenCase,
}) => {
  // "Follow the part end to end" (R10): opened from Home by the address, closed here.
  const [partOpen, setPartOpen] = useState<boolean>(() => hashOpensPartTimeline(window.location.hash));
  const [partStageIndex, setPartStageIndex] = useState<number | null>(null);
  const partRows = useMemo(
    () => partStageRows(currentUser, cases, S2P_HISTORY_CASES),
    [currentUser, cases]
  );
  useEffect(() => {
    const onHashChange = () => {
      if (hashOpensPartTimeline(window.location.hash)) setPartOpen(true);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);
  // The stage strip sits above the panel: show both, so a row and its stage are seen together.
  const stagesRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (partOpen) stagesRef.current?.scrollIntoView({ block: 'start' });
  }, [partOpen]);
  const closePart = () => {
    setPartOpen(false);
    setPartStageIndex(null);
    const [path] = window.location.hash.split('?');
    if (path !== window.location.hash) {
      window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}${path}`);
    }
  };

  // A workflow change is a configuration change (R11): config.propose, from the access library.
  const editAccess = canUseControl(currentUser, 'editFlow');
  const canEditFlow = editAccess.allowed;
  const latestVersion = workflowVersions[workflowVersions.length - 1];

  // QA: the held-invoice texts follow the bank change case, not the seeded morning.
  const held = heldForBankChange(cases);
  // D3: steps of the digital employees switched on in Demo controls are credited as live, proposes only.
  const switchedOn = switchedOnNames(cases);
  const { stages, allSteps } = useMemo(() => {
    const built = workflowsToS2PStages(workflows);
    const view = (step: S2PStep) => withSwitchedOnStep(withHeldInvoices(step, held), switchedOn);
    return {
      stages: built.stages.map((st) => ({ ...st, steps: st.steps.map(view) })),
      allSteps: built.allSteps.map(view),
    };
  }, [workflows, held, switchedOn]);

  const [showWorkings, setShowWorkings] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<'By stage' | 'Whole map'>('By stage');
  const [selectedStageIndex, setSelectedStageIndex] = useState<number>(2);
  const [selectedStep, setSelectedStep] = useState<S2PStep | null>(null);
  const [historyOpen, setHistoryOpen] = useState<boolean>(false);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  // Inline Edit Mode state (Admin only, Source to Pay stage diagram)
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [draftStage, setDraftStage] = useState<S2PStageWorkflow | null>(null);
  const [selectedEditNodeId, setSelectedEditNodeId] = useState<string | null>(null);
  const [selectedEditConnectorId, setSelectedEditConnectorId] = useState<string | null>(null);
  const [connectMode, setConnectMode] = useState<boolean>(false);
  const [validationErrors, setValidationErrors] = useState<StageValidationErrors>({
    stageErrors: [],
    nodeErrors: {},
  });

  const [isAnimating, setIsAnimating] = useState<boolean>(false);
  const [hasAnimatedRun, setHasAnimatedRun] = useState<boolean>(cycleRan);

  const buildPhaseMap = (steps: S2PStep[], final: boolean): Record<string, StepRunPhase> => {
    const map: Record<string, StepRunPhase> = {};
    for (const step of steps) {
      map[step.id] = final ? step.postRunPhase ?? 'done' : 'idle';
    }
    return map;
  };

  const [stepPhases, setStepPhases] = useState<Record<string, StepRunPhase>>(() =>
    buildPhaseMap(allSteps, cycleRan)
  );

  const timersRef = useRef<number[]>([]);
  const getCenterDropRef = useRef<((kind: S2PNodeKind) => { x: number; y: number }) | null>(null);
  const prevTourTargetRef = useRef<string | undefined>(undefined);

  const clearTimers = () => {
    for (const t of timersRef.current) {
      window.clearTimeout(t);
    }
    timersRef.current = [];
  };

  useEffect(() => {
    return () => clearTimers();
  }, []);

  // Automatically exit edit mode if user loses admin role
  useEffect(() => {
    if (!canEditFlow && isEditing) {
      setIsEditing(false);
      setDraftStage(null);
      setConnectMode(false);
    }
  }, [canEditFlow, isEditing]);

  // Sync stage and edit mode with guided tours (Source to Pay & Admin: change a workflow)
  useEffect(() => {
    const prev = prevTourTargetRef.current;
    prevTourTargetRef.current = tourTargetId;

    const adminEditorTargets = new Set([
      'tour-s2p-editor-palette',
      'tour-s2p-decision-props',
      'tour-s2p-approval-props',
      'tour-s2p-save-version',
    ]);

    const exitDraftWithoutSaving = () => {
      setIsEditing(false);
      setDraftStage(null);
      setSelectedEditNodeId(null);
      setSelectedEditConnectorId(null);
      setConnectMode(false);
      setValidationErrors({ stageErrors: [], nodeErrors: {} });
    };

    const openStage6DraftAndSelect = (nodeId: string) => {
      const stage6 = workflows.find((w) => w.stageIndex === 6);
      if (!stage6) return;
      setSelectedStageIndex(6);
      setViewMode('By stage');
      setSelectedStep(null);
      setSavedBanner(null);
      setConnectMode(false);
      setValidationErrors({ stageErrors: [], nodeErrors: {} });
      setDraftStage((curr) => (isEditing && curr?.stageIndex === 6 ? curr : cloneSingleStage(stage6)));
      setIsEditing(true);
      setSelectedEditNodeId(nodeId);
      setSelectedEditConnectorId(null);
    };

    if (tourTargetId === 'tour-s2p-stages') {
      exitDraftWithoutSaving();
      setSelectedStageIndex(2);
      setViewMode('By stage');
    } else if (tourTargetId === 'tour-s2p-step-2-7') {
      exitDraftWithoutSaving();
      setSelectedStageIndex(2);
      setViewMode('By stage');
    } else if (tourTargetId === 'tour-s2p-step-5-2') {
      exitDraftWithoutSaving();
      setSelectedStageIndex(5);
      setViewMode('By stage');
    } else if (tourTargetId === 'tour-s2p-edit-btn') {
      exitDraftWithoutSaving();
      setSelectedStageIndex(6);
      setViewMode('By stage');
    } else if (tourTargetId === 'tour-s2p-editor-palette' && canEditFlow) {
      openStage6DraftAndSelect('6.1');
    } else if (tourTargetId === 'tour-s2p-decision-props' && canEditFlow) {
      openStage6DraftAndSelect('6.1');
    } else if (tourTargetId === 'tour-s2p-approval-props' && canEditFlow) {
      openStage6DraftAndSelect('6.2');
    } else if (tourTargetId === 'tour-s2p-save-version' && canEditFlow) {
      openStage6DraftAndSelect('6.2');
    } else if (!tourTargetId && prev && adminEditorTargets.has(prev)) {
      // Tour closed, escaped, or finished on closing card — discard draft without saving
      exitDraftWithoutSaving();
      setHistoryOpen(false);
    }
  }, [tourTargetId, canEditFlow, workflows, isEditing]);

  // Sync if parent Demo controls triggers cycleRan or Reset demo, or workflows change
  useEffect(() => {
    if (!cycleRan && !isAnimating) {
      setHasAnimatedRun(false);
      setStepPhases(buildPhaseMap(allSteps, false));
    } else if (cycleRan && !isAnimating) {
      setHasAnimatedRun(true);
      setStepPhases(buildPhaseMap(allSteps, true));
    }
  }, [cycleRan, isAnimating, allSteps]);

  const activeStageWorkflow = useMemo(
    () =>
      workflows.find((w) => w.stageIndex === selectedStageIndex) ??
      workflows[1] ??
      workflows[0],
    [workflows, selectedStageIndex]
  );

  const displayedStageWorkflow =
    isEditing && draftStage ? draftStage : activeStageWorkflow;

  const hasValidationErrors =
    validationErrors.stageErrors.length > 0 ||
    Object.keys(validationErrors.nodeErrors).length > 0;

  // Delete / Backspace keyboard support in edit mode
  const handleDeleteNode = useCallback(
    (nodeId: string) => {
      setDraftStage((prev) => {
        if (!prev) return prev;
        const next: S2PStageWorkflow = {
          ...prev,
          nodes: prev.nodes.filter((n) => n.id !== nodeId),
          connectors: prev.connectors.filter(
            (c) => c.sourceId !== nodeId && c.targetId !== nodeId
          ),
        };
        if (hasValidationErrors) {
          setValidationErrors(validateStageWorkflow(next));
        }
        return next;
      });
      setSelectedEditNodeId((curr) => (curr === nodeId ? null : curr));
    },
    [hasValidationErrors]
  );

  const handleDeleteConnector = useCallback(
    (connectorId: string) => {
      setDraftStage((prev) => {
        if (!prev) return prev;
        const next: S2PStageWorkflow = {
          ...prev,
          connectors: prev.connectors.filter((c) => c.id !== connectorId),
        };
        if (hasValidationErrors) {
          setValidationErrors(validateStageWorkflow(next));
        }
        return next;
      });
      setSelectedEditConnectorId((curr) => (curr === connectorId ? null : curr));
    },
    [hasValidationErrors]
  );

  useEffect(() => {
    if (!isEditing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Delete' && e.key !== 'Backspace') return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        target?.isContentEditable
      ) {
        return;
      }
      if (selectedEditNodeId) {
        e.preventDefault();
        handleDeleteNode(selectedEditNodeId);
      } else if (selectedEditConnectorId) {
        e.preventDefault();
        handleDeleteConnector(selectedEditConnectorId);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isEditing,
    selectedEditNodeId,
    selectedEditConnectorId,
    handleDeleteNode,
    handleDeleteConnector,
  ]);

  const startCycleAnimation = undefined;
  void startCycleAnimation;

  const completedStepsCount = useMemo(() => {
    return allSteps.filter((st) => {
      const p = stepPhases[st.id];
      return p === 'done' || p === 'failed' || p === 'blocked';
    }).length;
  }, [allSteps, stepPhases]);

  const showProgressStrip = isAnimating || hasAnimatedRun || cycleRan;

  const getStageResultText = (stageIndex: number): string => {
    const stage = stages.find((s) => s.index === stageIndex);
    if (!stage) return 'Manual today';
    const phases = stage.steps.map((st) => stepPhases[st.id] ?? 'idle');
    if (phases.length === 0) return 'No steps';
    if (phases.every((p) => p === 'idle')) return stage.resultBeforeRun;
    if (phases.some((p) => p === 'running')) return 'Running...';
    if (phases.every((p) => p === 'pending')) return 'Pending';
    if (phases.some((p) => p === 'done' || p === 'failed' || p === 'blocked')) {
      if (phases.every((p) => p === 'done' || p === 'failed' || p === 'blocked')) {
        return stage.resultAfterRun;
      }
      const doneInStage = phases.filter(
        (p) => p === 'done' || p === 'failed' || p === 'blocked'
      ).length;
      return `${doneInStage} of ${stage.steps.length} done`;
    }
    return stage.resultBeforeRun;
  };

  // Edit mode lifecycle handlers
  const handleEnterEditMode = () => {
    if (!canEditFlow || !activeStageWorkflow) return;
    setViewMode('By stage');
    setSelectedStep(null);
    setDraftStage(cloneSingleStage(activeStageWorkflow));
    setSelectedEditNodeId(activeStageWorkflow.nodes[0]?.id ?? null);
    setSelectedEditConnectorId(null);
    setConnectMode(false);
    setValidationErrors({ stageErrors: [], nodeErrors: {} });
    setSavedBanner(null);
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
    setDraftStage(null);
    setSelectedEditNodeId(null);
    setSelectedEditConnectorId(null);
    setConnectMode(false);
    setValidationErrors({ stageErrors: [], nodeErrors: {} });
  };

  const handleResetStageToDefault = () => {
    const defaultStage = createDefaultS2PStageWorkflows().find(
      (s) => s.stageIndex === selectedStageIndex
    );
    if (!defaultStage) return;
    setDraftStage(cloneSingleStage(defaultStage));
    setSelectedEditNodeId(defaultStage.nodes[0]?.id ?? null);
    setSelectedEditConnectorId(null);
    setConnectMode(false);
    setValidationErrors({ stageErrors: [], nodeErrors: {} });
  };

  const handleSaveEdit = () => {
    if (!draftStage) return;
    const errors = validateStageWorkflow(draftStage);
    if (
      errors.stageErrors.length > 0 ||
      Object.keys(errors.nodeErrors).length > 0
    ) {
      setValidationErrors(errors);
      const firstOffendingId = Object.keys(errors.nodeErrors)[0];
      if (firstOffendingId) {
        setSelectedEditNodeId(firstOffendingId);
        setSelectedEditConnectorId(null);
      }
      return;
    }

    const saved = onSaveStageWorkflow(draftStage.stageIndex, draftStage);
    if (!saved) return;
    setIsEditing(false);
    setDraftStage(null);
    setSelectedEditNodeId(null);
    setSelectedEditConnectorId(null);
    setConnectMode(false);
    setValidationErrors({ stageErrors: [], nodeErrors: {} });
    setSavedBanner(saved.banner);
  };

  const handleMoveNode = (nodeId: string, x: number, y: number) => {
    setDraftStage((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        nodes: prev.nodes.map((n) => (n.id === nodeId ? { ...n, x, y } : n)),
      };
    });
  };

  const handleUpdateNode = (nodeId: string, patch: Partial<S2PStageNode>) => {
    setDraftStage((prev) => {
      if (!prev) return prev;
      const next: S2PStageWorkflow = {
        ...prev,
        nodes: prev.nodes.map((n) => (n.id === nodeId ? { ...n, ...patch } : n)),
      };
      if (hasValidationErrors) {
        setValidationErrors(validateStageWorkflow(next));
      }
      return next;
    });
  };

  const handleUpdateConnector = (
    connectorId: string,
    patch: Partial<S2PStageConnector>
  ) => {
    setDraftStage((prev) => {
      if (!prev) return prev;
      const next: S2PStageWorkflow = {
        ...prev,
        connectors: prev.connectors.map((c) =>
          c.id === connectorId ? { ...c, ...patch } : c
        ),
      };
      if (hasValidationErrors) {
        setValidationErrors(validateStageWorkflow(next));
      }
      return next;
    });
  };

  const handleCreateConnector = (
    sourceId: string,
    targetId: string,
    sourceBranch: 'out' | 'yes' | 'no'
  ) => {
    setDraftStage((prev) => {
      if (!prev) return prev;
      const existingSame = prev.connectors.find(
        (c) =>
          c.sourceId === sourceId &&
          c.targetId === targetId &&
          (c.sourceBranch ?? 'out') === sourceBranch
      );
      if (existingSame) {
        setSelectedEditConnectorId(existingSame.id);
        setSelectedEditNodeId(null);
        return prev;
      }

      const sourceNode = prev.nodes.find((n) => n.id === sourceId);
      const isDecision = sourceNode?.nodeKind === 'decision';
      const defaultLabel =
        sourceBranch === 'yes'
          ? sourceNode?.yesLabel || 'Yes'
          : sourceBranch === 'no'
            ? sourceNode?.noLabel || 'No'
            : '';

      const newConn: S2PStageConnector = {
        id: `conn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        sourceId,
        targetId,
        sourceBranch,
        label: defaultLabel,
        dashed: false,
      };

      // For decision Yes/No outputs, replace any previous connector on that branch cleanly
      const filteredConnectors = isDecision
        ? prev.connectors.filter(
            (c) => !(c.sourceId === sourceId && c.sourceBranch === sourceBranch)
          )
        : prev.connectors;

      const next: S2PStageWorkflow = {
        ...prev,
        connectors: [...filteredConnectors, newConn],
      };
      if (hasValidationErrors) {
        setValidationErrors(validateStageWorkflow(next));
      }
      setSelectedEditConnectorId(newConn.id);
      setSelectedEditNodeId(null);
      return next;
    });
  };

  const handleAddNodeAt = (kind: S2PNodeKind, x?: number, y?: number) => {
    if (!draftStage) return;
    const centerFallback =
      typeof x !== 'number' || typeof y !== 'number'
        ? getCenterDropRef.current?.(kind) ?? { x: 200, y: 72 }
        : { x, y };
    const dropX = typeof x === 'number' ? x : centerFallback.x;
    const dropY = typeof y === 'number' ? y : centerFallback.y;

    const created = createBlankNode(kind, draftStage, dropX, dropY);
    setDraftStage((prev) => {
      if (!prev) return prev;
      const next: S2PStageWorkflow = {
        ...prev,
        nodes: [...prev.nodes, created],
      };
      if (hasValidationErrors) {
        setValidationErrors(validateStageWorkflow(next));
      }
      return next;
    });
    setSelectedEditNodeId(created.id);
    setSelectedEditConnectorId(null);
  };

  const selectedEditNode = useMemo(
    () =>
      draftStage?.nodes.find((n) => n.id === selectedEditNodeId) ?? null,
    [draftStage, selectedEditNodeId]
  );

  const selectedEditConnector = useMemo(
    () =>
      draftStage?.connectors.find((c) => c.id === selectedEditConnectorId) ?? null,
    [draftStage, selectedEditConnectorId]
  );

  return (
    <div id="flow-diagram-region" className="space-y-5">
      {/* Thin progress strip directly under the top bar */}
      {showProgressStrip && (
        <div
          className="wc-card px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3"
          aria-live="polite"
        >
          <div className="flex items-center gap-3 flex-1 min-w-[180px]">
            <span className="text-[13px] font-medium tabular-nums shrink-0">
              {completedStepsCount} of {pluralize(allSteps.length, 'step')}
            </span>
            <div
              className="flex-1 h-2 rounded-full overflow-hidden min-w-[60px]"
              style={{ backgroundColor: 'var(--wc-border)' }}
            >
              <div
                className="h-full transition-all duration-200"
                style={{
                  width: `${
                    allSteps.length > 0
                      ? Math.round((completedStepsCount / allSteps.length) * 100)
                      : 0
                  }%`,
                  backgroundColor: 'var(--wc-primary)',
                }}
              />
            </div>
          </div>
          <span
            className="text-[13px] font-medium wc-wrap-anywhere"
            style={{ color: 'var(--wc-navy-muted)' }}
          >
            {isAnimating
              ? 'Running today’s cycle...'
              : `Norvik Technologies · ${s2pRunSummary(held)}`}
          </span>
        </div>
      )}

      {/* Saved confirmation banner */}
      {savedBanner && !isEditing && (
        <div
          role="status"
          className="wc-banner-blue px-5 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2 text-[14px] font-medium">
            <span className="wc-dot wc-dot-amber" />
            <span>{savedBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setSavedBanner(null)}
            className="text-[12px] font-medium underline underline-offset-2 cursor-pointer"
            style={{ color: 'var(--wc-navy)' }}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Mission, Show workings switch, Run today's cycle, Edit workflow & By stage | Whole map */}
      <section className="wc-card p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-start sm:justify-between gap-4">
          <div className="space-y-1 max-w-3xl min-w-0 w-full sm:w-auto sm:flex-1">
            <div
              className="text-[13px] font-medium wc-wrap-anywhere flex flex-wrap items-center gap-x-2 gap-y-1"
              style={{ color: 'var(--wc-navy-muted)' }}
            >
              <span>Norvik Technologies · Source to Pay · Overseen by the Supervisor</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold" style={{ color: 'var(--wc-navy)' }}>
                {latestVersion.version === 1
                  ? 'Version 1'
                  : `Version ${latestVersion.version} saved by ${latestVersion.savedBy}`}
              </span>
            </div>
            <p className="font-display text-[20px] font-medium leading-snug wc-wrap-anywhere">
              {S2P_MISSION}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setHistoryOpen((prev) => !prev)}
              aria-expanded={historyOpen}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer whitespace-nowrap"
            >
              <History size={15} />
              <span>Version history ({workflowVersions.length})</span>
            </button>

            {!isEditing && (
              <button
                type="button"
                role="switch"
                aria-checked={showWorkings}
                onClick={() => setShowWorkings((prev) => !prev)}
                className="inline-flex items-center gap-2.5 px-3.5 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer"
              >
                <span>Show workings</span>
                <span
                  className="w-10 h-5 rounded-full p-0.5 flex items-center transition-colors"
                  style={{
                    backgroundColor: showWorkings
                      ? 'var(--wc-primary)'
                      : 'var(--wc-border-strong)',
                    justifyContent: showWorkings ? 'flex-end' : 'flex-start',
                  }}
                >
                  <span
                    className="w-4 h-4 rounded-full"
                    style={{ backgroundColor: 'var(--wc-card)' }}
                  />
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Version History drawer/panel */}
        {historyOpen && (
          <div
            className="p-4 wc-control space-y-2.5"
            style={{
              backgroundColor: 'var(--wc-surface-subtle)',
              border: '1px solid var(--wc-border)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-[13px] font-semibold">Version history</div>
              <button
                type="button"
                onClick={() => setHistoryOpen(false)}
                className="text-[12px] font-medium underline underline-offset-2 cursor-pointer"
                style={{ color: 'var(--wc-navy)' }}
              >
                Close
              </button>
            </div>
            <div className="divide-y" style={{ borderColor: 'var(--wc-border)' }}>
              {workflowVersions
                .slice()
                .reverse()
                .map((ver, idx) => (
                  <div
                    key={ver.version}
                    className="py-2 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-2 text-[13px]"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">Version {ver.version}</span>
                        {idx === 0 && (
                          <span className="wc-badge text-[11px] px-2 py-0.5 leading-none">
                            <span className="wc-dot wc-dot-sage" />
                            <span>Current</span>
                          </span>
                        )}
                        <span style={{ color: 'var(--wc-navy-muted)' }}>
                          Saved by {ver.savedBy} · {ver.savedAt}
                        </span>
                      </div>
                      <div className="text-[12px]" style={{ color: 'var(--wc-navy-muted)' }}>
                        {ver.summary}
                      </div>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* Under mission: Edit workflow + Segmented control By stage | Whole map */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            <span
              data-tour="tour-s2p-edit-btn"
              className="relative group inline-flex flex-1 sm:flex-initial"
              title={!canEditFlow ? editAccess.reason : 'Edit selected stage workflow'}
            >
              <button
                type="button"
                onClick={handleEnterEditMode}
                disabled={!canEditFlow || isEditing}
                title={!canEditFlow ? editAccess.reason : 'Edit selected stage workflow'}
                aria-label={
                  !canEditFlow
                    ? `Edit workflow (${editAccess.reason})`
                    : 'Edit workflow'
                }
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-[15px] font-medium wc-btn-outline cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed whitespace-nowrap"
              >
                {canEditFlow ? (
                  <Pencil size={18} className="shrink-0" />
                ) : (
                  <Lock size={16} className="shrink-0" />
                )}
                <span>{isEditing ? `Editing Stage ${selectedStageIndex}` : 'Edit workflow'}</span>
              </button>
              {!canEditFlow && (
                <span
                  role="tooltip"
                  className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity absolute left-1/2 -translate-x-1/2 bottom-full mb-1.5 z-30 px-2.5 py-1 text-[12px] font-medium whitespace-nowrap wc-control"
                  style={{
                    backgroundColor: 'var(--wc-navy)',
                    color: 'var(--wc-card)',
                    boxShadow: 'var(--wc-shadow-card)',
                  }}
                >
                  {editAccess.reason}
                </span>
              )}
            </span>
          </div>

          <div
            className="inline-flex p-1 wc-control gap-1 self-start sm:self-auto"
            style={{ backgroundColor: 'transparent', border: '1px solid var(--wc-border)' }}
            role="tablist"
            onKeyDown={handleTabListKeyDown}
            aria-label="Diagram view mode"
          >
            {(['By stage', 'Whole map'] as const).map((mode) => {
              const active = viewMode === mode;
              const disabled = isEditing && mode === 'Whole map';
              return (
                <button
                  key={mode}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  disabled={disabled}
                  onClick={() => {
                    if (!disabled) setViewMode(mode);
                  }}
                  className="px-4 py-1.5 text-[13px] font-medium wc-control cursor-pointer transition-colors whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
                  style={{
                    backgroundColor: active ? 'var(--wc-primary)' : 'transparent',
                    color: active ? 'var(--wc-card)' : 'var(--wc-navy)',
                  }}
                >
                  {mode}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Row of SIX stage cards — neutral white; selected shown by 2px navy outline & bold title */}
      {/* While the part timeline is open the strip stays in view from lg up, so a row lower in the
          timeline still shows which stage it lights up (UI-15, 768px-high screens). */}
      <section
        ref={stagesRef}
        aria-label="Six stages"
        data-tour="tour-s2p-stages"
        className={`space-y-2.5 scroll-mt-4 ${partOpen ? 'lg:sticky lg:top-0 lg:z-10 lg:py-2' : ''}`}
        style={partOpen ? { backgroundColor: 'var(--wc-ground)' } : undefined}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          {stages.map((stage) => {
            const isSelected = viewMode === 'By stage' && selectedStageIndex === stage.index;
            const isFollowed = partOpen && partStageIndex === stage.index;
            const resultText = getStageResultText(stage.index);
            const stagePhases = stage.steps.map((st) => stepPhases[st.id] ?? 'idle');
            const hasFailed = stagePhases.includes('failed');
            const hasBlocked = stagePhases.includes('blocked');
            const allCompleted =
              stagePhases.length > 0 &&
              stagePhases.every((p) => p === 'done' || p === 'failed' || p === 'blocked');

            return (
              <button
                key={stage.index}
                type="button"
                disabled={isEditing && !isSelected}
                onClick={() => {
                  if (isEditing) return;
                  setSelectedStageIndex(stage.index);
                  setViewMode('By stage');
                  setSelectedStep(null);
                }}
                title={
                  isEditing && !isSelected
                    ? 'Save or cancel current stage edits before switching stages'
                    : undefined
                }
                className="text-left p-4 wc-control transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed flex flex-col justify-between gap-2 min-w-0"
                style={{
                  borderRadius: '18px',
                  color: 'var(--wc-navy)',
                  border: isSelected
                    ? '2px solid var(--wc-primary)'
                    : '1px solid var(--wc-border)',
                  boxShadow: isFollowed
                    ? '0 0 0 3px var(--wc-primary-soft), var(--wc-shadow-card)'
                    : 'var(--wc-shadow-card)',
                  backgroundColor: isFollowed ? 'var(--wc-primary-soft)' : 'var(--wc-card)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span
                    className="text-[13px] font-medium tabular-nums"
                    style={{ color: 'var(--wc-navy-muted)' }}
                  >
                    Stage {stage.index}
                  </span>
                  {isSelected && (
                    <span className="wc-badge-data text-[12px] px-2 py-0.5 leading-none">
                      {isEditing ? 'editing' : 'shown below'}
                    </span>
                  )}
                </div>

                <div
                  className="font-display text-[20px] leading-tight wc-wrap-anywhere"
                  style={{
                    color: 'var(--wc-navy)',
                    fontWeight: isSelected ? 700 : 500,
                  }}
                >
                  {stage.name}
                </div>

                <div
                  className="text-[13px] leading-snug flex items-start gap-1.5 min-w-0"
                  style={{ color: 'var(--wc-navy-muted)' }}
                >
                  {allCompleted && (
                    <span
                      className={`wc-dot mt-1.5 ${
                        hasFailed ? 'wc-dot-brick' : hasBlocked ? 'wc-dot-tan' : 'wc-dot-sage'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                  <span className="wc-wrap-anywhere">{resultText}</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Message under the stage strip */}
        <p className="px-1 text-[13px] font-medium wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
          {S2P_STAGE_STRIP_NOTE}
        </p>
      </section>

      {partOpen && (
        <PartTimeline
          rows={partRows}
          onHighlightStage={setPartStageIndex}
          onOpenCase={onOpenCase}
          onClose={closePart}
        />
      )}

      {/* Main Diagram Area: Inline Editor / View-Only Stage Canvas OR Whole map */}
      {viewMode === 'By stage' && displayedStageWorkflow ? (
        <section className="wc-card overflow-hidden">
          {isEditing && draftStage ? (
            <>
              {/* Edit Mode Toolbar */}
              <div
                className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
                style={{
                  backgroundColor: 'var(--wc-surface-subtle)',
                  borderBottom: '1px solid var(--wc-border)',
                }}
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="wc-badge text-[12px]">
                      <span className="wc-dot wc-dot-tan" />
                      <span>Edit mode</span>
                    </span>
                    <h3 className="font-display text-[19px] font-medium">
                      Stage {draftStage.stageIndex}: {draftStage.name}
                    </h3>
                  </div>
                  <p className="text-[12px]" style={{ color: 'var(--wc-navy-muted)' }}>
                    Drag nodes to reposition, drag from an output handle to an input handle to connect, or select any element to edit its properties.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleResetStageToDefault}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw size={15} />
                    <span>Reset to default</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCancelEdit}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer whitespace-nowrap"
                  >
                    <X size={15} />
                    <span>Cancel</span>
                  </button>
                  <span
                    data-tour="tour-s2p-save-version"
                    className="inline-flex flex-wrap items-center gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => setHistoryOpen((prev) => !prev)}
                      aria-expanded={historyOpen}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer whitespace-nowrap"
                    >
                      <History size={15} />
                      <span>Version history ({workflowVersions.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveEdit}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-medium wc-btn-primary cursor-pointer whitespace-nowrap"
                    >
                      <Save size={15} />
                      <span>Save</span>
                    </button>
                  </span>
                </div>
              </div>

              {/* Validation Error Summary */}
              {hasValidationErrors && (
                <div
                  role="alert"
                  className="px-5 py-3 flex flex-col gap-1.5"
                  style={{
                    backgroundColor: 'var(--wc-bad-soft)',
                    borderBottom: '1px solid var(--wc-brick)',
                    color: 'var(--wc-navy)',
                  }}
                >
                  <div className="flex items-center gap-2 text-[13px] font-semibold">
                    <AlertCircle size={15} style={{ color: 'var(--wc-brick)' }} />
                    <span>Cannot save workflow yet. Fix the following issues:</span>
                  </div>
                  <ul className="pl-6 list-disc text-[12px] space-y-0.5">
                    {Object.entries(validationErrors.nodeErrors).map(([nodeId, errs]) => {
                      const n = draftStage.nodes.find((item) => item.id === nodeId);
                      return (
                        <li key={nodeId}>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedEditNodeId(nodeId);
                              setSelectedEditConnectorId(null);
                            }}
                            className="font-medium underline underline-offset-2 cursor-pointer text-left"
                          >
                            {n ? `${n.code} ${n.title}` : nodeId}
                          </button>
                          : {errs.join(', ')}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {/* 3-Pane Editor Layout */}
              {/* Properties sit beside the canvas from xl; below that they go under it, so the canvas keeps
                  the card's width at 1024 (UI-15: steps were out of view in a 180px canvas). */}
              <div className="flex flex-col xl:flex-row min-h-[540px]">
                {/* Admin tour step 3 highlights the palette and the canvas, not the properties panel */}
                <div
                  data-tour="tour-s2p-decision-props"
                  className="flex-1 flex flex-col lg:flex-row min-w-0"
                >
                  <S2PEditorPalette
                    connectMode={connectMode}
                    onToggleConnectMode={() => setConnectMode((prev) => !prev)}
                    onQuickAddNode={(kind) => handleAddNodeAt(kind)}
                  />

                  <S2PStageCanvas
                    stage={draftStage}
                    isEditing={true}
                    showWorkings={false}
                    stepPhases={stepPhases}
                    selectedViewNodeId={null}
                    selectedEditNodeId={selectedEditNodeId}
                    selectedEditConnectorId={selectedEditConnectorId}
                    nodeErrors={validationErrors.nodeErrors}
                    connectMode={connectMode}
                    tourTargetId={tourTargetId}
                    getCenterDropRef={getCenterDropRef}
                    onSelectViewNode={() => {}}
                    onSelectEditNode={(nodeId) => {
                      setSelectedEditNodeId(nodeId);
                      if (nodeId) setSelectedEditConnectorId(null);
                    }}
                    onSelectEditConnector={(connId) => {
                      setSelectedEditConnectorId(connId);
                      if (connId) setSelectedEditNodeId(null);
                    }}
                    onMoveNode={handleMoveNode}
                    onDeleteNode={handleDeleteNode}
                    onCreateConnector={handleCreateConnector}
                    onDropPaletteNode={(kind, x, y) => handleAddNodeAt(kind, x, y)}
                  />
                </div>

                <S2PEditorProperties
                  stage={draftStage}
                  selectedNode={selectedEditNode}
                  selectedConnector={selectedEditConnector}
                  selectedNodeErrors={
                    selectedEditNode ? validationErrors.nodeErrors[selectedEditNode.id] ?? [] : []
                  }
                  tourTargetId={tourTargetId}
                  onUpdateNode={handleUpdateNode}
                  onDeleteNode={handleDeleteNode}
                  onUpdateConnector={handleUpdateConnector}
                  onDeleteConnector={handleDeleteConnector}
                />
              </div>
            </>
          ) : (
            <div className="p-6 space-y-5">
              {/* View Mode Stage Header */}
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="text-[13px] font-medium tabular-nums"
                      style={{ color: 'var(--wc-navy-muted)' }}
                    >
                      Stage {displayedStageWorkflow.stageIndex} of 6
                    </span>
                    {displayedStageWorkflow.incomingChip && (
                      <span className="wc-badge-data text-[12px]">
                        {displayedStageWorkflow.incomingChip}
                      </span>
                    )}
                    {displayedStageWorkflow.outgoingChip && (
                      <span className="wc-badge-data text-[12px]">
                        {displayedStageWorkflow.outgoingChip}
                      </span>
                    )}
                  </div>
                  <h3 className="font-display text-[22px] font-medium leading-tight">
                    {displayedStageWorkflow.name}
                  </h3>
                </div>

                <div className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                  Select any step to inspect rules &amp; workings
                </div>
              </div>

              {/* View Mode Stage Canvas */}
              <S2PStageCanvas
                stage={displayedStageWorkflow}
                isEditing={false}
                showWorkings={showWorkings}
                stepPhases={stepPhases}
                selectedViewNodeId={selectedStep?.id ?? null}
                selectedEditNodeId={null}
                selectedEditConnectorId={null}
                nodeErrors={{}}
                connectMode={false}
                tourTargetId={tourTargetId}
                onSelectViewNode={(node) => {
                  const step = nodeToS2PStep(node, displayedStageWorkflow.connectors);
                  setSelectedStep(step);
                }}
                onSelectEditNode={() => {}}
                onSelectEditConnector={() => {}}
                onMoveNode={() => {}}
                onDeleteNode={() => {}}
                onCreateConnector={() => {}}
                onDropPaletteNode={() => {}}
              />

              {/* Plain Legend (no developer border/pixel wording) */}
              <div
                className="pt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-[12px]"
                style={{
                  borderTop: '1px solid var(--wc-border)',
                  color: 'var(--wc-navy-muted)',
                }}
              >
                <span className="inline-flex items-center gap-2">
                  <span
                    className="w-4 h-3 rounded-[4px] inline-block"
                    style={{
                      backgroundColor: 'var(--wc-card)',
                      border: '2px solid var(--wc-navy)',
                    }}
                  />
                  <span>Digital employee</span>
                </span>
                <span className="inline-flex items-center gap-2">
                  <span
                    className="w-4 h-3 rounded-[4px] inline-block"
                    style={{
                      backgroundColor: 'var(--wc-card)',
                      border: '1px solid var(--wc-navy)',
                    }}
                  />
                  <span>Person</span>
                </span>
                <span className="inline-flex items-center gap-2">
                  <span
                    className="w-4 h-3 rounded-[4px] inline-block"
                    style={{
                      backgroundColor: 'var(--wc-surface-subtle)',
                      border: '1px solid var(--wc-border-strong)',
                    }}
                  />
                  <span>System job</span>
                </span>
              </div>
            </div>
          )}
        </section>
      ) : (
        <WholeMapCanvas
          stages={stages}
          showWorkings={showWorkings}
          stepPhases={stepPhases}
          selectedStepId={selectedStep?.id ?? null}
          onSelectStep={(step) => setSelectedStep(step)}
        />
      )}

      {/* Step Detail Panel opened when clicking any step box in view mode */}
      {!isEditing && selectedStep && (
        <StepDetailPanel
          step={selectedStep}
          phase={stepPhases[selectedStep.id] ?? 'idle'}
          hasRun={hasAnimatedRun}
          onClose={() => setSelectedStep(null)}
          onNavigate={onNavigate}
          onOpenEmployeeProfile={onOpenEmployeeProfile}
        />
      )}
    </div>
  );
};
