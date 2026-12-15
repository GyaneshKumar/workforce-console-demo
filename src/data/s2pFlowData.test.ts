import { describe, expect, it } from 'vitest';
import { DIGITAL_EMPLOYEES_ROSTER } from './employeeRoster';
import {
  ALL_S2P_STEPS,
  S2P_CONTROL_STEP_CODES,
  S2P_STAGE_NAMES,
  S2P_STAGES,
  s2pRunSummary,
  s2pWholeMapEdges,
} from './s2pFlowData';
import { S2P_STORY } from './s2pStory';
import {
  createDefaultS2PStageWorkflows,
  savedVersionsMatchProcess,
  validateStageWorkflow,
  workflowsToS2PStages,
} from './s2pStageWorkflows';
import { createSeededV0Graph, validateWorkflowGraph } from './s2pWorkflowGraph';

// Build spec rohan-s2p-process.md, section 2: code, exact title, "Performed by" (the person or
// digital employee shown as performer), whether a decision is made there, and whether it is live.
const TABLE: Array<[string, string, string, boolean, boolean]> = [
  ['1.1', 'Raise a purchase request', 'Requester', false, false],
  ['1.2', 'Create the requisition and check budget', 'Buyer', false, false],
  ['1.3', 'Approve the spend', 'Budget owner', true, false],
  ['2.1', 'Compare quotes and recommend an award', 'Sourcing analyst', false, false],
  ['2.2', 'Award the supplier', 'Category manager', true, false],
  ['2.3', 'Collect supplier documents', 'Onboarding specialist', false, true],
  ['2.4', 'Complete the risk and origin form', 'Supplier', false, false],
  ['2.5', 'Check tax ID, sanctions screening and duplicates', 'Onboarding specialist', false, true],
  ['2.6', 'Sign the price agreement', 'Category manager and supplier', false, false],
  ['2.7', 'Verify the bank account by call-back and activate the supplier', 'Supplier master lead', true, false],
  ['2.8', 'Re-screen active suppliers every week', 'Onboarding specialist', false, true],
  ['2.9', "Change a supplier's bank details", 'Onboarding specialist', true, true],
  ['3.1', 'Create the purchase order and approve it above the buyer limit', 'Buyer', true, false],
  ['3.2', 'Issue the purchase order and confirm it with the supplier', 'Buyer', false, false],
  ['4.1', 'Record the goods receipt', 'Receiving clerk', false, false],
  ['5.1', 'Capture the invoice and stop duplicates', 'Exceptions analyst', false, true],
  ['5.2', 'Three-way match: purchase order, receipt, invoice', 'Exceptions analyst', false, true],
  ['5.3', 'Decide match exceptions', 'AP lead', true, false],
  ['5.4', 'Landed cost check: duty on the entry summary against the landed cost', 'Trade compliance analyst', true, true],
  ['6.1', 'Prepare the payment proposal', 'AP lead', false, false],
  ['6.2', 'Release the payment run', 'Controller', true, false],
  ['6.3', 'Send the payment file and record payment status', 'System job', false, false],
  ['6.4', 'Reconcile the bank statement', 'Controller', false, false],
];

const step = (code: string) => {
  const found = ALL_S2P_STEPS.find((s) => s.code === code);
  if (!found) throw new Error(`No step ${code}`);
  return found;
};

