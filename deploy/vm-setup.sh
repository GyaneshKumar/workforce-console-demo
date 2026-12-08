#!/usr/bin/env bash
# One-time setup of the hosted demo on a fresh Debian/Ubuntu VM.
# Usage, from the repository root on the VM:
#   DEMO_HOST=demo.example.com ODOO_HOST=odoo.example.com IAP_AUDIENCE=/projects/N/global/backendServices/ID \
#     bash deploy/vm-setup.sh
# Run deploy/gcp-setup.sh first (from a workstation): it creates the load balancer, IAP and firewall.
# Re-running is safe: secrets in deploy/.env are kept, the stack is rebuilt and the demo data reseeded.
set -euo pipefail
cd "$(dirname "$0")/.."

: "${DEMO_HOST:?set DEMO_HOST (the console hostname)}"
: "${ODOO_HOST:?set ODOO_HOST (the Odoo hostname)}"
: "${IAP_AUDIENCE:?set IAP_AUDIENCE (printed by gcp-setup.sh)}"

# 1. Docker, Node 22 and bun (the seed scripts run on the VM itself).
sudo apt-get update -qq && sudo apt-get install -y -qq curl unzip openssl ca-certificates >/dev/null
if ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com | sudo sh
  sudo usermod -aG docker "$USER" || true
fi
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi
command -v bun >/dev/null || { curl -fsSL https://bun.sh/install | bash; export PATH="$HOME/.bun/bin:$PATH"; }
DOCKER="docker"; docker info >/dev/null 2>&1 || DOCKER="sudo docker"

# 2. Secrets (generated once, kept in deploy/.env).
ENV_FILE=deploy/.env
rand() { openssl rand -base64 33 | tr -d '/+=' | cut -c1-32; }
if [ ! -f "$ENV_FILE" ]; then
  umask 077
  cat > "$ENV_FILE" <<ENV
DEMO_HOST=$DEMO_HOST
ODOO_HOST=$ODOO_HOST
IAP_AUDIENCE=$IAP_AUDIENCE
OAUTH_ALLOWED_EMAILS=${OAUTH_ALLOWED_EMAILS:-}
PG_PASSWORD=$(rand)
ODOO_ADMIN_PASSWORD=$(rand)
MCP_TOKEN=$(rand)$(rand)
ENV
  echo "Wrote $ENV_FILE with new secrets."
fi
set -a; . "$ENV_FILE"; set +a

# 3. Build Odoo, seed the Norvik data and save the reset snapshot.
bun install --frozen-lockfile
export COMPOSE_FILE=deploy/docker-compose.prod.yml
export ODOO_URL=http://localhost:8069
if [ "$DOCKER" = "sudo docker" ]; then
  echo "Log out and back in (docker group), then re-run this script." >&2; exit 1
fi
npm run demo:build

# 4. Start everything, including the gateway and Caddy. HTTPS and IAP live on the Google load balancer.
docker compose up -d --build
docker compose ps

cat <<DONE

The demo is up.
  Console:  https://$DEMO_HOST   (Google sign-in through IAP, named accounts only)
  Odoo:     https://$ODOO_HOST   (IAP, then the read-only login in .env.odoo: ODOO_VIEWER_LOGIN / ODOO_VIEWER_PASSWORD)
  Odoo admin: never public. gcloud compute ssh norvik-demo --tunnel-through-iap -- -L 8069:localhost:8069
              then http://localhost:8069 with ODOO_ADMIN_PASSWORD from $ENV_FILE
  MCP:      https://$DEMO_HOST/mcp   (Bearer token MCP_TOKEN in $ENV_FILE)
claude.ai: Settings > Connectors > Add custom connector, URL https://$DEMO_HOST/mcp (Google sign-in through IAP).
Claude Code: export DW_MCP_URL=https://$DEMO_HOST/mcp DW_MCP_TOKEN=<MCP_TOKEN>
DONE
