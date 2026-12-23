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
