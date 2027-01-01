// The package against the data analysis course's own style files (test/fixtures/blocks2027-<commit>): what the package
// generates has the course's values, and what it carries is the course's file.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import crypto from 'node:crypto'
import { ROOT } from '../gen/index.mjs'
import { loadLook } from '../look/index.mjs'

const dir = fs.readdirSync(`${ROOT}/test/fixtures`).find((d) => d.startsWith('blocks2027-'))
const F = (f) => fs.readFileSync(`${ROOT}/test/fixtures/${dir}/${f}`, 'utf8')
const G = (f) => fs.readFileSync(`${ROOT}/${f}`, 'utf8')
const bare = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '')
const vars = (css) => Object.fromEntries([...bare(css).matchAll(/--([\w-]+)\s*:\s*((?:"[^"]*"|[^;"])+);/g)].map((m) => [m[1], m[2].replace(/\s+/g, ' ').trim()]))
const norm = (s) => bare(s).replace(/\s+/g, ' ').replace(/\s*([{};:,()])\s*/g, '$1').trim()

test('tokens.css: every variable of the course has the same value', () => {
  const want = vars(F('tokens.css')), mine = vars(G('slidev/styles/tokens.css'))
  const got = Object.fromEntries(Object.entries(mine).map(([k, v]) => [k, v.replaceAll('var(--accent-rgb)', mine['accent-rgb'])]))
  assert.ok(Object.keys(want).length >= 22, 'the fixture is read')
  for (const [k, v] of Object.entries(want)) assert.equal(got[k], v, `--${k}`)
})

test('figure-look.css: the same rules', () => {
  assert.equal(norm(G('slidev/figure-look/figure-look.css')), norm(F('figure-look.css')))
})

test('mkdocs/course.css: the rules of the workbook\'s stylesheet, value for value', () => {
  assert.equal(norm(G('mkdocs/course.css')), norm(F('course.css')))
})

