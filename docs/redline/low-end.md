# Low-end machines

Branch `redline/light`, from `redline/night`. Clif's 4 GB laptop could not finish a race.
Physics, rooms and `edition` are unchanged, so it races with rc3. Medium, High and Ultra keep the same picture.

Causes, all reproduced:

1. The governor ignored frames slower than 0.2 s and needed 50 frames per step, so slow machines were never helped in time.
2. A 4 GB Intel laptop started on Medium. Low still ran full physically based shading.
3. Building the next stretch of road stopped the game for about 120 ms (processor slowed 4x), about once a second.

Changes: Auto times real frames behind the loading screen and picks a level before the race; Low uses simple light with
baked noise; a hidden lowest level (`least`, shown as Low) sits below it; the governor judges after about a second when
slow and changes level at once; road is built in slices.

Measured at 1366x650 on two processor cores with no graphics chip (SwiftShader):

| | Before | After |
| --- | --- | --- |
| One frame, five cars, level a 4 GB Intel laptop gets | 2,956 ms (Medium) | 93 ms (lowest) |
| Whole race, own choice of level | 2 to 3 fps | 12 fps for the first 6 s, then 17 to 22 |
| Longest road-building pauses, slowed 4x, Medium / lowest | 102 to 154 ms / none existed | 44 to 70 / 21 to 51 ms |

`pace.test.mjs` now has two slow-laptop cases. Not known: speed on the real laptop.
