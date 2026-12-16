// pentaquark-channels 1.0.1 (a spec: form tower-field, look tower, motion rise, a timeline with where-groups, labels)
// against the hand-written builder of 1.0.0 (test/fixtures/pentaquark-channels-1.0.0/, verbatim from visuals-v0.9.0):
// the same grains bit for bit at every tier, the same uniforms, anchors and pins, and frame by frame through its steps
// the same clock, busy, visibility and label levels. Then the engine's new pieces on their own: the timeline's where,
// stagger and hold, the labels' model and their boxes. No GPU: the builders run in Node (test/helpers/).
import test from 'node:test'
import assert from 'node:assert/strict'
import { register } from 'node:module'
import { createHash } from 'node:crypto'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { stringify } from 'yaml'
import { ROOT, problems } from '../lib/manifest.mjs'
import { compileScene, checkCompiled, CompileError } from '../lib/engine/compile.mjs'
import { resolve, grainsOf, TIER_BUDGETS, selection } from '../lib/engine/scene.js'
import { machine } from '../lib/engine/steps.js'
import { ticker } from './helpers/machine.mjs'
import { labelsOf, labelBoxes, levelOf, project, plain, scripts } from '../lib/engine/labels.js'
import { isSpecBuilder } from '../lib/engine/checks/gate.mjs'

const url = (p) => pathToFileURL(join(ROOT, p)).href
register(url('test/helpers/stage-hooks.mjs'), { data: { stub: url('test/helpers/stage-stub.mjs'), three: import.meta.resolve('three') } })
const THREE = await import('three')
// after the hooks: the engine's stage target and looks import slidev-addon-stage (the stand-in)
const { vertexShader, STILL } = await import('../lib/engine/looks/grain.js')
const orbit = await import('../lib/engine/motions/orbit.js')
const { LOOKS } = await import('../lib/engine/looks.js')

const UNIT = join(ROOT, 'pentaquark-channels')
const FIXTURE = join(ROOT, 'test/fixtures/pentaquark-channels-1.0.0')
const tmp = () => mkdtempSync(join(tmpdir(), 'channels-'))
const bytes = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength)
const same = (a, b, what) => { assert.equal(a.length, b.length, `${what}: length`); assert.ok(bytes(a).equals(bytes(b)), `${what}: not the same bytes`) }
const table = JSON.parse(readFileSync(join(UNIT, 'input/channels.json'), 'utf8'))

// the pins both builders send, caught on a window of our own
const events = []
globalThis.window = { dispatchEvent: (e) => { events.push(e.detail); return true }, addEventListener() {}, removeEventListener() {} }

async function oldBuilder() {
  const sha = (f) => createHash('sha256').update(readFileSync(join(FIXTURE, f))).digest('hex')
  assert.equal(sha('builder.js'), 'a1f4bdf6512b524a34e9650d00588366a6b0f3ed07ba76f22e6ac76f8bbde54b', 'the fixture is visuals-v0.9.0\'s builder.js')
  assert.equal(sha('layout.js'), '35599718e185ba08712a21097aaa10d3a68a4b1db2c0c59e46e4dcc8d8a38495', 'the fixture is visuals-v0.9.0\'s layout.js')
  const src = readFileSync(join(FIXTURE, 'builder.js'), 'utf8')
    .replace("'./visual.json'", `'${pathToFileURL(join(FIXTURE, 'visual.json')).href}'`)
    .replace("'./input/channels.json'", `'${url('pentaquark-channels/input/channels.json')}'`)
    .replace("'./layout.js'", `'${pathToFileURL(join(FIXTURE, 'layout.js')).href}'`)
    .replaceAll("'../lib/", `'${url('lib')}/`)
  const f = join(tmp(), 'builder.mjs'); writeFileSync(f, src)
  return import(pathToFileURL(f).href)
}
const builderOf = (mod) => { let b; mod.install((type, fn, opts) => { b = { type, fn, opts } }); return b }
const oldLayout = () => import(pathToFileURL(join(FIXTURE, 'layout.js')).href)

// ---- the grains --------------------------------------------------------------------------------------

