/**
 * Talks to the integration gateway (gateway/ in this repo) through Vite's
 * /api proxy. The gateway holds every sandbox key; this file never sees one.
 * Values arriving from the gateway are rendered as text only.
 */

export type GatewayConnectorState =
  | 'connected'
  | 'unreachable'
  | 'auth_failed'
  | 'not_configured'
  | 'blocked_host'
  | 'planned';

export interface GatewayConnector {
  id: string;
  name: string;
  role: string;
  kind: 'native' | 'api' | 'mcp' | 'database';
  phase: string;
  state: GatewayConnectorState;
  checkedAt: string;
  lastOkAt: string | null;
  lastError: string | null;
  keyExpiresOn: string | null;
  keyExpiresInDays: number | null;
  records: { suppliers: number; purchaseOrders: number; receipts: number; bills: number } | null;
}

export type GatewayResult =
  | { ok: true; connectors: GatewayConnector[] }
  | { ok: false; reason: string };

/**
 * SC-34: the gateway is tried only when the build says one is configured (VITE_GATEWAY=on), so
 * the default simulated demo never logs a failed request.
 */
export function gatewayConfigured(): boolean {
  return import.meta.env.VITE_GATEWAY === 'on';
}

export async function fetchGatewayConnectors(timeoutMs = 8000): Promise<GatewayResult> {
  try {
    const res = await fetch('/api/connectors', { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) return { ok: false, reason: `The gateway answered ${res.status}.` };
    const body = (await res.json()) as { items?: GatewayConnector[] };
    if (!Array.isArray(body.items)) return { ok: false, reason: 'The gateway sent an unexpected answer.' };
    return { ok: true, connectors: body.items };
  } catch {
    return { ok: false, reason: 'The integration gateway is not running. Start it with npm run gateway.' };
  }
}

export const STATE_LABEL: Record<GatewayConnectorState, string> = {
  connected: 'Connected',
  unreachable: 'Unreachable',
  auth_failed: 'Key rejected',
  not_configured: 'Not set up',
  blocked_host: 'Blocked host',
  planned: 'Planned',
};

export const KIND_LABEL: Record<GatewayConnector['kind'], string> = {
  native: 'Native connector',
  api: 'API connection',
  mcp: 'MCP server',
  database: 'Database',
};
