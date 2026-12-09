#!/usr/bin/env bash
# One-time setup of the hosted demo on a fresh Debian/Ubuntu VM.
# Usage, from the repository root on the VM:
#   DEMO_HOST=demo.<ip>.nip.io ODOO_HOST=odoo.<ip>.nip.io OAUTH_ALLOWED_EMAILS=you@example.com \
#   GOOGLE_OAUTH_JSON=~/norvik-oauth-client.json bash deploy/vm-setup.sh
# Run deploy/gcp-setup.sh first (from a workstation): it creates the VM, static IP and firewall.
# GOOGLE_OAUTH_JSON is the "Web application" OAuth client downloaded from Google Auth Platform, with
# redirect URI https://<DEMO_HOST>/oauth2/callback.
# Re-running is safe: secrets in deploy/.env are kept, the stack is rebuilt and the demo data reseeded
# (SKIP_BUILD=1 keeps the current data and only restarts the stack with the new settings).
set -euo pipefail
cd "$(dirname "$0")/.."

: "${DEMO_HOST:?set DEMO_HOST (the console hostname)}"
: "${ODOO_HOST:?set ODOO_HOST (the Odoo hostname)}"
: "${OAUTH_ALLOWED_EMAILS:?set OAUTH_ALLOWED_EMAILS (comma-separated Google accounts allowed in)}"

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
PG_PASSWORD=$(rand)
ODOO_ADMIN_PASSWORD=$(rand)
MCP_TOKEN=$(rand)$(rand)
ENV
  echo "Wrote $ENV_FILE with new secrets."
fi
# Settings added since the first setup are filled in on existing VMs too.
ensure() { grep -q "^$1=" "$ENV_FILE" || printf '%s=%s\n' "$1" "$2" >> "$ENV_FILE"; }
setkey() { grep -v "^$1=" "$ENV_FILE" > "$ENV_FILE.tmp" || true; printf '%s=%s\n' "$1" "$2" >> "$ENV_FILE.tmp"; mv "$ENV_FILE.tmp" "$ENV_FILE"; chmod 600 "$ENV_FILE"; }
setkey DEMO_HOST "$DEMO_HOST"
setkey ODOO_HOST "$ODOO_HOST"
setkey BASE_HOST "${DEMO_HOST#demo.}"
setkey OAUTH_ALLOWED_EMAILS "$OAUTH_ALLOWED_EMAILS"
ensure COOKIE_SECRET "$(openssl rand -base64 32 | tr -- '+/' '-_')"
if [ -n "${GOOGLE_OAUTH_JSON:-}" ]; then
  read -r CID CSECRET < <(python3 -c 'import json,sys; w=json.load(open(sys.argv[1]))["web"]; print(w["client_id"], w["client_secret"])' "$GOOGLE_OAUTH_JSON")
  setkey GOOGLE_CLIENT_ID "$CID"
  setkey GOOGLE_CLIENT_SECRET "$CSECRET"
fi
grep -q '^GOOGLE_CLIENT_ID=' "$ENV_FILE" || { echo "Set GOOGLE_OAUTH_JSON to the downloaded OAuth client file." >&2; exit 1; }
sed -i '/^IAP_AUDIENCE=/d' "$ENV_FILE"
tr ',' '\n' <<< "$OAUTH_ALLOWED_EMAILS" | sed 's/^ *//; s/ *$//' | grep . > deploy/allowed-emails.txt
set -a; . "$ENV_FILE"; set +a

# 3. Build Odoo, seed the Norvik data and save the reset snapshot.
bun install --frozen-lockfile
export COMPOSE_FILE=deploy/docker-compose.prod.yml
export ODOO_URL=http://localhost:8069
if [ "$DOCKER" = "sudo docker" ]; then
  echo "Log out and back in (docker group), then re-run this script." >&2; exit 1
fi
if [ "${SKIP_BUILD:-}" = 1 ]; then echo 'Keeping the existing Odoo data (SKIP_BUILD=1).'; else npm run demo:build; fi

# 4. Start everything. Caddy fetches HTTPS certificates on the first request to each name.
docker compose up -d --build
docker compose ps

cat <<DONE

The demo is up.
  Console:  https://$DEMO_HOST   (Google sign-in, named accounts only: deploy/allowed-emails.txt)
  Odoo:     https://$ODOO_HOST   (same sign-in, then the read-only login in .env.odoo: ODOO_VIEWER_LOGIN / ODOO_VIEWER_PASSWORD)
  Odoo admin: never public. gcloud compute ssh norvik-demo --tunnel-through-iap -- -L 8069:localhost:8069
              then http://localhost:8069 with ODOO_ADMIN_PASSWORD from $ENV_FILE
  MCP:      https://$DEMO_HOST/mcp   (Bearer token MCP_TOKEN in $ENV_FILE)
claude.ai: Settings > Connectors > Add custom connector, URL https://$DEMO_HOST/mcp (Google sign-in).
Claude Code: export DW_MCP_URL=https://$DEMO_HOST/mcp DW_MCP_TOKEN=<MCP_TOKEN>
DONE
