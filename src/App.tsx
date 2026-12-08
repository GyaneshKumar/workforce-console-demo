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
import { AskPage } from './pages/AskPage';
import { BriefPage } from './pages/BriefPage';
import { CasesPage } from './pages/CasesPage';
import { CasePage } from './pages/CasePage';
import type { RoleId } from './types/access';
import { ROLES_BY_ID } from './data/access/roles';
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
import { SetupDirectoryPage } from './pages/setup/SetupDirectoryPage';
import { SetupDataPage } from './pages/setup/SetupDataPage';
import { SetupLockedStagePage } from './pages/setup/SetupLockedStagePage';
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
  CaseDecisionOutcome,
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
import {
  activityLogEntries,
  applyCaseTypeDecision,
  caseContext,
  clockTime,
  statusAfterDecision,
  withEvidenceReceived,
} from './utils/caseView';
import { claimCase } from './utils/casesList';
import { S2P_STORY } from './data/s2pStory';
import { demoNow, resetDemoClock, setDemoNow } from './utils/demoClock';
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
  // Change requests left the menu (a configuration change is a case): its address opens Home.
  return entry && entry[0] !== 'change-requests' && entry[0] !== 'architecture'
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
    if (targetRoute === 'change-requests') {
      targetRoute = 'home';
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

  /** Inbox "Take this case" (UI-07): the person claims the case, then its page opens. */
  const takeCase = (caseId: string) => {
    const target = cases.find((c) => c.id === caseId);
    if (target && !target.claimedBy && can(currentUser, 'case.claim', caseResource(target)).allowed) {
      setCases((prev) => claimCase(prev, caseId, currentUser, clockTime(demoNow())));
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
    const roleName = ROLES_BY_ID[roleId].name;
    if (action === 'wait-for-evidence' && step.prefill) {
      handleDecideCase(caseId, 'sent-back', step.prefill.reason, currentUser, roleName, { outcomeId: step.prefill.choiceId, roleId });
    } else if (action === 'file-refund-claim') {
      handleDecideCase(caseId, 'approved', '', currentUser, roleName, { outcomeId: 'file-refund-claim', roleId });
    }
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
    resetDemoClock();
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

  const handleSaveS2PStageWorkflow = (
    stageIndex: number,
    nextStageWorkflow: S2PStageWorkflow
  ): S2PWorkflowVersion | null => {
    const editAccess = canUseControl(currentUser, 'editFlow');
    if (!editAccess.allowed) {
      setDemoToast(editAccess.reason);
      return null;
    }
    const latest = s2pWorkflowVersions[s2pWorkflowVersions.length - 1];
    const nextVersionNumber = (latest?.version ?? 1) + 1;
    const now = new Date();
    const timeShort = now.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
    const timeSec = now.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    const nextWorkflows = cloneStageWorkflows(currentS2PWorkflows).map((st) =>
      st.stageIndex === stageIndex
        ? JSON.parse(JSON.stringify(nextStageWorkflow)) as S2PStageWorkflow
        : st
    );

    const changeMessage = `Workflow changed: Source to Pay stage ${stageIndex} by ${currentUser.name}`;

    const newVersion: S2PWorkflowVersion = {
      version: nextVersionNumber,
      savedBy: currentUser.name,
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

    const stageEmployeeName =
      stageIndex === 2
        ? 'Onboarding specialist'
        : stageIndex === 6
          ? 'Exceptions analyst'
          : stageIndex === 4 || stageIndex === 5
            ? 'Exceptions analyst'
            : 'Buying assistant';

    const auditDecision: ProposalDecision = {
      id: `prop-wf-${Date.now()}`,
      employeeName: stageEmployeeName,
      process: 'source-to-pay',
      department: 'Procurement',
      proposal: changeMessage,
      person: currentUser.name,
      decision: 'Approved',
      reason: `Saved Version ${nextVersionNumber} for Stage ${stageIndex} (${nextStageWorkflow.name}).`,
      time: timeShort,
    };
    setProposalDecisions((prev) => [auditDecision, ...prev]);

    const checksum = `chk-${Math.abs(
      changeMessage.split('').reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) | 0, 17)
    )
      .toString(16)
      .slice(0, 4)
      .padStart(4, '0')}`;

    const activityLog: LogEntry = {
      id: `log-wf-act-${Date.now()}`,
      tab: 'Activity',
      timestamp: timeSec,
      flow: 'Source to Pay',
      process: 'source-to-pay',
      department: 'Procurement',
      actor: currentUser.name,
      actorType: 'Person',
      event: changeMessage,
      outcome: 'Completed',
      checksum,
    };

    const changeHistoryLog: LogEntry = {
      id: `log-wf-chg-${Date.now()}`,
      tab: 'Change history',
      timestamp: timeSec,
      flow: 'Source to Pay',
      process: 'source-to-pay',
      department: 'Procurement',
      actor: currentUser.name,
      actorType: 'Person',
      event: changeMessage,
      outcome: 'Completed',
      checksum,
    };

    setCustomLogs((prev) => [activityLog, changeHistoryLog, ...prev]);
    setDemoToast(`Version ${nextVersionNumber} saved by ${currentUser.name}`);
    return newVersion;
  };

  const handleDecideCase = (
    caseId: string,
    decision: CaseDecisionOutcome,
    reason = '',
    actor: PersonProfile = currentUser,
    actorRoleName: string = currentUser.role,
    /** R6: the case type's outcome and the deciding role, for cases with their own outcomes. */
    typeOutcome?: { outcomeId: string; roleId: RoleId }
  ) => {
    const target = cases.find((c) => c.id === caseId);
    if (!target) return;

    // The demo clock (11:30, or 14:10 once the evidence arrived), in the style of the seeded rows.
    const timeShort = clockTime(demoNow());
    const timeSec = `${timeShort}:00`;
    const approved = decision === 'approved';
    const sentBack = decision === 'sent-back';
    // A case type's decision reads as its own Activity line: "approved filing the refund claim."
    let typeDecisionLine: string | null = null;

    if (typeOutcome) {
      // The case type decides the next state and the Activity lines (src/domain/decide.ts).
      const applied = applyCaseTypeDecision(
        cases,
        caseId,
        typeOutcome.outcomeId,
        { personId: actor.id, roleId: typeOutcome.roleId },
        reason,
        demoNow(),
        PEOPLE
      );
      if (!applied.ok) {
        setDemoToast(applied.why);
        return;
      }
      setCases(applied.cases);
      typeDecisionLine = applied.result.activity.find((l) => l.actor?.kind === 'person')?.text ?? null;
      setCustomLogs((prev) => [
        ...activityLogEntries(
          target,
          applied.result.activity,
          timeSec,
          PEOPLE,
          approved ? 'Approved' : sentBack ? 'Sent back' : 'Returned'
        ),
        ...prev,
      ]);
      const raised = applied.cases.find((c) => c.id === applied.followOnId);
      if (raised) setDemoToast(`${raised.id} raised for the ${raised.decidesText ?? raised.assignedTo}`);
    } else {
      setCases((prev) =>
        prev.map((c) =>
          c.id === caseId ? { ...c, status: statusAfterDecision(decision), updatedAt: timeShort } : c
        )
      );
    }

    const outcomeWord = approved ? 'Approved' : sentBack ? 'Sent back' : 'Rejected';
    const reasonSuffix = reason ? `. Reason: ${reason}` : '';
    const outcomeText = typeDecisionLine
      ? `${typeDecisionLine.charAt(0).toUpperCase()}${typeDecisionLine.slice(1)}`
      : approved
      ? `Approved: ${target.proposedAction.replace(/\.$/, '')}`
      : sentBack
        ? `Sent back to ${target.digitalEmployee}${reasonSuffix}`
        : `Rejected, returned to ${target.digitalEmployee}${reasonSuffix}`;

    // The real person and the role they decided in (UI-03).
    const proposalText = `${outcomeWord} ${target.id} as ${actorRoleName}: ${target.title}`;

    const proposalReason =
      reason || typeDecisionLine || (approved ? target.proposedAction : `Returned to ${target.digitalEmployee} for revision.`);

    const newInboxDecision: InboxDecision = {
      id: `dec-live-${Date.now()}`,
      period: 'Today',
      flowName: formatProcessLabel(target.flowId),
      process: target.process,
      department: target.department,
      caseTitle: target.title,
      decidedBy: actor.name,
      outcome: outcomeText,
      timestamp: `Today · ${timeShort}`,
    };
    setInboxDecisions((prev) => [newInboxDecision, ...prev]);

    const newProposalDecision: ProposalDecision = {
      id: `prop-live-${Date.now()}`,
      employeeName: target.digitalEmployee,
      process: target.process,
      department: target.department,
      proposal: proposalText,
      person: actor.name,
      decision: outcomeWord,
      reason: proposalReason,
      time: timeShort,
    };
    setProposalDecisions((prev) => [newProposalDecision, ...prev]);

    const checksum = `chk-${Math.abs(
      proposalText.split('').reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) | 0, 11)
    )
      .toString(16)
      .slice(0, 4)
      .padStart(4, '0')}`;

    const logEntry: LogEntry = {
      id: `log-dec-${Date.now()}`,
      tab: 'Activity',
      timestamp: timeSec,
      flow: formatProcessLabel(target.flowId),
      process: target.process,
      department: target.department,
      actor: actor.name,
      actorType: 'Person',
      actorRole: actorRoleName,
      event: reason ? `${proposalText} Reason: ${reason}` : proposalText,
      outcome: approved ? 'Approved' : sentBack ? 'Sent back' : 'Returned',
      checksum,
    };
    // A case type has already written one Logs row per Activity line.
    if (!typeOutcome) setCustomLogs((prev) => [logEntry, ...prev]);
  };

  const writeCaseDecision = (pending: PendingDecision) => {
    handleDecideCase(
      pending.caseId,
      pending.decision,
      pending.reason,
      pending.person,
      pending.roleName,
      pending.outcomeId && pending.roleId ? { outcomeId: pending.outcomeId, roleId: pending.roleId } : undefined
    );
  };
  const caseDecisions = usePendingDecision(writeCaseDecision);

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
  // The duty case's outcome for the CFO Home story card, derived from the case state.
  const dutyCase = cases.find((c) => c.caseType === 'duty-correction');
  const dutyDecisionOutcome: 'pending' | 'approved' | 'rejected' =
    dutyCase?.status === 'Waiting for refund' ? 'approved' : dutyCase?.status === 'Returned' ? 'rejected' : 'pending';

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
            decisions={inboxDecisions}
            dutyDecisionOutcome={dutyDecisionOutcome}
            limitsChangedCount={limitsChangedCount}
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
            pending={caseDecisions.pending}
            written={caseDecisions.written}
            onDecide={caseDecisions.start}
            onUndo={caseDecisions.undo}
            onOpenCase={openCasePage}
            onBackToCases={() => navigate('s2p-cases')}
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
      case 'change-requests':
        return (
          <ChangeRequestsPage
            tourTargetId={activeTourTargetId}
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
