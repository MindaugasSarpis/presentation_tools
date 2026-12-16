// Camera path generators (design §3.4): a preset's `path` may be { recipe, … } instead of keys; the compiler expands
// it into the library's explicit keys [[t, { at, dist, yaw, pitch }], …], so the stage and every verb read presets
// as before. Keys are evenly spaced in time (the stage's curve goes through them at an even pace and takes no account
// of their times); every number is rounded to 3 decimals, as the library's presets are.
//
//   ease-out { from, to, over, keys: 20, lead: 0 }   from → to, slowing to rest: pose(u) = from + (to − from)·(1 − (1 − u)³)
//              at u = i/keys. lead > 0: a first key `lead` s before `from` on the same line at the start's speed, both
//              at 0 s (the stage starts on the second; the first gives the curve its speed there: a clip's hand-off)
//   dolly    { from, to, over, keys: 12 }            from → to, smoothstep (at rest at both ends)
//   orbit    { around, deg, period, keys: 24 }       yaw from around's to around's + deg over period, at its at/dist/pitch
//   journey  { stops: [a, b, …], over: 4, dwell: 2, keys: 6 }   stop to stop, smoothstep legs of `over` s, held `dwell` s
//              at each stop (the keys repeated)
// from, to, around and stops name presets of the same spec (or give { at, dist, yaw, pitch }). The preset's own
// at/dist/yaw/pitch become the path's last pose unless it sets them.
const r3 = (x) => Math.round(x * 1000) / 1000
const POSE = ['dist', 'yaw', 'pitch']

export function poseOf(ref, presets, what = 'path') {
  const p = typeof ref === 'string' ? presets[ref] : ref
  if (!p) throw new Error(`${what}: no preset '${ref}'`)
  if (p.path && !Array.isArray(p.path)) throw new Error(`${what}: '${ref}' has a generated path itself; name a preset with a pose`)
  for (const k of POSE) if (typeof p[k] !== 'number') throw new Error(`${what}: '${typeof ref === 'string' ? ref : 'the pose'}' has no ${k}`)
  return { at: p.at ? [...p.at] : [0, 0, 0], dist: p.dist, yaw: p.yaw, pitch: p.pitch }
}
const mix = (A, B, w) => ({ at: A.at.map((a, i) => r3(a + (B.at[i] - a) * w)), dist: r3(A.dist + (B.dist - A.dist) * w), yaw: r3(A.yaw + (B.yaw - A.yaw) * w), pitch: r3(A.pitch + (B.pitch - A.pitch) * w) })
const smooth = (u) => u * u * (3 - 2 * u)

export function expandPath(gen, presets, what = 'path') {
  const { recipe } = gen
  if (recipe === 'ease-out' || recipe === 'dolly') {
    const A = poseOf(gen.from, presets, what), B = poseOf(gen.to, presets, what)
    const n = gen.keys ?? (recipe === 'ease-out' ? 20 : 12), dt = gen.over / n
    const ease = recipe === 'ease-out' ? (u) => 1 - (1 - u) ** 3 : smooth
    const keys = []
    if (recipe === 'ease-out' && gen.lead > 0) keys.push([0, mix(A, B, -3 * gen.lead / gen.over)])
    keys.push([0, mix(A, B, 0)])
    for (let i = 1; i <= n; i++) keys.push([r3(i * dt), mix(A, B, ease(i / n))])
    return keys
  }
  if (recipe === 'orbit') {
    const A = poseOf(gen.around, presets, what), n = gen.keys ?? 24
    return Array.from({ length: n + 1 }, (_, i) => [r3(i * gen.period / n), { at: A.at.map(r3), dist: r3(A.dist), yaw: r3(A.yaw + gen.deg * i / n), pitch: r3(A.pitch) }])
  }
  if (recipe === 'journey') {
    const stops = gen.stops.map((s) => poseOf(s, presets, what)), n = gen.keys ?? 6, over = gen.over ?? 4, dwell = gen.dwell ?? 2
    const dt = over / n, hold = Math.round(dwell / dt)
    const poses = [mix(stops[0], stops[0], 0)]
    for (let k = 0; k < hold; k++) poses.push(poses[0])
    for (let s = 1; s < stops.length; s++) {
      for (let i = 1; i <= n; i++) poses.push(mix(stops[s - 1], stops[s], smooth(i / n)))
      for (let k = 0; k < hold; k++) poses.push(poses.at(-1))
    }
    return poses.map((p, i) => [r3(i * dt), { ...p, at: [...p.at] }])
  }
  throw new Error(`${what}: no recipe '${recipe}'`)
}

// Every preset with its generated path expanded (explicit paths and presets without one as they are).
export function expandPresets(presets) {
  const out = {}
  for (const [id, p] of Object.entries(presets)) {
    if (!p.path || Array.isArray(p.path)) { out[id] = p; continue }
    const path = expandPath(p.path, presets, `presets.${id}.path`), last = path.at(-1)[1]
    const { path: _gen, ...rest } = p
    out[id] = { at: rest.at ?? last.at, dist: rest.dist ?? last.dist, yaw: rest.yaw ?? last.yaw, pitch: rest.pitch ?? last.pitch, ...rest, path }
  }
  return out
}
