import { ROLE_ASSIGNMENTS } from '../data/access/assignments';
import { NoValidDeciderError, resolveOwnerDecider, type OwnerDeciderResolution } from '../data/access/authority';
import { ROLES, ROLES_BY_ID } from '../data/access/roles';
import { ROUTING_ROWS } from '../data/access/routing';
import type { AccessResource, Permission, RoleAssignment, RoleId } from '../types/access';
import { ALL_SCOPE_DIMENSIONS, resourcePhrase, scopeMismatch, type ScopeDimension } from './scope';
import { joinAnd, joinOr, roleWithArticle, roleWithArticleAtStart } from './wording';

// R3: the only access check. Everything here reads src/data/access; nothing reads the
// display text `PersonProfile.role`.
//
// Two entry points [decide]:
// - `can(person, permission, resource)` answers for one case, change, log entry or digital
//   employee. For the permissions in `RESOURCE_PERMISSIONS` the resource is required: leaving
//   it out is a compile error, and a runtime deny if it happens anyway.
// - `canAtAll(person, permission)` answers "may this person do this at all", for page, menu
//   and tab visibility. It never stands in for a case-level answer.
//
// Result convention [decide]: an allowed result has an empty reason (''). A denied result
// always has a plain sentence fit to show beside a disabled control: it says what would
// allow the action, and never reveals facts about a resource the person cannot see.

/** Anything with an id: a `PersonProfile`, or `{ id }` for a person who is not in PEOPLE. */
export interface AccessPerson {
  id: string;
  /**
   * K3: the assignments a digital employee borrows from the role it runs under
   * (src/access/agentAccess.ts). Left out for people: their assignments come from
   * src/data/access/assignments.ts.
   */
  borrowedAssignments?: readonly RoleAssignment[];
}

export interface AccessDecision {
  allowed: boolean;
  /** '' when allowed; a sentence for the user when denied. */
  reason: string;
}

/** Permissions that only make sense about one thing, so `can()` requires a resource for them. */
export type ResourcePermission =
  | 'case.claim' | 'case.decide' | 'case.takeover'
  | 'config.approve' | 'people.approve' | 'agent.assign.approve'
  | 'agent.moveup.propose'
  | 'stop.agent' | 'request.complete'
  // Access spec section 14.2: derived like the other approve permissions.
  | 'flow.publish.approve';

/** Permissions `can()` also answers with no resource (holding the permission is the answer). */
export type GeneralPermission = Exclude<Permission, ResourcePermission>;

export const RESOURCE_PERMISSIONS: readonly ResourcePermission[] = [
  'case.claim', 'case.decide', 'case.takeover',
  'config.approve', 'people.approve', 'agent.assign.approve',
  'agent.moveup.propose',
  'stop.agent', 'request.complete',
  'flow.publish.approve',
];

export function isResourcePermission(permission: Permission): permission is ResourcePermission {
  return RESOURCE_PERMISSIONS.some((p) => p === permission);
}

/**
 * The one reason given when a case or a log entry is outside what the person may see.
 * Identical whatever failed (stage, category, entity) and for a case that does not exist,
 * so a refusal confirms nothing about the resource.
 */
export const OUT_OF_SCOPE_REASON = 'This is outside your scope.';

/** The runtime deny when a resource permission is asked without a resource. */
export const RESOURCE_REQUIRED_REASON =
  'This can only be answered for a named case, change or digital employee.';

const ALLOWED: AccessDecision = { allowed: true, reason: '' };

function deny(reason: string): AccessDecision {
  return { allowed: false, reason };
}

/** The person's role assignments, in seed order. Empty for an unknown id. */
export function assignmentsOf(person: AccessPerson): RoleAssignment[] {
  if (person.borrowedAssignments) return [...person.borrowedAssignments];
  return ROLE_ASSIGNMENTS.filter((a) => a.personId === person.id);
}

/** The roles the person holds (R1), each once, in seed order. */
export function rolesOf(person: AccessPerson): RoleId[] {
  return [...new Set(assignmentsOf(person).map((a) => a.roleId))];
}

/** True when the person holds the role. */
export function holdsRole(person: AccessPerson, roleId: RoleId): boolean {
  return assignmentsOf(person).some((a) => a.roleId === roleId);
}

