// piles 1.0.0 (OpenData's and MasterTalk's `lineup`): the lattice, where the piles stand, which a step shows, and
// what the builder draws through the steps. No GPU: the builder runs in Node (test/helpers/); the frames are
// `visuals shot piles`.
import test from 'node:test'
import assert from 'node:assert/strict'
import { register } from 'node:module'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { ROOT } from '../lib/manifest.mjs'
import { seeded } from '../lib/form.js'
import { fccShells, layout, wants, MAX_PILES } from '../piles/layout.js'

const url = (p) => pathToFileURL(join(ROOT, p)).href
register(url('test/helpers/stage-hooks.mjs'), { data: { stub: url('test/helpers/stage-stub.mjs'), three: import.meta.resolve('three') } })
const THREE = await import('three')
const stub = await import(url('test/helpers/stage-stub.mjs'))
const piles = await import('../piles/builder.js')

const meta = JSON.parse(readFileSync(join(ROOT, 'piles', 'visual.json'), 'utf8'))
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} is not ${b}`)
const drawn = (b) => b.group.children.find((x) => x.isPoints && x.geometry.attributes.aBall).geometry
const makeLabel = () => new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.Texture() }))

test('piles: the lattice is a ball of distinct points, nearest first, the same for a seed', () => {
  const xyz = fccShells(800, seeded(7).random)
  assert.equal(xyz.length, 2400)
  assert.deepEqual([xyz[0], xyz[1], xyz[2]], [0, 0, 0])
  const seen = new Set(); let last = 0
  for (let i = 0; i < 800; i++) {
    const [x, y, z] = [xyz[i * 3], xyz[i * 3 + 1], xyz[i * 3 + 2]], r2 = x * x + y * y + z * z
    assert.equal((x + y + z) & 1, 0, 'face-centred cubic'); assert.ok(r2 >= last, 'nearest first'); last = r2
    seen.add(`${x},${y},${z}`)
  }
  assert.equal(seen.size, 800)
  // a ball: 800 points of a lattice with 1/2 point per unit volume reach a radius of cbrt(3·800 / 2π)
  near(Math.sqrt(last), Math.cbrt(2400 / (2 * Math.PI)), 0.6)
  assert.deepEqual(Array.from(fccShells(800, seeded(7).random)), Array.from(xyz))
  assert.notDeepEqual(Array.from(fccShells(800, seeded(8).random)), Array.from(xyz))
})

test('piles: the piles stand side by side, pile `anchor` at the origin', () => {
  const L = layout(meta.object)
  assert.equal(L.total, meta.budget.grains - 0 * 1, 'the points drawn are the manifest\'s')
  assert.deepEqual(L.balls.map((x) => x.pts), [1, 800, 60000])
  near(L.R[0], 0.1, 1e-9); near(L.R[1], 1.139, 0.01); near(L.R[2], 4.422, 0.01)
  assert.deepEqual(L.C[1], [0, 0, 0])
  near(L.C[1][0] - L.C[0][0], L.R[0] + 0.6 + L.R[1]); near(L.C[2][0] - L.C[1][0], L.R[1] + 1.6 + L.R[2])
  // a pile's own place wins; a gap not named is 2; at most eight piles
  const own = layout({ balls: [{ n: 1 }, { n: 50, at: [3, 4, 5] }, { n: 50 }] })
  assert.deepEqual(own.C[1], [3, 4, 5]); assert.deepEqual(own.C[0], [0, 0, 0])
  near(own.C[2][0] - own.C[1][0] + 3, own.R[1] + 2 + own.R[2] + (own.R[0] + 2 + own.R[1]))
  assert.equal(layout({ balls: Array.from({ length: 12 }, () => ({ n: 5 })) }).balls.length, MAX_PILES)
  assert.equal(layout({}).total, 0)
})

test('piles: over the budget the large piles take a larger grain and keep their size', () => {
  const o = { balls: [{ n: 1 }, { n: 800 }, { n: 600000 }], gaps: [0.6, 1.6], anchor: 1 }
  const full = layout(o, 1e7), low = layout(o, 30000)
  assert.equal(full.total, 600800)
  assert.ok(low.total <= 30000, `${low.total} points at a budget of 30 000`)
  assert.equal(low.balls[1].pts, 800, 'a small pile is whole'); assert.equal(low.balls[1].gs, 1)
  assert.ok(low.balls[2].grain > 20 && low.balls[2].grain < 21)
  near(low.balls[2].gs, Math.cbrt(low.balls[2].grain), 1e-9)
  near(low.R[2] / full.R[2], 1, 0.05)
  // a pile's own grain: 100 000 spheres as 10 000 drawn
  assert.equal(layout({ balls: [{ n: 100000, grain: 10 }] }).total, 10000)
})

test('piles: which piles a step shows', () => {
  assert.deepEqual([0, 1, 2].map((b) => wants(0, b)), [false, false, false])
  assert.deepEqual([0, 1, 2].map((b) => wants(2, b)), [true, true, false])
  assert.deepEqual([0, 1, 2].map((b) => wants([0, 2], b)), [true, false, true])
  assert.deepEqual([0, 1].map((b) => wants(undefined, b)), [false, false])
})

test('piles: the type, the anchors, and what is drawn step by step', () => {
  const reg = []; piles.install((type, build, opts) => reg.push([type, opts.fields]))
  assert.deepEqual(reg, [['piles', ['pos', 'name', 'balls']]])
  stub.resetSteps()
  const b = piles.build({ ...meta.object, name: 'p', pos: [0, 1, 0] }, { budget: 300000, helpers: { makeLabel } })
  assert.deepEqual(b.group.position.toArray(), [0, 1, 0])
  assert.deepEqual([...b.anchors.keys()], ['p-pile-0', 'p-pile-1', 'p-pile-2'])
  near(b.anchors.get('p-pile-2').x, 7.161, 0.02)
  const geo = drawn(b), marble = b.group.children.find((x) => x.isMesh)
  const labels = b.group.children.filter((x) => x.isSprite)
  assert.equal(geo.attributes.position.count, 60800); assert.equal(labels.length, 3)
  b.update(0); assert.equal(geo.drawRange.count, 0); assert.equal(marble.visible, false)
  stub.setStep('p', 1); b.update(0.1); b.update(1.2)
  assert.equal(marble.visible, true); near(marble.scale.x, 1); assert.equal(geo.drawRange.count, 0, 'a pile of one is a mesh')
  stub.setStep('p', 2); b.update(1.3); assert.equal(geo.drawRange.count, 800); assert.equal(b.api.busy(), true)
  stub.setStep('p', 3); b.update(1.4); assert.equal(geo.drawRange.count, 60800)
  b.update(12); assert.equal(b.api.busy(), false)
  // the labels: off until asked for, then each under a pile that stands
  assert.ok(labels.every((l) => l.material.opacity === 0))
  stub.setStep('p:labels', 1)
  for (let t = 12; t < 14; t += 0.016) b.update(t)
  assert.ok(labels.every((l) => l.material.opacity > 0.8 && l.visible))
  // a list: exactly those piles; the others break up and are gone
  stub.setStep('p', [1]); b.update(14); b.update(15.5)
  assert.equal(geo.drawRange.count, 800); assert.equal(marble.visible, false)
  stub.setStep('p', 0); b.update(15.6); b.update(17)
  assert.equal(geo.drawRange.count, 0)
  b.dispose(); b.dispose()
})

test('piles: a flight arms it, the arrival gathers it, and says when it is done', () => {
  stub.resetSteps(); stub.setStep('a', 2)
  const b = piles.build({ ...meta.object, name: 'a', pos: [0, 0, 0] }, {})
  const geo = drawn(b)
  b.update(0.5); assert.equal(geo.drawRange.count, 0, 'opened mid-talk: it waits for the arrival')
  let done = 0
  b.api.assemble(1, () => done++); b.update(1.1)
  assert.equal(geo.drawRange.count, 800); assert.equal(done, 0)
  b.update(1 + meta.object.grow + 1.7); assert.equal(done, 1)
  b.api.arm(); b.update(8); b.update(9.5); assert.equal(geo.drawRange.count, 0, 'armed: what stood flew apart')
  stub.setStep('a', 3); b.update(9.6); assert.equal(geo.drawRange.count, 0, 'a step while armed waits too')
  b.api.assemble(10); b.update(10.1); assert.equal(geo.drawRange.count, 60800)
  b.dispose()
  // no arrival comes (a path holds the camera): it builds itself (opened mid-talk, a second in at the default
  // armWait of 6; after a flight's arm(), armWait later)
  stub.resetSteps(); stub.setStep('w', 2)
  const w = piles.build({ ...meta.object, name: 'w', pos: [0, 0, 0] }, {})
  w.update(0.5); assert.equal(drawn(w).drawRange.count, 0)
  w.update(1.1); assert.equal(drawn(w).drawRange.count, 800)
  w.api.arm(); w.update(3); assert.equal(drawn(w).drawRange.count, 0)
  w.update(7); assert.equal(drawn(w).drawRange.count, 0)
  w.update(7.2); assert.equal(drawn(w).drawRange.count, 800)
  w.dispose()
  // assemble: false: the stage has nothing to arm
  stub.resetSteps()
  const n = piles.build({ ...meta.object, name: 'n', pos: [0, 0, 0], assemble: false }, {})
  assert.deepEqual(Object.keys(n.api), ['busy']); n.dispose()
})

test('piles: at a weak tier the builder draws within the budget', () => {
  stub.resetSteps()
  const b = piles.build({ ...meta.object, name: 't', pos: [0, 0, 0] }, { budget: 30000 })
  assert.ok(drawn(b).attributes.position.count <= 30000)
  b.dispose()
})

// ---- the review of 31 Dec 2026: no budget, fields that are not numbers, busy, the labels, a step after dispose ----
const finite = (arr, what) => { for (let i = 0; i < arr.length; i++) if (!Number.isFinite(arr[i])) assert.fail(`${what}[${i}] is ${arr[i]}`) }

test('piles: with no budget said the piles keep to 300 000 points', () => {
  const o = { balls: [{ n: 1 }, { n: 800 }, { n: 600000 }] }
  for (const none of [undefined, null, Infinity, NaN, 0, -5]) assert.ok(layout(o, none).total <= 300000, `the budget ${none}`)
  assert.equal(layout(o, 1e7).total, 600800, 'a budget that is said is kept')
  assert.equal(layout(meta.object).total, meta.budget.grains, 'the preview\'s piles are whole')
  stub.resetSteps()
  const b = piles.build({ name: 'nb', pos: [0, 0, 0], balls: o.balls }, {})
  assert.ok(drawn(b).attributes.position.count <= 300000); b.dispose()
})

test('piles: a field that is not a finite number takes its default', () => {
  const o = {
    unit: NaN, seed: 'x', anchor: 'x', gaps: [NaN, 'a', Infinity],
    balls: [{ n: Infinity }, { n: NaN }, { n: '12' }, { n: 800, grain: Infinity, at: [Infinity, 'a', 1] }, null,
      { n: 50, merge: { from: 'none', copiesAt: [[1, 2], [1, 2, 3], 'x', [NaN, 0, 0], null] } }, { n: 50, merge: { from: 99, copiesAt: 'x' } }, { n: 1e30, grain: -1 }],
  }
  const L = layout(o, 30000)
  assert.equal(L.unit, 0.1)
  assert.deepEqual(L.balls.slice(0, 3).map((x) => x.n), [1, 1, 1])
  assert.equal(L.balls[3].grain, 1); assert.deepEqual(L.C[3], [0, 0, 1])
  assert.equal(L.balls[4].n, 1, 'an entry that is no object is a pile of one')
  assert.deepEqual(L.balls[5].copies, [[1, 2, 3]]); assert.deepEqual(L.balls[6].copies, [])
  assert.ok(L.total <= 30000)
  finite(L.R, 'R'); finite(L.C.flat(), 'C'); finite(L.balls.map((x) => x.gs), 'gs')
  assert.deepEqual(L.C[0], [0, 0, 0], 'the anchor falls back to pile 0')
  near(L.C[1][0] - L.C[0][0], L.R[0] + 2 + L.R[1])
  assert.deepEqual(layout({ ...o, anchor: NaN }, 30000).C, L.C)
  assert.equal(layout({ balls: [{ n: 5 }, { n: 5 }, { n: 5 }], anchor: 1.4 }).C[1][0], 0, 'a fractional anchor is rounded')
  // the builder draws it without a NaN in its geometry, and a bad `merge.from` does not throw
  stub.resetSteps()
  const b = piles.build({ ...o, name: 'bad', pos: [NaN, 'a', 2], grow: NaN, reach: 'x', mergeAt: null, labelH: NaN, armWait: 'x' }, { budget: 30000, helpers: { makeLabel } })
  assert.deepEqual(b.group.position.toArray(), [0, 0, 2])
  const geo = drawn(b)
  for (const k of ['position', 'aFrom', 'aFromDir', 'aSeed', 'aK', 'aBall']) finite(geo.attributes[k].array, k)
  for (const [id, v] of b.anchors) finite(v.toArray(), id)
  const u = b.group.children.find((x) => x.isPoints && x.geometry.attributes.aBall).material.uniforms
  finite([u.uGrow.value, u.uReach.value, u.uMergeAt.value, ...u.uR.value, ...u.uGs.value, ...u.uMerge.value], 'uniforms')
  assert.equal(u.uMerge.value[5], 1, 'a pile merges only with a copy to start from'); assert.equal(u.uMerge.value[6], 0)
  stub.setStep('bad', 8); b.update(0.1); b.update(1)
  assert.equal(geo.drawRange.count, geo.attributes.position.count)
  b.dispose()
})

test('piles: busy while a step of its own waits', () => {
  stub.resetSteps()
  const b = piles.build({ ...meta.object, name: 'q', pos: [0, 0, 0] }, {})
  b.update(0); assert.equal(b.api.busy(), false)
  stub.setWaiting('q'); assert.equal(b.api.busy(), true, 'a step of the piles is scheduled')
  stub.setWaiting('q', false); assert.equal(b.api.busy(), false)
  stub.setWaiting('q:labels'); assert.equal(b.api.busy(), true, 'a step of the labels is scheduled')
  stub.setWaiting('q:labels', false); stub.setWaiting('other'); assert.equal(b.api.busy(), false, 'another object\'s step is not ours')
  b.dispose()
})

test('piles: a label painted again by the stage keeps its filtering', () => {
  stub.resetSteps()
  const b = piles.build({ ...meta.object, name: 'f', pos: [0, 0, 0] }, { helpers: { makeLabel } })
  const labels = b.group.children.filter((x) => x.isSprite)
  const mipmapped = (t) => t.generateMipmaps === true && t.minFilter === THREE.LinearMipmapLinearFilter && t.anisotropy === 4
  assert.ok(labels.every((l) => mipmapped(l.material.map)))
  // the stage's repaint when the web font arrives (labels.js againWhenFaceIn): a new texture, LinearFilter, no mipmaps
  const fresh = labels.map((l) => {
    const t = new THREE.Texture(); t.minFilter = THREE.LinearFilter; t.generateMipmaps = false
    l.material.map.dispose(); l.material.map = t; return t
  })
  assert.ok(!mipmapped(labels[0].material.map))
  b.update(0.1)
  labels.forEach((l, i) => { assert.equal(l.material.map, fresh[i], 'the stage\'s texture stays'); assert.ok(mipmapped(l.material.map)) })
  // once for a texture: its version is not bumped every frame
  const v = fresh[0].version
  b.update(0.2); b.update(0.3); assert.equal(fresh[0].version, v)
  b.dispose()
})

test('piles: the labels fade by the world\'s clock', () => {
  // 8 % a frame at 60 Hz, as the talks' per-frame step; two frames at 120 Hz go as far as one at 60 Hz; no time, no change
  near(piles.fadeShare(1 / 60), 0.08, 1e-12)
  near(1 - (1 - piles.fadeShare(1 / 120)) ** 2, 0.08, 1e-12)
  assert.equal(piles.fadeShare(0), 0); assert.equal(piles.fadeShare(-1), 0); assert.equal(piles.fadeShare(NaN), 0)
  assert.equal(piles.fadeShare(5), piles.fadeShare(0.1), 'a long frame (a hidden tab) counts as a tenth of a second')
  const opacityAt = (hz, until, frozenAt = null) => {
    stub.resetSteps()
    const b = piles.build({ ...meta.object, name: 'l', pos: [0, 0, 0] }, { helpers: { makeLabel } })
    const l = b.group.children.find((x) => x.isSprite && x.userData.ball === 1)
    b.update(0); stub.setStep('l', 3); stub.setStep('l:labels', 1)
    const n = Math.round(until * hz)
    for (let i = 1; i <= n; i++) b.update(i / hz)
    if (frozenAt != null) for (let i = 0; i < 200; i++) b.update(until)   // the world stands: update is called with the same time
    const out = l.material.opacity; b.dispose(); return out
  }
  const at60 = opacityAt(60, 1.5), at120 = opacityAt(120, 1.5)
  assert.ok(at60 > 0.1 && at60 < 0.8, `part of the way at 1.5 s: ${at60}`)
  near(at120, at60, 0.01)
  near(opacityAt(60, 1.5, 1.5), at60, 1e-12)
})

test('piles: a step after dispose is not heard', () => {
  stub.resetSteps()
  const b = piles.build({ ...meta.object, name: 'gone', pos: [0, 0, 0] }, { helpers: { makeLabel } })
  const geo = drawn(b), labels = b.group.children.filter((x) => x.isSprite)
  b.update(0); b.dispose()
  stub.setStep('gone', 3); stub.setStep('gone:labels', 1)
  for (let t = 0.1; t < 4; t += 0.1) b.update(t)
  assert.equal(geo.drawRange.count, 0); assert.ok(labels.every((l) => l.material.opacity === 0))
})
