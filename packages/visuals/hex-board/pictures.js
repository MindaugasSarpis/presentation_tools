// hex-board's pictures that are not photographs: the library's test pictures, the tile of a person without a
// photo, and the names' atlas.
//
// The test pictures are made here, pixel by pixel, from integer arithmetic and one seeded generator, so the
// same bytes come out on every machine (test/hex-board.test.mjs pins their sha256). The library holds no face:
// its preview, its goldens and the fidelity check (check/fidelity.mjs) draw these. A deck names one as a
// tile's `photo` or a panel's `src`:
//
//   test:chart     720 × 720   24 colour patches (the ColorChecker's published sRGB values, skin tones first), a
//                              grey ramp, a hue sweep, and fine detail: line pairs of 2, 3, 4 and 6 px, a 1 px
//                              and a 2 px checker, a zone plate
//   test:portrait  720 × 720   a head-and-shoulders figure of flat shapes (no face), its eye line at 38 % of the
//                              height as the talks' portraits are cut, fine strokes, a tick every tenth on each edge
//   test:wide      1440 × 1080 the chart's parts laid out 4:3 with a detail field, a tick every tenth
//   test:wide2     1440 × 1080 soft gradients, discs and seeded fine grain: the kind of picture a photograph is
//
// testPicture(name) → { width, height, data: Uint8ClampedArray (RGBA) }. Pure: node can call it.

const CHECKER = [
  [115, 82, 68], [194, 150, 130], [98, 122, 157], [87, 108, 67], [133, 128, 177], [103, 189, 170],
  [214, 126, 44], [80, 91, 166], [193, 90, 99], [94, 60, 108], [157, 188, 64], [224, 163, 46],
  [56, 61, 150], [70, 148, 73], [175, 54, 60], [231, 199, 31], [187, 86, 149], [8, 133, 161],
  [243, 243, 242], [200, 200, 200], [160, 160, 160], [122, 122, 121], [85, 85, 85], [52, 52, 52],
]

function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
// a triangle wave of period p over the integers, 0 … 255
const tri = (x, p) => { const m = ((x % p) + p) % p; const h = p / 2; return Math.round(255 * (m < h ? m / h : (p - m) / h)) }
// hue 0 … 1535 → rgb, in integers
function hue(hh) {
  const s = Math.floor(hh / 256) % 6, f = hh % 256
  return [[255, f, 0], [255 - f, 255, 0], [0, 255, f], [0, 255 - f, 255], [f, 0, 255], [255, 0, 255 - f]][s]
}

function canvasOf(w, h) {
  const data = new Uint8ClampedArray(w * h * 4)
  const put = (x, y, c) => { if (x < 0 || y < 0 || x >= w || y >= h) return; const i = (y * w + x) * 4; data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = 255 }
  const rect = (x0, y0, x1, y1, fn) => { for (let y = Math.max(0, y0); y < Math.min(h, y1); y++) for (let x = Math.max(0, x0); x < Math.min(w, x1); x++) put(x, y, typeof fn === 'function' ? fn(x, y) : fn) }
  return { data, put, rect }
}

// a tick every tenth along each edge, the half marked longer
function ticks(c, w, h) {
  for (let k = 1; k < 10; k++) {
    const len = k === 5 ? 28 : 14, x = Math.round(w * k / 10), y = Math.round(h * k / 10), col = [255, 255, 255]
    c.rect(x - 1, 0, x + 1, len, col); c.rect(x - 1, h - len, x + 1, h, col)
    c.rect(0, y - 1, len, y + 1, col); c.rect(w - len, y - 1, w, y + 1, col)
  }
}

// the fine detail: line pairs, checkers and a zone plate into [x0, x1) × [y0, y1)
function detail(c, x0, y0, x1, y1) {
  const w = x1 - x0, h = y1 - y0, cols = 8, cw = Math.floor(w / cols)
  const bw = (v) => [v, v, v]
  const periods = [2, 3, 4, 6]
  for (let k = 0; k < 4; k++) c.rect(x0 + k * cw, y0, x0 + (k + 1) * cw, y0 + (h >> 1), (x) => bw((x - x0) % periods[k] < periods[k] / 2 ? 235 : 20))
  for (let k = 0; k < 4; k++) c.rect(x0 + k * cw, y0 + (h >> 1), x0 + (k + 1) * cw, y1, (x, y) => bw((y - y0) % periods[k] < periods[k] / 2 ? 235 : 20))
  c.rect(x0 + 4 * cw, y0, x0 + 5 * cw, y1, (x, y) => bw((x + y) & 1 ? 235 : 20))
  c.rect(x0 + 5 * cw, y0, x0 + 6 * cw, y1, (x, y) => bw(((x >> 1) + (y >> 1)) & 1 ? 235 : 20))
  // a zone plate: rings that get finer outward (the phase is the squared radius), in colour by halves
  const zx = x0 + 7 * cw, zy = y0 + (h >> 1)
  c.rect(x0 + 6 * cw, y0, x1, y1, (x, y) => { const d2 = (x - zx) * (x - zx) + (y - zy) * (y - zy); const v = tri(d2, 640); return x < zx ? [v, v, v] : [v, 255 - v, 128] })
}