test('pentaquark-channels: the spec\'s grains are 1.0.0\'s builder\'s, bit for bit, at every tier', async () => {
  const old = builderOf(await oldBuilder()), res = compileScene(UNIT)
  for (const [tier, budget] of TIER_BUDGETS.entries()) {
    const built = old.fn({ name: 'channels' }, { budget }), [pts] = built.group.children
    const A = pts.geometry.attributes, U = pts.material.uniforms
    const [{ set }] = res.grains[tier], n = set.count
    assert.equal(res.grains[tier].length, 1, 'one part')
    assert.equal(A.aHome.count, n, `tier ${tier}: grains`)
    same(A.aHome.array, set.position, `tier ${tier} aHome`)
    same(A.aN.array, set.normal, `tier ${tier} aN`)
    same(A.aK.array, set.m, `tier ${tier} aK`)
    same(A.aCol.array, set.color, `tier ${tier} aCol`)
    same(A.aSeed.array, set.seed, `tier ${tier} aSeed`)
    // 1.0.0's size and alpha were uniforms, the same for every grain
    same(new Float32Array(n).fill(U.uSize.value), set.size, `tier ${tier} size`)
    same(new Float32Array(n).fill(U.uAlpha.value), set.alpha, `tier ${tier} alpha`)
    assert.ok(set.motion.every((x) => x === 2), 'every grain rises')
    assert.deepEqual(set.rise.from, U.uFrom.value.toArray())
    assert.equal(res.lock.tiers[tier].total, n)
    built.dispose()
  }
})

test('pentaquark-channels: a deck\'s own fields draw what 1.0.0 drew with them (pitch, heights, colours, timing, from, seed)', async () => {
  const old = builderOf(await oldBuilder()), neu = builderOf(await import(url('pentaquark-channels/builder.js')))
  const o = { name: 'augfield', pos: [3, 0, -2], pitch: [2.2, 2.4], stagger: 0.3, width: 0.7, heights: { observed: 2, searched: 0.6 }, colors: { evidence: '#ffcc88' }, dim: { decay_seen: 0.4 }, timing: { field: 2.4, known: 2, open: 7 }, from: [9.17, 0.24, -5.45], seed: 11, size: 0.6, alpha: 0.7 }
  const a = old.fn(o, { budget: 60000 }), b = neu.fn(o, { budget: 60000 })
  const A = a.group.children[0].geometry.attributes, B = b.group.children[0].geometry.attributes
  same(B.position.array, A.aHome.array, 'position'); same(B.aN.array, A.aN.array, 'aN'); same(B.aM.array, A.aK.array, 'aM')
  same(B.aCol.array, A.aCol.array, 'aCol'); same(B.aSeed.array, A.aSeed.array, 'aSeed')
  const ua = a.group.children[0].material.uniforms, ub = b.group.children[0].material.uniforms
  assert.deepEqual(ub.uFrom.value.toArray(), ua.uFrom.value.toArray())
  assert.equal(B.aSize.array[0], Math.fround(ua.uSize.value)); assert.equal(B.aAlpha.array[0], Math.fround(ua.uAlpha.value))
  // uAt: 1.0.0's (field, known, searched, open) is the landing entry's over and the three groups' at
  assert.deepEqual([ub.uLand.value.y, ...ub.uAt.value], [ua.uAt.value.x, ua.uAt.value.y, ua.uAt.value.z, ua.uAt.value.w])
  assert.deepEqual(b.group.position.toArray(), a.group.position.toArray())
  a.dispose(); b.dispose()
})

test('pentaquark-channels: colours as CSS names or integers draw what 1.0.0 drew (three\'s Color); a colour that is none takes the default', async () => {
  const old = builderOf(await oldBuilder()), neu = builderOf(await import(url('pentaquark-channels/builder.js')))
  const col = (B, o) => { const b = B.fn({ name: 'channels', ...o }, { budget: 60000 }); const c = b.group.children[0].geometry.attributes.aCol.array; b.dispose(); return c }
  const named = { colors: { observed: 'white', evidence: 0xcfe2ff, searched: 'SteelBlue', unexplored: 'LightSkyBlue' } }
  same(col(neu, named), col(old, named), 'aCol, named colours')
  const def = col(neu, {})
  for (const odd of [{ observed: '' }, { observed: 'nonsense' }, { observed: null, evidence: NaN }, { searched: {}, decay_seen: [1, 2] }, { unexplored: -1 }]) same(col(neu, { colors: odd }), def, `aCol, colors ${JSON.stringify(odd)}`)
})

// ---- the stage builder -------------------------------------------------------------------------------

