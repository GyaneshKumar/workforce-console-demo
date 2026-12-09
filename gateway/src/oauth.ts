/**
 * A small OAuth 2.1 authorization server for the MCP endpoint, so claude.ai can connect the plugin
 * as a custom connector and each person signs in as themselves.
 *
 * - Discovery: protected-resource metadata (RFC 9728) and authorization-server metadata (RFC 8414).
 * - Clients: Dynamic Client Registration (RFC 7591) and Client ID Metadata Documents (an https client_id).
 * - Authorization code with PKCE (S256 only), resource indicators (RFC 8707), rotating refresh tokens.
 * - Who signs in: in the hosted demo, /oauth/authorize sits behind Google IAP, so the person is the
 *   Google account IAP verified (same allow-list as the console). Locally, OAUTH_DEV_EMAIL stands in.
 *
 * Tokens are random and stored only as SHA-256 hashes. Clients and refresh tokens persist to a JSON
 * file; codes and access tokens live in memory (a restart just means Claude refreshes).
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response, type Router } from 'express';

export interface OAuthOptions {
  /** Public origin of the demo, e.g. https://demo.1.2.3.4.nip.io */
  issuer: string;
  /** Optional extra allow-list on top of IAP (lower-case emails). Empty = whoever IAP admits. */
  allowedEmails: string[];
  /** Local testing only: the signed-in person when there is no IAP in front. */
  devEmail: string | null;
  /** Where clients and refresh tokens persist. null = memory only (tests). */
  statePath: string | null;
  /** Hosts allowed to serve Client ID Metadata Documents. */
  cimdHosts: string[];
  fetchImpl?: typeof fetch;
  now?: () => number;
}

export interface OAuthIdentity {
  email: string;
  clientId: string;
}

interface Client {
  client_id: string;
  client_name?: string;
  redirect_uris: string[];
  secret_hash?: string;
  created_at: number;
}
interface RefreshRecord { clientId: string; email: string; resource: string; exp: number }
interface Persisted { clients: Record<string, Client>; refresh: Record<string, RefreshRecord> }

const ACCESS_TTL = 60 * 60;
const REFRESH_TTL = 30 * 24 * 60 * 60;
const CODE_TTL = 120;
const TXN_TTL = 10 * 60;

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const token = () => randomBytes(32).toString('base64url');
const safeEq = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function validRedirect(uri: string): boolean {
  try {
    const u = new URL(uri);
    if (u.hash) return false;
    if (u.protocol === 'https:') return true;
    return u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
  } catch {
    return false;
  }
}

export class OAuthServer {
  readonly resource: string;
  private readonly now: () => number;
  private data: Persisted = { clients: {}, refresh: {} };
  private codes = new Map<string, { clientId: string; redirectUri: string; challenge: string; resource: string; email: string; exp: number }>();
  private access = new Map<string, { clientId: string; email: string; resource: string; exp: number }>();
  private txns = new Map<string, { clientId: string; clientName: string; redirectUri: string; state?: string; challenge: string; resource: string; email: string; exp: number }>();
  private cimdCache = new Map<string, { at: number; client: Client }>();

  constructor(private readonly opts: OAuthOptions) {
    this.resource = `${opts.issuer.replace(/\/$/, '')}/mcp`;
    this.now = opts.now ?? (() => Math.floor(Date.now() / 1000));
    if (opts.statePath) {
      try {
        this.data = JSON.parse(readFileSync(opts.statePath, 'utf8')) as Persisted;
      } catch {
        /* first start */
      }
    }
  }

  private save() {
    const p = this.opts.statePath;
    if (!p) return;
    mkdirSync(path.dirname(p), { recursive: true });
    const now = this.now();
    for (const [k, r] of Object.entries(this.data.refresh)) if (r.exp < now) delete this.data.refresh[k];
    writeFileSync(`${p}.tmp`, JSON.stringify(this.data), { mode: 0o600 });
    renameSync(`${p}.tmp`, p);
  }

  private get issuer() {
    return this.opts.issuer.replace(/\/$/, '');
  }

  /** The resource a request names must be this server's MCP endpoint (or be absent). */
  private resourceOk(r: unknown): r is string | undefined {
    if (r === undefined || r === '') return true;
    if (typeof r !== 'string') return false;
    const norm = r.replace(/\/$/, '');
    return norm === this.resource || norm === this.issuer;
  }

