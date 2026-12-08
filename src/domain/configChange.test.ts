import { describe, expect, it } from 'vitest';
import { can } from '../access/can';
import { decisionGate } from '../access/decision';
import { toolAccessConflicts } from '../access/toolConflicts';
import { POST_CYCLE_CASES, PEOPLE } from '../data/mockData';
import { createDefaultS2PStageWorkflows } from '../data/s2pStageWorkflows';
import { S2P_STORY } from '../data/s2pStory';
import { claim, decideCase } from './caseLifecycle';
import { configChangesOf, connectorRoleConcerned, openConnectorProposal, proposeConfigChange, roleConcerned } from './configChange';

const NOW = S2P_STORY.now;
const morgan = { id: 'morgan-ellis' };
const workflow = (stageIndex: number) => createDefaultS2PStageWorkflows().find((w) => w.stageIndex === stageIndex)!;

function proposeWorkflow(stageIndex: number, by = morgan) {
  const r = proposeConfigChange({ kind: 'workflow', stageIndex, workflow: workflow(stageIndex) }, by, POST_CYCLE_CASES, NOW, PEOPLE);
  if (!r.ok) throw new Error(r.why);
  return r;
}

describe('K9: a configuration change needs a second person', () => {
  it('Morgan Ellis proposes; the change is a config-change case for the owner of the role concerned', () => {
    const pay = proposeWorkflow(6);
    expect(pay.record.caseType).toBe('config-change');
    expect(pay.record.status).toBe('Needs a person');
    expect(pay.record.concernsRoleId).toBe(roleConcerned({ kind: 'workflow', stageIndex: 6, workflow: workflow(6) }));
    expect(pay.record.decidingRoleId).toBe('cfo'); // owner of the Controller role
    expect(proposeWorkflow(5).record.decidingRoleId).toBe('controller'); // owner of the AP lead role
    expect(proposeWorkflow(4).record.decidingRoleId).toBe('procurement-operations-lead'); // owner of Receiving clerk
    expect(pay.log.caseId).toBe(pay.record.id);
    expect(pay.log.event).toContain('Not active until approved');
  });

  it('only a person with config.propose proposes a workflow change: Elena and Ingrid are refused', () => {
    for (const id of ['elena-marsh', 'ingrid-larsen', 'claire-bennett']) {
      const r = proposeConfigChange({ kind: 'workflow', stageIndex: 6, workflow: workflow(6) }, { id }, POST_CYCLE_CASES, NOW, PEOPLE);
      expect(r.ok, id).toBe(false);
    }
  });

  it('the proposer cannot approve: the decision gate and can(config.approve) refuse Morgan', () => {
    const { record } = proposeWorkflow(5);
    const gate = decisionGate(morgan, { ...record, claimedBy: { personId: 'morgan-ellis' } }, '');
    expect(gate.ok).toBe(false);
    const approve = can(morgan, 'config.approve', { roleId: 'ap-lead', decidingRoleId: 'controller', raisedByPersonId: 'morgan-ellis' });
    expect(approve.allowed).toBe(false);
  });

  it('a holder of the owner role who proposed it is refused too (the proposer rule does not depend on role)', () => {
    const r = can({ id: 'claire-bennett' }, 'config.approve', { roleId: 'ap-lead', decidingRoleId: 'controller', raisedByPersonId: 'claire-bennett' });
    expect(r).toEqual({ allowed: false, reason: 'You proposed this change, so another person must approve it.' });
    // Without the proposer, the same person may approve.
    expect(can({ id: 'claire-bennett' }, 'config.approve', { roleId: 'ap-lead', decidingRoleId: 'controller', raisedByPersonId: 'morgan-ellis' }).allowed).toBe(true);
  });

  it('the right approver approves; the case is Resolved and the approval is a log event', () => {
    const { record } = proposeWorkflow(5);
    const cases = [...POST_CYCLE_CASES, record];
    const claimer = { id: 'claire-bennett' };
    const taken = claim(cases, record.id, claimer, NOW, PEOPLE);
    if (!taken.ok) throw new Error(taken.why);
    const done = decideCase(taken.cases, record.id, claimer, 'approve-config-change', '', NOW, PEOPLE);
    if (!done.ok) throw new Error(done.why);
    expect(done.cases.find((c) => c.id === record.id)?.status).toBe('Resolved');
    expect(done.events.map((e) => e.logEvent).join(' ')).toContain('Claire Bennett (Controller) approved');
    expect(configChangesOf(done.cases)[0].state).toBe('Approved');
  });

  it('a rejection needs a reason and leaves the case Returned (nothing applied)', () => {
    const { record } = proposeWorkflow(5);
    const claimer = { id: 'claire-bennett' };
    const taken = claim([...POST_CYCLE_CASES, record], record.id, claimer, NOW, PEOPLE);
    if (!taken.ok) throw new Error(taken.why);
    expect(decideCase(taken.cases, record.id, claimer, 'reject-config-change', '', NOW, PEOPLE).ok).toBe(false);
    const done = decideCase(taken.cases, record.id, claimer, 'reject-config-change', 'Not before month-end', NOW, PEOPLE);
    if (!done.ok) throw new Error(done.why);
    expect(done.cases.find((c) => c.id === record.id)?.status).toBe('Returned');
    expect(configChangesOf(done.cases)[0].state).toBe('Rejected');
  });

  it('an Admin never approves: Yusuf Demir, the other Admin, is refused', () => {
    const { record } = proposeWorkflow(5);
    expect(decisionGate({ id: 'yusuf-demir' }, { ...record, claimedBy: { personId: 'yusuf-demir' } }, '').ok).toBe(false);
  });

  it('a tool-access change is proposed by the Platform engineer for the owner of the role the employee runs under', () => {
    const r = proposeConfigChange(
      { kind: 'tool-access', employeeId: 'emp-match-assistant', employeeName: 'Exceptions analyst', serverId: 'mcp-invoice-match', serverName: 'Invoice match', level: 'Propose', reason: 'Pilot' },
      { id: 'sam-okafor' },
      POST_CYCLE_CASES,
      NOW,
      PEOPLE,
    );
    if (!r.ok) throw new Error(r.why);
    expect(r.record.concernsRoleId).toBe('ap-lead');
    expect(r.record.decidingRoleId).toBe('controller');
    expect(r.log.integrationEntry).toBe(true);
  });
});

