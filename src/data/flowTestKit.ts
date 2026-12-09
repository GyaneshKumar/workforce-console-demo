/**
 * Builders for the flow editor's data tests (flowObjects, flowConnectionRules, flowRules). Not
 * imported by the app.
 */
import { DIGITAL_EMPLOYEES_ROSTER } from './employeeRoster';
import { createFromObject, type FlowObjectContext } from './flowObjects';
import type { S2PStageConnector, S2PStageNode, S2PStageWorkflow } from './s2pStageWorkflows';
import { S2P_STAGE_NAMES } from './s2pFlowData';
import { sampleConnectors } from '../workspace/connectors';

/** The sample organisation: the live digital employees are the assigned ones, so they are enabled (Kiran 14.1). */
export const SAMPLE_ENABLED = new Set(DIGITAL_EMPLOYEES_ROSTER.filter((p) => p.state === 'Live').map((p) => p.id));

export function testContext(over: Partial<FlowObjectContext> = {}): FlowObjectContext {
  let n = 0;
  return {
    isEnabled: (id) => SAMPLE_ENABLED.has(id),
    connectedSystems: sampleConnectors().systems,
    newId: (prefix) => `${prefix}-t${++n}`,
    ...over,
  };
}

export function emptyStage(stageIndex: number): S2PStageWorkflow {
  return {
    stageIndex,
    name: S2P_STAGE_NAMES[stageIndex - 1],
    resultBeforeRun: '',
    resultAfterRun: '',
    nodes: [],
    connectors: [],
  };
}

/** A stage being drawn: drop objects, then wire them. */
export class FlowBuilder {
  readonly wf: S2PStageWorkflow;
  readonly ctx: FlowObjectContext;
  private arrows = 0;

  constructor(stageIndex: number, ctx: FlowObjectContext = testContext()) {
    this.wf = emptyStage(stageIndex);
    this.ctx = { ...ctx, workflow: this.wf };
  }

  /** Drop one object; returns its node. Throws when the drop is refused. */
  drop(objectId: string, over: Partial<S2PStageNode> = {}, x = this.wf.nodes.length * 300): S2PStageNode {
    const made = createFromObject(objectId, { x, y: 0, stageIndex: this.wf.stageIndex }, this.ctx);
    if (made.refused || made.nodes.length !== 1) throw new Error(made.refused ?? `expected one node from ${objectId}`);
    const node = { ...made.nodes[0], ...over };
    this.wf.nodes.push(node);
    return node;
  }

  /** Add an arrow without checking it (the rules decide). */
  link(from: S2PStageNode, to: S2PStageNode, over: Partial<S2PStageConnector> = {}): S2PStageConnector {
    const c: S2PStageConnector = {
      id: `a${++this.arrows}`,
      sourceId: from.id,
      targetId: to.id,
      sourceBranch: 'out',
      label: over.outcome ?? '',
      ...over,
    };
    this.wf.connectors.push(c);
    return c;
  }

  node(id: string): S2PStageNode {
    const n = this.wf.nodes.find((x) => x.id === id);
    if (!n) throw new Error(`no node ${id}`);
    return n;
  }
}

/**
 * A small Order stage that passes every rule: Start, a person step, an amount limit, a decision by
 * a person above it with a control marker, the issue step and an End.
 */
export function goodOrderFlow(ctx?: FlowObjectContext) {
  const b = new FlowBuilder(3, ctx);
  const start = b.drop('start');
  const create = b.drop('person', { title: 'Create the purchase order', performerName: 'Buyer' });
  const limit = b.drop('amount-limit');
  const decision = b.drop('approval-gate', { approver: 'Procurement operations lead', caseType: 'po-above-buyer-cap' });
  const issue = b.drop('person', { title: 'Issue the purchase order', performerName: 'Buyer' });
  const end = b.drop('end', { title: 'Issued' });
  b.drop('control', { attachedTo: decision.id });
  b.link(start, create);
  b.link(create, limit);
  b.link(limit, issue, { outcome: 'within limit' });
  b.link(limit, decision, { outcome: 'above limit' });
  b.link(decision, issue, { outcome: 'approved' });
  const back = b.link(decision, create, { outcome: 'returned', dashed: true });
  b.link(issue, end);
  return { b, start, create, limit, decision, issue, end, back };
}
