# Looks and fast checks (feat/look-iterate)

Goal: a new look of a course is one file and one setting, seen in minutes; a content change is checked in minutes, on the
slides it touches. Branch from `feat/course-plug-2` 7c49826, rebased onto the tag when rc.13 is set.

## What the survey found (course at blocks-2027 dc504ffe)

- The accent is typed in the deck setup (Shiki, Mermaid), three stylesheets, the workbook's stylesheet, the landing and its
  generator, five figure modules. All but the figure modules are the packages' files after the course plug.
- 505 of the course's committed SVGs and one JSON hold the accent as a baked value, some also as a tint mixed with the
  ground (#111a20 is 10 % of it). They are loaded as images, so a CSS variable does not reach them.
- The slides and the figures have two grounds: the look course-2027 sets its own greys, the figures keep tokens.json.
- A deck builds in seconds; the time of an iteration is the edits, the figures and the gates.

## Files

    packages/style/
      tokens.json                 the base values (as now)
      looks/course-2027.json      a look: { about, css: "course-2027", slides: {ground and text of the slides} }
      looks/course-2027-deep.json { about, extends: "course-2027", colours: { accent: "#…" } }
      look/index.mjs              loadLook(name), the resolved palette, contrast, recolour(text) for baked values
      look/vite.mjs               the deck's plugin: virtual:presentation-look (values, CSS), figures recoloured on the way out
      look/colours.js             the colours as JS for setup files; in a deck the plugin answers with the look's values
      slidev/setup/vite-plugins.ts   loads it in every deck with the theme
      slidev/looks/course-2027.css   rules only; its colour block moves to the JSON
      bin/style.mjs               `look list|show|check`, `figures build --look`
      lint/palette-lint.mjs       the gate: a palette value typed outside the look files
    packages/course-slides/setup/{shiki,mermaid}.ts   read the look
    packages/course/slides/
      look-preview.mjs            `course look preview`
      changed-slides.mjs          slides changed since a ref
      check-fast.mjs              `course check --changed [ref]`, `course check --slides 07:20-25`
      gen-landing, build-landing, landing-default, workbook.mjs   read the look; check-demos, check-runners: the font wait

A course may keep a look of its own in `<content>/looks/<name>.json`, found before the package's: a colour can be tried
without a release of the tools.

## Rules of a look

- `colours` reach everything: slides, code, diagrams, figures, workbook, list page. `slides` reach the slides and the list
  page only (the figures keep the base's ground). `c1` follows `accent` unless it is given.
- `css` names the rules (`slidev/looks/<css>.css`, the class on `<html>`); `extends` takes another look and changes values.
- Chosen by `slides.look` in course.yml, by `look` of a deck in decks.json, or by `--look` / `PRESENTATION_LOOK` for one run.
- Baked values (committed SVG and JSON) are replaced in the build's output, exact values and the whole-percent mixes with the
  ground; the sources stay. The check: a figure family drawn again with the look gives the same bytes as the recoloured one.
- The lecture axis is in no look.

## Order

- [ ] 1 look files, resolver, plugin; the theme, Shiki, Mermaid, landing, workbook read it; course-2027 unchanged
- [ ] 2 figures: recolour, `figures build --look`, the check between them
- [ ] 3 the gate
- [ ] 4 `course look preview`
- [ ] 5 `course check --changed / --slides`, the font wait in check-demos and check-runners
- [ ] 6 proof on a scratch conversion: identical shots with course-2027, a second look everywhere, timings
- [ ] 7 review by a reader who did not write it, CI, report

## For the next release (rc.15)

Trial merges on 1 January 2027, not kept:

- `feat/release-2` conflicts with this branch in `CHANGELOG.md`, `packages/visuals/test/accel-chain.test.mjs` and
  `packages/visuals/test/catalogue.test.mjs` (the tests' temporary folders moved to `tmp.mjs` here). It changes nothing in
  `packages/style`, `course`, `course-slides` or `explain3d`.
- `feat/r2-style` conflicts in `CHANGELOG.md` and `packages/style/CHANGELOG.md` only.
- The version of `packages/visuals` was not raised here: only its tests and the clean-up of its work folders changed.
