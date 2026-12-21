// A shot's plan (design §13): shots/<id>/shot.yaml, validated, resolved and compiled to what the stage plays and the
// recorder films. Pure: the units' manifests come in as data (lib/manifest.mjs loads them), nothing is read here.
//
//   resolveEvents(spec, { units, keys }) → { <name>: { world, step?, emit?, kind } }
//                       every event in world seconds from the shot's first frame (the slide's opening): a number;
//                       { at } (world s); { step: { bus: k }, at, plus? } (the step set at `at`, the event `plus` s
//                       after it); { from: <event>, add: s | '$<unit>.<field path>' } (a unit's field: the shot's own
//                       fields over the unit's defaults); { output: T } (pinned in output time, through the warp).
//                       `open` (0) and `end` (the shot's last frame) are built in. An event may `emit` on the
//                       library's bus (lib/bus.js): { emit: { bus: start, detail: { name, at: '@run-in', … } } },
//                       '@<event>' standing for that event's world time.
//   planShot(spec, { units }) → { events, warp, camera, lod, steps, stalls, warnings, deck, audio }
//                       events also get t (output s, the warp's exact inverse), tStage (the stage's frame that
//                       reaches it, s from the slide's opening: what camera keys bind to), frame (the first output
//                       frame that shows it under the recorder) and frameT (frame / fps: what audio cues bind to),
//                       source 'scheduled'; deck is what
//                       lib/shot/deck.mjs writes: headmatter, the slide's space (rate keys, cameraRate 1, path),
//                       its steps, the stations and the cues <ShotCues> plays in world time.
//
// The warp: `warp: { keys: [[T, rate, { hold }?], …], anchor?: <event>, solve?: stage | exact, stall?: { min, window } }`.
// Without an anchor the keys are in output s from the first frame; with one, in output s from the anchor's moment,
// solved so the anchor keeps its world time: on the stage's own clock by default (the frame on which the stage shows
// it, lib/shot/warp.mjs anchorKeysStage), or by the exact integral (anchorKeys). A key's `{ hold: true }` says the span from it to
// the next key is meant to stand still (the stall check passes it).
//
// The camera: `camera: { interp: stage | pchip, step: 0.3, sample?: { from, to }, keys: [{ at: <event> | T, offset?,
// pose | preset, control? }] }`; a
// pose is { at: [x, y, z], dist, yaw, pitch } in the deck's world (or `station: <id>` and `at` relative to it); a
// preset is '<unit>/<name>' at the unit's station (a preset with a path lays its keys from the key's time on).
// `stage` writes the keys as they are (the stage's centripetal Catmull-Rom between them); `pchip` samples a
// monotone cubic per number every `step` s (no overshoot past a control pose, equal poses hold) through the keys
// (but those with `control: false`), over `sample` (s, or { at: <event>, offset }; default the whole path), writing
// the keys outside it as they are. An event in a key is its moment on the stage's clock (tStage).
//
// LOD: `lod: [{ from: <event>, to: <event>, units: { <unit>: { <field>: value } } }]`: a unit whose fields change
// gets one object per field set, each on a bus of its own (`<name>-lod<k>`), and the steps the shot sets on the
// unit's bus are routed to the variant in force; a switch while the unit shows is refused (it would pop) unless the
// segment says `swap: fade` (the unit's own step fades cross the two). The stage's tier is one for the whole deck:
// `render.tier` (or --tier), not a segment's.

import { rateKeys, rateAt, worldAt, outputAt, anchorKeys, anchorKeysStage, stageTime, frameOfTime, stalls as stallSpans, stepOf, RECORDER_LEAD } from './warp.mjs'
import { poseOf } from '../pose.mjs'

export class ShotError extends Error {
  constructor(id, problems) { super(`${id}: ${problems.length} problem(s)\n  ${[].concat(problems).join('\n  ')}`); this.problems = [].concat(problems) }
}

const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x)
const r6 = (x) => Math.round(x * 1e6) / 1e6
const r3 = (x) => Math.round(x * 1e3) / 1e3
const merge = (a, b) => { const o = { ...a }; for (const [k, v] of Object.entries(b || {})) o[k] = isObj(v) && isObj(a?.[k]) ? merge(a[k], v) : v; return o }