/** Ids of the people who hold a role, in seed order. Empty for a gap role. */
export function holdersOf(roleId: RoleId): string[] {
  return [...new Set(ROLE_ASSIGNMENTS.filter((a) => a.roleId === roleId).map((a) => a.personId))];
}

/** Roles that hold a permission, in Roles table order. */
export function rolesWithPermission(permission: Permission): RoleId[] {
  return ROLES.filter((r) => r.permissions.includes(permission)).map((r) => r.id);
}

/**
 * The role that decides a case now: `escalatedToRoleId ?? decidingRoleId`. Null when the
 * case needs no decision, undefined when the resource names no deciding role.
 */
export function currentDecidingRoleId(resource: AccessResource): RoleId | null | undefined {
  if (resource.decidingRoleId === null) return null;
  return resource.escalatedToRoleId ?? resource.decidingRoleId;
}

/** Oversight roles see the whole log (matrix "view log: yes"); the others see their own cases. */
function isOversight(roleId: RoleId): boolean {
  return ROLES_BY_ID[roleId].permissions.includes('log.verify');
}

/** Holds stop control at every level (A6: CFO, Controller, Admin). */
function stopsAtAllLevels(roleId: RoleId): boolean {
  return ROLES_BY_ID[roleId].permissions.includes('stop.all');
}

const CHANGING_PERMISSIONS: readonly Permission[] = [
  'case.claim', 'case.decide', 'case.takeover',
  'config.propose', 'config.approve',
  'people.propose', 'people.approve',
  'agent.assign.propose', 'agent.assign.approve', 'agent.moveup.propose',
  'stop.all', 'stop.process', 'stop.agent',
  'integrations.manage', 'request.complete',
  // Access spec section 14.2.
  'agent.enable', 'agent.disable', 'flow.edit', 'flow.publish.propose', 'flow.publish.approve',
];

/** Permissions that change something. An Auditor holds none of them (R10). */
export function isChangingPermission(permission: Permission): boolean {
  return CHANGING_PERMISSIONS.includes(permission);
}

const CASE_DECISION_PERMISSIONS: readonly Permission[] = ['case.claim', 'case.decide', 'case.takeover'];
const OWNER_APPROVAL_PERMISSIONS: readonly Permission[] = ['config.approve', 'people.approve', 'agent.assign.approve', 'flow.publish.approve'];

/** What the permission lets a person do, in words: [in general, about this resource]. */
const ACTIONS: Record<Permission, [string, string]> = {
  'case.view': ['see cases', 'see this case'],
  'case.claim': ['take cases', 'take this case'],
  'case.decide': ['decide cases', 'decide this case'],
  'case.takeover': ['take over cases', 'take over this case'],
  'config.propose': ['propose a configuration change', 'propose this configuration change'],
  'config.approve': ['approve a configuration change', 'approve this configuration change'],
  'people.propose': ['propose a change to people and access', 'propose this change to people and access'],
  'people.approve': ['approve a change to people and access', 'approve this change to people and access'],
  'agent.assign.propose': ['propose a digital employee assignment', 'propose this digital employee assignment'],
  'agent.assign.approve': ['approve a digital employee assignment', 'approve this digital employee assignment'],
  'agent.moveup.propose': ['propose a digital employee move-up', 'propose moving this digital employee up'],
  'stop.all': ['stop all digital employees', 'stop all digital employees'],
  'stop.process': ['stop a process', 'stop this process'],
  'stop.agent': ['stop a digital employee', 'stop this digital employee'],
  'log.view': ['view the log', 'see this log entry'],
  'log.verify': ['verify the log', 'verify the log'],
  'ask.use': ['use Ask', 'use Ask'],
  'integrations.view': ['see integrations', 'see this integration'],
  'integrations.manage': ['change integrations', 'change this integration'],
  'request.complete': ['complete requests', 'complete this request'],
  'agent.enable': ['enable a digital employee for the organisation', 'enable this digital employee for the organisation'],
  'agent.disable': ['disable a digital employee for the organisation', 'disable this digital employee for the organisation'],
  'flow.view': ['see the process flow', 'see this process flow'],
  'flow.edit': ['edit the process flow', 'edit this process flow'],
  'flow.publish.propose': ['propose publishing the process flow', 'propose publishing this process flow'],
  'flow.publish.approve': ['approve publishing a process flow', 'approve publishing this process flow'],
};

