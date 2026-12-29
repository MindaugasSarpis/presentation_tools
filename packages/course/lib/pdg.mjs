// Masses, widths and lifetimes from the PDG's machine-readable table (mass_width_<edition>.txt, from
// https://pdg.lbl.gov/<edition>/mcdata/). Values are kept as decimal text, so no digit is lost or added.
// A lifetime is the mean life the PDG lists (its summary table, from the PDG API's database pdg-<edition>.N.sqlite at
// https://pdg.lbl.gov/<edition>/api/, kept as data/pdg-mean-life-<edition>.json); ħ/Γ from the width only for a particle
// the PDG lists with a width and no mean life.
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Unreadable, readJson, readText } from './read.mjs'

const HBAR = 6.582119569e-22 // MeV s, exact by the definition of the SI (rounded to ten digits)

export const FROM_MEAN_LIFE = 'mean life (PDG)', FROM_WIDTH = 'ħ/Γ from the width'

/** A decimal text times 10^shift, as text with the same significant digits. */
function movePoint(s, shift) {
  const [, sign, int, frac = '', exp = '0'] = /^([+-]?)(\d+)\.?(\d*)(?:[Ee]([+-]?\d+))?$/.exec(s.trim())
  let digits = int + frac, point = int.length + Number(exp) + shift
  if (point <= 0) { digits = '0'.repeat(1 - point) + digits; point = 1 }
  if (point > digits.length) digits = digits.padEnd(point, '0')
  const whole = digits.slice(0, point).replace(/^0+(?=\d)/, ''), rest = digits.slice(point)
  return (sign === '-' ? '-' : '') + whole + (rest ? '.' + rest : '')
}
/** GeV as printed in the table -> MeV as text with the same significant digits. */
export const toMeV = (s) => movePoint(s, 3)

// The table pads each error to two digits (+8.0E-05); it is written to the decimals of its value, more only if they are not zero.
function error(e, value) {
  if (!e.trim()) return null
  const [whole, frac = ''] = toMeV(e).replace(/^-/, '').split('.')
  const decimals = (value.split('.')[1] ?? '').length, rest = frac.replace(/0+$/, '').padEnd(decimals, '0')
  return whole + (rest ? '.' + rest : '')
}

const range = (plus, minus) => (plus === null && minus === null ? '' : plus === minus || minus === null || plus === null ? ` ± ${plus ?? minus}` : ` +${plus} −${minus}`)
/** { text, plus, minus, errText, full }: errText is null if the two errors differ; full is the value with its error or errors */
const withErrors = (text, plus, minus) => { const r = range(plus, minus); return { text, plus: plus ?? minus, minus: minus ?? plus, errText: r.startsWith(' ± ') ? r.slice(3) : null, full: text + r } }

export function parsePdg(text) {
  const lines = text.split(/\r?\n/), rows = lines.filter((l) => l && !l.startsWith('*') && /^\s*\d+/.test(l) && l.length > 107)
  if (!rows.length) throw new Unreadable('not a PDG mass and width file')
  const edition = /\b(20\d\d)\b/.exec(lines.filter((l) => l.startsWith('*')).join(' '))?.[1] ?? '?', particles = new Map(), byId = new Map()
  for (const l of rows) {
    const [name, charges = '0'] = l.slice(107, 128).trim().split(/\s+/), ids = l.slice(0, 32).trim().split(/\s+/)
    const mass = l.slice(33, 51).trim(), width = l.slice(70, 88).trim()
    charges.split(',').forEach((q, i) => {
      const p = { name: name + (/^[+-]?\d\/3$/.test(q) ? '' : q), id: ids[i], line: l.trimEnd() }
      if (mass) p.mass = withErrors(toMeV(mass), error(l.slice(52, 60), toMeV(mass)), error(l.slice(61, 69), toMeV(mass)))
      if (width) p.width = withErrors(toMeV(width), error(l.slice(89, 97), toMeV(width)), error(l.slice(98, 106), toMeV(width)))
      particles.set(p.name, p)
      if (p.id) byId.set(p.id, p)
    })
  }
  return { edition, particles, byId }
}
/** The mean lives the package keeps for an edition (made by meanLivesFromSqlite), or null. */
export const bundledMeanLives = (edition) => { const f = fileURLToPath(new URL(`../data/pdg-mean-life-${edition}.json`, import.meta.url)); return existsSync(f) ? f : null }

// A mean life as the PDG writes it: 1511.3+-2.7E-15, (2.6033+-0.0005)E-8, (7.3+0.8-0.7)E-20, 878.3+-0.4
const PDG_VALUE = /^\(?(\d+(?:\.\d*)?)(?:\+-(\d+(?:\.\d*)?)|\+(\d+(?:\.\d*)?)-(\d+(?:\.\d*)?))\)?(?:E([+-]?\d+))?$/
/** A PDG value text -> { value, text, plus, minus, errText, full } as mantissa e exponent, both errors written to the same power. */
export function pdgValue(s) {
  const m = PDG_VALUE.exec(s.replace(/\s+/g, ''))
  if (!m) throw new Error(`"${s}" is not a PDG value with its error`)
  const [, v, pm, plus = pm, minus = pm, exp = '0'] = m, [int, frac = ''] = v.split('.')
  // the power of the first significant digit
  const lead = /[1-9]/.test(int) ? int.replace(/^0+/, '').length - 1 : -(frac.match(/^0*/)[0].length + 1), e = Number(exp) + lead
  const at = (x) => `${movePoint(x, -lead)}e${e}`, text = at(v)
  return { value: Number(text), ...withErrors(text, at(plus), at(minus)) }
}

