import { enabledForTest } from './setup/enablement.testkit';
import { describe, expect, it } from 'vitest';
import { TOUR_TRACKS } from './mockData';
import {
  acceptGap,
  agreeOpeningSnapshot,
  approveErpAccess,
  approvePolicy,
  approveScreening,
  byHandCandidates,
  carryOutGoLive,
  decideAccessRequest,
  decideAssignment,
  isSetupTourAction,
  reviewPolicy,
  runDryRun,
  runStopTest,
  setGroupKeep,
  setupRoleHolders,
  signGoLive,
  proposeHolderByHand,
  startSetup,
  approveMapping,
  approveAccessRequestRefusal,
  declineRecommendation,
  firstDayCaseRecords,
  firstDayCases,
  firstDayDecisionsFor,
  firstCycleSummary,
  firstCycleFigures,
  exceptionsChecked,
  lateRecommendations,
  proposeAssignment,
  runFirstCycle,
  setupLogDay,
  type SetupState,
  type SetupStep,
} from './setupData';
import { isSetupTourMove, runTourStepAction } from './setupTourMoves';
import { openSetupInboxItems, setupWhyLine, type SetupInboxItem } from '../domain/setupInbox';
import { firstDayView } from '../domain/orgMode';
import { firstDayInboxFor } from '../domain/firstDayInbox';
import { welcomePerson } from './setup/welcome';
import { findSetupInboxItem } from '../domain/setupInbox';
import { PEOPLE } from './mockData';
import { casesInView } from '../utils/casesInView';
import { setFirstDayClock, demoNow } from '../utils/demoClock';
import { requestsFor } from '../access/requests';
import {
  acceptGapRefusal,
  goLiveChecks,
  setupAccessPerson,
  setupExceptionHoldings,
  setupHolds,
  setupRoleGapLines,
  sponsorHoldsTopByContract,
  policyChainBlock,
} from './setupData';
import { ROLES } from './access/roles';
import type { RoleId } from '../types/access';

// PR 17 item 1 and Kiran section 13: a role left without a holder at stage 2 never leaves set-up
// on a step nobody can perform. For each deciding group left out in turn, set-up is driven to
// go-live: the tour's own moves, and where a move cannot be made, whatever the Inbox asks of
// whoever it names.

const track = TOUR_TRACKS.find((t) => t.id === 'new-organisation')!;
const MORGAN = 'morgan-ellis';

const held = (s: SetupState): RoleId[] => ROLES.filter((r) => setupRoleHolders(s, r.id).length > 0).map((r) => r.id);

/** When true, the Admin never proposes a holder by hand: the run stops at the stated block. */
let noHand = false;
/** The stage from which the Admin proposes a holder by hand (QA Run A: 7, at go-live). */
let handFromStage = 0;

/** The decision the Inbox item asks for, made by the first person it names. */
function actOn(s: SetupState, item: SetupInboxItem): SetupStep | null {
  const p = item.deciderIds[0];
  if (!p) return null;
  switch (item.kind) {
    case 'role-mapping':
      return approveMapping(s, p);
    case 'system-access':
      return approveErpAccess(s, p);
    case 'data-report':
      return agreeOpeningSnapshot(s, p);
    case 'policy':
      return s.policy.reviewedById ? approvePolicy(s, p) : reviewPolicy(s, p);
    case 'people':
      return item.roleId ? decideAccessRequest(s, item.id, p, 'approve', '') : null;
    case 'agent-assignment':
      return item.inboxKind === 'decision' ? decideAssignment(s, p, item.id, 'approve', '') : null;
    case 'screening':
      return approveScreening(s, p);
    case 'gap':
      return item.roleId ? acceptGap(s, p, item.roleId, 'Accepted for the test') : null;
    case 'dry-run':
      return runDryRun(s, p);
    case 'stop-test':
      return runStopTest(s, p);
    case 'go-live':
      return signGoLive(s, p, null);
    case 'carry-out':
      return carryOutGoLive(s, p);
    case 'role-gap': {
      // Kiran 14.7: when the policy stage stops for this role, the Admin fills it then, not at go-live.
      if (noHand || (s.stage < handFromStage && policyChainBlock(s)?.roleId !== item.roleId)) return null;
      if (!item.roleId || s.people.requests[item.roleId]?.status === 'waiting') return null;
      // The first person read from the kept groups whose request its owner can approve (no conflict).
      for (const c of byHandCandidates(s)) {
        if (!c.personId || c.personId === 'elena-marsh' || c.personId === MORGAN) continue;
        const r = proposeHolderByHand(s, p, item.roleId, [c.key]);
        const roleId = item.roleId;
        if (r.ok && approveAccessRequestRefusal(r.next, openSetupInboxItems(r.next).find((x) => x.kind === 'people' && x.roleId === roleId)?.deciderIds[0] ?? '', roleId) === null) return r;
      }
      return null;
    }
    default:
      return null;
  }
}

