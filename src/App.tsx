/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * UI & Text Overflow QA Checklist (verified at 360, 768, 1024, 1440px):
 * - Ground & Cards: Pure #FFFFFF ground and white cards/nav with 1px navy@10% hairline borders; #F5F6F7 only for subtle neutral surfaces and alternating stage bands.
 * - Badges & Status: White hairline-outline badges with small status dots (sage=good/Live/Connected/Approved, tan=needs a person/Degraded/In review/Propose, brick=problems/Disabled/Error); navy outline for neutral data.
 * - Job Titles: Plain job titles with no internal codenames (Supervisor, Inventory data quality analyst, Inventory enquiries assistant, Inventory risk analyst, Daily briefing assistant, Replenishment planner, Onboarding specialist, Exceptions analyst, Trade compliance analyst).
 * - Screens & Overlays Audited: SignInPage, HomePage, InboxPage, FlowOverviewPage, CasesPage, DigitalEmployeesPage, BriefPage, AskPage, SourceToPayFlowPage (By stage + Whole map + StepDetailPanel + WorkflowBuilder + Publish/History), SupervisorPage, GovernancePage, IntegrationsPage (Connectors + MCP servers + Access + Health & logs + Drawers/Modals), ChangeRequestsPage, LogsPage, ArchitecturePage, DemoDrawer, TourOverlay.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CaseDecisionModal } from './components/CaseDecisionModal';
import { DemoDrawer } from './components/DemoDrawer';
import { Shell } from './components/Shell';
import { TourOverlay } from './components/TourOverlay';
import { getDigitalEmployeeProfile, getDigitalEmployeeProfileByTitle } from './data/employeeRoster';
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
  TOOL_CALLS_INITIAL,
  TOUR_TRACKS,
} from './data/mockData';
import {
  cloneStageWorkflows,
  createDefaultS2PStageWorkflows,
  S2PStageWorkflow,
  S2PWorkflowVersion,
} from './data/s2pStageWorkflows';
import { ArchitecturePage } from './pages/ArchitecturePage';
import { AskPage } from './pages/AskPage';
import { BriefPage } from './pages/BriefPage';
import { CasesPage } from './pages/CasesPage';
import { ChangeRequestsPage } from './pages/ChangeRequestsPage';
import { DigitalEmployeesPage } from './pages/DigitalEmployeesPage';
import { DirectoryPage } from './pages/DirectoryPage';
import { EmployeeProfilePage } from './pages/EmployeeProfilePage';
import { FlowOverviewPage } from './pages/FlowOverviewPage';
import { GovernancePage } from './pages/GovernancePage';
import { HomePage } from './pages/HomePage';
import { InboxPage } from './pages/InboxPage';
import { IntegrationsPage, IntegrationsTabId } from './pages/IntegrationsPage';
import { LogsPage } from './pages/LogsPage';
import { SignInPage } from './pages/SignInPage';
import { SourceToPayFlowPage } from './pages/SourceToPayFlowPage';
import { SupervisorPage } from './pages/SupervisorPage';
import { TradeComplianceFlowPage } from './pages/TradeComplianceFlowPage';
import {
  AccessLevel,
  CaseDecisionOutcome,
  DemoFaults,
  InboxDecision,
  DataSource,
  LlmMode,
  LogEntry,
  McpLifecycleStatus,
  McpServerRecord,
  OperationalCase,
  PersonProfile,
  ProcessScope,
  ProposalDecision,
  RouteId,
  SystemConnector,
  ToolCallLogEntry,
  TourTrackId,
} from './types/console';
import { formatProcessLabel } from './utils/format';
import { getDecisionsForUser } from './utils/inboxDecisions';

