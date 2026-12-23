// The LaTeX template, rendered as MyST renders it (nunjucks with its delimiters) and compiled where LuaLaTeX is at hand.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import nunjucks from 'nunjucks'
import { spawnSync } from 'node:child_process'
import { ROOT } from '../gen/index.mjs'

const dir = `${ROOT}/notes/template`
const env = new nunjucks.Environment(new nunjucks.FileSystemLoader(dir), { trimBlocks: true, autoescape: false,
  tags: { blockStart: '[#', blockEnd: '#]', variableStart: '[-', variableEnd: '-]', commentStart: '%#', commentEnd: '#%' } })
const render = (doc, options, CONTENT = 'Text.') => env.render('template.tex', { doc, options, IMPORTS: '', CONTENT })
const BODY = '\\section{One}\nText \\doi{10.1007/978-3_16}.\n\\begin{equation}E=mc^2\\label{a}\\end{equation}\n(\\ref{a})'
const CASES = {
  full: [{ title: 'Kinematics' }, { topic: 'P2', topic_title: 'Kinematics', section: '2.2', status: 'Draft' }],
  signs: [{ title: 'R&D: 50% of #1, a_b' }, { topic: 'P2', topic_title: 'Q&A on 50% of $D_s^+$ and a_b, 5\\% more', status: 'v1_2 & 100%' }],
  bare: [{ title: 'Only a title' }, {}],
}

test('titles: the signs of TeX are written for the author, mathematics stays', () => {
  const t = render(...CASES.signs)
  assert.match(t, /pdftitle=\{R\\&D: 50\\% of \\#1, a\\_b\}/)
  assert.ok(t.includes('Q\\&A on 50\\% of $D_s^+$ and a\\_b, 5\\% more\\par')); assert.ok(t.includes('v1\\_2 \\& 100\\%\\par'))
})
test('without a topic: plain numbers and the title of the page', () => {
  const t = render(...CASES.bare)
  assert.ok(t.includes('\\newcommand{\\topicprefix}{}')); assert.ok(t.includes('\\bfseries Only a title\\par')); assert.doesNotMatch(t, /undefined|\[[-#]/)
  assert.ok(render(...CASES.full).includes('\\newcommand{\\topicprefix}{P2.}'))
})
const has = spawnSync('lualatex', ['--version']).status === 0
for (const [name, c] of Object.entries(CASES)) test(`LuaLaTeX compiles it: ${name}`, { skip: has ? false : 'no LuaLaTeX', timeout: 180000 }, (t) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'style-tex-')); t.after(() => fs.rmSync(d, { recursive: true, force: true }))
  fs.copyFileSync(`${dir}/pstyle.sty`, `${d}/pstyle.sty`); fs.writeFileSync(`${d}/a.tex`, render(...c, BODY))
  const r = spawnSync('lualatex', ['-interaction=nonstopmode', '-halt-on-error', 'a.tex'], { cwd: d, encoding: 'utf8' })
  assert.equal(r.status, 0, r.stdout.slice(-1500))
})
