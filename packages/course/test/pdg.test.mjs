import test from 'node:test'; import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'; import { join } from 'node:path'; import { tmpdir } from 'node:os'
import { parsePdg, loadPdg, lookup, diffEditions, pdgValue, meanLivesFromSqlite, FROM_MEAN_LIFE, FROM_WIDTH } from '../lib/pdg.mjs'; import { coursePlugin } from '../myst/plugin.mjs'; import { fix, text, cli } from './util.mjs'
import { scratchDir } from '../lib/tmp.mjs'
const T = parsePdg(text('pdg-2026.txt')), L = loadPdg(fix('pdg-2026.txt'))
const HBAR = 6.582119569e-22

test('mass and width in MeV with their errors', () => {
  const b = lookup(T, 'B0', 'mass'); assert.equal(b.edition, '2026'); assert.equal(b.text, '5279.72'); assert.equal(b.errText, '0.08'); assert.equal(b.unit, 'MeV')
  assert.equal(lookup(T, 'rho(770)0', 'width').text, '147.4'); assert.equal(lookup(T, 'pi+', 'mass').text, '139.57039'); assert.equal(lookup(T, 'e-', 'mass').text, '0.51099895069')
})
test('no digit is invented or lost: the value is written to the digits of the file', () => assert.equal(lookup(T, 'J/psi(1S)0', 'mass').text, '3096.900'))
test('the Monte Carlo number and the antiparticle name', () => { assert.equal(lookup(T, '511', 'mass').text, '5279.72'); assert.equal(lookup(T, 'pi-', 'mass').text, '139.57039') })
test('a table read without its mean lives: lifetime from the width, and it says so', () => { const t = lookup(T, 'B0', 'lifetime'); assert.equal(t.unit, 's'); assert.ok(Math.abs(t.value - 1.511e-12) < 2e-15, String(t.value)); assert.equal(t.source, FROM_WIDTH) })
test('B0 lifetime: the mean life the PDG lists, not ħ/Γ', () => {
  const t = lookup(L, 'B0', 'lifetime') // PDG 2026, S042T: 1511.3 ± 2.7 fs (HFLAV); ħ/Γ from the width would be 1.5114e-12
  assert.equal(t.source, FROM_MEAN_LIFE); assert.equal(t.source, 'mean life (PDG)'); assert.equal(t.pdgid, 'S042T')
  assert.equal(t.text, '1.5113e-12'); assert.equal(t.errText, '0.0027e-12'); assert.equal(t.value, 1.5113e-12); assert.equal(t.unit, 's')
  assert.equal(lookup(L, 'pi-', 'lifetime').text, '2.6033e-8') // the antiparticle's name
})
test('rho(770)0 lifetime: the PDG lists only a width, so ħ/Γ from the width', () => {
  const t = lookup(L, 'rho(770)0', 'lifetime'); assert.equal(t.source, FROM_WIDTH); assert.equal(t.source, 'ħ/Γ from the width'); assert.equal(t.pdgid, undefined)
  assert.ok(Math.abs(t.value - HBAR / 147.4) < 1e-30, String(t.value)); assert.equal(t.full, '4.465e-24 ± 0.024e-24')
  assert.equal(lookup(L, 'J/psi(1S)0', 'lifetime').source, FROM_WIDTH)
})
test('a lifetime the PDG gives only as a limit, and an edition without mean lives', () => {
  assert.throws(() => lookup(L, 'e-', 'lifetime'), /only a limit on the mean life \(>6\.6 E28 yr; S003T\)/)
  const later = loadPdg(fix('pdg-2099.txt')); assert.equal(lookup(later, 'B0', 'mass').text, '5279.80'); assert.throws(() => lookup(later, 'B0', 'lifetime'), /no mean lives of the PDG 2099: make them with course pdg lifetimes/)
})
test('PDG value texts', () => {
  assert.equal(pdgValue('1511.3+-2.7E-15').full, '1.5113e-12 ± 0.0027e-12'); assert.equal(pdgValue('(2.1969811+-0.0000022)E-6').full, '2.1969811e-6 ± 0.0000022e-6')
  assert.equal(pdgValue('(7.3+0.8-0.7)E-20').full, '7.3e-20 +0.8e-20 −0.7e-20'); assert.equal(pdgValue('0.510+-0.009E-12').full, '5.10e-13 ± 0.09e-13'); assert.equal(pdgValue('878.3+-0.4').full, '8.783e2 ± 0.004e2')
  assert.throws(() => pdgValue('>9 E29'), /not a PDG value/)
})
test('a lifetime on a page is the PDG mean life', () => {
  const role = coursePlugin({ pdg: fix('pdg-2026.txt') }).roles[0]
  assert.equal(role.run({ body: 'B0 lifetime ±' })[0].value, '(1.5113 ± 0.0027) × 10⁻¹²\u00a0s'); assert.equal(role.run({ body: 'B0 lifetime' })[0].value, '1.5113 × 10⁻¹²\u00a0s')
})
let sqlite = null; try { sqlite = await import('node:sqlite') } catch {}
test('the mean lives from the PDG API database', { skip: !sqlite && 'no node:sqlite in this Node' }, async () => {
  const d = scratchDir('course-pdg-'), f = join(d, 'pdg-2026.0.sqlite'), db = new sqlite.DatabaseSync(f)
  db.exec(`create table pdginfo (name, value); create table pdgid (id, pdgid, parent_pdgid, description, data_type, sort); create table pdgparticle (pdgid, name, mcid);
    create table pdgdata (pdgid_id, pdgid, value_type, in_summary_table, limit_type, comment, value, value_text, error_positive, error_negative, unit_text, sort); create table pdgdoc (table_name, column_name, value, indicator);
    insert into pdginfo values ('edition', '2026'), ('license', 'CC BY 4.0');
    insert into pdgdoc values ('PDGDATA', 'VALUE_TYPE', 'V', 'OUR EVALUATION'), ('PDGDATA', 'VALUE_TYPE', 'FC', 'OUR FIT');
    insert into pdgid values (1, 'S042', null, 'B0', 'PART', 1), (2, 'S042T', 'S042', 'B0 MEAN LIFE', 'T', 2), (3, 'S012', null, 'K(S)0', 'PART', 3), (4, 'S012205', 'S012', 'K(S)0 MEAN LIFE', 'SEC', 4), (5, 'S012T', 'S012205', 'tau_s', 'T', 5), (6, 'S016', null, 'p', 'PART', 6), (7, 'S016T', 'S016', 'p MEAN LIFE', 'T', 7);
    insert into pdgparticle values ('S042', 'B0', 511), ('S042', 'Bbar0', -511), ('S012', 'K(S)0', 310), ('S016', 'p', 2212);
    insert into pdgdata values (2, 'S042T', 'V', 1, null, null, 1.5113e-12, '1511.3+-2.7E-15', 2.7e-15, 2.7e-15, 's', 1), (2, 'S042T', 'AC', 0, null, null, 1.5116e-12, '(1.5116+-0.0031)E-12', 3.1e-15, 3.1e-15, 's', 2),
      (5, 'S012T', 'FC', 1, null, 'Assuming CPT', 8.954e-11, '(8.954+-0.004)E-11', 4e-14, 4e-14, 's', 1), (5, 'S012T', 'FC', 1, null, 'Not assuming CPT', 8.9564e-11, '(8.9564+-0.0033)E-11', 3.3e-14, 3.3e-14, 's', 2),
      (7, 'S016T', 'L', 1, 'L', null, null, '>9 E29', null, null, 'years', 1);`)
  db.close()
  const { data } = await meanLivesFromSqlite(f)
  assert.equal(data.edition, '2026'); assert.deepEqual(Object.keys(data.lifetimes), ['310', '511', '2212'])
  assert.deepEqual(data.lifetimes['511'], { pdgid: 'S042T', particle: 'B0', description: 'B0 MEAN LIFE', value: '1511.3+-2.7E-15', unit: 's', type: 'OUR EVALUATION' })
  assert.equal(data.lifetimes['310'].comment, 'Assuming CPT'); assert.equal(data.lifetimes['2212'].limit, '>9 E29 years')
  // the command line writes the same file, and --mean-life reads it
  const out = join(d, 'mean-life.json'); assert.equal(cli('pdg', 'lifetimes', f, '--out', out).code, 0)
  const r = cli('pdg', 'B0', 'lifetime', '--file', fix('pdg-2026.txt'), '--mean-life', out); assert.equal(r.code, 0, r.err); assert.match(r.out, /^B0 lifetime 1\.5113e-12 ± 0\.0027e-12 s {2}\(PDG 2026, mean life \(PDG\) S042T\)$/m)
  writeFileSync(out, JSON.stringify({ ...data, edition: '2099' })); assert.equal(cli('pdg', 'B0', 'lifetime', '--file', fix('pdg-2026.txt'), '--mean-life', out).code, 2)
})

