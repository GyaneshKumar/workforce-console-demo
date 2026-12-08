import { useSyncExternalStore } from 'react';
import type { ChainedLogEntry, LogDraft } from '../types/console';
import { demoNow } from '../utils/demoClock';
import { chainEntries, chainReport, ledgerStorageKey, parseStoredLedger, verifyChain } from './ledger';
import type { WorkspaceId } from '../workspace/workspace';

// K7: the log of the console, kept in browser storage so it survives
// a refresh. Writers call `appendLog`/`appendLogs`; entries are chained one after another in
// the order they were written (a queue, because hashing is asynchronous). Times come from the
// demo clock (src/utils/demoClock.ts). Screens read it with `useLedger()`.

// K19: each workspace has its own chain under its own key (`wc_sample_ledger_v1`,
// `wc_new-org_ledger_v1`). Writers and Verify use the active workspace's chain only.

let chain: ChainedLogEntry[] = [];
let started = false;
let workspace: WorkspaceId = 'sample';
let queue: Promise<unknown> = Promise.resolve();
const listeners = new Set<() => void>();

function storage(): Storage | undefined {
  try {
    return globalThis.localStorage ?? undefined;
  } catch {
    return undefined;
  }
}

function persist(): void {
  try {
    storage()?.setItem(ledgerStorageKey(workspace), JSON.stringify(chain));
  } catch {
    // Storage full or blocked: the chain stays in memory for this visit.
  }
}

function publish(next: ChainedLogEntry[]): void {
  chain = next;
  persist();
  listeners.forEach((l) => l());
}

/** Runs ledger jobs one at a time, in the order they were asked for. */
function enqueue<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(job);
  queue = run.catch(() => undefined);
  return run;
}

/** Oldest first, as the chain runs. */
function byTime(drafts: readonly LogDraft[]): LogDraft[] {
  return [...drafts].sort((a, b) => (a.at ?? '').localeCompare(b.at ?? ''));
}

/** The chain now, oldest first. */
export function ledgerEntries(): readonly ChainedLogEntry[] {
  return chain;
}

export function subscribeLedger(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The chain, oldest first; re-renders when an entry is written. */
export function useLedger(): readonly ChainedLogEntry[] {
  return useSyncExternalStore(subscribeLedger, ledgerEntries);
}

/**
 * First load: reads the stored chain, or chains the seeded entries when nothing is stored.
 * Runs once; later calls wait for the first.
 */
export function initLedger(seed: readonly LogDraft[]): Promise<void> {
  if (started) return queue.then(() => undefined);
  started = true;
  return enqueue(async () => {
    const stored = parseStoredLedger(storage()?.getItem(ledgerStorageKey(workspace)) ?? null);
    if (stored && (stored.entries.length > 0 || stored.unreadableAt !== undefined)) {
      chain = stored.entries;
      listeners.forEach((l) => l());
      return;
    }
    publish(await chainEntries([], byTime(seed), demoNow()));
  });
}

/** Writes entries, in the order given, after the last one. Resolves with the chained entries. */
export function appendLogs(drafts: readonly LogDraft[]): Promise<ChainedLogEntry[]> {
  if (drafts.length === 0) return Promise.resolve([]);
  return enqueue(async () => {
    const added = await chainEntries(chain, drafts, demoNow());
    publish([...chain, ...added]);
    return added;
  });
}

/** K7: `appendLog(draft): Promise<LogEntry>`. */
export async function appendLog(draft: LogDraft): Promise<ChainedLogEntry> {
  const [entry] = await appendLogs([draft]);
  return entry;
}

/** Reset of the active workspace: clears its chain, writes `resetEntry` first, then the seeded entries. The other workspace's chain is not touched. */
export function resetLedger(resetEntry: LogDraft, seed: readonly LogDraft[]): Promise<void> {
  started = true;
  return enqueue(async () => {
    const first = await chainEntries([], [resetEntry], demoNow());
    const rest = await chainEntries(first, byTime(seed), demoNow());
    publish([...first, ...rest]);
  });
}

/** K19: the workspace whose chain is read and written. */
export function ledgerWorkspace(): WorkspaceId {
  return workspace;
}

/**
 * K19: opens a workspace's own chain. Reads it from storage; when nothing is stored, the sample
 * chains its seed and a new organisation starts with `first` (its own first entry) alone.
 */
export function openLedgerWorkspace(id: WorkspaceId, seed: readonly LogDraft[], first?: LogDraft): Promise<void> {
  started = true;
  return enqueue(async () => {
    workspace = id;
    const stored = parseStoredLedger(storage()?.getItem(ledgerStorageKey(id)) ?? null);
    if (stored && (stored.entries.length > 0 || stored.unreadableAt !== undefined)) {
      chain = stored.entries;
      listeners.forEach((l) => l());
      return;
    }
    publish(await chainEntries([], [...(first ? [first] : []), ...byTime(seed)], demoNow()));
  });
}

export interface LedgerVerification {
  ok: boolean;
  brokenAt?: number;
  /** "Chain intact, N entries" or the first broken entry. */
  report: string;
  /** How many stored entries were recomputed. */
  recomputed: number;
  /** Demo-clock time of the first entry the recompute started from (the first written). */
  firstAt?: string;
  /** What the first written entry says: the recompute starts there. */
  firstEvent?: string;
  /** The earliest demo-clock time of any entry; set-up entries dated June are written after the November story. */
  earliestAt?: string;
  /** The first entry that does not match, "entry 5 of 52, Tue 17 Nov · 08:12: Case S2P-6104 claimed". */
  brokenLabel?: string;
}

/**
 * Verify: recomputes the chain as it is stored in the browser, so an entry edited in storage
 * is found. Without storage, checks the chain in memory.
 */
export function verifyStoredLedger(): Promise<LedgerVerification> {
  return enqueue(async () => {
    const store = storage();
    const stored = store ? parseStoredLedger(store.getItem(ledgerStorageKey(workspace))) : { entries: chain };
    if (!stored) {
      return { ok: false, brokenAt: 0, recomputed: 0, report: 'Chain broken: the stored log cannot be read', brokenLabel: 'the stored log cannot be read' };
    }
    const ats = stored.entries.map((e) => e.at).sort();
    const facts = {
      recomputed: stored.entries.length,
      firstAt: stored.entries[0]?.at,
      ...(stored.entries[0] ? { firstEvent: stored.entries[0].event } : {}),
      ...(ats[0] ? { earliestAt: ats[0] } : {}),
    };
    const check = await verifyChain(stored.entries);
    if (check.ok && stored.unreadableAt !== undefined) {
      const n = stored.unreadableAt;
      return { ...facts, ok: false, brokenAt: n, report: `Chain broken at entry ${n + 1}: it is not a log entry`, brokenLabel: `entry ${n + 1}, which is not a log entry` };
    }
    const report = chainReport(stored.entries, check);
    return {
      ...check,
      ...facts,
      report,
      ...(check.ok ? {} : { brokenLabel: report.replace(/^Chain broken at /, '') }),
    };
  });
}

/** OP-01 rule 7: puts back the active workspace's chain as it was when a restoring tour started. */
export function restoreLedger(entries: readonly ChainedLogEntry[]): Promise<void> {
  started = true;
  return enqueue(async () => {
    publish([...entries]);
  });
}
