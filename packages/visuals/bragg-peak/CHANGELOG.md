# bragg-peak

## 1.0.0 (15 Dec 2026)

- Into the library: `components/scenes/bragg-peak.js` of outreach_talks at f20af9e (talk/smarttech; first in 136d455), the scene of Smart technologies from CERN (World of Particles, 10 Dec 2026). The module is the talk's file, byte for byte.
- `createBraggScene(canvas, container, opts)` → `{ setPaused, restart, dispose }`; a talk imports it as `slidev-addon-visuals/bragg-peak`. Nothing is registered with the stage.
- Presets: `block` 0.5 s, `beams` 4 s, `building` 12 s, `dose` 28 s. Goldens at 1600×900 on d3d12, from the core's own loop on the harness's clock (`lib/core/`, seed 1, 60 frames a second).
