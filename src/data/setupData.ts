import { holdsRole } from '../access/can';
import { describeAccess } from '../access/describe';
import { joinAnd, stageLabel } from '../access/wording';
import type { AuthorityRow, CaseOutcome, CaseType, RoleId } from '../types/access';
import { ROLE_ASSIGNMENTS } from './access/assignments';
import { AUTHORITY_ROWS } from './access/authority';
import { DEFAULT_TIME_LIMIT_HOURS, ROUTING_ROWS } from './access/routing';
import { DIGITAL_EMPLOYEES_ROSTER } from './employeeRoster';
import { isS2POngoingStep, S2P_BRANCH_STAGE_INDEX, S2P_STAGES, S2P_STAGE_STRIP_NOTE, S2PStage, S2PStep } from './s2pFlowData';
import { money, S2P_STORY } from './s2pStory';
import { CONFLICT_PAIRS } from './access/conflicts';
import { ROLES, ROLES_BY_ID } from './access/roles';
import { PEOPLE } from './mockData';

/**
 * Set up Norvik Technologies (onboarding as a new organisation): stage list, demo state and
 * seeded results for the Start and Directory screens (Iris UI-09, mockups o0 and o1).
 *
 * Stage order and "done by" come from Kiran's role map for the set-up tour. The set-up story is
 * set in June (Monday 1 June), apart from the daily story on 17 November.
 *
 * Shaped for Kiran's K12 to take over: `stage` counts the approved set-up stages (0 means
 * nothing is approved yet; Directory is then the current stage). Stages are only ever approved
 * in order, so the count says everything about which stages are done.
 */

export type SetupStageId =
  | 'directory'
  | 'roles-and-scope'
  | 'systems'
  | 'data-in-step'
  | 'process-and-policy'
  | 'people'
  | 'digital-employees'
  | 'go-live';

export interface SetupStage {
  id: SetupStageId;
  number: number;
  name: string;
  /** What the stage does, as on the Start screen. */
  what: string;
  doneBy: string;
  /** Label of the button on the Start screen when this stage is current. */
  startAction: string;
}

export const SETUP_STAGES: readonly SetupStage[] = [
  {
    id: 'directory',
    number: 1,
    name: 'Directory',
    what: "Read people and roles from Norvik's own directory or IAM tool",
    doneBy: 'Admin',
    startAction: 'Connect the directory',
  },
  {
    id: 'roles-and-scope',
    number: 2,
    name: 'Roles and scope',
    what: 'Match directory groups to console roles, name an owner and a cover for each role, check for conflicts',
    doneBy: 'Admin',
    startAction: 'Map roles and scope',
  },
  {
    id: 'systems',
    number: 3,
    name: 'Systems',
    what: 'Connect the ERP first, read-only, then invoice intake and screening',
    doneBy: 'Platform engineer',
    startAction: 'Connect the systems',
  },
  {
    id: 'data-in-step',
    number: 4,
    name: 'Data in step',
    what: 'See what the console found in the ERP data and agree an opening snapshot',
    doneBy: 'Admin, fixes made in the ERP',
    startAction: 'Open Data in step',
  },
  {
    id: 'process-and-policy',
    number: 5,
    name: 'Process and policy',
    what: 'Map every process step to a role and load the approval policy',
    doneBy: 'Admin, Controller, then CFO',
    startAction: 'Open Process and policy',
  },
  {
    id: 'people',
    number: 6,
    name: 'People',
    what: 'Each role owner confirms the people who hold the role',
    doneBy: 'Role owners',
    startAction: 'Open People',
  },
  {
    id: 'digital-employees',
    number: 7,
    name: 'Digital employees',
    what: 'Choose from the catalogue, set the role each runs under, its access and limits',
    doneBy: 'Admin, then role owners',
    startAction: 'Open Digital employees',
  },
  {
    id: 'go-live',
    number: 8,
    name: 'Go-live',
    what: 'Checklist, stop control test, go-live one stage at a time',
    doneBy: 'Controller and CFO sign',
    startAction: 'Open Go-live',
  },
];

/**
 * Stages whose screen exists. A stage whose screen is not built stays locked even when the
 * stage before it is approved, so the demo never opens an empty stage. Later prompts add ids.
 */
export const SETUP_BUILT_STAGE_IDS: readonly SetupStageId[] = [
  'directory',
  'roles-and-scope',
  'systems',
  'data-in-step',
  'process-and-policy',
];

export function findSetupStage(id: string): SetupStage | undefined {
  return SETUP_STAGES.find((s) => s.id === id);
}

export type DirectorySourceId = 'directory-groups' | 'iam-roles';

export interface SetupState {
  /**
   * True once set-up has started (by "Start as a new organisation" or by opening a set-up
   * address) until Reset demo. Set-up progress is kept while the presenter visits the daily
   * story. Menu badges read 0 only while a set-up screen is open, not for as long as this is true.
   */
  running: boolean;
  /** Number of approved set-up stages, 0 to 8 (K12 extends this to the tour's stage 9). */
  stage: number;
  directory: {
    source: DirectorySourceId;
    connectionTest: 'not-run' | 'passed';
    /** How many times "Sync now" has run. */
    syncCount: number;
  };
  /** Roles and scope (stage 2). */
  roles: {
    conflict: {
      /** True once the Admin has sent the choice to the owner of both roles (a case for the Controller). */
      sentToDecider: boolean;
      outcome: ConflictOutcomeId | null;
      reason: string;
      decidedById: string | null;
    };
    /** draft: being prepared; sent: a case with the CFO; approved: the CFO approved it. */
    mapping: 'draft' | 'sent' | 'approved';
    mappingApprovedById: string | null;
  };
  /** Systems (stage 3). */
  systems: { erpTest: ErpTestResult | null };
  /** Data in step (stage 4). */
  data: { snapshotAgreedById: string | null };
  /** Process and policy (stage 5): approval policy version 1, loaded, reviewed, approved. */
  policy: {
    loadedById: string | null;
    /** The Controller reviewed it, which sends it to the CFO as a case. */
    reviewedById: string | null;
    approvedById: string | null;
  };
}

export const SETUP_INITIAL: SetupState = {
  running: false,
  stage: 0,
  directory: { source: 'directory-groups', connectionTest: 'not-run', syncCount: 0 },
  roles: {
    conflict: { sentToDecider: false, outcome: null, reason: '', decidedById: null },
    mapping: 'draft',
    mappingApprovedById: null,
  },
  systems: { erpTest: null },
  data: { snapshotAgreedById: null },
  policy: { loadedById: null, reviewedById: null, approvedById: null },
};

export function startSetup(): SetupState {
  return {
    ...SETUP_INITIAL,
    running: true,
    directory: { ...SETUP_INITIAL.directory },
    roles: { ...SETUP_INITIAL.roles, conflict: { ...SETUP_INITIAL.roles.conflict } },
    systems: { ...SETUP_INITIAL.systems },
    data: { ...SETUP_INITIAL.data },
    policy: { ...SETUP_INITIAL.policy },
  };
}

export type SetupStageStatus = 'done' | 'current' | 'locked';

/**
 * Stages unlock only in order: a stage is done when it is among the first `stage` stages, it is
 * current when every stage before it is approved and its screen exists, otherwise it is locked.
 */
export function setupStageStatus(
  state: Pick<SetupState, 'stage'>,
  stageId: SetupStageId,
  builtStageIds: readonly SetupStageId[] = SETUP_BUILT_STAGE_IDS
): SetupStageStatus {
  const index = SETUP_STAGES.findIndex((s) => s.id === stageId);
  if (index < 0) return 'locked';
  if (index < state.stage) return 'done';
  if (index === state.stage && builtStageIds.includes(stageId)) return 'current';
  return 'locked';
}

/** Whether a stage's screen may be opened: done or current. */
export function canOpenSetupStage(
  state: Pick<SetupState, 'stage'>,
  stageId: SetupStageId,
  builtStageIds: readonly SetupStageId[] = SETUP_BUILT_STAGE_IDS
): boolean {
  return setupStageStatus(state, stageId, builtStageIds) !== 'locked';
}

