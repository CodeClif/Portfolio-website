#!/bin/bash
# Two phones, each behind its own carrier-style NAT, and a public side with matchmaking, STUN and a relay.
N="ip netns exec"; for n in inet r1 r2 c1 c2; do ip netns del $n 2>/dev/null; done
for n in inet r1 r2 c1 c2; do ip netns add $n; $N $n ip link set lo up; done
$N inet ip link add br0 type bridge && $N inet ip link set br0 up
for a in 10 11 30; do $N inet ip addr add 203.0.113.$a/24 dev br0; done
for i in 1 2; do
 ip link add w$i netns r$i type veth peer name p$i netns inet; $N inet ip link set p$i master br0; $N inet ip link set p$i up
 $N r$i ip addr add 203.0.113.2$i/24 dev w$i; $N r$i ip link set w$i up
 ip link add l$i netns r$i type veth peer name e$i netns c$i; $N r$i ip addr add 10.$i.0.1/24 dev l$i; $N r$i ip link set l$i up
 $N c$i ip addr add 10.$i.0.2/24 dev e$i; $N c$i ip link set e$i up; $N c$i ip route add default via 10.$i.0.1
 $N r$i sysctl -qw net.ipv4.ip_forward=1
done
