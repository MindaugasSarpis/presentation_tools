# The visual library: versioned, reproducible, upgradable 3D visuals

13 Dec 2026. Branch `feat/visual-library`, from `feat/engine-v1` (v1.0.0-rc.8 and
one docs commit). The package is `packages/visuals` (`slidev-addon-visuals`).

The owner, 13 Dec: "So I will try to improve the visuals on [the design model], I then want
all the visuals to be reproducible across the talks (I might end up putting
some of them on scienced as explainers) so kind of versioned, reproducible,
upgradable"; "also in tools make everything ready for good visuals, will just
wait for [the design model] tomorrow to actually render"; then, through Home: "want to keep
rendering to the GPU, and [the design model] should just do whatever needs to be done to
prepare the designs".

What this spec covers:

1. One place for each visual: its code, its data, how the data is made, its
   cameras and its reference pictures.
2. Talks pin a visual by version and upgrade by bumping the pin. A deployed
   talk keeps its own copy until it chooses to move.
3. Rendering stays live on the GPU (WebGL, the stage). A **bake** prepares
   data: point sets, normals, geometry. It does not pre-render video. Plates
   and stills remain only the fallback for a machine without WebGL.
4. The improvement work itself ([the design model], 14 Dec) is not designed here. The
   brief is `docs/visuals/design-brief-2026-12-14.md`.

## 1. Inventory (13 Dec 2026)

`W` = `outreach_talks/.claude/worktrees`, `M` = outreach_talks `main`. Pins
are each talk's `slidev-videos#<tag>` in its `package.json`. "Live" means a
stage builder drawn in WebGL every frame.

