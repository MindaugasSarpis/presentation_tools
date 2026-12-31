// packet-stream: data as a stream of packets through gates. Packets of grains run along the object's x; at each gate
// that is on, all but its `keep` share of the packets crossing it burst into dust. One packet, `ours`, is drawn in the
// `hot` colour and moves by steps. Between the gates a `buffer` can hold what the first gate kept: a slow disc of
// grains round the lane, where those packets wait before they go on.
//
// Lifted 2026-12-31 from outreach_talks talks/2026_00_00_MasterTalk/setup/route.js @ d98d0a0 (`stream`: the data
// leaving the detector through the trigger's two stages). The shaders are the talk's. Changed: the type's name
// (`stream`), every random number from the object's `seed` (the talk drew the gates and the buffer from
// Math.random()), the grain counts held to the stage's budget (none said: 300 000) and to the fields' own limits
// (MAX), `ours` optional, the step the buffer comes up at, anchors and pins, `to` past `from` or an error, busy through
// the gates' ramps, the buffer's rise and our packet's glide. Its CHANGELOG lists each.
//
//   { type: packet-stream, name, pos, from: x, to: x, gates: [x] | [x, x], keep?: [share, share],
//     packets?: 320, grains?: 22 (a packet), speed?: 7 (units/s), lane?: 1.1 (its radius),
//     ours?: [x at step 0, at step 1, …] (none: no packet of ours), glide?: 3.5 (s from one place to the next),
//     buffer?: { at: x, r: 3.2, grains: 5000, depth: 1.4, slow: share of the speed there (0: no wait), hold: 2 (units
//     either side of `at` the wait spans), from: the step it comes up at (default: with the last gate) },
//     color?, hot?, alpha?: 0.5, size?: 0.9, seed?: 5 }
// The places (from, to, gates, keep, ours, buffer) are the deck's: visual.json's object carries the preview's example
// of them, and only its other fields are defaults. Without `from` and `to` the stream runs from -20 to 20.
// Steps on the object's `name`: 0 hidden; 1 the stream runs; 2 the first gate is on; 3 the second. At most two gates.
// Anchors (a pose's `at: <name>-gate-1`, <VisualPin of="<name>" anchor="gate-1">): `gate-1`, `gate-2`, `buffer`,
// `from`, `to`; the pin `ours` follows our packet.
import { Group, Color, Vector3 } from 'three'
import { stepper } from 'slidev-addon-stage'
import meta from './visual.json'
import { material, PLACE } from '../lib/grains.js'
import { withDefaults, sane } from '../lib/defaults.js'
import { pinEvents } from '../lib/pins.js'
import { seeded, at3, points, geometry, num, budgetOf } from '../lib/form.js'

export const VERSION = meta.version
// the places are a deck's own (visual.json's are the preview's example): only the look's fields are defaults
const { type: _type, from: _from, to: _to, gates: _gates, keep: _keep, ours: _ours, buffer: _buffer, ...DEFAULTS } = meta.object
const FAR = 1e6   // a gate that is not there

