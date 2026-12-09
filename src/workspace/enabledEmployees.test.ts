import { describe, expect, it } from 'vitest';
import { can } from '../access/can';
import { queueFor } from '../access/queue';
import { requestsFor } from '../access/requests';
import { NO_STOPS, requestStop } from '../access/stops';
import { initialPeopleAccessState } from '../components/people/usePeopleAccess';
import { emptyConnectors } from './connectors';
import { homeStages } from '../data/cfoData';
import { PEOPLE, POST_CYCLE_CASES, TOUR_TRACKS } from '../data/mockData';
import { createDefaultS2PStageWorkflows, type S2PWorkflowVersion } from '../data/s2pStageWorkflows';
import {
  catalogueEmployeeIds,
  catalogueLiveIds,
  isEnabledIn,
  notEnabledForLabel,
  PAUSED_WAS_DISABLED,
  WITHDRAWN_DISABLED,
} from '../data/setup/enablement';
import {
  approveMoveUpRefusal,
  decideAssignment,
  enableEmployee,
  isSetupTourAction,
  proposeAssignment,
  proposeMoveUpRefusal,
  proposeRefusal,
  SETUP_INITIAL,
  setupRecommendations,
  startSetup,
  workingAssignments,
  type SetupState,
} from '../data/setupData';
import { isSetupTourMove, runTourStepAction } from '../data/setupTourMoves';
import { getDigitalEmployeeProfile } from '../data/employeeRoster';
import type { OperationalCase } from '../types/console';
import {
  applyResumeDecision,
  disableAccess,
  disableEmployee,
  disablePreview,
  disablePreviewLines,
  disabledStepLabel,
  employeeRunRefusal,
  enableAccess,
  enableEmployeeInWorkspace,
  enableSwitchView,
  flowStepEnablementProblems,
  notRunningEmployeeNames,
  publishedStepsUsing,
  type EnablementState,
} from './enabledEmployees';
import { sampleSetupReplay } from './replay';
import { isEmployeeEnabled, loadWorkspaces, saveWorkspaces, type WorkspaceState } from './workspaceState';

// Access spec section 14.6 QA checks, one block each, plus the gates of 14.1 and the effects of 14.3.

const EXCEPTIONS = 'emp-match-assistant';
const ONBOARDING = 'emp-onboarding-assistant';
const SOURCING = 'emp-sourcing-analyst';
const AT = '2026-11-17T10:42';
const person = (id: string) => {
  const p = PEOPLE.find((x) => x.id === id);
  if (!p) throw new Error(id);
  return { id: p.id, name: p.name };
};
const MORGAN = person('morgan-ellis');
const versions: S2PWorkflowVersion[] = [
  { version: 1, savedBy: 'Morgan Ellis', savedAt: 'Tue 17 Nov · 08:00', stageIndex: 6, summary: 'Baseline', workflows: createDefaultS2PStageWorkflows() },
];
const sample = (): EnablementState => ({ setup: SETUP_INITIAL, cases: POST_CYCLE_CASES, stops: NO_STOPS, versions });

function okResult<T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> {
  if (!r.ok) throw new Error('why' in r ? String((r as { why?: string }).why) : 'refused');
  return r as Extract<T, { ok: true }>;
}

/** The new organisation run by the set-up tour up to, not including, the card that enables and proposes. */
function newOrgAtProposal(): SetupState {
  const track = TOUR_TRACKS.find((t) => t.id === 'new-organisation')!;
  let s = startSetup();
  for (const step of track.steps) {
    const a = step.action;
    if (!a || !(isSetupTourAction(a) || isSetupTourMove(a))) continue;
    if (a === 'setup-propose-tour-employee') return s;
    const r = runTourStepAction(s, a, step.personaId ?? track.personaId!);
    if (r.ok) s = r.next;
  }
  throw new Error('The tour has no proposal card');
}

