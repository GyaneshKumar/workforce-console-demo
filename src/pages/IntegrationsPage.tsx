import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Download,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { DepartmentFilter, DepartmentFilterRow } from '../components/DepartmentFilterRow';
import {
  AccessLevelPill,
  ConnectorStatusBadge,
  McpStatusBadge,
  ToolResultBadge,
  UptimeSparkline,
} from '../components/integrations/IntegrationsShared';
import { LiveSandboxPanel } from '../components/integrations/LiveSandboxPanel';
import { McpServerDrawer } from '../components/integrations/McpServerDrawer';
import { useModalFocus } from '../components/useModalFocus';
import { RegisterMcpModal } from '../components/integrations/RegisterMcpModal';
import { holdsRole } from '../access/can';
import { toolAccessConflicts } from '../access/toolConflicts';
import { ROLES_BY_ID } from '../data/access/roles';
import { canOpenRoute, canUseControl } from '../access/screens';
import {
  getNativeConnectors,
  NATIVE_STATUS_LABEL,
  NATIVE_CONNECTOR_CATEGORIES,
} from '../data/nativeConnectors';
import { FLOWS } from '../data/mockData';
import {
  AccessLevel,
  DataSource,
  DigitalEmployeeRecord,
  McpLifecycleStatus,
  McpServerRecord,
  NativeConnectorRecord,
  PersonProfile,
  RouteId,
  SystemConnector,
  ToolCallLogEntry,
} from '../types/console';
import { pluralize, formatProcessLabel } from '../utils/format';
import { handleTabListKeyDown } from '../utils/tabListKeys';

export type IntegrationsTabId = 'native' | 'connectors' | 'mcp' | 'access' | 'health';

interface IntegrationsPageProps {
  currentUser: PersonProfile;
  initialTab?: IntegrationsTabId;
  dataSource?: DataSource;
  connectors: SystemConnector[];
  mcpServers: McpServerRecord[];
  accessMatrix: Record<string, Record<string, AccessLevel>>;
  toolCalls: ToolCallLogEntry[];
  onTestConnector?: (connectorId: string) => void;
  onDisableConnector: (connectorId: string) => void;
  /** K9: per connector id, the line naming its open lifecycle proposal and who approves it. */
  openConnectorProposals: Record<string, string>;
  onRegisterMcpServer: (server: McpServerRecord) => void;
  onMcpLifecycleAction: (
    serverId: string,
    nextStatus: McpLifecycleStatus,
    actionLabel: string,
    reason: string
  ) => void;
  onUpdateAccessCell: (
    employeeId: string,
    serverId: string,
    nextLevel: AccessLevel,
    reason: string
  ) => void;
  onNavigate: (route: RouteId) => void;
  onOpenEmployeeProfile?: (employeeIdOrTitle: string) => void;
  tourTargetId?: string;
  /** K19: false outside the sample, where the seeded story's systems are not connected. */
  seededSystemsConnected?: boolean;
  /**
   * QA (connectors per workspace): the digital employees assigned in the active workspace. Omitted
   * in the sample, where the seeded roster is assigned; every tab lists only these.
   */
  assignedEmployeeIds?: readonly string[];
  /** Iris 9 Dec point 7: "Systems left out at set-up" for a new organisation, at the top of the page. */
  connectAnother?: React.ReactNode;
  /** QA item 7: connection-test results saved with the active workspace. */
  savedTestResults?: Record<string, { ok: boolean; message: string; checkedAt: string }>;
  onSaveTestResult?: (connectorId: string, result: { ok: boolean; message: string; checkedAt: string }) => void;
}

function nativeStatusDot(status: NativeConnectorRecord['status']): string {
  if (status === 'Live sandbox') return 'wc-dot-sage';
  if (status === 'Next in plan') return 'wc-dot-navy';
  if (status === 'On request' || status === 'Planned') return 'wc-dot-tan';
  return 'wc-dot-navy';
}

const SERVER_CAPABILITY_HINTS: Record<string, string> = {
  'mcp-supplier-master': 'onboarding write',
  'mcp-invoice-match': 'propose match',
  'mcp-payments-file': 'create payment proposal',
  'mcp-payment-release': 'release payment',
  'mcp-document-intake': 'extract fields',
  'mcp-sanctions-screening': 'read watchlist',
};

