import { describe, expect, it } from 'vitest';
import { LOG_ENTRIES_BASE, LOG_ENTRIES_POST_CYCLE } from '../data/mockData';
import type { LogDraft } from '../types/console';
import {
  canonicalJson,
  chainEntries,
  chainReport,
  GENESIS_HASH,
  isoFromDateLabel,
  logDateLabel,
  parseStoredLedger,
  verifyChain,
} from './ledger';
import { appendLog, appendLogs, ledgerEntries, resetLedger, verifyStoredLedger } from './ledgerStore';

const NOW = '2026-11-17T11:30';

const draft = (id: string, event: string, at?: string): LogDraft => ({
  id,
  tab: 'Activity',
  ...(at ? { at } : {}),
  flow: 'Source to Pay',
  process: 'source-to-pay',
  department: 'Oversight',
  actor: 'Morgan Ellis',
  actorType: 'Person',
  event,
  outcome: 'Completed',
});

describe('K7 ledger: hashes and chain', () => {
  it('canonical JSON ignores key order and undefined values', () => {
    expect(canonicalJson({ b: 1, a: { d: undefined, c: [1, 'x'] } })).toBe(canonicalJson({ a: { c: [1, 'x'] }, b: 1 }));
  });

  it('chains seeded entries: first links to genesis, each links to the one before, hashes are SHA-256 hex', async () => {
    const chain = await chainEntries([], LOG_ENTRIES_POST_CYCLE, NOW);
    expect(chain[0].prevHash).toBe(GENESIS_HASH);
    chain.forEach((e, i) => {
      expect(e.hash).toMatch(/^[0-9a-f]{64}$/);
      expect(e.checksum).toBe(e.hash.slice(0, 12));
      expect(e.seq).toBe(i + 1);
      if (i > 0) expect(e.prevHash).toBe(chain[i - 1].hash);
    });
  });

  it('an untampered chain verifies', async () => {
    const chain = await chainEntries([], LOG_ENTRIES_BASE, NOW);
    const check = await verifyChain(chain);
    expect(check).toEqual({ ok: true });
    expect(chainReport(chain, check)).toBe(`Chain intact, ${LOG_ENTRIES_BASE.length} entries`);
  });

  it('a tampered entry is named as the first broken one', async () => {
    const chain = await chainEntries([], LOG_ENTRIES_BASE, NOW);
    const tampered = chain.map((e, i) => (i === 3 ? { ...e, event: `${e.event} (edited)` } : e));
    const check = await verifyChain(tampered);
    expect(check).toEqual({ ok: false, brokenAt: 3 });
    expect(chainReport(tampered, check)).toContain('Chain broken at entry 4 of');
    expect(chainReport(tampered, check)).toContain('(edited)');
  });

  it('a removed entry breaks the link of the next', async () => {
    const chain = await chainEntries([], LOG_ENTRIES_BASE, NOW);
    const check = await verifyChain([...chain.slice(0, 2), ...chain.slice(3)]);
    expect(check).toEqual({ ok: false, brokenAt: 2 });
  });

  it('repeat rows with the same text each get their own checksum (no shared "chk-3ab2")', async () => {
    const sync = 'Directory synced again from Norvik directory: no changes since 09:00';
    const chain = await chainEntries([], [draft('a', sync), draft('b', sync), draft('c', sync)], NOW);
    expect(new Set(chain.map((e) => e.checksum)).size).toBe(3);
  });

  it('stamps the demo-clock time when a draft carries none, and keeps its own otherwise', async () => {
    const [stamped, own] = await chainEntries([], [draft('a', 'x'), draft('b', 'y', '2026-06-01T09:00')], NOW);
    expect(stamped.at).toBe(NOW);
    expect(stamped.timestamp).toBe('Tue 17 Nov · 11:30');
    expect(own.timestamp).toBe('Mon 1 Jun · 09:00');
  });
});

describe('K7 ledger: dates (I9)', () => {
  it('formats "Tue 17 Nov · 08:18"', () => {
    expect(logDateLabel('2026-11-17T08:18')).toBe('Tue 17 Nov · 08:18');
    expect(logDateLabel('2026-11-16T16:30')).toBe('Mon 16 Nov · 16:30');
  });

  it('reads a set-up step day in the demo year', () => {
    expect(isoFromDateLabel('Mon 1 Jun · 09:00', NOW)).toBe('2026-06-01T09:00');
    expect(isoFromDateLabel('09:00:12', NOW)).toBeUndefined();
  });

  it('every seeded row carries a demo-clock time', () => {
    for (const row of LOG_ENTRIES_POST_CYCLE) expect(row.at, row.id).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  });

  it('no seeded row names the old match with four documents', () => {
    expect(JSON.stringify(LOG_ENTRIES_POST_CYCLE)).not.toMatch(/(four|4)[-\s]way/i);
  });
});

describe('K7 ledger: stored chain', () => {
  it('reads a stored list and stops at an item that is not an entry', async () => {
    const chain = await chainEntries([], LOG_ENTRIES_BASE.slice(0, 2), NOW);
    expect(parseStoredLedger(null)).toEqual({ entries: [] });
    expect(parseStoredLedger('not json')).toBeNull();
    expect(parseStoredLedger(JSON.stringify(chain))?.entries).toHaveLength(2);
    expect(parseStoredLedger(JSON.stringify([chain[0], { id: 1 }]))).toEqual({ entries: [chain[0]], unreadableAt: 1 });
  });

  it('Reset demo writes "Demo reset" first, then the seeded entries; appends chain after them', async () => {
    await resetLedger(draft('reset', 'Demo reset: the log was cleared'), LOG_ENTRIES_BASE);
    expect(ledgerEntries()[0].event).toMatch(/^Demo reset/);
    expect(ledgerEntries()).toHaveLength(LOG_ENTRIES_BASE.length + 1);
    const added = await appendLog(draft('x', 'Decided S2P-6105'));
    await appendLogs([draft('y', 'one'), draft('z', 'two')]);
    const all = ledgerEntries();
    expect(added.prevHash).toBe(all[LOG_ENTRIES_BASE.length].hash);
    expect(all.map((e) => e.id).slice(-3)).toEqual(['x', 'y', 'z']);
    const report = await verifyStoredLedger();
    expect(report.ok).toBe(true);
    expect(report.report).toBe(`Chain intact, ${all.length} entries`);
  });
});