describe('14.1 defaults: sample has its assigned ones enabled, a new organisation nothing', () => {
  it('the sample enables exactly the digital employees its replayed set-up assigned; the rest are not enabled', () => {
    const assigned = [...new Set(sampleSetupReplay().state.digital.assignments.filter((a) => a.status === 'approved').map((a) => a.employeeId))].sort();
    expect(catalogueLiveIds().sort()).toEqual(assigned);
    for (const id of catalogueEmployeeIds()) expect(isEmployeeEnabled({ setup: SETUP_INITIAL }, id), id).toBe(assigned.includes(id));
    expect(isEmployeeEnabled({ setup: SETUP_INITIAL }, SOURCING)).toBe(false);
  });

  it('a new organisation starts with nothing enabled; the replayed set-up enabled each one before proposing it', () => {
    const s = startSetup();
    for (const id of catalogueEmployeeIds()) expect(isEnabledIn(s, id)).toBe(false);
    const replay = sampleSetupReplay();
    for (const id of catalogueLiveIds()) expect(isEnabledIn(replay.state, id), id).toBe(true);
    const enableLines = replay.logs.filter((l) => / enabled the .+ for Norvik\. Reason: /.test(l.event));
    expect(enableLines).toHaveLength(3);
    // Enabled before proposed, every time.
    for (const id of catalogueLiveIds()) {
      const name = getDigitalEmployeeProfile(id)!.name;
      const enabledAt = replay.logs.findIndex((l) => l.event.includes(`enabled the ${name} for Norvik`));
      const proposedAt = replay.logs.findIndex((l) => l.event.includes(`proposed the ${name} for`));
      expect(enabledAt, name).toBeGreaterThanOrEqual(0);
      expect(enabledAt, name).toBeLessThan(proposedAt);
    }
  });

  it('a designed one cannot be enabled', () => {
    const r = enableEmployeeInWorkspace(sample(), MORGAN, SOURCING, 'Try it', AT);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.why).toBe('Designed, not live. It cannot be enabled until it is live.');
    expect(enableSwitchView(sample(), 'morgan-ellis', SOURCING).mayChange).toBe(false);
  });
});

describe('14.6: enable as Admin; every other persona is refused', () => {
  it('only the Admin holds agent.enable; Admin, CFO and Controller hold agent.disable', () => {
    for (const p of PEOPLE) {
      const enable = can({ id: p.id }, 'agent.enable');
      expect(enable.allowed, p.id).toBe(p.id === 'morgan-ellis');
      if (!enable.allowed) expect(enable.reason, p.id).not.toBe('');
      const disable = can({ id: p.id }, 'agent.disable', { employeeAssigned: true });
      expect(disable.allowed, p.id).toBe(['morgan-ellis', 'elena-marsh', 'claire-bennett'].includes(p.id));
    }
    // Not assigned anywhere: the Admin alone.
    expect(can({ id: 'claire-bennett' }, 'agent.disable', { employeeAssigned: false })).toEqual({
      allowed: false,
      reason: 'It is not assigned to any role, so only an Admin can disable it.',
    });
    expect(can({ id: 'ingrid-larsen' }, 'agent.enable').reason).toMatch(/An Auditor reads everything and changes nothing/);
  });

  it('in the new organisation the Admin enables with a reason; the sponsor cannot; nothing is assigned by enabling', () => {
    const s = newOrgAtProposal();
    expect(enableAccess(s, 'elena-marsh').allowed).toBe(false);
    const refused = enableEmployee(s, 'elena-marsh', EXCEPTIONS, 'Because');
    expect(refused.ok).toBe(false);
    expect(enableEmployee(s, 'morgan-ellis', EXCEPTIONS, '  ').ok).toBe(false);
    const enabled = okResult(enableEmployee(s, 'morgan-ellis', EXCEPTIONS, 'Recommended for AP lead'));
    expect(isEnabledIn(enabled.next, EXCEPTIONS)).toBe(true);
    expect(enabled.next.digital.assignments).toEqual(s.digital.assignments);
    expect(workingAssignments(enabled.next)).toHaveLength(0);
    expect(enabled.log.event).toMatch(/^Morgan Ellis \(Admin\) enabled the Exceptions analyst for Norvik\. Reason: Recommended for AP lead\./);
  });

  it('a person without the right sees the state read-only, with who can change it', () => {
    const view = enableSwitchView(sample(), 'david-patel', EXCEPTIONS);
    expect(view.on).toBe(true);
    expect(view.mayChange).toBe(false);
    expect(view.label).toBe('Enabled for Norvik');
    expect(view.line).toBe('On: can be used in flows and proposed for roles.');
    expect(view.readOnlyLine).toBe('Only an Admin can enable it. An Admin, the CFO or the Controller can disable it.');
    expect(enableSwitchView(sample(), 'sam-okafor', EXCEPTIONS).mayChange).toBe(false);
    expect(enableSwitchView(sample(), 'ingrid-larsen', EXCEPTIONS).mayChange).toBe(false);
    expect(enableSwitchView(sample(), 'elena-marsh', EXCEPTIONS).mayChange).toBe(true);
  });
});