test('lecture.mplstyle: the values of the course\'s style.py', () => {
  const py = F('style.py'), body = py.slice(py.indexOf('mpl.rcParams.update({'), py.indexOf('edition(year)', py.indexOf('mpl.rcParams.update({')))
  const tok = vars(F('tokens.css'))
  const over = (rgba) => { const [r, g, b, a] = rgba.match(/[\d.]+/g).map(Number), bg = [1, 3, 5].map((i) => parseInt(tok.bg.slice(i, i + 2), 16)); return '#' + [r, g, b].map((c, i) => Math.round(a * c + (1 - a) * bg[i]).toString(16).padStart(2, '0')).join('') }
  const known = { FG: tok.fg, GRID: over(tok['hair-strong']), TICK_PT: '11', True: 'True', False: 'False' }
  const want = {}
  for (const m of body.replace(/^\s*#.*$/gm, '').replace(/\s#\s.*$/gm, '').matchAll(/"([\w.]+)":\s*("[^"]*"|[\w.]+)/g)) want[m[1]] = m[2].startsWith('"') ? m[2].slice(1, -1) : known[m[2]] ?? m[2]
  for (const k of ['axes.prop_cycle', 'svg.hashsalt']) delete want[k] // the cycle is compared below; the salt only names elements
  assert.ok(Object.keys(want).length > 45, `read ${Object.keys(want).length} values`)
  const got = Object.fromEntries(G('mpl/lecture.mplstyle').split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.split(/:\s+/)))
  const n = (v) => (v === undefined ? v : /^[0-9a-f]{6}$/.test(v) ? `#${v}` : Number.isFinite(+v) ? String(+v) : v)
  for (const [k, v] of Object.entries(want)) assert.equal(n(got[k]), n(v), k)
  assert.equal(got['font.family'], 'STIXGeneral')
  assert.equal(got['axes.prop_cycle'], `cycler('color', [${[1, 2, 3, 4, 5, 6].map((i) => `'${tok[`c${i}`].slice(1)}'`).join(', ')}])`)
})

test('mpl/style.py is the course\'s style.py: only where it reads and writes differs', () => {
  // Top-level blocks (a def, a class, an assignment with what follows it up to the next one), by their first line.
  const blocks = (py) => {
    const out = new Map(); let key = null
    for (const line of py.split('\n')) {
      if (/^(def |class |[A-Z_][A-Z0-9_, ]* = |if |_\w+ = )/.test(line)) { key = line.replace(/\s+#.*$/, ''); out.set(key, []) }
      if (key) out.get(key).push(line)
    }
    return new Map([...out].map(([k, v]) => [k, v.join('\n').trimEnd()]))
  }
  const course = F('style.py').replace('tokens.css: --c1 is the course cyan, the value of --accent', 'tokens.json: c1 is the course cyan, the value of accent')
    .replace('tokens.css: a series colour repeats another', 'tokens.json: a series colour repeats another')
    .replaceAll('"cern-course-fonts"', '"presentation-style-fonts"')   // the cache folder of the completed fonts
    .replace('        "svg.hashsalt"', '        "pdf.fonttype": 42,    # print: TrueType, so the text of a PDF can be selected\n        "svg.hashsalt"')
    .replace('# deterministic element ids across runs', '# deterministic element ids across runs (the course\'s SVGs keep their ids)')
  const want = blocks(course), got = blocks(G('mpl/style.py'))
  const changed = ['ROOT = ', 'OUT = ', 'FONTS = ', 'TOKENS_FILE = ', 'SIZES_FILE = ', 'LEGACY_TITLES_FILE = ', 'def _tokens(', 'def save(', 'MARK = ']   // save(): the PDFs of --medium print (mpl.test.mjs)
  let same = 0
  for (const [k, v] of want) {
    if (changed.some((c) => k.startsWith(c))) continue
    assert.equal(got.get(k), v, k); same++
  }
  assert.ok(same > 50, `${same} blocks compared`)
})

test('palette.js: the roles and sizes of explain3d', async () => {
  const p = await import('../palette/palette.js'), e = await import(`./fixtures/${dir}/explain3d-palette.js`)
  const s = (v) => v.replace(/\s/g, '')
  for (const k of ['bg', 'fg', 'fg-2', 'dim', 'accent', 'warn', 'ok', 'hair', 'hair-strong']) assert.equal(s(p.DARK[k]), s(e.TOKENS[k]), k)
  for (const k of ['tick', 'name', 'tickLen', 'tickOff', 'nameOff']) assert.equal(p.LOOK[k], e.LOOK[k], k)
})

test('the files taken from the course are unchanged (SHA256SUMS: hash, path in the package, path in the course)', () => {
  const list = F('SHA256SUMS').trim().split('\n').map((l) => l.split(/\s+/))
  assert.ok(list.length >= 44)
  // the look's colours are in looks/course-2027.json: put back where the course's file has them
  const { slides } = loadLook('course-2027')
  const typed = (s) => s.replaceAll('rgba(var(--accent-rgb), ', 'rgba(125, 211, 252, ')
  const asInCourse = {
    'slidev/styles/layouts.css': typed, 'slidev/styles/monaco.css': typed,
    'slidev/styles/custom-slides.css': (s) => s.replace('.rendered-md a {\n  color: var(--accent);', '.rendered-md a {\n  color: #7dd3fc;'),
    'slidev/looks/course-2027.css': (s) => s
    .replace('  /* the colours: looks/course-2027.json, or a look that extends it */\n', ['bg', 'fg', 'fg-2', 'dim', 'accent', 'hair', 'hair-strong', 'panel', 'surface', 'surface-2', 'ink'].map((k) => `  --${k}: ${slides[k]};\n`).join(''))
    .replace('background: var(--page)', `background: ${slides.page}`).replace('background: var(--code)', `background: ${slides.code}`)
    .replace('Text is 18:1 on its ground, secondary', `Text is ${slides.fg} on ${slides.bg} (18:1), secondary`) }
  for (const [sum, f] of list) {
    const bytes = fs.readFileSync(`${ROOT}/${f}`)
    assert.equal(crypto.createHash('sha256').update(asInCourse[f]?.(bytes.toString('utf8')) ?? bytes).digest('hex'), sum, f)
  }
})

test('layouts: the course\'s section, and its 2027 cover, in the package', () => {
  // section.vue: the course's file; the look, not `courseWeek`, chooses the 2027 form
  const section = F('section.vue')
    .replace('// A 2027 deck (`courseWeek` in its headmatter): the section slide', '// In the rules course-2027 (the deck\'s look; `courseWeek` is the lecture\'s number): the section slide')
    .replace('const is2027 = computed(() => $slidev?.configs?.courseWeek != null)', "const is2027 = computed(() => lookRules === 'course-2027')")
    .replace("import { useSlideContext } from '@slidev/client'\n", "import { useSlideContext } from '@slidev/client'\nimport { css as lookRules } from '../../look/colours.js'\n")
  assert.equal(G('slidev/layouts/section.vue'), section)
  // cover.vue: the style of the 2027 cover as it is, and the same markup, its data read from the headmatter
  const cover = F('cover.vue'), mine = G('slidev/layouts/cover.vue')
  const style = cover.slice(cover.indexOf('<style>\n/* The cover of a 2027 deck.'))
  assert.ok(mine.endsWith(style))
  const tags = (s) => [...s.slice(s.indexOf('class="slidev-layout cover cover-2027"'), s.indexOf('class="slidev-layout cover cover-root"')).matchAll(/(?<!:)class="([^"]+)"/g)].map((m) => m[1])
  assert.deepEqual(tags(mine), tags(cover))
})

test('every rule of a look starts with the class of its name', () => {
  for (const f of fs.readdirSync(`${ROOT}/slidev/looks`).filter((x) => x.endsWith('.css'))) {
    const name = f.slice(0, -4), css = bare(G(`slidev/looks/${f}`))
    const split = (sel) => { const out = ['']; let depth = 0; for (const ch of sel) { if (ch === '(') depth++; if (ch === ')') depth--; if (ch === ',' && !depth) out.push(''); else out[out.length - 1] += ch } return out }
    const selectors = [...css.replace(/@media[^{]*\{/g, '').matchAll(/([^{}]+)\{[^{}]*\}/g)].flatMap((m) => split(m[1])).map((s) => s.trim()).filter(Boolean)
    assert.ok(selectors.length > 100, `${f}: ${selectors.length} selectors`)
    for (const s of selectors) assert.match(s, new RegExp(`^(html)?\\.${name}(\\b|$)`), `${f}: ${s}`)
  }
})