function action(permission: Permission, resource?: AccessResource): string {
  return ACTIONS[permission][resource ? 1 : 0];
}

/** "Only the CFO, the Controller or an Admin can stop a process." */
function onlyRoles(roleIds: readonly RoleId[], what: string): string {
  return `Only ${joinOr(roleIds.map(roleWithArticle))} can ${what}.`;
}

/** Scope dimensions checked for a resource (A7: process-scoped case types skip the category). */
function dimensionsFor(resource: AccessResource): readonly ScopeDimension[] {
  if (!resource.caseType) return ALL_SCOPE_DIMENSIONS;
  const row = ROUTING_ROWS.find((r) => r.caseType === resource.caseType);
  return row?.scopeFrom === 'process' ? ['stages', 'entities'] : ALL_SCOPE_DIMENSIONS;
}

/**
 * Dimensions checked for a role that routing brings to the case (K5 grant): the stage is
 * waived, because routing (not the stage) brings the role in; category (for category-scoped
 * case types) and entity still pick which holder.
 */
function routedDimensionsFor(resource: AccessResource): readonly ScopeDimension[] {
  return dimensionsFor(resource).filter((d) => d !== 'stages');
}

function covers(assignment: RoleAssignment, resource: AccessResource, dimensions: readonly ScopeDimension[]): boolean {
  return scopeMismatch(assignment.scope, resource, dimensions) === null;
}

/**
 * Interim ruling K5 (Lead), confirmed by the architect (access spec section 8, K5): the roles
 * routing brings to this one case. Their holders may view it whatever their stage. The grant
 * is per case and never widens scope for lists, counts or Ask.
 */
function routedRoleIds(resource: AccessResource): RoleId[] {
  const roles: RoleId[] = [];
  const add = (r: RoleId | null | undefined) => {
    if (r && !roles.includes(r)) roles.push(r);
  };
  add(resource.decidingRoleId); // after escalation the first role keeps view only (K6)
  // Interim ruling Q5 (Lead, K4) [decide]: after two escalations every role passed on the way
  // up keeps view only, not just the first. The path is the roleAboveId chain.
  for (const r of escalationPath(resource)) add(r);
  add(resource.escalatedToRoleId);
  // Interim ruling Q4 (Lead, K4) [decide]: the role above the role that decides now sees the
  // case read-only, so it can take over before the time limit (access spec section 8, K6).
  const current = currentDecidingRoleId(resource);
  if (current) add(ROLES_BY_ID[current].roleAboveId);
  add(resource.secondApproverRoleId);
  return roles;
}

/**
 * The roles between `decidingRoleId` and `escalatedToRoleId` on the roleAboveId chain,
 * both ends excluded. Empty when the case is not escalated or the chain does not reach it.
 */
export function escalationPath(resource: Pick<AccessResource, 'decidingRoleId' | 'escalatedToRoleId'>): RoleId[] {
  const from = resource.decidingRoleId;
  const to = resource.escalatedToRoleId;
  if (!from || !to || from === to) return [];
  const path: RoleId[] = [];
  let r = ROLES_BY_ID[from].roleAboveId;
  while (r && r !== to && !path.includes(r)) {
    path.push(r);
    r = ROLES_BY_ID[r].roleAboveId;
  }
  return r === to ? path : [];
}

/**
 * Dimensions checked for an informed role (A1, interim ruling Q2): as for a routed role, and
 * when the case names a category, the category as well, so only the Category manager for that
 * category is informed.
 */
function informedDimensionsFor(resource: AccessResource): readonly ScopeDimension[] {
  const dims = routedDimensionsFor(resource);
  return resource.category !== undefined && !dims.includes('categories') ? [...dims, 'categories'] : dims;
}

/** True when the person holds a role informed about this case and that holding covers it (A1, Q2). */
export function isInformedOn(person: AccessPerson, resource: AccessResource): boolean {
  const informed = resource.informedRoleIds ?? [];
  return assignmentsOf(person).some(
    (a) => informed.includes(a.roleId) && covers(a, resource, informedDimensionsFor(resource)),
  );
}