describe('14.6: propose an assignment for a disabled one (refused with reason)', () => {
  it('stage 7 reads "Not enabled for Norvik"; Propose is refused until the Admin enables it, then works', () => {
    const s = newOrgAtProposal();
    const rec = setupRecommendations(s).find((r) => r.employeeId === EXCEPTIONS)!;
    expect(notEnabledForLabel()).toBe('Not enabled for Norvik');
    expect(proposeRefusal(s, 'morgan-ellis', rec)).toBe('The Exceptions analyst is not enabled for Norvik, so it cannot be proposed. An Admin enables it first.');
    const step = proposeAssignment(s, 'morgan-ellis', rec);
    expect(step.ok).toBe(false);
    const enabled = okResult(enableEmployee(s, 'morgan-ellis', EXCEPTIONS, 'Recommended'));
    expect(proposeRefusal(enabled.next, 'morgan-ellis', rec)).toBeNull();
  });

  it('a disabled one cannot be approved or moved up either (domain guards, not hidden buttons)', () => {
    const s = newOrgAtProposal();
    const enabled = okResult(enableEmployee(s, 'morgan-ellis', EXCEPTIONS, 'Recommended')).next;
    const rec = setupRecommendations(enabled).find((r) => r.employeeId === EXCEPTIONS)!;
    const proposed = okResult(proposeAssignment(enabled, 'morgan-ellis', rec)).next;
    const id = proposed.digital.assignments.at(-1)!.id;
    // Disabled while the proposal waits: forced here to check the guard behind the withdrawal.
    const forced: SetupState = { ...proposed, enabledEmployees: { ...proposed.enabledEmployees, [EXCEPTIONS]: { enabled: false, by: 'morgan-ellis', at: AT, reason: 'Test' } } };
    const approve = decideAssignment(forced, 'claire-bennett', id, 'approve', '');
    expect(!approve.ok && approve.reason).toBe('The Exceptions analyst is not enabled for Norvik, so it cannot be approved. An Admin enables it first.');
    const approved = okResult(decideAssignment(proposed, 'claire-bennett', id, 'approve', '')).next;
    const disabledAfter: SetupState = { ...approved, enabledEmployees: { ...approved.enabledEmployees, [EXCEPTIONS]: { enabled: false, by: 'morgan-ellis', at: AT, reason: 'Test' } } };
    expect(proposeMoveUpRefusal(disabledAfter, 'claire-bennett', id)).toBe('The Exceptions analyst is not enabled for Norvik, so it cannot be moved up. An Admin enables it first.');
    expect(workingAssignments(disabledAfter)).toHaveLength(0);
    expect(workingAssignments(approved)).toHaveLength(1);
    expect(approveMoveUpRefusal(disabledAfter, 'elena-marsh', 'MUP-none')).toBe('No such case.');
  });
});

