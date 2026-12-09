// K14, SU-03, SU-05: stage 1 of set-up, the directory connection. Fictional values only:
// no real tenant, domain or secret. The state here is what the Admin entered and saved, the
// last test of each path, and the IAM path's publish and receive steps. It never holds a
// certificate, secret or token, only vault references.

import { findPerson } from '../workspacePeople';
import { ROLE_ASSIGNMENTS } from '../access/assignments';
import { ROLES, ROLES_BY_ID } from '../access/roles';
import { PEOPLE } from '../mockData';
import { blockingConflict } from '../../access/directorySync';
import { joinAnd, stageLabel } from '../../access/wording';
import type { RoleId, Scope } from '../../types/access';
import { NORVIK_DIRECTORY } from './norvikDirectory';
import {
  configFingerprint,
  directoryName,
  IAM_TOOL_NAMES,
  shortId,
  testConnection,
  type DirectoryPath,
  type EntraConfig,
  type FieldError,
  type IamConfig,
} from '../../domain/directoryConfig';
import {
  addMinutes,
  approveSetupStage,
  DIRECTORY_LOG_DAY,
  SETUP_DIRECTORY_CONFLICT,
  type SetupLogDraft,
  type SetupState,
  type SetupStep,
} from '../setupData';

/* ---------- Seeds ---------- */

/** Where the console sends Norvik's people after they sign in, for Norvik IT to register. */
export const ENTRA_REDIRECT_ADDRESS = 'https://console.example/signin/norvik/callback';
/** The console's SCIM 2.0 address, entered in the IAM tool. */
export const SCIM_ADDRESS = 'https://console.example/scim/v2/norvik';
/** The vault reference a created SCIM token is held as. */
export const SCIM_TOKEN_REF = 'vault://norvik/scim-token';

/** What the console asks Entra ID for: read only, application permissions. */
export const ENTRA_PERMISSIONS: readonly { label: string; permission: string }[] = [
  { label: 'Read users', permission: 'User.Read.All' },
  { label: 'Read groups and memberships', permission: 'GroupMember.Read.All' },
];

/** Directory attributes the Admin can choose for category and legal entity. */
export const DIRECTORY_ATTRIBUTES: readonly string[] = [
  'extensionAttribute1',
  'extensionAttribute2',
  'extensionAttribute3',
  'extensionAttribute4',
  'department',
  'companyName',
  'officeLocation',
];

export const SYNC_SCHEDULES: readonly { id: EntraConfig['schedule'] & string; label: string }[] = [
  { id: 'hourly', label: 'Every hour' },
  { id: 'manual', label: 'Only when I press Sync' },
];

export const CREDENTIAL_KINDS: readonly { id: EntraConfig['credentialKind']; label: string }[] = [
  { id: 'certificate', label: 'Certificate (recommended)' },
  { id: 'client-secret', label: 'Client secret' },
];

/** K15: every group in Norvik's simulated directory, so the group search tests against the real list. */
export const SIMULATED_GROUP_NAMES: readonly string[] = NORVIK_DIRECTORY.groups.map((g) => g.name);

export const EMPTY_ENTRA: EntraConfig = {
  path: 'entra',
  tenantId: '',
  clientId: '',
  credentialKind: 'certificate',
  credentialRef: '',
  consent: false,
  groupPrefix: '',
  categoryAttribute: '',
  entityAttribute: '',
  schedule: '',
};

export const EMPTY_IAM: IamConfig = {
  path: 'iam',
  tool: '',
  tenantAddress: '',
  scimTokenRef: null,
  scimTokenCreatedAt: null,
};

/** "Fill example values": fictional ids, made up for the demo. */
export const ENTRA_EXAMPLE: EntraConfig = {
  path: 'entra',
  tenantId: '8f2c1e7a-4b60-4d1c-9a38-0c5e7d21b9aa',
  clientId: '41b7d0c2-6e3a-4f85-b1d9-27ac5e930f14',
  credentialKind: 'certificate',
  credentialRef: 'vault://norvik/entra-sync',
  consent: true,
  // K15 [decide]: the example reads every group, so the groups outside "SG-" (mail lists, the North
  // America buyers) can be found and chosen in stage 2.
  groupPrefix: '',
  categoryAttribute: 'extensionAttribute3',
  entityAttribute: 'companyName',
  schedule: 'hourly',
};

