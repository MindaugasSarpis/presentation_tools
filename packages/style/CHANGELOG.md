# Changelog

## Unreleased

- A small picture with text in it, imported by a component, follows the look too (Vite writes it as base64, which was not read).
- The check of a look's own rules (`looks/<name>.css`) reads every address of an `image-set()`, not only the first.

## 0.3.0 — 2027-01-01

- Looks are one file, `looks/<name>.json`, read by the slides, the code colours, the diagrams, the 3D palette, the figures'
  style, the workbook and the list page (README, "Looks"). Committed figures and their data are recoloured in the built copy:
  each value of `tokens.json` and its tints. Checked on the 570 figures of the data analysis course drawn in both looks.
  `presentation-style look list|show`, `palette` (no colour typed by hand), `figures build|compare --look`.
- A look can restyle the cards (`card`: fill, line, rule, tone, radius; merged with the card of the look it extends) and have
  rules of its own, `looks/<name>.css` beside its JSON file: added to the rules it inherits, after them. `faces` holds over
  the fonts of the inherited rules.
- `figures build --medium print`: the same figures as PDFs in the light colours, for notes on paper.
- The lecture's axis is gone from the foot of the slides and from the section slides (`slidev/axis.ts`, `axis: true`), as in
  the course since 1 Jan 2027. The cover keeps its row of lectures.
- Known: an SVG keeps the base's colours where the CSS of a component or a deck names it by a relative path (`url(./a.svg)`), and in
  `slidev dev` where a component imports it by address. In `public/` both follow the look.

## 0.2.0 — 2027-01-01

The theme and the figure style of the data analysis course at `blocks-2027` d270e0df, so that the course holds only its
content. A deck or a figure that uses none of the new keys is drawn as with 0.1.3: the package's example deck and two decks
of the particle physics path, built with 0.1.3 and with this version, give the same screenshots byte for byte.

- Slides: the superscripts ⁰ ⁴ ⁵ ⁶ ⁷ ⁸ ⁹ ⁺ ⁻ ⁿ of Space Grotesk and Space Mono in the faces' own design
  (`slidev/styles/superscripts/`, six WOFF2 files of the course's theme), loaded after the signs for the look
  course-2027 (its Mermaid labels are Space Grotesk) or with `superscripts: true` in the headmatter. A deck with
  neither keeps the exponents of the signs font (Noto), as with 0.1.3.
- `slidev/package.json` says `"type": "module"`: Vite no longer warns that it loads the theme's ES modules as CommonJS.
- `docs/theme.md` names `look: course-2027` as what turns the look on (it still said `courseWeek`). The look's own header
  still says `courseWeek`: the file stays byte-identical to the course's copy until the course deletes it (the parity
  test).

- Slides: looks. `look: <name>` in the headmatter puts the class `<name>` on `<html>`; the rules of
  `slidev/looks/<name>.css` all start with it. A new look is a file there (and `looks/<name>/fonts.css` for its faces).
- The look `course-2027`, the course's 2027 decks: `looks/course-2027.css`, the faces Lecture Sans and Lecture Mono,
  and with it the text fit of each slide (`slidev/fit.ts`, `--fit` and `--fit-lead`; elsewhere `fit: true`), the
  lecture's axis at the foot of a slide (`slidev/axis.ts`; elsewhere `axis: true`), and the 2027 cover, section and
  quote. The cover reads `course`, `courseTerm`, `courseWeek`, `courseLectures`, `speaker`, `courseHome` and `aimNames`
  from the headmatter and the cover's `aims`. A part shown on a click changes no size while it fades in (course commit
  1114e767): before, the fit measured it on its way and refitted the slide on every frame.
- Slides: Figure Serif has the superscripts ⁰ ⁴ … ⁹ ⁺ ⁻ at the size and weight of its ² (the course's fonts of 22 Dec).
- New tokens: `roles.mark` (`--mark`, the one item a slide reads out: `c3`) and `mkdocs.*`, the workbook's ground, code
  ground, rule and the colour of a check.
- `mkdocs/course.css` (new, generated; export `./mkdocs/*`): the look of a workbook in MkDocs Material, as the course's
  `stylesheets/course.css`.
- Figures: `mpl/style.py`, the course's figure style (STIX completed, no bitmap and no title in a figure, the diagram
  variant, `save()`, the editions 2026 and 2027), its colours from `tokens.json` and its fonts in `mpl/fonts/`;
  `mpl/web_fonts.py`, `mpl/palette_check.py`; and `presentation-style figures build [--only] [--src] [--out]`, which runs
  a course's figure families from its root (`mpl/build.py`, the families listed in `<src>/families.json`). Run from a
  copy of the course, it writes the SVGs of the families `fitting`, `p07`, `git`, `p05` and `p02` byte for byte as the
  course's `figures/src/build.py` does.
- The parity fixture is the course at `blocks-2027` d270e0df (`test/fixtures/blocks2027-d270e0d`), with a hash for each
  file the package takes over unchanged.

## 0.1.3

- Slides: the signs that Space Grotesk lacks (Greek, raised and lowered signs, arrows, mathematics) come with the theme, 61 KB cut
  from Noto Sans and Noto Sans Math. Before, each computer took them from a font of its own, and "≠" was drawn as "=" with a slash
  beside it.
- Slides: `where: P2 · 3` in the headmatter of a slide shows the topic and section above the title. A deck that has its own
  `global-top.vue` for this deletes it.
- Slides: `NOTES_MACROS=<path of macros.json>` gives `$...$` and `$$...$$` the macros of the notes.
- Slides: a `.lead` of two lines has room between them (1.35 instead of 24 px), and its lines have about equal length.
- Slides and notes on the web: the page declares its light or dark scheme, so WebKit no longer draws the sliders and checkboxes of
  interactive parts black on black.
- `NoteEq`: `size="xs"` for an equation that is too wide at `sm`; new token `--eq-xs`.

## 0.1.2

- `lint`: a `numeq` block is mathematics, so `10^{-31}` in it is no hyphen; `[@Author:1955ns]` is the key of a citation, not a number with
  its unit.

## 0.1.1

- `c5` on a light ground is `#4e0060`, a dark plum. The first value, `#1b179c`, looked like `c1`. Distance from `c1` (OKLab, times 100): 22 instead of 17
  in normal vision, 19, 14 and 22 for a reader without the red, green or blue cones, instead of 13, 12 and 12. In greyscale `c5` is much
  darker than `c1` (lightness 18 and 37).
- New tokens for the notes on the web: `--notes-dim` (secondary text) and `--notes-on` (the ground of a chosen entry).
- Slides: text stays as typed. "(C)" no longer becomes a copyright sign, nor "(R)", "(TM)", "+-" and "--" other signs; type a dash as –.

## 0.1.0

First version. `tokens.json` with the values of the data analysis course's slides and figures (branch `ff2027`,
commit 2c8f433) and of the notes, checked before a build; generators for the slide CSS, the figure look, the notes' web style, the LaTeX
style, three Matplotlib styles and the palette for 3D scenes; the course's Slidev theme with a cover drawn from the
headmatter; `NoteEq` and `NoteFig`; the LaTeX template of the notes; `presentation-style lint`.

New colours, not taken from the course: `warn`, `ok` and `c4` to `c6` on a light ground.
