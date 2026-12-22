# Exporting a visual to Scienced

`visuals export scienced <id>` turns a library visual into a Scienced explainer folder: the same grains the
talks draw, as a glTF Scienced's viewer loads. It is the presentation_tools side of the study "can the talks'
explainers go on Scienced" (owner, 14 Dec 2026). The contract was agreed with the Scienced study session
against Scienced `origin/main` 3eab8c4.

Nothing here publishes to Scienced or changes it. A folder goes there through Scienced's own routes:
- staff: `pnpm explainer:publish content/explainers/<slug> --owner <user>`, then Scienced's deploy;
- an owner's agent: `POST /api/v1/explainers` with `manifest` and `model`.

Both are Antanas's call.

## Commands

```sh
export PATH=~/micromamba/envs/outreach_talks/bin:$PATH
cd packages/visuals
node bin/visuals.mjs export scienced lhcb-shaded                      # → export/scienced/points/lhcb-detector/
node bin/visuals.mjs export scienced lhcb-shaded --route instanced    # the stock viewer, no hook needed
node bin/visuals.mjs export scienced globe --theme light              # normal blending on Scienced's cream page
node bin/visuals.mjs export scienced lis-module --check               # the scene.glb's sha256 against its pin
flock /tmp/slidev-stage-shots.lock node scripts/scienced-reference.mjs export/scienced/points/lhcb-detector /tmp/ref --gl d3d12   # a render of it
```

| option | default | |
|---|---|---|
| `--route points\|instanced` | points | how the grains are stored (below) |
| `--theme dark\|light` | dark | additive grains on the talks' black, or normal blending on the page |
| `--out DIR` | `export/scienced/<route>[-light]` | the folder's parent (gitignored) |
| `--presets a,b` | every preset | which camera presets become steps |
| `--max-grains N` | all (points), 36 000 (instanced) | a uniform thinning |
| `--mobile-grains N` | 120 000 | the `mobile` prefix's budget |
| `--slug S` | `visual.json` `export.scienced.slug` | the folder's name |
| `--pin`, `--check` | | record or compare the scene.glb's sha256 (`export.scienced.sha256["<route>-<theme>"]`) |

Routes exist for the data-driven visuals: `lis-module`, `lhcb-shaded`, `globe`. The pentaquark forms are
procedural (shader-animated). They have no route yet: their goldens are the stills. A visual gets a route by
adding a recipe to `lib/export/scienced.mjs` and an `export.scienced` block to its `visual.json` (slug, title,
groups, show per preset, sources, credits).

## The folder

| file | |
|---|---|
| `explainer.json` | manifest format 1 (see below) |
| `scene.glb` | the grains, the camera and label empties (see below) |
| `scene-contract.json` | the human-readable summary Scienced keeps beside hand-made scenes (no code reads it): stats, the hints below, toggle nodes, steps, the visual's version and its data and inputs with their sha256 |
| `share.jpg` | 1200×630, the first preset's golden (the stage's render on the GPU), for the directory card |
| `fallback/<preset>.jpg` | each preset's golden at 1600×900: for the talks, and for a viewer feature that does not exist yet (Scienced has no per-step image) |
| `NOTICE.txt` | the GPL-3.0 notice (lhcb-shaded); Scienced does not serve it, so the credits step carries it |

**The manifest:**

- `scene.model: "./scene.glb"`.
- `scene.toggle`: one node per group.
- One step per camera preset:
  - `camera { position: "cam_<preset>", target: "look_<preset>", fov: 54.8 }`. The stage frames 16:9 at a
    vertical 50°; Scienced frames 16:10 and keeps a step's fov vertical, so 54.8° keeps the stage's width.
  - `show`, the groups lit there.
- Then a closing `credits` step whose body is the attribution.
- `sources` hold the data's upstreams, with the licences in their titles. Scienced has no licence field, so
  credits go in both places.
- Titles, the summary and the step bodies are marked TODO: the text is written in Scienced.
- `shareStep` (the first step) is a source-folder key, not part of format 1:
  - zod drops it silently;
  - Scienced's publish script reads it only when there is no `share.jpg`;
  - the upload API takes it as a separate form field.
- Step ids are slugs of the preset names, unique, never `credits`. Node names have no `.` (three's
  `sanitizeNodeName` strips it).

