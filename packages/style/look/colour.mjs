// Colour arithmetic of the looks: hex ↔ numbers, mixes, WCAG contrast, OKLab distance.
export const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
export const hex = (c) => '#' + c.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('')
/** share `t` of b over a */
export const mix = (a, b, t) => { const [x, y] = [rgb(a), rgb(b)]; return hex(x.map((v, i) => Math.round(v + (y[i] - v) * t))) }
export const rgba = (s) => s.match(/[\d.]+/g).map(Number)
/** an rgba() colour as the solid colour it shows on `bg`; a hex as it is */
export const solid = (c, bg) => { if (c[0] === '#') return c; const [r, g, b, a] = rgba(c), x = rgb(bg); return hex([r, g, b].map((v, i) => Math.round(a * v + (1 - a) * x[i]))) }
const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const lum = (h) => rgb(h).map((v) => lin(v / 255)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0)
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
// colour vision without red or green cones: Machado, Oliveira and Fernandes 2009, severity 1, on linear sRGB
const VISION = {
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
}
export const oklab = (h, vision) => {
  const own = rgb(h).map((v) => lin(v / 255))
  const [r, g, b] = vision ? VISION[vision].map((m) => Math.max(0, Math.min(1, m[0] * own[0] + m[1] * own[1] + m[2] * own[2]))) : own
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]
}
/** 100 × the OKLab distance of two colours, the smallest for normal, protan and deutan readers (mpl/palette_check.py). */
export const distance = (a, b) => Math.min(...[undefined, 'protan', 'deutan'].map((v) => { const [x, y] = [oklab(a, v), oklab(b, v)]; return 100 * Math.hypot(...x.map((c, i) => c - y[i])) }))
export const hueOf = (h) => { const [, a, b] = oklab(h); return { chroma: Math.hypot(a, b), hue: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 } }