/** May the person view this case? By scope, by the K5 routing grant, or as its raiser. */
function canViewCase(person: AccessPerson, resource: AccessResource): boolean {
  const viewers = assignmentsOf(person).filter((a) => ROLES_BY_ID[a.roleId].permissions.includes('case.view'));
  if (viewers.length === 0) return false;
  if (viewers.some((a) => covers(a, resource, dimensionsFor(resource)))) return true;
  // Interim ruling K5 (Lead), confirmed by the architect (access spec section 8, K5).
  // Interim ruling Q1 (Lead, K4) [decide]: the grant keeps the entity check.
  const routed = routedRoleIds(resource);
  if (viewers.some((a) => routed.includes(a.roleId) && covers(a, resource, routedDimensionsFor(resource)))) return true;
  const informed = resource.informedRoleIds ?? [];
  if (viewers.some((a) => informed.includes(a.roleId) && covers(a, resource, informedDimensionsFor(resource)))) return true;
  // Access spec section 10, R14: the K5 grant extends to the role an open request is addressed to.
  const requested = resource.requestedRoleIds ?? [];
  if (viewers.some((a) => requested.includes(a.roleId) && covers(a, resource, routedDimensionsFor(resource)))) return true;
  // Access spec section 8, K5: the person who raised the case may view it.
  return resource.raisedByPersonId !== undefined && resource.raisedByPersonId === person.id;
}

/** "Only a Category manager whose scope covers the Packaging and indirect category can decide this case." */
function detailedOutOfScope(
  assignments: RoleAssignment[],
  resource: AccessResource,
  dimensions: readonly ScopeDimension[],
  what: string,
  who: string,
): AccessDecision {
  const dimension = scopeMismatch(assignments[0].scope, resource, dimensions) ?? 'entities';
  const phrase = resourcePhrase(resource, dimension);
  if (phrase === null) {
    const named = dimension === 'stages' ? 'stage' : dimension === 'categories' ? 'category' : 'legal entity';
    return deny(`This does not name its ${named}, so only ${who} whose scope covers every ${named} can ${what}.`);
  }
  return deny(`Only ${who} whose scope covers ${phrase} can ${what}.`);
}

/** Why a person whose roles lack the permission is refused, in general or about a resource. */
function lacksPermission(heldRoleIds: RoleId[], permission: Permission, resource?: AccessResource): AccessDecision {
  const what = action(permission, resource);
  if (heldRoleIds.length > 0 && heldRoleIds.every((r) => ROLES_BY_ID[r].readOnly) && isChangingPermission(permission)) {
    return deny(`An Auditor reads everything and changes nothing, so cannot ${what}.`);
  }
  if (heldRoleIds.includes('admin') && CASE_DECISION_PERMISSIONS.includes(permission)) {
    return deny(`An Admin configures the console and does not decide business cases, so cannot ${what}.`);
  }
  if (heldRoleIds.includes('platform-engineer') && permission === 'case.view') {
    return deny('A Platform engineer does not see cases.');
  }
  if (heldRoleIds.includes('platform-engineer') && CASE_DECISION_PERMISSIONS.includes(permission)) {
    return deny(`A Platform engineer builds and runs the console and does not decide business cases, so cannot ${what}.`);
  }
  if (OWNER_APPROVAL_PERMISSIONS.includes(permission)) {
    const prefix = heldRoleIds.includes('admin') ? 'An Admin proposes changes and never approves them. ' : '';
    if (!resource) return deny(`${prefix}${onlyRoles(rolesWithPermission(permission), what)}`);
    return deny(`${prefix}${approverReason(permission, resource).reason}`);
  }
  if (CASE_DECISION_PERMISSIONS.includes(permission)) {
    if (!resource) return deny(`Only a person in a role that decides cases can ${what}.`);
    return deny(caseRoleReason(permission, resource, false));
  }
  if (permission === 'stop.agent') {
    const allLevels = rolesWithPermission('stop.all');
    const runsUnder = resource?.runsUnderRoleId;
    if (runsUnder && ROLES_BY_ID[runsUnder].permissions.includes('stop.agent') && !allLevels.includes(runsUnder)) {
      return deny(onlyRoles([...allLevels, runsUnder], what));
    }
    return deny(
      `Only ${joinOr(allLevels.map(roleWithArticle))}, or a person in a deciding role that the digital employee runs under, can ${what}.`,
    );
  }
  return deny(onlyRoles(rolesWithPermission(permission), what));
}

