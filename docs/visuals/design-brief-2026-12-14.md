# [the design model] brief, 14 Dec 2026: the visuals

**You are the designer.** The owner wants the talks' 3D visuals to look
good, render live on the GPU, and be reproducible and versioned, so every
talk (and later Scienced) takes the same improved visual by bumping a
version. The plumbing is ready. Your job is the design: shaders, forms,
data, density, cameras, motion. Change whatever the design needs (the
builders, the bakes, the data, the presets), inside the library's folders.
The goals and the checks are below. How you reach them is up to you.

The owner, 13 Dec:

- "So I will try to improve the visuals on [the design model], I then want all the
  visuals to be reproducible across the talks [...] so kind of versioned,
  reproducible, upgradable";
- "want to keep rendering to the GPU, and [the design model] should just do whatever
  needs to be done to prepare the designs".

## Where things are

- Toolkit worktree:
  `~/claude_sessions/presentation_tools/.claude/worktrees/visual-library`,
  branch `feat/visual-library`. Branch from it, or work on it; never in the
  main checkout.
- The library: `packages/visuals/` (README there). One folder per visual:
  `visual.json` (version, inputs, bake, data pins, object defaults,
  presets, budget), `builder.js`, `bake/`, `golden/`, `CHANGELOG.md`.
- The design, the inventory of every visual, the drift between talk copies,
  the decisions: `docs/superpowers/specs/2026-12-13-visual-library-design.md`.
- The engine you build on: `packages/stage` (README: builders, `path`,
  `rate`, `steps`, the takeover, the headless tools).
- Do not edit any talk. LPPM (`outreach_talks` branch `talk/lppm`) belongs to
  another session. The talk takes your work by a version bump, after the
  owner sees it.

## The loop

```sh
export PATH=~/micromamba/envs/outreach_talks/bin:$PATH
cd ~/claude_sessions/presentation_tools/.claude/worktrees/visual-library/packages/visuals
pnpm preview:dev                              # every visual at every preset, live reload: iterate here
node bin/visuals.mjs shot lis-module --gl d3d12   # build + photograph on the GPU → preview/shots/lis-module/<preset>.png
node bin/visuals.mjs diff lis-module          # against golden/ (1.0.0's look)
node bin/visuals.mjs shot lis-module --gl d3d12 --probe   # fps per slide instead of pictures
node bin/visuals.mjs bake globe --store       # re-make data; the preview then shows it
node bin/visuals.mjs check globe              # the bake twice: same bytes?
```

- **GPU, not CPU.** `--gl d3d12` draws on the RTX 5080 through Mesa's d3d12
  driver in WSL; the env already has `SLIDEV_STAGE_GL=d3d12`. A run that
  falls back to llvmpipe says so in `preview/shots/shots.json`.
- **Heavy runs take the machine's slot.** Blender and FreeCAD bakes, builds
  for shots and recordings run under `flock /tmp/slidev-stage-shots.lock`.
  The CLI takes it for you. Other sessions share it, so a run may wait.
- **Motion:** a still cannot judge a camera move. Look at the dev server, or
  record the preview slide:
  `node node_modules/slidev-addon-stage/bin/record.mjs preview/dist /tmp/rec --slides N`
  under the lock. `visuals preview` prints the slide numbers.
- A preset with a `path` is a camera move: `[seconds, { dist, yaw, pitch }]`
  keys around `at`. The stage README's `path` explains the curve.

## When a visual is done

1. Bump its `version` in `visual.json` (minor: looks better, same presets
   and parameters; major: a talk must change something). Add a
   `CHANGELOG.md` heading: what changed, the grain counts and the probe's
   fps before and after.
2. New data gets new file names (`bake.outputs` carries `{version}`):
   `visuals bake ID --store --pin`, then point `object.src` at them.
3. `visuals check ID`: the bake gives the same bytes twice.
4. `visuals shot ID --gl d3d12`, look at every preset, then `visuals golden
   ID`. The old goldens are 1.0.0's: `diff` shows how far the new look moved.
   It should move; that check catches a change you did not mean.
5. `pnpm test` in `packages/visuals` (the manifests, the pins).
6. Commit on the branch (no model name; end with the co-author trailer line
   the repo uses).
7. Report to Home: the visual, the version, and the shots' paths for the
   owner.

**Acceptance for every visual:**

- **Runs live on the GPU** at 1080p. The probe on d3d12 holds 60 fps at
  tier 0. With `visuals preview --tier 2` and a rebuild, it is still smooth.
  `budget` in `visual.json` is updated: grains, draw calls, GPU ms.
