# pet-ring

## 1.0.0 (15 Dec 2026)

- Into the library: `components/scenes/pet-ring.js` of outreach_talks at f20af9e (talk/smarttech; first in 136d455), the scene of Smart technologies from CERN (World of Particles, 10 Dec 2026). The module is the talk's file plus one marked block, the parked Scienced port's capture hook; without it, byte for byte the talk's.
- `createPetScene(canvas, container, opts)` → `{ setPaused, restart, dispose }`; a talk imports it as `slidev-addon-visuals/pet-ring`. Nothing is registered with the stage.
- Presets: `ring` 1 s, `positron` 2.2 s, `photons` 3.1 s, `line` 4 s, `first-lines` 18 s, `many-lines` 23.5 s, `building` 28 s, `image` 36 s. Goldens at 1600×900 on d3d12, from the core's own loop on the harness's clock (`lib/core/`, seed 1, 60 frames a second).