/**
 * Approves a stage. Only the current stage can be approved, so stages are approved in order.
 * No UI-09 screen approves a stage yet; K12 adds who may approve each one.
 */
export function approveSetupStage(
  state: SetupState,
  stageId: SetupStageId,
  builtStageIds: readonly SetupStageId[] = SETUP_BUILT_STAGE_IDS
): { ok: true; next: SetupState } | { ok: false; reason: string } {
  const status = setupStageStatus(state, stageId, builtStageIds);
  if (status === 'done') return { ok: false, reason: 'This stage is already approved.' };
  if (status === 'locked') {
    const previous = SETUP_STAGES[SETUP_STAGES.findIndex((s) => s.id === stageId) - 1];
    return {
      ok: false,
      reason: previous
        ? `${previous.name} must be approved first.`
        : 'This stage is not open.',
    };
  }
  return { ok: true, next: { ...state, stage: state.stage + 1 } };
}

/**
 * Label of the Start screen button for the current stage: the stage's own action until the
 * stage has been started, then "Open <stage>". Directory counts as started after a sync.
 */
export function setupStageActionLabel(state: SetupState, stage: SetupStage): string {
  const started = stage.id === 'directory' && state.directory.syncCount > 0;
  return started ? `Open ${stage.name}` : stage.startAction;
}

/* ---------- Captions for the blue tour bar (copy from o0.html and o1.html) ---------- */

export const SETUP_TOUR_STAGE_COUNT = 9;

export const SETUP_TOUR_CAPTIONS = {
  start: {
    stage: 0,
    text: 'The console starts empty and closed. Morgan sees the eight stages that open it.',
  },
  directory: {
    stage: 1,
    text: 'Morgan chooses where roles come from, tests the connection and runs the first sync.',
  },
  'roles-and-scope': {
    stage: 2,
    text: "Each group is matched to a role with an owner. The check finds a conflict that already exists in Norvik's directory.",
  },
  systems: {
    stage: 3,
    text: 'Switch person to Sam Okafor. The ERP is connected first, read-only, and the test returns live counts.',
  },
  'data-in-step': {
    stage: 4,
    text: 'The console reports what it found in the ERP. It checks and counts. Every fix is made in the ERP.',
  },
  'process-and-policy': {
    stage: 5,
    text: 'Every process step gets a role. The approval policy is pre-filled from the ERP, with differences flagged. Admin loads, Controller reviews, CFO approves.',
  },
} as const;

/* ---------- Start screen ---------- */

export const SETUP_ORGANISATION_NAME = 'Norvik Technologies';
export const SETUP_DATE_LABEL = 'Monday 1 June';
export const SETUP_START_INTRO =
  'Nothing is connected, nobody has access and no digital employee runs. Each stage opens when the one before it is approved.';

/**
 * Holders of the Admin role, read from the role assignments in seed order (so the second Admin
 * appears as soon as the assignments name one). Only people in PEOPLE are listed.
 */
export function setupAdminIds(): string[] {
  const ids = ROLE_ASSIGNMENTS.filter((a) => a.roleId === 'admin').map((a) => a.personId);
  return [...new Set(ids)].filter((id) => PEOPLE.some((p) => p.id === id));
}

/** Admins named by the CFO sponsor, by person id in PEOPLE. The first runs set-up. */
export const SETUP_SPONSOR = {
  sponsorId: 'elena-marsh',
  /** Every holder of the Admin role, first the Admin who runs set-up, then the second Admin. */
  adminIds: setupAdminIds() as readonly string[],
};

export const SETUP_ADMIN_NOTE_TWO = 'Two Admins, so nobody is the single holder.';
export const SETUP_ADMIN_NOTE = 'An Admin configures and never decides a business case.';

/** The note under "Admins named by the sponsor": the two-Admins line only when two or more are found. */
export function setupAdminNote(adminCount: number): string {
  return adminCount > 1 ? `${SETUP_ADMIN_NOTE_TWO} ${SETUP_ADMIN_NOTE}` : SETUP_ADMIN_NOTE;
}

/**
 * Roles Norvik will hold, so each needs an owner named in Roles and scope: every console role
 * except the gaps (defined with no holder and no directory group). Counted from the role list
 * (12 since Platform engineer was added), never typed: Roles and scope shows the groups the
 * first sync matched plus the roles with no group yet.
 */
export const SETUP_ROLES_NEEDING_OWNER = ROLES.filter((role) => role.directoryGroup !== null);

/** "Where Norvik stands" before any stage is approved (o0). People with access is the Admins. */
export const SETUP_STANDING_START = {
  rolesWithOwner: 0,
  rolesTotal: SETUP_ROLES_NEEDING_OWNER.length,
  systemsConnected: 0,
  rulesApproved: 'None',
  digitalEmployeesRunning: 0,
};

/* ---------- Directory screen ---------- */

export interface DirectorySource {
  id: DirectorySourceId;
  label: string;
  description: string;
  /** Text under the choice that explains what the choice means at Norvik. */
  explanation: string;
}

export const DIRECTORY_SOURCES: readonly DirectorySource[] = [
  {
    id: 'directory-groups',
    label: 'Directory groups',
    description:
      'Microsoft Entra ID (Active Directory). A group gives a role. Access is proposed and approved in the console.',
    explanation:
      'The console reads people and groups from Microsoft Entra ID. The next stage matches each group to a console role, and role owners confirm the people.',
  },
  {
    id: 'iam-roles',
    label: 'IAM roles',
    description:
      'SailPoint, Saviynt or Okta. Roles are requested and approved there. The console receives who holds what.',
    explanation:
      'Roles are defined in the IAM tool. The console publishes its role list to the IAM tool and receives who holds each role. Requests and approvals stay in the IAM tool.',
  },
];

export const DIRECTORY_CONNECTION = {
  name: 'Microsoft Entra ID',
  signIn: '"Sign in with Microsoft"',
  passwords: 'Never held by the console',
  reads: 'People, groups, category, manager, status',
  sync: 'Daily at 09:00, or on demand',
  connectedById: 'morgan-ellis',
  /** When the connection test passed. Shown only once the test has passed. */
  connectedAt: 'Mon 1 Jun, 10:08',
  /** Shown as "Status" in place of "Connected by" until the connection test has passed. */
  notConnected: 'Not connected yet',
} as const;

export interface DirectorySyncResult {
  finishedAt: string;
  peopleFound: number;
  groupsFound: number;
  peopleWithAccess: number;
  passwordsStored: number;
}

export const DIRECTORY_SYNC_RESULT: DirectorySyncResult = {
  finishedAt: '10:12',
  peopleFound: 14,
  groupsFound: 8,
  peopleWithAccess: 0,
  passwordsStored: 0,
};

/** Minutes between one seeded sync and the next. */
export const DIRECTORY_REPEAT_SYNC_MINUTES = 3;

