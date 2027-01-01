// Is a recoloured figure the figure drawn in the look? The families drawn twice, once in the base colours and once in the
// look's; the first recoloured as a deck's build does it, and the two files compared. Matplotlib names a marker or a clip
// path by a hash of its style, so those names are numbered first.
import fs from 'node:fs'
import path from 'node:path'
import { recolourer } from './recolour.mjs'

const numbered = (s) => { const m = new Map(); return s.replace(/\b(?:[mphc][0-9a-f]{10}|C[0-9a-f]+_\w+)\b/g, (x) => m.get(x) ?? (m.set(x, `id${m.size}`), m.get(x))) }
const parts = (s) => numbered(s).split(/(#[0-9a-f]{6})/i)

/** { figures, changed, differ: [{ file, why, values: [{ was, recoloured, drawn }] }] } */
export function compareFigures(base, drawn, look) {
  const r = recolourer(look), differ = []
  let figures = 0, changed = 0
  for (const file of fs.readdirSync(base).filter((f) => f.endsWith('.svg')).sort()) {
    figures++
    const was = fs.readFileSync(path.join(base, file), 'utf8'), text = r.text(was)
    if (text !== was) changed++
    if (!fs.existsSync(path.join(drawn, file))) { differ.push({ file, why: 'drawn only in the base colours', values: [] }); continue }
    const now = fs.readFileSync(path.join(drawn, file), 'utf8')
    if (numbered(text) === numbered(now)) continue
    const [w, a, b] = [was, text, now].map(parts), values = new Map()
    if (a.length === b.length) a.forEach((v, i) => { if (v !== b[i]) values.set(`${w[i]}${v}${b[i]}`, { was: w[i], recoloured: v, drawn: b[i] }) })
    const list = [...values.values()].filter((v) => v.was[0] === '#')
    const typed = list.length && list.every((v) => v.drawn === v.was && v.recoloured !== v.was)
    differ.push({ file, why: typed ? 'typed in its source' : list.length ? 'blended' : 'another drawing', values: list })
  }
  return { figures, changed, differ }
}
