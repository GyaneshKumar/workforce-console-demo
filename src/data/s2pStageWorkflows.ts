import {
  S2P_STAGES,
  S2PActorKind,
  S2PBackArrow,
  S2PStage,
  S2PStep,
} from './s2pFlowData';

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
  isStageStart?: boolean;
  live: boolean;
  tourAnchorId?: string;
  // Process step fields
  performedBy?: S2PPerformedBy;
  performerName?: string;
  // Invoke digital employee fields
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
}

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

const STEP_DEFAULT_OWNERS: Record<string, { owner: string; sla: number }> = {
  '1.1': { owner: 'Owen Carter', sla: 4 },
  '1.2': { owner: 'Owen Carter', sla: 2 },
  '1.3': { owner: 'Owen Carter', sla: 24 },
  '2.1': { owner: 'Hannah Brooks', sla: 12 },
  '2.2': { owner: 'Rafael Costa', sla: 2 },
  '2.3': { owner: 'Rafael Costa', sla: 48 },
  '2.4': { owner: 'Rafael Costa', sla: 4 },
  '2.4-tc': { owner: 'Priya Raman', sla: 4 },
  '2.5': { owner: 'Owen Carter', sla: 12 },
  '2.6': { owner: 'Hannah Brooks', sla: 48 },
  '2.7': { owner: 'Rafael Costa', sla: 8 },
  '3.1': { owner: 'Owen Carter', sla: 4 },
  '4.1': { owner: 'Tom Gallagher', sla: 8 },
  '5.1': { owner: 'David Patel', sla: 24 },
  '5.2': { owner: 'David Patel', sla: 4 },
};

function stepToStageNode(step: S2PStep, idx: number): S2PStageNode {
  const x = 28 + idx * (STAGE_BOX_W + 132);
  const y = 44;
  const meta = STEP_DEFAULT_OWNERS[step.id] ?? { owner: 'Owen Carter', sla: 8 };

  let nodeKind: S2PNodeKind = 'process';
  let performedBy: S2PPerformedBy =
    step.actorKind === 'digital'
      ? 'Digital employee'
      : step.actorKind === 'person'
        ? 'Person'
        : step.actorKind === 'external'
          ? 'External'
          : 'System job';

  if (step.id === '1.3') {
    nodeKind = 'approval';
  } else if (
    step.actorKind === 'digital' &&
    (step.id === '2.4' || step.id === '2.4-tc' || step.id === '2.7')
  ) {
    nodeKind = 'invoke-digital';
  }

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
    tourAnchorId: step.id === '2.7' ? 'tour-s2p-step-2-7' : undefined,
    performedBy,
    performerName: step.jobTitle,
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
    base.digitalEmployee = step.jobTitle;
    base.action =
      step.id === '2.4'
        ? 'Run onboarding compliance checks'
        : step.id === '2.4-tc'
          ? 'Screen supplier ownership & origin'
          : 'Onboard supplier with payment block';
    base.onFailure = 'Escalate hold to Supplier master lead & Trade compliance lead';
  }

  if (nodeKind === 'approval') {
    base.approver = 'Owen Carter';
    base.approvalLimit = '$50,000';
    base.triggerCondition = 'only if amount > $500';
    base.escalateTo = 'Claire Bennett';
    base.escalateAfterHours = 24;
    base.onRejectPath = 'Return to Requester';
  }

  return base;
}

