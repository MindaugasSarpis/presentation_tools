// globe 2.0.1 (a scene spec: globe/scene.yaml, lib/engine/) against the hand-written builder of 2.0.0
// (test/fixtures/globe-2.0.0/, verbatim from visuals-v0.8.1): the same grains bit for bit at every tier, and the same
// uniforms, pose, busy and pins frame by frame through its steps. No GPU, no browser: both stage builders run in Node
// with three, a stand-in for slidev-addon-stage (test/helpers/) and a fetch that reads the data file from the cache.
import test from 'node:test'
import assert from 'node:assert/strict'
import { register } from 'node:module'
import { createHash } from 'node:crypto'
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { ROOT, problems } from '../lib/manifest.mjs'
import { ensure } from '../lib/data.mjs'
import { compileScene, checkCompiled, fetchFiles } from '../lib/engine/compile.mjs'
import { concat } from '../lib/engine/grainset.js'
import { TIER_BUDGETS, resolve } from '../lib/engine/scene.js'
import { sequence } from '../lib/engine/sequence.js'
import { glslFloat } from '../lib/engine/looks/sphere-head.js'
import { rgb } from '../lib/engine/color.js'

const url = (p) => pathToFileURL(join(ROOT, p)).href
register(url('test/helpers/stage-hooks.mjs'), { data: { stub: url('test/helpers/stage-stub.mjs'), three: import.meta.resolve('three') } })

const GLOBE = join(ROOT, 'globe'), FIXTURE = join(ROOT, 'test/fixtures/globe-2.0.0')
const FILE = 'globe-2.0.0.bin'
const bytes = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength)
const same = (a, b, what) => { assert.equal(a.length, b.length, `${what}: length`); assert.ok(bytes(a).equals(bytes(b)), `${what}: not the same bytes`) }

// the data file, and a fetch (the builders' `fetch(ctx.asset(src))`) that serves it
let BIN = null
async function data() {
  if (!BIN) { await fetchFiles(GLOBE); BIN = await ensure(FILE) }
  globalThis.fetch = async (u) => {
    if (!String(u).endsWith('/' + FILE) && String(u) !== FILE) return { ok: false, status: 404 }
    return { ok: true, arrayBuffer: async () => BIN.buffer.slice(BIN.byteOffset, BIN.byteOffset + BIN.byteLength) }
  }
  return BIN
}
// pins: a window that keeps the last pin event per name
const events = []
globalThis.window = { dispatchEvent: (e) => { events.push(e.detail) } }
globalThis.CustomEvent = class { constructor(type, o) { this.type = type; this.detail = o.detail } }

async function oldBuilder() {
  assert.equal(createHash('sha256').update(readFileSync(join(FIXTURE, 'builder.js'))).digest('hex'), '54781f666f1a50d16baf45bb3f611ac6bc50f9413bc562e8f3e6ed7b58f9370d')
  const src = readFileSync(join(FIXTURE, 'builder.js'), 'utf8')
    .replace("'./visual.json'", `'${pathToFileURL(join(FIXTURE, 'visual.json')).href}'`)
    .replaceAll("'../lib/", `'${url('lib')}/`)
  const f = join(mkdtempSync(join(tmpdir(), 'globe-')), 'builder.mjs'); writeFileSync(f, src)
  return import(pathToFileURL(f).href)
}
const builderOf = (mod) => { let b; mod.install((type, fn, opts) => { b = { type, fn, opts } }); return b }
const settle = async (parts) => { for (let i = 0; i < 200 && !parts.every((p) => p.group.children.length); i++) await new Promise((r) => setTimeout(r, 5)) }
const ctxOf = (tier) => ({ tier, budget: TIER_BUDGETS[tier], asset: (s) => s })

// 2.0.0's three Points by draw order; 2.0.1's two
const oldPoints = (b) => { const by = Object.fromEntries(b.group.children.map((p) => [p.renderOrder, p])); return { earth: by[10], lights: by[11], nodes: by[12] } }
const newPoints = (b) => { const [crisp, glow] = [...b.group.children].sort((x, y) => x.renderOrder - y.renderOrder); return { crisp, glow } }

