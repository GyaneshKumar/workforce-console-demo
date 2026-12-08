/**
 * MCP server for the Claude plugin: the same digital employees, cases and audit trail the
 * console uses, as tools. Mounted at /mcp (Streamable HTTP, stateless). When MCP_TOKEN is
 * set, every call must carry "Authorization: Bearer <token>".
 * Values from Odoo are returned as text and data only.
 */
import { timingSafeEqual } from 'node:crypto';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { Request, Response, Router } from 'express';
import express from 'express';
import { z } from 'zod';
import type { OdooClient } from './odoo/client.ts';
import { AgentError, CYCLE_ORDER, decideCase, money, runAgent, type Ctx } from './live/agents.ts';
import { AGENTS, PEOPLE } from './live/fixtures.ts';
import { computeKpis } from './live/metrics.ts';
import { agentSummaries, publicCase } from './live/router.ts';
import type { LiveStore } from './live/store.ts';
import type { AgentId, LiveCase } from './live/types.ts';
import type { OAuthIdentity, OAuthServer } from './oauth.ts';

type Row = Record<string, any>;
const AGENT_IDS = Object.keys(AGENTS) as [AgentId, ...AgentId[]];

const text = (t: string, data?: Record<string, unknown>) => ({
  content: [{ type: 'text' as const, text: t }],
  ...(data ? { structuredContent: data } : {}),
});
const fail = (t: string) => ({ content: [{ type: 'text' as const, text: t }], isError: true });

function caseLine(c: Omit<LiveCase, 'payload'>): string {
  const amount = c.amount !== undefined ? ` · ${money(Math.round(c.amount * 100) / 100)}` : '';
  return `- ${c.id} [${c.status}] ${c.title}${amount} · ${AGENTS[c.agentId].name} · ${c.status === 'To decide' ? `recommends: ${c.recommendation} (decided by ${c.decidingRoleName})` : c.outcome ?? c.recommendation}`;
}

function caseDetail(c: Omit<LiveCase, 'payload'>, odooUrl: string | null): string {
  const lines = [
    `${c.id}: ${c.title}`,
    `${c.stageLine} · ${c.status} · ${c.tier} · raised by ${AGENTS[c.agentId].name}`,
    c.amount !== undefined ? `Amount: ${money(Math.round(c.amount * 100) / 100)}` : '',
    '',
    c.summary,
    '',
    'Checks:',
    ...c.checks.map((k) => `- ${k.result === 'pass' ? 'PASS' : k.result === 'warn' ? 'WARN' : 'FAIL'} ${k.label}: ${k.detail}`),
    ...(c.facts.length ? ['', 'Facts:', ...c.facts.map((f) => `- ${f.label}: ${f.value}`)] : []),
    '',
    'Records in Odoo:',
    ...c.records.map((r) => `- ${r.label}${odooUrl ? ` (${odooUrl}/odoo/${r.model}/${r.id})` : ''}`),
  ];
  if (c.status === 'To decide') {
    lines.push('', `Recommendation: ${c.recommendation}`, `Decided by: ${c.decidingRoleName}${c.requestedBy ? ` (not ${c.requestedBy.name}, who raised it)` : ''}`, 'Options:');
    lines.push(...(c.options ?? []).map((o) => `- ${o.id}: ${o.label}. ${o.effect}${o.id === c.recommendedOptionId ? ' (recommended)' : ''}`));
  } else if (c.decidedBy || c.outcome) {
    lines.push('', `Outcome: ${c.decidedBy ? `${c.decision} by ${c.decidedBy.name} (${c.decidedBy.roleName}). ` : ''}${c.outcome ?? ''}`);
  }
  return lines.filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n');
}

