import { S2P_STORY } from '../data/s2pStory';

// The one demo clock (rohan-s2p-process.md sections 3.1 and 4.2). The story starts at 11:30.
// "Tembusu evidence received" in Demo controls moves it to 14:10, "Move time forward" in Demo
// controls moves it on by hours, and Reset demo moves it back. Time-left chips, the times written
// on Activity and Logs lines, escalation and the evidence switch all read it. App subscribes
// (useDemoClock in useCaseLifecycle), so every screen re-renders when it moves. The real clock
// is never read for case time.

let current: string = S2P_STORY.now;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((l) => l());

/** The demo time now, ISO local "YYYY-MM-DDTHH:MM". */
export function demoNow(): string {
  return current;
}

/** Moves the demo clock. Never backwards, except through `resetDemoClock`. */
export function setDemoNow(isoLocal: string): void {
  if (isoLocal > current) {
    current = isoLocal;
    emit();
  }
}

/** Reset demo: back to the story's 11:30. */
export function resetDemoClock(): void {
  if (current === S2P_STORY.now) return;
  current = S2P_STORY.now;
  emit();
}

/** For useSyncExternalStore: called whenever the clock moves. */
export function subscribeDemoClock(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const DAY_MS = 86_400_000;
const utcDay = (isoDay: string) => new Date(`${isoDay}T00:00:00Z`);
const fmt = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString('en-GB', { ...o, timeZone: 'UTC' }).replace(',', '');

/**
 * Home's day chip on the demo clock: "Day 1 - Tue 17 Nov", "Day 2 - Wed 18 Nov" once time
 * moves past midnight or the presenter goes to Day 2 (whichever is later).
 */
export function demoDayChip(businessDay = 1, iso = current): string {
  const start = utcDay(S2P_STORY.now.slice(0, 10)).getTime();
  const days = Math.max(businessDay - 1, Math.round((utcDay(iso.slice(0, 10)).getTime() - start) / DAY_MS));
  return `Day ${days + 1} - ${fmt(new Date(start + days * DAY_MS), { weekday: 'short', day: 'numeric', month: 'short' })}`;
}

/** Inbox's day line on the demo clock: "TUESDAY 17 NOVEMBER · SOURCE TO PAY". */
export function demoTodayLabel(iso = current): string {
  const day = fmt(utcDay(iso.slice(0, 10)), { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase();
  return [day, ...S2P_STORY.todayLabel.split(' · ').slice(1)].join(' · ');
}