// a unit's fields as the deck draws them: its manifest's object, then the shot's fields
export function unitFields(spec, key, units) {
  const u = spec.units?.[key]
  if (!u) return null
  const m = units[u.unit]
  if (!m) throw new ShotError(spec.id, `units.${key}: no unit '${u.unit}' in the library`)
  const { type, ...defaults } = m.object || {}
  return { type: u.type || type, ...merge(defaults, u.fields || {}), name: u.fields?.name || m.name || Object.keys(m.steps || {})[0] || key }
}

const fieldPath = (spec, ref, units) => {
  const m = /^\$([a-z][\w-]*)\.(.+)$/.exec(ref)
  if (!m) throw new Error(`'${ref}' is not a unit's field ($<unit>.<field>)`)
  const f = unitFields(spec, m[1], units)
  if (!f) throw new Error(`'${ref}': no unit '${m[1]}' in the shot`)
  const v = m[2].split('.').reduce((o, k) => o?.[k], f)
  if (!Number.isFinite(Number(v))) throw new Error(`'${ref}' is ${JSON.stringify(v)}, not a number`)
  return Number(v)
}

class NeedsWarp extends Error {}

// partial: skip the events that need the warp (pinned in output time, or relative to one): the warp's anchor
// is found among the rest
export function resolveEvents(spec, { units, keys = null, length = spec.length, partial = false } = {}) {
  const defs = { open: 0, ...(spec.events || {}) }
  const out = {}, stack = []
  const problems = []
  const get = (name) => {
    if (out[name]) return out[name].world
    if (name === 'end') { if (!keys) throw new NeedsWarp('`end` is in output time: it needs the warp'); out.end = { world: worldAt(keys, length), kind: 'output' }; return out.end.world }
    if (!(name in defs)) throw new Error(`no event '${name}' (the events: ${Object.keys(defs).join(', ')}, end)`)
    if (stack.includes(name)) throw new Error(`a cycle: ${[...stack.slice(stack.indexOf(name)), name].join(' → ')}`)
    stack.push(name)
    try {
      const d = defs[name]
      let ev
      if (typeof d === 'number') ev = { world: d, kind: 'world' }
      else if (!isObj(d)) throw new Error(`events.${name}: a number of world seconds or an object, not ${JSON.stringify(d)}`)
      else if (d.output != null) {
        if (!keys) throw new NeedsWarp(`events.${name} is pinned in output time: it cannot place the warp's anchor`)
        ev = { world: worldAt(keys, Number(d.output)), kind: 'output' }
      } else if (d.from != null) {
        const add = typeof d.add === 'string' ? fieldPath(spec, d.add, units) : Number(d.add ?? 0)
        ev = { world: get(d.from) + add, kind: 'relative' }
      } else if (d.at != null) {
        const at = Number(d.at)
        ev = { world: at + Number(d.plus ?? 0), kind: d.step ? 'step' : 'world' }
        if (d.step) ev.step = { at, set: { ...d.step } }
      } else throw new Error(`events.${name}: needs at, from or output`)
      if (!Number.isFinite(ev.world)) throw new Error(`events.${name} comes to ${ev.world}`)
      if (d?.step && d.at == null) throw new Error(`events.${name}: a step needs \`at\` (the world time it is set)`)
      if (isObj(d) && d.emit) ev.emit = d.emit
      out[name] = ev
      return ev.world
    } finally { stack.pop() }
  }
  for (const name of Object.keys(defs)) {
    try { get(name) } catch (e) { stack.length = 0; if (partial && e instanceof NeedsWarp) continue; problems.push(e.message); break }
  }
  if (problems.length) throw new ShotError(spec.id || 'shot', problems)
  return out
}

// ---- the camera -----------------------------------------------------------------------------------

