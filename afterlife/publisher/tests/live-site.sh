#!/usr/bin/env bash
# Checks the real clifcode.eth.limo against a saved build: right address, every file identical, and
# every page opens in a browser without a page error. Read-only.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
site="${SITE:-https://clifcode.eth.limo}"
git clone --quiet --depth=1 --branch site-archive "https://github.com/$GITHUB_REPOSITORY" /tmp/archive
file="$(find /tmp/archive -path '*/recent/*.car.gz' | sort | tail -1)"
file="${file:-$(find /tmp/archive -path '*/kept/*.car.gz' | sort | tail -1)}"
cid="$(basename "$file" .car.gz | sed 's/.*-//')"
echo "Expected build: $cid ($(basename "$file"))"

live=
for _ in $(seq 40); do
  live="$(curl -sSI -m 60 "$site/" | tr -d '\r' | sed -n 's/^x-ipfs-roots: //Ip' | cut -d, -f1 || true)"
  [ "$live" = "$cid" ] && break
  echo "still serving ${live:-nothing}"; sleep 15
done
[ "$live" = "$cid" ] || { echo "FAIL $site serves ${live:-nothing}"; exit 1; }
echo "PASS $site resolves to the expected build"

gunzip -c "$file" > /tmp/site.car
export IPFS_PATH=/tmp/verify
ipfs init --profile=test >/dev/null 2>&1
ipfs --offline dag import /tmp/site.car >/dev/null
ipfs --offline get "$cid" -o /tmp/expected >/dev/null
SITE="$site" node "$here/live-site.mjs" /tmp/expected
