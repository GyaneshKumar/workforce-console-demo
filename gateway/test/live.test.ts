import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { createApp } from '../src/app.ts';
import { readConfig } from '../src/config.ts';
import { LiveStore } from '../src/live/store.ts';
import type { LiveCase } from '../src/live/types.ts';

const config = { ...readConfig({ ODOO_URL: 'http://localhost:8069', ODOO_API_KEY: 'k' }), mcpToken: 'secret-token' };

function seededStore() {
  const store = new LiveStore(null);
  store.addCase({
    agentId: 'onboarding-specialist', kind: 'onboarding', subjectKey: 'portal:T', title: 'New supplier: Test Co', stageLine: 'Source 2.7 · T',
    status: 'To decide', tier: 'Recommends, person approves', summary: 's', recommendation: 'Approve', checks: [], facts: [], records: [],
    decidingRoleId: 'supplier-master-lead', decidingRoleName: 'Supplier master lead',
    options: [{ id: 'approve', label: 'Approve', effect: 'e' }], recommendedOptionId: 'approve',
    requestedBy: { personId: 'rafael-costa', name: 'Rafael Costa' },
    createdAt: new Date().toISOString(), minutesReturned: 50, payload: { submissionId: 'T' },
  } as Omit<LiveCase, 'id'>);
  return store;
}

async function withServer(store: LiveStore, fn: (base: string) => Promise<void>) {
  const app = createApp(config, { liveStore: store, fetchImpl: (async () => new Response('[]')) as typeof fetch });
  const server = app.listen(0);
  try {
    await fn(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  } finally {
    server.close();
  }
}

const post = (url: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...headers }, body: JSON.stringify(body) });

test('decisions are refused for the wrong role and for the person who raised the request', async () => {
  const store = seededStore();
  await withServer(store, async (base) => {
    const wrongRole = await post(`${base}/api/live/cases/LIVE-0001/decide`, { optionId: 'approve', personId: 'david-patel' });
    assert.equal(wrongRole.status, 403);
    assert.match(((await wrongRole.json()) as any).error.message, /Supplier master lead/);
    const sod = await post(`${base}/api/live/cases/LIVE-0001/decide`, { optionId: 'approve', personId: 'rafael-costa' });
    assert.equal(sod.status, 403);
    assert.match(((await sod.json()) as any).error.message, /Segregation of duties/);
    assert.equal(store.findCase('LIVE-0001')!.status, 'To decide');
  });
});

test('emergency stop blocks agent runs', async () => {
  const store = seededStore();
  await withServer(store, async (base) => {
    await post(`${base}/api/live/pause`, { paused: true });
    const run = await post(`${base}/api/live/agents/exceptions-analyst/run`, {});
    assert.equal(run.status, 409);
  });
});

test('cases never expose their internal payload', async () => {
  await withServer(seededStore(), async (base) => {
    const body = (await (await fetch(`${base}/api/live/cases`)).json()) as { items: Record<string, unknown>[] };
    assert.equal(body.items.length, 1);
    assert.equal('payload' in body.items[0], false);
  });
});

test('the MCP endpoint needs the bearer token and lists the tools', async () => {
  await withServer(seededStore(), async (base) => {
    const denied = await post(`${base}/mcp`, { jsonrpc: '2.0', id: 1, method: 'tools/list' });
    assert.equal(denied.status, 401);
    const ok = await post(`${base}/mcp`, { jsonrpc: '2.0', id: 1, method: 'tools/list' }, { Authorization: 'Bearer secret-token' });
    const names = ((await ok.json()) as any).result.tools.map((t: { name: string }) => t.name);
    for (const n of ['s2p_overview', 'list_cases', 'get_case', 'run_digital_employee', 'decide_case', 'audit_trail', 'find_records', 'spend_by_supplier']) {
      assert.ok(names.includes(n), n);
    }
  });
});

test('get_case over MCP returns the recommendation and options', async () => {
  await withServer(seededStore(), async (base) => {
    const res = await post(`${base}/mcp`, { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'get_case', arguments: { case_id: 'LIVE-0001' } } }, { Authorization: 'Bearer secret-token' });
    const text = ((await res.json()) as any).result.content[0].text as string;
    assert.match(text, /Recommendation: Approve/);
    assert.match(text, /approve: Approve/);
  });
});
