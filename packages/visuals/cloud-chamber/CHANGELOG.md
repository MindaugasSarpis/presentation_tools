# cloud-chamber

## 1.1.0 (15 Dec 2026)

- A track seen from afar is brighter and more of a line. Once a droplet is too small to be drawn as a ball it is a dot: that dot now has 0.9 of its strength (was 0.62), is up to 15 % larger, and has a wider soft glow under it (0.17, was 0.10). Why: in the wide frames (`alpha` 22 s, `chamber` 34 s) the tracks were thin grey dotted lines, hard to see from the back of a hall. Close up nothing changes: `ionisation`, `droplets` and `track` are the same pixels as 1.0.0, `vapour` but for 7 pixels of the GPU's rounding (one level).
- The mist over the plate has no seams. Its noise took a sine hash, which rounds differently from one cell to the next on the GPU, so the cells' edges showed as faint straight seams; the hash now takes whole numbers. The mist is as faint as it was.
- No frame waits for a shader in the middle of the story. The plate and the drizzle are first drawn at 16 s; every part is now drawn once into one pixel at creation. On llvmpipe the 30 frames before 16 s have a p95 of 7.4 ms; an intermediate build of this pass without that step had 79.6 ms there (1.0.0 itself was not probed for it).
- Same tracks as 1.0.0: nothing draws more or fewer random numbers, so every track is where it was. Same options, presets and times.
- Probe, median ms a frame at 1600×900, 1.0.0 → 1.1.0. llvmpipe: `vapour` 4.4 → 4.5, `ionisation` 4.3 → 4.5, `droplets` 4.5 → 4.6, `track` 5.2 → 5.2, `alpha` 6.3 → 6.9, `chamber` 7.5 → 8.0. d3d12: 0.9 → 0.9, 0.9 → 0.9, 0.8 → 0.9, 0.9 → 0.9, 0.8 → 0.8, 0.9 → 0.9. Draw calls (6) and instances (16 396) as before.

## 1.0.0 (15 Dec 2026)

- Into the library: `components/scenes/cloud-chamber.js` of outreach_talks at f20af9e (talk/smarttech; first in bf27746), the scene of Smart technologies from CERN (World of Particles, 10 Dec 2026). The module is the talk's file, byte for byte.
- `createCloudChamberScene(canvas, container, opts)` → `{ setPaused, restart, dispose }`; a talk imports it as `slidev-addon-visuals/cloud-chamber`. Nothing is registered with the stage.
- Presets: `vapour` 2 s, `ionisation` 4 s, `droplets` 8 s, `track` 16 s, `alpha` 22 s, `chamber` 34 s. Goldens at 1600×900 on d3d12, from the core's own loop on the harness's clock (`lib/core/`, seed 1, 60 frames a second).
