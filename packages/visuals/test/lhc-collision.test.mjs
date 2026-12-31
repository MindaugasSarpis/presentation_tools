// lhc-collision and its pieces: the events as data and their paths (slidev-addon-visuals/lhcb-event), the run on the
// stub stage (steps from both buses, `lead`, `hold`, the bus events, the handle), the three drawings built in Node,
// the sound's handlers, lhcb-shaded's default trajectories, <CollisionCue>'s schedule (lib/collision-cue.js) on a
// rig and on the stage's own music (packages/stage/stage/soundtrack.js, with a context and an element made here), and
// the two components compiled. No browser: the pictures are the goldens (`visuals shot lhc-collision`).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { register } from 'node:module'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const url = (p) => new URL(`../${p}`, import.meta.url).href
register(url('test/helpers/stage-hooks.mjs'), { data: { stub: url('test/helpers/stage-stub.mjs'), three: import.meta.resolve('three') } })
// the collision bus (lib/bus.js) says its steps on window
globalThis.window ??= new EventTarget()

const { EVENT, CANDIDATE, EVENTS, loadEvent, trajectories, readEvent, kick, MAG } = await import(url('lhcb-event.js'))
const { bus } = await import(url('lib/bus.js'))
const stage = await import(url('test/helpers/stage-stub.mjs'))
const { collisionRun, collisionRunOf } = await import(url('lhc-collision/run.js'))
const builder = await import(url('lhc-collision/builder.js'))
const { collisionSound } = await import(url('lhc-collision/sound.js'))
const { planCollisionCue, releaseRate, runCollisionCue } = await import(url('lib/collision-cue.js'))
const meta = JSON.parse(readFileSync(join(ROOT, 'lhc-collision/visual.json'), 'utf8'))

// the stage's own music and its lhcb plugin's hit marking, not the stub's
const { createMusic } = await import(url('../stage/stage/soundtrack.js'))
const { markHits } = await import(url('../stage/stage/plugins/lhcb.js'))

const tick = () => new Promise((r) => setTimeout(r, 0))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const uniforms = () => ({ uTime: { value: 0 }, uStart: { value: -1 }, uTc: { value: 0 }, uHide: { value: -1 }, uTail: { value: 1 } })
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} is not ${b}`)
// every event the run says for `name`, in order
function heard(name) {
  const log = []
  const offs = ['start', 'held', 'cross', 'flyout', 'rate', 'retime', 'stop'].map((type) => bus.on(type, (d) => { if (d.name === name) log.push({ type, ...d }) }))
  return { log, types: () => log.map((e) => e.type), off: () => offs.forEach((f) => f()) }
}

test('the default event is record 28040, with its candidate, and its paths are in metres in LHCb\'s frame', () => {
  assert.equal(EVENT.source.record, 'https://opendata.cern.ch/record/28040')
  assert.equal(EVENT.source.license, 'CC0-1.0')
  assert.equal(EVENT.source.event, 39463039)
  assert.equal(CANDIDATE.event, EVENT.source.event)
  assert.deepEqual(CANDIDATE.tracks, { mu_a: 3, mu_b: 15, proton: 12, kaon: 10 })
  const ev = readEvent(EVENT)
  assert.equal(ev.pvs.length, 1)
  const tr = trajectories(EVENT)
  assert.equal(tr.tracks.length, EVENT.nGood)
  assert.equal(tr.tracks.length, 65)
  for (const t of tr.tracks) {
    assert.ok(t.pts.length >= 2)
    assert.equal(t.seen.length, t.pts.length)
    for (const p of t.pts) { assert.equal(p.length, 3); assert.ok(p.every(Number.isFinite)) }
    // a path stays in LHCb: from the backward tracks' 2.4 m upstream to the muon stations at 19 m, within its acceptance
    assert.ok(t.pts.every((p) => p[2] > -3 && p[2] < 21 && Math.abs(p[0]) < 6 && Math.abs(p[1]) < 5), 'a path leaves LHCb')
  }
  assert.ok(tr.kick > 0.5 && tr.kick < 2, `the dipole's kick ${tr.kick} GeV`)
  near(kick(ev.tracks), tr.kick)
  assert.deepEqual(MAG, { z: 5.25, w: 1.9 })
})

test('the stage\'s lhcb plugin marks its grains from the paths as setLhcbTracks is given them: a list of tracks, each a list of [x, y, z] in metres', () => {
  const list = trajectories(EVENT).tracks.map((t) => t.pts)
  assert.ok(Array.isArray(list) && list.length === 65)
  // grains (x, y, z in mm, a part) on the points of the paths, outside the beam's 0.1 m, and as many 2 m to the side
  // of the last station, where no path goes
  const on = list.flat().filter((p) => Math.hypot(p[0], p[1]) >= 0.11)
  assert.ok(on.length > 200, `${on.length} points off the beam`)
  const raw = new Int16Array(on.length * 8)
  on.forEach((p, i) => { raw.set([Math.round(p[0] * 1000), Math.round(p[1] * 1000), Math.round(p[2] * 1000), 0], i * 4) })
  on.forEach((p, i) => { raw.set([8000, 0, 25000, 0], (on.length + i) * 4) })
  const { hit, hits } = markHits(raw, list)
  assert.equal(hits, on.length, 'every grain on a path is lit, none of the far ones')
  assert.ok(hit.subarray(0, on.length).every((v) => v === 1))
  assert.ok(hit.subarray(on.length).every((v) => v === 0))
  assert.equal(markHits(raw, []).hits, 0)
})

test('loadEvent: the three events by name, the other two as their own files', async () => {
  assert.deepEqual(EVENTS, ['lb', 'dijet', 'cms'])
  assert.equal(await loadEvent(), EVENT)
  const dijet = await loadEvent('dijet')
  assert.equal(dijet.source.record, 'https://opendata.cern.ch/record/24506')
  assert.equal(dijet.source.license, undefined, 'record 24506\'s file carries no licence line (its sha256 is pinned): the manifest says whose CC0 it is')
  const tr = trajectories(dijet)
  assert.equal(tr.tracks.length, 237)
  assert.equal(tr.pvs.length, 2)
  assert.equal(tr.jets.length, 2)
  const cms = await loadEvent('cms')
  assert.equal(cms.source.record, 'https://opendata.cern.ch/record/300')
  assert.equal(cms.source.license, 'CC0-1.0')
  await assert.rejects(loadEvent('atlas'), /no event 'atlas'/)
})