test('globe: the spec compiles fresh; visual.json keeps every field a talk and the library read as 2.0.0 had them', async () => {
  await data()
  assert.ok(checkCompiled(GLOBE).ok, 'visuals compile globe')
  const old = JSON.parse(readFileSync(join(FIXTURE, 'visual.json'), 'utf8')), now = JSON.parse(readFileSync(join(GLOBE, 'visual.json'), 'utf8'))
  for (const k of ['id', 'title', 'builders', 'licence', 'credit', 'inputs', 'data', 'object', 'steps', 'presets', 'usedBy', 'published']) assert.deepEqual(now[k], old[k], k)
  // 2.0.1 draws 2.0.0's file: the bake writes it under that name; the export's bytes carry the version (its pins moved)
  assert.deepEqual(now.bake, { ...old.bake, outputs: { 'globe.bin': 'globe-2.0.0.bin' } })
  assert.deepEqual({ ...now.export.scienced, sha256: null }, { ...old.export.scienced, sha256: null })
  assert.deepEqual(Object.keys(now.export.scienced.sha256), Object.keys(old.export.scienced.sha256))
  assert.equal(now.version, '2.0.1'); assert.equal(now.spec, 'scene.yaml')
  assert.deepEqual(problems({ ...now, dir: GLOBE }), [])
})

test('globe: the spec\'s grains are 2.0.0\'s builder\'s, bit for bit, at every tier', async () => {
  await data()
  const old = builderOf(await oldBuilder()), res = compileScene(GLOBE)
  for (const tier of [0, 1, 2, 3]) {
    const a = old.fn({ name: 'globe' }, ctxOf(tier)); await settle([a])
    const P = oldPoints(a), parts = Object.fromEntries(res.grains[tier].map((p) => [p.id, p.set]))
    // the Earth: 2.0.0 sent every record and its halo, hiding a lower tier's thinned grains by rank in its shader
    const E = P.earth.geometry.attributes, K = E.aK.array, n = E.position.count
    const thin = [256, 256, 100, 44][tier], thinLine = [256, 256, 64, 32][tier]
    const keep = []
    for (let i = 0; i < n; i++) { const kind = K[4 * i] % 8; if (kind === 4) continue; const line = [0, 2, 5, 7].includes(kind); if (K[4 * i + 3] < (line ? thinLine : thin)) keep.push(i) }
    const pos = new Float32Array(3 * keep.length), k4 = new Uint8Array(4 * keep.length)
    keep.forEach((i, j) => { pos.set(E.position.array.subarray(3 * i, 3 * i + 3), 3 * j); k4.set(K.subarray(4 * i, 4 * i + 4), 4 * j) })
    same(parts.earth.position, pos, `tier ${tier} earth position`); same(parts.earth.extra.aK.array, k4, `tier ${tier} earth aK`)
    const halo = [...Array(n).keys()].filter((i) => K[4 * i] === 4)
    assert.equal(parts.limb.count, halo.length, `tier ${tier}: the limb's grains`)
    same(parts.limb.position, E.position.array.slice(3 * halo[0], 3 * (halo.at(-1) + 1)), `tier ${tier} limb position`)
    same(parts.limb.extra.aK.array, K.slice(4 * halo[0], 4 * (halo.at(-1) + 1)), `tier ${tier} limb aK`)
    // the nodes: institutes, then the arcs' ends
    const N = P.nodes.geometry.attributes, nodes = concat([parts.institutes, parts.ends])
    same(nodes.position, N.position.array, `tier ${tier} node position`); same(nodes.extra.aN.array, N.aN.array, `tier ${tier} aN`); same(nodes.m, N.aM.array, `tier ${tier} aM`)
    // the light: sparks, then each arc's track and packets
    const L = P.lights.geometry.attributes, light = concat([parts.sparks, parts.arcs])
    same(light.position, L.aA.array, `tier ${tier} aA`)
    for (const k of ['aB', 'aP', 'aQ', 'aS']) same(light.extra[k].array, L[k].array, `tier ${tier} ${k}`)
    a.dispose()
  }
})

