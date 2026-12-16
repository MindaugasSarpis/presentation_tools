// The `crisp` look (design §3.3): a small disc with a one-pixel edge, sub-pixel coverage (sphere-head.js), for a
// surface on a sphere frame. Two motions, one function a part in one program (one draw call):
//
//   surface (form points)  a grain of the surface: turned with the sphere (uRot), not drawn on the far side, dimmed
//                          toward the limb and on the night side, revealed outward from a focus as its level rises,
//                          drawn as its group says (below). A line's and a field's grains give up light where they
//                          overlap on screen, so a coast is as bright from far as from near
//   limb   (form limb)     the rim as the camera sees it: placed each frame where the camera's rays graze the sphere,
//                          brighter on the lit side, coming up with its level
//
// The part's level (uLevel) is how far the reveal has come (it may run past 1, so the far grains finish); its lit
// level (uLitOn) blends a group's lit state in. Fields of a `points` part the look reads:
//   reveal: { from: [lon, lat] }, light: [x, y, z] (world), night: 0.5, scale: 1 (every grain's size),
//   colors: { base, hot, lit }, spacing: { byte, div, unit } (a grain's spacing in degrees, from a byte),
//   ranks: { of, area, line, areaGain: 0.45, lineGain: 0.3 } (a lower tier's grains larger: (of / threshold) ^ gain)
//   groups.<name>: { kind, size: px | { spacing, power, at } (at · (spacing° / spacing) ^ power), alpha, gain,
//     relief?: { height: 1, shade: 2 } (alpha gain · tone, colour base → hot by the bytes: the land),
//     color?: base | hot | lit, overlap?: line | area | none, thin?, lift?: 1, lag?: 0,
//     lit?: { scale: [a, b] } (alpha × mix(a, b, lit)) | { size, alpha, gain, mix } (size; alpha → alpha · gain,
//     colour → lit by mix, as lit rises) }
// Of a `limb` part: gain (0: none), light, scale, colors, ranks, alpha: [0.45, 0.8] (glow, line), shade: [0.55, 0.45],
//   day: [0.25, -0.4, 0.8] (the dark side's share; the light's smoothstep), size: 1.6, tint: 0.45 (base → hot)
//
// The GLSL is globe 2.0.0's earth program, its kinds now the spec's groups: the same expressions in the same order,
// the numbers that were uniforms still uniforms (per part: u<Name>_<k>), the ones that were literals written as
// literals from the spec, so the grains are drawn with the same arithmetic.
import { Vector3 } from 'three'
import { HEAD, glslFloat as f, channels, dispatch } from './sphere-head.js'
import { thinClass } from '../forms/points.js'
import { rgb } from '../color.js'
import { dir } from '../sphere.js'

export const DISC_FRAG = /* glsl */ `
varying vec3 vColor; varying float vAlpha, vD, vPS;
void main() {
  float r = length(gl_PointCoord - 0.5) * vPS;
  float a = clamp(vD * 0.5 - r + 0.5, 0.0, 1.0) * vAlpha;
  gl_FragColor = vec4(pow(max(vColor * a, 0.0), vec3(2.2)), 1.0);   // max: a deck's negative gain gives no NaN
}`

const V3 = (a) => new Vector3(a[0], a[1], a[2])
const BYTE = ['x', 'y', 'z', 'w']
const near = (k) => `abs(kind - ${f(k)}) < 0.5`

// the per-tier grain gains (globe 2.0.0's uThin*): a field's and a line's
function tierGains(ranks = {}, tier) {
  const of = ranks.of ?? 256, area = ranks.area?.[tier] ?? of, line = ranks.line?.[tier] ?? of
  return { gain: Math.pow(of / area, ranks.areaGain ?? 0.45), inv: of / area, lineGain: Math.pow(of / line, ranks.lineGain ?? 0.3), lineInv: of / line }
}

