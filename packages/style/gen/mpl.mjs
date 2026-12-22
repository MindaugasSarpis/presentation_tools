import { NOTE } from './index.mjs'

const SERIES = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6']
// an rgba() colour as the solid colour it shows on the ground bg
const over = (rgba, bg) => {
  const [r, g, b, a] = rgba.match(/[\d.]+/g).map(Number)
  return '#' + [r, g, b].map((c, i) => Math.round(a * c + (1 - a) * parseInt(bg.slice(1 + 2 * i, 3 + 2 * i), 16)).toString(16).padStart(2, '0')).join('')
}

// What "notes" and "slide" leave as Matplotlib has it, written out: every style sets the same keys, so that nothing of
// a style used before stays.
const DEFAULTS = {
  'text.usetex': false,
  'font.serif': ['DejaVu Serif', 'Bitstream Vera Serif', 'Computer Modern Roman', 'New Century Schoolbook', 'Century Schoolbook L', 'Utopia',
    'ITC Bookman', 'Bookman', 'Nimbus Roman No9 L', 'Times New Roman', 'Times', 'Palatino', 'Charter', 'serif'],
  'font.monospace': ['DejaVu Sans Mono', 'Bitstream Vera Sans Mono', 'Computer Modern Typewriter', 'Andale Mono', 'Nimbus Mono L', 'Courier New',
    'Courier', 'Fixed', 'Terminal', 'monospace'],
  'figure.facecolor': 'white', 'axes.facecolor': 'white', 'savefig.facecolor': 'auto', 'axes.unicode_minus': true, 'axes.titlecolor': 'auto',
  'axes.titlesize': 'large', 'axes.titleweight': 'normal', 'axes.titlepad': 6, 'figure.titlesize': 'large', 'figure.titleweight': 'normal',
  'axes.labelsize': 'medium', 'axes.labelpad': 4, 'xtick.labelsize': 'medium', 'ytick.labelsize': 'medium',
  'legend.fontsize': 'medium', 'legend.title_fontsize': 'None', 'axes.spines.top': true, 'axes.spines.right': true,
  'xtick.major.width': 0.8, 'ytick.major.width': 0.8, 'xtick.minor.width': 0.6, 'ytick.minor.width': 0.6,
  'xtick.major.pad': 3.5, 'ytick.major.pad': 3.5, 'xtick.minor.pad': 3.4, 'ytick.minor.pad': 3.4,
  'axes.grid': false, 'grid.color': '#b0b0b0', 'grid.linewidth': 0.8, 'axes.axisbelow': 'line',
  'lines.markersize': 6, 'lines.markeredgewidth': 1, 'lines.solid_capstyle': 'projecting', 'errorbar.capsize': 0,
  'patch.linewidth': 1, 'hatch.linewidth': 1, 'boxplot.flierprops.markersize': 6,
  'legend.frameon': true, 'legend.handlelength': 2, 'legend.borderaxespad': 0.5, 'figure.constrained_layout.use': false,
}

