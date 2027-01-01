// Looks: one JSON file each, looks/<name>.json in this package or in a course's own folder (the course's is found first).
//
//   { "about": "what it is",
//     "extends": "course-2027",          another look whose values and rules it starts from
//     "css": "course-2027",              the rules: slidev/looks/<css>.css, the class <css> on <html>; taken over by extends
//     "colours":  { "accent": "#…" },    everywhere: slides, code, diagrams, figures, workbook, list page
//     "slides":   { "bg": "#…" },        the slides and the list page only
//     "code":     { "keyword": "#…" },   the code colours
//     "workbook": { "bg": "#…" },        the workbook's own grounds
//     "faces":    { "sans": "…" },       font stacks of the slides, --font-<name> (the font files are CSS)
//     "card":     { "fill": "…", "line": "…", "rule": "5px", "tone": "…", "radius": "0px" } }   the cards (cardCss below)
//
// A look may have rules of its own beside it, looks/<name>.css: they are added to the rules of `css` and loaded after them, in
// a deck with this look or one that extends it. Each starts with the class `.look-<name>`, which is then on <html>.
//
// What a look leaves out is the value of tokens.json. `c1`, the first series colour, is always the accent: a figure draws
// both with one value, so no look can give it. Tints are computed from the accent, never given.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { mkdocsCss } from '../gen/css.mjs'
import { contrast, distance, mix, rgb, solid } from './colour.mjs'

export const PACKAGE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
export const LOOKS = path.join(PACKAGE, 'looks')
export const readTokens = () => JSON.parse(fs.readFileSync(path.join(PACKAGE, 'tokens.json'), 'utf8'))

