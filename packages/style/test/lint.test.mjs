import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { lint } from '../lint/style-lint.mjs'
import { ROOT } from '../gen/index.mjs'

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
  assert.deepEqual(rules('const C = 0xff0000, id = "#eq-1"', 'a.js'), ['colour'])
  assert.deepEqual(rules('ax.plot(x, y, color="#ff0000")', 'a.py'), ['colour'])
  assert.deepEqual(rules('.a{fill:rgb(255, 0, 0)}', 'a.css'), ['colour'])
})
test('a line marked style-lint-ignore passes', () => {
  assert.deepEqual(rules('a { color: #ff0000 } /* style-lint-ignore: the lamp is red */', 'a.css'), [])
})
test('the command prints file:line rule message and exits with 1', () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lint-')), 'a.md')
  fs.writeFileSync(f, 'We simply add.\n')
  const r = spawnSync('node', [`${ROOT}/bin/style.mjs`, 'lint', f], { encoding: 'utf8' })
  assert.equal(r.status, 1); assert.match(r.stdout, new RegExp(`${f}:1 word `))
  fs.writeFileSync(f, 'We add.\n')
  assert.equal(spawnSync('node', [`${ROOT}/bin/style.mjs`, 'lint', f]).status, 0)
  assert.equal(spawnSync('node', [`${ROOT}/bin/style.mjs`, 'lint', `${f}.missing`]).status, 2)
  assert.equal(spawnSync('node', [`${ROOT}/bin/style.mjs`, 'lint']).status, 2)
})
