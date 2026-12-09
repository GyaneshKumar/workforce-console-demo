import {
  isS2POngoingStep,
  S2P_STAGE_NAMES,
  S2P_STAGES,
  S2P_STEP_CODES,
  S2PActorKind,
  S2PBackArrow,
  S2PStage,
  S2PStep,
} from './s2pFlowData';
import { money, S2P_STORY } from './s2pStory';

export type S2PNodeKind = 'process' | 'decision' | 'approval' | 'invoke-digital';

export type S2PPerformedBy = 'Person' | 'Digital employee' | 'System job' | 'External';

export type DecisionField =
  | 'Invoice amount'
  | 'Variance %'
  | 'Duty variance $'
  | 'Supplier risk score'
  | 'Country of origin'
  | 'Bank verified';

export type DecisionOperator = '>' | '>=' | '<' | '<=' | '=' | '!=' | 'contains';

export interface S2PDecisionCondition {
  field: DecisionField;
  operator: DecisionOperator;
  value: string;
  secondaryClause?: string;
}

export interface S2PStageNode {
  id: string;
  code: string;
  stageIndex: number;
  nodeKind: S2PNodeKind;
  title: string;
  description: string;
  owner: string;
  slaHours: number;
  x: number;
  y: number;
  /** Flow editor (FE-01): a size set by hand. Absent means the box sizes itself. */
  w?: number;
  h?: number;
  /** Flow editor (FE-01): shown as title only. */
  compact?: boolean;
  /** Flow editor: the object in the "Objects" list this box was made from (src/data/flowObjects.ts). */
  objectId?: string;
  isStageStart?: boolean;
  live: boolean;
  /** A control point, labelled "Control" on the whole map. */
  control?: boolean;
  tourAnchorId?: string;
  // Process step fields
  performedBy?: S2PPerformedBy;
  performerName?: string;
  // Invoke digital employee fields. On a person step, the digital employee designed for it.
  digitalEmployee?: string;
  action?: string;
  onFailure?: string;
  // Decision fields
  condition?: S2PDecisionCondition;
  yesLabel?: string;
  noLabel?: string;
  // Approval fields
  approver?: string;
  approvalLimit?: string;
  triggerCondition?: string;
  escalateTo?: string;
  escalateAfterHours?: number;
  onRejectPath?: string;
  // Operational metadata preserved for view mode StepDetailPanel & run animation
  secondaryRole?: string;
  reads?: string;
  produces?: string;
  authorityLabel?: 'May do alone' | 'Decision made here';
  authorityDetail?: string;
  workings?: string;
  countBeforeRun?: string;
  countAfterRun?: string;
  doneHeadline?: string;
  postRunPhase?: 'done' | 'failed' | 'blocked';
  pendingDecisionsAfterRun?: number;
  blockedReason?: string;
}

export interface S2PStageConnector {
  id: string;
  sourceId: string;
  targetId: string;
  sourceBranch?: 'out' | 'yes' | 'no';
  label: string;
  condition?: string;
  dashed?: boolean;
  /** Flow editor (FE-03): the side of each box the connector attaches to. Absent means right to left. */
  sourceSide?: S2PBoxSide;
  targetSide?: S2PBoxSide;
  /** Flow editor (FE-03): points placed by hand that the path passes through, in canvas coordinates. */
  bends?: { x: number; y: number }[];
  /** Flow editor (FE-03): absent means the editor's default, "curved". */
  routing?: S2PConnectorRouting;
  /** Flow editor (FE-03): where the label sits along the line, 0 to 1. Absent means the middle. */
  labelAt?: number;
}

export type S2PBoxSide = 'top' | 'right' | 'bottom' | 'left';
export type S2PConnectorRouting = 'curved' | 'right-angled' | 'straight';

export interface S2PStageWorkflow {
  stageIndex: number;
  name: string;
  resultBeforeRun: string;
  resultAfterRun: string;
  incomingChip?: string;
  outgoingChip?: string;
  nodes: S2PStageNode[];
  connectors: S2PStageConnector[];
}

/** K9: a saved workflow is a proposal (a config-change case) until its approver approves it. */
export interface WorkflowProposal {
  caseId: string;
  /** The Flow page's banner: who must approve it, and that the version in use stays active. */
  banner: string;
}

export interface S2PWorkflowVersion {
  version: number;
  savedBy: string;
  savedAt: string;
  stageIndex: number;
  summary: string;
  workflows: S2PStageWorkflow[];
}

