# Moving the five published explainers out of the package (plan, not done)

The owner's rule of 23 Dec 2026: the package keeps the logic that builds an explainer; the explainers are results
and live in a repository of units of their own. The eight explainers of 23 Dec live there already and build with
`visuals --root .`. Five published ones are still units of `packages/visuals`: `bubble-chamber`, `pet-scanner`,
`lhcb-mesh`, `timepix-chip`, `touch-screen`. This is what moving them means. Nothing here is done yet, and none of
them is removed until the owner says so.

## What uses them

| unit | kind of build | used by |
|---|---|---|
| bubble-chamber 1.1.0 | spec, one whole Scienced draft (`scienced.compile: draft`) | Scienced v2 (public). `test/scienced-draft.test.mjs`: the draft value for value against make_draft.py 1.0.0's (`scienced/bubble-chamber/draft.json` at the repository's root), the pinned scene.glb, explainer.json and draft.json. `lib/engine/recipes/geometry.js` was ported from its make_draft.py (a comment, no import). |
| pet-scanner 1.1.0 | spec, bare layout, `world.mjs` + `lib/pet-ring.mjs` (World of Particles' pet-ring numbers), `lib/bake.py` (numpy, Pillow), committed body meshes | Scienced v2. `test/scienced-bare.test.mjs` (the 1.0.0 draft `pet-scanner/body/draft.json` value for value, the pinned files), `test/catalogue.test.mjs` (a search finds pet-ring and pet-scanner). A unit of the explainers repository uses the same body meshes, and its test compares them with `pet-scanner/lib/*.mesh`. The pet-ring core and the lecture keep their own copies; nothing imports across. |
| lhcb-mesh 1.1.0 | bake (`build.sh`: Blender, `build_mesh.py`, gltfpack), not a spec | Scienced v3–v5. Innoday used its decimated mesh through the tag `v0.8.3`; the talks carry their own copy in `public/data/`. `lhcb-shaded/builder.js` and `test/venue-file.test.mjs` name the file `lhcb-mesh.glb` only. `shootScienced` in `bin/visuals.mjs` has a comment on it. |
| timepix-chip 1.1.0 | spec, bare layout, `world.mjs` + `lib/timepix.mjs` | Scienced v1. `test/scienced-bare.test.mjs` (the 1.0.0 draft at `scienced/timepix-chip/draft.json`, the counter's `draft.info.json`), `test/timepix-chip.test.mjs`. The timepix core and the lecture keep their own copies. |
| touch-screen 1.0.0 | spec, bare layout, `world.mjs` + `lib/font5x7.mjs`, committed hand mesh | Scienced v1. `test/scienced-bare.test.mjs` (the pinned files). |

Also: `test/visuals.test.mjs` asserts the five are published; `test/cores.test.mjs` counts every unit by kind; the
catalogue (`catalogue/index.json`, `index.html`, thumbnails) lists them; the README's table of Scienced explainers;
`docs/visuals/scienced-export.md` and `docs/visual-engine/scienced-migration.md` use them as examples; the package's
`files` packs every `*/visual.json` and `*/scene.yaml`, so each tag carries them.

No talk depends on them through the package: the one talk with a `slidev-addon-visuals` pin (LPPM) pins the tag
`visuals-v0.8.1`, and tags do not change. Talks that show the LHCb mesh read their own copy.

## What would break, and what to do about it

1. **The engine loses its byte-for-byte regression tests.** The draft and bare-layout tests prove that the
   engine still gives the published bytes; they read these units. Keep two small fixtures in the package (a tiny
   whole draft and a tiny bare unit, built and pinned in `test/fixtures/`), and make the explainers repository's
   own check (`pnpm test`: every unit to its pins with the tools at a pin) a step before every tools tag. While
   that repository is private, CI on presentation_tools cannot run it without a secret, so the step is run on
   the workstation and its result recorded in the tag's review.
2. **Paths.** Each unit's bake moves from `{dir}/../lib/…` to `{visuals}/lib/…`; `world.mjs` imports become
   `slidev-addon-visuals/lib/scienced/…` (done for the eight; the glb does not change). `pet-scanner/world.mjs`
   checks numpy, Pillow and libwebp versions and runs `lib/bake.py` with python3: unchanged in another repository,
   but its PATH note must name the env. The old 1.0.0 drafts under `scienced/` at the repository's root go with
   their units (as `<unit>/history/`), or the tests that read them stay here with copies.
3. **History.** Moved with `git format-patch --relative=packages/visuals -- packages/visuals/<unit>` and `git am`
   in date order, as the eight were. The units' gate.json `git.base` names commits of presentation_tools that the
   new repository does not have: the first gate there asks for review once (`no earlier gate records a reviewed
   commit`), which is right.
4. **lhcb-mesh** is a Blender bake, not a spec: `visuals check lhcb-mesh --root …` works (the bake is the unit's
   `build.sh`), `explainer gate` does not (it is for spec units). It moves as it is; a spec port is separate work.
5. **Catalogue.** `visuals catalogue` in the package stops listing them; `visuals --root <explainers> catalogue
   list` lists them there. Rebuild the package catalogue after the move.
6. **README and docs** point at the explainers repository instead of the unit folders.

## Order

One unit a commit, smallest first: touch-screen, timepix-chip, pet-scanner, bubble-chamber, lhcb-mesh. For each:
move it with its history, build it there to its pins, move or copy the tests that read it, then remove it from the
package in the same branch, and run the package's tests and CI. The package's version bumps (a minor: units
leave the published files).
