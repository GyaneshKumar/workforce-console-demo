import { TOUR_TRACKS } from '../data/mockData';
import { isSetupTourAction, startSetup, type SetupLogDraft, type SetupState } from '../data/setupData';
import { isSetupTourMove, runTourStepAction } from '../data/setupTourMoves';
import { isoFromDateLabel } from '../audit/ledger';
import type { LogDraft } from '../types/console';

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
  /** Who was signed in when each entry was written (same order as `logs`). */
  actorIds: string[];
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
    state = r.next;
    const personId = step.personaId ?? track.personaId;
    for (const log of [r.log, ...(r.more ?? [])]) {
      logs.push(log);
      actorIds.push(personId);
    }
  }
  return { state, logs, actorIds };
}

let cached: SetupReplay | null = null;

/** The replay is pure and the same every time: worked out once. */
export function sampleSetupReplay(): SetupReplay {
  cached ??= replaySetupWithDefaults();
  return cached;
}

const SET_UP_START = '2026-06-01T09:00';

/**
 * The sample's June entries, as the set-up wrote them: they start the sample's log chain and the
 * November story follows in the same chain. An entry with no date of its own keeps the date of the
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