const PROCESS_STORAGE_KEY = 'wc_process_scope_v1';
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
      const parsed = JSON.parse(raw) as S2PWorkflowVersion[];
      if (Array.isArray(parsed) && parsed.length > 0 && Array.isArray(parsed[0]?.workflows)) {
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

function isValidProcessScope(val: string | null): val is ProcessScope {
  return (
    val === 'all' ||
    val === 'inventory' ||
    val === 'source-to-pay' ||
    val === 'trade-compliance'
  );
}

function resolveInitialProcessScope(): ProcessScope {
  return 'all';
}

function parseHashLocation(): { route: RouteId; employeeId: string | null } {
  const rawHash = window.location.hash || '#/home';
  const cleanHash = rawHash.split('?')[0];
  if (cleanHash.startsWith('#/employees/')) {
    const empId = decodeURIComponent(cleanHash.slice('#/employees/'.length)).trim();
    if (empId) return { route: 'employee-profile', employeeId: empId };
  }
  if (
    cleanHash === '#/flows/inventory/ask' ||
    cleanHash === '#/flows/source-to-pay/ask' ||
    cleanHash === '#/flows/trade-compliance/ask' ||
    cleanHash === '#/inventory/ask' ||
    cleanHash === '#/s2p/ask' ||
    cleanHash === '#/tc/ask' ||
    cleanHash === '#/ask'
  ) {
    return { route: 'ask', employeeId: null };
  }
  const entry = (Object.entries(ROUTE_PATHS) as [RouteId, string][]).find(
    ([, path]) => path === cleanHash
  );
  return { route: entry ? entry[0] : 'home', employeeId: null };
}

export default function App() {
  const initialLocation = useMemo(() => parseHashLocation(), []);
  const [currentRoute, setCurrentRoute] = useState<RouteId>(initialLocation.route);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>(
    initialLocation.employeeId ?? 'emp-inventory-data-quality-analyst'
  );
  const [previousRoute, setPreviousRoute] = useState<RouteId>('home');
  const [selectedDirectoryPersonId, setSelectedDirectoryPersonId] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<PersonProfile>(PEOPLE[0]);
  const [unlockedProcessScope, setUnlockedProcessScope] = useState<ProcessScope>(() =>
    resolveInitialProcessScope()
  );
  const [businessDay, setBusinessDay] = useState<number>(1);
  const [cycleRan, setCycleRan] = useState<boolean>(false);
  const [llmMode, setLlmMode] = useState<LlmMode>('Recorded');
  const [dataSource, setDataSource] = useState<DataSource>('Seeded');
  const [emergencyStop, setEmergencyStop] = useState<boolean>(false);
  const [faults, setFaults] = useState<DemoFaults>({
    dataFeedDelay: false,
    supervisorEscalation: false,
    depotRunFailure: false,
  });
  const [cases, setCases] = useState<OperationalCase[]>(POST_CYCLE_CASES);
  const [inboxDecisions, setInboxDecisions] = useState<InboxDecision[]>(INBOX_DECISIONS_INITIAL);
  const [proposalDecisions, setProposalDecisions] = useState<ProposalDecision[]>(
    PROPOSAL_DECISIONS_POST_CYCLE
  );
  const [dutyDecisionOutcome, setDutyDecisionOutcome] = useState<'pending' | 'approved' | 'rejected'>('pending');
  const [activeCaseModalId, setActiveCaseModalId] = useState<string | null>(null);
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
  const [activeTourId, setActiveTourId] = useState<TourTrackId>('full-story');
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

  const processLocked = Boolean(currentUser.lockedProcess);
  const effectiveProcess: ProcessScope = currentUser.lockedProcess ?? unlockedProcessScope;

  const syncProcessToUrlAndStorage = useCallback((next: ProcessScope, persistToStorage: boolean) => {
    try {
      if (persistToStorage) {
        localStorage.setItem(PROCESS_STORAGE_KEY, next);
      }
      const url = new URL(window.location.href);
      if (url.searchParams.get('process') !== next) {
        url.searchParams.set('process', next);
        window.history.replaceState(null, '', url.toString());
      }
    } catch {
      // Ignore URL/storage write failures
    }
  }, []);

  useEffect(() => {
    syncProcessToUrlAndStorage(effectiveProcess, !processLocked);
  }, [effectiveProcess, processLocked, syncProcessToUrlAndStorage]);

  useEffect(() => {
    const syncFromHash = () => {
      const parsed = parseHashLocation();
      if (parsed.route === 'inventory-ask' || parsed.route === 's2p-ask') {
        window.location.hash = ROUTE_PATHS.ask;
        setCurrentRoute('ask');
        return;
      }
      setCurrentRoute(parsed.route);
      if (parsed.employeeId) {
        setSelectedEmployeeId(parsed.employeeId);
      }
    };
    const onHashChange = () => {
      syncFromHash();
    };
    const onPopState = () => {
      syncFromHash();
      const params = new URLSearchParams(window.location.search);
      const fromUrl = params.get('process');
      if (isValidProcessScope(fromUrl) && !currentUser.lockedProcess) {
        setUnlockedProcessScope(fromUrl);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('popstate', onPopState);
    if (!window.location.hash) {
      window.location.hash = ROUTE_PATHS.home;
    }
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('popstate', onPopState);
    };
  }, [currentUser.lockedProcess]);

  const navigate = (route: RouteId) => {
    let targetRoute = route;
    if (targetRoute === 'inventory-ask' || targetRoute === 's2p-ask') {
      targetRoute = 'ask';
    }
    if (targetRoute !== 'integrations') {
      setIntegrationsTab('native');
    }
    if (currentRoute !== 'employee-profile' && targetRoute !== 'employee-profile') {
      setPreviousRoute(currentRoute);
    }
    setCurrentRoute(targetRoute);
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

  const openDirectoryPerson = (personId: string) => {
    setSelectedDirectoryPersonId(personId);
    navigate('directory');
  };

  const handleChangeProcessScope = (next: ProcessScope) => {
    if (currentUser.lockedProcess) return;
    setUnlockedProcessScope(next);
    syncProcessToUrlAndStorage(next, true);
  };

  const handleSelectUser = (person: PersonProfile) => {
    setCurrentUser(person);
    if (person.lockedProcess) {
      syncProcessToUrlAndStorage(person.lockedProcess, false);
    } else {
      syncProcessToUrlAndStorage(unlockedProcessScope, true);
    }
    navigate('home');
  };

  const handleSelectTour = (trackId: TourTrackId) => {
    const track = TOUR_TRACKS.find((t) => t.id === trackId) ?? TOUR_TRACKS[0];
    const targetPerson =
      PEOPLE.find((p) => p.id === track.personaId) ??
      PEOPLE.find((p) => p.id === 'elena-marsh') ??
      PEOPLE[0];
    if (targetPerson && currentUser.id !== targetPerson.id) {
      setCurrentUser(targetPerson);
    }
    setUnlockedProcessScope('all');
    syncProcessToUrlAndStorage('all', true);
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

  const handleTourStepChange = (nextIndex: number) => {
    const steps = activeTourTrack.steps;
    const bounded = Math.max(0, Math.min(steps.length, nextIndex));
    setTourStepIndex(bounded);
    if (bounded < steps.length) {
      const targetRoute = steps[bounded].route;
      if (targetRoute === 'integrations') {
        setIntegrationsTab('native');
      }
      navigate(targetRoute);
    }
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
    setUnlockedProcessScope('all');
    syncProcessToUrlAndStorage('all', true);
    setBusinessDay(1);
    setCycleRan(false);
    setLlmMode('Recorded');
    setDataSource('Seeded');
    setEmergencyStop(false);
    setFaults({
      dataFeedDelay: false,
      supervisorEscalation: false,
      depotRunFailure: false,
    });
    setCases(POST_CYCLE_CASES);
    setInboxDecisions(INBOX_DECISIONS_INITIAL);
    setProposalDecisions(PROPOSAL_DECISIONS_POST_CYCLE);
    setDutyDecisionOutcome('pending');
    setActiveCaseModalId(null);
    setConnectors(CONNECTORS_INITIAL);
    setMcpServers(MCP_SERVERS_INITIAL);
    setAccessMatrix(ACCESS_MATRIX_INITIAL);
    setToolCalls(TOOL_CALLS_INITIAL);
    setCustomLogs([]);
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
    setActiveTourId('full-story');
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
  ): S2PWorkflowVersion => {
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
            ? 'Receiving & invoice clerk'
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

  const handleDecideCase = (caseId: string, decision: CaseDecisionOutcome) => {
    const target = cases.find((c) => c.id === caseId);
    if (!target) return;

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

    setCases((prev) =>
      prev.map((c) => (c.id === caseId ? { ...c, status: 'Resolved', updatedAt: timeShort } : c))
    );

    const isDutyCase = caseId === 'S2P-6105';
    const approved = decision === 'approved';

    if (isDutyCase) {
      setDutyDecisionOutcome(approved ? 'approved' : 'rejected');
    }

    const outcomeText = isDutyCase
      ? approved
        ? 'Approved broker correction on PO-4471 / Lot L-2211 ($10,500 illustrative)'
        : 'Rejected, returned to Trade compliance analyst'
      : approved
        ? `Approved: ${target.proposedAction.replace(/\.$/, '')}`
        : `Rejected, returned to ${target.digitalEmployee}`;

    const proposalText = isDutyCase
      ? approved
        ? `Broker correction approved by ${currentUser.name} on PO-4471`
        : `Broker correction rejected by ${currentUser.name} on PO-4471`
      : approved
        ? `${target.id} approved by ${currentUser.name}: ${target.title}`
        : `${target.id} rejected by ${currentUser.name}: ${target.title}`;

    const proposalReason = isDutyCase
      ? approved
        ? `Approved Trade compliance analyst broker correction ($10,500 illustrative duty); recorded on behalf of David Patel (AP lead).`
        : `Rejected broker correction ($10,500 illustrative) and returned to Trade compliance analyst for additional wafer-origin evidence.`
      : approved
        ? target.proposedAction
        : `Returned to ${target.digitalEmployee} for revision.`;

    const newInboxDecision: InboxDecision = {
      id: `dec-live-${Date.now()}`,
      period: 'Today',
      flowName: formatProcessLabel(target.flowId),
      process: target.process,
      department: target.department,
      caseTitle: target.title,
      decidedBy: currentUser.name,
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
      person: currentUser.name,
      decision: approved ? 'Approved' : 'Rejected',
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
      actor: currentUser.name,
      actorType: 'Person',
      event: proposalText,
      outcome: approved ? 'Completed' : 'Escalated',
      checksum,
    };
    setCustomLogs((prev) => [logEntry, ...prev]);
  };

  const handleResolveCase = (caseId: string) => {
    handleDecideCase(caseId, 'approved');
  };

  const appendChangeLog = (params: {
    process: ProcessScope;
    department: LogEntry['department'];
    event: string;
    outcome?: LogEntry['outcome'];
  }) => {
    const now = new Date();
    const timestamp = now.toLocaleTimeString([], {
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
      tab: 'Change history',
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
                  actor: `${currentUser.name} (${currentUser.role})`,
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
    const allEmployees = [
      ...FLOWS.inventory.activeEmployees,
      ...FLOWS['source-to-pay'].activeEmployees,
      ...FLOWS['trade-compliance'].activeEmployees,
    ];
    const emp = allEmployees.find((e) => e.id === employeeId);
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

  const inboxCount = useMemo(
    () =>
      getDecisionsForUser({
        currentUser,
        cycleRan,
        cases,
        processScope: 'all',
      }).length,
    [cycleRan, cases, currentUser]
  );

  const activeTourTargetId = tourOpen
    ? activeTourTrack.steps[tourStepIndex]?.targetId
    : undefined;

  const renderPage = () => {
    switch (currentRoute) {
      case 'sign-in':
        return <SignInPage currentUser={currentUser} onSelectUser={handleSelectUser} />;
      case 'home':
        return (
          <HomePage
            currentUser={currentUser}
            businessDay={businessDay}
            cycleRan={cycleRan}
            emergencyStop={emergencyStop}
            faults={faults}
            cases={cases}
            decisions={inboxDecisions}
            dutyDecisionOutcome={dutyDecisionOutcome}
            processScope={effectiveProcess}
            limitsChangedCount={limitsChangedCount}
            tourTargetId={activeTourTargetId}
            onRunCycle={handleRunCycle}
            onNavigate={navigate}
            onOpenCaseModal={setActiveCaseModalId}
            onOpenEmployeeProfile={openEmployeeProfile}
          />
        );
      case 'inbox':
        return (
          <InboxPage
            currentUser={currentUser}
            cycleRan={cycleRan}
            cases={cases}
            decisions={inboxDecisions}
            processScope={effectiveProcess}
            tourTargetId={activeTourTargetId}
            onNavigate={navigate}
            onOpenCaseModal={setActiveCaseModalId}
            onOpenEmployeeProfile={openEmployeeProfile}
          />
        );
      case 'inventory-flow':
        return (
          <FlowOverviewPage
            flowId="inventory"
            tourTargetId={activeTourTargetId}
            onOpenEmployeeProfile={openEmployeeProfile}
          />
        );
      case 'inventory-cases':
        return (
          <CasesPage
            flowId="inventory"
            cycleRan={cycleRan}
            cases={cases}
            tourTargetId={activeTourTargetId}
            onResolveCase={handleResolveCase}
            onOpenEmployeeProfile={openEmployeeProfile}
          />
        );
      case 'inventory-employees':
        return (
          <DigitalEmployeesPage
            flowId="inventory"
            cycleRan={cycleRan}
            emergencyStop={emergencyStop}
            faults={faults}
            tourTargetId={activeTourTargetId}
            onOpenEmployeeProfile={openEmployeeProfile}
          />
        );
      case 'inventory-brief':
        return (
          <BriefPage
            flowId="inventory"
            businessDay={businessDay}
            cycleRan={cycleRan}
            tourTargetId={activeTourTargetId}
          />
        );
      case 'ask':
      case 'inventory-ask':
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
        return (
          <CasesPage
            flowId="source-to-pay"
            cycleRan={cycleRan}
            cases={cases}
            tourTargetId={activeTourTargetId}
            onResolveCase={handleResolveCase}
            onOpenEmployeeProfile={openEmployeeProfile}
          />
        );
      case 's2p-employees':
        return (
          <DigitalEmployeesPage
            flowId="source-to-pay"
            cycleRan={cycleRan}
            emergencyStop={emergencyStop}
            faults={faults}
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
      case 'tc-flow':
        return (
          <TradeComplianceFlowPage
            cycleRan={cycleRan}
            tourTargetId={activeTourTargetId}
            onNavigate={navigate}
            onOpenEmployeeProfile={openEmployeeProfile}
          />
        );
      case 'tc-cases':
        return (
          <CasesPage
            flowId="trade-compliance"
            cycleRan={cycleRan}
            cases={cases}
            tourTargetId={activeTourTargetId}
            onResolveCase={handleResolveCase}
            onOpenEmployeeProfile={openEmployeeProfile}
          />
        );
      case 'tc-employees':
        return (
          <DigitalEmployeesPage
            flowId="trade-compliance"
            cycleRan={cycleRan}
            emergencyStop={emergencyStop}
            faults={faults}
            tourTargetId={activeTourTargetId}
            onOpenEmployeeProfile={openEmployeeProfile}
          />
        );
      case 'tc-brief':
        return (
          <BriefPage
            flowId="trade-compliance"
            businessDay={businessDay}
            cycleRan={cycleRan}
            tourTargetId={activeTourTargetId}
          />
        );
      case 'supervisor':
        return (
          <SupervisorPage
            cycleRan={cycleRan}
            emergencyStop={emergencyStop}
            faults={faults}
            proposalDecisions={proposalDecisions}
            processScope={effectiveProcess}
            tourTargetId={activeTourTargetId}
            onOpenEmployeeProfile={openEmployeeProfile}
          />
        );
      case 'directory':
        return (
          <DirectoryPage
            processScope={effectiveProcess}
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
            processScope={effectiveProcess}
            onToggleEmergencyStop={() => setEmergencyStop((prev) => !prev)}
            canAccessIntegrations={
              currentUser.role.toLowerCase() === 'admin' ||
              currentUser.role.toLowerCase() === 'engineer' ||
              currentUser.role.toLowerCase() === 'auditor' ||
              currentUser.role.toLowerCase() === 'cfo'
            }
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
            processScope={effectiveProcess}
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
            processScope={effectiveProcess}
            tourTargetId={activeTourTargetId}
          />
        );
      case 'logs':
        return (
          <LogsPage
            cycleRan={cycleRan}
            processScope={effectiveProcess}
            extraLogs={customLogs}
            tourTargetId={activeTourTargetId}
          />
        );
      case 'architecture':
        return <ArchitecturePage tourTargetId={activeTourTargetId} />;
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

  return (
    <>
      <Shell
        currentRoute={currentRoute}
        onNavigate={navigate}
        currentUser={currentUser}
        businessDay={businessDay}
        inboxCount={inboxCount}
        emergencyStop={emergencyStop}
        processScope={effectiveProcess}
        processLocked={processLocked}
        onChangeProcessScope={handleChangeProcessScope}
        tourTracks={TOUR_TRACKS}
        tourMenuOpen={tourMenuOpen}
        onToggleTourMenu={() => setTourMenuOpen((prev) => !prev)}
        onCloseTourMenu={() => setTourMenuOpen(false)}
        onSelectTour={handleSelectTour}
        onOpenDemoControls={() => setDemoDrawerOpen(true)}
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
        faults={faults}
        onGoToDay2={handleGoToDay2}
        onRunCycle={handleRunCycle}
        onSetLlmMode={setLlmMode}
        onSetDataSource={setDataSource}
        onToggleFault={(key) => setFaults((prev) => ({ ...prev, [key]: !prev[key] }))}
        onResetDemo={handleResetDemo}
      />

      <TourOverlay
        open={tourOpen}
        track={activeTourTrack}
        stepIndex={tourStepIndex}
        onStepChange={handleTourStepChange}
        onPickAnotherTour={handlePickAnotherTour}
        onClose={handleCloseTour}
      />

      <CaseDecisionModal
        operationalCase={cases.find((c) => c.id === activeCaseModalId) ?? null}
        currentUser={currentUser}
        onClose={() => setActiveCaseModalId(null)}
        onDecide={handleDecideCase}
        onOpenEmployeeProfile={openEmployeeProfile}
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
