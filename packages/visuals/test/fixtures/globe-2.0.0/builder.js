// globe 2.0.0: the Earth in grains, LHCb's institutes lighting on it from CERN outward with Vilnius
// last and brightest, Lithuania outlined, and the projects as light travelling out of Vilnius.
// A design pass over 1.0.0 (LPPM's `collab-globe`, Innoday's lineage; its file is at visuals-v0.6.0).
//
// What is drawn, in three draw calls:
//   the Earth      the bake's grains (globe/bake/globe.py): coasts evenly spaced along their lines, the land
//                  as a Poisson-disc set lit by its height and its slopes' shade (NOAA ETOPO5), lake shores,
//                  a graticule over the sea, Lithuania's ring and its land; and a thin halo at the limb.
//                  Every grain is a small disc with a one-pixel edge, placed to the sub-pixel, so a line is a
//                  line and a slow turn does not shimmer (1.0.0's were soft sprites 10 px wide whose size
//                  twinkled).
//   the nodes      one sprite an institute (places with several: a tight cluster, one grain each), with a
//                  core, a halo and the ring it throws as it lights; Vilnius larger, with a slow beacon;
//                  the far ends of the arcs, which pulse as a packet arrives.
//   the light      comets: a spark from CERN to each institute as it lights (step 1), and on step 2 the
//                  arcs from Vilnius: a fine track drawn by the first packet, then a packet with a tail
//                  every `period` seconds; a dashed arc (a proposal) carries no packets, its dashes drift.
//
// Steps (the kit's bus, `stepper(name)`): 0 hidden; 1 the Earth appears outward from Europe, the institutes
// light, the globe turns `turn` degrees and then creeps on; 2 the institutes step back, the arcs go out with
// Europe in front, and after `arcsHold` s the globe turns after the long arc to `focusLon` over `arcsTurn` s
// (and sways a little there). From 0 straight to 2 it forms with `arcsLon` in front.
//
//   { type: globe, name: 'globe', pos, src?, radius?: 3.8, tilt?: 26, roll?: -8,
//     lon?: 30 (the centre's longitude as it forms), turn?: 14 (deg, over about 3 × turnTau s), turnTau?: 34,
//     creep?: 0.03 (deg/s, for as long as the slide is up),
//     size?: 1 (every grain), coast?, land?, relief?, graticule?, lakes?, atmosphere?, outlineGain?, lithuania?: gains,
//     color?, hot?, lit?, light?: [x, y, z] (where the day side's light comes from, world frame), night?: 0.5,
//     delay?: 1.5 (world s from step 1 to the forming), arcsDelay?: 0.3 (the same, forming at step 2),
//     hub?: [lon, lat] (the sparks' origin; CERN's place in the data when not given), sparks?: 0.75 (0: none),
//     instSpan?: 4.2 (s over which the institutes light), instCore?: 3.8 (px), instDim?: 0.2 (at step 2), beacon?: 3.8 (s),
//     arcsLon?: 18, arcsHold?: 1.6 (s), arcsTurn?: 6.5 (s), focusLon?: 60, sway?: 2 (deg), swayPeriod?: 90 (s),
//     from?: [lon, lat], arcs?: [{ to: [lon, lat], lift?: 0.16, side?: 0, dash?: false, delay?: s, travel?: s, period?: s,
//       tail?: 9 (a packet's tail, degrees of arc) }],
//     arcSize?: 1 }
//
// Pins (`slidev-visuals:pin`, <VisualPin of="globe" anchor="…">): `vilnius`, and for arc k `arc<k>` (its
// highest point) and `to<k>` (its far end). They follow the turn. They are pins only, not places a pose can
// name (`at: globe-vilnius` does not resolve): the globe turns under the camera.
// Gone since 1.0.0: the exports `collab` and `T`'s old keys (Innoday's photo dissolving into the globe).
import meta from './visual.json'
import { withDefaults } from '../lib/defaults.js'
import { pinEvents } from '../lib/pins.js'
import { viewScale } from '../lib/view.js'
import { BufferGeometry, BufferAttribute, Points, Group, Color, Vector3, Matrix3, Matrix4, ShaderMaterial, AdditiveBlending } from 'three'
import { stepper, twinkleUniform } from 'slidev-addon-stage'

export const VERSION = meta.version
const { type: _type, ...DEFAULTS } = meta.object

// the forming, world seconds from its start
export const T = {
  show: 1.9,    // the Earth appears, outward from Europe
  inst: 0.9,    // the first institute (the hub) lights; the rest over `instSpan`
  vilnius: 0.7, // Vilnius, after the last of the others
  settle: 2.7,  // … and its first ring (2.6 s) has gone out: the form stands
  arcs: 1.3,    // step 2: the first arc leaves
}

const lin = (hex) => { const c = new Color(hex); return [c.r, c.g, c.b] }
const D2R = Math.PI / 180
const dir = (lon, lat) => { const a = lon * D2R, b = lat * D2R; return [Math.cos(b) * Math.sin(a), Math.sin(b), Math.cos(b) * Math.cos(a)] }
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot3(a, b))))
// the builder's own randomness, seeded: the same grains in every build, whatever else the deck draws
const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }

