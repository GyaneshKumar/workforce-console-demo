import { describe, expect, it } from 'vitest';
import { chainEntries } from '../audit/ledger';
import { LOG_ENTRIES_POST_CYCLE, POST_CYCLE_CASES } from '../data/mockData';
import type { ChainedLogEntry, LogDraft } from '../types/console';
import { can } from './can';
import { caseResource } from './caseResource';
import { canVerifyLog, logRowsVisibleTo } from './logView';

const NOW = '2026-11-17T11:30';
const person = (id: string) => ({ id });

const extra: LogDraft[] = [
  {
    id: 'int-1', tab: 'Change history', at: '2026-11-17T11:30', flow: 'Source to Pay', process: 'source-to-pay',
    department: 'Oversight', actor: 'Morgan Ellis', actorType: 'Person', actorPersonId: 'morgan-ellis',
    event: 'Changed tool access', outcome: 'Completed', integrationEntry: true,
  },
  {
    id: 'stop-1', tab: 'Activity', at: '2026-11-17T11:31', flow: 'Source to Pay', process: 'source-to-pay',
    department: 'Oversight', actor: 'David Patel', actorType: 'Person', actorPersonId: 'david-patel',
    event: 'Stopped Exceptions analyst', outcome: 'Blocked',
  },
];

async function chain(): Promise<ChainedLogEntry[]> {
  return chainEntries([], [...LOG_ENTRIES_POST_CYCLE].reverse().concat(extra), NOW);
}

const ids = (personId: string, entries: ChainedLogEntry[]) =>
  logRowsVisibleTo(person(personId), entries, POST_CYCLE_CASES).map((r) => r.id).sort();

describe('K7 log.view follows case.view (section 8, K7)', () => {
  it('CFO and Auditor see every entry', async () => {
    const entries = await chain();
    expect(ids('elena-marsh', entries)).toHaveLength(entries.length);
    expect(ids('ingrid-larsen', entries)).toHaveLength(entries.length);
  });

  it('every entry about a case shows exactly when the case may be viewed, or to its actor', async () => {
    const entries = await chain();
    for (const p of ['priya-raman', 'owen-carter', 'david-patel', 'hannah-brooks', 'tom-gallagher', 'rafael-costa']) {
      const visible = new Set(ids(p, entries));
      for (const e of entries) {
        if (!e.caseId) continue;
        const c = POST_CYCLE_CASES.find((x) => x.id === e.caseId);
        if (!c) throw new Error(`no case ${e.caseId}`);
        const expected = can(person(p), 'case.view', caseResource(c)).allowed || e.actorPersonId === p;
        expect(visible.has(e.id), `${p} ${e.id}`).toBe(expected);
      }
    }
  });

  it('Priya sees the duty case entry and no entry without a case', async () => {
    const entries = await chain();
    const seen = ids('priya-raman', entries);
    expect(seen).toContain('log-p4b');
    for (const id of seen) expect(entries.find((e) => e.id === id)?.caseId, id).toBeDefined();
  });

  it('Owen sees no entry without a case and none from the Invoice stage', async () => {
    const entries = await chain();
    const seen = ids('owen-carter', entries);
    expect(seen).not.toContain('log-p4b');
    expect(seen).not.toContain('log-2');
    expect(seen).not.toContain('stop-1');
  });

  it('a person sees the entries of their own actions', async () => {
    const entries = await chain();
    expect(ids('david-patel', entries)).toContain('stop-1');
    expect(ids('morgan-ellis', entries)).toContain('int-1');
  });

  it('Sam Okafor sees integration entries and his own, nothing about cases', async () => {
    const entries = await chain();
    expect(ids('sam-okafor', entries)).toEqual(['int-1', 'log-c1', 'log-c3']);
  });

  it('rows are newest first and carry "Tue 17 Nov · 08:18" dates', async () => {
    const rows = logRowsVisibleTo(person('elena-marsh'), await chain(), POST_CYCLE_CASES);
    expect(rows[0].id).toBe('stop-1');
    expect(rows[rows.length - 1].when).toBe('Mon 16 Nov · 16:30');
    for (let i = 1; i < rows.length; i += 1) expect(rows[i - 1].entry.at >= rows[i].entry.at).toBe(true);
    expect(rows.find((r) => r.id === 'log-p4')?.when).toBe('Tue 17 Nov · 08:12');
    expect(rows.find((r) => r.id === 'log-c1')?.actorLabel).toBe('Sam Okafor (Platform engineer)');
  });
});

describe('K7 log.verify', () => {
  it('Ingrid Larsen can verify; David Patel cannot, with a reason', () => {
    expect(canVerifyLog(person('ingrid-larsen')).allowed).toBe(true);
    const david = canVerifyLog(person('david-patel'));
    expect(david.allowed).toBe(false);
    expect(david.reason.length).toBeGreaterThan(0);
  });
});
