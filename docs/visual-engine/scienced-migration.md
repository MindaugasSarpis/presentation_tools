# The Scienced units as specs: the plan for visuals-v0.11.0

16 Dec 2026. Status: bubble-chamber, timepix-chip and pet-scanner are done (1.0.1 each, below); lhcb-mesh is left. It builds on the Scienced target
(`packages/visuals/lib/engine/targets/scienced.mjs`, `docs/visuals/scienced-export.md` "From a scene spec") and on the
design's §6.1 and §9.2: `pet-scanner`, `bubble-chamber` and `timepix-chip` become specs that rebuild to their
published bytes, or the difference is explained.

## Headline

- **bubble-chamber can become a spec with no escape.** It is a Scienced draft and nothing else: 160 solid parts,
  14 motions, 14 steps. Two things are needed:
  - the target learns to hand the whole explainer to Scienced's compiler (`scienced.compile: draft`);
  - make_draft.py's geometry helpers become engine recipes in JS.

  Its glb and explainer.json can then stay the published bytes. Its `draft.json` cannot, because JSON numbers
  lose Python's `2.0`/`2` distinction. That file is an intermediate, so it is re-pinned and the reason noted.
- **pet-scanner and timepix-chip become a spec plus one escape each.** The spec holds the draft body (76 and 63
  solid parts, 5 motions each), the steps and the text. The hand-built world goes into a `form: builder` part:
  pet's ring of 6 720 crystals and its bakes; timepix's textured chip, bumps and keyed clips.

  Byte identity holds if the target can lay the model out exactly as build.mjs does today. That means a
  `scienced.layout: bare` mode:
  - the draft first;
  - no `<unit>` root and no name prefix;
  - the unit's own generator string;
  - cameras and clips in build.mjs's order;
  - no `shareStep`.
- **The work is engine work:** the target's draft-side features, a recipes module and the builder escape. Each
  unit's spec is composition work. The xhigh review covers the engine part only.

## What each unit's build does today, and where it goes

Rebuilds are checked by `visuals check ID`:
- It bakes twice (`bin/visuals.mjs:198-245`, `:573-594`) and compares every output against `build.outputs` by
  sha256.
- It needs the Scienced checkout at da3c6b3.
- No unit test rebuilds bytes.

### bubble-chamber 1.0.0

**Done in 1.0.1** (feat/ve-bubble). The spec route rebuilds the published scene.glb (f699f8df…) and explainer.json
(bbf4434b…) byte for byte. draft.json is re-pinned (f088b158…): 54 integer-valued floats, and 7 last digits in
`vee_decays`' third track. make_draft.py wrote motions unrounded, and V8's `sin`/`cos` differ from glibc's by an ulp
for some angles. What was built:
- `scienced.compile: draft` with `scienced.round`;
- spec-level `motions`;
- a preset's placed or framed `camera`;
- `text.show`, `text.play` and labels on parts;
- the recipes `polar`, `helix`, `along`, `entry`, `racetrack`, `shift`, `join`, `affine`, `extreme`.

Not built: the `fit` recipe. The cameras are placed with make_draft.py's numbers, and the table's fallback is enough
for byte identity. Also not built: a `kind` field at the top of the spec; `visual.kind: scienced` carries it. The old
build (`build.sh`, `make_draft.py`, `text.json`) is retired. The plan as written before the work:


Pins:
- `bubble-chamber-1.0.0.glb`: f699f8df…, 1 164 072 B, the published model;
- `.explainer.json`: bbf4434b…, 22 285 B;
- `.draft.json`: b647c750…, 87 207 B.

How it builds:
- `build.sh` runs `make_draft.py`, which reads `text.json`, then `pnpm explainer:compile`.
- No hand-built glTF, no textures, no randomness.

