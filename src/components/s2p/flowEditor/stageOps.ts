import type {
  S2PBoxSide,
  S2PConnectorRouting,
  S2PNodeKind,
  S2PStageConnector,
  S2PStageNode,
  S2PStageWorkflow,
} from '../../../data/s2pStageWorkflows';

/**
 * Pure edits of a draft stage. Every function takes a stage and returns a new one (never mutates),
 * so the editor store can keep snapshots for undo. Call them inside `editor.apply(label, fn)`.
 */

let idCounter = 0;
function uid(): string {
  idCounter += 1;
  return `${Date.now().toString(36)}${idCounter.toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}

/** Ids made in the editor start with "node-" (savedVersionsMatchProcess relies on it). */
export function newNodeId(stageIndex: number): string {
  return `node-${stageIndex}-${uid()}`;
}

export function newConnectorId(): string {
  return `conn-${uid()}`;
}

/** The next free step code in the stage: "5.7" after 5.1 to 5.6, never a duplicate. */
export function nextStepCode(stage: S2PStageWorkflow): string {
  let max = 0;
  for (const n of stage.nodes) {
    const [, minor] = n.code.split('.');
    const num = Number(minor);
    if (Number.isFinite(num)) max = Math.max(max, num);
  }
  return `${stage.stageIndex}.${max + 1}`;
}

/** A new box of a kind, with the defaults the old editor used. `preset` comes from the object list. */
export function createBlankNode(
  kind: S2PNodeKind,
  stage: S2PStageWorkflow,
  x: number,
  y: number,
  preset?: Partial<S2PStageNode>
): S2PStageNode {
  const id = newNodeId(stage.stageIndex);
  const code = nextStepCode(stage);
  const common = { id, code, stageIndex: stage.stageIndex, x, y };
  let node: S2PStageNode;
  if (kind === 'decision') {
    node = {
      ...common,
      nodeKind: 'decision',
      title: 'Check policy threshold?',
      description: 'Route work based on invoice, variance, or supplier risk rule.',
      owner: 'Owen Carter',
      slaHours: 1,
      live: true,
      condition: { field: 'Duty variance $', operator: '>', value: '$25' },
      yesLabel: 'Yes',
      noLabel: 'No',
    };
  } else if (kind === 'approval') {
    node = {
      ...common,
      nodeKind: 'approval',
      title: 'Approve exception step',
      description: 'Human approver reviews evidence and decides whether to proceed.',
      owner: 'David Patel',
      slaHours: 24,
      live: false,
      approver: '',
      approvalLimit: '$25,000',
      triggerCondition: 'Above automated threshold',
      escalateTo: 'Claire Bennett',
      escalateAfterHours: 24,
      onRejectPath: 'Goes back to whoever raised it',
      authorityLabel: 'Decision made here',
    };
  } else if (kind === 'invoke-digital') {
    node = {
      ...common,
      nodeKind: 'invoke-digital',
      title: 'Run digital employee check',
      description: 'Digital employee executes automated validation and prepares a packet.',
      owner: 'Priya Raman',
      slaHours: 1,
      live: true,
      digitalEmployee: 'Trade compliance analyst',
      action: 'Screen supplier',
      onFailure: 'Escalate to Priya Raman (Trade compliance lead)',
      authorityLabel: 'May do alone',
    };
  } else {
    node = {
      ...common,
      nodeKind: 'process',
      title: 'New process step',
      description: 'Operational step in the Source to Pay stage.',
      owner: 'Owen Carter',
      slaHours: 4,
      live: false,
      performedBy: 'Person',
      performerName: 'Owen Carter',
      authorityLabel: 'May do alone',
    };
  }
  return preset ? { ...node, ...preset, ...common } : node;
}

export function addNodes(stage: S2PStageWorkflow, nodes: S2PStageNode[], connectors: S2PStageConnector[] = []): S2PStageWorkflow {
  return { ...stage, nodes: [...stage.nodes, ...nodes], connectors: [...stage.connectors, ...connectors] };
}

export function moveNodes(stage: S2PStageWorkflow, positions: Record<string, { x: number; y: number }>): S2PStageWorkflow {
  return {
    ...stage,
    nodes: stage.nodes.map((n) => {
      const p = positions[n.id];
      return p && (p.x !== n.x || p.y !== n.y) ? { ...n, x: p.x, y: p.y } : n;
    }),
  };
}

export function patchNode(stage: S2PStageWorkflow, nodeId: string, patch: Partial<S2PStageNode>): S2PStageWorkflow {
  return { ...stage, nodes: stage.nodes.map((n) => (n.id === nodeId ? { ...n, ...patch } : n)) };
}

export function patchConnector(
  stage: S2PStageWorkflow,
  connectorId: string,
  patch: Partial<S2PStageConnector>
): S2PStageWorkflow {
  return { ...stage, connectors: stage.connectors.map((c) => (c.id === connectorId ? { ...c, ...patch } : c)) };
}

/** Deletes boxes with every connector touching them, and the named connectors, in one edit. */
export function deleteObjects(stage: S2PStageWorkflow, nodeIds: string[], connectorIds: string[] = []): S2PStageWorkflow {
  const gone = new Set(nodeIds);
  const goneConn = new Set(connectorIds);
  return {
    ...stage,
    nodes: stage.nodes.filter((n) => !gone.has(n.id)),
    connectors: stage.connectors.filter((c) => !goneConn.has(c.id) && !gone.has(c.sourceId) && !gone.has(c.targetId)),
  };
}

export interface ConnectRequest {
  sourceId: string;
  targetId: string;
  sourceSide?: S2PBoxSide;
  targetSide?: S2PBoxSide;
  routing?: S2PConnectorRouting;
  /** Forced branch; absent means: a decision's first free of Yes, No, else "out". */
  branch?: 'out' | 'yes' | 'no';
  label?: string;
}

/**
 * Adds a connector. Returns the stage unchanged and the existing id when the same connector
 * exists; null id when it is refused (a box onto itself).
 */
export function connect(stage: S2PStageWorkflow, req: ConnectRequest): { stage: S2PStageWorkflow; connectorId: string | null } {
  if (req.sourceId === req.targetId) return { stage, connectorId: null };
  const source = stage.nodes.find((n) => n.id === req.sourceId);
  if (!source || !stage.nodes.some((n) => n.id === req.targetId)) return { stage, connectorId: null };
  const outgoing = stage.connectors.filter((c) => c.sourceId === req.sourceId);
  let branch = req.branch;
  if (!branch) {
    if (source.nodeKind === 'decision') {
      branch = !outgoing.some((c) => c.sourceBranch === 'yes') ? 'yes' : !outgoing.some((c) => c.sourceBranch === 'no') ? 'no' : 'out';
    } else {
      branch = 'out';
    }
  }
  const same = outgoing.find((c) => c.targetId === req.targetId && (c.sourceBranch ?? 'out') === branch);
  if (same) return { stage, connectorId: same.id };
  const label =
    req.label ?? (branch === 'yes' ? source.yesLabel || 'Yes' : branch === 'no' ? source.noLabel || 'No' : '');
  const connector: S2PStageConnector = {
    id: newConnectorId(),
    sourceId: req.sourceId,
    targetId: req.targetId,
    sourceBranch: branch,
    label,
    dashed: false,
    ...(req.sourceSide ? { sourceSide: req.sourceSide } : {}),
    ...(req.targetSide ? { targetSide: req.targetSide } : {}),
    ...(req.routing && req.routing !== 'curved' ? { routing: req.routing } : {}),
  };
  return { stage: { ...stage, connectors: [...stage.connectors, connector] }, connectorId: connector.id };
}

/** What Ctrl+C holds: the boxes and the connectors between them. */
export interface StageFragment {
  nodes: S2PStageNode[];
  connectors: S2PStageConnector[];
}

export function copyFragment(stage: S2PStageWorkflow, nodeIds: string[]): StageFragment | null {
  const ids = new Set(nodeIds);
  const nodes = stage.nodes.filter((n) => ids.has(n.id));
  if (nodes.length === 0) return null;
  const connectors = stage.connectors.filter((c) => ids.has(c.sourceId) && ids.has(c.targetId));
  return JSON.parse(JSON.stringify({ nodes, connectors })) as StageFragment;
}

export function fragmentBounds(fragment: StageFragment): { x: number; y: number } {
  return {
    x: Math.min(...fragment.nodes.map((n) => n.x)),
    y: Math.min(...fragment.nodes.map((n) => n.y)),
  };
}

/**
 * Pastes a fragment with new ids and codes, its top-left box corner at `at`. Copies lose tour
 * anchors and the stage-start mark (there is one start).
 */
export function pasteFragment(
  stage: S2PStageWorkflow,
  fragment: StageFragment,
  at: { x: number; y: number }
): { stage: S2PStageWorkflow; nodeIds: string[]; connectorIds: string[] } {
  const origin = fragmentBounds(fragment);
  const idMap = new Map<string, string>();
  let working = stage;
  const nodes: S2PStageNode[] = [];
  for (const n of fragment.nodes) {
    const id = newNodeId(stage.stageIndex);
    idMap.set(n.id, id);
    const code = nextStepCode(working);
    const copy: S2PStageNode = {
      ...n,
      id,
      code,
      stageIndex: stage.stageIndex,
      x: Math.round(at.x + (n.x - origin.x)),
      y: Math.round(at.y + (n.y - origin.y)),
      isStageStart: false,
    };
    delete copy.tourAnchorId;
    nodes.push(copy);
    working = { ...working, nodes: [...working.nodes, copy] };
  }
  const connectors = fragment.connectors.map((c) => ({
    ...c,
    id: newConnectorId(),
    sourceId: idMap.get(c.sourceId) ?? c.sourceId,
    targetId: idMap.get(c.targetId) ?? c.targetId,
    bends: c.bends?.map((b) => ({ x: b.x + (at.x - origin.x), y: b.y + (at.y - origin.y) })),
  }));
  return {
    stage: { ...working, connectors: [...working.connectors, ...connectors] },
    nodeIds: nodes.map((n) => n.id),
    connectorIds: connectors.map((c) => c.id),
  };
}

/**
 * FE-02 "Insert here": splits connector A to B into A to the new box and the new box to B. The
 * first half keeps the connector's id, label, branch and source side; the second is a plain hand-off.
 */
export function insertOnConnector(
  stage: S2PStageWorkflow,
  connectorId: string,
  node: S2PStageNode
): { stage: S2PStageWorkflow; connectorIds: string[] } {
  const conn = stage.connectors.find((c) => c.id === connectorId);
  if (!conn) return { stage: addNodes(stage, [node]), connectorIds: [] };
  const first: S2PStageConnector = { ...conn, targetId: node.id, targetSide: undefined, bends: undefined, labelAt: undefined };
  delete first.targetSide;
  delete first.bends;
  delete first.labelAt;
  const second: S2PStageConnector = {
    id: newConnectorId(),
    sourceId: node.id,
    targetId: conn.targetId,
    sourceBranch: 'out',
    label: '',
    dashed: conn.dashed,
    ...(conn.targetSide ? { targetSide: conn.targetSide } : {}),
    ...(conn.routing ? { routing: conn.routing } : {}),
  };
  return {
    stage: {
      ...stage,
      nodes: [...stage.nodes, node],
      connectors: [...stage.connectors.map((c) => (c.id === connectorId ? first : c)), second],
    },
    connectorIds: [first.id, second.id],
  };
}
