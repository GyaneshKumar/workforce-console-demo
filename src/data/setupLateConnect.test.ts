import { enabledForTest } from './setup/enablement.testkit';
import { describe, expect, it } from 'vitest';
import { TOUR_TRACKS } from './mockData';
import {
  catalogueIdNamed,
  connectedSystemIds,
  decideAssignment,
  decideLateConnection,
  decideLateConnectionRefusal,
  isSetupTourAction,
  lateConnectionRefusal,
  notReadyHelp,
  notReadyLine,
  proposeAssignment,
  proposeLateConnection,
  roleMapStages,
  setupRecommendations,
  setupRoleHolderIds,
  setupStanding,
  startSetup,
  workingAssignments,
  workspaceEmployeeState,
  workspaceLiveEmployeeIds,
  connectableSystem,
  NOT_READY_CONNECT_LATER,
  READY_WHEN_CONNECTED,
  systemsLeftOut,
  type ConnectableSystemId,
  type SetupState,
} from './setupData';
import { isSetupTourMove, runTourStepAction, tourActionDone } from './setupTourMoves';
import { connectSystems, MORGAN } from './setup/setupStory.testkit';
import { welcomeView } from './setup/welcome';
import { firstDayView } from '../domain/orgMode';
import { setupCasesFor, setupInboxFor } from '../domain/setupInbox';
import { sampleSetupReplay } from '../workspace/replay';
import { emptyConnectors, sampleConnectors, setupConnectorId, withSetupConnectors } from '../workspace/connectors';

const track = TOUR_TRACKS.find((t) => t.id === 'new-organisation')!;
const TRADE = 'emp-trade-compliance-analyst';
const CUSTOMS: ConnectableSystemId = 'customs-broker-feed';
const FEED = connectableSystem(CUSTOMS);

/** QA's run: stage 3 by hand with the customs broker feed left out, then the tour's Next to the end. */
function walk(leaveOut: ConnectableSystemId[], stopAfter?: string): SetupState {
  let s = startSetup();
  for (const step of track.steps) {
    if (!step.action || !(isSetupTourAction(step.action) || isSetupTourMove(step.action))) continue;
    const who = step.personaId ?? track.personaId;
    if (step.action === 'setup-test-erp') s = connectSystems(s, leaveOut);
    else {
      const r = runTourStepAction(s, step.action, who);
      if (r.ok) s = r.next;
      else if (!tourActionDone(s, step.action, who)) throw new Error(`${step.stepNumber} ${step.action}: ${r.reason}`);
    }
    if (stopAfter && step.action === stopAfter) break;
  }
  return s;
}

function ok(step: ReturnType<typeof proposeLateConnection>): SetupState {
  if (!step.ok) throw new Error(step.reason);
  return step.next;
}

const end = walk([CUSTOMS]);
const approver = () => FEED.system.approverRoleId!;

describe('QA connectors-fix2 item 1: every page-level selector reads the workspace, never the roster', () => {
  // A new organisation where only the Exceptions analyst is assigned.
  const exceptions = catalogueIdNamed('Exceptions analyst')!;
  const only: SetupState = { ...end, digital: { ...end.digital, assignments: end.digital.assignments.filter((a) => a.employeeId === exceptions) } };

  it('the fixture has exactly the Exceptions analyst assigned', () => {
    expect(workingAssignments(only).map((a) => a.employeeId)).toEqual([exceptions]);
  });

  it('role map: no other digital employee reads live', () => {
    const names = [...new Set(roleMapStages().flatMap((s) => s.digitalEmployees.map((d) => d.name)))];
    const live = names.filter((n) => {
      const id = catalogueIdNamed(n);
      return id ? workspaceEmployeeState(only, id).live : false;
    });
    expect(live).toEqual(['Exceptions analyst']);
    expect(workspaceEmployeeState(only, TRADE)).toEqual({ live: false, label: 'Ready when a system is connected: Customs broker feed' });
    const onboarding = catalogueIdNamed('Onboarding specialist')!;
    expect(workspaceEmployeeState(only, onboarding).live).toBe(false);
  });

  it('Organisation standing, first day pages and the welcome page count the same one', () => {
    expect(workspaceLiveEmployeeIds(only)).toEqual([exceptions]);
    expect(setupStanding(only).digitalEmployeesRunning).toBe(1);
    for (const page of ['home', 'supervisor', 's2p-employees'] as const) {
      const v = firstDayView(page, only, MORGAN);
      expect(v.employees.filter((e) => e.live).map((e) => e.id), page).toEqual([exceptions]);
    }
    for (const a of only.accounts) {
      const w = welcomeView(only, a.personId);
      const stops = w.can.includes('Stop a digital employee that works under your role');
      const holdsAp = setupRoleHolderIds(only, 'ap-lead').includes(a.personId);
      if (stops) expect(holdsAp, a.personId).toBe(true);
    }
  });

  it('before go-live an assigned digital employee is assigned, not live', () => {
    const signed = { ...only, goLive: { ...only.goLive, carriedOutById: null } } as SetupState;
    expect(workspaceEmployeeState(signed, exceptions).live).toBe(false);
    expect(setupStanding(signed).digitalEmployeesRunning).toBe(0);
  });
});

