import { queueFor } from '../access/queue';
import { holdsRole, type AccessPerson } from '../access/can';
import { actingRoleOf } from '../access/decision';
import { describeAccess } from '../access/describe';
import { roleWithArticle, stageLabel } from '../access/wording';
import { TO_DECIDE_STATUS } from '../data/access/caseNames';
import { ROLES_BY_ID } from '../data/access/roles';
import { casesToDecideFor, countWord, timeLeftHours } from '../data/s2pCases';
import { money } from '../data/s2pStory';
import { PEOPLE } from '../data/mockData';
import type { RoleId } from '../types/access';
import { OperationalCase, PersonProfile } from '../types/console';
import { casesVisibleTo } from './visibleCases';

export interface DecisionQueryParams {
  currentUser: PersonProfile;
  cycleRan: boolean;
  cases: OperationalCase[];
}

const byTimeLeft = (a: OperationalCase, b: OperationalCase) =>
  (timeLeftHours(a) ?? Infinity) - (timeLeftHours(b) ?? Infinity);

/**
 * Single source of truth for items waiting for the signed-in person's decision.
 * Shared across Home ("Needs your decision" / "Needs you"), Inbox list & heading,
 * and the Inbox navigation badge so all counts and items always agree.
 * The `toDecide` part of `queueFor` (K4, R5 step 5): the case needs a person and
 * `can(person, 'case.decide', case)` allows it. An Admin never decides business cases.
 * Sorted by time left, the least first.
 */
export function getDecisionsForUser({ currentUser, cases }: DecisionQueryParams): OperationalCase[] {
  return [...queueFor(currentUser, cases).toDecide].sort(byTimeLeft);
}

/**
 * Inbox "For information": open cases the person may see, is informed of through a role
 * they hold (`informedRoleIds`, from routing), and does not decide. Not counted in the badge.
 */
export function informedCasesFor(person: AccessPerson, cases: readonly OperationalCase[]): OperationalCase[] {
  const deciding = new Set(casesToDecideFor(person, cases).map((c) => c.id));
  return casesVisibleTo(person, cases, 'source-to-pay')
    .filter((c) => c.listed !== false && c.status !== 'Resolved' && !deciding.has(c.id))
    .filter((c) => (c.informedRoleIds ?? []).some((roleId) => holdsRole(person, roleId)))
    .sort(byTimeLeft);
}

/** "One case is waiting for a Trade compliance lead." Built from the cases in "Needs a decision". */
export function inboxHeadline(decisions: readonly OperationalCase[]): string {
  const n = decisions.length;
  if (n === 0) return 'Nothing needs a decision from you right now.';
  const roles = [...new Set(decisions.map(actingRoleOf).filter((r): r is RoleId => Boolean(r)))];
  const forWhom = roles.length === 1 ? roleWithArticle(roles[0]) : 'you';
  return `${countWord(n)} ${n === 1 ? 'case is' : 'cases are'} waiting for ${forWhom}.`;
}

/** "S2P-6105 · Duty refund claim · raised 08:22 by Trade compliance analyst, running under Trade compliance lead". */
export function raisedLine(c: OperationalCase): string {
  const time = c.raisedAt ? ` ${c.raisedAt.slice(11, 16)}` : '';
  const who = c.raisedByLabel ?? c.digitalEmployee;
  const under =
    c.raisedBy?.kind === 'digital' && c.raisedBy.runningUnderRoleId
      ? `, running under ${ROLES_BY_ID[c.raisedBy.runningUnderRoleId].name}`
      : '';
  const raised = who ? `raised${time} by ${who}${under}` : null;
  return [c.id, c.type, raised].filter(Boolean).join(' · ');
}

/** One line of facts: "$10,500 · Duty paid Friday · Invoice 5.4 · PO-4471". */
export function factsLine(c: OperationalCase): string {
  return [c.amount === undefined ? null : money(c.amount), c.businessDeadline ?? null, c.stageLine ?? c.scope]
    .filter((v): v is string => Boolean(v))
    .join(' · ');
}

/** "Waiting on Supplier master lead": the role that decides now (after any escalation). Null when nothing waits on a person. */
export function waitingOnLabel(c: OperationalCase): string | null {
  const roleId = actingRoleOf(c);
  if (c.status !== TO_DECIDE_STATUS || !roleId) return null;
  return `Waiting on ${ROLES_BY_ID[roleId].name}`;
}

export interface AccessRow {
  role: string;
  scope: string;
  approvedBy: string;
  source: string;
  sees: string;
}

/** "Owen Carter (Procurement operations lead)": the approver by name and role. */
function approverLabel(personId: string): string {
  const person = PEOPLE.find((p) => p.id === personId);
  return person ? `${person.name} (${describeAccess(person).roleNames})` : personId;
}

/** "Your access": one row per role assignment, read from `describeAccess`. */
export function accessRowsFor(person: AccessPerson & { name?: string }): AccessRow[] {
  return describeAccess(person).assignments.map((a) => {
    const stages = a.scope.stages === 'all' ? 'All stages' : a.scope.stages.map(stageLabel).join(', ');
    const categories = a.scope.categories === 'all' ? 'all categories' : a.scope.categories.join(', ');
    return {
      role: a.roleName,
      scope: `${stages} · ${categories}`,
      approvedBy: a.approvedBy ? approverLabel(a.approvedBy) : 'No approval needed: held through the directory',
      source: a.directoryGroup ? `Directory group · ${a.directoryGroup}` : 'Granted as an exception',
      sees: a.scopeSentence,
    };
  });
}

/** True when one of the person's roles decides business cases (an Admin's or Auditor's does not). */
export function decidesAnyCase(person: AccessPerson): boolean {
  const d = describeAccess(person);
  return d.decides.length > 0 || d.secondApprovals.length > 0;
}
