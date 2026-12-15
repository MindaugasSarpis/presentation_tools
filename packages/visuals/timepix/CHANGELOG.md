# timepix

## 1.1.0 (15 Dec 2026)

A design pass on how the subject reads; the parts on screen, the physics, the hits, their order and the presets' times are as in 1.0.0. Nothing was added around the chip: the readout chip, the board, the bond pads and the wires are drawn as in 1.0.0.

- The last frame shows the matrix larger: the camera ends 70 degrees above the chip instead of 80 and a little closer (`EL1` 80 to 70 degrees, `D1` 38 to 35 mm, the target 0.35 mm towards the bond side), so on a 1600 px frame the sensor goes from about 650 px wide to about 740 px at its near edge (about 655 px at the far edge) and its thickness shows; the whole assembly still fits and the two number corners (top left, bottom right) stay clear. The move's timing (28 s) and easing are unchanged. The move heads for 1.0.0's end point until three quarters of the way (17 s) and eases over to the new one in the last quarter, so every frame before 17 s is seen from where 1.0.0 saw it and differs only by the streaks and the sensor's outline, and the random hits land where 1.0.0's did until then; the presets `pixels` to `many` keep 1.0.0's camera, `matrix` has the new one.
- The sensor has an outline: its diced top edge catches the light, and its side walls are a dark grey instead of near black.
- The particle streaks read from a distance while the camera is close: about twice as wide (a core with a soft halo), the head brightest. As the camera pulls away they go back to about the 1.0.0 width and half the brightness, because from above a streak lies across the frame of hits like a track.
- Tried and taken out again before this version was fixed: the readout chip's periphery drawn in blocks, traces on the carrier board and lighter wire bonds (the owner, 15 Dec: no scenery around the subject), and a second lobe of the overhead light as a sheen on the sensor (it did not show).
- The Scienced port recipe (`scienced-port.js`) is untouched and still finds the same five objects; its streak fade copies the 1.0.0 shader.
- Frame time, the worst preset's median (`visuals shot timepix --probe`, 1600x900): llvmpipe 13.8 ms to 13.7 ms (p95 at most 16.2 ms), d3d12 1.7 ms to 1.3 ms. Draw calls 6, instances 256, as before.

## 1.0.0 (15 Dec 2026)

- Into the library: `components/scenes/timepix.js` of outreach_talks at f20af9e (talk/smarttech; first in a1de412), the scene of Smart technologies from CERN (World of Particles, 10 Dec 2026). The module is the talk's file plus one marked block, the parked Scienced port's capture hook; without it, byte for byte the talk's. It imports `../kit/sound.js`, the talk's `components/kit/sound.js` (in the package as `kit/sound.js`, byte for byte).
- `createTimepixScene(canvas, container, opts)` → `{ setPaused, restart, dispose }`; a talk imports it as `slidev-addon-visuals/timepix`. Nothing is registered with the stage.
- Presets: `pixels` 0.5 s, `gamma` 1.3 s, `electron` 2.9 s, `muon` 5.1 s, `alpha` 7 s, `many` 15 s, `matrix` 30 s. Goldens at 1600×900 on d3d12, from the core's own loop on the harness's clock (`lib/core/`, seed 1, 60 frames a second).
