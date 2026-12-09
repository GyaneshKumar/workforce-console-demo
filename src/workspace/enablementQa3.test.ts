import { describe, expect, it } from 'vitest';
import { NO_STOPS } from '../access/stops';
import { decidesCell, stateCell } from '../utils/casesList';
import { caseScreenState } from '../utils/caseView';
import { buildS2PSixMoves } from '../components/CfoHomeView';
import { homeStages, s2pStepCounts } from '../data/cfoData';
import { modeView } from '../data/digitalEmployeeSteps';
import { PEOPLE, POST_CYCLE_CASES } from '../data/mockData';
import { ALL_S2P_STEPS } from '../data/s2pFlowData';
import { createDefaultS2PStageWorkflows, nodeToS2PStep, type S2PWorkflowVersion } from '../data/s2pStageWorkflows';
import { catalogueEmployeeIds } from '../data/setup/enablement';
import { SETUP_INITIAL, startSetup } from '../data/setupData';
import { dayZeroView, enabledForOrganisationLine } from '../domain/orgMode';
import {
  applyResumeDecision,
  disableEmployee,
  disabledStepLabel,
  employeeRunStates,
  enableEmployeeInWorkspace,
  enableSwitchView,
  withEnablementStep,
  workspaceMode,
  type EnablementState,
} from './enabledEmployees';
import { sampleSetupReplay } from './replay';

// QA round 3 on enable and disable (Noor): Home's counts, the published flow's labels, the mode
// after a resume, and information items in Cases.

const EXCEPTIONS = 'emp-match-assistant';
const ONBOARDING = 'emp-onboarding-assistant';
const AT = '2026-11-17T10:42';
const MORGAN = { id: 'morgan-ellis', name: 'Morgan Ellis' };
const versions: S2PWorkflowVersion[] = [
  { version: 1, savedBy: 'Morgan Ellis', savedAt: 'Tue 17 Nov · 08:00', stageIndex: 6, summary: 'Baseline', workflows: createDefaultS2PStageWorkflows() },
];
const sample = (): EnablementState => ({ setup: SETUP_INITIAL, cases: POST_CYCLE_CASES, stops: NO_STOPS, versions });

function ok<T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> {
  if (!r.ok) throw new Error('refused');
  return r as Extract<T, { ok: true }>;
}

const off = ok(disableEmployee(sample(), MORGAN, EXCEPTIONS, { reason: 'Matching rules under review', confirmation: 'STOP', at: AT }));
const offState: EnablementState = { setup: off.setup, cases: off.cases, stops: off.stops, versions };
const on = ok(enableEmployeeInWorkspace(offState, MORGAN, EXCEPTIONS, 'Review done', '2026-11-17T11:30'));
const resumeCase = on.cases.find((c) => c.enablement?.kind === 'resume')!;
const resumed = applyResumeDecision({ setup: on.setup, stops: on.stops }, resumeCase, 'claire-bennett', true);

const invoiceNodes = (setup: typeof SETUP_INITIAL) =>
  createDefaultS2PStageWorkflows()
    .find((w) => w.stageIndex === 5)!
    .nodes.map((n) => withEnablementStep(setup, n));

