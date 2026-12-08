import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LOG_ENTRIES_BASE, POST_CYCLE_CASES } from '../data/mockData';
import { DIRECTORY_CONNECTION_STORAGE_KEY } from '../data/setup/directoryConfig';
import { startSetup, SETUP_INITIAL } from '../data/setupData';
import { ledgerStorageKey } from '../audit/ledger';
import type { LogDraft, OperationalCase } from '../types/console';
import {
  closeRehearsal,
  FIRST_OPEN_STRIP_KEY,
  heldState,
  initialWorkspaceStore,
  newOrganisationExists,
  openRehearsalCount,
  REHEARSAL_OUTCOME,
  rehearsalOnly,
  resetWorkspace,
  switchWorkspace,
  withoutRehearsal,
  workspaceMenuRows,
  workspacePillLabel,
  WORKSPACE_IDS,
  type WorkspaceId,
} from './workspace';

interface Held {
  workspace: WorkspaceId;
  cases: OperationalCase[];
  running: boolean;
}

const sampleAtStart = (): Held => ({ workspace: 'sample', cases: POST_CYCLE_CASES, running: SETUP_INITIAL.running });
const newOrgAtStart = (): Held => ({ workspace: 'new-org', cases: [], running: startSetup().running });

/** A decision in the sample: the first case that needs a person is resolved. */
function decideOne(cases: OperationalCase[]): { cases: OperationalCase[]; id: string } {
  const target = cases.find((c) => c.status === 'Needs a person');
  if (!target) throw new Error('the sample has a case that needs a person');
  return { id: target.id, cases: cases.map((c) => (c.id === target.id ? { ...c, status: 'Resolved' } : c)) };
}

describe('K19 11.1: two workspaces, never mixed', () => {
  it('opens in the sample; the new organisation does not exist until a set-up starts', () => {
    const store = initialWorkspaceStore<Held>();
    expect(store.activeWorkspaceId).toBe('sample');
    expect(newOrganisationExists(store)).toBe(false);
    expect(workspaceMenuRows('sample', false).find((r) => r.id === 'new-org')?.line).toBe('Not started yet');
  });

  it('a decision in the sample survives a switch to the new organisation and back, and never enters it', () => {
    let store = initialWorkspaceStore<Held>();
    const decided = decideOne(POST_CYCLE_CASES);
    const sample: Held = { ...sampleAtStart(), cases: decided.cases };

    const toNew = switchWorkspace(store, sample, 'new-org');
    store = toNew.store;
    expect(toNew.open).toBeNull(); // started now: the app builds it empty
    const newOrg = newOrgAtStart();
    expect(newOrg.cases).toHaveLength(0);
    expect(newOrganisationExists(store)).toBe(true);

    const back = switchWorkspace(store, newOrg, 'sample');
    store = back.store;
    expect(back.open?.workspace).toBe('sample');
    expect(back.open?.cases.find((c) => c.id === decided.id)?.status).toBe('Resolved');
    // The new organisation is held as it was, with nothing from the sample.
    expect(heldState(store, 'new-org')?.cases).toEqual([]);
  });

  it('no selector returns the state of a workspace other than the one asked for, and never the active one', () => {
    let store = initialWorkspaceStore<Held>();
    store = switchWorkspace(store, sampleAtStart(), 'new-org').store;
    store = switchWorkspace(store, newOrgAtStart(), 'sample').store;
    expect(heldState(store, 'sample')).toBeNull();
    expect(heldState(store, 'new-org')?.workspace).toBe('new-org');
    const opened = switchWorkspace(store, sampleAtStart(), 'new-org').open;
    expect(opened?.workspace).toBe('new-org');
    for (const c of opened?.cases ?? []) expect(POST_CYCLE_CASES.some((s) => s.id === c.id)).toBe(false);
  });

  it('reset applies to one workspace and leaves the other unchanged', () => {
    let store = initialWorkspaceStore<Held>();
    const decided = decideOne(POST_CYCLE_CASES);
    store = switchWorkspace(store, { ...sampleAtStart(), cases: decided.cases }, 'new-org').store;
    const before = heldState(store, 'sample');
    store = resetWorkspace(store, 'new-org');
    expect(heldState(store, 'sample')).toBe(before);
    const back = switchWorkspace(store, newOrgAtStart(), 'sample');
    store = resetWorkspace(back.store, 'sample');
    expect(heldState(store, 'new-org')?.workspace).toBe('new-org');
  });

  it('every browser storage key carries its workspace', () => {
    const keys = [...WORKSPACE_IDS.map(ledgerStorageKey), DIRECTORY_CONNECTION_STORAGE_KEY, FIRST_OPEN_STRIP_KEY];
    expect(ledgerStorageKey('sample')).toBe('wc_sample_ledger_v1');
    expect(ledgerStorageKey('new-org')).toBe('wc_new-org_ledger_v1');
    for (const key of keys) expect(WORKSPACE_IDS.some((id) => key.startsWith(`wc_${id}_`))).toBe(true);
  });

  it('the pill names the workspace and its state', () => {
    expect(workspacePillLabel('sample', { stage: 0, live: false, stages: 8 })).toBe('Norvik Technologies · sample organisation');
    expect(workspacePillLabel('new-org', { stage: 2, live: false, stages: 8 })).toBe('New organisation · being set up · stage 3');
    expect(workspacePillLabel('new-org', { stage: 8, live: true, stages: 8 })).toBe('New organisation · live since Mon 15 Jun');
  });
});