const HEX = /^#[0-9a-f]{6}$/i, RGBA = /^rgba\(\d+, \d+, \d+, (0|1|0?\.\d+)\)$/
const COLOUR = /^(#[0-9a-f]{6}|rgba\(\d+, \d+, \d+, (0|1|0?\.\d+)\)|transparent|var\(--[\w-]+\))$/i
const PARTS = ['colours', 'slides', 'code', 'workbook']
const LINES = ['hair', 'hair-strong', 'panel']          // may be rgba(…)
const CARD = {                                          // the cards: what each key may be
  fill: [(v) => v.trim() && !/[;{}<>]|url\(/i.test(v), 'a colour or a gradient'],
  line: [(v) => COLOUR.test(v), 'a colour'], tone: [(v) => COLOUR.test(v), 'a colour'],
  rule: [(v) => /^\d+(\.\d+)?px$/.test(v), 'a width in px'], radius: [(v) => /^\d+(\.\d+)?px$/.test(v), 'a size in px'],
}
const NAME = /^[\w-]+$/
const RULES = path.join(PACKAGE, 'slidev/looks')     // the rules a look can name with `css`
const FACES = ['sans', 'serif', 'mono', 'figure']      // --font-<name>
const SLIDES_ONLY = ['surface', 'surface-2', 'ink', 'page', 'code']

/** The looks that can be named: { name: file }; a course's own (dirs) before the package's. */
export function lookFiles(dirs = []) {
  const out = {}
  for (const dir of [...dirs, LOOKS]) {
    if (!fs.existsSync(dir)) continue
    for (const f of fs.readdirSync(dir).sort()) if (f.endsWith('.json') && !(f.slice(0, -5) in out)) out[f.slice(0, -5)] = path.join(dir, f)
  }
  return out
}

/** The cards of a look as rules under its class. `card` has every value, with those of the looks it extends: `fill` the ground,
 *  `line` the thin line around, `rule` the width of a line on the left in the card's tone (or in `tone`), `radius` the corners.
 *  Only what `own` changes is written, so that it does not undo looks/<name>.css of a look it extends. */
export function cardCss(card, cls, own = card) {
  const { fill, line, rule, tone, radius } = card, has = (...keys) => keys.some((k) => own[k] !== undefined)
  const sel = `html.${cls} .card`, put = (s, lines) => { const l = lines.filter(Boolean); return l.length ? `${s} {\n  ${l.join('\n  ')}\n}\n` : '' }
  const both = [
    // a gradient measured from the inside of the border starts again under it: a thin line at the far edge
    has('fill') && `background: ${fill};\n  background-origin: border-box;`,
    has('line') && `border-color: ${line};`,
    // after the thin line, whose colour is for all four sides
    rule && has('rule', 'tone', 'line') && `border-left: ${rule} solid ${tone ?? 'var(--card-tone)'};`,
  ]
  return [
    put(sel, [...both, has('radius') && `border-radius: ${radius};`]),
    // the same under the pointer, and no second mark on a warning or success card without a heading
    put(`${sel}:is(:hover, :focus-within)`, both),
    put(`${sel}:not(:has(> h2))`, [has('rule') && 'box-shadow: none;']),
  ].join('')
}

/** The addresses in a style sheet: url(…), and every string of an image-set() that is no type(). */
function addresses(css) {
  const URLS = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^'")]*))\s*\)?/gi, out = [...css.matchAll(URLS)].map((m) => (m[1] ?? m[2] ?? m[3]).trim())
  const bare = css.replace(URLS, '').replace(/type\(\s*(?:"[^"]*"|'[^']*')\s*\)/gi, '')
  for (const [, list] of bare.matchAll(/image-set\(((?:"[^"]*"|'[^']*'|[^"')])*)/gi)) for (const m of list.matchAll(/"([^"]*)"|'([^']*)'/g)) out.push(m[1] ?? m[2])
  return out
}

/** What is wrong in the rules of a look's own, looks/<name>.css: a selector without its class (it would change every deck), a
 *  file beside it (the rules are answered from another folder, so it would not be found) and an @import. */
export function ruleFaults(text, cls) {
  const css = text.replace(/\/\*[\s\S]*?\*\//g, ''), out = []
  for (const u of addresses(css)) if (!/^(data:|https?:|\/|#)/.test(u)) out.push(`url(${u}): give an address from public/ (/…) or data:`)
  if (/@import\b/i.test(css)) out.push('@import: write the rules here')
  const starts = new RegExp(`^(html)?\\.${cls.replace(/[^\w-]/g, '\\$&')}(?![\\w-])`), stack = []
  let head = '', quote = '', skip = false
  for (const ch of css) {
    if (skip || ch === '\\') { skip = !skip; head += ch; continue }        // the sign after a backslash
    if (quote) { if (ch === quote) quote = ''; head += ch; continue }
    if (ch === '"' || ch === "'") { quote = ch; head += ch } else if (ch === ';') head = ''
    else if (ch === '}') { stack.pop(); head = '' } else if (ch === '{') {
      const sel = head.trim(); head = ''
      // inside a rule (nesting), a @keyframes or a @font-face there is nothing to check
      if (stack.includes('rule')) stack.push('rule')
      else if (sel.startsWith('@')) stack.push(/^@(media|supports|container|layer|scope|starting-style)\b/i.test(sel) ? 'group' : 'rule')
      else {
        let depth = 0, one = ''
        const parts = []
        for (const c of sel) { if (c === '(' || c === '[') depth++; if (c === ')' || c === ']') depth--; if (c === ',' && !depth) { parts.push(one); one = '' } else one += c }
        for (const s of [...parts, one].map((x) => x.trim())) if (!starts.test(s)) out.push(`"${s}" does not start with .${cls}`)
        stack.push('rule')
      }
    } else head += ch
  }
  if (stack.length) out.push('a { is not closed')
  return out
}

function readLook(name, files, tokens, seen = []) {
  if (seen.includes(name)) throw new Error(`look ${seen[0]}: extends goes round (${[...seen, name].join(' → ')})`)
  const file = files[name]
  if (file && !NAME.test(name)) throw new Error(`${file}: the name of a look is letters, digits, - and _ (it is a class of the page)`)
  if (!file) throw new Error(`no look "${name}": ${Object.keys(files).join(', ') || 'there is none'}`)
  let d
  try { d = JSON.parse(fs.readFileSync(file, 'utf8')) } catch (e) { throw new Error(`${file}: ${e.message}`) }
  const bad = (m) => { throw new Error(`${file}: ${m}`) }
  for (const k of Object.keys(d)) if (!['about', 'extends', 'css', 'faces', 'card', ...PARTS].includes(k)) bad(`unknown key "${k}"`)
  if (d.css !== undefined && !(NAME.test(d.css) && fs.existsSync(path.join(RULES, `${d.css}.css`)))) bad(`css is ${JSON.stringify(d.css)}: there is no such file in ${RULES} (${fs.readdirSync(RULES).filter((f) => f.endsWith('.css')).map((f) => f.slice(0, -4)).join(', ')})`)
  const keys = {
    colours: [...Object.keys(tokens.dark), ...Object.keys(tokens.diagram)], slides: [...Object.keys(tokens.dark), ...SLIDES_ONLY],
    code: Object.keys(tokens.code), workbook: Object.keys(tokens.mkdocs),
  }
  for (const p of PARTS) for (const [k, v] of Object.entries(d[p] ?? {})) {
    if (k === 'c1') bad(`${p}.c1 is always the accent: give "accent"`)
    if (!keys[p].includes(k)) bad(`${p}.${k} is no colour of a look (${keys[p].filter((x) => x !== 'c1').join(', ')})`)
    const line = LINES.includes(k) || (p === 'workbook' && k === 'rule')
    if (!HEX.test(v) && !(line && RGBA.test(v))) bad(`${p}.${k} is ${JSON.stringify(v)}, not #rrggbb${line ? ' or rgba(r, g, b, a)' : ''}`)
  }
  for (const [k, v] of Object.entries(d.faces ?? {})) {
    if (!FACES.includes(k)) bad(`faces.${k} is no face (${FACES.join(', ')})`)
    if (typeof v !== 'string' || !v.trim() || /[;{}<>]/.test(v)) bad(`faces.${k} is ${JSON.stringify(v)}, not a list of font names`)
  }
  for (const [k, v] of Object.entries(d.card ?? {})) {
    if (!CARD[k]) bad(`card.${k} is no part of a card (${Object.keys(CARD).join(', ')})`)
    if (typeof v !== 'string' || !CARD[k][0](v)) bad(`card.${k} is ${JSON.stringify(v)}, not ${CARD[k][1]}`)
  }
  const rules = file.replace(/\.json$/, '.css'), text = fs.existsSync(rules) ? fs.readFileSync(rules, 'utf8') : null
  for (const m of text === null ? [] : ruleFaults(text, `look-${name}`)) throw new Error(`${rules}: ${m}`)
  const lower = (o) => Object.fromEntries(Object.entries(o ?? {}).map(([k, v]) => [k, v.toLowerCase()]))
  const level = { name, file, own: text === null ? null : { file: rules, text }, about: d.about ?? '', css: d.css, card: d.card ?? null, faces: d.faces ?? {}, ...Object.fromEntries(PARTS.map((p) => [p, lower(d[p])])) }
  return [...(d.extends ? readLook(d.extends, files, tokens, [...seen, name]) : []), level]
}

/**
 * A look with every value filled in. Without a name: the base look, tokens.json as it is.
 * { name, css, classes (on <html>: css and a look-<name> for each look with a `card` or rules of its own), rules (the text of those, and the faces), about, file, colours, slides, code, workbook, faces, tokens (tokens.json with the look's colours), base (tokens.json) }
 */
export function loadLook(name, { dirs = [], tokens = readTokens() } = {}) {
  const chain = name ? readLook(name, lookFiles(dirs), tokens) : []
  let colours = { ...tokens.dark, ...tokens.diagram }, slides = { ...tokens.dark }, code = { ...tokens.code }, workbook = { ...tokens.mkdocs }, css = '', faces = {}, card = {}
  const rules = []
  for (const l of chain) {
    const c = { ...l.colours }
    if (c.accent) {
      c.c1 = c.accent
      c['accent-pale'] ??= mix(c.accent, '#ffffff', 0.5)
    }
    const s = { ...l.slides }
    if (s.accent) s.c1 = s.accent
    colours = { ...colours, ...c }
    slides = { ...slides, ...Object.fromEntries(Object.entries(c).filter(([k]) => k in tokens.dark)), ...s }
    code = { ...code, ...l.code }; workbook = { ...workbook, ...l.workbook }
    css = l.css ?? css; faces = { ...faces, ...l.faces }
    if (l.card) {
      card = { ...card, ...l.card }
      if (card.tone && !card.rule) throw new Error(`${l.file}: card.tone is the colour of the line on the left: give its width, "rule", too`)
      rules.push(cardCss(card, `look-${l.name}`, l.card))
    }
    if (l.own) rules.push(l.own.text)
  }
  const series = ['accent', 'c2', 'c3', 'c4', 'c5', 'c6', 'warn', 'ok', 'dim', 'fg']
  for (const [i, a] of series.entries()) for (const b of series.slice(i + 1)) if (colours[a] === colours[b]) throw new Error(`look ${name}: ${a} and ${b} are both ${colours[a]}`)
  const last = chain.at(-1), own = chain.filter((l) => l.own || l.card)
  // the rules of `css` set the faces again, later than tokens.css: the look's stand after them
  if (css && Object.keys(faces).length) rules.unshift(`html.${css} {\n  ${faceVars(faces).join('\n  ')}\n}\n`)
  const dark = Object.fromEntries(Object.keys(tokens.dark).map((k) => [k, colours[k]]))
  return {
    name: name || '', css, classes: [css, ...own.map((l) => `look-${l.name}`)].filter(Boolean), rules: rules.join('\n'), about: last?.about ?? '', file: last?.file ?? path.join(PACKAGE, 'tokens.json'), files: chain.flatMap((l) => (l.own ? [l.file, l.own.file] : [l.file])),
    colours, slides, code, workbook, faces, base: tokens,
    tokens: { ...tokens, dark, code, mkdocs: workbook, diagram: Object.fromEntries(Object.keys(tokens.diagram).map((k) => [k, colours[k]])) },
  }
}

const faceVars = (faces) => Object.entries(faces).map(([k, v]) => `--font-${k}: ${v};`)

/** The custom properties of a look's slides, as `--name: value` lines. */
export function slideVars({ slides, colours, code, faces = {} }) {
  return [
    ...Object.entries(slides).map(([k, v]) => `--${k}: ${v};`),
    `--accent-rgb: ${rgb(slides.accent).join(', ')};`,
    ...faceVars(faces),
    ...Object.entries({ ...code, accent: colours.accent, dim: colours.dim }).map(([k, v]) => `--code-${k}: ${v};`),
  ]
}

/** What a deck loads over styles/tokens.css: nothing for the base look. */
export function lookCss(look) {
  if (!look.name) return ''
  return `${look.css ? `html.${look.css}` : 'html:root'} {\n  ${slideVars(look).join('\n  ')}\n}\n`
}

/** mkdocs/course.css in the look's colours. */
export const workbookCss = (look) => mkdocsCss(look.tokens)

/** The custom properties of the list page: the slides' colours, the backdrop, and --accent-tint, the accent as a share of the
 *  base's in red, green and blue (a 3D scene multiplies its own blues by it: 1 1 1 leaves them as they are). */
export function pageVars(look) {
  const base = rgb(look.base.dark.accent)
  return [
    ...slideVars(look).filter((l) => !/^--(code|c\d|mark)/.test(l)),
    `--accent-tint: ${rgb(look.slides.accent).map((v, i) => +(v / base[i]).toFixed(4)).join(' ')};`,
    '--backdrop: radial-gradient(1100px 700px at 78% -8%, rgba(var(--accent-rgb), 0.07), transparent 62%), radial-gradient(900px 600px at -12% 108%, rgba(var(--accent-rgb), 0.05), transparent 60%), var(--bg);',
  ]
}

/** What a reader should know of a look before using it: contrast of text and accent on each ground, series colours too alike. */
export function report(look) {
  const { colours: c, slides: s, code } = look
  const rows = [
    ['accent on the slide', s.accent, s.bg], ['accent in a figure', c.accent, s.bg], ['text', s.fg, s.bg], ['secondary text', s['fg-2'], s.bg],
    ['labels', s.dim, s.bg], ['accent in the workbook', c.accent, look.workbook.bg], ['function names in code', code.function, s.bg],
  ].map(([what, a, b]) => ({ what, colour: a, ground: b, ratio: contrast(a, b) }))
  const near = []
  const series = { accent: c.accent, c2: c.c2, c3: c.c3, c4: c.c4, c5: c.c5, c6: c.c6 }, ks = Object.keys(series)
  const test = (a, b, x, y, floor) => { const d = distance(x, y); if (d < floor) near.push({ a, b, colours: [x, y], distance: d, floor }) }
  ks.forEach((a, i) => {
    for (const b of ks.slice(i + 1)) test(a, b, series[a], series[b], FLOOR.series)
    for (const b of ['warn', 'ok', 'dim', 'fg']) test(a, b, series[a], c[b], FLOOR[b])
  })
  test('accent', 'code.function', c.accent, code.function, FLOOR.code)
  return { rows, near }
}
/** The least distance of two colours that stand for different things (mpl/palette_check.py); `code`: what the base look has. */
export const FLOOR = { series: 9, warn: 11, ok: 8, dim: 8, fg: 9, code: 8 }

export { contrast, distance, mix, rgb, solid }
export { recolourer, recolourTree, strays } from './recolour.mjs'
// the gate on typed colours; imported when called, as it reads this module
export const paletteLint = async (...a) => (await import('../lint/palette-lint.mjs')).paletteLint(...a)
