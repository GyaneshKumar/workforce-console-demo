import { resolveOwnerDecider } from '../data/access/authority';
import { ACCEPTED_CONFLICT_PAIRS, CONFLICT_PAIRS } from '../data/access/conflicts';
import { scopeFromDirectory, type DirectoryRecord, type GroupMapping } from '../data/access/directory';
import { ROLES, ROLES_BY_ID } from '../data/access/roles';
import type { AccessResource, AcceptedConflictPair, ConflictPair, RoleAssignment, RoleId, Scope } from '../types/access';
import { can, rolesOf, type AccessDecision, type AccessPerson } from './can';

// K10: onboarding from a simulated directory. Pure: no React, no clock, no storage.
//
// - `syncDirectory` compares the directory with the console's assignments and lists joiners,
//   movers, leavers, the conflicts their changes would create, and the roles left as gaps.
// - A sync gives nobody access. A joiner or a mover becomes an access request for the owner of
//   the role (`resolveOwnerDecider`, the same rule as every owner-decided change). A conflict
//   pair blocks the request and says why; an exception needs the Controller, with a reason.
// - A leaver's assignments end and the cases they claimed return to the role queue.
// Who may do each step is `can()`: people.propose to raise, people.approve to decide.

// ---- Conflict check (R7) ----

/** True when the set of roles breaks the pair (the same reading as the data tests). */
export function holdsPair(held: readonly RoleId[], pair: ConflictPair): boolean {
  if (!held.includes(pair.b)) return false;
  const others = held.filter((r) => r !== pair.b);
  if (pair.a === 'any-other-role') return others.length > 0;
  if (pair.a === 'any-deciding-role') return others.some((r) => ROLES_BY_ID[r].decidesCases);
  return others.includes(pair.a);
}

/** A blocking conflict rule, numbered from 1 as on the Conflict rules tab. */
export interface ConflictHit {
  rule: number;
  pair: ConflictPair;
  reason: string;
}

/** The first blocking rule the roles break, or null. */
export function blockingConflict(roles: readonly RoleId[]): ConflictHit | null {
  const index = CONFLICT_PAIRS.findIndex((pair) => holdsPair(roles, pair));
  return index < 0 ? null : { rule: index + 1, pair: CONFLICT_PAIRS[index], reason: CONFLICT_PAIRS[index].reason };
}

/** The accepted and compensated pair the roles hold (A5): flagged, not blocked. */
export function acceptedConflict(roles: readonly RoleId[]): AcceptedConflictPair | null {
  return ACCEPTED_CONFLICT_PAIRS.find((pair) => holdsPair(roles, pair)) ?? null;
}

/** The roles a person would hold after adding `add` and dropping `remove`. */
export function rolesAfter(held: readonly RoleId[], add: readonly RoleId[], remove: readonly RoleId[] = []): RoleId[] {
  return [...new Set([...held.filter((r) => !remove.includes(r)), ...add])];
}

// ---- Sync ----

export type SyncChangeKind = 'joiner' | 'mover' | 'leaver';

/** One role a change proposes, with the scope and the group it comes from. */
export interface ProposedRole {
  roleId: RoleId;
  scope: Scope;
  group: string;
}

export interface SyncChange {
  kind: SyncChangeKind;
  personId: string;
  record: DirectoryRecord | null;
  /** Roles the directory now gives and the console does not hold (or holds with another scope). */
  add: ProposedRole[];
  /** Directory roles the person no longer has a group for. A leaver loses every role. */
  remove: RoleId[];
  /** The blocking rule the change would break, if any: such a change is not proposed. */
  conflict: ConflictHit | null;
}

export interface SyncGap {
  roleId: RoleId;
  why: 'no-group' | 'no-holder';
}

export interface SyncResult {
  joiners: SyncChange[];
  movers: SyncChange[];
  leavers: SyncChange[];
  conflicts: { personId: string; conflict: ConflictHit }[];
  gaps: SyncGap[];
  peopleFound: number;
  groupsFound: number;
  /** People whose access matches the directory. */
  unchanged: number;
}

const sameList = <T>(a: T[] | 'all', b: T[] | 'all') =>
  a === 'all' || b === 'all' ? a === b : a.length === b.length && a.every((x) => b.includes(x));

