// Serve example/dist and assert, headless, on the browser and WebGL backend the
// tools get (lib/chromium.mjs: llvmpipe or a GPU where the machine has one,
// else SwiftShader; SLIDEV_STAGE_GL forces one):
//   1. the addon's global layers mounted the stage and the halo from the
//      headmatter `stage:` block alone, with the palette on <html>;
//   2. the world draws (frames advance) and the cover's title waits for the
//      hero to assemble;
//   3. a slide's `space:` frontmatter steers the camera (pose and station);
//   4. a click on a stop slide raises the HUD with the record, and the slide
//      steps back; leaving the slide clears it;
//   5. a covering clip (slidev-addon-videos' window events) rests the
//      renderer, and its leaving wakes it;
//   6. a form of grains gathers when the camera arrives at its station, and
//      not for a pose out in the open dust; grains streak during a flight
//      and only then; the dust takes a leaving clip's colour and lets it go;
//   7. the deck's own builder (example/setup/) stands in the world, and a
//      <StageCount for> follows the number its form shows as it builds;
//   8. window.__stage publishes the deck and settles;
//   9. nothing on the page threw;
//  10. slidev-stage-shots settles each frame: the camera has landed, the form
//      has gathered, the guard kept the full pixel ratio and dust, and a clean
//      deck exits 0; --changed keeps a frame whose public files were only
//      copied again (new times, the same bytes);
//  11. SIGTERM to the process that was started stops the whole run: the
//      browser and the lock's helper are gone, the report ends in a fatal
//      line, the exit is 143;
//  12. the fallback rehearsed (?stage-force, stage/diagnose.js): under
//      stage-force=no-webgl2 the reason is on <html>, the plate's chain is
//      exhausted at once (the example has no plates) and the living still
//      stands in, breathing; slidev-stage-shots --force says the fallback and
//      the layer on every report line;
//  13. under stage-force=reduced-motion the still stands alone; with
//      stage-motion=floor the world runs at its floor (world-floor) and a
//      pose change lands;
//  14. under stage-force=context-lost&stage-debug the world boots and its
//      live context is dropped past the last restore: the real handler takes
//      it down (context-lost on <html>, the living still in, one event whose
//      detail is the tier) and the panel names the forced reason and counts
//      the three losses;
//  16. a slide with `space.rest` rests the world within 1.5 s, the next wakes it;
//      a picture layer (ctx.layer, here space.layer) draws over the world, with
//      post on and off, and rests the paper grain while it shows;
//      a slide with `space.dip` holds the camera until the page is black, cuts
//      under it, lands its steps then, and marks html[data-stage-dip] down → hold → open.
//  17. the frame-rate guard: ?stage-guard=hold keeps the pixel ratio under slow
//      frames; slow frames step it down twice and, once gone, it steps back up.
//  15. a back-step holds the settled world: on a copy of the build with
//      synthetic plates (VP9 in MP4, as the test browser has no H.264), under
//      stage-force=no-webgl2, 1→2 replays 2's plate; 2→3 and back to 2, once
//      after 2's plate has ended and once mid-way, never reads `playing`, and
//      ends `held` (v0.8.2 read `playing` on a back-step at Innoday); 8→9 plays
//      the dip's black once, live, over 9's plate.
// Every assertion polls for the state it expects, so a slow runner is only slow.
import { mkdtemp, mkdir, rm, cp, readdir, utimes, readFile } from 'node:fs/promises'
import { readFileSync, readdirSync } from 'node:fs'
import { spawn, spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { serve, shoot, parseArgs, failedRequests, ARRIVAL_FRAMES } from '../bin/shots.mjs'
import { launch } from '../bin/lib/chromium.mjs'

const DIST = new URL('../example/dist', import.meta.url).pathname
const { server, port } = await serve(DIST)

let failures = 0
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'ok ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`)
  if (!ok) failures++
}

const launched = await launch({ tool: 'the stage smoke' })
const { browser } = launched
console.log(`     renderer: ${launched.renderer} (${launched.backend}, Chromium ${launched.version})`)
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
page.on('pageerror', (e) => { if (!/Wake Lock/i.test(e.message)) errors.push(e.message.slice(0, 200)) })
page.on('console', (m) => { if (m.type() === 'error' && !/Wake Lock|favicon/i.test(m.text())) errors.push(m.text().slice(0, 200)) })

const state = () => page.evaluate(() => {
  const html = document.documentElement
  const st = document.querySelector('.stage')
  const c = st?.querySelector('canvas.field')
  const cover = document.querySelector('.slidev-page[data-slidev-no="1"] .slidev-layout h1')
  const hud = st?.querySelector('.hud')
  const layout = document.querySelector('.slidev-page:not([style*="display: none"]) .slidev-layout')
  return {
    stage: html.dataset.stage ?? null,
    accent: html.style.getPropertyValue('--stage-accent'),
    mounted: !!st, ready: !!st?.classList.contains('ready'), staticBg: !!st?.classList.contains('static-bg'),
    frames: c?.__space?.frames ?? 0,
    at: st?.dataset.spaceAt ?? null, station: st?.dataset.spaceStation ?? null, paused: st?.dataset.spacePaused ?? null,
    atStation: st?.dataset.spaceAtStation ?? null, flights: Number(st?.dataset.flights || 0), assemblies: Number(st?.dataset.assemblies || 0),
    flying: !!st?.__space?.flying,
    streak: c?.__space?.field.material.uniforms.uStreak.value ?? null,
    tint: c?.__space?.field.material.uniforms.uTint.value.w ?? null,
    assembled: html.dataset.spaceAssembled ?? null,
    coverOpacity: cover ? Number(getComputedStyle(cover).opacity) : null,
    stop: html.dataset.spaceStop ?? null,
    hud: hud ? { name: hud.querySelector('.hud-name')?.textContent.trim(), rows: [...hud.querySelectorAll('dt')].map((d) => d.textContent.trim()) } : null,
    layoutOpacity: layout ? Number(getComputedStyle(layout).opacity) : null,
    halo: !!document.querySelector('.halo-layer canvas'),
    scrim: Number(st?.querySelector('.scrim')?.style.opacity ?? -1),
  }
})
const until = async (pred, timeout = 30000) => {
  const deadline = Date.now() + timeout
  let s = await state()
  while (!pred(s) && Date.now() < deadline) {
    await page.waitForTimeout(50)
    s = await state()
  }
  return s
}
const goto = (n) => page.evaluate((n) => { location.hash = `#/${n}` }, n)

await page.goto(`http://localhost:${port}/`, { waitUntil: 'load' })
await page.waitForSelector('.slidev-layout', { timeout: 60000 })

let s = await until((s) => s.ready && s.frames > 5)
check('the addon mounted the stage from the headmatter', s.mounted && s.stage === '1', JSON.stringify(s))
check('the world draws', s.ready && !s.staticBg && s.frames > 5, `ready=${s.ready} static=${s.staticBg} frames=${s.frames}`)
check('the palette is on <html>', s.accent === '#5b93ff', `--stage-accent=${s.accent}`)
check('the halo layer is mounted', s.halo)
check('the cover opens on the hero', s.at === 'wide' && s.station === 'hero', `at=${s.at} station=${s.station}`)

s = await until((s) => s.assembled === '1' && s.coverOpacity === 1, 60000)
check('the cover title lands with the assembly', s.assembled === '1' && s.coverOpacity === 1, `assembled=${s.assembled} opacity=${s.coverOpacity}`)
check('display layouts keep the world open', s.scrim === 0.15, `scrim=${s.scrim}`)

