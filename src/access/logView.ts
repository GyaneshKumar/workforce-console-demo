import type { AccessResource } from '../types/access';
import type { ChainedLogEntry, LogEntry, OperationalCase } from '../types/console';
import { newestFirst, toLogRow, type LogRowView } from '../utils/logRows';
import { can, canAtAll, type AccessDecision, type AccessPerson } from './can';
import { caseResource } from './caseResource';

// K7, access spec section 8 K7: who sees which Logs row. An entry about a case is visible
// exactly when the case is (`case.view`, with the routing grant), and to the person who acted.
// Entries with no case go to CFO, Controller, Admin and Auditor, and integration entries to the
// Platform engineer as well. All of it is `can(person, 'log.view', entry)`.

/** A Logs row: the view-model of src/utils/logRows.ts (when, who, as which role, what). */
export type LogRow = LogRowView;

/** The access facts of a log entry: the case's own facts when it is about a case. */
export function logEntryResource(entry: LogEntry, cases: readonly OperationalCase[]): AccessResource {
  const c = entry.caseId ? cases.find((x) => x.id === entry.caseId) : undefined;
  const base: AccessResource = c ? caseResource(c) : entry.caseId ? { caseId: entry.caseId } : {};
  return {
    ...base,
    ...(entry.actorPersonId ? { actorPersonId: entry.actorPersonId } : {}),
    ...(entry.integrationEntry ? { integrationEntry: true } : {}),
  };
}

/** May the person see this entry? */
export function canSeeLogEntry(person: AccessPerson, entry: LogEntry, cases: readonly OperationalCase[]): AccessDecision {
  return can(person, 'log.view', logEntryResource(entry, cases));
}

/** The Logs rows a person may see, newest first, each with its formatted date. */
export function logRowsVisibleTo(
  person: AccessPerson,
  entries: readonly ChainedLogEntry[],
  cases: readonly OperationalCase[],
): LogRow[] {
  return entries
    .filter((e) => canSeeLogEntry(person, e, cases).allowed)
    .sort(newestFirst)
    .map(toLogRow);
}

/** Verify is open to holders of `log.verify` (CFO, Controller, Admin, Auditor); the reason otherwise. */
export function canVerifyLog(person: AccessPerson): AccessDecision {
  return canAtAll(person, 'log.verify');
}
