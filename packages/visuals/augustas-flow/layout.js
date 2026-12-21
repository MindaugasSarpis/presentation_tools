// augustas-flow: where every part stands, where the form stands at each step, and what happens when. No imports
// but lib/defaults.js's: the builder and <AugustasLabels> hand it the structure (input/flow.json), and a test can
// read it plainly.
//
// Form space: x to the right, y up, z toward the viewer. The three layers are terraces: the tools in front and
// lowest, the agent a step up and back, the physicists on top at the back, so that from above and in front each
// level, its four parts and the ways between them are all in view. Units: one column is 2.8 wide.
import { sane } from '../lib/defaults.js'

export const GEO = {
  cols: [-4.2, -1.4, 1.4, 4.2],   // the four columns
  plat: [-5.7, 5.7],              // a terrace, left to right
  depth: 2.6,                     // a terrace, front to back
  rise: 2.6, tread: 1.7,          // a step up, a step back (steep: the far terrace stays near the near one's size)
  node: -0.2,                     // the parts stand this far from their terrace's middle (behind it: their names lie in front)
  name: 0.98,                     // a part's name lies this far in front of the part, on the terrace
  dataFrom: -8.0,                 // where the data's stream begins
  spectrum: [6.35, 9.25],         // the output's axis, left to right (the figure's peaks are set along it)
  logAt: 2.2,                     // the log's row, in front of the tools' terrace (from its middle)
  logN: 36,                       // entries in view: the row's places
}

// the timing of the agent's loop (s; `loop` is one round) and of the form's own moves
export const TIMING = {
  build: 2.4,      // the terraces come up, from the tools on, before the loop starts
  loop: 4.8,
  call: 0.6,       // the light reaches "Call tools"; the call goes down
  callFly: 0.5,    // … and takes this long to reach its tool
  tool: 1.1,       // the tool works (lit)
  leave: 1.5,      // the light leaves "Call tools"
  verify: 2.3,     // it reaches "Verify" with the tool's answer
  answerFly: 0.6,
  document: 2.9,   // it reaches "Document"
  riseFly: 0.7,    // the result rises to its gate (from document + 0.1)
  decide: 4.0,     // the gate's decision: released on, or routed back
  onFly: 0.9, outFly: 1.6, backFly: 1.3,
  gate: 2.0,       // how long a gate stays lit (from document + 0.75)
  drop: 0.6,       // an entry's way down to the log
  drain: 0.3,      // a run of grains takes this long to draw in behind its head once the head has arrived
  move: 3.2,       // the form's way between its place at step 1 and its place at step 2
  hide: 0.8,
}
// how long a run of grains is, as a share of its way
export const TAIL = { call: 0.5, answer: 0.5, result: 0.34, drop: 0.55 }

// which gate each round of the loop goes to: a result passes the four gates in order; at the third gate of every
// second result it is routed back once, reworked, and released the next round. 9 rounds, two results.
const ROUNDS = [
  { g: 0, c: 0 }, { g: 1, c: 0 }, { g: 2, c: 0, back: true }, { g: 2, c: 0, rework: true }, { g: 3, c: 0 },
  { g: 0, c: 1 }, { g: 1, c: 1 }, { g: 2, c: 1 }, { g: 3, c: 1 },
]
export function round(n) {
  if (n < 0) return null
  const r = ROUNDS[n % 9]
  return { ...r, n, result: 2 * Math.floor(n / 9) + r.c }
}
// the round in which result k reaches the last gate
const lastRound = (k) => 9 * Math.floor(k / 2) + (k % 2 ? 8 : 4)

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const mix = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]
export const smooth = (u) => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u) }
export const bez = (b, u) => {
  u = Math.min(1, Math.max(0, u))
  const v = 1 - u, a0 = v * v * v, a1 = 3 * v * v * u, a2 = 3 * v * u * u, a3 = u * u * u
  return [0, 1, 2].map((k) => a0 * b[0][k] + a1 * b[1][k] + a2 * b[2][k] + a3 * b[3][k])
}
// a cubic from a to b that leaves along da and arrives along -db
const curve = (a, b, da, db) => [a, add(a, da), add(b, db), b]