/** A file of mean lives: { edition, source, lives: Map of the positive Monte Carlo number -> { pdgid, particle, description, value | limit, unit, type } } */
export function parseMeanLives(data, file = 'mean lives') {
  if (!data || typeof data.edition !== 'string' || typeof data.lifetimes !== 'object') throw new Unreadable(`${file}: not a file of PDG mean lives (edition, lifetimes)`)
  const lives = new Map()
  for (const [id, l] of Object.entries(data.lifetimes)) {
    if (!/^\d+$/.test(id) || !l?.pdgid || !(l.limit || l.value)) throw new Unreadable(`${file}: ${id}: an entry needs a Monte Carlo number, its pdgid and a value or a limit`)
    if (l.value) { try { pdgValue(l.value) } catch (e) { throw new Unreadable(`${file}: ${id}: ${e.message}`) } }
    if (l.value && l.unit !== 's') throw new Unreadable(`${file}: ${id}: a mean life in ${l.unit}, not s`)
    lives.set(id, l)
  }
  return { edition: data.edition, source: data.source ?? '', lives }
}
export const loadMeanLives = (file) => parseMeanLives(readJson(file), file)

/**
 * The table of a mass_width file, with the PDG's mean lives of its edition: those the package keeps, or meanLife (a file
 * made by course pdg lifetimes). With neither, a lifetime is refused: ħ/Γ would stand in for a mean life the PDG lists.
 */
export function loadPdg(file, { meanLife } = {}) {
  let table
  try { table = parsePdg(readText(file)) } catch (e) { throw e.message.startsWith(file) ? e : new Unreadable(`${file}: ${e.message}`) }
  const f = meanLife ?? bundledMeanLives(table.edition)
  if (f) {
    const m = loadMeanLives(f)
    if (m.edition !== table.edition) throw new Unreadable(`${f}: mean lives of the PDG ${m.edition}, but ${file} is the PDG ${table.edition}`)
    table.meanLives = m
  } else table.meanLives = { missing: `no mean lives of the PDG ${table.edition}: make them with course pdg lifetimes <pdg-${table.edition}.N.sqlite from https://pdg.lbl.gov/${table.edition}/api/> --out <file> and give that file (--mean-life)` }
  return table
}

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

/**
 * { value, text, plus, minus, errText, full, unit, edition, line, source }; mass in MeV (/c²), width in MeV, lifetime in s.
 * source says where a lifetime comes from: FROM_MEAN_LIFE (the PDG's mean life; also pdgid) or FROM_WIDTH (ħ/Γ, for a
 * particle the PDG lists with a width only, or for a table read without its mean lives by parsePdg).
 */
export function lookup(table, name, quantity) {
  const p = particle(table, name)
  if (!['mass', 'width', 'lifetime'].includes(quantity)) throw new Error(`"${quantity}": the file has mass and width; lifetime is the PDG's mean life, or ħ/Γ from the width`)
  const base = { edition: table.edition, name: p.name, line: p.line }
  if (quantity === 'lifetime') {
    if (table.meanLives?.missing) throw new Error(`${p.name} lifetime: ${table.meanLives.missing}`)
    const life = table.meanLives?.lives.get(p.id)
    if (life?.limit) throw new Error(`${p.name}: the PDG ${table.edition} gives only a limit on the mean life (${life.limit}; ${life.pdgid})`)
    if (life) return { ...base, ...pdgValue(life.value), unit: 's', source: FROM_MEAN_LIFE, pdgid: life.pdgid }
  }
  const from = quantity === 'lifetime' ? 'width' : quantity, q = p[from]
  if (!q) throw new Error(`${p.name} has no ${from} in the PDG ${table.edition} file${quantity === 'lifetime' ? ' and the PDG lists no mean life' : ''}`)
  if (quantity !== 'lifetime') return { ...base, value: Number(q.text), ...q, unit: 'MeV' }
  const width = Number(q.text)
  if (!(width > 0)) throw new Error(`${p.name} has no width in the PDG ${table.edition} file and the PDG lists no mean life`)
  const value = HBAR / width
  // a larger width is a shorter life, so the errors change places; small ones are taken as linear
  const to = (e, sign) => (e === null ? null : Math.abs(HBAR / (width + sign * Number(e)) - value))
  let up = to(q.minus, -1), down = to(q.plus, 1)
  if (q.errText) up = down = (value * Number(q.errText)) / width
  const least = Math.min(...[up, down].filter((e) => e > 0))
  // digits: to the second digit of the uncertainty
  const digits = Number.isFinite(least) ? Math.min(12, Math.max(1, Math.floor(Math.log10(value)) - Math.floor(Math.log10(least)) + 2)) : 3
  const [m, e] = value.toExponential(digits - 1).split('e'), at = (x) => (x > 0 && Number.isFinite(x) ? `${(x / 10 ** Number(e)).toFixed(digits - 1)}e${Number(e)}` : null)
  return { ...base, value, ...withErrors(`${m}e${Number(e)}`, at(up), at(down)), unit: 's', source: FROM_WIDTH }
}

