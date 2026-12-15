// A deck's object over a visual's defaults (visual.json `object`): the deck's fields win; a field that is
// an object on both sides (lis-module's `parts`, lhcb-shaded's `person`) is merged a level down, so a deck
// that sets `parts: { scifi: {…} }` keeps the other parts' defaults. Arrays and values are replaced.
const plain = (x) => x && typeof x === 'object' && !Array.isArray(x)
export function withDefaults(defaults, o = {}) {
  const out = { ...defaults }
  for (const [k, v] of Object.entries(o)) out[k] = plain(v) && plain(defaults[k]) ? { ...defaults[k], ...v } : v
  return out
}

// A field a builder reads every frame, made safe once at build: where the default is a number, a finite number;
// where it is an array, an array as long as the default's, element by element; where it is a plain object, each of
// the default's keys so (the value's other keys kept). Anything else (null, a string, a short array, NaN) takes the
// default in its place, so a slip in a deck cannot throw in `update` and stop the world.
//   sane([3], [-6, -4]) → [3, -4]    sane(null, 26) → 26    sane({ pos: null }, { pos: [0, 0, 0], lean: 0 }) → { pos: [0, 0, 0], lean: 0 }
export function sane(value, fallback) {
  if (typeof fallback === 'number') return typeof value === 'number' && Number.isFinite(value) ? value : fallback
  if (Array.isArray(fallback)) { const a = Array.isArray(value) ? value : []; return fallback.map((d, i) => sane(a[i], d)) }
  if (plain(fallback)) {
    const v = plain(value) ? value : {}, out = { ...v }
    for (const k of Object.keys(fallback)) out[k] = sane(v[k], fallback[k])
    return out
  }
  return value ?? fallback
}