// → every place in form space
export function layout(flow, o = {}) {
  const G = { ...GEO, ...(o.geo || {}) }
  const X = G.cols
  const ids = ['tools', 'agent', 'physicists']
  const levels = ids.map((id, k) => ({ id, y: k * G.rise, z: (1 - k) * G.tread, label: flow.layers.find((l) => l.id === id)?.label }))
  const [T, A, P] = levels
  const nz = (L) => L.z + G.node
  const names = (id) => flow.layers.find((l) => l.id === id).nodes
  const tools = X.map((x, k) => ({ ...names('tools')[k], k, p: [x, T.y, nz(T)], top: [x, T.y + 0.5, nz(T)] }))
  const nodes = X.map((x, k) => ({ ...names('agent')[k], k, p: [x, A.y + 0.36, nz(A)] }))
  const gates = X.map((x, k) => ({ ...names('physicists')[k], k, p: [x, P.y + 0.66, nz(P)] }))
  // where a result waits between two gates: over the agent's part of its column
  const park = X.map((x) => [x, A.y + 1.05, nz(A)])
  // the agent's loop: along its four parts, and back round behind them
  const loopBack = (u) => { const th = Math.PI * u; return [X[3] * Math.cos(th), A.y + 0.36, nz(A) - 0.95 * Math.sin(th)] }
  // the agent's calls down to the tools (from "Call tools"), the tools' answers up (to "Verify"), the results' ways
  // up to the gates and on to the next column
  const calls = tools.map((t) => curve(add(nodes[1].p, [0, -0.25, 0.3]), t.top, [0, -0.2, 1.3], [0, 1.5, -0.2]))
  const answers = tools.map((t) => curve(t.top, add(nodes[2].p, [0, -0.25, 0.3]), [0, 1.6, 0.2], [0, -0.3, 1.2]))
  const ups = X.map((x, k) => curve(park[k], gates[k].p, [0, 1.0, -0.2], [0, -1.0, 0.7]))
  const ons = [0, 1, 2].map((k) => curve(gates[k].p, park[k + 1], [0.7, 1.1, 0.3], [-0.4, 1.5, -0.3]))
  // the output: a spectrum standing to the right of the tools; the figure's peaks set along its axis
  const sz = nz(T), [s0, s1] = G.spectrum
  const all = [...flow.output.observed.peaks, ...flow.output.predicted.peaks]
  const lo = Math.min(...all.map((p) => p[0])), hi = Math.max(...all.map((p) => p[0]))
  const at = (x) => s0 + 0.32 + ((x - lo) / (hi - lo)) * (s1 - s0 - 0.64)
  const obs = flow.output.observed.peaks.map(([x, h]) => ({ x: at(x), h })), pre = flow.output.predicted.peaks.map(([x, h]) => ({ x: at(x), h }))
  const spectrum = { y: T.y, z: sz, x0: s0, x1: s1, w: 0.105, observed: obs, predicted: pre }
  // a released result goes out from the last gate to a predicted peak
  const outs = pre.map((p) => curve(gates[3].p, [p.x, T.y + p.h + 0.12, sz], [2.4, 0.6, 0.3], [-0.5, 2.8, -1.2]))
  const outNode = [0.5 * (s0 + s1), T.y + 0.9, sz]
  // routed back: down from the third gate to the tools, between the third and the fourth column
  const backEnd = [0.5 * (X[2] + X[3]), T.y + 0.34, nz(T)]
  const back = curve(gates[2].p, backEnd, [1.3, 0.2, 0.7], [0, 2.6, -1.1])
  const again = curve(backEnd, park[2], [-0.3, 1.3, 0.4], [0.5, -0.4, 1.0])
  const born = curve(tools[0].top, park[0], [0, 1.5, 0.4], [0, -0.5, 1.0])
  // LHCb's data in: a stream into the first tool, { from, to, width }
  const data = { from: [G.dataFrom, T.y + 0.22, nz(T)], to: [X[0] - 0.45, T.y + 0.22, nz(T)], width: 0.95 }
  // the log: a row of places in front of the tools, filling from the left
  const logW = G.plat[1] - G.plat[0] - 0.5
  const log = { p: [G.plat[0] + 0.25, T.y, T.z + G.logAt], step: logW / (G.logN - 1), n: G.logN, high: 0.42 }
  // where the words stand (a layer's name: left of its terrace's far left corner; a part's: on the terrace in
  // front of the part; `tag`: where the name AUGUSTAS stands once the form has drawn back, left of it)
  const anchors = {
    tag: [G.dataFrom - 0.5, A.y, A.z],
    data: [G.dataFrom, T.y, nz(T) + 0.75],
    spectrum: [s1, T.y + 3.0, sz],
    observed: [obs[0].x + 0.12, T.y, sz + 0.3],
    predicted: [0.5 * (pre[1].x + pre[3].x) + 0.12, T.y, sz + 0.3],
    log: [log.p[0], T.y, log.p[2] + 0.3],
  }
  for (const L of levels) anchors[L.id] = [G.plat[0] - 0.15, L.y, L.z - G.depth / 2 + 0.12]
  for (const [L, list] of [[T, tools], [A, nodes], [P, gates]]) for (const n of list) anchors[n.id] = [n.p[0], L.y, nz(L) + G.name]
  return { G, X, levels, tools, nodes, gates, park, loopBack, calls, answers, ups, ons, outs, back, backEnd, again, born, data, spectrum, outNode, log, anchors }
}

