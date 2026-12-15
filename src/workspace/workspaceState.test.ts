import { describe, expect, it } from 'vitest';
import { rolesOf } from '../access/can';
import { initialPeopleAccessState } from '../components/people/usePeopleAccess';
import { INBOX_DECISIONS_INITIAL, PEOPLE, POST_CYCLE_CASES, PROPOSAL_DECISIONS_POST_CYCLE } from '../data/mockData';
import { createDefaultS2PStageWorkflows } from '../data/s2pStageWorkflows';
import { startSetup, SETUP_INITIAL } from '../data/setupData';
import { applyLiveAccess, resetLiveAccess } from '../access/liveAccess';
import { dryRunRehearsalCases } from './rehearsal';
import { sampleSetupReplay } from './replay';
import { closeRehearsal, heldState, initialWorkspaceStore, resetWorkspace, switchWorkspace, WORKSPACE_IDS, type WorkspaceId } from './workspace';
import { emptyConnectors, initialConnectors, sampleConnectors, setupConnectorId, withSetupConnectors } from './connectors';
import { ACTIVE_WORKSPACE_KEY, loadWorkspaces, saveWorkspaces, workspaceStateKey, type WorkspaceState } from './workspaceState';

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

const policy = (n = 1) => ({
  versions: Array.from({ length: n }, (_, i) => ({ version: i + 1, savedBy: 'Morgan Ellis', savedAt: 'Tue 17 Nov · 08:00', stageIndex: 6, summary: `v${i + 1}`, workflows: createDefaultS2PStageWorkflows() })),
  limitsChangedCount: 1 + n,
});

const base = (setup: WorkspaceState['setup']): WorkspaceState => ({
  cases: [],
  inboxDecisions: [],
  proposalDecisions: [],
  businessDay: 1,
  cycleRan: false,
  stops: { all: false, processes: [], employees: [] },
  currentUser: PEOPLE[0],
  now: '2026-06-01T09:00',
  setup,
  people: initialPeopleAccessState(),
  peopleChangeRows: [],
  leftPersonIds: [],
  policy: policy(),
  connectors: emptyConnectors(),
});

/** The sample with one decision made, one access removed and a second policy version. */
function sampleDecided(): WorkspaceState {
  const target = POST_CYCLE_CASES.find((c) => c.status === 'Needs a person');
  if (!target) throw new Error('the sample has a case that needs a person');
  const people = initialPeopleAccessState();
  return {
    ...base(SETUP_INITIAL),
    cases: POST_CYCLE_CASES.map((c) => (c.id === target.id ? { ...c, status: 'Resolved' } : c)),
    inboxDecisions: INBOX_DECISIONS_INITIAL,
    proposalDecisions: PROPOSAL_DECISIONS_POST_CYCLE,
    now: '2026-11-17T10:40',
    people: { ...people, assignments: people.assignments.filter((a) => !(a.personId === 'elena-marsh' && a.roleId === 'cfo')) },
    policy: policy(2),
    connectors: sampleDisconnected(),
  };
}

/** The sample's connectors with the bank disconnected and one access cell changed. */
function sampleDisconnected() {
  const c = sampleConnectors();
  return {
    ...c,
    systems: c.systems.map((s) => (s.id === 'conn-clearing-bank' ? { ...s, status: 'Disconnected' as const } : s)),
    accessMatrix: { ...c.accessMatrix, 'emp-match-assistant': { ...c.accessMatrix['emp-match-assistant'], 'mcp-supplier-master': 'None' as const } },
  };
}

/** The new organisation mid set-up: stage 3, one open access request. */
function newOrgMidSetup(): WorkspaceState {
  const people = initialPeopleAccessState();
  const setup = { ...startSetup(), stage: 2 };
  return {
    ...base(setup),
    people: {
      ...people,
      requests: [
        {
          id: 'ACC-0101',
          kind: 'add-role',
          personId: 'priya-raman',
          roleId: 'cfo',
          scope: { stages: 'all', categories: 'all', entities: 'all' },
          removeRoleIds: [],
          group: null,
          raisedById: 'morgan-ellis',
          raisedByRoleIds: ['admin'],
          raisedAt: '2026-06-01T10:00',
          deciderRoleId: 'cfo',
          status: 'waiting',
        },
      ],
    },
  };
}

