# cloud-chamber

## 1.0.0 (15 Dec 2026)

- Into the library: `components/scenes/cloud-chamber.js` of outreach_talks at f20af9e (talk/smarttech; first in bf27746), the scene of Smart technologies from CERN (World of Particles, 10 Dec 2026). The module is the talk's file, byte for byte.
- `createCloudChamberScene(canvas, container, opts)` → `{ setPaused, restart, dispose }`; a talk imports it as `slidev-addon-visuals/cloud-chamber`. Nothing is registered with the stage.
- Presets: `vapour` 2 s, `ionisation` 4 s, `droplets` 8 s, `track` 16 s, `alpha` 22 s, `chamber` 34 s. Goldens at 1600×900 on d3d12, from the core's own loop on the harness's clock (`lib/core/`, seed 1, 60 frames a second).
