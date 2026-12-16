// The engine's Scienced target (lib/engine/targets/scienced.mjs): a scene spec → a Scienced explainer folder. The
// export is deterministic (the same bytes twice, and lhc-fcc-rings' the bytes its scene.yaml pins: export.test.mjs
// checks every pin, and the Khronos validator, through buildScene), it keeps Scienced's limits (the schema and the
// export each refuse what Scienced would), its steps follow the spec's presets and states, and the pin goes into
// scene.yaml without touching the rest of the file. The solid parts go through Scienced's own compiler: those tests
// run only where the pinned Scienced checkout is (lib/scienced/checkout.mjs).
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, copyFileSync, cpSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ROOT, loadVisuals } from '../lib/manifest.mjs'
import { compileScene, validateSpec, CompileError } from '../lib/engine/compile.mjs'
import { resolve } from '../lib/engine/scene.js'
import { buildSpec, exportSpec, draftOf, sciencedLimits, pinSpec, LIMITS } from '../lib/engine/targets/scienced.mjs'
import { buildScene, STEP_FOV } from '../lib/export/scienced.mjs'
import { readGlb } from '../lib/scienced/gltf.mjs'
import { sciencedCheckout } from '../lib/scienced/checkout.mjs'

const RINGS = join(ROOT, 'lhc-fcc-rings')
const tmp = () => mkdtempSync(join(tmpdir(), 'scienced-target-'))
import { stringify as yaml } from 'yaml'
function unit(spec) {
  const dir = join(tmp(), spec.id)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'scene.yaml'), yaml(spec))
  return dir
}
const base = (more = {}) => ({
  spec: 1, id: 'sci-demo', version: '0.1.0', title: 'A demo for the Scienced target', licence: 'CC0', credit: 'none', type: 'sci-demo', name: 'demo', seed: 3,
  targets: ['stage', 'scienced'],
  parts: [
    { id: 'core', role: 'principle', form: 'cluster', at: [0, 0], sigma: 0.2, count: 400, color: '#ffffff', size: 2 },
    { id: 'rim', role: 'context', form: 'ring', radius: 3, count: 600, color: '#88aaff', alpha: 0.4 },
  ],
  anchors: { mid: { at: [0, 0, 0] }, edge: { at: [3, 0, 0] } },
  steps: { 0: { show: 'none' }, 1: { show: 'all' }, 2: { show: ['core'] } },
  presets: {
    look: { at: [0, 0, 0], dist: 12, yaw: 30, pitch: 20, note: 'the look', steps: { demo: 1 }, text: { title: 'The whole of it', body: 'A cluster in a ring.', facts: [{ label: 'Grains', value: '1000' }] } },
    near: { at: [0, 0, 0], dist: 5, yaw: -20, pitch: 10, note: 'close: the core alone', steps: { demo: 2 } },
  },
  budget: { grains: 1000, drawCalls: 1, frameMs: 2 },
  ...more,
})
const names = (bytes) => readGlb(bytes).json.nodes.map((n) => n.name)
let hasScienced = true
try { sciencedCheckout() } catch { hasScienced = false }

test('lhc-fcc-rings: the same bytes twice, the bytes scene.yaml pins, and its visual.json carries the pin', async () => {
  const a = await buildSpec(RINGS), b = await buildSpec(RINGS)
  assert.ok(a.bytes.equals(b.bytes), 'two builds, the same bytes')
  const v = loadVisuals().find((x) => x.id === 'lhc-fcc-rings')
  const pin = v.export?.scienced?.sha256?.['points-dark']
  assert.match(pin || '', /^[0-9a-f]{64}$/, 'pinned in visual.json export.scienced (from scene.yaml)')
  const through = await buildScene(v, { route: 'points', theme: 'dark' })   // the data-route export's entry point hands a spec unit on
  assert.ok(through.bytes.equals(a.bytes))
  assert.ok(a.bytes.length < LIMITS.bytes)
  // every grain the compiler draws at tier 0 is in the model
  assert.equal(a.stats.points, compileScene(RINGS).lock.tiers[0].total)
})

