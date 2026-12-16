// The talk stage's target for a scene with a `sequence` (sequence.js) on a sphere frame: globe 2.0.1. stage.js
// hands such a scene here; everything else stays as stage.js builds it.
//
//   buildForming(scene, object, ctx, looks) → the stage's parts: { group, labels, api: { busy }, update(t, cam), dispose }
//
// At build: the object's fields over the spec's params (scene.js resolve), the pins (the anchors: the spec's and the
// forms', on the unturned sphere), the sequence. The scene's data files are fetched (ctx.asset(src)); once they are
// in, the parts' grains are drawn for the tier (ctx.tier, else ctx.budget's) and each look in use, in the parts'
// order, is one Points with its program (looks.js `program`), drawn after the stage's own forms (renderOrder 10, 11,
// … as globe 2.0.0's). Every frame, in 2.0.0's order: the step (sequence.fresh), the camera's distance (`far`), the
// warm-up (drawn hidden for its first three frames once the data is in, so its programs and buffers are made before
// its slide), then, with the data in, the sequence (a late file starts it then, whole), the channels into each look's
// per-part uniforms, the turn (uRot = Rz(roll) · Rx(tilt) · Ry(−C)) and the pins turned with it. busy: while it shows
// and its data is not in, or before the sequence's busy time. The pins are sent (lib/pins.js) as the first look draws,
// while it shows and its first part's level is over ½; they are not stops (the sphere turns under the camera).
// A data file that has not come in after FETCH.timeoutMs (20 s): one warning, and busy goes false, so shots and a
// cover waiting on it stop waiting (2.0.0 stayed busy for as long as the fetch hung). If the file comes in later it is
// drawn then, as 2.0.0 drew it (the sequence starts then, whole), and busy follows the sequence again.
import { Group, Points, BufferGeometry, BufferAttribute, Vector3, Matrix3, Matrix4, ShaderMaterial, AdditiveBlending } from 'three'
import { stepper, twinkleUniform } from 'slidev-addon-stage'
import { pinEvents } from '../pins.js'
import { viewScale } from '../view.js'
import { sane } from '../defaults.js'
import { resolve, grainsOf, TIER_BUDGETS, tierOf } from './scene.js'
import { sequence } from './sequence.js'
import { concat } from './grainset.js'
import { decode, isFile, srcOf } from './inputs.js'
import { evaluate } from './expr.js'
import { D2R } from './sphere.js'

const SLOTS = { level: 'uLevel', clock: 'uClock', dim: 'uDim', lit: 'uLitOn' }
// how long the data files may take (ms); a test sets it lower
export const FETCH = { timeoutMs: 20000 }
const DEFAULT = { level: 1, clock: -1, dim: 1, lit: 0 }