/** At go-live, a recommendation whose role got a holder late: "Propose it" or "Not now" (QA PR17 tessa5). */
type LatePath = 'propose' | 'not-now' | null;
function lateMove(s: SetupState, path: Exclude<LatePath, null>): SetupStep | null {
  const rec = lateRecommendations(s).find((r) => !s.digital.assignments.some((a) => a.employeeId === r.employeeId && a.status === 'waiting'));
  if (!rec) return null;
  const step =
    path === 'not-now'
      ? declineRecommendation(s, MORGAN, rec, 'Exceptions are checked in the ERP by the AP team for now')
      : proposeAssignment(enabledForTest(s), MORGAN, { employeeId: rec.employeeId, roleId: rec.roleId });
  if (step.ok) lateSeen.push({ state: s, step });
  return step;
}
const lateSeen: { state: SetupState; step: Extract<SetupStep, { ok: true }> }[] = [];

function checkInvariants(s: SetupState, label: string) {
  const roles = held(s);
  for (const item of openSetupInboxItems(s)) {
    if (item.inboxKind === 'information') continue;
    // No step that nobody can perform.
    expect(item.deciderIds.length, `${label}: ${item.id} ${item.question}`).toBeGreaterThan(0);
    // route() never sends a set-up decision to a role nobody holds.
    if (item.record && s.stage >= 2) {
      const to = item.record.escalatedToRoleId ?? item.record.decidingRoleId;
      expect(to && roles.includes(to), `${label}: ${item.id} goes to ${to}`).toBe(true);
    }
  }
}

function driveToGoLive(leaveOut: string, late: LatePath = null): { state: SetupState; log: string[]; firstDay: SetupState | null } {
  let s = startSetup();
  let firstDay: SetupState | null = null;
  // QA Run A: with a late path, the holder is proposed by hand only at go-live (stage 8).
  handFromStage = late ? 7 : 0;
  const log: string[] = [];
  const apply = (r: SetupStep | null) => {
    if (r?.ok) {
      s = r.next;
      if (s.goLive.firstCycleRan && !s.goLive.monthEndPassed && !firstDay) firstDay = s;
      log.push(r.log.event, ...(r.more ?? []).map((m) => m.event));
      return true;
    }
    return false;
  };
  for (const step of track.steps) {
    if (!step.action || !(isSetupTourAction(step.action) || isSetupTourMove(step.action))) continue;
    if (s.stage === 1) s = setGroupKeep(s, leaveOut, false);
    if (late) apply(lateMove(s, late));
    if (apply(runTourStepAction(s, step.action, step.personaId ?? track.personaId))) {
      checkInvariants(s, `${leaveOut} after ${step.action}`);
      continue;
    }
    // The tour's persona cannot act: do what the Inbox asks, until nothing more can be done, then retry.
    for (let i = 0; i < 40; i += 1) {
      const items = openSetupInboxItems(s).filter((x) => x.inboxKind !== 'information');
      if (!items.some((x) => apply(actOn(s, x)))) break;
      checkInvariants(s, `${leaveOut} while unblocking ${step.action}`);
      if (late) apply(lateMove(s, late));
    }
    apply(runTourStepAction(s, step.action, step.personaId ?? track.personaId));
    if (s.goLive.carriedOutById) break;
  }
  for (let i = 0; i < 40 && !s.goLive.carriedOutById; i += 1) {
    if (late) apply(lateMove(s, late));
    const items = openSetupInboxItems(s).filter((x) => x.inboxKind !== 'information');
    if (!items.some((x) => apply(actOn(s, x)))) {
      if (process.env.DBG) for (const x of items) { const r = actOn(s, x); console.log(x.id, r && !r.ok ? r.reason : r); }
      break;
    }
    checkInvariants(s, `${leaveOut} at the end`);
  }
  handFromStage = 0;
  return { state: s, log, firstDay };
}