// A part's name on its lines at the 18 px floor (<AugustasLabels>): on one line the long ones ran into their neighbours,
// the columns being ~122 px apart. The words are the proposal's (part B1): "analysis strategy" for the first gate
export const PART_LINES = { fit: ['Amplitude fit', 'on GPU'], anomaly: ['Anomaly', 'statistics'], strategy: ['Analysis', 'strategy'] }

// Where each part's name hangs at the 18 px floor, in the form's own space (L from layout()): a gate's and an agent
// part's on the front edge of its terrace (the name hangs below it), a tool's on its terrace in front of the tool (the
// name's top). From LPPM's slide 10 (setup/augustasWords.js, 17 Dec 2026): on the terraces, where `anchors` puts the
// parts' names, at 18 px they ran into the parts and each other. → { <part id>: [x, y, z] }
export function wordAnchors(L) {
  const G = L.G, [T, A, P] = L.levels
  const a = {}
  for (const n of L.gates) a[n.id] = [n.p[0], P.y, P.z + G.depth / 2]
  for (const n of L.nodes) a[n.id] = [n.p[0], A.y, A.z + G.depth / 2]
  for (const n of L.tools) a[n.id] = [n.p[0], T.y, T.z + G.node + 0.72]
  return a
}

// The labels: { id, text, kind (how it hangs on its anchor) }
export function labels(flow) {
  const out = []
  for (const L of flow.layers) { out.push({ id: L.id, text: L.label, kind: 'layer' }); for (const n of L.nodes) out.push({ id: n.id, text: n.label, kind: 'part' }) }
  out.push({ id: 'data', text: flow.input.label, kind: 'io' }, { id: 'spectrum', text: flow.output.label, kind: 'io-end' },
    { id: 'observed', text: flow.output.observed.label, kind: 'small' }, { id: 'predicted', text: flow.output.predicted.label, kind: 'small' },
    { id: 'log', text: flow.log.label, kind: 'io' })
  return out
}