export function buildMcpServer(getOdoo: () => OdooClient | null, store: LiveStore, odooUrl: string | null, identity?: OAuthIdentity): McpServer {
  const server = new McpServer({ name: 'digital-workforce-s2p', version: '0.1.0' });
  const ctx = (): Ctx => {
    const odoo = getOdoo();
    if (!odoo) throw new AgentError('Odoo is not configured on the gateway.', 503);
    return { odoo, store };
  };
  const guard = async (fn: () => Promise<ReturnType<typeof text>>) => {
    try {
      return await fn();
    } catch (err) {
      return fail((err as Error).message);
    }
  };

  server.registerTool('s2p_overview', {
    title: 'Source-to-Pay overview',
    description: 'Finance measures read live from the ERP (touchless rate, approved bills not yet paid, due in 7 days, spend, work in the ERP) and what each of the six digital employees has done and has waiting for a person.',
    inputSchema: {},
    annotations: { readOnlyHint: true },
  }, async () => guard(async () => {
    const k = await computeKpis(ctx().odoo, store.state);
    const agents = agentSummaries(store);
    const t = [
      `Touchless rate: ${k.touchlessPct}% of ${k.billsLast90d} approved bills in the last 90 days`,
      `Waiting for a person: ${k.openExceptions} cases`,
      `Approved, not yet paid: ${money(k.approvedUnpaid)} across ${k.approvedUnpaidCount} bills; ${money(k.dueNext7d)} due in the next 7 days`,
      `Paid in the last 30 days: ${money(k.paidLast30d)}`,
      `Spend, last 90 days: ${money(k.spend90d)}; ${k.suppliers} suppliers on record`,
      `In the ERP now: ${k.draftBills} bills waiting for the match, ${k.openOrders} open orders, ${k.purchaseRequests} purchase requests`,
      `Hours returned (illustrative): ${k.hoursReturned} h from ${k.doneByAgent} items done within policy`,
      '',
      'Digital employees:',
      ...agents.map((a) => `- ${a.name} (${a.id}): ${a.doneByAgent} done within policy, ${a.waiting} waiting for a person, ${a.hoursReturned} h returned. ${a.lastRun ? `Last run: ${a.lastRun.note}.` : 'Not run yet.'}`),
      store.state.paused ? '\nEMERGENCY STOP IS ON: digital employees will not act.' : '',
    ].join('\n');
    return text(t, { kpis: k, agents });
  }));

  server.registerTool('list_cases', {
    title: 'List cases',
    description: 'Cases the digital employees raised or completed. Filter by status ("To decide" for what waits on a person) or by digital employee.',
    inputSchema: {
      status: z.enum(['To decide', 'Done by agent', 'Waiting on supplier', 'Approved', 'Rejected', 'Failed']).optional(),
      agent: z.enum(AGENT_IDS).optional(),
      limit: z.number().int().min(1).max(100).optional(),
    },
    annotations: { readOnlyHint: true },
  }, async ({ status, agent, limit }) => guard(async () => {
    const items = store.state.cases.filter((c) => (!status || c.status === status) && (!agent || c.agentId === agent)).slice(0, limit ?? 40).map(publicCase);
    return text(items.length ? items.map(caseLine).join('\n') : 'No cases match. Run the digital employees to pick up work from the ERP.', { items });
  }));

  server.registerTool('get_case', {
    title: 'Get a case',
    description: 'Everything about one case: what the digital employee checked, the facts, the ERP records (with links), the recommendation and the options a person can choose.',
    inputSchema: { case_id: z.string().regex(/^LIVE-\d{4}$/) },
    annotations: { readOnlyHint: true },
  }, async ({ case_id }) => guard(async () => {
    const c = store.findCase(case_id);
    if (!c) return fail(`No case ${case_id}.`);
    return text(caseDetail(publicCase(c), odooUrl), { case: publicCase(c), audit: store.state.audit.filter((a) => a.caseId === c.id) });
  }));

  server.registerTool('run_digital_employee', {
    title: 'Run a digital employee',
    description: 'Runs one digital employee (or all six in order with "all") against the ERP now. Each acts only within policy; anything else becomes a case for a person.',
    inputSchema: { agent: z.enum([...AGENT_IDS, 'all'] as [string, ...string[]]) },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
  }, async ({ agent }) => guard(async () => {
    const ids = agent === 'all' ? CYCLE_ORDER : [agent as AgentId];
    const runs = [];
    for (const id of ids) runs.push(await runAgent(ctx(), id));
    return text(runs.map((r) => `${AGENTS[r.agentId].name}: looked at ${r.looked}; ${r.note}.`).join('\n'), { runs });
  }));

  server.registerTool('decide_case', {
    title: 'Decide a case',
    description: 'Records a person\'s decision on a case and carries it out in the ERP (for example: post a bill, create a vendor, confirm an order, release a payment run). Only the deciding role may decide, and the person who raised a request may not decide it. Confirm the option with the user before calling.',
    inputSchema: {
      case_id: z.string().regex(/^LIVE-\d{4}$/),
      option_id: z.string().min(1).max(40),
      person_id: z.enum(PEOPLE.map((p) => p.personId) as [string, ...string[]]).describe('Who is deciding (the signed-in person). Demo people: ' + PEOPLE.map((p) => `${p.personId} = ${p.name}, ${p.roleName}`).join('; ')),
      note: z.string().max(500).optional(),
    },
    annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: true },
  }, async ({ case_id, option_id, person_id, note }) => guard(async () => {
    if (identity) console.log(`MCP decide ${case_id} ${option_id} as ${person_id} by ${identity.email}`);
    const c = await decideCase(ctx(), case_id, option_id, person_id, note);
    return text(`${c.id} ${c.status}: ${c.decision}. ${c.outcome}`, { case: publicCase(c) });
  }));

  server.registerTool('audit_trail', {
    title: 'Audit trail',
    description: 'What the digital employees and people did, newest first, with the ERP record each action touched.',
    inputSchema: { limit: z.number().int().min(1).max(200).optional(), case_id: z.string().optional() },
    annotations: { readOnlyHint: true },
  }, async ({ limit, case_id }) => guard(async () => {
    const items = store.state.audit.filter((a) => !case_id || a.caseId === case_id).slice(0, limit ?? 30);
    return text(items.map((a) => `- ${a.at.slice(0, 16).replace('T', ' ')} ${a.actor.name}: ${a.action}. ${a.detail}${a.caseId ? ` (${a.caseId})` : ''}`).join('\n') || 'No activity yet.', { items });
  }));

  server.registerTool('find_records', {
    title: 'Find ERP records',
    description: 'Looks up suppliers, purchase orders or vendor bills in the ERP by name, number or invoice reference.',
    inputSchema: { kind: z.enum(['supplier', 'purchase_order', 'bill']), query: z.string().min(2).max(80) },
    annotations: { readOnlyHint: true },
  }, async ({ kind, query }) => guard(async () => {
    const odoo = ctx().odoo;
    let rows: Row[] = [];
    let lines: string[] = [];
    if (kind === 'supplier') {
      rows = await odoo.searchRead<Row>('res.partner', ['&', ['supplier_rank', '>', 0], '|', ['name', 'ilike', query], ['ref', 'ilike', query]], ['id', 'name', 'ref', 'city', 'email'], { limit: 15 });
      lines = rows.map((r) => `- ${r.ref} ${r.name}, ${r.city || ''} (${odooUrl}/odoo/res.partner/${r.id})`);
    } else if (kind === 'purchase_order') {
      rows = await odoo.searchRead<Row>('purchase.order', ['|', '|', ['name', 'ilike', query], ['partner_id.name', 'ilike', query], ['origin', 'ilike', query]], ['id', 'name', 'partner_id', 'state', 'amount_total', 'date_order', 'receipt_status', 'invoice_status'], { limit: 15, order: 'date_order desc' });
      lines = rows.map((r) => `- ${r.name} ${r.partner_id?.[1]} ${money(r.amount_total)} · ${r.state} · received: ${r.receipt_status || 'n/a'} · billed: ${r.invoice_status} · ordered ${String(r.date_order).slice(0, 10)}`);
    } else {
      rows = await odoo.searchRead<Row>('account.move', ['&', ['move_type', '=', 'in_invoice'], '|', '|', ['ref', 'ilike', query], ['partner_id.name', 'ilike', query], ['invoice_origin', 'ilike', query]], ['id', 'name', 'ref', 'partner_id', 'state', 'payment_state', 'amount_total', 'invoice_date_due', 'invoice_origin'], { limit: 15, order: 'id desc' });
      lines = rows.map((r) => `- ${r.ref || r.name} ${r.partner_id?.[1]} ${money(r.amount_total)} · ${r.state === 'draft' ? 'waiting for the match' : r.state === 'posted' ? (r.payment_state === 'paid' ? 'paid' : `approved, due ${r.invoice_date_due}`) : r.state} · ${r.invoice_origin || ''}`);
    }
    return text(lines.join('\n') || 'Nothing found.', { items: rows });
  }));

  server.registerTool('spend_by_supplier', {
    title: 'Spend by supplier',
    description: 'Confirmed purchase order value by supplier over the last N days, largest first.',
    inputSchema: { days: z.number().int().min(7).max(365).optional(), top: z.number().int().min(1).max(40).optional() },
    annotations: { readOnlyHint: true },
  }, async ({ days, top }) => guard(async () => {
    const since = new Date(Date.now() - (days ?? 90) * 86_400_000).toISOString().slice(0, 10);
    const groups = await ctx().odoo.call<Row[]>('purchase.order', 'read_group', {
      domain: [['state', 'in', ['purchase', 'done']], ['date_order', '>=', since]],
      fields: ['amount_total:sum'],
      groupby: ['partner_id'],
      orderby: 'amount_total desc',
      lazy: false,
    });
    const rows = groups.slice(0, top ?? 10).map((g) => ({ supplier: g.partner_id?.[1], amount: Math.round(g.amount_total * 100) / 100, orders: g.__count }));
    const total = groups.reduce((s, g) => s + g.amount_total, 0);
    return text([`Spend since ${since}: ${money(Math.round(total))} across ${groups.length} suppliers`, ...rows.map((r) => `- ${r.supplier}: ${money(r.amount)} (${r.orders} orders)`)].join('\n'), { since, total, rows });
  }));

  return server;
}

