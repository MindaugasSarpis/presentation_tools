// The talk stage's target for a scene spec (design §5): a compiled scene.json → a stage builder.
//
//   specUnit(scene, { looks, machine }?) → { install(registerBuilder), VERSION, layout(object), build(object, ctx) }
//
// One builder under scene.type, fields ['pos', 'name']: one shell for every scene, with its state machine (steps.js,
// where the interface is; sequence.js for a spec with a `sequence`; or `machine`) and its looks (looks.js: each look in
// use one Points, its program's material and attributes, renderOrder from the look's `layer`).
// At build: the object's fields over the params (scene.js resolve, made sane), the pins (the anchors that need no data
// file), the machine; the data files are fetched (ctx.asset(src)) and, once in (at once without any), the grains drawn
// for ctx.budget (else ctx.tier's). Each frame: a new bus value to the machine, the camera's distance (m.far); with the
// data in, the machine's frame, its channels and out into the looks' uniforms, then the swing (the group about the
// vertical through its pivot) or, on a sphere frame, its turn (uRot = Rz(roll) · Rx(tilt) · Ry(−lon), the pins with it).
// It warms for its first three frames once its data is in, shown or not, so its programs and buffers are made before
// its slide. The pins (lib/pins.js) go as `<name>` as the first look draws, while m.pinned(), with the labels' `levels`
// (labels.js) when one rises with its part (a part with a timeline: the timeline's levels; any other: its own level);
// on a flat frame they are also stops (`<name>-<anchor>`). busy: the
// machine's, or while its step shows it and its data is out; after FETCH.timeoutMs (20 s) without it, one warning and
// busy goes false; a file that comes later is drawn then (a forming sequence starts then, whole).
// A unit's builder.js is then:
//   import scene from './scene.json'
//   import { specUnit } from '../lib/engine/stage.js'
//   export const { install, VERSION, layout } = specUnit(scene)
import { Group, Points, BufferGeometry, BufferAttribute, Vector3, Matrix3, Matrix4 } from 'three'
import { stepper, twinkleUniform } from 'slidev-addon-stage'
import { pinEvents } from '../pins.js'
import { viewScale } from '../view.js'
import { sane } from '../defaults.js'
import { resolve, grainsOf, TIER_BUDGETS, tierOf } from './scene.js'
import { machine as steps } from './steps.js'
import { sequence } from './sequence.js'
import { concat } from './grainset.js'
import { LOOKS } from './looks.js'
import { decode, isFile, srcOf } from './inputs.js'
import { evaluate } from './expr.js'
import { D2R } from './sphere.js'
import { labelsOf, hasLabels } from './labels.js'

// how long the data files may take (ms); a test sets it lower
export const FETCH = { timeoutMs: 20000 }
const SLOTS = { level: 'uLevel', clock: 'uClock', dim: 'uDim', lit: 'uLitOn' }
const DEFAULT = { level: 1, clock: -1, dim: 1, lit: 0 }
// a GrainSet's fields as attributes
const FIELDS = { aCol: (s) => [s.color, 3], aSeed: (s) => [s.seed, 1], aSize: (s) => [s.size, 1], aAlpha: (s) => [s.alpha, 1], aM: (s) => [s.m, 4], aN: (s) => s.normal && [s.normal, 3], aMotion: (s) => [Float32Array.from(s.motion), 1] }
export const machineOf = (R) => (R.sequence ? sequence(R) : steps(R))
// each grain's part, by its index in the look
const partOf = (mine, n) => { const a = new Float32Array(n); let at = 0; mine.forEach((p, k) => a.fill(k, at, (at += p.set.count))); return a }

