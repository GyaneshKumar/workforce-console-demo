import type { OperationalCase } from '../types/console';

/**
 * The cases the console reads in the mode it is in. On the first day after go-live
 * (`firstDayIds` given) only the first day's cases exist, and they are listed; in the daily
 * story every case is read as seeded (the first day's records stay unlisted there).
 * Home, the Inbox, the Cases list and both badges read this set through `casesVisibleTo`,
 * so they always agree.
 */
export function casesInView<T extends OperationalCase>(cases: readonly T[], firstDayIds: readonly string[] | null): T[] {
  if (!firstDayIds) return [...cases];
  const ids = new Set(firstDayIds);
  return cases.filter((c) => ids.has(c.id)).map((c) => ({ ...c, listed: true }));
}

/** Listed cases only: what the Cases list shows and its badge counts. */
export function listedCases<T extends OperationalCase>(cases: readonly T[]): T[] {
  return cases.filter((c) => c.listed !== false);
}
