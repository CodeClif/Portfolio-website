#!/bin/bash
# Every browser suite, one after the other. Needs Chrome, playwright and the `peer` package (path in PEER).
cd "$(dirname "$0")"; node broker.cjs "${PEER:-peer}" & B=$!; trap 'kill $B' EXIT; sleep 2
for t in "menus.py" "joining.py" "pair.py" "rooms.py basic" "rooms.py hostile" "rooms.py net" "rooms.py races" "play.py" "device.py" "screens.py" "audio.py"; do echo "== $t"; timeout 600 python3 $t 2>&1 | grep "PASS\|FAIL\|INFO\|LOAD\|UNDER\|passed\|Error:" | cut -c1-260; done