const HEAD = /* glsl */ `
uniform float uTime, uView, uR, uFar, uZ0, uTwinkle, uMaxPS;
uniform mat3 uRot;
varying vec3 vColor; varying float vAlpha, vD, vPS;
float ease(float x) { x = clamp(x, 0.0, 1.0); return x * x * (3.0 - 2.0 * x); }
void hide() { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0; vColor = vec3(0.0); vAlpha = 0.0; vD = 0.0; vPS = 1.0; }
// a grain d pixels across on a frame 900 px high: a disc with a one-pixel edge. Under a pixel it is drawn a
// pixel wide and dimmed by the share of the pixel it covers, so a small screen is not brighter.
void disc(float d, float alpha) {
  d *= uView;
  float cov = min(1.0, d * d);
  d = max(d, 1.0);
  vD = d; vPS = min(d + 2.0, uMaxPS); gl_PointSize = vPS; vAlpha = alpha * cov;
}
// how a grain's size follows the camera: as a thing in the world would between 0.7 and 1.6 of its size at the
// close view (uZ0 from the camera), held there beyond, so the far view keeps thin lines and a pass close by no blobs
float reach(float z) { return clamp(uZ0 / max(z, 0.05), 0.7, 1.6); }
// a world unit in pixels at depth z, and a grain's drawn width in pixels
float pxPer(float z) { return 450.0 * uView * projectionMatrix[1][1] / max(z, 0.05); }
float drawn(float d) { return max(d * uView, 1.0); }
// grains sp pixels apart, each d across: where they overlap each gives up its share (in light, hence the
// root), so a line is as bright from far as from near and a dense one does not burn to white; a field gives
// up a little less than its share, so the land still reads from far
float lineGain(float sp, float d) { return pow(min(1.0, sp / d), 0.4545); }
float areaGain(float sp, float d) { return pow(min(1.0, sp * sp / (0.8 * d * d)), 0.3); }
`
const DISC_FRAG = /* glsl */ `
varying vec3 vColor; varying float vAlpha, vD, vPS;
void main() {
  float r = length(gl_PointCoord - 0.5) * vPS;
  float a = clamp(vD * 0.5 - r + 0.5, 0.0, 1.0) * vAlpha;
  gl_FragColor = vec4(pow(vColor * a, vec3(2.2)), 1.0);
}`

// ---- the Earth ---------------------------------------------------------------------------------
// aK: the bake's record, (kind + 8 w, a, b, rank). kind 0 coast, 1 land, 2 graticule, 5 Lithuania's ring,
// 6 Lithuania's land, 7 lake shore; 4 the halo at the limb (the builder's own: position = (cos, sin, height))
const EARTH_VERT = HEAD + /* glsl */ `
attribute vec4 aK;
uniform float uShow, uThin, uThinGain, uThinInv, uThinLine, uThinLineGain, uThinLineInv, uSize, uCoast, uLand, uRelief, uGrat, uLake, uOutline, uLt, uLtLand, uAtmo, uNight;
uniform vec3 uColor, uHot, uLit, uLight, uFocus;
void main() {
  float kind = mod(aK.x, 8.0), w = floor(aK.x / 8.0) * 0.015;
  // a line's grains (coast, graticule, Lithuania's ring, lake shore) thin by halves, so those kept stay evenly spaced
  bool line = kind < 0.5 || (kind > 1.5 && kind < 2.5) || (kind > 4.5 && kind < 5.5) || kind > 6.5;
  if (uFar < 0.002 || uShow <= 0.0 || aK.w >= (line ? uThinLine : uThin)) { hide(); return; }
  vec3 c = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vec3 toC = cameraPosition - c; float D = length(toC); toC /= D;
  float a = 0.0, d = 1.0, form = 0.0; vec3 col = uColor; vec4 mv;   // form: 1 a line's grain, 2 a field's
  if (kind > 3.5 && kind < 4.5) {
    // the halo: grains on the circle where the camera's rays graze the sphere, and a little beyond it
    float s = uR / D;
    if (uAtmo <= 0.0 || s > 0.97) { hide(); return; }
    vec3 up = abs(toC.y) > 0.98 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
    vec3 U = normalize(cross(up, toC)), V = cross(toC, U);
    vec3 o = position.x * U + position.y * V;
    vec3 wp = c + toC * (uR * s) + o * (uR * sqrt(1.0 - s * s) * (1.0 + position.z));
    mv = viewMatrix * vec4(wp, 1.0);
    // aK.z: 255 the thin line at the limb, 0 the glow beyond it
    a = mix(0.45, 0.8, aK.z / 255.0) * uAtmo * ease(uShow) * mix(0.25, 1.0, smoothstep(-0.4, 0.8, dot(o, uLight))) * (0.55 + 0.45 * aK.y / 255.0);
    d = 1.6; col = mix(uColor, uHot, 0.45);
  } else {
    vec3 n = uRot * position;
    vec3 nW = normalize(mat3(modelMatrix) * n);
    float lift = kind > 4.5 && kind < 5.5 ? 1.004 : (kind < 0.5 || kind > 6.5) ? 1.002 : 1.0;
    vec4 wp = modelMatrix * vec4(n * uR * lift, 1.0);
    float f = dot(nW, normalize(cameraPosition - wp.xyz));
    if (f < -0.02) { hide(); return; }
    mv = viewMatrix * wp;
    // toward the limb the grains crowd (the surface turns away): each a little dimmer, and out at the edge
    float limb = smoothstep(-0.02, 0.1, f) * mix(1.0, sqrt(max(f, 0.0)), 0.55);
    float day = mix(uNight, 1.0, smoothstep(-0.25, 0.65, dot(nW, uLight)));
    // it appears outward from the focus, the coasts a moment before the land
    float th = acos(clamp(dot(position, uFocus), -1.0, 1.0)) / 3.14159;
    float lag = (kind > 0.5 && kind < 1.5) ? 0.1 : kind > 1.5 && kind < 2.5 ? 0.15 : 0.0;
    float rv = smoothstep(th * 0.75, th * 0.75 + 0.25, uShow - lag);
    if (rv <= 0.0) { hide(); return; }
    if (kind < 0.5) { d = 2.0; a = 0.85 * uCoast; form = 1.0; }
    else if (kind < 1.5 || (kind > 5.5 && kind < 6.5)) {
      // the land: brighter with height, and by its slope's shade under a light from the north-west
      float e = aK.y / 255.0, sh = aK.z / 255.0;
      float tone = clamp(0.4 + 0.5 * e + uRelief * 1.5 * (sh - 0.707), 0.12, 1.0);
      d = 1.6 * pow(w / 0.155, 0.4); a = uLand * tone; form = 2.0;
      col = mix(uColor, uHot, clamp(1.15 * e + (sh - 0.707), 0.0, 1.0));
      if (kind > 5.5) { d = 1.4; a = mix(a, 0.42 * uLtLand, uLt); col = mix(col, uLit, 0.8 * uLt); }
    }
    else if (kind < 2.5) { d = 1.2; a = 0.3 * uGrat; }
    else if (kind < 5.5) { d = 2.4; a = 1.15 * uOutline * mix(0.5, 1.0, uLt); col = uLit; form = 1.0; }
    else { d = 1.5; a = 0.5 * uLake; form = 1.0; }
    a *= rv * limb * day;
  }
  gl_Position = projectionMatrix * mv;
  float z = -mv.z;
  d *= uSize * (line ? uThinLineGain : uThinGain) * reach(z);
  float sp = w * 0.0174533 * uR * pxPer(z);
  if (form > 1.5) a *= areaGain(sp * sqrt(uThinInv), drawn(d));
  else if (form > 0.5) a *= lineGain(sp * uThinLineInv, drawn(d));
  vColor = col;
  disc(d, a * uFar * smoothstep(0.5, 1.5, z));
}`

