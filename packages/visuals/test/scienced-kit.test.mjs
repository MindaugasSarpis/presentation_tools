// lib/scienced/kit.mjs, the helpers the explainers' world.mjs share. Every published model built with it goes
// through these functions, so the tests hold their arithmetic, defaults and key order, and a small model built with
// every helper is pinned by sha256: a change that moves it would move published bytes.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { MeshoptEncoder } from 'meshoptimizer'
import { Gltf } from '../lib/scienced/gltf.mjs'
import { Geo, linRgb, mathProbe, MATH_PROBE } from '../lib/scienced/shapes.mjs'
import { scene, statsOf, rad, mulberry32, ease, glide, smooth, smoothClamp, roundTo, gauss, readMesh, normalsOf, rect, stroke, ring, NOSHADOW, BLEND, BOTH } from '../lib/scienced/kit.mjs'

const sha = (b) => createHash('sha256').update(b).digest('hex')

test('the pure helpers: their values, and the two mulberry32 forms the units had give the same numbers', () => {
  assert.equal(rad(180), Math.PI)
  assert.equal(rad(30), (30 * Math.PI) / 180)
  // pet-scanner's and timepix-chip's own form, `a = seed >>> 0`
  const other = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
  for (const s of [0, 1, 7, 31, 2 ** 31 - 1, 2 ** 31, 2 ** 32 - 1, -5, 123456789]) {
    const a = mulberry32(s), b = other(s)
    for (let i = 0; i < 50; i++) assert.equal(a(), b(), `seed ${s}, draw ${i}`)
  }
  assert.equal(mulberry32(7)(), 0.011704753153026104)
  assert.deepEqual([ease(0), ease(0.25), ease(0.5), ease(1)], [0, 0.0625, 0.5, 1])
  assert.deepEqual(glide(1, 2, [0, 0, 0], [1, 2, 3], 2), [[1, 0, 0, 0], [1.5, 0.5, 1, 1.5], [2, 1, 2, 3]])
  assert.equal(smooth(1.5), 0)          // not clamped (colour-xray, lhc-dipole, touch-screen)
  assert.equal(smoothClamp(1.5), 1)     // clamped (lhcb-trigger and one more)
  assert.equal(smooth(0.5), smoothClamp(0.5))
  assert.equal(roundTo(1000)(0.12345), 0.123)
  const r = mulberry32(3), x = gauss(r)
  assert.ok(Number.isFinite(x))
})

// a g that records what is called on it, in order
function recorder() {
  const calls = []
  return { calls, g: { material: (d) => { calls.push(['material', d]); return calls.length }, mesh: (n, p) => { calls.push(['mesh', n, p]); return calls.length }, node: (d) => { calls.push(['node', d]); return calls.length } } }
}

test('scene(): writes nothing by itself; materials, meshes and nodes in the units\' key order', () => {
  const { g, calls } = recorder()
  const k = scene(g)
  assert.deepEqual(calls, [])
  k.unlit('u', [1, 0, 0], { ...BLEND, ...BOTH })
  assert.deepEqual(calls[0][1], { name: 'u', pbrMetallicRoughness: { baseColorFactor: [1, 0, 0, 1], metallicFactor: 0, roughnessFactor: 1 }, extensions: { KHR_materials_unlit: {} }, alphaMode: 'BLEND', doubleSided: true })
  assert.deepEqual(Object.keys(calls[0][1]), ['name', 'pbrMetallicRoughness', 'extensions', 'alphaMode', 'doubleSided'])
  k.unlit('t', [1, 1, 1, 0.5], { tex: 3 })
  assert.deepEqual(calls[1][1].pbrMetallicRoughness, { baseColorFactor: [1, 1, 1, 0.5], metallicFactor: 0, roughnessFactor: 1, baseColorTexture: { index: 3 } })
  assert.equal('tex' in calls[1][1], false)
  k.pbr('p', [0.5, 0.5, 0.5], 1, 0.3, { doubleSided: true })
  assert.deepEqual(calls[2][1], { name: 'p', pbrMetallicRoughness: { baseColorFactor: [0.5, 0.5, 0.5, 1], metallicFactor: 1, roughnessFactor: 0.3 }, doubleSided: true })
  // put: the mesh first, then its node, casting no shadow
  const geo = new Geo().box([0, 0, 0], [1, 1, 1], [1, 1, 1, 1])
  k.put('box', 'root', geo, { t: [1, 2, 3], material: 9 })
  assert.deepEqual(calls.slice(3).map((c) => c[0]), ['mesh', 'node'])
  assert.equal(calls[3][2][0].material, 9)
  assert.deepEqual(calls[4][1], { name: 'box', parent: 'root', t: [1, 2, 3], r: undefined, s: undefined, mesh: 4, extras: NOSHADOW })
  assert.throws(() => { NOSHADOW.castShadow = true }, TypeError)
  // mesh()'s default material is read at the call (two-body-decay: () => M.solid, set after scene())
  let M = null
  const k2 = scene(recorder().g, { material: () => M })
  M = 42
  const r2 = recorder(); const k3 = scene(r2.g, { material: () => M }); k3.mesh('m', geo)
  assert.equal(r2.calls[0][2][0].material, 42)
  assert.ok(k2)
})