const built = s.assemblies
await goto(2)
s = await until((s) => s.at === '11.5,-2.6,0')
check('frontmatter steers the camera', s.at === '11.5,-2.6,0' && s.station === 'galaxy', `at=${s.at} station=${s.station}`)
check('frontmatter sets the scrim', s.scrim === 0.08, `scrim=${s.scrim}`)
check('a pose near a station is at it', s.atStation === 'galaxy', `atStation=${s.atStation}`)
check('the flight is announced', s.flights === 1, `flights=${s.flights}`)
s = await until((s) => s.flying && s.streak > 0.05, 20000)
check('grains streak while the camera flies', s.flying && s.streak > 0.05, `flying=${s.flying} streak=${s.streak}`)
s = await until((s) => !s.flying && s.assemblies > built && s.assembled === '1', 90000)
check('the form gathers on arrival', s.assemblies === built + 1 && s.assembled === '1', `assemblies ${built} → ${s.assemblies} assembled=${s.assembled}`)
check('no streak once the camera has landed', s.streak === 0, `streak=${s.streak}`)

await goto(3)
s = await until((s) => s.at === 'marks')
check('a stop slide starts on its pose', s.at === 'marks' && s.hud === null && s.stop === null, JSON.stringify(s))
await page.keyboard.press('ArrowRight')
s = await until((s) => s.hud !== null && s.layoutOpacity === 0, 60000)
check('a click flies to the stop and raises its record', s.at === 'first' && s.hud?.name === 'The first mark', JSON.stringify(s.hud))
check('the record shows its rows', JSON.stringify(s.hud?.rows) === JSON.stringify(['found', 'by', 'status']), JSON.stringify(s.hud?.rows))
check('the slide steps back behind the stop', s.stop === '1' && s.layoutOpacity === 0, `stop=${s.stop} opacity=${s.layoutOpacity}`)
await page.keyboard.press('ArrowRight')
s = await until((s) => s.hud?.name === 'The second mark', 60000)
check('the next click moves to the next stop', s.at === 'second' && s.hud?.name === 'The second mark', JSON.stringify(s.hud))
check('a record without rows lists its fields', (s.hud?.rows || []).includes('status') && !(s.hud?.rows || []).includes('id'), JSON.stringify(s.hud?.rows))

const beforeFar = s.assemblies
await goto(4)
s = await until((s) => s.at === 'far' && s.stop === null && s.hud === null)
check('leaving the slide clears the stop', s.stop === null && s.hud === null, JSON.stringify(s))
check('a named pose resolves to its station', s.at === 'far' && s.station === 'ring' && s.atStation === 'ring', `at=${s.at} station=${s.station} atStation=${s.atStation}`)
s = await until((s) => !s.flying && s.assemblies > beforeFar && s.assembled === '1', 90000)
check('the ring gathers on arrival', s.assemblies === beforeFar + 1, `assemblies ${beforeFar} → ${s.assemblies}`)
// the next slide stands at the same station: nothing is scattered and built again
await goto(5)
s = await until((s) => s.at === 'ring' && !s.flying, 60000)
check('a second pose at the same station leaves the form whole', s.assemblies === beforeFar + 1 && s.atStation === 'ring', `assemblies=${s.assemblies} atStation=${s.atStation}`)
// a pose out in the open dust is at no station
await page.evaluate(() => document.querySelector('.stage').__space.setPose({ at: [52, 30, -60], dist: 10 }))
s = await until((s) => s.atStation === '' && !s.flying, 60000)
check('a pose in the open dust is at no station', s.atStation === '' && s.assemblies === beforeFar + 1, `atStation=${JSON.stringify(s.atStation)} assemblies=${s.assemblies}`)
await page.keyboard.press('c')
await page.waitForTimeout(300)
s = await state()
check('`c` builds nothing out in the open', s.assemblies === beforeFar + 1, `assemblies=${s.assemblies}`)
await goto(4)
await until((s) => s.at === 'far' && !s.flying && s.assembled === '1', 90000)
const beforeC = (await state()).assemblies
await page.keyboard.press('c')
s = await until((s) => s.assemblies > beforeC)
check('`c` builds again what stands at the station', s.assemblies === beforeC + 1, `assemblies ${beforeC} → ${s.assemblies}`)
await until((s) => s.assembled === '1', 60000)

// --- the dust takes a colour and lets it go ------------------------------------------
await page.evaluate(() => window.dispatchEvent(new CustomEvent('slidev-videos:transition', { detail: { phase: 'leave', mode: 'dust', duration: 1700, color: [0.1, 0.2, 0.9] } })))
s = await until((s) => s.tint > 0.2)
check('the dust takes a leaving clip\'s colour', s.tint > 0.2, `tint=${s.tint}`)
s = await until((s) => s.tint === 0, 60000)
check('and lets it go', s.tint === 0, `tint=${s.tint}`)
await page.evaluate(() => window.dispatchEvent(new CustomEvent('slidev-videos:transition', { detail: { phase: 'leave', mode: 'fade', duration: 450, color: null } })))
await page.waitForTimeout(300)
s = await state()
check('a clip that only fades leaves no colour', s.tint === 0, `tint=${s.tint}`)

// --- a covering clip rests the world ----------------------------------------------
const cover = (covered, fit = 'cover') => page.evaluate(([covered, fit]) => {
  window.dispatchEvent(new CustomEvent('slidev-videos:cover', { detail: { covered, fit, src: 'x.mp4' } }))
}, [covered, fit])
await cover(true)
s = await until((s) => s.paused === '1')
const f0 = s.frames
await page.waitForTimeout(400)
s = await state()
check('a covering clip rests the renderer', s.paused === '1' && s.frames === f0, `paused=${s.paused} frames ${f0} → ${s.frames}`)
await cover(false)
s = await until((s) => s.paused === '0' && s.frames > f0)
check('the clip leaving wakes it', s.paused === '0' && s.frames > f0, `paused=${s.paused} frames=${s.frames}`)
await cover(true, 'contain')
await page.waitForTimeout(900)
s = await state()
check('a letterboxed clip does not rest the world', s.paused === '0', `paused=${s.paused}`)
await cover(false)

// --- a video transition stirs the dust (no throw, world keeps drawing) ---------------
const f1 = (await state()).frames
await page.evaluate(() => {
  window.dispatchEvent(new CustomEvent('slidev-videos:transition', { detail: { phase: 'enter', mode: 'dust', duration: 1400 } }))
  window.dispatchEvent(new CustomEvent('slidev-videos:transition', { detail: { phase: 'leave', mode: 'dust', duration: 1000 } }))
})
s = await until((s) => s.frames > f1 + 3)
check('a video transition stirs the dust', s.frames > f1 + 3, `frames ${f1} → ${s.frames}`)

