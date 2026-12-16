// The rise motion (design §3.3 `reveal`: a grain's arrival time, for timelines): grains that come up in a timeline's
// order, by groups (form tower-field). pentaquark-channels 1.0.0's vertex shader, as a branch of the grain looks'
// (looks/grain.js): the same expressions, its timing constants now the timeline's. One rising part a look: its
// uniforms are the look's.
//
// A grain's m: [kind, group, delay, edge] (forms/tower-field.js); `position` is its place whole (y from the floor).
//   kind 0, a tile: its grains fly in from uFrom on an arc and settle, from uLand.x + its delay + 0.3·seed s, over
//          max(0.55·uLand.y, 0.4) s; faint in flight (they fly as one bunch: their light would add up to a flash).
//          Its light: uTile[group] = [before, after] its group's turn (eased over 1.2 s), e.g. [0.5, 1.25] for a
//          field that is faint until its turn; × (0.3 + 0.4·edge)
//   kind 1, a tower's wall or top: it grows from its tile from uAt[group] + delay, over uOver[group] s, brighter while
//          it does; lit by the look (uShade, uEdge, uKey: looks.js `tower`)
//   kind 2, a stirring grain (no tower): from its turn on, it rises a little over its tile and fades, again and again
// Uniforms: uT0 (when the timeline began, world s: the machine's out.t0), uLand (the landing entry's at, over), uAt[G],
// uOver[G], uTile[G] (each group's at, over, tile light), uFrom (the object's frame). The look must declare uShade,
// uEdge and uKey.
//   motion(part) → the branch of looks/grain.js for the part ({ set, reveal })
import { Vector2, Vector3 } from 'three'
import { MOTION } from '../grainset.js'

export const head = (groups) => [
  'uniform float uT0;',
  'uniform vec2 uLand;   // the entry that lands the tiles: at, over',
  `uniform float uAt[${groups}], uOver[${groups}];`,
  `uniform vec2 uTile[${groups}];`,
  'uniform vec3 uFrom;',
]

// p, a and size are set (position, aAlpha, aSize) before it runs
export const body = [
  'float e = uTime - uT0;',
  'int gi = int(aM.y + 0.5);',
  'float stage = uAt[gi];',
  'if (aM.x < 0.5) {',
  '  float el = e - uLand.x;',
  '  float k = ease((el - 0.3 * aSeed - aM.z) / max(uLand.y * 0.55, 0.4));',
  '  vec3 start = uFrom + (vec3(hash(aSeed * 3.1), hash(aSeed * 5.3), hash(aSeed * 7.7)) - 0.5) * 0.5;',
  '  p = mix(start, position, k) + vec3(0.0, 1.4 * sin(3.14159 * k) * (0.4 + 0.6 * aSeed), 0.0);',
  '  vec2 tl = uTile[gi];',
  '  float open = tl.x == tl.y ? tl.x : mix(tl.x, tl.y, smoothstep(0.0, 1.2, e - stage));',
  '  a *= smoothstep(0.35, 0.95, k) * open * (0.3 + 0.4 * aM.w);',
  '  size *= 0.8;',
  '} else if (aM.x < 1.5) {',
  '  float g = ease((e - stage - aM.z) / uOver[gi]);',
  '  p.y = position.y * g;',
  '  float rising = g * (1.0 - g) * 4.0;',
  '  vec3 nv = normalize(mat3(modelViewMatrix) * aN), v = normalize(-(modelViewMatrix * vec4(p, 1.0)).xyz);',
  '  float lit = abs(dot(aN, uKey));',
  '  a *= step(0.001, g) * mix(uShade, 1.0, lit) * mix(0.25, 1.0, smoothstep(0.0, 0.5, abs(dot(nv, v)))) * (1.0 + uEdge * aM.w) * (1.0 + 0.8 * rising);',
  '  size *= 1.0 - 0.2 * aM.w;',
  '} else {',
  '  float on = smoothstep(0.0, uOver[gi], e - stage - aM.z);',
  '  float u = fract(uTime * (0.10 + 0.08 * aSeed) + aSeed * 7.0);',
  '  p.y = position.y + u * (0.08 + 0.08 * aSeed);',
  '  a *= on * 0.9 * sin(3.14159 * u);',
  '  size *= 0.85;',
  '}',
]

// The uniforms' values for a rise part: its reveal (scene.js revealOf) and its set's `rise` ({ from, groups }).
// uT0 starts far in the past: a part shown with no timeline stands whole.
export function uniforms(reveal, rise, { Vector2, Vector3 }) {
  const groups = reveal?.groups?.length ? reveal.groups : [{ at: reveal?.land?.at ?? 0, over: 1.5, tile: [0.7, 0.7] }]
  return {
    uT0: { value: -1e5 },
    uLand: { value: new Vector2(reveal?.land?.at ?? 0, reveal?.land?.over ?? 1.8) },
    uAt: { value: groups.map((g) => g.at) },
    // a group's `over` as the shader divides by it: at least 1e-4 s (a spec's over: 0 rises at once, not NaN)
    uOver: { value: groups.map((g) => (g.over > 1e-4 ? g.over : 1e-4)) },
    uTile: { value: groups.map((g) => new Vector2(g.tile[0], g.tile[1])) },
    uFrom: { value: new Vector3(...rise.from) },
  }
}

export function motion(part) {
  return {
    kind: MOTION.rise, init: true, sized: true, attributes: { aM: 'vec4', aN: 'vec3' }, head: head(part.set.rise.groups), code: body,
    uniforms: () => uniforms(part.reveal, part.set.rise, { Vector2, Vector3 }),
    frame: (u, out) => { u.uT0.value = out.t0 ?? -1e5 },
  }
}