export function buildForming(scene, o = {}, ctx = {}, looks) {
  const R0 = resolve(scene, o)
  const name = o.name || scene.name
  const g = new Group(); g.name = `${scene.type}:${o.name || ''}`
  const base = sane(o.pos, [0, 0, 0])
  g.position.set(...base)
  const tier = Math.max(0, Math.min(3, ctx.tier ?? tierOf(ctx.budget)))
  const sph = Object.values(R0.frames).find((f) => f.sphere)?.sphere
  if (!sph) throw new Error(`${scene.id}: a sequence draws on a sphere frame (frame: { <name>: { sphere: { radius } } })`)
  const R = sph.radius
  const uRot = { value: new Matrix3() }
  // uZ0: a grain is the size its look says at 0.9 radii from the camera (the close view)
  const shared = { uTime: { value: 0 }, uView: { value: 1 }, uRot, uR: { value: R }, uFar: { value: 1 }, uZ0: { value: 0.9 * R }, uTwinkle: twinkleUniform, uMaxPS: { value: 256 } }
  const far = { from: R0.sequence?.far?.from ?? 40, over: R0.sequence?.far?.over ?? 25 }

  // the turn: Rz(roll) · Rx(tilt) · Ry(−C), C the longitude at the centre
  const tilt = sph.tilt * D2R, roll = sph.roll * D2R
  const m4 = new Matrix4(), mA = new Matrix4(), mB = new Matrix4()
  const rotAt = (C) => { m4.makeRotationZ(roll).multiply(mA.makeRotationX(tilt)).multiply(mB.makeRotationY(-C * D2R)); uRot.value.setFromMatrix4(m4) }

  // pins: their places on the unturned sphere, and the vectors the pin events read, turned each frame
  const pinsAt = Object.entries(R0.anchors).map(([id, p]) => [id, new Vector3(p[0], p[1], p[2])])
  const pins = pinsAt.map(([id]) => [id, new Vector3()])

  const seq = sequence(R0)
  const steps = stepper(name)
  const looksIn = []   // [{ parts: [{ channels }], arrays: { uLevel, … } }]
  let alive = true, loaded = false, failed = false, warm = 0, last = null
  const wp = new Vector3()
  const onDraw = (renderer, sc, camera, pin) => {
    shared.uView.value = viewScale(renderer)
    if (shared.uMaxPS.value === 256) { const gl = renderer.getContext(); const range = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE); if (range) shared.uMaxPS.value = Math.min(1024, range[1] || 256) - 0.5 }   // null on a lost context: asked again
    pin?.(renderer, sc, camera)
  }

  function draw(data) {
    const Rd = resolve(scene, o, { data })
    const parts = grainsOf(Rd, { budget: TIER_BUDGETS[tier] })
    const order = [...new Set(parts.map((p) => p.look))]
    let total = 0
    for (const [i, lookName] of order.entries()) {
      const look = looks[lookName]
      if (!look?.program) throw new Error(`${scene.id}: look '${lookName}' has no program (a sequence draws with crisp or glow)`)
      const rank = (p) => look.drawOrder?.[Rd.parts.find((q) => q.id === p.id).form] ?? 0
      const mine = parts.filter((p) => p.look === lookName).map((p, i) => [p, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(([p]) => p)
      const set = concat(mine.map((p) => p.set)), n = set.count
      if (!n) continue
      const prog = look.program(mine.map((p) => ({ id: p.id, form: Rd.parts.find((q) => q.id === p.id).form, params: p.params })), { tier })
      const arrays = Object.fromEntries(Object.values(SLOTS).map((u) => [u, new Float32Array(mine.length)]))
      const mat = new ShaderMaterial({
        vertexShader: prog.vertexShader, fragmentShader: prog.fragmentShader, transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending,
        uniforms: { ...shared, ...Object.fromEntries(Object.entries(arrays).map(([u, a]) => [u, { value: a }])), ...prog.uniforms },
      })
      const geo = new BufferGeometry()
      geo.setAttribute('position', new BufferAttribute(set.position, 3))
      if (mine.length > 1) {
        const slot = new Float32Array(n); let at = 0
        mine.forEach((p, k) => { slot.fill(k, at, at + p.set.count); at += p.set.count })
        geo.setAttribute('aPart', new BufferAttribute(slot, 1))
      }
      for (const a of prog.attributes) {
        if (a === 'aM') { geo.setAttribute('aM', new BufferAttribute(set.m, 4)); continue }
        const e = set.extra?.[a]
        if (!e) throw new Error(`${scene.id}: look ${lookName} reads ${a}, which no part of it gives`)
        geo.setAttribute(a, new BufferAttribute(e.array, e.size))
      }
      const pts = new Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 10 + i
      g.add(pts)
      looksIn.push({ pts, parts: mine.map((p) => p.channels || {}), arrays })
      total += n
    }
    g.userData.grains = total
    const first = looksIn[0]
    if (first) {
      const lead = first.parts[0].level
      pinEvents(first.pts, g, name, pins, () => seq.out.shown && (lead == null ? DEFAULT.level : seq.out.channels[lead]) > 0.5)
      const pin = first.pts.onBeforeRender
      first.pts.onBeforeRender = (r, s, c) => onDraw(r, s, c, pin)
    }
  }

  const files = Object.entries(scene.inputs || {}).filter(([, i]) => isFile(i))
  const fetchOne = ([k, i]) => {
    const src = evaluate(i.src ?? srcOf(i), { vars: R0.vars, inputs: {} }, `inputs.${k}.src`) || srcOf(i)
    return fetch(ctx.asset('/' + String(src).replace(/^\//, ''))).then((r) => { if (!r.ok) throw new Error(r.status + ' ' + src); return r.arrayBuffer() })
      .then((buf) => [k, decode(new Uint8Array(buf), i.layout, src)])
  }
  let timer = null, waited = false   // waited: the data did not come in within FETCH.timeoutMs
  if (files.length) {
    timer = setTimeout(() => { if (!alive || loaded) return; waited = true; console.warn(`stage: ${scene.type}: its data (${files.map(([, i]) => i.file).join(', ')}) has not come in after ${FETCH.timeoutMs / 1000} s: not busy any more; drawn if it comes`) }, FETCH.timeoutMs)
    timer?.unref?.()   // Node (tests): a pending timer does not hold the process
  }
  const ready = files.length ? Promise.all(files.map(fetchOne)) : Promise.resolve([])
  ready.then((got) => { clearTimeout(timer); if (!alive) return; draw(Object.fromEntries(got)); loaded = true })
    .catch((e) => { clearTimeout(timer); failed = true; loaded = true; console.warn(`stage: ${scene.type} failed`, e) })

  const write = () => {
    const ch = seq.out.channels
    for (const L of looksIn) L.parts.forEach((c, k) => {
      for (const [key, u] of Object.entries(SLOTS)) {
        const nm = c[key]
        L.arrays[u][k] = nm == null ? DEFAULT[key] : ch[nm]
      }
    })
  }

  return {
    group: g, labels: [],
    api: { busy: () => seq.out.shown && !failed && !(waited && !loaded) && (!loaded || last == null || last < seq.busyUntil()) },
    update(t, cam) {
      const dt = last == null ? 0 : Math.max(0, Math.min(0.25, t - last)); last = t
      shared.uTime.value = t
      if (steps.fresh) { steps.fresh = false; seq.fresh(t, steps.step) }
      if (cam) { g.getWorldPosition(wp); shared.uFar.value = 1 - Math.min(1, Math.max(0, (wp.distanceTo(cam) - far.from) / far.over)) }
      // warm: its programs and buffers are made over the first frames after the data is in, hidden, not on arrival.
      // Far from the camera (another station's slide that left its step on) nothing of it is drawn.
      g.visible = (seq.out.shown && shared.uFar.value > 0.002) || (loaded && !failed && warm < 3)
      if (loaded && !failed && warm < 3 && !seq.out.shown) warm++
      if (!loaded || failed) return
      seq.begin(t)
      seq.frame(t, dt)
      write()
      rotAt(seq.out.angle)
      for (let i = 0; i < pins.length; i++) pins[i][1].copy(pinsAt[i][1]).applyMatrix3(uRot.value)
    },
    dispose() { alive = false; clearTimeout(timer); steps.off() },
  }
}
