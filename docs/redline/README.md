# REDLINE

Combat racing in armed desert buggies, played in the browser. Race four computer drivers, or up to three
friends with an invite code. There is nothing to install and no account.

- Five cars, each with its own engine, gearbox, weight and grip
- Three tracks: Red Canyon, Black Gold (night) and Dust Devil (sandstorm)
- Nine crates: fire, mines, shield, nitro, tornado, shockwave, storm, ram and mystery
- Drift boosts, slipstream, perfect starts, flips and barrel rolls
- Four cameras, five graphics settings, optional voice chat with friends
- Five setup points to share between engine, tyres and suspension. Nothing is locked and nothing is sold.

## Controls

| Action | Touch | Keyboard | Gamepad |
| --- | --- | --- | --- |
| Steer | Slide a thumb on the pad | A and D, or arrows | Left stick or D-pad |
| Accelerate | Automatic | Automatic | Automatic |
| Boost | Round yellow button | Space, W or Up | Right trigger or A |
| Drift, or brake when going straight | Button with two tyre marks | S or Down | Left trigger or LB |
| Use a crate | Button that appears above boost | F or Enter | X or B |
| Flip in the air | Hold drift; steer for a barrel roll | Hold S | Hold left trigger |
| Camera | Camera button | C | Y |
| Pause (solo) | Pause button | Esc | Start |
| Microphone (friends) | Microphone button | M | Back |

Perfect start: press and hold boost as the countdown shows 1.

## Supported platforms

The game needs WebGL 2 and JavaScript modules. It has raced in Chrome 159 and Firefox 162 on Linux, and in
WebKitGTK 2.52, which shares its engine with Safari but is not Safari. No phone, tablet, Mac or Windows
machine has been tested yet. See `release-candidate-3.md` for exactly what was run.

## Known limits

- Friends connect directly where they can. Otherwise a free shared relay passes the race on. Nobody promises that
  relay stays up. The host must keep the page open; if the host leaves, the race ends.
- A player who loses the connection for about 18 seconds or more is out of that race.
- The host's phone decides the race. Guests cannot cheat it, but a host with a changed copy can.
- The page uses the public PeerJS service to introduce players. Solo play does not need it.

## Files

- `public/race/` the game. `physics.mjs` holds every rule; `redline-server/physics.mjs` must be identical.
- `scripts/redline-stamp.mjs` run after every change in `public/race/`. The site build refuses stale stamps.
- `scripts/redline-preview.sh` builds a stand-alone test copy.
- `redline-server/` optional WebSocket server, not deployed, and the tests. `npm run test:redline` runs the
  quick ones; `redline-server/qa/all.sh` runs the browser ones.

When `physics.mjs` or a multiplayer message changes, raise `edition` in `rooms.js`, so different versions
refuse each other with a message.

## Licence

The game's own code has no open-source licence, so all rights are reserved until one is chosen. Third-party
parts are listed in `public/race/CREDITS.txt` and `public/race/THIRD-PARTY-NOTICES.txt`.