// --- the deck's own builder, and a count that moves with it ----------------------------
await goto(6)
const counts = new Set()
const tally = () => page.evaluate(() => ({
  at: document.querySelector('.stage')?.dataset.spaceAt ?? null,
  flying: !!document.querySelector('.stage')?.__space?.flying,
  built: !!document.querySelector('.stage canvas.field')?.__space?.scene.getObjectByName('tally'),
  value: document.querySelector('.stage')?.__space?.value('grains') ?? null,
  count: document.querySelector('.slidev-page[data-slidev-no="6"] .stage-count')?.textContent ?? null,
}))
let t = await tally()
const until6 = Date.now() + 120000
while (!(t.at === 'tally' && !t.flying && t.value === 400 && t.count === '400') && Date.now() < until6) {
  if (t.count != null) counts.add(t.count)
  await page.waitForTimeout(50)
  t = await tally()
}
counts.add(t.count)
check('the deck\'s own builder stands in the world', t.built, `built=${t.built}`)
check('its form reports what it shows', t.value === 400, `value=${t.value}`)
const between = [...counts].filter((c) => Number(c) > 0 && Number(c) < 400)
check('the count moves with the form and lands with it', t.count === '400' && between.length > 0, `counts seen: ${[...counts].slice(0, 12).join(', ')}`)

// --- a form that starts late: the settle waits for the last form at a station -----------
// (the tally station holds `grains`, 3.2 s, and `late`, which sets out 4 s after
// assemble() and takes 5; "assembled" once came with the first to finish)
await goto(5)
await until((s) => s.at !== 'tally' && !s.flying)
await goto(6)
const late = await page.evaluate(async () => {
  const r = await window.__stage.settle({ min: 0.5, max: 120 })
  const sp = document.querySelector('.stage').__space
  return { settled: r.settled, engineSec: r.engineSec, grains: sp.value('grains'), late: sp.value('late') }
})
check('the settle waits for a form that starts late', late.settled && late.grains === 400 && late.late === 100, JSON.stringify(late))
// --- the probe -------------------------------------------------------------------------
const probe = await page.evaluate(() => {
  const s = window.__stage?.state()
  return s ? { version: window.__stage.version, total: s.total, aliases: !!window.__stage.space && !!window.__stage.probe } : null
})
check('window.__stage publishes the deck', probe?.version === 1 && probe.total === 10 && probe.aliases, JSON.stringify(probe))
await goto(3)
await until((s) => s.at === 'marks')
const ct = await page.evaluate(() => window.__stage.state().clicksTotal)
check('window.__stage counts a slide\'s clicks', ct === 2, `clicksTotal=${ct}`)
const settled = await page.evaluate(() => window.__stage.settle({ min: 0.5, max: 90 }))
check('window.__stage.settle resolves once the world stands still', settled.settled && settled.engineSec >= 0, JSON.stringify(settled))

// --- 16. a page picture rests the world (space.rest), a picture layer, a dip (space.dip) ----------------------
await goto(7)
await until((s) => s.at === '-26.5,-3.4,0' && !s.flying, 60000)
await goto(8)
s = await until((s) => s.paused === '1', 5000)
const restProbe = await page.evaluate(() => window.__stage.state().rest)
check('a rest slide rests the world', s.paused === '1' && restProbe === true, `paused=${s.paused} rest=${restProbe}`)
await goto(7)
s = await until((s) => s.paused === '0', 3000)
check('the next slide wakes it', s.paused === '0', `paused=${s.paused}`)
await until((s) => !s.flying, 60000)
// a picture layer: a red square at the camera's look point, drawn after the post chain; the middle pixel is red
// with post on and off, and the stage's grain rests while it shows
const layerRun = async (post) => page.evaluate(async (post) => {
  const sp = window.__stage.space, probe = window.__stage.probe
  sp.setPost(post)
  const L = sp.layer('smoke')
  const cam = sp.camera
  // three's classes from what the stage has made: a Mesh of a plane, its material a basic one
  const hi = probe.scene.children.find((o) => o.isMesh && o.geometry?.type === 'PlaneGeometry')   // the ground quad
  const quad = hi.clone()
  quad.material = hi.material.clone()
  quad.material.vertexShader = 'void main() { gl_Position = vec4(position.xy * 0.2, 0.0, 1.0); }'
  quad.material.fragmentShader = 'void main() { gl_FragColor = vec4(1.0, 0.0, 0.0, 1.0); }'
  quad.material.depthTest = false; quad.material.transparent = false; quad.material.needsUpdate = true
  quad.frustumCulled = false
  L.scene.add(quad)
  let on = true
  const tick = () => { if (on) { L.frame(); requestAnimationFrame(tick) } }
  tick()
  const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))))
  await frames(); await frames()
  const gl = probe.renderer.getContext()
  const px = new Uint8Array(4)
  await new Promise((r) => requestAnimationFrame(() => { gl.readPixels(Math.floor(gl.drawingBufferWidth / 2), Math.floor(gl.drawingBufferHeight / 2), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); r() }))
  const grain = document.querySelector('.stage .grain')?.className || ''
  on = false
  L.scene.remove(quad); quad.material.dispose(); L.release()
  await frames()
  const after = document.querySelector('.stage .grain')?.className || ''
  sp.setPost(true)
  return { px: [...px], grain, after, layers: probe.composer.passes.filter((p) => p.isPictureLayer).length }
}, post)
for (const post of [true, false]) {
  const r = await layerRun(post)
  check(`a picture layer draws over the world (post ${post ? 'on' : 'off'})`, r.px[0] > 200 && r.px[1] < 40 && r.px[2] < 40, JSON.stringify(r.px))
  check(`and rests the paper grain while it shows (post ${post ? 'on' : 'off'})`, /picture-on/.test(r.grain) && !/picture-on/.test(r.after) && r.layers === 0, JSON.stringify(r))
}
// the dip: camera samples from the slide's opening, the dip's marks and the step's landing, all in the page
await page.evaluate(() => {
  const sp = document.querySelector('.stage').__space, html = document.documentElement
  window.__dip = { marks: [], cam: [], stepAt: null, t0: performance.now() }
  new MutationObserver(() => window.__dip.marks.push([Math.round(performance.now() - window.__dip.t0), html.dataset.stageDip ?? null])).observe(html, { attributes: true, attributeFilter: ['data-stage-dip'] })
  window.addEventListener('slidev-stage:steps', (e) => { if (e.detail?.name === 'dipDemo' && e.detail.step === 1 && window.__dip.stepAt == null) window.__dip.stepAt = Math.round(performance.now() - window.__dip.t0) })
  const p0 = sp.camera.position.clone()
  const tick = () => { const t = performance.now() - window.__dip.t0; window.__dip.cam.push([Math.round(t), +sp.camera.position.distanceTo(p0).toFixed(4)]); if (t < 4000) requestAnimationFrame(tick) }
  location.hash = '#/9'
  requestAnimationFrame(tick)
})
await page.waitForTimeout(4500)
const dip = await page.evaluate(() => window.__dip)
const held = dip.cam.filter(([t]) => t < 400), moved = dip.cam.filter(([t]) => t > 1200)
check('a dip holds the camera while the page goes black', held.length > 0 && held.every(([, d]) => d < 1e-3), JSON.stringify(held.slice(0, 8)))
check('and cuts under the black', moved.length > 0 && moved.every(([, d]) => d > 1), JSON.stringify(moved.slice(0, 4)))
const marks = dip.marks.map(([, m]) => m).join(' ')
check('html[data-stage-dip] goes down, hold, open', marks === 'down hold open', JSON.stringify(dip.marks))
check('the slide\'s steps land when the page is black', dip.stepAt != null && dip.stepAt >= 400 && dip.stepAt < 1500, `step at ${dip.stepAt} ms`)
// S3: the same dip on slow frames (300 ms each, about 3 fps; the world's clock gains at most 83 ms a frame, so the cut
// on it came about a second after the black): the cut comes with the
// page's black, on the first frame after the 'hold' mark, not when the world's clock has counted `down`
await goto(7)
await until((s) => s.paused === '0' && !s.flying, 60000)
await page.evaluate(() => {
  const sp = document.querySelector('.stage').__space, html = document.documentElement
  window.__stage.frameDelay(300)
  window.__dip2 = { hold: null, cut: null, t0: performance.now() }
  new MutationObserver(() => { if (html.dataset.stageDip === 'hold' && window.__dip2.hold == null) window.__dip2.hold = performance.now() - window.__dip2.t0 }).observe(html, { attributes: true, attributeFilter: ['data-stage-dip'] })
  const p0 = sp.camera.position.clone()
  const tick = () => {
    const t = performance.now() - window.__dip2.t0
    if (window.__dip2.cut == null && sp.camera.position.distanceTo(p0) > 1) window.__dip2.cut = t
    if (t < 5000) requestAnimationFrame(tick)
  }
  location.hash = '#/9'
  requestAnimationFrame(tick)
})
await page.waitForTimeout(5500)
const dip2 = await page.evaluate(() => { window.__stage.frameDelay(0); return window.__dip2 })
check('on slow frames the dip cuts with the black, not on the world\'s clock', dip2.hold != null && dip2.cut != null && dip2.cut >= dip2.hold && dip2.cut - dip2.hold < 450, JSON.stringify(dip2))
await goto(8)
await until((s) => s.paused === '1', 5000)
const dipGone = await page.evaluate(() => document.documentElement.dataset.stageDip ?? null)
check('a slide without a dip clears the mark', dipGone === null, `data-stage-dip=${dipGone}`)
await goto(7)
await until((s) => s.paused === '0', 3000)

