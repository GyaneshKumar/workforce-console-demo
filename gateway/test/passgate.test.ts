import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { createApp } from '../src/app.ts';
import { readConfig } from '../src/config.ts';
import { LiveStore } from '../src/live/store.ts';

test('passphrase sign-in: guarded routes, wrong and right passphrase, Odoo check, Claude paths open', async () => {
  const config = { ...readConfig({ ODOO_URL: 'http://localhost:8069', ODOO_API_KEY: 'k', DEMO_PASSPHRASE: 'correct horse battery staple', COOKIE_DOMAIN: '1.2.3.4.nip.io', OAUTH_ISSUER: 'https://demo.1.2.3.4.nip.io' }), mcpToken: 't' };
  const server = createApp(config, { liveStore: new LiveStore(null), fetchImpl: (async () => new Response('[]')) as typeof fetch }).listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const form = (p: string, rd = '/') => ({ method: 'POST', redirect: 'manual' as const, headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ passphrase: p, rd }).toString() });
  try {
    assert.equal((await fetch(`${base}/api/live/people`)).status, 401);
    const page = await fetch(`${base}/flows/source-to-pay/live`, { redirect: 'manual', headers: { Accept: 'text/html' } });
    assert.equal(page.status, 302);
    assert.match(page.headers.get('location')!, /^\/login\?rd=/);
    assert.equal((await fetch(`${base}/api/auth-check`)).status, 401);
    assert.equal((await fetch(`${base}/api/health`)).status, 200);
    assert.equal((await fetch(`${base}/.well-known/oauth-protected-resource/mcp`)).status, 200);
    assert.equal((await fetch(`${base}/mcp`, { method: 'POST' })).status, 401);

    assert.equal((await fetch(`${base}/login`, form('nope'))).status, 401);
    const ok = await fetch(`${base}/login`, form('correct horse battery staple', 'https://odoo.1.2.3.4.nip.io/odoo'));
    assert.equal(ok.status, 302);
    assert.equal(ok.headers.get('location'), 'https://odoo.1.2.3.4.nip.io/odoo');
    const cookie = ok.headers.get('set-cookie')!;
    assert.match(cookie, /Domain=\.1\.2\.3\.4\.nip\.io/);
    assert.match(cookie, /HttpOnly/);
    const c = cookie.split(';')[0];
    assert.equal((await fetch(`${base}/api/live/people`, { headers: { cookie: c } })).status, 200);
    assert.equal((await fetch(`${base}/api/auth-check`, { headers: { cookie: c } })).status, 204);
    assert.equal((await fetch(`${base}/api/live/people`, { headers: { cookie: `${c.slice(0, -3)}abc` } })).status, 401);

    const evil = await fetch(`${base}/login`, form('correct horse battery staple', 'https://evil.example/'));
    assert.equal(evil.headers.get('location'), '/');
  } finally {
    server.close();
  }
});
