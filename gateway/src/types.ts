/** How a connection reaches a system. Mirrors the Integrations page's four types. */
export type ConnectionKind = 'native' | 'api' | 'mcp' | 'database';

export type ConnectorState =
  | 'connected'
  | 'unreachable'
  | 'auth_failed'
  | 'not_configured'
  | 'blocked_host'
  | 'planned';

export interface RecordCounts {
  suppliers: number;
  purchaseOrders: number;
  receipts: number;
  bills: number;
}

export interface ConnectorStatus {
  id: string;
  name: string;
  /** The system role it plays in the process model, e.g. "ERP and purchasing". */
  role: string;
  kind: ConnectionKind;
  /** Slice of the integration plan that makes it live. */
  phase: string;
  state: ConnectorState;
  checkedAt: string;
  lastOkAt: string | null;
  lastError: string | null;
  keyExpiresOn: string | null;
  keyExpiresInDays: number | null;
  records: RecordCounts | null;
}

export interface CallLogEntry {
  at: string;
  connector: string;
  operation: string;
  direction: 'read' | 'write';
  outcome: 'succeeded' | 'failed' | 'refused';
  ms: number;
  /** sha256 of the request body. Bodies themselves are never stored. */
  requestHash: string;
  error?: string;
}