function surface(k, p, u, tier) {
  const g = tierGains(p.ranks, tier), groups = Object.entries(p.groups || {})
  const c = p.colors || {}
  Object.assign(u, {
    [`uNight_${k}`]: { value: p.night ?? 0.5 }, [`uLight_${k}`]: { value: V3(p.light ?? [-0.45, 0.5, 0.74]).normalize() },
    [`uFocus_${k}`]: { value: V3(dir(...p.reveal.from)) }, [`uSize_${k}`]: { value: p.scale ?? 1 },
    [`uColor_${k}`]: { value: V3(rgb(c.base ?? '#ffffff')) }, [`uHot_${k}`]: { value: V3(rgb(c.hot ?? c.base ?? '#ffffff')) }, [`uLitC_${k}`]: { value: V3(rgb(c.lit ?? '#ffffff')) },
    [`uThinGain_${k}`]: { value: g.gain }, [`uThinInv_${k}`]: { value: g.inv }, [`uThinLineGain_${k}`]: { value: g.lineGain }, [`uThinLineInv_${k}`]: { value: g.lineInv },
  })
  const sp = p.spacing ?? { byte: 0, div: 8, unit: 0.015 }, gb = BYTE[p.group?.byte ?? 0], kb = BYTE[sp.byte ?? 0]
  const lines = groups.filter(([, x]) => thinClass(x) === 'line').map(([, x]) => near(x.kind))
  const pick = (field, dflt) => {
    const odd = groups.filter(([, x]) => (x[field] ?? dflt) !== dflt)
    return odd.reduceRight((acc, [, x]) => `${near(x.kind)} ? ${f(x[field])} : ${acc}`, f(dflt))
  }
  const body = []
  groups.forEach(([name, x], i) => {
    const G = `uGain_${k}_${name}`; u[G] = { value: x.gain ?? 1 }
    const s = []
    if (x.relief) {
      const h = BYTE[x.relief.height ?? 1], sh = BYTE[x.relief.shade ?? 2]
      const R = `uRelief_${k}_${name}`; u[R] = { value: x.relief.gain ?? 1 }
      s.push(`float e = aK.${h} / 255.0, sh = aK.${sh} / 255.0;`, `float tone = clamp(0.4 + 0.5 * e + ${R} * 1.5 * (sh - 0.707), 0.12, 1.0);`)
    }
    s.push(typeof x.size === 'number' ? `d = ${f(x.size)};` : `d = ${f(x.size.at)} * pow(w / ${f(x.size.spacing)}, ${f(x.size.power)});`)
    if (x.relief) s.push(`a = ${G} * tone;`)
    else if (x.lit?.scale) s.push(`a = ${f(x.alpha ?? 1)} * ${G} * mix(${f(x.lit.scale[0])}, ${f(x.lit.scale[1])}, uLitOn[${k}]);`)
    else s.push(`a = ${f(x.alpha ?? 1)} * ${G};`)
    const form = { line: 1, area: 2 }[x.overlap] ?? 0
    if (form) s.push(`form = ${f(form)};`)
    if (x.relief) s.push(`col = mix(uColor_${k}, uHot_${k}, clamp(1.15 * e + (sh - 0.707), 0.0, 1.0));`)
    else if (x.color === 'lit') s.push(`col = uLitC_${k};`)
    else if (x.color === 'hot') s.push(`col = uHot_${k};`)
    if (x.lit && !x.lit.scale) {
      const L = `uGainLit_${k}_${name}`; u[L] = { value: x.lit.gain ?? 1 }
      s.push(`${x.lit.size != null ? `d = ${f(x.lit.size)}; ` : ''}a = mix(a, ${f(x.lit.alpha ?? 1)} * ${L}, uLitOn[${k}]); col = mix(col, uLitC_${k}, ${f(x.lit.mix ?? 1)} * uLitOn[${k}]);`)
    }
    body.push(`  ${i ? 'else ' : ''}if (${near(x.kind)}) { ${s.join(' ')} }`)
  })
  return /* glsl */ `
void part_${k}() {
  float kind = mod(aK.${gb}, ${f(p.group?.mod ?? 256)}), w = floor(aK.${kb} / ${f(sp.div ?? 1)}) * ${f(sp.unit ?? 1)};
  bool line = ${lines.length ? lines.join(' || ') : 'false'};
  if (uFar < 0.002 || uLevel[${k}] <= 0.0) { hide(); return; }
  float a = 0.0, d = 1.0, form = 0.0; vec3 col = uColor_${k}; vec4 mv;
  vec3 n = uRot * position;
  vec3 nW = normalize(mat3(modelMatrix) * n);
  float lift = ${pick('lift', 1)};
  vec4 wp = modelMatrix * vec4(n * uR * lift, 1.0);
  float f = dot(nW, normalize(cameraPosition - wp.xyz));
  if (f < -0.02) { hide(); return; }
  mv = viewMatrix * wp;
  // toward the limb the grains crowd (the surface turns away): each a little dimmer, and out at the edge
  float limb = smoothstep(-0.02, 0.1, f) * mix(1.0, sqrt(max(f, 0.0)), 0.55);
  float day = mix(uNight_${k}, 1.0, smoothstep(-0.25, 0.65, dot(nW, uLight_${k})));
  // it appears outward from the focus, a group's lag behind the others
  float th = acos(clamp(dot(position, uFocus_${k}), -1.0, 1.0)) / 3.14159;
  float lag = ${pick('lag', 0)};
  float rv = smoothstep(th * 0.75, th * 0.75 + 0.25, uLevel[${k}] - lag);
  if (rv <= 0.0) { hide(); return; }
${body.join('\n')}
  a *= rv * limb * day;
  gl_Position = projectionMatrix * mv;
  float z = -mv.z;
  d *= uSize_${k} * (line ? uThinLineGain_${k} : uThinGain_${k}) * reach(z);
  float sp = w * 0.0174533 * uR * pxPer(z);
  if (form > 1.5) a *= areaGain(sp * sqrt(uThinInv_${k}), drawn(d));
  else if (form > 0.5) a *= lineGain(sp * uThinLineInv_${k}, drawn(d));
  vColor = col;
  disc(d, a * uFar * smoothstep(0.5, 1.5, z));
}`
}

