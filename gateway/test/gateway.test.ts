import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { createApp } from '../src/app.ts';
import { CallLog } from '../src/callLog.ts';
import { daysUntil, isAllowedHost, readConfig } from '../src/config.ts';
import { OdooClient, OdooError } from '../src/odoo/client.ts';

const odooEnv = {
  ODOO_URL: 'http://localhost:8069/',
  ODOO_DB: 'norvik',
  ODOO_API_KEY: 'test-key',
  ODOO_API_KEY_EXPIRES: '2027-03-05',
};

/** Fake Odoo: answers search_count with fixed numbers and records each request. */
function fakeOdoo(status = 200) {
  const requests: { url: string; init: RequestInit }[] = [];
  const counts: Record<string, number> = { 'res.partner': 7, 'purchase.order': 4, 'stock.picking': 3, 'account.move': 3 };
  const impl = (async (url: string | URL, init?: RequestInit) => {
    requests.push({ url: String(url), init: init ?? {} });
    if (status !== 200) return new Response(JSON.stringify({ message: 'Invalid apikey' }), { status });
    const model = String(url).split('/json/2/')[1].split('/')[0];
    return new Response(JSON.stringify(counts[model] ?? 0), { status: 200 });
  }) as typeof fetch;
  return { impl, requests };
}

async function getJson(app: ReturnType<typeof createApp>, path: string) {
  const server = app.listen(0);
  try {
    const { port } = server.address() as AddressInfo;
    const res = await fetch(`http://127.0.0.1:${port}${path}`);
    return { status: res.status, body: (await res.json()) as any };
  } finally {
    server.close();
  }
}

test('config trims the Odoo URL and reads the sandbox list', () => {
  const c = readConfig({ ...odooEnv, SANDBOX_HOSTS: 'localhost, Odoo.Internal ' });
  assert.equal(c.odoo.url, 'http://localhost:8069');
  assert.deepEqual(c.sandboxHosts, ['localhost', 'odoo.internal']);
});

test('only sandbox hosts are allowed', () => {
  assert.equal(isAllowedHost('http://localhost:8069', ['localhost']), true);
  assert.equal(isAllowedHost('https://erp.example.com', ['localhost']), false);
  assert.equal(isAllowedHost('not a url', ['localhost']), false);
});

test('days until key expiry', () => {
  assert.equal(daysUntil('2027-03-05', new Date(2027, 2, 1, 15)), 4);
  assert.equal(daysUntil(null), null);
});

test('Odoo client sends a JSON-2 call with bearer key and database header, and logs a hash only', async () => {
  const { impl, requests } = fakeOdoo();
  const log = new CallLog();
  const client = new OdooClient({ url: 'http://localhost:8069', db: 'norvik', apiKey: 'k', sandboxHosts: ['localhost'], log, fetchImpl: impl });
  const n = await client.searchCount('res.partner', [['ref', '=like', 'SUP-%']]);
  assert.equal(n, 7);
  assert.equal(requests[0].url, 'http://localhost:8069/json/2/res.partner/search_count');
  const headers = requests[0].init.headers as Record<string, string>;
  assert.equal(headers.Authorization, 'bearer k');
  assert.equal(headers['X-Odoo-Database'], 'norvik');
  const [entry] = log.recent();
  assert.equal(entry.outcome, 'succeeded');
  assert.equal(entry.requestHash, CallLog.hash({ domain: [['ref', '=like', 'SUP-%']] }));
  assert.ok(!JSON.stringify(entry).includes('SUP-%'), 'request body must not be stored');
});

test('Odoo client refuses a host that is not a sandbox, without calling it', async () => {
  const { impl, requests } = fakeOdoo();
  const log = new CallLog();
  const client = new OdooClient({ url: 'https://erp.example.com', db: 'x', apiKey: 'k', sandboxHosts: ['localhost'], log, fetchImpl: impl });
  await assert.rejects(client.searchCount('res.partner', []), (e: OdooError) => e.kind === 'blocked_host');
  assert.equal(requests.length, 0);
  assert.equal(log.recent()[0].outcome, 'refused');
});

test('connectors: Odoo connected with Norvik record counts, planned connectors listed', async () => {
  const { impl } = fakeOdoo();
  const { status, body } = await getJson(createApp(readConfig(odooEnv), { fetchImpl: impl }), '/api/connectors');
  assert.equal(status, 200);
  const odoo = body.items.find((c: any) => c.id === 'odoo');
  assert.equal(odoo.state, 'connected');
  assert.equal(odoo.kind, 'native');
  assert.deepEqual(odoo.records, { suppliers: 7, purchaseOrders: 4, receipts: 3, bills: 3 });
  assert.equal(odoo.keyExpiresOn, '2027-03-05');
  assert.ok(body.items.some((c: any) => c.id === 'quickbooks' && c.state === 'planned'));
  assert.ok(!JSON.stringify(body).includes('test-key'), 'the key never leaves the gateway');
});

test('connectors: bad key shows auth_failed with the reason', async () => {
  const { impl } = fakeOdoo(401);
  const { body } = await getJson(createApp(readConfig(odooEnv), { fetchImpl: impl }), '/api/connectors');
  const odoo = body.items.find((c: any) => c.id === 'odoo');
  assert.equal(odoo.state, 'auth_failed');
  assert.match(odoo.lastError, /Invalid apikey/);
});

test('connectors: Odoo down shows unreachable', async () => {
  const impl = (async () => {
    throw new Error('connect ECONNREFUSED');
  }) as typeof fetch;
  const { body } = await getJson(createApp(readConfig(odooEnv), { fetchImpl: impl }), '/api/connectors');
  assert.equal(body.items.find((c: any) => c.id === 'odoo').state, 'unreachable');
});

test('connectors: no credentials shows not_configured and makes no call', async () => {
  const { impl, requests } = fakeOdoo();
  const { body } = await getJson(createApp(readConfig({}), { fetchImpl: impl }), '/api/connectors');
  assert.equal(body.items.find((c: any) => c.id === 'odoo').state, 'not_configured');
  assert.equal(requests.length, 0);
});

test('health and unknown routes', async () => {
  const app = createApp(readConfig({}));
  assert.equal((await getJson(app, '/api/health')).body.ok, true);
  assert.equal((await getJson(app, '/api/nope')).status, 404);
});
