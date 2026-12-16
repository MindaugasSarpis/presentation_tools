// nodes: places that light one after another, outward from a hub (the design's `sequence-light`, §3.8): LHCb's
// institutes lighting from CERN, the last place (Vilnius) after the others. One grain a node; a place with several
// is a tight sunflower of grains about it. The glow look (looks/glow.js) draws each with a core, a halo and the ring
// it throws as it lights, at its own second on the part's clock; the last place larger, with a slow beacon.
//
//   from: <input>.head.inst          a list of { p: [lon × per, lat × per], n?: count at the place, <last field>?, i?: names }
//   per: 100
//   hub: [lon, lat] | null           the sequence's origin; null: the first place a name of which matches `match`
//                                    (field `i`), else `at`
//   match: '\bCERN\b|…', at: [6.14, 46.2]
//   span: 4.2, power: 0.9            the other places light over `span` s by their distance from the hub: the k-th
//                                    of N at span · (k / max(1, N − 1)) ^ power
//   last: { field: v, after: 0.7 }   a place whose `field` is set lights `after` s after the span: the last
//   cluster: { radius: 0.0036, offset: 0.6, step: 0.05 }   a place's k-th grain: radius · √(k + offset) radians from
//                                    it at the golden angle k · GA + 1, lighting `step` · k s after the place
//   beacon: 3.8                      the last place's beacon period, s (held to at least 1.5)
//
// Per grain, in the places' order: its place (a unit vector), `aN` (its second, the place's count, 1 if last, a seed
// = random()), `m` (0, 0, 0, 1). As globe 2.0.0's institutes, the same numbers bit for bit. The count goes through
// env.count once (a part of nodes takes `thin: false`: every node is drawn; given fewer, the first places' grains).

import { MOTION } from '../grainset.js'
import { dir, angle } from '../sphere.js'

const GA = Math.PI * (3 - Math.sqrt(5))

// the places, the hub and each place's second: shared with `sparks`, which flies to each as it lights
export function lightOrder(p) {
  const per = p.per ?? 1, lastField = p.last?.field ?? 'last'
  const re = new RegExp(p.match ?? '\\bCERN\\b|European Organi[sz]')
  if (!Array.isArray(p.from)) throw new Error('nodes: `from` is not a list of places')
  const places = p.from.map((q) => ({ d: dir(q.p[0] / per, q.p[1] / per), n: q.n || 1, v: q[lastField] ? 1 : 0, hub: (q.i || []).some((s) => re.test(s)) }))
  const hubPlace = places.find((q) => q.hub)
  const hub = p.hub ? dir(...p.hub) : hubPlace ? hubPlace.d : dir(...(p.at ?? [6.14, 46.2]))
  const span = p.span ?? 4.2, last = span + (p.last?.after ?? 0.7)
  const others = places.filter((q) => !q.v).sort((a, b) => angle(hub, a.d) - angle(hub, b.d))
  others.forEach((q, k) => { q.start = span * Math.pow(k / Math.max(1, others.length - 1), p.power ?? 0.9) })
  for (const q of places) if (q.v) q.start = last
  return { places, hub, span, last }
}

export default function nodes(p, { random }, env) {
  const { places } = lightOrder(p)
  const radius = p.cluster?.radius ?? 0.0036, offset = p.cluster?.offset ?? 0.6, step = p.cluster?.step ?? 0.05
  const n = Math.min(env.count(places.reduce((s, q) => s + q.n, 0)), places.reduce((s, q) => s + q.n, 0))
  const set = {
    count: n, position: new Float32Array(3 * n), color: new Float32Array(3 * n).fill(1), size: new Float32Array(n), alpha: new Float32Array(n),
    seed: new Float32Array(n), motion: new Uint8Array(n).fill(MOTION.node), m: new Float32Array(4 * n),
    extra: { aN: { size: 4, array: new Float32Array(4 * n) } }, ownSeeds: true,
  }
  const N = set.extra.aN.array
  let j = 0
  for (const q of places) {
    // a place's institutes: a sunflower of grains about it (one: on the place)
    const e1 = Math.abs(q.d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0]
    const tx = [e1[1] * q.d[2] - e1[2] * q.d[1], e1[2] * q.d[0] - e1[0] * q.d[2], e1[0] * q.d[1] - e1[1] * q.d[0]], tl = Math.hypot(...tx)
    const ty = [q.d[1] * tx[2] - q.d[2] * tx[1], q.d[2] * tx[0] - q.d[0] * tx[2], q.d[0] * tx[1] - q.d[1] * tx[0]]
    for (let k = 0; k < q.n && j < n; k++, j++) {
      const rr = q.n > 1 ? radius * Math.sqrt(k + offset) : 0, ph = k * GA + 1
      const v = [0, 1, 2].map((c) => q.d[c] + (tx[c] / tl * Math.cos(ph) + ty[c] / tl * Math.sin(ph)) * rr), l = Math.hypot(...v)
      set.position[3 * j] = v[0] / l; set.position[3 * j + 1] = v[1] / l; set.position[3 * j + 2] = v[2] / l
      const s = random()
      N[4 * j] = q.start + step * k; N[4 * j + 1] = q.n; N[4 * j + 2] = q.v; N[4 * j + 3] = s
      set.seed[j] = s
      set.m[4 * j + 3] = 1
      set.size[j] = q.v ? 2.3 : 1; set.alpha[j] = q.v ? 0.85 : 0.26
    }
  }
  return set
}
