#!/usr/bin/env bash
# START WC / STOP WC for the hosted demo, at $0 while it is off.
#   bash deploy/wc.sh start    # builds a fresh VM from this repository's code and reseeds Odoo (~20-25 min)
#   bash deploy/wc.sh stop     # deletes the VM, its disk and any leftover billable pieces
#   bash deploy/wc.sh status
# Needs: GCP_WC_KEY (the wc-switch service account key, JSON) or a signed-in gcloud, and for start
# DEMO_PASSPHRASE (the sign-in passphrase). Run from the repository; the code shipped is
# WC_REF (default: origin/claude/project-thread-36hm59, else HEAD).
set -euo pipefail
ACTION=${1:-status}
PROJECT=${PROJECT:-ga-p2p-workforce-proto}; REGION=${REGION:-us-west1}; ZONE=${ZONE:-us-west1-b}
VM=${VM:-norvik-demo}; BUCKET=${BUCKET:-$PROJECT-wc}; OBJECT=norvik.tgz
VM_SA=norvik-vm@$PROJECT.iam.gserviceaccount.com
cd "$(dirname "$0")/.."

if [ -n "${GCP_WC_KEY:-}" ]; then
  export CLOUDSDK_CONFIG; CLOUDSDK_CONFIG=$(mktemp -d)
  trap 'rm -rf "$CLOUDSDK_CONFIG"' EXIT
  printf %s "$GCP_WC_KEY" > "$CLOUDSDK_CONFIG/key.json"
  gcloud auth activate-service-account --key-file "$CLOUDSDK_CONFIG/key.json" --quiet >/dev/null 2>&1
fi
g() { gcloud --project "$PROJECT" --quiet "$@"; }
exists() { g compute instances describe "$VM" --zone "$ZONE" --format 'value(status)' 2>/dev/null || true; }
gattr() { g compute instances get-guest-attributes "$VM" --zone "$ZONE" --query-path "wc/$1" --format 'value(value)' 2>/dev/null || true; }

case "$ACTION" in
start)
  : "${DEMO_PASSPHRASE:?set DEMO_PASSPHRASE}"
  if [ -n "$(exists)" ]; then
    echo "The demo VM already exists ($(exists)); health: $(gattr health)."
    [ "$(exists)" = TERMINATED ] && g compute instances start "$VM" --zone "$ZONE" >/dev/null
  else
    REF=${WC_REF:-}
    if [ -z "$REF" ]; then
      git fetch -q origin claude/project-thread-36hm59 2>/dev/null && REF=FETCH_HEAD || REF=HEAD
    fi
    TMP=$(mktemp -d)
    git archive --format=tar.gz -o "$TMP/$OBJECT" "$REF"
    echo "Shipping $(git rev-parse --short "$REF") to gs://$BUCKET/$OBJECT"
    gcloud storage cp --quiet "$TMP/$OBJECT" "gs://$BUCKET/$OBJECT" >/dev/null
    rm -rf "$TMP"
    # The passphrase rides in instance metadata, readable only by project members and the switch.
    META=$(mktemp); printf %s "$DEMO_PASSPHRASE" > "$META"
    g compute instances create "$VM" --zone "$ZONE" --machine-type e2-medium \
      --image-family debian-12 --image-project debian-cloud --boot-disk-size 30GB --boot-disk-type pd-balanced \
      --boot-disk-auto-delete --tags "$VM" --service-account "$VM_SA" --scopes cloud-platform \
      --shielded-secure-boot --shielded-vtpm --shielded-integrity-monitoring \
      --metadata "enable-guest-attributes=TRUE,wc-bucket=$BUCKET,wc-object=$OBJECT" \
      --metadata-from-file "startup-script=deploy/vm-boot.sh,wc-passphrase=$META" >/dev/null
    rm -f "$META"
    echo "VM created. Setting up and seeding Odoo (about 20 minutes)."
  fi
  last=""
  for i in $(seq 1 120); do
    h=$(gattr health)
    [ "$h" != "$last" ] && [ -n "$h" ] && echo "  $(date -u +%H:%M) $h"; last=$h
    case "$h" in
      ok)
        host=$(gattr demo-host)
        echo "Ready after about $((i * 15 / 60)) min."
        echo "Console: https://$host"
        echo "Odoo:    https://odoo.${host#demo.}"
        echo "claude.ai connector URL: https://$host/mcp"
        exit 0 ;;
      failed:*) echo "Setup failed at step: ${h#failed:} (log on the VM: /var/log/norvik-setup.log)" >&2; exit 1 ;;
    esac
    sleep 15
  done
  echo "Not ready after 30 minutes (last: $last)." >&2; exit 1 ;;

stop)
  if [ -n "$(exists)" ]; then
    g compute instances delete "$VM" --zone "$ZONE" --delete-disks all >/dev/null
    echo "Deleted the VM and its disk."
  fi
  # Anything else that could bill: leftover disks, reserved addresses, snapshots, the code tarball.
  for d in $(g compute disks list --format 'value(name,zone.basename())' | awk '{print $1"@"$2}'); do
    g compute disks delete "${d%@*}" --zone "${d#*@}" >/dev/null && echo "Deleted disk ${d%@*}"
  done
  for a in $(g compute addresses list --format 'value(name,region.basename())' | awk '{print $1"@"($2==""?"global":$2)}'); do
    if [ "${a#*@}" = global ]; then g compute addresses delete "${a%@*}" --global >/dev/null; else g compute addresses delete "${a%@*}" --region "${a#*@}" >/dev/null; fi
    echo "Deleted address ${a%@*}"
  done
  for s in $(g compute snapshots list --format 'value(name)'); do g compute snapshots delete "$s" >/dev/null && echo "Deleted snapshot $s"; done
  gcloud storage rm --quiet "gs://$BUCKET/$OBJECT" >/dev/null 2>&1 && echo "Deleted the code tarball" || true
  echo "Stopped. Nothing billable is left running."
  ;;

status)
  s=$(exists)
  if [ -z "$s" ]; then echo "Off: no demo VM exists (\$0)."; exit 0; fi
  host=$(gattr demo-host)
  echo "VM: $s; health: $(gattr health)"
  [ -n "$host" ] && echo "Console: https://$host"
  ;;
*) echo "usage: wc.sh start|stop|status" >&2; exit 2 ;;
esac
