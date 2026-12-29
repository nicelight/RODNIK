#!/usr/bin/env bash
# Build on the workstation. Send only the assembled image and stage scripts.
set -euo pipefail
cd "$(dirname "$0")/.."
ssh_stage=(ssh -o BatchMode=yes -o StrictHostKeyChecking=yes sergprod)
if [[ ${1:-} == rollback && $# == 1 ]]; then
  "${ssh_stage[@]}" 'cd /opt/rodnik-stage && ./stage-release.sh rollback'
elif (( $# == 0 )); then
  rev=$(git rev-parse --short HEAD)
  if [[ -n $(git status --porcelain -- backend frontend docs/design deploy) ]]; then rev+=-dev; fi
  tag=$rev-$(date -u +%Y%m%d%H%M%S)
  work=$(mktemp -d)
  trap 'rm -rf -- "$work"' EXIT
  echo "Building $tag"
  mkdir -p "$work"/{context/backend,context/frontend,bundle}
  CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go -C backend build -trimpath -ldflags='-s -w' -o "$work/context/rodnik" ./cmd/rodnik
  VITE_STAGE_VERSION=$tag npm --prefix frontend run build:stage
  cp -r backend/migrations "$work/context/backend/"
  cp -r frontend/dist-stage "$work/context/frontend/"
  cp /etc/ssl/certs/ca-certificates.crt "$work/context/"
  cp deploy/Dockerfile "$work/context/"
  chmod -R a+rX "$work/context"
  docker buildx build --load --platform linux/amd64 --network=none -t "rodnik-stage:$tag" "$work/context"
  docker save -o "$work/bundle/image.tar" "rodnik-stage:$tag"
  cp deploy/{compose.yaml,init-stage-db.sh,stage-release.sh} "$work/bundle/"
  echo "$tag" >"$work/bundle/tag"
  tar -C "$work/bundle" -czf - . | "${ssh_stage[@]}" '
    set -eu
    cd /opt/rodnik-stage
    work=$(mktemp -d ./.upload.XXXXXXXX)
    trap '\''rm -rf -- "$work"'\'' EXIT
    tar -C "$work" -xzf -
    bash "$work/stage-release.sh" deploy "$work"
  '
else
  echo "Usage: $0 [rollback]" >&2
  exit 2
fi
curl --retry 3 --max-time 10 -fsS https://rodnikstage.natureonzoom.win/readyz
