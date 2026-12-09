#!/usr/bin/env bash
# VM startup script (instance metadata "startup-script"). On every boot it reports the demo's health
# as the guest attribute wc/health, which START WC reads: "starting", then "ok" once the gateway and
# Odoo answer locally, or "failed" after 8 minutes. Containers start on their own (restart policy).
set -u
put() { curl -s -X PUT --data "$1" -H 'Metadata-Flavor: Google' \
  http://metadata.google.internal/computeMetadata/v1/instance/guest-attributes/wc/health >/dev/null; }
put starting
for _ in $(seq 1 96); do
  if curl -fs --max-time 4 http://127.0.0.1:8787/api/health >/dev/null \
    && curl -fs --max-time 4 http://127.0.0.1:8069/web/health >/dev/null; then
    put ok; exit 0
  fi
  sleep 5
done
put failed
