# Redline refinement, December 2026

Branch `redline/refine`. Rollback point: `9224e7a`, the tip of `redline/combat-v1`.
Not merged. All numbers below were measured on 23 December 2026 with the same script on both versions.

## What was wrong at 23-27 seconds of the recording

| Suspect | Finding |
| --- | --- |
| Physics | Tyres rode 6.3 cm above the drawn road on average. On the verge they sank up to 16 cm, because the dirt bank was drawn but not in the physics. |
| Suspension animation | The body pitched and rolled less than 1 degree over normal road. |
| Steering | The car slid sideways first and the nose followed, which reads as gliding. |
| Camera | It followed the car exactly, so the car never moved in the frame. |
| Shadow | A faint disc tilted with the car, and the sun shadow started away from the tyres. |

## Before and after

| Measure | Before | After |
| --- | --- | --- |
| Average tyre gap on the road | 6.3 cm | 0.2 cm |
| Airtime on the six jumps | 1.7-2.2 s | 1.3-1.6 s |
| Peak roll, full steer at 180 km/h | 6.1 deg | 8.1 deg |
| Braking force from 180 km/h | 2.4 g | 2.1 g |
| 0-100 km/h, Dustfang | 2.2 s | 2.2 s |
| Clean lap, Dustfang, Red Canyon | 53.0 s | 52.6 s |
| Frame cost on Low / Medium / High, identical scenes, software renderer | 461 / 1420 / 1959 ms | 472 / 1508 / 1952 ms |
| Draw calls on Medium | 161 | 163 |
| Textures held after 3 / 6 / 9 races | 45 / 48 / 51 | 45 / 45 / 45 |

The frame costs come from a computer with no graphics card, so they compare versions. They do not
predict a phone's frame rate.

## Changed

- **Physics:** acceleration, braking and cornering forces now act at the road and move the body; softer
  bump and firmer rebound damping with progressive stops; grip depends on wheel load and on packed road,
  loose verge, mud or water; the nose leads and the tyres follow; the car follows its flight path in the
  air; collisions share momentum by weight; heavy damage makes one corner sag and pull slightly.
- **Camera:** sprung height, lag in the frame, wider view with speed, drops back on jumps, stays out of
  cliffs, shivers with real wheel movement.
- **Scenery:** ruts, potholes, rain channels and stones that catch the light; rock colour that varies by
  district; several shapes of butte; shaded distant ranges; shade under cliffs.
- **Weather and damage:** weather eases in and out; a tornado's wind tugs at cars before it arrives; wet
  ground in a storm; scratches, dust, mud and broken tail lamps that last for the race.
- **Effects:** new shield with impact ripples, streaking sparks, new boost flame, coloured light from
  explosions and lightning, smoke that drifts with the wind.
- **Rivals:** five driving styles. They use the player's car limits, and the old catch-up speed is gone.
- **Sound:** suspension knocks, stones, loose-surface and water sounds, tyre slip tied to real slip.
- **Performance:** hidden sky no longer worked out, one texture leak fixed, finest detail off on Low, and a
  steady 30 when a phone cannot hold 60 at the lowest setting.

## Limits

- Not run on a real iPhone or Android phone. Sound was not listened to.
- The car still follows the track: it cannot turn round or leave the road. The bend itself is mostly
  steered for the player, as before.
- Each wheel moves on its own, but the springs and arms in the car model do not animate.
- Bodywork does not bend. Damage is paint, dirt, lamps, sag and thrown parts.
- The shield does not bend the picture behind it. That needs an extra full-screen copy on phones.
- Rocks, trees and signs beside the road are still not solid. The road edge stops the car first.
- Battery use and heat were not measured.
- Without the catch-up speed, a strong driver can now pull well clear of the field.

# Verification pass, 23 December 2026

Rollback point for the version approved from the recording: `redline/refine-approved-look` (`cfe98ee`).

## Body roll

It was exaggerated, and the cause was a fault. The tyres can pull over 3 g, but a car this tall starts
to tip at about 2.1 g, so in quick left-right steering it balanced on two wheels. The force that tips the
body now eases off above 1 g, and an anti-roll bar joins the wheels of each axle. Grip and speed are
untouched.

| Measure | Approved version | Now |
| --- | --- | --- |
| Peak lean in the recording's script, relative to the road | 20.5 deg | 6.4 deg |
| Peak lean on the road, hardest flicks, five cars | 21-22 deg | 5 deg |
| Peak lean climbing the bank beside the road | 24-30 deg | 13-17 deg |
| Time with one side unloaded in those flicks | 71-72% | 28-31% |
| Weight on the front axle under full braking | 98% | 82% |
| Landings: airtime / settled in / bounces | 1.3-1.6 s / 0.5-0.8 s / 0 | 1.3-1.6 s / 0.5-0.7 s / 0 |
| Stop from 108 km/h, road / verge | 22 m / 25 m | 22 m / 26 m |

Grip factors are 1.00 on the road, 0.86 on the verge, 0.82 on mud and 0.74 in a pool. The largest gap
between a loaded wheel and the ground is 1.4 cm. `node redline-server/handling.test.mjs` checks all this.

## Identical server finish times

They were real, and the old test could not have shown a problem. The server had been restarted on the new
file, only the computer drivers' pace changed between the two runs, and that test has no computer drivers.
Finish times also barely depend on the suspension: 14% more gravity moves the winner by 0.01 s. So:

- `fingerprint()` drives a short script and turns the result into a code. The server reports it on
  `/health` and on joining; a browser host sends it with the player list.
- `node redline-server/test.mjs` starts its own server, checks the code, and compares finish times with
  a race worked out from the file on disk. It also runs an altered server that it must reject.

## Graphics governor

The rules moved to `public/race/pace.js` and run against simulated phones in `pace.test.mjs`. These are
models, not phones.

| Simulated phone | Old rules | New rules |
| --- | --- | --- |
| Slightly too slow for High | 56 fps, uneven | 60 fps, High |
| Mid-range | stuck at 30 | 58 fps, High at 60% scale |
| Too slow for High, looks like Low Power Mode | stuck at 30 | 58 fps, Medium |
| Old phone | 28 fps, uneven | 60 fps, Low |
| Busy for 15 s, then free | stays at 80% scale | back to 100% |
| Strong phone in Low Power Mode | steady 30, High | steady 30, High |

## Dust, gravel, vibration, diagnostics

- Dust and stones leave the tyres where they are, only while those tyres press on the ground, and more when
  they slide, brake or run on the verge. Landing dust is soft instead of stringy.
- The shell buzzes with real wheel movement and is still in the air.
- Frame cost Low / Medium / High, software renderer: 454 / 1317 / 1960 ms before, 400 / 1396 / 2035 ms now.
  Draw calls are the same within one. One run each, so differences of a few percent are within the noise.
- Diagnostics: tap the word Settings three times, or press the ` key. Off by default and not downloaded
  until used.

## Test build

Branch `redline/preview` holds only the game, built from this branch. `check.html` there runs a two-player
race without graphics. With a local matchmaking server it finished over a real direct browser link: host and
guest got identical results and the same physics code, with position updates every 48 ms (65 ms at worst 1%).
Two phones on two networks have not been tried.

## Still open

- No real phone has run this. Frame rate, heat, touch feel and sound need one.
- On bumpy road at 126 km/h a wheel is unloaded about 30% of the time. It still follows the ground.
- The WebSocket server is not deployed. Online races use direct connections between browsers.
