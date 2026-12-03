// The venue suite: one scenario per failure a talk met on a venue's machine, run
// headless against the built venue deck (example/venue.md, `pnpm stage:build:venue`)
// on the browser and WebGL backend the tools get (bin/lib/chromium.mjs).
//
//   node scripts/venue.mjs [--only NAME]...     (--only is repeatable)
//
// scenario(name, { todo }, fn): a scenario marked `todo` is reported as TODO and
// never fails the run (it says whether it would fail, and why, or that it already
// passes: then the task that was to fix it removes `todo`). Exit 1 on any failure
// of a scenario that is not todo, 2 on a bad argument or a missing build.
//
// The deck's six slides are fixed, the scenarios name them: 1 cover, 2 world,
// 3 clip + the music's keys, 4 world with a plate, 5 music + clip, 6 end.
// Build order: `pnpm stage:build` (the example wipes example/dist), then `pnpm stage:build:venue`.
// The clips, the music and the plates are made here with ffmpeg (VP9/Opus: the
// test browser has no H.264/AAC) into a copy of the build, as smoke.mjs does.
import { mkdtemp, mkdir, rm, cp, access } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { serve } from '../bin/shots.mjs'
import { launch } from '../bin/lib/chromium.mjs'

const DIST = new URL('../example/dist/venue', import.meta.url).pathname
const VIEWPORT = { width: 1280, height: 720 }
const SCENARIO_MS = 180000

// ---- arguments ---------------------------------------------------------------------------
const only = []
const argv = process.argv.slice(2)
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--only' && argv[i + 1]) only.push(argv[++i])
  else if (argv[i].startsWith('--only=')) only.push(argv[i].slice(7))
  else { console.error(`unknown argument ${argv[i]}\nusage: node scripts/venue.mjs [--only NAME]...`); process.exit(2) }
}

// ---- the scenarios, registered below, run after the setup ---------------------------------
const scenarios = []
const scenario = (name, opts, fn) => scenarios.push({ name, todo: opts?.todo ?? null, fn })

// ---- the served copy of the build: clips, music and plates ---------------------------------
try { await access(join(DIST, 'index.html')) } catch {
  console.error('no venue build: run `pnpm stage:build:venue` first'); process.exit(2)
}
const served = await mkdtemp(join(tmpdir(), 'stage-venue-'))
await cp(DIST, served, { recursive: true })
await mkdir(join(served, 'videos'), { recursive: true })
await mkdir(join(served, 'audio'), { recursive: true })
const ffmpeg = (args) => spawnSync(process.env.FFMPEG || 'ffmpeg', ['-v', 'error', '-y', ...args]).status
const CLIP_S = 6
const made = [
  // the clips on slides 3 and 5, with sound; one file each, so a request names its slide
  ...['clip_venue.webm', 'clip_venue_b.webm'].map((f, k) => ffmpeg(['-f', 'lavfi', '-i', `testsrc2=size=640x360:rate=25:duration=${CLIP_S}`,
    '-f', 'lavfi', '-i', `sine=frequency=${220 * (k + 1)}:duration=${CLIP_S}`, '-c:v', 'libvpx-vp9', '-b:v', '300k', '-deadline', 'realtime', '-cpu-used', '8',
    '-pix_fmt', 'yuv420p', '-c:a', 'libopus', '-b:a', '32k', join(served, 'videos', f)])),
  // the music: a minute of a tone
  ffmpeg(['-f', 'lavfi', '-i', 'sine=frequency=330:duration=60', '-c:a', 'libopus', '-b:a', '32k', join(served, 'audio', 'venue.ogg')]),
  // plates for the world slides (slides 3 and 5 have clips: the clip is their picture)
  ...[1, 2, 4, 6].map((n) => ffmpeg(['-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=25:duration=4', '-c:v', 'libvpx-vp9', '-b:v', '200k',
    '-pix_fmt', 'yuv420p', '-movflags', '+faststart', join(served, 'videos', `0${n}-plate.mp4`)])),
]
if (!made.every((c) => c === 0)) {
  console.error(`ffmpeg (with libvpx-vp9 and libopus) failed: ${made.join(',')}`)
  await rm(served, { recursive: true, force: true }); process.exit(2)
}
const { server, port } = await serve(served)
const launched = await launch({ tool: 'the venue suite' })
const { browser } = launched
console.log(`     renderer: ${launched.renderer} (${launched.backend}, Chromium ${launched.version})`)

