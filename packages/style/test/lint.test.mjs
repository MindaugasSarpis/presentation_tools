import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { lint } from '../lint/style-lint.mjs'
import { ROOT } from '../gen/index.mjs'
import { scratchDir } from './tmp.mjs'

const rules = (text, file = 'a.md') => lint(text, file).map((f) => f.rule)

test('five faults give five findings, with their lines', () => {
  const text = '# Energy\n\n<b style="color: #ff0000">loss</b>\n\nThe charge is -16.3 units.\n\nA mass of 5MeV.\n\nWe simply add them.\n\nDone 🎉\n'
  assert.deepEqual(lint(text, 'a.md').map((f) => [f.line, f.rule]), [[3, 'colour'], [5, 'minus'], [7, 'unit'], [9, 'word'], [11, 'emoji']])
})
test('a clean file gives none', () => {
  assert.deepEqual(lint('# Energy loss\n\nThe charge is −16.3 units and the mass 5 MeV, see `x = -16.3`, 2026-12-23 and pages 3-4.\n\n$$ a = -16.3\\,\\text{MeV} $$\n\nFor $x=-2$ the colour is var(--accent).\n', 'a.md'), [])
})
test('code, mathematics, comments, links and front matter are not prose', () => {
  assert.deepEqual(rules('---\ntitle: a\nshift: -3\n---\n\n```python\nx = -3; y = "5MeV"\n```\n\n~~~\nsimply\n~~~\n\n$$\n-3\n$$\n\n```{math}\n:label: x\n-3\n```\n\n<!-- simply -->\n\n[text](https://example.org/a/-3/5MeV)\n'), [])
})
test('the text inside a note or a figure directive is prose', () => {
  assert.deepEqual(rules('```{note}\nWe simply add.\n```\n\n:::{figure} a.svg\nThe value -3 is low.\n:::\n'), ['word', 'minus'])
})
test('a token colour passes in any case, a colour in a stylesheet or a script is checked', () => {
  assert.deepEqual(rules('a { color: #7DD3FC; border-color: #0b5c8a }', 'a.css'), [])
  assert.deepEqual(rules('a { color: #7dd3fd }', 'a.css'), ['colour'])
  assert.deepEqual(rules('const colour = 0xff0000, id = "#eq-1"', 'a.js'), ['colour'])
  assert.deepEqual(rules('ax.plot(x, y, color="#ff0000")', 'a.py'), ['colour'])
  assert.deepEqual(rules('.a{fill:rgb(255, 0, 0)}', 'a.css'), ['colour'])
})
test('a numeq block is mathematics, and the key of a citation is no number with a unit', () => {
  assert.deepEqual(lint('```{numeq} g\n:label: eq-a\n10^{-31}\\,\\text{kg} -3 x\n```\n\nSee [@Chamberlain:1955ns; @Aaij:2013fb] and @Aaij:2015mm.\n', 'a.md'), [])
  assert.deepEqual(lint('A pulse of 1955ns by @someone.\n', 'a.md').map((f) => f.rule), ['unit'])
})
test('a line marked style-lint-ignore passes', () => {
  assert.deepEqual(rules('a { color: #ff0000 } /* style-lint-ignore: the lamp is red */', 'a.css'), [])
})
test('the command prints file:line rule message and exits with 1', () => {
  const f = path.join(scratchDir('lint-'), 'a.md')
  fs.writeFileSync(f, 'We simply add.\n')
  const r = spawnSync('node', [`${ROOT}/bin/style.mjs`, 'lint', f], { encoding: 'utf8' })
  assert.equal(r.status, 1); assert.match(r.stdout, new RegExp(`${f}:1 word `))
  fs.writeFileSync(f, 'We add.\n')
  assert.equal(spawnSync('node', [`${ROOT}/bin/style.mjs`, 'lint', f]).status, 0)
  assert.equal(spawnSync('node', [`${ROOT}/bin/style.mjs`, 'lint', `${f}.missing`]).status, 2)
  assert.equal(spawnSync('node', [`${ROOT}/bin/style.mjs`, 'lint']).status, 2)
})

