#!/usr/bin/env bash
# Publishes, races and refreshes a throwaway name on the real network, and checks each result with
# an independent IPFS node that asks the peer-to-peer network directly.
set -euo pipefail
cd "$(dirname "$0")/.."
first=bafkreiem4twkqzsq2aj4shbycd4yvoj2cx72vezicletlhi7dijjciqpui
second="$PRODUCTION_CID"

keys="$(node ipns.mjs keygen)"
export IPNS_NAME="$(sed -n 2p <<<"$keys" | tr -d ' ')"
export W3NAME_KEY="$(tail -1 <<<"$keys" | tr -d ' ')"
export RECORD_REMOTE=/tmp/throwaway.git
git init --quiet --bare "$RECORD_REMOTE"
echo "Throwaway name: $IPNS_NAME"

# Wait until the peer-to-peer network gives the wanted answer, and say how long it took.
network_says() {
  local start=$SECONDS answer=
  while [ $((SECONDS - start)) -lt "${2:-600}" ]; do
    answer="$(ipfs name resolve --nocache --dht-timeout=60s "/ipns/$IPNS_NAME" 2>/dev/null || true)"
    if [ "$answer" = "/ipfs/$1" ]; then echo "PASS network resolves to $1 after $((SECONDS - start)) s"; return 0; fi
    sleep 10
  done
  echo "FAIL network says '${answer:-nothing}', wanted /ipfs/$1"; return 1
}
saved() { git -C "$RECORD_REMOTE" show ipns-record:clifcode.ipns-record > /tmp/saved.record; }
router_confirms() { saved; RECORD_FILE=/tmp/saved.record node ipns.mjs confirm; }

echo "== 1. first publish"
ALLOW_FIRST=true bash address.sh deploy "$first"
network_says "$first"
router_confirms || echo "NOTE the router's own answer lags"

echo "== 2. refresh without the key (same record again)"
W3NAME_KEY= bash address.sh refresh

echo "== 3. a deploy and a refresh that must re-sign, at the same moment"
( PAUSE_BEFORE_SAVE=8 bash -c 'sed "s/change renew$/change renew --force/" address.sh > .race.sh && bash .race.sh refresh' > /tmp/refresh.log 2>&1 ) & racer=$!
sleep 5
bash address.sh deploy "$second"
wait "$racer"; rm -f .race.sh
cat /tmp/refresh.log
grep -q 'Another run saved a newer record first' /tmp/refresh.log && echo "PASS the refresh noticed it was overtaken"
network_says "$second"

echo "== 4. an older record sent afterwards does not win"
git -C "$RECORD_REMOTE" log --format=%h ipns-record
oldest="$(git -C "$RECORD_REMOTE" rev-list ipns-record | tail -1)"
git -C "$RECORD_REMOTE" show "$oldest:clifcode.ipns-record" > /tmp/old.record
curl -sS -o /dev/null -w 'router answered %{http_code} to the old record\n' -X PUT -H 'Content-Type: application/vnd.ipfs.ipns-record' --data-binary @/tmp/old.record "https://delegated-ipfs.dev/routing/v1/ipns/$IPNS_NAME"
sleep 20
network_says "$second" 180
router_confirms || echo "NOTE the router's own answer lags"

echo "== 5. through a public gateway"
curl -sS -m 90 -o /dev/null -w 'gateway answered %{http_code}\n' "https://$IPNS_NAME.ipns.dweb.link/" -L || true
RECORD_FILE=/tmp/saved.record node ipns.mjs status
