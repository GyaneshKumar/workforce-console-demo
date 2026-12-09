import { describe, expect, it } from 'vitest';
import { CONNECTORS_INITIAL } from '../../../data/mockData';
import { createFromObject, findFlowObject, type FlowObjectContext } from '../../../data/flowObjects';
import { createDefaultS2PStageWorkflows, type S2PStageNode, type S2PStageWorkflow } from '../../../data/s2pStageWorkflows';
import { MISSING_FIELDS_RULE, runFlowChecks } from './flowChecks';
import { missingFieldsMessage, missingNeededFields } from './requiredFields';

const stage5 = (): S2PStageWorkflow => JSON.parse(JSON.stringify(createDefaultS2PStageWorkflows().find((w) => w.stageIndex === 5)!));
let n = 0;
const ctx = (workflow: S2PStageWorkflow): FlowObjectContext => ({
  isEnabled: () => true,
  connectedSystems: CONNECTORS_INITIAL,
  organisationName: 'Norvik',
  workflow,
  newId: (p) => `${p === 'node' ? 'node' : 'c'}-t${(n += 1)}`,
});

function drop(objectId: string, workflow: S2PStageWorkflow): S2PStageNode {
  const made = createFromObject(objectId, { x: 0, y: 0, stageIndex: 5 }, ctx(workflow));
  expect(made.refused).toBeUndefined();
  return made.nodes[0];
}

describe('a dropped object that still needs fields', () => {
  it('a Step by a person needs its role, said in plain words', () => {
    const w = stage5();
    const node = drop('person', w);
    const missing = missingNeededFields(node, findFlowObject('person', ctx(w)));
    expect(missing.map((f) => f.key)).toEqual(['performerName']);
    expect(missingFieldsMessage({ ...node, code: '5.5', title: 'Check the bank letter' }, missing)).toBe(
      '5.5 Check the bank letter needs a role. Set it in Properties.'
    );
  });

  it('a Time limit comes with its hours and the role it goes to; a cleared role is missing', () => {
    const w = stage5();
    const node = drop('time-limit', w);
    const obj = findFlowObject('time-limit', ctx(w));
    expect(missingNeededFields(node, obj)).toEqual([]);
    const cleared = { ...node, fields: {} };
    const missing = missingNeededFields(cleared, obj);
    expect(missing.map((f) => f.key)).toEqual(['goesTo']);
    expect(missingFieldsMessage(cleared, missing)).toMatch(/needs a role to go to\. Set it in Properties\.$/);
  });

  it('names two missing things together, and counts zero hours as no time limit', () => {
    const w = stage5();
    const node = { ...drop('time-limit', w), slaHours: 0, fields: {} };
    const missing = missingNeededFields(node, findFlowObject('time-limit', ctx(w)));
    expect(missingFieldsMessage(node, missing)).toMatch(/needs a time limit and a role to go to\. Set them in Properties\.$/);
  });

  it('an Amount limit comes with its amount: nothing is missing until it is cleared', () => {
    const w = stage5();
    const node = drop('amount-limit', w);
    const obj = findFlowObject('amount-limit', ctx(w));
    expect(missingNeededFields(node, obj)).toEqual([]);
    expect(missingNeededFields({ ...node, limitAmount: undefined }, obj).map((f) => f.key)).toEqual(['limitAmount']);
  });

  it('leaves a Decision by a person to rule V13', () => {
    const w = stage5();
    const node = { ...drop('approval-gate', w), approver: '' };
    expect(missingNeededFields(node, findFlowObject('approval-gate', ctx(w)))).toEqual([]);
  });

  it('shows in "things to fix" as a blocking error on the box, and goes once the role is chosen', () => {
    const w = stage5();
    const node = { ...drop('person', w), code: '5.9' };
    w.nodes.push(node);
    const check = (x: S2PStageWorkflow) => runFlowChecks(x, stage5(), { isEnabled: () => true, connectedSystems: CONNECTORS_INITIAL, organisationName: 'Norvik' });
    const before = check(w);
    const row = before.blocking.find((i) => i.ruleId === MISSING_FIELDS_RULE);
    expect(row?.nodeId).toBe(node.id);
    expect(row?.message).toBe(`5.9 ${node.title} needs a role. Set it in Properties.`);
    expect(before.nodeErrors[node.id]).toContain(row?.message);
    w.nodes = w.nodes.map((x) => (x.id === node.id ? { ...x, performerName: 'AP lead' } : x));
    expect(check(w).issues.some((i) => i.ruleId === MISSING_FIELDS_RULE)).toBe(false);
  });

  it('adds nothing to the published stages', () => {
    for (const w of createDefaultS2PStageWorkflows()) {
      const r = runFlowChecks(w, w, { isEnabled: () => true, connectedSystems: CONNECTORS_INITIAL, organisationName: 'Norvik' });
      expect(r.issues.filter((i) => i.ruleId === MISSING_FIELDS_RULE)).toEqual([]);
    }
  });
});