// ---- Cases: claim, decide, take over (R5, A6, K6) ----

/** The roles that may do `permission` on the case now. Empty if the case has no valid decider. */
function eligibleRoles(permission: Permission, current: RoleId): RoleId[] {
  const roles: RoleId[] = [current];
  // A6 and K6: take over is open to another holder of the current role and to holders of the
  // role above the current role (never to the first role once the case has moved).
  const above = ROLES_BY_ID[current].roleAboveId;
  if (permission === 'case.takeover' && above && ROLES_BY_ID[above].permissions.includes('case.takeover')) roles.push(above);
  return roles;
}

/** Section 10.1: a role limited to some case types (the Buyer) acts only on those. */
function decidesCaseType(roleId: RoleId, resource: AccessResource): boolean {
  const only = ROLES_BY_ID[roleId].decidesOnlyCaseTypes;
  return !only || (resource.caseType !== undefined && only.includes(resource.caseType));
}

/**
 * The role that decides the case now, or the reason no one can act on it. Order: no decision
 * needed; deciding role unknown; deciding role cannot decide.
 */
function deciderOf(resource: AccessResource, what: string): { current: RoleId } | { reason: string } {
  const current = currentDecidingRoleId(resource);
  if (current === null) return { reason: 'This case needs no decision from a person.' };
  if (current === undefined) return { reason: `The role that decides this case is not known yet, so no one can ${what}.` };
  if (!ROLES_BY_ID[current].permissions.includes('case.decide') || !decidesCaseType(current, resource)) {
    // Finding 4: never name a role that lacks the permission.
    return {
      reason: 'This case has no valid decider: it was routed to a role that does not decide cases. An Admin should check its routing.',
    };
  }
  return { current };
}

/**
 * "Only the Controller can decide this case. It was escalated from the Trade compliance lead
 * after the time limit." Prefixed with the CFO's read-only sentence when the person is the CFO.
 */
function caseRoleReason(permission: Permission, resource: AccessResource, personIsCfo: boolean): string {
  const what = action(permission, resource);
  const decider = deciderOf(resource, what);
  if ('reason' in decider) return decider.reason;
  const eligible = eligibleRoles(permission, decider.current);
  const parts: string[] = [];
  if (personIsCfo && !eligible.includes('cfo')) parts.push('The CFO sees this case read-only.');
  parts.push(onlyRoles(eligible, what));
  const first = resource.decidingRoleId;
  const to = resource.escalatedToRoleId;
  if (to && first && first !== to) {
    const firstName = ROLES_BY_ID[first].name;
    parts.push(
      resource.escalatedBecause === 'take-over'
        ? `${roleWithArticleAtStart(to)} took it over from the ${firstName}.`
        : resource.escalatedBecause === 'no-holder'
          ? `No one holds the ${firstName} role, so it was sent to ${roleWithArticle(to)}.`
          : `It was escalated from the ${firstName} after the time limit.`,
    );
  }
  return parts.join(' ');
}

function checkCaseDecision(
  person: AccessPerson,
  permission: Permission,
  withPermission: RoleAssignment[],
  resource: AccessResource,
): AccessDecision {
  const what = action(permission, resource);
  const decider = deciderOf(resource, what);
  if ('reason' in decider) return deny(decider.reason);
  const eligible = eligibleRoles(permission, decider.current);
  const inRole = withPermission.filter((a) => eligible.includes(a.roleId));
  if (inRole.length === 0) return deny(caseRoleReason(permission, resource, holdsRole(person, 'cfo')));
  // The person holds an eligible role, which routing brings to the case (K5): the stage is
  // waived, category and entity still apply. The person can see the case, so the detailed
  // scope reason reveals nothing new.
  const dimensions = routedDimensionsFor(resource);
  if (inRole.some((a) => covers(a, resource, dimensions))) return segregationOfDuties(person, permission, resource);
  return detailedOutOfScope(inRole, resource, dimensions, what, joinOr(inRole.map((a) => roleWithArticle(a.roleId))));
}

