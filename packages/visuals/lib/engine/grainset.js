// A GrainSet: what a form makes, the one format the stage, the lock file and the Scienced export read.
// Pure JS, no three.js.
//
//   { count,
//     position Float32Array(3n)   the grain's place in the object's frame (a moving grain: its place at t = 0)
//     color    Float32Array(3n)   linear light (color.js)
//     size     Float32Array(n)    the look's size unit (the `grains` look: px at 72 units, times the frame scale)
//     alpha    Float32Array(n)
//     seed     Float32Array(n)    [0, 1): the look's twinkle; drawn by the engine after the form (scene.js)
//     motion   Uint8Array(n)      MOTION below
//     m        Float32Array(4n)   the motion's own numbers (orbit: angle at t = 0, radial offset, height offset, direction ±1)
//     orbit?   { centre: [x, z], radius, y, speed, flicker: [base, gain] }   a part's orbit (object frame; speed in rad/s)
//     flow?    { lap, trains, length, dir }   a part whose light runs along its lines (motion flow, motions/flow.js;
//                                  m: the grain's share of its line, trains, bunches a second (signed), a bunch's length)
//     normal?  Float32Array(3n)   the face a grain lies on (a lit look shades by it); m holds the motion's numbers
//     rise?    { from: [x, y, z], groups }   a part whose grains come up in a timeline's order (motion rise,
//                                  motions/rise.js; m: kind (0 a tile, 1 a tower's wall or top, 2 a stirring grain),
//                                  group (the timeline entry that raises it), delay (s within its entry), edge (1 on one))
//     extra?   { <attribute>: { size: 1..4, array } }   a form's own numbers per grain, for its look's program
//              (lib/engine/looks/: the globe's record bytes `aK`, an arc's far end `aB`, …); array a Float32Array or
//              a Uint8Array, size × count long. The stage uploads each under its name.
//     ownSeeds?  true: the form drew `seed` itself, in the order its builder drew them (scene.js leaves it)
//   }
//
// The lock file hashes a set's arrays in the order of ARRAYS, as their bytes (little-endian, as every machine the
// engine runs on stores them), then `normal` when the set has one, then its extra arrays by name. A set without
// normals and extras hashes as before.
export const MOTION = { still: 0, orbit: 1, rise: 2, surface: 3, limb: 4, travel: 5, node: 6, flow: 7 }
export const ARRAYS = ['position', 'color', 'size', 'alpha', 'seed', 'motion', 'm']

export function grainSet(n) {
  return {
    count: n,
    position: new Float32Array(3 * n), color: new Float32Array(3 * n), size: new Float32Array(n), alpha: new Float32Array(n),
    seed: new Float32Array(n), motion: new Uint8Array(n), m: new Float32Array(4 * n),
  }
}

// A writer for a form: put() grains in order, done() checks that the form wrote as many as it said.
export function writer(n) {
  const set = grainSet(n)
  let i = 0
  return {
    set,
    put(p, c, size, alpha, motion = 0, m = null) {
      if (i >= n) throw new Error(`a form wrote more than the ${n} grains it asked for`)
      set.position[3 * i] = p[0]; set.position[3 * i + 1] = p[1]; set.position[3 * i + 2] = p[2]
      set.color[3 * i] = c[0]; set.color[3 * i + 1] = c[1]; set.color[3 * i + 2] = c[2]
      set.size[i] = size; set.alpha[i] = alpha; set.motion[i] = motion
      if (m) { set.m[4 * i] = m[0]; set.m[4 * i + 1] = m[1]; set.m[4 * i + 2] = m[2]; set.m[4 * i + 3] = m[3] }
      i++
    },
    done() { if (i !== n) throw new Error(`a form wrote ${i} of the ${n} grains it asked for`); return set },
  }
}

// The sets of several parts as one (the stage draws a look's parts in one call, in the spec's order). A set
// without normals, beside one with, gets normals of 0. An extra attribute one set has and another lacks is zero for
// the other's grains; two sets that give the same name must agree on its size and kind of array.
export function concat(sets) {
  const n = sets.reduce((s, g) => s + g.count, 0), out = grainSet(n)
  if (sets.some((g) => g.normal)) out.normal = new Float32Array(3 * n)
  const extra = {}
  for (const g of sets) for (const [k, e] of Object.entries(g.extra || {})) {
    const have = extra[k]
    if (have && (have.size !== e.size || have.array.constructor !== e.array.constructor)) throw new Error(`concat: extra '${k}' is ${have.size} × ${have.array.constructor.name} in one set, ${e.size} × ${e.array.constructor.name} in another`)
    if (!have) extra[k] = { size: e.size, array: new e.array.constructor(e.size * n) }
  }
  let o = 0
  for (const g of sets) {
    out.position.set(g.position, 3 * o); out.color.set(g.color, 3 * o); out.size.set(g.size, o); out.alpha.set(g.alpha, o)
    out.seed.set(g.seed, o); out.motion.set(g.motion, o); out.m.set(g.m, 4 * o)
    if (g.normal) out.normal.set(g.normal, 3 * o)
    for (const [k, e] of Object.entries(g.extra || {})) extra[k].array.set(e.array, e.size * o)
    o += g.count
  }
  if (Object.keys(extra).length) out.extra = extra
  return out
}

// The bytes the lock file hashes, in a fixed order (an array's bytes as stored): ARRAYS, normal, then the extras by name.
export function setBytes(set) {
  const view = (a) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength)
  return [...[...ARRAYS, ...(set.normal ? ['normal'] : [])].map((k) => view(set[k])), ...Object.keys(set.extra || {}).sort().map((k) => view(set.extra[k].array))]
}