export function sameScope(a: Scope, b: Scope): boolean {
  return sameList(a.stages, b.stages) && sameList(a.categories, b.categories) && sameList(a.entities, b.entities);
}

/** The person id a directory record stands for. */
export const recordPersonId = (r: DirectoryRecord) => r.personId ?? r.id;

/** The roles and scope a directory record's mapped groups give. */
export function rolesFromDirectory(record: DirectoryRecord, mapping: readonly GroupMapping[]): ProposedRole[] {
  return mapping
    .filter((m) => record.groups.includes(m.group))
    .map((m) => ({ roleId: m.roleId, scope: scopeFromDirectory(m.scope, record), group: m.group }));
}

/**
 * K10 `syncDirectory`: what the directory says has changed, against the console's assignments.
 * Assignments held as an exception are the console's own and are never changed by a sync.
 */
export function syncDirectory(
  directory: readonly DirectoryRecord[],
  mapping: readonly GroupMapping[],
  assignments: readonly RoleAssignment[],
): SyncResult {
  const joiners: SyncChange[] = [];
  const movers: SyncChange[] = [];
  const leavers: SyncChange[] = [];
  let unchanged = 0;

  const heldBy = (personId: string) => assignments.filter((a) => a.personId === personId);

  for (const record of directory) {
    const personId = recordPersonId(record);
    const held = heldBy(personId);
    if (record.status === 'disabled') {
      if (held.length > 0) {
        leavers.push({ kind: 'leaver', personId, record, add: [], remove: [...new Set(held.map((a) => a.roleId))], conflict: null });
      }
      continue;
    }
    const wanted = rolesFromDirectory(record, mapping);
    const fromDirectory = held.filter((a) => a.source === 'directory');
    const add = wanted.filter((w) => !fromDirectory.some((a) => a.roleId === w.roleId && sameScope(a.scope, w.scope)));
    const remove = [...new Set(fromDirectory.filter((a) => !wanted.some((w) => w.roleId === a.roleId)).map((a) => a.roleId))];
    if (add.length === 0 && remove.length === 0) {
      if (held.length > 0) unchanged += 1;
      continue;
    }
    const after = rolesAfter(held.map((a) => a.roleId), add.map((a) => a.roleId), remove);
    const change: SyncChange = {
      kind: held.length === 0 ? 'joiner' : 'mover',
      personId,
      record,
      add,
      remove,
      conflict: blockingConflict(after),
    };
    (change.kind === 'joiner' ? joiners : movers).push(change);
  }

  // Console holders the directory no longer lists at all are leavers too.
  const listed = new Set(directory.map(recordPersonId));
  for (const personId of [...new Set(assignments.map((a) => a.personId))]) {
    if (listed.has(personId)) continue;
    const held = heldBy(personId).filter((a) => a.source === 'directory');
    if (held.length > 0) leavers.push({ kind: 'leaver', personId, record: null, add: [], remove: [...new Set(held.map((a) => a.roleId))], conflict: null });
  }

  const changes = [...joiners, ...movers];
  const conflicts = changes.filter((c) => c.conflict).map((c) => ({ personId: c.personId, conflict: c.conflict as ConflictHit }));

  // Gaps: roles with no group, and roles nobody would hold once leavers and movers leave them.
  const holdersAfter = (roleId: RoleId) => {
    const ids = new Set(assignments.filter((a) => a.roleId === roleId).map((a) => a.personId));
    for (const c of [...leavers, ...movers]) if (c.remove.includes(roleId)) ids.delete(c.personId);
    return ids.size;
  };
  const gaps: SyncGap[] = ROLES.flatMap((role): SyncGap[] => {
    if (!role.directoryGroup) return [{ roleId: role.id, why: 'no-group' }];
    return holdersAfter(role.id) === 0 ? [{ roleId: role.id, why: 'no-holder' }] : [];
  });

  return {
    joiners,
    movers,
    leavers,
    conflicts,
    gaps,
    peopleFound: directory.length,
    groupsFound: new Set(directory.flatMap((r) => r.groups)).size,
    unchanged,
  };
}

// ---- Access requests ----