/**
 * R7, after the role and scope checks pass: the person who raised or prepared a case never
 * claims, decides or takes it over, and the first approver never gives the second approval.
 */
function segregationOfDuties(person: AccessPerson, permission: Permission, resource: AccessResource): AccessDecision {
  const what = action(permission, resource);
  if (resource.raisedByPersonId !== undefined && resource.raisedByPersonId === person.id) {
    return deny(`You raised this case, so another person must ${what}.`);
  }
  if (resource.preparedByPersonId !== undefined && resource.preparedByPersonId === person.id) {
    return deny(`You prepared this case, so another person must ${what}.`);
  }
  if (resource.firstApproverPersonId !== undefined && resource.firstApproverPersonId === person.id) {
    return deny(`You gave the first approval, so another person must give the second.`);
  }
  return ALLOWED;
}

// ---- Owner approvals (R11, A2, K1, K4) ----

/** The sentence after "Only X can approve this change." that says why X decides. */
function whyApprover(resolution: OwnerDeciderResolution): string {
  const concerned = `the ${ROLES_BY_ID[resolution.concernsRoleId].name} role`;
  const decider = roleWithArticle(resolution.decidingRoleId);
  if (resolution.skipped.length === 0) return `A change to ${concerned} is decided by its owner, ${decider}.`;
  const why = resolution.skipped.map(({ roleId, because }) =>
    because === 'role-concerned'
      ? `the ${ROLES_BY_ID[roleId].name} cannot decide a change to its own role`
      : `the person who raised it holds the ${ROLES_BY_ID[roleId].name} role`,
  );
  return `A change to ${concerned} goes to ${decider} because ${joinAnd(why)}.`;
}

/** Who approves this change, as a decision for a person who does not hold that role. */
function approverReason(permission: Permission, resource: AccessResource): { approver: RoleId | null; reason: string } {
  const what = action(permission, resource);
  if (resource.decidingRoleId === null) return { approver: null, reason: 'This change needs no decision from a person.' };
  if (resource.roleId === undefined) return { approver: null, reason: 'The role this change concerns is not known yet.' };
  // The role deciding now: after the time limit or a take-over, the role above (K6).
  const deciding = currentDecidingRoleId(resource);
  if (deciding) {
    return { approver: deciding, reason: onlyRoles([deciding], what) };
  }
  try {
    const resolution = resolveOwnerDecider(resource.roleId, resource.raisedByRoleIds ?? []);
    return {
      approver: resolution.decidingRoleId,
      reason: `${onlyRoles([resolution.decidingRoleId], what)} ${whyApprover(resolution)}`,
    };
  } catch (e) {
    if (!(e instanceof NoValidDeciderError)) throw e;
    return {
      approver: null,
      reason: `No role can approve this change: every role that could decide it is the ${ROLES_BY_ID[resource.roleId].name} role itself or held by the person who raised it.`,
    };
  }
}

function checkOwnerApproval(
  person: AccessPerson,
  permission: Permission,
  withPermission: RoleAssignment[],
  resource: AccessResource,
): AccessDecision {
  // R11 (K9): the person who proposed a change never approves it, whatever roles they hold.
  if (resource.raisedByPersonId !== undefined && resource.raisedByPersonId === person.id) {
    return deny('You proposed this change, so another person must approve it.');
  }
  const { approver, reason } = approverReason(permission, resource);
  if (approver === null) return deny(reason);
  if (withPermission.some((a) => a.roleId === approver)) return ALLOWED;
  if (!ROLES_BY_ID[approver].permissions.includes(permission)) {
    // Defensive: since K1 every owner holds the approve permissions, so this is a data error.
    return deny(`This change is routed to ${roleWithArticle(approver)}, and that role cannot approve it. An Admin should check its routing.`);
  }
  return deny(reason);
}

// ---- Requests (section 10, R14) ----

/**
 * R14: a person completes a request addressed to a role they hold, when that holding covers the
 * case (entity, and category on category-scoped case types; the stage is waived, as for a role
 * routing brings to the case).
 */
