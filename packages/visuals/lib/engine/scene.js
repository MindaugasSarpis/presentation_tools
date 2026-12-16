// A compiled scene (scene.json) worked out for one object: its params, lets, frame, parts, anchors and step
// states, then its grains. Pure JS (no three.js, no Node): the stage target and the compiler both call it, so the
// grains a deck draws are the grains the lock file pins.
//
//   resolve(scene, object?, { data }?) → R   the object's fields over the spec's params (withDefaults, then sane),
//                                    the lets, every part's parameters, the anchors in the object's frame, the step
//                                    states, the sequence; `data`: the decoded data files (inputs.js) by input name.
//                                    A part that reads a data file not in `data` is left `pending` (the stage
//                                    resolves again once the file is in); R.pending lists them
//   thinOf(scene, budget) → factor  count × min(1, budget / thin.ref) ^ thin.power
//   tierOf(budget) → 0..3           the tier whose budget this is (the first the budget meets)
//   grainsOf(R, { budget }) → [{ id, role, look, show, channels, params, set: GrainSet }]   every part's grains, in
//                                    the spec's order
//
// The object's frame: x east, y up, z south (north is −z), as the stage's worlds have it. A `frame` maps an input's
// 2D coordinates into it: { east: x | -x | z | -z, north: …, scale } (default: east x, north −z, scale 1), or is a
// sphere, { sphere: { radius, tilt, roll } }: places are [lon, lat] in degrees (sphere.js), the stage turns it
// about its axis (motions/turn.js), and an anchor is { lonlat, lift } (lift × radius from the centre).
import { evaluate, SpecError } from './expr.js'
import { streams } from './rng.mjs'
import { FORMS } from './forms/index.js'
import { isFile } from './inputs.js'
import { dir } from './sphere.js'
import { withDefaults, sane } from '../defaults.js'

// the grains a builder may draw at each tier (packages/stage/README.md, "Custom builders": ctx.budget)
export const TIER_BUDGETS = [300000, 160000, 60000, 30000]
// the keys of a part that are the engine's, not the form's
//   tiers: [f0, f1, f2, f3]   the part's count factor at each tier, in place of the scene's `thin`
//   channels: { level, clock, dim, lit }   which of the sequence's channels drive the part (sequence.js)
export const PART_KEYS = ['id', 'role', 'form', 'look', 'show', 'thin', 'frame', 'note', 'tiers', 'channels']

export function thinOf(scene, budget) {
  const ref = scene.thin?.ref ?? 300000, power = scene.thin?.power ?? 1
  return Math.min(1, (budget || ref) / ref) ** power
}

export function tierOf(budget) {
  const k = TIER_BUDGETS.findIndex((b) => (budget ?? TIER_BUDGETS[0]) >= b)
  return k < 0 ? TIER_BUDGETS.length - 1 : k
}

const plainObj = (x) => x && typeof x === 'object' && !Array.isArray(x)

// The object's fields a talk may set: the spec's params, its seed, and nothing else (`pos` and `name` are the
// stage's). A slip in a deck (a string for a number, a short array) takes the default (lib/defaults.js sane()).
export function paramsOf(scene, object = {}) {
  const defaults = { ...(scene.params || {}), seed: scene.seed }
  const o = withDefaults(defaults, object)
  const out = {}
  // a list of records (globe's `arcs`: [{ to, lift, … }, …]) is the deck's, as long as it says: each record's fields
  // default in its form, not against the spec's records one by one
  for (const k of Object.keys(defaults)) out[k] = Array.isArray(defaults[k]) && defaults[k].length && defaults[k].every(plainObj) ? (Array.isArray(o[k]) ? o[k] : defaults[k]) : sane(o[k], defaults[k])
  return out
}

function placer(f = {}) {
  if (f.sphere) {
    const sph = f.sphere, radius = sph.radius
    if (typeof radius !== 'number' || !(radius > 0)) throw new SpecError(`frame: a sphere needs a radius over 0 (${JSON.stringify(radius)})`)
    // a place on the sphere at `lift` radii from its centre (as globe 2.0.0: the unit vector times radius × lift)
    const place = (lon, lat, lift = 1) => { const d = dir(lon, lat), k = radius * lift; return [d[0] * k, d[1] * k, d[2] * k] }
    place.sphere = { radius, tilt: sph.tilt ?? 0, roll: sph.roll ?? 0 }
    place.scale = radius
    place.planar = false
    return place
  }
  const S = f.scale ?? 1, east = f.east ?? 'x', north = f.north ?? '-z'
  const axis = (a) => ({ i: { x: 0, y: 1, z: 2 }[a.replace('-', '')], neg: a.startsWith('-') })
  const E = axis(east), N = axis(north)
  if (E.i === N.i || E.i === 1 || N.i === 1) throw new SpecError(`frame: east '${east}' and north '${north}' must be two of x and z`)
  const place = (u, v, y) => {
    const p = [0, y, 0]
    p[E.i] = E.neg ? -u * S : u * S
    p[N.i] = N.neg ? -v * S : v * S
    return p
  }
  place.scale = S
  place.planar = east === 'x' && north === '-z'
  return place
}

// whether a spec value reads one of these inputs (an input path whose first segment names it)
function reads(v, names) {
  if (typeof v === 'string') { const m = /^-?([a-z][a-z0-9_]*)\./.exec(v); return !!m && names.has(m[1]) }
  if (Array.isArray(v)) return v.some((x) => reads(x, names))
  if (v && typeof v === 'object') return Object.values(v).some((x) => reads(x, names))
  return false
}

