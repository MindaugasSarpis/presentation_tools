// The notation registry (one macro for each symbol) and the terms registry (one definition for each word).
import { Unreadable, readYaml } from './read.mjs'
import { visit } from './site.mjs'
import { atoms, isTexCommand, printed, texError, typed } from './tex.mjs'

const list = (file, key) => {
  const data = readYaml(file)
  if (!Array.isArray(data?.[key])) throw new Unreadable(`${file}: no list "${key}"`)
  return data[key]
}
export const loadNotation = (file) => list(file, 'symbols')
export const loadTerms = (file) => list(file, 'terms')

const isMacro = (m) => /^\\[A-Za-z]+$/.test(m ?? '')
const groups = (items, key) => {
  const by = new Map()
  for (const x of items) if (key(x) !== undefined) by.set(key(x), [...(by.get(key(x)) ?? []), x])
  return [...by].filter(([, g]) => g.length > 1)
}

export function checkNotation(symbols, map) {
  const errors = [], own = katexMacros(symbols)
  for (const s of symbols) {
    for (const f of ['id', 'macro', 'tex', 'read', 'meaning', 'topic']) if (!s[f]) errors.push(`${s.id ?? s.macro ?? '?'}: no ${f}`)
    if (s.unit === undefined) errors.push(`${s.id}: no unit (write unit: "1" for a pure number)`)
    if (map && s.topic && !map.topics.has(s.topic)) errors.push(`${s.id}: topic ${s.topic} is not in the map`)
    if (!s.macro) continue
    if (!isMacro(s.macro)) { errors.push(`${s.id}: "${s.macro}" is not a macro name (a backslash and letters)`); continue }
    if (isTexCommand(s.macro)) { errors.push(`${s.id}: ${s.macro} is a TeX command already`); continue }
    const e = s.tex && texError(s.macro + '{x}'.repeat(s.args ?? 0), own)
    if (e) errors.push(`${s.id}: ${s.macro} does not compile: ${e.undefined ? `${e.undefined} is not known` : e.message}`)
  }
  for (const [m, g] of groups(symbols, (s) => s.macro)) errors.push(`${m} stands for ${g.map((s) => s.id).join(' and ')}`)
  for (const [i, g] of groups(symbols, (s) => s.id)) errors.push(`${i} is there ${g.length} times`)
  for (const [, g] of groups(symbols, (s) => (s.tex && isMacro(s.macro) ? printed(s.macro + '{x}'.repeat(s.args ?? 0), own) : undefined))) errors.push(`${g.map((s) => s.id).join(' and ')} are both printed as ${g[0].tex}`)
  return errors
}

export function checkTerms(terms, map) {
  const errors = [], names = new Map()
  for (const t of terms) {
    for (const f of ['term', 'meaning', 'topic']) if (!t[f]) errors.push(`${t.term ?? '?'}: no ${f}`)
    if (map && t.topic && !map.topics.has(t.topic)) errors.push(`${t.term}: topic ${t.topic} is not in the map`)
    for (const n of [t.term, ...(t.other_names ?? [])].filter(Boolean)) {
      const k = n.toLowerCase()
      if (names.has(k)) errors.push(`"${n}" is defined twice: ${names.get(k)} and ${t.term}`)
      else names.set(k, t.term)
    }
  }
  return errors
}

/** On the pages: a formula that does not compile, a macro that is not registered, a registered symbol typed out. */
export function checkPages(site, symbols) {
  const errors = [], own = katexMacros(symbols), bare = symbols.flatMap((s) => (s.bare ?? []).map((b) => ({ b, part: atoms(b), macro: s.macro })))
  for (const p of site) visit(p, (n, where) => {
    if (n.type !== 'math' && n.type !== 'inlineMath') return
    const at = `${where}:`, all = atoms(n.value), e = texError(n.value, own)
    if (e) errors.push(`${at} ${e.undefined ? `${e.undefined} is not in the registry` : `formula does not compile: ${e.message}`}`)
    for (const x of bare) if (typed(all, x.part)) errors.push(`${at} "${x.b}" typed bare; write ${x.macro}`)
  })
  return errors
}

const katexMacros = (symbols) => Object.fromEntries(symbols.filter((s) => isMacro(s.macro) && s.tex).map((s) => [s.macro, s.tex]))

/** The registry as macros: an object for KaTeX, lines for myst.yml (project.math), \newcommand lines for LaTeX. */
export function macros(symbols, form = 'katex') {
  if (form === 'katex') return katexMacros(symbols)
  if (form === 'myst') return symbols.map((s) => `'${s.macro}': '${s.tex.replace(/'/g, "''")}'`).join('\n') + '\n'
  // \newcommand and not \providecommand: a name LaTeX already has must stop the run, not print something else
  if (form === 'latex') return symbols.map((s) => `\\newcommand{${s.macro}}${s.args ? `[${s.args}]` : ''}{${s.tex}}`).join('\n') + '\n'
  throw new Error(`no macro form "${form}"; there are: katex, myst, latex`)
}
