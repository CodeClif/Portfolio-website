# REDLINE release candidate 2

Status on 24 December 2026: ready for the closed beta, not for a public release. No phone has run it yet.

- Game build `09defe9b`, branch `redline/rc2`. Test build: branch `redline/preview`
- Rollback: `redline/rc1` (`31c2fec`, test build on `redline/preview-rc1`), then `redline/refine-verified` (`85229dd`)
- `edition` stays 1: candidates 1 and 2 can race each other. Candidate 1 has no relay of its own.

## Changed since candidate 1

**Relay.** Candidate 1 replaced PeerJS's connection settings and so lost its relay. Two simulated phones, each
behind its own network (`qa/net.sh`, `qa/nat.sh`), real Chrome, real `rooms.js`, a coturn relay:

| Networks | Candidate 1 | With a working relay | Relay down |
| --- | --- | --- | --- |
| Easy + easy | Direct | Direct | Direct |
| Easy + strict | Fails after 22 s | Relayed | Fails after 22 s |
| Strict + strict | Fails after 22 s | Relayed | Fails after 22 s |
| No UDP + easy | Fails after 22 s | Relayed over TCP | Fails after 22 s |

Candidate 2 lists the public PeerJS relay. Nobody promises that it stays up, and it could not be reached from
the test machine, so whether it answers today is unknown. `check.html` tells each tester.

**Sound.** A wreck beside a blast peaked at 1.4 to 1.5 times full scale for about 6 ms. A ceiling above 0.85
now bends such peaks. Below that the output is the same to within 0.0000003. 30 forced blasts: no clipped sample.

## Checked again

Two pages 15/15, rooms 10/10, hostile 11/11, poor networks 5/5, race flow 18/18, device failures 20/20, sound
13/13, update and rollback 9/9. Screens 5/6: the pad still touches Drift on 320 px phones. The 50-race suite ran
seven times: 349 of 350 rooms. One room did not fill, once, while the machine was busy; it did not repeat.

## Phone performance

Script work per frame with Chrome's processor slowed six times is 6 to 7 ms of the 16.7 available, on Low, Medium
and High. That leaves graphics speed, heat and battery, which only a phone can show.
