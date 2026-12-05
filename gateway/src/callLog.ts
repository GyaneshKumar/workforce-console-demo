import { createHash } from 'node:crypto';
import type { CallLogEntry } from './types.ts';

const MAX_ENTRIES = 200;

/** In-memory record of every outbound call. Stores a hash of each body, never the body. */
export class CallLog {
  private entries: CallLogEntry[] = [];

  static hash(body: unknown): string {
    return createHash('sha256').update(JSON.stringify(body ?? null)).digest('hex');
  }

  add(entry: CallLogEntry): void {
    this.entries.unshift(entry);
    if (this.entries.length > MAX_ENTRIES) this.entries.length = MAX_ENTRIES;
  }

  recent(limit = 50): CallLogEntry[] {
    return this.entries.slice(0, limit);
  }
}