/** "10:12" plus `minutes`, as "HH:MM" (same day). */
export function addMinutes(time: string, minutes: number): string {
  const [h, m] = time.split(':').map(Number);
  const total = h * 60 + m + minutes;
  return `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/** Seeded finish time of sync number `syncNumber` (1 is the first sync): 3 minutes after the one before. */
export function directorySyncTime(syncNumber: number): string {
  const repeats = Math.max(0, syncNumber - 1);
  return addMinutes(DIRECTORY_SYNC_RESULT.finishedAt, repeats * DIRECTORY_REPEAT_SYNC_MINUTES);
}

export const DIRECTORY_LOG_DAY = 'Mon 1 Jun';

/** Sentence for a repeat sync: no changes since the sync before it. */
export function directoryRepeatSyncNote(syncNumber: number): string {
  return `no changes since ${directorySyncTime(syncNumber - 1)}`;
}

export interface SetupLogDraft {
  event: string;
  timestamp: string;
}

/** Test connection: a seeded pass. Nothing connects to a real directory. */
export function testDirectoryConnection(state: SetupState): SetupState {
  return { ...state, directory: { ...state.directory, connectionTest: 'passed' } };
}

/**
 * Sync now: the seeded first-sync result. The sync tests the connection first. A sync gives
 * nobody access. A repeat sync finds no changes. Returns the next state and a log line.
 */
export function runDirectorySync(state: SetupState): {
  next: SetupState;
  result: DirectorySyncResult;
  log: SetupLogDraft;
} {
  const r = DIRECTORY_SYNC_RESULT;
  const syncNumber = state.directory.syncCount + 1;
  const event =
    syncNumber === 1
      ? `Directory synced from ${DIRECTORY_CONNECTION.name}: ${r.peopleFound} people and ${r.groupsFound} groups found, ${r.peopleWithAccess} people given access`
      : `Directory synced again from ${DIRECTORY_CONNECTION.name}: ${directoryRepeatSyncNote(syncNumber)}`;
  return {
    next: {
      ...state,
      directory: {
        ...state.directory,
        connectionTest: 'passed',
        syncCount: syncNumber,
      },
    },
    result: r,
    log: { event, timestamp: `${DIRECTORY_LOG_DAY} · ${directorySyncTime(syncNumber)}` },
  };
}

/* ---------- Shared by the stage screens ---------- */

/** A set-up action that worked: the next state and one log line. Or why it cannot be done. */
export type SetupStep =
  | { ok: true; next: SetupState; log: SetupLogDraft }
  | { ok: false; reason: string };

function refuse(reason: string): SetupStep {
  return { ok: false, reason };
}

export function personName(personId: string): string {
  return PEOPLE.find((p) => p.id === personId)?.name ?? personId;
}

/** "Claire Bennett (Controller)": the name from PEOPLE, the role from describeAccess(). */
export function personWithRole(personId: string): string {
  return `${personName(personId)} (${describeAccess({ id: personId }).roleNames})`;
}

/** People who hold `roleId`, in seed order. */
export function roleHolderIds(roleId: RoleId): string[] {
  return [...new Set(ROLE_ASSIGNMENTS.filter((a) => a.roleId === roleId).map((a) => a.personId))];
}

/** "Where Norvik stands" on the Start screen, from the approved stages. */
export function setupStanding(state: Pick<SetupState, 'stage'>) {
  const rolesApproved = state.stage >= SETUP_STAGES.findIndex((s) => s.id === 'roles-and-scope') + 1;
  const systemsApproved = state.stage >= SETUP_STAGES.findIndex((s) => s.id === 'systems') + 1;
  return {
    ...SETUP_STANDING_START,
    rolesWithOwner: rolesApproved ? SETUP_STANDING_START.rolesTotal : 0,
    systemsConnected: systemsApproved ? SETUP_SYSTEMS.filter((s) => s.connectsInStage).length : 0,
    rulesApproved: state.stage >= SETUP_STAGES.findIndex((s) => s.id === 'process-and-policy') + 1 ? 'Policy version 1' : SETUP_STANDING_START.rulesApproved,
  };
}

/* ---------- Stage 1 completes: Directory ---------- */

/**
 * "Map roles and scope" on the Directory screen: the Admin approves Directory once the first sync
 * has run, and Roles and scope opens. Stamped 3 minutes after the last sync.
 */
export function completeDirectoryStage(state: SetupState): SetupStep {
  if (state.directory.syncCount === 0) return refuse('Run the first sync to continue.');
  const approved = approveSetupStage(state, 'directory');
  if (!approved.ok) return approved;
  const r = DIRECTORY_SYNC_RESULT;
  return {
    ok: true,
    next: approved.next,
    log: {
      event: `Directory stage approved: ${r.peopleFound} people and ${r.groupsFound} groups read from ${DIRECTORY_CONNECTION.name}, ${r.peopleWithAccess} people given access`,
      timestamp: `${DIRECTORY_LOG_DAY} · ${addMinutes(directorySyncTime(state.directory.syncCount), DIRECTORY_REPEAT_SYNC_MINUTES)}`,
    },
  };
}

/* ---------- Stage 2: Roles and scope (o2) ---------- */

export const ROLES_LOG_DAY = 'Tue 2 Jun';

/** Label for the owner or cover above every console role: the sponsor on Norvik's board. */
export const BOARD_SPONSOR_LABEL = 'Board sponsor';

/**
 * Groups the first sync found in Norvik's directory in June, by the console role each matches
 * (group names come from the role list), with the people in each group. Their number is the
 * sync's "groups found".
 */
export const SETUP_MATCHED_GROUPS: readonly { roleId: RoleId; people: number }[] = [
  { roleId: 'cfo', people: 1 },
  { roleId: 'controller', people: 1 },
  { roleId: 'ap-lead', people: 3 },
  { roleId: 'trade-compliance-lead', people: 1 },
  { roleId: 'category-manager', people: 1 },
  { roleId: 'buyer', people: 1 },
  { roleId: 'supplier-master-lead', people: 2 },
  { roleId: 'auditor', people: 1 },
];

/** Roles Norvik will hold whose group the directory does not have yet: every role needing an owner that no group matched. */
export const SETUP_ROLES_WITHOUT_GROUP = SETUP_ROLES_NEEDING_OWNER.filter(
  (role) => !SETUP_MATCHED_GROUPS.some((g) => g.roleId === role.id)
);

export interface OwnerAndCover {
  ownerRoleId: RoleId;
  /** Null: nobody in the console stands above the owner, so the board sponsor covers. */
  coverRoleId: RoleId | null;
}

/**
 * Owner and cover of a role. The owner is the role's `ownerRoleId`. The cover is the first of the
 * owner's role above, the Controller, then the CFO, that is neither the owner nor the role
 * itself (the order of access spec section 8, K4), so owner and cover are always two roles held
 * by two different people.
 */
export function roleOwnerAndCover(roleId: RoleId): OwnerAndCover {
  const ownerRoleId = ROLES_BY_ID[roleId].ownerRoleId;
  const candidates: (RoleId | null)[] = [ROLES_BY_ID[ownerRoleId].roleAboveId, 'controller', 'cfo'];
  const coverRoleId =
    candidates.find((c): c is RoleId => c !== null && c !== ownerRoleId && c !== roleId) ?? null;
  return { ownerRoleId, coverRoleId };
}

/** "Controller · cover CFO"; the CFO owns its own role as sponsor. */
export function ownerAndCoverText(roleId: RoleId): string {
  const { ownerRoleId, coverRoleId } = roleOwnerAndCover(roleId);
  const owner = ownerRoleId === roleId ? `${ROLES_BY_ID[ownerRoleId].name} (sponsor)` : ROLES_BY_ID[ownerRoleId].name;
  const cover = coverRoleId ? ROLES_BY_ID[coverRoleId].name : BOARD_SPONSOR_LABEL;
  return `${owner} · cover ${cover}`;
}

/**
 * Where a role's scope comes from, in words, from the holders' assignments as describeAccess()
 * reads them: "All of Source to Pay", "Invoice and Pay stages", "Source and onboard stage · one
 * category, from the category attribute".
 */
export function roleScopeSource(roleId: RoleId): string {
  const role = ROLES_BY_ID[roleId];
  const scopes = roleHolderIds(roleId)
    .flatMap((id) => describeAccess({ id }).assignments)
    .filter((a) => a.roleId === roleId)
    .map((a) => a.scope);
  const scope = scopes[0];
  if (!scope) return 'No holder yet';
  const parts: string[] = [];
  if (scope.stages === 'all') parts.push('All of Source to Pay');
  else {
    const labels = scope.stages.map(stageLabel);
    parts.push(`${joinAnd(labels)} ${labels.length === 1 ? 'stage' : 'stages'}`);
  }
  if (scopes.some((s) => s.categories !== 'all')) parts.push('one category, from the category attribute');
  if (role.readOnly) parts.push('read only');
  else if (!role.permissions.includes('case.view') || role.permissions.includes('config.propose')) {
    parts.push('configuration only');
  }
  return parts.join(' · ');
}

/** The conflict the check finds in Norvik's directory: one person in two groups that may not be held together. */
export const SETUP_DIRECTORY_CONFLICT = {
  personName: 'Jun Ishikawa',
  jobTitle: 'AP supervisor',
  roleIds: ['ap-lead', 'supplier-master-lead'] as const satisfies readonly RoleId[],
  story: "Jun was added to the second group to cover a colleague's leave and was never removed.",
  exceptionDays: 30,
};

/** The conflict rule in CONFLICT_PAIRS that the two roles break, numbered from 1, with its reason. */
export function directoryConflictRule(): { number: number; reason: string } {
  const [x, y] = SETUP_DIRECTORY_CONFLICT.roleIds;
  const index = CONFLICT_PAIRS.findIndex((p) => (p.a === x && p.b === y) || (p.a === y && p.b === x));
  if (index < 0) throw new Error('The directory conflict is not a conflict pair');
  return { number: index + 1, reason: CONFLICT_PAIRS[index].reason };
}

/** The role that decides the conflict: the owner of both roles. */
export function conflictDeciderRoleId(): RoleId {
  const owners = [...new Set(SETUP_DIRECTORY_CONFLICT.roleIds.map((id) => ROLES_BY_ID[id].ownerRoleId))];
  if (owners.length !== 1) throw new Error('The two roles in conflict have different owners');
  return owners[0];
}

export type ConflictOutcomeId = 'keep-ap-lead' | 'keep-supplier-master-lead' | 'exception';

export interface ConflictOutcome {
  id: ConflictOutcomeId;
  label: string;
  /** What will happen, said before the choice is made. */
  effect: string;
  reasonRequired: boolean;
}

function groupOf(roleId: RoleId): string {
  return ROLES_BY_ID[roleId].directoryGroup ?? ROLES_BY_ID[roleId].name;
}

export function conflictOutcomes(): ConflictOutcome[] {
  const [apLead, supplierMaster] = SETUP_DIRECTORY_CONFLICT.roleIds;
  const first = SETUP_DIRECTORY_CONFLICT.personName.split(' ')[0];
  const decider = ROLES_BY_ID[conflictDeciderRoleId()].name;
  return [
    {
      id: 'keep-ap-lead',
      label: `Keep ${ROLES_BY_ID[apLead].name} only`,
      effect: `Norvik removes ${first} from ${groupOf(supplierMaster)} in the directory. The next sync clears the conflict.`,
      reasonRequired: false,
    },
    {
      id: 'keep-supplier-master-lead',
      label: `Keep ${ROLES_BY_ID[supplierMaster].name} only`,
      effect: `Norvik removes ${first} from ${groupOf(apLead)} in the directory. The next sync clears the conflict.`,
      reasonRequired: false,
    },
    {
      id: 'exception',
      label: `Record a ${SETUP_DIRECTORY_CONFLICT.exceptionDays}-day exception`,
      effect: `Both roles stay for ${SETUP_DIRECTORY_CONFLICT.exceptionDays} days. Needs the ${decider}'s approval and a reason.`,
      reasonRequired: true,
    },
  ];
}