  metadataResource() {
    return {
      resource: this.resource,
      authorization_servers: [this.issuer],
      bearer_methods_supported: ['header'],
      resource_name: 'Digital Workforce: Source to Pay (demo)',
    };
  }

  metadataServer() {
    return {
      issuer: this.issuer,
      authorization_endpoint: `${this.issuer}/oauth/authorize`,
      token_endpoint: `${this.issuer}/oauth/token`,
      registration_endpoint: `${this.issuer}/oauth/register`,
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none', 'client_secret_post', 'client_secret_basic'],
      scopes_supported: ['mcp'],
      client_id_metadata_document_supported: true,
    };
  }

  /** WWW-Authenticate value for a 401 from /mcp. */
  challenge(error?: 'invalid_token') {
    return `Bearer resource_metadata="${this.issuer}/.well-known/oauth-protected-resource/mcp"${error ? `, error="${error}"` : ''}`;
  }

  verifyAccess(raw: string): OAuthIdentity | null {
    const rec = this.access.get(sha(raw));
    if (!rec || rec.exp < this.now() || rec.resource !== this.resource) return null;
    return { email: rec.email, clientId: rec.clientId };
  }

  private async client(clientId: string): Promise<Client | null> {
    if (this.data.clients[clientId]) return this.data.clients[clientId];
    if (!clientId.startsWith('https://')) return null;
    const cached = this.cimdCache.get(clientId);
    if (cached && Date.now() - cached.at < 60 * 60 * 1000) return cached.client;
    let url: URL;
    try {
      url = new URL(clientId);
    } catch {
      return null;
    }
    if (!this.opts.cimdHosts.includes(url.hostname.toLowerCase())) return null;
    try {
      const res = await (this.opts.fetchImpl ?? fetch)(url, { signal: AbortSignal.timeout(5000), redirect: 'error', headers: { Accept: 'application/json' } });
      if (!res.ok) return null;
      const body = await res.text();
      if (body.length > 64 * 1024) return null;
      const doc = JSON.parse(body) as { client_id?: string; client_name?: string; redirect_uris?: unknown };
      if (doc.client_id !== clientId || !Array.isArray(doc.redirect_uris)) return null;
      const uris = doc.redirect_uris.filter((u): u is string => typeof u === 'string' && validRedirect(u));
      if (!uris.length) return null;
      const client: Client = { client_id: clientId, client_name: doc.client_name?.slice(0, 80), redirect_uris: uris, created_at: this.now() };
      this.cimdCache.set(clientId, { at: Date.now(), client });
      return client;
    } catch {
      return null;
    }
  }

  private email(req: Request, res: Response): string | null {
    const e = (res.locals.iapEmail as string | undefined) ?? this.opts.devEmail ?? null;
    if (!e) return null;
    const email = e.toLowerCase();
    if (this.opts.allowedEmails.length && !this.opts.allowedEmails.includes(email)) return null;
    return email;
  }