test('lhc-fcc-rings: the folder twice gives the same files; steps from the presets, the swing a clip, anchors as label_ empties', async () => {
  const [o1, o2] = [tmp(), tmp()]
  const r1 = await exportSpec(RINGS, { out: o1, ffmpeg: 'true' }), r2 = await exportSpec(RINGS, { out: o2, ffmpeg: 'true' })
  for (const f of ['scene.glb', 'explainer.json', 'scene-contract.json']) assert.ok(readFileSync(join(r1.dir, f)).equals(readFileSync(join(r2.dir, f))), f)
  const m = r1.manifest, n = new Set(names(readFileSync(join(r1.dir, 'scene.glb'))))
  assert.deepEqual(m.steps.map((s) => s.id), ['clip-end', 'look', 'drift', 'credits'])
  assert.deepEqual(m.scene.toggle, ['lines', 'ground', 'fcc', 'tunnel', 'beams', 'p8_shaft', 'p8', 'fcc_shafts'].map((p) => `lhc_fcc_rings_${p}`))
  for (const s of m.steps) {
    assert.ok(n.has(s.camera.position) && n.has(s.camera.target), s.id)
    assert.equal(s.camera.fov, STEP_FOV)
    assert.deepEqual(s.show, m.scene.toggle, `${s.id}: its state shows all`)
  }
  assert.deepEqual(m.steps.find((s) => s.id === 'drift').play, ['swing_2'], 'step 2 swings')
  assert.deepEqual(m.steps.find((s) => s.id === 'look').play, [])
  for (const a of ['p8', 'lhc', 'lhcEast', 'fcc', 'fccShaft', 'centre']) assert.ok(n.has(`label_${a}`), a)
  assert.match(m.steps[0].title, /^TODO/, 'no text in the spec: a placeholder Scienced\'s check refuses')
  // the swing: ±7° about the vertical through the anchor `centre`, once in 96 s
  const { json } = readGlb(readFileSync(join(r1.dir, 'scene.glb')))
  const pivot = json.nodes.find((x) => x.name === 'lhc_fcc_rings_swing')
  const R = resolve(compileScene(RINGS).scene)
  assert.deepEqual(pivot.translation.map((x) => Math.round(x * 1e4)), R.anchors.centre.map((x) => Math.round(x * 1e4)))
  const clip = json.animations.find((a) => a.name === 'swing_2')
  assert.equal(json.accessors[clip.samplers[0].input].max[0], 96)
  assert.ok(r1.contract.motions.some((x) => x.part === 'beams' && x.motion === 'orbit'), 'the orbit is listed as exported at rest')
  // the cameras stand outside the swing
  const roots = json.scenes[0].nodes.map((i) => json.nodes[i].name)
  assert.ok(roots.includes('cam_drift') && roots.includes('look_drift'))
})

test('a step takes its title, body, facts and labels from the preset; its show from the state the preset sets', async () => {
  const dir = unit(base({ labels: [{ anchor: 'mid', text: 'Core' }] }))
  const r = await exportSpec(dir, { out: tmp(), ffmpeg: 'true' })
  const [look, near] = r.manifest.steps
  assert.equal(look.title, 'The whole of it'); assert.equal(look.body, 'A cluster in a ring.')
  assert.deepEqual(look.facts, [{ label: 'Grains', value: '1000' }])
  assert.deepEqual(look.labels, [{ anchor: 'label_mid', text: 'Core' }])
  assert.deepEqual(look.show, ['sci_demo_core', 'sci_demo_rim'])
  assert.deepEqual(near.show, ['sci_demo_core'], 'state 2 shows the core alone')
  assert.match(near.title, /^TODO: close/)
})

