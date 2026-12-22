// The generated files against the course's present style sources (test/fixtures/ff2027-<commit>).
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import crypto from 'node:crypto'
import { ROOT } from '../gen/index.mjs'

const dir = fs.readdirSync(`${ROOT}/test/fixtures`).find((d) => d.startsWith('ff2027-'))
const F = (f) => fs.readFileSync(`${ROOT}/test/fixtures/${dir}/${f}`, 'utf8')
const G = (f) => fs.readFileSync(`${ROOT}/${f}`, 'utf8')
const bare = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '')
const vars = (css) => Object.fromEntries([...bare(css).matchAll(/--([\w-]+)\s*:\s*((?:"[^"]*"|[^;"])+);/g)].map((m) => [m[1], m[2].replace(/\s+/g, ' ').trim()]))

test('tokens.css: every variable of the course has the same value', () => {
  const want = vars(F('tokens.css')), got = vars(G('slidev/styles/tokens.css'))
  assert.ok(Object.keys(want).length >= 21, 'the fixture is read')
  for (const [k, v] of Object.entries(want)) assert.equal(got[k], v, `--${k}`)
})

test('figure-look.css: the same rules', () => {
  const norm = (s) => bare(s).replace(/\s+/g, ' ').replace(/\s*([{};:,])\s*/g, '$1').trim()
  assert.equal(norm(G('slidev/figure-look/figure-look.css')), norm(F('figure-look.css')))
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

test('palette.js: the roles and sizes of explain3d', async () => {
  const p = await import('../palette/palette.js'), e = await import(`./fixtures/${dir}/explain3d-palette.js`)
  const s = (v) => v.replace(/\s/g, '')
  for (const k of ['bg', 'fg', 'fg-2', 'dim', 'accent', 'warn', 'ok', 'hair', 'hair-strong']) assert.equal(s(p.DARK[k]), s(e.TOKENS[k]), k)
  for (const k of ['tick', 'name', 'tickLen', 'tickOff', 'nameOff']) assert.equal(p.LOOK[k], e.LOOK[k], k)
})

test('the theme files taken from the course are unchanged', () => {
  const list = F('SHA256SUMS').trim().split('\n').map((l) => l.split(/\s+/))
  assert.ok(list.length > 15)
  for (const [sum, f] of list) assert.equal(crypto.createHash('sha256').update(fs.readFileSync(`${ROOT}/slidev/${f}`)).digest('hex'), sum, f)
})
