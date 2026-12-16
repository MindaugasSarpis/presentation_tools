// limb: grains on the rim of a sphere as the camera sees it (where its rays graze the sphere), a thin line and a
// faint glow beyond it. The grain holds only where on the rim it sits and how far out; the look places it each
// frame from the camera (looks/crisp.js), so it is the outline from any view.
//
//   count: 9000, share: 0.6 (on the line itself), depth: 0.0016 (the line's spread, radii), glow: { scale: 0.011,
//   cut: 0.985 } (the glow beyond: −ln(1 − cut · u) · scale radii out)
// Per grain, the builder's draws in its order: angle = random() · 2π, line = random() < share, height = line ?
// depth · random() : −ln(1 − cut · random()) · scale, then a brightness byte floor(random() · 256). Its place is
// (cos angle, sin angle, height); its bytes `aK` (4, brightness, line ? 255 : 0, 0), as globe 2.0.0's halo.
import { MOTION } from '../grainset.js'

export default function limb(p, { random }, env) {
  const n = env.count(p.count ?? 9000), share = p.share ?? 0.6, depth = p.depth ?? 0.0016
  const scale = p.glow?.scale ?? 0.011, cut = p.glow?.cut ?? 0.985
  const set = {
    count: n, position: new Float32Array(3 * n), color: new Float32Array(3 * n), size: new Float32Array(n).fill(p.size ?? 1.6), alpha: new Float32Array(n),
    seed: new Float32Array(n), motion: new Uint8Array(n).fill(MOTION.limb), m: new Float32Array(4 * n),
    extra: { aK: { size: 4, array: new Uint8Array(4 * n) } }, ownSeeds: true,
  }
  const K = set.extra.aK.array
  for (let i = 0; i < n; i++) {
    const th = random() * Math.PI * 2, line = random() < share, h = line ? depth * random() : -Math.log(1 - cut * random()) * scale
    set.position[3 * i] = Math.cos(th); set.position[3 * i + 1] = Math.sin(th); set.position[3 * i + 2] = h
    K[4 * i] = 4; K[4 * i + 1] = Math.floor(random() * 256); K[4 * i + 2] = line ? 255 : 0; K[4 * i + 3] = 0
    set.alpha[i] = line ? 0.8 : 0.45
  }
  return set
}
