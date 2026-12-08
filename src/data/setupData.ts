import { ROLES } from './access/roles';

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
    doneBy: 'Engineer',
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
export const SETUP_BUILT_STAGE_IDS: readonly SetupStageId[] = ['directory'];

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
}

export const SETUP_INITIAL: SetupState = {
  running: false,
  stage: 0,
  directory: { source: 'directory-groups', connectionTest: 'not-run', syncCount: 0 },
};

export function startSetup(): SetupState {
  return { ...SETUP_INITIAL, running: true, directory: { ...SETUP_INITIAL.directory } };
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
} as const;

/* ---------- Start screen ---------- */

export const SETUP_ORGANISATION_NAME = 'Norvik Technologies';
export const SETUP_DATE_LABEL = 'Monday 1 June';
export const SETUP_START_INTRO =
  'Nothing is connected, nobody has access and no digital employee runs. Each stage opens when the one before it is approved.';

/** Admins named by the CFO sponsor, by person id in PEOPLE. */
export const SETUP_SPONSOR = {
  sponsorId: 'elena-marsh',
  /** First the Admin, then the second Admin. The second Admin is not in PEOPLE yet. */
  adminIds: ['morgan-ellis'] as readonly string[],
};

export const SETUP_ADMIN_NOTE_TWO = 'Two Admins, so nobody is the single holder.';
export const SETUP_ADMIN_NOTE = 'An Admin configures and never decides a business case.';

/**
 * Roles Norvik will hold, so each needs an owner named in Roles and scope: every console role
 * except the gaps (defined with no holder and no directory group). o2 lists them as the 8
 * matched groups plus 3 roles with no group yet, 11 in all.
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

/** Seeded times of the repeat syncs after the first, in order. A later repeat keeps the last. */
export const DIRECTORY_REPEAT_SYNC_TIMES: readonly string[] = ['10:15', '10:18', '10:21'];

/** Seeded finish time of sync number `syncNumber` (1 is the first sync). */
export function directorySyncTime(syncNumber: number): string {
  if (syncNumber <= 1) return DIRECTORY_SYNC_RESULT.finishedAt;
  const repeats = DIRECTORY_REPEAT_SYNC_TIMES;
  return repeats[Math.min(syncNumber - 2, repeats.length - 1)];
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