## The scene.glb

- Binary glTF 2.0, metres, +Y up, the stage's frame divided by the visual's `scale`:
  - LHCb is real size, about 20 m along the beam;
  - the SciFi module end is about 0.75 m;
  - the globe has the object's radius in metres.
- Grains are thinned (if asked) and ordered with a seeded generator. Positions are quantised. Every attribute
  is meshopt-compressed. The same visual version and options give the same bytes, and the tests check each
  pinned export.
  - The pins hold across Node majors: made on Node 24, checked by CI on Node 22.
  - meshoptimizer is pinned exactly (0.25.0).
  - The stills (`share.jpg`, `fallback/`) are not pinned: ffmpeg's scaler may differ across CPUs.
- `extensionsRequired` holds only what Scienced allows: `EXT_meshopt_compression`, `KHR_mesh_quantization`.
  `KHR_materials_unlit` and, on the instanced route, `EXT_mesh_gpu_instancing` are used, not required.
- **points route:**
  - Each group is a node with one POINTS primitive.
  - POSITION is int16, normalised, with the node's translation and scale restoring metres. Its min and max
    are in int16 units: three scales a normalised accessor's bounds itself, and normalised bounds would
    shrink its bounding sphere 32 767 times and cull the cloud.
  - COLOR_0 is RGBA uint8: rgb the stage's colour in linear light (as three's `Color(hex)`), a the grain's
    brightness over `alphaScale`.
  - lhcb-shaded's lighting is baked into both: brightness ·mix(shade, 1, |n·L|)·(1 + edgeGain·edge),
    colour ·mix(0.8, 1.05, |n·L|). Edge grains are a sub-node of their own (`<part>_edges`, 0.75 the size)
    under the toggled `<part>` node.
  - A step that focuses one part: lhcb-shaded's `scifi`, LPPM's click; in the builder, uFocus = 1, which turns
    that part white at ×1.2, every other part ×0.12 and the person ×0.5. Scienced can show and hide nodes but
    not recolour them, so the focus is nodes of its own, hidden on the other steps:
    - `scifi_focus`;
    - `context`: every 8th grain of the rest at 8 × 0.12, the same light from fewer grains;
    - `person_dim`.

    They cost about 1 MB; `--no-focus` leaves them out (`visual.json` `export.scienced.focus`).
  - The beam pipe is left out, as the stage leaves it out.
  - lis-module's `lis_light` is the light injection system's light at rest, the `lis-module-pulse`
    companion's still: the block and its fibre a faint white line. The goldens include it.
