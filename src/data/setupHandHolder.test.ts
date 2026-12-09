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
  firstDayDecidingRoleId,
  firstCycleSummary,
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
  enableEmployee,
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


// QA PR18 no-holder blocker: a holder approved by hand is a full holder everywhere at once.
const track = TOUR_TRACKS.find((t) => t.id === 'new-organisation')!;
const MORGAN = 'morgan-ellis';

const held = (s: SetupState): RoleId[] => ROLES.filter((r) => setupRoleHolders(s, r.id).length > 0).map((r) => r.id);

/** When true, the Admin never proposes a holder by hand: the run stops at the stated block. */
let noHand = false;
/** The directory key of the person the Admin proposes by hand. */
let handKey = '';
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
        if (c.key !== handKey) continue;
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


import { setupSignInIds, setupRoleHolderIds as holderIds } from './setupData';

describe('a holder approved by hand is a full holder everywhere (QA PR18 blocker)', () => {
  for (const [group, roleId, key, name] of [
    ['SG-Finance-Controllers', 'controller', 'grace-lindqvist', 'Grace Lindqvist'],
    ['SG-AP-Leads', 'ap-lead', 'marta-nowak', 'Marta Nowak'],
  ] as const) {
    it(`without ${group}, ${name} filled by hand (Controller: when the policy stage stops; AP lead: at go-live) signs, switches in, owns the first-day cases`, () => {
      handKey = key;
      const run = driveToGoLive(group, 'propose');
      handKey = '';
      const s0 = run.state;
      expect(holderIds(s0, roleId), `${group}`).toContain(key);
      expect(setupSignInIds(s0)).toContain(key);
      expect(s0.goLive.carriedOutById, `open: ${openSetupInboxItems(s0).map((i) => `${i.id} ${i.question} [${i.deciderIds}]`).join('; ')}`).toBeTruthy();
      if (roleId === 'controller') expect(s0.goLive.controllerSignedById).toBe(key);
      expect(goLiveChecks(s0, null).find((c) => c.id === 'roles')?.detail ?? '').not.toContain('No holder');
      const cycle = run.firstDay ? null : runFirstCycle(s0);
      const s = run.firstDay ?? (cycle && cycle.ok ? cycle.next : s0);
      expect(s.goLive.firstCycleRan).toBe(true);
      const mine = firstDayDecisionsFor(s, key);
      expect(mine.length, 'first-day cases for the hand-filled holder').toBeGreaterThan(0);
      const p = welcomePerson(s, key);
      expect(setupAccessPerson(s, key).borrowedAssignments?.some((a) => a.roleId === roleId)).toBe(true);
      setFirstDayClock(true);
      const cases = casesInView(firstDayCaseRecords(s), firstDayCaseRecords(s).map((c) => c.id));
      const inbox = firstDayInboxFor(s, p, cases, demoNow());
      expect(inbox.firstDay.map((c) => c.id).sort()).toEqual(mine.map((c) => c.id).sort());
      for (const c of firstDayCases(s)) {
        // Every first-day case the role decides is this person's to decide.
        if (firstDayDecidingRoleId(s, c.id) === roleId) expect(mine.map((m) => m.id), c.id).toContain(c.id);
      }
      expect(run.log.join('\n')).toContain(name);
      expect(run.log.join('\n')).not.toMatch(new RegExp(`\\b${key}\\b`));
    });
  }
});

import { PROPOSE_ADMIN_ONLY, proposeRefusal, setupRecommendations, digitalRowState } from './setupData';

