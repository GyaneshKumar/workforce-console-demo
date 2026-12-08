import { TOUR_TRACKS } from '../data/mockData';
import { NORVIK_DIRECTORY, NORVIK_STORY_GROUPS } from '../data/setup/norvikDirectory';
import { choiceOf, suggestGroups } from '../access/groupMapping';
import { isSetupTourAction, setGroupKeep, startSetup, translateGroup, type SetupLogDraft, type SetupState } from '../data/setupData';
import { isSetupTourMove, runTourStepAction } from '../data/setupTourMoves';
import { isoFromDateLabel } from '../audit/ledger';
import type { LogDraft } from '../types/console';
import { replayAfterGoLive, type StageGoLiveRecord } from './afterGoLive';

/**
 * OP-01 rule 2, in the limited form Kiran agreed (K19): the sample organisation's Organisation
 * pages and its June log entries come from replaying the set-up functions with the default
 * choices, the same ones the "Set up a new organisation" tour makes when run with Next only.
 * `can()` keeps reading the existing seed; a test asserts the two agree.
 */
export interface SetupReplay {
  /** The state at the end: set-up's go-live carried out, then the events after go-live (afterGoLive.ts). */
  state: SetupState;
  /** The June log entries, in the order they were written. */
  logs: SetupLogDraft[];
  /** Who was signed in when each entry was written (same order as `logs`). */
  actorIds: string[];
  /** The first `setUpLogCount` entries are set-up's (June); the rest are the dated events after go-live. */
  setUpLogCount: number;
  /** Later stages that went live after set-up's Invoice go-live, in date order. */
  laterGoLives: StageGoLiveRecord[];
}

/**
 * The one choice of the replay that set-up does not suggest (Kiran 9.4, ruling of 8 December):
 * the North America buyers group has no "SG-" prefix, so set-up never suggests it; the presenter
 * finds it by search, keeps it and translates it to Buyer. The tour makes this choice on Next
 * (`tourChooseGroups`, `tourTranslateRoles`); the replay names it here, makes it explicitly with
 * the screen's own functions, and refuses to run if the group were ever suggested.
 */
export const REPLAY_FOUND_BY_SEARCH = {
  groupId: NORVIK_STORY_GROUPS.foundBySearch,
  roleId: 'buyer',
  /** Kept after the groups are chosen; translated after the roles are translated. */
  keepAfter: 'setup-choose-groups',
  translateAfter: 'setup-translate-roles',
} as const;

function applyFoundBySearch(state: SetupState, action: string): SetupState {
  const { groupId, roleId, keepAfter, translateAfter } = REPLAY_FOUND_BY_SEARCH;
  if (action === keepAfter) {
    if (suggestGroups(NORVIK_DIRECTORY)[groupId]) throw new Error(`${groupId} must be found by search, not suggested`);
    return choiceOf(state.groups, groupId).keep ? state : setGroupKeep(state, groupId, true);
  }
  if (action === translateAfter && choiceOf(state.groups, groupId).roleId !== roleId) return translateGroup(state, groupId, roleId);
  return state;
}

export function replaySetupWithDefaults(): SetupReplay {
  const track = TOUR_TRACKS.find((t) => t.id === 'new-organisation');
  if (!track) throw new Error('The set-up tour is missing');
  let state = startSetup();
  const logs: SetupLogDraft[] = [];
  const actorIds: string[] = [];
  for (const step of track.steps) {
    const action = step.action;
    if (!action || !(isSetupTourAction(action) || isSetupTourMove(action))) continue;
    const r = runTourStepAction(state, action, step.personaId ?? track.personaId);
    if (!r.ok) throw new Error(`Set-up replay refused at step ${step.stepNumber} (${action}): ${r.reason}`);
    state = applyFoundBySearch(r.next, action);
    const personId = step.personaId ?? track.personaId;
    for (const log of [r.log, ...(r.more ?? [])]) {
      logs.push(log);
      actorIds.push(personId);
    }
  }
  const setUpLogCount = logs.length;
  // After go-live, up to the sample's day: the dated events, through the same functions.
  const after = replayAfterGoLive(state);
  for (const step of after.steps) {
    logs.push(step.log);
    actorIds.push(step.actorId);
  }
  return { state: after.state, logs, actorIds, setUpLogCount, laterGoLives: after.goLives };
}

let cached: SetupReplay | null = null;

/** The replay is pure and the same every time: worked out once. */
export function sampleSetupReplay(): SetupReplay {
  cached ??= replaySetupWithDefaults();
  return cached;
}

const SET_UP_START = '2026-06-01T09:00';

/**
 * The sample's June entries, as the set-up wrote them, then the dated events after go-live
 * (September): they start the sample's log chain and the November story follows in the same chain. An entry with no date of its own keeps the date of the
 * one before it, so the chain stays in the order set-up wrote it.
 */
export function sampleJuneLogDrafts(personNameOf: (id: string) => string): LogDraft[] {
  const { logs, actorIds } = sampleSetupReplay();
  let last = SET_UP_START;
  return logs.map((log, i) => {
    const at = (log.timestamp && isoFromDateLabel(log.timestamp, SET_UP_START)) || last;
    last = at;
    const minute = String(i).padStart(3, '0');
    return {
      id: `log-sample-june-${minute}`,
      tab: 'Activity',
      at,
      flow: 'Source to Pay',
      process: 'source-to-pay',
      department: 'Oversight',
      ...(log.actor
        ? { actor: log.actor.name, actorType: log.actor.type, actorRole: log.actor.role }
        : { actor: personNameOf(actorIds[i]), actorType: 'Person' as const, actorPersonId: actorIds[i] }),
      event: log.event,
      outcome: 'Completed',
    };
  });
}
