// lis-module: the end of a SciFi module (fibre mats, cold box, electronics, light injection system) as
// grains, and the light injection system's packets of light along its fibre.
//
//   { type: lis-module, name, pos, src?, shape?, unit?: 0.1 (mm a count), scale?: 8, stretch?: 1,
//     sweep?: 2 (s for the front to run down the module), size?: 0.55, alpha?: 0.5, color?, hot?,
//     parts?: { <slot>: { color, alpha, size } } (the slots name the module's groups, visual.json `parts`),
//     key?: [x, y, z] (the light the faces turn to, the object's frame), shade?: 0.3 (a face edge-on to it),
//     graze?: 0.12 (a sheet seen edge-on), edge?: 0.9 (a sheet's rim, brighter), gloss?: 0.5, lamp?: [x, y, z]
//     (the glint's lamp, units from the camera), fog?: [from, to, least] (units beyond the nearest grain),
//     turn?: { deg, period, pivot }, anchors?: { block, fibre, top: [x, y, z] }, dither?: 0.5 (mm: a face's
//     grain is spread this far each way within its face's plane; for a file that holds whole millimetres) }
//     1.1.0 draws the grains itself (1.0.0 was the stage's lhcb `detector` on the same file): each grain
//     of a sheet lit by its normal against a key light, dimmed as its sheet turns edge-on (so a sheet seen
//     along itself is a line, not a white bar), its rims brighter, a glint from a lamp beside the camera
//     that moves over the sheets as the camera does, and the far end stepping back. Steps as before:
//     0 hidden; 1 lit behind a front, which now runs from the read-out end down the mats.
//   { type: lis-module-pulse, name, pos, src?, unit?, scale?, stretch?, size?: 0.6, alpha?: 0.5,
//     color?: '#ffffff', speed?: 0.25 (m/s), width?: 0.008 (m), every?: 1.6 (s), delay?: 0.8, spill?: 0.2,
//     turn? } (the defaults: visual.json `companions`)
//     LPPM's packets (its `lis-pulse` of 7 Dec 2026). Steps: 0 hidden; 1 the block and its fibre a faint
//     white line; 2 a packet of light leaves the block every `every` s and runs along the fibre across the
//     mats. 1.1.0: a packet has a head and a short tail, and the mats' own grains beside the fibre light
//     as it passes (`spill`): the fibre is scratched there, to let its light into the scintillating fibres.
//   `anchors` (the object's frame): each is a place a slide's pose can name (`at: <name>-block`) and a pin:
//   every frame the module is drawn it sends where they are on screen (the event `slidev-visuals:pin`,
//   detail { name, pins: { id: [x, y] in shares of the frame } }), which <VisualPin of="lis" anchor="block">
//   follows, so a word stays beside its part while the camera moves.
//   `turn` (both, the same values): the form swings ±deg about the vertical through `pivot`, once a
//   `period` s, for ever, so the picture is never still once the camera's `path` has ended. The pulse takes
//   the module's default `turn`, `src`, `unit`, `scale`, `stretch` and `dither`: a deck that changes one of them on
//   the module (an earlier version's data, another turn) gives the pulse the same.
//
// The data: <id>-<version>.bin, Int16 [x, y, z, group] (1.1.0: tenths of a millimetre; 1.0.0: mm, `unit:
// 1`), and .shape.bin, Uint8 [nx, ny, nz, rim]: the face's normal; rim 254 on a feature edge, 0 on a face (1.2.0,
// bake/sample.py). 1.1.0's files, refined from 1.0.0's grains, also hold rim 255 (a line: the normal is its
// direction) and a zero normal (no face); the shader still reads both. A deck that holds 1.0.0's file (`src:
// visual-data/lis-module-1.0.0.bin, unit: 1, shape: null`) gets the same shader, unshaded.
import { stepper, eventLatch, OFF, GRAIN_GLSL, grainMaterial, grainPoints, grainGeometry } from 'slidev-addon-stage'
import { Group, Color, Vector3, BufferAttribute } from 'three'
import meta from './visual.json'
import { withDefaults } from '../lib/defaults.js'
import { pinEvents } from '../lib/pins.js'

