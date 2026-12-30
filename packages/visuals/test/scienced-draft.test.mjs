// A whole explainer as one Scienced draft (scienced.compile: draft, lib/engine/targets/scienced.mjs) and the geometry
// recipes it is written with (lib/engine/recipes/geometry.js). bubble-chamber 1.0.1 is the first such unit: its
// draft holds make_draft.py 1.0.0's values (the committed 1.0.0 draft, scienced/bubble-chamber/draft.json at the
// repository's root), its draft.json is the pinned bytes, and, where the pinned Scienced checkout is, the spec route
// gives the published scene.glb and explainer.json byte for byte.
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
import { wholeDraft, draftText, buildDraft, sciencedBudget } from '../lib/engine/targets/scienced.mjs'
import { pyRound, dist, helix, along, entry, racetrack, shift, join as joinPaths, affine, extreme, polar } from '../lib/engine/recipes/geometry.js'
import { gateUnit } from '../lib/engine/checks/gate.mjs'
import { sciencedCheckout } from '../lib/scienced/checkout.mjs'

const UNIT = join(ROOT, 'bubble-chamber')
const OLD = join(ROOT, '..', '..', 'scienced', 'bubble-chamber', 'draft.json')   // make_draft.py 1.0.0's output, committed
const OLD_SHA = 'b647c750f91795d3d1a533dd7c4afdde08a4a4066d2dcf20fbcec688f613bc69'   // bubble-chamber-1.0.0.draft.json
const sha = (b) => createHash('sha256').update(b).digest('hex')
let hasScienced = true
try { sciencedCheckout() } catch { hasScienced = false }

// ---- the recipes ---------------------------------------------------------------------------------------------

test('pyRound is Python\'s round(): the exact value, a tie to the even digit, −0 kept', () => {
  assert.equal(pyRound(0.03125, 4), 0.0312)   // an exact tie: to the even digit (toFixed would give 0.0313)
  assert.equal(pyRound(0.03135, 4), 0.0314)   // 0.03135 is a little over its decimal: not a tie
  assert.equal(pyRound(2.675, 2), 2.67)       // Python's doc example: the double is under 2.675
  assert.equal(pyRound(-0.00015, 4), -0.0001)
  assert.equal(pyRound(1.00005, 4), 1.0001)
  assert.ok(Object.is(pyRound(-1.8369701987210297e-16, 4), -0), 'round(-1.8e-16, 4) is -0.0')
  assert.ok(Object.is(pyRound(-0, 4), -0))
  assert.equal(pyRound(0.1 + 0.2, 4), 0.3)
  assert.equal(pyRound(123456.789049, 4), 123456.789)
})

