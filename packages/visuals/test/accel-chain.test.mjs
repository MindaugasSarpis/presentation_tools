// accel-chain 1.0.0 (a spec: rings with orbiting bunches, a linac with the flow motion, labels that come up with their
// machine) and the engine's pieces that came with it: the flow motion (motions/flow.js, form polylines), labels that
// follow a part with no timeline (labels.js `follow`, the stage target's levels, followLevels for the fallback).
// No GPU: the builder runs in Node (test/helpers/).
import test from 'node:test'
import assert from 'node:assert/strict'
import { register } from 'node:module'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, cpSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parse, stringify } from 'yaml'
import { ROOT } from '../lib/manifest.mjs'
import { compileScene, checkCompiled, CompileError } from '../lib/engine/compile.mjs'
import { resolve, grainsOf, TIER_BUDGETS } from '../lib/engine/scene.js'
import { machine, stateAt, shows } from '../lib/engine/steps.js'
import { MOTION } from '../lib/engine/grainset.js'
import { labelsOf, followLevels, levelOf } from '../lib/engine/labels.js'
import { levelAt } from '../lib/engine/motions/flow.js'
import { ticker } from './helpers/machine.mjs'

const url = (p) => pathToFileURL(join(ROOT, p)).href
register(url('test/helpers/stage-hooks.mjs'), { data: { stub: url('test/helpers/stage-stub.mjs'), three: import.meta.resolve('three') } })
const THREE = await import('three')
const stub = await import(url('test/helpers/stage-stub.mjs'))
const { vertexShader, STILL } = await import('../lib/engine/looks/grain.js')
const orbit = await import('../lib/engine/motions/orbit.js')
const flow = await import('../lib/engine/motions/flow.js')
const { LOOKS } = await import('../lib/engine/looks.js')

const UNIT = join(ROOT, 'accel-chain')
const chain = JSON.parse(readFileSync(join(UNIT, 'input/chain.json'), 'utf8'))
const MACHINES = ['source', 'linac', 'psb', 'ps', 'sps', 'lhc']
const BEAMS = ['linac_beam', 'psb_beam', 'ps_beam', 'sps_beam', 'lhc_beam']
const events = []
globalThis.window = { dispatchEvent: (e) => { events.push(e.detail); return true }, addEventListener() {}, removeEventListener() {} }

test('accel-chain: the committed files are a fresh compile', () => {
  assert.ok(checkCompiled(UNIT).ok, 'visuals compile accel-chain')
  const { scene, lock } = compileScene(UNIT)
  assert.equal(scene.type, 'accel-chain'); assert.equal(scene.name, 'chain')
  assert.ok(lock)
})

test('accel-chain: the numbers: each speed follows from its energy; the labels carry them', () => {
  const M = { p: 938.27208816, h: 939.2941 }
  const BETA = { kinetic: (T, m) => { const g = 1 + T / m; return Math.sqrt(1 - 1 / (g * g)) }, momentum: (p, m) => p / Math.hypot(p, m), energy: (E, m) => Math.sqrt(1 - (m / E) ** 2) }
  // CERN's figure for a beam leaving the Booster is a kinetic energy, the PS's and the SPS's a momentum, the LHC's the beam's energy
  assert.deepEqual(chain.stages.map((s) => s.given), ['kinetic', 'kinetic', 'kinetic', 'momentum', 'momentum', 'energy'])
  for (const s of chain.stages) {
    const b = BETA[s.given](s.MeV, s.particle === 'proton' ? M.p : M.h)
    assert.ok(Math.abs(b - s.beta) < 1e-12, `${s.id}: beta`)
    const digits = s.speed.split('.')[1]?.length - 1 || 0
    assert.equal(s.speed, `${(b * 100).toFixed(digits)}%`, `${s.id}: ${s.speed} is beta ${b}`)
  }
  assert.deepEqual(chain.stages.map((s) => s.speed), ['0.979%', '52%', '94.8%', '99.935%', '99.99978%', '99.99999905%'])
  // the speeds rise along the chain and stay under the speed of light
  for (let i = 1; i < chain.stages.length; i++) assert.ok(chain.stages[i].beta > chain.stages[i - 1].beta && chain.stages[i].beta < 1)
  assert.deepEqual(chain.stages.map((s) => s.energy), ['45 keV', '160 MeV', '2 GeV', '26 GeV/c', '450 GeV/c', '6.8 TeV'])
  const model = labelsOf(resolve(compileScene(UNIT).scene))
  assert.deepEqual(model.labels.map((l) => l.text), chain.stages.map((s) => `${s.short} ${s.energy} ${s.speed} of c`))
  assert.deepEqual(model.labels.map((l) => l.anchor), ['source', 'linac4', 'psb', 'ps', 'sps', 'lhc'])
})

