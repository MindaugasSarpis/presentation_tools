# touch-screen

## 1.1.0 (30 Dec 2026)

- Concise text: bodies cut to one short sentence or two (15 to 20 words a step, was 76 to 109; 1484 words in all, now 282), the owner's word of 30 Dec 2026; published on Scienced, 31 Dec 2026 (v2, public). `scienced.words` is [3, 20]. The summary is one sentence. Plain titles where the old ones read as slogans ("CERN's touch screen of 1973", "The computer relabels the buttons", "CERN's screen and a phone panel"). Facts down to 1 or 2 a step (values kept from 1.0.0, a few shortened: "Signetics NE565"); labels shorter (1 to 3 words) on the same anchors. Nothing new is said: every sentence left is the old text's, cut, and the model's own choices are still named where the picture could mislead (the leads' routing, the legends, the colours of the two sets of lines, the field arcs as a sketch, the waves and the scan drawn slower).
- The model's geometry, the clips, the cameras and the steps are 1.0.0's; the glb's bytes move with the text (600 436 B as before, sha256 9592a226…).
- Scienced's version 1 stays 1.0.0's model; this version is published on Scienced as v2 (31 Dec 2026).

## 1.0.0 (22 Dec 2026)

- New unit, kind `scienced`: how a capacitive touch screen finds a finger, 15 steps. CERN's touch screen of 1973 (F. Beck and B. Stumpe, CERN 73-6) with one button's lines drawn one by one after the report's Fig. 1a, a cut through the lines, the detection (phase-locked loop, comparator, bit), the three SPS consoles of 1976, Stumpe's x-y proposal of 1977, and a phone-size panel of rows and columns with the layout Barrett and Omote give for the first iPhone (the scan, a finger at a crossing, the interpolated point, two fingers).
- Isolated objects on the model's own black backdrop (`scienced.stage`), no room and no floor (`ground: none`). A viewer without the stage reader draws the page's colour; the model was checked on cream as well.
- The spec is `scene.yaml`, built by the engine's Scienced target in its bare layout: one draft part (the controller chip) and `world.mjs`, a `gltf-builder` part with the rest and the clips. Deterministic: two builds give the same bytes.
- The hand is a person's: the arm of the realistic male body of Blender Studio's Human Base Meshes v1.4.1 (CC0), posed to point with the index finger, mirrored to a right hand, decimated to 14 000 triangles and given per-vertex occlusion by `bake/hand.py` (Blender 4.5.14). `lib/hand.mesh` is committed, so a build needs no Blender. The bake checks which finger is the index finger twice (the little finger reaches least; the thumb lies on the index finger's side).
- `facts.md` quotes the source for each claim of the text, and lists what the model does not claim and which choices are the model's own.
- Published on scienced.org as version 1 (public, 22 Dec 2026): https://scienced.org/@mindaugas/explainers/touch-screen. The served model is the pinned one (sha256 9f88870b…, 600 436 B).
- After the review of 22 Dec 2026 (no change to the built files): `facts.md` item 6 lists the CERN sheet's drawn size (230 × 180 mm) and the buttons' spacing (50 × 38 mm) as the model's own; item 33 quotes the Bulletin's "from 1973 until ... 2008" beside the Courier's 2006; the closing sections say that Barrett & Omote do use "ghost points" (Fig. 2, Table 1) and give cover-lens thicknesses (p. 19). `world.mjs`'s header says the same of the sheet.

### For the next version

- then-and-now: a sentence that the CERN sheet's size and the buttons' spacing are the model's (`facts.md` has it).
- then-and-now says the phone panel's crossings are "read one after another"; the-scan says a row is driven and the ten columns are read. One wording for both.
- `scene.yaml`'s comments cite the research notes' ids (A1, B5, E7); `facts.md` numbers its items 1 to 60, a section a step. Left as they are here: the spec's text is what `scene.lock.json` hashes (`source`), and the built files were not to move after publication.