test('the limits: the schema refuses a spec Scienced cannot take, and so does the export', async () => {
  // schema: 33 parts, 5 facts, 9 labels on a step, a solid part on the stage
  const many = base({ parts: Array.from({ length: 33 }, (_, i) => ({ id: `p${i}`, role: 'principle', form: 'cluster', at: [0, 0], sigma: 0.1, count: 10 })) })
  assert.ok(validateSpec(many).some((p) => /parts/.test(p)), 'more than 32 parts')
  const facts = base(); facts.presets.look.text.facts = Array.from({ length: 5 }, (_, i) => ({ label: `f${i}`, value: 'v' }))
  assert.ok(validateSpec(facts).length, 'five facts')
  const labels = base(); labels.presets.look.text.labels = Array.from({ length: 9 }, () => ({ anchor: 'mid', text: 'x' }))
  assert.ok(validateSpec(labels).length, 'nine labels')
  const solidOnStage = base({ parts: [...base().parts, { id: 'slab', role: 'context', form: 'solid', shape: 'box', size: [1, 1, 1], color: 'steel' }] })
  assert.ok(validateSpec(solidOnStage).some((p) => /targets/.test(p)), 'a solid part with the stage target')
  assert.deepEqual(validateSpec({ ...solidOnStage, targets: ['scienced'] }), [])
  assert.ok(validateSpec({ ...solidOnStage, targets: ['scienced'], parts: [...base().parts, { id: 'slab', role: 'context', form: 'solid', shape: 'box', color: 'steel' }] }).some((p) => /size/.test(p)), 'a box needs its size')
  assert.ok(validateSpec({ ...solidOnStage, targets: ['scienced'], parts: [...base().parts, { id: 'slab', role: 'context', form: 'solid', shape: 'box', size: [1, 1, 1], color: '#ff0000' }] }).length, 'a solid takes a swatch, not a hex')
  // the export: a spec without the scienced target, nine labels by default, a node name over 64 characters
  await assert.rejects(buildSpec(unit(base({ targets: ['stage'] }))), /scienced in its targets/)
  const nine = base({ labels: Array.from({ length: 9 }, (_, i) => ({ anchor: 'mid', text: `l${i}` })) })
  await assert.rejects(buildSpec(unit(nine)), /9 labels, at most 8/)
  const long = base({ id: 'a-very-long-unit-name-for-a-scienced-test', type: 'a-very-long-unit-name-for-a-scienced-test' })
  long.parts[0].id = 'a_part_id_of_thirty_characters'; long.steps = { 0: { show: 'none' }, 1: { show: 'all' } }
  await assert.rejects(buildSpec(unit(long)), /node name/)
  // the pure check
  const step = (k) => ({ id: `s${k}`, title: 't', body: 'b', show: [], play: [], labels: [], facts: [] })
  assert.deepEqual(sciencedLimits({ bytes: 1000, toggles: ['a'], steps: [step(1)], names: ['a_b-C9'] }), [])
  const bad = sciencedLimits({
    bytes: 13 * 1024 * 1024, toggles: Array.from({ length: 33 }, (_, i) => `t${i}`), names: ['has.dot', 'x'.repeat(65)],
    steps: [{ ...step(1), labels: Array(9).fill({ anchor: 'a', text: 'x' }), facts: Array(5).fill({ label: 'l', value: 'v' }) }, ...Array.from({ length: 40 }, (_, i) => step(i + 2))],
  })
  for (const re of [/33 toggled/, /41 steps/, /has\.dot/, /x{65}/, /9 labels/, /5 facts/, /13\.00 MB/]) assert.ok(bad.some((p) => re.test(p)), String(re))
})

