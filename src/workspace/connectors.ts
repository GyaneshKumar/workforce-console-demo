import {
  ACCESS_MATRIX_INITIAL,
  CONNECTORS_INITIAL,
  MCP_SERVERS_INITIAL,
  TOOL_CALLS_INITIAL,
} from '../data/mockData';
import {
  SYSTEM_ACCESS_LEVELS,
  SYSTEMS_LOG_DAY,
  catalogueEntry,
  workingAssignments,
  connectableSystem,
  connectedSystemIds,
  systemConnection,
  type ConnectableSystemId,
  type SetupState,
} from '../data/setupData';
import { ROLES_BY_ID } from '../data/access/roles';
import type { AccessLevel, ConnectorKind, McpServerRecord, SystemConnector, ToolCallLogEntry } from '../types/console';
import type { WorkspaceId } from './workspace';

/**
 * K19: the systems and native connectors one workspace has connected, with their access, health
 * and tool calls. Held per workspace like People and access: a connector changed in one workspace
 * never shows in the other. The sample holds Norvik's seeded connectors as of 17 November; a new
 * organisation holds none until its own set-up Systems stage connects them.
 */
export interface WorkspaceConnectors {
  systems: SystemConnector[];
  mcpServers: McpServerRecord[];
  accessMatrix: Record<string, Record<string, AccessLevel>>;
  toolCalls: ToolCallLogEntry[];
  /** QA item 7: the last "Test connection" result of each connector, kept with the workspace. */
  tests?: Record<string, ConnectorTestResult>;
}

export interface ConnectorTestResult {
  ok: boolean;
  message: string;
  checkedAt: string;
}

/** The sample's connectors, as seeded (fresh copies, so a change never reaches the seed). */
export function sampleConnectors(): WorkspaceConnectors {
  return {
    systems: CONNECTORS_INITIAL.map((c) => ({ ...c, scopesGranted: [...c.scopesGranted], uptimeSeries: [...c.uptimeSeries], usedBy: [...c.usedBy] })),
    mcpServers: MCP_SERVERS_INITIAL.map((s) => ({ ...s })),
    accessMatrix: Object.fromEntries(Object.entries(ACCESS_MATRIX_INITIAL).map(([k, row]) => [k, { ...row }])),
    toolCalls: TOOL_CALLS_INITIAL.map((t) => ({ ...t })),
  };
}

/** A new organisation at its start: nothing connected. */
export function emptyConnectors(): WorkspaceConnectors {
  return { systems: [], mcpServers: [], accessMatrix: {}, toolCalls: [] };
}

/** A workspace's connectors at its start. */
export function initialConnectors(id: WorkspaceId): WorkspaceConnectors {
  return id === 'sample' ? sampleConnectors() : emptyConnectors();
}

export function isWorkspaceConnectors(v: unknown): v is WorkspaceConnectors {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Partial<Record<keyof WorkspaceConnectors, unknown>>;
  return Array.isArray(o.systems) && Array.isArray(o.mcpServers) && typeof o.accessMatrix === 'object' && o.accessMatrix !== null && Array.isArray(o.toolCalls);
}

/** The connector id a set-up system gets on Integrations. */
export const setupConnectorId = (id: ConnectableSystemId): string => `conn-setup-${id}`;

const SETUP_KIND: Record<ConnectableSystemId, ConnectorKind> = {
  erp: 'ERP',
  'invoice-intake': 'invoice intake',
  'customs-broker-feed': 'customs broker feed',
};

const ACCESS_SCOPES: Record<string, string[]> = {
  'read-only': ['read'],
  'read-and-propose': ['read', 'propose'],
};

/** One system set-up connected, as Integrations lists it: the address, key reference and access chosen there. */
export function connectorFromSetup(setup: Pick<SetupState, 'systems'>, id: ConnectableSystemId): SystemConnector {
  const spec = connectableSystem(id);
  const c = systemConnection(setup, id);
  const access = c?.access ?? 'read-only';
  const label = SYSTEM_ACCESS_LEVELS.find((a) => a.id === access)?.label ?? 'Read only';
  // QA PR16 2c: a system connected after stage 3 shows the day its connection was approved here.
  const late = (setup.systems.late ?? []).find((l) => l.systemId === id && l.status === 'approved');
  return {
    id: setupConnectorId(id),
    name: spec.system.name,
    kind: SETUP_KIND[id],
    environment: 'Production',
    authMethod: 'API key stored in vault',
    status: 'Connected',
    lastSync: late?.decidedLabel ?? (c?.test?.at ? `${SYSTEMS_LOG_DAY} · ${c.test.at}` : SYSTEMS_LOG_DAY),
    usedBy: ['source-to-pay'],
    process: 'source-to-pay',
    department: 'Operations',
    // The role that approved the connection, as set-up names it.
    owner: spec.system.approverRoleId ? ROLES_BY_ID[spec.system.approverRoleId].name : '',
    endpointLabel: c?.form.address || spec.example.address,
    scopesGranted: (ACCESS_SCOPES[access] ?? ['read']).map((s) => `${spec.system.reads.toLowerCase()} (${s})`),
    uptimeSeries: [],
    errorRate: '0.0%',
    callsToday: 0,
    lastError: `None. ${label}, key held at ${c?.form.keyRef || spec.example.keyRef}`,
  };
}

/**
 * The new organisation gains connectors only through its own set-up: each system the Systems
 * stage connected (sent and approved) is added once, with the access chosen there. A connector
 * already listed keeps any later change (disconnected, for example). Returns `current` itself when
 * nothing is added.
 */
export function withSetupConnectors(current: WorkspaceConnectors, setup: Pick<SetupState, 'systems'>): WorkspaceConnectors {
  const have = new Set(current.systems.map((c) => c.id));
  const added = connectedSystemIds(setup)
    .filter((id) => !have.has(setupConnectorId(id)))
    .map((id) => connectorFromSetup(setup, id));
  return added.length === 0 ? current : { ...current, systems: [...current.systems, ...added] };
}

/** QA item 1: the digital employees assigned in a new organisation: approved in its set-up and not paused. */
export function setupAssignedEmployeeIds(setup: Pick<SetupState, 'digital' | 'joining' | 'enabledEmployees'>): string[] {
  return workingAssignments(setup).map((a) => a.employeeId);
}

const SETUP_ACCESS_LEVEL: Record<string, AccessLevel> = { 'read-only': 'Read', 'read-and-propose': 'Propose' };

/**
 * QA item 3: a new organisation's tool access, worked out from its set-up: each assigned digital
 * employee reaches each connected system it needs, at the access chosen in the Systems stage.
 */
export function setupAccessMatrix(setup: Pick<SetupState, 'systems' | 'digital' | 'joining' | 'enabledEmployees'>): Record<string, Record<string, AccessLevel>> {
  const connected = new Set<string>(connectedSystemIds(setup));
  return Object.fromEntries(
    setupAssignedEmployeeIds(setup).map((employeeId) => {
      const needs = (catalogueEntry(employeeId)?.needsSystemIds ?? []).filter((id): id is ConnectableSystemId => connected.has(id));
      return [employeeId, Object.fromEntries(needs.map((id) => [setupConnectorId(id), SETUP_ACCESS_LEVEL[systemConnection(setup, id)?.access ?? 'read-only'] ?? 'Read']))];
    }),
  );
}
