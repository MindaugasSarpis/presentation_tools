// The small things a hand-written grain builder needs beside lib/grains.js: a seeded stream of numbers, points that
// are never culled, a geometry from named arrays. From the talks' route.js and grains.js (MasterTalk, Dec 2026),
// where each file carried its own copy and drew most of its numbers from Math.random().
import { BufferGeometry, BufferAttribute, Points } from 'three'

// mulberry32 from a whole-number seed: random() in [0, 1), gauss() a bell of about unit width (four draws, as the talks')
export function seeded(seed = 1) {
  let a = seed | 0
  const random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  const gauss = () => { let s = 0; for (let i = 0; i < 4; i++) s += random(); return (s - 2) / 1.2 }
  return { random, gauss }
}

// a number a deck gave, or the default where it is not a finite one (NaN, Infinity, a string, nothing)
export const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const coord = (x) => { const n = Number(x); return Number.isFinite(n) ? n : 0 }
export const at3 = (v) => [coord(v?.[0]), coord(v?.[1]), coord(v?.[2])]
// the grains the stage allows a form at a tier (ctx.budget), or tier 0's 300 000 where nothing says (a builder made
// outside a stage, a test)
export const budgetOf = (b) => (typeof b === 'number' && Number.isFinite(b) && b > 0 ? b : 300000)

export function points(geo, mat) { const p = new Points(geo, mat); p.frustumCulled = false; return p }

// attrs: { position?: Float32Array, <name>: [array, itemSize], … }; with no position, n points at the origin
export function geometry(n, attrs) {
  const geo = new BufferGeometry()
  geo.setAttribute('position', new BufferAttribute(attrs.position || new Float32Array(n * 3), 3))
  for (const [k, v] of Object.entries(attrs)) if (k !== 'position') geo.setAttribute(k, new BufferAttribute(v[0], v[1]))
  return geo
}
