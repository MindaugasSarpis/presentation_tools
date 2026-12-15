#!/usr/bin/env node
// Does a photograph on a tile, or standing in the world, keep its own colours and sharpness?
//
// The check deck (check/deck.mjs: LPPM's stage options, bloom 0.42, exposure 1.1, vignette 0.7, film grain 0.012)
// shows one tile and one photograph square on, at a known size. This script photographs both in a headless
// browser on the GPU and compares each with
//   the source    the picture's own pixels, averaged over each screen pixel's footprint (what a perfect resampling
//                 would show), and
//   the page      the same picture as an <img> the browser lays at the same place and size (what the DOM tile shows).
// It reports, for the flat-colour patches (the middle of each, away from its edges): the mean and the largest
// difference per channel in 8-bit levels; for the whole picture: the mean difference and its sharpness (the mean step
// of light between neighbouring pixels) against the source's and the page's (1 = as sharp); for line pairs the screen
// can hold: their contrast against the source's. Exit 1 when a limit is passed.
//
//   node hex-board/check/fidelity.mjs [--photo file.png] [--wide file.png] [--pos '50% 40%'] [--zoom 1] [--ambient 0.35]
//                                     [--tile-size 4 (units wide, seen from 9.2: 2 is a tile on the board at rest)] [--panel-scale 1]
//                                     [--gl d3d12] [--out DIR] [--port 3397]
//
// Without --photo / --wide it draws the library's test pictures (test:chart, test:wide). A real photograph is copied
// into the check's own deck (.shot-hexfid/, git-ignored), never into the repository. Under the machine's render lock.
import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync, copyFileSync, readFileSync, statSync } from 'node:fs'
import { join, resolve, dirname, basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateSync } from 'node:zlib'
import { testPicture } from '../pictures.js'
import { FLAT, BOX_W, BOX_H } from './flat.mjs'
import { decodePng } from '../../lib/png.mjs'

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = resolve(HERE, '..', '..')
const args = process.argv.slice(2)
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d }
const LOCK = '/tmp/slidev-stage-shots.lock'
// (taken once: not again under a parent that holds it, `flock <lock> …` or a `visuals` run; as bin/visuals.mjs)
function lockHeldByAncestor(lock) {
  let ino; try { ino = statSync(lock).ino } catch { return false }
  let locks; try { locks = readFileSync('/proc/locks', 'utf8') } catch { return false }
  const holders = new Set()
  for (const line of locks.split('\n')) { const m = line.match(/^\d+:\s+FLOCK\s+\S+\s+\S+\s+(\d+)\s+[0-9a-f]+:[0-9a-f]+:(\d+)/i); if (m && Number(m[2]) === ino) holders.add(Number(m[1])) }
  for (let pid = process.pid, n = 0; pid > 1 && n < 64; n++) {
    if (holders.has(pid)) return true
    try { pid = Number(readFileSync(`/proc/${pid}/stat`, 'utf8').replace(/^.*\) /s, '').split(' ')[1]) } catch { return false }
  }
  return false
}
if (process.env.SLIDEV_STAGE_SHOTS_LOCKED !== LOCK && !lockHeldByAncestor(LOCK) && spawnSync('sh', ['-c', 'command -v flock']).status === 0) {
  const r = spawnSync('flock', [LOCK, process.execPath, ...process.argv.slice(1)], { stdio: 'inherit', env: { ...process.env, SLIDEV_STAGE_SHOTS_LOCKED: LOCK } })
  process.exit(r.status ?? 1)
}
const port = Number(opt('--port', 3397)), out = resolve(opt('--out', join(ROOT, '.shot-hexfid', 'out')))
const deck = join(ROOT, '.shot-hexfid')
const photo = opt('--photo', null), wide = opt('--wide', null)
const pos = opt('--pos', '50% 40%'), zoom = Number(opt('--zoom', 1)), ambient = opt('--ambient', '0.35')
const tileSize = Number(opt('--tile-size', FLAT.tile.size)), panelScale = Number(opt('--panel-scale', 1))

