# The visual engine: scenes as specs

16 Dec 2026. Branches: `feat/visual-engine` from `visuals-v0.9.0` (the library) and
`fix/engine-rc9` from `feat/engine-v1` (the stage, v1.0.0-rc.8 plus one docs commit).
It builds on the visual library (`2026-12-13-visual-library-design.md`, the "library spec").

The owner, 15–16 Dec: "After lppm is finished see what new tooling decisions can be handed over
to tools … Any chance we could reduce load on [the design model] in the future (make this more like an engine
which even a simple model can script or something?) I just don't want tokens to go to waste and
things to be reproducible and build on top of the ones before"; "After the current sessions are
all complete implement the engine plan". The standing design steer (15 Dec): show the principle
as a simplified, photorealistic schematic (like World of Particles' PET ring); no full
environments or scenery; anything added for atmosphere comes out.

## 1. What goes wrong today

A unit of the library is a hand-written builder of 180–525 lines. Each one repeats the same
pieces with small differences:

- a seeded generator: mulberry32, copied into `lhc-fcc-rings`, `pentaquark-channels`, `globe`;
- a grain material: `lib/grains.js`'s `PLACE`, the stage's `GRAIN_GLSL`, globe's own `disc()`;
- a step fade, a `turn` or `swing`, a hidden warm-up for the first frames, pins sent from
  `onBeforeRender`, thinning by tier, an `api.busy`;
- one-off timelines: the institutes lighting from CERN outward, channels rising by status,
  packets on arcs.

Every new scene starts from a copy and needs the design role at high effort and an xhigh review, because
its whole content is code. The LPPM sessions also spent many turns on wiring that no check
catches (`harvest-lppm.md`, items W1–W3).

## 2. The idea

A scene is data. Code is written once, as a small set of **primitives** (forms of grains),
**looks** (shaders), **motions** and **recipes**, each reviewed once. A scene names its parts,
looks, cameras, steps and labels in a **spec** (`scene.yaml`). A compiler checks it and builds
it for two targets: the talk stage and Scienced.

| layer | what | written by | reviewed by |
|---|---|---|---|
| primitive, look, motion | JS module in `lib/engine/` (pure functions; a look is a shader pair) | design, high (new); engine, high (moved from a builder) | xhigh review |
| recipe | a parametrised fragment of spec (`lib/engine/recipes/*.yaml`) | compose | the checks (§7) |
| scene spec | `<unit>/scene.yaml` | compose, by editing | the checks (§7); the owner looks at the goldens |
| compiler, targets, checks | `lib/engine/*.mjs`, `bin/visuals.mjs` | engine, high | xhigh review |

A spec that passes every check in §7 needs no xhigh review.

## 3. The spec

One file per unit, `<unit>/scene.yaml`, validated by `lib/engine/scene.schema.json`
(JSON Schema 2020-12). An example, the `lhc-fcc-rings` scene as migrated (§9):

```yaml
spec: 1
id: lhc-fcc-rings
version: 1.0.1
title: The LHC and the proposed FCC under the land round Geneva
licence: …           # as visual.json
credit: Map data © OpenStreetMap contributors; Natural Earth
type: lhc-fcc-rings   # the stage type it registers (a talk's object keeps working)
name: rings           # the step bus name, the pins' `of`
seed: 7
rng: shared           # one random stream through the parts, in order (§3.2)
thin: { ref: 300000, power: 0.5 }   # count × min(1, budget/ref)^power at a tier

inputs:
  map: { path: input/accel_map.json, sha256: a6619a1c…, licence: ODbL 1.0 …, provenance: … }

params:               # the object's fields a talk may set (defaults); `$name` refers to one
  scale: 2.2
  depth: 0.08
  lhcDepth: 100
  fccDepth: 200
  lap: 14
  fccColor: '#ff9a5c'

frame:                # how input coordinates become the object's frame
  map: { east: x, north: -z, scale: $scale }

parts:
  - id: lines
    role: context
    form: polylines           # primitive
    from: map.lines           # input path; each line's own grains, color, alpha, width, dash
    grains: { per: grains, factor: 1.3 }
    size: 2.0
  - id: ground
    role: context
    form: disc-fill
    centre: map.rings.0.c
    radius: { add: [map.rings.0.r, 6] }
    count: 42000
    color: '#8fa8e8'
    alpha: 0.2
    size: 1.4
  - id: fcc
    role: principle
    form: ring
    centre: map.rings.0.c
    radius: map.rings.0.r
    depth: { mul: [-$fccDepth, $depth] }
    dash: { count: 90, duty: 0.55 }
    count: 26000
    color: $fccColor
    size: 2.6
  - id: beams
    role: principle
    form: ring
    radius: map.km
    depth: { mul: [-$lhcDepth, $depth] }
    count: 22000
    motion: { orbit: { lap: $lap, lanes: [{ dir: 1, color: '#9cc4ff', offset: 0.22 }, { dir: -1, color: '#ffffff', offset: -0.22 }], trains: 18 } }
  # … the LHC tunnel, the shafts (form: column), the cluster at Point 8

anchors:              # named places, in the object's frame or on a part
  p8:      { part: shafts.p8, at: middle }
  lhc:     { map: [-0.95 km, 0.45 km], depth: lhc }
  …

steps:                # the bus value → what shows; fades in world seconds
  0: { show: none, fade: 0.8 }
  1: { show: all, fade: 0.8 }
  2: { show: all, swing: { deg: 7, period: 96, ease: 12, pivot: centre } }

labels:               # words pinned to anchors, drawn by <VisualLabels> as HTML
  - { anchor: lhc, text: LHC, side: left }
  - { anchor: fcc, text: FCC, side: right }

presets:              # cameras: as visual.json's, plus generated paths (§3.4)
  look: { at: [10.56, -10.024, 44.912], dist: 61.317, yaw: 20.478, pitch: 31.384, steps: { rings: 1 } }
  after:
    path: { recipe: ease-out, from: clip-end, to: look, over: 24, keys: 20, lead: 1.2 }
    steps: { rings: 2 }

budget: { grains: 113000, drawCalls: 1, frameMs: { weak: 4, strong: 1 } }
```

### 3.1 Parts

A part is `{ id, form, role, look?, motion?, show?, … }`; the rest are the form's own
parameters. Each form is a pure function `(params, rng, env) → GrainSet`: typed arrays of
position, colour, size, alpha, seed, a motion kind and four motion floats, and optionally a
normal and an edge flag. No three.js in a form, so the same code runs in the browser (the stage)
and in Node (the checks, the Scienced export, the lock file).

The first forms are the ones the library already draws:

| form | grains on … | from |
|---|---|---|
| `points` | a data input's points (Int16 / Float32, with parts) | lis-module, lhcb-shaded, globe |
| `polylines` | lines from an input, dashed or not, with jitter | lhc-fcc-rings, globe coasts |
| `ring`, `arc` | a circle or great/small-circle arc, dashed, with lanes | lhc-fcc-rings, globe arcs |
| `disc-fill`, `box-fill`, `sphere-fill`, `shell` | an area or volume, even or Gaussian | lhc-fcc-rings ground, pentaquark skins |
| `column` | a vertical line (a shaft) | lhc-fcc-rings |
| `cluster` | a Gaussian knot | lhc-fcc-rings P8, pentaquark quarks |
| `tower-field` | a table's rows as towers, height and colour by a class | pentaquark-channels |
| `packets` | travelling bunches along a part's path, with a tail | globe arcs, lis-module pulses |
| `glyph-panel`, `label` | HTML, not grains: labels and panels pinned to anchors | the label components |
| `builder` | an existing library builder, embedded with its object | the escape hatch (`hex-board`) |
| `gltf-builder` | none: a unit's module writes glTF into the Scienced model (`scienced.layout: bare`) | the Scienced target's escape (pet-scanner, timepix-chip; §6.1) |

`role` is required: `principle` (the thing explained), `context` (what places it: a ground line,
a coast), `label`. `atmosphere` is not a valid value; the lint (§7.6) also judges `context`.

### 3.2 Determinism

- `seed` and `rng` fix the randomness. `rng: shared` gives one mulberry32 stream that the parts
  read in order, then the per-grain seeds: the order a hand-written builder drew in, so a
  migrated unit can give the same grains bit for bit. `rng: part` (the default for new scenes)
  seeds each part from `hash(seed, id)`, so adding a part does not move the others' grains.
- `visuals compile ID` writes `scene.lock.json`: per part, per tier, the grain count and the
  sha256 of its arrays. It is a golden that needs no GPU, compared exactly, in CI.
- Inputs are pinned by sha256; the compiler refuses a mismatch.

### 3.3 Looks

A look is a vertex/fragment pair with named uniforms. A scene's parts share a draw call per look
in use. The first looks:

| look | what | from |
|---|---|---|
| `grains` | soft additive disc, slow shallow twinkle, near fade | `lib/grains.js` `PLACE` |
| `crisp` | a disc with a one-pixel edge, sub-pixel coverage | globe 2.0.0's `disc()` |
| `schematic` | lit grains: a key light on the normal, edge gain, no twinkle (the photoreal schematic) | lis-module 1.2.0, lhcb-shaded |
| `glow` | a wide soft halo for packets and hot cores, capped in size and in summed light | globe's sparks, lis pulses |

Motions are shader branches selected per grain: `still`, `orbit` (round a ring, by lane),
`travel` (along a part's path, with a head and a tail), `swing` (the whole form, ± degrees), and
`reveal` (a grain's arrival time, for timelines).

### 3.4 Cameras

`presets` keep the library's format (`{ at, dist, yaw, pitch, path?, steps?, clicks?, note }`;
`visuals pose` and `<VisualAfterClip>` read them). A `path` may instead be a generator the
compiler expands into explicit keys, so the stage needs no change:

- `ease-out { from, to, over, keys, lead }`: the clip→live hand-off (first key twice at 0 s);
- `orbit { around, deg, period }`, `dolly { from, to, over }`;
- `journey { stops: [preset…], dwell }`: the zoom-in (PET ring → crystal → photon pair).

### 3.5 Steps and timelines

The bus value selects a state: which parts show, their fades, the form's `swing`. A state may
carry a `timeline`: `[{ at: s, show: part | part.where(class=observed), over: s }]`, played on
each arrival at that step, with `api.busy` true until its last entry ends (so shots and the
cover wait). `clicks` on a preset map a slide's clicks to steps, as in the preview deck.

### 3.6 Labels

`labels` are words pinned to anchors, drawn as HTML by one component, `<VisualLabels of="<name>"
unit="<id>">`, which reads the compiled spec. A label can `rise-with` a part (it comes up with
its tower), carry `side`, `class` and a `legend`. This replaces `PentaquarkChannelLabels` and
`AugustasLabels` as data; `<VisualPin>` stays for one-off words in a deck.

### 3.7 Budgets and data

`budget` states grains at tier 0, draw calls and GPU frame times on the weak proxy and the strong
GPU. `thin` says how a part's count falls with the tier. Large data (`points` inputs) stays on the
`visuals-data` release, pinned and fetched as now.

### 3.8 Recipes

A recipe is spec with parameters, expanded by the compiler (`use: <recipe>` with `with: {…}`).
The ones the talks keep asking for:

| recipe | expands to | first use |
|---|---|---|
| `clip-handoff` | a preset at the clip's last view, an `ease-out` path, a `drift` preset, step 2 = swing | lhc-fcc-rings |
| `zoom-journey` | a `journey` path through presets, a part revealed per stop | pet-ring (Scienced) |
| `sequence-light` | a timeline lighting nodes in an order (by distance from a hub, or a list), a spark each | globe institutes |
| `tower-field` | a `tower-field` part, its labels rising with each tower, a legend | pentaquark-channels |
| `portrait-board` | an embedded `hex-board` builder with a board from the deck's options | LDFK, LPPM team |
| `packets-on-arcs` | arcs from a hub, packets travelling on them, a pin at each end | globe projects, lis pulses |

## 4. The compiler

`node bin/visuals.mjs compile ID` (and `compile --all`, `compile --check`):

1. Read `scene.yaml`; expand recipes and `$param` references; validate against the schema.
2. Check inputs by sha256; resolve input paths (`map.rings.0.c`).
3. Run every part's form in Node at each tier; write `scene.lock.json` (§3.2).
4. Write `scene.json` (the normalised spec, the browser's import; embedded inputs inline) and
   **generate `visual.json`** from it (`spec: "scene.yaml"`, version, builders, object, steps,
   presets with paths expanded, budget, inputs). Every existing verb (`preview`, `shot`,
   `golden`, `diff`, `validate`, `export scienced`, `pose`) keeps working unchanged.
5. `validate` fails when `scene.json` or `visual.json` is older than `scene.yaml` (a hash of the
   source is recorded in both).

A spec unit's `builder.js` is three lines:

```js
import scene from './scene.json'
import { specUnit } from '../lib/engine/stage.js'
export const { install, VERSION, layout } = specUnit(scene)
```

## 5. Target: the talk stage

`specUnit(scene)` registers one builder under `scene.type` with `fields: ['pos', 'name']`. At
build it runs the forms (with the tier's thinning), makes one `Points` per look, compiles each
look's shader with the motions in use, and returns the stage's parts: `group`, `update(t)` (fades,
timelines, swing, uniforms), `api.busy`, `anchors`, `frameScale`, `dispose`. It warms hidden for
three frames, sends pins (`slidev-visuals:pin`) and a label's `levels`, and guards every object
field with `sane()`. Nothing in the stage changes for this target.

## 6. Target: Scienced

`visuals export scienced ID` already writes an explainer folder from a stage visual's data
(`docs/visuals/scienced-export.md`). For a spec unit it takes the grains from the compiler in
Node instead of from a data file: each part becomes a toggle node `<id>_<part>` (POINTS with
`COLOR_0`, quantised, meshopt), presets become `cam_<preset>`/`look_<preset>` empties, steps
become node sets, labels become anchor empties, and the `explainer.json` skeleton gets a step per
preset. Motions that the stock viewer cannot draw (orbit, travel) are exported at their rest pose
and listed in the contract.

### 6.1 Aligned with Scienced's draft

Scienced has its own scene language, the **Explainer Draft** (`packages/core/src/explainers/draft.ts`
at the pinned checkout da3c6b3; compiled by `pnpm explainer:compile`): solid parts (`box`,
`sphere`, `cylinder`, `cone`, `torus`, `capsule`, `tube`, `arrow`, `group`) with a palette swatch
and a finish, motions (`spin`, `swing`, `bob`, `pulse`, `travel`) as glTF clips, and steps with
`show`, `play`, `labels: [{ part, text }]`, `facts` and a placed camera. pet-scanner and
timepix-chip already build "one world, two models": a draft for the body, compiled by Scienced,
merged with hand-built nodes. The spec takes the draft's vocabulary wherever the two meet, so one
spec names the same things in both places:

| spec | Scienced draft / manifest | note |
|---|---|---|
| part `id` | part `id`, node `<unit>_<id>` | ids follow the draft's `^[a-z][a-z0-9_]{0,39}$` |
| solid part: `shape: box \| sphere \| cylinder \| cone \| torus \| capsule \| tube \| arrow`, `finish` | the draft's part, as is | on the stage drawn as grains on the surface with the `schematic` look |
| `color` as a swatch name (`steel`, `cobalt`, `sky`, …) or hex | the 16 swatches only | hex is allowed on grains; a solid part takes a swatch |
| grain part (`points`, `ring`, …) | a POINTS node with `extras.grains` (the grains hook) | not expressible in the draft: written into the glb beside it |
| motion `spin`, `swing`, `bob`, `pulse`, `travel` | the draft's tracks of the same names → clips | `orbit` exported at rest; `travel` of grains as a clip of their node |
| step `{ show, play, labels, title, body, facts }` | manifest step | `title`, `body`, `facts` used only by Scienced; ≤ 8 labels, ≤ 4 facts |
| preset `{ at, dist, yaw, pitch }` | step `camera: { position, target, fov }` (placed) | `lib/export/scienced.mjs:273`'s conversion; fov 54.8° at 16:10 |
| preset `path` | none: Scienced eases 1.4 s between steps | the export takes the path's last key |
| label `{ anchor, text }` | `labels: [{ anchor: node, text }]`; an anchor is an empty `label_<anchor>` | Scienced writes labels in capitals and stacks them itself |

The Scienced target writes the solid parts as a draft (`<id>.draft.json`), compiles it with the
pinned checkout, merges the grain parts and the camera empties with `lib/scienced/gltf.mjs`, and
checks the result with `lib/scienced/check.sh` (≤ 32 toggles, ≤ 12 MB, every reference
resolved). The schema enforces Scienced's limits on a spec that names `targets: [scienced]`.

Two more routes (`docs/visuals/scienced-export.md`): `scienced.compile: draft`, the whole explainer as one draft
that Scienced's compiler writes alone, and `scienced.layout: bare`, the merged route laid out as a unit's own
build.mjs laid it (the draft first, unprefixed; then `form: gltf-builder` parts, a unit's module writing glTF: the
escape, counted by the gate as the unit's code; then the steps' cameras, placed or a draft step's).

## 7. The checks

`node bin/visuals.mjs gate ID` runs all of them and writes `<unit>/gate.json`:

1. **schema**: `scene.yaml` against `scene.schema.json`, and the expanded spec again.
2. **compile**: twice, the same `scene.lock.json`; the committed `scene.json`, `scene.lock.json`
   and `visual.json` each the compiler's bytes (`checkCompiled`).
3. **budget**: grains per tier from the lock against `budget.grains` and the engine's tier
   budgets (300k, 160k, 60k, 30k); draw calls = looks in use against `budget.drawCalls`.
4. **probe**: `visuals shot ID --probe` on the GPU (d3d12) at tier 0 and on llvmpipe at tier 2
   (the weak proxy): worst and mean frame ms over the presets against `budget.frameMs`, and no
   frame over 100 ms on arrival. Under the render lock. The mean comes from the stage's frames a
   second (capped at the display's 60 fps); the 100 ms rule from `probe.frames.arrivalWorstMs`
   (`slidev-stage-shots --probe`, slidev-addon-stage rc.9 on: every frame from the slide change
   through the camera's landing, the GPU waited for). It is gated on d3d12; on llvmpipe it is
   reported, not gated. A strong leg with no frame recorded leaves it not run (a review reason).
5. **golden**: `visuals shot` and `diff` against `golden/` (the library's tolerances).
6. **style lint** (the owner's schematic steer), from the spec and the goldens:
   - error: a part whose `role` is not `principle`, `context` or `label`; a form or an id from
     the scenery list (`sky`, `stars`, `starfield`, `nebula`, `fog`, `haze`, `terrain`,
     `landscape`, `cavern`, `room`, `building`, `tree`, `cloud`, `backdrop`, `environment`);
   - warning: `context` parts over 40 % of the grains, or any `context` part brighter than
     the dimmest `principle` part; more than 12 parts; a preset whose golden has more than 6 % of
     its pixels near white (luma > 235: a blown-out glow) or a mean luma over 70 behind a label's
     box (words over a busy picture).
   - `lint.allow: [{ rule, part, why }]` in the spec silences one warning with a stated reason.

A spec change that passes 1–6 with no new warnings is merged on the checks alone. New
primitives, looks, motions and engine code keep the xhigh review: the gate counts as code every
`.js`/`.mjs` under `lib/engine/` but `checks/`, the shared libs the engine imports and
`<VisualLabels>`, and sends to review, besides, a change in its own checks, retaken goldens, a `budget.*` number that rose or
was set and a `lint.allow` that grew since the last reviewed commit (`--reviewed --by --why`
records the review).

## 8. Model routing

Written into `docs/visual-engine/routing.md`, the library README and the design brief. The files name roles; which model fills each role is the owner's routing (8 Dec), kept outside the repositories:

| work | role, effort |
|---|---|
| a new primitive, look or motion; a shader; a new bake from raw geometry | design, high |
| composing a scene: editing a spec, a recipe, presets, labels, budgets | compose, medium |
| compiler, targets, checks, engine fixes | engine, high; their review before a tag at xhigh |
| plumbing: pins, data uploads, zips, release notes | plumbing, low |
| judging the goldens' look | review, medium (the owner decides) |

A scene needs the design role only when a check says a primitive is missing, or the owner asks for a look
no primitive gives.

## 9. Migration

One release at a time, each unit to its current goldens (§7.5 tolerances) or with its
difference explained in its CHANGELOG:

1. `visuals-v0.10.0`: the engine (compiler, stage target, checks) and `lhc-fcc-rings` 1.0.1,
   `pentaquark-channels` 1.0.1, `globe` 2.0.1 as specs.
2. `visuals-v0.11.0`: the Scienced target from specs; `pet-scanner`, `bubble-chamber`,
   `timepix-chip` to their published bytes (or the difference explained); `lhcb-mesh`. Done for the three
   explainers (each 1.0.1, its explainer.json and scene.glb 1.0.0's bytes; bubble-chamber's draft.json re-pinned):
   bubble-chamber as one whole draft, pet-scanner and timepix-chip in the bare layout with one `gltf-builder` escape
   each (`docs/visual-engine/scienced-migration.md`). `lhcb-mesh` is left.
3. Later: `lhcb-mesh`, `lis-module`, `lhcb-shaded` (needs `schematic` with normals), `pentaquark`,
   `pentaquark-interiors`, `augustas-flow`, `hex-board` (needs the stage's `ctx.layer()`, rc.9).

**What `visuals-v0.11.0` did** (16 Dec 2026): one stage runtime (below); `bubble-chamber`,
`pet-scanner` and `timepix-chip` 1.0.1 as specs, each building 1.0.0's explainer.json and
scene.glb byte for byte, the one re-pin bubble-chamber's draft.json; the Scienced target's whole
draft (`scienced.compile: draft`) and bare layout (`scienced.layout: bare`) with the `gltf-builder`
escape (a unit's module, counted by the gate as code); geometry recipes (`polar`, `helix`, `along`,
`entry`, `racetrack`, `shift`, `join`, `affine`, `extreme`, `orbit`); and the hang rule judged on
the stage from `probe.frames.arrivalWorstMs` (slidev-addon-stage rc.9's `--probe`), gated on d3d12
and reported on llvmpipe. The peer dependency stays `slidev-addon-stage >=1.0.0-rc.7`.

**Left after `visuals-v0.11.0`**, each a unit still with a hand-written builder or build:

- `lhcb-mesh` (Scienced, a Blender bake from Phoenix's geometry: a spec over the bake's output);
- `lis-module` (grains sampled from the private STEP at 1 mm; the spec reads the baked samples);
- `lhcb-shaded` (needs a `schematic` look with normals);
- `pentaquark` and `pentaquark-interiors` (bodies of even grains, curls with depth, skins: new
  forms and a lit look);
- `augustas-flow` (three terraces at work, pouring into `pentaquark-channels`' field);
- `hex-board` (photographs drawn after the stage's post-processing: needs `ctx.layer()`, in rc.9;
  a spec target for a picture layer).

Scene cores (`kind: core`) stay modules; a core becomes a spec only when it is next redesigned.

**Tracked for `visuals-v0.11.0`: one stage runtime.** From the review before `visuals-v0.10.0`
(16 Dec 2026). The engine has two stage runtimes: `stage.js` + `steps.js` (lhc-fcc-rings,
pentaquark-channels) and `stage-forming.js` + `sequence.js` (globe). Each carries its own warm-up,
visibility, pins, busy and material assembly (`header` looks against `program` looks), and "the
step state with the largest key ≤ k" is written three times (`steps.js`, `sequence.js`, the
Scienced target's `visibleAt`). The reviewer's sketch:

- one builder shell: the group, the warm-up (three hidden frames), the pins, the data files'
  fetch (with its timeout), `busy` and `dispose`, with a pluggable state machine (the step
  machine or the forming sequence) behind one interface;
- one `stateAt(states, k)` for the largest key ≤ k, used by both machines and the Scienced
  target;
- `rise` as a program look like `crisp` and `glow`, so the vertex-shader generator in `stage.js`
  loses its five flags and the "one rising part per look" rule;
- one `runVisuals` for the gate and the probe, and one schema check (the compiler's strict Ajv,
  not a second non-strict one in the gate).

Done when the three units' locks, their frame-by-frame parity tests against 1.0.0 and 2.0.0, and
their goldens (mean 0.00) are unchanged, and `stage.js`'s fetch path covers a spec without a
sequence that reads a data file (refused at compile until then).

Done on `feat/ve-consolidate` (16 Dec 2026): `stage.js` is the one shell (`stage-forming.js` is
gone), the state-machine interface is in `steps.js` and `sequence.js` gives it, `stateAt` is in
`steps.js`, every look is a program (`looks.js`), the grain looks' shader is written from its parts'
motions (`looks/grain.js`, `motions/orbit.js`, `motions/rise.js`), the gate and the probe share
`runVisuals`, and the gate's schema check is the compiler's `validateSpec`. Kept: one rising part a
look (the rise uniforms are the look's; the shader text for the three units is unchanged).

## 10. The LPPM harvest and the engine fixes

The full list, each with its owner and its test: `docs/visual-engine/harvest-lppm.md`. In short:

- **Engine (rc.9):** the guard steps the pixel ratio back up after a sustained good run
  (recovery with hysteresis), `?stage-guard=off`; `ctx.layer()` for builders that draw after the
  post-processing (hex-board's pictures, instead of `canvas.__space`); plates per click state
  (`NN-cK-plate.mp4`) and the fallback picking the click's plate; a plate's fingerprint hashing
  only what is drawn (not the notes); the three venue-suite flakes made independent of timing.
- **Talk tools (an outreach_talks branch, merged after 21 Dec):** `talk check` finds and
  restores a talk's lost `path: /packages/stage` in `pnpm-lock.yaml`; the render lock as a queue
  with a priority and a holder record; a second worktree per talk (`open --lane`); plate
  fingerprints per plate, hashing what the plate draws.
- **Wiring traps (W1–W3), as `stage:check` warnings in rc.9:** a station named by id with an
  absolute `look.target`, three hold keys under a black dip (and `space.dip` in place of a
  deck's `BlackDip`), steps left on past their slides.
- **Library:** the label components become `labels` in specs; `RestWorld`, `SlowDrift`,
  `LoopTile`, `AtClipEnd` become recipes or library components.

## 11. Constraints

- LPPM speaks on Mon 21 Dec: no talk's pin moves before then, and outreach_talks `main` is not
  changed.
- rc.9 and `visuals-v0.10.0` are tagged only after an xhigh review, green CI on the exact
  commit, and a tag notice to Home.
- No model names in files or commits; no branch on origin deleted.

## 12. Decisions

Taken without the owner (AFK rule); to change one, edit here and the code.

1. **YAML source, JSON compiled and committed.** The browser imports JSON; no YAML parser ships
   in a deck. `validate` catches a stale compile.
2. **`visual.json` is generated for spec units,** so the library's verbs and tests stay as they
   are and a spec unit and a code unit sit side by side.
3. **Forms are pure JS without three.js,** so one implementation serves the stage, Scienced and
   the checks; the lock file is a renderer-independent golden.
4. **The migrated units keep their type names and object fields,** so a talk's `space.json`
   needs no edit; a migration is a patch version when its goldens pass.
5. **`rng: shared` exists only for migrations;** new scenes use per-part streams.
6. **The lint is a gate with stated exceptions** (`lint.allow`), not a judgement of taste: it
   flags what the owner's steer names (scenery, atmosphere, glare, busy backgrounds behind words).

## 13. Shots

The owner, 16 Dec: "having a 3d scene set up, and then being able to change angles, level of detail, timing … hand
over to an engine and keep [the assistant] as an orchestrator". The LPPM retrospective (`docs/visual-engine/retro-lppm.md`
§3, §4.1, §5.1) and the finale study (`docs/visual-engine/finale/finale-study.md` §3) give the why: the finale's
6 h 17 min went to measuring a crossing from frame brightness, placing camera keys and a boom by hand round it, and
re-taking an old deck at its old pin for each change. A shot is the spec of a recorded clip; `visuals render` makes
the clip, its sound and the event times from it on the current pin.

### 13.1 The spec

`packages/visuals/shots/<id>/shot.yaml`, checked against `lib/engine/shot.schema.json`, compiled by `visuals compile
<id>` to `shot.json` (the plan) and `warp.png` (the warp, plotted), both committed and held to a fresh compile by
`compile --check`. Code: `lib/shot/` (plan, warp, audio, sounds, render, compare).

| key | what |
|---|---|
| `length`, `render` | output seconds; fps (50), size, tier (one for the deck: the stage's tier is global), crf, maxrate |
| `look`, `space` | the stage's headmatter (palette, look, options) and the slide's own space keys (dim, ambient, sway) |
| `stations`, `units` | library units by id at stations, with object `fields` over the unit's defaults; `companions: false` drops a unit's companion objects |
| `steps` | the step bus at the first frame |
| `events` | named, in world seconds from the first frame: a number; `{ at, step?, plus? }` (a step set at `at`, the event `plus` s later); `{ from, add }` (`add` a number or `$<unit>.<field path>`); `{ output: T }` (pinned in output time); `emit` on the library's bus (`{ bus, detail }`, `'@<event>'` its world time, or `{ set }`). `open` and `end` are built in |
| `warp` | rate keys `[T, rate, { hold }?]`, in output seconds from the first frame or from an `anchor` event's moment, which is solved so the anchor keeps its world time; `stall: { min, window }` |
| `camera` | keys `{ at: <event> \| T, offset?, pose \| preset: <unit>/<name>, control? }`; `interp: stage` (the keys as they are) or `pchip` (a monotone cubic per number, sampled every `step` s over `sample`) |
| `lod` | `{ from, to, units: { <unit>: { <field>: value } }, swap? }`: field sets per segment |
| `audio` | `inputs` (sounds by id, or pinned files), `cues` (`at` or `ends` an event or a time, `offset`, `from`/`to` in the source, `gain` as dB or dB keys, `fade`), `ducks` (`target` spans: linear, raised-cosine, hold, sin2; or `under` a cue: attack, hold, release), `loudness` |
| `reference` | a published clip and mix to compare a render with: their files by sha256, measured event frames, cut points |
| `missing` | what the shot cannot do with the library yet, in words |

### 13.2 Clocks

Three clocks, as the finale study names them: **T**, output seconds (frame / fps); **W**, world seconds (the stage's
`elapsed`); the camera on T (`cameraRate: 1`). The warp is the stage's own rate keys: W(T) = ∫ rate, smoothstep
between keys, worked out exactly (a smoothstep integrates to u³ − u⁴/2).

The stage does not integrate exactly. Under the recorder (slidev-addon-stage rc.10) the world stands at 0 until the
page has loaded, then steps once for each frame of the take by exactly 1/fps, adding 1/fps × the rate at the step's
own time (a right-hand sum); frame i shows the world after i steps (index.json's `world0` is 0, its `lead` 0 for a
slide the page's load opens). Where the rate falls the sum lags the integral by about half a step times the drop:
0.0092 world s from 1 to 1/12 at 50 fps, 0.11 output s at 1/12. That is the finale study's unexplained 0.09–0.11 s at
the crossing (§1.4; rc.9 stepped on Playwright's 16 ms frames and lagged as much). The plan works each event out on
that model (`lib/shot/warp.mjs` stageTime, stageFrame): `t` the exact inverse, `tStage` the step that reaches it,
`frame` the first output frame that shows it (the recorder's event log counts the same way), `frameT` = frame / fps.
An anchor is solved on the stage's clock too (`warp.solve: stage`, the default; `exact` for the integral): keys
relative to the anchor are relative to the moment the stage shows it, as a builder's `setRate` from its own event is.
At a slow rate that moment is ill-conditioned (a step of shift moves it up to ~0.1 s), so camera keys bind to the
event's `tStage` and audio cues to its `frameT` (the observed frame, when the log has it), not to the anchor.

The deck's own clock starts `lead` later than the shot's (`RECORDER_LEAD`, 0 under rc.10, which writes the lead into
index.json; the render reads it and warns when the take's is not the plan's). rc.9's recorder squared its clock to
100 ms after the load and the world ran 0.04 s before frame 0; the deck compensated that until rc.10.

### 13.3 The deck

One slide, generated (`lib/shot/plan.mjs` deckOf), with the stage's existing features only: the stations and objects
in `public/data/space.json`; `space: { rate: <keys>, cameraRate: 1, path: <keys>, … }`; `steps:` for the first
frame; and `<ShotCues :cues>` (components/), which on the slide's opening sets each step at its world time
(`setStepAt` on rc.10: the step lands on the first frame at or past it and carries the time, so a builder starts at
the instant; `setStepLater` on an older stage) and, for each event, a step on a bus of its own whose listener logs it as
`shot:<name>` at its world time (`emitEvent`, where the stage has one) and sends an `emit` on the library's bus. LOD variants are one object each on a bus `<name>-lod<k>`; the steps the shot sets on the
unit's bus go to the variant in force; a switch while the unit shows is refused unless `swap: fade`.

### 13.4 `visuals render`

`visuals render <shot> [--out DIR] [--tier N] [--fps 50] [--size 1920x1080] [--gl B] [--audio-only] [--no-compare]`:
build the deck under the package (`addons: [slidev-addon-stage, ./]`), record its slide with the stage the package
resolves (`slidev-stage-record --slides 1 --clicks none --hold 3600 --max <length> --seed 1`, and `--events PATH`
where the recorder takes it), in the render slot; take the events from the recorder's log: a builder's own entry under
the event's name (`observed`: lhcb-shaded's `crossing`, `cascade`, `let-go`), else the shot's `shot:<name>` cue as the
stage's clock ran it (`observed-cue`), else the schedule (`scheduled`, on a stage without a log); check each observed
event against its schedule (more than one frame apart a warning, more than three an error: `visuals render` exits 1,
the outputs written); mix the sound from the cues bound to those events; encode with x264
(slow, crf 18, maxrate 8M, BT.709) and mux. Outputs: `<shot>.mp4`, `<shot>.m4a` (the mix at −16 LUFS, −1 dBTP: a
plain gain where the true peak allows, else a look-ahead limiter 1 dB under the ceiling with its delay compensated),
`<shot>.deck.m4a` (the mix at the spec's levels, the hits baked in: a deck plays it beside the clip and the browser
cannot misplace a separate voice), `<shot>.events.json`, `<shot>.sheet.png` (a contact sheet at the events) and
`<shot>.report.json` (events, cuts, loudness and true peak, the stall check, the stage's version and commit, the
renderer, the comparison with `reference`).

Determinism: the same shot, stage and renderer give the same events and the same audio bytes (the mix is a fixed
filtergraph run bit-exact: `aeval` evaluates each cue's envelope per sample; `amix` sums unscaled); the video's
encoder's bytes may differ, so two renders are compared by the recorder's frame hashes (rc.10's `frameSha1`: the
pictures, pixel for pixel), or by SSIM on an older stage (`test/shot-render.test.mjs`, `VISUALS_RENDER=1`).

### 13.5 Sounds

`packages/visuals/sounds/<id>/sound.yaml` (`lib/engine/sound.schema.json`): a pinned file (sha256, seconds,
channels, licence, credit; `private: true` keeps it in the inputs cache only, never in git or on a release) or a
synthesis recipe whose output is pinned (`visuals sound <id>` makes it into the sounds cache and refuses other bytes).
`lhcb-boom` and `lhcb-riser` are LPPM's `lhcb_boom.py` (8917644) ported unchanged: they give the talk's WAVs byte for
byte. `starfire` is Scott Buckley's master (CC BY 4.0), a private-cache input: Karjera's `starfire_bed.py` run on it
gives the committed `starfire_bed.m4a` and `starfire_finale.m4a` byte for byte, so it is the master Karjera used.

### 13.6 What the stage had to add (rc.10 did) and what it still could

- Done in rc.10: the event log (`emitEvent(name, detail?, { world }?)`, `slidev-stage-record --events PATH` writing
  `[{ name, frame, t, world, slide, click, detail, take, clicks }]`), exact world-time starts (`setStepAt`), one world
  step a frame under the recorder and two takes pixel for pixel, the lead in index.json, partial takes
  (`--from-frame`/`--to-frame`), a tier per object. The library's lhcb-shaded 1.1.1 logs its collision under the stage
  detector's names (start, cross, crossing, bloom, cascade, let-go).
- Still: the collision itself as a library unit (it would log its own `cross` and its debris' first light, the finale's
  `debris`, which nothing logs today); per-segment LOD by tier through the per-object tier (not yet used by shots);
  `visuals render --from-frame/--to-frame` (the recorder has it; the render does not pass it yet).

### 13.7 The first two shots (17 Dec 2026, d3d12, RTX 5080, the worktree's rc.9 stage, no event log)

- `test-rings`: 400 frames at 0.052 s a frame. The rings' step 1 (world 0.5 s) shows first on frame 25, the frame
  scheduled; the swing (world 3.0 s) on frame 165 (T 3.30; the exact integral says 3.225); the 1/12 span a stated
  hold. Two renders: the same events.json, the same `.m4a` and `.deck.m4a` bytes, SSIM over 0.99 at the events. The
  mix: −16.0 LUFS, −2.0 dBTP (limited); the deck's −18.7 LUFS.
- `lppm-finale` against `lhcb_to_fcc6.mp4` and `starfire_lhcb.m4a`: the warp gives fcc6's own rate keys (17.07, 17.67,
  20.28, 22.48, 24.427 s); events scheduled, not observed: the crossing on frame 903 (fcc6's luma step: 904), the
  bloom on 1111 (1111), the cascade on 1322 (1322). The sound: the music's 0 at 6.20 s (the deck's drop put it at
  6.19), so every cut is 10 ms later than the deck's and the same within 1 ms in the music's own time (riser start
  8.52, riser cut 11.718 against 11.719, boom 11.859 against 11.859, arrival 16.00); cross-correlation r 0.993-0.999;
  short-term loudness within 0.1 LU at ten checkpoints; not the same bytes (the render mixes the master, the talk's
  file had the finale cut through one more AAC generation). Frames: SSIM (all) 0.73 at frame 0 (a black page-load
  fade against the flag's photograph), 0.83 at 10.8 and 12.2 s, 0.77 at the crossing, 0.74 at the bloom, 0.83 at the
  cascade and the let-go, 0.96 at the last frame. The camera's framing matches; the look does not: no collision
  bunches or tracks, no flag, no cavern floor, shaft or beams, the library's detector colours, and the rings come up at
  the let-go where Karjera's map showed as the camera rose.

### 13.8 Routing

An angle, a timing or a level of detail is an edit of `shot.yaml` (the compose role) and one `visuals render`: no
design session, no old deck rebuilt at its old pin. The engine code under `lib/shot/` and `<ShotCues>` keeps the xhigh
review; a shot that only edits its spec is checked by `compile --check`, its render's report and the owner's look.