check('nothing on the page threw', errors.length === 0, errors.join(' | '))

// --- the fallback, rehearsed: ?stage-force (stage/diagnose.js) ------------------------------
// A fresh page each, on the same browser: the GL is there, the switch alone takes
// it away. Page errors only: the plate's 404 is a console error by design.
const forcedErrors = []
const forcedPage = async (query, viewport = { width: 1280, height: 720 }) => {
  const pg = await browser.newPage({ viewport })
  pg.on('pageerror', (e) => { if (!/Wake Lock/i.test(e.message)) forcedErrors.push(`${query}: ${e.message.slice(0, 200)}`) })
  await pg.addInitScript(() => { window.__fallbacks = []; window.addEventListener('slidev-stage:fallback', (e) => window.__fallbacks.push(e.detail)) })
  await pg.goto(`http://localhost:${port}/?${query}`, { waitUntil: 'load' })
  await pg.waitForSelector('.slidev-layout', { timeout: 60000 })
  return pg
}
const forcedState = (pg) => pg.evaluate(() => {
  const html = document.documentElement, st = document.querySelector('.stage'), living = st?.querySelector('.living')
  const probe = window.__stage?.state?.() ?? null
  return {
    fallback: html.dataset.stageFallback ?? null, layer: html.dataset.stageLayer ?? null, plate: html.dataset.stagePlate ?? null,
    rootFallback: st?.dataset.stageFallback ?? null, staticBg: !!st?.classList.contains('static-bg'),
    frames: st?.querySelector('canvas.field')?.__space?.frames ?? 0, at: st?.dataset.spaceAt ?? null,
    living: living?.dataset.living ?? null, livingFrames: Number(living?.dataset.frames || 0), livingCanvas: !!living?.querySelector('canvas'),
    plates: st ? st.querySelectorAll('.plate video').length : 0,
    probeLayer: probe?.layer ?? null, probePlate: probe?.plate ?? null, probeStatic: probe?.static ?? null,
    events: window.__fallbacks,
    search: location.search, hash: location.hash,
    debug: document.querySelector('pre.stage-debug')?.textContent ?? '',   // ?stage-debug's panel
  }
})
const untilForced = async (pg, pred, timeout = 30000) => {
  const deadline = Date.now() + timeout
  let s = await forcedState(pg)
  while (!pred(s) && Date.now() < deadline) {
    await pg.waitForTimeout(50)
    s = await forcedState(pg)
  }
  return s
}

