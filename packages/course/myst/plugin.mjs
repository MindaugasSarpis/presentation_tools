// The MyST plugin. In the project: plugin.mjs with
//   import { coursePlugin } from 'presentation-course/myst'; export default coursePlugin({ pdg: 'data/mass_width_2026.txt' })
// A lifetime is the PDG's mean life (kept in the package for its editions, or meanLife: a file of course pdg lifetimes),
// ħ/Γ from the width only for a particle the PDG lists with a width alone.
import { readJson, readYaml } from '../lib/read.mjs'
import { loadPdg, lookup } from '../lib/pdg.mjs'
import { compile } from '../lib/selftest.mjs'

/**
 * @param {{pdg?: string, meanLife?: string, elements?: string, selftests?: string, element?: string, labels?: string, base?: string, macros?: object}} opt
 *   pdg: the PDG table; meanLife: the PDG's mean lives of another edition (course pdg lifetimes); elements: folder of the interactive modules, as seen from a page; selftests: folder of <topic>.yml;
 *   element: address of selftest/element.mjs as seen from a page; labels: labels.json, for the links of a self-test;
 *   base: the site's subfolder
 */
export function coursePlugin(opt = {}) {
  let table
  const pdg = {
    name: 'pdg', doc: 'A mass, width or lifetime from the PDG: {pdg}`B0 mass`; with its uncertainty: {pdg}`B0 mass ±`. A lifetime is the PDG mean life, or ħ/Γ for a particle listed with a width only.', body: { type: String, required: true },
    run(data) {
      const m = /^(\S+)\s+(mass|width|lifetime)(\s+±)?$/.exec(data.body.trim())
      if (!m) throw new Error(`{pdg}\`${data.body}\`: write a name and a quantity, as in B0 mass`)
      if (!opt.pdg) throw new Error('{pdg}: the plugin has no PDG table (option pdg)')
      const r = lookup((table ??= loadPdg(opt.pdg, { meanLife: opt.meanLife })), m[1], m[2]), unit = m[2] === 'mass' ? 'MeV/c²' : r.unit
      const plain = (s) => s.replace(/e(-?)(\d+)$/, (_, sign, d) => ` × 10${sign ? '⁻' : ''}${[...d].map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[c]).join('')}`)
      const power = /e-?\d+$/.exec(r.text)?.[0]
      const value = !m[3] || r.full === r.text ? plain(r.text) : power ? plain(`(${r.full.replaceAll(power, '')})${power}`) : r.errText ? r.full : `(${r.full})`
      return [{ type: 'text', value: `${value}\u00a0${unit}` }]
    },
  }
  const figure = (data, children, name) => [{
    type: 'container', kind: 'figure', class: 'interactive', enumerated: false, // no number: the PDF would count otherwise
    children: [...children, ...(data.options?.still ? [{ type: 'image', url: data.options.still, class: 'pdf-only', alt: name }] : []), ...(data.options?.caption ? [{ type: 'caption', children: [{ type: 'paragraph', children: data.options.caption }] }] : [])],
  }]
  const interactive = {
    name: 'interactive', doc: 'An interactive part: a custom element from an ES module.', arg: { type: String, required: true, doc: 'module name, without .mjs' },
    options: { caption: { type: 'myst' }, still: { type: String, doc: 'picture for the PDF' } },
    run(data) { const name = data.arg.trim(); return figure(data, [{ type: 'anywidget', esm: `${opt.elements ?? '../interactive'}/${name}.mjs`, model: { tag: name } }], name) },
  }
  const selftest = {
    name: 'selftest', doc: 'The self-test of a topic, from <selftests>/<topic>.yml.', arg: { type: String, required: true },
    run(data) {
      const labels = opt.labels ? readJson(opt.labels) : {}
      const test = compile(readYaml(`${opt.selftests ?? 'selftests'}/${data.arg.trim()}.yml`), { labels, macros: opt.macros })
      return figure(data, [{ type: 'anywidget', esm: opt.element ?? '../interactive/self-test.mjs', model: { test, base: opt.base ?? '' } }], 'self-test')
    },
  }
  const numbers = {
    name: 'number-labelled-equations-only', doc: 'A display equation has a number only if it has a label; a label step-... names one without a number.', stage: 'document',
    plugin: () => (tree) => { const go = (n) => { if (n.type === 'math' && (!n.label || /^step-/i.test(n.label))) n.enumerated = false; (n.children ?? []).forEach(go) }; go(tree) },
  }
  return { name: 'course', roles: [pdg], directives: [interactive, selftest], transforms: [numbers] }
}