export function conflictSettled(state: SetupState): boolean {
  return state.roles.conflict.outcome !== null;
}

/** "Send the choice to Claire Bennett": the Admin raises a case for the owner of both roles. The Admin cannot choose. */
export function sendConflictToDecider(state: SetupState, personId: string): SetupStep {
  if (state.roles.conflict.sentToDecider) return refuse('The choice is already with the Controller.');
  if (!holdsRole({ id: personId }, 'admin')) return refuse('Only an Admin sends the choice.');
  const deciderRoleId = conflictDeciderRoleId();
  const decider = roleHolderIds(deciderRoleId)[0];
  const [x, y] = SETUP_DIRECTORY_CONFLICT.roleIds;
  return {
    ok: true,
    next: {
      ...state,
      roles: { ...state.roles, conflict: { ...state.roles.conflict, sentToDecider: true } },
    },
    log: {
      event: `Conflict sent to ${decider ? personWithRole(decider) : ROLES_BY_ID[deciderRoleId].name} to decide: ${SETUP_DIRECTORY_CONFLICT.personName} is in ${groupOf(x)} and ${groupOf(y)}`,
      timestamp: `${ROLES_LOG_DAY} · 09:40`,
    },
  };
}

/** Why `personId` may not choose the conflict outcome, or null when they may. */
export function conflictChoiceRefusal(state: SetupState, personId: string): string | null {
  const deciderRoleId = conflictDeciderRoleId();
  const decider = roleHolderIds(deciderRoleId)[0];
  const deciderText = decider
    ? `the ${ROLES_BY_ID[deciderRoleId].name}, ${personName(decider)}`
    : `the ${ROLES_BY_ID[deciderRoleId].name}`;
  if (conflictSettled(state)) return 'The conflict is settled.';
  if (!holdsRole({ id: personId }, deciderRoleId)) {
    return `Only ${deciderText} can choose. An Admin sends the choice and cannot make it.`;
  }
  if (!state.roles.conflict.sentToDecider) return 'The Admin has not sent this choice yet.';
  return null;
}

/** The Controller settles the conflict. A reason is required for the exception. */
export function decideConflict(
  state: SetupState,
  personId: string,
  outcomeId: ConflictOutcomeId,
  reason: string
): SetupStep {
  const refusal = conflictChoiceRefusal(state, personId);
  if (refusal) return refuse(refusal);
  const outcome = conflictOutcomes().find((o) => o.id === outcomeId);
  if (!outcome) return refuse('Choose an outcome to continue.');
  const trimmed = reason.trim();
  if (outcome.reasonRequired && !trimmed) return refuse('Give a reason to record the exception.');
  return {
    ok: true,
    next: {
      ...state,
      roles: {
        ...state.roles,
        conflict: { ...state.roles.conflict, outcome: outcomeId, reason: trimmed, decidedById: personId },
      },
    },
    log: {
      event: `Conflict for ${SETUP_DIRECTORY_CONFLICT.personName} settled: ${outcome.label}${trimmed ? `. Reason: ${trimmed}` : ''}`,
      timestamp: `${ROLES_LOG_DAY} · 11:05`,
    },
  };
}

/** Why `personId` may not send the mapping for approval now, or null. */
export function sendMappingRefusal(state: SetupState, personId: string): string | null {
  if (state.roles.mapping !== 'draft') return 'The mapping is already sent.';
  if (!conflictSettled(state)) return 'Settle the conflict to send the mapping.';
  if (!holdsRole({ id: personId }, 'admin')) return 'Only an Admin sends the mapping.';
  return null;
}

/** The sponsor who approves the mapping: the holder of the CFO role. */
export function mappingApproverId(): string | undefined {
  return roleHolderIds('cfo')[0];
}

/** "Send mapping for approval": a case for the CFO. */
export function sendMappingForApproval(state: SetupState, personId: string): SetupStep {
  const refusal = sendMappingRefusal(state, personId);
  if (refusal) return refuse(refusal);
  const approver = mappingApproverId();
  return {
    ok: true,
    next: { ...state, roles: { ...state.roles, mapping: 'sent' } },
    log: {
      event: `Mapping sent to ${approver ? personWithRole(approver) : ROLES_BY_ID.cfo.name} for approval: ${SETUP_MATCHED_GROUPS.length} groups matched to console roles, owner and cover named for ${SETUP_ROLES_NEEDING_OWNER.length} roles`,
      timestamp: `${ROLES_LOG_DAY} · 11:20`,
    },
  };
}

/** Why `personId` may not approve the mapping, or null. */
export function approveMappingRefusal(state: SetupState, personId: string): string | null {
  if (state.roles.mapping === 'approved') return 'The mapping is approved.';
  if (state.roles.mapping !== 'sent') return 'The mapping has not been sent for approval yet.';
  if (!holdsRole({ id: personId }, 'cfo')) {
    const approver = mappingApproverId();
    return `Only the CFO${approver ? `, ${personName(approver)},` : ''} approves the mapping and the role owners it names.`;
  }
  return null;
}

/** The CFO approves the mapping and the owners it names: Roles and scope is approved. */
export function approveMapping(state: SetupState, personId: string): SetupStep {
  const refusal = approveMappingRefusal(state, personId);
  if (refusal) return refuse(refusal);
  const approved = approveSetupStage(state, 'roles-and-scope');
  if (!approved.ok) return approved;
  return {
    ok: true,
    next: {
      ...approved.next,
      roles: { ...approved.next.roles, mapping: 'approved', mappingApprovedById: personId },
    },
    log: {
      event: `Mapping approved with the owner and cover of ${SETUP_ROLES_NEEDING_OWNER.length} roles. Roles and scope stage approved`,
      timestamp: `${ROLES_LOG_DAY} · 15:30`,
    },
  };
}

