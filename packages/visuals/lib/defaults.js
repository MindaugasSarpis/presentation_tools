// A deck's object over a visual's defaults (visual.json `object`): the deck's fields win; a field that is
// an object on both sides (lis-module's `parts`, lhcb-shaded's `person`) is merged a level down, so a deck
// that sets `parts: { scifi: {…} }` keeps the other parts' defaults. Arrays and values are replaced.
const plain = (x) => x && typeof x === 'object' && !Array.isArray(x)
export function withDefaults(defaults, o = {}) {
  const out = { ...defaults }
  for (const [k, v] of Object.entries(o)) out[k] = plain(v) && plain(defaults[k]) ? { ...defaults[k], ...v } : v
  return out
}