/** "Fill example values" on the IAM path. The token is created with its own button. */
export const IAM_EXAMPLE: Omit<IamConfig, 'scimTokenRef' | 'scimTokenCreatedAt'> = {
  path: 'iam',
  tool: 'sailpoint',
  tenantAddress: 'https://norvik.sailpoint.example',
};

/** Set-up starts at 10:00 on the day the directory is connected; each action takes a minute. */
const START_TIME = '10:00';
/** The last minute before the seeded first sync (10:12). */
const LAST_MINUTE = 11;

/* ---------- State ---------- */

export interface ConnectionTestRecord {
  ok: boolean;
  at: string;
  errors: FieldError[];
  headline: string;
  groupsMatched?: number;
  /** The configuration it tested; any change needs a new test. */
  fingerprint: string;
}

export interface DirectoryConnectionState {
  path: DirectoryPath;
  /** What the Admin is typing; not kept across a refresh. */
  draft: { entra: EntraConfig; iam: IamConfig };
  /** The saved configuration of each path; the next step reads this. */
  saved: { entra: EntraConfig; iam: IamConfig };
  savedAt: { entra: string | null; iam: string | null };
  test: { entra: ConnectionTestRecord | null; iam: ConnectionTestRecord | null };
  /** IAM path: the roles ticked for publishing. */
  publishTicks: RoleId[];
  published: { roleIds: RoleId[]; at: string } | null;
  received: { at: string } | null;
  /** Received rows the Admin accepts (refused rows can never be accepted). */
  acceptedRowIds: string[];
  /** Minutes after 10:00 of the last logged action. */
  clock: number;
}

export function initialDirectoryConnection(): DirectoryConnectionState {
  return {
    path: 'entra',
    draft: { entra: { ...EMPTY_ENTRA }, iam: { ...EMPTY_IAM } },
    saved: { entra: { ...EMPTY_ENTRA }, iam: { ...EMPTY_IAM } },
    savedAt: { entra: null, iam: null },
    test: { entra: null, iam: null },
    publishTicks: ROLES.map((r) => r.id),
    published: null,
    received: null,
    acceptedRowIds: [],
    clock: 0,
  };
}

/** A change to the connection state and the log lines it writes. */
export interface ConnectionStep {
  next: DirectoryConnectionState;
  logs: (SetupLogDraft & { outcome?: 'Completed' | 'Blocked' })[];
}

function tick(state: DirectoryConnectionState): { clock: number; time: string; stamp: string } {
  const clock = Math.min(LAST_MINUTE, state.clock + 1);
  const time = addMinutes(START_TIME, clock);
  return { clock, time, stamp: `${DIRECTORY_LOG_DAY} · ${time}` };
}

/** Whether the draft of the path differs from what is saved. */
export function hasUnsavedChanges(state: DirectoryConnectionState, path: DirectoryPath = state.path): boolean {
  return configFingerprint(state.draft[path]) !== configFingerprint(state.saved[path]);
}

/** The test of the saved configuration of the path, if it is still valid. */
export function currentTest(state: DirectoryConnectionState, path: DirectoryPath = state.path): ConnectionTestRecord | null {
  const t = state.test[path];
  return t && t.fingerprint === configFingerprint(state.saved[path]) ? t : null;
}

/** True when the saved configuration of the path has passed its test. */
export function connectionPassed(state: DirectoryConnectionState, path: DirectoryPath = state.path): boolean {
  return currentTest(state, path)?.ok === true;
}

export function editDraft<P extends DirectoryPath>(
  state: DirectoryConnectionState,
  path: P,
  patch: Partial<DirectoryConnectionState['draft'][P]>,
): DirectoryConnectionState {
  return { ...state, draft: { ...state.draft, [path]: { ...state.draft[path], ...patch } } };
}

/** "Fill example values": fills the form only. Nothing is saved or tested. */
export function fillExampleValues(state: DirectoryConnectionState, path: DirectoryPath): DirectoryConnectionState {
  if (path === 'entra') return editDraft(state, 'entra', { ...ENTRA_EXAMPLE });
  return editDraft(state, 'iam', { ...IAM_EXAMPLE });
}