  router(): Router {
    const r = express.Router();
    const form = [express.urlencoded({ extended: false, limit: '32kb' }), express.json({ limit: '32kb' })];
    const noStore = (res: Response) => res.set({ 'Cache-Control': 'no-store', Pragma: 'no-cache' });
    const oauthError = (res: Response, status: number, error: string, description: string) =>
      noStore(res).status(status).json({ error, error_description: description });

    r.get(['/.well-known/oauth-protected-resource', '/.well-known/oauth-protected-resource/mcp'], (_req, res) => {
      res.json(this.metadataResource());
    });
    r.get(['/.well-known/oauth-authorization-server', '/.well-known/oauth-authorization-server/mcp', '/.well-known/openid-configuration'], (_req, res) => {
      res.json(this.metadataServer());
    });

    r.post('/oauth/register', ...form, (req, res) => {
      const b = (req.body ?? {}) as Record<string, unknown>;
      const uris = Array.isArray(b.redirect_uris) ? b.redirect_uris.filter((u): u is string => typeof u === 'string') : [];
      if (!uris.length || uris.length > 10 || !uris.every(validRedirect)) {
        return oauthError(res, 400, 'invalid_redirect_uri', 'redirect_uris must be https (or http on localhost).');
      }
      if (Object.keys(this.data.clients).length > 500) return oauthError(res, 400, 'invalid_client_metadata', 'Too many clients registered.');
      const method = typeof b.token_endpoint_auth_method === 'string' ? b.token_endpoint_auth_method : 'none';
      const confidential = method === 'client_secret_post' || method === 'client_secret_basic';
      const clientId = `dw-${token().slice(0, 24)}`;
      const secret = confidential ? token() : undefined;
      const name = typeof b.client_name === 'string' ? b.client_name.slice(0, 80) : undefined;
      this.data.clients[clientId] = { client_id: clientId, client_name: name, redirect_uris: uris, secret_hash: secret ? sha(secret) : undefined, created_at: this.now() };
      this.save();
      noStore(res).status(201).json({
        client_id: clientId,
        client_id_issued_at: this.now(),
        ...(secret ? { client_secret: secret, client_secret_expires_at: 0 } : {}),
        client_name: name,
        redirect_uris: uris,
        token_endpoint_auth_method: confidential ? method : 'none',
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
      });
    });

    r.get('/oauth/authorize', async (req, res) => {
      const q = req.query as Record<string, string | undefined>;
      const client = q.client_id ? await this.client(q.client_id) : null;
      // Until the redirect URI is known to be the client's, errors are shown here, never redirected.
      if (!client) return res.status(400).type('html').send(page('Unknown app', 'This app is not registered with the demo.'));
      if (!q.redirect_uri || !client.redirect_uris.includes(q.redirect_uri)) {
        return res.status(400).type('html').send(page('Wrong return address', 'The app asked to return to an address it did not register.'));
      }
      const back = (error: string, description: string) => {
        const u = new URL(q.redirect_uri!);
        u.searchParams.set('error', error);
        u.searchParams.set('error_description', description);
        if (q.state) u.searchParams.set('state', q.state);
        u.searchParams.set('iss', this.issuer);
        return res.redirect(302, u.toString());
      };
      if (q.response_type !== 'code') return back('unsupported_response_type', 'Only the authorization code flow is supported.');
      if (!q.code_challenge || q.code_challenge_method !== 'S256') return back('invalid_request', 'PKCE with S256 is required.');
      if (!this.resourceOk(q.resource)) return back('invalid_target', 'This server only issues tokens for its MCP endpoint.');
      const email = this.email(req, res);
      if (!email) return res.status(403).type('html').send(page('Not on the list', 'Your account is not allowed to use this demo. Ask Gyanesh to add it.'));

      const txn = token();
      const clientName = client.client_name ?? new URL(q.redirect_uri).hostname;
      this.txns.set(txn, { clientId: client.client_id, clientName, redirectUri: q.redirect_uri, state: q.state, challenge: q.code_challenge, resource: this.resource, email, exp: this.now() + TXN_TTL });
      res.set('Cache-Control', 'no-store').set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; form-action 'self' https: http://localhost:* http://127.0.0.1:*; frame-ancestors 'none'").type('html').send(
        page(
          'Connect Claude to the demo',
          `<p><b>${esc(clientName)}</b> wants to use the Source-to-Pay demo as <b>${esc(email)}</b>: read cases and records, run the digital employees, and record decisions you confirm.</p>
           <p class="muted">It returns to ${esc(new URL(q.redirect_uri).origin)}.</p>
           <form method="post" action="/oauth/authorize">
             <input type="hidden" name="txn" value="${txn}">
             <button name="decision" value="allow">Allow</button>
             <button name="decision" value="deny" class="secondary">Cancel</button>
           </form>`,
        ),
      );
    });

    r.post('/oauth/authorize', ...form, (req, res) => {
      const b = (req.body ?? {}) as Record<string, string>;
      const t = b.txn ? this.txns.get(b.txn) : undefined;
      if (b.txn) this.txns.delete(b.txn);
      if (!t || t.exp < this.now()) return res.status(400).type('html').send(page('Expired', 'This request expired. Start the connection again from Claude.'));
      // The person approving must be the person who started it.
      const email = this.email(req, res);
      if (!email || email !== t.email) return res.status(403).type('html').send(page('Not allowed', 'Sign in as the same account that started this connection.'));
      const u = new URL(t.redirectUri);
      if (t.state) u.searchParams.set('state', t.state);
      u.searchParams.set('iss', this.issuer);
      if (b.decision !== 'allow') {
        u.searchParams.set('error', 'access_denied');
        return res.redirect(302, u.toString());
      }
      const code = token();
      this.codes.set(sha(code), { clientId: t.clientId, redirectUri: t.redirectUri, challenge: t.challenge, resource: t.resource, email: t.email, exp: this.now() + CODE_TTL });
      u.searchParams.set('code', code);
      console.log(`OAuth: ${t.email} connected ${t.clientName}`);
      res.redirect(302, u.toString());
    });

