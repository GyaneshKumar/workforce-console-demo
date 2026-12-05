import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  fetchGatewayConnectors,
  GatewayConnector,
  GatewayResult,
  KIND_LABEL,
  STATE_LABEL,
} from '../../integrations/gatewayClient';

const DOT_BY_STATE: Record<GatewayConnector['state'], string> = {
  connected: 'wc-dot-sage',
  planned: 'wc-dot-tan',
  not_configured: 'wc-dot-tan',
  unreachable: 'wc-dot-brick',
  auth_failed: 'wc-dot-brick',
  blocked_host: 'wc-dot-brick',
};

function formatTime(iso: string | null): string {
  if (!iso) return 'Never';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? 'Unknown' : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

const CountTile: React.FC<{ label: string; value: number }> = ({ label, value }) => (
  <div className="min-w-0">
    <div className="text-[20px] font-medium tabular-nums">{value.toLocaleString()}</div>
    <div className="text-[12px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
      {label}
    </div>
  </div>
);

/**
 * Live sandbox status, read from the integration gateway. Shown on the
 * Native connectors tab when Demo controls are set to Live sandbox.
 */
export const LiveSandboxPanel: React.FC = () => {
  const [result, setResult] = useState<GatewayResult | null>(null);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    setResult(await fetchGatewayConnectors());
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const live = result?.ok ? result.connectors.filter((c) => c.state !== 'planned') : [];
  const planned = result?.ok ? result.connectors.filter((c) => c.state === 'planned') : [];

  return (
    <section
      className="p-5 space-y-4 min-w-0"
      aria-label="Live sandbox connections"
      style={{ borderRadius: 'var(--wc-radius-tile)', border: '1px solid var(--wc-navy)', backgroundColor: 'var(--wc-card)' }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h3 className="font-display text-[18px] font-medium wc-wrap-anywhere">Live sandbox</h3>
          <p className="text-[13px] max-w-3xl wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
            Norvik's records in real sandbox systems, reached through the integration gateway. Fictional data only.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[13px] font-medium wc-btn-outline cursor-pointer disabled:opacity-50"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          <span>{loading ? 'Checking' : 'Check now'}</span>
        </button>
      </div>

      {result && !result.ok && (
        <p className="text-[13px] wc-wrap-anywhere" role="status">
          <span className="wc-dot wc-dot-brick mr-1.5" aria-hidden="true" />
          {result.reason}
        </p>
      )}

      {live.map((c) => (
        <div key={c.id} className="space-y-3 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[15px] font-medium wc-wrap-anywhere">{c.name}</span>
            <span className="wc-badge">
              <span className={`wc-dot ${DOT_BY_STATE[c.state]}`} aria-hidden="true" />
              <span>{STATE_LABEL[c.state]}</span>
            </span>
            <span className="wc-badge-data">{KIND_LABEL[c.kind]}</span>
            <span className="text-[12px]" style={{ color: 'var(--wc-navy-muted)' }}>
              {c.role}
            </span>
          </div>
          {c.records && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <CountTile label="Norvik suppliers" value={c.records.suppliers} />
              <CountTile label="Purchase orders" value={c.records.purchaseOrders} />
              <CountTile label="Receipts" value={c.records.receipts} />
              <CountTile label="Supplier bills" value={c.records.bills} />
            </div>
          )}
          <dl className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[12px]" style={{ color: 'var(--wc-navy-muted)' }}>
            <div>
              <dt className="inline">Last success: </dt>
              <dd className="inline tabular-nums">{formatTime(c.lastOkAt)}</dd>
            </div>
            <div>
              <dt className="inline">Key expires: </dt>
              <dd className="inline tabular-nums">
                {c.keyExpiresOn
                  ? `${c.keyExpiresOn}${c.keyExpiresInDays !== null && c.keyExpiresInDays <= 14 ? ` (in ${c.keyExpiresInDays} days, renew soon)` : ''}`
                  : 'Not set'}
              </dd>
            </div>
            {c.lastError && (
              <div className="sm:col-span-3 wc-wrap-anywhere">
                <dt className="inline">Last error: </dt>
                <dd className="inline">{c.lastError}</dd>
              </div>
            )}
          </dl>
        </div>
      ))}

      {planned.length > 0 && (
        <div className="pt-3 space-y-1.5" style={{ borderTop: '1px solid var(--wc-border)' }}>
          <div className="text-[12px] font-medium" style={{ color: 'var(--wc-navy-subtle)' }}>
            Next in the live sandbox
          </div>
          <ul className="flex flex-wrap gap-2">
            {planned.map((c) => (
              <li key={c.id} className="wc-badge">
                <span className="wc-dot wc-dot-tan" aria-hidden="true" />
                <span>
                  {c.name} · {c.role}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
};
