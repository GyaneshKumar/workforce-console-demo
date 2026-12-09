#!/usr/bin/env bash
# Sets up the hosted demo on a fresh Debian VM: Docker, Node, secrets, Odoo with the Norvik data and
# the reset snapshot, then the whole stack. START WC runs it as root through deploy/vm-boot.sh; it also
# runs by hand from the repository root:
#   DEMO_HOST=demo.<ip>.nip.io ODOO_HOST=odoo.<ip>.nip.io DEMO_PASSPHRASE=... bash deploy/vm-setup.sh
# SKIP_BUILD=1 keeps the current Odoo data and only restarts the stack with new settings.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${DEMO_HOST:?set DEMO_HOST (the console hostname)}"
: "${ODOO_HOST:?set ODOO_HOST (the Odoo hostname)}"
: "${DEMO_PASSPHRASE:?set DEMO_PASSPHRASE (the demo sign-in passphrase)}"
SUDO=""; [ "$(id -u)" = 0 ] || SUDO="sudo"
export HOME=${HOME:-/root} DEBIAN_FRONTEND=noninteractive

# 1. Docker, Node 22 and bun (the seed scripts run on the VM itself).
$SUDO apt-get update -qq && $SUDO apt-get install -y -qq curl unzip openssl ca-certificates python3 >/dev/null
if ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com | $SUDO sh
  [ -n "$SUDO" ] && $SUDO usermod -aG docker "$USER" || true
fi
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | ${SUDO:+$SUDO -E} bash -
  $SUDO apt-get install -y -qq nodejs >/dev/null
fi
command -v bun >/dev/null || { curl -fsSL https://bun.sh/install | bash; export PATH="$HOME/.bun/bin:$PATH"; }
if ! docker info >/dev/null 2>&1; then
  echo "Log out and back in (docker group), then re-run this script." >&2; exit 1
fi

# 2. Settings and secrets (kept in deploy/.env, git-ignored; new on every fresh VM).
ENV_FILE=deploy/.env
rand() { openssl rand -base64 33 | tr -d '/+=' | cut -c1-32; }
umask 077
touch "$ENV_FILE"
ensure() { grep -q "^$1=" "$ENV_FILE" || printf '%s=%s\n' "$1" "$2" >> "$ENV_FILE"; }
setkey() { { grep -v "^$1=" "$ENV_FILE" || true; printf '%s=%s\n' "$1" "$2"; } > "$ENV_FILE.tmp"; mv "$ENV_FILE.tmp" "$ENV_FILE"; }
setkey DEMO_HOST "$DEMO_HOST"
setkey ODOO_HOST "$ODOO_HOST"
setkey BASE_HOST "${DEMO_HOST#demo.}"
setkey DEMO_PASSPHRASE "'${DEMO_PASSPHRASE//\'/}'"
ensure PG_PASSWORD "$(rand)"
ensure ODOO_ADMIN_PASSWORD "$(rand)"
ensure MCP_TOKEN "$(rand)$(rand)"
sed -i '/^IAP_AUDIENCE=\|^GOOGLE_CLIENT_\|^COOKIE_SECRET=\|^OAUTH_ALLOWED_EMAILS=/d' "$ENV_FILE"
umask 022
set -a; . "$ENV_FILE"; set +a

# 3. Build Odoo, seed the Norvik data and save the reset snapshot.
bun install --frozen-lockfile
export COMPOSE_FILE=deploy/docker-compose.prod.yml
export ODOO_URL=http://localhost:8069
# Pull images first, with retries, so one registry blip doesn't fail a fresh start.
for i in 1 2 3; do docker compose pull --ignore-buildable -q && break; echo "Image pull failed (try $i), retrying." >&2; sleep 15; done
if [ "${SKIP_BUILD:-}" = 1 ]; then echo 'Keeping the existing Odoo data (SKIP_BUILD=1).'; else npm run demo:build; fi

# 4. Start everything. Caddy fetches HTTPS certificates on the first request to each name.
docker compose up -d --build
docker compose ps

cat <<DONE

The demo is up.
  Console:  https://$DEMO_HOST   (demo passphrase)
  Odoo:     https://$ODOO_HOST   (passphrase, then the read-only login in .env.odoo)
  claude.ai: Settings > Connectors > Add custom connector, URL https://$DEMO_HOST/mcp
  Odoo admin: never public. gcloud compute ssh norvik-demo --tunnel-through-iap -- -L 8069:localhost:8069
DONE
