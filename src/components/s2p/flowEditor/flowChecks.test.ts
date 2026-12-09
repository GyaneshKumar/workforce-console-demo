import { describe, expect, it } from 'vitest';
import { CONNECTORS_INITIAL } from '../../../data/mockData';
import { SETUP_INITIAL, type SetupState } from '../../../data/setupData';
import { isEnabledIn, sampleEnabledEmployees } from '../../../data/setup/enablement';
import { createDefaultS2PStageWorkflows, type S2PStageWorkflow } from '../../../data/s2pStageWorkflows';
import { flowStepEnablementProblems } from '../../../workspace/enabledEmployees';
import { fixFirstLabel, runFlowChecks, thingsToFixLabel, type FlowChecksContext } from './flowChecks';

const sampleSetup = (): SetupState => ({ ...SETUP_INITIAL, enabledEmployees: sampleEnabledEmployees() });

function ctxFor(setup: SetupState): FlowChecksContext {
  return {
    isEnabled: (id) => isEnabledIn(setup, id),
    connectedSystems: CONNECTORS_INITIAL,
    organisationName: 'Norvik',
    enablementProblems: (w) => flowStepEnablementProblems(setup, [w]),
  };
}

const published = (i: number): S2PStageWorkflow => createDefaultS2PStageWorkflows().find((w) => w.stageIndex === i)!;
const copy = (w: S2PStageWorkflow): S2PStageWorkflow => JSON.parse(JSON.stringify(w));

describe('runFlowChecks: things to fix', () => {
  it('gives a connector with a problem its messages, for the badge on the line', () => {
    const draft = copy(published(5));
    draft.connectors = draft.connectors.map((c) => (c.id === 'c-5.3-5.4' ? { ...c, dashed: true, label: '' } : c));
    const r = runFlowChecks(draft, published(5), ctxFor(sampleSetup()));
    expect(r.connectorLevels['c-5.3-5.4']).toBe('error');
    expect(r.connectorMessages['c-5.3-5.4']?.[0]).toMatch(/Name this return arrow/);
  });

  it('lists the published version’s own errors (V13 on 1.3, V11 on 2.1) as old problems that do not block', () => {
    const ctx = ctxFor(sampleSetup());
    const one = runFlowChecks(copy(published(1)), published(1), ctx);
    expect(one.blocking).toEqual([]);
    expect(one.inPublished.map((i) => [i.ruleId, i.nodeId])).toEqual([['V13', '1.3']]);
    expect(one.nodeWarnings['1.3']).toHaveLength(1);
    const two = runFlowChecks(copy(published(2)), published(2), ctx);
    expect(two.blocking).toEqual([]);
    expect(two.inPublished.map((i) => [i.ruleId, i.nodeId])).toEqual([['V11', '2.1']]);
  });

  it('blocks an old problem once its step is changed', () => {
    const draft = copy(published(1));
    draft.nodes = draft.nodes.map((n) => (n.id === '1.3' ? { ...n, slaHours: n.slaHours + 2 } : n));
    const r = runFlowChecks(draft, published(1), ctxFor(sampleSetup()));
    expect(r.blocking.map((i) => [i.ruleId, i.nodeId])).toEqual([['V13', '1.3']]);
    expect(r.nodeErrors['1.3']).toHaveLength(1);
  });

  it('moving a box with an old problem keeps it an old problem', () => {
    const draft = copy(published(1));
    draft.nodes = draft.nodes.map((n) => (n.id === '1.3' ? { ...n, x: n.x + 200 } : n));
    expect(runFlowChecks(draft, published(1), ctxFor(sampleSetup())).blocking).toEqual([]);
  });

  it('counts a decision with no outgoing arrows once per missing outcome, not also as "leads nowhere"', () => {
    const draft = copy(published(5));
    const decision = { ...draft.nodes[0], id: 'node-5-dec', code: '5.9', title: 'Approve this?', nodeKind: 'decision' as const, objectKind: 'approval-gate' as const, isStageStart: false, outcomes: ['approved', 'returned'] };
    draft.nodes.push(decision);
    draft.connectors.push({ ...draft.connectors[0], id: 'c-in-dec', sourceId: draft.nodes[0].id, targetId: decision.id, label: 'to decide' });
    const r = runFlowChecks(draft, published(5), ctxFor(sampleSetup()));
    const onIt = r.blocking.filter((i) => i.nodeId === decision.id).map((i) => i.ruleId);
    expect(onIt).toContain('V7');
    expect(onIt).not.toContain('V2');
  });

  it('counts a box with no connector once as "not connected", not also as "leads nowhere"', () => {
    const draft = copy(published(5));
    const lone = { ...draft.nodes[0], id: 'node-5-lone', code: '5.9', title: 'Lonely step', isStageStart: false };
    draft.nodes.push(lone);
    const onIt = runFlowChecks(draft, published(5), ctxFor(sampleSetup())).blocking.filter((i) => i.nodeId === lone.id).map((i) => i.ruleId);
    expect(onIt).toEqual(['V3']);
  });

  it('a new error blocks, on the box it is about', () => {
    const draft = copy(published(5));
    const lone = { ...draft.nodes[0], id: 'node-5-lone', code: '5.9', title: 'Lonely step', isStageStart: false };
    draft.nodes.push(lone);
    const r = runFlowChecks(draft, published(5), ctxFor(sampleSetup()));
    expect(r.blocking.length).toBeGreaterThan(0);
    expect(r.nodeErrors['node-5-lone']?.length).toBeGreaterThan(0);
  });

  it('a step whose digital employee was disabled shows the band and blocks, even though the published version has it', () => {
    const setup = sampleSetup();
    const disabled: SetupState = {
      ...setup,
      enabledEmployees: { ...setup.enabledEmployees, 'emp-match-assistant': { enabled: false, by: 'Morgan Ellis', at: '2026-12-09T10:00', reason: 'test' } },
    };
    const r = runFlowChecks(copy(published(5)), published(5), ctxFor(disabled));
    expect(r.notEnabledNodeIds.length).toBeGreaterThan(0);
    const issue = r.blocking.find((i) => i.notEnabled);
    expect(issue?.message).toMatch(/uses the Exceptions analyst, which is not enabled\.$/);
    expect(issue?.notEnabled?.employeeId).toBe('emp-match-assistant');
    // Enabled again: both clear.
    const again = runFlowChecks(copy(published(5)), published(5), ctxFor(setup));
    expect(again.notEnabledNodeIds).toEqual([]);
    expect(again.blocking).toEqual([]);
  });

  it('words the chip and the publish tooltip', () => {
    expect(thingsToFixLabel(1)).toBe('1 thing to fix');
    expect(thingsToFixLabel(2)).toBe('2 things to fix');
    expect(fixFirstLabel(2)).toBe('Fix 2 things first');
  });
});