const STREAM_VERT = PLACE + /* glsl */ `
attribute float aPhase, aKeep1, aKeep2, aSeed;
attribute vec3 aOff;
uniform float uShow, uFrom, uTo, uSpeed, uG1, uG2, uG1T, uG2T, uSize, uAlpha, uBufA, uBufB, uBufK;
uniform vec3 uColor;
void main() {
  if (uShow < 0.01) { hide(); return; }
  float L = uTo - uFrom;
  float s;
  // the buffer holds what the first gate kept: those packets slow to uBufK of the speed between uBufA and uBufB (the
  // disc's span), so they gather there and wait, then go on to the second gate at full speed. Each such packet's
  // cycle is longer by the time it waits; the others run as before.
  if (aKeep1 > 0.5 && uBufB > uBufA) {
    float a = uBufA - uFrom, w = uBufB - uBufA, slow = w / uBufK - w, Lt = L + slow;
    float st = mod(uTime * uSpeed + aPhase * Lt, Lt);
    s = st < a ? st : (st < a + w / uBufK ? a + (st - a) * uBufK : st - slow);
  } else {
    s = mod(uTime * uSpeed + aPhase * L, L);
  }
  float x = uFrom + s;
  vec3 p = vec3(x, 0.0, 0.0) + aOff;
  float a = uAlpha * uShow * smoothstep(0.0, 2.0, s) * (1.0 - smoothstep(L - 3.0, L, s));
  // a gate kills what crosses it after it is on: the packet bursts into dust and fades
  for (int k = 0; k < 2; k++) {
    float gx = k == 0 ? uG1 : uG2, gt = k == 0 ? uG1T : uG2T, keep = k == 0 ? aKeep1 : aKeep2;
    if (x > gx && keep < 0.5) {
      float age = (x - gx) / uSpeed, crossed = uTime - age;
      if (crossed > gt) {
        vec3 dir = normalize(aOff + vec3(0.0001, 0.0002, 0.0));
        p = vec3(gx, 0.0, 0.0) + aOff + dir * age * 1.6 + vec3(age * 0.5, 0.0, 0.0);
        a *= 0.8 * exp(-age * 1.3);   // the dust lingers about a second: the burst reads
      }
    }
  }
  place(p, uSize, a, uColor, aSeed);
}`
const GATE_VERT = PLACE + /* glsl */ `
attribute float aSeed, aGate;
uniform float uShow, uG1T, uG2T, uSize;
uniform vec3 uColor;
void main() {
  if (uShow < 0.01) { hide(); return; }
  float t0 = aGate < 0.5 ? uG1T : uG2T;
  float on = smoothstep(0.0, 1.0, uTime - t0);
  float a = uShow * (0.08 + 0.5 * on) * (0.6 + 0.4 * hash(aSeed * 5.0));
  place(position, uSize, a, uColor, aSeed);
}`
const BUF_VERT = PLACE + /* glsl */ `
attribute float aSeed, aR, aA;
uniform float uShow, uOn, uSize;
uniform vec3 uColor;
void main() {
  if (uShow * uOn < 0.01) { hide(); return; }
  float ang = aA + uTime * (0.25 / (0.4 + aR));
  vec3 p = position + vec3(0.0, cos(ang) * aR, sin(ang) * aR);
  place(p, uSize, 0.6 * uShow * uOn * (0.5 + 0.5 * hash(aSeed * 3.0)), uColor, aSeed);
}`
const OURS_VERT = PLACE + /* glsl */ `
attribute float aSeed;
uniform float uShow, uSize;
uniform vec3 uAt, uColor;
void main() {
  if (uShow < 0.01) { hide(); return; }
  float k = length(position);
  vec3 p = uAt + position * (1.0 + 0.15 * sin(uTime * 2.0 + aSeed * 6.0));
  place(p, uSize * (k < 0.001 ? 4.0 : 1.3), uShow * (k < 0.001 ? 1.0 : 0.6), uColor, aSeed);
}`

// the most a deck may ask for, whatever the budget (a slip of a few zeros must not build a geometry of gigabytes)
export const MAX = { packets: 5000, grains: 200, buffer: 100000 }
const whole = (v, d, max) => Math.min(max, Math.max(1, Math.round(num(v, d))))

// The object's fields made whole: what the builder draws from (tests read it too).
//   budget: the grains the stage allows a form at this tier (none said: 300 000). Over it, the packets and the
//   buffer's grains are thinned by one share, then a packet's grains, so the total keeps to the budget; the gates'
//   rings and our packet stay whole down to a budget of a few thousand grains.
export function plan(o = {}, budget) {
  const name = o.name || 'packet-stream'
  budget = budgetOf(budget)
  o = withDefaults(DEFAULTS, o)
  const from = sane(o.from, -20), to = sane(o.to, 20)
  if (!(to > from)) throw new Error(`packet-stream "${name}": \`to\` (${to}) must be greater than \`from\` (${from}): the stream runs along +x from one to the other`)
  const gates = (Array.isArray(o.gates) ? o.gates : []).slice(0, 2).filter((x) => Number.isFinite(x))
  const keep = gates.map((_, k) => { const v = Array.isArray(o.keep) ? o.keep[k] : undefined; return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 1 / 30 })
  const B = o.buffer && Number.isFinite(o.buffer.at) ? sane(o.buffer, { at: 0, r: 3.2, grains: 5000, depth: 1.4, slow: 0, hold: 2, from: 1 + Math.max(1, gates.length) }) : null
  if (B) B.grains = whole(B.grains, 5000, MAX.buffer)
  let packets = whole(o.packets, 320, MAX.packets), grains = whole(o.grains, 22, MAX.grains)
  const ours = Array.isArray(o.ours) && o.ours.length ? o.ours.map((x) => (Number.isFinite(x) ? x : from)) : null
  // a gate's ring and our packet: whole unless the budget is a few thousand grains or less
  const RING = Math.min(700, Math.max(1, Math.floor(budget / (4 * Math.max(1, gates.length))))), OURS = Math.min(60, Math.max(1, Math.floor(budget / 20)))
  const fixed = gates.length * RING + (ours ? OURS : 0), left = Math.max(B ? 2 : 1, budget - fixed), want = packets * grains + (B ? B.grains : 0)
  if (want > left) {
    const share = left / want
    if (B) B.grains = Math.max(1, Math.floor(B.grains * share))
    const forPackets = left - (B ? B.grains : 0)
    packets = Math.floor(packets * share)
    if (packets < 1) { packets = 1; grains = Math.max(1, Math.min(grains, Math.floor(forPackets))) }   // one packet left: it thins too
  }
  return {
    from, to, gates, keep, buffer: B, packets, grains, ours, ring: RING, oursGrains: OURS,
    speed: Math.max(0.01, sane(o.speed, 7)), lane: sane(o.lane, 1.1), glide: Math.max(0.01, sane(o.glide, 3.5)),
    color: o.color || '#9cc4ff', hot: o.hot || '#ffffff', alpha: Math.max(0, sane(o.alpha, 0.5)), size: Math.max(0, sane(o.size, 0.9)), seed: sane(o.seed, 5),
    total: packets * grains + gates.length * RING + (B ? B.grains : 0) + (ours ? OURS : 0),
  }
}

