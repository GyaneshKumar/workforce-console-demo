import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { createApp } from '../src/app.ts';
import { readConfig } from '../src/config.ts';
import { verifyIapJwt } from '../src/iap.ts';
import { LiveStore } from '../src/live/store.ts';

const AUD = '/projects/123/global/backendServices/456';
const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'ES256' };
const keys = new Map([['k1', publicKey]]);

function token(claims: Record<string, unknown>, kid = 'k1') {
  const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const head = `${enc({ alg: 'ES256', kid })}.${enc(claims)}`;
  const sig = sign('sha256', Buffer.from(head), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  return `${head}.${sig}`;
}
const now = Math.floor(Date.now() / 1000);
const good = { iss: 'https://cloud.google.com/iap', aud: AUD, exp: now + 600, iat: now, email: 'accounts.google.com:cfo@example.com', sub: 'accounts.google.com:1' };

test('IAP header: a valid token passes; wrong audience, issuer, expiry or key is refused', async () => {
  assert.equal((await verifyIapJwt(token(good), AUD, { keys })).email, 'cfo@example.com');
  for (const bad of [{ ...good, aud: '/other' }, { ...good, iss: 'x' }, { ...good, exp: now - 600 }]) {
    await assert.rejects(verifyIapJwt(token(bad), AUD, { keys }));
  }
  await assert.rejects(verifyIapJwt(token(good, 'k2'), AUD, { keys }));
  const t = token(good);
  await assert.rejects(verifyIapJwt(t.slice(0, -4) + 'AAAA', AUD, { keys }));
});

test('with IAP_AUDIENCE set, the app refuses requests without the header, except /mcp and health', async () => {
  const config = { ...readConfig({ ODOO_URL: 'http://localhost:8069', ODOO_API_KEY: 'k' }), mcpToken: 't', iapAudience: AUD };
  const fetchImpl = (async (url: string | URL) =>
    String(url).includes('gstatic.com') ? Response.json({ keys: [jwk] }) : new Response('[]')) as typeof fetch;
  const server = createApp(config, { liveStore: new LiveStore(null), fetchImpl }).listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    assert.equal((await fetch(`${base}/api/live/people`)).status, 401);
    assert.equal((await fetch(`${base}/api/iap-check`)).status, 401);
    assert.equal((await fetch(`${base}/api/health`)).status, 200);
    assert.equal((await fetch(`${base}/mcp`, { method: 'POST' })).status, 401); // its own token check, not IAP
    const ok = await fetch(`${base}/api/iap-check`, { headers: { 'x-goog-iap-jwt-assertion': token(good) } });
    assert.equal(ok.status, 204);
    const people = await fetch(`${base}/api/live/people`, { headers: { 'x-goog-iap-jwt-assertion': token(good) } });
    assert.equal(people.status, 200);
  } finally {
    server.close();
  }
});

test('with AUTH_EMAIL_HEADER set, the gateway needs the gate header except on Claude and health paths', async () => {
  const config = { ...readConfig({ ODOO_URL: 'http://localhost:8069', ODOO_API_KEY: 'k', AUTH_EMAIL_HEADER: 'x-auth-request-email', OAUTH_ISSUER: 'https://demo.example.test' }), mcpToken: 't' };
  const server = createApp(config, { liveStore: new LiveStore(null), fetchImpl: (async () => new Response('[]')) as typeof fetch }).listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    assert.equal((await fetch(`${base}/api/live/people`)).status, 401);
    assert.equal((await fetch(`${base}/api/health`)).status, 200);
    assert.equal((await fetch(`${base}/.well-known/oauth-protected-resource/mcp`)).status, 200);
    assert.equal((await fetch(`${base}/api/live/people`, { headers: { 'x-auth-request-email': 'cfo@example.com' } })).status, 200);
    const consent = await fetch(`${base}/oauth/authorize?client_id=x`, { headers: { 'x-auth-request-email': 'cfo@example.com' } });
    assert.equal(consent.status, 400); // reaches the OAuth server (unknown client), not refused by the gate
    assert.equal((await fetch(`${base}/oauth/authorize?client_id=x`)).status, 401);
  } finally {
    server.close();
  }
});