// ---- helpers the scenarios share ------------------------------------------------------------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function until(fn, timeoutMs, stepMs = 50) {
  const deadline = Date.now() + timeoutMs
  for (;;) {
    const v = await fn()
    if (v) return v
    if (Date.now() >= deadline) return null
    await sleep(stepMs)
  }
}
// Every media element that plays, every AudioContext and every setSinkId call, in the page:
// the music is an <audio> made by script, so the page cannot be asked for it in the DOM.
const SPIES = () => {
  window.__media = new Set()
  const play = HTMLMediaElement.prototype.play
  HTMLMediaElement.prototype.play = function (...a) { window.__media.add(this); return play.apply(this, a) }
  window.__sinks = []
  window.__contexts = []
  const AC = window.AudioContext
  if (AC) {
    const sink = AC.prototype.setSinkId
    if (sink) AC.prototype.setSinkId = function (id, ...r) { window.__sinks.push(id); return sink.call(this, id, ...r) }
    window.AudioContext = class extends AC { constructor(...a) { super(...a); window.__contexts.push(this) } }
  }
}
const opened = []   // every context a scenario made: the runner closes them all, however the scenario ended
const context = async () => { const c = await browser.newContext({ viewport: VIEWPORT }); opened.push(c); await c.addInitScript(SPIES)
  // VENUE_NO_SINKID=1: a browser without AudioContext.setSinkId (Safari), to see the context made again instead
  if (process.env.VENUE_NO_SINKID) await c.addInitScript(() => { delete AudioContext.prototype.setSinkId })
  return c }
const url = (hash, query = '') => `http://localhost:${port}/${query ? `?${query}` : ''}#${hash}`
async function open(ctx, hash, query = '') {
  const page = await ctx.newPage()
  page.errors = []
  page.on('pageerror', (e) => { if (!/Wake Lock/i.test(e.message)) page.errors.push(e.message.slice(0, 200)) })
  await page.goto(url(hash, query), { waitUntil: 'load' })
  await page.waitForFunction(() => window.__stage?.state?.().slide > 0, null, { timeout: 60000 })
  return page
}
const slideNo = (page) => page.evaluate(() => Number((location.hash.match(/(\d+)(?:\?.*)?$/) || [])[1] || 0))
const layer = (page) => page.evaluate(() => document.documentElement.dataset.stageLayer ?? null)
const waitLayer = (page, want, ms) => until(async () => (await layer(page)) === want, ms)
// what the venue hears: the clip (a video with sound), the music (an <audio>), as the page set them
const media = (page) => page.evaluate(() => {
  const all = [...(window.__media ?? [])].filter((e) => e.isConnected || e.tagName === 'AUDIO')
  const clip = all.find((e) => e.tagName === 'VIDEO' && !e.muted && e.isConnected)
  const music = all.find((e) => e.tagName === 'AUDIO')
  const pick = (e) => (e ? { volume: e.__nativeVolume ?? e.volume, paused: e.paused, muted: e.muted, t: e.currentTime } : null)
  return { clip: pick(clip), music: pick(music) }
})
const badge = (page) => page.evaluate(() => document.querySelector('.stage-sound-badge')?.textContent?.trim() ?? null)
const playing = async (page, what) => !!(await until(async () => { const m = (await media(page))[what]; return m && !m.paused && m.t > 0 }, 15000))
const need = (ok, msg) => { if (!ok) throw new Error(msg) }

// ---- the scenarios, in the table's order ----------------------------------------------------

scenario('no-webgl2-plays-plate', {}, async () => {
  const ctx = await context(), page = await open(ctx, '/4', 'stage-force=no-webgl2')
  try {
    need(await waitLayer(page, 'plate', 10000), `data-stage-layer is ${await layer(page)}, not plate`)
    const t = await until(() => page.evaluate(() => Math.max(0, ...[...document.querySelectorAll('.stage .plate video')].map((v) => v.currentTime))), 3000)
    need(t > 0, 'no plate video has currentTime > 0 within 3 s')
  } finally { await ctx.close() }
})

