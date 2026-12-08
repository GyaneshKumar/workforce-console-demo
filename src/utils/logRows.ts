import { describeAccess } from '../access/describe';
import { ROLES_BY_ID } from '../data/access/roles';
import { DIGITAL_EMPLOYEES_ROSTER } from '../data/employeeRoster';
import { PEOPLE } from '../data/mockData';
import { S2P_STORY } from '../data/s2pStory';
import { DIRECTORY_LOG_DAY } from '../data/setupData';
import type { LogEntry } from '../types/console';

/**
 * Display rows for the Logs page (Iris UI-13, o9b; answer I9): every row carries a date in the
 * form "Tue 17 Nov · 08:18", and rows sort newest first. This is layout only: who may see which
 * row, and the checksum chain, belong to the log's own data rules.
 */

export type LogRowType = 'onboarding' | 'Activity' | 'Change history';

export interface LogRowView {
  id: string;
  /** "Tue 17 Nov · 08:18". */
  when: string;
  /** Minutes since the start of the demo year: sorts rows newest first. */
  sortKey: number;
  /** Bold line of "Who, as which role": a person, a digital employee or a scheduled job. */
  who: string;
  /** Second line: "Controller", "running under AP lead", "scheduled". */
  asRole: string;
  what: string;
  type: LogRowType;
  entry: LogEntry;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The story's day ("2026-11-17"): a bare time on a seeded or case row is on this day. */
const STORY_DAY = S2P_STORY.now.slice(0, 10);
const YEAR = Number(STORY_DAY.slice(0, 4));

/** The month set-up is drawn in (June): rows dated in it are the onboarding record. */
const SETUP_MONTH = MONTHS.indexOf(DIRECTORY_LOG_DAY.split(' ').pop() ?? '');

const pad = (n: number) => String(n).padStart(2, '0');

function at(month: number, day: number, hour: number, minute: number) {
  const d = new Date(Date.UTC(YEAR, month, day, hour, minute));
  const weekday = d.toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' });
  return {
    label: `${weekday} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} · ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`,
    sortKey: Math.round((d.getTime() - Date.UTC(YEAR, 0, 1)) / 60000),
    month: d.getUTCMonth(),
  };
}

/**
 * Reads the timestamps the console writes today and returns one date format:
 * "Mon 1 Jun · 10:12", "Mon 16 Nov 16:30", "Wed 18 Nov 08:22", "Today · 08:12", "Day 2 · 10:22", "07:30:15".
 * A bare time is on the story's day. Anything else keeps its text and sorts as the story's day.
 */
export function formatLogWhen(timestamp: string, storyDay: string = STORY_DAY): { label: string; sortKey: number; month: number } {
  const base = new Date(`${storyDay}T00:00:00Z`);
  const baseMonth = base.getUTCMonth();
  const baseDay = base.getUTCDate();
  const t = timestamp.trim();

  const dated = /^(?:[A-Z][a-z]{2},? )?(\d{1,2}) ([A-Z][a-z]{2})\b[\s·,]*(\d{1,2}):(\d{2})/.exec(t);
  if (dated && MONTHS.includes(dated[2])) {
    return at(MONTHS.indexOf(dated[2]), Number(dated[1]), Number(dated[3]), Number(dated[4]));
  }
  const dayN = /^Day (\d+)\D+(\d{1,2}):(\d{2})/.exec(t);
  if (dayN) return at(baseMonth, baseDay + Number(dayN[1]) - 1, Number(dayN[2]), Number(dayN[3]));
  const time = /^(?:Today\D*)?(\d{1,2}):(\d{2})/.exec(t);
  if (time) return at(baseMonth, baseDay, Number(time[1]), Number(time[2]));
  const fallback = at(baseMonth, baseDay, 0, 0);
  return { ...fallback, label: t };
}

/** The role a person acted in, from their assignments: "Controller". */
function personRole(name: string): string | null {
  const person = PEOPLE.find((p) => p.name === name);
  return person ? describeAccess({ id: person.id }).roleNames : null;
}

/** "running under AP lead" for a digital employee in the roster. */
function digitalRole(name: string): string | null {
  const entry = DIGITAL_EMPLOYEES_ROSTER.find((e) => e.name === name);
  return entry ? `running under ${ROLES_BY_ID[entry.runsUnderRoleId].name}` : null;
}

export function toLogRow(entry: LogEntry): LogRowView {
  const when = formatLogWhen(entry.timestamp);
  const asRole =
    entry.actorRole ??
    (entry.actorType === 'Person' ? personRole(entry.actor) : entry.actorType === 'Digital' ? digitalRole(entry.actor) : null) ??
    (entry.actorType === 'Digital' ? 'Digital employee' : entry.actorType);
  return {
    id: entry.id,
    when: when.label,
    sortKey: when.sortKey,
    who: entry.actor,
    asRole,
    what: entry.event,
    type: when.month === SETUP_MONTH ? 'onboarding' : entry.tab,
    entry,
  };
}

/** Rows newest first. Rows at the same minute keep the order they were given in (newest first). */
export function toLogRows(entries: readonly LogEntry[]): LogRowView[] {
  return entries
    .map((e, i) => ({ row: toLogRow(e), i }))
    .sort((a, b) => b.row.sortKey - a.row.sortKey || a.i - b.i)
    .map((x) => x.row);
}
