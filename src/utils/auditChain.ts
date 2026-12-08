import type { LogEntry } from '../types/console';

// The audit log as one hash chain (review item M4). Every entry's hash is SHA-256 over the
// previous entry's hash and the entry's own fields, oldest first, so changing, removing or
// reordering any entry breaks every hash after it. Verify recomputes the chain from the start.

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

/** SHA-256 of a UTF-8 string, as 64 lowercase hex characters. Synchronous so render code can use it. */
export function sha256(text: string): string {
  const bytes = new TextEncoder().encode(text);
  const bitLen = bytes.length * 8;
  const padded = new Uint8Array(((bytes.length + 9 + 63) >> 6) << 6);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor(bitLen / 0x100000000));
  view.setUint32(padded.length - 4, bitLen >>> 0);

  const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      hh = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h[0] = (h[0] + a) >>> 0; h[1] = (h[1] + b) >>> 0; h[2] = (h[2] + c) >>> 0; h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0; h[5] = (h[5] + f) >>> 0; h[6] = (h[6] + g) >>> 0; h[7] = (h[7] + hh) >>> 0;
  }
  return Array.from(h, (x) => x.toString(16).padStart(8, '0')).join('');
}

/** The hash before the first entry. */
export const GENESIS_HASH = '0'.repeat(64);

const DAY_OFFSET: Record<string, number> = { Mon: -1, Tue: 0, Wed: 1, Thu: 2, Fri: 3, Sat: 4, Sun: 5 };
/** The story's "today" is Tuesday 17 November. */
const STORY_DAY_OF_MONTH = 17;

/**
 * Minutes since the start of the story's today, from the timestamps the log uses:
 * "07:30:15", "Today 07:40", "Today · 08:12", "Mon 16 Nov 16:30", "Wed 08:00", "Mon", "Yesterday 16:10".
 */
export function timestampSortKey(timestamp: string): number {
  const t = timestamp.trim();
  let day = 0;
  const date = t.match(/\b(\d{1,2}) Nov\b/);
  const weekday = t.match(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b/);
  if (date) day = Number(date[1]) - STORY_DAY_OF_MONTH;
  else if (weekday) day = DAY_OFFSET[weekday[1]];
  else if (/^Yesterday\b/.test(t)) day = -1;
  const time = t.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  const seconds = time ? Number(time[1]) * 3600 + Number(time[2]) * 60 + Number(time[3] ?? 0) : 0;
  return day * 86400 + seconds;
}

export interface ChainedLogEntry extends LogEntry {
  prevHash: string;
  hash: string;
}

function canonical(e: LogEntry): string {
  return JSON.stringify([e.id, e.tab, e.timestamp, e.process, e.department, e.actor, e.actorType, e.actorRole ?? '', e.event, e.outcome]);
}

/** Orders entries oldest first (stable for equal times) and chains them. */
export function chainLog(entries: readonly LogEntry[]): ChainedLogEntry[] {
  const ordered = entries
    .map((e, i) => ({ e, i, key: timestampSortKey(e.timestamp) }))
    .sort((a, b) => a.key - b.key || a.i - b.i)
    .map((x) => x.e);
  let prev = GENESIS_HASH;
  return ordered.map((e) => {
    const hash = sha256(prev + canonical(e));
    const chained = { ...e, prevHash: prev, hash, checksum: hash.slice(0, 12) };
    prev = hash;
    return chained;
  });
}

export type ChainCheck = { intact: true; count: number; head: string } | { intact: false; count: number; brokenAt: string };

/** Recomputes every hash from the start. */
export function verifyChain(chain: readonly ChainedLogEntry[]): ChainCheck {
  let prev = GENESIS_HASH;
  for (const e of chain) {
    if (e.prevHash !== prev || sha256(prev + canonical(e)) !== e.hash) {
      return { intact: false, count: chain.length, brokenAt: e.id };
    }
    prev = e.hash;
  }
  return { intact: true, count: chain.length, head: prev };
}
