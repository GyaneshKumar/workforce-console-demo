import { SETUP_STAGES, type SetupState } from '../data/setupData';

/**
 * OP-01: the app opens on the live sample organisation (Norvik on Tuesday 17 November, the daily
 * story). The empty organisation (Norvik on Monday 1 June, set-up) is entered only by choice, and
 * the live sample is kept aside while it is open, so returning restores it exactly as it was.
 */
export type OrgStateKind = 'live-sample' | 'being-set-up' | 'own-set-up-live';

export function orgStateOf(setup: Pick<SetupState, 'running' | 'stage' | 'goLive'>): OrgStateKind {
  if (!setup.running) return 'live-sample';
  return setup.goLive.carriedOutById ? 'own-set-up-live' : 'being-set-up';
}

/** The top bar chip (Iris, 8 Dec, OP-01 table and rule 5). */
export function orgChipLabel(setup: Pick<SetupState, 'running' | 'stage' | 'goLive'>): string {
  const kind = orgStateOf(setup);
  if (kind === 'live-sample') return 'Sample organisation · live';
  if (kind === 'own-set-up-live') return 'Sample organisation · your set-up · live';
  return `Sample organisation · being set up · stage ${Math.min(setup.stage + 1, SETUP_STAGES.length)}`;
}

export type OrgChipAction = 'return-to-live' | 'restart-setup';

/** The chip's menu: only outside the live sample. */
export function orgChipMenu(setup: Pick<SetupState, 'running' | 'stage' | 'goLive'>): { action: OrgChipAction; label: string }[] {
  const kind = orgStateOf(setup);
  if (kind === 'live-sample') return [];
  if (kind === 'own-set-up-live') return [{ action: 'return-to-live', label: 'Return to the November sample' }];
  return [
    { action: 'return-to-live', label: 'Return to the live sample organisation' },
    { action: 'restart-setup', label: 'Start set-up again' },
  ];
}

/** Rule 3: the one confirmation before the empty organisation opens. */
export const EMPTY_ORG_CONFIRM = {
  title: 'Start from an empty organisation?',
  body: 'Your live sample organisation is kept and you can return to it at any time.',
  confirm: 'Start from an empty organisation',
} as const;

/** Rule 4: leaving the set-up tour midway. */
export const LEAVE_SETUP_TOUR = {
  title: 'Leave the set-up tour?',
  keep: 'Keep setting up by hand',
  back: 'Return to the live sample organisation',
} as const;

/** Rule 6: the first-open strip, shown once. */
export const FIRST_OPEN_STRIP_KEY = 'wc_first_open_strip_seen_v1';
export const FIRST_OPEN_STRIP = {
  text: 'You are exploring a sample organisation with illustrative data.',
  links: ['Take a tour', 'Set up from empty', 'Switch person'],
} as const;

/** The two stored states: which one is open, and the live sample kept aside while the empty one is open. */
export interface OrgStore<L> {
  open: 'live-sample' | 'empty';
  kept: L | null;
}

/** First open, a reload with no saved state, and Reset demo: the live sample. */
export function initialOrgStore<L>(): OrgStore<L> {
  return { open: 'live-sample', kept: null };
}

/** Keeps the live sample aside. Already in the empty organisation: the kept live sample stays as it was. */
export function enterEmptyOrganisation<L>(store: OrgStore<L>, live: L): OrgStore<L> {
  if (store.open === 'empty') return store;
  return { open: 'empty', kept: live };
}

/** Back to the live sample: what was kept, to restore, and the store with nothing kept. */
export function returnToLiveSample<L>(store: OrgStore<L>): { store: OrgStore<L>; restore: L | null } {
  return { store: initialOrgStore<L>(), restore: store.open === 'empty' ? store.kept : null };
}
