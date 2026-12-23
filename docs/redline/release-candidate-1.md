# REDLINE release candidate 1

Status on 23 December 2026: ready for a closed beta, not for a public release. No phone has run this build.

- Game build `37d1cc07`, branch `redline/rc1`
- Rollback: `redline/refine-verified` (`85229dd`). Live site: `d61ee72`
- Full report with the test matrix, phone checklist, licences and deployment steps:
  https://claude.ai/artifact/7PyK5v3BjzJJRbd6MU3GWA (private to Clif)
- Tester guide: https://claude.ai/artifact/F5jgapySMdCm2KYbgNZqWd

## Run in this phase

| Suite | Result | Command |
| --- | --- | --- |
| Rules, handling, governor, release files | Passed | `npm run test:redline` |
| 100 solo races with hostile input | Passed | `node redline-server/qa/races.mjs 100` |
| Optional server, four connections | Passed | `cd redline-server && node test.mjs` |
| Two full pages, menus, voice | 15 of 15 | `qa/pair.py` |
| Rooms, hostile guests and hosts, 20 dead spots, 50 races | 27 of 27 | `qa/rooms.py` |
| Race flow and frame rates | 18 of 18 | `qa/play.py` |
| Damaged data, no WebGL, lost graphics, slow links, offline | 20 of 20 | `qa/device.py` |
| Update from the live game, roll back, `/ipfs/` paths | 9 of 9 | `qa/prod.py dist <old dist>` |
| Ten screen sizes, keyboard, contrast | 5 of 6: controls overlap on 320 px phones | `qa/screens.py` |
| Sound output | 11 of 13: close blasts clip for a moment | `qa/audio.py` |
| 59 minutes, 66 races | No growth after warm-up | `qa/endurance.py` |
| Firefox 162, WebKitGTK 2.52 | Loads and races | `qa/engines.py` |

All of it ran on Linux without a graphics card.

## Needs a real phone before release

iPhone Safari, an ordinary Android phone, two phones on different networks, heat and battery, sound by ear.
