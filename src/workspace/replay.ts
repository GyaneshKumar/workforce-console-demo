import { TOUR_TRACKS } from '../data/mockData';
import { isSetupTourAction, startSetup, type SetupLogDraft, type SetupState } from '../data/setupData';
import { isSetupTourMove, runTourStepAction } from '../data/setupTourMoves';

/**
 * OP-01 rule 2, in the limited form Kiran agreed (K19): the sample organisation's Organisation
 * pages and its June log entries come from replaying the set-up functions with the default
 * choices, the same ones the "Set up a new organisation" tour makes when run with Next only.
 * `can()` keeps reading the existing seed; a test asserts the two agree.
 */
export interface SetupReplay {
  /** The set-up state at the end: go-live carried out, the first day shown. */
  state: SetupState;
  /** The June log entries, in the order they were written. */
  logs: SetupLogDraft[];
}

export function replaySetupWithDefaults(): SetupReplay {
  const track = TOUR_TRACKS.find((t) => t.id === 'new-organisation');
  if (!track) throw new Error('The set-up tour is missing');
  let state = startSetup();
  const logs: SetupLogDraft[] = [];
  for (const step of track.steps) {
    const action = step.action;
    if (!action || !(isSetupTourAction(action) || isSetupTourMove(action))) continue;
    const r = runTourStepAction(state, action, step.personaId ?? track.personaId);
    if (!r.ok) throw new Error(`Set-up replay refused at step ${step.stepNumber} (${action}): ${r.reason}`);
    state = r.next;
    logs.push(r.log, ...(r.more ?? []));
  }
  return { state, logs };
}

let cached: SetupReplay | null = null;

/** The replay is pure and the same every time: worked out once. */
export function sampleSetupReplay(): SetupReplay {
  cached ??= replaySetupWithDefaults();
  return cached;
}
