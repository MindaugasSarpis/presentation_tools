// augustas-flow: the architecture of AUGUSTAS (the owner's ERC Starting Grant proposal: Autonomous Universal
// Generative Unbiased Spectroscopy Toolkit for Anomaly Searches) as a world of grains at work. Three terraces:
//
//   in front, lowest      the deterministic physics tools: Datasets, Calibration, Amplitude fit · GPU, Anomaly statistics
//   a step up             the agent's loop: Plan → Call tools → Verify → Document, a light going round it
//   on top, at the back   the physicists' four gates: Strategy, Blind results, Unblinding, Publication
//
// and what happens between them, again and again: LHCb's data streams in to the tools; the agent's light reaches
// "Call tools" and a call goes down to a tool, which lights and answers up to "Verify"; after "Document" the
// result rises to its gate, the gate lights, and the result is released on (to the next gate's column; from the
// last gate out to the spectrum, where a predicted peak fills in) or routed back down to the tools, reworked and
// sent up again. Every action (a part of the loop, a tool, a gate) sends an entry down into the provenance log, a
// row that fills from the left and only grows: full, it moves on to the left and the oldest entries pass out of
// view. What travels is drawn as traffic: the data a stream of grains into the first tool; a call, an answer, a
// result and a log entry each a run of grains with a head and a tail along its way; a gate that releases sends
// out a ring, one that routes back flickers and the result falls back dim and blue.
//
// The words and the structure are input/flow.json (the proposal's architecture figure as LPPM's AugustasFlow.vue
// redrew it); layout.js holds every place and the story's timing as plain functions. Nothing here is data: the
// spectrum is the figure's schematic (three observed peaks, four predicted ones), not a measurement.
//
//   { type: augustas-flow, name, pos, work?: { pos, lean, yaw, scale }, aside?: { … } (where the form stands at
//     step 1 and at step 2, the object's frame: layout.js PLACES), field?: [x, y, z] (where the pentaquark-channels
//     object stands, relative to this one: [0, 0, 0], the same station and pos), fieldObject?: { pitch, stagger,
//     width, timing } (what the deck set on that object, if anything), timing?: { loop, build, move, … },
//     size?: 0.5, alpha?: 0.8, density?: 1, seed?: 11 }
// Steps: 0 hidden. 1 the world at work, filling the frame (on arrival the terraces come up, the tools first, in
// 2.4 s). 2 it draws back to its place behind the field's far right corner, still at work, and its output runs
// into the field as one stream along the ground: down from the spectrum, along the field's right edge, off into
// each row and on to every tile (the far row first, as the field's own tiles land); a second and a third run go
// to the low towers and the open tiles as their turns come (none to the tall towers: they flash on their own),
// and a few grains go on trickling to the open tiles. Give the field's object `from:` this form's output at
// step 2 (visual.json's companion has it for the default places).
// Anchors and pins (for <AugustasLabels>): every label of flow.json by its id, and `tag`. The pin event also
// carries `levels` { show, aside } (0..1): how far the form has come up, how far it has drawn back.
import { Group, Color, Vector2, Vector3, Vector4, BufferAttribute } from 'three'
import { stepper, GRAIN_GLSL, grainMaterial, grainPoints, grainGeometry } from 'slidev-addon-stage'
import meta from './visual.json'
import { withDefaults } from '../lib/defaults.js'
import { pinEvents } from '../lib/pins.js'
import flow from './input/flow.json'
import { layout, labels, placeAt, toObject, stateAt, trunk, away, bez, span, fields, wordAnchors } from './layout.js'
import fieldTable from '../pentaquark-channels/input/channels.json'
import fieldMeta from '../pentaquark-channels/visual.json'
import { layout as fieldLayout, TIMING as FIELD_TIMING, STAGES as FIELD_STAGES, HEIGHTS as FIELD_HEIGHTS } from '../pentaquark-channels/layout.js'

export { layout, labels, placeAt, toObject, stateAt, fields, flow }

export const VERSION = meta.version
const { type: _type, ...DEFAULTS } = meta.object
// the grains at tiers 0 and 1, about (density 1): the form 78 200, the stream to the field 9 700. The field stands
// on the same slide (105 000; 60 000 and 30 000 at tiers 2 and 3) and so does the dust, and the slide's lit
// grains have a budget by tier (the stage's GRAIN_BUDGET: 600 000, 320 000, 120 000, 60 000): at tiers 2 and 3
// this form takes 0.36 of a builder's budget there (21 600, 10 800), which keeps the slide within it
const FULL = 88000, WEAK_SHARE = 0.36
const RUNS = 7, LOG_SLOTS = 64

