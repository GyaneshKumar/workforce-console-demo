# Hosted demo, $0 while off

When it's on, one small VM runs the whole working model: Odoo 19 with the fictional Norvik data, the
gateway (live engine, `/api/live`, `/mcp`) serving the built console, and Caddy for HTTPS. When it's
off, nothing billable exists: **STOP WC** deletes the VM and its disk, and **START WC** builds a fresh
one from this repository and reseeds Odoo in about 20 to 25 minutes, on a new address each time.

| Piece | Where |
| --- | --- |
| Console, `/api` | `https://demo.<ip>.nip.io`, behind the demo passphrase (sign-in page at `/login`, 12-hour cookie) |
| `/mcp`, OAuth discovery, token, registration | Open at the proxy because Claude's servers call them. Every `/mcp` call needs an OAuth access token (claude.ai) or `MCP_TOKEN` (Claude Code) |
| OAuth approval page | `/oauth/authorize`, behind the passphrase |
| Odoo | `https://odoo.<ip>.nip.io`, behind the same passphrase (Caddy asks the gateway), then Odoo's own login. Database manager blocked |
| Odoo admin | never shared: SSH tunnel over IAP to the VM's local port 8069 |
| Postgres | inside the VM only |

## Turn it on and off

`bash deploy/wc.sh start|stop|status`, with `GCP_WC_KEY` (the `wc-switch` service account key) and,
for start, `DEMO_PASSPHRASE` in the environment. In this Claude project, both live in the cloud
environment, so typing "START WC" or "STOP WC" in the project chat runs it.

- **start:** uploads the code to the project's bucket, creates the VM, and waits while the VM's
  startup script (`vm-boot.sh`) installs, seeds and starts everything. It prints the new links.
- **stop:** deletes the VM and disk, then any leftover disks, reserved addresses, snapshots and the
  code tarball.

Each start is a fresh demo: new secrets, new data, new address. Re-add the claude.ai connector with
the new URL after each start.

## Files

- `gcp-setup.sh`: one-time, free foundation (APIs, firewall, service accounts, switch role, bucket,
  budget alert, switch key).
- `wc.sh`: the switch. `vm-boot.sh`: the VM's startup script. `vm-setup.sh`: the setup it runs.
- `Dockerfile.gateway`, `docker-compose.prod.yml`, `Caddyfile`: the stack on the VM.
- `gcp-drop-lb.sh`: one-time removal of the first setup's load balancer.

## Costs

Off: $0 (firewall rules, service accounts, an empty bucket and a budget alert are free). On: about
$1 a day for the VM, disk and address while it runs. The $50 budget alert stays in place.

## On the VM

```bash
gcloud compute ssh norvik-demo --zone us-west1-b --tunnel-through-iap
sudo tail -f /var/log/norvik-setup.log            # setup progress
cd /opt/norvik && export COMPOSE_FILE=deploy/docker-compose.prod.yml && sudo -E docker compose ps
```

**Reset demo** in the console restores the snapshot in about 10 seconds while it's on.

## Connect Claude

- **claude.ai, Desktop, Cowork:** Settings > Connectors > Add custom connector, URL `https://demo.<ip>.nip.io/mcp`.
  Claude registers itself, opens the passphrase sign-in and a consent page, and connects.
- **Claude Code:** install the plugin from this repository's marketplace and set `DW_MCP_URL` to the
  same URL and `DW_MCP_TOKEN` to `MCP_TOKEN` from `/opt/norvik/deploy/.env` on the VM.

## Rules

Fictional Norvik data only. No client data on this VM. Secrets are generated on the VM and never
committed; the passphrase and switch key live only in the Claude environment and instance metadata.
