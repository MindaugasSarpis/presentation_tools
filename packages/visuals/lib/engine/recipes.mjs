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
//   expandShotRecipes(spec, { dir }?) → { spec, problems }: a shot's (below)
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
    if (r.for === 'shot') { problems.push(`${label}: '${u.use}' is a shot recipe`); return null }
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

// ---- shot recipes ------------------------------------------------------------------------------------------
// A shot's recipes (lib/engine/recipes/shot/<name>.yaml, `for: shot`; docs/visual-engine/lppm-patterns.md), used
// from a shot spec as the scene's are:
//   recipes: [{ use: crossing-slowmo, with: { … } }]        its sections merged into the shot
//   camera.keys | audio.cues | audio.ducks: [ …, { use: <recipe>, with: { … } }, … ]
//                                                         that list's entries put there, its other sections merged
// Lists (camera.keys, audio.cues, audio.ducks) and maps (events, units, audio.inputs) take a recipe's entries in the
// order the shot is written: from `recipes:`, before the shot's own when `recipes:` stands above that section, after
// them when it stands below (a key the shot has already is a problem); a section the shot lacks goes where `recipes:`
// stands. Everything else (warp, look, camera.interp, …) is set once: a recipe may not give what the shot has.
//   expandShotRecipes(spec, { dir }?) → { spec, problems }   deterministic
export const SHOT_RECIPES = new URL('./recipes/shot/', import.meta.url)
const SHOT_LIST = new Set(['camera.keys', 'audio.cues', 'audio.ducks'])
const SHOT_MAP = new Set(['events', 'units', 'audio.inputs'])
const NESTED = new Set(['camera', 'audio'])
const isUse = (x) => x && typeof x === 'object' && !Array.isArray(x) && 'use' in x

export function expandShotRecipes(spec, { dir = SHOT_RECIPES } = {}) {
  const problems = []
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) return { spec, problems }
  const lists = [...SHOT_LIST].map((p) => p.split('.'))
  if (!spec.recipes && !lists.some(([s, k]) => Array.isArray(spec[s]?.[k]) && spec[s][k].some(isUse))) return { spec, problems }

  const fragment = (u, label) => {
    let r
    try { r = loadRecipe(u?.use, dir) } catch (e) { problems.push(`${label}: ${e.message}`); return null }
    if (r.for !== 'shot') { problems.push(`${label}: '${u.use}' is not a shot recipe (for: shot)`); return null }
    const before = problems.length, vars = paramsOf(r, u.with || {}, label, problems)
    if (problems.length > before) return null
    try { return fill(r.fragment, vars, `${label} fragment`) } catch (e) { problems.push(e.message); return null }
  }
  // contributions: { path: 'units' | 'audio.cues' | …, value, label, pre }
  const contribs = []
  const add = (f, label, pre) => {
    for (const [sec, v] of Object.entries(f)) {
      if (NESTED.has(sec) && v && typeof v === 'object' && !Array.isArray(v)) for (const [k, x] of Object.entries(v)) contribs.push({ path: `${sec}.${k}`, value: x, label, pre: pre(sec) })
      else contribs.push({ path: sec, value: v, label, pre: pre(sec) })
    }
  }
  // in place: a `use` in a list puts that list's entries there
  const base = { ...spec }
  for (const [s, k] of lists) {
    const list = spec[s]?.[k]
    if (!Array.isArray(list) || !list.some(isUse)) continue
    const spliced = []
    list.forEach((x, i) => {
      if (!isUse(x)) { spliced.push(x); return }
      const label = `${s}.${k}[${i}] (recipe ${x.use})`
      const f = fragment(x, label)
      if (!f) return
      const own = f[s]?.[k]
      if (own != null && !Array.isArray(own)) { problems.push(`${label}: its ${s}.${k} is not a list`); return }
      spliced.push(...(own || []))
      const rest = { ...f }
      if (rest[s]) { rest[s] = { ...rest[s] }; delete rest[s][k]; if (!Object.keys(rest[s]).length) delete rest[s] }
      add(rest, label, () => false)
    })
    base[s] = { ...base[s], [k]: spliced }
  }
  const keys = Object.keys(spec), at = keys.indexOf('recipes')
  const above = (sec) => at >= 0 && keys.indexOf(sec) > at
  for (const [i, u] of (Array.isArray(spec.recipes) ? spec.recipes : []).entries()) {
    const label = `recipes[${i}] (${u?.use})`
    const f = fragment(u, label)
    if (f) add(f, label, above)
  }

  const merge = (path, own) => {
    const cs = contribs.filter((c) => c.path === path)
    if (!cs.length) return own
    if (SHOT_LIST.has(path)) {
      for (const c of cs) if (!Array.isArray(c.value)) problems.push(`${c.label}: ${path} is not a list`)
      const ok = cs.filter((c) => Array.isArray(c.value)), has = own !== undefined
      return [...ok.filter((c) => has && c.pre).flatMap((c) => c.value), ...(own || []), ...ok.filter((c) => !(has && c.pre)).flatMap((c) => c.value)]
    }
    if (SHOT_MAP.has(path)) {
      const has = own !== undefined, out = {}
      const put = (c) => {
        if (!c.value || typeof c.value !== 'object' || Array.isArray(c.value)) { problems.push(`${c.label}: ${path} is not a map`); return }
        for (const [k, v] of Object.entries(c.value)) {
          if (k in out || (own && k in own)) problems.push(`${c.label}: ${path}.${k} is in the shot already`)
          else out[k] = v
        }
      }
      cs.filter((c) => has && c.pre).forEach(put)
      Object.assign(out, own || {})
      cs.filter((c) => !(has && c.pre)).forEach(put)
      return out
    }
    let v = own
    for (const c of cs) { if (v !== undefined) problems.push(`${c.label}: ${path} is in the shot already`); else v = c.value }
    return v
  }
  const section = (sec) => {
    if (!NESTED.has(sec)) return merge(sec, base[sec])
    const own = base[sec] || {}, out = {}
    const subs = [...Object.keys(own), ...contribs.filter((c) => c.path.startsWith(`${sec}.`)).map((c) => c.path.slice(sec.length + 1))]
    for (const k of new Set(subs)) { const v = merge(`${sec}.${k}`, own[k]); if (v !== undefined) out[k] = v }
    return out
  }
  const fresh = [...new Set(contribs.map((c) => c.path.split('.')[0]))].filter((s) => !(s in base))
  const out = {}
  for (const k of keys) {
    if (k === 'recipes') { for (const s of fresh) out[s] = section(s); continue }
    out[k] = section(k)
  }
  if (at < 0) for (const s of fresh) out[s] = section(s)
  return { spec: out, problems }
}
