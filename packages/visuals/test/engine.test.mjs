// The visual engine (lib/engine/): the schema's errors, the compiler's determinism and lock, the stale-compile
// check, the path generators, and lhc-fcc-rings 1.0.1 against the hand-written builder of 1.0.0
// (test/fixtures/lhc-fcc-rings-1.0.0/, verbatim from visuals-v0.9.0): the same grains bit for bit at every tier,
// and the same uniforms, group pose and anchors frame by frame through its steps. No GPU, no browser: the stage
// builders run in Node with three and a stand-in for slidev-addon-stage (test/helpers/).
import test from 'node:test'
import assert from 'node:assert/strict'
import { register } from 'node:module'
import { createHash } from 'node:crypto'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, copyFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { stringify } from 'yaml'
import { ROOT, problems, loadVisuals } from '../lib/manifest.mjs'
import { compileScene, compiledFiles, checkCompiled, validateSpec, loadSpec, writeCompiled, CompileError, setHash, fetchFiles } from '../lib/engine/compile.mjs'
import { concat } from '../lib/engine/grainset.js'
import { seeded, partSeed } from '../lib/engine/rng.mjs'
import { rgb } from '../lib/engine/color.js'
import { evaluate } from '../lib/engine/expr.js'
import { expandPath, expandPresets } from '../lib/engine/paths.js'
import { resolve, grainsOf, TIER_BUDGETS } from '../lib/engine/scene.js'
import { machine } from '../lib/engine/steps.js'

const url = (p) => pathToFileURL(join(ROOT, p)).href
register(url('test/helpers/stage-hooks.mjs'), { data: { stub: url('test/helpers/stage-stub.mjs'), three: import.meta.resolve('three') } })

const RINGS = join(ROOT, 'lhc-fcc-rings')
const tmp = () => mkdtempSync(join(tmpdir(), 'engine-'))
const bytes = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength)
const same = (a, b, what) => { assert.equal(a.length, b.length, `${what}: length`); assert.ok(bytes(a).equals(bytes(b)), `${what}: not the same bytes`) }

// A small spec of its own, with an inline input: a unit in a temp folder.
function unit(spec, files = {}) {
  const dir = join(tmp(), spec.id)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'scene.yaml'), typeof spec === 'string' ? spec : stringify(spec))
  for (const [f, text] of Object.entries(files)) writeFileSync(join(dir, f), text)
  return dir
}
const base = () => ({
  spec: 1, id: 'demo-scene', version: '0.1.0', title: 'A demo', licence: 'CC0', credit: 'none', type: 'demo-scene', name: 'demo', seed: 3,
  inputs: { pts: { data: { c: [1, 2], r: 4 }, licence: 'CC0', provenance: 'made up for the test' } },
  params: { size: 2 },
  parts: [
    { id: 'core', role: 'principle', form: 'cluster', at: 'pts.c', sigma: 0.2, count: 500, size: '$size', color: '#ffffff' },
    { id: 'rim', role: 'context', form: 'ring', centre: 'pts.c', radius: 'pts.r', count: 800, color: '#88aaff', alpha: 0.4 },
  ],
  anchors: { mid: { map: 'pts.c', y: 0 } },
  steps: { 0: { show: 'none' }, 1: { show: 'all' } },
  presets: { look: { at: [0, 0, 0], dist: 20, yaw: 10, pitch: 20, note: 'the look' }, near: { at: [1, 0, 2], dist: 8, yaw: 40, pitch: 10, note: 'close' } },
  budget: { grains: 1300, drawCalls: 1, frameMs: 2 },
})
const compileErrors = (dir) => { try { compileScene(dir); return [] } catch (e) { if (e instanceof CompileError) return e.problems; throw e } }

// ---- the schema -------------------------------------------------------------------------------------

test('the schema: the migrated spec passes; atmosphere, an unknown form and a bad id are refused, each by name', () => {
  assert.deepEqual(validateSpec(loadSpec(RINGS).spec), [])
  const s = base()
  s.parts[0].role = 'atmosphere'
  s.parts[1].form = 'nebula'
  s.parts.push({ id: 'Bad-Id', role: 'principle', form: 'cluster', at: [0, 0], sigma: 1, count: 1 })
  const p = validateSpec(s)
  assert.ok(p.some((x) => /^parts\[0\] \(core\)\.role: 'atmosphere' is not one of principle, context, label/.test(x)), p.join('\n'))
  assert.ok(p.some((x) => /^parts\[1\] \(rim\)\.form: 'nebula' is not one of polylines, disc-fill, ring, column, cluster/.test(x)), p.join('\n'))
  assert.ok(p.some((x) => /^parts\[2\] \(Bad-Id\)\.id: 'Bad-Id' is not a part id/.test(x)), p.join('\n'))
  assert.ok(!p.some((x) => /unknown field/.test(x)), 'a part with an unknown form is not also told its fields are unknown')
})