function buildDefaultStage6(): S2PStageWorkflow {
  return {
    stageIndex: 6,
    name: 'Pay',
    resultBeforeRun: 'Ran today 08:20 · 1 duty hold',
    resultAfterRun: 'Invoice released · $10,500 illustrative duty routed · Release path ready',
    incomingChip: 'From stage 5: validated invoice & customs entry',
    nodes: [
      {
        id: '6.1',
        code: '6.1',
        stageIndex: 6,
        nodeKind: 'invoke-digital',
        title: 'Four-way match',
        description:
          'Matches PO-4471 ($42,000 illustrative), receipt L-2211 (10,000 units), invoice ($42,000 illustrative), and customs entry against landed cost model.',
        owner: 'David Patel',
        slaHours: 4,
        x: 32,
        y: 120,
        isStageStart: true,
        live: true,
        tourAnchorId: 'tour-s2p-step-6-1',
        digitalEmployee: 'Exceptions analyst',
        action: 'Run four-way match',
        onFailure: 'Route variance packet to Trade compliance analyst & AP lead',
        performedBy: 'Digital employee',
        performerName: 'Exceptions analyst',
        secondaryRole: 'Exceptions analyst · AP lead David Patel approves',
        reads: 'PO-4471 ($42,000 illustrative), receipt L-2211 (10,000 units), invoice ($42,000 illustrative), customs entry',
        produces: 'Released supplier invoice + duty variance packet',
        authorityLabel: 'May do alone',
        authorityDetail:
          'Exceptions analyst releases matching 3 lines ($42,000 illustrative); routes customs duty variance above $25 or 1% to Decision gate.',
        workings:
          'Live rule: PO, receipt, and invoice match ($42k illustrative); $10,500 illustrative customs duty difference triggers Yes branch.',
        countBeforeRun: '0 invoices matched',
        countAfterRun: '7 matched · $10,500 duty flagged',
        doneHeadline: '4-way match · duty exception',
        postRunPhase: 'failed',
      },
      {
        id: '6.2',
        code: '6.2',
        stageIndex: 6,
        nodeKind: 'decision',
        title: 'Duty variance > $25 or 1%?',
        description:
          'Evaluates customs entry duty difference against the $25 or 1% PO landed cost tolerance.',
        owner: 'Priya Raman',
        slaHours: 2,
        x: 356,
        y: 120,
        live: true,
        condition: {
          field: 'Duty variance $',
          operator: '>',
          value: '25',
          secondaryClause: 'or Variance % > 1%',
        },
        yesLabel: 'Yes',
        noLabel: 'No',
        reads: 'Duty variance packet from four-way match',
        produces: 'Routed Yes (broker correction) or No (payment release) path',
        authorityLabel: 'May do alone',
        authorityDetail: 'Deterministic threshold check: > $25 or 1% routes to AP lead approval.',
        workings: '$10,500 illustrative variance > $25 threshold -> takes Yes branch.',
        countBeforeRun: 'Ready',
        countAfterRun: '1 routed to Yes · 7 to No',
        doneHeadline: 'Yes: $10,500 > $25',
        postRunPhase: 'done',
      },
      {
        id: '6.3',
        code: '6.3',
        stageIndex: 6,
        nodeKind: 'approval',
        title: 'AP lead approves broker correction',
        description:
          'AP lead reviews wafer-origin evidence drafted by Trade compliance analyst and approves or rejects the customs broker correction.',
        owner: 'David Patel',
        slaHours: 24,
        x: 688,
        y: 28,
        live: true,
        approver: 'David Patel',
        approvalLimit: '$25,000',
        triggerCondition: 'duty variance > $25 or 1%',
        escalateTo: 'Claire Bennett',
        escalateAfterHours: 24,
        onRejectPath: 'Return to Trade compliance analyst',
        performedBy: 'Person',
        performerName: 'David Patel',
        secondaryRole: 'David Patel (AP lead) · Escalates to Claire Bennett after 24h',
        reads: 'Wafer-origin evidence request, proposed broker correction, customs entry',
        produces: 'Approved broker correction or rejection back to Trade compliance',
        authorityLabel: 'Decision made here',
        authorityDetail: 'David Patel (AP lead) decides broker corrections; escalates to Claire Bennett after 24 hours.',
        workings: 'Trigger: duty variance > $25 or 1%. Escalates to Claire Bennett (Controller) if undecided after 24h.',
        countBeforeRun: '0 pending decisions',
        countAfterRun: '1 pending decision ($10,500)',
        doneHeadline: '1 pending decision',
        postRunPhase: 'done',
        pendingDecisionsAfterRun: 1,
      },
      {
        id: '6.4',
        code: '6.4',
        stageIndex: 6,
        nodeKind: 'process',
        title: 'Release payment',
        description:
          'Dispatches clean matched invoices within tolerance for scheduled bank clearing and ledger sync.',
        owner: 'Claire Bennett',
        slaHours: 4,
        x: 688,
        y: 230,
        live: true,
        performedBy: 'System job',
        performerName: 'System job',
        secondaryRole: 'System job · Bank Sync',
        reads: 'Cleared four-way match batch within tolerance',
        produces: 'Released bank settlement instruction',
        authorityLabel: 'May do alone',
        authorityDetail: 'Automated release only for invoices passing four-way match within $25 / 1% tolerance.',
        workings: 'Executes automatically when Decision routes to No (within tolerance).',
        countBeforeRun: '0 released today',
        countAfterRun: '7 within-tolerance released',
        doneHeadline: '7 released',
        postRunPhase: 'done',
      },
    ],
    connectors: [
      {
        id: 'c-6.1-6.2',
        sourceId: '6.1',
        targetId: '6.2',
        sourceBranch: 'out',
        label: 'duty check',
        condition: 'four-way match complete',
      },
      {
        id: 'c-6.2-6.3',
        sourceId: '6.2',
        targetId: '6.3',
        sourceBranch: 'yes',
        label: 'Yes',
        condition: 'duty variance > $25 or 1%',
      },
      {
        id: 'c-6.2-6.4',
        sourceId: '6.2',
        targetId: '6.4',
        sourceBranch: 'no',
        label: 'No',
        condition: 'within $25 / 1% tolerance',
      },
    ],
  };
}

export function createDefaultS2PStageWorkflows(): S2PStageWorkflow[] {
  return S2P_STAGES.map((stage) => {
    if (stage.index === 6) {
      return buildDefaultStage6();
    }

    const nodes = stage.steps.map((step, idx) => stepToStageNode(step, idx));
    const connectors: S2PStageConnector[] = [];

    stage.steps.forEach((step, idx) => {
      if (idx < stage.steps.length - 1) {
        const next = stage.steps[idx + 1];
        connectors.push({
          id: `c-${step.id}-${next.id}`,
          sourceId: step.id,
          targetId: next.id,
          sourceBranch: 'out',
          label: step.forwardHandOff ?? 'hand-off',
        });
      }
    });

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
    if (!reachable.has(node.id)) {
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
    secondaryRole:
      node.secondaryRole ??
      (node.nodeKind === 'approval'
        ? `Limit: ${node.approvalLimit || 'Policy limit'} · On reject: ${node.onRejectPath || 'Return'}`
        : `Owner: ${node.owner} · SLA ${node.slaHours}h`),
    live: node.live,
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