test('the manifest: every event CC0-1.0, the LHCb ones on their record page and the portal\'s terms, with the DOI to cite', () => {
  const by = Object.fromEntries(meta.inputs.map((i) => [i.name, i]))
  for (const i of meta.inputs) assert.match(i.licence, /^CC0-1\.0/, i.name)
  assert.doesNotMatch(JSON.stringify(meta), /Not stated|to be confirmed|states no licence/i)
  const terms = 'https://opendata.cern.ch/docs/terms-of-use'
  for (const [name, rec, doi] of [['lhcb-record-28040.json', 28040, '10.7483/OPENDATA.LHCB.ZN7A.YH1D'], ['lhcb-record-24506.json', 24506, '10.7483/OPENDATA.LHCB.VEDM.2GOZ']]) {
    const l = by[name].licence
    assert.ok(l.includes(`https://opendata.cern.ch/record/${rec}`), `${name}: the record page`)
    assert.ok(l.includes(terms) && /term 2/.test(l), `${name}: the portal's terms, term 2`)
    assert.ok(l.includes(doi) && by[name].provenance.includes(doi), `${name}: the DOI kept`)
  }
  assert.match(by['lhcb-record-24506.json'].licence, /file itself carries no licence line/, 'the file is not edited: the manifest says so')
  assert.match(meta.licence, /^The events are CERN open data, CC0-1\.0\./)
  for (const i of meta.inputs) assert.match(i.provenance, /CERN Open Data record \d+/)
  // every preset's object is one of the manifest's, and every step name is listed (the preview deck zeroes them all)
  const names = [meta.name, ...meta.companions.map((c) => c.name)]
  assert.deepEqual(Object.keys(meta.steps).sort(), [...names].sort())
  for (const p of Object.values(meta.presets)) for (const k of Object.keys(p.steps)) assert.ok(names.includes(k), k)
})

test('the run: a stage step starts it, the crossing comes `approach` s later, step 0 fades it and says stop', async () => {
  stage.resetSteps()
  const uni = uniforms(), h = heard('a')
  let rate = 1
  const run = collisionRun({ name: 'a' }, { rate: () => rate }, uni, 3.32, () => 4)
  run.update(10)
  assert.equal(run.busy(), false)
  assert.equal(collisionRunOf('a'), run.handle)
  assert.equal(run.handle.started(), false)
  stage.setStep('a', 1)
  // the run's own clock: 0 at its start, the crossing at `approach`; the events carry the world's times
  assert.equal(uni.uStart.value, 0); near(uni.uTc.value, 3.32); assert.equal(uni.uHide.value, -1)
  assert.deepEqual(h.log[0], { type: 'start', name: 'a', at: 10, cross: 13.32, settle: 17.32, quiet: false, past: false })
  assert.equal(bus.state.get('a'), 1, 'the stage\'s step is said on the collision bus (a detector\'s pulse)')
  assert.equal(run.handle.started(), true)
  run.update(12); near(uni.uTime.value, 2); near(run.handle.toCrossing(), 1.32); near(run.handle.elapsed(), 2)
  assert.equal(run.busy(), true)
  assert.deepEqual(h.types(), ['start'])
  run.update(13.4)
  assert.deepEqual(h.types(), ['start', 'cross', 'flyout'], 'a world at rate 1: the fly-out with the crossing')
  // one value over 0 to another is not a new start (the talks' run began again on every truthy set)
  stage.setStep('a', 2)
  assert.deepEqual(h.types(), ['start', 'cross', 'flyout']); near(uni.uTime.value, 3.4); assert.equal(bus.state.get('a'), 2)
  stage.setStep('a', 0)
  near(uni.uHide.value, 3.4)
  assert.equal(h.types().at(-1), 'stop')
  assert.equal(bus.state.get('a'), 0)
  run.update(14); assert.equal(run.busy(), true)
  run.update(15.2); assert.equal(run.busy(), false)
  // the same step again is not a new start; a new step is
  const n = h.log.length
  stage.setStep('a', 0); assert.equal(h.log.length, n)
  stage.setStep('a', 2); assert.equal(h.log.at(-1).type, 'start'); assert.equal(h.log.at(-1).at, 15.2); assert.equal(uni.uHide.value, -1)
  run.dispose(); h.off()
  assert.equal(collisionRunOf('a'), null)
  stage.setStep('a', 0)
  assert.equal(uni.uHide.value, -1, 'a disposed run hears nothing')
})

test('the run: the talks\' bus starts it too, a step kept before the build starts it once built, and the freeze holds the fly-out', async () => {
  stage.resetSteps()
  const uni = uniforms(), h = heard('b')
  let rate = 0.03
  bus.set('b', 1)   // before the collision is built
  const run = collisionRun({ name: 'b' }, { rate: () => rate }, uni, 3.32, () => 4)
  assert.equal(uni.uStart.value, -1)
  await tick()
  assert.equal(uni.uStart.value, 0)
  run.update(3.4)
  assert.deepEqual(h.types(), ['start', 'rate', 'cross'], 'no fly-out while the world stands nearly still')
  rate = 2.2; run.update(3.5)
  assert.deepEqual(h.types(), ['start', 'rate', 'cross', 'rate', 'flyout'])
  bus.set('b', 0)
  assert.equal(uni.uHide.value, 3.5)
  run.dispose(); h.off()

  // the stage's kept step wins over nothing said on the collision bus
  stage.resetSteps(); stage.setStep('c', 1)
  const u2 = uniforms(), run2 = collisionRun({ name: 'c' }, {}, u2, 3.32, () => 4)
  await tick()
  assert.equal(u2.uStart.value, 0)
  run2.dispose()
})

test('lead: the run starts that far in; past the crossing it is quiet and its crossing is not said again', () => {
  stage.resetSteps()
  const uni = uniforms(), h = heard('d')
  const run = collisionRun({ name: 'd', lead: 3.05 }, { rate: () => 1 }, uni, 3.32, () => 4)
  run.update(20)
  stage.setStep('d', 1)
  assert.equal(uni.uStart.value, 0); near(uni.uTc.value, 3.32); near(uni.uTime.value, 3.05); near(run.handle.toCrossing(), 0.27)
  assert.equal(h.log[0].quiet, false); assert.equal(h.log[0].past, false)
  near(h.log[0].at, 16.95); near(h.log[0].cross, 20.27)   // `at` is in the past: when the run would have started
  // early in a world, a lead longer than the world is old
  const u2 = uniforms(), run2 = collisionRun({ name: 'd2', lead: 18 }, { rate: () => 1 }, u2, 3.32, () => 4), h2 = heard('d2')
  run2.update(1)
  stage.setStep('d2', 1)
  assert.equal(u2.uStart.value, 0); near(u2.uTc.value, 3.32); near(run2.handle.toCrossing(), 3.32 - 18)
  assert.equal(h2.log[0].quiet, true); assert.equal(h2.log[0].past, true); near(h2.log[0].at, -17)
  run2.update(1.1)
  assert.deepEqual(h2.types(), ['start'], 'a start past the crossing says no cross and no fly-out')
  assert.equal(run2.busy(), false, 'the debris settled: a shot need not wait')
  run.dispose(); run2.dispose(); h.off(); h2.off()
})