describe('14.6: disable a live one with open work; the counts match the Inbox, the flow labels and the log', () => {
  const state = sample();
  const preview = disablePreview(state, EXCEPTIONS);
  const r = okResult(disableEmployee(state, MORGAN, EXCEPTIONS, { reason: 'Matching errors under review', confirmation: 'STOP', at: AT }));
  const after: EnablementState = { setup: r.setup, cases: r.cases, stops: r.stops, versions };

  it('the confirmation counts what will happen before it happens', () => {
    expect(preview.assigned).toBe(true);
    expect(preview.roleIds).toEqual(['ap-lead']);
    expect(preview.handedOver.map((c) => c.id)).toEqual(['S2P-6106']);
    expect(preview.steps.map((s) => s.code)).toEqual(['5.1', '5.2']);
    expect(preview.flows).toBe(1);
    expect(preview.proposalsWithdrawn).toBe(0);
    const lines = disablePreviewLines(preview);
    expect(lines).toContain('1 open case goes to AP lead as a request to carry out by hand.');
    expect(lines).toContain('2 steps in 1 flow now read "Digital employee disabled. Done by AP lead by hand.": 5.1, 5.2.');
  });

  it('refuses without a reason, without the typed word, and for a person without the right', () => {
    expect(disableEmployee(state, MORGAN, EXCEPTIONS, { reason: '', confirmation: 'STOP', at: AT })).toEqual({ ok: false, why: 'Give a reason to disable it.' });
    expect(disableEmployee(state, MORGAN, EXCEPTIONS, { reason: 'x', confirmation: 'stop it', at: AT })).toEqual({ ok: false, why: 'Type STOP to confirm.' });
    const david = disableEmployee(state, person('david-patel'), EXCEPTIONS, { reason: 'x', confirmation: 'STOP', at: AT });
    expect(david.ok).toBe(false);
    expect(disableAccess(SETUP_INITIAL, 'claire-bennett', EXCEPTIONS).allowed).toBe(true);
  });

  it('it stops at once, by the stop path with its cause; stop control cannot resume it', () => {
    expect(r.stops.employees).toContain(EXCEPTIONS);
    expect(r.stops.causes?.[EXCEPTIONS]).toBe('disabled for the organisation');
    const employee = { id: EXCEPTIONS, name: 'Exceptions analyst', process: 'source-to-pay' as const, runsUnderRoleId: 'ap-lead' as const };
    const resume = requestStop(r.stops, { id: 'morgan-ellis', name: 'Morgan Ellis' }, { level: 'employee', employee }, { on: false, reason: 'Back', confirmation: '', at: AT, id: 'x' });
    expect(resume.ok).toBe(false);
    expect(employeeRunRefusal(r.setup, EXCEPTIONS)).toBe('The Exceptions analyst is not enabled for Norvik, so it cannot be run. An Admin enables it first.');
  });

  it('the AP lead has the handover request in the Inbox badge; holders and owner get information; cases waiting for people stay', () => {
    const david = { id: 'david-patel' };
    const requests = requestsFor(david, r.cases, AT).filter((x) => x.caseId === 'S2P-6106' && x.toRoleId === 'ap-lead');
    expect(requests).toHaveLength(preview.handedOver.length);
    expect(requests[0].text).toMatch(/^Carry this out by hand: .+\. Exceptions analyst was disabled on Tue 17 Nov at 10:42\.$/);
    const davidInfo = queueFor(david, r.cases, AT).information.filter((c) => c.enablement?.kind === 'disabled-notice');
    expect(davidInfo).toHaveLength(1);
    expect(davidInfo[0].summary).toMatch(/Morgan Ellis \(Admin\) disabled the Exceptions analyst for Norvik at 10:42\. Reason: Matching errors under review\. 1 open case handed to AP lead, 2 steps in 1 flow now done by hand, 0 proposals withdrawn\./);
    const claireInfo = queueFor({ id: 'claire-bennett' }, r.cases, AT).information.filter((c) => c.enablement?.kind === 'disabled-notice');
    expect(claireInfo.length).toBeGreaterThanOrEqual(1);
    // Cases waiting for a person are untouched.
    for (const c of POST_CYCLE_CASES.filter((x) => x.status === 'Needs a person')) expect(r.cases.find((x) => x.id === c.id)).toEqual(c);
  });

  it('its published steps read "Done by AP lead by hand"; the flow itself is not edited', () => {
    const nodes = versions[0].workflows.flatMap((w) => w.nodes).filter((n) => ['5.1', '5.2'].includes(n.code));
    for (const n of nodes) expect(disabledStepLabel(r.setup, n)).toBe('Digital employee disabled. Done by AP lead by hand.');
    expect(disabledStepLabel(SETUP_INITIAL, nodes[0])).toBeNull();
    expect(publishedStepsUsing(versions, EXCEPTIONS)).toHaveLength(2);
  });

  it('one log line names the person and gives the counts', () => {
    expect(r.logs).toHaveLength(1);
    expect(r.logs[0].event).toBe(
      'Morgan Ellis (Admin) disabled Exceptions analyst for Norvik. Reason: Matching errors under review. 1 open case handed to AP lead, 2 steps in 1 flow now done by hand, 0 proposals withdrawn.',
    );
    expect(r.logs[0].actor).toBe('Morgan Ellis');
    expect(r.logs[0].event).not.toMatch(/morgan-ellis|emp-/);
    void after;
  });

  it('Home: a stage whose only digital employee is disabled reads "Manual today"; Invoice keeps the Trade compliance analyst', () => {
    const onboardingOff = okResult(disableEmployee(state, MORGAN, ONBOARDING, { reason: 'Review', confirmation: 'STOP', at: AT }));
    const names = notRunningEmployeeNames(onboardingOff.setup, catalogueEmployeeIds());
    expect(names).toContain('Onboarding specialist');
    const stages = homeStages(onboardingOff.cases, [], PEOPLE, names);
    expect(stages.find((s) => s.name === 'Source and onboard')?.chip).toBe('Manual today');
    const before = homeStages(POST_CYCLE_CASES, [], PEOPLE, []);
    expect(before.find((s) => s.name === 'Source and onboard')?.chip).not.toBe('Manual today');
    const invoice = homeStages(r.cases, [], PEOPLE, notRunningEmployeeNames(r.setup, catalogueEmployeeIds()));
    expect(invoice.find((s) => s.name === 'Invoice')?.chip).not.toBe('Manual today');
  });

  it('a waiting proposal about it is closed "Withdrawn, disabled" and leaves the Inbox', () => {
    const resumeLike: OperationalCase = {
      ...POST_CYCLE_CASES[0],
      id: 'S2P-9001',
      caseType: 'agent-move-up',
      status: 'Needs a person',
      needsDecision: true,
      enablement: { employeeId: EXCEPTIONS, kind: 'resume', roleId: 'ap-lead', assignmentId: 'ASG-0001' },
    };
    const withProposal: EnablementState = { ...state, cases: [...POST_CYCLE_CASES, resumeLike] };
    expect(disablePreview(withProposal, EXCEPTIONS).proposalsWithdrawn).toBe(1);
    const d = okResult(disableEmployee(withProposal, MORGAN, EXCEPTIONS, { reason: 'x', confirmation: 'STOP', at: AT }));
    const closed = d.cases.find((c) => c.id === 'S2P-9001')!;
    expect(closed.closedOutcome).toBe(WITHDRAWN_DISABLED);
    expect(closed.status).toBe('Resolved');
    expect(d.logs[0].event).toMatch(/1 proposal withdrawn\.$/);
  });
});