// 12. no WebGL2, forced
const p12 = await forcedPage('stage-force=no-webgl2')
let f = await untilForced(p12, (s) => s.fallback === 'no-webgl2' && s.layer === 'living')
check('?stage-force=no-webgl2 falls back before the probe, the reason on <html> and the root', f.fallback === 'no-webgl2' && f.rootFallback === 'no-webgl2' && f.staticBg && f.frames === 0, JSON.stringify(f))
check('the query stays through the hash navigation', f.search === '?stage-force=no-webgl2' && /^#\/1/.test(f.hash), `${f.search} ${f.hash}`)
check('slidev-stage:fallback says the reason, that it was forced, and the plate it will try', f.events.length === 1 && f.events[0].reason === 'no-webgl2' && f.events[0].detail === 'forced' && f.events[0].layer === 'plate', JSON.stringify(f.events))
check('a deck with no plates drops to the living still, on <html> and in the probe', f.layer === 'living' && f.probeLayer === 'living' && f.plate === 'none' && f.probePlate === 'none', JSON.stringify(f))
const lf0 = f.livingFrames
f = await untilForced(p12, (s) => s.livingFrames > lf0 + 5)
check('the living still breathes (its canvas counts frames)', f.living === 'running' && f.livingCanvas && f.livingFrames > lf0 + 5, `living=${f.living} frames ${lf0} → ${f.livingFrames}`)
await p12.evaluate(() => { location.hash = '#/3' })
f = await untilForced(p12, (s) => /^#\/3/.test(s.hash) && s.layer === 'living')
check('a slide change under the fallback keeps the layer and the query', f.layer === 'living' && f.fallback === 'no-webgl2' && f.search === '?stage-force=no-webgl2', JSON.stringify(f))
await p12.close()

// 13. reduced motion, forced: respected by default, the world at its floor with stage-motion=floor
const p13r = await forcedPage('stage-force=reduced-motion')
f = await untilForced(p13r, (s) => s.fallback === 'reduced-motion' && s.layer === 'still')
check('?stage-force=reduced-motion respected: the still alone', f.fallback === 'reduced-motion' && f.layer === 'still' && f.staticBg && f.frames === 0 && !f.living && f.events[0]?.layer === 'still', JSON.stringify(f))
await p13r.close()
const p13 = await forcedPage('stage-force=reduced-motion&stage-motion=floor')
f = await untilForced(p13, (s) => s.layer === 'world-floor' && s.frames > 5)
check('?stage-force=reduced-motion&stage-motion=floor keeps the world, at its floor', f.layer === 'world-floor' && f.probeLayer === 'world-floor' && f.fallback === null && !f.staticBg && f.frames > 5 && f.events.length === 0, JSON.stringify(f))
await p13.evaluate(() => { location.hash = '#/2' })
f = await untilForced(p13, (s) => s.at === '11.5,-2.6,0', 60000)
check('a pose change lands on the floored world', f.at === '11.5,-2.6,0' && f.layer === 'world-floor', `at=${f.at} layer=${f.layer}`)
await p13.close()

// 14. context lost, forced: the world boots and its live context is dropped past the
// last restore, so the real handler (onContextLost) takes its final branch; with
// stage-debug the panel names the forced reason and counts the losses
const p14 = await forcedPage('stage-force=context-lost&stage-debug')
f = await untilForced(p14, (s) => s.fallback === 'context-lost' && s.layer === 'living' && s.plate === 'none' && /context lost 3×/.test(s.debug), 60000)
check('?stage-force=context-lost boots the world, loses it for good and falls back: the reason on <html> and the root, the living still in',
  f.fallback === 'context-lost' && f.rootFallback === 'context-lost' && f.layer === 'living' && f.probeLayer === 'living' && f.plate === 'none' && f.staticBg, JSON.stringify({ ...f, debug: undefined }))
check('the real handler took it down: one slidev-stage:fallback, its detail the tier, the plate tried first',
  f.events.length === 1 && f.events[0].reason === 'context-lost' && /^tier \d$/.test(f.events[0].detail) && f.events[0].layer === 'plate', JSON.stringify(f.events))
const panel = f.debug.split('\n')
check('the panel says the fallback was forced and counts the three losses',
  panel.some((l) => /^stage: fallback — context-lost \(tier \d\)$/.test(l)) && panel.some((l) => /^forced: context-lost — \?stage-force/.test(l)) && panel.some((l) => /^context lost 3× · shader errors 0$/.test(l)),
  panel.filter((l) => /^(stage|forced|context lost)/.test(l)).join(' | ') || '(no panel)')
await p14.close()
// 17. the frame-rate guard in a real browser (stage/guard.js, E1 and E2): ?stage-guard=hold keeps the pixel ratio under
// slow frames; without it, slow frames step it down twice, and once they are gone (__stage.frameDelay(0)) it steps back
// up to full. The step up wants windows of good frames, and a shared runner's rate is noise (CI's llvmpipe drew this
// page at 15, 12, 5.5 and 5 fps on four runs, and from 16 fps to 6 within a minute on a fifth). So the page runs the
// step up under a fixed 2 fps cap (__stage.maxFps) on every renderer: under a cap the guard's slow line is 0.8 x the
// cap (625 ms), so a page that draws at 1.6 fps or better has only good frames, however its rate wanders. Its rate is
// measured at the guard's second step, for the report and the skip below; every wait follows the cap. Locally the step up is always required. On CI only, a page that draws under 3 fps
// even so cannot be judged and is reported as skipped with its numbers: the step-up rule itself is held by the unit
// tests (test/guard-review.test.mjs, test/watchdog.test.mjs)
const guardOf = (pg) => pg.evaluate(() => { const s = window.__stage.state(); return { guard: s.guard, dpr: s.dpr, dust: s.dust, total: window.__stage.probe?.field?.geometry?.attributes?.position?.count ?? null, held: !!window.__stage.probe?.qualityHeld, mark: document.querySelector('.stage')?.dataset.stageGuard ?? null } })
const p17 = await forcedPage('stage-guard=hold&stage-frame-delay=40')
await p17.waitForFunction(() => (window.__stage?.state?.().frames ?? 0) > 5, null, { timeout: 60000 })
const g17a = await guardOf(p17)
await p17.waitForTimeout(12000)
const g17 = await guardOf(p17)
check('?stage-guard=hold keeps the pixel ratio and the dust under slow frames', g17.guard === 0 && g17.dpr === g17a.dpr && g17.dust === g17a.dust && g17.held, JSON.stringify({ before: g17a, after: g17 }))
await p17.close()
const p18 = await forcedPage('stage-tier=3', { width: 320, height: 180 })
await p18.waitForFunction(() => (window.__stage?.state?.().frames ?? 0) > 5, null, { timeout: 60000 })
const g18a = await guardOf(p18)
await p18.evaluate(() => window.__stage.frameDelay(100))   // 100 ms frames: past the uncapped slow line (25 ms), under the 1 s gap
const t18 = Date.now()
let g18 = g18a
while (g18.guard !== 2 && Date.now() - t18 < 90000) { await p18.waitForTimeout(250); g18 = await guardOf(p18) }
// (a slow page may have stepped down by itself before it was first read: the field's grain count is the reference)
check('slow frames step the guard down twice: half the dust', g18.guard === 2 && g18.mark === '2' && g18.dust === Math.floor(g18.total / 2), JSON.stringify({ before: g18a, after: g18, s: (Date.now() - t18) / 1000 }))
const down18 = g18
// the slow frames gone, the page's own rate at stage 2 (the guard cannot step up within 10 s of its step down), and
// the cap from it
await p18.evaluate(() => window.__stage.frameDelay(0))
const rate18 = (await p18.evaluate(() => window.__stage.fps(3))).fps
const cap18 = 2
await p18.evaluate((c) => window.__stage.maxFps(c), cap18)
// two steps up: the 10 s cool-down, then four good windows each (2 s of wall time, or a frame past it), with room
// to spare: x2 on 10 s and six windows a step
const within18 = 2 * (10 + 2 * 6 * (2 + 1 / cap18))
console.log(`     guard step up: the page draws ${rate18} fps at the guard's second step here; capped at ${cap18} fps, waiting ${within18.toFixed(0)} s at most`)
const t18b = Date.now()
while (g18.guard !== 0 && Date.now() - t18b < within18 * 1000) { await p18.waitForTimeout(250); g18 = await guardOf(p18) }
const name18 = 'once they are gone it steps back up to full: the pixel ratio and the dust back'
if (g18.guard === 0) check(name18, g18.mark === '0' && g18.dpr === 2 * down18.dpr && g18.dust === g18.total, `full again after ${((Date.now() - t18b) / 1000).toFixed(1)} s (cap ${cap18} fps; ${rate18} fps measured)`)
else {
  const end18 = (await p18.evaluate(() => window.__stage.fps(3))).fps
  const why = `not back (${JSON.stringify(g18)}) in ${within18.toFixed(0)} s; the page drew ${rate18} fps at stage 2, ${end18} fps at the end, under a ${cap18} fps cap`
  if (process.env.CI && end18 < 3) console.log(`skip ${name18} — ${why}: this runner draws too slowly to judge it here. The step-up rule is held by the unit tests (test/guard-review.test.mjs, test/watchdog.test.mjs); locally this check always runs`)
  else check(name18, false, why)
}
await p18.close()

check('nothing threw on a forced page', forcedErrors.length === 0, forcedErrors.join(' | '))

// 15. a back-step holds: plates on a copy of the build, every data-stage-plate value logged
const plated = await mkdtemp(join(tmpdir(), 'stage-plates-'))
await cp(DIST, plated, { recursive: true })
await mkdir(join(plated, 'videos'), { recursive: true })
const PLATE_S = 2
const made = [1, 2, 3, 4, 8, 9].map((n) => spawnSync(process.env.FFMPEG || 'ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `testsrc2=size=320x180:rate=25:duration=${PLATE_S}`,
  '-c:v', 'libvpx-vp9', '-b:v', '200k', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', join(plated, 'videos', `${String(n).padStart(2, '0')}-plate.mp4`)]).status)
check('synthetic plates made (ffmpeg with libvpx-vp9)', made.every((c) => c === 0), made.join(','))
const { server: plateServer, port: platePort } = await serve(plated)
const p15 = await browser.newPage({ viewport: { width: 1280, height: 720 } })
p15.on('pageerror', (e) => { if (!/Wake Lock/i.test(e.message)) forcedErrors.push(`plates: ${e.message.slice(0, 200)}`) })
// an init script runs before <html> exists: watch the document (there from the
// start) and its subtree, keeping <html>'s changes; observing documentElement threw,
// and the log stayed empty, so "never playing" held on any build
await p15.addInitScript(() => {
  window.__plateLog = []
  new MutationObserver((rs) => {
    for (const r of rs) if (r.target === document.documentElement) window.__plateLog.push({ hash: location.hash, slide: document.documentElement.dataset.stagePlateSlide ?? null, v: document.documentElement.dataset.stagePlate ?? null })
  }).observe(document, { attributes: true, subtree: true, attributeFilter: ['data-stage-plate', 'data-stage-plate-slide'] })
})
await p15.goto(`http://localhost:${platePort}/?stage-force=no-webgl2#/1`, { waitUntil: 'load' })
await p15.waitForSelector('.slidev-layout', { timeout: 60000 })
// each read names its slide (data-stage-plate-slide): right after a slide change the attribute still
// holds the slide before's state, and a wait that took it returned early (the back-step check flaked:
// slide 2's `held` read as slide 3's, and slide 3's `playing` then counted against the back-step to 2)
const plateNow = (slide) => p15.evaluate((n) => { const d = document.documentElement.dataset; return d.stagePlateSlide === String(n) ? (d.stagePlate ?? null) : null }, slide)
const untilPlate = async (want, slide, timeout = 20000) => {
  const deadline = Date.now() + timeout
  let v = await plateNow(slide)
  while (!want.includes(v) && Date.now() < deadline) { await p15.waitForTimeout(25); v = await plateNow(slide) }
  return v
}
const go = async (n) => { await p15.evaluate((k) => { location.hash = `#/${k}` }, n); await p15.waitForFunction((k) => document.querySelector('.stage')?.dataset && location.hash.startsWith(`#/${k}`), n) }
const since = () => p15.evaluate(() => window.__plateLog.length)
// slide's values logged since entry i
const valuesFrom = (i, slide) => p15.evaluate(([k, n]) => window.__plateLog.slice(k).filter((e) => e.slide === String(n)).map((e) => e.v), [i, slide])
const logFrom = (i) => p15.evaluate((k) => window.__plateLog.slice(k).map((e) => `${e.hash}/${e.slide}:${e.v}`).join(' '), i)

await untilPlate(['held', 'playing', 'none'], 1)
await go(2)
const played2 = await untilPlate(['playing'], 2)
check('a forward step 1→2 replays 2\'s plate (the browser plays the synthetic plate)', played2 === 'playing', String(played2))
// (a) back-step after 2's plate has ended
const ended2 = await untilPlate(['held'], 2, (PLATE_S + 6) * 1000)
await go(3)
await untilPlate(['playing', 'held'], 3)
let mark = await since()
await go(2)
const backA = await untilPlate(['held'], 2, 8000)
await p15.waitForTimeout(500)
let seen = await valuesFrom(mark, 2)
check('a back-step 3→2 after 2\'s plate ended holds: held, never playing', ended2 === 'held' && backA === 'held' && seen.length > 0 && !seen.includes('playing') && (await plateNow(2)) === 'held', `${ended2} → ${await logFrom(mark)}`)
// (b) back-step after leaving 2 mid-way (the Innoday case: the plate not at its end)
await go(1)
await untilPlate(['held', 'playing', 'loading'], 1)
await go(2)
await untilPlate(['playing'], 2)
await p15.waitForTimeout(PLATE_S * 250)
await go(3)
await untilPlate(['playing', 'held'], 3)
mark = await since()
await go(2)
const backB = await untilPlate(['held'], 2, 8000)
await p15.waitForTimeout(500)
seen = await valuesFrom(mark, 2)
check('a back-step 3→2 after leaving 2 mid-way holds: held, never playing', backB === 'held' && seen.length > 0 && !seen.includes('playing') && (await plateNow(2)) === 'held', await logFrom(mark))
// the dip's black in the fallback (rc.9): played once, live, over slide 9's plate, which does not carry it (a plate and a
// still are the world alone: lib/record-page.mjs STAGE_OVER_WORLD hides the black from the recorder and --stills)
await go(8)
await untilPlate(['playing', 'held'], 8)
const dipP = await p15.evaluate(async () => {
  const html = document.documentElement, marks = []
  new MutationObserver(() => marks.push(html.dataset.stageDip ?? null)).observe(html, { attributes: true, attributeFilter: ['data-stage-dip'] })
  location.hash = '#/9'
  await new Promise((r) => setTimeout(r, 800))
  const els = [...document.querySelectorAll('.stage-dip')], cs = els[0] && getComputedStyle(els[0])
  const black = { n: els.length, opacity: cs?.opacity ?? null, visibility: cs?.visibility ?? null, layer: html.dataset.stageLayer ?? null }
  await new Promise((r) => setTimeout(r, 1500))
  return { marks, black }
})
const plate9 = await untilPlate(['playing', 'held'], 9)
check('under the fallback a dip plays its black once, live, over the slide\'s plate', dipP.marks.join(' ') === 'down hold open' && dipP.black.n === 1 && dipP.black.visibility === 'visible' && Number(dipP.black.opacity) > 0.99 && dipP.black.layer === 'plate' && ['playing', 'held'].includes(plate9), JSON.stringify({ ...dipP, plate9 }))
await p15.close()
plateServer.close()
await rm(plated, { recursive: true, force: true })
check('nothing threw on the plated page', !forcedErrors.some((e) => e.startsWith('plates:')), forcedErrors.filter((e) => e.startsWith('plates:')).join(' | '))

// ---- every slide opened cold ------------------------------------------------------------------
// A slide reached directly (a link, a reload, a jump) is set up as one reached in order: the world
// draws, the step bus is the deck's at that slide (`steps:` frontmatter: slide 3 says demo 1, slide 5
// demo 2), and the frame is not black. MasterTalk's crossing slide was black opened directly.
const coldSteps = [0, 0, 1, 1, 2, 2, 2]
for (let n = 1; n <= coldSteps.length; n++) {
  const pc = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const coldErrors = []
  pc.on('pageerror', (e) => { if (!/Wake Lock/i.test(e.message)) coldErrors.push(e.message.slice(0, 200)) })
  pc.on('console', (m) => { if (m.type() === 'error' && !/Wake Lock|favicon/i.test(m.text())) coldErrors.push(m.text().slice(0, 200)) })
  await pc.goto(`http://localhost:${port}/#/${n}`, { waitUntil: 'load' })
  // (not .slidev-layout: opened past slide 1, the first one in the document is a hidden slide's)
  await pc.waitForFunction(() => (window.__stage?.state?.().frames ?? 0) > 20, null, { timeout: 60000 }).catch(() => {})
  const cold = await pc.evaluate(() => new Promise((done) => {
    const s = window.__stage.state()
    const c = document.querySelector('.stage canvas.field')
    // the canvas's light, read in the frame it was drawn (after the engine's own callback)
    requestAnimationFrame(() => {
      let light = -1
      try {
        const k = document.createElement('canvas'); k.width = 64; k.height = 36
        const g = k.getContext('2d'); g.drawImage(c, 0, 0, 64, 36)
        const d = g.getImageData(0, 0, 64, 36).data
        let sum = 0; for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2]
        light = sum / (d.length / 4) / 3
      } catch { /* no canvas */ }
      done({ slide: s.slide, layer: s.layer, frames: s.frames, steps: s.steps, at: s.at, light })
    })
  }))
  check(`slide ${n} opened cold: its own slide, the world, its steps, light`,
    cold.slide === n && cold.layer === 'world' && cold.frames > 20 && cold.steps?.demo === coldSteps[n - 1] && cold.light > 1 && !coldErrors.length,
    `${JSON.stringify(cold)}${coldErrors.length ? ` errors: ${coldErrors.join(' | ')}` : ''}`)
  await pc.close()
}

await browser.close()
server.close()

// --- slidev-stage-shots ------------------------------------------------------------------
// the two slides whose forms gather on arrival, from a cold start, on a copy
// of the build whose times the checks below may change
const out = await mkdtemp(join(tmpdir(), 'stage-shots-'))
const dist = join(out, 'dist'), shots = join(out, 'shots')
await cp(DIST, dist, { recursive: true })
const res = await shoot(parseArgs([dist, shots, '--slides', '2,4', '--changed', '--no-lock']), () => {})
const recs = res.records.filter((r) => r.png)
const brief = recs.map((r) => `${r.frame}: settled=${r.settled} ${r.settleMs} ms ${r.engineSec} engine-s flying=${r.flying} assembled=${r.assembled} dpr=${r.dpr} dust=${r.dust}/${r.dustTotal}`).join(' | ')
check('shots photographs both slides', recs.length === 2 && !res.fatal, res.fatal || brief)
check('shots settles every frame', recs.every((r) => r.settled), brief)
check('shots waits for the camera to land and the form to gather', recs.every((r) => !r.flying && r.assembled && r.station), brief)
check('shots lets --settle engine-seconds pass after the change', recs.every((r) => r.engineSec >= 6), brief)
check('shots keeps the full pixel ratio and dust', recs.every((r) => r.dpr === 1 && r.dust > 0 && r.dust === r.dustTotal), brief)
check('shots settles in seconds', recs.every((r) => r.settleMs < 20000), brief)
check('shots reads the text on screen', recs.every((r) => r.wordsOnScreen > 0 && r.textBoxes.every((b) => b.fontPx > 0 && b.lumMean != null)), brief)
check('shots exits 0 on a clean deck', res.code === 0, JSON.stringify(res.problems))
check('shots says the world stood under every frame', recs.every((r) => r.layer === 'world' && r.fallback === null), brief)
console.log(`     shots: ${res.renderer} (${res.backend})`)
// S2: shots of the dip slides, each reached from the slide before it: the black opened, the .stage-after-dip words
// shown (slide 10 holds its black 4 s: a shot taken on the engine's clock came out black, its words hidden)
const dipShot = await shoot(parseArgs([dist, join(out, 'dip'), '--slides', '8-10', '--no-lock']), () => {})
const dipBox = (no, re) => dipShot.records.find((r) => r.slide === no && r.png)?.textBoxes?.find((b) => re.test(b.text))
const dipBoxes = [dipBox(9, /Through black/), dipBox(9, /^to the ring$/), dipBox(10, /A long black/), dipBox(10, /^and back$/)]
check('shots of dip slides are not black and show their after-dip words', dipBoxes.every((b) => b && b.lumMean > 0.05) && !dipShot.fatal,
  JSON.stringify(dipShot.fatal ?? dipShot.records.filter((r) => r.slide > 8).map((r) => [r.slide, r.textBoxes?.map((b) => [b.text, b.lumMean])])))

// --probe: each slide's frames timed on arrival from the slide before, the GPU
// waited for after each; then one slow frame on purpose (--probe-hitch: the
// engine's frameDelay for the frame after the change), which the arrival's
// worst must show
const probed = await shoot(parseArgs([dist, join(out, 'probe'), '--probe', '--slides', '2,3', '--no-lock']), () => {})
const pfr = probed.records.map((r) => ({ slide: r.slide, fps: r.fps, frames: r.probe?.frames, error: r.error }))
const num = (x) => typeof x === 'number' && Number.isFinite(x)
check('shots --probe times every frame of each slide on arrival', probed.records.length === 2 && !probed.fatal && pfr.every(({ fps, frames: f }) => num(fps) && f
  && ['arrivalWorstMs', 'worstMs', 'p95Ms', 'n', 'arrivalN'].every((k) => num(f[k])) && f.n >= ARRIVAL_FRAMES && f.arrivalN >= ARRIVAL_FRAMES
  && f.arrivalWorstMs <= f.worstMs && f.p95Ms <= f.worstMs && f.sync === true) && pfr.every((r) => r.frames.from?.slide === r.slide - 1),
  probed.fatal || JSON.stringify(pfr))
const hitched = await shoot(parseArgs([dist, join(out, 'probe-hitch'), '--probe', '--slides', '3', '--probe-hitch', '250', '--no-lock']), () => {})
const hfr = hitched.records[0]?.probe?.frames
check('shots --probe sees one slow frame on arrival', !hitched.fatal && hfr?.hitchMs === 250 && hfr.arrivalWorstMs >= 250 && hfr.worstAt <= 2,
  hitched.fatal || JSON.stringify(hfr))

// --force: the same deck as a device without WebGL2 would show it; the report
// says the fallback and what stood in (the example has no plates and no stills:
// the living still alone). The plates' 404s are in the report and no failure
// under the living still (the stage asks for plates it may not have); the
// stills' 404s are failures, and the run exits 3 for those alone
const forced = await shoot(parseArgs([dist, join(out, 'forced'), '--slides', '2', '--force', 'no-webgl2', '--no-lock']), () => {})
const frs = forced.records.filter((r) => r.png)
check('shots --force photographs the fallback and says so on every line', frs.length === 1 && !forced.fatal && frs.every((r) => r.settled && r.fallback === 'no-webgl2' && r.layer === 'living'),
  forced.fatal || JSON.stringify(frs.map((r) => ({ frame: r.frame, settled: r.settled, fallback: r.fallback, layer: r.layer, http: (r.httpErrors || []).map((h) => `${h.status} ${h.url}`) }))))
const fhttp = frs.flatMap((r) => r.httpErrors || [])
const fplates = fhttp.filter((h) => h.local && h.status === 404 && /-plate\.mp4$/.test(new URL(h.url).pathname))
const fstills = fhttp.filter((h) => h.local && /\/stills\/\d+\.jpg$/.test(new URL(h.url).pathname))
const fcounted = frs.flatMap((r) => failedRequests(r))
check('shots --force reports the plates refused and counts the stills alone', fplates.length > 0 && fstills.length > 0 && fcounted.length === fstills.length && fcounted.every((h) => fstills.includes(h)) && forced.code === 3,
  `${fplates.length} plate(s), ${fstills.length} still(s), counted ${fcounted.map((h) => `${h.status} ${h.url}`).join(' | ')}, code ${forced.code}`)

// a rebuild copies public/ and writes _redirects again: new times, the same bytes
const later = new Date(Date.now() + 60000)
for (const e of await readdir(dist, { recursive: true, withFileTypes: true })) {
  if (e.isFile()) await utimes(join(e.parentPath, e.name), later, later)
}
const again = await shoot(parseArgs([dist, shots, '--slides', '2,4', '--changed', '--no-lock']), () => {})
check('--changed keeps frames whose files were only copied again', again.records.length === 2 && again.records.every((r) => r.unchanged) && again.code === 0,
  again.fatal || again.records.map((r) => `${r.frame}: unchanged=${!!r.unchanged}`).join(' | '))

// SIGTERM to the process that was started, while it photographs; it takes a
// lock of its own, so the lock's helper is part of what must go
const procs = () => {
  const out = new Map()
  for (const p of readdirSync('/proc').filter((p) => /^\d+$/.test(p))) {
    try {
      const s = readFileSync(`/proc/${p}/stat`, 'utf8'), f = s.slice(s.lastIndexOf(')') + 2).split(' ')
      out.set(Number(p), { state: f[0], ppid: Number(f[1]), start: f[19] })
    } catch { /* gone */ }
  }
  return out
}
const descendants = (root) => {
  const all = procs(), found = []
  const walk = (pid) => {
    for (const [p, v] of all) {
      if (v.ppid !== pid) continue
      let cmd = ''
      try { cmd = readFileSync(`/proc/${p}/cmdline`, 'utf8').split('\0')[0] } catch { /* gone */ }
      found.push({ pid: p, start: v.start, cmd })
      walk(p)
    }
  }
  walk(root)
  return found
}
const living = (list) => { const all = procs(); return list.filter(({ pid, start }) => all.get(pid)?.start === start && all.get(pid).state !== 'Z') }
const lock = join(out, 'lock'), sigOut = join(out, 'sig')
const run = spawn(process.execPath, [new URL('../bin/shots.mjs', import.meta.url).pathname, dist, sigOut, '--slides', '1-4', '--lock', lock],
  { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, SLIDEV_STAGE_SHOTS_LOCKED: '' } })
let runLog = ''
run.stdout.on('data', (d) => { runLog += d }); run.stderr.on('data', (d) => { runLog += d })
const exited = new Promise((ok) => run.on('exit', (code, signal) => ok({ code, signal })))
const waitFor = async (pred, ms) => { const t0 = Date.now(); while (!pred() && Date.now() - t0 < ms) await new Promise((r) => setTimeout(r, 100)); return pred() }
await waitFor(() => /booted/.test(runLog), 90000)
const tree = descendants(run.pid)
const browserUp = tree.some((p) => /chrom/i.test(p.cmd)) && tree.some((p) => /flock$/.test(p.cmd))
run.kill('SIGTERM')
const ended = await exited
await waitFor(() => living(tree).length === 0, 10000)
const left = living(tree)
const lockFree = await waitFor(() => spawnSync('flock', ['-n', lock, 'true']).status === 0, 5000)
const last = (await readFile(join(sigOut, 'shots.ndjson'), 'utf8').catch(() => '')).trim().split('\n').at(-1)
check('SIGTERM to the run stops all of it', browserUp && ended.code === 143 && !left.length && lockFree && JSON.parse(last || '{}').fatal === 'stopped by SIGTERM',
  `exit ${JSON.stringify(ended)}, ${tree.length} process(es) under it (browser and lock helper: ${browserUp}), ${left.length} left, lock ${lockFree ? 'free' : 'held'}, last line ${last}`)
for (const { pid } of left) { try { process.kill(pid, 'SIGKILL') } catch { /* gone */ } }

// ---- the recorder (rc.10): the event log, two takes, a partial take, on the events deck (example-lhcb/events.md, built
// with the example). Slide 2 sets the detector's step 1 for 1.5 world seconds after its opening (<StageSteps :at>); the
// flag's and the detector's grains are drawn after their data comes. Frames are compared by their pictures' hashes
// (the recorder's frameSha1); where two takes differ (a GPU that does not draw the same twice), by SSIM at frame 24.
{
  const EV = new URL('../example-lhcb/dist/events', import.meta.url).pathname
  const REC = new URL('../bin/record.mjs', import.meta.url).pathname
  const take = (dir, extra = []) => {
    const r = spawnSync(process.execPath, [REC, EV, dir, '--slides', '2', '--clicks', 'none', '--fps', '10', '--size', '640x360', '--hold', '0', '--max', '3', ...extra], { encoding: 'utf8', timeout: 900000 })
    if (r.status !== 0) return { error: `exit ${r.status}: ${(r.stderr || r.stdout || '').slice(-600)}` }
    return { seg: JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8')).segments.find((x) => x.slide === 2 && x.file) }
  }
  const evFile = join(out, 'rec-a', 'events.json')
  const a = take(join(out, 'rec-a'), ['--events', evFile])
  const list = a.seg ? JSON.parse(readFileSync(evFile, 'utf8')) : []
  const cross = list.find((e) => e.name === 'cross'), seg = a.seg
  // due 1.5 world s after the slide opened; on the first frame whose world reaches it (the world steps 1/fps a frame)
  const due = seg ? seg.opened + 1.5 : null
  const predicted = seg ? Math.ceil((due - seg.world0) * 10 - 1e-6) : null
  check('record --events: a crossing set for a world time lands on its predicted frame', !!cross && Math.abs(cross.world - due) < 1e-9 && cross.frame === predicted && Math.abs(cross.t - cross.frame / 10) < 1e-9,
    a.error || JSON.stringify({ due, predicted, cross, world0: seg?.world0, opened: seg?.opened, lead: seg?.lead }))
  check('record --events: the collision says start, cross and flyout, an array of { name, frame, t, world }', Array.isArray(list) && ['start', 'cross', 'flyout', 'bloom'].every((n) => list.some((e) => e.name === n && Number.isInteger(e.frame) && e.world != null)) && seg?.lead != null && seg.lead >= 0,
    JSON.stringify(list.map((e) => [e.name, e.frame, +e.world.toFixed(3)])) + ` lead ${seg?.lead}`)
  const b = take(join(out, 'rec-b'))
  let same = !!(seg && b.seg && seg.frameSha1?.length && seg.frameSha1.join() === b.seg.frameSha1.join()), how = 'pixels'
  if (seg && b.seg && !same) {
    // the frame at 2.4 s from each file, by SSIM
    const frame = (dir) => spawnSync('ffmpeg', ['-v', 'error', '-i', join(dir, seg.file), '-vf', 'select=eq(n\\,24)', '-frames:v', '1', '-f', 'image2pipe', '-vcodec', 'png', '-'], { maxBuffer: 1 << 26 }).stdout
    const { pngLuma, ssim } = await import('./takeover-fidelity.mjs')
    const x = pngLuma(frame(join(out, 'rec-a'))), y = pngLuma(frame(join(out, 'rec-b')))
    const v = ssim(x.l, y.l, x.w, x.h)
    same = v >= 0.999; how = `SSIM ${v.toFixed(4)} at frame 24 (the pictures' hashes differ)`
  }
  check('record: two takes with one seed are the same picture', same, b.error || how)
  const c = take(join(out, 'rec-c'), ['--from-frame', '10', '--to-frame', '14'])
  check('record --from-frame 10 --to-frame 14: frames 10-14 of the whole take', !!c.seg && c.seg.frames === 5 && c.seg.firstFrame === 10 && c.seg.lastFrame === 14 && !!seg && c.seg.frameSha1.join() === seg.frameSha1.slice(10, 15).join(),
    c.error || JSON.stringify({ frames: c.seg?.frames, first: c.seg?.firstFrame, last: c.seg?.lastFrame, part: c.seg?.frameSha1, whole: seg?.frameSha1?.slice(10, 15) }))
}

await rm(out, { recursive: true, force: true })
if (failures) { console.error(`${failures} smoke failure(s)`); process.exit(1) }
console.log('STAGE SMOKE PASS')
