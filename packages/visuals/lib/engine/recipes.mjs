// Recipes (design §3.8): a fragment of scene spec with declared params, lib/engine/recipes/<name>.yaml (checked
// against recipe.schema.json), used from a spec as
//   recipes: [{ use: clip-handoff, with: { … } }]          its sections merged into the spec, its parts appended
//   parts: [ …, { use: <recipe>, with: { … } }, … ]        its parts put there, its other sections merged
// The compiler expands them before it checks the spec (compile.mjs), so the schema and the checks judge the result;
// a problem in what a recipe added names the recipe. Node only.
//
// In a fragment, a string '%name' or '%name.key' is the param's value (any type); '%{name}' inside a string is its
// text; { '%each': list, as: x, do: template } maps a list (with '%x' and '%i', the index; an element of a list, it is
// spliced into that list); { '%add' | '%mul':
// [a, b, …] } is worked out at expansion. A value that comes out undefined (an optional param not given) leaves its
// key out; '%{name}' of one that is not given (undefined or null) is an error, not the text "undefined". `$` references stay as they are: the scene resolves them for each object.
//
//   loadRecipe(name, dir?) → { recipe, description, params, fragment }        dir: a folder URL (default recipes/)
//   expandRecipes(spec, { dir }?) → { spec, origins: [{ prefix, label }], problems }   deterministic
import { readFileSync, existsSync } from 'node:fs'
import { parse } from 'yaml'
import Ajv2020 from 'ajv/dist/2020.js'

export const RECIPES = new URL('./recipes/', import.meta.url)
const SECTIONS = ['parts', 'presets', 'steps', 'anchors', 'let', 'labels']
const ajv = new Ajv2020({ allErrors: true, strict: false })
const checkRecipe = ajv.compile(JSON.parse(readFileSync(new URL('./recipe.schema.json', import.meta.url), 'utf8')))
const cache = new Map()

export function loadRecipe(name, dir = RECIPES) {
  const file = new URL(`${name}.yaml`, dir)
  if (cache.has(file.href)) return cache.get(file.href)
  if (!/^[a-z][a-z0-9-]*$/.test(name) || !existsSync(file)) throw new Error(`no recipe '${name}' (lib/engine/recipes/${name}.yaml)`)
  const r = parse(readFileSync(file, 'utf8'))
  if (!checkRecipe(r)) throw new Error(`recipe ${name}: ${checkRecipe.errors.map((e) => `${e.instancePath || '/'} ${e.message}`).join('; ')}`)
  if (r.recipe !== name) throw new Error(`recipe ${name}: its file says recipe '${r.recipe}'`)
  r.check = Object.fromEntries(Object.entries(r.params).filter(([, p]) => p.schema).map(([k, p]) => [k, ajv.compile(p.schema)]))
  cache.set(file.href, r)
  return r
}

const VAR = /^%([a-zA-Z_][a-zA-Z0-9_]*)((?:\.[A-Za-z0-9_-]+)*)$/
const TEXT = /%\{([a-zA-Z_][a-zA-Z0-9_]*)((?:\.[A-Za-z0-9_-]+)*)\}/g
const get = (vars, name, path, where) => {
  if (!(name in vars)) throw new Error(`${where}: the fragment names no param '%${name}'`)
  let v = vars[name]
  for (const k of path ? path.slice(1).split('.') : []) v = v == null ? undefined : v[k]
  return v
}
const num = (x, where) => { if (typeof x !== 'number') throw new Error(`${where}: ${JSON.stringify(x)} is not a number`); return x }

export function fill(t, vars, where = 'fragment') {
  if (typeof t === 'string') {
    const m = VAR.exec(t)
    if (m) { const v = get(vars, m[1], m[2], where); return v && typeof v === 'object' ? structuredClone(v) : v }
    return t.replace(TEXT, (_, n, p) => {
      const v = get(vars, n, p, where)
      if (v == null) throw new Error(`${where}: '%{${n}${p}}' has no value (an optional param not given): the text would say "${v}"`)
      return String(v)
    })
  }
  // a '%each' that is an element of a list is spliced into it (a fixed entry, then one per item)
  if (Array.isArray(t)) return t.flatMap((x, i) => { const v = fill(x, vars, `${where}[${i}]`); return x && typeof x === 'object' && !Array.isArray(x) && '%each' in x ? v : [v] }).filter((x) => x !== undefined)
  if (t && typeof t === 'object') {
    if ('%each' in t) {
      const list = fill(t['%each'], vars, where)
      if (!Array.isArray(list)) throw new Error(`${where}: %each over something that is not a list`)
      return list.map((x, i) => fill(t.do, { ...vars, [t.as]: x, i }, `${where}[${i}]`))
    }
    if ('%add' in t) return fill(t['%add'], vars, where).reduce((s, x) => s + num(x, where), 0)
    if ('%mul' in t) return fill(t['%mul'], vars, where).reduce((s, x) => s * num(x, where), 1)
    const out = {}
    for (const [k, v] of Object.entries(t)) { const x = fill(v, vars, `${where}.${k}`); if (x !== undefined) out[fill(k, vars, where)] = x }
    return out
  }
  return t
}

