// The recipes sequence-light and packets-on-arcs (lib/engine/recipes/) against the parts globe 2.0.1 writes out:
// globe's spec with `rng: part` (a stream per part, so the parts' order does not move their grains), once with its
// institutes, sparks, ends and arcs written out and once through the two recipes, compiles to the same grains part
// for part at every tier, with the same channels and pins. (globe itself keeps them written out: under its
// `rng: shared` its ends are drawn between its institutes and its sparks, which no two recipes can interleave.)
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parse, stringify } from 'yaml'
import { ROOT } from '../lib/manifest.mjs'
import { compileScene, fetchFiles } from '../lib/engine/compile.mjs'
import { resolve } from '../lib/engine/scene.js'

const GLOBE = join(ROOT, 'globe')
const unit = (spec) => { const d = join(mkdtempSync(join(tmpdir(), 'recipes-')), 'globe'); mkdirSync(d); writeFileSync(join(d, 'scene.yaml'), stringify(spec)); return d }

test('recipes: sequence-light and packets-on-arcs compile to the parts globe writes out, grain for grain', async () => {
  await fetchFiles(GLOBE)
  const spec = parse(readFileSync(join(GLOBE, 'scene.yaml'), 'utf8'))
  spec.rng = 'part'
  const by = Object.fromEntries(spec.parts.map((p) => [p.id, p]))
  const written = structuredClone(spec)
  const used = structuredClone(spec)
  const inst = by.institutes, arcs = by.arcs
  used.parts = [
    by.earth, by.limb,
    { use: 'sequence-light', with: { id: 'institutes', sparks: 'sparks', from: inst.from, clock: 'lights', level: 'rise', dim: 'dim', lit: 'lit', per: inst.per, hub: inst.hub, span: inst.span, last: inst.last, core: inst.core, beacon: inst.beacon, colors: inst.colors, gain: by.sparks.gain, note: inst.note, sparksNote: by.sparks.note } },
    { use: 'packets-on-arcs', with: { id: 'arcs', ends: 'ends', from: arcs.from, arcs: arcs.arcs, clock: 'arcs', track: arcs.track, packets: arcs.packets, size: arcs.size, core: by.ends.core, colors: arcs.colors, note: arcs.note, endsNote: by.ends.note } },
  ]
  const A = compileScene(unit(written)), B = compileScene(unit(used))
  for (const t of ['0', '1', '2', '3']) {
    assert.deepEqual(Object.keys(B.lock.tiers[t].parts).sort(), Object.keys(A.lock.tiers[t].parts).sort())
    for (const [id, x] of Object.entries(A.lock.tiers[t].parts)) assert.deepEqual(B.lock.tiers[t].parts[id], x, `tier ${t} ${id}`)
  }
  const pa = Object.fromEntries(A.scene.parts.map((p) => [p.id, p])), pb = Object.fromEntries(B.scene.parts.map((p) => [p.id, p]))
  for (const id of ['institutes', 'sparks', 'arcs', 'ends']) {
    assert.deepEqual(pb[id].channels, pa[id].channels, `${id}: channels`)
    const { note: _a, ...ra } = pa[id], { note: _b, ...rb } = pb[id]
    assert.deepEqual(rb, ra, `${id}: the part, field for field`)
  }
  const ra = resolve(A.scene, {}, { data: A.data }), rb = resolve(B.scene, {}, { data: B.data })
  assert.deepEqual(Object.keys(rb.anchors).sort(), Object.keys(ra.anchors).sort())
  for (const k of Object.keys(ra.anchors)) assert.deepEqual(rb.anchors[k], ra.anchors[k], k)
  // under the shared stream the order is the builder's: the recipes' order (institutes, sparks, arcs, ends) draws
  // other grains, so globe keeps its parts written out
  const S = structuredClone(used); S.rng = 'shared'
  assert.notEqual(compileScene(unit(S)).lock.tiers['0'].parts.arcs.sha256, compileScene(GLOBE).lock.tiers['0'].parts.arcs.sha256)
})

test('recipes: a missing clock is named, with the recipe', async () => {
  await fetchFiles(GLOBE)
  const spec = parse(readFileSync(join(GLOBE, 'scene.yaml'), 'utf8'))
  spec.parts = spec.parts.filter((p) => !['arcs', 'ends'].includes(p.id))
  spec.parts.push({ use: 'packets-on-arcs', with: { from: '$from', arcs: '$arcs' } })
  assert.throws(() => compileScene(unit(spec)), (e) => e.problems.some((x) => /missing param 'clock'/.test(x) && /packets-on-arcs/.test(x)))
})
