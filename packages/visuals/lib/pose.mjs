// A preset in a deck's world: what a slide's `space:` takes. Pure, so node can hold it to account.
//   poseOf(preset, origin) → { at, dist, yaw, pitch, path? }
// `origin` is where the deck put the visual: its station's `pos` (plus the object's own, if it has one).
// A preset's `at` and each path key's own `at` (a pan) are relative to it; a key without one keeps the preset's.
//   stationOrigin(station, types) → [x, y, z] | null
// That origin from a station as the stage gives it (`space.station(id)`, rc.10: { pos, objects: [{ type, pos }] }):
// its pos plus the pos of its first object of one of the visual's types (its builders), or its pos alone.
const add = (a, b) => [(a?.[0] || 0) + (b?.[0] || 0), (a?.[1] || 0) + (b?.[1] || 0), (a?.[2] || 0) + (b?.[2] || 0)].map((x) => Math.round(x * 1000) / 1000)

export function poseOf(p, origin = [0, 0, 0]) {
  if (!p) return null
  const at = add(p.at, origin)
  const out = { at, dist: p.dist, yaw: p.yaw, pitch: p.pitch }
  if (p.path) out.path = p.path.map(([t, k]) => [t, { at: k.at ? add(k.at, origin) : at, dist: k.dist ?? p.dist, yaw: k.yaw ?? p.yaw, pitch: k.pitch ?? p.pitch }])
  return out
}

export function stationOrigin(station, types = []) {
  if (!station || !Array.isArray(station.pos)) return null
  const o = (station.objects || []).find((x) => types.includes(x?.type))
  return add(station.pos, o?.pos)
}
