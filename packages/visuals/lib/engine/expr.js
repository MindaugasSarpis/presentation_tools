// A spec's values: numbers, strings, arrays and objects, where three kinds of value are worked out (pure JS; the
// compiler in Node and the stage in the browser evaluate the same spec the same way):
//
//   '$name', '$name.key', '-$name'    a param (the object's field, or its default), a `let`, or `$pi`; '-' negates
//   'map.rings.0.c', '-map.km'        a path into an input (its first segment names one of the spec's inputs)
//   { add: [a, b, …] } { sub: [a, b] } { mul: [a, b, …] } { div: [a, b] } { neg: a } { min: […] } { max: […] }
//   { polar: [r, deg] }               → [r·cos(deg·π/180), r·sin(deg·π/180)]
//   { circle: [[cx, cy], r, rad] }    → [cx + r·cos(rad), cy + r·sin(rad)]
//   { or: [a, b, …] }                 the first that is not null or undefined
//   { recipe: <name>, … }             a geometry recipe (recipes/geometry.js: polar, helix, along, entry, racetrack,
//                                     shift, join, affine, extreme, orbit), its arguments worked out first: points or a path
//
// The arithmetic runs left to right in doubles, in the order written: `{ mul: [-$lhcDepth, $depth] }` is
// (−lhcDepth)·depth, as a builder that wrote `-(o.lhcDepth) * D` computed it, so a migrated spec draws its grains
// bit for bit. Any other string is itself; an object with one key that is not an operation is an object.
import { GEOMETRY } from './recipes/geometry.js'

export const OPS = ['add', 'sub', 'mul', 'div', 'neg', 'min', 'max', 'polar', 'circle', 'or']
const REF = /^(-?)\$([A-Za-z_][A-Za-z0-9_]*)((?:\.[A-Za-z0-9_]+)*)$/
const PATH = /^(-?)([a-z][a-z0-9_]*)((?:\.[A-Za-z0-9_-]+)+)$/

export class SpecError extends Error {}

const dig = (v, keys, what) => {
  for (const k of keys) {
    if (v == null || typeof v !== 'object') throw new SpecError(`${what}: no '${k}'`)
    v = v[k]
  }
  return v
}
const negate = (v, what) => { if (typeof v !== 'number') throw new SpecError(`${what}: '-' before something that is not a number`); return -v }
const num = (v, what) => { if (typeof v !== 'number' || !Number.isFinite(v)) throw new SpecError(`${what}: ${JSON.stringify(v)} is not a number`); return v }
const vec2 = (v, what) => { if (!Array.isArray(v) || v.length !== 2) throw new SpecError(`${what}: ${JSON.stringify(v)} is not [x, y]`); return [num(v[0], what), num(v[1], what)] }

// ctx: { vars: { name: value } (params, lets, pi), inputs: { name: data } }; what: where the value is, for errors.
export function evaluate(v, ctx, what = 'value') {
  if (typeof v === 'string') {
    let m = REF.exec(v)
    if (m) {
      if (!(m[2] in ctx.vars)) throw new SpecError(`${what}: no param or let '$${m[2]}'`)
      const keys = m[3] ? m[3].slice(1).split('.') : []
      const got = keys.length ? (ctx.vars[m[2]] == null ? undefined : dig(ctx.vars[m[2]], keys, `${what} ($${m[2]}${m[3]})`)) : ctx.vars[m[2]]
      return m[1] ? negate(got, what) : got
    }
    m = PATH.exec(v)
    if (m && ctx.inputs && m[2] in ctx.inputs) {
      const got = dig(ctx.inputs[m[2]], m[3].slice(1).split('.'), `${what} (${v})`)
      if (got === undefined) throw new SpecError(`${what}: the input path ${v} leads nowhere`)
      return m[1] ? negate(got, what) : got
    }
    return v
  }
  if (Array.isArray(v)) return v.map((x, i) => evaluate(x, ctx, `${what}[${i}]`))
  if (v && typeof v === 'object') {
    const keys = Object.keys(v)
    if (keys.length === 1 && OPS.includes(keys[0])) return op(keys[0], v[keys[0]], ctx, what)
    if (typeof v.recipe === 'string' && Object.hasOwn(GEOMETRY, v.recipe)) {
      const args = {}
      for (const k of keys) if (k !== 'recipe') args[k] = evaluate(v[k], ctx, `${what}.${k}`)
      try { return GEOMETRY[v.recipe](args) } catch (e) { throw new SpecError(`${what} (recipe ${v.recipe}): ${e.message}`) }
    }
    const out = {}
    for (const k of keys) out[k] = evaluate(v[k], ctx, `${what}.${k}`)
    return out
  }
  return v
}

function op(name, arg, ctx, what) {
  const w = `${what} (${name})`
  if (name === 'or') {
    for (const [i, a] of (Array.isArray(arg) ? arg : [arg]).entries()) { const x = evaluate(a, ctx, `${w}[${i}]`); if (x != null) return x }
    return undefined
  }
  if (name === 'neg') return -num(evaluate(arg, ctx, w), w)
  const a = Array.isArray(arg) ? arg.map((x, i) => evaluate(x, ctx, `${w}[${i}]`)) : null
  if (!a) throw new SpecError(`${w}: takes a list`)
  switch (name) {
    case 'add': { let s = num(a[0], w); for (let i = 1; i < a.length; i++) s = s + num(a[i], w); return s }
    case 'mul': { let s = num(a[0], w); for (let i = 1; i < a.length; i++) s = s * num(a[i], w); return s }
    case 'sub': return num(a[0], w) - num(a[1], w)
    case 'div': return num(a[0], w) / num(a[1], w)
    case 'min': return Math.min(...a.map((x) => num(x, w)))
    case 'max': return Math.max(...a.map((x) => num(x, w)))
    case 'polar': { const r = num(a[0], w), d = (num(a[1], w) * Math.PI) / 180; return [r * Math.cos(d), r * Math.sin(d)] }
    case 'circle': { const c = vec2(a[0], w), r = num(a[1], w), t = num(a[2], w); return [c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)] }
  }
  throw new SpecError(`${w}: no such operation`)
}
