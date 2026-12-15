/**
 * npm run odoo:setup
 * Runs gateway/odoo/setup.py inside the Odoo container, then writes the two
 * 90-day API keys it prints into .env.odoo (git-ignored). Keys are not echoed.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

// Hosted demos set ODOO_ADMIN_PASSWORD so Odoo's default admin/admin login is replaced.
// The hosted stack uses PG_PASSWORD from deploy/.env; locally the database password is 'odoo'.
const adminPassword = process.env.ODOO_ADMIN_PASSWORD ?? '';
const script = `ADMIN_PASSWORD = ${JSON.stringify(adminPassword)}\n${readFileSync('gateway/odoo/setup.py', 'utf8')}`;
const run = spawnSync(
  'docker',
  ['compose', 'exec', '-T', 'odoo', 'odoo', 'shell', '-d', 'norvik', '--no-http',
    '--db_host', 'odoo-db', '--db_user', 'odoo', '--db_password', process.env.PG_PASSWORD || 'odoo'],
  { input: script, encoding: 'utf8' },
);
if (run.status !== 0) {
  console.error(run.stderr || 'Odoo setup failed. Is `docker compose up -d` running?');
  process.exit(1);
}
const lines = run.stdout.split('\n').filter((l) => /^ODOO_[A-Z_]+=\S+$/.test(l));
if (lines.length < 3) {
  console.error('Odoo setup did not return the API keys.');
  process.exit(1);
}
writeFileSync(
  '.env.odoo',
  [
    '# Written by npm run odoo:setup. Sandbox keys, never commit.',
    'ODOO_URL=http://localhost:8069',
    'ODOO_DB=norvik',
    ...lines,
    '',
  ].join('\n'),
  { mode: 0o600 },
);
const expires = lines.find((l) => l.startsWith('ODOO_API_KEY_EXPIRES='))?.split('=')[1];
console.log(`Odoo is set up for Norvik. Keys saved to .env.odoo (expire ${expires}).`);