test('accel-chain: a transfer line is a tangent of both its rings, in the beams\' senses; the linac ends on the Booster', () => {
  const R = chain.rings
  const dist = (c, [a, b]) => Math.abs((b[0] - a[0]) * (a[1] - c[1]) - (a[0] - c[0]) * (b[1] - a[1])) / Math.hypot(b[0] - a[0], b[1] - a[1])
  // the sense a line's direction t has at the point p of a ring centred c: +1 anticlockwise, -1 clockwise
  const sense = (c, p, t) => Math.sign((p[0] - c[0]) * t[1] - (p[1] - c[1]) * t[0])
  // [from ring, to ring, the line, the beam's sense in the first, in the second]
  const pairs = [['psb', 'ps', chain.lines.ps[0], 1, -1], ['ps', 'sps', chain.lines.sps[0], -1, 1], ['sps', 'lhc', chain.lines.lhc[0], 1, 1], ['sps', 'lhc', chain.lines.lhc[1], 1, -1]]
  const word = (k) => (k > 0 ? 'anticlockwise' : 'clockwise')
  for (const [a, b, line, from, into] of pairs) {
    const [p, q] = line.pts, t = [q[0] - p[0], q[1] - p[1]]
    assert.ok(Math.abs(Math.hypot(p[0] - R[a].c[0], p[1] - R[a].c[1]) - R[a].r) < 2e-3, `${a}→${b}: leaves on ${a}`)
    assert.ok(Math.abs(Math.hypot(q[0] - R[b].c[0], q[1] - R[b].c[1]) - R[b].r) < 2e-3, `${a}→${b}: arrives on ${b}`)
    assert.ok(Math.abs(dist(R[a].c, line.pts) - R[a].r) < 2e-3 && Math.abs(dist(R[b].c, line.pts) - R[b].r) < 2e-3, `${a}→${b}: tangent to both`)
    assert.equal(sense(R[a].c, p, t), from, `${a}→${b}: leaves ${word(from)}`)
    assert.equal(sense(R[b].c, q, t), into, `${a}→${b}: arrives ${word(into)}`)
    if (R[a].dir) assert.equal(R[a].dir, from); if (R[b].dir) assert.equal(R[b].dir, into)
  }
  // the rings stand apart, and a beam comes into a ring well away from where it leaves it (no line reads as passing a ring by)
  const names = Object.keys(R)
  for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) assert.ok(Math.hypot(R[names[i]].c[0] - R[names[j]].c[0], R[names[i]].c[1] - R[names[j]].c[1]) > R[names[i]].r + R[names[j]].r + 0.5, `${names[i]} and ${names[j]} apart`)
  const ang = (c, p) => Math.atan2(p[1] - c[1], p[0] - c[0]) * 180 / Math.PI
  const apart = (c, p, q) => { const d = Math.abs(ang(c, p) - ang(c, q)) % 360; return Math.min(d, 360 - d) }
  assert.ok(apart(R.psb.c, chain.lines.linac[0].pts[1], chain.lines.ps[0].pts[0]) > 45, 'the Booster: in from the linac, out to the PS')
  assert.ok(apart(R.ps.c, chain.lines.ps[0].pts[1], chain.lines.sps[0].pts[0]) > 90, 'the PS: in and out')
  for (const out of chain.lines.lhc) assert.ok(apart(R.sps.c, chain.lines.sps[0].pts[1], out.pts[0]) > 45, 'the SPS: in and out')
  // no transfer line crosses the linac or another transfer line
  const cross = ([a, b], [c, d]) => { const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b) }
  const all = [chain.lines.linac[0], chain.lines.ps[0], chain.lines.sps[0], ...chain.lines.lhc].map((l) => l.pts)
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) assert.ok(!cross(all[i], all[j]), `lines ${i} and ${j} do not cross`)
  const [l0, l1] = chain.lines.linac[0].pts
  assert.deepEqual(l1, [R.psb.c[0], R.psb.c[1] - R.psb.r], 'the linac ends on the Booster\'s south point')
  assert.equal(l0[1], l1[1]); assert.ok(l0[0] < l1[0] && chain.source[0] < l0[0], 'source, then the linac, eastwards')
  // the spec's beams go the way the lines say: the Booster and the SPS anticlockwise, the PS clockwise, the LHC both ways
  const spec = parse(readFileSync(join(UNIT, 'scene.yaml'), 'utf8'))
  const lanes = (id) => spec.parts.find((p) => p.id === id).motion.orbit.lanes.map((l) => l.dir)
  assert.deepEqual(lanes('psb_beam'), [R.psb.dir]); assert.deepEqual(lanes('ps_beam'), [R.ps.dir]); assert.deepEqual(lanes('sps_beam'), [R.sps.dir]); assert.deepEqual(lanes('lhc_beam'), [1, -1])
})

