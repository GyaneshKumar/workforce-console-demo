/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * UI & Text Overflow QA Checklist (verified at 360, 768, 1024, 1440px):
 * - Ground & Cards: Porcelain and cobalt (src/styles/tokens.css): porcelain ground, white cards with a 1px line; cobalt only for action and selection.
 * - Badges & Status: Soft-tone chips (ok = good/Live/Connected/Approved, amber = needs a person/Degraded/In review/Propose, bad = problems/Disabled/Error); neutral chip for plain data.
 * - Job Titles: Plain job titles with no internal codenames (Supervisor, Onboarding specialist, Exceptions analyst, Trade compliance analyst).
 * - Screens & Overlays Audited: HomePage, InboxPage, CasesPage, DigitalEmployeesPage, BriefPage, AskPage, SourceToPayFlowPage (By stage + Whole map + StepDetailPanel + WorkflowBuilder + Publish/History), SupervisorPage, GovernancePage, IntegrationsPage (Connectors + MCP servers + Access + Health & logs + Drawers/Modals), LogsPage, DemoDrawer, TourOverlay.
 */

import { findPerson } from './data/workspacePeople';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { usePendingDecision, type PendingDecision } from './components/case/usePendingDecision';
import { PendingDecisionStrip } from './components/case/PendingDecisionStrip';
import { useCaseLifecycle } from './components/case/useCaseLifecycle';
import { dayAndTime } from './domain/caseLifecycle';
import { DemoDrawer } from './components/DemoDrawer';
import { Shell } from './components/Shell';
import { TourOverlay } from './components/TourOverlay';
import {
  getDigitalEmployeeProfile,
  getDigitalEmployeeProfileByTitle,
  getRosterActiveEmployeesForFlow,
  DIGITAL_EMPLOYEES_ROSTER,
  SOURCE_TO_PAY_ROSTER,
} from './data/employeeRoster';
import {
  FLOWS,
  INBOX_DECISIONS_INITIAL,
  LOG_ENTRIES_BASE,
  LOG_ENTRIES_CYCLE,
  PEOPLE,
  POST_CYCLE_CASES,
  PROPOSAL_DECISIONS_POST_CYCLE,
  ROUTE_PATHS,
  SUPERVISOR_INCIDENTS,
  TOUR_TRACKS,
  JOINER_TOUR_BLOCKED_ROLE_ID,
  JOINER_TOUR_PERSON_ID,
  JOINER_TOUR_ROLE_ID,
} from './data/mockData';
import {
  cloneStageWorkflows,
  createDefaultS2PStageWorkflows,
  S2PStageWorkflow,
  S2PWorkflowVersion,
  savedVersionsMatchProcess,
  WorkflowProposal,
} from './data/s2pStageWorkflows';
import { AskPage } from './pages/AskPage';
import { ValuePage } from './pages/ValuePage';
import { TrustPage } from './pages/TrustPage';
import { LivePage } from './pages/LivePage';
import { WorkflowsPage } from './pages/WorkflowsPage';
import { SupplyChainPage } from './pages/SupplyChainPage';
import { findSupplyChainProcess } from './supplyChain/catalog';
import { ChangeRequestsPage } from './pages/ChangeRequestsPage';
import { findLibraryAgent } from './data/workflowLibrary';
import { approverFor, approverLabel, canDecideChange, STAGE_DECIDING_ROLE, type ConfigChange } from './domain/changeControl';
import { BriefPage } from './pages/BriefPage';
import { CasesPage } from './pages/CasesPage';
import { CasePage } from './pages/CasePage';
import { ROLES_BY_ID } from './data/access/roles';
import { DigitalEmployeesPage } from './pages/DigitalEmployeesPage';
import { PeopleAccessPage } from './pages/PeopleAccessPage';
import { personNameOf, usePeopleAccess } from './components/people/usePeopleAccess';
import { applyLiveAccess } from './access/liveAccess';
import { withPeopleRequestCases } from './access/peopleRequestCases';
import { releaseClaimsOf } from './access/directorySync';
import { EmployeeProfilePage } from './pages/EmployeeProfilePage';
import { GovernancePage } from './pages/GovernancePage';
import { HomePage } from './pages/HomePage';
import { InboxPage } from './pages/InboxPage';
import { IntegrationsPage, IntegrationsTabId } from './pages/IntegrationsPage';
import { LogsPage, type LogChainResult } from './pages/LogsPage';
import { SourceToPayFlowPage } from './pages/SourceToPayFlowPage';
import { clearFlowDrafts } from './components/s2p/flowEditor/draftStorage';
import { withHistoryCase } from './data/s2pPartTimeline';
import { SupervisorPage } from './pages/SupervisorPage';
import { SetupDirectoryPage } from './pages/setup/SetupDirectoryPage';
import { SetupDataPage } from './pages/setup/SetupDataPage';
import { SetupDigitalEmployeesPage } from './pages/setup/SetupDigitalEmployeesPage';
import { SetupLockedStagePage } from './pages/setup/SetupLockedStagePage';
import { SetupPeoplePage } from './pages/setup/SetupPeoplePage';
import { SetupPolicyPage } from './pages/setup/SetupPolicyPage';
import { SetupRolesPage } from './pages/setup/SetupRolesPage';
import { SetupSystemsPage } from './pages/setup/SetupSystemsPage';
import { SetupStartPage } from './pages/setup/SetupStartPage';
import { SetupGoLivePage } from './pages/setup/SetupGoLivePage';
import { FirstDayInbox } from './components/setup/FirstDayInbox';
import { DayZeroPage } from './components/setup/DayZeroPage';
import { FirstDayPage } from './components/setup/FirstDayPage';
import { dayZeroLogEntries, dayZeroView, firstDayView, firstDayWaitingCount, isDayZeroPage, isFirstDayViewPage, orgModeOf, SETUP_DAY_CLOCK, sinceGoLiveCases } from './domain/orgMode';
import { SetupInbox } from './components/setup/SetupInbox';
import { SetupCaseOpener } from './components/setup/SetupCaseLink';
import { SetupCasePage } from './pages/setup/SetupCasePage';
import { firstDayInboxFor } from './domain/firstDayInbox';
import { isSetupCaseId, openSetupInboxItems, setupCasesFor, inboxWaitingCount, setupInboxCount, setupInboxFor, setupInformationFor, setupItemWith } from './domain/setupInbox';
import { tourAllProgressText } from './data/setupTourProgress';
import { isSetupTourMove, runSetupTourMove, tourActionDone, TOUR_DECISION_ACTIONS, setupTourAdaptedBody } from './data/setupTourMoves';
import { setupHasProgress, setupTourContinueIndex as setupTourContinueIndexOf, setupTourStartChoice, setupTourTrackFromState } from './data/setupTourStart';
import { setupTourCardBody, setupTourFailureLine, setupTourStepDoneFromState, setupTourStepPlan, type SetupTourStepPlan } from './data/setupTourActor';
import { createTourWork, openCaseFromRow, runTourUiOps, saveUnsavedRows, setupInboxRow, unsavedRowSaves, waitFor, type TourWork } from './components/tourDriver';
import { DigitalEmployeeJoiningPage } from './pages/setup/DigitalEmployeeJoiningPage';
import { WelcomePage } from './pages/WelcomePage';
import { PeopleChangesPage } from './pages/organisation/PeopleChangesPage';
import {
  categoryChanges,
  joinRefusal,
  leaveRefusal,
  moveRefusal,
  personJoins,
  personLeaves,
  whatThisLeavesOpen,
  type PeopleChangeContext,
  type PeopleChangeOutcome,
  type PeopleChangeRow,
} from './access/peopleChanges';
import { DIRECTORY_SOURCE_NAME } from './data/access/directory';
import { raiseRoleChangeRequest, welcomeAssignments } from './data/setup/welcome';
import { decideFirstDayForTour, escalateFirstDay, WAITING_RECEIPT_REQUEST_ID, waitingReceiptRequestCase } from './domain/firstDayCases';
import { lifecycleLogEntries } from './domain/caseLifecycle';
import { applyFirstReviewOutcome, firstReviewRefusal, joiningChip, joiningRecord, raiseFirstReviews } from './data/setup/joining';
import { OnboardingDemoContext, type OnboardingDemoControl } from './components/OnboardingDemoControls';
import {
  findSetupStage,
  claimFirstCase,
  FIRST_DAY_CASE,
  firstDayCaseRecords,
  withFirstDayClaim,
  claimFirstCaseRefusal,
  type LogChainCheck,
  firstDayCases,
  GO_LIVE_OBSERVER_ROLE_ID,
  setupRoleHolderIds,
  workspaceAssignments,
  showFirstDay,
  runDirectorySync,
  SETUP_INITIAL,
  SETUP_BOOTSTRAP,
  setupInProgress,
  setupPersonLabel,
  setupPersonLine,
  setupSignInIds,
  setupStageActionLabel,
  setupStageStatus,
  SetupStageId,
  SetupState,
  startSetup,
  SETUP_ORGANISATION_NAME,
  SETUP_STAGES,
  completeDirectoryStage,
  SetupStep,
  type SetupTourAction,
  isSetupTourAction,
  runSetupTourAction,
  SETUP_TOUR_SEND_BACK,
  GAP_REASON_SUGGESTION,
  setupDayLabel,
  MONTH_END_PASSED_CLOCK,
  SETUP_TOUR_EMPLOYEE_ID,
} from './data/setupData';
import type { RoleId } from './types/access';
import { SetupTourResetPrompt } from './components/setup/SetupTourResetPrompt';
import { choosePath, completeIamDirectoryStage, connectForTour, syncRefusal } from './data/setup/directoryConfig';
import { useDirectoryConnection } from './data/setup/useDirectoryConnection';
import {
  AccessLevel,
  InboxDecision,
  DataSource,
  LlmMode,
  LogDraft,
  LogEntry,
  McpLifecycleStatus,
  McpServerRecord,
  OperationalCase,
  PersonProfile,
  ProposalDecision,
  RouteId,
  SystemConnector,
  FlowId,
  TourStepAction,
  TourTrackConfig,
  TourTrackId,
  ChainedLogEntry,
} from './types/console';
import { countNeedsAPerson } from './utils/caseCounts';
import { casesVisibleTo } from './utils/visibleCases';
import { casesInView, listedCases } from './utils/casesInView';
import { activityLogEntries, caseContext, clockTime, withEvidenceReceived } from './utils/caseView';
import { S2P_STORY } from './data/s2pStory';
import { demoNow, resetDemoClock, setDemoNow, setFirstDayClock } from './utils/demoClock';
import { FirstOpenStrip, OrgStateChip } from './components/OrgStateChip';
import { isLive, isSwitchedOn, switchedOnIds, SWITCH_ON_TOAST, switchOnMoreDigitalEmployees } from './domain/switchOn';
import { appendLogs, initLedger, openLedgerWorkspace, resetLedger, restoreLedger, useLedger, verifyStoredLedger } from './audit/ledgerStore';
import {
  closeRehearsal,
  FIRST_OPEN_STRIP_KEY,
  newOrganisationExists,
  openRehearsalCount,
  rehearsalOnly,
  otherWorkspaceLink,
  START_NEW_ORGANISATION,
  switchWorkspace,
  withoutRehearsal,
  workspaceMenuRows,
  workspacePillLabel,
  type WorkspaceId,
  type WorkspaceStore,
} from './workspace/workspace';
import { dryRunRehearsalCases } from './workspace/rehearsal';
import { loadWorkspaces, saveWorkspaces, type WorkspaceState } from './workspace/workspaceState';
import { applyResumeDecision, disableEmployee, employeeRunStates, enablementControl, isDisabledForRequests, liftResumedStops, mayAskToEnable, switchOnThroughEnablement, TOUR_DISABLE } from './workspace/enabledEmployees';
import { EnablementModeContext } from './components/EmployeeMode';
import { catalogueEmployeeIds } from './data/setup/enablement';
import { setupLogTab } from './workspace/changeHistory';
import { emptyConnectors, initialConnectors, sampleConnectors, setupAccessMatrix, setupAssignedEmployeeIds, withSetupConnectors, type WorkspaceConnectors } from './workspace/connectors';
import { sampleJuneLogDrafts } from './workspace/replay';
import { LiveOrganisationPage } from './pages/organisation/LiveOrganisationPage';
import { SystemsLeftOut } from './components/setup/ConnectAnotherSystem';
import { EmptyOrganisationPrompt, LeaveSetupTourPrompt, ResetWorkspacePrompt } from './components/setup/OrgStatePrompts';
import { isoFromDateLabel, logDayLabel } from './audit/ledger';
import { isEmployeeStopped, isProcessStopped, NO_STOPS, requestStop, withoutStoppedWork, type Stops, type StopTarget } from './access/stops';
import { evidenceControl } from './utils/evidenceControl';
import { formatProcessLabel } from './utils/format';
import { getDecisionsForUser, inboxBadgeFor, raisedLine, requestSentLine } from './utils/inboxDecisions';
import { can, holdsRole } from './access/can';
import { joinOr } from './access/wording';
import { caseResource } from './access/caseResource';
import { describeAccess } from './access/describe';
import { canOpenRoute, canUseControl } from './access/screens';
import { changeAppliedLog, openConnectorProposal, proposeConfigChange } from './domain/configChange';
import { isLayoutOnlyChange, isSameFlow, layoutOnlyPublish } from './domain/flowLayoutChange';

// K19: the sample organisation's process flow policy (the new organisation's policy is in its set-up state).
const S2P_VERSIONS_STORAGE_KEY = 'wc_sample_s2p_workflow_versions_v1';
const S2P_LIMITS_CHANGED_KEY = 'wc_sample_s2p_limits_changed_v1';

function createBaselineS2PVersions(): S2PWorkflowVersion[] {
  return [
    {
      version: 1,
      savedBy: 'Morgan Ellis',
      savedAt: 'Tue 17 Nov · 08:00',
      stageIndex: 6,
      summary: 'Baseline Source to Pay workflow',
      workflows: createDefaultS2PStageWorkflows(),
    },
  ];
}

/** K19: browser storage, or null where it is blocked. */
function browserStorage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

function loadInitialS2PVersions(): S2PWorkflowVersion[] {
  try {
    const raw = localStorage.getItem(S2P_VERSIONS_STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (savedVersionsMatchProcess(parsed)) {
        return parsed;
      }
    }
  } catch {
    // Fallback to Version 1 baseline
  }
  return createBaselineS2PVersions();
}

function loadInitialLimitsChangedCount(): number {
  try {
    const raw = localStorage.getItem(S2P_LIMITS_CHANGED_KEY);
    if (raw !== null) {
      const n = Number(raw);
      if (Number.isFinite(n) && n >= 0) return n;
    }
  } catch {
    // Ignore storage read issues
  }
  return 2;
}

const SOURCE_TO_PAY_EMPLOYEE_IDS = new Set(SOURCE_TO_PAY_ROSTER.map((p) => p.id));

interface HashLocation {
  route: RouteId;
  employeeId: string | null;
  /** Set-up stage at #/setup/<stage>; null at #/setup (the stage list). */
  setupStageId?: SetupStageId | null;
  /** True when the address is unknown or removed, or names a profile outside Source to Pay. */
  redirectHome: boolean;
  /** Case page at #/cases/<case id> (UI-03): shown under the Cases menu item. */
  caseId?: string | null;
  /** IN-01: a set-up case at #/setup/case/<case id>, opened from the Inbox or a "With <name>" chip. */
  setupCaseId?: string | null;
  /** EO-04: a digital employee's joining record at #/setup/digital-employees/<id>. */
  joiningEmployeeId?: string | null;
  /** Supply chain process at #/flows/supply-chain/<process id>. */
  supplyChainProcessId?: string | null;
}

function parseHashLocation(): HashLocation {
  const rawHash = window.location.hash || '#/home';
  const cleanHash = rawHash.split('?')[0];
  if (cleanHash.startsWith('#/employees/')) {
    const empId = decodeURIComponent(cleanHash.slice('#/employees/'.length)).trim();
    if (empId && SOURCE_TO_PAY_EMPLOYEE_IDS.has(empId)) {
      return { route: 'employee-profile', employeeId: empId, redirectHome: false };
    }
    return { route: 'home', employeeId: null, redirectHome: true };
  }
  if (cleanHash.startsWith('#/cases/')) {
    const caseId = decodeURIComponent(cleanHash.slice('#/cases/'.length)).trim();
    return caseId
      ? { route: 's2p-cases', employeeId: null, caseId, redirectHome: false }
      : { route: 'home', employeeId: null, redirectHome: true };
  }
  if (cleanHash.startsWith('#/flows/supply-chain/')) {
    const processId = decodeURIComponent(cleanHash.slice('#/flows/supply-chain/'.length)).trim();
    return findSupplyChainProcess(processId)
      ? { route: 'supply-chain', employeeId: null, supplyChainProcessId: processId, redirectHome: false }
      : { route: 'home', employeeId: null, redirectHome: true };
  }
  if (cleanHash.startsWith('#/setup/case/')) {
    const setupCaseId = decodeURIComponent(cleanHash.slice('#/setup/case/'.length)).trim();
    return setupCaseId
      ? { route: 'setup', employeeId: null, setupStageId: null, setupCaseId, redirectHome: false }
      : { route: 'home', employeeId: null, redirectHome: true };
  }
  if (cleanHash.startsWith('#/setup/digital-employees/')) {
    const joiningEmployeeId = decodeURIComponent(cleanHash.slice('#/setup/digital-employees/'.length)).trim();
    return joiningEmployeeId
      ? { route: 'setup', employeeId: null, setupStageId: null, joiningEmployeeId, redirectHome: false }
      : { route: 'home', employeeId: null, redirectHome: true };
  }
  if (cleanHash.startsWith('#/setup/')) {
    const stage = findSetupStage(decodeURIComponent(cleanHash.slice('#/setup/'.length)).trim());
    return stage
      ? { route: 'setup', employeeId: null, setupStageId: stage.id, redirectHome: false }
      : { route: 'home', employeeId: null, redirectHome: true };
  }
  // The short address of Integrations opens its page (which refuses people without access).
  if (cleanHash === '#/integrations') {
    window.history.replaceState(
      window.history.state,
      '',
      `${window.location.pathname}${window.location.search}${ROUTE_PATHS.integrations}`
    );
    return { route: 'integrations', employeeId: null, redirectHome: false };
  }
  if (
    cleanHash === '#/flows/source-to-pay/ask' ||
    cleanHash === '#/s2p/ask' ||
    cleanHash === '#/ask'
  ) {
    return { route: 'ask', employeeId: null, redirectHome: false };
  }
  // Unknown paths, including addresses of removed processes, open Home.
  const entry = (Object.entries(ROUTE_PATHS) as [RouteId, string][]).find(
    ([, path]) => path === cleanHash
  );
  // Change requests and Architecture are deleted (D1): their old addresses are unknown and open Home.
  return entry
    ? { route: entry[0], employeeId: null, redirectHome: false }
    : { route: 'home', employeeId: null, redirectHome: true };
}

