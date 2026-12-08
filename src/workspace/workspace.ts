import type { LogDraft, OperationalCase } from '../types/console';
import { FIRST_DAY_LOG_DAY } from '../data/setupData';

/**
 * K19 (Kiran 11): two workspaces that never mix. The sample organisation (Norvik after go-live,
 * the seeded story) opens by default; the new organisation starts empty and exists only once
 * someone starts a set-up. Every piece of per-organisation state belongs to exactly one of them.
 * The app holds the active workspace's state in its screens' state and the other workspaces'
 * state here; handlers and `can()` read only the active one, and no function here takes data
 * from two workspaces at once.
 */
export type WorkspaceId = 'sample' | 'new-org';

export interface Workspace {
  id: WorkspaceId;
  name: string;
  kind: 'sample' | 'set-up';
  status: 'live' | 'setting-up';
}

export const WORKSPACE_IDS: readonly WorkspaceId[] = ['sample', 'new-org'];

/** Browser storage key of one workspace: `wc_sample_ledger_v1`, `wc_new-org_ledger_v1`. */
export function workspaceStorageKey(id: WorkspaceId, name: string, version = 1): string {
  return `wc_${id}_${name}_v${version}`;
}

/** The workspaces and which one is open. The active one's entry is the state it had when last left (or null while open). */
export interface WorkspaceStore<S> {
  activeWorkspaceId: WorkspaceId;
  workspaces: Record<WorkspaceId, S | null>;
}

/** First open, and a reload with no saved state: the sample is open and the new organisation does not exist. */
export function initialWorkspaceStore<S>(): WorkspaceStore<S> {
  return { activeWorkspaceId: 'sample', workspaces: { sample: null, 'new-org': null } };
}

/** Whether a set-up has been started (the new organisation exists). */
export function newOrganisationExists<S>(store: WorkspaceStore<S>): boolean {
  return store.activeWorkspaceId === 'new-org' || store.workspaces['new-org'] !== null;
}

/**
 * Switching is an explicit action, never logged as a business event. Keeps the state of the
 * workspace being left (`leaving`, read from the active workspace only) and returns the state
 * held for the one opened: null when it has none yet (the sample at its start, a new organisation
 * not started).
 */
export function switchWorkspace<S>(store: WorkspaceStore<S>, leaving: S, to: WorkspaceId): { store: WorkspaceStore<S>; open: S | null } {
  if (to === store.activeWorkspaceId) return { store, open: null };
  const workspaces = { ...store.workspaces, [store.activeWorkspaceId]: leaving, [to]: null };
  return { store: { activeWorkspaceId: to, workspaces }, open: store.workspaces[to] };
}

/** Reset applies to one workspace and never touches the other. */
export function resetWorkspace<S>(store: WorkspaceStore<S>, id: WorkspaceId): WorkspaceStore<S> {
  return { ...store, workspaces: { ...store.workspaces, [id]: null } };
}

/** The state held for a workspace that is not open (never the active one: that lives in the screens). */
export function heldState<S>(store: WorkspaceStore<S>, id: WorkspaceId): S | null {
  return id === store.activeWorkspaceId ? null : store.workspaces[id];
}

// --- Rehearsal (Kiran 11.2) ---

export const REHEARSAL_OUTCOME = 'Closed at go-live, rehearsal';

/** The parts of a workspace's state that go-live closes. */
export interface RehearsalHolder<C extends Pick<OperationalCase, 'status' | 'rehearsal' | 'closedOutcome'>> {
  cases: C[];
}

/** Open rehearsal items: counted on the "What go-live closes" card before signing. */
export function openRehearsalCount<C extends Pick<OperationalCase, 'rehearsal' | 'closedOutcome'>>(cases: readonly C[]): number {
  return cases.filter((c) => c.rehearsal === true && c.closedOutcome === undefined).length;
}

/**
 * One step at go-live closes the rehearsal: open rehearsal cases are closed with the outcome
 * "Closed at go-live, rehearsal". Nothing is deleted; the log entry says how many.
 */
export function closeRehearsal<C extends Pick<OperationalCase, 'status' | 'rehearsal' | 'closedOutcome'>, S extends RehearsalHolder<C>>(
  state: S,
  at: string,
): { state: S; closed: number; log: LogDraft } {
  let closed = 0;
  const cases = state.cases.map((c) => {
    if (c.rehearsal !== true || c.closedOutcome !== undefined) return c;
    closed += 1;
    return { ...c, status: 'Resolved' as const, closedOutcome: REHEARSAL_OUTCOME };
  });
  return {
    state: { ...state, cases },
    closed,
    log: {
      id: `log-rehearsal-closed-${at}`,
      tab: 'Activity',
      flow: 'Source to Pay',
      process: 'source-to-pay',
      department: 'Oversight',
      actor: 'Go-live',
      actorType: 'System',
      event: `Go-live for Invoice. ${closed} rehearsal ${closed === 1 ? 'case' : 'cases'} closed. Counts start from zero.`,
      outcome: 'Completed',
      at,
    },
  };
}