test('accel-chain: a machine a step, the bunches in the newest; step 7 runs every beam', () => {
  const R = resolve(compileScene(UNIT).scene)
  const shown = (k) => { const h = stateAt(R.steps, k); return h ? R.parts.filter((p) => shows(h.st, h.at, p)).map((p) => p.id) : [] }
  assert.deepEqual(shown(0), [])
  for (let k = 1; k <= 6; k++) {
    const s = shown(k)
    for (const [i, id] of MACHINES.entries()) assert.equal(s.includes(id), i < k, `step ${k}: ${id}`)
    assert.deepEqual(s.filter((id) => BEAMS.includes(id)), k >= 2 ? [BEAMS[k - 2]] : [], `step ${k}: the newest machine's beam only`)
  }
  assert.deepEqual(shown(7), R.parts.map((p) => p.id)); assert.deepEqual(shown(9), shown(7))
  // the machine fades a part up over the step's fade, the others stay
  const m = machine(R), tick = ticker(m, R.parts.length), s = { step: 3, prev: 0, fresh: true }, ix = (id) => R.parts.findIndex((p) => p.id === id)
  let f = tick(0, s); f = tick(0.5, s)
  assert.equal(f.raw[ix('psb')], 0.5); assert.equal(f.raw[ix('ps')], 0); assert.equal(f.raw[ix('linac_beam')], 0)
  f = tick(1.5, s); assert.equal(f.raw[ix('psb_beam')], 1)
})

