# slidev-addon-visuals

## Unreleased (16 Dec 2026; the next tag after the two LPPM tags)

- A design pass on the scene cores: `bragg-peak`, `cloud-chamber`, `dipole`, `magnetic-tracks`, `spectral-xray`, `timepix`, `touch`, `trigger` and `web` 1.1.0 (each core's `CHANGELOG.md` says what changed and gives its frame times before and after). How each scene's own parts read: tones, light, edges, small things seen from afar. Nothing is added round a scene. The physics, presets, sounds and options are 1.0.0's, and so are the cameras and the timing but for two things their changelogs say: `timepix`'s camera ends lower and closer (from 17 s on), and `dipole`'s beams show through the steel sooner. A talk's wrapper changes nothing; the picture on its slide does, as each changelog says, so look at the slide and at the corners where its numbers stand. `pet-ring` stays 1.0.0. No talk's pin moves with this: the Smart technologies lecture keeps its own copies.
- `timepix-chip` 1.0.0, new (kind `scienced`): the Timepix explainer for Scienced, 15 steps, the lecture scene's chip at 125 times life size with a cut through its layers and the 14 Dec draft's diagrams in one glb of 659,308 B. Built, checked with Scienced's own checks and not published.
- `lib/scienced/`: the Scienced explainers' shared tools (`gltf.mjs`, `shapes.mjs`, `journey.mjs`), moved from pet-scanner; the glb writer takes PNG textures with clamp, repeat and nearest samplers; `lib/png.mjs` writes a PNG. pet-scanner and bubble-chamber rebuild to their published bytes.
- The pinned Scienced checkout defaults to `~/.cache/slidev-visuals/scienced-prod` (was `/tmp/scienced-prod`); `SLIDEV_VISUALS_SCIENCED` still points anywhere.
- `visuals clip [ID…]`: a scene core's story as an mp4, from the shots' page and seeded clock.
- A Scienced unit that is built and not published says so (`scienced.published: []`, `scienced.status`, no `scienced.url`); `visuals publish` reports it.

## 0.6.0 (15 Dec 2026, unreleased)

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