test('pentaquark-channels: the stage builder of 1.0.1 is 1.0.0\'s: uniforms, shaders, anchors, and every frame through its steps', async () => {
  const stub = await import(url('test/helpers/stage-stub.mjs'))
  const old = builderOf(await oldBuilder()), neu = builderOf(await import(url('pentaquark-channels/builder.js')))
  assert.equal(neu.type, old.type); assert.deepEqual(neu.opts, old.opts)
  assert.ok(isSpecBuilder(readFileSync(join(UNIT, 'builder.js'), 'utf8')), 'builder.js is the engine\'s three lines')
  for (const o of [{ name: 'channels' }, { name: 'augfield', pos: [0, 0, 0], from: [9.17, 0.24, -5.45] }, { name: 'channels', timing: { field: 1.2, open: 5 } }]) {
    stub.resetSteps(); events.length = 0
    const a = old.fn(o, { budget: 160000 }), b = neu.fn(o, { budget: 160000 })
    const [pa] = a.group.children, [pb] = b.group.children
    assert.equal(b.group.children.length, 1, 'one draw call')
    const ua = pa.material.uniforms, ub = pb.material.uniforms
    for (const k of ['uShade', 'uEdge', 'uMaxSize', 'uNear0', 'uNear1']) assert.equal(ub[k].value, ua[k].value, k)
    assert.deepEqual(ub.uKey.value.toArray(), ua.uKey.value.toArray(), 'uKey')
    assert.equal(ub.uTwinkle, ua.uTwinkle, 'the page\'s twinkle')
    assert.deepEqual([ub.uTile.value[0].toArray(), ub.uTile.value[1].toArray(), ub.uTile.value[2].toArray()], [[0.7, 0.7], [0.7, 0.7], [0.5, 1.25]])
    assert.deepEqual(ub.uOver.value, [1.5, 1.5, 1.5])
    // 1.0.0's fragment shader, but for the max(…, 0.0) before pow (a deck's negative gain gives no NaN): the same
    // pixels for every colour and alpha at or over 0
    const was = 'gl_FragColor = vec4(pow(vColor * a, vec3(2.2)), 1.0);'
    assert.ok(pa.material.fragmentShader.includes(was))
    assert.equal(pb.material.fragmentShader, pa.material.fragmentShader.replace(was, 'gl_FragColor = vec4(pow(max(vColor * a, 0.0), vec3(2.2)), 1.0);   // max: a deck\'s negative gain gives no NaN'))
    for (const k of ['blending', 'transparent', 'depthWrite', 'depthTest']) assert.equal(pb.material[k], pa.material[k], k)
    assert.equal(b.frameScale, ub.uPixelRatio)
    assert.deepEqual([...b.anchors.keys()], [...a.anchors.keys()])
    for (const [k, p] of a.anchors) assert.deepEqual(b.anchors.get(k).toArray(), p.toArray(), k)
    assert.equal(b.group.name, a.group.name); assert.equal(b.group.userData.grains, a.group.userData.grains)
    // hidden, shown (the order plays), stepped on (it plays again), hidden half-way, back before it is gone, hidden
    const name = o.name, plan = [[0, null], [0.5, 1], [14, 2], [30, 0], [30.5, 1], [45, 0], [48, null]]
    const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 1000); camera.position.set(2, 9, 12); camera.lookAt(0, 0, 0); camera.updateMatrixWorld()
    let k = 0, sent = 0
    for (let f = 0; f <= 48 * 30; f++) {
      const t = f / 30
      if (k < plan.length && t >= plan[k][0]) { if (plan[k][1] != null) stub.setStep(name, plan[k][1]); k++ }
      a.update(t); b.update(t)
      const what = `t ${t.toFixed(3)}`
      assert.equal(ub.uTime.value, ua.uTime.value, `${what}: uTime`)
      assert.equal(b.api.busy(), a.api.busy(), `${what}: busy`)
      // 1.0.0 went over 1 s, smoothstep of 1 - (t - hidden at); the engine's level falls by each frame's dt from the
      // frame its step changes, so its fade leads 1.0.0's by that one frame (1/30 s here), as lhc-fcc-rings' did
      const hiding = ua.uHideT.value < 1e8, outA = hiding ? Math.max(0, 1 - (t - ua.uHideT.value)) : 1, outB = hiding ? Math.max(0, outA - 1 / 30) : 1
      const shownA = ua.uT0.value < 1e8, fadeA = hiding ? 1 - (x => x * x * (3 - 2 * x))(Math.min(1, Math.max(0, t - ua.uHideT.value))) : 1
      if (shownA) {
        assert.equal(ub.uT0.value, ua.uT0.value, `${what}: uT0`)
        // shown: drawn whole (1.0.0's fade 1); going: the same smoothstep a frame sooner, its linear level summed frame by frame
        const want = outB * outB * (3 - 2 * outB)
        assert.ok(Math.abs(ub.uLevel.value[0] - Math.fround(want)) < 1e-6, `${what}: level ${ub.uLevel.value[0]} vs ${want}`)
        if (!hiding) assert.equal(ub.uLevel.value[0], 1, `${what}: whole`)
      }
      if (outB > 0.05 && shownA) assert.ok(b.group.visible, `${what}: visible`)
      if (!shownA && f > 3) assert.equal(b.group.visible, false, `${what}: hidden`)
      // the pins, with the labels' levels, as a frame is drawn
      a.group.updateMatrixWorld(); b.group.updateMatrixWorld()
      events.length = 0
      pa.onBeforeRender?.(null, null, camera); pb.onBeforeRender?.(null, null, camera)
      if (shownA && outB > 0.05) {
        assert.equal(events.length, 2, `${what}: both send pins`)
        const [da, db] = events
        assert.equal(db.name, da.name)
        assert.deepEqual(Object.keys(db.pins), Object.keys(da.pins))
        for (const id of Object.keys(da.pins)) for (const x of [0, 1]) assert.ok(Math.abs(db.pins[id][x] - da.pins[id][x]) < 1e-12, `${what}: pin ${id}`)
        assert.deepEqual(Object.keys(db.levels), Object.keys(da.levels))
        // going, 1.0.0 scaled the levels by 1 - (t - hidden at); the engine by its part's linear level (a frame sooner)
        const close = (x, y, w) => assert.ok(Math.abs(x - (outA > 0 ? y / outA * outB : y)) < 1e-9, `${what}: ${w} ${x} vs ${y}`)
        for (const key of ['field', 'known', 'searched', 'open']) close(db.levels[key], da.levels[key], key)
        for (const id of Object.keys(da.levels.ids)) close(db.levels.ids[id], da.levels.ids[id], id)
        if (ua.uHideT.value > 1e8) assert.deepEqual(db.levels, da.levels, `${what}: the levels exactly, while shown`)
        sent++
      }
    }
    assert.ok(sent > 600, 'pins were compared')
    a.dispose(); b.dispose()
  }
})

