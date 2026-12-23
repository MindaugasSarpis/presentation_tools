// The Scienced target's bare layout (scienced.layout: bare, lib/engine/targets/scienced.mjs buildBare) and its escape,
// the gltf-builder part: a unit moved from its own build.mjs keeps its bytes. A small spec here shows the layout's order
// (the draft first, the modules' nodes, their clips, then the steps' cameras), its cameras (placed in a module's frame,
// or a draft step's) and what it refuses. The units moved from their build.mjs (pet-scanner and timepix-chip): at
// 1.0.1 their drafts held make_draft.py 1.0.0's values (the committed 1.0.0 drafts: pet-scanner/body/draft.json, and
// scienced/timepix-chip/draft.json at the repository's root) and the spec route gave 1.0.0's bytes. 1.1.0 (dark stage,
// no floor, no stands, modelled figures) takes parts out and changes a few: the lists below say which, the rest is
// still 1.0.0's value for value, and, where the pinned Scienced checkout is, the spec route gives the pinned files.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { stringify as yaml } from 'yaml'
import { ROOT, loadVisuals, problems } from '../lib/manifest.mjs'
import { compileScene, validateSpec, CompileError } from '../lib/engine/compile.mjs'
import { resolve } from '../lib/engine/scene.js'
import { evaluate } from '../lib/engine/expr.js'
import { orbit } from '../lib/engine/recipes/geometry.js'
import { bareDraft, buildBare, sciencedBudget, stageExtras, withStage, STAGE_NODE } from '../lib/engine/targets/scienced.mjs'
import { readGlb, writeGlb } from '../lib/scienced/gltf.mjs'
import { checkMath, mathProbe, MATH_PROBE } from '../lib/scienced/shapes.mjs'
import { sciencedCheckout } from '../lib/scienced/checkout.mjs'
import { unitCode } from '../lib/engine/checks/gate.mjs'

const sha = (b) => createHash('sha256').update(b).digest('hex')
let hasScienced = true
try { sciencedCheckout() } catch { hasScienced = false }
const NO_SCIENCED = !hasScienced && 'no Scienced checkout at the pinned commit'
// a build with a gltf-builder needs the V8 the bytes were pinned with (checkMath): Node 24
const NO_BUILD = NO_SCIENCED || (mathProbe() !== MATH_PROBE.value && `this node's V8 rounds ** 2.4 otherwise (${process.version}): the bytes need Node 24`)

// ---- the orbit recipe ------------------------------------------------------------------------------------------

test('orbit: a camera d from its target, az from +z toward +x, el up, as the units\' build.mjs placed them', () => {
  const [x, y, z] = orbit({ target: [1, 2, 3], az: 90, el: 0, d: 2 })
  assert.ok(Math.abs(x - 3) < 1e-15 && y === 2 && Math.abs(z - 3) < 1e-15)
  assert.deepEqual(orbit({ target: [0, 0, 0], az: 0, el: 90, d: 1 }).map((v) => Math.round(v * 1e12) / 1e12), [0, 1, 0])
  // build.mjs's orbit(), its operations in its order: az·π/180, then t + d·sin(az)·cos(el)
  const was = (t, azDeg, elDeg, d) => { const az = azDeg * Math.PI / 180, el = elDeg * Math.PI / 180; return [t[0] + d * Math.sin(az) * Math.cos(el), t[1] + d * Math.sin(el), t[2] + d * Math.cos(az) * Math.cos(el)] }
  for (const [t, a, e, d] of [[[0.605, 0.22574999999999998, 0.0546875], 78, 15, 0.25], [[0.429, 0, 0.25], -50, 26, 0.245], [[-6.35, 0.25, 0.30000000000000004], -24, 36, 6.2]]) {
    assert.deepEqual(orbit({ target: t, az: a, el: e, d }), was(t, a, e, d))
  }
  assert.deepEqual(evaluate({ recipe: 'orbit', target: '$t', az: 30, el: 10, d: 2 }, { vars: { t: [1, 1, 1] }, inputs: {} }), orbit({ target: [1, 1, 1], az: 30, el: 10, d: 2 }))
})

// ---- the V8 the bytes need -------------------------------------------------------------------------------------

test('checkMath: another V8\'s ** 2.4 is refused, with the escape timepix-chip has for zlib', () => {
  assert.doesNotThrow(() => checkMath({ probe: MATH_PROBE.value, env: {} }))
  assert.throws(() => checkMath({ probe: 0.406448301146754, env: {}, what: 'the bytes' }), /the bytes need the V8 they were pinned with \(Node 24 of the outreach_talks env\): srgb\(0\.67\) is 0\.406448301146754 .*SLIDEV_VISUALS_ANY_TOOLS=1/)
  assert.doesNotThrow(() => checkMath({ probe: 0.406448301146754, env: { SLIDEV_VISUALS_ANY_TOOLS: '1' } }))
  // the probe is the colour function itself, at run time: Node 22 (V8 12.4) gives the other value
  assert.ok([MATH_PROBE.value, 0.406448301146754].includes(mathProbe()), String(mathProbe()))
})

