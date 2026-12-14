# spectral-xray

## 1.0.0 (15 Dec 2026)

- Into the library: `components/scenes/spectral-xray.js` of outreach_talks at f20af9e (talk/smarttech; first in bf27746), the scene of Smart technologies from CERN (World of Particles, 10 Dec 2026). The module is the talk's file, byte for byte.
- `createSpectralXrayScene(canvas, container, opts)` → `{ setPaused, restart, dispose }`; a talk imports it as `slidev-addon-visuals/spectral-xray`. Nothing is registered with the stage.
- Presets: `setup` 0.3 s, `shadow` 9 s, `energies` 17 s, `materials` 28 s. Goldens at 1600×900 on d3d12, from the core's own loop on the harness's clock (`lib/core/`, seed 1, 60 frames a second).
