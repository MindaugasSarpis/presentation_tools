// points: grains at the places of a data file's records (a bake's output on the visuals-data release, inputs.js),
// in groups: each record names its group in a byte, and a group says how its grains look (the look's program reads
// the groups: looks/crisp.js). A lower tier keeps a group's grains whose rank is under the tier's threshold.
//
//   from: <input>.records
//   record: { lonlat: int16, per: 100, bytes: 4 }   each record: lon, lat (int16, little-endian, degrees × per), then
//                                    `bytes` bytes, kept per grain as the look's `aK` (as globe 2.0.0's builder did)
//   group: { byte: 0, mod: 8 }       a record's group: that byte mod `mod`
//   rank: 3                          the byte that orders the thinning
//   ranks: { of: 256, area: [256, 256, 100, 44], line: [256, 256, 64, 32] }   tier k keeps a grain whose rank is
//                                    under the threshold of its group's `thin` class (line or area) at k
//   groups: { <name>: { kind, thin?: line | area, overlap?: line | area | none, size, alpha, … } }   kind: the group
//                                    byte's value; a record of no group is not drawn. thin defaults to overlap's class
//                                    (none: area). The rest is the look's (looks/crisp.js)
//
// Counts: a group's grains kept at the tier go through env.count once (the engine's rule: a form asks env.count for
// every group's count); a part of rank-thinned points takes `thin: false`, so env.count gives the count back as is,
// and a group keeps the first that many of its records in the file's order.
//
// The grain: its place as a unit vector (sphere.js dir: lon / per, lat / per in degrees, in that order of operations,
// the builder's numbers bit for bit), its bytes, its group's colour, size and alpha (for the lock and the export; the
// look works them out in its shader from the bytes). No randomness; motion `surface`.
import { MOTION } from '../grainset.js'
import { rgb } from '../color.js'
import { D2R } from '../sphere.js'

export const thinClass = (g) => g.thin ?? (g.overlap === 'line' ? 'line' : 'area')

export default function points(p, _rng, env) {
  const rec = p.from
  if (!rec || !(rec.bytes instanceof Uint8Array)) throw new Error('points: `from` is not a data file\'s records (<input>.records)')
  const { lonlat, per = 1, bytes: nb = 0 } = p.record || {}
  if (lonlat !== 'int16') throw new Error(`points: record.lonlat '${lonlat}' is not int16`)
  if (rec.stride < 4 + nb) throw new Error(`points: a record of ${rec.stride} bytes cannot hold lon, lat and ${nb} bytes`)
  const gb = p.group?.byte ?? 0, mod = p.group?.mod ?? 256, rb = p.rank
  const groups = new Map(Object.entries(p.groups || {}).map(([name, g]) => [g.kind, { name, ...g, cls: thinClass(g) }]))
  const tier = env.tier ?? 0, of = p.ranks?.of ?? 256
  const limit = { area: p.ranks?.area?.[tier] ?? of, line: p.ranks?.line?.[tier] ?? of }
  const dv = new DataView(rec.bytes.buffer, rec.bytes.byteOffset + rec.offset, rec.count * rec.stride)
  const at = (i, k) => dv.getUint8(i * rec.stride + 4 + k)
  const kept = new Map([...groups.keys()].map((k) => [k, 0]))
  const pass = (i) => { const g = groups.get(at(i, gb) % mod); return g && !(rb != null && at(i, rb) >= limit[g.cls]) ? g : null }
  for (let i = 0; i < rec.count; i++) { const g = pass(i); if (g) kept.set(g.kind, kept.get(g.kind) + 1) }
  const allow = new Map([...kept].map(([k, n]) => [k, env.count(n)]))
  const keep = []
  for (let i = 0; i < rec.count; i++) {
    const g = pass(i)
    if (!g || allow.get(g.kind) <= 0) continue
    allow.set(g.kind, allow.get(g.kind) - 1)
    keep.push(i)
  }
  const n = keep.length
  const set = {
    count: n, position: new Float32Array(3 * n), color: new Float32Array(3 * n), size: new Float32Array(n), alpha: new Float32Array(n),
    seed: new Float32Array(n), motion: new Uint8Array(n).fill(MOTION.surface), m: new Float32Array(4 * n),
    extra: { aK: { size: nb, array: new Uint8Array(nb * n) } }, ownSeeds: true,
  }
  const colors = Object.fromEntries(Object.entries(p.colors || {}).map(([k, c]) => [k, rgb(c)]))
  const K = set.extra.aK.array
  keep.forEach((i, j) => {
    const o = i * rec.stride
    // as globe 2.0.0: getInt16 / 100 * D2R, then cos(b) · sin(a), sin(b), cos(b) · cos(a)
    const a = dv.getInt16(o, true) / per * D2R, b = dv.getInt16(o + 2, true) / per * D2R, cb = Math.cos(b)
    set.position[3 * j] = cb * Math.sin(a); set.position[3 * j + 1] = Math.sin(b); set.position[3 * j + 2] = cb * Math.cos(a)
    for (let k = 0; k < nb; k++) K[nb * j + k] = dv.getUint8(o + 4 + k)
    const g = groups.get(at(i, gb) % mod)
    const c = colors[g.color ?? 'base'] || [1, 1, 1]
    set.color.set(c, 3 * j)
    set.size[j] = typeof g.size === 'number' ? g.size : g.size?.at ?? 1
    set.alpha[j] = (g.alpha ?? 1) * (g.gain ?? 1)
  })
  return set
}