test('flow: grains stand on the line with m = [share, trains, bunches a second, length]; the bunches run first point to last', () => {
  const R = resolve(compileScene(UNIT).scene), parts = grainsOf(R, { budget: TIER_BUDGETS[0] })
  const beam = parts[R.parts.findIndex((p) => p.id === 'linac_beam')].set, trace = parts[R.parts.findIndex((p) => p.id === 'linac')].set
  assert.deepEqual(beam.flow, { lap: 1.6, trains: 3, length: 0.42, dir: 1 })
  assert.equal(trace.flow, undefined); assert.ok(trace.motion.every((k) => k === MOTION.still))
  const [a, b] = chain.lines.linac[0].pts
  for (let i = 0; i < beam.count; i++) {
    assert.equal(beam.motion[i], MOTION.flow)
    const f = beam.m[4 * i], x = beam.position[3 * i]
    assert.ok(f >= 0 && f <= 1)
    assert.ok(Math.abs(x - (a[0] + (b[0] - a[0]) * f)) < 0.2, 'the grain stands at its share of the line (but for the jitter across)')
    assert.equal(beam.m[4 * i + 1], 3); assert.ok(Math.abs(beam.m[4 * i + 2] - 3 / 1.6) < 1e-6); assert.ok(Math.abs(beam.m[4 * i + 3] - 0.42) < 1e-6)
  }
  // a bunch's middle is where the phase is a half: at t it stands at (0.5 + rate·t) / trains of the line, further on later
  const m = [0, 3, 3 / 1.6, 0.42]
  const middle = (t) => { let best = 0, at = 0; for (let f = 0; f < 1 / 3; f += 1e-4) { const l = levelAt([f, m[1], m[2], m[3]], t); if (l > best) { best = l; at = f } } return at }
  assert.ok(Math.abs(levelAt([1 / 6, 3, m[2], 0.42], 0) - 1) < 1e-9, 'whole at a bunch\'s middle')
  assert.equal(levelAt([0, 3, m[2], 0.42], 0), 0, 'dark between two bunches')
  assert.ok(middle(0.1) > middle(0) && middle(0.2) > middle(0.1), 'the bunch moves from the first point towards the last')
  // dir: -1 runs it the other way
  const back = (t) => levelAt([0.2, 3, -m[2], 0.42], t), fwd = (t) => levelAt([0.2, 3, m[2], 0.42], t)
  assert.ok(Math.abs(back(0.05) - fwd(-0.05)) < 1e-12)
})

