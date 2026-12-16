// pentaquark-channels: the b-hadron decay channels in which hidden-charm pentaquarks are, or could be, searched
// for, as a field of towers. One tower a channel; its height and colour say its STATUS and nothing else:
//
//   observed     a pentaquark candidate observed in the channel            tall, white
//   evidence     evidence (3 to 5σ)                                        middle, pale blue
//   searched     a published search found no significant signal            low, blue
//   decay_seen   the decay is observed, no pentaquark search published     a low step, dim
//   unexplored   proposed in print, the decay itself not yet published     an empty dashed tile, grains stirring
//                                                                          just over it (lower than any step)
//
// The channels, their status and the source of each are input/channels.json (researched on 14 Dec 2026 from
// LHCb's papers, the PDG's 2026 pentaquark review and the papers that propose the open channels; the talks'
// facts bank holds the claims). Rows are the system a state would show in (J/ψ p; another charmonium with a
// proton; an open-charm pair; J/ψ Λ; J/ψ Ξ or ηc Ξ), a row's channels in the order of their status.
//
//   { type: pentaquark-channels, name, pos, pitch?: [1.9, 2.15] (units between towers, between rows: room for a
//     label under each tile), stagger?: 0.5 (every second row this share of a step to the right), width?: 0.8 (a tower's side), heights?: { observed: 1.6, evidence: 1.05, searched:
//     0.45, decay_seen: 0.22 } (low enough that a tower does not stand over the label of the row behind),
//     colors?: { observed, evidence, searched, decay_seen, unexplored }, dim?: { decay_seen: 0.62 } (a status's share
//     of its colour's light), from?: [x, y, z] (where the grains come
//     from as the field appears, the object's frame: a deck puts it where its schematic's output box is on screen),
//     timing?: { field: 1.8, known: 1.5, searched: 4.4, open: 6.2 } (s after the step: the tiles are down, the
//     known towers start, the searched, the open field), size?: 0.5, alpha?: 0.9, shade?, edge?, key?, seed?: 7 }
// Steps: 0 hidden; 1 the field appears and plays its order: tiles, then the channels with a state observed or
// with evidence (Λb⁰ → J/ψ p K⁻ first), then the searched ones, then everything still open. Every arrival at
// step 1 plays the order (about 10 s), also a slide opened at its last click or stepped back to.
// Anchors (and pins, for the addon's <PentaquarkChannelLabels>): `<id>` at each tile's front edge, `row-<k>` at
// the left of each row. The pin event also carries `levels` { field, known, searched, open, ids: { <id> } }
// (0..1, layout.js's levelsAt), so each label comes up with its own tower.
import { Group, Color, Vector3, Vector4, BufferAttribute } from 'three'
import { stepper, GRAIN_GLSL, grainMaterial, grainPoints, grainGeometry } from 'slidev-addon-stage'
import meta from './visual.json'
import { withDefaults } from '../lib/defaults.js'
import { pinEvents } from '../lib/pins.js'
import table from './input/channels.json'
import { layout, levelsAt, span as spanOf, TIMING, HEIGHTS } from './layout.js'

export { layout, table }

export const VERSION = meta.version
const { type: _type, ...DEFAULTS } = meta.object
const CLASS = ['observed', 'evidence', 'searched', 'decay_seen', 'unexplored']
// the grains of the whole field at tier 0, about: a weaker tier draws its budget's share of them, at most all
const FULL = 105000

