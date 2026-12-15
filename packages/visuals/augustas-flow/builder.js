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
// sent up again. Every action (a part of the loop, a tool, a gate) drops an entry into the provenance log, a
// line that only grows: full, it moves on to the left and the oldest entries pass out of view.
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
// 2.4 s). 2 it draws back to its place behind the field's far right corner, still at work, and its output pours
// into the field: grains leave the spectrum for every tile as the tiles land, then for each tower as it starts to
// rise (pentaquark-channels' own order and timing), and go on trickling to the open tiles. Give the field's
// object `from:` this form's output at step 2 (visual.json's companion has it for the default places).
// Anchors and pins (for <AugustasLabels>): every label of flow.json by its id, and `title`. The pin event also
// carries `levels` { show, aside } (0..1): how far the form has come up, how far it has drawn back.
import { Group, Color, Vector3, Vector4, BufferAttribute } from 'three'
import { stepper, GRAIN_GLSL, grainMaterial, grainPoints, grainGeometry } from 'slidev-addon-stage'
import meta from './visual.json'
import { withDefaults } from '../lib/defaults.js'
import { pinEvents } from '../lib/pins.js'
import flow from './input/flow.json'
import { layout, labels, placeAt, toObject, stateAt, bez, smooth, span, TIMING } from './layout.js'
import fieldTable from '../pentaquark-channels/input/channels.json'
import fieldMeta from '../pentaquark-channels/visual.json'
import { layout as fieldLayout, TIMING as FIELD_TIMING, STAGES as FIELD_STAGES, HEIGHTS as FIELD_HEIGHTS } from '../pentaquark-channels/layout.js'

export { layout, labels, placeAt, toObject, stateAt, flow }

