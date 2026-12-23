import test from 'node:test'; import assert from 'node:assert/strict'
import { sync, readRefs } from '../lib/inspire.mjs'; import { text } from './util.mjs'
const SEARCH = JSON.parse(text('inspire/search.json')), BIB = text('inspire/1124337.bib')
const net = (search = SEARCH) => { const calls = []; const get = async (u) => { calls.push(u); return u.includes('format=bibtex') ? BIB : JSON.stringify(search) }; return { get, calls } }
const run = (yml, opt = {}, n = net()) => sync(readRefs(yml), { get: n.get, wait: 0, ...opt }).then((r) => ({ ...r, calls: n.calls }))

test('a key, an arXiv number, a DOI: the record under the key asked for', async () => {
  for (const [r, q] of [['- key: ATLAS:2012yve', 'texkeys%3AATLAS%3A2012yve'], ['- arxiv: "1207.7214"', 'arxiv%3A1207.7214'], ['- doi: 10.1016/j.physletb.2012.08.020', 'doi%3A10.1016%2Fj.physletb.2012.08.020']]) {
    const x = await run(r); assert.match(x.bib, /@article\{ATLAS:2012yve,/); assert.ok(x.calls[0].includes(q), x.calls[0]); assert.equal(x.calls.length, 2)
  }
})
test('an old key keeps working and stays the key of the text', async () => assert.match((await run('- key: Aad:2012tfa')).bib, /@article\{Aad:2012tfa,/))
test('a record that did not change is not fetched again', async () => {
  const a = await run('- key: ATLAS:2012yve'); const b = await run('- key: ATLAS:2012yve', { bib: a.bib, stamps: a.stamps }); assert.equal(b.calls.length, 1); assert.equal(b.bib, a.bib); assert.deepEqual(b.changed, [])
  const n = structuredClone(SEARCH); n.hits.hits[0].updated = '2027-01-01T00:00:00+00:00'; const c = await run('- key: ATLAS:2012yve', { bib: a.bib, stamps: a.stamps }, net(n)); assert.equal(c.calls.length, 2); assert.deepEqual(c.changed, [], 'fetched again, but the entry is the same')
  const old = a.bib.replace('volume = "716"', 'volume = "715"'); assert.deepEqual((await run('- key: ATLAS:2012yve', { bib: old, stamps: a.stamps }, net(n))).changed, ['ATLAS:2012yve'])
})
test('a changed field is kept over the record, and written down', async () => { const x = await run('- key: ATLAS:2012yve\n  set: { author: "{ATLAS Collaboration}" }'); assert.match(x.bib, /author = \{\{ATLAS Collaboration\}\}/); assert.doesNotMatch(x.bib, /Aad, Georges/); const y = await run('- key: ATLAS:2012yve', { bib: x.bib, stamps: x.stamps }); assert.match(y.bib, /Aad, Georges/, 'removing the change brings the record back') })
test('a hand-written entry passes through', async () => { const x = await run('- bibtex: |\n    @misc{Lec, title = "Lecture notes"}'); assert.match(x.bib, /@misc\{Lec,/); assert.equal(x.calls.length, 0) })
test('no record and two records are errors that name the reference', async () => {
  await assert.rejects(run('- key: No:2000x', {}, net({ hits: { hits: [], total: 0 } })), /No:2000x: INSPIRE has no such record/)
  const two = structuredClone(SEARCH); two.hits.hits.push(two.hits.hits[0]); two.hits.total = 2; await assert.rejects(run('- arxiv: "1207.7214"', {}, net(two)), /2 records/)
})
test('a line without a known kind of reference, one reference twice', async () => { assert.throws(() => readRefs('- isbn: 1'), /reference 1: one of key, arxiv, doi, bibtex/); await assert.rejects(run('- key: ATLAS:2012yve\n- arxiv: "1207.7214"'), /ATLAS:2012yve is listed twice/) })
