import test from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'
import { readSite, labels } from '../lib/site.mjs'; import { checkNumbers, checkPdf, checkSlides, freezeRefs } from '../lib/equations.mjs'; import { fix, cli } from './util.mjs'
import { scratchDir } from '../lib/tmp.mjs'
const L = labels(readSite(fix('site'))), lab = (id, n) => `\\newlabel{${id}}{{${n}}{1}{Triangles}{equation.1}{}}`, AUX = [lab('eq-G1-pythagoras', 'G1.1'), lab('eq-G1-area', 'G1.3'), lab('fig-G1-triangle', 'G1.1'), lab('sec-x', '1')].join('\n')

test('web and PDF agree', () => assert.deepEqual(checkPdf(L, AUX, 'G1'), { n: 3, errors: [] }))
test('another number, a label the PDF lacks, a label the web lacks', () => {
  assert.match(checkPdf(L, AUX.replace('{G1.3}', '{G1.2}'), 'G1').errors.join(), /eq-G1-area: PDF G1\.2, web G1\.3/)
  assert.match(checkPdf(L, AUX.split('\n').slice(1).join('\n'), 'G1').errors.join(), /eq-G1-pythagoras \(G1\.1\) is not in the PDF/)
  assert.match(checkPdf(L, AUX + '\n' + lab('eq-G1-new', 'G1.9'), 'G1').errors.join(), /eq-G1-new: PDF G1\.9, not on the web/)
})
test('numbers carry the topic and no number is given twice to one kind', () => {
  assert.deepEqual(checkNumbers(L), []); assert.match(checkNumbers({ ...L, 'eq-G1-x': { ...L['eq-G1-area'], number: 'G2.7' } }).join(), /eq-G1-x has the number G2\.7 on a page of G1/)
  assert.match(checkNumbers({ ...L, 'eq-G1-x': { ...L['eq-G1-area'] } }).join(), /eq-G1-area and eq-G1-x are both equation G1\.3/)
})
test('slides: ids and typed numbers', () => {
  assert.deepEqual(checkSlides('<NoteEq id="eq-G1-area" />\nfrom (G1.1) and (G2.1)\n<NoteFig id="fig-G1-triangle" />', L), { n: 2, errors: [] })
  const e = checkSlides('ok\n<NoteEq size="lg" id="eq-G1-gone" />\nsee (G1.8)\n<NoteEq id="fig-G1-triangle" />', L).errors
  assert.match(e[0], /^2: no equation "eq-G1-gone" in the notes/); assert.match(e[1], /^3: \(G1\.8\) is not an equation of the notes/); assert.match(e[2], /^4: "fig-G1-triangle" is a figure/)
})
test('a number in a code block or a comment is not a reference', () => assert.deepEqual(checkSlides('```\n(G1.8)\n```\n<!-- (G1.8) -->', L).errors, []))
test('PDF of one topic: a reference to another becomes its number with a link', () => {
  const t = 'by (\\ref{eq-G1-pythagoras}) and (\\ref{eq-G2-circle}), Figure~\\ref{fig-G1-triangle}'
  const r = freezeRefs(t, { labels: L, own: new Set(['eq-G2-circle']), site: 'https://example.org/notes/' })
  assert.equal(r.tex, 'by \\href{https://example.org/notes/g1/triangles\\#eq-g1-pythagoras}{(G1.1)} and (\\ref{eq-G2-circle}), Figure~\\href{https://example.org/notes/g1/triangles\\#fig-g1-triangle}{G1.1}'); assert.equal(r.frozen, 2)
  assert.equal(freezeRefs(t, { labels: L, own: new Set() }).tex, 'by (G1.1) and (G2.1), Figure~G1.1')
  assert.deepEqual(freezeRefs('\\ref{eq-Z}', { labels: L, own: new Set() }).missing, ['eq-Z'])
})
test('command line', () => {
  const d = scratchDir('eq-'); writeFileSync(join(d, 'l.json'), JSON.stringify(L)); writeFileSync(join(d, 'a.aux'), AUX); writeFileSync(join(d, 's.md'), '(G1.8)'); writeFileSync(join(d, 'a.tex'), '\\label{eq-G2-circle} (\\ref{eq-G1-area})')
  assert.equal(cli('equations', 'pdf', join(d, 'a.aux'), '--labels', join(d, 'l.json'), '--topic', 'G1').code, 0)
  const s = cli('equations', 'slides', join(d, 's.md'), '--labels', join(d, 'l.json')); assert.equal(s.code, 1); assert.match(s.err, /s\.md:1: \(G1\.8\)/)
  assert.equal(cli('equations', 'freeze', d, '--labels', join(d, 'l.json')).code, 0)
})
