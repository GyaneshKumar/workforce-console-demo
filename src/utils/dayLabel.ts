// Day labels written from one ISO date, so every screen that names a set-up day reads the same value.

const utc = (isoDay: string) => new Date(`${isoDay.slice(0, 10)}T00:00:00Z`);
const fmt = (isoDay: string, o: Intl.DateTimeFormatOptions) => utc(isoDay).toLocaleDateString('en-GB', { ...o, timeZone: 'UTC' }).replace(',', '');

/** "Mon 15 Jun". */
export function dayShort(isoDay: string): string {
  return fmt(isoDay, { weekday: 'short', day: 'numeric', month: 'short' });
}

/** "Monday 15 June". */
export function dayLong(isoDay: string): string {
  return fmt(isoDay, { weekday: 'long', day: 'numeric', month: 'long' });
}

/** "Mon 15 June". */
export function dayShortWeekdayLongMonth(isoDay: string): string {
  return `${fmt(isoDay, { weekday: 'short' })} ${fmt(isoDay, { day: 'numeric', month: 'long' })}`;
}

/** The ISO day `days` after `isoDay`. */
export function addDays(isoDay: string, days: number): string {
  return new Date(utc(isoDay).getTime() + days * 86_400_000).toISOString().slice(0, 10);
}
