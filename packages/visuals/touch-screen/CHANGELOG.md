# touch-screen

## 1.0.0 (22 Dec 2026)

- New unit, kind `scienced`: how a capacitive touch screen finds a finger, 15 steps. CERN's touch screen of 1973 (F. Beck and B. Stumpe, CERN 73-6) with one button's lines drawn one by one after the report's Fig. 1a, a cut through the lines, the detection (phase-locked loop, comparator, bit), the three SPS consoles of 1976, Stumpe's x-y proposal of 1977, and a phone-size panel of rows and columns with the layout Barrett and Omote give for the first iPhone (the scan, a finger at a crossing, the interpolated point, two fingers).
- Isolated objects on the model's own black backdrop (`scienced.stage`), no room and no floor (`ground: none`). A viewer without the stage reader draws the page's colour; the model was checked on cream as well.
- The spec is `scene.yaml`, built by the engine's Scienced target in its bare layout: one draft part (the controller chip) and `world.mjs`, a `gltf-builder` part with the rest and the clips. Deterministic: two builds give the same bytes.
- The hand is a person's: the arm of the realistic male body of Blender Studio's Human Base Meshes v1.4.1 (CC0), posed to point with the index finger, mirrored to a right hand, decimated to 14 000 triangles and given per-vertex occlusion by `bake/hand.py` (Blender 4.5.14). `lib/hand.mesh` is committed, so a build needs no Blender. The bake checks which finger is the index finger twice (the little finger reaches least; the thumb lies on the index finger's side).
- `facts.md` quotes the source for each claim of the text, and lists what the model does not claim and which choices are the model's own.
- Published on scienced.org as version 1 (public, 22 Dec 2026): https://scienced.org/@mindaugas/explainers/touch-screen. The served model is the pinned one (sha256 9f88870b…, 600 436 B).