/* ---------- Stage 3: Systems (o3) ---------- */

export const SYSTEMS_LOG_DAY = 'Wed 3 Jun';

export type SetupSystemState = 'erp' | 'simulated' | 'planned';

export interface SetupSystem {
  order: string;
  name: string;
  reads: string;
  access: 'Read only' | 'Not connected' | 'Status only';
  /** 'erp': connected once its test passes. */
  state: SetupSystemState;
  /** Role that approved (or must approve) the connection, and for which role's work, if not its own. */
  approverRoleId: RoleId | null;
  approvedForRoleId?: RoleId;
  /** Null while waiting for the approver. */
  approvedOn: string | null;
  /** Counted in "Systems connected" once the stage is approved. */
  connectsInStage: boolean;
}

/** Rows in connection order: the ERP first, the bank last. */
export const SETUP_SYSTEMS: readonly SetupSystem[] = [
  {
    order: '1',
    name: 'Odoo ERP',
    reads: 'Suppliers, purchase orders, receipts, bills',
    access: 'Read only',
    state: 'erp',
    approverRoleId: 'controller',
    approvedOn: '3 Jun',
    connectsInStage: true,
  },
  {
    order: '2',
    name: 'Invoice intake',
    reads: 'Incoming supplier invoices',
    access: 'Read only',
    state: 'simulated',
    approverRoleId: ROLES_BY_ID['ap-lead'].ownerRoleId,
    approvedForRoleId: 'ap-lead',
    approvedOn: '3 Jun',
    connectsInStage: false,
  },
  {
    order: '3',
    name: 'Sanctions screening',
    reads: 'Screening results for suppliers',
    access: 'Read only',
    state: 'simulated',
    approverRoleId: 'controller',
    approvedOn: null,
    connectsInStage: false,
  },
  {
    order: 'Later',
    name: 'Customs broker feed, supplier portal, tax ID check, contract store',
    reads: 'Needed when Source, Order and trade checks go live',
    access: 'Not connected',
    state: 'planned',
    approverRoleId: null,
    approvedOn: null,
    connectsInStage: false,
  },
  {
    order: 'Last',
    name: 'Bank',
    reads: 'Payment status only',
    access: 'Status only',
    state: 'planned',
    approverRoleId: null,
    approvedOn: null,
    connectsInStage: false,
  },
];

/** "Controller · approved 3 Jun", "Controller, owner of the AP lead role · approved 3 Jun". */
export function systemApprovalText(system: SetupSystem): string {
  if (!system.approverRoleId) return '';
  const who = system.approvedForRoleId
    ? `${ROLES_BY_ID[system.approverRoleId].name}, owner of the ${ROLES_BY_ID[system.approvedForRoleId].name} role`
    : ROLES_BY_ID[system.approverRoleId].name;
  return system.approvedOn ? `${who} · approved ${system.approvedOn}` : who;
}

/** The ERP connection as proposed and approved (o3). The gateway id of the ERP connector is 'odoo'. */
export const SETUP_ERP_CONNECTION = {
  gatewayConnectorId: 'odoo',
  keys: 'Held in the gateway, never in the browser',
  callsAllowed: 'Read only, to listed hosts',
  proposedById: 'sam-okafor',
  proposedAt: '3 Jun, 11:32',
  approvedById: 'claire-bennett',
  approvedAt: '3 Jun, 14:05',
  testedAt: '11:40',
} as const;

export interface ErpCounts {
  suppliers: number;
  purchaseOrders: number;
  receipts: number;
  bills: number;
}

/** Counts shown when the gateway cannot be reached: seeded, marked "Simulated". */
export const SETUP_ERP_SEEDED_COUNTS: ErpCounts = {
  suppliers: 86,
  purchaseOrders: 214,
  receipts: 190,
  bills: 208,
};

export interface ErpTestResult {
  source: 'live' | 'simulated';
  counts: ErpCounts;
  /** Why the counts are simulated (the gateway's answer), or null when live. */
  note: string | null;
}

export const SETUP_ERP_GATEWAY_DOWN =
  'The integration gateway is not running (start it with npm run gateway), so these are seeded counts.';

/** Live counts from the gateway when the ERP connector answers with records, otherwise the seeded counts with the reason. */
export function erpTestResultFrom(
  gateway:
    | { ok: true; connectors: { id: string; state: string; records: ErpCounts | null }[] }
    | { ok: false; reason: string }
): ErpTestResult {
  if (!gateway.ok) {
    return { source: 'simulated', counts: SETUP_ERP_SEEDED_COUNTS, note: SETUP_ERP_GATEWAY_DOWN };
  }
  const erp = gateway.connectors.find((c) => c.id === SETUP_ERP_CONNECTION.gatewayConnectorId);
  if (erp && erp.state === 'connected' && erp.records) {
    return { source: 'live', counts: { ...erp.records }, note: null };
  }
  return {
    source: 'simulated',
    counts: SETUP_ERP_SEEDED_COUNTS,
    note: 'The integration gateway is running, but the ERP sandbox did not answer with records, so these are seeded counts.',
  };
}

/** Records the ERP test: read-only counts, live or simulated. Nothing is written to the ERP. */
export function recordErpTest(state: SetupState, result: ErpTestResult): SetupStep {
  const c = result.counts;
  return {
    ok: true,
    next: { ...state, systems: { ...state.systems, erpTest: result } },
    log: {
      event: `${SETUP_SYSTEMS[0].name} test passed, read only (${result.source === 'live' ? 'live' : 'simulated'}): ${c.suppliers} suppliers, ${c.purchaseOrders} purchase orders, ${c.receipts} receipts, ${c.bills} bills`,
      timestamp: `${SYSTEMS_LOG_DAY} · ${SETUP_ERP_CONNECTION.testedAt}`,
    },
  };
}

/** "Open Data in step": Systems is approved once the ERP test has passed. */
export function completeSystemsStage(state: SetupState): SetupStep {
  if (!state.systems.erpTest) return refuse('Test the ERP connection to continue.');
  const approved = approveSetupStage(state, 'systems');
  if (!approved.ok) return approved;
  return {
    ok: true,
    next: approved.next,
    log: {
      event: `Systems stage approved: ${SETUP_SYSTEMS[0].name} connected read only`,
      timestamp: `${SYSTEMS_LOG_DAY} · 14:10`,
    },
  };
}

/* ---------- Stage 4: Data in step (o4) ---------- */

export const DATA_LOG_DAY = 'Thu 4 Jun';
export const DATA_CHECKED_AT = '4 Jun, 08:30';
export const SNAPSHOT_AGREED_ON = '4 Jun';

export interface DataCheckRow {
  id: string;
  label: string;
  count: number;
  total: number;
  why: string;
  /** Role that owns the records and fixes them in the ERP. */
  ownerRoleId: RoleId;
}

