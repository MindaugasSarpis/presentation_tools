# bubble-chamber

## 1.2.0 (30 Dec 2026)

- Concise text: bodies cut to one short sentence or two (12 to 20 words a step, was 58 to 81; 951 words in all, now 244), the owner's word of 30 Dec 2026; published on Scienced, 31 Dec 2026 (v3, public). The summary is two short sentences. Titles that read as slogans are plain ("A bubble chamber", "A liquid near its boiling point", "BEBC and the wire chambers", "Glaser's first chamber"). Facts down to 0 to 2 a step (those kept are 1.1.0's, word for word); a few labels left out ("Window", "Bubble track", "Camera ports"), one shorter ("First chamber"). Nothing new is said: every sentence left is the old text's, cut.
- The parts, the tracks, the motions, the cameras, the show and play lists and the steps are 1.1.0's. `scienced.words` is not set: the schema allows it with the bare layout only.
- The model's bytes move with the text (Scienced's compiler builds it from the whole draft): 1 125 172 B (1 125 380), sha256 d8e780e7…. Scienced's versions 1 and 2 stay as they were (1.0.0's and 1.1.0's models); this version is published on Scienced as v3 (31 Dec 2026).

## 1.1.0 (22 Dec 2026)

- Dark mode, and nothing but the machines (the owner, 22 Dec 2026: isolated graphics, schematic, no full environment; dark mode). No floor (`scienced.ground: none`) and the model's own backdrop (`scienced.stage`: the talks' black, no fog), so the scene is drawn on black on Scienced's light page and its dark one.
- The pedestal under Glaser's small chamber is gone; the chamber comes down by the pedestal's height (0.7).
- A scale bar beside Gargamelle and BEBC, labelled "2 metres", in place of the figure made of a capsule and a ball (the owner, 22 Dec 2026: no figures made of primitives). The bar is 1.5 long: the scale both machines are drawn at is 0.75 to the metre (Gargamelle's 4.8 m is 3.61 long, BEBC's 3.7 m is 2.78 across). The figure was 1.74 tall, 2.3 m at that scale.
- The other parts, the tracks, the motions, the cameras and the text are 1.0.1's.
- 160 solid parts, 79 204 triangles (80 972), 1 125 380 B (1 164 072). `test/scienced-draft.test.mjs` compares the draft with 1.0.0's value for value but for the floor, the pedestal and the bar.
- Phone proxy (SwiftShader, 390×844, dark): 9–32 ms a frame by step.
- Published on scienced.org as version 2 (public, 22 Dec 2026): https://scienced.org/@mindaugas/explainers/bubble-chamber, as manifest and model (the server's own compile of the draft would have no stage node). The served model is the pinned one (sha256 fe335946…, 1 125 380 B).

## 1.0.1 (16 Dec 2026)

- A scene spec, `scene.yaml`, built by the engine's Scienced target as one Scienced draft (`scienced.compile: draft`). It replaces `make_draft.py`, `text.json` and `build.sh`, which are in git history. The curves (the helical tracks and spirals, the bubbles along a track, Gargamelle's coils) are geometry recipes (`lib/engine/recipes/geometry.js`) ported from make_draft.py. Every other number is the one make_draft.py wrote. The text is the presets' `text` and the `scienced` block.
- `explainer.json` and `scene.glb` are 1.0.0's bytes: bbf4434b… (22 285 B) and f699f8df… (1 164 072 B). The second is the model published as version 1.
- `draft.json` is re-pinned: f088b158…, 87 106 B (1.0.0: b647c750…, 87 207 B). It is the build's intermediate; Scienced reads it into the same values, and its compiler writes the two files above from it. Of its 5 598 lines, 61 differ, for two reasons:
  - 54 numbers are floats with an integer value, written `2.0` by Python and `2` by JavaScript. The spec is YAML, and YAML read into JavaScript does not keep that distinction.
  - 7 numbers in `vee_decays`' third track (the negative arm of the V) differ in their last digit. make_draft.py wrote motions unrounded. Its 2 mm steps call `sin()` and `cos()`, and V8's differ from glibc's by one unit in the last place for some angles; neither is correctly rounded everywhere. The parts, which make_draft.py rounded to 4 decimals, are all equal.
- The pinned 1.0.0 draft stays in `scienced/bubble-chamber/draft.json` at the repository's root. `test/scienced-draft.test.mjs` compares it value for value with the spec's draft, and the spec's build with the pins.

## 1.0.0 (14 Dec 2026)

- A Scienced explainer in 14 steps: the superheated liquid, the piston, the beam, bubbles on the ions, flash and stereo cameras, recompression, the magnetic field, momentum from curvature, neutral particles' Vs, a whole event, Gargamelle and the neutral current (1973), BEBC and the end of bubble chambers, Glaser 1952. Native meshes (a Scienced draft compiled by Scienced), 160 parts, 80,972 triangles, 1.11 MB.
- Published on scienced.org as version 1 (public): https://scienced.org/@mindaugas/explainers/bubble-chamber. The build from source gives the published model byte for byte (sha256 f699f8df…).