/** The new organisation after go-live, first cycle run: rehearsal closed, the first day open. */
function newOrgAfterGoLive(): WorkspaceState {
  const { state } = sampleSetupReplay();
  const closed = closeRehearsal({ cases: dryRunRehearsalCases(state) }, '2026-06-15T09:00');
  return { ...base(state), cases: closed.state.cases, cycleRan: true, now: '2026-06-15T09:30', policy: policy(1), connectors: withSetupConnectors(emptyConnectors(), state) };
}

function roundTrip(store: ReturnType<typeof initialWorkspaceStore<WorkspaceState>>, active: WorkspaceState) {
  const storage = memoryStorage();
  saveWorkspaces(storage, store, active);
  return { storage, loaded: loadWorkspaces(storage) };
}

describe('K19: a reload keeps the open workspace and its whole state', () => {
  const cases: Array<[string, WorkspaceId, () => WorkspaceState]> = [
    ['the new organisation at day zero', 'new-org', () => base(startSetup())],
    ['the new organisation mid set-up', 'new-org', newOrgMidSetup],
    ['the new organisation after go-live', 'new-org', newOrgAfterGoLive],
    ['the sample with a decision made', 'sample', sampleDecided],
  ];

  for (const [name, id, build] of cases) {
    it(`${name}: restored equal, still open, the other workspace held as it was`, () => {
      const other: WorkspaceId = id === 'sample' ? 'new-org' : 'sample';
      const otherState = other === 'sample' ? sampleDecided() : newOrgMidSetup();
      const store = { activeWorkspaceId: id, workspaces: { [id]: null, [other]: otherState } as Record<WorkspaceId, WorkspaceState | null> };
      const active = build();
      const { loaded } = roundTrip(store, active);
      expect(loaded.store.activeWorkspaceId).toBe(id);
      expect(loaded.active).toEqual(active);
      expect(heldState(loaded.store, other)).toEqual(otherState);
      expect(heldState(loaded.store, id)).toBeNull();
    });
  }

  it('first open, or nothing readable: the sample opens at its start', () => {
    const storage = memoryStorage();
    expect(loadWorkspaces(storage).store.activeWorkspaceId).toBe('sample');
    expect(loadWorkspaces(storage).active).toBeNull();
    storage.setItem(ACTIVE_WORKSPACE_KEY, 'new-org');
    storage.setItem(workspaceStateKey('new-org'), '{broken');
    expect(loadWorkspaces(storage).store.activeWorkspaceId).toBe('sample');
    expect(loadWorkspaces(null).active).toBeNull();
  });

  it('a reset of one workspace, then a reload, leaves the other as it was', () => {
    let store = initialWorkspaceStore<WorkspaceState>();
    store = switchWorkspace(store, sampleDecided(), 'new-org').store;
    const { storage } = roundTrip(store, newOrgAfterGoLive());
    // The new organisation is started again: its saved state is its start; the sample is held.
    saveWorkspaces(storage, resetWorkspace(store, 'new-org'), base(startSetup()));
    const loaded = loadWorkspaces(storage);
    expect(loaded.active?.setup.goLive.carriedOutById).toBeFalsy();
    expect(heldState(loaded.store, 'sample')).toEqual(sampleDecided());
    for (const key of storage.map.keys()) expect(WORKSPACE_IDS.some((w) => key.startsWith(`wc_${w}_`))).toBe(true);
  });
});

describe('K19 11.1 rule 1: no selector crosses workspaces, People and access, policy and connectors included', () => {
  it('People and access, policy versions and connectors held for one workspace never come back in the other', () => {
    let store = initialWorkspaceStore<WorkspaceState>();
    const sample = sampleDecided();
    const toNew = switchWorkspace(store, sample, 'new-org');
    store = toNew.store;
    expect(toNew.open).toBeNull();
    const newOrg = newOrgMidSetup();
    const back = switchWorkspace(store, newOrg, 'sample');
    expect(back.open?.people).toEqual(sample.people);
    expect(back.open?.policy.versions).toHaveLength(2);
    expect(back.open?.people.requests).toEqual([]);
    expect(back.open?.connectors).toEqual(sample.connectors);
    const again = switchWorkspace(back.store, sample, 'new-org');
    expect(again.open?.people).toEqual(newOrg.people);
    expect(again.open?.policy.versions).toHaveLength(1);
    expect(again.open?.connectors).toEqual(emptyConnectors());
  });

  it("an access edit in one workspace does not change who may decide in the other: can() reads the open one's assignments", () => {
    const sample = sampleDecided();
    const newOrg = newOrgMidSetup();
    try {
      // The sample is open with its edit (Elena no longer holds the CFO role).
      applyLiveAccess(sample.people.assignments, sample.people.joined);
      expect(rolesOf({ id: 'elena-marsh' })).not.toContain('cfo');
      // The new organisation is opened: its own People and access, untouched by the sample's edit.
      applyLiveAccess(newOrg.people.assignments, newOrg.people.joined);
      expect(rolesOf({ id: 'elena-marsh' })).toContain('cfo');
    } finally {
      resetLiveAccess();
    }
  });
});