- **instanced route:** each grain is an instance of an 8-triangle octahedron of the grain's diameter, with
  instance `_COLOR_0`.
  - three reads `_COLOR_0` as an RGB instance colour, so the grain's brightness goes into the colour
    (capped at 1: an approximation, since the stage's overlapping grains add up).
  - The material is unlit and opaque.
  - Thinned to 36 000 instances (288 000 triangles).
  - Scienced's stock viewer draws it as it is.
- The root has `extras.castShadow: false` (Scienced's stage honours it for the whole subtree), so no grain
  goes through the shadow pass.
- **Empties:** `cam_<preset>`, `look_<preset>`, and `label_<group>` at each group's centre for anchors an
  author adds.
- **LOD:**
  - Each primitive's grains are in 16 chunks. Each chunk is a uniform random subsample, Morton-sorted inside
    for compression.
  - So any prefix at a chunk boundary is a uniform thinning. `lod` lists the boundaries.
  - `mobile` is the last one within the `--mobile-grains` budget's share; a viewer calls
    `setDrawRange(0, mobile)`.

### The extras the viewer's grains hook reads (agreed spelling)

On a POINTS node (or its parent, when a mesh loads as a group), `extras.grains`:

| key | |
|---|---|
| `size` | the grain's diameter in metres (world space, size-attenuated): the stage's `size·72/900·2·tan(fov/2)/scale` |
| `sizeUnit` | `"m"`, the only unit; anything else falls back to the stock look |
| `maxSize` | the stage's cap in px on a frame 900 high (lis-module 48, lhcb-shaded 10, globe 14) |
| `blend` | `additive`: `(rgb·a·disc)^2.2` as linear light, One/One (the stage's FRAG); `normal`: rgb as colour, a·disc as opacity. Both with depthTest on and depthWrite off: the stage draws additive grains without a depth test, but in the export the globe's inner sphere has to hide the far side |
| `alphaScale` | brightness = COLOR_0.a × alphaScale (an additive grain may pass 1) |
| `near` | `[m0, m1]`: grains fade in over this camera distance, the stage's near fade in metres |
| `twinkle` | the stage's amplitude a (0.14): tw = 1 − a + a·sin(t·(0.6 + 1.2·seed) + 40·seed), its seed from `gl_VertexID`; tw scales both size and brightness; still (reduced motion, paused) it holds at 1 − a, not 1 |
| `cover` | the stage's `min(1, ps²)` sub-pixel dimming |
| `lod`, `mobile` | above |

On the root node, `extras`:
- `stageBackground` (`#050507`, dark theme only): the stage's background instead of the page colour;
- `fog: false`;
- `toneMapping: "aces"`, `exposure: 1.05` (dark theme only): the stage's renderer (space.js), in place of
  Scienced's Neutral;
- `visual: "<id>@<version>"`.

**How the hook draws them** (as prototyped in Scienced's spike):
- Additive grains accumulate in linear light in a HalfFloat target (4× MSAA). Tone mapping and sRGB are
  applied once, on a full-screen quad. Encoding each grain before blending made the picture about 3× too
  bright.
- With a `mobile` prefix drawn, each grain's brightness is multiplied by (total/drawn)^(1/2.2), since a grain
  emits (rgb·a)^2.2. Then the thinned cloud keeps its light: LHCb's prefix gives a mean luma of 6.2 against
  7.2 in full, and 2.7 without the factor.
- `scripts/scienced-reference.mjs` does the same accumulation and tone mapping.

## What Scienced's viewer needs

- **Today's viewer** (stock three r186 `GLTFLoader` + `MeshoptDecoder`, no custom shaders):
  - The **instanced route** loads and draws as is: small flat octahedra in the stage's colours, under
    Scienced's lighting, fog and page colour.
  - The **points route** loads, but as 1 px dots (`PointsMaterial`, `sizeAttenuation: false`). That is
    degraded, but it loads, and it is what shipped iOS builds will show.
- **The grains hook** is a small change in `packages/explainer-scene/src/stage.ts`, `setModel`, and the fog
  and background. The Scienced study prototypes it locally. Nothing lands without Antanas.
  - It swaps each `THREE.Points` that has `userData.grains` for a round point-sprite `ShaderMaterial` per the
    table above.
  - It applies `stageBackground` and `fog: false`.
  - It calls `setDrawRange(0, mobile)` on iOS.
  - `scripts/scienced-reference.mjs` is this repository's reference of the same hook. It has no fog and
    holds the twinkle still. Its renders match the talks' goldens in framing, structure and, where the
    stage has no bloom, brightness.
- **Light theme:** Scienced's page is cream (#faf7f0) or dark (#12110e), and its fog fades to it. Additive
  grains on cream do not read. `--theme light` writes normal blending with the colours darkened (LHCb reads
  as an ink drawing; the globe's inner sphere turns a shade under the page). It is a different picture from
  the talks'.

## Sizes (14 Dec 2026, 1.0.0 of each visual)

| visual (slug) | route | scene.glb | grains | mobile prefix (decoded) |
|---|---|---|---|---|
| lhcb-shaded (lhcb-detector) | points, dark | 4.75 MB | 582 855 (with the focus nodes) | 109 278 (1.31 MB) |
| | points, dark, `--no-focus` | 3.74 MB | 451 360 | 112 840 (1.35 MB) |
| | points, light | 4.57 MB | 582 855 | 109 278 (1.31 MB) |
| | instanced | 0.48 MB | 35 999 (288k triangles) | all |
| lis-module (scifi-light-injection) | points, dark | 0.97 MB | 165 781 (with the LIS light, `lis_light`) | 113 970 (1.37 MB) |
| | instanced | 0.42 MB | 36 001 | all |
| globe (lhcb-collaboration-globe) | points, dark | 0.38 MB | 62 267 + inner sphere | all (0.75 MB) |
| | instanced | 0.42 MB | 36 000 | all |

Scienced's limits:
- 12 MB is the hard cap on a model;
- authored scenes are 0.6–4.6 MB, and the study suggests ≤ 4 MB;
- a mobile prefix of ≤ ~1.5 MB decoded.

## Not carried over

- **Animation:** the stage's forms move in shaders: the detector's light front, the LIS pulses, the globe's
  spin and arcs drawing, the twinkle. A glTF clip can move nodes, not grains.
  - The export is the settled picture of each preset.
  - The globe is held at the object's `lon`, so the `arcs` preset, where the stage turns it to `focusLon`,
    is framed differently.
- **The stage's render chain:** bloom, vignette and grading. On d3d12, with the reference hook, mean luma
  (golden against export):
  - LHCb side: 3.8 against 4.7;
  - the LIS end: 12.4 against 12.2;
  - the SciFi focus: 11.8 against 2.0 (the golden's glow is bloom);
  - the globe's Europe: 11.8 against 3.9 (its halo is bloom).
- **The globe's ocean:** the stage's faint body lattice with its rim glow (`ocean` 0.06) is replaced by the
  dark inner sphere.

  Scienced's study measured the same in its own runtime.
- **The lhcb plugin's companions:** the cradles (`supports`) and the cavern floor are procedural builders
  with no recipe yet. They are not in the export.
- **Text:** labels, counters, facts. These are authored in Scienced (the `label_<group>` empties are
  there for them).

## From a scene spec

A spec unit (`<id>/scene.yaml` with `scienced` in its `targets`) is exported by the engine's Scienced target,
`packages/visuals/lib/engine/targets/scienced.mjs` (design: `docs/superpowers/specs/2026-12-16-visual-engine-spec-design.md`
§6, §6.1). The command, the options and the folder are the ones above: `visuals export scienced <id>` routes a
spec unit to the target.

```js
import { buildSpec, exportSpec } from 'slidev-addon-visuals/lib/engine/targets/scienced.mjs'
const { dir, manifest, contract } = await exportSpec('packages/visuals/lhc-fcc-rings', { out: '/tmp/x', theme: 'dark', route: 'points' })
```

**Where the model comes from.** The grains are the compiler's at tier 0: the ones the stage draws and
`scene.lock.json` pins, computed in Node. No data file is involved. They go through the same encoder as a
data-route visual (`encodeScene`): the same routes, themes, LOD chunks, mobile prefix and `extras.grains`. The
whole model is then written by `lib/scienced/gltf.mjs`, the writer pet-scanner and timepix-chip use, and is
compressed once at the end.

| spec | in the folder |
|---|---|
| a grain part `p` | the POINTS node `<unit>_p`. A part whose grains have more than one size gets a sub-node per size (`_s0`, `_s1`, …), since the hook draws a node at one size. |
| look `grains` | `extras.grains`: maxSize 48, near `[1.5, 5] × unit` m, twinkle 0.14, no `cover`. These are the stage's `PLACE`. |
| a solid part (`form: solid`) | `<id>.draft.json`, Scienced's Explainer Draft format 1 with lengths × `unit`. The pinned checkout compiles it (`pnpm explainer:compile`) and its nodes are merged as `<unit>_<part>`. |
| every part | a toggle |
| an anchor `a` | the empty `label_a`, for a step's labels |
| a state's `swing` | the clip `swing_<k>` on `<unit>_swing`, at the pivot: ±deg about the vertical, one period, from rest. A step whose state swings plays it. |
| a preset | a step, with `cam_<preset>` and `look_<preset>` at the root (outside the swing) at the pose of the path's last key, and fov 54.8° |
| the bus value a preset sets (`steps: { <name>: k }`) | the step's `show`: the parts the state at k shows |
| a preset's `text` | the step's title, body, facts and labels. Without `text` the step gets TODO placeholders, and a label list defaults to the spec's `labels`. |
| `scienced.unit` | metres per object unit (default 1). Scienced's camera sees 0.01–500 m and a draft spans 0.05–400 m. |

The root node `<unit>` carries `visual`, `stageBackground`, `fog: false`, `toneMapping` and `exposure` (on the dark
theme). Scienced reads these from a top-level node.

`scene-contract.json` adds:
- `motions`: what is exported at rest or left out. Covered: orbit and travel of grains (at t = 0, with the orbit's
  flicker baked in), the swing's ease-in and settle, timelines, snaps, fades, and camera paths (their last key).
- the spec's sha256;
- the unit;
- the steps with their presets and bus values.

**Pins.** `--pin` writes scene.glb's sha256 into `scene.yaml` under `scienced.sha256["<route>-<theme>"]` as a line
edit, so comments and flow lists stay as written. It then compiles the unit again, so `visual.json` carries the pin
under `export.scienced`, where `--check` and `test/export.test.mjs` read a data-route visual's pins. The model does
not depend on the spec's text, its pins or its sha256, so pinning or rewording a step leaves its bytes as they are.

**Limits.** These are checked in two places:
- the schema, on a spec with `scienced` in `targets`: at most 32 parts, at most 4 facts and 8 labels in a preset's
  `text`, a title of at most 120 characters, a body of at most 4000, a swatch name on a solid part. A solid part
  also requires a Scienced-only target.
- the export: at most 32 toggles and 40 steps; at most 8 labels, 4 facts, 32 shown nodes and 16 clips a step; node
  names `^[A-Za-z0-9_-]{1,64}$` (with the `<unit>_` prefix); at most 12 MB.

### A whole draft (`scienced.compile: draft`)

A spec can be one Scienced draft and nothing else: Scienced's compiler writes explainer.json and scene.glb, and the
target adds nothing to either. bubble-chamber is built this way (since 1.0.1; 1.1.0 adds `scienced.stage`).

| spec | in the draft |
|---|---|
| a part (`form: solid`, every part) | a draft part: its keys as the spec writes them, in its order (not `role` or `form`); with `scienced.round: n`, every number rounded to n decimals as Python's `round()` does |
| `motions: [{ id, duration, tracks }]` | the draft's motions, as worked out (not rounded); a track is `spin`, `swing`, `bob`, `pulse` or `travel` on a part |
| a preset | a step `{ id: <preset>, title, body, camera, show, play, labels, facts }`, in `scienced.presets` order (default: every preset) |
| a preset's `camera` | placed `{ position, target (a point or a part), fov 15–90 }`, or framed by Scienced `{ focus, view, orbit, zoom }`; without one, a pose (`at`, `dist`, `yaw`, `pitch`) is placed at fov 54.8° |
| `text.show`, `text.play` | the step's show (parts) and play (motions); a part in any step's show appears only in the steps that list it |
| `text.labels: [{ part, text }]` | the step's labels; Scienced places `label_<part>`. A place for a label is an empty `shape: group` part |
| `scienced.title`, `summary`, `sources`, `ground` | the draft's |
| `scienced.stage: { background, fog, toneMapping, exposure }` | the model's own backdrop (also in the bare layout): an empty `stage_look` at the root of `scene.glb` with the extras Scienced's viewer reads from a top-level node (`stageBackground`, `fog: false`, `toneMapping`, `exposure`). The explainer is then drawn on that colour on the light page and the dark one. A viewer without that reader (the iOS app up to 1.0.1) draws the page's colour, so the model has to read on cream too. The merged route refuses it: its root carries the talks' backdrop on the dark theme |

Numbers can be written out, computed (`{ add: … }`, a `$let`) or given by a geometry recipe
(`lib/engine/recipes/geometry.js`), wherever a let, a part or a motion takes a point or a path:

| recipe | gives |
|---|---|
| `polar { r, deg, y }` | `[r cos a, y, r sin a]`, the azimuth from +x toward +z |
| `helix { p0, heading, radius, charge, slope, length, radiusEnd, n, byAngle, clip: { radius, y: [lo, hi] }, reverse }` | a charged track in a field along +y, stepped 2 mm at a time and sampled at n points |
| `along { path, fraction }` | the point a fraction of the way along a polyline (lengths by Python's `math.dist`) |
| `entry { radius, y, z, inset }` | where a line along +x enters a cylinder about the y axis |
| `racetrack { y, z, half, radius, seam }` | a stadium in the x-y plane |
| `shift { of, plus \| minus }`, `join { paths }`, `affine { of, rows }`, `extreme { of, axis, end }` | a point or a path moved, joined, laid into another plane, or its lowest point along an axis |

The draft is written with one space an indent, characters past ASCII as `\uXXXX` and −0 as `-0.0` (a −0 in a part's
place is a −0 in the model). Integer-valued numbers are written as JavaScript writes them: `2`, not Python's `2.0`.

A kind-scienced unit made from a spec says so in `visual:` (`kind: scienced`, `bake`, `build.outputs`, `scienced`,
`goldens`); the compiler copies them into visual.json, so `visuals check`, `bake`, `shot` and `diff` work as for any
Scienced unit. Its bake is `node lib/engine/targets/scienced.mjs <unit> <out>` (draft.json, explainer.json, scene.glb).
`visuals export scienced ID` writes the folder (explainer.json, scene.glb, `<id>.draft.json`, scene-contract.json
with each file's sha256 against the build's pins, share.jpg and fallback/ from the goldens); `--check` fails unless all
three are the pinned bytes. Its pins are written in scene.yaml (`visual.build.outputs`), by hand: `visuals bake --pin`
refuses a spec unit. The gate holds a Scienced-only spec to Scienced's limits and its own `budget` (parts, motions,
triangles, bytes; the model is built), and skips its probe with the reason.

**bubble-chamber 1.0.1** (16 Dec 2026): 160 solid parts, 14 motions, 14 steps, from 588 lines of scene.yaml.
explainer.json and scene.glb are 1.0.0's bytes, the model published as version 1. draft.json is re-pinned: 54
integer-valued floats and 7 last digits in one motion's path, where V8's `sin`/`cos` differ from glibc's
(bubble-chamber/CHANGELOG.md). `lib/scienced/check.sh` passes, and its four goldens are the same (mean |Δluma| 0.00).

### The bare layout (`scienced.layout: bare`) and its escape (`form: gltf-builder`)

The merged route laid out as a unit's own build.mjs laid its model, so a unit moved from one keeps its bytes.
pet-scanner, timepix-chip (since 1.0.1) and touch-screen are built this way. In this order:

1. **The draft**: the solid parts (their keys as the spec writes them, in its order: Scienced's compiler shares a
   mesh between parts whose fields but their places are the same JSON), the spec's `motions`, and
   `scienced.draft.steps`, steps only the compiler reads. The pinned checkout compiles it and its glb is merged
   first, whole: no `<unit>` root, no `<unit>_` prefix.
2. **The escape**: each `gltf-builder` part's module, in spec order, writing into the same model
   (`lib/scienced/gltf.mjs`), whose generator string is `scienced.generator`.
3. The modules' **clips**, in the order they made them.
4. **A step a preset**, in order: its camera's `cam_<id>` and `look_<id>` empties (with `scienced.cameraIds:
   underscore`, the id's hyphens as underscores), then its text.
5. `explainer.json` `{ format, title, summary, scene: { model, toggle }, steps, sources }`, with no `shareStep` and
   no credits step; `scene.glb`; and `stats.json` when a module gives its stats.

| spec | in the model and the manifest |
|---|---|
| `scienced.draft.steps: [{ id, camera, show, play, labels: [part…] }]` | the draft's own steps: the compiler frames their cameras (`{ focus, view, orbit, zoom }` or placed) and places `label_<part>` on each part they label, in the order they first label it |
| a part `{ form: gltf-builder, module, toggles, params }` | the module's `build(g, ctx)` → `{ clips, anchors, stats? }`. `ctx`: `params` (worked out), `vars` (the lets), the compiled draft's manifest and steps, `work` (a folder for bakes), `log`. The build checks that every toggle, clip and anchor it names is there |
| a preset's `camera: { position, target, fov, parent? }` | placed in `parent`'s frame (a node a module made; default the root); the values may be references, expressions or recipes (`orbit`) |
| a preset's `camera: { draft: <step> }` | the camera the compiler gave that draft step, at the root, rounded to 4 decimals; fov 45° where it has none |
| `text.show`, `text.play` | the step's show (nodes of the toggle list) and play (the draft's motions and the modules' clips) |
| `text.labels: [{ part, text }]`, `[{ anchor, text }]` | `label_<part>` (a draft step must label that part) or `label_<anchor>` (a module made it) |
| `scienced.toggle` | the manifest's toggle list, in this order (default: the show lists, in the order they first name a node) |
| `scienced.words: [fewest, most]` | the unit's own rule on a body's words (40 to 110 for the two units, as their build.mjs had it) |

The bare layout takes solid and gltf-builder parts only (grains need the merged route's own root), metres (`unit:
1`) and no anchors. A gltf-builder part is the escape: what a spec cannot say yet, kept as the unit's own code. The
gate counts it as code (every .js, .mjs and .py file in the unit's folder and below), so a change to it goes to
review. The form is named `gltf-builder`, not `builder`: the design's stage `builder` (an embedded library builder,
§3.1) has another signature, and one name a signature keeps the schema plain.

The bake is the same command (`node lib/engine/targets/scienced.mjs <unit> <out>`: explainer.json, scene.glb,
stats.json), and `visuals export scienced ID --check` compares the build's files with the pins (the folder also holds
`<id>.draft.json`, the draft, which `lib/scienced/check.sh <folder> <draft>` reads with Scienced's draft reader).

**pet-scanner 1.0.1 and timepix-chip 1.0.1** (16 Dec 2026): each a spec and one escape (`world.mjs`, its build.mjs's
code moved as it was). Their explainer.json, scene.glb and stats.json are 1.0.0's bytes; pet-scanner's scene.glb is
the model published as version 1 (3576adf3…). `lib/scienced/check.sh` passes on both. timepix-chip's six goldens
are the same (mean |Δluma| 0.00), and pet-scanner's overview, many-lines and reconstruction. Its a-module,
photodetector and pet-ct, whose clips are moving when the capture takes them, differ by 0.06–1.11 (mean |Δluma|,
within the tolerances) and by a different amount each shot: two shots of the same bytes differ as much (0.15, 0.16
and 0.71 between two runs), since the capture waits 1.8 s of wall-clock time and catches a clip a few frames apart.

**lhc-fcc-rings 1.0.1** (16 Dec 2026, points, dark):
- scene.glb is 659 520 B: 630 KB of grains, 13 KB of JSON and a 0.4 KB clip.
- 131 474 grains in 8 parts, with a mobile prefix of 115 039. 32 nodes. 3 steps plus credits, one clip (`swing_2`).
- On light: 653 092 B. Instanced: 330 772 B with 35 999 grains.
- The Khronos validator reports 0 errors and 0 warnings.
- A render in Scienced's own runtime on d3d12 (`lib/scienced/journey.mjs --mode stills`, steps `clip-end`, `look`,
  `drift`; also `scripts/scienced-reference.mjs`) matches the golden `look` in framing and structure: both rings,
  the eight shafts, Point 8, the lake and the border. The differences are the 16:10 frame (a little more above and
  below) and no bloom (the stage's halo round Point 8 and the FCC's dashes).
- `lib/scienced/check.sh`: manifest, glb, references and size pass. The text check fails because the TODO
  placeholders are still there, which is by design: the text is written in Scienced.

**Against the data route.** globe 2.0.0, the data-route unit closest to it, exported today:
- 944 976 B, 142 959 grains in 12 groups, 32 nodes.
- The differences:

| | data route (`RECIPES`, e.g. globe) | spec target |
|---|---|---|
| grains from | a data file on the visuals-data release, and a hand-written recipe that repeats the builder's shader at rest | the compiler, in Node: the same code as the stage. No recipe and no data file. |
| writer | `lib/export/glb.mjs`, each accessor compressed as written | the same encoder unpacked, merged by `lib/scienced/gltf.mjs` and compressed once. The layout differs but the encoder is the same. |
| root | `<id>` with the stage extras and `castShadow: false`. Cameras and labels hang under it. | `<unit>` with the stage extras. The grains are under `<unit>_grains` (`castShadow: false`), solids and anchors under `<unit>_body`, and the cameras at the scene root. |
| steps | every preset (or `--presets`), show from `export.scienced.show` | `scienced.presets`, show from the spec's states |
| text | always TODO | the preset's `text`, or TODO |
| motion | none (the settled picture) | the swing as a clip; everything else listed in `motions` |
| solids | none (the globe's inner sphere is a hand-made mesh) | Scienced's draft, compiled and merged |
| pins | `visual.json` `export.scienced.sha256` | `scene.yaml` `scienced.sha256`, carried into the generated `visual.json` |
| focus nodes | lhcb-shaded's `<part>_focus`, `context`, `person_dim` | not yet: no spec feature recolours a part a step |
