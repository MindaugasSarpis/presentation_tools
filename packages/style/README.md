# presentation-style

The look of slides, lecture notes and figures from one file, `tokens.json`. `presentation-style build` writes from it:

| File | For |
|--|--|
| `slidev/styles/tokens.css` | the CSS variables of slides and interactive parts |
| `slidev/figure-look/figure-look.css` | plots that interactive parts draw as SVG |
| `notes/notes.css` | the notes on the web (MyST book theme), light and dark |
| `notes/template/pstyle.sty` | page, fonts and colours of the typeset notes |
| `mpl/{lecture,notes,slide}.mplstyle`, `mpl/pstyle.py` | static figures |
| `palette/palette.js` | 3D scenes and drawn figures |

The generated files are in the repository, so a consumer reads them without a build step. Install by tag:

```
pnpm add "github:MindaugasSarpis/presentation_tools#style-v0.1.0&path:/packages/style"
```

## Slides

In the deck's headmatter: `theme: ./node_modules/presentation-style/slidev`. The theme has the layouts `cover`
(on the first slide drawn from `title`, `speaker`, `course`, `aims`, `status`, `sectionLabel`), `section`, `quote`, `fact`,
`statement`, `intro` and `center-bkg`. `slidev/equation-slides.css` adds the form of a slide with one statement and
its equation. Set `titleTemplate` and `favicon` in the deck. Do not use `presenter` for a name: it is Slidev's setting for
the presenter view, and a name there switches the view off.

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

`"notes"` sets the text with TeX. The three styles set the same keys, so nothing of the style used before stays. The course's `style.py` also completes the STIX fonts (thin space, subscript
digits), refuses bitmaps and titles, and has a diagram variant; those stay there and are not in this package.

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
compares the output with the style sources of the data analysis course, copied at a named commit into `test/fixtures`.
Every token is checked before anything is written: a missing one, an unknown one or a colour that is not `#rrggbb`
stops the build with its name. A new token also goes into `SHAPE` in `gen/index.mjs`.

## Open

`c1` to `c6` have two meanings in this repository. In `slidev-addon-explain3d` (`engine/palette.js`) they are the
colours of the 2026 slides; here, and in the course's 2027 slides, they are the series colours in `tokens.json`. So
`c2` in a scene of explain3d is not the `c2` of a figure beside it. The names are settled when the course moves to
this package.

Fonts: Space Grotesk and Space Mono (SIL OFL 1.1, from `@fontsource`); Figure Serif, cut from STIX General (SIL OFL
1.1, `slidev/figure-look/OFL.txt`); the signs that Space Grotesk lacks, cut from Noto Sans and Noto Sans Math (SIL OFL
1.1, `slidev/styles/signs/OFL.txt`); Latin Modern Roman (GUST Font License, `notes/fonts/README.md`). The code colours of
slides come from `codemirror-theme-vars` and `prism-theme-vars` (MIT).
