# presentation-course

Tools for a set of lectures written as [MyST](https://mystmd.org) notes with Slidev slides: the topic map, checks of
dependencies and notation, equation numbers that agree on the web, in the PDF and on slides, self-tests, the PDG
lookup and the INSPIRE sync. Tools only: no look and no content. Node 22 or later.

    pnpm add -D "github:MindaugasSarpis/presentation_tools#<tag>&path:/packages/course"
    pnpm exec course help

Exit codes: 0 in order, 1 the check found something, 2 wrong use (also an unknown option or one without its value) or a
file that cannot be read.

## What it expects

- **A page belongs to the topic of its first folder**: `G1/triangles.md` is a page of G1. A topic code is letters and a number.
- **Labels**: `eq-…`, `fig-…`, `tab-…` for numbered things, `step-…` for an equation without a number that a slide may show.
- **`myst.yml`**: `site.options.folders: true`; each page sets `numbering: { enumerator: "G1.%s" }`.

## The map

```yaml
tracks: { N: "Numbers", G: "Geometry" }
topics:
  - { id: G1, title: "Triangles", level: BSc, hours: 3, kind: core, needs: [N2] }
routes:
  spheres: { topics: "G1-3", assumes: "N1-2" }
```

| Command | Finds |
|--|--|
| `course map check map.yaml --sources sources.yaml` | topics that need each other in a circle, unknown ids, an id given twice, missing fields, a topic without a source; warns of a need that the others already bring |
| `course map route map.yaml spheres` | the hours of a route, and topics it needs but does not list |
| `course map graph map.yaml --as mermaid` | (draws the graph; also `json`) |

A source file is `resources: { G1: [{ cite: …, url: … }] }`.

## Checks on the built site

Build first (`myst build --site`); `<site>` is the project folder or its `_build/site/content`.

| Command | Finds |
|--|--|
| `course deps map.yaml <site> --notation notation.yml --terms terms.yml` | an equation, figure, section, term or symbol of a topic that the page's topic does not need, directly or through others; warns of a need that no page uses, and of a page outside a topic folder, which is not checked. Things shown with `![](#…)` and the abstract count. A link to a whole page does not: it may point ahead |
| `course notation check notation.yml --terms terms.yml --map map.yaml --site <site>` | two symbols with one macro or printed alike, a macro that TeX has already, a term defined twice; on the pages a formula that does not compile, a macro that is not registered, a registered symbol typed out (its `bare` forms, also with a power or a prime; not inside `\text` and `\mathrm`) |
| `course labels <site> --out labels.json` | (writes the number, address and TeX of each label) |
| `course equations web --labels labels.json` | a number that does not start with its topic, or is given twice |
| `course equations pdf exports/g1 --labels labels.json --topic G1` | numbers in LaTeX's `.aux` that differ from the web, labels missing on one side |
| `course equations slides slides.md --labels labels.json` | `<NoteEq id>` and `<NoteFig id>` that the notes do not have or whose id is computed, and typed numbers such as (G1.8), Eq. G1.8 or Figure G1.2 |
| `course equations freeze exports/g1 --labels labels.json --site https://…` | (in the `.tex` files, replaces references to other topics, which would print "??", by the number with a link) |

```yaml
# notation.yml
symbols:
  - { id: radius, macro: '\radius', tex: 'R', read: "R", meaning: "the radius of a circle", unit: m, topic: G2, bare: ['r_0'] }
  - { id: distance, macro: '\dist', args: 2, tex: 'd(#1,#2)', read: "d of A and B", meaning: "the distance of two points", unit: m, topic: G2 }
# terms.yml
terms:
  - { term: hypotenuse, meaning: "The side opposite the right angle.", topic: G1, other_names: [longest side] }
```

`course notation macros notation.yml --for myst|katex|latex` writes the same macros for the notes, the slides and a
LaTeX document. What no check can see: an idea used in plain words without its term marked.

## Self-tests

```yaml
topic: G1
title: Triangles
questions:
  - id: q-sides
    section: eq-G1-pythagoras        # where to read again
    ask: "The legs are $a = 3$ and $b = 4$. How long is the hypotenuse?"
    options:
      - { text: "$5$", right: true }
      - { text: "$7$", why: "$7$ is $a + b$. The squares add, not the sides." }
  - id: q-area
    section: eq-G1-area
    ask: "The legs are 3 m and 4 m. What is the area?"
    answer: { value: 6, tolerance: 0.01, unit: "m²" }
    why: "Half of $3 \\times 4$."
```

Write `\$` for a dollar sign. `course selftest check|build g1.yml --labels labels.json` checks and compiles it; `course selftest entry map.yaml G2 selftests/`
takes questions of the topics that G2 needs. On a page: `{selftest}` below, or

```html
<self-test src="g1.json"></self-test>
<script type="module">import { define } from 'presentation-course/self-test'; define()</script>
```

Answers stay in the reader's browser (`localStorage`); nothing is sent. Colours: `--course-ok`, `--course-warn`, `--course-line`.

## The MyST plugin

```js
// plugin.mjs, listed in myst.yml under project.plugins
import { coursePlugin } from 'presentation-course/myst'
export default coursePlugin({ pdg: 'data/mass_width_2026.txt', selftests: 'selftests', element: '../interactive/self-test.mjs', labels: 'labels.json' })
```

- `` {pdg}`B0 mass` ``, `` {pdg}`B0 mass ±` ``, also `width` and `lifetime` (the PDG's mean life; ħ/Γ for a particle listed with a
  width only). An unknown name stops the build.
- ```` ```{selftest} G1 ````: the self-test of `selftests/G1.yml`. Copy `selftest/element.mjs` to the address in `element`: MyST
  takes one file and does not follow imports. `labels` comes from the build before; without it a wrong answer shows no link.
- ```` ```{interactive} name ````: an ES module of the folder `elements`, with `:still:` for the PDF. It gets no figure number.
- Only a display equation with a label gets a number.

## PDG and INSPIRE

`course pdg B0 mass --file mass_width_2026.txt` reads the PDG's table from <https://pdg.lbl.gov/2026/mcdata/>. Values are
kept as decimal text, so no digit is lost or added; errors that differ are printed as they are (`3.0 +1.5 −0.7`). A
lifetime is the mean life the PDG lists (its summary table); only for a particle the PDG lists with a width and no mean life
(a resonance: rho(770), J/psi, Z) it is ħ/Γ from the width. The output says which: `B0 lifetime 1.5113e-12 ± 0.0027e-12 s
(PDG 2026, mean life (PDG) S042T)`, `rho(770)0 lifetime 4.465e-24 ± 0.024e-24 s  (PDG 2026, ħ/Γ from the width)`; `lookup()`
returns it as `source`. The mean lives are not in the mass and width file: they come from the PDG API's database
(`pdg-2026.0.sqlite` from <https://pdg.lbl.gov/2026/api/>), and the package keeps them for its editions in
`data/pdg-mean-life-<edition>.json`. For another edition, `course pdg lifetimes pdg-<edition>.N.sqlite --out f` (Node 22.13 or
later, for `node:sqlite`) writes the file, and `--mean-life f` (the plugin's option `meanLife`) reads it; without one a lifetime
is refused. A mean life the PDG gives only as a limit (p, e) is refused with the limit. `course pdg diff <old> <new>` lists what an
edition changed.

`course inspire sync refs.yml --out refs.bib` asks INSPIRE for each record and writes the BibTeX. It runs on request, not
in a build; commit `refs.bib` and `refs.bib.json` (when each record last changed).

```yaml
- key: ATLAS:2012yve
- arxiv: "1207.7214"
- doi: 10.1016/j.physletb.2012.08.020
  set: { author: "{ATLAS Collaboration}" }     # replaces a field of the record
- bibtex: '@misc{Lec, title = "Lecture notes"}'
```

## One topic: brief, check, look, publish

These read `course.yml`, found in the current folder or one above it (`--config <file>` names another). Paths in it are
relative to its folder; `{id}` is the topic (`G2`), `{lower}` the same in small letters, `{dir}` its folder.

```yaml
# course.yml
root: ../project                     # optional: the project, when this file is kept outside it
map: map/topics.yaml
sources: map/sources                 # a file or a folder of them
skeletons: map/skeletons/{id}.md     # the plan of a topic not yet written
skeletonsFrom: origin/skeleton       # optional: a branch to read a skeleton from when it is not here
topics: topics/{id}-*                # the folder of a written topic; its topic.yml lists the pages
notation: registry/notation          # a file or a folder; each entry names its topic
terms: registry/terms
labels: [_src/labels.json]           # one or more; the first that has a label wins
slot: render-slot                    # put before heavy steps, look and the build of publish, when on the PATH
brief:
  limit: 40000                       # characters
  read: [docs/format.md]             # the project's rules, given in full while they fit
  more: [docs/details.md]            # named with a pointer, not included
  check: course check {id}           # how to check, in the project's words
check:
  steps:
    - name: style
      run: style-lint {changed}      # {changed}: the inputs changed since the step passed; {files}: all of them
      inputs: ['{dir}/**/*.md']
      exclude: ['{dir}/checks/**']
    - name: build
      about: the build, then symbols and dependencies   # said in the line printed when all is in order
      run: node scripts/build.mjs {id}
      heavy: true
      written: true                  # only for a topic whose folder is here
      inputs: ['{dir}/**/*', map/topics.yaml]
    - name: pdf
      optional: true                 # runs only with --with pdf
      run: node scripts/pdf.mjs {id}
      inputs: ['{dir}/**/*']
look:
  root: _build/html                  # the built site
  base: ''                           # the folder it is served under, if its links carry one
  topic: ['/{lower}/', '/{lower}/{page}/']   # the pages of a topic; {page} each page of topic.yml
  site: [/, /about/]                 # look site: these, else every index.html
  decks: '_out/{id}/slides-{n}'      # built Slidev decks; or give look deck a folder
  deckBase: ''                       # the --base a deck was built with, as '/{id}'
  views: [desktop, phone]            # each in light and dark; or desktop-dark, phone-light …
  deckViews: [deck-light]
  theme: { storage: 'site:theme' }   # a localStorage key the site reads for light and dark, besides the system's
  offline: true                      # a request to another server is a fault
  ignore: ['ResizeObserver loop']    # console errors that are no fault (a headless browser's refused Wake Lock is never one)
  folder: .course/look               # the pictures, the accepted ones and the sheet
  figureText: 11                     # smallest figure text in px as shown; else 2/3 of the running text
  figures: true                      # false: no figure text and figure background checks
publish:
  build: node scripts/build.mjs --public {out}
  out: _out/public
  clone: ~/public-site               # a clone of the repository GitHub Pages serves; without it, the project's HEAD is pushed
  repo: owner/name
  branch: main
  url: https://owner.github.io/name
  test: [/, /about/]                 # asked on the live site; each must answer 200
  private: [{ name: 'notes for the lecturer', pattern: 'Questions for the lecturer', in: [html, json, md] }]   # in: the kinds of file; without it, every file
  allow: ['noreply@github\.com']     # matches that are fine
  check: python scripts/public-check.py {out}   # optional: the project's own checks of the built folder
```

| Command | What it gives |
|--|--|
| `course brief G2 [--limit n] [--out f]` | one text: the topic's place in the map, what it may assume (with what each needed topic teaches), the symbols and terms it owns and those it may use, the labels of the needed topics it may cite and its own, its sources, its pages and `##` headings with line numbers (or its skeleton), the files of `brief.read`, how to check. The size is printed after it. Over the limit, parts are shortened in this order, first to a short form (names only), then (symbols, terms, labels) to the names of the topics it needs directly with a count of the rest, then to a pointer to the file: own labels, terms available, labels to cite, sources, sections, symbols available, format rules, owned |
| `course check G2 [--all] [--only a,b] [--with pdf] [--warnings] [--log f]` | runs each step of `check.steps` whose inputs changed since it last passed, or that failed then. Prints one line per fault, `file:line: what  [step]`, and a summary line; a step that fails without naming a place gives its last lines. Exit 1 on a fault. The full output of the last run is in `.course/check/G2.log`; what passed is remembered in `.course/check/G2.json` (`--all` forgets it) |
| `course look pages G2` · `pages /about/ /` · `deck G2 [n]` · `deck <folder>` · `site` `[--views …] [--accept]` | pictures of each page in each view (decks: each slide, with all clicks shown, in hash or history routing), measured in the page: wider than the screen, a box whose content is cut at its edge and scrolls inside it (a long formula), text outside the slide, text below the WCAG contrast (4.5:1, 3:1 for large text), a picture not loaded, figure text that is shown smaller than 2/3 of the running text (`figureText`; SVG `<text>` and Matplotlib's text paths, at the scale the picture is drawn), a figure on a box of its own (a filled area of one colour over 40% of the picture, seen as the reader sees it, through the page's dark filter, more than 4 apart in Lab), a side menu that cuts a line at its lower edge, an error in the console, a file that answers 404, a request to another server (`offline`); on the picture: a blank band, an empty slide; and against the accepted picture: what changed and where. Prints one line per page and fault (views that agree are joined) and writes one contact sheet, `.course/look/sheet.png`, of at most 12 tiles cut to the fault. `--accept` takes the pictures as the new reference. Exit 1 on a fault |
| `course publish [--real] [--delete] [--no-build]` | builds, reads every file of the built folder for a path of this computer, an e-mail address (in pages and data, not in scripts, which carry their authors' addresses) and the patterns of `private`, runs `check`, then lists what a copy into the clone adds, changes and what is gone from the build. With `--real`: copies (deletes nothing unless `--delete`), commits, pushes, waits until GitHub Pages reports a successful deployment of that commit (`gh`, at most 15 minutes, `wait:` in seconds), and asks each `test` address of the live site |

`look` and `publish` need Playwright (`playwright-chromium` or `playwright-core` in the project) and `gh` for the
deployment. Keep `.course/` out of git. Planned: `course feedback`, the reports of readers by topic.

## A course of decks

A course of Slidev decks, one deck per lecture, with a list page, a workbook (MkDocs Material) and gates; the course
repository holds only content. The commands come from the data analysis course (`CERN_lessons_on_data_analysis`), whose
layout is the default. They run from the course's root (the folder of its `course.yml`, found from the current folder
upwards) and pass their options on to one script each; `course help` lists them.

```yaml
# course.yml
slides:
  content: lectures/content        # decks.json, slides/, components/, public/, glossary/; the generated entries go here
  workbook: lectures/workbook      # mkdocs.yml and docs/ (seminar pages in docs/seminars)
  landing: landing                 # the list page's own scene: vite.config.mjs, og.png (optional)
  config: config                   # the gates' data: fidelity-allow.json, look-allow.json
  theme: ./node_modules/presentation-style/slidev
  look: course-2027                # the colours and rules of decks, figures, list page and workbook (below, "Looks")
  addons: [slidev-addon-course, slidev-addon-python-runner, slidev-addon-explain3d, slidev-addon-videos]
  titleTemplate: '%s · Best Research and Data Analysis Practices from CERN'
  favicon: /favicon.svg
  editions: ['2027']               # only these decks are built, gated and timed (an older edition is frozen)
  reportDir: ataskaita             # a folder of old copies: a 404 there sends on to the deck
  landingText:                     # the list page's words: {n} decks, {blocks}, {edition}, {previous}
    description: 'Lecture slides: {n} lectures in {blocks} blocks.'
    term: 'Autumn {edition}'
    editionLine: 'The autumn {edition} edition: every lecture is open now.'
site:
  repo: owner/name                 # where the frozen parts are release assets
  base: /name
  edition: '2027'                  # built from the tree, under /2027/
  maxGB: 0.9
  frozen:                          # copied in as they are, each checked by its SHA-256
    - { edition: '2026', release: edition-2026, asset: edition-2026.tar.gz, sha256: config/archive-2026.sha256, addresses: config/addresses-2026.json }
    - { name: ff2026, at: ff2026, release: ff2026, asset: ff2026.tar.gz, sha256: config/ff2026.sha256, hideWithPrevious: true }
  switch:                          # decks.json `front` newer than the frozen edition: lines put on its pages
    landingLine: '<p class="sub">… <a href="{base}/">autumn {front}</a></p>'
    workbookLine: '<div class="admonition info">…</div>'
```

`decks.json` (in `content`) is the manifest: `decks[]` of `{ slug, title, block, srcs[], edition, draft, allOnly, seminar,
split, timing, style, week, term, head, addons }` in delivery order, and `blocks`, `term`, `aims`, `front`, `showPrevious`,
`site`. `blocks` maps a block's key to its name (`{ "A": "Basics" }`); a deck's `block` is a key. A deck's `head` names a file
in `slides/` (beside the decks' sources) with headmatter lines of its own (a stage scene's settings); its
`addons:` block and the deck's `addons` add Slidev addons to the course's (`slides.addons` always load). 
`draft`: built and gated, shown as "coming soon", not deployed; `allOnly`: only on the `--all` page; an `--edition` build takes
every deck of the edition, drafts too. `seminar`: the workbook page of the ☰ menu (`null`: none; unset: the deck's own
number). `split: { lecture, seminar }` moves minutes between the two; `timing: "notes"` counts the notes' `(~N min)`
instead of the words; `style: 2027` makes the style and font gates fail and not only report. A number on a command
(`course slides dev 7`) is the deck that is built, then the newest edition. With one edition in `editions`, `slides build` and
`landing build` take it without `--edition`. `aims` lists the course's aims: an aim on a cover outside them is a warning. `redirects` sends old
deck addresses on from the 404 page: `{ "<old slug>": "<slug>" }`, or `["<slug>", true]` to keep the slide number.

After the front-page switch (`front` newer than the frozen edition at the root), `showPrevious` says whether the old
edition is shown. Unset or false: the new pages name no old address (no line on the list, the workbook's A–Z page
lists the new terms only), every old page keeps its address with `<meta name="robots" content="noindex">`, the old
workbook's sitemap lists no page, and a frozen folder with `hideWithPrevious` gets the noindex line too; `course site
check` then fails if a page of the new edition links an old address or names the old edition. `true`: the list links
the old edition, and the old files stand as they are.

A course needs no `landing/` and no workbook: without `landing/vite.config.mjs` the list page uses the package's plain
one (`slides/landing-default/`, no scene, no web fonts), and without `mkdocs.yml` in the workbook folder the build and the
glossary leave the workbook out (`course slides build`; the landing check skips its sound passes). The site verbs
(`course site build`, `check`, `preview`, `course timing --check`) still expect a course of two editions with a
workbook and decks.json `site.url`; a one-edition course without a workbook builds its decks with `course slides build`
(open after the tag: `site.at`, an optional workbook in the site verbs). `example-course/` is the smallest course: two decks on the `course-2027` look, built and
opened in Chromium by `pnpm course:smoke`.

| Command | What it does |
|--|--|
| `course check --changed [<ref>]` | the gates on the slides changed since `<ref>` (default: what is not committed): overflow, fonts, style, look, timing, every control of the demos among them. `--plan` only lists them |
| `course check --slides 07:20-25,03:4` | the same gates on these slides |
| `course look preview [--look a,b] [--slides cover,demo,07:22,landing]` | a few slides in one or more looks: one sheet a look and one side by side, in `.qa-look/`, with the contrast of the accent |
| `course look check` | no colour of the look typed by hand, no shown picture with a colour a look would not change |
| `course slides entries` | writes `deck.<slug>.md` for each deck (all deck-level settings live there), `public/lectures.json` (the ☰ menu), the glossary slides and the workbook's A–Z page |
| `course slides dev <n>` | dev-serves one deck: a number, a slug or a part of its title |
| `course slides build [--flat-base] [--edition 2027] [--only a,b] [--all <dir>] [--jobs n]` | the decks, the list page and the workbook into `dist/`; prunes each deck's figures to those it names; up to four decks at a time |
| `course slides qa [--only a,b] [--changed-since <ref>] [--shots]` | every gate: overflow of the rendered slides, figure fidelity, slide style, fonts, overview cost, list page |
| `course slides review <n> [--since prev\|<dir>\|<ref>]` | one deck: build, overflow, screenshots, contact sheets, timing, what changed |
| `course slides style`, `words <n> --max 25`, `fidelity`, `fonts`, `demos`, `runners`, `overflow`, `overview` | one gate alone |
| `course slides workbook-check` | `mkdocs build --strict`, after copying in the step view (`mkdocs/steps.js`) and the look (`presentation-style/mkdocs/course.css`) |
| `course timing [--check]` | minutes per deck and seminar against the slot; `--check` fails a deck under its band |
| `course glossary`, `course curriculum [--check]`, `course figures measure` | the glossary alone; the curriculum map; the size each figure is shown at |
| `course landing build\|check\|banner\|gif` | the list page with the course's scene; its browser check; stills and a GIF of the scene |
| `course site build [--out dist] [--base /name]` | the deploy build: the frozen parts from their release assets, the edition built here under `/<edition>/`, the front-page switch, then `site check` |
| `course site check <dist>\|<url>` | every address of the frozen edition with its title and anchors, every frozen file's bytes, nothing new outside the edition and the frozen folders, each deck and workbook page of the edition, the size |
| `course site archive [--part <name>] pack\|fetch\|verify` | makes, fetches or checks a frozen part |

### Looks

`slides.look` in `course.yml` names one file, `<content>/looks/<name>.json` or one of `presentation-style`
(its README, "Looks", has the keys). All colours come from it: slides, code, diagrams, demos, 3D scenes, figures, the list
page and the workbook. Nothing else is edited and no figure is drawn again. A deck's `look:` in `decks.json` (or
in its `head` file) gives one deck another. The course's look goes to every deck it builds (`editions`) and to those of 2027 and
later; an older deck needs a `look:` of its own. It needs `presentation-style` 0.3.0 or later. Not only colours: `card` in the look file changes the
cards, and `<content>/looks/<name>.css` beside it has rules of the look's own. To try one:

```sh
echo '{ "extends": "course-2027", "colours": { "accent": "#b48cff" } }' > lectures/content/looks/mine.json
course look preview --look course-2027,mine      # .qa-look/compare.png
course slides dev 7 --look mine                  # any command, in another look for this run
```

`course look check` keeps it so. What stays in its own colours on purpose (a colour map, a photograph's frame) stands in
`config/look-allow.json` with the reason: `{ "typed": { "<path>": "…" }, "pictures": { "figures/x.svg": "…" } }`.

### Which slides a change touches

`course check --changed` and `course slides qa --changed-since` read the change line by line: an edited slide is that
slide; a component, a figure or a data file is the slides that use it, through the components in between, or every slide when a
layout, a setup file or a `global-*.vue` uses it; the theme, a look, an addon or `course.yml` is every slide; the gates themselves (`scripts/`, `config/`, a new version of this package)
are tried on one deck. A changed file that no slide names is listed. Decks left out by `editions` are not checked.

The `package.json` of the course keeps its own script names and calls these (`"qa": "course slides qa"`).

## Tests

`pnpm course:test` (no network: saved answers of INSPIRE, a built site of three pages, an excerpt of the PDG table) and
`pnpm course:smoke` (the self-test and `course look` in a browser). The fixtures are three pages of elementary geometry;
`test/fixtures/site` is the output of MyST 1.15.0 for `test/fixtures/site-src`.
