// Masses, widths and lifetimes from the PDG's machine-readable table (mass_width_<edition>.txt, from
// https://pdg.lbl.gov/<edition>/mcdata/). Values are kept as decimal text, so no digit is lost or added.
import { readFileSync } from 'node:fs'

const HBAR = 6.582119569e-22 // MeV s, exact by the definition of the SI (rounded to ten digits)

/** GeV as printed in the table -> MeV as text with the same significant digits. */
export function toMeV(s) {
  const [, sign, int, frac = '', exp = '0'] = /^([+-]?)(\d+)\.?(\d*)(?:[Ee]([+-]?\d+))?$/.exec(s.trim())
  let digits = int + frac, point = int.length + Number(exp) + 3
  if (point <= 0) { digits = '0'.repeat(1 - point) + digits; point = 1 }
  if (point > digits.length) digits = digits.padEnd(point, '0')
  const whole = digits.slice(0, point).replace(/^0+(?=\d)/, ''), rest = digits.slice(point)
  return (sign === '-' ? '-' : '') + whole + (rest ? '.' + rest : '')
}

const larger = (a, b) => (Math.abs(Number(a)) >= Math.abs(Number(b)) ? a : b)
// The table pads each error to two digits (+8.0E-05); it is written to the decimals of its value, more only if they are not zero.
function error(plus, minus, value) {
  if (!plus.trim() && !minus.trim()) return null
  const [whole, frac = ''] = toMeV(larger(plus.trim() || '0', minus.trim() || '0')).replace(/^-/, '').split('.')
  const decimals = (value.split('.')[1] ?? '').length, rest = frac.replace(/0+$/, '').padEnd(decimals, '0')
  return whole + (rest ? '.' + rest : '')
}

export function parsePdg(text) {
  const lines = text.split(/\r?\n/), rows = lines.filter((l) => l && !l.startsWith('*') && /^\s*\d+/.test(l) && l.length > 107)
  if (!rows.length) throw new Error('not a PDG mass and width file')
  const edition = /\b(20\d\d)\b/.exec(lines.filter((l) => l.startsWith('*')).join(' '))?.[1] ?? '?', particles = new Map(), byId = new Map()
  for (const l of rows) {
    const [name, charges = '0'] = l.slice(107, 128).trim().split(/\s+/), ids = l.slice(0, 32).trim().split(/\s+/)
    const mass = l.slice(33, 51).trim(), width = l.slice(70, 88).trim()
    charges.split(',').forEach((q, i) => {
      const p = { name: name + (/^[+-]?\d\/3$/.test(q) ? '' : q), id: ids[i], line: l.trimEnd() }
      if (mass) p.mass = { text: toMeV(mass), errText: error(l.slice(52, 60), l.slice(61, 69), toMeV(mass)) }
      if (width) p.width = { text: toMeV(width), errText: error(l.slice(89, 97), l.slice(98, 106), toMeV(width)) }
      particles.set(p.name, p)
      if (p.id) byId.set(p.id, p)
    })
  }
  return { edition, particles, byId }
}
export const loadPdg = (file) => parsePdg(readFileSync(file, 'utf8'))

const flip = (n) => n.replace(/[+-]+$/, (s) => s.replace(/./g, (c) => (c === '+' ? '-' : '+')))

/** A particle by the table's name with its charge (B0, pi+, rho(770)0), its antiparticle's, or its Monte Carlo number. */
export function particle(table, name) {
  const p = table.particles.get(name) ?? table.byId.get(name.replace(/^-(?=\d)/, '')) ?? table.particles.get(flip(name))
  if (p) return p
  // "p" or "tau": a name without its charge, if only one particle has it
  const same = [...table.particles.values()].filter((q) => q.name.replace(/[+-]+$|(?<=\D)0$/, '') === name)
  if (same.length === 1) return same[0]
  const stem = name.replace(/[+\-0]+$/, '').toLowerCase(), near = stem ? [...table.particles.keys()].filter((k) => k.toLowerCase().startsWith(stem)).sort((a, b) => a.length - b.length).slice(0, 4) : []
  throw new Error(`"${name}" is not in the PDG ${table.edition} file${near.length ? `; did you mean ${near.join(', ')}?` : ''}`)
}

/** { value, text, errText, unit, edition, line }; mass in MeV (/c²), width in MeV, lifetime in s as ħ/Γ */
export function lookup(table, name, quantity) {
  const p = particle(table, name)
  if (!['mass', 'width', 'lifetime'].includes(quantity)) throw new Error(`"${quantity}": the file has mass and width; lifetime is computed from the width`)
  const from = quantity === 'lifetime' ? 'width' : quantity, q = p[from]
  if (!q) throw new Error(`${p.name} has no ${from} in the PDG ${table.edition} file`)
  const base = { edition: table.edition, name: p.name, line: p.line }
  if (quantity !== 'lifetime') return { ...base, value: Number(q.text), text: q.text, errText: q.errText, unit: 'MeV' }
  const width = Number(q.text)
  if (!(width > 0)) throw new Error(`${p.name} has no width in the PDG ${table.edition} file`)
  const value = HBAR / width, err = q.errText ? (value * Number(q.errText)) / width : null
  // digits: to the second digit of the uncertainty
  const digits = err ? Math.min(6, Math.max(1, Math.floor(Math.log10(value)) - Math.floor(Math.log10(err)) + 2)) : 3
  const [m, e] = value.toExponential(digits - 1).split('e')
  return { ...base, value, text: `${m}e${Number(e)}`, errText: err ? `${(err / 10 ** Number(e)).toFixed(digits - 1)}e${Number(e)}` : null, unit: 's' }
}

/** What differs between two editions, one line for each value. */
export function diffEditions(a, b) {
  const out = [], show = (q, t) => (q ? `${q.text}${q.errText ? ` ± ${q.errText}` : ''}` : 'none') + ` (${t.edition})`
  for (const name of new Set([...a.particles.keys(), ...b.particles.keys()])) {
    const p = a.particles.get(name), q = b.particles.get(name)
    if (!p || !q) { out.push(`${name}: only in ${(p ? a : b).edition}`); continue }
    for (const k of ['mass', 'width']) if (p[k]?.text !== q[k]?.text || p[k]?.errText !== q[k]?.errText) out.push(`${name} ${k}: ${show(p[k], a)}, ${show(q[k], b)} MeV`)
  }
  return out
}
