# REDLINE release candidate 3 (frozen)

Status on 24 December 2026: frozen for physical-device testing and the closed beta. Not for a public release.
No phone has run it yet. Only a fault found by a real player or a real phone should change it.

- Game build `a8488e9a`, branch `redline/rc3`. Test build: branch `redline/preview`
- Rollback: `redline/rc2` (`9c998bd`), then `redline/rc1` (`31c2fec`)
- `edition` is now 2, so candidate 3 does not race candidates 1 and 2. Everyone needs the same link.
- Physics, graphics, sound, tracks and tuning files are identical to candidate 2.

## Fixed, each reproduced on candidate 2 first (`qa/joining.py`)

| Fault | Candidate 2 | Candidate 3 |
| --- | --- | --- |
| Start, results, roster or refusal sent while over 36 KB is queued | Dropped: guest gets positions but no race | Always queued, arrives once, in order |
| Host and guest on different physics | Accepted, only shown in diagnostics | Refused by both sides with a reason |
| Eight joins that never connect | Room silently shut to everyone after | Each place is freed; a healthy friend gets in |
| Matchmaking drops for a moment during a join | Join fails every time (6 of 6) | Introduced again, joins (6 of 6) |
| Matchmaking down for 5 s | 30 reconnects, 30 notices | 3 reconnects, 1 notice |
| Pad overlaps Drift under 356 px | 3 px or more | 8 px gap, buttons 68 px. Wider phones unchanged |

Pings, steering and positions may still be skipped on a full line, because the next one replaces them.

Joining now says what went wrong and what to do, says after 6 s that it is still trying, and turns Join into
Retry. Each try is a fresh connection; three fast taps join once. A version clash offers no Retry.

The physics code came out as `TAB6JC` in Chrome's engine, Firefox 162 and WebKitGTK 2.52, and stayed the same with
random errors up to 1 part in 10 million in every maths function, so rounding should not split iPhone and Android.
It covers one scripted drive on one track. `release.test.mjs` therefore also refuses any change to `physics.mjs`
that comes without a new `edition`.

## The room that did not fill once (1 of 350, candidate 2)

Not reproduced: 1,040 more rooms filled, 770 of them on candidate 2, on an overloaded machine; none failed. In
the last 250 the slowest took 1.1 s. A stalled phone and the speeded-up test clock were tried as causes and ruled
out. The two joining faults above are possible causes, not proven ones. `rooms.py races` now records who saw what if it happens again.

## Run on candidate 3

joining 17/17, pair 15/15, rooms basic 10/10, hostile 11/11, net 5/5, 50 races 1/1, play 18/18, device 20/20,
screens 6/6 (14 sizes, 320 px up), audio 13/13, release and physics checks, site build. The suites other than
joining and hostile ran before the button label changed from "Try again" to "Retry".
Not repeated: endurance, full races in Firefox and WebKit, the two-network lab (`net.sh`).

## Not known

Whether the free PeerJS relay answers today; anything about real phones: speed, heat, battery, sound, Safari.
