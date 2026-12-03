// The takeover's gate: the hand-over from the still to its grains is invisible on a real frame.
// Against the built fidelity deck (example/fidelity.md, `pnpm stage:build:fidelity`): slide 2 is
// MasterTalk's cosmic web at 500 000 grains in its world. The page at 1920×1080 is taken twice:
// the still alone (over the grains already placed, before it lets go), then the grains alone (the
// still faded and gone). The two are compared on luma (BT.601): SSIM (Wang et al. 2004, an 11-tap
// Gaussian window, σ 1.5) and the difference of the mean.
//
//   node scripts/takeover-fidelity.mjs [--out DIR] [--min-ssim 0.95] [--max-luma 3] [--tier 0]
//
// Exit 0 when SSIM ≥ min and |Δ mean luma| ≤ max, 1 when not, 2 on a missing build or a failed
// run. --out keeps the two pictures (still.png, grains.png). The tier is pinned (?stage-tier):
// the deck's grain count at tier 0 is what a venue's GPU gets. Run it under the render lock.
import { mkdtemp, mkdir, rm, cp, access, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { inflateSync } from 'node:zlib'
import { serve } from '../bin/shots.mjs'
import { launch } from '../bin/lib/chromium.mjs'

const DIST = new URL('../example/dist/fidelity', import.meta.url).pathname
const FRAME = new URL('../test/fixtures/takeover_web.jpg', import.meta.url).pathname
const VIEWPORT = { width: 1920, height: 1080 }
const NAME = 'takeover:2'

// run as a script (not imported: the venue suite takes pngLuma from here)
const MAIN = !!process.argv[1] && new URL(import.meta.url).pathname === process.argv[1]
const opt = { out: '', minSsim: 0.95, maxLuma: 3, tier: 0 }
const argv = MAIN ? process.argv.slice(2) : []
for (let i = 0; i < argv.length; i++) {
  const [k, v] = argv[i].includes('=') ? argv[i].split('=') : [argv[i], argv[++i]]
  if (k === '--out') opt.out = v
  else if (k === '--min-ssim') opt.minSsim = Number(v)
  else if (k === '--max-luma') opt.maxLuma = Number(v)
  else if (k === '--tier') opt.tier = Number(v)
  else { console.error(`unknown argument ${k}\nusage: node scripts/takeover-fidelity.mjs [--out DIR] [--min-ssim 0.95] [--max-luma 3] [--tier 0]`); process.exit(2) }
}

// ---- a PNG (8-bit RGB or RGBA, not interlaced: what the browser's screenshots are) → luma -------
export function pngLuma(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG')
  let p = 8, w = 0, h = 0, depth = 0, type = 0, inter = 0
  const idat = []
  while (p < buf.length) {
    const len = buf.readUInt32BE(p), kind = buf.toString('latin1', p + 4, p + 8)
    const body = buf.subarray(p + 8, p + 8 + len)
    if (kind === 'IHDR') { w = body.readUInt32BE(0); h = body.readUInt32BE(4); depth = body[8]; type = body[9]; inter = body[12] }
    else if (kind === 'IDAT') idat.push(body)
    else if (kind === 'IEND') break
    p += 12 + len
  }
  if (depth !== 8 || (type !== 2 && type !== 6) || inter) throw new Error(`PNG ${depth}-bit type ${type}${inter ? ' interlaced' : ''}: not read here`)
  const bpp = type === 6 ? 4 : 3, stride = w * bpp
  const raw = inflateSync(Buffer.concat(idat))
  const px = new Uint8Array(h * stride)
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, dst = y * stride
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[dst + x - bpp] : 0, b = y ? px[dst - stride + x] : 0, c = x >= bpp && y ? px[dst - stride + x - bpp] : 0
      let v = raw[src + x]
      if (f === 1) v += a
      else if (f === 2) v += b
      else if (f === 3) v += (a + b) >> 1
      else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c }
      px[dst + x] = v & 255
    }
  }
  const l = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) l[i] = 0.299 * px[i * bpp] + 0.587 * px[i * bpp + 1] + 0.114 * px[i * bpp + 2]
  return { w, h, l }
}

// ---- SSIM on luma (0 … 255): the Gaussian window, separable; the mean over the picture ----------
function blur(src, w, h, k) {
  const r = (k.length - 1) / 2, tmp = new Float32Array(w * h), out = new Float32Array(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0
    for (let i = -r; i <= r; i++) s += k[i + r] * src[y * w + Math.min(w - 1, Math.max(0, x + i))]
    tmp[y * w + x] = s
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0
    for (let i = -r; i <= r; i++) s += k[i + r] * tmp[Math.min(h - 1, Math.max(0, y + i)) * w + x]
    out[y * w + x] = s
  }
  return out
}
export function ssim(a, b, w, h) {
  const k = []; let t = 0
  for (let i = -5; i <= 5; i++) { const v = Math.exp(-(i * i) / (2 * 1.5 * 1.5)); k.push(v); t += v }
  for (let i = 0; i < k.length; i++) k[i] /= t
  const n = w * h, aa = new Float32Array(n), bb = new Float32Array(n), ab = new Float32Array(n)
  for (let i = 0; i < n; i++) { aa[i] = a[i] * a[i]; bb[i] = b[i] * b[i]; ab[i] = a[i] * b[i] }
  const ma = blur(a, w, h, k), mb = blur(b, w, h, k), saa = blur(aa, w, h, k), sbb = blur(bb, w, h, k), sab = blur(ab, w, h, k)
  const C1 = (0.01 * 255) ** 2, C2 = (0.03 * 255) ** 2
  let s = 0
  for (let i = 0; i < n; i++) {
    const va = saa[i] - ma[i] * ma[i], vb = sbb[i] - mb[i] * mb[i], cov = sab[i] - ma[i] * mb[i]
    s += ((2 * ma[i] * mb[i] + C1) * (2 * cov + C2)) / ((ma[i] * ma[i] + mb[i] * mb[i] + C1) * (va + vb + C2))
  }
  return s / n
}
const mean = (l) => { let s = 0; for (const v of l) s += v; return s / l.length }