test('hold short of the crossing: the run stands while the world runs and the bus says no start and no crossing until it is let go', () => {
  stage.resetSteps()
  const uni = uniforms(), h = heard('e')
  const run = collisionRun({ name: 'e', hold: 2.95 }, { rate: () => 1 }, uni, 3.32, () => 4)
  run.update(5); stage.setStep('e', 1)
  assert.equal(run.handle.started(), true)
  assert.deepEqual(h.types(), [], 'a run that will stand short says no start: nothing follows it to a crossing that does not come')
  run.update(6); near(uni.uTime.value, 1); assert.equal(run.busy(), true); assert.equal(run.handle.held(), false)
  for (const t of [8, 9, 30, 4000.123]) { run.update(t); assert.equal(uni.uTime.value, 2.95, 'the same number whenever it is read') }
  near(run.handle.toCrossing(), 0.37)
  assert.equal(run.handle.held(), true)
  assert.equal(run.busy(), false, 'held, it is still')
  assert.deepEqual(h.log.map((e) => [e.type, e.at, e.elapsed]), [['held', 8, 2.95]], 'held short of the crossing: no start, no cross')
  near(h.log[0].cross, 8.37)
  assert.ok(uni.uTail.value < 1e-12, 'held, heads are points: no streak, by the engine\'s time and not by the count of frames')
  // the step to another value over 0 lets it go: the start is said now, with the crossing where it will be
  stage.setStep('e', 2)
  assert.equal(run.handle.held(), false)
  const st = h.log.at(-1)
  assert.equal(st.type, 'start'); assert.equal(st.quiet, false); assert.equal(st.past, false)
  near(st.at, 4000.123 - 2.95, 1e-6); near(st.cross, 4000.123 + 0.37, 1e-6)
  run.update(4000.323); near(uni.uTime.value, 3.15, 1e-6); assert.equal(run.busy(), true)
  assert.deepEqual(h.types(), ['held', 'start'])
  run.update(4000.523)
  assert.deepEqual(h.types(), ['held', 'start', 'cross', 'flyout']); near(h.log.at(-2).at, 4000.523)
  // the same step again, and another: nothing more is let go or started
  stage.setStep('e', 2); stage.setStep('e', 3)
  assert.deepEqual(h.types(), ['held', 'start', 'cross', 'flyout'])
  run.dispose(); h.off()

  // step 0 while it stands: the fade runs on the run's own clock from where it stood, and no start was ever said
  stage.resetSteps()
  const u2 = uniforms(), h2 = heard('e2')
  const run2 = collisionRun({ name: 'e2', hold: 2.95 }, { rate: () => 1 }, u2, 3.32, () => 4)
  run2.update(5); stage.setStep('e2', 1); run2.update(4000.123)
  stage.setStep('e2', 0)
  near(u2.uHide.value, 2.95)
  assert.deepEqual(h2.types(), ['held', 'stop'])
  run2.update(4001.123); near(u2.uTime.value, 3.95, 1e-6)
  run2.update(4002.123); assert.equal(run2.busy(), false)
  // started again, it stands again; handle.release() lets it go as a step does, once
  stage.setStep('e2', 1); run2.update(4010)
  assert.equal(run2.handle.held(), true)
  assert.equal(run2.handle.release(), true); assert.equal(run2.handle.release(), false)
  assert.equal(h2.log.at(-1).type, 'start')
  run2.dispose(); h2.off()
  assert.equal(run2.handle.release(), false, 'a disposed run lets nothing go')
})

test('hold short of the crossing, the run put past its crossing quietly (built again under a cue) and let go: its start is quiet and past', () => {
  stage.resetSteps()
  const uni = uniforms(), h = heard('e9')
  const run = collisionRun({ name: 'e9', hold: 2.95 }, { rate: () => 1 }, uni, 3.32, () => 4)
  run.update(5); stage.setStep('e9', 1); run.update(5.1)
  const r = collisionRunOf('e9')
  r.restart(3.32 + 1, { quiet: true })
  assert.equal(h.types().includes('start'), false, 'standing on its hold it has said nothing')
  assert.equal(r.release(), true)
  const st = h.log.at(-1)
  assert.deepEqual([st.type, st.quiet, st.past], ['start', true, true], 'no swell for a crossing that is already behind')
  run.dispose()
})

test('hold past the crossing: start and cross as the run-in plays, `held` where it stands, `retime` when it is let go', () => {
  stage.resetSteps()
  const uni = uniforms(), h = heard('e3')
  let rate = 1
  const run = collisionRun({ name: 'e3', hold: 3.5 }, { rate: () => rate }, uni, 3.32, () => 4)
  run.update(10); stage.setStep('e3', 1)
  assert.deepEqual(h.types(), ['start']); near(h.log[0].cross, 13.32)
  run.update(13.4)
  assert.deepEqual(h.types(), ['start', 'cross', 'flyout'])
  run.update(13.6); run.update(20)
  assert.equal(uni.uTime.value, 3.5); assert.equal(run.busy(), false)
  assert.deepEqual([h.log.at(-1).type, h.log.at(-1).at, h.log.at(-1).elapsed], ['held', 13.6, 3.5])
  near(h.log.at(-1).at - h.log.at(-1).cross, 0.18, 1e-9)   // it stands 0.18 s past the crossing
  // let go 6.5 s after the moment it stood at: the crossing's world time is that much later
  stage.setStep('e3', 2)
  assert.equal(h.log.at(-1).type, 'retime'); near(h.log.at(-1).cross, 13.32 + 6.5)
  run.update(21); near(uni.uTime.value, 4.5)
  assert.equal(run.busy(), true)
  assert.deepEqual(h.types(), ['start', 'cross', 'flyout', 'held', 'retime'], 'no second crossing')
  run.dispose(); h.off()
})

test('the handle: restart, standShort and crossIn, as a slide\'s cue uses them', () => {
  stage.resetSteps()
  const uni = uniforms(), h = heard('f')
  const run = collisionRun({ name: 'f' }, { rate: () => 1 }, uni, 3.32, () => 4)
  const r = run.handle
  run.update(50)
  assert.equal(r.toCrossing(), null); assert.equal(r.crossIn(1), false)
  // not started: standShort starts it `left` short of the crossing, with its sound (the talks' first set of the step)
  assert.equal(r.standShort(0.27), true)
  near(r.toCrossing(), 0.27); near(uni.uTime.value, 3.05)
  assert.equal(bus.state.get('f'), 1)
  assert.equal(h.log[0].quiet, false)
  // waiting short of its crossing already: left as it is
  assert.equal(r.standShort(0.27), false)
  assert.equal(h.types().filter((t) => t === 'start').length, 1)
  // the crossing moved onto a downbeat: said as `retime`, for a detector that pulses with it
  assert.equal(r.crossIn(0.2646), true)
  near(uni.uTc.value, 3.05 + 0.2646)
  assert.equal(h.log.at(-1).type, 'retime'); near(h.log.at(-1).cross, 50.2646)
  run.update(50.3)
  assert.equal(h.types().at(-2), 'cross')
  assert.equal(r.crossIn(1), false, 'past the crossing it does not move')
  // past its crossing, standShort moves the run back short of it with its sound: the crossing comes a second time
  // (the cue's slide opened again), and a quiet start would leave it without its swell and thump
  run.update(60)
  assert.equal(r.standShort(0.5), true); near(r.toCrossing(), 0.5)
  assert.deepEqual([h.log.at(-1).type, h.log.at(-1).quiet, h.log.at(-1).past], ['start', false, false])
  near(h.log.at(-1).cross, 60.5)
  // still short of it, a forced stand-short is a move: quiet
  assert.equal(r.standShort(0.27, { force: true }), true)
  assert.deepEqual([h.log.at(-1).type, h.log.at(-1).quiet], ['start', true])
  r.restart(40); assert.equal(h.log.at(-1).quiet, true); assert.equal(h.log.at(-1).past, true)
  r.restart(0); assert.equal(h.log.at(-1).quiet, false, 'from its beginning, with its sound')
  run.dispose(); h.off()
})