// ---- the deck -----------------------------------------------------------------------------------
const crcT = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c })
const crc = (b) => { let c = -1; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0 }
function png({ width, height, data }) {
  const raw = Buffer.alloc((width * 4 + 1) * height)
  for (let y = 0; y < height; y++) { raw[y * (width * 4 + 1)] = 0; Buffer.from(data.buffer, y * width * 4, width * 4).copy(raw, y * (width * 4 + 1) + 1) }
  const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(d.length); c.writeUInt32BE(crc(b)); return Buffer.concat([l, b, c]) }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr.set([8, 6, 0, 0, 0], 8)
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))])
}
const deckArgs = [join(HERE, 'deck.mjs'), deck, '--ambient', ambient, '--pos', pos, '--zoom', String(zoom), '--tile-size', String(tileSize), '--panel-scale', String(panelScale), ...(opt('--sharp', null) != null ? ['--sharp', opt('--sharp')] : [])]
mkdirSync(join(deck, 'public', 'fid'), { recursive: true })
// the two pictures as files too: the page's <img> needs them (and a real photo is drawn from one)
const src = {}
for (const [key, file, test] of [['tile', photo, 'test:chart'], ['panel', wide, 'test:wide']]) {
  if (file) { const name = `${key}-${basename(file)}`; copyFileSync(resolve(file), join(deck, 'public', 'fid', name)); src[key] = { url: `fid/${name}`, name: `fid/${name}` } }
  else { const p = testPicture(test); writeFileSync(join(deck, 'public', 'fid', `${key}.png`), png(p)); src[key] = { url: `fid/${key}.png`, name: test, pixels: p } }
}
deckArgs.push('--chart', src.tile.name, '--wide', src.panel.name)
if (spawnSync(process.execPath, deckArgs, { stdio: ['ignore', 'ignore', 'inherit'] }).status !== 0) process.exit(1)

// ---- the browser --------------------------------------------------------------------------------
const { launch } = await import(join(ROOT, 'node_modules', 'slidev-addon-stage', 'bin', 'lib', 'chromium.mjs'))
const server = spawn(join(ROOT, 'node_modules', '.bin', 'slidev'), [join(deck, 'slides.md'), '--port', String(port)], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PATH: `${dirname(process.execPath)}:${process.env.PATH}` } })
let log = ''
server.stdout.on('data', (d) => { log += d }); server.stderr.on('data', (d) => { log += d })
const stop = () => { try { server.kill('SIGTERM') } catch { /* gone */ } }
process.on('exit', stop)
for (let i = 0; i < 120 && !/localhost:\d+/.test(log); i++) await new Promise((r) => setTimeout(r, 500))
if (!/localhost:\d+/.test(log)) { console.error('fidelity: the dev server did not come up\n' + log.slice(-800)); process.exit(1) }

const W = 1920, H = 1080
const { browser, renderer, backend } = await launch({ backend: opt('--gl', process.env.SLIDEV_STAGE_GL || 'd3d12'), tool: 'hex-board fidelity' })
const page = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })).newPage()
mkdirSync(out, { recursive: true })
const hideUi = () => page.addStyleTag({ content: 'nav, #slidev-goto-dialog { display: none !important }' })
// the world up, the camera landed, every form standing (the builders' api.busy) for a second and a half
const settled = async () => {
  await page.waitForFunction(() => window.__stage?.state?.().layer === 'world', null, { timeout: 60000 })
  for (let calm = 0, i = 0; calm < 8 && i < 300; i++) {
    const s = await page.evaluate(() => window.__stage.state())
    calm = s.assembled && !s.flying && !s.paused && s.elapsed > 2 ? calm + 1 : 0
    await page.waitForTimeout(200)
  }
}