function presetOf(spec, ref, units, stationPos) {
  const [unit, name] = String(ref).split('/')
  const key = Object.keys(spec.units || {}).find((k) => spec.units[k].unit === unit)
  const m = units[unit]
  if (!m) throw new Error(`camera preset '${ref}': no unit '${unit}' in the library`)
  const p = m.presets?.[name]
  if (!p) throw new Error(`camera preset '${ref}': ${unit} has no preset '${name}' (${Object.keys(m.presets || {}).join(', ')})`)
  if (!key) throw new Error(`camera preset '${ref}': the shot places no ${unit}`)
  const u = spec.units[key]
  const origin = (stationPos(u.station) || [0, 0, 0]).map((x, i) => x + (u.fields?.pos?.[i] || 0))
  return poseOf(p, origin)
}

const pose = (k) => ({ at: k.at.map(r6), dist: r6(k.dist), yaw: r6(k.yaw), pitch: r6(k.pitch) })
const NUMS = (k) => [...k.at, k.dist, k.yaw, k.pitch]
const fromNums = (n) => ({ at: [n[0], n[1], n[2]], dist: n[3], yaw: n[4], pitch: n[5] })

// monotone cubic (Fritsch–Carlson) through (xs, ys), at x
export function pchip(xs, ys, x) {
  const n = xs.length
  if (x <= xs[0]) return ys[0]
  if (x >= xs[n - 1]) return ys[n - 1]
  const h = [], d = []
  for (let i = 0; i < n - 1; i++) { h.push(xs[i + 1] - xs[i]); d.push((ys[i + 1] - ys[i]) / h[i]) }
  const m = new Array(n).fill(0)
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) m[i] = 0
    else { const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1]; m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]) }
  }
  // the ends: one-sided, shape-preserving (as scipy's PchipInterpolator)
  const end = (h0, h1, d0, d1) => { if (n < 3) return d0; let e = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1); if (Math.sign(e) !== Math.sign(d0)) e = 0; else if (Math.sign(d0) !== Math.sign(d1) && Math.abs(e) > Math.abs(3 * d0)) e = 3 * d0; return e }
  m[0] = end(h[0], h[1] ?? h[0], d[0], d[1] ?? d[0])
  m[n - 1] = end(h[n - 2], h[n - 3] ?? h[n - 2], d[n - 2], d[n - 3] ?? d[n - 2])
  let i = 0
  while (i < n - 2 && x >= xs[i + 1]) i++
  const t = (x - xs[i]) / h[i], t2 = t * t, t3 = t2 * t
  return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1]
}

