#!/usr/bin/env bash
# START WC / STOP WC: start or stop the hosted demo VM, then check it.
#   bash deploy/wc.sh start|stop|status
# Credentials: the narrow wc-switch service account key in GCP_WC_KEY (JSON), or the signed-in gcloud
# account when GCP_WC_KEY is unset (for example on Gyanesh's Mac).
set -euo pipefail
ACTION=${1:-status}
PROJECT=${PROJECT:-ga-p2p-workforce-proto}; ZONE=${ZONE:-us-west1-b}; VM=${VM:-norvik-demo}
if [ -n "${GCP_WC_KEY:-}" ]; then
  export CLOUDSDK_CONFIG; CLOUDSDK_CONFIG=$(mktemp -d)
  trap 'rm -rf "$CLOUDSDK_CONFIG"' EXIT
  printf %s "$GCP_WC_KEY" > "$CLOUDSDK_CONFIG/key.json"
  gcloud auth activate-service-account --key-file "$CLOUDSDK_CONFIG/key.json" --quiet >/dev/null 2>&1
fi
g() { gcloud --project "$PROJECT" --quiet "$@"; }
vm() { g compute instances describe "$VM" --zone "$ZONE" --format 'value(status)'; }
# The VM's startup script (deploy/vm-health.sh) writes wc/health: starting, ok or failed.
health() { g compute instances get-guest-attributes "$VM" --zone "$ZONE" --query-path wc/health --format 'value(value)' 2>/dev/null || echo unknown; }

case "$ACTION" in
  start) [ "$(vm)" = RUNNING ] || g compute instances start "$VM" --zone "$ZONE" >/dev/null ;;
  stop)  [ "$(vm)" = TERMINATED ] || g compute instances stop "$VM" --zone "$ZONE" >/dev/null ;;
  status) ;;
  *) echo "usage: wc.sh start|stop|status" >&2; exit 2 ;;
esac
echo "VM: $(vm)"
[ "$ACTION" = start ] || { [ "$(vm)" = RUNNING ] && echo "Demo health: $(health)"; exit 0; }

# After a start: wait until the VM reports the gateway and Odoo answering.
sleep 15
for i in $(seq 1 40); do
  h=$(health)
  case "$h" in
    ok) echo "Healthy after about $((15 + i * 10)) s: console and Odoo are answering."; exit 0 ;;
    failed) echo "The VM started but the demo did not come up (health: failed)." >&2; exit 1 ;;
  esac
  sleep 10
done
echo "Started, but no healthy signal after about 7 minutes (last: $h)." >&2
exit 1
