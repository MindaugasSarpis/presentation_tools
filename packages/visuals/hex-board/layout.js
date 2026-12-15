// hex-board's layout: where every tile stands in every state. Pure (no three.js, no DOM): node holds it to
// account (test/hex-board.test.mjs), the builder draws it.
//
// The board is a honeycomb of flat-top hexagons (HexTeam's, outreach_talks talks/2026_12_02_LDFK/setup): a
// tile's `slot` is [column, row], odd columns half a row lower. Units are the stage's; x right, y up, z toward
// the viewer; the board's middle is the object's origin.
//
// A state is one of
//   { year }                 everyone whose `from` has come stands in their slot; whoever `left` by then is grey
//   { year, focus: [ids] }   those named come forward together as a compact group; the rest of the board steps
//                            back as one board, turned and dimmer
//   { year, part: true }     the board gives way: its tiles draw apart into a ring round the line the camera
//                            flies along, faces turned inward, to let it through
// plan(model, k, o, prev) → Map(id → { show, group, pos: [x, y, z], rot: [rx, ry, rz] (radians, order YXZ),
//                                      dim (the light it keeps, 0 … 1), grey (0 | 1) })

export const HEX = 0.8660254037844386

export function lattice(size, gap) {
  return { W: size, H: size * HEX, dx: size * 0.75 + gap, dy: size * HEX + gap }
}
const odd = (c) => ((c % 2) + 2) % 2 === 1
// a cell's middle on the lattice, y down (as the slots count)
const cell = (L, c, r) => [c * L.dx, r * L.dy + (odd(c) ? L.dy / 2 : 0)]

export function makeModel({ tiles, open = [], openFrom = Infinity, states, size = 2, gap = 0.108, until }) {
  const L = lattice(size, gap)
  const last = until ?? Math.max(...states.map((s) => s.year ?? -Infinity))
  const items = [
    ...tiles.map((m, i) => ({ id: String(m.id), i, open: false, from: m.from ?? -Infinity, left: m.left ?? Infinity, slot: m.slot, lead: !!m.lead })),
    ...open.map((s, k) => ({ id: `open-${k}`, i: tiles.length + k, open: true, from: openFrom, left: Infinity, slot: s, lead: false })),
  ]
  // the board is as wide and as high as the slots in use by `until` (HexTeam's `until`: one board for every slide)
  const used = items.filter((t) => t.from <= last)
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
  for (const t of used) { const [x, y] = cell(L, t.slot[0], t.slot[1]); x0 = Math.min(x0, x - L.W / 2); x1 = Math.max(x1, x + L.W / 2); y0 = Math.min(y0, y - L.H / 2); y1 = Math.max(y1, y + L.H / 2) }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2
  for (const t of items) { const [x, y] = cell(L, t.slot[0], t.slot[1]); t.home = [x - cx, -(y - cy), 0] }
  return { L, items, states, box: { w: x1 - x0, h: y1 - y0 } }
}

// n cells of the lattice as close together as they go, about their own middle: [[x, y (up)], …]
export function compactPatch(L, n) {
  if (n <= 0) return []
  const all = []
  for (let c = -5; c <= 5; c++) for (let r = -5; r <= 5; r++) { const [x, y] = cell(L, c, r); all.push({ c, r, x, y }) }
  // candidate middles: a cell, the point between two neighbours in a column, between two columns, and where three meet
  const mids = [[0, 0], [0, L.dy / 2], [L.dx / 2, L.dy / 4], [L.dx / 2, -L.dy / 4], [L.dx * 2 / 3, 0], [L.dx / 3, L.dy / 2]]
  let best = null
  for (const [mx, my] of mids) {
    const near = all.map((p) => ({ ...p, d: Math.hypot(p.x - mx, (p.y - my)) })).sort((a, b) => a.d - b.d || a.c - b.c || a.r - b.r).slice(0, n)
    const xs = near.map((p) => p.x), ys = near.map((p) => p.y)
    const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys)
    const bx = (Math.max(...xs) + Math.min(...xs)) / 2, by = (Math.max(...ys) + Math.min(...ys)) / 2
    const reach = Math.max(...near.map((p) => Math.hypot(p.x - bx, p.y - by)))
    // the tightest; of equals the wider one (a slide is wide)
    const score = reach + (h > w ? 0.35 * L.W : 0)
    if (!best || score < best.score - 1e-9) best = { score, cells: near.map((p) => [p.x - bx, -(p.y - by)]) }
  }
  return best.cells
}

// who takes which cell: the least total distance from where each stands (greedy, then swaps while one helps)
export function assign(refs, cells) {
  const n = refs.length, d = (i, j) => (refs[i][0] - cells[j][0]) ** 2 + (refs[i][1] - cells[j][1]) ** 2
  const of = new Array(n).fill(-1), taken = new Array(n).fill(false)
  const pairs = []
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) pairs.push([d(i, j), i, j])
  pairs.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2])
  for (const [, i, j] of pairs) if (of[i] < 0 && !taken[j]) { of[i] = j; taken[j] = true }
  for (let pass = 0, moved = true; moved && pass < 50; pass++) {
    moved = false
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
      if (d(a, of[b]) + d(b, of[a]) < d(a, of[a]) + d(b, of[b]) - 1e-9) { [of[a], of[b]] = [of[b], of[a]]; moved = true }
    }
  }
  return of
}

const rotY = (p, a) => { const c = Math.cos(a), s = Math.sin(a); return [c * p[0] + s * p[2], p[1], -s * p[0] + c * p[2]] }
const D2R = Math.PI / 180

