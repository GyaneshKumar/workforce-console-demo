/** A node and an arrow of the workflow graph (the shape the retired canvas library used). */
interface GraphNode<D> {
  id: string;
  type?: string;
  position: { x: number; y: number };
  data: D;
}
interface GraphEdge<D> {
  id: string;
  source: string;
  target: string;
  type?: string;
  data?: D;
}
import {
  isS2POngoingStep,
  s2pWholeMapEdges,
  S2P_STAGES,
  S2PActorKind,
  S2PBackArrow,
  S2PStage,
  S2PStep,
} from './s2pFlowData';
import { money, S2P_STORY } from './s2pStory';

export type BuilderNodeKind =
  | 'digital'
  | 'person'
  | 'system'
  | 'external'
  | 'approval-gate'
  | 'condition'
  | 'start'
  | 'end';

export interface S2PGraphNodeData extends Record<string, unknown> {
  title: string;
  stepNumber: string;
  stageIndex: number;
  kind: BuilderNodeKind;
  jobTitle: string;
  secondaryRole?: string;
  systemName: string;
  reads: string;
  produces: string;
  mayDoAlone: string;
  needsPersonWhen: string;
  status: 'Live' | 'Not onboarded';
  owner: string;
  plainSentence: string;
  workings: string;
  countBeforeRun: string;
  countAfterRun: string;
  doneHeadline: string;
  postRunPhase?: 'done' | 'failed' | 'blocked';
  pendingDecisionsAfterRun?: number;
  blockedReason?: string;
  gateAmount?: string;
  branchOutputs?: [string, string];
}

export interface S2PGraphEdgeData extends Record<string, unknown> {
  label: string;
  dashed: boolean;
}

export type S2PFlowNode = GraphNode<S2PGraphNodeData>;
export type S2PFlowEdge = GraphEdge<S2PGraphEdgeData>;

export interface WorkflowVersionRecord {
  versionNumber: number;
  label: string;
  publishedBy: string;
  publishedAt: string;
  reason: string;
  nodes: S2PFlowNode[];
  edges: S2PFlowEdge[];
}

export interface ValidationIssue {
  id: string;
  severity: 'error' | 'warning';
  message: string;
  nodeId?: string;
  edgeId?: string;
}

export interface PublishDiffSummary {
  addedNodes: string[];
  removedNodes: string[];
  movedNodes: string[];
  changedArrows: string[];
}

export const BUILDER_COL_W = 340;
export const BUILDER_COL_GAP = 24;
export const BUILDER_COL_STEP = BUILDER_COL_W + BUILDER_COL_GAP;

export function getStageColumnX(stageIndex: number): number {
  return 24 + (stageIndex - 1) * BUILDER_COL_STEP;
}

export function getStageIndexFromX(x: number): number {
  const rel = x - 24 + BUILDER_COL_W * 0.35;
  const idx = Math.floor(rel / BUILDER_COL_STEP) + 1;
  return Math.max(1, Math.min(6, idx));
}

export const PALETTE_DIGITAL_ROLES = [
  'Buying assistant',
  'Sourcing analyst',
  'Onboarding specialist',
  'Trade compliance analyst',
  'Exceptions analyst',
  'Payments & close analyst',
] as const;

export const PALETTE_PERSON_ROLES = [
  'Requester',
  'Budget owner',
  'Buyer',
  'Approver',
  'Category manager',
  'Procurement operations lead',
  'Supplier master lead',
  'Trade compliance lead',
  'Receiving clerk',
  'AP lead',
  'Controller',
] as const;

export const PALETTE_SYSTEM_JOBS = [
  { label: 'ERP', detail: 'Sync POs, receipts, and supplier master records' },
  { label: 'e-sign', detail: 'Dispatch and track contract signatures' },
  { label: 'portal', detail: 'Collect supplier risk forms and invoices' },
  { label: 'bank sync', detail: 'Reconcile settlement files and bank feeds' },
] as const;

