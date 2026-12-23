import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { files, ROOT } from '../gen/index.mjs'

const tokens = JSON.parse(fs.readFileSync(`${ROOT}/tokens.json`, 'utf8'))

test('every generated file in the package is the one tokens.json gives', () => {
  const out = files(tokens)
  assert.deepEqual(Object.keys(out).sort(), [
    'mpl/lecture.mplstyle', 'mpl/notes.mplstyle', 'mpl/pstyle.py', 'mpl/slide.mplstyle',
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
