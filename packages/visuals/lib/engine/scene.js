// A compiled scene (scene.json) worked out for one object: its params, lets, frame, parts, anchors and step
// states, then its grains. Pure JS (no three.js, no Node): the stage target and the compiler both call it, so the
// grains a deck draws are the grains the lock file pins.
//
//   resolve(scene, object?, { data }?) → R   the object's fields over the spec's params (withDefaults, then sane),
//                                    the lets, every part's parameters, the anchors in the object's frame, the step
//                                    states, the sequence, the motions (a Scienced draft's); `data`: the decoded data files (inputs.js) by input name.
//                                    A part that reads a data file not in `data` is left `pending` (the stage
//                                    resolves again once the file is in); R.pending lists them
//   thinOf(scene, budget) → factor  count × min(1, budget / thin.ref) ^ thin.power
//   tierOf(budget) → 0..3           the tier whose budget this is (the first the budget meets)
//   capOf(R, budget) → { total, fixed, capped, k }  the tier cap (`thin.cap`, default on): the grains the counts would
//                                    give (fixed: the parts with thin: false; capped: the others), and k = max(0,
//                                    budget × 0.95 − fixed) / capped where the total is over the budget (else 1)
//   grainsOf(R, { budget }) → [{ id, role, look, show, channels, params, set: GrainSet }]   every part's grains, in
//                                    the spec's order
//   selection(show) → { part, where: { class: [..] } | null }       a timeline entry's `part` or `part.where(class=a|b)`
//
// R also holds `looks` (the spec's `looks:` worked out: a look's own numbers) and, for a part whose form comes up by a
// timeline's order (form.reveal: tower-field), `reveal` (revealOf below) and `layout` (the form's places and turns);
// such a form's anchors (form.anchors) join the spec's. A step's timeline entries are worked out with their
// `targets` ([{ part, index, where }]) and `end` (s after the arrival: the last of their items is up).
//
// The object's frame: x east, y up, z south (north is −z), as the stage's worlds have it. A `frame` maps an input's
// 2D coordinates into it: { east: x | -x | z | -z, north: …, scale } (default: east x, north −z, scale 1), or is a
// sphere, { sphere: { radius, tilt, roll } }: places are [lon, lat] in degrees (sphere.js), the stage turns it
// about its axis (motions/turn.js), and an anchor is { lonlat, lift } (lift × radius from the centre).
import { evaluate, SpecError } from './expr.js'
import { streams, seeded } from './rng.mjs'
import { FORMS } from './forms/index.js'
import { isFile } from './inputs.js'
import { dir } from './sphere.js'
import { withDefaults, sane } from '../defaults.js'
import { HEX, colourOr } from './color.js'

// the grains a builder may draw at each tier (packages/stage/README.md, "Custom builders": ctx.budget): the stage's
// FORM_BUDGET (stage/budget.js), which the compiler reads itself; this copy is the browser's default when a ctx has none
export const TIER_BUDGETS = [300000, 160000, 60000, 30000]
// the keys of a part that are the engine's, not the form's
//   tiers: [f0, f1, f2, f3]   the part's count factor at each tier, in place of the scene's `thin`
//   channels: { level, clock, dim, lit }   which of the sequence's channels drive the part (sequence.js)
//   module: a gltf-builder's file (targets/scienced.mjs reads it from the spec): a name, never worked out
export const PART_KEYS = ['id', 'role', 'form', 'look', 'show', 'thin', 'frame', 'note', 'tiers', 'channels', 'module']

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
// Where the default is a colour, a deck's hex, integer or CSS colour name is taken (color.js colourOr), anything else
// is the default. A param whose default is an object or a list, set to null or false, is off where the spec's `off`
// says what off is (lhc-fcc-rings' `turn: { deg: 0 }`, globe's `arcs: []`: 1.0.0's `o.turn || {}` and 2.0.0's
// `o.arcs || []`); without an `off` it takes the default, as 1.0.0's `o.x || default` did.
export function paramsOf(scene, object = {}) {
  const defaults = { ...(scene.params || {}), seed: scene.seed }, off = scene.off || {}
  const o = withDefaults(defaults, object)
  const out = {}
  for (const [k, d] of Object.entries(defaults)) {
    let v = o[k]
    if ((v === null || v === false) && (Array.isArray(d) || plainObj(d))) v = k in off ? structuredClone(off[k]) : d
    // a list of records (globe's `arcs`: [{ to, lift, … }, …]) is the deck's, as long as it says: each record's fields
    // default in its form, not against the spec's records one by one
    out[k] = isRecords(d) ? (Array.isArray(v) ? v : d) : colours(sane(v, d), d)
  }
  return out
}
const isRecords = (d) => Array.isArray(d) && d.length > 0 && d.every(plainObj)
// a sane value with every place whose default is a colour made a colour (color.js colourOr)
function colours(v, d) {
  if (typeof d === 'string' && HEX.test(d)) return colourOr(v, d)
  if (Array.isArray(d)) return Array.isArray(v) ? v.map((x, i) => (i < d.length ? colours(x, d[i]) : x)) : v
  if (plainObj(d) && plainObj(v)) { const r = { ...v }; for (const k of Object.keys(d)) r[k] = colours(v[k], d[k]); return r }
  return v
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
  const steps = {}
  for (const [k, s] of Object.entries(scene.steps || {})) steps[k] = evaluate(s, ctx, `steps.${k}`)
  timelines(parts, steps)
  // a form's own anchors (a tower-field's tiles and rows; an arc's highest points and ends), after the spec's, in the
  // parts' order; a form's duration (an arc's last packet home), for a sequence clock's busy
  const durations = {}
  for (const p of parts) {
    const form = FORMS[p.form]
    if (!form || p.pending) continue
    if (form.duration) durations[p.id] = form.duration(p.params, p.place)
    if (!form.anchors) continue
    for (const [k, at] of Object.entries(form.anchors(p.params, p.reveal, p.place))) {
      if (k in anchors) throw new SpecError(`parts (${p.id}): its anchor '${k}' is also an anchor of the spec`)
      anchors[k] = at
    }
  }
  const looks = evaluate(scene.looks || {}, ctx, 'looks')
  const sequence = scene.sequence ? evaluate(scene.sequence, ctx, 'sequence') : null
  // a Scienced draft's motions (spec-level `motions`, the draft's shape; targets/scienced.mjs), worked out like a part
  const motions = scene.motions ? evaluate(scene.motions, ctx, 'motions') : []
  return { scene, params, vars, parts, anchors, steps, looks, sequence, motions, durations, frames, pending, name: scene.name, type: scene.type }
}