test('pentaquark-channels: the vertex shader is 1.0.0\'s main, its timing from the timeline', async () => {
  const old = builderOf(await oldBuilder()), neu = builderOf(await import(url('pentaquark-channels/builder.js')))
  const va = old.fn({ name: 'channels' }, {}).group.children[0].material.vertexShader, vb = neu.fn({ name: 'channels' }, {}).group.children[0].material.vertexShader
  // every statement of 1.0.0's main, with aHome → position, aK → aM, uAt.yzw → uAt[group], 1.5 → uOver[group]
  const main = va.slice(va.indexOf('void main()'))
  const map = (s) => s.replace(/aHome/g, 'position').replace(/aK\./g, 'aM.').replace(/\/ 1\.5\)/g, '/ uOver[gi])').replace('smoothstep(0.0, 1.5,', 'smoothstep(0.0, uOver[gi],')
  for (const stmt of ['float k = ease((e - 0.3 * aSeed', 'vec3 start = uFrom + (vec3(hash(aSeed * 3.1), hash(aSeed * 5.3), hash(aSeed * 7.7)) - 0.5) * 0.5;',
    'p = mix(start, aHome, k) + vec3(0.0, 1.4 * sin(3.14159 * k) * (0.4 + 0.6 * aSeed), 0.0);', 'a *= smoothstep(0.35, 0.95, k) * open * (0.3 + 0.4 * aK.w);',
    'float g = ease((e - stage - aK.z) / 1.5);', 'p.y = aHome.y * g;', 'float rising = g * (1.0 - g) * 4.0;',
    'vec3 nv = normalize(mat3(modelViewMatrix) * aN), v = normalize(-(modelViewMatrix * vec4(p, 1.0)).xyz);', 'float lit = abs(dot(aN, uKey));',
    'a *= step(0.001, g) * mix(uShade, 1.0, lit) * mix(0.25, 1.0, smoothstep(0.0, 0.5, abs(dot(nv, v)))) * (1.0 + uEdge * aK.w) * (1.0 + 0.8 * rising);',
    'size *= 1.0 - 0.2 * aK.w;', 'float on = smoothstep(0.0, 1.5, e - stage - aK.z);', 'float u = fract(uTime * (0.10 + 0.08 * aSeed) + aSeed * 7.0);',
    'p.y = aHome.y + u * (0.08 + 0.08 * aSeed);', 'a *= on * 0.9 * sin(3.14159 * u);', 'size *= 0.85;', 'size *= 0.8;']) {
    assert.ok(main.includes(stmt), `1.0.0 has ${stmt}`)
    assert.ok(vb.includes(map(stmt).replace('(e - 0.3', '(el - 0.3')), `1.0.1 has ${map(stmt)}`)
  }
  assert.match(vb, /uniform float uAt\[3\], uOver\[3\];/)
  assert.ok(vb.startsWith('attribute vec3 aCol;'))
  assert.equal(LOOKS.tower.header.includes('uniform float uShade, uEdge;'), true)
  // a motion adds nothing to a look without it: still grains declare no motion's attributes, orbiting ones not rise's
  assert.doesNotMatch(vertexShader(LOOKS.grains.header, [STILL]), /aMotion|aM\b|aN|uOrb|uLand/)
  assert.doesNotMatch(vertexShader(LOOKS.grains.header, [STILL, orbit.motion([{ set: { orbit: { centre: [0, 0] } } }])]), /aN|uLand/)
})