// ---- a small bare spec ----------------------------------------------------------------------------------------

const tmp = () => mkdtempSync(join(tmpdir(), 'scienced-bare-'))
const MODULE = `import { Geo } from ${JSON.stringify(join(ROOT, 'lib', 'scienced', 'shapes.mjs'))}
export async function build(g, ctx) {
  const m = g.material({ name: 'lamp_glass', pbrMetallicRoughness: { baseColorFactor: [1, 0.8, 0.2, 1], metallicFactor: 0, roughnessFactor: 1 } })
  if (!ctx.params.skip) g.node({ name: 'lamp', t: [0, ctx.params.y, 0], mesh: g.mesh('lamp', [{ geo: new Geo().box([0, 0, 0], [0.2, 0.2, 0.2]).out(), material: m }]) })
  g.node({ name: 'label_lamp', parent: ctx.params.skip ? null : 'lamp', t: [0, 0.1, 0] })
  ctx.log('lamp made')
  return {
    clips: { lamp_blinks: [{ node: 'label_lamp', path: 'scale', times: [0, 1], values: [1, 1, 1, 0, 0, 0], step: true }] },
    anchors: ['label_lamp'],
    stats: ({ glb, steps, toggle }) => ({ bytes: glb.length, steps: steps.length, toggled: toggle.length }),
  }
}
`
const bareSpec = (more = {}) => ({
  spec: 1, id: 'bare-demo', version: '0.1.0', title: 'A bare layout', licence: 'CC0', credit: 'none', type: 'bare-demo', name: 'demo', seed: 1,
  targets: ['scienced'],
  scienced: {
    layout: 'bare', generator: 'the demo\'s own build', cameraIds: 'underscore', words: [3, 40], ground: 'floor',
    title: 'A bare layout', summary: 'A box from the draft and a lamp from a module, for the tests.', toggle: ['box', 'lamp'],
    draft: { steps: [{ id: 'first', camera: { focus: ['box'], view: 'front' }, show: ['box'], labels: ['box'] }] },
  },
  let: { at: [0, 0.5, 0] },
  parts: [
    { id: 'box', role: 'principle', form: 'solid', shape: 'box', size: [1, 1, 1], at: [0, 0.5, 0], color: 'steel' },
    { id: 'lamp', role: 'principle', form: 'gltf-builder', module: 'world.mjs', toggles: ['lamp'], params: { y: { add: [1, 0.5] } } },
  ],
  motions: [{ id: 'box_bobs', duration: 2, tracks: [{ kind: 'bob', part: 'box', offset: [0, 0.2, 0] }] }],
  presets: {
    'near-box': { note: 'the box, as the draft framed it', camera: { draft: 'first' }, text: { title: 'The box', body: 'A box, seen from the front, and a lamp.', show: ['box', 'lamp'], play: ['box_bobs', 'lamp_blinks'], labels: [{ part: 'box', text: 'Box' }, { anchor: 'lamp', text: 'Lamp' }] } },
    'lamp-close': { note: 'the lamp, in its own frame', camera: { position: { recipe: 'orbit', target: '$at', az: 30, el: 20, d: 3 }, target: '$at', fov: 30, parent: 'lamp' }, text: { title: 'The lamp', body: 'The lamp alone, from close by.', show: ['lamp'] } },
  },
  budget: { parts: 1, motions: 1 },
  ...more,
})
function unit(spec, module = MODULE) {
  const dir = join(tmp(), spec.id)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'scene.yaml'), yaml(spec))
  writeFileSync(join(dir, 'world.mjs'), module)
  return dir
}
const refusal = (spec) => { try { compileScene(unit(spec)); return null } catch (e) { if (!(e instanceof CompileError)) throw e; return e.problems.join('\n') } }

test('scienced.layout: bare: the draft of the solid parts, the motions and the draft\'s own steps', () => {
  const s = bareSpec()
  assert.deepEqual(validateSpec(s), [])
  const res = compileScene(unit(s))
  const d = bareDraft(resolve(res.scene), res.scene)
  assert.deepEqual(d.scene.parts, [{ id: 'box', shape: 'box', size: [1, 1, 1], at: [0, 0.5, 0], color: 'steel' }], 'the solid parts only, their keys as written')
  assert.deepEqual(d.scene.motions.map((m) => m.id), ['box_bobs'])
  assert.deepEqual(d.steps.map(({ id, camera, show, play, labels }) => ({ id, camera, show, play, labels })), [{ id: 'first', camera: { focus: ['box'], view: 'front' }, show: ['box'], play: [], labels: [{ part: 'box', text: 'box' }] }])
  assert.equal(d.scene.ground, 'floor')
  // the gltf-builder part: no grains, its module a name (never worked out), its params worked out
  assert.equal(res.lock.tiers[0].total, 0)
  const lamp = resolve(res.scene).parts.find((p) => p.id === 'lamp')
  assert.deepEqual(lamp.params.params, { y: 1.5 })
  assert.equal(lamp.params.module, undefined)
})

