/**
 * /api/live: the working model. Digital employees run against the Odoo sandbox; people
 * decide the cases they raise; every step lands in the audit trail and in Odoo's chatter.
 */
import { spawn } from 'node:child_process';
import express, { type Request, type Response } from 'express';
import type { OdooClient } from '../odoo/client.ts';
import { AGENTS, PEOPLE, POLICY } from './fixtures.ts';
import { AgentError, CYCLE_ORDER, decideCase, runAgent, type Ctx } from './agents.ts';
import { computeKpis } from './metrics.ts';
import { LiveStore } from './store.ts';
import type { AgentId, LiveCase } from './types.ts';

export interface LiveOptions {
  store?: LiveStore;
  /** Base URL people open Odoo at (for record links). */
  odooPublicUrl?: string | null;
  /** Shell command that restores the sandbox snapshot; reset is off when unset. */
  resetCommand?: string | null;
}

/** The case as the console and the MCP tools see it: no internal payload. */
export function publicCase(c: LiveCase) {
  const { payload: _payload, ...rest } = c;
  return rest;
}

export function agentSummaries(store: LiveStore) {
  return (Object.keys(AGENTS) as AgentId[]).map((id) => {
    const cases = store.state.cases.filter((c) => c.agentId === id);
    return {
      id,
      ...AGENTS[id],
      lastRun: store.state.runs.find((r) => r.agentId === id) ?? null,
      doneByAgent: cases.filter((c) => c.status === 'Done by agent' || c.status === 'Waiting on supplier').length,
      sentToPeople: cases.filter((c) => c.tier !== 'Acts within policy').length,
      waiting: cases.filter((c) => c.status === 'To decide').length,
      hoursReturned: Math.round((cases.reduce((s, c) => s + c.minutesReturned, 0) / 60) * 10) / 10,
    };
  });
}

export function createLiveRouter(getOdoo: () => OdooClient | null, opts: LiveOptions = {}) {
  const store = opts.store ?? new LiveStore();
  const router = express.Router();
  router.use(express.json({ limit: '32kb' }));
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  const ctx = (): Ctx => {
    const odoo = getOdoo();
    if (!odoo) throw new AgentError('Odoo is not configured. Run npm run odoo:setup.', 503);
    return { odoo, store };
  };

  const handle = (fn: (req: Request, res: Response) => Promise<unknown>) => async (req: Request, res: Response) => {
    try {
      await fn(req, res);
    } catch (err) {
      const status = err instanceof AgentError ? err.status : 502;
      res.status(status).json({ error: { message: (err as Error).message } });
    }
  };

  router.get('/overview', handle(async (_req, res) => {
    const c = ctx();
    res.json({
      paused: store.state.paused,
      odooUrl: opts.odooPublicUrl ?? null,
      policy: POLICY,
      kpis: await computeKpis(c.odoo, store.state),
      agents: agentSummaries(store),
      resetAvailable: Boolean(opts.resetCommand),
    });
  }));

  router.get('/people', (_req, res) => {
    res.json({ items: PEOPLE });
  });

  router.get('/cases', (req, res) => {
    const { status, agent, kind } = req.query as Record<string, string | undefined>;
    const items = store.state.cases
      .filter((c) => (!status || c.status === status) && (!agent || c.agentId === agent) && (!kind || c.kind === kind))
      .map(publicCase);
    res.json({ items });
  });

  router.get('/cases/:id', (req, res) => {
    const c = store.findCase(req.params.id);
    if (!c) return res.status(404).json({ error: { message: 'No such case.' } });
    res.json({ case: publicCase(c), audit: store.state.audit.filter((a) => a.caseId === c.id) });
  });

  router.post('/agents/:id/run', handle(async (req, res) => {
    const run = await runAgent(ctx(), req.params.id as AgentId);
    res.json({ run });
  }));

  router.post('/cycle', handle(async (_req, res) => {
    const c = ctx();
    const runs = [];
    for (const id of CYCLE_ORDER) runs.push(await runAgent(c, id));
    res.json({ runs });
  }));

  router.post('/cases/:id/decide', handle(async (req, res) => {
    const { optionId, personId, note } = (req.body ?? {}) as { optionId?: string; personId?: string; note?: string };
    if (!optionId || !personId) throw new AgentError('optionId and personId are required.');
    const c = await decideCase(ctx(), req.params.id, optionId, personId, typeof note === 'string' ? note.slice(0, 500) : undefined);
    res.json({ case: publicCase(c) });
  }));

  router.get('/audit', (req, res) => {
    const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 500);
    res.json({ items: store.state.audit.slice(0, limit) });
  });

  router.post('/pause', (req, res) => {
    const paused = Boolean((req.body ?? {}).paused);
    store.state.paused = paused;
    store.audit({ actor: { kind: 'system', id: 'console', name: 'Console' }, action: paused ? 'Emergency stop on' : 'Emergency stop lifted', detail: paused ? 'Digital employees stopped acting' : 'Digital employees resumed' });
    store.save();
    res.json({ paused });
  });

  let resetting = false;
  router.post('/reset', handle(async (_req, res) => {
    if (!opts.resetCommand) throw new AgentError('Reset is not enabled on this gateway (set DEMO_RESET_CMD).', 404);
    if (resetting) throw new AgentError('A reset is already running.', 409);
    resetting = true;
    try {
      await new Promise<void>((resolve, reject) => {
        const child = spawn(opts.resetCommand!, { shell: true, stdio: 'ignore' });
        child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`Reset failed (exit ${code}).`))));
        child.on('error', reject);
      });
      store.reload();
      res.json({ ok: true });
    } finally {
      resetting = false;
    }
  }));

  return { router, store };
}