describe('14.6: enable it again; nothing runs until the role owner approves', () => {
  const off = okResult(disableEmployee(sample(), MORGAN, EXCEPTIONS, { reason: 'Review', confirmation: 'STOP', at: AT }));
  const on = okResult(enableEmployeeInWorkspace({ setup: off.setup, cases: off.cases, stops: off.stops, versions }, MORGAN, EXCEPTIONS, 'Review done', '2026-11-17T11:30'));

  it('enabled again, its assignment reads "Paused, was disabled", it still does not run, and the stop stays', () => {
    expect(isEnabledIn(on.setup, EXCEPTIONS)).toBe(true);
    expect(employeeRunRefusal(on.setup, EXCEPTIONS)).toMatch(new RegExp(`^${PAUSED_WAS_DISABLED}\\.`));
    expect(on.stops.employees).toContain(EXCEPTIONS);
    expect(enableSwitchView({ setup: on.setup, cases: on.cases, stops: on.stops, versions }, 'morgan-ellis', EXCEPTIONS).stateLine).toMatch(/^Paused, was disabled · resuming is with the owner of AP lead/);
    expect(notRunningEmployeeNames(on.setup, [EXCEPTIONS])).toEqual(['Exceptions analyst']);
  });

  it('each resume is an agent-assignment case in the owner\'s Inbox; the Admin cannot decide it; approval returns it in proposes only', () => {
    const resume = on.cases.find((c) => c.enablement?.kind === 'resume')!;
    expect(resume.caseType).toBe('agent-assignment');
    expect(resume.title).toBe('Resume the Exceptions analyst under AP lead in "proposes only"?');
    expect(queueFor({ id: 'claire-bennett' }, on.cases, '2026-11-17T11:31').toDecide.map((c) => c.id)).toContain(resume.id);
    expect(queueFor({ id: 'morgan-ellis' }, on.cases, '2026-11-17T11:31').toDecide.map((c) => c.id)).not.toContain(resume.id);
    // A rejection changes nothing.
    expect(applyResumeDecision({ setup: on.setup, stops: on.stops }, resume, 'claire-bennett', false).stops).toBe(on.stops);
    const resumed = applyResumeDecision({ setup: on.setup, stops: on.stops }, resume, 'claire-bennett', true);
    expect(employeeRunRefusal(resumed.setup, EXCEPTIONS)).toBeNull();
    expect(resumed.stops.employees).not.toContain(EXCEPTIONS);
    expect(resumed.stops.causes?.[EXCEPTIONS]).toBeUndefined();
    expect(enableSwitchView({ setup: resumed.setup, cases: on.cases, stops: resumed.stops, versions }, 'morgan-ellis', EXCEPTIONS).stateLine).toBe('Resumed in "proposes only"');
  });

  it('the enable log names the person and the resume case', () => {
    expect(on.logs[0].event).toMatch(/^Morgan Ellis \(Admin\) enabled the Exceptions analyst for Norvik\. Reason: Review done\. Nothing is assigned or runs until a role owner approves; 1 former assignment stays paused\. 1 resume case raised for the role owner: S2P-\d+\.$/);
  });
});

