import { useCallback, useEffect, useRef, useState } from 'react';
import { S2P_STORY } from '../../data/s2pStory';
import { clockTime } from '../../utils/caseView';
import type { RoleId } from '../../types/access';
import type { CaseDecisionOutcome, PersonProfile } from '../../types/console';

/** Seconds a decision waits before it is written, so it can be undone (UI-03). */
export const UNDO_SECONDS = 10;

/** A decision pressed on a case page and not yet written. */
export interface PendingDecision {
  caseId: string;
  decision: CaseDecisionOutcome;
  /** The outcome id passed to decide() (src/domain/decide.ts): the case type's own, or approve, send-back, reject. */
  outcomeId: string;
  /** The role the person decides in now (the case's current deciding role). */
  roleId?: RoleId;
  /** The choice as pressed: "Send back". */
  label: string;
  reason: string;
  /** Who pressed it and the role they decided in, captured at the press. */
  person: PersonProfile;
  roleName: string;
  /** Date.now() at which it is written. */
  writeAt: number;
}

/** A decision that was written, with the clock time it was written at ("14:02"). */
export interface WrittenDecision extends PendingDecision {
  writtenAt: string;
}

/**
 * Holds one pending decision. It is written through `write` after UNDO_SECONDS unless undone.
 * Lives in App, so leaving the case page does not lose or cancel it. Starting a second
 * decision writes the first at once.
 */
export function usePendingDecision(
  write: (decision: PendingDecision) => void,
  /** The demo clock, ISO local time; the story's 11:30 when left out. */
  now: string = S2P_STORY.now,
) {
  const [pending, setPending] = useState<PendingDecision | null>(null);
  const [written, setWritten] = useState<WrittenDecision[]>([]);
  const writeRef = useRef(write);
  const nowRef = useRef(now);
  useEffect(() => {
    writeRef.current = write;
    nowRef.current = now;
  }, [write, now]);
  const commit = useCallback((decision: PendingDecision) => {
    writeRef.current(decision);
    // The demo clock, not the real one.
    const writtenAt = clockTime(nowRef.current);
    setWritten((prev) => [{ ...decision, writtenAt }, ...prev]);
  }, []);

  useEffect(() => {
    if (!pending) return;
    const timer = window.setTimeout(() => {
      setPending(null);
      commit(pending);
    }, Math.max(0, pending.writeAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [pending, commit]);

  const start = useCallback(
    (next: Omit<PendingDecision, 'writeAt'>) => {
      if (pending) commit(pending);
      setPending({ ...next, writeAt: Date.now() + UNDO_SECONDS * 1000 });
    },
    [pending, commit]
  );
  const undo = useCallback(() => setPending(null), []);
  /** Reset demo: drop the pending decision without writing it, and forget written ones. */
  const reset = useCallback(() => {
    setPending(null);
    setWritten([]);
  }, []);

  return { pending, written, start, undo, reset };
}
