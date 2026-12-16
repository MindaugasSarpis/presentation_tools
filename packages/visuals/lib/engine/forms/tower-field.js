// tower-field: a table's rows as a field of towers, one an item; a tower's height and colour say its class and
// nothing else. Each item stands on a tile (a faint fill and its outline); a class with a height has a tower (walls
// and a top, with their edges, every grain on a face with that face's normal); a class without one has grains
// stirring just over its tile. pentaquark-channels 1.0.0's builder, as a form: the same grains in the same order.
//
//   rows: [{ …, <items>: [{ <id>, <class>, … }] }]   an input path to the table's rows
//   items: channels   the key of a row's items     class: class   an item's class     ids: id   an item's field that names it
//   heights: { <class>: units }   a class not named stands no tower (its tile stirs)
//   colors: { <class>: '#rrggbb' } (default '#9cc4ff')   dim: { <class>: share of its colour's light }
//   dashed: [<class>, …]   classes whose tile's outline is dashed
//   pitch: [1.9, 2.15] (units between towers, between rows)   stagger: 0.5 (every second row, from the back one, this
//   share of a step to the right)   width: 0.8 (a tower's side)   size: 0.5   alpha: 0.9
//   from: [x, y, z] (where the tiles' grains fly in from; default to the right of the field, 2 up)
//   grains: { fill: 260, edge: 240 (a tile's), face: 950 (a unit of wall or top), rim: 420 (a unit of edge), stir: 520 }
//   light: [0.3, 0.18]: on a weaker tier each grain's size × thin^-0.3 and alpha × thin^-0.18, so the field keeps its
//   light (a grain's light goes as its area times alpha^2.2)
//
// The order it comes up in is the step's timeline (steps.js, scene.js revealOf): the entry that shows the part lands
// the tiles over its `over` s (a tile's delay: (row · 0.16 + col · 0.05) · max(over, 0.5) / 1.8, the far row first);
// each entry `<part>.where(class=a|b)` is a group, whose items' towers rise one after another in the table's order,
// `stagger` s apart (an item's delay: stagger × its place among the group's items).
//
// Per tower, in the table's order, the draws of 1.0.0: the tile's fill (random() for x, then z), its outline
// (s = random() · 4: the side and the place on it; a dashed class drops every second sixth), then with a height the
// walls (the side, the place across, the height), the top (x, z) and the edges (s = random() · run: the uprights,
// then the top's rim), else the stirring grains (x, z). A grain's m: [kind, group, delay, edge].
// Every count is env.count(n, factor) (n × thin × factor, rounded; the engine's tier cap runs the form once with it
// returning 0 to sum them): a tile's fill and outline, a tower's walls (face, 4 · width · height), top (face,
// width²) and edges (rim, their length), a stirring tile's grains. A dashed outline draws about half its count.
import { rgb } from '../color.js'
import { MOTION } from '../grainset.js'

const W0 = 0.8, PITCH = [1.9, 2.15], STAGGER = 0.5, LAND = 1.8
export const GRAINS = { fill: 260, edge: 240, face: 950, rim: 420, stir: 520 }

// Where each item stands and when it comes up. `reveal`: { land: { at, over }, groups: [{ classes, stagger }] } (scene.js
// revealOf); without one, every item rises at once with the tiles.
// → { items: [{ id, class, x, z, row, col, group, delay, tile, height, item }], rows: [{ x, z, row }], size: [w, d] }
export function layout(p, reveal = null) {
  const rows = Array.isArray(p.rows) ? p.rows : [], key = p.items ?? 'channels', cls = p.class ?? 'class', idk = p.ids ?? 'id'
  const [dx, dz] = p.pitch ?? PITCH
  const H = p.heights || {}, W = p.width ?? W0
  const list = (f) => (Array.isArray(f?.[key]) ? f[key] : [])
  const groups = reveal?.groups?.length ? reveal.groups : [{ classes: null, stagger: 0 }]
  const groupOf = (c) => { const g = groups.findIndex((x) => !x.classes || x.classes.includes(c)); if (g < 0) throw new Error(`class '${c}' is in no timeline entry's where(class=…)`); return g }
  const land = reveal?.land?.over ?? LAND
  const cols = Math.max(1, ...rows.map((f) => list(f).length))
  // a row with tall towers stands further from the row behind it: seen from the front and above, a tower's top
  // reaches back over the floor by about 0.6 of its height, and the row behind has its labels there
  const zs = []
  rows.forEach((f, r) => {
    const tall = Math.max(...list(f).map((c) => H[c[cls]] || 0))
    zs.push(r ? zs[r - 1] + dz + Math.max(0, 0.6 * tall - 0.05) : 0)
  })
  const w = (cols - 1) * dx, d = zs.at(-1) ?? 0
  const items = [], out = [], order = groups.map(() => 0)
  rows.forEach((f, r) => {
    const z = -d / 2 + zs[r]
    // every second row, from the back one, stands half a step to the right (bricks): seen from the front right a
    // tower leans up and to the left, away from the label of the row behind
    const shift = ((r + 1) % 2) * (p.stagger ?? STAGGER) * dx
    // the row's name: left of its first tile's front corner, clear of a tall first tower's wall
    out.push({ x: -w / 2 + shift - (p.width ?? W0) * 0.5 - 0.45, z: z + (p.width ?? W0) * 0.5, row: f })
    list(f).forEach((c, k) => {
      const group = groupOf(c[cls])
      items.push({
        id: String(c[idk]), class: c[cls], x: -w / 2 + k * dx + shift, z, row: r, col: k, group, delay: groups[group].stagger * order[group]++,
        // the tiles land row by row, from the far row on
        tile: (r * 0.16 + k * 0.05) * Math.max(land, 0.5) / 1.8, height: H[c[cls]] || 0, item: c,
      })
    })
  })
  return { items, rows: out, size: [w, d] }
}

