// A compiled scene (scene.json) worked out for one object: its params, lets, frame, parts, anchors and step
// states, then its grains. Pure JS (no three.js, no Node): the stage target and the compiler both call it, so the
// grains a deck draws are the grains the lock file pins.
//
//   resolve(scene, object?) → R     the object's fields over the spec's params (withDefaults, then sane), the lets,
//                                    every part's parameters, the anchors in the object's frame, the step states
//   thinOf(scene, budget) → factor  count × min(1, budget / thin.ref) ^ thin.power
//   capOf(R, budget) → { total, k }  the tier cap (`thin.cap`, default on): the grains the thinned counts would
//                                    give, and k = budget × 0.95 / total where that is over the budget (else 1)
//   grainsOf(R, { budget }) → [{ id, role, look, set: GrainSet }]   every part's grains, in the spec's order
//   selection(show) → { part, where: { class: [..] } | null }       a timeline entry's `part` or `part.where(class=a|b)`
//
// R also holds `looks` (the spec's `looks:` worked out: a look's own numbers) and, for a part whose form comes up by a
// timeline's order (form.reveal: tower-field), `reveal` (revealOf below) and `layout` (the form's places and turns);
// such a form's anchors (form.anchors) join the spec's. A step's timeline entries are worked out with their
// `targets` ([{ part, index, where }]) and `end` (s after the arrival: the last of their items is up).
//
// The object's frame: x east, y up, z south (north is −z), as the stage's worlds have it. A `frame` maps an input's
// 2D coordinates into it: { east: x | -x | z | -z, north: …, scale } (default: east x, north −z, scale 1).
import { evaluate, SpecError } from './expr.js'
import { streams, seeded } from './rng.mjs'
import { FORMS } from './forms/index.js'
import { withDefaults, sane } from '../defaults.js'

// the grains a builder may draw at each tier (packages/stage/README.md, "Custom builders": ctx.budget): the stage's
// FORM_BUDGET (stage/budget.js), which the compiler reads itself; this copy is the browser's default when a ctx has none
export const TIER_BUDGETS = [300000, 160000, 60000, 30000]
// the keys of a part that are the engine's, not the form's
export const PART_KEYS = ['id', 'role', 'form', 'look', 'show', 'thin', 'frame', 'note']

export function thinOf(scene, budget) {
  const ref = scene.thin?.ref ?? 300000, power = scene.thin?.power ?? 1
  return Math.min(1, (budget || ref) / ref) ** power
}

// The object's fields a talk may set: the spec's params, its seed, and nothing else (`pos` and `name` are the
// stage's). A slip in a deck (a string for a number, a short array) takes the default (lib/defaults.js sane()).
export function paramsOf(scene, object = {}) {
  const defaults = { ...(scene.params || {}), seed: scene.seed }
  const o = withDefaults(defaults, object)
  const out = {}
  for (const k of Object.keys(defaults)) out[k] = sane(o[k], defaults[k])
  return out
}

function placer(f = {}) {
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

export function resolve(scene, object = {}) {
  const params = paramsOf(scene, object)
  const inputs = Object.fromEntries(Object.entries(scene.inputs || {}).map(([k, i]) => [k, i.data]))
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
  const parts = (scene.parts || []).map((part, i) => {
    const what = `parts[${i}] (${part.id})`
    const place = frameOf(part.frame, what)
    if (!place) throw new SpecError(`${what}: name its frame (${names.join(', ')})`)
    const p = {}
    for (const [k, v] of Object.entries(part)) if (!PART_KEYS.includes(k)) p[k] = evaluate(v, ctx, `${what}.${k}`)
    if (p.motion?.orbit && !place.planar) throw new SpecError(`${what}: an orbit needs a frame with east: x, north: -z`)
    return { id: part.id, role: part.role, form: part.form, look: part.look || 'grains', show: part.show ?? null, thin: part.thin !== false, place, params: p }
  })
  const anchors = {}
  for (const [k, a] of Object.entries(scene.anchors || {})) {
    const what = `anchors.${k}`
    if (a.at != null) { anchors[k] = evaluate(a.at, ctx, what); continue }
    const place = frameOf(a.frame, what)
    if (!place) throw new SpecError(`${what}: name its frame (${names.join(', ')})`)
    const [u, v] = evaluate(a.map, ctx, `${what}.map`)
    anchors[k] = place(u, v, a.y == null ? 0 : evaluate(a.y, ctx, `${what}.y`))
  }
  const steps = {}
  for (const [k, s] of Object.entries(scene.steps || {})) steps[k] = evaluate(s, ctx, `steps.${k}`)
  timelines(parts, steps)
  // a form's own anchors (a tower-field's tiles and rows), after the spec's
  for (const p of parts) {
    const form = FORMS[p.form]
    if (!form?.anchors) continue
    for (const [k, at] of Object.entries(form.anchors(p.params, p.reveal))) {
      if (k in anchors) throw new SpecError(`parts (${p.id}): its anchor '${k}' is also an anchor of the spec`)
      anchors[k] = at
    }
  }
  const looks = evaluate(scene.looks || {}, ctx, 'looks')
  return { scene, params, vars, parts, anchors, steps, looks, name: scene.name, type: scene.type }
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
    if (!form?.reveal) continue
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
// number of the real stream is used), summed; over the budget, every thinned part's count is scaled by
// k = budget × 0.95 / total. A tier under its budget keeps k = 1 and the counts it had without the cap.
// A form's counts must go through env.count (forms/index.js) for the cap to see them.
export function capOf(R, budget) {
  const scene = R.scene, thin = thinOf(scene, budget)
  if (scene.thin?.cap === false) return { total: null, k: 1 }
  let total = 0
  const dry = seeded(0)
  for (const part of R.parts) {
    const t = part.thin ? thin : 1
    FORMS[part.form]?.(part.params, dry, { thin: t, count: (n, factor = 1) => { total += Math.round(n * t * factor); return 0 }, place: part.place, scale: part.place.scale, reveal: part.reveal ?? null })
  }
  return { total, k: total > budget ? budget * 0.95 / total : 1 }
}

// Every part's grains at a budget. `rng: shared`: one stream through the parts in order, then every grain's seed in
// the same order (how a hand-written builder drew them); `rng: part` (the default): a stream per part, its grains
// then its seeds.
export function grainsOf(R, { budget = TIER_BUDGETS[0] } = {}) {
  const scene = R.scene, thin = thinOf(scene, budget), shared = scene.rng === 'shared'
  const streamOf = streams(shared ? 'shared' : 'part', R.params.seed)
  const { k } = capOf(R, budget)
  const out = R.parts.map((part) => {
    const form = FORMS[part.form]
    if (!form) throw new SpecError(`parts (${part.id}): no form '${part.form}'`)
    const t = part.thin ? thin : 1
    const count = k === 1 || !part.thin ? (n, factor = 1) => Math.round(n * t * factor) : (n, factor = 1) => Math.round(n * t * factor * k)
    const env = { thin: t, count, place: part.place, scale: part.place.scale, reveal: part.reveal ?? null }
    const rng = streamOf(part.id)
    let set
    try { set = form(part.params, rng, env) } catch (e) { throw new SpecError(`parts (${part.id}), form ${part.form}: ${e.message}`) }
    if (!shared) for (let i = 0; i < set.count; i++) set.seed[i] = rng.random()
    return { id: part.id, role: part.role, look: part.look, show: part.show, set }
  })
  if (shared) { const rng = streamOf(); for (const { set } of out) for (let i = 0; i < set.count; i++) set.seed[i] = rng.random() }
  return out
}
