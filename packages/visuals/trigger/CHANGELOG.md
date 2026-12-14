# trigger

## 1.0.0 (15 Dec 2026)

- Into the library: `components/scenes/trigger.js` of outreach_talks at f20af9e (talk/smarttech; first in bf27746), the scene of Smart technologies from CERN (World of Particles, 10 Dec 2026). The module is the talk's file, byte for byte. It imports `../kit/sound.js`, the talk's `components/kit/sound.js` (in the package as `kit/sound.js`, byte for byte).
- `createTriggerScene(canvas, container, opts)` → `{ setPaused, restart, dispose }`; a talk imports it as `slidev-addon-visuals/trigger`. Nothing is registered with the stage.
- Presets: `crossing` 1 s, `tracks` 1.5 s, `rate` 9.5 s, `filter` 14 s, `kept` 18.5 s, `store` 28 s. Goldens at 1600×900 on d3d12, from the core's own loop on the harness's clock (`lib/core/`, seed 1, 60 frames a second).
