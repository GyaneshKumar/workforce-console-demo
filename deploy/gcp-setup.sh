#!/usr/bin/env bash
# Creates the hosted demo's GCP pieces: a VM with a static IP, a firewall that opens HTTPS, and a $50
# budget. Google sign-in runs on the VM itself (oauth2-proxy), so there is no load balancer: a stopped
# VM costs only its disk and the reserved IP (about $10 a month). Run after Gyanesh's yes:
#
#   PROJECT=ga-p2p-workforce-proto BILLING_ACCOUNT=XXXXXX-XXXXXX-XXXXXX bash deploy/gcp-setup.sh
set -euo pipefail
: "${PROJECT:?}" "${BILLING_ACCOUNT:?}"
REGION=${REGION:-us-west1}; ZONE=${ZONE:-us-west1-b}; NAME=norvik-demo
g() { gcloud --project "$PROJECT" "$@"; }
cd "$(dirname "$0")"

g services enable compute.googleapis.com billingbudgets.googleapis.com cloudresourcemanager.googleapis.com

g compute addresses create "$NAME-vm-ip" --region "$REGION"
IP=$(g compute addresses describe "$NAME-vm-ip" --region "$REGION" --format 'value(address)')

# The startup script reports health as a guest attribute, which START WC reads.
g compute instances create "$NAME" --zone "$ZONE" --machine-type e2-medium \
  --image-family debian-12 --image-project debian-cloud --boot-disk-size 30GB --boot-disk-type pd-balanced \
  --address "$IP" --tags "$NAME" --shielded-secure-boot --shielded-vtpm --shielded-integrity-monitoring \
  --metadata enable-guest-attributes=TRUE --metadata-from-file startup-script=vm-health.sh

g compute firewall-rules create "$NAME-web" --network default --direction INGRESS --action allow \
  --rules tcp:80,tcp:443,udp:443 --source-ranges 0.0.0.0/0 --target-tags "$NAME"
g compute firewall-rules create "$NAME-iap-ssh" --network default --direction INGRESS --action allow \
  --rules tcp:22 --source-ranges 35.235.240.0/20 --target-tags "$NAME"

# Budget: $50 a month, alerts at 50%, 90%, 100% of actual spend and 100% of forecast (alerts only, no cap).
gcloud billing budgets create --billing-account "$BILLING_ACCOUNT" --display-name "$NAME" --budget-amount 50USD \
  --filter-projects "projects/$PROJECT" \
  --threshold-rule percent=0.5 --threshold-rule percent=0.9 --threshold-rule percent=1.0 \
  --threshold-rule percent=1.0,basis=forecasted-spend

cat <<DONE

Created. Hosts: demo.$IP.nip.io and odoo.$IP.nip.io
  1. Google Auth Platform > Clients > Create client (Web application), redirect URI
     https://demo.$IP.nip.io/oauth2/callback. Download the JSON.
  2. gcloud compute scp --tunnel-through-iap --zone $ZONE <that json> $NAME:~/norvik-oauth-client.json
  3. On the VM (gcloud compute ssh $NAME --zone $ZONE --tunnel-through-iap), with the repo in ~/norvik:
     DEMO_HOST=demo.$IP.nip.io ODOO_HOST=odoo.$IP.nip.io OAUTH_ALLOWED_EMAILS=<you> \\
     GOOGLE_OAUTH_JSON=~/norvik-oauth-client.json bash deploy/vm-setup.sh
DONE
