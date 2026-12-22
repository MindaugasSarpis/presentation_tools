// Self-tests: questions in YAML -> checked, compiled (formulas as MathML), and drawn by selftest/element.mjs.
import katex from 'katex'
import { grade } from '../selftest/element.mjs'
import { texError } from './tex.mjs'
export { grade }

const FORMULA = /\$([^$]+)\$/g
const texts = (q) => [q.ask, q.why, ...(q.options ?? []).flatMap((o) => [o.text, o.why])].filter(Boolean).map(String)

export function checkSelftest(test, { labels, macros = {} } = {}) {
  const errors = [], seen = new Set()
  if (!test?.topic) errors.push('no topic')
  if (!test?.questions?.length) return [...errors, 'no questions']
  for (const [i, q] of test.questions.entries()) {
    const id = q.id ?? `question ${i + 1}`, bad = (t) => errors.push(`${id}: ${t}`)
    if (!q.id) bad('no id')
    if (seen.has(id)) errors.push(`${id} is there twice`)
    seen.add(id)
    if (!q.ask) bad('no question text (ask)')
    if (!q.section) bad('no section to read again')
    else if (labels && !labels[q.section]) bad(`section "${q.section}" is not in the notes`)
    if (q.options && q.answer) bad('options or an answer, not both')
    else if (q.options) {
      const right = q.options.filter((o) => o.right === true).length
      if (q.options.length < 2) bad('one option is no choice')
      if (right !== 1) bad(`${right} right options, one is needed`)
      q.options.forEach((o, k) => { if (!o.text) bad(`option ${k + 1} is empty`); if (o.right !== true && !o.why) bad(`option ${k + 1} does not say why it is wrong`) })
    } else if (q.answer) {
      if (typeof q.answer.value !== 'number') bad('the answer is not a number')
      if (!(q.answer.tolerance >= 0)) bad('no tolerance')
      if (q.answer.unit === undefined) bad('no unit (write unit: "" for a pure number)')
      if (!q.why) bad('does not say how the number is found (why)')
    } else bad('no options and no answer')
    for (const t of texts(q)) {
      if ((t.match(/\$/g) ?? []).length % 2) bad(`a $ without its partner in "${t}"`)
      for (const m of t.matchAll(FORMULA)) { const e = texError(m[1], macros); if (e) bad(`formula does not compile: $${m[1]}$`) }
    }
  }
  return errors
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** What the element draws. MathML needs no style sheet, so it works inside a shadow root. */
export function compile(test, { labels = {}, macros = {} } = {}) {
  const errors = checkSelftest(test, { macros })
  if (errors.length) throw new Error(errors.join('\n'))
  // A browser draws a single letter in <mi> with the mathematical italic letters of Unicode, which many machines have no
  // font for: it would be blank. As an ordinary letter set in italics it is always there.
  const letters = (m) => m.replace(/<mi>(\p{L})<\/mi>/gu, '<mi mathvariant="normal" class="letter">$1</mi>')
  const html = (t) => t && String(t).split(FORMULA).map((s, i) => (i % 2 ? letters(katex.renderToString(s, { output: 'mathml', throwOnError: true, macros: { ...macros } })) : esc(s))).join('')
  const see = (s) => { const l = labels[s]; return l && { url: l.url, text: l.kind === 'equation' ? `(${l.number})` : l.number ? `${l.kind[0].toUpperCase()}${l.kind.slice(1)} ${l.number}` : l.page } }
  return {
    topic: test.topic, title: test.title ?? test.topic,
    questions: test.questions.map((q) => ({
      id: q.id, ...(q.topic ? { topic: q.topic } : {}), ask: html(q.ask), see: see(q.section), ...(q.why ? { why: html(q.why) } : {}),
      ...(q.options ? { options: q.options.map((o) => ({ text: html(o.text), ...(o.right ? { right: true } : {}), ...(o.why ? { why: html(o.why) } : {}) })) } : { answer: q.answer }),
    })),
  }
}

/**
 * The entry check of a topic: questions of the topics it needs directly, one of each in turn until there are `size`.
 * `without` lists needs that have no self-test yet.
 */
export function entryCheck(map, id, tests, size = 10) {
  const t = map.topics.get(id)
  if (!t) throw new Error(`topic ${id} is not in the map`)
  const from = t.needs.filter((n) => tests[n]?.questions?.length), most = Math.max(0, ...from.map((n) => tests[n].questions.length)), questions = []
  for (let i = 0; i < most; i++) for (const n of from) if (tests[n].questions[i] && questions.length < size) questions.push({ ...tests[n].questions[i], topic: n })
  return { topic: id, title: `Before ${id} ${t.title}`, questions, without: t.needs.filter((n) => !from.includes(n)) }
}