const SYSTEM_DEFAULTS: Record<string, string> = {
  '1.1': 'Norvik Portal',
  '1.2': 'Norvik ERP',
  '1.3': 'Norvik ERP',
  '2.1': 'Norvik ERP',
  '2.2': 'Norvik ERP',
  '2.3': 'Supplier Portal',
  '2.4': 'Supplier Portal',
  '2.5': 'Registry & Sanctions Screening',
  '2.6': 'e-sign',
  '2.7': 'Norvik ERP',
  '2.8': 'Registry & Sanctions Screening',
  '2.9': 'Norvik ERP',
  '3.1': 'Norvik ERP',
  '3.2': 'Norvik ERP',
  '4.1': 'Norvik ERP',
  '5.1': 'Supplier Portal',
  '5.2': 'Norvik ERP',
  '5.3': 'Norvik ERP',
  '5.4': 'Customs broker feed (entry summaries)',
  '6.1': 'Norvik ERP',
  '6.2': 'Norvik ERP',
  '6.3': 'Bank Sync',
  '6.4': 'Bank Sync',
};

/** When a person is needed at a step a digital employee performs. */
const NEEDS_PERSON_WHEN: Record<string, string> = {
  '2.9': 'Always: Supplier master lead, then Controller as second approver',
  '5.2': `Difference outside ${S2P_STORY.tolerance}, or a receipt is missing`,
  '5.4': `Duty difference above ${money(1_000)}`,
};