test('dist is math.dist; the recipes give their shapes', () => {
  assert.equal(dist([0, 0, 0], [3, 4, 0]), 5)
  assert.equal(dist([1, 2, 3], [1, 2, 3]), 0)
  assert.equal(dist([0.1, 0.2, 0.3], [0.4, 0.6, 0.3]), 0.5)   // Python 3.12+: math.dist((.1,.2,.3),(.4,.6,.3)) is 0.5
  const p = polar({ r: 2, deg: 90, y: 1 })
  assert.ok(Math.abs(p[0]) < 1e-15 && p[1] === 1 && p[2] === 2)
  assert.deepEqual(entry({ radius: 1, y: 0.5, z: 0, inset: 0.25 }), [-0.75, 0.5, 0])
  const h = helix({ p0: [0, 0, 0], heading: 0, radius: 1, charge: 1, length: Math.PI / 2, n: 5 })
  assert.equal(h.length, 5)
  assert.ok(Math.abs(h[4][0] - 1) < 0.01 && Math.abs(h[4][2] - 1) < 0.01, 'a quarter turn of radius 1, toward +z')
  const clipped = helix({ p0: [0, 1, 0], heading: 0, radius: 100, charge: 1, length: 5, n: 3, clip: { radius: 1, y: [0, 2] } })
  assert.ok(clipped[2][0] < 1 && clipped[2][0] > 0.99, 'ends where it leaves the cylinder')
  assert.deepEqual(helix({ p0: [0, 0, 0], heading: 0, radius: 1, charge: 1, n: 3, reverse: true })[2], [0, 0, 0])
  assert.deepEqual(along({ path: [[0, 0, 0], [2, 0, 0], [2, 2, 0]], fraction: 0.75 }), [2, 1, 0])
  assert.equal(racetrack({ y: 1, z: 0, half: 1, radius: 0.5, seam: 0.2 }).length, 24)
  assert.deepEqual(shift({ of: [[1, 2, 3], [4, 5, 6]], minus: [1, 1, 1] }), [[0, 1, 2], [3, 4, 5]])
  assert.deepEqual(joinPaths({ paths: [[0, 0, 0], [[1, 1, 1], [2, 2, 2]]] }), [[0, 0, 0], [1, 1, 1], [2, 2, 2]])
  assert.deepEqual(affine({ of: [[1, 2, 3]], rows: [[1, 0, 0, 0], [0, 0, -1, 10], [0, 0, 0, 0.5]] }), [[1, 7, 0.5]])
  assert.deepEqual(extreme({ of: [[0, 0, 1], [0, 0, -2], [0, 0, -2]], axis: 2 }), [0, 0, -2])
  // a recipe in a spec value: its arguments are worked out first, then it is
  const ctx = { vars: { pi: Math.PI, edge: 3 }, inputs: {} }
  assert.deepEqual(evaluate({ recipe: 'shift', of: [1, 1, 1], plus: [{ add: [1, 1] }, '$edge', 0] }, ctx), [3, 4, 1])
  assert.throws(() => evaluate({ recipe: 'along', path: 'x', fraction: 0.5 }, ctx), /recipe along/)
  assert.deepEqual(evaluate({ recipe: 'no-such', a: 1 }, ctx), { recipe: 'no-such', a: 1 }, 'not a geometry recipe: an object')
})

// ---- bubble-chamber -------------------------------------------------------------------------------------------

test('bubble-chamber: its draft is make_draft.py 1.0.0\'s value for value and key for key, but for what 1.1.0 took out or changed', () => {
  const old = readFileSync(OLD)
  assert.equal(sha(old), OLD_SHA, 'the committed 1.0.0 draft')
  const res = compileScene(UNIT)
  const now = wholeDraft(resolve(res.scene), res.scene)
  const was = JSON.parse(old.toString('utf8'))
  // 1.1.0: no floor, no pedestal under Glaser's small chamber, which comes down by the pedestal's height, and a 2 m
  // scale bar (three boxes) where the figure of a capsule and a ball stood, labelled in the two steps that show it
  assert.deepEqual(was.scene.parts.find((p) => p.id === 'glaser').at, [2.9, 0, -0.75])
  was.scene.ground = 'none'
  was.scene.parts = was.scene.parts.filter((p) => p.id !== 'pedestal')
  was.scene.parts.find((p) => p.id === 'glaser').at = [2.9, -0.7, -0.75]
  const fig = was.scene.parts.findIndex((p) => p.id === 'figure')
  assert.equal(was.scene.parts[fig + 1].id, 'figure_head')
  was.scene.parts.splice(fig, 2,
    { id: 'scale_bar', shape: 'box', size: [0.03, 1.5, 0.03], at: [2.45, 0.75, 0.25], color: 'amber', finish: 'matte' },
    { id: 'scale_bar_foot', shape: 'box', parent: 'scale_bar', size: [0.24, 0.03, 0.03], at: [0, -0.735, 0], color: 'amber', finish: 'matte' },
    { id: 'scale_bar_top', shape: 'box', parent: 'scale_bar', size: [0.24, 0.03, 0.03], at: [0, 0.735, 0], color: 'amber', finish: 'matte' })
  for (const id of ['gargamelle', 'bebc-and-the-end']) {
    const st = was.steps.find((x) => x.id === id)
    st.show = st.show.map((x) => (x === 'figure' ? 'scale_bar' : x))
    st.labels.push({ part: 'scale_bar_top', text: '2 metres' })
  }
  // 1.2.0: the text cut short (the owner's word of 30 Dec 2026). The summary and each step's title, body and facts
  // are 1.2.0's; its labels are labels of 1.0.0's on the same parts in the same order, some left out, some shorter.
  const cur = JSON.parse(draftText(now))
  was.summary = cur.summary
  for (const st of was.steps) {
    const c = cur.steps.find((x) => x.id === st.id)
    st.title = c.title; st.body = c.body; st.facts = c.facts
    let k = 0
    for (const l of c.labels) {
      while (k < st.labels.length && st.labels[k].part !== l.part) k++
      assert.ok(k < st.labels.length, `${st.id}: a label on ${l.part}, one of 1.0.0's and in its order`)
      k++
    }
    st.labels = c.labels
  }
  const off = []
  const walk = (a, b, at) => {
    if (Array.isArray(a)) { assert.ok(Array.isArray(b) && b.length === a.length, `${at}: a list of ${a.length}`); a.forEach((x, i) => walk(x, b[i], `${at}[${i}]`)); return }
    if (a && typeof a === 'object') { assert.deepEqual(Object.keys(b), Object.keys(a), `${at}: the keys in make_draft.py's order`); for (const k of Object.keys(a)) walk(a[k], b[k], `${at}.${k}`); return }
    if (!Object.is(a, b)) off.push({ at, was: a, now: b })
  }
  walk(was, JSON.parse(draftText(now)), 'draft')
  // The one difference: in vee_decays' third track (the negative arm of the V, a path make_draft.py wrote unrounded,
  // as it wrote every motion), seven z values are a last digit apart. Its 2 mm steps call sin() and cos(): V8's
  // differ from glibc's by one unit in the last place for some angles (neither is correctly rounded everywhere), and
  // the walk carries it. The parts, which make_draft.py rounded to 4 decimals, are all equal.
  assert.deepEqual(off.map((o) => o.at), [7, 8, 9, 10, 11, 12, 13].map((i) => `draft.scene.motions[11].tracks[2].path[${i}][2]`))
  for (const o of off) assert.ok(Math.abs(o.was - o.now) <= 2 * Number.EPSILON * Math.abs(o.was), `${o.at}: ${o.was} and ${o.now} are an ulp or so apart`)
})