/** "Discard changes": the form goes back to what is saved. */
export function discardDraft(state: DirectoryConnectionState, path: DirectoryPath): DirectoryConnectionState {
  return { ...state, draft: { ...state.draft, [path]: { ...state.saved[path] } } };
}

function describeSaved(cfg: EntraConfig | IamConfig): string {
  if (cfg.path === 'entra') {
    const parts = [
      cfg.tenantId.trim() ? `tenant ${shortId(cfg.tenantId)}` : 'no tenant ID',
      cfg.clientId.trim() ? `application ${shortId(cfg.clientId)}` : 'no application ID',
      cfg.credentialRef.trim() ? `${cfg.credentialKind === 'certificate' ? 'certificate' : 'client secret'} held as ${cfg.credentialRef.trim()}` : 'no vault reference',
      cfg.consent ? 'consent recorded' : 'consent not recorded',
    ];
    return parts.join(', ');
  }
  return [
    cfg.tenantAddress.trim() || 'no tenant address',
    cfg.scimTokenRef ? `token held as ${cfg.scimTokenRef}` : 'no SCIM token',
  ].join(', ');
}

/** "Save": the draft becomes the saved configuration. A saved change needs a new test. */
export function saveConnection(state: DirectoryConnectionState, path: DirectoryPath = state.path): ConnectionStep {
  const t = tick(state);
  const cfg = state.draft[path];
  return {
    next: {
      ...state,
      saved: { ...state.saved, [path]: { ...cfg } },
      savedAt: { ...state.savedAt, [path]: t.time },
      clock: t.clock,
    },
    logs: [{ event: `Directory connection saved for ${directoryName(cfg)}: ${describeSaved(cfg)}`, timestamp: t.stamp }],
  };
}

/** "Test connection": saves unsaved changes first, then tests what is saved. */
export function testSavedConnection(state: DirectoryConnectionState, path: DirectoryPath = state.path): ConnectionStep {
  const saved = hasUnsavedChanges(state, path) ? saveConnection(state, path) : { next: state, logs: [] };
  const s = saved.next;
  const cfg = s.saved[path];
  const result = testConnection(cfg, { groupNames: SIMULATED_GROUP_NAMES });
  const t = tick(s);
  const record: ConnectionTestRecord = { ...result, at: t.time, fingerprint: configFingerprint(cfg) };
  const fields = result.errors.map((e) => FIELD_LABELS[e.field]);
  const event = result.ok
    ? `Directory connection test passed for ${directoryName(cfg)}`
    : `Directory connection test failed for ${directoryName(cfg)}: ${result.headline.endsWith('marked above.') ? `to fix ${joinAnd(fields.map((f) => f.charAt(0).toLowerCase() + f.slice(1)))}` : result.headline.replace(/\.$/, '')}`;
  return {
    next: { ...s, test: { ...s.test, [path]: record }, clock: t.clock },
    logs: [...saved.logs, { event, timestamp: t.stamp, outcome: result.ok ? 'Completed' : 'Blocked' }],
  };
}

/** Labels of the fields, as on the form. */
export const FIELD_LABELS: Readonly<Record<FieldError['field'], string>> = {
  tenantId: 'Tenant ID',
  clientId: 'Application (client) ID',
  credentialKind: 'Credential',
  credentialRef: 'Vault reference',
  consent: 'Admin consent',
  groupPrefix: 'Group search',
  categoryAttribute: 'Attribute for purchasing category',
  entityAttribute: 'Attribute for legal entity',
  schedule: 'Sync schedule',
  tool: 'IAM tool',
  tenantAddress: 'Tenant address',
  scimTokenRef: 'SCIM token',
};

/**
 * Choosing the other path. Clears what this stage received on the IAM path (the Admin confirms
 * first when the stage already has results; the caller clears the sync).
 */
export function choosePath(state: DirectoryConnectionState, path: DirectoryPath): ConnectionStep {
  if (state.path === path) return { next: state, logs: [] };
  const hadResults = state.received !== null;
  const t = tick(state);
  return {
    next: { ...state, path, received: null, acceptedRowIds: [], clock: t.clock },
    logs: [
      {
        event: `Directory source changed to ${path === 'entra' ? 'Directory groups (Microsoft Entra ID)' : 'IAM tool'}${hadResults ? '; what this stage had received was cleared' : ''}`,
        timestamp: t.stamp,
      },
    ],
  };
}

