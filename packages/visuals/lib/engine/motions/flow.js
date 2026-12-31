// The flow motion: light running along a line (form polylines, `motion: { flow }`): a linac's bunches, a transfer line's,
// a branch of the grain looks' vertex shader (looks/grain.js). The grains stand where the form put them; each one's
// alpha follows the bunches passing it, so a line of any shape (several segments, a jitter across) carries them.
// m: [f (the grain's share of the line's length, 0 at its first point), trains (bunches on the line at once),
//     rate (bunches passing a point a second, signed: + from the first point to the last), length (the share of the
//     spacing a bunch lights, 0..1)]. No uniform of its own: the look's uTime.
//   motion() → the branch
import { MOTION } from '../grainset.js'

export function motion() {
  return {
    kind: MOTION.flow, attributes: { aM: 'vec4' },
    code: [
      'float d = abs(fract(aM.x * aM.y - aM.z * uTime) - 0.5) * 2.0;',
      'p = position; a = aAlpha * (1.0 - smoothstep(aM.w * 0.5, aM.w, d));',
    ],
  }
}

// A grain's light at world time t, as the shader has it (the tests, a still's writer).
export function levelAt(m, t) {
  const x = m[0] * m[1] - m[2] * t, d = Math.abs(x - Math.floor(x) - 0.5) * 2
  const u = Math.min(1, Math.max(0, (d - m[3] * 0.5) / (m[3] - m[3] * 0.5 || 1e-9)))
  return 1 - u * u * (3 - 2 * u)
}
