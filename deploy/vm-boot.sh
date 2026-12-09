#!/usr/bin/env bash
# Startup script for a fresh demo VM made by START WC (deploy/wc.sh). It fetches the code the switch
# uploaded, sets everything up from scratch, seeds Odoo, and reports progress in the guest attribute
# wc/health: installing, seeding, starting, ok, or failed:<step>. wc/demo-host holds the console name.
# Runs as root on every boot; after the first complete setup it only reports health.
set -uo pipefail
MD=http://metadata.google.internal/computeMetadata/v1
H='Metadata-Flavor: Google'
put() { curl -s -X PUT --data "$2" -H "$H" "$MD/instance/guest-attributes/wc/$1" >/dev/null; }
attr() { curl -sf -H "$H" "$MD/instance/attributes/$1"; }
fail() { put health "failed:$1"; exit 1; }
APP=/opt/norvik
LOG=/var/log/norvik-setup.log

wait_healthy() {
  for _ in $(seq 1 96); do
    if curl -fs --max-time 4 http://127.0.0.1:8787/api/health >/dev/null \
      && curl -fs --max-time 4 http://127.0.0.1:8069/web/health >/dev/null; then
      put health ok; return 0
    fi
    sleep 5
  done
  return 1
}

IP=$(curl -sf -H "$H" "$MD/instance/network-interfaces/0/access-configs/0/external-ip") || fail ip
export DEMO_HOST="demo.$IP.nip.io" ODOO_HOST="odoo.$IP.nip.io"
put demo-host "$DEMO_HOST"

if [ -f "$APP/.setup-done" ]; then
  put health starting
  wait_healthy || fail health
  exit 0
fi

put health installing
{
  BUCKET=$(attr wc-bucket) && OBJECT=$(attr wc-object) || exit 10
  TOKEN=$(curl -sf -H "$H" "$MD/instance/service-accounts/default/token" | python3 -c 'import json,sys;print(json.load(sys.stdin)["access_token"])') || exit 11
  mkdir -p "$APP" && cd "$APP" || exit 12
  curl -sf -H "Authorization: Bearer $TOKEN" -o /tmp/norvik.tgz \
    "https://storage.googleapis.com/storage/v1/b/$BUCKET/o/$(python3 -c 'import urllib.parse,sys;print(urllib.parse.quote(sys.argv[1],safe=""))' "$OBJECT")?alt=media" || exit 13
  tar xzf /tmp/norvik.tgz -C "$APP" && rm -f /tmp/norvik.tgz || exit 14
} >> "$LOG" 2>&1 || fail download

cd "$APP"
export DEMO_PASSPHRASE; DEMO_PASSPHRASE=$(attr wc-passphrase || true)
export WC_PROGRESS=1
bash deploy/vm-setup.sh >> "$LOG" 2>&1 || fail setup
touch "$APP/.setup-done"
put health starting
wait_healthy || fail health
