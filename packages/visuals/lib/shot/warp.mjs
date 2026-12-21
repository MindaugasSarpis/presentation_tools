// A shot's time warp (docs/superpowers/specs/2026-12-16-visual-engine-spec-design.md §13): output time T (seconds of
// the clip) → world time W (the stage's `elapsed`, on which every form, fade and step runs). The warp is the stage's
// own: a slide's `rate` keyframes [[T, rate], …] from the slide's opening, eased between keys by smoothstep, the last
// holding (packages/stage/stage/clock.js rampKeys/rampAt), with `cameraRate: 1` so the camera runs on output time.
// Pure; Node and the browser.
//
//   rateKeys(keys, from = 1) → the stage's keys (sorted, clamped to 0..8, [0, from] first unless a key is at 0)
//   rateAt(keys, T) · worldAt(keys, T) · outputAt(keys, W)
//                       the rate at T; W(T) = ∫0..T rate, exactly (a smoothstep's integral is u³ − u⁴/2); the
//                       first T with W(T) ≥ W
//   anchorKeys(rel, anchorW, from = 1) → { keys, anchorT }
//                       keys written relative to an event's output time, made absolute: anchorT solves
//                       W(anchorT) = anchorW (the event keeps its world time; the warp moves its output time)
//   anchorKeysStage(rel, anchorW) → { keys, anchorT }
//                       the same, solved on the stage's clock (below): anchorT is the stage's frame on which the world
//                       reaches anchorW, so keys relative to the anchor are relative to the moment the stage shows it
//                       (as a builder's setRate from its own event is: the finale's `after` keys from the crossing)
//   stageWorldAt(keys, realT, step) · stageTime(keys, W, step) · stageFrame(keys, W, { fps, phase })
//                       the stage's clock as the recorder drives it (slidev-addon-stage rc.10): the world stands at
//                       0 until the page has loaded, then steps once for each frame of the take, by exactly 1/fps,
//                       adding step × rate(at the step's own time) (space.js: realT += rd, then the rate at realT: a
//                       right-hand sum); output frame i shows the world after i steps (index.json's world0, the world
//                       on frame 0, is 0), plus the slide's `lead` (0 for a slide the page's load opened). → the world at a real time; the real
//                       time of the step on which the world reaches W; the first output frame that shows W reached
//                       (the recorder's event log counts frames the same way). The right-hand sum lags the integral
//                       where the rate falls: at 1/12, from rate 1, about 0.11 s of output at 50 fps (the finale
//                       study's unexplained 0.09-0.11 s, §1.4, which the 16 ms rAFs of rc.9 gave too)
//   stalls(keys, length, { min, window, holds }) → [{ from, to, minRate, held }]
//                       spans of at least `window` s where the world runs slower than `min` world s an output s;
//                       `held` when a stated hold covers the span
//   warpPng(keys, { length, events, stalls, w, h }) → a PNG: W(T) above, the rate below, the events marked

import { encodePng } from '../png.mjs'

export const MAX_RATE = 8
// s: the stage's step under the recorder: one a frame of the take (rc.10; rc.9 stepped on Playwright's 16 ms rAFs)
export const stepOf = (fps = 50) => 1 / fps
// s: how far the world has run before the take's first frame is stepped. 0 under rc.10's recorder for a slide the page's
// load opens (it writes `lead` into index.json, which the render reads and reports); rc.9's squared its clock to 100 ms
// after the load and the world ran 0.04 s first
export const RECORDER_LEAD = 0

const clampRate = (r) => Math.min(MAX_RATE, Math.max(0, Number.isFinite(Number(r)) ? Number(r) : 1))
const smooth = (u) => { const x = Math.min(1, Math.max(0, u)); return x * x * (3 - 2 * x) }
// ∫0..u smoothstep
const smoothInt = (u) => { const x = Math.min(1, Math.max(0, u)); return x * x * x - (x * x * x * x) / 2 }

