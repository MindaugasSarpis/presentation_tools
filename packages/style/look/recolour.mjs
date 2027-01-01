// The colours that are written into a picture. A course commits its figures as SVG (and some data as JSON), drawn with the
// values of tokens.json; they are shown as images, so no CSS variable reaches them. In the output of a build these values
// are replaced by the look's. What is replaced, and nothing else:
//   - a colour of tokens.json (its dark ground), as #rrggbb, %23rrggbb, #rrggbbaa or rgb(r, g, b)
//   - a tint: a whole percentage of such a colour over the ground (style.py's fills: 10, 16, 18, 55 % of the accent)
// A colour map (viridis, RdBu) is data and stays. strays() lists what looks like the accent and is neither: the gate.
import fs from 'node:fs'
import path from 'node:path'
import { hex as toHex, hueOf, rgb, solid } from './colour.mjs'

const COLOUR = /(#|%23)([0-9a-f]{6})(?:([0-9a-f]{2})(?![0-9a-f])|(?![0-9a-f]))|rgb(a?)\(\s*(\d{1,3})(?:\s*,\s*|\s+)(\d{1,3})(?:\s*,\s*|\s+)(\d{1,3})(?=\s*[,)/])/gi
// as Python's round(): a half goes to the even number, so that a tint has the value style.py gives it
const round = (v) => { const f = Math.floor(v); return v - f === 0.5 ? f + (f % 2) : Math.round(v) }
// a picture may hold a tint rounded either way
const close = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 0.5 + 1e-9)
const over = (c, bg, t) => c.map((v, i) => t * v + (1 - t) * bg[i])

/** { identity, of(hex) → hex, text(string) → string, fingerprint }: from the base's values to the look's. */
export function recolourer(look) {
  const from = { ...look.base.dark, ...look.base.diagram }, to = look.colours
  const exact = new Map(), lines = []
  const bg = rgb(from.bg), newBg = rgb(to.bg)
  for (const k of Object.keys(from)) {
    const a = solid(from[k], from.bg), b = solid(to[k], to.bg)
    if (!exact.has(a)) exact.set(a, b)
    if (from[k][0] === '#' && k !== 'bg' && (a !== b || from.bg !== to.bg)) lines.push([rgb(a), rgb(b)])
  }
  const identity = [...exact].every(([a, b]) => a === b)
  const tints = (h, list) => {
    const c = rgb(h)
    for (const [a, b] of list) for (let p = 1; p < 100; p++) if (close(c, over(a, bg, p / 100))) return toHex(over(b, newBg, p / 100).map(round))
    return null
  }
  const seen = new Map()
  const of = (h) => {
    if (identity) return h
    if (!seen.has(h)) seen.set(h, exact.get(h) ?? tints(h, lines) ?? h)
    return seen.get(h)
  }
  const text = (s) => identity ? s : s.replace(COLOUR, (m, mark, h, alpha, a, r, g, b) => {
    if (h) { const low = h.toLowerCase(), n = of('#' + low); return n === '#' + low ? m : mark + n.slice(1) + (alpha ?? '') }
    const old = toHex([r, g, b].map(Number)), n = of(old)
    return n === old ? m : `rgb${a}(${rgb(n).join(m.includes(',') ? ', ' : ' ')}`
  })
  const all = Object.keys(from).filter((k) => from[k][0] === '#' && k !== 'bg').map((k) => [rgb(from[k]), rgb(from[k])])
  const known = (h) => exact.has(h) || tintOf(h, all, bg)
  return { identity, of, text, known, fingerprint: identity ? '' : JSON.stringify([...exact]) }
}
const tintOf = (h, all, bg) => { const c = rgb(h); return all.some(([a]) => { for (let p = 1; p < 100; p++) if (close(c, over(a, bg, p / 100))) return true; return false }) }

/** The colours of `text` with the hue of the base's accent that a look would not change: { hex: how often }. */
export function strays(text, look) {
  const r = recolourer(look), accent = hueOf(look.base.dark.accent), out = {}
  for (const m of text.matchAll(COLOUR)) {
    const h = m[2] ? '#' + m[2].toLowerCase() : toHex([m[5], m[6], m[7]].map(Number))
    if (out[h]) { out[h]++; continue }
    const { chroma, hue } = hueOf(h), turn = Math.abs(((hue - accent.hue + 540) % 360) - 180)
    if (chroma >= 0.012 && turn <= 14 && !r.known(h)) out[h] = 1
  }
  return out
}

/** Once for each file: where a look gives a colour the base's old value (c4 the former accent), a second pass would change it again.
 *  Recolours the SVG and JSON files of a folder in place, only those for which `take(path in the folder)` holds; returns how many changed. */
export function recolourTree(dir, look, take = () => true) {
  const r = recolourer(look)
  if (r.identity || !fs.existsSync(dir)) return 0
  let n = 0
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const f = path.join(d, e.name)
      if (e.isDirectory()) { walk(f); continue }
      if (!/\.(svg|json)$/i.test(e.name) || !take(path.relative(dir, f).split(path.sep).join('/'))) continue
      const s = fs.readFileSync(f, 'utf8'), t = r.text(s)
      if (t !== s) { fs.writeFileSync(f, t); n++ }
    }
  }
  walk(dir)
  return n
}
