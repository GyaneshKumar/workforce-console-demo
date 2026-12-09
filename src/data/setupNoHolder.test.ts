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
import { openSetupInboxItems, type SetupInboxItem } from '../domain/setupInbox';
import { ROLES } from './access/roles';
import type { RoleId } from '../types/access';

// PR 17 item 1 and Kiran section 13: a role left without a holder at stage 2 never leaves set-up
// on a step nobody can perform. For each deciding group left out in turn, set-up is driven to
// go-live: the tour's own moves, and where a move cannot be made, whatever the Inbox asks of
// whoever it names.

const track = TOUR_TRACKS.find((t) => t.id === 'new-organisation')!;
const MORGAN = 'morgan-ellis';

const held = (s: SetupState): RoleId[] => ROLES.filter((r) => setupRoleHolders(s, r.id).length > 0).map((r) => r.id);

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
});
