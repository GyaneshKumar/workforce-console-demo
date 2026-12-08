/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * UI & Text Overflow QA Checklist (verified at 360, 768, 1024, 1440px):
 * - Ground & Cards: Porcelain and cobalt (src/styles/tokens.css): porcelain ground, white cards with a 1px line; cobalt only for action and selection.
 * - Badges & Status: Soft-tone chips (ok = good/Live/Connected/Approved, amber = needs a person/Degraded/In review/Propose, bad = problems/Disabled/Error); neutral chip for plain data.
 * - Job Titles: Plain job titles with no internal codenames (Supervisor, Onboarding specialist, Exceptions analyst, Trade compliance analyst).
 * - Screens & Overlays Audited: HomePage, InboxPage, CasesPage, DigitalEmployeesPage, BriefPage, AskPage, SourceToPayFlowPage (By stage + Whole map + StepDetailPanel + WorkflowBuilder + Publish/History), SupervisorPage, GovernancePage, IntegrationsPage (Connectors + MCP servers + Access + Health & logs + Drawers/Modals), ChangeRequestsPage, LogsPage, ArchitecturePage, DemoDrawer, TourOverlay.
 */

import { useEffect, useMemo, useState } from 'react';
import { usePendingDecision, type PendingDecision } from './components/case/usePendingDecision';
import { useCaseLifecycle } from './components/case/useCaseLifecycle';
import { dayAndTime } from './domain/caseLifecycle';
import { DemoDrawer } from './components/DemoDrawer';
import { Shell } from './components/Shell';
import { TourOverlay } from './components/TourOverlay';
import {
  getDigitalEmployeeProfile,
  getDigitalEmployeeProfileByTitle,
  SOURCE_TO_PAY_ROSTER,
} from './data/employeeRoster';
import {
  ACCESS_MATRIX_INITIAL,
  CONNECTORS_INITIAL,
  FLOWS,
  INBOX_DECISIONS_INITIAL,
  MCP_SERVERS_INITIAL,
  PEOPLE,
  POST_CYCLE_CASES,
  PROPOSAL_DECISIONS_POST_CYCLE,
  ROUTE_PATHS,
  SUPERVISOR_INCIDENTS,
  TOOL_CALLS_INITIAL,
  TOUR_TRACKS,
} from './data/mockData';
import {
  cloneStageWorkflows,
  createDefaultS2PStageWorkflows,
  S2PStageWorkflow,
  S2PWorkflowVersion,
  savedVersionsMatchProcess,
} from './data/s2pStageWorkflows';
import { ArchitecturePage } from './pages/ArchitecturePage';
import { ValuePage } from './pages/ValuePage';
import { TrustPage } from './pages/TrustPage';
import { AskPage } from './pages/AskPage';
import { BriefPage } from './pages/BriefPage';
import { LivePage } from './pages/LivePage';
import { CasesPage } from './pages/CasesPage';
import { CasePage } from './pages/CasePage';
import { ROLES_BY_ID } from './data/access/roles';
import { buildAuditLog } from './data/auditLog';
import { findLibraryAgent } from './data/workflowLibrary';
import { DIGITAL_EMPLOYEES_ROSTER } from './data/employeeRoster';
import {
  approverFor,
  approverLabel,
  canDecideChange,
  STAGE_DECIDING_ROLE,
  type ConfigChange,
  type ProposedWorkflowChange,
} from './domain/changeControl';
import { ChangeRequestsPage } from './pages/ChangeRequestsPage';
import { DigitalEmployeesPage } from './pages/DigitalEmployeesPage';
import { DirectoryPage } from './pages/DirectoryPage';
import { EmployeeProfilePage } from './pages/EmployeeProfilePage';
import { GovernancePage } from './pages/GovernancePage';
import { HomePage } from './pages/HomePage';
import { InboxPage } from './pages/InboxPage';
import { IntegrationsPage, IntegrationsTabId } from './pages/IntegrationsPage';
import { LogsPage } from './pages/LogsPage';
import { SourceToPayFlowPage } from './pages/SourceToPayFlowPage';
import { SupervisorPage } from './pages/SupervisorPage';
import { WorkflowsPage } from './pages/WorkflowsPage';
import { SetupDirectoryPage } from './pages/setup/SetupDirectoryPage';
import { SetupDataPage } from './pages/setup/SetupDataPage';
import { SetupDigitalEmployeesPage } from './pages/setup/SetupDigitalEmployeesPage';
import { SetupLockedStagePage } from './pages/setup/SetupLockedStagePage';
import { SetupPeoplePage } from './pages/setup/SetupPeoplePage';
import { SetupPolicyPage } from './pages/setup/SetupPolicyPage';
import { SetupRolesPage } from './pages/setup/SetupRolesPage';
import { SetupSystemsPage } from './pages/setup/SetupSystemsPage';
import { SetupStartPage } from './pages/setup/SetupStartPage';
import {
  findSetupStage,
  runDirectorySync,
  SETUP_INITIAL,
  SETUP_SPONSOR,
  setupStageActionLabel,
  setupStageStatus,
  SetupStageId,
  SetupState,
  startSetup,
  completeDirectoryStage,
  SetupStep,
  testDirectoryConnection,
} from './data/setupData';
import {
  AccessLevel,
  InboxDecision,
  DataSource,
  LlmMode,
  LogEntry,
  McpLifecycleStatus,
  McpServerRecord,
  OperationalCase,
  PersonProfile,
  ProposalDecision,
  RouteId,
  SystemConnector,
  FlowId,
  ToolCallLogEntry,
  TourStepAction,
  TourTrackId,
} from './types/console';
import { countNeedsAPerson } from './utils/caseCounts';
import { casesVisibleTo } from './utils/visibleCases';
import { activityLogEntries, caseContext, clockTime, withEvidenceReceived } from './utils/caseView';
import { S2P_STORY } from './data/s2pStory';
import { setDemoNow } from './utils/demoClock';
import { evidenceControl } from './utils/evidenceControl';
import { formatProcessLabel } from './utils/format';
import { getDecisionsForUser } from './utils/inboxDecisions';
import { can } from './access/can';
import { caseResource } from './access/caseResource';
import { describeAccess } from './access/describe';
import { canOpenRoute, canUseControl } from './access/screens';

