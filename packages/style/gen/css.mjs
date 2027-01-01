import { NOTE } from './note.mjs'

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(', ')
const block = (o, prefix = '') => Object.entries(o).map(([k, v]) => `  --${prefix}${k}: ${v};`).join('\n')
const pick = (o, ...keys) => Object.fromEntries(keys.map((k) => [k, o[k]]))
const GRAIN = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='240' height='240'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`

export const tokensCss = ({ dark: d, roles, font, slides: s }) => `/* ${NOTE} */
:root {
  /* ground, text, secondary text; --dim is for labels and captions only */
${block(pick(d, 'bg', 'fg', 'fg-2', 'dim', 'accent', 'hair', 'hair-strong', 'panel'))}
  /* the accent as numbers, for a tint: rgba(var(--accent-rgb), 0.07) */
  --accent-rgb: ${rgb(d.accent)};
  /* the two colours that carry a meaning: a failure, a check that passed */
${block(pick(d, 'warn', 'ok'))}
  /* series colours of figures and interactive parts */
${block(pick(d, 'c1', 'c2', 'c3', 'c4', 'c5', 'c6'))}
  /* the one item a slide reads out (a marked bin, row or word): a series colour, not --accent, which is --c1 */
  --mark: var(--${roles.mark});
  --ease: ${s.ease};

  --font-sans: ${font.sans};
  --font-mono: ${font.mono};

  /* type sizes of a slide with one statement (slidev/equation-slides.css) and of its equations */
${block({ ...s.type }, 'type-')}
${block({ ...s.equation }, 'eq-')}

  --backdrop:
    radial-gradient(1100px 700px at 78% -8%, rgba(var(--accent-rgb), 0.07), transparent 62%),
    radial-gradient(900px 600px at -12% 108%, rgba(var(--accent-rgb), 0.05), transparent 60%),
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

// The workbook (MkDocs Material, scheme slate): its palette from the tokens, the seminar pages' breaks and headings, the step
// view of steps.js. Written as the data analysis course's stylesheets/course.css, value for value.
const tight = (s) => s.replace(/ /g, '')
export const mkdocsCss = ({ dark: d, mkdocs: m }) => `/* ${NOTE}
   The workbook's look (MkDocs Material, scheme slate), close to the slides. mkdocs.yml: extra_css: [stylesheets/course.css]. */
:root, [data-md-color-scheme="slate"] {
  --md-default-bg-color: ${m.bg};
  --md-default-fg-color: ${d.fg};
  --md-primary-fg-color: ${m.bg};
  --md-accent-fg-color: ${d.accent};
  --md-typeset-a-color: ${d.accent};
  --md-code-bg-color: ${m.code};
}
.md-header { border-bottom: 1px solid ${tight(m.rule)}; }
.md-typeset h1 { font-weight: 600; }

/* Seminar pages are read live from a second screen: clear breaks between
   sections, section titles that stand out, typed text large enough. */
.md-typeset hr {
  border-bottom: 1px solid rgba(${rgb(d.accent)}, 0.35);
  margin: 2.5em 0 1.5em;
}
.md-typeset h3 { font-size: 1.3em; font-weight: 600; margin-top: 0.4em; }
.md-typeset .highlight code { font-size: 0.92em; }

/* Step view of a seminar page (javascripts/steps.js): one step at a time,
   large, for a tablet beside the laptop at the front. */
.steps-open-button {
  position: fixed; right: 1rem; bottom: 1rem; z-index: 5;
  padding: 0.6rem 1rem; border-radius: 2rem; border: 1px solid var(--md-accent-fg-color);
  background: var(--md-default-bg-color); color: var(--md-accent-fg-color);
  font: 600 0.8rem/1 var(--md-text-font-family, sans-serif); cursor: pointer;
}
.steps-open .steps-open-button, .steps-open .md-top { display: none; }
.steps-open body { overflow: hidden; }
.steps-view {
  position: fixed; inset: 0; z-index: 10; display: flex; flex-direction: column;
  background: var(--md-default-bg-color); color: var(--md-default-fg-color);
  padding: max(0.8rem, env(safe-area-inset-top)) 1rem max(0.8rem, env(safe-area-inset-bottom));
}
.steps-view[hidden] { display: none; }
.steps-head { display: flex; align-items: flex-start; gap: 1rem; border-bottom: 1px solid rgba(${tight(rgb(d.accent))},0.35); padding-bottom: 0.5rem; }
.steps-where { flex: 1; min-width: 0; }
.steps-section { font-size: 1.25rem; font-weight: 600; }
.steps-meta { font-size: 0.85rem; opacity: 0.75; margin-top: 0.2rem; }
.steps-close { background: none; border: 0; color: inherit; font-size: 1.4rem; cursor: pointer; padding: 0 0.3rem; }
.steps-kind { margin: 0.8rem 0 0.2rem; font-size: 0.75rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--md-accent-fg-color); }
.steps-kind[data-kind="Task"] { color: ${d.warn}; }
.steps-kind[data-kind="Check"] { color: ${m.check}; }
.steps-body { flex: 1; overflow-y: auto; font-size: 1.1rem; -webkit-overflow-scrolling: touch; }
.steps-body.md-typeset { font-size: 1.1rem; }
.steps-body.md-typeset .highlight code, .steps-body.md-typeset pre code { font-size: 0.95em; }
.steps-body > ol { padding-left: 1.6em; margin-top: 0.3em; }
.steps-tab-label { margin: 0.9em 0 0.2em; font-size: 0.75em; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; opacity: 0.8; }
.steps-foot { display: flex; align-items: center; gap: 0.8rem; padding-top: 0.6rem; border-top: 1px solid ${tight(m.rule)}; }
.steps-foot button {
  flex: 1; padding: 0.9rem; border-radius: 0.6rem; border: 1px solid rgba(${tight(rgb(d.accent))},0.5);
  background: rgba(${tight(rgb(d.accent))},0.08); color: inherit; font: 600 1rem/1 var(--md-text-font-family, sans-serif); cursor: pointer;
}
.steps-foot button:disabled { opacity: 0.3; cursor: default; }
.steps-count { font-size: 0.85rem; opacity: 0.7; white-space: nowrap; }
.md-typeset div.diagram { margin: 1em 0; text-align: center; overflow-x: auto; }
.md-typeset div.diagram svg { width: 100%; max-width: 760px !important; height: auto; }
`
