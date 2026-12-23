#!/usr/bin/env bash
# Installs Kubo, the standard IPFS program, as an independent judge, and connects it to the network.
set -euo pipefail
cd /tmp
# From the project's GitHub releases: dist.ipfs.tech was unreachable from GitHub on 23 December 2026.
gh release download --repo ipfs/kubo --pattern 'kubo_*_linux-amd64.tar.gz*' --dir /tmp
file="$(basename /tmp/kubo_*_linux-amd64.tar.gz)"
version="$(cut -d_ -f2 <<<"$file")"
sha512sum -c "$file.sha512"
tar xzf "$file"
sudo install kubo/ipfs /usr/local/bin/ipfs
ipfs init >/dev/null 2>&1
# Ask the peer-to-peer network itself (DHT), not any company's router.
ipfs config Routing.Type dhtclient
nohup ipfs daemon >/tmp/ipfs.log 2>&1 &
for _ in $(seq 60); do grep -q 'Daemon is ready' /tmp/ipfs.log && break; sleep 1; done
for _ in $(seq 60); do
  peers="$( (ipfs swarm peers 2>/dev/null || true) | wc -l)"
  [ "$peers" -ge 15 ] && break
  sleep 2
done
echo "Kubo $version, ${peers:-0} peers"
[ "${peers:-0}" -gt 0 ] || { tail -20 /tmp/ipfs.log; exit 1; }
