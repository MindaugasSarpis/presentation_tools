// polylines: grains along lines from an input (coasts, borders, rivers, tunnels), dashed or not, with a jitter
// across the line. Each line may carry its own grains, colour, alpha, width and dash, read through `per`.
//
//   from: map.lines                  a list of { pts: [[u, v], …], …the per-line fields }
//   grains, color, alpha, width, dash: a value, or { per: <the line's field>, default, factor }
//     grains: count = round(grains · thin · factor); alpha: min(1, alpha · factor)
//   duty: 0.5                        the share of each dash that has grains
//   size: 2, y: 0
// Per grain: f = random() (a dash: (floor(f · dash) + random() · duty) / dash), the point at f of the line's length,
// then gauss() · width across in u and in v.
import { writer } from '../grainset.js'
import { rgb } from '../color.js'

const per = (line, spec, dflt) => {
  if (spec == null) return dflt
  if (typeof spec === 'object' && !Array.isArray(spec) && 'per' in spec) return line[spec.per] ?? spec.default ?? dflt
  return spec
}
const factor = (spec) => (spec && typeof spec === 'object' && !Array.isArray(spec) && spec.factor != null ? spec.factor : 1)

export default function polylines(p, { random, gauss }, env) {
  const lines = p.from
  if (!Array.isArray(lines)) throw new Error('polylines: `from` is not a list of lines')
  const y = p.y ?? 0, duty = p.duty ?? 0.5, size = p.size ?? 2
  const plan = []
  for (const l of lines) {
    const pts = l.pts || []
    const seg = []; let total = 0
    for (let j = 1; j < pts.length; j++) { const d = Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1]); seg.push(d); total += d }
    if (!total) continue
    plan.push({
      pts, seg, total, n: env.count(per(l, p.grains, 1500), factor(p.grains)),
      c: rgb(per(l, p.color, '#ffffff')), a: Math.min(1, per(l, p.alpha, 1) * factor(p.alpha)),
      w: per(l, p.width, 0), dash: per(l, p.dash, 0),
    })
  }
  const out = writer(plan.reduce((s, l) => s + l.n, 0))
  for (const { pts, seg, total, n, c, a, w, dash } of plan) {
    for (let i = 0; i < n; i++) {
      let f = random(); if (dash) f = (Math.floor(f * dash) + random() * duty) / dash
      let s = f * total, j = 0
      while (j < seg.length - 1 && s > seg[j]) { s -= seg[j]; j++ }
      const k = seg[j] ? s / seg[j] : 0, A = pts[j], B = pts[j + 1]
      const u = A[0] + (B[0] - A[0]) * k + (w ? gauss() * w : 0)
      const v = A[1] + (B[1] - A[1]) * k + (w ? gauss() * w : 0)
      out.put(env.place(u, v, y), c, size, a)
    }
  }
  return out.done()
}