describe('14.4 (for the flow editor): a step whose digital employee is disabled or unassigned is a thing to fix', () => {
  it('names the step and the reason', () => {
    const workflows = createDefaultS2PStageWorkflows();
    expect(flowStepEnablementProblems(SETUP_INITIAL, workflows)).toEqual([]);
    const off = okResult(disableEmployee(sample(), MORGAN, EXCEPTIONS, { reason: 'x', confirmation: 'STOP', at: AT }));
    const problems = flowStepEnablementProblems(off.setup, workflows);
    expect(problems.map((p) => p.message)).toEqual([
      'Step 5.1 uses the Exceptions analyst, which is not enabled.',
      'Step 5.2 uses the Exceptions analyst, which is not enabled.',
    ]);
    const newOrg = { ...startSetup(), enabledEmployees: { [EXCEPTIONS]: { enabled: true, by: 'morgan-ellis', at: AT, reason: 'x' } } };
    expect(flowStepEnablementProblems(newOrg, workflows).find((p) => p.code === '5.1')?.message).toBe(
      'Step 5.1 uses the Exceptions analyst, which is not assigned to a role. Propose the assignment first.',
    );
  });

  it('flow permissions: every role views, the Admin edits and proposes, an owner approves and the proposer never does', () => {
    for (const p of PEOPLE) expect(can({ id: p.id }, 'flow.view').allowed, p.id).toBe(true);
    for (const p of PEOPLE) expect(can({ id: p.id }, 'flow.edit').allowed, p.id).toBe(p.id === 'morgan-ellis');
    expect(can({ id: 'morgan-ellis' }, 'flow.publish.propose').allowed).toBe(true);
    expect(can({ id: 'claire-bennett' }, 'flow.publish.propose').allowed).toBe(false);
    const change = { roleId: 'ap-lead' as const, raisedByPersonId: 'morgan-ellis', raisedByRoleIds: ['admin' as const] };
    expect(can({ id: 'claire-bennett' }, 'flow.publish.approve', change).allowed).toBe(true);
    expect(can({ id: 'morgan-ellis' }, 'flow.publish.approve', change).allowed).toBe(false);
    expect(can({ id: 'claire-bennett' }, 'flow.publish.approve', { ...change, raisedByPersonId: 'claire-bennett' }).reason).toBe(
      'You proposed this change, so another person must approve it.',
    );
  });
});

