import { badgeCount, queueFor } from '../access/queue';
import { findPerson } from '../data/workspacePeople';
import type { AccessPerson } from '../access/can';
import type { InboxRequest } from '../access/requests';
import { actingRoleOf } from '../access/decision';
import { describeAccess } from '../access/describe';
import { roleWithArticle, stageLabel } from '../access/wording';
import { TO_DECIDE_STATUS } from '../data/access/caseNames';
import { ROLES_BY_ID } from '../data/access/roles';
import { countWord, timeLeftHours } from '../data/s2pCases';
import { money } from '../data/s2pStory';
import { getDigitalEmployeeProfile } from '../data/employeeRoster';
import { PEOPLE } from '../data/mockData';
import type { RoleId } from '../types/access';
import { OperationalCase, PersonProfile } from '../types/console';
import { demoNow } from './demoClock';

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
 * Inbox "For your information" (section 10, R14 kind 'information'): open cases the person may
 * see, is informed of through a role they hold (`informedRoleIds`, from routing), and does not
 * decide. Never counted in the badge.
 */
export function informedCasesFor(person: AccessPerson, cases: readonly OperationalCase[]): OperationalCase[] {
  return [...queueFor(person, cases).information].sort(byTimeLeft);
}

/** Section 10, R14 kind 'request': the open requests in the person's Inbox, oldest first. */
export function requestsForUser(person: AccessPerson, cases: readonly OperationalCase[], now: string = demoNow()): InboxRequest[] {
  return queueFor(person, cases, now).requests;
}

/** Section 10, R14: the Inbox badge, decisions plus requests. Information never counts. */
export function inboxBadgeFor(person: AccessPerson, cases: readonly OperationalCase[], now: string = demoNow()): number {
  return badgeCount(queueFor(person, cases, now));
}

/**
 * "One case is waiting for a Trade compliance lead." Built from the cases in "Needs a decision";
 * with requests too: "One case and one request are waiting for you."
 */
export function inboxHeadline(decisions: readonly OperationalCase[], requests: readonly InboxRequest[] = []): string {
  const n = decisions.length;
  const r = requests.length;
  if (n === 0 && r === 0) return 'Nothing needs a decision from you right now.';
  const roles = [
    ...new Set([...decisions.map(actingRoleOf), ...requests.map((q) => q.viaRoleId)].filter((x): x is RoleId => Boolean(x))),
  ];
  const forWhom = roles.length === 1 ? roleWithArticle(roles[0]) : 'you';
  if (r === 0) return `${countWord(n)} ${n === 1 ? 'case is' : 'cases are'} waiting for ${forWhom}.`;
  const reqs = `${r === 1 ? 'request' : 'requests'}`;
  if (n === 0) return `${countWord(r)} ${reqs} ${r === 1 ? 'is' : 'are'} waiting for ${forWhom}.`;
  const caseWord = n === 1 ? 'case' : 'cases';
  return `${countWord(n)} ${caseWord} and ${countWord(r).toLowerCase()} ${reqs} are waiting for ${forWhom}.`;
}

/** "Exceptions analyst, running under AP lead · 08:05": who sent a request and when. */
export function requestSentLine(r: InboxRequest): string {
  const time = r.raisedAt.slice(11, 16);
  if (r.raisedBy.kind === 'system') return `Found at the directory sync · ${time}`;
  if (r.raisedBy.kind === 'digital') {
    const name = getDigitalEmployeeProfile(r.raisedBy.id)?.name ?? 'A digital employee';
    const under = r.raisedBy.runningUnderRoleId ? `, running under ${ROLES_BY_ID[r.raisedBy.runningUnderRoleId].name}` : '';
    return `${name}${under} · ${time}`;
  }
  const id = r.raisedBy.id;
  const person = findPerson(id);
  return `${person ? `${person.name} (${describeAccess(person).roleNames})` : id} · ${time}`;
}

/** Why the request came to this person: "Sent to the Receiving clerk role, which you hold." */
export function requestWhyLine(r: InboxRequest): string {
  const to = ROLES_BY_ID[r.toRoleId].name;
  if (r.pastDue) return `Sent to the ${to} role and not done in time, so it reached the ${ROLES_BY_ID[r.viaRoleId].name} role, which you hold.`;
  return `Sent to the ${to} role, which you hold.`;
}

/** "23h left before the Procurement operations lead sees it too", or null at the top or once past due. */
export function requestTimeLeftLine(r: InboxRequest, now: string = demoNow()): string | null {
  if (r.pastDue) return null;
  const above = ROLES_BY_ID[r.toRoleId].roleAboveId;
  if (!above) return null;
  const hours = Math.max(0, Math.round((new Date(`${r.dueAt}:00Z`).getTime() - new Date(`${now}:00Z`).getTime()) / 3_600_000));
  return `${hours}h left before the ${ROLES_BY_ID[above].name} sees it too`;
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
  const person = findPerson(personId);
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
