/**
 * The console's side of live mode (gateway /api/live). Digital employees run in the
 * gateway against the Odoo sandbox; the console shows their work and sends decisions.
 * Values from the gateway are rendered as text only.
 */

export type LiveTier = 'Acts within policy' | 'Recommends, person approves' | 'People decide';
export type LiveStatus = 'Done by agent' | 'Waiting on supplier' | 'To decide' | 'Approved' | 'Rejected' | 'Failed';

export interface LiveRef {
  model: string;
  id: number;
  label: string;
}

export interface LiveCase {
  id: string;
  agentId: string;
  kind: string;
  title: string;
  stageLine: string;
  status: LiveStatus;
  tier: LiveTier;
  summary: string;
  recommendation: string;
  checks: { label: string; result: 'pass' | 'fail' | 'warn'; detail: string }[];
  facts: { label: string; value: string }[];
  amount?: number;
  records: LiveRef[];
  decidingRoleId?: string;
  decidingRoleName?: string;
  options?: { id: string; label: string; effect: string }[];
  recommendedOptionId?: string;
  requestedBy?: { personId: string; name: string };
  createdAt: string;
  decidedAt?: string;
  decidedBy?: { personId: string; name: string; roleName: string };
  decision?: string;
  decisionNote?: string;
  outcome?: string;
  minutesReturned: number;
}

export interface LiveAgent {
  id: string;
  name: string;
  department: string;
  does: string;
  reportsToRoleId: string;
  lastRun: { at: string; looked: number; doneByAgent: number; raised: number; skipped: number; note: string } | null;
  doneByAgent: number;
  sentToPeople: number;
  waiting: number;
  hoursReturned: number;
}

export interface LiveKpis {
  suppliers: number;
  spend90d: number;
  billsLast90d: number;
  touchlessPct: number;
  openExceptions: number;
  approvedUnpaid: number;
  approvedUnpaidCount: number;
  dueNext7d: number;
  paidLast30d: number;
  draftBills: number;
  openOrders: number;
  purchaseRequests: number;
  hoursReturned: number;
  doneByAgent: number;
  sentToPeople: number;
}

export interface LiveOverview {
  paused: boolean;
  odooUrl: string | null;
  policy: { priceTolerancePct: number; buyerLimitUsd: number; paymentHorizonDays: number };
  kpis: LiveKpis;
  agents: LiveAgent[];
  resetAvailable: boolean;
}

export interface LiveAudit {
  seq: number;
  at: string;
  actor: { kind: 'agent' | 'person' | 'system'; id: string; name: string };
  action: string;
  caseId?: string;
  detail: string;
  system?: string;
}

export interface LivePerson {
  personId: string;
  name: string;
  roleId: string;
  roleName: string;
}

async function call<T>(path: string, init?: RequestInit & { timeoutMs?: number }): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/live${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
      signal: AbortSignal.timeout(init?.timeoutMs ?? 60_000),
    });
  } catch {
    throw new Error('The integration gateway is not running. Start it with npm run gateway.');
  }
  const body = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
  if (!res.ok) throw new Error(body.error?.message ?? `The gateway answered ${res.status}.`);
  return body as T;
}

export const live = {
  overview: () => call<LiveOverview>('/overview'),
  cases: () => call<{ items: LiveCase[] }>('/cases').then((r) => r.items),
  audit: (limit = 60) => call<{ items: LiveAudit[] }>(`/audit?limit=${limit}`).then((r) => r.items),
  people: () => call<{ items: LivePerson[] }>('/people').then((r) => r.items),
  runAgent: (id: string) => call<{ run: unknown }>(`/agents/${id}/run`, { method: 'POST', timeoutMs: 180_000 }),
  cycle: () => call<{ runs: unknown[] }>('/cycle', { method: 'POST', timeoutMs: 300_000 }),
  decide: (caseId: string, optionId: string, personId: string, note?: string) =>
    call<{ case: LiveCase }>(`/cases/${caseId}/decide`, { method: 'POST', body: JSON.stringify({ optionId, personId, note }) }),
  pause: (paused: boolean) => call<{ paused: boolean }>('/pause', { method: 'POST', body: JSON.stringify({ paused }) }),
  reset: () => call<{ ok: boolean }>('/reset', { method: 'POST', timeoutMs: 180_000 }),
};

/** Opens the record in Odoo's own web client. */
export function odooLink(base: string | null, ref: LiveRef): string | null {
  if (!base) return null;
  return `${base}/odoo/${ref.model}/${ref.id}`;
}

export const usd = (n: number, digits = 0) =>
  `$${n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