test('bubble-chamber: the draft text is the pinned draft.json, and visual.json is a Scienced unit made from the spec', () => {
  const v = loadVisuals(ROOT, { kind: 'scienced' }).find((x) => x.id === 'bubble-chamber')
  assert.equal(v.spec, 'scene.yaml')
  assert.deepEqual(problems(v), [])
  assert.ok(!v.builders, 'registers no builder')
  const res = compileScene(UNIT)
  const text = draftText(wholeDraft(resolve(res.scene), res.scene))
  const pin = v.build.outputs[`bubble-chamber-${v.version}.draft.json`]
  assert.equal(sha(text), pin.sha256)
  assert.equal(Buffer.byteLength(text), pin.size)
  assert.match(text, /"value": "\\u2248 20 K \(\\u2212253 \\u00b0C\)"/, 'past ASCII as \\uXXXX, as Python wrote it')
  assert.match(text, /^ {5}-0\.0,$/m, '−0 kept')
  // Scienced's version 1 is 1.0.0's model; a record of this version is of the pinned bytes
  assert.equal(v.scienced.published[0].model_sha256, 'f699f8df419d241dec8bbfd086a7d5017cae3e6487181e4bed72c76406de22db')
  for (const r of v.scienced.published) if (r.visual === v.version) assert.equal(r.model_sha256, v.build.outputs[`bubble-chamber-${v.version}.glb`].sha256, `Scienced's version ${r.version}`)
  // 1.2.0 (the concise text) is not published: Scienced's versions 1 and 2 still name 1.0.0's and 1.1.0's models
  assert.deepEqual(v.scienced.published.map((r) => [r.version, r.visual, r.model_sha256]), [
    [1, '1.0.0', 'f699f8df419d241dec8bbfd086a7d5017cae3e6487181e4bed72c76406de22db'],
    [2, '1.1.0', 'fe33594604977116223489294ab364ace8a5c5773eae0fc10b282d0fbc7bc221'],
  ])
})

