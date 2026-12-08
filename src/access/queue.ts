import { casesToDecideFor } from '../data/s2pCases';
import { TO_DECIDE_STATUS } from '../data/access/caseNames';
import type { OperationalCase } from '../types/console';
import { can, isInformedOn, type AccessPerson } from './can';
import { caseResource } from './caseResource';

// K4: a person's role queue. Every case comes from route() through the seed; who sees and
// who decides comes from can(). The Inbox badge counts `toDecide` only (A8).

export interface Queue<T extends OperationalCase = OperationalCase> {
  /** Waiting for a person, and this person may decide it now. */
  toDecide: T[];
  /** Waiting for a person; this person holds a role informed about it (A1, Q2). */
  forInformation: T[];
  /** Waiting for a person; this person may see it but neither decides nor is informed (CFO, role above, Auditor). */
  readOnly: T[];
}

/** Open listed cases split into the three parts of a person's queue. Each case appears at most once. */
export function queueFor<T extends OperationalCase>(person: AccessPerson, cases: readonly T[]): Queue<T> {
  const toDecide = casesToDecideFor(person, cases);
  const deciding = new Set(toDecide.map((c) => c.id));
  const queue: Queue<T> = { toDecide, forInformation: [], readOnly: [] };
  for (const c of cases) {
    if (c.listed === false || c.status !== TO_DECIDE_STATUS || deciding.has(c.id)) continue;
    const resource = caseResource(c);
    if (!can(person, 'case.view', resource).allowed) continue;
    (isInformedOn(person, resource) ? queue.forInformation : queue.readOnly).push(c);
  }
  return queue;
}
