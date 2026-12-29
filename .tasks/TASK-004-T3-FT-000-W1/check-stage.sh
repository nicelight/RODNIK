#!/usr/bin/env bash
set -euo pipefail
dir=$(mktemp -d /tmp/rodnik-w1.XXXXXXXX)
cleanup() {
 if [[ -n ${pid:-} ]]; then kill "$pid" || :; wait "$pid" || :; fi
 if [[ -e "$dir/db/postmaster.pid" ]]; then pg_ctl -D "$dir/db" -m fast -w stop; fi
 if [[ ! -e "$dir/db/postmaster.pid" ]]; then rm -rf -- "$dir"; fi
}
trap cleanup EXIT
export PGHOST="$dir" PGPORT=5432 PGUSER=$(id -un) PGDATABASE=postgres PGSSLMODE=disable PGPASSWORD=isolated
initdb -D "$dir/db" --encoding=UTF8 --auth-local=peer --auth-host=reject >/dev/null
pg_ctl -D "$dir/db" -l "$dir/log" -o "-c listen_addresses='' -k $dir" -w start
test "$(psql -Atc 'SHOW data_directory')" = "$dir/db"
CGO_ENABLED=0 go -C backend build -o "$dir/rodnik" ./cmd/rodnik
"$dir/rodnik" -migrate
"$dir/rodnik" -migrate
tables=$(psql -Atc "SELECT tablename FROM pg_tables WHERE schemaname='public'")
echo "Tables: $tables"
test "$tables" = goose_db_version
VITE_STAGE_VERSION=w1-check npm --prefix frontend run build:stage
"$dir/rodnik" -stage &
pid=$!
sleep 0.5
kill -0 "$pid"
base=http://127.0.0.1:8080
test "$(curl -fsS "$base/readyz")" = ok
for path in /_test/records /_test/records/foo /settings /tree-study.html /src/RecordCheck.vue; do
 code=$(curl -s -w '%{http_code}' -o /dev/null "$base$path")
 echo "$path $code"
 test "$code" = 404
done
cd frontend
node --input-type=module <<'NODE'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch()
try {
 for (const viewport of [{width:360,height:740},{width:1366,height:768}]) {
 const p=await browser.newPage({viewport})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('response',r=>{if (!r.ok()) errors.push(r.url())})
 await p.goto('http://127.0.0.1:8080/',{waitUntil:'networkidle'})
 const body=await p.innerText('body')
 console.log(viewport,body)
 assert.match(body,/RODNIK/);assert.match(body,/stage/i);assert.match(body,/w1-check/)
 assert.deepEqual(errors,[])
 await p.close()
 }
} finally {await browser.close()}
NODE
pg_ctl -D "$dir/db" -m fast -w stop
status=$(curl -s -w '%{http_code}' -o "$dir/error" "$base/readyz")
echo "DB stopped: $status $(cat "$dir/error")"
test "$status" = 503
test "$(cat "$dir/error")" = unavailable
