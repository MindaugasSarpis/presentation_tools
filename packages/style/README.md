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
(drawn from `title`, `presenter`, `course`, `aims`, `status`, `sectionLabel`), `section`, `quote`, `fact`,
`statement`, `intro` and `center-bkg`. `slidev/equation-slides.css` adds the form of a slide with one statement and
its equation. Set `titleTemplate` and `favicon` in the deck.

`<NoteEq id="…" size="lg" />` and `<NoteFig id="…" />` show an equation or a figure of the notes with its number.
The deck hands them over once, in `setup/main.ts`: see the head of `slidev/notes.mjs`. The labels file is the one
that `course labels` (package `presentation-course`) writes.

## Notes

`myst.yml`: `site.options.style: node_modules/presentation-style/notes/notes.css`, and for the PDF
`template: node_modules/presentation-style/notes/template` with the options `topic`, `topic_title`, `section`,
`status`. MyST does not copy the fonts a stylesheet names: copy `notes/fonts/*.woff2` beside it after the build.

## Figures

```python
sys.path.insert(0, "node_modules/presentation-style/mpl"); import pstyle
with plt.rc_context(pstyle.rc("notes")): ...     # "slide": the same figure on a slide; "lecture": the course's figures
```

`"notes"` sets the text with TeX. The course's `style.py` also completes the STIX fonts (thin space, subscript
digits), refuses bitmaps and titles, and has a diagram variant; those stay there and are not in this package.

## Check

`presentation-style lint <files…>` reports `file:line rule message`: a colour that is no token, a hyphen for a
minus, a missing space before a unit, filler words, emoji. The prose rules read `.md` and `.txt` files outside code,
mathematics, comments and addresses. A line with `style-lint-ignore` is passed over. The rules a machine cannot
check are in [docs/style.md](docs/style.md).

## Changing a value

Edit `tokens.json`, run `pnpm --filter presentation-style build`, read the diff. **A changed value of an existing
token is a major version**, because it changes everything already built; a new token is a minor one. The parity test
compares the output with the style sources of the data analysis course, copied at a named commit into `test/fixtures`.

Fonts: Space Grotesk and Space Mono (SIL OFL 1.1, from `@fontsource`); Figure Serif, cut from STIX General (SIL OFL
1.1, `slidev/figure-look/OFL.txt`); Latin Modern Roman (GUST Font License, `notes/fonts/README.md`).