| # | Visual | Code | Data, and how it is made | Inputs, licence | Used by (pin) | Rendered | Owner's notes |
|---|---|---|---|---|---|---|---|
| 1 | **LIS / SciFi module end** | the kit's lhcb `detector` (`packages/stage/stage/plugins/lhcb.js`) on a talk file; LPPM's `setup/lispulse.js` (`lis-pulse`, the light packets) | `public/data/lis-module.bin`: 1 221 320 B, 152 665 grains, Int16 [x, y, z, group] mm. Made by LDFK's `bake/lis_module.py` (FreeCAD, seed 7, run on the owner's Mac, FreeCAD version not recorded) | the owner's SciFi module STEP file, 27 Nov 2026, private, **not on this machine** | LDFK (v0.11.0, slides 8–13), LPPM (rc.8, slide 13) | live | LPPM l.306: "slide 13 could be more resolved and dynamic, some panning, orbitting" |
| 1b | LIS flag clip | M Innoday `hero/lis_scene.py` (copy in `tools/lis/`) | procedural Blender Cycles scene, unseeded → `lis_flag.mp4`, `lis_last.jpg`, depth, `lis.json` (videos-shared) | the owner's SciFi drawing | MasterTalk, LDFK, Licėjus, Karjera | clip | — |
| 2 | **Globe of LHCb institutes** | `setup/globe.js` (`collab-globe`) in 4 versions: Innoday d4ce80ca, MasterTalk 0177a194 (= 9ea9c10), LPPM 3630348a (115 lines marked LPPM), Tokyo = Licėjus f7b2444e | `globe.json`. Innoday's: `hero/globe_map.py` (NE v5.1.2, seed 11), 172 806 B, shared by Innoday, MasterTalk and LPPM before 13 Dec. LPPM's of 13 Dec: `bake/globe_hires.py` (NE 1:10m inside Europe, seed 7), 519 099 B. Tokyo/Licėjus: Innoday's with 3 cities and Japan at 1:10m, 168 290 B | Natural Earth (public domain); LHCb institutes from CERN Greybook (21 Oct 2026; places from NE and OSM Nominatim) | Innoday (v0.8.3), MasterTalk (rc.8), LPPM (rc.8), Tokyo and Licėjus (v0.11.0) | live; Tokyo also `globeb.mp4` and `globe_loop.mp4` | LPPM 13 Dec: "Make UK better resolved and the earth less blurry overall" (done by the 13 Dec bake); 8 Dec: "point where LHCb institutes are more resolved" |
| 3 | **LHCb detector, shaded** | Innoday `setup/detector.js` @ c1a826e; LPPM `setup/idetector.js` (Innoday's plus 6 changes marked LPPM); Karjera's `detector.js` (114 lines apart, mesh mode); Tokyo/Licėjus `setup/takes/detector.js` (Karjera's, for recording only) | `lhcb-grains.bin` 3 768 960 B (459 420 detector grains plus ~11 700 for the person, part 10) and `.shape.bin` 1 884 480 B (normal and edge flag per grain). Made by Innoday's `hero/bake_grains.py` (Blender 4.5.14, seed 7, k 3.8, edges 0.3). Byte-identical in Innoday, Karjera, Tokyo's takes and LPPM | HSF Phoenix `LHCb.glb.zip` (LHCb DD4hep geometry, GPL-3.0, © CERN for the LHCb Collaboration; Phoenix Apache-2.0); Blender Human Base Meshes v1.4.1 (CC0) | Innoday (v0.8.3), LPPM (rc.8), Karjera (v0.8.3), Tokyo/Licėjus takes | live; clips `close_home.mp4`, `close*.mp4`, `mt_close_blue.mp4`, `finale_i.mp4` | LPPM 8 Dec: "magnet is not visible, person looks a bit funny, the previous version was better in innoday" |
| 3b | LHCb detector, the kit's | `plugins/lhcb.js` `detector` | `lhcb-grains.bin` (93 000 grains) and `-dense` (446 400) on the `geometry-lhcb` release, pinned in `stage/data.mjs`. Different bakes from #3: no normals, no person | as #3 | LDFK (`lhcb`), MasterTalk (`lhcb-dense`) | live | — |
| 4 | **Pentaquark forms** | `pentaquark-cc`: Tokyo = Licėjus `setup/pentaquark.js` (576a8a2d); MasterTalk `pentaquarkcc.js` (kgrains bus); LPPM = MasterTalk's. `interior` (molecule, compact, hadroquarkonium): Tokyo = Licėjus `interiors.js`; LDFK = Tokyo's plus a header; MasterTalk's (kgrains, a step with a fade); LPPM = MasterTalk's. `kpentaquark`: MasterTalk = LPPM; Karjera's original differs | procedural at run time; no data files; no fixed seed (they use `Math.random`, which the shots tool seeds) | — | Tokyo, Licėjus (v0.11.0), LDFK (v0.11.0), MasterTalk, LPPM (rc.8) | live; LDFK `pc_forms_loop2.mp4` | Tokyo: "the pentaquark can become more blurry"; "14 should be more dynamic, molecule rotating around eachother indicate some interaction in the middle, the other ones the shell is too static"; "This Pc on the cover, can we also make it better resolved? the blurry points I don't like" |
| 5 | Honeycomb (HexTeam) | `setup/HexTeam.vue`, `HexTile.vue`, `team.ts` in LDFK and LPPM | CSS 3D (stacked `translateZ` layers), portraits | portraits (private to the talks) | LDFK (v0.11.0), LPPM (rc.8) | CSS, no WebGL | LPPM drifted: depth 9 → 3 layers after a 233 ms hang on an RTX 5080 |
| 6 | Dalitz plot | `Dalitz3D.vue` (its own WebGLRenderer): Tokyo = Licėjus = LDFK (4fe812aa); MasterTalk adds a header and loses the axis labels | `dalitz-2019.json` 87 838 B, from W/tokyo `bake/dalitz_digitise.py` (deterministic) | LHCb PRL 122, 222001 (2019), CC BY 4.0 | Tokyo, Licėjus, LDFK, MasterTalk (cut 7 Dec) | live | — |
| 7 | Pc / J/ψp spectrum | Tokyo `setup/takes/histogram.js`; MasterTalk/Karjera `khistogram`; LPPM `AugustasFlow.vue` (SVG sketch, peaks placed by hand) | Tokyo `bake/fit_2019.py` on HEPData ins1728691 **Table 3** (the CSV is not in the repo); MasterTalk/Karjera `jpsip-2019.json` from **Table 2**: two data lineages | HEPData (CC BY 4.0) | Tokyo (clip), MasterTalk, Karjera, LPPM (sketch) | live, clips `data2019d.mp4`, `data_loopb.mp4` | Tokyo: "this we want better resolved not blurry, high fidelity" |
| 8 | LHCb → FCC clip | Karjera's live close (`setup/accel.js`, `accel_map.json`), recorded | `lhcb_to_fcc2.mp4` (LDFK's cut, `videos-2026-12-00-ldfk`; LPPM re-published it unchanged) | OSM (ODbL), NE | LDFK, LPPM, Licėjus | clip | — |
| 9 | MasterTalk zoom and cosmos | `setup/cosmos.js` (`buildCosmos`, n 300 000, mulberry seed 7, colours from `act1_web_last.jpg`); `setup/funnel.js` (galaxies by epoch, Innoday's) | procedural, seeded; clips `act1_zoom_out.mp4` (SpaceEngine edit) and others | SpaceEngine edit, CERN video | MasterTalk (rc.8) | live and clips | "don't want this bulging here" (the cosmos hub); sharper galaxies, "hubble deep field like" (D11: wants a textured-sprite builder, "for Tools"); "fly through this point cloud universe, can be more substantial, busy, better resolved" |
| 10 | Depth maps of photos | `slidev-videos depth` (Depth Anything V2 Small, onnx-community, Apache-2.0) | `hero_*.depth.png`, identical copies in Innoday, Karjera, MasterTalk; **model revision not pinned** | photos with licences | Innoday, Karjera, MasterTalk | live (depth grains) | — |
| 12 | **LHC / FCC ring scene** (new unit, not yet in the library) | Karjera's `setup/accel.js` (`accel`, `word`; the close "as a world of its own": OSM tunnels, Lake Geneva, the border, the Rhône, the ridges as faint surface grains, the LHC ring at 100 m and the dashed FCC ring at 200 m, shafts at Point 8 and the FCC's 8 sites; anchors `lhc`, `fcc`, `p8`, `fccShaft`) | `accel_map.json` 5.9 kB, the same as Innoday's `ring_map.json`, from Innoday's `hero/ring_map.py` (seed 22; its OSM and NE inputs fetched on 22 Oct, not kept) | OpenStreetMap (ODbL: credit "© OpenStreetMap contributors"), Natural Earth v5.1.2 (public domain) | Karjera (v0.8.3, live); recorded as Licėjus `close2.mp4`, cut by LDFK to `lhcb_to_fcc2.mp4` (28 s, silent), which LDFK and LPPM play | live in Karjera; a clip in LDFK and LPPM | Home, 13 Dec, from the owner on LPPM: "last one shouldn't be static as well". LPPM slide 14 ends the clip on a still of the two rings with "LHC" / "FCC", three lines and "Thank you", and holds it through the questions |
| 11 | explain3d explainers | `packages/explain3d/explainers/<name>/` (spec, make, input, data, golden) | already versioned and checked in the toolkit (`explain3d check`) | the course's weather log | the CERN course | SVG | — |

**Where copies have drifted:**

- **Globe:** four code versions. The data has three lineages (Innoday 1:50m,
  Tokyo's with Japan, LPPM's 13 Dec 1:10m Europe).
- **Shaded LHCb:** four code versions. The data is byte-identical in every
  copy. The kit's `lhcb` and `lhcb-dense` are separate, unshaded bakes.
- **Pentaquark forms:** three lineages: Tokyo and Licėjus; MasterTalk, which
  LPPM copied; Karjera's original `pentaquark`.
- **Spectrum:** two HEPData tables. The LPPM sketch is not data.
- **Honeycomb:** LPPM's copy changed its depth and colours for the hang.
- **LIS module and Dalitz:** no drift.

## 2. The unit: a folder per visual

```
packages/visuals/                 slidev-addon-visuals (an addon beside the stage)
├── package.json  index.js        installVisuals(registerBuilder, { only, options })
├── setup/main.ts                 as an addon: registers every builder before the stage boots
├── vite.config.js                serves and emits each visual's data at visual-data/
├── lib/  data.mjs manifest.mjs png.mjs grains.js view.js bus.js
├── bin/visuals.mjs               the verbs (§5)
├── preview/                      the talk-agnostic preview deck, generated (§6)
└── <id>/
    ├── visual.json               the manifest (§3)
    ├── CHANGELOG.md              one heading per version
    ├── builder.js                the stage builder(s); install(registerBuilder, options)
    ├── bake/                     the scripts that make the data
    ├── input/                    small public inputs, committed (a base file, a NOTICE)
    └── golden/                   <preset>.png per camera preset, golden.json (renderer, sha256)
```

It mirrors what explain3d already does for its explainers (`input.json`
pinned by SHA-256, a deterministic `make`, a committed `golden.svg`,
`explain3d check`), at the scale of WebGL forms with data too large for git.

## 3. visual.json

| key | what |
|---|---|
| `id` | kebab-case; the folder's name; part of every data file's name |
| `version` | semver of the visual (§4) |
| `builders` | the stage types it registers (`lis-module`, `lis-module-pulse`) |
| `licence`, `credit` | what a deck that shows it must carry (the credit goes in the last slide's small print) |
| `inputs` | `{ name, sha256, url? \| path?, unzip?, private?, licence, provenance }`: every file the bake reads. A `url` is fetched and checked by `visuals inputs`. A `path` is committed under the folder. A `private` input is put in the inputs cache by hand, never in git or on a release |
| `bake` | `cmd` (argv with placeholders), `env`, `outputs` (output → data file name with `{version}`), `copy` (an input passed through as an output), `tools` (pinned versions), `seed`, `note` |
| `data` | `{ <file>: { release, size, sha256, from } }`: this version's files, as published |
| `published` | an earlier version's files, still served to a deck that names them (`visual-data/<file>`); `visuals bake --pin` moves the old `data` here |
| `object` | the space.json object a talk starts from: `type` and every parameter, with this version's data as `src` |
| `companions` | other objects that belong with it (the pulses, the cradles) |
| `steps`, `name`, `plugins` | the step names it listens to, the object's usual name, engine plugins it needs |
| `presets` | named cameras relative to the visual's station: `{ at, dist, yaw, pitch, path?, steps?, note }`. `path` keys are `[seconds, { dist, yaw, pitch }]` around `at` |
| `budget` | `{ grains, drawCalls, frameMs, notes }` (§7) |
| `usedBy` | which talks carry a copy or pin it, how, and at which toolkit pin |

`visuals validate` checks every manifest. The unit test runs the same check.

## 4. Versions, pins and upgrades

- **A visual's version** (semver, in `visual.json`, with its `CHANGELOG.md`):
  - *patch*: looks the same; code tidied, a bug fixed. The golden diff passes.
  - *minor*: looks better at the same presets and parameters (finer grains,
    a better shader, new data). Goldens are re-shot; a talk keeps working
    without edits.
  - *major*: a talk may need edits (a preset, a parameter or a step renamed
    or removed, the data's format changed).
- **Data files carry the version in their name**
  (`lis-module-1.1.0.bin`). Every published asset stays: a new bake is a new
  version and a new file. That is the `geometry-lhcb` rule.
- **The package** `slidev-addon-visuals` has its own version, and its
  `CHANGELOG.md` lists the visual versions each package version carries. A
  talk pins the package by a tag of this repository, as it pins the stage:

  ```json
  "slidev-addon-visuals": "github:MindaugasSarpis/slidev-videos#visuals-v0.2.0&path:/packages/visuals"
  ```

  To upgrade, the talk moves its pin to a newer tag, runs `pnpm install`,
  runs `pnpm talk review` and looks at the slides that use the visual. The
  tag line `visuals-vX.Y.Z` is separate from the engine's `v1.0.0-rc.N`, so
  a visual can ship without an engine candidate. The package's
  `peerDependencies` say which stage it needs.
- **Holding one visual back.** A talk that wants an older look of one
  visual, while taking another visual's upgrade, sets the older data file in
  its object (`src: visual-data/lis-module-1.0.0.bin` stays served from the
  cache or the release). Only the newest code ships, though. If the older
  look depended on code, the talk stays on the older package tag.
- **Already deployed talks keep working.** Their copies (`setup/*.js`,
  `public/data/*`) are not touched. The library registers new type names
  (`lis-module`, `globe`, `lhcb-shaded`), so a talk can install the addon
  beside its own `collab-globe` or `idetector` without a clash. A talk moves
  to the library when it chooses, and then deletes its copy. LPPM (21 Dec)
  is the first.
- Pin changes in talks, tags and releases are the owner's call, through
  Home. This branch makes none of them.

## 5. Bake, inputs, checks: `visuals …`

`node packages/visuals/bin/visuals.mjs <verb>` (or `pnpm visuals:* ` from the
repo root):

| verb | does |
|---|---|
| `list` | each visual, its data (cached or not), its inputs (present or not) |
| `validate` | every manifest whole |
| `inputs ID` | fetches the public inputs to `~/.cache/slidev-visuals/inputs/` (`$SLIDEV_VISUALS_INPUTS`), checks each sha256, unzips a member if asked; names a missing private one |
| `bake ID [--store] [--pin]` | runs the bake in a temp dir and compares each output with its pin. `--store` puts the outputs in the data cache, so the preview shows a new bake before it is published. `--pin` writes the outputs' sha256 into `visual.json` (bump the version first) |
| `check ID` | bakes twice; exit 0 only if the two runs give the same bytes and they match the pins |
| `preview` | writes the preview deck (§6) |
| `shot [ID…] [--gl d3d12] [--out DIR] [--dev]` | builds the preview and photographs its slides with the stage's `slidev-stage-shots` → `DIR/<id>/<preset>.png` and `shots.json` (renderer, backend) |
| `golden ID` | takes the last shots as `golden/` with `golden.json` |
| `diff [ID…]` | the last shots against `golden/`: mean \|Δluma\| and the share of pixels off by more than 24 levels; exit 1 over `--max-mean 3` / `--max-share 0.02` |
| `publish ID` | prints the `gh release upload` commands for this version's data. It never runs them: a release is the owner's call |

**Determinism:**

- Each bake script fixes its seed.
- `bake.tools` pins the tool versions:
  - Blender 4.5.14 LTS at `~/.cache/outreach_talks/blender/`;
  - FreeCAD 1.1.3 from conda-forge in the micromamba env `visuals-freecad`;
  - Python, NumPy and Matplotlib from the `outreach_talks` env.
- The CLI sets `PYTHONHASHSEED=0` and puts the env's `bin` first on PATH.
- A Blender or FreeCAD bake runs under `flock /tmp/slidev-stage-shots.lock`.
- Shots: the stage's shots tool seeds `Math.random`, drives the clock in
  whole steps and settles each frame. Two runs on one renderer give the
  same engine time. Golden diffs compare runs on the same renderer only;
  `golden.json` records it.

**Proved on 13 Dec 2026:**

- `globe` (`check`: twice the same bytes, and the same as LPPM's `globe.json`).
- `lhcb-shaded` (Innoday's two files, byte for byte, from the pinned Phoenix
  zip, the CC0 person and Blender 4.5.14).
- `lis-module` cannot be re-baked here: the STEP file is missing (§11).
  Its 1.0.0 data is LDFK's file, pinned by sha256.
- **Shots:** `visuals shot --gl d3d12` twice gives the same pixels on every
  golden frame of the five visuals (mean |Δluma| 0.00 on the RTX 5080
  through Mesa d3d12; about 12 s for a visual's presets).

## 6. The preview deck

`visuals preview` writes `preview/slides.md` and `preview/public/data/space.json`
from the manifests:

- one station per visual, 200 units apart, holding its `object` and
  `companions`;
- one slide per camera preset, with the visual's `steps` lit and every other
  visual's step at 0;
- no talk, no text.

`preview/slides.json` maps slide numbers to `id/preset`. The deck uses the
addon itself (`addons: [slidev-addon-stage, ./]`), so it runs the same code a
talk would.

- **Iterate:** `pnpm --filter slidev-addon-visuals preview:dev` (live reload
  on any builder or `visual.json` edit).
- **Shoot:** `visuals shot ID --gl d3d12`.
- **Compare:** `visuals diff ID`.

A preset with a `path` (the LIS `orbit`) is shot where its path settles. A
review of the motion itself is `slidev-stage-record` on the preview's slide,
or the dev server.

## 7. GPU first, and the budgets

The visuals render live on the GPU. On this workstation the stage tools reach
it through `packages/stage/bin/lib/chromium.mjs`, backend `d3d12`:

- Mesa's d3d12 Gallium driver, from `~/.local/share/mesa-d3d12`
  (`outreach_talks/scripts/mesa-d3d12.sh`, `bootstrap.sh --mesa-d3d12`);
- ANGLE over GL on WSLg's X server, Chromium 147 (Playwright 1.59);
- `SLIDEV_STAGE_GL=d3d12` and
  `SLIDEV_STAGE_CHROMIUM_ENV=MESA_D3D12_DEFAULT_ADAPTER_NAME=NVIDIA` in
  `~/.config/outreach_talks/env`.

That is how the 8 Dec hang investigations ran (LPPM's slide 4 on the RTX
5080: worst frame 233 ms, then 83 ms). `--gl d3d12` keeps a run only if the
renderer string says d3d12. If it cannot be reached, a run falls back to
`llvmpipe` (CPU) and says so in `shots.json`; a golden taken on one
renderer is never compared with a run on another.

**The weak GPU.** The machine has only a strong GPU. A weak laptop GPU
(Intel UHD 620 class, the venue PCs, the owner's MacBook) is approximated by:

- the stage's `--probe` (fps and engine-seconds per second per slide) at
  tier 0 and tier 2 (`?stage-tier=2`);
- `budget.grains` checked against the engine's tier budgets (600k at tier 0,
  320k, 120k, 60k), the same way `stage:check` checks its `grain-budget`;
- the hang check of 8 Dec: no frame over 100 ms across the slide changes
  on the RTX.

| visual | grains | draw calls | GPU frame target (weak laptop, 1080p) |
|---|---|---|---|
| `lis-module` 1.0.0 | 152 665 (+ the pulses, ~2 000) | 2 | ≤ 8 ms with the dust |
| `globe` 1.0.0 | 46 000 body + ~31 000 coast + 24 128 land | 3 | ≤ 4 ms |
| `lhcb-shaded` 1.0.0 | 471 120 + 18 000 cradles + 24 000 floor | 3 | ≤ 10 ms; over tier 1's 320k, so it thins by tier |

A version that raises a count states it in its CHANGELOG with the probe's
numbers before and after.

Plates and stills stay the fallback for a machine without WebGL (the
OpenData rule). A talk records them once the visual is final (`pnpm talk
record NAME --plates`): ≤ 30 MB and ≤ 30 s a plate.

## 8. Data on releases

- Data too big for git goes on the release `visuals-data`. Each file is
  pinned in its `visual.json` and fetched by the addon's vite plugin at dev
  and build time (Node fetches it; the browser cannot, since a release asset
  sends no CORS header). It is checked by sha256, cached, served at
  `visual-data/`, and emitted into the build, so the Pages site and the
  venue zip carry it.
- Until a file is published, `visuals bake ID --store` puts it in the cache,
  and the preview and a talk build on this machine find it there.
- 13 Dec 2026: nothing is published yet. The 1.0.0 files are in this
  machine's cache, and `visuals publish ID` prints the upload commands.

## 9. Export to Scienced

Built on 14 Dec 2026 as `visuals export scienced` (0.2.0); the contract agreed with the Scienced study and the
sizes are in `docs/visuals/scienced-export.md`, which supersedes the design below where they differ (the
routes, the viewer hook's extras, additive grains on `stageBackground`). The design of 13 Dec, kept for the
record:

Scienced (`AntanasMisiunas/scienced`) has explainers in
`content/explainers/<slug>/`:

- `explainer.json`: `format: 1`, title, summary, `scene: { model: ./scene.glb,
  toggle: [node] }`, and `steps[]`, each with `camera: { position: cam_<id>,
  target: look_<id> }`, `show`, `facts`, `labels` (anchor empties);
- `scene.glb`: from a Blender `scene.py`;
- `scene-contract.json`: generated from the glb (units, up axis, fps, camera
  FOV and aspect, stats, toggle nodes, steps with cam, look, show, hide,
  clips and labels).

The route, one script per visual family, `bake/scienced.py`, run in Blender
4.5.14 like the other bakes:

1. Read this version's data files, the same bytes the stage draws.
2. Build the scene:
   - **Grains** become glTF **POINTS** primitives with `COLOR_0`, one mesh
     per part or group. Each is a toggle node named `<id>_<part>` (for
     example `lis_module_mats`).
   - **Surfaces** (a decimated mesh, as Innoday's `export_mesh.py` makes for
     LHCb) become ordinary meshes, where a point cloud would not read in
     Scienced's lighting.
3. Turn each camera **preset** into an empty pair `cam_<preset>` /
   `look_<preset>`. The stage's `{ at, dist, yaw, pitch }` maps to a camera
   position at `at + dist · (cos pitch · sin yaw, sin pitch, cos pitch · cos
   yaw)`. The world is stage units, scaled to metres by the visual's own
   `scale`. The stage's vertical FOV is 50°.
4. Turn each **step** into a node set: the `steps` of a preset name what is
   shown.
5. Export `scene.glb` (Draco off, KHR_mesh_quantization on, as Scienced's
   butter scene does) and write `scene-contract.json` from the exported
   file. An `explainer.json` skeleton gets one step per preset; its text is
   written in Scienced, not here.

Open points for Scienced:

- whether its three.js viewer draws POINTS with a usable size (a
  `PointsMaterial` with `sizeAttenuation`), or the export should turn grains
  into tiny instanced quads;
- its byte budget (the butter scene is 2.9 MB; `lhcb-shaded` would be about
  7 MB as points);
- the GPL-3.0 notice for anything made from LHCb's geometry.

Nothing in the stage format blocks this: positions, part ids, normals and
cameras are all in the data and the manifest.

## 10. Decisions

Each was the simpler option, taken without the owner (AFK rule). To change
one, edit this list and the code.

1. **One addon package with a folder per visual**, not a framework and not
   one package per visual. It is the explain3d pattern, and pnpm's git pins
   take one `path:` per package.
2. **A visual's version lives in `visual.json`; a talk pins the package
   tag.** Per-visual git tags would let one talk mix code versions, at the
   cost of a tag line per visual. Not needed yet: holding back data by file
   name covers most cases (§4).
3. **New type names** (`lis-module`, `lis-module-pulse`, `globe`,
   `lhcb-shaded`, `pentaquark-colour`, `pentaquark-interior`), none of which a
   talk registers itself, so the library and a talk's own copy can sit side by
   side during a migration. The review of 14 Dec caught `pentaquark` (which
   Karjera registers) and `lis-pulse` (LPPM's). Since the engine's
   `slidev-stage-check` knows only its own types and the deck's `setup/`
   registrations, a talk lists the library's types in its `stage:check
   --types` (README). A later engine candidate can read
   `slidev-addon-visuals/manifest` when a deck lists the addon.
4. **Builders are moved, not rewritten.** 1.0.0 of each is the code a talk
   runs today:
   - `lis-module` wraps the stage's lhcb `detector` (taken from the plugin's
     `install`; the plugin exports no builder by name) with LDFK's and
     LPPM's parameters as defaults; `lis-module-pulse` is LPPM's `lis-pulse`;
   - `globe` is LPPM's `collab-globe`;
   - `lhcb-shaded` is LPPM's `idetector`, so Innoday's shading with LPPM's
     SciFi focus (step 3) and its immediate build.

   Every library change is marked "library" in the code.
5. **The data plugin is a copy of `stage/data.mjs`'s scheme** over the
   manifests, not an engine change. No new engine candidate is needed. A
   later candidate can merge the two.
6. **Golden shots are PNGs compared by luma**, with tolerances, never by
   checksum across renderers. The golden PNGs are committed (they are small
   and needed for review). Goldens are taken on d3d12 when it is reached.
7. **LIS 1.0.0 data is LDFK's file as published.** A FreeCAD 1.1.3 re-bake
   from the STEP is expected to differ (tessellation), so it is 1.1.0,
   compared by its goldens, not by bytes.
8. **The CAD stays private.** The grains made from it are public, as they
   have been since LDFK's deploy. A denser bake publishes a denser point
   cloud of the same module. The owner decides once they see it (§11).
9. **No CI job yet for the shots.** The CI's Mesa is llvmpipe, and the
   goldens are taken on d3d12. CI runs the package's unit tests (manifests,
   the data plugin, the preview generator, the PNG diff) through
   `pnpm visuals:test` in the stage job. A llvmpipe golden set for CI can
   follow once the looks settle.
10. **The LHC / FCC ring scene is inventoried, not migrated.** It is the
    second customer (LPPM slide 14, after the LIS). Its pieces are Karjera's
    `accel.js` and `accel_map.json`. [the design model] builds it as `lhc-fcc-rings` with
    `visuals new` (§5), so its design is not fixed in advance. The hand-off
    from the clip's last frame can use the stage's takeover
    (`slidev-addon-stage/elements/takeover`, `<StageDepthGrains>`, which
    LDFK's LIS clip used) or a cross-fade onto a world posed at the clip's
    last view.
11. **Pentaquark forms: Tokyo's are canonical** (the owner, 14 Dec). The
    library's `pentaquark` (type `pentaquark`, the cover's colour-charge
    form) and `pentaquark-interiors` (type `pentaquark-interior`; molecule,
    compact, hadroquarkonium) are Tokyo's forms and Tokyo's grain drawing
    (`setup/pentaquark.js`, `interiors.js`, `grains.js` @ 238c22d), byte for
    byte. They are taken through MasterTalk's copies, which change only the
    plumbing:
    - the engine's step bus instead of Tokyo's own (engine v1 drives steps
      from `steps:`);
    - no tick of their own;
    - an optional `name` step with a 1.5 s fade for the interiors.

    They are procedural: no bake. Their check is their goldens.
12. **A visual's shots come from a deck of its own** (only its station). The
    world's seeded random numbers and its clock are shared by every form in
    a deck. On 13 Dec, adding the two pentaquark stations moved the other
    visuals' frames by up to 10 % of pixels, while repeat runs of one deck
    were exact. With one deck per visual, the goldens repeat exactly
    (0.00 on d3d12) and do not depend on the rest of the library. The dev
    preview still shows every visual.
13. **Goldens are full-size PNGs** (1600×900, about 0.3–1.1 MB a frame;
    10.5 MB for the 16 frames of 1.0.0), committed, because they are what
    the owner and [the design model] look at. A version replaces its visual's frames
    (git keeps the old ones).

14. **A version that changes only its builder keeps its data files** (14 Dec, `lhcb-shaded` 1.1.0). Its `data`
    are the earlier version's files under their own names, and `bake.outputs` names them without `{version}`,
    so `visuals check` still compares a bake with them. Uploading the same bytes under a new name would only
    add a second copy to the release. §4's "a new bake is a new version and a new file" stands.
15. **`lis-module` 1.1.0 is refined from the published grains, not baked from the CAD** (14 Dec). The STEP
    file was not on the machine. `bake/refine.py` fits a plane to each grain's neighbours (its normal, a
    sheet's rim), jitters the stored millimetre lattice within that plane, adds grains on the same planes and
    spreads a sheet's grains evenly. Nothing is placed where 1.0.0 had no surface. Its input is the public
    1.0.0 file, by URL and sha256. A bake from the STEP (`bake/lis_module.py`) replaces it when the file
    arrives, as the next version.
16. **The camera's `path` ends; the form goes on** (14 Dec). A stage `path` holds still at its last key (and a
    slide with a path has no idle sway). A visual that must never stand still turns a few degrees to and fro
    by itself (`turn`: lis-module, about its fibre; lhc-fcc-rings on step 2), for ever. The presets' paths
    carry the designed move; a path key may carry its own `at` (a pan).
17. **Pins and the hand-off are components of the addon** (14 Dec): `<VisualPin>` follows an anchor's place
    on screen, which the builder sends as each frame is drawn (`slidev-visuals:pin`); `<VisualAfterClip>`
    hands a slide from its clip's last frame to the live world. The hand-off needs no engine change: the
    slide stands at the clip's last view, the world rests under the clip as always, and at the clip's end
    the component gives the stage a path whose first two keys are both at 0 s (the stage then starts on the
    second, at the speed the first gives the curve), tells it the cover is off (`slidev-videos:cover`) and
    fades the clip in 0.3 s. A longer cross-fade shows the standing last frame and the moving live picture
    apart. An engine candidate could offer the same as its own API; until then this relies on rc.8's
    `pathAt` and cover event, and `test/visuals.test.mjs` pins the path's shape.
18. **`lhc-fcc-rings` is procedural from a committed map** (14 Dec): the map (6 kB) is built into the package
    and the grains come from a seeded generator at build time, so there is no data file to publish. Its
    orange FCC ring is the clip's: the hand-off needs the same picture.

19. **`lis-module` 1.2.0 is baked from the CAD** (14 Dec, the evening: the owner gave the STEP file in the
    session). Two stages, because FreeCAD's Python has no SciPy: `bake/lis_module.py` (FreeCAD 1.1.3) writes
    each part's triangles, `bake/sample.py` (the outreach env) puts the grains on them. The spread is made
    even by dropping candidates, not by moving grains, so every grain lies on a triangle. Feature edges come
    from the welded triangles (two faces whose normals differ by more than 32 degrees). freecadcmd exits 0
    even when its script raises, so stage 1 ends the process itself with a status, and `visuals bake`
    refuses a bake that wrote none of its declared outputs. The STEP file is a private input with its
    sha256 in the manifest; `visuals check lis-module` needs it on the machine. Decision 15's refinement
    (1.1.0) is superseded; its files stay published.

20. **`pentaquark-channels` draws a sourced table, and only its status** (14 Dec, night; the owner on LPPM's
    slide 10: "show like a heatmap with possible pentaquark channels in 3d where the output is"). The input is
    a committed table (`input/channels.json`, pinned by sha256, built into the package): each channel with its
    status of five and its sources. Height and colour say the status and nothing else: no public source gives
    a sensitivity per channel, so none is drawn. Nothing to bake; the grains come from a seeded generator. The
    places and the turns are `layout.js` (no imports), shared by the builder, the labels' component and the
    test. The words are HTML (`<PentaquarkChannelLabels>`), placed by the builder's pins, each coming up with
    its own tower; the legend's words are the table's status classes and its date.

21. **Scene cores are a second kind of unit, `kind: "core"`** (15 Dec; Home, for the owner: "the good visuals
    saved for future edits / versions"). World of Particles' ten 3D explainers (Smart technologies from CERN,
    outreach_talks `components/scenes/` at f20af9e) are framework-free modules with their own rAF loop, not
    stage builders: `create<Name>Scene(canvas, container, opts)` → `{ setPaused, restart, dispose }`. A core's
    folder holds the module, `visual.json` (provenance, imports, presets as story moments `{ t, note }`, budget,
    usedBy with the slide's narration and sources), `CHANGELOG.md` and `golden/`. `loadVisuals()` still returns
    the stage visuals only (`{ kind: 'core' }` or `'all'` for the rest), so the preview deck, `types`, the data
    plugin and the stage's checks are untouched; `problems()` has a core's own rules.
22. **1.0.0 of a core is the talk's file, byte for byte.** pet-ring and timepix carry one marked block more,
    the capture hook of the parked Scienced port (`canvas.__capture`), so `stripCaptureHook()` gives the
    talk's file back and `validate` checks it against `provenance.sha256`. `kit/sound.js` is the talk's
    `components/kit/sound.js` (`kit/kit.json`). The talks' Vue wrappers stay in the talks (they hold the
    talk's fallback picture, its sound bed and Slidev's slide state); `provenance.wrapper` names each with its
    sha256. A later version is the library's own: `visual.json` `sha256` pins the module the goldens were shot
    from (`visuals golden` writes it), and an edit under the same version fails `validate`.
23. **No hook drives the goldens: the page's clock does.** `lib/core/clock.mjs` seeds `Math.random` and puts
    `performance.now`, `Date.now` and the rAF timestamps on a clock that moves only by whole frames of 1/60 s;
    the core's own loop runs frame by frame as fast as the GPU draws. A preset is shot at frame
    `round(t · 60)`, as a 60 Hz screen would show it, so state that builds up (pet-ring's lines, timepix's
    charge) is what an audience sees. A hook that jumped the story clock would have needed a change in every
    core and could draw what the loop never draws (pet-ring sums its lines frame by frame).
24. **Reproducibility, measured.** Two runs on llvmpipe give byte-identical PNGs (59 of 59 frames). On d3d12
    two runs differ in a few pixels of a few frames, in different frames each run: mostly one level, up to 15
    levels on the edges of dipole's thin far lines (the magnets bent onto a 2.9 km circle in the vertex
    shader). Neither the page's compositing (a direct read of the drawing buffer shows the same) nor a cold
    shader cache causes it. `visuals check` for a core requires identical pixels on a CPU renderer and allows
    on a GPU at most 0.1 % of a frame and 24 levels, and reports the count; the golden diff (mean |Δluma|,
    share over 24) gives 0.00 and 0.00 %.
25. **Budgets of a core** come from `visuals shot --probe`: the 30 frames before each preset, timed one by one
    and waited for with a one-pixel read (Chromium's `finish()` only flushes), on d3d12 and on llvmpipe as the
    weak-GPU proxy (8 threads, uncalibrated against a laptop iGPU). On llvmpipe at 1600×900 pet-ring (51 ms at
    `image`) and trigger (33 ms) are the heaviest; the others stay at or under 20 ms. On the RTX every core
    is under 2 ms.
26. **Exports by path only.** `slidev-addon-visuals/<id>` and `/kit/sound`; `index.js` lists `CORES` as
    metadata (version, entry, module path) and imports none, so a deck carries only the cores it imports and
    the addon's setup registers nothing for them. A talk that moves to the library imports the sound from the
    package too: its mute and audio context are module state.

## 11. The owner's answers (14 Dec 2026) and what is still open

1. **The SciFi module STEP file**: the owner will provide it. It goes to
   `~/.cache/slidev-visuals/inputs/module.stp` (private). Then `visuals bake
   lis-module` makes 1.1.0.
2. **A denser point cloud of the module may be published**: "fine".
3. **The `visuals-data` release and the first `visuals-v0.1.0` tag**: "now".
   Made on 14 Dec, after a review and green CI on the tagged commit.
4. **Pentaquark lineage**: Tokyo's (decision 11).
5. **Spectrum lineage**: Tokyo's. HEPData ins1728691 **Table 3**
   (cos θ-weighted), fitted by Tokyo's `bake/fit_2019.py` (3 Breit-Wigners
   plus a Chebyshev of order 6). When the spectrum becomes a library unit,
   it starts from that bake, with the table's CSV as a pinned input.
   MasterTalk's and Karjera's Table 2 file (`jpsip-2019.json`) is not
   carried forward.

## 12. Open engine items (from LPPM, 15 Dec 2026)

- **Plates on a click:** plates are recorded per slide before any click, so a world that appears on a
  click has no plate. LPPM worked around it with a picture. The recorder could record one plate per
  click state (`NN-cK-plate.mp4`), and the fallback could pick the plate of the slide's current click.
- **A slow first frame:** entering an SVG-heavy slide took 267 ms on the first frame (LPPM's
  AugustasFlow). Rasterising or warming the slide's SVG on the slide before would take it out of the
  transition.
