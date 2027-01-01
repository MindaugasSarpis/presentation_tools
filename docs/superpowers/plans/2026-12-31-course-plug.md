# The course as content only: inventory and migration plan (31 Dec 2026)

Owner, 31 Dec 2026: "Can now inherit from tools engine, don't need it in the course repo anymore"; "the whole idea is to
have presentation_tools as plug and play solution. Here should only be the content"; "If this is not possible work on
tools as well." Where presentation_tools cannot yet take a piece as it is, presentation_tools changes (new package,
export, CLI verb, config); the course keeps no workaround.

Surveyed: `CERN_lessons_on_data_analysis` at `blocks-2027` d270e0df; `presentation_tools` at `main` 31df5c4
(v1.0.0-rc.11, style-v0.1.3, course-v0.2.1, visuals-v0.13.0).

Kinds: **CONTENT** stays in the course. **TOOL** moves into a package. **IN TOOLS** exists in a package already: the
course deletes its copy and uses the package (after the differences are carried over). **DROP** is removed.

## 1. Inventory

### 1.1 Content (stays)

| Path | What |
|--|--|
| `lectures/content/slides/*.md`, `parked/` | the decks |
| `lectures/content/decks.json` | the manifest (decks, blocks, editions, `front`) |
| `lectures/content/glossary/**`, `terms.json`, `notation.json`, `datasets.json` | glossary tables, registries |
| `lectures/content/data2027/**` | the numbers the slides and demos show |
| `lectures/content/public/**` | figures (SVG), photos, favicon, `lectures.json` is generated |
| `lectures/content/components/*.vue` (about 110), `components/edition2027/*.vue`, `components/p02/*.js`, `demo-digest.js` | the lecture demos: each teaches one lecture's content (BitBulbs, Chi2Valley2027, GateAdder, TextBytes' checksums …). They keep their files; only their imports of the demo kit change (1.2) |
| `lectures/content/components/edition2026/*.vue` | the 2026 demos: content, see question Q2 |
| `lectures/content/seminar01/` (L1 session's branch) | Lecture 1's stage scene spec: content |
| `figures/src/p*_figures.py`, the family modules, `data2027/*.py`, `figures/data/**`, `assets/`, `sizes.json`, `legacy_titles.json`, `lasting_env.json`, `photos.md` | figure sources and their data |
| `scripts/gen-lhcb-figures.py` | a figure source (moves to `figures/src/`) |
| `lectures/workbook/docs/**` (pages, `data/`), `lectures/workbook/mkdocs.yml` (nav, site name) | the workbook |
| `ff2026/projects.yml`, `ff2026/README.md`, `ff2026/lab/` | the student projects page's content (see Q3) |
| `videos/manifest.toml` | which clips, from where |
| `scripts/addresses-2026.json`, `scripts/archive-2026.sha256`, `scripts/fidelity-allow.json` | data the gates read: move to a `config/` folder |
| `docs/authoring.md`, `style-guide.md`, `delivery-log.md`, `seminar-page-recipe.md`, `docs/superpowers/**`, `misc/**` | the course's rules and history |
| `.claude/skills/writing-lecture-slides/` | the course's slide rules |
| `CLAUDE.md`, `README.md`, `env.yaml`, `.gitignore` | (rewritten in phase b) |

### 1.2 Tools (move)

**Slidev theme and look → `presentation-style` (`packages/style/slidev`)**. The package already has a copy of the 2026
theme (parity fixture `ff2027-2c8f433`); the course's theme has moved on since.

| Course path | Status | Target |
|--|--|--|
| `theme/layouts/{cover,quote,section}.vue` | differ from the package | style `slidev/layouts/` (the 2027 cover reads `courseTerm`, `courseWeek`, `aims`; section draws the axis) |
| `theme/layouts/{center-bkg,fact,intro,statement}.vue`, `layoutHelper.ts` | IN TOOLS (same) | delete |
| `theme/styles/{layouts,custom-slides,code,monaco,mermaid-styles,animations}.css` | IN TOOLS, check for drift | style |
| `theme/styles/tokens.css` | IN TOOLS (generated from `tokens.json`; the package's has 13 more custom properties, which the course's landing.css gains) | delete |
| `theme/styles/fonts.css`, `fonts/` (21 files), `fonts-2027-faces.css`, `fonts-2027-signs.css` | partly in tools (`signs/`) | style `slidev/styles/fonts/` |
| `theme/styles/course-2027.css` (550 lines) | TOOL | style `slidev/looks/course-2027.css`: a **look**, chosen by `look: course-2027` in the headmatter (today a `courseWeek` sniff in global-top.vue). S2's new look becomes the next file beside it |
| `theme/fit.ts` (1070 lines: the per-slide text fit), `theme/axis.ts` (the lecture axis) | TOOL | style `slidev/` runtime, started by the theme's own `global-top.vue` |
| `theme/styles/index.ts` | TOOL | style (imports the look named in the headmatter) |
| `theme/package.json` `slidev.defaults` | split | fonts, timer, fade: style (already); `titleTemplate`, `favicon`: course config (`course.yml` → written into each entry) |
| `theme/mermaid-config.md`, `theme/README.md` | TOOL docs | style README |
| `components/figure-look/` (css + Figure Serif) | IN TOOLS, css differs | style `slidev/figure-look/` |
| `lectures/workbook/docs/stylesheets/course.css` | TOOL | style `mkdocs/course.css` (MkDocs Material look from the tokens; new generated file) |
| `figures/src/style.py` (the STIX completion, bitmap refusal, diagram variant, `save()`), `web_fonts.py`, `palette_check.py`, `figures/fonts/**`, `figures/src/build.py` (family runner) | TOOL; style's README says these "stay in the course": that is reversed | style `mpl/` (`pstyle` gains `use()`, `save()`, the 2026/2027 editions) + `presentation-style figures build --only <family>` |

**Slide components, deck runtime, Slidev setup → new addon `slidev-addon-course` (`packages/course-slides`)**: generic
pieces any lecture series could use, Slidev auto-registers them.

| Course path | Status | Target |
|--|--|--|
| `components/{FormulaSteps,MachineCheck,DataCard,QuickCheck,TracebackSteps,MCQ,ScriptRun,ShellLine}.vue`, `edition2027/CodeLines.vue`, `monoText.js`, `useSlideTag.js` | TOOL (slide forms, read data the course passes) | addon `components/`, `lib/`; DataCard reads `datasets.json` through a virtual module the addon's Vite plugin provides |
| `components/demo/*` (DemoFrame, DemoSlider, DemoPlot, DemoAxes, DemoButtons, DemoReadout, DemoScene3D, DemoSym, demo.css, git-diagram.css, gitDiagram.js, fits.js, stats.js, rng.js, fmt.js, useAxis.js, useData.js, useDemoSync.js, usePlay.js) | TOOL: the demo kit 111 lecture demos import | addon `components/demo/`, `demo/*.js` export (`slidev-addon-course/demo/stats`) |
| `components/VideoPlayer.vue` (450 lines) | IN TOOLS (`slidev-addon-videos`, 986 lines, its descendant: session volume kept, fallback chain added) | delete; add the addon; check the course's props |
| `global-top.vue` (⌂ and ☰ menu from `lectures.json`, the axis, the fit start, the 2027 class) | TOOL | addon `global-top.vue`; the fit/axis start goes to the theme |
| `setup/{shiki,mermaid,monaco,code-runners,transformers}.ts` | TOOL | addon `setup/` |
| `vite.config.mts` (chunk split for Shiki/Monaco, figure content hash) | TOOL | addon `vite.config.js` |
| `patches/slidev-addon-python-runner@0.1.3.patch` (one line per print) | TOOL | the addon's Vite plugin rewrites that module at build (no consumer patch), or a fork in the addon |
| `patches/@slidev__client@53.0.0.patch` (countdown past zero) | TOOL | the same Vite transform of `useTimer.ts`; an upstream Slidev PR besides |
| `patches/slidev-addon-explain3d@0.1.1.patch` (axis name clear of ticks, `name.rotate`; Explain3D.vue, engine/axes.js, scene.js, svg.js) | TOOL | into `packages/explain3d` itself (rc.11 lacks it) |
| `.agents/skills/slidev/` (vendored upstream skill, 54 files) | DROP from the tree | `skills-lock.json` restores it (or the tools repo carries it once) |

**Deck-set build, gates, site → `presentation-course` (`packages/course`, CLI `course`)**, configured by `course.yml`
(it already has `look`, `check`, `publish`). New block `slides:` (content dir, manifest, theme look, addons, title
template, editions, landing, workbook, gates).

| Course script | Becomes |
|--|--|
| `gen-entries.mjs` (+ the L1 session's head-file hook), `gen-glossary.mjs`, `notation.mjs`, `timing-model.mjs` | `course slides entries`; `course glossary`; per-deck `head:` in `decks.json` instead of a hook |
| `dev.mjs`, `build-all.mjs`, `prune-figures.mjs`, `preview.mjs`, `serve-local.mjs`, `serve-site.mjs` | `course slides dev <n>`, `course slides build`, `course slides preview` |
| `qa-all.mjs`, `changed-decks.mjs`, `check-slides.mjs` (overflow), `check-fidelity.mjs`, `check-fonts.mjs`, `check-demos.mjs`, `check-runners.mjs`, `check-overview.mjs`, `check-landing.mjs` | `course slides qa [--only] [--changed-since]`, each gate also alone (`course slides check overflow …`) |
| `check-style.mjs` (+ test, + the L1 session's seminar-form hook) | `course slides style`: the slide-convention gate; the prose rules stay in `presentation-style lint`; slide forms come from config, no hook |
| `slide-words.mjs`, `timing-report.mjs`, `curriculum-map.mjs`, `measure-figures.mjs` | `course slides words`, `course timing [--check]`, `course curriculum [--check]`, `course figures measure` |
| `review.mjs`, `contact-sheets.py`, `shots-diff.py` | `course slides review <n> [--since]` (the package's `look` already makes sheets; shots-diff ported to Node) |
| `gen-landing.mjs`, `build-landing.mjs`, `landing/vite.config.mjs` | `course landing build` (the list page from `decks.json`) |
| `build-site.mjs`, `check-site.mjs`, `archive-2026.mjs`, `addresses-2026.mjs`, `edition-switch.mjs` | `course site build|check`: editions in config (`editions: { 2026: { archive: <release asset>, sha256: …, addresses: … } }`, `front: 2027`); output byte-identical, proven by a golden test on the real archive |
| `release.mjs`, `week.mjs` | `course release <n>`; `week` is 2026-only (CLAUDE.md: it stops in 2027): DROP |
| `videos.py` | IN TOOLS (`slidev-videos` CLI: fetch, sync, encode, encode-hq, publish, check): course keeps `videos/manifest.toml` (or `videos.toml`) |
| `render-banner.mjs`, `render-gif.mjs`, `make-gif.py` | `course landing banner|gif` (they drive the built landing) |
| `gen-review.mjs` (`/ataskaita/`, 2026 report page) | DROP: the page is in the 2026 archive (confirm in phase b) |
| `move-week-2027.py` | DROP (one-off migration) |
| `build-ff2026.py`, `check-ff2026.mjs`, `run-ff2026-notebooks.mjs` | see Q3 |
| `.github/workflows/qa.yml` (146 lines) | a reusable workflow in presentation_tools (`.github/workflows/course-site.yml`, `workflow_call`, by tag); the course's file shrinks to about 20 lines |
| `lectures/workbook/docs/javascripts/steps.js` (step view, diagrams) | `presentation-course` `mkdocs/steps.js`, copied in by `course workbook build` |

**The landing's 3D world** (`landing/src/*.js`, shaders, sound, `style.css`, `og.png`): the course's own front scene, but
a three.js engine (sim, rig, fiber, shaders). Proposed: a visuals unit (`collision-landing`) in `slidev-addon-visuals`,
after the harvest session's release 2 (its "cover-collision loop" is the same family); until then it stays. `og.png`
is content.

## 2. Changes to presentation_tools this needs

1. **New package** `slidev-addon-course` (`packages/course-slides`): components, demo kit, global-top, setup, Vite
   config and the two build-time fixes. Depends on `slidev-addon-python-runner`, peer `@slidev/cli >=53`.
2. **style**: the theme brought to the course's blocks-2027 state; looks (`slidev/looks/*.css`, `look:` headmatter
   key); fit and axis runtime; MkDocs CSS generated from tokens; the full Matplotlib style and a figures runner. No token
   value changes (style stays 0.x minor: 0.2.0). The parity fixture is refreshed to a blocks-2027 commit.
3. **explain3d**: the axis-name patch upstreamed, with a test; the course moves from `slidev-videos#v0.12.1` to the
   current repository's tag. The two meanings of `c1`–`c6` (style README "Open") get settled here: explain3d's palette
   reads the style tokens.
4. **course**: the `slides`, `timing`, `glossary`, `curriculum`, `figures`, `landing`, `site`, `release`, `workbook`
   verbs; `course.yml` `slides:` block; ports keep their tests (`check-style.test.mjs`) and get golden tests.
5. **CI**: a reusable `course-site.yml`; `test:all` gains the new package's tests and a smoke build of a two-deck
   example course (`packages/course/example-course/`).
6. Slidev: the root's devDependency stays ^52.1 (the talks); `slidev-addon-course` and the example course have 53.0.0 of their own (the course runs 53.0.0).

Sequencing with the harvest session (release 1 = rc.12 + visuals-v0.14.0; release 2 = photo kit and big-number CSS in
style, publicUrl/useAudienceView, SoundBed, cover-collision loop, histogram + fit): this plan does not touch stage or
visuals. Its style changes are new files (looks, fit, axis, mkdocs, mpl) and the layouts/CSS sync; release 2's style
pieces add their own files. Order proposed: release 1 merges first, feat/course-plug rebases on it and ships as
rc.13 + style-v0.2.0 + course-v0.3.0 (+ the new addon's first version, same tag as rc.13). If release 2 lands first,
rebase again; no shared file is expected beyond `packages/style/slidev/styles/index.ts` and `CHANGELOG.md`.

S2's look: S2 writes its tokens and slide CSS as a style look (`slidev/looks/<name>.css` + new tokens in `tokens.json`).
This plan provides the `look:` switch and the folder; the course then changes one key.

## 3. Migration plan

Each step leaves the live site and every gate green. Equivalence is measured, not assumed: before and after each
course step, a `--flat-base` build of all 14 2027 decks, screenshots of every slide at every first click
(`pnpm qa:shots`), compared with `shots-diff.py --threshold 0`, plus a diff of the built HTML text with hashes
stripped. A difference is fixed in the package, not in the course.

### Phase a: the packages gain the pieces (presentation_tools, `feat/course-plug`)

- a1. explain3d: the patch into the engine; test of a rotated floor-axis name; the course's five 2027 scenes rendered
  with rc.11+patch and v0.12.1+patch and compared (palette meaning).
- a2. style: copy the course theme at a named blocks-2027 commit; looks + `look:`; fit/axis; MkDocs CSS; mpl; refresh
  the parity test. `example/` deck gains a 2027-look slide set.
- a3. `slidev-addon-course`: components, demo kit, global-top, setup, Vite config with the runner and countdown
  transforms (tests: the transforms apply to the pinned versions and fail loudly on any other version).
- a4. course CLI verbs ported one at a time, each with its test; `example-course/` (two decks, one glossary, one
  dataset card, one demo) built and gated in `course:smoke`.
- a5. reusable workflow; CI dispatched on the branch, green.
- a6. Home reviews (a reviewer that did not write it), merges, tags.

### Phase b: the course pins the release and deletes its copies (course, `r27-plug`)

- b1. `package.json`: add `presentation-style`, `presentation-course`, `slidev-addon-course`, `slidev-addon-videos`, and
  explain3d from presentation_tools, each `github:MindaugasSarpis/presentation_tools#<tag>&path:/packages/<p>`. After
  install: `git diff pnpm-lock.yaml`, every `path:` entry present (the pnpm 10.33 pitfall). Nothing else changes; gates
  green.
- b2. `course.yml` written; `gen-entries` replaced by `course slides entries` (headmatter `theme:` the package,
  `addons:` the package addons, `look: course-2027`); `theme/`, `global-top.vue`, `setup/`, `vite.config.mts`,
  generic components and `components/demo/` deleted; the lecture demos' imports of the kit rewritten in one mechanical
  commit (`./demo/x.js` → `slidev-addon-course/demo/x`). Screenshot comparison: zero changed slides.
- b2 checklist (Home, 31 Dec): `scripts/fidelity-allow.json` moves whole to `config/fidelity-allow.json` (`slides.config`),
  with the L1 seminar's five deck-01 photographs (`figures/s01/zoom_first.jpg`, `hero_next.jpg`, `hero_stumpe.jpg`,
  `hero_hadron.jpg`, `hero_pet.jpg`); `addresses-2026.json`, `archive-2026.sha256` and the new `ff2026.sha256` beside it.
  `seminar01/styles/index.css` (about 20 lines undoing the stage kit's global rules on other slides) stays until the
  harvest session's per-slide way out is released, then goes.
- b2 checklist from the review of 31 Dec (fixed or added in feat/course-plug-2):
  - `slides.headmatter: { courseData: data2027 }` in course.yml in place of head lines in each deck.
  - The L1 head file's `addons:` block now adds to the course's addons (M3); it no longer needs to list
    `slidev-addon-course`.
  - decks.json keeps `aims` (without it the 2027 covers show the slug and the aims warning goes silent) and keeps
    `showPrevious: false`; course.yml's ff2026 frozen part gets `hideWithPrevious: true`. The ff2026 asset stays built
    without the noindex line: the site build adds it.
  - `lectures/workbook/docs/stylesheets/course.css` and `docs/javascripts/steps.js` are written by every build: untrack
    and gitignore them (S17).
  - `landing/src/style.css` imports `theme/styles/tokens.css` and `fonts-2027-*.css`, and `scripts/build-ff2026.py:493`
    reads tokens.css: repoint them to `presentation-style/slidev/styles/tokens.css` and
    `looks/course-2027/fonts-2027-*.css` before `theme/` goes (S19).
  - The check-slides fonts fix (a fresh page waits up to 30 s) is in the package; the course's own copy has Home's
    two-line patch until b4.
  - package.json lists `slidev-addon-python-runner` (a deck names it in `slides.addons`).
- b2 steps found by building the course at 2cbc5cc9 from the packed packages (1 Jan 2027):
  - `course-slides-imports lectures/content` runs in the commit that deletes `components/demo/`; without it all 14 decks
    fail on unresolved `./demo/…` imports.
  - `components/figure-look/` goes too, with its 24 imports (`LeaveOneOut.vue`, `MoreYears.vue`, 22 components in
    `edition2026/`): `course-slides-imports` does not touch them, and the theme loads the package's copy. Left in, nine of
    the 2027 decks (02, 04, 06–10, 13, 14) carry a second copy after the demo kit's rules, and labels on deck 13's slides
    31 and 66 turn from grey to white. `.ixf-tl{` must stand once in each deck's CSS.
  - The explain3d patch stays until the course pins rc.13's explain3d; that version was not part of this comparison.
- b3. `patches/` deleted; `pnpm-workspace.yaml` keeps `allowBuilds` only.
- b4. `scripts/` replaced by `course` verbs; `package.json` scripts keep their names and call the CLI (`"qa": "course
  slides qa"`), so `pnpm qa`, `pnpm review 7`, `pnpm timing:check` keep working. Figures: `style.py` and `build.py`
  deleted, `pnpm figures` calls `presentation-style figures build`; one family regenerated to prove identical SVGs.
- b5. `build-site` → `course site build`: the archive's 570 addresses, its bytes, the front switch and `/ff2026/`
  identical; `course site check` against a local build, then against the live site after Home's deploy.
- b6. CLAUDE.md, README.md, `docs/authoring.md` point to the packages' READMEs for tool behaviour.

The lecture sessions (L02–L14 on `r27-lNN-it4`) edit slide files; phase b touches no slide file. b2's import rewrite
touches lecture demo components: done in one commit right after Home merges a round of it4 branches, and announced
through Home so the sessions rebase.

### Phase c: CI and the deploy use the package

- c1. `qa.yml` calls the reusable workflow at the pinned tag (gates, then `course site build`, then Pages).
- c2. A green dispatched run on `r27-plug`; Home merges into `blocks-2027`, and later to `main` and deploys.

## 4. Questions for the owner (through Home)

- Q1. Name of the new addon: `slidev-addon-course` (proposed), or the Slidev pieces as an export of `presentation-course`.
- Q2. The 2026 decks: the deploy serves 2026 from the archive only. Proposed: the 2026 sources stay in the tree as
  content, but leave the gates and builds (no 2026 rendering after the move), so the packages carry the 2027 look and
  the 2026 base only as the archive has it.
- Q3. `/ff2026/`: frozen. Proposed: freeze it as a release asset like `edition-2026` (built once from its pin, SHA-256
  checked); its three build scripts and the Python requirements then leave the tree and CI.
- Q4. The landing's 3D world into `slidev-addon-visuals` as a unit (after the harvest session's release 2), or it stays
  in the course as its scene.

## 5. Phase a as built (31 Dec 2026)

- a1 explain3d: the axis-name patch in the engine; four goldens regenerated; 52 of 52 tests.
- a2 style 0.2.0: the theme at blocks-2027 1114e767 (with the L14 rule
  `.course-2027 .slidev-vclick-target { transition-property: … }` and a test: 72 refits at rest without it, 0 with it);
  looks in `slidev/looks/` (`look:` headmatter, the course look is `course-2027`; a second look would sit beside it, none yet);
  fit and axis started by the theme's global-top for a look; MkDocs CSS from tokens; `presentation-style figures build`
  (647 SVGs of five families byte-identical). 1180 slides of 14 decks compared: the only differences are on slides that
  differ between two runs of the same build (06, 09, 11, 14). (Review M1, M6: the comparison ran through workspace
  links, where neither the lost scoped CSS of cover/quote/section nor the doubled figure-look CSS shows; both fixed in
  feat/course-plug-2, and the packed build is compared again before the tag.)
- a3 `slidev-addon-course` (`packages/course-slides`): the components, the demo kit, the menu, setup, the Vite config;
  the course's two pnpm patches as build-time text replacements that fail on any other version. Three decks
  (247 slides) built with the course's own files and with the addon: 0 slides changed at threshold 0 beyond run-to-run
  noise; `check-demos` the same on both. `docs/import-map.json` (29 files) and the bin `course-slides-imports` do the
  b2 rewrite.
- a4 the `course slides …`, `course site …`, `timing`, `glossary`, `curriculum`, `figures`, `landing` verbs, from the
  course scripts at d270e0df plus the later d1cb8b59 (head file, seminar form) and 77a0bc77 (slide-words counts).
  Entries, glossaries, lectures.json, the timing and style gates and a full site build compared with the course's
  scripts: identical (two decks differ only in the minifier's names in the CodeRunner chunk, which differ between two
  runs too).
- Added on the way, so that a course without the 2026 history works: the old deck addresses from `gen-landing`'s
  list to `decks.json` `redirects`; a course with no `landing/vite.config.mjs` gets
  the package's plain list of lectures (`slides/landing-default/`, no 3D, no web fonts); a course with no
  `mkdocs.yml` in its workbook folder builds without a workbook. `example-course/` (two decks, theme + addon, look
  `course-2027`) is built and opened in Chromium by `course:smoke` (`scripts/slides-smoke.mjs`).

Open after phase a:

- `course site build` keeps the course's layout: the edition under `/<edition>/`, the root from a frozen part or the
  front switch, a workbook required. A course with one edition at `/` needs a `site.at` key (and check-site to follow
  it); not needed by this course, so not built yet.
- `VideoPlayer.vue` stays in the course until `slidev-addon-videos` has a `credit` line (9 course clips use it); then
  `videos: { repo, volume: 0.2, shared: false }` in the course's headmatter. The stored `+`/`-` level key differs, so a
  level set before is not read after the switch.
- `ScriptRun.vue` is lecture-specific (its switches and defaults name one lecture's script): it stays as content.
- The addon build drops three UnoCSS attributify rules (`[blur=""]`, `[shadow=""]`, `[transition=""]`) that no element
  uses; no slide changes, the cause is not fully explained.
- Loading `packages/style/slidev/vite.config.ts` prints Vite's warning on loading ES modules from CommonJS.

Course steps for b2 that come from a3: `look: course-2027` and `courseData: data2027` in the 2027 entries (course.yml
`slides.look`; the head lines), `slidev-addon-course` beside `slidev-addon-python-runner` in `slides.addons` (the addon no longer brings the runner as a
nested addon: review S16), the two
patch lines out of `pnpm-workspace.yaml`. From a4: `decks.json` gains `redirects`, the 26 entries of
`scripts/gen-landing.mjs` `REDIRECTS` (`["slug"]` becomes `"slug"`, `["slug", true]` stays); the course's 404 page was
compared with them there: the same bytes.
