// packet-stream, site-threads and spark 1.0.0 (MasterTalk's setup/route.js: `stream`, `grid`, `spark`): what the
// fields make, which packets a gate keeps, and what each step does to the clocks the shaders read.
// No GPU: the builders run in Node (test/helpers/); the frames are `visuals shot <id>`.
import test from 'node:test'
import assert from 'node:assert/strict'
import { register } from 'node:module'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { ROOT } from '../lib/manifest.mjs'

const url = (p) => pathToFileURL(join(ROOT, p)).href
register(url('test/helpers/stage-hooks.mjs'), { data: { stub: url('test/helpers/stage-stub.mjs'), three: import.meta.resolve('three') } })
const stub = await import(url('test/helpers/stage-stub.mjs'))
const stream = await import('../packet-stream/builder.js')
const sites = await import('../site-threads/builder.js')
const spark = await import('../spark/builder.js')
const { seeded } = await import('../lib/form.js')

const metaOf = (id) => JSON.parse(readFileSync(join(ROOT, id, 'visual.json'), 'utf8'))
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} is not ${b}`)
const count = (b) => { let n = 0; b.group.traverse((x) => { if (x.isPoints) n += x.geometry.attributes.position.count }); return n }
const types = (mod) => { const out = []; mod.install((type, build, opts) => out.push([type, typeof build, opts.fields])); return out }

test('lib/form: the same seed gives the same numbers', () => {
  const a = seeded(5), b = seeded(5), c = seeded(6)
  const A = Array.from({ length: 8 }, () => a.random()), B = Array.from({ length: 8 }, () => b.random()), C = Array.from({ length: 8 }, () => c.random())
  assert.deepEqual(A, B); assert.notDeepEqual(A, C)
  for (const x of A) assert.ok(x >= 0 && x < 1)
  let s = 0, s2 = 0; const g = seeded(1)
  for (let i = 0; i < 4000; i++) { const x = g.gauss(); s += x; s2 += x * x }
  assert.ok(Math.abs(s / 4000) < 0.05, 'gauss is centred'); assert.ok(s2 / 4000 > 0.15 && s2 / 4000 < 0.35, 'and narrow')
})

// ---- packet-stream ----
test('packet-stream: the type, and a bare object carries no talk\'s places', () => {
  assert.deepEqual(types(stream), [['packet-stream', 'function', ['pos', 'name', 'from', 'to']]])
  const P = stream.plan({})
  assert.equal(P.from, -20); assert.equal(P.to, 20)
  assert.deepEqual(P.gates, []); assert.equal(P.ours, null); assert.equal(P.buffer, null)
  assert.equal(P.total, P.packets * P.grains)
})

test('packet-stream: the preview object is the manifest\'s budget, and the gates keep their shares', () => {
  const meta = metaOf('packet-stream'), P = stream.plan(meta.object)
  assert.equal(P.total, meta.budget.grains)
  assert.deepEqual(P.gates, [-10, 20]); assert.deepEqual(P.keep, [0.034, 0.06])
  assert.equal(P.buffer.from, 3, 'the buffer fills when the last gate is on')
  const list = stream.packetsOf(P)
  assert.equal(list.length, P.packets)
  assert.deepEqual(list, stream.packetsOf(P), 'the same packets for a seed')
  assert.notDeepEqual(list, stream.packetsOf({ ...P, seed: P.seed + 1 }))
  for (const p of list) assert.ok(Math.hypot(p.y, p.z) <= P.lane + 1e-9, 'a packet is in the lane')
  // 5 000 packets: the kept shares are the fields' within the scatter of a draw
  const big = stream.packetsOf({ ...P, packets: 5000, keep: [0.2, 0.5] })
  near(big.filter((p) => p.keep[0]).length / 5000, 0.2, 0.03)
  near(big.filter((p) => p.keep[1]).length / 5000, 0.5, 0.03)
  // a gate with no share named keeps one in thirty; three gates are two
  assert.deepEqual(stream.plan({ gates: [0, 5, 9] }).gates, [0, 5])
  near(stream.plan({ gates: [0] }).keep[0], 1 / 30)
  assert.equal(stream.plan({ gates: [], buffer: { at: 3 } }).buffer.from, 2)
})

test('packet-stream: over the budget the packets and the buffer thin, the gates and our packet stay', () => {
  const meta = metaOf('packet-stream'), full = stream.plan(meta.object), P = stream.plan(meta.object, 6000)
  assert.ok(P.total <= 6000, `${P.total} grains at a budget of 6 000`)
  assert.ok(P.packets < full.packets && P.buffer.grains < full.buffer.grains)
  assert.equal(P.grains, full.grains); assert.equal(P.ring, 700); assert.equal(P.oursGrains, 60)
  stub.resetSteps()
  const b = stream.build({ ...meta.object, name: 'low', pos: [0, 0, 0] }, { budget: 6000 })
  assert.equal(count(b), P.total); b.dispose()
})

test('packet-stream: the steps turn the gates on, fill the buffer and move our packet', () => {
  stub.resetSteps()
  const meta = metaOf('packet-stream')
  const b = stream.build({ ...meta.object, name: 's', pos: [1, 2, 3] }, { budget: 300000 })
  assert.deepEqual(b.group.position.toArray(), [1, 2, 3])
  assert.deepEqual([...b.anchors.keys()], ['s-from', 's-to', 's-gate-1', 's-gate-2', 's-buffer'])
  assert.equal(b.anchors.get('s-gate-1').x, -10)
  const [packets, , buffer, ours] = b.group.children
  const u = packets.material.uniforms
  assert.equal(b.frameScale, u.uPixelRatio)
  b.update(0); assert.equal(u.uShow.value, 0)
  stub.setStep('s', 1)
  for (let t = 0.05; t <= 2; t += 0.05) b.update(t)
  near(u.uShow.value, 1); assert.equal(u.uG1T.value, 1e9); assert.equal(u.uG2T.value, 1e9)
  near(buffer.material.uniforms.uOn.value, 0)
  stub.setStep('s', 2); b.update(2.05)
  near(u.uG1T.value, 2.05); assert.equal(u.uG2T.value, 1e9)
  stub.setStep('s', 3); b.update(3)
  near(u.uG1T.value, 2.05, 1e-9); near(u.uG2T.value, 3)
  for (let t = 3.05; t <= 8; t += 0.05) b.update(t)
  assert.ok(buffer.material.uniforms.uOn.value > 0.95, 'the buffer is full')
  near(ours.material.uniforms.uAt.value.x, meta.object.ours[3], 1e-6)
  assert.equal(b.api.busy(), false)
  // back to 1: the gates are off again
  stub.setStep('s', 1); b.update(8.05)
  assert.equal(u.uG1T.value, 1e9); assert.equal(u.uG2T.value, 1e9)
  b.dispose()
  // opened at step 3: the gates have long been on (no burst front), our packet stands at its place
  stub.resetSteps(); stub.setStep('j', 3)
  const j = stream.build({ ...meta.object, name: 'j', pos: [0, 0, 0] }, {})
  j.update(10)
  const uj = j.group.children[0].material.uniforms
  near(uj.uG1T.value, -90); near(uj.uG2T.value, -90)
  near(j.group.children[3].material.uniforms.uAt.value.x, meta.object.ours[3])
  j.dispose()
})

test('packet-stream: no gates, no buffer, no packet of ours: one form', () => {
  stub.resetSteps()
  const b = stream.build({ name: 'bare', pos: [0, 0, 0], from: -5, to: 5 }, {})
  assert.equal(b.group.children.length, 1)
  assert.deepEqual([...b.anchors.keys()], ['bare-from', 'bare-to'])
  stub.setStep('bare', 3); b.update(1); b.update(1.1)
  assert.ok(b.group.children[0].material.uniforms.uShow.value > 0)
  b.dispose()
})

// ---- site-threads ----
test('site-threads: the type, the sites and the marked one', () => {
  assert.deepEqual(types(sites), [['site-threads', 'function', ['pos', 'name']]])
  const meta = metaOf('site-threads'), P = sites.plan(meta.object)
  assert.equal(P.total, meta.budget.grains)
  assert.equal(P.ends.length, 42, 'the marked site is one of the count')
  assert.deepEqual(P.ends[0], meta.object.mark.at)
  assert.deepEqual(P.ends, sites.plan(meta.object).ends, 'the same sites for a seed')
  assert.notDeepEqual(P.ends, sites.plan({ ...meta.object, seed: 7 }).ends)
  for (const e of P.ends.slice(1)) {
    const d = Math.hypot(e[0], e[1] / meta.object.flat, e[2])
    assert.ok(d >= 0.7 * P.R - 1e-9 && d <= 1.15 * P.R + 1e-9, `a site at ${d.toFixed(2)} of a radius ${P.R}`)
  }
  // none marked: the count is all spiral sites; a bad name falls back
  const bare = sites.plan({ sites: 12 })
  assert.equal(bare.ends.length, 12); assert.equal(bare.mark, null)
  assert.equal(sites.plan({ mark: { at: [1, 0, 0], name: 'vilnius' } }).mark.name, 'vilnius')
  assert.equal(sites.plan({ mark: { at: [1, 0, 0], name: '9 lives' } }).mark.name, 'mark')
  // the deck's own places
  const own = sites.plan({ sites: [[1, 0, 0], [0, 2, 0]], mark: { at: [0, 0, 3] } })
  assert.deepEqual(own.ends, [[0, 0, 3], [1, 0, 0], [0, 2, 0]])
  const low = sites.plan(meta.object, 6000)
  assert.ok(low.total <= 6000 && low.ends.length === 42, 'over the budget every site stays, with fewer grains')
})

test('site-threads: only the marked site is the shader\'s site 0', () => {
  stub.resetSteps()
  const meta = metaOf('site-threads'), P = sites.plan(meta.object)
  const b = sites.build({ ...meta.object, name: 'n', pos: [0, 0, 0] }, {})
  const zero = (x) => Array.from(x.group.children[0].geometry.attributes.aSite.array).filter((v) => v === 0).length
  assert.equal(zero(b), P.cloud + P.thread)
  assert.deepEqual([...b.anchors.keys()], ['n-store', 'n-mark'])
  assert.deepEqual(b.anchors.get('n-mark').toArray(), meta.object.mark.at)
  b.dispose()
  const { mark, ...rest } = meta.object
  const c = sites.build({ ...rest, name: 'm', pos: [0, 0, 0] }, {})
  assert.equal(zero(c), 0); assert.deepEqual([...c.anchors.keys()], ['m-store'])
  stub.setStep('m', 3); c.update(1)
  assert.equal(c.group.children[0].material.uniforms.uMarkT.value, 1e9, 'no mark: step 3 is step 2')
  c.dispose()
})

test('site-threads: the steps start the clocks, and a hidden form gathers again', () => {
  stub.resetSteps()
  const meta = metaOf('site-threads')
  const b = sites.build({ ...meta.object, name: 'g', pos: [0, 0, 0] }, {})
  const u = b.group.children[0].material.uniforms
  b.update(0); assert.equal(u.uStoreT.value, 1e9); assert.equal(b.api.busy(), false)
  stub.setStep('g', 1); b.update(1)
  near(u.uStoreT.value, 1); assert.equal(u.uSitesT.value, 1e9); assert.equal(b.api.busy(), true)
  b.update(5); assert.equal(b.api.busy(), false)
  stub.setStep('g', 2); b.update(6); near(u.uSitesT.value, 6); near(u.uStoreT.value, 1)
  stub.setStep('g', 3); b.update(9); near(u.uMarkT.value, 9); near(u.uSitesT.value, 6)
  stub.setStep('g', 2); b.update(10); assert.equal(u.uMarkT.value, 1e9); near(u.uSitesT.value, 6)
  stub.setStep('g', 0); b.update(11); near(u.uHideT.value, 11); assert.equal(b.api.busy(), true)
  b.update(12.5)
  for (const k of ['uStoreT', 'uSitesT', 'uMarkT', 'uHideT']) assert.equal(u[k].value, 1e9, `${k} is cleared`)
  stub.setStep('g', 1); b.update(13); near(u.uStoreT.value, 13)
  // a jump from 1 to 3: the sites have long been out
  stub.setStep('g', 3); b.update(14); near(u.uSitesT.value, -86); near(u.uMarkT.value, -86)
  b.dispose()
})

// ---- spark ----
test('spark: the steps, and where a step change sends the dot', () => {
  assert.deepEqual(types(spark), [['spark', 'function', ['pos', 'name']]])
  assert.deepEqual(spark.stepsOf({}), [null, { at: [0, 0, 0], from: null, glide: 2.5 }])
  const S = spark.stepsOf({ steps: [null, { at: [1, 2, 3] }, { at: [4, 0, 0], from: [9, 9, 9], glide: 4 }, 'x'] })
  assert.equal(S[0], null); assert.equal(S[3], null)
  assert.deepEqual(S[2], { at: [4, 0, 0], from: [9, 9, 9], glide: 4 })
  assert.equal(spark.move(null, { cur: [0, 0, 0], show: 1, jump: false }), null)
  // not shown yet: it appears at its place; shown: it glides from where it is; a jump: it is there at once
  assert.deepEqual(spark.move(S[1], { cur: [7, 7, 7], show: 0, jump: false }), { to: [1, 2, 3], from: [1, 2, 3], glide: 0.01 })
  assert.deepEqual(spark.move(S[1], { cur: [7, 7, 7], show: 1, jump: false }), { to: [1, 2, 3], from: [7, 7, 7], glide: 2.5 })
  assert.equal(spark.move(S[1], { cur: [7, 7, 7], show: 1, jump: true }).glide, 0.01)
  // a step with its own `from` always starts there
  assert.deepEqual(spark.move(S[2], { cur: [7, 7, 7], show: 1, jump: true }), { to: [4, 0, 0], from: [9, 9, 9], glide: 4 })
})

test('spark: the dot comes up at its place and glides to the next', () => {
  stub.resetSteps()
  const meta = metaOf('spark')
  const b = spark.build({ ...meta.object, name: 'd', pos: [0, 0, 0] }, {})
  assert.equal(count(b), meta.budget.grains)
  const u = b.group.children[0].material.uniforms
  b.update(0); assert.equal(u.uShow.value, 0)
  stub.setStep('d', 1)
  for (let t = 0.05; t <= 1.5; t += 0.05) b.update(t)
  near(u.uShow.value, 1); assert.deepEqual(u.uAt.value.toArray(), [0, 0, 0]); assert.equal(b.api.busy(), false)
  stub.setStep('d', 2); b.update(1.55); assert.equal(b.api.busy(), true)
  b.update(2.8)
  assert.ok(u.uAt.value.x > 0.5 && u.uAt.value.x < 2.5, 'half way')
  for (let t = 2.85; t <= 4.2; t += 0.05) b.update(t)
  const at = u.uAt.value.toArray(); near(at[0], 3, 1e-6); near(at[1], 1.2, 1e-6)
  stub.setStep('d', 0)
  for (let t = 4.25; t <= 5.5; t += 0.05) b.update(t)
  assert.equal(u.uShow.value, 0)
  b.dispose()
})

// ---- the review of 31 Dec 2026: large inputs, no budget, bad places, busy, a step after dispose ----
const TIER3 = 30000   // the stage's budget for a form at tier 3 (packages/stage/stage/budget.js FORM_BUDGET)

test('packet-stream: a slip of a few zeros keeps to the budget, at tier 3 and with none said', () => {
  const meta = metaOf('packet-stream')
  const cases = [{ packets: 1e5 }, { grains: 1e5 }, { buffer: { ...meta.object.buffer, grains: 1e6 } }, { packets: 1e9 }, { packets: 1e9, grains: 1e9 }, { packets: NaN, grains: -3 }]
  for (const c of cases) {
    for (const budget of [TIER3, 6000, 1500, 100]) {
      const P = stream.plan({ ...meta.object, ...c }, budget)
      assert.ok(P.total <= budget, `${JSON.stringify(c)} at ${budget}: ${P.total} grains`)
      assert.ok(P.packets >= 1 && P.grains >= 1 && P.buffer.grains >= 1)
    }
    // no budget said (a builder made outside a stage) is tier 0's 300 000, as the library's other units; so are
    // Infinity, NaN, 0 and a negative one
    for (const none of [undefined, null, Infinity, NaN, 0, -5]) assert.ok(stream.plan({ ...meta.object, ...c }, none).total <= 300000, `${JSON.stringify(c)} with the budget ${none}`)
  }
  // the fields' own limits, whatever the budget
  const big = stream.plan({ packets: 1e9, grains: 1e9, buffer: { at: 0, grains: 1e9 } }, 1e12)
  assert.deepEqual([big.packets, big.grains, big.buffer.grains], [stream.MAX.packets, stream.MAX.grains, stream.MAX.buffer])
  // one packet left: its grains thin too
  const one = stream.plan({ packets: 1, grains: 200 }, 100)
  assert.equal(one.packets, 1); assert.ok(one.grains <= 100)
  // within the budget nothing is thinned: the preview's object is what it was
  assert.equal(stream.plan(meta.object).total, meta.budget.grains)
  assert.equal(stream.plan(meta.object, TIER3).total, meta.budget.grains)
  // and the builder draws what the plan says
  stub.resetSteps()
  const b = stream.build({ ...meta.object, name: 'huge', pos: [0, 0, 0], packets: 1e9, grains: 1e5 }, { budget: TIER3 })
  assert.ok(count(b) <= TIER3); b.dispose()
  const n = stream.build({ ...meta.object, name: 'nobudget', pos: [0, 0, 0], packets: 1e9 }, {})
  assert.ok(count(n) <= 300000); n.dispose()
})

test('packet-stream: `to` must be past `from`, and the error names the object', () => {
  assert.throws(() => stream.plan({ name: 'flow', from: 3, to: 3 }), /packet-stream "flow".*`to` \(3\) must be greater than `from` \(3\)/)
  assert.throws(() => stream.plan({ name: 'flow', from: 5, to: -5 }), /packet-stream "flow"/)
  stub.resetSteps()
  assert.throws(() => stream.build({ name: 'back', pos: [0, 0, 0], from: 2, to: 1 }, {}), /packet-stream "back"/)
  // a negative alpha or size draws nothing rather than something odd
  const P = stream.plan({ alpha: -1, size: -2 })
  assert.equal(P.alpha, 0); assert.equal(P.size, 0)
})

test('packet-stream: busy through a gate\'s ramp, the buffer\'s rise and our packet\'s glide', () => {
  stub.resetSteps()
  const meta = metaOf('packet-stream')
  const b = stream.build({ ...meta.object, name: 'q', pos: [0, 0, 0] }, {})
  const run = (from, to) => { for (let t = from; t <= to + 1e-9; t += 0.05) b.update(t) }
  b.update(0); assert.equal(b.api.busy(), false, 'hidden')
  stub.setStep('q', 1); run(0.05, 0.5); assert.equal(b.api.busy(), true, 'fading in')
  // step 1 moves our packet from -27 to -26 over 3.5 s
  run(0.55, 3.4); assert.equal(b.api.busy(), true, 'shown, our packet still gliding')
  run(3.45, 4); assert.equal(b.api.busy(), false)
  // step 2: the gate's ring comes up over 1 s, our packet glides for 3.5 s
  stub.setStep('q', 2); run(4.05, 4.5); assert.equal(b.api.busy(), true, 'the gate ramping')
  run(4.55, 7.4); assert.equal(b.api.busy(), true, 'the glide outlasts the ramp')
  run(7.45, 8); assert.equal(b.api.busy(), false)
  // step 3: the buffer rises
  stub.setStep('q', 3); run(8.05, 8.3); assert.equal(b.api.busy(), true)
  run(8.35, 13); assert.equal(b.api.busy(), false)
  // back to 2: the buffer falls; our packet glides back
  stub.setStep('q', 2); run(13.05, 13.5); assert.equal(b.api.busy(), true, 'the buffer falling')
  run(13.55, 18); assert.equal(b.api.busy(), false)
  b.dispose()
  // no packet of ours, no buffer: a gate's ramp alone
  stub.resetSteps()
  const g = stream.build({ name: 'r', pos: [0, 0, 0], from: -5, to: 5, gates: [0] }, {})
  g.update(0); stub.setStep('r', 1); for (let t = 0.05; t <= 2; t += 0.05) g.update(t)
  assert.equal(g.api.busy(), false)
  stub.setStep('r', 2); g.update(2.05); g.update(2.5); assert.equal(g.api.busy(), true)
  g.update(3.2); assert.equal(g.api.busy(), false)
  g.dispose()
})

test('packet-stream: a scheduled step starts its clock when it was due; a step after dispose is not heard', () => {
  stub.resetSteps()
  const meta = metaOf('packet-stream')
  const b = stream.build({ ...meta.object, name: 'w', pos: [0, 0, 0] }, {})
  const u = b.group.children[0].material.uniforms
  b.update(0); stub.setStep('w', 1); b.update(1)
  stub.setStep('w', 2, { at: 1.5 }); b.update(2)
  near(u.uG1T.value, 1.5)
  b.dispose()
  stub.setStep('w', 3); b.update(3); b.update(3.1)
  assert.equal(u.uG2T.value, 1e9, 'the second gate stayed off')
})

test('site-threads: many sites keep to the budget, at tier 3 and with none said', () => {
  for (const budget of [TIER3, 3000, 100, 2]) {
    const P = sites.plan({ sites: 100000 }, budget)
    assert.ok(P.total <= budget, `100 000 sites at ${budget}: ${P.total} grains`)
    assert.ok(P.ends.length >= 1 && P.ends.length <= sites.MAX_SITES)
  }
  assert.equal(sites.plan({ sites: 100000 }, 1e9).ends.length, sites.MAX_SITES)
  assert.equal(sites.plan({ sites: 100000, mark: { at: [1, 2, 3] } }, 1e9).ends.length, sites.MAX_SITES, 'the marked site is one of them')
  for (const none of [undefined, null, Infinity, NaN, 0, -5]) assert.ok(sites.plan({ sites: 100000, storeGrains: 1e9, cloud: 1e6, thread: 1e6 }, none).total <= 300000)
  // a list of places is cut at the same count, the marked site kept
  const list = sites.plan({ sites: Array.from({ length: 1000 }, (_, i) => [i, 0, 0]), mark: { at: [0, 9, 0] } }, 1e9)
  assert.equal(list.ends.length, sites.MAX_SITES); assert.deepEqual(list.ends[0], [0, 9, 0])
  // under a budget too small for a grain of each a site, the marked site is the last to go
  assert.deepEqual(sites.plan({ sites: 50, mark: { at: [0, 9, 0] } }, 4).ends[0], [0, 9, 0])
  // within the budget nothing is thinned
  const meta = metaOf('site-threads')
  assert.equal(sites.plan(meta.object).total, meta.budget.grains); assert.equal(sites.plan(meta.object, TIER3).total, meta.budget.grains)
  stub.resetSteps()
  const b = sites.build({ name: 'many', pos: [0, 0, 0], sites: 100000 }, { budget: TIER3 })
  assert.ok(count(b) <= TIER3); b.dispose()
})

test('site-threads: a mark named as one of the unit\'s own pins is refused; bad places and sizes are made safe', () => {
  assert.throws(() => sites.plan({ name: 'net', mark: { at: [1, 0, 0], name: 'store' } }), /site-threads "net": mark.name "store"/)
  assert.throws(() => sites.plan({ name: 'net', mark: { at: [1, 0, 0], name: 'site-3' } }), /site-threads "net"/)
  assert.equal(sites.plan({ mark: { at: [1, 0, 0], name: 'site-b' } }).mark.name, 'site-b')
  const P = sites.plan({ sites: [[NaN, 'x', Infinity], [1, 2, 3]], size: -4, mark: { at: [Infinity, 1, null] } })
  assert.deepEqual(P.ends, [[0, 1, 0], [0, 0, 0], [1, 2, 3]]); assert.equal(P.size, 0)
})

test('site-threads: busy through the marked thread and its site turning hot; a scheduled step; a step after dispose', () => {
  stub.resetSteps()
  const meta = metaOf('site-threads')
  const b = sites.build({ ...meta.object, name: 'h', pos: [0, 0, 0] }, {})
  const u = b.group.children[0].material.uniforms
  b.update(0); stub.setStep('h', 1); b.update(1); stub.setStep('h', 2); b.update(6); b.update(9)
  assert.equal(b.api.busy(), false)
  stub.setStep('h', 3); b.update(9.1); assert.equal(b.api.busy(), true, 'the thread turning')
  b.update(11.5); assert.equal(b.api.busy(), true, 'the site turning (2.2 to 3.2 s after the step)')
  b.update(12.4); assert.equal(b.api.busy(), false)
  // back to 2 and on to 3 by a scheduled step: the clock is when it was due
  stub.setStep('h', 2); b.update(13); stub.setStep('h', 3, { at: 13.25 }); b.update(13.5)
  near(u.uMarkT.value, 13.25)
  b.dispose()
  stub.setStep('h', 0); b.update(14); b.update(16)
  assert.equal(u.uHideT.value, 1e9, 'a step after dispose is not heard'); near(u.uMarkT.value, 13.25)
  // no mark: step 3 keeps nothing busy
  stub.resetSteps()
  const { mark, ...rest } = meta.object
  const c = sites.build({ ...rest, name: 'k', pos: [0, 0, 0] }, {})
  c.update(0); stub.setStep('k', 2); c.update(1); c.update(9); stub.setStep('k', 3); c.update(9.1)
  assert.equal(c.api.busy(), false); c.dispose()
})

test('spark: busy through its fade; a scheduled step; a step after dispose; a negative size', () => {
  stub.resetSteps()
  const meta = metaOf('spark')
  const b = spark.build({ ...meta.object, name: 'e', pos: [0, 0, 0], size: -3 }, {})
  const u = b.group.children[0].material.uniforms
  assert.equal(u.uSize.value, 0)
  b.update(0); assert.equal(b.api.busy(), false)
  stub.setStep('e', 1); b.update(0.05); b.update(0.4); assert.equal(b.api.busy(), true, 'fading in')
  for (let t = 0.45; t <= 1.5; t += 0.05) b.update(t)
  assert.equal(b.api.busy(), false)
  // a scheduled glide is timed from when it was due: 2.5 s from 1.5, so over at 4.0, not at 4.5
  stub.setStep('e', 2, { at: 1.5 }); b.update(2); b.update(3.9); assert.equal(b.api.busy(), true)
  b.update(4.05); assert.equal(b.api.busy(), false); near(u.uAt.value.x, 3, 1e-6)
  stub.setStep('e', 0); b.update(4.1); b.update(4.3); assert.equal(b.api.busy(), true, 'fading out')
  for (let t = 4.35; t <= 5.5; t += 0.05) b.update(t)
  assert.equal(b.api.busy(), false)
  b.dispose()
  stub.setStep('e', 1); for (let t = 5.55; t <= 7; t += 0.05) b.update(t)
  assert.equal(u.uShow.value, 0, 'a step after dispose is not heard')
})