/** What every Inbox, badge, count and Home figure reads: never a rehearsal item. */
export function withoutRehearsal<C extends Pick<OperationalCase, 'rehearsal'>>(cases: readonly C[]): C[] {
  return cases.filter((c) => c.rehearsal !== true);
}

/** The "Rehearsal" filter on Cases and Logs. */
export function rehearsalOnly<C extends Pick<OperationalCase, 'rehearsal'>>(cases: readonly C[]): C[] {
  return cases.filter((c) => c.rehearsal === true);
}

// --- Wording (Iris, ruling on OP-01) ---

export const SAMPLE_NAME = 'Norvik Technologies';

/** The top bar pill. */
export function workspacePillLabel(id: WorkspaceId, setup: { stage: number; live: boolean; stages: number }): string {
  if (id === 'sample') return `${SAMPLE_NAME} · sample organisation`;
  if (setup.live) return `New organisation · live since ${FIRST_DAY_LOG_DAY}`;
  return `New organisation · being set up · stage ${Math.min(setup.stage + 1, setup.stages)}`;
}

export interface WorkspaceMenuRow {
  id: WorkspaceId;
  name: string;
  line: string;
  active: boolean;
}

/** The pill's menu: the two workspaces as rows, the active one ticked, each with one line. */
export function workspaceMenuRows(active: WorkspaceId, newOrgExists: boolean): WorkspaceMenuRow[] {
  return [
    { id: 'sample', name: `${SAMPLE_NAME} · sample organisation`, line: 'Already running. Explore anything.', active: active === 'sample' },
    { id: 'new-org', name: 'New organisation', line: newOrgExists ? 'Starts empty. You set it up.' : 'Not started yet', active: active === 'new-org' },
  ];
}

export const START_NEW_ORGANISATION = 'Start a new organisation';

export const WORKSPACE_RESET: Record<WorkspaceId, { action: string; body: string; confirmTitle: string }> = {
  sample: {
    action: 'Restore the sample organisation',
    body: 'Puts every case, decision and setting of the sample back to the start. The new organisation is not touched.',
    confirmTitle: `Restore the sample organisation, ${SAMPLE_NAME}?`,
  },
  'new-org': {
    action: 'Start the new organisation again',
    body: 'Removes everything set up so far in the new organisation. The sample is not touched.',
    confirmTitle: 'Start the new organisation again?',
  },
};

export const FIRST_OPEN_STRIP = {
  text: 'You are exploring a sample organisation with sample data.',
  links: ['Take a tour', START_NEW_ORGANISATION, 'Switch person'],
} as const;

/** Shown once, in the sample. */
export const FIRST_OPEN_STRIP_KEY = workspaceStorageKey('sample', 'first_open_strip_seen');

export const SETUP_TOUR_FIRST_CARD_LINE = 'This tour uses the new organisation. The sample organisation is left as it is.';

/** The last line of Organisation in either workspace. */
export function otherWorkspaceLink(active: WorkspaceId): string {
  return active === 'sample' ? 'Go to the new organisation' : 'Go to the sample organisation';
}

/** The "What go-live closes" card on the go-live case, before and after signing. */
export function goLiveClosesLine(count: number, signed: boolean): string {
  const n = `${count} rehearsal ${count === 1 ? 'case' : 'cases'}`;
  return signed
    ? `${n} ${count === 1 ? 'was' : 'were'} closed. They came from the dry run and the proposes-only trial. Counts started from zero on the first day. Closed cases stay readable under Rehearsal on Cases and Logs.`
    : `${n} will be closed. They came from the dry run and the proposes-only trial. Counts start from zero on the first day. Closed cases stay readable under Rehearsal on Cases and Logs.`;
}

/** Rule 3: the one confirmation before a new organisation is started from the sample. */
export const NEW_ORG_CONFIRM = {
  title: 'Start a new organisation?',
  body: 'The new organisation starts empty, with two invitation accounts. The sample organisation is kept as it is and you can return to it at any time.',
  confirm: START_NEW_ORGANISATION,
} as const;

/** Rule 4: leaving the set-up tour midway. */
export const LEAVE_SETUP_TOUR = {
  title: 'Leave the set-up tour?',
  keep: 'Keep setting up by hand',
  back: 'Go to the sample organisation',
} as const;