function cameraPath(spec, units, events, stationPos) {
  const cam = spec.camera
  if (!cam?.keys?.length) return null
  const ctl = []
  cam.keys.forEach((k, i) => {
    // an event's moment on the stage's clock (the camera's clock is the slide's real time, cameraRate 1)
    const base = typeof k.at === 'number' ? k.at : events[k.at]?.tStage
    if (base == null) throw new Error(`camera.keys[${i}]: no event '${k.at}'`)
    const t = base + Number(k.offset ?? 0)
    if (k.preset) {
      const p = presetOf(spec, k.preset, units, stationPos)
      if (p.path) for (const [dt, q] of p.path) ctl.push({ t: t + dt, pose: q, i })
      else ctl.push({ t, pose: p, i })
    } else if (k.pose) {
      const o = k.pose.station ? stationPos(k.pose.station) : [0, 0, 0]
      if (!o) throw new Error(`camera.keys[${i}]: no station '${k.pose.station}'`)
      ctl.push({ t, pose: { at: k.pose.at.map((x, j) => x + o[j]), dist: k.pose.dist, yaw: k.pose.yaw, pitch: k.pose.pitch }, i, control: k.control !== false })
    } else throw new Error(`camera.keys[${i}]: needs a pose or a preset`)
    if (k.control === false) ctl[ctl.length - 1].control = false
  })
  for (const c of ctl) if (c.control == null) c.control = true
  for (let j = 1; j < ctl.length; j++) {
    if (!(ctl[j].t > ctl[j - 1].t - 1e-9) || (ctl[j].t <= ctl[j - 1].t && ctl[j].i !== ctl[j - 1].i)) {
      throw new Error(`camera.keys[${ctl[j].i}] at ${ctl[j].t.toFixed(3)} s comes before keys[${ctl[j - 1].i}] at ${ctl[j - 1].t.toFixed(3)} s: the keys must be in order of output time`)
    }
  }
  if (ctl[0].t < -1e-9) throw new Error(`camera.keys[${ctl[0].i}] at ${ctl[0].t.toFixed(3)} s: before the first frame`)
  if (ctl[0].t > 1e-9) ctl.unshift({ t: 0, pose: ctl[0].pose, i: ctl[0].i, control: false })   // the shot opens on the first pose
  if ((cam.interp || 'stage') === 'stage') return ctl.map((c) => [r6(c.t), pose(c.pose)])
  // pchip: a monotone cubic per number through the control keys, sampled every `step` s over `sample` (default the
  // whole path); the keys outside it are written as they are, and a sample within step/3 of a control key gives way
  const step = Number(cam.step ?? 0.3)
  const ctrl = ctl.filter((c) => c.control)
  const xs = ctrl.map((c) => c.t), cols = ctrl.map((c) => NUMS(c.pose))
  const bound = (b, dflt) => (b == null ? dflt : typeof b === 'number' ? b : (() => { const e = events[b.at]; if (!e) throw new Error(`camera.sample: no event '${b.at}'`); return e.tStage + Number(b.offset ?? 0) })())
  const from = bound(cam.sample?.from, ctl[0].t), to = bound(cam.sample?.to, ctl[ctl.length - 1].t)
  const inside = (t) => t >= from - 1e-9 && t <= to + 1e-9
  const times = []
  for (let k = 0; from + k * step <= to + 1e-9; k++) times.push(r6(from + k * step))
  const ctlIn = ctl.filter((c) => inside(c.t)).map((c) => r6(c.t))
  const keep = times.filter((t) => ctlIn.some((c) => Math.abs(c - t) < 1e-6) || ctlIn.every((c) => Math.abs(c - t) > step / 3 + 1e-9))
  const all = [...new Set([...keep, ...ctlIn])].sort((a, b) => a - b)
  const at = (t) => pose(fromNums([0, 1, 2, 3, 4, 5].map((j) => pchip(xs, cols.map((c) => c[j]), t))))
  const out = [...ctl.filter((c) => !inside(c.t)).map((c) => [r6(c.t), pose(c.pose)]), ...all.map((t) => [t, at(t)])]
  return out.sort((a, b) => a[0] - b[0])
}

// ---- LOD ------------------------------------------------------------------------------------------

// the steps a bus goes through: [[w, k], …] from the initial step, in world time
function busTimeline(bus, initial, stepEvents) {
  const tl = [[0, initial[bus] ?? 0]]
  for (const s of stepEvents) if (bus in s.set) tl.push([s.at, s.set[bus]])
  tl.sort((a, b) => a[0] - b[0])
  return tl
}
const stepAt = (tl, w) => { let k = tl[0][1]; for (const [t, v] of tl) if (t <= w + 1e-12) k = v; return k }