test('a slide reloaded on the cue: the run the step has just started stands a full run-in out, and is stood short all the same', async () => {
  stage.resetSteps()
  const uni = uniforms(), h = heard('f2')
  const run = collisionRun({ name: 'f2' }, { rate: () => 1 }, uni, 3.32, () => 4)
  run.update(7)
  stage.setStep('f2', 1)   // what the cue does when it finds no started run
  near(run.handle.toCrossing(), 3.32)
  assert.equal(run.handle.standShort(0.27), false, 'unforced, a run this far out counts as on its way in')
  assert.equal(run.handle.standShort(0.27, { force: true }), true)
  near(run.handle.toCrossing(), 0.27)
  assert.deepEqual(h.log.map((e) => [e.type, e.quiet]), [['start', false], ['start', true]], 'one start with its sound, the move quiet')
  run.dispose(); h.off()
  // <CollisionCue> forces it exactly when it had to start the run itself
  const cue = readFileSync(join(ROOT, 'components/CollisionCue.vue'), 'utf8')
  assert.match(cue, /const had = !!collisionRunOf\(props\.name\)\?\.started\(\)/)
  assert.match(cue, /run\.standShort\(props\.left, \{ force: !had \}\)/)
})

test('a disposed run\'s handle is dead, and an approach that is no time is the default', () => {
  stage.resetSteps()
  const uni = uniforms(), h = heard('f3')
  const run = collisionRun({ name: 'f3' }, { rate: () => 1 }, uni, 0, () => 4)
  assert.equal(run.handle.approach, 3.32)
  assert.equal(collisionRun({ name: 'f3b' }, {}, uniforms(), NaN, () => 4).handle.approach, 3.32)
  run.update(1); stage.setStep('f3', 1); near(uni.uTc.value, 3.32)
  const r = run.handle
  assert.equal(r.dead(), false)
  run.dispose()
  const n = h.log.length, before = JSON.stringify(uni)
  assert.equal(r.dead(), true); assert.equal(r.started(), false); assert.equal(r.toCrossing(), null)
  assert.equal(r.restart(1), false); assert.equal(r.standShort(0.27, { force: true }), false); assert.equal(r.crossIn(0.2), false); assert.equal(r.release(), false)
  run.update(9)
  assert.equal(h.log.length, n, 'a dead run says nothing'); assert.equal(JSON.stringify(uni), before, 'and moves nothing')
  h.off()
})

test('two collisions of one name: the handle is the last built, and the earlier one\'s after it is gone', () => {
  stage.resetSteps()
  const a = collisionRun({ name: 'g' }, {}, uniforms(), 3.32, () => 4)
  const b = collisionRun({ name: 'g' }, {}, uniforms(), 3.32, () => 4)
  assert.equal(collisionRunOf('g'), b.handle)
  b.dispose(); assert.equal(collisionRunOf('g'), a.handle)
  a.dispose(); assert.equal(collisionRunOf('g'), null)
})

test('the builder: one type, enterable; each event draws its grains in one draw call; the budget thins them', async () => {
  stage.resetSteps()
  const types = {}
  builder.install((type, fn, opt) => { types[type] = { fn, opt } })
  assert.deepEqual(Object.keys(types), meta.builders)
  assert.deepEqual(types['lhc-collision'].opt, { fields: ['pos', 'name'], enterable: true })
  assert.equal(builder.VERSION, meta.version)
  const count = (b) => { let n = 0, calls = 0; b.group.traverse((x) => { if (x.isPoints && x.geometry.getAttribute('position')) { n += x.geometry.getAttribute('position').count; calls++ } }); return { n, calls } }
  const build = (o, ctx = { budget: 300000, rate: () => 1 }) => types['lhc-collision'].fn({ sound: false, ...o }, ctx)
  const lb = build({ name: 'h-lb', pos: [1, 2, 3] })
  assert.deepEqual(lb.group.position.toArray(), [1, 2, 3])
  assert.deepEqual(count(lb), { n: meta.budget.grains, calls: 1 })
  assert.equal(lb.api.run, collisionRunOf('h-lb'))
  assert.ok(lb.frameScale && 'value' in lb.frameScale)
  const small = build({ name: 'h-small' }, { budget: 60000, rate: () => 1 })
  assert.ok(count(small).n < 0.3 * count(lb).n, 'a phone\'s budget draws a fifth of the grains')
  // the two that load: busy until the event is in, then the drawing
  const dijet = build({ name: 'h-dijet', event: 'dijet' }), cms = build({ name: 'h-cms', event: 'cms' })
  assert.equal(dijet.api.busy(), true); assert.equal(cms.api.busy(), true)
  stage.setStep('h-dijet', 1)   // a step set while it loads
  await new Promise((r) => setTimeout(r, 200))
  dijet.frameScale.value = 1.5; dijet.update(2); cms.update(2)
  assert.ok(count(dijet).n > 2 * count(lb).n && count(dijet).calls === 1)
  assert.ok(count(cms).n > count(dijet).n && count(cms).calls === 1)
  assert.equal(dijet.api.run, collisionRunOf('h-dijet'))
  assert.equal(dijet.api.run.started(), true, 'the step set while the event loaded starts the run once it is in')
  assert.equal(cms.api.busy(), false)
  // a deck's own event, and an unknown name (the default event, with a warning)
  const warn = console.warn; let warned = 0; console.warn = () => { warned++ }
  const odd = build({ name: 'h-odd', event: 'atlas' })
  console.warn = warn
  assert.equal(warned, 1); assert.equal(count(odd).n, count(lb).n)
  builder.install((type, fn) => { types[type].fn = fn }, { event: await loadEvent('dijet') })
  assert.equal(count(build({ name: 'h-own' })).n, count(dijet).n, 'install\'s event is the default')
  assert.equal(count(build({ name: 'h-own-lb', event: 'lb' })).n, count(lb).n)
  builder.install((type, fn) => { types[type].fn = fn })
  for (const b of [lb, small, dijet, cms, odd]) b.dispose()
  for (const n of ['h-lb', 'h-small', 'h-dijet', 'h-cms', 'h-odd']) assert.equal(collisionRunOf(n), null)
})

