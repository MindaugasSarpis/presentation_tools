// Geometry recipes (docs/visual-engine/scienced-migration.md, "What the target needs" 8): a value `{ recipe: <name>,
// … }` in a spec's `let`, a part's parameters or a motion's track is worked out here into points, like an expression
// (expr.js evaluates the arguments first, so they may be references, expressions or other recipes). Pure JS.
// Ported from bubble-chamber's make_draft.py (1.0.0), number for number: the same operations in the same order, so a
// draft written from them holds make_draft.py's values once rounded (pyRound below, Python's round()).
//
//   polar    { r, deg, y }                         [r·cos a, y, r·sin a], a = deg·(π/180): the azimuth from +x toward +z
//   helix    { p0, heading, radius, charge, slope: 0, length: 3, radiusEnd, n: 20, byAngle: false, clip, reverse }
//            a charged track in a field along +y, stepped 2 mm at a time (make_draft.py track()): heading in degrees
//            from +x toward +z; a positive charge turns toward +z when heading +x; radiusEnd winds it into a spiral;
//            clip { radius, y: [lo, hi] } ends it where it leaves that cylinder; n points, evenly spaced by length
//            (or by the angle turned, byAngle); reverse: last point first
//   along    { path, fraction }                    the point a fraction of the way along a polyline
//   entry    { radius, y, z, inset: 0 }            where a line along +x at height y, depth z enters the cylinder of
//                                                  `radius` about the y axis, `inset` further in: [−√(r² − z²) + inset, y, z]
//   racetrack { y, z, half, radius, seam }         a stadium in the x-y plane at depth z, centred on x = 0, height y:
//                                                  half the straight run, the ends' radius; the seam at x = 0 on the
//                                                  bottom run, with points at ±seam on the straight runs
//   shift    { of, plus | minus }                  a point or a path moved by a vector (p + v, or p − v)
//   join     { paths: [path | point, …] }          one path from several, in order
//   affine   { of, rows: [[ax, ay, az, c] ×3] }    each output coordinate c + Σ a·p (a term with a = 0 is left out,
//                                                  a = ±1 adds ±p exactly): a path laid into another plane
//   extreme  { of, axis: 0|1|2, end: min|max }     the point of a path lowest (or highest) along an axis: the first such
//   orbit    { target, az, el, d }                 a camera's place d from target, az degrees from +z toward +x, el
//                                                  degrees up: [t + d·sin(az)·cos(el), t + d·sin(el), t + d·cos(az)·cos(el)],
//                                                  with az·π/180 (timepix-chip's and pet-scanner's build.mjs orbit(),
//                                                  ported in their order of operations)
//
// pyRound(x, digits) is Python's round(x, digits) for a float: the decimal nearest the double's exact value, a tie
// to the even digit, then the double nearest that decimal; −0 stays −0 (Python's round(-1e-17, 4) is -0.0).
// dist(a, b) is Python's math.dist (3.12 and later: vector_norm's scaled, compensated sum and its differential
// correction), so along() measures a polyline as make_draft.py did.

const D2R = Math.PI / 180   // Python's math.radians(x) is x · (π/180), not x · π / 180

const num = (v, what) => { if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`${what}: ${JSON.stringify(v)} is not a number`); return v }
const vec3 = (v, what) => { if (!Array.isArray(v) || v.length !== 3) throw new Error(`${what}: ${JSON.stringify(v)} is not [x, y, z]`); return v.map((x) => num(x, what)) }
const pathOf = (v, what) => { if (!Array.isArray(v) || !v.length || !Array.isArray(v[0])) throw new Error(`${what}: not a list of points`); return v.map((p, i) => vec3(p, `${what}[${i}]`)) }
const isPoint = (v) => Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === 'number')

// ---- Python's numbers ---------------------------------------------------------------------------------------

export function pyRound(x, digits) {
  if (typeof x !== 'number' || !Number.isFinite(x) || x === 0) return x
  const neg = x < 0, a = Math.abs(x)
  if (a < 1e-12) return neg ? -0 : 0   // far under half the last place of any rounding we take (digits ≤ 10)
  // the exact decimal value of the double: every double over 2^-48 has at most 100 digits after the point
  const s = a.toFixed(100), dot = s.indexOf('.')
  const head = s.slice(0, dot) + s.slice(dot + 1, dot + 1 + digits), rest = s.slice(dot + 1 + digits)
  let n = BigInt(head)
  if (rest[0] > '5' || (rest[0] === '5' && (/[1-9]/.test(rest.slice(1)) || n % 2n === 1n))) n += 1n
  const t = n.toString().padStart(digits + 1, '0')
  const dec = digits ? `${t.slice(0, -digits)}.${t.slice(-digits)}` : t
  return Number((neg ? '-' : '') + dec)
}

