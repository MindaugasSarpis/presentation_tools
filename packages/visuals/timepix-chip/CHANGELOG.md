# timepix-chip

## 1.2.0 (30 Dec 2026)

- Concise text: bodies cut to one short sentence a step (3 to 20 words, `scienced.words: [3, 20]`; 1129 → 270 body words over the 15 steps), at most two facts a step, a shorter summary, plainer titles; the owner's word of 30 Dec 2026 ("make the explainers concise, not too much text"). Nothing is added: every sentence left is one the old text and the facts file supported. Not published.
- The steps, their order, cameras, clips and the parts and anchors their labels name are 1.1.0's; scene.glb and stats.json are 1.1.0's bytes, explainer.json moves (pinned under 1.2.0's names). Scienced still serves 1.1.0.
- Published on Scienced, 31 Dec 2026 (v2, public); the model is 1.1.0's bytes, only the manifest moved.

## 1.1.0 (22 Dec 2026)

- Dark mode, and nothing standing under the diagrams (the owner, 22 Dec 2026: isolated graphics, schematic, no full environment; dark mode). No floor (`scienced.ground: none`) and the model's own backdrop (`scienced.stage`: the talks' black, no fog), so the scene is drawn on black on Scienced's light page and its dark one.
- The stand under the capsule (`cap_stand`) is gone, and the plinth under the chip family (`fam_plinth`) is an empty group now: the place of its label. The module, the cut, the pixel, the tracks, the diagrams, the clips, the cameras and the text are 1.0.1's.
- 62 solid parts (63), 54 014 triangles, 652 756 B (659 308); explainer.json is the same file (16d1e9d2…). `test/scienced-bare.test.mjs` compares the draft with 1.0.0's value for value but for these parts.
- Phone proxy (SwiftShader, 390×844, dark): 5–32 ms a frame by step.
- Published on scienced.org as version 1 (public, 22 Dec 2026, on the owner's word of that day): https://scienced.org/@mindaugas/explainers/timepix-chip. The served model is the pinned one (sha256 eb5cc811…, 652 756 B).

## 1.0.1 (16 Dec 2026)

- A scene spec, `scene.yaml`, built by the engine's Scienced target in its bare layout (`scienced.layout: bare`), which lays the model out as `build.mjs` did. It replaces `build.mjs`, `text.mjs` and `draft/make_draft.py`, which are in git history.
- The draft: its 63 solid parts and 5 motions, every number the one `make_draft.py` 1.0.0 wrote (its keys in its order too: Scienced's compiler shares a mesh between parts whose fields are the same JSON). Its five steps are `scienced.draft.steps`; the compiler reads them only for the anchors their labels place. `draft.info.json` is the escape's `params.info` (the pulse's stretch over the threshold, the clock's ticks), and the pulse's and the clock's loop is `let loop`.
- The escape: `world.mjs`, a `gltf-builder` part, is `build.mjs` lines 70-700 moved as they were: the module, the cut, the magnified pixel, the tracks and the frame, with its five PNG textures (zlib 1.3.2 still pinned there) and its keyed clips. Its header says what it holds and why it is code.
- The steps: the cameras are `build.mjs`'s `orbit()` (the `orbit` geometry recipe) round its targets, which `let` holds as it worked them out; the show and play lists, the toggle list (`scienced.toggle`, in its order), the 40-110 words rule (`scienced.words`), the titles, bodies, facts and labels are the presets' and the `scienced` block's, with the facts each body rests on in a comment above it.
- The bytes are 1.0.0's: explainer.json 16d1e9d2… (22 020 B), scene.glb 5294d568… (659 308 B) and stats.json ee4ed690… (1 552 B), pinned under 1.0.1's names. Nothing is re-pinned.
- `visual.json` is generated from the spec. It now has a credit ("none needed": the spec asks for one), and its budget gains the draft's parts and motions and the model's triangles, which the gate checks with its bytes, nodes, mesh nodes, instances and textures.
- The pinned 1.0.0 draft stays in `scienced/timepix-chip/draft.json` (and `draft.info.json`) at the repository's root. `test/scienced-bare.test.mjs` compares it value for value with the spec's draft, and the spec's build with the pins.

## 1.0.0 (15 Dec 2026)

- The Timepix explainer for Scienced, 15 steps, built to the PET explainer's pattern: the owner's World of Particles timepix chip (256 × 256 pixels of 55 µm, guard ring, readout chip with its periphery and 110 wire bonds, carrier board) at 125 times life size, and the 14 Dec draft's diagrams (pulse graph, chip family, capsule, LHCb's modules) compiled by Scienced, in one glb. The camera goes in from the module to the pixels to the charge in three pixels: the sensor lifts off the chip, the module is cut open, a particle crosses three of its seven by three clear pixels and goes on through the chip, holes drift to the pixels and electrons to the back, the charge passes the bump bonds; then one pixel's circuit as a diagram, time over threshold, time of arrival, the lecture's four kinds of track one by one, a frame filling, the family, space, LHCb, today.
- Text from the 14 Dec draft (`facts.md` quotes every source), with these changes: the steps that showed a magnified patch now describe the cut; `charge-drifts` says the chip collects either charge and has the holes going to the p-type pixels the model draws (the draft had the electrons); the summary and the overview no longer say that one Timepix pixel measures charge and time together (Timepix3 does); `bump-bonds`, `in-space`, `lhcb-velopix` and `today` say only what their sources and the model show; `tracks` names the X-ray photon as well; a new step `a-frame`. `facts.md` has three more quotes (25 to 27), read on 15 Dec. No credits step.
- Not published. `scienced.published` is empty and `scienced.status` says so; publishing waits for the owner's word.
