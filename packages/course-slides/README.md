# slidev-addon-course

The slide parts of a lecture course, as a Slidev addon: the slide forms
(a formula step by step, a question for the room, a quiz, a machine check, a
data set's card, a traceback and a shell line read by clicks), the demo kit
the interactive figures are built from, the ⌂/☰ lecture menu, the Shiki,
Mermaid, Monaco and Python-runner setup, the chunk split and the figure
hashes of a built deck, and two build-time fixes of the versions the course
runs. Taken from the data analysis course (*Best Research and Data Analysis
Practices from CERN*, blocks-2027 d270e0df), so that the course holds only
its content.

The look (layouts, tokens, the 2027 look, the text fit, the
figures' face) is the theme's: `presentation-style` (`packages/style`). The
addon's parts read its tokens (`--fg`, `--dim`, `--accent`, `--hair`, …),
`demo.css` the look's class on `<html>` (`.course-2027`), Shiki, Mermaid and
Monaco its colours (`presentation-style/look/colours.js`). The theme's own `global-top.vue` sets
the class and starts the fit; the addon's draws only the menu.

```md
---
theme: <presentation-style's slidev theme>
addons:
  - slidev-addon-course
  - slidev-addon-python-runner
look: course-2027             # the theme's look; FormulaSteps' hats and the menu's ink on a section key on it
courseData: data2027          # optional: the demos' data folder (default "data")
courseDatasets: datasets.json # optional: DataCard's registry (this is the default)
---
```

```json
"slidev-addon-course": "github:MindaugasSarpis/slidev-videos#v1.0.0-rc.14&path:/packages/course-slides"
```

A deck lists `slidev-addon-python-runner` beside the addon and has it in its
own dependencies. The addon does not bring it as an addon of its own: Slidev
resolves nested addons in a race, and two builds then differ in the order of
the addons' files. It needs
`@slidev/cli` 53 (the course runs 53.0.0) and `presentation-style`; the 3D
demo part (`DemoScene3D`) needs `slidev-addon-explain3d`.

## Slide forms

Slidev registers each by its file name. The props, from each file's header:

| component | what it does | props |
|--|--|--|
| `FormulaSteps` | a formula evaluated one step per click, in a small subset of LaTeX; what changed at the step is in the accent; every step's room is kept from the start | `steps` (one step a line, or an array), `mode` (`stack`, default: one line a step, aligned at the first `=`; `morph`: one line that turns into the next), `at` (the click it starts at, default `+1`), `hl` (false: no accent) |
| `QuickCheck` | a question for the room on a slide of its own: the task at once, the answer on the next click; the slide gets the corner tag `quick-check` | slots `#task`, `#answer` |
| `MCQ` | a quiz question with lettered options; a press says "Correct" or "Try again"; the feedback's room is kept | `question` (text, `code` spans), `options` (array of HTML strings), `correct` (0-based), `explanation` |
| `MachineCheck` | the same question answered by hand and by a machine, and the check that tells which to trust; two slides, one part each; corner tag "Machine check" | `part` (`answer`, default, or `check`), `asked`, `tool`, `date`, `ran`, `hand`, `machine`; with `part="check"`: `verify`, `validate` (or the one-line `check`) and a table in the slot |
| `DataCard` | the card that introduces a data set: What · Who made it · Address and licence · Columns and size · How it marks what it does not know, then one row of the file as it stands and how to read it; a missing entry prints its name in `--warn` | `id` (the registry's key), `deck` (the key under its `decks`) |
| `TracebackSteps` | a recorded Python traceback read from the last line up by clicks; a clicked frame shows its file's lines; with `choose`, the ways out of the error | `src` (data file: per case `text`, `frames`, `last`, `files`, `fixes`), `case`, `around` (2), `choose`, `start`, `syncId` |
| `ShellLine` | one typed line and the six steps the shell takes with it, one row at a time | `src` (data file: `shell`, `prompt`, `lines`), `line` (0), `step` (1), `syncId` |
| `CodeLines` | lines of a program or of its output in the code type, for the demos that step through code; a block can be one button | `blocks` ([{ key, lines, tone, button, label }]), `numbered`; event `press(id)` |

`DataCard`'s registry: `{ <id>: { common: { maker, address, licence, size,
mark }, decks: { <deck>: { what, columns_used, row_verbatim, row_reading } } } }`.

## The demo kit

The parts every interactive figure of the course is made of; a lecture's own
demo imports them by the package path.

| part | what it does | props |
|--|--|--|
| `DemoFrame` | the chrome: the plots at the left, controls and readout in a column at the right, one line of instruction at the foot; `fig-fill` on a `class: demo` slide | `instruction` (≤ 60 characters), `cols` (grid template of the plots), `side` (the column's width, 15.5rem), `ready`; slots `#plot`, `#controls`, `#readout` |
| `DemoPlot` | one plot: a box and an SVG of exactly its size, in the figures' type; with `interactive`, press, drag and release in SVG units | `box` (from `usePlotBox()`), `label`, `interactive`, `plain`; events `press`, `drag`, `release` |
| `DemoAxes` | frame, ticks and labels from an axis of `useAxis` | `axis`, `clip` |
| `DemoSlider` | label, value as `fmt` prints it, the track | `v-model`, `label`, `min`, `max`, `step`, `format`, `unit`, `text`, `warnFrom`, `stops`, `stopFormat`, `disabled` |
| `DemoButtons` | a row of buttons, with "reset" last | `label`, `buttons` ([{ id, label, title, disabled }]), `active`, `reset`; events `press(id)`, `reset` |
| `DemoReadout` | the state's numbers, label and value in rows | `rows` ([{ label, value, unit, tone, note } or { wide }]) |
| `DemoSym` | a label with symbols from the kit's markup: `*…*` italic, `_x`, `^x`, `x~` a hat, `x̄` (x and U+0304) a bar, `[top\|bottom]` | `text`, `svg` |
| `DemoScene3D` | a surface turning in 3D, drawn as SVG by the explain3d engine | `spec`, `data`, `overlay`, `v-model:view`, `label`, `keyAt` (`side` or `foot`); event `tap`; `toView()`, `toggleSpin()`, `placer()` |

