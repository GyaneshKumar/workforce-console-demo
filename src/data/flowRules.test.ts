import { describe, expect, it } from 'vitest';
import { checkFlow, flowErrors, FLOW_RULES, RULE_MESSAGES, type FlowCheckContext } from './flowRules';
import { createFromObject } from './flowObjects';
import { FlowBuilder, goodOrderFlow, SAMPLE_ENABLED, testContext } from './flowTestKit';
import { createDefaultS2PStageWorkflows, validateStageWorkflow } from './s2pStageWorkflows';
import { createSeededV0Graph, validateWorkflowGraph } from './s2pWorkflowGraph';
import { sampleConnectors } from '../workspace/connectors';

const ctx: FlowCheckContext = {
  isEnabled: (id) => SAMPLE_ENABLED.has(id),
  connectedSystems: sampleConnectors().systems,
};

const rule = (wf: Parameters<typeof checkFlow>[0], id: string, c: FlowCheckContext = ctx) => checkFlow(wf, c).filter((i) => i.ruleId === id);

describe('flow rules (Rohan 15.3)', () => {
  it('a well-formed stage passes every rule', () => {
    const { b } = goodOrderFlow();
    expect(checkFlow(b.wf, ctx)).toEqual([]);
  });

  it('lists every rule with its level, V1 to V13 and V16 to V19', () => {
    expect(FLOW_RULES.map((r) => r.id)).toEqual(['V1', 'V2', 'V3', 'V4', 'V5', 'V6', 'V7', 'V8', 'V9', 'V10', 'V11', 'V12', 'V13', 'V16', 'V17', 'V18', 'V19']);
    expect(FLOW_RULES.filter((r) => r.level === 'warning').map((r) => r.id)).toEqual(['V16', 'V18', 'V19']);
  });

  it('V1: exactly one Start', () => {
    const { b } = goodOrderFlow();
    const second = b.drop('start');
    expect(rule(b.wf, 'V1')).toEqual([{ ruleId: 'V1', level: 'error', message: 'Keep exactly one Start. This flow has 2.', nodeId: second.id }]);
    expect(rule(new FlowBuilder(3).wf, 'V1')[0].message).toBe('Keep exactly one Start. This flow has 0.');
    expect(rule(goodOrderFlow().b.wf, 'V1')).toEqual([]);
  });

  it('V2: every path reaches an End; a stage without one hands over from one last step', () => {
    const { b, issue } = goodOrderFlow();
    b.wf.connectors = b.wf.connectors.filter((c) => c.sourceId !== issue.id);
    expect(rule(b.wf, 'V2')).toEqual([
      { ruleId: 'V2', level: 'error', message: '3.4 Issue the purchase order leads nowhere. Connect it to a next step or to an End.', nodeId: issue.id },
    ]);
    // Seeded stages have no End: the last step hands over to the next stage, any other dead end is flagged.
    const stage3 = createDefaultS2PStageWorkflows()[2];
    expect(rule(stage3, 'V2')).toEqual([]);
    stage3.connectors = [];
    expect(rule(stage3, 'V2').map((i) => i.nodeId)).toEqual(['3.1']);
  });

  it('V3: every object is connected, notes excepted', () => {
    const { b } = goodOrderFlow();
    b.drop('note');
    expect(rule(b.wf, 'V3')).toEqual([]);
    const lone = b.drop('person', { title: 'Check the supplier' });
    expect(rule(b.wf, 'V3')).toEqual([{ ruleId: 'V3', level: 'error', message: '3.5 Check the supplier is not connected.', nodeId: lone.id }]);
  });

  it('V4: no loop of forward arrows', () => {
    const { b, back } = goodOrderFlow();
    expect(rule(b.wf, 'V4')).toEqual([]);
    back.dashed = false;
    expect(rule(b.wf, 'V4')).toEqual([
      {
        ruleId: 'V4',
        level: 'error',
        message: 'These steps form a loop: 3.1 Create the purchase order, 3.2 Above the buyer limit?, 3.3 Approve this?. Make the return arrow a back arrow.',
        connectorId: back.id,
      },
    ]);
  });

  it('V5: a digital employee step has a limit or proposes only', () => {
    const b = new FlowBuilder(5);
    const step = b.drop('digital:emp-match-assistant', { title: 'Match invoices' });
    expect(rule(b.wf, 'V5')).toEqual([]);
    step.mode = 'acts-within-limits';
    expect(rule(b.wf, 'V5')).toEqual([
      { ruleId: 'V5', level: 'error', message: '5.1 Match invoices has no limit. Set what it may do alone, or set it to proposes only.', nodeId: step.id },
    ]);
    step.mayDoAlone = 'Schedules a matched invoice at any amount';
    expect(rule(b.wf, 'V5')).toEqual([]);
  });

  it('V6: the same role does not prepare and release a payment', () => {
    const b = new FlowBuilder(6);
    const prep = b.drop('person', { title: 'Prepare the payment proposal', performerName: 'Controller' });
    const release = b.drop('approval-gate', { title: 'Release the payment run?', approver: 'Controller', caseType: 'payment-run-release' });
    b.link(prep, release);
    expect(rule(b.wf, 'V6')).toEqual([
      { ruleId: 'V6', level: 'error', message: RULE_MESSAGES.V6('Controller'), nodeId: release.id },
    ]);
    expect(RULE_MESSAGES.V6('Controller')).toBe('Controller prepares and releases the payment. Give one of the two steps to another role.');
    prep.performerName = 'AP lead';
    expect(rule(b.wf, 'V6')).toEqual([]);
  });

  it('V6: a digital employee preparing the run counts under the role it runs under', () => {
    const b = new FlowBuilder(6);
    // The Payments & close analyst runs under the Controller.
    const prep = b.drop('person', { title: 'Prepare the payment proposal', objectKind: 'digital', nodeKind: 'invoke-digital', digitalEmployeeId: 'emp-payment-assistant' });
    const release = b.drop('approval-gate', { approver: 'Controller', caseType: 'payment-run-release' });
    b.link(prep, release);
    expect(rule(b.wf, 'V6').map((i) => i.message)).toEqual([RULE_MESSAGES.V6('Controller')]);
  });

  it('V7: every outcome has exactly one arrow', () => {
    const { b, decision, back } = goodOrderFlow();
    b.wf.connectors = b.wf.connectors.filter((c) => c.id !== back.id);
    expect(rule(b.wf, 'V7')).toEqual([{ ruleId: 'V7', level: 'error', message: "3.3 Approve this? has no arrow for 'returned'.", nodeId: decision.id }]);
    b.wf.connectors.push(back, { ...back, id: 'twice' });
    expect(rule(b.wf, 'V7').map((i) => i.message)).toEqual(["3.3 Approve this? has more than one arrow for 'returned'."]);
  });

  it('V7: a seeded Yes/No decision needs both branches', () => {
    const b = new FlowBuilder(5);
    const cond = b.drop('condition');
    const next = b.drop('person');
    b.link(cond, next, { sourceBranch: 'yes', label: 'Yes' });
    expect(rule(b.wf, 'V7').map((i) => i.message)).toEqual(["5.1 Is this true? has no arrow for 'No'."]);
    b.link(cond, next, { sourceBranch: 'no', label: 'No' });
    expect(rule(b.wf, 'V7')).toEqual([]);
  });

  it('V8: above an amount limit a person decides before an ERP write', () => {
    const b = new FlowBuilder(3);
    const limit = b.drop('amount-limit');
    const write = b.drop('system-erp-write', { title: 'Create the purchase order in the ERP' });
    const link = b.link(limit, write, { outcome: 'above limit' });
    expect(rule(b.wf, 'V8')).toEqual([
      { ruleId: 'V8', level: 'error', message: 'Above $25,000, nothing on this path asks a person before 3.2 Create the purchase order in the ERP.', nodeId: limit.id },
    ]);
    const decision = b.drop('approval-gate', { approver: 'Procurement operations lead', caseType: 'po-above-buyer-cap' });
    link.targetId = decision.id;
    b.link(decision, write, { outcome: 'approved' });
    expect(rule(b.wf, 'V8')).toEqual([]);
  });

  it('V9: people-only actions are decided by a person, never by a digital employee', () => {
    const b = new FlowBuilder(6);
    const send = b.drop('system-bank-send-payment-file');
    const prep = b.drop('person', { title: 'Prepare the payment proposal', performerName: 'AP lead' });
    b.link(prep, send);
    expect(rule(b.wf, 'V9')).toEqual([
      {
        ruleId: 'V9',
        level: 'error',
        message: 'Payment run release must be decided by a person. Add a Decision by a person before 6.1 Send the payment file.',
        nodeId: send.id,
      },
    ]);
    const release = b.drop('approval-gate', { approver: 'Controller', caseType: 'payment-run-release' });
    b.wf.connectors = [];
    b.link(prep, release);
    b.link(release, send, { outcome: 'approved' });
    expect(rule(b.wf, 'V9')).toEqual([]);

    const s2 = new FlowBuilder(2);
    const de = s2.drop('digital:emp-onboarding-assistant', { peopleOnlyAction: 'supplier-activation', title: 'Activate the supplier' });
    expect(rule(s2.wf, 'V9').map((i) => [i.message, i.nodeId])).toEqual([
      ['Supplier activation must be decided by a person. Add a Decision by a person before 2.1 Activate the supplier.', de.id],
    ]);
  });

  it('V10: a supplier bank change has a call-back and a second approval', () => {
    const b = new FlowBuilder(2);
    const decision = b.drop('approval-gate', { approver: 'Supplier master lead', caseType: 'supplier-bank-change' });
    expect(rule(b.wf, 'V10')).toEqual([{ ruleId: 'V10', level: 'error', message: 'A bank change needs a call-back and a second approver.', nodeId: decision.id }]);
    b.drop('callback-check');
    expect(rule(b.wf, 'V10')).toHaveLength(1);
    b.drop('second-approval', { approver: 'Controller' });
    expect(rule(b.wf, 'V10')).toEqual([]);
  });

  it('V11: only an enabled digital employee, in a stage it works in, and assigned when that is checked', () => {
    const b = new FlowBuilder(5);
    const step = b.drop('digital:emp-match-assistant');
    expect(rule(b.wf, 'V11')).toEqual([]);
    expect(rule(b.wf, 'V11', { ...ctx, isEnabled: () => false })).toEqual([
      { ruleId: 'V11', level: 'error', message: 'Exceptions analyst is not enabled for Norvik.', nodeId: step.id },
    ]);
    step.stageIndex = 6;
    expect(rule(b.wf, 'V11').map((i) => i.message)).toEqual(['Exceptions analyst does not work in Pay.']);
    step.stageIndex = 5;
    expect(rule(b.wf, 'V11', { ...ctx, isAssigned: () => false }).map((i) => i.message)).toEqual([
      'Exceptions analyst is not assigned to AP lead. Propose the assignment first.',
    ]);
    // A designed one is never enabled (Kiran 14.1), whatever the predicate says.
    const s2 = new FlowBuilder(2);
    s2.wf.nodes.push({ ...step, id: 'node-designed', stageIndex: 2, digitalEmployeeId: 'emp-sourcing-analyst', digitalEmployee: 'Sourcing analyst' });
    expect(rule(s2.wf, 'V11', { ...ctx, isEnabled: () => true }).map((i) => i.message)).toEqual(['Sourcing analyst is not enabled for Norvik.']);
  });

  it('V12: a system action uses a connected system', () => {
    const b = new FlowBuilder(5);
    b.drop('system-erp-read');
    expect(rule(b.wf, 'V12')).toEqual([]);
    const broker = b.wf.nodes[0];
    broker.systemKind = 'customs broker feed';
    broker.systemName = 'Customs broker feed';
    expect(rule(b.wf, 'V12')).toEqual([{ ruleId: 'V12', level: 'error', message: 'Customs broker feed is not connected.', nodeId: broker.id }]);
  });

  it('V13: a decision by a person names its role, case type and time limit; a role nobody holds warns', () => {
    const b = new FlowBuilder(5);
    const d = b.drop('approval-gate', { slaHours: 0 });
    expect(rule(b.wf, 'V13').map((i) => i.message)).toEqual([
      '5.1 Approve this? has no deciding role.',
      '5.1 Approve this? has no case type.',
      '5.1 Approve this? has no time limit.',
    ]);
    Object.assign(d, { approver: 'AP lead', caseType: 'invoice-match-exception', slaHours: 24 });
    expect(rule(b.wf, 'V13')).toEqual([]);
    expect(rule(b.wf, 'V13', { ...ctx, roleHasHolder: () => false })).toEqual([
      { ruleId: 'V13', level: 'warning', message: 'No one holds AP lead. Cases will go to Controller.', nodeId: d.id },
    ]);
  });

  it('V16: a matched invoice needs no approval (warning)', () => {
    const b = new FlowBuilder(5);
    const match = b.drop('match-check');
    const d = b.drop('approval-gate', { approver: 'AP lead', caseType: 'invoice-match-exception' });
    const next = b.drop('person');
    const matched = b.link(match, d, { outcome: 'matched' });
    expect(rule(b.wf, 'V16')).toEqual([
      { ruleId: 'V16', level: 'warning', message: 'A matched invoice needs no approval. This path asks AP lead anyway.', connectorId: matched.id },
    ]);
    matched.targetId = next.id;
    expect(rule(b.wf, 'V16')).toEqual([]);
  });

  it('V17: every back arrow has a label', () => {
    const { b, back } = goodOrderFlow();
    back.label = '';
    back.outcome = undefined;
    expect(rule(b.wf, 'V17')).toEqual([
      { ruleId: 'V17', level: 'error', message: "Name this return arrow, for example 'asked for documents'.", connectorId: back.id },
    ]);
  });

  it('V18: an external step or a wait for an event has a time limit and a "not in time" arrow (warning)', () => {
    const b = new FlowBuilder(2);
    const ext = b.drop('external');
    const next = b.drop('person');
    b.link(ext, next, { outcome: 'received' });
    expect(rule(b.wf, 'V18')).toEqual([
      { ruleId: 'V18', level: 'warning', message: '2.1 Supplier sends documents can wait for ever. Add a time limit.', nodeId: ext.id },
    ]);
    ext.fields = { ...ext.fields, timeLimitDays: 5 };
    b.link(ext, next, { outcome: 'not received in time', dashed: false });
    expect(rule(b.wf, 'V18')).toEqual([]);
  });

  it('V19: a stage with steps has a control point (warning; Receive excepted)', () => {
    const b = new FlowBuilder(1);
    b.drop('person');
    expect(rule(b.wf, 'V19')).toEqual([{ ruleId: 'V19', level: 'warning', message: 'Need has no control point.' }]);
    b.drop('control', { attachedTo: b.wf.nodes[0].id });
    expect(rule(b.wf, 'V19')).toEqual([]);
    const receive = new FlowBuilder(4);
    receive.drop('person');
    expect(rule(receive.wf, 'V19')).toEqual([]);
  });

  it('every ready-made group drops without any error but what is left to fill in', () => {
    const groups = [
      'ready-approval-above-limit',
      'ready-three-way-match',
      'ready-supplier-bank-change',
      'ready-new-supplier',
      'ready-payment-run',
      'ready-duty-refund-claim',
    ];
    const stageFor: Record<string, number> = { 'ready-supplier-bank-change': 2, 'ready-new-supplier': 2, 'ready-payment-run': 6, 'ready-duty-refund-claim': 5 };
    for (const id of groups) {
      const b = new FlowBuilder(stageFor[id] ?? 5);
      const made = createFromObject(id, { x: 0, y: 0 }, b.ctx);
      b.wf.nodes.push(...made.nodes);
      b.wf.connectors.push(...made.connectors);
      // Left to the person: outcomes to wire into the stage (V2, V7), a system the sample has not
      // connected (V12), and the role and case type of the generic approval (V13).
      const toFill = id === 'ready-approval-above-limit' ? ['V2', 'V7', 'V12', 'V13'] : ['V2', 'V7', 'V12'];
      const errors = flowErrors(checkFlow(b.wf, ctx)).filter((i) => !toFill.includes(i.ruleId));
      expect(errors, id).toEqual([]);
    }
  });
});