test('scene(): empty() keeps its anchors, on a grid when asked', () => {
  const { g, calls } = recorder()
  const k = scene(g, { anchorGrid: 1e4 })
  k.empty('label_a', 'p', [0.123456, 1, -0.00004])
  assert.deepEqual(k.anchors, ['label_a'])
  assert.deepEqual(calls[0][1], { name: 'label_a', parent: 'p', t: [0.1235, 1, -0] })
  const plain = scene(recorder().g)
  plain.empty('b', null, [0.123456, 0, 0])
  assert.deepEqual(plain.anchors, ['b'])
})

test('scene(): track() on a millisecond, a repeated time spread by one; onOff() as each unit had it', () => {
  const k = scene(recorder().g)
  k.track('c', 'n', 'translation', [[0, 1, 2, 3], [0.0004, 4, 5, 6], [1.23456, [7, 8, 9]]])
  assert.deepEqual(k.clips.c, [{ node: 'n', path: 'translation', times: [0, 0.001, 1.235], values: [1, 2, 3, 4, 5, 6, 7, 8, 9], step: false }])
  const v = scene(recorder().g, { valueGrid: 1e5 })
  v.track('c', 'n', 'scale', [[0, 0.1234567, 1, 1]])
  assert.deepEqual(v.clips.c[0].values, [0.12346, 1, 1])
  // 'bump' (the default): off at 0, on a millisecond later, for an interval that starts at 0
  const bump = scene(recorder().g)
  bump.onOff('c', 'n', [[0, 2]], 5)
  assert.deepEqual(bump.clips.c[0], { node: 'n', path: 'scale', times: [0, 0.001, 2, 5], values: [0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0], step: true })
  // 'on' (two-body-decay, how-the-web-works): one key, on at 0
  const on = scene(recorder().g, { onOffStart: 'on' })
  on.onOff('c', 'n', [[0, 2]], 5)
  assert.deepEqual(on.clips.c[0].times, [0, 2, 5])
  assert.deepEqual(on.clips.c[0].values, [1, 1, 1, 0, 0, 0, 0, 0, 0])
  // the same when no interval starts at 0
  const later = [scene(recorder().g), scene(recorder().g, { onOffStart: 'on' })]
  for (const s of later) s.onOff('c', 'n', [[1, 2], [3, 5]], 5)
  assert.deepEqual(later[0].clips.c, later[1].clips.c)
  // how-the-web-works' TINY for gone
  const tiny = scene(recorder().g, { onOffStart: 'on', off: [0.001, 0.001, 0.001] })
  tiny.onOff('c', 'n', [[1, 2]], 3)
  assert.deepEqual(tiny.clips.c[0].values.slice(0, 3), [0.001, 0.001, 0.001])
})

test('stroke(), ring() and rect(): flat marks facing +z', () => {
  const a = stroke(new Geo(), [[0, 0], [1, 0], [1, 1]], 0.1, [1, 1, 1, 1])
  assert.equal(a.count, 6); assert.equal(a.I.length, 12)
  const c = stroke(new Geo(), [[0, 0], [1, 0], [1, 1]], 0.1, (k) => [k, 0, 0, 1], 0, true)
  assert.equal(c.count, 8)
  const r = ring(new Geo(), [0, 0], 1, 2, [1, 1, 1, 1], 0, 8)
  assert.equal(r.count, 18); assert.equal(r.I.length, 48)
  assert.equal(rect(new Geo(), 0, 0, 1, 1, 0, [1, 1, 1, 1]).count, 4)
})

