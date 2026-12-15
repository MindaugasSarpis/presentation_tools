// pentaquark: where the five quarks stand and move, and how the particle gathers out of its cloud. No imports but
// lib/defaults.js's: the builder draws from it, and a test can hold a camera preset to account (no quark out of the
// frame or in the title's part of it) without a browser.
import { sane } from '../lib/defaults.js'

// u, u, d (a triangle a little to the left and back) and c, c̄ (a pair to the right and front), in units of `spread`
export const NODES = [[-0.55, 0.75, -0.35], [-0.95, -0.45, 0.15], [-0.1, -0.35, -0.75], [0.65, 0.3, 0.55], [0.95, -0.55, -0.05]]
// the seven gluons, each from the quark that lights first: the triangle, the pair, and three across
export const PAIRS = [[0, 1], [1, 2], [0, 2], [3, 4], [0, 3], [2, 4], [1, 4]]
const TRI = [0, 1, 2], PAIR = [3, 4]

const norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l) }
const AX_T = norm([0.3, 1, 0.2]), AX_P = norm([-0.2, 0.4, 1])
// Rodrigues: v about the unit axis ax through c by a
function turn(v, c, ax, a) {
  const d = [v[0] - c[0], v[1] - c[1], v[2] - c[2]], co = Math.cos(a), si = Math.sin(a)
  const dot = d[0] * ax[0] + d[1] * ax[1] + d[2] * ax[2]
  const cr = [ax[1] * d[2] - ax[2] * d[1], ax[2] * d[0] - ax[0] * d[2], ax[0] * d[1] - ax[1] * d[0]]
  return [0, 1, 2].map((k) => c[k] + d[k] * co + cr[k] * si + ax[k] * dot * (1 - co))
}
const mean = (pts, ids) => ids.reduce((m, i) => m.map((x, k) => x + pts[i][k] / ids.length), [0, 0, 0])

// the five colours (u red, u green, d blue, c red, c̄ anti-red) and the key light, where the deck does not say
export const COLOURS = ['#ff8378', '#72e09c', '#7fa6ff', '#ff9d6b', '#6fe6f0']
export const KEY = [-0.5, 0.62, 0.6]
// a deck's object made whole once at build, so nothing read in a frame can throw: every number of the defaults
// (visual.json `object`) a finite number, `delay` too; `key` three numbers; `colors` five colours (a short list
// is filled from COLOURS: three's uniform upload throws on a missing entry, every frame)
export function fields(o = {}, defaults = {}) {
  const out = { ...o }
  for (const [k, d] of Object.entries(defaults)) if (typeof d === 'number') out[k] = sane(o[k], d)
  out.delay = sane(o.delay, 0)
  out.key = sane(o.key, KEY)
  const c = Array.isArray(o.colors) ? o.colors : []
  out.colors = COLOURS.map((d, i) => (typeof c[i] === 'string' && c[i]) || (typeof c[i] === 'number' && Number.isFinite(c[i]) ? c[i] : d))
  return out
}

// the form's fixed numbers from a deck's object: → { S, base, radii, mid, skin, reach }
// `reach`: no part of a quark is ever further than this from `mid` (the orbits' drift included)
export function shape(o = {}) {
  const S = o.spread ?? 2.9, R = o.radius ?? 1.05, H = R * (o.heavy ?? 1.25), orbit = o.orbit ?? 1
  const base = NODES.map((v) => v.map((x) => x * S))
  const radii = [R, R, R, H, H]
  const mid = mean(base, [0, 1, 2, 3, 4])
  const far = Math.max(...base.map((v, i) => Math.hypot(v[0] - mid[0], v[1] - mid[1], v[2] - mid[2]) + radii[i]))
  return { S, base, radii, mid, orbit, skin: far * 1.12, reach: far + orbit * 0.19 * S }
}

// the quarks inside the particle at world time t: the u u d triangle turns about its middle (about a tilted
// axis), the c c̄ pair circles its own middle the other way and a little faster, each ball drifts on a small loop
// (1.0.0's motion, unchanged). → five [x, y, z] in the form's own frame
export function quarksAt(t, sh) {
  const { S, base, orbit } = sh
  if (!orbit) return base.map((v) => v.slice())
  const cT = mean(base, TRI), cP = mean(base, PAIR), out = []
  for (const i of TRI) {
    const v = turn(base[i], cT, AX_T, orbit * 0.32 * t)
    out[i] = [v[0] + orbit * 0.12 * S * Math.sin(t * 0.9 + i * 2.1), v[1] + orbit * 0.1 * S * Math.cos(t * 0.75 + i), v[2] + orbit * 0.1 * S * Math.sin(t * 0.6 + i * 1.7)]
  }
  for (const i of PAIR) {
    const v = turn(base[i], cP, AX_P, -orbit * 0.55 * t)
    out[i] = [v[0] + orbit * 0.08 * S * Math.sin(t * 1.1 + i), v[1] + orbit * 0.08 * S * Math.cos(t * 0.95 + i * 1.3), v[2]]
  }
  return out
}