test('the solid parts become a draft in Scienced\'s vocabulary, in metres (scienced.unit)', () => {
  const spec = base({ targets: ['scienced'], scienced: { unit: 0.5, ground: 'floor' } })
  spec.parts.push(
    { id: 'slab', role: 'context', form: 'solid', shape: 'box', at: [0, -1, 0], size: [4, 0.4, 4], color: 'graphite', finish: 'matte' },
    { id: 'post', role: 'principle', form: 'solid', shape: 'cylinder', parent: 'slab', at: [1, 1, 0], radius: 0.2, height: 2 },
    { id: 'hint', role: 'label', form: 'solid', shape: 'arrow', from: [-2, 1, 0], to: [-0.5, 0.2, 0], color: 'amber', finish: 'glow' },
  )
  const dir = unit(spec)
  const res = compileScene(dir)
  assert.equal(res.lock.tiers[0].parts.slab.grains, 0, 'a solid part has no grains')
  const d = draftOf(resolve(res.scene), { unit: 0.5, ground: 'floor' })
  assert.equal(d.draft, 1); assert.equal(d.scene.ground, 'floor')
  assert.deepEqual(d.scene.parts, [
    { id: 'slab', shape: 'box', at: [0, -0.5, 0], color: 'graphite', finish: 'matte', size: [2, 0.2, 2] },
    { id: 'post', shape: 'cylinder', parent: 'slab', at: [0.5, 0.5, 0], color: 'paper', finish: 'satin', radius: 0.1, height: 1 },
    { id: 'hint', shape: 'arrow', at: [0, 0, 0], color: 'amber', finish: 'glow', from: [-1, 0.5, 0], to: [-0.25, 0.1, 0] },
  ])
  assert.equal(draftOf(resolve(compileScene(unit(base())).scene)), null, 'no solid parts, no draft')
})

test('the solid parts through Scienced\'s compiler: merged under the body as <unit>_<part>, the same bytes twice', { skip: !hasScienced && 'no Scienced checkout at the pinned commit' }, async () => {
  const spec = base({ targets: ['scienced'] })
  spec.parts.push({ id: 'slab', role: 'context', form: 'solid', shape: 'box', at: [0, -1, 0], size: [4, 0.4, 4], color: 'graphite' })
  const dir = unit(spec)
  const a = await buildSpec(dir), b = await buildSpec(dir)
  assert.ok(a.bytes.equals(b.bytes))
  const n = names(a.bytes)
  for (const x of ['sci_demo_core', 'sci_demo_rim', 'sci_demo_slab', 'label_mid']) assert.ok(n.includes(x), x)
  assert.ok(a.toggles.includes('sci_demo_slab'))
  const r = await exportSpec(dir, { out: tmp(), ffmpeg: 'true' })
  assert.ok(JSON.parse(readFileSync(join(r.dir, 'sci-demo.draft.json'), 'utf8')).scene.parts.length === 1)
})

test('the pin goes into scene.yaml by line: the rest of the file is untouched, a second pin replaces the first', () => {
  const dir = join(tmp(), 'lhc-fcc-rings')
  cpSync(RINGS, dir, { recursive: true })
  const before = readFileSync(join(dir, 'scene.yaml'), 'utf8').split('\n')
  const shaA = 'a'.repeat(64), shaB = 'b'.repeat(64)
  pinSpec(dir, 'points-light', shaA)
  pinSpec(dir, 'points-light', shaB)
  const after = readFileSync(join(dir, 'scene.yaml'), 'utf8').split('\n')
  assert.deepEqual(after.filter((l) => !/points-light/.test(l)), before, 'one line added, nothing else moved')
  assert.equal(after.filter((l) => l === `    points-light: ${shaB}`).length, 1)
  const v = JSON.parse(readFileSync(join(dir, 'visual.json'), 'utf8'))
  assert.equal(v.export.scienced.sha256['points-light'], shaB, 'compiled again: visual.json carries it')
  // a spec with no scienced block gets one
  const d2 = unit(base())
  pinSpec(d2, 'points-dark', shaA)
  assert.equal(compileScene(d2).scene.scienced.sha256['points-dark'], shaA)
  assert.throws(() => pinSpec(d2, 'points-dim', shaA), /pinSpec/)
  const d3 = join(tmp(), 'sci-demo'); mkdirSync(d3); writeFileSync(join(d3, 'scene.yaml'), JSON.stringify(base()))
  assert.throws(() => pinSpec(d3, 'points-dark', shaA), /block/, 'a flow-style file is refused, not broken')
})

test('a spec unit\'s export still compiles: CompileError on a broken spec, not a half-written folder', async () => {
  const s = base(); s.parts[0].form = 'nope'
  await assert.rejects(buildSpec(unit(s)), (e) => e instanceof CompileError)
})
