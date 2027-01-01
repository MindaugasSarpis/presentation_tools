import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { files, ROOT } from '../gen/index.mjs'

const tokens = JSON.parse(fs.readFileSync(`${ROOT}/tokens.json`, 'utf8'))

test('every generated file in the package is the one tokens.json gives', () => {
  const out = files(tokens)
  assert.deepEqual(Object.keys(out).sort(), [
    'look/colours.js', 'mkdocs/course.css', 'mpl/lecture.mplstyle', 'mpl/notes.mplstyle', 'mpl/pstyle.py', 'mpl/slide.mplstyle',
    'notes/notes.css', 'notes/template/pstyle.sty', 'palette/palette.js',
    'slidev/figure-look/figure-look.css', 'slidev/styles/tokens.css'])
  for (const [f, text] of Object.entries(out))
    assert.equal(fs.readFileSync(`${ROOT}/${f}`, 'utf8'), text, `${f} differs: run "presentation-style build" and read the diff`)
})

test('a changed colour reaches every output that uses it', () => {
  const t = structuredClone(tokens); t.dark.c2 = '#123456'; t.light.c2 = '#654321'
  const out = files(t)
  for (const f of ['slidev/styles/tokens.css', 'mpl/slide.mplstyle', 'mpl/pstyle.py', 'palette/palette.js']) assert.match(out[f], /123456/, f)
  for (const f of ['notes/template/pstyle.sty', 'mpl/notes.mplstyle', 'mpl/pstyle.py', 'palette/palette.js']) assert.match(out[f], /654321/, f)
})

test('no output holds an undefined value', () => {
  for (const [f, text] of Object.entries(files(tokens))) assert.doesNotMatch(text, /undefined|NaN|\[object/, f)
})

test('a missing token stops the build and is named', () => {
  const leaves = (o, at = []) => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? leaves(v, [...at, k]) : [[...at, k]]))
  const all = leaves(tokens); assert.ok(all.length > 80)
  for (const at of all) {
    const t = structuredClone(tokens); delete at.slice(0, -1).reduce((o, k) => o[k], t)[at.at(-1)]
    assert.throws(() => files(t), (e) => e.message.includes(at.join('.')), at.join('.'))
  }
})

test('text colours have a contrast of at least 4.5 on their ground', () => {
  const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0)
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
  for (const mode of ['dark', 'light']) for (const [k, v] of Object.entries(tokens[mode]))
    if (v.startsWith('#') && k !== 'bg') assert.ok(ratio(v, tokens[mode].bg) >= 4.5, `${mode}.${k} ${v}: ${ratio(v, tokens[mode].bg).toFixed(2)}`)
  assert.ok(ratio(tokens.notes.print.link, '#ffffff') >= 4.5)
})

test('a colour the generators cannot cut apart, and a token nobody uses, stop the build', () => {
  for (const [at, v] of [['dark.c1', '#fff'], ['light.warn', '#b85e1380'], ['dark.accent', 'red'], ['dark.hair', '#8b97a6'], ['figure.text', null], ['dark.c7', '#123456']]) {
    const t = structuredClone(tokens), [a, b] = at.split('.'); t[a][b] = v
    assert.throws(() => files(t), (e) => e.message.includes(at), `${at} ${v}`)
  }
})

test('every Matplotlib style sets the same keys', () => {
  const out = files(tokens), keys = (n) => out[`mpl/${n}.mplstyle`].split('\n').filter((l) => /^[\w.]+:/.test(l)).map((l) => l.split(':')[0]).sort()
  assert.ok(keys('lecture').length > 60)
  assert.deepEqual(keys('notes'), keys('lecture')); assert.deepEqual(keys('slide'), keys('lecture'))
})

test('series colours on a light ground: c4 to c6 stand apart from the others, also without red or green cones', () => {
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4), rgb = (h) => [1, 3, 5].map((i) => lin(parseInt(h.slice(i, i + 2), 16) / 255))
  const SEE = { normal: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], // Machado et al. 2009, complete loss of one kind of cone
    protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]], deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]] }
  const mul = (m, v) => m.map((r) => Math.max(0, Math.min(1, r[0] * v[0] + r[1] * v[1] + r[2] * v[2])))
  const oklab = (v) => { const [l, m, s] = [[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]].map((r) => Math.cbrt(r[0] * v[0] + r[1] * v[1] + r[2] * v[2]))
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s] }
  const apart = (a, b, see) => { const [x, y] = [a, b].map((h) => oklab(mul(SEE[see], rgb(h)))); return 100 * Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) }
  const L = tokens.light
  for (const [a, b] of ['c4', 'c5', 'c6'].flatMap((a) => ['c1', 'c2', 'c3', 'c4', 'c5'].filter((b) => b < a).map((b) => [a, b])))
    for (const see of Object.keys(SEE)) { const d = apart(L[a], L[b], see); assert.ok(d >= (see === 'normal' ? 16 : 10), `${a} and ${b}, ${see}: ${d.toFixed(1)}`) }
  assert.ok(apart(L.c1, L.c5, 'normal') >= 20, 'c5 does not look like c1')
})
