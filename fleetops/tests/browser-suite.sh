#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/../.."
port=${FLEET_PORT:-5194}
node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port "$port" --strictPort &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
export FLEET_URL="http://127.0.0.1:$port/fleetops/"
for attempt in {1..30}; do
  kill -0 "$server"
  if curl -fs "$FLEET_URL" >/dev/null; then break; fi
  sleep 1
done
kill -0 "$server"
failed=0
for suite in vms-browser vms-session-browser vms-accessibility report-scope-browser vehicle-output-browser vehicle-actions-browser compliance-browser custom-forms-browser crud-browser p0-browser saas-browser accessibility architecture-browser navigation-browser hr-browser transfer-browser project-browser plant-browser p1-browser field browser screens vms-admin-browser vms-routes-browser; do
  python3 "fleetops/tests/$suite.py" || { echo "FAILED $suite"; failed=1; }
done
exit "$failed"
