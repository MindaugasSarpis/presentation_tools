# dipole

## 1.1.0 (15 Dec 2026)

A design pass on the look. The physics, the machine's numbers, the field's tracing, the bunches, the camera's one move, the story's timing and the six presets (names, times, what they show) are 1.0.0's; a talk changes nothing.

- **The cut face reads from the back of a hall.** In 1.0.0 every steel on the face was near black (a diffuse tone of 0.02 to 0.045), so only the copper showed. Each part now has its own tone: the yoke's iron the darkest (0.12), the cold mass's shell (0.18), the collars (0.23), the heat exchanger tube (0.26), the beam pipes (0.42); the thermal shield (0.21) and the vacuum vessel's wall (0.12) stay low. The cable's copper is brighter (its diffuse tone ×1.55), so it stays the one warm colour beside the lighter collars.
- **A pool of light on the cold mass.** The lamp in front of the cut is treated as close: full light on the apertures, about 75 % at the yoke's edge and 55 % at the vessel's rim. The shield and the vessel's rim stay in half shade, and with them the top right corner, where the deck's number stands.
- The ground face's mottle is a third of what it was (0.10, was 0.30): on the lighter steels it read as stains.
- **Field lines** a third wider (sigma 1.2 px at 1080p, was 0.9) and, in the iron, 0.55 of their brightness in the bore (was 0.40), so they hold against the lighter yoke.
- **The painted tubes have form.** 1.0.0's tube was lit on its top edge and black below. Added: the reflection of a line of strip lights overhead along the beam (as a tunnel has), one long streak down each tube; more of the lamp beyond (0.55, was 0.25) on the side that faces the camera; light given back by the floor (0.15 to 0.24 of the paint), so the underside is in shade, not black; a faint cool edge against the dark. No part is added to the magnet.
- **The joins** between magnets: the bare steel sleeves are lighter (a diffuse tone of 0.06, was 0.03) and take the strip lights as a broad sheen.
- **Far away the line is a chain of magnets.** A tube thinner than a few pixels is drawn 4 px in radius at 1080p (was 2.6), as one soft band (the mean of its lit and shaded side, fading to its edges), and each join as a dip in the band 2.4 px long (1.0.0 blended the joins away), so the arc reads as 15 m pieces. The far end of the arc is dimmer (to half) for depth. The two beams stand 2.1 px either side of the axis (was 1.9), sigma 0.6 px (was 0.55).
- **The two beams show through the steel sooner** in the pull-back: from 60 m, full by 300 m (was 110 m and 420 m).
- Reproducibility on a GPU: the far band and its joins are smooth functions of the pixel's own place, with no edge of geometry between two colours. Earlier drafts of this pass drew the far joins as stretched sleeves, and a narrow white glint on the steel; pairs of d3d12 runs of them differed on single pixels by up to 28 levels in `arc` and 20 in `neighbours` (the check allows 24), so both were replaced. `visuals check dipole --gl d3d12` on this module: `neighbours` 13 pixels apart by at most 1 level, `arc` 265 pixels by at most 12, the other four frames the same pixels.
- Nothing is drawn that 1.0.0 did not draw: no tunnel, floor or other surroundings. The strip lights and the floor's light are terms of the tubes' shading only.
- Frame times, the median of the 30 frames before each preset (`visuals shot dipole --probe`, 1600x900, 15 Dec 2026), 1.0.0 → 1.1.0. On llvmpipe: `cut` 16.1 → 16.1 ms, `field` 15.7 → 15.4, `bunches` 15 → 14.9, `tube` 13.7 → 14.2, `neighbours` 9.4 → 9.7, `arc` 11.3 → 12; the worst preset 16.1 → 16.1 ms. On d3d12 (RTX 5080): 1, 1, 0.9, 0.9, 0.9, 1 → 1, 1, 0.9, 0.9, 1, 1 ms. Draw calls (9 at most) and instances (2470) are unchanged; nothing is made or updated in the loop.
- Goldens: the six presets at 1600×900 on d3d12, shot by this module.

## 1.0.0 (15 Dec 2026)

- Into the library: `components/scenes/dipole.js` of outreach_talks at f20af9e (talk/smarttech; first in bf27746), the scene of Smart technologies from CERN (World of Particles, 10 Dec 2026). The module is the talk's file, byte for byte.
- `createDipoleScene(canvas, container, opts)` → `{ setPaused, restart, dispose }`; a talk imports it as `slidev-addon-visuals/dipole`. Nothing is registered with the stage.
- Presets: `cut` 2 s, `field` 4.5 s, `bunches` 6 s, `tube` 16 s, `neighbours` 22 s, `arc` 36 s. Goldens at 1600×900 on d3d12, from the core's own loop on the harness's clock (`lib/core/`, seed 1, 60 frames a second).
