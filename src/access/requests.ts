import { DIRECTORY_LAST_SYNC_AT } from '../data/access/directory';
import { ROLES_BY_ID } from '../data/access/roles';
import { DEFAULT_TIME_LIMIT_HOURS, ROUTING_ROWS } from '../data/access/routing';
import { caseAccessResource } from '../data/s2pCases';
import type { AccessResource, CaseRequest, RoleId } from '../types/access';
import type { OperationalCase } from '../types/console';
import { assignmentsOf, can, type AccessPerson } from './can';
import { addHoursIso, isPast, rolesWithNoHolder } from './route';
import { scopeMismatch, type ScopeDimension } from './scope';

// Access spec section 10, R14: requests, the second kind of Inbox item. A request is a task a
// digital employee or a person asks a role to do on an existing case. It is not a decision and
// has no authority row, and it counts in the Inbox badge. Section 10.3 c adds one request to
// the Admin for each deciding role that nobody holds; that request has no case.

/** Who raised a request: a digital employee, a person, or the console itself (a role gap). */
export type RequestRaiser = CaseRequest['raisedBy'] | { kind: 'system'; id: 'system' };

/** One request in a person's Inbox. */
export interface InboxRequest {
  id: string;
  /** The case the request is on; null for a role-gap request to the Admin. */
  caseId: string | null;
  caseTitle: string | null;
  toRoleId: RoleId;
  text: string;
  raisedBy: RequestRaiser;
  raisedAt: string;
  dueAt: string;
  /** The role the person reaches it through: `toRoleId`, or the role above once it is past due. */
  viaRoleId: RoleId;
  /** True once the request is past due and the person holds the role above (R14). */
  pastDue: boolean;
  /** May the person mark it done or "Cannot do" (`request.complete`). */
  mayComplete: boolean;
  /** Set on a role-gap request: the role with no holder. */
  gapRoleId?: RoleId;
  /** Set on a cover request: the role a cover is named for. */
  coverForRoleId?: RoleId;
  /** The button that does the work: "Record the receipt", or "Mark as done". */
  actionLabel: string;
}

const DEFAULT_ACTION_LABEL = 'Mark as done';

/** Id of the role-gap request for a role: "REQ-GAP-budget-owner". */
export function gapRequestId(roleId: RoleId): string {
  return `REQ-GAP-${roleId}`;
}

/**
 * Section 10.3 c: "Budget owner has no holder", one request to the Admin per deciding role that
 * nobody holds, found at the last directory sync. Derived from the assignments: it disappears
 * as soon as someone holds the role.
 */
export interface RoleGapRequest extends Omit<CaseRequest, 'raisedBy' | 'done'> {
  raisedBy: { kind: 'system'; id: 'system' };
  gapRoleId: RoleId;
}

export function roleGapRequests(): RoleGapRequest[] {
  return rolesWithNoHolder().map((roleId) => ({
    id: gapRequestId(roleId),
    toRoleId: 'admin',
    text: `${ROLES_BY_ID[roleId].name} has no holder`,
    raisedBy: { kind: 'system', id: 'system' },
    raisedAt: DIRECTORY_LAST_SYNC_AT,
    dueAt: addHoursIso(DIRECTORY_LAST_SYNC_AT, DEFAULT_TIME_LIMIT_HOURS),
    gapRoleId: roleId,
  }));
}

/** Dimensions a holding must cover to reach a request: entity always, category on category-scoped cases. */
function requestDimensions(resource: AccessResource): ScopeDimension[] {
  const row = ROUTING_ROWS.find((r) => r.caseType === resource.caseType);
  return row?.scopeFrom === 'category' && resource.category !== undefined ? ['entities', 'categories'] : ['entities'];
}

function holdsInScope(person: AccessPerson, roleId: RoleId, resource: AccessResource | null): boolean {
  return assignmentsOf(person).some(
    (a) => a.roleId === roleId && (resource === null || scopeMismatch(a.scope, resource, requestDimensions(resource)) === null),
  );
}

/**
 * The role a person reaches an open request through, or null. R14: addressed to a role the
 * person holds, in scope; after `dueAt` also the role above.
 */
function reachedThrough(
  person: AccessPerson,
  r: Pick<CaseRequest, 'toRoleId' | 'dueAt'>,
  resource: AccessResource | null,
  now: string,
): { viaRoleId: RoleId; pastDue: boolean } | null {
  if (holdsInScope(person, r.toRoleId, resource)) return { viaRoleId: r.toRoleId, pastDue: false };
  const above = ROLES_BY_ID[r.toRoleId].roleAboveId;
  if (above && isPast(r.dueAt, now) && holdsInScope(person, above, resource)) return { viaRoleId: above, pastDue: true };
  return null;
}

/** The `request.complete` resource for a request on a case, addressed to `toRoleId`. */
export function requestResource(c: OperationalCase | null, toRoleId: RoleId): AccessResource {
  return { ...(c ? caseAccessResource(c) : {}), requestToRoleId: toRoleId };
}

/**
 * The open requests in a person's Inbox at `now`, oldest first: requests on listed cases and
 * the role-gap requests. Done requests are left out.
 */
export function requestsFor(person: AccessPerson, cases: readonly OperationalCase[], now: string): InboxRequest[] {
  const out: InboxRequest[] = [];
  for (const c of cases) {
    if (c.listed === false) continue;
    for (const r of c.requests ?? []) {
      if (r.done) continue;
      const resource = caseAccessResource(c);
      const via = reachedThrough(person, r, resource, now);
      if (!via) continue;
      out.push({
        id: r.id,
        caseId: c.id,
        caseTitle: c.title,
        toRoleId: r.toRoleId,
        text: r.text,
        raisedBy: r.raisedBy,
        raisedAt: r.raisedAt,
        dueAt: r.dueAt,
        ...via,
        mayComplete: can(person, 'request.complete', requestResource(c, via.viaRoleId)).allowed,
        actionLabel: r.actionLabel ?? DEFAULT_ACTION_LABEL,
        ...(r.coverForRoleId ? { coverForRoleId: r.coverForRoleId } : {}),
      });
    }
  }
  for (const r of roleGapRequests()) {
    // Section 10.3 c: a request to name a holder goes to the Admin, the one role that proposes
    // people, and stays there: it never moves to the role above, whatever the clock (set-up's
    // first day or the daily story). The decisions the gap holds up already went to the role above.
    if (!holdsInScope(person, r.toRoleId, null)) continue;
    const via = { viaRoleId: r.toRoleId, pastDue: false };
    out.push({
      id: r.id,
      caseId: null,
      caseTitle: null,
      toRoleId: r.toRoleId,
      text: r.text,
      raisedBy: r.raisedBy,
      raisedAt: r.raisedAt,
      dueAt: r.dueAt,
      ...via,
      // Closed by the work it asks for (a holder approved for the role), not by a button.
      mayComplete: false,
      gapRoleId: r.gapRoleId,
      actionLabel: DEFAULT_ACTION_LABEL,
    });
  }
  return out.sort((a, b) => a.raisedAt.localeCompare(b.raisedAt));
}