export interface StageValidationErrors {
  stageErrors: string[];
  nodeErrors: Record<string, string[]>;
}

export const STAGE_BOX_W = 236;
export const STAGE_BOX_H_COMPACT = 166;
export const STAGE_BOX_H_WORKINGS = 240;
export const STAGE_DIAMOND_W = 228;
export const STAGE_DIAMOND_H = 144;

/** Owner (a seeded person) and service level of each seeded step, for the editor. */
const STEP_DEFAULT_OWNERS: Record<string, { owner: string; sla: number }> = {
  '1.1': { owner: 'Owen Carter', sla: 4 },
  '1.2': { owner: 'Nadia Reyes', sla: 4 },
  '1.3': { owner: 'Owen Carter', sla: 24 },
  '2.1': { owner: 'Hannah Brooks', sla: 12 },
  '2.2': { owner: 'Hannah Brooks', sla: 24 },
  '2.3': { owner: 'Rafael Costa', sla: 48 },
  '2.4': { owner: 'Rafael Costa', sla: 72 },
  '2.5': { owner: 'Rafael Costa', sla: 4 },
  '2.6': { owner: 'Hannah Brooks', sla: 48 },
  '2.7': { owner: 'Rafael Costa', sla: 24 },
  '2.8': { owner: 'Rafael Costa', sla: 24 },
  '2.9': { owner: 'Rafael Costa', sla: 24 },
  '3.1': { owner: 'Owen Carter', sla: 24 },
  '3.2': { owner: 'Nadia Reyes', sla: 8 },
  '4.1': { owner: 'Tom Gallagher', sla: 8 },
  '5.1': { owner: 'David Patel', sla: 4 },
  '5.2': { owner: 'David Patel', sla: 4 },
  '5.3': { owner: 'David Patel', sla: 24 },
  '5.4': { owner: 'Priya Raman', sla: 24 },
  '6.1': { owner: 'David Patel', sla: 24 },
  '6.2': { owner: 'Claire Bennett', sla: 24 },
  '6.3': { owner: 'Claire Bennett', sla: 4 },
  '6.4': { owner: 'Claire Bennett', sla: 24 },
};

/** Approval details of the seeded decision steps where the performer also decides. */
const STEP_APPROVALS: Record<
  string,
  { approvalLimit: string; triggerCondition: string; escalateTo: string; onRejectPath: string }
> = {
  '1.3': {
    approvalLimit: 'By amount band',
    triggerCondition: 'every requisition, routed by amount band',
    escalateTo: 'Procurement operations lead',
    onRejectPath: 'Goes back to the requester',
  },
  '2.2': {
    approvalLimit: 'Category award',
    triggerCondition: 'a new supplier or a new price',
    escalateTo: 'Procurement operations lead',
    onRejectPath: 'Goes back to the sourcing analyst',
  },
  '2.7': {
    approvalLimit: 'Supplier activation',
    triggerCondition: 'checks passed and bank verified by call-back',
    escalateTo: 'Controller',
    onRejectPath: 'Ask for documents',
  },
  '5.3': {
    approvalLimit: 'Match exceptions',
    triggerCondition: `difference not ${S2P_STORY.tolerance}`,
    escalateTo: 'Controller',
    onRejectPath: 'Hold the invoice',
  },
  '6.2': {
    approvalLimit: `CFO as second approver above ${money(1_000_000)}`,
    triggerCondition: 'every payment run',
    escalateTo: 'CFO',
    onRejectPath: 'Goes back to the AP lead',
  },
};

/** Tour anchors on the seeded stage diagrams (Source to Pay tour). */
const STEP_TOUR_ANCHORS: Record<string, string> = {
  '2.7': 'tour-s2p-step-2-7',
  '5.2': 'tour-s2p-step-5-2',
};

/** Editor action shown on each seeded digital employee step. */
const STEP_ACTIONS: Record<string, string> = {
  '2.1': 'Compare quotes',
  '2.3': 'Collect supplier documents',
  '2.5': 'Run onboarding compliance checks',
  '2.8': 'Re-screen active suppliers',
  '2.9': 'Prepare bank detail change',
  '5.1': 'Capture invoice and stop duplicates',
  '5.2': 'Run three-way match',
  '5.4': 'Run landed cost check',
};

