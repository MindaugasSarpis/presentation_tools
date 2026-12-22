# The Timepix explainer: as built (15 Dec 2026)

> Since 1.0.1 (16 Dec 2026) the unit is a scene spec: `scene.yaml` (the draft, the steps, the words) and `world.mjs`
> (build.mjs's module, cut, pixel, tracks and frame, moved). `build.mjs`, `text.mjs` and `draft/make_draft.py` below are
> 1.0.0's, in git history; the bytes are the same (CHANGELOG.md). Build: `node bin/visuals.mjs check timepix-chip`.

The owner, 14 Dec 2026: "I want pet scan, timepix, bubble chamber (extended and with text) pushed to scienced
as v1"; on PET: "I like that schematic very high fidelity pet scan explainer. Should definitely live in
scienced as a 'zoom in'". Timepix follows PET's pattern (`../pet-scanner/PLAN.md`). It was built and checked
here and held back until the owner's word; on 22 Dec 2026 it was published as version 1, from 1.1.0
(https://scienced.org/@mindaugas/explainers/timepix-chip).

## One world, two models

- `draft/` (the 14-step Scienced draft of 14 Dec, trimmed to 63 parts) is compiled by Scienced's own
  compiler: the pulse graph, the five chips of the family, the capsule, LHCb's pixel modules.
- The module is the World of Particles core `timepix` (1.0.0), whose sizes and particles
  `lib/timepix.mjs` keeps: the sensor (14.9 mm, 300 µm) with its 256 × 256 matrix of 55 µm pixels and its
  guard ring, the readout chip (14.3 × 16.5 mm) with its periphery and 110 wire bonds, the carrier board.
  `build.mjs` writes it as glTF at 125 times life size (1 mm → 0.125 m).

## The zoom

Scienced's camera has a 1 cm near plane and eases between steps in 1.4 s; its fog starts at 1.3 times the
camera's distance. At 125 times life size a pixel is 6.9 mm and the sensor 37.5 mm thick, so the closest
camera (6.6 cm from the bump bonds) stays above the near plane. Each step is 1.2 to 2.2 times closer than
the one before, but for the dive from the lifted sensor to the pixels (11 times):

| step | camera distance | what fills the frame |
|---|---|---|
| overview | 5.2 m | the module on its board |
| two-layers | 3.3 m | the sensor lifting off the readout chip (`sensor_lifts`) |
| pixels | 0.30 m | the chip's pixels, a bump bond painted on each (the sensor away: `sensor_away`) |
| a-particle-crosses | 0.25 m | the cut: sensor, bumps, chip; seven by three clear pixels |
| charge-drifts | 0.115 m | holes down to the pixels, electrons up to the back |
| bump-bonds | 0.066 m | the charge through three bumps into three readout pixels |

Then a cut to the magnified pixel (`pxcell`, a diagram: bump, amplifier, comparator, threshold, counter)
with the draft's pulse graph behind it (time over threshold, time of arrival), back to the sensor for the
lecture's four kinds of track one by one (`tracks`, 0.46 m) and a whole frame filling (`a-frame`), and the
draft's family, capsule and LHCb modules.

## Decisions

- **The cut** is the whole strip beyond pixel column 216 (the node `slice`: chip, sensor, their bonds),
  hidden from `a-particle-crosses` to `bump-bonds`. It leaves the 95 wire bonds left of it in place.
- **One clip for the crossing.** Scienced leaves a clip that is already playing where it is when the next
  step plays it too, and starts only the new ones. So the particle, the charge and the signal are one clip,
  `crossing` (4.6 s), which the three steps share; each shows its part through its toggle. The particle goes
  on through the chip: below the sensor its line and its head are drawn on the cut's face.
- **Clear pixels.** Seven by three pixels at the cut are a hollow in the sensor behind a tinted face, with
  each pixel's implant and bump in full; elsewhere along the cut one row of bumps, instanced.
- **Which charge goes where.** Timepix collects electrons or holes, depending on the sensor (facts.md 27).
  The model draws a sensor with p-type pixels in n-type silicon under a reverse bias, the kind facts.md 1
  quotes, so its holes drift to the pixels and its electrons to the back, and the text says "as drawn
  here". The 14 Dec draft's text had the electrons going to the pixels without saying of which sensor.
- **Colour** (Scienced's palette, one meaning each): vermilion the particle, cobalt the charge the pixels
  collect, sky the other charge, amber the signal (a lit pixel, the pulse, the hit data). The lecture
  draws lit pixels blue-white; here they are amber, brighter with more charge, on the same dark sensor.
- **Hits on the sensor's top.** The pixels are on the sensor's underside. The lit pixels are drawn on its
  top, above where they lie, as the lecture draws them; the `tracks` step's text says so.
- **Tracks as meshes, frames as textures.** Close by (`tracks`) each lit pixel is a quad with its own
  colour; the whole matrix (`a-frame`) is three 256 × 256 PNGs with nearest-texel sampling, one per stage
  (26, 84 and 234 particles), switched by `frame_fills`.
- **Textures** are five PNGs deflated by Node's zlib (`../lib/png.mjs`): one sensor pixel (32 px) and one
  readout pixel with its bump (128 px), each tiled 256 × 256 by the mesh's texture coordinates, and the
  three frames. 40 KB together. Their bytes depend on the zlib: `build.mjs` refuses any but the one in
  `visual.json` `bake.tools.node` (as pet-scanner's does for numpy, Pillow and libwebp).
- **Bumps.** Under the lifted sensor every pixel's bump is the chip's texture (65,536 of them at phone
  size cost nothing; a patch of modelled bumps among painted ones showed as a patch). At the cut the bumps
  are modelled: one row along it, and every bump under the clear pixels.
- **The counter follows the pulse.** In `time-over-threshold` the pulse's bead and the clock's bead loop
  in the same 4 s; the draft writes where the bead is above the threshold (`draft.info.json`), and the
  three lit bits count the clock's ticks in that stretch (5) and hold the count.
- **Marks only where they are named.** The three dimension marks (14 mm, 55 µm, 300 µm) are toggles of
  their own, shown in the step that labels them.
- **No credits step**, as PET: nothing third-party is in the model.

## Files

`build.mjs` (the scene, the clips, the cameras, the manifest), `text.mjs` (the words and sources),
`facts.md` (the quotes behind them), `lib/timepix.mjs` (the lecture's sizes and particles),
`draft/make_draft.py`. Shared, in `../lib/scienced/`: `gltf.mjs`, `shapes.mjs`, `journey.mjs` (clips, timed
stills and frame times in Scienced's runtime), `capture.mjs`, `check.sh`. `build/` is made by
`node build.mjs` and is not committed; the same inputs give the same bytes.

```sh
export PATH=~/micromamba/envs/outreach_talks/bin:$PATH
cd packages/visuals
node timepix-chip/build.mjs --out /tmp/tpx                          # explainer.json, scene.glb, stats.json
bash lib/scienced/check.sh /tmp/tpx                                 # Scienced's own publish checks
flock /tmp/slidev-stage-shots.lock node lib/scienced/journey.mjs /tmp/tpx --mode stills --out /tmp/tpx/stills --theme dark
flock /tmp/slidev-stage-shots.lock node lib/scienced/journey.mjs /tmp/tpx --mode bench --gl swiftshader --size 390x844 --out /tmp/tpx/bench
node bin/visuals.mjs check timepix-chip                             # two builds, the same bytes, as pinned
```