export function createSeededV0Graph(): {
  nodes: S2PFlowNode[];
  edges: S2PFlowEdge[];
} {
  const nodes: S2PFlowNode[] = [];
  const edges: S2PFlowEdge[] = [];

  // Start node in Stage 1
  nodes.push({
    id: 'start-node',
    type: 's2pNode',
    position: { x: getStageColumnX(1) + 46, y: 74 },
    data: {
      title: 'Start',
      stepNumber: 'Start',
      stageIndex: 1,
      kind: 'start',
      jobTitle: 'Workflow trigger',
      systemName: 'Norvik Portal',
      reads: 'Purchase demand signal & purchase request',
      produces: 'Active request',
      mayDoAlone: 'Triggers workflow intake',
      needsPersonWhen: 'Never',
      status: 'Live',
      owner: 'Procurement operations lead',
      plainSentence: 'Starts the Norvik Technologies Source to Pay cycle.',
      workings: 'Entry point for every purchase cycle.',
      countBeforeRun: 'Ready',
      countAfterRun: 'Triggered',
      doneHeadline: 'Triggered',
    },
  });

  const stepNodeIds: string[] = [];

  S2P_STAGES.forEach((stage) => {
    const colX = getStageColumnX(stage.index);
    stage.steps.forEach((step, idxInStage) => {
      const yOffset = stage.index === 1 ? 228 : 88;
      // Analyst answers 13.1: the ongoing pair (2.8, 2.9) sits apart, below the path steps.
      const ongoingGap = isS2POngoingStep(step.id) ? 72 : 0;
      const y = yOffset + idxInStage * 168 + ongoingGap;
      const x = colX + 46;
      const nodeId = `step-${step.id}`;
      stepNodeIds.push(nodeId);

      nodes.push({
        id: nodeId,
        type: 's2pNode',
        position: { x, y },
        data: {
          title: step.title,
          stepNumber: step.code,
          stageIndex: stage.index,
          kind: step.actorKind,
          jobTitle: step.jobTitle,
          secondaryRole: step.secondaryRole,
          systemName: SYSTEM_DEFAULTS[step.id] ?? 'Norvik ERP',
          reads: step.reads,
          produces: step.produces,
          mayDoAlone: step.authorityDetail,
          needsPersonWhen:
            NEEDS_PERSON_WHEN[step.id] ??
            (step.actorKind === 'digital'
              ? 'Value exceeds policy limit or exception raised'
              : 'Always handled by assigned role'),
          status: step.live ? 'Live' : 'Not onboarded',
          owner:
            step.stageIndex === 2
              ? 'Supplier master lead'
              : step.stageIndex === 5
                ? 'AP lead'
                : step.stageIndex === 6
                  ? 'Controller'
                  : 'Procurement operations lead',
          plainSentence: step.plainSentence,
          workings: step.workings,
          countBeforeRun: step.countBeforeRun,
          countAfterRun: step.countAfterRun,
          doneHeadline: step.doneHeadline,
          postRunPhase: step.postRunPhase,
          pendingDecisionsAfterRun: step.pendingDecisionsAfterRun,
          blockedReason: step.blockedReason,
        },
      });
    });
  });

  // End node in Stage 6
  const payCount = S2P_STAGES[5].steps.length;
  nodes.push({
    id: 'end-node',
    type: 's2pNode',
    position: { x: getStageColumnX(6) + 46, y: 88 + payCount * 168 },
    data: {
      title: 'End',
      stepNumber: 'End',
      stageIndex: 6,
      kind: 'end',
      jobTitle: 'Cycle complete',
      systemName: 'Norvik ERP',
      reads: 'Closed invoice ledger status',
      produces: 'Archived audit record',
      mayDoAlone: 'Closes cycle ledger',
      needsPersonWhen: 'Never',
      status: 'Live',
      owner: 'Controller',
      plainSentence: 'Marks the completion of the Source to Pay cycle.',
      workings: 'Final state after bank sync.',
      countBeforeRun: 'Ready',
      countAfterRun: 'Completed',
      doneHeadline: 'Completed',
    },
  });

  // Start -> 1.1
  edges.push({
    id: 'e-start-1.1',
    source: 'start-node',
    target: 'step-1.1',
    type: 's2pEdge',
    data: { label: 'shortage need', dashed: false },
  });

  // Forward edges: the whole map's arrows (analyst answers 13.1). The main path runs from 1.3
  // straight to 3.1; stage 2 is a branch from 1.3 that rejoins at 3.1; the ongoing steps 2.8
  // and 2.9 have no arrows.
  const crossStageLabels: Record<string, string> = {
    '3.2': 'issued purchase order',
    '4.1': 'goods receipt',
    '5.4': 'matched invoices',
  };
  s2pWholeMapEdges(S2P_STAGES)
    .filter((e) => e.kind !== 'back')
    .forEach((e) => {
      edges.push({
        id: `e-${e.from}-${e.to}`,
        source: `step-${e.from}`,
        target: `step-${e.to}`,
        type: 's2pEdge',
        data: { label: e.label ?? crossStageLabels[e.from] ?? 'hand-off', dashed: false },
      });
    });

  // 6.4 -> End
  edges.push({
    id: 'e-6.4-end',
    source: 'step-6.4',
    target: 'end-node',
    type: 's2pEdge',
    data: { label: 'closed cycle', dashed: false },
  });

  // Dashed return / next-cycle arrows
  S2P_STAGES.forEach((stage) => {
    stage.backArrows.forEach((back) => {
      if (isS2POngoingStep(back.fromStepId) || isS2POngoingStep(back.toStepId)) return;
      edges.push({
        id: `e-back-${back.id}`,
        source: `step-${back.fromStepId}`,
        target: `step-${back.toStepId}`,
        type: 's2pEdge',
        data: { label: back.label, dashed: true },
      });
    });
  });

  return { nodes, edges };
}

