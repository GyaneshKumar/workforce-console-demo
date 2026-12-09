import { ROLE_ASSIGNMENTS } from '../data/access/assignments';
import { findDecidingRow, resolveOwnerDecider } from '../data/access/authority';
import { ROLES_BY_ID } from '../data/access/roles';
import { ROUTING_ROWS } from '../data/access/routing';
import type { AuthorityRow, CaseType, RoleId, RoutingRow, S2PStage } from '../types/access';
import { PeopleOnlyMoveUpError, moveUpRefusal } from './peopleOnly';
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
  /**
   * Section 10.2: the digital employee an `agent-move-up` (or `agent-incident`) concerns. A
   * move-up is refused before a case is raised when the digital employee is held in "proposes
   * only" or a step it covers performs a people-only action (section 12).
   */
  employeeId?: string;
  /** Section 12: the steps an `agent-move-up` covers (`DIGITAL_EMPLOYEE_STEPS` ids). Left out: every step it may act on alone. */
  coversSteps?: readonly string[];
  /**
   * iris-ui-ux.md IN-01 and section 10, R14: during set-up stages 1 to 2 no role has holders,
   * so a set-up approval goes to the sponsor (`SPONSOR_ROLE_ID`) and no holder check applies.
   */
  sponsorDecides?: boolean;
  /**
   * The approval policy the organisation approved in set-up stage 5, for this case type: the
   * amount from which a person decides (null: not by amount) and the hours allowed. Left out:
   * the authority and routing tables apply as seeded.
   */
  policy?: { limit: number | null; hoursAllowed: number };
  /**
   * PR 17 item 1 and Kiran section 13: during set-up, the roles someone holds in the workspace
   * being set up. When given, it replaces the seeded assignments for the holder check, and a case
   * whose deciding role nobody holds goes to the first role above that someone holds; at the top,
   * to the sponsor's role (`SPONSOR_ROLE_ID`), which set-up never leaves empty.
   */
  heldRoleIds?: readonly RoleId[];
  /**
   * Kiran 14.7: a two-step decision whose first step is a review by this role; the deciding role
   * then approves (the approval policy: Controller reviews, CFO approves). Left out: the two steps,
   * if any, are the deciding role and the second approver.
   */
  reviewRoleId?: RoleId;
  /**
   * Kiran 14.7: who holds each role now (names or ids), for the two-step check by person. Left out:
   * the check compares roles only, so it blocks when both steps reach the same role.
   */
  heldBy?: Partial<Record<RoleId, readonly string[]>>;
}

