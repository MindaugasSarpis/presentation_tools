# timepix

## 1.0.0 (15 Dec 2026)

- Into the library: `components/scenes/timepix.js` of outreach_talks at f20af9e (talk/smarttech; first in a1de412), the scene of Smart technologies from CERN (World of Particles, 10 Dec 2026). The module is the talk's file plus one marked block, the parked Scienced port's capture hook; without it, byte for byte the talk's. It imports `../kit/sound.js`, the talk's `components/kit/sound.js` (in the package as `kit/sound.js`, byte for byte).
- `createTimepixScene(canvas, container, opts)` → `{ setPaused, restart, dispose }`; a talk imports it as `slidev-addon-visuals/timepix`. Nothing is registered with the stage.
- Presets: `pixels` 0.5 s, `gamma` 1.3 s, `electron` 2.9 s, `muon` 5.1 s, `alpha` 7 s, `many` 15 s, `matrix` 30 s. Goldens at 1600×900 on d3d12, from the core's own loop on the harness's clock (`lib/core/`, seed 1, 60 frames a second).
