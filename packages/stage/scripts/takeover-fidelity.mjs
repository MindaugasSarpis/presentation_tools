// The takeover's gates: the hand-over from the still to its grains is invisible on a real frame, and with look
// 'seamless' the grains cross-fade into the owner's bright cloud as the camera turns, with no step. Against the
// built fidelity deck (example/fidelity.md, `pnpm stage:build:fidelity`), MasterTalk's cosmic web at 500 000 grains
// in its world, each page at 1920×1080:
//
//   overlay   slide 2 ('overlay'): the page taken twice, the still alone (over the grains already placed, before it
//             lets go), then the grains alone (the still gone). Compared on luma (BT.601): SSIM (Wang et al. 2004, an
//             11-tap Gaussian window, σ 1.5) ≥ --min-ssim and |Δ mean| ≤ --max-luma.
//   seamless  slide 3 ('seamless', MasterTalk's numbers for its world part: size 2.2, gain 0.42): the same at the pose;
//             then the camera's path, a turn of 38° about the pose's target over 6 s (the stage's own path between
//             two keys: the camera on the chord, eased in and out), set frame by frame at 50 fps and each frame taken.
//             The mean luma may not step by more than --max-step between consecutive frames; at the frame half way
//             through the cross-fade it lies between the 'overlay' (slide 2) and the 'world' (slide 4) looks taken
//             at the same pose (±1: no double light, no dip); at no frame do the two sets draw more grains than the
//             larger alone (the slide's budget counts that); once the cross-fade is done the overlay set is no longer
//             drawn, and the frames past it (the first, at 20° and at 38°) match slide 4's ('world', look A) at the
//             same pose with SSIM ≥ --min-world. At 38° the picture's long borders (top and bottom), seen from the
//             side, may not end on a straight line: across each, the steepest luma step between neighbouring 8-px
//             bands is at most --max-edge (0.5) of the same frame's with the fray off (rc.5's border), on 'seamless'
//             and on 'world' (edge() below). Neither look may warn on these numbers.
//
//   seamless, post off: the same turn through the cross-fade with ?stage-post=off (the light mode: the overlay drawn
//             straight onto the screen): no step over --max-step, no frame outside its two ends ±1.
//
//   node scripts/takeover-fidelity.mjs [--only overlay|seamless] [--out DIR] [--dpr 1] [--min-ssim 0.95]
//                                      [--max-luma 3] [--min-world 0.97] [--max-step 6] [--tier 0]
//
// The flaky list (scripts/flaky.json, suite 'fidelity') can name a gate by its id (GATE below): when the only gates
// that fail are listed, each is measured once more (its pictures taken again on fresh pages) and passes on retry or
// fails the run; the retry is in the last line and a report line (scripts/flaky.mjs; STAGE_FLAKY_FORCE rehearses it).
//
// Exit 0 when every gate passes, 1 when one does not, 2 on a missing build or a failed run. --out keeps the
// pictures (still.png, grains.png; seamless-still.png, seamless-0.png, seamless-mid.png, seamless-20.png,
// seamless-38.png, world-20.png, world-38.png, and luma.csv: the turn's frames). --dpr is the page's
// deviceScaleFactor (the gate's is 1). The tier is pinned (?stage-tier): the deck's grain count at tier 0 is what a
// venue's GPU gets. Run it under the render lock.
import { mkdtemp, mkdir, rm, cp, access, writeFile, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { inflateSync } from 'node:zlib'
import { serve } from '../bin/shots.mjs'
import { launch } from '../bin/lib/chromium.mjs'
import { readList, activeList, forcedFailures, withRetry, report, retryLine, warnAll, retries } from './flaky.mjs'

const DIST = new URL('../example/dist/fidelity', import.meta.url).pathname
const FRAME = new URL('../test/fixtures/takeover_web.jpg', import.meta.url).pathname
const VIEWPORT = { width: 1920, height: 1080 }
const SLIDE = { overlay: 2, seamless: 3, world: 4 }
// the gates the flaky list may name (each with a re-measure below)
const GATE = { past: 'seamless-vs-world-past-the-cross-fade' }

// run as a script (not imported: the venue suite takes pngLuma from here)
const MAIN = !!process.argv[1] && new URL(import.meta.url).pathname === process.argv[1]
const opt = { out: '', minSsim: 0.95, maxLuma: 3, minWorld: 0.97, maxStep: 6, maxEdge: 0.5, tier: 0, dpr: 1, only: '' }
const argv = MAIN ? process.argv.slice(2) : []
const USAGE = 'usage: node scripts/takeover-fidelity.mjs [--only overlay|seamless] [--out DIR] [--dpr 1] [--min-ssim 0.95] [--max-luma 3] [--min-world 0.97] [--max-step 6] [--tier 0]'
for (let i = 0; i < argv.length; i++) {
  const [k, v] = argv[i].includes('=') ? argv[i].split('=') : [argv[i], argv[++i]]
  if (k === '--out') opt.out = v
  else if (k === '--min-ssim') opt.minSsim = Number(v)
  else if (k === '--max-luma') opt.maxLuma = Number(v)
  else if (k === '--min-world') opt.minWorld = Number(v)
  else if (k === '--max-step') opt.maxStep = Number(v)
  else if (k === '--max-edge') opt.maxEdge = Number(v)
  else if (k === '--tier') opt.tier = Number(v)
  else if (k === '--dpr') opt.dpr = Number(v)
  else if (k === '--only' && ['overlay', 'seamless'].includes(v)) opt.only = v
  else { console.error(`unknown argument ${k}\n${USAGE}`); process.exit(2) }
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

// ---- the turn ---------------------------------------------------------------------------------
// The fixture's pose and the camera's path from it: 38° about the pose's target over 6 s, as the stage plays a path
// of two keys (stage/clock.js pathAt: the camera on the straight line between the keys' places, eased in and out,
// looking at the target), set as a pose per frame at 50 fps.
export const POSE = { at: [-600, 120, -30], dist: 30, yaw: 0, pitch: 0 }
export const TURN = { deg: 38, seconds: 6, fps: 50 }
const rad = Math.PI / 180
const placeOf = (p) => [p.at[0] + p.dist * Math.sin(p.yaw * rad) * Math.cos(p.pitch * rad), p.at[1] + p.dist * Math.sin(p.pitch * rad), p.at[2] + p.dist * Math.cos(p.yaw * rad) * Math.cos(p.pitch * rad)]
const smooth = (u) => { const x = Math.min(1, Math.max(0, u)); return x * x * (3 - 2 * x) }
export function turnPoses({ deg = TURN.deg, seconds = TURN.seconds, fps = TURN.fps } = {}) {
  const a = placeOf(POSE), b = placeOf({ ...POSE, yaw: deg }), t = POSE.at, out = []
  const n = Math.round(seconds * fps)
  for (let k = 0; k <= n; k++) {
    const u = smooth(k / n), c = a.map((v, i) => v + (b[i] - v) * u), d = c.map((v, i) => v - t[i]), dist = Math.hypot(...d)
    out.push({ k, t: k / fps, at: t, dist, yaw: Math.atan2(d[0], d[2]) / rad, pitch: Math.asin(d[1] / dist) / rad })
  }
  return out
}

// The machine's CPU, as /proc/cpuinfo has it: its model, how many, and the vector extensions llvmpipe may compile for
async function cpuLine() {
  try {
    const t = await readFile('/proc/cpuinfo', 'utf8')
    const model = (/^model name\s*:\s*(.+)$/m.exec(t) || [])[1] || 'unknown'
    const n = (t.match(/^processor\s*:/gm) || []).length
    const flags = new Set(((/^flags\s*:\s*(.+)$/m.exec(t) || [])[1] || '').split(/\s+/))
    return `${model.trim()} ×${n}; ${['avx2', 'fma', 'avx512f', 'avx512vl', 'f16c'].map((f) => `${f} ${flags.has(f) ? 'yes' : 'no'}`).join(', ')}`
  } catch { return 'unknown (no /proc/cpuinfo)' }
}

// A page's state at a comparison: the canvas, the pixel ratio and the guard, the camera, the world's time, the takeover's
// sets (each its uniforms that shape the picture). For the comparisons of two pages that should agree.
const PAGE_STATE = (n) => {
  const st = window.__stage.state(), h = window.__stage.probe, c = document.querySelector('.stage canvas'), cam = h.composer?.passes?.[0]?.camera
  const r = (v, k = 4) => Math.round(v * 10 ** k) / 10 ** k
  const set = (o) => {
    if (!o) return null
    const u = o.material.uniforms, out = { visible: o.visible, n: o.geometry.getAttribute('position').count }
    for (const k of ['uTime', 'uReveal', 'uGain', 'uSize', 'uFade', 'uGrow', 'uMix', 'uKeep', 'uDepart', 'uPx', 'uTwinkle']) if (u[k] && typeof u[k].value === 'number') out[k] = r(u[k].value)
    return out
  }
  return {
    canvas: c ? `${c.width}×${c.height} (${c.clientWidth}×${c.clientHeight} css)` : null, dpr: st.dpr, guard: st.guard, tier: window.__stage.tier,
    camera: cam ? { pos: cam.position.toArray().map((v) => r(v)), quat: cam.quaternion.toArray().map((v) => r(v, 6)), fov: cam.fov } : null,
    twinkle: globalThis[Symbol.for('slidev-addon-stage/twinkle')]?.value ?? null,
    // the ambient world (the ground's glows, the nebula, the dust, the film grain), which a slide's `ambient: 0` ramps
    // out over its rateEase in the world's real time, and the finish's grain as it stands
    ambient: (() => { const a = document.querySelector('.stage')?.__space?.ambient; return typeof a === 'number' ? r(a) : null })(),
    grain: h.finish?.uniforms?.uGrain ? r(h.finish.uniforms.uGrain.value, 5) : null,
    overlay: set(h.overlay?.getObjectByName(n)), scene: set(h.scene.getObjectByName(n)), world: set(h.scene.getObjectByName(n + ':world')),
    // every takeover set in the scene and the overlay (a rebuild's or a second hand-over's left behind would be a second)
    sets: [h.scene, h.overlay].filter(Boolean).flatMap((root) => { const out = []; root.traverse((o) => { if (/^takeover:/.test(o.name || '')) out.push(`${root === h.overlay ? 'overlay' : 'scene'} ${o.name} ${o.visible ? 'shown' : 'hidden'} ${o.geometry?.getAttribute('position')?.count ?? '?'}`) }); return out }),
    // the stage's own events on this page so far (a rebuild, the guard, the watchdog, a stall, a fallback), at page ms
    events: window.__fidelityEvents || [],
  }
}
// collects the stage's events for PAGE_STATE
const FIDELITY_EVENTS = () => {
  window.__fidelityEvents = []
  for (const t of ['rebuilt', 'slow', 'stall', 'fallback', 'heat']) addEventListener(`slidev-stage:${t}`, (e) => window.__fidelityEvents.push(`${Math.round(performance.now())} ${t} ${JSON.stringify(e.detail ?? null).slice(0, 80)}`))
  addEventListener('slidev-stage:event', (e) => { if (/guard|tier|rebuild/.test(e.detail?.name || '')) window.__fidelityEvents.push(`${Math.round(performance.now())} event ${e.detail.name} ${JSON.stringify(e.detail.detail ?? null).slice(0, 80)}`) })
}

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
  console.log(`     renderer: ${renderer} (${backend}, Chromium ${version}); page ${VIEWPORT.width}×${VIEWPORT.height} at ${opt.dpr}×`)
  // the CPU llvmpipe compiles for: a comparison that differs between runners differs between machines (issue #4 looked
  // like that until the state below showed a page taken before it had settled)
  console.log(`     cpu: ${await cpuLine()}`)
  if (opt.out) await mkdir(opt.out, { recursive: true })
  const keep = (name, png) => opt.out ? writeFile(join(opt.out, name), png) : null
  const fails = []
  const measured = new Set()   // the ids of the gates measured in this run
  const gate = (ok, what, id = null) => { if (id) measured.add(id); if (!ok) fails.push({ what, id }) }
  const remeasure = {}   // a gate's id → () => its failure on fresh pictures, or null
  const flaky = activeList(readList(), { suite: 'fidelity', browser: 'chromium', known: Object.values(GATE) })
  warnAll(flaky.warnings, { suite: 'fidelity', browser: 'chromium' })
  const force = forcedFailures()
  let code = 2

  // a page on a slide of the deck: its world up, the full pixel ratio held (a software renderer's slow frames would
  // step the frame guard down), its page errors and the takeover's console warnings kept
  async function open(no, query = '') {
    const ctx = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: opt.dpr })
    await ctx.addInitScript(FIDELITY_EVENTS)
    const page = await ctx.newPage()
    page.errors = []; page.warnings = []
    page.on('pageerror', (e) => { if (!/Wake Lock/i.test(e.message)) page.errors.push(e.message.slice(0, 200)) })
    page.on('console', (m) => { if (m.type() === 'warning' && /takeover/i.test(m.text())) page.warnings.push(m.text().slice(0, 200)) })
    await page.goto(`http://localhost:${port}/?stage-tier=${opt.tier}${query ? '&' + query : ''}#/${no}`, { waitUntil: 'load' })
    await page.waitForFunction((n) => window.__stage?.state?.().slide === n, no, { timeout: 60000 })
    await page.waitForFunction(() => window.__stage?.probe?.scene, null, { timeout: 60000, polling: 50 })
    await page.evaluate(() => window.__stage.holdQuality())
    return { ctx, page, no, name: 'takeover:' + no }
  }
  // the 'world' slide, its grains revealed and the still gone, 500 ms on, and the ambient world gone as the slide asks
  // (`ambient: 0`). The engine ramps the ambient out over 1 s of the world's real time, which a slow runner's frames step
  // at most 1/12 s at a time: CI run 50990280230 took this page with its world clock at 1.32 s, and its picture past the
  // cross-fade had the ground's glow, the nebula and the film grain at about 8 % (SSIM 0.9878 against 'seamless'; a local
  // page held at ambient 0.08 adds the same light, r 0.998 over 16-px boxes). Issue #4's 0.91-0.99 were this.
  async function openWorld() {
    const W = await open(SLIDE.world)
    await W.page.waitForFunction(([n, no]) => { const h = window.__stage?.probe, p = h?.scene?.getObjectByName(n); return p && p.visible && p.material.uniforms.uReveal.value >= 1 && !document.querySelector(`.slidev-page-${no} .stage-takeover .st-still`) }, [W.name, W.no], { timeout: 90000, polling: 100 })
    await W.page.waitForFunction(() => document.querySelector('.stage')?.__space?.ambient === 0, null, { timeout: 90000, polling: 100 })
    await W.page.waitForTimeout(500)
    return W
  }
  const frames = (page, n = 2) => page.evaluate((k) => new Promise((r) => { const f = () => (--k <= 0 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f) }), n)
  const shot = (page) => page.screenshot({ type: 'png' })
  const lumaOf = (png) => { const { l } = pngLuma(png); return mean(l) }
  const pose = async (page, p) => {
    await page.evaluate((q) => document.querySelector('.stage').__space.setPose({ sway: 0, dim: 0, ambient: 0, hum: false, steady: true, path: [[0, q]] }, { immediate: true, key: 'fidelity-' + q.k }), p)
    await frames(page, 2)
  }
  // the hand-over at the pose: the still alone over the grains already placed, then the grains alone
  // (each slide's own still: Slidev keeps the slides either side mounted, and theirs stay up)
  async function handOver({ page, name, no }) {
    const placed = await page.waitForFunction(([n, no]) => {
      const h = window.__stage?.probe, p = h?.overlay?.getObjectByName(n) || h?.scene?.getObjectByName(n)
      const s = document.querySelector(`.slidev-page-${no} .stage-takeover .st-still`)
      return p && p.visible && s && s.complete && !s.classList.contains('fading') ? { n: p.geometry.getAttribute('position').count, tier: window.__stage.tier, overlay: p.parent === h.overlay } : null
    }, [name, no], { timeout: 90000, polling: 100 }).then((h) => h.jsonValue())
    await frames(page, 2)
    const still = await shot(page)
    await page.waitForFunction((no) => !document.querySelector(`.slidev-page-${no} .stage-takeover .st-still`), no, { timeout: 30000, polling: 50 })
    await page.waitForTimeout(500)
    const grains = await shot(page)
    const how = await page.evaluate((n) => {
      const st = window.__stage.state(), h = window.__stage.probe, c = document.querySelector('.stage canvas')
      const u = (h.overlay?.getObjectByName(n) || h.scene.getObjectByName(n))?.material.uniforms
      return { dpr: st.dpr, guard: st.guard, canvas: c ? `${c.width}×${c.height}` : '', px: u?.uPx?.value, depart: u?.uDepart?.value }
    }, name)
    const A = pngLuma(still), B = pngLuma(grains)
    if (A.w !== B.w || A.h !== B.h) throw new Error(`the two pictures differ in size: ${A.w}×${A.h}, ${B.w}×${B.h}`)
    const s = ssim(A.l, B.l, A.w, A.h), ma = mean(A.l), mb = mean(B.l)
    console.log(`     ${placed.n} grains at tier ${placed.tier}${placed.overlay ? ', in the overlay' : ', in the scene'}; page ${A.w}×${A.h}, canvas ${how.canvas} (dpr ${how.dpr}, guard ${how.guard}, buffer px a CSS px ${how.px?.toFixed?.(3)}, departed ${how.depart})`)
    console.log(`     SSIM (luma) ${s.toFixed(4)} (gate ≥ ${opt.minSsim}); mean luma: still ${ma.toFixed(2)}, grains ${mb.toFixed(2)}, Δ ${(mb - ma).toFixed(2)} (gate ≤ ${opt.maxLuma})`)
    return { still, grains, ssim: s, d: mb - ma, ok: s >= opt.minSsim && Math.abs(mb - ma) <= opt.maxLuma }
  }
  // One of the picture's borders as the camera has it (the grains of the sample's outermost row or column, 0.003 deep,
  // its middle 60 %, projected; those on screen), and the page's luma across it: for each border point, along the
  // direction into the picture (to where the grains 0.05 in stand), the mean luma of 8-px bands (CSS px) from 32 px
  // outside to 96 px inside, averaged along the border. Where the grains end on a line, the light rises steeply
  // within a few bands of it; frayed, the rise is spread over the fray's width. `at`: the steepest step between
  // neighbouring bands from just outside to 64 px inside.
  async function edge(page, name, png, side = 'left') {
    const geom = await page.evaluate(([n, side]) => {
      const h = window.__stage.probe, p = h.scene.getObjectByName(n), cam = h.composer.passes[0].camera, uv = p?.userData.uv
      if (!p || !uv) return null
      const pos = p.geometry.getAttribute('position'), c = document.querySelector('.stage canvas').getBoundingClientRect()
      const V = new p.position.constructor()
      const at = (k) => { V.fromBufferAttribute(pos, k).project(cam); return [c.left + (V.x + 1) / 2 * c.width, c.top + (1 - V.y) / 2 * c.height, V.z] }
      const border = [], inner = []
      const on = (q) => q[2] < 1 && q[0] >= c.left + 40 && q[0] <= c.right - 40 && q[1] >= c.top + 40 && q[1] <= c.bottom - 40
      for (let k = 0; k < pos.count; k++) {
        let a = uv[k * 2], b = uv[k * 2 + 1]
        if (side === 'top' || side === 'bottom') [a, b] = [b, a]
        if (side === 'right' || side === 'bottom') a = 1 - a
        if (b < 0.2 || b > 0.8) continue
        if (a < 0.003) border.push(at(k)); else if (a > 0.05 && a < 0.053) inner.push(at(k))
      }
      return { border: border.filter(on), inner: inner.filter(on), dpr: window.devicePixelRatio }
    }, [name, side])
    if (!geom || geom.border.length < 20 || !geom.inner.length) return { ratio: Infinity, why: 'no border found', n: geom?.border.length ?? 0 }
    const { w, h, l } = pngLuma(png), s = geom.dpr
    const mean = (a) => a.reduce((t, q) => [t[0] + q[0] / a.length, t[1] + q[1] / a.length], [0, 0])
    const b0 = mean(geom.border), i0 = mean(geom.inner), dl = Math.hypot(i0[0] - b0[0], i0[1] - b0[1]) || 1, dir = [(i0[0] - b0[0]) / dl, (i0[1] - b0[1]) / dl]
    const bands = []
    for (let t = -32; t < 96; t += 8) {
      let sum = 0, cnt = 0
      for (const [x, y] of geom.border) for (let d = t; d < t + 8; d += 1) {
        const px = Math.round((x + dir[0] * d) * s), py = Math.round((y + dir[1] * d) * s)
        if (px >= 0 && py >= 0 && px < w && py < h) { sum += l[py * w + px]; cnt++ }
      }
      bands.push(cnt ? sum / cnt : NaN)
    }
    // 8-px bands from 32 px outside (band 4 is [0, 8)): the steepest step between neighbouring bands from just outside
    // the line to 64 px inside (rc.2's own 5 % feather puts the visible end of the grains a few bands in)
    let at = 0
    for (let i = 3; i < 12; i++) if (Number.isFinite(bands[i]) && Number.isFinite(bands[i + 1])) at = Math.max(at, Math.abs(bands[i + 1] - bands[i]))
    return { at, bands, n: geom.border.length }
  }
  const edgeSay = (e) => e.why ? `${e.why} (${e.n} border grains)` : `steepest step ${e.at.toFixed(2)} (${e.n} border grains; 8-px bands from 32 px outside: ${e.bands.map((v) => v.toFixed(1)).join(' ')})`
  // the borders the gate holds to: the long edges, top and bottom, seen from the side as straight lines
  const SIDES = ['top', 'bottom']
  const sim = (a, b) => { const A = pngLuma(a), B = pngLuma(b); return ssim(A.l, B.l, A.w, A.h) }

  try {
    const poses = turnPoses()
    const k20 = poses.find((p) => p.yaw >= 20).k
    let mid = null, dropAt = null, at20 = null
    const want = {}   // frame k → the picture kept for a comparison
    // ---- 'seamless' (slide 3): the hand-over at the pose, then the turn
    let seam = null
    if (opt.only !== 'overlay') {
      console.log('   seamless (slide 3)')
      const S = await open(SLIDE.seamless)
      const h = await handOver(S)
      await keep('seamless-still.png', h.still)
      gate(h.ok, `seamless at the pose: SSIM ${h.ssim.toFixed(4)}, Δ luma ${h.d.toFixed(2)}`)
      const rows = []
      for (const p of poses) {
        // every frame through the cross-fade and 15 past it; then every 10th (and 20°, 38°): the turn alone
        if (dropAt != null && p.k > dropAt + 15 && p.k % 10 && p.k !== k20 && p.k !== poses.length - 1) continue
        await pose(S.page, p)
        const png = await shot(S.page)
        const st = await S.page.evaluate((n) => {
          const h = window.__stage.probe, o = h.overlay.getObjectByName(n), w = h.scene.getObjectByName(n + ':world')
          const ou = o?.material.uniforms, wu = w?.material.uniforms
          const no = o?.geometry.getAttribute('position').count ?? 0, nw = w?.geometry.getAttribute('position').count ?? 0
          // the grains drawn this frame: the overlay's kept share, the world's started ones (elements/takeover crossShares)
          const drawn = (o?.visible ? Math.ceil(ou.uKeep.value * no) : 0) + (w?.visible ? Math.ceil(Math.min(1, wu.uGrow.value) * nw) : 0)
          return { mix: ou?.uMix.value, keep: ou?.uKeep.value, grow: wu?.uGrow.value, depart: ou?.uDepart.value, ov: !!o?.visible, wv: !!w?.visible, wf: wu?.uFade.value, drawn, cap: Math.max(no, nw), pass: h.overlay.children.some((c) => c.visible) }
        }, S.name)
        rows.push({ ...p, ...st, luma: lumaOf(png) })
        const c = st.ov && st.wv ? 1 - st.mix : 0
        if (st.ov && c > 0 && (!mid || Math.abs(c - 0.5) < Math.abs(mid.c - 0.5))) { mid = { k: p.k, c }; want.mid = png }
        if (dropAt == null && !st.ov) { dropAt = p.k; want.drop = png; want.dropState = await S.page.evaluate(PAGE_STATE, S.name) }
        if (at20 == null && p.yaw >= 20) { at20 = p.k; want[20] = png }
        if (p.k === 0) want[0] = png
        if (p.k === poses.length - 1) want[38] = png
      }
      // the picture's border at 38° (the camera still there): no straight edge
      const e38 = {}
      for (const side of SIDES) e38[side] = await edge(S.page, S.name + ':world', want[38], side)
      seam = { rows, warnings: S.page.warnings, errors: S.page.errors }
      await S.ctx.close()
      for (const [k, f] of [[0, 'seamless-0.png'], ['mid', 'seamless-mid.png'], ['drop', 'seamless-drop.png'], [20, 'seamless-20.png'], [38, 'seamless-38.png']]) if (want[k]) await keep(f, want[k])
      if (opt.out) await writeFile(join(opt.out, 'luma.csv'), 'k,t,yaw,depart,overlay_mix,overlay_keep,world_grow,overlay_drawn,world_drawn,grains_drawn,luma\n' + rows.map((r) => [r.k, r.t.toFixed(2), r.yaw.toFixed(3), r.depart?.toFixed(4), r.mix?.toFixed(4), r.keep?.toFixed(4), r.grow?.toFixed(4), r.ov ? 1 : 0, r.wv ? 1 : 0, r.drawn, r.luma.toFixed(3)].join(',')).join('\n') + '\n')
      let step = 0, at = 0
      for (let i = 1; i < rows.length; i++) { if (rows[i].k !== rows[i - 1].k + 1) continue; const d = Math.abs(rows[i].luma - rows[i - 1].luma); if (d > step) { step = d; at = rows[i].k } }
      const xs = rows.filter((r) => r.ov && r.grow > 1e-4)
      const row = (k) => rows.find((r) => r.k === k)
      console.log(`     the turn: ${poses.length} frames at ${TURN.fps} fps over ${TURN.seconds} s to ${TURN.deg}° (${rows.length} taken: each through the cross-fade); cross-fade over frames ${xs[0]?.k}–${xs.at(-1)?.k} (${xs[0]?.yaw.toFixed(2)}°–${xs.at(-1)?.yaw.toFixed(2)}°), the overlay set dropped at frame ${dropAt} (${row(dropAt)?.yaw.toFixed(2)}°)`)
      console.log(`     mean luma: pose ${rows[0].luma.toFixed(2)}, half way (frame ${mid?.k}, c ${mid?.c?.toFixed(3)}) ${row(mid?.k)?.luma.toFixed(2)}, 20° ${row(at20)?.luma.toFixed(2)}, 38° ${rows.at(-1).luma.toFixed(2)}; largest step between consecutive frames ${step.toFixed(2)} (frames ${at - 1}→${at}, gate ≤ ${opt.maxStep})`)
      gate(step <= opt.maxStep, `a luma step of ${step.toFixed(2)} between frames ${at - 1} and ${at}`)
      gate(mid && dropAt != null, `the cross-fade did not run (half way ${JSON.stringify(mid)}, dropped at ${dropAt})`)
      const after = rows.filter((r) => dropAt != null && r.k >= dropAt)
      gate(after.every((r) => !r.ov && !r.pass), 'the overlay set is drawn after the cross-fade')
      gate(after.every((r) => r.wf === 1 && r.grow >= 1.2 - 1e-6), 'the world set is not whole after the cross-fade')
      seam.edge = e38
      const most = rows.reduce((a, r) => (r.drawn > a.drawn ? r : a), rows[0])
      console.log(`     grains drawn: at most ${most.drawn} (frame ${most.k}) of the ${most.cap} either set alone draws (the slide's budget counts that)`)
      gate(rows.every((r) => r.drawn <= r.cap + 2), `the two sets drew ${most.drawn} grains at frame ${most.k}, more than ${most.cap}`)
      gate(!seam.warnings.length, `'seamless' warned: ${seam.warnings.join('; ')}`)
      gate(!seam.errors.length, `page errors: ${seam.errors.join('; ')}`)
    }

    // ---- 'seamless' with the post chain off (the light mode, ?stage-post=off): the overlay drawn straight onto the
    // screen, its light a sum over the expected weight (rc.7: divided by the share of its grains kept). The turn's
    // frames through the cross-fade and 15 past it: no step over --max-step, and no frame darker (or brighter) than
    // both ends of the cross-fade by more than 1 (rc.6 dipped there: the thinning darkened the overlay on top of its share)
    if (seam && dropAt != null) {
      console.log('   seamless, post off (slide 3, ?stage-post=off)')
      const P = await open(SLIDE.seamless, 'stage-post=off')
      await P.page.waitForFunction((no) => { const h = window.__stage?.probe, p = h?.overlay?.getObjectByName('takeover:' + no); return p && p.visible && p.material.uniforms.uReveal.value >= 1 && !document.querySelector(`.slidev-page-${no} .stage-takeover .st-still`) }, P.no, { timeout: 90000, polling: 100 })
      await P.page.waitForTimeout(300)
      const lum = []
      for (const p of poses.slice(0, dropAt + 16)) { await pose(P.page, p); lum.push(lumaOf(await shot(P.page))) }
      let step = 0, at = 0
      for (let i = 1; i < lum.length; i++) { const d = Math.abs(lum[i] - lum[i - 1]); if (d > step) { step = d; at = i } }
      const lo = Math.min(lum[0], lum.at(-1)) - 1, hi = Math.max(lum[0], lum.at(-1)) + 1
      const worst = lum.reduce((a, v, i) => { const off = v < lo ? lo - v : v > hi ? v - hi : 0; return off > a.off ? { off, i, v } : a }, { off: 0, i: -1, v: 0 })
      const mn = Math.min(...lum), mi = lum.indexOf(mn)
      console.log(`     ${lum.length} frames: pose ${lum[0].toFixed(2)}, half way (frame ${mid.k}) ${lum[mid.k].toFixed(2)}, lowest ${mn.toFixed(2)} (frame ${mi}), frame ${lum.length - 1} ${lum.at(-1).toFixed(2)}; largest step ${step.toFixed(2)} (frames ${at - 1}→${at}, gate ≤ ${opt.maxStep}); outside the ends ±1 by at most ${worst.off.toFixed(2)}${worst.i >= 0 ? ` (frame ${worst.i})` : ''}`)
      if (opt.out) await writeFile(join(opt.out, 'luma-post-off.csv'), 'k,luma\n' + lum.map((v, i) => `${i},${v.toFixed(3)}`).join('\n') + '\n')
      gate(step <= opt.maxStep, `post off: a luma step of ${step.toFixed(2)} between frames ${at - 1} and ${at}`)
      gate(worst.off === 0, `post off: frame ${worst.i} at ${worst.v.toFixed(2)} is outside the cross-fade's ends (${lum[0].toFixed(2)}, ${lum.at(-1).toFixed(2)}) ±1`)
      gate(!P.page.errors.length, `post off: page errors: ${P.page.errors.join('; ')}`)
      await P.ctx.close()
    }

    // ---- 'overlay' (slide 2): the gate as rc.3 had it; and the overlay alone at the turn's half-way pose
    let overMid = null
    if (opt.only !== 'seamless') {
      console.log('   overlay (slide 2)')
      const O = await open(SLIDE.overlay)
      const h = await handOver(O)
      await keep('still.png', h.still); await keep('grains.png', h.grains)
      gate(h.ok, `overlay at the pose: SSIM ${h.ssim.toFixed(4)}, Δ luma ${h.d.toFixed(2)}`)
      if (mid) { await pose(O.page, poses[mid.k]); overMid = lumaOf(await shot(O.page)) }
      gate(!O.page.errors.length, `page errors: ${O.page.errors.join('; ')}`)
      await O.ctx.close()
    }

    // ---- 'world' (slide 4, look A): the same poses past the cross-fade, and half way
    if (seam) {
      console.log('   world (slide 4)')
      const W = await openWorld()
      const rows = seam.rows, out = []
      for (const [label, k] of [['past the cross-fade', dropAt], ['20°', at20], ['38°', poses.length - 1]]) {
        await pose(W.page, poses[k])
        const png = await shot(W.page)
        if (label === 'past the cross-fade') {
          await keep('world-drop.png', png)
          console.log(`     the pages past the cross-fade: 'seamless' ${JSON.stringify(want.dropState)}; 'world' ${JSON.stringify(await W.page.evaluate(PAGE_STATE, W.name))}`)
        }
        if (label === '20°') await keep('world-20.png', png)
        if (label === '38°') await keep('world-38.png', png)
        const s = sim(want[k === dropAt ? 'drop' : k === at20 ? 20 : 38], png)
        out.push(`${label} (frame ${k}, ${poses[k].yaw.toFixed(2)}°) SSIM ${s.toFixed(4)}`)
        gate(s >= opt.minWorld, `seamless vs world ${label}: SSIM ${s.toFixed(4)}`, k === dropAt ? GATE.past : null)
      }
      // the retry of the comparison past the cross-fade, when the flaky list names it (it did from 16 Dec 2026 until
      // issue #4's fix, openWorld's wait for the ambient): a fresh 'seamless' page turned frame by frame to where the
      // overlay set dropped, a fresh 'world' page at that pose, the same threshold
      remeasure[GATE.past] = async () => {
        const S = await open(SLIDE.seamless)
        let a, gone, sa, sb
        try {
          await handOver(S)
          for (const p of poses.slice(0, dropAt + 1)) await pose(S.page, p)
          a = await shot(S.page)
          gone = await S.page.evaluate((n) => !window.__stage.probe.overlay.getObjectByName(n)?.visible, S.name)
          sa = await S.page.evaluate(PAGE_STATE, S.name)
        } finally { await S.ctx.close() }
        const R = await openWorld()
        let b
        try { await pose(R.page, poses[dropAt]); b = await shot(R.page); sb = await R.page.evaluate(PAGE_STATE, R.name) } finally { await R.ctx.close() }
        console.log(`     retry, the pages: 'seamless' ${JSON.stringify(sa)}; 'world' ${JSON.stringify(sb)}`)
        await keep('retry-seamless-drop.png', a); await keep('retry-world-drop.png', b)
        const s = sim(a, b)
        console.log(`     retry: 'seamless' against 'world' past the cross-fade (frame ${dropAt}, ${poses[dropAt].yaw.toFixed(2)}°, the overlay set ${gone ? 'dropped' : 'still drawn'}) SSIM ${s.toFixed(4)} (gate ≥ ${opt.minWorld})`)
        return s >= opt.minWorld && gone ? null : `seamless vs world past the cross-fade, on retry: SSIM ${s.toFixed(4)}${gone ? '' : ', the overlay set still drawn'}`
      }
      console.log(`     'seamless' against 'world' at the same pose: ${out.join(', ')} (gate ≥ ${opt.minWorld})`)
      // the border at 38° on 'world' itself, and with the fray off (aFray 1: rc.5's border), the same frame else
      await pose(W.page, poses.at(-1))
      const frayed = await shot(W.page)
      await W.page.evaluate((n) => { const a = window.__stage.probe.scene.getObjectByName(n).geometry.getAttribute('aFray'); window.__fray = a.array.slice(); a.array.fill(1); a.needsUpdate = true }, W.name)
      await frames(W.page, 2)
      const bare = await shot(W.page)
      await keep('world-38-unfrayed.png', bare)
      for (const side of [...SIDES, 'left']) {
        const ew = await edge(W.page, W.name, frayed, side), eb = await edge(W.page, W.name, bare, side), es = seam.edge[side]
        const gated = SIDES.includes(side)
        console.log(`     the ${side} border at 38°: 'world' ${edgeSay(ew)}\n       'seamless' ${es ? edgeSay(es) : '(not measured)'}\n       the fray off (rc.5): ${edgeSay(eb)}${gated ? ` — gate ≤ ${opt.maxEdge} of it` : ' (reported: the bright core lies on it, and its bloom, light in the post chain, crosses it)'}`)
        if (gated) for (const [look, e] of [['world', ew], ['seamless', es]]) gate(e && e.at <= opt.maxEdge * eb.at, `'${look}' at 38°: the ${side} border's steepest step ${e?.at?.toFixed(2)} is over ${opt.maxEdge} of the unfrayed ${eb.at?.toFixed(2)}`)
      }
      await W.page.evaluate((n) => { const a = window.__stage.probe.scene.getObjectByName(n).geometry.getAttribute('aFray'); a.array.set(window.__fray); a.needsUpdate = true }, W.name)
      await pose(W.page, poses[mid.k])
      const worldMid = lumaOf(await shot(W.page))
      const m = rows[mid.k].luma
      if (overMid != null) {
        const lo = Math.min(overMid, worldMid), hi = Math.max(overMid, worldMid)
        console.log(`     half way (frame ${mid.k}, ${poses[mid.k].yaw.toFixed(2)}°): 'seamless' ${m.toFixed(2)}, 'overlay' alone ${overMid.toFixed(2)}, 'world' alone ${worldMid.toFixed(2)} (gate: between them, ±1)`)
        gate(m <= hi + 1 && m >= lo - 1, `half way the luma ${m.toFixed(2)} is not between the overlay's ${overMid.toFixed(2)} and the world's ${worldMid.toFixed(2)}`)
      }
      gate(!W.page.warnings.length, `'world' warned: ${W.page.warnings.join('; ')}`)
      gate(!W.page.errors.length, `page errors: ${W.page.errors.join('; ')}`)
      await W.ctx.close()
    }
    // STAGE_FLAKY_FORCE: a listed gate's first measure fails, whatever it measured
    for (const id of measured) if (force.get(id) && !fails.some((f) => f.id === id)) fails.push({ what: 'forced failure (STAGE_FLAKY_FORCE, attempt 1)', id })
    // the flaky list: when every gate that failed is listed (and can be measured again), each is measured once more
    const listed = (f) => f.id && flaky.active.has(f.id) && remeasure[f.id]
    let tried = 0, onRetry = []
    if (fails.length && fails.every(listed)) {
      for (const f of [...fails]) {
        const entry = flaky.active.get(f.id)
        const r = await withRetry(f.id, async (n) => (n === 1 ? f.what : remeasure[f.id]()), {
          active: flaky.active, force,
          onRetry: (e) => console.log(`   RETRY ${f.id} — on the flaky list (${entry.issue}, until ${entry.until}); the first measure: ${e}`),
        })
        tried++
        report(retryLine({ suite: 'fidelity', browser: 'chromium', scenario: f.id, entry, first: r.first, err: r.err }))
        if (r.err) f.what = `${r.err} (failed twice: on the flaky list, it fails the gate)`
        else { fails.splice(fails.indexOf(f), 1); onRetry.push(f.id) }
      }
    }
    for (const f of fails) console.log(`     ✗ ${f.what}`)
    console.log(`${fails.length ? 'FAIL' : 'PASS'} takeover-fidelity${onRetry.length ? ` (passed on retry: ${onRetry.join(', ')})` : ''}; ${retries(tried)}`)
    code = fails.length ? 1 : 0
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