test('an event that does not load, or is of another format: said once, the form empty and no longer busy', async () => {
  stage.resetSteps()
  const types = {}
  const warn = console.warn; const said = []; console.warn = (...a) => { said.push(String(a[0])) }
  try {
    builder.install((type, fn) => { types[type] = fn }, { events: { dijet: () => Promise.reject(new Error('offline')), cms: () => Promise.resolve({ default: { tracks: 'none' } }) } })
    const count = (b) => { let n = 0; b.group.traverse((x) => { if (x.isPoints && x.visible && x.geometry.getAttribute('position')) n += x.geometry.getAttribute('position').count }); return n }
    const dijet = types['lhc-collision']({ name: 'j-dijet', event: 'dijet', sound: false }, { budget: 300000, rate: () => 1 })
    const cms = types['lhc-collision']({ name: 'j-cms', event: 'cms', sound: false }, { budget: 300000, rate: () => 1 })
    assert.equal(dijet.api.busy(), true); assert.equal(cms.api.busy(), true)
    await sleep(100)
    assert.equal(dijet.api.busy(), false, 'a shot or a gate does not wait for it for good'); assert.equal(cms.api.busy(), false)
    assert.equal(count(dijet), 0); assert.equal(count(cms), 0)
    dijet.update(1); cms.update(1)   // nothing thrown on a frame
    assert.equal(said.length, 2, said.join(' | ')); assert.ok(said.every((m) => /^lhc-collision: /.test(m)))
    dijet.dispose(); cms.dispose()
    // disposed while its event loads: nothing is filled in afterwards
    let give
    builder.install((type, fn) => { types[type] = fn }, { events: { cms: () => new Promise((r) => { give = r }) } })
    const late = types['lhc-collision']({ name: 'j-late', event: 'cms', sound: false }, { budget: 300000, rate: () => 1 })
    await tick(); late.dispose()
    assert.equal(late.api.busy(), false)
    give(await loadEvent('cms')); await sleep(20)
    assert.equal(count(late), 0); assert.equal(said.length, 2)
  } finally { console.warn = warn; builder.install((type, fn) => { types[type] = fn }) }
})

test('the world built again mid-run: the new run starts from the kept step, the old handle is dead', async () => {
  stage.resetSteps()
  let fn
  builder.install((type, f) => { fn = f })
  const ctx = { budget: 60000, rate: () => 1 }
  const a = fn({ name: 'k', sound: false }, ctx), h = heard('k')
  a.update(4); stage.setStep('k', 1); a.update(5)
  const old = collisionRunOf('k')
  near(old.elapsed(), 1)
  a.dispose()   // the context is lost; the stage builds its objects again
  const b = fn({ name: 'k', sound: false }, ctx)
  b.update(5.5)
  await tick()
  const now = collisionRunOf('k')
  assert.notEqual(now, old); assert.equal(old.dead(), true); assert.equal(now.started(), true)
  assert.equal(old.crossIn(0.2), false)
  assert.equal(h.log.filter((e) => e.type === 'retime').length, 0, 'the old run says nothing of a crossing it no longer has')
  b.dispose(); h.off()
})

