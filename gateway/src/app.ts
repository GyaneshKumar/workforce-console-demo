import express from 'express';
import { CallLog } from './callLog.ts';
import type { GatewayConfig } from './config.ts';
import { ConnectorRegistry } from './connectors.ts';

export const GATEWAY_VERSION = '0.1.0';

/**
 * The integration gateway: holds credentials, calls the sandboxes, and
 * returns plain records to the demo. The browser never sees a key.
 * Slice 2a is read-only: health, connector status and the call log.
 */
export function createApp(config: GatewayConfig, opts: { fetchImpl?: typeof fetch; log?: CallLog } = {}) {
  const log = opts.log ?? new CallLog();
  const registry = new ConnectorRegistry(config, log, opts.fetchImpl);
  const app = express();
  app.disable('x-powered-by');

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

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: { code: 'not_found', message: 'No such gateway route.' } });
  });

  return app;
}