test('a name the file lacks, and near names', () => { assert.throws(() => lookup(T, 'X(9999)', 'mass'), /"X\(9999\)" is not in the PDG 2026 file/); assert.throws(() => lookup(T, 'rho', 'mass'), /did you mean rho\(770\)0/) })
test('a stable particle has no width', () => assert.throws(() => lookup(T, 'e-', 'lifetime'), /no width/))
test('two editions: only what changed', () => assert.deepEqual(diffEditions(T, parsePdg(text('pdg-2099.txt'))), ['B0 mass: 5279.72 ± 0.08 (2026), 5279.80 ± 0.08 (2099) MeV']))
test('a file of another kind is refused', () => assert.throws(() => parsePdg('hello\nworld'), /not a PDG mass and width file/))
test('command line', () => { const f = fix('pdg-2026.txt'); assert.match(cli('pdg', 'B0', 'mass', '--file', f).out, /5279\.72 ± 0\.08 MeV .*2026/); assert.equal(cli('pdg', 'X(9999)', 'mass', '--file', f).code, 1); assert.match(cli('pdg', 'diff', f, fix('pdg-2099.txt')).out, /B0 mass/)
  assert.match(cli('pdg', 'B0', 'lifetime', '--file', f).out, /^B0 lifetime 1\.5113e-12 ± 0\.0027e-12 s {2}\(PDG 2026, mean life \(PDG\) S042T\)$/m)
  assert.match(cli('pdg', 'rho(770)0', 'lifetime', '--file', f).out, /^rho\(770\)0 lifetime 4\.465e-24 ± 0\.024e-24 s {2}\(PDG 2026, ħ\/Γ from the width\)$/m)
})
test('errors follow the decimals of the value', () => { assert.equal(lookup(T, 'J/psi(1S)0', 'mass').errText, '0.006'); assert.equal(lookup(T, 'rho(770)0', 'width').errText, '0.8'); assert.equal(lookup(T, 'pi+', 'mass').errText, '0.00018'); assert.equal(lookup(T, 'e-', 'mass').errText, '0.00000000016') })
test('a name without its charge, if it can be only one particle', () => { assert.equal(lookup(T, 'e', 'mass').name, 'e-'); assert.equal(lookup(T, 'pi', 'mass').name, 'pi+'); assert.throws(() => lookup(T, 'B', 'mass'), /did you mean B\+, B0/) })