// ---- where the form stands ------------------------------------------------------------------------------------
// Step 1: it fills the frame, leaning away from the camera of the field's own pose (which looks down from 52°:
// the lean brings the view to about 30° over the terraces). Step 2: it stands small on the field's ground, behind
// its far right corner. { pos (the object's frame), lean, yaw (degrees), scale }
export const PLACES = {
  work: { pos: [-1.35, -1.55, 2.5], lean: -24, yaw: 6, scale: 0.9 },
  aside: { pos: [7.1, 0, -6.0], lean: 0, yaw: -4, scale: 0.27 },
}
// the deck's fields this file reads (`work`, `aside`, `timing`, `geo`, and `field`, where the companion field
// stands), each made whole once at build: a null, a short array or a word where a number goes takes the default
// (lib/defaults.js `sane`), so nothing read in a frame can throw
export function fields(o = {}) {
  return { ...o, work: sane(o.work, PLACES.work), aside: sane(o.aside, PLACES.aside), timing: sane(o.timing, TIMING), geo: sane(o.geo, GEO), field: sane(o.field, [0, 0, 0]) }
}
// how far it has drawn back, `k` (0..1) of the way's time gone: off at once, and a soft landing
export const away = (k) => { const x = Math.pow(Math.min(1, Math.max(0, k)), 0.6); return x * x * x * (x * (x * 6 - 15) + 10) }
export function placeAt(u, o = {}) {
  const A = { ...PLACES.work, ...(o.work || {}) }, B = { ...PLACES.aside, ...(o.aside || {}) }
  u = Math.min(1, Math.max(0, u))
  // the scale goes as a ratio; the place on a low bow (it lifts a little as it goes back, and sets down)
  const pos = mix(A.pos, B.pos, u); pos[1] += 0.5 * Math.sin(Math.PI * u)
  return { pos, lean: A.lean + (B.lean - A.lean) * u, yaw: A.yaw + (B.yaw - A.yaw) * u, scale: A.scale * Math.pow(B.scale / A.scale, u) }
}
// a point of the form in the object's frame (three's Euler order YXZ: the lean about x, then the yaw about y)
export function toObject(p, place) {
  const D = Math.PI / 180, l = place.lean * D, y = place.yaw * D, s = place.scale
  const y1 = p[1] * Math.cos(l) - p[2] * Math.sin(l), z1 = p[1] * Math.sin(l) + p[2] * Math.cos(l)
  const x2 = p[0] * Math.cos(y) + z1 * Math.sin(y), z2 = -p[0] * Math.sin(y) + z1 * Math.cos(y)
  return [place.pos[0] + s * x2, place.pos[1] + s * y1, place.pos[2] + s * z2]
}
// where the output's stream runs on the field's ground at step 2 (the object's frame): down from the output to
// `foot`, along the field's right edge (x = foot's), and off into each row. The field's tiles end left of it.
// `at(z)`: where a row at z leaves it (toward the front the edge comes in a little: the front rows are short, and
// the frame's corner is near).
export function trunk(L, o = {}) {
  const out = toObject(L.outNode, placeAt(1, o))
  const x = out[0] - 1.15, z = out[2] + 1.0
  return { out, x, z, y: 0.06, at: (rowZ) => x - 1.4 * Math.min(1, Math.max(0, rowZ / 5.4)) }
}