describe('QA 1: Home counts and stage chips follow one source', () => {
  it('before: the header counts every live step, as the strip does', () => {
    const counts = s2pStepCounts(POST_CYCLE_CASES, employeeRunStates(SETUP_INITIAL, catalogueEmployeeIds()));
    expect(counts.total).toBe(ALL_S2P_STEPS.length);
    expect(counts.live).toBe(ALL_S2P_STEPS.filter((s) => s.live).length);
    expect(counts.notRunningLine).toBeNull();
  });

  it('after disabling the Exceptions analyst: two fewer live steps, and Home says which and who does them', () => {
    const states = employeeRunStates(off.setup, catalogueEmployeeIds());
    const counts = s2pStepCounts(off.cases, states);
    expect(counts.live).toBe(ALL_S2P_STEPS.filter((s) => s.live).length - 2);
    expect(counts.notRunningLine).toBe('Exceptions analyst disabled: 5.1, 5.2 done by AP lead by hand');
    const invoice = buildS2PSixMoves(false, true, off.cases, states).find((m) => m.name === 'Invoice')!;
    expect(invoice.status).toBe('5.4 live · week active');
    expect(invoice.notRunning).toEqual(['Exceptions analyst disabled · 5.1, 5.2 by hand']);
    const cfo = homeStages(off.cases, [], PEOPLE, states).find((s) => s.name === 'Invoice')!;
    expect(cfo.notRunning).toEqual(['Exceptions analyst disabled · 5.1, 5.2 by hand']);
  });

  it('a stage whose only digital employee is disabled reads "Manual today" with the chip naming it', () => {
    const r = ok(disableEmployee(sample(), MORGAN, ONBOARDING, { reason: 'Review', confirmation: 'STOP', at: AT }));
    const states = employeeRunStates(r.setup, catalogueEmployeeIds());
    const stage2 = buildS2PSixMoves(false, true, r.cases, states).find((m) => m.stageNumber === 2)!;
    expect(stage2.status).toBe('Manual today');
    expect(stage2.live).toBe(false);
    expect(stage2.notRunning[0]).toMatch(/^Onboarding specialist disabled · 2\.3, 2\.5, 2\.8, 2\.9 by hand$/);
  });

  it('enabled again and waiting for the resume: still not counted live, and it says "paused, was disabled"', () => {
    const counts = s2pStepCounts(on.cases, employeeRunStates(on.setup, catalogueEmployeeIds()));
    expect(counts.notRunningLine).toBe('Exceptions analyst paused, was disabled: 5.1, 5.2 done by AP lead by hand');
  });

  it('after the resume is approved: counted live again, and Invoice reads with no disabled chip', () => {
    const states = employeeRunStates(resumed.setup, catalogueEmployeeIds());
    const counts = s2pStepCounts(on.cases, states);
    expect(counts.live).toBe(ALL_S2P_STEPS.filter((s) => s.live).length);
    expect(counts.notRunningLine).toBeNull();
    expect(buildS2PSixMoves(false, true, on.cases, states).find((m) => m.name === 'Invoice')!.notRunning).toEqual([]);
  });
});

describe('QA 2: the published flow shows "Digital employee disabled. Done by AP lead by hand." until the resume is approved', () => {
  it('By stage (flow nodes), the step panel and the whole map (steps) all carry the line', () => {
    const nodes = invoiceNodes(off.setup);
    for (const code of ['5.1', '5.2']) {
      const n = nodes.find((x) => x.code === code)!;
      expect(n.disabledLine, code).toBe('Digital employee disabled. Done by AP lead by hand.');
      expect(n.disabledChip).toBe('Disabled');
      // The step panel reads the node through nodeToS2PStep.
      const step = nodeToS2PStep(n, []);
      expect(step.disabledLine).toBe('Digital employee disabled. Done by AP lead by hand.');
      expect(step.secondaryRole).toBe('Digital employee disabled. Done by AP lead by hand.');
    }
    // 5.4 is the Trade compliance analyst's: unchanged.
    expect(nodes.find((x) => x.code === '5.4')!.disabledLine).toBeUndefined();
    const wholeMapStep = withEnablementStep(off.setup, ALL_S2P_STEPS.find((s) => s.code === '5.1')!);
    expect(wholeMapStep.disabledLine).toBe('Digital employee disabled. Done by AP lead by hand.');
    expect(disabledStepLabel(off.setup, { performedBy: 'Digital employee', digitalEmployee: 'Exceptions analyst' })).toBe('Digital employee disabled. Done by AP lead by hand.');
  });

  it('enabled again: still done by hand (paused) until the owner approves; back to normal after', () => {
    const paused = invoiceNodes(on.setup).find((x) => x.code === '5.1')!;
    expect(paused.disabledChip).toBe('Paused');
    expect(paused.disabledLine).toBe('Paused, was disabled. Done by AP lead by hand until its owner approves resuming it.');
    const back = invoiceNodes(resumed.setup).find((x) => x.code === '5.1')!;
    expect(back.disabledLine).toBeUndefined();
    expect(back.live).toBe(true);
    expect(back.secondaryRole).toBe('Digital employee · proposes only');
  });

  it('in the untouched sample nothing changes', () => {
    const n = invoiceNodes(SETUP_INITIAL).find((x) => x.code === '5.1')!;
    expect(n.disabledLine).toBeUndefined();
    expect(n.secondaryRole ?? '').not.toMatch(/proposes only/);
  });
});