describe('a set-aside digital employee can be proposed after go-live (QA PR18 item 2)', () => {
  it('"Not now" at go-live, then on the first day the Admin proposes it, the owner approves, the request closes', () => {
    handKey = 'marta-nowak';
    const run = driveToGoLive('SG-AP-Leads', 'not-now');
    handKey = '';
    const cycle = run.firstDay ? null : runFirstCycle(run.state);
    let s = run.firstDay ?? (cycle && cycle.ok ? cycle.next : run.state);
    expect(s.goLive.firstCycleRan).toBe(true);
    expect(openSetupInboxItems(s).some((i) => i.id === 'REQ-EXC-0001')).toBe(true);
    const rec = setupRecommendations(s).find((r) => r.employeeId === 'emp-match-assistant')!;
    expect(digitalRowState(s, rec).kind).toBe('not-now');
    const owner = openSetupInboxItems(s).find((i) => i.id === 'REQ-EXC-0001')!.deciderIds[0];
    // The owner may not propose; the row names who can.
    expect(proposeRefusal(s, owner, { employeeId: rec.employeeId, roleId: rec.roleId })).toBe(PROPOSE_ADMIN_ONLY);
    // Access spec section 14.1: set aside, it was never enabled; the Admin enables it, then proposes.
    expect(proposeRefusal(s, MORGAN, { employeeId: rec.employeeId, roleId: rec.roleId })).toMatch(/is not enabled for Norvik, so it cannot be proposed/);
    const enabled = enableEmployee(s, MORGAN, rec.employeeId, 'The AP lead asked for it after go-live');
    if (!enabled.ok) throw new Error(enabled.reason);
    s = enabled.next;
    expect(proposeRefusal(s, MORGAN, { employeeId: rec.employeeId, roleId: rec.roleId })).toBeNull();
    const proposed = proposeAssignment(s, MORGAN, { employeeId: rec.employeeId, roleId: rec.roleId });
    if (!proposed.ok) throw new Error(proposed.reason);
    s = proposed.next;
    const a = s.digital.assignments.at(-1)!;
    const item = openSetupInboxItems(s).find((i) => i.id === a.id);
    expect(item?.deciderIds).toContain(owner);
    // Still open until approved.
    expect(openSetupInboxItems(s).some((i) => i.id === 'REQ-EXC-0001')).toBe(true);
    const approved = decideAssignment(s, owner, a.id, 'approve', '');
    if (!approved.ok) throw new Error(approved.reason);
    s = approved.next;
    expect(openSetupInboxItems(s).some((i) => i.id.startsWith('REQ-EXC-0001'))).toBe(false);
    expect(approved.log.event).toContain('from the next cycle');
    expect(approved.more?.map((m) => m.event).join(' ')).toContain('REQ-EXC-0001 closed');
    // The first cycle's facts stand; Home says it starts at the next cycle.
    expect(firstDayCases(s)).toEqual([]);
    const summary = firstCycleSummary(s);
    expect(summary.exceptions).toBe('Manual today · the Exceptions analyst starts at the next cycle');
    expect(summary.notMatchedLine).toContain('from the next cycle');
  });
});

import { workspaceAssignments } from './setupData';
import { applyLiveAccess, resetLiveAccess } from '../access/liveAccess';
import { canAtAll, rolesOf } from '../access/can';
import { shortPersonLine } from '../access/describe';
import { casesVisibleTo } from '../utils/visibleCases';
import { canVerifyLog } from '../access/logView';
import { queueFor } from '../access/queue';
import type { Permission } from '../types/access';

/** What every page-level selector answers for `id` on the first day, with the workspace's holdings applied. */
function viewsFor(s: SetupState, id: string) {
  applyLiveAccess(workspaceAssignments(s), []);
  setFirstDayClock(true);
  const cases = casesInView(firstDayCaseRecords(s), firstDayCaseRecords(s).map((c) => c.id));
  const p = { id };
  const permissions: Permission[] = [...new Set(ROLES.flatMap((r) => r.permissions))];
  const out = {
    roles: rolesOf(p),
    footer: shortPersonLine(p),
    cases: casesVisibleTo(p, cases, 'source-to-pay').map((c) => c.id).sort(),
    toDecide: queueFor(p, cases).toDecide.map((c) => c.id).sort(),
    verify: canVerifyLog(p).allowed,
    can: permissions.filter((x) => canAtAll(p, x).allowed).sort(),
  };
  resetLiveAccess();
  return out;
}

describe('a holder approved by hand sees what the default holder sees (QA PR18 hand-holder views)', () => {
  const base = driveToGoLive('SG-No-Such-Group', null);
  const baseCycle = runFirstCycle(base.state);
  const def = base.firstDay ?? (baseCycle.ok ? baseCycle.next : base.state);
  for (const [group, roleId, key, label] of [
    ['SG-Finance-Controllers', 'controller', 'grace-lindqvist', 'Controller'],
    ['SG-AP-Leads', 'ap-lead', 'marta-nowak', 'AP lead'],
  ] as const) {
    it(`${key} (${label}) on the first day: roles, footer, Cases, Inbox, Logs verify and can() as the default holder`, () => {
      const defHolder = holderIds(def, roleId)[0];
      expect(defHolder).toBeTruthy();
      handKey = key;
      const run = driveToGoLive(group, 'propose');
      handKey = '';
      const cycle = run.firstDay ? null : runFirstCycle(run.state);
      const s = run.firstDay ?? (cycle && cycle.ok ? cycle.next : run.state);
      const mine = viewsFor(s, key);
      const theirs = viewsFor(def, defHolder);
      expect(mine.roles).toContain(roleId);
      expect(mine.footer).toMatch(new RegExp(`^${label}\\b`));
      expect(mine.footer).not.toBe('No role');
      expect(mine).toEqual({ ...theirs, footer: mine.footer });
      expect(mine.footer).toBe(theirs.footer);
      expect(mine.cases.length).toBeGreaterThan(0);
    });
  }
});