// ---- timelines and the reveal order -------------------------------------------------------------------------

const SELECTION = /^([a-z][a-z0-9_]{0,39})(?:\.where\(\s*class\s*=\s*([A-Za-z0-9_-]+(?:\s*\|\s*[A-Za-z0-9_-]+)*)\s*\))?$/
export function selection(show) {
  const m = SELECTION.exec(String(show))
  if (!m) return null
  return { part: m[1], where: m[2] ? { class: m[2].split('|').map((x) => x.trim()) } : null }
}
const list = (x) => (Array.isArray(x) ? x : [x])

// A reveal part's order: from the timeline of the one step that plays it. The entry that shows the part whole lands
// it (`land`: its at, over and labels); each `part.where(class=…)` entry is a group, in the timeline's order.
//   → { step, land: { at, over, labels }, groups: [{ classes, at, over, stagger, tile, name, labels }] }
function revealOf(part, steps) {
  let found = null
  for (const [k, st] of Object.entries(steps)) {
    const tl = st.timeline || []
    if (!tl.some((e) => list(e.show).some((x) => selection(x)?.part === part.id))) continue
    if (found) throw new SpecError(`parts (${part.id}): its order is played by the timelines of steps ${found.step} and ${k}; one step's timeline plays a ${part.form}`)
    found = { step: Number(k), land: null, groups: [] }
    for (const e of tl) for (const x of list(e.show)) {
      const sel = selection(x)
      if (sel?.part !== part.id) continue
      const at = e.at ?? 0
      if (!sel.where) found.land = { at, over: e.over ?? 0, labels: e.labels || null }
      else found.groups.push({ classes: sel.where.class, at, over: e.over ?? 1.5, stagger: e.stagger ?? 0, tile: e.tile ?? [0.7, 0.7], name: e.name ?? null, labels: e.labels || null })
    }
  }
  if (!found) return null
  found.land ||= { at: 0, over: 1.8, labels: null }
  return found
}

function timelines(parts, steps) {
  const byId = new Map(parts.map((p, i) => [p.id, { p, i }]))
  for (const p of parts) {
    const form = FORMS[p.form]
    if (!form?.reveal || p.pending) continue
    p.reveal = revealOf(p, steps)
    try { p.layout = form.layout(p.params, p.reveal) } catch (e) { throw new SpecError(`parts (${p.id}), form ${p.form}: ${e.message}`) }
  }
  for (const [k, st] of Object.entries(steps)) {
    for (const [j, e] of (st.timeline || []).entries()) {
      const what = `steps.${k}.timeline[${j}]`
      e.targets = list(e.show).map((x) => {
        const sel = selection(x)
        if (!sel || !byId.has(sel.part)) throw new SpecError(`${what}: no part '${x}'`)
        const { p, i } = byId.get(sel.part)
        if (sel.where && !p.reveal) throw new SpecError(`${what}: '${x}' selects by class, which a ${p.form} part has not (a tower-field has)`)
        return { part: p.id, index: i, where: sel.where }
      })
      // the last of its items is up: a group's last item starts `stagger` × its place after `at`
      e.end = Math.max(...e.targets.map((t) => {
        if (!t.where) return (e.at ?? 0) + (e.over ?? 0)
        const items = parts[t.index].layout.items.filter((x) => t.where.class.includes(x.class))
        return (e.at ?? 0) + Math.max(0, ...items.map((x) => x.delay)) + (e.over ?? 1.5)
      }))
    }
  }
}