export function specUnit(scene, { looks = LOOKS, machine = machineOf } = {}) {
  const VERSION = scene.version
  const layout = (o = {}) => {
    const R = resolve(scene, o)
    return { params: R.params, vars: R.vars, anchors: Object.fromEntries(Object.entries(R.anchors).map(([k, p]) => [k, new Vector3(...p)])) }
  }

  function build(o = {}, ctx = {}) {
    const R0 = resolve(scene, o)
    const name = o.name || scene.name
    const g = new Group(); g.name = `${scene.type}:${o.name || ''}`
    const base = sane(o.pos, [0, 0, 0])
    g.position.set(...base)
    const tier = Math.max(0, Math.min(3, ctx.tier ?? tierOf(ctx.budget)))
    const m = machine(R0), s = stepper(name)
    const shared = { uTime: { value: 0 }, uPixelRatio: { value: 1 }, uView: { value: 1 }, uFar: { value: 1 }, uMaxPS: { value: 256 }, uTwinkle: twinkleUniform }
    const show = { value: 0 }
    // a sphere frame, when a look draws on one: its turn, and the pins turned with it
    const sph = R0.parts.some((p) => looks[p.look]?.sphere) ? Object.values(R0.frames).find((f) => f.sphere)?.sphere : null
    const m4 = new Matrix4(), mA = new Matrix4(), mB = new Matrix4()
    // uZ0: a grain is the size its look says at 0.9 radii from the camera (the close view)
    if (sph) Object.assign(shared, { uRot: { value: new Matrix3() }, uR: { value: sph.radius }, uZ0: { value: 0.9 * sph.radius } })
    const turn = (lon) => { m4.makeRotationZ(sph.roll * D2R).multiply(mA.makeRotationX(sph.tilt * D2R)).multiply(mB.makeRotationY(-lon * D2R)); shared.uRot.value.setFromMatrix4(m4) }
    const wp = new Vector3(), pinsAt = Object.entries(R0.anchors).map(([id, p]) => [id, new Vector3(p[0], p[1], p[2])])
    const pins = sph ? pinsAt.map(([id]) => [id, new Vector3()]) : pinsAt
    const looksIn = []   // [{ index: the parts' indices, arrays: { uLevel, … }, frame }]
    let alive = true, loaded = false, failed = false, waited = false, timer = null, warm = 3, now = null
    const onDraw = (renderer, sc, camera, pin) => {
      shared.uView.value = viewScale(renderer)
      if (shared.uMaxPS.value === 256) { const gl = renderer.getContext(); const range = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE); if (range) shared.uMaxPS.value = Math.min(1024, range[1] || 256) - 0.5 }   // null on a lost context: asked again
      pin?.(renderer, sc, camera)
    }

    function draw(data) {
      const R = Object.keys(data).length ? resolve(scene, o, { data }) : R0
      const parts = grainsOf(R, { budget: ctx.budget || TIER_BUDGETS[tier] }).map((p, i) => ({ ...p, index: i, form: R.parts[i].form, reveal: R.parts[i].reveal }))
      let total = 0, first = null
      for (const [i, lookName] of [...new Set(parts.map((p) => p.look))].entries()) {
        const look = looks[lookName]
        if (!look) throw new Error(`${scene.id}: no look '${lookName}'`)
        const rank = (p) => look.drawOrder?.[p.form] ?? 0
        const mine = parts.filter((p) => p.look === lookName).map((p, k) => [p, k]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(([p]) => p)
        const set = concat(mine.map((p) => p.set)), n = set.count
        if (!n) continue
        const arrays = Object.fromEntries(Object.values(SLOTS).map((u) => [u, new Float32Array(mine.length)]))
        const prog = look.program(mine, { tier, shared, show, perPart: m.perPart, params: R.looks?.[lookName] || {}, what: `${scene.id}: look '${lookName}'`, channels: Object.fromEntries(Object.entries(arrays).map(([u, a]) => [u, { value: a }])) })
        const geo = new BufferGeometry()
        geo.setAttribute('position', new BufferAttribute(set.position, 3))
        for (const a of prog.attributes) {
          const x = set.extra?.[a], src = prog.arrays?.[a] ?? (a === 'aPart' ? [partOf(mine, n), 1] : x ? [x.array, x.size] : FIELDS[a]?.(set))
          if (!src) throw new Error(`${scene.id}: look ${lookName} reads ${a}, which no part of it gives`)
          geo.setAttribute(a, new BufferAttribute(...src))
        }
        const pts = new Points(geo, prog.material); pts.frustumCulled = false; pts.renderOrder = (look.layer ?? 0) + i
        g.add(pts); first ||= pts
        looksIn.push({ index: mine.map((p) => p.index), arrays, frame: prog.frame })
        total += n
      }
      g.userData.grains = total
      // the labels' levels (labels.js), as each rises with its part; scaled by the part's own level as it goes
      const words = hasLabels(scene) ? labelsOf(R) : null
      const rising = words?.rising.length ? R.parts.findIndex((p) => p.id === words.rising[0]) : -1
      // a label of a part with no timeline (labels.js `follow`) takes that part's own linear level
      const follow = (words?.follow || []).map((id) => [id, R.parts.findIndex((p) => p.id === id)])
      const extra = rising < 0 && !follow.length ? null : () => {
        const levels = rising < 0 ? { ids: {} } : words.levels(m.out.t0 == null ? Infinity : now - m.out.t0, m.raw(rising))
        for (const [id, i] of follow) levels[id] = m.raw(i)
        return { levels }
      }
      if (!first) return
      pinEvents(first, g, name, pins, () => m.pinned(), extra)
      if (sph) { const pin = first.onBeforeRender; first.onBeforeRender = (r, sc, c) => onDraw(r, sc, c, pin) }
    }

    const files = Object.entries(scene.inputs || {}).filter(([, i]) => isFile(i))
    const fetchOne = ([k, i]) => {
      const src = evaluate(i.src ?? srcOf(i), { vars: R0.vars, inputs: {} }, `inputs.${k}.src`) || srcOf(i)
      return fetch(ctx.asset('/' + String(src).replace(/^\//, ''))).then((r) => { if (!r.ok) throw new Error(r.status + ' ' + src); return r.arrayBuffer() })
        .then((buf) => [k, decode(new Uint8Array(buf), i.layout, src)])
    }
    if (!files.length) { draw({}); loaded = true }
    else {
      timer = setTimeout(() => { if (!alive || loaded) return; waited = true; console.warn(`stage: ${scene.type}: its data (${files.map(([, i]) => i.file).join(', ')}) has not come in after ${FETCH.timeoutMs / 1000} s: not busy any more; drawn if it comes`) }, FETCH.timeoutMs)
      timer?.unref?.()   // Node (tests): a pending timer does not hold the process
      Promise.all(files.map(fetchOne)).then((got) => { clearTimeout(timer); if (!alive) return; draw(Object.fromEntries(got)); loaded = true })
        .catch((e) => { clearTimeout(timer); failed = true; loaded = true; console.warn(`stage: ${scene.type} failed`, e) })
    }

    return {
      group: g, labels: [],
      ...(R0.parts.some((p) => !looks[p.look]?.sphere) ? { frameScale: shared.uPixelRatio } : {}),   // the grain looks' size
      ...(sph ? {} : { anchors: new Map(pins.map(([id, p]) => [`${name}-${id}`, p.clone()])) }),
      api: { busy: () => !failed && (loaded ? m.busy(now) : m.on(s.step) && !waited) },
      update(t, cam) {
        const dt = now == null ? 0 : Math.max(0, t - now); now = t
        shared.uTime.value = t
        if (s.fresh) { s.fresh = false; m.fresh(t, s.step, s.prev) }
        if (cam && m.far) { const d = g.getWorldPosition(wp).distanceTo(cam); shared.uFar.value = 1 - Math.min(1, Math.max(0, (d - m.far.from) / m.far.over)) }
        const drawn = loaded && !failed
        if (drawn) {
          m.frame(t, dt, s.step)
          show.value = m.out.show ?? 0
          for (const L of looksIn) {
            L.index.forEach((i, k) => { for (const [key, u] of Object.entries(SLOTS)) L.arrays[u][k] = m.channel(i, key) ?? DEFAULT[key] })
            L.frame?.(m.out)
          }
          if (sph) { turn(m.out.lon ?? 0); for (let i = 0; i < pins.length; i++) pins[i][1].copy(pinsAt[i][1]).applyMatrix3(shared.uRot.value) }
          else {
            const a = m.out.angle ?? 0, c = Math.cos(a), sn = Math.sin(a), pv = Array.isArray(m.out.pivot) ? sane(m.out.pivot, [0, 0, 0]) : R0.anchors[m.out.pivot] || [0, 0, 0]
            g.rotation.y = a
            g.position.set(base[0] + pv[0] - (c * pv[0] + sn * pv[2]), base[1], base[2] + pv[2] - (-sn * pv[0] + c * pv[2]))
          }
        }
        // far from the camera (another station's slide that left its step on) nothing of it is drawn
        g.visible = (m.out.shown && shared.uFar.value > 0.002) || (drawn && warm > 0)
        if (drawn && warm > 0) warm--
      },
      dispose() { alive = false; clearTimeout(timer); s.off() },
    }
  }

  return { VERSION, layout, build, install(registerBuilder) { registerBuilder(scene.type, build, { fields: ['pos', 'name'] }) } }
}