/** Puts #/home in the address bar in place of the current entry, so Back does not loop. */
function replaceHashWithHome() {
  const url = `${window.location.pathname}${window.location.search}${ROUTE_PATHS.home}`;
  window.history.replaceState(window.history.state, '', url);
}

/** The Admin who runs set-up (Morgan Ellis): set-up always starts signed in as this person. */
const findSetupAdmin = () => findPerson(SETUP_BOOTSTRAP.firstAdminId);

/**
 * K7: the case lifecycle writes its Logs rows as a state update (newest first); they go to the
 * chained log instead, oldest first.
 */
const writeLogs: Dispatch<SetStateAction<LogEntry[]>> = (action) => {
  const added = typeof action === 'function' ? action([]) : action;
  void appendLogs([...added].reverse());
};

/** K7: Reset demo clears the log and writes this entry first. */
const demoResetEntry = (): LogDraft => ({
  id: `log-demo-reset-${Date.now()}`,
  tab: 'Activity',
  flow: 'Source to Pay',
  process: 'source-to-pay',
  department: 'Oversight',
  actor: 'Demo controls',
  actorType: 'System',
  event: 'Sample organisation restored: the log was cleared and the seeded entries were written again',
  outcome: 'Completed',
});

/** The cases of the opening state: anything else in the list was raised in this demo. */
const OPENING_CASE_IDS: ReadonlySet<string> = new Set(POST_CYCLE_CASES.map((c) => c.id));


/** OP-01 rule 7: the sample as a restoring tour found it, with its log. */
interface LiveSample extends WorkspaceState {
  ledger: ChainedLogEntry[];
}

/**
 * K19, OP-01 rule 2: the sample's log chain starts with the June entries of the set-up replayed
 * with default choices; the November story follows in the same chain.
 */
const SAMPLE_LOG_SEED: readonly LogDraft[] = [...sampleJuneLogDrafts((id) => findPerson(id)?.name ?? id), ...LOG_ENTRIES_BASE];

/** K19: the new organisation's own first entry: its chain starts here, never from a sample entry. */
const newOrganisationEntry = (): LogDraft => ({
  id: `log-new-org-started-${Date.now()}`,
  tab: 'Activity',
  flow: 'Source to Pay',
  process: 'source-to-pay',
  department: 'Oversight',
  actor: 'Workforce Console',
  actorType: 'System',
  event: 'New organisation started: two invitation accounts, nothing connected',
  outcome: 'Completed',
  at: SETUP_DAY_CLOCK,
});

/** OP-01 rule 7: the tours that run on the live sample and put it back when they end. */
const RESTORING_TOURS: readonly TourTrackId[] = ['source-to-pay', 'more-digital-employees'];

