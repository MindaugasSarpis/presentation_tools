import test from 'node:test'; import assert from 'node:assert/strict'
import { loadMap, checkMap, closure, route, graph } from '../lib/map.mjs'; import { fix, cli, variant } from './util.mjs'
const M = () => loadMap(fix('map.yaml'))

test('a clean map: totals, no errors', () => {
  const r = checkMap(M()); assert.deepEqual(r.errors, []); assert.equal(r.totals.topics, 6); assert.equal(r.totals.needs, 6); assert.equal(r.totals.hours, 15); assert.equal(r.totals.chain, 5)
})
test('a cycle is named along its path', () => {
  const r = checkMap(loadMap(variant('map.yaml', ['title: "Roots", level: BSc, hours: 2, kind: core, needs: [N1]', 'title: "Roots", level: BSc, hours: 2, kind: core, needs: [G2]'])))
  assert.equal(r.errors.length, 1); assert.match(r.errors[0], /^cycle: N2 needs G2 needs G1 needs N2$/)
})
test('two separate cycles are both reported', () => {
  const r = checkMap(loadMap(variant('map.yaml', ['kind: core, needs: [] }', 'kind: core, needs: [N2] }'], ['hours: 3, kind: core, needs: [G1]', 'hours: 3, kind: core, needs: [G3]'])))
  assert.equal(r.errors.filter((e) => e.startsWith('cycle')).length, 2)
})
test('unknown need, topic of no track, double id, missing hours', () => {
  const bad = (a, b) => checkMap(loadMap(variant('map.yaml', [a, b]))).errors.join('\n')
  assert.match(bad('needs: [G2]', 'needs: [G9]'), /G3 needs G9, which is not in the map/)
  assert.match(bad('tracks: { N: "Numbers", G: "Geometry" }', 'tracks: { N: "Numbers" }'), /G1: no track "G"/)
  assert.match(bad('id: N2,', 'id: N1,'), /N1 is there twice/)
  assert.match(bad('hours: 4, ', ''), /G3: no hours/)
})
test('a topic without a source is an error once sources are given', () => {
  assert.deepEqual(checkMap(M(), { sources: [fix('sources.yaml')] }).errors, [])
  assert.match(checkMap(M(), { sources: [variant('sources.yaml', ['G3:', 'G8:'])] }).errors.join('\n'), /G3 has no source[\s\S]*G8 has sources but is not in the map/)
})
test('a need that is already implied is a warning', () => assert.deepEqual(checkMap(M()).warnings, ['G4 needs N1, which its other needs already bring']))
test('closure: everything a topic needs, itself not included', () => assert.deepEqual([...closure(M(), ['G3'])].sort(), ['G1', 'G2', 'N1', 'N2']))
test('a route: hours, and what it misses', () => {
  const a = route(M(), 'spheres'); assert.deepEqual([a.topics, a.hours, a.missing], [['G1', 'G2', 'G3'], 10, []])
  assert.deepEqual(route(M(), 'gap').missing, ['G1'])
  assert.throws(() => route(M(), 'nowhere'), /no route "nowhere"; there are: spheres, gap/)
})
test('graph as Mermaid and as JSON', () => {
  assert.match(graph(M(), 'mermaid'), /^graph LR\n[\s\S]*G1 --> G2/); assert.equal(JSON.parse(graph(M(), 'json')).edges.length, 6)
})
test('command line', () => {
  const ok = cli('map', 'check', fix('map.yaml'), '--sources', fix('sources.yaml')); assert.equal(ok.code, 0, ok.err); assert.match(ok.out, /topics 6\b/)
  assert.equal(cli('map', 'route', fix('map.yaml'), 'gap').code, 1); assert.equal(cli('map', 'route', fix('map.yaml'), 'spheres').code, 0)
  const none = cli('map', 'check', '/nowhere.yaml'); assert.equal(none.code, 2); assert.doesNotMatch(none.err, /at .*\.mjs/)
  assert.equal(cli('nonsense').code, 2)
})
