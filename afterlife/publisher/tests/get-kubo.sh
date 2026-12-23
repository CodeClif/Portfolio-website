#!/usr/bin/env bash
# Installs Kubo, the standard IPFS program, as an independent judge, and connects it to the network.
set -euo pipefail
version="${KUBO_VERSION:-$(curl -fsSL https://dist.ipfs.tech/kubo/versions | grep -v rc | tail -1)}"
file="kubo_${version}_linux-amd64.tar.gz"
cd /tmp
curl -fsSLO "https://dist.ipfs.tech/kubo/$version/$file"
curl -fsSL "https://dist.ipfs.tech/kubo/$version/$file.sha512" | sha512sum -c -
tar xzf "$file"
sudo install kubo/ipfs /usr/local/bin/ipfs
ipfs init >/dev/null
# Ask the peer-to-peer network itself (DHT), not any company's router.
ipfs config Routing.Type dhtclient
nohup ipfs daemon >/tmp/ipfs.log 2>&1 &
for _ in $(seq 60); do
  peers="$(ipfs swarm peers 2>/dev/null | wc -l)"
  [ "$peers" -ge 15 ] && break
  sleep 2
done
echo "Kubo $version, ${peers:-0} peers"