export function resolve(scene, object = {}, { data = {} } = {}) {
  const params = paramsOf(scene, object)
  const files = Object.entries(scene.inputs || {}).filter(([, i]) => isFile(i)).map(([k]) => k)
  const missing = new Set(files.filter((k) => !data[k]))
  const inputs = Object.fromEntries(Object.entries(scene.inputs || {}).map(([k, i]) => [k, isFile(i) ? data[k] : i.data]))
  const vars = { pi: Math.PI, ...params }
  const ctx = { vars, inputs }
  for (const [k, v] of Object.entries(scene.let || {})) vars[k] = evaluate(v, ctx, `let.${k}`)
  const frames = {}
  for (const [k, f] of Object.entries(scene.frame || {})) frames[k] = placer(evaluate(f, ctx, `frame.${k}`))
  const names = Object.keys(frames)
  const frameOf = (name, what) => {
    if (name == null) return names.length === 1 ? frames[names[0]] : names.length ? null : placer()
    return frames[name] || null
  }
  const pending = []
  const parts = (scene.parts || []).map((part, i) => {
    const what = `parts[${i}] (${part.id})`
    const place = frameOf(part.frame, what)
    if (!place) throw new SpecError(`${what}: name its frame (${names.join(', ')})`)
    const base = { id: part.id, role: part.role, form: part.form, look: part.look || 'grains', show: part.show ?? null, thin: part.thin !== false, tiers: part.tiers ?? null, channels: part.channels ?? null, place }
    if (missing.size && reads(part, missing)) { pending.push(part.id); return { ...base, pending: true, params: null } }
    const p = {}
    for (const [k, v] of Object.entries(part)) if (!PART_KEYS.includes(k)) p[k] = evaluate(v, ctx, `${what}.${k}`)
    if (p.motion?.orbit && !place.planar) throw new SpecError(`${what}: an orbit needs a frame with east: x, north: -z`)
    return { ...base, params: p }
  })
  const anchors = {}
  for (const [k, a] of Object.entries(scene.anchors || {})) {
    const what = `anchors.${k}`
    if (a.at != null) { anchors[k] = evaluate(a.at, ctx, what); continue }
    const place = frameOf(a.frame, what)
    if (!place) throw new SpecError(`${what}: name its frame (${names.join(', ')})`)
    if (a.lonlat != null) {
      if (!place.sphere) throw new SpecError(`${what}: lonlat is for a sphere frame`)
      const [lon, lat] = evaluate(a.lonlat, ctx, `${what}.lonlat`)
      anchors[k] = place(lon, lat, a.lift == null ? 1 : evaluate(a.lift, ctx, `${what}.lift`))
      continue
    }
    const [u, v] = evaluate(a.map, ctx, `${what}.map`)
    anchors[k] = place(u, v, a.y == null ? 0 : evaluate(a.y, ctx, `${what}.y`))
  }
  // places a form gives (an arc's highest point and its far end), after the spec's own, in the parts' order
  const durations = {}
  for (const part of parts) {
    const form = FORMS[part.form]
    if (!form || part.pending) continue
    if (form.anchors) for (const [k, p] of form.anchors(part.params, part.place)) {
      if (k in anchors) throw new SpecError(`parts (${part.id}): its anchor '${k}' is also the spec's`)
      anchors[k] = p
    }
    if (form.duration) durations[part.id] = form.duration(part.params, part.place)
  }
  const steps = {}
  for (const [k, s] of Object.entries(scene.steps || {})) steps[k] = evaluate(s, ctx, `steps.${k}`)
  const sequence = scene.sequence ? evaluate(scene.sequence, ctx, 'sequence') : null
  return { scene, params, vars, parts, anchors, steps, sequence, durations, frames, pending, name: scene.name, type: scene.type }
}

// Every part's grains at a budget. `rng: shared`: one stream through the parts in order, then every grain's seed in
// the same order (how a hand-written builder drew them); `rng: part` (the default): a stream per part, its grains
// then its seeds.
// A part's `tiers` (a count factor per tier) stands in for the scene's `thin`; a form that drew its own seeds
// (set.ownSeeds: a migrated builder drew them between its other draws) keeps them. env: { thin, tier, count(n,
// factor), place, scale, part(id) → another part's parameters }.
export function grainsOf(R, { budget = TIER_BUDGETS[0] } = {}) {
  const scene = R.scene, thin = thinOf(scene, budget), shared = scene.rng === 'shared', tier = tierOf(budget)
  if (R.pending?.length) throw new SpecError(`parts ${R.pending.join(', ')}: their data file is not in`)
  const streamOf = streams(shared ? 'shared' : 'part', R.params.seed)
  const byId = new Map(R.parts.map((p) => [p.id, p]))
  const part = (id) => { const p = byId.get(id); if (!p) throw new SpecError(`no part '${id}'`); return p.params }
  const out = R.parts.map((part_) => {
    const form = FORMS[part_.form]
    if (!form) throw new SpecError(`parts (${part_.id}): no form '${part_.form}'`)
    const t = Array.isArray(part_.tiers) ? part_.tiers[tier] : part_.thin ? thin : 1
    const env = { thin: t, tier, count: (n, factor = 1) => Math.round(n * t * factor), place: part_.place, scale: part_.place.scale, part }
    const rng = streamOf(part_.id)
    let set
    try { set = form(part_.params, rng, env) } catch (e) { throw new SpecError(`parts (${part_.id}), form ${part_.form}: ${e.message}`) }
    if (!shared && !set.ownSeeds) for (let i = 0; i < set.count; i++) set.seed[i] = rng.random()
    return { id: part_.id, role: part_.role, look: part_.look, show: part_.show, channels: part_.channels, params: part_.params, set }
  })
  if (shared) { const rng = streamOf(); for (const { set } of out) if (!set.ownSeeds) for (let i = 0; i < set.count; i++) set.seed[i] = rng.random() }
  return out
}