import { waitingReceiptRequestCase } from '../domain/firstDayCases';
import { MONTH_END_PASSED_CLOCK, WAITING_FOR_RECEIPT_NOTE, firstCycleFigures } from './setupData';
import { timeLeftLine } from './s2pCases';
import { nextFreeCaseId } from '../utils/caseView';

describe('QA PR18 hand-holder views items 3 and 4', () => {
  it('time left never reads negative hours; new case ids follow S2P-000N', () => {
    expect(timeLeftLine({ timeLimitAt: '2026-06-16T09:00' }, '2026-07-27T09:05')).toBe('Time limit passed');
    expect(timeLeftLine({ timeLimitAt: '2026-06-16T09:00' }, '2026-06-16T08:00')).toBe('1h left');
    expect(nextFreeCaseId([{ id: 'S2P-0005' }])).toBe('S2P-0006');
  });
  it('the 4 invoices waiting for a receipt say what happens, and two working days on one request goes to the Receiving clerk role (or the role above)', () => {
    const run = driveToGoLive('SG-No-Such-Group', null);
    const cycle = runFirstCycle(run.state);
    const s = run.firstDay ?? (cycle.ok ? cycle.next : run.state);
    const waiting = firstCycleFigures(s).find((f) => f.label === 'Waiting for a receipt');
    expect(waiting?.value).toBe(4);
    expect(waiting?.note).toBe(WAITING_FOR_RECEIPT_NOTE);
    const records = firstDayCaseRecords(s);
    expect(waitingReceiptRequestCase(s, records, '2026-06-15T10:00')).toBeNull();
    const raised = waitingReceiptRequestCase(s, records, MONTH_END_PASSED_CLOCK);
    if (!raised) throw new Error('the request was not raised');
    expect(raised.id).toMatch(/^S2P-\d{4}$/);
    const to = raised?.requests?.[0]?.toRoleId;
    expect(to === 'receiving-clerk' || holderIds(s, 'receiving-clerk').length === 0).toBe(true);
    expect(holderIds(s, to ?? 'receiving-clerk').length).toBeGreaterThan(0);
    expect(waitingReceiptRequestCase(s, [...records, raised], MONTH_END_PASSED_CLOCK)).toBeNull();
  });
});

import { claim, decideCase, lifecycleLogEntries, outcomeIdsFor } from '../domain/caseLifecycle';
import { welcomeAssignments } from './setup/welcome';

describe('QA PR18 t3 A: a holder approved by hand is named on Logs, never by id', () => {
  it('Grace Lindqvist (Controller, by hand) takes and decides S2P-0005: no log text or actor reads "grace-lindqvist"', () => {
    const key = 'grace-lindqvist';
    handKey = key;
    const run = driveToGoLive('SG-Finance-Controllers', 'propose');
    handKey = '';
    const cycle = run.firstDay ? null : runFirstCycle(run.state);
    const s = run.firstDay ?? (cycle && cycle.ok ? cycle.next : run.state);
    applyLiveAccess(workspaceAssignments(s), []);
    try {
      const person = { id: key, borrowedAssignments: welcomeAssignments(s, key) };
      const records = casesInView(firstDayCaseRecords(s), firstDayCaseRecords(s).map((c) => c.id));
      const target = records.find((c) => c.id === 'S2P-0005');
      expect(target).toBeTruthy();
      const at = '2026-06-15T08:30';
      const claimed = claim(records, 'S2P-0005', person, at, PEOPLE);
      if (!claimed.ok) throw new Error(claimed.why);
      const outcome = outcomeIdsFor(target!)[0];
      const decided = decideCase(claimed.cases, 'S2P-0005', person, outcome, 'Checked with the facilities manager', at, PEOPLE);
      if (!decided.ok) throw new Error(decided.why);
      const entries = lifecycleLogEntries([...claimed.events, ...decided.events], decided.cases, PEOPLE, (id) => id, 'test');
      expect(entries.length).toBeGreaterThan(1);
      for (const e of entries) {
        expect(e.event).not.toContain(key);
        expect(e.actor).not.toContain(key);
      }
      const mine = entries.filter((e) => e.actorPersonId === key);
      expect(mine.length).toBeGreaterThan(1);
      for (const e of mine) expect(e.actor).toBe('Grace Lindqvist');
      expect(entries.map((e) => e.event).join(' ')).toContain('Grace Lindqvist (Controller)');
    } finally {
      resetLiveAccess();
    }
  });
});