const S2P_VERSIONS_STORAGE_KEY = 'wc_s2p_workflow_versions_v1';
const S2P_LIMITS_CHANGED_KEY = 'wc_s2p_limits_changed_v1';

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
  // Changes is back in the menu as the approval queue (review item M3); Architecture stays hidden.
  return entry && entry[0] !== 'architecture'
    ? { route: entry[0], employeeId: null, redirectHome: false }
    : { route: 'home', employeeId: null, redirectHome: true };
}

/** Puts #/home in the address bar in place of the current entry, so Back does not loop. */
function replaceHashWithHome() {
  const url = `${window.location.pathname}${window.location.search}${ROUTE_PATHS.home}`;
  window.history.replaceState(window.history.state, '', url);
}

/** The Admin who runs set-up (Morgan Ellis): set-up always starts signed in as this person. */
const findSetupAdmin = () => PEOPLE.find((p) => p.id === SETUP_SPONSOR.adminIds[0]);

export default function App() {
  const initialLocation = useMemo(() => parseHashLocation(), []);
  const [currentRoute, setCurrentRoute] = useState<RouteId>(initialLocation.route);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>(
    initialLocation.employeeId ?? 'emp-trade-compliance-analyst'
  );
  const [previousRoute, setPreviousRoute] = useState<RouteId>('home');
  const [setupStageId, setSetupStageId] = useState<SetupStageId | null>(
    initialLocation.setupStageId ?? null
  );
  const [setup, setSetup] = useState<SetupState>(() =>
    initialLocation.route === 'setup' ? startSetup() : SETUP_INITIAL
  );
  const [selectedDirectoryPersonId, setSelectedDirectoryPersonId] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<PersonProfile>(() =>
    initialLocation.route === 'setup' ? (findSetupAdmin() ?? PEOPLE[0]) : PEOPLE[0]
  );
  const [businessDay, setBusinessDay] = useState<number>(1);
  const [cycleRan, setCycleRan] = useState<boolean>(false);
  const [llmMode, setLlmMode] = useState<LlmMode>('Recorded');
  const [dataSource, setDataSource] = useState<DataSource>('Seeded');
  const [emergencyStop, setEmergencyStop] = useState<boolean>(false);
  const [cases, setCases] = useState<OperationalCase[]>(POST_CYCLE_CASES);
  const [inboxDecisions, setInboxDecisions] = useState<InboxDecision[]>(INBOX_DECISIONS_INITIAL);
  const [proposalDecisions, setProposalDecisions] = useState<ProposalDecision[]>(
    PROPOSAL_DECISIONS_POST_CYCLE
  );
  const [openCaseId, setOpenCaseId] = useState<string | null>(initialLocation.caseId ?? null);
  const [demoToast, setDemoToast] = useState<string | null>(null);
  const [connectors, setConnectors] = useState<SystemConnector[]>(CONNECTORS_INITIAL);
  const [mcpServers, setMcpServers] = useState<McpServerRecord[]>(MCP_SERVERS_INITIAL);
  const [accessMatrix, setAccessMatrix] = useState<Record<string, Record<string, AccessLevel>>>(
    ACCESS_MATRIX_INITIAL
  );
  const [toolCalls, setToolCalls] = useState<ToolCallLogEntry[]>(TOOL_CALLS_INITIAL);
  const [customLogs, setCustomLogs] = useState<LogEntry[]>([]);
  // Review item M4: one hash-chained log, shared by Logs and each case's evidence pack.
  const auditLog = useMemo(() => buildAuditLog(cycleRan, customLogs), [cycleRan, customLogs]);
  // K5, K6: the demo clock and the case lifecycle (claim, release, take over, decide, time limit).
  const lifecycle = useCaseLifecycle({ cases, setCases, setLogs: setCustomLogs, toast: setDemoToast });
  const [integrationsTab, setIntegrationsTab] = useState<IntegrationsTabId>('native');
  const [s2pWorkflowVersions, setS2pWorkflowVersions] = useState<S2PWorkflowVersion[]>(
    loadInitialS2PVersions
  );
  const [limitsChangedCount, setLimitsChangedCount] = useState<number>(loadInitialLimitsChangedCount);

  const [demoDrawerOpen, setDemoDrawerOpen] = useState<boolean>(false);
  const [tourOpen, setTourOpen] = useState<boolean>(false);
  const [tourMenuOpen, setTourMenuOpen] = useState<boolean>(false);
  const [activeTourId, setActiveTourId] = useState<TourTrackId>('source-to-pay');
  const [tourStepIndex, setTourStepIndex] = useState<number>(0);

  const activeTourTrack = useMemo(
    () => TOUR_TRACKS.find((t) => t.id === activeTourId) ?? TOUR_TRACKS[0],
    [activeTourId]
  );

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
      if (parsed.route === 'setup') {
        setSetupStageId(parsed.setupStageId ?? null);
      }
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
    if (targetRoute === 'setup') setSetupStageId(null);
    const nextHash = ROUTE_PATHS[targetRoute];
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

  // Set-up starts by any route (first set-up address with no set-up progress) as the Admin.
  // Later person switches inside set-up are kept.
  useEffect(() => {
    if (currentRoute !== 'setup' || setup.running) return;
    setSetup(startSetup());
    const admin = findSetupAdmin();
    if (admin) setCurrentUser(admin);
  }, [currentRoute, setup.running]);

  const handleSelectUser = (person: PersonProfile) => {
    setCurrentUser(person);
    // On a set-up screen the presenter stays on it; elsewhere Switch person goes to Home.
    if (currentRoute !== 'setup') navigate('home');
  };

  const openSetupStage = (stageId: SetupStageId) => {
    setPreviousRoute(currentRoute);
    setSetupStageId(stageId);
    setCurrentRoute('setup');
    const nextHash = `${ROUTE_PATHS.setup}/${stageId}`;
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
  };

  /** "Start as a new organisation": fresh set-up state, signed in as the Admin, on the stage list. */
  const handleStartSetup = () => {
    setSetup(startSetup());
    const admin = findSetupAdmin();
    if (admin) setCurrentUser(admin);
    setDemoDrawerOpen(false);
    setTourMenuOpen(false);
    setTourOpen(false);
    navigate('setup');
  };

  const handleSelectTour = (trackId: TourTrackId) => {
    if (trackId === 'new-organisation') {
      handleStartSetup();
      return;
    }
    const track = TOUR_TRACKS.find((t) => t.id === trackId) ?? TOUR_TRACKS[0];
    const targetPerson =
      PEOPLE.find((p) => p.id === track.personaId) ??
      PEOPLE.find((p) => p.id === 'elena-marsh') ??
      PEOPLE[0];
    if (targetPerson && currentUser.id !== targetPerson.id) {
      setCurrentUser(targetPerson);
    }
    setActiveTourId(track.id);
    setTourStepIndex(0);
    setTourMenuOpen(false);
    setTourOpen(true);
    if (track.steps[0]) {
      navigate(track.steps[0].route);
    }
  };

  const handleCloseTour = () => {
    setTourOpen(false);
    if (activeTourTrack.steps[tourStepIndex]?.demoControlsOpen) setDemoDrawerOpen(false);
    if (activeTourId === 'admin-workflow') {
      const elena = PEOPLE.find((p) => p.id === 'elena-marsh');
      if (elena) {
        setCurrentUser(elena);
      }
    }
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
        decision: action === 'wait-for-evidence' ? 'sent-back' : 'approved',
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

  const handleTourStepChange = (nextIndex: number) => {
    const steps = activeTourTrack.steps;
    const bounded = Math.max(0, Math.min(steps.length, nextIndex));
    const leaving = steps[tourStepIndex];
    if (bounded === tourStepIndex + 1 && leaving?.action) runTourAction(leaving.action, leaving);
    setTourStepIndex(bounded);
    setDemoDrawerOpen(Boolean(steps[bounded]?.demoControlsOpen));
    if (bounded < steps.length) {
      const stepPerson = PEOPLE.find((p) => p.id === (steps[bounded].personaId ?? activeTourTrack.personaId));
      if (stepPerson && stepPerson.id !== currentUser.id) {
        setCurrentUser(stepPerson);
        setDemoToast(`Now signed in as ${stepPerson.name} (${stepPerson.role})`);
      }
      const targetRoute = steps[bounded].route;
      if (targetRoute === 'integrations') {
        setIntegrationsTab('native');
      }
      const caseId = steps[bounded].caseId;
      if (caseId) openCasePage(caseId);
      else navigate(targetRoute);
    }
  };

  /** R12, A6: only a holder of stop.all may stop or resume every digital employee. */
  const handleToggleEmergencyStop = () => {
    const stopAccess = canUseControl(currentUser, 'stopEverything');
    if (!stopAccess.allowed) {
      setDemoToast(stopAccess.reason);
      return;
    }
    setEmergencyStop((prev) => !prev);
  };

  const handleRunCycle = () => {
    if (emergencyStop) return;
    setCycleRan(true);
  };

  const handleGoToDay2 = () => {
    setBusinessDay(2);
    setCycleRan(true);
  };

  const handleResetDemo = () => {
    setCurrentUser(PEOPLE[0]);
    setBusinessDay(1);
    setCycleRan(false);
    setLlmMode('Recorded');
    setDataSource('Seeded');
    setEmergencyStop(false);
    setCases(POST_CYCLE_CASES);
    setInboxDecisions(INBOX_DECISIONS_INITIAL);
    setProposalDecisions(PROPOSAL_DECISIONS_POST_CYCLE);
    caseDecisions.reset();
    lifecycle.reset();
    setConnectors(CONNECTORS_INITIAL);
    setMcpServers(MCP_SERVERS_INITIAL);
    setAccessMatrix(ACCESS_MATRIX_INITIAL);
    setToolCalls(TOOL_CALLS_INITIAL);
    setCustomLogs([]);
    setSetup(SETUP_INITIAL);
    setSetupStageId(null);
    setIntegrationsTab('native');
    setS2pWorkflowVersions(createBaselineS2PVersions());
    setLimitsChangedCount(2);
    try {
      localStorage.removeItem(S2P_VERSIONS_STORAGE_KEY);
      localStorage.removeItem(S2P_LIMITS_CHANGED_KEY);
      localStorage.removeItem('wc_s2p_workflow_draft_v2');
      localStorage.removeItem('wc_s2p_workflow_versions_v2');
    } catch {
      // Ignore storage removal errors
    }
    setDemoDrawerOpen(false);
    setTourOpen(false);
    setTourMenuOpen(false);
    setActiveTourId('source-to-pay');
    navigate('home');
    setDemoToast('Demo reset');
  };

  const currentS2PWorkflows = useMemo(() => {
    const latest = s2pWorkflowVersions[s2pWorkflowVersions.length - 1];
    return latest?.workflows ?? createDefaultS2PStageWorkflows();
  }, [s2pWorkflowVersions]);

  // Review item M3: a workflow edit is a proposal. It waits on Changes until the owner of the
  // role concerned approves it; only then does it become a new published version.
  const [configChanges, setConfigChanges] = useState<ConfigChange[]>([]);
  const [proposedStages, setProposedStages] = useState<Record<string, S2PStageWorkflow>>({});
  const [approvedAgentIds, setApprovedAgentIds] = useState<string[]>([]);
  const changesWaitingCount = configChanges.filter((c) => c.status === 'Waiting for approval').length;

  const writeChangeLog = (actor: PersonProfile, event: string, outcome: LogEntry['outcome']) => {
    const at = `${clockTime(lifecycle.now)}:${String(new Date().getSeconds()).padStart(2, '0')}`;
    const entry: LogEntry = {
      id: `log-chg-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
      tab: 'Change history',
      timestamp: at,
      flow: 'Source to Pay',
      process: 'source-to-pay',
      department: 'Oversight',
      actor: actor.name,
      actorType: 'Person',
      actorRole: actor.role,
      event,
      outcome,
      checksum: '',
    };
    setCustomLogs((prev) => [entry, ...prev]);
  };

  const nextChangeId = () => `CHG-${201 + configChanges.length}`;

  const proposeChange = (
    draft: Omit<ConfigChange, 'id' | 'approverRoleId' | 'proposedById' | 'proposedByName' | 'proposedAt' | 'status'>
  ): ConfigChange | null => {
    const approverRoleId = approverFor(draft.concernsRoleId, currentUser.id);
    if (!approverRoleId) {
      setDemoToast('No role can approve this change: every role that could is held by you or is the role concerned.');
      return null;
    }
    const change: ConfigChange = {
      ...draft,
      id: nextChangeId(),
      approverRoleId,
      proposedById: currentUser.id,
      proposedByName: currentUser.name,
      proposedAt: `Today · ${clockTime(lifecycle.now)}`,
      status: 'Waiting for approval',
    };
    setConfigChanges((prev) => [change, ...prev]);
    writeChangeLog(
      currentUser,
      `${change.id} proposed: ${change.title}. Waiting for the ${approverLabel(approverRoleId)} to approve`,
      'Completed'
    );
    setDemoToast(`${change.id} proposed. It takes effect when the ${approverLabel(approverRoleId)} approves it on Changes.`);
    return change;
  };

  const handleSaveS2PStageWorkflow = (
    stageIndex: number,
    nextStageWorkflow: S2PStageWorkflow
  ): ProposedWorkflowChange | null => {
    const editAccess = canUseControl(currentUser, 'editFlow');
    if (!editAccess.allowed) {
      setDemoToast(editAccess.reason);
      return null;
    }
    const change = proposeChange({
      kind: 'workflow',
      title: `Change Source to Pay stage ${stageIndex} (${nextStageWorkflow.name})`,
      summary: `Edits the stage ${stageIndex} workflow. Becomes a new published version only after approval.`,
      concernsRoleId: STAGE_DECIDING_ROLE[stageIndex] ?? 'controller',
      stageIndex,
    });
    if (!change) return null;
    setProposedStages((prev) => ({ ...prev, [change.id]: JSON.parse(JSON.stringify(nextStageWorkflow)) }));
    return { changeId: change.id, approverName: approverLabel(change.approverRoleId) };
  };

  /** Publishes an approved stage edit as the next version (the old Save, now behind approval). */
  const publishS2PStageWorkflow = (
    stageIndex: number,
    nextStageWorkflow: S2PStageWorkflow,
    proposerName: string,
    approver: PersonProfile,
    changeId: string
  ) => {
    const latest = s2pWorkflowVersions[s2pWorkflowVersions.length - 1];
    const nextVersionNumber = (latest?.version ?? 1) + 1;
    const timeShort = clockTime(lifecycle.now);

    const nextWorkflows = cloneStageWorkflows(currentS2PWorkflows).map((st) =>
      st.stageIndex === stageIndex
        ? JSON.parse(JSON.stringify(nextStageWorkflow)) as S2PStageWorkflow
        : st
    );

    const changeMessage = `Workflow version ${nextVersionNumber} published: Source to Pay stage ${stageIndex} (${changeId}, proposed by ${proposerName}, approved by ${approver.name}, ${approver.role})`;

    const newVersion: S2PWorkflowVersion = {
      version: nextVersionNumber,
      savedBy: proposerName,
      savedAt: `Today · ${timeShort}`,
      stageIndex,
      summary: changeMessage,
      workflows: nextWorkflows,
    };

    const nextVersions = [...s2pWorkflowVersions, newVersion];
    setS2pWorkflowVersions(nextVersions);
    const nextLimitsCount = limitsChangedCount + 1;
    setLimitsChangedCount(nextLimitsCount);

    try {
      localStorage.setItem(S2P_VERSIONS_STORAGE_KEY, JSON.stringify(nextVersions));
      localStorage.setItem(S2P_LIMITS_CHANGED_KEY, String(nextLimitsCount));
    } catch {
      // Ignore storage quota errors
    }

    writeChangeLog(approver, changeMessage, 'Approved');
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
    proposeChange({
      kind: 'agent',
      title: `Activate the ${agent.name} agent on steps ${agent.stepCodes.join(', ')}`,
      summary: 'Puts the agent on a draft of the workflow. It starts work only after approval.',
      concernsRoleId: rosterRole ?? STAGE_DECIDING_ROLE[firstStage] ?? 'controller',
      agentId,
    });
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
          ? {
              ...c,
              status: approve ? 'Approved and published' : 'Rejected',
              decidedByName: currentUser.name,
              decidedAt,
              decisionReason: reason || undefined,
            }
          : c
      )
    );
    if (!approve) {
      writeChangeLog(currentUser, `${change.id} rejected: ${change.title}${reason ? `. Reason: ${reason}` : ''}`, 'Sent back');
      setDemoToast(`${change.id} rejected. Nothing changed.`);
      return;
    }
    if (change.kind === 'workflow' && change.stageIndex !== undefined && proposedStages[change.id]) {
      publishS2PStageWorkflow(change.stageIndex, proposedStages[change.id], change.proposedByName, currentUser, change.id);
    }
    if (change.kind === 'agent' && change.agentId) {
      setApprovedAgentIds((prev) => (prev.includes(change.agentId!) ? prev : [...prev, change.agentId!]));
      writeChangeLog(currentUser, `${change.id} approved and published: ${change.title}`, 'Approved');
    }
    setDemoToast(`${change.id} approved and published.`);
  };

  /** K5: a decision written after its 10-second undo, through decide() (src/domain/caseLifecycle.ts). */
  const handleDecideCase = (pending: PendingDecision, options: { claimFirst?: boolean } = {}) => {
    const target = cases.find((c) => c.id === pending.caseId);
    if (!target) return;
    const result = lifecycle.decideNow(pending.caseId, pending.person, pending.outcomeId, pending.reason, options);
    if (!result || !result.ok) return;
    const raised = result.cases.find((c) => c.id === result.followOnId);
    if (raised) setDemoToast(`${raised.id} raised for the ${raised.decidesText ?? raised.assignedTo}`);

    // The demo clock, in the style of the seeded rows.
    const timeShort = clockTime(lifecycle.now);
    const { decision, reason } = pending;
    const approved = decision === 'approved';
    const sentBack = decision === 'sent-back';
    const outcomeWord = approved ? 'Approved' : sentBack ? 'Sent back' : 'Rejected';
    // The Logs sentence names the real person and the role they decided in (R8).
    const outcomeText = result.events[0]?.logEvent ?? outcomeWord;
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
    const check = lifecycle.check(pending.caseId, pending.person, pending.outcomeId, pending.reason);
    if (!check.ok) {
      setDemoToast(check.why);
      return;
    }
    caseDecisions.start(pending);
  };
  const caseDecisions = usePendingDecision(writeCaseDecision);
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
    if (line) setCustomLogs((prev) => [...activityLogEntries(updated, [line], `${clockTime(atIso)}:00`, PEOPLE), ...prev]);
    setDemoToast(evidence.toast);
  };

  const appendChangeLog = (params: {
    process: FlowId;
    department: LogEntry['department'];
    event: string;
    outcome?: LogEntry['outcome'];
    tab?: LogEntry['tab'];
    timestamp?: string;
  }) => {
    const now = new Date();
    const timestamp =
      params.timestamp ??
      now.toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    const flowLabel = formatProcessLabel(params.process);
    const checksum = `chk-${Math.abs(
      params.event.split('').reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) | 0, 7)
    )
      .toString(16)
      .slice(0, 4)
      .padStart(4, '0')}`;

    const entry: LogEntry = {
      id: `log-int-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tab: params.tab ?? 'Change history',
      timestamp,
      flow: flowLabel,
      process: params.process,
      department: params.department,
      actor: currentUser.name,
      actorType: 'Person',
      event: params.event,
      outcome: params.outcome ?? 'Completed',
      checksum,
    };
    setCustomLogs((prev) => [entry, ...prev]);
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
    });
  };

  const handleMcpLifecycleAction = (
    serverId: string,
    nextStatus: McpLifecycleStatus,
    actionLabel: string,
    reason: string
  ) => {
    const manageAccess = canUseControl(currentUser, 'manageIntegrations');
    if (!manageAccess.allowed) {
      setDemoToast(manageAccess.reason);
      return;
    }
    const target = mcpServers.find((s) => s.id === serverId);
    const todayLabel = `Day ${businessDay} · ${new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    })}`;
    setMcpServers((prev) =>
      prev.map((s) =>
        s.id === serverId
          ? {
              ...s,
              status: nextStatus,
              approvalHistory: [
                {
                  id: `ah-${Date.now()}`,
                  timestamp: todayLabel,
                  actor: `${currentUser.name} (${describeAccess(currentUser).roleNames})`,
                  action: actionLabel,
                  reason,
                },
                ...s.approvalHistory,
              ],
            }
          : s
      )
    );
    if (target) {
      appendChangeLog({
        process: target.process,
        department: target.department,
        event: `${actionLabel} native connector "${target.name}" (${nextStatus}): ${reason}`,
        outcome: nextStatus === 'Approved' ? 'Verified' : 'Completed',
      });
    }
  };

  const handleUpdateAccessCell = (
    employeeId: string,
    serverId: string,
    nextLevel: AccessLevel,
    reason: string
  ) => {
    const manageAccess = canUseControl(currentUser, 'manageIntegrations');
    if (!manageAccess.allowed) {
      setDemoToast(manageAccess.reason);
      return;
    }
    const emp = FLOWS['source-to-pay'].activeEmployees.find((e) => e.id === employeeId);
    const srv = mcpServers.find((s) => s.id === serverId);
    setAccessMatrix((prev) => ({
      ...prev,
      [employeeId]: {
        ...(prev[employeeId] ?? {}),
        [serverId]: nextLevel,
      },
    }));
    if (emp && srv) {
      appendChangeLog({
        process: emp.process,
        department: emp.department,
        event: `Changed tool access for ${emp.name} on "${srv.name}" to ${nextLevel}: ${reason}`,
        outcome: 'Completed',
      });
    }
  };

  const handleDirectorySync = () => {
    const { next, log } = runDirectorySync(setup);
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
  const applySetupStep = (step: SetupStep) => {
    if (!step.ok) return;
    setSetup(step.next);
    appendChangeLog({ process: 'source-to-pay', department: 'Oversight', event: step.log.event, tab: 'Activity', timestamp: step.log.timestamp });
  };

  const renderSetupPage = () => {
    const stage = setupStageId ? findSetupStage(setupStageId) : undefined;
    if (!stage) {
      return (
        <SetupStartPage
          setup={setup}
          statusOf={setupStatusOf}
          onOpenStage={openSetupStage}
          actionLabelOf={(s) => setupStageActionLabel(setup, s)}
        />
      );
    }
    if (stage.id === 'directory' && setupStatusOf('directory') !== 'locked') {
      return (
        <SetupDirectoryPage
          setup={setup}
          statusOf={setupStatusOf}
          onChooseSource={(source) =>
            setSetup((prev) => ({ ...prev, directory: { ...prev.directory, source } }))
          }
          onTestConnection={() => setSetup(testDirectoryConnection)}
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
      if (stage.id === 'roles-and-scope') return <SetupRolesPage {...stageProps} />;
      if (stage.id === 'systems') return <SetupSystemsPage {...stageProps} />;
      if (stage.id === 'data-in-step') return <SetupDataPage {...stageProps} />;
      if (stage.id === 'process-and-policy') return <SetupPolicyPage {...stageProps} />;
      if (stage.id === 'people') return <SetupPeoplePage {...stageProps} />;
      if (stage.id === 'digital-employees') return <SetupDigitalEmployeesPage {...stageProps} />;
    }
    return (
      <SetupLockedStagePage
        stage={stage}
        statusOf={setupStatusOf}
        onBackToStart={() => navigate('setup')}
      />
    );
  };

  const inboxCount = useMemo(
    () =>
      getDecisionsForUser({
        currentUser,
        cycleRan,
        cases,
      }).length,
    [cycleRan, cases, currentUser]
  );

  const needsAPersonCaseCount = useMemo(
    () => countNeedsAPerson(casesVisibleTo(currentUser, cases, 'source-to-pay'), 'source-to-pay'),
    [cases, currentUser]
  );

  const supervisorIncidentCount = SUPERVISOR_INCIDENTS.filter(
    (incident) => incident.process === 'source-to-pay'
  ).length;

  const activeTourTargetId = tourOpen
    ? activeTourTrack.steps[tourStepIndex]?.targetId
    : undefined;

  const renderPage = () => {
    switch (currentRoute) {
      case 'home':
        return (
          <HomePage
            currentUser={currentUser}
            businessDay={businessDay}
            cycleRan={cycleRan}
            emergencyStop={emergencyStop}
            cases={cases}
            tourTargetId={activeTourTargetId}
            onRunCycle={handleRunCycle}
            onNavigate={navigate}
            onOpenCase={openCasePage}
            onOpenEmployeeProfile={openEmployeeProfile}
          />
        );
      case 'inbox':
        return (
          <InboxPage
            currentUser={currentUser}
            cycleRan={cycleRan}
            cases={cases}
            tourTargetId={activeTourTargetId}
            onNavigate={navigate}
            onOpenCase={openCasePage}
            onTakeCase={takeCase}
          />
        );
      case 'ask':
        return (
          <AskPage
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
            emergencyStop={emergencyStop}
            workflows={currentS2PWorkflows}
            workflowVersions={s2pWorkflowVersions}
            tourTargetId={activeTourTargetId}
            onRunCycle={handleRunCycle}
            onSaveStageWorkflow={handleSaveS2PStageWorkflow}
            onNavigate={navigate}
            onOpenEmployeeProfile={openEmployeeProfile}
          />
        );
      case 's2p-cases':
        return openCaseId ? (
          <CasePage
            caseId={openCaseId}
            cases={cases}
            currentUser={currentUser}
            now={lifecycle.now}
            pending={caseDecisions.pending}
            onDecide={startCaseDecision}
            onUndo={caseDecisions.undo}
            onTakeCase={(id) => lifecycle.take(id, currentUser)}
            onReleaseCase={(id) => lifecycle.release(id, currentUser)}
            onTakeOverCase={(id, reason) => lifecycle.takeOver(id, currentUser, reason)}
            onOpenCase={openCasePage}
            onBackToCases={() => navigate('s2p-cases')}
            decisionPrefill={tourPrefill}
            auditLog={auditLog}
          />
        ) : (
          <CasesPage
            flowId="source-to-pay"
            currentUser={currentUser}
            cases={cases}
            tourTargetId={activeTourTargetId}
            onOpenCase={openCasePage}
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
      case 's2p-employees':
        return (
          <DigitalEmployeesPage
            flowId="source-to-pay"
            cycleRan={cycleRan}
            emergencyStop={emergencyStop}
            tourTargetId={activeTourTargetId}
            onOpenEmployeeProfile={openEmployeeProfile}
          />
        );
      case 's2p-live':
        return <LivePage currentUserName={currentUser.name} />;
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
            emergencyStop={emergencyStop}
            proposalDecisions={proposalDecisions}
            tourTargetId={activeTourTargetId}
            onOpenEmployeeProfile={openEmployeeProfile}
          />
        );
      case 'directory':
        return (
          <DirectoryPage
            initialPersonId={selectedDirectoryPersonId}
            tourTargetId={activeTourTargetId}
            onClearInitialPersonId={() => setSelectedDirectoryPersonId(null)}
            onOpenEmployeeProfile={openEmployeeProfile}
          />
        );
      case 'governance':
        return (
          <GovernancePage
            emergencyStop={emergencyStop}
            onToggleEmergencyStop={handleToggleEmergencyStop}
            stopAccess={canUseControl(currentUser, 'stopEverything')}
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
            mcpServers={mcpServers}
            accessMatrix={accessMatrix}
            toolCalls={toolCalls}
            onDisableConnector={handleDisableConnector}
            onRegisterMcpServer={handleRegisterMcpServer}
            onMcpLifecycleAction={handleMcpLifecycleAction}
            onUpdateAccessCell={handleUpdateAccessCell}
            onNavigate={navigate}
            onOpenEmployeeProfile={openEmployeeProfile}
          />
        );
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
            cycleRan={cycleRan}
            extraLogs={customLogs}
            tourTargetId={activeTourTargetId}
          />
        );
      case 'architecture':
        return <ArchitecturePage tourTargetId={activeTourTargetId} />;
      case 'setup':
        return renderSetupPage();
      case 'employee-profile':
        return (
          <EmployeeProfilePage
            employeeId={selectedEmployeeId}
            onBack={() => navigate(previousRoute)}
            onOpenPerson={openDirectoryPerson}
          />
        );
    }
  };

  /** Menu badges read 0 only while a set-up screen (#/setup or #/setup/<stage>) is open. */
  const onSetupScreen = currentRoute === 'setup';

  return (
    <>
      <Shell
        currentRoute={currentRoute}
        setupStageId={setupStageId}
        caseCrumb={currentRoute === 's2p-cases' ? openCaseId : null}
        onNavigate={navigate}
        currentUser={currentUser}
        businessDay={businessDay}
        inboxCount={onSetupScreen ? 0 : inboxCount}
        caseCount={onSetupScreen ? 0 : needsAPersonCaseCount}
        supervisorCount={onSetupScreen ? 0 : supervisorIncidentCount}
        changesWaitingCount={onSetupScreen ? 0 : changesWaitingCount}
        emergencyStop={emergencyStop}
        tourTracks={TOUR_TRACKS}
        tourMenuOpen={tourMenuOpen}
        onToggleTourMenu={() => setTourMenuOpen((prev) => !prev)}
        onCloseTourMenu={() => setTourMenuOpen(false)}
        onSelectTour={handleSelectTour}
        onOpenDemoControls={() => setDemoDrawerOpen(true)}
        onSwitchPerson={handleSelectUser}
      >
        {renderPage()}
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
        onResetDemo={handleResetDemo}
        onStartSetup={handleStartSetup}
        evidence={evidence}
        onEvidenceReceived={() => handleEvidenceReceived(evidence.caseId, evidence.at)}
        clockLabel={dayAndTime(lifecycle.now)}
        onMoveTimeForward={() => lifecycle.moveTimeForward(24)}
      />

      <TourOverlay
        open={tourOpen}
        track={activeTourTrack}
        stepIndex={tourStepIndex}
        onStepChange={handleTourStepChange}
        onPickAnotherTour={handlePickAnotherTour}
        onClose={handleCloseTour}
      />

      {demoToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 text-[13px] font-medium wc-card flex items-center gap-2"
          style={{
            backgroundColor: 'var(--wc-navy)',
            color: 'var(--wc-card)',
            boxShadow: 'var(--wc-shadow-drawer)',
          }}
        >
          <span className="wc-dot wc-dot-sage" />
          <span>{demoToast}</span>
        </div>
      )}
    </>
  );
}