describe('a role left without a holder at stage 2 (PR 17 item 1, Kiran section 13)', () => {
  for (const group of ['SG-Finance-CFO', 'SG-Finance-Controllers', 'SG-AP-Leads']) {
    it(`without ${group}, set-up reaches go-live with no step nobody can perform`, () => {
      const { state, log } = driveToGoLive(group);
      expect(state.goLive.carriedOutById, `stage ${state.stage}; open: ${openSetupInboxItems(state).map((i) => `${i.id} ${i.question} [${i.deciderIds}]`).join('; ')}`).toBeTruthy();
      if (group === 'SG-Finance-CFO') expect(log.some((e) => e.includes('holds the CFO role as an exception. Reason: Named in the contract'))).toBe(true);
      else expect(log.some((e) => /REQ-GAP-[a-z-]+ closed/.test(e))).toBe(true);
    });
  }

  it('without SG-Finance-Controllers, the ERP approval goes to the sponsor and says so', () => {
    let s = startSetup();
    for (const step of track.steps) {
      if (!step.action || !(isSetupTourAction(step.action) || isSetupTourMove(step.action))) continue;
      if (s.stage === 1) s = setGroupKeep(s, 'SG-Finance-Controllers', false);
      const r = runTourStepAction(s, step.action, step.personaId ?? track.personaId);
      if (r.ok) s = r.next;
      if (step.action === 'setup-test-erp') break;
    }
    const erp = openSetupInboxItems(s).find((i) => i.id === 'SYS-0001');
    expect(erp?.deciderIds).toEqual(['elena-marsh']);
    expect(erp?.record?.noHolderLine).toBe('The Controller role has no holder, so this goes to the sponsor, Elena Marsh.');
    const gap = openSetupInboxItems(s).find((i) => i.id === 'REQ-GAP-controller');
    expect(gap?.deciderIds).toEqual([MORGAN]);
    expect(gap?.why).toContain('Propose a holder by hand');
  });

  // QA PR 17 no-holder items 1 to 4: labels, sentences and stage 8 states.
  it('without SG-Finance-CFO, the sponsor holds CFO as an exception, named in the contract, labelled after go-live', () => {
    const { state } = driveToGoLive('SG-Finance-CFO');
    expect(state.goLive.carriedOutById).toBeTruthy();
    expect(sponsorHoldsTopByContract(state)).toBe(true);
    const ex = setupExceptionHoldings(state);
    expect(ex).toEqual([expect.objectContaining({ roleId: 'cfo', personId: 'elena-marsh', reason: 'Named in the contract', approvedById: null })]);
    expect(setupAccessPerson(state, 'elena-marsh').borrowedAssignments?.find((a) => a.roleId === 'cfo')?.source).toBe('exception');
    const elena = firstDayView('directory', state, MORGAN).people.find((x) => x.id === 'elena-marsh');
    expect(elena?.line).toContain('exception, CFO: Named in the contract');
  });

  it('without SG-Finance-Controllers, a holder proposed by hand is an exception approved by the CFO, and labelled', () => {
    const { state, log } = driveToGoLive('SG-Finance-Controllers');
    // The log line of a routed-up decision says why it came to this person, with their real roles.
    const erp = log.find((e) => e.startsWith('Connections approved by'));
    expect(erp).toContain('Connections approved by Elena Marsh (CFO)');
    expect(erp).toContain('The Controller role has no holder, so it came to Elena Marsh as the sponsor (CFO)');
    expect(log.some((e) => /Elena Marsh \([^)]*Controller/.test(e) && !e.includes('holds'))).toBe(false);
    const ex = setupExceptionHoldings(state).find((x) => x.roleId === 'controller');
    expect(ex?.reason).toMatch(/^Proposed by hand by Morgan Ellis: no kept group gives anyone the Controller role$/);
    expect(ex?.approvedById).toBe('elena-marsh');
    expect(ex?.line).toContain('Approved by Elena Marsh');
    const holder = firstDayView('directory', state, MORGAN).people.find((x) => x.name === ex?.name);
    expect(holder?.line).toContain('exception, Controller: Proposed by hand by Morgan Ellis');
  });

  it('a case routed up says why it came to this person, never "You hold <role>" for a role they lack', () => {
    for (const group of ['SG-Finance-CFO', 'SG-Finance-Controllers', 'SG-AP-Leads']) {
      let s = startSetup();
      for (const step of track.steps) {
        if (!step.action || !(isSetupTourAction(step.action) || isSetupTourMove(step.action))) continue;
        if (s.stage === 1) s = setGroupKeep(s, group, false);
        const r = runTourStepAction(s, step.action, step.personaId ?? track.personaId);
        if (r.ok) s = r.next;
        for (const item of openSetupInboxItems(s)) {
          const line = setupWhyLine(item);
          const m = /^You hold ([A-Za-z ]+?), /.exec(line);
          if (!m) continue;
          const role = ROLES.find((r) => r.name === m[1]);
          for (const p of item.deciderIds) if (role && p !== MORGAN) expect(setupHolds(s, p, role.id), `${group} ${item.id}: ${line} (${p})`).toBe(true);
        }
      }
    }
    let s = startSetup();
    for (const step of track.steps) {
      if (!step.action || !(isSetupTourAction(step.action) || isSetupTourMove(step.action))) continue;
      if (s.stage === 1) s = setGroupKeep(s, 'SG-Finance-Controllers', false);
      const r = runTourStepAction(s, step.action, step.personaId ?? track.personaId);
      if (r.ok) s = r.next;
      if (step.action === 'setup-test-erp') break;
    }
    expect(setupWhyLine(openSetupInboxItems(s).find((i) => i.id === 'SYS-0001')!)).toBe('The Controller role has no holder, so this comes to you as the sponsor (CFO).');
  });

  for (const [group, roleId, must] of [
    ['SG-AP-Leads', 'ap-lead', 'Must be filled: the AP lead is the only role that decides Invoice cases.'],
  ] as const) {
    it(`without ${group} and no hand proposal, stage 8 says "Must be filled" with the request that fills it; filling it by hand unblocks go-live`, () => {
      noHand = true;
      let blocked: SetupState;
      try {
        blocked = driveToGoLive(group).state;
      } finally {
        noHand = false;
      }
      expect(blocked.goLive.carriedOutById).toBeFalsy();
      expect(acceptGapRefusal(blocked, 'elena-marsh', roleId)).toBe(must);
      const roles = goLiveChecks(blocked, null).find((c) => c.id === 'roles');
      expect(roles?.status).toBe('open');
      expect(roles?.detail).toContain('Must be filled before go-live');
      expect(roles?.detail).not.toMatch(/accepts the gap/);
      const fill = openSetupInboxItems(blocked).find((i) => i.id === `REQ-GAP-${roleId}`);
      expect(fill?.deciderIds).toEqual([MORGAN]);
      // Every open step names someone who can act.
      for (const item of openSetupInboxItems(blocked)) if (item.inboxKind !== 'information') expect(item.deciderIds.length, item.id).toBeGreaterThan(0);
      // Filling it by hand: the Admin proposes, the owner (or the role above) approves, and the run goes live.
      const { state } = driveToGoLive(group);
      expect(state.goLive.carriedOutById).toBeTruthy();
      expect(setupExceptionHoldings(state).some((x) => x.roleId === roleId)).toBe(true);
    });
  }

  // Kiran 14.7: without a Controller the policy's review and approval would both fall to Elena
  // Marsh, so the run stops at stage 5 with "Must be filled" and the request that fills it.
  it('without SG-Finance-Controllers and no hand proposal, stage 5 stops with "Must be filled"; filling it by hand unblocks go-live', () => {
    noHand = true;
    let blocked: SetupState;
    try {
      blocked = driveToGoLive('SG-Finance-Controllers').state;
    } finally {
      noHand = false;
    }
    expect(blocked.stage).toBe(4);
    expect(blocked.policy.loadedById).toBe(MORGAN);
    expect(blocked.policy.reviewedById).toBeNull();
    expect(policyChainBlock(blocked)?.line).toBe('Policy needs a reviewer and a different approver. Nobody holds Controller.');
    expect(openSetupInboxItems(blocked).some((i) => i.kind === 'policy')).toBe(false);
    const fill = openSetupInboxItems(blocked).find((i) => i.id === 'REQ-GAP-controller');
    expect(fill?.deciderIds).toEqual([MORGAN]);
    expect(fill?.stageId).toBe('process-and-policy');
    expect(fill?.why).toMatch(/^Policy needs a reviewer and a different approver\. Nobody holds Controller\. /);
    for (const item of openSetupInboxItems(blocked)) if (item.inboxKind !== 'information') expect(item.deciderIds.length, item.id).toBeGreaterThan(0);
    const { state } = driveToGoLive('SG-Finance-Controllers');
    expect(state.goLive.carriedOutById).toBeTruthy();
    expect(setupExceptionHoldings(state).some((x) => x.roleId === 'controller')).toBe(true);
    expect(state.policy.reviewedById).not.toBe(state.policy.approvedById);
  });

  it('stage 2 never tells the Admin to accept a gap that must be filled', () => {
    for (const [group, name] of [['SG-Finance-Controllers', 'Controller'], ['SG-AP-Leads', 'AP lead']] as const) {
      let s = startSetup();
      for (const step of track.steps) {
        if (!step.action || !(isSetupTourAction(step.action) || isSetupTourMove(step.action))) continue;
        if (s.stage === 1) s = setGroupKeep(s, group, false);
        if (step.action === 'setup-send-mapping' || s.stage > 1) break;
        const r = runTourStepAction(s, step.action, step.personaId ?? track.personaId);
        if (r.ok) s = r.next;
      }
      const line = setupRoleGapLines(s).find((l) => l.startsWith(name));
      // Kiran 14.7: the Controller must be filled from stage 5, where it reviews the policy.
      expect(line, group).toContain(name === 'Controller' ? 'must be filled by stage 5, Process and policy' : 'must be filled before go-live');
      expect(line).not.toContain('accept the gap');
    }
  });

  it('the hand-holder picker offers employees from the kept groups only, no supplier contacts', () => {
    const { state } = driveToGoLive('SG-AP-Leads');
    const people = byHandCandidates(state);
    expect(people.length).toBeGreaterThan(0);
    expect(people.some((p) => /Supplier contact/.test(p.jobTitle))).toBe(false);
  });
});