// ---- the nodes: institutes, and the far ends of the arcs ------------------------------------------
// aN: (the second it lights, institutes at the place, 1 Vilnius, seed); aM: (0 institute | 1 an arc's end,
// its arc's delay, travel, period)
const NODE_VERT = HEAD + /* glsl */ `
attribute vec4 aN, aM;
uniform float uInstT, uArcT, uInstDim, uInstShow, uCore, uBeacon, uArcFade, uLt;
uniform vec3 uHot, uLit;
varying float vCore, vHalo; varying vec3 vRing;
void main() {
  bool end = aM.x > 0.5;
  float vil = aN.z;
  float age = end ? uArcT - aM.y - aM.z : uInstT - aN.x;
  if (uFar < 0.002 || age <= 0.0 || (end && uArcFade <= 0.0)) { hide(); vCore = 0.0; vHalo = 0.0; vRing = vec3(0.0); return; }
  vec3 n = uRot * position;
  vec3 nW = normalize(mat3(modelMatrix) * n);
  vec4 wp = modelMatrix * vec4(n * uR * 1.006, 1.0);
  float f = dot(nW, normalize(cameraPosition - wp.xyz));
  if (f < -0.02) { hide(); vCore = 0.0; vHalo = 0.0; vRing = vec3(0.0); return; }
  vec4 mv = viewMatrix * wp;
  gl_Position = projectionMatrix * mv;
  float z = -mv.z, k = uView * reach(z);
  float core = uCore * k * (end ? 0.9 : mix(1.0, 2.3, vil));
  // it lights: a flash that settles, and a ring going out. A ring again: Vilnius' beacon; an arc's end as each packet lands
  float flash = exp(-age / 0.22);
  float breathe = 1.0 + 0.07 * uTwinkle * sin(uTime * (0.5 + aN.w) + aN.w * 40.0);
  float ra = age, life = 1.1, reachD = 3.6, gain = 0.55;
  if (end) { ra = mod(age, aM.w); life = 1.3; reachD = 4.2; gain = 0.6; flash = exp(-ra / 0.25); }
  else if (vil > 0.5) { life = 2.6; reachD = 6.5; gain = 0.6; if (age > 2.6) { ra = mod(age - 2.6, uBeacon); gain = 0.42 * uLt; reachD = 5.0; } }
  float x = clamp(ra / life, 0.0, 1.0), y = 1.0 - x;
  float rr = core * (0.5 + reachD * (1.0 - y * y * y));
  vCore = core * (1.0 + 0.85 * flash) * breathe;
  vHalo = (end ? 0.3 : mix(0.26, 0.85, vil)) * (1.0 + 1.6 * flash);
  float ps = min(max(vCore * 4.4, 2.0 * rr + 6.0), uMaxPS);
  vRing = vec3(rr, gain * y * y * step(rr + 3.0, 0.5 * ps), max(1.0, 1.15 * uView));
  vPS = ps; vD = vCore; gl_PointSize = ps;
  vColor = end ? uLit : mix(uHot, uLit, 0.75 + 0.25 * vil);
  float on = end ? uArcFade : mix(uInstDim, 1.0, vil) * uInstShow;
  vAlpha = on * smoothstep(-0.02, 0.12, f) * ease(age / 0.12) * uFar * smoothstep(0.5, 1.5, z);
}`
const NODE_FRAG = /* glsl */ `
varying vec3 vColor; varying float vAlpha, vPS, vCore, vHalo; varying vec3 vRing;
void main() {
  float r = length(gl_PointCoord - 0.5) * vPS;
  float core = clamp(vCore * 0.5 - r + 0.5, 0.0, 1.0);
  float halo = vHalo * exp(-r * r / (0.85 * vCore * vCore));
  float ring = vRing.y * clamp(1.0 - abs(r - vRing.x) / vRing.z, 0.0, 1.0);
  float a = min(core + halo + ring, 1.25) * vAlpha;
  gl_FragColor = vec4(pow(vColor * a, vec3(2.2)), 1.0);
}`