function checkRequestComplete(withPermission: RoleAssignment[], resource: AccessResource): AccessDecision {
  const to = resource.requestToRoleId;
  if (!to) return deny('The role this request is addressed to is not known.');
  const inRole = withPermission.filter((a) => a.roleId === to);
  if (inRole.length === 0) return deny(onlyRoles([to], action('request.complete', resource)));
  if (inRole.some((a) => covers(a, resource, routedDimensionsFor(resource)))) return ALLOWED;
  return deny(OUT_OF_SCOPE_REASON);
}

// ---- Stop and log ----

function checkStopAgent(withPermission: RoleAssignment[], resource: AccessResource): AccessDecision {
  if (withPermission.some((a) => stopsAtAllLevels(a.roleId))) return ALLOWED;
  const runsUnder = resource.runsUnderRoleId;
  if (!runsUnder) {
    return deny(
      `This digital employee does not name the role it runs under, so only ${joinOr(
        rolesWithPermission('stop.all').map(roleWithArticle),
      )} can stop it.`,
    );
  }
  if (withPermission.some((a) => a.roleId === runsUnder)) return ALLOWED;
  return lacksPermission(withPermission.map((a) => a.roleId), 'stop.agent', resource);
}

/**
 * Access spec section 8, K7: an entry about a case is visible exactly when the case is.
 * Entries with no case are visible to oversight roles, and integration entries also to
 * holders of integrations.view (the Platform engineer).
 */
function checkLogView(person: AccessPerson, withPermission: RoleAssignment[], resource: AccessResource): AccessDecision {
  if (withPermission.some((a) => isOversight(a.roleId))) return ALLOWED;
  // Access spec section 8, K7: a person sees the log entries of their own actions.
  if (resource.actorPersonId !== undefined && resource.actorPersonId === person.id) return ALLOWED;
  if (resource.caseId !== undefined) return canViewCase(person, resource) ? ALLOWED : deny(OUT_OF_SCOPE_REASON);
  // K7: entries with no case go to the oversight roles, and integration entries to the Platform engineer as well.
  if (resource.integrationEntry && withPermission.some((a) => a.roleId === 'platform-engineer')) return ALLOWED;
  const oversight = ROLES.filter((r) => isOversight(r.id)).map((r) => r.id);
  if (resource.integrationEntry) {
    return deny(onlyRoles([...oversight, 'platform-engineer'], 'see log entries about integrations that are not about a case'));
  }
  return deny(onlyRoles(oversight, 'see log entries that are not about a case'));
}

// ---- Move-up (access spec section 12, amends K8) ----

/** Roles that configure or run the console: they never propose a move-up, whatever they own. */
const NEVER_PROPOSES_MOVE_UP: readonly RoleId[] = ['admin', 'platform-engineer'];

/**
 * Section 12: the roles whose holders may propose moving a digital employee up: the role it runs
 * under and that role's owner role. Never the Admin or the Platform engineer.
 */
export function moveUpProposerRoleIds(runsUnderRoleId: RoleId): RoleId[] {
  return [...new Set([runsUnderRoleId, ROLES_BY_ID[runsUnderRoleId].ownerRoleId])].filter((r) => !NEVER_PROPOSES_MOVE_UP.includes(r));
}

/**
 * Section 12: who decides a move-up. The owner of the role it runs under; when the proposer holds
 * the owner role, the owner's role above (the owner rule, `resolveOwnerDecider`).
 */
export function moveUpDecidingRoleId(runsUnderRoleId: RoleId, proposerRoleIds: readonly RoleId[]): RoleId {
  return resolveOwnerDecider(runsUnderRoleId, proposerRoleIds).decidingRoleId;
}

function checkMoveUpPropose(assignments: RoleAssignment[], resource: AccessResource): AccessDecision {
  const runsUnder = resource.runsUnderRoleId;
  if (!runsUnder) return deny('This digital employee does not name the role it runs under, so nobody can propose moving it up.');
  const eligible = moveUpProposerRoleIds(runsUnder);
  if (assignments.some((a) => eligible.includes(a.roleId))) return ALLOWED;
  return deny(`Only a holder of ${joinOr(eligible.map((r) => `the ${ROLES_BY_ID[r].name}`))} role can ${action('agent.moveup.propose', resource)}.`);
}

// ---- Enable and disable for the organisation (access spec section 14.2) ----

