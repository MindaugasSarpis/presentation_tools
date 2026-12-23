// The topic map: which topics there are, what each one needs, and routes through them.
import { Unreadable, readYaml } from './read.mjs'

const FIELDS = ['title', 'level', 'hours', 'kind']

/** Read a map file. `topics` is a Map in the order of the file; `twice` lists ids that occur again. */
export function loadMap(file) {
  const data = readYaml(file) ?? {}
  if (!Array.isArray(data.topics)) throw new Unreadable(`${file}: no list "topics"`)
  const topics = new Map(), twice = []
  for (const t of data.topics) {
    if (topics.has(t.id)) twice.push(t.id)
    else topics.set(t.id, { ...t, needs: t.needs ?? [] })
  }
  return { file, tracks: data.tracks ?? {}, topics, twice, routes: data.routes ?? {} }
}

/** Everything the given topics need, directly or through others; the topics themselves only if one needs another. */
export function closure(map, ids) {
  const seen = new Set(), todo = ids.flatMap((id) => map.topics.get(id)?.needs ?? [])
  while (todo.length) {
    const id = todo.pop()
    if (seen.has(id)) continue
    seen.add(id)
    todo.push(...(map.topics.get(id)?.needs ?? []))
  }
  return seen
}

/** Groups of topics that need each other in a circle, each as a path that ends where it starts. */
function cycles(map) {
  const found = [], done = new Set()
  for (const start of map.topics.keys()) {
    if (done.has(start) || !closure(map, [start]).has(start)) continue
    // the shortest way from the topic back to itself
    const from = new Map(), queue = [start]
    search: while (queue.length) {
      const id = queue.shift()
      for (const n of map.topics.get(id)?.needs ?? []) {
        if (n === start) {
          const path = [start]
          for (let k = id; k !== start; k = from.get(k)) path.unshift(k)
          found.push([start, ...path])
          break search
        }
        if (!from.has(n)) { from.set(n, id); queue.push(n) }
      }
    }
    // all topics of this group are reported with it
    for (const id of map.topics.keys()) if (id === start || (closure(map, [start]).has(id) && closure(map, [id]).has(start))) done.add(id)
  }
  return found
}

function longestChain(map) {
  const depth = new Map()
  const of = (id) => {
    if (!depth.has(id)) depth.set(id, 1 + Math.max(0, ...map.topics.get(id).needs.filter((n) => map.topics.has(n)).map(of)))
    return depth.get(id)
  }
  return Math.max(0, ...[...map.topics.keys()].map(of))
}

/** @param {{sources?: string[]}} [opt] files with `resources: {<topic>: [...]}`; given, each topic must have one */
export function checkMap(map, { sources } = {}) {
  const errors = map.twice.map((id) => `${id} is there twice`), warnings = []
  for (const [id, t] of map.topics) {
    for (const f of FIELDS) if (t[f] === undefined || t[f] === null || t[f] === '') errors.push(`${id}: no ${f}`)
    if (t.hours !== undefined && t.hours !== null && !(typeof t.hours === 'number' && t.hours >= 0)) errors.push(`${id}: hours is "${t.hours}", not a number`)
    const track = String(id).replace(/\d+$/, '')
    if (!(track in map.tracks)) errors.push(`${id}: no track "${track}"`)
    for (const n of t.needs) if (!map.topics.has(n)) errors.push(`${id} needs ${n}, which is not in the map`)
  }
  const loops = cycles(map)
  errors.push(...loops.map((c) => `cycle: ${c.join(' needs ')}`))
  if (!loops.length)
    for (const [id, t] of map.topics)
      for (const n of t.needs) if (closure(map, t.needs.filter((m) => m !== n)).has(n)) warnings.push(`${id} needs ${n}, which its other needs already bring`)
  if (sources) {
    const has = new Set()
    for (const f of sources) for (const [id, list] of Object.entries(readYaml(f)?.resources ?? {})) if (list?.length) has.add(id)
    for (const id of map.topics.keys()) if (!has.has(id)) errors.push(`${id} has no source`)
    // other keys ("across-G") are lists for a whole track
    for (const id of has) if (/^[A-Z]+\d+$/.test(id) && !map.topics.has(id)) errors.push(`${id} has sources but is not in the map`)
  }
  const all = [...map.topics.values()]
  const totals = { topics: all.length, needs: all.reduce((s, t) => s + t.needs.length, 0), hours: all.reduce((s, t) => s + (Number(t.hours) || 0), 0), chain: loops.length ? null : longestChain(map) }
  return { errors, warnings, totals }
}

/** "G1-3 N2" -> [G1, G2, G3, N2] */
export function expand(map, text = '') {
  const ids = String(text).split(/[\s,]+/).filter(Boolean).flatMap((part) => {
    const m = /^([A-Z]+)(\d+)[-–]\1?(\d+)$/.exec(part)
    if (!m) return [part]
    if (+m[3] < +m[2]) throw new Error(`"${part}" runs backwards`)
    return Array.from({ length: m[3] - m[2] + 1 }, (_, i) => m[1] + (+m[2] + i))
  })
  for (const id of ids) if (!map.topics.has(id)) throw new Error(`topic ${id} is not in the map`)
  return [...new Set(ids)]
}

/** A named route of the map, or { topics, assumes } given directly. What is assumed brings its own needs. */
export function route(map, spec) {
  if (typeof spec === 'string') {
    if (!(spec in map.routes)) throw new Error(`no route "${spec}"; there are: ${Object.keys(map.routes).join(', ') || 'none'}`)
    spec = map.routes[spec]
  }
  const topics = expand(map, spec.topics), base = expand(map, spec.assumes), assumed = new Set([...base, ...closure(map, base)])
  const order = [...map.topics.keys()], missing = new Set([...closure(map, topics)].filter((n) => !assumed.has(n) && !topics.includes(n)))
  return { topics, hours: topics.reduce((s, id) => s + (Number(map.topics.get(id).hours) || 0), 0), missing: [...order.filter((id) => missing.has(id)), ...[...missing].filter((id) => !map.topics.has(id))], already: topics.filter((id) => assumed.has(id)) }
}

export function graph(map, form = 'mermaid') {
  const edges = [...map.topics].flatMap(([id, t]) => t.needs.map((n) => [n, id]))
  if (form === 'json') return JSON.stringify({ nodes: [...map.topics.values()].map(({ id, title, level, hours, kind }) => ({ id, title, level, hours, kind })), edges }, null, 1)
  if (form !== 'mermaid') throw new Error(`no graph form "${form}"; there are: mermaid, json`)
  const text = (s) => String(s).replace(/"/g, '#quot;')
  return ['graph LR', ...[...map.topics.values()].map((t) => `  ${t.id}["${t.id} ${text(t.title)}"]`), ...edges.map(([a, b]) => `  ${a} --> ${b}`)].join('\n') + '\n'
}
