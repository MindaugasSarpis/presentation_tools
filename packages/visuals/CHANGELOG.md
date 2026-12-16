# slidev-addon-visuals

## Unreleased

- The engine has one stage runtime (design §9, "one stage runtime"): `lib/engine/stage.js` is the shell every spec runs in (the group, the data files' fetch and its 20 s timeout, the warm-up, the pins, busy, the uniforms each frame, dispose), with a state machine behind one interface (`lib/engine/steps.js`: the steps; `lib/engine/sequence.js`: the forming sequence). `stage-forming.js` is gone. One `stateAt(states, k)` (the state with the largest key at or below k) in `steps.js`.
- Every look is a program the shell draws the same way (`lib/engine/looks.js`). The grain looks' vertex shader (`lib/engine/looks/grain.js`) is written from the motions the parts use (`still`, `orbit` in `lib/engine/motions/orbit.js`, `rise`), not from five flags; its text is as before for the three units.
- A spec without a `sequence` may read a data file: the shell fetches it and draws once it is in (the compiler no longer refuses it).
- The gate: one `runVisuals` (`checks/probe.mjs`) for the gate and the probe, and the schema check is the compiler's `validateSpec` (strict), not a second validator.
- The warm-up is the first three frames once the data is in, shown or not, for every scene (globe counted only the frames it was hidden; the frames differ only in a draw of hidden grains).

## 0.10.0 (16 Dec 2026)

The visual engine: a stage visual as a spec, compiled, checked by one gate, and three units migrated to it with their goldens unchanged (mean |Δluma| 0.00). Design: `docs/superpowers/specs/2026-12-16-visual-engine-spec-design.md`; who does what: `docs/visual-engine/routing.md`.

- The engine (`lib/engine/`, design §3–§5): a stage visual as a spec, `<id>/scene.yaml`, checked against `lib/engine/scene.schema.json`. The forms are pure JS, so the stage and Node draw the same grains: `polylines`, `disc-fill`, `ring`, `column`, `cluster`, `tower-field`, and for a sphere frame `points`, `limb`, `nodes`, `sparks`, `arc`, `arc-ends`. The stage target (`specUnit(scene)`) makes a unit's builder in three lines. Path generators: `ease-out`, `dolly`, `orbit`, `journey`.
- Looks: `grains` (the library's soft disc), `tower` (a crisper disc lit by a key light), `crisp` (a small disc with a one-pixel edge, sub-pixel coverage, on a sphere) and `glow` (nodes' core, halo and ring; comets, tracks and packets on arcs). Motions: `still`, `orbit`, `rise` (a tower-field's tiles landing and towers growing in a timeline's order) and `turn` (a sphere's turn, creep and sway).
- Steps and timelines: a state's `show`, `fade`, `snap`, `swing`, `timeline` (groups by class, `<part>.where(class=a|b)`, `stagger`, `hold`, `ease: smooth`); `api.busy` while one plays. A forming `sequence` (`lib/engine/sequence.js`, drawn by `lib/engine/stage-forming.js` on a sphere frame): rise, clocks, lit, dim, far, a step's `form`, `turn` and `run`.
- `visuals compile ID… | --all [--check]`: scene.yaml → `scene.json` (what the builder imports), `scene.lock.json` (every part's grains at tiers 0–3 by sha256, a golden with no GPU) and a generated `visual.json`. `visuals validate` flags a spec unit whose files were compiled from another scene.yaml.
- The tier cap (`thin.cap`, on by default): a tier whose grains would pass the stage's `FORM_BUDGET` for one builder scales its thinned parts by `max(0, budget × 0.95 − fixed) / capped` (`fixed`: the parts with `thin: false`); a tier under its budget keeps its counts.
- A deck's fields: a param whose default is a colour takes hex, an integer or a CSS colour name (three's `Color`), anything else the default; a param whose default is an object or a list takes a deck's `null` or `false` as the spec's `off` says (lhc-fcc-rings' `turn`, globe's `arcs`), else the default.
- Recipes: `lib/engine/recipes/<name>.yaml`, spec fragments with declared params, used as `recipes: [{ use, with }]` or a part `{ use, with }`, expanded before the schema: `clip-handoff`, `zoom-journey`, `tower-field`, `sequence-light`, `packets-on-arcs`. A `'%{x}'` of a param not given is an error.
- Labels: a spec's `labels` (one, each item or row, a legend), drawn as HTML by the new `<VisualLabels of unit>`; `visuals shot` writes their boxes to `golden/labels.json` for the gate's lint. The CSS classes are `.vl-*`.
- The gate, `visuals gate ID [--no-render] [--reviewed --by ROLE --why TEXT] [--calibrate]` (`lib/engine/checks/`, README "The gate"): schema, compile (all three files byte for byte), budget, probe (d3d12 tier 0, llvmpipe tier 2 against a calibrated `budget.frameMs.proxy`), golden and the style lint (roles, scenery, context share and brightness, part count, glare, busy behind a label) into `<id>/gate.json` with `needsReview`. A review is needed for a skipped check or rule, an unallowed warning, and since the last reviewed commit for changed engine code, changed checks, retaken goldens, a budget that rose and a `lint.allow` that grew. The hang rule (no frame over 100 ms on arrival) is reported as not run on the stage until its probe records single frames.
- The engine's Scienced target (`lib/engine/targets/scienced.mjs`, design §6–§6.1): `visuals export scienced ID` takes a spec unit with `scienced` in its `targets`. The compiler's grains go through the data route's encoder, solid parts (`form: solid`, Scienced's draft vocabulary) go through Scienced's own compiler, a state's swing becomes a clip, a preset becomes a step with its `text`, and the contract lists what is exported at rest. Scienced's limits are checked in the schema and the export. The output is deterministic, and the pin goes into `scene.yaml` (`scienced.sha256`). `docs/visuals/scienced-export.md`, "From a scene spec".
- `lhc-fcc-rings` 1.0.1: the first spec unit, the same grains as 1.0.0 bit for bit at tiers 0–2 (tier 3 capped: 28 498 grains), frames byte for byte the same as its goldens, its presets through `clip-handoff`. Changed export: `layout(o)` returns `{ params, vars, anchors }` (its CHANGELOG).
- `pentaquark-channels` 1.0.1: a spec, the same grains as 1.0.0 bit for bit; `<PentaquarkChannelLabels>` is `<VisualLabels>` with the same props. Changed exports: `table` is gone, `layout(o)` returns `{ params, vars, anchors }`, the label classes are `.vl-*` where they were `.pcl-*` (its CHANGELOG).
- `globe` 2.0.1: a spec with a forming sequence, the same grains as 2.0.0 bit for bit at every tier, the same uniforms, turn, busy and pins frame by frame, its four goldens the same bytes; two draw calls where 2.0.0 had three. `T` is no longer exported; after 20 s without its data file it is no longer busy, and the file is still drawn if it comes (its CHANGELOG).
- No talk imports or styles any changed export (checked: LPPM, LDFK, main). The three units' types, object fields, steps, pins and presets are as before: a talk's slides need no change.

## 0.9.0 (16 Dec 2026)

- A design pass on the scene cores: `bragg-peak`, `cloud-chamber`, `dipole`, `magnetic-tracks`, `spectral-xray`, `timepix`, `touch`, `trigger` and `web` 1.1.0 (each core's `CHANGELOG.md` says what changed and gives its frame times before and after). How each scene's own parts read: tones, light, edges, small things seen from afar. Nothing is added round a scene. The physics, presets, sounds and options are 1.0.0's, and so are the cameras and the timing but for two things their changelogs say: `timepix`'s camera ends lower and closer (from 17 s on), and `dipole`'s beams show through the steel sooner. A talk's wrapper changes nothing; the picture on its slide does, as each changelog says, so look at the slide and at the corners where its numbers stand. `pet-ring` stays 1.0.0. No talk's pin moves with this: the Smart technologies lecture keeps its own copies.
- `timepix-chip` 1.0.0, new (kind `scienced`): the Timepix explainer for Scienced, 15 steps, the lecture scene's chip at 125 times life size with a cut through its layers and the 14 Dec draft's diagrams in one glb of 659,308 B. Built, checked with Scienced's own checks and not published.
- `lib/scienced/`: the Scienced explainers' shared tools (`gltf.mjs`, `shapes.mjs`, `journey.mjs`), moved from pet-scanner; the glb writer takes PNG textures with clamp, repeat and nearest samplers; `lib/png.mjs` writes a PNG. pet-scanner and bubble-chamber rebuild to their published bytes.
- The pinned Scienced checkout defaults to `~/.cache/slidev-visuals/scienced-prod` (was `/tmp/scienced-prod`); `SLIDEV_VISUALS_SCIENCED` still points anywhere.
- `visuals clip [ID…]`: a scene core's story as an mp4, from the shots' page and seeded clock.
- A Scienced unit that is built and not published says so (`scienced.published: []`, `scienced.status`, no `scienced.url`); `visuals publish` reports it.
## 0.8.1 (16 Dec 2026)

- `hex-board` 1.0.1: the names are drawn again once the deck's web font is in, also when the family's name has not changed. In 1.0.0 a deck whose font came after the board was built (LPPM's) kept its names in the fallback typeface.

## 0.8.0 (16 Dec 2026)

- `augustas-flow` 1.0.0, new: AUGUSTAS, the architecture of the owner's ERC proposal, as a world of grains at work (three terraces: the physics tools, the agent's loop, the physicists' four gates; the data in, a schematic spectrum out, the provenance log); on its second step it draws back behind `pentaquark-channels`' field and its output pours into the field. `<AugustasLabels>` names the parts and carries the title. For LPPM's slide 10, in place of an SVG schematic that cost a 267 ms frame on arrival.
- The preview deck: a preset may carry `clicks: { 1: { name: step } }` and `body` (the labels' components a talk's slide puts over the visual), so a click's movement and the words are shot and recorded as a talk shows them.
- `pentaquark` 1.1.0: it gathers out of a cloud (the cloud stands first; five knots condense and light in turn; gluons condense between them and draw them together; the cloud's rim closes into the skin), the quarks are bodies (a lit surface of even grains, the ball in front darkening what is behind it), the curls have depth, and the preset `cover` comes in through the cloud and keeps every quark in the frame and off the title for as long as the slide is up (LPPM's cover; the owner: "Cover slide much more spectacular", "better resolved").
- `hex-board` 1.0.0, new: a group's honeycomb of photo tiles as solids in the world (`hex-board`: a year, a focus, the board parted for the camera) and photographs that stand in it (`photo-panel`), drawn in a picture layer after the stage's post-processing so a face keeps its photograph's colours. The people come from the deck's setup (`installVisuals(…, { options: { 'hex-board': { boards } } })`). `hex-board/check/fidelity.mjs` measures the colours and the sharpness against the source and against the page's own `<img>`.
- `pentaquark-interiors` 2.0.0: the three pictures told apart at a glance, in the cover's vocabulary (quark balls with hot cores, gluon curls, the sea, skins). The molecule is two bodies apart that circle each other and pass bunches of grains between them; the compact state five quarks in one tight skin with a gluon between every two neighbours; the hadroquarkonium a c c̄ core in its own skin inside a wide faint cloud with the light quarks far out. A new layout and pose (`three`), names as companions; thins by tier.
- Review fixes that a deck can see or rely on: `hex-board`'s photographs are capped by the stage's tier (2048, 1536, 1024, 640; portraits 1024, 1024, 512, 384) and made smaller as they are decoded, decoded as an `<img>` shows them (EXIF orientation, colour profile to sRGB); `pos` and `fit` read as CSS's object-position (one value sets x and centres y; keywords); the stage's paper grain comes back when the world is paused or falls back, not only when the board is disposed; a board's `arrive` (s, default 0) holds the first tiles back while the camera pans to it; `hex-board`, `photo-panel`, `pentaquark` and `augustas-flow` make a deck's wrong value (null, a word, a short list) the default once at build, so it cannot stop the world in a frame.

## 0.7.0 (15 Dec 2026)

- `globe` 2.0.0, a design pass: the grains placed by the bake (coasts evenly spaced, the land a Poisson-disc set with its height and hillshade from NOAA ETOPO5, lake shores, a graticule, Lithuania from Natural Earth 1:10m), each drawn as a small crisp disc; the institutes light from CERN outward with a spark each, Vilnius last; a turn that settles into a creep; the projects as packets of light travelling out of Vilnius, the globe turning after the long one; pins `vilnius`, `arc<k>`, `to<k>`. A new data file (`globe-2.0.0.bin`) and new object fields: major. The Scienced export follows it; pins renewed.

## 0.6.0 (15 Dec 2026, tag visuals-v0.6.0)

- Scene cores, a second kind of unit (`kind: "core"`): the talks' framework-free 3D explainers, kept as modules with their presets (story moments in seconds), budgets and goldens. Not stage builders: nothing registers them; a talk imports one as `slidev-addon-visuals/<id>` into its own wrapper. 1.0.0 of World of Particles' ten, from outreach_talks talk/smarttech f20af9e: `bragg-peak`, `cloud-chamber`, `dipole`, `magnetic-tracks`, `pet-ring`, `spectral-xray`, `timepix`, `touch`, `trigger`, `web`; and `kit/sound.js`, the sound they import.
- `lib/core/`: the cores' capture. A page mounts a core as its wrapper does and runs the core's own loop on a clock the harness moves frame by frame (seeded `Math.random`; `performance.now`, `Date.now` and the rAF timestamps virtual), at 1600×900 on the GPU (the stage's launcher, d3d12). `visuals shot`, `golden`, `diff` and `check` take cores; `--probe` times their frames.
- A unit kind `scienced`: an explainer built for Scienced from source in the unit, its build's bytes pinned in `build.outputs` and where it is published recorded in `scienced` (url, versions, model sha256). `visuals check`, `bake --pin`, `shot` (in Scienced's own runtime, on the GPU, `lib/scienced/capture.mjs`), `golden`, `diff` and `publish` know it; `lib/scienced/check.sh` runs Scienced's own publish checks.
- `bubble-chamber` 1.0.0, `pet-scanner` 1.0.0 and `lhcb-mesh` 1.0.0, the three explainers live on scienced.org, each rebuilt from source to the published bytes. `lhcb-mesh`'s chain starts from Phoenix's LHCb geometry (Blender 4.5.14 gives Innoday's decimated mesh byte for byte).
- A bake may be `heavy` (a build script that runs Blender), and a build's work folders are not outputs.

## 0.5.0 (14 Dec 2026)

- `pentaquark-channels` 1.0.0, new: the b-hadron decay channels for hidden-charm pentaquark searches as a field of towers, height and colour by status, from a sourced table of 27 channels; `<PentaquarkChannelLabels>` names them.

## 0.4.0 (14 Dec 2026)

- `lis-module` 1.2.0: the grains sampled from the module's CAD itself (the owner's STEP file, private), with each face's own normal and the parts' real feature edges; an even spread. Same builder, presets and file format as 1.1.0.

## 0.3.0 (14 Dec 2026)

- `lis-module` 1.1.0: finer grains with normals from the published ones (296 000), its own shader, a pulse with a head and a tail that spills into the mats, a slow camera move and a perpetual `turn` (the owner on LPPM slide 13: "more resolved and dynamic, some panning, orbitting").
- `lhcb-shaded` 1.1.0: the SciFi focus reads as three stations, not a white glow.
- `lhc-fcc-rings` 1.0.0, new: the LHC and FCC rings live, to take over from the clip lhcb_to_fcc2.mp4 at its last frame and keep moving.
- Components (the addon now ships `components/`): `<VisualPin>` keeps a word beside a part while the camera moves (the builders send their anchors' places on screen, `slidev-visuals:pin`); `<VisualAfterClip>` hands a slide from its clip's last frame to the live world.
- `visuals pose ID PRESET --origin x,y,z` prints a preset as a slide's `space:`. A preset's path key may carry its own `at` (a pan). A version that changes only its builder keeps its data files (lhcb-shaded 1.1.0 draws `lhcb-shaded-1.0.0.bin`).
- `visuals export scienced` follows the new looks (lis-module's shading from its normals; the focus by lhcb-shaded's `focus`); pins renewed.

## 0.2.0 (14 Dec 2026, tag visuals-v0.2.0)

- `visuals export scienced`: lis-module, lhcb-shaded and globe as Scienced explainer folders (manifest format 1; scene.glb with quantised, meshopt-compressed grains, LOD chunks and a mobile prefix; a points route for Scienced's grains hook and an instanced route for its stock viewer; dark and light themes), deterministic and pinned in each visual.json (`export.scienced`). `scripts/scienced-reference.mjs` renders an export with the hook. Contract: docs/visuals/scienced-export.md.
- meshoptimizer 0.25.0 (exact) as a dependency.

## 0.1.0 (14 Dec 2026)

- The library: `lis-module` 1.0.0, `globe` 1.0.0, `lhcb-shaded` 1.0.0, `pentaquark` 1.0.0, `pentaquark-interiors` 1.0.0; their data on the `visuals-data` release; the `visuals` CLI; the preview deck. Spec: docs/superpowers/specs/2026-12-13-visual-library-design.md.
