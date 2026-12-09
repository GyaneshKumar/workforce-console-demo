// QA no-holder 3, item 1 (Kiran section 13): starting the set-up tour in a new organisation that
// has any set-up progress always asks first ("Continue from stage N", "Start again", "Cancel").
// Nothing here changes set-up state: the tour only starts, or the state is only cleared, once
// the person chooses. Pure: no React.

import type { TourTrackConfig } from '../types/console';
import { SETUP_STAGES, isSetupTourAction, type LogChainCheck, type SetupState } from './setupData';
import { isSetupTourMove, tourActionDone } from './setupTourMoves';

/** Whether the new organisation has any set-up progress, by hand or by tour, live or not. */
export function setupHasProgress(state: SetupState): boolean {
  if (!state.running) return false;
  return state.stage > 0 || state.directory.syncCount > 0 || Boolean(state.goLive.carriedOutById);
}

/**
 * SU-07: where the set-up tour joins: the first step whose action is not done yet (from its Inbox
 * row when it is a case). When every remaining action is done or cannot be made by the tour's
 * persona (a role left without a holder), the first step of the stage set-up stands at.
 * Null once go-live is carried out, or before set-up has started.
 */
export function setupTourContinueIndex(state: SetupState, track: TourTrackConfig, log: LogChainCheck = null): number | null {
  if (!state.running || state.goLive.carriedOutById || !setupHasProgress(state)) return null;
  const i = track.steps.findIndex((step) => {
    const a = step.action;
    if (!a || !(isSetupTourAction(a) || isSetupTourMove(a))) return false;
    return !tourActionDone(state, a, step.personaId ?? track.personaId, log);
  });
  if (i >= 0) return track.steps[i].inbox?.at === 'case' && track.steps[i - 1]?.inbox?.at === 'inbox' ? i - 1 : i;
  const stageId = SETUP_STAGES[Math.min(state.stage, SETUP_STAGES.length - 1)]?.id;
  const atStage = track.steps.findIndex((step) => step.setupStageId === stageId);
  return atStage >= 0 ? atStage : null;
}

export type SetupTourStartChoice =
  | { kind: 'start' }
  | { kind: 'ask'; continueIndex: number | null; continueStage: number | null };

/** What choosing Tour > "Set up a new organisation" does: start at once only when nothing was set up. */
export function setupTourStartChoice(state: SetupState, track: TourTrackConfig, log: LogChainCheck = null): SetupTourStartChoice {
  if (!setupHasProgress(state)) return { kind: 'start' };
  const continueIndex = setupTourContinueIndex(state, track, log);
  return { kind: 'ask', continueIndex, continueStage: continueIndex === null ? null : Math.min(state.stage + 1, SETUP_STAGES.length) };
}