/* ---------- IAM path ---------- */

/**
 * "Create a token": the console creates a SCIM token, shown once masked, and keeps only its
 * vault reference. The IAM tool needs a new test with the new token.
 */
export function createScimToken(state: DirectoryConnectionState): ConnectionStep {
  const t = tick(state);
  const patch = { scimTokenRef: SCIM_TOKEN_REF, scimTokenCreatedAt: t.time };
  const tool = state.draft.iam.tool ? IAM_TOOL_NAMES[state.draft.iam.tool] : 'the IAM tool';
  return {
    next: {
      ...state,
      draft: { ...state.draft, iam: { ...state.draft.iam, ...patch } },
      saved: { ...state.saved, iam: { ...state.saved.iam, ...patch } },
      savedAt: { ...state.savedAt, iam: t.time },
      clock: t.clock,
    },
    logs: [{ event: `SCIM token created for ${tool}: shown once, now held as ${SCIM_TOKEN_REF}`, timestamp: t.stamp }],
  };
}

/** The roles the console offers to the IAM tool, with the scope attributes each needs. */
export interface PublishedRole {
  id: RoleId;
  name: string;
  scopeAttributes: string[];
}

export function publishableRoles(): PublishedRole[] {
  return ROLES.map((r) => ({ id: r.id, name: r.name, scopeAttributes: ['stage', 'purchasing category', 'legal entity'] }));
}

/** The list "Download the list" saves, as JSON. */
export function publishedRolesFile(roleIds: readonly RoleId[]): string {
  return JSON.stringify(
    { scim: SCIM_ADDRESS, roles: publishableRoles().filter((r) => roleIds.includes(r.id)) },
    null,
    2,
  );
}

export function togglePublishTick(state: DirectoryConnectionState, roleId: RoleId): DirectoryConnectionState {
  const ticks = state.publishTicks.includes(roleId)
    ? state.publishTicks.filter((id) => id !== roleId)
    : ROLES.map((r) => r.id).filter((id) => id === roleId || state.publishTicks.includes(id));
  return { ...state, publishTicks: ticks };
}

/** Why "Publish" cannot run yet, or null. */
export function publishRefusal(state: DirectoryConnectionState): string | null {
  if (!connectionPassed(state, 'iam')) return 'Test the connection first. Roles are published only after a test has passed.';
  if (state.publishTicks.length === 0) return 'Tick at least one role to publish.';
  return null;
}

/** "Publish": the ticked roles become requestable roles in the IAM tool. Earlier receipts are cleared. */
export function publishRoles(state: DirectoryConnectionState): ConnectionStep | { refused: string } {
  const why = publishRefusal(state);
  if (why) return { refused: why };
  const t = tick(state);
  const tool = directoryName(state.saved.iam);
  const names = state.publishTicks.map((id) => ROLES_BY_ID[id].name);
  return {
    next: { ...state, published: { roleIds: [...state.publishTicks], at: t.time }, received: null, acceptedRowIds: [], clock: t.clock },
    logs: [{ event: `${names.length} console roles published to ${tool} as requestable roles: ${joinAnd(names)}`, timestamp: t.stamp }],
  };
}

export function downloadRolesLog(state: DirectoryConnectionState, roleIds: readonly RoleId[]): ConnectionStep {
  const t = tick(state);
  return {
    next: { ...state, clock: t.clock },
    logs: [{ event: `Role list downloaded for ${directoryName(state.saved.iam)}: ${roleIds.length} roles with their scope attributes`, timestamp: t.stamp }],
  };
}

/** One person as the IAM tool sends them: roles and scope already approved there. */
export interface ReceivedAssignment {
  id: string;
  /** The console persona, when the person is one. */
  personId: string | null;
  personName: string;
  roleIds: RoleId[];
  scopeText: string;
  approvedBy: string;
  approvedOn: string;
  /** The console's own check: a blocking conflict pair refuses the whole assignment. */
  refused: { rule: number; reason: string } | null;
}

/** Approved in the IAM tool by Norvik's identity team where the role's owner is the person. */
const IAM_ACCESS_TEAM = 'Norvik identity team';
const IAM_APPROVED_ON = '29 May';

