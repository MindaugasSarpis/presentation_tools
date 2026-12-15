# spectral-xray

## 1.1.0 (15 Dec 2026)

A design pass on how the subject reads; the parts on screen, the physics (the attenuation table, the counts, the three steps), the camera move and the presets' times are as in 1.0.0. Nothing was added to the scene.

- The X-ray tube reads as polished steel at the start: a lighter base, a broad sheen, and the reflection of a tall soft light as a band down the housing and the port. In 1.0.0 it was a near-black shape at the left edge.
- The two bones are a cooler, lighter white and darken towards their outlines, so they read as round; in 1.0.0 they were two flat grey bars. The contrast-agent vessel is a little lighter and shaded the same way; the soft-tissue sleeve's rim is stronger.
- The sensor has an outline before the first photon: the edge of its face catches the light and its side walls are a dark grey instead of near black. The pixel pads reflect a little more of the soft light while the camera is to the side (the broad lobe 0.12 to 0.26); facing the detector the pads stay as dark as before, so the three pictures keep their contrast.
- Each drawn photon is a wider streak with a bright head and a soft halo around it (half-width 2.1 to 4.8 px at 1080 lines); the colours by energy band, their timing and the number of photons are unchanged.
- The readout chip, the carrier board and the wire bonds are as in 1.0.0 (a first draft lit them more; taken out: the owner, 15 Dec, no scenery around the subject).
- Frame time, the worst preset's median (`visuals shot spectral-xray --probe`, 1600x900): llvmpipe 9.1 ms to 9.1 ms, d3d12 1.8 ms to 1.4 ms. Draw calls 15, instances 877, as before.

## 1.0.0 (15 Dec 2026)

- Into the library: `components/scenes/spectral-xray.js` of outreach_talks at f20af9e (talk/smarttech; first in bf27746), the scene of Smart technologies from CERN (World of Particles, 10 Dec 2026). The module is the talk's file, byte for byte.
- `createSpectralXrayScene(canvas, container, opts)` → `{ setPaused, restart, dispose }`; a talk imports it as `slidev-addon-visuals/spectral-xray`. Nothing is registered with the stage.
- Presets: `setup` 0.3 s, `shadow` 9 s, `energies` 17 s, `materials` 28 s. Goldens at 1600×900 on d3d12, from the core's own loop on the harness's clock (`lib/core/`, seed 1, 60 frames a second).
