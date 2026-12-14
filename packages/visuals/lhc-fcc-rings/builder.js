// lhc-fcc-rings: the LHC and the proposed FCC under the land between the Jura and the Salève, as grains:
// the map's lines on the surface (Lake Geneva's shores, the border, the Rhône, the ridges, the tunnels), the
// LHC's ring 100 m down with its two beams going round it both ways, the FCC's ring dashed 200 m down, a
// shaft from the surface to each ring at LHCb's Point 8 and at the FCC's eight sites.
//
//   { type: lhc-fcc-rings, name, pos, scale?: 2.2 (units a km), depth?: 0.08 (units a metre down: the depths
//     are drawn many times deeper than true, so the two levels read), lhcDepth?: 100, fccDepth?: 200 (m),
//     lap?: 14 (s for a beam to go round), fccColor?: '#ff9a5c', seed?: 7,
//     turn?: { deg: 7, period: 96, ease: 12, pivot: [x, y, z] }, anchors: lhc, lhcEast, fcc, p8, fccShaft, centre }
//
// It is Užsikrauk karjerai's `accel` (talks/2026_10_26_UzsikraukKarjerai/setup/accel.js @ outreach_talks
// 2b5f849, the close "as a world of its own", 24 Oct 2026), which Licėjus recorded as close2.mp4 and LDFK
// cut to lhcb_to_fcc2.mp4: the clip LPPM's last slide plays. Library changes, marked "library": the map is
// this visual's pinned input (input/accel_map.json: Innoday's hero/ring_map.py, OpenStreetMap and Natural
// Earth), built in at once (no fetch, so nothing arrives late); the grains come from a seeded generator, so
// every build draws the same ones; it shows by its step, not by the camera's height; step 2 and `turn`;
// the pins.
// Steps: 0 hidden; 1 shown, still but for the beams (the clip's last frame: the hand-off's picture);
// 2 as 1, and the whole form swings slowly about the vertical through `pivot`, ±deg once a `period` s,
// eased in over `ease` s: the picture that stays up through the questions never stands still.
// The FCC's eight shafts are evenly placed (the sites' places are indicative), as in the clip.
import { Group, Points, BufferGeometry, BufferAttribute, Color, Vector3 } from 'three'
import { stepper } from 'slidev-addon-stage'
import meta from './visual.json'
import map from './input/accel_map.json'
import { withDefaults } from '../lib/defaults.js'
import { material, PLACE } from '../lib/grains.js'
import { pinEvents } from '../lib/pins.js'

export const VERSION = meta.version
const { type: _type, ...DEFAULTS } = meta.object

const rgb = (hex) => { const c = new Color(hex); return [c.r, c.g, c.b] }
// library: a seeded generator (mulberry32), so the grains are the same in every build and every shot
function seeded(seed) {
  let a = seed >>> 0
  const random = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  const gauss = () => { let u = 0, v = 0; while (!u) u = random(); while (!v) v = random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) }
  return { random, gauss }
}

const VERT = /* glsl */ `
attribute vec4 aA;      // kind 0 (still): xyz, alpha · kind 1 (beam): angle, radial offset, height, direction
attribute vec3 aCol;
attribute float aSeed, aKind, aSize;
uniform float uShow, uR, uY, uSpeed;
${PLACE}
void main() {
  if (uShow <= 0.002) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
  vec3 p; float a;
  if (aKind < 0.5) { p = aA.xyz; a = aA.w; }
  else {
    float ang = aA.x + aA.w * uSpeed * uTime, r = uR + aA.y;
    p = vec3(r * cos(ang), uY + aA.z, -r * sin(ang));
    a = 0.75 * (0.45 + 0.55 * fract(sin(aSeed * 91.7) * 43758.5));
  }
  place(p, aSize, a * uShow, aCol, aSeed);
}`

// the map's places: km east, km north of the LHC's centre, units up → the object's frame (north is −z)
export function layout(o = {}) {
  const S = o.scale ?? 2.2, D = o.depth ?? 0.08, km = map.km ?? 4.22
  const yL = -(o.lhcDepth ?? 100) * D, yF = -(o.fccDepth ?? 200) * D
  const fcc = (map.rings || [])[0] || { c: [4.322, -16.247], r: 14.435 }
  const P = (e, n, y = 0) => new Vector3(e * S, y, -n * S)
  const p8 = ((map.p8 ?? -55.78) * Math.PI) / 180, e8 = km * Math.cos(p8), n8 = km * Math.sin(p8)
  const fs = 3.5 / 8 * Math.PI * 2
  const anchors = {
    p8: P(e8, n8, yL * 0.5),
    lhc: P(-km * 0.95, km * 0.45, yL),
    lhcEast: P(km * 1.04, -km * 0.05, yL),   // library: the ring's east side, for a name to its right
    fcc: P(fcc.c[0] + fcc.r * Math.cos(-0.35), fcc.c[1] + fcc.r * Math.sin(-0.35), yF),
    fccShaft: P(fcc.c[0] + fcc.r * Math.cos(fs), fcc.c[1] + fcc.r * Math.sin(fs), yF * 0.5),
    centre: P(fcc.c[0], fcc.c[1], 0),
  }
  return { S, D, km, yL, yF, fcc, P, e8, n8, anchors }
}

