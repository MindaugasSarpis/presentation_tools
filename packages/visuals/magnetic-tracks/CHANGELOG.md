# magnetic-tracks

## 1.1.0 (15 Dec 2026)

Nothing is added to the scene; the parts it had are easier to see.

- The field's crosses on the back wall are twice as bright (0.34 of their blue, was 0.17) and a little larger (arms 1.25 mm, lines 0.15 mm; were 1.05 and 0.11). Why: in the last view they could hardly be seen, and they are what says the field points into the picture.
- The lead plate is a lighter grey (albedo 0.40, was 0.285) with more of the chamber's light on its unlit faces and a stronger sheen along its rolling streaks: it reads as a metal sheet in the close views and as a clear bar across the chamber in the last one.
- The glass: the inside of the cylinder and its two rims take more of the lamp (about 2.5 times), most where the lamp shines in on the left, so the chamber's outline stands off the black.
- The black back wall gives back a little of the lamp's light (about 0.02, more on the lamp's side) instead of almost none, with a dither against banding.
- A track's droplets are drawn up to 1.3 times larger when the camera is far (from 18 cm away, in full from 28 cm); nearer than 18 cm, in `chamber`, `pair` and `spirals`, they are 1.0.0's size. In the last view Anderson's track is a firmer white line.
- Same tracks, times, camera move, options and presets as 1.0.0.
- Probe, median ms a frame at 1600×900, 1.0.0 → 1.1.0. llvmpipe: `chamber` 4.6 → 4.9, `pair` 4.8 → 5.0, `spirals` 5.1 → 5.3, `momentum` 5.7 → 5.8, `anderson` 4.3 → 4.4, `photograph` 4.4 → 4.5. d3d12: 1.4 → 1.0, 1.3 → 0.9, 1.2 → 0.9, 1.0 → 0.9, 1.2 → 0.9, 1.1 → 0.9 (not a gain in the code: the shaders do no less work than before, and the 1.0.0 figures were taken at another time on a shared machine). Draw calls (7) as before.

## 1.0.0 (15 Dec 2026)

- Into the library: `components/scenes/magnetic-tracks.js` of outreach_talks at f20af9e (talk/smarttech; first in bf27746), the scene of Smart technologies from CERN (World of Particles, 10 Dec 2026). The module is the talk's file, byte for byte.
- `createMagneticTracksScene(canvas, container, opts)` → `{ setPaused, restart, dispose }`; a talk imports it as `slidev-addon-visuals/magnetic-tracks`. Nothing is registered with the stage.
- Presets: `chamber` 0.8 s, `pair` 2.5 s, `spirals` 5 s, `momentum` 18 s, `anderson` 30 s, `photograph` 36 s. Goldens at 1600×900 on d3d12, from the core's own loop on the harness's clock (`lib/core/`, seed 1, 60 frames a second).
