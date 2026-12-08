import { ROLE_ASSIGNMENTS } from '../data/access/assignments';
import { findDecidingRow, resolveOwnerDecider } from '../data/access/authority';
import { ROLES_BY_ID } from '../data/access/roles';
import { ROUTING_ROWS } from '../data/access/routing';
import type { AuthorityRow, CaseType, RoleId, RoutingRow, S2PStage } from '../types/access';
import { scopeCovers, type ScopeDimension } from './scope';

// K4 (R4): route() is the one place that decides, for a case, the deciding role, any second
// approver, the informed roles and the time limit. It reads the authority table by case type
// and amount (A3) and the routing table by case type (A1). The seed (src/data/s2pCases.ts)
// calls it for every case; nothing else sets these fields.

/** The facts route() reads. Everything else on a case is display. */
export interface CaseFacts {
  caseType: CaseType;
  stage: S2PStage;
  /** USD. Left out: the case has no amount and the lowest band applies. */
  amount?: number;
  /** Purchasing category, when the case names one. */
  category?: string;
  /** Legal entity. */
  entity: string;
  /** ISO local time "YYYY-MM-DDTHH:MM". The time limit runs from here (R5). */
  raisedAt: string;
  raisedBy: { kind: 'digital' | 'person'; id: string; runningUnderRoleId?: RoleId };
  /** A8. False: no person decides; the informed role is the one the digital employee ran under. Default true. */
  needsDecision?: boolean;
  /** A2: the role a config-change, access-request, agent-assignment or agent-move-up concerns. */
  concernsRoleId?: RoleId;
  /** A2, section 8 K4: the roles the raiser holds, for owner-decided cases. */
  raiserRoleIds?: readonly RoleId[];
  /** Payment run release: the run holds a first payment to a changed bank account. */
  holdsFirstPaymentToChangedBankAccount?: boolean;
}

export interface Routed {
  /** Null exactly when no person decides (A8, or a band within the digital employee's limit). */
  decidingRoleId: RoleId | null;
  /** The second approver's role, when the authority row asks for one for this case. */
  secondApprover?: RoleId;
  informedRoleIds: RoleId[];
  /** ISO local time; null when no person is waited on. */
  timeLimitAt: string | null;
  /** The deciding role's role above: where the case goes at the time limit. */
  roleAboveId: RoleId | null;
  /**
   * A4 and interim ruling Q1 [decide]: set when no one holds the deciding role for this case,
   * "No one holds Budget owner" or "No one holds Category manager for this entity". The case
   * goes to the role above at the time limit.
   */
  noHolder?: string;
  /** The authority row used; null when the case needs no decision. */
  authorityRow: AuthorityRow | null;
}

/** Thrown when a case is routed that a digital employee decides within its own limit. */
export class WithinDigitalEmployeeLimitError extends Error {
  constructor(caseType: CaseType, amount: number) {
    super(`${caseType} at ${amount} is within the digital employee's limit: no person decides it, so set needsDecision to false`);
    this.name = 'WithinDigitalEmployeeLimitError';
  }
}

/** The routing row of a case type. Throws if there is none or more than one (R4). */
export function routingRowFor(caseType: CaseType): RoutingRow {
  const rows = ROUTING_ROWS.filter((r) => r.caseType === caseType);
  if (rows.length !== 1) throw new Error(`Expected one routing row for ${caseType}, found ${rows.length}`);
  return rows[0];
}

/** Adds whole hours to an ISO local time "YYYY-MM-DDTHH:MM", read as UTC so no time zone shifts it. */
export function addHoursIso(iso: string, hours: number): string {
  const d = new Date(`${iso}:00Z`);
  if (Number.isNaN(d.getTime())) throw new RangeError(`Not an ISO local time: ${iso}`);
  d.setUTCHours(d.getUTCHours() + hours);
  return d.toISOString().slice(0, 16);
}

/** Dimensions a holder of the deciding role must cover: entity always, category for category-scoped rows (Q1). */
function holderDimensions(row: RoutingRow, facts: CaseFacts): ScopeDimension[] {
  return row.scopeFrom === 'category' && facts.category !== undefined ? ['entities', 'categories'] : ['entities'];
}

/** "No one holds X", "... for this entity", "... for this category", or undefined when someone does. */
function noHolderFor(roleId: RoleId, row: RoutingRow, facts: CaseFacts): string | undefined {
  const holders = ROLE_ASSIGNMENTS.filter((a) => a.roleId === roleId);
  const name = ROLES_BY_ID[roleId].name;
  if (holders.length === 0) return `No one holds ${name}`;
  if (!holders.some((a) => scopeCovers(a.scope, facts, ['entities']))) return `No one holds ${name} for this entity`;
  const dims = holderDimensions(row, facts);
  if (!holders.some((a) => scopeCovers(a.scope, facts, dims))) return `No one holds ${name} for this category`;
  return undefined;
}

