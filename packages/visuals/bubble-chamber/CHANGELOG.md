# bubble-chamber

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