export type AccessRequestKind = 'joiner' | 'mover' | 'add-role' | 'exception';

export interface AccessRequest {
  id: string;
  kind: AccessRequestKind;
  /** The person who would get the role. */
  personId: string;
  roleId: RoleId;
  scope: Scope;
  /** Roles that end when this is approved (a mover leaves the old group's role). */
  removeRoleIds: RoleId[];
  /** The directory group the role comes from; null: a labelled exception. */
  group: string | null;
  /** On an exception: the conflict rule it overrides. */
  overridesRule?: { rule: number; reason: string };
  /** An accepted and compensated pair the person would hold: flagged, with its control (A5). */
  compensatingControl?: string;
  raisedById: string;
  raisedByRoleIds: RoleId[];
  /** Demo-clock time, ISO local. */
  raisedAt: string;
  /** Why the request was raised, in the raiser's words (required on an exception). */
  raisedReason?: string;
  /** The role that decides, from `accessRequestDecider`. Not a case: route() does not apply. */
  deciderRoleId: RoleId;
  status: 'waiting' | 'approved' | 'rejected';
  decision?: { personId: string; roleId: RoleId; at: string; reason: string };
}

/** The Controller decides an exception to a conflict rule (K10); the role above when the raiser holds it. */
const EXCEPTION_DECIDER: RoleId = 'controller';

/**
 * The role that decides a request. A role request goes to the owner of the role, through the
 * one owner rule (`resolveOwnerDecider`, A2 and section 8 K4). An exception to a conflict rule
 * goes to the Controller (K10), or the Controller's role above when the raiser holds Controller.
 */
export function accessRequestDecider(kind: AccessRequestKind, roleId: RoleId, raisedByRoleIds: readonly RoleId[]): RoleId {
  if (kind === 'exception') {
    return raisedByRoleIds.includes(EXCEPTION_DECIDER) ? (ROLES_BY_ID[EXCEPTION_DECIDER].roleAboveId ?? EXCEPTION_DECIDER) : EXCEPTION_DECIDER;
  }
  return resolveOwnerDecider(roleId, raisedByRoleIds).decidingRoleId;
}

/** The access facts of a request, for `can(person, 'people.approve', ...)`. */
export function accessRequestResource(req: AccessRequest): AccessResource {
  return req.kind === 'exception'
    ? { roleId: req.roleId, raisedByRoleIds: req.raisedByRoleIds, decidingRoleId: req.deciderRoleId }
    : { roleId: req.roleId, raisedByRoleIds: req.raisedByRoleIds };
}

/** May the person decide this request? R7: never the raiser, never the person it is for. */
export function canDecideAccessRequest(person: AccessPerson, req: AccessRequest): AccessDecision {
  if (req.status !== 'waiting') return { allowed: false, reason: 'This request is already decided.' };
  if (person.id === req.raisedById) return { allowed: false, reason: 'You raised this request, so another person must decide it.' };
  if (person.id === req.personId) return { allowed: false, reason: 'This request is for you, so another person must decide it.' };
  return can(person, 'people.approve', accessRequestResource(req));
}

/** A reason is required to reject, and on any exception (K10). */
export function decisionNeedsReason(req: AccessRequest, outcome: 'approve' | 'reject'): boolean {
  return outcome === 'reject' || req.kind === 'exception' || req.group === null;
}

export interface NewRequestInput {
  id: string;
  kind: AccessRequestKind;
  personId: string;
  roleId: RoleId;
  scope: Scope;
  removeRoleIds?: RoleId[];
  group: string | null;
  raiser: AccessPerson;
  at: string;
  reason?: string;
  /** Roles the person holds now plus those already waiting for approval. */
  heldRoleIds: readonly RoleId[];
}

export type RequestResult =
  | { ok: true; request: AccessRequest }
  | { ok: false; why: string; conflict?: ConflictHit };

/**
 * Raise a request. Refused when the raiser may not propose people changes, or when the roles
 * after it would break a blocking conflict rule (unless it is an exception with a reason).
 */
