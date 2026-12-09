# Hosted demo

One small VM runs the whole working model: Odoo 19 with the fictional Norvik data, the gateway
(live engine, `/api/live`, `/mcp`) serving the built console, oauth2-proxy for Google sign-in, and
Caddy for HTTPS. Only named Google accounts get in. There is no load balancer, so a stopped VM costs
only its disk and reserved IP.

| Piece | Where |
| --- | --- |
| Console, `/api` | `https://$DEMO_HOST`, behind Google sign-in (oauth2-proxy, accounts in `deploy/allowed-emails.txt`). The gateway also refuses requests without the gate's identity header |
| `/mcp`, OAuth discovery, token, registration | `https://$DEMO_HOST/...`, no Google sign-in, because Claude's servers call them. Every `/mcp` call needs an OAuth access token (claude.ai) or `MCP_TOKEN` (Claude Code) |
| OAuth sign-in page | `https://$DEMO_HOST/oauth/authorize`, behind Google sign-in, so OAuth uses the same allow-list |
| Odoo | `https://$ODOO_HOST`, behind the same Google sign-in, then Odoo's own login. Database manager pages blocked |
| Odoo admin | never shared: SSH tunnel over IAP to the VM's local port 8069 |
| Postgres | inside the VM only |

## Files

- `Dockerfile.gateway`: gateway plus built console in one image. Resets with `RESET_MODE=direct`.
- `docker-compose.prod.yml`: Postgres, Odoo, gateway, oauth2-proxy and Caddy. Ports 80 and 443 only.
- `Caddyfile`: HTTPS, the two hostnames, the Google sign-in gate, the paths Claude needs open.
- `gcp-setup.sh`: VM with a static IP, firewall, $50 budget. `gcp-drop-lb.sh`: one-time move off the
  first setup's load balancer.
- `vm-setup.sh`: setup on the VM. `vm-health.sh`: startup script that reports health for the switch.
- `wc.sh`, `wc-setup.sh`: the on/off switch and its narrow service account.

## Set up a VM

1. `PROJECT=... BILLING_ACCOUNT=... bash deploy/gcp-setup.sh`. It prints the IP-based hostnames.
2. Create a Google sign-in client: Google Auth Platform > Clients > Create client, type Web
   application, redirect URI `https://demo.<ip>.nip.io/oauth2/callback`. Download the JSON.
3. Copy the code and that JSON to the VM, then run `vm-setup.sh` as `gcp-setup.sh` prints.

## Turn it on and off ("START WC" / "STOP WC")

`bash deploy/wc.sh start|stop|status`. After a start it waits for the VM's health signal (gateway and
Odoo answering), usually 1 to 3 minutes. It uses the `wc-switch` service account, which can only look
at, start and stop instances and read their health signal; its key lives in the Claude project's cloud
environment as `GCP_WC_KEY`. Containers restart on boot, and the data and reset snapshot are kept.

## Day to day

```bash
export COMPOSE_FILE=deploy/docker-compose.prod.yml; set -a; . deploy/.env; set +a
docker compose ps                  # status
docker compose logs -f gateway     # gateway log
docker compose up -d --build gateway   # ship a new console or gateway
```

Add or remove a person: edit `OAUTH_ALLOWED_EMAILS` and re-run `vm-setup.sh` with `SKIP_BUILD=1`.
Accounts outside the Google Workspace organisation also need the sign-in client's audience set to
External with them as test users.

**Reset demo** in the console restores the snapshot in about 10 seconds. `npm run demo:build`
rebuilds from scratch and wipes every volume (about 5 minutes).

## Connect Claude

- **claude.ai, Desktop, Cowork:** Settings > Connectors > Add custom connector, URL `https://$DEMO_HOST/mcp`.
  Claude registers itself, opens Google sign-in, shows a consent page, and connects.
- **Claude Code:** install the plugin from this repository's marketplace and set
  `DW_MCP_URL=https://$DEMO_HOST/mcp` and `DW_MCP_TOKEN=<MCP_TOKEN from deploy/.env>`.

## Rules

Fictional Norvik data only. No client data on this VM. Secrets stay in `deploy/.env`, `.env.odoo`
and the downloaded client JSON on the VM, and are never committed.