/**
 * The mean lives of the PDG's summary tables, from the PDG API's database (pdg-<edition>.N.sqlite, https://pdg.lbl.gov/<edition>/api/),
 * for data/pdg-mean-life-<edition>.json or --mean-life. One per particle, by its positive Monte Carlo number: the first value
 * the summary table prints (K(S)0: the one assuming CPT); a limit (p, e) is kept as a limit. Needs node:sqlite (Node 22.13 or later).
 */
export async function meanLivesFromSqlite(file) {
  const { DatabaseSync } = await import('node:sqlite')
  if (!existsSync(file)) throw new Unreadable(`${file}: cannot be read (ENOENT)`)
  let db
  try { db = new DatabaseSync(file, { readOnly: true }); db.prepare('select 1 from pdgdata limit 1').get() } catch (e) { throw new Unreadable(`${file}: not the PDG API database (${e.message})`) }
  const info = Object.fromEntries(db.prepare('select name, value from pdginfo').all().map((r) => [r.name, r.value]))
  const parent = new Map(db.prepare('select pdgid, parent_pdgid from pdgid').all().map((r) => [r.pdgid, r.parent_pdgid]))
  const ids = new Map(), names = new Map()
  for (const r of db.prepare('select pdgid, name, mcid from pdgparticle where mcid is not null order by mcid desc').all()) {
    ids.set(r.pdgid, [...(ids.get(r.pdgid) ?? []), Math.abs(Number(r.mcid))]); if (!names.has(r.pdgid)) names.set(r.pdgid, r.name)
  }
  const kinds = Object.fromEntries(db.prepare("select value, indicator from pdgdoc where table_name = 'PDGDATA' and column_name = 'VALUE_TYPE'").all().map((r) => [r.value, r.indicator]))
  const rows = db.prepare(`select i.pdgid, i.description, d.value_type, d.value_text, d.value, d.error_positive, d.error_negative, d.unit_text, d.limit_type, d.comment
    from pdgid i join pdgdata d on d.pdgid_id = i.id where i.data_type in ('T', 'g') and d.in_summary_table = 1 order by i.sort, i.data_type, d.sort`).all()
  db.close()
  const lifetimes = {}, skipped = []
  for (const r of rows) {
    let at = r.pdgid
    for (let n = 0; at && !ids.has(at) && n < 6; n++) at = parent.get(at)
    if (!ids.has(at)) { skipped.push(`${r.pdgid} ${r.description}: no particle with a Monte Carlo number`); continue }
    let entry
    if (r.limit_type) entry = { pdgid: r.pdgid, particle: names.get(at), description: r.description, limit: `${r.value_text} ${r.unit_text}` }
    else {
      if (r.unit_text !== 's') { skipped.push(`${r.pdgid} ${r.description}: in ${r.unit_text}`); continue }
      const v = pdgValue(r.value_text), err = Math.max(r.error_positive ?? 0, r.error_negative ?? 0)
      if (!(Math.abs(v.value - r.value) <= err)) throw new Error(`${file}: ${r.pdgid}: the text ${r.value_text} and the value ${r.value} differ`)
      entry = { pdgid: r.pdgid, particle: names.get(at), description: r.description, value: r.value_text, unit: 's', type: kinds[r.value_type] || r.value_type, ...(r.comment ? { comment: r.comment } : {}) }
    }
    for (const id of ids.get(at)) if (!lifetimes[id]) lifetimes[id] = entry
  }
  const sorted = Object.fromEntries(Object.entries(lifetimes).sort(([a], [b]) => Number(a) - Number(b)))
  const source = `${file.split(/[\\/]/).pop()}, the PDG API database (https://pdg.lbl.gov/${info.edition}/api/), released ${info.data_release_timestamp ?? '?'}; ${info.license ?? ''}; ${info.citation?.replace(/<[^>]+>/g, '') ?? ''}`
  return { data: { edition: info.edition ?? '?', source, lifetimes: sorted }, skipped }
}

/** What differs between two editions, one line for each value. */
export function diffEditions(a, b) {
  const out = [], show = (q, t) => (q ? q.full : 'none') + ` (${t.edition})`
  for (const name of new Set([...a.particles.keys(), ...b.particles.keys()])) {
    const p = a.particles.get(name), q = b.particles.get(name)
    if (!p || !q) { out.push(`${name}: only in ${(p ? a : b).edition}`); continue }
    for (const k of ['mass', 'width']) if (p[k]?.full !== q[k]?.full) out.push(`${name} ${k}: ${show(p[k], a)}, ${show(q[k], b)} MeV`)
  }
  return out
}
