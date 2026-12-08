# Hosted demo

One small VM runs the whole working model: Odoo 19 with the fictional Norvik data, the gateway
(live engine, `/api/live`, `/mcp`) serving the built console, and Caddy for HTTPS.

| Piece | Where |
| --- | --- |
| Console, `/api`, `/mcp` | `https://$DEMO_HOST` (console behind a basic sign-in; `/mcp` checks its own bearer token) |
| Odoo | `https://$ODOO_HOST` (proxy mode, database manager off, one database) |
| Postgres, Odoo port 8069 | inside the VM only |

## Files

- `Dockerfile.gateway`: gateway plus built console in one image. Resets with `RESET_MODE=direct`
  (drops `norvik` and recreates it from the `norvik_snapshot` template while Odoo keeps running).
- `docker-compose.prod.yml`: Postgres, Odoo, gateway and Caddy. Only ports 80 and 443 are public.
- `Caddyfile`: the two hostnames, HSTS, basic sign-in on the console.
- `vm-setup.sh`: one-time setup on a fresh Debian or Ubuntu VM.
- `.env.example`: the settings `vm-setup.sh` fills in as `deploy/.env` (git-ignored).

## Set up a VM

1. Create a VM (e2-standard-2, Debian 12, 30 GB disk) and allow HTTP and HTTPS in the firewall.
2. Point two DNS names at its external IP (or use `<ip>.nip.io` names while there is no domain).
3. On the VM:

   ```bash
   git clone <repo> && cd workforce-console-demo
   DEMO_HOST=demo.example.com ODOO_HOST=odoo.example.com bash deploy/vm-setup.sh
   ```

   The first run installs Docker and may ask you to log out and back in once, then re-run.
   It builds and seeds Odoo (about 5 minutes), saves the reset snapshot and starts everything.

## Day to day

```bash
export COMPOSE_FILE=deploy/docker-compose.prod.yml; set -a; . deploy/.env; set +a
docker compose ps                  # status
docker compose logs -f gateway     # gateway log
git pull && docker compose up -d --build gateway   # ship a new console or gateway
```

**Reset demo** in the console restores the snapshot in about 10 seconds. `npm run demo:build`
rebuilds from scratch and wipes every volume, including Caddy's certificates; avoid running it
more than a few times a week so Let's Encrypt doesn't rate-limit the hostnames.

## Rules

Fictional Norvik data only. No client data on this VM. Secrets stay in `deploy/.env` and
`.env.odoo` on the VM and are never committed.
