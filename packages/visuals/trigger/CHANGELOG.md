# trigger

## 1.1.0 (15 Dec 2026)

A design pass on how the existing things read: the same story, clock, camera, sounds, options and presets (names and times unchanged), and the same things on screen as 1.0.0 (5 draw calls, 45140 instances). In 1.0.0 the trigger plane was a faint rim on black, the store's lights were small soft dots, and a kept event was a short dash.

- The trigger plane: a 2 px rim line, smooth on both sides (the quad is 6 % larger than the plane and the edge is drawn inside it; 1.0.0's edge was the quad's own, stepped), at 0.34 against 0.085, and the pane's face at 0.05 against 0.026 with a soft glow just inside the edge. Where the stream meets it the glow is 0.26 against 0.20. While the camera is near (the plane fills the right side of the frame, about 10 s to 16 s) the rim is drawn at half its end level.
- The store: its lights are discs with a soft edge and a little glow (a point of about 9 px at the end point; a 6 px gaussian blob before), light blue once stored, white while new.
- A kept event trails 0.32 s of its path behind it as a tail that fades to nothing (one of its seven track instances; it never reaches back before the plane), and its glow is 1.4 times as wide.
- Tracks and packets of single events are 2.1 px wide (of a 1080 px frame), narrowing to 1.25 px as the rate rises (1.25 px throughout in 1.0.0); from about 150 crossings a second the stream is as it was.
- The dust behind the plane is 1.5 times as bright, and each mote is 1.5 times a track's width where it was 1.25 times (about 3 px against 1.6 px while single events show).
- Left alone: the bunches, the flash, the rate curve, the share kept (1 in 400), the first two kept events (18 s, 22 s), the camera's move, every sound and its moment. The `crossing` frame is pixel for pixel 1.0.0's.
- Tried and taken out again before this version was fixed (the owner, 15 Dec: no scenery or parts added round the subject): a lattice of lines on the plane and an outline round the store's rows.
- Frame time, median of the 30 frames before each preset (`visuals shot trigger --probe`, 1600×900), 1.0.0 → 1.1.0. llvmpipe: crossing 6.1 → 6.1 ms, tracks 6 → 6.1, rate 8.3 → 8.2, filter 7.8 → 8, kept 9.1 → 9.2, store 33.2 → 33.1 (a first run, with other jobs on the machine, gave 37.2 for store). d3d12 (RTX 5080): crossing 1.3 → 0.9, tracks 1.3 → 0.9, rate 1.2 → 0.9, filter 1.2 → 0.8, kept 1.3 → 0.9, store 1.3 → 0.9 (the d3d12 numbers move with what else the machine is doing; nothing was made cheaper).
- The deck's two numbers (top left, bottom right): in the clip's 32 s nothing is drawn in the top left 400×300 px of the 1600×900 frame, nor in the bottom right 400×300 px from 26 s on (the store's lowest lights end 5 px above it, as in 1.0.0). While the camera passes the plane (10 s to 16 s) the plane crosses the bottom right corner, as in 1.0.0, and is brighter there than it was: the mean level of that corner peaks at 6.6 of 255 at 13 s (3.2 in 1.0.0), and the rim line through it is about (38, 64, 90) against (12, 20, 28).

## 1.0.0 (15 Dec 2026)

- Into the library: `components/scenes/trigger.js` of outreach_talks at f20af9e (talk/smarttech; first in bf27746), the scene of Smart technologies from CERN (World of Particles, 10 Dec 2026). The module is the talk's file, byte for byte. It imports `../kit/sound.js`, the talk's `components/kit/sound.js` (in the package as `kit/sound.js`, byte for byte).
- `createTriggerScene(canvas, container, opts)` → `{ setPaused, restart, dispose }`; a talk imports it as `slidev-addon-visuals/trigger`. Nothing is registered with the stage.
- Presets: `crossing` 1 s, `tracks` 1.5 s, `rate` 9.5 s, `filter` 14 s, `kept` 18.5 s, `store` 28 s. Goldens at 1600×900 on d3d12, from the core's own loop on the harness's clock (`lib/core/`, seed 1, 60 frames a second).