export const VERSION = meta.version
const { type: _type, ...DEFAULTS } = meta.object
// the grains at tier 0, about (density 1): the form 62 700, the pour 11 300. A weaker tier draws its share of
// half its budget (the field stands on the same slide and takes the other half): all at tier 1, 30 000 at tier 2,
// 15 000 at tier 3
const FULL = 74000
const SLOTS = 8, LOG_SLOTS = 96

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
  gl_FragColor = vec4(pow(vColor * a, vec3(2.2)), 1.0);
}`

// aK.x is the grain's kind:
//   0 the structure   y: its light (0-15: a tool, a part of the loop, a gate, a predicted peak; -1 none), z: its
//                     share of the light unlit, w: what its light adds (negative: its share of the spectrum's flash)
//   1 a way           y: waves along it, z: where on it (0..1), w: its share; light runs along it
//   2 a mover         y: which (0 the agent's light, 1 a call, 2 an answer, 3 the result, 4-7 entries falling to
//                     the log), z: 1 on the light's ring, w: 1 in its core
//   3 a log entry     y: its slot (the entries reuse 96 slots), w: 1 its core
//   4 the pour        (the second points object, in the object's own frame) y: 0 once, 1 again and again;
//                     z: when it lands (s after step 2), w: how long it flies; aHome: where it lands
const VERT = GRAIN_GLSL + /* glsl */ `
attribute vec3 aHome, aCol;
attribute vec4 aK;
attribute float aSeed;
uniform float uShow, uFade, uSize, uAlpha, uGrain, uLog, uLogN, uLogStep, uBack, uFlash, uT2, uHide2, uSpeed;
uniform vec3 uLogP, uOut;
uniform float uLit[16];
uniform vec4 uMv[${SLOTS}];
uniform float uMr[${SLOTS}];
void main() {
  if (uFade <= 0.002) { hide(); return; }
  vec3 p = aHome, col = aCol; float a = uAlpha * uFade, size = uSize * uGrain;
  if (aK.x < 1.5) {
    // the terraces come up from the tools on: each grain settles a little from above
    float g = ease((uShow * 1.75 - (0.55 * clamp(aHome.y / 5.2, 0.0, 1.0) + 0.3 * aSeed)) / 0.6);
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
      float w = pow(0.5 + 0.5 * sin(6.2832 * (aK.z * aK.y - uTime * uSpeed) + aSeed * 0.8), 3.0);
      a *= aK.w * (0.34 + 0.66 * w);
      col = mix(col, vec3(1.0), 0.5 * w);
      size *= 0.85 + 0.25 * w;
    }
  } else if (aK.x < 2.5) {
    int k = int(aK.y + 0.5);
    vec4 m = uMv[k];
    if (m.w <= 0.004) { hide(); return; }
    float r = uMr[k];
    if (aK.z > 0.5) {
      // the ring round the agent's light: it turns, and breathes
      p = m.xyz + turnY(aHome, uTime * 1.6) * r * (1.9 + 0.2 * sin(uTime * 3.0));
      a *= 0.55 * m.w;
      size *= 0.8;
    } else {
      p = m.xyz + turnY(aHome, uTime * (0.6 + aSeed)) * r;
      a *= m.w * (0.65 + 0.9 * aK.w);
      size *= 0.85 + 0.5 * aK.w;
    }
    col = mix(col, vec3(1.0), aK.w);
    // a result on its way back is dimmer and bluer
    if (k == 3) col = mix(col, vec3(0.42, 0.6, 1.0), 0.7 * uBack);
    a *= smoothstep(0.85, 1.0, uShow);
  } else if (aK.x < 3.5) {
    float k = ceil(uLog) - 1.0;
    float i = k - mod(k - aK.y, ${LOG_SLOTS}.0);
    if (i < 0.0) { hide(); return; }
    float shift = max(0.0, uLog - (uLogN - 1.0)), age = uLog - i;
    p = uLogP + vec3((i - shift) * uLogStep, 0.05, 0.0) + aHome * vec3(0.03, 0.09, 0.03);
    a *= clamp(age, 0.0, 1.0) * smoothstep(-9.0, -1.0, i - shift) * (0.5 + 0.9 * exp(-age * 0.7)) * (0.6 + 0.8 * aK.w);
    col = mix(col, vec3(1.0), 0.6 * exp(-age * 0.7));
    size *= 1.25 + 0.8 * exp(-age * 0.7);
    a *= smoothstep(0.85, 1.0, uShow);
  } else {
    if (uT2 > 1e8) { hide(); return; }
    float e = uTime - uT2, k;
    float out2 = uHide2 > 1e8 ? 1.0 : 1.0 - smoothstep(0.0, 0.8, uTime - uHide2);
    if (aK.y < 0.5) k = (e - aK.z + aK.w) / aK.w;
    else {
      float P = 5.0 + 6.0 * aSeed;
      k = fract((e - aK.z) / P + aSeed * 3.7) * P / aK.w;
      out2 *= smoothstep(0.0, 2.0, e - aK.z);
    }
    if (k <= 0.0 || k >= 1.0 || out2 <= 0.002) { hide(); return; }
    float u = k * k * (3.0 - 2.0 * k);
    // a strand to each tile: its grains share the strand's bow (position.x up, .y sideways), a little apart
    vec3 from = uOut + (vec3(hash(aSeed * 3.1), hash(aSeed * 5.3), hash(aSeed * 7.7)) - 0.5) * 0.3;
    vec3 d = aHome - from, side = normalize(vec3(-d.z, 0.0, d.x));
    float bow = sin(3.14159 * u), j = hash(aSeed * 9.1) - 0.5;
    p = mix(from, aHome, u) + vec3(0.0, position.x * (1.0 + 0.16 * j), 0.0) * bow + side * (position.y + 0.14 * j) * bow;
    a = uAlpha * uFade * out2 * (aK.y < 0.5 ? 1.5 : 0.6) * pow(sin(3.14159 * k), 0.6);
    col = mix(col, vec3(1.0), 0.45 * (1.0 - u));
    size = uSize * (0.85 + 0.4 * (1.0 - u));
  }
  if (a <= 0.003) { hide(); return; }
  place(p, size, a, col, aSeed);
}`

function build(o, ctx) {
  o = withDefaults(DEFAULTS, o)
  const name = o.name || 'aug'
  const g = new Group(); g.name = 'augustas-flow:' + name
  g.position.set(o.pos?.[0] || 0, o.pos?.[1] || 0, o.pos?.[2] || 0)
  const rig = new Group(); g.add(rig)
  rig.rotation.order = 'YXZ'
  const random = seeded(o.seed ?? 11)
  const L = layout(flow, o), G = L.G
  const T = { ...TIMING, ...(o.timing || {}) }
  const thin = Math.min(1, ((ctx?.budget || 300000) * 0.5) / FULL) * (o.density ?? 1)
  const C = { blue: lin('#8fb8ff'), pale: lin('#cfe2ff'), white: lin('#ffffff'), deep: lin('#5b93ff') }

  const recs = []   // [x, y, z, kind, a, b, c, r, g, b]
  const put = (p, k, c) => recs.push([p[0], p[1], p[2], k[0], k[1], k[2], k[3], c[0], c[1], c[2]])
  const n_ = (x) => Math.max(1, Math.round(x * thin))
  const seg = (a, b, n, k, c, jit = 0.012) => { for (let i = 0; i < n; i++) { const u = random(); put([a[0] + (b[0] - a[0]) * u + (random() - 0.5) * jit, a[1] + (b[1] - a[1]) * u + (random() - 0.5) * jit, a[2] + (b[2] - a[2]) * u + (random() - 0.5) * jit], k, c) } }
  const way = (pts, n, waves, share, c) => { for (let i = 0; i < n; i++) { const u = random(), p = pts(u); put([p[0] + (random() - 0.5) * 0.02, p[1] + (random() - 0.5) * 0.02, p[2] + (random() - 0.5) * 0.02], [1, waves, u, share], c) } }

  // ---- the three terraces: an outline and a faint floor; the physicists' the whitest
  L.levels.forEach((lv, k) => {
    const [x0, x1] = G.plat, z0 = lv.z - G.depth / 2, z1 = lv.z + G.depth / 2, y = lv.y
    const c = k === 2 ? C.white : k === 1 ? C.pale : C.blue
    const cs = [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]]
    for (let e = 0; e < 4; e++) { const a = cs[e], b = cs[(e + 1) % 4]; seg(a, b, n_(150 * Math.hypot(b[0] - a[0], b[2] - a[2])), [0, -1, e === 2 ? 0.95 : 0.62, 0], c) }
    for (let i = n_(2600); i > 0; i--) put([x0 + random() * (x1 - x0), y, z0 + random() * (z1 - z0)], [0, -1, 0.16, 0], c)
    // a second, fainter line under the front edge: the terrace has a thickness
    seg([x0, y - 0.14, z1], [x1, y - 0.14, z1], n_(700), [0, -1, 0.3, 0], c)
    for (const x of [x0, x1]) seg([x, y, z1], [x, y - 0.14, z1], n_(30), [0, -1, 0.5, 0], c)
  })

  // ---- the tools: hexagonal blocks; the top lights while the tool works
  const HEX = Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 6 + (i * Math.PI) / 3; return [Math.cos(a), Math.sin(a)] })
  L.tools.forEach((t, k) => {
    const R = 0.47, h = 0.42, [x, y, z] = t.p
    for (let i = 0; i < 6; i++) {
      const a = HEX[i], b = HEX[(i + 1) % 6]
      for (const yy of [y, y + h]) seg([x + R * a[0], yy, z + R * a[1]], [x + R * b[0], yy, z + R * b[1]], n_(yy > y ? 150 : 80), [0, k, yy > y ? 0.85 : 0.45, 0.6], C.blue)
      seg([x + R * a[0], y, z + R * a[1]], [x + R * a[0], y + h, z + R * a[1]], n_(60), [0, k, 0.6, 0.6], C.blue)
      // a wall, faint
      for (let j = n_(70); j > 0; j--) { const u = random(); put([x + R * (a[0] + (b[0] - a[0]) * u), y + random() * h, z + R * (a[1] + (b[1] - a[1]) * u)], [0, k, 0.16, 0.5], C.blue) }
    }
    // the top's face: dark until the tool is called
    for (let j = n_(620); j > 0; j--) { const i = Math.floor(random() * 6), a = HEX[i], b = HEX[(i + 1) % 6]; let u = random(), v = random(); if (u + v > 1) { u = 1 - u; v = 1 - v } put([x + R * (a[0] * u + b[0] * v), y + h, z + R * (a[1] * u + b[1] * v)], [0, k, 0.05, 0.32], C.pale) }
  })

  // ---- the agent's four parts: shells; a part fills with light as the loop's light reaches it
  const ball = () => { for (;;) { const v = [random() * 2 - 1, random() * 2 - 1, random() * 2 - 1], d = v[0] * v[0] + v[1] * v[1] + v[2] * v[2]; if (d <= 1 && d > 1e-4) return v } }
  const onSphere = () => { const v = ball(), d = Math.hypot(...v); return v.map((x) => x / d) }
  L.nodes.forEach((nd, k) => {
    const r = 0.27
    for (let j = n_(520); j > 0; j--) { const v = onSphere(); put([nd.p[0] + v[0] * r, nd.p[1] + v[1] * r, nd.p[2] + v[2] * r], [0, 4 + k, 0.55, 0.5], C.pale) }
    for (let j = n_(260); j > 0; j--) { const v = ball(); put([nd.p[0] + v[0] * r * 0.8, nd.p[1] + v[1] * r * 0.8, nd.p[2] + v[2] * r * 0.8], [0, 4 + k, 0.0, 0.42], C.white) }
    // its foot on the terrace
    for (let j = n_(90); j > 0; j--) { const a = random() * 6.2832; put([nd.p[0] + 0.3 * Math.cos(a), L.levels[1].y, nd.p[2] + 0.3 * Math.sin(a)], [0, -1, 0.4, 0], C.pale) }
  })
  // the loop: along the four parts, and back round behind them; light runs along it
  const lineLoop = (u) => [L.X[0] + (L.X[3] - L.X[0]) * u, L.nodes[0].p[1], L.nodes[0].p[2]]
  way(lineLoop, n_(1300), 5, 0.75, C.blue)
  way(L.loopBack, n_(1400), 6, 0.75, C.blue)

  // ---- the gates: standing diamonds (octahedra); a gate fills with light as a result reaches it
  L.gates.forEach((gt, k) => {
    const h = 0.52, w = 0.36, [x, y, z] = gt.p
    const eq = [[x + w, y, z], [x, y, z + w], [x - w, y, z], [x, y, z - w]], tips = [[x, y + h, z], [x, y - h, z]]
    for (let i = 0; i < 4; i++) {
      seg(eq[i], eq[(i + 1) % 4], n_(90), [0, 8 + k, 0.7, 0.4], C.white)
      for (const tip of tips) {
        seg(tip, eq[i], n_(110), [0, 8 + k, 0.8, 0.4], C.white)
        for (let j = n_(110); j > 0; j--) { let u = random(), v = random(); if (u + v > 1) { u = 1 - u; v = 1 - v } const a = eq[i], b = eq[(i + 1) % 4]; put([tip[0] + (a[0] - tip[0]) * u + (b[0] - tip[0]) * v, tip[1] + (a[1] - tip[1]) * u + (b[1] - tip[1]) * v, tip[2] + (a[2] - tip[2]) * u + (b[2] - tip[2]) * v], [0, 8 + k, 0.04, 0.34], C.white) }
      }
    }
    for (let j = n_(90); j > 0; j--) { const a = random() * 6.2832; put([x + 0.3 * Math.cos(a), L.levels[2].y, z + 0.3 * Math.sin(a)], [0, -1, 0.45, 0], C.white) }
    seg([x, L.levels[2].y, z], [x, y - h, z], n_(20), [0, -1, 0.5, 0], C.white)
  })

  // ---- the ways: the data in, the agent's calls down, the results up; and, faint, out and back
  for (const d of L.data) way((u) => [d[0][0] + (d[1][0] - d[0][0]) * u, d[0][1], d[0][2]], n_(620), 7, 0.75, C.blue)
  for (const c of L.calls) way((u) => bez(c, u), n_(380), 3, 0.62, C.blue)
  for (const c of L.ups) way((u) => bez(c, u), n_(380), 3, 0.62, C.pale)
  for (const c of [L.outs[1], L.back]) for (let i = n_(300); i > 0; i--) { const p = bez(c, random()); put(p, [0, -1, 0.2, 0], c === L.back ? C.deep : C.pale) }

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

  // ---- what moves: the agent's light (with its ring), a call, an answer, the result, entries on their way down
  const per = [300, 110, 110, 260, 60, 60, 60, 60]
  for (let s = 0; s < SLOTS; s++) {
    const c = s === 0 || s === 3 ? C.pale : C.blue
    for (let j = n_(per[s]); j > 0; j--) { const v = ball(), core = random() < 0.3 ? 1 : 0, k = core ? 0.4 : 1; put([v[0] * k, v[1] * k, v[2] * k], [2, s, 0, core], c) }
    if (s === 0) for (let j = n_(170); j > 0; j--) { const a = random() * 6.2832; put([Math.cos(a), (random() - 0.5) * 0.06, Math.sin(a)], [2, 0, 1, 0], C.white) }
  }
  // ---- the log: a faint track, and its entries (a core and a few grains round it each)
  seg(L.log.p, [L.log.p[0] + (L.log.n - 1) * L.log.step, L.log.p[1], L.log.p[2]], n_(700), [0, -1, 0.22, 0], C.blue)
  for (let s = 0; s < LOG_SLOTS; s++) { for (let j = 0; j < 2; j++) put([0, 0, 0], [3, s, 0, 1], C.pale); for (let j = 0; j < 7; j++) { const v = ball(); put(v, [3, s, 0, 0], C.blue) } }

  // (`position` is free in a grain's geometry: the pour keeps each strand's bow there)
  const pack = (list) => {
    const n = list.length
    const home = new Float32Array(n * 3), k4 = new Float32Array(n * 4), col = new Float32Array(n * 3), seed = new Float32Array(n), pos = new Float32Array(n * 3)
    list.forEach((r, i) => { home.set(r.slice(0, 3), i * 3); k4.set(r.slice(3, 7), i * 4); col.set(r.slice(7, 10), i * 3); seed[i] = random(); if (r[10] != null) { pos[i * 3] = r[10]; pos[i * 3 + 1] = r[11] } })
    const geo = grainGeometry(n, { position: pos, aHome: [home, 3], aCol: [col, 3], aSeed: [seed, 1] })
    geo.setAttribute('aK', new BufferAttribute(k4, 4))
    return geo
  }
  const formN = recs.length
  const formGeo = pack(recs)

  // ---- the pour (step 2): from the output to the field's tiles, as the field's own order has them come up
  recs.length = 0
  const fo = { ...fieldMeta.object, ...(o.fieldObject || {}) }
  const F = fieldLayout(fieldTable, fo), FT = { ...FIELD_TIMING, ...(fo.timing || {}) }, FH = { ...FIELD_HEIGHTS, ...(fo.heights || {}) }
  const fAt = o.field || [0, 0, 0], fw = fo.width ?? 0.8
  const out2 = toObject(L.outNode, placeAt(1, o))
  for (const t of F.towers) {
    const at = () => [fAt[0] + t.x + (random() - 0.5) * fw * 0.9, fAt[1] + 0.03, fAt[2] + t.z + (random() - 0.5) * fw * 0.9]
    // the strand's bow: higher and wider the further the tile is from the output
    const far = Math.hypot(fAt[0] + t.x - out2[0], fAt[2] + t.z - out2[2])
    const bow = [0.45 + 0.1 * far + 0.4 * random(), (random() - 0.5) * 0.12 * far]
    const grain = (k, c) => { const r = [...at(), ...k, ...c, ...bow]; recs.push(r) }
    // with the tile as it lands (the field's own tile grains take 0.3 s a seed and about a second: its builder)
    const tile = ((t.row * 0.16 + t.col * 0.05) * Math.max(FT.field, 0.5)) / 1.8
    for (let j = n_(230); j > 0; j--) grain([4, 0, tile + 0.95 + random() ** 2 * 0.45, 1.2 + random() * 0.2], C.blue)
    // then a bunch for each tower as it starts to rise (an open tile: as the open field's turn comes)
    const turn = FT[FIELD_STAGES[t.stage]] + t.delay
    const tall = FH[t.status] || 0
    for (let j = n_(tall > 0 ? 130 + 110 * tall : 110); j > 0; j--) grain([4, 0, turn + 0.1 + random() ** 2 * 0.5, 1.25 + random() * 0.2], C.pale)
    // and, for as long as the slide is up, a few grains now and then to the tiles still open
    if (t.stage === 2) for (let j = n_(36); j > 0; j--) grain([4, 1, FT.open + 3.0 + random() * 4, 1.8 + random() * 0.8], C.blue)
  }
  const pourN = recs.length
  const pourGeo = pack(recs)

  const mv = Array.from({ length: SLOTS }, () => new Vector4(0, 0, 0, 0))
  const mat = grainMaterial(VERT, {
    uShow: { value: 0 }, uFade: { value: 0 }, uGrain: { value: 1 },
    // fewer grains on a weak tier: each a little larger and brighter, so the form keeps its light
    uSize: { value: (o.size ?? 0.5) * Math.min(thin, 1) ** -0.3 }, uAlpha: { value: (o.alpha ?? 0.8) * Math.min(thin, 1) ** -0.18 },
    uLog: { value: 0 }, uLogN: { value: L.log.n }, uLogStep: { value: L.log.step }, uLogP: { value: new Vector3(...L.log.p) },
    uBack: { value: 0 }, uFlash: { value: 0 }, uSpeed: { value: o.speed ?? 0.45 },
    uT2: { value: 1e9 }, uHide2: { value: 1e9 }, uOut: { value: new Vector3() },
    uLit: { value: new Array(16).fill(0) }, uMv: { value: mv }, uMr: { value: new Array(SLOTS).fill(0.2) },
  }, { near: { size: 14, from: 1, to: 3 }, fragmentShader: FRAG })
  const u = mat.uniforms
  const form = grainPoints(formGeo, mat), pour = grainPoints(pourGeo, mat)
  rig.add(form); g.add(pour)
  g.userData.grains = formN + pourN

  const pins = Object.entries(L.anchors).map(([id, p]) => [id, new Vector3(...p)])
  const s = stepper(name)
  // now: the world's time. t1: when the form began to come up. aside: how far it has drawn back (0 at work, 1
  // behind the field), moving from a0 since tA toward `want`
  let now = 0, warm = 3, t1 = -1e9, hideT = 1e9, shown = false
  let aside = 0, a0 = 0, want = 0, tA = -1e9, cameUp = -1e9
  const scale0 = placeAt(0, o).scale
  const setPlace = () => {
    const P = placeAt(aside, o)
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
      aside = a0 = want = target; tA = -1e9
      t1 = target ? now - T.build - 3 * T.loop : now
      if (!was) cameUp = now
      setPlace()
    } else if (target !== want) { a0 = aside; want = target; tA = now }
    // every arrival at step 2 pours (the field plays its order on every arrival too)
    if (target) { u.uT2.value = now; u.uHide2.value = 1e9 } else if (u.uT2.value < 1e8 && u.uHide2.value > 1e8) u.uHide2.value = now
  }
  const moving = () => aside !== want
  pinEvents(form, rig, name, pins, () => shown && u.uShow.value > 0.02, () => ({ levels: { show: u.uShow.value, aside: smooth(aside) } }))
  const P0 = placeAt(0, o)
  return {
    group: g, labels: [], frameScale: u.uPixelRatio,
    anchors: new Map(Object.entries(L.anchors).map(([id, p]) => [`${name}-${id}`, new Vector3(...toObject(p, P0))])),
    api: { busy: () => shown && (now - t1 < span(T) || moving()) },
    update(t) {
      now = t; u.uTime.value = t
      if (s.fresh) { s.fresh = false; apply() }
      if (moving()) {
        const k = Math.min(1, (t - tA) / T.move)
        aside = k >= 1 ? want : a0 + (want - a0) * k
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
      u.uLog.value = st.log; u.uBack.value = st.back; u.uFlash.value = st.flash
      for (const m of mv) m.w = 0
      mv[0].set(st.spark[0], st.spark[1], st.spark[2], st.sparkLevel); u.uMr.value[0] = 0.2
      let drop = 4
      for (const m of st.movers) {
        const k = m.kind === 'call' ? 1 : m.kind === 'answer' ? 2 : m.kind === 'result' ? 3 : drop < SLOTS ? drop++ : -1
        if (k < 0) continue
        mv[k].set(m.p[0], m.p[1], m.p[2], m.level); u.uMr.value[k] = m.r
      }
    },
    dispose() { s.off() },
  }
}

export function install(registerBuilder) {
  registerBuilder('augustas-flow', build, { fields: ['pos', 'name'] })
}
