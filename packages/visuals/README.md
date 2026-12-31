# slidev-addon-visuals

The talks' 3D visuals as versioned units for
[slidev-addon-stage](../stage/README.md). Each visual is a folder:

- its inputs, pinned by sha256 with their licence and where they came from;
- a bake that makes its data again from those inputs, byte for byte;
- its data on a release, pinned by sha256;
- the stage builder that draws it live on the GPU;
- camera presets;
- golden shots to check a change against.

A talk pins the package by a tag and upgrades by moving the tag.

The design, the inventory and the decisions are in
`docs/superpowers/specs/2026-12-13-visual-library-design.md`.

| visual | version | builders | what |
|---|---|---|---|
| `lis-module` | 1.2.1 | `lis-module`, `lis-module-pulse` | the end of a SciFi module, shaded grains, and the light injection system's packets (LDFK, LPPM) |
| `globe` | 2.0.1 | `globe` | the Earth in grains with relief, LHCb's institutes lighting from CERN outward with Vilnius last, Lithuania outlined, the projects as light travelling out of Vilnius (LPPM's slides 6 and 9) |
| `lhcb-shaded` | 1.1.3 | `lhcb-shaded` | LHCb's Run 3 geometry, shaded grains with a person for scale (Innoday's, LPPM's `idetector`) |
| `pentaquark` | 1.1.1 | `pentaquark-colour` | the cover's pentaquark: five quarks in colour, gluon strings, the sea, the skin; it gathers out of a cloud as the camera comes in (Tokyo's form, canonical; LPPM's cover) |
| `pentaquark-interiors` | 2.0.1 | `pentaquark-interior` | molecule, compact, hadroquarkonium, told apart at a glance: two bodies circling and exchanging, five in one tight skin, a c c̄ core in a wide cloud (Tokyo's forms in the cover's vocabulary; LPPM's results slide) |
| `accel-chain` | 1.0.0 | `accel-chain` | the LHC's injector chain for protons, one machine a step (source, Linac4, Booster, PS, SPS, LHC), the beam's bunches in the newest; labels with each machine's energy and speed; a scene spec (`scene.yaml`) |
| `cosmos` | 1.0.0 | `cosmos` | the cosmic web round the view a picture was made from, in the picture's colours; hands over from a clip's last frame; a flare through the strands (MasterTalk's) |
| `lhc-collision` | 1.0.0 | `lhc-collision` | one real proton-proton crossing as grains: two bunches run in, cross, and the event's tracks fly out; LHCb record 28040 by default, `event: dijet` (LHCb record 24506) or `event: cms` (CMS record 300); started by a step, landed on a downbeat by `<CollisionCue>` (the talks' components/lhc-opening) |
| `packet-stream` | 1.0.0 | `packet-stream` | data as packets of grains along a lane through up to two gates, each keeping its share; a buffer disc where kept packets wait; one packet of the deck's own in the hot colour (MasterTalk's `stream`) |
| `site-threads` | 1.0.0 | `site-threads` | a store of data, the sites it goes out to on bowed threads, one thread lit to a marked site (MasterTalk's `grid`) |
| `spark` | 1.0.0 | `spark` | one white dot with a soft glow, at a place a step (MasterTalk's) |
| `piles` | 1.0.0 | `piles` | amounts as piles of one polished sphere, side by side, with labels (OpenData's and MasterTalk's `lineup`) |
| `lhc-fcc-rings` | 1.0.1 | `lhc-fcc-rings` | the LHC and the proposed FCC under the land round Geneva, to go on live after the clip lhcb_to_fcc2.mp4 (Karjera's `accel`); a scene spec (`scene.yaml`) |
| `pentaquark-channels` | 1.0.1 | `pentaquark-channels` | the b-hadron decay channels for hidden-charm pentaquark searches as a field of towers, height and colour by status (27 sourced channels; LPPM's slide 10) |
| `augustas-flow` | 1.1.0 | `augustas-flow` | AUGUSTAS, the architecture of the owner's ERC proposal, at work: physics tools, the agent's loop, the physicists' four gates, the provenance log; on a click its output pours into `pentaquark-channels`' field (LPPM's slide 10) |
| `hex-board` | 1.0.1 | `hex-board`, `photo-panel` | a group of people as a honeycomb of photo tiles, year by year and by what they work on, and photographs standing in the world; drawn after the stage's post-processing, so a face keeps its photograph's colours (LPPM's slides 7 and 8) |

**Scienced explainers** (kind `scienced`): built from source in the unit for [Scienced](https://scienced.org), the build's bytes pinned in `build.outputs`, where each is published in `scienced`. They register no builder; `visuals check ID` rebuilds them (with a Scienced checkout at the pinned commit in `$SLIDEV_VISUALS_SCIENCED`, default `~/.cache/slidev-visuals/scienced-prod`), `visuals shot ID` photographs their steps in Scienced's own runtime on the GPU.

| unit | version | on Scienced | what |
|---|---|---|---|
| `bubble-chamber` | 1.1.0 | [@mindaugas/explainers/bubble-chamber](https://scienced.org/@mindaugas/explainers/bubble-chamber) v2 | how a bubble chamber photographs particles, 14 steps (a scene spec, `scene.yaml`, as one Scienced draft: `scienced.compile: draft`) |
| `pet-scanner` | 1.1.0 | [@mindaugas/explainers/pet-scanner](https://scienced.org/@mindaugas/explainers/pet-scanner) v2 | the PET scanner, 15 steps: the body scene and World of Particles' pet-ring in one glb (a scene spec in the bare layout, `scienced.layout: bare`, and one escape, `world.mjs`) |
| `lhcb-mesh` | 1.1.0 | [@mindaugas/explainers/lhcb-detector](https://scienced.org/@mindaugas/explainers/lhcb-detector) v3–v5 | LHCb's Run 3 geometry as plain meshes, from Phoenix's geometry through Blender, `build_mesh.py` and gltfpack (GPL-3.0) |
| `timepix-chip` | 1.1.0 | [@mindaugas/explainers/timepix-chip](https://scienced.org/@mindaugas/explainers/timepix-chip) v1 | how a Timepix chip sees single particles, 15 steps: World of Particles' timepix chip at 125 times life size, cut open, and the draft's diagrams in one glb (a scene spec in the bare layout and one escape, `world.mjs`; `PLAN.md`) |
| `touch-screen` | 1.0.0 | [@mindaugas/explainers/touch-screen](https://scienced.org/@mindaugas/explainers/touch-screen) v1 | how a capacitive touch screen finds a finger, 15 steps: CERN's touch screen of 1973 (one button's lines after CERN 73-6, Fig. 1a), the cut, the detection, the SPS consoles of 1976, the x-y proposal of 1977, and a phone panel of rows and columns; a hand from a CC0 base mesh (a scene spec in the bare layout and one escape, `world.mjs`; `facts.md`) |

**Working on a Scienced explainer:** `docs/visuals/building-an-explainer.md` at the repository's root (the order of the steps, the budgets, the phone bench, sourcing, the common faults). A unit is a scene spec built by the engine's Scienced target (below, "The Scienced target"); what a spec cannot say is a `gltf-builder` part, a module of the unit's (`world.mjs`) that writes into the model with `lib/scienced/gltf.mjs`, `lib/scienced/shapes.mjs` and the shared helpers `lib/scienced/kit.mjs`. Units may live outside the package: `--root DIR` (or `$SLIDEV_VISUALS_ROOT`) points every verb at a folder of units, as the explainers repository does with the eight explainers of 23 Dec 2026. The verbs for one explainer:

```sh
node bin/visuals.mjs explainer new ID       # from the template (lib/scienced/template/)
node bin/visuals.mjs explainer pin ID       # build, pin the bytes in scene.yaml
node bin/visuals.mjs explainer gate ID      # every check, one line a fault
node bin/visuals.mjs explainer publish ID --visibility private|public   # a dry run; --send on the owner's word
```

An explainer of ours stays under 1.5 MB, runs at phone size on the software renderer, reads on the light page and the dark one, has sourced text in every step and no credits step. A unit that is built and not yet published has `scienced.published: []`, no `scienced.url` and a `scienced.status` that says so.

The package also keeps the **scene cores** (`kind: "core"`): the talks' framework-free 3D explainers,
each one module the talk mounts in a wrapper of its own. They are not stage builders: nothing registers them
with the stage. Their 1.0.0 are World of Particles' ten (Smart technologies from CERN, 10 Dec 2026), from
outreach_talks `components/scenes/` at f20af9e (talk/smarttech). Nine of them are at 1.1.0, a design pass on how
each scene's own parts read (tone, light, edges, the size of small things seen from afar), with nothing added
round them and the same presets, timing and options (the cameras too, but for the end of `timepix`'s move); `pet-ring` is as the lecture has it. The lecture
keeps its own copies until it is moved to the package.

| core | version | `create…` | what |
|---|---|---|---|
| `bragg-peak` | 1.1.0 | `createBraggScene` | X-rays and protons into one block of tissue: the X-ray dose under the surface and on through it, the protons' Bragg peak in the tumour |
| `cloud-chamber` | 1.1.0 | `createCloudChamberScene` | supersaturated vapour, ions along a particle's path, droplets into a track; alpha, electron and muon tracks in the whole chamber |
| `dipole` | 1.1.0 | `createDipoleScene` | an LHC dipole cut across (coils, yoke, two pipes, opposite fields), bunches both ways, the pull-back to the ring's arc |
| `magnetic-tracks` | 1.1.0 | `createMagneticTracksScene` | a pair curling apart, curvature by momentum, Anderson's 1932 track through the lead plate |
| `pet-ring` | 1.0.0 | `createPetScene` | a PET ring of 6720 crystals: back-to-back photons, lines of response, the image building from them |
| `spectral-xray` | 1.1.0 | `createSpectralXrayScene` | photons through a wrist onto a pixel chip: a grey shadow, then energies sorted into colours, then the materials apart |
| `timepix` | 1.1.0 | `createTimepixScene` | a Timepix chip recording a gamma, an electron, a muon and an alpha, then random hits |
| `touch` | 1.1.0 | `createTouchScene` | a capacitive touchscreen: the electrode grid, a finger bending the field, two fingers, the whole panel |
| `trigger` | 1.1.0 | `createTriggerScene` | LHCb's trigger: crossings, event packets through the filter plane, a few kept |
| `web` | 1.1.0 | `createWebScene` | a link clicked, a request to a far server, the page back; pages linked across many servers |

## Catalogue

Search what exists before building a unit, a shot or a sound. The retro of the LPPM talk found PET for Scienced built twice, by two sessions, with conflicting explainers: nothing listed what was there.

```sh
node bin/visuals.mjs catalogue list [unit|core|clip|sound|shot]   # one line an entry
node bin/visuals.mjs catalogue search pet explainer               # every word must match in id, title, notes or tags
node bin/visuals.mjs catalogue show lhcb_to_fcc6.mp4              # one entry whole: releases, talks, licence, notes
node bin/visuals.mjs catalogue build [--fetch curated|all] [--no-fetch]   # catalogue/index.json, index.html, thumbs/
```

An entry is one of:

- **unit** (`visual.json`, kind stage, core, scienced or spec): id, version, title, kind, budget, `usedBy`, licence, credit and its goldens.
- **shot** and **sound**, read from `shots/<id>/shot.yaml` and `sounds/<id>/sound.yaml` when those folders exist (the render work); the catalogue runs without them.
- **clip**: every clip of every talk's `videos/manifest.toml`, read with `git show` from outreach_talks `origin/main` (`$CATALOGUE_TALKS_REPO`, `$CATALOGUE_TALKS_REF`; no branch is switched), with its release tag and file name and the talks that play it; a library clip a deck plays by name is listed under `videos-shared`. Plates and venue zips are left out.
- **curated** (`catalogue/accepted.yaml`): the accepted and superseded finales and sounds, and the units whose looks LPPM settled, each with a status, the date, a note, the `pattern` it is a form of (`docs/visual-engine/lppm-patterns.md`; `catalogue search pattern:<name>`) and, where the talk's notes quote the owner on taste, his words. An entry there is merged into the manifest's clip of the same name, or added (a sound kept in git carries `source: {commit, path}`). Add an entry when the owner accepts or replaces a take.

`search` is plain word matching; a hit on the id counts most, then the title, the tags, the notes.

`build` writes `catalogue/index.json` (schema 1, no times: the same inputs give the same file) and `catalogue/index.html`, a static page with a filter box and a preview per entry, licence and credit on every card. Previews are JPEG, 480 px wide, made in `~/.cache/slidev-visuals/catalogue/thumbs` and copied to `catalogue/thumbs/`: a unit's first golden, a clip's still (at the entry's `at`, else the middle), a sound's waveform (`showwavespic`). A thumbnail over 60 KB is not committed (`catalogue/.gitignore` lists it; `build` makes it again). A clip's still comes from the cache (`clips/<tag>/`), then from a checkout of its talk (`public/videos/`), then `gh release download`, which runs only for the curated clips unless `--fetch all`; `--no-fetch` fetches nothing. `build` prints what it fetched. The tests (`test/catalogue.test.mjs`) read no network.

## In a talk

Pin a tag (the newest: `visuals-v0.14.0`; the package's `CHANGELOG.md` lists each tag's visuals):

```json
"slidev-addon-visuals": "github:MindaugasSarpis/slidev-videos#visuals-v0.14.0&path:/packages/visuals"
```

```yaml
addons:
  - slidev-addon-videos
  - slidev-addon-stage
  - slidev-addon-visuals
```

The addon registers every builder before the stage boots. Its vite plugin
fetches, checks and serves the data each used type needs at `visual-data/`,
and emits it into the build, so the venue zip carries it. In the deck's
`space.json`:

```json
{ "type": "lis-module", "name": "lis", "pos": [0, 0, 0] },
{ "type": "lis-module-pulse", "name": "pulse", "pos": [0, 0, 0] }
```

**Defaults.** Every field of the visual's `object` in its `visual.json` is a
default, and so are those of its `companions` (`lis-module-pulse`'s). The
deck overrides only what it needs. A field that is an object on both sides
(`parts`, `person`) is merged one level down.

**Companions and plugins.** `lhcb-shaded`'s cradles and floor are the stage
lhcb plugin's `supports` and `floor`. Copy them from `companions` and add
`plugins: [lhcb]` to the deck's `stage:` block. `pentaquark-interiors`' three
`label` companions are the stage's plain `label`, which has no step: copied
into a deck, the three words show whenever the camera looks toward the
station, also while the forms' step (`inside`) is 0; they fade only with the
scrim.

**The talk's check.** The stage's `slidev-stage-check` knows its own types
and those the deck registers in `setup/`, not an addon's. Add the library's
types to the talk's `stage:check` script; `pnpm talk check` reads them from
there:

```json
"stage:check": "slidev-stage-check . --types accel-chain,augustas-flow,cosmos,globe,hex-board,photo-panel,lhc-collision,lhc-fcc-rings,lhcb-shaded,lis-module,lis-module-pulse,packet-stream,pentaquark-colour,pentaquark-channels,pentaquark-interior,piles,site-threads,spark"
```

`visuals types` prints the list. Without it, `talk check`, `review` and
`ready` report `unknown-type`. Grain budgets count only the objects that
say `grains` (`pentaquark-interior`'s `grains` is one light quark's count,
not the form's: leave it, and count its forms from the totals in its
`visual.json` budget note). A preset is a pose for a slide's `space:`, with `at` relative to the
object's station; a path key may carry an `at` of its own (a pan). `visuals pose ID PRESET --origin x,y,z` prints
it for a deck (`--origin`: the station's `pos`), every key with its own `at`: the stage reads a key without one
against the deck's first station, not the slide's. A path whose first key is at 0 s starts there with a cut; give
the slide an earlier key of its own (the pose it comes from, or a first key later than 0 for a flight in), as LPPM's
slide 13 does. `slidev-addon-visuals/pose` (`poseOf`) and `/presets` (`presetPose`) do the same in code.

**A word beside a part.** A visual with `anchors` (lis-module: `block`, `fibre`, `top`; lhc-fcc-rings: `lhc`,
`lhcEast`, `fcc`, `p8`, `fccShaft`, `centre`; globe: `vilnius`, and for its arc k `arc<k>`, its highest point, and
`to<k>`, its far end; these are pins only: the globe turns, so a pose cannot name them) sends where they are on screen as each frame is drawn. `<VisualPin>` follows one,
so the word stays with its part while the camera or the form moves:

```html
<VisualPin of="lis" anchor="block" :dx="14" :dy="-10" left="640px" top="410px" class="world-name">LIS</VisualPin>
```

`of` is the object's `name`, `dx` and `dy` are slide pixels off the anchor, and `left`, `top` are where it stands
when no frame is drawn (the fallback's plates and stills, print). Put it straight in the slide (or in a full-frame
wrapper), not inside a card: it is placed within its offset parent. A pose can name an anchor too: `at: lis-block`.

**A machine a click (accel-chain).** The chain's steps go on its name (`chain`): 0 hidden, 1 the source, 2 Linac4,
3 the Booster, 4 the PS, 5 the SPS, 6 the LHC (a beam each way), 7 every machine with its beam. One slide with six
clicks, the camera pulling back as the chain grows (the presets `source`, `linac4`, `psb`, `ps`, `sps`, `lhc`, `whole`;
`visuals pose accel-chain <preset> --origin x,y,z` prints each for the deck's station):

```html
<StageSteps :set="{ chain: 1 }" :clicks="{ 1: { chain: 2 }, 2: { chain: 3 }, 3: { chain: 4 }, 4: { chain: 5 }, 5: { chain: 6 } }" />
<StagePose :at="1" pose="chain-linac4" /> <StagePose :at="2" pose="chain-psb" /> <!-- … one a click: the deck's named poses -->
<VisualLabels of="chain" unit="accel-chain" :step="$clicks + 1" :pose="{ at: [3.4, 0, -10.8], dist: 61, yaw: 0, pitch: 40 }" />
```

`<VisualLabels>` writes each machine's short name, the energy its beam leaves it with and its speed as a share of the
speed of light (the unit's `input/chain.json`; the figures are CERN's, the PS's and the SPS's as momenta, 26 GeV/c and 450 GeV/c; the speeds are worked out from them), each coming
up with its machine; `step` keeps the fallback's picture to the machines of that click. A deck that writes its own
words pins them instead: `<VisualPin of="chain" anchor="sps">` (anchors `source`, `linac4`, `psb`, `ps`, `sps`,
`lhc`). The object's fields: `scale` (1), `color` (the traces), `beam` (the bunches), `pace` (1: the bunches' speed).
The drawing is a schematic: the rings' sizes and places are not to scale (the true sizes are in the input's `size`).

**Data on its way, and amounts side by side (packet-stream, site-threads, spark, piles).** Four units lifted from
MasterTalk's and OpenData's own builders. The places are the deck's; each takes `pos` and a `name`, and its steps go
on the name (set them back to 0 on the slide after):

```json
{ "type": "packet-stream", "name": "stream", "pos": [0, 0, 0], "from": -27, "to": 75, "gates": [-10, 20], "keep": [0.034, 0.06], "ours": [-27, -26, -8.5, 22] }
{ "type": "site-threads", "name": "sites", "pos": [0, 0, 0], "sites": 42, "radius": 16, "mark": { "at": [12, 2, 6], "name": "vilnius" } }
{ "type": "spark", "name": "spark", "pos": [0, 0, 0], "steps": [null, { "at": [0, 0, 0] }, { "at": [3, 1.2, 0], "glide": 2.5 }] }
{ "type": "piles", "name": "piles", "pos": [0, 0, 0], "anchor": 1, "gaps": [0.6, 1.6], "balls": [{ "n": 1, "label": "1 TB" }, { "n": 800, "color": "#f2c14e", "label": "800 TB" }, { "n": 60000, "color": "#7fa9ff", "label": "60 000 TB" }] }
```

- `packet-stream`: packets of grains run from `from` to `to` (x along the lane); `gates` are one or two places and
  `keep` the share each lets through (1/30 where not given); `ours` is where the deck's own packet stands at each
  step (none: no such packet); `buffer: { at, r, grains, depth, slow, hold, from }` is a disc where kept packets wait.
  Steps 0 hidden, 1 runs, 2 the first gate on, 3 the second. Look: `packets` 320, `grains` 22, `speed` 7, `lane` 1.1,
  `glide` 3.5, `color`, `hot`, `alpha`, `size`, `seed`. Anchors `<name>-from`, `-to`, `-gate-1`, `-gate-2`, `-buffer`;
  the pins are the same ids and a moving `ours`.
- `site-threads`: `sites` is a count (42) or a list of places, `radius` 24, `flat` 0.32; `mark: { at, name }` is the
  marked site (without one step 3 is step 2). Steps 0 hidden, 1 the store gathers, 2 the sites and their threads, 3
  the marked thread lit. Anchors `<name>-store` and `<name>-<mark.name>`; pins `store`, `<mark.name>`, `site-<k>`.
- `spark`: `steps: [null | { at, from?, glide? }]`, one entry a step; the pin `at` follows the dot.
- `piles`: `balls: [{ n, color?, label?, above?, at?, grain?, merge? }]`, at most 8; `gaps` between piles, `anchor`
  (the pile that stands at `pos`), `unit` 0.1 (one sphere's size). Step 0 shows nothing, step k the piles 0 … k − 1,
  a list exactly those; `<name>:labels` 1 shows each pile's label. Anchors `<name>-pile-<k>`; pins `pile-<k>`,
  `under-<k>`, `over-<k>`. The talks' `lineup` showed the piles 0 … k at step k, so its step 0 already showed the first
  pile; `piles` shows 0 … k − 1 and nothing at step 0. A deck moving over adds 1 to each step number; a step given as a
  list of piles stays as it is.
- Limits, whatever a deck asks for: each keeps to the stage's budget for a form at its tier. `packet-stream`: `to`
  greater than `from`, at most 5 000 packets of 200 grains and 100 000 in the buffer; its `grains` is a packet's, not
  the object's total, so `slidev-stage-check` undercounts it. `site-threads`: at most 400 sites; `mark.name` may not be
  `store` or `site-<k>`. A field that is not a finite number takes its default.

A deck's own words stand on a pin: `<VisualPin of="sites" anchor="vilnius">`, `<VisualPin of="piles" anchor="under-1">`.

**A real crossing, live (lhc-collision, lhcb-event).** `lhc-collision` draws one recorded proton-proton crossing:
two bunches run in along the beam pipe, cross, and the event's measured tracks grow out of the vertex. The event is
CERN open data: LHCb record 28040 by default, `event: 'dijet'` (LHCb record 24506) or `event: 'cms'` (CMS record
300). The same event lights the detectors: `lhcb-shaded` through `install`'s `event`, the stage's own detector
through its plugin.

```ts
// setup/main.ts
import { registerBuilder } from 'slidev-addon-stage'
import { setLhcbTracks } from 'slidev-addon-stage/plugins/lhcb'
import { installVisuals } from 'slidev-addon-visuals'
import { EVENT, trajectories } from 'slidev-addon-visuals/lhcb-event'
export default () => {
  installVisuals(registerBuilder, { options: { 'lhcb-shaded': { event: EVENT } } })
  setLhcbTracks(trajectories(EVENT).tracks.map((t) => t.pts))   // the stage's detector: tracks as lists of [x, y, z] in metres
}
```

```json
{ "type": "lhc-collision", "name": "crossing", "pos": [0, 0, 0] },
{ "type": "lhcb-shaded", "name": "det", "pos": [0, 0, 0], "pulse": "crossing" }
```

- Steps on the object's name: over 0 starts the run, 0 fades it. One slide without music: `steps: { crossing: 1 }`
  with `space: { rate: [[0, 1.4], [2.0, 1.4], [2.7, 0.03], [5.6, 0.03], [6.4, 2.2], [8.5, 1]], cameraRate: 1 }` (the
  talks' recipe: the world nearly stops at the crossing, then the debris flies out).
- With music, over several slides:

  ```html
  <CollisionRun name="crossing" start />        <!-- the run-in slide -->
  <!-- the next slide holds the world at once: space: { rate: [[0, 0]] } -->
  <CollisionCue name="crossing" track="bed.m4a" bars="audio/bed.bars.json" />
  <CollisionRun name="crossing" :lead="40" />   <!-- later slides: the settled debris when one is opened directly -->
  <CollisionRun name="crossing" stop />
  ```

  `<CollisionCue>` lands the crossing on a downbeat of the playing track (`bars`: the track's bars file, as
  `<BeatCue>` reads it) and without music runs the same on timers, `lead` s in. Its props: `run-in` 1.5, `lead` 2.4,
  `left` 0.27, `freeze` 0.03, `burst` 2.2, `burst-after` 3.5, `settle-after` 7, `camera-rate` 1, `level`, `duck`,
  `max-wait` 6.6, `late` 0.5; it emits `release` and `cross`. It changes the world's rate and the music's level and
  never moves the deck. If the music stops after the cue has planned (paused, the track stopped by the machine), the
  crossing still comes: a step the music has not brought `late` s after its time runs then and the rest follow on
  timers. Opened directly or reloaded, the cue starts the run and stands it `left` s short of the crossing. Write `rate: [[0, 0]]` on the held slide, not `rate: 0`: the latter eases down, and a slide opened directly
  runs past the crossing.
- A still moment for a fallback slide or a plate: `hold: 3.05` (the bunches short of each other), `hold: 3.5` (the
  crossing), `lead: 18` (the settled debris). `hold` stands the run without slowing the world until its step goes to
  another value over 0 (it goes on), to 0 (it fades) or `collisionRunOf(name).release()`. Held short of the crossing
  it says no `start` or `cross` on the bus, so a `pulse` detector stays dark; held past it, the detector's front
  stands at the same moment.
- The object's fields: `event`, `approach` 3.32 (s to the crossing), `lead`, `hold`, `sound` (true; through the
  stage's audio), `level` 0.32, `light`, `scale`, `stretch`, `seed`, the colours `tone`, `muonTone`, `bunchColor`.
  `collisionRunOf(name)` (from `slidev-addon-visuals/lhc-collision`) hands a deck's code the run: `started()`,
  `elapsed()`, `toCrossing()`, `held()`, `dead()`, `restart(lead, { quiet })`, `standShort(left, { force })`,
  `crossIn(s)`, `release()`.
- `slidev-addon-visuals/lhcb-event`: `EVENT`, `CANDIDATE` (the candidate's own tracks), `EVENTS`, `loadEvent(name)`
  (a promise; `'lb'`, `'dijet'`, `'cms'`), `trajectories(event)`, `readEvent`, `kick`, `MAG`.

**The channels' names.** `pentaquark-channels` draws towers; their words are its spec's `labels`, drawn by
`<VisualLabels of="channels" unit="pentaquark-channels">` (below, "Scenes as specs"). `<PentaquarkChannelLabels>` is
that component with the unit named and keeps its props; it follows the builder's pins:

```html
<StageSteps :set="{ channels: 0 }" :clicks="{ 1: { channels: 1 } }" />
<PentaquarkChannelLabels of="channels" :shown="$clicks > 0" :pose="{ at: [-0.75, 0, 1.45], dist: 12.8, yaw: 8, pitch: 52 }" />
```

`pose` is the slide's settled camera relative to the object (the preset `look`): where no frame is drawn (the
fallback's plate or still, print) the labels stand where it puts them, and come up in the builder's order by the
clock. They do not follow a plate's moving camera: give the pose the plate ends on. A deck that sets `pitch`,
`stagger`, `width` or `timing` on the object hands the same to `:object`; a slide that is not 16:9 gives `:aspect`.
Each label comes up with its own tower. The legend says what height and colour mean, the table's date and its
sources; a deck that shows the field keeps it (`:legend="false"` only if the deck words it itself).

**AUGUSTAS, and its output into the field.** `augustas-flow` and `pentaquark-channels` stand in one station at the
same `pos`, and the slide's camera is the field's own pose from its first frame on (`pentaquark-channels`' `look` or
`drift`): a click moves no camera (the stage holds a slide's path through its clicks), the form itself draws back.

```json
{ "type": "augustas-flow", "name": "aug", "pos": [0, 0, 0] },
{ "type": "pentaquark-channels", "name": "channels", "pos": [0, 0, 0], "from": [9.17, 0.24, -5.45] }
```

```html
<StageSteps :set="{ aug: 1, channels: 0 }" :clicks="{ 1: { aug: 2, channels: 1 } }" />
<AugustasLabels of="aug" :aside="$clicks > 0" :pose="{ at: [-0.75, 0, 1.45], dist: 12.8, yaw: 8, pitch: 52 }" />
<PentaquarkChannelLabels of="channels" :shown="$clicks > 0" :pose="{ at: [-0.75, 0, 1.45], dist: 12.8, yaw: 8, pitch: 52 }" />
```

- Step 1 is the world at work, filling the frame (about 85 % of its width at every key of the field's `drift`);
  step 2 draws it back behind the field's far right corner (3.2 s) while its output runs into the field as one
  stream along the ground: down the field's right edge and off into each row, to every tile; back at step 1 it
  returns.
  The slide's frontmatter says `steps: { aug: 1, channels: 0 }`, and the next slide `aug: 0`.
- `from` is the form's output at step 2 (the companion in its `visual.json` has it for the default places). A deck
  that moves the form (`work`, `aside`: `{ pos, lean, yaw, scale }`, the object's frame) sets `from` to match and
  hands the same `:object` to `<AugustasLabels>`.
- `<AugustasLabels>` carries the title (the name and its spelt-out form, top left; on the click it goes out there
  and the name alone comes in at the form's left, without crossing the field) and every part's name at the 18 px
  floor: a gate's and an agent part's under its terrace's front edge, a tool's in front of it, the long ones on two
  lines (`:lines` overrides them), each at 0.8 and lit white with its part as the story runs (the builder's pin
  event carries `lit` and `flash`); a terrace's words come up with it. `:title="false"` leaves the title to the deck,
  `:small="true"` adds the output's "observed" and "predicted". `pose` is the slide's settled camera relative to
  the object, for where no frame is drawn (projected with the running stage's `fov`, or `:fov`); `aside` says
  there that the click is done.
- The words and the structure are `augustas-flow/input/flow.json`; the story's timing is `layout.js` (`TIMING`,
  the object's `timing`).

**A group's board.** `hex-board` draws people as hexagonal photo tiles with thickness; `photo-panel` stands a
photograph in the world. The people are the deck's own code (a `team.ts` its DOM fallback draws too), so they come
from the deck's setup, after the addon's own:

```ts
import { registerBuilder } from 'slidev-addon-stage'
import { installVisuals } from 'slidev-addon-visuals'
import { members, openSlots, openFrom } from './team'

installVisuals(registerBuilder, { only: ['hex-board'], options: { 'hex-board': { boards: { team: {
  tiles: members,            // { id, name, photo?, pos?, zoom?, slot: [column, row], from, left?, lead? }
  open: openSlots, openFrom, // outlined places with a plus, from that year
  photos: 'team/',           // the folder under public/ the photo names are in
  states: [{ year: 2024 }, { year: 2025 }, { year: 2027, focus: ['proton', 'muon'] }, { year: 2027, part: true }],
} } } } })
```

```json
{ "type": "hex-board", "name": "team", "pos": [0, 0, 0] },
{ "type": "photo-panel", "name": "photos", "pos": [-2.07, 0, -16], "src": "figures/a.jpg", "origin": [0.3, 0.65] },
{ "type": "photo-panel", "name": "photos", "pos": [2.07, 0, -16], "src": "figures/b.jpg", "origin": [0.75, 0.55], "delay": 0.6 }
```

- **Steps.** On the board's `name`: 0 hidden, k the deck's state k − 1: `<StageSteps :set="{ team: 1 }" :clicks="{ 1: {
  team: 2 }, 2: { team: 3 } }" />`. A state is a year (who has come stands in their slot, who has left is grey), a
  year with a `focus` (those named come forward together as a group, the rest of the board steps back), or `part:
  true` (the tiles draw apart into a ring so the camera of the next slide can fly on through them). `photo-panel`: 0
  hidden, 1 shown. Name every step in the slides' `steps:` too, and put them back to 0 on the slide after: a board or
  a photograph left at a step stands in the world for every later slide that looks its way (within `far`, 90 units).
  `arrive: 2.2` on the board's object (seconds, default 0) holds the first tiles back while the slide's camera is still
  panning to the board, so their flight in is seen: only when the board is shown from hidden by a step, forward; not
  when the deck opens on the slide or the camera jumps there, and not on a back-step.
- **The slide.** `space: { …, dim: 0 }` (the stage's scrim is laid over the whole canvas, tiles and all); `ambient`
  as the deck likes it: the dust shows round and behind the tiles, never over them. The presets `look` (the board,
  85 % of the frame's height from 9.6 units) and `photos` are poses relative to the board's station; the slide after
  the board gives the `photos` pose and the stage flies there, through the parted tiles. Left by a back-step, the
  tiles close only once the camera is back out.
- **Faithful.** Tiles and photographs are drawn in a layer of the unit's own, laid over the stage's finished frame as
  a page lays an `<img>` over a canvas: no bloom, tone mapping, vignette or grain touches them, and the stage's paper
  grain rests while one shows. `node hex-board/check/fidelity.mjs` measures it (a flat colour within 2 levels of the
  source, fine detail as sharp as the page's `<img>`), with the library's test pictures or a photograph of the deck's.
  The tile is `<HexTile>`'s measure for measure (rim, gloss, the name, a greyed alumnus, `object-position` and `zoom`).
- **Without the world** the unit draws nothing: the deck keeps a DOM board for
  `html:not([data-stage-layer="world"]):not([data-stage-layer="world-floor"])` and for print, and hides it over the
  live world.
- The library holds no face. Its sample board (`hex-board/sample.js`) has initials and the test pictures
  `test:chart`, `test:portrait`, `test:wide`, `test:wide2` (`hex-board/pictures.js`), which a deck may name as a
  `photo` or `src` too. `node hex-board/check/deck.mjs .shot-x [--team <talk dir>] [--states <json file>]` writes a deck
  to try a board in: the sample's states, or the caller's file of states (focus lists by the talk's own ids, kept
  beside the talk), or with `--team` alone the years of the talk's `team.ts`.

**From a clip to the live world.** On a slide whose clip ends on a view a visual can draw (lhc-fcc-rings and
lhcb_to_fcc2.mp4), the slide stands at the preset of the clip's last frame, and `<VisualAfterClip>` hands over as
the clip ends: the camera takes the preset's path, which goes on from the clip's last frame at the clip's speed, the
world wakes, and the clip fades out.

```yaml
space: { at: [1010.41, -8.124, 35.181], dist: 70.114, yaw: 4.557, pitch: 47.576, sway: 0, dim: 0, ambient: 0,
         path: [[0, { at: [1010.41, -8.124, 35.181], dist: 70.114, yaw: 4.557, pitch: 47.576 }]] }   # clip-end, the station at [1000, 0, 0]
steps: { rings: 1 }
```

```html
<VideoPlayer src="lhcb_to_fcc2.mp4" muted :controls="false" />
<VisualAfterClip visual="lhc-fcc-rings" preset="after" station="rings" :steps="{ rings: 2 }" />
```

Put `<VisualAfterClip>` before the `<VideoPlayer>`: until the hand-off it lays a black ground under the clip.

- **`station`** names the station the visual stands at; the preset is moved to its pos plus its object's (the stage's
  `space.station(id)`, rc.10). `:origin="[1000, 0, 0]"` gives the place by hand, as before; on a stage older than
  rc.10, or for a station the deck lacks, `origin` is used and the console says so once.
- The world wakes by the videos addon's cover event (`covered: false`): the stage has no call that wakes it
  (`space.rest` and `<StageRest>` only rest it).

- **No clicks on that slide** (`clicks:`, v-click, `<StageSteps :clicks>`): on a click the stage gives the camera
  the slide's own `space:` again, and the picture would cut back to the clip's last view.
- Where the world does not run (no WebGL, the stage's recorded and light modes, a plate standing in, print) nothing
  happens and the clip holds its last frame. A clip that cannot load is handed over at once.
- The clip comes back when the slide is entered again.

**Words at a clip's end.** `<AtClipEnd :lead="4">…</AtClipEnd>` shows what it wraps once the slide's clip is within
`lead` seconds (default 0.8) of its end, or has ended, and hides it again when the slide is left. It hears the
player's `timeupdate` and `ended` (`lib/clip-end.js`), caught on the slide's page. A full-frame wrapper over the clip
(z-index 26, a 1.2 s fade; `style="transition-delay: 2.5s"` holds one back). Off the live slide (the overview, print,
the presenter's next-slide preview) it shows at once.

```html
<AtClipEnd :lead="4"><div class="lines">…</div></AtClipEnd>
<AtClipEnd :lead="1.5" style="transition-delay: 2.5s"><div class="thanks">…</div></AtClipEnd>
```

**Clip and music cues.** From MasterTalk (Dec 2026). The clip ones hear the player's media events on the slide's
page (`lib/clip-time.js`); the music ones set their times on the audio clock with the stage's `music.accent`
(`lib/cues.js`, `lib/bars.js`). None moves the deck or changes its clicks. Off the live slide (print, the overview,
the previews) only `<AtClip>` shows anything; `<ClipCue>` and `<BeatCue>` run in the audience's window alone. Each
music cue keeps its last run in `window.__visualsCues[name]`.

- `<AtClip :at="56" :until="61">…</AtClip>`: shown while the clip is between `at` (required) and `until` seconds of
  its own time, a 0.6 s fade out after `until`; no `until`: it stays once shown. `still`: off the live slide, one with
  `until` shows too (without it only one without `until` does). Paused, seeked (`[` `]`) or late clips keep the right
  state; with no clip that has a frame, the time since entry less 3 s stands in. The clip's end counts as past every
  second: with `until` beyond the clip's length, it fades out when the clip ends, not at `until`.
- `<ClipLoop src="finale_loop.mp4" :lead="0.12" />`: when the clip is within `lead` s of its end, a muted looping clip
  (`src`, the file beside the clip's, on the same address) takes over. A timer set from the clip's time and rate
  catches the edge between `timeupdate` events; a refused play after `ended` is tried again every 0.1 s while the
  slide is live.
- `<EndDrift :at="[52, 46]" :zoom="1.14" :sway="2.6" :period="24" :seconds="90" :delay="1.5" layers=".clip-loop, .at-clip-end" />`:
  after the clip's `ended`, the clip and the `layers` over it zoom towards `at` (per cent of the frame) and turn to and
  fro, one transform for all. Under prefers-reduced-motion it holds still, as the stage's own still does; with the
  deck's `stage.motion: floor` (or `?stage-motion=floor`) it drifts all the same.
- `<ClipCue :hit="10.65" track="bed.m4a" bars="audio/bed.bars.json" :lead="0.6" :max-wait="6.6" name="clip-cue" />`:
  the clip (give its player `:autoplay="false"`) starts so that its hit, `hit` s in, lands on the first heard downbeat
  at least `hit` + `lead` s ahead (the grid's next one past `maxWait`); its rate is nudged within ±6 % and back to 1 at
  the downbeat. Without music sounding it plays `lead` s after entry. If the music stops after the cue has planned
  (paused, stalled, ended, stopped by the machine), the clip plays `late` s (0.5) after its planned start without it,
  with no nudge (`mode: 'timers'`, `fellBack` in the record). `hit`, `track`, `bars` are required.
- `<BeatCue track="bed.m4a" bars="audio/bed.bars.json" :after="4" :gaps="[2, 2, 4]" :level="0.3" :duck="0.18" :max-wait="6.6" sound="heartbeat" :gain="0.8" name="beat-cue" @beat="…" />`:
  a sound on the first heard downbeat at least `after` s after entry and `gaps` beats (quarter bars) after each; the
  bed at `duck` (default 0.6 of `level`) from a beat before the first to two after the last, then `level` (default its
  level at entry). `sound`: `heartbeat`, `swell`, `settle`, `glint`, a function of the beat's index, or `false`;
  each beat emits `beat` (`{ index, clock }`). The dip and the way back are set on the music's clock; leaving the
  slide mid-run puts the level back. Without music, or when the bars file does not load: the same run on timers, no
  dip, with a bar of `bar` s (default 2, 120 bpm in 4/4; MasterTalk passes `:bar="3.0005"`). If the music stops after
  the cue has planned, a step (the dip, a beat, the way back) not brought `late` s (0.5) after its time runs then and
  the rest follow on timers, so the beats still sound and the bed comes back (`fellBack` names the step).

**A deck's own components of these names.** The package's components are found by Slidev as files: it resolves each
tag at build time over the `components/` folders of its builtins, the theme, the addons and the deck
(unplugin-vue-components), and compiles the tag to an import of that file. Once a deck lists `slidev-addon-visuals`
in `addons:`, a component the deck registers in `setup/` under one of the package's names (`app.component('ClipLoop',
…)`) is never used: every `<ClipLoop>` is the package's. That holds for `AtClip`, `ClipLoop`, `EndDrift`, `ClipCue`,
`BeatCue`, `CollisionRun`, `CollisionCue`, `VisualCore` and the older `AtClipEnd`, `VisualLabels`, `VisualPin`,
`VisualAfterClip`, `ShotCues`, `AugustasLabels`, `PentaquarkChannelLabels` (in their `setup/`: MasterTalk registers `AtClip`,
`AtClipEnd`, `ClipCue`, `ClipLoop` and `EndDrift`; Tokyo and Licėjus `AtClipEnd`, `ClipLoop` and `EndDrift`;
Užsikrauk karjerai `ClipCue`; LPPM `AtClipEnd`; of these only LPPM lists this addon, pinned to 0.8.1, which has no
`AtClipEnd`). A file of the same name in the deck's own `components/` does not settle it either: of two files of one
name the first found is used and the other ignored (with a console warning at build), and which comes first depends
on where the files lie (with the addon in the deck's own `node_modules`, the deck's came first; with a workspace's
`node_modules` above the deck's folder, the addon's: unplugin-vue-components 32.1, Slidev 52.19). To keep its own, a
deck renames it, file, registration and tags (`TalkClipCue`); to take the package's, it deletes its copy and checks
the props (the package's `<ClipCue>` and `<BeatCue>` require `track` and `bars`). `slidev-stage-check` warns of each
such name (`shadowed-component`).

A bars file is JSON: `downbeats` (the music file's seconds), `heard` (`[[from, to], …]`, where the downbeats can be
heard) and `bar` (seconds; else worked out from the downbeats).

**Sound effects on the stage's output.** `import { heartbeat, swell, settle, converge, tick, glint, drone, droneOff } from 'slidev-addon-visuals/kit/sfx'`:
Web Audio voices that go out through the stage's own output (`stageAudio()` of `slidev-addon-stage`, what a
builder's `ctx.audio()` gives), so they follow `stage.sound.level`, the presenter's `+` `-` `0` and a change of output,
and make no sound (returning `false`) before a press, in the presenter's window, with `sound: false` or without a
`<Stage>`. `useStageAudio(ctx)` takes a builder's ctx as the source instead. `kit/sound.js` is the older scene-core
kit with its own context; the two are separate.

**Upgrading:**

1. Move the tag.
2. `pnpm install`.
3. `pnpm talk review NAME`.
4. Look at the slides with the visual.

To hold one visual's older data, name its file: `src:
visual-data/lis-module-1.0.0.bin` (for lis-module also `unit: 1, shape: null`, and the same `src` and `unit` on
its `lis-module-pulse`; for 1.1.0's file, which is not in whole millimetres, `dither: 0`). Published files are never replaced.

**Moving a talk's own copy to the library:**

1. Add the addon.
2. Change the object's `type` (`idetector` → `lhcb-shaded`, `detector` with `src: data/lis-module.bin` →
   `lis-module`). The globe is different since 2.0.0: replace a `collab-globe` object whole with
   `{ "type": "globe", "name": "globe", "pos": [0, 0, 0] }` and add only 2.0.0's fields (globe/builder.js's
   header). Its old fields must go: `src` (2.0.0 reads only its own `globe-2.0.0.bin`; with another file it
   draws nothing and warns in the console), and `size`, `coast`, `land`, `instCore`, `arcSize`, `outlineGain`,
   `color`, `hot`, `lon`, `grains`, which kept their names and changed their meaning. For 1.0.0's globe, pin
   visuals-v0.6.0.
3. Drop the copy's registration from `setup/main.ts` and its files from
   `setup/` and `public/data/`. Add the library's types to `stage:check`
   (above).
4. Shoot the slides before and after.

A deck that needs a collision in `lhcb-shaded` installs it from its own
setup: `installVisuals(registerBuilder, { only: ['lhcb-shaded'], options: {
'lhcb-shaded': { event, trajectories } } })`.

## A scene core in a talk

A core is a module, not a stage type. A slide shows one with the addon's `<VisualCore>`
(`components/VisualCore.vue`), full frame:

```md
<VisualCore id="trigger" fallback="/figures/lhcb-cavern.jpg" />
```

| prop | what |
|---|---|
| `id` | one of the ten cores (`CORES` in `index.js`); another id fails with the list |
| `fallback` | a picture under the deck's `public/`, written `/…`; the deck's base URL is put in front |
| `options` | given to `create<Name>Scene` over the core's defaults (each module's header lists its options); `onLost` stays the component's |
| `sound` | default true; false silences timepix, touch, trigger, web (their `sound` option) and pet-ring's ticks (its `onHit`). The presenter's window is always silent (the core is loaded there with `sound: false`), as the stage's own sound is |
| `dim` | the fallback's opacity, default 0.55 |

Each core is its own chunk (`lib/core/registry.js`), so a deck carries only the cores its slides show. The module
starts loading as the component mounts, which Slidev does for the slides next to the current one, so it is in before
the slide is entered and stays in if the network drops later (a venue PC opening the web deck); a load that fails
shows the fallback. The lifecycle is the talk wrappers' (`lib/core/mount.js`): the scene is made on the first
entry in the live slide or the presenter view, restarted on each entry, paused off its slide and while the tab is
hidden, disposed on unmount. The registry holds what the wrappers gave each core: pet-ring's tick and its check for
float targets, timepix's veil element. The root keeps `data-scene="<id>"` (with `data-full-bleed`), which a talk's
`<SoundBed>` looks for.

**The projector fallback.** The `fallback` picture, dimmed, stands in for the canvas off the live views (overview,
print, the presenter's next-slide preview), without WebGL2 (or float targets for pet-ring), under
`prefers-reduced-motion: reduce`, when the core throws as it is made, and after a lost context. Where the world
cannot run, the deck needs nothing else.

A talk that wants its own wrapper imports the core from the package instead:

```js
import { createPetScene } from 'slidev-addon-visuals/pet-ring'
import { tick } from 'slidev-addon-visuals/kit/sound'
```

- `create<Name>Scene(canvas, container, opts)` → `{ setPaused, restart, dispose }`; it starts paused. The
  options are the talk's (`onLost`, `sound`, and per core `onHit`, `veil`); each module's header lists them.
- The cores that sound (timepix, touch, trigger, web) import the package's `kit/sound.js`. The mute and the
  audio context are that module's state, so the talk's `<SoundBed>` and wrappers import
  `slidev-addon-visuals/kit/sound` too, not their own copy.
- `CORES` in `index.js` lists each core's version and entry. It imports nothing: a deck carries only the cores
  it imports.
- **From a talk's wrapper to `<VisualCore>`:** `<PetScene fallback="…" />` becomes
  `<VisualCore id="pet-ring" fallback="…" />`, and the wrapper and its `scenes/<id>.js` can go. `data-scene` is now
  the core's id, so PetScene's `pet` reads `pet-ring` and BraggScene's `bragg` reads `bragg-peak`.
- **Moving a talk's copy to the library:** point the wrapper's import at `slidev-addon-visuals/<id>` (and
  the kit's sound, above), delete `components/scenes/<id>.js`, look at the slide. 1.0.0 is the talk's file at
  f20af9e byte for byte (pet-ring and timepix: plus a marked block, the parked Scienced port's capture hook,
  which a talk never reads), so at 1.0.0 the picture does not change. From 1.1.0 it does, as each core's
  `CHANGELOG.md` says; look at the slide, and at the corners where the deck's numbers stand.
- An edit starts from the library's module, never from a talk's copy (below, "A new version of a core").

## Working on a visual

```sh
export PATH=~/micromamba/envs/outreach_talks/bin:$PATH
cd packages/visuals
node bin/visuals.mjs list                  # versions, data cached, inputs present
node bin/visuals.mjs inputs globe          # fetch and check the public inputs
node bin/visuals.mjs check globe           # the shader lint, then bake twice: the same bytes, as pinned?
node bin/visuals.mjs check --shaders       # the shader lint alone, every unit
pnpm preview:dev                           # the preview deck, live reload (every visual, every preset)
node bin/visuals.mjs shot globe --gl d3d12 # build the preview and photograph globe's presets on the GPU
node bin/visuals.mjs diff globe            # against golden/
```

**The shader lint.** `visuals check ID` first reads the unit's own `.js`, `.mjs` and shader files
(`golden/` and `input/` aside) for GLSL `pow(x, y)` whose `x` is not wrapped whole in `max(…, 0.0)`,
`abs(…)` or `clamp(…)` (a non-negative number passes): pow of a negative base is undefined in GLSL, NaN on
some drivers. Each finding is a `SHADER` line with its file and line, and fails the check; the bake or the
shots still run. Wrap the base, even one that is at or over 0 by the maths (`1.0 - dot(n, v)` goes below 0
by a rounding): `max` gives the same value for every base at or over 0. `visuals check --shaders [ID…]` runs
the lint alone (every unit with no ID). Comments and JS's `Math.pow` are not read.

A new version:

1. Edit `builder.js`, `bake/` or `visual.json`.
2. Bump `version` and add a `CHANGELOG.md` heading.
3. Rename the data in `bake.outputs` (it carries `{version}`). A version that changes only the builder bakes
   nothing: its `data` stay the earlier version's files, and `bake.outputs` names them without `{version}`
   (lhcb-shaded 1.1.0).
4. `visuals bake ID --store --pin`. The previous files move to
   `published`, still served to a deck that names them. Point the `object`'s
   `src` (and `shape`, `outline`) at the new names. `--pin` refuses a name
   already pinned to other bytes.
5. `visuals shot ID --gl d3d12`; look at the frames.
6. `visuals golden ID`.
7. `pnpm test`.

`visuals publish ID` prints the upload commands. A release, a tag and a pin
in a talk are the owner's call.

**To Scienced:** `visuals export scienced ID [--route points|instanced] [--theme dark|light]` writes an
explainer folder (manifest format 1, a meshopt-compressed glb of the same grains, the contract, the stills).
It is deterministic and pinned (`--pin`, `--check`; the tests check every pin). The contract and the viewer
hook it needs are in `docs/visuals/scienced-export.md`.

A new visual:

1. `visuals new ID` scaffolds the folder.
2. Add its two lines to `index.js` and `package.json`.
3. Fill in `visual.json`.

**Bakes:**

- Seeded, with their tools pinned:
  - Blender 4.5.14 LTS (`~/.cache/outreach_talks/blender/`, or
    `$SLIDEV_VISUALS_BLENDER`);
  - FreeCAD 1.1.3 (micromamba env `visuals-freecad`, or
    `$SLIDEV_VISUALS_FREECAD`);
  - the `outreach_talks` env's Python.
- A Blender or FreeCAD bake runs under `flock
  /tmp/slidev-stage-shots.lock`.
- Inputs live in `~/.cache/slidev-visuals/inputs/` (`$SLIDEV_VISUALS_INPUTS`).
  A private input (the SciFi CAD) goes there by hand and never into git or
  a release.
- Data lives in `~/.cache/slidev-visuals/` (`$SLIDEV_VISUALS_CACHE`) as
  `<sha256[0:16]>-<file>`.

**Shots:**

- The stage's `slidev-stage-shots` on the preview deck: seeded, on a driven
  clock, each frame settled.
- `--gl d3d12` draws on this workstation's GPU (Mesa d3d12 under WSL).
  `shots.json` records the renderer.
- Each visual is shot in a deck of its own: the world's seeded randomness is
  shared by every form in a deck, so a frame must not depend on the others.
  Two runs on d3d12 give the same pixels.
- Goldens compare only with runs on the same renderer, by luma, within
  `--max-mean 3` and `--max-share 0.02`, and only with built decks:
  `shot --dev` (the dev server) is for a quick look. Its frames differ from
  a build's by a few percent of pixels.

## Scenes as specs

A stage visual can be data instead of code: `<id>/scene.yaml`, checked
against `lib/engine/scene.schema.json` and built by the engine in
`lib/engine/` (design: `docs/superpowers/specs/2026-12-16-visual-engine-spec-design.md`).
`lhc-fcc-rings` is the first; its `scene.yaml` is the worked example.

```sh
node bin/visuals.mjs compile lhc-fcc-rings     # scene.yaml → scene.json, scene.lock.json, visual.json
node bin/visuals.mjs compile --all --check     # exit 1 if a committed file is not a fresh compile
node bin/visuals.mjs validate                  # also flags a scene.yaml edited after its compile
```

Edit `scene.yaml` only. The three JSON files are generated; commit them
with it. `scene.lock.json` holds every part's grain count and the sha256
of its grains at tiers 0–3 (budgets 300k, 160k, 60k, 30k). It is a golden
that needs no GPU: a change to it is a change to the picture.

A spec has:

- `id`, `version`, `title`, `licence`, `credit`.
- `type`: the stage type it registers. `name`: the step bus and the pins'
  name when the object has none.
- `seed`; `rng: part` (a stream per part, the default) or `shared` (one
  stream in the parts' order, for a migrated builder).
- `thin: { ref, power, cap }`: a count at a tier is
  `count × min(1, budget / ref) ^ power`. `thin: false` on a part keeps
  its count. With `cap` (the default), a tier whose grains would pass the
  stage's budget for one builder (`FORM_BUDGET`: 300k, 160k, 60k, 30k) has
  every thinned part scaled by `max(0, budget × 0.95 − fixed) / capped` (`fixed`: the grains of the
  parts with `thin: false`, `capped`: the others'); a tier under it
  keeps its counts. A form asks for its counts through `env.count`, one
  call per group of grains, so the cap sees them.
- `recipes: [{ use, with }]`, and a part `{ use, with }`: recipes, below.
- `inputs`: `{ path, sha256, licence, provenance }` (JSON, up to 256 KB,
  written into `scene.json`), `{ data, licence, provenance }`, or a data
  file on a release, `{ file, release, sha256, size, layout, src?, from?,
  licence, provenance }` (`lib/engine/inputs.js`): read from the visuals
  cache by the compiler (`visuals compile` fetches it), fetched by the stage
  as the builder starts, listed in `visual.json`'s `data`. Its header and its
  records are input paths: `earth.head.inst`, `earth.records`.
- `params`: the object's fields a talk may set, with their defaults. Where a default is a colour, a deck's
  hex, integer or CSS colour name is taken, anything else is the default.
- `off`: what a deck's `null` or `false` means for a param whose default is an object or a list (an
  off-switch: lhc-fcc-rings' `turn: { deg: 0 }`, globe's `arcs: []`); without an entry, `null` or `false`
  takes the default.
- `let`: named values worked out from params and inputs.
- `frame`: how an input's 2D `[u, v]` becomes the object's frame
  (`{ east: x, north: -z, scale }`), or a sphere (`{ sphere: { radius,
  tilt, roll } }`: places in `[lon, lat]` degrees, turned by a step's
  `turn`; an anchor there is `{ lonlat, lift }`).
- `parts`, `anchors`, `steps`, `labels`, `presets`, `budget`, `lint`,
  `targets`, `usedBy`.
- `sequence`: a forming sequence (`lib/engine/sequence.js`, below).
- `visual`: fields that go into `visual.json` as they are: `object` (the
  object it shows, when not every param: each key a param at its default),
  a baked unit's `inputs` and `bake`, `export`, `published`.

**Values.** These forms work wherever a part, a `let`, an anchor or a step
takes a value:

- `$name` or `$name.key` (a param or a `let`; `$pi`);
- an input path, such as `map.rings.0.c`;
- `-` before either negates it;
- `{ add | mul | min | max: [a, b, …] }`, `{ sub | div: [a, b] }`,
  `{ neg: a }`;
- `{ polar: [r, deg] }`, `{ circle: [[cx, cy], r, rad] }`;
- `{ or: [a, b] }`, the first that is set.

The arithmetic runs in doubles, left to right, in the order written.
References are kept in `scene.json`, so a talk's own fields still count.

**Parts.** Every part has `id` (`^[a-z][a-z0-9_]{0,39}$`), `role`
(`principle`, `context` or `label`; nothing else) and `form`. It may also
have `look` (default `grains`), `motion`, `show: [k, …]` (the bus values
it shows at), `thin`, `tiers: [f0, f1, f2, f3]` (its count factor per tier,
in place of `thin`), `channels` (a sequence's), `frame` and `note`. A form
asks `env.count(n[, factor])` for every group of grains it draws. The
form's own fields:

| form | grains | fields |
|---|---|---|
| `polylines` | along an input's lines, dashed or not, jittered across; with `motion: { flow }` light runs along them | `from`, `grains`, `color`, `alpha`, `width`, `dash` (each a value or `{ per: <line field>, default, factor }`), `duty`, `size`, `y` |
| `disc-fill` | a flat disc, even or Gaussian | `centre`, `radius`, `count`, `y`, `spread`, `color`, `alpha`, `size` |
| `ring` | a circle, dashed, jittered; with `motion: { orbit }` going round in lanes | `centre`, `radius`, `count`, `y`, `dash: { count, duty }`, `jitter: { radial, y }`, `color`, `alpha`, `size` |
| `column` | vertical shafts | `at` (a point or a list) or `around: { centre, radius, count, phase }`, `depth`, `top`, `count` (each), `jitter`, `taper: [a, b]`, `color`, `alpha`, `size` |
| `cluster` | a Gaussian knot | `at`, `y`, `sigma`, `count`, `color`, `alpha`, `size` |
| `tower-field` | a table's rows as towers, one an item: a tile (fill and outline) each, walls, top and edges with their normals where its class has a height, else grains stirring over the tile; it comes up by its step's timeline (motion `rise`); look `tower` | `rows` (an input path), `items`, `class`, `ids`, `heights`, `colors`, `dim` (by class), `dashed` (classes), `pitch`, `stagger`, `width`, `size`, `alpha`, `from`, `grains: { fill, edge, face, rim, stir }`, `light` |
| `points` | a data file's records on a sphere, in groups (look `crisp`) | `from: <input>.records`, `record`, `group`, `spacing`, `rank`, `ranks`, `groups: { <name>: { kind, size, alpha, gain, relief?, color?, overlap?, thin?, lift?, lag?, lit? } }`, `reveal`, `light`, `night`, `scale`, `colors` |
| `limb` | the rim of a sphere as the camera sees it (look `crisp`) | `count`, `share`, `depth`, `glow`, `gain`, `light`, `scale`, `colors`, `ranks`, `alpha`, `shade`, `day`, `size`, `tint` |
| `nodes` | places lighting in order from a hub, the last after the others (look `glow`) | `from`, `per`, `hub`, `match`, `at`, `span`, `power`, `last`, `cluster`, `core`, `beacon`, `colors` |
| `sparks` | a spark from the hub to each node of a `nodes` part as it lights | `of`, `gain`, `grains`, `fly`, `tail`, `lift`, `side`, `colors` |
| `arc` | lifted great-circle arcs from a place, a track each, packets on the solid ones | `from`, `arcs: [{ to, lift?, side?, dash?, delay?, travel?, period?, tail? }]`, `track`, `packets`, `size`, `colors`; anchors `arc<k>`, `to<k>` |
| `arc-ends` | a node at each solid arc's end, pulsing as a packet lands | `from`, `arcs`, `core`, `beacon`, `colors` |

`sequence-light` (a `nodes` part and its `sparks`) and `packets-on-arcs` (an `arc` part and its
`arc-ends`) are recipes (`lib/engine/recipes/`), each run on a sequence clock it is given. globe writes the four
parts out: under its `rng: shared` its ends are drawn between its institutes and its sparks. With `rng: part` the
recipes give the same grains (`test/recipes-globe.test.mjs`).

| look | what |
|---|---|
| `grains` | `lib/grains.js`: a soft additive disc, a slow shallow twinkle, a near fade |
| `tower` | a crisper disc (edge from 0.22 of the radius), the stage's grain (`GRAIN_GLSL`), at most 14 px, faded 1–3 units from the camera; a grain with a normal is lit by a key light and dimmed edge-on, an edge grain gains. Its numbers: the spec's `looks: { tower: { shade, edge, key } }` |
| `crisp` | a small disc with a one-pixel edge, sub-pixel coverage, on a sphere: a surface's groups, the limb (`lib/engine/looks/crisp.js`) |
| `glow` | a core, a halo and a ring for nodes; comets, tracks and packets on arcs (`lib/engine/looks/glow.js`) |

| motion | what |
|---|---|
| `still` | the default |
| `orbit` | `{ lap, lanes: [{ dir, color, offset }], trains, bunched, spread, jitter, alpha, flicker }`: round a `ring` in its frame's xz plane |
| `flow` | `{ lap, trains, length, dir }`: bunches of light along a `polylines` part's lines, from each line's first point to its last (`dir: -1`: the other way), `trains` on a line at once, one running the line in `lap` s, each lighting `length` of the spacing; the grains stand, their alpha follows the bunches (`lib/engine/motions/flow.js`) |
| `rise` | the grains of a `tower-field` (`lib/engine/motions/rise.js`): tiles fly in from `from` and land, towers grow in their group's turn, a class without a height stirs; timed by the step's timeline |

**Steps.** A bus value picks the state with the largest key at or below
it. A state is:

- `show`: `all`, `none` or a list of part ids;
- `fade` (seconds, default 0.8);
- `snap: { from: [k] }`: arriving from step k, the picture is whole at
  once;
- `swing: { deg, period, ease, settle, pivot }`: the whole form turns to
  and fro about a vertical axis;
- `timeline: [{ at, show, over, stagger, name, tile, labels }]`: parts come
  up in order on each arrival (every arrival plays it again), with
  `api.busy` true until the last one is up and `hold` s more. `show` is a
  part, a list, or `<part>.where(class=a|b)`: the items of a `tower-field`
  of those classes, a group whose towers rise one after another in the
  table's order, `stagger` s apart, each over `over` s. The entry that shows
  a `tower-field` whole lands its tiles over its `over`. `tile: [before,
  after]` is a group's tiles' light before and after its turn (default
  [0.7, 0.7]); `labels: { lag, over }` when its words come up; `name` names
  the group in the labels' levels;
- `hold` (s, default 0); `ease: linear | smooth` (the fades' curve).

**A forming sequence** (`sequence`, `lib/engine/sequence.js`, the state
machine of a spec that has one, on a sphere frame): `rise: { over, reveal }`,
`clocks: { <name>: { at, fade?, busy? } }`, `lit: { clock, after, rate }`,
`dim: { rate }`, `far: { from, over }`. A step state then takes `form: {
delay, whole }` (arriving from hidden), `turn` (`{ from, by, tau, creep }` or
`{ to, hold, over, sway, start }`, `lib/engine/motions/turn.js`), `dim`, and
`run: [clock]`; `show: none` hides it at once. A part names the channels
that drive it: `channels: { level, clock, dim, lit }` (levels `rise`,
`reveal`, `lit`, `dim`, `<clock>.fade`). globe is the worked example.

**Presets.** Presets use the library's format. A `path` may be a
generator, which the compiler turns into keys:

- `{ recipe: ease-out, from, to, over, keys, lead }`: `lead` puts the
  first key twice at 0 s;
- `{ recipe: dolly, from, to, over }`;
- `{ recipe: orbit, around, deg, period }`;
- `{ recipe: journey, stops, over, dwell }`.

**Recipes.** A recipe is a fragment of spec with declared params,
`lib/engine/recipes/<name>.yaml` (checked against `recipe.schema.json`).
The compiler expands it before the schema check. A problem in what it
added ends with `[from recipes[0] (clip-handoff)]`. In a fragment:

- `'%name'` is a param's value;
- `'%{name}'` is its text inside a string;
- `{ '%each': list, as, do }` maps a list (`%i` is the index); as an element of a list it is spliced into it;
- `{ '%add' | '%mul': […] }` is worked out at expansion.

`$` references pass through to the scene.

| recipe | adds | params |
|---|---|---|
| `clip-handoff` | presets `look`, `clip-end`, `after`, `drift`; step 2 (snap from 1, the swing) | `bus`, `end`, `rest`, `path` (keys, or the default `ease-out`), `swing`, the notes |
| `zoom-journey` | a preset with a `journey` path through presets; a step whose timeline brings a part up at each stop, at `i × (over + dwell)` s | `bus`, `stops: [{ preset, part }]`, `preset`, `step`, `over`, `dwell`, `keys`, `reveal`, `note` |
| `tower-field` | a `tower-field` part (look `tower`); the step that lands its tiles and raises its towers by class (`groups: [{ where: 'a\|b', at, over, stagger, name, tile, labels }]`); a label under each tower rising with it, the rows' names, a legend | `id`, `rows`, the form's fields, `step`, `hold`, `land`, `groups`, `item`, `row`, `legend` |

`zoom-journey`'s timing holds when `dwell` is a multiple of
`over / keys`, as with the defaults.

**Shot recipes** (`lib/engine/recipes/shot/<name>.yaml`, `for: shot`) are fragments of a shot spec: its `events`,
`warp`, `camera`, `audio`, `units` and `look`. They hold LPPM's iterated decisions with LPPM's values as defaults
(`docs/visual-engine/lppm-patterns.md`). A shot uses them as a scene does: `recipes: [{ use, with }]` merges a
recipe's sections, and `{ use, with }` as an element of `camera.keys`, `audio.cues` or `audio.ducks` puts that list's
entries there (its other sections merged). Lists and maps (`events`, `units`, `audio.inputs`) take a recipe's entries
in the order the shot is written: before the shot's own when `recipes:` stands above the section, after them when
below; a section the shot lacks goes where `recipes:` stands; anything else (`warp`, `look`, `camera.interp`, …) is
set once, and a key the shot has already is a problem. `loadShot` expands them (`expandShotRecipes`), so the
compiler, the render and the catalogue read the expanded shot; `source` stays the yaml's hash. A scene spec cannot
`use` a shot recipe.

| shot recipe | adds | params |
|---|---|---|
| `crossing-slowmo` | `warp`: 1 → `rate` over `ramp`, held to `hold`, the `release` keys back to 1 (fcc6's 1/12) | `anchor`, `rate`, `ramp: { from, to }`, `hold`, `release`, `note` |
| `crossing-camera` | `camera.keys` bound to an event: in close, an arc round it, out with the debris | `event`, `vertex`, `keys: [{ offset, at, dist, yaw, pitch }]` |
| `finale-hit` | `audio.cues` (the music `tracks`, the riser ending at `cut`, the boom on the event) and `audio.ducks` on each `music` cue (under the riser, the breath, back to the arrival) | `event`, `riser`, `boom`, `cut`, `riserGain`, `boomGain`, `tracks`, `music`, `under`, `breath`, `back`, `arrival` |
| `collision-look` | `units.<name>` (lhcb-shaded's collision fields) and the black-ground broadcast `look` | `name`, `station`, `fields`, `palette`, `options` |

**The builder.** A spec unit's `builder.js` is three lines; `index.js`
and `package.json` list it as any other:

```js
import scene from './scene.json'
import { specUnit } from '../lib/engine/stage.js'
export const { install, VERSION, layout } = specUnit(scene)
```

`specUnit` registers one builder under `type`, fields `['pos', 'name']`.
Every scene runs in one shell (`lib/engine/stage.js`): it fetches the
spec's data files (any spec, with a sequence or not; busy while its step
shows it and the data is out, for at most 20 s), draws one `Points` per
look in use, warms for its first three frames once its data is in, sends
the pins and runs a state machine each frame: the steps
(`lib/engine/steps.js`), or the forming sequence (`lib/engine/sequence.js`)
for a spec with a `sequence`. The interface a machine gives the shell is
in `steps.js`; `specUnit(scene, { machine })` takes another. Each look is
a program (`lib/engine/looks.js`): `grains` and `tower` are written round
their `place()` for the motions their parts use (`looks/grain.js`),
`crisp` and `glow` are whole programs on a sphere frame. On a flat frame
the anchors are pins and stops (`<name>-<anchor>`); on a sphere frame they
are pins only (they turn under the camera). A scene with a grain look
returns `frameScale`.

**Labels.** `labels` are words pinned to anchors, drawn as HTML by
`<VisualLabels of="<name>" unit="<id>">` (components/), which reads the
compiled `scene.json` (`lib/engine/labels.js`). An entry is one of:

- `{ anchor, text, side, class, rise-with, style }`: one label;
- `{ each: <part> | <part>.rows, text, class, side, rise-with, markup,
  style, styles }`: one per item (at the item's id) or per row (`row-<k>`)
  of a `tower-field`; `text` and `class` are templates (`{field}` the item's
  or row's own field, `{input.path|date}` an input's);
- `{ legend: { entries: [{ class, text, style, swatch }], note, style },
  rise-with }`: the key, in the slide's bottom right corner.

`text` is HTML; what a template fills in is escaped, and with `markup:
scripts` `_x`, `^x` and `~X` become a subscript, a superscript and an
overline. `style`, `styles` (by class) and `swatch` are CSS properties.
`rise-with: <part>`: an item's label comes up with its own tower, a row's,
the legend and a single label with the part (the timeline's `labels`); the
builder sends the levels with its pins (`levels: { <part>, <group>…, ids }`).
A label that rises with a part that has no timeline (a ring, a line: shown
by a step's `show` list) takes that part's own level: it comes up and goes
as the part does (accel-chain: a machine's name with its machine), and is
not laid out while its part is hidden.
`side` is `below` (each), `left`, `right` (one) or `above`. The component's
props: `of`, `unit`, `scene` (a compiled scene object, read before `unit`:
a deck's own spec, below), `pose` (where the words stand with no frame drawn),
`legend`, `shown`, `object` (the deck's fields), `aspect`, `fov`, `measure`
(laid out, not drawn: the preview's shots use it), `step` (the bus value the
slide stands at: with no frame drawn, only the labels of the parts that
step shows stand; without it they all do). `visuals shot` writes the
words' boxes in each frame to `golden/labels.json` (the gate's lint).

A new form, look or motion is engine code: a module in `lib/engine/`, its
fields in the schema, a row in the tables above and a test.

**A deck's own spec.** A deck can keep a spec in its own folder,
`<deck>/visuals/<id>/scene.yaml`, and compile it with the installed bin:

```sh
pnpm exec visuals compile --root visuals <id>         # → scene.json, scene.lock.json, visual.json beside it
pnpm exec visuals compile --root visuals --all --check
pnpm exec visuals --root visuals validate
```

`--root DIR` (or `$SLIDEV_VISUALS_ROOT`) makes the verbs see that folder's units only; commit the three JSON files
with the yaml, as in the package. In Node the compiler is `slidev-addon-visuals/compile` (`lib/engine/compile.mjs`:
`compileScene(dir)`, `validateSpec(spec)`, `CompileError`). At run time the deck registers the scene from its
`setup/main.ts` through `slidev-addon-visuals/spec`:

```ts
import { registerBuilder } from 'slidev-addon-stage'
import { installSpec } from 'slidev-addon-visuals/spec'
import scene from '../visuals/<id>/scene.json'
export default () => { installSpec(registerBuilder, scene) }
```

`installSpec(registerBuilder, scene, opts?)` registers one builder under the scene's `type`, fields `['pos',
'name']`, and returns `{ VERSION, layout }`. The entry also exports `specUnit`, `resolve`, `labelsOf`, `FETCH`,
`LOOKS` and `machineOf` (its header says what each is). Its words: import the same `scene.json` in the slide's
script and give it as `<VisualLabels of="<name>" :scene="scene" />`. An input written into `scene.json` (`data`, or
a `path` up to 256 KB) needs nothing more; the stage fetches a data file on a release from its `src` (default
`visual-data/<file>`, which the package's vite config serves for its own units only), so give it a `src` the deck
serves. `slidev-stage-check` finds a type in `setup/` only where
`registerBuilder('<type>', …)` is written out, so add the spec's type to the deck's `stage:check` script:
`slidev-stage-check . --types <type>` (`visuals --root visuals types` prints it).

**The Scienced target.** A spec whose `targets` include `scienced`
exports to a Scienced explainer folder (`lib/engine/targets/scienced.mjs`;
`docs/visuals/scienced-export.md`, "From a scene spec"):

```sh
node bin/visuals.mjs export scienced lhc-fcc-rings          # → export/scienced/points/lhc-fcc-rings/
node bin/visuals.mjs export scienced lhc-fcc-rings --pin    # scene.glb's sha256 into scene.yaml, compiled again
bash lib/scienced/check.sh export/scienced/points/lhc-fcc-rings   # Scienced's own checks
```

- `scienced:` in the spec: `slug`, `title`, `summary`, `unit` (metres an
  object unit, default 1), `ground` (`none` or `floor`, for solid parts),
  `presets` (the steps, in order; default every preset), `sources`,
  `credits`, `sha256` (the pins).
- A preset's `text: { title, body, facts, labels }` is its step's words
  (at most 4 facts and 8 labels). A step without them gets TODO
  placeholders, which Scienced's publish check refuses.
- `form: solid` is a part of Scienced's draft: `shape` (`box`, `sphere`,
  `cylinder`, `cone`, `torus`, `capsule`, `tube`, `arrow`, `group`), its
  sizes, `at`, `turn`, `scale`, `parent`, a swatch `color` (`steel`,
  `cobalt`, `sky`, …) and a `finish`. Scienced's compiler builds it. A spec
  with a solid part targets Scienced only, since the stage does not draw
  solids yet.
- With `scienced` in `targets`, the schema and the export keep Scienced's
  limits: at most 32 parts (toggles), 8 labels and 4 facts a step, 40
  steps, node names `^[A-Za-z0-9_-]{1,64}$`, 12 MB.
- `scienced.compile: draft` makes the whole explainer one Scienced draft
  (bubble-chamber). `scienced.layout: bare` lays the merged route out as a
  unit's own build.mjs did (pet-scanner, timepix-chip): the draft first
  (with `scienced.draft.steps`, steps only Scienced's compiler reads),
  then each `form: gltf-builder` part's module (`module`, `toggles`,
  `params`: the escape, unit code the gate counts), its clips, then a
  step a preset with a placed camera (`parent` for a module's frame) or
  a draft step's (`camera: { draft }`). `docs/visuals/scienced-export.md`,
  "A whole draft" and "The bare layout".
- `scienced.stage: { background: "#050507", fog: false }` (a whole draft
  or the bare layout) gives the explainer its own backdrop on the light
  page and the dark one: an empty `stage_look` whose extras Scienced's
  viewer reads. The iOS app up to 1.0.1 has no such reader and draws the
  page's colour, so check the model on cream as well.

## Working on a scene core

```sh
export PATH=~/micromamba/envs/outreach_talks/bin:$PATH
cd packages/visuals
node bin/visuals.mjs shot pet-ring --gl d3d12               # every preset → preview/shots/pet-ring/<preset>.png
node bin/visuals.mjs diff pet-ring                          # against golden/
node bin/visuals.mjs check pet-ring --gl d3d12              # two runs from scratch, compared with each other and with golden/
node bin/visuals.mjs shot pet-ring --probe --gl llvmpipe    # frame times on the weak-GPU proxy (shots.json `ms`)
node bin/visuals.mjs clip pet-ring --gl d3d12               # the whole story as preview/clips/pet-ring.mp4 (30 frames a second)
```

**The capture** (`lib/core/`):

- `page.html` mounts the core alone in a 1600×900 box as its wrapper does: create, `restart()`,
  `setPaused(false)`, `sound: false`, no other option.
- `clock.mjs`, installed before any page code: `Math.random` seeded (mulberry32, seed 1, as the stage's shots
  tool), and `performance.now`, `Date.now` and every rAF timestamp on one clock that moves only by whole frames
  of 1/60 s. The core's own rAF callbacks wait in a queue; the harness runs them frame by frame as fast as
  the GPU draws. The picture at a preset is what the core's own loop drew at that frame, as on a 60 Hz
  screen, never a jump: state that builds up (pet-ring's lines, timepix's charge) builds up as live.
- A preset `{ t, note }` is shot at frame `round(t · 60)`. The cores whose loop starts with a frame of dt 0
  are one frame behind on their own clock; pet-ring, dipole and trigger say theirs (`time`), which
  shots.json records.
- The frame is the page's screenshot of the box (the canvas on black). `shots.json` records the renderer,
  the backend, the frame, the draw calls of that frame and the module's sha256; `visuals golden` keeps them
  in `golden/golden.json` and pins the module's sha256 in `visual.json`.
- `visuals clip` records the story from the same page and clock: a picture every second frame (the drawing
  buffer itself), 4 s past the last preset unless `--seconds` says, encoded as H.264. A clip's k-th picture (counting from
  1) is the story's frame 2k on any machine, so a before and an after can be played side by side.
- `--probe` times the 30 frames before each preset one by one, waiting for the GPU after each (a one-pixel
  read: Chromium's `finish()` only flushes). It does not change what is drawn.
- Everything heavy holds `/tmp/slidev-stage-shots.lock` (the verbs take it themselves).
- Two runs on llvmpipe give byte-identical frames. On d3d12 a few pixels of a few frames move between runs
  (the GPU's rounding: mostly one level, up to 15 on dipole's thin far lines), so `check` allows up to 0.1 %
  of a frame and 24 levels there and says how many; on a CPU renderer it wants every pixel the same. The
  golden diff of two d3d12 runs is 0.00 (mean |Δluma|) and 0.00 % (spec, decisions 21-26).

**A new version of a core:**

1. Edit `<id>/<id>.js` here, never a talk's copy. Keep the core contract (outreach_talks
   `components/scenes/README.md`): imports only `three` and `../kit/sound.js`, `create<Name>Scene(canvas,
   container, opts)` → `{ setPaused, restart, dispose }`, its own rAF loop.
2. Bump `version` and add a `CHANGELOG.md` heading; move or add presets if the story moved.
3. `visuals shot ID --gl d3d12`; look at the frames, and at the motion (`visuals clip ID`). `--probe` (d3d12
   and llvmpipe) if it draws more.
4. `visuals golden ID` (it pins the module's sha256 for the new version), `visuals check ID`, `pnpm test`.
5. A talk takes it with the package's tag (the owner's call) and points its wrapper at the package.

`provenance` stays the 1.0.0 talk file; `validate` compares the module with it only while `version` is
`provenance.version`. From then on `sha256` is the check: a module that changed under the same version fails.

## The gate

A spec unit (`<id>/scene.yaml`, design `docs/superpowers/specs/2026-12-16-visual-engine-spec-design.md` §7)
is checked by one verb:

```sh
node bin/visuals.mjs gate lhc-fcc-rings              # every check; the render slot for the shots
node bin/visuals.mjs gate lhc-fcc-rings --no-render  # no probe, no golden (CI without a GPU)
node bin/visuals.mjs gate lhc-fcc-rings --reviewed --by <role> --why <text>   # after the review: records who and why
node bin/visuals.mjs gate lhc-fcc-rings --calibrate  # measure on llvmpipe, write budget.frameMs.proxy
```

It writes `<id>/gate.json` (`unit`, `version`, `at`, `checks`, `verdict`, `needsReview`, `review.reasons`,
`review.recorded` after `--reviewed`: `{ by, why, at, cleared }`, `git.head`, `git.base`), prints a table and exits 1 when a check fails. The code is in `lib/engine/checks/`.

| check | what | fails when |
|---|---|---|
| schema | `scene.yaml` against `lib/engine/scene.schema.json`, by the compiler's own validator (`validateSpec`; the compiler checks its expanded scene in the compile check) | a field breaks the schema |
| compile | `compileScene` twice, then `checkCompiled` | the two differ; the committed `scene.json`, `scene.lock.json` or `visual.json` is missing or is not the compiler's bytes; the lock's `source` is not the sha256 of `scene.yaml` |
| budget | the lock's grains; one draw call per look in use | tier 0 over `budget.grains`; a tier over the stage's per-builder budget (`FORM_BUDGET` in `packages/stage/stage/budget.js`: 300k, 160k, 60k, 30k); looks over `budget.drawCalls` |
| probe | `visuals shot --probe` on d3d12 at tier 0 and on llvmpipe at tier 2 | a preset's mean frame over `budget.frameMs.strong` (d3d12) or `.proxy` (llvmpipe); on d3d12, a frame over 100 ms on arrival (the hang rule, from `probe.frames.arrivalWorstMs`, below) |
| golden | `visuals shot --gl d3d12`, then `visuals diff` | a frame off the diff's tolerances (mean \|Δluma\| 3, 2 % of pixels) |
| lint | the style lint, below | an error |

A check that cannot run is `skipped`, never `pass`: no compiler on the branch, `--no-render`, no
golden yet, d3d12 not reached on the machine, no `budget.frameMs.proxy`.

`budget.frameMs` has three numbers:

- `strong`: ms a frame on the GPU (d3d12, tier 0), gated;
- `proxy`: ms a frame on llvmpipe at tier 2, as measured, gated. It is a regression check, not a statement
  about laptops. Without it the llvmpipe leg is skipped as uncalibrated, and gate.json keeps the measured ms.
  `--calibrate` measures and writes `proxy = ceil(measured worst × 1.25)` into `scene.yaml`, editing only
  that value in place. Then `visuals compile ID` makes the lock again, and the gate runs again;
- `weak`: the stated estimate for a weak laptop GPU. It is reported, not gated.

On the stage the probe reads, per slide, frames a second and every frame's time (`slidev-stage-shots --probe`,
slidev-addon-stage rc.9 on: `probe.frames`, its README's "Frame times"). The mean frame is 1000 / fps. The browser
draws at 60 Hz at most, so on the GPU the mean resolves nothing under 16.7 ms: a smaller `frameMs.strong` passes
there, and the table says "at the display's 60 fps cap, so ≤ 16.7 ms is all it resolves".

**The hang rule** (no frame over 100 ms on arrival; the venue hitch of 8 Dec 2026) judges
`probe.frames.arrivalWorstMs`, the longest frame from the slide change through the camera's landing, with the GPU
waited for after each drawn frame. It is gated on the strong leg (d3d12, tier 0): a preset's arrival frame over
100 ms fails the probe. On llvmpipe, where most frames are drawn near 100 ms, it is reported (`arrival worst … ms,
not gated`; `hang: 'not gated'` in the leg) and fails nothing. Each leg in gate.json has `arrivalWorstMs` (the worst
over its presets) and every preset's `frames` as the probe gave them. A strong leg with no frame recorded on arrival
(`probe.frames` absent, as from a slidev-addon-stage before rc.9, or `frames.n` 0) leaves the rule **not run**: the
table says "hang rule not run", the check's details have `notRun: ['hang']`, and it is a review reason. Only a mean
over 100 ms judges it then (some frame was over: fail).

Slide 1 of the probe's deck is a unit's first preset, and the page boots on it: its arrival is the first frames
drawn (`from: null`), the shaders' compile included.

**The style lint** (the owner's steer: the principle as a simplified, photorealistic schematic; no
environments or scenery; nothing added for atmosphere):

- errors: a part whose `role` is not `principle`, `context` or `label`; a part whose id or form names
  scenery (sky, stars, starfield, nebula, fog, haze, terrain, landscape, cavern, room, building, tree,
  cloud, backdrop, environment, as a whole word or a part of an `_` or `-` name; "cloud chamber" is not
  scenery);
- warnings: context parts over 40 % of the tier-0 grains; a context part brighter than the dimmest principle
  part (`context-bright`, below); more than 12 parts; a golden with over 6 % of its pixels at luma > 235;
  a mean luma over 70 inside a label's box.

`context-bright` judges a part drawn in its grains' own colour and alpha (looks `grains` and `tower`) from
the compiled tier-0 grains: the mean over its grains of alpha × luma(colour). The mean is the statistic: it
is how the whole part reads, and a part of mixed colours (a map's lines, `{ per: color }`) counts each grain.
A part whose look colours it in its shader (`crisp`, `glow`) is judged from the spec: alpha × luma(color), a
`colors` block by its brightest colour. A part neither can judge is a rule not run (a review reason), never a
pass.

The label boxes come from `golden/labels.json`, the pins in each golden's pixels:
`{ "<preset>": [{ "anchor": "lhc", "x": 812, "y": 300, "w": 160, "h": 40 }] }` (w × h centred on the
pin, 160 × 40 unless given). `visuals shot` writes it for a spec unit with labels: each box is a label's words as
the frame lays them out (`<VisualLabels measure>` on the preview's slides: laid out, not drawn), its centre and size;
the legend's entries are `legend:<class>`, its note `legend:note`. A spec with labels and no
`labels.json` has that rule skipped.

`lint.allow: [{ rule, part?, preset?, why }]` in `scene.yaml` silences one warning. An entry without a
`why`, or one naming an error's rule, is an error itself.

**What passing means for review.** `verdict: pass` with `needsReview: false` means the unit is merged on the
checks alone, with no xhigh review. `needsReview` is true when:

- a check, a lint rule or the probe's hang rule was skipped or not run;
- a lint warning is not allowed;
- since `git.base`, the commit the last review covered:
  - code changed: a `.js`/`.mjs` file in the unit other than the three-line `specUnit` `builder.js`; any
    `.js`/`.mjs` file under `lib/engine/` but `lib/engine/checks/` (the compiler and what it imports
    included: `lib/engine/tiers.mjs`, the lock's tier budgets); `lib/grains.js`, `lib/pins.js`,
    `lib/defaults.js`, `lib/view.js`; `components/VisualLabels.vue`. Recipe YAML is not code here: what a
    recipe adds is in the unit's compiled files, which the compile check holds to their bytes;
  - the gate's own checks changed (`lib/engine/checks/`: what judged the unit is not what the review saw;
    nothing outside the checks imports from there, a test holds it);
  - a golden changed (`golden/*.png`: retaken with `visuals golden ID`, the golden check passes on it);
  - a `budget.*` number rose or was set (`--calibrate` sets `budget.frameMs.proxy`);
  - `lint.allow` grew (an entry by rule, part and preset that was not there).

`git.base` moves to HEAD when none of that happened since it, or with `--reviewed --by <role> --why <text>`,
which records who reviewed, why, and the reasons it cleared. A unit's first gate has no base, so it goes to
review once.

**gate.json is committed** with the unit, in the same commit as the change it judged (or the one after). It
records the reviewed base (`git.base`) for the next gate, and the verdict the change was merged on. Its
`git.head` is the commit the gate ran on, which is the commit before the one that adds gate.json. A unit's
gate.json is renewed by running the gate again; nothing edits it by hand. Only a run of every check writes it: a
`--no-render` run writes `<id>/gate.partial.json` (ignored by git) and leaves the committed record as it was. New primitives, looks, motions and engine code keep their xhigh review.

## Shots and render

A shot is a recorded clip as a spec: `shots/<id>/shot.yaml` (`lib/engine/shot.schema.json`; design §13) names
library units at stations, events in world time, a time warp, camera keys bound to events, LOD per segment and
sound cues bound to events. The engine records it and mixes its sound on the current pin. A change of angle, timing
or level of detail is an edit of the spec and one render.

```sh
node bin/visuals.mjs compile test-rings              # shots/test-rings/shot.json (the plan) and warp.png (the warp)
node bin/visuals.mjs compile --all --check           # units and shots: the committed files a fresh compile?
node bin/visuals.mjs sound                           # make the synthesised sounds, check every sound against its pin
node bin/visuals.mjs render test-rings               # record, mix, mux: shots/test-rings/render/ (git-ignored)
node bin/visuals.mjs render lppm-finale --audio-only # the sound alone, the events as scheduled (no GPU, no lock)
```

A small one, `shots/test-rings/shot.yaml`:

```yaml
shot: 1
id: test-rings
title: The LHC and FCC rings come up, then turn in slow motion on a boom
length: 8                                   # output seconds
stations: { accel: { pos: [0, 0, 0] } }
units: { rings: { unit: lhc-fcc-rings, station: accel } }
steps: { rings: 0 }
events:                                     # world seconds from the first frame
  rise: { step: { rings: 1 }, at: 0.5 }
  swing: { step: { rings: 2 }, at: 3.0 }
warp:                                       # rate keys, here from the swing's moment
  anchor: swing
  keys: [[-0.6, 1], [0, 0.083333, { hold: true }], [1.5, 0.083333], [2.1, 1]]
camera:
  keys:
    - { at: 0, preset: lhc-fcc-rings/look }
    - { at: swing, offset: -0.4, preset: lhc-fcc-rings/look }
    - { at: swing, offset: 2.4, pose: { at: [10.56, -10.024, 44.912], dist: 42, yaw: 38, pitch: 24 } }
audio:
  inputs: { boom: { sound: lhcb-boom }, riser: { sound: lhcb-riser } }
  cues:
    - { sound: riser, ends: swing, offset: -0.14, gain: -10 }
    - { sound: boom, at: swing, gain: -1 }
  loudness: { target: -16, truePeak: -1 }
```

**Events** are world seconds from the shot's first frame (the slide's opening): a number, `{ at, step, plus }` (a
step set at `at` on the world's clock, the event `plus` later), `{ from: <event>, add: s | '$<unit>.<field>' }`,
`{ output: T }`; `emit: { bus, detail }` or `emit: { set }` sends it on the library's bus (lib/bus.js), `'@<event>'`
in a detail standing for that event's world time (the finale's `start` to lhcb-shaded). `open` and `end` are built in.

**The warp** is the stage's own rate keys `[T, rate]` (smoothstep between, the last holding; `[T, rate, { hold:
true }]` says the span after it is meant to stand still), from the first frame or from an `anchor` event's moment,
solved so the anchor keeps its world time. `warp.png` plots W against T and the rate, with the events. The stall check
flags a span of at least `stall.window` s (0.5) where the world runs slower than `stall.min` (0.1 world s an output s)
without a hold.

**Times of an event.** `shot.json` gives each event `world`, `t` (the warp's exact inverse), `tStage` (the stage's
step that reaches it: under the recorder, rc.10, the world steps once a frame by 1/fps, a right-hand sum that lags the
integral where the rate falls, ~0.11 s of output at 1/12), `frame` (the first output frame that shows it: frame i
shows the world after i steps, as the recorder's event log counts) and `frameT` = frame / fps. Camera keys bind to
`tStage`, sound cues to `frameT`, the observed one when the log has it (`audio.clock: exact` for `t`).

**The camera.** Keys `{ at: <event> | T, offset?, pose | preset: '<unit>/<name>' }`; `interp: stage` writes them as
they are, `pchip` samples a monotone cubic per number every `step` s over `sample: { from, to }` (keys with `control:
false` are written but not used as controls), as the finale's take was written.

**LOD.** `lod: [{ from, to, units: { <unit>: { <field>: value } }, swap? }]`: each field set is an object of its own
on a bus `<name>-lod<k>`, the shot's steps routed to the variant in force; a switch while the unit shows is refused
unless `swap: fade`. The tier is one for the deck (`render.tier`, `--tier`).

**Sound.** `audio.inputs` are sounds (`sounds/<id>/sound.yaml`: a pinned file, or a synthesis whose output is pinned;
`visuals sound`) or pinned files. A cue is `{ sound, at | ends, offset?, from?, to?, gain?, fade? }`: `at` an
event places its start on that event's frame, `ends` its end; `from` and `to` are the source's seconds or `m:ss.xx`;
`gain` is dB or `{ keys: [[s, dB], …], clock: output | cue }`. Ducks are explicit envelopes: `{ target, from, to,
db, shape: linear | raised-cosine | hold | sin2 }` (inside the span only), or `{ under: <cue>, db, attack, hold,
release }` on the others. The filtergraph trims each cue in samples, delays it by samples and multiplies it by its
envelope per sample (`aeval`), then sums unscaled. Two outputs: `<shot>.deck.m4a` at the spec's levels, for a deck
that plays the sound beside the clip with the hits baked in, and `<shot>.m4a` at the loudness target, muxed.

**`visuals render`** builds the shot's deck (one slide: `space.rate`, `cameraRate: 1`, `path`, and `<ShotCues>`,
which sets each step at its world time with `setStepAt`, rc.10, or `setStepLater` on an older stage, and logs each
event as `shot:<name>` in the world's frame), records it with the stage's `slidev-stage-record` (`--slides 1 --clicks
none --max <length> --seed 1`, and `--events` where the recorder takes it) in the render slot, takes each event from
the recorder's log (`observed`: a builder's own entry under its name, as lhcb-shaded's `crossing`; `observed-cue`: the
shot's `shot:<name>`; `scheduled` on a stage without a log), checks each observed one against its schedule (more than
one frame apart: a warning; more than three: an error, and the verb exits 1 after writing its outputs), mixes,
encodes and muxes. In `DIR` (default `shots/<id>/render/`):

| file | |
|---|---|
| `<shot>.mp4` | the picture (x264 slow, crf 18, maxrate 8M, BT.709) with `<shot>.m4a` |
| `<shot>.m4a` | the mix at −16 LUFS and under −1 dBTP: a gain, and a look-ahead limiter (its delay compensated) where the peak needs it |
| `<shot>.deck.m4a` | the mix at the spec's own levels |
| `<shot>.events.json` | each event: `t` and `frame` of the output, `world`, `source` (observed, observed-cue, scheduled), its schedule and the frames between; the log's other entries (`log`) |
| `<shot>.sheet.png` | the frames at the events |
| `<shot>.report.json` | the events, the cuts (each cue's start and end, what it is bound to), loudness and true peak of both mixes, the warp and its stall check, the stage's version and commit, the renderer, and against `reference` (event frames, SSIM at the frames it lists and at the events, the sound's offset and cut points by cross-correlation and by level steps, short-term loudness) |
| `<shot>.deck.md` | the deck that was recorded |

Two renders of one shot on one stage and renderer give the same events, the same audio bytes and (rc.10) the same
pictures, by the recorder's frame hashes (`recorder.frameSha1` in the report); the x264 encode's bytes may differ (`VISUALS_RENDER=1 node --test test/shot-render.test.mjs`).

| shot | what |
|---|---|
| `test-rings` | the pipeline's proof: lhc-fcc-rings, two events, a 1/12 span, a camera move on an event, a riser into a boom |
| `lppm-finale` | LPPM's finale (lhcb_to_fcc6 under starfire_lhcb) from the library's units, with its reference and what is missing |

Its warp, the camera keys bound to the crossing, the hit and its ducks, the detector's fields and the look come from the
shot recipes (README, "Recipes"; `docs/visual-engine/lppm-patterns.md`). Its form with every value written out is
`test/fixtures/written-out/shots/lppm-finale/shot.yaml`; both compile to the same `shot.json` but for `source`.
