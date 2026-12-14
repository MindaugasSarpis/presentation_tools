// pentaquark-channels: where each channel stands and when it comes up (the builder's towers and the labels'
// places and turns), from the table. No imports: the builder and <PentaquarkChannelLabels> hand it the table
// (input/channels.json), and a test can read it plainly.

// the stage a status comes up in: 0 the known (a state or evidence), 1 the searched, 2 the open field
export const STAGE_OF = { observed: 0, evidence: 0, searched: 1, decay_seen: 2, unexplored: 2 }
export const STAGES = ['known', 'searched', 'open']
export const TIMING = { field: 1.8, known: 1.5, searched: 4.4, open: 6.2 }
// a tower's height by its status (units): low enough that a tower does not stand over the label of the row behind
export const HEIGHTS = { observed: 1.6, evidence: 1.05, searched: 0.45, decay_seen: 0.22, unexplored: 0 }

// where each channel stands: → { towers: [{ id, status, x, z, row, col, stage, delay }], rows: [{ system, x, z }],
// size: [w, d] }. `delay` (s) is the tower's turn within its stage: the known one by one in the table's order
// (Λb⁰ → J/ψ p K⁻ first), the others in a quick sweep.
export function layout(table, o = {}) {
  const [dx, dz] = o.pitch || [1.9, 2.15]
  const H = { ...HEIGHTS, ...(o.heights || {}) }
  const fams = table.families || [], cols = Math.max(1, ...fams.map((f) => f.channels.length))
  // a row with tall towers stands further from the row behind it: seen from the front and above, a tower's top
  // reaches back over the floor by about 0.6 of its height, and the row behind has its labels there
  const zs = []
  fams.forEach((f, r) => {
    const tall = Math.max(...f.channels.map((c) => H[c.status] || 0))
    zs.push(r ? zs[r - 1] + dz + Math.max(0, 0.6 * tall - 0.05) : 0)
  })
  const w = (cols - 1) * dx, d = zs.at(-1) ?? 0
  const towers = [], rows = [], order = [0, 0, 0]
  fams.forEach((f, r) => {
    const z = -d / 2 + zs[r]
    // every second row, from the back one, stands half a step to the right (bricks): seen from the front right a
    // tower leans up and to the left, away from the label of the row behind, which is then to its right
    const shift = ((r + 1) % 2) * (o.stagger ?? 0.5) * dx
    // the row's name: left of its first tile's front corner, clear of a tall first tower's wall
    rows.push({ system: f.system, z: z + (o.width ?? 0.8) * 0.5, x: -w / 2 + shift - (o.width ?? 0.8) * 0.5 - 0.45 })
    f.channels.forEach((c, k) => {
      const stage = STAGE_OF[c.status]
      towers.push({ id: c.id, status: c.status, x: -w / 2 + k * dx + shift, z, row: r, col: k, stage, delay: (stage === 0 ? 0.55 : 0.14) * order[stage]++ })
    })
  })
  return { towers, rows, size: [w, d] }
}

// how far each part has come up, `e` seconds after the step (0..1 each): the rows' names and the legend with the
// tiles (`field`), each channel's name with its own tower (`ids`), and each stage as a whole (its last tower's)
export function levelsAt(e, L, timing = {}) {
  const T = { ...TIMING, ...timing }
  const f = (t0, d) => Math.min(1, Math.max(0, (e - t0) / d))
  const ids = {}, out = { field: f(T.field * 0.6, 0.8), known: 1, searched: 1, open: 1, ids }
  for (const t of L.towers) {
    const k = STAGES[t.stage]
    ids[t.id] = f(T[k] + t.delay + 0.6, t.stage === 2 ? 1.4 : 1.0)
    out[k] = Math.min(out[k], ids[t.id])
  }
  return out
}

// the whole order has played, s after the step
export const span = (L, timing = {}) => { const T = { ...TIMING, ...timing }; return Math.max(T.field, ...L.towers.map((t) => T[STAGES[t.stage]] + t.delay)) + 2.4 }