// The tier cap: every part's counts as its form asks for them (env.count returning 0, so no grain is drawn and no
// number of the real stream is used), summed: `fixed` for the parts the cap does not scale (thin: false), `capped`
// for the others. Over the budget, every thinned part's count is scaled by k = max(0, budget × 0.95 − fixed) /
// capped, so the tier draws at most 95 % of its budget unless the fixed parts alone pass it. A tier under its budget
// keeps k = 1 and the counts it had without the cap.
// A form's counts must go through env.count (forms/index.js) for the cap to see them. A part's `tiers` (a count
// factor per tier) stands in for the scene's `thin`, and the cap scales it as a thinned part's.
const thinFor = (part, thin, budget) => (Array.isArray(part.tiers) ? part.tiers[tierOf(budget)] : part.thin ? thin : 1)
const capped = (part) => Array.isArray(part.tiers) || part.thin
function envOf(R, part, t, budget, count) {
  const byId = new Map(R.parts.map((p) => [p.id, p]))
  const other = (id) => { const p = byId.get(id); if (!p) throw new SpecError(`no part '${id}'`); return p.params }
  return { thin: t, tier: tierOf(budget), count, place: part.place, scale: part.place.scale, reveal: part.reveal ?? null, part: other }
}
export function capOf(R, budget) {
  const scene = R.scene, thin = thinOf(scene, budget)
  if (scene.thin?.cap === false) return { total: null, fixed: null, capped: null, k: 1 }
  let fixed = 0, scaled = 0
  const dry = seeded(0)
  for (const part of R.parts) {
    const t = thinFor(part, thin, budget), c = capped(part)
    FORMS[part.form]?.(part.params, dry, envOf(R, part, t, budget, (n, factor = 1) => { const x = Math.round(n * t * factor); if (c) scaled += x; else fixed += x; return 0 }))
  }
  const total = fixed + scaled
  return { total, fixed, capped: scaled, k: total > budget && scaled > 0 ? Math.max(0, budget * 0.95 - fixed) / scaled : 1 }
}

// Every part's grains at a budget. `rng: shared`: one stream through the parts in order, then every grain's seed in
// the same order (how a hand-written builder drew them); `rng: part` (the default): a stream per part, its grains
// then its seeds.
// A part's `tiers` (a count factor per tier) stands in for the scene's `thin`; a form that drew its own seeds
// (set.ownSeeds: a migrated builder drew them between its other draws) keeps them. env: { thin, tier, count(n,
// factor), place, scale, part(id) → another part's parameters }.
export function grainsOf(R, { budget = TIER_BUDGETS[0] } = {}) {
  const scene = R.scene, thin = thinOf(scene, budget), shared = scene.rng === 'shared'
  if (R.pending?.length) throw new SpecError(`parts ${R.pending.join(', ')}: their data file is not in`)
  const streamOf = streams(shared ? 'shared' : 'part', R.params.seed)
  const { k } = capOf(R, budget)
  const out = R.parts.map((part) => {
    const form = FORMS[part.form]
    if (!form) throw new SpecError(`parts (${part.id}): no form '${part.form}'`)
    const t = thinFor(part, thin, budget)
    const count = k === 1 || !capped(part) ? (n, factor = 1) => Math.round(n * t * factor) : (n, factor = 1) => Math.round(n * t * factor * k)
    const env = envOf(R, part, t, budget, count)
    const rng = streamOf(part.id)
    let set
    try { set = form(part.params, rng, env) } catch (e) { throw new SpecError(`parts (${part.id}), form ${part.form}: ${e.message}`) }
    if (!shared && !set.ownSeeds) for (let i = 0; i < set.count; i++) set.seed[i] = rng.random()
    return { id: part.id, role: part.role, look: part.look, show: part.show, channels: part.channels, params: part.params, set }
  })
  if (shared) { const rng = streamOf(); for (const { set } of out) if (!set.ownSeeds) for (let i = 0; i < set.count; i++) set.seed[i] = rng.random() }
  return out
}