function lodPlan(spec, units, events, initial, stepEvents) {
  const out = { objects: {}, steps: null, initial: { ...initial }, problems: [] }
  if (!spec.lod?.length) return out
  const byUnit = {}
  spec.lod.forEach((seg, i) => {
    const from = events[seg.from]?.world, to = seg.to === 'end' ? Infinity : events[seg.to]?.world
    if (from == null) throw new Error(`lod[${i}]: no event '${seg.from}'`)
    if (to == null) throw new Error(`lod[${i}]: no event '${seg.to}'`)
    for (const [u, fields] of Object.entries(seg.units || {})) {
      if (!spec.units?.[u]) throw new Error(`lod[${i}]: no unit '${u}' in the shot`)
      if ('tier' in fields) throw new Error(`lod[${i}].units.${u}: the stage's tier is one for the whole deck (render.tier, --tier), not a segment's`)
      ;(byUnit[u] ||= []).push({ from, to, fields, swap: seg.swap || 'hidden', i })
    }
  })
  const routed = []
  for (const [u, segs] of Object.entries(byUnit)) {
    const base = unitFields(spec, u, units)
    const bus = base.name
    const variants = [{ key: '{}', fields: {} }]
    for (const s of segs) { const key = JSON.stringify(s.fields); if (!variants.some((v) => v.key === key)) variants.push({ key, fields: s.fields }) }
    const varOf = (w) => { let v = 0; for (const s of segs) if (w >= s.from - 1e-12 && w < s.to) v = variants.findIndex((x) => x.key === JSON.stringify(s.fields)); return v }
    const nameOf = (v) => (v ? `${bus}-lod${v}` : bus)
    out.objects[u] = variants.map((v, k) => ({ ...merge(base, v.fields), name: nameOf(k) }))
    const tl = busTimeline(bus, initial, stepEvents)
    // the switch points and the bus's own changes, in order
    const points = [...new Set([...tl.map(([t]) => t), ...segs.flatMap((s) => [s.from, s.to]).filter(Number.isFinite)])].sort((a, b) => a - b)
    for (const s of segs) for (const w of [s.from, s.to]) {
      if (!Number.isFinite(w) || w <= 0) continue
      if (varOf(w - 1e-9) === varOf(w)) continue
      if (stepAt(tl, w - 1e-9) > 0 && stepAt(tl, w) > 0 && s.swap !== 'fade') throw new Error(`LOD of ${u} switches at world ${w.toFixed(3)} s with ${u} in view (its step ${stepAt(tl, w - 1e-9)}): a switch in view pops; switch while it is hidden, or say swap: fade`)
    }
    let prev = variants.map((_, k) => (k === 0 ? tl[0][1] : 0))
    out.initial[bus] = prev[0]
    for (let k = 1; k < variants.length; k++) out.initial[nameOf(k)] = 0
    if (varOf(0) !== 0) { out.initial[bus] = 0; out.initial[nameOf(varOf(0))] = tl[0][1]; prev = variants.map((_, k) => (k === varOf(0) ? tl[0][1] : 0)) }
    for (const w of points) {
      if (w <= 0) continue
      const v = varOf(w), k = stepAt(tl, w)
      const now = variants.map((_, j) => (j === v ? k : 0))
      const set = {}
      now.forEach((x, j) => { if (x !== prev[j]) set[nameOf(j)] = x })
      if (Object.keys(set).length) routed.push({ at: w, set })
      prev = now
    }
    out.routedBuses = [...(out.routedBuses || []), bus]
  }
  out.steps = routed
  return out
}

// ---- the plan -------------------------------------------------------------------------------------

