// sparks: a spark from the hub to each place of a `nodes` part, arriving as the place lights (the second half of
// the design's `sequence-light`): a comet of grains along the surface, its head brightest, its tail a share of the
// way. Drawn by the glow look's travel motion (looks/glow.js) on the part's clock.
//
//   of: <nodes part>                 the places, the hub and the seconds are that part's (nodes.js lightOrder)
//   gain: 0.75                       0: no sparks (nothing drawn, nothing drawn from the random stream)
//   grains: [20, 48]                 a spark's grains (the last place's), times the part's tier factor
//   fly: [0.4, 1.0, 0.55]            seconds in flight: (a or the last's b) + c · √(angle / π)
//   tail: [0.05, 0.11, 0.9]          the tail, a share of the way: min(c, (a or the last's b) / angle)
//   lift: [0.012, 0.07], side: 0.05  the arc's lift a + b · angle / π (radii); its sideways bow (random() − ½) · side · angle
//
// Per place but the hub itself (angle under 0.004 rad), in the places' order: side = random() first, then for each of
// its NG grains a seed = random(). A grain: from the hub (its place), to the place (`aB`), `aP` (0, k / (NG − 1),
// lift, side), `aQ` (arrives at, flies, angle, seed), `aS` (0, 0, 0, tail): globe 2.0.0's sparks, bit for bit.
import { MOTION } from '../grainset.js'
import { angle } from '../sphere.js'
import { lightOrder } from './nodes.js'

export function travelSet(n, motion = MOTION.travel) {
  return {
    count: n, position: new Float32Array(3 * n), color: new Float32Array(3 * n).fill(1), size: new Float32Array(n), alpha: new Float32Array(n),
    seed: new Float32Array(n), motion: new Uint8Array(n).fill(motion), m: new Float32Array(4 * n), ownSeeds: true,
    extra: { aB: { size: 3, array: new Float32Array(3 * n) }, aP: { size: 4, array: new Float32Array(4 * n) }, aQ: { size: 4, array: new Float32Array(4 * n) }, aS: { size: 4, array: new Float32Array(4 * n) } },
  }
}
// grain i of a travel set: from A to B, with its aP, aQ, aS
export function putTravel(set, i, A, B, P, Q, S) {
  set.position.set(A, 3 * i); set.extra.aB.array.set(B, 3 * i)
  set.extra.aP.array.set(P, 4 * i); set.extra.aQ.array.set(Q, 4 * i); set.extra.aS.array.set(S, 4 * i)
  set.seed[i] = Q[3]
}

export default function sparks(p, { random }, env) {
  const gain = p.gain ?? 0.75
  if (!(gain > 0)) return travelSet(0)
  const { places, hub } = lightOrder(env.part(p.of))
  const [g0, g1] = p.grains ?? [20, 48], [f0, f1, f2] = p.fly ?? [0.4, 1.0, 0.55], [t0, t1, t2] = p.tail ?? [0.05, 0.11, 0.9]
  const [l0, l1] = p.lift ?? [0.012, 0.07], sw = p.side ?? 0.05
  const plan = []
  for (const q of places) {
    const om = angle(hub, q.d)
    if (om < 0.004) continue   // the hub itself
    plan.push({ q, om, NG: env.count(q.v ? g1 : g0) })
  }
  const set = travelSet(plan.reduce((s, x) => s + x.NG, 0))
  let i = 0
  for (const { q, om, NG } of plan) {
    const fly = (q.v ? f1 : f0) + f2 * Math.sqrt(om / Math.PI)
    const tail = Math.min(t2, (q.v ? t1 : t0) / om), lift = l0 + l1 * om / Math.PI, side = (random() - 0.5) * sw * om
    for (let k = 0; k < NG; k++, i++) {
      putTravel(set, i, hub, q.d, [0, k / (NG - 1), lift, side], [q.start, fly, om, random()], [0, 0, 0, tail])
      set.size[i] = 2.4 + (1 - 2.4) * (k / (NG - 1)); set.alpha[i] = gain * Math.pow(1 - k / (NG - 1), 1.5)
    }
  }
  return set
}
