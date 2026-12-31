// The deck's content for the components: the datasets registry and the data files, found in the deck folder.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { contentPaths, courseContent, dataModule, DATA_ID, DATASETS_ID } from '../lib/vite/content.mjs'

const deck = () => {
  const dir = mkdtempSync(join(tmpdir(), 'course-deck-'))
  mkdirSync(join(dir, 'data2027'))
  writeFileSync(join(dir, 'data2027', 'p02_b.json'), '{"b":2}')
  writeFileSync(join(dir, 'data2027', 'p01_a.json'), '{"a":1}')
  writeFileSync(join(dir, 'data2027', 'notes.txt'), '')
  writeFileSync(join(dir, 'datasets.json'), '{}')
  return dir
}

test('the paths: defaults, headmatter keys, absolute paths', () => {
  assert.deepEqual(contentPaths('/d'), { datasets: '/d/datasets.json', data: '/d/data', folder: 'data' })
  assert.deepEqual(contentPaths('/d', { courseData: 'data2027', courseDatasets: 'reg/sets.json' }),
    { datasets: '/d/reg/sets.json', data: '/d/data2027', folder: 'data2027' })
  assert.equal(contentPaths('/d', { courseDatasets: '/x/y.json' }).datasets, '/x/y.json')
})

test('virtual:course-data: one lazy import a JSON file, by its name, sorted', () => {
  const dir = deck()
  const src = dataModule(join(dir, 'data2027'), 'data2027')
  assert.match(src, /^export const folder = "data2027"/)
  const names = [...src.matchAll(/^ {2}"([^"]+)": \(\) => import\("([^"]+)"\),$/gm)].map((m) => [m[1], m[2]])
  assert.deepEqual(names, [['p01_a', join(dir, 'data2027', 'p01_a.json')], ['p02_b', join(dir, 'data2027', 'p02_b.json')]])
  assert.equal(dataModule(join(dir, 'nothing'), 'nothing'), 'export const folder = "nothing"\nexport default {\n\n}\n')
})

test('the plugin: the registry is the deck file itself; missing, an empty one and a warning', () => {
  const dir = deck()
  const p = courseContent({ root: dir, headmatter: { courseData: 'data2027' } })
  assert.equal(p.resolveId(DATASETS_ID), join(dir, 'datasets.json'))
  assert.equal(p.resolveId('vue'), null)
  const data = p.resolveId(DATA_ID)
  assert.match(p.load(data), /"p01_a": \(\) => import/)
  const q = courseContent({ root: dir, headmatter: { courseDatasets: 'none.json' } })
  const missing = q.resolveId(DATASETS_ID)
  const warnings = []
  const ctx = { warn: (m) => warnings.push(m) }
  assert.equal(q.load.call(ctx, missing), 'export default {}\n')
  q.load.call(ctx, missing)
  assert.equal(warnings.length, 1)
  assert.match(warnings[0], /none\.json/)
})
