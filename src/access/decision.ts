import { ROLES_BY_ID } from '../data/access/roles';
import { caseAccessResource } from '../data/s2pCases';
import { TO_DECIDE_STATUS } from '../data/access/caseNames';
import type { CaseType, Permission, RoleId } from '../types/access';
import type { OperationalCase } from '../types/console';
import { assignmentsOf, can, currentDecidingRoleId, holdsRole, type AccessPerson } from './can';
import { scopeMismatch } from './scope';

// K5 and K6: who may take, release, take over and decide one case now. Every answer starts
// from can(); this file adds only what can() cannot know from the case's access facts: the
// claim (R5) and when a reason is required because the decider acts outside the case's own
// authority row (R6, access spec section 8 K6). Pure: the caller passes the case record.

export type Gate<T> = ({ ok: true } & T) | { ok: false; why: string };

/** Why the decider is outside the case's own authority row, when they are (R6). */
export type OutsideOwnRow =
  /** The time limit passed and the case moved to the role above. */
  | { because: 'time-limit'; fromRoleId: RoleId }
  /** A holder of the role above took it over before the time limit. */
  | { because: 'take-over'; fromRoleId: RoleId }
  /** Section 10.3 c: nobody holds the deciding role, so the case went at once to the role above. */
  | { because: 'no-holder'; fromRoleId: RoleId }
  /** The person decides under a cover assignment. */
  | { because: 'cover'; fromRoleId: RoleId };

const roleName = (id: RoleId) => ROLES_BY_ID[id].name;

/** The role that decides the case now: the role it moved to, or the one route() chose. */
export function actingRoleOf(c: OperationalCase): RoleId | null {
  return currentDecidingRoleId(caseAccessResource(c)) ?? null;
}

function waiting(c: OperationalCase): boolean {
  return c.status === TO_DECIDE_STATUS && c.decidingRoleId != null;
}

/** "Take this case" (R5): unclaimed, waiting for a person, and can(case.claim). */
export function claimGate(person: AccessPerson, c: OperationalCase): Gate<{ roleId: RoleId }> {
  if (!waiting(c)) return { ok: false, why: 'This case is not waiting for a decision.' };
  const allowed = can(person, 'case.claim', caseAccessResource(c));
  if (!allowed.allowed) return { ok: false, why: allowed.reason };
  if (c.claimedBy) {
    return c.claimedBy.personId === person.id
      ? { ok: false, why: 'You have already taken this case.' }
      : { ok: false, why: 'Another person has taken this case. Take it over with a reason instead.' };
  }
  const roleId = actingRoleOf(c);
  if (!roleId) return { ok: false, why: 'This case needs no decision from a person.' };
  return { ok: true, roleId };
}

/** Release (R5): only the person who holds the claim. */
export function releaseGate(person: AccessPerson, c: OperationalCase): Gate<{ roleId: RoleId }> {
  if (!waiting(c)) return { ok: false, why: 'This case is not waiting for a decision.' };
  if (c.claimedBy?.personId !== person.id) return { ok: false, why: 'Only the person who took this case can release it.' };
  const roleId = actingRoleOf(c);
  if (!roleId) return { ok: false, why: 'This case needs no decision from a person.' };
  return { ok: true, roleId };
}

/**
 * Take over (R5, A6, section 8 K6). Another holder of the current role, when someone else
 * holds the claim; or a holder of the role above, at any time. A reason is always required.
 * `escalate` is set when the case moves to the role above.
 */
export function takeOverGate(
  person: AccessPerson,
  c: OperationalCase,
  reason: string,
): Gate<{ roleId: RoleId; escalate?: { fromRoleId: RoleId; toRoleId: RoleId } }> {
  if (!waiting(c)) return { ok: false, why: 'This case is not waiting for a decision.' };
  const allowed = can(person, 'case.takeover', caseAccessResource(c));
  if (!allowed.allowed) return { ok: false, why: allowed.reason };
  const current = actingRoleOf(c);
  if (!current) return { ok: false, why: 'This case needs no decision from a person.' };
  if (c.claimedBy?.personId === person.id) return { ok: false, why: 'You already hold this case.' };
  const inCurrentRole = holdsRole(person, current) && can(person, 'case.decide', caseAccessResource(c)).allowed;
  if (inCurrentRole && !c.claimedBy) return { ok: false, why: 'Nobody has taken this case yet. Take it instead.' };
  if (reason.trim().length === 0) return { ok: false, why: 'Give a reason to take over this case.' };
  if (inCurrentRole) return { ok: true, roleId: current };
  const above = ROLES_BY_ID[current].roleAboveId;
  if (!above) return { ok: false, why: 'This case has no role above to take it over.' };
  return { ok: true, roleId: above, escalate: { fromRoleId: current, toRoleId: above } };
}