// CPU throttling does not slow GPU or llvmpipe frames, so the frames are made slow in the page:
// ?stage-frame-delay=120 busy-waits 120 ms per frame (stage/diagnose.js, space.js). The watchdog needs
// the frame guard's two steps first, then its window; the stage emits `slidev-stage:slow` and the plate
// stands within 3 s of that. The engine switches the watchdog off in an automated browser
// (navigator.webdriver), a venue's browser is not automated, so this page says it is not.
scenario('slow-hands-to-plate', {}, async () => {
  const ctx = await context()
  await ctx.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false })
    window.__slowAt = null
    window.addEventListener('slidev-stage:slow', () => { window.__slowAt = performance.now() })
  })
  const t0 = Date.now()
  let page
  try {
    page = await open(ctx, '/4', 'stage-frame-delay=120')
    const slowAt = await until(() => page.evaluate(() => window.__slowAt), Math.max(0, 30000 - (Date.now() - t0)), 100)
    const tSlow = (Date.now() - t0) / 1000
    need(slowAt, `no slidev-stage:slow within 30 s of entering the slide (layer ${await layer(page)})`)
    const got = await waitLayer(page, 'plate', 3000)
    const tPlate = (Date.now() - t0) / 1000
    console.log(`     slow-hands-to-plate: slow signal at ${tSlow.toFixed(1)} s, plate at ${tPlate.toFixed(1)} s (from entering the slide)`)
    need(got, `layer ${await layer(page)} 3 s after the slow signal`)
  } finally { await ctx.close() }
})

// Live mode only for now (modes arrive with the recorded key, which extends this).
// 40 s of idle on every slide is too slow for six slides in CI: 40 s once, on slide 5
// (the clip and the music, where an advance-on-end would have been), 8 s on the others
// (slide 3's clip is 6 s long, so its end falls inside).
scenario('no-advance-without-press', {}, async () => {
  const ctx = await context()
  try {
    for (let n = 1; n <= 6; n++) {
      const page = await open(ctx, `/${n}`)
      const idle = n === 5 ? 40000 : 8000
      await sleep(idle)
      const now = await slideNo(page)
      await page.close()
      need(now === n, `slide ${n} became ${now} after ${idle / 1000} s idle`)
    }
  } finally { await ctx.close() }
})

// What the venue hears, as the master control (stage/master-sound.js) sets it: a volume is what the page wrote
// times the level; a clip stops at what was written (above 100 % only the music is louder). `__nativeVolume` is
// what the element sounds at; `volume` reads what the page wrote.
const near = (a, b) => Math.abs(a - b) < 0.011
const hear = (m) => JSON.stringify({ clip: m.clip && m.clip.volume, music: m.music && m.music.volume })
scenario('master-keys-every-slide', {}, async () => {
  for (const n of [2, 3, 5]) {
    const ctx = await context(), page = await open(ctx, `/${n}`)
    try {
      need(await playing(page, 'music'), `slide ${n}: the music is not playing`)
      if (n !== 2) need(await playing(page, 'clip'), `slide ${n}: the clip is not playing`)
      await sleep(2500)   // the entry fades are over
      const full = await media(page)
      await page.keyboard.press('-')
      await sleep(600)
      const down = await media(page)
      need(await badge(page) === 'Sound 90 %', `slide ${n}: badge "${await badge(page)}", not "Sound 90 %" after -`)
      need(near(down.music.volume, full.music.volume * 0.9), `slide ${n}: music ${hear(full)} → ${hear(down)} on -, not 90 %`)
      if (n !== 2) need(near(down.clip.volume, full.clip.volume * 0.9), `slide ${n}: clip ${hear(full)} → ${hear(down)} on -, not 90 %`)
      await page.keyboard.press('+')
      await page.keyboard.press('+')
      await sleep(600)
      const up = await media(page)
      need(await badge(page) === 'Sound 110 %', `slide ${n}: badge "${await badge(page)}", not "Sound 110 %" after + +`)
      need(near(up.music.volume, Math.min(1, full.music.volume * 1.1)), `slide ${n}: music ${hear(full)} → ${hear(up)} at 110 %`)
      if (n !== 2) need(near(up.clip.volume, full.clip.volume), `slide ${n}: the clip is past what was written at 110 % (${hear(full)} → ${hear(up)})`)
      await page.keyboard.press('0')
      await sleep(600)
      const off = await media(page)
      need(await badge(page) === 'Sound off', `slide ${n}: badge "${await badge(page)}", not "Sound off"`)
      need((!off.clip || off.clip.volume === 0) && off.music.volume === 0, `slide ${n}: not silent on 0 (${hear(off)})`)
      await page.keyboard.press('+')
      await sleep(600)
      const back = await media(page)
      need(back.music.volume > 0 && (!back.clip || back.clip.volume > 0), `slide ${n}: + after 0 did not unmute (${hear(back)})`)
    } finally { await ctx.close() }
  }
})

