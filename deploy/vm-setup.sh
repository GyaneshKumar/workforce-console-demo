#!/usr/bin/env bash
# One-time setup of the hosted demo on a fresh Debian/Ubuntu VM.
# Usage, from the repository root on the VM:
#   DEMO_HOST=demo.example.com ODOO_HOST=odoo.example.com bash deploy/vm-setup.sh
# Re-running is safe: secrets in deploy/.env are kept, the stack is rebuilt and the demo data reseeded.
set -euo pipefail
cd "$(dirname "$0")/.."

: "${DEMO_HOST:?set DEMO_HOST (the console hostname)}"
: "${ODOO_HOST:?set ODOO_HOST (the Odoo hostname)}"

# 1. Docker, Node 22 and bun (the seed scripts run on the VM itself).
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
  CONSOLE_PASSWORD="$(rand)"
  HASH="$($DOCKER run --rm caddy:2 caddy hash-password --plaintext "$CONSOLE_PASSWORD")"
  umask 077
  cat > "$ENV_FILE" <<ENV
DEMO_HOST=$DEMO_HOST
ODOO_HOST=$ODOO_HOST
CONSOLE_USER=norvik
CONSOLE_PASSWORD=$CONSOLE_PASSWORD
CONSOLE_PASSWORD_HASH='$HASH'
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

# 4. Start everything, including the gateway and Caddy (HTTPS certificates are fetched on first request).
docker compose up -d --build
docker compose ps

cat <<DONE

The demo is up.
  Console:  https://$DEMO_HOST   (user $CONSOLE_USER, password in $ENV_FILE)
  Odoo:     https://$ODOO_HOST   (read-only login in .env.odoo: ODOO_VIEWER_LOGIN / ODOO_VIEWER_PASSWORD)
  MCP:      https://$DEMO_HOST/mcp   (Bearer token MCP_TOKEN in $ENV_FILE)
For the Claude plugin: export DW_MCP_URL=https://$DEMO_HOST/mcp DW_MCP_TOKEN=<MCP_TOKEN>
DONE
