#!/usr/bin/env bash
# Creates the hosted demo's GCP pieces: VM, firewall, load balancer with IAP, two routes, certificate,
# and a $50 budget. Run from a workstation with gcloud signed in, only after Gyanesh's yes.
#
#   PROJECT=ga-p2p-workforce-proto [DEMO_HOST=demo.example.com ODOO_HOST=odoo.example.com] \
#   ALLOWED_USERS="user:a@example.com,user:b@example.com" BILLING_ACCOUNT=XXXXXX-XXXXXX-XXXXXX \
#   bash deploy/gcp-setup.sh
#
# IAP and accounts outside a Google Workspace organization (for example gmail.com) need your own OAuth
# client: create one (APIs & Services > Credentials > OAuth client ID, type Web) and pass
# IAP_CLIENT_ID and IAP_CLIENT_SECRET. Inside one organization, IAP's Google-managed client is enough.
set -euo pipefail
: "${PROJECT:?}" "${ALLOWED_USERS:?}" "${BILLING_ACCOUNT:?}"
REGION=${REGION:-us-west1}; ZONE=${ZONE:-us-west1-b}; NAME=norvik-demo
g() { gcloud --project "$PROJECT" "$@"; }

g services enable compute.googleapis.com iap.googleapis.com billingbudgets.googleapis.com secretmanager.googleapis.com cloudresourcemanager.googleapis.com

# The public address comes first, so temporary nip.io names can be built from it when no domain is given.
g compute addresses create "$NAME-ip" --global
IP=$(g compute addresses describe "$NAME-ip" --global --format 'value(address)')
DEMO_HOST=${DEMO_HOST:-demo.$IP.nip.io}
ODOO_HOST=${ODOO_HOST:-odoo.$IP.nip.io}
echo "Hosts: $DEMO_HOST and $ODOO_HOST at $IP"

# VM: no inbound from the internet; an ephemeral address for outbound (image pulls) only.
g compute instances create "$NAME" --zone "$ZONE" --machine-type e2-medium \
  --image-family debian-12 --image-project debian-cloud --boot-disk-size 30GB --boot-disk-type pd-balanced \
  --tags "$NAME" --shielded-secure-boot --shielded-vtpm --shielded-integrity-monitoring

# Firewall: the load balancer and its health checks on port 80; SSH only through IAP.
g compute firewall-rules create "$NAME-lb" --network default --direction INGRESS --action allow \
  --rules tcp:80 --source-ranges 130.211.0.0/22,35.191.0.0/16 --target-tags "$NAME"
g compute firewall-rules create "$NAME-iap-ssh" --network default --direction INGRESS --action allow \
  --rules tcp:22 --source-ranges 35.235.240.0/20 --target-tags "$NAME"

# Load balancer: one instance group, two backend services (IAP on "app", off on "mcp").
g compute instance-groups unmanaged create "$NAME-ig" --zone "$ZONE"
g compute instance-groups unmanaged add-instances "$NAME-ig" --zone "$ZONE" --instances "$NAME"
g compute instance-groups unmanaged set-named-ports "$NAME-ig" --zone "$ZONE" --named-ports http:80
g compute health-checks create http "$NAME-hc" --port 80 --request-path /api/health
for svc in app mcp; do
  g compute backend-services create "$NAME-$svc" --global --load-balancing-scheme EXTERNAL_MANAGED \
    --protocol HTTP --port-name http --health-checks "$NAME-hc" --timeout 60s
  g compute backend-services add-backend "$NAME-$svc" --global --instance-group "$NAME-ig" --instance-group-zone "$ZONE"
done
IAP_FLAG="enabled"
[ -n "${IAP_CLIENT_ID:-}" ] && IAP_FLAG="enabled,oauth2-client-id=$IAP_CLIENT_ID,oauth2-client-secret=$IAP_CLIENT_SECRET"
g compute backend-services update "$NAME-app" --global --iap="$IAP_FLAG"
IFS=',' read -ra USERS <<< "$ALLOWED_USERS"
for u in "${USERS[@]}"; do
  g iap web add-iam-policy-binding --resource-type backend-services --service "$NAME-app" \
    --member "$u" --role roles/iap.httpsResourceAccessor >/dev/null
done

# Routes: /mcp, OAuth discovery, token and registration go to "mcp" (called by Claude's servers, no IAP).
# /oauth/authorize stays on "app": IAP signs the person in there, so OAuth and the console share one list.
g compute url-maps create "$NAME-lb" --default-service "$NAME-app" --global
g compute url-maps add-path-matcher "$NAME-lb" --global --path-matcher-name demo --default-service "$NAME-app" \
  --path-rules "/mcp=$NAME-mcp,/mcp/*=$NAME-mcp,/.well-known/*=$NAME-mcp,/oauth/token=$NAME-mcp,/oauth/register=$NAME-mcp" --new-hosts "$DEMO_HOST"
g compute ssl-certificates create "$NAME-cert" --global --domains "$DEMO_HOST,$ODOO_HOST"
g compute target-https-proxies create "$NAME-https" --url-map "$NAME-lb" --ssl-certificates "$NAME-cert" --global
g compute forwarding-rules create "$NAME-fr" --global --load-balancing-scheme EXTERNAL_MANAGED \
  --target-https-proxy "$NAME-https" --ports 443 --address "$NAME-ip"

# Budget: $50 a month, alerts at 50%, 90%, 100% of actual spend and 100% of forecast (alerts only, no cap).
gcloud billing budgets create --billing-account "$BILLING_ACCOUNT" --display-name "$NAME" --budget-amount 50USD \
  --filter-projects "projects/$PROJECT" \
  --threshold-rule percent=0.5 --threshold-rule percent=0.9 --threshold-rule percent=1.0 \
  --threshold-rule percent=1.0,basis=forecasted-spend

NUM=$(g projects describe "$PROJECT" --format 'value(projectNumber)')
SID=$(g compute backend-services describe "$NAME-app" --global --format 'value(id)')
cat <<DONE

Created. Next:
  1. DNS: point $DEMO_HOST and $ODOO_HOST at $IP (nip.io names already do). The certificate turns
     active once both resolve, which can take 15 to 60 minutes.
  2. On the VM:  gcloud compute ssh $NAME --zone $ZONE --tunnel-through-iap
     then clone the repo and run:
     DEMO_HOST=$DEMO_HOST ODOO_HOST=$ODOO_HOST IAP_AUDIENCE=/projects/$NUM/global/backendServices/$SID bash deploy/vm-setup.sh
DONE
