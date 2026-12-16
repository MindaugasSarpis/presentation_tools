// arc-ends: a node at the far end of each solid arc of an `arc` part's arcs, which pulses as each packet lands
// (a dashed arc carries no packets: no node). Drawn by the glow look's node motion (looks/glow.js), on the arcs'
// clock.
//
//   from, arcs                       as the `arc` form's (the same list: arc.js arcsOf)
//
// Per solid arc, in order: its end (a unit vector), `aN` (0, 1, 0, seed = random()), `m` (1, delay, travel, period):
// globe 2.0.0's arc ends, bit for bit. The count goes through env.count once (`thin: false`: every end).

import { MOTION } from '../grainset.js'
import { arcsOf } from './arc.js'

export default function arcEnds(p, { random }, env) {
  const all = arcsOf(p).list.filter((a) => !a.dash), n = Math.min(env.count(all.length), all.length), ends = all.slice(0, n)
  const set = {
    count: n, position: new Float32Array(3 * n), color: new Float32Array(3 * n).fill(1), size: new Float32Array(n).fill(0.9), alpha: new Float32Array(n).fill(0.3),
    seed: new Float32Array(n), motion: new Uint8Array(n).fill(MOTION.node), m: new Float32Array(4 * n),
    extra: { aN: { size: 4, array: new Float32Array(4 * n) } }, ownSeeds: true,
  }
  ends.forEach((a, j) => {
    set.position.set(a.B, 3 * j)
    const s = random()
    set.extra.aN.array.set([0, 1, 0, s], 4 * j); set.seed[j] = s
    set.m.set([1, a.delay, a.travel, a.period], 4 * j)
  })
  return set
}