function stepToStageNode(step: S2PStep, idx: number): S2PStageNode {
  const x = 28 + idx * (STAGE_BOX_W + 132);
  const y = 44;
  const meta = STEP_DEFAULT_OWNERS[step.id] ?? { owner: 'Owen Carter', sla: 8 };
  const approval = STEP_APPROVALS[step.id];

  const performedBy: S2PPerformedBy =
    step.actorKind === 'digital'
      ? 'Digital employee'
      : step.actorKind === 'person'
        ? 'Person'
        : step.actorKind === 'external'
          ? 'External'
          : 'System job';

  const nodeKind: S2PNodeKind = approval
    ? 'approval'
    : step.actorKind === 'digital'
      ? 'invoke-digital'
      : 'process';

  const base: S2PStageNode = {
    id: step.id,
    code: step.code,
    stageIndex: step.stageIndex,
    nodeKind,
    title: step.title,
    description: step.plainSentence,
    owner: meta.owner,
    slaHours: meta.sla,
    x,
    y,
    isStageStart: idx === 0,
    live: step.live,
    control: step.control,
    tourAnchorId: STEP_TOUR_ANCHORS[step.id],
    performedBy,
    performerName: step.jobTitle,
    digitalEmployee: step.digitalEmployee,
    secondaryRole: step.secondaryRole,
    reads: step.reads,
    produces: step.produces,
    authorityLabel: step.authorityLabel,
    authorityDetail: step.authorityDetail,
    workings: step.workings,
    countBeforeRun: step.countBeforeRun,
    countAfterRun: step.countAfterRun,
    doneHeadline: step.doneHeadline,
    postRunPhase: step.postRunPhase,
    pendingDecisionsAfterRun: step.pendingDecisionsAfterRun,
    blockedReason: step.blockedReason,
  };

  if (nodeKind === 'invoke-digital') {
    base.action = STEP_ACTIONS[step.id] ?? step.title;
    base.onFailure = 'Send to the person who decides';
  }

  if (approval) {
    base.approver = step.jobTitle;
    base.approvalLimit = approval.approvalLimit;
    base.triggerCondition = approval.triggerCondition;
    base.escalateTo = approval.escalateTo;
    base.escalateAfterHours = 24;
    base.onRejectPath = approval.onRejectPath;
  }

  return base;
}

export function createDefaultS2PStageWorkflows(): S2PStageWorkflow[] {
  return S2P_STAGES.map((stage) => {
    const nodes = stage.steps.map((step, idx) => stepToStageNode(step, idx));
    const connectors: S2PStageConnector[] = [];

    // Analyst answers 13.1: the ongoing steps (2.8, 2.9) have no arrows in or out.
    const pathSteps = stage.steps.filter((step) => !isS2POngoingStep(step.id));
    pathSteps.forEach((step, idx) => {
      if (idx < pathSteps.length - 1) {
        const next = pathSteps[idx + 1];
        connectors.push({
          id: `c-${step.id}-${next.id}`,
          sourceId: step.id,
          targetId: next.id,
          sourceBranch: 'out',
          label: step.forwardHandOff ?? 'hand-off',
        });
      }
    });

    // A back arrow may end in an earlier stage (5.3 to 4.1). It is kept on the stage it
    // starts from: the stage diagram draws only arrows between its own steps, the whole map
    // draws them all.
    stage.backArrows.forEach((back) => {
      connectors.push({
        id: `c-${back.id}`,
        sourceId: back.fromStepId,
        targetId: back.toStepId,
        sourceBranch: 'out',
        label: back.label,
        dashed: true,
      });
    });

    return {
      stageIndex: stage.index,
      name: stage.name,
      resultBeforeRun: stage.resultBeforeRun,
      resultAfterRun: stage.resultAfterRun,
      incomingChip: stage.incomingChip,
      outgoingChip: stage.outgoingChip,
      nodes,
      connectors,
    };
  });
}

/**
 * True when saved workflow versions (from browser storage) fit the current process: six
 * stages named as in `S2P_STAGE_NAMES`, and every seeded node id (any id not made in the
 * editor, which starts with "node-") is a current step code. Versions saved before the
 * stages were rewritten fail this and the page falls back to the seeded version.
 */