function chart() {
  const w = 720, h = 720, c = canvasOf(w, h)
  c.rect(0, 0, w, h, [40, 40, 40])
  // 4 rows of 6 patches, a 6 px ground between them
  for (let k = 0; k < 24; k++) { const cx = k % 6, cy = Math.floor(k / 6); c.rect(cx * 120 + 6, cy * 90 + 6, cx * 120 + 114, cy * 90 + 84, CHECKER[k]) }
  c.rect(0, 360, w, 432, (x) => { const v = Math.round(x * 255 / (w - 1)); return [v, v, v] })
  c.rect(0, 432, w, 504, (x) => hue(Math.round(x * 1535 / (w - 1))))
  detail(c, 0, 504, w, h)
  return { width: w, height: h, data: c.data }
}

function portrait() {
  const w = 720, h = 720, c = canvasOf(w, h)
  // a ground that runs from a cool grey to a warmer one
  c.rect(0, 0, w, h, (x, y) => [70 + Math.round(40 * y / h), 86 + Math.round(30 * y / h), 108 + Math.round(10 * x / w)])
  // shoulders: a trapezoid; a neck; a head: an oval, its middle at (50 %, 42 %)
  c.rect(0, 0, w, h, (x, y) => {
    const u = x / w - 0.5, v = y / h
    if (v > 0.74 && Math.abs(u) < 0.2 + (v - 0.74) * 0.9) return [58, 74, 120]
    if (v > 0.62 && v <= 0.76 && Math.abs(u) < 0.07) return [176, 134, 116]
    const e = (u / 0.19) * (u / 0.19) + ((v - 0.42) / 0.25) * ((v - 0.42) / 0.25)
    if (e < 1) {
      if (v < 0.27 + 0.06 * Math.abs(u) / 0.19) return (x + 2 * y) % 5 < 2 ? [60, 44, 34] : [92, 68, 50]   // hair: fine strokes
      return [194, 150, 130]
    }
    return [70 + Math.round(40 * y / h), 86 + Math.round(30 * y / h), 108 + Math.round(10 * x / w)]
  })
  // the eye line at 38 %: a thin bar across the head and a mark on each edge
  c.rect(Math.round(w * 0.36), Math.round(h * 0.38) - 1, Math.round(w * 0.64), Math.round(h * 0.38) + 1, [40, 30, 26])
  c.rect(0, Math.round(h * 0.38) - 2, 40, Math.round(h * 0.38) + 2, [255, 220, 60]); c.rect(w - 40, Math.round(h * 0.38) - 2, w, Math.round(h * 0.38) + 2, [255, 220, 60])
  ticks(c, w, h)
  return { width: w, height: h, data: c.data }
}

function wide() {
  const w = 1440, h = 1080, c = canvasOf(w, h)
  c.rect(0, 0, w, h, [40, 40, 40])
  for (let k = 0; k < 24; k++) { const cx = k % 12, cy = Math.floor(k / 12); c.rect(cx * 120 + 6, cy * 150 + 6, cx * 120 + 114, cy * 150 + 144, CHECKER[k]) }
  c.rect(0, 300, w, 400, (x) => { const v = Math.round(x * 255 / (w - 1)); return [v, v, v] })
  c.rect(0, 400, w, 500, (x) => hue(Math.round(x * 1535 / (w - 1))))
  detail(c, 0, 500, w, 800)
  // a field of soft colour with fine seeded grain: skin tones across, lighter upward
  const r = mulberry32(7)
  c.rect(0, 800, w, h, (x, y) => { const a = CHECKER[x < w / 2 ? 0 : 1], k = 0.7 + 0.5 * (h - y) / 280, n = Math.round((r() - 0.5) * 24); return [a[0] * k + n, a[1] * k + n, a[2] * k + n] })
  ticks(c, w, h)
  return { width: w, height: h, data: c.data }
}