export function renumberNodesByStage(nodes: S2PFlowNode[]): S2PFlowNode[] {
  const counters: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
  // Sort nodes inside each stage by Y position (preserving clean top-to-bottom order)
  const orderedIdsByStage: Record<number, string[]> = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };

  const operational = nodes.filter(
    (n) => n.data.kind !== 'start' && n.data.kind !== 'end'
  );
  operational
    .slice()
    .sort((a, b) => a.position.y - b.position.y || a.position.x - b.position.x)
    .forEach((n) => {
      const st = Math.max(1, Math.min(6, n.data.stageIndex));
      orderedIdsByStage[st].push(n.id);
    });

  const numberById: Record<string, string> = {};
  for (let st = 1; st <= 6; st++) {
    orderedIdsByStage[st].forEach((id) => {
      counters[st] += 1;
      numberById[id] = `${st}.${counters[st]}`;
    });
  }

  return nodes.map((n) => {
    if (n.data.kind === 'start') {
      return { ...n, data: { ...n.data, stepNumber: 'Start' } };
    }
    if (n.data.kind === 'end') {
      return { ...n, data: { ...n.data, stepNumber: 'End' } };
    }
    const assigned = numberById[n.id] ?? n.data.stepNumber;
    if (assigned === n.data.stepNumber) return n;
    return {
      ...n,
      data: {
        ...n.data,
        stepNumber: assigned,
      },
    };
  });
}

export function validateWorkflowGraph(
  nodes: S2PFlowNode[],
  edges: S2PFlowEdge[]
): { errors: ValidationIssue[]; warnings: ValidationIssue[] } {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];

  const startNodes = nodes.filter((n) => n.data.kind === 'start');
  const endNodes = nodes.filter((n) => n.data.kind === 'end');

  if (startNodes.length > 1) {
    errors.push({
      id: 'err-multiple-start',
      severity: 'error',
      message: `More than one Start node exists (${startNodes.length}). Keep exactly one Start node.`,
      nodeId: startNodes[1].id,
    });
  }
  if (endNodes.length === 0) {
    errors.push({
      id: 'err-no-end',
      severity: 'error',
      message: 'Workflow has no End node. Add an End node and connect the final step.',
    });
  }

  // 1. Disconnected nodes. Ongoing steps (analyst answers 13.1: 2.8 and 2.9, upkeep of active
  // suppliers) are not on the path of a purchase and may stand alone.
  nodes.forEach((node) => {
    if (isS2POngoingStep(node.id.replace(/^step-/, ''))) return;
    const connected = edges.some((e) => e.source === node.id || e.target === node.id);
    if (!connected) {
      errors.push({
        id: `err-disconnected-${node.id}`,
        severity: 'error',
        message: `Node ${node.data.stepNumber} (${node.data.title}) has no connection.`,
        nodeId: node.id,
      });
    }
  });

  // 2. Solid (non-dashed) loop detection via DFS
  const solidEdges = edges.filter((e) => !e.data?.dashed);
  const adj: Record<string, S2PFlowEdge[]> = {};
  nodes.forEach((n) => {
    adj[n.id] = [];
  });
  solidEdges.forEach((e) => {
    if (adj[e.source]) {
      adj[e.source].push(e);
    }
  });

  const color: Record<string, 0 | 1 | 2> = {};
  nodes.forEach((n) => {
    color[n.id] = 0;
  });

  const reportedLoopEdges = new Set<string>();
  const dfs = (u: string) => {
    color[u] = 1;
    for (const edge of adj[u] ?? []) {
      const v = edge.target;
      if (color[v] === 1) {
        if (!reportedLoopEdges.has(edge.id)) {
          reportedLoopEdges.add(edge.id);
          errors.push({
            id: `err-loop-${edge.id}`,
            severity: 'error',
            message: `Solid loop detected on arrow "${edge.data?.label || 'hand-off'}". Mark return arrows as "dashed: back or next cycle".`,
            edgeId: edge.id,
          });
        }
      } else if (color[v] === 0) {
        dfs(v);
      }
    }
    color[u] = 2;
  };

  nodes.forEach((n) => {
    if (color[n.id] === 0) dfs(n.id);
  });

  // 3. Warning: Digital employee missing "May do alone" limit
  nodes.forEach((n) => {
    if (n.data.kind === 'digital' && !n.data.mayDoAlone.trim()) {
      warnings.push({
        id: `warn-limit-${n.id}`,
        severity: 'warning',
        message: `Digital employee "${n.data.stepNumber} ${n.data.title}" has no "May do alone" limit.`,
        nodeId: n.id,
      });
    }
  });

  // 4. Warning: "Release payment" segregation of duties & person/gate check
  const releaseNodes = nodes.filter((n) =>
    n.data.title.toLowerCase().includes('release payment')
  );
  const createPaymentNodes = nodes.filter((n) =>
    n.data.title.toLowerCase().includes('create payment')
  );

  releaseNodes.forEach((relNode) => {
    // Reverse BFS along solid edges to inspect predecessors
    const visited = new Set<string>();
    const queue = [relNode.id];
    const predecessors: S2PFlowNode[] = [];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const e of solidEdges) {
        if (e.target === cur && !visited.has(e.source)) {
          visited.add(e.source);
          const found = nodes.find((n) => n.id === e.source);
          if (found) {
            predecessors.push(found);
            queue.push(found.id);
          }
        }
      }
    }

    const hasPersonOrGateBefore = predecessors.some(
      (p) => p.data.kind === 'person' || p.data.kind === 'approval-gate'
    );
    if (!hasPersonOrGateBefore) {
      warnings.push({
        id: `warn-sod-gate-${relNode.id}`,
        severity: 'warning',
        message: `"${relNode.data.stepNumber} ${relNode.data.title}" has no person or approval gate before it.`,
        nodeId: relNode.id,
      });
    }

    const sameActorCreator = createPaymentNodes.find(
      (cp) =>
        cp.data.jobTitle.trim().toLowerCase() ===
        relNode.data.jobTitle.trim().toLowerCase()
    );
    if (sameActorCreator) {
      warnings.push({
        id: `warn-sod-same-${relNode.id}`,
        severity: 'warning',
        message: `Segregation of duties: "${sameActorCreator.data.jobTitle}" must not both create and release a payment.`,
        nodeId: relNode.id,
      });
    }
  });

  return { errors, warnings };
}