function scopeText(scope: Scope): string {
  const stages = scope.stages === 'all' ? 'All of Source to Pay' : joinAnd(scope.stages.map(stageLabel));
  const categories = scope.categories === 'all' ? null : joinAnd(scope.categories);
  return categories ? `${stages} · ${categories}` : stages;
}

function nameOf(personId: string): string {
  return findPerson(personId)?.name ?? personId;
}

function approverOf(roleId: RoleId, personId: string): string {
  const ownerRoleId = ROLES_BY_ID[roleId].ownerRoleId;
  const owner = ROLE_ASSIGNMENTS.find((a) => a.roleId === ownerRoleId && a.personId !== personId);
  return owner ? nameOf(owner.personId) : IAM_ACCESS_TEAM;
}

/**
 * What "Receive now" brings in: Norvik's holders of the published roles, as approved in the IAM
 * tool, and the person in two conflicting roles whom the console refuses. Roles that were not
 * published are not requestable there, so nobody arrives with them.
 */
export function receivedAssignments(publishedRoleIds: readonly RoleId[]): ReceivedAssignment[] {
  const byPerson = new Map<string, { roleIds: RoleId[]; scope: Scope }>();
  for (const a of ROLE_ASSIGNMENTS) {
    if (!publishedRoleIds.includes(a.roleId)) continue;
    const row = byPerson.get(a.personId);
    if (row) row.roleIds.push(a.roleId);
    else byPerson.set(a.personId, { roleIds: [a.roleId], scope: a.scope });
  }
  const rows: ReceivedAssignment[] = [...byPerson.entries()].map(([personId, row]) => {
    const hit = blockingConflict(row.roleIds);
    return {
      id: `iam-${personId}`,
      personId,
      personName: nameOf(personId),
      roleIds: row.roleIds,
      scopeText: scopeText(row.scope),
      approvedBy: approverOf(row.roleIds[0], personId),
      approvedOn: IAM_APPROVED_ON,
      refused: hit ? { rule: hit.rule, reason: hit.reason } : null,
    };
  });
  const conflictRoles = SETUP_DIRECTORY_CONFLICT.roleIds.filter((id) => publishedRoleIds.includes(id));
  if (conflictRoles.length > 0) {
    const hit = blockingConflict(conflictRoles);
    rows.push({
      id: 'iam-conflict-person',
      personId: null,
      personName: SETUP_DIRECTORY_CONFLICT.personName,
      roleIds: [...conflictRoles],
      scopeText: joinAnd((['source', 'invoice', 'pay'] as const).map(stageLabel)),
      approvedBy: conflictRoles.length > 1 ? 'Two approvers' : approverOf(conflictRoles[0], ''),
      approvedOn: IAM_APPROVED_ON,
      refused: hit ? { rule: hit.rule, reason: hit.reason } : null,
    });
  }
  return rows;
}

/** The rows of the last receipt, or none. */
export function currentReceipt(state: DirectoryConnectionState): ReceivedAssignment[] {
  return state.received && state.published ? receivedAssignments(state.published.roleIds) : [];
}

/** "Receive now": the IAM tool sends who holds each published role. Refused rows are reported back. */
export function receiveAssignments(state: DirectoryConnectionState): ConnectionStep | { refused: string } {
  if (!connectionPassed(state, 'iam')) return { refused: 'Test the connection first.' };
  if (!state.published) return { refused: 'Publish the console\'s roles first. The IAM tool sends only roles it can request.' };
  const t = tick(state);
  const rows = receivedAssignments(state.published.roleIds);
  const refused = rows.filter((r) => r.refused);
  const tool = directoryName(state.saved.iam);
  const logs: ConnectionStep['logs'] = [
    {
      event: `Received ${rows.length} people with roles from ${tool}, already approved there: ${rows.length - refused.length} pass the console's check, ${refused.length} refused. Nobody has access yet`,
      timestamp: t.stamp,
    },
    ...refused.map((r) => ({
      event: `Assignment refused and reported back to ${tool}: ${r.personName}, ${joinAnd(r.roleIds.map((id) => ROLES_BY_ID[id].name))}. Conflict rule ${r.refused?.rule}: ${r.refused?.reason}`,
      timestamp: t.stamp,
      outcome: 'Blocked' as const,
    })),
  ];
  return {
    next: { ...state, received: { at: t.time }, acceptedRowIds: rows.filter((r) => !r.refused).map((r) => r.id), clock: t.clock },
    logs,
  };
}