// where a rectangle of the world shows on screen: w × h units, its middle on the camera's axis, `dist` away (fov 50°)
const pxPerUnit = (dist) => (H / 2) / (dist * Math.tan(25 * Math.PI / 180))
async function shoot(slide, name, rect, imgStyle) {
  await page.goto(`http://localhost:${port}/#/${slide}`); await hideUi(); await settled()
  await page.screenshot({ path: join(out, `${name}-world.png`) })
  // the page's own rendering of the same picture, at the same place
  await page.evaluate(({ rect, imgStyle, url }) => {
    const d = document.createElement('div')
    d.id = 'fid-dom'
    d.style.cssText = `position: fixed; z-index: 99999; left: ${rect.x}px; top: ${rect.y}px; width: ${rect.w}px; height: ${rect.h}px; overflow: hidden; background: #000`
    const im = document.createElement('img'); im.src = url; im.style.cssText = `display: block; width: 100%; height: 100%; object-fit: cover; ${imgStyle}`
    d.appendChild(im); document.body.appendChild(d)
    return im.decode()
  }, { rect, imgStyle, url: `${src[name].url}` })
  await page.waitForTimeout(300)
  await page.screenshot({ path: join(out, `${name}-page.png`) })
  await page.evaluate(() => document.getElementById('fid-dom')?.remove())
  return { world: dec(join(out, `${name}-world.png`)), dom: dec(join(out, `${name}-page.png`)) }
}

// the source at a screen pixel: the mean of the picture over the pixel's footprint (8 × 8 samples)
function sourceAt(p, map, x, y) {
  let r = 0, g = 0, b = 0, n = 0
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
    const uv = map(x + (i + 0.5) / 8, y + (j + 0.5) / 8)
    if (!uv) continue
    const sx = Math.min(p.width - 1, Math.max(0, Math.floor(uv[0] * p.width))), sy = Math.min(p.height - 1, Math.max(0, Math.floor(uv[1] * p.height))), k = (sy * p.width + sx) * (p.ch || 4)
    r += p.data[k]; g += p.data[k + 1]; b += p.data[k + 2]; n++
  }
  return n ? [r / n, g / n, b / n] : null
}
const dec = (file) => { const d = decodePng(readFileSync(file)); return { width: d.w, height: d.h, ch: d.ch, data: d.px } }
const at = (im, x, y) => { const k = (y * im.width + x) * im.ch; return [im.data[k], im.data[k + 1], im.data[k + 2]] }
const luma = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]

// compare over a region of the screen (a predicate picks the pixels); flat(x, y): the pixel is in a patch's middle;
// detail(x, y): fine detail the screen can hold (line pairs of two pixels and more on screen)
function compare(shots, p, map, region, flat, detail) {
  const st = { n: 0, sum: 0, flatN: 0, flatSum: 0, flatMax: 0, domSum: 0, domFlatMax: 0 }
  const dW = [], dS = [], dD = []
  const w = region.x1 - region.x0, h = region.y1 - region.y0
  const LW = new Float32Array(w * h).fill(NaN), LS = new Float32Array(w * h).fill(NaN), LD = new Float32Array(w * h).fill(NaN)
  for (let y = region.y0; y < region.y1; y++) for (let x = region.x0; x < region.x1; x++) {
    if (!region.in(x, y)) continue
    const s = sourceAt(p, map, x, y); if (!s) continue
    const wd = at(shots.world, x, y), d = at(shots.dom, x, y)
    const e = (Math.abs(wd[0] - s[0]) + Math.abs(wd[1] - s[1]) + Math.abs(wd[2] - s[2])) / 3
    st.n++; st.sum += e; st.domSum += (Math.abs(wd[0] - d[0]) + Math.abs(wd[1] - d[1]) + Math.abs(wd[2] - d[2])) / 3
    if (flat(x, y)) { st.flatN++; st.flatSum += e; st.flatMax = Math.max(st.flatMax, Math.abs(wd[0] - s[0]), Math.abs(wd[1] - s[1]), Math.abs(wd[2] - s[2])); st.domFlatMax = Math.max(st.domFlatMax, Math.abs(wd[0] - d[0]), Math.abs(wd[1] - d[1]), Math.abs(wd[2] - d[2])) }
    if (detail(x, y)) { dW.push(luma(wd)); dS.push(luma(s)); dD.push(luma(d)) }
    const k = (y - region.y0) * w + (x - region.x0)
    LW[k] = luma(wd); LS[k] = luma(s); LD[k] = luma(d)
  }
  // acutance: the mean step of light between neighbouring pixels (what the eye reads as sharp)
  const step = (L) => { let g = 0, n = 0; for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) { const k = y * w + x, a = L[k], r = L[k + 1], b = L[k + w]; if (a === a && r === r && b === b) { g += Math.abs(r - a) + Math.abs(b - a); n++ } } return n ? g / n : 0 }
  const sd = (a) => { const m = a.reduce((q, v) => q + v, 0) / (a.length || 1); return Math.sqrt(a.reduce((q, v) => q + (v - m) ** 2, 0) / (a.length || 1)) }
  const round = (v) => Math.round(v * 100) / 100
  const aw = step(LW), as = step(LS), ad = step(LD)
  return {
    pixels: st.n, meanAll: round(st.sum / st.n), meanAgainstPage: round(st.domSum / st.n),
    flatPixels: st.flatN, flatMean: round(st.flatSum / (st.flatN || 1)), flatMax: round(st.flatMax), flatMaxAgainstPage: round(st.domFlatMax),
    acutance: { world: round(aw), source: round(as), page: round(ad), againstSource: round(aw / (as || 1)), againstPage: round(aw / (ad || 1)) },
    detailContrast: dS.length ? { world: round(sd(dW)), source: round(sd(dS)), page: round(sd(dD)), againstSource: round(sd(dW) / (sd(dS) || 1)), againstPage: round(sd(dW) / (sd(dD) || 1)) } : null,
  }
}

