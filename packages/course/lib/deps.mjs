// A page may use only what its own topic, or a topic it needs (directly or through others), defines.
import { closure } from './map.mjs'
import { isRef, labels, visit } from './site.mjs'
import { tokens } from './tex.mjs'

/**
 * A use is a reference to a label, a {term}, or a macro of the notation registry. A link to a page as a whole is no
 * use: it may point forward ("see also").
 */
export function checkDeps({ map, site, notation = [], terms = [] }) {
  const errors = [], warnings = [], L = labels(site), symbol = new Map(notation.map((s) => [s.macro, s]))
  const byId = new Map(), termTopic = new Map(), word = (s) => String(s).toLowerCase()
  const used = new Map() // topic -> topics it refers to
  for (const p of site) visit(p, (n) => {
    if (isRef(n) || !p.topic) return
    if (n.type === 'definitionTerm') termTopic.set(n.identifier, p.topic)
    else for (const id of [n.identifier, n.html_id]) if (id && n.label) byId.set(id, { topic: p.topic, label: n.label })
  })
  const termOf = new Map(terms.flatMap((t) => [t.term, ...(t.other_names ?? [])].map((n) => [word(n), t.topic])))

  for (const p of site) {
    if (!p.topic) continue
    if (!map.topics.has(p.topic)) { errors.push(`${p.location}: ${p.topic} is not in the map`); continue }
    const allowed = closure(map, [p.topic]).add(p.topic), said = new Set()
    const use = (topic, what, line) => {
      if (!topic) return
      if (!used.has(p.topic)) used.set(p.topic, new Set())
      used.get(p.topic).add(topic)
      const text = `${p.location}:${line}: ${what} is of topic ${topic}, which ${p.topic} does not need`
      if (!allowed.has(topic) && !said.has(text)) { said.add(text); errors.push(text) }
    }
    visit(p, (n, line) => {
      if (n.type === 'crossReference' || (n.type === 'link' && n.internal && n.label)) {
        if (n.kind === 'definitionTerm' || /^term-/.test(n.identifier ?? '')) return use(termTopic.get(n.identifier) ?? termOf.get(word(n.label)), `term "${n.label}"`, line)
        const l = L[n.label], d = byId.get(n.identifier) ?? byId.get(n.html_id) ?? byId.get(word(n.label ?? ''))
        const name = l?.kind === 'equation' ? `equation (${l.number})` : l?.number ? `${l.kind} ${l.number}` : 'section'
        use(l?.topic ?? d?.topic, `${name} "${n.label ?? n.identifier}"`, line)
      } else if (n.type === 'math' || n.type === 'inlineMath')
        for (const t of new Set(tokens(n.value))) if (symbol.has(t)) use(symbol.get(t).topic, `symbol ${t}`, line)
    })
  }

  const written = new Set(site.map((p) => p.topic))
  for (const [id, t] of map.topics) {
    if (!written.has(id)) continue
    // a need counts as used when something of it, or of what it brings, is used
    for (const n of t.needs) if (![...(used.get(id) ?? [])].some((u) => u === n || closure(map, [n]).has(u))) warnings.push(`${id} needs ${n}, but no page of ${id} refers to it`)
  }
  return { errors, warnings }
}