describe('QA 3: after a resume the mode is "proposes only" everywhere, from one selector', () => {
  it('workspaceMode: acts within limits before; proposes only after the resume', () => {
    expect(workspaceMode(SETUP_INITIAL, EXCEPTIONS, { mode: 'acts-within-limits' }).mode).toBe('acts-within-limits');
    const after = workspaceMode(resumed.setup, EXCEPTIONS, { mode: 'acts-within-limits', actsWithinLimitsFor: ['three-way-match'] });
    expect(after).toEqual({ mode: 'proposes-only' });
    const v = modeView(EXCEPTIONS, after.mode, after.actsWithinLimitsFor);
    expect(v.chip).toBe('Proposes only');
    expect(v.line).not.toMatch(/Runs its steps itself/);
  });

  it('the card says "Resumed in proposes only" beside a mode that agrees with it', () => {
    const view = enableSwitchView({ setup: resumed.setup, cases: on.cases, stops: resumed.stops, versions }, 'morgan-ellis', EXCEPTIONS);
    expect(view.stateLine).toBe('Resumed in "proposes only"');
    expect(workspaceMode(resumed.setup, EXCEPTIONS, { mode: 'acts-within-limits' }).mode).toBe('proposes-only');
  });

  it('Home and the flow read the same: the stage strip counts it live in proposes only', () => {
    const states = employeeRunStates(resumed.setup, catalogueEmployeeIds());
    expect(states).toEqual([{ name: 'Exceptions analyst', running: true, proposesOnly: true }]);
  });

  it('in a set-up the resumed assignment is the record: proposes only until a move-up is approved on it again', () => {
    const replay = sampleSetupReplay().state;
    const a = replay.digital.assignments.find((x) => x.employeeId === EXCEPTIONS && x.status === 'approved')!;
    const paused = [{ assignmentId: a.id, roleId: a.roleId, resumeCaseId: a.id }];
    const record = { enabled: true, by: 'morgan-ellis', at: AT, reason: 'x', paused };
    const resumedBare = { ...a, moveUp: null, actsWithinLimitsFor: undefined };
    const noMoveUp = { enabledEmployees: { [EXCEPTIONS]: record }, digital: { ...replay.digital, assignments: [resumedBare] } };
    expect(workspaceMode(noMoveUp, EXCEPTIONS, { mode: 'acts-within-limits' }).mode).toBe('proposes-only');
    expect(a.moveUp?.status).toBe('approved');
    const movedUp = { enabledEmployees: { [EXCEPTIONS]: record }, digital: { ...replay.digital, assignments: [a] } };
    expect(workspaceMode(movedUp, EXCEPTIONS, { mode: 'acts-within-limits' })).toEqual({ mode: 'acts-within-limits', actsWithinLimitsFor: a.actsWithinLimitsFor });
  });
});