describe('QA connectors-fix2 item 2: connect a left-out system later, through approval', () => {
  it('the hint names the control once stage 3 is sent', () => {
    expect(notReadyHelp(end, TRADE)).toContain(NOT_READY_CONNECT_LATER);
  });

  it('only the Admin raises it, and it goes to the system approver, in Inbox and Cases', () => {
    expect(lateConnectionRefusal(end, setupRoleHolderIds(end, approver())[0], CUSTOMS)).toMatch(/Only the Admin/);
    expect(lateConnectionRefusal(end, MORGAN, 'erp')).toMatch(/is connected/);
    const bad = proposeLateConnection(end, MORGAN, CUSTOMS, { ...FEED.example, account: 'WRONG' }, 'read-only');
    expect(bad.ok).toBe(false);
    const step = proposeLateConnection(end, MORGAN, CUSTOMS, FEED.example, 'read-only');
    expect(step.ok && step.log.event).toMatch(/Customs broker feed.*for approval \(SYS-0101\)/);
    const sent = ok(step);
    expect(connectedSystemIds(sent)).not.toContain(CUSTOMS);
    const deciderId = setupRoleHolderIds(sent, approver())[0];
    expect(deciderId).toBeTruthy();
    expect(setupInboxFor(sent, deciderId).map((i) => i.id)).toContain('SYS-0101');
    expect(setupInboxFor(sent, MORGAN).map((i) => i.id)).not.toContain('SYS-0101');
    expect(setupCasesFor(sent, deciderId).map((c) => c.id)).toContain('SYS-0101');
    expect(decideLateConnectionRefusal(sent, MORGAN, 'SYS-0101')).toMatch(/Only the/);
    expect(lateConnectionRefusal(sent, MORGAN, CUSTOMS)).toMatch(/SYS-0101 is waiting/);
    expect(notReadyHelp(sent, TRADE)).toMatch(/sent for approval as SYS-0101/);
  });

  it('approved: connected here, readiness flips, nothing is assigned, then the owner assigns it and it is live', () => {
    const sent = ok(proposeLateConnection(end, MORGAN, CUSTOMS, FEED.example, 'read-only'));
    const deciderId = setupRoleHolderIds(sent, approver())[0];
    const approved = ok(decideLateConnection(sent, deciderId, 'SYS-0101', 'approved'));
    expect(connectedSystemIds(approved)).toContain(CUSTOMS);
    expect(notReadyLine(approved, TRADE)).toBeNull();
    expect(setupRecommendations(approved).find((r) => r.employeeId === TRADE)?.group).toBe('ready');
    expect(workingAssignments(approved).map((a) => a.employeeId)).not.toContain(TRADE);
    expect(workspaceEmployeeState(approved, TRADE)).toEqual({ live: false, label: 'Not assigned' });
    expect(setupCasesFor(approved, deciderId).find((c) => c.id === 'SYS-0101')).toBeTruthy();
    expect(withSetupConnectors(emptyConnectors(), approved).systems.map((c) => c.id)).toContain(setupConnectorId(CUSTOMS));

    const rec = setupRecommendations(approved).find((r) => r.employeeId === TRADE)!;
    const proposed = proposeAssignment(enabledForTest(approved), MORGAN, { employeeId: TRADE, roleId: rec.roleId });
    if (!proposed.ok) throw new Error(proposed.reason);
    const c = proposed.next.digital.assignments[proposed.next.digital.assignments.length - 1];
    const owners = proposed.next.accounts.map((a) => a.personId).filter((p) => decideAssignment(proposed.next, p, c.id, 'approve', '').ok);
    expect(owners.length).toBeGreaterThan(0);
    const assigned = decideAssignment(proposed.next, owners[0], c.id, 'approve', '');
    if (!assigned.ok) throw new Error(assigned.reason);
    expect(workspaceEmployeeState(assigned.next, TRADE).live).toBe(true);
    expect(workspaceLiveEmployeeIds(assigned.next)).toContain(TRADE);
  });

  it('declined needs a reason and leaves it not connected', () => {
    const sent = ok(proposeLateConnection(end, MORGAN, CUSTOMS, FEED.example, 'read-only'));
    const deciderId = setupRoleHolderIds(sent, approver())[0];
    expect(decideLateConnection(sent, deciderId, 'SYS-0101', 'declined', '').ok).toBe(false);
    const declined = ok(decideLateConnection(sent, deciderId, 'SYS-0101', 'declined', 'Broker contract not signed'));
    expect(connectedSystemIds(declined)).not.toContain(CUSTOMS);
    expect(lateConnectionRefusal(declined, MORGAN, CUSTOMS)).toBeNull();
  });

  it('works during set-up right after stage 3 is sent (before the approval), and not before it is sent', () => {
    const sentStage = walk([CUSTOMS], 'setup-test-erp');
    expect(sentStage.stage).toBe(2);
    expect(lateConnectionRefusal(sentStage, MORGAN, CUSTOMS)).toBeNull();
    const unsent: SetupState = { ...sentStage, systems: { ...sentStage.systems, sentIds: null } };
    expect(lateConnectionRefusal(unsent, MORGAN, CUSTOMS)).toMatch(/before it is sent/);
    const sent = ok(proposeLateConnection(sentStage, MORGAN, CUSTOMS, FEED.example, 'read-only'));
    const approved = ok(decideLateConnection(sent, setupRoleHolderIds(sent, approver())[0], 'SYS-0101', 'approved'));
    expect(connectedSystemIds(approved)).toEqual(['customs-broker-feed']);
  });

  it('the other workspace is untouched', () => {
    const sampleBefore = connectedSystemIds(sampleSetupReplay().state);
    const connectorsBefore = sampleConnectors().systems.map((c) => c.id);
    const sent = ok(proposeLateConnection(end, MORGAN, CUSTOMS, FEED.example, 'read-only'));
    ok(decideLateConnection(sent, setupRoleHolderIds(sent, approver())[0], 'SYS-0101', 'approved'));
    expect(connectedSystemIds(sampleSetupReplay().state)).toEqual(sampleBefore);
    expect(sampleConnectors().systems.map((c) => c.id)).toEqual(connectorsBefore);
    expect(end.systems.late).toBeUndefined();
    expect(connectedSystemIds(startSetup())).toEqual([]);
  });
});

