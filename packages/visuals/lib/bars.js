// A music file's downbeats, for cues set on the audio clock through the stage's music.accent (<ClipCue>, <BeatCue>).
// From MasterTalk's setup/bars.js (talks/2026_00_00_MasterTalk, B3, 4 Dec 2026). What changed: the URL's base and the
// fetch can be given (node tests), a file that fails to load gives an empty grid with no bar length (the talk's
// fallback was its own track's, 3.0005 s), and barOf() works a bar out from the downbeats when the file has none.
//
// A bars file (JSON, written by the talk's music scripts): `downbeats` [s] in the file's own seconds, `heard`
// [[from, to], …] the stretches where the music marks its downbeats so a listener hears them, `bar` s.
//
//   loadBars(url, { base, fetch }?)   → Promise<{ downbeats, heard, bar }>, one fetch a URL
//   heard(g, d)                        → whether downbeat d lies in a heard stretch
//   nextDownbeat(g, now, { lead, maxWait }) → [seconds, index] or null: the first downbeat at least `lead` s after
//                                        `now` that is heard; when that is more than `maxWait` s away (or there is
//                                        none), the grid's first one after now + lead
//   barOf(g, fallback = 2)             → the bar in seconds: `bar`, else the median step of the downbeats, else fallback
const cache = new Map()
const EMPTY = () => ({ downbeats: [], heard: [], bar: null })

export function loadBars(url, { base = import.meta.env?.BASE_URL || '/', fetch: get = globalThis.fetch } = {}) {
  const key = `${base}|${url}`
  if (!cache.has(key)) {
    const full = /^[a-z]+:\/\//i.test(url) ? url : base + String(url).replace(/^\//, '')
    cache.set(key, Promise.resolve()
      .then(() => get(full))
      .then((r) => (r && r.ok === false ? EMPTY() : r.json()))
      .then((g) => ({ downbeats: Array.isArray(g?.downbeats) ? g.downbeats : [], heard: Array.isArray(g?.heard) ? g.heard : [], bar: Number.isFinite(g?.bar) ? g.bar : null }))
      .catch(() => EMPTY()))
  }
  return cache.get(key)
}

export const heard = (g, d) => (g?.heard || []).some(([a, b]) => d >= a && d <= b)

export function nextDownbeat(g, now, { lead = 0.3, maxWait = 6.6 } = {}) {
  const after = (g?.downbeats || []).map((d, i) => [d, i]).filter(([d]) => d >= now + lead)
  let pick = after.find(([d]) => heard(g, d))
  if (!pick || pick[0] - now > maxWait) pick = after[0]
  return pick || null
}

export function barOf(g, fallback = 2) {
  if (Number.isFinite(g?.bar) && g.bar > 0) return g.bar
  const d = g?.downbeats || []
  const steps = d.slice(1).map((x, i) => x - d[i]).filter((s) => s > 0).sort((a, b) => a - b)
  return steps.length ? steps[Math.floor(steps.length / 2)] : fallback
}