export function raiseAccessRequest(input: NewRequestInput): RequestResult {
  const propose = can(input.raiser, 'people.propose');
  if (!propose.allowed) return { ok: false, why: propose.reason };
  if (input.raiser.id === input.personId) return { ok: false, why: 'You cannot propose access for yourself.' };
  const remove = input.removeRoleIds ?? [];
  const after = rolesAfter(input.heldRoleIds, [input.roleId], remove);
  const conflict = blockingConflict(after);
  if (input.kind === 'exception') {
    if (!conflict) return { ok: false, why: 'No conflict rule stands in the way, so no exception is needed.' };
    if (!input.reason?.trim()) return { ok: false, why: 'An exception needs a reason.' };
  } else if (conflict) {
    return {
      ok: false,
      conflict,
      why: `${ROLES_BY_ID[input.roleId].name} cannot be added. ${conflict.reason}`,
    };
  }
  const raisedByRoleIds = rolesOf(input.raiser);
  const accepted = acceptedConflict(after);
  return {
    ok: true,
    request: {
      id: input.id,
      kind: input.kind,
      personId: input.personId,
      roleId: input.roleId,
      scope: input.scope,
      removeRoleIds: remove,
      group: input.kind === 'exception' ? null : input.group,
      ...(input.kind === 'exception' && conflict ? { overridesRule: { rule: conflict.rule, reason: conflict.reason } } : {}),
      ...(accepted ? { compensatingControl: accepted.compensatingControl } : {}),
      raisedById: input.raiser.id,
      raisedByRoleIds,
      raisedAt: input.at,
      ...(input.reason?.trim() ? { raisedReason: input.reason.trim() } : {}),
      deciderRoleId: accessRequestDecider(input.kind, input.roleId, raisedByRoleIds),
      status: 'waiting',
    },
  };
}

export type DecideRequestResult =
  | { ok: true; request: AccessRequest; assignments: RoleAssignment[] }
  | { ok: false; why: string };

/**
 * The decider approves or rejects. Approving ends the roles the request removes and adds the
 * role: through its directory group, or as an exception labelled with the approver. Rejecting
 * changes no assignment.
 */
export function decideAccessRequest(
  req: AccessRequest,
  decider: AccessPerson,
  outcome: 'approve' | 'reject',
  reason: string,
  at: string,
  assignments: readonly RoleAssignment[],
): DecideRequestResult {
  const check = canDecideAccessRequest(decider, req);
  if (!check.allowed) return { ok: false, why: check.reason };
  if (decisionNeedsReason(req, outcome) && !reason.trim()) {
    return { ok: false, why: outcome === 'reject' ? 'Say why you reject it.' : 'An exception needs a reason to approve.' };
  }
  const decided: AccessRequest = {
    ...req,
    status: outcome === 'approve' ? 'approved' : 'rejected',
    decision: { personId: decider.id, roleId: req.deciderRoleId, at, reason: reason.trim() },
  };
  if (outcome === 'reject') return { ok: true, request: decided, assignments: [...assignments] };
  const kept = assignments.filter((a) => !(a.personId === req.personId && (req.removeRoleIds.includes(a.roleId) || a.roleId === req.roleId)));
  const added: RoleAssignment = {
    personId: req.personId,
    roleId: req.roleId,
    scope: req.scope,
    source: req.group ? 'directory' : 'exception',
    // K10: an approved request names its approver, whether it came from a group or as an exception.
    approvedBy: decider.id,
  };
  return { ok: true, request: decided, assignments: [...kept, added] };
}

// ---- Leaver and remove access ----

/** Every assignment the person holds ends. */
export function removeAccess(assignments: readonly RoleAssignment[], personId: string): RoleAssignment[] {
  return assignments.filter((a) => a.personId !== personId);
}

/** A leaver's claims are released: open cases they claimed return to the role queue. */
export function releaseClaimsOf<T extends { id: string; status: string; claimedBy?: { personId: string; at?: string } }>(
  cases: readonly T[],
  personId: string,
): { cases: T[]; released: string[] } {
  const released: string[] = [];
  const next = cases.map((c) => {
    if (c.claimedBy?.personId !== personId || c.status !== 'Needs a person') return c;
    released.push(c.id);
    const copy = { ...c };
    delete copy.claimedBy;
    return copy;
  });
  return { cases: next, released };
}