export function savedVersionsMatchProcess(versions: unknown): versions is S2PWorkflowVersion[] {
  if (!Array.isArray(versions) || versions.length === 0) return false;
  const codes = new Set(S2P_STEP_CODES);
  return versions.every((version: unknown) => {
    if (!version || typeof version !== 'object') return false;
    const workflows = (version as { workflows?: unknown }).workflows;
    if (!Array.isArray(workflows) || workflows.length !== S2P_STAGE_NAMES.length) return false;
    return workflows.every((wf: unknown, i: number) => {
      if (!wf || typeof wf !== 'object') return false;
      const { name, nodes, connectors } = wf as { name?: unknown; nodes?: unknown; connectors?: unknown };
      if (name !== S2P_STAGE_NAMES[i] || !Array.isArray(nodes) || !Array.isArray(connectors)) return false;
      return nodes.every((node: unknown) => {
        const id = node && typeof node === 'object' ? (node as { id?: unknown }).id : undefined;
        return typeof id === 'string' && (id.startsWith('node-') || codes.has(id));
      });
    });
  });
}

export function cloneStageWorkflows(workflows: S2PStageWorkflow[]): S2PStageWorkflow[] {
  return JSON.parse(JSON.stringify(workflows)) as S2PStageWorkflow[];
}

export function getStageStartNodeId(workflow: S2PStageWorkflow): string | null {
  if (workflow.nodes.length === 0) return null;
  const explicit = workflow.nodes.find((n) => n.isStageStart);
  if (explicit) return explicit.id;

  const incomingTargets = new Set(
    workflow.connectors.filter((c) => !c.dashed).map((c) => c.targetId)
  );
  const root = workflow.nodes.find((n) => !incomingTargets.has(n.id));
  if (root) return root.id;

  const sorted = workflow.nodes.slice().sort((a, b) => a.x - b.x || a.y - b.y);
  return sorted[0]?.id ?? null;
}

export function validateStageWorkflow(workflow: S2PStageWorkflow): StageValidationErrors {
  const stageErrors: string[] = [];
  const nodeErrors: Record<string, string[]> = {};

  const pushNodeErr = (nodeId: string, msg: string) => {
    if (!nodeErrors[nodeId]) nodeErrors[nodeId] = [];
    if (!nodeErrors[nodeId].includes(msg)) {
      nodeErrors[nodeId].push(msg);
    }
  };

  if (workflow.nodes.length === 0) {
    stageErrors.push('Stage workflow must contain at least one node.');
    return { stageErrors, nodeErrors };
  }

  const nodeIds = new Set(workflow.nodes.map((n) => n.id));
  const startId = getStageStartNodeId(workflow);

  // 1. Every node reachable from stage start
  const reachable = new Set<string>();
  if (startId) {
    const queue = [startId];
    reachable.add(startId);
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const conn of workflow.connectors) {
        if (conn.sourceId === cur && nodeIds.has(conn.targetId) && !reachable.has(conn.targetId)) {
          reachable.add(conn.targetId);
          queue.push(conn.targetId);
        }
      }
    }
  }

  for (const node of workflow.nodes) {
    // Ongoing steps (analyst answers 13.1) are not on the path of a purchase: they may stand alone.
    if (!reachable.has(node.id) && !isS2POngoingStep(node.id)) {
      pushNodeErr(node.id, 'Not reachable from stage start');
    }

    // 2. Every decision has both Yes and No branches connected
    if (node.nodeKind === 'decision') {
      const outgoing = workflow.connectors.filter(
        (c) => c.sourceId === node.id && nodeIds.has(c.targetId)
      );
      const hasYes = outgoing.some((c) => c.sourceBranch === 'yes');
      const hasNo = outgoing.some((c) => c.sourceBranch === 'no');
      if (!hasYes && !hasNo) {
        pushNodeErr(node.id, 'Connect both Yes and No branches');
      } else if (!hasYes) {
        pushNodeErr(node.id, 'Connect the Yes branch');
      } else if (!hasNo) {
        pushNodeErr(node.id, 'Connect the No branch');
      }
    }

    // 3. Every approval has an approver
    if (node.nodeKind === 'approval') {
      if (!node.approver || !node.approver.trim()) {
        pushNodeErr(node.id, 'Assign an approver');
      }
    }
  }

  if (Object.keys(nodeErrors).length > 0) {
    stageErrors.push('Fix inline node validation errors before saving.');
  }

  return { stageErrors, nodeErrors };
}

function nodeToActorKind(node: S2PStageNode): S2PActorKind {
  if (node.nodeKind === 'invoke-digital') return 'digital';
  if (node.nodeKind === 'approval') return 'person';
  if (node.nodeKind === 'decision') return 'system';
  if (node.performedBy === 'Digital employee') return 'digital';
  if (node.performedBy === 'Person') return 'person';
  if (node.performedBy === 'External') return 'external';
  return 'system';
}