test('pentaquark-channels: layout(o) gives 1.0.0\'s anchors; the unit\'s layout.js (augustas-flow reads it) agrees with the form', async () => {
  const old = builderOf(await oldBuilder()), neu = await import(url('pentaquark-channels/builder.js'))
  const L0 = await oldLayout(), Lu = await import(url('pentaquark-channels/layout.js'))
  for (const o of [{}, { pitch: [2.2, 2.4], stagger: 0.3, width: 0.7, heights: { observed: 2 }, timing: { known: 2 } }]) {
    const a = old.fn({ name: 'x', ...o }, {}).anchors, b = neu.layout(o).anchors
    assert.deepEqual(Object.keys(b), [...a.keys()].map((k) => k.slice(2)))
    for (const [k, p] of a) assert.deepEqual(b[k.slice(2)].toArray(), p.toArray(), k)
    const R = resolve(compileScene(UNIT).scene, o), [field] = R.parts
    for (const L of [L0.layout(table, { ...JSON.parse(readFileSync(join(FIXTURE, 'visual.json'), 'utf8')).object, ...o }), Lu.layout(table, { ...JSON.parse(readFileSync(join(UNIT, 'visual.json'), 'utf8')).object, ...o })]) {
      assert.deepEqual(field.layout.items.map((t) => [t.id, t.class, t.x, t.z, t.row, t.col, t.group, t.delay]), L.towers.map((t) => [t.id, t.status, t.x, t.z, t.row, t.col, t.stage, t.delay]))
      assert.deepEqual(field.layout.rows.map((r) => [r.row.system, r.x, r.z]), L.rows.map((r) => [r.system, r.x, r.z]))
      assert.deepEqual(field.layout.size, L.size)
    }
  }
  assert.equal(neu.VERSION, '1.0.1')
})

test('pentaquark-channels: the labels\' levels are layout.js\'s levelsAt, and the timeline ends where 1.0.0\'s span did', async () => {
  const L0 = await oldLayout()
  for (const timing of [{}, { field: 1.2, known: 2, searched: 3.9, open: 5 }]) {
    const R = resolve(compileScene(UNIT).scene, { timing }), model = labelsOf(R)
    const L = L0.layout(table, {})
    for (let e = -1; e < 14; e += 0.037) assert.deepEqual(model.levels(e), L0.levelsAt(e, L, timing), `e ${e}`)
    assert.equal(model.span, L0.span(L, timing))
    assert.deepEqual(model.rising, ['field'])
    const m = machine(R), s = { step: 1, prev: 0, fresh: true }
    ticker(m, R.parts.length)(10, s)
    assert.ok(m.busy(10 + L0.span(L, timing) - 1e-9)); assert.ok(!m.busy(10 + L0.span(L, timing)))
  }
})

