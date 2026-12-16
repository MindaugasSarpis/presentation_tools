// disc-fill: a flat disc of grains (a faint sheet of ground under a scene).
//
//   centre?: [u, v], radius, count, y: 0, spread: even | gauss, color, alpha: 1, size: 2
// even: angle = random() · 2π, r = radius · √random() (evenly over the area); gauss: u, v = centre + gauss() · radius.
import { writer } from '../grainset.js'
import { rgb } from '../color.js'

export default function discFill(p, { random, gauss }, env) {
  const n = env.count(p.count), c = p.centre ?? null, R = p.radius, y = p.y ?? 0
  const col = rgb(p.color ?? '#ffffff'), alpha = p.alpha ?? 1, size = p.size ?? 2
  const out = writer(n)
  for (let i = 0; i < n; i++) {
    let u, v
    if (p.spread === 'gauss') { u = gauss() * R; v = gauss() * R }
    else { const a = random() * Math.PI * 2, r = R * Math.sqrt(random()); u = r * Math.cos(a); v = r * Math.sin(a) }
    out.put(env.place(c ? c[0] + u : u, c ? c[1] + v : v, y), col, size, alpha)
  }
  return out.done()
}
