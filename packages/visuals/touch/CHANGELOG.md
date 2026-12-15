# touch

## 1.1.0 (15 Dec 2026)

A design pass on how the subject reads; the parts on screen, the physics, the fingers' story, the camera move and the presets' times are as in 1.0.0. Nothing was added to the scene; the field lines, the electrodes' glow and the computed points are untouched.

- The fingertip reads as a finger: a lighter skin tone under the scene's cool light with more fill from the camera's side, the light from beyond it along both outlines, and more of the field's blue on what faces the glass. In 1.0.0 it was a dark brown shape with little form.
- The nail has a nail's outline: round at the cuticle and at its free edge (a rounded box in the angle around the finger and its length, in place of two straight cuts), the skin a little darker where it folds around the nail's sides and cuticle, a lighter free edge and a soft gloss from the camera's side. The same shading draws the finger's image in the glass.
- The glass reads as a thicker sheet: its green edge faces, the far edges seen through the top and the arris where the top meets them are about half again as bright.
- The border traces and bond pads are a little lighter (the reflection 1.5 to 1.7, the base about half again), so they hold at the size they have when the whole panel is in view.
- Frame time, the worst preset's median (`visuals shot touch --probe`, 1600x900): llvmpipe 19.8 ms to 19.9 ms (p95 at most 21.6 ms), d3d12 1.3 ms to 1.0 ms. Draw calls 9, instances 3127, as before.
- Every shader is built when the scene is made (`renderer.compile`), the finger's too; in 1.0.0 it was first built on the frame the finger first showed. Two terms of the finger's shading are kept inside their range (the view angle's cosine, and the angle round the finger on its very axis), so no pixel can come out undefined on a stricter GPU.

## 1.0.0 (15 Dec 2026)

- Into the library: `components/scenes/touch.js` of outreach_talks at f20af9e (talk/smarttech; first in bf27746), the scene of Smart technologies from CERN (World of Particles, 10 Dec 2026). The module is the talk's file, byte for byte. It imports `../kit/sound.js`, the talk's `components/kit/sound.js` (in the package as `kit/sound.js`, byte for byte).
- `createTouchScene(canvas, container, opts)` → `{ setPaused, restart, dispose }`; a talk imports it as `slidev-addon-visuals/touch`. Nothing is registered with the stage.
- Presets: `field` 2 s, `touch` 9.5 s, `slide` 14 s, `two-fingers` 21 s, `panel` 30 s, `steady` 36 s. Goldens at 1600×900 on d3d12, from the core's own loop on the harness's clock (`lib/core/`, seed 1, 60 frames a second).