export const IntegrationsPage: React.FC<IntegrationsPageProps> = ({
  currentUser,
  initialTab = 'native',
  dataSource = 'Seeded',
  connectors,
  mcpServers,
  accessMatrix,
  toolCalls,
  onDisableConnector,
  openConnectorProposals,
  onRegisterMcpServer,
  onMcpLifecycleAction,
  onUpdateAccessCell,
  onNavigate,
  onOpenEmployeeProfile,
  tourTargetId,
  seededSystemsConnected = true,
  assignedEmployeeIds,
  connectAnother,
  savedTestResults,
  onSaveTestResult,
}) => {
  // Access spec section 8, K3: integrations.view opens the page; integrations.manage changes it.
  const viewAccess = canOpenRoute(currentUser, 'integrations');
  const canView = viewAccess.allowed;
  const manageAccess = canUseControl(currentUser, 'manageIntegrations');
  const canManage = manageAccess.allowed;
  const isReadOnly = !canManage;

  const [activeTab, setActiveTab] = useState<IntegrationsTabId>(initialTab);
  // Review item M7: native connector status is honest (Live sandbox, Next in plan, Planned, On request)
  // in every workspace, so no status depends on whether the seeded systems are connected (K19).
  const nativeConnectors = useMemo(() => getNativeConnectors(dataSource), [dataSource]);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (tourTargetId === 'tour-integrations-native') {
      setActiveTab('native');
    }
  }, [tourTargetId]);

  // Tab 0: Native connectors state
  const [selectedNativeId, setSelectedNativeId] = useState<string | null>(null);

  // Tab 1: Connectors state
  const [selectedConnectorId, setSelectedConnectorId] = useState<string | null>(null);
  const [testResultByConn, setTestResultByConn] = useState<
    Record<string, { ok: boolean; message: string; checkedAt: string }>
  >(() => savedTestResults ?? {});
  const [confirmDisableConnId, setConfirmDisableConnId] = useState<string | null>(null);

  // Tab 2: MCP servers state
  const [expandedToolRows, setExpandedToolRows] = useState<Record<string, boolean>>({});
  const [selectedMcpId, setSelectedMcpId] = useState<string | null>(null);
  const [registerOpen, setRegisterOpen] = useState<boolean>(false);

  // Tab 3: Access matrix state
  const [accessDeptFilter, setAccessDeptFilter] = useState<DepartmentFilter>('All');
  const [editingCell, setEditingCell] = useState<{
    employee: DigitalEmployeeRecord;
    server: McpServerRecord;
    currentLevel: AccessLevel;
  } | null>(null);
  const [proposedAccessLevel, setProposedAccessLevel] = useState<AccessLevel>('None');
  const [accessChangeReason, setAccessChangeReason] = useState<string>('');

  // Tab 4: Health & logs state
  const [healthResultFilter, setHealthResultFilter] = useState<'All' | ToolCallLogEntry['result']>(
    'All'
  );

  // Restricted access gate for other roles
  if (!canView) {
    return (
      <section className="wc-card p-8 max-w-xl space-y-3">
        <div className="flex items-center gap-2.5">
          <Lock size={18} />
          <h2 className="font-display text-[20px] font-medium">
            This page is not available to you
          </h2>
        </div>
        <p className="text-[15px]" style={{ color: 'var(--wc-navy-muted)' }}>
          {viewAccess.reason}
        </p>
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="px-4 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer"
        >
          Return to Home
        </button>
      </section>
    );
  }

  const allEmployees = useMemo(
    () => FLOWS['source-to-pay'].activeEmployees.filter((e) => !assignedEmployeeIds || assignedEmployeeIds.includes(e.id)),
    [assignedEmployeeIds]
  );
  const assignedNames = useMemo(() => new Set(allEmployees.map((e) => e.name)), [allEmployees]);

  const scopedConnectors = useMemo(
    () => connectors.filter((c) => c.usedBy.includes('source-to-pay')),
    [connectors]
  );

  const scopedMcpServers = useMemo(
    () => mcpServers.filter((s) => s.process === 'source-to-pay'),
    [mcpServers]
  );

  const approvedServersForAccess = useMemo(
    () => mcpServers.filter((s) => s.status === 'Approved' && s.process === 'source-to-pay'),
    [mcpServers]
  );
  // QA item 3: the Access tab's columns and count come from the workspace's own connectors. In the
  // sample those are its approved connectors; in a new organisation, the systems its set-up connected
  // and their owners approved, with the access chosen there (changed through set-up, not here).
  const accessColumns: { id: string; name: string; hint: string; server: McpServerRecord | null }[] = useMemo(
    () =>
      seededSystemsConnected
        ? approvedServersForAccess.map((srv) => ({ id: srv.id, name: srv.name, hint: SERVER_CAPABILITY_HINTS[srv.id] ?? srv.tools[0]?.name ?? 'tool', server: srv }))
        : scopedConnectors.filter((c) => c.status === 'Connected' || c.status === 'Degraded').map((c) => ({ id: c.id, name: c.name, hint: c.kind, server: null })),
    [seededSystemsConnected, approvedServersForAccess, scopedConnectors]
  );

  const filteredAccessEmployees = useMemo(
    () =>
      allEmployees.filter(
        (emp) => accessDeptFilter === 'All' || emp.department === accessDeptFilter
      ),
    [allEmployees, accessDeptFilter]
  );

  const selectedNativeConnector: NativeConnectorRecord | null =
    nativeConnectors.find((nc) => nc.id === selectedNativeId) ?? null;

  const selectedConnector =
    connectors.find((c) => c.id === selectedConnectorId) ?? null;

  const selectedMcpServer =
    mcpServers.find((s) => s.id === selectedMcpId) ?? null;

  // Focus into each panel on open, Tab kept inside, Escape closes, focus back on close (UI-15).
  const nativePanelRef = useModalFocus<HTMLDivElement>(Boolean(selectedNativeConnector), () =>
    setSelectedNativeId(null)
  );
  const connectorPanelRef = useModalFocus<HTMLDivElement>(Boolean(selectedConnector), () => {
    setSelectedConnectorId(null);
    setConfirmDisableConnId(null);
  });
  const accessEditorRef = useModalFocus<HTMLDivElement>(Boolean(editingCell), () => setEditingCell(null));

  const handleRunTestConnection = (conn: SystemConnector) => {
    const nowTime = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const ok = conn.status === 'Connected' || conn.status === 'Degraded';
    const message =
      conn.status === 'Connected'
        ? `Handshake succeeded in 142 ms · ${pluralize(conn.scopesGranted.length, 'scope')} verified.`
        : conn.status === 'Degraded'
          ? 'Connected with elevated latency (1,980 ms). Sandbox retry succeeded.'
          : conn.status === 'Disconnected'
            ? 'Connection disabled by administrator.'
            : 'Credentials not configured in vault.';

    setTestResultByConn((prev) => ({
      ...prev,
      [conn.id]: { ok, message, checkedAt: nowTime },
    }));
    onSaveTestResult?.(conn.id, { ok, message, checkedAt: nowTime });
  };

  // K9: segregation of duties on tool access is a block, from the conflict pairs (R7).
  const editingCheck = editingCell
    ? toolAccessConflicts(
        editingCell.employee,
        accessMatrix[editingCell.employee.id] ?? {},
        editingCell.server.id,
        proposedAccessLevel
      )
    : { blocks: [], flags: [] };
  const editingWarnings = editingCell
    ? [
        ...editingCheck.flags,
        ...(editingCell.employee.autonomy === 'Reports only' && (proposedAccessLevel === 'Write' || proposedAccessLevel === 'Propose')
          ? [`Governance limit warning: ${editingCell.employee.name} is set to "Reports only" in Governance; granting "${proposedAccessLevel}" exceeds its limit.`]
          : []),
      ]
    : [];

  // Health & logs filtering
  const healthConnectors = scopedConnectors;
  const healthServers = scopedMcpServers;

  const filteredToolCalls = useMemo(
    () =>
      toolCalls.filter(
        (tc) =>
          tc.process === 'source-to-pay' &&
          (healthResultFilter === 'All' || tc.result === healthResultFilter)
      ),
    [toolCalls, healthResultFilter]
  );

  const handleExportCsv = () => {
    const header = ['Time', 'Employee', 'Server', 'Tool', 'Mode', 'Result', 'Linked Case', 'Process', 'Department'];
    const rows = filteredToolCalls.map((tc) => [
      tc.time,
      tc.employee,
      tc.server,
      tc.tool,
      tc.mode,
      tc.result,
      tc.linkedCase,
      formatProcessLabel(tc.process),
      tc.department,
    ]);
    const csv = [header, ...rows]
      .map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'workforce-console-tool-calls.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Iris 9 Dec point 7: systems left out at set-up, above the catalogue: the one thing here that needs action. */}
      {connectAnother}
      {/* Intro & Tab Bar Card */}
      <section className="wc-card p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <p className="text-[15px] max-w-3xl" style={{ color: 'var(--wc-navy-muted)' }}>
            The systems and native connectors digital employees can use, who approved them, and what each may do.
          </p>
          {isReadOnly && (
            <span
              className="px-3 py-1 text-[13px] font-medium wc-control shrink-0"
              style={{
                backgroundColor: 'transparent',
                border: '1px solid var(--wc-border)',
                color: 'var(--wc-navy-muted)',
              }}
              title={manageAccess.reason}
            >
              {holdsRole(currentUser, 'auditor')
                ? 'Read-only auditor view'
                : 'Read-only oversight view'}
            </span>
          )}
        </div>

        {/* Neutral Segmented Control Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="inline-flex flex-wrap p-1 wc-control gap-1"
            role="tablist"
            onKeyDown={handleTabListKeyDown}
            aria-label="Integrations sections"
            style={{ backgroundColor: 'transparent', border: '1px solid var(--wc-border)' }}
          >
            {(
              [
                { id: 'native', label: 'Native connectors' },
                { id: 'connectors', label: 'Connectors' },
                { id: 'mcp', label: 'Agent tools' },
                { id: 'access', label: 'Access' },
                { id: 'health', label: 'Health and logs' },
              ] as Array<{ id: IntegrationsTabId; label: string }>
            ).map((t) => {
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(t.id)}
                  className="px-4 py-1.5 text-[13px] font-medium wc-control cursor-pointer transition-colors whitespace-nowrap"
                  style={{
                    backgroundColor: active ? 'var(--wc-primary)' : 'transparent',
                    color: active ? 'var(--wc-card)' : 'var(--wc-navy)',
                  }}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          {activeTab === 'mcp' && !isReadOnly && (
            <button
              type="button"
              onClick={() => setRegisterOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-medium wc-btn-primary cursor-pointer"
            >
              <Plus size={16} />
              <span>Register native connector</span>
            </button>
          )}
        </div>
      </section>

      {/* TAB 0: NATIVE CONNECTORS */}
      {activeTab === 'native' && (() => {
        const renderNativeTile = (nc: (typeof nativeConnectors)[number]) => {
          const dotClass = nativeStatusDot(nc.status);
          return (
            <button
              key={nc.id}
              type="button"
              onClick={() => setSelectedNativeId(nc.id)}
              className="text-left p-4 wc-control transition-colors hover:bg-[var(--wc-hover)] cursor-pointer flex flex-col justify-between gap-3 min-w-0"
              style={{
                backgroundColor: 'var(--wc-card)',
                border: '1px solid var(--wc-border)',
              }}
            >
              <div className="space-y-2.5 min-w-0">
                <div className="flex items-start justify-between gap-2.5 min-w-0">
                  <span
                    aria-hidden="true"
                    className="w-9 h-9 rounded-[10px] inline-flex items-center justify-center text-[12px] font-semibold tracking-tight shrink-0"
                    style={{
                      backgroundColor: 'var(--wc-card)',
                      border: '1px solid var(--wc-navy)',
                      color: 'var(--wc-navy)',
                    }}
                  >
                    {nc.initials}
                  </span>
                  <span className="wc-badge shrink-0">
                    <span className={`wc-dot ${dotClass}`} aria-hidden="true" />
                    <span>{NATIVE_STATUS_LABEL[nc.status]}</span>
                  </span>
                </div>

                <div className="min-w-0 space-y-0.5">
                  <div className="text-[15px] font-medium leading-snug wc-wrap-anywhere">
                    {nc.name}
                  </div>
                  <div className="text-[12px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                    {nc.category}
                  </div>
                </div>

                <div className="min-w-0 space-y-0.5">
                  <div className="text-[11px] font-medium" style={{ color: 'var(--wc-navy-subtle)' }}>
                    What digital employees use it for
                  </div>
                  <p className="text-[13px] leading-snug wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                    {nc.usedFor}
                  </p>
                </div>
              </div>
            </button>
          );
        };

        const firstCategory = NATIVE_CONNECTOR_CATEGORIES[0];
        const firstCategoryItems = nativeConnectors.filter((c) => c.category === firstCategory);
        const firstRowItems = firstCategoryItems.slice(0, 4);
        const remainingFirstCategoryItems = firstCategoryItems.slice(4);
        const otherCategories = NATIVE_CONNECTOR_CATEGORIES.slice(1);

        return (
          <section className="wc-card p-6 space-y-6">
            {dataSource === 'Live sandbox' && <LiveSandboxPanel />}
            {/* Spotlight region for Tour Stop 8: tab header + first row of connector tiles */}
            <div data-tour="tour-integrations-native" className="space-y-5">
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <h2 className="font-display text-[20px] font-medium wc-wrap-anywhere">
                      Native connectors
                    </h2>
                    <p className="text-[15px] max-w-3xl wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                      The systems the console is built to connect to. Today one is connected: Odoo, playing Norvik's ERP, in the Live sandbox. The rest are planned or on request, and the seeded story runs in the browser without them. Digital employees will read and write through them under the same permissions as people.
                    </p>
                  </div>
                  <span className="text-[13px] tabular-nums shrink-0" style={{ color: 'var(--wc-navy-muted)' }}>
                    {pluralize(nativeConnectors.length, 'system')}
                  </span>
                </div>

                {/* PR 17 item 4: in a new organisation, the systems it connected (in set-up or later) lead the default view. */}
                {!seededSystemsConnected && scopedConnectors.length > 0 && (
                  <div className="space-y-2" aria-label="Connected in this organisation">
                    <h3 className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                      Connected in this organisation · {scopedConnectors.length}
                    </h3>
                    <ul className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
                      {scopedConnectors.map((c) => (
                        <li key={c.id} className="p-4 wc-control min-w-0 space-y-1.5" style={{ backgroundColor: 'var(--wc-card)', border: '1px solid var(--wc-border)' }}>
                          <div className="text-[14px] font-medium wc-wrap-anywhere">{c.name}</div>
                          <span className={`wc-chip ${c.status === 'Connected' ? 'wc-chip-ok' : 'wc-chip-neutral'}`}>{c.status}</span>
                          <div className="text-[12.5px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                            {c.owner ? `Approved by the ${c.owner} · ` : ''}
                            {c.lastSync}
                          </div>
                          <button type="button" onClick={() => setActiveTab('connectors')} className="text-[12.5px] font-semibold cursor-pointer" style={{ color: 'var(--wc-primary)' }}>
                            Open in Connectors
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* One-line diagram strip */}
                <div
                  className="px-4 py-3 wc-control flex flex-wrap items-center gap-2 text-[13px] font-medium"
                  style={{
                    backgroundColor: 'var(--wc-surface-subtle)',
                    border: '1px solid var(--wc-border)',
                    color: 'var(--wc-navy)',
                  }}
                  aria-label="Integration flow: Your systems to Native connectors to Digital employees to People decide"
                >
                  <span>Your systems</span>
                  <span aria-hidden="true" style={{ color: 'var(--wc-navy-muted)' }}>-&gt;</span>
                  <span>Native connectors</span>
                  <span aria-hidden="true" style={{ color: 'var(--wc-navy-muted)' }}>-&gt;</span>
                  <span>Digital employees</span>
                  <span aria-hidden="true" style={{ color: 'var(--wc-navy-muted)' }}>-&gt;</span>
                  <span>People decide</span>
                </div>
              </div>

              <div className="space-y-3">
                <div
                  className="flex items-center justify-between gap-2 pb-1.5"
                  style={{ borderBottom: '1px solid var(--wc-border)' }}
                >
                  <h3 className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                    {firstCategory}
                  </h3>
                  <span className="text-[12px] tabular-nums" style={{ color: 'var(--wc-navy-muted)' }}>
                    {pluralize(firstCategoryItems.length, 'connector')}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
                  {firstRowItems.map(renderNativeTile)}
                </div>
              </div>
            </div>

            {remainingFirstCategoryItems.length > 0 && (
              <div className="-mt-2.5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
                {remainingFirstCategoryItems.map(renderNativeTile)}
              </div>
            )}

            {/* Remaining category connector grids */}
            <div className="space-y-6">
              {otherCategories.map((category) => {
                const items = nativeConnectors.filter((c) => c.category === category);
                return (
                  <div key={category} className="space-y-3">
                    <div
                      className="flex items-center justify-between gap-2 pb-1.5"
                      style={{ borderBottom: '1px solid var(--wc-border)' }}
                    >
                      <h3 className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                        {category}
                      </h3>
                      <span className="text-[12px] tabular-nums" style={{ color: 'var(--wc-navy-muted)' }}>
                        {pluralize(items.length, 'connector')}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
                      {items.map(renderNativeTile)}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Compatibility footer note */}
            <p
              className="text-[12px] pt-3 wc-wrap-anywhere"
              style={{ color: 'var(--wc-navy-muted)', borderTop: '1px solid var(--wc-border)' }}
            >
              Product names are trademarks of their owners and are shown to indicate compatibility.
            </p>
          </section>
        );
      })()}

      {/* TAB 1: CONNECTORS */}
      {activeTab === 'connectors' && (
        <section className="wc-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="font-display text-[20px] font-medium wc-wrap-anywhere">Business system connectors</h2>
              <p className="text-[13px] mt-0.5 wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                Norvik's own connections. The ERP is Odoo, connected for real in the Live sandbox; the supplier portal, bank and e-sign rows are seeded and illustrative. Click a row to inspect granted scopes, run a connection test, or disable access.
              </p>
            </div>
            <span className="text-[13px] tabular-nums shrink-0" style={{ color: 'var(--wc-navy-muted)' }}>
              {pluralize(scopedConnectors.length, 'connector')}
            </span>
          </div>

          <div className="wc-table-wrap">
            <table className="wc-table">
              <thead>
                <tr>
                  <th className="py-2.5 pr-4 wc-sticky-col min-w-[180px]">Name</th>
                  <th className="py-2.5 pr-4 min-w-[110px]">Kind</th>
                  <th className="py-2.5 pr-4 min-w-[160px]">Environment</th>
                  <th className="py-2.5 pr-4 min-w-[160px]">Auth method</th>
                  <th className="py-2.5 pr-4 min-w-[140px]">Status</th>
                  <th className="py-2.5 pr-4 min-w-[110px]">Last sync</th>
                  <th className="py-2.5 pr-4 min-w-[180px]">Used by</th>
                  <th className="py-2.5 min-w-[140px]">Owner</th>
                </tr>
              </thead>
              <tbody>
                {scopedConnectors.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-4 text-[13px]" style={{ color: 'var(--wc-navy-muted)' }}>
                      No system is connected yet. Systems are connected in set-up stage 3, Systems, on Organisation.
                    </td>
                  </tr>
                )}
                {scopedConnectors.map((conn) => (
                  <tr
                    key={conn.id}
                    onClick={() => setSelectedConnectorId(conn.id)}
                    className="cursor-pointer transition-colors wc-row-clickable"
                  >
                    <td className="py-3.5 pr-4 font-medium wc-sticky-col min-w-[180px] whitespace-nowrap">
                      {/* The row opens on click; the name is the keyboard way in (UI-15). */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedConnectorId(conn.id);
                        }}
                        className="font-medium text-left cursor-pointer hover:underline underline-offset-2"
                      >
                        {conn.name}
                      </button>
                    </td>
                    <td className="py-3.5 pr-4 min-w-[110px] whitespace-nowrap">{conn.kind}</td>
                    <td className="py-3.5 pr-4 min-w-[160px]">{conn.environment}</td>
                    <td className="py-3.5 pr-4 min-w-[160px]">{conn.authMethod}</td>
                    <td className="py-3.5 pr-4 min-w-[140px] whitespace-nowrap">
                      <ConnectorStatusBadge status={conn.status} />
                    </td>
                    <td
                      className="py-3.5 pr-4 min-w-[110px] whitespace-nowrap tabular-nums"
                      style={{ color: 'var(--wc-navy-muted)' }}
                    >
                      {conn.lastSync}
                    </td>
                    <td className="py-3.5 pr-4 min-w-[180px]">
                      <div className="flex items-center gap-1.5 whitespace-nowrap">
                        {conn.usedBy.map((flow) => (
                          <span key={flow} className="wc-badge-data">
                            {formatProcessLabel(flow)}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3.5 min-w-[140px]">{conn.owner}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 2: MCP SERVERS */}
      {activeTab === 'mcp' && (
        <section className="wc-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="font-display text-[20px] font-medium">Agent tools</h2>
              <p className="text-[13px] mt-0.5" style={{ color: 'var(--wc-navy-muted)' }}>
                Expand actions inline or select a connector to review access, actions, and approval history.
              </p>
            </div>
            <span className="text-[13px] tabular-nums shrink-0" style={{ color: 'var(--wc-navy-muted)' }}>
              {pluralize(scopedMcpServers.length, 'connector')}
            </span>
          </div>

          <div className="wc-table-wrap">
            <table className="wc-table">
              <thead>
                <tr>
                  <th className="py-2.5 pr-4 wc-sticky-col min-w-[180px]">Name</th>
                  <th className="py-2.5 pr-4 min-w-[240px]">Purpose</th>
                  <th className="py-2.5 pr-4 min-w-[140px]">Owner team</th>
                  <th className="py-2.5 pr-4 min-w-[110px]">Transport</th>
                  <th className="py-2.5 pr-4 min-w-[120px]">Tools exposed</th>
                  <th className="py-2.5 pr-4 min-w-[120px]">Classification</th>
                  <th className="py-2.5 pr-4 min-w-[140px]">Status</th>
                  <th className="py-2.5 pr-4 min-w-[110px]">Version</th>
                  <th className="py-2.5 min-w-[110px]">Last used</th>
                </tr>
              </thead>
              <tbody>
                {scopedMcpServers.map((srv) => {
                  const isExpanded = Boolean(expandedToolRows[srv.id]);
                  return (
                    <React.Fragment key={srv.id}>
                      <tr
                        onClick={() => setSelectedMcpId(srv.id)}
                        className="cursor-pointer transition-colors wc-row-clickable"
                      >
                        <td className="py-3.5 pr-4 font-medium wc-sticky-col min-w-[180px] whitespace-nowrap align-top">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedMcpId(srv.id);
                            }}
                            className="font-medium text-left cursor-pointer hover:underline underline-offset-2"
                          >
                            {srv.name}
                          </button>
                        </td>
                        <td className="py-3.5 pr-4 min-w-[240px] max-w-[340px] align-top">
                          <div className="line-clamp-2" title={srv.purpose}>
                            {srv.purpose}
                          </div>
                        </td>
                        <td className="py-3.5 pr-4 min-w-[140px] align-top">{srv.ownerTeam}</td>
                        <td className="py-3.5 pr-4 min-w-[110px] whitespace-nowrap align-top">{srv.transport}</td>
                        <td
                          className="py-3.5 pr-4 min-w-[120px] whitespace-nowrap align-top"
                          onClick={(e) => {
                            e.stopPropagation();
                            setExpandedToolRows((prev) => ({
                              ...prev,
                              [srv.id]: !prev[srv.id],
                            }));
                          }}
                        >
                          <button
                            type="button"
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[13px] font-medium wc-btn-outline cursor-pointer whitespace-nowrap"
                            aria-expanded={isExpanded}
                          >
                            {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                            <span>{pluralize(srv.tools.length, 'tool')}</span>
                          </button>
                        </td>
                        <td className="py-3.5 pr-4 min-w-[120px] whitespace-nowrap align-top">
                          {srv.dataClassification}
                        </td>
                        <td className="py-3.5 pr-4 min-w-[140px] whitespace-nowrap align-top">
                          <McpStatusBadge status={srv.status} />
                        </td>
                        <td className="py-3.5 pr-4 min-w-[110px] whitespace-nowrap tabular-nums align-top">
                          {srv.version}
                        </td>
                        <td
                          className="py-3.5 min-w-[110px] whitespace-nowrap tabular-nums align-top"
                          style={{ color: 'var(--wc-navy-muted)' }}
                        >
                          {srv.lastUsed}
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr>
                          <td
                            colSpan={9}
                            className="py-3 px-4"
                            style={{ backgroundColor: 'var(--wc-surface-subtle)' }}
                          >
                            <div className="space-y-1.5">
                              <div className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                                Tools exposed by {srv.name}:
                              </div>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                {srv.tools.map((tool) => (
                                  <div
                                    key={tool.id}
                                    className="p-3 wc-control flex items-start justify-between gap-3 min-w-0"
                                    style={{
                                      backgroundColor: 'var(--wc-card)',
                                      border: '1px solid var(--wc-border)',
                                    }}
                                  >
                                    <div className="min-w-0">
                                      <div className="text-[13px] font-medium whitespace-nowrap">{tool.name}</div>
                                      <div className="text-[13px]" style={{ color: 'var(--wc-navy-muted)' }}>
                                        {tool.description}
                                      </div>
                                    </div>
                                    {tool.mode === 'write' ? (
                                      <span className="wc-badge shrink-0">
                                        <span className="wc-dot wc-dot-tan" aria-hidden="true" />
                                        <span>write</span>
                                      </span>
                                    ) : (
                                      <span className="wc-badge-data shrink-0">read</span>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 3: ACCESS MATRIX */}
      {activeTab === 'access' && (
        <section className="wc-card p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 className="font-display text-[20px] font-medium">Digital employee tool access</h2>
              <p className="text-[13px] mt-0.5" style={{ color: 'var(--wc-navy-muted)' }}>
                {seededSystemsConnected
                  ? 'Select any cell to propose a change with a reason. Segregation of duties is checked first, and the owner of the role approves it.'
                  : 'Each assigned digital employee reaches the systems it needs, with the access chosen and approved in set-up. Changing it here opens once this organisation has its own connector registry.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('governance')}
              className="text-[13px] font-medium underline underline-offset-4 cursor-pointer text-left"
              style={{ color: 'var(--wc-navy)' }}
            >
              Applies per digital employee limit set in Governance
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <DepartmentFilterRow value={accessDeptFilter} onChange={setAccessDeptFilter} />
            <span className="text-[13px] tabular-nums" style={{ color: 'var(--wc-navy-muted)' }}>
              {pluralize(filteredAccessEmployees.length, 'digital employee')} · {pluralize(accessColumns.length, 'approved connector')}
            </span>
          </div>

          <div className="wc-table-wrap">
            <table className="wc-table">
              <thead>
                <tr>
                  <th className="py-2.5 pr-4 wc-sticky-col min-w-[200px]">Digital employee (job title)</th>
                  <th className="py-2.5 pr-4 min-w-[120px]">Department</th>
                  {accessColumns.map((srv) => (
                    <th key={srv.id} className="py-2.5 pr-4 min-w-[170px] whitespace-nowrap">
                      <div className="whitespace-nowrap">{srv.name}</div>
                      <div className="text-[13px] font-normal whitespace-nowrap" style={{ color: 'var(--wc-navy-muted)' }}>
                        {srv.hint}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredAccessEmployees.length === 0 ? (
                  <tr>
                    <td
                      colSpan={2 + accessColumns.length}
                      className="py-6 text-center text-[15px]"
                      style={{ color: 'var(--wc-navy-muted)' }}
                    >
                      {assignedEmployeeIds && assignedEmployeeIds.length === 0
                        ? 'No digital employee is assigned in this organisation yet. Set-up assigns them in Digital employees.'
                        : 'No digital employees match the selected process and department.'}
                    </td>
                  </tr>
                ) : (
                  filteredAccessEmployees.map((emp) => (
                    <tr key={emp.id}>
                      <td className="py-3.5 pr-4 wc-sticky-col min-w-[200px]">
                        <div className="font-medium text-[15px] whitespace-nowrap">{emp.name}</div>
                        <div className="text-[13px] whitespace-nowrap" style={{ color: 'var(--wc-navy-muted)' }}>
                          {emp.role} · {formatProcessLabel(emp.process)}
                        </div>
                      </td>
                      <td className="py-3.5 pr-4 min-w-[120px] whitespace-nowrap">{emp.department}</td>
                      {accessColumns.map(({ server: srv, ...col }) => {
                        const level = accessMatrix[emp.id]?.[col.id] ?? 'None';
                        return (
                          <td key={col.id} className="py-3.5 pr-4 min-w-[170px] whitespace-nowrap">
                            {isReadOnly || !srv ? (
                              <AccessLevelPill level={level} />
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCell({ employee: emp, server: srv, currentLevel: level });
                                  setProposedAccessLevel(level);
                                  setAccessChangeReason('');
                                }}
                                className="cursor-pointer transition-opacity hover:opacity-80"
                                title={`Edit ${emp.name} access on ${srv.name}`}
                              >
                                <AccessLevelPill level={level} />
                              </button>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 4: HEALTH AND LOGS */}
      {activeTab === 'health' && (
        <div className="space-y-5">
          <section className="wc-card p-6 space-y-5">
            <h2 className="font-display text-[20px] font-medium">Connector and native connector health</h2>

            {/* Connectors Health */}
            <div className="space-y-2.5">
              <div className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                Business system connectors ({healthConnectors.length})
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {healthConnectors.map((conn) => (
                  <article key={conn.id} className="wc-tile-cream p-4 space-y-2.5 min-w-0">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[15px] font-medium">{conn.name}</div>
                        <div className="text-[13px]" style={{ color: 'var(--wc-navy-muted)' }}>
                          {conn.kind} · {conn.department}
                        </div>
                      </div>
                      <ConnectorStatusBadge status={conn.status} />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <UptimeSparkline series={conn.uptimeSeries} />
                      <div className="text-right text-[13px] tabular-nums">
                        <div>
                          Calls today: <span className="font-medium">{conn.callsToday}</span>
                        </div>
                        <div style={{ color: 'var(--wc-navy-muted)' }}>
                          Error rate: {conn.errorRate}
                        </div>
                      </div>
                    </div>
                    <div
                      className="text-[13px] line-clamp-2"
                      style={{ color: 'var(--wc-navy-muted)' }}
                      title={conn.lastError}
                    >
                      Last error: {conn.lastError}
                    </div>
                  </article>
                ))}
              </div>
            </div>

            {/* Native connectors health */}
            <div className="space-y-2.5 pt-2">
              <div className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                Agent tools ({healthServers.length})
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {healthServers.map((srv) => (
                  <article key={srv.id} className="wc-tile-cream p-4 space-y-2.5 min-w-0">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[15px] font-medium">{srv.name}</div>
                        <div className="text-[13px]" style={{ color: 'var(--wc-navy-muted)' }}>
                          {srv.transport} · {srv.department}
                        </div>
                      </div>
                      <McpStatusBadge status={srv.status} />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <UptimeSparkline series={srv.uptimeSeries} />
                      <div className="text-right text-[13px] tabular-nums">
                        <div>
                          Calls today: <span className="font-medium">{srv.callsToday}</span>
                        </div>
                        <div style={{ color: 'var(--wc-navy-muted)' }}>
                          Error rate: {srv.errorRate}
                        </div>
                      </div>
                    </div>
                    <div
                      className="text-[13px] line-clamp-2"
                      style={{ color: 'var(--wc-navy-muted)' }}
                      title={srv.lastError}
                    >
                      Last error: {srv.lastError}
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </section>

          {/* Recent Tool Calls Table */}
          <section className="wc-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-[20px] font-medium">Recent tool calls</h3>
                <p className="text-[13px] mt-0.5" style={{ color: 'var(--wc-navy-muted)' }}>
                  Every read and write invocation traced to a digital employee and operational case.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  aria-label="Filter tool calls by result"
                  value={healthResultFilter}
                  onChange={(e) =>
                    setHealthResultFilter(e.target.value as 'All' | ToolCallLogEntry['result'])
                  }
                  className="px-3 py-2 text-[13px] font-medium wc-control"
                  style={{
                    backgroundColor: 'var(--wc-card)',
                    border: '1px solid var(--wc-border-strong)',
                  }}
                >
                  <option value="All">All results</option>
                  <option value="Success">Success</option>
                  <option value="Blocked">Blocked</option>
                  <option value="Error">Error</option>
                </select>

                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-medium wc-btn-primary cursor-pointer"
                >
                  <Download size={16} />
                  <span>Export CSV</span>
                </button>
              </div>
            </div>

            <div className="wc-table-wrap">
              <table className="wc-table">
                <thead>
                  <tr>
                    <th className="py-2.5 pr-4 wc-sticky-col min-w-[110px]">Time</th>
                    <th className="py-2.5 pr-4 min-w-[180px]">Employee</th>
                    <th className="py-2.5 pr-4 min-w-[180px]">Connector</th>
                    <th className="py-2.5 pr-4 min-w-[180px]">Tool</th>
                    <th className="py-2.5 pr-4 min-w-[110px]">Read / write</th>
                    <th className="py-2.5 pr-4 min-w-[140px]">Result</th>
                    <th className="py-2.5 min-w-[120px] text-right">Linked case</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredToolCalls.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="py-6 text-center text-[15px]"
                        style={{ color: 'var(--wc-navy-muted)' }}
                      >
                        No tool calls match the selected process and result filters.
                      </td>
                    </tr>
                  ) : (
                    filteredToolCalls.map((tc) => (
                      <tr key={tc.id}>
                        <td className="py-3 pr-4 wc-sticky-col min-w-[110px] tabular-nums whitespace-nowrap">
                          {tc.time}
                        </td>
                        <td className="py-3 pr-4 font-medium min-w-[180px] whitespace-nowrap">{tc.employee}</td>
                        <td className="py-3 pr-4 min-w-[180px] whitespace-nowrap">{tc.server}</td>
                        <td className="py-3 pr-4 min-w-[180px] whitespace-nowrap">{tc.tool}</td>
                        <td className="py-3 pr-4 min-w-[110px] whitespace-nowrap">
                          {tc.mode === 'write' ? (
                            <span className="wc-badge">
                              <span className="wc-dot wc-dot-tan" aria-hidden="true" />
                              <span>write</span>
                            </span>
                          ) : (
                            <span className="wc-badge-data">read</span>
                          )}
                        </td>
                        <td className="py-3 pr-4 min-w-[140px] whitespace-nowrap">
                          <ToolResultBadge result={tc.result} />
                        </td>
                        <td className="py-3 min-w-[120px] text-right whitespace-nowrap">
                          {/* A change request has no page until cases replace change requests: plain text. */}
                          {tc.linkedCase.startsWith('CR-') ? (
                            <span
                              className="text-[13px] font-medium tabular-nums"
                              style={{ color: 'var(--wc-navy)' }}
                            >
                              {tc.linkedCase}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onNavigate('s2p-cases')}
                              className="text-[13px] font-medium underline underline-offset-4 cursor-pointer tabular-nums"
                              style={{ color: 'var(--wc-navy)' }}
                            >
                              {tc.linkedCase}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* NATIVE CONNECTOR RIGHT-SIDE DETAIL PANEL */}
      {selectedNativeConnector && (
        <div
          ref={nativePanelRef}
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={`${selectedNativeConnector.name} native connector details`}
        >
          <div
            className="fixed inset-0"
            style={{ backgroundColor: 'var(--wc-overlay-scrim)' }}
            onClick={() => setSelectedNativeId(null)}
          />
          <aside
            className="relative z-10 w-full max-w-md h-full overflow-y-auto p-4 sm:p-6 flex flex-col gap-5"
            style={{
              backgroundColor: 'var(--wc-card)',
              borderLeft: '1px solid var(--wc-border-strong)',
              boxShadow: 'var(--wc-shadow-drawer)',
            }}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <span
                  aria-hidden="true"
                  className="w-10 h-10 rounded-[10px] inline-flex items-center justify-center text-[13px] font-semibold shrink-0"
                  style={{
                    backgroundColor: 'var(--wc-card)',
                    border: '1px solid var(--wc-navy)',
                    color: 'var(--wc-navy)',
                  }}
                >
                  {selectedNativeConnector.initials}
                </span>
                <div className="space-y-1.5 min-w-0">
                  <h2 className="font-display text-[22px] font-medium leading-tight wc-wrap-anywhere">
                    {selectedNativeConnector.name}
                  </h2>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="wc-badge">
                      <span
                        className={`wc-dot ${nativeStatusDot(selectedNativeConnector.status)}`}
                        aria-hidden="true"
                      />
                      <span>{NATIVE_STATUS_LABEL[selectedNativeConnector.status]}</span>
                    </span>
                    <span className="wc-badge-data">{selectedNativeConnector.category}</span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNativeId(null)}
                aria-label="Close native connector panel"
                className="p-2 wc-btn-outline cursor-pointer shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-1 min-w-0">
              <div className="text-[12px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                What digital employees use it for
              </div>
              <p className="text-[14px] leading-relaxed wc-wrap-anywhere">
                {selectedNativeConnector.usedFor}
              </p>
            </div>

            <div className="space-y-2 min-w-0">
              <div className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                What it reads
              </div>
              <ul className="space-y-1.5">
                {selectedNativeConnector.reads.map((item) => (
                  <li
                    key={item}
                    className="px-3 py-2 text-[13px] wc-control wc-wrap-anywhere"
                    style={{ border: '1px solid var(--wc-border)' }}
                  >
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-2 min-w-0">
              <div className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                What it writes
              </div>
              <ul className="space-y-1.5">
                {selectedNativeConnector.writes.map((item) => (
                  <li
                    key={item}
                    className="px-3 py-2 text-[13px] wc-control wc-wrap-anywhere"
                    style={{ border: '1px solid var(--wc-border)' }}
                  >
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            <div className="p-3.5 wc-control space-y-1 text-[13px] min-w-0" style={{ border: '1px solid var(--wc-border)' }}>
              <div style={{ color: 'var(--wc-navy-muted)' }}>Auth method</div>
              <div className="font-medium wc-wrap-anywhere">{selectedNativeConnector.authMethod}</div>
            </div>

            <div className="space-y-2 min-w-0">
              <div className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                Which digital employees use it
              </div>
              <div className="flex flex-wrap gap-2">
                {selectedNativeConnector.digitalEmployees.filter((empTitle) => assignedNames.has(empTitle)).map((empTitle) =>
                  onOpenEmployeeProfile ? (
                    <button
                      key={empTitle}
                      type="button"
                      onClick={() => {
                        setSelectedNativeId(null);
                        onOpenEmployeeProfile(empTitle);
                      }}
                      className="wc-badge-data cursor-pointer hover:bg-[var(--wc-hover)] transition-colors"
                    >
                      {empTitle}
                    </button>
                  ) : (
                    <span key={empTitle} className="wc-badge-data">
                      {empTitle}
                    </span>
                  )
                )}
                {!selectedNativeConnector.digitalEmployees.some((empTitle) => assignedNames.has(empTitle)) && (
                  <span className="text-[13px]" style={{ color: 'var(--wc-navy-muted)' }}>
                    None assigned in this organisation.
                  </span>
                )}
              </div>
            </div>

            <div
              className="mt-auto p-3.5 wc-control text-[13px] leading-relaxed wc-wrap-anywhere"
              style={{
                backgroundColor: 'var(--wc-surface-subtle)',
                border: '1px solid var(--wc-border)',
                color: 'var(--wc-navy)',
              }}
            >
              Connects through governed Native connectors; writes go through the same approval rules.
            </div>
          </aside>
        </div>
      )}

      {/* CONNECTOR RIGHT-SIDE DETAIL PANEL */}
      {selectedConnector && (
        <div
          ref={connectorPanelRef}
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={`${selectedConnector.name} details`}
        >
          <div
            className="fixed inset-0"
            style={{ backgroundColor: 'var(--wc-overlay-scrim)' }}
            onClick={() => {
              setSelectedConnectorId(null);
              setConfirmDisableConnId(null);
            }}
          />
          <aside
            className="relative z-10 w-full max-w-md h-full overflow-y-auto p-4 sm:p-6 flex flex-col gap-5"
            style={{
              backgroundColor: 'var(--wc-card)',
              borderLeft: '1px solid var(--wc-border-strong)',
              boxShadow: 'var(--wc-shadow-drawer)',
            }}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1.5 min-w-0">
                <h2 className="font-display text-[24px] font-medium leading-tight wc-wrap-anywhere">
                  {selectedConnector.name}
                </h2>
                <ConnectorStatusBadge status={selectedConnector.status} />
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedConnectorId(null);
                  setConfirmDisableConnId(null);
                }}
                aria-label="Close connector panel"
                className="p-2 wc-btn-outline cursor-pointer shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
              <div className="p-3 wc-control min-w-0" style={{ border: '1px solid var(--wc-border)' }}>
                <div style={{ color: 'var(--wc-navy-muted)' }}>Kind</div>
                <div className="font-medium mt-0.5 wc-wrap-anywhere">{selectedConnector.kind}</div>
              </div>
              <div className="p-3 wc-control min-w-0" style={{ border: '1px solid var(--wc-border)' }}>
                <div style={{ color: 'var(--wc-navy-muted)' }}>Environment</div>
                <div className="font-medium mt-0.5 wc-wrap-anywhere">{selectedConnector.environment}</div>
              </div>
              <div className="p-3 wc-control min-w-0" style={{ border: '1px solid var(--wc-border)' }}>
                <div style={{ color: 'var(--wc-navy-muted)' }}>Auth method</div>
                <div className="font-medium mt-0.5 wc-wrap-anywhere">{selectedConnector.authMethod}</div>
              </div>
              <div className="p-3 wc-control min-w-0" style={{ border: '1px solid var(--wc-border)' }}>
                <div style={{ color: 'var(--wc-navy-muted)' }}>Owner</div>
                <div className="font-medium mt-0.5 wc-wrap-anywhere">{selectedConnector.owner}</div>
              </div>
            </div>

            <div className="p-3.5 wc-control space-y-1 text-[13px] min-w-0" style={{ border: '1px solid var(--wc-border)' }}>
              <div style={{ color: 'var(--wc-navy-muted)' }}>Endpoint reference</div>
              <div className="font-medium wc-wrap-anywhere">{selectedConnector.endpointLabel}</div>
            </div>

            {/* Scopes Granted */}
            <div className="space-y-2 min-w-0">
              <div className="flex items-center gap-1.5 text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                <ShieldCheck size={16} className="shrink-0" />
                <span>Scopes granted</span>
              </div>
              <ul className="space-y-1.5">
                {selectedConnector.scopesGranted.map((sc) => (
                  <li
                    key={sc}
                    className="px-3 py-2 text-[13px] wc-control wc-wrap-anywhere"
                    style={{ border: '1px solid var(--wc-border)' }}
                  >
                    {sc}
                  </li>
                ))}
              </ul>
            </div>

            {/* Test Connection Result */}
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => handleRunTestConnection(selectedConnector)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-[13px] font-medium wc-btn-outline cursor-pointer"
              >
                <RefreshCw size={16} />
                <span>Test connection</span>
              </button>

              {testResultByConn[selectedConnector.id] && (
                <div
                  className={`p-3.5 text-[13px] space-y-1 wc-wrap-anywhere ${
                    testResultByConn[selectedConnector.id].ok
                      ? 'wc-banner-sage'
                      : 'wc-banner-brick'
                  }`}
                >
                  <div className="font-medium flex items-center gap-1.5">
                    <span
                      className={`wc-dot ${
                        testResultByConn[selectedConnector.id].ok ? 'wc-dot-sage' : 'wc-dot-brick'
                      }`}
                      aria-hidden="true"
                    />
                    <span>
                      Checked at {testResultByConn[selectedConnector.id].checkedAt}
                    </span>
                  </div>
                  <div>{testResultByConn[selectedConnector.id].message}</div>
                </div>
              )}
            </div>

            {/* Disable action with confirm dialog */}
            {!isReadOnly && selectedConnector.status !== 'Disconnected' && (
              <div className="pt-3 mt-auto space-y-3" style={{ borderTop: '1px solid var(--wc-border)' }}>
                {confirmDisableConnId === selectedConnector.id ? (
                  <div className="wc-banner-brick p-4 space-y-3">
                    <div className="text-[14px] font-medium flex items-center gap-2" style={{ color: 'var(--wc-navy)' }}>
                      <span className="wc-dot wc-dot-brick" aria-hidden="true" />
                      <span>Disable {selectedConnector.name}?</span>
                    </div>
                    <p className="text-[13px]">
                      Digital employees will stop reading or writing through this connector until re-enabled.
                    </p>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDisableConnId(null)}
                        className="px-3.5 py-1.5 text-[13px] font-medium wc-btn-outline cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDisableConnector(selectedConnector.id);
                          setConfirmDisableConnId(null);
                          // QA connectors-fix2 item 3: this button leaves with the Disable section, so focus
                          // stays in the panel (its first control) and Escape still closes it.
                          window.requestAnimationFrame(() => connectorPanelRef.current?.querySelector<HTMLElement>('button')?.focus());
                        }}
                        className="px-3.5 py-1.5 text-[13px] font-medium wc-btn-primary cursor-pointer"
                      >
                        Confirm disable
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDisableConnId(selectedConnector.id)}
                    className="w-full px-4 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer"
                  >
                    Disable
                  </button>
                )}
              </div>
            )}
          </aside>
        </div>
      )}

      {/* MCP SERVER DETAIL DRAWER */}
      <McpServerDrawer
        server={selectedMcpServer}
        canManage={canManage}
        manageReason={manageAccess.reason}
        employees={allEmployees}
        accessMatrix={accessMatrix}
        onClose={() => setSelectedMcpId(null)}
        onLifecycleAction={onMcpLifecycleAction}
        openProposal={selectedMcpServer ? (openConnectorProposals[selectedMcpServer.id] ?? null) : null}
      />

      {/* REGISTER MCP SERVER STEPPER DIALOG */}
      <RegisterMcpModal
        open={registerOpen}
        currentUserName={currentUser.name}
        onClose={() => setRegisterOpen(false)}
        onSubmit={onRegisterMcpServer}
      />

      {/* ACCESS MATRIX CELL EDITOR MODAL WITH SEGREGATION-OF-DUTIES CHECK */}
      {editingCell && (
        <div
          ref={accessEditorRef}
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Edit digital employee access"
        >
          <div
            className="fixed inset-0"
            style={{ backgroundColor: 'var(--wc-overlay-scrim)' }}
            onClick={() => setEditingCell(null)}
          />
          <div
            className="relative z-10 w-full max-w-lg wc-card p-4 sm:p-6 space-y-4"
            style={{ backgroundColor: 'var(--wc-card)', boxShadow: 'var(--wc-shadow-hover)' }}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-display text-[20px] font-medium wc-wrap-anywhere">
                  Update access: {editingCell.employee.name}
                </h2>
                <p className="text-[13px] mt-0.5 wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                  {editingCell.employee.role} · Connector: {editingCell.server.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingCell(null)}
                aria-label="Close access modal"
                className="p-1.5 wc-btn-outline cursor-pointer shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                Permission level
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(['None', 'Read', 'Propose', 'Write'] as AccessLevel[]).map((lvl) => {
                  const active = proposedAccessLevel === lvl;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setProposedAccessLevel(lvl)}
                      className="px-3 py-2 text-[13px] font-medium wc-control cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--wc-primary)' : 'transparent',
                        color: active ? 'var(--wc-card)' : 'var(--wc-navy)',
                        border: '1px solid var(--wc-border)',
                      }}
                    >
                      {lvl}
                    </button>
                  );
                })}
              </div>
            </div>

            {editingCheck.blocks.length > 0 && (
              <div className="wc-banner-brick p-4 space-y-1.5 wc-wrap-anywhere" role="alert">
                <div className="flex items-center gap-2 text-[14px] font-medium" style={{ color: 'var(--wc-navy)' }}>
                  <span className="wc-dot wc-dot-brick" aria-hidden="true" />
                  <span>Blocked: segregation of duties</span>
                </div>
                {editingCheck.blocks.map((w) => (
                  <p key={w} className="text-[13px]">
                    {w}
                  </p>
                ))}
              </div>
            )}
            {editingWarnings.length > 0 && (
              <div className="wc-banner-tan p-4 space-y-1.5 wc-wrap-anywhere" role="status">
                {editingWarnings.map((w) => (
                  <p key={w} className="text-[13px]">
                    {w}
                  </p>
                ))}
              </div>
            )}

            <p className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
              This proposes the change as a case for the owner of the {ROLES_BY_ID[editingCell.employee.runsUnderRoleId].name} role. Nothing changes until another person approves it.
            </p>

            <label className="block space-y-1">
              <span className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                Reason for the change (recorded in Logs)
              </span>
              <input
                type="text"
                value={accessChangeReason}
                onChange={(e) => setAccessChangeReason(e.target.value)}
                placeholder="Enter business justification..."
                className="w-full px-3 py-2 text-[13px] wc-control"
                style={{
                  backgroundColor: 'var(--wc-card)',
                  border: '1px solid var(--wc-border-strong)',
                }}
              />
            </label>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingCell(null)}
                className="px-4 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!accessChangeReason.trim() || editingCheck.blocks.length > 0}
                title={editingCheck.blocks.length > 0 ? editingCheck.blocks[0] : !accessChangeReason.trim() ? 'Give a reason first' : undefined}
                onClick={() => {
                  onUpdateAccessCell(
                    editingCell.employee.id,
                    editingCell.server.id,
                    proposedAccessLevel,
                    accessChangeReason.trim()
                  );
                  setEditingCell(null);
                }}
                className="px-4 py-2 text-[13px] font-medium wc-btn-primary cursor-pointer disabled:opacity-45"
              >
                Propose access change
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
