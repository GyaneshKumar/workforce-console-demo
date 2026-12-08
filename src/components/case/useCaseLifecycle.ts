import { useCallback, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { addHoursIso } from '../../access/route';
import { getDigitalEmployeeProfile } from '../../data/employeeRoster';
import { PEOPLE } from '../../data/mockData';
import { S2P_STORY } from '../../data/s2pStory';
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
import type { AccessPerson } from '../../access/can';
import type { LogEntry, OperationalCase } from '../../types/console';

const employeeName = (id: string) => getDigitalEmployeeProfile(id)?.name ?? id;

/**
 * K5 and K6 in App: the demo clock, and Take this case, Release, Take over, Decide and Move
 * time forward, each through the pure functions in src/domain/caseLifecycle.ts. Every step
 * writes its Logs rows (real actor and role). The demo clock starts at the story's 11:30 and
 * moves only when the presenter moves it; the real clock is never read for case time.
 */
export function useCaseLifecycle(input: {
  cases: OperationalCase[];
  setCases: Dispatch<SetStateAction<OperationalCase[]>>;
  setLogs: Dispatch<SetStateAction<LogEntry[]>>;
  toast: (text: string) => void;
}) {
  const { cases, setCases, setLogs, toast } = input;
  const [now, setNow] = useState<string>(S2P_STORY.now);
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
    (caseId: string, person: AccessPerson, outcomeId: string, reason: string) =>
      decideCase(cases, caseId, person, outcomeId, reason, now, PEOPLE),
    [cases, now],
  );
  const decideNow = useCallback(
    (caseId: string, person: AccessPerson, outcomeId: string, reason: string) => {
      const result = decideCase(cases, caseId, person, outcomeId, reason, now, PEOPLE);
      return commit(result, 'decision') ? result : null;
    },
    [cases, now, commit],
  );
  /** K6 "Move time forward": the clock moves, then time limits and Sent back returns are applied. */
  const moveTimeForward = useCallback(
    (hours: number) => {
      const next = addHoursIso(now, hours);
      const advanced = advanceTo(cases, next, PEOPLE);
      setNow(next);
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
  const reset = useCallback(() => setNow(S2P_STORY.now), []);

  return { now, take, release: releaseCase, takeOver: takeOverCase, check, decideNow, moveTimeForward, reset };
}