    r.post('/oauth/token', ...form, async (req, res) => {
      const b = (req.body ?? {}) as Record<string, string>;
      let clientId = b.client_id;
      let secret = b.client_secret;
      const basic = /^Basic\s+(.+)$/i.exec(req.get('authorization') ?? '');
      if (basic) {
        const [id, s] = Buffer.from(basic[1], 'base64').toString('utf8').split(':');
        clientId = decodeURIComponent(id ?? '');
        secret = decodeURIComponent(s ?? '');
      }
      const client = clientId ? await this.client(clientId) : null;
      if (!client) return oauthError(res, 401, 'invalid_client', 'Unknown client.');
      if (client.secret_hash && !(secret && safeEq(sha(secret), client.secret_hash))) return oauthError(res, 401, 'invalid_client', 'Client authentication failed.');
      if (!this.resourceOk(b.resource)) return oauthError(res, 400, 'invalid_target', 'Unknown resource.');

      let email: string;
      if (b.grant_type === 'authorization_code') {
        const key = sha(b.code ?? '');
        const c = this.codes.get(key);
        this.codes.delete(key);
        if (!c || c.exp < this.now() || c.clientId !== client.client_id || c.redirectUri !== b.redirect_uri) {
          return oauthError(res, 400, 'invalid_grant', 'The code is invalid, expired or was issued to another app.');
        }
        const verifier = b.code_verifier ?? '';
        if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier) || createHash('sha256').update(verifier).digest('base64url') !== c.challenge) {
          return oauthError(res, 400, 'invalid_grant', 'PKCE verification failed.');
        }
        email = c.email;
      } else if (b.grant_type === 'refresh_token') {
        const key = sha(b.refresh_token ?? '');
        const rec = this.data.refresh[key];
        if (!rec || rec.exp < this.now() || rec.clientId !== client.client_id) return oauthError(res, 400, 'invalid_grant', 'The refresh token is invalid or expired.');
        if (this.opts.allowedEmails.length && !this.opts.allowedEmails.includes(rec.email)) {
          delete this.data.refresh[key];
          this.save();
          return oauthError(res, 400, 'invalid_grant', 'This account is no longer allowed.');
        }
        delete this.data.refresh[key]; // rotate
        email = rec.email;
      } else {
        return oauthError(res, 400, 'unsupported_grant_type', 'Use authorization_code or refresh_token.');
      }

      const accessToken = token();
      const refreshToken = token();
      this.access.set(sha(accessToken), { clientId: client.client_id, email, resource: this.resource, exp: this.now() + ACCESS_TTL });
      this.data.refresh[sha(refreshToken)] = { clientId: client.client_id, email, resource: this.resource, exp: this.now() + REFRESH_TTL };
      this.save();
      for (const [k, a] of this.access) if (a.exp < this.now()) this.access.delete(k);
      noStore(res).json({ access_token: accessToken, token_type: 'Bearer', expires_in: ACCESS_TTL, refresh_token: refreshToken, scope: 'mcp' });
    });

    return r;
  }
}

function page(title: string, body: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<style>
  body{margin:0;min-height:100vh;display:grid;place-items:center;background:#F6E8CC;color:#1E3C53;font:16px/1.5 "IBM Plex Sans",system-ui,sans-serif}
  main{max-width:440px;margin:24px;padding:32px;background:#FFFEEE;border:1px solid #DBC6AB;border-radius:12px}
  h1{font:600 26px/1.2 "EB Garamond",Georgia,serif;margin:0 0 16px}
  .muted{color:#4a6375;font-size:14px}
  button{font:inherit;padding:10px 20px;border-radius:8px;border:1px solid #1E3C53;background:#1E3C53;color:#FFFEEE;cursor:pointer;margin-right:8px}
  button.secondary{background:transparent;color:#1E3C53}
</style></head><body><main><h1>${esc(title)}</h1>${body.startsWith('<') ? body : `<p>${esc(body)}</p>`}</main></body></html>`;
}