/** What the console found in the ERP data. Placeholder figures (decision D5). */
export const SETUP_DATA_CHECKS: readonly DataCheckRow[] = [
  {
    id: 'duplicate-suppliers',
    label: 'Suppliers that look like duplicates',
    count: 4,
    total: SETUP_ERP_SEEDED_COUNTS.suppliers,
    why: 'Same tax ID or bank account under two names',
    ownerRoleId: 'supplier-master-lead',
  },
  {
    id: 'no-tax-id',
    label: 'Suppliers with no tax ID',
    count: 7,
    total: SETUP_ERP_SEEDED_COUNTS.suppliers,
    why: 'Cannot be screened or matched to a tax record',
    ownerRoleId: 'supplier-master-lead',
  },
  {
    id: 'no-verified-bank',
    label: 'Suppliers with no verified bank account',
    count: 5,
    total: SETUP_ERP_SEEDED_COUNTS.suppliers,
    why: 'Payment stays blocked for these',
    ownerRoleId: 'supplier-master-lead',
  },
  {
    id: 'no-payment-terms',
    label: 'Suppliers with no payment terms',
    count: 3,
    total: SETUP_ERP_SEEDED_COUNTS.suppliers,
    why: 'Due dates cannot be worked out',
    ownerRoleId: 'supplier-master-lead',
  },
  {
    id: 'po-lines-no-category',
    label: 'Purchase order lines with no category',
    count: 31,
    total: 1120,
    why: 'Scope cannot work on these lines',
    ownerRoleId: 'procurement-operations-lead',
  },
  {
    id: 'cost-centres-no-owner',
    label: 'Cost centres with no owner',
    count: 2,
    total: 38,
    why: 'No budget owner to route to',
    ownerRoleId: 'controller',
  },
  {
    id: 'approvers-not-in-directory',
    label: 'Approvers in the ERP who are not in the directory',
    count: 1,
    total: 19,
    why: 'Left Norvik, still set as an approver',
    ownerRoleId: 'controller',
  },
];

/** What is open on the day the console starts. */
export const SETUP_OPENING_SNAPSHOT: readonly { label: string; value: number }[] = [
  { label: 'Open purchase orders', value: SETUP_ERP_SEEDED_COUNTS.purchaseOrders },
  { label: 'Unpaid invoices', value: SETUP_ERP_SEEDED_COUNTS.bills },
  { label: 'Receipts not yet invoiced', value: 22 },
];

export const SETUP_SNAPSHOT_USE = 'The dry run and the first cycle';

/** The Controller agrees the opening snapshot. */
export const SNAPSHOT_AGREER_ROLE_ID: RoleId = 'controller';

/** Why `personId` may not agree the snapshot, or null. */
export function agreeSnapshotRefusal(state: SetupState, personId: string): string | null {
  if (state.data.snapshotAgreedById) return 'The snapshot is agreed.';
  if (!holdsRole({ id: personId }, SNAPSHOT_AGREER_ROLE_ID)) {
    const holder = roleHolderIds(SNAPSHOT_AGREER_ROLE_ID)[0];
    return `Only the ${ROLES_BY_ID[SNAPSHOT_AGREER_ROLE_ID].name}${holder ? `, ${personName(holder)},` : ''} agrees the opening snapshot.`;
  }
  return null;
}

/** The Controller agrees the opening snapshot: Data in step is approved. Gaps stay open. */
export function agreeOpeningSnapshot(state: SetupState, personId: string): SetupStep {
  const refusal = agreeSnapshotRefusal(state, personId);
  if (refusal) return refuse(refusal);
  const approved = approveSetupStage(state, 'data-in-step');
  if (!approved.ok) return approved;
  const figures = SETUP_OPENING_SNAPSHOT.map((r) => `${r.value} ${r.label.toLowerCase()}`).join(', ');
  return {
    ok: true,
    next: { ...approved.next, data: { ...approved.next.data, snapshotAgreedById: personId } },
    log: {
      event: `Opening snapshot agreed: ${figures}. Data in step stage approved`,
      timestamp: `${DATA_LOG_DAY} · 09:15`,
    },
  };
}

/* ---------- Stage 5: Process and policy, and the role map (o5, orm) ---------- */

export const POLICY_LOG_DAY = 'Fri 5 Jun';
export const POLICY_LOADED_AT = '5 Jun, 09:20';
export const POLICY_REVIEWED_AT = '5 Jun, 15:10';
export const POLICY_APPROVED_AT = '5 Jun, 17:05';

/** The roles that load, review and approve the approval policy, in that order (Kiran: Admin loads, Controller reviews, CFO approves). */
export const POLICY_CHAIN: { loads: RoleId; reviews: RoleId; approves: RoleId } = {
  loads: 'admin',
  reviews: 'controller',
  approves: 'cfo',
};

/**
 * The business decisions the approval policy covers: every routed case type except the four
 * decided by the owner of the role concerned and go-live (those are set-up and change cases).
 */
const POLICY_EXCLUDED: readonly CaseType[] = ['config-change', 'access-request', 'agent-assignment', 'agent-move-up', 'go-live'];

/** Kind of decision, as a row label in the policy and routing tables. Wording only; roles and amounts come from the access data. */
export const POLICY_KIND_LABELS: Partial<Record<CaseType, string>> = {
  'po-above-buyer-cap': 'Purchase order above buyer limit',
  'invoice-match-exception': 'Invoice match exception',
  'duty-correction': 'Duty variance',
  'sourcing-recommendation': 'Sourcing recommendation',
  'supplier-award': 'Supplier award',
  'supplier-activation': 'Supplier activation',
  'supplier-bank-change': 'Supplier bank detail change',
  'duplicate-invoice': 'Duplicate invoice',
  'invoice-without-po': 'Invoice without a purchase order',
  'supplier-claim': 'Supplier claim',
  'payment-run-release': 'Payment run release',
};

/**
 * The ERP's own approval set-up for each kind of decision, read in Systems and shown beside
 * policy version 1. Placeholder figures (decision D5). `differs` marks a policy row that
 * departs from the ERP; each such row carries its reason.
 */
export const SETUP_ERP_APPROVALS: Partial<Record<CaseType, { erpToday: string; differs: boolean; reason?: string }>> = {
  'po-above-buyer-cap': { erpToday: `Above ${money(10_000)}`, differs: true, reason: 'Fewer, larger orders go for approval' },
  'invoice-match-exception': { erpToday: `${money(50)} or 2%`, differs: true, reason: 'A tighter tolerance, the same for every supplier' },
  'duty-correction': { erpToday: `One approver above ${money(5_000)}`, differs: true, reason: 'Duty is checked on every entry summary, in bands' },
  'sourcing-recommendation': { erpToday: 'No rule', differs: true, reason: 'A recommendation from a digital employee always needs a person' },
  'supplier-award': { erpToday: 'Any amount', differs: false },
  'supplier-activation': { erpToday: 'Any amount', differs: false },
  'supplier-bank-change': { erpToday: 'Any amount, one approver', differs: true, reason: 'A second approver on every bank change' },
  'duplicate-invoice': { erpToday: 'No rule', differs: true, reason: 'Every suspected duplicate is stopped and decided' },
  'invoice-without-po': { erpToday: 'By cost centre', differs: true, reason: 'Amount bands replace cost centre approvers' },
  'supplier-claim': { erpToday: 'Any amount', differs: false },
  'payment-run-release': { erpToday: 'Any amount, one approver', differs: true, reason: 'A second approver on large runs and on a first payment to a changed bank account' },
};

/** A band as words: "Any amount", "Up to $25,000", "Above $100,000", "$1,000 to $25,000". */
export function policyBandLabel(row: Pick<AuthorityRow, 'min' | 'max'>): string {
  if (row.min === 0 && row.max === null) return 'Any amount';
  if (row.max === null) return `Above ${money(row.min)}`;
  if (row.min === 0) return `Up to ${money(row.max)}`;
  return `${money(row.min)} to ${money(row.max)}`;
}

/** Authority rows a person decides (not a digital employee within its limit, not a band that raises no case), in band order. */
function personAuthorityRows(caseType: CaseType): (AuthorityRow & { decidingRoleId: RoleId })[] {
  return AUTHORITY_ROWS.filter(
    (r): r is AuthorityRow & { decidingRoleId: RoleId } =>
      r.caseType === caseType && !r.noCaseRaised && r.decidingRoleId !== 'digital-employee' && r.decidingRoleId !== 'owner-of-role-concerned',
  ).sort((a, b) => a.min - b.min);
}

const roleName = (roleId: RoleId) => ROLES_BY_ID[roleId].name;

export interface PolicyLine {
  /** The band, when the decision has more than one. */
  band: string | null;
  text: string;
  /** A note from the authority table ("In practice: Treasury"). */
  note: string | null;
}

export interface PolicyRow {
  caseType: CaseType;
  kind: string;
  erpToday: string;
  /** Policy version 1, from the authority table. */
  policy: string;
  differs: boolean;
  reason: string | null;
  whoDecides: PolicyLine[];
  /** The role a case goes to after the time limit: the deciding role's role above. */
  ifNoAnswer: PolicyLine[];
}