// the stage builders side by side: 2.0.0's uniforms against 2.0.1's per-part channels
function compare(a, b, what) {
  const P = oldPoints(a), Q = newPoints(b)
  const ue = P.earth.material.uniforms, un = P.nodes.material.uniforms, uc = Q.crisp.material.uniforms, ug = Q.glow.material.uniforms
  const f = Math.fround
  const eq = (x, y, k) => assert.equal(y, f(x), `${what}: ${k}`)
  // crisp: earth, limb; glow: sparks, arcs, institutes, ends
  eq(ue.uShow.value, uc.uLevel.value[0], 'earth level (uShow)'); eq(ue.uShow.value, uc.uLevel.value[1], 'limb level (uShow)'); eq(ue.uLt.value, uc.uLitOn.value[0], 'earth lit (uLt)')
  eq(ue.uInstShow.value, ug.uLevel.value[0], 'sparks level'); eq(ue.uInstT.value, ug.uClock.value[0], 'sparks clock (uInstT)')
  eq(ue.uArcFade.value, ug.uLevel.value[1], 'arcs level'); eq(ue.uArcT.value, ug.uClock.value[1], 'arcs clock (uArcT)')
  eq(ue.uInstShow.value, ug.uLevel.value[2], 'institutes level'); eq(ue.uInstT.value, ug.uClock.value[2], 'institutes clock'); eq(un.uInstDim.value, ug.uDim.value[2], 'institutes dim'); eq(ue.uLt.value, ug.uLitOn.value[2], 'institutes lit')
  eq(ue.uArcFade.value, ug.uLevel.value[3], 'ends level'); eq(ue.uArcT.value, ug.uClock.value[3], 'ends clock')
  assert.deepEqual(uc.uRot.value.elements, ue.uRot.value.elements, `${what}: uRot`)
  assert.equal(uc.uRot, ug.uRot, 'one uRot'); assert.equal(uc.uFar.value, ue.uFar.value, `${what}: uFar`); assert.equal(uc.uTime.value, ue.uTime.value, `${what}: uTime`)
  assert.equal(b.group.visible, a.group.visible, `${what}: visible`)
  assert.equal(b.api.busy(), a.api.busy(), `${what}: busy`)
}
// the constants each program takes, 2.0.0's uniforms against 2.0.1's per part
function constants(a, b, o) {
  const P = oldPoints(a), Q = newPoints(b), ue = P.earth.material.uniforms, un = P.nodes.material.uniforms, ul = P.lights.material.uniforms
  const uc = Q.crisp.material.uniforms, ug = Q.glow.material.uniforms
  for (const [x, y] of [['uSize', 'uSize_0'], ['uNight', 'uNight_0'], ['uThinGain', 'uThinGain_0'], ['uThinInv', 'uThinInv_0'], ['uThinLineGain', 'uThinLineGain_0'], ['uThinLineInv', 'uThinLineInv_0'],
    ['uCoast', 'uGain_0_coast'], ['uLand', 'uGain_0_land'], ['uRelief', 'uRelief_0_land'], ['uGrat', 'uGain_0_graticule'], ['uLake', 'uGain_0_lakes'], ['uOutline', 'uGain_0_outline'], ['uLtLand', 'uGainLit_0_lithuania'], ['uAtmo', 'uAtmo_1'], ['uThinGain', 'uThinGain_1'], ['uSize', 'uSize_1']]) assert.equal(uc[y].value, ue[x].value, `${x} → ${y}`)
  for (const [x, y] of [['uLight', 'uLight_0'], ['uFocus', 'uFocus_0'], ['uColor', 'uColor_0'], ['uHot', 'uHot_0'], ['uLit', 'uLitC_0'], ['uLight', 'uLight_1'], ['uColor', 'uColor_1'], ['uHot', 'uHot_1']]) assert.deepEqual(uc[y].value.toArray(), ue[x].value.toArray(), `${x} → ${y}`)
  for (const k of [2, 3]) { assert.equal(ug[`uCore_${k}`].value, un.uCore.value, `uCore → ${k}`); assert.deepEqual(ug[`uHotC_${k}`].value.toArray(), un.uHot.value.toArray()); assert.deepEqual(ug[`uLitC_${k}`].value.toArray(), un.uLit.value.toArray()) }
  assert.equal(ug.uBeacon_2.value, un.uBeacon.value, 'uBeacon')
  assert.equal(ug.uGain_0.value, ul.uSpark.value, 'uSpark'); assert.equal(ug.uSize_1.value, ul.uArcSize.value, 'uArcSize')
  for (const k of [0, 1]) { assert.deepEqual(ug[`uHotC_${k}`].value.toArray(), ul.uHot.value.toArray()); assert.deepEqual(ug[`uLitC_${k}`].value.toArray(), ul.uLit.value.toArray()) }
  assert.equal(uc.uR.value, ue.uR.value); assert.equal(uc.uZ0.value, ue.uZ0.value); assert.equal(uc.uTwinkle, ue.uTwinkle, 'the stage\'s twinkle')
  assert.equal(b.group.userData.grains, Q.crisp.geometry.attributes.position.count + Q.glow.geometry.attributes.position.count)
  assert.deepEqual(b.group.position.toArray(), a.group.position.toArray(), `${JSON.stringify(o)}: pos`)
}

