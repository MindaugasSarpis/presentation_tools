import test from 'node:test'; import assert from 'node:assert/strict'
import { coursePlugin } from '../myst/plugin.mjs'; import { fix } from './util.mjs'
const P = coursePlugin({ pdg: fix('pdg-2026.txt'), elements: '../interactive' }), role = (n) => P.roles.find((r) => r.name === n), dir = (n) => P.directives.find((r) => r.name === n)

test('{pdg}`B0 mass`: value and unit; with the error; an unknown name stops the build', () => {
  assert.equal(role('pdg').run({ body: 'B0 mass' })[0].value, '5279.72\u00a0MeV/c²'); assert.equal(role('pdg').run({ body: 'B0 mass ±' })[0].value, '5279.72 ± 0.08\u00a0MeV/c²'); assert.equal(role('pdg').run({ body: 'rho(770)0 width' })[0].value, '147.4\u00a0MeV')
  assert.throws(() => role('pdg').run({ body: 'X(9999) mass' }), /not in the PDG/); assert.throws(() => role('pdg').run({ body: 'B0' }), /name and a quantity/)
})
test('only a labelled equation has a number; a step has none', () => {
  const t = { type: 'root', children: [{ type: 'math', value: 'a' }, { type: 'math', value: 'b', label: 'eq-G1-b', enumerated: true }, { type: 'math', value: 'c', label: 'step-G1-c', enumerated: true }] }
  P.transforms[0].plugin()(t); assert.deepEqual(t.children.map((n) => n.enumerated), [false, true, false])
})
test('an interactive part has no figure number', () => { const [n] = dir('interactive').run({ arg: 'two-body', options: {} }); assert.equal(n.enumerated, false); assert.equal(n.children[0].esm, '../interactive/two-body.mjs') })
test('the self-test element is one file: MyST does not copy what a module imports', async () => {
  const { readFileSync } = await import('node:fs'); assert.doesNotMatch(readFileSync(new URL('../selftest/element.mjs', import.meta.url), 'utf8'), /^\s*(import|export)\b.*\bfrom\b/m)
})
