import { describe, expect, it } from 'vitest';
import { DIGITAL_EMPLOYEES_ROSTER } from './employeeRoster';
import { CONNECTORS_INITIAL } from './mockData';
import { ALL_S2P_STEPS, S2P_STEP_CODES } from './s2pFlowData';
import {
  LIBRARY_AGENTS,
  WORKFLOW_TEMPLATES,
  agentForStep,
  findWorkflowTemplate,
  workflowsForAgent,
} from './workflowLibrary';

describe('workflow library', () => {
  it('has seven templates: two live, three preview, two templates', () => {
    expect(WORKFLOW_TEMPLATES).toHaveLength(7);
    const count = (s: string) => WORKFLOW_TEMPLATES.filter((w) => w.status === s).length;
    expect([count('Live'), count('Preview'), count('Template')]).toEqual([2, 3, 2]);
  });

  it('keeps supplier onboarding (2.7) and three-way match (5.2) as the live workflows', () => {
    const live = WORKFLOW_TEMPLATES.filter((w) => w.status === 'Live');
    expect(live.map((w) => w.id)).toEqual(['wf-supplier-onboarding', 'wf-invoice-match']);
    expect(findWorkflowTemplate('wf-supplier-onboarding')?.stepCodes).toContain('2.7');
    expect(findWorkflowTemplate('wf-invoice-match')?.stepCodes).toContain('5.2');
  });

  it('uses only steps that exist on the Source to Pay flow', () => {
    for (const w of WORKFLOW_TEMPLATES) {
      for (const code of w.stepCodes) expect(S2P_STEP_CODES, `${w.id} ${code}`).toContain(code);
    }
  });

  it('staffs every workflow with agents that work on at least one of its steps', () => {
    for (const w of WORKFLOW_TEMPLATES) {
      expect(w.agentIds.length, w.id).toBeGreaterThan(0);
      for (const agentId of w.agentIds) {
        const agent = LIBRARY_AGENTS.find((a) => a.id === agentId);
        expect(agent, `${w.id} → ${agentId}`).toBeDefined();
        expect(agent!.stepCodes.some((c) => w.stepCodes.includes(c)), `${w.id} → ${agentId}`).toBe(true);
      }
    }
  });

  it('gives every workflow a person who decides and two KPIs', () => {
    for (const w of WORKFLOW_TEMPLATES) {
      expect(w.personDecides.length, w.id).toBeGreaterThan(0);
      expect(w.kpis, w.id).toHaveLength(2);
    }
  });

  it('finds the agent on a step and the workflows an agent works in', () => {
    const match = findWorkflowTemplate('wf-invoice-match')!;
    expect(agentForStep(match, '5.1')?.id).toBe('agent-invoice-capture');
    expect(agentForStep(match, '5.2')?.id).toBe('agent-three-way-match');
    expect(agentForStep(match, '5.3')).toBeUndefined();
    expect(workflowsForAgent('agent-supplier-onboarding').map((w) => w.id)).toEqual([
      'wf-supplier-onboarding',
      'wf-bank-change',
      'wf-supplier-rescreening',
    ]);
  });
});

describe('agent library', () => {
  it('has the six agents agreed on 8 December', () => {
    expect(LIBRARY_AGENTS.map((a) => a.name)).toEqual([
      'Supplier Onboarding',
      'Invoice Capture',
      'Three-way Match',
      'PO Creation',
      'Spend and Contract Insight',
      'Vendor Query',
    ]);
  });

  it('starts with the agents of the two live workflows active, and only those', () => {
    expect(LIBRARY_AGENTS.filter((a) => a.activeAtStart).map((a) => a.id)).toEqual([
      'agent-supplier-onboarding',
      'agent-three-way-match',
    ]);
  });

  it('uses only real steps, and links only to digital employees and connectors that exist', () => {
    const rosterIds = new Set(DIGITAL_EMPLOYEES_ROSTER.map((e) => e.id));
    const connectorIds = new Set(CONNECTORS_INITIAL.map((c) => c.id));
    for (const a of LIBRARY_AGENTS) {
      for (const code of a.stepCodes) expect(S2P_STEP_CODES, `${a.id} ${code}`).toContain(code);
      if (a.rosterEmployeeId) expect(rosterIds.has(a.rosterEmployeeId), a.id).toBe(true);
      for (const c of a.connectors) {
        if (c.connectorId) expect(connectorIds.has(c.connectorId), `${a.id} ${c.name}`).toBe(true);
      }
    }
  });

  it('gives every agent connectors, at least two guardrails and two KPIs', () => {
    for (const a of LIBRARY_AGENTS) {
      expect(a.connectors.length, a.id).toBeGreaterThan(0);
      expect(a.guardrails.length, a.id).toBeGreaterThanOrEqual(2);
      expect(a.kpis, a.id).toHaveLength(2);
    }
  });

  it('never lets an agent own a step where a person must decide alone', () => {
    const personOnly = ALL_S2P_STEPS.filter((s) => s.actorKind === 'person').map((s) => s.code);
    const owners = new Map<string, string[]>();
    for (const a of LIBRARY_AGENTS) for (const c of a.stepCodes) owners.set(c, [...(owners.get(c) ?? []), a.id]);
    // An agent may prepare a person's step (2.7 call-back pack, 2.9 bank change); the guardrails
    // must then say a person decides.
    for (const code of personOnly) {
      for (const agentId of owners.get(code) ?? []) {
        const agent = LIBRARY_AGENTS.find((a) => a.id === agentId)!;
        expect(agent.guardrails.join(' '), `${agentId} on person step ${code}`).toMatch(/person|lead|Controller/);
      }
    }
  });
});