| element | spec feature | status |
|---|---|---|
| 160 parts: machine, vessel (solid and glass), liquid, rims, gear, coils (scaled torus), beam pipe and window (cylinder with `radiusTop`), Gargamelle, BEBC, the figure, Glaser's vial | `form: solid` (shape, at, turn, vector scale, parent, radiusTop, swatch, finish) | built |
| 14 `at_` empty groups (anchors) | `form: solid`, `shape: group` | built |
| helical tracks and spirals (`track()`, a numerical integration, :210-237), racetrack coils (:492-503), bubbles placed `along()` a path (:388-394) | a recipe that writes `path` or `at` from parameters: `{ recipe: helix, p0, heading, radius, charge, slope, length, radiusEnd }`, `{ recipe: along, path, fraction }`, `{ recipe: racetrack, … }`, expanded by the compiler like a camera path | to build (engine) |
| 14 motions: bob, travel (loop and pingpong), pulse ×10 | a solid part's `motion: { bob \| travel \| pulse \| spin \| swing }`, or a spec-level `motions:` list in the draft's shape (a motion drives several parts) | to build (engine). A spec-level list is preferred, because the draft's motion is many tracks under one id and step `play` names that id |
| 53 labels on 36 parts | a step's `labels: [{ part, text }]` → the draft's step labels (the compiler places `label_<part>`) | to build (the target has anchors only) |
| cameras: `fit()`/`cam()` project parts' outlines to frame them (:96-194), one focus camera | a preset's `camera: { position, target, fov }` (placed, numbers written by the recipe), or `camera: { fit: [part…], az, el, fov, room }` | to build. A `fit` recipe ports `fit()`. Placed numbers copied from today's draft.json are the fallback |
| step show/play lists (BARE, STANDING, PLAN…, :591-598) | a preset's `text` gains `show` and `play`, overriding the state's show | to build (small) |
| text.json | presets' `text` (title, body, facts) and `scienced.title`, `summary`, `sources` | built |

Byte identity:
- With `scienced.compile: draft`, the target writes the whole draft. Scienced writes explainer.json and scene.glb,
  and the target adds nothing to either.
- Both depend only on the draft's values, so they are the published bytes if the JS recipes give make_draft.py's
  values after its `r4` rounding.
- The check: parse both drafts and compare them value by value (a test in `test/`). Then run `visuals check`.
- `r4` does not recurse into dicts, so the camera floats are written at full precision. That makes today's
  draft.json Python-version-sensitive: Python 3.11 differs from 3.12 at line 4830. The JS recipe must match the
  3.12+ values. Since the compiled manifest rounds cameras to 4 dp, matching after that rounding is enough for
  the glb and explainer.json.
- `draft.json` bytes will differ: Python writes `2.0` and `-0.0` where JSON from YAML writes `2` and `0`. It is
  re-pinned in 1.0.1 with that sentence in its CHANGELOG. Teaching the target Python's float repr would mean a
  table of which fields are floats, for an intermediate file.

### timepix-chip 1.0.0

**Done in 1.0.1** (feat/ve-petpix). A spec in the bare layout and one escape, `world.mjs` (build.mjs :70-700 moved,
git sees the move as a rename). The spec route rebuilds explainer.json (16d1e9d2…), scene.glb (5294d568…) and
stats.json (ee4ed690…) byte for byte; nothing is re-pinned. The draft's 63 parts and 5 motions are make_draft.py's
numbers as it wrote them (value for value and key for key, against the 1.0.0 draft now kept in
`scienced/timepix-chip/`); its five steps are `scienced.draft.steps`, `draft.info.json` is the escape's
`params.info`. The 15 cameras are the `orbit` recipe round build.mjs's targets (`let`). `cameraIds: underscore` names
the empties as build.mjs did. build.mjs, text.mjs and make_draft.py are retired; the six goldens are the same
(mean |Δluma| 0.00). The plan as written before the work:

Pins:
- `.glb`: 5294d568…, 659 308 B;
- `.explainer.json`: 16d1e9d2…;
- `.stats.json`: ee4ed690….

Not published.

How it builds:
1. `draft/make_draft.py` writes the draft (63 parts, 5 motions, 5 steps) and `draft.info.json`.
2. `pnpm explainer:compile` compiles it, and `build.mjs` merges it first (:90).
3. The root `tpx` and the hand-built chip follow (`lib/timepix.mjs`, Gltf/Geo).
4. Five PNG textures (zlib 1.3.2 pinned, :57-60).
5. Hand clips, 15 cameras by `orbit()`, text.mjs.

