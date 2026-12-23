#!/usr/bin/env bash
# Makes a copy of the live build, proves its address is exactly the live one, and proves the copy
# restores every file on a fresh node with no network.
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
cid="$PRODUCTION_CID"
mkdir -p /tmp/production
car="/tmp/production/production-before-afterlife-$cid.car"

echo "== 1. who can serve the live build right now"
for url in "https://clifcode.eth.limo/" "https://gateway.pinata.cloud/ipfs/$cid/" "https://ipfs.io/ipfs/$cid/" "https://dweb.link/ipfs/$cid/" "https://trustless-gateway.link/ipfs/$cid?format=raw"; do
  curl -sSL -m 60 -o /tmp/answer -w "%{http_code} %{size_download} bytes %{time_total}s  $url\n" "$url" || true
done
curl -sSI -m 60 https://clifcode.eth.limo/ | grep -iE '^(HTTP|x-ipfs|etag|x-content|server|date)' || true
echo "hosts found on the peer-to-peer network: $(timeout 90 ipfs routing findprovs "$cid" 2>/dev/null | wc -l)"

echo "== 2. rebuild the live commit and compare addresses"
git clone --quiet "https://github.com/$GITHUB_REPOSITORY" /tmp/src
git -C /tmp/src checkout --quiet "$PRODUCTION_COMMIT"
(cd /tmp/src && npm install --no-audit --no-fund --silent && DEPLOY_TARGET=ipfs SITE_URL=https://clifcode.eth.limo npm run build > /tmp/build.log 2>&1) || { tail -30 /tmp/build.log; exit 1; }
node "$here/archive.mjs" /tmp/src/dist "$car" "$cid" | tee /tmp/pack.log
if ! grep -q ARCHIVE_MATCHES=true /tmp/pack.log; then
  echo "FAIL the copy does not have the live address"; exit 1
fi
echo "PASS the copy has exactly the live address"

echo "== 3. restore it on a fresh node with no network"
export IPFS_PATH=/tmp/fresh
ipfs init --profile=test >/dev/null 2>&1
ipfs --offline dag import --stats "$car" | tee /tmp/import.log
grep -q "$cid" /tmp/import.log
ipfs --offline get "$cid" -o /tmp/restored >/dev/null
diff -r /tmp/restored /tmp/src/dist
echo "PASS restored $(find /tmp/restored -type f | wc -l) identical files under $cid"
