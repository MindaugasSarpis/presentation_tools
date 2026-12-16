// column: vertical lines of grains (shafts from the surface down to a tunnel).
//
//   at: [u, v] or [[u, v], …], or around: { centre, radius, count, phase: 0 } (columns at
//   (k + phase) / count · 2π round the circle), depth (y at the foot), top: 0, count (grains per column),
//   jitter: 0, color, alpha: 1, taper: [1, 0], size: 2
// Per grain: h = random(), then u, v + gauss() · jitter, y = top + (depth − top) · h; alpha · (taper[0] + taper[1] · h).
import { writer } from '../grainset.js'
import { rgb } from '../color.js'

export function columnsOf(p) {
  if (p.around) {
    const { centre: [cu, cv], radius: r, count, phase = 0 } = p.around
    return Array.from({ length: count }, (_, k) => { const a = (k + phase) / count * Math.PI * 2; return [cu + r * Math.cos(a), cv + r * Math.sin(a)] })
  }
  return Array.isArray(p.at?.[0]) ? p.at : [p.at]
}

export default function column(p, { random, gauss }, env) {
  const cols = columnsOf(p), counts = cols.map(() => env.count(p.count)), j = p.jitter ?? 0, top = p.top ?? 0, depth = p.depth
  const col = rgb(p.color ?? '#ffffff'), alpha = p.alpha ?? 1, size = p.size ?? 2, [t0, t1] = p.taper ?? [1, 0]
  const out = writer(counts.reduce((s, n) => s + n, 0))
  for (const [c, [e, n]] of cols.entries()) {
    for (let i = 0; i < counts[c]; i++) {
      const h = random()
      const u = j ? e + gauss() * j : e, v = j ? n + gauss() * j : n
      out.put(env.place(u, v, top ? top + (depth - top) * h : depth * h), col, size, alpha * (t0 + t1 * h))
    }
  }
  return out.done()
}
