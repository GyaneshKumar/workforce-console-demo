#!/usr/bin/env bash
# One-time, free foundation for the hosted demo. Nothing here bills while the demo is off: APIs, two
# firewall rules, two service accounts, a custom role, an empty bucket in an Always Free region, and a
# $50 budget alert. START WC (deploy/wc.sh) creates the VM; STOP WC deletes it.
#
#   PROJECT=ga-p2p-workforce-proto BILLING_ACCOUNT=XXXXXX-XXXXXX-XXXXXX bash deploy/gcp-setup.sh
#
# It also (re)creates the wc-switch key at ./wc-switch-key.json unless KEY=0: put its contents in the
# Claude project's cloud environment as GCP_WC_KEY, with DEMO_PASSPHRASE beside it, then delete the file.
set -euo pipefail
: "${PROJECT:?}"
REGION=${REGION:-us-west1}; NAME=norvik-demo; BUCKET=$PROJECT-wc
VM_SA=norvik-vm@$PROJECT.iam.gserviceaccount.com
WC_SA=wc-switch@$PROJECT.iam.gserviceaccount.com
g() { gcloud --project "$PROJECT" --quiet "$@"; }
have() { "$@" >/dev/null 2>&1; }

g services enable compute.googleapis.com storage.googleapis.com iap.googleapis.com \
  billingbudgets.googleapis.com cloudresourcemanager.googleapis.com iam.googleapis.com

# Firewall: HTTPS to the demo VM; SSH only through IAP (for Odoo admin and debugging).
have g compute firewall-rules describe "$NAME-web" || g compute firewall-rules create "$NAME-web" --network default \
  --direction INGRESS --action allow --rules tcp:80,tcp:443,udp:443 --source-ranges 0.0.0.0/0 --target-tags "$NAME"
have g compute firewall-rules describe "$NAME-iap-ssh" || g compute firewall-rules create "$NAME-iap-ssh" --network default \
  --direction INGRESS --action allow --rules tcp:22 --source-ranges 35.235.240.0/20 --target-tags "$NAME"

# Code drop: the switch uploads the repository here on START and deletes it on STOP (us-west1 is Always Free).
have gcloud storage buckets describe "gs://$BUCKET" || gcloud storage buckets create "gs://$BUCKET" --project "$PROJECT" \
  --location "$REGION" --uniform-bucket-level-access --public-access-prevention

# The VM's own identity: it can only read the code drop.
have g iam service-accounts describe "$VM_SA" || g iam service-accounts create norvik-vm --display-name "Norvik demo VM"
gcloud storage buckets add-iam-policy-binding "gs://$BUCKET" --member "serviceAccount:$VM_SA" --role roles/storage.objectViewer >/dev/null

# The switch: create, start, stop and delete the demo VM and clean up billable leftovers. Nothing else.
have g iam service-accounts describe "$WC_SA" || g iam service-accounts create wc-switch --display-name "Demo on/off switch"
PERMS=$(paste -sd, - <<'P'
compute.instances.create
compute.instances.delete
compute.instances.get
compute.instances.list
compute.instances.start
compute.instances.stop
compute.instances.getGuestAttributes
compute.instances.setMetadata
compute.instances.setServiceAccount
compute.instances.setTags
compute.disks.create
compute.disks.delete
compute.disks.list
compute.subnetworks.use
compute.subnetworks.useExternalIp
compute.images.useReadOnly
compute.addresses.list
compute.addresses.delete
compute.globalAddresses.list
compute.globalAddresses.delete
compute.snapshots.list
compute.snapshots.delete
compute.zoneOperations.get
compute.regionOperations.get
compute.globalOperations.get
compute.projects.get
compute.zones.get
compute.zones.list
P
)
if have g iam roles describe wcSwitch; then g iam roles update wcSwitch --permissions "$PERMS" >/dev/null
else g iam roles create wcSwitch --title "Demo on/off switch" --permissions "$PERMS" >/dev/null; fi
g projects add-iam-policy-binding "$PROJECT" --member "serviceAccount:$WC_SA" --role "projects/$PROJECT/roles/wcSwitch" --condition None >/dev/null
g iam service-accounts add-iam-policy-binding "$VM_SA" --member "serviceAccount:$WC_SA" --role roles/iam.serviceAccountUser >/dev/null
gcloud storage buckets add-iam-policy-binding "gs://$BUCKET" --member "serviceAccount:$WC_SA" --role roles/storage.objectAdmin >/dev/null
gcloud storage buckets add-iam-policy-binding "gs://$BUCKET" --member "serviceAccount:$WC_SA" --role roles/storage.legacyBucketReader >/dev/null

# Budget alert ($50 a month; alerts only).
if [ -n "${BILLING_ACCOUNT:-}" ] && ! gcloud billing budgets list --billing-account "$BILLING_ACCOUNT" --format 'value(displayName)' | grep -qx "$NAME"; then
  gcloud billing budgets create --billing-account "$BILLING_ACCOUNT" --display-name "$NAME" --budget-amount 50USD \
    --filter-projects "projects/$PROJECT" \
    --threshold-rule percent=0.5 --threshold-rule percent=0.9 --threshold-rule percent=1.0 \
    --threshold-rule percent=1.0,basis=forecasted-spend
fi

if [ "${KEY:-1}" != 0 ]; then
  umask 077
  g iam service-accounts keys create wc-switch-key.json --iam-account "$WC_SA"
  echo "Key written to $(pwd)/wc-switch-key.json. Add it as GCP_WC_KEY, then delete the file."
fi
echo "Foundation ready. START WC: bash deploy/wc.sh start"
