// The `glow` look (design §3.3): light on a sphere frame, in one program (one draw call), a function a part:
//
//   node   (forms nodes, arc-ends)  a hot core, a halo and a ring it throws as it lights, at its own second on the part's
//                          clock: a flash that settles and a ring going out. The last of a `nodes` sequence is 2.3
//                          times the size, its ring longer, then a beacon ring every `beacon` s (its gain × the lit
//                          level). An arc's end pulses a ring as each packet lands (every period). Halo and core
//                          breathe a little with the stage's twinkle. On: the part's level (× its dim, but the last)
//   travel (forms sparks, arc)  comets along lifted great-circle arcs: a spark (aP.x 0) flies from the hub as its node
//                          lights; a track (1) is drawn by its arc's first packet, a dashed one's dashes drift outward;
//                          a packet (2) of light with a tail leaves every period. A short arc stands up as a hoop, a long
//                          one leaves along the ground and rises toward its middle. Drawn as crisp discs (the fragment
//                          below reduces to the crisp look's disc when a grain has no halo and no ring)
//
// Fields: a nodes / arc-ends part: core: 3.8 (px), beacon: 3.8 (s), colors: { hot, lit }; a sparks part: gain: 0.75,
// colors; an arc part: size: 1 (a track's and a packet's width), colors.
//
// The GLSL is globe 2.0.0's node and light programs, word for word, their uniforms now the part's clock (uClock),
// level (uLevel), dim (uDim) and lit level (uLitOn), and its own numbers (u<Name>_<k>): the same arithmetic.
import { Vector3 } from 'three'
import { HEAD, channels, dispatch } from './sphere-head.js'
import { rgb } from '../color.js'

export const GLOW_FRAG = /* glsl */ `
varying vec3 vColor; varying float vAlpha, vPS, vCore, vHalo; varying vec3 vRing;
void main() {
  float r = length(gl_PointCoord - 0.5) * vPS;
  float core = clamp(vCore * 0.5 - r + 0.5, 0.0, 1.0);
  float halo = vHalo * exp(-r * r / (0.85 * vCore * vCore));
  float ring = vRing.y * clamp(1.0 - abs(r - vRing.x) / vRing.z, 0.0, 1.0);
  float a = min(core + halo + ring, 1.25) * vAlpha;
  gl_FragColor = vec4(pow(max(vColor * a, 0.0), vec3(2.2)), 1.0);   // max: a deck's negative gain gives no NaN
}`

const V3 = (a) => new Vector3(a[0], a[1], a[2])
const colorsOf = (k, p, u) => {
  const c = p.colors || {}
  u[`uHotC_${k}`] = { value: V3(rgb(c.hot ?? '#ffffff')) }; u[`uLitC_${k}`] = { value: V3(rgb(c.lit ?? '#ffffff')) }
}

