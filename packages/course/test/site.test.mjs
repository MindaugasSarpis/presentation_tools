import test from 'node:test'; import assert from 'node:assert/strict'; import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'
import { readSite, labels } from '../lib/site.mjs'; import { loadMap } from '../lib/map.mjs'; import { checkDeps } from '../lib/deps.mjs'; import { loadNotation, loadTerms } from '../lib/notation.mjs'; import { fix, cli, variant } from './util.mjs'
import { scratchDir } from '../lib/tmp.mjs'
const S = () => readSite(fix('site')), ctx = (map = fix('map.yaml')) => ({ map: loadMap(map), site: S(), notation: loadNotation(fix('notation.yml')), terms: loadTerms(fix('terms.yml')) })
// the site with one page's data changed
export const siteWith = (page, f) => { const d = scratchDir('site-'); cpSync(fix('site'), d, { recursive: true }); const p = join(d, page), j = JSON.parse(readFileSync(p, 'utf8')); f(j); writeFileSync(p, JSON.stringify(j)); return d }

test('pages know their topic from their folder', () => assert.deepEqual(S().map((p) => [p.location, p.topic]).sort(), [['/G1/triangles.md', 'G1'], ['/G2/circles.md', 'G2'], ['/G3/spheres.md', 'G3'], ['/index.md', null]]))
test('labels: number, address, TeX; a step has none; a reference is not a definition', () => {
  const L = labels(S()); assert.deepEqual(L['eq-G1-pythagoras'], { kind: 'equation', number: 'G1.1', topic: 'G1', page: 'Triangles', url: '/g1/triangles#eq-g1-pythagoras', tex: '\\hyp^2 = a^2 + b^2 .' })
  assert.equal(L['step-G1-half'].number, null); assert.equal(L['step-G1-half'].kind, 'step'); assert.equal(L['fig-G1-triangle'].kind, 'figure'); assert.equal(L['eq-G2-circle'].number, 'G2.1'); assert.equal(Object.keys(L).length, 6)
})
test('a source cited on two pages is no label given twice; a real double is an error', () => {
  const add = (node) => { const site = S(); for (const p of site) p.mdast.children.push(structuredClone(node)); return site }
  assert.equal(Object.keys(labels(add({ type: 'cite', label: 'Lec:2026', identifier: 'lec:2026', enumerator: '1' }))).length, 6)
  assert.throws(() => labels(add({ type: 'math', value: 'x', label: 'eq-G1-x', identifier: 'eq-g1-x', enumerator: 'G1.9' })), /label "eq-G1-x" is there twice/)
})
test('a heading labelled by MyST with its own text is no label; one labelled by the author is', () => {
  const h = (label, implicit) => ({ type: 'heading', depth: 2, label, identifier: label.toLowerCase(), enumerator: '1', ...(implicit ? { implicit } : {}) }), site = S()
  for (const p of site) p.mdast.children.push(h('With numbers', true))
  site[0].mdast.children.push(h('sec-G1-proof'), { type: 'heading', depth: 2, label: 'sec-G1-free', identifier: 'sec-g1-free' })
  assert.deepEqual(Object.keys(labels(site)).filter((k) => !/^(eq|fig|step)-/.test(k)), ['sec-G1-proof', 'sec-G1-free']); assert.equal(labels(site)['sec-G1-free'].number, null)
})
test('a folder that is not a built site is refused', () => assert.throws(() => readSite(fix('inspire')), /no MyST page data/))
test('uses inside the needs of a topic pass, also over two steps', () => assert.deepEqual(checkDeps(ctx()).errors, []))
test('an equation, a term, a figure and a macro of a topic that is not needed fail, with file and line', () => {
  const e = checkDeps(ctx(variant('map.yaml', ['title: "Circles", level: BSc, hours: 3, kind: core, needs: [G1]', 'title: "Circles", level: BSc, hours: 3, kind: core, needs: [N2]']))).errors
  assert.ok(e.includes('/G2/circles.md:6: equation (G1.1) "eq-G1-pythagoras" is of topic G1, which G2 does not need')); assert.ok(e.some((x) => /term "hypotenuse" is of topic G1/.test(x))); assert.ok(e.some((x) => /circles\.md:14: figure G1\.1/.test(x)))
  assert.ok(e.some((x) => x.startsWith('/G3/spheres.md') && /"eq-G1-area"/.test(x)), 'the closure of G3 lost G1 too')
})
test('a macro of a later topic', () => {
  const site = readSite(siteWith('g1.triangles.json', (j) => { const w = (n) => { if (n.label === 'eq-G1-area') n.value += ' \\radius'; (n.children ?? []).forEach(w) }; w(j.mdast) }))
  assert.match(checkDeps({ ...ctx(), site }).errors.join('\n'), /triangles\.md:\d+: symbol \\radius is of topic G2, which G1 does not need/)
})
test('a page of a topic the map does not have', () => assert.match(checkDeps({ ...ctx(variant('map.yaml', ['id: G3,', 'id: G7,'])) }).errors.join('\n'), /G3 is not in the map/))
test('a need no page uses is a warning, only for a topic that has pages', () => {
  const w = checkDeps(ctx()).warnings; assert.deepEqual(w, ['G1 needs N2, but no page of G1 refers to it'])
})
test('command line', () => {
  const a = ['deps', fix('map.yaml'), fix('site'), '--notation', fix('notation.yml'), '--terms', fix('terms.yml')]; const r = cli(...a); assert.equal(r.code, 0, r.err)
  a[1] = variant('map.yaml', ['kind: core, needs: [G1]', 'kind: core, needs: []']); assert.equal(cli(...a).code, 1)
  const l = cli('labels', fix('site')); assert.equal(l.code, 0); assert.equal(JSON.parse(l.out)['eq-G3-sphere'].number, 'G3.1')
})
