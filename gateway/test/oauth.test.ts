import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { createApp } from '../src/app.ts';
import { readConfig } from '../src/config.ts';
import { LiveStore } from '../src/live/store.ts';

const ISSUER = 'https://demo.example.test';
const REDIRECT = 'https://claude.ai/api/mcp/auth_callback';

async function withApp(env: Record<string, string>, fn: (base: string) => Promise<void>, fetchImpl?: typeof fetch) {
  const config = { ...readConfig({ ODOO_URL: 'http://localhost:8069', ODOO_API_KEY: 'k', OAUTH_ISSUER: ISSUER, OAUTH_DEV_EMAIL: 'cfo@example.com', ...env }), mcpToken: 'static-token' };
  const server = createApp(config, { liveStore: new LiveStore(null), fetchImpl: fetchImpl ?? ((async () => new Response('[]')) as typeof fetch) }).listen(0);
  try {
    await fn(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  } finally {
    server.close();
  }
}

const form = (o: Record<string, string>) => ({ method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(o).toString(), redirect: 'manual' as const });
const mcpList = (base: string, bearer: string) =>
  fetch(`${base}/mcp`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Authorization: `Bearer ${bearer}` }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) });

async function authorize(base: string, clientId: string, challenge: string, extra: Record<string, string> = {}) {
  const q = new URLSearchParams({ response_type: 'code', client_id: clientId, redirect_uri: REDIRECT, code_challenge: challenge, code_challenge_method: 'S256', state: 'xyz', resource: `${ISSUER}/mcp`, ...extra });
  const consent = await fetch(`${base}/oauth/authorize?${q}`);
  assert.equal(consent.status, 200);
  const html = await consent.text();
  assert.match(html, /cfo@example\.com/);
  const txn = /name="txn" value="([^"]+)"/.exec(html)![1];
  const back = await fetch(`${base}/oauth/authorize`, form({ txn, decision: 'allow' }));
  assert.equal(back.status, 302);
  const loc = new URL(back.headers.get('location')!);
  assert.equal(loc.origin + loc.pathname, REDIRECT);
  assert.equal(loc.searchParams.get('state'), 'xyz');
  return loc.searchParams.get('code')!;
}

test('OAuth: discovery, registration, PKCE code flow, MCP call, refresh rotation', async () => {
  await withApp({}, async (base) => {
    const unauth = await fetch(`${base}/mcp`, { method: 'POST' });
    assert.equal(unauth.status, 401);
    assert.match(unauth.headers.get('www-authenticate')!, /resource_metadata="https:\/\/demo\.example\.test\/\.well-known\/oauth-protected-resource\/mcp"/);
    const prm = (await (await fetch(`${base}/.well-known/oauth-protected-resource/mcp`)).json()) as any;
    assert.equal(prm.resource, `${ISSUER}/mcp`);
    const asm = (await (await fetch(`${base}/.well-known/oauth-authorization-server`)).json()) as any;
    assert.deepEqual(asm.code_challenge_methods_supported, ['S256']);

    const reg = await fetch(`${base}/oauth/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ client_name: 'Claude', redirect_uris: [REDIRECT] }) });
    assert.equal(reg.status, 201);
    const { client_id } = (await reg.json()) as any;

    const verifier = randomBytes(32).toString('base64url');
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    const code = await authorize(base, client_id, challenge);

    const wrong = await fetch(`${base}/oauth/token`, form({ grant_type: 'authorization_code', code, client_id, redirect_uri: REDIRECT, code_verifier: randomBytes(32).toString('base64url') }));
    assert.equal(wrong.status, 400); // bad verifier; the code is now spent
    const code2 = await authorize(base, client_id, challenge);
    const tok = await fetch(`${base}/oauth/token`, form({ grant_type: 'authorization_code', code: code2, client_id, redirect_uri: REDIRECT, code_verifier: verifier, resource: `${ISSUER}/mcp` }));
    assert.equal(tok.status, 200);
    const t = (await tok.json()) as any;
    assert.equal(t.token_type, 'Bearer');
    const reuse = await fetch(`${base}/oauth/token`, form({ grant_type: 'authorization_code', code: code2, client_id, redirect_uri: REDIRECT, code_verifier: verifier }));
    assert.equal(reuse.status, 400);

    const list = await mcpList(base, t.access_token);
    assert.equal(list.status, 200);
    assert.equal(((await list.json()) as any).result.tools.length, 8);
    assert.equal((await mcpList(base, 'static-token')).status, 200);
    assert.equal((await mcpList(base, 'nope')).status, 401);

    const r1 = (await (await fetch(`${base}/oauth/token`, form({ grant_type: 'refresh_token', refresh_token: t.refresh_token, client_id }))).json()) as any;
    assert.ok(r1.access_token && r1.refresh_token);
    const r2 = await fetch(`${base}/oauth/token`, form({ grant_type: 'refresh_token', refresh_token: t.refresh_token, client_id }));
    assert.equal(r2.status, 400); // rotated
  });
});

test('OAuth: wrong redirect, missing PKCE, people not on the list and unknown clients are refused', async () => {
  await withApp({ OAUTH_ALLOWED_EMAILS: 'someone@else.com' }, async (base) => {
    const { client_id } = (await (await fetch(`${base}/oauth/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ redirect_uris: [REDIRECT] }) })).json()) as any;
    const base_q = { response_type: 'code', client_id, code_challenge: 'x'.repeat(43), code_challenge_method: 'S256' };
    assert.equal((await fetch(`${base}/oauth/authorize?${new URLSearchParams({ ...base_q, redirect_uri: 'https://evil.example/cb' })}`)).status, 400);
    const noPkce = await fetch(`${base}/oauth/authorize?${new URLSearchParams({ response_type: 'code', client_id, redirect_uri: REDIRECT })}`, { redirect: 'manual' });
    assert.equal(noPkce.status, 302);
    assert.equal(new URL(noPkce.headers.get('location')!).searchParams.get('error'), 'invalid_request');
    assert.equal((await fetch(`${base}/oauth/authorize?${new URLSearchParams({ ...base_q, redirect_uri: REDIRECT })}`)).status, 403);
    assert.equal((await fetch(`${base}/oauth/authorize?${new URLSearchParams({ ...base_q, client_id: 'dw-unknown', redirect_uri: REDIRECT })}`)).status, 400);
    const badReg = await fetch(`${base}/oauth/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ redirect_uris: ['http://evil.example/cb'] }) });
    assert.equal(badReg.status, 400);
  });
});

test('OAuth: a Client ID Metadata Document on an allowed host works without registration', async () => {
  const cimd = 'https://claude.ai/oauth/claude-client.json';
  const fetchImpl = (async (url: string | URL) =>
    String(url) === cimd ? Response.json({ client_id: cimd, client_name: 'Claude', redirect_uris: [REDIRECT] }) : new Response('[]')) as typeof fetch;
  await withApp({}, async (base) => {
    const verifier = randomBytes(32).toString('base64url');
    const code = await authorize(base, cimd, createHash('sha256').update(verifier).digest('base64url'));
    const tok = await fetch(`${base}/oauth/token`, form({ grant_type: 'authorization_code', code, client_id: cimd, redirect_uri: REDIRECT, code_verifier: verifier }));
    assert.equal(tok.status, 200);
    const other = await fetch(`${base}/oauth/authorize?${new URLSearchParams({ response_type: 'code', client_id: 'https://evil.example/c.json', redirect_uri: REDIRECT, code_challenge: 'x'.repeat(43), code_challenge_method: 'S256' })}`);
    assert.equal(other.status, 400);
  }, fetchImpl);
});