test('pentaquark-channels: the labels say what <PentaquarkChannelLabels> said, in its order', () => {
  const R = resolve(compileScene(UNIT).scene), { labels, legend } = labelsOf(R)
  const rows = labels.filter((l) => l.anchor.startsWith('row-')), items = labels.filter((l) => !l.anchor.startsWith('row-'))
  assert.deepEqual(rows.map((l) => l.html), table.families.map((f) => scripts(f.system)))
  const all = table.families.flatMap((f) => f.channels)
  assert.deepEqual(items.map((l) => l.anchor), all.map((c) => c.id))
  assert.deepEqual(items.map((l) => l.html), all.map((c) => `${scripts(c.parent)} →<br>${scripts(c.final)}`))
  assert.deepEqual(items.map((l) => l.class), all.map((c) => c.status))
  assert.deepEqual(items.find((l) => l.class === 'observed').style, { 'font-size': '0.74rem', color: '#fff', 'font-weight': 600 })
  assert.equal(scripts('Σ_c ~D^{(*)}'), 'Σ<sub>c</sub> <span class="vl-bar">D</span><sup>(*)</sup>')
  assert.deepEqual(legend.entries.map((e) => [e.class, e.html]), [['observed', 'state observed'], ['evidence', 'evidence'], ['searched', 'searched, no signal'], ['decay_seen', 'decay seen, no search published'], ['unexplored', 'proposed, decay not yet published']])
  assert.equal(legend.note, 'height and colour: status on 14 Dec 2026<br>sources: LHCb, CMS, PDG 2026, proposals in print')
  // each comes up with its own tower; the rows and the legend with the tiles
  const lv = labelsOf(R).levels(3)
  assert.equal(levelOf(lv, items[0].level), lv.ids['lhcb-01'])
  assert.equal(levelOf(lv, rows[0].level), lv.field); assert.equal(levelOf(lv, legend.level), lv.field)
})

// ---- the engine's new pieces --------------------------------------------------------------------------

const towers = () => ({
  spec: 1, id: 'tower-demo', version: '0.1.0', title: 'A demo', licence: 'CC0', credit: 'none', type: 'tower-demo', name: 'demo', seed: 3,
  inputs: { t: { data: { rows: [{ name: 'A', items: [{ id: 'a1', kind: 'hi' }, { id: 'a2', kind: 'lo' }] }, { name: 'B', items: [{ id: 'b1', kind: 'lo' }, { id: 'b2', kind: 'none' }] }] }, licence: 'CC0', provenance: 'made up for the test' } },
  parts: [{ id: 'towers', role: 'principle', form: 'tower-field', look: 'tower', rows: 't.rows', items: 'items', class: 'kind', heights: { hi: 1, lo: 0.4 }, dashed: ['none'] }],
  steps: { 0: { show: 'none' }, 1: { show: 'all', hold: 0.5, timeline: [{ at: 0, show: 'towers', over: 1 }, { at: 1, show: 'towers.where(class=hi)', over: 1, name: 'up' }, { at: 2, show: 'towers.where(class=lo|none)', over: 2, stagger: 0.25, name: 'rest' }] } },
  labels: [{ each: 'towers', text: '{id}', class: '{kind}', 'rise-with': 'towers' }, { anchor: 'row-1', text: 'B row', 'rise-with': 'towers' }],
  presets: { look: { at: [0, 0, 0], dist: 10, yaw: 0, pitch: 40, note: 'the look' } },
  budget: { grains: 20000, drawCalls: 1, frameMs: 2 },
})
function unit(spec) {
  const dir = join(tmp(), spec.id); mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'scene.yaml'), stringify(spec)); return dir
}
const compileErrors = (dir) => { try { compileScene(dir); return [] } catch (e) { if (e instanceof CompileError) return e.problems; throw e } }

test('timeline: where(class=…) groups a tower-field\'s items; stagger, over and hold give the end; every arrival replays it', () => {
  assert.deepEqual(selection('towers.where(class=lo|none)'), { part: 'towers', where: { class: ['lo', 'none'] } })
  assert.deepEqual(selection('rim'), { part: 'rim', where: null })
  assert.equal(selection('towers.where(kind=lo)'), null)
  const R = resolve(compileScene(unit(towers())).scene), [p] = R.parts
  assert.deepEqual(p.layout.items.map((t) => [t.id, t.group, t.delay]), [['a1', 0, 0], ['a2', 1, 0], ['b1', 1, 0.25], ['b2', 1, 0.5]])
  assert.deepEqual(R.steps[1].timeline.map((e) => e.end), [1, 2, 4.5])
  assert.deepEqual(Object.keys(R.anchors), ['a1', 'a2', 'b1', 'b2', 'row-0', 'row-1'])
  const m = machine(R), s = { step: 1, prev: 0, fresh: true }, tick = ticker(m, R.parts.length)
  let f = tick(0, s)
  assert.equal(f.levels[0], 1, 'a part that rises in its order is whole at its entry'); assert.equal(f.t0, 0)
  assert.ok(m.busy(4.99)); assert.ok(!m.busy(5))
  Object.assign(s, { step: 2, prev: 1, fresh: true }); f = tick(6, s)
  assert.equal(f.t0, 6, 'stepping on within the state plays it again'); assert.ok(m.busy(6))
  Object.assign(s, { step: 0, prev: 2, fresh: true }); f = tick(7, s)
  assert.equal(f.t0, 6, 'a step with no timeline keeps the clock'); assert.ok(!m.busy(7))
  const lv = labelsOf(R).levels(2.5)
  assert.deepEqual(Object.keys(lv), ['towers', 'up', 'rest', 'ids'])
})

