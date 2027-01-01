# Changelog

This package has its own version and tag (`course-vX.Y.Z`).

## 0.3.0 — 2027-01-01

- **A course of decks** (`slides/`, README "A course of decks"): the build, gates and deploy of the data analysis
  course as commands, so the course repository holds only content. `course slides entries|dev|build|preview|qa|review|
  style|words|…`, `course timing`, `course glossary`, `course curriculum`, `course figures measure`, `course landing …`,
  `course site build|check|archive`. Each runs one script, ported from the course at d270e0df with its paths and
  settings read from `course.yml` (`slides:`, `site:`); the defaults are that course's layout. Checked on a copy of the
  course: the entries, the glossary page, the ☰ menu file, timing, the style gate and the curriculum check give the same
  output, and deck 02 builds to the same bytes through `course slides qa`.
- `slides.editions` keeps the decks of an older edition out of builds, gates and timing; `site.frozen` lists the parts
  of the site served from release assets (the 2026 edition at the root, `/ff2026/` in its folder), each checked by its
  SHA-256 and byte for byte after the build. The lines the front-page switch puts on the old pages come from
  `site.switch` (they were text in the script).
- A deck's own headmatter lines (`head` in `decks.json`) and addons (`addons`), and the course's `aims` in `decks.json`.
- The workbook's step view (`mkdocs/steps.js`) is copied into the workbook before every MkDocs run, with the look from
  `presentation-style`.
- The course's old deck addresses moved out of `gen-landing` into `decks.json` `redirects` (26 entries in the course; the
  404 page is the same bytes with them there). The "(2026)" note of the glossary page is written only while a glossary
  names a deck of another edition.
- A course without the course's history: the list page falls back to a plain one in the package when the course has no
  `landing/vite.config.mjs`; no workbook folder, no workbook (build and glossary). `example-course/` (a workspace package:
  two decks, the style theme, `slidev-addon-course`, the `course-2027` look) is built with `course slides build` and
  opened in Chromium in `course:smoke` (`scripts/slides-smoke.mjs`).
- `slide-words` has the course's later count (77a0bc77): table cells, components' visible props, DataCard fields.
- The old edition hidden (the course's e021cc58, 31 Dec 2026): `decks.json` `showPrevious`, off unless set. Off, after
  the front-page switch: the new list names no old address, every old page gets `<meta name="robots" content="noindex">`,
  the old workbook's sitemap lists no page, a frozen folder with `hideWithPrevious` gets the noindex line (the archive
  check expects it), the workbook's A–Z page lists the new terms only, and `course site check` (3c) fails if a page of
  the new edition links an address outside it or names the old edition. On: as before.
- A deck's head `addons:` adds to the course's addons instead of replacing them, so `slides.addons` (the course's own
  addon) always load.
- `presentation-course` ships `mkdocs/` (`steps.js`, which the workbook build copies in): the packed package lacked it.
- `course slides fonts` reads the faces of the look `course-2027` from presentation-style when the course has no
  theme folder of its own.
- `course slides entries` writes a path theme as its real folder (a theme named through a `node_modules` link lost the
  scoped CSS of its cover, quote and section in a build), and course.yml `slides.headmatter` adds deck-level keys to
  every entry.
- `course slides qa`: a fresh page waits up to 30 s for its fonts (4 s after the first slide), and says so when they
  are still loading; the landing check skips its sound passes when the course has no landing app.
- `serve-local` serves byte ranges (the videos seek); `changed-decks` and `review --since` follow course.yml's folders;
  `contact-sheets` runs from the course's root; the 404 page has no report-folder line without `reportDir`.
- The smoke builds the example course from the packed package (`pnpm pack`), with its workbook (MkDocs; required on CI),
  and checks that the layouts' scoped CSS is in the build, the block names and the plain landing.
- The slide gate (`course slides overflow`, check-slides) asks for the faces of each slide's own text and waits for them,
  up to 30 s on the first slide of a page and 4 s on the later ones (`slides/fonts-wait.mjs`, with a test; the course's
  e8374656). `document.fonts.ready` alone resolves at once on a fresh page, before any face is asked for, so a slide could
  be measured in one face and photographed in another. The same wait stands before the steps of a block of code.
- Not ported: the 2026 report page (`gen-review`), the student projects build (`build-ff2026.py`, now a frozen part),
  `week` (2026 only), the video scripts (the `slidev-videos` CLI does that).

## 0.2.1

- A lifetime is the mean life the PDG lists, not ħ/Γ from the width: `course pdg B0 lifetime` gave 1.5114e-12 s (ħ/Γ of the
  width 4.355e-13 GeV) where the PDG 2026 lists 1.5113 ± 0.0027 ps (S042T). ħ/Γ stays only for a particle the PDG lists with a
  width and no mean life (rho(770), J/psi, Z). The command line prints which it used (`mean life (PDG) S042T` or `ħ/Γ from the
  width`), and `lookup()` returns it as `source` (with `pdgid`).
- The mean lives of the PDG 2026 summary tables, from the PDG API's database `pdg-2026.0.sqlite`, in
  `data/pdg-mean-life-2026.json` (32 particles). `course pdg lifetimes <pdg-YYYY.N.sqlite> --out f` writes such a file for
  another edition; `--mean-life f` and the plugin's option `meanLife` read it. A lifetime of an edition without one is refused,
  and so is one the PDG gives only as a limit (p, e).

## 0.2.0

Four commands for the work on one topic, read from the project's `course.yml`:

- `course brief <topic>`: its place in the map, what it may assume, the symbols, terms and labels it owns and may use,
  its sources, its sections or skeleton, the project's format rules and checks, in one text under a size limit
  (40 000 characters unless set); when over, the least needed parts are shortened first, and the size is printed.
- `course check <topic>`: the project's steps, each only when its input files changed since it passed; one line per
  fault as file:line, one line when all is in order; the full output in `.course/check/<topic>.log`.
- `course look pages|deck|site`: pictures in desktop and phone, light and dark; wider than the screen, boxes cut at
  the edge, text outside the slide, low contrast, figure text too small where it is shown, a figure on a box of its
  own, a side menu cutting a line, blank bands, errors in the console, files that did not load; the
  comparison with the accepted pictures (`--accept`); one contact sheet of what changed or looks wrong.
- `course publish`: build, read every file for private text, copy into the public clone without deleting (files gone
  from the build are listed; `--delete` removes them), commit, push, wait for GitHub Pages to deploy that commit, ask
  the live pages. A dry run unless `--real`. Also for a project whose own CI deploys it (no `clone`: its HEAD is pushed).

## 0.1.0

First version: the topic map (check, routes, graph), the dependency check, the notation and terms registries, labels and
equation numbers on the web, in the PDF and on slides, references between PDFs, self-tests with their web component and
entry checks, the PDG lookup and the difference of two editions, the INSPIRE sync, the MyST plugin.
