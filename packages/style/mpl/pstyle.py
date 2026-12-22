"""Generated from tokens.json by "presentation-style build": change the value there.

    import pstyle
    with plt.rc_context(pstyle.rc("notes")):  ...            # or "slide", "lecture"
    pstyle.use("lecture")                                    # for the whole program, whatever style was used before
    pstyle.rc("slide", size=20)                              # every text size scaled to a base of 20 pt
    pstyle.LIGHT["c1"], pstyle.DARK["warn"]                  # colours by their token

"notes" sets text with TeX, which has to be on the PATH.
"""
from pathlib import Path

DARK = {"bg": "#050507", "fg": "#f2f5f9", "fg-2": "#c3ccd8", "dim": "#8b97a6", "accent": "#7dd3fc", "warn": "#fbbf24", "ok": "#2dd4bf", "c1": "#7dd3fc", "c2": "#fb9584", "c3": "#8ff2b0", "c4": "#8a8cfe", "c5": "#62b4e4", "c6": "#c79412"}
LIGHT = {"bg": "#ffffff", "fg": "#1a1a1a", "dim": "#666666", "accent": "#0b5c8a", "warn": "#b85e13", "ok": "#005e50", "c1": "#0b5c8a", "c2": "#a8442a", "c3": "#2f7048", "c4": "#6963ec", "c5": "#1b179c", "c6": "#5a3700"}
STYLES = ("lecture", "notes", "slide")
_TEXT = ("font.size", "axes.titlesize", "figure.titlesize", "axes.labelsize", "xtick.labelsize", "ytick.labelsize",
         "legend.fontsize", "legend.title_fontsize")


def colours(name):
    """The colours that belong to a style, by token."""
    if name not in STYLES:
        raise ValueError(f"no style {name!r}: one of {', '.join(STYLES)}")
    return LIGHT if name == "notes" else DARK


def rc(name, size=None):
    """The settings of a style for matplotlib.rc_context."""
    from matplotlib import rc_params_from_file
    colours(name)
    p = dict(rc_params_from_file(Path(__file__).with_name(f"{name}.mplstyle"), use_default_template=False))
    if size is not None:
        k = size / p["font.size"]
        p.update({t: p[t] * k for t in _TEXT if isinstance(p[t], (int, float))})  # "medium" follows font.size
    return p


def use(name, size=None):
    import matplotlib
    matplotlib.rcParams.update(rc(name, size))