/** One line without a band when every band gives the same answer. */
function collapseSame(lines: PolicyLine[]): PolicyLine[] {
  return lines.length > 1 && lines.every((l) => l.text === lines[0].text) ? [{ ...lines[0], band: null }] : lines;
}

/** Policy version 1, one row per kind of decision, read from the authority and routing tables. */
export function approvalPolicyRows(): PolicyRow[] {
  return ROUTING_ROWS.filter((r) => !POLICY_EXCLUDED.includes(r.caseType)).map((routing) => {
    const caseType = routing.caseType;
    const rows = personAuthorityRows(caseType);
    const split = rows.length > 1;
    const erp = SETUP_ERP_APPROVALS[caseType];
    const first = rows[0];
    const policy =
      caseType === 'invoice-match-exception'
        ? `Any difference not ${S2P_STORY.tolerance}`
        : first && first.min > 0
          ? `Above ${money(first.min)}`
          : 'Any amount';
    return {
      caseType,
      kind: POLICY_KIND_LABELS[caseType] ?? caseType,
      erpToday: erp?.erpToday ?? 'No rule',
      policy,
      differs: erp?.differs ?? false,
      reason: erp?.differs ? (erp.reason ?? null) : null,
      whoDecides: rows.map((r) => {
        const decider = roleName(r.decidingRoleId);
        const second =
          r.secondApproverRoleId && r.secondApproverWhen === 'always' ? `, then ${roleName(r.secondApproverRoleId)} as second approver` : '';
        const note = r.note && !r.note.startsWith(decider) ? r.note : null;
        return { band: split ? policyBandLabel(r) : null, text: `${decider}${second}`, note };
      }),
      ifNoAnswer: collapseSame(
        rows.map((r) => {
          const above = ROLES_BY_ID[r.decidingRoleId].roleAboveId;
          return { band: split ? policyBandLabel(r) : null, text: above ? roleName(above) : 'No role above', note: null };
        }),
      ),
    };
  });
}

export const POLICY_TIME_LIMIT_HOURS = DEFAULT_TIME_LIMIT_HOURS;

const OUTCOME_WORDS: Record<CaseOutcome, string> = { approve: 'approve', reject: 'reject', 'send-back': 'send back' };

export interface RoutingTableRow {
  caseType: CaseType;
  kind: string;
  decidingRoles: string;
  scopeFrom: string;
  informed: string;
  timeLimit: string;
  outcomes: string;
}

/** The routing table for the same kinds of decision, read from the routing rows. */
export function routingTableRows(): RoutingTableRow[] {
  return ROUTING_ROWS.filter((r) => !POLICY_EXCLUDED.includes(r.caseType)).map((r) => {
    const deciders = [...new Set(personAuthorityRows(r.caseType).map((a) => roleName(a.decidingRoleId)))];
    const outcomes = r.outcomes.map((o) => OUTCOME_WORDS[o]).join(', ');
    return {
      caseType: r.caseType,
      kind: POLICY_KIND_LABELS[r.caseType] ?? r.caseType,
      decidingRoles: joinAnd(deciders),
      scopeFrom: r.scopeFrom === 'category' ? 'Category of the case' : 'Stage and entity',
      informed: r.informedRoleIds.length > 0 ? joinAnd(r.informedRoleIds.map(roleName)) : 'Nobody',
      timeLimit: `${r.timeLimitHours}h`,
      outcomes: outcomes.charAt(0).toUpperCase() + outcomes.slice(1),
    };
  });
}

/** "7 of 11 rows" differ from the ERP. */
export function policyDifferenceCount(): { differs: number; total: number } {
  const rows = approvalPolicyRows();
  return { differs: rows.filter((r) => r.differs).length, total: rows.length };
}

/* Approval chain: Admin loads, Controller reviews (a case for the CFO), CFO approves. */

function chainRefusal(personId: string, roleId: RoleId, verb: string): string | null {
  if (holdsRole({ id: personId }, roleId)) return null;
  const holder = roleHolderIds(roleId)[0];
  return `Only the ${roleName(roleId)}${holder ? `, ${personName(holder)},` : ''} ${verb} the approval policy.`;
}

/** Why `personId` may not load the policy now, or null. */
export function loadPolicyRefusal(state: SetupState, personId: string): string | null {
  if (state.policy.loadedById) return 'Policy version 1 is loaded.';
  if (!holdsRole({ id: personId }, POLICY_CHAIN.loads)) return `Only an ${roleName(POLICY_CHAIN.loads)} loads the approval policy.`;
  return null;
}

/** The Admin loads policy version 1, pre-filled from the ERP's approval set-up. */
export function loadPolicy(state: SetupState, personId: string): SetupStep {
  const refusal = loadPolicyRefusal(state, personId);
  if (refusal) return refuse(refusal);
  const { differs, total } = policyDifferenceCount();
  return {
    ok: true,
    next: { ...state, policy: { ...state.policy, loadedById: personId } },
    log: {
      event: `Approval policy version 1 loaded: ${total} rows, ${differs} differ from the ERP, each with a reason`,
      timestamp: `${POLICY_LOG_DAY} · 09:20`,
    },
  };
}

/** Why `personId` may not review the policy now, or null. */
export function reviewPolicyRefusal(state: SetupState, personId: string): string | null {
  if (!state.policy.loadedById) return 'The policy is reviewed once it is loaded.';
  if (state.policy.reviewedById) return 'The policy is reviewed.';
  return chainRefusal(personId, POLICY_CHAIN.reviews, 'reviews');
}

/** The Controller reviews policy version 1, which sends it to the CFO as a case. */
export function reviewPolicy(state: SetupState, personId: string): SetupStep {
  const refusal = reviewPolicyRefusal(state, personId);
  if (refusal) return refuse(refusal);
  const approver = roleHolderIds(POLICY_CHAIN.approves)[0];
  return {
    ok: true,
    next: { ...state, policy: { ...state.policy, reviewedById: personId } },
    log: {
      event: `Approval policy version 1 reviewed by ${personWithRole(personId)} and sent to ${approver ? personWithRole(approver) : roleName(POLICY_CHAIN.approves)} for approval`,
      timestamp: `${POLICY_LOG_DAY} · 15:10`,
    },
  };
}

/** Why `personId` may not approve the policy now, or null. The person who loaded it never approves it. */
export function approvePolicyRefusal(state: SetupState, personId: string): string | null {
  if (state.policy.approvedById) return 'Policy version 1 is approved.';
  if (!state.policy.reviewedById) return 'The policy is approved once the Controller has reviewed it.';
  if (state.policy.loadedById === personId) return 'The person who loaded the policy cannot approve it.';
  return chainRefusal(personId, POLICY_CHAIN.approves, 'approves');
}

/** The CFO approves policy version 1: Process and policy is approved. */
export function approvePolicy(state: SetupState, personId: string): SetupStep {
  const refusal = approvePolicyRefusal(state, personId);
  if (refusal) return refuse(refusal);
  const approved = approveSetupStage(state, 'process-and-policy');
  if (!approved.ok) return approved;
  return {
    ok: true,
    next: { ...approved.next, policy: { ...approved.next.policy, approvedById: personId } },
    log: {
      event: `Approval policy version 1 approved, in force from go-live. Process and policy stage approved`,
      timestamp: `${POLICY_LOG_DAY} · 17:05`,
    },
  };
}

/* ---------- Role map (orm): stages and steps from the flow data, roles from the access data ---------- */

/** The role named by a step's "performed by" text: exact, or the leading role ("Category manager and supplier"). */
export function roleIdNamed(text: string): RoleId | null {
  const exact = ROLES.find((r) => r.name === text);
  if (exact) return exact.id;
  return ROLES.find((r) => text.startsWith(`${r.name} `))?.id ?? null;
}

/** The roster entry for a digital employee named in the flow data. */
function rosterEntry(name: string) {
  return DIGITAL_EMPLOYEES_ROSTER.find((p) => p.name === name);
}