async function run(o, tier, plan, secs) {
  const stub = await import(url('test/helpers/stage-stub.mjs'))
  const { Vector3, PerspectiveCamera } = await import('three')
  const old = builderOf(await oldBuilder()), neu = builderOf(await import(url('globe/builder.js')))
  stub.resetSteps()
  const a = old.fn(o, ctxOf(tier)), b = neu.fn(o, ctxOf(tier))
  const cam = new PerspectiveCamera(54.8, 16 / 9, 0.1, 500)
  const renderer = { getRenderTarget: () => null, getDrawingBufferSize: (v) => v.set(1600, 900), getContext: () => ({ ALIASED_POINT_SIZE_RANGE: 1, getParameter: () => [1, 1024] }) }
  let k = 0, loadedAt = null
  for (let fr = 0; fr <= secs * 30; fr++) {
    const t = fr / 30
    if (k < plan.length && t >= plan[k][0]) { stub.setStep(o.name || 'globe', plan[k][1]); k++ }
    if (fr === 3) await settle([a, b])   // the data comes in a few frames on, for both
    const pos = new Vector3(Math.sin(t * 0.01) * 2, 1.85, 6.5 + (fr % 300) / 300); cam.position.copy(pos).add(a.group.position); cam.lookAt(a.group.position); cam.updateMatrixWorld()
    a.update(t, cam.position); b.update(t, cam.position)
    if (a.group.children.length && loadedAt == null) { loadedAt = t; constants(a, b, o) }
    if (a.group.children.length) compare(a, b, `${JSON.stringify(o).slice(0, 40)} tier ${tier} t ${t.toFixed(3)}`)
    // the pins, as each draws: the same events
    if (fr % 15 === 0 && a.group.children.length) {
      a.group.updateMatrixWorld(); b.group.updateMatrixWorld()
      events.length = 0
      oldPoints(a).earth.onBeforeRender(renderer, null, cam); const ea = events.slice()
      events.length = 0
      newPoints(b).crisp.onBeforeRender(renderer, null, cam); const eb = events.slice()
      assert.deepEqual(eb, ea, `t ${t}: the pins`)
      assert.equal(newPoints(b).crisp.material.uniforms.uMaxPS.value, oldPoints(a).earth.material.uniforms.uMaxPS.value)
      assert.equal(newPoints(b).crisp.material.uniforms.uView.value, oldPoints(a).earth.material.uniforms.uView.value)
    }
  }
  assert.ok(loadedAt != null, 'the data came in')
  a.dispose(); b.dispose()
}

test('globe: 2.0.1\'s stage builder is 2.0.0\'s frame for frame: hidden, formed at 1, the arcs, back to 1, 2 again, hidden', async () => {
  await data()
  await run({ name: 'globe' }, 0, [[0, 0], [0.5, 1], [20, 2], [45, 1], [47, 2], [70, 0], [72, 1]], 90)
})

