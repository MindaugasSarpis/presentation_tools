// The numbers of equations, figures and tables: the same on the web, in the PDF and on the slides.
const NUMBERED = /^(eq|fig|tab)-/i
const own = (labels, topic) => Object.entries(labels).filter(([k, l]) => NUMBERED.test(k) && l.number && l.topic?.toUpperCase() === topic.toUpperCase())

/** Each number starts with the code of its page's topic, and no two things of one kind share a number. */
export function checkNumbers(labels) {
  const errors = [], seen = new Map()
  for (const [k, l] of Object.entries(labels)) {
    if (!l.number || !l.topic || !['equation', 'figure', 'table'].includes(l.kind)) continue
    if (!l.number.startsWith(l.topic + '.')) errors.push(`${k} has the number ${l.number} on a page of ${l.topic}`)
    const id = `${l.kind} ${l.number}`
    if (seen.has(id)) errors.push(`${seen.get(id)} and ${k} are both ${id}`)
    else seen.set(id, k)
  }
  return errors
}

/** @param aux the text of LaTeX's .aux files of one topic's PDF */
export function checkPdf(labels, aux, topic) {
  const errors = [], pdf = new Map([...aux.matchAll(/\\newlabel\{([^}]+)\}\{\{([^}]*)\}/g)].filter((m) => NUMBERED.test(m[1])).map((m) => [m[1], m[2]]))
  for (const [k, n] of pdf) {
    if (!labels[k]?.number) errors.push(`${k}: PDF ${n}, not on the web`)
    else if (labels[k].number !== n) errors.push(`${k}: PDF ${n}, web ${labels[k].number}`)
  }
  for (const [k, l] of own(labels, topic)) if (!pdf.has(k)) errors.push(`${k} (${l.number}) is not in the PDF`)
  if (!pdf.size && !errors.length) errors.push(`${topic}: no numbered label, in the PDF or on the web`)
  return { n: pdf.size, errors }
}

/** @param text a Slidev deck: <NoteEq id="...">, <NoteFig id="...">, and equation numbers typed in the text, (G1.3) */
export function checkSlides(text, labels) {
  const errors = [], numbers = new Set(Object.values(labels).filter((l) => l.kind === 'equation').map((l) => l.number))
  const blank = (s) => s.replace(/[^\n]/g, ' ')
  const lineOf = (i) => text.slice(0, i).split('\n').length
  const src = text.replace(/<!--[\s\S]*?-->/g, blank).replace(/^(```+|~~~+)[\s\S]*?^\1/gm, blank)
  let n = 0
  const found = []
  for (const m of src.matchAll(/<Note(Eq|Fig)\b[^>]*?\sid="([^"]+)"/g)) {
    n++
    const l = labels[m[2]], want = m[1] === 'Eq' ? 'equation' : 'figure'
    if (!l) found.push([m.index, `no ${want} "${m[2]}" in the notes`])
    else if (want === 'equation' ? !l.tex : l.kind !== 'figure') found.push([m.index, `"${m[2]}" is a ${l.kind}`])
  }
  for (const m of src.matchAll(/\(([A-Z]+\d+\.\d+)\)/g)) if (!numbers.has(m[1])) found.push([m.index, `(${m[1]}) is not an equation of the notes`])
  for (const [i, t] of found.sort((a, b) => a[0] - b[0])) errors.push(`${lineOf(i)}: ${t}`)
  return { n, errors }
}

/**
 * In the LaTeX of one topic's PDF, a reference to a label of another topic has no target and would print "??".
 * It becomes the number as text, linked to the site if its address is given.
 */
export function freezeRefs(tex, { labels, own, site = '' }) {
  let frozen = 0
  const missing = [], base = site.replace(/\/$/, '')
  const out = tex.replace(/(\()?\\ref\{([^}]+)\}(\))?/g, (m, a = '', id, z = '') => {
    if (own.has(id)) return m
    const l = labels[id]
    if (!l?.number) { missing.push(id); return m }
    frozen++
    const t = a && z ? `(${l.number})` : l.number, link = base ? `\\href{${(base + l.url).replace(/[#%]/g, '\\$&')}}{${t}}` : t
    return a && z ? link : a + link + z
  })
  return { tex: out, frozen, missing }
}
