// augustas-flow: where every part stands, where the form stands at each step, and what happens when. No imports:
// the builder and <AugustasLabels> hand it the structure (input/flow.json), and a test can read it plainly.
//
// Form space: x to the right, y up, z toward the viewer. The three layers are terraces: the tools in front and
// lowest, the agent a step up and back, the physicists on top at the back, so that from above and in front each
// level, its four parts and the ways between them are all in view. Units: one column is 2.2 wide.

export const GEO = {
  cols: [-3.3, -1.1, 1.1, 3.3],   // the four columns (the SVG's 265, 390, 515, 640 px)
  plat: [-4.62, 4.36],            // a terrace, left to right (the SVG's bands)
  depth: 2.6,                     // a terrace, front to back
  rise: 1.7, tread: 2.9,          // a step up, a step back
  node: -0.2,                     // the parts stand this far from their terrace's middle (behind it: their names lie in front)
  name: 0.98,                     // a part's name lies this far in front of the part, on the terrace
  dataFrom: -7.37,                // where the data's lanes begin (the SVG's 34 px)
  logAt: 1.85,                    // the log's line, in front of the tools' terrace (from its middle)
  logN: 64, logStep: 0.137,       // entries in view; the step between two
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
  drop: 0.55,      // an entry's way down to the log
  move: 3.2,       // the form's way between its place at step 1 and its place at step 2
  hide: 0.8,
}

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
  const tools = X.map((x, k) => ({ ...names('tools')[k], k, p: [x, T.y, nz(T)], top: [x, T.y + 0.46, nz(T)] }))
  const nodes = X.map((x, k) => ({ ...names('agent')[k], k, p: [x, A.y + 0.32, nz(A)] }))
  const gates = X.map((x, k) => ({ ...names('physicists')[k], k, p: [x, P.y + 0.6, nz(P)] }))
  // where a result waits between two gates: over the agent's part of its column
  const park = X.map((x) => [x, A.y + 0.95, nz(A)])
  // the agent's loop: along its four parts, and back round behind them
  const loopBack = (u) => { const th = Math.PI * u; return [X[3] * Math.cos(th), A.y + 0.32, nz(A) - 1.05 * Math.sin(th)] }
  // the agent's calls down to the tools (from "Call tools"), the results' ways up to the gates
  const calls = tools.map((t) => curve(add(nodes[1].p, [0, -0.2, 0.25]), t.top, [0, -0.1, 1.5], [0, 1.1, -0.2]))
  const answers = tools.map((t) => curve(t.top, add(nodes[2].p, [0, -0.2, 0.25]), [0, 1.3, 0.2], [0, -0.2, 1.3]))
  const ups = X.map((x, k) => curve(park[k], gates[k].p, [0, 0.9, -0.5], [0, -0.7, 1.1]))
  const ons = [0, 1, 2].map((k) => curve(gates[k].p, park[k + 1], [0.5, 1.0, 0.3], [-0.3, 1.2, -0.4]))
  // the output: a spectrum standing to the right of the tools; a released result goes out to it
  const sz = nz(T)
  const obs = flow.output.observed.peaks.map(([x, h]) => ({ x, h })), pre = flow.output.predicted.peaks.map(([x, h]) => ({ x, h }))
  const spectrum = { y: T.y, z: sz, x0: 5.24, x1: 8.67, w: 0.12, observed: obs, predicted: pre }
  const outs = pre.map((p) => curve(gates[3].p, [p.x, T.y + p.h + 0.12, sz], [2.4, 0.5, 0.2], [-0.6, 2.6, -1.6]))
  const outNode = [0.5 * (spectrum.x0 + spectrum.x1), T.y + 1.0, sz]
  // routed back: down from the third gate to the tools, between the third and the fourth column
  const backEnd = [2.16, T.y + 0.3, nz(T)]
  const back = curve(gates[2].p, backEnd, [1.2, 0.2, 0.6], [0, 1.9, -1.3])
  const again = curve(backEnd, park[2], [-0.3, 1.0, 0.3], [0.4, -0.3, 1.0])
  const born = curve(tools[0].top, park[0], [0, 1.2, 0.3], [0, -0.4, 1.0])
  // LHCb's data in: three lanes into the first tool
  const data = [-0.24, 0, 0.24].map((dz) => [[G.dataFrom, T.y + 0.2, nz(T) + dz], [X[0] - 0.5, T.y + 0.2, nz(T) + dz]])
  // the log: a line in front of the tools, filling from the left
  const log = { p: [G.plat[0] + 0.2, T.y, T.z + G.logAt], step: G.logStep, n: G.logN }
  // where the words stand (the labels hang under or over these points)
  // (a layer's name: left of its terrace's far left corner; a part's: on the terrace in front of the part; `tag`:
  // where the name AUGUSTAS stands once the form has drawn back, left of it)
  const anchors = {
    tag: [G.dataFrom - 0.5, A.y, A.z],
    data: [G.dataFrom, T.y, nz(T) + 0.6],
    spectrum: [spectrum.x1, T.y + 3.0, sz],
    observed: [0.5 * (obs[0].x + obs.at(-1).x), T.y, sz + 0.3],
    predicted: [0.5 * (pre[0].x + pre.at(-1).x), T.y, sz + 0.3],
    log: [log.p[0], T.y, log.p[2] + 0.3],
  }
  for (const L of levels) anchors[L.id] = [G.plat[0] - 0.15, L.y, L.z - G.depth / 2 + 0.12]
  for (const [L, list] of [[T, tools], [A, nodes], [P, gates]]) for (const n of list) anchors[n.id] = [n.p[0], L.y, nz(L) + G.name]
  return { G, X, levels, tools, nodes, gates, park, loopBack, calls, answers, ups, ons, outs, back, backEnd, again, born, data, spectrum, outNode, log, anchors }
}