export function rateKeys(keys, from = 1) {
  const out = (keys || [])
    .filter((k) => Array.isArray(k) && k.length >= 2 && Number.isFinite(Number(k[0])))
    .map((k) => [Math.max(0, Number(k[0])), clampRate(k[1])])
    .sort((a, b) => a[0] - b[0])
  if (!out.length) return [[0, clampRate(from)]]
  if (out[0][0] > 0) out.unshift([0, clampRate(from)])
  return out
}

export function rateAt(keys, t) {
  if (!keys.length) return 1
  if (t <= keys[0][0]) return keys[0][1]
  for (let i = 1; i < keys.length; i++) {
    const [t1, r1] = keys[i]
    if (t < t1) { const [t0, r0] = keys[i - 1]; return r0 + (r1 - r0) * smooth((t - t0) / Math.max(1e-6, t1 - t0)) }
  }
  return keys[keys.length - 1][1]
}

export function worldAt(keys, T) {
  if (!(T > 0)) return 0
  let w = 0, prev = 0
  // before the first key, its rate
  const first = keys[0]
  if (T <= first[0]) return T * first[1]
  w += first[0] * first[1]; prev = first[0]
  for (let i = 1; i < keys.length; i++) {
    const [t0, r0] = keys[i - 1], [t1, r1] = keys[i]
    const d = Math.max(1e-6, t1 - t0)
    if (T < t1) return w + (T - t0) * r0 + (r1 - r0) * d * smoothInt((T - t0) / d)
    w += (t1 - t0) * r0 + (r1 - r0) * (t1 - t0) * smoothInt(1)
    prev = t1
  }
  return w + (T - prev) * keys[keys.length - 1][1]
}

// the first T with worldAt(T) ≥ W: W(T) is non-decreasing, so bisection; past the last key the rate holds
export function outputAt(keys, W) {
  if (!(W > 0)) return 0
  let hi = 1
  const last = keys[keys.length - 1]
  while (worldAt(keys, hi) < W) {
    hi *= 2
    if (hi > 1e7) throw new Error(`the warp never reaches world ${W} s (its last rate is ${last[1]})`)
  }
  let lo = 0
  for (let i = 0; i < 200 && hi - lo > 1e-12; i++) { const m = (lo + hi) / 2; if (worldAt(keys, m) >= W) hi = m; else lo = m }
  return hi
}

// keys relative to an anchor's output time → absolute, with anchorT such that W(anchorT) = anchorW
export function anchorKeys(rel, anchorW, from = 1) {
  const at = (Ta) => rateKeys(rel.map(([t, r]) => [Ta + Number(t), r]), from)
  const f = (Ta) => worldAt(at(Ta), Ta) - anchorW
  const earliest = Math.max(0, -Math.min(...rel.map(([t]) => Number(t))))
  if (f(earliest) > 1e-12) throw new Error(`the warp's keys start ${earliest.toFixed(3)} s before the anchor, and by then the world is already past ${anchorW} s: move the keys or the anchor`)
  let lo = earliest, hi = Math.max(earliest + 1, anchorW * 2 + 1)
  while (f(hi) < 0) { hi *= 2; if (hi > 1e7) throw new Error(`the warp's anchor at world ${anchorW} s is never reached`) }
  for (let i = 0; i < 200 && hi - lo > 1e-12; i++) { const m = (lo + hi) / 2; if (f(m) >= 0) hi = m; else lo = m }
  return { keys: at(hi), anchorT: hi }
}

// ---- the stage's clock under the recorder ------------------------------------------------------------

export function stageWorldAt(keys, realT, raf = stepOf()) {
  const n = Math.floor(realT / raf + 1e-9)
  let w = 0
  for (let k = 1; k <= n; k++) w += raf * rateAt(keys, k * raf)
  return w
}

// the real time (s from the slide's opening) of the stage's step on which the world reaches W
export function stageTime(keys, W, raf = stepOf()) {
  if (!(W > 0)) return 0
  let w = 0, k = 0
  while (w < W - 1e-12) {
    k++
    w += raf * rateAt(keys, k * raf)
    if (k > 1e8) throw new Error(`the world never reaches ${W} s`)
  }
  return k * raf
}