/** The sponsor's role: the one role that owns itself (the CFO). */
export const SPONSOR_ROLE_ID: RoleId = (Object.values(ROLES_BY_ID).find((r) => r.ownerRoleId === r.id) ?? ROLES_BY_ID.cfo).id;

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
   * "No one holds Budget owner" or "No one holds Category manager for this entity".
   */
  noHolder?: string;
  /**
   * Section 10.3 c (corrects A4): when no one holds the deciding role, the case goes at once to
   * the first role above that has a holder. `decidingRoleId` stays what the authority table says.
   */
  escalatedToRoleId?: RoleId;
  /** Section 10.3 c: the line the case carries, "No one holds Budget owner. Sent to Controller." */
  noHolderLine?: string;
  /** The authority row used; null when the case needs no decision. */
  authorityRow: AuthorityRow | null;
  /** Kiran 14.7: the review step of a two-step decision, as given in the facts. */
  reviewRoleId?: RoleId;
  /**
   * Kiran 14.7 (R7): set when both steps of a two-step decision resolve to the same person, so
   * nobody may take either step until the named role is filled. `line`: "Nobody holds Controller."
   */
  twoStepBlock?: { roleId: RoleId; line: string };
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
  if (facts.heldRoleIds) return facts.heldRoleIds.includes(roleId) ? undefined : `No one holds ${ROLES_BY_ID[roleId].name}`;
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
  // Section 10.3 a: the holders of the role concerned are informed first.
  const concerned = row.informsRoleConcerned && facts.concernsRoleId ? [facts.concernsRoleId] : [];
  return [...new Set([...concerned, ...row.informedRoleIds])].filter(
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
  const peopleOnlyWhy = facts.caseType === 'agent-move-up' && facts.employeeId ? moveUpRefusal(facts.employeeId, facts.coversSteps) : null;
  if (facts.employeeId && peopleOnlyWhy) {
    throw new PeopleOnlyMoveUpError(facts.employeeId, peopleOnlyWhy);
  }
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
  const policyLimit = facts.policy?.limit ?? null;
  if (policyLimit !== null && policyLimit > 0 && amount < policyLimit) {
    // Below the approved policy's limit no person decides: the one it ran under is informed.
    const ranUnder = facts.raisedBy.kind === 'digital' ? facts.raisedBy.runningUnderRoleId : undefined;
    return { decidingRoleId: null, informedRoleIds: ranUnder ? [ranUnder] : [], timeLimitAt: null, roleAboveId: null, authorityRow: null };
  }
  let authority = findDecidingRow(facts.caseType, amount);
  // At or above the approved limit a person decides, even inside the seeded digital employee band.
  if (policyLimit !== null && authority.decidingRoleId === 'digital-employee' && authority.max !== null) {
    authority = findDecidingRow(facts.caseType, authority.max + 1);
  }
  let decidingRoleId: RoleId;
  if (authority.decidingRoleId === 'digital-employee') throw new WithinDigitalEmployeeLimitError(facts.caseType, amount);
  if (facts.sponsorDecides) {
    decidingRoleId = SPONSOR_ROLE_ID;
  } else if (authority.decidingRoleId === 'owner-of-role-concerned') {
    if (!facts.concernsRoleId) throw new Error(`A ${facts.caseType} case must name the role it concerns`);
    decidingRoleId = resolveOwnerDecider(facts.concernsRoleId, raiserRoles(facts)).decidingRoleId;
  } else {
    decidingRoleId = authority.decidingRoleId;
  }
  const needsSecond =
    authority.secondApproverWhen === 'always' ||
    (authority.secondApproverWhen === 'changed-bank-account' && facts.holdsFirstPaymentToChangedBankAccount === true);
  // A role never second-approves its own decision (the sponsor deciding a go-live).
  const secondApprover = needsSecond && authority.secondApproverRoleId !== decidingRoleId ? authority.secondApproverRoleId : undefined;
  const noHolder = facts.sponsorDecides ? undefined : noHolderFor(decidingRoleId, row, facts);
  // Section 10.3 c: straight to the first role above that someone holds for this case.
  let escalatedToRoleId: RoleId | undefined;
  if (noHolder) {
    let above = escalationTarget(decidingRoleId);
    while (above && noHolderFor(above, row, facts)) above = escalationTarget(above);
    // PR 17 item 1: in set-up, at the top the case stays with the sponsor.
    escalatedToRoleId = above ?? (facts.heldRoleIds && decidingRoleId !== SPONSOR_ROLE_ID ? SPONSOR_ROLE_ID : undefined);
  }
  const informedRoleIds = informedFor(row, facts, [decidingRoleId, secondApprover, escalatedToRoleId]);
  const steps: [RoleId, RoleId] | null = facts.reviewRoleId
    ? [facts.reviewRoleId, decidingRoleId]
    : secondApprover
      ? [decidingRoleId, secondApprover]
      : null;
  const twoStepBlock = steps && !facts.sponsorDecides ? twoStepBlockFor(steps, row, facts) : undefined;
  return {
    decidingRoleId,
    ...(secondApprover ? { secondApprover } : {}),
    informedRoleIds,
    timeLimitAt: addHoursIso(facts.raisedAt, facts.policy?.hoursAllowed ?? row.timeLimitHours),
    roleAboveId: ROLES_BY_ID[decidingRoleId].roleAboveId,
    ...(noHolder ? { noHolder } : {}),
    ...(noHolder && escalatedToRoleId
      ? { escalatedToRoleId, noHolderLine: `${noHolder}. Sent to ${ROLES_BY_ID[escalatedToRoleId].name}.` }
      : {}),
    authorityRow: authority,
    ...(facts.reviewRoleId ? { reviewRoleId: facts.reviewRoleId } : {}),
    ...(twoStepBlock ? { twoStepBlock } : {}),
  };
}

