import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LOG_ENTRIES_BASE } from '../data/mockData';
import { FIRST_DAY_CLOCK } from '../data/firstDayCase';
import { SETUP_DAY_CLOCK } from '../domain/orgMode';
import type { LogDraft } from '../types/console';

// QA PR16 item 1: the first entry a fresh session writes carries the active workspace's demo
// clock and sorts after every entry already in its chain, after a fresh start and after a
// restore from storage. Verify chain still passes.

const store = new Map<string, string>();

beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
  vi.resetModules();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const took = (id: string): LogDraft => ({
  id,
  tab: 'Activity',
  flow: 'Source to Pay',
  process: 'source-to-pay',
  department: 'Procurement',
  actor: 'Rafael Costa',
  actorType: 'Person',
  event: `Rafael Costa (Supplier master lead) took S2P-6109. ${id}`,
  outcome: 'Completed',
});

const newOrgFirst: LogDraft = { ...took('log-new-org-started'), actor: 'Workforce Console', actorType: 'System', event: 'New organisation started', at: SETUP_DAY_CLOCK };

async function fresh() {
  return {
    clock: await import('../utils/demoClock'),
    ledger: await import('./ledgerStore'),
  };
}

function expectStampedLast(entries: readonly { at: string; id: string }[], id: string, now: string) {
  const entry = entries.find((e) => e.id === id);
  expect(entry?.at).toBe(now);
  for (const other of entries) if (other.id !== id) expect(other.at <= now).toBe(true);
  // Newest first on Logs: the entry sorts first.
  expect([...entries].sort((a, b) => b.at.localeCompare(a.at))[0].at).toBe(now);
}

describe('the first entry written carries the demo clock', () => {
  it('sample: after a fresh start, and after a restore from storage', async () => {
    let { clock, ledger } = await fresh();
    await ledger.initLedger(LOG_ENTRIES_BASE);
    const first = await ledger.appendLog(took('first'));
    expectStampedLast(ledger.ledgerEntries(), 'first', clock.demoNow());
    expect(first.at).toBe('2026-11-17T11:30');
    expect((await ledger.verifyStoredLedger()).ok).toBe(true);

    // A new visit: modules load again, the chain comes from storage, the clock is restored.
    vi.resetModules();
    ({ clock, ledger } = await fresh());
    clock.setDemoNow('2026-11-17T14:10');
    await ledger.initLedger(LOG_ENTRIES_BASE);
    await ledger.appendLog(took('after-restore'));
    expectStampedLast(ledger.ledgerEntries(), 'after-restore', '2026-11-17T14:10');
    expect((await ledger.verifyStoredLedger()).ok).toBe(true);
  });

  it('new organisation: before go-live, on the first day, and after a restore at each', async () => {
    let { clock, ledger } = await fresh();
    clock.setFirstDayClock(true, SETUP_DAY_CLOCK);
    await ledger.openLedgerWorkspace('new-org', [], newOrgFirst);
    await ledger.appendLog(took('stage-1'));
    expectStampedLast(ledger.ledgerEntries(), 'stage-1', SETUP_DAY_CLOCK);

    vi.resetModules();
    ({ clock, ledger } = await fresh());
    clock.setFirstDayClock(true, SETUP_DAY_CLOCK);
    clock.setDemoNow('2026-06-01T10:15');
    await ledger.openLedgerWorkspace('new-org', [], newOrgFirst);
    await ledger.appendLog(took('stage-2-after-reload'));
    expectStampedLast(ledger.ledgerEntries(), 'stage-2-after-reload', '2026-06-01T10:15');

    // Go-live: the first day's clock.
    clock.setFirstDayClock(true, FIRST_DAY_CLOCK);
    await ledger.appendLog(took('first-day'));
    expectStampedLast(ledger.ledgerEntries(), 'first-day', FIRST_DAY_CLOCK);

    vi.resetModules();
    ({ clock, ledger } = await fresh());
    clock.setFirstDayClock(true, FIRST_DAY_CLOCK);
    await ledger.openLedgerWorkspace('new-org', [], newOrgFirst);
    await ledger.appendLog(took('first-day-after-reload'));
    expectStampedLast(ledger.ledgerEntries(), 'first-day-after-reload', FIRST_DAY_CLOCK);
    expect((await ledger.verifyStoredLedger()).ok).toBe(true);
  });
});
