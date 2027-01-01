# presentation-style

The look of slides, lecture notes and figures from one file, `tokens.json`. `presentation-style build` writes from it:

| File | For |
|--|--|
| `slidev/styles/tokens.css` | the CSS variables of slides and interactive parts |
| `slidev/figure-look/figure-look.css` | plots that interactive parts draw as SVG |
| `notes/notes.css` | the notes on the web (MyST book theme), light and dark |
| `mkdocs/course.css` | a workbook in MkDocs Material (scheme slate) |
| `notes/template/pstyle.sty` | page, fonts and colours of the typeset notes |
| `mpl/{lecture,notes,slide}.mplstyle`, `mpl/pstyle.py` | static figures |
| `palette/palette.js` | 3D scenes and drawn figures |

The generated files are in the repository, so a consumer reads them without a build step. Install by tag:

```
pnpm add "github:MindaugasSarpis/presentation_tools#style-v0.3.0&path:/packages/style"
```

## Slides

In the deck's headmatter: `theme:` and the theme's real folder, as a path from the deck. `course slides entries` (package
`presentation-course`) writes it. By hand: `realpath --relative-to=. node_modules/presentation-style/slidev`, after every
install that changes the version. Under pnpm `./node_modules/presentation-style/slidev` is a link, and `slidev build` then
drops the scoped CSS of the layouts cover, quote and section, while `slidev dev` shows it; only on a look with rules of its
own for these three (`course-2027`) the page is the same. Check a build with
`grep -rl 'cover-root\[data-v-' dist/assets`. The theme has the layouts `cover`
(on the first slide drawn from `title`, `speaker`, `course`, `aims`, `status`, `sectionLabel`), `section`, `quote`, `fact`,
`statement`, `intro` and `center-bkg`. `slidev/equation-slides.css` adds the form of a slide with one statement and
its equation. Set `titleTemplate` and `favicon` in the deck. Do not use `presenter` for a name: it is Slidev's setting for
the presenter view, and a name there switches the view off.

Slidev's `slidev.defaults` of the theme set the fonts, the countdown timer and a fade between slides.

### Looks

A look is one file, `looks/<name>.json`, here or in the course's own `looks/` folder (found first). `look: <name>` in the
deck's headmatter, or in `course.yml`, selects it.

```json
{
  "about": "the 2027 look with a deeper blue",
  "extends": "course-2027",
  "colours": { "accent": "#…", "c4": "#…" },
  "slides": { "bg": "#…" },
  "code": { "keyword": "#…" }
}
```

| Key | What it changes |
|---|---|
| `colours` | the colours of `tokens.json` by name, everywhere: slides, demos, 3D, Mermaid, code, workbook, landing page, and the figures |
| `slides` | the same names and `page`, `code`, `surface`, `surface-2`, `ink`, on the slides only |
| `code` | `fg`, `comment`, `keyword`, `function`, `string`, `number` of a code block |
| `faces` | the font stacks of the slides by name (`sans`, `serif`, `mono`, `figure`: `--font-<name>`); the font files are CSS |
| `css` | the rules to use: the class on `<html>`, whose file is `slidev/looks/<css>.css` |
| `extends` | another look; what is not given comes from there |

`card` restyles the cards; what is not given stays as in the look it extends:

```json
"card": { "fill": "linear-gradient(to right, rgba(255, 255, 255, 0.07) 60%, transparent)", "line": "transparent", "rule": "5px" }
```

`fill` is the ground (a colour or a gradient), `line` the colour of the thin line around, `rule` the width of a line on the
left, drawn in the card's tone (accent, warning or success) or in the colour `tone`, `radius` the corners. A look that
extends one with a `card` gives only what differs: `"card": { "tone": "#…" }` keeps the width and the ground.

For anything else a look has rules of its own in `looks/<name>.css` beside the JSON file. They are added to the rules it
inherits and loaded after them, with no change to the theme:

```css
.look-mine .card h2 { color: var(--card-tone); }
```

Every selector starts with `.look-<name>` (the class is on `<html>`, beside that of the inherited rules), or the build stops. A
rule wins over an inherited one with as many classes; `.course-2027 .slidev-layout .card ul` needs three here too. A look that
extends this one takes its rules over. Files are named from `public/` (`/…`). `example/looks/glass.json` and `glass.css` show both.

