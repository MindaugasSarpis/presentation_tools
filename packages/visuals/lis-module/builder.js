// lis-module: the end of a SciFi module (fibre mats, cold box, light injection system) as
// grains, and the light injection system's packets of light along its fibre.
//
//   { type: lis-module, name, pos, src?: visual-data/<this version's file>, …the lhcb plugin's
//     `detector` fields (scale, stretch, sweep, size, alpha, color, hot, parts) }
//     The grains, drawn by slidev-addon-stage's lhcb `detector` (the same builder LDFK and LPPM
//     use with `type: detector`), with this visual's defaults (visual.json `object`). Steps as
//     the detector's: 0 hidden; 1 lit behind a front.
//   { type: lis-module-pulse, name, pos, src?, scale?: 8, stretch?: 1, size?: 0.8, alpha?: 0.7,
//     color?: '#ffffff', speed?: 0.25, width?: 0.008, every?: 1.6, delay?: 0.8 }
//     LPPM's packets (below, from talks/2026_12_21_LPPM/setup/lispulse.js @ bbc3b18, its `lis-pulse`), with
//     LPPM's values as defaults (visual.json `companions`); library: the type `lis-module-pulse`.
//
// The data: lis-module.bin, LDFK's bake (bake/lis_module.py) of the module's CAD, little-endian
// Int16 [x, y, z, group] in mm. Version 1.0.0 is LDFK's file of 1 Dec 2026 as it is.
import { install as installLhcb } from 'slidev-addon-stage/plugins/lhcb'
import meta from './visual.json'
import { withDefaults } from '../lib/defaults.js'
import { Group, Points, BufferGeometry, BufferAttribute, Color } from 'three'
import { state, listen, material, PLACE } from '../lib/grains.js'

export const VERSION = meta.version
export const DATA = meta.object.src   // this version's grains (visual.json names it; never a guess from `data`'s order)
const { type: _type, ...DEFAULTS } = meta.object
const { type: _ptype, name: _pname, ...PULSE } = meta.companions.find((c) => c.type === 'lis-module-pulse')

// the lhcb plugin's detector builder, taken from its install() (the plugin exports no builder by name)
let detector = null
installLhcb({ registerBuilder: (type, fn) => { if (type === 'detector') detector = fn } })

function buildLisModule(o, ctx) {
  return detector(withDefaults(DEFAULTS, o), ctx)
}


const VERT = /* glsl */ `
attribute float aD, aSeed, aKind;   // aD: metres of fibre from the block (the block's grains: 0); kind 0 block, 1 fibre
uniform float uShow, uRun, uT0, uEvery, uSpeed, uWidth, uLen, uSize, uAlpha;
uniform vec3 uColor;
${PLACE}
void main() {
  if (uShow <= 0.0) { hide(); return; }
  float base = aKind < 0.5 ? 0.1 : 0.05;          // still: the block and the fibre a faint white line (bright only when light is sent)
  float glow = 0.0;
  if (uRun > 0.0 && uTime >= uT0) {
    float t = mod(uTime - uT0, uEvery);
    float head = t * uSpeed;                       // where the packet is, in metres of fibre
    if (aKind < 0.5) glow = 0.25 * exp(-t * 8.0);   // a brief flash at the block as a packet leaves it
    else glow = exp(-pow((aD - head) / uWidth, 2.0)) * step(head, uLen + 3.0 * uWidth);
  }
  float a = uAlpha * uShow * (base + 0.75 * glow);   // capped: a sharp packet, not a bloom that greys the ground
  place(position, uSize, a, uColor, aSeed);
}`

function buildLisPulse(o, ctx) {
  o = withDefaults({ ...PULSE, src: DATA }, o)   // library
  const g = new Group(); g.name = 'lis-pulse:' + (o.name || '')
  g.position.set(o.pos?.[0] || 0, o.pos?.[1] || 0, o.pos?.[2] || 0)
  const S = o.scale ?? 8, T = o.stretch ?? 1
  const mat = material(VERT, {
    uShow: { value: 0 }, uRun: { value: 0 }, uT0: { value: 0 }, uEvery: { value: o.every ?? 2.5 },
    uSpeed: { value: o.speed ?? 0.25 }, uWidth: { value: o.width ?? 0.04 }, uLen: { value: 0.32 },
    uSize: { value: o.size ?? 1.6 }, uAlpha: { value: o.alpha ?? 0.9 }, uColor: { value: new Color(o.color || '#ffffff') },
  })
  const u = mat.uniforms
  let alive = true
  fetch(ctx.asset('/' + String(o.src || DATA).replace(/^\//, ''))).then((r) => {
    if (!r.ok) throw new Error(r.status); return r.arrayBuffer()
  }).then((buf) => {
    if (!alive) return
    const raw = new Int16Array(buf), n = raw.length / 4
    const keep = []
    for (let i = 0; i < n; i++) { const k = raw[i * 4 + 3]; if (k === 5 || k === 7) keep.push(i) }
    let y0 = Infinity, y1 = -Infinity
    for (const i of keep) if (raw[i * 4 + 3] === 7) { y0 = Math.min(y0, raw[i * 4 + 1]); y1 = Math.max(y1, raw[i * 4 + 1]) }
    u.uLen.value = (y1 - y0) / 1000
    const m = keep.length, pos = new Float32Array(m * 3), d = new Float32Array(m), seed = new Float32Array(m), kind = new Float32Array(m)
    keep.forEach((i, j) => {
      const x = raw[i * 4] / 1000, y = raw[i * 4 + 1] / 1000, z = raw[i * 4 + 2] / 1000
      pos.set([z * S, y * S * T, x * S * T], j * 3)
      kind[j] = raw[i * 4 + 3] === 5 ? 0 : 1
      d[j] = kind[j] ? y - y0 / 1000 : 0
      seed[j] = Math.random()
    })
    const geo = new BufferGeometry()
    geo.setAttribute('position', new BufferAttribute(pos, 3))
    geo.setAttribute('aD', new BufferAttribute(d, 1))
    geo.setAttribute('aSeed', new BufferAttribute(seed, 1))
    geo.setAttribute('aKind', new BufferAttribute(kind, 1))
    const pts = new Points(geo, mat); pts.frustumCulled = false
    g.add(pts); g.userData.grains = m
  }).catch((e) => console.warn('stage: lis-pulse grains failed', o.src, e))

  let now = 0, step = 0, fadeFrom = -100
  const go = (k) => {
    if (k >= 2 && step < 2) u.uT0.value = now + (o.delay ?? 0.8)
    if (k <= 0 && step > 0) fadeFrom = now
    step = k
  }
  const unlisten = listen(o.name, (k) => go(k))
  if (state.has(o.name)) step = state.get(o.name)
  return {
    group: g, labels: [], frameScale: u.uPixelRatio,
    api: { busy: () => false },
    update(t) {
      now = t; u.uTime.value = t
      if (step >= 1) u.uShow.value = Math.min(1, u.uShow.value + 0.03)
      else u.uShow.value = Math.max(0, 1 - (now - fadeFrom) / 0.6)
      u.uRun.value = step >= 2 ? 1 : 0
      g.visible = u.uShow.value > 0
    },
    dispose() { alive = false; unlisten() },
  }
}


export function install(registerBuilder) {
  registerBuilder('lis-module', buildLisModule, { fields: ['pos', 'name'] })
  registerBuilder('lis-module-pulse', buildLisPulse, { fields: ['pos', 'name'] })
}
