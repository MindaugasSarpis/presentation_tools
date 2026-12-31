// cosmos: the web's grains, plain JS (no three.js, no page: the builder draws them, the tests read them).
//
// Provenance: cosmicWeb is MasterTalk's buildCosmos (talks/2026_00_00_MasterTalk/setup/cosmos.js @ outreach_talks
// e7647a8, 7 Dec 2026; itself Užsikrauk karjerai's setup/takeover.js lines 141–414 @ 9ee4187, 24 Oct 2026, made
// uniform on 4 and 7 Dec), unchanged in what it draws: the same random stream, so the same grains for the same
// sample and options. What changed in the copy: the name, `spacing` and `seed` as options a deck can set, the
// number of colours read from the sample as an option (`read`), and the default palette (MasterTalk's
// defaultSample) beside a palette a deck gives as colours.
//
// (The talk's comment, kept.) The frame shows one node of the web; the flight needs the web all round it. Nodes
// stand one a cell of a `spacing` lattice over a box round the frame, each jittered by up to 0.4 of a cell, so
// nodes and voids spread evenly; their masses run from 1 to 4; the frame's own knot (`hub`) is an ordinary node of
// mass 2. Each node is joined to its nearest neighbours by filaments, the richer ones to more. A filament is a
// bowed, slightly wavy strand, denser toward the nodes at its ends, inside a faint sheath of gas; the nodes are
// bright cuspy knots; warm clumps of gas sit along the strands. Colours are the sample's own: the cool ones for
// the strands and the knots (the brightest for the cores), the warm ones for the gas.
//
// Built in the frame of the camera the picture was made from (x right, y up, the camera at the origin looking
// down −z), in the stage's units; the builder places it. Each grain carries its kind (1 a strand or a knot,
// 0.35 haze, 0 warm gas: what a flare lights) and its distance from the hub (when a flare reaches it).
//
//   cosmicWeb(sample, { n, hub, box, spacing, seed, read }) → { n, pos, col, size, seed, kind, dist }
//     sample: { n, col: Float32Array(3n) linear 0..1, lum: Float32Array(n) } (the stage's sampleFrame, or
//     paletteSample below)
//   paletteSample(colors?) → a sample of a few colours (hex), or the default cool blues and warm orange

export const DEFAULTS = { hub: [0.5, 0.8, -34], box: [[-110, 90], [-62, 62], [-190, 30]], spacing: 24, seed: 7 }

export function mulberry(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const gaussR = (rnd) => { const u = Math.max(1e-9, rnd()), v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) }

// '#rrggbb' → [r, g, b] 0..1 (as written: the web's colours are a picture's, taken as they are); anything else null
const hex = (c) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(c).trim()); return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255) : null }

// A sample without a picture. No colours: cool blues and whites, a fifth warm orange (MasterTalk's defaultSample,
// the palette of the frame it stood in for). Colours: 2000 entries cycling through them, each at 0.55 to 1 of its
// light, so the strands (the dimmer cool ones) and the cores (the brightest) differ as with a picture.
export function paletteSample(colors = null) {
  const list = (Array.isArray(colors) ? colors : []).map(hex).filter(Boolean)
  const n = 2000, col = new Float32Array(n * 3), lum = new Float32Array(n)
  for (let k = 0; k < n; k++) {
    const l = (k % 97) / 97
    let c
    if (list.length) { const b = list[k % list.length], f = 0.55 + 0.45 * l; c = [b[0] * f, b[1] * f, b[2] * f] }
    else c = k % 5 === 0 ? [1, 0.55 + 0.2 * l, 0.25] : [0.55 + 0.4 * l, 0.65 + 0.3 * l, 1]
    col.set(c, k * 3); lum[k] = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
  }
  return { n, col, lum, uv: new Float32Array(n * 2) }
}

// The spacing a box takes: the one asked for, or the next one up that keeps the lattice to MAX_NODES. The search
// for each node's neighbours is nodes squared and runs on the page's own thread when the world is built: 360 nodes
// (the default) take 0.13 s, 3 000 half a second, 11 000 over three.
export const MAX_NODES = 3000
const cellsOf = (box, spacing) => box.map(([a, b]) => Math.max(1, Math.round((b - a) / spacing)))
export function spacingIn(box, spacing, max = MAX_NODES) {
  let sp = spacing
  while (cellsOf(box, sp).reduce((a, c) => a * c, 1) > max) sp *= 1.1
  return sp
}

