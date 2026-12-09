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
  type SetupState,
  type SetupStep,
} from './setupData';
import { isSetupTourMove, runTourStepAction } from './setupTourMoves';
import { openSetupInboxItems, setupWhyLine, type SetupInboxItem } from '../domain/setupInbox';
import { firstDayView } from '../domain/orgMode';
import {
  acceptGapRefusal,
  goLiveChecks,
  setupAccessPerson,
  setupExceptionHoldings,
  setupHolds,
  setupRoleGapLines,
  sponsorHoldsTopByContract,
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
      if (noHand) return null;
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

function driveToGoLive(leaveOut: string): { state: SetupState; log: string[] } {
  let s = startSetup();
  const log: string[] = [];
  const apply = (r: SetupStep | null) => {
    if (r?.ok) {
      s = r.next;
      log.push(r.log.event, ...(r.more ?? []).map((m) => m.event));
      return true;
    }
    return false;
  };
  for (const step of track.steps) {
    if (!step.action || !(isSetupTourAction(step.action) || isSetupTourMove(step.action))) continue;
    if (s.stage === 1) s = setGroupKeep(s, leaveOut, false);
    if (apply(runTourStepAction(s, step.action, step.personaId ?? track.personaId))) {
      checkInvariants(s, `${leaveOut} after ${step.action}`);
      continue;
    }
    // The tour's persona cannot act: do what the Inbox asks, until nothing more can be done, then retry.
    for (let i = 0; i < 40; i += 1) {
      const items = openSetupInboxItems(s).filter((x) => x.inboxKind !== 'information');
      if (!items.some((x) => apply(actOn(s, x)))) break;
      checkInvariants(s, `${leaveOut} while unblocking ${step.action}`);
    }
    apply(runTourStepAction(s, step.action, step.personaId ?? track.personaId));
    if (s.goLive.carriedOutById) break;
  }
  for (let i = 0; i < 40 && !s.goLive.carriedOutById; i += 1) {
    const items = openSetupInboxItems(s).filter((x) => x.inboxKind !== 'information');
    if (!items.some((x) => apply(actOn(s, x)))) {
      if (process.env.DBG) for (const x of items) { const r = actOn(s, x); console.log(x.id, r && !r.ok ? r.reason : r); }
      break;
    }
    checkInvariants(s, `${leaveOut} at the end`);
  }
  return { state: s, log };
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
    ['SG-Finance-Controllers', 'controller', 'Must be filled: the Controller signs go-live.'],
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
      expect(line, group).toContain('must be filled before go-live');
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