describe('14.6: one enable in the new organisation leaves the sample unchanged', () => {
  it('each workspace keeps its own record, in its own storage key', () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
    const base = (setup: SetupState): WorkspaceState => ({
      cases: [],
      inboxDecisions: [],
      proposalDecisions: [],
      businessDay: 1,
      cycleRan: false,
      stops: NO_STOPS,
      currentUser: PEOPLE[0],
      now: AT,
      setup,
      people: initialPeopleAccessState(),
      peopleChangeRows: [],
      leftPersonIds: [],
      policy: { versions: [], limitsChangedCount: 0 },
      connectors: emptyConnectors(),
    });
    const s = newOrgAtProposal();
    const newOrg = okResult(enableEmployee(s, 'morgan-ellis', EXCEPTIONS, 'Recommended')).next;
    saveWorkspaces(storage, { activeWorkspaceId: 'new-org', workspaces: { sample: base(SETUP_INITIAL), 'new-org': null } }, base(newOrg));
    expect([...store.keys()].sort()).toEqual(['wc_new-org_state_v1', 'wc_sample_active_workspace_v1', 'wc_sample_state_v1']);
    const loaded = loadWorkspaces(storage);
    expect(isEmployeeEnabled(loaded.active!, EXCEPTIONS)).toBe(true);
    expect(isEmployeeEnabled(loaded.active!, ONBOARDING)).toBe(false);
    const sampleHeld = loaded.store.workspaces.sample!;
    expect(sampleHeld.setup.enabledEmployees).toEqual(SETUP_INITIAL.enabledEmployees);
    expect(isEmployeeEnabled({ setup: SETUP_INITIAL }, ONBOARDING)).toBe(true);
  });

  it('a state saved before section 14 is given its workspace\'s defaults on load', () => {
    const store = new Map<string, string>();
    const { enabledEmployees: _drop, ...old } = SETUP_INITIAL;
    void _drop;
    store.set('wc_sample_active_workspace_v1', 'sample');
    store.set('wc_sample_state_v1', JSON.stringify({ cases: [], inboxDecisions: [], proposalDecisions: [], businessDay: 1, cycleRan: false, stops: NO_STOPS, currentUser: PEOPLE[0], now: AT, setup: old, people: { assignments: [] }, peopleChangeRows: [], leftPersonIds: [], policy: { versions: [], limitsChangedCount: 0 } }));
    const loaded = loadWorkspaces({ getItem: (k) => store.get(k) ?? null, setItem: () => undefined, removeItem: () => undefined });
    expect(loaded.active && isEmployeeEnabled(loaded.active, EXCEPTIONS)).toBe(true);
  });
});
