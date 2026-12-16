// A colour as the engine stores it: '#rrggbb' or '#rgb' (sRGB) → [r, g, b] in linear light, the same numbers
// three.js's `new Color(hex)` gives with its colour management on (three 0.185: setHex / setRGB, then
// SRGBToLinear), so a grain set made in Node matches the one a hand-written builder made with three.
const lin = (c) => (c < 0.04045) ? c * 0.0773993808 : Math.pow(c * 0.9478672986 + 0.0521327014, 2.4)

export const HEX = /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/

export function rgb(hex) {
  const m = HEX.exec(String(hex))
  if (!m) throw new Error(`colour '${hex}' is not #rrggbb or #rgb`)
  const s = m[1]
  if (s.length === 3) return [0, 1, 2].map((i) => lin(parseInt(s.charAt(i), 16) / 15))
  const h = parseInt(s, 16)
  return [lin((h >> 16 & 255) / 255), lin((h >> 8 & 255) / 255), lin((h & 255) / 255)]
}