export function computePublishDiff(
  baseNodes: S2PFlowNode[],
  baseEdges: S2PFlowEdge[],
  draftNodes: S2PFlowNode[],
  draftEdges: S2PFlowEdge[]
): PublishDiffSummary {
  const baseById = new Map(baseNodes.map((n) => [n.id, n]));
  const draftById = new Map(draftNodes.map((n) => [n.id, n]));

  const addedNodes: string[] = [];
  const removedNodes: string[] = [];
  const movedNodes: string[] = [];

  draftNodes.forEach((dn) => {
    const bn = baseById.get(dn.id);
    if (!bn) {
      addedNodes.push(`${dn.data.stepNumber} ${dn.data.title}`);
    } else if (
      bn.data.stageIndex !== dn.data.stageIndex ||
      bn.data.title !== dn.data.title ||
      bn.data.status !== dn.data.status
    ) {
      movedNodes.push(
        `${dn.data.stepNumber} ${dn.data.title} (Stage ${bn.data.stageIndex} → Stage ${dn.data.stageIndex})`
      );
    }
  });

  baseNodes.forEach((bn) => {
    if (!draftById.has(bn.id)) {
      removedNodes.push(`${bn.data.stepNumber} ${bn.data.title}`);
    }
  });

  const changedArrows: string[] = [];
  const baseEdgesById = new Map(baseEdges.map((e) => [e.id, e]));
  const draftEdgesById = new Map(draftEdges.map((e) => [e.id, e]));

  draftEdges.forEach((de) => {
    const be = baseEdgesById.get(de.id);
    if (!be) {
      changedArrows.push(`Added arrow "${de.data?.label || 'hand-off'}"`);
    } else if (
      be.data?.label !== de.data?.label ||
      Boolean(be.data?.dashed) !== Boolean(de.data?.dashed)
    ) {
      changedArrows.push(`Updated arrow "${de.data?.label || 'hand-off'}"`);
    }
  });

  baseEdges.forEach((be) => {
    if (!draftEdgesById.has(be.id)) {
      changedArrows.push(`Removed arrow "${be.data?.label || 'hand-off'}"`);
    }
  });

  return { addedNodes, removedNodes, movedNodes, changedArrows };
}