test('globe: frame for frame when it forms at step 2 (whole), at tier 2, with a talk\'s own fields', async () => {
  await data()
  await run({ name: 'world', pos: [200, 0, 0], lon: 10, turn: 20, focusLon: 80, instDim: 0.35, sparks: 0.5, arcSize: 1.3, arcs: [{ to: [139.7, 35.7], lift: 0.2 }, { to: [-74, 40.7], dash: true }, { to: [2.35, 48.85] }], tilt: 20, coast: 0.8, atmosphere: 0.7, hub: [6.05, 46.23], instCore: 4 }, 2, [[0.2, 2], [30, 1], [31, 0], [33, 2]], 60)
})

test('globe: frame for frame with a CSS colour name, an integer and the arcs switched off (null, false: 2.0.0\'s `o.arcs || []`)', async () => {
  await data()
  await run({ name: 'globe', color: 'white', hot: 0xeef3ff, lit: 'LightYellow', arcs: null }, 1, [[0.2, 1], [12, 2], [30, 1]], 36)
  await run({ name: 'globe', arcs: false }, 2, [[0.2, 2], [20, 1]], 26)
})

test('globe: a colour that is no colour takes the default: the globe is drawn, busy and visible as with none', async () => {
  await data()
  const neu = builderOf(await import(url('globe/builder.js')))
  const stub = await import(url('test/helpers/stage-stub.mjs'))
  const warned = [], warn = console.warn; console.warn = (...a) => warned.push(a.join(' '))
  try {
    const grains = []
    for (const o of [{}, { color: 'nonsense', hot: '', lit: null }, { color: NaN, hot: {}, lit: [1] }]) {
      stub.resetSteps()
      const b = neu.fn({ name: 'globe', ...o }, ctxOf(0)); await settle([b])
      stub.setStep('globe', 1); b.update(0); b.update(1 / 30)
      grains.push(b.group.userData.grains)
      assert.equal(b.group.visible, true); assert.equal(b.api.busy(), true)
      const uc = newPoints(b).crisp.material.uniforms
      assert.deepEqual(uc.uColor_0.value.toArray(), [...rgb('#c4dcff')], JSON.stringify(o))
      b.dispose()
    }
    assert.deepEqual(grains, [154103, 154103, 154103])
    assert.deepEqual(warned, [])
  } finally { console.warn = warn }
})

test('globe: frame for frame when the data comes after the forming has begun (late: the sequence starts then, whole)', async () => {
  await data()
  const stub = await import(url('test/helpers/stage-stub.mjs'))
  const old = builderOf(await oldBuilder()), neu = builderOf(await import(url('globe/builder.js')))
  stub.resetSteps(); stub.setStep('globe', 1)
  let release
  const gate = new Promise((r) => { release = r })
  const real = globalThis.fetch
  globalThis.fetch = async (u) => { await gate; return real(u) }
  const a = old.fn({ name: 'globe' }, ctxOf(1)), b = neu.fn({ name: 'globe' }, ctxOf(1))
  globalThis.fetch = real
  for (let fr = 0; fr <= 30 * 30; fr++) {
    const t = fr / 30
    if (fr === 90) { release(); await settle([a, b]) }   // 3 s on: 1.5 s after the forming should have begun
    a.update(t); b.update(t)
    assert.equal(b.api.busy(), a.api.busy(), `t ${t}: busy`)
    if (a.group.children.length) compare(a, b, `late t ${t.toFixed(3)}`)
  }
  a.dispose(); b.dispose()
})