// x = m · 2^e with m in [0.5, 1) (C's frexp), for a finite x > 0
function frexpExp(x) {
  let e = Math.max(-1073, Math.floor(Math.log2(x)) + 1)
  while (x * 2 ** -e >= 1) e++
  while (x * 2 ** -e < 0.5) e--
  return e
}
// the exact product a·b as hi + lo (Dekker's split; CPython's dl_mul gives the same with or without an fma)
const SPLIT = 134217729   // 2^27 + 1
function twoProduct(a, b) {
  const hi = a * b
  const ca = SPLIT * a, ah = ca - (ca - a), al = a - ah
  const cb = SPLIT * b, bh = cb - (cb - b), bl = b - bh
  const lo = ((ah * bh - hi) + ah * bl + al * bh) + al * bl
  return { hi, lo }
}
const fastSum = (a, b) => { const hi = a + b; return { hi, lo: (a - hi) + b } }   // |a| ≥ |b|

// CPython's vector_norm (Modules/mathmodule.c, 3.12+), for finite values
function vectorNorm(vec, max) {
  if (max === 0 || vec.length <= 1) return max
  const scale = 2 ** -frexpExp(max)
  let csum = 1, frac1 = 0, frac2 = 0
  for (let x of vec) {
    x *= scale
    const pr = twoProduct(x, x), sm = fastSum(csum, pr.hi)
    csum = sm.hi; frac1 += pr.lo; frac2 += sm.lo
  }
  let h = Math.sqrt(csum - 1 + (frac1 + frac2))
  const pr = twoProduct(-h, h), sm = fastSum(csum, pr.hi)
  csum = sm.hi; frac1 += pr.lo; frac2 += sm.lo
  const x = csum - 1 + (frac1 + frac2)
  h += x / (2 * h)
  return h / scale
}
export function dist(p, q) {
  const d = p.map((x, i) => Math.abs(x - q[i]))
  return vectorNorm(d, Math.max(0, ...d))
}

// ---- the recipes --------------------------------------------------------------------------------------------

export function polar({ r, deg, y = 0 }) {
  const a = num(deg, 'polar.deg') * D2R
  return [num(r, 'polar.r') * Math.cos(a), num(y, 'polar.y'), r * Math.sin(a)]
}

export function helix({ p0, heading, radius, charge, slope = 0, length = 3, radiusEnd = null, n = 20, byAngle = false, clip = null, reverse = false }) {
  let [x, y, z] = vec3(p0, 'helix.p0')
  let th = num(heading, 'helix.heading') * D2R
  num(radius, 'helix.radius'); num(charge, 'helix.charge'); num(slope, 'helix.slope'); num(length, 'helix.length')
  if (!(Number.isInteger(n) && n >= 2)) throw new Error(`helix.n: ${n} is not a count of 2 or more`)
  const r2 = clip ? num(clip.radius, 'helix.clip.radius') * clip.radius : 0
  const [lo, hi] = clip ? clip.y.map((v) => num(v, 'helix.clip.y')) : [0, 0]
  const ds = 0.002
  let s = 0, turned = 0
  const dense = [[x, y, z]], key = [0]
  while (s < length) {
    const rad = radiusEnd == null ? radius : radius + (radiusEnd - radius) * s / length
    const dth = charge * ds / rad
    th += dth
    turned += Math.abs(dth)
    x += Math.cos(th) * ds
    z += Math.sin(th) * ds
    y += slope * ds
    s += ds
    if (clip && (x * x + z * z > r2 || !(lo < y && y < hi))) break
    dense.push([x, y, z])
    key.push(byAngle ? turned : s)
  }
  const out = []
  let j = 0
  for (let i = 0; i < n; i++) {
    const want = key.at(-1) * i / (n - 1)
    while (j < key.length - 1 && key[j] < want) j++
    out.push([...dense[j]])
  }
  return reverse ? out.reverse() : out
}

