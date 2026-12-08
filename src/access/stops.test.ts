import { describe, expect, it } from 'vitest';
import { FLOWS, LOG_ENTRIES_CYCLE, PEOPLE, POST_CYCLE_CASES } from '../data/mockData';
import { decideCase, lifecycleLogEntries } from '../domain/caseLifecycle';
import {
  isEmployeeStopped,
  NO_STOPS,
  requestStop,
  stopAccess,
  withoutStoppedWork,
  type StopTarget,
} from './stops';

const employees = FLOWS['source-to-pay'].activeEmployees;
const byName = (name: string) => {
  const e = employees.find((x) => x.name === name);
  if (!e) throw new Error(`no digital employee ${name}`);
  return e;
};
const exceptions = byName('Exceptions analyst');
const elena = { id: 'elena-marsh', name: 'Elena Marsh' };
const david = { id: 'david-patel', name: 'David Patel' };
const all: StopTarget = { level: 'all' };
const process: StopTarget = { level: 'process', processId: 'source-to-pay' };
const one = (e: typeof exceptions): StopTarget => ({ level: 'employee', employee: e });
const input = (on: boolean, extra: Partial<{ reason: string; confirmation: string }> = {}) => ({
  on,
  reason: 'Supplier bank fraud alert',
  confirmation: on ? 'STOP' : '',
  at: '2026-11-17T11:30',
  id: 'log-stop-test',
  ...extra,
});

describe('K8 who may stop (R12, A6)', () => {
  it('CFO, Controller and Admin stop at every level', () => {
    for (const id of ['elena-marsh', 'claire-bennett', 'morgan-ellis']) {
      for (const t of [all, process, ...employees.map(one)]) expect(stopAccess({ id }, t).allowed, `${id}`).toBe(true);
    }
  });

  it('David Patel can stop the Exceptions analyst and nothing else', () => {
    expect(stopAccess(david, one(exceptions)).allowed).toBe(true);
    for (const e of employees.filter((x) => x.id !== exceptions.id)) expect(stopAccess(david, one(e)).allowed, e.name).toBe(false);
    expect(stopAccess(david, all).allowed).toBe(false);
    expect(stopAccess(david, process).allowed).toBe(false);
  });

  it('Hannah Brooks has no stop control for the Pay stage, nor for any live digital employee', () => {
    for (const t of [all, process, ...employees.map(one)]) {
      const access = stopAccess({ id: 'hannah-brooks' }, t);
      expect(access.allowed).toBe(false);
      expect(access.reason.length).toBeGreaterThan(0);
    }
  });

  it('the Auditor and the Platform engineer are refused with a reason', () => {
    for (const id of ['ingrid-larsen', 'sam-okafor', 'tom-gallagher']) {
      const access = stopAccess({ id }, all);
      expect(access.allowed).toBe(false);
      expect(access.reason).not.toBe('');
    }
  });
});

describe('K8 stop and resume', () => {
  it('the CFO stops everything with a reason and STOP; the log names who, role, level, target and reason', () => {
    const r = requestStop(NO_STOPS, elena, all, input(true));
    if (!r.ok) throw new Error(r.why);
    expect(r.stops.all).toBe(true);
    expect(r.log).toMatchObject({
      actor: 'Elena Marsh',
      actorPersonId: 'elena-marsh',
      actorRole: 'CFO',
      stop: { action: 'stop', level: 'all', target: 'Every digital employee', reason: 'Supplier bank fraud alert' },
    });
    expect(r.log.event).not.toContain('—');
    const back = requestStop(r.stops, elena, all, input(false, { reason: 'Alert cleared' }));
    if (!back.ok) throw new Error(back.why);
    expect(back.stops).toEqual(NO_STOPS);
    expect(back.log.stop).toEqual({ action: 'resume', level: 'all', target: 'Every digital employee', reason: 'Alert cleared' });
  });

  it('needs a reason and the typed STOP', () => {
    expect(requestStop(NO_STOPS, elena, all, input(true, { reason: ' ' }))).toEqual({ ok: false, why: 'Give a reason for the stop.' });
    expect(requestStop(NO_STOPS, elena, all, input(true, { confirmation: 'stop please' }))).toEqual({ ok: false, why: 'Type STOP to confirm.' });
    expect(requestStop({ ...NO_STOPS, all: true }, elena, all, input(false, { reason: '' }))).toEqual({ ok: false, why: 'Give a reason for resuming.' });
  });

  it('refuses a person without the permission, with the reason from can()', () => {
    const r = requestStop(NO_STOPS, david, all, input(true));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.why).toBe(stopAccess(david, all).reason);
  });

  it('David stops the Exceptions analyst as AP lead', () => {
    const r = requestStop(NO_STOPS, david, one(exceptions), input(true));
    if (!r.ok) throw new Error(r.why);
    expect(r.stops.employees).toEqual([exceptions.id]);
    expect(r.log.actorRole).toBe('AP lead');
    expect(r.log.stop?.level).toBe('employee');
  });

  it('a stop of everything or of the process covers each digital employee', () => {
    expect(isEmployeeStopped({ ...NO_STOPS, all: true }, exceptions)).toBe(true);
    expect(isEmployeeStopped({ ...NO_STOPS, processes: ['source-to-pay'] }, exceptions)).toBe(true);
    expect(isEmployeeStopped(NO_STOPS, exceptions)).toBe(false);
  });

  it('the cycle writes nothing for a stopped digital employee', () => {
    const stops = { ...NO_STOPS, employees: [exceptions.id] };
    const rows = withoutStoppedWork(LOG_ENTRIES_CYCLE, stops, employees);
    expect(rows.some((r) => r.actor === 'Exceptions analyst')).toBe(false);
    expect(rows.length).toBe(LOG_ENTRIES_CYCLE.filter((r) => r.actor !== 'Exceptions analyst').length);
    expect(withoutStoppedWork(LOG_ENTRIES_CYCLE, NO_STOPS, employees)).toHaveLength(LOG_ENTRIES_CYCLE.length);
  });
});

describe('K8 with R8: a stopped digital employee raises no case and writes no line; people still decide', () => {
  const NOW = '2026-11-17T11:30';
  const priya = { id: 'priya-raman' };
  const analyst = 'emp-trade-compliance-analyst';

  it('Accept China origin with the Trade compliance analyst stopped: the decision stands, no S2P-6110, no digital line', () => {
    const r = decideCase(POST_CYCLE_CASES, 'S2P-6105', priya, 'accept-declared-origin', 'China.', NOW, PEOPLE, {
      isStopped: (id) => id === analyst,
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.followOnId).toBeUndefined();
    expect(r.cases.some((c) => c.id === 'S2P-6110')).toBe(false);
    expect(r.cases.find((c) => c.id === 'S2P-6105')?.status).not.toBe('Needs a person');
    expect(r.events.some((e) => e.actor?.kind === 'digital')).toBe(false);
    expect(r.events.some((e) => e.actor?.kind === 'person' && e.actor.personId === 'priya-raman')).toBe(true);
    const logs = lifecycleLogEntries(r.events, r.cases, PEOPLE, (id) => id, 'log-t');
    expect(logs.some((l) => l.actorType === 'Digital')).toBe(false);
  });

  it('with nobody stopped the same decision raises S2P-6110', () => {
    const r = decideCase(POST_CYCLE_CASES, 'S2P-6105', priya, 'accept-declared-origin', 'China.', NOW, PEOPLE, { isStopped: () => false });
    expect(r.ok && r.followOnId).toBe('S2P-6110');
  });
});