describe('QA 4: information items are not cases to decide', () => {
  const notices = off.cases.filter((c) => c.enablement?.kind === 'disabled-notice');

  it('the one notice, S2P-6110, reads "For your information" with nobody deciding, never "In progress" or "Controller"', () => {
    expect(notices).toHaveLength(1);
    for (const c of notices) {
      expect(caseScreenState(c).text).toBe('For your information');
      expect(caseScreenState(c).state).toBe('Resolved');
      const viewer = { id: 'david-patel' };
      expect(stateCell(c, viewer, PEOPLE).label).toBe('For your information');
      expect(decidesCell(c, viewer, PEOPLE).role).toBe('Nobody: for your information only');
      expect(decidesCell(c, viewer, PEOPLE).role).not.toBe('Controller');
    }
  });
});

describe('QA 5 and 8: wording', () => {
  it('the sample switch reads "Enabled since Tue 9 Jun", with one full stop after the reason', () => {
    const v = enableSwitchView(sample(), 'morgan-ellis', EXCEPTIONS);
    expect(v.lastChange).toMatch(/^Enabled since Tue 9 Jun · by Morgan Ellis \(Admin\) at 15:50\. Reason: .+[^.]\.$/);
    expect(v.switchName).toBe('Enabled for Norvik, Exceptions analyst');
  });

  it('a new organisation says plainly that nothing is enabled', () => {
    expect(enabledForOrganisationLine(startSetup())).toMatch(/^Nothing is enabled for Norvik yet\./);
    expect(dayZeroView('s2p-employees', startSetup(), 'morgan-ellis').enabledLine).toMatch(/^Nothing is enabled for Norvik yet\./);
    expect(dayZeroView('inbox', startSetup(), 'morgan-ellis').enabledLine).toBeUndefined();
  });
});

import { queueFor } from '../access/queue';
import { applyLiveAccess, resetLiveAccess, seededAssignments } from '../access/liveAccess';

describe('QA noor2 item 2: the disabled notice and the hand-over request after a resume', () => {
  it('one notice per person: the Admin, the AP lead holder and the Controller (owner) each see it once', () => {
    const notices = off.cases.filter((c) => c.enablement?.kind === 'disabled-notice');
    expect(notices.map((c) => c.id)).toEqual(['S2P-6110']);
    for (const id of ['morgan-ellis', 'david-patel', 'claire-bennett']) {
      const seen = queueFor({ id }, off.cases, AT).information.filter((c) => c.enablement?.kind === 'disabled-notice');
      expect(seen.map((c) => c.id), id).toEqual(['S2P-6110']);
    }
    expect(notices[0].summary).toMatch(/^Morgan Ellis \(Admin\) disabled the Exceptions analyst for Norvik at 10:42\. Reason: Matching rules under review\./);
  });

  it('a person who holds both the role it ran under and its owner role sees the notice once', () => {
    const seeded = seededAssignments();
    const controller = seeded.find((a) => a.roleId === 'controller')!;
    expect(seeded.some((a) => a.personId === 'david-patel' && a.roleId === 'ap-lead')).toBe(true);
    applyLiveAccess([...seeded, { ...controller, personId: 'david-patel' }], []);
    try {
      const seen = queueFor({ id: 'david-patel' }, off.cases, AT).information.filter((c) => c.enablement?.kind === 'disabled-notice');
      expect(seen).toHaveLength(1);
    } finally {
      resetLiveAccess();
    }
  });

  it('the hand-over request says when it was disabled, which stays true after it is enabled and resumed', () => {
    const text = (cases: typeof off.cases) => cases.find((c) => c.id === 'S2P-6106')!.requests!.find((r) => r.carryOutFor === EXCEPTIONS)!.text;
    expect(text(off.cases)).toMatch(/\. Exceptions analyst was disabled on Tue 17 Nov at 10:42\.$/);
    expect(text(on.cases)).toBe(text(off.cases));
    expect(text(on.cases)).not.toMatch(/is disabled/);
    expect(resumed.stops.employees).not.toContain(EXCEPTIONS);
  });
});
