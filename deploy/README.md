# Hosted demo

One small VM runs the whole working model: Odoo 19 with the fictional Norvik data, the gateway
(live engine, `/api/live`, `/mcp`) serving the built console, and Caddy routing by hostname. A Google
load balancer in front holds the certificates and runs Identity-Aware Proxy (IAP), so only named
Google accounts reach the console and Odoo.

| Piece | Where |
| --- | --- |
| Console, `/api` | `https://$DEMO_HOST`, behind IAP. The gateway also verifies IAP's signed header |
| `/mcp`, OAuth token and discovery | `https://$DEMO_HOST/mcp`, a second load balancer route without IAP, because Claude's servers call it. Every call needs an OAuth access token (claude.ai) or the static `MCP_TOKEN` (Claude Code) |
| OAuth sign-in page | `https://$DEMO_HOST/oauth/authorize`, behind IAP: the person signs in with Google there, so OAuth uses the same allow-list as the console |
| Odoo | `https://$ODOO_HOST`, behind IAP (Caddy asks the gateway to verify the header first). Database manager pages blocked |
| Odoo admin | never public: SSH tunnel over IAP to the VM's local port 8069 |
| Postgres | inside the VM only |

## Files

- `Dockerfile.gateway`: gateway plus built console in one image. Resets with `RESET_MODE=direct`
  (drops `norvik` and recreates it from the `norvik_snapshot` template while Odoo keeps running).
- `docker-compose.prod.yml`: Postgres, Odoo, gateway and Caddy. Only ports 80 and 443 are public.
- `Caddyfile`: plain HTTP behind the load balancer; the two hostnames, the health check, HSTS.
- `gcp-setup.sh`: the GCP side (VM, firewall, load balancer, IAP and its allowed accounts, two routes,
  certificate, $50 budget with alerts). Run from a workstation after a yes.
- `vm-setup.sh`: one-time setup on the VM.
- `.env.example`: the settings `vm-setup.sh` fills in as `deploy/.env` (git-ignored).

## Set up a VM

1. Run `deploy/gcp-setup.sh` (see its header for the variables). It prints the load balancer's IP
   and the `IAP_AUDIENCE` value.
2. Point the two DNS names at that IP (or use `<ip>.nip.io` names while there is no domain). The
   Google-managed certificate turns active once both resolve.
3. On the VM (`gcloud compute ssh norvik-demo --tunnel-through-iap`):

   ```bash
   git clone <repo> && cd workforce-console-demo
   DEMO_HOST=... ODOO_HOST=... IAP_AUDIENCE=... bash deploy/vm-setup.sh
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
rebuilds from scratch and wipes every volume (about 5 minutes).

Add or remove a person: `gcloud iap web add-iam-policy-binding` (or `remove-`) on the
`norvik-demo-app` backend service with role `roles/iap.httpsResourceAccessor`.

## Turn it on and off ("START WC" / "STOP WC")

`bash deploy/wc.sh start|stop|status` starts or stops the VM and, after a start, waits until the load
balancer reports both routes healthy (about 1 to 2 minutes). It uses the `wc-switch` service account,
which can only look at, start and stop instances and read health in this project (`deploy/wc-setup.sh`
creates it); its key lives in the Claude project's cloud environment as `GCP_WC_KEY`, so the switch
works without anyone's laptop. Containers restart on boot. While the VM is stopped the load balancer
still costs about $18 a month; the VM and disk cost the rest only while running.

## Connect Claude

- **claude.ai, Desktop, Cowork:** Settings > Connectors > Add custom connector, URL `https://$DEMO_HOST/mcp`.
  Claude registers itself, opens the Google sign-in (IAP), shows a consent page, and connects.
- **Claude Code:** install the plugin from this repository's marketplace and set
  `DW_MCP_URL=https://$DEMO_HOST/mcp` and `DW_MCP_TOKEN=<MCP_TOKEN from deploy/.env>`.

## Rules

Fictional Norvik data only. No client data on this VM. Secrets stay in `deploy/.env` and
`.env.odoo` on the VM and are never committed.
