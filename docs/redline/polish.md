# Fair starts, who hit you, finish and a new look

Branch `redline/polish`, from `redline/light`. `edition` is now 3: this build does not race rc3, everyone needs the same link.

- **Start.** Two fixed grid slots always got a scripted perfect start. Places, temper and reactions are now dealt again every solo race.
- **Finish.** The result screen cut back to the start line while that part of the world was still missing, made worse by building
  the road in slices. The world is now built at once after a jump, and results are shown over the cars at the line.
- **Who hit you.** Weapon hits carry the attacker. The driver sees weapon, name and distance, and a red mark over that car for 14 s.
  Wrecking them answers "Payback".
- **Look.** Clouds and far cliffs are worked out once in 3D behind the menu and kept as pictures (all but the lowest level).
  High and Ultra add contact shading from depth. Speed blur is dithered, so it no longer shows copies. Dirt is less orange.

Frame time here against the build before it: Low -6%, Medium +3%, High +18%. Not run on a real phone.
Known: `rooms.py hostile` fails its corrupted-frames check now and then, on the previous build too.
