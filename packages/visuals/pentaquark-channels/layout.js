// pentaquark-channels: where each channel stands (the builder's towers and the labels' places), from the table.
import table from './input/channels.json'

// where each channel stands: → { towers: [{ id, status, x, z, row, col }], rows: [{ system, x, z }], size: [w, d] }
export function layout(o = {}) {
  const [dx, dz] = o.pitch || [1.9, 2.15]
  const fams = table.families, cols = Math.max(...fams.map((f) => f.channels.length))
  const w = (cols - 1) * dx, d = (fams.length - 1) * dz
  const towers = [], rows = []
  fams.forEach((f, r) => {
    const z = -d / 2 + r * dz
    rows.push({ system: f.system, z, x: -w / 2 + ((r + 1) % 2) * (o.stagger ?? 0.5) * dx - (o.width ?? 0.8) * 0.5 - 0.6 })
    // every second row, from the back one, stands half a step to the right (bricks): seen from the front right a
    // tower leans up and to the left, away from the label of the row behind, which is then to its right
    const shift = ((r + 1) % 2) * (o.stagger ?? 0.5) * dx
    f.channels.forEach((c, k) => towers.push({ id: c.id, status: c.status, x: -w / 2 + k * dx + shift, z, row: r, col: k }))
  })
  return { towers, rows, size: [w, d] }
}
