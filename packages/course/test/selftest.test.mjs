import test from 'node:test'; import assert from 'node:assert/strict'; import { parse } from 'yaml'
import { checkSelftest, compile, grade, entryCheck } from '../lib/selftest.mjs'; import { loadMap } from '../lib/map.mjs'; import { labels, readSite } from '../lib/site.mjs'; import { fix, text, cli, variant } from './util.mjs'
const Q = () => parse(text('selftest.yml')), L = labels(readSite(fix('site'))), bad = (f) => { const q = Q(); f(q); return checkSelftest(q, { labels: L }).join('\n') }

test('a clean self-test', () => assert.deepEqual(checkSelftest(Q(), { labels: L }), []))
test('faults of a question', () => {
  assert.match(bad((q) => { delete q.questions[0].options[0].right }), /q-sides: 0 right options, one is needed/); assert.match(bad((q) => { q.questions[0].options[1].right = true }), /q-sides: 2 right options/)
  assert.match(bad((q) => { delete q.questions[0].options[1].why }), /q-sides: option 2 does not say why it is wrong/); assert.match(bad((q) => { q.questions[1].id = 'q-sides' }), /q-sides is there twice/)
  assert.match(bad((q) => { delete q.questions[1].answer.tolerance }), /q-area: no tolerance/); assert.match(bad((q) => { q.questions[0].section = 'eq-G1-gone' }), /q-sides: section "eq-G1-gone" is not in the notes/)
  assert.match(bad((q) => { q.questions[0].ask = 'What is $\\frac{1$?' }), /q-sides: formula does not compile/); assert.match(bad((q) => { q.questions[1].options = q.questions[0].options }), /q-area: options or an answer, not both/)
})
test('compiled: formulas as MathML, text escaped, a link to the section', () => {
  const q = Q(); q.questions[1].ask = 'Is 2 < 3 & <b>bold</b>?'; const c = compile(q, { labels: L }); assert.match(c.questions[0].ask, /<math/); assert.doesNotMatch(c.questions[0].ask, /\$/); assert.equal(c.questions[1].ask, 'Is 2 &lt; 3 &amp; &lt;b&gt;bold&lt;/b&gt;?'); assert.deepEqual(c.questions[0].see, { url: '/g1/triangles#eq-g1-pythagoras', text: '(G1.1)' })
})
test('macros of the registry work in a question', () => { const q = Q(); q.questions[0].ask = 'Find $\\hyp$'; assert.match(compile(q, { labels: L, macros: { '\\hyp': 'c' } }).questions[0].ask, /<mi mathvariant="normal" class="letter">c<\/mi>/) })
test('a number is right within its tolerance, with comma or point', () => {
  const q = Q().questions[1]; for (const [v, ok] of [['6', true], ['6.009', true], ['6,0', true], ['6.02', false], ['-6', false], ['6e0', true], ['', null], ['six', null]]) assert.equal(grade(q, v), ok, v)
  assert.equal(grade({ answer: { value: 5279.7, tolerance: 0.1 } }, '5 279.7'), true)
})
test('the entry check of a topic: questions of the topics it needs, in turn, the same each time', () => {
  const t = { N2: { topic: 'N2', questions: [1, 2, 3].map((i) => ({ id: `n${i}` })) }, G1: { topic: 'G1', questions: [1, 2, 3].map((i) => ({ id: `g${i}` })) } }, map = loadMap(fix('map.yaml')); map.topics.get('G2').needs = ['G1', 'N2', 'N1']
  const e = entryCheck(map, 'G2', t, 4); assert.deepEqual(e.questions.map((q) => q.id), ['G1:g1', 'N2:n1', 'G1:g2', 'N2:n2']); assert.deepEqual(e.without, ['N1']); assert.equal(e.questions[0].topic, 'G1')
})
test('command line', () => { assert.equal(cli('selftest', 'check', fix('selftest.yml'), '--site', fix('site')).code, 0); assert.equal(cli('selftest', 'check', variant('selftest.yml', ['right: true', 'right: false'])).code, 1); assert.match(cli('selftest', 'build', fix('selftest.yml'), '--site', fix('site')).out, /"questions"/) })
