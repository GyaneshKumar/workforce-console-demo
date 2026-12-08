import { ROLE_ASSIGNMENTS } from '../data/access/assignments';
import { ownerDecidingRoleId } from '../data/access/authority';
import { ROLES, ROLES_BY_ID } from '../data/access/roles';
import { ROUTING_ROWS } from '../data/access/routing';
import type { AccessResource, Permission, RoleAssignment, RoleId } from '../types/access';
import { ALL_SCOPE_DIMENSIONS, resourcePhrase, scopeMismatch, type ScopeDimension } from './scope';
import { joinOr, roleWithArticle } from './wording';

// R3: the only access check. Everything here reads src/data/access; nothing reads the
// display text `PersonProfile.role`.
//
// Result convention [decide]: an allowed result has an empty reason (''). A denied result
// always has a plain sentence fit to show beside a disabled control: third person, no "I",
// and it says what would allow the action.
//
// Resource convention [decide]: with no resource, `can()` answers "may this person do this
// at all" (for example, whether to show a page or a tab). With a resource, it answers for
// that one case, change or digital employee. See `AccessResource` for each field.

/** Anything with an id: a `PersonProfile`, or `{ id }` for a person who is not in PEOPLE. */
export interface AccessPerson {
  id: string;
}

export interface AccessDecision {
  allowed: boolean;
  /** '' when allowed; a sentence for the user when denied. */
  reason: string;
}

const ALLOWED: AccessDecision = { allowed: true, reason: '' };

function deny(reason: string): AccessDecision {
  return { allowed: false, reason };
}

/** The person's role assignments, in seed order. Empty for an unknown id. */
export function assignmentsOf(person: AccessPerson): RoleAssignment[] {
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
  'agent.assign.propose', 'agent.assign.approve',
  'stop.all', 'stop.process', 'stop.agent',
];

/** Permissions that change something. An Auditor holds none of them (R10). */
export function isChangingPermission(permission: Permission): boolean {
  return CHANGING_PERMISSIONS.includes(permission);
}

const CASE_DECISION_PERMISSIONS: readonly Permission[] = ['case.claim', 'case.decide', 'case.takeover'];
const OWNER_APPROVAL_PERMISSIONS: readonly Permission[] = ['config.approve', 'people.approve', 'agent.assign.approve'];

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
  'stop.all': ['stop all digital employees', 'stop all digital employees'],
  'stop.process': ['stop a process', 'stop this process'],
  'stop.agent': ['stop a digital employee', 'stop this digital employee'],
  'log.view': ['view the log', 'see the log for this case'],
  'log.verify': ['verify the log', 'verify the log'],
  'ask.use': ['use Ask', 'use Ask'],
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

function coveringAssignments(assignments: RoleAssignment[], resource: AccessResource): RoleAssignment[] {
  const dimensions = dimensionsFor(resource);
  return assignments.filter((a) => scopeMismatch(a.scope, resource, dimensions) === null);
}

/** "Only someone whose scope covers the Source stage can see this case." */
function outOfScope(assignments: RoleAssignment[], resource: AccessResource, what: string, who = 'someone'): AccessDecision {
  const dimension = scopeMismatch(assignments[0].scope, resource, dimensionsFor(resource)) ?? 'stages';
  const phrase = resourcePhrase(resource, dimension);
  if (phrase === null) {
    const named = dimension === 'stages' ? 'stage' : dimension === 'categories' ? 'category' : 'legal entity';
    return deny(`This does not name its ${named}, so only ${who} whose scope covers every ${named} can ${what}.`);
  }
  return deny(`Only ${who} whose scope covers ${phrase} can ${what}.`);
}

