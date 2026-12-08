/**
 * Demo reset for the Odoo sandbox.
 *
 *   npm run demo:build   rebuild from scratch: fresh database, setup, full seed, then save a snapshot
 *   npm run demo:reset   restore the snapshot in seconds (Odoo is stopped for the copy)
 *
 * Inside the hosted gateway container there is no Docker: RESET_MODE=direct restores the
 * snapshot with psql over the internal network (PGHOST, PGUSER, PGPASSWORD) while Odoo keeps
 * running; Odoo reconnects and reloads its caches on the next request.
 *
 * The snapshot is a Postgres template database ("norvik_snapshot") beside "norvik".
 * The gateway's live state file (agents' cases and audit) is cleared at the same time.
 * Sandbox only: refuses to run when ODOO_URL's host is not on SANDBOX_HOSTS.
 */
import { spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { isAllowedHost, loadEnvFiles, readConfig } from '../src/config.ts';
import { liveStatePath } from '../src/live/store.ts';

function sh(cmd: string, args: string[], opts: { input?: string; quiet?: boolean } = {}) {
  // Child scripts read the keys from .env.odoo afresh: setup may just have replaced them.
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('ODOO_')));
  const run = spawnSync(cmd, args, { encoding: 'utf8', env, input: opts.input, stdio: opts.quiet ? 'pipe' : ['pipe', 'inherit', 'inherit'] });
  if (run.status !== 0) {
    throw new Error(`${cmd} ${args.join(' ')} failed${run.stderr ? `: ${run.stderr.trim()}` : ''}`);
  }
  return run.stdout ?? '';
}

const psql = (sql: string) =>
  sh('docker', ['compose', 'exec', '-T', 'odoo-db', 'psql', '-U', 'odoo', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-c', sql], { quiet: true });

async function waitForOdoo(url: string) {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`${url}/web/health`);
      if (res.ok) return;
    } catch {
      // still starting
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error('Odoo did not come back within two minutes.');
}

function clearLiveState() {
  rmSync(liveStatePath(), { force: true });
}

async function restoreDirect() {
  const run = (sql: string) => sh('psql', ['-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-c', sql], { quiet: true });
  run('DROP DATABASE IF EXISTS norvik WITH (FORCE)');
  run('CREATE DATABASE norvik TEMPLATE norvik_snapshot OWNER odoo');
}

async function restore() {
  if (process.env.RESET_MODE === 'direct') return restoreDirect();
  sh('docker', ['compose', 'stop', 'odoo'], { quiet: true });
  psql('DROP DATABASE IF EXISTS norvik WITH (FORCE)');
  psql('CREATE DATABASE norvik TEMPLATE norvik_snapshot OWNER odoo');
  sh('docker', ['compose', 'start', 'odoo'], { quiet: true });
}

async function main() {
  loadEnvFiles();
  const mode = process.argv[2] ?? 'reset';
  const url = readConfig().odoo.url ?? 'http://localhost:8069';
  if (!isAllowedHost(url, readConfig().sandboxHosts)) throw new Error(`Refusing: ${url} is not a sandbox host.`);

  if (mode === 'build') {
    // COMPOSE_FILE picks the stack (local by default, deploy/docker-compose.prod.yml on the VM).
    // Only Odoo and its database come up here; the hosted gateway needs .env.odoo, written by setup.
    sh('docker', ['compose', 'down', '-v']);
    sh('docker', ['compose', 'up', '-d', 'odoo']);
    await waitForOdoo(url);
    sh('npx', ['tsx', 'gateway/seed/setup-odoo.ts']);
    sh('npx', ['tsx', 'gateway/seed/seed-odoo.ts']);
    sh('docker', ['compose', 'stop', 'odoo'], { quiet: true });
    psql('DROP DATABASE IF EXISTS norvik_snapshot');
    psql('CREATE DATABASE norvik_snapshot TEMPLATE norvik OWNER odoo');
    sh('docker', ['compose', 'start', 'odoo'], { quiet: true });
    await waitForOdoo(url);
    clearLiveState();
    console.log('Demo built and snapshot saved. Reset with npm run demo:reset.');
    return;
  }

  const started = Date.now();
  await restore();
  await waitForOdoo(url);
  clearLiveState();
  console.log(`Demo reset in ${Math.round((Date.now() - started) / 1000)} s.`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