test('scienced.layout: bare refuses what it cannot lay out', () => {
  const grain = bareSpec(); grain.parts.push({ id: 'dust', role: 'context', form: 'cluster', at: [0, 0], sigma: 1, count: 10, color: '#ffffff' })
  assert.match(refusal(grain), /dust\): the bare layout takes solid and gltf-builder parts only/)
  const nolayout = bareSpec(); delete nolayout.scienced.layout
  const why = refusal(nolayout)
  assert.match(why, /scienced\.generator, scienced\.cameraIds, scienced\.toggle, scienced\.words, scienced\.draft: with scienced\.layout: bare only/)
  assert.match(why, /a gltf-builder writes into the bare layout only/)
  const draft = bareSpec(); draft.scienced.compile = 'draft'
  assert.match(refusal(draft), /scienced\.layout: bare lays out the merged route/)
  const unlabelled = bareSpec(); unlabelled.scienced.draft.steps[0].labels = []
  assert.match(refusal(unlabelled), /no scienced\.draft step labels 'box', so the compiler places no label_box/)
  const nostep = bareSpec(); nostep.presets['near-box'].camera = { draft: 'second' }
  assert.match(refusal(nostep), /camera\.draft: no scienced\.draft step 'second'/)
  const framed = bareSpec(); framed.presets['near-box'].camera = { focus: ['box'], view: 'front' }
  assert.match(refusal(framed), /a framed camera is the draft's/)
  const shown = bareSpec(); shown.presets['lamp-close'].text.show = ['lamp', 'ghost']
  assert.match(refusal(shown), /text\.show: 'ghost' is no solid part and no gltf-builder's toggle/)
  const untoggled = bareSpec(); untoggled.scienced.toggle = ['lamp']
  assert.match(refusal(untoggled), /text\.show: 'box' is not in scienced\.toggle/)
  const track = bareSpec(); track.motions[0].tracks[0].part = 'lamp'
  assert.match(refusal(track), /tracks\[0\]: no solid part 'lamp'/, 'a draft motion moves a solid part, never a module\'s node')
  const stage = bareSpec({ targets: ['stage', 'scienced'] })
  assert.ok(refusal(stage), 'a gltf-builder is Scienced-only')
  // a module outside the unit's folder would escape the gate's count of the unit's code
  for (const module of ['../world.mjs', 'lib/../../world.mjs', '/tmp/world.mjs', '.hidden/world.mjs']) {
    const away = bareSpec(); away.parts[1].module = module
    assert.match(refusal(away), /parts\[1\] \(lamp\)\.module/, module)
  }
  const inLib = bareSpec(); inLib.parts[1].module = 'lib/world.v2.mjs'
  assert.deepEqual(validateSpec(inLib), [])
  // the merged route's own layout still refuses a placed camera and a step's show (it places cam_ from the pose)
  const merged = bareSpec(); delete merged.scienced.layout; for (const k of ['generator', 'cameraIds', 'toggle', 'words', 'draft']) delete merged.scienced[k]; merged.parts.pop()
  assert.match(refusal(merged), /presets\.near-box\.camera: a placed or framed camera goes to Scienced with scienced\.compile: draft or scienced\.layout: bare/)
  // 77 parts are fine in the bare layout (the toggle list is what toggles), not on the merged route's own
  const many = bareSpec(); for (let i = 0; i < 40; i++) many.parts.push({ id: `p${i}`, role: 'principle', form: 'solid', shape: 'sphere', radius: 0.1 })
  assert.deepEqual(validateSpec(many), [])
})

test('scienced.layout: bare builds in build.mjs\'s order: the draft, the module, its clips, the steps\' cameras', { skip: NO_BUILD }, async () => {
  const dir = unit(bareSpec())
  const said = []
  const b = await buildBare(dir, { log: (s) => said.push(s) })
  assert.deepEqual(said, ['lamp made'])
  const { json } = readGlb(b.glb)
  assert.equal(json.asset.generator, 'the demo\'s own build')
  const names = json.nodes.map((n) => n.name)
  // the draft whole, first, unprefixed: Scienced's box, its floor and the label it places
  assert.deepEqual(names.slice(0, 3).sort(), ['box', 'ground', 'label_box'])
  assert.deepEqual(names.slice(3), ['lamp', 'label_lamp', 'cam_near_box', 'look_near_box', 'cam_lamp_close', 'look_lamp_close'])
  assert.deepEqual((json.animations || []).map((a) => a.name), ['box_bobs', 'lamp_blinks'], 'the draft\'s motions, then the module\'s clips')
  // a placed camera in the module's node's frame, its place the orbit recipe's
  const lamp = names.indexOf('lamp'), cam = names.indexOf('cam_lamp_close')
  assert.ok(json.nodes[lamp].children.includes(cam))
  assert.deepEqual(json.nodes[cam].translation, orbit({ target: [0, 0.5, 0], az: 30, el: 20, d: 3 }).map((v) => Math.round(v * 1e7) / 1e7))
  // a draft step's camera, at the root, rounded to 4 decimals
  const framed = b.compiled.steps[0].camera
  assert.deepEqual(json.nodes[names.indexOf('cam_near_box')].translation, framed.position.map((v) => Math.round(v * 1e4) / 1e4))
  // the manifest: no shareStep, no credits step; the toggle list as written; labels on the draft's part and the module's anchor
  assert.deepEqual(Object.keys(b.manifest), ['format', 'title', 'summary', 'scene', 'steps', 'sources'])
  assert.deepEqual(b.manifest.scene, { model: './scene.glb', toggle: ['box', 'lamp'] })
  assert.deepEqual(b.manifest.steps.map((s) => s.id), ['near-box', 'lamp-close'])
  assert.deepEqual(b.manifest.steps[0].camera, { position: 'cam_near_box', target: 'look_near_box', fov: framed.fov ?? 45 })
  assert.deepEqual(b.manifest.steps[0].labels, [{ anchor: 'label_box', text: 'Box' }, { anchor: 'label_lamp', text: 'Lamp' }])
  assert.deepEqual(b.manifest.steps[1].play, [])
  assert.equal(b.explainer.toString(), JSON.stringify(b.manifest, null, 2) + '\n')
  // the module's stats, from the built model
  assert.deepEqual(JSON.parse(b.stats.toString()), { bytes: b.glb.length, steps: 2, toggled: 2 })
  // deterministic
  assert.equal(sha((await buildBare(dir)).glb), sha(b.glb))
  // the budget check holds a kind-scienced unit's build to its pins, file by file
  const pinned = (glb, stats) => bareSpec({ visual: { kind: 'scienced', bake: { cmd: ['node'], outputs: { 'scene.glb': 'bare-demo-{version}.glb', 'stats.json': 'bare-demo-{version}.stats.json' } }, build: { outputs: { 'bare-demo-0.1.0.glb': { sha256: glb, size: b.glb.length }, 'bare-demo-0.1.0.stats.json': { sha256: stats, size: b.stats.length } } }, scienced: { slug: 'bare-demo' } } })
  const held = await sciencedBudget(unit(pinned(sha(b.glb), sha(b.stats))), {})
  assert.equal(held.status, 'pass', held.summary); assert.equal(held.details.pins, 'same'); assert.match(held.summary, /the build is the pinned bytes$/)
  const moved = await sciencedBudget(unit(pinned(sha(b.glb), '0'.repeat(64))), {})
  assert.equal(moved.status, 'fail'); assert.equal(moved.details.pins, 'differ')
  assert.match(moved.summary, /^bare-demo-0\.1\.0\.stats\.json: the build gives [0-9a-f]{12}… \(\d+ B\), not the pinned 000000000000…/)
  // the budget check of the bare layout: the draft's parts and motions and the model's counts
  const budget = await sciencedBudget(dir, { parts: 1, motions: 1, nodes: 5 })
  assert.equal(budget.status, 'fail')
  assert.match(budget.summary, /nodes: 9, over budget\.nodes 5/)
  assert.equal(budget.details.route, 'bare')
})

test('scienced.layout: bare refuses a build whose names are not in the model, or whose words are not the unit\'s', { skip: NO_BUILD }, async () => {
  // a toggle the module did not make
  await assert.rejects(buildBare(unit(bareSpec({ parts: [...bareSpec().parts.slice(0, 1), { ...bareSpec().parts[1], params: { y: 1, skip: true } }] }))), /world\.mjs made no node 'lamp'/)
  // a clip no step can play, a label no node carries
  const play = bareSpec(); play.presets['lamp-close'].text.play = ['lamp_fades']
  await assert.rejects(buildBare(unit(play)), /step lamp-close: no clip lamp_fades/)
  const label = bareSpec(); label.presets['lamp-close'].text.labels = [{ anchor: 'bulb', text: 'Bulb' }]
  await assert.rejects(buildBare(unit(label)), /no node label_bulb \(no gltf-builder made it\)/)
  // the unit's own rule on words
  const words = bareSpec(); words.scienced.words = [10, 40]
  await assert.rejects(buildBare(unit(words)), /step near-box: 9 words \(scienced\.words asks for 10 to 40\)/)
  // a module that exports no build
  await assert.rejects(buildBare(unit(bareSpec(), 'export const nothing = 1\n')), /world\.mjs exports no build\(g, ctx\)/)
})

// ---- the units ---------------------------------------------------------------------------------------

const UNITS = {
  'pet-scanner': {
    old: join(ROOT, 'pet-scanner', 'body', 'draft.json'), oldSha: '9001de76ed7a9b617f551a2d65a2eece72cd675a6b9187b98d688dac55cb91ea', builder: 'ring',
    first: '3576adf3b965c180415d27f9562520ea40b93e65157dad888740d674c4ab49df',   // the model published as version 1
    // the patient and the mouse are world.mjs's meshes now, not capsules and balls
    removed: ['solid_torso', 'solid_head', 'solid_leg_l', 'solid_leg_r', 'solid_arm_l', 'solid_arm_r', 'glass_torso', 'glass_head', 'glass_leg_l', 'glass_leg_r', 'glass_arm_l', 'glass_arm_r',
      'scan_cut', 'scan_leg_l', 'scan_leg_r', 'mouse_head', 'mouse_ear_l', 'mouse_ear_r', 'mouse_tail'],
    changed: ['bed_top', 'pallet_out', 'pallet_in', 'mouse'],   // a wider couch for a body with arms; the mouse a group
    step: (s) => ({ ...s, labels: s.labels.map((l) => (l === 'solid_torso' ? 'body_solid' : l)), camera: s.id === 'cern-1977' ? { position: [9.7981, 1.4526, -3.2467], target: [9.0285, 0.4924, -4.9229] } : s.camera }),
  },
  'timepix-chip': {
    old: join(ROOT, '..', '..', 'scienced', 'timepix-chip', 'draft.json'), oldSha: '64935685d0d50eb219908e51ef2dd269d6c12725f3de22e1be34c0790507e65b', builder: 'world', first: null,
    removed: ['cap_stand'], changed: ['fam_plinth'], step: (s) => s,   // no stand under the capsule; the plinth a group (its label's place)
  },
}
// a value walk: the same keys in the same order, the same numbers (Object.is: −0 is −0)
function sameValues(was, now, at) {
  if (Array.isArray(was)) { assert.ok(Array.isArray(now) && now.length === was.length, `${at}: a list of ${was.length}`); was.forEach((x, i) => sameValues(x, now[i], `${at}[${i}]`)); return }
  if (was && typeof was === 'object') { assert.deepEqual(Object.keys(now), Object.keys(was), `${at}: the keys in make_draft.py's order`); for (const k of Object.keys(was)) sameValues(was[k], now[k], `${at}.${k}`); return }
  assert.ok(Object.is(was, now), `${at}: ${was} / ${now}`)
}

for (const [id, u] of Object.entries(UNITS)) {
  const dir = join(ROOT, id)
  test(`${id}: its draft is make_draft.py 1.0.0's value for value and key for key, but for what 1.1.0 took out or changed`, () => {
    const old = readFileSync(u.old)
    assert.equal(sha(old), u.oldSha, 'the committed 1.0.0 draft')
    const was = JSON.parse(old.toString('utf8'))
    const res = compileScene(dir)
    const now = bareDraft(resolve(res.scene), res.scene)
    const gone = new Set(u.removed), other = new Set(u.changed), ids = (parts) => parts.map((p) => p.id)
    assert.deepEqual(ids(now.scene.parts), ids(was.scene.parts).filter((x) => !gone.has(x)), 'no part added, none moved, these gone')
    for (const x of u.changed) assert.notDeepEqual(now.scene.parts.find((p) => p.id === x), was.scene.parts.find((p) => p.id === x), `${x} changed`)
    const rest = (parts) => parts.filter((p) => !gone.has(p.id) && !other.has(p.id))
    assert.equal(now.scene.ground, 'none', 'no floor')
    sameValues({ ...was.scene, ground: 'none', parts: rest(was.scene.parts) }, { ...now.scene, parts: rest(now.scene.parts) }, 'draft.scene')
    // the steps the compiler frames and labels from: their ids, cameras, show and play lists, the parts they label
    const only = (s) => ({ id: s.id, camera: s.camera, show: s.show, play: s.play, labels: s.labels.map((l) => l.part) })
    sameValues(was.steps.map(only).map(u.step), now.steps.map(only), 'draft.steps')
  })

  test(`${id}: a kind-scienced unit made from its spec, the old build retired, its escape counted as code`, () => {
    const v = loadVisuals(ROOT, { kind: 'scienced' }).find((x) => x.id === id)
    assert.equal(v.spec, 'scene.yaml')
    assert.equal(v.version, '1.1.0')
    assert.deepEqual(problems(v), [])
    assert.deepEqual(v.bake.cmd, ['node', '{dir}/../lib/engine/targets/scienced.mjs', '{dir}', '{outdir}'])
    assert.deepEqual(Object.keys(v.build.outputs), ['explainer.json', 'glb', 'stats.json'].map((f) => `${id}-1.1.0.${f}`))
    for (const f of ['build.mjs', 'text.mjs', 'draft/make_draft.py', 'body/make_draft.py']) assert.ok(!existsSync(join(dir, f)), `${f} is gone (in git history)`)
    const res = compileScene(dir)
    const escape = res.scene.parts.filter((p) => p.form === 'gltf-builder')
    assert.deepEqual(escape.map((p) => [p.id, p.module]), [[u.builder, 'world.mjs']], 'one escape: world.mjs')
    // the gate counts the unit's code below its folder: world.mjs and the libs it imports
    assert.deepEqual(unitCode(dir), [{ dir, exts: ['js', 'mjs', 'py'], except: ['golden', 'build', 'node_modules'] }])
  })

  test(`${id}: the spec route gives the pinned explainer.json, scene.glb and stats.json, with the stage's look at the root`, { skip: NO_BUILD }, async () => {
    const v = loadVisuals(ROOT, { kind: 'scienced' }).find((x) => x.id === id)
    const pin = (f) => v.build.outputs[`${id}-${v.version}.${f}`].sha256
    const b = await buildBare(dir)
    assert.equal(sha(b.glb), pin('glb'))
    assert.equal(sha(b.explainer), pin('explainer.json'))
    assert.equal(sha(b.stats), pin('stats.json'))
    const look = readGlb(b.glb).json.nodes.find((n) => n.name === STAGE_NODE)
    assert.deepEqual(look.extras, { stageBackground: '#050507', fog: false }, 'the talks\' black, no fog')
    // what Scienced holds: version 1 was 1.0.0's model (pet-scanner); a record of this version is of these bytes
    if (u.first) assert.equal(v.scienced.published[0].model_sha256, u.first)
    for (const r of v.scienced.published || []) if (r.visual === v.version) assert.equal(r.model_sha256, sha(b.glb), `Scienced's version ${r.version}`)
  })
}

// touch-screen (1.0.0, new on 22 Dec 2026): no earlier draft to compare with; its build is the pinned bytes, and the
// model published as version 1
test('touch-screen: a kind-scienced unit from its spec (one draft part, one escape); the spec route gives the pinned files, the model published as version 1', { skip: NO_BUILD }, async () => {
  const dir = join(ROOT, 'touch-screen')
  const v = loadVisuals(ROOT, { kind: 'scienced' }).find((x) => x.id === 'touch-screen')
  assert.equal(v.spec, 'scene.yaml')
  assert.deepEqual(problems(v), [])
  assert.deepEqual(v.bake.cmd, ['node', '{dir}/../lib/engine/targets/scienced.mjs', '{dir}', '{outdir}'])
  assert.deepEqual(Object.keys(v.build.outputs), ['explainer.json', 'glb', 'stats.json'].map((f) => `touch-screen-${v.version}.${f}`))
  const res = compileScene(dir)
  assert.deepEqual(res.scene.parts.filter((p) => p.form === 'gltf-builder').map((p) => [p.id, p.module]), [['world', 'world.mjs']], 'one escape: world.mjs')
  const pin = (f) => v.build.outputs[`touch-screen-${v.version}.${f}`].sha256
  const b = await buildBare(dir)
  assert.equal(sha(b.glb), pin('glb'))
  assert.equal(sha(b.explainer), pin('explainer.json'))
  assert.equal(sha(b.stats), pin('stats.json'))
  assert.deepEqual(readGlb(b.glb).json.nodes.find((n) => n.name === STAGE_NODE).extras, { stageBackground: '#050507', fog: false })
  // the hand's mesh is the committed bake's (bake/hand.py; the spec's bake.tools names its sha256)
  assert.match(v.bake.tools.blender, new RegExp(sha(readFileSync(join(dir, 'lib', 'hand.mesh')))))
  assert.deepEqual(v.scienced.published.map((x) => [x.version, x.visual, x.model_sha256]), [[1, '1.0.0', sha(b.glb)]])
})

// lhcb-trigger (1.0.0, new on 23 Dec 2026, not published): its build is the pinned bytes; the example decay in the
// stats is the PDG's masses, and the text's numbers for it are the stats'
test('lhcb-trigger: a kind-scienced unit from its spec (one draft part, one escape); the pinned files; the example decay and its numbers in the text', { skip: NO_BUILD }, async () => {
  const dir = join(ROOT, 'lhcb-trigger')
  const v = loadVisuals(ROOT, { kind: 'scienced' }).find((x) => x.id === 'lhcb-trigger')
  assert.equal(v.spec, 'scene.yaml')
  assert.deepEqual(problems(v), [])
  assert.deepEqual(Object.keys(v.build.outputs), ['explainer.json', 'glb', 'stats.json'].map((f) => `lhcb-trigger-${v.version}.${f}`))
  const res = compileScene(dir)
  assert.deepEqual(res.scene.parts.filter((p) => p.form === 'gltf-builder').map((p) => [p.id, p.module]), [['world', 'world.mjs']], 'one escape: world.mjs')
  const pin = (f) => v.build.outputs[`lhcb-trigger-${v.version}.${f}`].sha256
  const b = await buildBare(dir)
  assert.equal(sha(b.glb), pin('glb'))
  assert.equal(sha(b.explainer), pin('explainer.json'))
  assert.equal(sha(b.stats), pin('stats.json'))
  assert.deepEqual(readGlb(b.glb).json.nodes.find((n) => n.name === STAGE_NODE).extras, { stageBackground: '#050507', fog: false })
  // the example: B+ → J/ψ K+, J/ψ → μ+μ−, built from the PDG masses at 100 GeV/c
  const ex = JSON.parse(b.stats).example
  assert.equal(ex.mass_MeV, 5279.41)
  assert.equal(ex.massMuMu_MeV, 3096.9)
  assert.ok(Math.abs(ex.betaGamma - 100000 / 5279.41) < 1e-3)
  assert.ok(Math.abs(ex.meanFlight_mm - ex.betaGamma * 0.4908) < 1e-3)
  const d = Object.fromEntries(ex.daughters.map((x) => [x.name, x]))
  const fmt = (x, n) => (x).toFixed(n)
  // what the text says of it, from the stats: "0.41, 0.41, 0.61 mm" and "2.4, 1.9, 3.2 GeV/c"
  const m = JSON.parse(b.explainer), facts = m.steps.flatMap((s) => (s.facts || []).map((f) => f.value))
  assert.ok(facts.includes(`μ+ ${fmt(d.mu_plus.ip_mm, 2)}, μ− ${fmt(d.mu_minus.ip_mm, 2)}, K+ ${fmt(d.k_plus.ip_mm, 2)} mm`), 'impact parameters')
  assert.ok(facts.includes(`μ+ ${fmt(d.mu_plus.pT_MeV / 1000, 1)}, μ− ${fmt(d.mu_minus.pT_MeV / 1000, 1)}, K+ ${fmt(d.k_plus.pT_MeV / 1000, 1)} GeV/c`), 'transverse momenta')
  assert.equal(ex.flight_mm, 9)
  // the drawing: each impact-parameter bar (collision → label_ip_*) meets its track (vtx_d_*: at the decay point, +x
  // turned to the track) at a right angle and ends on it; each pT arrow's tip (label_pt_*) lies in the plane across the
  // beam (vtx +x) at the decay point, 2 mm per GeV/c for all three
  const G = readGlb(b.glb).json, byName = Object.fromEntries(G.nodes.map((n) => [n.name, n]))
  const pos = (n) => byName[n].translation, sub = (a, c) => a.map((x, i) => x - c[i]), dot = (a, c) => a.reduce((s, x, i) => s + x * c[i], 0)
  const crs = (a, c) => [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]], len = (a) => Math.hypot(...a)
  const rot = (q, v) => { const u = q.slice(0, 3), t = crs(u, v).map((x) => 2 * x); return v.map((x, i) => x + q[3] * t[i] + crs(u, t)[i]) }
  for (const n of ['vtx_ip', 'vtx_pt', 'vtx_decay']) assert.ok(!byName[n].translation && !byName[n].rotation && !byName[n].scale, `${n} in vtx's frame`)
  const DV = byName.vtx_d_mu_plus.translation
  for (const dg of ex.daughters) {
    const tr = byName[`vtx_d_${dg.name}`], dir = rot(tr.rotation, [1, 0, 0]), foot = pos(`label_ip_${dg.name}`)
    assert.deepEqual(tr.translation, DV)
    assert.ok(Math.abs(dot(foot, dir)) / len(foot) < 1e-5, `${dg.name}: the bar is at a right angle to the track`)
    assert.ok(len(crs(sub(foot, DV), dir)) < 1e-5, `${dg.name}: the bar ends on the track`)
    assert.ok(Math.abs(len(foot) - dg.ip_mm) < 5e-4, `${dg.name}: the bar is the impact parameter`)
    const tip = sub(pos(`label_pt_${dg.name}`), DV)
    assert.ok(Math.abs(tip[0]) < 1e-6, `${dg.name}: the arrow lies across the beam`)
    assert.ok(Math.abs(len(tip) / (dg.pT_MeV / 1000) - 2) < 2e-3, `${dg.name}: 2 mm per GeV/c`)
  }
  // nothing published yet; a scene label or a fact label reads the same in capitals (no lowercase Greek, no mm or MeV)
  assert.deepEqual(v.scienced.published, [])
  const yaml = readFileSync(join(dir, 'scene.yaml'), 'utf8')
  for (const [, t] of yaml.matchAll(/(?:label|anchor: \w+, text): "([^"]*)"/g)) assert.doesNotMatch(t, /[α-ω]|\b(mm|MeV|GeV|MHz|GB\/s)\b/, t)
})