// Slide 3 gives the keys to the music (`keys`) and its clip's own player is focused: one press, one step.
scenario('master-keys-reach-a-focused-clip', {}, async () => {
  const ctx = await context(), page = await open(ctx, '/3')
  try {
    need(await playing(page, 'clip'), 'the clip is not playing')
    await sleep(2500)
    const full = await media(page)
    await page.evaluate(() => { const v = document.querySelector('.slidev-page video'); v.setAttribute('tabindex', '0'); v.focus() })
    await page.keyboard.press('-')
    await sleep(600)
    const down = await media(page)
    need(near(down.clip.volume, full.clip.volume * 0.9), `the focused clip: ${hear(full)} → ${hear(down)} after one -, not exactly one step`)
  } finally { await ctx.close() }
})

scenario('presenter-keys-reach-audience', {}, async () => {
  const ctx = await context()
  try {
    const audience = await open(ctx, '/2'), presenter = await open(ctx, '/presenter/2')
    need(await playing(audience, 'music'), 'the audience music is not playing')
    const before = await media(audience)
    await presenter.keyboard.press('+')
    await sleep(800)
    const up = await media(audience)
    need(up.music.volume !== before.music.volume, `the audience music volume stayed ${before.music.volume} after + in the presenter`)
    await presenter.keyboard.press('0')
    await sleep(800)
    const off = await media(audience)
    need(off.music.volume === 0, `the audience music volume is ${off.music.volume} after 0 in the presenter`)
  } finally { await ctx.close() }
})

scenario('music-follows-output', {}, async () => {
  const ctx = await context(), page = await open(ctx, '/5')
  try {
    need(await playing(page, 'music'), 'the music is not playing')
    const before = await page.evaluate(() => ({ sinks: window.__sinks.length, contexts: window.__contexts.length, hasSink: !!AudioContext.prototype.setSinkId }))
    await page.evaluate(() => navigator.mediaDevices.dispatchEvent(new Event('devicechange')))
    const after = await until(async () => {
      const s = await page.evaluate(() => ({ sinks: [...window.__sinks], contexts: window.__contexts.length }))
      return (before.hasSink ? s.sinks.slice(before.sinks).includes('') : s.contexts > before.contexts) ? s : null
    }, 3000)
    need(after, before.hasSink ? 'setSinkId("") was not called after devicechange' : 'no new AudioContext after devicechange (no setSinkId)')
    need(!(await media(page)).music.paused, 'the music element paused')
  } finally { await ctx.close() }
})

// ?stage-force=stall boots the world and holds its frame loop for 1.5 s; the guard (a timer, stage/stall.js)
// has to see it. Like the watchdog it is off under navigator.webdriver, which this page says it is not.
scenario('stall-hands-to-plate', {}, async () => {
  const ctx = await context()
  await ctx.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }) })
  try {
    const control = await open(ctx, '/4')
    need(await waitLayer(control, 'world', 20000), 'the control world never stood')
    const tier = await control.evaluate(() => window.__stage?.tier ?? null)
    const forced = await open(ctx, '/4', 'stage-force=stall')
    const t0 = Date.now()
    need(await waitLayer(forced, 'plate', 3000), `layer ${await layer(forced)}, not plate, within 3 s of stage-force=stall`)
    console.log(`     stall-hands-to-plate: plate ${((Date.now() - t0) / 1000).toFixed(1)} s after the page opened on the held world`)
    const lower = await until(() => forced.evaluate((t) => (window.__stage?.tier === t + 1 ? true : null), tier), 10000)
    need(tier != null && lower, `the world was not rebuilt one tier lower (control tier ${tier}, forced ${await forced.evaluate(() => window.__stage?.tier ?? null)})`)
  } finally { await ctx.close() }
})

