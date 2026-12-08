import { ROLE_ASSIGNMENTS } from '../data/access/assignments';
import { AUTHORITY_ROWS } from '../data/access/authority';
import { ROLES_BY_ID } from '../data/access/roles';
import type { AccessResource, AuthorityRow, CaseType, Permission, RoleAssignment, RoleId } from '../types/access';
import type { DigitalEmployeeProfile } from '../types/console';
import { bandText, caseTypeObject } from './describe';
import {
  can,
  canAtAll,
  isResourcePermission,
  RESOURCE_REQUIRED_REASON,
  type AccessDecision,
  type AccessPerson,
} from './can';

// K3 (R9): a digital employee borrows the role it runs under. It sees what that role sees and
// may prepare and propose; it never decides, approves or stops. Every answer goes through can().

/** What `agentCan` needs to know about a digital employee. */
export type AgentFacts = Pick<DigitalEmployeeProfile, 'id' | 'name' | 'runsUnderRoleId' | 'state'> &
  Partial<Pick<DigitalEmployeeProfile, 'raisesCaseTypes'>>;

/** Permissions a digital employee never holds, whatever its role holds (K3). */
export const NEVER_FOR_DIGITAL_EMPLOYEES: readonly Permission[] = [
  'case.decide', 'config.approve', 'people.approve', 'agent.assign.approve',
  'stop.all', 'stop.process', 'stop.agent',
  // Access spec section 10, R14: a request is for a person; a digital employee asks, never completes.
  'request.complete',
];

/**
 * Access spec section 10.3 a: a digital employee that runs under the Admin (the Supervisor)
 * watches the others and raises `agent-incident` cases about them, whatever its roster row lists.
 * [decide] Until the roster lists 'agent-incident' for the Supervisor.
 */
export function raisedCaseTypes(employee: Pick<AgentFacts, 'runsUnderRoleId'> & Partial<Pick<AgentFacts, 'raisesCaseTypes'>>): CaseType[] {
  const own = employee.raisesCaseTypes ?? [];
  return employee.runsUnderRoleId === 'admin' && !own.includes('agent-incident') ? [...own, 'agent-incident'] : [...own];
}

export const DESIGNED_NOT_LIVE = 'Designed, not live';

/** The role's permissions minus the ones a digital employee never holds. */
export function agentPermissions(employee: Pick<AgentFacts, 'runsUnderRoleId'>): Permission[] {
  return ROLES_BY_ID[employee.runsUnderRoleId].permissions.filter((p) => !NEVER_FOR_DIGITAL_EMPLOYEES.includes(p));
}

/**
 * The assignments a digital employee borrows: one per holder of its role, with that holder's
 * scope, so it sees what the role sees [decide]. None when no one holds the role.
 */
export function borrowedAssignments(employee: Pick<AgentFacts, 'id' | 'runsUnderRoleId'>): RoleAssignment[] {
  return ROLE_ASSIGNMENTS.filter((a) => a.roleId === employee.runsUnderRoleId).map((a) => ({
    personId: employee.id,
    roleId: a.roleId,
    scope: a.scope,
    source: a.source,
  }));
}

/** The digital employee as an access subject for can(). */
export function agentAsSubject(employee: Pick<AgentFacts, 'id' | 'runsUnderRoleId'>): AccessPerson {
  return { id: employee.id, borrowedAssignments: borrowedAssignments(employee) };
}

/**
 * K3: may this digital employee do `permission` on `resource`? Never for the permissions in
 * `NEVER_FOR_DIGITAL_EMPLOYEES`; never while designed; otherwise what can() answers for the
 * role it runs under.
 */
export function agentCan(employee: AgentFacts, permission: Permission, resource?: AccessResource): AccessDecision {
  if (NEVER_FOR_DIGITAL_EMPLOYEES.includes(permission)) {
    return {
      allowed: false,
      reason: 'A digital employee prepares and proposes. It never decides a case, approves a change or stops a digital employee.',
    };
  }
  if (employee.state !== 'Live') return { allowed: false, reason: `${DESIGNED_NOT_LIVE}: it does nothing until it goes live.` };
  const subject = agentAsSubject(employee);
  if (resource) return can(subject, permission, resource);
  if (isResourcePermission(permission)) return { allowed: false, reason: RESOURCE_REQUIRED_REASON };
  return canAtAll(subject, permission);
}

