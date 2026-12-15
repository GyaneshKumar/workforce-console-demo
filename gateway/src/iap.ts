import { createPublicKey, verify as verifySig, type JsonWebKey, type KeyObject } from 'node:crypto';
import type { RequestHandler } from 'express';

/**
 * Checks Google Identity-Aware Proxy's signed header (x-goog-iap-jwt-assertion), so a request that
 * reached the VM around the load balancer is refused. Only used when IAP_AUDIENCE is set (hosted demo).
 * https://cloud.google.com/iap/docs/signed-headers-howto
 */
const IAP_KEYS_URL = 'https://www.gstatic.com/iap/verify/public_key-jwk';
const IAP_ISSUER = 'https://cloud.google.com/iap';

type Jwk = JsonWebKey & { kid: string };
let keyCache: { at: number; keys: Map<string, KeyObject> } | null = null;

async function iapKeys(fetchImpl: typeof fetch): Promise<Map<string, KeyObject>> {
  if (keyCache && Date.now() - keyCache.at < 60 * 60 * 1000) return keyCache.keys;
  const res = await fetchImpl(IAP_KEYS_URL);
  if (!res.ok) throw new Error(`IAP keys: HTTP ${res.status}`);
  const body = (await res.json()) as { keys: Jwk[] };
  const keys = new Map(body.keys.map((k) => [k.kid, createPublicKey({ key: k, format: 'jwk' })]));
  keyCache = { at: Date.now(), keys };
  return keys;
}

const b64json = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));

export interface IapIdentity {
  email: string;
  sub: string;
}

export async function verifyIapJwt(
  token: string,
  audience: string,
  opts: { fetchImpl?: typeof fetch; keys?: Map<string, KeyObject>; now?: number } = {},
): Promise<IapIdentity> {
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('malformed token');
  const [h, p, s] = parts;
  const header = b64json(h) as { alg?: string; kid?: string };
  if (header.alg !== 'ES256' || !header.kid) throw new Error('unexpected algorithm');
  const keys = opts.keys ?? (await iapKeys(opts.fetchImpl ?? fetch));
  const key = keys.get(header.kid);
  if (!key) throw new Error('unknown key');
  const ok = verifySig('sha256', Buffer.from(`${h}.${p}`), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url'));
  if (!ok) throw new Error('bad signature');
  const claims = b64json(p) as { iss?: string; aud?: string; exp?: number; iat?: number; email?: string; sub?: string };
  const now = Math.floor((opts.now ?? Date.now()) / 1000);
  if (claims.iss !== IAP_ISSUER) throw new Error('wrong issuer');
  if (claims.aud !== audience) throw new Error('wrong audience');
  if (!claims.exp || claims.exp < now - 30) throw new Error('expired');
  if (claims.iat && claims.iat > now + 30) throw new Error('issued in the future');
  if (!claims.email || !claims.sub) throw new Error('no identity');
  return { email: claims.email.replace(/^accounts\.google\.com:/, ''), sub: claims.sub };
}

/** Express guard. Paths in `open` skip the check (MCP has its own sign-in; health checks bypass IAP). */
export function iapGuard(audience: string, open: RegExp, fetchImpl?: typeof fetch): RequestHandler {
  return (req, res, next) => {
    if (open.test(req.path)) return next();
    const token = req.get('x-goog-iap-jwt-assertion');
    if (!token) return res.status(401).json({ error: { code: 'iap_required', message: 'Sign in through the demo address.' } });
    verifyIapJwt(token, audience, { fetchImpl })
      .then((id) => {
        res.locals.iapEmail = id.email;
        next();
      })
      .catch(() => res.status(401).json({ error: { code: 'iap_invalid', message: 'Sign-in could not be verified.' } }));
  };
}

/**
 * The on-VM gate (oauth2-proxy behind Caddy) passes the signed-in Google account in a header. Caddy
 * strips any copy a client sends and the gateway is reachable only through Caddy, so the header is
 * trusted here; requests without it are refused. Paths in `open` skip the check.
 */
export function proxyEmailGuard(header: string, open: RegExp): RequestHandler {
  return (req, res, next) => {
    if (open.test(req.path)) return next();
    const email = req.get(header)?.trim().toLowerCase();
    if (!email) return res.status(401).json({ error: { code: 'signin_required', message: 'Sign in through the demo address.' } });
    res.locals.iapEmail = email;
    next();
  };
}