describe('the published Source to Pay flow of the sample workspace', () => {
  it('passes every error-level rule except two known gaps, reported rather than hidden', () => {
    const errors = createDefaultS2PStageWorkflows().flatMap((wf) => flowErrors(checkFlow(wf, ctx)));
    // Reported in the hand-off. 1.3 "Approve the spend" decides requisitions, for which no case type
    // exists yet (rohan-digital-employees: requisition-approval). 2.1 is drawn as a Sourcing analyst
    // step, but the Sourcing analyst is designed, not live, so it cannot be enabled (Kiran 14.1, 14.4).
    expect(errors).toEqual([
      { ruleId: 'V13', level: 'error', message: '1.3 Approve the spend has no case type.', nodeId: '1.3' },
      { ruleId: 'V11', level: 'error', message: 'Sourcing analyst is not enabled for Norvik.', nodeId: '2.1' },
    ]);
  });

  it('raises no warning either', () => {
    const warnings = createDefaultS2PStageWorkflows().flatMap((wf) => checkFlow(wf, ctx).filter((i) => i.level === 'warning'));
    expect(warnings).toEqual([]);
  });

  it('the earlier validators still pass the published flow', () => {
    for (const wf of createDefaultS2PStageWorkflows()) expect(validateStageWorkflow(wf)).toEqual({ stageErrors: [], nodeErrors: {} });
    const { nodes, edges } = createSeededV0Graph();
    expect(validateWorkflowGraph(nodes, edges).errors).toEqual([]);
  });

  it('testContext enables exactly the live digital employees', () => {
    expect([...SAMPLE_ENABLED].sort()).toEqual(['emp-match-assistant', 'emp-onboarding-assistant', 'emp-supervisor', 'emp-trade-compliance-analyst']);
    expect(testContext().isEnabled('emp-sourcing-analyst')).toBe(false);
  });
});