/** K3: may this digital employee raise a case of this type? Only when live, and only its own case types. */
export function agentCanRaiseCase(employee: AgentFacts, caseType: CaseType): AccessDecision {
  if (employee.state !== 'Live') return { allowed: false, reason: `${DESIGNED_NOT_LIVE}: it cannot raise a case.` };
  if (!raisedCaseTypes(employee).includes(caseType)) {
    return { allowed: false, reason: `The ${employee.name} does not raise this kind of case.` };
  }
  return { allowed: true, reason: '' };
}

/** The bands a digital employee decides itself (authority rows decided by 'digital-employee') for its case types. */
export function agentOwnLimits(employee: Pick<AgentFacts, 'raisesCaseTypes'>): AuthorityRow[] {
  const types = employee.raisesCaseTypes ?? [];
  return AUTHORITY_ROWS.filter((r) => r.decidingRoleId === 'digital-employee' && types.includes(r.caseType));
}

/** The people's bands for the case types it raises: who decides what it proposes. */
export function agentProposalRows(employee: Pick<AgentFacts, 'raisesCaseTypes'>): AuthorityRow[] {
  const types = employee.raisesCaseTypes ?? [];
  return AUTHORITY_ROWS.filter((r) => types.includes(r.caseType) && r.decidingRoleId !== 'digital-employee' && !r.noCaseRaised);
}

/** The owner of the role it runs under: decides who holds the role and approves its assignment. */
export function agentRoleOwner(employee: Pick<AgentFacts, 'runsUnderRoleId'>): RoleId {
  return ROLES_BY_ID[employee.runsUnderRoleId].ownerRoleId;
}

/** One line of what a digital employee may do or propose, for its profile. */
export interface AgentLimitLine {
  /** "Duty corrections up to $1,000". */
  what: string;
  /**
   * "Decides itself", or the deciding role's name with the row's second approver and its
   * condition: "Controller, then CFO, second approver".
   */
  who: string;
  /** The authority row the line is built from. */
  row: AuthorityRow;
}

function rowLine(row: AuthorityRow): string {
  const object = caseTypeObject(row.caseType);
  const band = bandText({ min: row.min, max: row.max });
  const text = band ? `${object} ${band}` : `${object}, any amount`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** When the second approver is needed, from the row's `secondApproverWhen`. */
export const SECOND_APPROVER_CONDITION: Record<NonNullable<AuthorityRow['secondApproverWhen']>, string> = {
  always: '',
  'changed-bank-account': ' if the run holds a first payment to a changed bank account',
};

/** Who decides a row a digital employee proposes in, with its second approver and condition. */
export function rowDeciders(row: AuthorityRow): string {
  const first = row.decidingRoleId === 'digital-employee'
    ? 'A person in the role it runs under'
    : row.decidingRoleId === 'owner-of-role-concerned'
      ? 'Owner of the role concerned'
      : ROLES_BY_ID[row.decidingRoleId].name;
  if (!row.secondApproverRoleId) return first;
  const when = SECOND_APPROVER_CONDITION[row.secondApproverWhen ?? 'always'];
  return `${first}, then ${ROLES_BY_ID[row.secondApproverRoleId].name}, second approver${when}`;
}

/**
 * K3: the limits shown on the profile, from the authority table. `own`: bands it decides
 * itself (only when it acts within limits). `proposes`: bands where it prepares and a
 * person in the named role decides, with the row's second approver and its condition.
 */
export function describeAgentLimits(
  employee: Pick<AgentFacts, 'raisesCaseTypes'> & Pick<DigitalEmployeeProfile, 'mode'>,
): { own: AgentLimitLine[]; proposes: AgentLimitLine[] } {
  const own = employee.mode === 'acts-within-limits'
    ? agentOwnLimits(employee).map((row) => ({ what: rowLine(row), who: 'Decides itself', row }))
    : [];
  const proposes = [
    // In "proposes only" mode the bands it would decide itself go to the role it runs under.
    ...(employee.mode === 'proposes-only' ? agentOwnLimits(employee) : []),
    ...agentProposalRows(employee),
  ].map((row) => ({ what: rowLine(row), who: rowDeciders(row), row }));
  return { own, proposes };
}