test('bubble-chamber: the spec route gives the pinned scene.glb, explainer.json and draft.json', { skip: !hasScienced && 'no Scienced checkout at the pinned commit' }, () => {
  const v = loadVisuals(ROOT, { kind: 'scienced' }).find((x) => x.id === 'bubble-chamber')
  const pin = (f) => v.build.outputs[`bubble-chamber-${v.version}.${f}`].sha256
  const b = buildDraft(UNIT)
  assert.equal(sha(b.glb), pin('glb'))
  assert.equal(sha(b.explainer), pin('explainer.json'))
  assert.equal(sha(b.text), pin('draft.json'))
})

test('gate: a Scienced-only unit is held to Scienced\'s limits, and its probe is skipped with the reason', async () => {
  const run = (args) => (args[0] === 'shot' ? { status: 1, stdout: '', stderr: 'no browser reached d3d12' } : assert.fail(`no ${args[0]}`))
  const git = { head: () => 'c0ffee', changedSince: () => [], show: () => null }
  const g = await gateUnit(UNIT, { render: true, run, git, write: false })
  assert.equal(g.checks.probe.status, 'skipped')
  assert.match(g.checks.probe.summary, /Scienced-only/)
  assert.equal(g.checks.golden.status, 'skipped', 'd3d12 not reached')
  assert.equal(g.checks.schema.status, 'pass')
  assert.equal(g.checks.compile.status, 'pass')
  assert.equal(g.checks.budget.status, hasScienced ? 'pass' : 'skipped', g.checks.budget.summary)
  if (hasScienced) assert.deepEqual(g.checks.budget.details.used, { parts: 160, motions: 14, triangles: 79204, bytes: 1125172, steps: 14, toggles: 24 })   // 1.2.0's model (1.1.0's was 1 125 380 B)
  assert.notEqual(g.checks.lint.status, 'fail')
  if (hasScienced) {
    // over its own budget: the check says which number
    const over = await sciencedBudget(UNIT, { parts: 150, bytes: 2000000 })
    assert.equal(over.status, 'fail')
    assert.match(over.summary, /parts: 160, over budget\.parts 150/)
  }
})

// ---- what a whole draft refuses ---------------------------------------------------------------------------------

const tmp = () => mkdtempSync(join(tmpdir(), 'scienced-draft-'))
function unit(spec) {
  const dir = join(tmp(), spec.id)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'scene.yaml'), yaml(spec))
  return dir
}
const draftSpec = (more = {}) => ({
  spec: 1, id: 'draft-demo', version: '0.1.0', title: 'A whole draft', licence: 'CC0', credit: 'none', type: 'draft-demo', name: 'demo', seed: 1,
  targets: ['scienced'],
  scienced: { compile: 'draft', round: 4, ground: 'floor', title: 'A whole draft', summary: 'Two parts and a motion, for the tests.' },
  let: { arc: { recipe: 'helix', p0: [0, 1, 0], heading: 0, radius: 1, charge: 1, n: 4 } },
  parts: [
    { id: 'base', role: 'principle', form: 'solid', shape: 'box', size: [1, 0.2, 1], at: [0, 0.1, 0], color: 'graphite' },
    { id: 'track', role: 'principle', form: 'solid', shape: 'tube', path: '$arc', radius: 0.02, color: 'cobalt' },
    { id: 'bead', role: 'principle', form: 'solid', shape: 'sphere', radius: 0.05, at: { recipe: 'along', path: '$arc', fraction: 0.5 }, color: 'cobalt', finish: 'glow' },
  ],
  motions: [{ id: 'bead_runs', duration: 2, tracks: [{ kind: 'travel', part: 'bead', path: '$arc' }] }],
  presets: {
    look: { note: 'the whole', camera: { position: [3, 3, 3], target: [0, 0.5, 0], fov: 30 }, text: { title: 'The whole', body: 'A base and a track.', show: ['base', 'track', 'bead'], play: ['bead_runs'], labels: [{ part: 'track', text: 'Track' }] } },
    near: { note: 'framed by Scienced', camera: { focus: ['bead'], view: 'front' } },
  },
  budget: { parts: 3, motions: 1 },
  ...more,
})
const refusal = (spec) => { try { compileScene(unit(spec)); return null } catch (e) { if (!(e instanceof CompileError)) throw e; return e.problems.join('\n') } }