export function toggleAccepted(state: DirectoryConnectionState, rowId: string): DirectoryConnectionState {
  const row = currentReceipt(state).find((r) => r.id === rowId);
  if (!row || row.refused) return state;
  const accepted = state.acceptedRowIds.includes(rowId)
    ? state.acceptedRowIds.filter((id) => id !== rowId)
    : [...state.acceptedRowIds, rowId];
  return { ...state, acceptedRowIds: accepted };
}

/* ---------- Stage 1 completes ---------- */

/** Why the Entra sync cannot run, or null. The sync reads the saved, tested configuration. */
export function syncRefusal(state: DirectoryConnectionState): string | null {
  if (state.path !== 'entra') return 'Sync reads Microsoft Entra ID groups. On the IAM path the IAM tool sends the assignments.';
  if (hasUnsavedChanges(state, 'entra')) return 'Save and test your changes first.';
  if (!connectionPassed(state, 'entra')) return 'Test the connection first. The sync runs only after a test has passed.';
  return null;
}

/** Why the IAM path cannot complete stage 1, or null. */
export function iamCompleteRefusal(state: DirectoryConnectionState): string | null {
  if (!connectionPassed(state, 'iam')) return 'Test the connection first.';
  if (!state.published) return 'Publish the console\'s roles first.';
  if (!state.received) return 'Receive who holds each role first.';
  if (state.acceptedRowIds.length === 0) return 'Accept at least one received assignment.';
  return null;
}

/**
 * IAM path: "Continue to Roles and scope" approves Directory once the assignments are received.
 * Nobody is given access: the role owners confirm in stage 6.
 */
export function completeIamDirectoryStage(setup: SetupState, state: DirectoryConnectionState): SetupStep {
  const why = iamCompleteRefusal(state);
  if (why) return { ok: false, reason: why };
  const rows = currentReceipt(state);
  const accepted = rows.filter((r) => state.acceptedRowIds.includes(r.id));
  // K15: what was accepted drives every later stage on this path (no groups, no mapping).
  const received: SetupState = {
    ...setup,
    directory: { ...setup.directory, source: 'iam-roles', connectionTest: 'passed', syncCount: Math.max(1, setup.directory.syncCount) },
    iam: {
      tool: directoryName(state.saved.iam),
      publishedRoleIds: [...(state.published?.roleIds ?? [])],
      people: accepted.map((r) => ({ key: r.personId ?? r.id, personId: r.personId, name: r.personName, roleIds: [...r.roleIds], scopeText: r.scopeText })),
    },
  };
  const approved = approveSetupStage(received, 'directory');
  if (!approved.ok) return approved;
  const refused = rows.filter((r) => r.refused).length;
  const left = rows.length - accepted.length - refused;
  const tool = directoryName(state.saved.iam);
  const time = addMinutes(START_TIME, Math.min(LAST_MINUTE, state.clock) + 1);
  return {
    ok: true,
    next: approved.next,
    log: {
      event: `Directory stage approved: roles come from ${tool} over SCIM. ${accepted.length} people accepted, ${refused} refused${left > 0 ? `, ${left} not accepted` : ''}, nobody given access`,
      timestamp: `${DIRECTORY_LOG_DAY} · ${time}`,
    },
  };
}

/**
 * The tour's Next on the connection step: fills the example values, saves and tests on the
 * Directory groups path, as a presenter would. Skipped when the test has already passed.
 */
export function connectForTour(state: DirectoryConnectionState): ConnectionStep {
  let s = state;
  const logs: ConnectionStep['logs'] = [];
  if (s.path !== 'entra') {
    const r = choosePath(s, 'entra');
    s = r.next;
    logs.push(...r.logs);
  }
  if (connectionPassed(s, 'entra') && !hasUnsavedChanges(s, 'entra')) return { next: s, logs };
  s = fillExampleValues(s, 'entra');
  const tested = testSavedConnection(s, 'entra');
  return { next: tested.next, logs: [...logs, ...tested.logs] };
}

