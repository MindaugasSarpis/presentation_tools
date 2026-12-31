// piles: where the spheres stand (plain functions: no three, no browser; the builder and the tests read them).
import { seeded, num, at3, budgetOf } from '../lib/form.js'

export const MAX_PILES = 8
export const MAX_N = 1e9   // the most spheres a pile may stand for (its points are held to the budget)

// The first n points of the face-centred cubic lattice (integer coordinates with an even sum, neighbours √2 apart),
// nearest the origin first; the points of one shell in a seeded random order, so a pile grows evenly. → Int16Array(3n)
export function fccShells(n, random) {
  const rho = Math.cbrt((3 * n) / (2 * Math.PI)) + 2
  const m = Math.ceil(rho), max = Math.ceil(rho * rho)
  const first = new Uint32Array(max + 2)
  for (let x = -m; x <= m; x++) for (let y = -m; y <= m; y++) for (let z = -m; z <= m; z++) {
    if ((x + y + z) & 1) continue
    const r2 = x * x + y * y + z * z
    if (r2 <= max) first[r2 + 1]++
  }
  for (let i = 1; i < first.length; i++) first[i] += first[i - 1]
  const total = first[max + 1], xyz = new Int16Array(total * 3), fill = first.slice()
  for (let x = -m; x <= m; x++) for (let y = -m; y <= m; y++) for (let z = -m; z <= m; z++) {
    if ((x + y + z) & 1) continue
    const r2 = x * x + y * y + z * z
    if (r2 > max) continue
    const k = fill[r2]++
    xyz[k * 3] = x; xyz[k * 3 + 1] = y; xyz[k * 3 + 2] = z
  }
  for (let r2 = 0; r2 <= max; r2++) {
    const lo = first[r2], hi = first[r2 + 1]
    for (let i = hi - 1; i > lo; i--) {
      const j = lo + Math.floor(random() * (i - lo + 1))
      for (let c = 0; c < 3; c++) { const t = xyz[i * 3 + c]; xyz[i * 3 + c] = xyz[j * 3 + c]; xyz[j * 3 + c] = t }
    }
  }
  return xyz.subarray(0, Math.min(n, total) * 3)
}

// The piles of an object: each pile's count, the points that draw it, its radius and its centre.
//   o: { balls: [{ n, color?, label?, above?, at?, grain?, merge? }], unit?: 0.1, anchor?: 0, gaps?: [], seed?: 7 }
//   budget: the points the stage allows a form at this tier (none said: 300 000). A pile's `grain` (default 1) is how
//   many spheres one drawn sphere stands for (cbrt(grain) times as wide, so the pile keeps its size); over the
//   budget, the piles of more than 2 000 points take a larger grain, all by one factor.
//   Every number is read through a finite check: a field that is not a finite number takes its default (n 1, grain
//   1, a gap 2, anchor 0), and a `merge.copiesAt` keeps only its [x, y, z] entries.
// → { unit, s (the lattice's step), rad (a sphere's radius), balls: [{ …ball, n, pts, gs, copies: [[x, y, z]] }],
//     R: [radius], C: [[x, y, z]], lattice (Int16Array, the longest pile's), total (points drawn) }
const triple = (c) => Array.isArray(c) && c.length >= 3 && [0, 1, 2].every((i) => typeof c[i] === 'number' && Number.isFinite(c[i]))
export function layout(o = {}, budget) {
  budget = budgetOf(budget)
  const unit = Number.isFinite(o.unit) && o.unit > 0 ? o.unit : 0.1, s = Math.SQRT2 * unit, rad = 0.9 * unit
  let balls = (Array.isArray(o.balls) ? o.balls : []).slice(0, MAX_PILES).map((x) => {
    x = x && typeof x === 'object' ? x : {}
    const n = Math.min(MAX_N, Math.max(1, Math.round(num(x.n, 1)))), grain = Math.min(MAX_N, Math.max(1, num(x.grain, 1)))
    const copies = Array.isArray(x.merge?.copiesAt) ? x.merge.copiesAt.filter(triple).map((c) => [c[0], c[1], c[2]]) : []
    return { ...x, n, grain, copies, pts: Math.max(1, Math.round(n / grain)) }
  })
  const count = (list) => list.reduce((a, x) => a + (x.n > 1 ? x.pts : 0), 0)
  if (count(balls) > budget) {
    const small = balls.reduce((a, x) => a + (x.n > 1 && x.pts <= 2000 ? x.pts : 0), 0), large = count(balls) - small
    const k = large > 0 ? Math.max(1, large / Math.max(1, budget - small)) : 1
    balls = balls.map((x) => (x.n > 1 && x.pts > 2000 ? { ...x, grain: x.grain * k, pts: Math.max(1, Math.round(x.n / (x.grain * k))) } : x))
  }
  balls = balls.map((x) => ({ ...x, gs: Math.cbrt(x.grain) }))
  const NB = balls.length
  const lattice = NB ? fccShells(Math.max(...balls.map((x) => x.pts)), seeded(Number.isFinite(o.seed) ? o.seed : 7).random) : new Int16Array(0)
  const R = balls.map(({ pts, gs }) => { const j = (pts - 1) * 3; return (Math.hypot(lattice[j], lattice[j + 1], lattice[j + 2]) * s + unit) * gs })
  // side by side along x, pile `anchor` at the origin, unless a pile says where it stands (`at`)
  const gaps = Array.isArray(o.gaps) ? o.gaps : [], gap = (i) => num(gaps[i], 2)
  const A = Math.min(Math.max(0, Math.round(num(o.anchor, 0))), Math.max(0, NB - 1)), cx = new Array(NB).fill(0)
  for (let b = A + 1; b < NB; b++) cx[b] = cx[b - 1] + R[b - 1] + gap(b - 1) + R[b]
  for (let b = A - 1; b >= 0; b--) cx[b] = cx[b + 1] - R[b + 1] - gap(b) - R[b]
  const C = balls.map((x, b) => (Array.isArray(x.at) ? at3(x.at) : [cx[b], 0, 0]))
  return { unit, s, rad, balls, R, C, lattice, total: count(balls) }
}

// Which piles a bus step shows: 0 none; k ≥ 1 the piles 0 … k − 1; a list [i, j, …] exactly those.
export const wants = (step, b) => (Array.isArray(step) ? step.includes(b) : b < (Number(step) || 0))