/** Why a person whose roles lack the permission is refused. */
function lacksPermission(heldRoleIds: RoleId[], permission: Permission, resource?: AccessResource): AccessDecision {
  const what = action(permission, resource);
  if (heldRoleIds.length > 0 && heldRoleIds.every((r) => ROLES_BY_ID[r].readOnly) && isChangingPermission(permission)) {
    return deny(`An Auditor reads everything and changes nothing, so cannot ${what}.`);
  }
  if (heldRoleIds.includes('admin') && CASE_DECISION_PERMISSIONS.includes(permission)) {
    return deny(`An Admin configures the console and does not decide business cases, so cannot ${what}.`);
  }
  if (heldRoleIds.includes('admin') && OWNER_APPROVAL_PERMISSIONS.includes(permission)) {
    return deny(`An Admin proposes changes and never approves them. ${onlyRoles(rolesWithPermission(permission), what)}`);
  }
  if (CASE_DECISION_PERMISSIONS.includes(permission)) {
    const deciders = decidingRolesFor(permission, resource);
    if (deciders.length > 0) return deny(onlyRoles(deciders, what));
    return deny(`Only a person in a role that decides cases can ${what}.`);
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

/** The roles that may claim, decide or take over a case, from its resource facts. */
function decidingRolesFor(permission: Permission, resource?: AccessResource): RoleId[] {
  if (!resource) return [];
  const roles: RoleId[] = [];
  const add = (r: RoleId | null | undefined) => {
    if (r && !roles.includes(r)) roles.push(r);
  };
  add(resource.decidingRoleId);
  add(resource.escalatedToRoleId);
  // A6: take over in their own queue or the queue of a role whose roleAboveId is theirs.
  if (permission === 'case.takeover' && resource.decidingRoleId) add(ROLES_BY_ID[resource.decidingRoleId].roleAboveId);
  return roles;
}

function checkCaseDecision(
  person: AccessPerson,
  permission: Permission,
  withPermission: RoleAssignment[],
  resource?: AccessResource,
): AccessDecision {
  if (!resource) return ALLOWED;
  const what = action(permission, resource);
  if (resource.decidingRoleId === null) return deny('This case needs no decision from a person.');
  const eligible = decidingRolesFor(permission, resource);
  if (eligible.length === 0) return deny(`The role that decides this case is not known yet, so no one can ${what}.`);

  const inRole = withPermission.filter((a) => eligible.includes(a.roleId));
  if (inRole.length === 0) {
    const only = onlyRoles(eligible, what);
    if (holdsRole(person, 'cfo') && !eligible.includes('cfo')) {
      return deny(`The CFO sees this case read-only. ${only}`);
    }
    return deny(only);
  }
  if (coveringAssignments(inRole, resource).length === 0) {
    const roleName = joinOr(inRole.map((a) => roleWithArticle(a.roleId)));
    return outOfScope(inRole, resource, what, roleName);
  }
  return ALLOWED;
}

function checkOwnerApproval(
  permission: Permission,
  withPermission: RoleAssignment[],
  resource?: AccessResource,
): AccessDecision {
  if (!resource || (resource.roleId === undefined && resource.decidingRoleId === undefined)) return ALLOWED;
  if (resource.decidingRoleId === null) return deny('This change needs no decision from a person.');
  const what = action(permission, resource);
  const approver =
    resource.decidingRoleId ??
    (resource.roleId ? ownerDecidingRoleId(resource.roleId, resource.raisedByRoleIds ?? []) : undefined);
  if (!approver) return ALLOWED;
  if (withPermission.some((a) => a.roleId === approver)) return ALLOWED;
  if (!ROLES_BY_ID[approver].permissions.includes(permission)) {
    // Data gap: A2 routes the change to the owner role, but that role does not hold the approve permission.
    const concerning = resource.roleId ? ` to the ${ROLES_BY_ID[resource.roleId].name} role` : '';
    return deny(
      `A change${concerning} is decided by ${roleWithArticle(approver)}, and that role cannot approve it in the console yet.`,
    );
  }
  const concerning = resource.roleId ? ` A change to the ${ROLES_BY_ID[resource.roleId].name} role is decided by its owner.` : '';
  return deny(`${onlyRoles([approver], what)}${concerning}`);
}

function checkStopAgent(withPermission: RoleAssignment[], resource?: AccessResource): AccessDecision {
  if (withPermission.some((a) => stopsAtAllLevels(a.roleId))) return ALLOWED;
  if (!resource) return ALLOWED;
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

function checkLogView(withPermission: RoleAssignment[], resource?: AccessResource): AccessDecision {
  if (withPermission.some((a) => isOversight(a.roleId))) return ALLOWED;
  if (!resource) return ALLOWED;
  const oversight = ROLES.filter((r) => isOversight(r.id)).map((r) => r.id);
  if (!resource.caseId) {
    return deny(onlyRoles(oversight, 'see log entries that are not about a case'));
  }
  if (coveringAssignments(withPermission, resource).length === 0) {
    return outOfScope(withPermission, resource, action('log.view', resource));
  }
  return ALLOWED;
}

/**
 * R3: may `person` do `permission`, optionally on `resource`?
 * Returns `{ allowed, reason }`; the reason is '' when allowed and a sentence when denied.
 */
export function can(person: AccessPerson, permission: Permission, resource?: AccessResource): AccessDecision {
  const assignments = assignmentsOf(person);
  if (assignments.length === 0) {
    return deny(
      `Only people who hold a role in Workforce Console can ${action(permission, resource)}. An Admin can propose a role for this person.`,
    );
  }
  const withPermission = assignments.filter((a) => ROLES_BY_ID[a.roleId].permissions.includes(permission));
  if (withPermission.length === 0) return lacksPermission(rolesOf(person), permission, resource);

  switch (permission) {
    case 'case.view':
      if (!resource || coveringAssignments(withPermission, resource).length > 0) return ALLOWED;
      return outOfScope(withPermission, resource, action(permission, resource));
    case 'case.claim':
    case 'case.decide':
    case 'case.takeover':
      return checkCaseDecision(person, permission, withPermission, resource);
    case 'config.approve':
    case 'people.approve':
    case 'agent.assign.approve':
      return checkOwnerApproval(permission, withPermission, resource);
    case 'stop.agent':
      return checkStopAgent(withPermission, resource);
    case 'log.view':
      return checkLogView(withPermission, resource);
    default:
      // config.propose, people.propose, agent.assign.propose, stop.all, stop.process,
      // log.verify, ask.use: holding the permission is enough.
      return ALLOWED;
  }
}
