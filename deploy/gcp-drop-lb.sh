#!/usr/bin/env bash
# One-time move from the first setup (Google load balancer + IAP) to sign-in on the VM.
#   PROJECT=ga-p2p-workforce-proto bash deploy/gcp-drop-lb.sh prepare   # firewall, health signal
#   PROJECT=ga-p2p-workforce-proto bash deploy/gcp-drop-lb.sh delete    # after the new gate is verified
set -euo pipefail
: "${PROJECT:?}"
ZONE=${ZONE:-us-west1-b}; NAME=norvik-demo
g() { gcloud --project "$PROJECT" --quiet "$@"; }
cd "$(dirname "$0")"

case "${1:-}" in
  prepare)
    g compute firewall-rules create "$NAME-web" --network default --direction INGRESS --action allow \
      --rules tcp:80,tcp:443,udp:443 --source-ranges 0.0.0.0/0 --target-tags "$NAME"
    g compute instances add-metadata "$NAME" --zone "$ZONE" \
      --metadata enable-guest-attributes=TRUE --metadata-from-file startup-script=vm-health.sh
    ;;
  delete)
    g compute forwarding-rules delete "$NAME-fr" --global
    g compute target-https-proxies delete "$NAME-https" --global
    g compute ssl-certificates delete "$NAME-cert" --global
    g compute url-maps delete "$NAME-lb" --global
    g compute backend-services delete "$NAME-app" --global
    g compute backend-services delete "$NAME-mcp" --global
    g compute health-checks delete "$NAME-hc" --global
    g compute instance-groups unmanaged delete "$NAME-ig" --zone "$ZONE"
    g compute addresses delete "$NAME-ip" --global
    g compute firewall-rules delete "$NAME-lb"
    ;;
  *) echo "usage: gcp-drop-lb.sh prepare|delete" >&2; exit 2 ;;
esac