test('the sound: only the stage\'s audio, nothing on a quiet start, and its handlers come off', () => {
  let asked = 0
  const s = collisionSound({ audio: () => { asked++; return null } }, { name: 'i' })
  bus.emit('start', { name: 'i', quiet: true }); assert.equal(asked, 0)
  bus.emit('start', { name: 'other' }); assert.equal(asked, 0)
  bus.emit('start', { name: 'i' }); assert.equal(asked, 1)
  bus.emit('start', { name: 'i', quiet: true, past: true }); assert.equal(asked, 1, 'a start past the crossing asks for no sound')
  bus.emit('cross', { name: 'i' }); bus.emit('rate', { name: 'i', rate: 0.03 }); bus.emit('held', { name: 'i' }); bus.emit('stop', { name: 'i' })   // no audio: nothing to do, nothing thrown
  s.dispose()
  bus.emit('start', { name: 'i' }); assert.equal(asked, 1)
  const src = readFileSync(join(ROOT, 'lhc-collision/sound.js'), 'utf8')
  assert.doesNotMatch(src, /new AC\(|AudioContext/, 'no audio context of its own')
})

test('lhcb-shaded: an event alone is read with the package\'s own trajectories', () => {
  const src = readFileSync(join(ROOT, 'lhcb-shaded/builder.js'), 'utf8')
  assert.match(src, /import \{ trajectories as ownTrajectories \} from '\.\.\/lib\/lhcb-event\.js'/)
  assert.match(src, /trajectories = tr \|\| \(event \? ownTrajectories : null\)/)
})

// ---- <CollisionCue>'s schedule ----------------------------------------------------------------------
const BARS = { downbeats: [0, 3, 6, 9, 12, 15, 18], heard: [[5.5, 20]], bar: 3 }
// a rig: a music clock set by hand, accents that call when fired, timers kept in a list, a run that notes what it is asked
function rig({ now = 1.0 } = {}) {
  const r = { now, wall: 0, accents: [], rates: [], timers: [], crossIns: [], stood: [], levels: [], level: 0.3, toCrossing: 0.27 }
  r.clock = () => r.now
  r.accent = (at, o) => { const a = { at, ...o, cancelled: false }; r.accents.push(a); return () => { a.cancelled = true } }
  r.fire = (at) => { r.now = at; for (const a of r.accents.filter((x) => x.at === at && !x.cancelled && x.call)) a.call() }
  r.run = { approach: 3.32, toCrossing: () => r.toCrossing, crossIn: (s) => { r.crossIns.push(s); return true }, release: () => false,
    standShort: (left, o) => { r.stood.push([left, o]); r.toCrossing = left; return true } }
  r.setRate = (rate, o) => r.rates.push([rate, o])
  r.setLevel = (v) => { r.level = v; r.levels.push(v) }
  r.timersApi = { set: (fn, ms) => { r.timers.push({ fn, ms }); return r.timers.length - 1 }, clear: (i) => { r.timers[i].cleared = true } }
  r.pending = () => r.timers.filter((t) => !t.cleared)
  r.opts = (o = {}) => ({ bars: BARS, clock: r.clock, accent: r.accent, run: r.run, setRate: r.setRate, timers: r.timersApi, now: () => r.wall, ...o })
  return r
}

test('the cue plans the first heard downbeat at least `lead` s ahead, and the release `runIn` s before it', () => {
  assert.deepEqual(planCollisionCue(BARS, 1.0), { downbeat: 6, index: 2, release: 4.5, burst: 9.5, settle: 13, duckAt: 3 })
  assert.equal(planCollisionCue(BARS, 4.0).downbeat, 9)
  assert.equal(planCollisionCue(BARS, null), null)
  assert.equal(planCollisionCue({ downbeats: [], heard: [] }, 1), null)
  // a heard downbeat too far off gives way to the grid's next
  assert.equal(planCollisionCue({ downbeats: [0, 3, 6, 9, 12, 15], heard: [[14, 20]], bar: 3 }, 0.2).downbeat, 3)
  // the release: 0.27 world-s to go in 1.5 wall-s; a run far from its crossing is brought in at 1.4 at most
  const a = releaseRate(0.27, 1.5); near(a.rate, 0.18); near(a.crossIn, 0.18 * 1.47)
  const b = releaseRate(3.32, 1.5); near(b.rate, 1.4); near(b.crossIn, 1.4 * 1.47)
})

test('the cue on the music: release, freeze on the downbeat, burst, settle; the bed\'s dip and return are steps that call, not level accents', () => {
  const r = rig(), record = {}, released = []
  const stop = runCollisionCue(r.opts({ level: 0.3, duck: 0.16, setLevel: r.setLevel, levelNow: () => r.level, onRelease: (e) => released.push(e), record }))
  assert.equal(record.mode, 'music'); assert.equal(record.downbeat, 6); assert.equal(record.phase, 'wait')
  assert.deepEqual(record.duck, { at: 3, level: 0.16, restoreAt: 9.5, back: 0.3 })
  // the stage keeps one level accent a track: two would drop the first (the dip). Every accent here only calls
  assert.deepEqual(r.accents.map((a) => [a.at, a.level ?? null, typeof a.call]), [[3, null, 'function'], [4.5, null, 'function'], [6, null, 'function'], [9.5, null, 'function'], [13, null, 'function']])
  // the watchdog: one timer a step, `late` (0.5 s) after the wall time the music should bring it
  assert.deepEqual(r.timers.map((t) => Math.round(t.ms)), [2500, 4000, 5500, 9000, 12500])
  r.fire(3); assert.deepEqual(r.levels, [0.16])
  r.fire(4.5)
  near(r.crossIns[0], 0.18 * 1.47); near(record.rate, 0.18); assert.equal(record.releasedAt, 4.5); assert.equal(record.phase, 'in')
  assert.deepEqual(released, [{ rate: record.rate, runIn: 1.5 }])
  assert.deepEqual(r.stood, [], 'a run waiting short of its crossing is left where it is')
  r.fire(6); assert.equal(record.phase, 'frozen')
  r.fire(9.5); assert.deepEqual(r.levels, [0.16, 0.3]); r.fire(13)
  assert.deepEqual(r.rates.map(([x, o]) => [+x.toFixed(2), o.over, o.camera]), [[0.18, 0.06, 1], [0.03, 0.15, 1], [2.2, 0.8, 1], [1, 2, 1]])
  // every step came on the music: the watchdog's timers find nothing to do
  for (const t of r.timers) t.fn()
  assert.equal(r.rates.length, 4); assert.equal(record.mode, 'music'); assert.equal(record.fellBack, undefined)
  stop()
  assert.ok(r.accents.every((a) => a.cancelled)); assert.deepEqual(r.pending(), [])
  assert.deepEqual(r.levels, [0.16, 0.3], 'back already: stop sets nothing')
})

test('the cue: left, it does nothing more and the bed comes back; without a level, no dip', () => {
  const r = rig(), record = {}
  let here = true
  const stop = runCollisionCue(r.opts({ here: () => here, setLevel: r.setLevel, record }))
  assert.equal(record.duck, null, 'no level given and none read at entry')
  assert.equal(r.accents.length, 4)
  r.fire(4.5)
  assert.equal(r.rates.length, 1)
  here = false
  r.fire(6); r.fire(9.5)
  assert.equal(r.rates.length, 1, 'off the slide, the world\'s rate is left alone')
  assert.deepEqual(r.levels, [])
  stop()
  // left while dipped: back to the level; not if something else has set the bed since
  for (const [since, want] of [[null, [0.18, 0.3]], [0.5, [0.18]]]) {
    const q = rig()
    const end = runCollisionCue(q.opts({ setLevel: q.setLevel, levelNow: () => q.level }))   // the level read at entry: 0.3, the dip 0.6 of it
    q.fire(3)
    if (since != null) q.level = since
    end(); end()
    assert.deepEqual(q.levels, want)
    assert.deepEqual(q.pending(), [])
  }
})

test('the cue: a run that is not short of its crossing at the release is stood short first; with no run the world is still let go', () => {
  const r = rig(), record = {}
  r.toCrossing = -4   // past its crossing: the world was not held
  const stop = runCollisionCue(r.opts({ left: 0.3, record }))
  r.fire(4.5)
  assert.deepEqual(r.stood, [[0.3, { force: true }]])
  near(record.rate, 0.2); near(r.crossIns[0], 0.2 * 1.47)
  stop()
  const q = rig(), rec = {}
  const end = runCollisionCue(q.opts({ run: () => null, record: rec }))
  q.fire(4.5); q.fire(6)
  assert.deepEqual(q.rates.map(([x]) => +x.toFixed(2)), [0.18, 0.03]); assert.equal(rec.phase, 'frozen')
  end()
})

test('the cue: the music stops after the plan and the steps still come, on timers from the one that is overdue', () => {
  const r = rig(), record = {}
  const stop = runCollisionCue(r.opts({ level: 0.3, duck: 0.16, setLevel: r.setLevel, levelNow: () => r.level, record }))
  r.fire(3); r.fire(4.5)
  assert.equal(r.rates.length, 1)
  // the music is paused at 5.2 s: no accent calls again. The freeze's watchdog comes 0.5 s after its wall time
  r.now = null
  const before = r.timers.length
  r.timers[1].fn()                      // the release's watchdog: done on the music, nothing
  assert.equal(record.mode, 'music')
  r.timers[2].fn()                      // the freeze's
  assert.equal(record.mode, 'timers'); assert.deepEqual(record.fellBack, { step: 'freeze', clock: null })
  assert.ok(r.accents.every((a) => a.cancelled), 'the accents are dropped: a music that comes back does not run the steps twice')
  assert.ok(r.timers.slice(0, before).every((t) => t.cleared))
  // the freeze now, the burst and the settle at their distances from it
  assert.deepEqual(r.timers.slice(before).map((t) => Math.round(t.ms)), [0, 3500, 7000])
  for (const t of r.timers.slice(before)) t.fn()
  assert.deepEqual(r.rates.map(([x]) => +x.toFixed(2)), [0.18, 0.03, 2.2, 1])
  assert.deepEqual(r.levels, [0.16, 0.3], 'the bed is back at the burst all the same')
  stop()
  assert.deepEqual(r.pending(), [])
  // left before the watchdog: it is cancelled with the rest
  const q = rig(), rec = {}
  const end = runCollisionCue(q.opts({ record: rec }))
  end()
  for (const t of q.timers) { assert.equal(t.cleared, true); t.fn() }
  assert.equal(q.rates.length, 0); assert.equal(rec.mode, 'music')
})

test('the cue: a bar shorter than the run-in, the music stopped before the release: the dip still comes, after the release', () => {
  const r = rig(), record = {}
  const bars = { downbeats: Array.from({ length: 20 }, (_, k) => +(k * 1.2).toFixed(1)), heard: [[0, 30]], bar: 1.2 }
  const stop = runCollisionCue(r.opts({ bars, level: 0.3, duck: 0.16, setLevel: r.setLevel, levelNow: () => r.level, record }))
  assert.equal(record.mode, 'music')
  r.now = null                          // the music stops at once: no accent calls
  const before = r.timers.length
  r.timers[1].fn()                      // the release's watchdog (the steps: duck, release, freeze, burst, settle)
  assert.deepEqual(record.fellBack, { step: 'release', clock: null }); assert.equal(record.mode, 'timers')
  const rest = r.timers.slice(before)
  assert.equal(rest.length, 5, 'every step not yet run, the dip among them')
  for (const t of [...rest].sort((x, y) => x.ms - y.ms)) t.fn()
  assert.deepEqual(r.levels, [0.16, 0.3], 'dipped, and back at the burst')
  assert.equal(r.rates.length, 4)
  stop()
})

test('the cue without music: the same on timers, the crossing `lead` s in', () => {
  const r = rig({ now: null }), record = {}
  const stop = runCollisionCue(r.opts({ level: 0.3, setLevel: r.setLevel, record }))
  assert.equal(record.mode, 'timers'); assert.equal(record.downbeat, null); assert.equal(record.duck, null)
  assert.equal(r.accents.length, 0)
  assert.deepEqual(r.timers.map((t) => Math.round(t.ms)), [900, 2400, 5900, 9400])
  for (const t of r.timers) t.fn()
  assert.deepEqual(r.rates.map(([x]) => +x.toFixed(2)), [0.18, 0.03, 2.2, 1])
  assert.deepEqual(r.levels, [], 'no music: the bed is not touched')
  stop()
  assert.ok(r.timers.every((t) => t.cleared))
})

test('the cue and a world built again under it: the new run is taken and stood where the schedule is', async () => {
  stage.resetSteps()
  const mk = () => { const uni = uniforms(); return { uni, run: collisionRun({ name: 'm' }, { rate: () => 1 }, uni, 3.32, () => 4) } }
  const r = rig(), record = {}, h = heard('m')
  let a = mk()
  a.run.update(100); stage.setStep('m', 1); a.run.handle.standShort(0.27, { force: true })
  const stop = runCollisionCue(r.opts({ run: () => collisionRunOf('m'), onRunChange: (fn) => bus.on('start', (e) => { if (e.name === 'm') fn() }), record }))
  // before the release: the context is lost, the stage builds the object again and its run starts from the kept step
  const old = a.run.handle
  a.run.dispose()
  let b = mk(); b.run.update(101)
  await tick()
  near(b.run.handle.toCrossing(), 0.27); assert.equal(old.dead(), true)
  assert.deepEqual(h.log.slice(-2).map((e) => [e.type, e.quiet]), [['start', false], ['start', true]], 'the new run\'s own start, then the cue\'s quiet move')
  // the release goes to the run that is there now
  const n = h.log.length
  r.wall = 1000; r.fire(4.5)
  near(record.rate, 0.18); near(b.uni.uTc.value, 3.05 + 0.18 * 1.47)
  assert.deepEqual(h.log.slice(n).map((e) => e.type), ['retime']); near(h.log.at(-1).cross, 101 + 0.18 * 1.47)
  assert.equal(a.uni.uTc.value, 3.32, 'nothing is written to the old run')
  // on its way in, 0.5 s of the 1.5 gone: built again, the run is put 1.0 wall-s (0.18 engine-s) short of its crossing
  b.run.dispose()
  const c = mk(); c.run.update(102)
  r.wall = 1500
  await tick()
  near(c.run.handle.toCrossing(), 0.18, 1e-9)
  // after the downbeat: past the crossing, the debris as old as the freeze has let it grow
  r.wall = 2000; r.fire(6); r.wall = 3000
  c.run.dispose()
  const d = mk(); d.run.update(103)
  await tick()
  near(d.run.handle.toCrossing(), -0.03, 1e-9); assert.equal(h.log.at(-1).past, true)
  // nothing of it started the sound again but each new run's own start
  stop()
  d.run.dispose()
  const e = mk(); e.run.update(104); await tick()
  near(e.run.handle.toCrossing(), 3.32, 1e-9, 'the cue has stopped: a later run is its own')
  e.run.dispose(); h.off()
})

// ---- the cue on the stage's own music ------------------------------------------------------------------
// As packages/stage/test/soundtrack.test.mjs: a context whose clock is set by hand and an element that plays when
// told. The audio clock and the element's time run on together at the wall's pace (the accents' timers and the
// cue's watchdog count real milliseconds).
function bed() {
  const ctx = { currentTime: 100, state: 'running', destination: {}, createGain() { return { gain: { value: 1 }, connect() {} } } }
  const el = () => { const e = { currentTime: 0, paused: true, ended: false, volume: 1, src: '', on: {}, dataset: {} }; e.play = () => { e.paused = false; return Promise.resolve() }; e.pause = () => { e.paused = true }; e.load = () => {}; e.removeAttribute = () => {}; e.addEventListener = (k, f) => { (e.on[k] ||= []).push(f) }; e.fire = (k) => { for (const f of [...(e.on[k] || [])]) f() }; return e }
  // quiet: the stall watch stands down (it would hold node's process open)
  const m = createMusic({ context: () => ctx, audio: () => el(), level: () => 1, quiet: () => true })
  const src = 'audio/bed.m4a'
  const t = m.begin(src, 0.3)
  t.e.currentTime = 10
  const b = { m, t, src, ctx, playing: false, w0: 0 }
  b.sound = () => { t.e.paused = false; t.e.fire('playing'); m.set(t, 0.3); b.playing = true; b.w0 = performance.now() - (t.e.currentTime - 10) * 1000 }
  b.pause = () => { b.playing = false; t.e.paused = true; t.e.fire('pause') }
  // wall seconds since the cue's entry; the music's own seconds run only while it plays
  // (also: until `done()` says so, whichever comes first, so a busy machine's late timer does not decide a test)
  b.until = async (wallEnd, w, done = () => false) => { while ((performance.now() - w) / 1000 < wallEnd && !done()) { if (b.playing) { const s = (performance.now() - b.w0) / 1000; ctx.currentTime = 100 + s; t.e.currentTime = 10 + s } await sleep(5) } }
  return b
}
// a downbeat at 10.9 s of the bed, bars of 0.4 s: the dip at 10.5, the release at 10.6, the burst at 11.2, the settle at 11.5
const SHORT = { downbeats: [10.9], heard: [[10, 12]], bar: 0.4 }
function onBed(b, { started = true } = {}) {
  const uni = uniforms(), name = `bed${onBed.n = (onBed.n || 0) + 1}`
  stage.resetSteps()
  const run = collisionRun({ name }, { rate: () => 1 }, uni, 3.32, () => 4)
  run.update(50); run.handle.standShort(0.27)
  const rates = [], levels = [], record = {}, w = performance.now()
  if (started) b.sound()
  const stop = runCollisionCue({
    bars: SHORT, clock: () => b.m.musicClock(b.src), accent: (at, o) => b.m.accent(b.src, at, o), run: () => collisionRunOf(name),
    setRate: (r) => rates.push([+r.toFixed(2), +((performance.now() - w) / 1000).toFixed(2)]),
    lead: 0.5, runIn: 0.3, burstAfter: 0.3, settleAfter: 0.6, late: 0.15,
    levelNow: () => b.t.level, setLevel: (v) => { levels.push(v); b.m.set(b.t, v) }, record,
  })
  return { run, uni, rates, levels, record, w, stop: () => { stop(); run.dispose() } }
}
const RATES = [0.9, 0.03, 2.2, 1]   // 0.27 engine-s in 0.3 s; the freeze; the burst; back at 1
// each step no earlier than its time and not long after (timers on a machine that may be busy with renders)
const timed = (c, at) => { for (const [i, t] of at.entries()) assert.ok(c.rates[i][1] > t - 0.08 && c.rates[i][1] < t + 0.45, `step ${i} at ${c.rates[i][1]} s, wanted ${t}`) }

test('on the stage\'s music: the bed dips a bar before the crossing and is back at the burst; left dipped, it comes back', async () => {
  const b = bed(), c = onBed(b)
  assert.equal(c.record.mode, 'music'); assert.equal(c.record.downbeat, 10.9)
  assert.deepEqual({ ...c.record.duck, restoreAt: +c.record.duck.restoreAt.toFixed(6) }, { at: 10.5, level: 0.18, restoreAt: 11.2, back: 0.3 })
  await b.until(1.0, c.w, () => c.rates.length === 1)
  assert.equal(b.t.level, 0.18, 'at the release the bed is under: the dip is not thrown away by the return armed after it')
  assert.deepEqual(c.levels, [0.18])
  await b.until(2.5, c.w, () => c.rates.length === 4)
  assert.equal(b.t.level, 0.3)
  assert.deepEqual(c.levels, [0.18, 0.3])
  assert.deepEqual(c.rates.map((x) => x[0]), RATES)
  assert.equal(c.record.mode, 'music'); assert.equal(c.record.fellBack, undefined); assert.equal(c.record.phase, 'settled')
  timed(c, [0.6, 0.9, 1.2, 1.5])
  c.stop()
  // left between the dip and the burst
  const b2 = bed(), c2 = onBed(b2)
  await b2.until(1.0, c2.w, () => c2.rates.length === 1)
  assert.equal(b2.t.level, 0.18)
  c2.stop()
  assert.equal(b2.t.level, 0.3)
  await sleep(700)
  assert.deepEqual(c2.levels, [0.18, 0.3]); assert.equal(c2.rates.length, 1, 'nothing comes after the leave')
})

test('on the stage\'s music: paused before the release, the slide still crosses, on timers', async () => {
  const b = bed(), c = onBed(b)
  await b.until(0.3, c.w)
  b.pause()
  assert.equal(b.m.musicClock(b.src), null)
  await b.until(0.6, c.w)
  assert.equal(c.rates.length, 0, 'the stage\'s accents wait for a paused track')
  await b.until(3.0, c.w, () => c.rates.length === 4)
  assert.equal(c.record.mode, 'timers'); assert.equal(c.record.fellBack.step, 'duck')
  assert.deepEqual(c.rates.map((x) => x[0]), RATES)
  // the dip was due at 0.5 s: run 0.15 s late, and the rest at their distances from it
  timed(c, [0.75, 1.05, 1.35, 1.65])
  c.run.update(50.5); assert.ok(c.run.handle.toCrossing() < 0, 'the run crosses')
  // the music comes back: the steps do not run again
  const w2 = performance.now()
  b.sound(); await b.until(0.4, w2)
  assert.equal(c.rates.length, 4)
  c.stop()
})

test('on the stage\'s music: paused between the release and the crossing, the freeze, burst and settle still come', async () => {
  const b = bed(), c = onBed(b)
  await b.until(1.0, c.w, () => c.rates.length === 1)
  assert.equal(c.rates.length, 1); assert.equal(c.record.phase, 'in')
  b.pause()
  await b.until(3.0, c.w, () => c.rates.length === 4)
  assert.equal(c.record.mode, 'timers'); assert.equal(c.record.fellBack.step, 'freeze')
  assert.deepEqual(c.rates.map((x) => x[0]), RATES)
  timed(c, [0.6, 1.05, 1.35, 1.65])
  assert.equal(b.t.level, 0.3, 'the bed\'s level is back for when it sounds again')
  c.stop()
})

test('on the stage\'s music: a track that never starts sounding does not hold the slide; left early, nothing runs', async () => {
  const b = bed(), c = onBed(b, { started: false })
  // begun, not yet sounding: the element's own time is the clock, and it stands
  assert.equal(c.record.mode, 'music')
  await b.until(3.0, c.w, () => c.rates.length === 4)
  assert.equal(c.record.mode, 'timers'); assert.equal(c.record.fellBack.step, 'duck')
  assert.deepEqual(c.rates.map((x) => x[0]), RATES)
  timed(c, [0.75, 1.05, 1.35, 1.65])
  c.stop()
  const b2 = bed(), c2 = onBed(b2, { started: false })
  await b2.until(0.3, c2.w)
  c2.stop()
  await sleep(900)
  assert.equal(c2.rates.length, 0, 'the watchdog is cancelled on leave'); assert.equal(c2.record.mode, 'music')
})

test('slideFrom: the slide before the current one, kept before an entry reads it', async () => {
  const { ref } = await import('vue')
  const { slideFrom, resetSlideFrom } = await import(url('lib/slide-from.js'))
  resetSlideFrom()
  const no = ref(4), h = slideFrom(() => no.value)
  assert.equal(h.prev, null, 'opened directly: not stepped into')
  no.value = 5; assert.equal(h.prev, 4)
  no.value = 3; assert.equal(h.prev, 5)
  assert.equal(slideFrom(() => 0), h, 'one a page')
  resetSlideFrom()
})

test('the two components compile, name no talk, and reuse the library\'s cue plumbing', async () => {
  const { parse, compileScript } = await import('vue/compiler-sfc')
  for (const [name, wants] of [['CollisionRun', ['collisionRunOf', 'slideFrom', 'setStep']], ['CollisionCue', ['runCollisionCue', 'loadBars', 'cueRecord', 'music.accent', 'musicClock']]]) {
    const src = readFileSync(join(ROOT, `components/${name}.vue`), 'utf8')
    const { descriptor, errors } = parse(src, { filename: `${name}.vue` })
    assert.deepEqual(errors, [])
    const out = compileScript(descriptor, { id: name })
    for (const w of wants) assert.ok(out.content.includes(w), `${name} uses ${w}`)
    const code = src.replace(/^\s*\/\/.*$/gm, '')
    assert.doesNotMatch(code, /__mt|wonder_act|MasterTalk|\.traverse\(/, `${name} carries nothing of a talk's`)
    assert.doesNotMatch(code, /nav\.(next|prev|go)\(|\$clicks|advance/i, `${name} never moves the deck`)
    assert.match(src, /name: \{ type: String, required: true \}/)
  }
  const cue = readFileSync(join(ROOT, 'components/CollisionCue.vue'), 'utf8')
  assert.match(cue, /track: \{ type: String, required: true \}/)
  assert.match(cue, /bars: \{ type: String, required: true \}/)
  // a world that never comes (no WebGL2, reduced motion): the cue gives up after 20 s; the run polls each frame for
  // 20 s and then once a second until the slide is left, so a world that boots late still gets its run moved
  assert.match(cue, /performance\.now\(\) - t0 > 20000\) return resolve\(null\)/)
  const run = readFileSync(join(ROOT, 'components/CollisionRun.vue'), 'utf8')
  assert.match(run, /const WAIT_MS = 20000/); assert.match(run, /const SLOW_MS = 1000/)
  assert.match(run, /if \(!run\) \{ if \(performance\.now\(\) - t0 < WAIT_MS\) requestAnimationFrame\(go\); else setTimeout\(go, SLOW_MS\); return \}/)
  assert.match(run, /if \(id !== wait\) return/, 'a leave or a newer entry ends the poll')
})