const result = { renderer, backend, ambient: Number(ambient), viewport: [W, H] }
let ok = true
try {
  // ---- the tile: `size` units wide, its face thick/2 nearer than the board's plane
  {
    const size = tileSize, k = pxPerUnit(FLAT.tile.dist - 0.09 * size), bw = BOX_W * size * k, bh = BOX_H * size * k
    const rect = { x: W / 2 - bw / 2, y: H / 2 - bh / 2, w: bw, h: bh }
    const [px, py] = pos.split(/\s+/).map((v) => parseFloat(v) / 100)
    const shots = await shoot(5, 'tile', rect, `object-position: ${pos}; ${zoom !== 1 ? `transform: scale(${zoom}); transform-origin: ${pos};` : ''}`)
    const p = src.tile.pixels || decodeAny(join(deck, 'public', src.tile.url))
    // object-fit: cover with the position and the zoom, as the tile's shader lays it (tile.js `framing`)
    const s = Math.max(bw / p.width, bh / p.height), iw = p.width * s, ih = p.height * s, ox = (bw - iw) * px, oy = (bh - ih) * py
    const map = (x, y) => { const bx = px * bw + (x - rect.x - px * bw) / zoom, by = py * bh + (y - rect.y - py * bh) / zoom; if (bx < 0 || by < 0 || bx > bw || by > bh) return null; return [(bx - ox) / iw, (by - oy) / ih] }
    // the part of the face the gloss leaves alone: clear of the light from the upper left, the shade at the lower
    // right and the dark foot; and inside the hexagon by a margin
    const inHex = (x, y) => { const qx = Math.abs(x - W / 2) / bw, qy = Math.abs(y - H / 2) / bw; return 0.4330127 * (bh / bw / 0.8660254) - Math.max(qy, qx * 0.8660254 + qy * 0.5) > 0.03 }
    const clear = (x, y) => { const bx = x - rect.x, by = y - rect.y; const t2 = ((bx - bw / 2) * 0.6428 + (by - bh / 2) * 0.766) / (bw * 0.6428 + bh * 0.766) + 0.5; return t2 > 0.31 && t2 < 0.67 && by / bh < 0.49 && inHex(x, y) }
    const uvOf = (x, y) => map(x + 0.5, y + 0.5)
    const isChart = !photo
    const flat = (x, y) => { if (!isChart) return false; const uv = uvOf(x, y); if (!uv || uv[1] > 0.5) return false; const cx = (uv[0] * 6) % 1, cy = (uv[1] * 8) % 1; return cx > 0.2 && cx < 0.8 && cy > 0.25 && cy < 0.75 }
    const detail = (x, y) => { if (!isChart) return false; const uv = uvOf(x, y); return !!uv && uv[1] > 504 / 720 && uv[0] > 0.26 && uv[0] < 0.49 }
    result.tile = { picture: src.tile.name, pos, zoom, onScreen: `${Math.round(bw)} × ${Math.round(bh)} px of a ${p.width} × ${p.height} picture (${Math.round(100 * s) / 100} ×)`, ...compare(shots, p, map, { x0: Math.ceil(rect.x), x1: Math.floor(rect.x + bw), y0: Math.ceil(rect.y), y1: Math.floor(rect.y + bh), in: clear }, flat, detail) }
  }
  // ---- the photograph
  {
    const k = pxPerUnit(FLAT.panel.dist), bw = FLAT.panel.width * panelScale * k, bh = FLAT.panel.height * panelScale * k
    const rect = { x: W / 2 - bw / 2, y: H / 2 - bh / 2, w: bw, h: bh }
    const shots = await shoot(6, 'panel', rect, '')
    const p = src.panel.pixels || decodeAny(join(deck, 'public', src.panel.url))
    const s = Math.max(bw / p.width, bh / p.height), iw = p.width * s, ih = p.height * s, ox = (bw - iw) / 2, oy = (bh - ih) / 2
    const map = (x, y) => { const bx = x - rect.x, by = y - rect.y; if (bx < 0 || by < 0 || bx > bw || by > bh) return null; return [(bx - ox) / iw, (by - oy) / ih] }
    const uvOf = (x, y) => map(x + 0.5, y + 0.5)
    const isChart = !wide
    const flat = (x, y) => { if (!isChart) return false; const uv = uvOf(x, y); if (!uv || uv[1] > 300 / 1080) return false; const cx = (uv[0] * 12) % 1, cy = (uv[1] * 1080 / 150) % 1; return cx > 0.2 && cx < 0.8 && cy > 0.2 && cy < 0.8 }
    const detail = (x, y) => { if (!isChart) return false; const uv = uvOf(x, y); return !!uv && uv[1] > 505 / 1080 && uv[1] < 795 / 1080 && uv[0] > 0.26 && uv[0] < 0.49 }
    result.panel = { picture: src.panel.name, onScreen: `${Math.round(bw)} × ${Math.round(bh)} px of a ${p.width} × ${p.height} picture (${Math.round(100 * s) / 100} ×)`, ...compare(shots, p, map, { x0: Math.ceil(rect.x) + 2, x1: Math.floor(rect.x + bw) - 2, y0: Math.ceil(rect.y) + 2, y1: Math.floor(rect.y + bh) - 2, in: () => true }, flat, detail) }
  }
} finally { await browser.close(); stop() }