`c1` is always the accent. `accent-pale` is the accent mixed half with white unless given. A file with an unknown key, a
colour that is not `#rrggbb`, a `css` that is no file or two equal series colours stops the build. The name of a look is letters,
digits, `-` and `_`.

Committed figures (SVG) and figure data (JSON) are drawn in the colours of `tokens.json`. Where a look changes one, the
built copy of the file is recoloured: each value and its tints over the ground, in one pass; the committed file stays.
A small picture that a component imports is recoloured inside the script.
Colour maps and bitmaps do not change, nor a picture that a component's or the deck's CSS names by a relative path. To draw the figures in a look from the start: `figures build --look <name>`.
`figures compare --look <name>` draws them in both and lists the figures in which the recoloured copy is not the drawn
one: a colour typed in the source, or a map blended from the look's colours.

`$PRESENTATION_LOOK=<name>` replaces the look of every deck that has one, for a preview.

```sh
npx presentation-style look list [--looks <dir>]
npx presentation-style look show <name>      # the colours, their contrast, and pairs too close to each other
npx presentation-style palette <paths>       # fails on a colour of a look typed by hand; "palette-ignore: <reason>" in the line lets it through
```

The rules (sizes, fit, layouts) are CSS, `slidev/looks/<css>.css`; they all start with `.<css>` or `html.<css>`, and
faces of their own are in `slidev/looks/<css>/fonts.css`. The theme loads every file of rules; a face loads only where a
rule names it, so a deck without `look:` gets no class and is drawn in the base look. The test "every rule of a look
starts with the class of its name" checks the scope.

`course-2027` is the look of the data analysis course's 2027 decks (faces Lecture Sans and Lecture Mono, cut from IBM
Plex: `slidev/looks/course-2027/fonts/`). With it the theme also

- fits the text of each slide (`slidev/fit.ts`): the size of the text under the title by a factor `--fit` from 0.9
  to 1.6, the room left as `--fit-lead`; without the look `fit: true` in the headmatter starts it;
- draws the cover and the section slide in their 2027 form. The cover takes no markdown; it reads from the headmatter
  `course`, `courseTerm` (top line; `courseHome`, else the folder above the deck, is its link), `courseWeek`
  ("Lecture N"), `title`, `courseLectures` (the number of lectures, drawn as a row of ticks with this one marked) and `speaker`,
  and from the cover's own frontmatter `aims`; `aimNames` maps a short aim to its words
  (`aimNames: { data-and-files: efficient work with data and files }`).

[docs/theme.md](docs/theme.md) describes the look in full (sizes, what the fit does on each kind of slide, numbers kept
whole); [docs/mermaid.md](docs/mermaid.md) the diagrams.

### Notes in slides

`<NoteEq id="…" size="lg" />` and `<NoteFig id="…" />` show an equation or a figure of the notes with its number.
The deck hands them over once, in `setup/main.ts`: see the head of `slidev/notes.mjs`. The labels file is the one
that `course labels` (package `presentation-course`) writes. An unknown id, or TeX that KaTeX cannot read, shows as a line
in the warning colour. `example/` is a small deck with all of this; the tests build it and open it.

## Notes

`myst.yml`: `site.options.style: node_modules/presentation-style/notes/notes.css`, and for the PDF
`template: node_modules/presentation-style/notes/template` with the options `topic`, `topic_title`, `section`,
`status`. Titles and options are TeX in which `%`, `&`, `#` and, outside `$…$`, `_` are written for you. Without `topic` the
numbers are (1), (2); without `topic_title` the page's title is printed. MyST does not copy the fonts a stylesheet names: copy `notes/fonts/*.woff2` beside it after the build. MyST writes the minus sign of the text (−3) as a hyphen into the `.tex` file: a
negative number that matters in the PDF goes into mathematics, `$-3$`.

## Figures

```python
sys.path.insert(0, "node_modules/presentation-style/mpl"); import pstyle
with plt.rc_context(pstyle.rc("notes")): ...     # "slide": the same figure on a slide; "lecture": the course's figures
```

`"notes"` sets the text with TeX. The three styles set the same keys, so nothing of the style used before stays.