test('globe: data later than the timeout: one warning and busy false while it is out, then drawn as 2.0.0 drew it, frame for frame', async () => {
  await data()
  const { FETCH } = await import(url('lib/engine/stage.js'))
  const stub = await import(url('test/helpers/stage-stub.mjs'))
  const old = builderOf(await oldBuilder()), neu = builderOf(await import(url('globe/builder.js')))
  const real = globalThis.fetch, was = FETCH.timeoutMs, warned = [], warn = console.warn
  let release
  const gate = new Promise((r) => { release = r })
  globalThis.fetch = async (u) => { await gate; return real(u) }
  FETCH.timeoutMs = 60; console.warn = (...x) => warned.push(x.map(String).join(' '))
  try {
    stub.resetSteps(); stub.setStep('globe', 1)
    const a = old.fn({ name: 'globe' }, ctxOf(1)), b = neu.fn({ name: 'globe' }, ctxOf(1))
    globalThis.fetch = real
    b.update(0); assert.equal(b.api.busy(), true, 'busy while the data is on its way, within the timeout')
    await new Promise((r) => setTimeout(r, 120))   // the timeout passes (wall clock)
    assert.equal(warned.length, 1); assert.match(warned[0], /stage: globe: its data \(globe-2\.0\.0\.bin\) has not come in after 0\.06 s: not busy any more; drawn if it comes/)
    for (let fr = 0; fr <= 30 * 30; fr++) {
      const t = fr / 30
      if (fr === 90) { release(); await settle([a, b]) }   // 3 s on, long after the timeout
      a.update(t); b.update(t)
      if (fr < 90) {
        assert.equal(b.api.busy(), false, `t ${t}: not busy after the timeout`); assert.equal(a.api.busy(), true, '2.0.0 stayed busy')
        assert.equal(b.group.visible, a.group.visible, `t ${t}: visible`); assert.equal(b.group.children.length, 0)
      } else compare(a, b, `late past the timeout t ${t.toFixed(3)}`)   // busy included: drawn, it follows the sequence again
    }
    assert.ok(b.group.children.length > 0, 'the late file is drawn'); assert.equal(warned.length, 1)
    a.dispose(); b.dispose()
  } finally { globalThis.fetch = real; FETCH.timeoutMs = was; console.warn = warn }
})

test('a spec without a sequence that reads a data file: the shell fetches it, busy while it is out, then drawn on its steps', async () => {
  await data()
  const { loadSpec } = await import('../lib/engine/compile.mjs')
  const { stringify } = await import('yaml')
  const stub = await import(url('test/helpers/stage-stub.mjs'))
  const { specUnit } = await import(url('lib/engine/stage.js'))
  // globe's Earth and limb (look crisp) on plain steps: no sequence, no channels
  const s = loadSpec(GLOBE).spec
  Object.assign(s, { id: 'earth-steps', type: 'earth-steps', name: 'earth', parts: s.parts.slice(0, 2).map(({ channels, ...p }) => p), steps: { 0: { show: 'none' }, 1: { show: 'all', fade: 0.5 } } })
  for (const k of ['sequence', 'visual', 'usedBy', 'lint']) delete s[k]
  const dir = join(mkdtempSync(join(tmpdir(), 'earth-')), 'earth-steps'); (await import('node:fs')).mkdirSync(dir)
  writeFileSync(join(dir, 'scene.yaml'), stringify(s))
  const { scene } = compileScene(dir)
  stub.resetSteps(); stub.setStep('earth', 1)
  const b = builderOf(specUnit(scene)).fn({ name: 'earth' }, ctxOf(1))
  assert.equal(b.anchors, undefined, 'on a sphere the pins are no stops')
  b.update(0)
  assert.equal(b.group.children.length, 0); assert.equal(b.api.busy(), true, 'busy: its step shows it and its data is on its way')
  await settle([b])
  b.update(0.1); b.update(0.35)
  assert.equal(b.group.children.length, 1, 'one draw call: the crisp look')
  const [pts] = b.group.children, u = pts.material.uniforms
  assert.deepEqual([...u.uLevel.value], [Math.fround(0.7), Math.fround(0.7)], 'the steps\' fade: 0.35 s of frames of its 0.5 s')
  assert.deepEqual([...u.uLitOn.value], [0, 0]); assert.equal(b.api.busy(), false); assert.equal(b.group.visible, true)
  assert.equal(b.group.userData.grains, pts.geometry.attributes.position.count)
  b.dispose()
})

