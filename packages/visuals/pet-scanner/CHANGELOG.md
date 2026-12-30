# pet-scanner

## 1.2.0 (30 Dec 2026)

- Concise text: bodies cut to one short sentence a step (3 to 20 words, `scienced.words: [3, 20]`; 1267 → 277 body words over the 15 steps), at most two facts a step, a shorter summary, plainer titles; the owner's word of 30 Dec 2026 ("make the explainers concise, not too much text"). Nothing is added: every sentence left is one the old text and the facts file supported. Not published.
- The steps, their order, cameras, clips and the parts and anchors their labels name are 1.1.0's; scene.glb and stats.json are 1.1.0's bytes, explainer.json moves (pinned under 1.2.0's names). Scienced still serves 1.1.0.
- `body/facts.md` is `facts.md` at the unit's root, where `visuals explainer gate` looks for it (its files check failed on it); its content is as it was.
- Published on Scienced, 31 Dec 2026 (v3, public); the model is 1.1.0's bytes, only the manifest moved.

## 1.1.0 (22 Dec 2026)

- Dark mode (the owner, 22 Dec 2026: isolated graphics, no full environment; dark mode). No floor (`scienced.ground: none`) and the model's own backdrop (`scienced.stage`: the talks' black, no fog), so the scene is drawn on black on Scienced's light page and its dark one.
- A modelled patient (the owner, 22 Dec 2026: the figure of capsules looked cartoonish). The 15 capsule parts (the patient solid, as glass, and the slice in the ring) are gone from the draft; `world.mjs` hangs three meshes under the draft's groups `body_solid`, `body_glass` and `couch_in` instead: the body whole, the same body in the glass material, and the body cut at the ring's plane with the cut closed by a flat face. They are `lib/body.mesh` (11 002 vertices, 22 000 triangles) and `lib/body-cut.mesh` (7405 vertices, 14 286 triangles), baked by `bake/body.py` in Blender 4.5.14 from the realistic male body of Blender Studio's Human Base Meshes v1.4.1 (CC0): laid on its back, the arms turned in 16 degrees at the shoulder, decimated, with ambient occlusion per vertex. One neutral tone, no skin colour and no clothes: a figure, not a person. Life size in the ring's frame (the lecture's metres, scale 0.50/0.41).
- The 1977 mouse is a lofted body with ears, feet and a tail in the same tone, in place of 5 balls; `cern-1977`'s camera is placed where Scienced's compiler framed it in 1.0.1 (the mouse is no longer a draft part it could frame).
- The couch is wider (pallets 0.56 → 0.66, the bed's top 0.62 → 0.72), for a body with its arms at its sides. The labels that were on the torso capsule are on the group `body_solid`.
- Size: positions are snapped to 1/8192 m and normals to 1/256 before the writer packs them, and the glass body shares the solid one's buffers. 57 solid parts (76), 102 408 triangles (54 810), 1 255 344 B (881 956). The ring, the clips, the text and the other cameras are 1.0.1's.
- `test/scienced-bare.test.mjs` compares the draft with 1.0.0's value for value but for the parts named above.
- Phone proxy (SwiftShader, 390×844, dark): 7–37 ms a frame by step. `bake/body.py` gives the committed meshes byte for byte (the cut's triangles are written in one order whatever order Blender returns them in).
- Published on scienced.org as version 2 (public, 22 Dec 2026): https://scienced.org/@mindaugas/explainers/pet-scanner. The served model is the pinned one (sha256 3562e3cf…, 1 255 344 B).

## 1.0.1 (16 Dec 2026)

- A scene spec, `scene.yaml`, built by the engine's Scienced target in its bare layout (`scienced.layout: bare`), which lays the model out as `build.mjs` did. It replaces `build.mjs`, `text.mjs` and `body/make_draft.py`, which are in git history.
- The body draft: its 76 solid parts and 5 motions, every number the one `make_draft.py` 1.0.0 wrote (its keys in its order too: Scienced's compiler shares a mesh between parts whose fields are the same JSON). Its six steps are `scienced.draft.steps`: the compiler frames their cameras, which the presets of the same ids take (`camera: { draft }`, at the root, rounded to 4 decimals and with the viewer's 45° lens where the step has none, as `build.mjs` took them), and places the anchors their labels name.
- The escape: `world.mjs`, a `gltf-builder` part, is `build.mjs` lines 69-551 moved as they were: the ring under `pet`, the story's pieces, the two bakes (`lib/bake.py`, its numpy, Pillow and libwebp still pinned there) and the keyed clips. `lib/pet-ring.mjs` and `lib/bake.py` are as they were. The bakes' sizes and WebP quality (`--tex`, `--q`, `--fbp`) are the part's `params`. Its header says what it holds and why it is code.
- The steps: the ring's cameras are `build.mjs`'s `orbit()` (the `orbit` geometry recipe) round its targets in `pet`'s frame (`camera.parent: pet`), which `let` holds as it worked them out; the rule that every step without the slid-out module (`hero_near`) shows the ring's own (`hero_far`) is written out in the show lists; the toggle list (`scienced.toggle`, the body's then the ring's), the 40-110 words rule (`scienced.words`), the titles, bodies, facts and labels are the presets' and the `scienced` block's, with the facts each body rests on in a comment above it.
- The bytes are 1.0.0's: explainer.json b091568a… (24 761 B), scene.glb 3576adf3… (881 956 B), the model published as version 1, and stats.json 66acc0fd… (1 626 B), pinned under 1.0.1's names. Nothing is re-pinned; the published explainer is unchanged.
- `visual.json` is generated from the spec. It now has a credit ("none needed": the spec asks for one), and its budget gains the draft's parts and motions, the model's triangles and its two textures, which the gate checks with its bytes, nodes, mesh nodes and instances.
- `body/draft.json`, make_draft.py 1.0.0's output, stays: `test/scienced-bare.test.mjs` compares it value for value with the spec's draft, and the spec's build with the pins.

## 1.0.0 (15 Dec 2026)

- The PET explainer for Scienced, 15 steps: the whole-body scene (the earlier draft, compiled by Scienced) and the owner's World of Particles pet-ring (6720 crystals, 48 modules) in one glb, as one continuous zoom from the patient through the ring, a module, the crystals and the photodetector to the line of response, the image, reconstruction, time of flight, PET/CT, CERN 1977 and today. Sourced text; no credits step. 881,956 B. Owner: "very high fidelity pet scan explainer ... a 'zoom in'"; "that other pet ... could be another scene in the explainer".
- Published on scienced.org as version 1 (public, 15 Dec 2026): https://scienced.org/@mindaugas/explainers/pet-scanner. The build from source gives the published model byte for byte (sha256 3576adf3...).
