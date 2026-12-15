# web

## 1.1.0 (15 Dec 2026)

A design pass on light levels only: the same world, story, clock, camera, sound, options and presets (names and times unchanged). Nothing was added to the scene. In 1.0.0 the machines were black boxes on a black floor (the first cube's faces 5 to 12 of 255) and the fibres were hard to see in the first ten seconds.

- The machines: the room light on a case is 0.16 against 0.030 (ambient 0.30 against 0.22), so the top, the front and the shaded side are three different greys (about 50, 30 and 22 of 255 on the first cube at 1 s; 12, 5 and 6 in 1.0.0) and the case reads as a box. The edge highlight is 0.16 against 0.05, never thinner than about a pixel, and it stays until a case is a few pixels wide (in 1.0.0 it faded out from about 10 m). The rim term is 0.05 against 0.02; the light the pages shed on a case's top is 0.07 against 0.05. The cube's ribs, the seams and the status lights are as they were. The cases are still the darkest things lit: the paper (about 115 of 255) is more than twice as bright as a case's top.
- The fibres on the floor are drawn at 0.38 while the camera is near (to 14 m), easing to 0.24 at the end point (0.20 throughout in 1.0.0), in a colour a touch bluer ((0.42, 0.57, 0.80), was (0.42, 0.56, 0.78)): few and far apart at the start, they have to carry "the network is already there"; at the end the threads above them are the picture.
- Left alone: the pages and their links, the request and the page's copy, the threads and their glints, the floor light round a machine, the layout, every time in the story, the camera's move and sway, the click sound. The `web` frame differs from 1.0.0 only in the cases under the pages and the slightly brighter fibres.
- Frame time, median of the 30 frames before each preset (`visuals shot web --probe`, 1600×900), 1.0.0 → 1.1.0. llvmpipe: page 4.1 → 4.1 ms, click 4.3 → 4.2, server 4.5 → 4.5, back 4.4 → 4.4, busy 4.2 → 4.3, web 5.7 → 5.8. d3d12 (RTX 5080): page 1.5 → 1, click 1.4 → 1, server 1.4 → 1, back 1.4 → 0.9, busy 1.3 → 0.9, web 1.3 → 1 (the d3d12 numbers move with what else the machine is doing; nothing was made cheaper). Draw calls 6 and instances 3235, as before.

## 1.0.0 (15 Dec 2026)

- Into the library: `components/scenes/web.js` of outreach_talks at f20af9e (talk/smarttech; first in bf27746), the scene of Smart technologies from CERN (World of Particles, 10 Dec 2026). The module is the talk's file, byte for byte. It imports `../kit/sound.js`, the talk's `components/kit/sound.js` (in the package as `kit/sound.js`, byte for byte).
- `createWebScene(canvas, container, opts)` → `{ setPaused, restart, dispose }`; a talk imports it as `slidev-addon-visuals/web`. Nothing is registered with the stage.
- Presets: `page` 1 s, `click` 3 s, `server` 6.5 s, `back` 9 s, `busy` 20 s, `web` 34 s. Goldens at 1600×900 on d3d12, from the core's own loop on the harness's clock (`lib/core/`, seed 1, 60 frames a second).
