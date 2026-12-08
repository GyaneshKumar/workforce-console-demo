import type { TourTrackConfig } from '../types/console';

/** What a key press does while a guided tour is open. */
export type TourKeyAction = 'next' | 'back' | 'end' | null;

export interface TourKeyInput {
  key: string;
  altKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  /** The focused element's tag name, upper case ("INPUT", "BUTTON"). */
  targetTag?: string;
  targetEditable?: boolean;
  /** The focused element sits in a widget that uses the arrow keys itself (tabs, radio group, menu, list box). */
  targetInArrowWidget?: boolean;
}

const TYPING_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

/**
 * Arrow Right is Next, Arrow Left is Back, Escape ends the tour. A key typed into a field, a
 * key with a modifier (Alt+Left is the browser's back) and an arrow inside a widget that uses
 * arrows itself are left to the page.
 */
export function tourKeyAction(input: TourKeyInput): TourKeyAction {
  if (input.altKey || input.ctrlKey || input.metaKey) return null;
  const typing = Boolean(input.targetEditable) || (input.targetTag ? TYPING_TAGS.has(input.targetTag) : false);
  if (input.key === 'Escape') return typing ? null : 'end';
  if (typing || input.targetInArrowWidget || input.shiftKey) return null;
  if (input.key === 'ArrowRight') return 'next';
  if (input.key === 'ArrowLeft') return 'back';
  return null;
}

/** Widgets whose own keyboard handling uses the arrow keys. */
export const ARROW_WIDGET_SELECTOR =
  '[role="tablist"], [role="radiogroup"], [role="menu"], [role="menubar"], [role="listbox"], [role="slider"], [role="tree"], [role="grid"]';

/** A track whose steps change the demo (decide a case, make evidence arrive) restarts from a reset demo. */
export function tourChangesDemo(track: Pick<TourTrackConfig, 'steps'>): boolean {
  return track.steps.some((s) => s.action !== undefined);
}
