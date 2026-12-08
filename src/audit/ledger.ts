import type { ChainedLogEntry, LogDraft } from '../types/console';
import { workspaceStorageKey, type WorkspaceId } from '../workspace/workspace';

// K7 (R13): the log is append-only and chained. Each entry carries the hash of the one before;
// its own hash is SHA-256(prevHash + canonical JSON of the entry). Pure functions here; the
// browser store that persists the chain is src/audit/ledgerStore.ts.

/** K19: the browser-storage key of one workspace's chain: `wc_sample_ledger_v1`, `wc_new-org_ledger_v1`. */
export function ledgerStorageKey(workspace: WorkspaceId): string {
  return workspaceStorageKey(workspace, 'ledger');
}

/** `prevHash` of the first entry. */
export const GENESIS_HASH = '0'.repeat(64);

/** Fields the hash does not cover: the hash itself, the link it is computed with, and its short form. */
const UNHASHED = new Set(['hash', 'prevHash', 'checksum']);

/** JSON with keys sorted at every level and undefined values left out, so equal entries hash equally. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((v) => (v === undefined ? 'null' : canonicalJson(v))).join(',')}]`;
  const fields: [string, unknown][] = Object.entries(value).filter(([, v]) => v !== undefined);
  fields.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${fields.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`;
}

/** The hashed part of an entry: everything but `hash`, `prevHash` and `checksum`. */
function hashedFields(entry: object): Record<string, unknown> {
  return Object.fromEntries(Object.entries(entry).filter(([k]) => !UNHASHED.has(k)));
}

/** SHA-256 as lowercase hex, with the Web Crypto API. */
export async function sha256Hex(text: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** The hash an entry must carry, given the hash before it. */
export function entryHash(prevHash: string, entry: object): Promise<string> {
  return sha256Hex(prevHash + canonicalJson(hashedFields(entry)));
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Designer ruling I9: every Logs row carries its date, "Tue 17 Nov · 08:18". */
export function logDateLabel(isoLocal: string): string {
  const [y, m, d] = isoLocal.slice(0, 10).split('-').map(Number);
  const day = new Date(Date.UTC(y, m - 1, d));
  return `${WEEKDAYS[day.getUTCDay()]} ${d} ${MONTHS[m - 1]} · ${isoLocal.slice(11, 16)}`;
}

/** The day part of a Logs date: "Tue 17 Nov". */
export function logDayLabel(isoLocal: string): string {
  return logDateLabel(isoLocal).split(' · ')[0];
}

const LABEL_PATTERN = /^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun) (\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) · (\d{2}:\d{2})$/;

/**
 * The demo-clock time of a label written as "Mon 1 Jun · 09:00" (the set-up steps' own day),
 * in the year of `reference`. Undefined for any other text.
 */
export function isoFromDateLabel(label: string, reference: string): string | undefined {
  const m = LABEL_PATTERN.exec(label.trim());
  if (!m) return undefined;
  const month = String(MONTHS.indexOf(m[2]) + 1).padStart(2, '0');
  return `${reference.slice(0, 4)}-${month}-${m[1].padStart(2, '0')}T${m[3]}`;
}

/** Chains one draft after `prev` (or as the first entry), at the demo-clock time `nowIso` unless it carries its own. */
export async function chainEntry(prev: ChainedLogEntry | undefined, draft: LogDraft, nowIso: string): Promise<ChainedLogEntry> {
  const { checksum: _checksum, timestamp: _timestamp, ...rest } = draft;
  void _checksum;
  void _timestamp;
  const at = draft.at ?? nowIso;
  const prevHash = prev?.hash ?? GENESIS_HASH;
  const body = { ...rest, at, timestamp: logDateLabel(at), seq: (prev?.seq ?? 0) + 1 };
  const hash = await entryHash(prevHash, body);
  return { ...body, prevHash, hash, checksum: hash.slice(0, 12) };
}

/** Chains drafts, in order, after the last entry of `chain`. */
export async function chainEntries(
  chain: readonly ChainedLogEntry[],
  drafts: readonly LogDraft[],
  nowIso: string,
): Promise<ChainedLogEntry[]> {
  const out: ChainedLogEntry[] = [];
  let prev = chain[chain.length - 1];
  for (const draft of drafts) {
    prev = await chainEntry(prev, draft, nowIso);
    out.push(prev);
  }
  return out;
}

export interface ChainCheck {
  ok: boolean;
  /** Index (from 0) of the first entry whose link or hash does not match. */
  brokenAt?: number;
}

/** R13: recomputes the chain and reports the first broken entry. */
export async function verifyChain(entries: readonly ChainedLogEntry[]): Promise<ChainCheck> {
  let prevHash = GENESIS_HASH;
  for (let i = 0; i < entries.length; i += 1) {
    const e = entries[i];
    if (e.prevHash !== prevHash) return { ok: false, brokenAt: i };
    if ((await entryHash(prevHash, e)) !== e.hash) return { ok: false, brokenAt: i };
    prevHash = e.hash;
  }
  return { ok: true };
}

/** The sentence Verify shows: "Chain intact, 12 entries" or the first broken entry. */
export function chainReport(entries: readonly ChainedLogEntry[], check: ChainCheck): string {
  if (check.ok) return `Chain intact, ${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}`;
  const broken = check.brokenAt === undefined ? undefined : entries[check.brokenAt];
  if (!broken) return 'Chain broken';
  const when = typeof broken.at === 'string' ? `, ${logDateLabel(broken.at)}` : '';
  return `Chain broken at entry ${(check.brokenAt ?? 0) + 1} of ${entries.length}${when}: ${broken.event}`;
}

function isChainedEntry(value: unknown): value is ChainedLogEntry {
  if (value === null || typeof value !== 'object') return false;
  const v: Record<string, unknown> = Object.fromEntries(Object.entries(value));
  return (
    typeof v.id === 'string' && typeof v.event === 'string' && typeof v.at === 'string' &&
    typeof v.seq === 'number' && typeof v.prevHash === 'string' && typeof v.hash === 'string'
  );
}

export interface StoredChain {
  entries: ChainedLogEntry[];
  /** Index of the first stored item that is not a log entry at all; the entries before it are returned. */
  unreadableAt?: number;
}

/** Reads the stored chain. Empty when nothing is stored; null when the stored text is not a list. */
export function parseStoredLedger(text: string | null): StoredChain | null {
  if (text === null) return { entries: [] };
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!Array.isArray(parsed)) return null;
  const entries: ChainedLogEntry[] = [];
  for (let i = 0; i < parsed.length; i += 1) {
    const item: unknown = parsed[i];
    if (!isChainedEntry(item)) return { entries, unreadableAt: i };
    entries.push(item);
  }
  return { entries };
}
