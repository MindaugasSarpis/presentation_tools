// ring: grains round a circle (a tunnel, a ring of detectors), dashed or not, with a jitter; with
// `motion: { orbit }` the grains go round it in lanes (the LHC's two beams).
//
//   centre?: [u, v], radius, y: 0, count, dash?: { count, duty }, jitter?: { radial, y }, color, alpha: 1, size: 2
//   motion: { orbit: { lap (s a round), lanes: [{ dir: ±1, color, offset }], trains?, bunched?, spread?,
//                      jitter?: { radial, y }, alpha?: 1, flicker?: [base, gain] } }
// Still, per grain: f = random() (a dash: (floor(f · count) + random() · duty) / count), angle f · 2π, then
// gauss() · radial, then gauss() · y. A jitter of 0 draws nothing.
// Orbit, grain i in lane i mod lanes: with trains, tr = floor(random() · trains), then random() < bunched puts it in
// train tr ((tr + 0.5 + gauss() · spread) / trains · 2π), else anywhere (random() · 2π); then gauss() · radial
// (its offset from the lane's), gauss() · y. The shader turns it at dir · 2π/lap rad/s; its alpha flickers per grain
// (base + gain · hash(seed)). An orbit lies in the object's xz plane: the frame must have east: x, north: -z.
import { writer, MOTION } from '../grainset.js'
import { rgb } from '../color.js'

export default function ring(p, { random, gauss }, env) {
  const n = env.count(p.count), c = p.centre ?? null, R = p.radius, y0 = p.y ?? 0
  const orbit = p.motion?.orbit
  const out = writer(n)
  if (orbit) {
    const lanes = orbit.lanes.map((l) => ({ ...l, c: rgb(l.color ?? '#ffffff') }))
    const trains = orbit.trains ?? 0, bunched = orbit.bunched ?? 0, spread = orbit.spread ?? 0
    const jr = orbit.jitter?.radial ?? 0, jy = orbit.jitter?.y ?? 0, alpha = orbit.alpha ?? 1, size = p.size ?? 2
    const centre = c ? env.place(c[0], c[1], 0) : [0, 0, 0], Ro = R * env.scale
    for (let i = 0; i < n; i++) {
      const lane = lanes[i % lanes.length]
      let ang
      if (trains) { const tr = Math.floor(random() * trains); ang = random() < bunched ? (tr + 0.5 + (spread ? gauss() * spread : 0)) / trains * Math.PI * 2 : random() * Math.PI * 2 }
      else ang = random() * Math.PI * 2
      const off = jr ? lane.offset + gauss() * jr : lane.offset, h = jy ? gauss() * jy : 0
      const r = Ro + off
      out.put([centre[0] + r * Math.cos(ang), y0 + h, centre[2] - r * Math.sin(ang)], lane.c, size, alpha, MOTION.orbit, [ang, off, h, lane.dir])
    }
    const set = out.done()
    set.orbit = { centre: [centre[0], centre[2]], radius: Ro, y: y0, speed: (2 * Math.PI) / orbit.lap, flicker: orbit.flicker ?? [1, 0] }
    return set
  }
  const jr = p.jitter?.radial ?? 0, jy = p.jitter?.y ?? 0, dash = p.dash
  const col = rgb(p.color ?? '#ffffff'), alpha = p.alpha ?? 1, size = p.size ?? 2
  for (let i = 0; i < n; i++) {
    let f = random(); if (dash) f = (Math.floor(f * dash.count) + random() * dash.duty) / dash.count
    const a = f * Math.PI * 2, rr = jr ? R + gauss() * jr : R
    const u = rr * Math.cos(a), v = rr * Math.sin(a)
    out.put(env.place(c ? c[0] + u : u, c ? c[1] + v : v, jy ? y0 + gauss() * jy : y0), col, size, alpha)
  }
  return out.done()
}
