import { queueFor } from '../access/queue';
import type { AccessPerson } from '../access/can';
import type { InboxRequest } from '../access/requests';
import { timeLeftHours } from '../data/s2pCases';
import { firstDayCases, type LogChainCheck, type SetupState } from '../data/setupData';
import type { OperationalCase } from '../types/console';
import { setupInboxFor, type SetupInboxItem } from './setupInbox';

/** One row of the first day's Inbox and the case it opens. */
export interface FirstDayInboxRow {
  id: string;
  /** "first-day": a case of the first cycle; "decision" or "request": another daily item; "setup": a set-up item. */
  part: 'first-day' | 'decision' | 'request' | 'setup';
  /** The case the row opens: a case id in the workspace's cases, or a set-up case id. */
  opens: string;
}

export interface FirstDayInbox {
  /** First-cycle cases waiting for this person's decision. */
  firstDay: OperationalCase[];
  /** Other daily cases waiting for this person's decision (an access request raised today, a joiner). */
  otherDecisions: OperationalCase[];
  /** Requests on this workspace's cases addressed to a role the person holds. */
  requests: InboxRequest[];
  /** Set-up items still open for this person (decisions and requests). */
  setup: SetupInboxItem[];
  /** Every row the Inbox lists, in order. */
  rows: FirstDayInboxRow[];
  /** What the badge, the headline and the "Needs a decision" count read: always `rows.length`. */
  count: number;
}

const byTimeLeft = (a: OperationalCase, b: OperationalCase) => (timeLeftHours(a) ?? Infinity) - (timeLeftHours(b) ?? Infinity);

/**
 * QA PR17 tessa5 item 1: the one selector of a new organisation's Inbox after go-live. The badge,
 * the headline, the sentence and the list all read it, so an item is counted only when it is listed
 * and can be opened. The daily role-gap requests ("Budget owner has no holder") are left out: they
 * are found in the sample organisation's directory, not this one; this organisation's gaps are
 * set-up items (REQ-GAP-<role>), listed with the set-up part.
 */
export function firstDayInboxFor(
  setup: SetupState,
  person: AccessPerson & { id: string },
  cases: readonly OperationalCase[],
  now: string,
  log: LogChainCheck = null,
): FirstDayInbox {
  const queue = queueFor(person, cases, now);
  const firstDayIds = new Set<string>(firstDayCases(setup).map((c) => c.id));
  const decisions = [...queue.toDecide].sort(byTimeLeft);
  const firstDay = decisions.filter((c) => firstDayIds.has(c.id));
  const otherDecisions = decisions.filter((c) => !firstDayIds.has(c.id));
  const requests = queue.requests.filter((r): r is InboxRequest & { caseId: string } => r.caseId !== null);
  const setupItems = setupInboxFor(setup, person.id, log);
  const rows: FirstDayInboxRow[] = [
    ...firstDay.map((c) => ({ id: c.id, part: 'first-day' as const, opens: c.id })),
    ...otherDecisions.map((c) => ({ id: c.id, part: 'decision' as const, opens: c.id })),
    ...requests.map((r) => ({ id: r.id, part: 'request' as const, opens: r.caseId })),
    ...setupItems.map((i) => ({ id: i.id, part: 'setup' as const, opens: i.id })),
  ];
  return { firstDay, otherDecisions, requests, setup: setupItems, rows, count: rows.length };
}