// a real photograph's pixels, for the source: decoded by the browser's own decoder would be the page's; here by PNG only
function decodeAny(file) {
  if (/\.png$/i.test(file)) return dec(file)
  throw new Error(`fidelity: ${file}: the source comparison reads PNG (convert the photograph: its comparison with the page needs nothing)`)
}

// the limits: a flat colour within 2 levels of the source at its worst, 1 on average; no softer than the source
// averaged over each pixel by more than a twentieth (the mean step between neighbouring pixels; the page's own <img>
// is reported beside it: a browser's resampling is crisper than that average); line pairs the screen can hold at
// 0.8 of the source's contrast or more
for (const k of ['tile', 'panel']) {
  const r = result[k]; if (!r) continue
  const bad = []
  if (r.flatPixels && r.flatMean > 1) bad.push(`flat colours off by ${r.flatMean} levels on average (limit 1)`)
  if (r.flatPixels && r.flatMax > 2) bad.push(`a flat colour off by ${r.flatMax} levels (limit 2)`)
  if (r.acutance.againstSource < 0.95) bad.push(`${r.acutance.againstSource} of the source's sharpness (limit 0.95)`)
  if (r.detailContrast && r.detailContrast.againstSource < 0.8) bad.push(`line pairs at ${r.detailContrast.againstSource} of the source's contrast (limit 0.8)`)
  r.verdict = bad.length ? bad : 'ok'
  if (bad.length) ok = false
}
writeFileSync(join(out, 'fidelity.json'), JSON.stringify(result, null, 2) + '\n')
console.log(JSON.stringify(result, null, 2))
console.log(ok ? 'fidelity: ok' : 'fidelity: NOT ok')
process.exit(ok ? 0 : 1)
