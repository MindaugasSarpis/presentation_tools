# magnetic-tracks

## 1.0.0 (15 Dec 2026)

- Into the library: `components/scenes/magnetic-tracks.js` of outreach_talks at f20af9e (talk/smarttech; first in bf27746), the scene of Smart technologies from CERN (World of Particles, 10 Dec 2026). The module is the talk's file, byte for byte.
- `createMagneticTracksScene(canvas, container, opts)` → `{ setPaused, restart, dispose }`; a talk imports it as `slidev-addon-visuals/magnetic-tracks`. Nothing is registered with the stage.
- Presets: `chamber` 0.8 s, `pair` 2.5 s, `spirals` 5 s, `momentum` 18 s, `anderson` 30 s, `photograph` 36 s. Goldens at 1600×900 on d3d12, from the core's own loop on the harness's clock (`lib/core/`, seed 1, 60 frames a second).
