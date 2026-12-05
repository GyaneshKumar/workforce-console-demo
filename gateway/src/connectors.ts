import { CallLog } from './callLog.ts';
import { daysUntil, type GatewayConfig } from './config.ts';
import { OdooClient, OdooError } from './odoo/client.ts';
import type { ConnectorStatus, RecordCounts } from './types.ts';

/** Norvik records only: seeded suppliers carry a SUP- reference. */
export const NORVIK_SUPPLIER_DOMAIN = [['supplier_rank', '>', 0], ['ref', '=like', 'SUP-%']];

export async function readOdooCounts(client: OdooClient): Promise<RecordCounts> {
  const [suppliers, purchaseOrders, receipts, bills] = await Promise.all([
    client.searchCount('res.partner', NORVIK_SUPPLIER_DOMAIN),
    client.searchCount('purchase.order', [['state', 'in', ['purchase', 'done']]]),
    client.searchCount('stock.picking', [['picking_type_code', '=', 'incoming'], ['state', '=', 'done']]),
    client.searchCount('account.move', [['move_type', '=', 'in_invoice']]),
  ]);
  return { suppliers, purchaseOrders, receipts, bills };
}

/** Connectors that later slices of the plan make live. Shown so the page tells the truth about what's next. */
const PLANNED_SOURCE: Pick<ConnectorStatus, 'id' | 'name' | 'role' | 'kind' | 'phase'>[] = [
  { id: 'public-checks', name: 'Sanctions, VAT and LEI checks', role: 'Screening and validation', kind: 'api', phase: '2b' },
  { id: 'docusign', name: 'DocuSign (developer account)', role: 'E-sign', kind: 'native', phase: '2d' },
  { id: 'jira-sm', name: 'Jira Service Management', role: 'Ticketing', kind: 'native', phase: '2d' },
  { id: 'quickbooks', name: 'QuickBooks Online (sandbox)', role: 'Second ERP', kind: 'native', phase: '2e' },
];

const PLANNED: Omit<ConnectorStatus, 'checkedAt'>[] = PLANNED_SOURCE.map((c) => ({
  ...c,
  state: 'planned' as const,
  lastOkAt: null,
  lastError: null,
  keyExpiresOn: null,
  keyExpiresInDays: null,
  records: null,
}));

export class ConnectorRegistry {
  private odooLastOkAt: string | null = null;
  private odooLastError: string | null = null;

  constructor(
    private readonly config: GatewayConfig,
    private readonly log: CallLog,
    private readonly fetchImpl?: typeof fetch,
  ) {}

  odooClient(): OdooClient | null {
    const { url, apiKey, db } = this.config.odoo;
    if (!url || !apiKey) return null;
    return new OdooClient({
      url,
      db,
      apiKey,
      sandboxHosts: this.config.sandboxHosts,
      log: this.log,
      connectorId: 'odoo',
      fetchImpl: this.fetchImpl,
    });
  }

  async odooStatus(now = new Date()): Promise<ConnectorStatus> {
    const base: ConnectorStatus = {
      id: 'odoo',
      name: 'Odoo Community 19 (sandbox)',
      role: 'ERP and purchasing',
      kind: 'native',
      phase: '2a',
      state: 'not_configured',
      checkedAt: now.toISOString(),
      lastOkAt: this.odooLastOkAt,
      lastError: this.odooLastError,
      keyExpiresOn: this.config.odoo.keyExpiresOn,
      keyExpiresInDays: daysUntil(this.config.odoo.keyExpiresOn, now),
      records: null,
    };
    const client = this.odooClient();
    if (!client) return { ...base, lastError: 'Set ODOO_URL and ODOO_API_KEY (run npm run odoo:setup).' };

    try {
      const records = await readOdooCounts(client);
      this.odooLastOkAt = now.toISOString();
      this.odooLastError = null;
      return { ...base, state: 'connected', lastOkAt: this.odooLastOkAt, lastError: null, records };
    } catch (err) {
      const e = err as OdooError;
      this.odooLastError = e.message;
      const state =
        e.kind === 'auth' ? 'auth_failed' : e.kind === 'blocked_host' ? 'blocked_host' : 'unreachable';
      return { ...base, state, lastError: e.message };
    }
  }

  async all(now = new Date()): Promise<ConnectorStatus[]> {
    const odoo = await this.odooStatus(now);
    return [odoo, ...PLANNED.map((p) => ({ ...p, checkedAt: now.toISOString() }))];
  }
}