`mpl/style.py` is the figure style of the data analysis course: it completes the STIX fonts (thin spaces, subscript
digits, the superscripts STIX lacks), refuses a bitmap and a title inside a figure (`style.save()`), has a diagram variant
in Space Grotesk and Space Mono (`style.diagram()`, its fonts in `mpl/fonts/`), and the editions 2026 and 2027
(`style.edition()`: the 2027 series colours C1 … C6 and BAD = WARN). Its colours are those of `tokens.json`. A course runs
its figure families from its root:

```
presentation-style figures build [--only fam,…] [--src figures/src] [--out lectures/content/public/figures] [--medium print] [--python <path>]
```

A family is a module of `--src` with `FIGURES = {name: callable}`; `<src>/families.json` lists them in the order they
run, and `sizes.json` and `legacy_titles.json` beside them are read by `style.save()`. A family `pNN` (or `pNNb`) is in
`pNN_figures.py` and draws in the 2027 edition. The modules `import style` and get this one, even when the course still
has a `style.py` of its own. Python: `--python`, else `$PYTHON`, else `python3`; it needs Matplotlib, NumPy and fontTools.
`--medium print` draws the same figures for a PDF of notes: the light colours, PDF files in `lectures/book/figures`, at most
7.2 inches wide (a fuller figure's size: `<src>/print-sizes.json`), with the module's `PRINT_FIGURES` as well.
A script of the course that draws on its own puts `node_modules/presentation-style/mpl` on `sys.path`; the root is then
the working directory (or `$FIGURES_ROOT`). `mpl/web_fonts.py` writes Figure Serif (`slidev/figure-look/`) from these
completed fonts; `mpl/palette_check.py` prints how far apart the series colours are, also for protan and deutan readers.

## Workbook

`mkdocs.yml`: copy `node_modules/presentation-style/mkdocs/course.css` to `docs/stylesheets/` and name it under
`extra_css`, with `theme.palette.scheme: slate`. It sets MkDocs Material's colours from the tokens, the seminar pages'
breaks and headings, and the step view of a seminar page (the classes `steps-*`).

## Check

`presentation-style lint <files…>` reports `file:line rule message`: a colour that is no token, a hyphen for a
minus, a missing space before a unit, filler words, emoji. The prose rules read `.md`, `.markdown` and `.txt` files
outside code, mathematics, comments, addresses, HTML tags and front matter; captions and titles of directives are read.
A line with `style-lint-ignore` is passed over. The rules a machine cannot check are in [docs/style.md](docs/style.md).

It does not see: colours written as names (`red`), as `hsl()` or as numbers from 0 to 1; a colour of 3 or 4 digits or
`0x…` without a colour property before it on the line; the units m, s, h, d, g, b and L without a space, and the
one-letter units A, J, K, N, T, V and W after a whole number (`3A` may be a figure); indented code blocks, which it
reads as prose.

## Changing a value

Edit `tokens.json`, run `pnpm --filter presentation-style build`, read the diff. **A changed value of an existing
token is a major version**, because it changes everything already built; a new token is a minor one. The parity test
compares the output with the style sources of the data analysis course, copied at a named commit into `test/fixtures`,
and checks by hash that the files taken from the course (looks, fit, fonts) are the course's.
Every token is checked before anything is written: a missing one, an unknown one or a colour that is not `#rrggbb`
stops the build with its name. A new token also goes into `SHAPE` in `gen/index.mjs`.

## Open

`c1` to `c6` have two meanings in this repository. In `slidev-addon-explain3d` (`engine/palette.js`) they are the
colours of the 2026 slides; here, and in the course's 2027 slides, they are the series colours in `tokens.json`. So
`c2` in a scene of explain3d is not the `c2` of a figure beside it. The names are settled when the course moves to
this package.

Fonts: Space Grotesk and Space Mono (SIL OFL 1.1, from `@fontsource`; for figures `mpl/fonts/`, OFL texts beside them);
Lecture Sans and Lecture Mono, cut from IBM Plex Sans and IBM Plex Mono (SIL OFL 1.1,
`slidev/looks/course-2027/fonts/OFL-IBMPlex.txt`); Figure Serif, cut from STIX General (SIL OFL
1.1, `slidev/figure-look/OFL.txt`); the signs that Space Grotesk lacks, cut from Noto Sans and Noto Sans Math (SIL OFL
1.1, `slidev/styles/signs/OFL.txt`); Latin Modern Roman (GUST Font License, `notes/fonts/README.md`). The code colours of
slides come from `codemirror-theme-vars` and `prism-theme-vars` (MIT).
