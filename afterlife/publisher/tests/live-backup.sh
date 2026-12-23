#!/usr/bin/env bash
# Copies the live build off the network, proves the copy restores the exact same address and files,
# and checks our own packing gives that address too.
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
cid="$PRODUCTION_CID"
mkdir -p /tmp/production
car="/tmp/production/production-before-afterlife-$cid.car"

echo "== 1. fetch the live build"
if timeout 600 ipfs dag export "$cid" > "$car" 2>/tmp/export.log; then echo "from the peer-to-peer network"; else
  tail -2 /tmp/export.log
  curl -fsSL -m 600 -H 'Accept: application/vnd.ipld.car' "https://trustless-gateway.link/ipfs/$cid?format=car&dag-scope=all" -o "$car"
  echo "from a public gateway"
fi
ls -l "$car"

echo "== 2. restore it on a fresh node with no network"
export IPFS_PATH=/tmp/fresh
ipfs init --profile=test >/dev/null
ipfs --offline dag import --stats "$car" | tee /tmp/import.log
grep -q "$cid" /tmp/import.log
ipfs --offline get "$cid" -o /tmp/restored >/dev/null
ipfs --offline dag stat --progress=false "$cid" | tail -3
echo "PASS restored $(find /tmp/restored -type f | wc -l) files under $cid"

echo "== 3. pack those files with our tool"
node "$here/archive.mjs" /tmp/restored /tmp/repacked.car "$cid" | tee /tmp/pack.log
if grep -q ARCHIVE_MATCHES=true /tmp/pack.log; then echo "PASS our packing gives the live address"; else
  export IPFS_PATH=/tmp/fresh2; ipfs init --profile=test >/dev/null; ipfs --offline dag import /tmp/repacked.car >/dev/null
  mine="$(sed -n 's/^ARCHIVE_CID=//p' /tmp/pack.log)"
  ipfs --offline ls "$mine" | sort -k3 > /tmp/mine.txt
  IPFS_PATH=/tmp/fresh ipfs --offline ls "$cid" | sort -k3 > /tmp/live.txt
  diff /tmp/live.txt /tmp/mine.txt | head -40
  echo "FAIL our packing gives another address"; exit 1
fi
cmp "$car" /tmp/repacked.car && echo "byte-identical too" || true