describe('K19 11.1 rule 2: each workspace has its own log chain', () => {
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

  const first: LogDraft = {
    id: 'log-new-org-started-test',
    tab: 'Activity',
    flow: 'Source to Pay',
    process: 'source-to-pay',
    department: 'Oversight',
    actor: 'Workforce Console',
    actorType: 'System',
    event: 'New organisation started',
    outcome: 'Completed',
    at: '2026-06-01T09:00',
  };

  it('the new organisation chain starts at its own first entry, and Verify checks the active chain only', async () => {
    const ledger = await import('../audit/ledgerStore');
    await ledger.initLedger(LOG_ENTRIES_BASE);
    const sampleCount = ledger.ledgerEntries().length;
    expect(sampleCount).toBe(LOG_ENTRIES_BASE.length);

    await ledger.openLedgerWorkspace('new-org', [], first);
    expect(ledger.ledgerEntries().map((e) => e.id)).toEqual([first.id]);
    await ledger.appendLogs([{ ...first, id: 'go-live', event: 'Go-live carried out', at: '2026-06-15T09:00' }]);
    const v = await ledger.verifyStoredLedger();
    expect(v.ok).toBe(true);
    expect(v.recomputed).toBe(2);
    expect(v.firstAt).toBe('2026-06-01T09:00');
    expect(v.firstEvent).toBe(first.event);
    // Nothing from the sample's chain is in the new organisation's.
    const sampleIds = new Set(LOG_ENTRIES_BASE.map((e) => e.id));
    expect(ledger.ledgerEntries().some((e) => sampleIds.has(e.id))).toBe(false);

    // The sample's chain is untouched and comes back as it was.
    await ledger.openLedgerWorkspace('sample', LOG_ENTRIES_BASE);
    expect(ledger.ledgerEntries()).toHaveLength(sampleCount);
    expect((await ledger.verifyStoredLedger()).ok).toBe(true);
    expect(JSON.parse(store.get('wc_new-org_ledger_v1') ?? '[]')).toHaveLength(2);
  });

  it('resetting one chain leaves the other alone', async () => {
    const ledger = await import('../audit/ledgerStore');
    await ledger.initLedger(LOG_ENTRIES_BASE);
    await ledger.openLedgerWorkspace('new-org', [], first);
    await ledger.appendLogs([{ ...first, id: 'x', event: 'Stage 1 approved' }]);
    await ledger.openLedgerWorkspace('sample', LOG_ENTRIES_BASE);
    await ledger.resetLedger({ ...first, id: 'log-demo-reset-1', event: 'Sample organisation restored' }, LOG_ENTRIES_BASE);
    expect(JSON.parse(store.get('wc_new-org_ledger_v1') ?? '[]')).toHaveLength(2);
    await ledger.openLedgerWorkspace('new-org', [], first);
    await ledger.resetLedger(first, []);
    expect(JSON.parse(store.get('wc_sample_ledger_v1') ?? '[]')).toHaveLength(LOG_ENTRIES_BASE.length + 1);
    expect([...store.keys()].every((k) => WORKSPACE_IDS.some((id) => k.startsWith(`wc_${id}_`)))).toBe(true);
  });
});

describe('K19 11.2: go-live closes the rehearsal', () => {
  const rehearsalCase = (id: string): OperationalCase => ({ ...POST_CYCLE_CASES[0], id, rehearsal: true, status: 'In progress' });

  it('closes open rehearsal cases without deleting them, and logs the count', () => {
    const cases = [rehearsalCase('RHS-0001'), rehearsalCase('RHS-0002'), { ...POST_CYCLE_CASES[1], id: 'S2P-0001' }];
    expect(openRehearsalCount(cases)).toBe(2);
    const r = closeRehearsal({ cases }, '2026-06-15T09:00');
    expect(r.closed).toBe(2);
    expect(r.state.cases).toHaveLength(3);
    expect(r.log.event).toBe('Go-live for Invoice. 2 rehearsal cases closed. Counts start from zero.');
    expect(rehearsalOnly(r.state.cases).every((c) => c.closedOutcome === REHEARSAL_OUTCOME)).toBe(true);
    expect(openRehearsalCount(r.state.cases)).toBe(0);
    // Out of every Inbox and count.
    expect(withoutRehearsal(r.state.cases).map((c) => c.id)).toEqual(['S2P-0001']);
    // Once closed, a second go-live step closes nothing.
    expect(closeRehearsal(r.state, '2026-06-15T09:01').closed).toBe(0);
  });
});
