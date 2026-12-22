import test from 'node:test'; import assert from 'node:assert/strict'
import { parsePdg, lookup, diffEditions } from '../lib/pdg.mjs'; import { fix, text, cli } from './util.mjs'
const T = parsePdg(text('pdg-2026.txt'))

test('mass and width in MeV with their errors', () => {
  const b = lookup(T, 'B0', 'mass'); assert.equal(b.edition, '2026'); assert.equal(b.text, '5279.72'); assert.equal(b.errText, '0.08'); assert.equal(b.unit, 'MeV')
  assert.equal(lookup(T, 'rho(770)0', 'width').text, '147.4'); assert.equal(lookup(T, 'pi+', 'mass').text, '139.57039'); assert.equal(lookup(T, 'e-', 'mass').text, '0.51099895069')
})
test('no digit is invented or lost: the value is written to the digits of the file', () => assert.equal(lookup(T, 'J/psi(1S)0', 'mass').text, '3096.900'))
test('the Monte Carlo number and the antiparticle name', () => { assert.equal(lookup(T, '511', 'mass').text, '5279.72'); assert.equal(lookup(T, 'pi-', 'mass').text, '139.57039') })
test('lifetime from the width', () => { const t = lookup(T, 'B0', 'lifetime'); assert.equal(t.unit, 's'); assert.ok(Math.abs(t.value - 1.511e-12) < 2e-15, String(t.value)) })
test('a name the file lacks, and near names', () => { assert.throws(() => lookup(T, 'X(9999)', 'mass'), /"X\(9999\)" is not in the PDG 2026 file/); assert.throws(() => lookup(T, 'rho', 'mass'), /did you mean rho\(770\)0/) })
test('a stable particle has no width', () => assert.throws(() => lookup(T, 'e-', 'lifetime'), /no width/))
test('two editions: only what changed', () => assert.deepEqual(diffEditions(T, parsePdg(text('pdg-2099.txt'))), ['B0 mass: 5279.72 ± 0.08 (2026), 5279.80 ± 0.08 (2099) MeV']))
test('a file of another kind is refused', () => assert.throws(() => parsePdg('hello\nworld'), /not a PDG mass and width file/))
test('command line', () => { const f = fix('pdg-2026.txt'); assert.match(cli('pdg', 'B0', 'mass', '--file', f).out, /5279\.72 ± 0\.08 MeV .*2026/); assert.equal(cli('pdg', 'X(9999)', 'mass', '--file', f).code, 1); assert.match(cli('pdg', 'diff', f, fix('pdg-2099.txt')).out, /B0 mass/) })
test('errors follow the decimals of the value', () => { assert.equal(lookup(T, 'J/psi(1S)0', 'mass').errText, '0.006'); assert.equal(lookup(T, 'rho(770)0', 'width').errText, '0.8'); assert.equal(lookup(T, 'pi+', 'mass').errText, '0.00018'); assert.equal(lookup(T, 'e-', 'mass').errText, '0.00000000016') })
test('a name without its charge, if it can be only one particle', () => { assert.equal(lookup(T, 'e', 'mass').name, 'e-'); assert.equal(lookup(T, 'pi', 'mass').name, 'pi+'); assert.throws(() => lookup(T, 'B', 'mass'), /did you mean B\+, B0/) })