test('readMesh() and normalsOf(): the units\' .mesh files', () => {
  const head = Buffer.from(JSON.stringify({ vertices: 3, triangles: 1 }))
  const b = Buffer.alloc(8 + head.length + 3 * 3 * 4 + 3 * 2 + 3)
  b.write('MESH', 0); b.writeUInt32LE(head.length, 4); head.copy(b, 8)
  let o = 8 + head.length
  for (const x of [0, 0, 0, 1, 0, 0, 0, 1.00001, 0]) { b.writeFloatLE(x, o); o += 4 }
  for (const i of [0, 1, 2]) { b.writeUInt16LE(i, o); o += 2 }
  b[o] = 255
  const f = join(mkdtempSync(join(tmpdir(), 'kit-mesh-')), 'a.mesh'); writeFileSync(f, b)
  const m = readMesh(f)
  assert.deepEqual([...m.I], [0, 1, 2])
  assert.equal(m.P[7], Math.round(Math.fround(1.00001) * 8192) / 8192)
  assert.deepEqual([...normalsOf(m.P, m.I)].slice(0, 3), [0, 0, 1])
  writeFileSync(f, Buffer.from('NOPE')); assert.throws(() => readMesh(f), /not a mesh/)
})

// A small model with every helper that writes, then stats.json: its bytes are pinned. If this test fails, a helper's
// output changed, and every explainer built with it would change too: undo the change (or make it a new option).
test('a model built with the kit is the pinned bytes', { skip: mathProbe() !== MATH_PROBE.value && 'the pinned bytes need Node 24\'s V8' }, async () => {
  const g = new Gltf('kit test')
  const k = scene(g, { anchorGrid: 1e4 })
  const solid = k.unlit('solid', [1, 1, 1, 1], BOTH), metal = k.pbr('metal', linRgb(0.6, 0.6, 0.7), 1, 0.4)
  g.node({ name: 'root' })
  k.put('box', 'root', new Geo().box([0, 0.5, 0], [1, 1, 1], [1, 0.5, 0.2, 1]), { material: solid })
  k.put('ball', 'root', new Geo().sphere([2, 0.5, 0], 0.5, 16, 10, [0.2, 0.6, 1, 1]), { material: metal })
  k.put('marks', 'root', ring(stroke(new Geo(), [[0, 0], [1, 0.5], [2, 0]], 0.05, [1, 1, 1, 1], 0.01), [1, 1], 0.2, 0.25, [1, 1, 1, 1], 0.01, 24), { material: solid })
  k.empty('label_box', 'root', [0.6, 1.1, 0.00001])
  const rnd = mulberry32(7)
  k.track('move', 'ball', 'translation', glide(0, 1, [2, 0.5, 0], [2, 0.5 + rnd(), 0]))
  k.onOff('move', 'box', [[0, 0.5]], 1)
  for (const [name, ch] of Object.entries(k.clips)) g.clip(name, ch)
  const out = await g.toGlb({ MeshoptEncoder: await MeshoptEncoder.ready.then(() => MeshoptEncoder) })
  const stats = statsOf({ ...out, steps: [{ id: 'one', show: ['root'] }], toggle: ['root'] }, { mid: { seed: 7 } })
  assert.equal(stats.trianglesIfAllShown, stats.trianglesByStep.one)
  assert.deepEqual(Object.keys(stats), ['bytes', 'sha256', 'rawBufferBytes', 'spendKB', 'nodes', 'nodesWithMesh', 'meshes', 'materials', 'textures', 'clips', 'instances', 'trianglesIfAllShown', 'trianglesByStep', 'meshoptViews', 'seed', 'extensionsUsed', 'extensionsRequired', 'steps', 'toggled'])
  assert.deepEqual(Object.keys(statsOf({ ...out, steps: [], toggle: [] }, { omit: ['instances'], tail: { z: 1 } })).slice(-2), ['toggled', 'z'])
  assert.equal(sha(out.glb), KIT_GLB, `the kit's model is ${sha(out.glb)}`)
})
const KIT_GLB = '9b75a9f391c8eb7de6dace5fa496556c7e2823196bb02ff11b60a309365f907f'