function wide2() {
  const w = 1440, h = 1080, c = canvasOf(w, h), r = mulberry32(11)
  const discs = Array.from({ length: 14 }, () => ({ x: r() * w, y: r() * h, R: 60 + r() * 220, c: CHECKER[Math.floor(r() * 18)] }))
  c.rect(0, 0, w, h, (x, y) => {
    let col = [30 + Math.round(90 * x / w), 50 + Math.round(60 * y / h), 90 + Math.round(70 * (w - x) / w)]
    for (const d of discs) {
      const q = ((x - d.x) * (x - d.x) + (y - d.y) * (y - d.y)) / (d.R * d.R)
      if (q < 1) { const k = (1 - q) * (1 - q); col = [col[0] + (d.c[0] - col[0]) * k, col[1] + (d.c[1] - col[1]) * k, col[2] + (d.c[2] - col[2]) * k] }
    }
    const n = (r() - 0.5) * 18
    return [col[0] + n, col[1] + n, col[2] + n]
  })
  ticks(c, w, h)
  return { width: w, height: h, data: c.data }
}

const MAKERS = { chart, portrait, wide, wide2 }
export const TEST_PICTURES = Object.keys(MAKERS).map((k) => `test:${k}`)
export const isTestPicture = (src) => typeof src === 'string' && src.startsWith('test:')
export function testPicture(name) {
  const make = MAKERS[String(name).replace(/^test:/, '')]
  if (!make) throw new Error(`hex-board: no test picture '${name}' (${TEST_PICTURES.join(', ')})`)
  return make()
}

// ---- in the browser -----------------------------------------------------------------------------

// the type the deck's slides are set in (a tile's name is set as the slide's own words are)
export function slideFont() {
  if (typeof document === 'undefined') return 'sans-serif'
  const el = document.querySelector('.slidev-layout') || document.querySelector('#slide-content') || document.body
  return getComputedStyle(el).fontFamily || 'sans-serif'
}

// A person without a photo: the initial on a deep blue ground (HexTile's .hx-initial, the letter a little higher),
// at the photo box's own shape.
export function initialCanvas(letter, { aspect = 1.1547, font = 'sans-serif', height = 256 } = {}) {
  const c = document.createElement('canvas'); c.height = height; c.width = Math.round(height * aspect)
  const g = c.getContext('2d')
  // linear-gradient(160deg, #123a6b, #071b38)
  const a = 160 * Math.PI / 180, dx = Math.sin(a), dy = -Math.cos(a), L = Math.abs(c.width * dx) + Math.abs(c.height * dy)
  const gr = g.createLinearGradient(c.width / 2 - dx * L / 2, c.height / 2 - dy * L / 2, c.width / 2 + dx * L / 2, c.height / 2 + dy * L / 2)
  gr.addColorStop(0, '#123a6b'); gr.addColorStop(1, '#071b38')
  g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height)
  const size = Math.round(0.34 * c.width / 0.954)   // 0.34 of the tile's width; the box is the tile less its rim
  g.font = `400 ${size}px ${font}`; g.fillStyle = '#cfe8ff'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'
  // the letter's middle at 40 % of the height, clear of the name under it (a capital is about 0.7 of the size high)
  g.fillText(letter, c.width / 2, c.height * 0.4 + size * 0.35)
  return c
}

// The names, one cell each: white, with HexTile's text shadow. A cell is as wide as a tile (the name's size is
// 0.12 of it) and two lines high; cells(i) → [u, v, w, h] of the atlas.
export function namesAtlas(names, { font = 'sans-serif', weight = 400, px = 48 } = {}) {
  const cw = Math.round(px / 0.12), ch = px * 2
  const cols = Math.max(1, Math.min(4, Math.ceil(Math.sqrt(names.length * ch / cw))))
  const rows = Math.max(1, Math.ceil(names.length / cols))
  const pot = (x) => 2 ** Math.ceil(Math.log2(Math.max(2, x)))
  const c = document.createElement('canvas'); c.width = pot(cols * cw); c.height = pot(rows * ch)
  const g = c.getContext('2d')
  g.font = `${weight} ${px}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff'
  // text-shadow: 0 1px 3px rgba(0, 0, 0, 0.9), at a 130 px tile's 15.6 px name
  const k = px / 15.6
  g.shadowColor = 'rgba(0, 0, 0, 0.9)'; g.shadowOffsetX = 0; g.shadowOffsetY = 1 * k; g.shadowBlur = 3 * k
  const m = g.measureText('Hg'), asc = m.fontBoundingBoxAscent ?? px * 0.8, desc = m.fontBoundingBoxDescent ?? px * 0.2
  const cells = []
  names.forEach((name, i) => {
    const x = (i % cols) * cw, y = Math.floor(i / cols) * ch
    g.save(); g.beginPath(); g.rect(x, y, cw, ch); g.clip()
    if (name) g.fillText(name, x + cw / 2, y + ch / 2 + (asc - desc) / 2)
    g.restore()
    cells.push([x / c.width, y / c.height, cw / c.width, ch / c.height])
  })
  return { canvas: c, cells, cell: [cw, ch], px }
}