| module | |
|--|--|
| `demo/fmt.js` | `fmt(x, { digits, sig, sign, unit, trim })` (U+2212 minus, thin spaces from five digits), `pm`, `sym` |
| `demo/useAxis.js` | `usePlotBox()`, `useAxis(spec, box)` (linear and log axes in the figures' look), `pathOf`, `niceStep`, `TICK` |
| `demo/useData.js` | `useData(name)`: a ref that becomes `<deck folder>/<courseData>/<name>.json` (lazy, one chunk a file) |
| `demo/useDemoSync.js` | `useDemoSync(name, init)`: one state for the presenter's and the audience's windows (Slidev's shared state, a BroadcastChannel); `$reset()`, `$live` |
| `demo/usePlay.js` | the "play" button of a demo that counts steps |
| `demo/fits.js` | sums of squares, `lineFit`, `lineS`, `lineGrad`, `descend`, `polyFit`, `steepness` |
| `demo/stats.js` | `erf`, `gaussArea`, `gaussPdf`, `sd`, `mean`, `variance`, `median`, `percentile`, `box`, `bin` |
| `demo/rng.js` | `rng(seed)`: mulberry32, `uniform`, `int`, `normal`, `pick`, `shuffle` |
| `demo/gitDiagram.js`, `demo/git-diagram.css` | helpers and parts of git diagrams |
| `demo/demo.css` | the kit's look, from the tokens |
| `lib/monoText.js` | `monoWidth(size)`, `cutEnd`, `cutField`: monospace text in an SVG |
| `lib/useSlideTag.js` | `useSlideTag(name)`: a corner tag class on the slide's layout |

The plain helpers are also in `import { fmt, stats, fits, rng, gitDiagram,
monoText } from 'slidev-addon-course'`.

## Exports

| path | file |
|--|--|
| `slidev-addon-course/components/<name>.vue`, `…/components/demo/<name>.vue` | the forms and the kit's parts |
| `slidev-addon-course/demo/<name>.js`, `…/demo/<name>.css` | the kit's modules and styles |
| `slidev-addon-course/lib/<name>.js` | `monoText.js`, `useSlideTag.js` |
| `slidev-addon-course/vite` | the Vite plugins (`fixesPlugin`, `figureHash`, `courseContent`, `resolvePlugin`, `manualChunks`) |
| `slidev-addon-course/docs/import-map.json` | the course's old paths and their package paths |

## Moving a course onto the addon

`docs/import-map.json` lists each course file the addon carries (`files`,
paths in the deck folder) and its package path, and what the course deletes
(`delete`). `course-slides-imports <deck folder>` rewrites every relative
import of those files under `components/` (`./demo/fmt.js`,
`../demo/DemoFrame.vue`, `./monoText.js`, `./edition2027/CodeLines.vue`) to
the package path; `--dry-run` lists the rewrites. For the course at
d270e0df: 1026 imports in 110 files.

Not carried: `ScriptRun.vue` (the run of one week's script: its switches are
that script's `set -e` and `shasum` lines), and `VideoPlayer.vue` (below).

## The deck's content

`DataCard` and `useData` read the deck's own files through two virtual
modules (`setup/vite-plugins.ts`, `lib/vite/content.mjs`), never by a path
out of the package:

- `virtual:course-datasets`: `<deck folder>/datasets.json`, or the file
  `courseDatasets` names. When there is none, an empty registry and a build
  warning; each card names its missing entry.
- `virtual:course-data`: one lazy import a file of `<deck folder>/<courseData>/*.json`
  (`courseData` default `data`), by its name. Under `slidev dev` a file added
  or removed reloads the page.

The deck folder is the folder of the entry `.md` (Slidev's `userRoot`).

## Setup and Vite

| file | what |
|--|--|
| `setup/shiki.ts` | the course's highlight theme (comments readable on a projector) and the grammars the runner editors need, `py` included |
| `setup/monaco.ts` | the runner editors' behaviour (no hover, no suggestions, thin scrollbars); the size is the theme's |
| `setup/mermaid.ts` | dagre and the classic look, the hairline style on the tokens, the semantic classes |
| `setup/transformers.ts` | drops fill, stroke and color from the slides' semantic `classDef`s (`input`, `output`, `check`, `bad`, `process` and aliases), so `mermaid.ts` colours them |
| `setup/code-runners.ts` | wraps the Python runner: `plt.show()` figures in the runner's output, tracebacks without Pyodide's own frames. `python` and `py` are made accessors of Slidev's runner map, so the wrap holds whichever of this addon and the runner addon Slidev sets up first |
| `setup/vite-plugins.ts` | the two virtual modules above |
| `global-top.vue` | ⌂ (one path segment above the deck's base) and ☰ (the decks of `<base>lectures.json` by block, drafts greyed, the deck's seminar page), and Slidev's own chrome on the tokens |
| `vite.config.mjs` | the fixes, the figure hashes, `katex-css`, one copy of explain3d and presentation-style, the chunk split |

Slidev merges a `vite.config.{js,ts,mjs,mts}` from each of its roots (theme,
addons, then the deck folder, which wins; `@slidev/cli` 53
`resolveViteConfigs`), and `setup/vite-plugins.ts` from each root.

- **Chunks.** Slidev's `manualChunks` puts all of Shiki and all the Monaco
  types into two chunks the entry preloads (3.6 MB gzip before slide 1 of a
  runner deck). The addon's leaves them to the bundler (0.17 MB); icons, Vue
  and file-saver keep their chunks.
- **Figure hashes.** A built deck's figure URLs carry the figure's content
  hash, `/figures/viz_x.svg?v=1a2b3c4d`, read from the deck's `public/figures/`
  (Vite's `publicDir`), so a browser never shows an old figure after a
  deploy. Dev is left as it is.
- **`katex-css`** is KaTeX's stylesheet from the deck's `@slidev/cli`, for
  `FormulaSteps` in a deck with no `$…$`.
- **One copy.** `slidev-addon-explain3d` and `presentation-style` resolve from
  the deck's install when it has them (`resolve.dedupe`).

## Two build-time fixes

Each was a pnpm patch of the course; the addon makes it with a Vite
`transform` (`lib/vite/fixes.mjs`, before any other transform), so the
course needs no patch. Each rewrites exactly the text of the version below;
when that module is loaded and the text is not in it, the build stops and
says which fix, which version it was written for and which it found.

| fix | module | version | what |
|--|--|--|--|
| runner lines | `slidev-addon-python-runner/setup/code-runners.ts` | 0.1.3 | each `print()` on its own line (upstream pushed a line after every piece of output: double-spaced output); the text after the last newline is flushed when a run ends (it opened the next block's output) |
| countdown | `@slidev/client/composables/useTimer.ts` | 53.0.0 | the presenter's countdown past its end reads `-2:05`, not `-1:-3:-5` |

After an upgrade of either package the build fails until the fix is moved to
the new version's text (or dropped, if the new version does it itself); a
pnpm patch of the same module left in place fails it too. `test/fixes.test.mjs`
applies each to the installed file and compares it with the course's patch.

## VideoPlayer

The course's `components/VideoPlayer.vue` is not copied: `slidev-addon-videos`
(this repository's root package) has its descendant. What the course's
slides rely on that differs:

| | course | slidev-addon-videos |
|--|--|--|
| `credit` (who made the clip, one line at the lower left; 9 clips of the 2027 decks) | yes | no |
| `volume` default | 0.2 | `videos.volume`, else 1 |
| where the clip comes from | `<base>videos-hq/` (with `hq`), `<base>videos/`, then `VITE_VIDEO_BASE` or the course's release `videos` | the same local paths; then `videos.repo` + `videos.release` (headmatter), and a shared release (`MindaugasSarpis/slidev-videos@videos-shared` unless `videos.shared: false`) |
| the stored `+`/`-` level | `video-player:volume` | `slidev-addon-videos:volume` (a level set before is not read) |
| `autoplay`, `loop`, `muted`, `controls`, `autoHideControls`, `hq`, `fallback`, `p`/`+`/`-` keys | yes | yes |
| `fit`, `transition`, `dust`, `exit`, `advanceOnEnd` | no | yes (defaults: cover, cut, no advance) |

So the course needs, besides the addon: `credit` in slidev-addon-videos (or a
caption outside the player), and `videos: { repo:
MindaugasSarpis/CERN_lessons_on_data_analysis, volume: 0.2, shared: false }`
in each entry's headmatter.

## Example and tests

```bash
pnpm course-slides:test    # node --test: the fixes on the installed files, the content modules, the setup, the map
pnpm course-slides:build   # example/slides.md with Slidev 53.0.0 (the package's own devDependency)
pnpm course-slides:smoke   # Playwright: every form, the demo, Mermaid, the runner, the menu, no errors
```

The example deck (`example/`) uses presentation-style's theme by its path and
has a datasets registry, one data file, one demo, a Mermaid block, a runner
block and a `lectures.json`.