export const VERSION = meta.version
export const DATA = meta.object.src   // this version's grains (visual.json names it; never a guess from `data`'s order)
const { type: _type, ...DEFAULTS } = meta.object
const { type: _ptype, name: _pname, ...PULSE } = meta.companions.find((c) => c.type === 'lis-module-pulse')
// the object's part slots, by the data's group (the lhcb plugin's names, kept from 1.0.0's `parts`)
const SLOTS = ['velo', 'pipe', 'rich1', 'ut', 'magnet', 'scifi', 'rich2', 'ecal']

const at3 = (v) => [v?.[0] || 0, v?.[1] || 0, v?.[2] || 0]
const lin = (hex) => { const c = new Color(hex); return [c.r, c.g, c.b] }
const get = (ctx, src) => fetch(ctx.asset('/' + String(src).replace(/^\//, ''))).then((r) => { if (!r.ok) throw new Error(r.status + ' ' + src); return r.arrayBuffer() })

// a grain with an edge: a small disc, soft only at its rim (the stage's own is soft from its centre)
const FRAG = /* glsl */ `
varying vec3 vColor; varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = (1.0 - smoothstep(0.22, 0.5, d)) * vAlpha;
  gl_FragColor = vec4(pow(max(vColor * a, 0.0), vec3(2.2)), 1.0);
}`

// `turn`: the form's own slow swing about the vertical through `pivot`, the same for the module and its pulse
function turner(g, o) {
  const base = at3(o.pos), t = o.turn || {}, deg = Number(t.deg) || 0, period = Number(t.period) || 60, p = at3(t.pivot)
  return (time) => {
    if (!deg) return
    const a = deg * Math.PI / 180 * Math.sin(time / period * Math.PI * 2), c = Math.cos(a), s = Math.sin(a)
    g.rotation.y = a
    // p stays where it is: pos + p − R(a)·p
    g.position.set(base[0] + p[0] - (c * p[0] + s * p[2]), base[1], base[2] + p[2] - (-s * p[0] + c * p[2]))
  }
}

const MODULE_VERT = GRAIN_GLSL + /* glsl */ `
attribute float aAlong, aSeed, aPart;
attribute vec4 aShape;
uniform float uShowT, uHideT, uSweep, uLen, uSize, uAlpha, uThin, uShade, uGraze, uEdge, uGloss;
uniform vec3 uHot, uKey, uLamp, uFog;
uniform vec3 uPartColor[8];
uniform vec2 uPartLook[8];   // alpha, size
void main() {
  if (uShowT > 1e8) { hide(); return; }
  int pi = int(clamp(aPart, 0.0, 7.0) + 0.5);
  // the front: from the read-out end down the mats
  float d = (uTime - uShowT) / uSweep * uLen - aAlong;
  float passed = smoothstep(-0.5, 0.0, d);
  float flash = passed * exp(-max(d, 0.0) * 1.4);
  float fade = uHideT > 1e8 ? 1.0 : 1.0 - smoothstep(0.0, 1.2, uTime - uHideT);
  vec3 col = uPartColor[pi];
  float a = uAlpha * uPartLook[pi].x * (0.86 + 0.14 * hash(aSeed * 9.0));
  float size = uSize * uPartLook[pi].y;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  // the shape: a sheet's normal (the data's x, y, z are the world's z, y, x) and its rim; a line; no face
  vec3 n = aShape.zyx * 2.0 - 1.0;
  float rim = aShape.w;
  if (rim > 0.998) {
    a *= 1.0 + 0.5 * uEdge;                               // a pipe or a fibre: a line, as bright from every side
  } else if (dot(n, n) > 0.25) {
    n = normalize(n);
    vec3 nv = normalize(mat3(modelViewMatrix) * n), v = normalize(-mv.xyz);
    float facing = abs(dot(nv, v));
    float lit = abs(dot(n, uKey));
    vec3 h = normalize(normalize(uLamp - mv.xyz) + v);
    float glint = pow(abs(dot(nv, h)), 48.0);
    // (the glint comes in as a factor too, weighed by the part's alpha once more: a faint part glints faintly)
    a *= mix(uShade, 1.0, lit) * mix(uGraze, 1.0, smoothstep(0.0, 0.55, facing)) * (1.0 + uEdge * rim) + uGloss * glint * uAlpha * uPartLook[pi].x;
    col = mix(col * mix(0.82, 1.05, lit), uHot, min(1.0, 0.6 * glint));
    size *= 1.0 - 0.2 * rim;
  } else {
    a *= 0.62;                                            // a corner, a small part: no face to light
  }
  col = mix(col, uHot, 0.6 * flash);
  a = a * passed + 0.25 * flash * uPartLook[pi].x;
  // the far end steps back
  a *= mix(1.0, uFog.z, smoothstep(uFog.x, uFog.y, -mv.z));
  // fewer grains on a lower tier (every uThin-th): each larger and a little brighter, the same light in all
  // (a grain's light is its area times alpha^2.2: 0.6 + 2.2 · 0.18 = 1)
  place(position, size * pow(max(uThin, 0.0), 0.3), a * fade * pow(max(uThin, 0.0), 0.18), col, aSeed);
}`

function buildLisModule(o, ctx) {
  o = withDefaults(DEFAULTS, o)
  const g = new Group(); g.name = 'lis-module:' + (o.name || ''); g.position.set(...at3(o.pos))
  const S = o.scale ?? 8, T = o.stretch ?? 1, U = (o.unit ?? 1) / 1000
  const look = SLOTS.map((slot) => ({ color: o.parts?.[slot]?.color ?? o.color ?? '#9cc4ff', alpha: Number(o.parts?.[slot]?.alpha ?? 1), size: Number(o.parts?.[slot]?.size ?? 1) }))
  const fog = o.fog || [2, 14, 0.3]
  const mat = grainMaterial(MODULE_VERT, {
    uShowT: { value: OFF }, uHideT: { value: OFF }, uSweep: { value: o.sweep ?? 2 }, uLen: { value: 1 },
    uSize: { value: o.size ?? 0.55 }, uAlpha: { value: o.alpha ?? 0.5 }, uThin: { value: 1 },
    uShade: { value: o.shade ?? 0.3 }, uGraze: { value: o.graze ?? 0.12 }, uEdge: { value: o.edge ?? 0.9 }, uGloss: { value: o.gloss ?? 0.5 },
    uHot: { value: new Color(...lin(o.hot || '#ffffff')) },
    uKey: { value: new Vector3(...(o.key || [0.5, 0.45, -0.74])).normalize() },
    uLamp: { value: new Vector3(...(o.lamp || [-2.5, 3, 0])) },
    uFog: { value: new Vector3(fog[0], fog[1], fog[2] ?? 0.3) },
    uPartColor: { value: look.map((l) => new Color(...lin(l.color))) },
    uPartLook: { value: look.flatMap((l) => [l.alpha, l.size]) },
  }, { near: o.near || { size: 14, from: 1, to: 3 }, fragmentShader: FRAG })
  const u = mat.uniforms
  // warm: once built, the grains are drawn hidden for a few frames (every vertex off the frame), so their buffers
  // are on the GPU and the program is compiled long before the slide that shows them, not on its first frame
  let alive = true, grains = 0, half = 0, warm = 0
  const centre = new Vector3(), world = new Vector3()
  const pins = Object.entries(o.anchors || {}).map(([id, p]) => [id, new Vector3(...at3(p))])
  Promise.all([get(ctx, o.src || DATA), o.shape ? get(ctx, o.shape).catch((e) => { console.warn('stage: lis-module shape', e); return null }) : null]).then(([buf, shapeBuf]) => {
    if (!alive) return
    // every k-th grain, to the stage's budget for one form (the file is shuffled: an even thinning)
    const all = new Int16Array(buf), total = all.length / 4, k = Math.max(1, Math.ceil(total / (ctx.budget || 300000))), n = Math.ceil(total / k)
    const shAll = shapeBuf && shapeBuf.byteLength === total * 4 ? new Uint8Array(shapeBuf) : null
    const pos = new Float32Array(n * 3), along = new Float32Array(n), seed = new Float32Array(n), part = new Float32Array(n), sh = new Uint8Array(n * 4).fill(128)
    const D = (Number(o.dither) || 0) / 1000 * S   // mm → units
    let x1 = -Infinity, x0 = Infinity
    for (let i = 0, j = 0; j < total; j += k, i++) {
      const x = all[j * 4] * U, y = all[j * 4 + 1] * U, z = all[j * 4 + 2] * U
      pos[i * 3] = z * S; pos[i * 3 + 1] = y * S * T; pos[i * 3 + 2] = x * S * T
      part[i] = all[j * 4 + 3]; seed[i] = Math.random()
      if (shAll) sh.set(shAll.subarray(j * 4, j * 4 + 4), i * 4); else sh[i * 4 + 3] = 0
      // `dither`: 1.2.0's file holds whole millimetres (bake/sample.py says why), which a sheet shows as a
      // lattice and an outline as beads (several grains on one point, their light added): a grain is spread
      // within its face's plane, up to `dither` mm each way; an edge's within the plane across its mean normal,
      // which holds the edge. Not a line's (1.1.0's rim 255), whose "normal" is its direction.
      if (D > 0 && shAll && sh[i * 4 + 3] < 255) {
        const nx = sh[i * 4 + 2] / 127.5 - 1, ny = sh[i * 4 + 1] / 127.5 - 1, nz = sh[i * 4] / 127.5 - 1   // the world's axes
        if (nx * nx + ny * ny + nz * nz > 0.25) {
          // two directions in the plane: n × the axis it leans on least, and n × that
          const ax = Math.abs(nx) <= Math.abs(ny) && Math.abs(nx) <= Math.abs(nz) ? [1, 0, 0] : Math.abs(ny) <= Math.abs(nz) ? [0, 1, 0] : [0, 0, 1]
          let ux = ny * ax[2] - nz * ax[1], uy = nz * ax[0] - nx * ax[2], uz = nx * ax[1] - ny * ax[0]
          const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul
          const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux
          const a = (Math.random() * 2 - 1) * D, b = (Math.random() * 2 - 1) * D
          pos[i * 3] += a * ux + b * vx; pos[i * 3 + 1] += (a * uy + b * vy) * T; pos[i * 3 + 2] += (a * uz + b * vz) * T
        }
      }
      x1 = Math.max(x1, pos[i * 3]); x0 = Math.min(x0, pos[i * 3])
    }
    for (let i = 0; i < n; i++) along[i] = x1 - pos[i * 3]
    u.uLen.value = Math.max(1, x1 - x0); u.uThin.value = k
    centre.set((x0 + x1) / 2, 0, 0); half = (x1 - x0) / 2
    const geo = grainGeometry(n, { position: pos, aAlong: [along, 1], aSeed: [seed, 1], aPart: [part, 1] })
    geo.setAttribute('aShape', new BufferAttribute(sh, 4, true))
    const pts = grainPoints(geo, mat)
    pinEvents(pts, g, o.name, pins, () => u.uShowT.value < 1e8)   // where the anchors are on screen, for <VisualPin>
    g.add(pts); grains = n; g.userData.grains = n; warm = 3
  }).catch((e) => console.warn('stage: lis-module grains failed', o.src, e))

  const s = stepper(o.name)
  const ev = eventLatch(u, { start: 'uShowT', hide: 'uHideT', fade: 1.3 })
  const turn = turner(g, o)
  let now = 0
  const apply = () => {
    if (s.step <= 0) { ev.stop(now); return }
    ev.start(now, s.step === 1 && s.prev === 0 ? now : now - 100)   // from hidden: behind the front (so on a back-step from a slide that hid it, too); from a later step: whole at once
  }
  return {
    group: g, labels: [], frameScale: u.uPixelRatio,
    anchors: new Map(pins.map(([id, p]) => [`${o.name || 'lis'}-${id}`, p.clone()])),
    api: { busy: () => u.uShowT.value < 1e8 && now - u.uShowT.value < u.uSweep.value + 1 },
    update(t, cam) {
      now = t; u.uTime.value = t
      if (s.fresh) { s.fresh = false; apply() }
      const shown = ev.tick(t)
      g.visible = shown || warm > 0
      if (warm > 0) warm--
      if (!shown) return
      turn(t)
      // the fog's zero: the nearest the form comes to the camera (its centre's distance less its half-length)
      if (cam && grains) {
        g.updateMatrixWorld()
        const nearest = Math.max(0, g.localToWorld(world.copy(centre)).distanceTo(cam) - half)
        u.uFog.value.x = nearest + fog[0]; u.uFog.value.y = nearest + fog[1]
      }
    },
    dispose() { alive = false; s.off() },
  }
}

// kind 0 the block, 1 the fibre, 2 the mats' grains beside the fibre. aD: metres of fibre from the block
// (the block: 0; a mat's grain: where the fibre passes it); aOff: a mat grain's distance from the fibre, m.
const PULSE_VERT = GRAIN_GLSL + /* glsl */ `
attribute float aD, aSeed, aKind, aOff;
uniform float uShow, uRun, uT0, uEvery, uSpeed, uWidth, uLen, uSize, uAlpha, uSpill;
uniform vec3 uColor;
void main() {
  if (uShow <= 0.0) { hide(); return; }
  float base = aKind < 0.5 ? 0.07 : (aKind < 1.5 ? 0.07 : 0.0);   // still: the block and the fibre a faint white line
  float glow = 0.0, size = uSize;
  if (uRun > 0.0 && uTime >= uT0) {
    float t = mod(uTime - uT0, uEvery);
    float head = t * uSpeed;                                    // where the packet is, in metres of fibre
    float on = step(head, uLen + 3.0 * uWidth);
    float behind = max(head - aD, 0.0);
    if (aKind < 0.5) glow = 0.3 * exp(-t * 8.0);                 // a brief flash at the block as a packet leaves it
    else if (aKind < 1.5) {
      // the packet: a sharp head, and a short tail of the light still in the fibre behind it
      float q = (aD - head) / uWidth;                           // (q * q, not pow(q, 2.0): pow of a negative number is undefined in GLSL, NaN on some drivers)
      float hd = exp(-q * q);
      glow = (hd + 0.22 * step(aD, head) * exp(-behind / (5.0 * uWidth))) * on;
      size *= 1.0 + 0.6 * hd * on;
    } else {
      // the mats beside the fibre: lit as the packet passes, fading behind it and away from the fibre
      glow = uSpill * step(aD, head) * exp(-behind / (7.0 * uWidth)) * exp(-aOff / 0.012) * on;
    }
  }
  float a = uAlpha * uShow * (base + 0.75 * glow);   // capped: a sharp packet, not a bloom that greys the ground
  place(position, size, a, uColor, aSeed);
}`

function buildLisPulse(o, ctx) {
  o = withDefaults({ ...PULSE, src: DATA, unit: DEFAULTS.unit, scale: DEFAULTS.scale, stretch: DEFAULTS.stretch, turn: DEFAULTS.turn, dither: DEFAULTS.dither }, o)
  const g = new Group(); g.name = 'lis-pulse:' + (o.name || ''); g.position.set(...at3(o.pos))
  const S = o.scale ?? 8, T = o.stretch ?? 1, U = (o.unit ?? 1) / 1000
  const mat = grainMaterial(PULSE_VERT, {
    uShow: { value: 0 }, uRun: { value: 0 }, uT0: { value: 0 }, uEvery: { value: o.every ?? 1.6 },
    uSpeed: { value: o.speed ?? 0.25 }, uWidth: { value: o.width ?? 0.008 }, uLen: { value: 0.32 },
    uSize: { value: o.size ?? 0.7 }, uAlpha: { value: o.alpha ?? 0.8 }, uSpill: { value: o.spill ?? 0.5 },
    uColor: { value: new Color(o.color || '#ffffff') },
  }, { near: { size: 20, from: 1, to: 3 }, fragmentShader: FRAG })
  const u = mat.uniforms
  let alive = true
  get(ctx, o.src || DATA).then((buf) => {
    if (!alive) return
    const raw = new Int16Array(buf), n = raw.length / 4
    // the fibre's run across the mats (it lies along y) and where it lies along the module (z)
    let y0 = Infinity, y1 = -Infinity, fz = 0, nf = 0
    for (let i = 0; i < n; i++) if (raw[i * 4 + 3] === 7) { const y = raw[i * 4 + 1]; y0 = Math.min(y0, y); y1 = Math.max(y1, y); fz += raw[i * 4 + 2]; nf++ }
    fz /= nf || 1
    u.uLen.value = (y1 - y0) * U
    const reach = 0.035 / U   // the mats' grains within 35 mm of the fibre along the module take its light
    const Dp = (Number(o.dither) || 0) / 1000 * S
    const spill = (o.spill ?? 0.5) > 0
    const keep = []
    for (let i = 0; i < n; i++) {
      const k = raw[i * 4 + 3]
      if (k === 5 || k === 7) keep.push(i)
      else if (spill && (k === 0 || k === 6) && Math.abs(raw[i * 4 + 2] - fz) < reach && raw[i * 4 + 1] >= y0 && raw[i * 4 + 1] <= y1) keep.push(i)
    }
    const m = keep.length, pos = new Float32Array(m * 3), d = new Float32Array(m), seed = new Float32Array(m), kind = new Float32Array(m), off = new Float32Array(m)
    keep.forEach((i, j) => {
      const x = raw[i * 4] * U, y = raw[i * 4 + 1] * U, z = raw[i * 4 + 2] * U, k = raw[i * 4 + 3]
      // `dither`, as the module's: off the file's millimetre lattice, where a fibre's grains lie several to a point
      // and the line and its packet would be beads (any way: a fibre is thinner than the step)
      pos.set([z * S + (Math.random() * 2 - 1) * Dp, (y * S + (Math.random() * 2 - 1) * Dp) * T, (x * S + (Math.random() * 2 - 1) * Dp) * T], j * 3)
      kind[j] = k === 5 ? 0 : k === 7 ? 1 : 2
      d[j] = kind[j] ? y - y0 * U : 0
      off[j] = kind[j] === 2 ? Math.abs(z - fz * U) : 0
      seed[j] = Math.random()
    })
    g.add(grainPoints(grainGeometry(m, { position: pos, aD: [d, 1], aSeed: [seed, 1], aKind: [kind, 1], aOff: [off, 1] }), mat)); g.userData.grains = m; warm = 3
  }).catch((e) => console.warn('stage: lis-module-pulse grains failed', o.src, e))

  const s = stepper(o.name)
  const turn = turner(g, o)
  let now = 0, fadeFrom = -100, last = null, warm = 0   // warm: as the module's
  const apply = () => {
    if (s.step >= 2 && s.prev < 2) u.uT0.value = s.prev === 1 ? now + (o.delay ?? 0.8) : now - 100   // reached directly at step 2: packets already under way
    if (s.step <= 0 && s.prev > 0) fadeFrom = now
  }
  return {
    group: g, labels: [], frameScale: u.uPixelRatio,
    api: { busy: () => false },
    update(t) {
      const dt = Math.max(0, t - (last ?? t)); last = t
      now = t; u.uTime.value = t
      if (s.fresh) { s.fresh = false; apply() }
      if (s.step >= 1) u.uShow.value = Math.min(1, u.uShow.value + dt / 0.55)
      else u.uShow.value = Math.max(0, Math.min(u.uShow.value, 1 - (now - fadeFrom) / 0.6))
      u.uRun.value = s.step >= 2 ? 1 : 0
      g.visible = u.uShow.value > 0 || warm > 0
      if (warm > 0) warm--
      if (u.uShow.value > 0) turn(t)
    },
    dispose() { alive = false; s.off() },
  }
}

export function install(registerBuilder) {
  registerBuilder('lis-module', buildLisModule, { fields: ['pos', 'name'] })
  registerBuilder('lis-module-pulse', buildLisPulse, { fields: ['pos', 'name'] })
}