// ---- the light: sparks from the hub, and the arcs -------------------------------------------------
// aP: (mode, s on the arc | lag behind the head 0…1, lift, side); aQ: (a spark: the second it arrives; an
// arc: its delay | travel s | the arc's angle | seed); aS: (a track's grains' spacing in degrees | 1 dashed |
// the packets' period s | a comet's tail, a share of the arc; a dashed track: its dashes' count). mode 0 a spark's grain, 1 an arc's track, 2 a packet's grain.
const LIGHT_VERT = HEAD + /* glsl */ `
attribute vec3 aA, aB;
attribute vec4 aP, aQ, aS;
uniform float uInstT, uArcT, uArcFade, uArcSize, uSpark, uInstShow;
uniform vec3 uHot, uLit;
void main() {
  float mode = aP.x, s, a, d, track = 0.0; vec3 col = uLit;
  float lift = aP.z, side = aP.w;
  if (uFar < 0.002) { hide(); return; }
  if (mode < 0.5) {
    float T = uInstT - (aQ.x - aQ.y);
    if (uSpark <= 0.0 || T <= 0.0) { hide(); return; }
    s = T / aQ.y - aP.y * aS.w;
    if (s <= 0.0 || s >= 1.0) { hide(); return; }
    a = uSpark * uInstShow * pow(1.0 - aP.y, 1.5) * smoothstep(0.0, 0.06, s);
    d = mix(2.4, 1.0, aP.y); col = mix(uLit, uHot, aP.y);
  } else {
    if (uArcT < 0.0 || uArcFade <= 0.0) { hide(); return; }
    float head = (uArcT - aQ.x) / aQ.y, cyc = aS.z / aQ.y;
    if (mode < 1.5) {
      s = aP.y;
      if (head < s) { hide(); return; }
      a = 0.8; d = 1.8; track = 1.0;
      if (aS.y > 0.5) { float ph = fract(s * aS.w - uArcT * 0.11); a = 0.9 * smoothstep(0.0, 0.1, ph) * (1.0 - smoothstep(0.5, 0.6, ph)); }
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
    a *= uArcFade; d *= uArcSize;
  }
  float om = aQ.z, so = max(sin(om), 1e-4), bell = sin(3.14159 * s);
  vec3 q = (sin((1.0 - s) * om) * aA + sin(s * om) * aB) / so;
  // a short arc stands up as a hoop; a long one leaves along the ground and rises toward its middle
  q = normalize(q + normalize(cross(aA, aB)) * side * bell) * (1.004 + lift * pow(bell, 0.85 + 0.6 * smoothstep(0.3, 1.0, om)));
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
}`