- **Fits a weak laptop GPU.** Budget it as an Intel UHD 620 class at 1080p:
  the visual's slide in ≤ 8 ms of GPU time with the dust, and grains within
  the tier budgets (600k at tier 0, 320k, 120k, 60k). The engine thins by
  tier only if the builder reads it (`readGrains` in the lhcb plugin does).
- **No hitch on arrival.** No frame over 100 ms when the slide is entered
  (the 8 Dec hang). Build heavy geometry at boot or on the step before, not
  on the slide's first frame.
- **Reproducible:**
  - `visuals check ID` passes;
  - every input in `inputs` has a sha256, a licence and a provenance;
  - seeds are fixed;
  - the tools are pinned in `bake.tools`.
- **Fallback still possible.** A talk records plates of its slides from the
  live visual (`pnpm talk record NAME --plates`): ≤ 30 MB and ≤ 30 s a
  plate. Plates are only the no-WebGL fallback.
- **Readable on screen.** Text a talk puts over the visual (labels, three
  lines) stays readable: keep the brightness behind text low, or leave room.

## The visuals, in order

### 1. `lis-module`: the SciFi module end (first customer: LPPM slide 13, talk on 21 Dec)

**Goal:** LPPM's slide 13 shows the module's end with the light injection
system (the block of LEDs on the module's edge, the fibre across the mats)
and the light pulses travelling along it. The owner: "slide 13 could be more
resolved and dynamic, some panning, orbitting". Make it:

- finer, so the parts read as parts;
- a slow camera move: a pan or orbit round the module end, with the light
  pulses in view the whole time.

The move must hold through a few minutes of talking. It must loop or settle
smoothly, never stop with a jerk.

**Today (1.0.0):**

- 152 665 grains from LDFK's CAD bake (`lis-module/bake/lis_module.py`,
  FreeCAD, density per part kind in `RULES`).
- Drawn by the stage's lhcb `detector` with the defaults in `visual.json`
  `object`; the pulses by `lis-module-pulse` (in `builder.js`).
