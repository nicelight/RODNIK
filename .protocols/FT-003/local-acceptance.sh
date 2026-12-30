#!/usr/bin/env bash
# Run on the owner's local machine only, against the exact final delivered HEAD.
# This orchestrates existing project commands; it does not change the harness.
set -Eeuo pipefail

cd -- "$(git rev-parse --show-toplevel)"
if [[ "$(id -u)" == 0 ]]; then
  echo 'Use an ordinary non-root user; disposable PostgreSQL requires it.' >&2
  exit 2
fi
if [[ $# != 1 ]]; then
  echo 'Usage: bash .protocols/FT-003/local-acceptance.sh <final-delivered-head-SHA>' >&2
  exit 2
fi
expected="$1"
if [[ ! "$expected" =~ ^[0-9a-f]{40}$ || "$(git rev-parse HEAD)" != "$expected" ]]; then
  echo "HEAD must be the exact final delivered commit: $expected" >&2
  exit 2
fi
if ! git diff --quiet || ! git diff --cached --quiet; then
  echo 'The checkout has tracked changes; use a clean checkout of the final delivered revision.' >&2
  exit 2
fi

# No production credentials, test overrides, databases or storage.
unset S3_ENDPOINT S3_REGION S3_BUCKET S3_ACCESS_KEY_ID S3_SECRET_ACCESS_KEY
unset TELEGRAM_CLIENT_ID ADMIN_LOGIN ADMIN_PASSWORD STAGE_LOGINS STAGE_PASSWORD
unset RODNIK_BROWSER_TEST RODNIK_TEST_SOCKET RODNIK_TEST_EXPECT_ACCOUNTS
unset RODNIK_COUNTS_STAGE RODNIK_COUNTS_PROD RODNIK_HEARTBEAT_SOCKET
unset PGUSER PGPASSWORD PGHOST PGPORT PGDATABASE PGSERVICE PGSERVICEFILE PGSSLMODE
if command -v pg_config >/dev/null; then
  export PATH="$(pg_config --bindir):$PATH"
fi
for cmd in go sqlc node npm initdb pg_ctl psql; do
  command -v "$cmd" >/dev/null || { echo "Missing prerequisite: $cmd" >&2; exit 2; }
done

logs="$(mktemp -d "${TMPDIR:-/tmp}/rodnik-ft003-local.XXXXXXXX")"
echo "Logs: $logs"
{
  printf 'HEAD %s\n' "$(git rev-parse HEAD)"
  printf 'TREE %s\n' "$(git rev-parse HEAD^{tree})"
  go version
  sqlc version
  node --version
  npm --version
  initdb --version
  pg_ctl --version
  psql --version
} | tee "$logs/environment.log"

run() {
  local name="$1"
  shift
  echo ">>> $name"
  local -a status
  set +e
  "$@" 2>&1 | tee "$logs/$name.log"
  status=("${PIPESTATUS[@]}")
  set -e
  printf '%s EXIT=%s LOG_EXIT=%s\n' "$name" "${status[0]}" "${status[1]}" | tee -a "$logs/summary.txt"
  if (( status[0] != 0 )); then return "${status[0]}"; fi
  return "${status[1]}"
}

# Preparation is fail-fast. Never run the suite against a failed build or stale generation.
run npm-ci npm --prefix frontend ci
run browser-install bash -c 'cd frontend && npx --no-install playwright install chromium'
run go-generation go -C backend generate ./...
run api-generation npm --prefix frontend run generate:api
run stage-build npm --prefix frontend run build:stage
run production-build npm --prefix frontend run build
run go-build go -C backend build ./...
run generated-diff git diff --exit-code
run generated-index git diff --cached --exit-code

# Keep evidence for every independent suite, even if an earlier suite fails.
overall=0
run go-suite go -C backend test -count=1 -v ./... || overall=1
run browser-smoke npm --prefix frontend run test:smoke || overall=1
run tree-suite npm --prefix frontend run test:tree || overall=1
run mb-doctor node .memory-bank/scripts/mb-doctor.mjs --strict || overall=1
run diff-check git diff --check || overall=1
run final-diff git diff --exit-code || overall=1
run final-index git diff --cached --exit-code || overall=1

printf 'OVERALL EXIT=%s\n' "$overall" | tee -a "$logs/summary.txt"
echo "Review logs in $logs; do not publish tokens, contacts or session material."
exit "$overall"