// the first output frame i that has the world at W or past it: frame i shows the world after i steps (index.json's
// world0 is 0: the first frame is the world as the page's load left it), phase s ahead (the lead)
export const frameOfTime = (t, fps = 50, phase = 0) => Math.max(0, Math.ceil((t - phase) * fps - 1e-9))
export function stageFrame(keys, W, { fps = 50, raf = stepOf(fps), phase = 0 } = {}) {
  if (!(W > 0)) return 0
  return frameOfTime(stageTime(keys, W, raf), fps, phase)
}

// keys relative to the anchor's moment on the stage's clock: the rAF time Ta nearest to the stage, with the keys laid
// from Ta, reaching anchorW on that frame (h(Ta) = stageTime(keys(Ta), anchorW) − Ta goes from positive, the anchor
// too early for the world to get there, to ≤ 0: found by bisection, then the rAF on the grid round it with the least
// |h|). At a slow rate the moment is ill-conditioned: one rAF of shift moves the world by 16 ms × the rate before
// it, which at 1/12 moves the event by up to about 0.1 s; the event's own moment (stageTime) is what binds the
// camera and the sound, not Ta
export function anchorKeysStage(rel, anchorW, from = 1, raf = stepOf()) {
  const at = (Ta) => rateKeys(rel.map(([t, r]) => [Ta + Number(t), r]), from)
  const h = (Ta) => stageTime(at(Ta), anchorW, raf) - Ta
  const { anchorT: exact } = anchorKeys(rel, anchorW, from)
  const earliest = Math.max(0, -Math.min(...rel.map(([t]) => Number(t))))
  let lo = Math.max(earliest, exact - 1), hi = exact + 1
  while (h(lo) <= 0 && lo > earliest) lo = Math.max(earliest, lo - 1)
  while (h(hi) > 0) { hi += 1; if (hi > exact + 1e4) throw new Error(`the warp's anchor at world ${anchorW} s is not reached on the stage's clock`) }
  for (let i = 0; i < 80 && hi - lo > 1e-9; i++) { const m = (lo + hi) / 2; if (h(m) <= 0) hi = m; else lo = m }
  const k0 = Math.ceil(hi / raf - 1e-9)
  let best = k0
  for (let k = Math.max(0, k0 - 8); k <= k0 + 8; k++) if (Math.abs(h(k * raf)) < Math.abs(h(best * raf)) - 1e-12) best = k
  return { keys: at(best * raf), anchorT: best * raf }
}

// ---- the stall check ----------------------------------------------------------------------------------

export function stalls(keys, length, { min = 0.1, window = 0.5, holds = [], step = 0.01 } = {}) {
  const out = []
  let start = null, low = Infinity
  const close = (end) => {
    if (start != null && end - start >= window - 1e-9) {
      const held = holds.some(([a, b]) => a <= start + 1e-6 && b >= end - 1e-6)
      out.push({ from: +start.toFixed(3), to: +end.toFixed(3), minRate: +low.toFixed(5), held })
    }
    start = null; low = Infinity
  }
  for (let t = 0; t <= length + 1e-9; t += step) {
    const r = rateAt(keys, t)
    if (r < min) { if (start == null) start = t; low = Math.min(low, r) } else close(t)
  }
  close(length)
  return out
}

// ---- the plot ------------------------------------------------------------------------------------------

// a 3×5 font: each glyph five rows of three bits
const GLYPHS = {
  0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001',
  5: '111100111001111', 6: '111100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001111',
  a: '010101111101101', b: '110101110101110', c: '011100100100011', d: '110101101101110', e: '111100110100111',
  f: '111100110100100', g: '011100101101011', h: '101101111101101', i: '111010010010111', j: '001001001101010',
  k: '101101110101101', l: '100100100100111', m: '101111111101101', n: '110101101101101', o: '010101101101010',
  p: '110101110100100', q: '010101101110011', r: '110101110101101', s: '011100010001110', t: '111010010010010',
  u: '101101101101111', v: '101101101101010', w: '101101111111101', x: '101101010101101', y: '101101010010010',
  z: '111001010100111', '.': '000000000000010', '-': '000000111000000', '+': '000010111010000', ':': '000010000010000',
  '/': '001001010100100', '=': '000111000111000', '(': '010100100100010', ')': '010001001001010', ' ': '000000000000000',
  '_': '000000000000111',
}