export function along({ path, fraction }) {
  const P = pathOf(path, 'along.path')
  num(fraction, 'along.fraction')
  const lengths = [0]
  for (let i = 1; i < P.length; i++) lengths.push(lengths[i - 1] + dist(P[i - 1], P[i]))
  const want = lengths.at(-1) * fraction
  for (let i = 1; i < P.length; i++) {
    if (lengths[i] >= want) {
      const t = (want - lengths[i - 1]) / Math.max(lengths[i] - lengths[i - 1], 1e-9)
      return [0, 1, 2].map((k) => P[i - 1][k] + (P[i][k] - P[i - 1][k]) * t)
    }
  }
  return [...P.at(-1)]
}

export function entry({ radius, y, z, inset = 0 }) {
  const r = num(radius, 'entry.radius'), Z = num(z, 'entry.z')
  return [-Math.sqrt(r * r - Z * Z) + num(inset, 'entry.inset'), num(y, 'entry.y'), Z]
}

export function racetrack({ y, z, half, radius, seam }) {
  for (const [k, v] of Object.entries({ y, z, half, radius, seam })) num(v, `racetrack.${k}`)
  const pts = [[0, y - radius, z], [seam, y - radius, z]]
  for (let k = 0; k < 9; k++) { const t = (-90 + 180 * k / 8) * D2R; pts.push([half + radius * Math.cos(t), y + radius * Math.sin(t), z]) }
  pts.push([seam, y + radius, z], [-seam, y + radius, z])
  for (let k = 0; k < 9; k++) { const t = (90 + 180 * k / 8) * D2R; pts.push([-half + radius * Math.cos(t), y + radius * Math.sin(t), z]) }
  pts.push([-seam, y - radius, z], [0, y - radius, z])
  return pts
}

export function shift({ of, plus, minus }) {
  if ((plus == null) === (minus == null)) throw new Error('shift: give plus or minus')
  const v = vec3(plus ?? minus, 'shift'), sign = plus != null ? 1 : -1
  const one = (p) => p.map((x, k) => (sign > 0 ? x + v[k] : x - v[k]))
  return isPoint(of) ? one(vec3(of, 'shift.of')) : pathOf(of, 'shift.of').map(one)
}

export function join({ paths }) {
  if (!Array.isArray(paths) || !paths.length) throw new Error('join.paths: a list of paths or points')
  return paths.flatMap((p, i) => (isPoint(p) ? [vec3(p, `join.paths[${i}]`)] : pathOf(p, `join.paths[${i}]`)))
}

export function affine({ of, rows }) {
  if (!Array.isArray(rows) || rows.length !== 3 || rows.some((r) => !Array.isArray(r) || r.length !== 4)) throw new Error('affine.rows: three rows [ax, ay, az, c]')
  const R = rows.map((r) => r.map((x) => num(x, 'affine.rows')))
  const one = (p) => R.map(([ax, ay, az, c]) => {
    let s = null
    for (const [a, x] of [[ax, p[0]], [ay, p[1]], [az, p[2]]]) {
      if (a === 0) continue
      const t = a === 1 ? x : a === -1 ? -x : a * x
      s = s == null ? t : s + t
    }
    return s == null ? c : c === 0 ? s : s + c
  })
  return isPoint(of) ? one(vec3(of, 'affine.of')) : pathOf(of, 'affine.of').map(one)
}

export function extreme({ of, axis, end = 'min' }) {
  const P = pathOf(of, 'extreme.of')
  if (![0, 1, 2].includes(axis)) throw new Error('extreme.axis: 0, 1 or 2')
  let best = P[0]
  for (const p of P) if (end === 'min' ? p[axis] < best[axis] : p[axis] > best[axis]) best = p
  return [...best]
}

export function orbit({ target, az, el, d }) {
  const t = vec3(target, 'orbit.target'), r = num(d, 'orbit.d')
  const a = num(az, 'orbit.az') * Math.PI / 180, e = num(el, 'orbit.el') * Math.PI / 180
  return [t[0] + r * Math.sin(a) * Math.cos(e), t[1] + r * Math.sin(e), t[2] + r * Math.cos(a) * Math.cos(e)]
}

export const GEOMETRY = { polar, helix, along, entry, racetrack, shift, join, affine, extreme, orbit }
