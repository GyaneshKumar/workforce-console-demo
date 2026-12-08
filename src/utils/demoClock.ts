import { S2P_STORY } from '../data/s2pStory';

// The demo clock (rohan-s2p-process.md sections 3.1 and 4.2). The story starts at 11:30;
// "Tembusu evidence received" in Demo controls moves it to 14:10, and Reset demo moves it
// back. Time-left chips and the times written on Activity lines read it. It only changes in
// the same event handler as a React state update, so every screen re-renders with it.

let current: string = S2P_STORY.now;

/** The demo time now, ISO local "YYYY-MM-DDTHH:MM". */
export function demoNow(): string {
  return current;
}

/** Moves the demo clock. Never backwards, except through `resetDemoClock`. */
export function setDemoNow(isoLocal: string): void {
  if (isoLocal > current) current = isoLocal;
}

/** Reset demo: back to the story's 11:30. */
export function resetDemoClock(): void {
  current = S2P_STORY.now;
}