/** The role a digital employee runs under, from the roster. */
export function digitalEmployeeRoleId(name: string): RoleId | null {
  const entry = rosterEntry(name);
  return entry ? roleIdNamed(entry.reportsToRole) : null;
}

/**
 * The case type decided at a step: the join between the flow's steps and the authority table.
 * A step that decides with no case type here (1.3) is decided by the role that performs it.
 */
export const STEP_CASE_TYPES: Readonly<Record<string, CaseType>> = {
  '2.1': 'sourcing-recommendation',
  '2.2': 'supplier-award',
  '2.7': 'supplier-activation',
  '2.9': 'supplier-bank-change',
  '3.1': 'po-above-buyer-cap',
  '5.1': 'duplicate-invoice',
  '5.3': 'invoice-match-exception',
  '5.4': 'duty-correction',
  '6.2': 'payment-run-release',
};

export interface RoleMapDecision {
  roleId: RoleId;
  /** "supplier award", "duty variance", "approve the spend". */
  kind: string;
  /** "$1,000 to $25,000" when the decision has amount bands or a threshold; null for any amount. */
  band: string | null;
  /** True when the role is the second approver. */
  second: boolean;
}

/** "duty variance, $1,000 to $25,000, second approver". */
export function decisionText(d: RoleMapDecision): string {
  return [d.kind, d.band ? lowerFirst(d.band) : null, d.second ? 'second approver' : null].filter(Boolean).join(', ');
}

export interface RoleMapStep {
  id: string;
  code: string;
  title: string;
  /** The role that does the work: the person's role, or the role the digital employee runs under. */
  workRoleId: RoleId | null;
  /** Shown when no role does the work: "Supplier", "System job". */
  workLabel: string | null;
  decisions: RoleMapDecision[];
  /** Upkeep of active suppliers, not on the path of a purchase (shown under "Ongoing"). */
  ongoing: boolean;
  digitalEmployee: { name: string; roleId: RoleId | null; state: 'Live' | 'Designed' | null } | null;
}

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

function stepDecisions(step: S2PStep, workRoleId: RoleId | null): RoleMapDecision[] {
  const caseType = STEP_CASE_TYPES[step.code];
  if (!caseType) {
    return step.authorityLabel === 'Decision made here' && workRoleId
      ? [{ roleId: workRoleId, kind: lowerFirst(step.title), band: null, second: false }]
      : [];
  }
  const rows = personAuthorityRows(caseType);
  const kind = lowerFirst(POLICY_KIND_LABELS[caseType] ?? caseType);
  const out: RoleMapDecision[] = [];
  for (const r of rows) {
    const band = rows.length > 1 || r.min > 0 ? policyBandLabel(r) : null;
    out.push({ roleId: r.decidingRoleId, kind, band, second: false });
    if (r.secondApproverRoleId) out.push({ roleId: r.secondApproverRoleId, kind, band, second: true });
  }
  return out;
}

export function roleMapStep(step: S2PStep): RoleMapStep {
  const deName = step.digitalEmployee ?? null;
  const deRoleId = deName ? digitalEmployeeRoleId(deName) : null;
  const workRoleId = step.actorKind === 'digital' ? deRoleId : roleIdNamed(step.jobTitle);
  return {
    id: step.id,
    code: step.code,
    title: step.title,
    workRoleId,
    workLabel: workRoleId ? null : step.jobTitle,
    decisions: stepDecisions(step, workRoleId),
    ongoing: isS2POngoingStep(step.id),
    digitalEmployee: deName ? { name: deName, roleId: deRoleId, state: rosterEntry(deName)?.state ?? null } : null,
  };
}

export interface RoleMapStage {
  index: number;
  name: string;
  /** For the branch stage: when it is used ("Only for a new supplier or a new price"). */
  branchNote: string | null;
  workRoleIds: RoleId[];
  /** Each deciding role once, with what it decides in this stage. */
  deciders: { roleId: RoleId; what: string[] }[];
  /** Every role in the stage, work then decide, each once: the roles whose holders are listed. */
  roleIds: RoleId[];
  digitalEmployees: { name: string; roleId: RoleId | null; state: 'Live' | 'Designed' | null }[];
  steps: RoleMapStep[];
}

const unique = <T,>(items: T[]) => [...new Set(items)];

export function roleMapStage(stage: S2PStage): RoleMapStage {
  const steps = stage.steps.map(roleMapStep);
  // A step where the role that performs it is the one deciding (1.3 Approve the spend) is decision work, not "does the work".
  const isOwnDecision = (s: RoleMapStep) => s.decisions.length > 0 && s.decisions.every((d) => d.roleId === s.workRoleId);
  const workRoleIds = unique(
    steps.filter((s) => !isOwnDecision(s)).map((s) => s.workRoleId).filter((id): id is RoleId => id !== null),
  );
  const deciders: RoleMapStage['deciders'] = [];
  for (const d of steps.flatMap((s) => s.decisions)) {
    const existing = deciders.find((x) => x.roleId === d.roleId);
    const what = d.second ? `${d.kind}, second approver` : d.kind;
    if (!existing) deciders.push({ roleId: d.roleId, what: [what] });
    else if (!existing.what.includes(what) && !existing.what.includes(d.kind)) existing.what.push(what);
  }
  const digitalEmployees = unique(steps.map((s) => s.digitalEmployee?.name).filter((n): n is string => !!n)).map(
    (name) => steps.find((s) => s.digitalEmployee?.name === name)!.digitalEmployee!,
  );
  return {
    index: stage.index,
    name: stage.name,
    branchNote: stage.index === S2P_BRANCH_STAGE_INDEX ? (stage.incomingChip ?? S2P_STAGE_STRIP_NOTE) : null,
    workRoleIds,
    deciders,
    roleIds: unique([...workRoleIds, ...deciders.map((d) => d.roleId)]),
    digitalEmployees,
    steps,
  };
}

/** The role map: one row per stage of the process flow, in order. */
export function roleMapStages(): RoleMapStage[] {
  return S2P_STAGES.map(roleMapStage);
}

/** A role with no holder and no directory group: a gap the role map shows in red. */
export function isRoleGap(roleId: RoleId): boolean {
  return roleHolderIds(roleId).length === 0;
}

/** Roles in the role map that nobody holds, in map order. */
export function roleMapGaps(): RoleId[] {
  return unique(roleMapStages().flatMap((s) => s.roleIds)).filter(isRoleGap);
}

export type RoleMapColumnState = 'filled' | 'in-progress' | 'later';

export interface RoleMapColumn {
  id: 'roles' | 'process' | 'people' | 'digital-employees';
  label: string;
  /** The set-up stage after which the column is filled. */
  stageId: SetupStageId;
  state: RoleMapColumnState;
}

/**
 * Which columns of the role map are filled: roles after Roles and scope, the process (the
 * role columns per stage) after Process and policy, people after People, digital employees
 * after Digital employees. A column is in progress while its stage is the current one.
 */
export function roleMapColumns(state: Pick<SetupState, 'stage'>): RoleMapColumn[] {
  const col = (id: RoleMapColumn['id'], label: string, stageId: SetupStageId): RoleMapColumn => {
    const index = SETUP_STAGES.findIndex((s) => s.id === stageId);
    // In progress only while its stage is open: the current stage, with a screen.
    const columnState: RoleMapColumnState =
      state.stage > index ? 'filled' : setupStageStatus(state, stageId) === 'current' ? 'in-progress' : 'later';
    return { id, label, stageId, state: columnState };
  };
  return [
    col('roles', 'Roles', 'roles-and-scope'),
    col('process', 'Process', 'process-and-policy'),
    col('people', 'People', 'people'),
    col('digital-employees', 'Digital employees', 'digital-employees'),
  ];
}

/** Whether a role map column shows its content: filled, or being filled in its own stage. */
export function roleMapColumnShown(state: Pick<SetupState, 'stage'>, id: RoleMapColumn['id']): boolean {
  const column = roleMapColumns(state).find((c) => c.id === id);
  if (!column) return false;
  // People and digital employees are confirmed by their own stage; until then nobody is shown as holding a role.
  if (id === 'people' || id === 'digital-employees') return column.state === 'filled';
  return column.state !== 'later';
}