export function planShot(spec, { units, fps = spec.render?.fps ?? 50, raf = stepOf(fps), phase = 0, lead = RECORDER_LEAD } = {}) {
  const id = spec.id || 'shot'
  const problems = [], warnings = []
  const length = Number(spec.length)
  const stations = spec.stations || {}
  const stationPos = (sid) => (sid == null ? [0, 0, 0] : stations[sid]?.pos || null)
  for (const [k, u] of Object.entries(spec.units || {})) if (u.station && !stations[u.station]) problems.push(`units.${k}: no station '${u.station}'`)
  if (problems.length) throw new ShotError(id, problems)

  // 1. events in world time, as far as they go without the warp (the anchor's among them)
  const pre = resolveEvents(spec, { units, partial: true })
  // 2. the warp
  const w = spec.warp || {}
  const relKeys = (w.keys || []).map((k) => [Number(k[0]), Number(k[1])])
  const holdsRel = []
  // a hold covers its span and the ramps either side of it (the keys before and after)
  ;(w.keys || []).forEach((k, i) => { if (isObj(k[2]) && k[2].hold) holdsRel.push([Number(w.keys[i - 1]?.[0] ?? k[0]), Number(w.keys[i + 2]?.[0] ?? Infinity)]) })
  let keys, anchorT = null
  if (w.anchor) {
    const aw = pre?.[w.anchor]?.world
    if (aw == null) throw new ShotError(id, `warp.anchor: '${w.anchor}' must be an event in world time (not pinned in output time)`)
    try { ({ keys, anchorT } = (w.solve || 'stage') === 'stage' ? anchorKeysStage(relKeys, aw, 1, raf) : anchorKeys(relKeys, aw)) } catch (e) { throw new ShotError(id, `warp: ${e.message}`) }
  } else keys = rateKeys(relKeys)
  keys = keys.map(([t, r]) => [r6(t), r6(r)])
  const holds = holdsRel.map(([a, b]) => [a + (anchorT ?? 0), b + (anchorT ?? 0)])
  // 3. every event, through the warp
  let world
  try { world = resolveEvents(spec, { units, keys, length }) } catch (e) { throw e instanceof ShotError ? e : new ShotError(id, e.message) }
  if (!world.end) world.end = { world: worldAt(keys, length), kind: 'output' }
  const events = {}
  for (const [name, e] of Object.entries(world)) {
    const pinned = name === 'end' ? length : e.kind === 'output' && spec.events?.[name]?.output != null ? Number(spec.events[name].output) : null
    const t = pinned ?? outputAt(keys, e.world)
    const tStage = pinned ?? stageTime(keys, e.world, raf)
    const frame = name === 'end' ? Math.round(length * fps) - 1 : frameOfTime(tStage, fps, phase)
    events[name] = { world: r6(e.world), t: r6(t), tStage: r6(tStage), frame, frameT: r3(frame / fps), source: 'scheduled', kind: e.kind, ...(e.step ? { step: e.step } : {}), ...(e.emit ? { emit: e.emit } : {}) }
    if (t > length + 1e-9 && name !== 'end') warnings.push(`event ${name} at output ${t.toFixed(3)} s is after the shot's end (${length} s)`)
  }
  // 4. the stall check
  const st = stallSpans(keys, length, { min: w.stall?.min ?? 0.1, window: w.stall?.window ?? 0.5, holds })
  for (const s of st) if (!s.held) warnings.push(`stall: from ${s.from} s to ${s.to} s the world runs at ${s.minRate} world s an output s or slower, and the spec says no hold there`)
  // 5. the camera
  let path
  try { path = cameraPath(spec, units, events, stationPos) } catch (e) { throw new ShotError(id, e.message) }
  // 6. steps: the events' steps in world time, LOD's routing
  const initial = { ...(spec.steps || {}) }
  const stepEvents = Object.values(events).filter((e) => e.step).map((e) => e.step).sort((a, b) => a.at - b.at)
  let lod
  try { lod = lodPlan(spec, units, world, initial, stepEvents) } catch (e) { throw new ShotError(id, e.message) }
  const routed = new Set(lod.routedBuses || [])
  const plain = stepEvents.map((s) => ({ at: s.at, set: Object.fromEntries(Object.entries(s.set).filter(([b]) => !routed.has(b))) })).filter((s) => Object.keys(s.set).length)
  const schedule = [...plain, ...(lod.steps || [])].sort((a, b) => a.at - b.at)
  // merge the steps that fall at one world time
  const steps = []
  for (const s of schedule) { const last = steps[steps.length - 1]; if (last && Math.abs(last.at - s.at) < 1e-12) Object.assign(last.set, s.set); else steps.push({ at: s.at, set: { ...s.set } }) }
  // 7. the deck
  const deck = deckOf(spec, { units, events, keys, path, steps, initial: lod.initial, lodObjects: lod.objects, stationPos, lead })
  return { id, length, fps, lead, events, warp: { keys, anchor: w.anchor || null, anchorT: anchorT == null ? null : r6(anchorT), holds }, camera: path, steps, stalls: st, warnings, deck, lod: lod.objects }
}

// ---- the deck --------------------------------------------------------------------------------------