const lin = (hex) => { const c = new Color(hex); return [c.r, c.g, c.b] }
function seeded(seed) {
  let a = seed >>> 0
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

const FRAG = /* glsl */ `
varying vec3 vColor; varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = (1.0 - smoothstep(0.2, 0.5, d)) * vAlpha;
  gl_FragColor = vec4(pow(max(vColor * a, 0.0), vec3(2.2)), 1.0);
}`

// aK.x is the grain's kind:
//   0 the structure   y: its light (0-15: a tool, a part of the loop, a gate, a predicted peak; -1 none), z: its
//                     share of the light unlit, w: what its light adds (negative: its share of the spectrum's flash)
//   1 a way           y: waves along it, z: where on it (0..1), w: its share; light runs along it
//   2 a run           y: which (0 the call, 1 the answer, 2 the result, 3-6 entries on their way to the log),
//                     z: how far behind the head (0..1 of the tail), w: 1 in its core; aHome: its place in the bunch
//   3 a log entry     y: its slot (the entries reuse 64 slots), z: how high in its bar (0..1), w: 1 its core
//   4 the stream to the field (the second points object, in the object's own frame) y: 0 once, 1 again and again;
//                     z: when it sets off (s after step 2), w: how long it runs; aHome: the tile it runs to;
//                     position: the shares of its way spent to the trunk's foot and to its row, and where
//                     (x) its row leaves the trunk
//   5 the data        y: where across the stream (-0.5..0.5), z: where along it at time 0, w: its speed's share
//   6 a gate's ring   y: the gate, z: where round it; aHome: the gate
//   7 the agent's light   z: 1 on its ring, w: 1 in its core
const VERT = GRAIN_GLSL + /* glsl */ `
attribute vec3 aHome, aCol;
attribute vec4 aK;
attribute float aSeed;
uniform float uShow, uFade, uSize, uAlpha, uGrain, uLog, uLogN, uLogStep, uLogHigh, uBack, uFlash, uT2, uHide2, uSpeed, uDw;
uniform vec3 uLogP, uOut, uDa, uDb, uTrunk;
uniform float uLit[16];
uniform float uRing[4];
uniform vec3 uCa[${RUNS}], uCb[${RUNS}], uCc[${RUNS}], uCd[${RUNS}];
uniform vec4 uCp[${RUNS}];   // the head's place on its way, the tail's length, the bunch's radius, the level
uniform vec2 uCs[${RUNS}];   // whether its grains show while still at the start, and once at the end
uniform vec4 uSpark;
void main() {
  if (uFade <= 0.002) { hide(); return; }
  vec3 p = aHome, col = aCol; float a = uAlpha * uFade, size = uSize * uGrain;
  float up = smoothstep(0.85, 1.0, uShow);   // what moves comes once the terraces stand
  if (aK.x < 1.5) {
    // the terraces come up from the tools on: each grain settles a little from above
    float g = ease((uShow * 1.75 - (0.55 * clamp(aHome.y / 6.6, 0.0, 1.0) + 0.3 * aSeed)) / 0.6);
    if (g <= 0.001) { hide(); return; }
    p.y += (1.0 - g) * 0.7;
    a *= g;
    if (aK.x < 0.5) {
      float lit = aK.y < -0.5 ? 0.0 : uLit[int(aK.y + 0.5)];
      float fl = aK.w < 0.0 ? -aK.w * uFlash : 0.0;
      a *= aK.z + max(aK.w, 0.0) * lit + fl;
      col = mix(col, vec3(1.0), 0.75 * lit * step(0.001, aK.w));
      size *= 1.0 + 0.25 * lit * step(0.001, aK.w);
    } else {
      float w = pow(max(0.0, 0.5 + 0.5 * sin(6.2832 * (aK.z * aK.y - uTime * uSpeed) + aSeed * 0.8)), 3.0);
      a *= aK.w * (0.4 + 0.6 * w);
      col = mix(col, vec3(1.0), 0.4 * w);
      size *= 0.85 + 0.2 * w;
    }
  } else if (aK.x < 2.5) {
    int k = int(aK.y + 0.5);
    vec4 c = uCp[k];
    if (c.w <= 0.004) { hide(); return; }
    float q = c.x - aK.z * c.y;
    vec2 se = uCs[k];
    if ((q <= 0.0 && se.x < 0.5) || (q >= 1.0 && se.y < 0.5)) { hide(); return; }
    q = clamp(q, 0.0, 1.0);
    float v = 1.0 - q;
    vec3 at = v * v * v * uCa[k] + 3.0 * v * v * q * uCb[k] + 3.0 * v * q * q * uCc[k] + q * q * q * uCd[k];
    // on the way a grain keeps its place behind the head, thinner and fainter toward the tail's end; gathered at
    // an end the bunch is a ball
    float lag = aK.z * step(0.001, q) * step(q, 0.999);
    p = at + turnY(aHome, uTime * (0.6 + aSeed)) * c.z * (1.0 - 0.6 * lag);
    a *= c.w * (0.8 + 0.9 * aK.w) * (1.0 - 0.6 * lag) * up;
    size *= (1.2 + 0.5 * aK.w) * (1.0 - 0.3 * lag);
    col = mix(col, vec3(1.0), aK.w);
    // a result on its way back is dimmer and bluer
    if (k == 2) { col = mix(col, vec3(0.36, 0.56, 1.0), 0.8 * uBack); a *= 1.0 - 0.3 * uBack; }
  } else if (aK.x < 3.5) {
    float k = ceil(uLog) - 1.0;
    float i = k - mod(k - aK.y, ${LOG_SLOTS}.0);
    if (i < 0.0) { hide(); return; }
    float shift = max(0.0, uLog - (uLogN - 1.0)), age = uLog - i, fresh = exp(-age * 0.6);
    // an entry: a short bar standing in its place; the newest taller and whiter
    p = uLogP + vec3((i - shift) * uLogStep + aHome.x * 0.022, 0.02 + aK.z * uLogHigh * (1.0 + 0.7 * fresh), aHome.z * 0.022);
    a *= clamp(age, 0.0, 1.0) * smoothstep(-7.0, -0.5, i - shift) * (0.85 + 0.7 * fresh) * (0.8 + 0.5 * aK.w) * up;
    col = mix(col, vec3(1.0), 0.7 * fresh);
    size *= 1.1 + 0.4 * fresh;
  } else if (aK.x < 4.5) {
    if (uT2 > 1e8) { hide(); return; }
    float e = uTime - uT2, k;
    float out2 = uHide2 > 1e8 ? 1.0 : 1.0 - smoothstep(0.0, 0.8, uTime - uHide2);
    float dur = max(aK.w, 1e-3);
    if (aK.y < 0.5) k = (e - aK.z) / dur;
    else {
      float P = 6.0 + 6.0 * aSeed;
      k = fract((e - aK.z) / P + aSeed * 3.7) * P / dur;
      out2 *= smoothstep(0.0, 2.0, e - aK.z);
    }
    if (k <= 0.0 || k >= 1.0 || out2 <= 0.002) { hide(); return; }
    // one stream along the ground: from the output down to the trunk's foot, along the field's right edge to the
    // tile's row, and along the row to the tile
    vec3 G = uTrunk, B = vec3(position.z, uTrunk.y, max(aHome.z, uTrunk.z));
    if (k < position.x) { float q = k / max(position.x, 1e-4); p = mix(uOut, G, q * q * (3.0 - 2.0 * q)); }
    else if (k < position.y) p = mix(G, B, (k - position.x) / max(position.y - position.x, 1e-4));
    else p = mix(B, aHome, (k - position.y) / max(1.0 - position.y, 1e-4));
    p += vec3(hash(aSeed * 3.1) - 0.5, 0.0, hash(aSeed * 7.7) - 0.5) * 0.2;
    a = uAlpha * uFade * out2 * (aK.y < 0.5 ? 0.95 : 0.5) * smoothstep(0.0, 0.06, k) * (1.0 - smoothstep(0.82, 1.0, k));
    col = mix(col, vec3(1.0), 0.35 * (1.0 - k));
    size = uSize * 0.85;
  } else if (aK.x < 5.5) {
    // the data: grains run in from the left and draw together into the first tool
    float f = fract(aK.z + uTime * 0.28 * aK.w);
    float fun = 1.0 - 0.82 * smoothstep(0.45, 1.0, f);
    p = mix(uDa, uDb, f) + vec3(0.0, aHome.y * 0.1 * fun, aK.y * uDw * fun);
    a *= 0.8 * smoothstep(0.0, 0.14, f) * (1.0 - smoothstep(0.93, 1.0, f)) * smoothstep(0.15, 0.45, uShow);
    col = mix(col, vec3(1.0), 0.5 * smoothstep(0.6, 1.0, f));
    size *= 0.95;
  } else if (aK.x < 6.5) {
    float ph = uRing[int(aK.y + 0.5)];
    if (ph <= 0.001) { hide(); return; }
    float rr = 0.45 + 1.7 * ph * (2.0 - ph) * 0.5;
    p = aHome + vec3(cos(aK.z) * rr, 0.03 * sin(aK.z * 7.0), sin(aK.z) * rr);
    a *= 0.95 * pow(max(0.0, 1.0 - ph), 1.3) * up;
    size *= 1.1;
  } else {
    if (uSpark.w <= 0.004) { hide(); return; }
    if (aK.z > 0.5) {
      // the ring round the agent's light: it turns, and breathes
      p = uSpark.xyz + turnY(aHome, uTime * 1.6) * (0.44 + 0.05 * sin(uTime * 3.0));
      a *= 0.6 * uSpark.w * up;
      size *= 0.85;
    } else {
      p = uSpark.xyz + turnY(aHome, uTime * (0.6 + aSeed)) * 0.24;
      a *= uSpark.w * (0.65 + 0.9 * aK.w) * up;
      size *= 0.95 + 0.55 * aK.w;
    }
    col = mix(col, vec3(1.0), aK.w);
  }
  if (a <= 0.003) { hide(); return; }
  place(p, size, a, col, aSeed);
}`

function build(o, ctx) {
  o = fields(withDefaults(DEFAULTS, o))   // `work`, `aside`, `timing`, `geo`, `field` whole (layout.js)
  const name = o.name || 'aug'
  const g = new Group(); g.name = 'augustas-flow:' + name
  g.position.set(o.pos?.[0] || 0, o.pos?.[1] || 0, o.pos?.[2] || 0)
  const rig = new Group(); g.add(rig)
  rig.rotation.order = 'YXZ'
  const random = seeded(o.seed ?? 11)
  const L = layout(flow, o), G = L.G
  const T = o.timing
  const budget = ctx?.budget || 300000
  const thin = Math.min(1, (budget >= 160000 ? budget : budget * WEAK_SHARE) / FULL) * (o.density ?? 1)
  const C = { blue: lin('#8fb8ff'), pale: lin('#cfe2ff'), white: lin('#ffffff'), deep: lin('#5b93ff') }

  const recs = []   // [x, y, z, kind, a, b, c, r, g, b, (position x, y, z)]
  const put = (p, k, c) => recs.push([p[0], p[1], p[2], k[0], k[1], k[2], k[3], c[0], c[1], c[2]])
  const n_ = (x) => Math.max(1, Math.round(x * thin))
  const seg = (a, b, n, k, c, jit = 0.012) => { for (let i = 0; i < n; i++) { const u = random(); put([a[0] + (b[0] - a[0]) * u + (random() - 0.5) * jit, a[1] + (b[1] - a[1]) * u + (random() - 0.5) * jit, a[2] + (b[2] - a[2]) * u + (random() - 0.5) * jit], k, c) } }
  const way = (pts, n, waves, share, c, jit = 0.035) => { for (let i = 0; i < n; i++) { const u = random(), p = pts(u); put([p[0] + (random() - 0.5) * jit, p[1] + (random() - 0.5) * jit, p[2] + (random() - 0.5) * jit], [1, waves, u, share], c) } }
  const ball = () => { for (;;) { const v = [random() * 2 - 1, random() * 2 - 1, random() * 2 - 1], d = v[0] * v[0] + v[1] * v[1] + v[2] * v[2]; if (d <= 1 && d > 1e-4) return v } }
  const onSphere = () => { const v = ball(), d = Math.hypot(...v); return v.map((x) => x / d) }

  // ---- the three terraces: an outline and a faint floor; the physicists' the whitest
  L.levels.forEach((lv, k) => {
    const [x0, x1] = G.plat, z0 = lv.z - G.depth / 2, z1 = lv.z + G.depth / 2, y = lv.y
    const c = k === 2 ? C.white : k === 1 ? C.pale : C.blue
    const cs = [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]]
    for (let e = 0; e < 4; e++) { const a = cs[e], b = cs[(e + 1) % 4]; seg(a, b, n_(150 * Math.hypot(b[0] - a[0], b[2] - a[2])), [0, -1, e === 2 ? 0.95 : 0.62, 0], c) }
    for (let i = n_(3200); i > 0; i--) put([x0 + random() * (x1 - x0), y, z0 + random() * (z1 - z0)], [0, -1, 0.16, 0], c)
    // a second, fainter line under the front edge: the terrace has a thickness
    seg([x0, y - 0.16, z1], [x1, y - 0.16, z1], n_(850), [0, -1, 0.3, 0], c)
    for (const x of [x0, x1]) seg([x, y, z1], [x, y - 0.16, z1], n_(30), [0, -1, 0.5, 0], c)
  })

  // ---- the tools: hexagonal blocks; the top lights while the tool works
  const HEX = Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 6 + (i * Math.PI) / 3; return [Math.cos(a), Math.sin(a)] })
  L.tools.forEach((t, k) => {
    const R = 0.52, h = 0.46, [x, y, z] = t.p
    for (let i = 0; i < 6; i++) {
      const a = HEX[i], b = HEX[(i + 1) % 6]
      for (const yy of [y, y + h]) seg([x + R * a[0], yy, z + R * a[1]], [x + R * b[0], yy, z + R * b[1]], n_(yy > y ? 160 : 85), [0, k, yy > y ? 0.85 : 0.45, 0.6], C.blue)
      seg([x + R * a[0], y, z + R * a[1]], [x + R * a[0], y + h, z + R * a[1]], n_(64), [0, k, 0.6, 0.6], C.blue)
      // a wall, faint
      for (let j = n_(76); j > 0; j--) { const u = random(); put([x + R * (a[0] + (b[0] - a[0]) * u), y + random() * h, z + R * (a[1] + (b[1] - a[1]) * u)], [0, k, 0.16, 0.5], C.blue) }
    }
    // the top's face: dark until the tool is called
    for (let j = n_(680); j > 0; j--) { const i = Math.floor(random() * 6), a = HEX[i], b = HEX[(i + 1) % 6]; let u = random(), v = random(); if (u + v > 1) { u = 1 - u; v = 1 - v } put([x + R * (a[0] * u + b[0] * v), y + h, z + R * (a[1] * u + b[1] * v)], [0, k, 0.05, 0.32], C.pale) }
  })

  // ---- the agent's four parts: shells; a part fills with light as the loop's light reaches it
  L.nodes.forEach((nd, k) => {
    const r = 0.3
    for (let j = n_(560); j > 0; j--) { const v = onSphere(); put([nd.p[0] + v[0] * r, nd.p[1] + v[1] * r, nd.p[2] + v[2] * r], [0, 4 + k, 0.55, 0.5], C.pale) }
    for (let j = n_(280); j > 0; j--) { const v = ball(); put([nd.p[0] + v[0] * r * 0.8, nd.p[1] + v[1] * r * 0.8, nd.p[2] + v[2] * r * 0.8], [0, 4 + k, 0.0, 0.42], C.white) }
    // its foot on the terrace
    for (let j = n_(96); j > 0; j--) { const a = random() * 6.2832; put([nd.p[0] + 0.33 * Math.cos(a), L.levels[1].y, nd.p[2] + 0.33 * Math.sin(a)], [0, -1, 0.4, 0], C.pale) }
  })
  // the loop: along the four parts, and back round behind them; light runs along it
  const lineLoop = (u) => [L.X[0] + (L.X[3] - L.X[0]) * u, L.nodes[0].p[1], L.nodes[0].p[2]]
  way(lineLoop, n_(1700), 5, 0.8, C.blue)
  way(L.loopBack, n_(1800), 6, 0.8, C.blue)

  // ---- the gates: standing diamonds (octahedra); a gate fills with light as a result reaches it
  L.gates.forEach((gt, k) => {
    const h = 0.56, w = 0.4, [x, y, z] = gt.p
    const eq = [[x + w, y, z], [x, y, z + w], [x - w, y, z], [x, y, z - w]], tips = [[x, y + h, z], [x, y - h, z]]
    for (let i = 0; i < 4; i++) {
      seg(eq[i], eq[(i + 1) % 4], n_(96), [0, 8 + k, 0.7, 0.4], C.white)
      for (const tip of tips) {
        seg(tip, eq[i], n_(118), [0, 8 + k, 0.8, 0.4], C.white)
        for (let j = n_(118); j > 0; j--) { let u = random(), v = random(); if (u + v > 1) { u = 1 - u; v = 1 - v } const a = eq[i], b = eq[(i + 1) % 4]; put([tip[0] + (a[0] - tip[0]) * u + (b[0] - tip[0]) * v, tip[1] + (a[1] - tip[1]) * u + (b[1] - tip[1]) * v, tip[2] + (a[2] - tip[2]) * u + (b[2] - tip[2]) * v], [0, 8 + k, 0.04, 0.34], C.white) }
      }
    }
    for (let j = n_(96); j > 0; j--) { const a = random() * 6.2832; put([x + 0.33 * Math.cos(a), L.levels[2].y, z + 0.33 * Math.sin(a)], [0, -1, 0.45, 0], C.white) }
    seg([x, L.levels[2].y, z], [x, y - h, z], n_(20), [0, -1, 0.5, 0], C.white)
    // the ring it sends out as it releases
    for (let j = n_(190); j > 0; j--) put(gt.p, [6, k, random() * 6.2832, 0], C.white)
  })

  // ---- the ways: the agent's calls down, the tools' answers up, the results up; and, faint, out and back
  for (const c of L.calls) way((u) => bez(c, u), n_(520), 3, 0.6, C.blue)
  for (const c of L.answers) way((u) => bez(c, u), n_(300), 3, 0.3, C.blue)
  for (const c of L.ups) way((u) => bez(c, u), n_(520), 3, 0.6, C.pale)
  for (const c of [...L.ons, L.outs[1], L.back]) for (let i = n_(260); i > 0; i--) { const p = bez(c, random()); put(p, [0, -1, 0.2, 0], c === L.back ? C.deep : C.pale) }

  // ---- the data: a stream of grains into the first tool, a little denser along three lanes; its bed, faint
  for (let i = n_(3600); i > 0; i--) {
    const lane = random() < 0.6 ? (Math.floor(random() * 3) - 1) * 0.3 + (random() - 0.5) * 0.09 : random() - 0.5
    put([0, random() * 2 - 1, 0], [5, lane, random(), 0.8 + 0.4 * random()], random() < 0.25 ? C.pale : C.blue)
  }
  for (const dz of [-0.5, 0.5]) seg([L.data.from[0], L.levels[0].y + 0.02, L.data.from[2] + dz * L.data.width], [G.plat[0], L.levels[0].y + 0.02, L.data.from[2] + dz * L.data.width], n_(260), [0, -1, 0.22, 0], C.blue)

  // ---- the output: the spectrum's axis, three observed peaks whole, four predicted ones in outline
  const S = L.spectrum
  seg([S.x0, S.y, S.z], [S.x1, S.y, S.z], n_(520), [0, -1, 0.8, 0], C.pale)
  const bell = (x, pk) => pk.h * Math.exp(-0.5 * ((x - pk.x) / S.w) ** 2)
  const peak = (pk, k, seen) => {
    const outline = n_(seen ? 420 : 300), fill = n_(seen ? 800 : 700)
    for (let i = 0; i < outline; i++) {
      // even along the curve's height, both flanks: the tip and the foot get their share
      const yy = pk.h * (1 - random() ** 1.6), dx = S.w * Math.sqrt(-2 * Math.log(Math.max(yy / pk.h, 1e-3))) * (random() < 0.5 ? -1 : 1)
      if (!seen && Math.floor((yy / pk.h) * 9) % 2) continue   // a predicted peak's outline is dashed
      put([pk.x + dx + (random() - 0.5) * 0.012, S.y + yy, S.z + (random() - 0.5) * 0.02], [0, seen ? -1 : 12 + k, seen ? 0.95 : 0.6, seen ? -0.9 : 0.5], seen ? C.white : C.blue)
    }
    for (let i = 0; i < fill; i++) {
      const x = pk.x + (random() * 2 - 1) * 2.6 * S.w, yy = random() * bell(x, pk)
      put([x, S.y + yy, S.z + (random() - 0.5) * 0.1], [0, seen ? -1 : 12 + k, seen ? 0.5 : 0.0, seen ? -0.7 : 0.75], seen ? C.pale : C.white)
    }
  }
  S.observed.forEach((pk, k) => peak(pk, k, true))
  S.predicted.forEach((pk, k) => peak(pk, k, false))

  // ---- what travels: the call, the answer, the result, four log entries (runs: a head and a tail), and the
  // agent's light with its ring
  const per = [380, 380, 620, 220, 220, 220, 220]
  for (let s = 0; s < RUNS; s++) {
    const c = s === 2 ? C.pale : C.blue
    for (let j = n_(per[s]); j > 0; j--) { const v = ball(), core = random() < 0.3 ? 1 : 0, k = core ? 0.4 : 1; put([v[0] * k, v[1] * k, v[2] * k], [2, s, core ? random() ** 3 * 0.3 : random() ** 2.2, core], c) }
  }
  for (let j = n_(340); j > 0; j--) { const v = ball(), core = random() < 0.3 ? 1 : 0, k = core ? 0.4 : 1; put([v[0] * k, v[1] * k, v[2] * k], [7, 0, 0, core], C.pale) }
  for (let j = n_(200); j > 0; j--) { const a = random() * 6.2832; put([Math.cos(a), (random() - 0.5) * 0.06, Math.sin(a)], [7, 0, 1, 0], C.white) }

  // ---- the log: a row of places (a faint mark each, on a faint line), and its entries, a short bar each
  const logEnd = [L.log.p[0] + (L.log.n - 1) * L.log.step, L.log.p[1], L.log.p[2]]
  seg(L.log.p, logEnd, n_(900), [0, -1, 0.3, 0], C.blue)
  for (let i = 0; i < L.log.n; i++) { const x = L.log.p[0] + i * L.log.step; seg([x, L.log.p[1], L.log.p[2]], [x, L.log.p[1] + 0.06, L.log.p[2]], n_(5), [0, -1, 0.3, 0], C.blue, 0.006) }
  for (let s = 0; s < LOG_SLOTS; s++) { const per = Math.max(6, n_(22)); for (let j = 0; j < per; j++) { const core = j < per / 3 ? 1 : 0; put([random() * 2 - 1, 0, random() * 2 - 1], [3, s, (j + random()) / per, core], core ? C.pale : C.blue) } }

  // (`position` is free in a grain's geometry: the stream to the field keeps its way's shares there)
  const pack = (list) => {
    const n = list.length
    const home = new Float32Array(n * 3), k4 = new Float32Array(n * 4), col = new Float32Array(n * 3), seed = new Float32Array(n), pos = new Float32Array(n * 3)
    list.forEach((r, i) => { home.set(r.slice(0, 3), i * 3); k4.set(r.slice(3, 7), i * 4); col.set(r.slice(7, 10), i * 3); seed[i] = random(); if (r[10] != null) pos.set(r.slice(10, 13), i * 3) })
    const geo = grainGeometry(n, { position: pos, aHome: [home, 3], aCol: [col, 3], aSeed: [seed, 1] })
    geo.setAttribute('aK', new BufferAttribute(k4, 4))
    return geo
  }
  const formN = recs.length
  const formGeo = pack(recs)

  // ---- the stream to the field (step 2): from the output along the ground to every tile
  recs.length = 0
  const fo = { ...fieldMeta.object, ...(o.fieldObject || {}) }
  const F = fieldLayout(fieldTable, fo), FT = { ...FIELD_TIMING, ...(fo.timing || {}) }, FH = { ...FIELD_HEIGHTS, ...(fo.heights || {}) }
  const fAt = o.field, fw = fo.width ?? 0.8
  const TR = trunk(L, o), SPEED = 12
  for (const t of F.towers) {
    const cx = fAt[0] + t.x, cz = fAt[2] + t.z
    // its way: the output → the trunk's foot → along the field's right edge to the row → along the row
    const bx = TR.at(t.z), bz = Math.max(t.z, TR.z)
    const l1 = Math.hypot(TR.out[0] - TR.x, TR.out[1] - TR.y, TR.out[2] - TR.z), l2 = Math.hypot(bx - TR.x, bz - TR.z), l3 = Math.hypot(bx - t.x, bz - t.z)
    const len = l1 + l2 + l3, f1 = Math.max(0.1, l1 / len), f2 = Math.max(f1 + 0.001, f1 + (1 - f1) * (l2 / Math.max(l2 + l3, 1e-3)))
    const dur = 0.35 + len / SPEED
    const grain = (k, c) => recs.push([cx + (random() - 0.5) * fw * 0.85, fAt[1] + 0.04, cz + (random() - 0.5) * fw * 0.85, ...k, ...c, f1, f2, fAt[0] + bx])
    // at once on the click, the far row first: a second or so of stream, as the field's own tiles land
    for (let j = n_(250); j > 0; j--) grain([4, 0, 0.05 + t.row * 0.07 + random() * 0.95, dur * (0.94 + 0.12 * random())], random() < 0.3 ? C.pale : C.blue)
    // then a shorter run to the low towers and the open tiles as their turns come; none to a tall tower, which
    // flashes on its own as it rises
    const tall = FH[t.status] || 0, turn = FT[FIELD_STAGES[t.stage]] + t.delay
    if (tall < 1) for (let j = n_(110); j > 0; j--) grain([4, 0, Math.max(2.6, turn - dur * 0.85) + random() * 0.7, dur * (0.94 + 0.12 * random())], C.blue)
    // and, for as long as the slide is up, a few grains now and then to the tiles still open
    if (t.stage === 2) for (let j = n_(30); j > 0; j--) grain([4, 1, FT.open + 3.0 + random() * 4, dur * 1.5], C.blue)
  }
  const pourN = recs.length
  const pourGeo = pack(recs)

  const vec3s = () => Array.from({ length: RUNS }, () => new Vector3())
  const mat = grainMaterial(VERT, {
    uShow: { value: 0 }, uFade: { value: 0 }, uGrain: { value: 1 },
    // fewer grains on a weak tier: each a little larger and brighter, so the form keeps its light
    uSize: { value: (o.size ?? 0.5) * Math.min(thin, 1) ** -0.3 }, uAlpha: { value: (o.alpha ?? 0.8) * Math.min(thin, 1) ** -0.18 },
    uLog: { value: 0 }, uLogN: { value: L.log.n }, uLogStep: { value: L.log.step }, uLogHigh: { value: L.log.high }, uLogP: { value: new Vector3(...L.log.p) },
    uBack: { value: 0 }, uFlash: { value: 0 }, uSpeed: { value: o.speed ?? 0.45 },
    uDa: { value: new Vector3(...L.data.from) }, uDb: { value: new Vector3(...L.data.to) }, uDw: { value: L.data.width },
    uT2: { value: 1e9 }, uHide2: { value: 1e9 }, uOut: { value: new Vector3() }, uTrunk: { value: new Vector3(fAt[0] + TR.x, fAt[1] + TR.y, fAt[2] + TR.z) },
    uLit: { value: new Array(16).fill(0) }, uRing: { value: [0, 0, 0, 0] }, uSpark: { value: new Vector4() },
    uCa: { value: vec3s() }, uCb: { value: vec3s() }, uCc: { value: vec3s() }, uCd: { value: vec3s() },
    uCp: { value: Array.from({ length: RUNS }, () => new Vector4()) }, uCs: { value: Array.from({ length: RUNS }, () => new Vector2()) },
  }, { near: { size: 14, from: 1, to: 3 }, fragmentShader: FRAG })
  const u = mat.uniforms
  const form = grainPoints(formGeo, mat), pour = grainPoints(pourGeo, mat)
  rig.add(form); g.add(pour)
  g.userData.grains = formN + pourN

  // the words' anchors, and each part's name where it hangs at the 18 px floor (`w-<part id>`: wordAnchors)
  const pins = [...Object.entries(L.anchors), ...Object.entries(wordAnchors(L)).map(([id, p]) => [`w-${id}`, p])].map(([id, p]) => [id, new Vector3(...p)])
  const s = stepper(name)
  // now: the world's time. t1: when the form began to come up. gone: how much of the way back's time has passed
  // (0 at work, 1 behind the field), moving from g0 since tA toward `want`; cameUp: when it last came up from hidden
  let now = 0, warm = 3, t1 = -1e9, hideT = 1e9, shown = false
  let gone = 0, g0 = 0, want = 0, tA = -1e9, cameUp = -1e9
  const scale0 = placeAt(0, o).scale
  const setPlace = () => {
    const P = placeAt(away(gone), o)
    rig.position.set(P.pos[0], P.pos[1], P.pos[2])
    rig.rotation.set((P.lean * Math.PI) / 180, (P.yaw * Math.PI) / 180, 0)
    rig.scale.setScalar(P.scale)
    // a grain keeps (most of) its share of the form as the form draws back, not its size on screen
    u.uGrain.value = (P.scale / scale0) ** 0.85
    const out = toObject(L.outNode, P)
    u.uOut.value.set(out[0], out[1], out[2])
  }
  setPlace()
  const apply = () => {
    const k = s.step, was = shown
    if (k <= 0) { if (shown) { shown = false; hideT = now; if (u.uT2.value < 1e8 && u.uHide2.value > 1e8) u.uHide2.value = now } return }
    shown = true; hideT = 1e9
    const target = k >= 2 ? 1 : 0
    // reached at step 2 (a slide entered at its click, a back-step from the next slide: the slide's `steps:` say 1
    // and its <StageSteps> 2 a moment later) it stands behind the field at once, some rounds into its story
    if (!was || (target && now - cameUp < 0.4)) {
      gone = g0 = want = target; tA = -1e9
      t1 = target ? now - T.build - 3 * T.loop : now
      if (!was) cameUp = now
      setPlace()
    } else if (target !== want) { g0 = gone; want = target; tA = now }
    // every arrival at step 2 sets the stream off (the field plays its order on every arrival too)
    if (target) { u.uT2.value = now; u.uHide2.value = 1e9 } else if (u.uT2.value < 1e8 && u.uHide2.value > 1e8) u.uHide2.value = now
  }
  const moving = () => gone !== want
  // with each frame's pins: how far the form has come up and drawn back, each part's light (`lit`: the tools 0-3, the
  // agent's parts 4-7, the gates 8-11) and the output's flash, so a part's name can light with its part
  pinEvents(form, rig, name, pins, () => shown && u.uShow.value > 0.02, () => ({ levels: { show: u.uShow.value, aside: away(gone) }, lit: Array.from(u.uLit.value.slice(0, 12)), flash: u.uFlash.value }))
  const P0 = placeAt(0, o)
  const SLOT = { call: 0, answer: 1, result: 2 }
  return {
    group: g, labels: [], frameScale: u.uPixelRatio,
    anchors: new Map(Object.entries(L.anchors).map(([id, p]) => [`${name}-${id}`, new Vector3(...toObject(p, P0))])),
    api: { busy: () => shown && (now - t1 < span(T) || moving()) },
    update(t) {
      now = t; u.uTime.value = t
      if (s.fresh) { s.fresh = false; apply() }
      if (moving()) {
        // back in the same time, by the same curve read the other way
        const k = Math.min(1, (t - tA) / T.move)
        gone = k >= 1 ? want : g0 + (want - g0) * k
        setPlace()
      }
      const live = shown || hideT < 1e8
      u.uShow.value = live ? Math.min(1, Math.max(0, (t - t1) / T.build)) : 0
      u.uFade.value = shown ? Math.min(1, (t - t1) / 0.4 + 0.001) : hideT < 1e8 ? Math.max(0, 1 - (t - hideT) / T.hide) : 0
      if (!shown && hideT < 1e8 && u.uFade.value <= 0) { hideT = 1e9; u.uT2.value = 1e9; u.uHide2.value = 1e9 }
      if (u.uHide2.value < 1e8 && t - u.uHide2.value > 0.9) { u.uT2.value = 1e9; u.uHide2.value = 1e9 }
      g.visible = live || warm > 0
      if (warm > 0) warm--
      if (!live) return
      const st = stateAt(t - t1 - T.build, L, T)
      for (let i = 0; i < 16; i++) u.uLit.value[i] = st.lit[i]
      for (let i = 0; i < 4; i++) u.uRing.value[i] = st.rings[i]
      u.uLog.value = st.log; u.uBack.value = st.back; u.uFlash.value = st.flash
      u.uSpark.value.set(st.spark[0], st.spark[1], st.spark[2], st.sparkLevel)
      for (const c of u.uCp.value) c.w = 0
      let drop = 3
      for (const r of st.runs) {
        const k = SLOT[r.kind] ?? (drop < RUNS ? drop++ : -1)
        if (k < 0) continue
        u.uCa.value[k].fromArray(r.path[0]); u.uCb.value[k].fromArray(r.path[1]); u.uCc.value[k].fromArray(r.path[2]); u.uCd.value[k].fromArray(r.path[3])
        u.uCp.value[k].set(r.h, r.tail, r.r, r.level); u.uCs.value[k].set(r.start, r.end)
      }
    },
    dispose() { s.off() },
  }
}

export function install(registerBuilder) {
  registerBuilder('augustas-flow', build, { fields: ['pos', 'name'] })
}
