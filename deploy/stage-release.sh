#!/usr/bin/env bash
# Run on sergprod only. Rollback switches the app, never the database.
set -euo pipefail
cd /opt/rodnik-stage
umask 077
exec 9>.release.lock
flock -n 9 || { echo "Another stage operation is running" >&2; exit 1; }
secrets=/etc/rodnik-stage/secrets.env
current=
if [[ -s release.env ]]; then current=$(sed -n 's/^RELEASE=//p' release.env); fi
case "${1:-}" in
  deploy)
    bundle=${2:?missing bundle}
    tag=$(cat "$bundle/tag")
    docker load -i "$bundle/image.tar"
    for f in compose.yaml stage-release.sh init-stage-db.sh; do
      if ! cmp -s "$bundle/$f" "$f"; then
        cp "$bundle/$f" "$f.next"
        mv "$f.next" "$f"
      fi
    done
    # The entrypoint runs as postgres. The script contains no credentials.
    chmod 755 init-stage-db.sh
    ;;
  rollback)
    tag=$(sed -n 's/^RELEASE=//p' previous.env)
    ;;
  *) echo "Usage: $0 rollback | deploy BUNDLE" >&2; exit 2 ;;
esac
[[ $tag =~ ^[a-z0-9][a-z0-9.-]{0,90}$ ]]
export RELEASE=$tag
settings=(--env-file "$secrets")
if [[ -f /etc/rodnik-stage/.env ]]; then settings+=(--env-file /etc/rodnik-stage/.env); fi
compose() { docker compose "${settings[@]}" "$@"; }
if [[ $1 == deploy ]]; then
  compose up -d --wait --wait-timeout 90 db
  compose run --rm --no-deps -T rodnik-stage -migrate
fi
compose up -d --no-deps rodnik-stage
if [[ -n $current && $current != "$tag" ]]; then cp release.env previous.env; fi
printf 'RELEASE=%s\n' "$tag" >release.env.next
mv release.env.next release.env
echo "Release: $tag"