// The blank check's samples (space.readBlank) on a drawn frame: five pixels, not all white, not all transparent.
scenario('blank-sample-is-a-drawn-frame', {}, async () => {
  const ctx = await context()
  await ctx.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }) })   // sampling follows the watchdog gate
  const page = await open(ctx, '/4')
  try {
    need(await waitLayer(page, 'world', 20000), 'the world never stood')
    // the stage's own timer reads the sample (once): spy on what it reads
    await page.evaluate(() => { const sp = window.__stage.space, read = sp.readBlank.bind(sp); window.__samples = []; sp.readBlank = () => { const p = read(); if (p) window.__samples.push([...p]); return p } })
    const px = await until(() => page.evaluate(() => window.__samples[0] ?? null), 6000, 200)
    need(px && px.length === 20, `no five-pixel sample within 6 s (${JSON.stringify(px)})`)
    console.log(`     blank-sample-is-a-drawn-frame: samples ${JSON.stringify(px)}`)
    need(!px.every((v, i) => i % 4 === 3 ? v === 0 : false) && !(px.every((v, i) => (i % 4 === 3 ? true : v === 255))), `the sample reads blank: ${JSON.stringify(px)}`)
  } finally { await ctx.close() }
})

// The guard must read the tab's visibility: the loop is also held (rAF queued) while the tab is "hidden",
// so a guard that did not look would see a world without a frame for 3 s and stall it.
scenario('hidden-is-not-stall', {}, async () => {
  const ctx = await context()
  await ctx.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }) })
  const page = await open(ctx, '/4')
  try {
    need(await waitLayer(page, 'world', 20000), 'the world never stood')
    // Headless Chromium keeps every page `visible` (measured: bringToFront, Emulation.setFocusEmulationEnabled
    // and Page.setWebLifecycleState all leave visibilityState as it was), so the tab being hidden is
    // emulated in the page: visibilityState/hidden read hidden and visibilitychange fires, as a real
    // browser does for a tab that another tab covers. The other page is brought to front as well.
    const other = await ctx.newPage()
    await other.goto('about:blank')
    await other.bringToFront()
    await page.evaluate(() => {
      const hide = (h) => {
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') })
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => h })
        document.dispatchEvent(new Event('visibilitychange'))
      }
      const raf = window.requestAnimationFrame.bind(window), held = []
      let holding = false
      window.requestAnimationFrame = (cb) => (holding ? (held.push(cb), 0) : raf(cb))
      window.__setHidden = (h) => { holding = h; hide(h); if (!h) held.splice(0).forEach((cb) => raf(cb)) }
      window.__setHidden(true)
    })
    need((await page.evaluate(() => document.visibilityState)) === 'hidden', 'the deck tab did not become hidden')
    await sleep(3000)
    await page.evaluate(() => window.__setHidden(false))
    await page.bringToFront()
    await sleep(1500)
    need((await layer(page)) === 'world', `layer ${await layer(page)} after the tab was hidden for 3 s`)
  } finally { await ctx.close() }
})

scenario('pause-holds-music', {}, async () => {
  const ctx = await context(), page = await open(ctx, '/5')
  try {
    need(await playing(page, 'clip') && await playing(page, 'music'), 'the clip and the music are not both playing')
    await page.keyboard.press('p')
    await sleep(600)
    let m = await media(page)
    need(m.clip.paused && m.music.paused, `after P: clip paused ${m.clip.paused}, music paused ${m.music.paused}`)
    await page.keyboard.press('p')
    await sleep(600)
    m = await media(page)
    need(!m.clip.paused && !m.music.paused, `after P again: clip paused ${m.clip.paused}, music paused ${m.music.paused}`)
    // paused, then on to the next slide: the hold is let go, the music plays
    await page.keyboard.press('p')
    await sleep(600)
    m = await media(page)
    need(m.clip.paused && m.music.paused, `after P (again): clip paused ${m.clip.paused}, music paused ${m.music.paused}`)
    await page.keyboard.press('ArrowRight')
    await sleep(700)
    m = await media(page)
    need(!m.music.paused, 'the music stayed paused after leaving the slide with the clip paused')
  } finally { await ctx.close() }
})