// ---- what happens when ----------------------------------------------------------------------------------------
// The state `e` seconds after the loop started (after the build), a pure function of e, so a slide entered at any
// moment, a back-step and a plate all show the same story.
//   → { spark: [x, y, z], lit: [16] (0..1: tools 0-3, the agent's parts 4-7, gates 8-11, predicted peaks 12-15),
//       runs: [{ kind: call | answer | result | drop, path: [4 points], h, tail, level, r, start, end, p }]: what
//         travels, each a run of grains on a cubic: its head at h (0..1; it goes on to 1 + tail while the run draws
//         in behind it), `tail` long; start / end: whether its grains show while still at the way's start / once at
//         its end (a result waits as a ball; a call is taken in by its tool); p: the head's place,
//       rings: [4] (0..1: how far the ring a gate sends out as it releases has spread; 0 none),
//       log: entries so far (a fraction while one lands), flash: the spectrum's (a result arrives),
//       back: 0..1 while a result is on its way back down }
export function stateAt(e, L, timing = {}) {
  const T = { ...TIMING, ...timing }, S = T.loop
  const lit = new Array(16).fill(0), runs = [], rings = [0, 0, 0, 0]
  const idle = { spark: L.nodes[0].p, sparkLevel: 0.5, lit, runs, rings, log: 0, flash: 0, back: 0 }
  if (!(e >= 0)) return idle
  const n = Math.floor(e / S), tau = e - n * S
  const bump = (i, v) => { lit[i] = Math.max(lit[i], v) }
  const pulse = (t, t0, t1, ramp = 0.18) => smooth((t - t0) / ramp) * (1 - smooth((t - t1) / (ramp * 2)))
  // a run on `path`, set off at t0, its head there after F seconds, then drawing in
  const fly = (kind, path, t, t0, F, more = {}) => {
    const tail = TAIL[kind], k = (t - t0) / F
    const h = smooth(k) + tail * Math.min(1, Math.max(0, (t - t0 - F) / T.drain))
    return { kind, path, h, tail, level: 1, r: 0.2, start: 0, end: 0, p: bez(path, h), ...more }
  }

  // the agent's light: along its four parts, then back round behind them
  let spark
  const P = L.nodes.map((x) => x.p)
  if (tau < T.call) spark = mix(P[0], P[1], smooth(tau / T.call))
  else if (tau < T.leave) spark = P[1]
  else if (tau < T.verify) spark = mix(P[1], P[2], smooth((tau - T.leave) / (T.verify - T.leave)))
  else if (tau < T.verify + 0.2) spark = P[2]
  else if (tau < T.document) spark = mix(P[2], P[3], smooth((tau - T.verify - 0.2) / (T.document - T.verify - 0.2)))
  else if (tau < T.document + 0.15) spark = P[3]
  else spark = L.loopBack(smooth((tau - T.document - 0.15) / (S - T.document - 0.15)))
  for (const [k, at] of [[0, 0], [1, T.call], [2, T.verify], [3, T.document]]) { bump(4 + k, pulse(tau, at - 0.12, at + 0.35)); if (k === 0) bump(4, pulse(tau - S, -0.12, 0.35)) }

  let back = 0, flash = 0
  const tUp = T.document + 0.1, tGate = tUp + T.riseFly, tBirth = T.verify - T.answerFly
  // when a round's result is this round's to draw: from where the round before left it, to where it hands it on
  const ends = (R) => T.decide + T.drain + (R.back ? 0.2 + T.backFly : R.g < 3 ? T.onFly : T.outFly)
  const starts = (R) => (R.g === 0 && !R.rework ? tBirth : ends(round(R.n - 1)) - S)
  // this round and the one before it (a gate's light and a released result run on into the next round)
  for (const m of [n - 1, n]) {
    const R = round(m); if (!R) continue
    const t = e - m * S, g = R.g
    // the call: a run of grains down to the round's tool; the tool at work; its answer, a run up to "Verify"
    if (t >= T.call && t < T.call + T.callFly + T.drain) runs.push(fly('call', L.calls[g], t, T.call, T.callFly))
    bump(g, pulse(t, T.call + T.callFly - 0.1, T.call + T.callFly + T.tool) * (0.8 + 0.2 * Math.sin(t * 14)))
    if (t >= tBirth && t < T.verify + T.drain) runs.push(fly('answer', L.answers[g], t, tBirth, T.answerFly))
    // the result: born from the data at the first gate's round, waiting over its column, up to the gate with its
    // tail, then released on (to the next column, or out to the spectrum) or routed back down to the tools
    if (t >= starts(R) && t < ends(R)) {
      let run
      const wait = { start: 1, end: 1, r: 0.27 }
      if (t < tUp) {
        if (g === 0 && !R.rework) run = fly('result', L.born, t, tBirth, T.answerFly + 0.2, { ...wait, start: 0 })
        else if (R.rework) { run = fly('result', L.again, t, tBirth, T.answerFly + 0.2, wait); run.level = 0.4 + 0.6 * smooth((t - tBirth) / (T.answerFly + 0.2)) }
        else run = fly('result', L.ons[g - 1], t, -9, 1, wait)
        run.level *= 0.85 + 0.15 * Math.sin(t * 3.1)
      } else if (t < T.decide) run = fly('result', L.ups[g], t, tUp, T.riseFly, wait)
      else if (R.back) { run = fly('result', L.back, t, T.decide + 0.2, T.backFly, { ...wait, tail: 0.5 }); run.level = 1 - 0.6 * smooth((t - T.decide - 0.2) / T.backFly) }
      else if (g < 3) run = fly('result', L.ons[g], t, T.decide, T.onFly, wait)
      else run = fly('result', L.outs[R.result % 4], t, T.decide, T.outFly, { ...wait, end: 0 })
      runs.push(run)
    }
    if (R.back) back = Math.max(back, pulse(t, T.decide, ends(R)))
    else { const k = (t - T.decide) / 0.9; if (k > 0 && k < 1) rings[g] = Math.max(rings[g], k) }
    if (g === 3) { const u = t - T.decide - T.outFly; if (u >= 0) flash = Math.max(flash, 1 - smooth(u / 1.2)) }
    // the gate: lit as the result reaches it; white while it releases, dimmer and unsteady as it routes back
    bump(8 + g, pulse(t, tGate - 0.1, tUp + 0.65 + T.gate, 0.2) * (R.back ? 0.5 + 0.22 * Math.sin(t * 9) : 1))
  }
  // a result that waits where the round before sent it back keeps its dimness until it is reworked
  const now = round(n)
  if (now.rework) back = Math.max(back, 1 - smooth((tau - tBirth) / (T.answerFly + 0.2)))
  // the predicted peaks fill in as results come out (the first four); after that the spectrum only flashes
  for (let k = 0; k < 4; k++) bump(12 + k, smooth((e - (lastRound(k) * S + T.decide + T.outFly)) / 1.0))

  // the log: every action adds an entry, which runs from where it happened down to the row's end
  const events = [[0, P[0]], [T.call, P[1]], [T.call + T.callFly, L.tools[now.g].top], [T.verify, P[2]], [T.document, P[3]], [T.decide, L.gates[now.g].p]]
  let log = 6 * n
  events.forEach(([at, from], k) => {
    const dt = tau - at
    if (dt >= T.drop) log += smooth((dt - T.drop) / 0.2)
    if (dt >= 0 && dt < T.drop + T.drain) {
      const to = add(logPlace(L, 6 * n + k, 6 * n + k), [0, 0.5 * L.log.high, 0])
      const mid = [0.5 * (from[0] + to[0]), Math.max(from[1], to[1]) + 0.5, 0.5 * (from[2] + to[2]) + 1.0]
      runs.push(fly('drop', [from, add(from, [0, 0.6, 0.7]), mid, to], tau, at, T.drop, { r: 0.13, level: 0.9 }))
    }
  })
  return { spark, sparkLevel: 1, lit, runs, rings, log, flash, back }
}

// where entry i of the log stands once `count` entries are in: the row fills from the left; full, it moves on to
// the left with each new entry (an entry is never taken out: the oldest pass out of view)
export function logPlace(L, i, count) {
  const shift = Math.max(0, count - (L.log.n - 1))
  return [L.log.p[0] + (i - shift) * L.log.step, L.log.p[1], L.log.p[2]]
}

// how long the form takes to stand (for `busy`)
export const span = (timing = {}) => { const T = { ...TIMING, ...timing }; return T.build + 0.6 }