function canvas(w, h, bg = [8, 10, 16]) {
  const px = new Uint8Array(w * h * 4)
  for (let i = 0; i < w * h; i++) { px[i * 4] = bg[0]; px[i * 4 + 1] = bg[1]; px[i * 4 + 2] = bg[2]; px[i * 4 + 3] = 255 }
  const set = (x, y, c, a = 1) => {
    x = Math.round(x); y = Math.round(y)
    if (x < 0 || y < 0 || x >= w || y >= h) return
    const i = (y * w + x) * 4
    for (let k = 0; k < 3; k++) px[i + k] = Math.round(px[i + k] * (1 - a) + c[k] * a)
  }
  const line = (x0, y0, x1, y1, c, a = 1) => {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))))
    for (let i = 0; i <= n; i++) set(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, c, a)
  }
  const text = (x, y, s, c, scale = 2) => {
    let cx = x
    for (const ch of String(s).toLowerCase()) {
      const g = GLYPHS[ch] ?? GLYPHS[' ']
      for (let r = 0; r < 5; r++) for (let q = 0; q < 3; q++) if (g[r * 3 + q] === '1') for (let a = 0; a < scale; a++) for (let b = 0; b < scale; b++) set(cx + q * scale + a, y + r * scale + b, c)
      cx += 4 * scale
    }
  }
  const rect = (x0, y0, x1, y1, c, a) => { for (let y = Math.round(y0); y < y1; y++) for (let x = Math.round(x0); x < x1; x++) set(x, y, c, a) }
  return { px, set, line, text, rect }
}

export function warpPng(keys, { length, events = [], stalls: st = [], w = 960, h = 540 } = {}) {
  const c = canvas(w, h)
  const L = 48, R = w - 16, top = 28, mid = Math.round(h * 0.62), bot = h - 30
  const Wmax = Math.max(worldAt(keys, length), 1e-6), rmax = Math.max(1, ...keys.map((k) => k[1]))
  const X = (T) => L + (R - L) * T / length
  const Yw = (W) => mid - 8 - (mid - 8 - top) * W / Wmax
  const Yr = (r) => bot - (bot - mid - 8) * r / rmax
  const grey = [70, 78, 96], white = [230, 236, 248], blue = [120, 170, 255], orange = [255, 170, 90], red = [255, 80, 80], green = [120, 220, 150]
  for (const s of st) c.rect(X(s.from), top, X(s.to), bot, s.held ? green : red, 0.18)
  c.line(L, mid - 8, R, mid - 8, grey); c.line(L, top, L, mid - 8, grey)
  c.line(L, bot, R, bot, grey); c.line(L, mid + 8, L, bot, grey)
  // W = T, for reference (rate 1 throughout)
  c.line(X(0), Yw(0), X(Math.min(length, Wmax)), Yw(Math.min(length, Wmax)), grey, 0.6)
  for (let s = 0; s <= length; s += length > 30 ? 5 : 1) { c.line(X(s), bot, X(s), bot + 4, grey); if (s % (length > 30 ? 10 : 2) === 0) c.text(X(s) - 4, bot + 8, String(s), grey) }
  let pw = null, pr = null
  for (let x = L; x <= R; x++) {
    const T = (x - L) / (R - L) * length
    const yw = Yw(worldAt(keys, T)), yr = Yr(rateAt(keys, T))
    if (pw != null) { c.line(x - 1, pw, x, yw, blue); c.line(x - 1, pr, x, yr, orange) }
    pw = yw; pr = yr
  }
  events.forEach((e, i) => {
    if (!(e.t >= 0 && e.t <= length)) return
    for (let y = top; y < bot; y += 4) c.set(X(e.t), y, white)
    c.text(X(e.t) + 3, top + 2 + (i % 6) * 12, `${e.name} ${e.t.toFixed(2)}`, white)
  })
  c.text(4, 6, `world s (max ${Wmax.toFixed(2)}) against output s, length ${length}`, blue)
  c.text(4, mid + 12 - 16, `rate (max ${rmax})`, orange)
  return encodePng(w, h, c.px)
}