test('timepix-chip: the counter reads the draft\'s pulse and clock (params.info, 1.0.0\'s draft.info.json)', () => {
  const info = JSON.parse(readFileSync(join(ROOT, '..', '..', 'scienced', 'timepix-chip', 'draft.info.json'), 'utf8'))
  const res = compileScene(join(ROOT, 'timepix-chip'))
  const R = resolve(res.scene)
  assert.deepEqual(R.parts.find((p) => p.id === 'world').params.params.info, info)
  for (const m of ['pixel_pulse', 'clock_ticks']) assert.equal(R.motions.find((x) => x.id === m).duration, info.loop, `${m} loops with the counter`)
})

test('scienced.stage: the model\'s own backdrop is the extras of a root node the viewer reads', () => {
  assert.equal(stageExtras(undefined), null)
  assert.deepEqual(stageExtras({ background: '#0A0B0C' }), { stageBackground: '#0a0b0c' })
  assert.deepEqual(stageExtras({ background: '#050507', fog: false }), { stageBackground: '#050507', fog: false })
  assert.deepEqual(stageExtras({ background: '#050507', toneMapping: 'aces' }), { stageBackground: '#050507', toneMapping: 'aces', exposure: 1 })
  // a compiled model (a whole draft's): the empty joins the scene's roots, the binary chunk is as it was
  const bin = Buffer.from([1, 2, 3, 4])
  const glb = writeGlb({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name: 'box' }], buffers: [{ byteLength: 4 }] }, bin)
  assert.equal(withStage(glb, undefined), glb)
  const out = readGlb(withStage(glb, { background: '#050507', fog: false }))
  assert.deepEqual(out.json.nodes, [{ name: 'box' }, { name: STAGE_NODE, extras: { stageBackground: '#050507', fog: false } }])
  assert.deepEqual(out.json.scenes[0].nodes, [0, 1])
  assert.deepEqual([...out.bin.subarray(0, 4)], [1, 2, 3, 4])
  assert.throws(() => withStage(withStage(glb, { background: '#050507' }), { background: '#050507' }), /already has a node 'stage_look'/)
  // the spec: a colour as #rrggbb, and nothing else in the block
  const ok = bareSpec(); ok.scienced.stage = { background: '#050507', fog: false }
  assert.deepEqual(validateSpec(ok), [])
  for (const stage of [{}, { background: 'black' }, { background: '#050507', fog: true }, { background: '#050507', glow: 1 }]) {
    const bad = bareSpec(); bad.scienced.stage = stage
    assert.ok(validateSpec(bad).length, JSON.stringify(stage))
  }
})

