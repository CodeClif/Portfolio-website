#!/bin/bash
# nat.sh <1|2> easy|strict|noudp|udp443
r=r$1; N="ip netns exec $r"; $N iptables -t nat -F; $N iptables -F; $N iptables -P FORWARD ACCEPT; $N conntrack -F 2>/dev/null
$N iptables -A INPUT -i w$1 -m conntrack --ctstate NEW,INVALID -j DROP
$N iptables -A FORWARD -i w$1 -m conntrack --ctstate NEW,INVALID -j DROP
case $2 in easy) $N iptables -t nat -A POSTROUTING -o w$1 -j MASQUERADE;; *) $N iptables -t nat -A POSTROUTING -o w$1 -p udp -j MASQUERADE --random-fully; $N iptables -t nat -A POSTROUTING -o w$1 -p tcp -j MASQUERADE;; esac
[ "$2" = noudp ] && $N iptables -I FORWARD -p udp -j DROP; true