/** Roles that may disable a digital employee that is not assigned anywhere: the Admin alone. */
const DISABLE_UNASSIGNED_ROLES: readonly RoleId[] = ['admin'];

/**
 * Section 14.2: a digital employee assigned to a role or live is disabled by the Admin, the CFO or
 * the Controller alone, at once; one that is not assigned anywhere by the Admin alone.
 */
function checkAgentDisable(withPermission: RoleAssignment[], resource: AccessResource): AccessDecision {
  if (resource.employeeAssigned !== false) return ALLOWED;
  if (withPermission.some((a) => DISABLE_UNASSIGNED_ROLES.includes(a.roleId))) return ALLOWED;
  return deny(`It is not assigned to any role, so only ${joinOr(DISABLE_UNASSIGNED_ROLES.map(roleWithArticle))} can disable it.`);
}

function noRole(permission: Permission, resource?: AccessResource): AccessDecision {
  return deny(
    `Only people who hold a role in Workforce Console can ${action(permission, resource)}. An Admin can propose a role for this person.`,
  );
}

/**
 * For page, menu and tab visibility: does the person hold `permission` through any role?
 * Never use it to decide what a person may do to one case, change or digital employee.
 */
export function canAtAll(person: AccessPerson, permission: Permission): AccessDecision {
  const assignments = assignmentsOf(person);
  if (assignments.length === 0) return noRole(permission);
  if (assignments.some((a) => ROLES_BY_ID[a.roleId].permissions.includes(permission))) return ALLOWED;
  return lacksPermission(rolesOf(person), permission);
}

/**
 * R3: may `person` do `permission` on `resource`? Returns `{ allowed, reason }`; the reason
 * is '' when allowed and a sentence when denied.
 * The resource is required for `ResourcePermission`s. For the others, leaving it out asks
 * whether the person holds the permission at all (the same answer as `canAtAll`).
 */
export function can(person: AccessPerson, permission: ResourcePermission, resource: AccessResource): AccessDecision;
export function can(person: AccessPerson, permission: GeneralPermission, resource?: AccessResource): AccessDecision;
export function can(person: AccessPerson, permission: Permission, resource: AccessResource): AccessDecision;
export function can(person: AccessPerson, permission: Permission, resource?: AccessResource): AccessDecision {
  if (!resource) {
    // Finding 8: a resource permission with no resource is never allowed.
    if (isResourcePermission(permission)) return deny(RESOURCE_REQUIRED_REASON);
    return canAtAll(person, permission);
  }
  const assignments = assignmentsOf(person);
  if (assignments.length === 0) return noRole(permission, resource);

  // Finding 5: about a case the person cannot see, say nothing about the case.
  const aboutACase = permission === 'case.view' || CASE_DECISION_PERMISSIONS.includes(permission);
  const viewer = assignments.some((a) => ROLES_BY_ID[a.roleId].permissions.includes('case.view'));
  if (aboutACase && viewer && !canViewCase(person, resource)) return deny(OUT_OF_SCOPE_REASON);

  // Section 12: held through the role the digital employee runs under, or its owner role.
  if (permission === 'agent.moveup.propose') return checkMoveUpPropose(assignments, resource);

  const withPermission = assignments.filter((a) => ROLES_BY_ID[a.roleId].permissions.includes(permission));
  if (withPermission.length === 0) return lacksPermission(rolesOf(person), permission, resource);

  switch (permission) {
    case 'case.view':
      return ALLOWED; // checked above
    case 'case.claim':
    case 'case.decide':
    case 'case.takeover':
      return checkCaseDecision(person, permission, withPermission, resource);
    case 'config.approve':
    case 'people.approve':
    case 'agent.assign.approve':
    case 'flow.publish.approve':
      return checkOwnerApproval(person, permission, withPermission, resource);
    case 'agent.disable':
      return checkAgentDisable(withPermission, resource);
    case 'stop.agent':
      return checkStopAgent(withPermission, resource);
    case 'request.complete':
      return checkRequestComplete(withPermission, resource);
    case 'log.view':
      return checkLogView(person, withPermission, resource);
    default:
      // config.propose, people.propose, agent.assign.propose, stop.all, stop.process,
      // log.verify, ask.use, integrations.view, integrations.manage: holding the permission
      // is enough.
      return ALLOWED;
  }
}