/** The role that takes a step of `roleId` for this case: the role itself when held, else as route() escalates. */
function actingForStep(roleId: RoleId, row: RoutingRow, facts: CaseFacts): RoleId | null {
  if (!noHolderFor(roleId, row, facts)) return roleId;
  let above = escalationTarget(roleId);
  while (above && noHolderFor(above, row, facts)) above = escalationTarget(above);
  return above ?? (facts.heldRoleIds && roleId !== SPONSOR_ROLE_ID ? SPONSOR_ROLE_ID : null);
}

/**
 * Kiran 14.7 and R7: a two-step decision never resolves both steps to one person. It blocks when
 * both steps reach the same role, or (with `heldBy`) when no two different people can take them,
 * and names the role to fill: the step whose role nobody holds, else the first step.
 */
function twoStepBlockFor([first, second]: [RoleId, RoleId], row: RoutingRow, facts: CaseFacts): { roleId: RoleId; line: string } | undefined {
  const a = actingForStep(first, row, facts);
  const b = actingForStep(second, row, facts);
  if (!a || !b) return undefined;
  const empty = a !== first ? first : b !== second ? second : first;
  const line = (who: string) => ({ roleId: empty, line: who });
  if (a === b) return line(`Nobody holds ${ROLES_BY_ID[empty].name}.`);
  if (!facts.heldBy) return undefined;
  const pa = facts.heldBy[a] ?? [];
  const pb = facts.heldBy[b] ?? [];
  if (pa.length === 0 || pb.length === 0) return undefined;
  if (pa.some((x) => pb.some((y) => x !== y))) return undefined;
  const person = pa[0];
  return line(
    a === first && b === second
      ? `${person} holds both ${ROLES_BY_ID[first].name} and ${ROLES_BY_ID[second].name}: nobody else holds ${ROLES_BY_ID[empty].name}.`
      : `Nobody holds ${ROLES_BY_ID[empty].name}.`,
  );
}

/**
 * Section 10.3 c: one request to the Admin for each role that decides cases and that nobody
 * holds, "Budget owner has no holder", so the gap itself is in an Inbox.
 */
export function rolesWithNoHolder(): RoleId[] {
  return Object.values(ROLES_BY_ID)
    .filter((r) => (r.decidesCases || r.decidesOnlyCaseTypes) && !ROLE_ASSIGNMENTS.some((a) => a.roleId === r.id))
    .map((r) => r.id);
}

// ---- K6: time limit and escalation ----

/** Working days a Sent back case is given before it returns (R6). */
export const SENT_BACK_WORKING_DAYS = 5;

/**
 * K6: the role a case moves to when the time limit of `currentRoleId` passes: its role
 * above, when that role decides cases. Null at the top (the CFO), where the case stays.
 */
export function escalationTarget(currentRoleId: RoleId): RoleId | null {
  return escalationTargetOf(currentRoleId);
}

/**
 * PR 17 item 1: the role that acts for `roleId` when nobody holds it, given the roles held: the
 * role itself when held, else the first role above that is held (as route() escalates), else the
 * sponsor's role. Set-up's refusal functions and time limits read this, so they agree with route().
 */
export function actingRoleFor(roleId: RoleId, heldRoleIds: readonly RoleId[]): RoleId {
  if (heldRoleIds.includes(roleId)) return roleId;
  let above = escalationTargetOf(roleId);
  while (above && !heldRoleIds.includes(above)) above = escalationTargetOf(above);
  return above ?? SPONSOR_ROLE_ID;
}

function escalationTargetOf(currentRoleId: RoleId): RoleId | null {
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