test('the schema: an unknown field names what the form takes; a missing one, a bad colour and a stray top-level key are named', () => {
  const s = base()
  s.parts[1].colour = '#fff'
  delete s.parts[0].count
  s.parts[0].color = 'white'
  s.atmosphere = true
  const p = validateSpec(s)
  assert.ok(p.some((x) => /^parts\[1\] \(rim\): unknown field 'colour' \(form ring takes centre, radius, count, y, dash, jitter, color, alpha, size;/.test(x)), p.join('\n'))
  assert.ok(p.some((x) => /^parts\[0\] \(core\): missing 'count'/.test(x)), p.join('\n'))
  assert.ok(p.some((x) => /^parts\[0\] \(core\)\.color: "white" is not a colour '#rrggbb'/.test(x)), p.join('\n'))
  assert.ok(p.some((x) => /^the spec: unknown field 'atmosphere'/.test(x)), p.join('\n'))
})

test('the compiler: a reference that leads nowhere, an unknown part in a step and a changed input are refused', () => {
  const s = base()
  s.parts[0].size = '$sizes'
  s.steps[2] = { show: ['core', 'halo'] }
  const p = compileErrors(unit(s))
  assert.ok(p.some((x) => /steps\.2\.show: no part 'halo'/.test(x)), p.join('\n'))
  s.steps[2] = { show: ['core'] }
  assert.deepEqual(compileErrors(unit(s)), ["parts[0] (core).size: no param or let '$sizes'"])
  const t = base()
  t.inputs = { pts: { path: 'pts.json', sha256: 'a'.repeat(64), licence: 'CC0', provenance: 'test' } }
  assert.match(compileErrors(unit(t, { 'pts.json': '{"c":[1,2],"r":4}' }))[0], /^inputs\.pts: pts\.json is not the file its sha256 pins/)
})

// ---- the compiler -----------------------------------------------------------------------------------

test('compile: twice the same lock and the same files; the committed lhc-fcc-rings files are a fresh compile', () => {
  const a = compileScene(RINGS), b = compileScene(RINGS)
  assert.deepEqual(a.lock, b.lock)
  assert.deepEqual(compiledFiles(a), compiledFiles(b))
  const { ok, files } = checkCompiled(RINGS)
  assert.deepEqual(files, { 'scene.json': 'same', 'scene.lock.json': 'same', 'visual.json': 'same' })
  assert.ok(ok)
  // the lock: every tier's total is its parts' sum, each part's hash its grains'
  for (const [tier, t] of Object.entries(a.lock.tiers)) {
    assert.equal(t.total, Object.values(t.parts).reduce((s, x) => s + x.grains, 0))
    for (const part of a.grains[tier]) assert.equal(t.parts[part.id].sha256, setHash(part.set))
  }
  assert.equal(a.lock.source, createHash('sha256').update(readFileSync(join(RINGS, 'scene.yaml'))).digest('hex'))
})

test('compile: the generated visual.json keeps every field a talk and the library read (object, presets, steps) as 1.0.0 had them', () => {
  const old = JSON.parse(readFileSync(join(ROOT, 'test/fixtures/lhc-fcc-rings-1.0.0/visual.json'), 'utf8'))
  const now = JSON.parse(readFileSync(join(RINGS, 'visual.json'), 'utf8'))
  for (const k of ['id', 'title', 'builders', 'licence', 'credit', 'inputs', 'data', 'object', 'steps', 'name', 'presets', 'usedBy']) assert.deepEqual(now[k], old[k], k)
  assert.equal(now.version, '1.0.1')
  assert.equal(now.spec, 'scene.yaml')
  assert.deepEqual(problems({ ...now, dir: RINGS }), [])
})

test('stale: a scene.yaml edited after its compile is caught by validate and by compile --check', () => {
  const dir = join(tmp(), 'lhc-fcc-rings')
  mkdirSync(join(dir, 'input'), { recursive: true })
  for (const f of ['scene.yaml', 'scene.json', 'scene.lock.json', 'visual.json', 'input/accel_map.json']) copyFileSync(join(RINGS, f), join(dir, f))
  const v = () => ({ ...JSON.parse(readFileSync(join(dir, 'visual.json'), 'utf8')), dir })
  assert.deepEqual(problems(v()), [])
  writeFileSync(join(dir, 'scene.yaml'), readFileSync(join(dir, 'scene.yaml'), 'utf8') + '# an edit\n')
  const p = problems(v())
  for (const f of ['visual.json', 'scene.json', 'scene.lock.json']) assert.ok(p.some((x) => x.startsWith(`${f} is stale`)), `${f}: ${p.join('; ')}`)
  const c = checkCompiled(dir)
  assert.equal(c.ok, false)
  assert.equal(c.files['scene.lock.json'], 'differs')
  writeCompiled(dir, c.res)
  assert.deepEqual(problems(v()), [])
  // a hand-written visual.json beside a scene.yaml
  const { spec: _s, source: _h, ...hand } = v()
  assert.match(problems(hand).join(), /has a scene\.yaml, but its visual\.json was not generated from it/)
})

test('rng: mulberry32 as the builders drew it; `rng: part` keeps a part\'s grains when another is added', () => {
  const { random, gauss } = seeded(7)
  assert.deepEqual([random(), random(), random(), gauss()].map((x) => x.toFixed(10)), ['0.0117047532', '0.0619582576', '0.9769076328', '-0.8385722172'])
  assert.equal(partSeed(7, 'beams'), partSeed(7, 'beams'))
  assert.notEqual(partSeed(7, 'beams'), partSeed(7, 'fcc'))
  const a = compileScene(unit(base()))
  const s = base(); s.parts.unshift({ id: 'extra', role: 'context', form: 'disc-fill', radius: 3, count: 100 })
  const b = compileScene(unit(s))
  for (const id of ['core', 'rim']) assert.equal(b.lock.tiers[0].parts[id].sha256, a.lock.tiers[0].parts[id].sha256, id)
})

test('colour: the engine\'s linear colours are three.js\'s', async () => {
  const { Color } = await import('three')
  for (const hex of ['#9cc4ff', '#ffffff', '#ff9a5c', '#8fa8e8', '#000000', '#0a0b0c', '#d8dde6', '#fa3']) {
    const c = new Color(hex)
    assert.deepEqual(rgb(hex), [c.r, c.g, c.b], hex)
  }
})

test('expressions: left to right in doubles, references, input paths, and the first defined of `or`', () => {
  const ctx = { vars: { pi: Math.PI, d: 0.08, lhc: 100, turn: { deg: 7 } }, inputs: { map: { km: 4.22, rings: [{ c: [4.322, -16.247], r: 14.435 }] } } }
  assert.equal(evaluate({ mul: ['-$lhc', '$d'] }, ctx), -(100) * 0.08)
  assert.equal(evaluate({ mul: [{ div: [3.5, 8] }, '$pi', 2] }, ctx), 3.5 / 8 * Math.PI * 2)
  assert.deepEqual(evaluate({ circle: ['map.rings.0.c', 'map.rings.0.r', -0.35] }, ctx), [4.322 + 14.435 * Math.cos(-0.35), -16.247 + 14.435 * Math.sin(-0.35)])
  assert.equal(evaluate('-map.km', ctx), -4.22)
  assert.equal(evaluate({ or: ['$turn.pivot', 'centre'] }, ctx), 'centre')
  assert.equal(evaluate('all', ctx), 'all')
  assert.throws(() => evaluate('map.nothing.here', ctx), /map\.nothing\.here/)
})

// ---- camera paths -----------------------------------------------------------------------------------

test('paths: ease-out starts on `from` at speed (its first key twice at 0 s), keys evenly spaced, at rest on `to`', () => {
  const presets = { look: { at: [10.56, -10.024, 44.912], dist: 61.317, yaw: 20.478, pitch: 31.384, note: 'rest' }, 'clip-end': { at: [10.41, -8.124, 35.181], dist: 70.114, yaw: 4.557, pitch: 47.576, note: 'end' } }
  const path = expandPath({ recipe: 'ease-out', from: 'clip-end', to: 'look', over: 24, keys: 20, lead: 1.2 }, presets)
  assert.equal(path.length, 22)
  const [k0, k1] = path
  assert.equal(k0[0], 0); assert.equal(k1[0], 0)
  assert.deepEqual(k1[1], { at: [10.41, -8.124, 35.181], dist: 70.114, yaw: 4.557, pitch: 47.576 })
  assert.ok(k0[1].yaw < k1[1].yaw && k0[1].dist > k1[1].dist, 'the lead key lies before `from`, on the way in')
  const ts = path.slice(1).map((k) => k[0])
  for (let i = 1; i < ts.length; i++) assert.ok(Math.abs(ts[i] - ts[i - 1] - 1.2) < 1e-9, `key ${i}`)
  assert.deepEqual(path.at(-1), [24, { at: [10.56, -10.024, 44.912], dist: 61.317, yaw: 20.478, pitch: 31.384 }])
  // slowing: each step shorter than the one before
  const dy = path.slice(2).map((k, i) => k[1].yaw - path[i + 1][1].yaw)
  for (let i = 1; i < dy.length; i++) assert.ok(dy[i] <= dy[i - 1] + 1e-9)
  // the preset takes the path's last pose
  const out = expandPresets({ ...presets, after: { path: { recipe: 'ease-out', from: 'clip-end', to: 'look', over: 24 }, steps: { rings: 2 }, note: 'hand-off' } })
  assert.deepEqual({ at: out.after.at, dist: out.after.dist, yaw: out.after.yaw, pitch: out.after.pitch }, path.at(-1)[1])
  assert.equal(out.after.path.length, 21, 'no lead: one key at 0 s')
  assert.deepEqual(out.look, presets.look)
})

test('paths: orbit, dolly and journey; a generated path in a spec is expanded in scene.json and visual.json', () => {
  const presets = { a: { at: [0, 0, 0], dist: 10, yaw: 0, pitch: 10, note: 'a' }, b: { at: [2, 0, 0], dist: 5, yaw: 90, pitch: 30, note: 'b' } }
  const orbit = expandPath({ recipe: 'orbit', around: 'a', deg: 30, period: 60, keys: 6 }, presets)
  assert.deepEqual(orbit.map((k) => [k[0], k[1].yaw]), [[0, 0], [10, 5], [20, 10], [30, 15], [40, 20], [50, 25], [60, 30]])
  const dolly = expandPath({ recipe: 'dolly', from: 'a', to: 'b', over: 4, keys: 4 }, presets)
  assert.deepEqual(dolly[0][1], { at: [0, 0, 0], dist: 10, yaw: 0, pitch: 10 }); assert.deepEqual(dolly.at(-1)[1], { at: [2, 0, 0], dist: 5, yaw: 90, pitch: 30 })
  const j = expandPath({ recipe: 'journey', stops: ['a', 'b', 'a'], over: 2, dwell: 1, keys: 4 }, presets)
  assert.equal(j.length, 1 + 2 + 2 * (4 + 2))   // the start held, then each leg's keys and its hold
  assert.deepEqual(j.at(-1)[1], j[0][1])
  assert.throws(() => expandPath({ recipe: 'orbit', around: 'nowhere', deg: 1, period: 1 }, presets), /no preset 'nowhere'/)
  const s = base()
  s.presets.drift = { path: { recipe: 'orbit', around: 'look', deg: 20, period: 40 }, note: 'drifting' }
  const r = compileScene(unit(s))
  assert.equal(r.scene.presets.drift.path.length, 25)
  assert.deepEqual(r.visual.presets.drift, r.scene.presets.drift)
  s.presets.drift.path.recipe = 'spiral'
  assert.ok(validateSpec(s).some((x) => /presets\.drift\.path\.recipe: 'spiral' is not one of ease-out, orbit, dolly, journey/.test(x)), validateSpec(s).join('\n'))
})

// ---- steps ------------------------------------------------------------------------------------------

test('steps: a timeline brings its parts up in order and is busy until the last; parts named in a state', () => {
  const s = base()
  s.steps = { 0: { show: 'none' }, 1: { show: ['rim'] }, 2: { show: 'all', timeline: [{ at: 0, show: 'rim', over: 0 }, { at: 1, show: 'core', over: 2 }] } }
  const R = resolve(compileScene(unit(s)).scene), m = machine(R), st = { step: 1, prev: 0, fresh: true }
  assert.equal(m.perPart, true)
  let f
  for (let t = 0; t <= 2; t += 0.1) f = m.tick(t, st)
  assert.deepEqual([...f.levels], [0, 1])
  Object.assign(st, { step: 2, prev: 1, fresh: true })
  f = m.tick(3, st)
  // the parts in the spec's order: core, rim
  assert.ok(m.busy(3)); assert.equal(f.levels[1], 1, 'rim at once'); assert.equal(f.levels[0], 0, 'core from 1 s')
  f = m.tick(5, st); assert.equal(f.levels[0], 0.5)
  f = m.tick(6.01, st); assert.equal(f.levels[0], 1); assert.ok(!m.busy(6.01))
})

// ---- lhc-fcc-rings 1.0.1 against 1.0.0 --------------------------------------------------------------

const FIXTURE = join(ROOT, 'test/fixtures/lhc-fcc-rings-1.0.0')
async function oldBuilder() {
  // the fixture is visuals-v0.9.0's file byte for byte; its imports pointed at where they are
  assert.equal(createHash('sha256').update(readFileSync(join(FIXTURE, 'builder.js'))).digest('hex'), 'ab859d587bbf42927f82c0f5d42888aaaeeff5d25205c05b070242b2d1ff420d')
  const src = readFileSync(join(FIXTURE, 'builder.js'), 'utf8')
    .replace("'./visual.json'", `'${pathToFileURL(join(FIXTURE, 'visual.json')).href}'`)
    .replace("'./input/accel_map.json'", `'${url('lhc-fcc-rings/input/accel_map.json')}'`)
    .replaceAll("'../lib/", `'${url('lib')}/`)
  const f = join(tmp(), 'builder.mjs'); writeFileSync(f, src)
  return import(pathToFileURL(f).href)
}
const builderOf = (mod) => { let b; mod.install((type, fn, opts) => { b = { type, fn, opts } }); return b }

test('lhc-fcc-rings: the spec\'s grains are 1.0.0\'s builder\'s, bit for bit, at every tier', async () => {
  const old = builderOf(await oldBuilder()), res = compileScene(RINGS)
  for (const [tier, budget] of TIER_BUDGETS.entries()) {
    const A = old.fn({ name: 'rings' }, { budget }).group.children[0].geometry.attributes
    const set = concat(res.grains[tier].map((p) => p.set)), n = set.count
    assert.equal(A.aKind.count, n, `tier ${tier}: grains`)
    // 1.0.0 packed a grain as aA: still xyz + alpha, a beam's angle, offset, height, direction
    const aA = new Float32Array(4 * n)
    for (let i = 0; i < n; i++) {
      if (set.motion[i]) aA.set(set.m.subarray(4 * i, 4 * i + 4), 4 * i)
      else { aA.set(set.position.subarray(3 * i, 3 * i + 3), 4 * i); aA[4 * i + 3] = set.alpha[i] }
    }
    same(A.aA.array, aA, `tier ${tier} aA`)
    same(A.aCol.array, set.color, `tier ${tier} aCol`)
    same(A.aSeed.array, set.seed, `tier ${tier} aSeed`)
    same(A.aSize.array, set.size, `tier ${tier} aSize`)
    same(A.aKind.array, Float32Array.from(set.motion), `tier ${tier} aKind`)
  }
})

test('lhc-fcc-rings: the stage builder of 1.0.1 is 1.0.0\'s: its attributes, uniforms, anchors, and every frame through its steps', async () => {
  const stub = await import(url('test/helpers/stage-stub.mjs'))
  const old = builderOf(await oldBuilder()), neu = builderOf(await import(url('lhc-fcc-rings/builder.js')))
  assert.equal(neu.type, old.type); assert.deepEqual(neu.opts, old.opts)
  for (const o of [{ name: 'rings' }, { name: 'rings', pos: [1000, 0, 0], scale: 2.5, fccColor: '#ffaa00', lap: 9, turn: { deg: 12, period: 50, ease: 6 } }]) {
    stub.resetSteps()
    const a = old.fn(o, { budget: 160000 }), b = neu.fn(o, { budget: 160000 })
    const [pa] = a.group.children, [pb] = b.group.children
    assert.equal(b.group.children.length, 1, 'one draw call')
    const A = pa.geometry.attributes, B = pb.geometry.attributes, n = A.aKind.count
    same(B.aCol.array, A.aCol.array, 'aCol'); same(B.aSeed.array, A.aSeed.array, 'aSeed'); same(B.aSize.array, A.aSize.array, 'aSize')
    same(B.aMotion.array, A.aKind.array, 'aMotion')
    for (let i = 0; i < n; i++) {
      const src = A.aKind.array[i] ? B.aM.array.subarray(4 * i, 4 * i + 4) : [...B.position.array.subarray(3 * i, 3 * i + 3), B.aAlpha.array[i]]
      for (let k = 0; k < 4; k++) if (Math.fround(src[k]) !== A.aA.array[4 * i + k]) assert.fail(`grain ${i}: ${k}`)
      if (A.aKind.array[i]) assert.equal(B.aAlpha.array[i], 0.75)
    }
    const ua = pa.material.uniforms, ub = pb.material.uniforms, [orbA] = ub.uOrbA.value, [orbB] = ub.uOrbB.value
    assert.deepEqual([orbA.x, orbA.y, orbA.z], [ua.uR.value, ua.uY.value, ua.uSpeed.value])
    assert.deepEqual([orbB.x, orbB.y, orbB.z, orbB.w], [0, 0, 0.45, 0.55])
    assert.match(pb.material.vertexShader, /p = vec3\(r \* cos\(ang\), o\.y \+ aM\.z, -r \* sin\(ang\)\);/, 'an orbit round the origin: no centre added')
    assert.equal(pb.material.fragmentShader, pa.material.fragmentShader)
    assert.deepEqual([...b.anchors.keys()], [...a.anchors.keys()])
    for (const [k, p] of a.anchors) assert.deepEqual(b.anchors.get(k).toArray(), p.toArray(), k)
    assert.equal(b.frameScale, ub.uPixelRatio)
    assert.equal(b.group.name, a.group.name); assert.equal(b.group.userData.grains, a.group.userData.grains)
    // the steps: hidden, shown, the swing, back to 1 (it dies away), 2 again, hidden; 30 frames a second
    const plan = [[0, null], [0.5, 1], [6, 2], [130, 1], [140, 2], [150, 0], [160, null]]
    let k = 0
    for (let f = 0; f <= 160 * 30; f++) {
      const t = f / 30
      if (k < plan.length && t >= plan[k][0]) { if (plan[k][1] != null) stub.setStep('rings', plan[k][1]); k++ }
      a.update(t); b.update(t)
      const what = `t ${t.toFixed(3)}`
      assert.equal(ub.uShow.value, ua.uShow.value, `${what}: uShow`)
      assert.equal(ub.uTime.value, ua.uTime.value, `${what}: uTime`)
      assert.equal(b.group.visible, a.group.visible, `${what}: visible`)
      assert.equal(b.group.rotation.y, a.group.rotation.y, `${what}: rotation`)
      assert.deepEqual(b.group.position.toArray(), a.group.position.toArray(), `${what}: position`)
      assert.equal(b.api.busy(), false)
    }
    a.dispose(); b.dispose()
  }
})

test('lhc-fcc-rings: layout(o) gives the anchors 1.0.0\'s layout gave', async () => {
  const old = await oldBuilder(), neu = await import(url('lhc-fcc-rings/builder.js'))
  for (const o of [{}, { scale: 3, depth: 0.1 }]) {
    const a = old.layout(o).anchors, b = neu.layout(o).anchors
    assert.deepEqual(Object.keys(b), Object.keys(a))
    for (const k of Object.keys(a)) assert.deepEqual(b[k].toArray(), a[k].toArray(), k)
  }
  assert.equal(neu.VERSION, '1.0.1')
})

test('every spec unit in the library is a fresh compile', async () => {
  const specs = loadVisuals(ROOT, { kind: 'all' }).filter((v) => v.spec)
  assert.ok(specs.some((v) => v.id === 'lhc-fcc-rings'))
  for (const v of specs) { await fetchFiles(v.dir); assert.ok(checkCompiled(v.dir).ok, `${v.id}: visuals compile ${v.id}`) }   // a data file (globe's) into the cache first
})

test('grains: `thin` and the tier budgets give each tier its count; a part with thin: false keeps its own', () => {
  const s = base(); s.thin = { ref: 300000, power: 1 }; s.parts[0].thin = false
  const R = resolve(compileScene(unit(s)).scene)
  const counts = TIER_BUDGETS.map((budget) => grainsOf(R, { budget }).map((p) => p.set.count))
  assert.deepEqual(counts, [[500, 800], [500, 427], [500, 160], [500, 80]])
})