test('globe: the glow look guards an arc\'s side direction (cross 0 at its start or antipode gives no NaN)', async () => {
  await data()
  const b = builderOf(await import(url('globe/builder.js'))).fn({ name: 'globe' }, ctxOf(0)); await settle([b])
  const prog = newPoints(b).glow.material; b.dispose()
  assert.match(prog.vertexShader, /vec3 cx = cross\(position, aB\), across = dot\(cx, cx\) > 1e-12 \? normalize\(cx\) : vec3\(0\.0\);/)
  assert.doesNotMatch(prog.vertexShader, /normalize\(cross\(position, aB\)\)/)
})

test('globe: the sequence in Node gives busy until the arcs are home and the turn is at its target', async () => {
  await data()
  const R = resolve(compileScene(GLOBE).scene)
  const seq = sequence(R)
  seq.fresh(0, 2)   // formed whole at step 2: busy for the arcs (delay 0 + travel 5 + 0.8 after 0.3 + 1.3) and the turn (0.3 + 1.6 + 6.5)
  assert.equal(seq.busyUntil(), Math.max(0.3 + 1.9, (Math.max(0, 0.3) + 1.3) + 5 + 0.8, 0.3 + 1.6 + 6.5))
  assert.equal(R.durations.arcs, 5)
  assert.deepEqual(Object.keys(R.anchors), ['vilnius', 'arc0', 'to0', 'arc1', 'to1', 'arc2', 'to2', 'arc3', 'to3'])
  assert.equal(glslFloat(2), '2.0'); assert.equal(glslFloat(0.015), '0.015'); assert.throws(() => glslFloat(NaN))
})

test('globe: the Scienced spec route refuses the sphere looks and the sequence by name; the data route keeps 2.0.0\'s recipe', async () => {
  await data()
  const { validateSpec, loadSpec } = await import('../lib/engine/compile.mjs')
  const dir = mkdtempSync(join(tmpdir(), 'globe-sc-')), unit = join(dir, 'globe')
  const { mkdirSync, copyFileSync } = await import('node:fs')
  mkdirSync(unit)
  writeFileSync(join(unit, 'scene.yaml'), readFileSync(join(GLOBE, 'scene.yaml'), 'utf8') + '\ntargets: [stage, scienced]\n')
  assert.deepEqual(validateSpec(loadSpec(unit).spec), [])
  let err = null
  try { compileScene(unit) } catch (e) { err = e }
  assert.ok(err?.problems?.some((x) => /parts \(earth\): look crisp has no Scienced mapping/.test(x)), String(err?.message))
  assert.ok(err.problems.some((x) => /parts \(arcs\): look glow has no Scienced mapping/.test(x)))
  assert.ok(err.problems.some((x) => /^sequence: a forming sequence has no Scienced mapping/.test(x)))
  copyFileSync(join(GLOBE, 'scene.yaml'), join(unit, 'scene.yaml'))
  const v = JSON.parse(readFileSync(join(GLOBE, 'visual.json'), 'utf8'))
  assert.ok(v.export.scienced.groups, 'the data route\'s recipe (groups by kind) is in visual.json')
})

test('lint: context-bright reads a part\'s `colors` block (its brightest colour), so globe\'s parts are judged', async () => {
  await data()
  const { lintSpec, brightnessOf } = await import('../lib/engine/checks/lint.mjs')
  const res = compileScene(GLOBE)
  const spec = { ...res.scene, params: res.scene.params }
  const f = lintSpec(spec, { lock: res.lock }).filter((x) => x.rule === 'context-bright')
  assert.ok(!f.some((x) => x.level === 'skipped'), f.map((x) => x.message).join('; '))
  assert.ok(!f.some((x) => x.level === 'warning'), f.map((x) => x.message).join('; '))
  assert.equal(brightnessOf(spec, { colors: { base: '#000000', lit: '#ffffff' }, alpha: 0.5 }).value, 0.5)
  assert.match(brightnessOf(spec, { colors: { base: 'steel' } }).why, /not hex colours/)
})
