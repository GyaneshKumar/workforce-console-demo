import {
  ACCESS_MATRIX_INITIAL,
  CONNECTORS_INITIAL,
  MCP_SERVERS_INITIAL,
  TOOL_CALLS_INITIAL,
} from '../data/mockData';
import {
  SYSTEM_ACCESS_LEVELS,
  SYSTEMS_LOG_DAY,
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
  return {
    id: setupConnectorId(id),
    name: spec.system.name,
    kind: SETUP_KIND[id],
    environment: 'Production',
    authMethod: 'API key stored in vault',
    status: 'Connected',
    lastSync: c?.test?.at ? `${SYSTEMS_LOG_DAY} · ${c.test.at}` : SYSTEMS_LOG_DAY,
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
