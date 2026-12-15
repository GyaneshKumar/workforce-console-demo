// QA no-holder 3, item 1 (Kiran section 13): starting the set-up tour in a new organisation that
// has any set-up progress always asks first ("Continue from stage N", "Start again", "Cancel").
// Nothing here changes set-up state: the tour only starts, or the state is only cleared, once
// the person chooses. Pure: no React.

import type { TourTrackConfig } from '../types/console';
import type { RoleId } from '../types/access';
import {
  GO_LIVE_STAGE_NAME,
  SETUP_ORGANISATION_NAME,
  SETUP_STAGES,
  goLiveChecks,
  isSetupTourAction,
  personName,
  setupRoleHolderIds,
  type LogChainCheck,
  type SetupState,
} from './setupData';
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

/** The tour's story holders, from go-live onward, that a choice made by hand may have changed. */
const STORY_HOLDERS: readonly { personId: string; roleId: RoleId }[] = [
  { personId: 'david-patel', roleId: 'ap-lead' },
  { personId: 'claire-bennett', roleId: 'controller' },
];

/**
 * QA no-holder 3, item 4: the set-up tour's cards from go-live onward read from state. Names come
 * from the workspace's holders (the person signed in for the step too); before go-live is carried
 * out, a step after it and the closing card say what blocks go-live, never that it is live.
 */
export function setupTourTrackFromState(track: TourTrackConfig, state: SetupState, log: LogChainCheck = null): TourTrackConfig {
  if (track.id !== 'new-organisation' || !state.running) return track;
  const live = Boolean(state.goLive.carriedOutById);
  const fromGoLive = track.steps.findIndex((st) => st.setupStageId === 'go-live');
  const carryIndex = track.steps.findIndex((st) => st.action === 'setup-carry-out-go-live');
  const open = goLiveChecks(state, log).filter((c) => c.status === 'open');
  const blocks = open.length > 0
    ? `Go-live is blocked: ${open.length} ${open.length === 1 ? 'check is' : 'checks are'} open (${open.map((c) => c.title).join('; ')}).`
    : 'Go-live has not been carried out yet.';
  const steps = track.steps.map((st, i) => {
    let next = st;
    if (fromGoLive >= 0 && i >= fromGoLive) {
      for (const { personId, roleId } of STORY_HOLDERS) {
        const holder = setupRoleHolderIds(state, roleId)[0];
        if (!holder || holder === personId) continue;
        const [from, to] = [personName(personId), personName(holder)];
        const swap = (t: string) => t.split(from).join(to).split(`${from.split(' ')[0]}`).join(to.split(' ')[0]);
        next = {
          ...next,
          title: swap(next.title),
          body: swap(next.body),
          targetLabel: swap(next.targetLabel),
          personaId: next.personaId === personId ? holder : next.personaId,
        };
      }
    }
    // QA 4, item 2: once live, the last card itself says so (before go-live it says what blocks it, below).
    if (live && i === track.steps.length - 1) {
      next = { ...next, body: `${next.body} ${SETUP_ORGANISATION_NAME} is live for ${GO_LIVE_STAGE_NAME}: signed live by two people, and every set-up step is in this one record.` };
    }
    if (!live && carryIndex >= 0 && i > carryIndex) {
      next = { ...next, title: 'Not live yet', targetLabel: 'Not live yet', body: `${blocks} This card shows the first day once go-live is carried out: open Readiness and go-live to finish it.` };
    }
    return next;
  });
  if (live) return { ...track, steps };
  return {
    ...track,
    steps,
    completionTitle: `${SETUP_ORGANISATION_NAME} is not live yet for ${GO_LIVE_STAGE_NAME}`,
    completionBody: `${blocks} Nothing was signed live. Open Readiness and go-live to see each check and what it needs. The sample organisation is where you left it, from the workspace menu.`,
  };
}
