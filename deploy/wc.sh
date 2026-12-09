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
health() { g compute backend-services get-health "$1" --global --format 'value(status.healthStatus[0].healthState)' 2>/dev/null || echo UNKNOWN; }

case "$ACTION" in
  start) [ "$(vm)" = RUNNING ] || g compute instances start "$VM" --zone "$ZONE" >/dev/null ;;
  stop)  [ "$(vm)" = TERMINATED ] || g compute instances stop "$VM" --zone "$ZONE" >/dev/null ;;
  status) ;;
  *) echo "usage: wc.sh start|stop|status" >&2; exit 2 ;;
esac
echo "VM: $(vm)"
[ "$ACTION" = start ] || { [ "$(vm)" = RUNNING ] && echo "Console route: $(health norvik-demo-app); Claude route: $(health norvik-demo-mcp)"; exit 0; }

# After a start: the load balancer marks the VM healthy once Caddy and the gateway answer /api/health.
for i in $(seq 1 36); do
  app=$(health norvik-demo-app); mcp=$(health norvik-demo-mcp)
  if [ "$app" = HEALTHY ] && [ "$mcp" = HEALTHY ]; then
    echo "Healthy after about $((i * 10)) s. Console route: $app; Claude route: $mcp"
    exit 0
  fi
  sleep 10
done
echo "Started, but not healthy after 6 minutes (console route: $app, Claude route: $mcp)." >&2
exit 1