// Which packets each gate keeps: [{ phase, keep: [0 | 1, 0 | 1], y, z }] in the order the builder draws them.
export function packetsOf(P) {
  const { random } = seeded(P.seed)
  const out = []
  for (let i = 0; i < P.packets; i++) {
    const r = P.lane * Math.sqrt(random()), a = random() * Math.PI * 2, phase = random()
    const k1 = random() < (P.keep[0] ?? 1) ? 1 : 0, k2 = random() < (P.keep[1] ?? 1) ? 1 : 0
    out.push({ phase, keep: [k1, k2], y: r * Math.cos(a), z: r * Math.sin(a) })
  }
  return out
}

function build(o = {}, ctx = {}) {
  const name = o.name || meta.name
  const P = plan({ ...o, name }, ctx.budget)
  const g = new Group(); g.position.set(...at3(o.pos))
  const color = new Color(P.color), hot = new Color(P.hot)
  const gx = (k) => P.gates[k] ?? FAR
  const B = P.buffer, waits = B && B.slow > 0
  const shared = { uShow: { value: 0 }, uG1T: { value: 1e9 }, uG2T: { value: 1e9 } }
  const mat = material(STREAM_VERT, {
    ...shared, uFrom: { value: P.from }, uTo: { value: P.to }, uSpeed: { value: P.speed },
    uG1: { value: gx(0) }, uG2: { value: gx(1) }, uSize: { value: P.size }, uAlpha: { value: P.alpha }, uColor: { value: color },
    uBufA: { value: waits ? B.at - B.hold : 0 }, uBufB: { value: waits ? B.at + B.hold : 0 }, uBufK: { value: Math.max(0.01, waits ? B.slow : 1) },
  })
  const u = mat.uniforms
  const own = (m) => { Object.assign(m.uniforms, { uTime: u.uTime, uPixelRatio: u.uPixelRatio }); return m }
  let first
  {
    const list = packetsOf(P), G = P.grains, n = list.length * G
    const off = new Float32Array(n * 3), ph = new Float32Array(n), k1 = new Float32Array(n), k2 = new Float32Array(n), sd = new Float32Array(n)
    const { random, gauss } = seeded(P.seed + 1)
    let m = 0
    for (const p of list) for (let j = 0; j < G; j++, m++) {
      off.set([gauss() * 0.16, p.y + gauss() * 0.1, p.z + gauss() * 0.1], m * 3)
      ph[m] = p.phase; k1[m] = p.keep[0]; k2[m] = p.keep[1]; sd[m] = random()
    }
    first = points(geometry(n, { aOff: [off, 3], aPhase: [ph, 1], aKeep1: [k1, 1], aKeep2: [k2, 1], aSeed: [sd, 1] }), mat)
    g.add(first)
  }
  // the gates: a ring of grains round the lane at each
  if (P.gates.length) {
    const per = P.ring, n = per * P.gates.length, pos = new Float32Array(n * 3), sd = new Float32Array(n), gi = new Float32Array(n)
    const { random, gauss } = seeded(P.seed + 2)
    for (let k = 0; k < P.gates.length; k++) for (let i = 0; i < per; i++) {
      const a = random() * Math.PI * 2, r = P.lane * 1.7 + gauss() * 0.06, m = k * per + i
      pos.set([P.gates[k] + gauss() * 0.05, r * Math.cos(a), r * Math.sin(a)], m * 3); sd[m] = random(); gi[m] = k
    }
    const gm = own(material(GATE_VERT, { uShow: u.uShow, uG1T: u.uG1T, uG2T: u.uG2T, uSize: { value: 0.9 }, uColor: { value: color } }))   // the stream's colour: the hot one is ours alone
    g.add(points(geometry(n, { position: pos, aSeed: [sd, 1], aGate: [gi, 1] }), gm))
  }
  // the buffer: a slow disc of grains round the lane
  let bm = null
  if (B) {
    const n = B.grains, pos = new Float32Array(n * 3), sd = new Float32Array(n), rr = new Float32Array(n), aa = new Float32Array(n)
    const { random, gauss } = seeded(P.seed + 3)
    for (let i = 0; i < n; i++) { pos.set([B.at + gauss() * B.depth, 0, 0], i * 3); rr[i] = P.lane * 1.2 + Math.sqrt(random()) * B.r; aa[i] = random() * 6.283; sd[i] = random() }
    bm = own(material(BUF_VERT, { uShow: u.uShow, uOn: { value: 0 }, uSize: { value: 1.0 }, uColor: { value: color } }))
    g.add(points(geometry(n, { position: pos, aSeed: [sd, 1], aR: [rr, 1], aA: [aa, 1] }), bm))
  }
  // ours: a packet in the hot colour, a bright core and a few grains round it
  let om = null
  if (P.ours) {
    om = own(material(OURS_VERT, { uShow: { value: 0 }, uSize: { value: 1.1 }, uAt: { value: new Vector3() }, uColor: { value: hot } }))
    const n = P.oursGrains, pos = new Float32Array(n * 3), sd = new Float32Array(n)
    const { random, gauss } = seeded(P.seed + 4)
    for (let i = 1; i < n; i++) { pos.set([gauss() * 0.14, gauss() * 0.14, gauss() * 0.14], i * 3); sd[i] = random() }
    g.add(points(geometry(n, { position: pos, aSeed: [sd, 1] }), om))
  }
  const oursAt = (k) => (P.ours ? P.ours[Math.max(0, Math.min(P.ours.length - 1, k))] : P.from)
  const s = stepper(name)
  let now = 0, show = 0, x0 = oursAt(s.step), x1 = x0, gT = 0, bufOn = 0
  const oursPin = new Vector3(x0, 0, 0)
  const fixed = [['from', [P.from, 0, 0]], ['to', [P.to, 0, 0]], ...P.gates.map((x, k) => [`gate-${k + 1}`, [x, P.lane * 1.7, 0]]), ...(B ? [['buffer', [B.at, P.lane * 1.2 + B.r, 0]]] : [])].map(([id, p]) => [id, new Vector3(...p)])
  pinEvents(first, g, name, [...fixed, ...(P.ours ? [['ours', oursPin]] : [])], () => show > 0.02)
  const apply = () => {
    const k = s.step, jump = Math.abs(k - s.prev) > 1
    const at = Number.isFinite(s.at) ? s.at : now   // a scheduled step says when it was due
    // a gate that was on stays on from when it came on; reached by a jump it has long been on (no burst front)
    u.uG1T.value = k >= 2 ? (u.uG1T.value < 1e8 && !jump ? u.uG1T.value : jump ? at - 100 : at) : 1e9
    u.uG2T.value = k >= 3 ? (u.uG2T.value < 1e8 && !jump ? u.uG2T.value : jump ? at - 100 : at) : 1e9
    const cur = x0 + (x1 - x0) * Math.min(1, (now - gT) / P.glide)
    x0 = jump ? oursAt(k) : cur; x1 = oursAt(k); gT = at
  }
  // busy: the form fading in or out, a gate's ring coming up (1 s), the buffer rising or falling, our packet gliding
  const ramping = (t0) => t0 < 1e8 && now - t0 < 1
  const busy = () => (show > 0 && show < 1) || (show > 0 && (ramping(u.uG1T.value) || ramping(u.uG2T.value)
    || (!!bm && Math.abs((s.step >= B.from ? 1 : 0) - bufOn) > 0.02) || (!!om && x0 !== x1 && now - gT < P.glide)))
  return {
    group: g, labels: [], frameScale: u.uPixelRatio,
    anchors: new Map(fixed.map(([id, p]) => [`${name}-${id}`, p.clone()])),
    api: { busy },
    update(t) {
      const dt = Math.min(Math.max(t - now, 0), 0.1); now = t; u.uTime.value = t
      if (s.fresh) { s.fresh = false; apply() }
      const want = s.step > 0 ? 1 : 0
      show += Math.sign(want - show) * Math.min(Math.abs(want - show), dt / 1.2); u.uShow.value = show
      if (bm) { bufOn += ((s.step >= B.from ? 1 : 0) - bufOn) * Math.min(1, dt * 1.5); bm.uniforms.uOn.value = bufOn }
      const f = Math.min(1, (t - gT) / P.glide), e = f * f * (3 - 2 * f)
      oursPin.set(x0 + (x1 - x0) * e, 0, 0)
      if (om) { om.uniforms.uAt.value.copy(oursPin); om.uniforms.uShow.value = show }
    },
    dispose() { s.off() },
  }
}

export function install(registerBuilder) {
  registerBuilder('packet-stream', build, { fields: ['pos', 'name', 'from', 'to'] })
}
export { build }