test('scienced.compile: draft: a whole draft from the spec, its recipes worked out and its parts rounded', () => {
  const s = draftSpec()
  assert.deepEqual(validateSpec(s), [])
  const res = compileScene(unit(s))
  const d = wholeDraft(resolve(res.scene), res.scene)
  assert.deepEqual(d.scene.parts.map((p) => p.id), ['base', 'track', 'bead'])
  assert.deepEqual(Object.keys(d.scene.parts[0]), ['id', 'shape', 'size', 'at', 'color'], 'the spec\'s keys, but the engine\'s (role, form)')
  assert.ok(d.scene.parts[1].path.flat().every((x) => x === pyRound(x, 4)), 'a part\'s numbers rounded to 4 decimals')
  assert.ok(d.scene.motions[0].tracks[0].path.flat().some((x) => x !== pyRound(x, 4)), 'a motion\'s as worked out')
  assert.deepEqual(d.steps.map((x) => x.id), ['look', 'near'])
  assert.deepEqual(d.steps[0].labels, [{ part: 'track', text: 'Track' }])
  assert.deepEqual(d.steps[1].camera, { focus: ['bead'], view: 'front' })
  assert.match(d.steps[1].title, /^TODO/, 'a step without text says TODO, which Scienced\'s publish check refuses')
  assert.equal(d.scene.ground, 'floor')
})

test('scienced.compile: draft refuses what a draft cannot hold; the merged route refuses the draft\'s fields', () => {
  const grain = draftSpec(); grain.parts.push({ id: 'dust', role: 'context', form: 'cluster', at: [0, 0], sigma: 1, count: 10, color: '#ffffff' })
  assert.match(refusal(grain), /dust\): scienced\.compile: draft takes solid parts only/)
  const anchor = draftSpec(); anchor.presets.look.text.labels = [{ anchor: 'mid', text: 'Mid' }]
  assert.match(refusal(anchor), /'mid' is an anchor; a whole draft labels a part/)
  const play = draftSpec(); play.presets.look.text.play = ['nothing']
  assert.match(refusal(play), /text\.play: no motion 'nothing'/)
  const track = draftSpec(); track.motions[0].tracks[0].part = 'ghost'
  assert.match(refusal(track), /tracks\[0\]: no part 'ghost'/)
  const stage = draftSpec({ targets: ['stage', 'scienced'] })
  assert.ok(refusal(stage), 'a solid part is Scienced-only')
  // the merged route (no compile: draft): motions, a preset's camera and a step's show are the draft's
  const merged = draftSpec(); delete merged.scienced.compile
  const why = refusal(merged)
  assert.match(why, /motions: a draft's motions go to Scienced with scienced\.compile: draft/)
  assert.match(why, /presets\.look\.camera/)
  assert.match(why, /presets\.look\.text\.show/)
  // a draft takes 160 parts; the merged route 32 toggles
  const many = draftSpec(); for (let i = 0; i < 40; i++) many.parts.push({ id: `p${i}`, role: 'principle', form: 'solid', shape: 'sphere', radius: 0.1 })
  assert.deepEqual(validateSpec(many), [])
  delete many.scienced.compile
  assert.ok(validateSpec(many).some((p) => /parts/.test(p)), 'over 32 parts on the merged route')
})

test('draftText: indent 1, −0 as -0.0, past ASCII escaped, numbers as JavaScript writes them', () => {
  const t = draftText({ a: [-0, 0, 2, 0.5], s: 'µ–' })
  assert.equal(t, '{\n "a": [\n  -0.0,\n  0,\n  2,\n  0.5\n ],\n "s": "\\u00b5\\u2013"\n}')
  assert.ok(Object.is(JSON.parse(t).a[0], -0))
})

test('the old build is retired: bubble-chamber builds through the engine\'s target', () => {
  for (const f of ['build.sh', 'make_draft.py', 'text.json']) assert.ok(!existsSync(join(UNIT, f)), `${f} is gone (in git history)`)
  const v = JSON.parse(readFileSync(join(UNIT, 'visual.json'), 'utf8'))
  assert.deepEqual(v.bake.cmd, ['node', '{dir}/../lib/engine/targets/scienced.mjs', '{dir}', '{outdir}'])
})
