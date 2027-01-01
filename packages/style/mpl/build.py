#!/usr/bin/env python3
"""Regenerate a course's scripted figures in the style of style.py. Usage, from the course's root:

    presentation-style figures build [--only family[,family...]] [--src figures/src] [--out <dir>]
    python node_modules/presentation-style/mpl/build.py [the same options]

A family is a module of the source folder (--src, default figures/src) that defines FIGURES: {name: callable}; each
callable draws one figure and writes it with style.save(). The families, in the order they are run, are the JSON
list <src>/families.json; --only runs some of them (a name not in the list, or any name when there is no list, runs
if its module exists). A family pNN, or pNNb for a week's second module, is a 2027 family: its module is
pNN_figures.py, and it draws in the 2027 edition of the style (style.edition: the series colours C1 ... C6, BAD =
WARN); the others keep the 2026 cycle and red, so they regenerate as before.

The SVGs go to --out (default lectures/content/public/figures). A figure that save() refuses (a bitmap, a title)
keeps its old SVG; the run fails when a slide of --slides (default lectures/content/slides) shows it, or no SVG of
it exists. The modules import `style` and find it here: this file puts the package's style.py first, before the
source folder, so a copy of style.py left in the course is not used.

--medium print draws the same figures for a PDF of notes: the light colours of tokens.json, PDF files (default --out
lectures/book/figures), at most 7.2 inches wide or the size in <src>/print-sizes.json, and with the figures of a
module's PRINT_FIGURES (what the slides show as a demo).
"""
import argparse
import importlib
import json
import os
import re
import sys
from pathlib import Path


def is_2027(family: str) -> bool:
    """pNN, or pNN with one lowercase letter (p07b: a week drawn in two modules)."""
    return re.fullmatch(r"p\d+[a-z]?", family) is not None


def module_of(family: str) -> str:
    """A 2027 family pNN lives in pNN_figures.py."""
    return f"{family}_figures" if is_2027(family) else family


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(prog="presentation-style figures build")
    ap.add_argument("--only", help="comma-separated family list")
    ap.add_argument("--root", default=".", help="the course's root (default: the working directory)")
    ap.add_argument("--src", help="the families' folder (default: <root>/figures/src)")
    ap.add_argument("--out", help="where the SVGs go (default: <root>/lectures/content/public/figures)")
    ap.add_argument("--slides", help="the slides that may show a figure (default: <root>/lectures/content/slides)")
    ap.add_argument("--medium", choices=["slides", "print"], default="slides",
                    help="print: PDFs in the light colours, for notes (default --out: <root>/lectures/book/figures)")
    args = ap.parse_args(argv)
    root = Path(args.root).resolve()
    src = Path(args.src).resolve() if args.src else root / "figures" / "src"
    os.environ["FIGURES_ROOT"] = str(root)
    os.environ["FIGURES_SRC"] = str(src)
    os.environ["FIGURES_MEDIUM"] = args.medium
    if args.out:
        os.environ["FIGURES_OUT"] = str(Path(args.out).resolve())
    slides = Path(args.slides).resolve() if args.slides else root / "lectures" / "content" / "slides"
    if not src.is_dir():
        print(f"error: no folder {src}", file=sys.stderr)
        return 2

    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import style  # noqa: E402  the package's, before the source folder is on the path
    sys.path.insert(0, str(src))

    listed = src / "families.json"
    families = json.loads(listed.read_text(encoding="utf-8")) if listed.exists() else []
    if args.only:
        wanted = args.only.split(",")
        unknown = [w for w in wanted if w not in families and not (src / f"{module_of(w)}.py").exists()]
    elif families:
        wanted, unknown = families, []
    else:
        print(f"error: no {listed}: name the families with --only", file=sys.stderr)
        return 2
    if unknown:
        print(f"error: unknown families {unknown}; known: {families}", file=sys.stderr)
        return 2
    style.use()
    total = 0
    failed = []
    refused = []
    for fam in wanted:
        style.edition(2027 if is_2027(fam) else 2026)   # before the import: modules bind colours
        try:
            mod = importlib.import_module(module_of(fam))
        except ImportError as e:
            print(f"[{fam}] SKIPPED — import failed: {e}", file=sys.stderr)
            failed.append(fam)
            continue
        figures = {**mod.FIGURES, **(getattr(mod, "PRINT_FIGURES", {}) if style.PRINT else {})}
        print(f"[{fam}] {len(figures)} figure(s)")
        for name, fn in figures.items():
            try:
                fn()
            except style.StyleError as e:  # nothing written: the old SVG stays
                print(f"  ! {e}", file=sys.stderr)
                refused.append(name)
                continue
            total += 1
    print(f"Done: {total} figure(s) → {style.OUT}")
    shown = []
    if refused:
        text = "\n".join(p.read_text(encoding="utf-8") for p in slides.glob("*.md"))
        shown = [n for n in refused
                 if style.PRINT or f"/figures/{n}.svg" in text or not (style.OUT / f"{n}.svg").exists()]
        print(f"REFUSED (a bitmap or a title, see above); their old SVGs stay: "
              f"{', '.join(refused)}", file=sys.stderr)
        if shown:
            print(f"... and a deck shows, or no SVG exists of, {', '.join(shown)}: redraw them",
                  file=sys.stderr)
    if failed:
        print(f"FAILED families: {', '.join(failed)}", file=sys.stderr)
    return 1 if failed or shown else 0


if __name__ == "__main__":
    sys.exit(main())
