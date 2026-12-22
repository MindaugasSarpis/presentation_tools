// <self-test src="g1.json"></self-test>: draws a compiled self-test. The answers stay in the reader's browser
// (localStorage); nothing is sent. Colours and fonts come from CSS variables of the page.
// One file without imports: MyST copies only the module it is given.

/** true or false for a number typed by a student, null if it is no number. A decimal comma and spaces between digits are accepted. */
export function grade(q, typed) {
  const s = String(typed).trim().replace(/[\s\u00a0\u202f]+/g, '').replace(/\u2212/g, '-').replace(',', '.')
  if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s)) return null
  const slack = 1e-12 * Math.abs(q.answer.value) // 6.01 is within 0.01 of 6, also in binary
  return Math.abs(Number(s) - q.answer.value) <= q.answer.tolerance + slack
}

const CSS = `
:host { display: block; font: inherit; color: inherit; --ok: var(--course-ok, #1a7f4b); --no: var(--course-warn, #b3401f); --line: var(--course-line, color-mix(in srgb, currentColor 25%, transparent)) }
fieldset { border: 0; border-top: 1px solid var(--line); margin: 0; padding: 1.1em 0 }
math { font-family: 'Latin Modern Math', 'STIX Two Math', 'Cambria Math', serif } .letter { font-style: italic; font-family: 'Latin Modern Roman', 'Times New Roman', serif }
legend { float: left; width: 100%; padding: 0; margin-bottom: .6em } legend + * { clear: both }
label { display: flex; gap: .6em; align-items: baseline; padding: .3em 0; cursor: pointer }
input[type=text] { font: inherit; width: 9em; padding: .25em .5em; color: inherit; background: transparent; border: 1px solid var(--line); border-radius: 4px }
button { font: inherit; padding: .25em .9em; color: inherit; background: transparent; border: 1px solid var(--line); border-radius: 4px; cursor: pointer }
:focus-visible { outline: 2px solid currentColor; outline-offset: 2px }
.row { display: flex; flex-wrap: wrap; gap: .6em; align-items: center }
.say { margin: .5em 0 0; min-height: 1.5em } .ok b { color: var(--ok) } .no b { color: var(--no) }
.end { display: flex; justify-content: space-between; align-items: center; border-top: 1px solid var(--line); padding-top: .8em } a { color: inherit }
`
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n }

export function draw(root, test, { base = '', store = globalThis.localStorage } = {}) {
  const key = `self-test:${test.topic}:${test.title}`
  let kept = {}
  try { kept = JSON.parse(store.getItem(key)) ?? {} } catch { /* no storage: the test works, it is just not remembered */ }
  const keep = () => { try { store.setItem(key, JSON.stringify(kept)) } catch { /* same */ } }
  // graded anew each time: a stored answer follows a correction of the key
  const isRight = (q) => { const v = kept[q.id]?.value; return v === undefined ? false : q.options ? q.options.some((o) => o.right && o.text === v) : grade(q, v) === true }
  const total = el('span', { role: 'status' }), blocks = []
  const count = () => { const n = test.questions.filter(isRight).length; total.textContent = `${n} of ${test.questions.length} right` }

  test.questions.forEach((q, i) => {
    const say = el('p', { className: 'say' }), name = `q${i}`
    say.setAttribute('aria-live', 'polite')
    const answer = (right, why) => {
      say.className = `say ${right ? 'ok' : 'no'}`
      say.replaceChildren(el('b', { textContent: right ? 'Right. ' : 'Not right. ' }))
      if (why) say.append(el('span', { innerHTML: why + ' ' }))
      if (!right && q.see) say.append('Read again: ', el('a', { href: base + q.see.url, textContent: q.see.text }), '.')
    }
    const set = (value, right, why) => { kept[q.id] = { value }; keep(); answer(right, why); count() }
    const box = el('fieldset', {}, el('legend', { innerHTML: `${i + 1}. ${q.ask}` })), old = kept[q.id]
    if (q.options) q.options.forEach((o, k) => {
      const input = el('input', { type: 'radio', name, value: String(k), checked: old?.value === o.text })
      input.addEventListener('change', () => set(o.text, !!o.right, o.why ?? q.why))
      box.append(el('label', {}, input, el('span', { innerHTML: o.text })))
      if (old?.value === o.text) answer(!!o.right, o.why ?? q.why)
    })
    else {
      const input = el('input', { type: 'text', inputMode: 'text', autocomplete: 'off', value: old?.value ?? '' }), check = el('button', { type: 'button', textContent: 'Check' })
      input.setAttribute('aria-label', `Answer to question ${i + 1}${q.answer.unit ? `, in ${q.answer.unit}` : ''}`)
      const run = () => {
        const right = grade(q, input.value)
        if (right === null) { say.className = 'say'; say.textContent = 'Type a number, for example 0.25 or 3e8.' } else set(input.value, right, right ? q.why : '')
      }
      check.addEventListener('click', run)
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') run() })
      box.append(el('div', { className: 'row' }, input, ...(q.answer.unit ? [el('span', { textContent: q.answer.unit })] : []), check))
      if (old) answer(isRight(q), isRight(q) ? q.why : '')
    }
    box.append(say)
    blocks.push(box)
  })
  const again = el('button', { type: 'button', textContent: 'Start again' })
  again.addEventListener('click', () => { try { store.removeItem(key) } catch { /* same */ } draw(root, test, { base, store }) })
  count()
  root.replaceChildren(el('style', { textContent: CSS }), ...blocks, el('div', { className: 'end' }, total, again))
}

export function define(tag = 'self-test') {
  if (customElements.get(tag)) return
  customElements.define(tag, class extends HTMLElement {
    async connectedCallback() {
      const root = this.shadowRoot ?? this.attachShadow({ mode: 'open' }), src = this.getAttribute('src'), base = this.getAttribute('base') ?? ''
      try {
        const r = await fetch(new URL(src, document.baseURI))
        if (!r.ok) throw new Error(String(r.status))
        draw(root, await r.json(), { base })
      } catch (e) { root.textContent = `The self-test could not be loaded (${e.message}).` }
    }
  })
}

// MyST's widget interface (anywidget)
export default { render({ model, el: at }) { const root = at.attachShadow?.({ mode: 'open' }) ?? at; draw(root, model.get('test'), { base: model.get('base') ?? '' }) } }