import { setupCasesFor, setupInboxFor } from '../domain/setupInbox';
import { FIRST_DAY_CLOCK } from './firstDayCase';

describe('QA PR18 t3 B: an assignment request raised after go-live reads the same time left in Inbox and Cases', () => {
  for (const withClock of [true, false]) {
    it(`Exceptions analyst set aside, proposed on the first day${withClock ? ' on the clock' : ' with no clock given'}: Inbox and Cases agree`, () => {
      handKey = 'marta-nowak';
      const run = driveToGoLive('SG-AP-Leads', 'not-now');
      handKey = '';
      const cycle = run.firstDay ? null : runFirstCycle(run.state);
      let s = run.firstDay ?? (cycle && cycle.ok ? cycle.next : run.state);
      setFirstDayClock(true);
      try {
        expect(demoNow()).toBe(FIRST_DAY_CLOCK);
        const rec = setupRecommendations(s).find((r) => r.employeeId === 'emp-match-assistant')!;
        const proposed = proposeAssignment(enabledForTest(s), MORGAN, { employeeId: rec.employeeId, roleId: rec.roleId }, withClock ? demoNow() : undefined);
        if (!proposed.ok) throw new Error(proposed.reason);
        s = proposed.next;
        const a = s.digital.assignments.at(-1)!;
        if (withClock) expect(proposed.log.timestamp).toBe(`Mon 15 Jun · ${FIRST_DAY_CLOCK.slice(11)}`);
        const owner = openSetupInboxItems(s).find((i) => i.id === a.id)!.deciderIds[0];
        const inboxTimer = setupInboxFor(s, owner).find((i) => i.id === a.id)?.timer ?? '';
        const casesRow = setupCasesFor(s, owner).find((c) => c.id === a.id);
        const casesTimeLeft = casesRow ? timeLeftLine(casesRow) : null;
        expect(casesTimeLeft).toMatch(/^\d+h left$/);
        expect(inboxTimer.startsWith(`${casesTimeLeft},`) || inboxTimer === casesTimeLeft).toBe(true);
        expect(inboxTimer).not.toContain('Time limit passed');
        if (withClock) expect(casesTimeLeft).toBe('24h left');
      } finally {
        setFirstDayClock(false);
      }
    });
  }
});

import { sinceGoLiveCases } from '../domain/orgMode';

describe('QA noor2 item 1: Home, Inbox and Cases count the same cases since go-live', () => {
  const run = driveToGoLive('SG-No-Such-Group', null);
  const cycle = runFirstCycle(run.state);
  const s = run.firstDay ?? (cycle.ok ? cycle.next : run.state);
  const records = firstDayCaseRecords(s);
  const ids = firstDayCases(s).map((c) => c.id);

  it('on the first day by hand: the 5 first-cycle cases, all open, and Home says 5', () => {
    const rows = sinceGoLiveCases(s, casesInView(records, ids));
    expect(rows.map((r) => r.id)).toEqual(['S2P-0001', 'S2P-0002', 'S2P-0003', 'S2P-0004', 'S2P-0005']);
    expect(rows.every((r) => r.firstCycle && r.open)).toBe(true);
    const home = firstDayView('home', s, 'david-patel', records, casesInView(records, ids));
    expect(home.cases).toHaveLength(5);
    expect(home.status).toMatch(/, 5 cases raised since go-live\.$/);
  });

  it('two working days on, S2P-0006 (the request to record the receipts) is a real case: Home counts and explains it', () => {
    const raised = waitingReceiptRequestCase(s, records, MONTH_END_PASSED_CLOCK)!;
    expect(raised.id).toBe('S2P-0006');
    const all = [...records, raised];
    const view = casesInView(all, [...ids, raised.id]);
    const rows = sinceGoLiveCases(s, view);
    expect(rows.map((r) => r.id)).toEqual(view.map((c) => c.id).sort());
    const later = rows.find((r) => r.id === 'S2P-0006')!;
    expect(later).toMatchObject({ firstCycle: false, open: true });
    expect(later.line).toMatch(/^Request to (Receiving clerk|AP lead)( \(.+\))? · raised .+ by Exceptions analyst · still open$/);
    const home = firstDayView('home', s, 'david-patel', all, view);
    expect(home.cases.map((c) => c.id)).toEqual(rows.map((r) => r.id));
    expect(home.status).toMatch(/, 6 cases raised since go-live \(5 from the first cycle, then S2P-0006, still open\)\.$/);
  });
});