// The labels: [id, text, how it hangs on its anchor]
export function labels(flow) {
  const out = []
  for (const L of flow.layers) { out.push({ id: L.id, text: L.label, kind: 'layer' }); for (const n of L.nodes) out.push({ id: n.id, text: n.label, kind: 'part' }) }
  out.push({ id: 'data', text: flow.input.label, kind: 'io' }, { id: 'spectrum', text: flow.output.label, kind: 'io-end' },
    { id: 'observed', text: flow.output.observed.label, kind: 'part' }, { id: 'predicted', text: flow.output.predicted.label, kind: 'part' },
    { id: 'log', text: flow.log.label, kind: 'io' })
  return out
}

// ---- where the form stands ------------------------------------------------------------------------------------
// Step 1: it fills the frame, leaning toward the camera of the field's own pose. Step 2: it stands small on the
// field's ground, behind its far right corner. { pos (the object's frame), lean, yaw (degrees), scale }
export const PLACES = {
  work: { pos: [-1.55, -0.3, 2.2], lean: -20, yaw: 5, scale: 0.87 },
  aside: { pos: [7.0, 0, -6.2], lean: 0, yaw: -4, scale: 0.3 },
}
export function placeAt(a, o = {}) {
  const A = { ...PLACES.work, ...(o.work || {}) }, B = { ...PLACES.aside, ...(o.aside || {}) }
  const u = smooth(a)
  // the scale goes as a ratio, the place on a bow (it lifts as it goes back, and sets down)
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

// ---- what happens when ----------------------------------------------------------------------------------------
// The state `e` seconds after the loop started (after the build), a pure function of e, so a slide entered at any
// moment, a back-step and a plate all show the same story.
//   → { spark: [x, y, z], lit: [16] (0..1: tools 0-3, the agent's parts 4-7, gates 8-11, predicted peaks 12-15),
//       movers: [{ kind: call | answer | result | drop, p, level, r }] (entries on their way to the log: drop),
//       log: entries so far (a fraction while one lands), flash: the spectrum's (a result arrives) }
export function stateAt(e, L, timing = {}) {
  const T = { ...TIMING, ...timing }, S = T.loop
  const lit = new Array(16).fill(0), movers = []
  const idle = { spark: L.nodes[0].p, sparkLevel: 0.5, lit, movers, log: 0, flash: 0, back: 0 }
  if (!(e >= 0)) return idle
  const n = Math.floor(e / S), tau = e - n * S
  const bump = (i, v) => { lit[i] = Math.max(lit[i], v) }
  const pulse = (t, t0, t1, ramp = 0.18) => smooth((t - t0) / ramp) * (1 - smooth((t - t1) / (ramp * 2)))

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
  const ends = (R) => T.decide + (R.back ? 0.2 + T.backFly : R.g < 3 ? T.onFly : T.outFly)
  const starts = (R) => (R.g === 0 && !R.rework ? tBirth : ends(round(R.n - 1)) - S)
  // this round and the one before it (a gate's light and a released result run on into the next round)
  for (const m of [n - 1, n]) {
    const R = round(m); if (!R) continue
    const t = e - m * S, g = R.g
    // the call down to the round's tool, the tool at work, its answer up to "Verify"
    if (t >= T.call && t < T.call + T.callFly) movers.push({ kind: 'call', p: bez(L.calls[g], smooth((t - T.call) / T.callFly)), level: 0.9, r: 0.16 })
    bump(g, pulse(t, T.call + T.callFly - 0.1, T.call + T.callFly + T.tool) * (0.8 + 0.2 * Math.sin(t * 14)))
    if (t >= tBirth && t < T.verify) movers.push({ kind: 'answer', p: bez(L.answers[g], smooth((t - tBirth) / T.answerFly)), level: 0.9, r: 0.16 })
    // the result: born from the data at the first gate's round, parked over its column, up to the gate, then
    // released on (to the next column, or out to the spectrum) or routed back down to the tools
    if (t >= starts(R) && t < ends(R)) {
      let p, level = 1
      if (t < tUp) {
        const u = (t - tBirth) / (T.answerFly + 0.2)
        if (g === 0 && !R.rework) p = bez(L.born, smooth(u))
        else if (R.rework) { p = u < 0 ? L.backEnd : bez(L.again, smooth(u)); level = 0.35 + 0.65 * smooth(u) }
        else p = L.park[g]
        level *= 0.85 + 0.15 * Math.sin(t * 3.1)
      } else if (t < tGate) p = bez(L.ups[g], smooth((t - tUp) / T.riseFly))
      else if (t < T.decide) p = L.gates[g].p
      else if (R.back) { const u = smooth((t - T.decide - 0.2) / T.backFly); p = bez(L.back, u); level = 1 - 0.65 * u }
      else if (g < 3) p = bez(L.ons[g], smooth((t - T.decide) / T.onFly))
      else p = bez(L.outs[R.result % 4], smooth((t - T.decide) / T.outFly))
      movers.push({ kind: 'result', p, level, r: 0.24 })
    }
    if (R.back) back = Math.max(back, pulse(t, T.decide, T.decide + 0.2 + T.backFly))
    if (g === 3) { const u = t - T.decide - T.outFly; if (u >= 0) flash = Math.max(flash, 1 - smooth(u / 1.2)) }
    // the gate: lit as the result reaches it; white while it releases, dimmer and unsteady as it routes back
    bump(8 + g, pulse(t, tGate - 0.1, tUp + 0.65 + T.gate, 0.2) * (R.back ? 0.55 + 0.25 * Math.sin(t * 9) : 1))
  }
  // the predicted peaks fill in as results come out (the first four); after that the spectrum only flashes
  for (let k = 0; k < 4; k++) bump(12 + k, smooth((e - (lastRound(k) * S + T.decide + T.outFly)) / 1.0))

  // the log: every action adds an entry, which falls from where it happened to the line's end
  const R = round(n)
  const events = [[0, P[0]], [T.call, P[1]], [T.call + T.callFly, L.tools[R.g].top], [T.verify, P[2]], [T.document, P[3]], [T.decide, L.gates[R.g].p]]
  let log = 6 * n
  events.forEach(([at, from], k) => {
    const u = (tau - at) / T.drop
    if (u >= 1) log += smooth((tau - at - T.drop) / 0.2)
    else if (u >= 0) {
      const to = logPlace(L, 6 * n + k, 6 * n + k)
      const mid = [0.5 * (from[0] + to[0]), Math.max(from[1], to[1]) + 0.4, 0.5 * (from[2] + to[2]) + 0.8]
      movers.push({ kind: 'drop', p: bez([from, add(from, [0, 0.5, 0.6]), mid, to], smooth(u) * 0.98), level: 0.75, r: 0.1 })
    }
  })
  return { spark, sparkLevel: 1, lit, movers, log, flash, back }
}

// where entry i of the log lies once `count` entries are in: the line fills from the left; full, it moves on to
// the left with each new entry (an entry is never taken out: the oldest pass out of view)
export function logPlace(L, i, count) {
  const shift = Math.max(0, count - (L.log.n - 1))
  return [L.log.p[0] + (i - shift) * L.log.step, L.log.p[1] + 0.06, L.log.p[2]]
}

// how long the build takes, and when the first result is out (for `busy` and the presets' notes)
export const span = (timing = {}) => { const T = { ...TIMING, ...timing }; return T.build + 0.6 }