export function cosmicWeb(s, { n = 300000, hub = DEFAULTS.hub, box = DEFAULTS.box, spacing: asked = DEFAULTS.spacing, seed = DEFAULTS.seed, read = 40000 } = {}) {
  const spacing = spacingIn(box, asked)
  const rnd = mulberry(seed)
  const cool = [], warm = []
  for (let k = 0; k < Math.min(s.n, read); k++) {
    const r = s.col[k * 3], g = s.col[k * 3 + 1], b = s.col[k * 3 + 2]
    ;(r > b * 1.05 ? warm : cool).push([s.lum[k], r, g, b])
  }
  cool.sort((a, b) => a[0] - b[0]); warm.sort((a, b) => a[0] - b[0])
  if (!cool.length) cool.push([1, 0.7, 0.8, 1])
  if (!warm.length) warm.push(...cool)
  const pick = (list, lo, hi) => list[Math.min(list.length - 1, Math.floor((lo + (hi - lo) * rnd()) * list.length))]
  const gvec = (sg) => [gaussR(rnd) * sg, gaussR(rnd) * sg, gaussR(rnd) * sg]
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  // (4 Dec 2026, the owner: "the web has a weird bulge, it should be more uniform") no falloff from the hub: every
  // strand and knot weighs the same wherever it stands
  const richness = () => 1
  // (7 Dec, the owner: "don't want this bulging here") the hub an ordinary node: mass 2, about the lattice's mean
  const nodes = [{ p: hub.slice(), m: 2, hub: true }]
  const cells = cellsOf(box, spacing)
  for (let ix = 0; ix < cells[0]; ix++) for (let iy = 0; iy < cells[1]; iy++) for (let iz = 0; iz < cells[2]; iz++) {
    const p = [ix, iy, iz].map((c, q) => { const [a, b] = box[q], w = (b - a) / cells[q]; return a + (c + 0.5 + 0.8 * (rnd() - 0.5)) * w })
    if (Math.hypot(p[0] - hub[0], p[1] - hub[1], p[2] - hub[2]) < spacing * 0.6) continue
    nodes.push({ p, m: 1 + 3 * Math.pow(rnd(), 1.5) })
  }
  const edges = [], seen = new Set()
  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[i], k = a.m > 2.5 ? 4 : a.m > 1.6 ? 3 : 2
    const near = []
    for (let j = 0; j < nodes.length; j++) {
      if (j === i) continue
      const b = nodes[j], d = Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2])
      if (d < spacing * 2.2) near.push([d, j])
    }
    near.sort((x, y) => x[0] - y[0])
    for (const [d, j] of near.slice(0, k)) {
      const key = i < j ? i * 100000 + j : j * 100000 + i
      if (seen.has(key)) continue
      seen.add(key)
      const b = nodes[j], un = [0, 1, 2].map((q) => (b.p[q] - a.p[q]) / d)
      let b1 = cross(un, [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]); const l1 = Math.hypot(...b1) || 1; b1 = b1.map((x) => x / l1)
      edges.push({ a, b, d, un, b1, b2: cross(un, b1), bow: (0.05 + 0.12 * rnd()) * d, wav: 0.035 * d * rnd(), ph: rnd() * 6.283, st: Math.sqrt(a.m * b.m) })
    }
  }
  const chooser = (items, wt) => {
    const cum = new Float64Array(items.length + 1)
    items.forEach((it, i) => { cum[i + 1] = cum[i] + Math.max(0, wt(it)) })
    return () => {
      const t = rnd() * cum[items.length]; let lo = 0, hi = items.length - 1
      while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid + 1] < t) lo = mid + 1; else hi = mid }
      return items[lo]
    }
  }
  const at = (e, f) => {
    const sn = Math.sin(Math.PI * f), bw = e.bow * sn, wv = e.wav * Math.sin(2 * Math.PI * f + e.ph)
    return [0, 1, 2].map((i) => e.a.p[i] + e.un[i] * e.d * f + e.b1[i] * bw + e.b2[i] * wv)
  }
  const mid = (e) => at(e, 0.5)
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n), sd = new Float32Array(n)
  const kind = new Float32Array(n), dist = new Float32Array(n)
  let m = 0
  const put = (q, c, sz, kd) => {
    if (m >= n) return
    pos[m * 3] = q[0]; pos[m * 3 + 1] = q[1]; pos[m * 3 + 2] = q[2]
    col[m * 3] = c[1]; col[m * 3 + 1] = c[2]; col[m * 3 + 2] = c[3]
    size[m] = sz; sd[m] = rnd(); kind[m] = kd
    dist[m] = Math.hypot(q[0] - hub[0], q[1] - hub[1], q[2] - hub[2]); m++
  }
  const want = { fil: Math.round(n * 0.52), node: Math.round(n * 0.18), haze: Math.round(n * 0.2) }
  const strandW = (e) => e.d * Math.pow(e.st, 1.3) * richness(mid(e))
  const pickE = chooser(edges, strandW)
  const filAt = []
  for (let got = 0; got < want.fil && edges.length; got++) {
    const e = pickE(), u = rnd(), wa = e.a.m / (e.a.m + e.b.m)
    const f = rnd() < wa ? 0.5 * Math.pow(u, 1.6) : 1 - 0.5 * Math.pow(u, 1.6)
    const sn = Math.sin(Math.PI * f)
    const o = gvec((0.08 + 0.05 * Math.min(4, e.st)) * (1.3 - 0.6 * sn))
    const q = at(e, f), r = [q[0] + o[0], q[1] + o[1], q[2] + o[2]]
    const hot = Math.min(1, e.st / 8)
    put(r, pick(cool, 0.45 + 0.35 * hot, 0.8 + 0.2 * hot), 0.9 * (0.7 + 0.6 * rnd()), 1)
    if ((got & 7) === 0) filAt.push(r)
  }
  const knots = nodes.filter((x) => !x.hub)
  const pickN = chooser(knots, (x) => Math.pow(x.m, 1.15) * richness(x.p))
  for (let got = 0; got < want.node && knots.length; got++) {
    const x = pickN(), sg = 0.35 * Math.pow(x.m, 0.45) * Math.pow(rnd(), 1.5)
    const o = gvec(sg)
    // (7 Dec) the knots' grains 0.6: small, so a knot reads as a tight bright cluster, not a bloom
    put([x.p[0] + o[0], x.p[1] + o[1], x.p[2] + o[2]], pick(cool, 0.7 + 0.1 * Math.min(1, x.m / 10), 1), 0.6 * (0.7 + 0.6 * rnd()), 1)
  }
  for (let got = 0; got < want.haze && edges.length; got++) {
    const e = pickE(), f = rnd(), o = gvec(0.8 + 0.12 * e.d * rnd())
    const q = at(e, f)
    put([q[0] + o[0], q[1] + o[1], q[2] + o[2]], pick(cool, 0.02, 0.45), 1.3 * (0.7 + 0.6 * rnd()), 0.35)
  }
  while (m < n && filAt.length) {
    const c0 = filAt[Math.floor(rnd() * filAt.length)], R = 0.5 + 1.3 * rnd() * rnd(), k = 30 + Math.floor(80 * rnd())
    const tint = pick(warm, 0.15, 0.95)
    for (let j = 0; j < k && m < n; j++) {
      const o = gvec(R * 0.55)
      put([c0[0] + o[0], c0[1] + o[1], c0[2] + o[2]], rnd() < 0.8 ? tint : pick(warm, 0.1, 0.9), 1.0 * (0.7 + 0.6 * rnd()), 0)
    }
  }
  return { n: m, nodes: nodes.length, strands: edges.length, pos: pos.subarray(0, m * 3), col: col.subarray(0, m * 3), size: size.subarray(0, m), seed: sd.subarray(0, m), kind: kind.subarray(0, m), dist: dist.subarray(0, m) }
}