/** Express router for POST /mcp. Stateless: a fresh server and transport per request. */
export function createMcpRouter(
  getOdoo: () => OdooClient | null,
  store: LiveStore,
  odooUrl: string | null,
  token: string | null,
  oauth: OAuthServer | null = null,
): Router {
  const router = express.Router();
  router.use(express.json({ limit: '256kb' }));
  // Either the static token (Claude Code) or an OAuth access token (claude.ai). Open only when neither is set.
  router.use((req, res, next) => {
    if (!token && !oauth) return next();
    const raw = String(req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
    if (token) {
      const given = Buffer.from(raw);
      const want = Buffer.from(token);
      if (given.length === want.length && timingSafeEqual(given, want)) return next();
    }
    const id = oauth && raw ? oauth.verifyAccess(raw) : null;
    if (id) {
      res.locals.identity = id;
      return next();
    }
    if (oauth) res.set('WWW-Authenticate', oauth.challenge(raw ? 'invalid_token' : undefined));
    res.status(401).json({ jsonrpc: '2.0', error: { code: -32001, message: 'Unauthorized' }, id: null });
  });
  router.post('/', async (req: Request, res: Response) => {
    const server = buildMcpServer(getOdoo, store, odooUrl, res.locals.identity as OAuthIdentity | undefined);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on('close', () => {
      void transport.close();
      void server.close();
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  });
  const notAllowed = (_req: Request, res: Response) => res.status(405).json({ jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed.' }, id: null });
  router.get('/', notAllowed);
  router.delete('/', notAllowed);
  return router;
}
