// The orbit motion (design §3.3): a ring's grains going round in lanes (form ring, `motion: { orbit }`), a branch of the
// grain looks' vertex shader (looks/grain.js). m: [angle at t = 0, radial offset, height offset, direction ±1]; the
// part's orbit (set.orbit) is a slot (aSlot) of uOrbA, uOrbB.   motion(parts) → the branch for the look's orbiting parts
import { Vector4 } from 'three'
import { MOTION } from '../grainset.js'

export function motion(parts) {
  const n = parts.length, centred = parts.some((p) => p.set.orbit.centre[0] !== 0 || p.set.orbit.centre[1] !== 0)
  return {
    kind: MOTION.orbit, attributes: { aSlot: 'float', aM: 'vec4' },
    head: [`uniform vec4 uOrbA[${n}], uOrbB[${n}];   // radius, y, speed, -; centre x, z, flicker base, gain`],
    code: [
      'int k = int(aSlot + 0.5); vec4 o = uOrbA[k], q = uOrbB[k];',
      'float ang = aM.x + aM.w * o.z * uTime, r = o.x + aM.y;',
      centred ? 'p = vec3(q.x + r * cos(ang), o.y + aM.z, q.y - r * sin(ang));' : 'p = vec3(r * cos(ang), o.y + aM.z, -r * sin(ang));',
      'a = aAlpha * (q.z + q.w * fract(sin(aSeed * 91.7) * 43758.5));',
    ],
    uniforms: () => ({
      uOrbA: { value: parts.map(({ set: { orbit: b } }) => new Vector4(b.radius, b.y, b.speed, 0)) },
      uOrbB: { value: parts.map(({ set: { orbit: b } }) => new Vector4(b.centre[0], b.centre[1], b.flicker[0], b.flicker[1])) },
    }),
    arrays: (mine) => {   // each grain's slot (0 for one that does not orbit)
      const slot = new Float32Array(mine.reduce((s, p) => s + p.set.count, 0))
      let at = 0
      for (const p of mine) { const k = parts.indexOf(p); if (k >= 0) slot.fill(k, at, at + p.set.count); at += p.set.count }
      return { aSlot: [slot, 1] }
    },
  }
}
