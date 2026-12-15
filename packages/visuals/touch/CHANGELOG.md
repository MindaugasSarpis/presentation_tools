# touch

## 1.0.0 (15 Dec 2026)

- Into the library: `components/scenes/touch.js` of outreach_talks at f20af9e (talk/smarttech; first in bf27746), the scene of Smart technologies from CERN (World of Particles, 10 Dec 2026). The module is the talk's file, byte for byte. It imports `../kit/sound.js`, the talk's `components/kit/sound.js` (in the package as `kit/sound.js`, byte for byte).
- `createTouchScene(canvas, container, opts)` → `{ setPaused, restart, dispose }`; a talk imports it as `slidev-addon-visuals/touch`. Nothing is registered with the stage.
- Presets: `field` 2 s, `touch` 9.5 s, `slide` 14 s, `two-fingers` 21 s, `panel` 30 s, `steady` 36 s. Goldens at 1600×900 on d3d12, from the core's own loop on the harness's clock (`lib/core/`, seed 1, 60 frames a second).