function build(o, ctx) {
  o = withDefaults(DEFAULTS, o)
  const g = new Group(); g.name = 'lhc-fcc-rings:' + (o.name || '')
  const base = [o.pos?.[0] || 0, o.pos?.[1] || 0, o.pos?.[2] || 0]
  g.position.set(...base)
  const { S, km, yL, yF, fcc, P, e8, n8, anchors } = layout(o)
  const { random, gauss } = seeded(o.seed ?? 7)
  const thin = Math.min(1, (ctx.budget || 300000) / 300000) ** 0.5
  const mat = material(VERT, { uShow: { value: 0 }, uR: { value: km * S }, uY: { value: yL }, uSpeed: { value: (2 * Math.PI) / (o.lap ?? 14) } })
  const u = mat.uniforms
  const recs = []   // [a0, a1, a2, a3, kind, r, g, b, size]
  const still = (v, a, c, size) => recs.push([v.x, v.y, v.z, a, 0, c[0], c[1], c[2], size])
  // the surface: the map's lines (shores, border, river, ridges, tunnels) and a faint sheet of ground
  for (const l of map.lines || []) {
    const c = rgb(l.color || '#9cc4ff'), n = Math.round((l.grains ?? 1500) * thin * 1.3), dash = l.dash || 0
    const seg = []; let total = 0
    for (let j = 1; j < l.pts.length; j++) { const d = Math.hypot(l.pts[j][0] - l.pts[j - 1][0], l.pts[j][1] - l.pts[j - 1][1]); seg.push(d); total += d }
    if (!total) continue
    for (let i = 0; i < n; i++) {
      let f = random(); if (dash) f = (Math.floor(f * dash) + random() * 0.5) / dash
      let s = f * total, j = 0
      while (j < seg.length - 1 && s > seg[j]) { s -= seg[j]; j++ }
      const k = seg[j] ? s / seg[j] : 0, A = l.pts[j], B = l.pts[j + 1], w = l.width ?? 0.03
      still(P(A[0] + (B[0] - A[0]) * k + gauss() * w, A[1] + (B[1] - A[1]) * k + gauss() * w), Math.min(1, (l.alpha ?? 0.5) * 1.5), c, 2.0)
    }
  }
  const ground = Math.round(42000 * thin), gc = rgb('#8fa8e8')
  for (let i = 0; i < ground; i++) {
    const a = random() * Math.PI * 2, r = (fcc.r + 6) * Math.sqrt(random())
    still(P(fcc.c[0] + r * Math.cos(a), fcc.c[1] + r * Math.sin(a)), 0.2, gc, 1.4)
  }
  // the FCC: dashed, its tunnel at depth, warm (proposed)
  const fc = rgb(o.fccColor || '#ff9a5c'), nf = Math.round(26000 * thin)
  for (let i = 0; i < nf; i++) {
    const t = (Math.floor(random() * 90) + random() * 0.55) / 90, a = t * Math.PI * 2, rr = fcc.r + gauss() * 0.06
    still(P(fcc.c[0] + rr * Math.cos(a), fcc.c[1] + rr * Math.sin(a), yF + gauss() * 0.1), 1, fc, 2.6)
  }
  // the LHC's tunnel, faint, and its two beams (kind 1), the ring round the object's origin
  const lc = rgb('#9cc4ff'), wc = rgb('#ffffff'), nl = Math.round(5000 * thin)
  for (let i = 0; i < nl; i++) { const a = random() * Math.PI * 2; still(P(km * Math.cos(a), km * Math.sin(a), yL + gauss() * 0.06), 0.5, lc, 1.8) }
  const nb = Math.round(22000 * thin)
  for (let i = 0; i < nb; i++) {
    const beam = i % 2, trains = 18, tr = Math.floor(random() * trains)
    const ang = random() < 0.4 ? (tr + 0.5 + gauss() * 0.1) / trains * Math.PI * 2 : random() * Math.PI * 2
    const c = beam ? wc : lc
    recs.push([ang, (beam ? -0.22 : 0.22) + gauss() * 0.07, gauss() * 0.07, beam ? -1 : 1, 1, c[0], c[1], c[2], 2.4])
  }
  // the shafts: LHCb's at Point 8 (bright), the FCC's eight
  const shaft = (e, n, y, c, a, grains, size) => { for (let i = 0; i < grains; i++) { const h = random(); still(P(e + gauss() * 0.02, n + gauss() * 0.02, y * h), a * (0.55 + 0.45 * h), c, size) } }
  shaft(e8, n8, yL, rgb('#ffffff'), 1, Math.round(2600 * thin), 2.4)
  for (let i = 0; i < 300; i++) still(P(e8 + gauss() * 0.12, n8 + gauss() * 0.12, yL + gauss() * 0.12), 1, rgb('#ffffff'), 2.6)
  for (let s = 0; s < 8; s++) {
    const a = (s + 0.5) / 8 * Math.PI * 2
    shaft(fcc.c[0] + fcc.r * Math.cos(a), fcc.c[1] + fcc.r * Math.sin(a), yF, fc, 1, Math.round(1600 * thin), 2.2)
  }
  const n = recs.length, A = new Float32Array(n * 4), C = new Float32Array(n * 3), seed = new Float32Array(n), kind = new Float32Array(n), size = new Float32Array(n)
  recs.forEach((r, i) => { A.set(r.slice(0, 4), i * 4); kind[i] = r[4]; C.set(r.slice(5, 8), i * 3); size[i] = r[8]; seed[i] = random() })
  const geo = new BufferGeometry()
  geo.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3))
  geo.setAttribute('aA', new BufferAttribute(A, 4)); geo.setAttribute('aCol', new BufferAttribute(C, 3))
  geo.setAttribute('aSeed', new BufferAttribute(seed, 1)); geo.setAttribute('aKind', new BufferAttribute(kind, 1)); geo.setAttribute('aSize', new BufferAttribute(size, 1))
  const pts = new Points(geo, mat); pts.frustumCulled = false
  g.add(pts); g.userData.grains = n
  const pins = Object.entries(anchors)
  pinEvents(pts, g, o.name, pins, () => u.uShow.value > 0.002)

  // library: the step and the swing
  const s = stepper(o.name || 'rings')
  const T = o.turn || {}, deg = Number(T.deg) || 0, period = Number(T.period) || 96, ease = Number(T.ease) || 12
  const pv = T.pivot ? new Vector3(...T.pivot) : anchors.centre.clone()
  let last = null, swingFrom = null, amp = 0, warm = 3   // warm: drawn hidden for its first frames, so its buffers and program are ready before its slide
  return {
    group: g, labels: [], frameScale: u.uPixelRatio,
    anchors: new Map(pins.map(([id, p]) => [`${o.name || 'rings'}-${id}`, p.clone()])),
    api: { busy: () => false },
    update(t) {
      const dt = Math.max(0, t - (last ?? t)); last = t
      u.uTime.value = t
      if (s.fresh) {
        s.fresh = false
        if (s.step >= 2 && amp <= 0) swingFrom = t   // from rest: the swing starts at the pose it was at
        if (s.step >= 2 && s.prev === 1) u.uShow.value = 1   // the hand-off: whole at once, whatever its fade-in had reached under the clip
      }
      u.uShow.value = s.step > 0 ? Math.min(1, u.uShow.value + dt / 0.8) : Math.max(0, u.uShow.value - dt / 0.8)
      g.visible = u.uShow.value > 0.002 || warm > 0
      if (warm > 0) warm--
      // the swing starts from rest at the pose it was at (the clip's last frame) and grows over `ease` s
      // (and dies away over 3 s when step 2 is left: no snap back)
      amp = s.step >= 2 ? Math.min(1, amp + dt / ease) : Math.max(0, amp - dt / 3)
      let a = 0
      if (swingFrom != null && deg && amp > 0) a = deg * Math.PI / 180 * Math.sin((t - swingFrom) / period * Math.PI * 2) * amp * amp * (3 - 2 * amp)
      const c = Math.cos(a), sn = Math.sin(a)
      g.rotation.y = a
      g.position.set(base[0] + pv.x - (c * pv.x + sn * pv.z), base[1], base[2] + pv.z - (-sn * pv.x + c * pv.z))
    },
    dispose() { s.off() },
  }
}

export function install(registerBuilder) {
  registerBuilder('lhc-fcc-rings', build, { fields: ['pos', 'name'] })
}
