import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { AuditEntry, LiveCase, LiveState } from './types.ts';

export function liveStatePath(env: NodeJS.ProcessEnv = process.env): string {
  return env.LIVE_STATE_PATH ?? path.join(process.cwd(), '.live', 'state.json');
}

export function emptyState(): LiveState {
  return { version: 1, nextCaseNo: 1, nextSeq: 1, paused: false, cases: [], audit: [], runs: [], heldBillIds: [], consumed: [] };
}

/** The agents' cases and audit trail, kept in one JSON file beside the sandbox. Writes are atomic. */
export class LiveStore {
  state: LiveState;

  constructor(private readonly file: string | null = liveStatePath()) {
    this.state = emptyState();
    if (file && existsSync(file)) {
      try {
        this.state = { ...emptyState(), ...(JSON.parse(readFileSync(file, 'utf8')) as LiveState) };
      } catch {
        this.state = emptyState();
      }
    }
  }

  reload(): void {
    if (this.file && existsSync(this.file)) {
      this.state = { ...emptyState(), ...(JSON.parse(readFileSync(this.file, 'utf8')) as LiveState) };
    } else {
      this.state = emptyState();
    }
  }

  save(): void {
    if (!this.file) return;
    mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.state, null, 1));
    renameSync(tmp, this.file);
  }

  reset(): void {
    this.state = emptyState();
    this.save();
  }

  nextCaseId(): string {
    const id = `LIVE-${String(this.state.nextCaseNo).padStart(4, '0')}`;
    this.state.nextCaseNo += 1;
    return id;
  }

  addCase(c: Omit<LiveCase, 'id'>): LiveCase {
    const full = { ...c, id: this.nextCaseId() } as LiveCase;
    this.state.cases.unshift(full);
    return full;
  }

  findCase(id: string): LiveCase | undefined {
    return this.state.cases.find((c) => c.id === id);
  }

  hasSubject(subjectKey: string): boolean {
    return this.state.cases.some((c) => c.subjectKey === subjectKey && c.status !== 'Failed');
  }

  audit(entry: Omit<AuditEntry, 'seq' | 'at'>): AuditEntry {
    const full: AuditEntry = { ...entry, seq: this.state.nextSeq++, at: new Date().toISOString() };
    this.state.audit.unshift(full);
    return full;
  }

  consume(key: string): void {
    if (!this.state.consumed.includes(key)) this.state.consumed.push(key);
  }

  isConsumed(key: string): boolean {
    return this.state.consumed.includes(key);
  }
}
