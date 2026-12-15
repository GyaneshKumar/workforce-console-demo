/**
 * Passphrase sign-in for the hosted demo. The address changes on every START WC, so Google sign-in
 * (which needs a fixed return address) is replaced by one strong passphrase that Gyanesh sets.
 *
 * - GET/POST /login: the sign-in page; a correct passphrase sets a signed cookie (12 h) for the demo's
 *   parent domain, so the console and Odoo share one sign-in.
 * - Guard: every route but Claude's (/mcp, OAuth discovery, token, registration) and health needs the
 *   cookie. Browsers are sent to /login; API calls get 401.
 * - /api/auth-check: Caddy asks this before passing a request to Odoo (forward_auth).
 * Failed attempts are slowed and capped per address.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import express, { type Request, type RequestHandler, type Response, type Router } from 'express';

export interface PassGateOptions {
  passphrase: string;
  /** Parent domain for the cookie, e.g. 1.2.3.4.nip.io. null = host-only cookie (local). */
  cookieDomain: string | null;
  /** Public origin of the console, e.g. https://demo.1.2.3.4.nip.io (for links back from Odoo). */
  publicOrigin: string | null;
  /** Paths that skip the check. */
  open: RegExp;
  secure?: boolean;
}

const COOKIE = 'dw_session';
const TTL = 12 * 60 * 60;
const IDENTITY = 'presenter';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export class PassGate {
  private readonly key = randomBytes(32);
  private readonly want: Buffer;
  private failures = new Map<string, { count: number; until: number }>();

  constructor(private readonly opts: PassGateOptions) {
    this.want = createHash('sha256').update(opts.passphrase).digest();
  }

  private sign(exp: number) {
    return `${exp}.${createHmac('sha256', this.key).update(String(exp)).digest('base64url')}`;
  }

  valid(req: Request): boolean {
    const raw = (req.headers.cookie ?? '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
    if (!raw) return false;
    const [exp] = raw.split('.');
    const n = Number(exp);
    if (!Number.isFinite(n) || n < Date.now() / 1000) return false;
    const a = Buffer.from(raw);
    const b = Buffer.from(this.sign(n));
    return a.length === b.length && timingSafeEqual(a, b);
  }

  /** Only send people back to the demo's own names. */
  private safeReturn(rd: unknown): string {
    if (typeof rd !== 'string' || !rd) return '/';
    if (rd.startsWith('/') && !rd.startsWith('//')) return rd;
    try {
      const u = new URL(rd);
      const d = this.opts.cookieDomain;
      if (u.protocol === 'https:' && d && (u.hostname === d || u.hostname.endsWith(`.${d}`))) return u.toString();
    } catch {
      /* fall through */
    }
    return '/';
  }

  guard(): RequestHandler {
    return (req, res, next) => {
      if (this.opts.open.test(req.path) || req.path === '/login' || req.path === '/logout') return next();
      if (this.valid(req)) {
        res.locals.iapEmail = IDENTITY;
        return next();
      }
      if (req.path === '/api/auth-check') return res.status(401).end();
      const wantsHtml = req.method === 'GET' && (req.get('accept') ?? '').includes('text/html');
      if (wantsHtml) return res.redirect(302, `/login?rd=${encodeURIComponent(req.originalUrl)}`);
      res.status(401).json({ error: { code: 'signin_required', message: 'Sign in with the demo passphrase.' } });
    };
  }

  router(): Router {
    const r = express.Router();
    r.get('/login', (req, res) => {
      res.set('Cache-Control', 'no-store').type('html').send(loginPage(this.safeReturn(req.query.rd), false));
    });
    r.post('/login', express.urlencoded({ extended: false, limit: '4kb' }), (req, res) => {
      const ip = req.ip ?? 'unknown';
      const now = Date.now();
      const f = this.failures.get(ip);
      if (f && f.until > now) return res.status(429).type('html').send(loginPage('/', true, 'Too many attempts. Try again in a few minutes.'));
      const given = createHash('sha256').update(String(req.body?.passphrase ?? '')).digest();
      const rd = this.safeReturn(req.body?.rd);
      if (!timingSafeEqual(given, this.want)) {
        const count = (f?.count ?? 0) + 1;
        this.failures.set(ip, { count, until: count >= 5 ? now + 5 * 60 * 1000 : 0 });
        return setTimeout(() => res.status(401).type('html').send(loginPage(rd, true)), 800);
      }
      this.failures.delete(ip);
      const exp = Math.floor(now / 1000) + TTL;
      res.cookie(COOKIE, this.sign(exp), {
        httpOnly: true,
        secure: this.opts.secure ?? true,
        sameSite: 'lax',
        maxAge: TTL * 1000,
        path: '/',
        ...(this.opts.cookieDomain ? { domain: `.${this.opts.cookieDomain}` } : {}),
      });
      res.redirect(302, rd);
    });
    r.get('/logout', (_req, res) => {
      res.clearCookie(COOKIE, { path: '/', ...(this.opts.cookieDomain ? { domain: `.${this.opts.cookieDomain}` } : {}) });
      res.redirect(302, '/login');
    });
    r.get('/api/auth-check', (_req, res) => res.status(204).end());
    return r;
  }
}

function loginPage(rd: string, failed: boolean, message?: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sign in · Digital Workforce demo</title>
<style>
  body{margin:0;min-height:100vh;display:grid;place-items:center;background:#F6E8CC;color:#1E3C53;font:16px/1.5 "IBM Plex Sans",system-ui,sans-serif}
  main{width:min(380px,calc(100% - 48px));padding:32px;background:#FFFEEE;border:1px solid #DBC6AB;border-radius:12px}
  h1{font:600 26px/1.2 "EB Garamond",Georgia,serif;margin:0 0 6px}
  p{margin:0 0 20px;color:#4a6375;font-size:14px}
  label{display:block;font-size:14px;margin-bottom:6px}
  input{box-sizing:border-box;width:100%;font:inherit;padding:10px 12px;border:1px solid #DBC6AB;border-radius:8px;background:#FFFEEE;color:#1E3C53}
  button{margin-top:16px;width:100%;font:inherit;padding:10px;border-radius:8px;border:1px solid #1E3C53;background:#1E3C53;color:#FFFEEE;cursor:pointer}
  .err{color:#8a3b2e;font-size:14px;margin-top:12px}
</style></head><body><main>
<h1>Digital Workforce</h1><p>Source-to-Pay demo · Norvik Technologies (fictional data)</p>
<form method="post" action="/login">
  <input type="hidden" name="rd" value="${esc(rd)}">
  <label for="p">Demo passphrase</label>
  <input id="p" name="passphrase" type="password" autocomplete="current-password" autofocus required>
  <button>Sign in</button>
  ${failed ? `<div class="err">${esc(message ?? 'That passphrase is not right.')}</div>` : ''}
</form></main></body></html>`;
}
