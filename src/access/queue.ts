import { casesToDecideFor } from '../data/s2pCases';
import { TO_DECIDE_STATUS } from '../data/access/caseNames';
import type { InboxKind } from '../types/access';
import type { OperationalCase } from '../types/console';
import { demoNow } from '../utils/demoClock';
import { can, holdsRole, isInformedOn, type AccessPerson } from './can';
import { caseResource } from './caseResource';
import { requestsFor, type InboxRequest } from './requests';

// K4, extended by access spec section 10 (R14): a person's Inbox. Every case comes from route()
// through the seed; who sees and who decides comes from can(). Three kinds of item: decisions
// and requests count in the badge, information does not.

export interface Queue<T extends OperationalCase = OperationalCase> {
  /** Kind 'decision': waiting for a person, and this person may decide it now. Counted. */
  toDecide: T[];
  /** Kind 'request': open requests addressed to a role this person holds, in scope (R14). Counted. */
  requests: InboxRequest[];
  /**
   * Kind 'information': open cases (not Resolved) this person may see and is informed of through
   * a role they hold (A1, Q2), and does not decide. Not counted.
   */
  information: T[];
  /** Waiting for a person; this person may see it but neither decides nor is informed (CFO, role above, Auditor). Not in the Inbox. */
  readOnly: T[];
}

/** Section 10, R14: the Inbox badge, decisions plus requests. Information never counts. */
export function badgeCount(queue: Pick<Queue, 'toDecide' | 'requests'>): number {
  return queue.toDecide.length + queue.requests.length;
}

/** The kinds of item, in the order the Inbox shows them. */
export const INBOX_KINDS: readonly InboxKind[] = ['decision', 'request', 'information'];

/** The case informs the holders of a role this person holds (`forInformationOf`). */
function informedAsHolder(person: AccessPerson, c: OperationalCase): boolean {
  const roles = c.forInformationOf === undefined ? [] : Array.isArray(c.forInformationOf) ? c.forInformationOf : [c.forInformationOf];
  return roles.some((roleId) => holdsRole(person, roleId));
}

/** Open listed cases split into the parts of a person's queue. Each case appears at most once. */
export function queueFor<T extends OperationalCase>(person: AccessPerson, cases: readonly T[], now: string = demoNow()): Queue<T> {
  const toDecide = casesToDecideFor(person, cases);
  const deciding = new Set(toDecide.map((c) => c.id));
  const queue: Queue<T> = { toDecide, requests: requestsFor(person, cases, now), information: [], readOnly: [] };
  // A case with a request for this person is in the Inbox as that request, never again as information.
  const requested = new Set(queue.requests.map((r) => r.caseId));
  for (const c of cases) {
    if (c.listed === false || c.status === 'Resolved' || deciding.has(c.id)) continue;
    if (requested.has(c.id) && (isInformedOn(person, caseResource(c)) || informedAsHolder(person, c))) continue;
    const resource = caseResource(c);
    if (!can(person, 'case.view', resource).allowed) continue;
    if (isInformedOn(person, resource) || informedAsHolder(person, c)) queue.information.push(c);
    else if (c.status === TO_DECIDE_STATUS) queue.readOnly.push(c);
  }
  return queue;
}