describe('Iris 9 Dec point 7: "Systems left out at set-up"', () => {
  it('nothing left out: no rows, so the section is hidden', () => {
    expect(systemsLeftOut(walk([]))).toEqual([]);
  });

  it('left out: one row with why; it stays while the proposal waits; approved, it leaves and readiness is recomputed', () => {
    const rows = systemsLeftOut(end);
    expect(rows.map((r) => r.id)).toEqual([CUSTOMS]);
    expect(rows[0].reason.length).toBeGreaterThan(0);
    expect(notReadyLine(end, TRADE)).toBe(`${READY_WHEN_CONNECTED}: ${FEED.system.name}`);

    const sent = ok(proposeLateConnection(end, MORGAN, CUSTOMS, FEED.example, 'read-only'));
    expect(systemsLeftOut(sent).map((r) => r.id)).toEqual([CUSTOMS]);
    expect(notReadyLine(sent, TRADE)).not.toBeNull();

    const deciderId = setupRoleHolderIds(sent, approver())[0];
    const declined = ok(decideLateConnection(sent, deciderId, 'SYS-0101', 'declined', 'Not this quarter'));
    expect(systemsLeftOut(declined).map((r) => r.id)).toEqual([CUSTOMS]);
    expect(lateConnectionRefusal(declined, MORGAN, CUSTOMS)).toBeNull();

    const approved = ok(decideLateConnection(sent, deciderId, 'SYS-0101', 'approved'));
    expect(systemsLeftOut(approved)).toEqual([]);
    expect(connectedSystemIds(approved)).toContain(CUSTOMS);
    expect(notReadyLine(approved, TRADE)).toBeNull();
  });

  it('the not-ready hint points at the section by its new name', () => {
    expect(NOT_READY_CONNECT_LATER).toBe('Propose connecting it in Systems, under "Systems left out at set-up".');
  });
});
