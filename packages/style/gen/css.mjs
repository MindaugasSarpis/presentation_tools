import { NOTE } from './index.mjs'

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(', ')
const block = (o, prefix = '') => Object.entries(o).map(([k, v]) => `  --${prefix}${k}: ${v};`).join('\n')
const pick = (o, ...keys) => Object.fromEntries(keys.map((k) => [k, o[k]]))
const GRAIN = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='240' height='240'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`

export const tokensCss = ({ dark: d, font, slides: s }) => `/* ${NOTE} */
:root {
  /* ground, text, secondary text; --dim is for labels and captions only */
${block(pick(d, 'bg', 'fg', 'fg-2', 'dim', 'accent', 'hair', 'hair-strong', 'panel'))}
  /* the two colours that carry a meaning: a failure, a check that passed */
${block(pick(d, 'warn', 'ok'))}
  /* series colours of figures and interactive parts */
${block(pick(d, 'c1', 'c2', 'c3', 'c4', 'c5', 'c6'))}
  --ease: ${s.ease};

  --font-sans: ${font.sans};
  --font-mono: ${font.mono};

  /* type sizes of a slide with one statement (slidev/equation-slides.css) and of its equations */
${block({ ...s.type }, 'type-')}
${block({ ...s.equation }, 'eq-')}

  --backdrop:
    radial-gradient(1100px 700px at 78% -8%, rgba(${rgb(d.accent)}, 0.07), transparent 62%),
    radial-gradient(900px 600px at -12% 108%, rgba(${rgb(d.accent)}, 0.05), transparent 60%),
    var(--bg);
  --grain: ${GRAIN};
}
`

export function figureLookCss({ font, figure: f }) {
  const px = (pt) => `${pt * f.pxPerPt}px`
  const face = (name, weight, style) => `@font-face {
  font-family: 'Figure Serif';
  src: url('./FigureSerif-${name}.woff2') format('woff2');
  font-weight: ${weight};
  font-style: ${style};
  font-display: block;
}`
  return `/* ${NOTE}
   The look of the static figures for plots that interactive parts draw as SVG: put these classes on the SVG elements.
   "Figure Serif" is STIX General (SIL Open Font License 1.1, OFL.txt beside this file), cut to Latin, Greek,
   punctuation and mathematical signs. 1 pt of a figure is ${f.pxPerPt} px of the 980 px slide. */
${face('Regular', 400, 'normal')}
${face('Italic', 400, 'italic')}
${face('Bold', 700, 'normal')}

:root {
  --font-figure: ${font.figure};
  --fig-tick-label: ${px(f.text)};
  --fig-axis-label: ${px(f.axisLabel)};
  --fig-tick-major: ${px(f.tickMajor)};
  --fig-tick-minor: ${px(f.tickMinor)};
}

/* on the <svg> */
.ixf {
  font-family: var(--font-figure);
  font-weight: 400;
  font-variant-numeric: normal;
  letter-spacing: 0;
}
/* the four sides of the plotting area, the tick marks */
.ixf-frame { fill: none; stroke: var(--fg); stroke-width: ${px(f.frame)}; }
.ixf-ticks { fill: none; stroke: var(--fg); stroke-width: ${px(f.tickMajorWidth)}; }
.ixf-minor { fill: none; stroke: var(--fg); stroke-width: ${px(f.tickMinorWidth)}; }
/* tick labels, axis labels, text inside the plot */
.ixf-tl { fill: var(--fg); font-size: var(--fig-tick-label); }
.ixf-label { fill: var(--fg); font-size: var(--fig-axis-label); }
.ixf-text { font-size: var(--fig-tick-label); }
.ixf-it { font-style: italic; }
`
}

export function notesCss({ font, notes: { web: w } }) {
  const face = (name, weight, style) => `@font-face { font-family: 'LM Notes'; src: url('./lmroman10-${name}.woff2') format('woff2'); font-weight: ${weight}; font-style: ${style}; }`
  return `/* ${NOTE}
   Notes on the web (MyST book theme). One serif face, that of the PDF, so that text and formulas belong together.
   MyST copies this stylesheet but not the fonts it names: copy notes/fonts/*.woff2 beside it after the build. */
${face('regular', 400, 'normal')}
${face('italic', 400, 'italic')}
${face('bold', 700, 'normal')}
:root { ${Object.entries({ ...w.light }).map(([k, v]) => `--notes-${k}: ${v};`).join(' ')} }
.dark { ${Object.entries({ ...w.dark }).map(([k, v]) => `--notes-${k}: ${v};`).join(' ')} }
/* sliders and checkboxes of the browser, also those of interactive parts, follow the page: WebKit drew them black on black */
:root { color-scheme: light; } :root.dark { color-scheme: dark; }
article { font-family: ${font.notes} !important; font-size: ${w.size}; line-height: ${w.line}; }
article h1, article h2, article h3 { font-family: inherit !important; font-weight: 700 !important; letter-spacing: 0; }
article h2 { font-size: ${w.h2} !important; margin-top: 2.2rem !important; }
article p { hyphens: auto; }
article p, article li, article td, article figcaption { color: var(--notes-fg) !important; }
@media (max-width: 640px) { article { font-size: ${w.sizePhone}; } article .katex-display { font-size: ${w.mathPhone}; } }
article p a, article li a, article figcaption a { color: var(--notes-link) !important; text-decoration: none; }
article p a:hover { text-decoration: underline; }
/* A wide equation scrolls inside its own box and never widens the page (phone). */
article .katex-display { overflow-x: auto; overflow-y: hidden; padding: .15rem 0; }
article .katex { font-size: ${w.math}; }
article figure table { font-size: ${w.small}; }
article figure:has(table) { overflow-x: auto; }
article figcaption { font-size: ${w.small}; line-height: 1.45; }
/* Line drawings on a transparent ground: dark mode turns the light drawing around, hues kept. */
.dark article figure img[src$='.svg'] { filter: invert(1) hue-rotate(180deg); }
`
}
