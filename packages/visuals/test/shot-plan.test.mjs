// A shot's plan (lib/shot/plan.mjs): its events resolved in world time and mapped through the warp, the camera's
// keys bound to events, the LOD's variants switched by steps, the deck it compiles to.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { planShot, resolveEvents, ShotError } from '../lib/shot/plan.mjs'
import { rateKeys, worldAt } from '../lib/shot/warp.mjs'

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} vs ${b}`)
const UNITS = {
  'lhc-fcc-rings': { id: 'lhc-fcc-rings', version: '1.0.1', name: 'rings', object: { type: 'lhc-fcc-rings', scale: 2.2, turn: { deg: 7, period: 96 } }, steps: { rings: 1 }, presets: { look: { at: [10, -10, 40], dist: 60, yaw: 20, pitch: 30 } } },
  'lhcb-shaded': { id: 'lhcb-shaded', version: '1.1.0', name: 'det', object: { type: 'lhcb-shaded', alpha: 0.5, size: 1.5 }, plugins: ['lhcb'], companions: [{ type: 'floor', name: 'cavern', of: 'det' }], presets: {} },
}
const base = () => ({
  shot: 1, id: 'demo', title: 't', length: 10,
  stations: { accel: { pos: [1000, 0, 0] } },
  units: { rings: { unit: 'lhc-fcc-rings', station: 'accel' } },
  steps: { rings: 0 },
  events: {
    rise: { step: { rings: 1 }, at: 1 },
    turn: { step: { rings: 2 }, at: 4, plus: 0.5 },
  },
  camera: { keys: [{ at: 0, pose: { at: [1000, 0, 0], dist: 60, yaw: 0, pitch: 30 } }, { at: 'turn', offset: 1, preset: 'lhc-fcc-rings/look' }] },
})

test('events: numbers, steps with plus, relations, unit fields, output pins', () => {
  const spec = base()
  spec.units.det = { unit: 'lhcb-shaded', station: 'accel', fields: { cascade: { after: 4 } } }
  spec.events = {
    crossing: 17.42,
    run: { step: { det: 1 }, at: 14.92, plus: 2.5 },
    bloom: { from: 'crossing', add: 0.57 },
    cascade: { from: 'crossing', add: '$det.cascade.after' },
    late: { output: 30 },
    later: { from: 'late', add: 1 },
  }
  const keys = rateKeys([[0, 1]])
  const ev = resolveEvents(spec, { units: UNITS, keys })
  near(ev.crossing.world, 17.42); near(ev.run.world, 17.42); near(ev.bloom.world, 17.99)
  near(ev.cascade.world, 21.42); near(ev.late.world, 30); near(ev.later.world, 31)
  near(ev.open.world, 0)
  assert.deepEqual(ev.run.step, { at: 14.92, set: { det: 1 } })
})

test('events: a cycle and an unknown name are errors that name the event', () => {
  const spec = base()
  spec.events = { a: { from: 'b', add: 1 }, b: { from: 'a', add: 1 } }
  assert.throws(() => resolveEvents(spec, { units: UNITS, keys: rateKeys([]) }), (e) => e instanceof ShotError && /a.*b|b.*a/.test(e.message) && /cycle/.test(e.message))
  spec.events = { a: { from: 'nope', add: 1 } }
  assert.throws(() => resolveEvents(spec, { units: UNITS, keys: rateKeys([]) }), /nope/)
})

test('the plan: events mapped through an anchored warp, the stage\'s rate keys from the slide\'s opening', () => {
  const spec = base()
  spec.warp = { anchor: 'turn', solve: 'exact', keys: [[-0.5, 1], [0, 0.25], [2, 0.25], [2.5, 1]] }
  const p = planShot(spec, { units: UNITS })
  // the anchor keeps its world time, and lands at the anchor's output time
  near(worldAt(p.warp.keys, p.events.turn.t), 4.5, 1e-9)
  // rate 1 up to the anchor's −0.5 s, then a smoothstep to 0.25 (a mean of 0.625): (T − 0.5) + 0.3125 = 4.5
  near(p.events.turn.t, 4.6875, 1e-9)
  // rise is before the slow span: output = world
  near(p.events.rise.t, 1, 1e-9)
  assert.deepEqual(planShot(spec, { units: UNITS, lead: 0 }).deck.space.rate, p.warp.keys)
  assert.equal(p.deck.space.cameraRate, 1)
  // the stage's frame for each event, and output time = frame / fps for it
  assert.equal(p.events.rise.frame, 50)   // world 1.0 on step 50, which output frame 50 shows
  assert.equal(p.events.rise.source, 'scheduled')
})

test('the anchor solved on the stage\'s clock: keys relative to the frame the stage shows it on', () => {
  const spec = base()
  spec.warp = { anchor: 'turn', keys: [[-0.5, 1], [0, 1 / 12], [2, 1 / 12], [2.5, 1]] }
  const p = planShot(spec, { units: UNITS })
  // the stage reaches the anchor's world time about at the anchor's moment (at 1/12 one rAF of shift moves the
  // event by up to ~0.1 s: the event's own stage time is what camera and sound bind to)
  near(p.events.turn.tStage, p.warp.anchorT, 0.1)
  near(p.warp.anchorT / 0.02, Math.round(p.warp.anchorT / 0.02), 1e-6)
  // later than the exact integral's moment: the stage's right-hand sum lags while the rate falls
  const exact = planShot({ ...spec, warp: { ...spec.warp, solve: 'exact' } }, { units: UNITS })
  assert.ok(p.events.turn.tStage > exact.events.turn.t, `${p.events.turn.tStage} vs ${exact.events.turn.t}`)
  assert.equal(p.events.turn.frame, Math.ceil(p.events.turn.tStage * 50 - 1e-9))
})

test('the camera: keys at events with offsets, presets moved to their station, a key at 0', () => {
  const p = planShot(base(), { units: UNITS, lead: 0 })
  const path = p.deck.space.path
  assert.equal(path[0][0], 0)
  near(path[1][0], p.events.turn.tStage + 1)
  assert.deepEqual(path[1][1], { at: [1010, -10, 40], dist: 60, yaw: 20, pitch: 30 })
  // keys out of order are an error naming them
  const bad = base(); bad.camera.keys[1] = { at: 'rise', offset: -2, preset: 'lhc-fcc-rings/look' }
  assert.throws(() => planShot(bad, { units: UNITS }), /camera.*order|before/)
})

test('the camera: pchip keys every step, through the control poses', () => {
  const spec = base()
  spec.camera = { interp: 'pchip', step: 0.5, keys: [
    { at: 0, pose: { at: [0, 0, 0], dist: 10, yaw: 0, pitch: 0 } },
    { at: 2, pose: { at: [2, 0, 0], dist: 20, yaw: 10, pitch: 5 } },
    { at: 4, pose: { at: [2, 0, 0], dist: 20, yaw: 10, pitch: 5 } },
  ] }
  const path = planShot(spec, { units: UNITS, lead: 0 }).deck.space.path
  assert.deepEqual(path.map(([t]) => t), [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4])
  assert.equal(path[4][1].dist, 20)
  // monotone: no overshoot past a control pose
  assert.ok(path.every(([, k]) => k.dist <= 20 + 1e-9 && k.yaw <= 10 + 1e-9))
  // a hold between equal control poses stays put
  assert.ok(path.slice(4).every(([, k]) => k.dist === 20 && k.yaw === 10))
})

test('the deck: stations with the units\' objects, steps scheduled in world time, the events\' cues', () => {
  const p = planShot(base(), { units: UNITS, lead: 0 })
  const st = p.deck.stations.find((s) => s.id === 'accel')
  assert.equal(st.objects[0].type, 'lhc-fcc-rings')
  assert.equal(st.objects[0].name, 'rings')
  assert.deepEqual(p.deck.steps, { rings: 0 })
  const cues = p.deck.cues
  assert.deepEqual(cues.filter((c) => c.steps), [{ w: 1, steps: { rings: 1 } }, { w: 4, steps: { rings: 2 } }])
  assert.ok(cues.some((c) => c.emit === 'turn' && Math.abs(c.w - 4.5) < 1e-9))
  assert.match(p.deck.md, /<ShotCues /)
  assert.match(p.deck.md, /cameraRate/)
})

test('LOD: a unit\'s fields per segment become variants on buses of their own, switched by steps while hidden', () => {
  const spec = base()
  spec.events.gone = { step: { rings: 0 }, at: 6 }
  spec.events.back = { step: { rings: 1 }, at: 8 }
  spec.lod = [{ from: 'gone', to: 'end', units: { rings: { size: 3 } } }]
  const p = planShot(spec, { units: UNITS, lead: 0 })
  const objs = p.deck.stations[0].objects
  assert.deepEqual(objs.map((o) => o.name), ['rings', 'rings-lod1'])
  assert.equal(objs[1].size, 3)
  // the base variant follows the bus until the switch; the new one after it
  const steps = p.deck.cues.filter((c) => c.steps)
  assert.deepEqual(steps.map((c) => [c.w, c.steps]), [[1, { rings: 1 }], [4, { rings: 2 }], [6, { rings: 0 }], [8, { 'rings-lod1': 1 }]])
  assert.deepEqual(p.deck.steps, { rings: 0, 'rings-lod1': 0 })
  // in view: refused
  const bad = base(); bad.lod = [{ from: 'turn', to: 'end', units: { rings: { size: 3 } } }]
  assert.throws(() => planShot(bad, { units: UNITS }), /LOD.*rings.*in view/)
})

test('the warp\'s stall check in the plan: a slow span without a hold is a warning', () => {
  const spec = base()
  spec.warp = { keys: [[2, 1], [2.2, 0.02], [5, 0.02], [5.2, 1]] }
  let p = planShot(spec, { units: UNITS })
  assert.equal(p.stalls.length, 1)
  assert.ok(p.warnings.some((w) => /stall/.test(w)))
  spec.warp.keys = [[2, 1], [2.2, 0.02, { hold: true }], [5, 0.02], [5.2, 1]]
  p = planShot(spec, { units: UNITS })
  assert.equal(p.stalls[0].held, true)
  assert.ok(!p.warnings.some((w) => /stall/.test(w)))
})

test('the recorder\'s lead: the slide\'s clock starts that much later, the shot\'s frames stay', () => {
  const spec = base()
  spec.warp = { anchor: 'turn', keys: [[-0.5, 1], [0, 0.25], [2, 0.25], [2.5, 1]] }
  const a = planShot(spec, { units: UNITS, lead: 0 }), b = planShot(spec, { units: UNITS, lead: 0.04 })
  assert.deepEqual(a.events, b.events)
  assert.deepEqual(b.deck.space.rate, [[0, 1], ...a.deck.space.rate.map(([t, r]) => [Math.round((t + 0.04) * 1e6) / 1e6, r])])
  assert.deepEqual(b.deck.space.path[0], [0, a.deck.space.path[0][1]])
  assert.equal(b.deck.space.path[1][0], 0.04)
  assert.deepEqual(b.deck.cues.map((c) => c.w), a.deck.cues.map((c) => Math.round((c.w + 0.04) * 1e6) / 1e6))
})

test('observed events: a builder\'s own entry first, then the shot\'s cue; checked against the schedule', async () => {
  const { eventsOf } = await import('../lib/shot/render.mjs')
  const plan = { events: { open: { frame: 0, frameT: 0, world: 0 }, a: { frame: 100, frameT: 2, world: 1 }, b: { frame: 200, frameT: 4, world: 3 }, c: { frame: 300, frameT: 6, world: 5 } } }
  const log = [
    { name: 'shot:a', frame: 101, world: 1 }, { name: 'a', frame: 102, world: 1.001, detail: { name: 'det' } },
    { name: 'shot:b', frame: 205, world: 3 },
  ]
  const r = eventsOf(plan, log, 50)
  assert.equal(r.events.a.source, 'observed'); assert.equal(r.events.a.frame, 102); assert.equal(r.events.a.by, 'det'); assert.equal(r.events.a.delta, 2)
  assert.equal(r.events.b.source, 'observed-cue'); assert.equal(r.events.b.delta, 5)
  assert.equal(r.events.c.source, 'scheduled')
  assert.equal(r.warnings.length, 1); assert.match(r.warnings[0], /^a:/)
  assert.equal(r.errors.length, 1); assert.match(r.errors[0], /^b:/)
})
