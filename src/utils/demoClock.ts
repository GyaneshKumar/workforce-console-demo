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