- Presets `look`, `end` (LPPM's pose), `end-approach`, and `orbit`, a
  placeholder 50° orbit over 12 s for you to replace.

**Files:**

- `lis-module/builder.js`: you may replace the wrapper with the visual's
  own shader; the stage's `detector` stays as it is.
- `lis-module/bake/lis_module.py`: `RULES` densities, the far fade,
  tessellation.
- `lis-module/visual.json`: object defaults, presets.

**Data and the blocker:**

- Finer grains from the real geometry need the owner's STEP file. On
  13 Dec it was **not on this machine**; the owner will provide it (14 Dec).
  A denser published point cloud is fine (the owner, 14 Dec). When
  it is at `~/.cache/slidev-visuals/inputs/module.stp`:
  1. Record its sha256 in `inputs`.
  2. Run `visuals bake lis-module --store --pin` (FreeCAD 1.1.3 is in the
     env `visuals-freecad`).
- Without it, the design can still go a long way on the 152k grains: size,
  sharpness, shading by part, depth cues, the camera, the pulses.
- Do not invent geometry the module does not have.

**Parts:** the group-to-slot mapping is in `visual.json` `parts`. The light
injection block is group 5 (`scifi` slot), its fibres group 7 (`ecal` slot).

**How LPPM then takes it:**

1. Its slide 13's station uses `{ "type": "lis-module" }` and `{ "type":
   "lis-module-pulse" }` instead of `detector` with `data/lis-module.bin`
   and its own `lis-pulse`.
2. The slide's `space:` takes your preset (`at` plus the station's
   position).
3. It adds `slidev-addon-visuals` at the tag the owner grants.

Home schedules that; the LPPM session does it.

### 2. `lhc-fcc-rings`: the last slide keeps moving (second customer: LPPM slide 14)

**Goal (Home, from the owner on LPPM: "last one shouldn't be static as
well"):**

- Today, slide 14 plays `lhcb_to_fcc2.mp4` (28 s, silent). The clip ends on
  a still of the LHC and FCC rings with "LHC" / "FCC", three "what next"
  lines and "Thank you", and that still stays up, frozen, through the
  questions.
- After the clip ends, the picture should keep moving gently and
  indefinitely, live on the GPU. The hand-off from the clip's last frame
  must be seamless.
- The credits slide (15) can share the same moving backdrop.
- The labels and lines must stay readable.

**New unit:**

1. `visuals new lhc-fcc-rings`, then the two lines it prints.
2. Ingredients that exist:
   - Karjera's `setup/accel.js` (`accel`: OSM tunnels, Lake Geneva, the
     border, the Rhône and the ridges as faint surface grains, the LHC ring
     at 100 m, the dashed FCC ring at 200 m, shafts at Point 8 and the FCC's
     sites; anchors `lhc`, `fcc`, `p8`);
   - its data `public/data/accel_map.json`, the same as Innoday's
     `ring_map.json`, from Innoday's `hero/ring_map.py`. Both are on
     `outreach_talks` main, in `talks/2026_10_26_UzsikraukKarjerai/` and
     `talks/2026_10_23_Innoday/`. Read them there and do not edit.
3. Commit the map as an input. It is OpenStreetMap-derived (ODbL), so its
   licence is "© OpenStreetMap contributors"; Natural Earth is public
   domain. Re-fetching from Overpass is not reproducible; the committed
   JSON is the pinned input.
4. For the hand-off:
   - the stage's takeover (`slidev-addon-stage/elements/takeover`,
     `<StageDepthGrains>`, the README's "takeover"; the LIS clip used it in
     LDFK); or
   - a cross-fade onto a world posed at the clip's last view.

   Pose the world from the clip's last frame (`ffmpeg -sseof -0.1` on the
   clip in the LPPM release `videos-2026-12-21-lppm`, or LDFK's).
5. Presets: the clip's end pose and a slow drift.

### 3. `globe`: LHCb's institutes

**Goal:**

- The 13 Dec data already fixed "Make UK better resolved and the earth less
  blurry overall".
- Left: "point where LHCb institutes are more resolved" (8 Dec), so make
  the institutes' knots crisp.
- The arcs (projects) and Lithuania's outline must stay bright.

**Today (1.0.0):** LPPM's `collab-globe` and its 13 Dec bake (`globe/bake/
globe_hires.py`: NE 1:10m coasts inside Europe's box, 1:50m elsewhere, land
on a jittered grid). Presets: `wide`, `europe` (slide 5), `arcs` (slide 8,
step 2).

**Files:** `globe/builder.js`, `globe/bake/globe_hires.py` (the Europe box,
tolerance, land step), `globe/visual.json`.

### 4. `lhcb-shaded`: the detector

**Goal:** the owner, 8 Dec, on LPPM slide 12: "magnet is not visible,
person looks a bit funny, the previous version was better in innoday".
LPPM's fix was to take Innoday's shaded version, which is this 1.0.0.

- Make the magnet read.
- Make the person read as a person for scale.
- Keep the SciFi focus (step 3: SciFi white, the rest faint).

**Today (1.0.0):** 471 120 grains with face normals and edge flags, from
`lhcb-shaded/bake/bake_grains.py` (Blender 4.5.14, k 3.8, edges 0.3, Human
Base Meshes for the person). Presets: `look`, `side` (slide 12),
`side-approach`, `scifi` (the click).

**Files:** `lhcb-shaded/builder.js` (the shading: `light3`, `shade`,
`edgeGain`, the person's gain), `lhcb-shaded/bake/bake_grains.py`
(per-part budgets in `PARTS`, the edge share).

**Budget:** already over tier 1's 320k. A denser bake must thin by tier.

**Seen on 13 Dec:** the `scifi` preset (step 3, the SciFi white) frames
the SciFi as a blown-out white glow at that distance. LPPM's click shows
the same step; make it read as three stations.

### 5. `pentaquark` and `pentaquark-interiors` (in the library; procedural)

**Goal:** the owner on Tokyo:

- "the pentaquark can become more blurry";
- "This Pc on the cover, can we also make it better resolved? the blurry
  points I don't like";
- on the three pictures: "molecule rotating around eachother indicate some
  interaction in the middle, the other ones the shell is too static".

**Today (1.0.0):** Tokyo's forms (canonical, the owner, 14 Dec) on the kit's
step bus, as LPPM runs them (cover; results slide). Presets: `cover`, `close`; `three`, `molecule`,
`compact`, `hadroquarkonium`.

**Files:** `pentaquark/builder.js`, `pentaquark-interiors/builder.js`,
`lib/grains.js` (the shared point material: `crisp` gives a grain an edge).

No bake: the goldens are the check.

### 6. If time is left (not in the library; owner's notes in the spec §1)

- **MasterTalk's cosmos:** sharper galaxies, "hubble deep field like" (a
  textured-sprite builder), and no "bulging" at the hub. Source:
  `setup/cosmos.js` on `talk/mastertalk`, seeded, n 300 000. Read only;
  start a unit with `visuals new`.

## Not yours tomorrow

Each of these needs the owner's word, through Home:

- tags (`visuals-v0.x.y`);
- the `visuals-data` release and uploads (`visuals publish ID` prints the
  commands);
- pins in talks;
- deploys.