const lin = (hex) => { const c = new Color(hex); return [c.r, c.g, c.b] }
function seeded(seed) {
  let a = seed >>> 0
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

const FRAG = /* glsl */ `
varying vec3 vColor; varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = (1.0 - smoothstep(0.22, 0.5, d)) * vAlpha;
  gl_FragColor = vec4(pow(vColor * a, vec3(2.2)), 1.0);
}`

// aHome: the grain's place with its tower at full height (y from 0 at the floor); aN: its face's normal; aK: x the
// kind (0 a tile's grain, 1 a tower's wall or top, 2 a rising grain of an open tile), y its stage (0 known, 1
// searched, 2 open), z the delay within its stage (s; for a tile: within the field's arrival), w 1 on an edge
const VERT = GRAIN_GLSL + /* glsl */ `
attribute vec3 aHome, aN, aCol;
attribute vec4 aK;
attribute float aSeed;
uniform float uT0, uHideT, uSize, uAlpha, uShade, uEdge;
uniform vec3 uFrom, uKey;
uniform vec4 uAt;   // s after uT0: the tiles are down, the known towers start, the searched, the open field
void main() {
  if (uT0 > 1e8) { hide(); return; }
  float e = uTime - uT0;
  float fade = uHideT > 1e8 ? 1.0 : 1.0 - smoothstep(0.0, 1.0, uTime - uHideT);
  vec3 p = aHome; float a = uAlpha, size = uSize;
  float stage = aK.y < 0.5 ? uAt.y : (aK.y < 1.5 ? uAt.z : uAt.w);
  if (aK.x < 0.5) {
    // a tile: its grains come from uFrom on an arc and settle, row by row
    float k = ease((e - 0.3 * aSeed - aK.z) / max(uAt.x * 0.55, 0.4));
    vec3 start = uFrom + (vec3(hash(aSeed * 3.1), hash(aSeed * 5.3), hash(aSeed * 7.7)) - 0.5) * 0.5;
    p = mix(start, aHome, k) + vec3(0.0, 1.4 * sin(3.14159 * k) * (0.4 + 0.6 * aSeed), 0.0);
    // an open tile is faint until the open field's turn, then it stands out
    float open = aK.y > 1.5 ? mix(0.5, 1.25, smoothstep(0.0, 1.2, e - stage)) : 0.7;
    a *= smoothstep(0.35, 0.95, k) * open * (0.3 + 0.4 * aK.w);   // faint in flight (they fly as one bunch: their light would add up to a flash), whole as they land
    size *= 0.8;
  } else if (aK.x < 1.5) {
    // a tower: it grows from its tile at its stage's turn, brighter while it does
    float g = ease((e - stage - aK.z) / 1.5);
    p.y = aHome.y * g;
    float rising = g * (1.0 - g) * 4.0;
    vec3 nv = normalize(mat3(modelViewMatrix) * aN), v = normalize(-(modelViewMatrix * vec4(p, 1.0)).xyz);
    float lit = abs(dot(aN, uKey));
    a *= step(0.001, g) * mix(uShade, 1.0, lit) * mix(0.25, 1.0, smoothstep(0.0, 0.5, abs(dot(nv, v)))) * (1.0 + uEdge * aK.w) * (1.0 + 0.8 * rising);
    size *= 1.0 - 0.2 * aK.w;
  } else {
    // an open tile's grains: they stir just over it and fade, again and again, once the open field's turn has
    // come. They stay under the lowest step (decay_seen): height says status, and this tile has no tower
    float on = smoothstep(0.0, 1.5, e - stage - aK.z);
    float u = fract(uTime * (0.10 + 0.08 * aSeed) + aSeed * 7.0);
    p.y = aHome.y + u * (0.08 + 0.08 * aSeed);
    a *= on * 0.9 * sin(3.14159 * u);
    size *= 0.85;
  }
  place(p, size, a * fade, aCol, aSeed);
}`

function build(o, ctx) {
  o = withDefaults(DEFAULTS, o)
  const g = new Group(); g.name = 'pentaquark-channels:' + (o.name || '')
  g.position.set(o.pos?.[0] || 0, o.pos?.[1] || 0, o.pos?.[2] || 0)
  const random = seeded(o.seed ?? 7)
  const L = layout(table, o), W = o.width ?? 0.8, hw = W / 2
  const H = { ...HEIGHTS, ...(o.heights || {}) }
  const DIM = { decay_seen: 0.62, ...(o.dim || {}) }
  const COL = Object.fromEntries(CLASS.map((c) => [c, lin(o.colors?.[c] || '#9cc4ff').map((v) => v * (DIM[c] ?? 1))]))
  const thin = Math.min(1, (ctx.budget || 300000) / FULL)
  const T = { ...TIMING, ...(o.timing || {}) }
  const recs = []   // [x, y, z, nx, ny, nz, kind, stage, delay, edge, r, g, b]
  const put = (x, y, z, n, kind, stage, delay, edge, c) => recs.push([x, y, z, n[0], n[1], n[2], kind, stage, delay, edge, c[0], c[1], c[2]])
  for (const t of L.towers) {
    const { stage, delay } = t, c = COL[t.status], h = H[t.status]
    const tileDelay = (t.row * 0.16 + t.col * 0.05) * Math.max(T.field, 0.5) / 1.8   // the tiles land row by row, from the far row on
    // the tile: a faint fill and its outline (an unexplored tile's outline is dashed)
    const nFill = Math.round(260 * thin), nEdge = Math.round(240 * thin)
    for (let i = 0; i < nFill; i++) put(t.x + (random() - 0.5) * W, 0, t.z + (random() - 0.5) * W, [0, 1, 0], 0, stage, tileDelay, 0, c.map((v) => v * 0.55))
    for (let i = 0; i < nEdge; i++) {
      const s = random() * 4, k = Math.floor(s), f = (s - k - 0.5) * W
      const [x, z] = k === 0 ? [f, -hw] : k === 1 ? [hw, f] : k === 2 ? [f, hw] : [-hw, f]
      if (t.status === 'unexplored' && Math.floor((s - k) * 6) % 2) continue
      put(t.x + x, 0, t.z + z, [0, 1, 0], 0, stage, tileDelay, 1, c)
    }
    if (h > 0) {
      // the walls, the top, and their edges
      const per = 950 * thin, nWall = Math.round(per * 4 * W * h), nTop = Math.round(per * W * W)
      for (let i = 0; i < nWall; i++) {
        const k = Math.floor(random() * 4), f = (random() - 0.5) * W, y = random() * h
        const [x, z, n] = k === 0 ? [f, -hw, [0, 0, -1]] : k === 1 ? [hw, f, [1, 0, 0]] : k === 2 ? [f, hw, [0, 0, 1]] : [-hw, f, [-1, 0, 0]]
        put(t.x + x, y, t.z + z, n, 1, stage, delay, 0, c)
      }
      for (let i = 0; i < nTop; i++) put(t.x + (random() - 0.5) * W, h, t.z + (random() - 0.5) * W, [0, 1, 0], 1, stage, delay, 0, c)
      const run = 4 * h + 4 * W, nE = Math.round(420 * thin * run)
      for (let i = 0; i < nE; i++) {
        const s = random() * run
        if (s < 4 * h) {
          // an upright edge
          const k = Math.floor(s / h), y = s - k * h, sx = k % 2 ? 1 : -1, sz = k < 2 ? 1 : -1
          put(t.x + sx * hw, y, t.z + sz * hw, [0.7071 * sx, 0, 0.7071 * sz], 1, stage, delay, 1, c)
        } else {
          // the top's rim
          const q = (s - 4 * h) / W, k = Math.min(3, Math.floor(q)), f = (q - k - 0.5) * W
          const [x, z, n] = k === 0 ? [f, -hw, [0, 0.7071, -0.7071]] : k === 1 ? [hw, f, [0.7071, 0.7071, 0]] : k === 2 ? [f, hw, [0, 0.7071, 0.7071]] : [-hw, f, [-0.7071, 0.7071, 0]]
          put(t.x + x, h, t.z + z, n, 1, stage, delay, 1, c)
        }
      }
    } else {
      const n = Math.round(520 * thin)
      for (let i = 0; i < n; i++) put(t.x + (random() - 0.5) * W * 0.9, 0.02, t.z + (random() - 0.5) * W * 0.9, [0, 1, 0], 2, stage, delay, 0, COL.unexplored)
    }
  }
  const n = recs.length
  const home = new Float32Array(n * 3), nrm = new Float32Array(n * 3), k4 = new Float32Array(n * 4), col = new Float32Array(n * 3), seed = new Float32Array(n)
  recs.forEach((r, i) => { home.set(r.slice(0, 3), i * 3); nrm.set(r.slice(3, 6), i * 3); k4.set(r.slice(6, 10), i * 4); col.set(r.slice(10, 13), i * 3); seed[i] = random() })
  const mat = grainMaterial(VERT, {
    uT0: { value: 1e9 }, uHideT: { value: 1e9 },
    // fewer grains on a weak tier: each a little larger and brighter, so the field keeps its light (light goes
    // as a grain's area times alpha^2.2: k^0.6 times k^0.4 makes up for 1/k of the grains)
    uSize: { value: (o.size ?? 0.5) * thin ** -0.3 }, uAlpha: { value: (o.alpha ?? 0.9) * thin ** -0.18 },
    uShade: { value: o.shade ?? 0.35 }, uEdge: { value: o.edge ?? 0.8 },
    uFrom: { value: new Vector3(...(o.from || [L.size[0] / 2 + 3, 2, 0])) },
    uKey: { value: new Vector3(...(o.key || [0.45, 0.6, 0.66])).normalize() },
    uAt: { value: new Vector4(T.field, T.known, T.searched, T.open) },
  }, { near: { size: 14, from: 1, to: 3 }, fragmentShader: FRAG })
  const u = mat.uniforms
  const geo = grainGeometry(n, { position: new Float32Array(n * 3), aHome: [home, 3], aN: [nrm, 3], aCol: [col, 3], aSeed: [seed, 1] })
  geo.setAttribute('aK', new BufferAttribute(k4, 4))
  const pts = grainPoints(geo, mat)
  g.add(pts); g.userData.grains = n

  // anchors and pins: each tile's front edge, each row's left end
  const pins = [...L.towers.map((t) => [t.id, new Vector3(t.x, 0, t.z + hw + 0.04)]), ...L.rows.map((r, k) => [`row-${k}`, new Vector3(r.x, 0, r.z)])]
  const s = stepper(o.name || 'channels')
  let now = 0, warm = 3
  const span = spanOf(L, T)   // the whole order has played
  // how far each label has come up: with its tower, and out with the field as it hides
  const levels = () => {
    const lv = levelsAt(now - u.uT0.value, L, T)
    const out = u.uHideT.value > 1e8 ? 1 : Math.max(0, 1 - (now - u.uHideT.value))
    if (out < 1) { for (const k of ['field', 'known', 'searched', 'open']) lv[k] *= out; for (const id in lv.ids) lv.ids[id] *= out }
    return lv
  }
  // nothing to pin while hidden (or only drawn to warm its buffers)
  pinEvents(pts, g, o.name || 'channels', pins, () => u.uT0.value < 1e8, () => ({ levels: levels() }))
  const apply = () => {
    if (s.step <= 0) { if (u.uT0.value < 1e8 && u.uHideT.value > 1e8) u.uHideT.value = now; return }
    u.uHideT.value = 1e9
    u.uT0.value = now   // every arrival plays the order
  }
  return {
    group: g, labels: [], frameScale: u.uPixelRatio,
    anchors: new Map(pins.map(([id, p]) => [`${o.name || 'channels'}-${id}`, p.clone()])),
    api: { busy: () => u.uT0.value < 1e8 && u.uHideT.value > 1e8 && now - u.uT0.value < span },
    update(t) {
      now = t; u.uTime.value = t
      if (s.fresh) { s.fresh = false; apply() }
      if (u.uHideT.value < 1e8 && t - u.uHideT.value > 1.1) { u.uT0.value = 1e9; u.uHideT.value = 1e9 }
      g.visible = u.uT0.value < 1e8 || warm > 0
      if (warm > 0) warm--
    },
    dispose() { s.off() },
  }
}

export function install(registerBuilder) {
  registerBuilder('pentaquark-channels', build, { fields: ['pos', 'name'] })
}