scenario('next-clips-preloaded', { todo: 'Task 9' }, async () => {
  const ctx = await context(), page = await ctx.newPage()
  try {
    const seen = new Set()
    page.on('request', (r) => { const m = /(clip_venue_b?\.webm)/.exec(r.url()); if (m) seen.add(m[1]) })
    await page.goto(url('/2'), { waitUntil: 'load' })
    await page.waitForLoadState('load')
    const got = await until(() => seen.has('clip_venue.webm') && seen.has('clip_venue_b.webm'), 5000)
    need(got, `within 5 s of slide 2, requested: ${[...seen].join(', ') || 'none'}`)
  } finally { await ctx.close() }
})

scenario('recorded-key', { todo: 'Task 7' }, async () => {
  const ctx = await context(), page = await open(ctx, '/4')
  try {
    await page.keyboard.press('r')
    const rec = await until(async () => page.evaluate(() => document.documentElement.dataset.stageMode === 'recorded'), 3000)
    need(rec, 'html[data-stage-mode=recorded] did not appear on R')
    need(await waitLayer(page, 'plate', 3000), `slide 4 layer ${await layer(page)}, not plate, in recorded mode`)
    await page.keyboard.press('l')
    need(await until(async () => page.evaluate(() => document.documentElement.dataset.stageMode === 'live'), 3000), 'html[data-stage-mode=live] did not appear on L')
  } finally { await ctx.close() }
})

scenario('check-opens-on-key', { todo: 'Task 8' }, async () => {
  const ctx = await context(), page = await open(ctx, '/2')
  try {
    await page.keyboard.press('Shift+C')
    need(await page.waitForSelector('.stage-check', { state: 'visible', timeout: 5000 }).catch(() => null), '.stage-check did not open on Shift+C')
    const lines = await page.locator('.stage-check [data-check-line], .stage-check li').count()
    need(lines === 5, `${lines} result lines, not 5`)
    need(await page.locator('.stage-check [data-recommended]').count() > 0, 'no recommended mode shown')
    await page.keyboard.press('Escape')
    need(await page.locator('.stage-check').isHidden(), '.stage-check stayed open on Esc')
  } finally { await ctx.close() }
})

scenario('zip-parity', { todo: 'Task 9' }, async () => {
  throw new Error('the `slidev-videos venue` build does not exist yet')
})

// ---- run ---------------------------------------------------------------------------------
for (const n of only) if (!scenarios.some((s) => s.name === n)) {
  console.error(`no scenario ${n}; they are: ${scenarios.map((s) => s.name).join(', ')}`)
  await browser.close(); server.close(); await rm(served, { recursive: true, force: true }); process.exit(2)
}
let failures = 0
const counts = { pass: 0, todo: 0 }
for (const s of scenarios.filter((x) => !only.length || only.includes(x.name))) {
  const t0 = Date.now()
  let err = null
  opened.length = 0
  try {
    await Promise.race([s.fn(), new Promise((_, rej) => setTimeout(() => rej(new Error(`over ${SCENARIO_MS / 1000} s`)), SCENARIO_MS).unref())])
  } catch (e) { err = e.message ?? String(e) }
  await Promise.all(opened.map((c) => c.close().catch(() => {})))
  const secs = `${((Date.now() - t0) / 1000).toFixed(1)} s`
  if (s.todo) { counts.todo++; console.log(`TODO ${s.name} (${s.todo}) — ${err ? `would fail: ${err}` : 'passes already: remove its todo'} [${secs}]`) }
  else if (err) { failures++; console.log(`FAIL ${s.name} — ${err} [${secs}]`) }
  else { counts.pass++; console.log(`PASS ${s.name} [${secs}]`) }
}
console.log(`${counts.pass} passed, ${counts.todo} todo, ${failures} failed`)
await browser.close()
server.close()
await rm(served, { recursive: true, force: true })
process.exit(failures ? 1 : 0)
