// cluster: a Gaussian knot of grains (an interaction point, a quark).
//
//   at: [u, v], y: 0, sigma: s or [su, sv, sy], count, color, alpha: 1, size: 2
// Per grain: u + gauss() · su, v + gauss() · sv, y + gauss() · sy.
import { writer } from '../grainset.js'
import { rgb } from '../color.js'

export default function cluster(p, { gauss }, env) {
  const n = env.count(p.count), [cu, cv] = p.at, y = p.y ?? 0
  const [su, sv, sy] = Array.isArray(p.sigma) ? p.sigma : [p.sigma, p.sigma, p.sigma]
  const col = rgb(p.color ?? '#ffffff'), alpha = p.alpha ?? 1, size = p.size ?? 2
  const out = writer(n)
  for (let i = 0; i < n; i++) out.put(env.place(cu + gauss() * su, cv + gauss() * sv, y + gauss() * sy), col, size, alpha)
  return out.done()
}