| element | spec feature | status |
|---|---|---|
| draft parts: the pulse graph (tubes, boxes, beads), toa mark and packet, the family (6 boxes), the capsule (cylinder with radiusTop, cone, wings, arrows), VELO | `form: solid` | built |
| draft motions: pixel_pulse, clock_ticks, packet_leaves, cosmic_rays (travel), velo_tracks (travel + pulse) | spec-level `motions` (as bubble-chamber) | to build |
| `draft.info.json` (`loop`, `above`, `clockPeriods`), read back by build.mjs | `let` values in the spec, read by the builder module through its context | to build (small) |
| the board (8 primitives: chamferBox, annulus, disc, strips, pins), chip and sensor with textured tops and gradient cut faces, 110 wire-bond tubes, 237 instanced bumps, implants, clear glass with vertex alpha, particle and charge beads (glow shells), pixel cells, track quads from seeded particles, three 256² frame textures | **escape:** `form: builder`, `module: world.mjs` (below) | to build (move build.mjs :92-700 into it) |
| hand clips: sensor_lifts, sensor_away, crossing (≈100 channels), signal_flows, bits_count, tracks_arrive, frame_fills | escape (in the module): keyed, none is a draft motion | to move |
| 29 hand label empties, two riding animated nodes (`q_12`, `e_5`) | escape (the module adds them); the draft's `label_*` come from step labels on solid parts | to move |
| 15 cameras by `orbit()` at the root, `cam_<id>` | presets with `camera: { position, target, fov }`, numbers from `orbit()` as today | to build (placed cameras) |
| SHOW/PLAY (:729-754), the explicit TOGGLES list (:730) | presets' `text.show`/`text.play`; `scienced.toggle: [...]` (the order is part of the bytes) | to build |
| text.mjs | presets' `text`, `scienced` block | built |

Byte identity:
- The glb is the published-to-be bytes if:
  - the draft's values are make_draft.py's (no randomness; value-compare as above);
  - the module adds its nodes, meshes, textures and clips in build.mjs's order;
  - the target adds the cameras where build.mjs does (after the clips, in step order);
  - the generator string is the unit's.
- `stats.json` is the module's own output, written as today.
- The zlib pin stays in the module.

### pet-scanner 1.0.0

**Done in 1.0.1** (feat/ve-petpix). A spec in the bare layout and one escape, `world.mjs` (build.mjs :69-551 moved,
with `lib/pet-ring.mjs` and `lib/bake.py` as they are). The spec route rebuilds explainer.json (b091568a…), scene.glb
(3576adf3…, the published model) and stats.json (66acc0fd…) byte for byte; nothing is re-pinned. The body draft's 76
parts and 5 motions are make_draft.py's (against `body/draft.json`, its committed output); its six steps are
`scienced.draft.steps`, and the body's six presets take their cameras (`camera: { draft }`); the ring's nine are the
`orbit` recipe in `pet`'s frame (`camera.parent: pet`). The hero_far rule is written out in the show lists. The
bakes' sizes are the escape's `params`. build.mjs, text.mjs and make_draft.py are retired. Of the six goldens, three
are the same (mean 0.00); a-module, photodetector and pet-ct, whose clips move at the capture's moment, differ by
0.06–1.11 from shot to shot, as two shots of the same bytes do. The plan as written before the work:

Pins:
- `.glb`: 3576adf3…, 881 956 B, the published model;
- `.explainer.json`: b091568a…;
- `.stats.json`: 66acc0fd….

How it builds:
1. `body/make_draft.py` writes the draft (76 parts, 5 motions, 6 steps), which is compiled and merged first (:72).
2. The root `pet` (t [0, 1.30, 0], half turn, s 0.50/0.41) carries the ring: `lib/pet-ring.mjs`, 47 instanced modules
   of 140 crystals, boards, the gantry shell.
3. The glows, photons and ribbons.
4. Two bakes: JS splats, then `lib/bake.py` (numpy FFT, Pillow WebP), tool-pinned at :439-442.
5. Hand clips; 9 ring cameras under `pet`, 6 copied from the compiled body's explainer (rounded to 4 dp).