/** True when the person can take over now (for showing the control). */
export function mayTakeOver(person: AccessPerson, c: OperationalCase): boolean {
  return takeOverGate(person, c, 'reason').ok;
}

/** R6: why this person, deciding this case now, is outside the case's own authority row. */
export function outsideOwnRow(person: AccessPerson, c: OperationalCase): OutsideOwnRow | null {
  const first = c.decidingRoleId;
  const current = actingRoleOf(c);
  if (!first || !current) return null;
  if (c.escalatedToRoleId && c.escalatedToRoleId !== first) {
    return { because: c.escalatedBecause ?? 'time-limit', fromRoleId: first };
  }
  // A cover assignment: the person holds the role only to stand in for its holder.
  const resource = caseAccessResource(c);
  const holdings = assignmentsOf(person).filter((a) => a.roleId === current);
  const covering = holdings.filter((a) => scopeMismatch(a.scope, resource, ['entities']) === null);
  if (covering.length > 0 && covering.every((a) => a.cover)) return { because: 'cover', fromRoleId: current };
  return null;
}

/** "it was taken over from the Trade compliance lead". */
export function outsideOwnRowPhrase(o: OutsideOwnRow): string {
  if (o.because === 'take-over') return `it was taken over from the ${roleName(o.fromRoleId)}`;
  if (o.because === 'time-limit') return `it was escalated from the ${roleName(o.fromRoleId)} after the time limit`;
  if (o.because === 'no-holder') return `no one holds the ${roleName(o.fromRoleId)} role`;
  return `you decide as cover for the ${roleName(o.fromRoleId)}`;
}

/**
 * K5: may the person decide the case now? Checks, in order: `can(case.decide)` (role, scope,
 * R7 raiser and preparer, first approver), the claim is held by this person, and a reason when
 * the person decides outside the case's own authority row. The outcome's own reason rule
 * (Reject, Send back) is the case type's, checked by decide() in src/domain.
 */
export function decisionGate(
  person: AccessPerson,
  c: OperationalCase,
  reason: string,
): Gate<{ roleId: RoleId; outside: OutsideOwnRow | null }> {
  if (!waiting(c)) return { ok: false, why: 'This case is not waiting for a decision.' };
  const allowed = can(person, 'case.decide', caseAccessResource(c));
  if (!allowed.allowed) return { ok: false, why: allowed.reason };
  const roleId = actingRoleOf(c);
  if (!roleId) return { ok: false, why: 'This case needs no decision from a person.' };
  // R11 (K9): a change is approved with the owner's approve permission, never by its proposer.
  const ownerApproval = ownerApprovalGate(person, c);
  if (ownerApproval) return { ok: false, why: ownerApproval };
  if (!c.claimedBy) return { ok: false, why: 'Take this case before you decide it.' };
  if (c.claimedBy.personId !== person.id) {
    return { ok: false, why: 'Another person has taken this case. Only they can decide it while it is claimed.' };
  }
  const outside = outsideOwnRow(person, c);
  if (outside && reason.trim().length === 0) {
    return { ok: false, why: `Give a reason: ${outsideOwnRowPhrase(outside)}.` };
  }
  return { ok: true, roleId, outside };
}

/** R11, section 8 K1: the approve permission each owner-decided case type needs. */
const OWNER_APPROVAL: Partial<Record<CaseType, Permission>> = {
  'config-change': 'config.approve',
  'access-request': 'people.approve',
  'agent-assignment': 'agent.assign.approve',
  'agent-move-up': 'agent.assign.approve',
};

/**
 * K9: on a configuration, access or assignment case, the decider must also pass the owner's
 * approve permission for the role the change concerns. Returns why not, or null.
 */
export function ownerApprovalGate(person: AccessPerson, c: OperationalCase): string | null {
  const permission = c.caseType ? OWNER_APPROVAL[c.caseType] : undefined;
  if (!permission) return null;
  if (!c.concernsRoleId) return 'The role this change concerns is not known yet.';
  const resource = caseAccessResource(c);
  // can() reads the role deciding now (after escalation or take-over) from the case's own facts.
  const check = can(person, permission, { ...resource, roleId: c.concernsRoleId });
  return check.allowed ? null : check.reason;
}