// lecture: the data analysis course's figures (dark, STIX, an inch is 90 px of the slide).
// notes: figures of the typeset notes (light, TeX sets the text). slide: the same figure on a slide of the notes'
// deck (dark, STIX, larger text; drawn 8.6 in wide for 860 px).
export function rc({ dark, light, font, figure: f }, name) {
  const c = name === 'notes' ? light : dark
  const colour = Object.fromEntries(['text.color', 'axes.edgecolor', 'axes.labelcolor', 'xtick.color', 'ytick.color'].map((k) => [k, c.fg]))
  const ticks = Object.fromEntries(['xtick', 'ytick'].flatMap((a) => [
    [`${a}.direction`, 'in'], [a === 'xtick' ? 'xtick.top' : 'ytick.right', true], [`${a}.minor.visible`, true],
    [`${a}.major.size`, f.tickMajor], [`${a}.minor.size`, f.tickMinor]]))
  const base = {
    'mathtext.fontset': 'stix', ...colour, ...ticks, 'axes.linewidth': f.frame, 'lines.linewidth': f.line,
    'axes.prop_cycle': SERIES.map((k) => c[k]), 'savefig.transparent': true, 'svg.fonttype': 'path', 'svg.hashsalt': 'presentation-style',
  }
  if (name === 'notes') return { ...DEFAULTS, 'text.usetex': true, 'font.family': 'serif', 'font.size': f.text, ...base }
  if (name === 'slide') return { ...DEFAULTS, 'font.family': 'serif', 'font.serif': font.figureMatplotlib, 'font.size': f.slideText, ...base }
  return {
    'text.usetex': false, 'font.serif': DEFAULTS['font.serif'],
    'font.family': font.figureMatplotlib, 'font.monospace': ['Space Mono', 'DejaVu Sans Mono'], 'font.size': f.text, ...base,
    'figure.facecolor': 'none', 'axes.facecolor': 'none', 'savefig.facecolor': 'none',
    'axes.unicode_minus': true, 'axes.titlecolor': c.fg,
    'axes.titlesize': f.title, 'axes.titleweight': 'normal', 'axes.titlepad': 7, 'figure.titlesize': f.title, 'figure.titleweight': 'normal',
    'axes.labelsize': f.axisLabel, 'axes.labelpad': 4, 'xtick.labelsize': f.text, 'ytick.labelsize': f.text,
    'legend.fontsize': f.text, 'legend.title_fontsize': f.text,
    'axes.spines.top': true, 'axes.spines.right': true,
    'xtick.major.width': f.tickMajorWidth, 'ytick.major.width': f.tickMajorWidth, 'xtick.minor.width': f.tickMinorWidth, 'ytick.minor.width': f.tickMinorWidth,
    'xtick.major.pad': f.tickPad, 'ytick.major.pad': f.tickPad, 'xtick.minor.pad': f.tickPad, 'ytick.minor.pad': f.tickPad,
    'axes.grid': false, 'grid.color': over(c['hair-strong'], c.bg), 'grid.linewidth': f.grid, 'axes.axisbelow': 'line',
    'lines.markersize': f.marker, 'lines.markeredgewidth': f.markerEdge, 'lines.solid_capstyle': 'butt', 'errorbar.capsize': f.cap,
    'patch.linewidth': 0.8, 'hatch.linewidth': 0.6, 'boxplot.flierprops.markersize': 4,
    'legend.frameon': false, 'legend.handlelength': 1.8, 'legend.borderaxespad': 0.6, 'figure.constrained_layout.use': true,
  }
}

export function mplstyle(t, name) {
  const v = (k, x) => k === 'axes.prop_cycle' ? `cycler('color', [${x.map((h) => `'${h.slice(1)}'`).join(', ')}])`
    : Array.isArray(x) ? x.join(', ') : x === true ? 'True' : x === false ? 'False' : String(x).replace(/^#/, '')
  return `# ${NOTE}\n${Object.entries(rc(t, name)).map(([k, x]) => `${k}: ${v(k, x)}`).join('\n')}\n`
}

export function pstylePy(t) {
  const dict = (o) => `{${Object.entries({ ...o }).filter(([, v]) => v.startsWith('#')).map(([k, v]) => `"${k}": "${v}"`).join(', ')}}`
  return `"""${NOTE}

    import pstyle
    with plt.rc_context(pstyle.rc("notes")):  ...            # or "slide", "lecture"
    pstyle.use("lecture")                                    # for the whole program, whatever style was used before
    pstyle.rc("slide", size=20)                              # every text size scaled to a base of 20 pt
    pstyle.LIGHT["c1"], pstyle.DARK["warn"]                  # colours by their token

"notes" sets text with TeX, which has to be on the PATH.
"""
from pathlib import Path

DARK = ${dict(t.dark)}
LIGHT = ${dict(t.light)}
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
`
}
