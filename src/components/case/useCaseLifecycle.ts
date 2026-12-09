import { useCallback, useRef, useSyncExternalStore, type Dispatch, type SetStateAction } from 'react';
import { addHoursIso } from '../../access/route';
import { getDigitalEmployeeProfile } from '../../data/employeeRoster';
import { PEOPLE } from '../../data/mockData';
import { demoNow, resetDemoClock, setDemoNow, subscribeDemoClock } from '../../utils/demoClock';
import {
  advanceTo,
  claim,
  dayAndTime,
  decideCase,
  lifecycleLogEntries,
  release,
  takeOver,
  type LifecycleResult,
} from '../../domain/caseLifecycle';
import { completeRequest, type RequestOutcome } from '../../domain/caseRequests';
import type { AccessPerson } from '../../access/can';
import type { CallBack } from '../../domain/decide';
import type { LogEntry, OperationalCase } from '../../types/console';

const employeeName = (id: string) => getDigitalEmployeeProfile(id)?.name ?? id;

/**
 * K5 and K6 in App: the demo clock, and Take this case, Release, Take over, Decide and Move
 * time forward, each through the pure functions in src/domain/caseLifecycle.ts. Every step
 * writes its Logs rows (real actor and role). The clock is the one demo clock in
 * src/utils/demoClock.ts: it starts at the story's 11:30 and moves only when the presenter moves
 * it (Move time forward, the evidence switch); the real clock is never read for case time.
 */
export function useCaseLifecycle(input: {
  cases: OperationalCase[];
  setCases: Dispatch<SetStateAction<OperationalCase[]>>;
  setLogs: Dispatch<SetStateAction<LogEntry[]>>;
  toast: (text: string) => void;
  /** K8: is this digital employee stopped? It then raises no case and writes no line; people still decide. */
  isStopped?: (employeeId: string) => boolean;
  /** Access spec section 14.3 points 4 and 5: disabled for the organisation; its requests wake nothing. */
  isDisabled?: (employeeId: string) => boolean;
}) {
  const { cases, setCases, setLogs, toast, isStopped, isDisabled } = input;
  const now = useSyncExternalStore(subscribeDemoClock, demoNow);
  const seq = useRef(0);

  const commit = useCallback(
    (result: LifecycleResult, kind: string): result is Extract<LifecycleResult, { ok: true }> => {
      if (!result.ok) {
        toast(result.why);
        return false;
      }
      seq.current += 1;
      setCases(result.cases);
      setLogs((prev) => [
        ...lifecycleLogEntries(result.events, result.cases, PEOPLE, employeeName, `log-${kind}-${seq.current}`),
        ...prev,
      ]);
      return true;
    },
    [setCases, setLogs, toast],
  );

  const take = useCallback(
    (caseId: string, person: AccessPerson) => commit(claim(cases, caseId, person, now, PEOPLE), 'claim'),
    [cases, now, commit],
  );
  const releaseCase = useCallback(
    (caseId: string, person: AccessPerson) => commit(release(cases, caseId, person, now, PEOPLE), 'release'),
    [cases, now, commit],
  );
  const takeOverCase = useCallback(
    (caseId: string, person: AccessPerson, reason: string) =>
      commit(takeOver(cases, caseId, person, reason, now, PEOPLE), 'takeover'),
    [cases, now, commit],
  );
  /** The decision as it would be written now, without writing it: for refusing before the undo starts. */
  const check = useCallback(
    (caseId: string, person: AccessPerson, outcomeId: string, reason: string, callBack?: CallBack) =>
      decideCase(cases, caseId, person, outcomeId, reason, now, PEOPLE, { ...(callBack ? { callBack } : {}), ...(isStopped ? { isStopped } : {}) }),
    [cases, now, isStopped],
  );
  const decideNow = useCallback(
    (
      caseId: string,
      person: AccessPerson,
      outcomeId: string,
      reason: string,
      /** The tour's Next: take the case first when the person has not, in the same step. R8: the call-back fields. */
      options: { claimFirst?: boolean; callBack?: CallBack } = {},
    ) => {
      // QA: a decision is stamped with the demo clock at the moment it is recorded (after the
      // undo), never the time the page last rendered; its follow-on entries carry the same time.
      const at = demoNow();
      let base: readonly OperationalCase[] = cases;
      const target = cases.find((c) => c.id === caseId);
      if (options.claimFirst && target && !target.claimedBy) {
        const claimed = claim(cases, caseId, person, at, PEOPLE);
        if (!commit(claimed, 'claim')) return null;
        base = claimed.cases;
      }
      const result = decideCase(base, caseId, person, outcomeId, reason, at, PEOPLE, {
        ...(options.callBack ? { callBack: options.callBack } : {}),
        ...(isStopped ? { isStopped } : {}),
      });
      return commit(result, 'decision') ? result : null;
    },
    [cases, commit, isStopped],
  );
  /** K6 "Move time forward": the clock moves, then time limits and Sent back returns are applied. */
  const moveTimeForward = useCallback(
    (hours: number, keep?: (c: OperationalCase) => boolean) => {
      const next = addHoursIso(now, hours);
      // `keep`: cases on another clock (the first day's, after leaving it) that this move leaves as they are.
      const moving = keep ? cases.filter((c) => !keep(c)) : cases;
      const moved = advanceTo(moving, next, PEOPLE);
      const byId = new Map(moved.cases.map((c) => [c.id, c]));
      const advanced = { cases: cases.map((c) => byId.get(c.id) ?? c), events: moved.events };
      setDemoNow(next);
      seq.current += 1;
      setCases(advanced.cases);
      setLogs((prev) => [
        ...lifecycleLogEntries(advanced.events, advanced.cases, PEOPLE, employeeName, `log-clock-${seq.current}`),
        ...prev,
      ]);
      const escalated = advanced.events.filter((e) => e.outcome === 'Escalated').length;
      toast(
        `Demo clock is ${dayAndTime(next)}.${escalated > 0 ? ` ${escalated} ${escalated === 1 ? 'case' : 'cases'} moved to the role above.` : ''}`,
      );
    },
    [cases, now, setCases, setLogs, toast],
  );
  /** Access spec section 10, R14: "Done" or "Cannot do" on a request in the Inbox. */
  const completeRequestNow = useCallback(
    (caseId: string, requestId: string, person: AccessPerson, outcome: RequestOutcome, reason: string) =>
      commit(completeRequest(cases, caseId, requestId, person, outcome, reason, now, PEOPLE, { isDisabled }), 'request'),
    [cases, now, commit, isDisabled],
  );
  const reset = useCallback(() => resetDemoClock(), []);

  return { now, take, release: releaseCase, takeOver: takeOverCase, check, decideNow, moveTimeForward, completeRequest: completeRequestNow, reset };
}