// lead: the recorder's head start (lib/shot/warp.mjs RECORDER_LEAD): the slide's own times are the shot's plus lead
// (its rate keys and path in real seconds, its cues in world seconds at the rate the warp opens on), so the shot's
// first frame is its own time 0
function deckOf(spec, { units, events, keys, path, steps, initial, lodObjects, stationPos, lead = 0 }) {
  const wLead = lead * rateAt(keys, 0)
  const rate = lead ? [[0, keys[0][1]], ...keys.map(([t, r]) => [r6(t + lead), r])] : keys
  const slidePath = path && lead ? [[0, path[0][1]], ...path.map(([t, k]) => [r6(t + lead), k])] : path
  const stations = [], plugins = new Set()
  const first = path?.[0]?.[1] || null
  for (const [sid, st] of Object.entries(spec.stations || {})) {
    const objects = []
    for (const [key, u] of Object.entries(spec.units || {})) {
      if ((u.station || null) !== sid) continue
      const m = units[u.unit]
      for (const p of m.plugins || []) plugins.add(p)
      const base = unitFields(spec, key, units)
      const objs = lodObjects[key] || [base]
      for (const o of objs) objects.push({ ...o, pos: o.pos || [0, 0, 0] })
      if (u.companions !== false) for (const c of m.companions || []) objects.push({ pos: [0, 0, 0], ...c })
    }
    const look = st.look || (first ? { target: first.at, dist: first.dist, yaw: first.yaw, pitch: first.pitch } : { target: st.pos, dist: 20, yaw: 0, pitch: 10 })
    stations.push({ id: sid, pos: st.pos, look: { ...look, sway: 0 }, objects })
  }
  const space = { ...(first ? { at: first.at, dist: first.dist, yaw: first.yaw, pitch: first.pitch } : {}), sway: 0, dim: 0, ...(spec.space || {}), rate, cameraRate: 1, ...(slidePath ? { path: slidePath } : {}) }
  const cues = []
  for (const s of steps) cues.push({ w: r6(s.at + wLead), steps: s.set })
  for (const [name, e] of Object.entries(events)) {
    if (name === 'open' || name === 'end') continue
    cues.push({ w: r6(e.world + wLead), emit: name })
    if (e.emit) {
      const detail = {}
      for (const [k, v] of Object.entries(e.emit.detail || {})) detail[k] = typeof v === 'string' && v.startsWith('@') ? events[v.slice(1)]?.world ?? (() => { throw new ShotError(spec.id, `events.${name}.emit: no event '${v.slice(1)}'`) })() : v
      cues.push({ w: r6(e.world + wLead), ...(e.emit.bus ? { bus: e.emit.bus, detail } : {}), ...(e.emit.set ? { set: e.emit.set } : {}) })
    }
  }
  cues.sort((a, b) => a.w - b.w || (a.steps ? -1 : 0) - (b.steps ? -1 : 0))
  const look = spec.look || {}
  const head = [
    '---',
    `# Generated by \`visuals render ${spec.id}\` from shots/${spec.id}/shot.yaml: do not edit by hand.`,
    'theme: default', 'colorSchema: dark', 'routerMode: hash', 'transition: none',
    `aspectRatio: ${spec.render?.aspect || '16/9'}`,
    `title: shot ${spec.id}`,
    'addons:', '  - slidev-addon-stage', '  - ./',
    'stage:', '  space: data/space.json', `  palette: ${JSON.stringify(look.palette ?? 'blue')}`,
    ...(plugins.size ? [`  plugins: [${[...plugins].join(', ')}]`] : []),
    '  motion: full',
    ...(look.look ? [`  look: ${look.look}`] : []),
    ...(look.options ? [`  options: ${JSON.stringify(look.options)}`] : []),
    ...(spec.render?.tier != null ? [`  tier: ${spec.render.tier}`] : []),
    `space: ${JSON.stringify(space)}`,
    `steps: ${JSON.stringify(initial)}`,
    'layout: default',
    '---', '',
    `<!-- ${spec.id}: ${String(spec.title || '').replace(/--/g, '-')} -->`,
    `<ShotCues :cues='${JSON.stringify(cues).replace(/'/g, '&#39;')}' />`, '',
  ]
  return { md: head.join('\n'), lead, space, steps: initial, stations, cues, plugins: [...plugins], spaceJson: { hero: stations[0]?.id, stations } }
}