// QA PR17 tessa5 item 1: on the first day, the Inbox badge, the headline count and the rows listed
// come from one selector, for every confirmed person, and every listed row opens.
describe('the first day Inbox: badge, headline and list agree (QA PR17 tessa5)', () => {
  const runs: [string, string | null, LatePath][] = [
    ['default', null, null],
    ['without SG-Finance-CFO', 'SG-Finance-CFO', null],
    ['without SG-Finance-Controllers', 'SG-Finance-Controllers', null],
    ['without SG-AP-Leads, "Propose it"', 'SG-AP-Leads', 'propose'],
    ['without SG-AP-Leads, "Not now"', 'SG-AP-Leads', 'not-now'],
  ];
  for (const [label, group, late] of runs) {
    it(`${label}: every confirmed person's count equals the rows listed, and every row opens`, () => {
      const run = driveToGoLive(group ?? 'none', late);
      expect(run.state.goLive.carriedOutById, label).toBeTruthy();
      const cycle = run.firstDay || run.state.goLive.firstCycleRan ? null : runFirstCycle(run.state);
      if (cycle && !cycle.ok) throw new Error(`${label}: ${cycle.reason}`);
      const s = run.firstDay ?? (cycle ? cycle.next : run.state);
      expect(s.goLive.firstCycleRan, label).toBe(true);
      expect(s.goLive.monthEndPassed, label).toBeFalsy();
      setFirstDayClock(true);
      const now = demoNow();
      // As the App lists them on the first day (casesInView with the first day's ids).
      const cases = casesInView(firstDayCaseRecords(s), firstDayCaseRecords(s).map((c) => c.id));
      const confirmed = s.accounts.map((a) => a.personId);
      expect(confirmed).toContain(MORGAN);
      for (const id of confirmed) {
        const person = PEOPLE.find((p) => p.id === id);
        if (!person) continue;
        const inbox = firstDayInboxFor(s, person, cases, now);
        expect(inbox.count, `${label} ${id}`).toBe(inbox.rows.length);
        expect(inbox.count, `${label} ${id}`).toBe(inbox.firstDay.length + inbox.otherDecisions.length + inbox.requests.length + inbox.setup.length);
        for (const row of inbox.rows) {
          const opens = row.part === 'setup' ? findSetupInboxItem(s, row.opens) !== undefined : cases.some((c) => c.id === row.opens);
          expect(opens, `${label} ${id}: ${row.id} opens ${row.opens}`).toBe(true);
        }
      }
      // The sample organisation's role-gap request ("Budget owner has no holder") is not this organisation's: never counted.
      const morgan = PEOPLE.find((p) => p.id === MORGAN)!;
      expect(requestsFor(morgan, cases, now).some((r) => r.gapRoleId)).toBe(true);
      expect(firstDayInboxFor(s, morgan, cases, now).rows.some((r) => r.id.startsWith('REQ-GAP-') && !findSetupInboxItem(s, r.id))).toBe(false);
      // Rohan 14.1 and 14.2: per person, in this workspace's roles, the first-day Inbox lists exactly
      // the first-cycle cases that person decides (Cases "needs your decision"), and the totals add up.
      for (const id of confirmed) {
        const inbox = firstDayInboxFor(s, welcomePerson(s, id), cases, now);
        expect(inbox.firstDay.map((c) => c.id).sort(), `${label} ${id}`).toEqual(firstDayDecisionsFor(s, id).map((c) => c.id).sort());
        expect(inbox.count, `${label} ${id}`).toBe(inbox.rows.length);
      }
      const summary = firstCycleSummary(s);
      expect(summary.matched.count + summary.waiting.count + summary.raised.count + (summary.notMatched?.count ?? 0), label).toBe(41);
      expect(summary.matched.amount + summary.waiting.amount + summary.raised.amount + (summary.notMatched?.amount ?? 0), label).toBe(146_810);
      if (exceptionsChecked(s)) {
        expect(firstDayCases(s).map((c) => c.id), label).toEqual(['S2P-0001', 'S2P-0002', 'S2P-0003', 'S2P-0004', 'S2P-0005']);
        expect(summary.line).toBe('41 invoices read · 33 matched, waiting for one confirmation · 4 waiting for a receipt · 4 raised one by one');
      } else {
        // 14.2: no case; one request to the owner of the AP lead role, the Admin informed.
        expect(firstDayCases(s), label).toEqual([]);
        // 14.3 points 1 and 2: the 8 by group; the ERP matched the 33, no digital employee is credited.
        expect(summary.notMatchedLine).toBe("33 invoices matched in the ERP. 8 need attention and stay in the AP team's worklist in the ERP, as before: 4 wait for a receipt, 2 did not match, 1 is a likely duplicate and 1 has no purchase order. No digital employee is assigned to check them.");
        expect(summary.line).toBe("33 matched in the ERP · 8 in the AP team's ERP worklist · no digital employee assigned");
        expect(summary.exceptions).toBe('Manual today');
        expect([summary.touchless, summary.touchlessNote]).toEqual(['–', 'No digital employee assigned']);
        const without = firstCycleFigures(s).find((f) => f.label === 'Matched without a person');
        expect([without?.value, without?.note]).toEqual(['–', 'No digital employee assigned']);
        expect(firstCycleFigures(s).some((f) => f.label === 'Matched')).toBe(false);
        const open = openSetupInboxItems(s).filter((i) => i.kind === 'no-exceptions-check');
        expect(open.map((i) => i.inboxKind).sort(), label).toEqual(['information', 'request']);
        const request = open.find((i) => i.inboxKind === 'request')!;
        expect(request.question).toBe('No digital employee checks invoice exceptions. Assign one?');
        expect(request.deciderIds.every((id) => setupHolds(s, id, request.waitsOnRoleId ?? 'controller')), label).toBe(true);
        expect(request.deciderIds.length, label).toBeGreaterThan(0);
        for (const id of request.deciderIds) expect(firstDayInboxFor(s, welcomePerson(s, id), cases, now).rows.map((r) => r.id)).toContain(request.id);
        expect(open.find((i) => i.inboxKind === 'information')!.deciderIds).toContain(MORGAN);
      }
      if (late === 'not-now') expect(s.digital.declined.length).toBeGreaterThan(0);
      if (late === 'propose') expect(s.digital.assignments.length).toBeGreaterThan(0);
    });
  }

  it('QA PR17 tessa5 item 2: "Not now" and a late proposal at go-live take the set-up clock when written', () => {
    for (const late of ['not-now', 'propose'] as const) {
      lateSeen.length = 0;
      driveToGoLive('SG-AP-Leads', late);
      expect(lateSeen.length, late).toBeGreaterThan(0);
      for (const { state, step } of lateSeen) {
        expect(state.stage, late).toBe(7);
        expect(setupLogDay(state)).toBe('Wed 10 Jun');
        expect(step.log.timestamp.startsWith('Wed 10 Jun '), `${late}: ${step.log.timestamp}`).toBe(true);
        if (late === 'propose') {
          const a = step.next.digital.assignments.at(-1)!;
          expect(a.proposedDay).toBe('Wed 10 Jun');
          expect(openSetupInboxItems(step.next).find((i) => i.id === a.id)?.sentLine).toContain('Wed 10 Jun');
        }
      }
    }
  });
});
