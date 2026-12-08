import { ROLES_BY_ID } from '../data/access/roles';
import type { AccessResource } from '../types/access';
import type { ChainedLogEntry, LogEntry, OperationalCase } from '../types/console';
import { logDateLabel } from '../audit/ledger';
import { can, canAtAll, rolesOf, type AccessDecision, type AccessPerson } from './can';
import { caseResource } from './caseResource';

// K7, access spec section 8 K7: who sees which Logs row. An entry about a case is visible
// exactly when the case is (`case.view`, with the routing grant), and to the person who acted.
// Entries with no case go to CFO, Controller, Admin and Auditor, and integration entries to the
// Platform engineer as well. All of it is `can(person, 'log.view', entry)`.

/** A Logs row: the entry, its date as "Tue 17 Nov · 08:18" (I9) and "Name (Role)" for the actor. */
export interface LogRow extends ChainedLogEntry {
  dateLabel: string;
  actorLabel: string;
}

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

/** "Priya Raman (Trade compliance lead)", "Exceptions analyst (running under AP lead)", "Source to Pay (System)". */
export function actorLabel(entry: LogEntry): string {
  if (entry.actorRole) return `${entry.actor} (${entry.actorRole})`;
  if (entry.actorPersonId) {
    const roles = rolesOf({ id: entry.actorPersonId }).map((r) => ROLES_BY_ID[r].name);
    if (roles.length > 0) return `${entry.actor} (${roles.join(', ')})`;
  }
  return `${entry.actor} (${entry.actorType})`;
}

/** The row view-model of one chained entry. */
export function toLogRow(entry: ChainedLogEntry): LogRow {
  return { ...entry, dateLabel: logDateLabel(entry.at), actorLabel: actorLabel(entry) };
}

/** Newest first (I9): by demo-clock time, then by place in the chain. */
export function newestFirst(a: ChainedLogEntry, b: ChainedLogEntry): number {
  return b.at.localeCompare(a.at) || b.seq - a.seq;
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