describe('K9: segregation of duties on tool access blocks', () => {
  const exceptions = { name: 'Exceptions analyst', runsUnderRoleId: 'ap-lead' as const };
  it('payment release for an AP lead digital employee is blocked by the AP lead and Controller pair', () => {
    const check = toolAccessConflicts(exceptions, {}, 'mcp-payment-release', 'Write');
    expect(check.blocks).toHaveLength(1);
    expect(check.blocks[0]).toContain('AP lead and Controller');
  });
  it('read access acts on nothing and is never blocked', () => {
    expect(toolAccessConflicts(exceptions, {}, 'mcp-payment-release', 'Read').blocks).toEqual([]);
  });
  it('supplier master write for an AP lead digital employee is blocked', () => {
    expect(toolAccessConflicts(exceptions, {}, 'mcp-supplier-master', 'Write').blocks).toHaveLength(1);
  });
});

describe('K9: connector lifecycle actions are proposals too', () => {
  const disable = (cases = POST_CYCLE_CASES, by = morgan) =>
    proposeConfigChange(
      {
        kind: 'connector',
        serverId: 'mcp-invoice-match',
        serverName: 'Invoice match',
        currentStatus: 'Approved',
        nextStatus: 'Disabled',
        actionLabel: 'Disable',
        reason: 'Vendor patch pending',
        employeeIds: ['emp-match-assistant', 'emp-trade-compliance-analyst'],
      },
      by,
      cases,
      NOW,
      PEOPLE,
    );

  it('a connector serving several roles goes to the Controller; nothing changes until approved', () => {
    const r = disable();
    if (!r.ok) throw new Error(r.why);
    expect(r.record.caseType).toBe('config-change');
    expect(r.record.decidingRoleId).toBe('controller');
    expect(r.record.configChange).toMatchObject({ kind: 'connector', nextStatus: 'Disabled' });
    expect(connectorRoleConcerned(['emp-onboarding-assistant'])).toBe('supplier-master-lead');
  });

  it('refuses a second proposal while one waits, and a person without integrations.manage', () => {
    const first = disable();
    if (!first.ok) throw new Error(first.why);
    const again = disable([...POST_CYCLE_CASES, first.record]);
    expect(again.ok).toBe(false);
    expect(openConnectorProposal([...POST_CYCLE_CASES, first.record], 'mcp-invoice-match')?.id).toBe(first.record.id);
    expect(disable(POST_CYCLE_CASES, { id: 'priya-raman' }).ok).toBe(false);
  });
});