describe('K19: connectors are held per workspace', () => {
  it('the sample opens with its seeded connectors; a new organisation with none', () => {
    expect(initialConnectors('sample').systems.length).toBeGreaterThan(0);
    expect(initialConnectors('sample').mcpServers.length).toBeGreaterThan(0);
    expect(initialConnectors('new-org')).toEqual(emptyConnectors());
    expect(withSetupConnectors(emptyConnectors(), startSetup())).toEqual(emptyConnectors());
  });

  it('after go-live the new organisation holds exactly what its Systems stage connected, with the access chosen there', () => {
    const { state } = sampleSetupReplay();
    const held = withSetupConnectors(emptyConnectors(), state);
    const sent = state.systems.sentIds ?? [];
    expect(sent.length).toBeGreaterThan(0);
    expect(held.systems.map((c) => c.id)).toEqual(sent.map(setupConnectorId));
    for (const id of sent) {
      const access = state.systems.connections?.[id]?.access;
      const row = held.systems.find((c) => c.id === setupConnectorId(id));
      expect(row?.status).toBe('Connected');
      expect(row?.scopesGranted.some((s) => s.endsWith('(propose)'))).toBe(access === 'read-and-propose');
    }
    // Nothing of the sample's seeded connectors.
    const sampleIds = new Set(sampleConnectors().systems.map((c) => c.id));
    expect(held.systems.some((c) => sampleIds.has(c.id))).toBe(false);
    expect(held.mcpServers).toEqual([]);
    // A later change (disconnected) is kept: the sync adds only what is missing.
    const changed = { ...held, systems: held.systems.map((c) => ({ ...c, status: 'Disconnected' as const })) };
    expect(withSetupConnectors(changed, state)).toBe(changed);
  });

  it('a connector change in one workspace never shows in the other, across switches and a reload', () => {
    let store = initialWorkspaceStore<WorkspaceState>();
    const sample = sampleDecided();
    store = switchWorkspace(store, sample, 'new-org').store;
    const newOrg = newOrgAfterGoLive();
    const back = switchWorkspace(store, newOrg, 'sample');
    expect(back.open?.connectors).toEqual(sampleDisconnected());
    const again = switchWorkspace(back.store, sample, 'new-org');
    expect(again.open?.connectors).toEqual(newOrg.connectors);
    expect(again.open?.connectors.systems.some((c) => c.id === 'conn-clearing-bank')).toBe(false);
    // Reload with the sample open: both kept, each under its own key.
    const { loaded } = roundTrip(back.store, sample);
    expect(loaded.active?.connectors).toEqual(sampleDisconnected());
    expect(heldState(loaded.store, 'new-org')?.connectors).toEqual(newOrg.connectors);
    // Restoring the sample restores only its connectors.
    const restored = resetWorkspace(loaded.store, 'sample');
    expect(heldState(restored, 'new-org')?.connectors).toEqual(newOrg.connectors);
  });

  it('a state saved before connectors were per workspace loads with the workspace\'s own start', () => {
    const storage = memoryStorage();
    const { connectors: _c, ...old } = sampleDecided();
    void _c;
    storage.setItem(workspaceStateKey('sample'), JSON.stringify(old));
    storage.setItem(workspaceStateKey('new-org'), JSON.stringify({ ...newOrgMidSetup(), connectors: undefined }));
    const loaded = loadWorkspaces(storage);
    expect(loaded.active?.connectors).toEqual(sampleConnectors());
    expect(heldState(loaded.store, 'new-org')?.connectors).toEqual(emptyConnectors());
  });
});
