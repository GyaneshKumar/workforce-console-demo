import { FIRST_DAY_CLOCK } from '../data/firstDayCase';
import { S2P_STORY } from '../data/s2pStory';

// The one demo clock (rohan-s2p-process.md sections 3.1 and 4.2). The story starts at 11:30.
// "Tembusu evidence received" in Demo controls moves it to 14:10, "Move time forward" in Demo
// controls moves it on by hours, and Reset demo moves it back. Time-left chips, the times written
// on Activity and Logs lines, escalation and the evidence switch all read it. App subscribes
// (useDemoClock in useCaseLifecycle), so every screen re-renders when it moves. The real clock
// is never read for case time.
//
// R9: on the first day after go-live (set-up mode, Mon 15 June) the console reads the first
// day's clock instead, so decision times on Activity and Logs and the Home header use the set-up
// date. Leaving the first day returns to the daily story's clock where it was.

let current: string = S2P_STORY.now;
/** The first day's clock while the console shows the first day after go-live, else null. */
let firstDay: string | null = null;
/** The clock the set-up mode started from: the first day's, or the set-up date's before go-live. */
let firstDayBase: string | null = null;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((l) => l());

/** The demo time now, ISO local "YYYY-MM-DDTHH:MM". */
export function demoNow(): string {
  return firstDay ?? current;
}

/**
 * Moves the demo clock. Never backwards, except through `resetDemoClock`. On the first day it
 * moves the first day's clock, and never into the daily story.
 */
export function setDemoNow(isoLocal: string): void {
  if (firstDay !== null) {
    if (isoLocal > firstDay && isoLocal < current) {
      firstDay = isoLocal;
      emit();
    }
    return;
  }
  if (isoLocal > current) {
    current = isoLocal;
    emit();
  }
}

/** The first day after go-live on (its clock starts at `FIRST_DAY_CLOCK`) or off (the daily story). */
export function setFirstDayClock(on: boolean, at: string = FIRST_DAY_CLOCK): void {
  const base = on ? at : null;
  if (base === firstDayBase) return;
  firstDayBase = base;
  firstDay = base;
  emit();
}

/** Reset demo: back to the story's 11:30, out of the first day. */
export function resetDemoClock(): void {
  if (current === S2P_STORY.now && firstDay === null) return;
  current = S2P_STORY.now;
  firstDay = null;
  firstDayBase = null;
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
 * moves past midnight or the presenter goes to Day 2 (whichever is later). On the first day
 * after go-live it counts from that day: "Day 1 - Mon 15 Jun".
 */
export function demoDayChip(businessDay = 1, iso = demoNow()): string {
  // Any time before the daily story is the first day after go-live (set-up mode).
  const onFirstDay = iso.slice(0, 10) < S2P_STORY.now.slice(0, 10);
  const start = utcDay((onFirstDay ? FIRST_DAY_CLOCK : S2P_STORY.now).slice(0, 10)).getTime();
  const elapsed = Math.round((utcDay(iso.slice(0, 10)).getTime() - start) / DAY_MS);
  const days = onFirstDay ? Math.max(0, elapsed) : Math.max(businessDay - 1, elapsed);
  return `Day ${days + 1} - ${fmt(new Date(start + days * DAY_MS), { weekday: 'short', day: 'numeric', month: 'short' })}`;
}

/** Inbox's day line on the demo clock: "TUESDAY 17 NOVEMBER · SOURCE TO PAY". */
export function demoTodayLabel(iso = demoNow()): string {
  const day = fmt(utcDay(iso.slice(0, 10)), { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase();
  return [day, ...S2P_STORY.todayLabel.split(' · ').slice(1)].join(' · ');
}