function limb(k, p, u, tier) {
  const g = tierGains(p.ranks, tier), c = p.colors || {}
  const [a0, a1] = p.alpha ?? [0.45, 0.8], [s0, s1] = p.shade ?? [0.55, 0.45], [dk, l0, l1] = p.day ?? [0.25, -0.4, 0.8]
  Object.assign(u, {
    [`uAtmo_${k}`]: { value: p.gain ?? 1 }, [`uLight_${k}`]: { value: V3(p.light ?? [-0.45, 0.5, 0.74]).normalize() }, [`uSize_${k}`]: { value: p.scale ?? 1 },
    [`uColor_${k}`]: { value: V3(rgb(c.base ?? '#ffffff')) }, [`uHot_${k}`]: { value: V3(rgb(c.hot ?? c.base ?? '#ffffff')) }, [`uThinGain_${k}`]: { value: g.gain },
  })
  return /* glsl */ `
void part_${k}() {
  if (uFar < 0.002 || uLevel[${k}] <= 0.0) { hide(); return; }
  vec3 c = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vec3 toC = cameraPosition - c; float D = length(toC); toC /= D;
  float a = 0.0, d = 1.0; vec3 col; vec4 mv;
  // grains on the circle where the camera's rays graze the sphere, and a little beyond it
  float s = uR / D;
  if (uAtmo_${k} <= 0.0 || s > 0.97) { hide(); return; }
  vec3 up = abs(toC.y) > 0.98 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  vec3 U = normalize(cross(up, toC)), V = cross(toC, U);
  vec3 o = position.x * U + position.y * V;
  vec3 wp = c + toC * (uR * s) + o * (uR * sqrt(1.0 - s * s) * (1.0 + position.z));
  mv = viewMatrix * vec4(wp, 1.0);
  // aK.z: 255 the thin line at the limb, 0 the glow beyond it
  a = mix(${f(a0)}, ${f(a1)}, aK.z / 255.0) * uAtmo_${k} * ease(uLevel[${k}]) * mix(${f(dk)}, 1.0, smoothstep(${f(l0)}, ${f(l1)}, dot(o, uLight_${k}))) * (${f(s0)} + ${f(s1)} * aK.y / 255.0);
  d = ${f(p.size ?? 1.6)}; col = mix(uColor_${k}, uHot_${k}, ${f(p.tint ?? 0.45)});
  gl_Position = projectionMatrix * mv;
  float z = -mv.z;
  d *= uSize_${k} * uThinGain_${k} * reach(z);
  vColor = col;
  disc(d, a * uFar * smoothstep(0.5, 1.5, z));
}`
}

const MOTIONS = { points: surface, limb }

// parts: [{ params, form }] in the look's order; tier 0..3 → { vertexShader, fragmentShader, uniforms, attributes }
export function crispProgram(parts, { tier = 0 } = {}) {
  const u = {}
  const fns = parts.map((part, k) => {
    const m = MOTIONS[part.form]
    if (!m) throw new Error(`look crisp: no motion for form '${part.form}' (it draws points and limb)`)
    return m(k, part.params, u, tier)
  })
  const vertexShader = [`attribute vec4 aK;${parts.length > 1 ? ' attribute float aPart;' : ''}`, channels(parts.length), Object.keys(u).map((n) => `uniform ${u[n].value?.isVector3 ? 'vec3' : 'float'} ${n};`).join('\n'), HEAD, fns.join('\n'), dispatch(parts.length)].join('\n')
  return { vertexShader, fragmentShader: DISC_FRAG, uniforms: u, attributes: ['aK'] }
}
