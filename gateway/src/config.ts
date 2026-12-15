import { existsSync } from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

/** Loads .env.odoo (written by npm run odoo:setup) and .env from the repo root. */
export function loadEnvFiles(root = process.cwd()): void {
  for (const name of ['.env.odoo', '.env']) {
    const file = path.join(root, name);
    if (existsSync(file)) dotenv.config({ path: file, quiet: true });
  }
}

export interface GatewayConfig {
  port: number;
  sandboxHosts: string[];
  odoo: {
    url: string | null;
    db: string;
    apiKey: string | null;
    keyExpiresOn: string | null;
    /** Where people open Odoo in a browser, for record links. Defaults to url. */
    publicUrl: string | null;
  };
  /** Restores the demo snapshot (POST /api/live/reset). Off when unset. */
  demoResetCommand: string | null;
  /** Bearer token the MCP endpoint requires. Open (localhost only) when unset. */
  mcpToken: string | null;
  /** Interface to listen on. Localhost unless hosting puts a proxy in front. */
  host: string;
  /** Built console to serve (hosted demo). Unset locally, where Vite serves it. */
  staticDir: string | null;
  /** IAP backend-service audience. When set, every route but /mcp and /api/health needs IAP's signed header. */
  iapAudience: string | null;
  /** Header in which the on-VM Google sign-in gate passes the signed-in email (e.g. x-auth-request-email). */
  authEmailHeader: string | null;
  /** Passphrase sign-in (hosted demo with a changing address). On when DEMO_PASSPHRASE is set. */
  passGate: { passphrase: string; cookieDomain: string | null; publicOrigin: string | null } | null;
  /** OAuth for /mcp (claude.ai custom connector). On when OAUTH_ISSUER (the public origin) is set. */
  oauth: { issuer: string; allowedEmails: string[]; devEmail: string | null; statePath: string | null; cimdHosts: string[] } | null;
}

export function readConfig(env: NodeJS.ProcessEnv = process.env): GatewayConfig {
  return {
    port: Number(env.GATEWAY_PORT ?? 8787),
    sandboxHosts: (env.SANDBOX_HOSTS ?? 'localhost,127.0.0.1')
      .split(',')
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean),
    odoo: {
      url: env.ODOO_URL?.replace(/\/+$/, '') || null,
      db: env.ODOO_DB ?? 'norvik',
      apiKey: env.ODOO_API_KEY || null,
      keyExpiresOn: env.ODOO_API_KEY_EXPIRES || null,
      publicUrl: env.ODOO_PUBLIC_URL?.replace(/\/+$/, '') || null,
    },
    demoResetCommand: env.DEMO_RESET_CMD || null,
    mcpToken: env.MCP_TOKEN || null,
    host: env.GATEWAY_HOST || '127.0.0.1',
    staticDir: env.STATIC_DIR || null,
    iapAudience: env.IAP_AUDIENCE || null,
    authEmailHeader: env.AUTH_EMAIL_HEADER || null,
    passGate: env.DEMO_PASSPHRASE
      ? { passphrase: env.DEMO_PASSPHRASE, cookieDomain: env.COOKIE_DOMAIN || null, publicOrigin: env.OAUTH_ISSUER || null }
      : null,
    oauth: env.OAUTH_ISSUER
      ? {
          issuer: env.OAUTH_ISSUER,
          allowedEmails: (env.OAUTH_ALLOWED_EMAILS ?? '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean),
          devEmail: env.OAUTH_DEV_EMAIL || null,
          statePath: env.OAUTH_STATE_PATH || null,
          cimdHosts: (env.OAUTH_CIMD_HOSTS ?? 'claude.ai,www.claude.ai,claude.com').split(',').map((h) => h.trim().toLowerCase()).filter(Boolean),
        }
      : null,
  };
}

/** Outbound calls go only to hosts on the sandbox list. */
export function isAllowedHost(url: string, sandboxHosts: string[]): boolean {
  try {
    return sandboxHosts.includes(new URL(url).hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function daysUntil(isoDate: string | null, now = new Date()): number | null {
  if (!isoDate) return null;
  const end = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(end.getTime())) return null;
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((end.getTime() - start.getTime()) / 86_400_000);
}
