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

/**
 * Something open inside the page that owns its own Escape (fix round 3): a menu, a popover, a
 * dialog other than the tour's card, an object or connector being dragged. While one is open,
 * Escape closes it and stops there; the tour ends only on an Escape with nothing else open.
 */
export const INNER_LAYER_SELECTOR = [
  '[role="menu"]',
  '[role="listbox"]:not([data-always-open])',
  '[role="dialog"]:not([data-tour-card]):not([data-tour-layer])',
  '[role="alertdialog"]',
  '[aria-modal="true"]:not([data-tour-layer])',
  '.react-flow__connectionline',
].join(', ');

export function innerLayerOpen(doc: Pick<Document, 'querySelector' | 'body'>): boolean {
  if (doc.body?.classList.contains('fe-dragging-object') || doc.body?.classList.contains('fe-connector-dragging')) return true;
  return Boolean(doc.querySelector(INNER_LAYER_SELECTOR));
}

/**
 * A step the person can do by hand moves the tour on when they do it (fix round 3): the screen
 * says what was done (`tourDid`), and the open step that waits for it goes to the next card.
 * Keyed by track id and step number.
 */
export const TOUR_DID_EVENT = 'wc-tour-did';
export type TourDeed = 'flow-insert' | 'flow-connect' | 'flow-arrange';
export const TOUR_STEP_DONE_ON: Readonly<Record<string, TourDeed>> = {
  'admin-workflow:3': 'flow-insert',
  'admin-workflow:4': 'flow-connect',
  'admin-workflow:5': 'flow-arrange',
};

export function tourStepDoneOn(trackId: string, stepNumber: number): TourDeed | undefined {
  return TOUR_STEP_DONE_ON[`${trackId}:${stepNumber}`];
}

export function tourDid(deed: TourDeed): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<TourDeed>(TOUR_DID_EVENT, { detail: deed }));
}