test('timeline: ease smooth draws smoothstep of the linear level; raw keeps it', () => {
  const s0 = towers(); s0.steps[0] = { show: 'none', fade: 1, ease: 'smooth' }
  const R = resolve(compileScene(unit(s0)).scene), m = machine(R), st = { step: 1, prev: 0, fresh: true }, tick = ticker(m, R.parts.length)
  tick(0, st); tick(1, st); Object.assign(st, { step: 0, prev: 1, fresh: true }); tick(1, st)
  const f = tick(1.25, st)
  assert.equal(f.raw[0], 0.75); assert.equal(f.levels[0], 0.75 * 0.75 * (3 - 1.5))
})

test('the compiler: a where on a part with no classes, a tower-field without the tower look, a label on no item, and an unknown selection are refused', () => {
  const a = towers(); a.parts.push({ id: 'dot', role: 'context', form: 'cluster', at: [0, 0], sigma: 1, count: 10 }); a.steps[1].timeline.push({ at: 3, show: 'dot.where(class=x)' })
  assert.ok(compileErrors(unit(a)).some((x) => /'dot\.where\(class=x\)' selects by class, which a cluster part has not/.test(x)), compileErrors(unit(a)).join('\n'))
  const b = towers(); b.parts[0].look = 'grains'
  assert.ok(compileErrors(unit(b)).some((x) => /a tower-field is drawn with look: tower/.test(x)))
  const c = towers(); c.labels.push({ anchor: 'nowhere', text: 'x' })
  assert.ok(compileErrors(unit(c)).some((x) => /labels\[2\]: no anchor 'nowhere'/.test(x)), compileErrors(unit(c)).join('\n'))
  const d = towers(); d.steps[1].timeline.push({ at: 3, show: 'towers.where(kind=x)' })
  assert.ok(compileErrors(unit(d)).some((x) => /timeline/.test(x)))
  const e = towers(); e.steps[1].timeline.splice(1, 1)
  assert.ok(compileErrors(unit(e)).some((x) => /class 'hi' is in no timeline entry's where/.test(x)), compileErrors(unit(e)).join('\n'))
  const f = towers(); f.labels.push({ each: 'nothing', text: 'x' })
  assert.ok(compileErrors(unit(f)).some((x) => /each names no part 'nothing'/.test(x)))
})

test('labels: boxes from a shot\'s text boxes, matched by their words; project() as three\'s camera', () => {
  const R = resolve(compileScene(UNIT).scene), model = labelsOf(R)
  const [row0] = model.labels, item = model.labels.find((l) => l.anchor === 'lhcb-01')
  assert.equal(item.text, 'Λ b 0 → J/ψ p K −')
  assert.equal(plain('a <b>c</b>&amp;<br>d'), 'a c & d')
  const boxes = labelBoxes(model, [{ text: 'noise', x: 0, y: 0, w: 5, h: 5 }, { text: item.text, x: 100, y: 200, w: 60, h: 30 }, { text: row0.text, x: 10, y: 20, w: 40, h: 12 }, { text: 'state observed', x: 1400, y: 700, w: 90, h: 14 }])
  assert.deepEqual(boxes, [{ anchor: 'row-0', x: 30, y: 26, w: 40, h: 12 }, { anchor: 'lhcb-01', x: 130, y: 215, w: 60, h: 30 }, { anchor: 'legend:observed', x: 1445, y: 707, w: 90, h: 14 }])
  // the still's projection is the stage camera's (50° high, 16:9)
  const P = { at: [-0.75, 0, 1.45], dist: 12.8, yaw: 8, pitch: 52 }, D = Math.PI / 180
  const cam = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 100)
  cam.position.set(P.at[0] + P.dist * Math.sin(P.yaw * D) * Math.cos(P.pitch * D), P.at[1] + P.dist * Math.sin(P.pitch * D), P.at[2] + P.dist * Math.cos(P.yaw * D) * Math.cos(P.pitch * D))
  cam.lookAt(...P.at); cam.updateMatrixWorld()
  for (const p of [[0, 0, 0], [3, 0.5, -2], [-4, 1, 3]]) {
    const v = new THREE.Vector3(...p).project(cam), q = project(p, P)
    assert.ok(Math.abs(q[0] - (v.x * 0.5 + 0.5)) < 1e-9 && Math.abs(q[1] - (0.5 - v.y * 0.5)) < 1e-9, p.join())
  }
})

test('pentaquark-channels: the committed files are a fresh compile; the generated visual.json keeps 1.0.0\'s object and presets', () => {
  assert.ok(checkCompiled(UNIT).ok, 'visuals compile pentaquark-channels')
  const old = JSON.parse(readFileSync(join(FIXTURE, 'visual.json'), 'utf8')), now = JSON.parse(readFileSync(join(UNIT, 'visual.json'), 'utf8'))
  for (const k of ['id', 'title', 'builders', 'licence', 'credit', 'inputs', 'data', 'steps', 'name', 'presets', 'usedBy']) assert.deepEqual(now[k], old[k], k)
  // the object: 1.0.0's defaults, and the three fields 1.0.0 took without a default in visual.json (dim, key, from)
  assert.deepEqual(now.object, { ...old.object, dim: { decay_seen: 0.62 }, key: [0.45, 0.6, 0.66], from: null })
  assert.equal(now.version, '1.0.1'); assert.equal(now.spec, 'scene.yaml')
  assert.deepEqual(problems({ ...now, dir: UNIT }), [])
})

test('tower-field: every count goes through env.count (the tier cap\'s dry run: count returns 0, nothing drawn, no number used)', async () => {
  const { FORMS } = await import('../lib/engine/forms/index.js')
  const R = resolve(compileScene(UNIT).scene), [part] = R.parts
  for (const budget of TIER_BUDGETS) {
    const t = Math.min(1, budget / 105000)
    let asked = 0, used = 0
    const dry = FORMS['tower-field'](part.params, { random: () => { used++; return 0.5 } }, { thin: t, count: (n, f = 1) => { asked += Math.round(n * t * f); return 0 }, place: part.place, scale: 1, reveal: part.reveal })
    assert.equal(dry.count, 0); assert.equal(used, 0, 'no random number drawn')
    const [{ set }] = grainsOf(R, { budget })
    // what the cap sums is what the form draws, but for the dashed outlines' skipped half
    const dashedTiles = part.layout.items.filter((x) => x.class === 'unexplored').length
    assert.ok(asked >= set.count && asked - set.count <= dashedTiles * Math.round(240 * t), `budget ${budget}: asked ${asked}, drawn ${set.count}`)
  }
})

test('the tower-field recipe: pentaquark-channels\' field, step 1 and labels through it compile to the same grains, parts, steps and labels', async () => {
  const { parse } = await import('yaml')
  const { copyFileSync } = await import('node:fs')
  const own = parse(readFileSync(join(UNIT, 'scene.yaml'), 'utf8'))
  const { parts } = parse(readFileSync(join(ROOT, 'test/fixtures/engine/channels-recipe.yaml'), 'utf8'))
  const spec = {}
  for (const [k, v] of Object.entries(own)) {
    if (k === 'labels') continue
    if (k === 'parts') { spec.parts = parts; continue }
    spec[k] = k === 'steps' ? { 0: v[0] } : v
  }
  const dir = join(tmp(), 'pentaquark-channels'); mkdirSync(join(dir, 'input'), { recursive: true })
  copyFileSync(join(UNIT, 'input/channels.json'), join(dir, 'input/channels.json'))
  writeFileSync(join(dir, 'scene.yaml'), stringify(spec))
  const a = compileScene(UNIT), b = compileScene(dir)
  assert.deepEqual(b.lock.tiers, a.lock.tiers, 'the same grains at every tier')
  for (const k of ['parts', 'steps', 'labels', 'presets', 'params', 'looks']) assert.deepEqual(b.scene[k], a.scene[k], k)
  assert.deepEqual(b.visual.object, a.visual.object)
  // a missing required param is named
  const bad = structuredClone(spec); delete bad.parts[0].with.legend
  writeFileSync(join(dir, 'scene.yaml'), stringify(bad))
  assert.ok(compileErrors(dir).some((x) => /missing param 'legend'/.test(x)), compileErrors(dir).join('\n'))
})