export const LAYOUT_DEFAULTS = {
  // a focus: the group forward (its middle, and how near it comes: a small group nearer, so it reads as large),
  // the rest of the board back, to the side and turned toward the group
  // (`at` is where its middle shows on the board's own plane, seen from `eye` away: nearer, it stands closer in)
  front: { at: [-3.6, -0.3], z: [0, 1.6], full: 10, few: 4, eye: 9.6 },
  back: { pos: [5.1, 0.1, -3.8], yaw: 20 },
  dim: { back: 0.5, greyBack: 0.3 },
  // parted: three rings round the flight's line (radii across and up, depth)
  part: { rx: [6.4, 7.4, 8.4], ry: [3.9, 4.5, 5.1], z: [-1.2, -4.4, -7.6], lean: 0.62 },
  away: { z: -11, step: 1.5, rx: 0.5, ry: 0.36 },
}

// where a tile waits before its year: behind the board, on a ring, turned (HexTeam's `away`)
export function away(model, t, o = LAYOUT_DEFAULTS) {
  const a = (t.i * 137.5) * D2R, A = o.away
  const s = t.i % 2 ? 1 : -1, k = (50 + (t.i * 23) % 80) * D2R
  return { pos: [Math.cos(a) * model.box.w * A.rx, Math.sin(a) * model.box.h * A.ry, A.z - (t.i % 5) * A.step], rot: [0.5 * s * k, s * (Math.PI * 0.75 + k * 0.5), s * k * 0.6] }
}

export function plan(model, k, o = LAYOUT_DEFAULTS, prev = null) {
  const st = model.states[Math.max(0, Math.min(model.states.length - 1, k))]
  const out = new Map()
  const here = (t) => t.from <= st.year
  const focus = st.focus?.length && !st.part ? new Set(st.focus.map(String)) : null
  const front = new Map()
  let frontZ = 0
  if (focus) {
    const mem = model.items.filter((t) => here(t) && focus.has(t.id))
    const patch = compactPatch(model.L, mem.length)
    // each from where it stands: its cell in the group before, else its slot about the members' own middle
    const mx = mem.reduce((s, t) => s + t.home[0], 0) / (mem.length || 1), my = mem.reduce((s, t) => s + t.home[1], 0) / (mem.length || 1)
    const refs = mem.map((t) => { const p = prev?.get(t.id); return p?.group === 'front' ? p.cell : [(t.home[0] - mx) * 0.6, (t.home[1] - my) * 0.6] })
    const of = assign(refs, patch)
    mem.forEach((t, i) => front.set(t.id, patch[of[i]]))
    const F = o.front
    frontZ = F.z[0] + (F.z[1] - F.z[0]) * Math.max(0, Math.min(1, (F.full - mem.length) / Math.max(1, F.full - F.few)))
  }
  const present = model.items.filter(here)
  // parted: in order round the board's middle, so nobody crosses anybody on the way out
  const ring = new Map()
  if (st.part) {
    const by = present.slice().sort((a, b) => Math.atan2(a.home[1], a.home[0]) - Math.atan2(b.home[1], b.home[0]) || a.i - b.i)
    by.forEach((t, j) => ring.set(t.id, j))
  }
  for (const t of model.items) {
    const grey = t.left <= st.year ? 1 : 0
    if (!here(t)) { out.set(t.id, { show: 0, group: 'away', ...away(model, t, o), dim: 1, grey }); continue }
    if (st.part) {
      const P = o.part, n = present.length, j = ring.get(t.id), r = j % P.z.length
      const phi = -Math.PI + (2 * Math.PI * (j + 0.5)) / n
      const cx = Math.cos(phi), sy = Math.sin(phi)
      // the face turned in toward the line and a little toward the camera that comes down it
      const nx = -cx * P.lean, ny = -sy * P.lean, nz = Math.sqrt(Math.max(0, 1 - P.lean * P.lean))
      out.set(t.id, { show: 1, group: 'part', pos: [cx * P.rx[r], sy * P.ry[r], P.z[r]], rot: [-Math.asin(ny), Math.atan2(nx, nz), 0], dim: 1, grey })
      continue
    }
    if (focus) {
      if (front.has(t.id)) {
        const c = front.get(t.id)
        const k = (o.front.eye - frontZ) / o.front.eye
        out.set(t.id, { show: 1, group: 'front', cell: c, pos: [o.front.at[0] * k + c[0], o.front.at[1] * k + c[1], frontZ], rot: [0, 0, 0], dim: 1, grey })
      } else {
        const B = o.back, p = rotY(t.home, B.yaw * D2R)
        out.set(t.id, { show: 1, group: 'back', pos: [B.pos[0] + p[0], B.pos[1] + p[1], B.pos[2] + p[2]], rot: [0, B.yaw * D2R, 0], dim: grey ? o.dim.greyBack : o.dim.back, grey })
      }
      continue
    }
    out.set(t.id, { show: 1, group: 'board', pos: t.home.slice(), rot: [0, 0, 0], dim: 1, grey })
  }
  return out
}

// The wait (s) before a hidden board's first tiles fly in: `arrive`, for a slide whose camera is still panning to the
// board as the step is set (by the time the board is in frame the tiles would have seated). Only for a step from
// hidden (nothing standing) to a state, made while the world runs, forward: not when the board is built with its step
// on (`running` false), not when the camera jumped there (a direct entry stands at once), not on a back-step (the
// state is at or before the step the board last stood at, `lastShown`, before it was hidden).
export function arriveWait({ arrive = 0, running = false, hidden = false, to = 0, lastShown = 0, jumped = false } = {}) {
  if (!(arrive > 0) || !running || !hidden || jumped || to < 1) return 0
  return lastShown >= to ? 0 : arrive
}