export default function App() {
  const initialLocation = useMemo(() => parseHashLocation(), []);
  // K19 "storage keys carry the workspace": a reload opens the workspace that was open, as it was.
  const [boot] = useState(() => loadWorkspaces(browserStorage()));
  const saved = boot.active;
  /** K19: the demo clock of the workspace opened (on a reload or a switch), set once its day's clock is in place. */
  const [restoreNow, setRestoreNow] = useState<string | null>(saved?.now ?? null);
  const [currentRoute, setCurrentRoute] = useState<RouteId>(initialLocation.route);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>(
    initialLocation.employeeId ?? 'emp-trade-compliance-analyst'
  );
  const [previousRoute, setPreviousRoute] = useState<RouteId>('home');
  const [supplyChainProcessId, setSupplyChainProcessId] = useState<string | null>(
    initialLocation.supplyChainProcessId ?? null
  );
  const [setupStageId, setSetupStageId] = useState<SetupStageId | null>(
    initialLocation.setupStageId ?? null
  );
  // OP-01: the app always opens on the live sample organisation; the empty one is entered by choice.
  const [setup, setSetup] = useState<SetupState>(saved?.setup ?? SETUP_INITIAL);
  const [selectedDirectoryPersonId, setSelectedDirectoryPersonId] = useState<string | null>(null);
  // K14: stage 1's connection details, kept across a refresh; each save, test and step is logged.
  const directoryConnection = useDirectoryConnection((log) =>
    appendChangeLog({ process: 'source-to-pay', department: 'Oversight', event: log.event, tab: 'Activity', timestamp: log.timestamp, outcome: log.outcome }),
  );
  const [currentUser, setCurrentUser] = useState<PersonProfile>(saved?.currentUser ?? PEOPLE[0]);
  const [businessDay, setBusinessDay] = useState<number>(saved?.businessDay ?? 1);
  const [cycleRan, setCycleRan] = useState<boolean>(saved?.cycleRan ?? false);
  const [llmMode, setLlmMode] = useState<LlmMode>('Recorded');
  const [dataSource, setDataSource] = useState<DataSource>('Seeded');
  // K8: stops at three levels (R12). Whole-workforce screens read `workforceStopped`.
  const [stops, setStops] = useState<Stops>(saved?.stops ?? NO_STOPS);
  const workforceStopped = isProcessStopped(stops, 'source-to-pay');
  const [cases, setCases] = useState<OperationalCase[]>(saved?.cases ?? POST_CYCLE_CASES);
  // QA: one set of cases for Home, Inbox, Cases and both badges, in the mode the console is in.
  // INT-11: an access request or first review raised during the first day (the welcome page's "Ask
  // the owner", a joiner) is in the owner's Inbox at once, beside the first day's cases.
  const raisedSinceOpening = cases
    .filter((c) => !OPENING_CASE_IDS.has(c.id) && (c.caseType === 'access-request' || c.caseType === 'agent-assignment' || (c.requests ?? []).some((r) => r.id === WAITING_RECEIPT_REQUEST_ID)))
    .map((c) => c.id);
  // One mode for every daily page: a new organisation before go-live reads only the set-up state,
  // and after its go-live only what set-up created and what happened since (the first day).
  const orgMode = orgModeOf(setup).mode;
  const dayZero = orgMode === 'new-organisation';
  const firstDayOn = orgMode === 'first-day';
  // QA PR18 hand-holder views: after go-live the workspace's holdings (mapping, People and the
  // exceptions) are the assignments can(), route() and rolesOf() read, so every view and every
  // permission check names the roles a person holds here, never their seeded profile.
  if (firstDayOn) applyLiveAccess(workspaceAssignments(setup), []);
  // Rohan 14.1: on the first day the roles a person holds are this workspace's (as on My role), so
  // the AP lead or a stand-in for the Controller decides the first cycle's cases here.
  const caseUser = useMemo(
    () => (firstDayOn ? { ...currentUser, borrowedAssignments: welcomeAssignments(setup, currentUser.id) } : currentUser),
    [firstDayOn, currentUser, setup],
  );
  const firstDayCaseIds = firstDayOn ? [...firstDayCases(setup).map((c) => c.id), ...raisedSinceOpening].join(',') : null;
  const viewCases = useMemo(() => casesInView(withoutRehearsal(cases), firstDayCaseIds === null ? null : firstDayCaseIds.split(',').filter(Boolean)), [cases, firstDayCaseIds]);
  // R9: on the first day after go-live the demo clock reads the set-up date (Mon 15 June).
  const firstDayShown = firstDayOn;
  const monthEndPassed = setup.goLive.monthEndPassed;
  useLayoutEffect(() => {
    // Before go-live the one clock is the set-up date; on the first day, the first day's clock.
    if (dayZero) setFirstDayClock(true, SETUP_DAY_CLOCK);
    else setFirstDayClock(firstDayShown);
    // The set-up clock past the first month-end (Wed 1 Jul): the first day's labels and times follow it.
    if (firstDayShown && monthEndPassed) setDemoNow(MONTH_END_PASSED_CLOCK);
    // The clock only moves forward, so the workspace's own time is set last.
    if (restoreNow) setDemoNow(restoreNow);
  }, [firstDayShown, monthEndPassed, dayZero, restoreNow]);
  const [inboxDecisions, setInboxDecisions] = useState<InboxDecision[]>(saved?.inboxDecisions ?? INBOX_DECISIONS_INITIAL);
  const [proposalDecisions, setProposalDecisions] = useState<ProposalDecision[]>(
    saved?.proposalDecisions ?? PROPOSAL_DECISIONS_POST_CYCLE
  );
  const [openCaseId, setOpenCaseId] = useState<string | null>(initialLocation.caseId ?? null);
  const [setupCaseId, setSetupCaseId] = useState<string | null>(initialLocation.setupCaseId ?? null);
  const [joiningEmployeeId, setJoiningEmployeeId] = useState<string | null>(initialLocation.joiningEmployeeId ?? null);
  const [demoToast, setDemoToast] = useState<string | null>(null);
  // K19: connected systems and native connectors belong to the open workspace (held with its state).
  const [wsConnectors, setWsConnectors] = useState<WorkspaceConnectors>(() => saved?.connectors ?? initialConnectors(boot.store.activeWorkspaceId));
  const connectors = wsConnectors.systems;
  const mcpServers = wsConnectors.mcpServers;
  const accessMatrix = wsConnectors.accessMatrix;
  const toolCalls = wsConnectors.toolCalls;
  const setConnectors = (change: (prev: SystemConnector[]) => SystemConnector[]) => setWsConnectors((w) => ({ ...w, systems: change(w.systems) }));
  const setMcpServers = (change: (prev: McpServerRecord[]) => McpServerRecord[]) => setWsConnectors((w) => ({ ...w, mcpServers: change(w.mcpServers) }));
  const setAccessMatrix = (change: (prev: Record<string, Record<string, AccessLevel>>) => Record<string, Record<string, AccessLevel>>) =>
    setWsConnectors((w) => ({ ...w, accessMatrix: change(w.accessMatrix) }));
  // K7: the chained log in browser storage (src/audit/ledgerStore.ts).
  const ledger = useLedger();
  useEffect(() => {
    // K19: the open workspace's own chain, as stored.
    if (boot.store.activeWorkspaceId === 'new-org') void openLedgerWorkspace('new-org', [], newOrganisationEntry());
    else void initLedger(SAMPLE_LOG_SEED);
  }, [boot]);
  /** Go-live's "Log verifies" check: the chain recomputed as stored, again whenever an entry is written. */
  const [goLiveLogCheck, setGoLiveLogCheck] = useState<LogChainCheck>(null);
  useEffect(() => {
    if (currentRoute !== 'setup') return;
    let live = true;
    void verifyStoredLedger().then((v) => {
      if (live) setGoLiveLogCheck({ ok: v.ok, recomputed: v.recomputed, ...(v.firstAt ? { firstEntryOn: logDayLabel(v.firstAt) } : {}), ...(v.firstEvent ? { firstEntryEvent: v.firstEvent } : {}) });
    });
    return () => {
      live = false;
    };
  }, [ledger, currentRoute]);
  /** Verify chain on Logs: recomputes the chain as stored (K7 verifyChain). */
  const verifyLogChain = async (): Promise<LogChainResult> => {
    const v = await verifyStoredLedger();
    return {
      ok: v.ok,
      report: v.report,
      recomputed: v.recomputed,
      firstEntryOn: v.firstAt ? logDayLabel(v.firstAt) : 'none',
      ...(v.firstEvent ? { firstEntryEvent: v.firstEvent } : {}),
      ...(v.earliestAt && v.firstAt && v.earliestAt < v.firstAt ? { earliestEntryOn: logDayLabel(v.earliestAt) } : {}),
      ...(v.brokenLabel ? { brokenAt: v.brokenLabel } : {}),
    };
  };
  // K5, K6: the demo clock and the case lifecycle (claim, release, take over, decide, time limit).
  const isStoppedEmployee = useCallback(
    (employeeId: string) => isEmployeeStopped(stops, { id: employeeId, process: 'source-to-pay' }),
    [stops],
  );
  const lifecycle = useCaseLifecycle({ cases, setCases, setLogs: writeLogs, toast: setDemoToast, isStopped: isStoppedEmployee, isDisabled: (id) => isDisabledForRequests(setup, id) });

  // Review item M3, kept after the baseline merge: an agent activation from the Workflows page is a
  // proposal. It waits on Changes until the owner of the role concerned approves it. Workflow edits
  // themselves are proposed as cases by the flow editor (K9).
  const [configChanges, setConfigChanges] = useState<ConfigChange[]>([]);
  const [approvedAgentIds, setApprovedAgentIds] = useState<string[]>([]);
  const changesWaitingCount = configChanges.filter((c) => c.status === 'Waiting for approval').length;

  const writeChangeLog = (actor: PersonProfile, event: string, outcome: LogEntry['outcome']) => {
    void appendLogs([
      {
        id: `log-chg-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
        tab: 'Change history',
        flow: 'Source to Pay',
        process: 'source-to-pay',
        department: 'Oversight',
        actor: actor.name,
        actorPersonId: actor.id,
        actorType: 'Person',
        actorRole: actor.role,
        event,
        outcome,
      },
    ]);
  };

  const handleProposeAgent = (agentId: string) => {
    const access = canUseControl(currentUser, 'editFlow');
    if (!access.allowed) {
      setDemoToast(access.reason);
      return;
    }
    const agent = findLibraryAgent(agentId);
    if (!agent) return;
    const rosterRole = agent.rosterEmployeeId
      ? DIGITAL_EMPLOYEES_ROSTER.find((e) => e.id === agent.rosterEmployeeId)?.runsUnderRoleId
      : undefined;
    const firstStage = Number(agent.stepCodes[0]?.split('.')[0]);
    const concernsRoleId = rosterRole ?? STAGE_DECIDING_ROLE[firstStage] ?? 'controller';
    const approverRoleId = approverFor(concernsRoleId, currentUser.id);
    if (!approverRoleId) {
      setDemoToast('No role can approve this change: every role that could is held by you or is the role concerned.');
      return;
    }
    const change: ConfigChange = {
      kind: 'agent',
      title: `Activate the ${agent.name} agent on steps ${agent.stepCodes.join(', ')}`,
      summary: 'Puts the agent on a draft of the workflow. It starts work only after approval.',
      concernsRoleId,
      agentId,
      id: `CHG-${201 + configChanges.length}`,
      approverRoleId,
      proposedById: currentUser.id,
      proposedByName: currentUser.name,
      proposedAt: `Today · ${clockTime(lifecycle.now)}`,
      status: 'Waiting for approval',
    };
    setConfigChanges((prev) => [change, ...prev]);
    writeChangeLog(currentUser, `${change.id} proposed: ${change.title}. Waiting for the ${approverLabel(approverRoleId)} to approve`, 'Completed');
    setDemoToast(`${change.id} proposed. It takes effect when the ${approverLabel(approverRoleId)} approves it on Changes.`);
  };

  const handleDecideChange = (changeId: string, approve: boolean, reason: string) => {
    const change = configChanges.find((c) => c.id === changeId);
    if (!change) return;
    const decision = canDecideChange(currentUser, change);
    if (!decision.allowed) {
      setDemoToast(decision.reason);
      return;
    }
    const decidedAt = `Today · ${clockTime(lifecycle.now)}`;
    setConfigChanges((prev) =>
      prev.map((c) =>
        c.id === changeId
          ? { ...c, status: approve ? 'Approved and published' : 'Rejected', decidedByName: currentUser.name, decidedAt, decisionReason: reason || undefined }
          : c
      )
    );
    if (!approve) {
      writeChangeLog(currentUser, `${change.id} rejected: ${change.title}${reason ? `. Reason: ${reason}` : ''}`, 'Sent back');
      setDemoToast(`${change.id} rejected. Nothing changed.`);
      return;
    }
    if (change.kind === 'agent' && change.agentId) {
      const agentId = change.agentId;
      setApprovedAgentIds((prev) => (prev.includes(agentId) ? prev : [...prev, agentId]));
    }
    writeChangeLog(currentUser, `${change.id} approved and published: ${change.title}`, 'Approved');
    setDemoToast(`${change.id} approved and published.`);
  };
  // K10: people and access from the simulated directory. A leaver's claims return to the queue.
  const peopleAccess = usePeopleAccess({
    onReleaseClaims: (personId) => {
      const released = releaseClaimsOf(cases, personId);
      if (released.released.length > 0) setCases(released.cases);
      return released.released;
    },
    toast: setDemoToast,
    initial: saved?.people ?? null,
  });
  if (!firstDayOn) applyLiveAccess(peopleAccess.state.assignments, peopleAccess.state.joined);
  // INT-11, IN-01 rows 13 and 14: each People and access request waiting on a role owner is a case in
  // that owner's Inbox, decided on the case page; a request decided on People and access closes it.
  const peopleRequests = peopleAccess.state.requests;
  useEffect(() => {
    setCases((prev) => withPeopleRequestCases(prev, peopleRequests, personNameOf) ?? prev);
  }, [peopleRequests]);
  const [integrationsTab, setIntegrationsTab] = useState<IntegrationsTabId>('native');
  const [s2pWorkflowVersions, setS2pWorkflowVersions] = useState<S2PWorkflowVersion[]>(
    () => saved?.policy.versions ?? loadInitialS2PVersions()
  );
  const [limitsChangedCount, setLimitsChangedCount] = useState<number>(() => saved?.policy.limitsChangedCount ?? loadInitialLimitsChangedCount());

  const [demoDrawerOpen, setDemoDrawerOpen] = useState<boolean>(false);
  const [tourOpen, setTourOpen] = useState<boolean>(false);
  const [tourMenuOpen, setTourMenuOpen] = useState<boolean>(false);
  const [activeTourId, setActiveTourId] = useState<TourTrackId>('source-to-pay');
  const [tourStepIndex, setTourStepIndex] = useState<number>(0);
  /** QA 4, item 1: the open set-up tour step's plan (who acts), resolved once when the step opens, before its move. */
  const tourPlanRef = useRef<{ key: string; plan: SetupTourStepPlan } | null>(null);
  /** UI-14: starting the onboarding tour from a used demo asks to reset first. */
  const [setupTourPromptOpen, setSetupTourPromptOpen] = useState<boolean>(false);
  // K19: two workspaces, never mixed. The active one's state is the state above; the other is held here.
  const [wsStore, setWsStore] = useState<WorkspaceStore<WorkspaceState>>(boot.store);
  const activeWorkspaceId = wsStore.activeWorkspaceId;
  /** K19: the Rehearsal filter on Cases and Logs: in the new organisation only, after go-live only. */
  const rehearsalShown = activeWorkspaceId === 'new-org' && Boolean(setup.goLive.carriedOutById);
  const [resetPromptOpen, setResetPromptOpen] = useState<boolean>(false);
  const [emptyPromptFor, setEmptyPromptFor] = useState<'setup' | 'tour' | null>(null);
  const [leaveSetupTourOpen, setLeaveSetupTourOpen] = useState<boolean>(false);
  const [tourRestore, setTourRestore] = useState<LiveSample | null>(null);
  const [firstOpenStrip, setFirstOpenStrip] = useState<boolean>(() => {
    try {
      return localStorage.getItem(FIRST_OPEN_STRIP_KEY) === null;
    } catch {
      return false;
    }
  });
  const dismissFirstOpenStrip = () => {
    setFirstOpenStrip(false);
    try {
      localStorage.setItem(FIRST_OPEN_STRIP_KEY, '1');
    } catch {
      // Storage blocked: the strip stays hidden for this visit.
    }
  };

  const activeTourTrackBase = useMemo(
    () => TOUR_TRACKS.find((t) => t.id === activeTourId) ?? TOUR_TRACKS[0],
    [activeTourId]
  );
  // QA no-holder 3, item 4: the set-up tour's cards from go-live onward read from the workspace.
  const activeTourTrack = useMemo(() => setupTourTrackFromState(activeTourTrackBase, setup, goLiveLogCheck), [activeTourTrackBase, setup, goLiveLogCheck]);

  useEffect(() => {
    if (!demoToast) return;
    const timer = window.setTimeout(() => setDemoToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [demoToast]);

  useEffect(() => {
    const syncFromHash = () => {
      const parsed = parseHashLocation();
      if (parsed.redirectHome) {
        replaceHashWithHome();
      }
      if (parsed.route === 's2p-ask') {
        window.location.hash = ROUTE_PATHS.ask;
        setCurrentRoute('ask');
        return;
      }
      setCurrentRoute(parsed.route);
      setOpenCaseId(parsed.caseId ?? null);
      setSupplyChainProcessId(parsed.supplyChainProcessId ?? null);
      if (parsed.route === 'setup') {
        setSetupStageId(parsed.setupStageId ?? null);
      }
      setSetupCaseId(parsed.setupCaseId ?? null);
      setJoiningEmployeeId(parsed.joiningEmployeeId ?? null);
      if (parsed.employeeId) {
        setSelectedEmployeeId(parsed.employeeId);
      }
    };
    const onHashChange = () => {
      syncFromHash();
    };
    const onPopState = () => {
      syncFromHash();
    };
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('popstate', onPopState);
    if (!window.location.hash) {
      window.location.hash = ROUTE_PATHS.home;
    } else if (parseHashLocation().redirectHome) {
      replaceHashWithHome();
    }
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('popstate', onPopState);
    };
  }, []);

  const navigate = (route: RouteId) => {
    let targetRoute = route;
    if (targetRoute === 's2p-ask') {
      targetRoute = 'ask';
    }
    if (targetRoute !== 'integrations') {
      setIntegrationsTab('native');
    }
    if (currentRoute !== 'employee-profile' && targetRoute !== 'employee-profile') {
      setPreviousRoute(currentRoute);
    }
    setCurrentRoute(targetRoute);
    setOpenCaseId(null);
    setSetupCaseId(null);
    setJoiningEmployeeId(null);
    setWelcomeFirst(false);
    setSupplyChainProcessId(null);
    if (targetRoute === 'setup') setSetupStageId(null);
    const nextHash = ROUTE_PATHS[targetRoute];
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
  };

  /** Opens a supply chain process at #/flows/supply-chain/<id>, or the process list for null. */
  const openSupplyChainProcess = (processId: string | null) => {
    setCurrentRoute('supply-chain');
    setSupplyChainProcessId(processId);
    const nextHash = processId
      ? `${ROUTE_PATHS['supply-chain']}/${encodeURIComponent(processId)}`
      : ROUTE_PATHS['supply-chain'];
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
  };

  const openEmployeeProfile = (employeeIdOrTitle: string) => {
    const profile =
      getDigitalEmployeeProfile(employeeIdOrTitle) ??
      getDigitalEmployeeProfileByTitle(employeeIdOrTitle);
    const resolvedId = profile ? profile.id : employeeIdOrTitle;
    if (currentRoute !== 'employee-profile') {
      setPreviousRoute(currentRoute);
    }
    setSelectedEmployeeId(resolvedId);
    setCurrentRoute('employee-profile');
    const nextHash = `#/employees/${encodeURIComponent(resolvedId)}`;
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
  };

  /** Opens the case page at #/cases/<case id>; Back returns to where the person came from. */
  const openCasePage = (caseId: string) => {
    if (currentRoute !== 's2p-cases') setPreviousRoute(currentRoute);
    setCurrentRoute('s2p-cases');
    setOpenCaseId(caseId);
    const nextHash = `#/cases/${encodeURIComponent(caseId)}`;
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
  };

  /** Inbox "Take this case" (UI-07, K5): the person claims the case, then its page opens. */
  const takeCase = (caseId: string) => {
    const target = cases.find((c) => c.id === caseId);
    if (target && !target.claimedBy && can(currentUser, 'case.claim', caseResource(target)).allowed) {
      lifecycle.take(caseId, currentUser);
    }
    openCasePage(caseId);
  };

  const openDirectoryPerson = (personId: string) => {
    setSelectedDirectoryPersonId(personId);
    navigate('directory');
  };


  /** EO-02: shown once to each person with a role, the first time they sign in after go-live. */
  const [welcomeFirst, setWelcomeFirst] = useState<boolean>(false);
  const handleSelectUser = (person: PersonProfile) => {
    // A switch of person stops what Next was carrying out; the tour holds its step (see tourPersonaAway).
    if (tourOpen) tourWork.cancel();
    setCurrentUser(person);
    if (setup.running && setup.goLive.carriedOutById && !(setup.welcomed ?? []).includes(person.id) && welcomeAssignments(setup, person.id).length > 0) {
      setSetup((prev) => ({ ...prev, welcomed: [...(prev.welcomed ?? []), person.id] }));
      navigate('welcome');
      setWelcomeFirst(true);
      return;
    }
    // On a set-up screen the presenter stays on it; elsewhere Switch person goes to Home.
    if (currentRoute !== 'setup') navigate('home');
  };

  /** IN-01: opens a set-up case at #/setup/case/<id>, where the decision is made. */
  const openSetupCase = (caseId: string) => {
    setPreviousRoute(currentRoute);
    setSetupStageId(null);
    setJoiningEmployeeId(null);
    setSetupCaseId(caseId);
    setCurrentRoute('setup');
    const nextHash = `${ROUTE_PATHS.setup}/case/${encodeURIComponent(caseId)}`;
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
  };

  /** EO-05: rows of People changes, and the people who left at a sync. Reset demo clears them. */
  const [peopleChangeRows, setPeopleChangeRows] = useState<PeopleChangeRow[]>(saved?.peopleChangeRows ?? []);
  const [leftPersonIds, setLeftPersonIds] = useState<string[]>(saved?.leftPersonIds ?? []);
  const peopleChangeContext = (): PeopleChangeContext => ({
    assignments: peopleAccess.state.assignments,
    cases,
    requests: peopleAccess.state.requests,
    stops,
    rows: peopleChangeRows,
    people: PEOPLE,
    at: demoNow(),
  });
  /** EO-05 Demo controls: one directory change, applied at the sync, every effect logged with actor System. */
  const runPeopleChange = (change: (ctx: PeopleChangeContext) => PeopleChangeOutcome) => {
    const r = change(peopleChangeContext());
    if (!r.ok) {
      setDemoToast(r.reason);
      return;
    }
    peopleAccess.applyDirectoryChange(r.assignments, r.requests);
    setCases(r.cases);
    setStops(r.stops);
    setPeopleChangeRows((prev) => [...prev, r.row]);
    if (r.leftId) {
      const left = r.leftId;
      setLeftPersonIds((prev) => [...prev, left]);
      if (currentUser.id === left) setCurrentUser(PEOPLE[0]);
    }
    void appendLogs(
      r.logs.map((l, i) => ({
        id: `log-people-change-${Date.now()}-${i}`,
        tab: 'Activity' as const,
        flow: 'Source to Pay',
        process: 'source-to-pay' as const,
        department: 'Oversight' as const,
        actor: `${DIRECTORY_SOURCE_NAME} sync`,
        actorType: 'System' as const,
        actorRole: 'scheduled',
        event: l.event,
        outcome: 'Completed' as const,
        ...(l.caseId ? { caseId: l.caseId } : {}),
      })),
    );
    setDemoDrawerOpen(false);
    navigate('people-changes');
    setDemoToast(`${r.row.name}: ${r.row.kind === 'joined' ? 'joined' : r.row.kind === 'left' ? 'left' : 'moved'} at the sync`);
  };

  /** EO-02 "Ask <owner> to change it": an access-request case for the owner of the role; it changes nothing itself. */
  const handleAskRoleChange = (roleId: RoleId, what: string): string | null => {
    const raised = raiseRoleChangeRequest(setup, currentUser.id, roleId, what, cases, demoNow());
    if (!raised.ok) return raised.reason;
    setCases((prev) => [...prev, raised.record]);
    appendChangeLog({ process: 'source-to-pay', department: 'Oversight', event: raised.log.event, tab: 'Activity' });
    // INT-11: it is in the owner's Inbox at once, on the first day too.
    setDemoToast(`${raised.record.id} sent to the ${raised.record.decidesText ?? 'owner of the role'}'s Inbox`);
    return null;
  };

  /** EO-04: the profile's link to the joining record, once the owner of a role approved it in set-up. */
  const profileJoining = (employeeId: string) => {
    const rec = setup.running ? joiningRecord(setup, employeeId) : undefined;
    if (!rec) return null;
    const chip = joiningChip(rec);
    return { roleName: rec.roleName, chipText: chip.text, tone: chip.tone, onOpen: () => openJoiningRecord(employeeId) };
  };

  /** EO-04: opens a digital employee's joining record at #/setup/digital-employees/<id>. */
  const openJoiningRecord = (employeeId: string) => {
    setPreviousRoute(currentRoute);
    setSetupCaseId(null);
    setSetupStageId(null);
    setJoiningEmployeeId(employeeId);
    setCurrentRoute('setup');
    const nextHash = `${ROUTE_PATHS.setup}/digital-employees/${encodeURIComponent(employeeId)}`;
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
  };

  const openSetupStage = (stageId: SetupStageId) => {
    setPreviousRoute(currentRoute);
    setSetupCaseId(null);
    setJoiningEmployeeId(null);
    setSetupStageId(stageId);
    setCurrentRoute('setup');
    const nextHash = `${ROUTE_PATHS.setup}/${stageId}`;
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
  };

  // K19: the new organisation gains connectors only through its own Systems stage, with the access chosen there.
  const setupSystems = setup.systems;
  useEffect(() => {
    if (activeWorkspaceId !== 'new-org') return;
    setWsConnectors((prev) => withSetupConnectors(prev, { systems: setupSystems }));
  }, [activeWorkspaceId, setupSystems]);

  /** K19: the active workspace's own state, read from the active workspace only. */
  const workspaceNow = (): WorkspaceState => ({
    cases,
    inboxDecisions,
    proposalDecisions,
    businessDay,
    cycleRan,
    stops,
    currentUser,
    now: demoNow(),
    setup,
    people: peopleAccess.state,
    peopleChangeRows,
    leftPersonIds,
    policy: { versions: s2pWorkflowVersions, limitsChangedCount },
    connectors: wsConnectors,
  });

  // K19: every change to the open workspace, and every switch, is kept in the browser.
  const peopleState = peopleAccess.state;
  useEffect(() => {
    const storage = browserStorage();
    if (!storage) return;
    try {
      saveWorkspaces(storage, wsStore, workspaceNow());
    } catch {
      // Storage full or blocked: the workspaces stay in memory for this visit.
    }
  }, [wsStore, cases, inboxDecisions, proposalDecisions, businessDay, cycleRan, stops, currentUser, setup, peopleState, peopleChangeRows, leftPersonIds, s2pWorkflowVersions, limitsChangedCount, wsConnectors]);

  /** OP-01 rule 7: the sample as a restoring tour found it. */
  const liveSampleNow = (): LiveSample => ({ ...workspaceNow(), ledger: [...ledger] });

  /** K19: puts a held workspace back exactly as it was left. */
  const applyWorkspace = (held: WorkspaceState) => {
    setCases(held.cases);
    setInboxDecisions(held.inboxDecisions);
    setProposalDecisions(held.proposalDecisions);
    setBusinessDay(held.businessDay);
    setCycleRan(held.cycleRan);
    setStops(held.stops);
    setCurrentUser(held.currentUser);
    setSetup(held.setup);
    peopleAccess.restore(held.people);
    setPeopleChangeRows(held.peopleChangeRows);
    setLeftPersonIds(held.leftPersonIds);
    setS2pWorkflowVersions(held.policy.versions);
    setLimitsChangedCount(held.policy.limitsChangedCount);
    setWsConnectors(held.connectors);
    caseDecisions.reset();
    resetDemoClock();
    setDemoNow(held.now);
    setRestoreNow(held.now);
  };

  /** OP-01 rule 7: puts the sample back as the tour found it, its log included. */
  const restoreLiveSample = (live: LiveSample) => {
    applyWorkspace(live);
    void restoreLedger(live.ledger);
  };

  /** K19: a new organisation at its start: two invitation accounts, no cases, its own log with one entry. */
  const freshNewOrganisation = () => {
    setCases([]);
    setInboxDecisions([]);
    setProposalDecisions([]);
    setBusinessDay(1);
    setCycleRan(false);
    setStops(NO_STOPS);
    caseDecisions.reset();
    resetDemoClock();
    setRestoreNow(null);
    setSetup(startSetup());
    // K19: its own People and access and its own policy, from the start.
    peopleAccess.reset();
    setPeopleChangeRows([]);
    setLeftPersonIds([]);
    setS2pWorkflowVersions(createBaselineS2PVersions());
    setLimitsChangedCount(2);
    // K19: nothing connected until its own Systems stage connects it.
    setWsConnectors(emptyConnectors());
    directoryConnection.reset();
    const admin = findSetupAdmin();
    if (admin) setCurrentUser(admin);
    setSetupStageId(null);
  };

  /**
   * K19 rule 5: switching workspace is an explicit action and is not logged in either chain. The
   * workspace left is held as it is; the one opened comes back exactly as it was left, or at its
   * start (`fresh`) when it has none yet.
   */
  const switchToWorkspace = (to: WorkspaceId) => {
    if (to === activeWorkspaceId) return;
    const { store, open } = switchWorkspace(wsStore, workspaceNow(), to);
    setWsStore(store);
    void openLedgerWorkspace(to, to === 'sample' ? SAMPLE_LOG_SEED : [], to === 'new-org' ? newOrganisationEntry() : undefined);
    setSetupStageId(null);
    if (open) applyWorkspace(open);
    else if (to === 'new-org') freshNewOrganisation();
    else restoreSampleState();
    setLeaveSetupTourOpen(false);
    setDemoDrawerOpen(false);
    setTourMenuOpen(false);
  };

  /** Back to the sample organisation, as it was left, on Home. */
  const handleReturnToLive = () => {
    switchToWorkspace('sample');
    setTourOpen(false);
    navigate('home');
    setDemoToast('In the sample organisation');
  };

  /** To the new organisation: as it was left, or started now. Lands on Organisation. */
  const handleStartSetup = () => {
    switchToWorkspace('new-org');
    setEmptyPromptFor(null);
    setTourOpen(false);
    navigate('setup');
  };

  /** K19 rule 6: "Start the new organisation again": its state and log from the start. The sample is not touched. */
  const restartNewOrganisation = () => {
    freshNewOrganisation();
    void resetLedger(newOrganisationEntry(), []);
  };

  /** Rule 3: from the sample, starting a new organisation asks once first; one that exists opens at once. */
  const askStartSetup = (then: 'setup' | 'tour') => {
    setDemoDrawerOpen(false);
    setTourMenuOpen(false);
    if (newOrganisationExists(wsStore)) {
      handleStartSetup();
      // The set-up tour offers to continue where the new organisation stands, or to start it again.
      if (then === 'tour') setSetupTourPromptOpen(true);
      return;
    }
    // QA: the tour asks first too, so the workspace changes only once the person confirms;
    // Cancel leaves them in the sample.
    setEmptyPromptFor(then);
  };

  /** UI-14: the onboarding tour, from an empty console, as the Admin, on the stage list. */
  const startOnboardingTour = () => {
    // The set-up tour uses the new organisation, created if needed; the sample is left as it is.
    if (activeWorkspaceId === 'new-org') restartNewOrganisation();
    else {
      switchToWorkspace('new-org');
      if (wsStore.workspaces['new-org'] !== null) restartNewOrganisation();
    }
    setEmptyPromptFor(null);
    setDemoDrawerOpen(false);
    setSetupTourPromptOpen(false);
    setActiveTourId('new-organisation');
    tourPlanRef.current = null;
    setTourStepIndex(0);
    setTourMenuOpen(false);
    setTourOpen(true);
    navigate('setup');
  };

  /** SU-07, QA no-holder 3 item 1: where the set-up tour picks up (setupTourStart.ts). */
  const newOrgTrack = TOUR_TRACKS.find((t) => t.id === 'new-organisation');
  const setupTourContinueIndex = (): number | null => (newOrgTrack ? setupTourContinueIndexOf(setup, newOrgTrack, goLiveLogCheck) : null);

  /** SU-07: "Continue from stage N": the tour opens where set-up stands, nothing reset. */
  const continueOnboardingTour = () => {
    const track = TOUR_TRACKS.find((t) => t.id === 'new-organisation');
    const index = setupTourContinueIndex();
    setSetupTourPromptOpen(false);
    if (!track || index === null) return;
    setDemoDrawerOpen(false);
    setActiveTourId(track.id);
    setTourMenuOpen(false);
    setTourOpen(true);
    goToTourStep(index, track);
  };

  /**
   * UI-14 second track, "A new person joins": starts from a reset demo in which the joiner's
   * access is not given yet, signed in as the Admin on People and access.
   */
  const startJoinerTour = () => {
    const track = TOUR_TRACKS.find((t) => t.id === 'new-person-joins');
    if (!track) return;
    handleResetDemo();
    peopleAccess.startJoiner(JOINER_TOUR_PERSON_ID);
    const admin = findPerson(track.personaId);
    if (admin) setCurrentUser(admin);
    setActiveTourId(track.id);
    tourPlanRef.current = null;
    setTourStepIndex(0);
    setTourMenuOpen(false);
    setTourOpen(true);
    const first = track.steps[0];
    if (first) {
      if (first.personId) setSelectedDirectoryPersonId(first.personId);
      navigate(first.route);
    }
    setDemoToast('Demo reset for the tour');
  };

  const handleSelectTour = (trackId: TourTrackId) => {
    if (trackId === 'new-person-joins') {
      startJoinerTour();
      return;
    }
    if (trackId === 'new-organisation') {
      setTourMenuOpen(false);
      // K19: the set-up tour runs in the new organisation, created if needed.
      if (activeWorkspaceId === 'sample') askStartSetup('tour');
      // QA no-holder 3, item 1: any set-up progress (by hand or by tour, any stage, live or not)
      // asks first; nothing is reset until the person chooses "Start again".
      else if (newOrgTrack && setupTourStartChoice(setup, newOrgTrack, goLiveLogCheck).kind === 'ask') setSetupTourPromptOpen(true);
      else startOnboardingTour();
      return;
    }
    // OP-01 rule 7, K19: the daily tours run in the sample organisation.
    const fromNewOrg = activeWorkspaceId !== 'sample';
    const heldSample = wsStore.workspaces.sample;
    if (fromNewOrg) switchToWorkspace('sample');
    const track = TOUR_TRACKS.find((t) => t.id === trackId) ?? TOUR_TRACKS[0];
    // The CFO tour and "Three more digital employees" put the sample back when they end.
    setTourRestore(RESTORING_TOURS.includes(track.id) && !fromNewOrg ? liveSampleNow() : null);
    if (fromNewOrg && RESTORING_TOURS.includes(track.id) && heldSample === null) restoreSampleState();
    const targetPerson =
      findPerson(track.personaId) ??
      findPerson('elena-marsh') ??
      PEOPLE[0];
    if (targetPerson) {
      setCurrentUser(targetPerson);
    }
    setActiveTourId(track.id);
    tourPlanRef.current = null;
    setTourStepIndex(0);
    setTourMenuOpen(false);
    setTourOpen(true);
    if (track.steps[0]) {
      navigate(track.steps[0].route);
    }
  };

  // QA [decide]: the CFO tour puts the sample back as its completion card appears, so nothing
  // behind the card still shows the tour's changes ("Four decisions" instead of five).
  useEffect(() => {
    if (!tourOpen || activeTourId !== 'source-to-pay' || !tourRestore) return;
    if (tourStepIndex < activeTourTrack.steps.length) return;
    restoreLiveSample(tourRestore);
    setTourRestore(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tourOpen, activeTourId, tourStepIndex, tourRestore, activeTourTrack]);

  const handleCloseTour = () => {
    tourWork.cancel();
    setTourOpen(false);
    // OP-01 rule 4: leaving the set-up tour midway offers to keep setting up or to go back.
    if (activeTourId === 'new-organisation' && setup.running && tourStepIndex < activeTourTrack.steps.length - 1) setLeaveSetupTourOpen(true);
    // OP-01 rule 7: the CFO tour and "Three more digital employees" put the live sample back.
    if (tourRestore && RESTORING_TOURS.includes(activeTourId)) {
      restoreLiveSample(tourRestore);
      setTourRestore(null);
    }
    if (activeTourTrack.steps[tourStepIndex]?.demoControlsOpen) setDemoDrawerOpen(false);
    if (activeTourId === 'admin-workflow') {
      const elena = findPerson('elena-marsh');
      if (elena) {
        setCurrentUser(elena);
      }
    }
  };

  const handleTourBackToHome = () => {
    handleCloseTour();
    navigate('home');
  };

  const handlePickAnotherTour = () => {
    handleCloseTour();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setTourMenuOpen(true);
  };

  /**
   * R7: Next does a step's action when the presenter has not, so the tour cannot get stuck.
   * A decision the presenter pressed and can still undo is written at once instead.
   */
  const runTourAction = (action: TourStepAction, step: (typeof activeTourTrack.steps)[number]) => {
    // UI-14: the onboarding tour's set-up actions, through the same set-up functions as the screens.
    if (isSetupTourAction(action)) {
      // K14: Next on the connection step fills the example values, saves and tests them, then syncs.
      if (action === 'setup-sync-directory' && setup.directory.syncCount === 0) {
        const connected = connectForTour(directoryConnection.state);
        directoryConnection.apply(connected);
        // K15: the sync finds the groups the saved group search names.
        const prefix = connected.next.saved.entra.groupPrefix;
        applyTourSetupStep(runSetupTourAction({ ...setup, directory: { ...setup.directory, groupPrefix: prefix } }, action, goLiveLogCheck));
        return;
      }
      // Lead ruling (14.3 B): the first day's cases are decided before the clock moves to month-end.
      if (action === 'setup-pass-month-end' && setup.goLive.firstCycleRan && !setup.goLive.monthEndPassed) {
        const step = runSetupTourAction(setup, action, goLiveLogCheck);
        if (step.ok) applyTourSetupStep(step, decideFirstDayInTour());
        return;
      }
      applyTourSetupStep(runSetupTourAction(setup, action, goLiveLogCheck));
      return;
    }
    // SU-07: the set-up tour's own moves, as the person signed in for the step.
    if (isSetupTourMove(action)) {
      applyTourSetupStep(runSetupTourMove(setup, action, currentUser.id, goLiveLogCheck));
      return;
    }
    // "A new person joins": the same People and access actions as the buttons, as the signed-in person.
    if (action === 'joiner-sync') {
      const waiting = peopleAccess.state.requests.some((r) => r.personId === JOINER_TOUR_PERSON_ID && r.status === 'waiting');
      if (!waiting) {
        const why = peopleAccess.syncNow(currentUser);
        if (why) setDemoToast(why);
      }
      return;
    }
    if (action === 'joiner-try-conflict') {
      const tried = peopleAccess.state.blocked.some((b) => b.personId === JOINER_TOUR_PERSON_ID && b.roleId === JOINER_TOUR_BLOCKED_ROLE_ID);
      if (!tried) peopleAccess.proposeRole(currentUser, JOINER_TOUR_PERSON_ID, JOINER_TOUR_BLOCKED_ROLE_ID);
      return;
    }
    // INT-11: the joiner's approval is never written here. Next presses the case page's own
    // controls (the step's uiOps), on the case opened from Owen Carter's Inbox row.
    if (action === 'joiner-approve') return;
    // D3: "Three more digital employees" presses the Demo controls action when the presenter has not.
    if (action === 'switch-on') {
      if (!isSwitchedOn(cases)) handleSwitchOn();
      return;
    }
    // Item 6: "Three more digital employees" disables the Exceptions analyst as the Admin, with a reason, when the presenter has not.
    if (action === 'disable-tour-employee') {
      const r = disableEmployee({ setup, cases, stops, versions: s2pWorkflowVersions }, currentUser, TOUR_DISABLE.employeeId, { reason: TOUR_DISABLE.reason, confirmation: TOUR_DISABLE.confirmation, at: demoNow() });
      if (r.ok) { setSetup(r.setup); setCases(r.cases); setStops(r.stops); void appendLogs(r.logs); setDemoToast(r.toast); }
      return;
    }
    const caseId = step.caseId ?? S2P_STORY.evidenceArrival.caseId;
    const pendingHere = caseDecisions.pending?.caseId === caseId ? caseDecisions.pending : null;
    if (pendingHere) {
      caseDecisions.undo();
      writeCaseDecision(pendingHere);
      return;
    }
    if (action === 'evidence-received') {
      handleEvidenceReceived(caseId, S2P_STORY.evidenceArrival.at);
      return;
    }
    const target = cases.find((c) => c.id === caseId);
    const roleId = target ? caseContext(target).routed.decidingRoleId : null;
    if (!target || !roleId || target.status !== 'Needs a person') return;
    const outcomeId = action === 'wait-for-evidence' ? step.prefill?.choiceId : action === 'file-refund-claim' ? 'file-refund-claim' : null;
    if (!outcomeId) return;
    // Next takes the case for the presenter when they have not, then writes the decision at once.
    handleDecideCase(
      {
        caseId,
        kind: action === 'wait-for-evidence' ? 'send-back' : 'carry-out',
        outcomeId,
        roleId,
        label: outcomeId,
        reason: action === 'wait-for-evidence' ? (step.prefill?.reason ?? '') : '',
        person: currentUser,
        roleName: ROLES_BY_ID[roleId].name,
        writeAt: Date.now(),
      },
      { claimFirst: true },
    );
  };

  /* ---------- SU-07 and IN-01: the self-guided tour runner ---------- */

  type TourStepOf = (typeof activeTourTrack.steps)[number];
  /** The words Next types on a case page, from the set-up data. */
  const TOUR_TEXTS = { '@send-back-reason': SETUP_TOUR_SEND_BACK.reason, '@gap-reason': GAP_REASON_SUGGESTION };
  /** The set-up state a tour action just produced, so the next step lands where that state says. */
  const tourNextSetupRef = useRef<SetupState | null>(null);
  /** The case decision held for its undo, read where it is needed before `caseDecisions` exists in render order. */
  const pendingDecisionRef = useRef<PendingDecision | null>(null);
  const applyTourSetupStep = (step: SetupStep, baseCases?: OperationalCase[]) => {
    if (!step.ok) return;
    tourNextSetupRef.current = step.next;
    applySetupStep(step, baseCases);
  };
  /** The latest state, for the visible presses that run across renders. */
  const tourLatestRef = useRef({ setup, personId: currentUser.id, log: goLiveLogCheck });
  tourLatestRef.current = { setup, personId: currentUser.id, log: goLiveLogCheck };
  /** Bumped when the tour moves or ends: visible presses still running stop. */
  const [tourWorking, setTourWorking] = useState<string | null>(null);
  const tourWorkRef = useRef<TourWork | null>(null);
  if (tourWorkRef.current === null) {
    tourWorkRef.current = createTourWork(setTourWorking, () => {
      // A step that could not be finished in time: the card says so and the next Next skips it.
      tourSkipRef.current = tourIndexRef.current;
      setDemoToast(setupTourFailureLine('time'));
    });
  }
  const tourWork = tourWorkRef.current;

  /** IN-01: the set-up Inbox item a step is about, in `personId`'s Inbox, or undefined. */
  const tourInboxItem = (step: TourStepOf, personId: string, state: SetupState = setup) => {
    const inbox = step.inbox;
    if (!inbox) return undefined;
    return setupInboxFor(state, personId, goLiveLogCheck).find(
      (i) => i.kind === inbox.kind && (inbox.roleId === undefined || i.roleId === inbox.roleId),
    );
  };
  /** The step's kind of item is not an Inbox case yet on this build: the step shows its set-up screen and Next does the action. */
  const tourUsesFallback = (step: TourStepOf, state: SetupState = setup) => {
    const inbox = step.inbox;
    if (!inbox?.fallback) return false;
    return !openSetupInboxItems(state, goLiveLogCheck).some((i) => i.kind === inbox.kind);
  };
  /**
   * QA no-holder 3 (tour stuck): who carries out a step. On the set-up tour it is read from the
   * workspace (the case's decider, the role's holder), not from the default cast.
   */
  const tourPlanAt = (index: number, track: TourTrackConfig = activeTourTrack, state: SetupState = setup): SetupTourStepPlan | null => {
    const step = track.steps[index];
    const named = step ? (step.personaId ?? track.personaId) : undefined;
    if (track.id !== 'new-organisation' || !step || !named) return null;
    // Resolved once per opening of the step: after its move the case is with the next decider,
    // and a plan read again then would name the wrong person and look for a control already used.
    const key = `${track.id}:${index}`;
    if (tourPlanRef.current?.key === key) return tourPlanRef.current.plan;
    const plan = setupTourStepPlan(state, step, named, goLiveLogCheck);
    tourPlanRef.current = { key, plan };
    return plan;
  };
  /** Who carries out the open step (`index`, by default the open one): the frozen plan's actor on the set-up tour. */
  const tourStepPersonId = (step: TourStepOf, track: TourTrackConfig = activeTourTrack, state: SetupState = setup, index = tourStepIndex): string | undefined => {
    const named = step.personaId ?? track.personaId;
    if (track.id !== 'new-organisation' || !named) return named;
    return tourPlanAt(index, track, state)?.actorId ?? named;
  };
  const TOUR_FAILURE_LINES = new Set((['case', 'page', 'time'] as const).map(setupTourFailureLine));
  /** The step Next could not carry out: the card said so, and the next Next moves on. */
  const tourSkipRef = useRef(-1);
  const tourIndexRef = useRef(tourStepIndex);
  tourIndexRef.current = tourStepIndex;
  const joinerActionDone = (action: TourStepAction): boolean | null => {
    const mine = peopleAccess.state.requests.filter((r) => r.personId === JOINER_TOUR_PERSON_ID);
    if (action === 'joiner-sync') return mine.length > 0;
    if (action === 'joiner-try-conflict') return peopleAccess.state.blocked.some((b) => b.personId === JOINER_TOUR_PERSON_ID && b.roleId === JOINER_TOUR_BLOCKED_ROLE_ID);
    if (action === 'joiner-approve') {
      // Pressed on the case page and held for its undo counts as done; moving on writes it at once.
      const pendingOnCase = pendingDecisionRef.current !== null && pendingDecisionRef.current.caseId === joinerCaseId();
      return pendingOnCase || mine.some((r) => r.roleId === JOINER_TOUR_ROLE_ID && r.status === 'approved');
    }
    return null;
  };
  /**
   * SU-07: whether a step of a self-guided track is done, by hand or by Next; null when the step
   * has nothing to do. The tour moves on when this turns true.
   */
  const tourStepDone = (step: TourStepOf): boolean | null => {
    // The step's own person, so switching person by hand never makes another person's work look done.
    const person = tourStepPersonId(step) ?? currentUser.id;
    // QA 4, item 1: on the set-up tour, done is read from state as the actor resolved before the move.
    if (activeTourTrack.id === 'new-organisation' && !(step.inbox?.at === 'inbox' && !tourUsesFallback(step))) {
      return setupTourStepDoneFromState(setup, step, person, goLiveLogCheck, tourPlanAt(tourStepIndex)?.caseAtStart ?? null);
    }
    const actionDone = (action: TourStepAction) =>
      isSetupTourAction(action) || isSetupTourMove(action) ? tourActionDone(setup, action, person, goLiveLogCheck) : joinerActionDone(action);
    if (step.inbox) {
      if (tourUsesFallback(step)) return step.action ? actionDone(step.action) : null;
      const item = tourInboxItem(step, person);
      if (step.inbox.at === 'row') return null;
      if (step.inbox.at === 'inbox') return item ? currentUser.id === person && currentRoute === 'setup' && setupCaseId === item.id : null;
      return !item;
    }
    return step.action ? actionDone(step.action) : null;
  };

  /** Shows a step: its person, its screen (the Inbox or the case for an Inbox step). Runs no action. */
  const goToTourStep = (nextIndex: number, track: TourTrackConfig = activeTourTrack) => {
    // A new step stops the presses of the step before.
    tourWork.cancel();
    tourSkipRef.current = -1;
    const steps = track.steps;
    const bounded = Math.max(0, Math.min(steps.length, nextIndex));
    // INT-11: the joiner's approval, pressed on the case page, is written at once when the tour moves on.
    const joinerPending = caseDecisions.pending;
    if (bounded > tourStepIndex && steps[tourStepIndex]?.action === 'joiner-approve' && joinerPending && joinerPending.caseId === joinerCaseId()) {
      caseDecisions.undo();
      writeCaseDecision(joinerPending);
    }
    const state = tourNextSetupRef.current ?? setup;
    tourNextSetupRef.current = null;
    // A step opened (again) resolves its actor afresh, from the state it opens on.
    tourPlanRef.current = null;
    // A line saying Next could not finish the step before belongs to that step only.
    setDemoToast((t) => (t && TOUR_FAILURE_LINES.has(t) ? null : t));
    setTourStepIndex(bounded);
    setDemoDrawerOpen(Boolean(steps[bounded]?.demoControlsOpen));
    if (bounded >= steps.length) return;
    const step = steps[bounded];
    const stepPerson = findPerson(tourStepPersonId(step, track, state, bounded));
    if (stepPerson && stepPerson.id !== currentUser.id) {
      setCurrentUser(stepPerson);
      setDemoToast(`Now ${stepPerson.name}, ${setupInProgress(state) ? setupPersonLabel(state, stepPerson.id) : stepPerson.role}`);
    }
    const personId = stepPerson?.id ?? currentUser.id;
    // IN-01: a switch of person lands on that person's Inbox; the case opens from its row.
    if (step.inbox) {
      const fallback = step.inbox.fallback;
      if (fallback && tourUsesFallback(step, state)) {
        if (fallback.route === 'setup' && fallback.setupStageId) openSetupStage(fallback.setupStageId);
        else navigate(fallback.route);
        return;
      }
      const item = tourInboxItem(step, personId, state);
      if (step.inbox.at === 'case' && item) openSetupCase(item.id);
      else navigate('inbox');
      return;
    }
    const targetRoute = step.route;
    if (targetRoute === 'integrations') {
      setIntegrationsTab('native');
    }
    const caseId = tourCaseId(step);
    const setupStageOfStep = step.setupStageId;
    const personOfStep = step.personId;
    if (personOfStep) setSelectedDirectoryPersonId(personOfStep);
    // INT-11: a case that follows its own Inbox row opens from the row, as a person opens it.
    const rowBefore = steps[bounded - 1] ? tourRowCaseId(steps[bounded - 1]) : undefined;
    const fromRow = caseId && rowBefore === caseId && currentRoute === 'inbox' ? inboxRowLink(caseId) : null;
    if (step.joiningRecord) openJoiningRecord(SETUP_TOUR_EMPLOYEE_ID);
    else if (targetRoute === 'welcome') {
      // IN-01: a first day opens on the welcome page, as on a first sign-in.
      navigate('welcome');
      setWelcomeFirst(true);
    }
    else if (fromRow) fromRow.click();
    else if (caseId) openCasePage(caseId);
    else if (targetRoute === 'setup' && setupStageOfStep) openSetupStage(setupStageOfStep);
    else navigate(targetRoute);
  };

  /** The step's person when someone else is signed in (switched by hand), else null. */
  const tourPersonaAway = (step: TourStepOf | undefined) => {
    if (!step) return null;
    const id = tourStepPersonId(step);
    if (!id || id === currentUser.id) return null;
    return findPerson(id) ?? null;
  };
  /** What the tour says it is doing while it carries out a step, under the disabled Next. */
  const tourWorkingLine = (step: TourStepOf): string => {
    const who = currentUser.name;
    if (step.inbox?.at === 'inbox') return `Opening the case from ${who}'s Inbox.`;
    if (step.inbox?.all) return `Deciding each case in ${who}'s Inbox on its case page, one after another.`;
    if (step.inbox) return `Deciding on the case page as ${who}.`;
    return `Pressing the page's own controls as ${who}.`;
  };

  /**
   * IN-01, the one join-up between the tour and the Inbox: Next on an Inbox step does what a
   * person does. On the Inbox it presses "Open the case" on the row; on the case page it chooses
   * and confirms with the page's own controls (`step.inbox.ops`), and the page returns to the
   * Inbox. The tour then notices the step is done and moves on. Only while the step's kind of
   * item is not an Inbox case yet does Next run the step's set-up action instead.
   */
  const tourDecide = async (step: TourStepOf) => {
    const inbox = step.inbox;
    if (!inbox) return;
    const item = tourInboxItem(step, currentUser.id);
    if (inbox.at === 'row' || !item || tourUsesFallback(step)) {
      // INT-11: a decision is written only on the case page of its Inbox item. With no item to
      // open, Next only moves on; any other action (a request sent back) still runs.
      if (step.action && !TOUR_DECISION_ACTIONS.has(step.action)) runTourAction(step.action, step);
      goToTourStep(tourStepIndex + 1);
      return;
    }
    const token = tourWork.start(tourWorkingLine(step));
    if (token === null) return;
    const cancelled = () => !tourWork.isCurrent(token);
    const onCase = (id: string) => window.location.hash === `${ROUTE_PATHS.setup}/case/${encodeURIComponent(id)}`;
    try {
      if (inbox.at === 'inbox') {
        if (!(await openCaseFromRow(item.id)) && !cancelled()) openSetupCase(item.id);
        return;
      }
      let id: string | undefined = item.id;
      // Bounded: never more cases than the Inbox held when the step began, plus one.
      let rounds = setupInboxFor(tourLatestRef.current.setup, tourLatestRef.current.personId, tourLatestRef.current.log).length + 1;
      while (id && !cancelled() && rounds-- > 0) {
        const caseId: string = id;
        if (!onCase(caseId)) {
          if (!(await openCaseFromRow(caseId)) && !cancelled()) openSetupCase(caseId);
          await waitFor(() => onCase(caseId), 1500);
        }
        const why = await runTourUiOps(inbox.ops ?? [], 'main', cancelled, TOUR_TEXTS);
        if (why) {
          if (!cancelled()) {
            tourSkipRef.current = tourIndexRef.current;
            setDemoToast(setupTourFailureLine('case'));
          }
          return;
        }
        if (!inbox.all) return;
        await waitFor(() => !findOpen(caseId), 2500);
        const nextItem = tourInboxItem(step, tourLatestRef.current.personId, tourLatestRef.current.setup);
        id = nextItem?.id;
        if (id) await waitFor(() => setupInboxRow(id ?? ''), 1500);
      }
    } finally {
      tourWork.finish(token);
    }
  };
  /** INT-11: the open case of the joiner's access request ("A new person joins"), once the sync raised it. */
  const joinerCaseId = (): string | undefined => {
    const reqIds = peopleAccess.state.requests.filter((r) => r.personId === JOINER_TOUR_PERSON_ID && r.roleId === JOINER_TOUR_ROLE_ID).map((r) => r.id);
    return cases.find((c) => c.peopleRequest && reqIds.includes(c.peopleRequest.requestId))?.id;
  };
  /** The daily case whose Inbox row a step highlights, if any. */
  const tourRowCaseId = (step: TourStepOf): string | undefined => step.inboxRowId ?? (step.joinerCase && step.route === 'inbox' ? joinerCaseId() : undefined);
  /** The case page a step shows, if any. */
  const tourCaseId = (step: TourStepOf): string | undefined => step.caseId ?? (step.joinerCase && step.route === 's2p-cases' ? joinerCaseId() : undefined);
  /** INT-11: the link on a daily Inbox row that opens its case. */
  const inboxRowLink = (caseId: string) => document.querySelector<HTMLAnchorElement>(`main [data-inbox-row="${caseId}"] a[href="#/cases/${encodeURIComponent(caseId)}"]`);
  const findOpen = (caseId: string) =>
    setupInboxFor(tourLatestRef.current.setup, tourLatestRef.current.personId, tourLatestRef.current.log).some((i) => i.id === caseId);

  /** SU-07: Next presses a page's own controls (`step.uiOps`), as a person would; the tour moves on when it notices. */
  const tourPress = async (step: TourStepOf) => {
    if (!step.uiOps) return;
    const token = tourWork.start(tourWorkingLine(step));
    if (token === null) return;
    try {
      const why = await runTourUiOps(step.uiOps, step.uiRoot ?? 'main', () => !tourWork.isCurrent(token));
      if (why && tourWork.isCurrent(token)) {
        tourSkipRef.current = tourIndexRef.current;
        setDemoToast(setupTourFailureLine('page'));
      }
    } finally {
      tourWork.finish(token);
    }
  };

  const handleTourStepChange = (nextIndex: number) => {
    const leaving = activeTourTrack.steps[tourStepIndex];
    const forward = nextIndex === tourStepIndex + 1 && leaving !== undefined;
    if (!forward || !leaving) {
      goToTourStep(nextIndex);
      return;
    }
    // A Next while the tour is still carrying out this step is refused: Next shows "Working…".
    if (tourWork.line !== null) return;
    // QA no-holder 3: a step nobody can carry out now, or one Next could not, is skipped; the card said so.
    if (activeTourTrack.id === 'new-organisation' && (tourSkipRef.current === tourStepIndex || tourPlanAt(tourStepIndex)?.skip)) {
      goToTourStep(nextIndex);
      return;
    }
    // [decide] Switched to someone else mid-step: the tour holds the step, and Next first switches
    // back to the step's person (the card says so), so no one's work is skipped.
    if (activeTourTrack.selfGuided && tourPersonaAway(leaving) && tourStepDone(leaving) !== true) {
      goToTourStep(tourStepIndex);
      return;
    }
    if (activeTourTrack.selfGuided) {
      // Done by hand already: Next only moves on.
      if (tourStepDone(leaving) === true) {
        goToTourStep(nextIndex);
        return;
      }
      if (leaving.inbox) {
        void tourDecide(leaving);
        return;
      }
      if (leaving.uiOps) {
        void tourPress(leaving);
        return;
      }
    }
    // [decide] An edit on the page that is not saved yet: Next saves it with the row's own Save
    // first and says so, then sends; if it cannot be saved, nothing is sent.
    if (leaving.action === 'setup-load-policy' && unsavedRowSaves().length > 0) {
      void tourSaveThenSend(leaving.action, nextIndex);
      return;
    }
    if (leaving.action) runTourAction(leaving.action, leaving);
    goToTourStep(nextIndex);
  };
  const tourSaveThenSend = async (action: SetupTourAction, nextIndex: number) => {
    const rows = unsavedRowSaves().map((r) => r.row);
    const token = tourWork.start(`Saving your edit to ${rows.join(', ')} first, then sending.`);
    if (token === null) return;
    try {
      const { left } = await saveUnsavedRows(() => !tourWork.isCurrent(token));
      if (!tourWork.isCurrent(token)) return;
      if (left.length > 0) {
        setDemoToast(`Not sent: your edit to ${left.join(', ')} could not be saved. Fix it or put it back, then press Next.`);
        return;
      }
      applyTourSetupStep(runSetupTourAction(tourLatestRef.current.setup, action, goLiveLogCheck));
    } finally {
      tourWork.finish(token);
    }
    goToTourStep(nextIndex);
    // After the step's own "Now <person>" line, so the presenter reads which edit was kept.
    setDemoToast(`Next saved your edit to ${rows.join(', ')} before sending the policy for review.`);
  };

  // SU-07: the tour notices a step done by hand (or by Next's visible presses) and moves on. Only
  // a change from not done to done counts, so Back to a done step stays there.
  const tourEntryRef = useRef<{ key: string; done: boolean } | null>(null);
  const openTourStep = tourOpen ? activeTourTrack.steps[tourStepIndex] : undefined;
  useEffect(() => {
    // Read after the render, so a decision held for its undo (set later in render order) counts.
    const openTourStepDone = openTourStep && activeTourTrack.selfGuided ? tourStepDone(openTourStep) : null;
    if (!openTourStep || !activeTourTrack.selfGuided) {
      tourEntryRef.current = null;
      return;
    }
    const key = `${activeTourTrack.id}:${tourStepIndex}`;
    if (tourEntryRef.current?.key !== key) {
      tourEntryRef.current = { key, done: openTourStepDone === true };
      return;
    }
    if (!tourEntryRef.current.done && openTourStepDone === true) {
      tourEntryRef.current.done = true;
      goToTourStep(tourStepIndex + 1);
    }
  });

  const tourAwayPerson = tourOpen && activeTourTrack.selfGuided ? tourPersonaAway(openTourStep) : null;
  const tourAwayNotice = tourAwayPerson
    ? `You switched to ${currentUser.name}. This step is ${tourAwayPerson.name}'s: Next switches back to ${tourAwayPerson.name} and carries on from here.`
    : null;

  /** The element an Inbox step highlights: the item's row on the Inbox, or the fallback screen's target. */
  const resolveTourTarget = (step: TourStepOf): HTMLElement | null => {
    // INT-11: a daily Inbox row has its own target, so the tour highlights the new row and not the list.
    const rowCaseId = currentRoute === 'inbox' ? tourRowCaseId(step) : undefined;
    if (rowCaseId) return document.querySelector<HTMLElement>(`main [data-inbox-row="${rowCaseId}"]`);
    if (!step.inbox) return null;
    if (step.inbox.fallback && tourUsesFallback(step)) {
      return document.querySelector<HTMLElement>(`[data-tour="${step.inbox.fallback.targetId}"]`);
    }
    // A request sent back: the owner's reason and the change asked for, in the red band.
    if (step.inbox.at === 'case') return step.inbox.kind === 'sent-back' ? document.querySelector<HTMLElement>('main [role="note"]') : null;
    const item = tourInboxItem(step, currentUser.id);
    return item ? setupInboxRow(item.id) : null;
  };

  /**
   * K8 (R12, A6): stop or resume one level. `requestStop` checks the permission, the reason and
   * the typed STOP, and gives the log entry (who, role, level, target, reason). Returns why it
   * was refused, or null.
   */
  const handleStopControl = (target: StopTarget, on: boolean, reason: string, confirmation: string): string | null => {
    const result = requestStop(stops, currentUser, target, {
      on,
      reason,
      confirmation,
      at: demoNow(),
      id: `log-stop-${Date.now()}`,
    });
    if (!result.ok) return result.why;
    setStops(result.stops);
    void appendLogs([result.log]);
    setDemoToast(result.toast);
    return null;
  };

  /** Today's cycle: stopped digital employees write nothing and raise nothing (K8). */
  const runCycleOnce = () => {
    if (cycleRan) return;
    setCycleRan(true);
    void appendLogs(withoutStoppedWork(LOG_ENTRIES_CYCLE, stops, FLOWS['source-to-pay'].activeEmployees));
  };

  const handleRunCycle = () => {
    if (workforceStopped) {
      setDemoToast('Every digital employee in Source to Pay is stopped, so the cycle cannot run. Resume them on Governance.');
      return;
    }
    runCycleOnce();
  };

  const handleGoToDay2 = () => {
    setBusinessDay(2);
    runCycleOnce();
  };

  /** K19: the sample organisation's own state at its start (its log is reset by the caller). */
  const restoreSampleState = () => {
    setCurrentUser(PEOPLE[0]);
    setBusinessDay(1);
    setCycleRan(false);
    setLlmMode('Recorded');
    setDataSource('Seeded');
    setStops(NO_STOPS);
    setCases(POST_CYCLE_CASES);
    setInboxDecisions(INBOX_DECISIONS_INITIAL);
    setProposalDecisions(PROPOSAL_DECISIONS_POST_CYCLE);
    caseDecisions.reset();
    lifecycle.reset();
    setWsConnectors(sampleConnectors());
    peopleAccess.reset();
    setPeopleChangeRows([]);
    setLeftPersonIds([]);
    setSetup(SETUP_INITIAL);
    resetDemoClock();
    setRestoreNow(null);
    setSetupStageId(null);
    setIntegrationsTab('native');
    setS2pWorkflowVersions(createBaselineS2PVersions());
    setLimitsChangedCount(2);
    try {
      localStorage.removeItem(S2P_VERSIONS_STORAGE_KEY);
      localStorage.removeItem(S2P_LIMITS_CHANGED_KEY);
      clearFlowDrafts('sample');
    } catch {
      // Ignore storage removal errors
    }
  };

  /** K19 rule 6: "Restore the sample organisation". The new organisation is not touched. */
  const handleResetDemo = () => {
    if (activeWorkspaceId !== 'sample') switchToWorkspace('sample');
    restoreSampleState();
    void resetLedger(demoResetEntry(), SAMPLE_LOG_SEED);
    setTourRestore(null);
    setLeaveSetupTourOpen(false);
    setDemoDrawerOpen(false);
    setTourOpen(false);
    setTourMenuOpen(false);
    setActiveTourId('source-to-pay');
    navigate('home');
    setDemoToast('Sample organisation restored');
  };

  /** K19: Demo controls, "This workspace": the reset of the active workspace, after confirmation. */
  const handleResetActiveWorkspace = () => {
    setResetPromptOpen(false);
    if (activeWorkspaceId === 'sample') {
      handleResetDemo();
      return;
    }
    restartNewOrganisation();
    setDemoDrawerOpen(false);
    setTourOpen(false);
    navigate('setup');
    setDemoToast('New organisation started again');
  };

  const currentS2PWorkflows = useMemo(() => {
    const latest = s2pWorkflowVersions[s2pWorkflowVersions.length - 1];
    return latest?.workflows ?? createDefaultS2PStageWorkflows();
  }, [s2pWorkflowVersions]);

  /**
   * K9 (R11): Save proposes. The edited stage becomes a config-change case for the owner of the
   * role it concerns and has no effect until approved (`applyApprovedConfigChange`).
   */
  const handleSaveS2PStageWorkflow = (
    stageIndex: number,
    nextStageWorkflow: S2PStageWorkflow
  ): WorkflowProposal | null => {
    // Kiran 14.4: a change of layout only (positions, sizes, bends, routing) is saved without a case.
    const inUseStage = currentS2PWorkflows.find((w) => w.stageIndex === stageIndex);
    if (inUseStage && isLayoutOnlyChange(inUseStage, nextStageWorkflow)) {
      const allowed = can(currentUser, 'flow.publish.propose');
      if (!allowed.allowed) {
        setDemoToast(allowed.reason);
        return null;
      }
      if (isSameFlow(inUseStage, nextStageWorkflow)) return { caseId: null, banner: 'Nothing changed. The version in use stays as it is.' };
      const layout = layoutOnlyPublish({
        inUse: currentS2PWorkflows,
        latestVersion: s2pWorkflowVersions[s2pWorkflowVersions.length - 1]?.version ?? 1,
        stage: nextStageWorkflow,
        person: { id: currentUser.id, name: currentUser.name, role: currentUser.role },
        savedAt: `Today · ${clockTime(lifecycle.now)}`,
        nowIso: demoNow(),
      });
      setS2pWorkflowVersions((prev) => [...prev, layout.version]);
      void appendLogs([layout.log]);
      setDemoToast('Layout changed');
      return { caseId: null, banner: layout.banner };
    }
    const proposed = proposeConfigChange(
      { kind: 'workflow', stageIndex, workflow: JSON.parse(JSON.stringify(nextStageWorkflow)) as S2PStageWorkflow },
      currentUser,
      cases,
      demoNow(),
      PEOPLE,
    );
    if (!proposed.ok) {
      setDemoToast(proposed.why);
      return null;
    }
    setCases((prev) => [...prev, proposed.record]);
    void appendLogs([proposed.log]);
    setDemoToast(proposed.toast);
    const latest = s2pWorkflowVersions[s2pWorkflowVersions.length - 1];
    // K9: a saved workflow is a proposal, not a version. The Flow banner says who must approve
    // it; the version in use stays active until then (`applyApprovedConfigChange`).
    const approvers = PEOPLE.filter((p) => holdsRole(p, proposed.approverRoleId)).map((p) => p.name);
    const roleLabel = ROLES_BY_ID[proposed.approverRoleId].name;
    return {
      caseId: proposed.record.id,
      banner: `Proposal ${proposed.record.id} is waiting for the ${roleLabel}${approvers.length ? ` (${joinOr(approvers)})` : ''} to approve it. Version ${latest?.version ?? 1} stays active until then.`,
    };
  };

  /** K9: an approved configuration change takes effect, with its own log line. */
  const applyApprovedConfigChange = (target: OperationalCase, approver: PersonProfile, roleId: PendingDecision['roleId']) => {
    const change = target.configChange;
    if (!change) return;
    let what: string;
    if (change.kind === 'workflow') {
      const latest = s2pWorkflowVersions[s2pWorkflowVersions.length - 1];
      const nextVersionNumber = (latest?.version ?? 1) + 1;
      const proposer = findPerson(target.raisedBy?.id)?.name ?? approver.name;
      const newVersion: S2PWorkflowVersion = {
        version: nextVersionNumber,
        savedBy: proposer,
        savedAt: `Today · ${clockTime(lifecycle.now)}`,
        stageIndex: change.stageIndex,
        summary: `Workflow changed: Source to Pay stage ${change.stageIndex}, proposed by ${proposer} and approved by ${approver.name} (${target.id})`,
        workflows: cloneStageWorkflows(currentS2PWorkflows).map((st) =>
          st.stageIndex === change.stageIndex ? (JSON.parse(JSON.stringify(change.workflow)) as S2PStageWorkflow) : st
        ),
      };
      const nextVersions = [...s2pWorkflowVersions, newVersion];
      setS2pWorkflowVersions(nextVersions);
      const nextLimitsCount = limitsChangedCount + 1;
      setLimitsChangedCount(nextLimitsCount);
      what = `Version ${nextVersionNumber} of the Source to Pay stage ${change.stageIndex} workflow`;
    } else if (change.kind === 'connector') {
      const srv = mcpServers.find((x) => x.id === change.serverId);
      const proposer = findPerson(target.raisedBy?.id);
      const at = `Day ${businessDay} · ${clockTime(lifecycle.now)}`;
      setMcpServers((prev) =>
        prev.map((x) =>
          x.id === change.serverId
            ? {
                ...x,
                status: change.nextStatus,
                approvalHistory: [
                  {
                    id: `ah-${target.id}-approved`,
                    timestamp: at,
                    actor: `${approver.name} (${roleId ? ROLES_BY_ID[roleId].name : describeAccess(approver).roleNames})`,
                    action: `Approved ${target.id}`,
                    reason: `${change.actionLabel} takes effect`,
                  },
                  {
                    id: `ah-${target.id}-proposed`,
                    timestamp: at,
                    actor: proposer ? `${proposer.name} (${describeAccess(proposer).roleNames})` : (target.raisedByLabel ?? ''),
                    action: `${change.actionLabel} (proposed as ${target.id})`,
                    reason: change.reason,
                  },
                  ...x.approvalHistory,
                ],
              }
            : x
        )
      );
      what = `${change.actionLabel} of the ${srv?.name ?? change.serverId} connector (now ${change.nextStatus})`;
    } else {
      setAccessMatrix((prev) => ({
        ...prev,
        [change.employeeId]: { ...(prev[change.employeeId] ?? {}), [change.serverId]: change.level },
      }));
      const emp = FLOWS['source-to-pay'].activeEmployees.find((e) => e.id === change.employeeId);
      const srv = mcpServers.find((x) => x.id === change.serverId);
      what = `${change.level} access for the ${emp?.name ?? change.employeeId} on "${srv?.name ?? change.serverId}"`;
    }
    void appendLogs([changeAppliedLog(target, approver, roleId, lifecycle.now, PEOPLE, what)]);
    setDemoToast(`${what} is active.`);
  };

  /** K5: a decision written after its 10-second undo, through decide() (src/domain/caseLifecycle.ts). */
  const handleDecideCase = (pending: PendingDecision, options: { claimFirst?: boolean } = {}) => {
    const target = cases.find((c) => c.id === pending.caseId);
    if (!target) return;
    const result = lifecycle.decideNow(pending.caseId, pending.person, pending.outcomeId, pending.reason, {
      ...options,
      ...(pending.callBack ? { callBack: pending.callBack } : {}),
    });
    if (!result || !result.ok) return;
    // PR 17 QA: a notice about the case before the decision (the evidence arrived) is no longer true.
    setDemoToast(null);
    // K9: only an approval applies a configuration change; a rejection leaves the version in use.
    if (pending.kind === 'carry-out' && target.configChange) applyApprovedConfigChange(target, pending.person, pending.roleId);
    // EO-05: the owner's case for a joiner or a widened scope decides the People and access request.
    if (target.peopleRequest) {
      const why = peopleAccess.decide(pending.person, target.peopleRequest.requestId, pending.kind === 'carry-out' ? 'approve' : 'reject', pending.reason);
      if (why) setDemoToast(why);
    }
    // EO-04: the owner's first review decision changes the joining record (keep, pause, or raise the move-up).
    if (target.firstReview) applySetupStep(applyFirstReviewOutcome(setup, target.firstReview, target.id, pending.outcomeId, pending.person.id, pending.reason));
    // Access spec section 14.2: the owner's approval resumes a former assignment, in "proposes only".
    if (target.enablement?.kind === 'resume') { const r = applyResumeDecision({ setup, stops }, target, pending.person.id, pending.kind === 'carry-out'); setSetup(r.setup); setStops(r.stops); }
    const raised = result.cases.find((c) => c.id === result.followOnId);
    if (raised) setDemoToast(`${raised.id} raised for the ${raised.decidesText ?? raised.assignedTo}`);

    // The demo clock, in the style of the seeded rows.
    const timeShort = clockTime(demoNow());
    const { kind, reason } = pending;
    const approved = kind === 'carry-out';
    const sentBack = kind === 'send-back';
    const outcomeWord = approved ? 'Approved' : sentBack ? 'Waiting on others' : 'Rejected';
    // The Logs sentence names the real person and the role they decided in (R8).
    const outcomeText = (result.events.find((e) => e.outcome !== 'Completed') ?? result.events[0])?.logEvent ?? outcomeWord;
    const proposalText = `${outcomeWord} ${target.id} as ${pending.roleName}: ${target.title}`;

    setInboxDecisions((prev) => [
      {
        id: `dec-live-${prev.length + 1}-${target.id}`,
        period: 'Today',
        flowName: formatProcessLabel(target.flowId),
        process: target.process,
        department: target.department,
        caseTitle: target.title,
        decidedBy: pending.person.name,
        outcome: outcomeText,
        timestamp: `Today · ${timeShort}`,
      },
      ...prev,
    ]);
    setProposalDecisions((prev) => [
      {
        id: `prop-live-${prev.length + 1}-${target.id}`,
        employeeName: target.digitalEmployee,
        process: target.process,
        department: target.department,
        proposal: proposalText,
        person: pending.person.name,
        decision: outcomeWord,
        reason: reason || outcomeText,
        time: timeShort,
      },
      ...prev,
    ]);
  };

  const writeCaseDecision = (pending: PendingDecision) => handleDecideCase(pending);
  /** Pressing a decision: refused at once with a plain reason, or held for the 10-second undo. */
  const startCaseDecision = (pending: Omit<PendingDecision, 'writeAt'>) => {
    const check = lifecycle.check(pending.caseId, pending.person, pending.outcomeId, pending.reason, pending.callBack);
    if (!check.ok) {
      setDemoToast(check.why);
      return;
    }
    caseDecisions.start(pending);
  };
  const caseDecisions = usePendingDecision(writeCaseDecision);
  pendingDecisionRef.current = caseDecisions.pending;
  // The open tour step's pre-filled decision, for the case it shows (CFO tour step 5).
  const tourStep = tourOpen ? activeTourTrack.steps[tourStepIndex] : undefined;
  const tourPrefill = tourStep?.prefill && tourStep.caseId === openCaseId ? tourStep.prefill : null;

  /**
   * R7 "Tembusu evidence received" in Demo controls (rohan-s2p-process.md section 4.2): the
   * evidence for a case arrives at the demo time `atIso`. Moves the demo clock, returns the case,
   * writes its Activity line to Logs and shows the toast. Only while the case is Sent back.
   * Read the state with `isEvidenceReceived()` from src/utils/caseView.ts.
   */
  const evidence = evidenceControl(cases, PEOPLE);
  const handleEvidenceReceived = (caseId: string, atIso: string) => {
    if (caseId !== evidence.caseId || !evidence.enabled) return;
    const next = withEvidenceReceived(cases, caseId, atIso);
    const updated = next.find((c) => c.id === caseId);
    if (!updated || updated === cases.find((c) => c.id === caseId)) return;
    setDemoNow(atIso);
    setCases(next);
    const line = updated.addedActivity?.[0];
    if (line) {
      const rows = activityLogEntries(updated, [line], `${clockTime(atIso)}:00`, PEOPLE);
      // K8: a stopped digital employee writes no row.
      const kept = withoutStoppedWork(rows, stops, FLOWS['source-to-pay'].activeEmployees);
      void appendLogs(kept.map((row) => ({ ...row, at: atIso, caseId })).reverse());
    }
    setDemoToast(evidence.toast);
  };

  /**
   * D3 (rohan-digital-employees.md section 5): "Switch on three more digital employees". One state
   * update raises S2P-6121 to S2P-6124 through route() at the demo clock's time; the three read
   * as live everywhere because their cases are in the list (`isLive`), so Reset demo undoes it.
   */
  const handleSwitchOn = () => {
    const result = switchOnMoreDigitalEmployees({ cases, now: demoNow() });
    if (!result.ok) {
      setDemoToast(result.why);
      return;
    }
    // Access spec 14.1: live now, so each is enabled for Norvik by the signed-in Admin, or refused with the reason.
    const enabled = switchOnThroughEnablement({ setup, cases: result.cases, stops, versions: s2pWorkflowVersions }, currentUser, result.employees.map((e) => e.id), demoNow());
    if (!enabled.ok) {
      setDemoToast(enabled.why);
      return;
    }
    setSetup(enabled.result.setup);
    void appendLogs(enabled.result.logs);
    setCases(result.cases);
    const raised = result.cases.filter((c) => result.raisedIds.includes(c.id));
    const rows = raised.flatMap((c) =>
      activityLogEntries(c, c.addedActivity ?? [], `${clockTime(demoNow())}:00`, PEOPLE).map((row) => ({ ...row, at: demoNow(), caseId: c.id })),
    );
    void appendLogs(rows);
    setDemoToast(SWITCH_ON_TOAST);
  };

  /**
   * K7: one entry by the signed-in person. `timestamp` is a set-up step's own day ("Mon 1 Jun ·
   * 09:00"); otherwise the demo clock. `integrationEntry` marks connector, tool-access and
   * mapping entries (section 8 K7: the Platform engineer sees those).
   */
  const appendChangeLog = (params: {
    process: FlowId;
    department: LogEntry['department'];
    event: string;
    outcome?: LogEntry['outcome'];
    tab?: LogEntry['tab'];
    timestamp?: string;
    integrationEntry?: boolean;
    /** A digital employee or a scheduled job, when the entry is not the signed-in person's own action. */
    actor?: { name: string; type: 'Digital' | 'System'; role: string };
    /** K19: an entry about the new organisation's rehearsal (dry run, closing it at go-live). */
    rehearsal?: boolean;
  }) => {
    const at = (params.timestamp && isoFromDateLabel(params.timestamp, demoNow())) || demoNow();
    const entry: LogDraft = {
      id: `log-int-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tab: params.tab ?? 'Change history',
      at,
      flow: formatProcessLabel(params.process),
      process: params.process,
      department: params.department,
      // A digital employee or a scheduled job is never credited to the signed-in person.
      ...(params.actor
        ? { actor: params.actor.name, actorType: params.actor.type, actorRole: params.actor.role }
        : { actor: currentUser.name, actorType: 'Person' as const, actorPersonId: currentUser.id }),
      event: params.event,
      outcome: params.outcome ?? 'Completed',
      ...(params.integrationEntry ? { integrationEntry: true } : {}),
      ...(params.rehearsal ? { rehearsal: true } : {}),
    };
    void appendLogs([entry]);
  };

  const handleDisableConnector = (connectorId: string) => {
    const manageAccess = canUseControl(currentUser, 'manageIntegrations');
    if (!manageAccess.allowed) {
      setDemoToast(manageAccess.reason);
      return;
    }
    const target = connectors.find((c) => c.id === connectorId);
    setConnectors((prev) =>
      prev.map((c) => (c.id === connectorId ? { ...c, status: 'Disconnected' } : c))
    );
    if (target) {
      appendChangeLog({
        process: target.process,
        department: target.department,
        event: `Disabled system connector "${target.name}"`,
        outcome: 'Completed',
        integrationEntry: true,
      });
    }
  };

  const handleRegisterMcpServer = (server: McpServerRecord) => {
    const manageAccess = canUseControl(currentUser, 'manageIntegrations');
    if (!manageAccess.allowed) {
      setDemoToast(manageAccess.reason);
      return;
    }
    setMcpServers((prev) => [server, ...prev]);
    appendChangeLog({
      process: server.process,
      department: server.department,
      event: `Registered native connector "${server.name}" (${server.version}) as Proposed for review`,
      outcome: 'Completed',
      integrationEntry: true,
    });
  };

  /**
   * K9 (R11): a connector's lifecycle action (Approve, Send back, Disable, Deprecate) is a
   * proposal for the owner of the role the connector serves (section 8 K3); nothing changes
   * until it is approved (`applyApprovedConfigChange`).
   */
  const handleMcpLifecycleAction = (
    serverId: string,
    nextStatus: McpLifecycleStatus,
    actionLabel: string,
    reason: string
  ) => {
    const target = mcpServers.find((s) => s.id === serverId);
    if (!target) return;
    const employeeIds = Object.entries(accessMatrix)
      .filter(([, row]) => (row[serverId] ?? 'None') !== 'None')
      .map(([employeeId]) => employeeId);
    const proposed = proposeConfigChange(
      { kind: 'connector', serverId, serverName: target.name, currentStatus: target.status, nextStatus, actionLabel, reason, employeeIds },
      currentUser,
      cases,
      demoNow(),
      PEOPLE,
    );
    if (!proposed.ok) {
      setDemoToast(proposed.why);
      return;
    }
    setCases((prev) => [...prev, proposed.record]);
    void appendLogs([proposed.log]);
    setDemoToast(proposed.toast);
  };

  /** K9 (R11): a tool-access change is proposed for the owner of the role the digital employee runs under. */
  const handleUpdateAccessCell = (
    employeeId: string,
    serverId: string,
    nextLevel: AccessLevel,
    reason: string
  ) => {
    const emp = FLOWS['source-to-pay'].activeEmployees.find((e) => e.id === employeeId);
    const srv = mcpServers.find((s) => s.id === serverId);
    if (!emp || !srv) return;
    const proposed = proposeConfigChange(
      { kind: 'tool-access', employeeId, employeeName: emp.name, serverId, serverName: srv.name, level: nextLevel, reason },
      currentUser,
      cases,
      demoNow(),
      PEOPLE,
    );
    if (!proposed.ok) {
      setDemoToast(proposed.why);
      return;
    }
    setCases((prev) => [...prev, proposed.record]);
    void appendLogs([proposed.log]);
    setDemoToast(proposed.toast);
  };

  const handleDirectorySync = () => {
    // K14: the sync reads the saved connection and refuses until its test has passed.
    const why = syncRefusal(directoryConnection.state);
    if (why) {
      setDemoToast(why);
      return;
    }
    // K15: the sync finds the groups the saved group search names.
    const { next, log } = runDirectorySync(setup, directoryConnection.state.saved.entra.groupPrefix);
    setSetup(next);
    appendChangeLog({
      process: 'source-to-pay',
      department: 'Oversight',
      event: log.event,
      tab: 'Activity',
      timestamp: log.timestamp,
    });
  };

  const setupStatusOf = (stageId: SetupStageId) => setupStageStatus(setup, stageId);

  /** Applies a set-up action from a stage screen and writes its log line. */
  const applySetupStep = (step: SetupStep, baseCases?: OperationalCase[]) => {
    if (!step.ok) return;
    const logs = [step.log, ...(step.more ?? [])];
    // K19: the dry run's entry and the go-live closing entry are rehearsal entries (Rehearsal filter on Logs).
    const rehearsalLogs = new Set<unknown>();
    if (!setup.goLive.dryRunById && step.next.goLive.dryRunById) rehearsalLogs.add(step.log);
    // K8: a stopped digital employee raises no case and writes no row (the first cycle's finding).
    const stopped = FLOWS['source-to-pay'].activeEmployees.find(
      (e) => isEmployeeStopped(stops, e) && logs.some((l) => l.actor?.type === 'Digital' && l.actor.name === e.name),
    );
    if (stopped) {
      setDemoToast(`${stopped.name} is stopped, so it raises no case. Resume it on Governance first.`);
      return;
    }
    setSetup(step.next);
    setStops((prev) => liftResumedStops(step.next, prev)); // Access spec 14.2: a resume approved in set-up lifts the disable's stop.
    // Lead ruling (14.3 B): moving past the first month-end runs the first day's time limits (Kiran K6).
    if (setup.goLive.firstCycleRan && !setup.goLive.monthEndPassed && step.next.goLive.monthEndPassed) {
      passFirstDayTimeLimits(baseCases ?? cases);
    } else if (baseCases) {
      setCases(baseCases);
    }
    // K19 (Kiran 11.2): the dry run's proposals are the new organisation's rehearsal cases.
    if (!setup.goLive.dryRunById && step.next.goLive.dryRunById) {
      const rehearsal = dryRunRehearsalCases(step.next);
      setCases((prev) => [...prev.filter((c) => !rehearsal.some((r) => r.id === c.id)), ...rehearsal]);
    }
    // K19: go-live closes the rehearsal in one step, and the log says how many. Nothing is deleted.
    if (!setup.goLive.carriedOutById && step.next.goLive.carriedOutById) {
      const closing = closeRehearsal({ cases }, demoNow());
      setCases((prev) => closeRehearsal({ cases: prev }, demoNow()).state.cases);
      const closingLog = { event: closing.log.event, timestamp: step.log.timestamp };
      logs.push(closingLog);
      rehearsalLogs.add(closingLog);
    }
    // The first case after go-live becomes a case record, so it can be taken and opened on the case page.
    if (!setup.goLive.firstCycleRan && step.next.goLive.firstCycleRan) {
      const raised = firstDayCaseRecords(step.next);
      setCases((prev) => [...prev.filter((c) => !raised.some((r) => r.id === c.id)), ...raised]);
    }
    const claimer = step.next.goLive.firstCaseClaimedById;
    if (claimer && !setup.goLive.firstCaseClaimedById) {
      setCases((prev) => prev.map((c) => (c.id === FIRST_DAY_CASE.id ? withFirstDayClaim(c, claimer) : c)));
    }
    for (const log of logs) {
      // A set-up approval is a configuration change: it goes to Change history ([decide], K7 and Iris on Logs).
      appendChangeLog({ process: 'source-to-pay', department: 'Oversight', event: log.event, tab: rehearsalLogs.has(log) ? 'Activity' : setupLogTab(log.event), timestamp: log.timestamp, actor: log.actor, rehearsal: rehearsalLogs.has(log) });
      // R9: on the first day the clock follows the set-up date (the first month-end moves it to Tue 30 Jun).
      const at = log.timestamp ? isoFromDateLabel(log.timestamp, demoNow()) : undefined;
      if (at) setDemoNow(at);
    }
  };

  /** A person of this workspace as the access rules read them, with the roles set-up gave them. */
  const workspacePerson = (personId: string) => {
    const p = findPerson(personId);
    return p ? { ...p, borrowedAssignments: welcomeAssignments(setup, personId) } : null;
  };
  const writeLifecycleEvents = (events: Parameters<typeof lifecycleLogEntries>[0], next: OperationalCase[], kind: string) => {
    if (events.length === 0) return;
    const prefix = `log-${kind}-${Date.now()}`;
    writeLogs((prev) => [...lifecycleLogEntries(events, next, PEOPLE, (id) => getDigitalEmployeeProfile(id)?.name ?? id, prefix), ...prev]);
  };
  /**
   * Lead ruling (14.3 B): the clock moves past the first month-end. A first-day case still open
   * follows its time limit, as daily cases do: it moves to the role above, with a log line.
   */
  const passFirstDayTimeLimits = (base: OperationalCase[]) => {
    const moved = escalateFirstDay(setup, base, MONTH_END_PASSED_CLOCK, PEOPLE);
    // Rohan 14.1: two working days on, the invoices still waiting for a receipt go to the Receiving clerk role.
    const receipts = waitingReceiptRequestCase(setup, moved.cases, MONTH_END_PASSED_CLOCK);
    setCases(receipts ? [...moved.cases, receipts] : moved.cases);
    writeLifecycleEvents(moved.events, moved.cases, 'first-day-limit');
  };
  /**
   * Lead ruling (14.3 B): before the tour moves the clock to month-end, the AP lead and the
   * Controller (whoever holds the roles here) decide the first day's five cases, on 15 and 16 June.
   */
  const decideFirstDayInTour = (): OperationalCase[] => {
    const decided = decideFirstDayForTour(setup, cases, workspacePerson, PEOPLE);
    writeLifecycleEvents(decided.events, decided.cases, 'first-day-tour');
    return decided.cases;
  };

  /**
   * EO-04 Demo control "Jump to the first review": 30 days after go-live, each working digital
   * employee's first review is raised as an agent-assignment case in the role owner's Inbox.
   */
  const handleJumpToFirstReview = () => {
    // The review lands in the console's own Inbox, on its own clock: leave the first day first.
    setFirstDayClock(false);
    const raised = raiseFirstReviews(setup, cases, demoNow());
    if ('ok' in raised) {
      setDemoToast(raised.reason);
      return;
    }
    setSetup({ ...raised.next, goLive: { ...raised.next.goLive, firstDayShown: false } });
    // Lead ruling (14.3 B): by hand nothing is decided for anyone; open first-day cases follow their time limits.
    const base = setup.goLive.firstCycleRan && !setup.goLive.monthEndPassed ? escalateFirstDay(setup, cases, MONTH_END_PASSED_CLOCK, PEOPLE) : { cases, events: [] };
    writeLifecycleEvents(base.events, base.cases, 'first-day-limit');
    const receipts = setup.goLive.firstCycleRan ? waitingReceiptRequestCase(setup, [...base.cases, ...raised.records], demoNow()) : null;
    setCases([...base.cases, ...raised.records, ...(receipts ? [receipts] : [])]);
    for (const log of raised.logs) {
      appendChangeLog({ process: 'source-to-pay', department: 'Oversight', event: log.event, tab: 'Activity', timestamp: log.timestamp, actor: log.actor });
    }
    setDemoToast(`First review raised: ${raised.records.map((r) => r.id).join(', ')}`);
  };

  /** "Take this case" on S2P-0001, from the first-day Inbox or the case page: one claim, written once, at the first day's time. */
  const takeFirstDayCase = () => {
    const step = claimFirstCase(setup, currentUser.id);
    if (!step.ok) {
      setDemoToast(step.reason);
      return;
    }
    applySetupStep(step);
  };

  /** UI-14: what the set-up screen opens on during the onboarding tour's current step. */
  const setupTourView = (() => {
    if (!tourOpen || activeTourId !== 'new-organisation') return null;
    const step = activeTourTrack.steps[tourStepIndex];
    if (step?.inbox?.fallback && tourUsesFallback(step)) return step.inbox.fallback.setupView ?? null;
    return step?.setupView ?? null;
  })();

  const renderSetupPage = () => {
    // OP-01: in the live sample, Organisation is a working page, never the empty set-up.
    if (!setup.running) {
      return (
        <LiveOrganisationPage
          organisationName={SETUP_ORGANISATION_NAME}
          otherWorkspaceLabel={otherWorkspaceLink('sample')}
          onGoToOtherWorkspace={() => askStartSetup('setup')}
        />
      );
    }
    if (joiningEmployeeId) {
      return (
        <DigitalEmployeeJoiningPage
          setup={setup}
          personId={currentUser.id}
          employeeId={joiningEmployeeId}
          statusOf={setupStatusOf}
          onStep={applySetupStep}
          onOpenStage={openSetupStage}
          onOpenCase={openCasePage}
        />
      );
    }
    if (setupCaseId) {
      return (
        <SetupCasePage
          key={`${setupCaseId}-${currentUser.id}`}
          setup={setup}
          personId={currentUser.id}
          caseId={setupCaseId}
          logCheck={goLiveLogCheck}
          statusOf={setupStatusOf}
          onStep={applySetupStep}
          onUpdate={setSetup}
          onOpenStage={openSetupStage}
          onBackToInbox={() => navigate('inbox')}
          rehearsalCount={openRehearsalCount(cases)}
        />
      );
    }
    const stage = setupStageId ? findSetupStage(setupStageId) : undefined;
    if (!stage) {
      return (
        <>
          <SetupStartPage
            setup={setup}
            personId={currentUser.id}
            statusOf={setupStatusOf}
            onOpenStage={openSetupStage}
            actionLabelOf={(s) => setupStageActionLabel(setup, s)}
          />
          {/* K19: Organisation's last line names the other workspace. */}
          <p className="mt-5 text-[14px]">
            <button type="button" onClick={handleReturnToLive} className="font-semibold hover:underline underline-offset-4 cursor-pointer" style={{ color: 'var(--wc-primary)' }}>
              {otherWorkspaceLink('new-org')}
            </button>
          </p>
        </>
      );
    }
    if (stage.id === 'directory' && setupStatusOf('directory') !== 'locked') {
      return (
        <SetupDirectoryPage
          setup={setup}
          statusOf={setupStatusOf}
          connection={directoryConnection}
          onChoosePath={(path) => {
            directoryConnection.apply(choosePath(directoryConnection.state, path));
            // Switching path clears what the stage received: the sync starts again.
            setSetup((prev) => ({
              ...prev,
              directory: { source: path === 'entra' ? 'directory-groups' : 'iam-roles', connectionTest: 'not-run', syncCount: 0, groupPrefix: '' },
              iam: null,
            }));
          }}
          onCompleteIam={() => {
            if (setupStatusOf('directory') === 'current') {
              const step = completeIamDirectoryStage(setup, directoryConnection.state);
              if (!step.ok) {
                setDemoToast(step.reason);
                return;
              }
              applySetupStep(step);
            }
            openSetupStage('roles-and-scope');
          }}
          onSyncNow={handleDirectorySync}
          onMapRoles={() => {
            if (setupStatusOf('directory') === 'current') applySetupStep(completeDirectoryStage(setup));
            openSetupStage('roles-and-scope');
          }}
        />
      );
    }
    if (setupStatusOf(stage.id) !== 'locked') {
      const stageProps = { setup, personId: currentUser.id, statusOf: setupStatusOf, onStep: applySetupStep, onOpenStage: openSetupStage };
      if (stage.id === 'roles-and-scope') return <SetupRolesPage {...stageProps} onUpdate={setSetup} />;
      if (stage.id === 'systems') return <SetupSystemsPage {...stageProps} />;
      if (stage.id === 'data-in-step') return <SetupDataPage {...stageProps} />;
      if (stage.id === 'process-and-policy') return <SetupPolicyPage {...stageProps} />;
      if (stage.id === 'people') return <SetupPeoplePage {...stageProps} onUpdate={setSetup} tourView={setupTourView} />;
      if (stage.id === 'digital-employees') return <SetupDigitalEmployeesPage {...stageProps} tourView={setupTourView} />;
      if (stage.id === 'go-live') return <SetupGoLivePage {...stageProps} logCheck={goLiveLogCheck} rehearsalClosed={rehearsalOnly(cases).filter((c) => c.closedOutcome !== undefined).length} onOpenFirstDay={() => { setSetup(showFirstDay); navigate('inbox'); }} />;
    }
    return (
      <SetupLockedStagePage
        stage={stage}
        setup={setup}
        statusOf={setupStatusOf}
        onBackToStart={() => navigate('setup')}
      />
    );
  };

  const decisionsForUser = useMemo(
    () =>
      getDecisionsForUser({
        currentUser,
        cycleRan,
        cases: viewCases,
      }),
    [cycleRan, viewCases, currentUser]
  );
  // Access spec section 10, R14: the badge counts decisions and requests; information never counts.
  const inboxCount = useMemo(() => inboxBadgeFor(currentUser, viewCases, lifecycle.now), [currentUser, viewCases, lifecycle.now]);
  // QA PR17 tessa5 item 1: after a new organisation's go-live, one selector gives the badge, the headline and the list.
  const firstDayInbox = useMemo(
    () => (firstDayOn ? firstDayInboxFor(setup, caseUser, viewCases, lifecycle.now, goLiveLogCheck) : null),
    [firstDayOn, setup, caseUser, viewCases, lifecycle.now, goLiveLogCheck],
  );
  const waitingCount = firstDayInbox ? firstDayInbox.count : inboxWaitingCount(setup, currentUser.id, goLiveLogCheck, inboxCount, dayZero);
  // A tour caption that states a count reads it from the cases on screen (TourStep.liveText).
  // The set-up tour's closing card names what is still waiting, and for whom (each in that person's Inbox).
  // A step that decides every item of a kind (`inbox.all`) shows where it stands, so each Next visibly moves the card on.
  const allStep = tourOpen ? activeTourTrack.steps[tourStepIndex] : undefined;
  const allOpen = allStep?.inbox?.all ? setupInboxFor(setup, currentUser.id, goLiveLogCheck).filter((i) => i.kind === allStep.inbox?.kind).sort((a, b) => Number(b.id === setupCaseId) - Number(a.id === setupCaseId)) : [];
  const [allStart, setAllStart] = useState({ key: '', total: 0 });
  const allKey = allStep?.inbox?.all ? `${activeTourTrack.id}:${tourStepIndex}` : '';
  if (allStart.key !== allKey || allOpen.length > allStart.total) setAllStart({ key: allKey, total: allOpen.length });
  const allProgress = allStep?.inbox?.all ? tourAllProgressText(setup, currentUser.id, allStep.inbox.kind, allOpen, allStart.total) : null;
  const tourTrackShown = useMemo(() => {
    const steps = activeTourTrack.steps
      .map((st, i) => {
        // QA item 2: a step whose default the presenter's earlier choice rules out says what the tour does instead.
        const adapted = activeTourTrack.id === 'new-organisation' ? setupTourAdaptedBody(setup, st.action, st.body) : null;
        // QA 4, items 1 and 4: the open step's text from its frozen plan, the same actor the footer names.
        const plan = activeTourTrack.id === 'new-organisation' && i === tourStepIndex && st.personaId ? tourPlanAt(i) : null;
        if (plan) return { ...st, body: setupTourCardBody(setup, st, plan) };
        return adapted ? { ...st, body: adapted } : st;
      })
      .map((st, i) => (st.liveText ? { ...st, ...st.liveText(viewCases) } : i === tourStepIndex && allProgress ? { ...st, body: `${st.body} ${allProgress}${allProgress.endsWith("?") ? "" : "."}` } : st));
    const stillWaiting =
      activeTourTrack.id === 'new-organisation'
        ? openSetupInboxItems(setup, goLiveLogCheck).filter((i) => i.inboxKind !== 'information')
        : [];
    const completionBody =
      stillWaiting.length > 0
        ? `${activeTourTrack.completionBody} Still waiting: ${stillWaiting.map((i) => `${i.deciderIds.length > 0 ? `in ${setupItemWith(i)}'s Inbox` : `with ${setupItemWith(i)}`}, ${i.question.replace(/^./, (c) => c.toLowerCase()).replace(/[?.]$/, '')}`).join('; ')}.`
        : activeTourTrack.completionBody;
    return { ...activeTourTrack, steps, completionBody };
  }, [activeTourTrack, viewCases, lifecycle.now, setup, goLiveLogCheck, tourStepIndex, allProgress]);

  // Set-up cases on the Cases page: the same selector as the set-up Inbox, plus the decided ones.
  const setupCaseRows = useMemo(() => setupCasesFor(setup, currentUser.id, goLiveLogCheck), [setup, currentUser.id, goLiveLogCheck]);
  // K19 (QA D): on the first day the first-day case is listed on Cases beside the set-up cases, for
  // those who may see it (its record is kept off the sample's lists with `listed: false`).
  const casesPageCases = useMemo(() => {
    if (!firstDayOn) return viewCases;
    const firstDayIds = new Set(firstDayCaseRecords(setup).map((c) => c.id));
    return viewCases.map((c) => (firstDayIds.has(c.id) ? { ...c, listed: true } : c));
  }, [firstDayOn, viewCases, setup]);
  const openCaseFromCases = (caseId: string) => (isSetupCaseId(setup, caseId, goLiveLogCheck) ? openSetupCase(caseId) : openCasePage(caseId));

  const needsAPersonCaseCount = useMemo(
    () => countNeedsAPerson(listedCases(casesVisibleTo(currentUser, viewCases, 'source-to-pay')), 'source-to-pay'),
    [viewCases, currentUser]
  );

  // Kiran 12: incidents belong to a workspace: counted from its own agent-incident cases.
  const supervisorIncidentCount = SUPERVISOR_INCIDENTS.filter(
    (incident) => incident.process === 'source-to-pay' && viewCases.some((c) => c.id === incident.caseId)
  ).length;

  const activeTourTargetId = tourOpen
    ? activeTourTrack.steps[tourStepIndex]?.targetId
    : undefined;

  /**
   * The page-level guard: in a new organisation, before go-live, a daily page shows only what
   * set-up has created (its Inbox items, its log), with the stage that fills the page.
   */
  const renderDayZeroPage = () => {
    if (firstDayOn && currentRoute === 'logs') {
      return (
        <LogsPage
          viewer={currentUser}
          entries={dayZeroLogEntries(ledger, new Set(LOG_ENTRIES_BASE.map((e) => e.id)))}
          rehearsalFilter={rehearsalShown}
          cases={rehearsalShown ? [...viewCases, ...rehearsalOnly(cases)] : viewCases}
          onVerifyChain={verifyLogChain}
          tourTargetId={activeTourTargetId}
        />
      );
    }
    if (firstDayOn && isFirstDayViewPage(currentRoute)) {
      return <FirstDayPage view={firstDayView(currentRoute, setup, currentUser.id, cases, viewCases)} onOpenCase={openCasePage} onOpenInbox={() => navigate('inbox')} />;
    }
    if (!dayZero || !isDayZeroPage(currentRoute)) return null;
    if (currentRoute === 's2p-cases' && !openCaseId && setupCaseRows.length > 0) {
      return (
        <CasesPage
          flowId="source-to-pay"
          currentUser={currentUser}
          cases={[]}
          setupCases={setupCaseRows}
          tourTargetId={activeTourTargetId}
          onOpenCase={openCaseFromCases}
        />
      );
    }
    if (currentRoute === 'logs') {
      return (
        <LogsPage
          viewer={currentUser}
          entries={dayZeroLogEntries(ledger, new Set(LOG_ENTRIES_BASE.map((e) => e.id)))}
          cases={[]}
          onVerifyChain={verifyLogChain}
          tourTargetId={activeTourTargetId}
        />
      );
    }
    const view = dayZeroView(currentRoute, setup, currentUser.id);
    const inboxSection =
      currentRoute === 'inbox' ? (
        <SetupInbox
          setup={setup}
          personId={currentUser.id}
          items={setupInboxFor(setup, currentUser.id, goLiveLogCheck)}
          information={setupInformationFor(setup, currentUser.id, goLiveLogCheck)}
          onOpenCase={openSetupCase}
        />
      ) : null;
    return (
      <DayZeroPage view={view} onOpenOrganisation={() => navigate('setup')}>
        {inboxSection}
      </DayZeroPage>
    );
  };

  // Access spec section 14: "Enabled for Norvik" on roster cards and profiles; one state update per action.
  const enablement = enablementControl({ setup, cases, stops, versions: s2pWorkflowVersions }, currentUser, demoNow, (r) => { setSetup(r.setup); setCases(r.cases); setStops(r.stops); void appendLogs(r.logs); setDemoToast(r.toast); });
  const renderPage = () => {
    const dayZeroPage = renderDayZeroPage();
    if (dayZeroPage) return dayZeroPage;
    switch (currentRoute) {
      case 'home':
        return (
          <HomePage
            currentUser={currentUser}
            businessDay={businessDay}
            cycleRan={cycleRan}
            emergencyStop={workforceStopped}
            cases={viewCases}
            tourTargetId={activeTourTargetId}
            onRunCycle={handleRunCycle}
            onNavigate={navigate}
            onOpenCase={openCasePage}
            onOpenEmployeeProfile={openEmployeeProfile}
            notRunningEmployees={employeeRunStates(setup, catalogueEmployeeIds())}
          />
        );
      case 'inbox':
        // IN-01: one Inbox. Set-up items and daily items together, during set-up, after go-live and in the daily story.
        const setupItems = setupInboxFor(setup, currentUser.id, goLiveLogCheck);
        const setupInformation = setupInformationFor(setup, currentUser.id, goLiveLogCheck);
        const setupSection =
          setupInProgress(setup) || setupItems.length > 0 || setupInformation.length > 0 ? (
            <SetupInbox setup={setup} personId={currentUser.id} items={setupItems} information={setupInformation} onOpenCase={openSetupCase} />
          ) : null;
        if (firstDayOn) {
          // Only a confirmed person (an account in set-up) is suggested.
          const auditor = findPerson(setupRoleHolderIds(setup, GO_LIVE_OBSERVER_ROLE_ID).find((id) => (setupSignInIds(setup) ?? []).includes(id)));
          return (
            <>
            <FirstDayInbox
              setup={setup}
              personId={currentUser.id}
              decisionIds={(firstDayInbox?.firstDay ?? []).map((c) => c.id)}
              records={firstDayInbox?.firstDay ?? []}
              claimableIds={(firstDayInbox?.firstDay ?? [])
                .filter((c) => (c.id === FIRST_DAY_CASE.id ? claimFirstCaseRefusal(setup, currentUser.id) === null : can(currentUser, 'case.claim', caseResource(c)).allowed))
                .map((c) => c.id)}
              waitingCount={waitingCount}
              decidedIds={cases.filter((c) => c.status !== 'Needs a person').map((c) => c.id)}
              allRecords={cases}
              sinceGoLive={sinceGoLiveCases(setup, viewCases)}
              otherDecisions={[
                ...(firstDayInbox?.otherDecisions ?? []).map((c) => ({ id: c.id, opens: c.id, title: c.title, raised: raisedLine(c) })),
                ...(firstDayInbox?.requests ?? []).flatMap((r) => (r.caseId ? [{ id: r.id, opens: r.caseId, title: r.text, raised: requestSentLine(r) }] : [])),
              ]}
              onTakeCase={(id) => {
                if (id !== FIRST_DAY_CASE.id) return takeCase(id);
                takeFirstDayCase();
                openCasePage(id);
              }}
              onOpenCase={openCasePage}
              onSwitchToAuditor={auditor && auditor.id !== currentUser.id ? () => { setCurrentUser(auditor); navigate('logs'); } : null}
            />
            {setupSection && <div className="mt-5">{setupSection}</div>}
            </>
          );
        }
        return (
          <InboxPage
            currentUser={currentUser}
            cycleRan={cycleRan}
            cases={viewCases}
            tourTargetId={activeTourTargetId}
            onNavigate={navigate}
            onOpenCase={openCasePage}
            onTakeCase={takeCase}
            onCompleteRequest={(caseId, requestId, outcome, reason) =>
              lifecycle.completeRequest(caseId, requestId, currentUser, outcome, reason)
            }
            setupSection={setupSection}
            setupCount={setupItems.length}
            setupAccessLine={setupPersonLine(setup, currentUser.id)}
            onOpenEmployeeProfile={openEmployeeProfile}
          />
        );
      case 'ask':
        return (
          <AskPage
            key={currentUser.id}
            tourQuestion={tourOpen ? activeTourTrack.steps[tourStepIndex]?.askQuestion : undefined}
            currentUser={currentUser}
            cases={cases}
            llmMode={llmMode}
            tourTargetId={activeTourTargetId}
            onOpenEmployeeProfile={openEmployeeProfile}
            onNavigate={navigate}
          />
        );
      case 's2p-flow':
        return (
          <SourceToPayFlowPage
            currentUser={currentUser}
            cycleRan={cycleRan}
            emergencyStop={workforceStopped}
            workflows={currentS2PWorkflows}
            workflowVersions={s2pWorkflowVersions}
            tourTargetId={activeTourTargetId}
            onRunCycle={handleRunCycle}
            onSaveStageWorkflow={handleSaveS2PStageWorkflow}
            onNavigate={navigate}
            onOpenEmployeeProfile={openEmployeeProfile}
            cases={cases}
            onOpenCase={openCasePage}
            workspaceId={activeWorkspaceId}
            setup={setup}
            connectedSystems={connectors}
            onAskToEnable={mayAskToEnable(setup, currentUser.id) ? (id) => { const why = enablement.onAskToEnable(id); if (why) setDemoToast(why); } : undefined}
          />
        );
      case 's2p-cases':
        return openCaseId ? (
          <CasePage
            caseId={openCaseId}
            cases={withHistoryCase(viewCases.some((c) => c.id === openCaseId) ? viewCases : cases, openCaseId)}
            currentUser={caseUser}
            now={lifecycle.now}
            pending={caseDecisions.pending}
            onDecide={startCaseDecision}
            onUndo={caseDecisions.undo}
            onTakeCase={(id) => (id === FIRST_DAY_CASE.id ? takeFirstDayCase() : lifecycle.take(id, caseUser))}
            onReleaseCase={(id) => {
              // QA: one claim state for the first day's case; the set-up claim follows the case page.
              if (lifecycle.release(id, caseUser) && id === FIRST_DAY_CASE.id) {
                setSetup((prev) => ({ ...prev, goLive: { ...prev.goLive, firstCaseClaimedById: null } }));
              }
            }}
            onTakeOverCase={(id, reason) => lifecycle.takeOver(id, caseUser, reason)}
            onOpenCase={openCasePage}
            onBackToCases={() => navigate('s2p-cases')}
            decisionPrefill={tourPrefill}
            auditLog={ledger}
            holderIdsOf={setup.running ? (roleId) => setupRoleHolderIds(setup, roleId) : undefined}
          />
        ) : (
          <CasesPage
            flowId="source-to-pay"
            currentUser={caseUser}
            cases={casesPageCases}
            setupCases={setupCaseRows}
            tourTargetId={activeTourTargetId}
            onOpenCase={openCaseFromCases}
            rehearsalCases={rehearsalShown ? rehearsalOnly(cases) : null}
          />
        );
      case 's2p-employees':
        return (
          <DigitalEmployeesPage
            flowId="source-to-pay"
            cycleRan={cycleRan}
            emergencyStop={workforceStopped}
            stoppedEmployeeIds={stops.employees}
            tourTargetId={activeTourTargetId}
            cases={cases}
            onOpenEmployeeProfile={openEmployeeProfile}
            enablement={enablement}
          />
        );
      case 's2p-brief':
        return (
          <BriefPage
            flowId="source-to-pay"
            businessDay={businessDay}
            cycleRan={cycleRan}
            tourTargetId={activeTourTargetId}
          />
        );
      case 's2p-ask':
        return (
          <AskPage
            currentUser={currentUser}
            cases={cases}
            llmMode={llmMode}
            tourTargetId={activeTourTargetId}
            onOpenEmployeeProfile={openEmployeeProfile}
            onNavigate={navigate}
          />
        );
      case 'supervisor':
        return (
          <SupervisorPage
            cycleRan={cycleRan}
            emergencyStop={workforceStopped}
            proposalDecisions={proposalDecisions}
            tourTargetId={activeTourTargetId}
            onOpenEmployeeProfile={openEmployeeProfile}
            cases={viewCases}
            onOpenCase={openCasePage}
          />
        );
      case 'directory':
        return (
          <PeopleAccessPage
            viewer={currentUser}
            access={peopleAccess}
            initialPersonId={selectedDirectoryPersonId}
            onClearInitialPersonId={() => setSelectedDirectoryPersonId(null)}
            onOpenEmployeeProfile={openEmployeeProfile}
            cases={cases}
            onOpenCase={openCasePage}
            setup={setup.running ? setup : null}
          />
        );
      case 'governance':
        return (
          <GovernancePage
            currentUser={currentUser}
            stops={stops}
            onStopControl={handleStopControl}
            cases={cases}
            onOpenCase={openCasePage}
            canAccessIntegrations={canOpenRoute(currentUser, 'integrations').allowed}
            onOpenIntegrationsAccess={() => {
              setIntegrationsTab('access');
              navigate('integrations');
            }}
            tourTargetId={activeTourTargetId}
          />
        );
      case 'integrations':
        return (
          <IntegrationsPage
            currentUser={currentUser}
            initialTab={integrationsTab}
            dataSource={dataSource}
            tourTargetId={activeTourTargetId}
            connectors={connectors}
            seededSystemsConnected={activeWorkspaceId === 'sample'}
            assignedEmployeeIds={activeWorkspaceId === 'sample' ? undefined : setupAssignedEmployeeIds(setup)}
            connectAnother={activeWorkspaceId !== 'sample' && setup.running && setup.systems.sentIds ? <SystemsLeftOut setup={setup} personId={currentUser.id} onStep={applySetupStep} placement="integrations" /> : undefined}
            key={activeWorkspaceId}
            savedTestResults={wsConnectors.tests}
            onSaveTestResult={(id, result) => setWsConnectors((w) => ({ ...w, tests: { ...w.tests, [id]: result } }))}
            mcpServers={mcpServers}
            accessMatrix={activeWorkspaceId === 'sample' ? accessMatrix : { ...setupAccessMatrix(setup), ...accessMatrix }}
            toolCalls={toolCalls}
            onDisableConnector={handleDisableConnector}
            onRegisterMcpServer={handleRegisterMcpServer}
            onMcpLifecycleAction={handleMcpLifecycleAction}
            openConnectorProposals={Object.fromEntries(
              mcpServers.flatMap((srv) => {
                const open = openConnectorProposal(cases, srv.id);
                return open ? [[srv.id, `${open.id} is waiting for the ${open.decidingRoleId ? ROLES_BY_ID[open.decidingRoleId].name : 'approver'} to approve it. Nothing changes until then.`]] : [];
              })
            )}
            onUpdateAccessCell={handleUpdateAccessCell}
            onNavigate={navigate}
            onOpenEmployeeProfile={openEmployeeProfile}
          />
        );
      case 's2p-workflows':
        return (
          <WorkflowsPage
            currentUser={currentUser}
            changes={configChanges}
            approvedAgentIds={approvedAgentIds}
            onProposeAgent={handleProposeAgent}
            tourTargetId={activeTourTargetId}
            onNavigate={navigate}
            onOpenEmployeeProfile={openEmployeeProfile}
          />
        );
      case 'supply-chain':
        return <SupplyChainPage processId={supplyChainProcessId} onOpenProcess={openSupplyChainProcess} />;
      case 's2p-live':
        return <LivePage currentUserName={currentUser.name} />;
      case 'value':
        return <ValuePage cases={cases} />;
      case 'trust':
        return <TrustPage />;
      case 'change-requests':
        return (
          <ChangeRequestsPage
            tourTargetId={activeTourTargetId}
            currentUser={currentUser}
            changes={configChanges}
            onDecide={handleDecideChange}
          />
        );
      case 'logs':
        return (
          <LogsPage
            viewer={currentUser}
            entries={ledger}
            rehearsalFilter={rehearsalShown}
            cases={cases}
            onVerifyChain={verifyLogChain}
            tourTargetId={activeTourTargetId}
          />
        );
      case 'setup':
        return renderSetupPage();
      case 'people-changes':
        return (
          <PeopleChangesPage
            rows={peopleChangeRows}
            checks={whatThisLeavesOpen(peopleAccess.state.assignments, stops)}
            lastSyncLabel={peopleChangeRows.length ? dayAndTime(peopleChangeRows[peopleChangeRows.length - 1].at) : null}
            nameOf={(id) => findPerson(id)?.name ?? id}
            isOpen={(id) => cases.some((c) => c.id === id && c.status === 'Needs a person')}
            onOpenCase={openCasePage}
            onOpenPeopleAccess={() => navigate('directory')}
          />
        );
      case 'welcome':
        return (
          <WelcomePage
            key={currentUser.id}
            setup={setup}
            currentUser={currentUser}
            waitingCount={waitingCount}
            eyebrow={welcomeFirst ? `${setupDayLabel(setup)} · Your first day in the console` : 'My role'}
            onOpenInbox={() => navigate('inbox')}
            onGoHome={() => navigate('home')}
            onTakeCaseTour={() => handleSelectTour('source-to-pay')}
            onOpenDigitalEmployee={(id, joining) => (joining ? openJoiningRecord(id) : openEmployeeProfile(id))}
            onAskChange={handleAskRoleChange}
          />
        );
      case 'employee-profile':
        return (
          <EmployeeProfilePage
            employeeId={selectedEmployeeId}
            onBack={() => navigate(previousRoute)}
            onOpenPerson={openDirectoryPerson}
            joining={profileJoining(selectedEmployeeId)}
            live={isLive(selectedEmployeeId, cases)}
            enablement={enablement}
          />
        );
    }
  };

  // K13, SU-01: during set-up Switch person offers only the people with an account, and the pane shows the stage.
  const signInIds = setupSignInIds(setup);
  // EO-05: a person who left at a sync is gone from Switch person.
  const switchablePeople = signInIds
    ? signInIds.flatMap((id) => findPerson(id) ?? [])
    : leftPersonIds.length
      ? PEOPLE.filter((p) => !leftPersonIds.includes(p.id))
      : null;

  // EO-04, EO-05: the onboarding Demo controls (mounted in Demo controls as <OnboardingDemoControls />).
  const onboardingDemoControls: OnboardingDemoControl[] = [
    {
      id: 'first-review',
      label: 'Jump to the first review',
      help: "30 days after go-live: each working digital employee's first review arrives in the Inbox of the owner of its role.",
      why: firstReviewRefusal(setup),
      run: handleJumpToFirstReview,
    },
    ...(
      [
        { id: 'join', label: 'A person joins a kept group', help: 'The directory adds a person to a kept group. The sync gives no access: the owner of the role gets a case.', refusal: joinRefusal, change: personJoins },
        { id: 'leave', label: 'A person leaves', help: 'An account is disabled. Access ends at the sync; claimed cases go back to the role queue. With no holder left, the digital employee under the role pauses.', refusal: leaveRefusal, change: personLeaves },
        { id: 'move', label: "A person's category changes", help: 'A purchasing category changes. The narrowing applies at the sync; the widening waits for the owner of the role.', refusal: moveRefusal, change: categoryChanges },
      ] as const
    ).map((c) => ({
      id: c.id,
      label: c.label,
      help: c.help,
      why: setupInProgress(setup) ? 'After go-live: during set-up people join through stage 6.' : c.refusal(peopleChangeContext()),
      run: () => runPeopleChange(c.change),
    })),
  ];

  const toastView = (text: string, place: string) => (
    <div
      role="status"
      aria-live="polite"
      className={`${place} px-4 py-2.5 text-[13px] font-medium wc-card flex items-center gap-2`}
      style={{ backgroundColor: 'var(--wc-navy)', color: 'var(--wc-card)', boxShadow: 'var(--wc-shadow-drawer)' }}
    >
      <span className="wc-dot wc-dot-sage" />
      <span>{text}</span>
    </div>
  );

  return (
    <OnboardingDemoContext.Provider value={onboardingDemoControls}>
      <Shell
        currentRoute={currentRoute}
        setupStageId={setupStageId}
        caseCrumb={currentRoute === 's2p-cases' ? openCaseId : null}
        onNavigate={navigate}
        currentUser={currentUser}
        businessDay={businessDay}
        // IN-01: one Inbox, so one badge: set-up items and daily items, on every screen. Cases and Supervisor show real counts too.
        inboxCount={waitingCount}
        caseCount={(dayZero ? 0 : needsAPersonCaseCount) + setupCaseRows.filter((c) => c.status === 'Needs a person').length}
        supervisorCount={dayZero || firstDayOn ? 0 : supervisorIncidentCount}
        changesWaitingCount={dayZero ? 0 : changesWaitingCount}
        emergencyStop={workforceStopped}
        tourTracks={TOUR_TRACKS}
        tourMenuOpen={tourMenuOpen}
        onToggleTourMenu={() => setTourMenuOpen((prev) => !prev)}
        onCloseTourMenu={() => setTourMenuOpen(false)}
        onSelectTour={handleSelectTour}
        onOpenDemoControls={() => setDemoDrawerOpen(true)}
        onSwitchPerson={handleSelectUser}
        organisationChip={setupInProgress(setup) ? `Stage ${setup.stage + 1}` : null}
        orgStateChip={
          <OrgStateChip
            label={workspacePillLabel(activeWorkspaceId, { stage: setup.stage, live: Boolean(setup.goLive.carriedOutById), stages: SETUP_STAGES.length })}
            tone={activeWorkspaceId}
            rows={workspaceMenuRows(activeWorkspaceId, newOrganisationExists(wsStore)).map((row) => ({
              ...row,
              onSelect: row.id === 'sample' ? handleReturnToLive : newOrganisationExists(wsStore) ? handleStartSetup : null,
            }))}
            extra={newOrganisationExists(wsStore) ? null : { label: START_NEW_ORGANISATION, onSelect: () => askStartSetup('setup') }}
          />
        }
        dataPill={activeWorkspaceId === 'sample' ? 'Sample data' : null}
        topStrip={
          <>
          {/* QA: the toast takes its own line under the top bar, so it covers no content or control. */}
          {/* QA PR16 2e: with Demo controls open too, the toast keeps its own line, so it covers no content. */}
          {demoToast && !tourOpen ? toastView(demoToast, 'mb-3 w-fit max-w-full') : null}
          {caseDecisions.pending && !tourOpen && !(currentRoute === 's2p-cases' && openCaseId === caseDecisions.pending.caseId) ? (
            <PendingDecisionStrip pending={caseDecisions.pending} onUndo={caseDecisions.undo} />
          ) : null}
          {firstOpenStrip && activeWorkspaceId === 'sample' ? (
            <FirstOpenStrip
              onTakeTour={() => {
                dismissFirstOpenStrip();
                setTourMenuOpen(true);
              }}
              onSetUpFromEmpty={() => {
                dismissFirstOpenStrip();
                askStartSetup('setup');
              }}
              onSwitchPerson={() => {
                dismissFirstOpenStrip();
                document.querySelector<HTMLButtonElement>('[data-tour="tour-switch-person"]')?.click();
              }}
              onDismiss={dismissFirstOpenStrip}
            />
          ) : null}
          </>
        }
        switchablePeople={switchablePeople}
        setupPersonLine={(person) => setupPersonLine(setup, person.id)}
      >
        <SetupCaseOpener.Provider value={openSetupCase}><EnablementModeContext.Provider value={setup}>{renderPage()}</EnablementModeContext.Provider></SetupCaseOpener.Provider>
      </Shell>

      <DemoDrawer
        open={demoDrawerOpen}
        onClose={() => setDemoDrawerOpen(false)}
        businessDay={businessDay}
        cycleRan={cycleRan}
        llmMode={llmMode}
        dataSource={dataSource}
        onGoToDay2={handleGoToDay2}
        onRunCycle={handleRunCycle}
        onSetLlmMode={setLlmMode}
        onSetDataSource={setDataSource}
        onResetWorkspace={() => setResetPromptOpen(true)}
        workspace={activeWorkspaceId}
        evidence={evidence}
        onEvidenceReceived={() => handleEvidenceReceived(evidence.caseId, evidence.at)}
        switchedOn={isSwitchedOn(cases)}
        onSwitchOn={handleSwitchOn}
        clockLabel={dayAndTime(lifecycle.now)}
        onMoveTimeForward={() => {
          // The first day's cases run on the first day's clock: the daily story's clock leaves them as they are.
          const firstDayIds = firstDayOn ? null : new Set(firstDayCaseRecords(setup).map((c) => c.id));
          lifecycle.moveTimeForward(24, firstDayIds ? (c) => firstDayIds.has(c.id) : undefined);
        }}
      />

      <TourOverlay
        open={tourOpen}
        track={tourTrackShown}
        stepIndex={tourStepIndex}
        onStepChange={handleTourStepChange}
        working={tourOpen ? tourWorking : null}
        // QA: during a tour the toast is a line on the tour card, so it covers nothing and never moves the highlight.
        notice={tourAwayNotice ?? (demoToast && !demoDrawerOpen ? demoToast : null)}
        resolveTarget={resolveTourTarget}
        onPickAnotherTour={handlePickAnotherTour}
        onClose={handleCloseTour}
        // Iris, 8 Dec (tours and Logs): the CFO tour's closing card offers Back to Home and Take another tour.
        onBackToHome={handleTourBackToHome}
        completionAction={
          activeTourId === 'new-organisation' && setup.running && !setup.goLive.carriedOutById
            ? { label: 'Open Readiness and go-live', onSelect: () => { setTourOpen(false); openSetupStage('go-live'); } }
            : undefined
        }
      />

      {setupTourPromptOpen && (
        <SetupTourResetPrompt
          continueStage={newOrgTrack ? (() => { const c = setupTourStartChoice(setup, newOrgTrack, goLiveLogCheck); return c.kind === 'ask' ? c.continueStage : null; })() : null}
          hasProgress={setupHasProgress(setup)}
          onContinue={continueOnboardingTour}
          onResetAndStart={startOnboardingTour}
          onCancel={() => setSetupTourPromptOpen(false)}
        />
      )}

      {emptyPromptFor && (
        <EmptyOrganisationPrompt
          onConfirm={emptyPromptFor === 'tour' ? startOnboardingTour : handleStartSetup}
          onCancel={() => setEmptyPromptFor(null)}
        />
      )}

      {resetPromptOpen && (
        <ResetWorkspacePrompt workspace={activeWorkspaceId} onConfirm={handleResetActiveWorkspace} onCancel={() => setResetPromptOpen(false)} />
      )}

      {leaveSetupTourOpen && (
        <LeaveSetupTourPrompt onKeep={() => setLeaveSetupTourOpen(false)} onReturn={handleReturnToLive} />
      )}

    </OnboardingDemoContext.Provider>
  );
}
