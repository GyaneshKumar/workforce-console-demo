#!/usr/bin/env bash
# One-time: a service account that can only start, stop and check the demo VM, for "START WC" / "STOP WC".
# Run from a workstation with gcloud signed in:  PROJECT=ga-p2p-workforce-proto bash deploy/wc-setup.sh
# It writes the account's key to ./wc-switch-key.json. Put that file's contents in the Claude project's
# cloud environment as the variable GCP_WC_KEY, then delete the file. The key can do nothing but
# look at, start and stop instances and read their health signal in this one project.
# Re-running updates the role and skips the key if KEY=0.
set -euo pipefail
: "${PROJECT:?}"
SA=wc-switch@$PROJECT.iam.gserviceaccount.com
g() { gcloud --project "$PROJECT" "$@"; }

g iam service-accounts describe "$SA" >/dev/null 2>&1 || g iam service-accounts create wc-switch --display-name "Demo on/off switch"
PERMS=compute.instances.get,compute.instances.start,compute.instances.stop,compute.instances.getGuestAttributes,compute.zoneOperations.get
if g iam roles describe wcSwitch >/dev/null 2>&1; then
  g iam roles update wcSwitch --permissions "$PERMS" --quiet >/dev/null
else
  g iam roles create wcSwitch --title "Demo on/off switch" --permissions "$PERMS"
fi
g projects add-iam-policy-binding "$PROJECT" --member "serviceAccount:$SA" --role "projects/$PROJECT/roles/wcSwitch" --condition None >/dev/null
[ "${KEY:-1}" = 0 ] && { echo 'Role updated; no new key.'; exit 0; }
umask 077
g iam service-accounts keys create wc-switch-key.json --iam-account "$SA"
echo "Key written to $(pwd)/wc-switch-key.json. Add its contents as GCP_WC_KEY, then delete the file."