| element | spec feature | status |
|---|---|---|
| draft parts: housing (scaled torus), bed, two bodies (capsule and sphere, satin and glass), syringe, panel, slice, anatomy, CT ring, the atom inset (a tube track), the CERN inset (mouse, arrows) | `form: solid` (parent, turn, vector scale, tube path and straight, arrow from/to, finishes glow and glass) | built |
| draft motions: tracer_glows (pulse), positron_wanders (travel), ct_spins (spin), bed_slides (bob), mouse_photons (travel) | spec-level `motions` | to build |
| the ring: instanced crystals with per-vertex shade, the hero module (chamfered glass, per-face colours), boards (instanced, multi-material), the gantry (lathe, annulus), the screen, glow beads and halos, photon trails with vertex alpha, ribbons sharing one accessor, the two WebP planes (`sum`, `fbp`) | **escape:** `form: builder`, `module: world.mjs` (build.mjs :69-551 moved, with `lib/pet-ring.mjs` and `lib/bake.py` as they are) | to move |
| hand clips: scintillate, pair_flies, lines_build, screen_closes, hits_pulse, recon_swap, module_out | escape: STEP on/off scales, eased slides held to 3600 s; not draft motions | to move |
| 26 hand label empties under `pet`; 20 draft labels | escape for the ring's; step labels on solid parts for the body's | to build |
| cameras: 9 under `pet` (its scaled, half-turned frame) from `orbit()`, 6 = the compiled body's framed cameras | presets' placed `camera` with `parent: <node>` (a builder node); `camera: { draft: <step> }` takes a compiled draft step's camera, rounded to 4 dp as build.mjs does | to build |
| `hero_far` added to every show list without `hero_near` (:612-613); BODY + RING toggle order | `text.show` written out in full in the spec (the rule becomes data); `scienced.toggle` | composition |
| the 40–110 words a step check (:621-626) | the target's limits take a unit's own `scienced.words: [40, 110]` | to build (small) |

Byte identity: the same conditions as timepix-chip, plus `bake.py`'s numpy, Pillow and libwebp pins. The JS bakes
do 4 million plus 6 000 lines of Float32 accumulation through `Math.exp`, `atan2` and `hypot`. Only Node's major
version is pinned, so the module keeps today's tool check and the plan records it as a risk (below).

## What the target needs (engine, high; reviewed at xhigh)

1. **`scienced.compile: draft`**: the spec becomes one whole draft, written in draft order:
   - parts in spec order;
   - `motions`;
   - steps from the presets, with placed or `fit` cameras, `show`/`play`, labels on parts, facts, text.

   Scienced's compiler writes explainer.json and scene.glb, and the target adds only the contract. Grain parts
   and builder parts are refused in this mode. Used by bubble-chamber.
2. **Spec-level `motions:`**, in the draft's shape: `{ id, duration, tracks: [{ kind: spin | swing | bob | pulse | travel, part, … }] }`.
   - Written into the draft as they stand.
   - In the merged mode, the draft's compiled clips are kept under their ids.
   - A step plays one by `text.play`.
   - On the stage, a solid has no grains yet, so these are Scienced-only.
3. **Step labels on parts:** a preset's `text.labels` may name a solid `part` instead of an `anchor`. The draft's
   compiler then places `label_<part>`.
4. **Cameras:**
   - a preset's `camera: { position, target, fov, parent? }` (placed, in a node's frame);
   - `camera: { draft: <step id> }`, the compiled draft step's camera;
   - `camera: { fit: [part…], az, el, fov, room }`, bubble-chamber's `fit()` ported.

   The `{ at, dist, yaw, pitch }` pose stays the default.
5. **`text.show` / `text.play`**, overriding the state's show, and **`scienced.toggle`**, an explicit toggle order.
6. **`scienced.layout: bare`**, for byte identity with today's builds:
   - no `<unit>` root, no `<unit>_` prefix;
   - the draft merged first;
   - the unit's `scienced.generator` string;
   - no `shareStep`;
   - the cameras after the builder's clips.

   The default layout stays the one built now. New units use it.
