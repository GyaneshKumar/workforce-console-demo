import express from 'express';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { CallLog } from './callLog.ts';
import type { GatewayConfig } from './config.ts';
import { ConnectorRegistry } from './connectors.ts';
import { createLiveRouter } from './live/router.ts';
import { createMcpRouter } from './mcp.ts';
import { iapGuard, proxyEmailGuard } from './iap.ts';
import { OAuthServer } from './oauth.ts';
import { PassGate } from './passgate.ts';
import type { LiveStore } from './live/store.ts';

export const GATEWAY_VERSION = '0.1.0';

/**
 * The integration gateway: holds credentials, calls the sandboxes, and
 * returns plain records to the demo. The browser never sees a key.
 * /api/live is the working model: digital employees acting on the sandbox (live/).
 */
export function createApp(config: GatewayConfig, opts: { fetchImpl?: typeof fetch; log?: CallLog; liveStore?: LiveStore } = {}) {
  const log = opts.log ?? new CallLog();
  const registry = new ConnectorRegistry(config, log, opts.fetchImpl);
  const app = express();
  app.disable('x-powered-by');

  // Hosted behind a Google sign-in gate (IAP, or oauth2-proxy on the VM): refuse anything that didn't come through it. /mcp signs people in itself,
  // and the load balancer's health checks don't pass through IAP.
  const open = /^\/(mcp|api\/health|\.well-known|oauth\/(token|register))(\/|$)/;
  if (config.iapAudience) {
    app.use(iapGuard(config.iapAudience, open, opts.fetchImpl));
  } else if (config.passGate) {
    app.set('trust proxy', 1); // behind Caddy: the client address is for rate-limiting sign-in attempts
    const gate = new PassGate({ ...config.passGate, open, secure: !config.passGate.cookieDomain?.startsWith('localhost') });
    app.use(gate.guard());
    app.use(gate.router());
  } else if (config.authEmailHeader) {
    app.use(proxyEmailGuard(config.authEmailHeader, open));
  }
  // Caddy asks this before passing a request to Odoo (forward_auth), so Odoo gets the same check.
  app.get('/api/iap-check', (_req, res) => {
    res.status(204).end();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, version: GATEWAY_VERSION, time: new Date().toISOString() });
  });

  app.get('/api/connectors', async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ items: await registry.all() });
  });

  app.get('/api/calls', (req, res) => {
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
    res.set('Cache-Control', 'no-store');
    res.json({ items: log.recent(limit) });
  });

  const live = createLiveRouter(() => registry.odooClient(), {
    store: opts.liveStore,
    odooPublicUrl: config.odoo.publicUrl ?? config.odoo.url,
    resetCommand: config.demoResetCommand,
  });
  app.use('/api/live', live.router);
  const oauth = config.oauth ? new OAuthServer({ ...config.oauth, fetchImpl: opts.fetchImpl }) : null;
  if (oauth) app.use(oauth.router());
  app.use('/mcp', createMcpRouter(() => registry.odooClient(), live.store, config.odoo.publicUrl ?? config.odoo.url, config.mcpToken, oauth));

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: { code: 'not_found', message: 'No such gateway route.' } });
  });

  // In the hosted demo the gateway also serves the built console (dist/).
  const staticDir = config.staticDir;
  if (staticDir && existsSync(path.join(staticDir, 'index.html'))) {
    app.use(express.static(staticDir, { index: 'index.html', maxAge: '1h' }));
    app.get(/^(?!\/(api|mcp|oauth|\.well-known)(\/|$)).*/, (_req, res) => {
      res.set('Cache-Control', 'no-store');
      res.sendFile(path.join(staticDir, 'index.html'));
    });
  }

  return app;
}
