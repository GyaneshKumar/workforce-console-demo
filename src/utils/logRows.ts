import { rolesOf } from '../access/can';
import { logDateLabel } from '../audit/ledger';
import { ROLES_BY_ID } from '../data/access/roles';
import { DIGITAL_EMPLOYEES_ROSTER } from '../data/employeeRoster';
import { PEOPLE } from '../data/mockData';
import { DIRECTORY_LOG_DAY } from '../data/setupData';
import type { ChainedLogEntry, LogEntry } from '../types/console';

/**
 * Display rows for the Logs page (Iris UI-13, o9b; answer I9): every row carries a date in the
 * form "Tue 17 Nov · 08:18" from the entry's demo-clock time, and rows sort newest first. This is
 * layout only: who may see which row is `logRowsVisibleTo` (src/access/logView.ts), and the
 * checksum chain is the ledger's (src/audit/).
 */

export type LogRowType = 'onboarding' | 'Activity' | 'Change history';

export interface LogRowView {
  id: string;
  /** "Tue 17 Nov · 08:18". */
  when: string;
  /** Bold line of "Who, as which role": a person, a digital employee or a scheduled job. */
  who: string;
  /** Second line: "Controller", "running under AP lead", "scheduled". */
  asRole: string;
  /** "Priya Raman (Trade compliance lead)": who and role on one line, for export and screen readers. */
  actorLabel: string;
  what: string;
  type: LogRowType;
  /** Short form of the entry's chain hash. */
  checksum: string;
  entry: ChainedLogEntry;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The month set-up is drawn in (June): rows dated in it are the onboarding record. */
const SETUP_MONTH = MONTHS.indexOf(DIRECTORY_LOG_DAY.split(' ').pop() ?? '');

/** The roles a person holds, "Controller", from the entry's person id or, for seeded rows, their name. */
function personRole(entry: LogEntry): string | null {
  const id = entry.actorPersonId ?? PEOPLE.find((p) => p.name === entry.actor)?.id;
  if (!id) return null;
  const names = rolesOf({ id }).map((r) => ROLES_BY_ID[r].name);
  return names.length > 0 ? names.join(', ') : null;
}

/** "running under AP lead" for a digital employee in the roster. */
function digitalRole(name: string): string | null {
  const entry = DIGITAL_EMPLOYEES_ROSTER.find((e) => e.name === name);
  return entry ? `running under ${ROLES_BY_ID[entry.runsUnderRoleId].name}` : null;
}

/** The role an actor acted as: the entry's own role, else from assignments or the roster. */
export function actorRoleOf(entry: LogEntry): string {
  return (
    entry.actorRole ??
    (entry.actorType === 'Person' ? personRole(entry) : entry.actorType === 'Digital' ? digitalRole(entry.actor) : null) ??
    (entry.actorType === 'Digital' ? 'Digital employee' : entry.actorType)
  );
}

/** "Priya Raman (Trade compliance lead)", "Exceptions analyst (running under AP lead)", "Source to Pay (System)". */
export function actorLabel(entry: LogEntry): string {
  return `${entry.actor} (${actorRoleOf(entry)})`;
}

/** The row view-model of one chained entry. */
export function toLogRow(entry: ChainedLogEntry): LogRowView {
  const asRole = actorRoleOf(entry);
  const month = Number(entry.at.slice(5, 7)) - 1;
  return {
    id: entry.id,
    when: logDateLabel(entry.at),
    who: entry.actor,
    asRole,
    actorLabel: `${entry.actor} (${asRole})`,
    what: entry.event,
    type: month === SETUP_MONTH ? 'onboarding' : entry.tab,
    checksum: entry.checksum,
    entry,
  };
}

/** Newest first (I9): by demo-clock time, then by place in the chain. */
export function newestFirst(a: ChainedLogEntry, b: ChainedLogEntry): number {
  return b.at.localeCompare(a.at) || b.seq - a.seq;
}

/** Rows newest first. Rows at the same minute: the later in the chain first. */
export function toLogRows(entries: readonly ChainedLogEntry[]): LogRowView[] {
  return [...entries].sort(newestFirst).map(toLogRow);
}

/**
 * What an Activity entry is about, for the Type filter inside the Activity tab (Iris, 8
 * December, tours and Logs: the tabs stay, Type is a filter inside Activity beside the actor
 * filter). From the entry's own facts: a case, a stop or resume, the set-up month, or other.
 */
export type ActivityKind = 'cases' | 'stop-control' | 'onboarding' | 'other';

export const ACTIVITY_KIND_LABELS: Record<ActivityKind, string> = {
  cases: 'Cases',
  'stop-control': 'Stop control',
  onboarding: 'Onboarding',
  other: 'Other activity',
};

export function activityKindOf(row: Pick<LogRowView, 'type' | 'entry'>): ActivityKind {
  if (row.entry.stop) return 'stop-control';
  if (row.entry.caseId) return 'cases';
  if (row.type === 'onboarding') return 'onboarding';
  return 'other';
}