function node(k, p, u) {
  colorsOf(k, p, u)
  u[`uCore_${k}`] = { value: p.core ?? 3.8 }; u[`uBeacon_${k}`] = { value: p.beacon ?? 3.8 }
  return /* glsl */ `
void part_${k}() {
  bool end = aM.x > 0.5;
  float vil = aN.z;
  float age = end ? uClock[${k}] - aM.y - aM.z : uClock[${k}] - aN.x;
  if (uFar < 0.002 || age <= 0.0 || (end && uLevel[${k}] <= 0.0)) { hide(); vCore = 0.0; vHalo = 0.0; vRing = vec3(0.0); return; }
  vec3 n = uRot * position;
  vec3 nW = normalize(mat3(modelMatrix) * n);
  vec4 wp = modelMatrix * vec4(n * uR * 1.006, 1.0);
  float f = dot(nW, normalize(cameraPosition - wp.xyz));
  if (f < -0.02) { hide(); vCore = 0.0; vHalo = 0.0; vRing = vec3(0.0); return; }
  vec4 mv = viewMatrix * wp;
  gl_Position = projectionMatrix * mv;
  float z = -mv.z, k = uView * reach(z);
  float core = uCore_${k} * k * (end ? 0.9 : mix(1.0, 2.3, vil));
  // it lights: a flash that settles, and a ring going out. A ring again: the last's beacon; an arc's end as each packet lands
  float flash = exp(-age / 0.22);
  float breathe = 1.0 + 0.07 * uTwinkle * sin(uTime * (0.5 + aN.w) + aN.w * 40.0);
  float ra = age, life = 1.1, reachD = 3.6, gain = 0.55;
  if (end) { ra = mod(age, aM.w); life = 1.3; reachD = 4.2; gain = 0.6; flash = exp(-ra / 0.25); }
  else if (vil > 0.5) { life = 2.6; reachD = 6.5; gain = 0.6; if (age > 2.6) { ra = mod(age - 2.6, uBeacon_${k}); gain = 0.42 * uLitOn[${k}]; reachD = 5.0; } }
  float x = clamp(ra / life, 0.0, 1.0), y = 1.0 - x;
  float rr = core * (0.5 + reachD * (1.0 - y * y * y));
  vCore = core * (1.0 + 0.85 * flash) * breathe;
  vHalo = (end ? 0.3 : mix(0.26, 0.85, vil)) * (1.0 + 1.6 * flash);
  float ps = min(max(vCore * 4.4, 2.0 * rr + 6.0), uMaxPS);
  vRing = vec3(rr, gain * y * y * step(rr + 3.0, 0.5 * ps), max(1.0, 1.15 * uView));
  vPS = ps; vD = vCore; gl_PointSize = ps;
  vColor = end ? uLitC_${k} : mix(uHotC_${k}, uLitC_${k}, 0.75 + 0.25 * vil);
  float on = end ? uLevel[${k}] : mix(uDim[${k}], 1.0, vil) * uLevel[${k}];
  vAlpha = on * smoothstep(-0.02, 0.12, f) * ease(age / 0.12) * uFar * smoothstep(0.5, 1.5, z);
}`
}