function buildGlobe(o, ctx) {
  o = withDefaults(DEFAULTS, o)   // this version's data and look, the deck's fields over them (lib/defaults.js)
  const g = new Group()
  const P = o.pos || [0, 0, 0]
  g.position.set(P[0] || 0, P[1] || 0, P[2] || 0)
  const R = o.radius ?? 3.8
  const tier = Math.max(0, Math.min(3, ctx.tier ?? 0))
  // fewer grains on a lower tier, each then larger. The land's ranks are a Poisson-disc order, so any threshold
  // leaves an even set; a line's are its grains' places along it bit-reversed, even only at halvings: 64 is every
  // 4th grain, 32 every 8th. (Tier 0 and 1 draw every grain.)
  const thin = [256, 256, 100, 44][tier], thinLine = [256, 256, 64, 32][tier]
  const color = lin(o.color || '#c4dcff'), hot = lin(o.hot || '#eef3ff'), litc = lin(o.lit || '#ffffff')
  const V3 = (a) => new Vector3(a[0], a[1], a[2])
  const uRot = { value: new Matrix3() }
  const shared = {
    uTime: { value: 0 }, uView: { value: 1 }, uRot, uR: { value: R }, uFar: { value: 1 }, uZ0: { value: 0.9 * R },
    uTwinkle: twinkleUniform, uMaxPS: { value: 256 },
    uInstT: { value: -1 }, uArcT: { value: -1 }, uArcFade: { value: 0 }, uInstShow: { value: 0 }, uLt: { value: 0 },
    uColor: { value: V3(color) }, uHot: { value: V3(hot) }, uLit: { value: V3(litc) },
  }
  const material = (vertexShader, fragmentShader, uniforms) => new ShaderMaterial({
    vertexShader, fragmentShader, transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending, uniforms: { ...shared, ...uniforms },
  })
  const light = V3(o.light || [-0.45, 0.5, 0.74]).normalize()
  const focus = V3(dir(...(o.from || [25.28, 54.69])))
  const earthMat = material(EARTH_VERT, DISC_FRAG, {
    uShow: { value: 0 }, uThin: { value: thin }, uThinGain: { value: Math.pow(256 / thin, 0.45) }, uThinInv: { value: 256 / thin },
    uThinLine: { value: thinLine }, uThinLineGain: { value: Math.pow(256 / thinLine, 0.3) }, uThinLineInv: { value: 256 / thinLine }, uSize: { value: o.size ?? 1 },
    uCoast: { value: o.coast ?? 1 }, uLand: { value: o.land ?? 1 }, uRelief: { value: o.relief ?? 1 }, uGrat: { value: o.graticule ?? 1 },
    uLake: { value: o.lakes ?? 1 }, uOutline: { value: o.outlineGain ?? 1 }, uLtLand: { value: o.lithuania ?? 1 }, uAtmo: { value: o.atmosphere ?? 1 },
    uNight: { value: o.night ?? 0.5 }, uLight: { value: light }, uFocus: { value: focus },
  })
  const nodeMat = material(NODE_VERT, NODE_FRAG, { uInstDim: { value: 1 }, uCore: { value: Math.max(0.5, o.instCore ?? 3.8) }, uBeacon: { value: Math.max(1.5, o.beacon ?? 3.8) } })
  const lightMat = material(LIGHT_VERT, DISC_FRAG, { uArcSize: { value: o.arcSize ?? 1 }, uSpark: { value: o.sparks ?? 0.75 } })
  const u = shared, ue = earthMat.uniforms, un = nodeMat.uniforms

  // the turn: Rz(roll) · Rx(tilt) · Ry(-C), C the longitude at the centre
  const tilt = (o.tilt ?? 26) * D2R, roll = (o.roll ?? -8) * D2R
  const m4 = new Matrix4(), mA = new Matrix4(), mB = new Matrix4()
  const rotAt = (C) => { m4.makeRotationZ(roll).multiply(mA.makeRotationX(tilt)).multiply(mB.makeRotationY(-C * D2R)); uRot.value.setFromMatrix4(m4) }

  // the arcs, as the shader draws them (for the pins)
  const from = dir(...(o.from || [25.28, 54.69]))
  // (an arc to where it starts has no direction: left out)
  const arcList = (o.arcs || []).filter((arc) => angle(from, dir(...arc.to)) > 2e-3).map((arc, k) => {
    const B = dir(...arc.to), om = angle(from, B)
    const travel = Math.max(0.2, arc.travel ?? 0.9 + 2.0 * Math.pow(om / 1.3, 0.7))
    const tail = Math.min(0.5, (arc.tail ?? 9) * D2R / om)
    return { B, om, lift: arc.lift ?? 0.16, side: arc.side ?? 0, dash: arc.dash ? 1 : 0, delay: arc.delay ?? k * 0.6, travel, tail, period: Math.max(arc.period ?? 3.4, travel * (1 + tail) + 0.25) }
  })
  const arcPoint = (arc, s, out) => {
    const so = Math.sin(arc.om), wa = Math.sin((1 - s) * arc.om) / so, wb = Math.sin(s * arc.om) / so, bell = Math.sin(Math.PI * s)
    const A = from, B = arc.B
    let nx = A[1] * B[2] - A[2] * B[1], ny = A[2] * B[0] - A[0] * B[2], nz = A[0] * B[1] - A[1] * B[0]
    const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl
    const x = A[0] * wa + B[0] * wb + nx * arc.side * bell, y = A[1] * wa + B[1] * wb + ny * arc.side * bell, z = A[2] * wa + B[2] * wb + nz * arc.side * bell
    const k = Math.min(1, Math.max(0, (arc.om - 0.3) / 0.7)), l = Math.hypot(x, y, z), h = (1.004 + arc.lift * Math.pow(bell, 0.85 + 0.6 * k * k * (3 - 2 * k))) * R / l
    return out.set(x * h, y * h, z * h)
  }
  // pins: their places on the unturned globe, and the vectors the pin events read, turned each frame
  const pinsAt = [['vilnius', V3(from).multiplyScalar(R * 1.006)]]
  arcList.forEach((arc, k) => { pinsAt.push([`arc${k}`, arcPoint(arc, 0.5, new Vector3())], [`to${k}`, V3(arc.B).multiplyScalar(R * 1.006)]) })
  const pins = pinsAt.map(([id]) => [id, new Vector3()])

  let alive = true, loaded = false, failed = false, earth = null, nodes = null, lights = null, warm = 0
  const span = o.instSpan ?? 4.2, tVil = span + T.vilnius   // the institutes light over `span` s; then Vilnius
  const asset = (src) => ctx.asset('/' + String(src).replace(/^\//, ''))
  const onDraw = (renderer, scene, camera, pin) => {
    u.uView.value = viewScale(renderer)
    if (u.uMaxPS.value === 256) { const gl = renderer.getContext(); const range = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE); if (range) u.uMaxPS.value = Math.min(1024, range[1] || 256) - 0.5 }   // null on a lost context: asked again
    pin?.(renderer, scene, camera)
  }
  fetch(asset(o.src)).then((r) => { if (!r.ok) throw new Error(r.status + ' ' + o.src); return r.arrayBuffer() }).then((buf) => {
    if (!alive) return
    const dv = new DataView(buf)
    if (dv.getUint32(0, true) !== 0x45424c47) throw new Error('not a globe 2 file: ' + o.src)   // 'GLBE'
    const hn = dv.getUint32(4, true)
    const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hn)))
    const n = head.count, rec = new DataView(buf, 8 + hn)
    const random = rng(20261215)
    // ---- the Earth's grains, and the halo's
    const NA = Math.round(9000 * [1, 1, 0.5, 0.3][tier])
    const pos = new Float32Array((n + NA) * 3), K = new Uint8Array((n + NA) * 4)
    for (let i = 0; i < n; i++) {
      const a = rec.getInt16(i * 8, true) / 100 * D2R, b = rec.getInt16(i * 8 + 2, true) / 100 * D2R, cb = Math.cos(b)
      pos[i * 3] = cb * Math.sin(a); pos[i * 3 + 1] = Math.sin(b); pos[i * 3 + 2] = cb * Math.cos(a)
      K[i * 4] = rec.getUint8(i * 8 + 4); K[i * 4 + 1] = rec.getUint8(i * 8 + 5); K[i * 4 + 2] = rec.getUint8(i * 8 + 6); K[i * 4 + 3] = rec.getUint8(i * 8 + 7)
    }
    for (let i = n; i < n + NA; i++) {
      // six in ten on the limb itself, a line; the rest a glow thinning outward
      const th = random() * Math.PI * 2, line = random() < 0.6, h = line ? 0.0016 * random() : -Math.log(1 - 0.985 * random()) * 0.011
      pos[i * 3] = Math.cos(th); pos[i * 3 + 1] = Math.sin(th); pos[i * 3 + 2] = h
      K[i * 4] = 4; K[i * 4 + 1] = Math.floor(random() * 256); K[i * 4 + 2] = line ? 255 : 0; K[i * 4 + 3] = 0   // drawn on every tier: NA is the tier's own count
    }
    const eg = new BufferGeometry()
    eg.setAttribute('position', new BufferAttribute(pos, 3))
    eg.setAttribute('aK', new BufferAttribute(K, 4))
    earth = new Points(eg, earthMat); earth.frustumCulled = false; earth.renderOrder = 10
    pinEvents(earth, g, o.name || 'globe', pins, () => shown && ue.uShow.value > 0.5)
    const pin = earth.onBeforeRender
    earth.onBeforeRender = (r, s, c) => onDraw(r, s, c, pin)
    g.add(earth)

    // ---- the institutes: from the hub outward by distance, Vilnius last. One grain an institute.
    const places = head.inst.map((p) => ({ d: dir(p.p[0] / 100, p.p[1] / 100), n: p.n || 1, v: p.v ? 1 : 0, hub: (p.i || []).some((s) => /\bCERN\b|European Organi[sz]/.test(s)) }))
    const hubPlace = places.find((p) => p.hub)
    const hub = o.hub ? dir(...o.hub) : hubPlace ? hubPlace.d : dir(6.14, 46.2)
    const others = places.filter((p) => !p.v).sort((a, b) => angle(hub, a.d) - angle(hub, b.d))
    others.forEach((p, k) => { p.start = span * Math.pow(k / Math.max(1, others.length - 1), 0.9) })
    for (const p of places) if (p.v) p.start = tVil
    const np = [], nn = [], nm = []
    const GA = Math.PI * (3 - Math.sqrt(5))
    for (const p of places) {
      // a place's institutes: a sunflower of grains about it, 0.2 degrees apart (one: on the place)
      const e1 = Math.abs(p.d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0]
      const tx = [e1[1] * p.d[2] - e1[2] * p.d[1], e1[2] * p.d[0] - e1[0] * p.d[2], e1[0] * p.d[1] - e1[1] * p.d[0]], tl = Math.hypot(...tx)
      const ty = [p.d[1] * tx[2] - p.d[2] * tx[1], p.d[2] * tx[0] - p.d[0] * tx[2], p.d[0] * tx[1] - p.d[1] * tx[0]]
      for (let k = 0; k < p.n; k++) {
        const rr = p.n > 1 ? 0.0036 * Math.sqrt(k + 0.6) : 0, ph = k * GA + 1
        const q = [0, 1, 2].map((c) => p.d[c] + (tx[c] / tl * Math.cos(ph) + ty[c] / tl * Math.sin(ph)) * rr), l = Math.hypot(...q)
        np.push(q[0] / l, q[1] / l, q[2] / l); nn.push(p.start + 0.05 * k, p.n, p.v, random()); nm.push(0, 0, 0, 1)
      }
    }
    // a solid arc's far end, which pulses as each packet lands (a dashed arc carries none: no node)
    for (const arc of arcList) if (!arc.dash) { np.push(...arc.B); nn.push(0, 1, 0, random()); nm.push(1, arc.delay, arc.travel, arc.period) }
    const ng = new BufferGeometry()
    ng.setAttribute('position', new BufferAttribute(new Float32Array(np), 3))
    ng.setAttribute('aN', new BufferAttribute(new Float32Array(nn), 4))
    ng.setAttribute('aM', new BufferAttribute(new Float32Array(nm), 4))
    nodes = new Points(ng, nodeMat); nodes.frustumCulled = false; nodes.renderOrder = 12
    g.add(nodes)

    // ---- the light: a spark to each institute, and the arcs
    const la = [], lb = [], lp = [], lq = [], ls = []
    const put = (A, B, p, q, s) => { la.push(...A); lb.push(...B); lp.push(...p); lq.push(...q); ls.push(...s) }
    if ((o.sparks ?? 0.75) > 0) for (const p of places) {
      const om = angle(hub, p.d)
      if (om < 0.004) continue   // the hub itself
      const NG = Math.round((p.v ? 48 : 20) * [1, 1, 0.75, 0.5][tier]), fly = (p.v ? 1.0 : 0.4) + 0.55 * Math.sqrt(om / Math.PI)
      const tail = Math.min(0.9, (p.v ? 0.11 : 0.05) / om), lift = 0.012 + 0.07 * om / Math.PI, side = (random() - 0.5) * 0.05 * om
      for (let k = 0; k < NG; k++) put(hub, p.d, [0, k / (NG - 1), lift, side], [p.start, fly, om, random()], [0, 0, 0, tail])
    }
    for (const arc of arcList) {
      const N = Math.round(Math.max(110, Math.min(1300, arc.om / D2R * 14)) * [1, 1, 0.7, 0.5][tier])
      for (let k = 0; k < N; k++) put(from, arc.B, [1, (k + 0.5) / N, arc.lift, arc.side], [arc.delay, arc.travel, arc.om, random()], [arc.om / D2R / N, arc.dash, arc.period, arc.dash ? Math.max(3, Math.round(arc.om / D2R / 0.8)) : arc.tail])
      if (!arc.dash) { const NP = Math.round(70 * [1, 1, 0.75, 0.5][tier]); for (let k = 0; k < NP; k++) put(from, arc.B, [2, Math.pow(k / (NP - 1), 1.4), arc.lift, arc.side], [arc.delay, arc.travel, arc.om, random()], [0, 0, arc.period, arc.tail]) }
    }
    if (la.length) {
      const lg = new BufferGeometry()
      lg.setAttribute('position', new BufferAttribute(new Float32Array(la.length), 3))   // three wants one; the shader reads aA, aB
      for (const [k, a, m] of [['aA', la, 3], ['aB', lb, 3], ['aP', lp, 4], ['aQ', lq, 4], ['aS', ls, 4]]) lg.setAttribute(k, new BufferAttribute(new Float32Array(a), m))
      lights = new Points(lg, lightMat); lights.frustumCulled = false; lights.renderOrder = 11
      g.add(lights)
    }
    loaded = true
  }).catch((e) => { failed = true; loaded = true; console.warn('stage: globe failed', e) })

  // ---- the sequence ------------------------------------------------------------------------------
  const steps = stepper(o.name || 'globe')
  const lon0 = o.lon ?? 30, turn = o.turn ?? 14, tau = Math.max(1, o.turnTau ?? 34), creep = o.creep ?? 0.03
  const focusLon = o.focusLon ?? 60, sway = o.sway ?? 2, swayPeriod = Math.max(10, o.swayPeriod ?? 90)
  const arcsLon = o.arcsLon ?? 18, arcsHold = o.arcsHold ?? 1.6, arcsTurn = Math.max(0.5, o.arcsTurn ?? 6.5)
  const arcsEnd = arcList.reduce((m, a) => Math.max(m, a.delay + a.travel), 0)
  let shown = false, last = null
  let tForm = 0, whole = false     // the forming's start; `whole`: formed at step 2, the institutes lit at once
  let mode = 0                     // 1 turning, 2 at the focus
  let cBase = lon0, cT = 0, cTurn = turn, cNow = lon0   // step 1: C = cBase − cTurn (1 − exp(−x / tau)) − creep x, x = t − cT
  let fFrom = lon0, fT = 0         // step 2: at fFrom from fT for arcsHold s, then to the focus over arcsTurn s
  let arcT0 = null, busyUntil = 0, begun = false
  const wp = new Vector3()
  const sm5 = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * x * (x * (x * 6 - 15) + 10) }
  const near = (a, b) => b + ((a - b + 540) % 360) - 180   // a, brought within half a turn of b

  return {
    group: g, labels: [],
    api: { busy: () => shown && !failed && (!loaded || last == null || last < busyUntil) },
    update(t, cam) {
      const dt = last == null ? 0 : Math.max(0, Math.min(0.25, t - last)); last = t
      u.uTime.value = t
      if (steps.fresh) {
        steps.fresh = false
        const s = steps.step
        if (!(s > 0)) { shown = false; mode = 0; arcT0 = null; u.uArcFade.value = 0 }
        else {
          if (!shown) {
            // from nothing: it forms. At step 2 with Europe in front (arcsLon), the institutes lit
            shown = true; whole = s >= 2; begun = false
            tForm = t + (whole ? o.arcsDelay ?? 0.3 : o.delay ?? 1.5)
            ue.uShow.value = 0; u.uInstShow.value = 0; u.uLt.value = whole ? 1 : 0; un.uInstDim.value = whole ? o.instDim ?? 0.2 : 1
            cBase = lon0; cT = tForm; cTurn = turn; cNow = whole ? arcsLon : lon0
            busyUntil = tForm + (whole ? T.show : T.inst + tVil + T.settle)
            mode = 0
          }
          if (s >= 2 && mode !== 2) {
            mode = 2; fFrom = near(cNow, focusLon); fT = whole ? tForm : t
            if (arcT0 == null) arcT0 = Math.max(t, tForm) + T.arcs   // (back at step 2 while they fade: they go on)
            busyUntil = Math.max(busyUntil, arcT0 + arcsEnd + 0.8, fT + arcsHold + arcsTurn)
          } else if (s < 2 && mode !== 1) {
            if (mode === 2) { cBase = cNow; cT = t; cTurn = 0 }   // back from the arcs: on from where it stands
            mode = 1
          }
        }
      }
      if (cam) { g.getWorldPosition(wp); u.uFar.value = 1 - Math.min(1, Math.max(0, (wp.distanceTo(cam) - 40) / 25)) }
      // warm: its programs and buffers are made over the first frames after the data is in, hidden, not on arrival.
      // Far from the camera (another station's slide that left its step on) nothing of it is drawn.
      g.visible = (shown && u.uFar.value > 0.002) || (loaded && !failed && warm < 3)
      if (loaded && !failed && warm < 3 && !shown) warm++
      if (!loaded || failed) return
      // the data came after the forming's start (a slow line, a page opened on its slide): the sequence starts
      // now, whole, not part-way through
      if (shown && !begun) {
        begun = true
        const late = t - tForm
        if (late > 0) { tForm += late; cT += late; if (mode === 2 && whole) fT += late; if (arcT0 != null) arcT0 += late; busyUntil += late }
      }
      const e = t - tForm
      const show = shown ? sm5(e / T.show) : 0
      ue.uShow.value = shown ? 1.2 * show : 0
      u.uInstShow.value = show
      u.uInstT.value = !shown ? -1 : whole ? e + 1000 : e - T.inst   // (whole: every institute long lit, and Vilnius' beacon running)
      // Lithuania lights with Vilnius
      const ltOn = shown && (whole || e - T.inst > tVil)
      u.uLt.value += ((ltOn ? 1 : 0) - u.uLt.value) * Math.min(1, dt * 2.2)
      const dimTo = mode === 2 ? o.instDim ?? 0.2 : 1
      un.uInstDim.value += (dimTo - un.uInstDim.value) * Math.min(1, dt * 2.5)
      // the turn
      if (mode === 2) {
        // Europe stays in front while the arcs leave, then the globe turns after the long one, as far as the
        // focus; there it sways, from rest (1 − cos: no start)
        const x = t - fT - arcsHold, k = sm5(x / arcsTurn), y = Math.max(0, x - arcsTurn)
        cNow = fFrom + (focusLon - sway * (1 - Math.cos(2 * Math.PI * y / swayPeriod)) - fFrom) * k
      } else {
        const x = Math.max(0, t - cT)
        cNow = cBase - cTurn * (1 - Math.exp(-x / tau)) - creep * x
      }
      rotAt(cNow)
      for (let i = 0; i < pins.length; i++) pins[i][1].copy(pinsAt[i][1]).applyMatrix3(uRot.value)
      // the arcs: on at step 2; away over a second when it is left
      const fadeTo = mode === 2 && arcT0 != null ? 1 : 0
      u.uArcFade.value = Math.max(0, Math.min(1, u.uArcFade.value + (fadeTo ? 1 : -1) * dt / 0.9))
      if (!fadeTo && u.uArcFade.value <= 0) arcT0 = null
      u.uArcT.value = arcT0 == null ? -1 : t - arcT0
    },
    dispose() { alive = false; steps.off() },
  }
}

export function install(registerBuilder) {
  registerBuilder('globe', buildGlobe, { fields: ['pos', 'name'] })
}
