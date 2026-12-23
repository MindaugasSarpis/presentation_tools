# Changelog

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