// ---- the run ---------------------------------------------------------------------------------
if (MAIN) {
  try { await access(join(DIST, 'index.html')) } catch {
    console.error('no fidelity build: run `pnpm stage:build:fidelity` first'); process.exit(2)
  }
  const served = await mkdtemp(join(tmpdir(), 'stage-fidelity-'))
  await cp(DIST, served, { recursive: true })
  await mkdir(join(served, 'figures'), { recursive: true })
  await cp(FRAME, join(served, 'figures', 'takeover_web.jpg'))
  const { server, port } = await serve(served)
  const { browser, renderer, backend, version } = await launch({ tool: 'the takeover fidelity gate' })
  console.log(`     renderer: ${renderer} (${backend}, Chromium ${version})`)
  let code = 2
  try {
    const ctx = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 })
    const page = await ctx.newPage()
    const errors = []
    page.on('pageerror', (e) => { if (!/Wake Lock/i.test(e.message)) errors.push(e.message.slice(0, 200)) })
    await page.goto(`http://localhost:${port}/?stage-tier=${opt.tier}#/2`, { waitUntil: 'load' })
    await page.waitForFunction(() => window.__stage?.state?.().slide === 2, null, { timeout: 60000 })
    // the full pixel ratio, as on a venue's GPU: a software renderer's slow frames would step the frame guard down
    await page.waitForFunction(() => window.__stage?.probe?.scene, null, { timeout: 60000, polling: 50 })
    await page.evaluate(() => window.__stage.holdQuality())
    // the grains placed under the still, which has not let go yet
    const placed = await page.waitForFunction((name) => {
      const h = window.__stage?.probe, p = h?.overlay?.getObjectByName(name) || h?.scene?.getObjectByName(name)
      const s = document.querySelector('.stage-takeover .st-still')
      return p && p.visible && s && s.complete && !s.classList.contains('fading') ? { n: p.geometry.getAttribute('position').count, tier: window.__stage.tier, overlay: p.parent === h.overlay } : null
    }, NAME, { timeout: 90000, polling: 100 }).then((h) => h.jsonValue())
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    const still = await page.screenshot({ type: 'png' })
    // the still gone: the grains alone
    await page.waitForFunction(() => !document.querySelector('.stage-takeover .st-still'), null, { timeout: 30000, polling: 50 })
    await page.waitForTimeout(500)
    const grains = await page.screenshot({ type: 'png' })
    const how = await page.evaluate((name) => {
      const st = window.__stage.state(), h = window.__stage.probe, c = document.querySelector('.stage canvas')
      const u = (h.overlay?.getObjectByName(name) || h.scene.getObjectByName(name))?.material.uniforms
      return { dpr: st.dpr, guard: st.guard, canvas: c ? `${c.width}×${c.height}` : '', px: u?.uPx?.value, depart: u?.uDepart?.value }
    }, NAME)
    if (opt.out) { await mkdir(opt.out, { recursive: true }); await writeFile(join(opt.out, 'still.png'), still); await writeFile(join(opt.out, 'grains.png'), grains) }
    const A = pngLuma(still), B = pngLuma(grains)
    if (A.w !== B.w || A.h !== B.h) throw new Error(`the two pictures differ in size: ${A.w}×${A.h}, ${B.w}×${B.h}`)
    const s = ssim(A.l, B.l, A.w, A.h), ma = mean(A.l), mb = mean(B.l), d = mb - ma
    const ok = s >= opt.minSsim && Math.abs(d) <= opt.maxLuma && !errors.length
    console.log(`     ${placed.n} grains at tier ${placed.tier}${placed.overlay ? ', in the overlay' : ', in the scene'}; page ${A.w}×${A.h}, canvas ${how.canvas} (dpr ${how.dpr}, guard ${how.guard}, buffer px a CSS px ${how.px?.toFixed?.(3)}, departed ${how.depart})`)
    console.log(`     SSIM (luma) ${s.toFixed(4)} (gate ≥ ${opt.minSsim}); mean luma: still ${ma.toFixed(2)}, grains ${mb.toFixed(2)}, Δ ${d.toFixed(2)} (gate ≤ ${opt.maxLuma})`)
    if (errors.length) console.log(`     page errors: ${errors.join('; ')}`)
    console.log(ok ? 'PASS takeover-fidelity' : 'FAIL takeover-fidelity')
    code = ok ? 0 : 1
    await ctx.close()
  } catch (e) {
    console.error(`FAIL takeover-fidelity: ${e.message}`)
    code = 2
  } finally {
    await browser.close().catch(() => {})
    server.close()
    await rm(served, { recursive: true, force: true })
  }
  process.exit(code)
}
