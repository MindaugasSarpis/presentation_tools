# Changelog

This package has its own version and tag (`course-vX.Y.Z`).

## Unreleased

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