// the whole form's turn and tumble at t: Euler angles (x, y, z; three's default order XYZ) about `mid`
export function tumbleAt(t, o = {}) {
  const spin = o.spin ?? 0.16, tumble = o.tumble ?? 0.35
  return [tumble * Math.sin(t * 0.11), t * spin, 0.5 * tumble * Math.sin(t * 0.07 + 1.3)]
}

// ---- the gathering ------------------------------------------------------------------------------------------
// One movement, in seconds since it began (at `dur` 7.6, the default; another `dur` scales every time):
//   0     the cloud stands, wide, turning slowly (it fades up in a third of a second)
//   0.9   it falls inward on spirals; five knots of it condense, far apart, one after another (0.45 s between)
//   3.0…  each knot lights as it closes: it takes its colour, its core flashes (u, u, d, then c, c̄)
//   3.4…  between two lit quarks a gluon condenses out of the cloud, from the first lit to the second, slack
//   2.8 → 6.2  the strings draw the five together, winding in to their places; the curls tighten (taut by 6.4)
//   5.0 → 7.4  what is left of the cloud, its rim, closes into the skin, from one pole round to the other
//   5.8   the sea begins on the strings
//   7.3   the bound particle: one pulse over the skin
export const GATHER = { dur: 7.6, first: 0.9, between: 0.45, condense: 2.6, light: 0.8, gluon: 1.3, draw: [2.8, 6.2], wide: 1.6, wind: 1.4, taut: [3.8, 6.4], skin: [5.0, 7.4], sea: [5.8, 7.0], bind: 7.3 }

const clamp01 = (x) => Math.min(1, Math.max(0, x))
const ease = (x) => { x = clamp01(x); return x * x * x * (x * (x * 6 - 15) + 10) }
const span = (x, [a, b]) => clamp01((x - a) / (b - a))

// the state of the gathering s seconds in (already divided by the deck's dur / 7.2): everything the shader needs
// → { cloud, q[5], flash[5], g[7], taut, sea, skin, bind, wide, wind, done }
export function gatherAt(s) {
  const G = GATHER
  const lit = (i) => G.first + G.between * i + G.condense * G.light   // when quark i lights
  const q = [0, 1, 2, 3, 4].map((i) => clamp01((s - G.first - G.between * i) / G.condense))
  // a flash at lighting: up in 0.12 s, down over about 0.7 s
  const flash = [0, 1, 2, 3, 4].map((i) => { const d = s - lit(i); return d < 0 ? Math.exp(-((d / 0.12) ** 2)) : Math.exp(-d / 0.35) })
  const g = PAIRS.map(([a, b]) => clamp01((s - Math.max(lit(a), lit(b)) + 0.1) / G.gluon))
  const drawn = ease(span(s, G.draw))
  const bd = s - G.bind
  return {
    cloud: clamp01(s / 0.3),
    q, flash, g,
    taut: ease(span(s, G.taut)),
    sea: span(s, G.sea),
    skin: span(s, G.skin),
    bind: bd < 0 ? Math.exp(-((bd / 0.18) ** 2)) : Math.exp(-bd / 0.6),
    wide: 1 + G.wide * (1 - drawn),                      // how far apart the knots stand, times their bound places
    wind: G.wind * (1 - ease(span(s, [G.first + 0.5, G.draw[1]]))),   // and how far round the middle they have still to come (rad)
    done: s >= G.dur,
  }
}
export const BOUND = { cloud: 1, q: [1, 1, 1, 1, 1], flash: [0, 0, 0, 0, 0], g: [1, 1, 1, 1, 1, 1, 1], taut: 1, sea: 1, skin: 1, bind: 0, wide: 1, wind: 0, done: true }

// the quarks' places while gathering: their bound places, pushed out from the middle by `wide` and turned back
// round the vertical through it by `wind`
export function gatheredQuarks(pts, sh, st) {
  if (st.wide === 1 && st.wind === 0) return pts
  const c = Math.cos(st.wind), s = Math.sin(st.wind), m = sh.mid
  return pts.map((v) => {
    const d = [(v[0] - m[0]) * st.wide, (v[1] - m[1]) * st.wide, (v[2] - m[2]) * st.wide]
    return [m[0] + c * d[0] + s * d[2], m[1] + d[1], m[2] - s * d[0] + c * d[2]]
  })
}
