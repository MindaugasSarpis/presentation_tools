# PET as a zoom-in: plan and the Scienced "zoom" proposal

> Since 1.0.1 (16 Dec 2026) the unit is a scene spec: `scene.yaml` (the body draft, the steps, the words) and `world.mjs`
> (build.mjs's ring, story and bakes, moved). `build.mjs`, `text.mjs` and `body/make_draft.py` below are 1.0.0's, in
> git history; the bytes are the same (CHANGELOG.md). Build: `node bin/visuals.mjs check pet-scanner`.

The owner, 14 Dec 2026 (through Home): "I like that schematic very high fidelity pet scan explainer.
Should definitely live in scienced as a 'zoom in' or something". It is the first explainer to go to
Scienced.

## As built (15 Dec 2026)

The plan below was the starting point. What `build.mjs` makes differs in three ways, after the owner's
"that other pet didn't look too bad maybe it could be another scene in the explainer" and the 1.5 MB limit:

- **One world, two models.** `body/` (the earlier Scienced draft, trimmed to 76 parts) is compiled by
  Scienced's own compiler and is the scanner room: housing, bed, patient, tracer, positron inset, CT ring,
  screen, CERN inset. The pet-ring model stands on its cradle in place of the draft's ring of 24 blocks.
- **Scale 1.2195, not 10.** The body scene has its crystals' faces 0.50 m from the axis; the ring is built
  in the lecture's metres under the node `pet`, which carries that scale. The closest camera is 6 cm of
  scene from its subject, above the 1 cm near plane. The millimetre level (the positron's path) is told by
  the body scene's inset, not at true scale.
- **15 steps**, in the order of cause: overview, the-tracer, a-positron (body) → annihilation, the-ring,
  a-module, crystals, photodetector, coincidence, many-lines, reconstruction, time-of-flight (ring) →
  pet-ct, cern-1977, today (body).

Files: `build.mjs` (the scene, the clips, the manifest), `text.mjs` (the words and sources),
`lib/pet-ring.mjs` (the lecture's numbers and events), `lib/bake.py`
(the two textures), `body/make_draft.py`. Shared with the other explainers, in `../lib/scienced/`: `gltf.mjs`
(the glb writer), `shapes.mjs` (the meshes) and `journey.mjs` (clips, timed stills and frame times in
Scienced's runtime). `build/` is made by `node build.mjs` and is not committed; the same inputs give the same bytes.

## Which PET

It is the World of Particles core `pet-ring.js` (outreach_talks `talk/smarttech`,
components/scenes/pet-ring.js; lecture slide `<PetScene>`), the detailed one:
- 6720 crystals in 48 flat modules on an 82 cm bore;
- the two 511 keV photons of each annihilation;
- the lines of response, and the image of a hot spot building from them.

The earlier draft (`../pet-scan/`) is a simpler model of about 160 parts. Both stay in the comparison;
the zoom-in is built on `pet-ring`'s geometry and look.

## The journey (one explainer, one continuous camera path)

Each level is a step with short sourced text (`../pet-scan/facts.md`). The camera dives in level by
level, then turns back out along the photons:

| # | step | what fills the frame | magnification from the previous step |
|---|---|---|---|
| 1 | scanner | the PET/CT scanner, the patient on the bed | — |
| 2 | the-ring | the detector ring from the front: 48 modules round the 82 cm bore | ×2 |
| 3 | a-module | one module: its crystal blocks and the photosensor board behind | ×8 |
| 4 | crystals | a block of crystals (5.8 mm crystals on a 7 mm pitch, 24 mm deep) | ×4 |
| 5 | photodetector | a 511 keV photon stops in a crystal; its scintillation light reaches the photodetector | ×3 |
| 6 | annihilation | inside the patient at the hot spot: a positron travels less than a millimetre, meets an electron; two 511 keV photons leave back to back | (a cut to the body's inside, ×10 from the patient) |
| 7 | back-to-back | the camera pulls back along the two photons to the two crystals they stop in, on opposite sides of the ring | ÷100 |
| 8 | coincidence | both hits within a few nanoseconds; the line of response between the two crystals | ÷1 |
| 9 | many-lines | many lines cross at the hot spot; the image builds | ÷1 |

## How Scienced can express a zoom-in

**(a) Camera moves between steps inside one explainer (works today).**
- Each step's camera is a `cam_<id>` / `look_<id>` pair. The stage eases between steps in 1.4 s.
- Limits:
  - the camera's near plane is 1 cm, so millimetre-scale levels need the model scaled up. The whole
    scene can be built 10× real size, since Scienced's fog and zoom limits are relative to the step's
    camera distance;
  - the ease moves the camera position linearly. A 10× change in distance spends most of the 1.4 s
    far away and plunges at the end, and a 100× change looks like a cut.
- So: levels 3–10× apart, which this plan keeps to; the turn from level 5 to level 6 is a cut, said in
  the text.

**(b) Linked explainers (not supported).** A manifest has no link to another explainer, and step bodies
allow only code marks, no links. An overview that opens a detailed child would need a feature.

**(c) A small feature, for the owner as a Scienced developer.**
1. **Log-distance camera tweens** (`packages/explainer-scene/src/stage.ts`, the tween in `flyTo`):
   - Ease the camera's distance to its target in log space, and its direction on the sphere around the
     target, instead of moving the position in a straight line.
   - A 100× zoom then reads as a dive at a constant rate.
   - For steps whose distance ratio exceeds about 3, scale the duration with the ratio: e.g.
     1.4 s · (1 + 0.5 · log10(ratio)), capped at 3 s.
   - About 30 lines; no manifest change; old explainers move the same way (their ratios are near 1).
2. **Optional:** a step's `camera.duration` (seconds, 0.3–6) in the manifest schema. Format 1 can take
   it as an optional key; old iOS builds ignore it (zod strips unknown keys).
3. **Later:** links between explainers (a step's `next: "<username>/<slug>"`, or a `see also` list),
   if overview → detail explainers become common.

**Recommendation:** (a) now, with (c1) proposed to the owner. With (c1) the same explainer zooms
smoothly with no change to its files, so v1 does not wait for it.