test('scienced.layout: bare with scienced.stage: stage_look at the root, after the modules\' nodes; the rest as without', { skip: NO_BUILD }, async () => {
  const plain = await buildBare(unit(bareSpec()))
  const spec = bareSpec(); spec.scienced.stage = { background: '#050507', fog: false }
  const b = await buildBare(unit(spec))
  const { json } = readGlb(b.glb), before = readGlb(plain.glb).json
  const names = json.nodes.map((n) => n.name), at = names.indexOf(STAGE_NODE)
  assert.deepEqual(names.filter((n) => n !== STAGE_NODE), before.nodes.map((n) => n.name))
  assert.equal(names[at - 1], 'label_lamp')
  assert.deepEqual(json.nodes[at], { name: STAGE_NODE, extras: { stageBackground: '#050507', fog: false } })
  assert.ok(json.scenes[0].nodes.includes(at), 'a root of the scene: the viewer looks at top-level nodes')
  assert.deepEqual(b.manifest, plain.manifest, 'the manifest does not know of it')
  // a module may not make that node itself
  const own = MODULE.replace("ctx.log('lamp made')", "g.node({ name: 'stage_look' })")
  await assert.rejects(buildBare(unit(spec, own)), /scienced\.stage: a module made a node 'stage_look'/)
})