function travel(k, p, u) {
  colorsOf(k, p, u)
  u[`uGain_${k}`] = { value: p.gain ?? 1 }; u[`uSize_${k}`] = { value: p.size ?? 1 }
  return /* glsl */ `
void part_${k}() {
  vCore = 0.0; vHalo = 0.0; vRing = vec3(0.0, 0.0, 1.0);
  float mode = aP.x, s, a, d, track = 0.0; vec3 col = uLitC_${k};
  float lift = aP.z, side = aP.w;
  if (uFar < 0.002) { hide(); return; }
  if (mode < 0.5) {
    float T = uClock[${k}] - (aQ.x - aQ.y);
    if (uGain_${k} <= 0.0 || T <= 0.0) { hide(); return; }
    s = T / aQ.y - aP.y * aS.w;
    if (s <= 0.0 || s >= 1.0) { hide(); return; }
    a = uGain_${k} * uLevel[${k}] * pow(1.0 - aP.y, 1.5) * smoothstep(0.0, 0.06, s);
    d = mix(2.4, 1.0, aP.y); col = mix(uLitC_${k}, uHotC_${k}, aP.y);
  } else {
    if (uClock[${k}] < 0.0 || uLevel[${k}] <= 0.0) { hide(); return; }
    float head = (uClock[${k}] - aQ.x) / aQ.y, cyc = aS.z / aQ.y;
    if (mode < 1.5) {
      s = aP.y;
      if (head < s) { hide(); return; }
      a = 0.8; d = 1.8; track = 1.0;
      if (aS.y > 0.5) { float ph = fract(s * aS.w - uClock[${k}] * 0.11); a = 0.9 * smoothstep(0.0, 0.1, ph) * (1.0 - smoothstep(0.5, 0.6, ph)); }
      else a += 0.4 * exp(-mod(head - s, cyc) / 0.05);
      a *= mix(1.0, 0.55, smoothstep(0.9, 1.0, s)) * smoothstep(0.0, 0.03, s);
    } else {
      if (head < 0.0) { hide(); return; }
      s = mod(head, cyc) - aP.y * aS.w;
      if (s <= 0.0 || s >= 1.0) { hide(); return; }
      a = 1.25 * pow(1.0 - aP.y, 1.2); d = mix(3.6, 1.3, aP.y);
      float j = aP.y * aP.y;
      side += (fract(aQ.w * 7.13) - 0.5) * 0.02 * j; lift += (fract(aQ.w * 3.71) - 0.5) * 0.02 * j;
    }
    a *= uLevel[${k}]; d *= uSize_${k};
  }
  float om = aQ.z, so = max(sin(om), 1e-4), bell = sin(3.14159 * s);
  vec3 q = (sin((1.0 - s) * om) * position + sin(s * om) * aB) / so;
  // a short arc stands up as a hoop; a long one leaves along the ground and rises toward its middle
  // the side's direction; none for an arc whose end is its start or its antipode (cross 0: normalize would give NaN)
  vec3 cx = cross(position, aB), across = dot(cx, cx) > 1e-12 ? normalize(cx) : vec3(0.0);
  q = normalize(q + across * side * bell) * (1.004 + lift * pow(bell, 0.85 + 0.6 * smoothstep(0.3, 1.0, om)));
  vec3 n = uRot * q;
  vec4 wp = modelMatrix * vec4(n * uR, 1.0);
  float f = dot(normalize(mat3(modelMatrix) * n), normalize(cameraPosition - wp.xyz));
  vec4 mv = viewMatrix * wp;
  gl_Position = projectionMatrix * mv;
  float z = -mv.z;
  d *= reach(z);
  if (track > 0.5) a *= lineGain(aS.x * 0.0174533 * uR * pxPer(z), drawn(d));
  vColor = col;
  disc(d, a * smoothstep(-0.3, 0.02, f) * uFar * smoothstep(0.5, 1.5, z));
  vCore = vD;
}`
}

const MOTIONS = { nodes: node, 'arc-ends': node, sparks: travel, arc: travel }
// the order a glow Points draws its parts in: the light, then the nodes over it (globe 2.0.0 drew its light in one
// call and its nodes in the next; additive light is the same in any order but for the rounding, so the order is kept)
export const DRAW_ORDER = { sparks: 0, arc: 0, nodes: 1, 'arc-ends': 1 }

export function glowProgram(parts) {
  const u = {}
  const fns = parts.map((part, k) => {
    const m = MOTIONS[part.form]
    if (!m) throw new Error(`look glow: no motion for form '${part.form}' (it draws nodes, arc-ends, sparks and arc)`)
    return m(k, part.params, u)
  })
  const forms = new Set(parts.map((x) => x.form)), nodes = forms.has('nodes') || forms.has('arc-ends'), travels = forms.has('sparks') || forms.has('arc')
  const attrs = [...(nodes ? ['aN', 'aM'] : []), ...(travels ? ['aB', 'aP', 'aQ', 'aS'] : [])]
  const decl = [
    nodes ? 'attribute vec4 aN, aM;' : '', travels ? 'attribute vec3 aB; attribute vec4 aP, aQ, aS;' : '', parts.length > 1 ? 'attribute float aPart;' : '',
    channels(parts.length), Object.keys(u).map((n) => `uniform ${u[n].value?.isVector3 ? 'vec3' : 'float'} ${n};`).join('\n'),
  ].filter(Boolean)
  const vertexShader = [...decl, HEAD, 'varying float vCore, vHalo; varying vec3 vRing;', fns.join('\n'), dispatch(parts.length)].join('\n')
  return { vertexShader, fragmentShader: GLOW_FRAG, uniforms: u, attributes: attrs }
}
