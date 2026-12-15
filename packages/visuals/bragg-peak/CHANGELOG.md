# bragg-peak

## 1.1.0 (15 Dec 2026)

A small change; nothing is added to the scene.

- The tumour is a lump with an edge, not a soft ball. It is now taken front to back along each ray, so it has a surface: its outline is tighter (the density falls from full to nothing over 0.38 of its radius, was 0.65), and it is lit from above and the left like the block, darker where it turns away. It is about as bright as it was. Why: in `dose` the protons' peak covered the soft tumour entirely; now the tumour's far side shows past the peak, so the picture says the peak stands in the tumour and nothing lies beyond it. In the X-ray lane the tumour keeps a clear outline inside the beam.
- The block's edges are nearly twice as bright (0.36 near, 0.13 far; were 0.20 and 0.07), the reflection on its top face a little stronger and its haze a little lighter (by about a tenth), so the block reads as a block from the first frame.
- The two depth-dose curves, the beams, the dose's colours, the camera move, the options and the presets are as in 1.0.0. The left edge of the frame is as dark as it was (the deck's two words stand there).
- Probe, median ms a frame at 1600×900, 1.0.0 → 1.1.0. llvmpipe: `block` 5.5 → 5.3, `beams` 6.1 → 6.5, `building` 7.8 → 7.6, `dose` 9.6 → 9.3. d3d12: 1.6 → 1.6, 1.5 → 1.4, 1.5 → 1.4, 1.6 → 1.4. The differences are within what the shared machine gives from run to run; the tumour costs the same eight steps a ray as before. Draw calls (2) and instances (941) as before.

## 1.0.0 (15 Dec 2026)

- Into the library: `components/scenes/bragg-peak.js` of outreach_talks at f20af9e (talk/smarttech; first in 136d455), the scene of Smart technologies from CERN (World of Particles, 10 Dec 2026). The module is the talk's file, byte for byte.
- `createBraggScene(canvas, container, opts)` → `{ setPaused, restart, dispose }`; a talk imports it as `slidev-addon-visuals/bragg-peak`. Nothing is registered with the stage.
- Presets: `block` 0.5 s, `beams` 4 s, `building` 12 s, `dose` 28 s. Goldens at 1600×900 on d3d12, from the core's own loop on the harness's clock (`lib/core/`, seed 1, 60 frames a second).