function mapKindToActorKind(kind: BuilderNodeKind): S2PActorKind {
  if (kind === 'digital') return 'digital';
  if (kind === 'person' || kind === 'approval-gate') return 'person';
  if (kind === 'external') return 'external';
  return 'system';
}

export function graphToStages(
  nodes: S2PFlowNode[],
  edges: S2PFlowEdge[]
): { stages: S2PStage[]; allSteps: S2PStep[]; allEdges: S2PFlowEdge[] } {
  const operationalNodes = nodes.filter(
    (n) => n.data.kind !== 'start' && n.data.kind !== 'end'
  );
  const nodeById = new Map(operationalNodes.map((n) => [n.id, n]));

  const stages: S2PStage[] = S2P_STAGES.map((templateStage) => {
    const stageNodes = operationalNodes
      .filter((n) => n.data.stageIndex === templateStage.index)
      .slice()
      .sort((a, b) => a.position.y - b.position.y || a.position.x - b.position.x);

    const steps: S2PStep[] = stageNodes.map((n, idx) => {
      const nextInStage = stageNodes[idx + 1];
      const fwdEdge = nextInStage
        ? edges.find(
            (e) =>
              e.source === n.id &&
              e.target === nextInStage.id &&
              !e.data?.dashed
          )
        : edges.find((e) => e.source === n.id && !e.data?.dashed);

      const stepId = n.id.replace(/^step-/, '');
      return {
        id: stepId,
        code: n.data.stepNumber,
        stageIndex: templateStage.index,
        title: n.data.title,
        actorKind: mapKindToActorKind(n.data.kind),
        jobTitle: n.data.jobTitle,
        secondaryRole: n.data.secondaryRole,
        live: n.data.status === 'Live',
        forwardHandOff: fwdEdge?.data?.label || undefined,
        plainSentence: n.data.plainSentence,
        reads: n.data.reads,
        produces: n.data.produces,
        authorityLabel:
          n.data.kind === 'digital' ? 'May do alone' : 'Decision made here',
        authorityDetail: n.data.mayDoAlone,
        workings: n.data.workings,
        countBeforeRun: n.data.countBeforeRun,
        countAfterRun: n.data.countAfterRun,
        doneHeadline: n.data.doneHeadline,
        postRunPhase: n.data.postRunPhase,
        pendingDecisionsAfterRun: n.data.pendingDecisionsAfterRun,
        blockedReason: n.data.blockedReason,
      };
    });

    const backArrows: S2PBackArrow[] = edges
      .filter((e) => e.data?.dashed)
      .map((e) => {
        const src = nodeById.get(e.source);
        const tgt = nodeById.get(e.target);
        if (
          !src ||
          !tgt ||
          src.data.stageIndex !== templateStage.index ||
          tgt.data.stageIndex !== templateStage.index
        ) {
          return null;
        }
        return {
          id: e.id,
          fromStepId: src.id.replace(/^step-/, ''),
          toStepId: tgt.id.replace(/^step-/, ''),
          label: e.data?.label || 'back / next cycle',
        };
      })
      .filter((x): x is S2PBackArrow => x !== null);

    return {
      ...templateStage,
      steps,
      backArrows,
    };
  });

  return {
    stages,
    allSteps: stages.flatMap((s) => s.steps),
    allEdges: edges,
  };
}
