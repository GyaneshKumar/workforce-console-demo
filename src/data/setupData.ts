import { can, canAtAll, holdsRole, type AccessPerson } from '../access/can';
import { moveUpRefusal } from '../access/peopleOnly';
import { DIGITAL_EMPLOYEE_STEPS, movableStepIds, stepLabels, stepsOf } from './digitalEmployeeSteps';
import { findPersonName, isConsolePerson } from './workspacePeople';
import { seededAssignments } from '../access/liveAccess';
import { isoFromDateLabel } from '../audit/ledger';
import {
  choiceOf,
  type ConflictDecision,
  type ConflictOutcomeId,
  conflictKey,
  GROUP_ROLE_IDS,
  type GroupChoice,
  type GroupChoices,
  type GroupRoleChoice,
  type MappingConflict,
  type MappingResult,
  mappingFromAssignments,
  proposeAssignments,
  proposedHolders,
  roleOwnerAndCover,
  roleStages,
  scopeFor,
  type ScopeFrom,
  scopeFromLabel,
  suggestedScopeFrom,
  suggestGroups,
} from '../access/groupMapping';
import { NORVIK_DE, NORVIK_DIRECTORY, NORVIK_STORY_GROUPS, type DirectoryGroup, type DirectoryPerson } from './setup/norvikDirectory';
import { actingRoleFor, route, Routed } from '../access/route';
import { NORVIK_US, PURCHASING_CATEGORIES, ROLE_ASSIGNMENTS } from './access/assignments';
import { describeAccess } from '../access/describe';
import { joinAnd, stageLabel } from '../access/wording';
import { ALL_S2P_STAGES, type AuthorityRow, type CaseOutcome, type CaseType, type RoleAssignment, type RoleId, type S2PStage as AccessStage, type Scope } from '../types/access';
import { AUTHORITY_ROWS, resolveOwnerDecider } from './access/authority';
import { DEFAULT_TIME_LIMIT_HOURS, ROUTING_ROWS } from './access/routing';
import { DIGITAL_EMPLOYEES_ROSTER } from './employeeRoster';
import { isS2POngoingStep, S2P_BRANCH_STAGE_INDEX, S2P_STAGES, S2P_STAGE_STRIP_NOTE, S2PStage, S2PStep } from './s2pFlowData';
import { money, S2P_STORY } from './s2pStory';
import { FIRST_CYCLE, FIRST_CYCLE_NOT_MATCHED, FIRST_DAY_DUPLICATE, GO_LIVE_DAY_ISO } from './firstDayCase';
import { dayLong, dayShort, dayShortWeekdayLongMonth } from '../utils/dayLabel';
import { CONFLICT_PAIRS } from './access/conflicts';
import { acceptedConflict, blockingConflict } from '../access/directorySync';
import { ROLES, ROLES_BY_ID } from './access/roles';
import { PEOPLE } from './mockData';
import { digitalRaiser, seedCase } from './s2pCases';
import { TO_DECIDE_STATUS } from './access/caseNames';
import type { OperationalCase } from '../types/console';
import type { JoiningState } from './setup/joining';
import {
  DESIGNED_CANNOT_ENABLE,
  enabledForLabel,
  isEnabledIn,
  notEnabledRefusal,
  NOTHING_ENABLED,
  ORGANISATION_SHORT_NAME,
  sampleEnabledEmployees,
  type EnabledEmployees,
} from './setup/enablement';
import {
  CatalogueEntry,
  Recommendation,
  recommendDigitalEmployees,
  SetupSystemId,
} from '../utils/recommendDigitalEmployees';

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
  /** Label of the button on the Start screen when this stage is current. */
  startAction: string;
}

export const SETUP_STAGES: readonly SetupStage[] = [
  {
    id: 'directory',
    number: 1,
    name: 'Directory',
    what: "Read people and roles from Norvik's own directory or IAM tool",
    startAction: 'Connect the directory',
  },
  {
    id: 'roles-and-scope',
    number: 2,
    name: 'Roles and scope',
    what: 'Match directory groups to console roles, name an owner and a cover for each role, check for conflicts',
    startAction: 'Map roles and scope',
  },
  {
    id: 'systems',
    number: 3,
    name: 'Systems',
    what: 'Connect the ERP first, read-only, then invoice intake and screening',
    startAction: 'Connect the systems',
  },
  {
    id: 'data-in-step',
    number: 4,
    name: 'Data in step',
    what: 'See what the console found in the ERP data and agree an opening snapshot',
    startAction: 'Open Data in step',
  },
  {
    id: 'process-and-policy',
    number: 5,
    name: 'Process and policy',
    what: 'Map every process step to a role and load the approval policy',
    startAction: 'Open Process and policy',
  },
  {
    id: 'people',
    number: 6,
    name: 'People',
    what: 'Each role owner confirms the people who hold the role',
    startAction: 'Open People',
  },
  {
    id: 'digital-employees',
    number: 7,
    name: 'Digital employees',
    what: 'Choose from the catalogue, set the role each runs under, its access and limits',
    startAction: 'Open Digital employees',
  },
  {
    id: 'go-live',
    number: 8,
    name: 'Go-live',
    what: 'Checklist, stop control test, go-live one stage at a time',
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
  'people',
  'digital-employees',
  'go-live',
];

export function findSetupStage(id: string): SetupStage | undefined {
  return SETUP_STAGES.find((s) => s.id === id);
}

export type DirectorySourceId = 'directory-groups' | 'iam-roles';

export interface SetupState {
  /**
   * True once set-up has started (by "Start as a new organisation" or by opening a set-up
   * address) until Reset demo. Set-up progress is kept while the presenter visits the daily
   * story. Menu badges show real counts on set-up screens too (IN-01).
   */
  running: boolean;
  /** Number of approved set-up stages, 0 to 8 (K12 extends this to the tour's stage 9). */
  stage: number;
  directory: {
    source: DirectorySourceId;
    connectionTest: 'not-run' | 'passed';
    /** How many times "Sync now" has run. */
    syncCount: number;
    /** K15: the group search of the saved connection when the sync ran ("" reads every group). */
    groupPrefix: string;
  };
  /**
   * K15 (Kiran 9.4): the Admin's choice per directory group, by group id. A group not listed is
   * left out and untranslated. Only ids and choices: the members of a group are never held here.
   */
  groups: GroupChoices;
  /** Roles and scope (stage 2). */
  roles: {
    /** K15: the step of stage 2 on screen. */
    step: RolesStep;
    /** Groups whose members were read ("Read the people"); null before the first read. */
    readGroupIds: string[] | null;
    /** People left out of the console in step 2, by directory key, with the reason. */
    leftOut: Record<string, string>;
    /** Conflict decisions, by `conflictKey(person, roles)`. */
    conflicts: Record<string, ConflictDecision>;
    /** draft: being prepared; sent: a case with the sponsor; approved: the sponsor approved it. */
    mapping: 'draft' | 'sent' | 'approved';
    mappingApprovedById: string | null;
  };
  /**
   * K15, path B (Kiran 9.3): the assignments accepted from the IAM tool in stage 1. Stage 2 then
   * shows the role catalogue matched, with no group steps. Null on the directory groups path.
   */
  iam: SetupIamAssignments | null;
  /** Systems (stage 3). */
  systems: {
    erpTest: ErpTestResult | null;
    /**
     * IN-01: the owner of the system's role approved read access to the ERP, on the case in their
     * Inbox. Left out (or null) until then; the stage closes only after it.
     */
    erpApprovedById?: string | null;
    /** SC-34: each system's connection form as tested, its access level, or the reason it is left out. */
    connections?: Partial<Record<ConnectableSystemId, SystemConnection>>;
    /** SC-34: the systems sent for approval (SYS-0001), null until the Admin sends. Absent in older saved states. */
    sentIds?: ConnectableSystemId[] | null;
    sentAt?: string | null;
    /** SC-34: minutes after 11:30 on the systems day of the last action (the set-up clock). */
    clock?: number;
    /**
     * QA connectors-fix2 item 2: systems connected after stage 3 was sent ("Connect another
     * system"), each its own case for the system's approver. Left out until the first one.
     */
    late?: LateSystemConnection[];
  };
  /** Data in step (stage 4). */
  data: {
    snapshotAgreedById: string | null;
    /** SC-34: the Admin's data check runs; null until the first run. */
    check?: { runs: number; at: string } | null;
    /** Gaps whose list went to their owner to fix in the ERP; fixed once the check runs again. */
    fixRequested?: string[];
    /** Gaps the last run found fixed. */
    fixed?: string[];
    /** Gaps accepted for now, with the reason. */
    accepted?: Record<string, { reason: string; byId: string }>;
    /** When the report was sent (DAT-0001); null until the Admin sends it. Absent in older saved states. */
    reportSentAt?: string | null;
    clock?: number;
  };
  /** Process and policy (stage 5): approval policy version 1, loaded, reviewed, approved. */
  policy: {
    loadedById: string | null;
    /** The Controller reviewed it, which sends it to the CFO as a case. */
    reviewedById: string | null;
    approvedById: string | null;
    /**
     * The Admin's working copy of the policy rows before it is sent, by case type: left out (or
     * null) until "Start from the suggested policy". Each row is suggested until confirmed or edited.
     */
    draft?: PolicyDraft | null;
  };
  /** People (stage 6, K16): one access request per role, proposed by the first administrator and decided by the owner of the role. */
  people: SetupPeopleState;
  /** Digital employees (stage 7): recommendations, proposals and the role owners' cases. */
  digital: {
    /** The Controller approved the sanctions screening connection. */
    screeningApprovedById: string | null;
    /**
     * QA: the Admin chose to connect sanctions screening and sent it for approval (SYS-0002).
     * Left out (or null) until then: nothing is asked in the Admin's name before the Admin acts.
     */
    screeningSentAt?: string | null;
    /** Digital employees whose "Remind me when ready" is on. */
    reminders: string[];
    /** Declined recommendations, with the inputs they were declined on. */
    declined: { employeeId: string; inputsKey: string; reason: string; byId: string }[];
    assignments: AssignmentCase[];
    /**
     * IN-01, first review after one month-end: assignment cases whose role owner chose to keep
     * the digital employee in "proposes only". Left out until the first one is kept.
     */
    firstReviewKeptIds?: string[];
  };
  /** Go-live (stage 8, o8) and the first day (tour stage 9, o9a). */
  goLive: GoLiveState;
  /**
   * K13: who can sign in at this point of set-up. Two invitation accounts at stage 0; the role
   * owners named in stage 2 join when it is approved, the people confirmed in stage 6 when that
   * is approved. Never typed: added by approveSetupStage().
   */
  accounts: SetupAccount[];
  /** EO-04: each assigned digital employee's joining record (pauses, the 30-day first review). Absent until something happens. */
  joining?: JoiningState;
  /** EO-02: people who have seen their welcome page after go-live (it shows once, then stays as "My role"). */
  welcomed?: string[];
  /**
   * Access spec section 14.5: the digital employees this organisation may use. Held with the
   * workspace's set-up state so the set-up stage, the tour and every gate read one record; read it
   * through `isEmployeeEnabled` (src/workspace/enabledEmployees.ts) or `isEnabledIn`.
   */
  enabledEmployees: EnabledEmployees;
}

/* ---------- K13: accounts before the directory is read ---------- */

/** The three steps of stage 2 (Kiran 9.4). */
export type RolesStep = 'choose' | 'people' | 'translate';

/** One person as the IAM tool sent them, accepted in stage 1. */
export interface SetupIamPerson {
  key: string;
  personId: string | null;
  name: string;
  roleIds: RoleId[];
  scopeText: string;
}

export interface SetupIamAssignments {
  tool: string;
  publishedRoleIds: RoleId[];
  people: SetupIamPerson[];
}

export type SetupAccountKind = 'first-admin' | 'sponsor' | 'role-owner' | 'member';

export interface SetupAccount {
  personId: string;
  kind: SetupAccountKind;
  /** Number of approved stages when the account was created (0: by invitation, before stage 1). */
  since: number;
}

/**
 * The two accounts created by invitation when the agreement with Norvik was signed (Kiran 9.2):
 * the first administrator configures and approves nothing; the sponsor approves set-up steps and
 * holds no console role until stage 2 maps her to one.
 */
export const SETUP_BOOTSTRAP = {
  firstAdminId: 'morgan-ellis',
  sponsorId: 'elena-marsh',
} as const;

/** The role the sponsor will hold once stage 2 is approved (Kiran section 9: the CFO sponsors set-up). */
export const SETUP_SPONSOR_ROLE_ID: RoleId = 'cfo';

export const SETUP_BOOTSTRAP_ACCOUNTS: readonly SetupAccount[] = [
  { personId: SETUP_BOOTSTRAP.firstAdminId, kind: 'first-admin', since: 0 },
  { personId: SETUP_BOOTSTRAP.sponsorId, kind: 'sponsor', since: 0 },
];

/** Stage whose approval names the role owners (Roles and scope), and the one that confirms everyone else (People). */
export const OWNERS_NAMED_IN_STAGE = 2;
export const PEOPLE_CONFIRMED_IN_STAGE = 6;

/** Roles that own at least one role, from the role list: their holders are named in stage 2. */
export function setupOwnerRoleIds(): RoleId[] {
  return ROLES.filter((r) => ROLES.some((x) => x.ownerRoleId === r.id)).map((r) => r.id);
}

/** Accounts once `approvedStages` stages are approved, from the state the approval was made on. */
function accountsOnApproval(state: SetupState, approvedStages: number): SetupAccount[] {
  const accounts = [...state.accounts];
  const add = (ids: (string | null)[], kind: SetupAccountKind) => {
    for (const id of ids) {
      if (!id || accounts.some((a) => a.personId === id) || !isConsolePerson(id)) continue;
      accounts.push({ personId: id, kind, since: approvedStages });
    }
  };
  if (approvedStages === OWNERS_NAMED_IN_STAGE) {
    // K15: the owners are the people the mapping gives the owning roles (Kiran 9.2, point 3).
    const named = { ...state, stage: approvedStages };
    add(setupOwnerRoleIds().flatMap((r) => setupRoleHolderIds(named, r)), 'role-owner');
  }
  if (approvedStages === PEOPLE_CONFIRMED_IN_STAGE) {
    const confirmed = { ...state, stage: approvedStages };
    add(accessRequestRoleIds(state).flatMap((roleId) => confirmedMembers(confirmed, roleId).map((m) => m.personId)), 'member');
  }
  return accounts;
}

/** The account of `personId` at this point of set-up, if any. */
export function setupAccount(state: Pick<SetupState, 'accounts'>, personId: string): SetupAccount | undefined {
  return state.accounts.find((a) => a.personId === personId);
}

/** True while set-up is under way: started and not yet live. */
export function setupInProgress(state: Pick<SetupState, 'running' | 'stage'>): boolean {
  return state.running && state.stage < SETUP_STAGES.length;
}

/**
 * The people the person switcher offers: during set-up only those with an account, in the order
 * they got it; null when the console is not in set-up (every seeded person).
 */
export function setupSignInIds(state: Pick<SetupState, 'running' | 'stage' | 'accounts'>): string[] | null {
  // After go-live of a new organisation the same people exist: those set-up confirmed.
  return state.running ? state.accounts.map((a) => a.personId) : null;
}

/** The console roles a person holds: during set-up, from the mapping and People; otherwise the seeded assignments. */
const rolesHeldBy = (state: SetupState, personId: string): RoleId[] => workspaceRolesOf(state, personId);

/** "first administrator", "sponsor" (before stage 2), or the console roles the person holds. */
export function setupPersonLabel(state: SetupState, personId: string): string {
  const account = setupAccount(state, personId);
  if (account?.kind === 'first-admin') return 'first administrator';
  if (account?.kind === 'sponsor' && state.stage < OWNERS_NAMED_IN_STAGE) return 'sponsor';
  const roles = [...new Set(rolesHeldBy(state, personId))].map((id) => ROLES_BY_ID[id].name);
  if (roles.length === 0) return account?.kind === 'sponsor' ? 'sponsor' : 'no role yet';
  return joinAnd(roles);
}

/** "Elena Marsh · sponsor", "Claire Bennett · Controller". */
export function setupPersonWithLabel(state: SetupState, personId: string): string {
  return `${personName(personId)} · ${setupPersonLabel(state, personId)}`;
}

/** What each invitation account may do, said beside it on the Start page and under the name in the pane. */
export const SETUP_ACCOUNT_DUTIES: Readonly<Record<'first-admin' | 'sponsor', string>> = {
  'first-admin': 'Configures. Approves nothing.',
  sponsor: 'Approves set-up steps. Holds no role yet.',
};

/**
 * The role-and-scope line under a person's name during set-up, or null to use the usual line:
 * the invitation accounts say what they may do until a role is mapped to them.
 */
export function setupPersonLine(state: Pick<SetupState, 'running' | 'stage' | 'accounts'>, personId: string): string | null {
  if (!setupInProgress(state)) return null;
  const account = setupAccount(state, personId);
  if (account?.kind === 'first-admin') return 'First administrator · configures, approves nothing';
  if (account?.kind === 'sponsor' && state.stage < OWNERS_NAMED_IN_STAGE) return 'Sponsor · approves set-up steps, holds no role yet';
  return null;
}

/** One "Done by" or "Approved by" line of a stage row: who, as they exist now. */
export interface WhoActsPart {
  text: string;
  /** False when the person is not named yet: the text says when they will be. */
  named: boolean;
  /** A role that should have a holder by now and has none (shown in amber). */
  noHolder?: boolean;
}

export interface WhoActsLine {
  label: 'Done by' | 'Reviewed by' | 'Approved by' | 'Signed by';
  parts: WhoActsPart[];
}

type Actor = { kind: 'first-admin' } | { kind: 'sponsor' } | { kind: 'holder'; roleId: RoleId } | { kind: 'owners'; roleIds: RoleId[]; phrase: string };

/**
 * Who acts in each stage, from the data the stage already reads (Kiran 9.2). As in mockup s0,
 * "Done by" is shown for stages 1 and 2 only; the first administrator prepares every later stage.
 */
function stageActors(state: SetupState, stageId: SetupStageId): { label: WhoActsLine['label']; actors: Actor[] }[] {
  const firstAdmin: Actor = { kind: 'first-admin' };
  switch (stageId) {
    case 'directory':
      return [{ label: 'Done by', actors: [firstAdmin] }];
    case 'roles-and-scope':
      return [
        { label: 'Done by', actors: [firstAdmin] },
        { label: 'Approved by', actors: [{ kind: 'sponsor' }] },
      ];
    case 'systems': {
      const roleIds = [...new Set(SETUP_SYSTEMS.flatMap((s) => (s.approverRoleId ? [s.approverRoleId] : [])))];
      return [{ label: 'Approved by', actors: [{ kind: 'owners', roleIds, phrase: "the owner of each system's role" }] }];
    }
    case 'data-in-step':
      return [{ label: 'Approved by', actors: [{ kind: 'holder', roleId: SNAPSHOT_AGREER_ROLE_ID }] }];
    case 'process-and-policy':
      return [
        { label: 'Reviewed by', actors: [{ kind: 'holder', roleId: POLICY_CHAIN.reviews }] },
        { label: 'Approved by', actors: [{ kind: 'holder', roleId: POLICY_CHAIN.approves }] },
      ];
    case 'people': {
      const roleIds = [...new Set(accessRequestRoleIds(state).map(accessRequestDeciderRoleId))];
      return [{ label: 'Approved by', actors: [{ kind: 'owners', roleIds, phrase: 'the owner of each role' }] }];
    }
    case 'digital-employees': {
      const roleIds = [...new Set(accessRequestRoleIds(state).map(assignmentDeciderRoleId))];
      return [{ label: 'Approved by', actors: [{ kind: 'owners', roleIds, phrase: 'the owner of each role' }] }];
    }
    case 'go-live':
      return [
        { label: 'Signed by', actors: [{ kind: 'holder', roleId: GO_LIVE_SIGNERS.first }, { kind: 'holder', roleId: GO_LIVE_SIGNERS.second }] },
      ];
  }
}

function actorParts(state: SetupState, actor: Actor): WhoActsPart[] {
  const named = (id: string): WhoActsPart => ({ text: setupPersonWithLabel(state, id), named: true });
  if (actor.kind === 'first-admin') return [named(SETUP_BOOTSTRAP.firstAdminId)];
  if (actor.kind === 'sponsor') return [named(SETUP_BOOTSTRAP.sponsorId)];
  const roleIds = actor.kind === 'holder' ? [actor.roleId] : actor.roleIds;
  const holders = roleIds.flatMap((r) => setupRoleHolderIds(state, r)).filter((id, i, all) => all.indexOf(id) === i);
  const withAccount = holders.filter((id) => setupAccount(state, id));
  // Before stage 2 nobody holds a role: the sponsor is named because she exists already.
  if (state.stage < OWNERS_NAMED_IN_STAGE) {
    if (actor.kind === 'holder' && withAccount.length > 0) return withAccount.map(named);
    // The sponsor is the CFO-to-be: her role is named by her account before any group is read.
    if (actor.kind === 'holder' && actor.roleId === SETUP_SPONSOR_ROLE_ID) return [named(SETUP_BOOTSTRAP.sponsorId)];
    const owners = setupOwnerRoleIds();
    const when = roleIds.every((id) => owners.includes(id)) ? OWNERS_NAMED_IN_STAGE : PEOPLE_CONFIRMED_IN_STAGE;
    const text = actor.kind === 'holder' ? `the holder of the ${ROLES_BY_ID[actor.roleId].name} role` : actor.phrase;
    return [{ text: `${text} (named in stage ${when})`, named: false }];
  }
  if (withAccount.length > 0) return withAccount.map(named);
  if (state.stage < PEOPLE_CONFIRMED_IN_STAGE) {
    const text = actor.kind === 'holder' ? `the holder of the ${ROLES_BY_ID[actor.roleId].name} role` : actor.phrase;
    return [{ text: `${text} (named in stage ${PEOPLE_CONFIRMED_IN_STAGE})`, named: false }];
  }
  return roleIds.map((id) => ({ text: `${ROLES_BY_ID[id].name} · no holder yet`, named: false, noHolder: true }));
}

/**
 * K13: who does and approves a stage, computed from the accounts and the role data, never typed.
 * `exists` is false while any of them has not been named yet.
 */
export function whoActs(
  state: SetupState,
  stageId: SetupStageId
): { doneBy: string; approvedBy: string; exists: boolean; lines: WhoActsLine[] } {
  const lines = stageActors(state, stageId).map(({ label, actors }) => ({ label, parts: actors.flatMap((a) => actorParts(state, a)) }));
  const text = (labels: WhoActsLine['label'][]) =>
    lines
      .filter((l) => labels.includes(l.label))
      .map((l) => joinAnd(l.parts.map((p) => p.text)))
      .join('; ');
  return {
    doneBy: text(['Done by']),
    approvedBy: text(['Reviewed by', 'Approved by', 'Signed by']),
    exists: lines.every((l) => l.parts.every((p) => p.named)),
    lines,
  };
}

/** Go-live (stage 8) and the first day (tour stage 9). Every action is one person's, in order. */
export interface GoLiveState {
  /** The Admin ran the dry run on last month's invoices. */
  dryRunById: string | null;
  /** Gaps accepted for go-live by the owner of the role, with the reason. Shown as accepted, never as passed. */
  acceptedGaps: { roleId: RoleId; byId: string; reason: string }[];
  /** Stop control rehearsal: stopped by one signer, resumed by the other. */
  stopTest: { stoppedById: string | null; resumedById: string | null };
  controllerSignedById: string | null;
  cfoSignedById: string | null;
  /** The Admin carries out go-live once both have signed. This approves stage 8. */
  carriedOutById: string | null;
  observedById: string | null;
  /** The first cycle ran on Mon 15 Jun at 08:00. */
  firstCycleRan: boolean;
  /** The Inbox shows the first day (o9a) instead of the daily story, until the presenter goes back. */
  firstDayShown: boolean;
  firstCaseClaimedById: string | null;
  /**
   * After go-live: the first month-end in "proposes only" has passed and the demo date is moved
   * forward to Mon 27 Jul, six weeks in "proposes only", so a move-up can be approved.
   */
  monthEndPassed: boolean;
}

export const GO_LIVE_INITIAL: GoLiveState = {
  dryRunById: null,
  acceptedGaps: [],
  stopTest: { stoppedById: null, resumedById: null },
  controllerSignedById: null,
  cfoSignedById: null,
  carriedOutById: null,
  observedById: null,
  firstCycleRan: false,
  firstDayShown: false,
  firstCaseClaimedById: null,
  monthEndPassed: false,
};

export const SETUP_INITIAL: SetupState = {
  running: false,
  stage: 0,
  directory: { source: 'directory-groups', connectionTest: 'not-run', syncCount: 0, groupPrefix: '' },
  groups: {},
  roles: {
    step: 'choose',
    readGroupIds: null,
    leftOut: {},
    conflicts: {},
    mapping: 'draft',
    mappingApprovedById: null,
  },
  iam: null,
  systems: { erpTest: null, connections: {}, sentIds: null, sentAt: null, clock: 0 },
  data: { snapshotAgreedById: null, check: null, fixRequested: [], fixed: [], accepted: {}, reportSentAt: null, clock: 0 },
  policy: { loadedById: null, reviewedById: null, approvedById: null },
  people: freshPeopleState(),
  digital: { screeningApprovedById: null, reminders: [], declined: [], assignments: [] },
  goLive: GO_LIVE_INITIAL,
  accounts: [...SETUP_BOOTSTRAP_ACCOUNTS],
  // Section 14.1: the sample organisation has its assigned digital employees enabled, the rest not.
  enabledEmployees: sampleEnabledEmployees(),
};

export function startSetup(): SetupState {
  return {
    ...SETUP_INITIAL,
    running: true,
    directory: { ...SETUP_INITIAL.directory },
    groups: {},
    roles: { ...SETUP_INITIAL.roles, leftOut: {}, conflicts: {} },
    iam: null,
    systems: { ...SETUP_INITIAL.systems, connections: {} },
    data: { ...SETUP_INITIAL.data, fixRequested: [], fixed: [], accepted: {} },
    policy: { ...SETUP_INITIAL.policy },
    people: freshPeopleState(),
    digital: { screeningApprovedById: null, reminders: [], declined: [], assignments: [] },
    goLive: { ...GO_LIVE_INITIAL, stopTest: { ...GO_LIVE_INITIAL.stopTest } },
    accounts: [...SETUP_BOOTSTRAP_ACCOUNTS],
    // Section 14.1: in a new organisation nothing is enabled. Set-up enables before it proposes.
    enabledEmployees: { ...NOTHING_ENABLED },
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
  const stage = state.stage + 1;
  return { ok: true, next: { ...state, stage, accounts: accountsOnApproval(state, stage) } };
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
    text: 'Morgan connects the ERP first, read-only, and the test returns live counts.',
  },
  'data-in-step': {
    stage: 4,
    text: 'The console reports what it found in the ERP. It checks and counts. Every fix is made in the ERP.',
  },
  'process-and-policy': {
    stage: 5,
    text: 'Every process step gets a role. The approval policy is pre-filled from the ERP, with differences flagged. Admin loads, Controller reviews, CFO approves.',
  },
  people: {
    stage: 6,
    text: 'Switch person to Claire Bennett. As owner of the AP lead role she changes the proposal where needed and approves who holds it.',
  },
  'digital-employees': {
    stage: 7,
    text: 'The console recommends a digital employee for each role, from what it already knows about Norvik. Morgan proposes the first one to the role owner.',
  },
  'digital-employees-case': {
    stage: 7,
    text: 'Switch person to Claire Bennett. She sees the same evidence Morgan saw, and she decides.',
  },
  'move-up-case': {
    stage: 7,
    text: 'The role owner proposed a move-up. A second person decides it, and only after a month-end in "proposes only".',
  },
  'after-go-live': {
    stage: 9,
    text: 'After go-live. The first month-end in "proposes only" has passed, so a second person can now approve the move-up.',
  },
  'go-live': {
    stage: 8,
    text: 'Switch person to Elena Marsh. Go-live covers the Invoice stage for one legal entity, and is signed by two people who are not the Admin.',
  },
  'first-day': {
    stage: 9,
    text: 'First day. The first cycle ran on Invoice at 08:00 and one finding has reached a role queue.',
  },
  logs: {
    stage: 9,
    text: 'Switch person to Ingrid Larsen. The whole onboarding is one record, and the chain can be checked.',
  },
} as const;

/* ---------- Start screen ---------- */

export const SETUP_ORGANISATION_NAME = 'Norvik Technologies';
export const SETUP_DATE_LABEL = 'Monday 1 June';

/**
 * QA: the one set-up clock. Each stage has its day, the same day its log lines and cases carry,
 * and the clock moves forward as stages are approved: "Tuesday 9 June" during Digital employees.
 */
const SETUP_STAGE_DAYS: readonly string[] = [
  'Monday 1 June',
  'Tuesday 2 June',
  'Wednesday 3 June',
  'Thursday 4 June',
  'Friday 5 June',
  'Monday 8 June',
  'Tuesday 9 June',
  'Wednesday 10 June',
];
export function setupClockLabel(state: Pick<SetupState, 'running' | 'stage' | 'goLive'>): string {
  if (!state.running) return SETUP_DATE_LABEL;
  if (state.goLive.carriedOutById) return FIRST_DAY_LABEL;
  if (state.stage >= 7 && state.goLive.controllerSignedById) return 'Thursday 11 June';
  return SETUP_STAGE_DAYS[Math.min(state.stage, SETUP_STAGE_DAYS.length - 1)];
}
/** The Start page's sentence once a stage is approved: the "nothing is connected" opening is no longer true. */
export const SETUP_START_INTRO_UNDER_WAY = 'Each stage opens when the one before it is approved.';
export const SETUP_START_INTRO =
  'Nothing is connected, nobody holds a role and no digital employee runs. Each stage opens when the one before it is approved.';

/** "Who can sign in today" on the Start page before stage 2 (mockup s0). */
export const SETUP_SIGN_IN_INTRO =
  'Two accounts, created by invitation when the agreement was signed. Nobody else exists in the console yet.';
export const SETUP_SIGN_IN_NOTE_BEFORE_OWNERS =
  'Everyone else appears only after stage 2, when the sponsor names an owner for each role from the people read from the directory.';
export const SETUP_SIGN_IN_NOTE_BEFORE_PEOPLE =
  'Everyone else appears after stage 6, when each role owner confirms who holds the role.';

/**
 * Roles Norvik will hold, so each needs an owner named in Roles and scope: every console role
 * except the gaps (defined with no holder and no directory group). Counted from the role list
 * (12 since Platform engineer was added), never typed: Roles and scope shows the groups the
 * first sync matched plus the roles with no group yet.
 */
export const SETUP_ROLES_NEEDING_OWNER = ROLES.filter((role) => role.directoryGroups.length > 0);

/** "Where Norvik stands" before any stage is approved (o0). People with access is counted from the accounts. */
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
  /** K15: the first sync reads group names and member counts only (Kiran 9.4). */
  groupsFound: number;
  /** Members read: none until stage 2 reads the kept groups. */
  membersRead: number;
  peopleWithAccess: number;
  passwordsStored: number;
}

/** When the seeded first sync finishes. */
export const DIRECTORY_FIRST_SYNC_AT = '10:12';

/** What the sync found: the groups of Norvik's directory the group search names, and nothing else. */
export function directorySyncResult(state: Pick<SetupState, 'directory'>): DirectorySyncResult {
  return {
    finishedAt: DIRECTORY_FIRST_SYNC_AT,
    groupsFound: foundGroups(state).length,
    membersRead: 0,
    peopleWithAccess: 0,
    passwordsStored: 0,
  };
}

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
  return addMinutes(DIRECTORY_FIRST_SYNC_AT, repeats * DIRECTORY_REPEAT_SYNC_MINUTES);
}

export const DIRECTORY_LOG_DAY = 'Mon 1 Jun';

/** Sentence for a repeat sync: no changes since the sync before it. */
export function directoryRepeatSyncNote(syncNumber: number): string {
  return `no changes since ${directorySyncTime(syncNumber - 1)}`;
}

export interface SetupLogDraft {
  event: string;
  timestamp: string;
  /** Set when the entry is not the signed-in person's own action: a digital employee or a scheduled job. */
  actor?: { name: string; type: 'Digital' | 'System'; role: string };
}

/** Test connection: a seeded pass. Nothing connects to a real directory. */
export function testDirectoryConnection(state: SetupState): SetupState {
  return { ...state, directory: { ...state.directory, connectionTest: 'passed' } };
}

/**
 * Sync now: the seeded first-sync result. The sync tests the connection first. A sync gives
 * nobody access. A repeat sync finds no changes. Returns the next state and a log line.
 */
export function runDirectorySync(
  state: SetupState,
  groupPrefix: string = state.directory.groupPrefix,
): {
  next: SetupState;
  result: DirectorySyncResult;
  log: SetupLogDraft;
} {
  const syncNumber = state.directory.syncCount + 1;
  const next: SetupState = {
    ...state,
    directory: { ...state.directory, connectionTest: 'passed', syncCount: syncNumber, groupPrefix: groupPrefix.trim() },
  };
  const r = directorySyncResult(next);
  const event =
    syncNumber === 1
      ? `Directory synced from ${DIRECTORY_CONNECTION.name}: ${r.groupsFound} groups found, names and member counts only. No member read, ${r.peopleWithAccess} people given access`
      : `Directory synced again from ${DIRECTORY_CONNECTION.name}: ${directoryRepeatSyncNote(syncNumber)}`;
  return {
    next,
    result: r,
    log: { event, timestamp: `${DIRECTORY_LOG_DAY} · ${directorySyncTime(syncNumber)}` },
  };
}

/* ---------- Shared by the stage screens ---------- */

/** A set-up action that worked: the next state and one log line. Or why it cannot be done. */
export type SetupStep =
  | { ok: true; next: SetupState; log: SetupLogDraft; more?: SetupLogDraft[] }
  | { ok: false; reason: string };

function refuse(reason: string): SetupStep {
  return { ok: false, reason };
}

export function personName(personId: string): string {
  return findPersonName(personId);
}

/** "Claire Bennett (Controller)": the name from PEOPLE, the role from describeAccess(). */
export function personWithRole(personId: string): string {
  return `${personName(personId)} (${describeAccess({ id: personId }).roleNames})`;
}

/**
 * QA PR 17 (no holder, item 3): "Claire Bennett (Controller)" from the roles the person holds in
 * this set-up, never from the sample's seed, so a person routed up is never named with a role they lack.
 */
export function setupPersonWithRole(state: SetupState, personId: string): string {
  if (!state.running) return personWithRole(personId);
  const roles = [...new Set(rolesHeldBy(state, personId))];
  if (personId === SETUP_BOOTSTRAP.firstAdminId && !roles.includes('admin')) roles.unshift('admin');
  return `${personName(personId)} (${roles.length ? joinAnd(roles.map((id) => ROLES_BY_ID[id].name)) : setupPersonLabel(state, personId)})`;
}

/** People who hold `roleId`, in seed order. */
export function roleHolderIds(roleId: RoleId): string[] {
  return [...new Set(ROLE_ASSIGNMENTS.filter((a) => a.roleId === roleId).map((a) => a.personId))];
}

/** "Where Norvik stands" on the Start screen, from the approved stages. */
export function setupStanding(state: SetupState) {
  const rolesApproved = state.stage >= SETUP_STAGES.findIndex((s) => s.id === 'roles-and-scope') + 1;
  const systemsApproved = state.stage >= SETUP_STAGES.findIndex((s) => s.id === 'systems') + 1;
  return {
    ...SETUP_STANDING_START,
    // K15: the roles the approved mapping gives to someone, of the roles Norvik needs an owner for.
    rolesWithOwner: rolesApproved ? SETUP_ROLES_NEEDING_OWNER.filter((r) => setupHolderCount(state, r.id) > 0).length : 0,
    systemsConnected: systemsApproved ? connectedSystemIds(state).length : 0,
    rulesApproved: state.stage >= SETUP_STAGES.findIndex((s) => s.id === 'process-and-policy') + 1 ? 'Policy version 1' : SETUP_STANDING_START.rulesApproved,
    // QA connectors-fix2 item 1: from go-live, the digital employees live in this workspace
    // (assigned, approved, not paused, every system it needs connected): the same count as the role map.
    digitalEmployeesRunning:
      state.goLive?.carriedOutById && state.digital ? workspaceLiveEmployeeIds(state).length : SETUP_STANDING_START.digitalEmployeesRunning,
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
  const r = directorySyncResult(state);
  return {
    ok: true,
    next: approved.next,
    log: {
      event: `Directory stage approved: ${r.groupsFound} groups found in ${DIRECTORY_CONNECTION.name}, ${r.peopleWithAccess} people given access. Groups are chosen in Roles and scope`,
      timestamp: `${DIRECTORY_LOG_DAY} · ${addMinutes(directorySyncTime(state.directory.syncCount), DIRECTORY_REPEAT_SYNC_MINUTES)}`,
    },
  };
}

/* ---------- Stage 2: Roles and scope (K15: choose groups, see the people, translate to roles) ---------- */

export const ROLES_LOG_DAY = 'Tue 2 Jun';

/** Label for the owner or cover above every console role: the sponsor on Norvik's board. */
export const BOARD_SPONSOR_LABEL = 'Board sponsor';

export { roleOwnerAndCover };
export type { ConflictOutcomeId, GroupChoice, GroupRoleChoice, MappingConflict, ScopeFrom };

/** The console's suggestions for Norvik's directory, from group names and job titles (offered, never applied by themselves). */
export const SETUP_GROUP_SUGGESTIONS = suggestGroups(NORVIK_DIRECTORY);

/** True on path B: roles come from the IAM tool, and stage 2 has no group steps. */
export function onIamPath(state: Pick<SetupState, 'directory'>): boolean {
  return state.directory.source === 'iam-roles';
}

/** The groups the first sync found: every group in Norvik's directory, or those the group search names. */
export function foundGroups(state: Pick<SetupState, 'directory'>): readonly DirectoryGroup[] {
  if (state.directory.syncCount === 0 || onIamPath(state)) return [];
  const prefix = state.directory.groupPrefix.trim().toLowerCase();
  return prefix ? NORVIK_DIRECTORY.groups.filter((g) => g.name.toLowerCase().startsWith(prefix)) : NORVIK_DIRECTORY.groups;
}

/** Suggested groups among those found. */
export function suggestedGroupIds(state: Pick<SetupState, 'directory'>): string[] {
  return foundGroups(state)
    .filter((g) => SETUP_GROUP_SUGGESTIONS[g.id])
    .map((g) => g.id);
}

let mappingCache: { keys: readonly unknown[]; result: MappingResult } | null = null;

function iamMapping(iam: SetupIamAssignments | null): MappingResult {
  return mappingFromAssignments(
    (iam?.people ?? []).map((p) => {
      const seeded = p.personId ? ROLE_ASSIGNMENTS.find((a) => a.personId === p.personId) : undefined;
      return {
        key: p.key,
        personId: p.personId,
        name: p.name,
        jobTitle: (p.personId && NORVIK_DIRECTORY.person(p.personId)?.jobTitle) || p.scopeText,
        roleIds: p.roleIds,
        scope: seeded?.scope ?? { stages: 'all', categories: 'all', entities: 'all' },
      };
    }),
  );
}

/**
 * The proposal of stage 2 as the Admin has made it so far: who would hold which role, with the
 * live checks. Every later stage reads its people from here. Computed, never stored.
 */
export function setupMapping(state: Pick<SetupState, 'directory' | 'groups' | 'roles' | 'iam'>): MappingResult {
  const keys = [state.directory.source, state.groups, state.roles.readGroupIds, state.roles.leftOut, state.roles.conflicts, state.iam];
  if (mappingCache && mappingCache.keys.every((k, i) => k === keys[i])) return mappingCache.result;
  const result = onIamPath(state)
    ? iamMapping(state.iam)
    : proposeAssignments(NORVIK_DIRECTORY, state.groups, {
        readGroupIds: foundReadGroupIds(state),
        leftOut: state.roles.leftOut,
        decisions: state.roles.conflicts,
      });
  mappingCache = { keys, result };
  return result;
}

function foundReadGroupIds(state: Pick<SetupState, 'roles'>): string[] | null {
  return state.roles.readGroupIds;
}

/** A person as a role's holder: the directory key, the console persona when there is one. */
export interface SetupHolder {
  key: string;
  personId: string | null;
  name: string;
  jobTitle: string;
}

/**
 * Who holds a role at this point of set-up. Nobody before the sponsor approves the mapping (stage
 * 2); the mapping's proposal until the role's owner approves its request in People (stage 6); then
 * the people the owner approved, with the owner's changes. Outside set-up, the seeded role assignments.
 */
export function setupRoleHolders(state: SetupState, roleId: RoleId): SetupHolder[] {
  if (state.stage < OWNERS_NAMED_IN_STAGE) return [];
  const holders =
    state.stage >= PEOPLE_CONFIRMED_IN_STAGE || state.people.requests[roleId]?.status === 'approved'
      ? // K16: a request the owner approved in stage 6 (or earlier, for a role with no holder) gives its people access at once.
        confirmedMembers(state, roleId)
      : groupMembers(state, roleId);
  if (holders.length === 0 && state.running && roleId === SETUP_SPONSOR_ROLE_ID) return [sponsorByContract()];
  return holders;
}

/**
 * Kiran section 13: the top role is never empty. When no group gives anyone the sponsor's role
 * (the CFO), the sponsor holds it from the mapping's approval, as named in the contract.
 */
function sponsorByContract(): SetupHolder {
  const p = PEOPLE.find((x) => x.id === SETUP_BOOTSTRAP.sponsorId);
  return { key: `contract:${SETUP_BOOTSTRAP.sponsorId}`, personId: SETUP_BOOTSTRAP.sponsorId, name: p?.name ?? SETUP_BOOTSTRAP.sponsorId, jobTitle: p?.role ?? '' };
}

/** True when the sponsor holds the top role only because the contract names her (no group gives it). */
export function sponsorHoldsTopByContract(state: SetupState): boolean {
  return state.running && state.stage >= OWNERS_NAMED_IN_STAGE && setupRoleHolders(state, SETUP_SPONSOR_ROLE_ID)[0]?.key === sponsorByContract().key;
}

/** Stage 2, before "Send for approval": the line that says the sponsor will hold the top role, or null. */
export function topRoleByContractLine(state: SetupState): string | null {
  const proposed = setupMapping(state).proposals.some((h) => h.roleId === SETUP_SPONSOR_ROLE_ID && !h.dropped);
  if (proposed) return null;
  return `No group gives anyone the ${roleName(SETUP_SPONSOR_ROLE_ID)} role. ${personName(SETUP_BOOTSTRAP.sponsorId)}, the sponsor, will hold it, as named in the contract.`;
}

/**
 * QA PR 17 (no holder, item 3): when nobody holds `nominalRoleId`, the role a decision for it
 * reaches, said as "the sponsor (CFO)" or "the CFO, the role above"; null when someone holds it.
 */
export function routedUpAs(state: SetupState, nominalRoleId: RoleId): string | null {
  if (!state.running || state.stage < OWNERS_NAMED_IN_STAGE || setupRoleHolderIds(state, nominalRoleId).length > 0) return null;
  const acting = setupActingRoleId(state, nominalRoleId);
  if (acting === nominalRoleId) return null;
  const sponsor = acting === SETUP_SPONSOR_ROLE_ID && setupRoleHolderIds(state, acting).includes(SETUP_BOOTSTRAP.sponsorId);
  return sponsor ? `the sponsor (${roleName(acting)})` : ROLES_BY_ID[nominalRoleId].roleAboveId === acting ? `the ${roleName(acting)}, the role above` : `the ${roleName(acting)}, the first role above with a holder`;
}

/** The log's words for a decision routed up: ". The Controller role has no holder, so it came to Elena Marsh as the sponsor (CFO)", or "". */
function routedUpLogNote(state: SetupState, nominalRoleId: RoleId, personId: string): string {
  const as = routedUpAs(state, nominalRoleId);
  return as ? `. The ${roleName(nominalRoleId)} role has no holder, so it came to ${personName(personId)} as ${as}` : '';
}

/** PR 17 item 1: who holds each role now in set-up, by name; route() reads it to send a decision past a role nobody holds. */
export function setupHeldBy(state: SetupState): Partial<Record<RoleId, string[]>> {
  if (!state.running || state.stage < OWNERS_NAMED_IN_STAGE) return {};
  return Object.fromEntries(ROLES.map((r) => [r.id, setupRoleHolderNames(state, r.id)]));
}

/**
 * PR 17 item 1: the role that acts for `roleId` in set-up: the role itself when someone holds it,
 * otherwise the first role above that someone holds, and at the top the sponsor's role (from
 * route's `actingRoleFor`, so every refusal agrees with where route() sends the case).
 */
export function setupActingRoleId(state: SetupState, roleId: RoleId): RoleId {
  if (!state.running || state.stage < OWNERS_NAMED_IN_STAGE) return roleId;
  return actingRoleFor(roleId, ROLES.filter((r) => setupRoleHolders(state, r.id).length > 0).map((r) => r.id));
}

/** Whether `personId` may act now for `roleId` in set-up: as a holder, or for the role above when nobody holds it. */
export function setupActsFor(state: SetupState, personId: string, roleId: RoleId): boolean {
  return setupHolds(state, personId, setupActingRoleId(state, roleId));
}

/** The names of every confirmed holder of a role, as `setupRoleHolders`: one selector for "its cases go to" everywhere. */
export function setupRoleHolderNames(state: SetupState, roleId: RoleId): string[] {
  return setupRoleHolders(state, roleId).map((h) => (h.personId ? personName(h.personId) : h.name));
}

/** The console personas among a role's holders, as `setupRoleHolders`; the seeded holders outside set-up. */
export function setupRoleHolderIds(state: SetupState, roleId: RoleId): string[] {
  if (!state.running) return roleHolderIds(roleId);
  return [...new Set(setupRoleHolders(state, roleId).flatMap((h) => (h.personId ? [h.personId] : [])))];
}

/**
 * Whether a person acts in a role during set-up: the first administrator configures from day
 * zero; everyone else holds what the mapping (and later the role owners) gave them.
 */
export function setupHolds(state: SetupState, personId: string, roleId: RoleId): boolean {
  if (!state.running) return holdsRole({ id: personId }, roleId);
  if (roleId === 'admin' && personId === SETUP_BOOTSTRAP.firstAdminId) return true;
  return setupRoleHolderIds(state, roleId).includes(personId);
}

/** Where a role's people come from, for the People stage: the kept groups that give it, or the IAM tool on path B. */
export function roleSourceText(state: SetupState, roleId: RoleId): string {
  if (onIamPath(state)) return state.iam ? state.iam.tool : 'the IAM tool';
  const groups = setupMatchedGroups(state).filter((g) => g.roleId === roleId).map((g) => g.groupId);
  return groups.length === 0 ? 'no group' : groups.join(', ');
}

/** Kept groups that give a role (read and translated), with the number of people each gives it to. */
export function setupMatchedGroups(state: SetupState): { groupId: string; roleId: RoleId; people: number }[] {
  const mapping = setupMapping(state);
  return mapping.groupIds.flatMap((groupId) => {
    const roleId = choiceOf(state.groups, groupId).roleId;
    if (!roleId || roleId === 'people-only') return [];
    const people = mapping.proposals.filter((h) => h.groupIds.includes(groupId) && h.roleId === roleId && !h.dropped).length;
    return [{ groupId, roleId, people }];
  });
}

/** Roles needing a group that no kept group gives: the gaps of stage 2. */
export function setupRolesWithoutGroup(state: SetupState): RoleId[] {
  return setupMapping(state).gaps;
}

/** Roles the mapping gives to at least one person. */
export function setupMappedRoleIds(state: SetupState): RoleId[] {
  const mapping = setupMapping(state);
  return ROLES.map((r) => r.id).filter((id) => proposedHolders(mapping, id).length > 0);
}

/** Why `personId` may not change stage 2's groups, people or mapping now, or null. */
export function mappingEditRefusal(state: SetupState, personId: string): string | null {
  if (state.roles.mapping === 'sent') return 'The mapping is with the sponsor. It changes only if she sends it back.';
  if (state.roles.mapping === 'approved') return 'The mapping is approved. A change now is a configuration change for the sponsor.';
  if (setupStageStatus(state, 'roles-and-scope') !== 'current') return 'Roles and scope opens once Directory is approved.';
  if (!setupHolds(state, personId, 'admin')) return 'Only the first administrator chooses groups and translates them. The sponsor approves the result.';
  return null;
}

/** "Keep" or "Leave out" one group. Dropping a group drops its members from every later stage. */
export function setGroupKeep(state: SetupState, groupId: string, keep: boolean): SetupState {
  const current = choiceOf(state.groups, groupId);
  return { ...state, groups: { ...state.groups, [groupId]: { ...current, keep } } };
}

/** "Keep the suggested groups": applies every suggestion of step 1 to the groups found. */
export function keepSuggestedGroups(state: SetupState): SetupState {
  let next = state;
  for (const id of suggestedGroupIds(state)) next = setGroupKeep(next, id, true);
  return next;
}

export function setRolesStep(state: SetupState, step: RolesStep): SetupState {
  return { ...state, roles: { ...state.roles, step } };
}

/** Kept groups among those found. */
export function keptGroups(state: SetupState): DirectoryGroup[] {
  return foundGroups(state).filter((g) => choiceOf(state.groups, g.id).keep);
}

/** Why the people of the kept groups cannot be read now, or null. */
export function readPeopleRefusal(state: SetupState, personId: string): string | null {
  const edit = mappingEditRefusal(state, personId);
  if (edit) return edit;
  if (keptGroups(state).length === 0) return 'Keep at least one group to read its people.';
  return null;
}

/** "Read the people in N groups": members are read for the kept groups only. Nobody gets access. */
export function readChosenGroups(state: SetupState, personId: string): SetupStep {
  const refusal = readPeopleRefusal(state, personId);
  if (refusal) return refuse(refusal);
  const kept = keptGroups(state).map((g) => g.id);
  const next: SetupState = { ...state, roles: { ...state.roles, readGroupIds: kept, step: 'people' } };
  const people = setupMapping(next).people.length;
  const leftOut = foundGroups(state).length - kept.length;
  return {
    ok: true,
    next,
    log: {
      event: `People read from ${kept.length} kept ${kept.length === 1 ? 'group' : 'groups'}: ${people} people. ${leftOut} groups left out, their members not read. Nobody has access`,
      timestamp: `${ROLES_LOG_DAY} · 09:10`,
    },
  };
}

/** Why a person may not be left out: the sponsor and the first administrator carry set-up, or null. */
export function keepInRefusal(personId: string | null): string | null {
  if (personId === SETUP_BOOTSTRAP.sponsorId) return `${personName(personId)} is the sponsor, who approves and signs set-up, so stays in.`;
  if (personId === SETUP_BOOTSTRAP.firstAdminId) return `${personName(personId)} is the first administrator, so stays in.`;
  return null;
}

/** Leave a person out of the console in step 2, with a reason. They stay in the directory. */
export function leaveOutPerson(state: SetupState, personId: string, key: string, reason: string): SetupStep {
  const edit = mappingEditRefusal(state, personId);
  if (edit) return refuse(edit);
  const person = setupMapping(state).people.find((p) => p.key === key);
  if (!person) return refuse('This person is not in a kept group.');
  const kept = keepInRefusal(person.personId);
  if (kept) return refuse(kept);
  const trimmed = reason.trim();
  if (!trimmed) return refuse('Give a reason to leave this person out.');
  return {
    ok: true,
    next: { ...state, roles: { ...state.roles, leftOut: { ...state.roles.leftOut, [key]: trimmed } } },
    log: {
      event: `${person.name} left out of the console by ${setupPersonWithRole(state, personId)}: in ${joinAnd(person.groupIds)}, gets no role. Reason: ${trimmed}`,
      timestamp: `${ROLES_LOG_DAY} · 09:20`,
    },
  };
}

/** Undo "Leave out" for a person before the mapping is sent. */
export function restorePerson(state: SetupState, key: string): SetupState {
  const leftOut = { ...state.roles.leftOut };
  delete leftOut[key];
  return { ...state, roles: { ...state.roles, leftOut } };
}

/** Translate a kept group: one console role, "People only, no role", or nothing chosen yet. */
export function translateGroup(state: SetupState, groupId: string, roleId: GroupRoleChoice): SetupState {
  const current = choiceOf(state.groups, groupId);
  const scopeFrom = roleId && roleId !== 'people-only' ? (current.roleId === roleId ? current.scopeFrom : null) ?? suggestedScopeFrom(roleId) : null;
  return { ...state, groups: { ...state.groups, [groupId]: { ...current, roleId, scopeFrom } } };
}

export function setGroupScope(state: SetupState, groupId: string, scopeFrom: ScopeFrom): SetupState {
  const current = choiceOf(state.groups, groupId);
  return { ...state, groups: { ...state.groups, [groupId]: { ...current, scopeFrom } } };
}

/** "Use the suggestions": applies the suggested role and scope to each read group not translated yet. */
export function applySuggestedRoles(state: SetupState): SetupState {
  let next = state;
  for (const groupId of setupMapping(state).untranslatedGroupIds) {
    const s = SETUP_GROUP_SUGGESTIONS[groupId];
    if (!s) continue;
    next = { ...next, groups: { ...next.groups, [groupId]: { ...choiceOf(next.groups, groupId), roleId: s.roleId, scopeFrom: s.scopeFrom } } };
  }
  return next;
}

/** "All of Source to Pay", "Invoice and Pay stages · entity from companyName"; "No group" when nothing gives the role. */
export function roleScopeSource(state: SetupState, roleId: RoleId): string {
  if (!state.running) return seededRoleScopeSource(roleId);
  if (onIamPath(state)) return seededRoleScopeSource(roleId);
  const groupId = setupMapping(state).groupIds.find((id) => choiceOf(state.groups, id).roleId === roleId);
  if (!groupId) return 'No group';
  const scopeFrom = choiceOf(state.groups, groupId).scopeFrom ?? suggestedScopeFrom(roleId);
  return scopeFromLabel(roleId, scopeFrom);
}

/** "Controller · cover CFO"; the CFO owns its own role as sponsor. */
export function ownerAndCoverText(roleId: RoleId): string {
  const { ownerRoleId, coverRoleId } = roleOwnerAndCover(roleId);
  const owner = ownerRoleId === roleId ? `${ROLES_BY_ID[ownerRoleId].name} (sponsor)` : ROLES_BY_ID[ownerRoleId].name;
  const cover = coverRoleId ? ROLES_BY_ID[coverRoleId].name : BOARD_SPONSOR_LABEL;
  return `${owner} · cover ${cover}`;
}

/**
 * Where a role's scope comes from, in words, from the seeded holders' assignments as
 * describeAccess() reads them (the daily story).
 */
function seededRoleScopeSource(roleId: RoleId): string {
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

/**
 * The person of Norvik's directory story who is in two groups that may not be held together
 * (Kiran 9.4): Jun Ishikawa, in SG-AP-Leads and SG-SupplierMaster-Leads. Whether the check finds
 * the conflict depends on the groups kept and how they are translated.
 */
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

/**
 * K13: who decides a conflict found in stage 2. Nobody holds a role until the sponsor approves
 * the mapping at the end of stage 2, so the owner of both roles does not exist yet: the sponsor,
 * who approves set-up steps, decides.
 */
export function conflictDeciderId(): string {
  return SETUP_BOOTSTRAP.sponsorId;
}

export interface ConflictOutcome {
  id: ConflictOutcomeId;
  label: string;
  /** What will happen, said before the choice is made. */
  effect: string;
  reasonRequired: boolean;
}

/** The choices for one conflict: keep either role (Norvik removes the person from the other group), or a time-limited exception. */
export function conflictOutcomes(conflict: Pick<MappingConflict, 'name' | 'roleIds' | 'groupIds'>, state?: Pick<SetupState, 'groups'>): ConflictOutcome[] {
  const first = conflict.name.split(' ')[0];
  const groupsGiving = (roleId: RoleId) => {
    const ids = state ? conflict.groupIds.filter((g) => choiceOf(state.groups, g).roleId === roleId) : [];
    return ids.length ? joinAnd(ids) : `the group that gives ${ROLES_BY_ID[roleId].name}`;
  };
  const keep = (roleId: RoleId, other: RoleId): ConflictOutcome => ({
    id: `keep:${roleId}`,
    label: `Keep ${ROLES_BY_ID[roleId].name} only`,
    effect: `Norvik removes ${first} from ${groupsGiving(other)} in the directory. The next sync clears the conflict.`,
    reasonRequired: false,
  });
  const [a, b] = conflict.roleIds;
  return [
    keep(b, a),
    keep(a, b),
    {
      id: 'exception',
      label: `Record a ${SETUP_DIRECTORY_CONFLICT.exceptionDays}-day exception`,
      effect: `Both roles stay for ${SETUP_DIRECTORY_CONFLICT.exceptionDays} days. Needs the sponsor's approval and a reason.`,
      reasonRequired: true,
    },
  ];
}

/** Every conflict the mapping finds is settled (or there is none). */
export function conflictSettled(state: SetupState): boolean {
  return setupMapping(state).conflicts.length === 0;
}

/** Conflicts settled so far that still apply to the mapping, with their decision. */
export function settledConflicts(state: SetupState): { decision: ConflictDecision; conflict: Pick<MappingConflict, 'name' | 'roleIds' | 'groupIds'> }[] {
  const mapping = setupMapping(state);
  return Object.values(state.roles.conflicts)
    .filter((d) => d.outcome)
    .flatMap((d) => {
      const person = mapping.people.find((p) => p.key === d.personKey) ?? mapping.proposals.find((h) => h.personKey === d.personKey);
      if (!person) return [];
      const groupIds = mapping.proposals.filter((h) => h.personKey === d.personKey && d.roleIds.includes(h.roleId)).flatMap((h) => h.groupIds);
      return [{ decision: d, conflict: { name: person.name, roleIds: d.roleIds, groupIds } }];
    });
}

function openConflict(state: SetupState, key: string): MappingConflict | undefined {
  return setupMapping(state).conflicts.find((c) => c.key === key);
}

/** "Send the choice to the sponsor": the Admin raises a case for the sponsor. The Admin cannot choose. */
export function sendConflictToDecider(state: SetupState, personId: string, key: string): SetupStep {
  const conflict = openConflict(state, key);
  if (!conflict) return refuse('This conflict is settled.');
  if (state.roles.conflicts[key]?.sentToDecider) return refuse('The choice is already with the sponsor.');
  if (!setupHolds(state, personId, 'admin')) return refuse('Only the first administrator sends the choice.');
  const decider = conflictDeciderId();
  const [x, y] = conflict.roleIds;
  return {
    ok: true,
    next: {
      ...state,
      roles: {
        ...state.roles,
        conflicts: {
          ...state.roles.conflicts,
          [key]: { personKey: conflict.personKey, roleIds: conflict.roleIds, sentToDecider: true, outcome: null, reason: '', decidedById: null },
        },
      },
    },
    log: {
      event: `Conflict sent to ${setupPersonWithLabel(state, decider)} to decide: ${conflict.name} would hold ${ROLES_BY_ID[x].name} and ${ROLES_BY_ID[y].name} through ${joinAnd(conflict.groupIds)}`,
      timestamp: `${ROLES_LOG_DAY} · 09:40`,
    },
  };
}

/** Why `personId` may not choose the outcome of conflict `key`, or null when they may. */
export function conflictChoiceRefusal(state: SetupState, personId: string, key: string): string | null {
  const decider = conflictDeciderId();
  if (!openConflict(state, key)) return 'The conflict is settled.';
  if (personId !== decider) {
    return `Only the sponsor, ${personName(decider)}, can choose. The first administrator sends the choice and cannot make it.`;
  }
  if (!state.roles.conflicts[key]?.sentToDecider) return 'The first administrator has not sent this choice yet.';
  return null;
}

/** The sponsor settles a conflict. A reason is required for the exception. */
export function decideConflict(state: SetupState, personId: string, key: string, outcomeId: ConflictOutcomeId, reason: string): SetupStep {
  const refusal = conflictChoiceRefusal(state, personId, key);
  if (refusal) return refuse(refusal);
  const conflict = openConflict(state, key);
  if (!conflict) return refuse('This conflict is settled.');
  const outcome = conflictOutcomes(conflict, state).find((o) => o.id === outcomeId);
  if (!outcome) return refuse('Choose an outcome to continue.');
  const trimmed = reason.trim();
  if (outcome.reasonRequired && !trimmed) return refuse('Give a reason to record the exception.');
  return {
    ok: true,
    next: {
      ...state,
      roles: {
        ...state.roles,
        conflicts: { ...state.roles.conflicts, [key]: { ...state.roles.conflicts[key], outcome: outcomeId, reason: trimmed, decidedById: personId } },
      },
    },
    log: {
      event: `${setupPersonWithRole(state, personId)} settled the conflict for ${conflict.name}, choosing "${outcome.label}"${trimmed ? `. Reason: ${trimmed}` : ''}`,
      timestamp: `${ROLES_LOG_DAY} · 11:05`,
    },
  };
}

/** Why `personId` may not send the mapping for approval now, or null. */
export function sendMappingRefusal(state: SetupState, personId: string): string | null {
  if (state.roles.mapping !== 'draft') return 'The mapping is already sent.';
  if (!setupHolds(state, personId, 'admin')) return 'Only the first administrator sends the mapping.';
  const mapping = setupMapping(state);
  if (!onIamPath(state)) {
    if (mapping.groupIds.length === 0) return 'Keep groups and read their people to continue.';
    if (mapping.unreadGroupIds.length > 0) return `Read the people of ${mapping.unreadGroupIds.length} kept ${mapping.unreadGroupIds.length === 1 ? 'group' : 'groups'} first.`;
    if (mapping.untranslatedGroupIds.length > 0) {
      const n = mapping.untranslatedGroupIds.length;
      return `Choose a role, or People only, for ${n} kept ${n === 1 ? 'group' : 'groups'}.`;
    }
  }
  if (setupMappedRoleIds(state).length === 0) return 'No group gives a role yet.';
  if (mapping.conflicts.length > 0) {
    const n = mapping.conflicts.length;
    // QA: a conflict sent to the sponsor still blocks; say where it waits. A role with no group never blocks.
    const waiting = Object.values(state.roles.conflicts).filter((d) => d.sentToDecider && d.outcome === null).length;
    const where = waiting > 0 ? ` ${waiting === n ? (n === 1 ? 'It is' : 'They are') : `${waiting} of them are`} in ${personName(mappingApproverId())}'s Inbox, to decide.` : '';
    return `Cannot be sent yet. ${n === 1 ? 'One conflict must' : `${n} conflicts must`} be settled first.${where}`;
  }
  return null;
}

/** K13: the mapping is approved by the sponsor, who exists before any role has a holder. */
export function mappingApproverId(): string {
  return SETUP_BOOTSTRAP.sponsorId;
}

/** "N groups give M roles to P people" (or the role catalogue matched, on path B). */
export function mappingSummary(state: SetupState): string {
  const mapping = setupMapping(state);
  const roles = setupMappedRoleIds(state).length;
  const people = new Set(mapping.proposals.filter((h) => !h.dropped).map((h) => h.personKey)).size;
  if (onIamPath(state)) {
    const published = state.iam?.publishedRoleIds.length ?? 0;
    return `${roles} of ${published} published roles in use, held by ${people} people`;
  }
  const groups = setupMatchedGroups(state).length;
  return `${groups} ${groups === 1 ? 'group gives' : 'groups give'} ${roles} console roles to ${people} people`;
}

/** "Send for approval": a case for the sponsor. */
export function sendMappingForApproval(state: SetupState, personId: string): SetupStep {
  const refusal = sendMappingRefusal(state, personId);
  if (refusal) return refuse(refusal);
  const approver = mappingApproverId();
  const gaps = setupRolesWithoutGroup(state);
  return {
    ok: true,
    next: { ...state, roles: { ...state.roles, mapping: 'sent' } },
    log: {
      event: `Mapping sent to ${setupPersonWithLabel(state, approver)} for approval: ${mappingSummary(state)}${gaps.length ? `; no group for ${joinAnd(gaps.map(roleName))}` : ''}`,
      timestamp: `${ROLES_LOG_DAY} · 11:20`,
    },
  };
}

/** Why `personId` may not approve the mapping, or null. */
export function approveMappingRefusal(state: SetupState, personId: string): string | null {
  if (state.roles.mapping === 'approved') return 'The mapping is approved.';
  if (state.roles.mapping !== 'sent') return 'The mapping has not been sent for approval yet.';
  if (personId !== mappingApproverId()) {
    return `Only the sponsor, ${personName(mappingApproverId())}, approves the mapping and the role owners it names.`;
  }
  return null;
}

/** The sponsor approves the mapping and the owners it names: Roles and scope is approved, and the owners can sign in. */
export function approveMapping(state: SetupState, personId: string): SetupStep {
  const refusal = approveMappingRefusal(state, personId);
  if (refusal) return refuse(refusal);
  const approved = approveSetupStage(state, 'roles-and-scope');
  if (!approved.ok) return approved;
  const owners = approved.next.accounts.filter((a) => a.kind === 'role-owner').map((a) => personName(a.personId));
  return {
    ok: true,
    next: {
      ...approved.next,
      roles: { ...approved.next.roles, mapping: 'approved', mappingApprovedById: personId },
    },
    log: {
      event: `${setupPersonWithRole(state, personId)} approved the role mapping: ${mappingSummary(state)}. Role owners who can sign in: ${owners.length ? joinAnd(owners) : 'none'}. Roles and scope stage approved`,
      timestamp: `${ROLES_LOG_DAY} · 15:30`,
    },
    // Kiran section 13: the contract is the authority; no second approver.
    ...(topRoleByContractLine(state)
      ? { more: [{ event: `${personName(SETUP_BOOTSTRAP.sponsorId)}, the sponsor, holds the ${roleName(SETUP_SPONSOR_ROLE_ID)} role as an exception. Reason: Named in the contract. No group gives it`, timestamp: `${ROLES_LOG_DAY} · 15:30` }] }
      : {}),
  };
}

/** "Send back" for the sponsor is not built; K18 adds changes after approval. */
export const ROLES_STEP_LABELS: Readonly<Record<RolesStep, string>> = {
  choose: 'Choose groups',
  people: 'See the people',
  translate: 'Translate to roles',
};

/** The tour's choices in stage 2 (Kiran 9.4 story): keep the suggestions, drop the supplier portal group, find the North America buyers. */
export function tourChooseGroups(state: SetupState): SetupState {
  // QA no-holder 3, item 1: a group the presenter left out by hand stays left out.
  let next = state;
  for (const id of suggestedGroupIds(state)) if (state.groups[id]?.keep !== false) next = setGroupKeep(next, id, true);
  next = setGroupKeep(next, NORVIK_STORY_GROUPS.supplierPortal, false);
  if (foundGroups(next).some((g) => g.id === NORVIK_STORY_GROUPS.foundBySearch)) next = setGroupKeep(next, NORVIK_STORY_GROUPS.foundBySearch, true);
  return next;
}

/** The person the tour leaves out in step 2: on the finance mail list only, with no Source to Pay work [decide]. */
export const SETUP_TOUR_LEFT_OUT = { key: 'fp-2', reason: 'Tax only, no Source to Pay work' } as const;

/** The tour's translation: the suggestions, with the finance mail list kept as people only. */
export function tourTranslateRoles(state: SetupState): SetupState {
  let next = applySuggestedRoles(state);
  if (choiceOf(next.groups, NORVIK_STORY_GROUPS.financeMailList).keep) next = translateGroup(next, NORVIK_STORY_GROUPS.financeMailList, 'people-only');
  if (choiceOf(next.groups, NORVIK_STORY_GROUPS.foundBySearch).keep && !choiceOf(next.groups, NORVIK_STORY_GROUPS.foundBySearch).roleId) {
    next = translateGroup(next, NORVIK_STORY_GROUPS.foundBySearch, 'buyer');
  }
  return { ...next, roles: { ...next.roles, step: 'translate' } };
}

export { conflictKey, type GroupChoices };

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
    approvedOn: null,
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
    approvedOn: null,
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
  // K12: the Trade compliance analyst goes live on Invoice in "proposes only", so the customs
  // broker feed it reads is connected, read only, for the Trade compliance lead's owner to approve.
  {
    order: '4',
    name: 'Customs broker feed',
    reads: 'Entry summaries and duty paid, for the landed cost check',
    access: 'Read only',
    state: 'simulated',
    approverRoleId: ROLES_BY_ID['trade-compliance-lead'].ownerRoleId,
    approvedForRoleId: 'trade-compliance-lead',
    approvedOn: null,
    connectsInStage: false,
  },
  {
    order: 'Later',
    name: 'Supplier portal, tax ID check, contract store',
    reads: 'Needed when Source and Order go live',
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
  // K13: in stage 3 only the invitation accounts and the role owners exist.
  proposedById: SETUP_BOOTSTRAP.firstAdminId,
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
/** SC-34: the default demo has no gateway configured, so the console does not try one. */
export const SETUP_ERP_NO_GATEWAY =
  'No integration gateway is configured for this demo, so these are seeded counts. Set VITE_GATEWAY=on and run npm run gateway to read live counts.';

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
      timestamp: `${SYSTEMS_LOG_DAY} · ${systemsTime(state)}`,
    },
  };
}

/** The role whose holder approves read access to the ERP (IN-01: the owner of the system's role). */
export const ERP_APPROVER_ROLE_ID: RoleId = SETUP_SYSTEMS[0].approverRoleId ?? 'controller';

/** Why `personId` may not approve read access to the ERP now, or null. */
export function approveErpAccessRefusal(state: SetupState, personId: string): string | null {
  if (state.systems.erpApprovedById) return 'Read access is approved.';
  if (!state.systems.erpTest) return 'Read access is approved once the connection test has passed.';
  if (state.systems.sentIds === null) return 'The Admin has not sent the connections for approval yet.';
  if (!setupActsFor(state, personId, ERP_APPROVER_ROLE_ID)) {
    const acting = setupActingRoleId(state, ERP_APPROVER_ROLE_ID);
    const holder = setupRoleHolderIds(state, acting)[0];
    return `Only the ${roleName(acting)}${holder ? `, ${personName(holder)},` : ''} approves read access to ${SETUP_SYSTEMS[0].name}.`;
  }
  return null;
}

/** IN-01: the owner approves read access to the ERP, from the case in their Inbox. */
export function approveErpAccess(state: SetupState, personId: string): SetupStep {
  const refusal = approveErpAccessRefusal(state, personId);
  if (refusal) return refuse(refusal);
  return {
    ok: true,
    next: { ...state, systems: { ...state.systems, erpApprovedById: personId } },
    log: {
      event: `Connections approved by ${setupPersonWithRole(state, personId)}: ${joinAnd(sentSystemNames(state))}. Nothing is written to the ERP${routedUpLogNote(state, ERP_APPROVER_ROLE_ID, personId)}`,
      timestamp: `${SYSTEMS_LOG_DAY} · ${addMinutes(systemsTime(state), 30)}`,
    },
  };
}

/** "Open Data in step": Systems is approved once the ERP test has passed and its owner approved read access. */
export function completeSystemsStage(state: SetupState): SetupStep {
  if (!state.systems.erpTest) return refuse('Test the ERP connection to continue.');
  if (!state.systems.erpApprovedById) {
    const holder = setupRoleHolderIds(state, ERP_APPROVER_ROLE_ID)[0];
    return refuse(`Read access waits for ${holder ? personName(holder) : `the ${roleName(ERP_APPROVER_ROLE_ID)}`} to approve it.`);
  }
  const approved = approveSetupStage(state, 'systems');
  if (!approved.ok) return approved;
  return {
    ok: true,
    next: approved.next,
    log: {
      event: `Systems stage approved: ${joinAnd(sentSystemNames(state))} connected`,
      timestamp: `${SYSTEMS_LOG_DAY} · ${addMinutes(systemsTime(state), 35)}`,
    },
  };
}

/* ---------- SC-34: the Admin connects each system by hand ---------- */

/** The systems stage 3 connects; the ERP is required, the others may be left out with a reason. */
export type ConnectableSystemId = 'erp' | 'invoice-intake' | 'customs-broker-feed';
export const CONNECTABLE_SYSTEM_IDS: readonly ConnectableSystemId[] = ['erp', 'invoice-intake', 'customs-broker-feed'];
export type SystemAccessLevel = 'read-only' | 'read-and-propose';
export const SYSTEM_ACCESS_LEVELS: readonly { id: SystemAccessLevel; label: string }[] = [
  { id: 'read-only', label: 'Read only' },
  { id: 'read-and-propose', label: 'Read and propose' },
];

/** What the Admin enters for a connection. The key is a vault reference, never a secret. */
export interface SystemConnectionForm {
  address: string;
  account: string;
  keyRef: string;
}

export interface SystemConnection {
  form: SystemConnectionForm;
  test: { ok: boolean; reason: string; at: string } | null;
  access: SystemAccessLevel | null;
  /** Left out of this set-up, with the reason; null when it is being connected. */
  leftOutReason: string | null;
}

export interface ConnectableSystemSpec {
  id: ConnectableSystemId;
  system: SetupSystem;
  labels: { address: string; account: string };
  /** "Fill example values": fictional, made up for the demo. */
  example: SystemConnectionForm;
}

export const CONNECTABLE_SYSTEMS: readonly ConnectableSystemSpec[] = [
  {
    id: 'erp',
    system: SETUP_SYSTEMS[0],
    labels: { address: 'Server address', account: 'Database' },
    example: { address: 'https://norvik.odoo.example', account: 'norvik-prod', keyRef: 'vault://norvik/odoo-reader' },
  },
  {
    id: 'invoice-intake',
    system: SETUP_SYSTEMS[1],
    labels: { address: 'Intake address', account: 'Mailbox' },
    example: { address: 'https://intake.norvik.example/api', account: 'invoices@norvik.example', keyRef: 'vault://norvik/invoice-intake' },
  },
  {
    id: 'customs-broker-feed',
    system: SETUP_SYSTEMS[3],
    labels: { address: 'Feed address', account: 'Broker account' },
    example: { address: 'https://feed.broker.example/norvik', account: 'NORVIK-0042', keyRef: 'vault://norvik/customs-feed' },
  },
];

export const EMPTY_SYSTEM_FORM: SystemConnectionForm = { address: '', account: '', keyRef: '' };

export function connectableSystem(id: ConnectableSystemId): ConnectableSystemSpec {
  const spec = CONNECTABLE_SYSTEMS.find((c) => c.id === id);
  if (!spec) throw new Error(`No connectable system ${id}`);
  return spec;
}

/** Field errors before a test runs: plain reasons, by field. */
export function systemFormErrors(form: SystemConnectionForm): Partial<Record<keyof SystemConnectionForm, string>> {
  const errors: Partial<Record<keyof SystemConnectionForm, string>> = {};
  if (!form.address.trim()) errors.address = 'Enter the address.';
  else if (!/^https:\/\/[^\s/]+/.test(form.address.trim())) errors.address = 'The address must start with https://.';
  if (!form.account.trim()) errors.account = 'Enter the account.';
  if (!form.keyRef.trim()) errors.keyRef = 'Enter the vault reference of the key.';
  else if (!form.keyRef.trim().startsWith('vault://')) errors.keyRef = 'Enter a vault reference (vault://...), never the key itself. Nothing was kept.';
  return errors;
}

/** SC-34: the set-up clock on the systems day: 11:30, one minute per action. */
const SYSTEMS_START_TIME = '11:30';
export function systemsTime(state: Pick<SetupState, 'systems'>): string {
  return addMinutes(SYSTEMS_START_TIME, state.systems.clock ?? 0);
}
function systemsTick(state: SetupState): { systems: SetupState['systems']; time: string } {
  const clock = (state.systems.clock ?? 0) + 1;
  return { systems: { ...state.systems, clock }, time: addMinutes(SYSTEMS_START_TIME, clock) };
}

export function systemConnection(state: Pick<SetupState, 'systems'>, id: ConnectableSystemId): SystemConnection | null {
  return state.systems.connections?.[id] ?? null;
}

/** Ready to send: the test passed and an access level is chosen. */
export function systemReady(state: Pick<SetupState, 'systems'>, id: ConnectableSystemId): boolean {
  const c = systemConnection(state, id);
  return Boolean(c && !c.leftOutReason && c.test?.ok && c.access);
}

function withConnection(state: SetupState, id: ConnectableSystemId, patch: Partial<SystemConnection>, systems = state.systems): SetupState['systems'] {
  const before = state.systems.connections?.[id] ?? { form: { ...EMPTY_SYSTEM_FORM }, test: null, access: null, leftOutReason: null };
  return { ...systems, connections: { ...state.systems.connections, [id]: { ...before, ...patch } } };
}

function systemsEditRefusal(state: SetupState, personId: string): string | null {
  if (state.systems.sentIds) return 'The connections are sent for approval.';
  if (!canAtAll({ id: personId }, 'integrations.manage').allowed) return 'Only the Admin connects a system.';
  return null;
}

/**
 * Tests a connection form. Simulated: it passes only on the fictional address and account of the
 * system, and fails with a plain reason otherwise. Only the vault reference is kept, never a key.
 * The ERP's counts come with `erpResult` (live from the gateway when configured, else seeded).
 */
export function testSystemConnection(
  state: SetupState,
  personId: string,
  id: ConnectableSystemId,
  form: SystemConnectionForm,
  erpResult: ErpTestResult | null = null,
): SetupStep {
  const refusal = systemsEditRefusal(state, personId);
  if (refusal) return refuse(refusal);
  const spec = connectableSystem(id);
  const errors = systemFormErrors(form);
  const firstError = Object.values(errors)[0];
  if (firstError) return refuse(firstError);
  const { systems, time } = systemsTick(state);
  const host = form.address.trim().replace(/^https:\/\//, '').split('/')[0];
  const reason =
    form.address.trim() !== spec.example.address
      ? `Nothing answered at ${host}. Check the address with the team that runs ${spec.system.name}.`
      : form.account.trim() !== spec.example.account
        ? `${spec.system.name} answered, but does not know the ${spec.labels.account.toLowerCase()} "${form.account.trim()}".`
        : form.keyRef.trim() !== spec.example.keyRef
          ? `No key is held at ${form.keyRef.trim()} in the vault.`
          : '';
  const ok = reason === '';
  const clean: SystemConnectionForm = { address: form.address.trim(), account: form.account.trim(), keyRef: form.keyRef.trim() };
  let next: SetupState['systems'] = withConnection(state, id, { form: clean, test: { ok, reason: ok ? 'Answered, read only.' : reason, at: time }, leftOutReason: null }, systems);
  if (id === 'erp') next = { ...next, erpTest: ok ? (erpResult ?? SETUP_TOUR_ERP_TEST) : null };
  const counts = ok && id === 'erp' ? (erpResult ?? SETUP_TOUR_ERP_TEST).counts : null;
  return {
    ok: true,
    next: { ...state, systems: next },
    log: {
      event: ok
        ? `${spec.system.name} test passed${counts ? `, read only: ${counts.suppliers} suppliers, ${counts.purchaseOrders} purchase orders, ${counts.receipts} receipts, ${counts.bills} bills` : ''}`
        : `${spec.system.name} test failed: ${reason}`,
      timestamp: `${SYSTEMS_LOG_DAY} · ${time}`,
    },
  };
}

export function chooseSystemAccess(state: SetupState, personId: string, id: ConnectableSystemId, access: SystemAccessLevel): SetupStep {
  const refusal = systemsEditRefusal(state, personId);
  if (refusal) return refuse(refusal);
  const { systems, time } = systemsTick(state);
  const label = SYSTEM_ACCESS_LEVELS.find((a) => a.id === access)?.label ?? access;
  return {
    ok: true,
    next: { ...state, systems: withConnection(state, id, { access, leftOutReason: null }, systems) },
    log: { event: `${connectableSystem(id).system.name}: access set to ${label.toLowerCase()}`, timestamp: `${SYSTEMS_LOG_DAY} · ${time}` },
  };
}

/** Leaves a system out of this set-up, with a reason. The ERP cannot be left out: Data in step reads it. */
export function leaveSystemOut(state: SetupState, personId: string, id: ConnectableSystemId, reason: string): SetupStep {
  const refusal = systemsEditRefusal(state, personId);
  if (refusal) return refuse(refusal);
  if (id === 'erp') return refuse('The ERP is needed: Data in step reads it.');
  if (!reason.trim()) return refuse('Give a reason for leaving it out.');
  const { systems, time } = systemsTick(state);
  return {
    ok: true,
    next: { ...state, systems: withConnection(state, id, { leftOutReason: reason.trim(), access: null }, systems) },
    log: { event: `${connectableSystem(id).system.name} left not connected. Reason: ${reason.trim()}`, timestamp: `${SYSTEMS_LOG_DAY} · ${time}` },
  };
}

/** Why the connections cannot be sent for approval now, or null. */
export function sendSystemsRefusal(state: SetupState, personId: string): string | null {
  const refusal = systemsEditRefusal(state, personId);
  if (refusal) return refusal;
  if (!systemReady(state, 'erp')) return `Test ${SETUP_SYSTEMS[0].name} and choose its access first.`;
  const undecided = CONNECTABLE_SYSTEMS.filter((c) => !systemReady(state, c.id) && !systemConnection(state, c.id)?.leftOutReason);
  if (undecided.length) return `Connect ${joinAnd(undecided.map((c) => c.system.name))}, or leave ${undecided.length === 1 ? 'it' : 'them'} not connected with a reason.`;
  return null;
}

/** Sends the connected systems (only those) to the approver's Inbox as SYS-0001. */
export function sendSystemsForApproval(state: SetupState, personId: string): SetupStep {
  const refusal = sendSystemsRefusal(state, personId);
  if (refusal) return refuse(refusal);
  const { systems, time } = systemsTick(state);
  const sentIds = CONNECTABLE_SYSTEM_IDS.filter((id) => systemReady(state, id));
  const next: SetupState = { ...state, systems: { ...systems, sentIds, sentAt: `${SYSTEMS_LOG_DAY.replace(/^\w+ /, '')}, ${time}` } };
  return {
    ok: true,
    next,
    log: { event: `Sent for approval: ${joinAnd(sentSystemNames(next))}`, timestamp: `${SYSTEMS_LOG_DAY} · ${time}` },
  };
}

/** The systems sent for approval, by name. */
export function sentSystemNames(state: Pick<SetupState, 'systems'>): string[] {
  return (state.systems.sentIds ?? []).map((id) => connectableSystem(id).system.name);
}

/**
 * The systems connected: sent and approved. A state saved before SC-34 (no `sentIds` field)
 * keeps the old reading: every system connected once the ERP test passed.
 */
export function connectedSystemIds(state: Pick<SetupState, 'systems'>): ConnectableSystemId[] {
  if (state.systems.sentIds === undefined) return state.systems.erpTest ? [...CONNECTABLE_SYSTEM_IDS] : [];
  const inStage = state.systems.erpApprovedById ? [...(state.systems.sentIds ?? [])] : [];
  const late = (state.systems.late ?? []).filter((l) => l.status === 'approved').map((l) => l.systemId);
  return CONNECTABLE_SYSTEM_IDS.filter((id) => inStage.includes(id) || late.includes(id));
}

/* ---------- QA connectors-fix2 item 2: connect another system after stage 3 ---------- */

/**
 * A system connected after the Systems stage was sent: the Admin enters the same configuration and
 * access as in stage 3 and sends it, as its own case, to the system's approver (Kiran 8 K3: a
 * connector change is decided by the owner of the role whose digital employee uses it; the same
 * approver the Systems stage names for that system). Once approved it is connected in this workspace.
 */
export interface LateSystemConnection {
  /** "SYS-0101": numbered apart from SYS-0001 and SYS-0002. */
  id: string;
  systemId: ConnectableSystemId;
  form: SystemConnectionForm;
  access: SystemAccessLevel;
  approverRoleId: RoleId;
  raisedById: string;
  /** ISO local time on the set-up clock, and its log label: "Mon 15 Jun · 10:05". */
  raisedIso: string;
  raisedLabel: string;
  status: 'waiting' | 'approved' | 'declined';
  decidedById?: string;
  decidedLabel?: string;
  reason?: string;
}

/** The ISO day the set-up clock reads now (the stage's day, the signing day, go-live, month-end). */
export function setupClockIso(state: Pick<SetupState, 'running' | 'stage' | 'goLive'>): string {
  if (state.goLive.carriedOutById) return state.goLive.monthEndPassed ? MONTH_END_PASSED_CLOCK.slice(0, 10) : GO_LIVE_DAY_ISO;
  if (state.stage >= 7 && state.goLive.controllerSignedById) return '2026-06-11';
  return ['2026-06-01', '2026-06-02', '2026-06-03', '2026-06-04', '2026-06-05', '2026-06-08', '2026-06-09', '2026-06-10'][Math.min(state.stage, 7)];
}

/** The role that approves connecting this system: the one the Systems stage names for it. */
export function lateSystemApproverRoleId(id: ConnectableSystemId): RoleId {
  return connectableSystem(id).system.approverRoleId ?? ERP_APPROVER_ROLE_ID;
}

/** The open late connection case of a system, if any. */
export function lateConnectionFor(state: Pick<SetupState, 'systems'>, id: ConnectableSystemId): LateSystemConnection | undefined {
  return (state.systems.late ?? []).find((l) => l.systemId === id && l.status === 'waiting');
}

/**
 * Iris 9 Dec point 7: the systems left out at set-up (stage 3, with a reason) that are still not
 * connected, open case or not. Approved, a system is connected and leaves this list.
 */
export function systemsLeftOut(state: Pick<SetupState, 'systems'>): { id: ConnectableSystemId; reason: string }[] {
  const connected = connectedSystemIds(state);
  return CONNECTABLE_SYSTEM_IDS.flatMap((id) => {
    const reason = systemConnection(state, id)?.leftOutReason;
    return reason && !connected.includes(id) ? [{ id, reason }] : [];
  });
}

/** Catalogue systems this workspace has not connected and has no open case for: what "Connect another system" offers. */
export function systemsToConnectLater(state: Pick<SetupState, 'systems'>): ConnectableSystemId[] {
  const connected = connectedSystemIds(state);
  return CONNECTABLE_SYSTEM_IDS.filter((id) => !connected.includes(id));
}

/** Why `personId` may not connect `id` after stage 3 now, or null. */
export function lateConnectionRefusal(state: SetupState, personId: string, id: ConnectableSystemId): string | null {
  if (!state.running) return 'Only a new organisation connects systems here.';
  if (!state.systems.sentIds) return 'Connect it in the Systems stage, before it is sent.';
  if (!canAtAll({ id: personId }, 'integrations.manage').allowed || !setupHolds(state, personId, 'admin')) return 'Only the Admin connects a system.';
  if (connectedSystemIds(state).includes(id)) return `${connectableSystem(id).system.name} is connected.`;
  const open = lateConnectionFor(state, id);
  if (open) return `${open.id} is waiting for the ${roleName(open.approverRoleId)} to approve it.`;
  return null;
}

/** The simulated test of stage 3: '' when the system answers, else the plain reason. */
function simulatedTestReason(spec: ConnectableSystemSpec, form: SystemConnectionForm): string {
  const host = form.address.trim().replace(/^https:\/\//, '').split('/')[0];
  return form.address.trim() !== spec.example.address
    ? `Nothing answered at ${host}. Check the address with the team that runs ${spec.system.name}.`
    : form.account.trim() !== spec.example.account
      ? `${spec.system.name} answered, but does not know the ${spec.labels.account.toLowerCase()} "${form.account.trim()}".`
      : form.keyRef.trim() !== spec.example.keyRef
        ? `No key is held at ${form.keyRef.trim()} in the vault.`
        : '';
}

/** "Connect another system": tests the form as stage 3 does, then sends it to the system's approver. */
export function proposeLateConnection(
  state: SetupState,
  personId: string,
  id: ConnectableSystemId,
  form: SystemConnectionForm,
  access: SystemAccessLevel,
): SetupStep {
  const refusal = lateConnectionRefusal(state, personId, id);
  if (refusal) return refuse(refusal);
  const spec = connectableSystem(id);
  const firstError = Object.values(systemFormErrors(form))[0];
  if (firstError) return refuse(firstError);
  const reason = simulatedTestReason(spec, form);
  if (reason) return refuse(`Test failed: ${reason}`);
  const late = state.systems.late ?? [];
  const n = late.length;
  const iso = setupClockIso(state);
  const time = addMinutes('10:00', n * 5);
  const label = `${dayShort(iso)} · ${time}`;
  const approverRoleId = lateSystemApproverRoleId(id);
  const record: LateSystemConnection = {
    id: `SYS-${String(101 + n).padStart(4, '0')}`,
    systemId: id,
    form: { address: form.address.trim(), account: form.account.trim(), keyRef: form.keyRef.trim() },
    access,
    approverRoleId,
    raisedById: personId,
    raisedIso: `${iso}T${time}`,
    raisedLabel: label,
    status: 'waiting',
  };
  const accessLabel = (SYSTEM_ACCESS_LEVELS.find((a) => a.id === access)?.label ?? '').toLowerCase();
  return {
    ok: true,
    next: { ...state, systems: { ...state.systems, late: [...late, record] } },
    log: {
      event: `${spec.system.name} test passed. ${setupPersonWithRole(state, personId)} sent the ${spec.system.name} connection, ${accessLabel}, to the ${roleName(approverRoleId)} for approval (${record.id})`,
      timestamp: label,
    },
  };
}

/** Why `personId` may not decide late connection `caseId` now, or null. */
export function decideLateConnectionRefusal(state: SetupState, personId: string, caseId: string): string | null {
  const c = (state.systems.late ?? []).find((l) => l.id === caseId);
  if (!c) return 'No such connection request.';
  if (c.status !== 'waiting') return 'Decided.';
  if (!setupActsFor(state, personId, c.approverRoleId)) {
    const holder = setupRoleHolderIds(state, setupActingRoleId(state, c.approverRoleId))[0];
    return `Only the ${roleName(c.approverRoleId)}${holder ? `, ${personName(holder)},` : ''} approves the ${connectableSystem(c.systemId).system.name} connection.`;
  }
  return null;
}

/** The approver approves (the system is connected in this workspace) or declines with a reason. */
export function decideLateConnection(state: SetupState, personId: string, caseId: string, outcome: 'approved' | 'declined', reason = ''): SetupStep {
  const refusal = decideLateConnectionRefusal(state, personId, caseId);
  if (refusal) return refuse(refusal);
  if (outcome === 'declined' && !reason.trim()) return refuse('Give a reason for declining.');
  const late = state.systems.late ?? [];
  const c = late.find((l) => l.id === caseId)!;
  const time = addMinutes(c.raisedIso.slice(11, 16), 20);
  const label = `${dayShort(c.raisedIso)} · ${time}`;
  const decided: LateSystemConnection = { ...c, status: outcome, decidedById: personId, decidedLabel: label, reason: reason.trim() || undefined };
  let systems: SetupState['systems'] = { ...state.systems, late: late.map((l) => (l.id === caseId ? decided : l)) };
  if (outcome === 'approved') {
    systems = {
      ...systems,
      connections: { ...state.systems.connections, [c.systemId]: { form: { ...c.form }, test: { ok: true, reason: 'Answered, read only.', at: time }, access: c.access, leftOutReason: null } },
    };
  }
  const name = connectableSystem(c.systemId).system.name;
  return {
    ok: true,
    next: { ...state, systems },
    log: {
      event:
        outcome === 'approved'
          ? `${name} connection approved by ${setupPersonWithRole(state, personId)} (${c.id}). ${name} is connected; nothing is written to it`
          : `${name} connection declined by ${setupPersonWithRole(state, personId)} (${c.id}). Reason: ${reason.trim()}`,
      timestamp: label,
    },
  };
}

/** "Odoo ERP, read only" for each system sent for approval. */
export function sentSystemLines(state: Pick<SetupState, 'systems'>): string[] {
  return (state.systems.sentIds ?? []).map((id) => {
    const access = systemConnection(state, id)?.access ?? 'read-only';
    return `${connectableSystem(id).system.name}, ${(SYSTEM_ACCESS_LEVELS.find((a) => a.id === access)?.label ?? '').toLowerCase()}`;
  });
}

/** "Odoo ERP, read only" lines for the connected systems, and the left-out ones with their reason. */
export function systemsSummary(state: Pick<SetupState, 'systems'>): { connected: string[]; leftOut: string[] } {
  const connected = connectedSystemIds(state).map((id) => {
    const access = systemConnection(state, id)?.access ?? 'read-only';
    return `${connectableSystem(id).system.name}, ${(SYSTEM_ACCESS_LEVELS.find((a) => a.id === access)?.label ?? '').toLowerCase()}`;
  });
  const leftOut = CONNECTABLE_SYSTEM_IDS.flatMap((id) => {
    const reason = systemConnection(state, id)?.leftOutReason;
    return reason ? [`${connectableSystem(id).system.name} not connected. Reason: ${reason}`] : [];
  });
  return { connected, leftOut };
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
  /** SC-34: the connected system the check compares with the ERP; the ERP alone when absent. */
  systemId?: ConnectableSystemId;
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
  {
    id: 'intake-no-po',
    label: 'Invoices in intake with no purchase order number',
    count: 12,
    total: SETUP_ERP_SEEDED_COUNTS.bills,
    why: 'Cannot be matched to an order and a receipt',
    ownerRoleId: 'ap-lead',
    systemId: 'invoice-intake',
  },
  {
    id: 'customs-no-po',
    label: 'Customs entries with no matching purchase order',
    count: 3,
    total: 41,
    why: 'Duty paid cannot be added to the landed cost',
    ownerRoleId: 'trade-compliance-lead',
    systemId: 'customs-broker-feed',
  },
];

/* ---------- SC-34: the Admin runs the data check, fixes or accepts each gap, sends the report ---------- */

/** The checks that apply: the ERP's own, and those of each connected system. */
export function dataChecksFor(state: Pick<SetupState, 'systems'>): DataCheckRow[] {
  const connected = connectedSystemIds(state);
  return SETUP_DATA_CHECKS.filter((r) => !r.systemId || connected.includes(r.systemId));
}

/** The count the last run found: 0 once the owner fixed it in the ERP. */
export function dataGapCount(state: Pick<SetupState, 'data'>, row: DataCheckRow): number {
  return (state.data.fixed ?? []).includes(row.id) ? 0 : row.count;
}

/** Gaps still open after the last run and not accepted. */
export function openDataGaps(state: Pick<SetupState, 'systems' | 'data'>): DataCheckRow[] {
  const accepted = state.data.accepted ?? {};
  return dataChecksFor(state).filter((r) => dataGapCount(state, r) > 0 && !accepted[r.id]);
}

const DATA_START_TIME = '08:30';
export function dataTime(state: Pick<SetupState, 'data'>): string {
  return addMinutes(DATA_START_TIME, state.data.clock ?? 0);
}
function dataTick(state: SetupState): { data: SetupState['data']; time: string } {
  const clock = (state.data.clock ?? 0) + 1;
  return { data: { ...state.data, clock }, time: addMinutes(DATA_START_TIME, clock) };
}

function dataEditRefusal(state: SetupState, personId: string): string | null {
  if (state.stage !== SETUP_STAGES.findIndex((s) => s.id === 'data-in-step')) return 'Data in step is not the current stage.';
  if (state.data.reportSentAt) return 'The report is sent.';
  if (!canAtAll({ id: personId }, 'integrations.manage').allowed) return 'Only the Admin runs the data check.';
  return null;
}

/** Runs the check on the connected systems. Fixes asked for since the last run are found fixed. */
export function runDataCheck(state: SetupState, personId: string): SetupStep {
  const refusal = dataEditRefusal(state, personId);
  if (refusal) return refuse(refusal);
  const { data, time } = dataTick(state);
  const runs = (state.data.check?.runs ?? 0) + 1;
  const fixed = [...(state.data.fixRequested ?? [])];
  const next: SetupState = { ...state, data: { ...data, check: { runs, at: `${DATA_LOG_DAY.replace(/^\w+ /, '')}, ${time}` }, fixed } };
  const rows = dataChecksFor(next);
  const open = rows.filter((r) => dataGapCount(next, r) > 0);
  return {
    ok: true,
    next,
    log: {
      event: `Data check run ${runs} on ${joinAnd(connectedSystemIds(next).map((id) => connectableSystem(id).system.name))}: ${open.length} of ${rows.length} checks show gaps${fixed.length ? `, ${fixed.length} fixed in the ERP` : ''}`,
      timestamp: `${DATA_LOG_DAY} · ${time}`,
    },
  };
}

/** "Fix in the ERP": the list goes to the owner of the records. The next run finds it fixed. */
export function requestDataFix(state: SetupState, personId: string, rowId: string): SetupStep {
  const refusal = dataEditRefusal(state, personId);
  if (refusal) return refuse(refusal);
  const row = dataChecksFor(state).find((r) => r.id === rowId);
  if (!row || !state.data.check) return refuse('Run the check first.');
  if ((state.data.fixRequested ?? []).includes(rowId)) return refuse('The list is already with its owner.');
  const { data, time } = dataTick(state);
  const accepted = { ...(state.data.accepted ?? {}) };
  delete accepted[rowId];
  return {
    ok: true,
    next: { ...state, data: { ...data, fixRequested: [...(state.data.fixRequested ?? []), rowId], accepted } },
    log: {
      event: `${row.label}: list sent to ${deciderWords(state, row.ownerRoleId)} to fix in ${SETUP_SYSTEMS[0].name}`,
      timestamp: `${DATA_LOG_DAY} · ${time}`,
    },
  };
}

/** "Accept for now", with a reason. It shows on the go-live checks as accepted, not fixed. */
export function acceptDataGap(state: SetupState, personId: string, rowId: string, reason: string): SetupStep {
  const refusal = dataEditRefusal(state, personId);
  if (refusal) return refuse(refusal);
  const row = dataChecksFor(state).find((r) => r.id === rowId);
  if (!row || !state.data.check) return refuse('Run the check first.');
  if (dataGapCount(state, row) === 0) return refuse('This gap is fixed.');
  if (!reason.trim()) return refuse('Give a reason for accepting the gap.');
  const { data, time } = dataTick(state);
  return {
    ok: true,
    next: { ...state, data: { ...data, accepted: { ...(state.data.accepted ?? {}), [rowId]: { reason: reason.trim(), byId: personId } } } },
    log: { event: `${row.label} (${row.count}) accepted for now. Reason: ${reason.trim()}`, timestamp: `${DATA_LOG_DAY} · ${time}` },
  };
}

export function sendDataReportRefusal(state: SetupState, personId: string): string | null {
  const refusal = dataEditRefusal(state, personId);
  if (refusal) return refusal;
  if (!state.data.check) return 'Run the data check first.';
  const waiting = (state.data.fixRequested ?? []).filter((id) => !(state.data.fixed ?? []).includes(id));
  if (waiting.length) return 'Run the check again to see the fixes.';
  const open = openDataGaps(state);
  if (open.length) return `Fix or accept every gap first: ${open.length} still open.`;
  return null;
}

/** "Send the report": DAT-0001 goes to the Controller's Inbox, listing what was fixed and accepted. */
export function sendDataReport(state: SetupState, personId: string): SetupStep {
  const refusal = sendDataReportRefusal(state, personId);
  if (refusal) return refuse(refusal);
  const { data, time } = dataTick(state);
  const rows = dataChecksFor(state);
  const fixed = rows.filter((r) => dataGapCount(state, r) === 0).length;
  const accepted = Object.keys(state.data.accepted ?? {}).length;
  return {
    ok: true,
    next: { ...state, data: { ...data, reportSentAt: `${DATA_LOG_DAY.replace(/^\w+ /, '')}, ${time}` } },
    log: { event: `Data report sent for approval: ${fixed} fixed in the ERP, ${accepted} accepted for now`, timestamp: `${DATA_LOG_DAY} · ${time}` },
  };
}

/** The tour's reason for accepting a gap (fictional). */
export const DATA_GAP_REASON_SUGGESTION = 'Fixed in the ERP before the first month-end; the owner tracks it.';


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
  if (state.data.reportSentAt === null) return 'The Admin has not sent the data report yet.';
  if (!setupActsFor(state, personId, SNAPSHOT_AGREER_ROLE_ID)) {
    const holder = setupRoleHolderIds(state, setupActingRoleId(state, SNAPSHOT_AGREER_ROLE_ID))[0];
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
      event: `${setupPersonWithRole(state, personId)} agreed the opening snapshot: ${figures}. Data in step stage approved${routedUpLogNote(state, 'controller', personId)}`,
      timestamp: `${DATA_LOG_DAY} · ${addMinutes(dataTime(state), 20)}`,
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
  'draft-po-confirmation': 'Draft purchase order confirmation',
  'agent-incident': 'Digital employee incident',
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

/* ---------- Policy draft: the Admin's edits before the policy is sent ---------- */

export type PolicyRowStatus = 'suggested' | 'confirmed' | 'edited';

export interface PolicyRowValues {
  /** The amount above which a person decides; null where the decision is not by amount. */
  limit: number | null;
  hoursAllowed: number;
}

export interface PolicyDraftRow extends PolicyRowValues {
  status: PolicyRowStatus;
}

export type PolicyDraft = Partial<Record<CaseType, PolicyDraftRow>>;

/** Time limits the routing table allows, in hours. */
export const POLICY_TIME_LIMIT_CHOICES: readonly number[] = [4, 8, 24, 48, 72];

/** The deciding role of a policy row: a person's role, or for owner-decided rows the owner rule from the access data. */
function policyDecidingRoleId(r: AuthorityRow): RoleId | null {
  if (r.decidingRoleId === 'digital-employee') return null;
  if (r.decidingRoleId === 'owner-of-role-concerned') return ROLES_BY_ID.controller.id;
  return r.decidingRoleId;
}

/**
 * The amount band the Admin may move, whole dollars: from 0 up to where the next band a person decides starts.
 * A top band with no upper end (the buyer cap) may move up to twice its start. Null when the decision is not by
 * amount, or when a person decides every case at any amount ("always needs a person").
 */
export function policyLimitBounds(caseType: CaseType): { min: number; max: number } | null {
  if (caseType === 'invoice-match-exception' || caseType === 'agent-incident') return null;
  const rows = personAuthorityRows(caseType);
  if (rows.length === 0) return null;
  const [first, next] = rows;
  if (!next && first.min === 0 && first.max === null) return null;
  const max = next ? next.min - 1 : (first.max ?? first.min * 2);
  return { min: 0, max };
}

/** The allowed range as words, shown under the amount input: "Allowed: $0 to $24,999, whole dollars". */
export function policyLimitRangeText(caseType: CaseType): string | null {
  const b = policyLimitBounds(caseType);
  return b ? `Allowed: ${money(b.min)} to ${money(b.max)}, whole dollars` : null;
}

/** The suggested values for a row, from the authority and routing tables. */
export function suggestedPolicyValues(caseType: CaseType): PolicyRowValues {
  const first = personAuthorityRows(caseType)[0];
  const routing = ROUTING_ROWS.find((r) => r.caseType === caseType);
  return {
    limit: policyLimitBounds(caseType) && first ? first.min : null,
    hoursAllowed: routing?.timeLimitHours ?? DEFAULT_TIME_LIMIT_HOURS,
  };
}

/** The values a row carries now: the Admin's draft where there is one, else the suggestion. */
export function policyRowValues(state: Pick<SetupState, 'policy'> | null, caseType: CaseType): PolicyRowValues {
  const d = state?.policy.draft?.[caseType];
  return d ? { limit: d.limit, hoursAllowed: d.hoursAllowed } : suggestedPolicyValues(caseType);
}

/** The case types the policy covers, in table order. */
export function policyCaseTypes(): CaseType[] {
  return ROUTING_ROWS.filter((r) => !POLICY_EXCLUDED.includes(r.caseType)).map((r) => r.caseType);
}

/** Rows the Admin has not confirmed or edited yet. */
export function suggestedPolicyRowCount(state: SetupState): number {
  const draft = state.policy.draft;
  if (!draft) return policyCaseTypes().length;
  return policyCaseTypes().filter((c) => draft[c]?.status !== 'confirmed' && draft[c]?.status !== 'edited').length;
}

/** Rows whose values the Admin changed from the suggestion. */
export function editedPolicyRows(state: Pick<SetupState, 'policy'>): CaseType[] {
  const draft = state.policy.draft;
  if (!draft) return [];
  return policyCaseTypes().filter((c) => {
    const d = draft[c];
    const s = suggestedPolicyValues(c);
    return d && (d.limit !== s.limit || d.hoursAllowed !== s.hoursAllowed);
  });
}

function draftRefusal(state: SetupState, personId: string): string | null {
  if (state.policy.loadedById) return 'Policy version 1 is sent; a change is a new version.';
  if (!setupHolds(state, personId, POLICY_CHAIN.loads)) return `Only an ${roleName(POLICY_CHAIN.loads)} prepares the approval policy.`;
  return null;
}

/** The Admin starts from the suggested policy: every row filled from the ERP and the authority table, marked suggested. */
export function startSuggestedPolicy(state: SetupState, personId: string): SetupStep {
  const refusal = draftRefusal(state, personId) ?? (state.policy.draft ? 'The suggested policy is already started.' : null);
  if (refusal) return refuse(refusal);
  const draft: PolicyDraft = {};
  for (const c of policyCaseTypes()) draft[c] = { ...suggestedPolicyValues(c), status: 'suggested' };
  return {
    ok: true,
    next: { ...state, policy: { ...state.policy, draft } },
    log: { event: `Approval policy version 1 started from the suggested policy: ${policyCaseTypes().length} rows to confirm or edit`, timestamp: `${POLICY_LOG_DAY} · 09:05` },
  };
}

/** Why a row's values are not allowed, or null. */
export function policyValuesRefusal(caseType: CaseType, values: PolicyRowValues): string | null {
  const bounds = policyLimitBounds(caseType);
  if (!POLICY_TIME_LIMIT_CHOICES.includes(values.hoursAllowed)) return 'Choose a time limit from the list.';
  if (!bounds) return values.limit === null ? null : 'This decision is not by amount.';
  if (values.limit === null || !Number.isFinite(values.limit)) return `Enter an amount from ${money(bounds.min)} to ${money(bounds.max)}.`;
  if (!Number.isInteger(values.limit)) return 'Enter whole dollars, without cents.';
  if (values.limit < bounds.min || values.limit > bounds.max)
    return `${money(values.limit)} is outside the allowed range. Enter an amount from ${money(bounds.min)} to ${money(bounds.max)}.`;
  return null;
}

/** The Admin edits one row (amount limit and time limit) or confirms it as suggested. */
export function setPolicyRow(state: SetupState, personId: string, caseType: CaseType, values: PolicyRowValues | 'confirm'): SetupStep {
  const refusal = draftRefusal(state, personId) ?? (state.policy.draft?.[caseType] ? null : 'Start from the suggested policy first.');
  if (refusal) return refuse(refusal);
  const current = state.policy.draft![caseType]!;
  const v = values === 'confirm' ? { limit: current.limit, hoursAllowed: current.hoursAllowed } : values;
  const bad = policyValuesRefusal(caseType, v);
  if (bad) return refuse(bad);
  const s = suggestedPolicyValues(caseType);
  const changed = v.limit !== s.limit || v.hoursAllowed !== s.hoursAllowed;
  const row: PolicyDraftRow = { ...v, status: changed ? 'edited' : 'confirmed' };
  const kind = POLICY_KIND_LABELS[caseType] ?? caseType;
  return {
    ok: true,
    next: { ...state, policy: { ...state.policy, draft: { ...state.policy.draft, [caseType]: row } } },
    log: {
      event: changed
        ? `Policy row edited: ${kind}, ${v.limit === null ? 'any amount' : `above ${money(v.limit)}`}, time limit ${v.hoursAllowed}h`
        : `Policy row confirmed as suggested: ${kind}`,
      timestamp: `${POLICY_LOG_DAY} · 09:10`,
    },
  };
}

/** The Admin confirms every row still marked suggested, as it stands. */
export function confirmSuggestedPolicyRows(state: SetupState, personId: string): SetupStep {
  let next = state;
  for (const c of policyCaseTypes()) {
    const d = next.policy.draft?.[c];
    if (d && d.status === 'suggested') {
      const step = setPolicyRow(next, personId, c, 'confirm');
      if (!step.ok) return step;
      next = step.next;
    }
  }
  if (next === state) return refuse('No row is waiting to be confirmed.');
  return { ok: true, next, log: { event: 'Remaining suggested policy rows confirmed as suggested', timestamp: `${POLICY_LOG_DAY} · 09:15` } };
}

/** "Above $25,000" with the policy's values. */
function limitText(caseType: CaseType, limit: number | null): string {
  if (caseType === 'invoice-match-exception') return `Any difference not ${S2P_STORY.tolerance}`;
  return limit && limit > 0 ? `Above ${money(limit)}` : 'Any amount';
}

/** One line per edited row, for the request RUL-0001 and the go-live check: "Supplier claim: above $5,000, 48h". */
export function policyEditLines(state: Pick<SetupState, 'policy'>): string[] {
  return editedPolicyRows(state).map((c) => {
    const v = policyRowValues(state, c);
    return `${POLICY_KIND_LABELS[c] ?? c}: ${limitText(c, v.limit).toLowerCase()}, ${v.hoursAllowed}h`;
  });
}

/** The amount at which a case of this type goes to a person, as the approved policy sets it (the authority table outside set-up). */
export function policyLimitFor(state: Pick<SetupState, 'policy'> | null, caseType: CaseType): number | null {
  return policyRowValues(state, caseType).limit;
}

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
  /** Second approver, from the authority table ("None"). */
  secondApprover: string;
  limit: number | null;
  hoursAllowed: number;
  /** In the Admin's draft: suggested, confirmed or edited; null before the draft starts. */
  status: PolicyRowStatus | null;
}

/** One line without a band when every band gives the same answer. */
function collapseSame(lines: PolicyLine[]): PolicyLine[] {
  return lines.length > 1 && lines.every((l) => l.text === lines[0].text) ? [{ ...lines[0], band: null }] : lines;
}

/** Policy version 1, one row per kind of decision, read from the authority and routing tables. */
export function approvalPolicyRows(state: Pick<SetupState, 'policy'> | null = null): PolicyRow[] {
  return ROUTING_ROWS.filter((r) => !POLICY_EXCLUDED.includes(r.caseType)).map((routing) => {
    const caseType = routing.caseType;
    const authority = AUTHORITY_ROWS.filter((r) => r.caseType === caseType && !r.noCaseRaised && r.decidingRoleId !== 'digital-employee').sort((a, b) => a.min - b.min);
    const personRows = personAuthorityRows(caseType);
    // A row decided by the owner of the role concerned (a digital employee incident) names the role the owner rule gives.
    // A row decided by the owner of the role concerned (a digital employee incident) is read through the owner rule.
    const rows = (personRows.length > 0 ? personRows : authority).filter((r) => policyDecidingRoleId(r) !== null);
    const deciderOf = (r: AuthorityRow): RoleId => policyDecidingRoleId(r) ?? 'controller';
    const split = rows.length > 1;
    const erp = SETUP_ERP_APPROVALS[caseType];
    const values = policyRowValues(state, caseType);
    const policy = limitText(caseType, values.limit);
    const firstSecond = rows.find((r) => r.secondApproverRoleId);
    // Every band in the row reads from the saved limit: the first band starts at it.
    const bandOf = (r: AuthorityRow): string | null =>
      split ? policyBandLabel(r === rows[0] && values.limit !== null ? { min: values.limit, max: r.max } : r) : null;
    return {
      secondApprover: firstSecond?.secondApproverRoleId
        ? `${roleName(firstSecond.secondApproverRoleId)}${firstSecond.secondApproverWhen === 'always' ? '' : ', in some cases'}`
        : 'None',
      limit: values.limit,
      hoursAllowed: values.hoursAllowed,
      status: state?.policy.draft?.[caseType]?.status ?? null,
      caseType,
      kind: POLICY_KIND_LABELS[caseType] ?? caseType,
      erpToday: erp?.erpToday ?? 'No rule',
      policy,
      differs: erp?.differs ?? false,
      reason: erp?.differs ? (erp.reason ?? null) : null,
      whoDecides: rows.map((r) => {
        if (r.decidingRoleId === 'owner-of-role-concerned') return { band: null, text: 'Owner of the role the digital employee holds', note: r.note ?? null };
        const decider = roleName(deciderOf(r));
        const second =
          r.secondApproverRoleId && r.secondApproverWhen === 'always' ? `, then ${roleName(r.secondApproverRoleId)} as second approver` : '';
        const note = r.note && !r.note.startsWith(decider) ? r.note : null;
        return { band: bandOf(r), text: `${decider}${second}`, note };
      }),
      ifNoAnswer: collapseSame(
        rows.map((r) => {
          if (r.decidingRoleId === 'owner-of-role-concerned') return { band: null, text: 'The role above the owner', note: null };
          const above = ROLES_BY_ID[deciderOf(r)].roleAboveId;
          return { band: bandOf(r), text: above ? roleName(above) : 'No role above', note: null };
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
export function routingTableRows(state: Pick<SetupState, 'policy'> | null = null): RoutingTableRow[] {
  return ROUTING_ROWS.filter((r) => !POLICY_EXCLUDED.includes(r.caseType)).map((r) => {
    const deciders = [...new Set(personAuthorityRows(r.caseType).map((a) => roleName(a.decidingRoleId)))];
    const outcomes = r.outcomes.map((o) => OUTCOME_WORDS[o]).join(', ');
    return {
      caseType: r.caseType,
      kind: POLICY_KIND_LABELS[r.caseType] ?? r.caseType,
      decidingRoles: joinAnd(deciders),
      scopeFrom: r.scopeFrom === 'category' ? 'Category of the case' : 'Stage and entity',
      informed: r.informedRoleIds.length > 0 ? joinAnd(r.informedRoleIds.map(roleName)) : 'Nobody',
      timeLimit: `${policyRowValues(state, r.caseType).hoursAllowed}h`,
      outcomes: outcomes.charAt(0).toUpperCase() + outcomes.slice(1),
    };
  });
}

/** "7 of 11 rows" differ from the ERP. */
export function policyDifferenceCount(state: Pick<SetupState, 'policy'> | null = null): { differs: number; total: number } {
  const rows = approvalPolicyRows(state);
  return { differs: rows.filter((r) => r.differs).length, total: rows.length };
}

/* Approval chain: Admin loads, Controller reviews (a case for the CFO), CFO approves. */

function chainRefusal(state: SetupState, personId: string, roleId: RoleId, verb: string): string | null {
  if (setupActsFor(state, personId, roleId)) return null;
  const acting = setupActingRoleId(state, roleId);
  const holder = setupRoleHolderIds(state, acting)[0];
  return `Only the ${roleName(acting)}${holder ? `, ${personName(holder)},` : ''} ${verb} the approval policy.`;
}

/** Why `personId` may not load the policy now, or null. */
export function loadPolicyRefusal(state: SetupState, personId: string): string | null {
  if (state.policy.loadedById) return 'Policy version 1 is loaded.';
  if (!setupHolds(state, personId, POLICY_CHAIN.loads)) return `Only an ${roleName(POLICY_CHAIN.loads)} loads the approval policy.`;
  if (!state.policy.draft) return 'Start from the suggested policy first.';
  const left = suggestedPolicyRowCount(state);
  if (left > 0) return `${left} ${left === 1 ? 'row is' : 'rows are'} still suggested: confirm or edit each before sending.`;
  return null;
}

/**
 * Why `personId` may not send the policy for review now, or null. `unsaved` are the rows whose
 * inputs hold a change that is not saved: sending is refused while any is, and the sentence names
 * each, ahead of any other reason, so the person sees which row to save.
 */
export function policySendRefusal(state: SetupState, personId: string, unsaved: readonly CaseType[] = []): string | null {
  const kinds = state.policy.draft && !state.policy.loadedById
    ? approvalPolicyRows(state).filter((r) => unsaved.includes(r.caseType)).map((r) => r.kind)
    : [];
  if (kinds.length > 0 && setupHolds(state, personId, POLICY_CHAIN.loads)) {
    return `${kinds.join(', ')}: ${kinds.length === 1 ? 'a change is' : 'changes are'} not saved. Save ${kinds.length === 1 ? 'it' : 'each'}, or put back the saved value, before sending for review.`;
  }
  return loadPolicyRefusal(state, personId);
}

/** The Admin loads policy version 1, pre-filled from the ERP's approval set-up. Refused while a row has an unsaved change. */
export function loadPolicy(state: SetupState, personId: string, unsaved: readonly CaseType[] = []): SetupStep {
  const refusal = policySendRefusal(state, personId, unsaved);
  if (refusal) return refuse(refusal);
  const { differs, total } = policyDifferenceCount(state);
  const edited = editedPolicyRows(state).length;
  return {
    ok: true,
    next: { ...state, policy: { ...state.policy, loadedById: personId } },
    log: {
      event: `Approval policy version 1 sent for review: ${total} rows, ${edited} edited by the Admin, ${differs} differ from the ERP, each with a reason`,
      timestamp: `${POLICY_LOG_DAY} · 09:20`,
    },
  };
}

/** Kiran 14.7: why stage 5 stops, and what the first administrator does next. */
export interface PolicyChainBlock {
  /** The role to fill (the Controller when nobody holds it). */
  roleId: RoleId;
  /** "Policy needs a reviewer and a different approver. Nobody holds Controller." */
  line: string;
  /** What to do next, naming the request that fills the role. */
  next: string;
}

/**
 * Kiran 14.7 (R7): the approval policy is reviewed by one person and approved by another. route()
 * reads the review and the approval as one two-step decision; when both steps resolve to the same
 * person (nobody holds Controller, so the review would go to the CFO who approves) the stage stops
 * and names the role to fill. Null when the chain has two different people, or before roles exist.
 */
export function policyChainBlock(state: SetupState): PolicyChainBlock | null {
  if (!state.running || state.stage < OWNERS_NAMED_IN_STAGE || state.policy.approvedById) return null;
  const heldBy = setupHeldBy(state);
  const routed = route({
    caseType: SETUP_POLICY_CASE_TYPE,
    stage: 'need',
    entity: NORVIK_US,
    raisedAt: '2026-06-05T09:20',
    raisedBy: { kind: 'person', id: SETUP_BOOTSTRAP.firstAdminId },
    raiserRoleIds: [POLICY_CHAIN.loads],
    concernsRoleId: POLICY_CHAIN.reviews,
    reviewRoleId: POLICY_CHAIN.reviews,
    heldRoleIds: ROLES.filter((r) => (heldBy[r.id]?.length ?? 0) > 0).map((r) => r.id),
    heldBy,
  });
  const block = routed.twoStepBlock;
  if (!block) return null;
  return {
    roleId: block.roleId,
    line: `Policy needs a reviewer and a different approver. ${block.line}`,
    next: `Give the ${roleName(block.roleId)} role a holder: propose one by hand from the request REQ-GAP-${block.roleId} in ${personName(SETUP_BOOTSTRAP.firstAdminId)}'s Inbox. The owner of the role approves, and the review then goes to the new holder.`,
  };
}

/** The case type the policy's review and approval are routed as (a configuration change). */
const SETUP_POLICY_CASE_TYPE: CaseType = 'config-change';

/** Why `personId` may not review the policy now, or null. */
export function reviewPolicyRefusal(state: SetupState, personId: string): string | null {
  if (!state.policy.loadedById) return 'The policy is reviewed once it is loaded.';
  if (state.policy.reviewedById) return 'The policy is reviewed.';
  const block = policyChainBlock(state);
  if (block) return `${block.line} ${block.next}`;
  return chainRefusal(state, personId, POLICY_CHAIN.reviews, 'reviews');
}

/** The Controller reviews policy version 1, which sends it to the CFO as a case. */
export function reviewPolicy(state: SetupState, personId: string): SetupStep {
  const refusal = reviewPolicyRefusal(state, personId);
  if (refusal) return refuse(refusal);
  return {
    ok: true,
    next: { ...state, policy: { ...state.policy, reviewedById: personId } },
    log: {
      event: `Approval policy version 1 reviewed by ${setupPersonWithRole(state, personId)} and sent to ${deciderWords(state, POLICY_CHAIN.approves)} for approval${routedUpLogNote(state, POLICY_CHAIN.reviews, personId)}`,
      timestamp: `${POLICY_LOG_DAY} · 15:10`,
    },
  };
}

/** Why `personId` may not approve the policy now, or null. The person who loaded it never approves it. */
export function approvePolicyRefusal(state: SetupState, personId: string): string | null {
  if (state.policy.approvedById) return 'Policy version 1 is approved.';
  if (!state.policy.reviewedById) return 'The policy is approved once the Controller has reviewed it.';
  if (state.policy.loadedById === personId) return 'The person who loaded the policy cannot approve it.';
  // Kiran 14.7 (R7): the second step is never taken by the person who took the first.
  if (state.policy.reviewedById === personId) return 'The person who reviewed the policy cannot approve it.';
  return chainRefusal(state, personId, POLICY_CHAIN.approves, 'approves');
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
      // QA: the set-up decision reads like every decision: choice, person, role, case and what follows.
      event: `${setupPersonWithRole(state, personId)} approved approval policy version 1 on ${SETUP_POLICY_REQUEST.id}. Outcome: Version 1 is in force from go-live. Process and policy stage approved.`,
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
  return entry ? entry.runsUnderRoleId : null;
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
  /** The digital employee the flow names at this step and the role it runs under. Its state is the workspace's: `workspaceEmployeeState()`. */
  digitalEmployee: { name: string; roleId: RoleId | null } | null;
}

/** "Duplicate invoice" to "duplicate invoice"; an acronym ("AP clerk") keeps its capitals. */
function lowerFirst(text: string): string {
  if (/^[A-Z]{2}/.test(text)) return text;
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
    digitalEmployee: deName ? { name: deName, roleId: deRoleId } : null,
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
  digitalEmployees: { name: string; roleId: RoleId | null }[];
  steps: RoleMapStep[];
}

const unique = <T,>(items: T[]) => [...new Set(items)];

export function roleMapStage(stage: S2PStage): RoleMapStage {
  const steps = stage.steps.map(roleMapStep);
  // A step where the role that performs it is the one deciding (1.3 Approve the spend) is decision work, not "does the work".
  const isOwnDecision = (s: RoleMapStep) => s.decisions.length > 0 && s.decisions.every((d) => d.roleId === s.workRoleId);
  // K12: roles whose work in this stage no step names (the AP clerk in Invoice) come from the access data.
  const accessStage = ALL_S2P_STAGES[stage.index - 1];
  const supportRoleIds = ROLES.filter((r) => accessStage && r.supportsStages?.includes(accessStage)).map((r) => r.id);
  const workRoleIds = unique([
    ...steps.filter((s) => !isOwnDecision(s)).map((s) => s.workRoleId).filter((id): id is RoleId => id !== null),
    ...supportRoleIds,
  ]);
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
export function isRoleGap(state: SetupState, roleId: RoleId): boolean {
  if (!state.running) return roleHolderIds(roleId).length === 0;
  return setupRoleHolders(state, roleId).length === 0;
}

/** Roles in the role map that nobody holds, in map order. */
export function roleMapGaps(state: SetupState): RoleId[] {
  if (state.running) return setupRoleGaps(state).map((g) => g.roleId);
  return unique(roleMapStages().flatMap((s) => s.roleIds)).filter((id) => isRoleGap(state, id));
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

/** The stage that goes live first, highlighted on the role map (orm): Invoice. */
export const SETUP_FIRST_LIVE_STAGE_NAME = S2P_STAGES[4].name;

/** The request the approval policy travels in, from the Admin to the CFO (o5). */
export const SETUP_POLICY_REQUEST = {
  id: 'RUL-0001',
  kind: 'Rule change',
  title: 'Approve policy version 1 and the role map',
} as const;

/* ---------- Stage 6: People (K16, Kiran 9.5; Iris EO-01 and s6) ---------- */

/*
 * Nothing is populated. Each role has a proposal: the people stage 2's groups and mapping give it,
 * changed by the first administrator (a person moved to another role, people proposed by hand for
 * a role no group gives, a different scope source after a request came back). The Admin sends it;
 * the owner of the role edits it (leave out with a reason, scope, cover, an exception with a
 * reason), then approves it or sends it back with a reason. Nobody has access before the owner
 * approves, and every difference from the proposal is written to the log.
 *
 * Every approval is one function per request (`decideAccessRequest`, `editAccessRequest`,
 * `reportWrongAssignment`), so a case page in the Inbox can call the same functions later.
 */

export const PEOPLE_LOG_DAY = 'Mon 8 Jun';
/** Hours left on a set-up request when it is opened in the tour, before it goes to the role above. */
export const SETUP_REQUEST_HOURS_LEFT = DEFAULT_TIME_LIMIT_HOURS - 1;

/** The legal entities a role owner can give a person in Norvik's set-up (the directory's companyName values). */
export const SETUP_ENTITIES: readonly string[] = [NORVIK_US, NORVIK_DE];
/** Purchasing categories a scope can name (extensionAttribute3). */
export const SETUP_CATEGORIES: readonly string[] = PURCHASING_CATEGORIES;

/** A person moved by the first administrator from one role's proposal to another's. */
export interface PersonMove {
  key: string;
  fromRoleId: RoleId;
  toRoleId: RoleId;
  byId: string;
}

/** The owner's changes to a request, held on the request until it is decided. */
export interface OwnerEdits {
  /** Left out by the owner, by key, with the reason. */
  leftOut: Record<string, string>;
  /** Scope changed by the owner, by key. */
  scopes: Record<string, Scope>;
  /** Marked as cover. */
  cover: string[];
  /** Added as an exception: in a kept group, not proposed. By key, with the reason. */
  added: Record<string, string>;
}

export const NO_OWNER_EDITS: OwnerEdits = { leftOut: {}, scopes: {}, cover: [], added: {} };

/** Where a proposed person came from. */
export type ProposalOrigin = 'group' | 'iam' | 'move' | 'by-hand' | 'exception';

/** One person in a role's proposal (or added by the owner), with the scope proposed. */
export interface ProposedPerson {
  key: string;
  personId: string | null;
  name: string;
  jobTitle: string;
  roleId: RoleId;
  /** Kept groups that give the role ([] for a move, by hand, an exception or the IAM path). */
  groupIds: string[];
  origin: ProposalOrigin;
  movedFromRoleId?: RoleId;
  /** Who moved or proposed the person by hand, or the owner who added the exception. */
  addedById?: string;
  /** The owner's reason for an exception. */
  addedReason?: string;
  scope: Scope;
  /** Held under stage 2's time-limited conflict exception. */
  conflictException: boolean;
}

/** A row of a request as the owner sees it: the proposal with the owner's edits applied. */
export interface RequestRow extends ProposedPerson {
  included: boolean;
  leftOutReason: string | null;
  /** The scope before the owner changed it, when changed. */
  proposedScope: Scope;
  scopeChanged: boolean;
  cover: boolean;
}

/** A person who holds a role once its owner approved: what every later stage reads. */
export interface ApprovedHolder extends SetupHolder {
  scope: Scope;
  cover: boolean;
  origin: ProposalOrigin;
}

export interface AccessRequestState {
  /** ACC-0001 onwards, given when the request is first sent. */
  id: string;
  status: 'waiting' | 'approved' | 'sent-back';
  /** The Admin who sent it last. */
  sentById: string;
  /** "Mon 8 Jun, 09:00". */
  askedAt: string;
  /** 1 on the first send, +1 each time it is proposed again. */
  round: number;
  edits: OwnerEdits;
  /** The owner's reason for sending it back. */
  reason: string;
  decidedById: string | null;
  decidedAt: string | null;
  /** Each time it was sent back, with the owner's own words. */
  history: { round: number; byId: string; reason: string }[];
  /** Fixed when approved. */
  holders: ApprovedHolder[];
  /** Differences from the proposal, fixed when approved. */
  changes: string[];
  reminders: number;
  /** Path B: assignments the owner reported as wrong to the IAM tool. */
  wrongAssignments: { key: string; reason: string; byId: string }[];
  /** QA: why an approved request was reopened to its owner ("Johanna Berg moved back to Buyer"). */
  reopenedReason?: string | null;
}

export interface SetupPeopleState {
  requests: Partial<Record<RoleId, AccessRequestState>>;
  moves: PersonMove[];
  /** People proposed by hand by the Admin, by role (roles no group gives). */
  byHand: Partial<Record<RoleId, string[]>>;
  /** Scope source changed by the Admin for a role, after the mapping. */
  scopeFrom: Partial<Record<RoleId, ScopeFrom>>;
  /** QA: people the Admin took out of a role's open request, by role. Left out until the first. */
  removed?: Partial<Record<RoleId, string[]>>;
  /** Logged actions so far: spaces the log times of the stage. */
  seq: number;
}

export function freshPeopleState(): SetupPeopleState {
  return { requests: {}, moves: [], byHand: {}, scopeFrom: {}, seq: 0 };
}

/** A set-up change with no log line of its own (a draft edit); the decision that follows is logged. */
export type SetupChange = { ok: true; next: SetupState } | { ok: false; reason: string };

/** A person in a kept group, as stage 2 read them. `personId` is set when they are a console persona. */
export type DirectoryMember = SetupHolder;

const peopleTime = (state: SetupState, extra = 0) => `${PEOPLE_LOG_DAY} · ${addMinutes('09:00', (state.people.seq + extra) * 4)}`;
const askedAtText = (state: SetupState) => `${PEOPLE_LOG_DAY}, ${addMinutes('09:00', state.people.seq * 4)}`;
const bumped = (state: SetupState, people: Partial<SetupPeopleState>): SetupState => ({
  ...state,
  people: { ...state.people, ...people, seq: state.people.seq + 1 },
});

/** The roles on the People board: every role a directory group can give, in role-list order. */
export function peopleBoardRoleIds(): RoleId[] {
  return [...GROUP_ROLE_IDS];
}

/** The people stage 2's mapping proposes for a role, before any change made in stage 6. */
export function groupMembers(state: SetupState, roleId: RoleId): DirectoryMember[] {
  return proposedHolders(setupMapping(state), roleId).map((h) => ({ key: h.personKey, personId: h.personId, name: h.name, jobTitle: h.jobTitle }));
}

/** Everyone read from the kept groups and not left out of the console in stage 2 (path B: everyone the IAM tool sent). */
export function peopleRead(state: SetupState): SetupHolder[] {
  const mapping = setupMapping(state);
  if (onIamPath(state)) {
    const seen = new Map<string, SetupHolder>();
    for (const h of mapping.proposals) if (!seen.has(h.personKey)) seen.set(h.personKey, { key: h.personKey, personId: h.personId, name: h.name, jobTitle: h.jobTitle });
    return [...seen.values()];
  }
  return mapping.people
    .filter((p) => state.roles.leftOut[p.key] === undefined)
    .map((p) => ({ key: p.key, personId: p.personId, name: p.name, jobTitle: p.jobTitle }));
}

/** QA PR18: the console id of a person added to a role by hand: the persona's, else the directory key of an employee. */
function consoleIdOf(p: DirectoryPerson): string | null {
  return p.personId ?? (p.external ? null : p.key);
}

function directoryPerson(state: SetupState, key: string): DirectoryPerson | undefined {
  return setupMapping(state).people.find((p) => p.key === key) ?? NORVIK_DIRECTORY.person(key);
}

/** The scope source in force for a role: the Admin's change in stage 6, else the kept group's. */
export function roleScopeFrom(state: SetupState, roleId: RoleId): ScopeFrom {
  const changed = state.people.scopeFrom[roleId];
  if (changed) return changed;
  const groupId = setupMapping(state).groupIds.find((id) => choiceOf(state.groups, id).roleId === roleId);
  return (groupId ? choiceOf(state.groups, groupId).scopeFrom : null) ?? suggestedScopeFrom(roleId);
}

function scopeOf(state: SetupState, roleId: RoleId, key: string, fallback: Scope): Scope {
  const person = directoryPerson(state, key);
  if (!person || onIamPath(state)) return fallback;
  return scopeFor(roleId, roleScopeFrom(state, roleId), person);
}

/**
 * A role's proposal as the Admin sends it: stage 2's people for the role, less the people moved
 * out, plus the people moved in and those proposed by hand. Scope follows the scope source.
 */
export function proposedPeople(state: SetupState, roleId: RoleId): ProposedPerson[] {
  const mapping = setupMapping(state);
  const iam = onIamPath(state);
  const movedOut = new Set(state.people.moves.filter((m) => m.fromRoleId === roleId).map((m) => m.key));
  const rows: ProposedPerson[] = proposedHolders(mapping, roleId)
    .filter((h) => !movedOut.has(h.personKey))
    .map((h) => ({
      key: h.personKey,
      personId: h.personId,
      name: h.name,
      jobTitle: h.jobTitle,
      roleId,
      groupIds: h.groupIds,
      origin: iam ? 'iam' : 'group',
      scope: scopeOf(state, roleId, h.personKey, h.scope),
      conflictException: h.exception,
    }));
  const extra = (key: string, origin: ProposalOrigin, more: Partial<ProposedPerson>) => {
    if (rows.some((r) => r.key === key)) return;
    const p = directoryPerson(state, key);
    if (!p) return;
    rows.push({
      key,
      // QA PR18: a directory-only employee proposed by hand gets a console id (their directory key).
      personId: consoleIdOf(p),
      name: p.name,
      jobTitle: p.jobTitle,
      roleId,
      groupIds: [],
      origin,
      scope: scopeFor(roleId, roleScopeFrom(state, roleId), p),
      conflictException: false,
      ...more,
    });
  };
  for (const m of state.people.moves.filter((x) => x.toRoleId === roleId)) {
    extra(m.key, 'move', { movedFromRoleId: m.fromRoleId, addedById: m.byId });
  }
  for (const key of state.people.byHand[roleId] ?? []) extra(key, 'by-hand', {});
  const removed = new Set(state.people.removed?.[roleId] ?? []);
  return removed.size ? rows.filter((r) => !removed.has(r.key)) : rows;
}

/** Roles that have, or would have, an access request: a request already raised, or people proposed. */
export function accessRequestRoleIds(state: SetupState): RoleId[] {
  return peopleBoardRoleIds().filter((id) => state.people.requests[id] || proposedPeople(state, id).length > 0);
}

/**
 * Where a request stands among the owner's own: "Request 2 of 4 for Claire Bennett: the Buyer role". Counts the
 * requests this person approved and those waiting for them, so each approval visibly moves it on
 * (the set-up tour's "she approves each" step). Null when the person decides only one.
 */
export function ownRequestProgress(state: SetupState, personId: string, roleId: RoleId): { index: number; total: number; text: string } | null {
  const ids = accessRequestRoleIds(state);
  const waiting = ids.filter((r) => state.people.requests[r]?.status === 'waiting' && accessRequestRefusal(state, personId, r) === null);
  const decided = ids.filter((r) => state.people.requests[r]?.status === 'approved' && state.people.requests[r]?.decidedById === personId);
  const total = waiting.length + decided.length;
  const at = waiting.indexOf(roleId);
  if (total < 2 || at < 0) return null;
  const index = decided.length + at + 1;
  return { index, total, text: `Request ${index} of ${total} for ${personName(personId)}: the ${roleName(roleId)} role` };
}

/** The request's id ("ACC-0003"), or "" before it is sent. */
export function accessRequestId(state: SetupState, roleId: RoleId): string {
  return state.people.requests[roleId]?.id ?? '';
}

/** The role a request id is for. */
export function accessRequestRoleId(state: SetupState, requestId: string): RoleId | null {
  return peopleBoardRoleIds().find((id) => state.people.requests[id]?.id === requestId) ?? null;
}

/** The Admin raises access requests; the decider comes from the owner rule (resolveOwnerDecider). */
export function accessRequestDeciderRoleId(roleId: RoleId): RoleId {
  return resolveOwnerDecider(roleId, ['admin']).decidingRoleId;
}

/** The role a request goes to when nobody answers in time: the role above the decider. */
export function escalationRoleId(deciderRoleId: RoleId): RoleId | null {
  return ROLES_BY_ID[deciderRoleId].roleAboveId;
}

/**
 * Kiran section 10.3 c: where a set-up decision goes when nobody answers in time. The role above
 * the decider, skipping any role nobody holds yet (each such gap is a request to the Admin), and
 * never the role the request is trying to fill. At the top it stays with the sponsor.
 */
export function setupEscalation(
  deciderRoleId: RoleId,
  opts: { state?: SetupState; concernedRoleId?: RoleId | null } = {},
): { roleId: RoleId | null; skipped: RoleId[] } {
  const skipped: RoleId[] = [];
  let above = escalationRoleId(deciderRoleId);
  const unheld = (r: RoleId) => r === opts.concernedRoleId || (opts.state?.running === true && setupRoleHolderIds(opts.state, r).length === 0);
  while (above && unheld(above)) {
    skipped.push(above);
    above = escalationRoleId(above);
  }
  return { roleId: above, skipped };
}

/** "23h left, then CFO"; with no holder above, the role after it or the sponsor, and why. */
export function requestTimerText(deciderRoleId: RoleId, opts: { state?: SetupState; concernedRoleId?: RoleId | null } = {}): string {
  const { roleId, skipped } = setupEscalation(deciderRoleId, opts);
  const hours = `${SETUP_REQUEST_HOURS_LEFT}h left`;
  if (skipped.length === 0) return roleId ? `${hours}, then ${roleName(roleId)}` : hours;
  const gaps = skipped.filter((r) => r !== opts.concernedRoleId);
  const why = [
    opts.concernedRoleId && skipped.includes(opts.concernedRoleId) ? `This request is what fills the ${roleName(opts.concernedRoleId)} role.` : '',
    gaps.length ? `No one holds ${joinAnd(gaps.map(roleName))} yet: a request goes to the ${roleName(GO_LIVE_CARRIER_ROLE_ID)}.` : '',
  ].filter(Boolean).join(' ');
  return roleId
    ? `${hours}, then ${roleName(roleId)}. ${why}`
    : `${hours}, then it stays with the sponsor, ${personName(SETUP_BOOTSTRAP.sponsorId)}. ${why}`;
}

/**
 * Who decides a request about role X during set-up: the role from the owner rule
 * (`resolveOwnerDecider`, raised by the Admin) and its set-up holders (the mapping's proposal
 * before the sponsor approves it). Never the only holder of the role concerned. Used by stages 2,
 * 6 and 7, the role map and the set-up Inbox.
 */
export function setupRequestDecider(state: SetupState, roleId: RoleId): { roleId: RoleId; personIds: string[]; names: string[] } {
  const ownerRoleId = accessRequestDeciderRoleId(roleId);
  const baseHoldersOf = (r: RoleId): { personId: string | null; name: string }[] =>
    state.running && state.stage < OWNERS_NAMED_IN_STAGE
      ? setupMapping(state).proposals.filter((h) => h.roleId === r && !h.dropped).map((h) => ({ personId: h.personId ?? null, name: h.name }))
      : state.running
        ? setupRoleHolders(state, r).map((h) => ({ personId: h.personId ?? null, name: h.name }))
        : roleHolderIds(r).map((id) => ({ personId: id, name: personName(id) }));
  // Kiran section 13: in set-up the top role is never empty (the sponsor, as named in the contract).
  const holdersOf = (r: RoleId) => {
    const base = baseHoldersOf(r);
    return base.length === 0 && state.running && r === SETUP_SPONSOR_ROLE_ID ? [{ personId: sponsorByContract().personId, name: sponsorByContract().name }] : base;
  };
  // PR 17 item 1: a decider role nobody holds is replaced by the role above, as route() does.
  const deciderRoleId = state.running ? actingRoleFor(ownerRoleId, ROLES.filter((r) => holdersOf(r.id).length > 0).map((r) => r.id)) : ownerRoleId;
  const concerned = holdersOf(roleId);
  const onlyHolder = concerned.length === 1 ? concerned[0].name : null;
  const deciders = unique(holdersOf(deciderRoleId).filter((h) => h.name !== onlyHolder).map((h) => h.name));
  const personIds = unique(holdersOf(deciderRoleId).filter((h) => h.name !== onlyHolder).flatMap((h) => (h.personId ? [h.personId] : [])));
  return { roleId: deciderRoleId, personIds, names: deciders };
}

/** The owner who decides a role's request, by name when the owning role has a holder: "Claire Bennett". */
export function accessRequestDeciderNames(state: SetupState, roleId: RoleId): string[] {
  return setupRequestDecider(state, roleId).names;
}

/** Stage 2's summary: for each role the mapping gives, the role and people who decide its request in stage 6. */
export function roleRequestDeciderSummary(state: SetupState): { roleId: RoleId; deciderRoleId: RoleId; names: string[] }[] {
  const given = new Set(setupMapping(state).proposals.filter((h) => !h.dropped).map((h) => h.roleId));
  return peopleBoardRoleIds()
    .filter((r) => given.has(r))
    .map((r) => {
      const d = setupRequestDecider(state, r);
      return { roleId: r, deciderRoleId: d.roleId, names: d.names };
    });
}

export interface SetupRoleGap {
  roleId: RoleId;
  reason: string;
}

/**
 * The one list of role gaps in set-up, with each gap's reason: a role in the process flow's role
 * map that nobody holds or will hold. Stages 2 and 6, the role map and go-live read this.
 */
export function setupRoleGaps(state: SetupState): SetupRoleGap[] {
  const mapping = setupMapping(state);
  const proposed = new Set(mapping.proposals.filter((h) => !h.dropped).map((h) => h.roleId));
  return unique(roleMapStages().flatMap((s) => s.roleIds)).flatMap((roleId): SetupRoleGap[] => {
    const holders = state.running && state.stage >= OWNERS_NAMED_IN_STAGE ? setupRoleHolders(state, roleId).length : proposed.has(roleId) ? 1 : 0;
    if (holders > 0) return [];
    const role = ROLES_BY_ID[roleId];
    const reason = onIamPath(state)
      ? 'nobody holds it in the IAM tool'
      : role.directoryGroups.length === 0
        ? 'the directory has no group for it'
        : mapping.gaps.includes(roleId)
          ? 'no kept group gives it'
          : 'its group gives it to nobody';
    return [{ roleId, reason }];
  });
}

/** Stage 6's table: every role on the board and every role gap, each gap with its reason from `setupRoleGaps`. */
export function peopleBoardRows(state: SetupState): { roleId: RoleId; gap: SetupRoleGap | null }[] {
  const gaps = setupRoleGaps(state);
  return unique([...peopleBoardRoleIds(), ...gaps.map((g) => g.roleId)]).map((roleId) => ({ roleId, gap: gaps.find((g) => g.roleId === roleId) ?? null }));
}

/** "Platform engineer (no kept group gives it) and AP clerk (the directory has no group for it)". */
export function setupRoleGapText(state: SetupState): string {
  return joinAnd(setupRoleGaps(state).map((g) => `${roleName(g.roleId)} (${g.reason})`));
}

/**
 * Kiran section 13: what to do about each role gap, said in stage 2. The top role goes to the
 * sponsor, as named in the contract; a gap that cannot be accepted must be filled before go-live;
 * any other the sponsor may accept in stage 8.
 */
export function setupRoleGapLines(state: SetupState, keepAdvice = 'keep a group that gives it'): string[] {
  return setupRoleGaps(state).map((g) => {
    const name = roleName(g.roleId);
    if (g.roleId === SETUP_SPONSOR_ROLE_ID && topRoleByContractLine(state)) return `${name} (${g.reason}): ${personName(SETUP_BOOTSTRAP.sponsorId)}, the sponsor, will hold it, as named in the contract.`;
    const must = gapMustBeFilledReason(g.roleId);
    const early = mustBeFilledByPolicyStage(g.roleId);
    if (early) return `${name} (${g.reason}): must be filled by ${early}. ${upperFirstText(keepAdvice)}, or after approval propose a holder by hand from the request in the first administrator's Inbox.`;
    if (must) return `${name} (${g.reason}): must be filled before go-live, ${must.replace(/^Must be filled: /, '').replace(/\.$/, '')}. ${upperFirstText(keepAdvice)}, or after approval propose a holder by hand from the request in the first administrator's Inbox.`;
    if (/directory has no group/.test(g.reason)) return `${name} (${g.reason}): the sponsor can accept the gap in stage 8.`;
    return `${name} (${g.reason}): ${keepAdvice}, or the sponsor can accept the gap in stage 8.`;
  });
}

const upperFirstText = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** The rows of a request: the proposal (or, once sent, the proposal sent) with the owner's edits applied. */
export function accessRequestRows(state: SetupState, roleId: RoleId): RequestRow[] {
  const request = state.people.requests[roleId];
  const edits = request?.status === 'waiting' ? request.edits : NO_OWNER_EDITS;
  const proposed = proposedPeople(state, roleId);
  const added: ProposedPerson[] = Object.entries(edits.added).flatMap(([key, reason]) => {
    const p = directoryPerson(state, key);
    if (!p || proposed.some((r) => r.key === key)) return [];
    return [
      {
        key,
        personId: consoleIdOf(p),
        name: p.name,
        jobTitle: p.jobTitle,
        roleId,
        groupIds: [],
        origin: 'exception' as const,
        addedReason: reason,
        scope: scopeFor(roleId, roleScopeFrom(state, roleId), p),
        conflictException: false,
      },
    ];
  });
  return [...proposed, ...added].map((r) => {
    const scope = edits.scopes[r.key] ?? r.scope;
    return {
      ...r,
      included: edits.leftOut[r.key] === undefined,
      leftOutReason: edits.leftOut[r.key] ?? null,
      proposedScope: r.scope,
      scope,
      scopeChanged: !sameScope(scope, r.scope),
      cover: edits.cover.includes(r.key),
    };
  });
}

function sameList(a: readonly string[] | 'all', b: readonly string[] | 'all'): boolean {
  if (a === 'all' || b === 'all') return a === b;
  return a.length === b.length && a.every((x) => b.includes(x));
}

export function sameScope(a: Scope, b: Scope): boolean {
  return sameList(a.stages, b.stages) && sameList(a.categories, b.categories) && sameList(a.entities, b.entities);
}

/** "Invoice and Pay stages · Norvik Technologies Inc. (US)", "All of Source to Pay". */
export function scopeText(scope: Scope): string {
  if (scope.stages === 'all' && scope.categories === 'all' && scope.entities === 'all') return 'All of Source to Pay';
  return scopeChips(scope).join(' · ');
}

/** A scope as chips: each stage, each category, each entity. */
export function scopeChips(scope: Scope): string[] {
  const stages = scope.stages === 'all' ? ['All stages'] : scope.stages.map(stageLabel);
  const categories = scope.categories === 'all' ? [] : [...scope.categories];
  const entities = scope.entities === 'all' ? ['All entities'] : [...scope.entities];
  return [...stages, ...categories, ...entities];
}

/** The stages a role's scope may name: the role's own stages (Kiran 9.5, "within the role's allowed scope"). */
export function roleAllowedStages(roleId: RoleId): AccessStage[] {
  const stages = roleStages(roleId);
  return stages === 'all' ? [...ALL_S2P_STAGES] : stages;
}

/** Why a scope is outside what the role allows, or null. */
export function scopeRefusal(roleId: RoleId, scope: Scope): string | null {
  const allowed = roleAllowedStages(roleId);
  if (scope.stages !== 'all' && scope.stages.length === 0) return 'Choose at least one stage.';
  if (scope.stages !== 'all' && scope.stages.some((s) => !allowed.includes(s))) return `The ${roleName(roleId)} role works only in ${joinAnd(allowed.map(stageLabel))}.`;
  if (scope.stages === 'all' && roleStages(roleId) !== 'all') return `The ${roleName(roleId)} role works only in ${joinAnd(allowed.map(stageLabel))}.`;
  if (scope.entities !== 'all' && scope.entities.length === 0) return 'Choose at least one legal entity.';
  if (scope.categories !== 'all' && scope.categories.length === 0) return 'Choose at least one category, or all categories.';
  return null;
}

/** People the owner may add to a request as an exception: read from a kept group, not in the request. */
export function exceptionCandidates(state: SetupState, roleId: RoleId): SetupHolder[] {
  const inRequest = new Set(accessRequestRows(state, roleId).map((r) => r.key));
  return peopleRead(state).filter((p) => !inRequest.has(p.key));
}

/** The roles a person would hold, other than `roleId`: approved, or included in another request or proposal. */
function otherRolesOf(state: SetupState, key: string, roleId: RoleId): RoleId[] {
  return peopleBoardRoleIds().filter((id) => {
    if (id === roleId) return false;
    const request = state.people.requests[id];
    if (request?.status === 'approved') return request.holders.some((h) => h.key === key);
    return accessRequestRows(state, id).some((r) => r.key === key && r.included);
  });
}

export interface RequestCheck {
  tone: 'ok' | 'amber' | 'bad';
  text: string;
  /** True when it stops the owner approving. */
  blocks: boolean;
}

/** The checks on a request, re-run after every change (s6, "Check on your changes"). */
export function accessRequestChecks(state: SetupState, roleId: RoleId): RequestCheck[] {
  const rows = accessRequestRows(state, roleId);
  const included = rows.filter((r) => r.included);
  const out: RequestCheck[] = [];
  const exceptions = setupMapping(state).exceptions;
  let conflictFound = false;
  for (const r of included) {
    for (const other of otherRolesOf(state, r.key, roleId)) {
      const pair: RoleId[] = [roleId, other];
      const excepted = exceptions.some((c) => c.personKey === r.key && c.roleIds.includes(roleId) && c.roleIds.includes(other));
      const blocking = blockingConflict(pair);
      if (blocking && !excepted) {
        conflictFound = true;
        out.push({ tone: 'bad', blocks: true, text: `${r.name} also holds ${roleName(other)}. ${blocking.reason} Leave one of them out.` });
      } else if (blocking && excepted) {
        conflictFound = true;
        out.push({ tone: 'amber', blocks: false, text: `${r.name} also holds ${roleName(other)}, under the ${SETUP_DIRECTORY_CONFLICT.exceptionDays}-day exception approved in stage 2.` });
      } else if (acceptedConflict(pair)) {
        conflictFound = true;
        out.push({ tone: 'amber', blocks: false, text: `${r.name} also holds ${roleName(other)}. Allowed, and shown to the auditor.` });
      }
    }
  }
  if (!conflictFound) out.unshift({ tone: 'ok', blocks: false, text: 'No one holds a conflicting role' });
  const coverRole = coverRoleHeld(state, roleId);
  if (included.length === 0) out.push({ tone: 'bad', blocks: true, text: 'Nobody is left to hold the role. Put someone back, or send the request back.' });
  else if (included.some((r) => r.cover)) out.push({ tone: 'ok', blocks: false, text: 'The role has a holder and a cover' });
  else if (coverRole) out.push({ tone: 'ok', blocks: false, text: `Once approved, the role has a holder. ${coverRole} covers it, as named in stage 2` });
  else out.push({ tone: 'amber', blocks: false, text: 'No one is marked as cover, and the cover role has no holder. The gap is listed for the sponsor in stage 8.' });
  const unscoped = rows.find((r) => r.included && scopeRefusal(roleId, r.scope));
  if (unscoped) out.push({ tone: 'bad', blocks: true, text: `${unscoped.name}: ${scopeRefusal(roleId, unscoped.scope)}` });
  return out;
}

/** The differences between the proposal and the request as the owner has it now, in words. */
export function accessRequestDifferences(state: SetupState, roleId: RoleId): string[] {
  const request = state.people.requests[roleId];
  if (request?.status === 'approved') return request.changes;
  const out: string[] = [];
  for (const r of accessRequestRows(state, roleId)) {
    if (r.origin === 'exception') {
      out.push(`${r.name} added as an exception${r.included ? '' : ', then left out'}. Reason: ${r.addedReason ?? ''}`);
      continue;
    }
    if (!r.included) {
      out.push(`${r.name} left out. Reason: ${r.leftOutReason ?? ''}`);
      continue;
    }
    if (r.scopeChanged) out.push(`${r.name}: scope changed from ${scopeText(r.proposedScope)} to ${scopeText(r.scope)}`);
    if (r.cover) out.push(`${r.name} marked as cover`);
  }
  return out;
}

/** Holders of a role once its owner approved it. */
export function confirmedMembers(state: SetupState, roleId: RoleId): ApprovedHolder[] {
  const request = state.people.requests[roleId];
  return request?.status === 'approved' ? request.holders : [];
}

/** The cover role named in stage 2 when somebody holds it ("the Controller"; "the board sponsor" above the console), or null. */
function coverRoleHeld(state: SetupState, roleId: RoleId): string | null {
  const { coverRoleId } = roleOwnerAndCover(roleId);
  if (coverRoleId === null) return `The ${BOARD_SPONSOR_LABEL.toLowerCase()}`;
  return setupRoleHolders(state, coverRoleId).length > 0 ? `The ${roleName(coverRoleId)}` : null;
}

/** Whether an approved role has a cover: a holder the owner marked, or a holder of the cover role. */
export function approvedRoleHasCover(state: SetupState, roleId: RoleId): boolean {
  return confirmedCover(state, roleId).length > 0 || coverRoleHeld(state, roleId) !== null;
}

/** Holders the owner marked as cover for a role. */
export function confirmedCover(state: SetupState, roleId: RoleId): ApprovedHolder[] {
  return confirmedMembers(state, roleId).filter((h) => h.cover);
}

export interface MemberCheck {
  tone: 'ok' | 'amber';
  text: string;
}

/** Conflict check of a member from stage 2: passed, passed after the directory fix, or held under the exception. */
export function memberConflictCheck(state: SetupState, m: Pick<DirectoryMember, 'key'>): MemberCheck {
  const decision = Object.values(state.roles.conflicts).find((d) => d.personKey === m.key && d.outcome);
  if (!decision) return { tone: 'ok', text: 'Passed' };
  if (decision.outcome === 'exception') {
    return {
      tone: 'amber',
      text: `${SETUP_DIRECTORY_CONFLICT.exceptionDays}-day exception${decision.decidedById ? `, approved by ${personName(decision.decidedById)}` : ''}`,
    };
  }
  const kept = decision.outcome?.slice('keep:'.length);
  const other = decision.roleIds.find((r) => r !== kept) ?? decision.roleIds[0];
  return { tone: 'amber', text: `Passed after a fix · ${ROLES_BY_ID[other].name} dropped on ${ROLES_LOG_DAY.replace(/^\w+ /, '')}` };
}

/** What a role lets its holder do, said to the role owner before approving (s6). */
export const ROLE_DUTY_PHRASES: Partial<Record<RoleId, string>> = {
  'supplier-master-lead': 'Create or change a supplier',
  controller: 'Release a payment',
  'ap-lead': 'Clear supplier invoices',
  'category-manager': 'Choose a supplier',
  buyer: 'Place an order',
  'receiving-clerk': 'Confirm a receipt',
};

export function roleAbilities(state: SetupState, roleId: RoleId): { will: string[]; wont: string[] } {
  const role = ROLES_BY_ID[roleId];
  const will: string[] = [];
  const wont: string[] = [];
  const scope = roleScopeSource(state, roleId).split(' · ')[0];
  if (role.permissions.includes('case.view')) {
    will.push(scope.startsWith('All of') ? 'See every case in Source to Pay' : scope === 'No group' ? 'See cases in their scope' : `See cases in the ${scope}`);
  } else {
    wont.push('See business cases');
  }
  const decides = unique(
    AUTHORITY_ROWS.filter((r) => r.decidingRoleId === roleId && !r.noCaseRaised).map((r) =>
      lowerFirst(POLICY_KIND_LABELS[r.caseType] ?? r.caseType),
    ),
  );
  if (decides.length) will.push(`Decide ${joinAnd(decides)}, under policy version 1`);
  const second = unique(
    AUTHORITY_ROWS.filter((r) => r.secondApproverRoleId === roleId).map((r) =>
      lowerFirst(POLICY_KIND_LABELS[r.caseType] ?? r.caseType),
    ),
  );
  if (second.length) will.push(`Approve ${joinAnd(second)} as the second person`);
  const owned = ROLES.filter((r) => r.ownerRoleId === roleId && r.id !== roleId).map((r) => r.name);
  if (owned.length) will.push(`Approve people and changes for the roles it owns: ${joinAnd(owned)}`);
  if (DIGITAL_EMPLOYEES_ROSTER.some((p) => p.runsUnderRoleId === roleId && p.department !== 'Oversight')) {
    will.push(`Receive what the digital employees under ${role.name} find`);
  }
  for (const pair of CONFLICT_PAIRS) {
    const other = pair.a === roleId ? pair.b : pair.b === roleId ? pair.a : null;
    if (!other || other === 'any-deciding-role' || other === 'any-other-role') continue;
    const phrase = ROLE_DUTY_PHRASES[other];
    if (phrase && !wont.includes(phrase)) wont.push(phrase);
  }
  if (!role.decidesCases) wont.push('Decide a business case');
  if (!role.permissions.includes('config.approve') && !role.permissions.includes('config.propose')) {
    wont.push('Change rules or limits');
  }
  return { will, wont };
}

/* --- The board (EO-01) --- */

export type PeopleRowState = 'not-sent' | 'waiting' | 'approved' | 'sent-back' | 'no-group' | 'no-people';

/** The state of a role on the People board. */
export function peopleRowState(state: SetupState, roleId: RoleId): PeopleRowState {
  const request = state.people.requests[roleId];
  if (request) return request.status;
  if (proposedPeople(state, roleId).length > 0) return 'not-sent';
  const given = onIamPath(state) ? false : setupMapping(state).groupIds.some((id) => choiceOf(state.groups, id).roleId === roleId);
  return given ? 'no-people' : 'no-group';
}

/** People in kept groups whom nothing proposes for a role (EO-01, "People with no role"). */
export function peopleWithNoRole(state: SetupState): SetupHolder[] {
  const proposed = new Set(peopleBoardRoleIds().flatMap((id) => accessRequestRows(state, id).map((r) => r.key)));
  return peopleRead(state).filter((p) => !proposed.has(p.key));
}

export interface PeopleFigures {
  rolesApproved: number;
  roles: number;
  canSignIn: number;
  read: number;
  waiting: number;
  sentBack: number;
  noRole: number;
}

/**
 * QA: the one answer to "how many people can sign in now", for the Organisation page and People:
 * the set-up accounts and everyone a role owner approved, each counted once.
 */
export function setupSignInCount(state: SetupState): number {
  const keys = new Set(setupSignInIds(state) ?? state.accounts.map((a) => a.personId));
  for (const id of peopleBoardRoleIds()) for (const h of confirmedMembers(state, id)) keys.add(h.personId ?? h.key);
  return keys.size;
}

/** The five figures of the board, all computed. */
export function peopleFigures(state: SetupState): PeopleFigures {
  const ids = peopleBoardRoleIds();
  const read = peopleRead(state);
  const count = (s: PeopleRowState) => ids.filter((id) => peopleRowState(state, id) === s).length;
  return {
    rolesApproved: count('approved'),
    roles: ids.length,
    canSignIn: setupSignInCount(state),
    read: read.length,
    waiting: count('waiting'),
    sentBack: count('sent-back'),
    noRole: peopleWithNoRole(state).length,
  };
}

/** People who hold a blocking pair of roles among the approved requests (a stage 2 exception excepted). */
function approvedConflicts(state: SetupState): string[] {
  const byKey = new Map<string, { name: string; roleIds: RoleId[] }>();
  for (const id of peopleBoardRoleIds()) {
    for (const h of confirmedMembers(state, id)) {
      const hit = byKey.get(h.key) ?? { name: h.name, roleIds: [] };
      hit.roleIds.push(id);
      byKey.set(h.key, hit);
    }
  }
  const exceptions = setupMapping(state).exceptions;
  const out: string[] = [];
  for (const [key, { name, roleIds }] of byKey) {
    const conflict = blockingConflict(roleIds);
    if (!conflict) continue;
    if (exceptions.some((c) => c.personKey === key)) continue;
    out.push(name);
  }
  return out;
}

/** "Before stage 6 can close" (EO-01): computed, in the order of the drawing. */
export function peopleCloseChecks(state: SetupState): RequestCheck[] {
  const ids = peopleBoardRoleIds();
  const conflicts = approvedConflicts(state);
  const toApprove = ids.filter((id) => ['not-sent', 'waiting', 'sent-back'].includes(peopleRowState(state, id)));
  const empty = ids.filter((id) => ['no-group', 'no-people'].includes(peopleRowState(state, id)));
  const noCover = ids.filter((id) => peopleRowState(state, id) === 'approved' && !approvedRoleHasCover(state, id));
  const roles = (n: number) => (n === 1 ? '1 role' : `${n} roles`);
  const out: RequestCheck[] = [
    conflicts.length
      ? { tone: 'bad', blocks: true, text: `${joinAnd(conflicts)} ${conflicts.length === 1 ? 'holds' : 'hold'} a conflicting pair of roles` }
      : { tone: 'ok', blocks: false, text: 'No approved person holds a conflicting pair of roles' },
    toApprove.length
      ? { tone: 'amber', blocks: true, text: `${roles(toApprove.length)} still to approve` }
      : { tone: 'ok', blocks: false, text: 'Every role with people is approved' },
  ];
  const gaps = setupRoleGaps(state);
  void empty;
  if (gaps.length) out.push({ tone: 'amber', blocks: false, text: `${roles(gaps.length)} ${gaps.length === 1 ? 'is a gap' : 'are gaps'}: ${setupRoleGapText(state)}` });
  if (noCover.length) out.push({ tone: 'amber', blocks: false, text: `${noCover.length === 1 ? '1 approved role has' : `${noCover.length} approved roles have`} no cover` });
  return out;
}

/* --- The first administrator's changes to the proposal --- */

/** Why `personId` may not change a role's proposal now, or null. Only before it is sent, or once it is sent back. */
export function proposalEditRefusal(state: SetupState, personId: string, roleId: RoleId): string | null {
  if (setupStageStatus(state, 'people') !== 'current' && !earlyHolderAllowed(state, roleId)) return 'People is not the stage in progress.';
  if (!setupHolds(state, personId, 'admin')) return 'Only the first administrator changes who is proposed. The owner of the role decides.';
  if (onIamPath(state)) return `People and roles are managed in ${state.iam?.tool ?? 'the IAM tool'}. The role owner can report a wrong assignment.`;
  const status = state.people.requests[roleId]?.status;
  if (status === 'waiting') return `The ${roleName(roleId)} request is with its owner. It can change only if the owner sends it back.`;
  if (status === 'approved') return `The ${roleName(roleId)} request is approved.`;
  return null;
}

/** Roles the Admin can move a person into or out of now. */
export function movableRoleIds(state: SetupState, personId: string): RoleId[] {
  return peopleBoardRoleIds().filter((id) => proposalEditRefusal(state, personId, id) === null);
}

/**
 * "Propose a move": the Admin moves a person from one role's proposal to another's. The person
 * leaves the first proposal and joins the second, where that role's owner decides.
 */
export function proposeMove(state: SetupState, personId: string, key: string, fromRoleId: RoleId, toRoleId: RoleId): SetupChange {
  if (fromRoleId === toRoleId) return refuse('Choose a different role.');
  const refusal = proposalEditRefusal(state, personId, fromRoleId) ?? proposalEditRefusal(state, personId, toRoleId);
  if (refusal) return refuse(refusal);
  if (!proposedPeople(state, fromRoleId).some((p) => p.key === key)) return refuse(`This person is not proposed for ${roleName(fromRoleId)}.`);
  if (proposedPeople(state, toRoleId).some((p) => p.key === key)) return refuse(`This person is already proposed for ${roleName(toRoleId)}.`);
  const moves = state.people.moves.filter((m) => !(m.key === key && m.toRoleId === fromRoleId));
  const back = state.people.moves.some((m) => m.key === key && m.toRoleId === fromRoleId && m.fromRoleId === toRoleId);
  const byHand = { ...state.people.byHand };
  if (byHand[fromRoleId]?.includes(key)) byHand[fromRoleId] = byHand[fromRoleId]?.filter((k) => k !== key);
  // Moving a person back where the groups put them undoes the move.
  const next = back ? moves : [...moves, { key, fromRoleId, toRoleId, byId: personId }];
  return { ok: true, next: { ...state, people: { ...state.people, moves: next, byHand } } };
}

/**
 * QA: the Admin adds any person read from the kept groups to a role's open (or sent-back) request.
 * When the person sits in another role's proposal they move here; if that role's request was
 * already decided or is with its owner, it is reopened to its owner with the reason shown.
 */
export function addPersonToRequest(state: SetupState, personId: string, roleId: RoleId, key: string): SetupStep {
  const refusal = proposalEditRefusal(state, personId, roleId);
  if (refusal) return refuse(refusal);
  const person = peopleRead(state).find((p) => p.key === key);
  if (!person) return refuse('Only people read from a kept group can be added.');
  if (proposedPeople(state, roleId).some((p) => p.key === key)) return refuse(`${person.name} is already in the ${roleName(roleId)} request.`);
  const removed = { ...(state.people.removed ?? {}) };
  if (removed[roleId]?.includes(key)) removed[roleId] = removed[roleId]?.filter((k) => k !== key);
  let people: SetupPeopleState = { ...state.people, removed };
  const from = peopleBoardRoleIds().find((id) => id !== roleId && proposedPeople(state, id).some((p) => p.key === key)) ?? null;
  const inGroups = proposedHolders(setupMapping(state), roleId).some((h) => h.personKey === key);
  let movedBack = false;
  if (from) {
    // Take them out of the other role: undo a move into it, or move them from it.
    const intoFrom = people.moves.find((m) => m.key === key && m.toRoleId === from);
    movedBack = Boolean(intoFrom && intoFrom.fromRoleId === roleId);
    let moves = people.moves.filter((m) => !(m.key === key && m.toRoleId === from));
    const byHand = { ...people.byHand };
    if (byHand[from]?.includes(key)) byHand[from] = byHand[from]?.filter((k) => k !== key);
    if (!movedBack && !inGroups) moves = [...moves, { key, fromRoleId: from, toRoleId: roleId, byId: personId }];
    else if (!movedBack && proposedPeople({ ...state, people: { ...people, moves, byHand } }, from).some((p) => p.key === key)) {
      moves = [...moves, { key, fromRoleId: from, toRoleId: roleId, byId: personId }];
    }
    people = { ...people, moves, byHand };
  } else if (!inGroups) {
    people = { ...people, byHand: { ...people.byHand, [roleId]: [...(people.byHand[roleId] ?? []), key] } };
  }
  const reason = `${person.name} moved ${movedBack ? 'back ' : ''}to ${roleName(roleId)}`;
  const other = from ? state.people.requests[from] : undefined;
  const log: SetupLogDraft[] = [];
  if (from && other && other.status !== 'sent-back') {
    people = {
      ...people,
      requests: {
        ...people.requests,
        [from]: { ...other, status: 'waiting', round: other.round + 1, decidedById: null, decidedAt: null, holders: [], changes: [], reopenedReason: reason, askedAt: askedAtText(state) },
      },
    };
    log.push({ event: `${other.id}: reopened to its owner. Reason: ${reason}`, timestamp: peopleTime(state) });
  }
  const next: SetupState = { ...state, people: { ...people, seq: state.people.seq + 1 } };
  const id = state.people.requests[roleId]?.id;
  return {
    ok: true,
    next,
    log: { event: `${id ? `${id}: ` : ''}${setupPersonWithRole(state, personId)} added ${person.name} to the ${roleName(roleId)} request${from ? `, from ${roleName(from)}` : ''}`, timestamp: peopleTime(state) },
    more: log,
  };
}

/** QA: the Admin takes a person out of a role's open (or sent-back) request. */
export function removePersonFromRequest(state: SetupState, personId: string, roleId: RoleId, key: string): SetupStep {
  const refusal = proposalEditRefusal(state, personId, roleId);
  if (refusal) return refuse(refusal);
  const row = proposedPeople(state, roleId).find((p) => p.key === key);
  if (!row) return refuse(`This person is not in the ${roleName(roleId)} request.`);
  const byHand = { ...state.people.byHand };
  if (byHand[roleId]?.includes(key)) byHand[roleId] = byHand[roleId]?.filter((k) => k !== key);
  const removed = { ...(state.people.removed ?? {}), [roleId]: [...new Set([...(state.people.removed?.[roleId] ?? []), key])] };
  const id = state.people.requests[roleId]?.id;
  return {
    ok: true,
    next: { ...state, people: { ...state.people, byHand, removed, seq: state.people.seq + 1 } },
    log: { event: `${id ? `${id}: ` : ''}${setupPersonWithRole(state, personId)} took ${row.name} out of the ${roleName(roleId)} request`, timestamp: peopleTime(state) },
  };
}

/** "Propose people by hand": the Admin picks people read in stage 2 for a role. A normal request follows. */
export function proposeByHand(state: SetupState, personId: string, roleId: RoleId, keys: string[]): SetupChange {
  const refusal = proposalEditRefusal(state, personId, roleId);
  if (refusal) return refuse(refusal);
  // Kiran section 13, amendment 2: the top role is the sponsor's, as named in the contract; no lower role decides who holds it.
  if (roleId === SETUP_SPONSOR_ROLE_ID && sponsorHoldsTopByContract(state)) return refuse(`${personName(SETUP_BOOTSTRAP.sponsorId)}, the sponsor, holds the ${roleName(roleId)} role as named in the contract. It is not proposed by hand.`);
  const read = new Set(byHandCandidates(state).map((p) => p.key));
  const unknown = keys.find((k) => !read.has(k));
  if (unknown) return refuse('Only employees read from a kept group can be proposed.');
  return { ok: true, next: { ...state, people: { ...state.people, byHand: { ...state.people.byHand, [roleId]: [...new Set(keys)] } } } };
}

/** "Change the scope source for this role" (EO-01): all of Source to Pay, the entity attribute, or category as well. */
export function changeRoleScopeSource(state: SetupState, personId: string, roleId: RoleId, scopeFrom: ScopeFrom): SetupChange {
  const refusal = proposalEditRefusal(state, personId, roleId);
  if (refusal) return refuse(refusal);
  return { ok: true, next: { ...state, people: { ...state.people, scopeFrom: { ...state.people.scopeFrom, [roleId]: scopeFrom } } } };
}

/** What the Admin changed in a role's proposal, against stage 2's mapping, in words. */
export function proposalChanges(state: SetupState, roleId: RoleId): string[] {
  const out: string[] = [];
  for (const m of state.people.moves) {
    const name = directoryPerson(state, m.key)?.name ?? m.key;
    if (m.toRoleId === roleId) out.push(`${name} moved here from ${roleName(m.fromRoleId)} by ${personName(m.byId)}`);
    if (m.fromRoleId === roleId) out.push(`${name} moved to ${roleName(m.toRoleId)} by ${personName(m.byId)}`);
  }
  const byHand = state.people.byHand[roleId] ?? [];
  if (byHand.length) out.push(`Proposed by hand: ${joinAnd(byHand.map((k) => directoryPerson(state, k)?.name ?? k))}`);
  const scopeFrom = state.people.scopeFrom[roleId];
  if (scopeFrom) out.push(`Scope source changed to ${scopeFromLabel(roleId, scopeFrom)}`);
  return out;
}

/* --- Sending, reminding, proposing again --- */

/** Why `personId` may not send the request for a role, or null. */
/**
 * PR 17 item 1 b: "Propose a holder by hand" works at any stage after the mapping is approved, for
 * a role nobody holds: the stage 6 people request for that one role, decided by its owner.
 */
export function earlyHolderAllowed(state: SetupState, roleId: RoleId): boolean {
  return (
    state.running &&
    state.stage >= OWNERS_NAMED_IN_STAGE &&
    !state.goLive.carriedOutById &&
    peopleBoardRoleIds().includes(roleId) &&
    (setupRoleHolders(state, roleId).length === 0 || state.people.requests[roleId] !== undefined) &&
    state.people.requests[roleId]?.status !== 'approved'
  );
}

export function sendAccessRequestRefusal(state: SetupState, personId: string, roleId: RoleId): string | null {
  if (setupStageStatus(state, 'people') !== 'current' && !earlyHolderAllowed(state, roleId)) return 'People is not the stage in progress.';
  if (!setupHolds(state, personId, 'admin')) return 'Only the first administrator sends requests. The owner of the role decides.';
  const status = state.people.requests[roleId]?.status;
  if (status === 'waiting') return 'The request is with the owner.';
  if (status === 'approved') return 'The request is approved.';
  if (proposedPeople(state, roleId).length === 0) return `Nobody is proposed for ${roleName(roleId)}. Propose people by hand first.`;
  const decider = setupActingRoleId(state, accessRequestDeciderRoleId(roleId));
  if (setupRoleHolderIds(state, decider).length === 0) return `Nobody holds ${roleName(decider)}, the role that decides this request.`;
  return null;
}

function sentRequest(state: SetupState, personId: string, roleId: RoleId, count: number): AccessRequestState {
  const previous = state.people.requests[roleId];
  return {
    id: previous?.id ?? `ACC-${String(count).padStart(4, '0')}`,
    status: 'waiting',
    sentById: personId,
    askedAt: askedAtText(state),
    round: (previous?.round ?? 0) + 1,
    edits: { ...NO_OWNER_EDITS, leftOut: {}, scopes: {}, cover: [], added: {} },
    reason: '',
    decidedById: null,
    decidedAt: null,
    history: previous?.history ?? [],
    holders: [],
    changes: [],
    reminders: 0,
    wrongAssignments: [],
  };
}

function requestCount(state: SetupState): number {
  return Object.values(state.people.requests).filter(Boolean).length;
}

/** "Review and send" / "Propose again as it is": the Admin sends one role's proposal to its owner. Nobody gets access. */
export function sendAccessRequest(state: SetupState, personId: string, roleId: RoleId): SetupStep {
  const refusal = sendAccessRequestRefusal(state, personId, roleId);
  if (refusal) return refuse(refusal);
  const again = state.people.requests[roleId]?.status === 'sent-back';
  const request = sentRequest(state, personId, roleId, requestCount(state) + 1);
  const n = proposedPeople(state, roleId).length;
  const changes = proposalChanges(state, roleId);
  const owners = accessRequestDeciderNames(state, roleId);
  return {
    ok: true,
    next: bumped(state, { requests: { ...state.people.requests, [roleId]: request } }),
    log: {
      event: `${request.id}: ${setupPersonWithRole(state, personId)} ${again ? 'proposed again' : 'sent'} ${n} ${n === 1 ? 'person' : 'people'} for ${roleName(roleId)} to ${owners.length ? joinAnd(owners) : roleName(accessRequestDeciderRoleId(roleId))}${changes.length ? `. Changed from the mapping: ${changes.join('; ')}` : ''}. Nobody has access until the owner approves`,
      timestamp: peopleTime(state),
    },
  };
}

/**
 * PR 17 item 1 b, "Propose a holder by hand" from the role-gap request: at any stage after the
 * mapping is approved, the Admin proposes people read from the kept groups for a role nobody
 * holds and sends the stage 6 request for that one role to its owner (or, when nobody holds the
 * owner role, the role above). Nobody gets access until it is approved.
 */
export function proposeHolderByHand(state: SetupState, personId: string, roleId: RoleId, keys: string[]): SetupStep {
  if (keys.length === 0) return refuse('Choose at least one person.');
  const proposed = proposeByHand(state, personId, roleId, keys);
  if (!proposed.ok) return refuse(proposed.reason);
  const sent = sendAccessRequest(proposed.next, personId, roleId);
  if (!sent.ok) return sent;
  return { ...sent, log: { ...sent.log, event: `${sent.log.event}. Proposed by hand because nobody held the role` } };
}

/** People the Admin may propose by hand for a role: the employees read from the kept groups (no supplier contacts). */
export function byHandCandidates(state: SetupState): SetupHolder[] {
  return peopleRead(state).filter((p) => !directoryPerson(state, p.key)?.external);
}

/**
 * Kiran section 13, amendment 1 and 2: a holding that is an exception (`source: 'exception'`):
 * the sponsor holding the top role as named in the contract, and every holder proposed by hand
 * and approved. People and access labels each one with its reason and who approved it.
 */
export interface SetupExceptionHolding {
  roleId: RoleId;
  key: string;
  personId: string | null;
  name: string;
  reason: string;
  /** Who approved it; null for the contract, which needs no second approver. */
  approvedById: string | null;
  /** "Exception · Named in the contract. No second approver: the contract is the authority". */
  line: string;
}

/** Why a by-hand holder was proposed, in the Admin's terms. */
export function byHandReason(state: SetupState, roleId: RoleId, byId: string): string {
  const fromGroups = proposedHolders(setupMapping(state), roleId).length > 0;
  return `Proposed by hand by ${personName(byId)}: ${fromGroups ? `not in a kept group that gives the ${roleName(roleId)} role` : `no kept group gives anyone the ${roleName(roleId)} role`}`;
}

export function setupExceptionHoldings(state: SetupState): SetupExceptionHolding[] {
  if (!state.running || state.stage < OWNERS_NAMED_IN_STAGE) return [];
  const out: SetupExceptionHolding[] = [];
  if (sponsorHoldsTopByContract(state)) {
    const h = sponsorByContract();
    out.push({ roleId: SETUP_SPONSOR_ROLE_ID, key: h.key, personId: h.personId, name: h.name, reason: 'Named in the contract', approvedById: null, line: 'Exception · Named in the contract. No second approver: the contract is the authority' });
  }
  for (const roleId of peopleBoardRoleIds()) {
    const request = state.people.requests[roleId];
    if (request?.status !== 'approved') continue;
    for (const h of request.holders.filter((x) => x.origin === 'by-hand')) {
      const reason = byHandReason(state, roleId, request.sentById);
      out.push({ roleId, key: h.key, personId: h.personId, name: h.name, reason, approvedById: request.decidedById, line: `Exception · ${reason}. Approved by ${request.decidedById ? setupPersonWithLabel(state, request.decidedById) : 'nobody yet'}` });
    }
  }
  return out;
}

/**
 * QA PR18 hand-holder views: the workspace's role holdings as console assignments, from the
 * mapping (and People) plus the exceptions (by hand, the contract). After go-live these are the
 * assignments `can()`, `route()` and `rolesOf()` read, so every view and permission check takes a
 * person's roles from this workspace, never from the seeded profile. The first administrator
 * keeps Admin. Scope from the approved holding, else the mapping's proposal, else all.
 */
export function workspaceAssignments(state: SetupState): RoleAssignment[] {
  if (!state.running) return ROLE_ASSIGNMENTS.map((a) => ({ ...a }));
  // The exceptions as setupExceptionHoldings lists them, without their wording (which names roles from here).
  const exceptions: { roleId: RoleId; key: string; personId: string | null; approvedById: string | null }[] = [];
  if (state.stage >= OWNERS_NAMED_IN_STAGE && sponsorHoldsTopByContract(state)) {
    const h = sponsorByContract();
    exceptions.push({ roleId: SETUP_SPONSOR_ROLE_ID, key: h.key, personId: h.personId, approvedById: null });
  }
  for (const roleId of state.stage >= OWNERS_NAMED_IN_STAGE ? peopleBoardRoleIds() : []) {
    const request = state.people.requests[roleId];
    if (request?.status !== 'approved') continue;
    for (const h of request.holders.filter((x) => x.origin === 'by-hand')) exceptions.push({ roleId, key: h.key, personId: h.personId, approvedById: request.decidedById });
  }
  const seeded = seededAssignments();
  const proposals = setupMapping(state).proposals;
  const ALL: Scope = { stages: 'all', categories: 'all', entities: 'all' };
  const out: RoleAssignment[] = [];
  for (const role of ROLES) {
    for (const h of setupRoleHolders(state, role.id)) {
      const personId = h.personId ?? (isConsolePerson(h.key) ? h.key : null);
      if (!personId || out.some((a) => a.personId === personId && a.roleId === role.id)) continue;
      const confirmed = confirmedMembers(state, role.id).find((m) => m.key === h.key) ?? null;
      const seed = seeded.find((a) => a.personId === personId && a.roleId === role.id);
      const scope = confirmed?.scope ?? seed?.scope ?? proposals.find((p) => p.roleId === role.id && p.personKey === h.key && !p.dropped)?.scope ?? ALL;
      const x = exceptions.find((e) => e.roleId === role.id && (e.key === h.key || e.personId === personId));
      const decidedById = state.people.requests[role.id]?.decidedById ?? null;
      out.push({
        personId,
        roleId: role.id,
        scope,
        ...((confirmed?.cover ?? seed?.cover) ? { cover: true } : {}),
        source: x || confirmed?.origin === 'exception' ? 'exception' : 'directory',
        ...(x?.approvedById ? { approvedBy: x.approvedById } : confirmed && decidedById ? { approvedBy: decidedById } : {}),
      });
    }
  }
  const firstAdmin = SETUP_BOOTSTRAP.firstAdminId;
  if (!out.some((a) => a.personId === firstAdmin && a.roleId === 'admin')) {
    out.push({ personId: firstAdmin, roleId: 'admin', scope: ALL, source: 'directory' });
  }
  return out;
}

/** The roles a person holds in this workspace, from `workspaceAssignments`. */
export function workspaceRolesOf(state: SetupState, personId: string): RoleId[] {
  return [...new Set(workspaceAssignments(state).filter((a) => a.personId === personId).map((a) => a.roleId))];
}

/** The exception holding of `personId` (or directory key) for `roleId`, or null. */
export function setupExceptionHoldingOf(state: SetupState, roleId: RoleId, personIdOrKey: string): SetupExceptionHolding | null {
  return setupExceptionHoldings(state).find((x) => x.roleId === roleId && (x.personId === personIdOrKey || x.key === personIdOrKey)) ?? null;
}

/** Roles whose proposal is ready and not sent yet. */
export function unsentRoleIds(state: SetupState): RoleId[] {
  return peopleBoardRoleIds().filter((id) => peopleRowState(state, id) === 'not-sent');
}

/** Unsent requests `personId` can send now. */
export function sendableRoleIds(state: SetupState, personId: string): RoleId[] {
  return unsentRoleIds(state).filter((id) => sendAccessRequestRefusal(state, personId, id) === null);
}

/** Why `personId` may not send the unsent requests now, or null. */
export function sendAccessRequestsRefusal(state: SetupState, personId: string): string | null {
  const ids = unsentRoleIds(state);
  if (ids.length === 0) return 'Every proposal is sent.';
  if (sendableRoleIds(state, personId).length > 0) return null;
  return sendAccessRequestRefusal(state, personId, ids[0]);
}

/** "Send the N unsent requests": one request per role to the owner of each role. */
export function sendAccessRequests(state: SetupState, personId: string): SetupStep {
  const refusal = sendAccessRequestsRefusal(state, personId);
  if (refusal) return refuse(refusal);
  let next = state;
  const logs: SetupLogDraft[] = [];
  for (const roleId of sendableRoleIds(state, personId)) {
    const step = sendAccessRequest(next, personId, roleId);
    if (!step.ok) continue;
    next = step.next;
    logs.push(step.log);
  }
  if (logs.length === 0) return refuse('Nothing could be sent.');
  return { ok: true, next, log: logs[0], more: logs.slice(1) };
}

/** "Propose again as it is", after a request came back: the same proposal, or with the Admin's changes. */
export function resendAccessRequest(state: SetupState, personId: string, roleId: RoleId): SetupStep {
  if (state.people.requests[roleId]?.status !== 'sent-back') return refuse('Only a request its owner asked to change can be proposed again.');
  return sendAccessRequest(state, personId, roleId);
}

/** "Remind": the Admin reminds the owner of a request waiting on them. */
export function remindAccessRequest(state: SetupState, personId: string, roleId: RoleId): SetupStep {
  const request = state.people.requests[roleId];
  if (!request || request.status !== 'waiting') return refuse('Only a request with its owner can be reminded.');
  if (!setupHolds(state, personId, 'admin')) return refuse('Only the first administrator sends reminders.');
  const owners = accessRequestDeciderNames(state, roleId);
  return {
    ok: true,
    next: bumped(state, { requests: { ...state.people.requests, [roleId]: { ...request, reminders: request.reminders + 1 } } }),
    log: {
      event: `${request.id}: ${setupPersonWithRole(state, personId)} reminded ${owners.length ? joinAnd(owners) : roleName(accessRequestDeciderRoleId(roleId))} of the ${roleName(roleId)} request`,
      timestamp: peopleTime(state),
    },
  };
}

/* --- The owner's decision: one function per request, callable from a case page --- */

export type AccessRequestOutcome = 'approve' | 'send-back';

/** Why `personId` may not decide or edit the request for `roleId` now, or null. */
export function accessRequestRefusal(state: SetupState, personId: string, roleId: RoleId): string | null {
  const request = state.people.requests[roleId];
  if (!request) return 'This request has not been sent yet.';
  if (request.status === 'approved') return 'This request is approved.';
  if (request.status === 'sent-back') return 'This request is back with the first administrator.';
  const decider = setupActingRoleId(state, accessRequestDeciderRoleId(roleId));
  if (!setupHolds(state, personId, decider)) {
    const holder = setupRoleHolderIds(state, decider)[0];
    return `Only the owner of the ${roleName(roleId)} role, the ${roleName(decider)}${holder ? ` ${personName(holder)}` : ''}, decides who holds it.`;
  }
  return null;
}

/** One change the owner makes to a request before deciding (s6). */
export type OwnerEdit =
  | { kind: 'leave-out'; key: string; reason: string }
  | { kind: 'put-back'; key: string }
  | { kind: 'scope'; key: string; scope: Scope }
  | { kind: 'cover'; key: string; cover: boolean }
  | { kind: 'add-exception'; key: string; reason: string }
  | { kind: 'remove-exception'; key: string };

/** The owner changes the request: leave out, put back, scope, cover, or an exception. Every change re-runs the checks. */
export function editAccessRequest(state: SetupState, requestId: string, personId: string, edit: OwnerEdit): SetupChange {
  const roleId = accessRequestRoleId(state, requestId);
  if (!roleId) return refuse('No such request.');
  const refusal = accessRequestRefusal(state, personId, roleId);
  if (refusal) return refuse(refusal);
  if (onIamPath(state)) return refuse(`Managed in ${state.iam?.tool ?? 'the IAM tool'}. Report a wrong assignment instead.`);
  const request = state.people.requests[roleId];
  if (!request) return refuse('No such request.');
  const rows = accessRequestRows(state, roleId);
  const row = rows.find((r) => r.key === edit.key);
  const e = request.edits;
  let edits: OwnerEdits;
  switch (edit.kind) {
    case 'leave-out': {
      if (!row) return refuse('This person is not in the request.');
      const reason = edit.reason.trim();
      if (!reason) return refuse('Give a reason to leave this person out.');
      edits = { ...e, leftOut: { ...e.leftOut, [edit.key]: reason }, cover: e.cover.filter((k) => k !== edit.key) };
      break;
    }
    case 'put-back': {
      const leftOut = { ...e.leftOut };
      delete leftOut[edit.key];
      edits = { ...e, leftOut };
      break;
    }
    case 'scope': {
      if (!row) return refuse('This person is not in the request.');
      const why = scopeRefusal(roleId, edit.scope);
      if (why) return refuse(why);
      const scopes = { ...e.scopes };
      if (sameScope(edit.scope, row.proposedScope)) delete scopes[edit.key];
      else scopes[edit.key] = edit.scope;
      edits = { ...e, scopes };
      break;
    }
    case 'cover': {
      if (!row || !row.included) return refuse('Only a person in the request can be marked as cover.');
      edits = { ...e, cover: edit.cover ? [...new Set([...e.cover, edit.key])] : e.cover.filter((k) => k !== edit.key) };
      break;
    }
    case 'add-exception': {
      if (!exceptionCandidates(state, roleId).some((p) => p.key === edit.key)) return refuse('Only a person read from a kept group, and not in the request, can be added.');
      const reason = edit.reason.trim();
      if (!reason) return refuse('Give a reason for the exception.');
      edits = { ...e, added: { ...e.added, [edit.key]: reason } };
      break;
    }
    case 'remove-exception': {
      const added = { ...e.added };
      delete added[edit.key];
      const scopes = { ...e.scopes };
      delete scopes[edit.key];
      edits = { ...e, added, scopes, cover: e.cover.filter((k) => k !== edit.key) };
      break;
    }
  }
  return { ok: true, next: { ...state, people: { ...state.people, requests: { ...state.people.requests, [roleId]: { ...request, edits } } } } };
}

/** Why the owner may not approve the request as it stands, or null. */
export function approveAccessRequestRefusal(state: SetupState, personId: string, roleId: RoleId): string | null {
  const refusal = accessRequestRefusal(state, personId, roleId);
  if (refusal) return refusal;
  const block = accessRequestChecks(state, roleId).find((c) => c.blocks);
  return block ? block.text : null;
}

/**
 * The owner of the role decides a request: approve it as edited, or send it back to the first
 * administrator with a reason. On approval the people get access at once, the request is fixed,
 * and each difference from the proposal is written to the log.
 */
export function decideAccessRequest(
  state: SetupState,
  requestId: string,
  personId: string,
  outcome: AccessRequestOutcome,
  reason: string,
): SetupStep {
  const roleId = accessRequestRoleId(state, requestId);
  if (!roleId) return refuse('No such request.');
  const request = state.people.requests[roleId];
  if (!request) return refuse('No such request.');
  const trimmed = reason.trim();
  if (outcome === 'send-back') {
    const refusal = accessRequestRefusal(state, personId, roleId);
    if (refusal) return refuse(refusal);
    if (onIamPath(state)) return refuse(`Managed in ${state.iam?.tool ?? 'the IAM tool'}. Report a wrong assignment instead.`);
    if (!trimmed) return refuse('Give a reason to send the request back.');
    const next: AccessRequestState = {
      ...request,
      status: 'sent-back',
      reason: trimmed,
      decidedById: personId,
      decidedAt: peopleTime(state),
      edits: NO_OWNER_EDITS,
      history: [...request.history, { round: request.round, byId: personId, reason: trimmed }],
    };
    return {
      ok: true,
      next: bumped(state, { requests: { ...state.people.requests, [roleId]: next } }),
      log: {
        event: `${setupPersonWithRole(state, personId)} asked ${personName(request.sentById)} to change the ${roleName(roleId)} request on ${request.id}. Reason: ${trimmed.replace(/[.\s]+$/, '')}. Outcome: Nobody gets the ${roleName(roleId)} role yet. ${personName(request.sentById)} proposes it again or withdraws it.`,
        timestamp: peopleTime(state),
      },
    };
  }
  const refusal = approveAccessRequestRefusal(state, personId, roleId);
  if (refusal) return refuse(refusal);
  const rows = accessRequestRows(state, roleId).filter((r) => r.included);
  const changes = accessRequestDifferences(state, roleId);
  const holders: ApprovedHolder[] = rows.map((r) => ({ key: r.key, personId: r.personId, name: r.name, jobTitle: r.jobTitle, scope: r.scope, cover: r.cover, origin: r.origin }));
  const approved: AccessRequestState = { ...request, reopenedReason: null, status: 'approved', reason: trimmed, decidedById: personId, decidedAt: peopleTime(state), holders, changes };
  const accounts = [...state.accounts];
  for (const h of holders) {
    if (h.personId && !accounts.some((a) => a.personId === h.personId) && isConsolePerson(h.personId)) {
      accounts.push({ personId: h.personId, kind: 'member', since: state.stage + 1 });
    }
  }
  const iam = onIamPath(state);
  return {
    ok: true,
    next: { ...bumped(state, { requests: { ...state.people.requests, [roleId]: approved } }), accounts },
    log: {
      event: `${setupPersonWithRole(state, personId)} ${iam ? 'acknowledged' : 'approved'} ${joinAnd(holders.map((h) => h.name))} as ${roleName(roleId)} on ${request.id}, ${changes.length === 0 ? 'as proposed' : `${changes.length} ${changes.length === 1 ? 'difference' : 'differences'} from the proposal`}. Outcome: They hold the role and can sign in now.`,
      timestamp: peopleTime(state),
    },
    more: [
      ...changes.map((c) => ({ event: `${request.id}: difference from the proposal: ${c}`, timestamp: peopleTime(state) })),
      // PR 17 item 1 b: the role-gap request closes itself; decisions waiting past the role return to it.
      ...(setupRoleHolders(state, roleId).length === 0 && holders.length > 0
        ? [{ event: `REQ-GAP-${roleId} closed: the ${roleName(roleId)} role has a holder. Set-up decisions waiting for it return to it`, timestamp: peopleTime(state) }]
        : []),
    ],
  };
}

/** Path B: the role owner reports an assignment as wrong. It is logged and sent back to the IAM tool; nothing changes here. */
export function reportWrongAssignment(state: SetupState, requestId: string, personId: string, key: string, reason: string): SetupStep {
  const roleId = accessRequestRoleId(state, requestId);
  if (!roleId) return refuse('No such request.');
  if (!onIamPath(state)) return refuse('On the directory groups path the owner changes the request instead.');
  const request = state.people.requests[roleId];
  if (!request) return refuse('No such request.');
  const decider = accessRequestDeciderRoleId(roleId);
  if (!setupHolds(state, personId, decider)) return refuse(`Only the owner of the ${roleName(roleId)} role reports a wrong assignment.`);
  const row = accessRequestRows(state, roleId).find((r) => r.key === key);
  if (!row) return refuse('This person is not in the request.');
  const trimmed = reason.trim();
  if (!trimmed) return refuse('Say what is wrong with the assignment.');
  const tool = state.iam?.tool ?? 'the IAM tool';
  return {
    ok: true,
    next: bumped(state, {
      requests: { ...state.people.requests, [roleId]: { ...request, wrongAssignments: [...request.wrongAssignments, { key, reason: trimmed, byId: personId }] } },
    }),
    log: {
      event: `${request.id}: ${setupPersonWithRole(state, personId)} reported ${row.name} as a wrong ${roleName(roleId)} assignment, sent to ${tool}. Reason: ${trimmed}`,
      timestamp: peopleTime(state),
    },
  };
}

/** One line for the go-live record: what the role owners approved in stage 6. */
export function peopleApprovalProof(state: SetupState): string {
  const approved = peopleBoardRoleIds().filter((id) => state.people.requests[id]?.status === 'approved');
  const people = new Set(approved.flatMap((id) => confirmedMembers(state, id).map((h) => h.key))).size;
  const changes = approved.reduce((n, id) => n + (state.people.requests[id]?.changes.length ?? 0), 0);
  return `People approved by their role owners in stage 6: ${people} in ${approved.length} ${approved.length === 1 ? 'role' : 'roles'}, ${changes} ${changes === 1 ? 'difference' : 'differences'} from the proposal, each in the log`;
}

/* --- Closing the stage --- */

/** Why People cannot be approved yet, or null. Each role is approved, or its gap is listed for the sponsor in stage 8. */
export function completePeopleRefusal(state: SetupState): string | null {
  const block = peopleCloseChecks(state).find((c) => c.blocks);
  if (!block) return null;
  const open = peopleBoardRoleIds().filter((id) => ['not-sent', 'waiting', 'sent-back'].includes(peopleRowState(state, id)));
  if (open.length) return `Waiting on ${open.length} ${open.length === 1 ? 'role' : 'roles'}: ${joinAnd(open.map(roleName))}.`;
  return `${block.text}.`;
}

/** Every role with people is approved: People is approved and Digital employees opens. */
export function completePeopleStage(state: SetupState): SetupStep {
  const refusal = completePeopleRefusal(state);
  if (refusal) return refuse(refusal);
  const approved = approveSetupStage(state, 'people');
  if (!approved.ok) return approved;
  const holders = new Set(peopleBoardRoleIds().flatMap((id) => confirmedMembers(state, id).map((h) => h.key))).size;
  const gaps = peopleBoardRoleIds().filter((id) => ['no-group', 'no-people'].includes(peopleRowState(state, id)));
  return {
    ok: true,
    next: approved.next,
    log: {
      event: `People stage approved: ${holders} people approved by their role owners${gaps.length ? `. No people for ${joinAnd(gaps.map(roleName))}: listed for the sponsor in stage 8` : ''}`,
      timestamp: `${PEOPLE_LOG_DAY} · 16:00`,
    },
  };
}

/* ---------- Stage 7: Digital employees (K17, Iris EO-03, mockups e3 and s7) ---------- */

export const DIGITAL_LOG_DAY = 'Tue 9 Jun';

const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

/**
 * QA PR17 tessa5 item 2: the day a set-up log entry is written, read from the set-up clock at the
 * moment of writing ("Tue 9 Jun" in stage 7, "Wed 10 Jun" at go-live), never a fixed stage day.
 */
export function setupLogDay(state: Pick<SetupState, 'running' | 'stage' | 'goLive'>): string {
  const d = new Date(`${setupClockIso(state)}T00:00:00Z`);
  return `${SHORT_WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${SHORT_MONTHS[d.getUTCMonth()]}`;
}

/** The day an assignment was proposed: the clock's day when it was written. */
export function assignmentProposedDay(a: Pick<AssignmentCase, 'proposedDay'>): string {
  return a.proposedDay ?? DIGITAL_LOG_DAY;
}
/** The digital employees stage's day, as an ISO date. */
const DIGITAL_DAY_DATE = '2026-06-09';
export const RECOMMENDED_AT = '15:50';
export const RECOMMENDED_ON = '9 Jun';
const DATA_READ_ON = SNAPSHOT_AGREED_ON;

/**
 * Kiran 10.2: actions that always stay with people. A digital employee whose work ends in one of
 * them never moves up from "proposes only" for it.
 */
export const PEOPLE_ONLY_ACTIONS = ['payment-run-release', 'supplier-activation', 'supplier-bank-change'] as const;
export type PeopleOnlyAction = (typeof PEOPLE_ONLY_ACTIONS)[number];
export const PEOPLE_ONLY_REASON = 'Releasing payments, activating suppliers and changing bank details always stay with people.';

/** The only mode a digital employee may start in, and the only one before go-live (Kiran 9.6). */
export const STARTING_MODE = 'proposes-only' as const;

/** The systems a recommendation can need, with whether each is connected in this set-up. */
export function recommendSystems(state: Pick<SetupState, 'systems' | 'digital'>) {
  // SC-34: what the Admin connected in stage 3 and its owner approved.
  const connected = connectedSystemIds(state);
  const list: { id: SetupSystemId; name: string; connected: boolean }[] = [
    { id: 'erp', name: SETUP_SYSTEMS[0].name, connected: connected.includes('erp') },
    { id: 'invoice-intake', name: SETUP_SYSTEMS[1].name, connected: connected.includes('invoice-intake') },
    { id: 'sanctions-screening', name: SETUP_SYSTEMS[2].name, connected: state.digital.screeningApprovedById !== null },
    { id: 'customs-broker-feed', name: SETUP_SYSTEMS[3].name, connected: connected.includes('customs-broker-feed') },
    { id: 'erp-write-back', name: 'ERP write-back', connected: false },
    { id: 'bank-status-feed', name: 'Bank status feed', connected: false },
    { id: 'contract-store', name: 'Contract store', connected: false },
  ];
  return list;
}

const dataCount = (id: string) => SETUP_DATA_CHECKS.find((r) => r.id === id)?.count ?? 0;

/** Name, role and live or designed state: always read from the roster, never typed here. */
function rosterFacts(employeeId: string) {
  const p = DIGITAL_EMPLOYEES_ROSTER.find((x) => x.id === employeeId);
  if (!p) throw new Error(`No catalogue entry ${employeeId}`);
  return {
    employeeId,
    name: p.name.replace(' & ', ' and '),
    runsUnderRoleId: p.runsUnderRoleId,
    status: p.state === 'Live' ? ('live' as const) : ('designed' as const),
  };
}

const ERP_SOURCE = { source: 'From the ERP', date: DATA_READ_ON };

/** What each catalogue entry's work ends in that always stays with people (Kiran 10.2). */
export const CATALOGUE_PEOPLE_ONLY: Readonly<Record<string, readonly PeopleOnlyAction[]>> = {
  'emp-onboarding-assistant': ['supplier-activation', 'supplier-bank-change'],
  'emp-payment-assistant': ['payment-run-release'],
};

/**
 * What the catalogue declares for each digital employee that could work in Source to Pay: the
 * role's work it prepares and what stays with people, each tied to a role map step, the systems
 * it needs, and one signal from Norvik's data. Placeholder figures (decision D5). The role and
 * the live or designed state come from the roster.
 */
export const SETUP_CATALOGUE: readonly CatalogueEntry[] = [
  {
    ...rosterFacts('emp-match-assistant'),
    prepares: [
      { text: 'Three-way match', stepCode: '5.2' },
      { text: 'Tolerance and duplicate checks', stepCode: '5.1' },
      { text: 'Chasing receipts', stepCode: '5.2' },
      { text: 'Preparing exceptions', stepCode: '5.3' },
    ],
    staysWithPeople: [
      { text: 'Exceptions outside tolerance', stepCode: '5.3' },
      { text: 'Invoices without a purchase order', stepCode: '5.3' },
    ],
    needsSystemIds: ['erp', 'invoice-intake'],
    writes: false,
    signal: {
      text: `${SETUP_ERP_SEEDED_COUNTS.bills} invoices a week, 179 of them with a purchase order. 79 a week pass the match without a person.`,
      ...ERP_SOURCE,
    },
    maxMode: 'acts-within-limits',
  },
  {
    ...rosterFacts('emp-onboarding-assistant'),
    prepares: [
      { text: 'Supplier documents', stepCode: '2.3' },
      { text: 'Tax ID check', stepCode: '2.5' },
      { text: 'Sanctions screening', stepCode: '2.5' },
      { text: 'Duplicate supplier check', stepCode: '2.5' },
    ],
    staysWithPeople: [
      { text: 'The bank call-back', stepCode: '2.7' },
      { text: 'Activation', stepCode: '2.7' },
      { text: 'Bank detail changes', stepCode: '2.9' },
    ],
    needsSystemIds: ['erp', 'sanctions-screening'],
    writes: false,
    signal: {
      text: `9 new suppliers a month. ${dataCount('no-verified-bank')} active suppliers have no verified bank account and ${dataCount('no-tax-id')} have no tax ID.`,
      ...ERP_SOURCE,
    },
    // Its own checks may move up; activation and bank changes never do (CATALOGUE_PEOPLE_ONLY).
    maxMode: 'acts-within-limits',
  },
  {
    ...rosterFacts('emp-trade-compliance-analyst'),
    prepares: [
      { text: 'Landed cost check', stepCode: '5.4' },
      { text: 'Origin comparison', stepCode: '5.4' },
      { text: 'Requesting evidence', stepCode: '5.4' },
      { text: 'Preparing the claim', stepCode: '5.4' },
    ],
    staysWithPeople: [
      { text: 'Deciding origin', stepCode: '5.4' },
      { text: 'Approving the filing', stepCode: '5.4' },
    ],
    needsSystemIds: ['customs-broker-feed'],
    writes: false,
    signal: { text: '14 import entries a month, 3 last quarter with a duty difference.', source: 'From the purchase order data', date: DATA_READ_ON },
    maxMode: 'acts-within-limits',
  },
  {
    ...rosterFacts('emp-buying-assistant'),
    prepares: [
      { text: 'Draft purchase orders at agreed prices', stepCode: '3.1' },
      { text: 'Price check', stepCode: '3.1' },
      { text: 'Routing', stepCode: '3.1' },
    ],
    staysWithPeople: [
      { text: 'Orders with no agreed price', stepCode: '3.1' },
      { text: 'Approval above the buyer limit', stepCode: '3.1' },
    ],
    needsSystemIds: ['erp-write-back'],
    writes: true,
    signal: { text: '12 requisitions a day, 8 of them with an agreed price.', ...ERP_SOURCE },
    notYetNote: 'The Order stage is not going live yet.',
    maxMode: 'acts-within-limits',
  },
  {
    ...rosterFacts('emp-payment-assistant'),
    prepares: [
      { text: 'The payment proposal', stepCode: '6.1' },
      { text: 'Flagging a first payment to a changed bank account', stepCode: '6.2' },
      { text: 'Early payment discounts', stepCode: '6.1' },
    ],
    staysWithPeople: [
      { text: 'Payment release', stepCode: '6.2' },
      { text: 'Reconciliation', stepCode: '6.4' },
    ],
    needsSystemIds: ['bank-status-feed'],
    writes: false,
    signal: { text: 'One payment run a week, 186 invoices.', ...ERP_SOURCE },
    notYetNote: 'Payment release always stays with people.',
    maxMode: 'proposes-only',
  },
  {
    ...rosterFacts('emp-sourcing-analyst'),
    prepares: [{ text: 'Comparing quotes', stepCode: '2.1' }],
    staysWithPeople: [{ text: 'The supplier award', stepCode: '2.2' }],
    needsSystemIds: ['contract-store'],
    writes: false,
    signal: { text: `${dataCount('po-lines-no-category')} purchase order lines have no category.`, ...ERP_SOURCE },
    notYetNote: `${dataCount('po-lines-no-category')} purchase order lines have no category.`,
    maxMode: 'acts-within-limits',
  },
];

/** "Source to Pay 4.1" to "4.1". */
const stepCodeOf = (step: string) => step.replace(/^Source to Pay\s*/, '').trim();

/**
 * Designed digital employees on the roster with no entry above (Kiran 10.4: the Requisition
 * assistant and the Receiving assistant). Read from the roster at call time, so a roster entry
 * added later appears without a change here. Their steps come from the roster; nothing else is
 * typed for them, and they can never be proposed.
 */
function rosterOnlyDesignedEntries(): CatalogueEntry[] {
  const known = new Set(SETUP_CATALOGUE.map((c) => c.employeeId));
  const stepTitles = new Map(roleMapStages().flatMap((st) => st.steps.map((x) => [x.code, x.title] as const)));
  return DIGITAL_EMPLOYEES_ROSTER.filter((p) => p.state === 'Designed' && p.department !== 'Oversight' && !known.has(p.id)).map((p) => ({
    ...rosterFacts(p.id),
    prepares: p.steps.map(stepCodeOf).map((code) => ({ text: stepTitles.get(code) ?? `Step ${code}`, stepCode: code })),
    staysWithPeople: [],
    needsSystemIds: [],
    writes: false,
    signal: { text: p.healthNote ?? p.brief, source: 'From its job card', date: RECOMMENDED_ON },
    notYetNote: 'Needs a new kind of case before it can be assigned.',
    maxMode: 'proposes-only' as const,
  }));
}

/** The whole catalogue for set-up: the entries above and the designed ones only the roster names. */
export function setupCatalogue(): CatalogueEntry[] {
  return [...SETUP_CATALOGUE, ...rosterOnlyDesignedEntries()];
}

/**
 * Holders of a role for the recommendation: the people the role owner confirmed in People, or,
 * for a role with no request (no group yet), the holders in the role assignments.
 */
export function setupHolderCount(state: SetupState, roleId: RoleId): number {
  if (!state.running) return roleHolderIds(roleId).length;
  return setupRoleHolders(state, roleId).length;
}

/** A cover is named when the cover role has a holder, or the board sponsor covers. */
function hasCover(state: SetupState, roleId: RoleId): boolean {
  const { coverRoleId } = roleOwnerAndCover(roleId);
  return coverRoleId === null || setupHolderCount(state, coverRoleId) > 0;
}

type HolderOverrides = { holders?: Partial<Record<RoleId, number>> };

function recommendFor(state: SetupState, catalogue: readonly CatalogueEntry[], overrides: HolderOverrides = {}): Recommendation[] {
  const roles: Partial<Record<RoleId, { name: string; holders: number; hasCover: boolean }>> = {};
  for (const role of ROLES) {
    roles[role.id] = {
      name: role.name,
      holders: overrides.holders?.[role.id] ?? setupHolderCount(state, role.id),
      hasCover: hasCover(state, role.id),
    };
  }
  return recommendDigitalEmployees({
    catalogue,
    roleMap: roleMapStages(),
    roles,
    systems: recommendSystems(state),
    conflictPairs: CONFLICT_PAIRS,
    declined: state.digital.declined,
  });
}

/**
 * K17: the recommendations for this set-up, worked out by recommendDigitalEmployees from what the
 * earlier stages produced: the role holders (stage 2, then the role owners in stage 6), the
 * systems connected (stage 3) and the role map (stage 5). A pure function of the state: the same
 * state gives the same answer, and it changes when any of those inputs changes.
 */
export function setupRecommendations(state: SetupState, overrides: HolderOverrides = {}): Recommendation[] {
  return recommendFor(state, setupCatalogue(), overrides);
}

/** Roles in the role map that nothing in the catalogue runs under, designed ones included (the CFO role is the sponsor's and is left out). */
export function rolesNoDigitalEmployeeFits(): RoleId[] {
  const covered = new Set(setupCatalogue().map((c) => c.runsUnderRoleId));
  return unique(roleMapStages().flatMap((s) => s.roleIds)).filter((id) => !covered.has(id) && id !== 'cfo');
}

export function catalogueEntry(employeeId: string): CatalogueEntry | undefined {
  return setupCatalogue().find((c) => c.employeeId === employeeId);
}

/**
 * Roles a digital employee may run under (Kiran 9.6): the role the catalogue names first, then
 * every role that does the work of, or decides, a step it prepares.
 */
export function runUnderRoleOptions(employeeId: string): RoleId[] {
  const entry = catalogueEntry(employeeId);
  if (!entry) return [];
  const codes = new Set(entry.prepares.map((p) => p.stepCode));
  const owning = roleMapStages()
    .flatMap((st) => st.steps)
    .filter((st) => codes.has(st.code))
    .flatMap((st) => [st.workRoleId, ...st.decisions.filter((d) => !d.second).map((d) => d.roleId)])
    .filter((id): id is RoleId => id !== null);
  return unique([entry.runsUnderRoleId, ...owning]);
}

/** The recommendation for a digital employee as if it ran under `roleId`: the same rules, the same checks. */
export function evaluateUnderRole(state: SetupState, employeeId: string, roleId: RoleId): Recommendation | undefined {
  const entry = catalogueEntry(employeeId);
  if (!entry) return undefined;
  return recommendFor(state, [{ ...entry, runsUnderRoleId: roleId }])[0];
}

/* ----- Scope: all of the role's scope, or part of it ----- */

export interface AssignmentScope {
  /** 'all', 'entity:<legal entity>' or 'category:<category>'. */
  id: string;
  label: string;
  entities: string[] | 'all';
  categories: string[] | 'all';
}

/** "Norvik Technologies Inc. (US)" to "Norvik US". */
export function entityShortName(entity: string): string {
  const code = /\(([^)]+)\)\s*$/.exec(entity)?.[1];
  return code ? `Norvik ${code}` : entity;
}

/** The legal entities and categories of a role's holders now: its full scope. */
function roleScopeParts(state: SetupState, roleId: RoleId): { entities: string[]; categories: string[]; allCategories: boolean } {
  // QA: the role's approved scope, as its owner approved it in stage 6, when there is one.
  const approved = confirmedMembers(state, roleId).filter((h) => !h.cover);
  if (approved.length > 0) {
    const ents = approved.map((h) => h.scope.entities);
    const cats = approved.map((h) => h.scope.categories);
    const entities = ents.some((e) => e === 'all') ? [NORVIK_US] : unique(ents.flatMap((e) => (e === 'all' ? [] : e))).sort();
    const allCategories = cats.some((c) => c === 'all');
    const categories = allCategories ? [...PURCHASING_CATEGORIES] : unique(cats.flatMap((c) => (c === 'all' ? [] : c))).sort();
    return { entities, categories, allCategories };
  }
  const holders = setupRoleHolders(state, roleId);
  const keys = new Set(holders.map((h) => h.key));
  const entities = unique(holders.map((h) => NORVIK_DIRECTORY.person(h.key)?.entity ?? NORVIK_US)).sort();
  const scopes = setupMapping(state).proposals.filter((p) => p.roleId === roleId && keys.has(p.personKey)).map((p) => p.scope.categories);
  // A holder with every category gives the role every purchasing category; part of it is one of them.
  const allCategories = holders.length > 0 && (scopes.length < holders.length || scopes.some((c) => c === 'all'));
  const categories = allCategories ? [...PURCHASING_CATEGORIES] : unique(scopes.flatMap((c) => (c === 'all' ? [] : c))).sort();
  return { entities, categories, allCategories };
}

/** "All of its scope: Norvik US, every category". */
function fullScopeLabel(parts: { entities: string[]; categories: string[]; allCategories: boolean }): string {
  if (parts.entities.length === 0) return "All of the role's scope";
  const cats = parts.allCategories ? ', every category' : parts.categories.length ? ` · ${joinAnd(parts.categories)}` : '';
  return `All of its scope: ${joinAnd(parts.entities.map(entityShortName))}${cats}`;
}

/**
 * The scopes the Admin may choose for a digital employee under `roleId`: the role's full scope,
 * then each legal entity, then each purchasing category of its holders. Never wider than the role.
 */
export function roleScopeOptions(state: SetupState, roleId: RoleId): AssignmentScope[] {
  const parts = roleScopeParts(state, roleId);
  const out: AssignmentScope[] = [{ id: 'all', label: fullScopeLabel(parts), entities: 'all', categories: 'all' }];
  if (parts.entities.length > 1) {
    for (const e of parts.entities) out.push({ id: `entity:${e}`, label: `${entityShortName(e)} only`, entities: [e], categories: 'all' });
  }
  if (parts.categories.length > 1) {
    for (const c of parts.categories) out.push({ id: `category:${c}`, label: `${c} only`, entities: 'all', categories: [c] });
  }
  return out;
}

/* ----- Proposals and the role owner's case ----- */

export type AssignmentStatus = 'waiting' | 'approved' | 'declined' | 'sent-back' | 'withdrawn';

export interface AssignmentCase {
  id: string;
  employeeId: string;
  /** The role it would run under: the recommended one, or the one the Admin chose. */
  roleId: RoleId;
  /** The role the catalogue recommends it under. */
  recommendedRoleId: RoleId;
  scope: AssignmentScope;
  mode: typeof STARTING_MODE;
  /** The recommendation's inputs under `roleId`, as the Admin saw them when proposing. */
  inputsKey: string;
  proposedById: string;
  proposedAt: string;
  status: AssignmentStatus;
  /** What the Admin changed from the recommendation, in words. Empty when proposed as recommended. */
  changes: string[];
  /** Inputs that fell short when it was proposed: the role owner sees each as a warning. */
  shortfalls: string[];
  decidedById: string | null;
  reason: string;
  /** The proposal to move it up from "proposes only"; decided by a second person. */
  moveUp: MoveUpCase | null;
  /**
   * Access spec section 12: the steps it acts on within limits (`DIGITAL_EMPLOYEE_STEPS` ids), set
   * when a move-up is approved. Every other step it proposes; a people-only step never appears here.
   */
  actsWithinLimitsFor?: string[];
  /** QA PR16 2b: the ISO day it was approved, when that was after go-live (the late path). */
  approvedAfterGoLiveIso?: string;
  /** QA PR18 item 2: approved after the first cycle ran, so it works from the next cycle; the first cycle's facts stand. */
  fromNextCycle?: true;
  /** QA PR17 tessa5 item 2: the set-up clock's day when it was proposed ("Wed 10 Jun" at go-live). Absent: stage 7's day. */
  proposedDay?: string;
}

/**
 * Iris 9 Dec point 6: a workspace assignment's mode, from its own record, never the profile's seed
 * mode. "Acts within limits" for the steps `actsWithinLimitsFor` names once a move-up is approved;
 * "proposes only" until then. Screens pass this to `modeView`.
 */
export function assignmentMode(a: Pick<AssignmentCase, 'moveUp' | 'actsWithinLimitsFor'>): { mode: 'acts-within-limits' | 'proposes-only'; actsWithinLimitsFor?: string[] } {
  return a.moveUp?.status === 'approved' && a.actsWithinLimitsFor
    ? { mode: 'acts-within-limits', actsWithinLimitsFor: a.actsWithinLimitsFor }
    : { mode: 'proposes-only' };
}

/** What the Admin proposes: a digital employee, the role it runs under and its scope (default: the role's full scope). */
export interface AssignmentProposal {
  employeeId: string;
  roleId: RoleId;
  scopeId?: string;
}

/** The Admin proposes; the decider comes from the owner rule (resolveOwnerDecider): the owner of the role. */
export function assignmentDeciderRoleId(roleId: RoleId): RoleId {
  // The same rule as every set-up request about a role (setupRequestDecider).
  return accessRequestDeciderRoleId(roleId);
}

/**
 * Who decides a move-up (access spec section 12): the owner of the role it runs under; when the
 * proposer holds the owner role, the owner's role above. Left out, the proposer is the owner.
 */
export function moveUpDeciderRoleId(roleId: RoleId, proposerRoleIds: readonly RoleId[] = [ROLES_BY_ID[roleId].ownerRoleId]): RoleId {
  return resolveOwnerDecider(roleId, proposerRoleIds).decidingRoleId;
}

/** The roles a person holds as set-up holds them (the seed outside set-up). */
export function setupHeldRoleIds(state: SetupState, personId: string): RoleId[] {
  return ROLES.filter((r) => setupHolds(state, personId, r.id)).map((r) => r.id);
}

/** The person as `can()` reads them: outside set-up the seed; during set-up the roles set-up gives them, in full scope. */
export function setupAccessPerson(state: SetupState, personId: string): AccessPerson {
  if (!state.running) return { id: personId };
  return {
    id: personId,
    borrowedAssignments: setupHeldRoleIds(state, personId).map((roleId) => ({
      personId,
      roleId,
      scope: { stages: 'all', categories: 'all', entities: 'all' },
      // Kiran section 13: the contract's holder and a holder proposed by hand are exceptions.
      source: setupExceptionHoldingOf(state, roleId, personId) ? ('exception' as const) : ('directory' as const),
    })),
  };
}

/**
 * QA connectors-fix2 item 1: a digital employee's state in this workspace, read from its
 * assignments and readiness, never from the seeded roster. Live only when assigned, approved, not
 * paused, every system it needs connected here, and the organisation has gone live.
 */
export function workspaceEmployeeState(state: SetupState, employeeId: string): { live: boolean; label: string } {
  const working = workingAssignments(state).find((a) => a.employeeId === employeeId);
  if (working) {
    const notReady = notReadyLine(state, employeeId, working.roleId);
    if (notReady) return { live: false, label: notReady };
    return state.goLive.carriedOutById ? { live: true, label: 'Live' } : { live: false, label: 'Assigned, works from go-live' };
  }
  const entry = catalogueEntry(employeeId);
  if (!entry || entry.status === 'designed') return { live: false, label: 'Designed, not assigned' };
  return { live: false, label: notReadyLine(state, employeeId) ?? 'Not assigned' };
}

/** The catalogue id of a digital employee the flow names. */
export function catalogueIdNamed(name: string): string | null {
  return rosterEntry(name)?.id ?? setupCatalogue().find((c) => c.name === name)?.employeeId ?? null;
}

/**
 * QA PR16 2b: the ISO day a live digital employee went live in this workspace: go-live, or later
 * when it was approved after go-live or a system it needs was connected after go-live.
 */
export function liveSinceIso(state: SetupState, employeeId: string): string {
  const days = [GO_LIVE_DAY_ISO];
  const approved = state.digital.assignments.find((a) => a.employeeId === employeeId && a.status === 'approved');
  if (approved?.approvedAfterGoLiveIso) days.push(approved.approvedAfterGoLiveIso);
  const needs: readonly string[] = catalogueEntry(employeeId)?.needsSystemIds ?? [];
  for (const l of state.systems.late ?? []) if (l.status === 'approved' && needs.includes(l.systemId)) days.push(l.raisedIso.slice(0, 10));
  return days.sort().at(-1) ?? GO_LIVE_DAY_ISO;
}

/** The digital employees live in this workspace: what "Digital employees running" and every "· live" chip count. */
export function workspaceLiveEmployeeIds(state: SetupState): string[] {
  return workingAssignments(state).map((a) => a.employeeId).filter((id) => workspaceEmployeeState(state, id).live);
}

/** The open or approved case for a digital employee, if one exists. */
export function assignmentFor(state: Pick<SetupState, 'digital'>, employeeId: string): AssignmentCase | undefined {
  return state.digital.assignments.find((a) => a.employeeId === employeeId && (a.status === 'waiting' || a.status === 'approved'));
}

/** The latest case for a digital employee, whatever its state. */
export function latestAssignment(state: Pick<SetupState, 'digital'>, employeeId: string): AssignmentCase | undefined {
  return [...state.digital.assignments].reverse().find((a) => a.employeeId === employeeId);
}

/**
 * QA (connectors per workspace, item 2): the systems a digital employee needs that this set-up has
 * not connected, by name. Under `roleId` when given, else under the role the catalogue names.
 */
export function missingSystemNames(state: SetupState, employeeId: string, roleId?: RoleId): string[] {
  const entry = catalogueEntry(employeeId);
  if (!entry) return [];
  const rec = evaluateUnderRole(state, employeeId, roleId ?? entry.runsUnderRoleId);
  return rec?.missingSystems.map((s) => s.name) ?? [];
}

/** Iris 9 Dec point 7: the state's name, the same on the stage page, go-live checklist, Organisation and daily pages. */
export const READY_WHEN_CONNECTED = 'Ready when a system is connected';

/** "Ready when a system is connected: Customs broker feed", or null when every system it needs is connected. */
export function notReadyLine(state: SetupState, employeeId: string, roleId?: RoleId): string | null {
  const names = missingSystemNames(state, employeeId, roleId);
  return names.length ? `${READY_WHEN_CONNECTED}: ${joinAnd(names)}` : null;
}

/** The section that proposes connecting a system left out at set-up (Iris 9 Dec point 7). */
export const SYSTEMS_LEFT_OUT_TITLE = 'Systems left out at set-up';

/** The hint's last sentence once stage 3 is sent: the page links it to "Systems left out at set-up". */
export const NOT_READY_CONNECT_LATER = `Propose connecting it in Systems, under "${SYSTEMS_LEFT_OUT_TITLE}".`;

/** What to do about it: where the missing system is connected, and why it was left out when it was. */
export function notReadyHelp(state: SetupState, employeeId: string, roleId?: RoleId): string | null {
  const line = notReadyLine(state, employeeId, roleId);
  if (!line) return null;
  const names = missingSystemNames(state, employeeId, roleId);
  const leftOut = CONNECTABLE_SYSTEMS.filter((c) => names.includes(c.system.name) && systemConnection(state, c.id)?.leftOutReason).map(
    (c) => `${c.system.name} was left out in Systems. Reason: ${systemConnection(state, c.id)?.leftOutReason ?? ''}`,
  );
  const waiting = CONNECTABLE_SYSTEMS.flatMap((c) => {
    const open = names.includes(c.system.name) ? lateConnectionFor(state, c.id) : undefined;
    return open ? [`${c.system.name} is sent for approval as ${open.id}, waiting for the ${roleName(open.approverRoleId)}.`] : [];
  });
  const where = names.includes(SETUP_SYSTEMS[2].name)
    ? `Connect ${SETUP_SYSTEMS[2].name} on this page first.`
    : waiting.length
      ? waiting.join(' ')
      : state.systems.sentIds
        ? NOT_READY_CONNECT_LATER
        : 'Connect it in Systems (stage 3).';
  return `${line}. ${leftOut.length ? `${leftOut.join('. ')}. ` : ''}${where}`;
}

/** The refusal for someone who is not an Admin: only an Admin proposes an assignment (Kiran 9.6). */
export const PROPOSE_ADMIN_ONLY = 'Only an Admin proposes. The role owner decides.';

/** Why `personId` may not propose this, or null. Designed digital employees are never proposed. */
export function proposeRefusal(state: SetupState, personId: string, proposal: AssignmentProposal): string | null {
  const entry = catalogueEntry(proposal.employeeId);
  if (!entry) return 'Not in the catalogue.';
  if (entry.status === 'designed') return 'Designed, not live. It cannot be proposed until it is live.';
  const open = assignmentFor(state, proposal.employeeId);
  if (open) return open.status === 'approved' ? 'Already assigned.' : 'Already proposed to the role owner.';
  if (!setupHolds(state, personId, 'admin')) return PROPOSE_ADMIN_ONLY;
  if (state.stage < PEOPLE_CONFIRMED_IN_STAGE) return 'Opens once People is approved.';
  if (!runUnderRoleOptions(proposal.employeeId).includes(proposal.roleId)) {
    return `Only a role that owns steps the ${entry.name} prepares can be chosen.`;
  }
  const rec = evaluateUnderRole(state, proposal.employeeId, proposal.roleId);
  if (!rec) return 'Not in the catalogue.';
  if (setupHolderCount(state, proposal.roleId) === 0) {
    return `Nobody holds the ${roleName(proposal.roleId)} role, so nobody would receive its cases.`;
  }
  if (rec.coversN === 0) return `It prepares none of the ${roleName(proposal.roleId)} role's steps.`;
  const scopeId = proposal.scopeId ?? 'all';
  if (!roleScopeOptions(state, proposal.roleId).some((o) => o.id === scopeId)) return "Choose a scope within the role's scope.";
  // Access spec section 14.1: the organisation's gate in front of the assignment layer. The card
  // reads "Not enabled for Norvik" and offers the Admin "Enable", after which proposing works.
  if (!isEnabledIn(state, proposal.employeeId)) return notEnabledRefusal(entry.name, 'proposed');
  return null;
}

/** What a proposal changes from the recommendation, in words, and what falls short. Nothing is stored. */
export function proposalDifferences(
  state: SetupState,
  proposal: AssignmentProposal,
): { changes: string[]; shortfalls: string[]; scope: AssignmentScope | undefined; rec: Recommendation | undefined } {
  const entry = catalogueEntry(proposal.employeeId);
  const rec = evaluateUnderRole(state, proposal.employeeId, proposal.roleId);
  const options = roleScopeOptions(state, proposal.roleId);
  const scope = options.find((o) => o.id === (proposal.scopeId ?? 'all'));
  const changes: string[] = [];
  if (entry && proposal.roleId !== entry.runsUnderRoleId) {
    changes.push(`Runs under ${roleName(proposal.roleId)}, not ${roleName(entry.runsUnderRoleId)} as recommended`);
  }
  if (scope && scope.id !== 'all') changes.push(`Scope narrowed to ${scope.label}. The role's full scope is ${lowerFirst(options[0].label)}`);
  const shortfalls = rec ? rec.checks.filter((c) => !c.passed).map((c) => `${c.label}: ${c.value}`) : [];
  return { changes, shortfalls, scope, rec };
}

/**
 * The Admin proposes: exactly one case for the owner of the role it would run under. As
 * recommended, or with changes (another role that owns steps it prepares, a narrower scope).
 * Nothing runs and nothing is assigned until the owner approves; it starts in "proposes only".
 */
export function proposeAssignment(state: SetupState, personId: string, proposal: AssignmentProposal, nowIso?: string): SetupStep {
  const refusal = proposeRefusal(state, personId, proposal);
  if (refusal) return refuse(refusal);
  const entry = catalogueEntry(proposal.employeeId)!;
  const { changes, shortfalls, scope, rec } = proposalDifferences(state, proposal);
  if (!scope || !rec) return refuse('Not in the catalogue.');
  const n = state.digital.assignments.length;
  const id = `ASG-${String(n + 1).padStart(4, '0')}`;
  // QA PR18 t3 B: after go-live a proposal is made on the console's clock (the first day's), so
  // its time limit, the Inbox and Cases all count from when it was really sent. During set-up
  // the stage's own times stand.
  const liveAt = state.goLive.carriedOutById && nowIso ? nowIso : null;
  const proposedAt = liveAt ? liveAt.slice(11, 16) : addMinutes('15:52', n * 4);
  const decider = assignmentDeciderRoleId(proposal.roleId);
  const holder = setupRoleHolderIds(state, decider)[0];
  const assignment: AssignmentCase = {
    id,
    employeeId: entry.employeeId,
    roleId: proposal.roleId,
    recommendedRoleId: entry.runsUnderRoleId,
    scope,
    mode: STARTING_MODE,
    inputsKey: rec.inputsKey,
    proposedById: personId,
    proposedAt,
    proposedDay: liveAt ? dayShort(liveAt.slice(0, 10)) : setupLogDay(state),
    status: 'waiting',
    changes,
    shortfalls,
    decidedById: null,
    reason: '',
    moveUp: null,
  };
  const how = changes.length ? `with changes: ${changes.join('; ')}` : 'as recommended';
  const warn = shortfalls.length ? `. Not all inputs are met, and the owner sees it: ${shortfalls.join('; ')}` : '';
  return {
    ok: true,
    next: { ...state, digital: { ...state.digital, assignments: [...state.digital.assignments, assignment] } },
    log: {
      event: `${id}: ${setupPersonWithRole(state, personId)} proposed the ${entry.name} for the ${roleName(proposal.roleId)} role ${how}, in "proposes only", and sent it to ${holder ? `${setupPersonWithRole(state, holder)}, owner of the role` : `${deciderWords(state, decider)}, for the owner of the role`}${warn}`,
      timestamp: `${assignment.proposedDay} · ${proposedAt}`,
    },
  };
}

/* ---------- Access spec section 14: enabled for the organisation ---------- */

/** The reason the set-up tour gives when it enables a digital employee before proposing it. */
export const SETUP_TOUR_ENABLE_REASON = 'Recommended for this role at set-up; enabled so it can be proposed to the role owner.';

/** May `personId` enable digital employees here? Section 14.2: the Admin alone, with a reason. */
export function enableEmployeeRefusal(state: SetupState, personId: string, employeeId: string, liveNow = false): string | null {
  const entry = catalogueEntry(employeeId);
  if (!entry) return 'Not in the catalogue.';
  // `liveNow`: a designed one made live in this state (the Demo controls' switch-on).
  if (entry.status === 'designed' && !liveNow) return DESIGNED_CANNOT_ENABLE;
  if (isEnabledIn(state, employeeId)) return `Already ${enabledForLabel().charAt(0).toLowerCase()}${enabledForLabel().slice(1)}.`;
  // Section 14.2 through can(): the Admin alone (during set-up, the roles set-up gives the person).
  const access = can(setupAccessPerson(state, personId), 'agent.enable');
  return access.allowed ? null : access.reason;
}

/** "Tue 9 Jun · 15:50" from an ISO local time, or the set-up clock's day. */
function enablementTimestamp(state: SetupState, nowIso?: string): string {
  return nowIso ? `${dayShort(nowIso)} · ${nowIso.slice(11, 16)}` : `${setupLogDay(state)} · 15:50`;
}

/**
 * Section 14.2: the Admin enables a digital employee for the organisation, with a reason. No second
 * person: enabling grants no access and starts nothing. The role owner still decides any assignment,
 * and a former assignment paused by a disable stays paused until its owner approves resuming it.
 */
export function enableEmployee(state: SetupState, personId: string, employeeId: string, reason: string, nowIso?: string, liveNow = false): SetupStep {
  const refusal = enableEmployeeRefusal(state, personId, employeeId, liveNow);
  if (refusal) return refuse(refusal);
  const trimmed = reason.trim();
  if (!trimmed) return refuse('Give a reason to enable it.');
  const entry = catalogueEntry(employeeId)!;
  const before = state.enabledEmployees[employeeId];
  const timestamp = enablementTimestamp(state, nowIso);
  const at = nowIso ?? isoFromDateLabel(timestamp, `${setupClockIso(state)}T15:50`) ?? `${setupClockIso(state)}T15:50`;
  const paused = before?.paused ?? [];
  const waiting = paused.filter((p) => !p.resumedById).length;
  return {
    ok: true,
    next: { ...state, enabledEmployees: { ...state.enabledEmployees, [employeeId]: { enabled: true, by: personId, at, reason: trimmed, ...(paused.length ? { paused } : {}) } } },
    log: {
      event: `${setupPersonWithRole(state, personId)} enabled the ${entry.name} for ${ORGANISATION_SHORT_NAME}. Reason: ${trimmed}. Nothing is assigned or runs until a role owner approves${waiting ? `; ${waiting} former ${waiting === 1 ? 'assignment stays' : 'assignments stay'} paused` : ''}`,
      timestamp,
    },
  };
}

/** Why `personId` may not withdraw the proposal, or null. Only an Admin withdraws, only while it waits. */
export function withdrawAssignmentRefusal(state: SetupState, personId: string, caseId: string): string | null {
  const c = state.digital.assignments.find((a) => a.id === caseId);
  if (!c) return 'No such case.';
  if (c.status !== 'waiting' && c.status !== 'sent-back') return 'Only a proposal that waits for the role owner, or one its owner asked to change, can be withdrawn.';
  if (!setupHolds(state, personId, 'admin')) return 'Only an Admin withdraws a proposal.';
  return null;
}

/** The Admin withdraws a proposal: the owner's case is removed from what waits for them. */
export function withdrawAssignment(state: SetupState, personId: string, caseId: string): SetupStep {
  const refusal = withdrawAssignmentRefusal(state, personId, caseId);
  if (refusal) return refuse(refusal);
  const c = state.digital.assignments.find((a) => a.id === caseId)!;
  const name = catalogueEntry(c.employeeId)?.name ?? c.employeeId;
  return {
    ok: true,
    next: {
      ...state,
      digital: { ...state.digital, assignments: state.digital.assignments.map((a) => (a.id === caseId ? { ...a, status: 'withdrawn' as const } : a)) },
    },
    log: {
      event: `${c.id}: ${setupPersonWithRole(state, personId)} withdrew the proposal of the ${name} for the ${roleName(c.roleId)} role. The owner's case is closed`,
      timestamp: `${setupLogDay(state)} · ${addMinutes(c.proposedAt, 2)}`,
    },
  };
}

/** Why `personId` may not set this recommendation aside ("Not now"), or null. */
export function declineRecommendationRefusal(state: SetupState, personId: string, rec: Pick<Recommendation, 'employeeId'>): string | null {
  if (assignmentFor(state, rec.employeeId)) return 'It is with the role owner.';
  if (!setupHolds(state, personId, 'admin')) return 'Only an Admin sets a recommendation aside here.';
  return null;
}

/** "Not now", with a reason: it returns only when one of its inputs changes. */
export function declineRecommendation(
  state: SetupState,
  personId: string,
  rec: Pick<Recommendation, 'employeeId' | 'name' | 'roleName' | 'inputsKey'>,
  reason: string,
): SetupStep {
  const refusal = declineRecommendationRefusal(state, personId, rec);
  if (refusal) return refuse(refusal);
  const trimmed = reason.trim();
  if (!trimmed) return refuse('Give a reason for "Not now".');
  return {
    ok: true,
    next: {
      ...state,
      digital: {
        ...state.digital,
        declined: [...state.digital.declined, { employeeId: rec.employeeId, inputsKey: rec.inputsKey, reason: trimmed, byId: personId }],
      },
    },
    log: {
      event: `${setupPersonWithRole(state, personId)} chose "Not now" for the ${rec.name} under the ${rec.roleName} role. Reason: ${trimmed}`,
      timestamp: `${setupLogDay(state)} · 15:55`,
    },
  };
}

/** Why `personId` may not decide the assignment case, or null. The Admin never approves. */
export function decideAssignmentRefusal(state: SetupState, personId: string, caseId: string): string | null {
  const c = state.digital.assignments.find((a) => a.id === caseId);
  if (!c) return 'No such case.';
  if (c.status === 'withdrawn') return 'The Admin withdrew this proposal.';
  if (c.status !== 'waiting') return 'This case is decided.';
  // One function answers who decides a request about a role (stages 2, 6 and 7, the Inbox).
  const decider = setupRequestDecider(state, c.roleId);
  if (!decider.personIds.includes(personId)) {
    const holder = decider.personIds[0];
    return `Only the owner of the ${roleName(c.roleId)} role, the ${roleName(decider.roleId)}${holder ? ` ${personName(holder)}` : ''}, decides.`;
  }
  return null;
}

export type AssignmentOutcome = 'approve' | 'send-back' | 'decline';

/**
 * The role owner's decision on an assignment case, and the only way one is decided: the set-up
 * page and, later, an Inbox case page both call this. Approve (in "proposes only"), send back to
 * the Admin to change, or decline. A reason is required to send back or decline. A decline hides
 * the recommendation until one of its inputs changes.
 */
export function decideAssignment(
  state: SetupState,
  personId: string,
  caseId: string,
  outcome: AssignmentOutcome,
  reason: string,
): SetupStep {
  const refusal = decideAssignmentRefusal(state, personId, caseId);
  if (refusal) return refuse(refusal);
  const trimmed = reason.trim();
  if (outcome === 'decline' && !trimmed) return refuse('Give a reason to decline.');
  if (outcome === 'send-back' && !trimmed) return refuse('Give a reason to send it back.');
  const c = state.digital.assignments.find((a) => a.id === caseId)!;
  if (outcome === 'approve') {
    // Access spec section 14.1: a disabled digital employee is never approved for a role.
    if (!isEnabledIn(state, c.employeeId)) return refuse(notEnabledRefusal(catalogueEntry(c.employeeId)?.name ?? c.employeeId, 'approved'));
    const notReady = notReadyLine(state, c.employeeId, c.roleId);
    if (notReady) return refuse(`${notReady}. Send it back or decline it.`);
  }
  const name = catalogueEntry(c.employeeId)?.name ?? c.employeeId;
  const status: AssignmentStatus = outcome === 'approve' ? 'approved' : outcome === 'decline' ? 'declined' : 'sent-back';
  const lateIso = outcome === 'approve' && state.goLive.carriedOutById ? setupClockIso(state) : undefined;
  const nextCycle = outcome === 'approve' && state.goLive.firstCycleRan;
  const assignments = state.digital.assignments.map((a) =>
    a.id === caseId
      ? { ...a, status, decidedById: personId, reason: trimmed, ...(lateIso ? { approvedAfterGoLiveIso: lateIso } : {}), ...(nextCycle ? { fromNextCycle: true as const } : {}) }
      : a,
  );
  // QA PR18 item 2: approving the Exceptions analyst after the first cycle closes the request "Assign one?".
  const closesRequest = nextCycle && c.employeeId === EXCEPTIONS_EMPLOYEE_ID && noExceptionsCheckRequest(state) !== null;
  const declined =
    outcome === 'decline'
      ? [...state.digital.declined, { employeeId: c.employeeId, inputsKey: c.inputsKey, reason: trimmed, byId: personId }]
      : state.digital.declined;
  const event =
    outcome === 'approve'
      ? `${c.id}: ${setupPersonWithRole(state, personId)} approved the ${name} under the ${roleName(c.roleId)} role, ${lowerFirst(c.scope.label)}, in "proposes only" ${nextCycle ? 'from the next cycle' : 'from go-live'}`
      : outcome === 'decline'
        ? `${c.id}: ${setupPersonWithRole(state, personId)} declined the ${name} for the ${roleName(c.roleId)} role. Reason: ${trimmed}`
        : `${c.id}: ${setupPersonWithRole(state, personId)} sent the proposal of the ${name} back to ${setupPersonWithRole(state, c.proposedById)} to change. Reason: ${trimmed}`;
  return {
    ok: true,
    next: { ...state, digital: { ...state.digital, assignments, declined } },
    log: { event, timestamp: `${setupLogDay(state)} · ${addMinutes(c.proposedAt, 38)}` },
    ...(closesRequest
      ? {
          more: [
            {
              event: `${NO_EXCEPTIONS_CHECK_REQUEST_ID} closed: the ${name} checks invoice exceptions from the next cycle. Until then the first cycle's unmatched invoices stay in the AP team's worklist in the ERP`,
              timestamp: `${setupLogDay(state)} · ${addMinutes(c.proposedAt, 38)}`,
            },
          ],
        }
      : {}),
  };
}

/** Undoes a decision within its 10 seconds: the case waits for the role owner again. */
export function undoAssignmentDecision(state: SetupState, personId: string, caseId: string): SetupStep {
  const c = state.digital.assignments.find((a) => a.id === caseId);
  if (!c || c.status === 'waiting' || c.status === 'withdrawn' || c.decidedById !== personId || c.moveUp) return refuse('Nothing to undo.');
  if (latestAssignment(state, c.employeeId)?.id !== c.id) return refuse('Nothing to undo.');
  return {
    ok: true,
    next: {
      ...state,
      digital: {
        ...state.digital,
        assignments: state.digital.assignments.map((a) =>
          a.id === caseId ? { ...a, status: 'waiting' as const, decidedById: null, reason: '' } : a,
        ),
        declined: state.digital.declined.filter((d) => !(d.employeeId === c.employeeId && d.inputsKey === c.inputsKey && d.byId === personId)),
      },
    },
    log: { event: `${c.id}: ${setupPersonWithRole(state, personId)} undid the decision`, timestamp: `${setupLogDay(state)} · ${addMinutes(c.proposedAt, 38)}` },
  };
}

/* ----- EO-03: the state of each row, and the counters ----- */

export type DigitalRowState =
  | { kind: 'designed' }
  | { kind: 'not-yet' }
  | { kind: 'not-proposed' }
  | { kind: 'needs-system' }
  | { kind: 'not-now'; reason: string; byId: string }
  | { kind: 'proposed'; assignment: AssignmentCase }
  | { kind: 'assigned'; assignment: AssignmentCase }
  | { kind: 'sent-back'; assignment: AssignmentCase }
  | { kind: 'declined'; assignment: AssignmentCase };

/**
 * Where a recommendation stands, from "Not proposed" to "Assigned" (EO-03). Assigned only after
 * the role owner approved; a decline or "Not now" holds only while the inputs are the same.
 */
export function digitalRowState(state: SetupState, rec: Recommendation): DigitalRowState {
  if (rec.status === 'designed') return { kind: 'designed' };
  const last = latestAssignment(state, rec.employeeId);
  if (last?.status === 'waiting') return { kind: 'proposed', assignment: last };
  if (last?.status === 'approved') return { kind: 'assigned', assignment: last };
  if (last?.status === 'sent-back') return { kind: 'sent-back', assignment: last };
  if (last?.status === 'declined') {
    const now = evaluateUnderRole(state, rec.employeeId, last.roleId);
    if (now && now.inputsKey === last.inputsKey) return { kind: 'declined', assignment: last };
  }
  const notNow = [...state.digital.declined]
    .reverse()
    .find(
      (d) =>
        d.employeeId === rec.employeeId &&
        d.inputsKey === rec.inputsKey &&
        !state.digital.assignments.some((a) => a.employeeId === d.employeeId && a.status === 'declined' && a.decidedById === d.byId && a.inputsKey === d.inputsKey),
    );
  if (notNow) return { kind: 'not-now', reason: notNow.reason, byId: notNow.byId };
  if (rec.group === 'not-yet') return { kind: 'not-yet' };
  if (rec.group === 'ready-when') return { kind: 'needs-system' };
  return { kind: 'not-proposed' };
}

/** "N recommended · N proposed · N assigned": counted from the state, never typed. Opens at 0 assigned. */
export function digitalCounts(state: SetupState): { recommended: number; proposed: number; assigned: number } {
  const recs = setupRecommendations(state).filter((r) => r.status === 'live' && r.group !== 'not-yet');
  return {
    recommended: recs.length,
    proposed: state.digital.assignments.filter((a) => a.status === 'waiting').length,
    assigned: state.digital.assignments.filter((a) => a.status === 'approved').length,
  };
}

/** A candidate in "Which digital employee for this role?" (s7). */
export interface RoleCandidate {
  rec: Recommendation;
  /** The catalogue recommends it under this role. */
  recommended: boolean;
  /** Why it is not the first recommendation for this role; null for the first. */
  whyNotFirst: string | null;
}

/**
 * Every digital employee that prepares at least one of the role's steps, evaluated under that
 * role: the recommended one first, then the others with why each is not the first.
 */
export function roleCandidates(state: SetupState, roleId: RoleId): RoleCandidate[] {
  const recs = setupCatalogue()
    .filter((e) => e.runsUnderRoleId === roleId || runUnderRoleOptions(e.employeeId).includes(roleId))
    .map((e) => ({ entry: e, rec: evaluateUnderRole(state, e.employeeId, roleId) }))
    .filter((x): x is { entry: CatalogueEntry; rec: Recommendation } => !!x.rec && (x.rec.coversN > 0 || x.entry.runsUnderRoleId === roleId));
  const rank = (x: { entry: CatalogueEntry; rec: Recommendation }) =>
    (x.entry.status === 'designed' ? 100 : 0) + (x.entry.runsUnderRoleId === roleId ? 0 : 10) + (x.rec.group === 'ready' ? 0 : x.rec.group === 'ready-when' ? 1 : 2);
  const sorted = [...recs].sort((a, b) => rank(a) - rank(b) || b.rec.coversN - a.rec.coversN);
  return sorted.map((x, i) => {
    let why: string | null = null;
    if (i > 0 || x.rec.group === 'not-yet') {
      if (x.entry.status === 'designed') why = 'Designed, not live. Cannot be proposed until it is live.';
      else if (x.entry.runsUnderRoleId !== roleId) why = `The catalogue recommends it under ${roleName(x.entry.runsUnderRoleId)}.`;
      else if (x.rec.reason) why = x.rec.reason;
      else if (x.rec.missingSystems.length) why = `Waits for ${joinAnd(x.rec.missingSystems.map((s) => lowerFirst(s.name)))}.`;
      else if (i > 0) why = `Prepares fewer of this role's steps than the ${sorted[0].rec.name}.`;
    }
    return { rec: x.rec, recommended: x.entry.runsUnderRoleId === roleId, whyNotFirst: why };
  });
}

/* ----- Move-up ----- */

/** What a move-up names besides the digital employee: the steps it covers, its limit, a note, and when. */
export interface MoveUpProposal {
  /** `DIGITAL_EMPLOYEE_STEPS` ids. Left out: every step it may act on alone. */
  coversSteps?: string[];
  /** "Duty differences up to $1,000". */
  limit?: string;
  /** "The Trade compliance lead asked for it": who asked, as a note on the case. */
  note?: string;
  /** The log time, "Mon 27 Jul · 09:10". Left out: the set-up clock. */
  at?: string;
}

/** ". Supplier activation and bank detail changes stay with people", when the move-up leaves people-only steps out. */
function stillWithPeople(employeeId: string, coversSteps: readonly string[]): string {
  const left = stepsOf(employeeId).filter((st) => st.peopleOnlyAction && !coversSteps.includes(st.id));
  return left.length ? `. ${joinAnd(left.map((st, i) => (i === 0 ? st.label : lowerFirst(st.label))))} stay with people` : '';
}

/** The steps a move-up covers, as a log line names them: " for its checks only: supplier documents, ...". Empty when it covers every step. */
export function moveUpCoverage(employeeId: string, coversSteps: readonly string[]): string {
  const steps = stepsOf(employeeId);
  if (steps.every((st) => coversSteps.includes(st.id))) return '';
  const label = DIGITAL_EMPLOYEE_STEPS[employeeId]?.movableLabel ?? 'these steps';
  return ` for ${label} only: ${joinAnd(stepLabels(employeeId, coversSteps).map(lowerFirst))}`;
}

/**
 * Why `personId` may not propose moving the digital employee up from "proposes only", or null.
 * Access spec section 12: any holder of the role it runs under, or of that role's owner role
 * (`agent.moveup.propose` in `can()`); refused when a covered step performs a people-only action.
 */
export function proposeMoveUpRefusal(state: SetupState, personId: string, caseId: string, coversSteps?: readonly string[]): string | null {
  const c = state.digital.assignments.find((a) => a.id === caseId);
  if (!c || c.status !== 'approved') return 'A digital employee is moved up only after it is approved.';
  if (c.moveUp && c.moveUp.status !== 'declined') return 'The move-up is proposed.';
  const peopleOnly = moveUpRefusal(c.employeeId, coversSteps);
  if (peopleOnly) return peopleOnly;
  // Access spec section 14.1: a disabled digital employee is never moved up.
  if (!isEnabledIn(state, c.employeeId)) return notEnabledRefusal(catalogueEntry(c.employeeId)?.name ?? c.employeeId, 'moved up');
  const allowed = can(setupAccessPerson(state, personId), 'agent.moveup.propose', { runsUnderRoleId: c.roleId });
  return allowed.allowed ? null : allowed.reason;
}

/** The person who decides a case of `roleId` now, as "Elena Marsh (CFO)", or the role's name. */
function deciderWords(state: SetupState, roleId: RoleId): string {
  const holder = setupRoleHolderIds(state, roleId)[0];
  if (holder) return setupPersonWithRole(state, holder);
  // QA PR18 item 2: routed to the role above when nobody holds it here, named as the standing log format does.
  const acting = setupActingRoleId(state, roleId);
  const above = acting !== roleId ? setupRoleHolderIds(state, acting)[0] : undefined;
  return above ? `${setupPersonWithRole(state, above)}, as no one holds the ${roleName(roleId)} role` : `the ${roleName(roleId)}`;
}

/**
 * A holder of the role, or of its owner role, proposes the move-up: an agent-move-up case for the
 * owner, or for the owner's role above when the proposer holds the owner role (section 12).
 */
export function proposeMoveUp(state: SetupState, personId: string, caseId: string, proposal: MoveUpProposal = {}): SetupStep {
  const refusal = proposeMoveUpRefusal(state, personId, caseId, proposal.coversSteps);
  if (refusal) return refuse(refusal);
  const c = state.digital.assignments.find((a) => a.id === caseId)!;
  const coversSteps = proposal.coversSteps ?? movableStepIds(c.employeeId);
  const at =
    proposal.at ?? (state.goLive.monthEndPassed ? `${MONTH_END_PASSED_DAY} · 09:05` : `${DIGITAL_LOG_DAY} · ${addMinutes(c.proposedAt, 45)}`);
  // Who decides comes from route(), like every case: the owner rule for an agent-move-up row,
  // with the roles the proposer holds as set-up holds them.
  const routed = route({
    caseType: 'agent-move-up',
    stage: 'invoice',
    entity: NORVIK_US,
    raisedAt: isoFromDateLabel(at, `${DIGITAL_DAY_DATE}T00:00`) ?? `${DIGITAL_DAY_DATE}T${c.proposedAt}`,
    raisedBy: { kind: 'person', id: personId },
    concernsRoleId: c.roleId,
    raiserRoleIds: setupHeldRoleIds(state, personId),
    employeeId: c.employeeId,
    coversSteps,
  });
  if (!routed.decidingRoleId) throw new Error('A move-up is decided by a person');
  const decidingRoleId = routed.decidingRoleId;
  if (decidingRoleId !== moveUpDeciderRoleId(c.roleId, setupHeldRoleIds(state, personId))) throw new Error('A move-up has one decider');
  const moveUpId = `MUP-${String(state.digital.assignments.filter((a) => a.moveUp).length + 1).padStart(4, '0')}`;
  const name = catalogueEntry(c.employeeId)?.name ?? c.employeeId;
  const moveUp: MoveUpCase = {
    id: moveUpId,
    proposedById: personId,
    decidingRoleId,
    status: 'waiting',
    decidedById: null,
    reason: '',
    coversSteps,
    ...(proposal.limit ? { limit: proposal.limit } : {}),
    ...(proposal.note ? { note: proposal.note } : {}),
  };
  const limit = proposal.limit ? `. Limit: ${proposal.limit}` : '';
  const note = proposal.note ? `. ${proposal.note}` : '';
  const when = state.goLive.monthEndPassed ? '' : ' after one month-end';
  return {
    ok: true,
    next: {
      ...state,
      digital: { ...state.digital, assignments: state.digital.assignments.map((a) => (a.id === caseId ? { ...a, moveUp } : a)) },
    },
    log: {
      event: `${moveUpId}: ${setupPersonWithRole(state, personId)} proposed moving the ${name} up from "proposes only"${moveUpCoverage(c.employeeId, coversSteps)}${limit}${note}. Goes to ${deciderWords(state, decidingRoleId)} to decide${when}`,
      timestamp: at,
    },
  };
}

/** The role that approves the sanctions screening connection (Systems). */
export const SCREENING_APPROVER_ROLE_ID: RoleId = SETUP_SYSTEMS[2].approverRoleId ?? 'controller';

/** QA: the Admin chooses to connect sanctions screening, read only, which sends SYS-0002 to its approver. */
export function sendScreeningRefusal(state: SetupState, personId: string): string | null {
  if (state.digital.screeningApprovedById) return 'Sanctions screening is approved.';
  if (state.digital.screeningSentAt) return 'Sanctions screening is already sent for approval.';
  if (state.stage !== 6) return 'Sanctions screening is connected during Digital employees.';
  if (!setupHolds(state, personId, 'admin')) return 'Only the administrator connects a system.';
  return null;
}

export function sendScreeningRequest(state: SetupState, personId: string): SetupStep {
  const refusal = sendScreeningRefusal(state, personId);
  if (refusal) return refuse(refusal);
  const at = `${DIGITAL_LOG_DAY.replace(/^\w+ /, '')}, 14:00`;
  return {
    ok: true,
    next: { ...state, digital: { ...state.digital, screeningSentAt: at } },
    log: {
      event: `${setupPersonWithRole(state, personId)} sent the ${SETUP_SYSTEMS[2].name} connection, read only, to the ${roleName(SCREENING_APPROVER_ROLE_ID)} for approval (SYS-0002)`,
      timestamp: `${DIGITAL_LOG_DAY} · 14:00`,
    },
  };
}

export function approveScreeningRefusal(state: SetupState, personId: string): string | null {
  if (state.digital.screeningApprovedById) return 'Sanctions screening is approved.';
  if (!state.digital.screeningSentAt) return 'Sanctions screening is not sent for approval yet.';
  if (!setupActsFor(state, personId, SCREENING_APPROVER_ROLE_ID)) {
    const holder = setupRoleHolderIds(state, setupActingRoleId(state, SCREENING_APPROVER_ROLE_ID))[0];
    return `Only the ${roleName(SCREENING_APPROVER_ROLE_ID)}${holder ? `, ${personName(holder)},` : ''} approves the sanctions screening connection.`;
  }
  return null;
}

/** The Controller approves the sanctions screening connection, read only. */
export function approveScreening(state: SetupState, personId: string): SetupStep {
  const refusal = approveScreeningRefusal(state, personId);
  if (refusal) return refuse(refusal);
  return {
    ok: true,
    next: { ...state, digital: { ...state.digital, screeningApprovedById: personId } },
    log: {
      event: `${SETUP_SYSTEMS[2].name} connection approved by ${setupPersonWithRole(state, personId)}, read only${routedUpLogNote(state, SCREENING_APPROVER_ROLE_ID, personId)}`,
      timestamp: `${DIGITAL_LOG_DAY} · 14:20`,
    },
  };
}

/** "Remind me when ready": on or off. Changes no recommendation. */
export function toggleReminder(state: SetupState, personId: string, rec: Recommendation): SetupStep {
  const on = !state.digital.reminders.includes(rec.employeeId);
  return {
    ok: true,
    next: {
      ...state,
      digital: {
        ...state.digital,
        reminders: on ? [...state.digital.reminders, rec.employeeId] : state.digital.reminders.filter((id) => id !== rec.employeeId),
      },
    },
    log: {
      event: `${setupPersonWithRole(state, personId)} ${on ? 'asked to be reminded' : 'stopped the reminder'} when the ${rec.name} is ready: ${joinAnd(rec.missingSystems.map((s) => lowerFirst(s.name)))}`,
      timestamp: `${DIGITAL_LOG_DAY} · 15:58`,
    },
  };
}

export function completeDigitalRefusal(state: SetupState): string | null {
  const { assignments } = state.digital;
  if (assignments.some((a) => a.status === 'waiting')) return 'Waiting for the role owner to decide.';
  // QA: a proposal sent back waits for the Admin to propose it again or withdraw it.
  const sentBack = assignments.find((a) => a.status === 'sent-back' && latestAssignment(state, a.employeeId)?.id === a.id);
  if (sentBack) return `${sentBack.id} waits on the Admin for a change: propose it again or withdraw it.`;
  if (!assignments.some((a) => a.status === 'approved')) return 'Nothing is assigned yet. A role owner approves at least one digital employee to continue.';
  return null;
}

/** At least one digital employee approved and none waiting: Digital employees is approved. */
export function completeDigitalStage(state: SetupState): SetupStep {
  const refusal = completeDigitalRefusal(state);
  if (refusal) return refuse(refusal);
  const approved = approveSetupStage(state, 'digital-employees');
  if (!approved.ok) return approved;
  const names = state.digital.assignments
    .filter((a) => a.status === 'approved')
    .map((a) => catalogueEntry(a.employeeId)?.name ?? a.employeeId);
  return {
    ok: true,
    next: approved.next,
    log: {
      event: `Digital employees stage approved: ${joinAnd(names)} in "proposes only" from go-live`,
      timestamp: `${DIGITAL_LOG_DAY} · 17:30`,
    },
  };
}

/* ---------- Move-up case (MUP), decided by the role owner's role above ---------- */

export interface MoveUpCase {
  id: string;
  proposedById: string;
  decidingRoleId: RoleId;
  status: 'waiting' | 'declined' | 'approved';
  decidedById: string | null;
  reason: string;
  /** Access spec section 12: the steps it covers (`DIGITAL_EMPLOYEE_STEPS` ids). None performs a people-only action. */
  coversSteps: string[];
  /** The limit it acts within once approved ("Duty differences up to $1,000"). */
  limit?: string;
  /** Who asked for it, when that is not the proposer: a note on the case, not the raiser. */
  note?: string;
}

/** The first month-end after go-live: before it nothing has run in "proposes only", so a move-up cannot be approved. */
export const FIRST_MONTH_END = 'Tue 30 Jun';

/** Why approving the move-up is not open yet. It always is, during set-up: no month-end has passed. */
export const MOVE_UP_APPROVE_OPENS = `Opens after a full month-end close (${FIRST_MONTH_END}) and four to eight weeks in "proposes only".`;

/** The assignment that holds a move-up case, by the move-up id. */
export function moveUpCase(state: Pick<SetupState, 'digital'>, moveUpId: string): AssignmentCase | undefined {
  return state.digital.assignments.find((a) => a.moveUp?.id === moveUpId);
}

/** Why `personId` may not decide the move-up now, or null. The proposer never decides it. */
export function decideMoveUpRefusal(state: SetupState, personId: string, moveUpId: string): string | null {
  const c = moveUpCase(state, moveUpId);
  if (!c?.moveUp) return 'No such case.';
  if (c.moveUp.status !== 'waiting') return 'This case is decided.';
  if (c.moveUp.proposedById === personId) return 'The person who proposed the move-up cannot decide it.';
  if (!setupHolds(state, personId, c.moveUp.decidingRoleId)) {
    const holder = setupRoleHolderIds(state, c.moveUp.decidingRoleId)[0];
    return `Only the ${roleName(c.moveUp.decidingRoleId)}${holder ? `, ${personName(holder)},` : ''} decides this move-up.`;
  }
  return null;
}

/** The decider declines the move-up with a reason: the digital employee stays in "proposes only". */
export function declineMoveUp(state: SetupState, personId: string, moveUpId: string, reason: string): SetupStep {
  const refusal = decideMoveUpRefusal(state, personId, moveUpId);
  if (refusal) return refuse(refusal);
  const trimmed = reason.trim();
  if (!trimmed) return refuse('Give a reason to decline.');
  const c = moveUpCase(state, moveUpId)!;
  const name = catalogueEntry(c.employeeId)?.name ?? c.employeeId;
  return {
    ok: true,
    next: {
      ...state,
      digital: {
        ...state.digital,
        assignments: state.digital.assignments.map((a) =>
          a.id === c.id && a.moveUp ? { ...a, moveUp: { ...a.moveUp, status: 'declined' as const, decidedById: personId, reason: trimmed } } : a,
        ),
      },
    },
    log: {
      event: `${moveUpId}: ${setupPersonWithRole(state, personId)} declined moving the ${name} up. It stays in "proposes only". Reason: ${trimmed}`,
      timestamp: `${setupLogDay(state)} · ${addMinutes(c.proposedAt, 52)}`,
    },
  };
}

/* ---------- After go-live: the first month-end, and the move-up approved ---------- */

/** The day the demo date moves to once the first month-end has passed. */
/** The set-up clock once the first month-end has passed, ISO local: the move-up's log time. */
export const MONTH_END_PASSED_CLOCK = '2026-07-27T09:05';
export const MONTH_END_PASSED_DAY = dayShort(MONTH_END_PASSED_CLOCK);
/** "Wednesday 1 July", for headings. */
export const MONTH_END_PASSED_LABEL = dayLong(MONTH_END_PASSED_CLOCK);

export function monthEndRefusal(state: SetupState): string | null {
  if (!state.goLive.firstCycleRan) return 'The first month-end comes after the first cycle has run.';
  if (state.goLive.monthEndPassed) return 'The first month-end has passed.';
  return null;
}

/**
 * Moves the set-up date past the first month-end in "proposes only" (Tue 30 Jun). Recorded as
 * the scheduled month-end close, not as anyone's action. Nothing else changes.
 */
export function passFirstMonthEnd(state: SetupState): SetupStep {
  const refusal = monthEndRefusal(state);
  if (refusal) return refuse(refusal);
  const names = approvedAssignments(state).map((a) => catalogueEntry(a.employeeId)?.name ?? a.employeeId);
  return {
    ok: true,
    next: { ...state, goLive: { ...state.goLive, monthEndPassed: true } },
    log: {
      event: `First month-end in "proposes only" closed. What the ${joinAnd(names)} proposed in June and what people decided is on record`,
      timestamp: `${FIRST_MONTH_END} · 18:00`,
      actor: { name: 'Month-end close', type: 'System', role: 'scheduled' },
    },
  };
}

/** Why `personId` may not approve the move-up now, or null. It opens after the first month-end. */
export function approveMoveUpRefusal(state: SetupState, personId: string, moveUpId: string): string | null {
  const refusal = decideMoveUpRefusal(state, personId, moveUpId);
  if (refusal) return refusal;
  const c = moveUpCase(state, moveUpId);
  if (c && !isEnabledIn(state, c.employeeId)) return notEnabledRefusal(catalogueEntry(c.employeeId)?.name ?? c.employeeId, 'moved up');
  if (!state.goLive.monthEndPassed) return MOVE_UP_APPROVE_OPENS;
  return null;
}

/**
 * IN-01, "First review after 30 days": why `personId` may not review the digital employee of an
 * approved assignment now, or null. Opens after the first month-end, for the owner of the role.
 */
export function firstReviewRefusal(state: SetupState, personId: string, caseId: string): string | null {
  const c = state.digital.assignments.find((a) => a.id === caseId);
  if (!c || c.status !== 'approved') return 'Only an approved digital employee is reviewed.';
  if (!state.goLive.monthEndPassed) return MOVE_UP_APPROVE_OPENS;
  if (c.moveUp) return 'The move-up is proposed.';
  if ((state.digital.firstReviewKeptIds ?? []).includes(caseId)) return 'The review is recorded.';
  // INT-11: one first review. Once "Jump to the first review" raised it as a case (EO-04), it is decided there.
  if ((state.joining?.reviews ?? []).some((r) => r.assignmentId === caseId)) return 'The first review is a case in the owner\'s Inbox.';
  const owner = ROLES_BY_ID[c.roleId].ownerRoleId;
  if (!setupHolds(state, personId, owner)) return `Only the owner of the ${roleName(c.roleId)} role reviews it.`;
  return null;
}

/** The role owner keeps the digital employee in "proposes only" after its first month-end. */
export function keepAfterFirstReview(state: SetupState, personId: string, caseId: string, reason: string): SetupStep {
  const refusal = firstReviewRefusal(state, personId, caseId);
  if (refusal) return refuse(refusal);
  const c = state.digital.assignments.find((a) => a.id === caseId)!;
  const name = catalogueEntry(c.employeeId)?.name ?? c.employeeId;
  const trimmed = reason.trim();
  return {
    ok: true,
    next: { ...state, digital: { ...state.digital, firstReviewKeptIds: [...(state.digital.firstReviewKeptIds ?? []), caseId] } },
    log: {
      event: `${c.id}: ${setupPersonWithRole(state, personId)} reviewed the ${name} after the first month-end and kept it in "proposes only"${trimmed ? `. Reason: ${trimmed}` : ''}`,
      timestamp: `${MONTH_END_PASSED_DAY} · 09:05`,
    },
  };
}

/**
 * The decider approves the move-up: the digital employee acts within its role's limits on the steps
 * the case covers (`actsWithinLimitsFor`) and raises a case above them. `at` dates it ("Mon 27 Jul · 11:00").
 */
export function approveMoveUp(state: SetupState, personId: string, moveUpId: string, at?: string): SetupStep {
  const refusal = approveMoveUpRefusal(state, personId, moveUpId);
  if (refusal) return refuse(refusal);
  const c = moveUpCase(state, moveUpId)!;
  const name = catalogueEntry(c.employeeId)?.name ?? c.employeeId;
  return {
    ok: true,
    next: {
      ...state,
      digital: {
        ...state.digital,
        assignments: state.digital.assignments.map((a) =>
          a.id === c.id && a.moveUp
            ? { ...a, moveUp: { ...a.moveUp, status: 'approved' as const, decidedById: personId, reason: '' }, actsWithinLimitsFor: [...a.moveUp.coversSteps] }
            : a,
        ),
      },
    },
    log: {
      event: `${moveUpId}: ${setupPersonWithRole(state, personId)} approved moving the ${name} up${moveUpCoverage(c.employeeId, c.moveUp!.coversSteps)}, raised by ${setupPersonWithRole(state, c.moveUp!.proposedById)}. It acts within the limits of the ${roleName(c.roleId)} role${c.moveUp!.limit ? `. Limit: ${c.moveUp!.limit}` : ''}, and raises a case above them${stillWithPeople(c.employeeId, c.moveUp!.coversSteps)}`,
      timestamp: at ?? `${MONTH_END_PASSED_DAY} · 09:10`,
    },
  };
}

/* ---------- Stage 8: Go-live (o8), and the first day (o9a) ---------- */

export const GO_LIVE_PREP_DAY = 'Wed 10 Jun';
export const GO_LIVE_SIGN_DAY = 'Thu 11 Jun';
/** The go-live day ("Mon 15 Jun"), from the one go-live date. */
export const FIRST_DAY_LOG_DAY = dayShort(GO_LIVE_DAY_ISO);
/** Heading date on the first-day Inbox ("Monday 15 June"). */
export const FIRST_DAY_LABEL = dayLong(GO_LIVE_DAY_ISO);
/** The day the new organisation went live, once it has: the same value on every screen. */
export function setupGoLiveDayLabel(state: Pick<SetupState, 'goLive'>): string | null {
  return state.goLive.carriedOutById ? FIRST_DAY_LABEL : null;
}
/** The set-up clock's day as a heading: the first day live, or Wednesday 1 July once the first month-end has passed. */
export function setupDayLabel(state: Pick<SetupState, 'goLive'>): string {
  return state.goLive.monthEndPassed ? MONTH_END_PASSED_LABEL : FIRST_DAY_LABEL;
}
export const GO_LIVE_STARTS = `${dayShortWeekdayLongMonth(GO_LIVE_DAY_ISO)}, 08:00`;
export const FIRST_CYCLE_AT = '08:00';
/** When the first cycle writes its summary: after the last case it raised (08:18). */
export const FIRST_CYCLE_SUMMARY_AT = '08:19';

export const GO_LIVE_TIMES = {
  dryRun: '10:00',
  gapAccepted: '11:30',
  stopped: '15:10',
  resumed: '15:14',
  controllerSigned: '09:02',
  cfoSigned: '09:30',
  carriedOut: '09:35',
  observed: '09:41',
  firstCase: '08:14',
  claimed: '08:20',
} as const;

/** The stage that goes live: Invoice. */
export const GO_LIVE_STAGE_NAME = SETUP_FIRST_LIVE_STAGE_NAME;

const GO_LIVE_ROW = AUTHORITY_ROWS.find((r) => r.caseType === 'go-live');

/** The two roles that sign go-live, from the authority table: the Controller, then the CFO as second approver. */
export const GO_LIVE_SIGNERS: { first: RoleId; second: RoleId } = {
  first: ROLES.find((r) => r.id === GO_LIVE_ROW?.decidingRoleId)?.id ?? 'controller',
  second: GO_LIVE_ROW?.secondApproverRoleId ?? 'cfo',
};
/** Carries out go-live and cannot sign. */
export const GO_LIVE_CARRIER_ROLE_ID: RoleId = 'admin';
/** The go-live signature's Inbox decision, named in its Logs line. */
export const GO_LIVE_CASE_ID = 'GOL-0001';
/** Observes go-live. */
export const GO_LIVE_OBSERVER_ROLE_ID: RoleId = 'auditor';

/** What goes live now, next and later: Invoice first, then the stages it hands work to and from. */
export function goLiveScope(): { name: string; when: string; live: boolean }[] {
  const later = S2P_STAGES.filter((s) => s.name !== GO_LIVE_STAGE_NAME && s.index !== 2 && s.index !== 3).map((s) => s.name);
  return [
    { name: GO_LIVE_STAGE_NAME, when: GO_LIVE_STARTS, live: true },
    ...S2P_STAGES.filter((s) => s.index === 2 || s.index === 3).map((s) => ({ name: s.name, when: 'Next', live: false })),
    { name: joinAnd(later).replace(/ and /, ', '), when: 'Later', live: false },
  ];
}

/**
 * Roles of the Invoice stage that nobody holds: each must be filled or accepted before go-live.
 * The AP clerk is in the stage through the access data (`supportsStages`).
 */
export function goLiveRoleGaps(state: SetupState): RoleId[] {
  const stage = roleMapStages().find((s) => s.name === GO_LIVE_STAGE_NAME);
  return (stage?.roleIds ?? []).filter((id) => isRoleGap(state, id));
}

/** A gap is accepted by the owner of the role (Kiran, set-up rules). */
export function gapAccepterRoleId(roleId: RoleId): RoleId {
  return ROLES_BY_ID[roleId].ownerRoleId;
}

/** Suggested reason for accepting the AP clerk gap, as in o8. */
export const GAP_REASON_SUGGESTION = 'Capture stays in the ERP';

/** The result of recomputing the log chain, or null when the chain has not been checked yet. */
export type LogChainCheck = { ok: boolean; recomputed: number; /** "Mon 1 Jun": date of the first entry recomputed. */ firstEntryOn?: string; /** What that first written entry says. */ firstEntryEvent?: string } | null;

export type GoLiveCheckStatus = 'passed' | 'gap-accepted' | 'open' | 'not-checked';

export interface GoLiveCheck {
  id: string;
  title: string;
  detail: string;
  status: GoLiveCheckStatus;
  /** What proves it, one line each, shown under "See proof". */
  proof: string[];
  /** The set-up stage that holds the proof. */
  stageId?: SetupStageId;
}

const approvedAssignments = (state: Pick<SetupState, 'digital'>) => state.digital.assignments.filter((a) => a.status === 'approved');
/** INT-11, EO-04: an approved digital employee whose joining was paused (`pauseJoining`). */
export const isJoiningPaused = (state: Pick<SetupState, 'joining'>, assignmentId: string) =>
  (state.joining?.pauses ?? []).some((p) => p.assignmentId === assignmentId);
/**
 * Access spec section 14.3: an approved assignment of a digital employee that was disabled stays
 * paused, after it is enabled again too, until the owner of the role approves resuming it.
 */
export const isPausedByDisable = (state: Pick<SetupState, 'enabledEmployees'>, a: Pick<AssignmentCase, 'id' | 'employeeId'>) =>
  !isEnabledIn(state, a.employeeId) ||
  (state.enabledEmployees[a.employeeId]?.paused ?? []).some((p) => p.assignmentId === a.id && !p.resumedById);
/**
 * Approved and not paused: the digital employees that run in the dry run and start at go-live.
 * Section 14.1: one that is not enabled for the organisation never runs.
 */
export const workingAssignments = (state: Pick<SetupState, 'digital' | 'joining' | 'enabledEmployees'>) =>
  approvedAssignments(state).filter((a) => !isJoiningPaused(state, a.id) && !isPausedByDisable(state, a));

/**
 * QA no-holder 3, item 2 (rule widened in QA 4, item 3): every live digital employee set-up
 * recommends that is ready (its role has a holder, its systems are connected) and is not
 * assigned, after Digital employees (stage 7) closed. Whatever the reason it was not assigned
 * (its role got a holder later, or the state was saved before this was recorded), the go-live
 * checklist keeps it open until it is proposed and decided, or set aside with "Not now" and a reason.
 */
export function lateRecommendations(state: SetupState): Recommendation[] {
  const digitalIndex = SETUP_STAGES.findIndex((st) => st.id === 'digital-employees');
  if (state.stage <= digitalIndex || state.goLive.carriedOutById) return [];
  const goLiveCodes = new Set(roleMapStages().find((st) => st.name === GO_LIVE_STAGE_NAME)?.steps.map((st) => st.code) ?? []);
  return setupRecommendations(state).filter(
    (r) =>
      r.status === 'live' &&
      r.group === 'ready' &&
      // Recommended for the stage going live: it prepares a step of that stage.
      r.steps.some((st) => st.prepares && goLiveCodes.has(st.stepCode)) &&
      setupHolderCount(state, r.roleId) > 0 &&
      !state.digital.assignments.some((a) => a.employeeId === r.employeeId && a.status === 'approved') &&
      !state.digital.declined.some((d) => d.employeeId === r.employeeId && d.inputsKey === r.inputsKey),
  );
}

/**
 * QA PR18 item 2: the recommendations for the stage going live that were set aside ("Not now") and
 * are not assigned: stage 8 lists them with "Propose it now", as the Digital employees page does.
 */
export function setAsideRecommendations(state: SetupState): (Recommendation & { asideReason: string; asideById: string })[] {
  const digitalIndex = SETUP_STAGES.findIndex((st) => st.id === 'digital-employees');
  if (state.stage <= digitalIndex || state.goLive.carriedOutById) return [];
  return setupRecommendations(state).flatMap((r) => {
    const d = state.digital.declined.find((x) => x.employeeId === r.employeeId && x.inputsKey === r.inputsKey);
    if (!d || r.status !== 'live' || state.digital.assignments.some((a) => a.employeeId === r.employeeId && a.status === 'approved')) return [];
    return [{ ...r, asideReason: d.reason, asideById: d.byId }];
  });
}

/** The ten go-live checks, in o8's order, worked out from the set-up state. */
export function goLiveChecks(state: SetupState, log: LogChainCheck): GoLiveCheck[] {
  const g = state.goLive;
  const gaps = goLiveRoleGaps(state);
  const openGaps = gaps.filter((id) => !g.acceptedGaps.some((a) => a.roleId === id));
  const settled = settledConflicts(state);
  const openConflicts = setupMapping(state).conflicts;
  const outcomeLabel = (x: (typeof settled)[number]) =>
    conflictOutcomes(x.conflict, state).find((o) => o.id === x.decision.outcome)?.label ?? '';
  const diff = policyDifferenceCount(state);
  const erp = state.systems.erpTest;
  const sysSummary = systemsSummary(state);
  const acceptedData = dataChecksFor(state).flatMap((row) => {
    const a = state.data.accepted?.[row.id];
    return a ? [{ row, reason: a.reason, byId: a.byId }] : [];
  });
  const approved = approvedAssignments(state);
  const roleWord = (ids: RoleId[]) => joinAnd(ids.map(roleName));
  // QA item 2: a live digital employee the catalogue recommends here that cannot start because a system it needs is not connected.
  const notReadyNotAssigned = setupRecommendations(state)
    .filter((r) => r.status === 'live' && r.group === 'ready-when' && !approved.some((a) => a.employeeId === r.employeeId))
    .map((r) => `${r.name} not assigned. ${notReadyLine(state, r.employeeId, r.roleId) ?? ''}`);
  const late = lateRecommendations(state);
  const goLiveCodes = new Set(roleMapStages().find((st) => st.name === GO_LIVE_STAGE_NAME)?.steps.map((st) => st.code) ?? []);
  const lateLines = late.map((r) =>
    assignmentFor(state, r.employeeId)?.status === 'waiting'
      ? `${r.name} is not assigned yet: proposed, waiting for the owner of the ${roleName(r.roleId)} role`
      : `${r.name} is not assigned: propose it, or set it aside with "Not now" and a reason. The ${roleName(r.roleId)} role has a holder and its systems are connected`,
  );
  // Set aside at go-live (or in stage 7) with "Not now": said with its reason, so the pass is explained.
  const setAsideLines = setupRecommendations(state)
    .filter((r) => r.status === 'live' && r.group === 'ready' && r.steps.some((st) => st.prepares && goLiveCodes.has(st.stepCode)) && !approved.some((a) => a.employeeId === r.employeeId))
    .flatMap((r) => {
      const d = state.digital.declined.find((x) => x.employeeId === r.employeeId && x.inputsKey === r.inputsKey);
      return d ? [`${r.name} set aside ("Not now"): ${d.reason}`] : [];
    });

  const rolesCheck: GoLiveCheck = {
    id: 'roles',
    title: `Every ${GO_LIVE_STAGE_NAME} step has a role, with an owner and a cover`,
    detail:
      gaps.length === 0
        ? `Every role in ${GO_LIVE_STAGE_NAME} has a holder, an owner and a cover`
        : openGaps.length > 0
          ? openGaps.every((r) => gapMustBeFilledReason(r) !== null)
            ? `${roleWord(openGaps)} ${openGaps.length === 1 ? 'has' : 'have'} no holder yet. Must be filled before go-live: the first administrator proposes a holder by hand from the request in their Inbox, and the owner of the role approves`
            : `${roleWord(openGaps)} ${openGaps.length === 1 ? 'has' : 'have'} no holder yet. Each is listed below with what it needs: a gap that must be filled, or one its owner may accept`
          : g.acceptedGaps
              .map((a) => `${roleName(a.roleId)} has no holder yet. Gap accepted by ${setupPersonWithRole(state, a.byId)}. Reason: ${a.reason}`)
              .join('. '),
    status: openGaps.length > 0 ? 'open' : gaps.length > 0 ? 'gap-accepted' : 'passed',
    proof: [
      `Role map for ${GO_LIVE_STAGE_NAME}: ${roleWord(roleMapStages().find((s) => s.name === GO_LIVE_STAGE_NAME)?.roleIds ?? [])}`,
      `Owner and cover named for each role when the mapping was approved${state.roles.mappingApprovedById ? ` by ${setupPersonWithRole(state, state.roles.mappingApprovedById)}` : ''}`,
      peopleApprovalProof(state),
    ],
    stageId: 'process-and-policy',
  };

  return [
    rolesCheck,
    {
      id: 'conflicts',
      title: 'No open conflicts',
      detail:
        openConflicts.length > 0
          ? `${openConflicts.length} found in the mapping, not settled`
          : settled.length > 0
            ? `${settled.length} found in the mapping, settled on ${ROLES_LOG_DAY.replace(/^\w+ /, '')}: ${settled.map((x) => `${x.conflict.name}, ${lowerFirst(outcomeLabel(x))}`).join('; ')}`
            : 'None found in the mapping',
      status: openConflicts.length > 0 ? 'open' : 'passed',
      proof: settled.flatMap((x) => [
        `${x.conflict.name} would have held ${joinAnd(x.decision.roleIds.map(roleName))}, which conflict rule ${blockingConflict(x.decision.roleIds)?.rule ?? ''} keeps apart`,
        `${setupPersonWithRole(state, x.decision.decidedById ?? '')} chose: ${outcomeLabel(x)}${x.decision.reason ? `. Reason: ${x.decision.reason}` : ''}`,
      ]),
      stageId: 'roles-and-scope',
    },
    {
      id: 'policy',
      title: 'Approval policy matches the ERP',
      detail: state.policy.approvedById
        ? `Version 1 · ${diff.differs} differences approved by the ${roleName(POLICY_CHAIN.approves)}`
        : 'Policy version 1 is not approved yet',
      status: state.policy.approvedById ? 'passed' : 'open',
      proof: [
        state.policy.loadedById ? `Loaded by ${setupPersonWithRole(state, state.policy.loadedById)}, ${POLICY_LOADED_AT}` : 'Not loaded',
        state.policy.reviewedById ? `Reviewed by ${setupPersonWithRole(state, state.policy.reviewedById)}, ${POLICY_REVIEWED_AT}` : 'Not reviewed',
        state.policy.approvedById ? `Approved by ${setupPersonWithRole(state, state.policy.approvedById)}, ${POLICY_APPROVED_AT}` : 'Not approved',
        policyEditLines(state).length > 0 ? `Edited by the Admin: ${policyEditLines(state).join('; ')}` : 'Every row as suggested',
      ],
      stageId: 'process-and-policy',
    },
    {
      id: 'data',
      title: 'Data gaps fixed or accepted',
      // SC-34: the gaps the Admin accepted for now show here as accepted, not fixed.
      detail: state.data.snapshotAgreedById
        ? acceptedData.length
          ? `${acceptedData.map((a) => `${a.row.label}: ${a.row.count} accepted for now. Reason: ${a.reason.replace(/\.+$/, '')}`).join('. ')} · opening snapshot agreed`
          : `${dataChecksFor(state).length} checks, every gap fixed in the ERP · opening snapshot agreed`
        : 'The opening snapshot is not agreed yet',
      status: state.data.snapshotAgreedById ? (acceptedData.length ? 'gap-accepted' : 'passed') : 'open',
      proof: [
        `Data check of ${state.data.check?.at ?? DATA_CHECKED_AT}`,
        ...acceptedData.map((a) => `${a.row.label} accepted for now by ${setupPersonWithRole(state, a.byId)}. Reason: ${a.reason}`),
        ...(state.data.snapshotAgreedById ? [`Opening snapshot agreed by ${setupPersonWithRole(state, state.data.snapshotAgreedById)} on ${SNAPSHOT_AGREED_ON}`] : []),
      ],
      stageId: 'data-in-step',
    },
    {
      id: 'systems',
      title: 'Systems tested',
      // SC-34: what was actually connected, and what was left out with its reason.
      detail: erp
        ? [...sysSummary.connected, ...sysSummary.leftOut].join(' · ') || `${SETUP_SYSTEMS[0].name} ${erp.source === 'live' ? 'live' : 'simulated'}`
        : `${SETUP_SYSTEMS[0].name} not tested yet`,
      status: erp ? 'passed' : 'open',
      proof: erp
        ? [
            `${SETUP_SYSTEMS[0].name} read only: ${erp.counts.suppliers} suppliers, ${erp.counts.purchaseOrders} purchase orders, ${erp.counts.bills} invoices${erp.source === 'live' ? '' : ' (simulated)'}`,
            ...sysSummary.connected.slice(1).map((line) => `${line}: test passed (simulated)`),
            ...sysSummary.leftOut,
          ]
        : [],
      stageId: 'systems',
    },
    {
      id: 'digital',
      title: 'Digital employees in "proposes only"',
      detail: approved.length
        ? approved
            .map((a) => {
              const notReady = notReadyLine(state, a.employeeId, a.roleId);
              return `${catalogueEntry(a.employeeId)?.name ?? a.employeeId}, under ${roleName(a.roleId)}${a.scope.id === 'all' ? '' : `, ${a.scope.label}`}${notReady ? `. ${notReady}` : ''}`;
            })
            .join(' · ')
            .concat(notReadyNotAssigned.length ? ` · ${notReadyNotAssigned.join(' · ')}` : '')
            .concat(lateLines.length ? ` · ${lateLines.join(' · ')}` : '')
            .concat(setAsideLines.length ? ` · ${setAsideLines.join(' · ')}` : '')
        : 'Nothing assigned yet. A role owner approves each digital employee',
      // QA item 2: one assigned while a system it needs is not connected keeps this check open,
      // and so does a recommended one whose role got a holder after stage 7 closed (no-holder QA 3).
      status: approved.length && approved.every((a) => !notReadyLine(state, a.employeeId, a.roleId)) && late.length === 0 ? 'passed' : 'open',
      proof: approved.map(
        (a) =>
          `${a.id}: proposed by ${setupPersonWithRole(state, a.proposedById)} ${a.changes.length ? `with changes (${a.changes.join('; ')})` : 'as recommended'}, approved by ${setupPersonWithRole(state, a.decidedById ?? '')}, in "proposes only"`,
      ),
      stageId: 'digital-employees',
    },
    {
      id: 'stop',
      title: 'Stop control tested',
      detail:
        g.stopTest.stoppedById && g.stopTest.resumedById
          ? `Stopped and resumed by two people · ${GO_LIVE_PREP_DAY.replace(/^\w+ /, '')}, ${GO_LIVE_TIMES.stopped}`
          : g.stopTest.stoppedById
            ? `Stopped by ${setupPersonWithRole(state, g.stopTest.stoppedById)}. A second person resumes`
            : `Not tested yet. The ${roleName(GO_LIVE_SIGNERS.second)} or the ${roleName(GO_LIVE_SIGNERS.first)} stops, the other resumes`,
      status: g.stopTest.stoppedById && g.stopTest.resumedById ? 'passed' : 'open',
      proof: [
        ...(g.stopTest.stoppedById ? [`Stopped by ${setupPersonWithRole(state, g.stopTest.stoppedById)}, ${GO_LIVE_TIMES.stopped}`] : []),
        ...(g.stopTest.resumedById ? [`Resumed by ${setupPersonWithRole(state, g.stopTest.resumedById)}, ${GO_LIVE_TIMES.resumed}`] : []),
      ],
    },
    {
      id: 'dry-run',
      title: "Dry run on last month's invoices",
      detail: g.dryRunById ? 'May invoices · proposals compared with what people did' : `Not run yet. An ${roleName(GO_LIVE_CARRIER_ROLE_ID)} starts it`,
      status: g.dryRunById ? 'passed' : 'open',
      proof: g.dryRunById
        ? [`Started by ${setupPersonWithRole(state, g.dryRunById)}, ${GO_LIVE_PREP_DAY} ${GO_LIVE_TIMES.dryRun}`, 'Nothing was written to the ERP']
        : [],
    },
    {
      id: 'fallback',
      title: 'Fallback stated',
      detail: 'People carry on in the ERP as today. Nothing depends on the console',
      status: 'passed',
      proof: ['Digital employees start in "proposes only": a person decides every case, in the console or in the ERP'],
    },
    {
      id: 'log',
      title: 'Log verifies',
      detail: log
        ? log.ok
          ? `${log.recomputed} entries recomputed · none changed`
          : `${log.recomputed} entries recomputed · the chain is broken`
        : 'Not checked yet: the log chain is being recomputed',
      status: log ? (log.ok ? 'passed' : 'open') : 'not-checked',
      proof: log
        ? [
            log.firstEntryEvent
              ? `Recomputed in the order written, from the first entry ("${log.firstEntryEvent}", ${log.firstEntryOn ?? DIRECTORY_LOG_DAY})`
              : `Recomputed from the first entry on ${log.firstEntryOn ?? DIRECTORY_LOG_DAY}`,
          ]
        : [],
    },
  ];
}

/** Checks still open: go-live cannot be signed while any is open. A check that cannot run here does not block. */
export function openGoLiveChecks(checks: GoLiveCheck[]): GoLiveCheck[] {
  return checks.filter((c) => c.status === 'open');
}

function goLiveOpenRefusal(state: SetupState): string | null {
  if (setupStageStatus(state, 'go-live') === 'locked') return 'Go-live opens once Digital employees is approved.';
  if (state.goLive.carriedOutById) return 'Go-live is carried out.';
  return null;
}

const holderText = (state: SetupState, roleId: RoleId) => {
  const holder = setupRoleHolderIds(state, roleId)[0];
  return `the ${roleName(roleId)}${holder ? `, ${personName(holder)},` : ''}`;
};

export function dryRunRefusal(state: SetupState, personId: string): string | null {
  const open = goLiveOpenRefusal(state);
  if (open) return open;
  if (state.goLive.dryRunById) return 'The dry run has run.';
  if (!setupHolds(state, personId, GO_LIVE_CARRIER_ROLE_ID)) return `Only an ${roleName(GO_LIVE_CARRIER_ROLE_ID)} starts the dry run.`;
  return null;
}

/** The Admin runs the dry run on May invoices: proposals only, compared with what people did. Nothing is written. */
export function runDryRun(state: SetupState, personId: string): SetupStep {
  const refusal = dryRunRefusal(state, personId);
  if (refusal) return refuse(refusal);
  // INT-11: a paused digital employee does not run in the dry run.
  const names = workingAssignments(state).map((a) => catalogueEntry(a.employeeId)?.name ?? a.employeeId);
  const paused = approvedAssignments(state).filter((a) => isJoiningPaused(state, a.id)).map((a) => catalogueEntry(a.employeeId)?.name ?? a.employeeId);
  return {
    ok: true,
    next: { ...state, goLive: { ...state.goLive, dryRunById: personId } },
    log: {
      event: `Dry run started by ${setupPersonWithRole(state, personId)}: ${names.length ? `${joinAnd(names)} ran on May invoices` : 'no digital employee ran, all are paused'}. Proposals compared with what people did. Nothing written to the ERP${paused.length ? `. Paused, so not run: ${joinAnd(paused)}` : ''}`,
      timestamp: `${GO_LIVE_PREP_DAY} · ${GO_LIVE_TIMES.dryRun}`,
    },
  };
}

export function acceptGapRefusal(state: SetupState, personId: string, roleId: RoleId): string | null {
  const open = goLiveOpenRefusal(state);
  if (open) return open;
  if (!goLiveRoleGaps(state).includes(roleId)) return 'This role is not a gap.';
  if (state.goLive.acceptedGaps.some((a) => a.roleId === roleId)) return 'The gap is accepted.';
  if (state.goLive.controllerSignedById) return 'Signing has started.';
  const mustFill = gapMustBeFilledReason(roleId);
  if (mustFill) return mustFill;
  const owner = setupActingRoleId(state, gapAccepterRoleId(roleId));
  if (!setupHolds(state, personId, owner)) return `Only the owner of the ${roleName(roleId)} role, ${holderText(state, owner).replace(/,$/, '')} accepts the gap.`;
  return null;
}

/**
 * Kiran section 13: gaps that cannot be accepted, so stage 8 shows "Must be filled": the top role,
 * a role that signs go-live, and a role that is the only decider of a case type in the stage going live.
 */
export function gapMustBeFilledReason(roleId: RoleId): string | null {
  const name = roleName(roleId);
  if (ROLES_BY_ID[roleId].roleAboveId === null && ROLES_BY_ID[roleId].ownerRoleId === roleId) return `Must be filled: the ${name} is the top role.`;
  if (roleId === GO_LIVE_SIGNERS.first || roleId === GO_LIVE_SIGNERS.second) return `Must be filled: the ${name} signs go-live.`;
  if (GO_LIVE_ONLY_DECIDERS.includes(roleId)) return `Must be filled: the ${name} is the only role that decides ${GO_LIVE_STAGE_NAME} cases.`;
  return null;
}

/**
 * Kiran 14.7: the policy's reviewer is "Must be filled" from stage 5, not only at stage 8, because
 * the review and the approval may not fall to one person. The words for stage 2, or null.
 */
export function mustBeFilledByPolicyStage(roleId: RoleId): string | null {
  if (roleId !== POLICY_CHAIN.reviews) return null;
  const n = SETUP_STAGES.findIndex((st) => st.id === 'process-and-policy') + 1;
  const signs = roleId === GO_LIVE_SIGNERS.first || roleId === GO_LIVE_SIGNERS.second ? ' It also signs go-live' : '';
  return `stage ${n}, Process and policy: the ${roleName(roleId)} reviews the approval policy and the ${roleName(POLICY_CHAIN.approves)} approves it, never one person both.${signs}`;
}

/** Roles that alone decide a case type of the stage going live (the AP lead for Invoice). */
const GO_LIVE_ONLY_DECIDERS: readonly RoleId[] = ['ap-lead'];

/** The owner of the role accepts the gap for go-live, with a reason. It shows as accepted, never as passed. */
export function acceptGap(state: SetupState, personId: string, roleId: RoleId, reason: string): SetupStep {
  const refusal = acceptGapRefusal(state, personId, roleId);
  if (refusal) return refuse(refusal);
  const trimmed = reason.trim();
  if (!trimmed) return refuse('Give a reason to accept the gap.');
  return {
    ok: true,
    next: { ...state, goLive: { ...state.goLive, acceptedGaps: [...state.goLive.acceptedGaps, { roleId, byId: personId, reason: trimmed }] } },
    log: {
      event: `${setupPersonWithRole(state, personId)} accepted the gap for go-live: ${roleName(roleId)} has no holder. Reason: ${trimmed}`,
      timestamp: `${GO_LIVE_PREP_DAY} · ${GO_LIVE_TIMES.gapAccepted}`,
    },
  };
}

const isSigner = (state: SetupState, personId: string) =>
  setupHolds(state, personId, GO_LIVE_SIGNERS.first) || setupHolds(state, personId, GO_LIVE_SIGNERS.second);

export function stopTestRefusal(state: SetupState, personId: string): string | null {
  const open = goLiveOpenRefusal(state);
  if (open) return open;
  const { stoppedById, resumedById } = state.goLive.stopTest;
  if (stoppedById && resumedById) return 'The stop control is tested.';
  if (!isSigner(state, personId)) return `Only ${holderText(state, GO_LIVE_SIGNERS.second)} or ${holderText(state, GO_LIVE_SIGNERS.first)} tests the stop control.`.replace(/,(\s|$)/g, '$1').replace(/ \.$/, '.');
  if (stoppedById === personId) return 'A second person resumes.';
  return null;
}

/** Stop control rehearsal: one signer stops all digital employees, a second person resumes. Nothing is running yet. */
export function runStopTest(state: SetupState, personId: string): SetupStep {
  const refusal = stopTestRefusal(state, personId);
  if (refusal) return refuse(refusal);
  const { stoppedById } = state.goLive.stopTest;
  if (!stoppedById) {
    return {
      ok: true,
      next: { ...state, goLive: { ...state.goLive, stopTest: { stoppedById: personId, resumedById: null } } },
      log: {
        event: `${setupPersonWithRole(state, personId)} stopped all digital employees. Reason: rehearsal before go-live`,
        timestamp: `${GO_LIVE_PREP_DAY} · ${GO_LIVE_TIMES.stopped}`,
      },
    };
  }
  return {
    ok: true,
    next: { ...state, goLive: { ...state.goLive, stopTest: { stoppedById, resumedById: personId } } },
    log: {
      event: `${setupPersonWithRole(state, personId)} resumed after the stop control test, as second person`,
      timestamp: `${GO_LIVE_PREP_DAY} · ${GO_LIVE_TIMES.resumed}`,
    },
  };
}

/** Why `personId` may not sign go-live now, or null. The Admin never signs; the Controller signs first. */
export function signGoLiveRefusal(state: SetupState, personId: string, log: LogChainCheck): string | null {
  const open = goLiveOpenRefusal(state);
  if (open) return open;
  const g = state.goLive;
  if (setupHolds(state, personId, GO_LIVE_CARRIER_ROLE_ID) && !isSigner(state, personId)) {
    return `An ${roleName(GO_LIVE_CARRIER_ROLE_ID)} carries out go-live and cannot sign.`;
  }
  if (!isSigner(state, personId)) return `Only the ${roleName(GO_LIVE_SIGNERS.first)} and the ${roleName(GO_LIVE_SIGNERS.second)} sign go-live.`;
  if (g.controllerSignedById === personId || g.cfoSignedById === personId) return 'You have signed.';
  const open2 = openGoLiveChecks(goLiveChecks(state, log));
  if (open2.length > 0) return `Every check must pass or have its gap accepted first. Open: ${joinAnd(open2.map((c) => lowerFirst(c.title)))}.`;
  if (setupHolds(state, personId, GO_LIVE_SIGNERS.first) && !g.controllerSignedById) return null;
  // A person who holds both roles signs once, as the first signer; the second signature is someone else's.
  if (!setupHolds(state, personId, GO_LIVE_SIGNERS.second)) return 'The Controller has signed.';
  if (!g.controllerSignedById) return `${holderText(state, GO_LIVE_SIGNERS.first).replace(/^the /, 'The ').replace(/,$/, '')} signs first.`;
  return null;
}

/** The Controller signs, then the CFO. Each signature is its own log entry. */
export function signGoLive(state: SetupState, personId: string, log: LogChainCheck): SetupStep {
  const refusal = signGoLiveRefusal(state, personId, log);
  if (refusal) return refuse(refusal);
  const asFirst = setupHolds(state, personId, GO_LIVE_SIGNERS.first) && !state.goLive.controllerSignedById;
  const g = asFirst ? { ...state.goLive, controllerSignedById: personId } : { ...state.goLive, cfoSignedById: personId };
  const other = state.goLive.controllerSignedById;
  return {
    ok: true,
    next: { ...state, goLive: g },
    log: {
      event: asFirst
        ? `${setupPersonWithRole(state, personId)} signed go-live for ${GO_LIVE_STAGE_NAME} on ${GO_LIVE_CASE_ID}. Outcome: First of two signatures. The ${roleName(GO_LIVE_SIGNERS.second)} signs next.`
        : `${setupPersonWithRole(state, personId)} signed go-live for ${GO_LIVE_STAGE_NAME} on ${GO_LIVE_CASE_ID}. Outcome: Go-live is signed by both, with ${setupPersonWithRole(state, other ?? '')}. The ${roleName(GO_LIVE_CARRIER_ROLE_ID)} carries it out.`,
      timestamp: `${GO_LIVE_SIGN_DAY} · ${asFirst ? GO_LIVE_TIMES.controllerSigned : GO_LIVE_TIMES.cfoSigned}`,
    },
  };
}

export function carryOutRefusal(state: SetupState, personId: string): string | null {
  const open = goLiveOpenRefusal(state);
  if (open) return open;
  if (!state.goLive.controllerSignedById || !state.goLive.cfoSignedById) return 'Go-live is carried out once both have signed.';
  if (!setupHolds(state, personId, GO_LIVE_CARRIER_ROLE_ID)) return `Only an ${roleName(GO_LIVE_CARRIER_ROLE_ID)} carries out go-live.`;
  return null;
}

/** The Admin carries out the signed go-live: stage 8 is approved and Invoice starts on Mon 15 June. */
export function carryOutGoLive(state: SetupState, personId: string): SetupStep {
  const refusal = carryOutRefusal(state, personId);
  if (refusal) return refuse(refusal);
  const approved = approveSetupStage(state, 'go-live');
  if (!approved.ok) return approved;
  return {
    ok: true,
    next: { ...approved.next, goLive: { ...approved.next.goLive, carriedOutById: personId } },
    log: {
      event: `${setupPersonWithRole(state, personId)} carried out go-live for ${GO_LIVE_STAGE_NAME}, signed by the ${roleName(GO_LIVE_SIGNERS.first)} and the ${roleName(GO_LIVE_SIGNERS.second)}. Starts ${GO_LIVE_STARTS}`,
      timestamp: `${GO_LIVE_SIGN_DAY} · ${GO_LIVE_TIMES.carriedOut}`,
    },
  };
}

export function observeRefusal(state: SetupState, personId: string): string | null {
  if (!state.goLive.carriedOutById) return 'Go-live is observed once it is carried out.';
  if (state.goLive.observedById) return 'The observation is recorded.';
  if (!setupHolds(state, personId, GO_LIVE_OBSERVER_ROLE_ID)) return `Only the ${roleName(GO_LIVE_OBSERVER_ROLE_ID)} records the observation.`;
  return null;
}

export function observeGoLive(state: SetupState, personId: string): SetupStep {
  const refusal = observeRefusal(state, personId);
  if (refusal) return refuse(refusal);
  return {
    ok: true,
    next: { ...state, goLive: { ...state.goLive, observedById: personId } },
    log: { event: `${setupPersonWithRole(state, personId)} observed the go-live and recorded no exceptions`, timestamp: `${GO_LIVE_SIGN_DAY} · ${GO_LIVE_TIMES.observed}` },
  };
}

/* ---------- First day (o9a) ---------- */

function digitalEmployeeRoleIdById(employeeId: string): RoleId | undefined {
  return DIGITAL_EMPLOYEES_ROSTER.find((e) => e.id === employeeId)?.runsUnderRoleId;
}

/**
 * A finding of the first cycle that a person decides (rohan-s2p-process.md 14.1). Who decides comes
 * from route(), like every other case: `decidingRoleId` is the routed role and `actingRoleId` the role
 * that has it now (the role above when nobody in this workspace holds the routed role).
 */
export interface FirstDayFinding {
  id: string;
  question: string;
  kind: string;
  caseType: CaseType;
  employeeId: string;
  decidingRoleId: RoleId;
  actingRoleId: RoleId;
  /** The role the digital employee that raised it runs under: "running under AP lead". */
  runningUnderRoleId?: RoleId;
  raisedAt: string;
  amount: number;
  /** How many invoices the case covers (the batch covers 33). */
  invoices: number;
  facts: string;
  policy: string;
  hoursLeft: number;
  summary: string;
  proposedAction: string;
  /** Section 10.3 c: "No one holds Budget owner. Sent to Controller." From route(). */
  noHolderLine?: string;
  /** What the log says was raised: "exact duplicate stopped". */
  logWhat: string;
}

type FirstDayFindingBase = Omit<FirstDayFinding, 'decidingRoleId' | 'actingRoleId' | 'runningUnderRoleId' | 'hoursLeft' | 'noHolderLine'>;

/** The digital employee that checks invoice exceptions: the Exceptions analyst. */
export const EXCEPTIONS_EMPLOYEE_ID = 'emp-match-assistant';
const FC = FIRST_CYCLE;

/** 14.1: the five findings of the first cycle, S2P-0001 to S2P-0005, the duplicate keeping S2P-0001. */
const FIRST_CYCLE_BASES: readonly FirstDayFindingBase[] = [
  {
    id: FIRST_DAY_DUPLICATE.caseId,
    question: `Is invoice ${FIRST_DAY_DUPLICATE.invoice} a duplicate of one already paid?`,
    kind: 'Duplicate invoice',
    caseType: 'duplicate-invoice',
    employeeId: EXCEPTIONS_EMPLOYEE_ID,
    raisedAt: GO_LIVE_TIMES.firstCase,
    amount: FIRST_DAY_DUPLICATE.amount,
    invoices: FC.duplicate.count,
    facts: `exact duplicate of a bill paid on ${FIRST_DAY_DUPLICATE.paidOn.slice(4)}: same supplier, number, amount and purchase order · stopped before the payment proposal`,
    policy: 'Policy v1 · duplicate invoice',
    summary: `Duplicate invoice ${money(FIRST_DAY_DUPLICATE.amount)}: an exact duplicate of a bill already paid. In "proposes only" even an exact duplicate is confirmed by a person.`,
    proposedAction: 'Stopped before the payment proposal. A person confirms whether it is a duplicate.',
    logWhat: 'exact duplicate stopped',
  },
  {
    id: FC.matched.caseId,
    question: `Confirm ${FC.matched.count} matched invoices, ${money(FC.matched.amount)} together?`,
    kind: 'Matched invoices to confirm',
    caseType: 'invoice-match-exception',
    employeeId: EXCEPTIONS_EMPLOYEE_ID,
    raisedAt: FC.matched.raisedAt,
    amount: FC.matched.amount,
    invoices: FC.matched.count,
    facts: `${FC.matched.count} invoices · ${FC.matched.suppliers} suppliers · largest ${money(FC.matched.largest)} · all matched purchase order and receipt ${S2P_STORY.tolerance}`,
    policy: 'Policy v1 · invoice match',
    summary: `${FC.matched.count} invoices matched the purchase order and receipt ${S2P_STORY.tolerance}. The Exceptions analyst is in "proposes only", so nothing is scheduled without a person.`,
    proposedAction: 'Confirm the batch, and the invoices are scheduled for payment on their due dates.',
    logWhat: `${FC.matched.count} matched invoices proposed for payment`,
  },
  {
    id: FC.priceDifference.caseId,
    question: `Accept a price difference of ${money(FC.priceDifference.difference)} on invoice ${FC.priceDifference.invoice}?`,
    kind: 'Invoice match exception',
    caseType: 'invoice-match-exception',
    employeeId: EXCEPTIONS_EMPLOYEE_ID,
    raisedAt: FC.priceDifference.raisedAt,
    amount: FC.priceDifference.amount,
    invoices: 1,
    facts: `${FC.priceDifference.supplier} invoiced ${money(FC.priceDifference.amount)} against ${FC.priceDifference.po} for ${money(FC.priceDifference.poAmount)} · ${money(FC.priceDifference.difference)} above the purchase order price`,
    policy: 'Policy v1 · invoice match exception',
    summary: `Price difference of ${money(FC.priceDifference.difference)} on a ${money(FC.priceDifference.amount)} invoice, outside the tolerance (${S2P_STORY.tolerance}).`,
    proposedAction: 'Held before the payment proposal. A person decides whether the difference is paid.',
    logWhat: 'price difference held',
  },
  {
    id: FC.shortReceipt.caseId,
    question: `Pay invoice ${FC.shortReceipt.invoice} for ${FC.shortReceipt.invoiced} when ${FC.shortReceipt.received} were received?`,
    kind: 'Invoice match exception',
    caseType: 'invoice-match-exception',
    employeeId: EXCEPTIONS_EMPLOYEE_ID,
    raisedAt: FC.shortReceipt.raisedAt,
    amount: FC.shortReceipt.amount,
    invoices: 1,
    facts: `${FC.shortReceipt.supplier} invoiced ${FC.shortReceipt.invoiced} on ${FC.shortReceipt.po}, ${FC.shortReceipt.received} received · short receipt`,
    policy: 'Policy v1 · invoice match exception',
    summary: `Short receipt: ${FC.shortReceipt.received} received, ${FC.shortReceipt.invoiced} invoiced, ${money(FC.shortReceipt.amount)}.`,
    proposedAction: 'Held before the payment proposal. A person decides what is paid.',
    logWhat: 'short receipt held',
  },
  {
    id: FC.withoutPo.caseId,
    question: `Approve invoice ${FC.withoutPo.invoice} without a purchase order?`,
    kind: 'Invoice without a purchase order',
    caseType: 'invoice-without-po',
    employeeId: EXCEPTIONS_EMPLOYEE_ID,
    raisedAt: FC.withoutPo.raisedAt,
    amount: FC.withoutPo.amount,
    invoices: 1,
    facts: `${FC.withoutPo.supplier} · no purchase order quoted`,
    policy: 'Policy v1 · invoice without a purchase order',
    summary: `Invoice without a purchase order, ${money(FC.withoutPo.amount)}. The Budget owner approves it by amount band.`,
    proposedAction: 'Held before the payment proposal. A person approves it or asks for a purchase order.',
    logWhat: 'invoice without a purchase order held',
  },
];

/** The first day live, Mon 15 June, as an ISO date. */
const FIRST_DAY_DATE = GO_LIVE_DAY_ISO;

/** The roles someone holds in this workspace, for route(); undefined outside a new organisation. */
function workspaceHeldRoleIds(state: SetupState): RoleId[] | undefined {
  if (!state.running) return undefined;
  return ROLES.filter((r) => setupRoleHolders(state, r.id).length > 0).map((r) => r.id);
}

/** A finding as a case record, routed by route() through seedCase like every other case. */
function firstDayRecord(base: FirstDayFindingBase, state: SetupState | null): OperationalCase {
  const heldRoleIds = state ? workspaceHeldRoleIds(state) : undefined;
  return {
    ...seedCase({
      id: base.id,
      title: base.question,
      caseType: base.caseType,
      stage: 'invoice',
      stageLine: `${stageLabel('invoice')} ${base.caseType === 'duplicate-invoice' ? '5.1' : base.caseType === 'invoice-without-po' ? '5.2' : '5.3'}`,
      department: 'Accounts payable',
      raisedBy: digitalRaiser(base.employeeId),
      raisedByLabel: catalogueEntry(base.employeeId)?.name ?? base.employeeId,
      raisedAt: `${FIRST_DAY_DATE}T${base.raisedAt}`,
      amount: base.amount,
      status: TO_DECIDE_STATUS,
      severity: 'Medium',
      needsDecision: true,
      // 14.1: in "proposes only" every finding waits for a person, whatever the amount; the policy
      // approved in stage 5 sets the time limit.
      policy: { limit: null, hoursAllowed: policyRowValues(state, base.caseType).hoursAllowed },
      ...(heldRoleIds ? { heldRoleIds } : {}),
      businessDeadline: null,
      summary: `${base.summary} ${base.policy}.`,
      proposedAction: base.proposedAction,
      listed: false,
      updatedAt: base.raisedAt,
    }),
    // Lead ruling (prompt 14.3 B): the time limit route() sets runs from when the case was raised,
    // on the first day's clock, like daily cases (Kiran K6): once it passes, the role above has it.
  };
}

function findingOf(base: FirstDayFindingBase, record: OperationalCase, hoursLeft: number): FirstDayFinding | null {
  if (!record.decidingRoleId) return null;
  return {
    ...base,
    decidingRoleId: record.decidingRoleId,
    actingRoleId: record.escalatedToRoleId ?? record.decidingRoleId,
    ...(record.raisedBy?.runningUnderRoleId ? { runningUnderRoleId: record.raisedBy?.runningUnderRoleId } : {}),
    hoursLeft,
    ...(record.noHolderLine ? { noHolderLine: record.noHolderLine } : {}),
  };
}

/** The first finding of the first cycle, S2P-0001, routed with the seeded holders: the duplicate the set-up tour opens. Placeholder figures (D5). */
export const FIRST_DAY_CASE: FirstDayFinding = (() => {
  const f = findingOf(FIRST_CYCLE_BASES[0], firstDayRecord(FIRST_CYCLE_BASES[0], null), DEFAULT_TIME_LIMIT_HOURS);
  if (!f) throw new Error('The first case must be decided by a person');
  return f;
})();

/**
 * The first day's cases as case records, routed by route() like every other case (through
 * seedCase), so the person who decides can take one and open it on the case page. Not listed with
 * the daily story's cases.
 */
export function firstDayCaseRecords(state: SetupState): OperationalCase[] {
  return firstDayRecordsAll(state).filter((r) => r.decidingRoleId);
}

/** Every finding of the first cycle as a record routed in this workspace. */
function firstDayRecordsAll(state: SetupState): OperationalCase[] {
  return firstDayFindings(state).map((base) => firstDayRecord(base, state));
}

/** The first case taken on the first day: claimed at its own time, as the set-up log says. */
export function withFirstDayClaim(c: OperationalCase, personId: string): OperationalCase {
  return { ...c, claimedBy: { personId, at: GO_LIVE_TIMES.claimed }, updatedAt: GO_LIVE_TIMES.claimed };
}

/** True when the Exceptions analyst works in this workspace: it checks invoice exceptions (14.2). */
export function exceptionsChecked(state: SetupState): boolean {
  return workingAssignments(state).some((a) => a.employeeId === EXCEPTIONS_EMPLOYEE_ID && !a.fromNextCycle);
}

/** QA PR18 item 2: the Exceptions analyst was approved after the first cycle: it checks exceptions from the next cycle. */
export function exceptionsCheckedFromNextCycle(state: SetupState): boolean {
  return !exceptionsChecked(state) && workingAssignments(state).some((a) => a.employeeId === EXCEPTIONS_EMPLOYEE_ID && a.fromNextCycle);
}

/** The id of the request "No digital employee checks invoice exceptions. Assign one?" (the Inbox's id for it). */
export const NO_EXCEPTIONS_CHECK_REQUEST_ID = 'REQ-EXC-0001';

/**
 * THE one selector of what the first cycle did (14.1, 14.2, 14.3), read by the Inbox's "First cycle"
 * card, Home, Process flow, Brief and Ask. Zero and "not run yet" until the first cycle runs: no
 * page shows a result the user did not cause. Every invoice read is accounted for.
 */
export interface FirstCycleSummary {
  ran: boolean;
  read: number;
  /** Total of every invoice read. */
  amount: number;
  matched: { count: number; amount: number };
  /** Match the purchase order; the receipt is not recorded yet. No case yet. */
  waiting: { count: number; amount: number };
  /** Invoices raised to a person one by one besides the batch (duplicate, exceptions, without a purchase order). */
  raised: { count: number; amount: number };
  /** 14.2 and 14.3: invoices left in the AP team's ERP worklist while no digital employee checks exceptions. */
  notMatched: { count: number; amount: number } | null;
  /** Cases raised for a person. */
  cases: number;
  /** 14.3 point 3: "4 single invoices and 1 batch of 33 matched invoices"; null with no batch. */
  casesNote: string | null;
  /** True once a person confirmed the batch of matched invoices. */
  batchConfirmed: boolean;
  /** 14.3: "41 invoices read · 33 matched, waiting for one confirmation · ..."; the short form with no digital employee assigned. */
  line: string;
  /** 14.3 point 1: "33 invoices matched in the ERP. 8 need attention ..."; null otherwise. */
  notMatchedLine: string | null;
  /** 14.1: what a first-day touchless rate reads; a dash with no digital employee assigned (14.3 point 2). */
  touchless: string;
  /** Beside the touchless rate: "No digital employee assigned" when nobody checks exceptions, else null. */
  touchlessNote: string | null;
  /** What the Invoice stage shows for exceptions: "Manual today" when nobody checks them. */
  exceptions: string;
}

/** 14.1: a first-day touchless rate, wherever one is shown. */
export const FIRST_DAY_TOUCHLESS = '0% · proposes only';
/** 14.3 point 2: a figure no digital employee produced reads as a dash. [decide] An en dash, as em-dashes are banned in copy. */
export const NO_FIGURE = '–';
export const NO_EXCEPTIONS_EMPLOYEE = 'No digital employee assigned';

/** The outcome that confirms the batch of matched invoices. */
export const CONFIRM_BATCH_OUTCOME_ID = 'confirm-matched-batch';

/** 14.3 point 1: the 8 left in the ERP worklist, by group (4 waiting, 2 not matched, 1 likely duplicate, 1 without a purchase order). */
function worklistGroups(): string {
  const notMatched = [FC.priceDifference, FC.shortReceipt].length;
  return `${FC.waiting.count} wait for a receipt, ${notMatched} did not match, ${FC.duplicate.count} is a likely duplicate and 1 has no purchase order`;
}

export function firstCycleSummary(
  state: SetupState,
  /** The workspace's case records, to know whether the batch was confirmed (14.3 point 3). */
  records: readonly Pick<OperationalCase, 'id' | 'decidedOutcomeId'>[] = [],
): FirstCycleSummary {
  const ran = state.goLive.firstCycleRan;
  const checked = exceptionsChecked(state);
  const fromNext = exceptionsCheckedFromNextCycle(state);
  const exceptionsAssignment = workingAssignments(state).find((a) => a.employeeId === EXCEPTIONS_EMPLOYEE_ID);
  const exceptionsMode = exceptionsAssignment ? assignmentMode(exceptionsAssignment).mode : 'proposes-only';
  const cases = firstDayCases(state);
  const zero = { count: 0, amount: 0 };
  const matched = ran ? { count: FC.matched.count, amount: FC.matched.amount } : zero;
  const raisedCases = cases.filter((c) => c.id !== FC.matched.caseId);
  const hasBatch = cases.some((c) => c.id === FC.matched.caseId);
  const raised = ran && checked ? { count: raisedCases.reduce((n, c) => n + c.invoices, 0), amount: raisedCases.reduce((n, c) => n + c.amount, 0) } : zero;
  const waiting = ran && checked ? { count: FC.waiting.count, amount: FC.waiting.amount } : zero;
  const notMatched = ran && !checked ? { count: FIRST_CYCLE_NOT_MATCHED, amount: FC.total - FC.matched.amount } : null;
  const read = ran ? FC.read : 0;
  const batchConfirmed = hasBatch && records.some((r) => r.id === FC.matched.caseId && r.decidedOutcomeId === CONFIRM_BATCH_OUTCOME_ID);
  // [decide] Once confirmed, "33 matched and confirmed" (14.3 point 3 asks only that the line stays true).
  const matchedText = batchConfirmed ? `${matched.count} matched and confirmed` : `${matched.count} matched, waiting for one confirmation`;
  const line = !ran
    ? 'The first cycle has not run yet: 0 invoices read.'
    : notMatched
      ? fromNext
        ? `${matched.count} matched in the ERP · ${notMatched.count} in the AP team's ERP worklist · the Exceptions analyst starts at the next cycle`
        : `${matched.count} matched in the ERP · ${notMatched.count} in the AP team's ERP worklist · no digital employee assigned`
      : `${read} invoices read · ${matchedText} · ${waiting.count} waiting for a receipt · ${raised.count} raised one by one`;
  return {
    ran,
    read,
    amount: ran ? FC.total : 0,
    matched,
    waiting,
    raised,
    notMatched,
    cases: cases.length,
    casesNote: hasBatch ? `${raisedCases.length} single invoice${raisedCases.length === 1 ? '' : 's'} and 1 batch of ${FC.matched.count} matched invoices` : null,
    batchConfirmed,
    line,
    notMatchedLine: notMatched
      ? fromNext
        ? `${matched.count} invoices matched in the ERP. ${notMatched.count} need attention and stay in the AP team's worklist in the ERP today: ${worklistGroups()}. The Exceptions analyst, approved after this cycle, checks them from the next cycle.`
        : `${matched.count} invoices matched in the ERP. ${notMatched.count} need attention and stay in the AP team's worklist in the ERP, as before: ${worklistGroups()}. No digital employee is assigned to check them.`
      : null,
    // One selector for the mode (assignmentMode, as the Digital employees list reads it). The first-day
    // rate "0% · proposes only" is shown only while it is still true; a dash with no digital employee (14.3 point 2).
    touchless: !ran ? 'Not run yet' : notMatched ? NO_FIGURE : exceptionsMode === 'acts-within-limits' ? 'Not measured yet since the move-up' : FIRST_DAY_TOUCHLESS,
    touchlessNote: ran && notMatched ? (fromNext ? 'The Exceptions analyst starts at the next cycle' : NO_EXCEPTIONS_EMPLOYEE) : null,
    exceptions: checked
      ? exceptionsMode === 'acts-within-limits' ? 'Exceptions analyst · acts within limits' : 'Exceptions analyst · proposes only'
      : fromNext
        ? 'Manual today · the Exceptions analyst starts at the next cycle'
        : 'Manual today',
  };
}

/** Rohan 14.1: what happens to the invoices waiting for a receipt, said wherever their count is shown. */
export const WAITING_FOR_RECEIPT_NOTE = `Checked again each cycle. If a receipt is still missing after two working days, they go to the ${ROLES_BY_ID['receiving-clerk'].name} role.`;

/** One figure on the "First cycle" card, Home, Process flow, Brief and Ask: a count, or a dash with its note. */
export interface FirstCycleFigure {
  label: string;
  value: number | string;
  note?: string;
}

/**
 * What the first cycle did, as figures on the "First cycle" card, Home, Process flow, Brief and
 * Ask, from `firstCycleSummary`. Zero until the first cycle runs. Placeholder figures (D5).
 */
export function firstCycleFigures(state: SetupState, records: readonly Pick<OperationalCase, 'id' | 'decidedOutcomeId'>[] = []): FirstCycleFigure[] {
  const s = firstCycleSummary(state, records);
  const casesFigure: FirstCycleFigure = { label: 'Cases raised for a person', value: s.cases, ...(s.casesNote ? { note: s.casesNote } : {}) };
  if (s.notMatched) {
    // 14.3 point 2: the ERP's own three-way match matched them; no digital employee is credited.
    return [
      { label: 'Invoices read', value: s.read },
      { label: 'Matched in the ERP', value: s.matched.count },
      { label: "In the AP team's ERP worklist", value: s.notMatched.count },
      { label: 'Matched without a person', value: NO_FIGURE, note: s.touchlessNote ?? NO_EXCEPTIONS_EMPLOYEE },
      casesFigure,
    ];
  }
  return [
    { label: 'Invoices read', value: s.read },
    { label: s.batchConfirmed ? 'Matched and confirmed' : 'Matched, waiting for one confirmation', value: s.matched.count },
    { label: 'Waiting for a receipt', value: s.waiting.count, ...(s.waiting.count ? { note: WAITING_FOR_RECEIPT_NOTE } : {}) },
    { label: 'Raised one by one', value: s.raised.count },
    casesFigure,
    // [decide] "Written without a person": in "proposes only" nothing is written until a person decides.
    { label: 'Written without a person', value: 0 },
  ];
}

/** The first day's findings: raised only when the digital employee that finds them was approved (14.2). */
function firstDayFindings(state: SetupState): readonly FirstDayFindingBase[] {
  if (!state.goLive.firstCycleRan) return [];
  return exceptionsChecked(state) ? FIRST_CYCLE_BASES : [];
}

/** The first day's cases for a person: the findings route() sends to a person in this workspace. */
export function firstDayCases(state: SetupState): FirstDayFinding[] {
  const routed = firstDayRecordsAll(state);
  return firstDayFindings(state).flatMap((base) => {
    const record = routed.find((x) => x.id === base.id);
    const f = record ? findingOf(base, record, policyRowValues(state, base.caseType).hoursAllowed) : null;
    return f ? [f] : [];
  });
}

/** The role route() gives a first-day case in this workspace, or null when no person decides. */
export function firstDayDecidingRoleId(state: SetupState, caseId: string): RoleId | null {
  return firstDayRecordsAll(state).find((r) => r.id === caseId)?.decidingRoleId ?? null;
}

/** Cases on the first day that `personId` decides: the holders of the role that has it now. */
export function firstDayDecisionsFor(state: SetupState, personId: string): FirstDayFinding[] {
  return firstDayCases(state).filter((c) => setupHolds(state, personId, c.actingRoleId));
}

/** 14.2: the request raised when no digital employee checks invoice exceptions. */
export const NO_EXCEPTIONS_CHECK_QUESTION = 'No digital employee checks invoice exceptions. Assign one?';

/**
 * 14.2: after the first cycle, with no digital employee assigned to check exceptions, one request
 * goes to the owner of the AP lead role (the Controller), or the role that acts for it when nobody
 * holds it (route()'s escalation, as for every set-up item); the Admin is informed. It closes
 * itself once a digital employee checks exceptions. Null otherwise.
 */
export function noExceptionsCheckRequest(state: SetupState): { toRoleId: RoleId; ownerRoleId: RoleId } | null {
  if (!state.goLive.firstCycleRan || exceptionsChecked(state) || exceptionsCheckedFromNextCycle(state)) return null;
  const ownerRoleId = ROLES_BY_ID['ap-lead'].ownerRoleId;
  return { toRoleId: setupActingRoleId(state, ownerRoleId), ownerRoleId };
}

export function firstCycleRefusal(state: SetupState): string | null {
  if (!state.goLive.carriedOutById) return 'The first cycle runs once go-live is carried out.';
  if (state.goLive.firstCycleRan) return 'The first cycle has run.';
  return null;
}

/**
 * The first cycle on Mon 15 June at 08:00, scheduled by go-live: the approved digital employees
 * start in "proposes only" and the first finding reaches a role queue. The Inbox then shows the first day.
 */
export function runFirstCycle(state: SetupState): SetupStep {
  const refusal = firstCycleRefusal(state);
  if (refusal) return refuse(refusal);
  const next = { ...state, goLive: { ...state.goLive, firstCycleRan: true, firstDayShown: true } };
  const names = workingAssignments(state).map((a) => catalogueEntry(a.employeeId)?.name ?? a.employeeId);
  const raised: SetupLogDraft[] = [...firstDayCases(next)]
    .sort((a, b) => a.raisedAt.localeCompare(b.raisedAt))
    .map((c) => {
      const entry = catalogueEntry(c.employeeId);
      return {
        event: `Raised case ${c.id} for the ${roleName(c.actingRoleId)} queue: ${c.logWhat}${c.noHolderLine ? `. ${c.noHolderLine}` : ''}`,
        timestamp: `${FIRST_DAY_LOG_DAY} · ${c.raisedAt}`,
        actor: { name: entry?.name ?? c.employeeId, type: 'Digital' as const, role: `running under ${roleName(entry?.runsUnderRoleId ?? c.decidingRoleId)}` },
      };
    });
  // 14.1 and 14.2: the cycle's summary, every invoice read accounted for, after the cases it raised.
  const summary = firstCycleSummary(next);
  const unassigned = noExceptionsCheckRequest(next);
  const more: SetupLogDraft[] = [
    ...raised,
    {
      event: `First cycle on ${GO_LIVE_STAGE_NAME}: ${summary.line}${summary.notMatchedLine ? `. ${summary.notMatchedLine}` : ''}`,
      timestamp: `${FIRST_DAY_LOG_DAY} · ${FIRST_CYCLE_SUMMARY_AT}`,
      actor: { name: 'First cycle', type: 'System', role: 'scheduled' },
    },
    ...(unassigned
      ? [
          {
            event: `Raised a request to the ${roleName(unassigned.toRoleId)}, the owner of the ${roleName('ap-lead')} role: "${NO_EXCEPTIONS_CHECK_QUESTION}" The ${roleName('admin')} is informed`,
            timestamp: `${FIRST_DAY_LOG_DAY} · ${FIRST_CYCLE_SUMMARY_AT}`,
            actor: { name: 'First cycle', type: 'System' as const, role: 'scheduled' },
          },
        ]
      : []),
  ];
  return {
    ok: true,
    next,
    log: {
      event: `Started the ${joinAnd(names)} on ${GO_LIVE_STAGE_NAME}, in "proposes only"`,
      timestamp: `${FIRST_DAY_LOG_DAY} · ${FIRST_CYCLE_AT}`,
      actor: { name: 'First cycle', type: 'System', role: 'scheduled' },
    },
    more,
  };
}

/** The Inbox shows the first day again, once the first cycle has run. */
export function showFirstDay(state: SetupState): SetupState {
  return state.goLive.firstCycleRan ? { ...state, goLive: { ...state.goLive, firstDayShown: true } } : state;
}

/** Back to the daily story (17 November) in the Inbox. The first day stays recorded. */
export function leaveFirstDay(state: SetupState): SetupState {
  return { ...state, goLive: { ...state.goLive, firstDayShown: false } };
}

export function claimFirstCaseRefusal(state: SetupState, personId: string): string | null {
  const c = firstDayCases(state).find((x) => x.id === FIRST_DAY_CASE.id);
  if (!c) return 'No case is waiting.';
  if (state.goLive.firstCaseClaimedById) return `Taken by ${personName(state.goLive.firstCaseClaimedById)}.`;
  if (!setupHolds(state, personId, c.actingRoleId)) return `Only ${/^[AEIOU]/.test(roleName(c.actingRoleId)) ? 'an' : 'a'} ${roleName(c.actingRoleId)} takes this case.`;
  return null;
}

/** "Take this case" on the first day: claims it for the AP lead. */
export function claimFirstCase(state: SetupState, personId: string): SetupStep {
  const refusal = claimFirstCaseRefusal(state, personId);
  if (refusal) return refuse(refusal);
  return {
    ok: true,
    next: { ...state, goLive: { ...state.goLive, firstCaseClaimedById: personId } },
    log: { event: `${setupPersonWithRole(state, personId)} took case ${FIRST_DAY_CASE.id}`, timestamp: `${FIRST_DAY_LOG_DAY} · ${GO_LIVE_TIMES.claimed}` },
  };
}

/* ---------- Set-up cases waiting for a person ---------- */

export interface SetupWaitingItem {
  id: string;
  /** The decision, as a question. */
  title: string;
  stageId: SetupStageId;
}

/**
 * Everything in set-up that waits for `personId` to decide now: the conflict choice, approvals,
 * access requests, the role owner's case (ASG), the move-up (MUP) and the go-live steps. Set-up
 * cases are listed on the set-up screens, never in the business Inbox.
 */
export function setupWaitingFor(state: SetupState, personId: string, log: LogChainCheck = null): SetupWaitingItem[] {
  if (!state.running) return [];
  const items: SetupWaitingItem[] = [];
  const open = (id: SetupStageId) => canOpenSetupStage(state, id);
  if (open('roles-and-scope')) {
    for (const c of setupMapping(state).conflicts) {
      if (conflictChoiceRefusal(state, personId, c.key) === null) {
        items.push({ id: 'Conflict', title: `Which role does ${c.name} keep?`, stageId: 'roles-and-scope' });
      }
    }
    if (approveMappingRefusal(state, personId) === null) {
      items.push({ id: 'Mapping', title: 'Approve the role mapping and the owners it names?', stageId: 'roles-and-scope' });
    }
  }
  if (open('data-in-step') && agreeSnapshotRefusal(state, personId) === null) {
    items.push({ id: 'Snapshot', title: 'Agree the opening snapshot?', stageId: 'data-in-step' });
  }
  if (open('process-and-policy')) {
    if (reviewPolicyRefusal(state, personId) === null) items.push({ id: SETUP_POLICY_REQUEST.id, title: 'Review approval policy version 1?', stageId: 'process-and-policy' });
    if (approvePolicyRefusal(state, personId) === null) items.push({ id: SETUP_POLICY_REQUEST.id, title: 'Approve approval policy version 1?', stageId: 'process-and-policy' });
  }
  if (open('people')) {
    for (const roleId of accessRequestRoleIds(state)) {
      if (accessRequestRefusal(state, personId, roleId) === null) {
        items.push({ id: accessRequestId(state, roleId), title: `Who holds the ${roleName(roleId)} role?`, stageId: 'people' });
      }
      const request = state.people.requests[roleId];
      if (request?.status === 'sent-back' && sendAccessRequestRefusal(state, personId, roleId) === null) {
        const owner = request.decidedById ? personName(request.decidedById) : roleName(accessRequestDeciderRoleId(roleId));
        items.push({ id: request.id, title: `${owner} asked for a change to ${roleName(roleId)}: change it and propose again?`, stageId: 'people' });
      }
    }
  }
  if (open('digital-employees')) {
    for (const a of state.digital.assignments) {
      const name = catalogueEntry(a.employeeId)?.name ?? a.employeeId;
      if (decideAssignmentRefusal(state, personId, a.id) === null) {
        items.push({ id: a.id, title: `Let the ${name} run under the ${roleName(a.roleId)} role?`, stageId: 'digital-employees' });
      }
      if (a.moveUp && decideMoveUpRefusal(state, personId, a.moveUp.id) === null) {
        items.push({ id: a.moveUp.id, title: `Move the ${name} up from "proposes only"?`, stageId: 'digital-employees' });
      }
    }
  }
  if (open('go-live')) {
    for (const roleId of goLiveRoleGaps(state)) {
      if (acceptGapRefusal(state, personId, roleId) === null) {
        items.push({ id: 'Go-live', title: `Accept the ${roleName(roleId)} gap for go-live?`, stageId: 'go-live' });
      }
    }
    if (dryRunRefusal(state, personId) === null) items.push({ id: 'Go-live', title: "Run the dry run on last month's invoices?", stageId: 'go-live' });
    if (stopTestRefusal(state, personId) === null) {
      items.push({ id: 'Go-live', title: state.goLive.stopTest.stoppedById ? 'Resume after the stop control test?' : 'Test the stop control?', stageId: 'go-live' });
    }
    if (signGoLiveRefusal(state, personId, log) === null) items.push({ id: 'Go-live', title: `Sign go-live for ${GO_LIVE_STAGE_NAME}?`, stageId: 'go-live' });
    if (carryOutRefusal(state, personId) === null) items.push({ id: 'Go-live', title: `Carry out go-live for ${GO_LIVE_STAGE_NAME}?`, stageId: 'go-live' });
    if (observeRefusal(state, personId) === null) items.push({ id: 'Go-live', title: 'Record your observation of the go-live?', stageId: 'go-live' });
  }
  return items;
}

/* ---------- The onboarding tour (UI-14, K12): what Next does on each step ---------- */

/**
 * Set-up actions the onboarding tour performs when the presenter presses Next, as the person
 * signed in for that step (the step's persona holds `SETUP_TOUR_ACTION_ROLES[action]`). Each one
 * calls the same set-up functions as the screens, so every refusal still applies, and an action
 * the presenter has already done on the screen is skipped.
 */
export type SetupTourAction =
  | 'setup-sync-directory'
  | 'setup-complete-directory'
  | 'setup-choose-groups'
  | 'setup-read-people'
  | 'setup-leave-out-person'
  | 'setup-translate-roles'
  | 'setup-send-conflict'
  | 'setup-decide-conflict'
  | 'setup-send-mapping'
  | 'setup-approve-mapping'
  | 'setup-test-erp'
  | 'setup-complete-systems'
  | 'setup-send-data-report'
  | 'setup-agree-snapshot'
  | 'setup-load-policy'
  | 'setup-review-policy'
  | 'setup-approve-policy'
  | 'setup-send-requests'
  | 'setup-confirm-tour-request'
  | 'setup-confirm-other-requests'
  | 'setup-propose-tour-employee'
  | 'setup-approve-tour-assignment'
  | 'setup-propose-move-up'
  | 'setup-complete-digital'
  | 'setup-dry-run'
  | 'setup-stop-and-accept-gaps'
  | 'setup-resume-and-sign'
  | 'setup-sign-cfo'
  | 'setup-carry-out'
  | 'setup-take-first-case'
  | 'setup-pass-month-end'
  | 'setup-approve-move-up';

/**
 * Who performs each tour action: an invitation account (K13), or the holder of a role; null where
 * several people act in turn, or the schedule does.
 */
export type SetupActorRef = RoleId | 'first-admin' | 'sponsor';

export const SETUP_TOUR_ACTION_ROLES: Readonly<Record<SetupTourAction, SetupActorRef | null>> = {
  'setup-sync-directory': 'first-admin',
  'setup-complete-directory': 'first-admin',
  'setup-choose-groups': 'first-admin',
  'setup-read-people': 'first-admin',
  'setup-leave-out-person': 'first-admin',
  'setup-translate-roles': 'first-admin',
  'setup-send-conflict': 'first-admin',
  'setup-decide-conflict': 'sponsor',
  'setup-send-mapping': 'first-admin',
  'setup-approve-mapping': 'sponsor',
  // K13: no Platform engineer exists in stage 3; the first administrator connects the ERP.
  'setup-test-erp': 'first-admin',
  'setup-complete-systems': 'first-admin',
  'setup-send-data-report': 'first-admin',
  'setup-agree-snapshot': SNAPSHOT_AGREER_ROLE_ID,
  'setup-load-policy': POLICY_CHAIN.loads,
  'setup-review-policy': POLICY_CHAIN.reviews,
  'setup-approve-policy': POLICY_CHAIN.approves,
  'setup-send-requests': 'first-admin',
  'setup-confirm-tour-request': 'controller',
  // Each remaining request is confirmed by the owner of its role, in that person's name.
  'setup-confirm-other-requests': null,
  'setup-propose-tour-employee': 'first-admin',
  'setup-approve-tour-assignment': 'controller',
  'setup-propose-move-up': 'controller',
  'setup-complete-digital': 'first-admin',
  'setup-dry-run': GO_LIVE_CARRIER_ROLE_ID,
  'setup-stop-and-accept-gaps': GO_LIVE_SIGNERS.second,
  'setup-resume-and-sign': GO_LIVE_SIGNERS.first,
  'setup-sign-cfo': GO_LIVE_SIGNERS.second,
  // Carried out by the Admin; the first cycle then runs on its schedule.
  'setup-carry-out': GO_LIVE_CARRIER_ROLE_ID,
  'setup-take-first-case': FIRST_DAY_CASE.decidingRoleId,
  // The scheduled month-end close.
  'setup-pass-month-end': null,
  'setup-approve-move-up': 'cfo',
};

/** The access request the tour opens (o6): the AP lead role, owned by the Controller. */
export const SETUP_TOUR_REQUEST_ROLE_ID: RoleId = 'ap-lead';
/**
 * K16: the request the tour has its owner send back, with the owner's own words, and the change
 * the first administrator makes before proposing it again.
 */
export const SETUP_TOUR_SEND_BACK: { roleId: RoleId; reason: string; scopeFrom: ScopeFrom } = {
  roleId: 'buyer',
  reason: 'Buyers work by purchasing category. Take their scope from the category attribute, not only the entity.',
  scopeFrom: 'category',
};
/** The digital employee the tour proposes (o7, o7b) and later moves up: the Exceptions analyst. */
export const SETUP_TOUR_EMPLOYEE_ID = FIRST_DAY_CASE.employeeId;
/**
 * K12: the set-up ends with the Exceptions analyst and the Trade compliance analyst in
 * "proposes only". The tour proposes and approves the second alongside the first.
 */
export const SETUP_TOUR_ALSO_EMPLOYEE_IDS: readonly string[] = ['emp-trade-compliance-analyst'];
/** The conflict outcome the sponsor chooses in the tour. */
export const SETUP_TOUR_CONFLICT_OUTCOME: ConflictOutcomeId = 'keep:ap-lead';

/** What a set-up screen opens on during a tour step: a request, a case, a list, or the choice of a digital employee for a role (s7). */
export type SetupTourView = 'list' | 'request' | 'propose' | 'assignment' | 'move-up';

/** The role whose choice the Digital employees screen opens for `view` (s7): the tour's digital employee's role, or null. */
export function setupTourChooseRoleId(view: SetupTourView | null): RoleId | null {
  return view === 'propose' ? (catalogueEntry(SETUP_TOUR_EMPLOYEE_ID)?.runsUnderRoleId ?? null) : null;
}

/** The role whose access request the People screen opens for `view`, or null for the list. */
export function setupTourRequestRoleId(view: SetupTourView | null): RoleId | null {
  return view === 'request' ? SETUP_TOUR_REQUEST_ROLE_ID : null;
}

/** The ASG or MUP case the Digital employees screen opens for `view`, or null for the list. */
export function setupTourCaseId(state: Pick<SetupState, 'digital'>, view: SetupTourView | null): string | null {
  const c = assignmentFor(state, SETUP_TOUR_EMPLOYEE_ID);
  if (view === 'assignment') return c?.id ?? null;
  if (view === 'move-up') return c?.moveUp?.id ?? null;
  return null;
}

/** The person who performs a tour action: an invitation account, or the first holder of the role (the Admin is the first administrator). */
export function setupTourActorId(state: SetupState, ref: SetupActorRef): string {
  if (ref === 'first-admin' || ref === 'admin') return SETUP_BOOTSTRAP.firstAdminId;
  if (ref === 'sponsor') return SETUP_BOOTSTRAP.sponsorId;
  // K15: who holds the role depends on the mapping; with nobody, the step is refused with its reason.
  return setupRoleHolderIds(state, ref)[0] ?? '';
}

/** The ERP test the tour records: Norvik's seeded counts, marked simulated, with the reason. */
export const SETUP_TOUR_ERP_TEST: ErpTestResult = {
  source: 'simulated',
  counts: SETUP_ERP_SEEDED_COUNTS,
  note: 'The tour uses the seeded counts. Press Test connection with the integration gateway running to read live counts.',
};

/**
 * The tour's action as one set-up step: every step it takes, in order, with one log line each.
 * Steps the screens refuse (already done by the presenter, or not allowed) are left out. Fails
 * only when nothing could be done.
 */
export function runSetupTourAction(state: SetupState, action: SetupTourAction, log: LogChainCheck = null): SetupStep {
  const role = SETUP_TOUR_ACTION_ROLES[action];
  const who = role ? setupTourActorId(state, role) : '';
  const moves: ((s: SetupState) => SetupStep)[] = (() => {
    switch (action) {
      case 'setup-sync-directory':
        return [
          (s) => {
            if (s.directory.syncCount > 0) return refuse('Synced.');
            // The tour shows Directory groups, the choice the demo simulates.
            const r = runDirectorySync({ ...s, directory: { ...s.directory, source: 'directory-groups' } });
            return { ok: true, next: r.next, log: r.log };
          },
        ];
      case 'setup-complete-directory':
        return [completeDirectoryStage];
      // K15: Next makes the story's choices in stage 2, through the same functions as the screen.
      case 'setup-choose-groups':
        return [
          (s) => {
            const refusal = mappingEditRefusal(s, who);
            if (refusal) return refuse(refusal);
            const next = setRolesStep(tourChooseGroups(s), 'choose');
            const kept = keptGroups(next).length;
            return {
              ok: true,
              next,
              log: {
                event: `Groups chosen: ${kept} kept, ${foundGroups(next).length - kept} left out. The members of a group left out are never read`,
                timestamp: `${ROLES_LOG_DAY} · 09:05`,
              },
            };
          },
        ];
      case 'setup-read-people':
        return [(s) => readChosenGroups(s, who)];
      case 'setup-leave-out-person':
        return [
          (s) => {
            const refusal = mappingEditRefusal(s, who);
            if (refusal) return refuse(refusal);
            const { key, reason } = SETUP_TOUR_LEFT_OUT;
            const present = setupMapping(s).people.some((p) => p.key === key) && s.roles.leftOut[key] === undefined;
            const step = present ? leaveOutPerson(s, who, key, reason) : null;
            if (step && step.ok) return { ...step, next: setRolesStep(step.next, 'translate') };
            const m = setupMapping(s);
            return {
              ok: true,
              next: setRolesStep(s, 'translate'),
              log: { event: `People of the kept groups checked: ${m.people.length} read, ${m.leftOutPeople.length} left out`, timestamp: `${ROLES_LOG_DAY} · 09:20` },
            };
          },
        ];
      case 'setup-translate-roles':
        return [
          (s) => {
            const refusal = mappingEditRefusal(s, who);
            if (refusal) return refuse(refusal);
            const next = tourTranslateRoles(s);
            return {
              ok: true,
              next,
              log: { event: `Groups translated to roles: ${mappingSummary(next)}. Nothing is assigned until the sponsor approves`, timestamp: `${ROLES_LOG_DAY} · 09:30` },
            };
          },
        ];
      case 'setup-send-conflict':
        return setupMapping(state).conflicts.map((c) => (s: SetupState) => sendConflictToDecider(s, who, c.key));
      case 'setup-decide-conflict':
        return setupMapping(state).conflicts.map((c) => (s: SetupState) => {
          const first: ConflictOutcomeId = `keep:${c.roleIds[0]}`;
          const keep = c.roleIds.includes('ap-lead') ? SETUP_TOUR_CONFLICT_OUTCOME : first;
          return decideConflict(s, who, c.key, keep, '');
        });
      case 'setup-send-mapping':
        return [(s) => sendMappingForApproval(s, who)];
      case 'setup-approve-mapping':
        return [(s) => approveMapping(s, who)];
      // SC-34: Next fills the example values, tests, chooses the access of each system, then sends.
      case 'setup-test-erp':
        return [
          ...CONNECTABLE_SYSTEMS.flatMap((c) => [
            (s: SetupState) =>
              systemReady(s, c.id) || systemConnection(s, c.id)?.leftOutReason ? refuse('Done.') : testSystemConnection(s, who, c.id, c.example, SETUP_TOUR_ERP_TEST),
            (s: SetupState) => (systemConnection(s, c.id)?.access || !systemConnection(s, c.id)?.test?.ok ? refuse('Chosen.') : chooseSystemAccess(s, who, c.id, 'read-only')),
          ]),
          (s) => sendSystemsForApproval(s, who),
        ];
      // SC-34: Next runs the check, sends one list to be fixed, runs it again, accepts the rest, sends the report.
      case 'setup-send-data-report':
        return [
          (s) => (s.data.check ? refuse('Run.') : runDataCheck(s, who)),
          (s) => {
            const first = dataChecksFor(s)[0];
            return first && !(s.data.fixRequested ?? []).length ? requestDataFix(s, who, first.id) : refuse('Asked.');
          },
          (s) => ((s.data.fixRequested ?? []).some((id) => !(s.data.fixed ?? []).includes(id)) ? runDataCheck(s, who) : refuse('Run.')),
          (s) => {
            const open = openDataGaps(s);
            if (!open.length || !s.data.check) return refuse('Nothing open.');
            let next = s;
            const logs: SetupLogDraft[] = [];
            for (const row of open) {
              const r = acceptDataGap(next, who, row.id, DATA_GAP_REASON_SUGGESTION);
              if (!r.ok) return r;
              next = r.next;
              logs.push(r.log);
            }
            return { ok: true, next, log: logs[0], more: logs.slice(1) };
          },
          (s) => sendDataReport(s, who),
        ];
      case 'setup-complete-systems':
        // IN-01: the owner approves read access from the case in their Inbox, then the stage closes.
        return [(s) => approveErpAccess(s, setupTourActorId(s, ERP_APPROVER_ROLE_ID)), completeSystemsStage];
      case 'setup-agree-snapshot':
        return [(s) => agreeOpeningSnapshot(s, who)];
      case 'setup-load-policy':
        // By hand: start from the suggested policy, edit one row's time limit, confirm the rest, send.
        return [
          (s) => (s.policy.draft ? refuse('Started.') : startSuggestedPolicy(s, who)),
          (s) => (s.policy.draft?.['supplier-claim']?.status === 'suggested' ? setPolicyRow(s, who, 'supplier-claim', { ...policyRowValues(s, 'supplier-claim'), hoursAllowed: 48 }) : refuse('Edited.')),
          (s) => (suggestedPolicyRowCount(s) > 0 ? confirmSuggestedPolicyRows(s, who) : refuse('Confirmed.')),
          (s) => loadPolicy(s, who),
        ];
      case 'setup-review-policy':
        return [(s) => reviewPolicy(s, who)];
      case 'setup-approve-policy':
        return [(s) => approvePolicy(s, who)];
      case 'setup-send-requests':
        return [(s) => sendAccessRequests(s, who)];
      // K16: the owner edits the request on Next (a cover), approves it; another owner sends one back.
      case 'setup-confirm-tour-request':
        return [
          (s) => {
            const requestId = accessRequestId(s, SETUP_TOUR_REQUEST_ROLE_ID);
            const rows = accessRequestRows(s, SETUP_TOUR_REQUEST_ROLE_ID).filter((r) => r.included);
            const cover = rows[1] ?? rows[0];
            const edited = cover && !cover.cover ? editAccessRequest(s, requestId, who, { kind: 'cover', key: cover.key, cover: true }) : null;
            return decideAccessRequest(edited?.ok ? edited.next : s, requestId, who, 'approve', '');
          },
          (s) => {
            const { roleId, reason } = SETUP_TOUR_SEND_BACK;
            return decideAccessRequest(s, accessRequestId(s, roleId), setupTourActorId(s, accessRequestDeciderRoleId(roleId)), 'send-back', reason);
          },
        ];
      // The first administrator acts on the reason, proposes again; then every owner answers in their own name.
      case 'setup-confirm-other-requests':
        return [
          (s) => {
            const { roleId, scopeFrom } = SETUP_TOUR_SEND_BACK;
            if (s.people.requests[roleId]?.status !== 'sent-back') return refuse('No owner asked for a change.');
            const admin = setupTourActorId(s, 'first-admin');
            const changed = changeRoleScopeSource(s, admin, roleId, scopeFrom);
            return resendAccessRequest(changed.ok ? changed.next : s, admin, roleId);
          },
          (s) => sendAccessRequests(s, setupTourActorId(s, 'first-admin')),
          ...peopleBoardRoleIds().map((roleId) => (s: SetupState) =>
            decideAccessRequest(s, accessRequestId(s, roleId), setupTourActorId(s, accessRequestDeciderRoleId(roleId)), 'approve', ''),
          ),
          completePeopleStage,
        ];
      case 'setup-propose-tour-employee':
        return [SETUP_TOUR_EMPLOYEE_ID, ...SETUP_TOUR_ALSO_EMPLOYEE_IDS].map((employeeId) => (s: SetupState) => {
          const rec = setupRecommendations(s).find((r) => r.employeeId === employeeId);
          // QA item 2: the tour keeps a choice made by hand in Systems; it never proposes one that is not ready.
          const notReady = notReadyLine(s, employeeId);
          if (notReady) return refuse(notReady);
          if (!rec) return refuse('No recommendation.');
          // Access spec section 14.1: set-up enables it for the organisation first (recommending
          // never enables), then proposes it. Enabling grants nothing; the owner still decides.
          const enabled = isEnabledIn(s, employeeId) ? null : enableEmployee(s, who, employeeId, SETUP_TOUR_ENABLE_REASON);
          if (enabled && !enabled.ok) return enabled;
          const proposed = proposeAssignment(enabled ? enabled.next : s, who, rec);
          if (!proposed.ok || !enabled) return proposed;
          return { ok: true, next: proposed.next, log: enabled.log, more: [proposed.log, ...(proposed.more ?? [])] };
        });
      case 'setup-approve-tour-assignment':
        return [
          (s) => decideAssignment(s, who, setupTourCaseId(s, 'assignment') ?? '', 'approve', ''),
          ...SETUP_TOUR_ALSO_EMPLOYEE_IDS.map((employeeId) => (s: SetupState) =>
            decideAssignment(s, who, assignmentFor(s, employeeId)?.id ?? '', 'approve', ''),
          ),
        ];
      case 'setup-propose-move-up':
        return [(s) => proposeMoveUp(s, who, setupTourCaseId(s, 'assignment') ?? '')];
      case 'setup-complete-digital':
        return [completeDigitalStage];
      case 'setup-dry-run':
        return [(s) => runDryRun(s, who)];
      case 'setup-stop-and-accept-gaps':
        return [
          (s) => (s.goLive.stopTest.stoppedById ? refuse('Stopped.') : runStopTest(s, who)),
          ...goLiveRoleGaps(state).map((roleId) => (s: SetupState) => acceptGap(s, setupTourActorId(s, gapAccepterRoleId(roleId)), roleId, GAP_REASON_SUGGESTION)),
        ];
      case 'setup-resume-and-sign':
        return [(s) => runStopTest(s, who), (s) => signGoLive(s, who, log)];
      case 'setup-sign-cfo':
        return [(s) => signGoLive(s, who, log)];
      case 'setup-carry-out':
        return [(s) => carryOutGoLive(s, who), runFirstCycle];
      case 'setup-take-first-case':
        return [(s) => claimFirstCase(s, who)];
      case 'setup-pass-month-end':
        return [passFirstMonthEnd];
      case 'setup-approve-move-up':
        return [(s) => approveMoveUp(s, who, setupTourCaseId(s, 'move-up') ?? '')];
    }
  })();
  let next = state;
  const logs: SetupLogDraft[] = [];
  let lastRefusal = 'Nothing to do.';
  for (const move of moves) {
    const step = move(next);
    if (!step.ok) {
      lastRefusal = step.reason;
      continue;
    }
    next = step.next;
    logs.push(step.log, ...(step.more ?? []));
  }
  if (logs.length === 0) return refuse(lastRefusal);
  return { ok: true, next, log: logs[0], more: logs.slice(1) };
}

/** Whether a tour step's action is one of the onboarding tour's set-up actions. */
export function isSetupTourAction(action: string): action is SetupTourAction {
  return Object.prototype.hasOwnProperty.call(SETUP_TOUR_ACTION_ROLES, action);
}
