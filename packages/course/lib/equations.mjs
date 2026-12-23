// The numbers of equations, figures and tables: the same on the web, in the PDF and on the slides.
const NUMBERED = /^(eq|fig|tab)-/i
const own = (labels, topic) => Object.entries(labels).filter(([k, l]) => NUMBERED.test(k) && l.number && l.topic?.toUpperCase() === topic.toUpperCase())

/** Each number starts with the code of its page's topic, and no two things of one kind share a number. */
export function checkNumbers(labels) {
  const errors = [], seen = new Map()
  if (!Object.values(labels).some((l) => l.topic)) errors.push('no label belongs to a topic (a page of topic G1 is in the folder G1)')
  for (const [k, l] of Object.entries(labels)) {
    if (!l.number || !l.topic || !['equation', 'figure', 'table'].includes(l.kind)) continue
    if (!l.number.startsWith(l.topic + '.')) errors.push(`${k} has the number ${l.number} on a page of ${l.topic}`)
    const id = `${l.kind} ${l.number}`
    if (seen.has(id)) errors.push(`${seen.get(id)} and ${k} are both ${id}`)
    else seen.set(id, k)
  }
  return errors
}

/** @param aux the text of LaTeX's .aux files of one topic's PDF; if a label is in several, each is compared */
export function checkPdf(labels, aux, topic) {
  const errors = new Set(), found = new Set(), web = own(labels, topic)
  if (!web.length) return { n: 0, errors: [`${topic}: no numbered label on the web`] }
  for (const [, k, n] of aux.matchAll(/\\newlabel\{([^}]+)\}\{\{([^}]*)\}/g)) {
    if (!NUMBERED.test(k) || k.endsWith('@cref')) continue // cleveref writes a second entry of its own
    found.add(k)
    if (!labels[k]?.number) errors.add(`${k}: PDF ${n}, not on the web`)
    else if (labels[k].number !== n) errors.add(`${k}: PDF ${n}, web ${labels[k].number}`)
  }
  for (const [k, l] of web) if (!found.has(k)) errors.add(`${k} (${l.number}) is not in the PDF`)
  return { n: found.size, errors: [...errors] }
}

const TAG = /<(NoteEq|NoteFig|note-eq|note-fig)(?=[\s/>])((?:"[^"]*"|'[^']*'|[^>"'])*)>/g
const ID = /(?:^|\s)(:|v-bind:)?id\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>/]+))/
const KINDS = { fig: 'figure', tab: 'table', eq: 'equation' }

/**
 * @param text a Slidev deck: <NoteEq id="…">, <NoteFig id="…">, and numbers typed in the text. A number in parentheses
 *   or after "Eq." is an equation, after "Figure" or "Table" one of those; any other is only looked up if the notes
 *   have its topic.
 */
export function checkSlides(text, labels) {
  const all = Object.values(labels).filter((l) => l.number), topics = new Set(all.map((l) => l.topic)), found = []
  const known = (n, kind) => all.some((l) => l.number === n && (!kind || l.kind === kind))
  const blank = (s) => s.replace(/[^\n]/g, ' ')
  const src = text.replace(/<!--[\s\S]*?-->/g, blank).replace(/^[ \t]*(```+|~~~+)[\s\S]*?^[ \t]*\1/gm, blank).replace(/(`+)(?!`)[^\n]*?[^`]\1(?!`)/g, blank)
    .replace(/&#(\d+);/g, (m, c) => String.fromCharCode(c).padEnd(m.length)) // the same length, so that lines and places stay
  let n = 0
  for (const m of src.matchAll(TAG)) {
    n++
    const want = /eq$/i.test(m[1]) ? 'equation' : 'figure', a = ID.exec(m[2])
    let id = a && (a[2] ?? a[3] ?? a[4])
    if (a?.[1]) id = /^\s*(['"`])([^'"`$]*)\1\s*$/.exec(id)?.[2] // :id="'eq-…'"
    const l = labels[id]
    if (!id) found.push([m.index, `<${m[1]}> has no id that can be checked; write id="${want === 'equation' ? 'eq' : 'fig'}-…"`])
    else if (!l) found.push([m.index, `no ${want} "${id}" in the notes`])
    else if (want === 'equation' ? !l.tex : l.kind !== 'figure') found.push([m.index, `"${id}" is a ${l.kind}`])
  }
  for (const m of src.matchAll(/(?<![\w.-])([A-Z]+\d+)\.\d+[a-z]?(?![\w-]|\.\d)/g)) {
    const before = src.slice(Math.max(0, m.index - 80), m.index), word = /\b(fig|tab|eq)[a-z]*\.?\s*\(?\s*$/i.exec(before)?.[1]
    // in parentheses with nothing but numbers beside it
    const bracket = /\((?:\s|,|;|–|-|and|to|eqs?\.?|[A-Z]+\d+\.\d+[a-z]?)*$/i.test(before) && /^(?:\s|,|;|–|-|and|to|[A-Z]+\d+\.\d+[a-z]?)*\)/.test(src.slice(m.index + m[0].length))
    const kind = word ? KINDS[word.toLowerCase()] : bracket ? 'equation' : null
    if (!known(m[0], kind) && (kind || topics.has(m[1]))) found.push([m.index, kind === 'equation' ? `(${m[0]}) is not an equation of the notes` : `${kind ?? 'number'} ${m[0]} is not in the notes`])
  }
  return { n, errors: found.sort((a, b) => a[0] - b[0]).map(([i, t]) => `${text.slice(0, i).split('\n').length}: ${t}`) }
}

/**
 * In the LaTeX of one topic's PDF, a reference to a label of another topic has no target and would print "??".
 * It becomes the number as text, linked to the site if its address is given. `missing`: references that cannot be.
 */
export function freezeRefs(tex, { labels, own, site = '' }) {
  let frozen = 0
  const missing = [], base = site.replace(/\/$/, ''), any = new Map(Object.entries(labels).map(([k, l]) => [k.toLowerCase(), l]))
  const out = tex.replace(/(\()?\\(ref|eqref|autoref|cref|Cref|pageref|nameref)\*?\{([^}]+)\}(\))?/g, (m, a = '', cmd, id, z = '') => {
    if (own.has(id)) return m
    const l = any.get(id.toLowerCase())
    if (!l?.number) { missing.push(id); return m }
    if (cmd !== 'ref' && cmd !== 'eqref') { missing.push(`\\${cmd}{${id}} (use \\ref)`); return m }
    frozen++
    const whole = a && z, t = whole || cmd === 'eqref' ? `(${l.number})` : l.number, link = base ? `\\href{${(base + l.url).replace(/[#%]/g, '\\$&')}}{${t}}` : t
    return whole ? link : a + link + z
  })
  return { tex: out, frozen, missing }
}