// The object's fields over the defaults, each whole: a number where a number is read, a triple, a box of three
// [lo, hi] pairs with lo < hi. A slip in a deck takes the default in its place.
const num = (v, d, lo = -Infinity, hi = Infinity) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d)
const triple = (v, d) => (Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === 'number' && Number.isFinite(x)) ? v.slice() : d.slice())
export function fields(o = {}, d = {}) {
  const pose = o.pose && typeof o.pose === 'object' ? o.pose : {}, dp = d.pose || { at: [0, 0, 0], dist: 18, yaw: 0, pitch: 0 }
  const dbox = d.box || DEFAULTS.box
  const box = Array.isArray(o.box) && o.box.length === 3 && o.box.every((b) => Array.isArray(b) && b.length === 2 && b.every((x) => typeof x === 'number' && Number.isFinite(x)) && b[0] < b[1]) ? o.box.map((b) => b.slice()) : dbox.map((b) => b.slice())
  const fl = o.flare && typeof o.flare === 'object' ? o.flare : {}, dfl = d.flare || { speed: 40, rise: 0.6, fall: 6, gain: 0.6 }
  return {
    name: String(o.name ?? d.name ?? 'cosmos'),
    pos: triple(o.pos, [0, 0, 0]),
    src: typeof o.src === 'string' && o.src ? o.src : null,
    palette: Array.isArray(o.palette) ? o.palette : (d.palette ?? null),
    pose: { at: triple(pose.at, dp.at), dist: num(pose.dist, dp.dist, 0.1), yaw: num(pose.yaw, dp.yaw), pitch: num(pose.pitch, dp.pitch, -89, 89) },
    hub: triple(o.hub, d.hub || DEFAULTS.hub), box,
    spacing: num(o.spacing, d.spacing ?? DEFAULTS.spacing, 2), seed: Math.round(num(o.seed, d.seed ?? DEFAULTS.seed, 0, 4294967295)),
    n: Math.round(num(o.n, d.n ?? 280000, 1000, 600000)), size: num(o.size, d.size ?? 1, 0.05, 20), gain: num(o.gain, d.gain ?? 1.3, 0, 40),
    leave: { dist: num(o.leave?.dist, d.leave?.dist ?? 6, 0.01), angle: num(o.leave?.angle, d.leave?.angle ?? 0.15, 0.001) },
    flare: { speed: num(fl.speed, dfl.speed, 0.1), rise: num(fl.rise, dfl.rise, 0.01), fall: num(fl.fall, dfl.fall, 0.01), gain: num(fl.gain, dfl.gain, 0) },
  }
}