describe('Source to Pay stages and steps (build spec section 2)', () => {
  it('has six stages named as in the spec, with 3, 9, 2, 1, 4 and 4 steps', () => {
    expect([...S2P_STAGE_NAMES]).toEqual(['Need', 'Source and onboard', 'Order', 'Receive', 'Invoice', 'Pay']);
    expect(S2P_STAGES.map((s) => s.name)).toEqual([...S2P_STAGE_NAMES]);
    expect(S2P_STAGES.map((s) => s.index)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(S2P_STAGES.map((s) => s.steps.length)).toEqual([3, 9, 2, 1, 4, 4]);
    expect(S2P_STAGES[1].incomingChip).toBe('Only for a new supplier or a new price');
  });

  it('gives every step a unique code, used as its id, in its own stage', () => {
    const codes = ALL_S2P_STEPS.map((s) => s.code);
    expect(new Set(codes).size).toBe(codes.length);
    for (const stage of S2P_STAGES) {
      for (const s of stage.steps) {
        expect(s.id).toBe(s.code);
        expect(s.stageIndex).toBe(stage.index);
        expect(s.code.split('.')[0]).toBe(String(stage.index));
      }
    }
  });

  it('matches the table: title, performer, decision and live status', () => {
    expect(ALL_S2P_STEPS.map((s) => s.code)).toEqual(TABLE.map(([code]) => code));
    for (const [code, title, performer, decision, live] of TABLE) {
      const s = step(code);
      expect(s.title, code).toBe(title);
      expect(s.jobTitle, code).toBe(performer);
      expect(s.authorityLabel, code).toBe(decision ? 'Decision made here' : 'May do alone');
      expect(s.live, code).toBe(live);
      if (live) expect(s.actorKind, code).toBe('digital');
    }
    expect(step('2.4').actorKind).toBe('external');
    expect(step('6.3').actorKind).toBe('system');
  });

  it('names the deciding role and limit where a decision is made', () => {
    expect(step('3.1').authorityDetail).toContain('Procurement operations lead');
    expect(step('3.1').authorityDetail).toContain('$25,000');
    expect(step('5.4').authorityDetail).toContain('Trade compliance lead');
    expect(step('5.4').authorityDetail).toContain('$1,000');
    expect(step('6.2').authorityDetail).toContain('$1,000,000');
    expect(step('6.2').authorityDetail).toContain('CFO');
    expect(step('2.9').authorityDetail).toContain('Supplier master lead');
    expect(step('2.9').authorityDetail).toContain('Controller');
  });

  it('has no step title with the old match or the old document name', () => {
    for (const s of ALL_S2P_STEPS) {
      expect(s.title).not.toMatch(/(four|4)-way|customs\s+entry/i);
    }
  });

  it('carries the required counts and states (prompt R4, item 3)', () => {
    expect(step('5.2').countAfterRun).toBe('148 matched this week, of 208');
    expect(step('5.2').doneHeadline).toBe('Three-way match');
    expect(step('5.1').countAfterRun).toBe('1 duplicate stopped today');
    expect(step('5.4').countAfterRun).toBe('1 duty difference found · $10,500');
    expect(step('5.4').postRunPhase).toBe('blocked');
    expect(step('5.4').blockedReason).toBe(
      'Waiting on the Trade compliance lead: claim back $10,500 duty on lot L-2211?',
    );
    expect(step('5.4').pendingDecisionsAfterRun).toBe(1);
    expect(step('2.7').pendingDecisionsAfterRun).toBe(1);
    expect(step('2.9').pendingDecisionsAfterRun).toBe(1);
    expect(step('3.1').pendingDecisionsAfterRun).toBe(1);
    expect(step('6.1').countAfterRun).toBe('Next run Fri · 186 invoices, $612,400 · 3 held ($18,240) for a bank change');
  });

  it('marks the six control points', () => {
    expect([...S2P_CONTROL_STEP_CODES]).toEqual(['1.3', '2.7', '2.9', '3.1', '5.2', '6.2']);
    expect(ALL_S2P_STEPS.filter((s) => s.control).map((s) => s.code)).toEqual([...S2P_CONTROL_STEP_CODES]);
  });

  it('has back arrows between existing steps, including the two the spec adds', () => {
    const codes = new Set(ALL_S2P_STEPS.map((s) => s.code));
    const arrows = S2P_STAGES.flatMap((s) => s.backArrows);
    for (const a of arrows) {
      expect(codes.has(a.fromStepId), a.id).toBe(true);
      expect(codes.has(a.toStepId), a.id).toBe(true);
    }
    expect(arrows).toContainEqual(expect.objectContaining({ fromStepId: '5.3', toStepId: '4.1', label: 'receipt missing or short' }));
    expect(arrows).toContainEqual(expect.objectContaining({ fromStepId: '2.7', toStepId: '2.3', label: 'asked for documents' }));
  });
});

describe('Seeded workflows match the stages', () => {
  const codesByStage = S2P_STAGES.map((s) => s.steps.map((st) => st.code));

  it('stage workflows hold the same 23 steps in the same stages, and validate', () => {
    const workflows = createDefaultS2PStageWorkflows();
    expect(workflows.map((w) => w.name)).toEqual([...S2P_STAGE_NAMES]);
    expect(workflows.map((w) => w.nodes.map((n) => n.code))).toEqual(codesByStage);
    for (const wf of workflows) {
      const result = validateStageWorkflow(wf);
      expect(result.stageErrors, wf.name).toEqual([]);
      expect(result.nodeErrors, wf.name).toEqual({});
    }
    const { stages } = workflowsToS2PStages(workflows);
    expect(stages.map((s) => s.steps.map((st) => st.code))).toEqual(codesByStage);
    expect(stages.flatMap((s) => s.steps).map((s) => s.jobTitle)).toEqual(ALL_S2P_STEPS.map((s) => s.jobTitle));
    expect(stages.flatMap((s) => s.steps).filter((s) => s.control).map((s) => s.code)).toEqual([
      ...S2P_CONTROL_STEP_CODES,
    ]);
  });

  it('stage workflow connectors and back arrows reference existing steps', () => {
    const codes = new Set(ALL_S2P_STEPS.map((s) => s.code));
    for (const wf of createDefaultS2PStageWorkflows()) {
      for (const c of wf.connectors) {
        expect(codes.has(c.sourceId), c.id).toBe(true);
        expect(codes.has(c.targetId), c.id).toBe(true);
      }
    }
  });

  it('the seeded version-0 graph holds the same 23 steps and has no validation errors', () => {
    const { nodes, edges } = createSeededV0Graph();
    const stepNodes = nodes.filter((n) => n.data.kind !== 'start' && n.data.kind !== 'end');
    expect(stepNodes.map((n) => n.data.stepNumber)).toEqual(codesByStage.flat());
    for (const n of stepNodes) {
      expect(n.data.stageIndex).toBe(Number(n.data.stepNumber.split('.')[0]));
    }
    const ids = new Set(nodes.map((n) => n.id));
    for (const e of edges) {
      expect(ids.has(e.source), e.id).toBe(true);
      expect(ids.has(e.target), e.id).toBe(true);
    }
    expect(validateWorkflowGraph(nodes, edges).errors).toEqual([]);
  });
});

describe('Saved workflow versions from browser storage', () => {
  const baseline = [{ version: 1, savedBy: 'Morgan Ellis', savedAt: 'x', stageIndex: 6, summary: 'x', workflows: createDefaultS2PStageWorkflows() }];

  it('accepts versions of the current process', () => {
    expect(savedVersionsMatchProcess(baseline)).toBe(true);
  });

  it('rejects a version that refers to a removed step or the old stage name', () => {
    const removedStep = JSON.parse(JSON.stringify(baseline));
    removedStep[0].workflows[4].nodes.push({ ...removedStep[0].workflows[4].nodes[0], id: '6.1-tc' });
    expect(savedVersionsMatchProcess(removedStep)).toBe(false);

    const oldName = JSON.parse(JSON.stringify(baseline));
    oldName[0].workflows[1].name = 'Source';
    expect(savedVersionsMatchProcess(oldName)).toBe(false);

    expect(savedVersionsMatchProcess([])).toBe(false);
    expect(savedVersionsMatchProcess({})).toBe(false);
    expect(savedVersionsMatchProcess([{ workflows: [] }])).toBe(false);
  });

  it('keeps steps an admin added in the editor', () => {
    const added = JSON.parse(JSON.stringify(baseline));
    added[0].workflows[5].nodes.push({ ...added[0].workflows[5].nodes[0], id: 'node-6-abc-xyz' });
    expect(savedVersionsMatchProcess(added)).toBe(true);
  });
});

describe('Digital employee profiles match the steps they perform', () => {
  const workers = DIGITAL_EMPLOYEES_ROSTER.filter((p) => p.department !== 'Oversight');
  const chipCode = (chip: string) => chip.replace(/^Source to Pay\s+/, '');

  it('every step chip names an existing step whose performer is that digital employee', () => {
    for (const profile of workers) {
      expect(profile.steps.length, profile.name).toBeGreaterThan(0);
      for (const chip of profile.steps) {
        const code = chipCode(chip);
        const s = ALL_S2P_STEPS.find((st) => st.code === code);
        expect(s, `${profile.name}: ${chip}`).toBeDefined();
        expect(s?.digitalEmployee, `${profile.name}: ${chip}`).toBe(profile.name);
      }
    }
  });

  it('every step performed by a digital employee appears on its profile', () => {
    for (const s of ALL_S2P_STEPS.filter((st) => st.digitalEmployee)) {
      const profile = workers.find((p) => p.name === s.digitalEmployee);
      expect(profile, `${s.code}: ${s.digitalEmployee}`).toBeDefined();
      expect(profile?.steps.map(chipCode), s.code).toContain(s.code);
    }
    for (const s of ALL_S2P_STEPS.filter((st) => st.actorKind === 'digital')) {
      expect(s.digitalEmployee, s.code).toBe(s.jobTitle);
    }
  });

  it('lists the steps the process analyst named (section 12, R5)', () => {
    const chips = Object.fromEntries(workers.map((p) => [p.name, p.steps.map(chipCode)]));
    expect(chips).toEqual({
      'Exceptions analyst': ['5.1', '5.2'],
      'Trade compliance analyst': ['5.4'],
      'Onboarding specialist': ['2.3', '2.5', '2.8', '2.9'],
      // rohan-digital-employees section 2.
      'Sourcing analyst': ['2.1', '2.6'],
      'Buying assistant': ['3.1', '3.2'],
      'Payments & close analyst': ['6.1', '6.4'],
      'Requisition assistant': ['1.1', '1.2'],
      'Receiving assistant': ['4.1'],
    });
  });
});

describe('Whole map arrows (analyst answers 13.1)', () => {
  const edges = s2pWholeMapEdges(S2P_STAGES);
  const solid = edges.filter((e) => e.kind !== 'back');
  const find = (from: string, to: string) => edges.find((e) => e.from === from && e.to === to);

  it('draws the main path, the stage 2 branch and its rejoin with their labels', () => {
    expect(find('1.3', '3.1')).toMatchObject({ kind: 'main', label: 'supplier and price already agreed' });
    expect(find('1.3', '2.1')).toMatchObject({ kind: 'branch', label: 'new supplier or new price' });
    expect(find('2.7', '3.1')).toMatchObject({ kind: 'branch', label: 'supplier active' });
    expect(find('2.7', '2.3')).toMatchObject({ kind: 'back', label: 'asked for documents' });
    for (const [a, b] of [['2.1', '2.2'], ['2.2', '2.3'], ['2.3', '2.4'], ['2.4', '2.5'], ['2.5', '2.6'], ['2.6', '2.7']]) {
      expect(find(a, b)).toBeDefined();
    }
  });

  it('can trace 1.3 to 3.1 without entering stage 2', () => {
    const outside = solid.filter((e) => !e.from.startsWith('2.') && !e.to.startsWith('2.'));
    const seen = new Set(['1.3']);
    const queue = ['1.3'];
    while (queue.length) {
      const cur = queue.shift()!;
      outside.filter((e) => e.from === cur && !seen.has(e.to)).forEach((e) => {
        seen.add(e.to);
        queue.push(e.to);
      });
    }
    expect(seen.has('3.1')).toBe(true);
  });

  it('has no arrow into or out of 2.8 and 2.9', () => {
    expect(edges.filter((e) => ['2.8', '2.9'].includes(e.from) || ['2.8', '2.9'].includes(e.to))).toEqual([]);
  });
});

describe('Step counts after the run (analyst answers 13.2)', () => {
  const step = (id: string) => ALL_S2P_STEPS.find((s) => s.id === id)!;

  it('uses the analyst wording', () => {
    expect(step('1.3').countAfterRun).toBe('9 approved today · 3 with budget owners');
    expect(step('2.4').countAfterRun).toBe('2 forms in progress · 1 complete');
    expect(step('2.5').countAfterRun).toBe('1 new supplier checked today · 0 hits');
    expect(step('2.8').countAfterRun).toBe('37 re-screened this week · 0 hits');
    expect(step('6.3').countAfterRun).toBe("Waiting for Friday's release");
    expect(step('6.4').countAfterRun).toBe('Reconciled to Mon 16 Nov');
  });

  it('shows no "matched today" figure', () => {
    for (const s of ALL_S2P_STEPS) {
      expect(s.countBeforeRun).not.toMatch(/matched today/i);
      expect(s.countAfterRun).not.toMatch(/matched today/i);
    }
    const line = s2pRunSummary();
    expect(line).not.toMatch(/matched today/i);
    expect(line).toContain(`08:20 batch of ${S2P_STORY.matchedInBatch0820} invoices`);
    expect(line).toContain('S2P-6107');
    expect(line).toContain(`${S2P_STORY.weeklyInvoices.touchless} of ${S2P_STORY.weeklyInvoices.total} matched without a person this week`);
  });
});

describe('held invoices follow the bank change case (QA)', () => {
  it('names 3 held while S2P-6109 is open, none once it is resolved', async () => {
    const { heldForBankChange } = await import('./cfoData');
    const { POST_CYCLE_CASES } = await import('./mockData');
    const { withHeldInvoices } = await import('./s2pFlowData');
    expect(heldForBankChange(POST_CYCLE_CASES)).toBe(3);
    const decided = POST_CYCLE_CASES.map((c) => (c.caseType === 'supplier-bank-change' ? { ...c, status: 'Resolved' as const } : c));
    expect(heldForBankChange(decided)).toBe(0);
    const pay = { id: '6.1', workings: 'x' };
    expect(withHeldInvoices(pay, 0).workings).toBe('Runs are weekly on Friday. No invoices are held.');
    expect(withHeldInvoices(pay, 3)).toBe(pay);
    expect(s2pRunSummary(0)).toContain('no invoices held');
  });
});
