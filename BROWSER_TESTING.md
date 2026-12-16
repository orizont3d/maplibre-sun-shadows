# Browser testing

What to check by hand in the demo (`npm run demo`, then open the address it prints). Each release or change adds a section.

## The Sun from one place argument

1. The shadows, the Sun arc and the hour discs stand where they stood before for the same day and time (the shadows point away from the Sun, shortest near solar noon). A wrong order of longitude and latitude would turn them far off.

## US English names; setOptions moves the shadows at once

1. Every public name is now in US English (`center`, `meters`, `color`, ...). The demo opens exactly as before: same place, same view, same colors and controls; the DevTools console shows no errors.
2. The day and time controls, the street and the Sun arc behave as before. `setOptions({ minZoom, beforeId })` is not reachable from the demo; the unit tests cover it.

## 0.1.0: first release

1. The map opens on a synthetic block: ten extruded buildings either side of an east-west street, nine trees (green dots) along its south side. The shadows lie on the ground under the buildings, darker than the street, one even tone where two shadows overlap (no double darkening).
2. Move the time slider from morning to evening: the shadows turn from the west, through the north, to the east, short at midday and long in the evening. The clock under the slider shows the local time.
3. Early morning or late evening (before about 05:30 or after about 21:00 on 21 June): no shadows, and the panel says the Sun is below the horizon or under 2 degrees. No shadow stretches off the map.
4. Change the day to 21 December: at the same hour the shadows are much longer than in June, and the Sun's path (orange arc) is lower; the faint arcs are the two solstices.
5. The "Main street" line gives the share of the street in shade and its meters; it changes with the time. Check one case by eye: when a building's shadow crosses the street, the share goes up.
6. The Sun's path: hour discs with their numbers along the arc, the big disc at the slider's time; the discs face the camera when you rotate and tilt the map. "Show the Sun's path" off hides them all.
7. The Sun's disc: tilt the map until the horizon shows (Ctrl + drag); the small disc stands in the sky where the Sun is, behind the buildings, and is gone at night. "Show the Sun's disc" off hides it.
8. Keyboard only: Tab reaches the day, the slider and the two checkboxes, with a visible focus ring. On the slider, the arrows move 5 minutes, Page Up / Page Down an hour; a screen reader reads the time and the Sun's altitude (aria-valuetext), and the street's share is announced when it changes.
9. The text is readable on the white panel (contrast AA); at 200 % zoom the panel scrolls instead of overflowing.
10. DevTools console: no errors or warnings from the layers.
