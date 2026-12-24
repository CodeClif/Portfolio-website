# Menu and race button refinement

Branch `redline/refine-ui`, from the frozen `redline/rc3`. Build `0fb4bcd9`. Waits for Clif's approval; rc3 is unchanged.
`physics.mjs`, `rooms.js` and `edition` are identical to rc3, so the two builds can race each other.

- The top-left arrow goes back one step. It used to leave the game from every screen.
- In the air the drift button becomes a flip button. It lights only while a whole turn still fits; its ring fills as
  the car turns. "Hold to flip" shows until the first landed flip. The rule itself (hold drift in the air) is old.
- All panels are one sheet at the bottom (right side when sideways), so the car stays in view.
- Swipe changes track or car. Race starts from the garage. Pause has Restart. Tuning saves as you change it.
- The bright button is always the next step; in a lobby it moves from Share to Start once a friend is in.
- Only the menu camera moved, sideways, to keep the car clear of the panel. Race cameras are unchanged.

Checks: `qa/menus.py` 12/12 (the flip button lit 14 times over three tracks, 14 flips landed), and the full suite.