// The places a label is pinned to: `<id>` at each tile's front edge, `row-<k>` at the left of each row.
export function anchors(p, reveal = null) {
  const L = layout(p, reveal), hw = (p.width ?? W0) / 2, out = {}
  for (const t of L.items) out[t.id] = [t.x, 0, t.z + hw + 0.04]
  L.rows.forEach((r, k) => { out[`row-${k}`] = [r.x, 0, r.z] })
  return out
}

export default function towerField(p, { random }, env) {
  const L = layout(p, env.reveal), W = p.width ?? W0, hw = W / 2, thin = env.thin
  const n0 = { ...GRAINS, ...(p.grains || {}) }, dashed = p.dashed || [], dim = p.dim || {}
  const col = {}
  const colour = (c) => (col[c] ||= rgb(p.colors?.[c] || '#9cc4ff').map((v) => v * (dim[c] ?? 1)))
  const pos = [], nrm = [], m = [], rgbs = []
  const put = (x, y, z, n, kind, group, delay, edge, c) => { pos.push(x, y, z); nrm.push(n[0], n[1], n[2]); m.push(kind, group, delay, edge); rgbs.push(c[0], c[1], c[2]) }
  for (const t of L.items) {
    const { group, delay } = t, c = colour(t.class), h = t.height, tileDelay = t.tile
    // the tile: a faint fill and its outline (a dashed class's outline is dashed)
    const nFill = env.count(n0.fill), nEdge = env.count(n0.edge)
    for (let i = 0; i < nFill; i++) put(t.x + (random() - 0.5) * W, 0, t.z + (random() - 0.5) * W, [0, 1, 0], 0, group, tileDelay, 0, c.map((v) => v * 0.55))
    for (let i = 0; i < nEdge; i++) {
      const s = random() * 4, k = Math.floor(s), f = (s - k - 0.5) * W
      const [x, z] = k === 0 ? [f, -hw] : k === 1 ? [hw, f] : k === 2 ? [f, hw] : [-hw, f]
      if (dashed.includes(t.class) && Math.floor((s - k) * 6) % 2) continue
      put(t.x + x, 0, t.z + z, [0, 1, 0], 0, group, tileDelay, 1, c)
    }
    if (h > 0) {
      // the walls, the top, and their edges
      const nWall = env.count(n0.face, 4 * W * h), nTop = env.count(n0.face, W * W)
      for (let i = 0; i < nWall; i++) {
        const k = Math.floor(random() * 4), f = (random() - 0.5) * W, y = random() * h
        const [x, z, n] = k === 0 ? [f, -hw, [0, 0, -1]] : k === 1 ? [hw, f, [1, 0, 0]] : k === 2 ? [f, hw, [0, 0, 1]] : [-hw, f, [-1, 0, 0]]
        put(t.x + x, y, t.z + z, n, 1, group, delay, 0, c)
      }
      for (let i = 0; i < nTop; i++) put(t.x + (random() - 0.5) * W, h, t.z + (random() - 0.5) * W, [0, 1, 0], 1, group, delay, 0, c)
      const run = 4 * h + 4 * W, nE = env.count(n0.rim, run)
      for (let i = 0; i < nE; i++) {
        const s = random() * run
        if (s < 4 * h) {
          // an upright edge
          const k = Math.floor(s / h), y = s - k * h, sx = k % 2 ? 1 : -1, sz = k < 2 ? 1 : -1
          put(t.x + sx * hw, y, t.z + sz * hw, [0.7071 * sx, 0, 0.7071 * sz], 1, group, delay, 1, c)
        } else {
          // the top's rim
          const q = (s - 4 * h) / W, k = Math.min(3, Math.floor(q)), f = (q - k - 0.5) * W
          const [x, z, n] = k === 0 ? [f, -hw, [0, 0.7071, -0.7071]] : k === 1 ? [hw, f, [0.7071, 0.7071, 0]] : k === 2 ? [f, hw, [0, 0.7071, 0.7071]] : [-hw, f, [-0.7071, 0.7071, 0]]
          put(t.x + x, h, t.z + z, n, 1, group, delay, 1, c)
        }
      }
    } else {
      // no tower: grains stir just over the tile, lower than any step (height says class, and this one has none)
      const nStir = env.count(n0.stir)
      for (let i = 0; i < nStir; i++) put(t.x + (random() - 0.5) * W * 0.9, 0.02, t.z + (random() - 0.5) * W * 0.9, [0, 1, 0], 2, group, delay, 0, c)
    }
  }
  const n = pos.length / 3
  const [ls, la] = p.light ?? [0.3, 0.18]
  const size = (p.size ?? 0.5) * thin ** -ls, alpha = (p.alpha ?? 0.9) * thin ** -la
  const set = {
    count: n, position: Float32Array.from(pos), color: Float32Array.from(rgbs), size: new Float32Array(n).fill(size), alpha: new Float32Array(n).fill(alpha),
    seed: new Float32Array(n), motion: new Uint8Array(n).fill(MOTION.rise), m: Float32Array.from(m), normal: Float32Array.from(nrm),
  }
  const from = Array.isArray(p.from) && p.from.length === 3 && p.from.every(Number.isFinite) ? p.from : [L.size[0] / 2 + 3, 2, 0]
  set.rise = { from, groups: Math.max(1, env.reveal?.groups?.length || 0) }
  return set
}

// What the engine reads of a form besides its grains (scene.js): it comes up by the timeline's order, not by a fade
// (steps.js); its anchors and its layout (the labels, labels.js).
towerField.reveal = true
towerField.anchors = anchors
towerField.layout = layout
