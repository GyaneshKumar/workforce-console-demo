import type { PeopleChangeRow } from '../access/peopleChanges';
import type { Stops } from '../access/stops';
import type { PeopleAccessState } from '../components/people/usePeopleAccess';
import type { S2PWorkflowVersion } from '../data/s2pStageWorkflows';
import type { SetupState } from '../data/setupData';
import { isEnabledIn, NOTHING_ENABLED, sampleEnabledEmployees, SAMPLE_ENABLED_BY, type EnabledEmployees } from '../data/setup/enablement';
import type { InboxDecision, OperationalCase, PersonProfile, ProposalDecision } from '../types/console';
import { initialConnectors, isWorkspaceConnectors, type WorkspaceConnectors } from './connectors';
import { WORKSPACE_IDS, workspaceStorageKey, type WorkspaceId, type WorkspaceStore } from './workspace';

/**
 * K19: one workspace's own state, held while the other workspace is open (its log is held by the
 * ledger store, per workspace). People and access, and the policy versions, are here too: both
 * feed `can()` and `route()`, so an edit in one workspace never changes who may decide in the other.
 */
export interface WorkspaceState {
  cases: OperationalCase[];
  inboxDecisions: InboxDecision[];
  proposalDecisions: ProposalDecision[];
  businessDay: number;
  cycleRan: boolean;
  stops: Stops;
  currentUser: PersonProfile;
  now: string;
  setup: SetupState;
  /** People and access: assignments, requests, joiners, removals, syncs. */
  people: PeopleAccessState;
  peopleChangeRows: PeopleChangeRow[];
  leftPersonIds: string[];
  /** The process flow policy: its versions and the count of limit changes. */
  policy: { versions: S2PWorkflowVersion[]; limitsChangedCount: number };
  /** Connected systems and native connectors: their access, tests, health and tool calls. */
  connectors: WorkspaceConnectors;
}

/**
 * Access spec section 14.5: is this digital employee enabled for the workspace's organisation?
 * The one selector the flow editor's "Objects" list, the set-up stage and every gate read. The
 * record is `state.setup.enabledEmployees`, held per workspace with the rest of its state, so
 * enabling in the new organisation never changes the sample.
 */
export function isEmployeeEnabled(state: Pick<WorkspaceState, 'setup'>, employeeId: string): boolean {
  return isEnabledIn(state.setup, employeeId);
}

/** The enabled records of a workspace saved before section 14: the sample's default, or what its set-up proposed. */
export function enabledEmployeesOnLoad(id: WorkspaceId, setup: SetupState): EnabledEmployees {
  if (setup.enabledEmployees) return setup.enabledEmployees;
  if (id === 'sample' || !setup.running) return sampleEnabledEmployees();
  const used = [...new Set(setup.digital.assignments.filter((a) => a.status === 'waiting' || a.status === 'approved').map((a) => a.employeeId))];
  return used.length
    ? Object.fromEntries(used.map((e) => [e, { enabled: true, by: SAMPLE_ENABLED_BY, at: '2026-06-09T15:50', reason: 'Proposed before enabling was recorded.' }]))
    : { ...NOTHING_ENABLED };
}

/**
 * K19 "storage keys carry the workspace": the open workspace and every workspace's state, kept in
 * the browser so a reload opens the same workspace exactly as it was. Each workspace's state is
 * kept under its own key; a small key says which one is open.
 */
export const ACTIVE_WORKSPACE_KEY = workspaceStorageKey('sample', 'active_workspace');
export const workspaceStateKey = (id: WorkspaceId): string => workspaceStorageKey(id, 'state');

interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const isWorkspaceId = (v: unknown): v is WorkspaceId => typeof v === 'string' && (WORKSPACE_IDS as readonly string[]).includes(v);

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

function isWorkspaceState(v: unknown): v is WorkspaceState {
  if (!isRecord(v)) return false;
  return (
    Array.isArray(v.cases) &&
    Array.isArray(v.inboxDecisions) &&
    Array.isArray(v.proposalDecisions) &&
    typeof v.businessDay === 'number' &&
    typeof v.cycleRan === 'boolean' &&
    isRecord(v.stops) &&
    isRecord(v.currentUser) &&
    typeof v.now === 'string' &&
    isRecord(v.setup) &&
    isRecord(v.people) &&
    Array.isArray(v.people.assignments) &&
    Array.isArray(v.peopleChangeRows) &&
    Array.isArray(v.leftPersonIds) &&
    isRecord(v.policy) &&
    Array.isArray(v.policy.versions) &&
    typeof v.policy.limitsChangedCount === 'number' &&
    // Saved before connectors were held per workspace: filled in from the workspace's start on load.
    (v.connectors === undefined || isWorkspaceConnectors(v.connectors))
  );
}

/** The text stored for one workspace. */
export function serialiseWorkspaceState(state: WorkspaceState): string {
  return JSON.stringify(state);
}

/** One workspace's state from its stored text, or null when there is none or it cannot be read. */
export function parseWorkspaceState(raw: string | null): WorkspaceState | null {
  if (raw === null) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isWorkspaceState(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Writes the open workspace's state (`active`) and the held one, each under its own key. */
export function saveWorkspaces(storage: KeyValueStorage, store: WorkspaceStore<WorkspaceState>, active: WorkspaceState): void {
  storage.setItem(ACTIVE_WORKSPACE_KEY, store.activeWorkspaceId);
  for (const id of WORKSPACE_IDS) {
    const state = id === store.activeWorkspaceId ? active : store.workspaces[id];
    if (state) storage.setItem(workspaceStateKey(id), serialiseWorkspaceState(state));
    else storage.removeItem(workspaceStateKey(id));
  }
}

/**
 * The workspaces as last saved: which one is open, its state (null when it was never saved, so the
 * app starts it at its start), and the other's held state. Never mixes: each comes from its own key.
 */
export function loadWorkspaces(storage: KeyValueStorage | null): { store: WorkspaceStore<WorkspaceState>; active: WorkspaceState | null } {
  const read = (id: WorkspaceId): WorkspaceState | null => {
    const state = storage ? parseWorkspaceState(storage.getItem(workspaceStateKey(id))) : null;
    if (!state) return null;
    // Saved before section 14: the enabled records are filled in for the workspace.
    const withEnabled = state.setup.enabledEmployees ? state : { ...state, setup: { ...state.setup, enabledEmployees: enabledEmployeesOnLoad(id, state.setup) } };
    // A state saved before connectors were held per workspace gets the workspace's own start.
    return isWorkspaceConnectors(withEnabled.connectors) ? withEnabled : { ...withEnabled, connectors: initialConnectors(id) };
  };
  const stored = storage?.getItem(ACTIVE_WORKSPACE_KEY) ?? null;
  const sample = read('sample');
  const newOrg = read('new-org');
  // The new organisation opens only when its state can be read; otherwise the sample opens.
  const activeWorkspaceId: WorkspaceId = isWorkspaceId(stored) && (stored === 'sample' || newOrg) ? stored : 'sample';
  const byId: Record<WorkspaceId, WorkspaceState | null> = { sample, 'new-org': newOrg };
  return {
    store: { activeWorkspaceId, workspaces: { ...byId, [activeWorkspaceId]: null } },
    active: byId[activeWorkspaceId],
  };
}