/** The raiser's roles: given, or the role a digital employee ran under, or the person's roles. */
function raiserRoles(facts: CaseFacts): RoleId[] {
  if (facts.raiserRoleIds) return [...facts.raiserRoleIds];
  if (facts.raisedBy.kind === 'digital') return facts.raisedBy.runningUnderRoleId ? [facts.raisedBy.runningUnderRoleId] : [];
  return [...new Set(ROLE_ASSIGNMENTS.filter((a) => a.personId === facts.raisedBy.id).map((a) => a.roleId))];
}

/**
 * Informed roles (A1): the routing row's, without the deciding role and second approver
 * (they see the case anyway). A Category manager is informed only when the case names a
 * category (A1); which holder is then decided by can() (interim ruling Q2).
 */
function informedFor(row: RoutingRow, facts: CaseFacts, exclude: readonly (RoleId | undefined)[]): RoleId[] {
  return row.informedRoleIds.filter(
    (r) => !exclude.includes(r) && !(r === 'category-manager' && facts.category === undefined),
  );
}

/**
 * R4: exactly one deciding role for a case, any second approver, the informed roles and the
 * time limit. Throws when the authority table has no row (or more than one routing row) for
 * the case, when the band raises no case (`NoCaseRaisedError`), when the band is within the
 * digital employee's limit and the case still asks for a person (`WithinDigitalEmployeeLimitError`),
 * when an owner-decided case names no role concerned, and when no role may decide it
 * (`NoValidDeciderError`).
 */
export function route(facts: CaseFacts): Routed {
  const row = routingRowFor(facts.caseType);
  if (facts.needsDecision === false) {
    const ranUnder = facts.raisedBy.kind === 'digital' ? facts.raisedBy.runningUnderRoleId : undefined;
    return {
      decidingRoleId: null,
      informedRoleIds: ranUnder ? [ranUnder] : [],
      timeLimitAt: null,
      roleAboveId: null,
      authorityRow: null,
    };
  }
  const amount = facts.amount ?? 0;
  const authority = findDecidingRow(facts.caseType, amount);
  let decidingRoleId: RoleId;
  if (authority.decidingRoleId === 'digital-employee') throw new WithinDigitalEmployeeLimitError(facts.caseType, amount);
  if (authority.decidingRoleId === 'owner-of-role-concerned') {
    if (!facts.concernsRoleId) throw new Error(`A ${facts.caseType} case must name the role it concerns`);
    decidingRoleId = resolveOwnerDecider(facts.concernsRoleId, raiserRoles(facts)).decidingRoleId;
  } else {
    decidingRoleId = authority.decidingRoleId;
  }
  const needsSecond =
    authority.secondApproverWhen === 'always' ||
    (authority.secondApproverWhen === 'changed-bank-account' && facts.holdsFirstPaymentToChangedBankAccount === true);
  const secondApprover = needsSecond ? authority.secondApproverRoleId : undefined;
  const noHolder = noHolderFor(decidingRoleId, row, facts);
  return {
    decidingRoleId,
    ...(secondApprover ? { secondApprover } : {}),
    informedRoleIds: informedFor(row, facts, [decidingRoleId, secondApprover]),
    timeLimitAt: addHoursIso(facts.raisedAt, row.timeLimitHours),
    roleAboveId: ROLES_BY_ID[decidingRoleId].roleAboveId,
    ...(noHolder ? { noHolder } : {}),
    authorityRow: authority,
  };
}

// ---- K6: time limit and escalation ----

/** Working days a Sent back case is given before it returns (R6). */
export const SENT_BACK_WORKING_DAYS = 5;

/**
 * K6: the role a case moves to when the time limit of `currentRoleId` passes: its role
 * above, when that role decides cases. Null at the top (the CFO), where the case stays.
 */
export function escalationTarget(currentRoleId: RoleId): RoleId | null {
  const above = ROLES_BY_ID[currentRoleId].roleAboveId;
  return above && ROLES_BY_ID[above].permissions.includes('case.decide') ? above : null;
}

/** The time limit a role gets once a case reaches it (A1: 24 hours unless the routing row says otherwise). */
export function timeLimitHoursFor(caseType: CaseType): number {
  return routingRowFor(caseType).timeLimitHours;
}

/** "YYYY-MM-DDTHH:MM" plus `days` working days (Monday to Friday), same clock time. */
export function addWorkingDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}:00Z`);
  if (Number.isNaN(d.getTime())) throw new RangeError(`Not an ISO local time: ${iso}`);
  let left = days;
  while (left > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    const day = d.getUTCDay();
    if (day !== 0 && day !== 6) left -= 1;
  }
  return d.toISOString().slice(0, 16);
}

/** True when `now` is at or after `limit`; both ISO local times. */
export function isPast(limit: string, now: string): boolean {
  return new Date(`${now}:00Z`).getTime() >= new Date(`${limit}:00Z`).getTime();
}