test('flow: the look\'s shader takes a branch for it after still and orbit; a look without it is as before', () => {
  const o = orbit.motion([{ set: { orbit: { centre: [1, 0], radius: 1, y: 0, speed: 1, flicker: [1, 0] } } }])
  const all = vertexShader(LOOKS.grains.header, [STILL, o, flow.motion()], 3)
  const i0 = all.indexOf('if (aMotion < 0.5)'), i1 = all.indexOf('else if (aMotion < 1.5)'), i2 = all.indexOf('fract(aM.x * aM.y - aM.z * uTime)')
  assert.ok(i0 > 0 && i1 > i0 && i2 > i1, 'still, orbit, then flow as the last branch')
  assert.match(all, /attribute vec4 aM;/); assert.equal(all.match(/attribute vec4 aM;/g).length, 1, 'aM declared once for orbit and flow')
  for (const without of [vertexShader(LOOKS.grains.header, [STILL]), vertexShader(LOOKS.grains.header, [STILL, o], 2)]) assert.doesNotMatch(without, /aM\.x \* aM\.y/)
  // flow alone: no aMotion, the one branch
  const alone = vertexShader(LOOKS.grains.header, [flow.motion()])
  assert.doesNotMatch(alone, /aMotion/); assert.match(alone, /p = position; a = aAlpha \* \(1\.0 - smoothstep/)
  // the grains look's program for the unit: one draw, the three motions
  const R = resolve(compileScene(UNIT).scene), parts = grainsOf(R, { budget: TIER_BUDGETS[0] }).map((p, i) => ({ ...p, id: R.parts[i].id }))
  const prog = LOOKS.grains.program(parts, { tier: 0, shared: { uTime: { value: 0 }, uPixelRatio: { value: 1 } }, show: { value: 0 }, perPart: true, params: {}, what: 'test', channels: { uLevel: { value: new Float32Array(parts.length) } } })
  assert.ok(prog.attributes.includes('aMotion') && prog.attributes.includes('aM') && prog.attributes.includes('aSlot') && prog.attributes.includes('aPart'))
})

test('flow: a spec may give it to polylines only, with a lap of more than 0', () => {
  const unit = (edit) => {
    const dir = mkdtempSync(join(tmpdir(), 'accel-')), to = join(dir, 'accel-chain'); mkdirSync(join(to, 'input'), { recursive: true })
    cpSync(join(UNIT, 'input/chain.json'), join(to, 'input/chain.json'))
    const spec = parse(readFileSync(join(UNIT, 'scene.yaml'), 'utf8')); edit(spec)
    writeFileSync(join(to, 'scene.yaml'), stringify(spec)); return to
  }
  const errors = (dir) => { try { compileScene(dir); return [] } catch (e) { if (e instanceof CompileError) return e.problems; throw e } }
  assert.deepEqual(errors(unit(() => {})), [])
  const onRing = errors(unit((s) => { s.parts.find((p) => p.id === 'psb').motion = { flow: { lap: 2 } } }))
  assert.ok(onRing.some((x) => /motion flow is for form polylines/.test(x)), onRing.join('\n'))
  const extra = errors(unit((s) => { s.parts.find((p) => p.id === 'linac_beam').motion = { flow: { lap: 2, speed: 3 } } }))
  assert.ok(extra.length > 0, 'an unknown field of flow is refused')
  assert.throws(() => { const dir = unit((s) => { s.parts.find((p) => p.id === 'linac_beam').motion = { flow: { lap: 0 } } }); grainsOf(resolve(compileScene(dir).scene), { budget: TIER_BUDGETS[0] }) }, /lap of more than 0/)
})

test('labels: one of a part with no timeline follows that part; with no frame, followLevels says which stand at a step', async () => {
  const R = resolve(compileScene(UNIT).scene), model = labelsOf(R)
  assert.deepEqual(model.rising, []); assert.deepEqual(model.follow, MACHINES)
  assert.deepEqual(followLevels(R, model.follow, 0), { source: 0, linac: 0, psb: 0, ps: 0, sps: 0, lhc: 0 })
  assert.deepEqual(followLevels(R, model.follow, 3), { source: 1, linac: 1, psb: 1, ps: 0, sps: 0, lhc: 0 })
  assert.deepEqual(followLevels(R, model.follow, 7), { source: 1, linac: 1, psb: 1, ps: 1, sps: 1, lhc: 1 })
  // a unit whose labels rise by a timeline is as before: nothing follows
  const channels = labelsOf(resolve(compileScene(join(ROOT, 'pentaquark-channels')).scene))
  assert.deepEqual(channels.follow, []); assert.deepEqual(channels.rising, ['field'])
  // the builder sends each machine's level with its pins
  const mod = await import(url('accel-chain/builder.js'))
  let b; mod.install((type, fn, opts) => { b = { type, fn, opts } })
  assert.equal(b.type, 'accel-chain'); assert.deepEqual(b.opts.fields, ['pos', 'name'])
  stub.resetSteps()
  const built = b.fn({}, { tier: 0 }), pts = built.group.children[0]
  assert.equal(built.group.children.length, 1, 'one draw call')
  assert.equal(built.group.userData.grains, 58950)
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 500); camera.position.set(2.4, 38, 35); camera.lookAt(2.4, 0, -10.5); camera.updateMatrixWorld()
  const frame = (t) => { built.update(t); built.group.updateMatrixWorld(); events.length = 0; pts.onBeforeRender?.(null, null, camera); return events[0] }
  for (let t = 0; t < 0.2; t += 1 / 30) frame(t)
  assert.equal(frame(0.2), undefined, 'hidden: no pins')
  stub.setStep('chain', 3)
  let e; for (let t = 0.25; t < 0.8; t += 1 / 30) e = frame(t)
  assert.equal(e.name, 'chain'); assert.deepEqual(Object.keys(e.pins), ['source', 'linac4', 'psb', 'ps', 'sps', 'lhc'])
  assert.ok(e.levels.psb > 0.3 && e.levels.psb < 0.8, `coming up: ${e.levels.psb}`); assert.equal(e.levels.ps, 0); assert.equal(e.levels.lhc, 0)
  for (let t = 0.8; t < 2; t += 1 / 30) e = frame(t)
  assert.deepEqual([e.levels.source, e.levels.linac, e.levels.psb, e.levels.ps], [1, 1, 1, 0])
  const psb = model.labels.find((l) => l.anchor === 'psb'), lhc = model.labels.find((l) => l.anchor === 'lhc')
  assert.equal(levelOf(e.levels, psb.level), 1); assert.equal(levelOf(e.levels, lhc.level), 0)
  stub.setStep('chain', 6)
  for (let t = 2; t < 3.5; t += 1 / 30) e = frame(t)
  assert.equal(e.levels.lhc, 1)
  built.dispose()
})