// The params a use gives, checked against the recipe's declarations, with the defaults.
function paramsOf(r, given, label, problems) {
  const vars = {}
  for (const k of Object.keys(given)) if (!(k in r.params)) problems.push(`${label}: no param '${k}' (it takes ${Object.keys(r.params).join(', ')})`)
  for (const [k, p] of Object.entries(r.params)) {
    if (k in given) {
      if (r.check[k] && !r.check[k](given[k])) problems.push(`${label}.with.${k}: ${r.check[k].errors.map((e) => `${e.instancePath ? e.instancePath.slice(1).replace(/\//g, '.') + ' ' : ''}${e.message}`).join('; ')} (${p.description})`)
      vars[k] = given[k]
    } else if (p.required) problems.push(`${label}: missing param '${k}' (${p.description})`)
    else if ('default' in p) vars[k] = structuredClone(p.default)
    else vars[k] = undefined
  }
  return vars
}

export function expandRecipes(spec, { dir = RECIPES } = {}) {
  const problems = [], origins = []
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) return { spec, origins, problems }
  const hasParts = Array.isArray(spec.parts)
  if (!spec.recipes && !(hasParts && spec.parts.some((p) => p && typeof p === 'object' && 'use' in p))) return { spec, origins, problems }
  const added = {}   // section → entries a recipe adds, in order: [{ key, value, label }]
  const parts = []
  const use = (u, label) => {
    let r
    try { r = loadRecipe(u?.use, dir) } catch (e) { problems.push(`${label}: ${e.message}`); return null }
    const before = problems.length, vars = paramsOf(r, u.with || {}, label, problems)
    if (problems.length > before) return null
    let f
    try { f = fill(r.fragment, vars, `${label} fragment`) } catch (e) { problems.push(e.message); return null }
    for (const s of SECTIONS) if (s !== 'parts' && f[s] != null) for (const [key, value] of Array.isArray(f[s]) ? f[s].map((v, i) => [i, v]) : Object.entries(f[s])) (added[s] ||= []).push({ key, value, label })
    return f.parts || []
  }
  for (const [i, p] of (hasParts ? spec.parts : []).entries()) {
    if (p && typeof p === 'object' && 'use' in p) {
      const label = `parts[${i}] (recipe ${p.use})`
      for (const q of use(p, label) || []) { origins.push({ prefix: `parts[${parts.length}]`, id: q?.id, label }); parts.push(q) }
    } else parts.push(p)
  }
  const tail = []
  for (const [i, u] of (Array.isArray(spec.recipes) ? spec.recipes : []).entries()) {
    const label = `recipes[${i}] (${u?.use})`
    for (const q of use(u, label) || []) tail.push([q, label])
  }
  for (const [q, label] of tail) { origins.push({ prefix: `parts[${parts.length}]`, id: q?.id, label }); parts.push(q) }

  // the spec's keys in order; a section the spec lacks goes where `recipes` stood (or after parts)
  const merge = (s, base) => {
    const isList = s === 'labels', out = isList ? [...(base || [])] : { ...(base || {}) }
    for (const { key, value, label } of added[s] || []) {
      if (isList) { origins.push({ prefix: `${s}[${out.length}]`, label }); out.push(value); continue }
      if (key in out) { problems.push(`${label}: ${s}.${key} is in the spec already`); continue }
      origins.push({ prefix: `${s}.${key}`, label }); out[key] = value
    }
    return out
  }
  const out = {}
  const fresh = SECTIONS.filter((s) => s !== 'parts' && added[s] && !(s in spec))
  for (const [k, v] of Object.entries(spec)) {
    if (k === 'recipes') { for (const s of fresh) out[s] = merge(s); continue }
    out[k] = k === 'parts' ? parts : added[k] ? merge(k, v) : v
    if (k === 'parts' && !('recipes' in spec)) for (const s of fresh) out[s] = merge(s)
  }
  return { spec: out, origins, problems }
}

// a problem in what a recipe added, with the recipe's name
export function nameRecipe(problem, origins) {
  for (const o of origins) {
    if (problem.startsWith(o.prefix) && /^[.:[ ]/.test(problem.slice(o.prefix.length))) return `${problem} [from ${o.label}]`
    if (o.id && problem.startsWith(`parts (${o.id})`)) return `${problem} [from ${o.label}]`
  }
  return problem
}