/** A one-line summary of the saved Entra configuration the sync reads. */
export function entraReadSummary(cfg: EntraConfig): string {
  const groups = cfg.groupPrefix.trim() ? `security groups starting with "${cfg.groupPrefix.trim()}"` : 'all security groups';
  const schedule = cfg.schedule === 'hourly' ? 'syncs every hour' : 'syncs only when you press Sync';
  return `Reads ${groups}; category from ${cfg.categoryAttribute}, legal entity from ${cfg.entityAttribute}; ${schedule}.`;
}

/* ---------- Kept across a refresh ---------- */

/** K19: set-up's directory connection belongs to the new organisation. */
export const DIRECTORY_CONNECTION_STORAGE_KEY = 'wc_new-org_directory_connection_v1';

type Stored = Omit<DirectoryConnectionState, 'draft'>;

function isStored(v: unknown): v is Stored {
  if (!v || typeof v !== 'object') return false;
  const o = v as Partial<Stored>;
  return (
    (o.path === 'entra' || o.path === 'iam') &&
    o.saved?.entra?.path === 'entra' &&
    o.saved?.iam?.path === 'iam' &&
    typeof o.clock === 'number' &&
    Array.isArray(o.publishTicks) &&
    Array.isArray(o.acceptedRowIds) &&
    typeof o.test === 'object' &&
    typeof o.savedAt === 'object'
  );
}

/** Reads the saved connection; the form opens on what was saved. */
export function loadDirectoryConnection(storage: Pick<Storage, 'getItem'> | null): DirectoryConnectionState {
  try {
    const raw = storage?.getItem(DIRECTORY_CONNECTION_STORAGE_KEY);
    if (!raw) return initialDirectoryConnection();
    const parsed: unknown = JSON.parse(raw);
    if (!isStored(parsed)) return initialDirectoryConnection();
    const base = initialDirectoryConnection();
    const saved = { entra: { ...base.saved.entra, ...parsed.saved.entra }, iam: { ...base.saved.iam, ...parsed.saved.iam } };
    return { ...base, ...parsed, saved, draft: { entra: { ...saved.entra }, iam: { ...saved.iam } } };
  } catch {
    return initialDirectoryConnection();
  }
}

/** Keeps everything but the unsaved draft. Holds only references, never a secret. */
export function storeDirectoryConnection(storage: Pick<Storage, 'setItem'> | null, state: DirectoryConnectionState): void {
  const { draft: _draft, ...stored } = state;
  void _draft;
  try {
    storage?.setItem(DIRECTORY_CONNECTION_STORAGE_KEY, JSON.stringify(stored));
  } catch {
    // Storage full or unavailable: the connection lasts until the page is closed.
  }
}

export function clearDirectoryConnection(storage: Pick<Storage, 'removeItem'> | null): void {
  try {
    storage?.removeItem(DIRECTORY_CONNECTION_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors
  }
}

/* ---------- Page copy (Iris SU-03, SU-05; mockups s1a, s1i) ---------- */

export const DIRECTORY_PATH_OPTIONS: readonly { id: DirectoryPath; label: string; description: string }[] = [
  {
    id: 'entra',
    label: 'Directory groups',
    description: 'Microsoft Entra ID. You choose which groups the console reads, then translate them into roles in stage 2.',
  },
  {
    id: 'iam',
    label: 'IAM tool',
    description: 'SailPoint, Saviynt or Okta. Roles are requested and approved there and sent to the console.',
  },
];

/** "What happens when the test passes" (Entra path). */
export const ENTRA_WHAT_HAPPENS: readonly { label: string; value: string }[] = [
  {
    label: 'The sync reads',
    value: 'Group names and member counts first. People, with category and legal entity from the attributes you chose, only for the groups you keep in stage 2',
  },
  { label: 'Gives access to', value: 'Nobody. Roles come in stage 2, people are approved in stage 6' },
  { label: 'Never reads', value: 'Passwords or mailboxes' },
  { label: 'Changes', value: 'Nothing in the directory' },
];

/** "What changes on this path" (IAM path). */
export function iamWhatChanges(tool: string): { label: string; value: string }[] {
  return [
    { label: 'Stage 2', value: 'No groups to choose and no mapping. The sponsor still names an owner for each role.' },
    { label: 'Stage 6', value: `Role and scope are read only, "Managed in ${tool}". The role owner acknowledges, or raises "Wrong assignment".` },
    { label: 'Unchanged', value: 'Approval policy, routing, digital employees and the log stay in the console.' },
  ];
}