const none = (name, ...texts) => test(name, () => { for (const t of texts) assert.deepEqual(lint(t, 'a.md'), [], JSON.stringify(t)) })
const one = (name, rule, ...texts) => test(name, () => { for (const t of texts) assert.deepEqual(rules(t), [rule], JSON.stringify(t)) })

none('a code span of one letter does not turn the code after it into prose', 'The mark `T` and `x = -3` here.', '``a ` -3``')
one('... nor hide the text after it', 'word', 'The column `M` is a mass.\n\nWe simply add.\n\nThe column `PT` is.', 'A stray ` here.\n\nWe simply add `x`.')
test('Windows line endings and a byte-order mark', () => assert.deepEqual(lint('\uFEFF---\r\nshift: -3\r\n---\r\n\r\n```python\r\nx = -3\r\n```\r\n\r\nWe simply add.\r\n', 'a.md').map((f) => [f.line, f.rule]), [[9, 'word']]))
none('mathematics over a line break, and without dollars', 'So $x =\n -3$ holds.', '\\begin{align}\nx &= -3\n\\end{align}', 'the $n$-3 term')
none('MyST comments, block breaks, options of a directive', '% simply -3', '+++ {"a": -3}', '```{figure} a.svg\n---\nshift: -3\n---\nText.\n```')
none('front matter of a later slide, style and script blocks, tags', 'Text\n\n---\nlayout: cover\ndragPos:\n  a: -10,-20\n---\n\n# A', '<style>\n.a { margin-top: -3px }\n</style>', '<script setup>\nconst a = -3\n</script>', '<code>-1</code>', '<a @click="() => go( -1)" b="x -3">text</a>', '<div v-if="$clicks > 3" style="margin: -3px">text</div>')
one('two rules with text between them hide nothing', 'word', 'Text\n\n---\n\nWe simply add.\n\n---\n\nText')
one('"<" in the text hides nothing', 'minus', 'The value p < 5 holds.\n\nWe add -3.\n\n> A quote.')
none('an id, an issue, a selector, a mask is no colour', 'discussion #3674 and #123, [](#add), [](#decade)')
test('... in code neither', () => { for (const [t, f] of [['a { mask: url(#fade) }', 'a.css'], ['#fade { top: 0 }', 'a.css'], ['q.querySelector("#face")', 'a.js'], ['this.#add()', 'a.js'], ['# see #bad idea', 'a.py'], ['x & 0x00ffff', 'a.js'], ['rgb( )', 'a.css'], ['<a href="#facade">', 'a.vue']]) assert.deepEqual(rules(t, f), [], t) })
test('a short colour and one with a variable alpha are seen', () => { for (const t of ['a { color: #f00 }', 'a { --x: #f00 }', 'a { border: 1px solid #f00 }', 'a { fill: rgba(255, 0, 0, var(--a)) }']) assert.deepEqual(rules(t, 'a.css'), ['colour'], t) })
none('a panel, a screen, a range, an isobar, a term', 'Fig. 3A, the 3J symbol, a 4K screen', '5%-10%, 20°-30°, 10²-10³, Δ-1232, 2016-2018', 'a simply connected space', 'the notes of course P2')
one('units before a hyphen, a field in tesla', 'unit', 'a 5MeV-wide window', 'a field of 1.5T')
one('captions, titles and plain ::: blocks are prose', 'word', '```{figure} a-3.svg\n:name: x-3\n:caption: We simply add.\n```', '```{note} We simply add\nText.\n```', '::: note\nWe simply add.\n:::')
one('code fenced on one line does not hide the rest', 'word', '```x = 3```\n\nWe simply add.')
test('many "<" take no more than linear time', () => { const t = 'if a < b and c <d then\n'.repeat(20000), at = performance.now(); lint(t, 'a.md'); assert.ok(performance.now() - at < 2000) })
test('a folder is named, not a stack trace', () => { const r = spawnSync('node', [`${ROOT}/bin/style.mjs`, 'lint', ROOT], { encoding: 'utf8' }); assert.equal(r.status, 2); assert.doesNotMatch(r.stderr, /at .*node:/) })
