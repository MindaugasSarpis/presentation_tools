// A page may use only what its own topic, or a topic it needs (directly or through others), defines.
import { closure } from './map.mjs'
import { isEmbed, labels, topicOf, visit } from './site.mjs'
import { tokens } from './tex.mjs'

/**
 * A use is a reference to a label, a {term}, or a macro of the notation registry. A link to a page as a whole is no
 * use: it may point forward ("see also"). Something of another page that is shown on this one is a use.
 */
export function checkDeps({ map, site, notation = [], terms = [] }) {
  const errors = [], warnings = [], L = labels(site), symbol = new Map(notation.map((s) => [s.macro, s]))
  const termTopic = new Map(), word = (s) => String(s).toLowerCase(), byLabel = new Map(Object.entries(L).map(([k, l]) => [word(k), l])), byUrl = new Map(site.map((p) => [p.url, p.topic]))
  const used = new Map() // topic -> topics it refers to
  if (!site.some((p) => p.topic)) errors.push('no page belongs to a topic (a page of topic G1 is in the folder G1)')
  for (const p of site) {
    if (!p.topic && p.location.split('/').filter(Boolean).length > 1) warnings.push(`${p.location}: not checked, its first folder is no topic`)
    visit(p, (n) => { if (n.type === 'definitionTerm' && p.topic) termTopic.set(n.identifier, p.topic) })
  }
  const termOf = new Map(terms.flatMap((t) => [t.term, ...(t.other_names ?? [])].map((n) => [word(n), t.topic])))

  for (const p of site) {
    if (!p.topic) continue
    if (!map.topics.has(p.topic)) { errors.push(`${p.location}: ${p.topic} is not in the map`); continue }
    const allowed = closure(map, [p.topic]).add(p.topic), said = new Set()
    const use = (topic, what, where) => {
      if (!topic) return
      if (!used.has(p.topic)) used.set(p.topic, new Set())
      used.get(p.topic).add(topic)
      const text = `${where}: ${what} is of topic ${topic}, which ${p.topic} does not need`
      if (!allowed.has(topic) && !said.has(text)) { said.add(text); errors.push(text) }
    }
    const name = (label) => { const l = byLabel.get(word(label)); return `${l?.kind === 'equation' ? `equation (${l.number})` : l?.number ? `${l.kind} ${l.number}` : 'section'} "${label}"` }
    visit(p, (n, where) => {
      if (isEmbed(n)) { use(topicOf(n.source.location), `${name(n.source.label ?? '')}, shown here,`, where); return false }
      if (n.type === 'crossReference' || (n.type === 'link' && n.internal && n.label)) {
        if (n.type === 'crossReference' && !n.remote) return // to this page itself
        if (n.kind === 'definitionTerm' || /^term-/.test(n.identifier ?? '')) return use(termTopic.get(n.identifier) ?? termOf.get(word(n.label)), `term "${n.label}"`, where)
        const label = n.label ?? n.identifier
        use(byUrl.get((n.url ?? '').split('#')[0]) ?? byLabel.get(word(label))?.topic, name(label), where)
      } else if (n.type === 'math' || n.type === 'inlineMath')
        for (const t of new Set(tokens(n.value))) if (symbol.has(t)) use(symbol.get(t).topic, `symbol ${t}`, where)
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