7. **`form: builder` for Scienced** (built as `form: gltf-builder`, see below): `{ id, role, form: builder, module: world.mjs, toggles: [node…] }`.
   - The module exports `build(g, ctx)`. `g` is the target's Gltf, after the draft's merge.
   - `ctx` gives the resolved params and lets, `unit`, the compiled draft's explainer (for its cameras), `out` (a
     work folder for bakes) and the tools' pins.
   - It returns `{ toggles, clips, anchors, stats? }`.
   - The target checks every toggle, clip and anchor it names, and applies the limits to the whole.
   - A spec with a Scienced builder targets Scienced only, as a solid part does. The stage's `form: builder` (an
     embedded stage builder, `hex-board`) is a different signature under the same form name. The schema tells them
     apart by a `target` field, or this one is named `gltf-builder`. That is the one naming decision left for the
     review.
8. **Geometry recipes** (`lib/engine/recipes/geometry.js`, pure JS): `helix`, `along`, `racetrack` and `fit`, ported
   from bubble-chamber's make_draft.py. Each is tested value for value against the pinned draft.
9. **`build.outputs` for a spec unit:** `visuals check` runs the target and compares the folder's files against the
   pins, as it does for a `kind: scienced` unit today. The unit keeps `kind: scienced` in the generated visual.json
   (a spec field `kind`), so the stage's verbs leave it alone.

**Built (feat/ve-petpix), and how it differs from the list above:**
- Items 3, 4 (placed, with `parent` and values worked out; `{ draft }`), 5 (`scienced.toggle`), 6 and 7.
  `scienced.layout: bare` also takes `generator`, `cameraIds: underscore` and `words`; the draft's own steps are
  `scienced.draft.steps` (the compiler reads them only: their framed cameras and the label anchors they place, in the
  order they first label a part, which is in the bytes).
- The naming decision: the escape is `form: gltf-builder`, not `form: builder` with a `target` field. A form's name
  says its signature; the stage's `builder` (design §3.1) embeds a library builder with its object and is a different
  thing. `{ id, role, form: gltf-builder, module, toggles, params }`; the module exports `build(g, ctx)` →
  `{ clips, anchors, stats? }`, and stats.json is its own output, written by the target.
- The `fit` recipe is still not built (the cameras are placed with the units' numbers, or the draft's); the `orbit`
  recipe is (build.mjs's `orbit()`).
- The gate counts a unit's code below its folder (a gltf-builder's module and what it imports from the unit, .py
  included) and the Scienced target's shared libs.
- The bare layout takes no grain parts, and the merged route's own layout still refuses the draft's fields.

## Order of work

1. Engine items 1, 2, 4 (placed and `fit`), 5 and 8. Then bubble-chamber's spec, value-compared with draft.json, then
   `visuals check` against the glb and explainer.json pins. draft.json is re-pinned in 1.0.1.
2. Items 3, 6 and 7. Then timepix-chip: its draft body as solids and motions, and build.mjs :92-700 as `world.mjs`.
   Check the three pins. It is not published, so a difference costs nothing outside the repo, but it is still
   explained.
3. pet-scanner, the same way, with `camera: { draft }` and `parent`. It is published, so its glb must stay
   3576adf3…. Otherwise it is a new version, and publishing it is the owner's call.
4. lhcb-mesh (§9.2): a grain spec with a `points` form. It needs the forms branch first.

## Risks

- **Scienced's compiler is in the bytes.** Every pin holds only at da3c6b3. Moving the pin moves every draft-built
  glb, for the specs and the hand builds alike.
- **Float paths.** A JS port of a Python generator gives the same values after rounding almost always, but that is
  not guaranteed. The value-compare test finds the cases where it does not. The fix is to round at the same points
  make_draft.py does. Pet's JS splats depend on V8's `Math`. Node 24 is pinned by major only, so a V8 change could
  move `sum.webp`.
- **Order is bytes.** Node, accessor and material order, the clip accessor sharing (first use wins) and the final
  meshopt pass (thresholds: 8 attributes, 24 indices) all follow call order. The `bare` layout must reproduce
  build.mjs's order exactly, so the module keeps build.mjs's code as it is, moved and not rewritten.
- **Material names.** `Gltf.merge` refuses a draft material whose name exists (`steel_metal`), and
  `Gltf.material` returns an earlier material of the same name. A builder module must not reuse the draft's names.