export function nodeToS2PStep(node: S2PStageNode, connectors: S2PStageConnector[]): S2PStep {
  const actorKind = nodeToActorKind(node);
  const fwdConn = connectors.find(
    (c) => c.sourceId === node.id && !c.dashed
  );

  let jobTitle = node.performerName || 'Process step';
  if (node.nodeKind === 'invoke-digital') {
    jobTitle = node.digitalEmployee || 'Digital employee';
  } else if (node.nodeKind === 'approval') {
    jobTitle = node.approver || 'Approver';
  } else if (node.nodeKind === 'decision') {
    const cond = node.condition
      ? `${node.condition.field} ${node.condition.operator} ${node.condition.value}${node.condition.secondaryClause ? ` ${node.condition.secondaryClause}` : ''}`
      : 'Decision branch';
    jobTitle = cond;
  }

  const authorityDetail =
    node.authorityDetail ??
    (node.nodeKind === 'approval'
      ? `${node.approver || 'Approver'} decides (${node.triggerCondition || 'policy rule'}); escalates to ${node.escalateTo || 'Controller'} after ${node.escalateAfterHours ?? 24}h.`
      : node.nodeKind === 'invoke-digital'
        ? `Action: ${node.action || 'Execute step'}. On failure: ${node.onFailure || 'Escalate to owner'}.`
        : node.nodeKind === 'decision'
          ? `Branches: ${node.yesLabel || 'Yes'} / ${node.noLabel || 'No'}.`
          : `Owned by ${node.owner} · SLA ${node.slaHours}h.`);

  return {
    id: node.id,
    code: node.code,
    stageIndex: node.stageIndex,
    title: node.title,
    actorKind,
    jobTitle,
    digitalEmployee: node.nodeKind === 'invoke-digital' ? jobTitle : node.digitalEmployee,
    secondaryRole:
      node.secondaryRole ??
      (node.nodeKind === 'approval'
        ? `Limit: ${node.approvalLimit || 'Policy limit'} · On reject: ${node.onRejectPath || 'Return'}`
        : `Owner: ${node.owner} · SLA ${node.slaHours}h`),
    live: node.live,
    control: node.control,
    forwardHandOff: fwdConn?.label,
    plainSentence: node.description,
    reads: node.reads || 'Upstream stage context',
    produces: node.produces || 'Completed workflow output',
    authorityLabel:
      node.authorityLabel ?? (node.nodeKind === 'approval' ? 'Decision made here' : 'May do alone'),
    authorityDetail,
    workings:
      node.workings ??
      (node.nodeKind === 'decision' && node.condition
        ? `Condition: ${node.condition.field} ${node.condition.operator} ${node.condition.value}`
        : node.nodeKind === 'approval'
          ? `Trigger: ${node.triggerCondition || 'Always'} · Escalate to ${node.escalateTo || 'Manager'} after ${node.escalateAfterHours ?? 24}h`
          : node.nodeKind === 'invoke-digital'
            ? `Action: ${node.action || 'Run'} · On failure: ${node.onFailure || 'Escalate'}`
            : `SLA ${node.slaHours}h · Owner ${node.owner}`),
    countBeforeRun: node.countBeforeRun ?? 'Ready',
    countAfterRun: node.countAfterRun ?? 'Completed',
    doneHeadline: node.doneHeadline ?? 'Completed',
    postRunPhase: node.postRunPhase,
    pendingDecisionsAfterRun: node.pendingDecisionsAfterRun,
    blockedReason: node.blockedReason,
  };
}

export function workflowsToS2PStages(workflows: S2PStageWorkflow[]): {
  stages: S2PStage[];
  allSteps: S2PStep[];
} {
  const stages: S2PStage[] = workflows.map((wf) => {
    const orderedNodes = wf.nodes
      .slice()
      .sort((a, b) => a.x - b.x || a.y - b.y);
    const steps = orderedNodes.map((n) => nodeToS2PStep(n, wf.connectors));
    const backArrows: S2PBackArrow[] = wf.connectors
      .filter((c) => c.dashed)
      .map((c) => ({
        id: c.id,
        fromStepId: c.sourceId,
        toStepId: c.targetId,
        label: c.label || 'return',
      }));

    return {
      index: wf.stageIndex,
      name: wf.name,
      resultBeforeRun: wf.resultBeforeRun,
      resultAfterRun: wf.resultAfterRun,
      incomingChip: wf.incomingChip,
      outgoingChip: wf.outgoingChip,
      steps,
      backArrows,
    };
  });

  return {
    stages,
    allSteps: stages.flatMap((s) => s.steps),
  };
}
