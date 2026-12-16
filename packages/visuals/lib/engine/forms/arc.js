// arc: great-circle arcs from one place to others, lifted off the sphere, with packets of light travelling on them
// (the design's `arc` and `packets` forms, and the `packets-on-arcs` recipe, §3.8): globe's projects going out of
// Vilnius. A solid arc is a fine track that its first packet draws, then a packet with a tail leaves every `period`
// s; a dashed arc (a proposal) is a track of dashes that drift outward and carries no packets. Drawn by the glow
// look's travel motion (looks/glow.js) on the part's clock. The packets are this form's own, not a second part's:
// the builder drew each arc's track and then its packets from one random stream, and a migrated unit keeps them.
//
//   from: [lon, lat]
//   arcs: [{ to: [lon, lat], lift?: 0.16, side?: 0, dash?: false, delay?: k · 0.6, travel?: s, period?: 3.4, tail?: 9 }]
//                                    an arc to where it starts (under 2e-3 rad) is left out; k counts the others.
//                                    travel: max(0.2, given or 0.9 + 2 · (angle / 1.3) ^ 0.7) s; tail: min(0.5, tail° /
//                                    angle) of the arc; period: max(given, travel · (1 + tail) + 0.25)
//   track: { per: 14, min: 110, max: 1300, dash: 0.8, tiers: [1, 1, 0.7, 0.5] }   a track's grains: angle° · per,
//                                    within [min, max], times its tier factor; a dashed one has max(3, round(angle° /
//                                    dash)) dashes
//   packets: { count: 70, tiers: [1, 1, 0.75, 0.5] }
// Counts: each track's and each packet's through env.count(n, the tier factor) (the engine's rule); the part takes
// `thin: false`, so that is round(n × factor), the builder's count.
//
// Per arc, in order: its track's grains, then (a solid arc) its packet's, each with a seed = random(). A grain: from
// `from` (its place), to the arc's end (`aB`), `aP` (1 track | 2 packet, its place on the arc or its lag behind the
// head, lift, side), `aQ` (delay, travel, angle, seed), `aS` (track: spacing°, dashed, period, dashes | tail;
// packet: 0, 0, period, tail): globe 2.0.0's arcs, bit for bit.
//
// Anchors (pins): `arc<k>` the arc's highest point, `to<k>` its far end (radius × 1.006). Duration: the last arc's
// delay + travel, when its first packet is home.
import { MOTION } from '../grainset.js'
import { D2R, dir, angle } from '../sphere.js'
import { travelSet, putTravel } from './sparks.js'

export function arcsOf(p) {
  const from = dir(...(p.from ?? [25.28, 54.69]))
  const list = (Array.isArray(p.arcs) ? p.arcs : []).filter((arc) => angle(from, dir(...arc.to)) > 2e-3).map((arc, k) => {
    const B = dir(...arc.to), om = angle(from, B)
    const travel = Math.max(0.2, arc.travel ?? 0.9 + 2.0 * Math.pow(om / 1.3, 0.7))
    const tail = Math.min(0.5, (arc.tail ?? 9) * D2R / om)
    return { B, om, lift: arc.lift ?? 0.16, side: arc.side ?? 0, dash: arc.dash ? 1 : 0, delay: arc.delay ?? k * 0.6, travel, tail, period: Math.max(arc.period ?? 3.4, travel * (1 + tail) + 0.25) }
  })
  return { from, list }
}

// a point on an arc at s (0 at `from`, 1 at the end), as the look's shader places it, in radii (× R)
export function arcPoint(from, arc, s, R) {
  const so = Math.sin(arc.om), wa = Math.sin((1 - s) * arc.om) / so, wb = Math.sin(s * arc.om) / so, bell = Math.sin(Math.PI * s)
  const A = from, B = arc.B
  let nx = A[1] * B[2] - A[2] * B[1], ny = A[2] * B[0] - A[0] * B[2], nz = A[0] * B[1] - A[1] * B[0]
  const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl
  const x = A[0] * wa + B[0] * wb + nx * arc.side * bell, y = A[1] * wa + B[1] * wb + ny * arc.side * bell, z = A[2] * wa + B[2] * wb + nz * arc.side * bell
  const k = Math.min(1, Math.max(0, (arc.om - 0.3) / 0.7)), l = Math.hypot(x, y, z), h = (1.004 + arc.lift * Math.pow(bell, 0.85 + 0.6 * k * k * (3 - 2 * k))) * R / l
  return [x * h, y * h, z * h]
}

export default function arc(p, { random }, env) {
  const { from, list } = arcsOf(p)
  const per = p.track?.per ?? 14, lo = p.track?.min ?? 110, hi = p.track?.max ?? 1300, dashDeg = p.track?.dash ?? 0.8
  const tf = p.track?.tiers?.[env.tier ?? 0] ?? 1, np = p.packets?.count ?? 70, pf = p.packets?.tiers?.[env.tier ?? 0] ?? 1
  const plan = list.map((a) => ({ a, N: env.count(Math.max(lo, Math.min(hi, a.om / D2R * per)), tf), NP: a.dash ? 0 : env.count(np, pf) }))
  const set = travelSet(plan.reduce((s, x) => s + x.N + x.NP, 0))
  let i = 0
  for (const { a, N, NP } of plan) {
    for (let k = 0; k < N; k++, i++) {
      putTravel(set, i, from, a.B, [1, (k + 0.5) / N, a.lift, a.side], [a.delay, a.travel, a.om, random()], [a.om / D2R / N, a.dash, a.period, a.dash ? Math.max(3, Math.round(a.om / D2R / dashDeg)) : a.tail])
      set.size[i] = 1.8; set.alpha[i] = 0.8
    }
    for (let k = 0; k < NP; k++, i++) {
      putTravel(set, i, from, a.B, [2, Math.pow(k / (NP - 1), 1.4), a.lift, a.side], [a.delay, a.travel, a.om, random()], [0, 0, a.period, a.tail])
      set.size[i] = 3.6; set.alpha[i] = 1.25
    }
  }
  return set
}

arc.anchors = (p, _reveal, place) => {
  const R = place?.sphere?.radius ?? 1, { from, list } = arcsOf(p), out = {}
  list.forEach((a, k) => { out[`arc${k}`] = arcPoint(from, a, 0.5, R); out[`to${k}`] = a.B.map((x) => x * (R * 1.006)) })
  return out
}
arc.duration = (p) => arcsOf(p).list.reduce((m, a) => Math.max(m, a.delay + a.travel), 0)
