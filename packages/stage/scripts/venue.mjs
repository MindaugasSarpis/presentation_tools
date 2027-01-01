// The venue suite: one scenario per failure a talk met on a venue's machine, run
// headless against the built venue deck (example/venue.md, `pnpm stage:build:venue`)
// on the browser and WebGL backend the tools get (bin/lib/chromium.mjs).
//
//   node scripts/venue.mjs [--only NAME]... [--browser chromium|webkit] [--repeat N]     (--only is repeatable)
//
// --repeat N runs each chosen scenario N times over, for a failure rate (a flaky scenario's, before and after its
// fix); a slow runner is near enough with the browser held to fewer cores (`taskset -c 0-1 node scripts/venue.mjs …`).
//
// --browser webkit runs the same scenarios in Playwright's WebKit (Safari's engine, what a Mac
// opens when Safari is opened by accident): it has no WebGL backend to choose, so use it for the
// scenarios that do not depend on the world (keys, modes, the check's no-WebGL path).
//
// scenario(name, { todo }, fn): a scenario marked `todo` is reported as TODO and
// never fails the run (it says whether it would fail, and why, or that it already
// passes: then the task that was to fix it removes `todo`). Exit 1 on any failure
// of a scenario that is not todo, 2 on a bad argument or a missing build.
//
// The deck's sixteen slides are fixed, the scenarios name them: 1 cover, 2 world, 3 clip + the music's keys, 4 world with a
// plate, 5 music + clip, 6 end, 7 and 8 for clip-controls-on-demand, 9 the takeover element (takeover-grains-and-plate),
// 10 a `layout: none` slide with a plate (plates-layout-none-keeps-its-plate), 11 the takeover's 'world' look (takeover-world-*),
// 12 its 'seamless' look, with a path that holds the pose for a minute (takeover-seamless-*), 13 a recorded clip
// slide whose music starts on the clip's 0 s (music-clip-at-on-arrival), 14 a second clipAt track, four minutes long, and
// no clip (music-cues-unlocked-on-first-press, music-loads-ahead-lazily), 15 music with a drop, a click's file, and a
// player that goes on the click (clip-flag-cleared-on-unmount, music-after-one-early-press), 16 a world slide whose
// first click changes the world and whose second brings only text (no-webgl2-click-plate, record-click-plates).
// Build order: `pnpm stage:build` (the example wipes example/dist), then `pnpm stage:build:venue`.
// The clips, the music and the plates are made here with ffmpeg (VP9 video, Opus audio: the
// test browser has no H.264/AAC) into a copy of the build, as smoke.mjs does.
import { mkdtemp, mkdir, rm, cp, access, writeFile, readFile, readdir, symlink, stat } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { createServer, request as httpRequest } from 'node:http'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { serve } from '../bin/shots.mjs'
import { launch, loadPlaywright } from '../bin/lib/chromium.mjs'
import { pngLuma, ssim } from './takeover-fidelity.mjs'
import { PLAYING_SEEN } from './venue-page.mjs'
import { readList, activeList, forcedFailures, withRetry, report, retryLine, warnAll, retries } from './flaky.mjs'
import { scratchDir } from './tmp.mjs'

const DIST = new URL('../example/dist/venue', import.meta.url).pathname
const VIEWPORT = { width: 1920, height: 1080 }   // what the decks are made for (owner, 3 Dec)
const SCENARIO_MS = 180000

// ---- arguments ---------------------------------------------------------------------------
const only = []
let browserName = 'chromium'
let repeat = 1
const argv = process.argv.slice(2)
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--only' && argv[i + 1]) only.push(argv[++i])
  else if (argv[i].startsWith('--only=')) only.push(argv[i].slice(7))
  else if (argv[i] === '--browser' && argv[i + 1]) browserName = argv[++i]
  else if (argv[i].startsWith('--browser=')) browserName = argv[i].slice(10)
  else if (argv[i] === '--repeat' && argv[i + 1]) repeat = Number(argv[++i])
  else if (argv[i].startsWith('--repeat=')) repeat = Number(argv[i].slice(9))
  else { console.error(`unknown argument ${argv[i]}\nusage: node scripts/venue.mjs [--only NAME]... [--browser chromium|webkit] [--repeat N]`); process.exit(2) }
}
if (!Number.isInteger(repeat) || repeat < 1) { console.error('--repeat is a whole number, 1 or more'); process.exit(2) }
if (!['chromium', 'webkit'].includes(browserName)) { console.error(`--browser is chromium or webkit, not ${browserName}`); process.exit(2) }
const WEBKIT = browserName === 'webkit'

// ---- the scenarios, registered below, run after the setup ---------------------------------
const scenarios = []
// stalls: the scenario makes the music stand (rc.11): its watch may say `stalled`. In any other, in Chromium, a `stalled` fails
const scenario = (name, opts, fn) => scenarios.push({ name, todo: opts?.todo ?? null, ms: opts?.ms ?? SCENARIO_MS, stalls: !!opts?.stalls, fn })

// ---- the served copy of the build: clips, music and plates ---------------------------------
try { await access(join(DIST, 'index.html')) } catch {
  console.error('no venue build: run `pnpm stage:build:venue` first'); process.exit(2)
}
const served = scratchDir('stage-venue-')
await cp(DIST, served, { recursive: true })
await mkdir(join(served, 'videos'), { recursive: true })
await mkdir(join(served, 'audio'), { recursive: true })
await mkdir(join(served, 'figures'), { recursive: true })
const ffmpeg = (args) => spawnSync(process.env.FFMPEG || 'ffmpeg', ['-v', 'error', '-y', ...args]).status
const CLIP_S = 6
const LONG_S = 40   // slide 7's clip: long enough for clip-controls-on-demand to seek 5 s each way
const made = [
  // the clips on slides 3 and 5, with sound; one file each, so a request names its slide
  ...['clip_venue.webm', 'clip_venue_b.webm'].map((f, k) => ffmpeg(['-f', 'lavfi', '-i', `testsrc2=size=640x360:rate=25:duration=${CLIP_S}`,
    '-f', 'lavfi', '-i', `sine=frequency=${220 * (k + 1)}:duration=${CLIP_S}`, '-c:v', 'libvpx-vp9', '-b:v', '300k', '-deadline', 'realtime', '-cpu-used', '8',
    '-pix_fmt', 'yuv420p', '-c:a', 'libopus', '-b:a', '32k', join(served, 'videos', f)])),
  ffmpeg(['-f', 'lavfi', '-i', `testsrc2=size=640x360:rate=25:duration=${LONG_S}`, '-f', 'lavfi', '-i', `sine=frequency=550:duration=${LONG_S}`, '-c:v', 'libvpx-vp9', '-b:v', '300k', '-deadline', 'realtime', '-cpu-used', '8',
    '-pix_fmt', 'yuv420p', '-c:a', 'libopus', '-b:a', '32k', join(served, 'videos', 'clip_venue_long.webm')]),
  // the music: a minute of a tone; slide 13's cue, another
  ffmpeg(['-f', 'lavfi', '-i', 'sine=frequency=330:duration=60', '-c:a', 'libopus', '-b:a', '32k', join(served, 'audio', 'venue.ogg')]),
  ffmpeg(['-f', 'lavfi', '-i', 'sine=frequency=440:duration=60', '-c:a', 'libopus', '-b:a', '32k', join(served, 'audio', 'venue_cue.ogg')]),
  // slide 14's cue: four minutes at 64 kbit/s (~1.9 MB), so a full load shows in the bytes; slide 15's click's file
  ffmpeg(['-f', 'lavfi', '-i', 'sine=frequency=495:duration=240', '-c:a', 'libopus', '-b:a', '64k', join(served, 'audio', 'venue_cue2.ogg')]),
  ffmpeg(['-f', 'lavfi', '-i', 'sine=frequency=660:duration=20', '-c:a', 'libopus', '-b:a', '32k', join(served, 'audio', 'venue_click.ogg')]),
  ffmpeg(['-f', 'lavfi', '-i', 'sine=frequency=770:duration=20', '-c:a', 'libopus', '-b:a', '32k', join(served, 'audio', 'venue_drop.ogg')]),
  // slide 15's player: a file of its own, so a scenario can hold its fetch without touching slide 7's
  ffmpeg(['-f', 'lavfi', '-i', `testsrc2=size=640x360:rate=25:duration=${LONG_S}`, '-c:v', 'libvpx-vp9', '-b:v', '300k', '-deadline', 'realtime', '-cpu-used', '8',
    '-pix_fmt', 'yuv420p', join(served, 'videos', 'clip_venue_slow.webm')]),
  // slide 9's frame (the takeover's still): dark ground, bright structure, as a clip's last frame is
  ffmpeg(['-f', 'lavfi', '-i', 'mandelbrot=size=960x540', '-frames:v', '1', join(served, 'figures', 'venue_last.png')]),
  // plates for the world slides (slides 3 and 5 have clips: the clip is their picture), the takeover's (9, 11, 12), the layout-less slide's (10)
  // and slide 16's, with a plate of its first click (its second brings only text: none)
  ...[1, 2, 4, 6, 9, 10, 11, 12, 16].map((n) => ffmpeg(['-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=25:duration=4', '-c:v', 'libvpx-vp9', '-b:v', '200k',
    '-pix_fmt', 'yuv420p', '-movflags', '+faststart', join(served, 'videos', `${String(n).padStart(2, '0')}-plate.mp4`)])),
  ffmpeg(['-f', 'lavfi', '-i', 'testsrc=size=320x180:rate=25:duration=4', '-c:v', 'libvpx-vp9', '-b:v', '200k',
    '-pix_fmt', 'yuv420p', '-movflags', '+faststart', join(served, 'videos', '16-c1-plate.mp4')]),
]
if (!made.every((c) => c === 0)) {
  console.error(`ffmpeg (with libvpx-vp9 and libopus) failed: ${made.join(',')}`)
  await rm(served, { recursive: true, force: true }); process.exit(2)
}
const { server, port } = await serve(served)
// A second server in front of the first, whose files a scenario slows or holds (`shaping.rules`: { re, bps, cutAt,
// unlessCookie, down } against the path; a request that carries the cookie `unlessCookie` comes whole, or while down()
// is true has its connection closed (shaping.refused counts them): bps bytes a second; past byte `cutAt` of the file no more comes, the response held open for good;
// a request for the file's last 256 KB, a demuxer's look at its cues, comes whole). It counts the bytes it sent of each shaped file (`shaping.sent`), so a scenario can
// tell a file asked for in full from one asked for its first bytes. A scenario's pages open on it with `root = SHAPED`.
const shaping = { rules: [], sent: new Map(), open: new Set() }
const shapedServer = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  let rule = shaping.rules.find((r) => r.re.test(path))
  if (rule?.unlessCookie && (req.headers.cookie || '').split(/;\s*/).includes(rule.unlessCookie)) {
    // `down` (rc.11 review): while it says so, such a request gets no answer but a closed connection (the line down)
    if (rule.down?.()) { shaping.refused = (shaping.refused || 0) + 1; req.socket.destroy(); return }
    rule = null
  }
  if (rule && process.env.VENUE_SHAPE_LOG) console.log(`     shaped: ${path} ${req.headers.range || '(whole)'}`)
  const up = httpRequest({ host: '127.0.0.1', port, path: req.url, method: req.method, headers: req.headers }, (u) => {
    if (!rule) { res.writeHead(u.statusCode, u.headers); u.pipe(res); return }
    res.writeHead(u.statusCode, { ...u.headers, 'cache-control': 'no-store' })   // each request comes here, never from the cache
    const parts = []
    u.on('data', (c) => parts.push(c))
    u.on('end', () => {
      const body = Buffer.concat(parts)
      let at = Number((/bytes (\d+)-/.exec(u.headers['content-range'] || '') || [])[1] || 0), off = 0, timer = 0
      const total = Number((/\/(\d+)$/.exec(u.headers['content-range'] || '') || [])[1] || body.length)
      const cutAt = rule.cutAt != null && at < total - 256 * 1024 ? rule.cutAt : null   // a look at the file's last 256 KB (a WebM's cues) comes whole
      shaping.open.add(res)
      const stop = () => { clearTimeout(timer); shaping.open.delete(res) }
      res.on('close', stop)
      const step = Math.max(1024, Math.round((rule.bps || 1e9) / 20))
      const pump = () => {
        if (res.destroyed) return stop()
        if (off >= body.length) { stop(); res.end(); return }
        let n = Math.min(step, body.length - off)
        if (cutAt != null) n = Math.min(n, Math.max(0, cutAt - at))
        if (n <= 0) return   // held: no more, no end
        const more = res.write(body.subarray(off, off + n)); off += n; at += n
        shaping.sent.set(path, (shaping.sent.get(path) || 0) + n)
        if (more) timer = setTimeout(pump, 50); else res.once('drain', () => { timer = setTimeout(pump, 50) })   // a reader that stops reading gets no more
      }
      pump()
    })
  })
  up.on('error', () => res.destroy())
  req.pipe(up)
})
await new Promise((ok) => shapedServer.listen(0, '127.0.0.1', ok))
const SHAPED = `http://localhost:${shapedServer.address().port}/`
const shape = (...rules) => { shaping.rules = rules; shaping.sent.clear(); shaping.refused = 0 }
const unshape = () => { shaping.rules = []; for (const r of shaping.open) r.destroy(); shaping.open.clear() }
const sentOf = (name) => [...shaping.sent].filter(([p]) => p.endsWith(name)).reduce((a, [, n]) => a + n, 0)
let browser
if (WEBKIT) {
  browser = await loadPlaywright('the venue suite').webkit.launch({ timeout: 60000 })
  console.log(`     browser: WebKit ${browser.version()}`)
} else {
  const launched = await launch({ tool: 'the venue suite' })
  browser = launched.browser
  console.log(`     renderer: ${launched.renderer} (${launched.backend}, Chromium ${launched.version})`)
}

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
  // a media element's setSinkId and load (stage/sound-status.js followMedia)
  window.__elSinks = []; window.__reloads = 0
  const elSink = HTMLMediaElement.prototype.setSinkId
  if (elSink) HTMLMediaElement.prototype.setSinkId = function (id, ...r) { window.__elSinks.push(id); return elSink.call(this, id, ...r) }
  const load = HTMLMediaElement.prototype.load
  HTMLMediaElement.prototype.load = function (...a) { if (this.dataset?.stageMusic && !this.paused) window.__reloads++; return load.apply(this, a) }
  const AC = window.AudioContext
  if (AC) {
    const sink = AC.prototype.setSinkId
    if (sink) AC.prototype.setSinkId = function (id, ...r) { window.__sinks.push(id); return sink.call(this, id, ...r) }
    window.AudioContext = class extends AC { constructor(...a) { super(...a); window.__contexts.push(this) } }
  }
  // the check's tone (StageCheck.vue): every oscillator started, at its frequency
  window.__tones = []
  if (window.OscillatorNode) {
    const start = OscillatorNode.prototype.start
    OscillatorNode.prototype.start = function (...a) { window.__tones.push(this.frequency.value); return start.apply(this, a) }
  }
}
const opened = []   // every context a scenario made: the runner closes them all, however the scenario ended
let closed = false  // the runner closed its list: a scenario that timed out and still makes a context closes it at once
// (rc.11 review) the music's watch on healthy playback: each page's `stalled` count, read as its context closes. A
// scenario that does not make the music stand fails on one in Chromium (WebKit's own stall is real: CI 22 Dec 2026)
const STALLS = () => globalThis[Symbol.for('slidev-addon-stage/music')]?.m?.stalls ?? 0
const stallsSeen = []
const context = async () => { const c = await browser.newContext({ viewport: VIEWPORT }); opened.push(c)
  const close = c.close.bind(c)
  c.close = async (...a) => {
    for (const p of c.pages()) {
      const n = await Promise.race([p.evaluate(STALLS).catch(() => 0), sleep(2000).then(() => 0)])
      if (n) stallsSeen.push(`${p.url().replace(/^.*#/, '#')}: ${n}`)
    }
    return close(...a)
  }
  if (closed) { await c.close().catch(() => {}); throw new Error('the scenario was over: its context is closed') }
  await c.addInitScript(SPIES)
  // VENUE_NO_SINKID=1: a browser without AudioContext.setSinkId (Safari), to see the context made again instead
  if (process.env.VENUE_NO_SINKID) await c.addInitScript(() => { delete AudioContext.prototype.setSinkId })
  return c }
// Slidev's own wake lock (vueuse useWakeLock, requested on a press) is refused in headless browsers: Chromium says
// 'Wake Lock …', WebKit 'NotAllowedError: Permission was denied' as an unhandled rejection whose stack is in the vue chunk
// (CI run 47379748913: not a play(); every play() in the build has its catch). Neither says anything about the deck.
const WAKE_LOCK = /Wake Lock|NotAllowedError: Permission was denied/i
// what the scenarios open: the served build, or (zip-parity) the unzipped venue bundle's index.html over file://
let root = `http://localhost:${port}/`
const url = (hash, query = '') => `${root}${query ? `?${query}` : ''}#${hash}`
async function open(ctx, hash, query = '') {
  const page = await ctx.newPage()
  page.errors = []
  page.on('pageerror', (e) => { if (!WAKE_LOCK.test(e.message)) page.errors.push(e.message.slice(0, 200) + (WEBKIT ? ` @ ${String(e.stack || '').replace(/\s+/g, ' ').slice(0, 400)}` : '')) })
  await page.goto(url(hash, query), { waitUntil: 'load' })
  await page.waitForFunction(() => window.__stage?.state?.().slide > 0, null, { timeout: 60000 })
  return page
}
const slideNo = (page) => page.evaluate(() => Number((location.hash.match(/(\d+)(?:\?.*)?$/) || [])[1] || 0))
const layer = (page) => page.evaluate(() => document.documentElement.dataset.stageLayer ?? null)
const waitLayer = (page, want, ms) => until(async () => (await layer(page)) === want, ms)
// the world up and two frames of it drawn (the first frames link the shaders: on llvmpipe one long task), within ms
const worldDrawn = async (page, ms = 60000) => {
  const t0 = Date.now()
  if (!(await waitLayer(page, 'world', ms))) return false
  const left = Math.max(1000, ms - (Date.now() - t0))
  return page.evaluate((left) => new Promise((done) => { setTimeout(() => done(false), left); requestAnimationFrame(() => requestAnimationFrame(() => done(true))) }), left)
}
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
// The plate index (public/plates.json, stage/fallback.js) of the plates made above. The served build has none, so every
// scenario sees the rule of a deck without one (plates asked for by the slide's page); a scenario that wants the index's
// rule serves it to its context (withIndex). A file:// page (zip-parity) is not routed: it reads the sidecar's.
const VENUE_INDEX = { version: 1, plates: [
  ...[1, 2, 4, 6, 9, 10, 11, 12, 16].map((n) => ({ slide: n, click: 0, file: `${String(n).padStart(2, '0')}-plate.mp4`, seconds: 4, fingerprint: null })),
  { slide: 16, click: 1, file: '16-c1-plate.mp4', seconds: 4, fingerprint: null },
] }
const withIndex = (ctx) => ctx.route(/\/plates\.json(\?|$)/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(VENUE_INDEX) }))
// the plate files a context asks for, as NN or NN-cK
const platesAsked = (ctx) => { const asked = []; ctx.on('request', (r) => { const m = r.url().match(/\/(\d\d(?:-c\d+)?)-plate\.mp4/); if (m) asked.push(m[1]) }); return asked }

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

// A tier the machine lowered stays (Stage.vue liveTier): slow at tier 0 (pinned, ?stage-tier=0, with the slow frames of
// slow-hands-to-plate) → the world built again at tier 1 → R floors it at 3 → L builds it again at 1, not at 0. Each
// rebuild says its tier (`slidev-stage:rebuilt`). The frames stay slow: L's world is read as soon as it is built.
scenario('slow-then-recorded-keeps-tier', {}, async () => {
  const ctx = await context()
  await ctx.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false })
    window.__rebuilt = []
    window.addEventListener('slidev-stage:rebuilt', (e) => window.__rebuilt.push(e.detail?.tier))
  })
  try {
    const page = await open(ctx, '/4', 'stage-tier=0&stage-frame-delay=120')
    const rebuilt = (n) => until(() => page.evaluate((k) => (window.__rebuilt.length >= k ? window.__rebuilt.slice() : null), n), 40000, 100)
    let r = await rebuilt(1)
    need(r && r[0] === 1, `no rebuild at tier 1 after the slow frames (rebuilds ${JSON.stringify(r)}, tier ${await page.evaluate(() => window.__stage?.tier)})`)
    await page.keyboard.press('r')
    r = await rebuilt(2)
    need(r && r[1] === 3, `R did not floor the world at 3 (rebuilds ${JSON.stringify(r)})`)
    await page.keyboard.press('l')
    r = await rebuilt(3)
    const lt = await page.evaluate(() => window.__stage.liveTier)
    console.log(`     slow-then-recorded-keeps-tier: rebuilds ${JSON.stringify(r)}, liveTier ${lt}`)
    need(r && r[2] === 1, `L built the world at tier ${r && r[2]}, not at 1, the tier the machine lowered it to (rebuilds ${JSON.stringify(r)})`)
  } finally { await ctx.close() }
})

// Every mode (stage/modes.js): nothing advances a slide by itself, whatever ends under it (a clip, the plate,
// the music). 40 s of idle on slides 3 and 5 (a clip and the music each: an advance-on-end would have been there,
// and slide 3's clip is 6 s long), 8 s on the others. The three modes run side by side, each in its own context
// (the mode is set the way a window restoring it finds it: the store's localStorage entry, stage/modes.js).
const inMode = (ctx, mode) => ctx.addInitScript((m) => { try { localStorage.setItem('slidev-stage:mode', `${m}|${Date.now()}`) } catch { /* blocked */ } }, mode)
scenario('no-advance-without-press', { ms: 300000 }, async () => {
  await Promise.all(['live', 'recorded', 'light'].map(async (mode) => {
    const ctx = await context()
    await inMode(ctx, mode)
    for (let n = 1; n <= 6; n++) {
      const page = await open(ctx, `/${n}`)
      need(await page.evaluate(() => document.documentElement.dataset.stageMode) === mode, `slide ${n}: the mode is not ${mode}`)
      const idle = n === 5 || n === 3 ? 40000 : 8000
      await sleep(idle)
      const now = await slideNo(page)
      await page.close()
      need(now === n, `${mode}: slide ${n} became ${now} after ${idle / 1000} s idle`)
    }
  }))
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
    // the same outputs (a camera, an input): no badge; an output that came (the page's listing gains one): the
    // badge names it (stage/master-sound.js, stage/sound.js watchOutputs)
    await sleep(600)
    need(!/^Sound( output|:)/.test(await badge(page) || ''), `a devicechange with the same outputs showed "${await badge(page)}"`)
    await page.evaluate(() => {
      const md = navigator.mediaDevices, real = md.enumerateDevices.bind(md)
      md.enumerateDevices = async () => [...await real(), { kind: 'audiooutput', deviceId: 'venue-hdmi', groupId: 'venue-hdmi', label: 'Venue HDMI' }]
      md.dispatchEvent(new Event('devicechange'))
    })
    need(await until(async () => (await badge(page)) === 'Sound: Venue HDMI', 2000), `the output badge reads "${await badge(page)}", not "Sound: Venue HDMI"`)
    // (rc.10, stage/sound-status.js) the playing music moved too: setSinkId('') on its element, or, without one
    // (WebKit), the element loaded again and playing on from where it was, not from its top
    const moved = await until(() => page.evaluate(() => {
      const m = [...window.__media].find((e) => e.tagName === 'AUDIO' && e.dataset.stageMusic && !e.paused)
      if (!m) return null
      if (HTMLMediaElement.prototype.setSinkId) return (window.__elSinks || []).includes('') ? 'setSinkId' : null
      return (window.__reloads || 0) > 0 && m.currentTime > 1 ? 'reloaded' : null
    }), 5000)
    need(moved, `the playing music did not follow the new output (${await page.evaluate(() => JSON.stringify({ sinks: window.__elSinks || [], reloads: window.__reloads || 0 }))})`)
    need(await until(async () => (await page.evaluate(() => document.querySelector('.stage-sound-badge')?.style.opacity)) === '0', 2500), 'the output badge did not go after 1.4 s')
  } finally { await ctx.close() }
})

// ?stage-force=stall boots the world and, once the stall guard's grace after a boot is over (4 s: a hiccup right after
// a boot or a resume is not a stall), holds its frame loop for 2.5 s; the guard (a timer, stage/stall.js) has to see
// it. The hold says when it starts (`slidev-stage:stall-hold`); the plate stands within 3 s of that. Like the
// watchdog the guard is off under navigator.webdriver, which this page says it is not.
scenario('stall-hands-to-plate', {}, async () => {
  const ctx = await context()
  await ctx.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false })
    window.__holdAt = null; window.__stallAt = null; window.__plateAt = null   // performance.now() of each
    window.addEventListener('slidev-stage:stall-hold', () => { window.__holdAt = performance.now() })
    window.addEventListener('slidev-stage:stall', () => { window.__stallAt = performance.now() })
    // when the plate first stands, read in the page every 20 ms (no round trip in the time)
    const seen = setInterval(() => { if (document.documentElement?.dataset.stageLayer === 'plate') { window.__plateAt = performance.now(); clearInterval(seen) } }, 20)
  })
  try {
    const control = await open(ctx, '/4')
    need(await waitLayer(control, 'world', 20000), 'the control world never stood')
    const tier = await control.evaluate(() => window.__stage?.tier ?? null)
    // the control world goes before the forced one boots: two worlds at 1920 × 1080 on CI's llvmpipe slowed the
    // forced boot past the 3 s (run 47092721737)
    await control.close()
    const forced = await open(ctx, '/4', 'stage-force=stall')
    need(await until(() => forced.evaluate(() => window.__holdAt), 30000, 100), 'the forced hold never started (no slidev-stage:stall-hold within 30 s)')
    need(await until(() => forced.evaluate(() => window.__plateAt), 4000, 50), `layer ${await layer(forced)}, not plate, within 4 s of the hold`)
    const t = await forced.evaluate(() => ({ plate: window.__plateAt - window.__holdAt, stall: window.__stallAt == null ? null : window.__stallAt - window.__holdAt }))
    console.log(`     stall-hands-to-plate: stall ${t.stall == null ? '?' : (t.stall / 1000).toFixed(1)} s, plate ${(t.plate / 1000).toFixed(1)} s after the hold started`)
    need(t.stall != null && t.stall > 0, `the stall was not read after the hold started (${JSON.stringify(t)})`)
    need(t.plate > 0, `the plate stood before the hold (${JSON.stringify(t)}): the world was not what stood`)
    need(t.plate <= 3000, `the plate stood ${(t.plate / 1000).toFixed(1)} s after the hold started, not within 3 s`)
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
    // (the guard reads none in its grace, the first 4 s after the boot)
    const px = await until(() => page.evaluate(() => window.__samples[0] ?? null), 9000, 200)
    need(px && px.length === 20, `no five-pixel sample within 9 s (${JSON.stringify(px)})`)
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

// P on a clip holds the music with it; P again lets it go. Held, then on to another music slide (3 → 2): the hold
// is let go there and the music plays. Opened at /3, so slide 3's soundtrack is the first mounted.
scenario('pause-holds-music', {}, async () => {
  const ctx = await context(), page = await open(ctx, '/3')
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
    // paused, then on to another music slide: the hold is let go, the music plays
    await page.keyboard.press('p')
    await sleep(600)
    m = await media(page)
    need(m.clip.paused && m.music.paused, `after P (again): clip paused ${m.clip.paused}, music paused ${m.music.paused}`)
    await page.keyboard.press('ArrowLeft')
    need(await until(async () => (await slideNo(page)) === 2, 3000), `ArrowLeft did not go to slide 2 (on ${await slideNo(page)})`)
    await sleep(2500)
    m = await media(page)
    need(!m.music.paused && m.music.volume > 0, `on slide 2 (music) after leaving slide 3 with its clip paused: music paused ${m.music.paused}, volume ${m.music.volume}`)
  } finally { await ctx.close() }
})

// Held with its clip, then on to a slide with no soundtrack (5 → 6): the music goes as it would have, whichever
// soundtrack's watcher runs first. Opened at /3: slide 3's soundtrack is the first mounted, so the page-wide watch
// that fades the music out on a slide without one is its, and runs before slide 5's leave (the order the bug needed).
scenario('pause-then-silent-slide', {}, async () => {
  const ctx = await context(), page = await open(ctx, '/3')
  try {
    need(await playing(page, 'music'), 'the music is not playing on slide 3')
    await sleep(3500)   // every slide mounted (Slidev mounts the rest after 3 s)
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')
    need(await until(async () => (await slideNo(page)) === 5, 3000), `two ArrowRights did not reach slide 5 (on ${await slideNo(page)})`)
    // slide 5's own clip (media() names the first clip that played, slide 3's)
    const clip5 = () => page.evaluate(() => { const v = document.querySelector('.slidev-page-5 .video-player video'); return v ? { paused: v.paused, t: v.currentTime } : null })
    need(await until(async () => { const c = await clip5(), x = await media(page); return c && !c.paused && c.t > 0 && x.music && !x.music.paused }, 15000),
      `slide 5: the clip and the music are not both playing (clip ${JSON.stringify(await clip5())}, music ${JSON.stringify((await media(page)).music)})`)
    await page.keyboard.press('p')
    await sleep(600)
    let m = await media(page)
    need((await clip5()).paused && m.music.paused, `after P: clip paused ${(await clip5()).paused}, music paused ${m.music.paused}`)
    await page.keyboard.press('ArrowRight')
    need(await until(async () => (await slideNo(page)) === 6, 3000), `ArrowRight did not go to slide 6 (on ${await slideNo(page)})`)
    await sleep(2500)
    m = await media(page)
    need(m.music.paused || m.music.volume === 0, `slide 6 has no soundtrack, 2.5 s on: music paused ${m.music.paused}, volume ${m.music.volume}`)
  } finally { await ctx.close() }
})

// The player's look-ahead attaches the clips of the next three slides. A player ahead of the current slide asks
// with preload="metadata" until the current slide's clip has loaded, then "auto" (no <link rel=preload as=video>:
// Chrome and Edge fetch nothing for it). On a slide with no clip the next clips are asked for at once.
const links = (page) => page.evaluate(() => document.querySelectorAll('link[rel=preload][as=video]').length)
scenario('next-clips-preloaded', {}, async () => {
  const ctx = await context(), page = await ctx.newPage()
  try {
    const seen = new Map()   // clip -> { dest, at } of its first request
    const t0 = Date.now()
    page.on('request', (r) => { const m = /(clip_venue(?:_b)?\.webm)/.exec(r.url()); if (m && !seen.has(m[1])) seen.set(m[1], { dest: r.headers()['sec-fetch-dest'] || r.resourceType(), at: Date.now() - t0 }) })
    await page.goto(url('/2'), { waitUntil: 'load' })
    const got = await until(() => seen.has('clip_venue.webm') && seen.has('clip_venue_b.webm'), 5000)
    need(got, `within 5 s of slide 2, requested: ${[...seen.keys()].join(', ') || 'none'}`)
    need(await links(page) === 0, 'a <link rel=preload as=video> is in the page')
    await page.close()
    // slide 3 holds a clip that is slow to come (6 s): slide 5's player waits at metadata, then goes on to auto
    const slow = await ctx.newPage()
    await slow.route(/localhost.*clip_venue\.webm/, async (r) => { await sleep(6000); await r.continue().catch(() => {}) })
    await slow.goto(url('/3'), { waitUntil: 'load' })
    const log = await slow.evaluate(() => new Promise((done) => {
      const t0 = performance.now(), out = { first: null, auto: null, loaded: null }
      const tick = () => {
        const next = document.querySelector('.slidev-page-5 video'), cur = document.querySelector('.slidev-page-3 video')
        const now = performance.now() - t0
        if (next && out.first === null) out.first = next.preload
        if (next && next.preload === 'auto' && out.auto === null) out.auto = now
        if (cur && cur.readyState >= 2 && out.loaded === null) out.loaded = now
        if ((out.auto !== null && out.loaded !== null) || now > 20000) return done(out)
        setTimeout(tick, 20)
      }
      tick()
    }))
    console.log(`     next-clips-preloaded: slide 5 player first '${log.first}', auto at ${log.auto?.toFixed?.(0)} ms, slide 3's clip loaded at ${log.loaded?.toFixed?.(0)} ms`)
    need(log.first === 'metadata', `slide 5's player starts at preload "${log.first}", not metadata, while slide 3's clip loads`)
    need(log.loaded !== null && log.auto !== null, `slide 3 loaded at ${log.loaded}, slide 5's player auto at ${log.auto}`)
    need(log.auto >= log.loaded, `slide 5's player went to auto at ${log.auto.toFixed(0)} ms, before slide 3's clip loaded at ${log.loaded.toFixed(0)} ms`)
    need(await links(slow) === 0, 'a <link rel=preload as=video> is in the page')
  } finally { await ctx.close() }
})

// R: the recording stands under the slide (`plate` on slide 4), in every window, and L takes the world back.
// The mode is the deck session's, not a window's: R in the presenter's window is read by the audience's, whose
// badge says so and whose layer follows, and the presenter's window carries the mode in its corner.
const modeOf = (page) => page.evaluate(() => document.documentElement.dataset.stageMode ?? null)
const modeBadge = (page) => page.evaluate(() => document.querySelector('.stage-mode-badge')?.textContent?.trim() ?? null)
scenario('recorded-key', {}, async () => {
  const ctx = await context(), page = await open(ctx, '/4')
  try {
    need(await modeOf(page) === 'live', `the mode starts at ${await modeOf(page)}, not live`)
    await page.keyboard.press('r')
    need(await until(async () => (await modeOf(page)) === 'recorded', 3000), 'html[data-stage-mode=recorded] did not appear on R')
    need(await waitLayer(page, 'plate', 3000), `slide 4 layer ${await layer(page)}, not plate, in recorded mode`)
    need(await badge2(page, 'Recorded'), `badge "${await modeBadge(page)}", not Recorded`)
    await page.keyboard.press('r')
    need(await until(async () => (await modeOf(page)) === 'live', 3000), 'R again did not go back to live')
    await page.keyboard.press('r')
    need(await until(async () => (await modeOf(page)) === 'recorded', 3000), 'R did not go to recorded the second time')
    await page.keyboard.press('l')
    need(await until(async () => (await modeOf(page)) === 'live', 3000), 'html[data-stage-mode=live] did not appear on L')
    need(await waitLayer(page, 'world', 5000), `slide 4 layer ${await layer(page)}, not world, back in live`)
  } finally { await ctx.close() }
})
const badge2 = (page, text) => until(async () => (await modeBadge(page)) === text, 2000)

scenario('recorded-key-presenter-to-audience', {}, async () => {
  const ctx = await context()
  try {
    const audience = await open(ctx, '/4'), presenter = await open(ctx, '/presenter/4')
    // R waits for the plate probe (a HEAD request) before it sets the mode. On llvmpipe each window's first frames link
    // the world's shaders in one long task (11.3 s on two cores): an R handled just before it began reached the
    // audience 12 s later (CI run 51007872282/1; locally 1 of 4 runs with the pages' long tasks traced). Both worlds drawn first.
    for (const [who, page] of [['audience', audience], ['presenter', presenter]]) need(await worldDrawn(page), `the ${who} window's world was not drawn in 60 s (layer ${await layer(page)})`)
    need(await until(async () => (await presenter.evaluate(() => document.querySelector('.stage-mode-label')?.textContent?.trim())) === 'Live', 3000), 'the presenter window shows no corner label Live')
    await presenter.keyboard.press('r')
    need(await until(async () => (await modeOf(audience)) === 'recorded', 3000), 'the audience window did not read recorded from R in the presenter window')
    need(await waitLayer(audience, 'plate', 3000), `the audience layer ${await layer(audience)}, not plate`)
    need(await badge2(audience, 'Recorded'), `the audience badge "${await modeBadge(audience)}", not Recorded`)
    need(await until(async () => (await presenter.evaluate(() => document.querySelector('.stage-mode-label')?.textContent?.trim())) === 'Recorded', 3000), 'the presenter corner label did not say Recorded')
    await presenter.keyboard.press('l')
    need(await until(async () => (await modeOf(audience)) === 'live', 3000), 'the audience window did not read live from L in the presenter window')
    // a window opened late takes the mode the others are in
    await presenter.keyboard.press('r')
    need(await until(async () => (await modeOf(audience)) === 'recorded', 3000), 'recorded again')
    const late = await open(ctx, '/presenter/2')
    need(await until(async () => (await modeOf(late)) === 'recorded', 3000), `a window opened later is in ${await modeOf(late)}, not recorded`)
  } finally { await ctx.close() }
})

// Recorded mode runs the world at the last tier on the slides that have no plate (slide 3 is a clip: none), so the
// world is built again once on entering it (the heat step's road); L builds it again at the tier the deck started at
// (the mode alone lowered it; Task 8). The layer says what stands.
scenario('recorded-floors-the-world', {}, async () => {
  const ctx = await context(), page = await open(ctx, '/3')
  const tier = () => page.evaluate(() => window.__stage?.tier ?? null)
  try {
    need(await waitLayer(page, 'world', 20000), `slide 3 layer ${await layer(page)}, not world`)
    const before = await tier()
    await page.keyboard.press('r')
    need(await until(async () => (await tier()) === 3 && (await page.evaluate(() => window.__stage?.state?.().layer)) === 'world-floor', 20000), `in recorded the tier is ${await tier()} (was ${before}), layer ${await layer(page)}; not 3 and world-floor`)
    await page.keyboard.press('l')
    need(await waitLayer(page, 'world', 5000), `back in live the layer is ${await layer(page)}`)
    // the mode alone lowered it: L builds the world again at the tier the deck started at (Task 8)
    need(await until(async () => (await tier()) === before, 20000), `L left the tier at ${await tier()}, not ${before}`)
  } finally { await ctx.close() }
})

// A deck that boots in recorded (a rehearsal's mode, < 30 min old) builds its world at the floor; L builds it again
// at the tier the device was given, and the check's live with its tier builds it at that tier (the 'mode' road).
scenario('recorded-boot-then-live', {}, async () => {
  const ctx = await context()
  await inMode(ctx, 'recorded')
  const page = await open(ctx, '/3')
  const tier = () => page.evaluate(() => window.__stage?.tier ?? null)
  try {
    need(await until(async () => (await tier()) === 3 && (await page.evaluate(() => window.__stage?.state?.().layer)) === 'world-floor', 20000), `booted in recorded: tier ${await tier()}, layer ${await layer(page)}; not 3 and world-floor`)
    const probed = await page.evaluate(() => window.__stage.probedTier)
    need(Number.isInteger(probed) && probed < 3, `the probed tier is ${probed}: the scenario needs one under the floor`)
    await page.keyboard.press('l')
    need(await until(async () => (await tier()) === probed && (await layer(page)) === 'world', 20000), `after L: tier ${await tier()} (probed ${probed}), layer ${await layer(page)}`)
    // the check chose live at another tier: the world is built at it
    const want = probed === 2 ? 1 : 2
    await page.evaluate((t) => window.dispatchEvent(new CustomEvent('slidev-stage:check-choice', { detail: { mode: 'live', tier: t } })), want)
    need(await until(async () => (await tier()) === want, 20000), `after the check's live at tier ${want}: tier ${await tier()}`)
  } finally { await ctx.close() }
})

// a copy of the venue deck with no plates: R does not switch, the badge says so
scenario('recorded-key-no-plates', {}, async () => {
  const bare = scratchDir('stage-venue-bare-')
  await cp(DIST, bare, { recursive: true })
  const second = await serve(bare)
  const ctx = await context()
  try {
    const page = await ctx.newPage()
    page.errors = []
    await page.goto(`http://localhost:${second.port}/#/4`, { waitUntil: 'load' })
    await page.waitForFunction(() => window.__stage?.state?.().slide > 0, null, { timeout: 60000 })
    await page.keyboard.press('r')
    need(await until(async () => (await modeBadge(page)) === 'No recordings in this deck', 5000), `badge "${await modeBadge(page)}", not the no-recordings word`)
    need(await modeOf(page) === 'live', `R left live for ${await modeOf(page)} in a deck with no plates`)
    // plates off in the address is the same
    const off = await open(ctx, '/4', 'stage-plates=off')
    await off.keyboard.press('r')
    need(await until(async () => (await modeBadge(off)) === 'No recordings in this deck', 5000), 'stage-plates=off: no badge')
    need(await modeOf(off) === 'live', 'stage-plates=off: R switched')
  } finally { await ctx.close(); await new Promise((r) => second.server.close(r)); await rm(bare, { recursive: true, force: true }) }
})

// a second heat says count 2 on window (stage/heat.js, Stage.vue): the mode goes to recorded, whichever window reads it
scenario('heat-twice-goes-recorded', {}, async () => {
  const ctx = await context()
  try {
    const audience = await open(ctx, '/4'), presenter = await open(ctx, '/presenter/4')
    await audience.evaluate(() => window.dispatchEvent(new CustomEvent('slidev-stage:heat', { detail: { count: 1 } })))
    await sleep(300)
    need(await modeOf(audience) === 'live', 'a first heat changed the mode')
    await audience.evaluate(() => window.dispatchEvent(new CustomEvent('slidev-stage:heat', { detail: { count: 2 } })))
    need(await until(async () => (await modeOf(audience)) === 'recorded', 3000), 'count 2 did not set recorded')
    need(await until(async () => (await modeOf(presenter)) === 'recorded', 3000), 'the presenter window did not follow the heat')
  } finally { await ctx.close() }
})

// light: the plate where there is one, the living still where there is not, 30 fps, no post, a fade for the dust
scenario('light-mode', {}, async () => {
  const ctx = await context()
  await inMode(ctx, 'light')
  try {
    const page = await open(ctx, '/4')
    need(await modeOf(page) === 'light', `the mode is ${await modeOf(page)}, not light`)
    need(await waitLayer(page, 'plate', 5000), `slide 4 layer ${await layer(page)}, not plate, in light`)
    const probe = await until(() => page.evaluate(() => { const s = window.__stage?.space; return s && s.maxFps === 30 ? { fps: s.maxFps, post: window.__stage.probe?.post } : null }), 10000)
    need(probe && probe.post === false, `light: ${JSON.stringify(probe)}, not 30 fps with post off`)
    await page.keyboard.press('l')
    need(await until(async () => (await modeOf(page)) === 'live', 3000), 'L did not leave light')
    need(await until(() => page.evaluate(() => window.__stage.space.maxFps === null && window.__stage.probe.post === true), 3000), 'live kept the cap or the post off')
    // slide 3 is a clip: no plate, so the living still stands in light. With the plate index (rc.9, E16) the stage knows it at
    // once: slide 3 is not in it and is never asked for. (Without one, a slide whose page had not drawn in 1.5 s was taken
    // to have a plate and asked for it: on CI's llvmpipe the 404 came in after 8 s, run 47071893805, and once after 15.)
    const ctx2 = await context()
    await withIndex(ctx2)
    const asked = platesAsked(ctx2)
    await inMode(ctx2, 'light')
    const clip = await open(ctx2, '/3')
    need(await waitLayer(clip, 'living', 3000), `slide 3 (a clip, no plate) layer ${await layer(clip)}, not living within 3 s, in light`)
    need(!asked.includes('03'), `slide 3's plate was asked for (asked: ${asked.join(', ')}): the index does not list it`)
  } finally { await ctx.close() }
})

// The check (Shift+C; StageCheck.vue, stage/check-run.js): the overlay with its five lines, the tone in the window that
// measures (a 440 Hz oscillator started), Y answers it, a recommendation, Esc closes. A machine without WebGL2 is
// recommended the recordings. Shift+C in the presenter's window: the overlay in both, the tone in the audience's only,
// Y and Enter from the presenter's window act in the audience's.
const checkLines = (page) => page.locator('.stage-check [data-check-line], .stage-check li').count()
const checkPhase = (page) => page.evaluate(() => document.querySelector('.stage-check')?.dataset.phase ?? null)
const tones = (page) => page.evaluate(() => window.__tones.filter((f) => Math.abs(f - 440) < 0.5).length)
const recommended = (page) => page.evaluate(() => document.querySelector('.stage-check [data-recommended]')?.dataset.recommended ?? null)
scenario('check-opens-on-key', { ms: 240000 }, async () => {
  const ctx = await context(), page = await open(ctx, '/2')
  try {
    await page.waitForFunction(() => document.documentElement.dataset.stageLayer === 'world', null, { timeout: 20000 }).catch(() => {})
    await page.keyboard.press('Shift+C')
    need(await page.waitForSelector('.stage-check', { state: 'visible', timeout: 5000 }).catch(() => null), '.stage-check did not open on Shift+C')
    const lines = await checkLines(page)
    need(lines === 5, `${lines} result lines, not 5`)
    need(await until(async () => (await checkPhase(page)) === 'tone', 20000), `the tone never asked (phase ${await checkPhase(page)})`)
    need(await tones(page) === 1, `${await tones(page)} tones of 440 Hz started, not 1`)
    // (rc.10) before it, the music's own path: an <audio> element's tone
    need(await page.evaluate(() => [...window.__media].some((e) => e.className === 'stage-check-tone')), 'the music\'s tone (an <audio> element) was not played before the effects\' tone')
    await page.keyboard.press('y')
    need(await until(() => recommended(page), 30000), `no recommended mode shown (phase ${await checkPhase(page)})`)
    // a browser without WebGL2 (Safari's engine on a CI box) takes the check's no-WebGL path: assert it, not skip it
    const gl2 = await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'))
    console.log(`     check-opens-on-key: WebGL2 ${gl2 ? 'yes' : 'no'}`)
    if (!gl2) need(await recommended(page) === 'recorded', `no WebGL2: recommended ${await recommended(page)}, not recorded`)
    const text = await page.locator('.stage-check').innerText()
    console.log(`     check-opens-on-key: ${text.replace(/\s+/g, ' ').slice(0, 300)}`)
    need(await page.locator('.stage-check [data-key="sound"][data-status="ok"]').count() === 1, 'Y did not make the sound line ok')
    // 1920 × 1080 is what the decks are made for: no "made for" at it. (Its refresh is the machine's: CI's xvfb and
    // llvmpipe composite at about 40 Hz, so the line's status is not asserted.)
    const screenText = await page.locator('.stage-check [data-key="screen"] .text').innerText()
    need(/^1920 × 1080\b/.test(screenText) && !/made for/.test(screenText), `the screen line at 1920 × 1080 reads "${screenText}"`)
    await page.keyboard.press('Escape')
    need(await page.locator('.stage-check').isHidden(), '.stage-check stayed open on Esc')
    // no WebGL2: the recordings (the served copy has plates)
    const ctx2 = await context(), bare = await open(ctx2, '/2', 'stage-force=no-webgl2')
    await bare.keyboard.press('Shift+C')
    need(await until(async () => (await checkPhase(bare)) === 'tone', 20000), 'stage-force=no-webgl2: the tone never asked')
    await bare.keyboard.press('n')
    need(await until(() => recommended(bare), 30000), 'stage-force=no-webgl2: no recommendation')
    need(await recommended(bare) === 'recorded', `stage-force=no-webgl2: recommended ${await recommended(bare)}, not recorded`)
    need(await bare.locator('.stage-check [data-key="sound"][data-status="failed"]').count() === 1, 'N did not fail the sound line')
    await bare.keyboard.press('Enter')
    need(await until(async () => (await modeOf(bare)) === 'recorded', 3000), `Enter did not take the recommendation (mode ${await modeOf(bare)})`)
    need(await bare.locator('.stage-check').isHidden(), 'the check stayed open after Enter')
    // the presenter's window asks; the audience's measures and plays the tone; both show it (the two worlds before are
    // closed: on CI's llvmpipe three worlds at 1920 × 1080 starve the pages)
    await ctx2.close(); await page.close()
    const ctx3 = await context()
    const audience = await open(ctx3, '/2'), presenter = await open(ctx3, '/presenter/2')
    await presenter.keyboard.press('Shift+C')
    need(await presenter.waitForSelector('.stage-check', { state: 'visible', timeout: 5000 }).catch(() => null), 'the presenter window shows no check')
    need(await audience.waitForSelector('.stage-check', { state: 'visible', timeout: 10000 }).catch(() => null), `the audience window shows no check after Shift+C in the presenter window (presenter: ${await checkPhase(presenter)})`)
    need(await until(async () => (await checkPhase(presenter)) === 'tone' && (await checkPhase(audience)) === 'tone', 20000), `the tone phase: presenter ${await checkPhase(presenter)}, audience ${await checkPhase(audience)}`)
    need(await tones(audience) === 1 && await tones(presenter) === 0, `tones: audience ${await tones(audience)}, presenter ${await tones(presenter)} (want 1 and 0)`)
    await presenter.keyboard.press('y')
    need(await until(async () => (await recommended(audience)) && (await recommended(presenter)), 30000), `the result: audience ${await recommended(audience)}, presenter ${await recommended(presenter)}`)
    need(await audience.locator('.stage-check [data-key="sound"][data-status="ok"]').count() === 1, 'Y in the presenter window did not answer the audience window\'s tone')
    const rec = await recommended(audience)
    await presenter.keyboard.press('Enter')
    need(await until(async () => (await audience.locator('.stage-check').isHidden()) && (await presenter.locator('.stage-check').isHidden()), 3000), 'Enter in the presenter window did not close the check in both')
    need(await until(async () => (await modeOf(audience)) === rec, 3000), `the audience window's mode is ${await modeOf(audience)}, not the recommended ${rec}`)
  } finally { await ctx.close() }
})

// A deck that booted in recorded (the floor) is measured at the tier L would give: the check builds the world again
// at the probed tier under the overlay, names it on the speed line, and puts it back at the floor when closed in recorded.
scenario('check-measures-what-L-gives', { ms: 240000 }, async () => {
  const ctx = await context()
  await inMode(ctx, 'recorded')
  const page = await open(ctx, '/3')
  const tier = () => page.evaluate(() => window.__stage?.tier ?? null)
  try {
    need(await until(async () => (await tier()) === 3, 20000), `booted in recorded: tier ${await tier()}, not 3`)
    const probed = await page.evaluate(() => window.__stage.probedTier)
    need(Number.isInteger(probed) && probed < 3, `the probed tier is ${probed}: the scenario needs one under the floor`)
    await page.keyboard.press('Shift+C')
    need(await until(async () => (await checkPhase(page)) === 'tone', 40000), `the tone never asked (phase ${await checkPhase(page)}, tier ${await tier()})`)
    need(await tier() === probed, `measured at tier ${await tier()}, not the probed ${probed}`)
    await page.keyboard.press('y')
    need(await until(() => recommended(page), 30000), 'no recommendation')
    const speed = await page.locator('.stage-check [data-key="speed"] .text').innerText()
    console.log(`     check-measures-what-L-gives: probed ${probed}, speed line "${speed}"`)
    need(probed === 0 ? /full quality/.test(speed) : new RegExp(`step ${probed} of 3`).test(speed), `the speed line does not name the tier measured: "${speed}"`)
    const recTier = Number(await page.evaluate(() => document.querySelector('.stage-check [data-recommended]').dataset.tier))
    need(recTier >= probed, `recommended tier ${recTier} above the tier measured ${probed}`)
    await page.keyboard.press('Escape')
    need(await until(async () => (await tier()) === 3, 20000), `closed in recorded: the tier is ${await tier()}, not back at the floor`)
  } finally { await ctx.close() }
})

// The clips' host refuses a timed read (GitHub's release assets send no CORS header): the deck's own server is timed
// instead, and the line does not tell the presenter to use the zip. The clip here is on another origin with no CORS
// header; the deck's own clip and plate files are kept from the check's fetch, so only the fallback can answer.
scenario('check-clips-cors', { ms: 240000 }, async () => {
  const other = await serve(served)
  const ctx = await context()
  try {
    const page = await open(ctx, '/2', 'stage-plates=off')
    await page.route('**/videos/**', (r) => (r.request().resourceType() === 'fetch' ? r.abort() : r.continue()))
    await page.evaluate((port) => {
      const box = document.createElement('div'); box.className = 'slidev-page-9'; box.style.display = 'none'
      const v = document.createElement('video'); v.preload = 'none'; v.src = `http://127.0.0.1:${port}/videos/clip_venue.webm`
      box.appendChild(v); document.body.appendChild(box)
    }, other.port)
    await page.keyboard.press('Shift+C')
    need(await until(async () => (await checkPhase(page)) === 'tone', 20000), 'the tone never asked')
    await page.keyboard.press('y')
    need(await until(() => recommended(page), 30000), 'no recommendation')
    const clips = await page.evaluate(() => { const l = document.querySelector('.stage-check [data-key="clips"]'); return { status: l?.dataset.status, text: l?.querySelector('.text')?.textContent } })
    console.log(`     check-clips-cors: ${JSON.stringify(clips)}`)
    need(!/zip/.test(clips.text || ''), `the clips line says "${clips.text}" though the deck's own server answered`)
    need(/own server/.test(clips.text || ''), `the clips line "${clips.text}" is not the deck's own server's reading`)
  } finally { await ctx.close(); await new Promise((r) => other.server.close(r)) }
})

// Clip controls on demand (stage/clip-keys.js): V shows the native bar and hides it again, [ and ] seek 5 s and keep the
// play state, a press in the presenter window acts on the audience window's clip, a slide with no clip ignores the keys,
// and the slide never changes.
scenario('clip-controls-on-demand', {}, async () => {
  const ctx = await context()
  try {
    const page = await open(ctx, '/7')
    need(await playing(page, 'clip'), 'the clip is not playing')
    const vid = () => page.evaluate(() => { const v = document.querySelector('.slidev-page-7 video'); return v ? { controls: v.controls, t: v.currentTime, d: v.duration, paused: v.paused } : null })
    need(!(await vid()).controls, 'the clip shows its controls before any key')
    await page.keyboard.press('v')
    need(await until(async () => (await vid()).controls, 2000), 'V did not show the controls')
    // a playing clip keeps playing, 5 s on
    const t0 = (await vid()).t
    await page.keyboard.press(']')
    await sleep(700)
    const t1 = await vid()
    need(!t1.paused && t1.t - t0 > 4.5 && t1.t - t0 < 8, `] on a playing clip: paused=${t1.paused}, ${t0.toFixed(2)} → ${t1.t.toFixed(2)}, not playing 5 s on`)
    // a paused clip stays paused, and the steps are exact
    await page.keyboard.press('p')
    need(await until(async () => (await vid()).paused, 2000), 'P did not pause the clip')
    const p0 = (await vid()).t
    await page.keyboard.press(']')
    await sleep(700)
    const p1 = await vid()
    need(p1.paused && Math.abs(p1.t - p0 - 5) < 0.3, `] on a paused clip: paused=${p1.paused}, ${p0.toFixed(2)} → ${p1.t.toFixed(2)}, not paused 5 s on`)
    await page.keyboard.press('[')
    await sleep(700)
    const p2 = await vid()
    need(p2.paused && Math.abs(p2.t - p0) < 0.3, `[ on a paused clip: paused=${p2.paused}, ${p1.t.toFixed(2)} → ${p2.t.toFixed(2)}, not back to ${p0.toFixed(2)}`)
    await page.keyboard.press('p')
    await page.keyboard.press('v')
    need(await until(async () => !(await vid()).controls, 2000), 'the second V did not hide the controls')
    need(await slideNo(page) === 7, `the slide is ${await slideNo(page)}, not 7`)
    // from the presenter window, onto the audience window's clip
    const presenter = await open(ctx, '/presenter/7')
    await sleep(1500)
    await presenter.keyboard.press('v')
    need(await until(async () => (await vid()).controls, 3000), 'V in the presenter window did not show the controls on the audience clip')
    const a0 = (await vid()).t
    await presenter.keyboard.press('[')
    need(await until(async () => (await vid()).t < a0 - 3, 3000), `[ in the presenter window did not take the audience clip back (${a0.toFixed(2)} → ${(await vid()).t.toFixed(2)})`)
    await presenter.keyboard.press('v')
    need(await until(async () => !(await vid()).controls, 3000), 'V in the presenter window did not hide the controls')
    need(await slideNo(page) === 7 && await slideNo(presenter) === 7, 'a slide changed')
    // no clip on slide 2: nothing happens
    const two = await open(ctx, '/2')
    await two.keyboard.press('v'); await two.keyboard.press(']'); await sleep(500)
    need(await slideNo(two) === 2 && !two.errors.length, `slide 2: slide ${await slideNo(two)}, errors ${two.errors.join('; ')}`)
    need(!(await two.evaluate(() => !!document.querySelector('video[controls]'))), 'slide 2 shows a control bar')
  } finally { await ctx.close() }
})

// `]` at a clip's end is no way on: slide 7's clip advances on its end, so a clip reaching its end by itself goes on to
// slide 8 (the control), and one that `]` takes to the last instant stays (the seek stamps the press, advance.js NAV_GRACE_MS).
// Each step waits on the media's own events and on the player's mark of its end logic (data-video-end, advanced or held,
// rc.9), within 20 s: a loaded runner's seek and decode outlasted fixed sleeps, and a fixed sleep before the negative
// check proved nothing if the end logic had not run yet.
const END_OF = () => { const p = document.querySelector('.slidev-page-7 .video-player'); return p?.dataset.videoEnd ? `${p.dataset.videoEnd} (${p.dataset.videoEndReason})` : null }
const SEEK_LANDS = (back) => new Promise((done) => {
  const v = document.querySelector('.slidev-page-7 video')
  const t = setTimeout(() => done(false), 20000)
  v.addEventListener('seeked', () => { clearTimeout(t); done(true) }, { once: true })
  v.currentTime = v.duration - back
})
scenario('clip-seek-at-end-does-not-advance', {}, async () => {
  const ctx = await context()
  try {
    const control = await open(ctx, '/7')
    need(await playing(control, 'clip'), 'control: the clip is not playing')
    need(await control.evaluate(SEEK_LANDS, 0.6), 'control: the seek to 0.6 s before the end did not land in 20 s')
    need(await until(() => control.evaluate(END_OF), 20000), 'control: the player\'s end logic did not run within 20 s')
    const ended = await control.evaluate(END_OF)
    need(/^advanced/.test(ended), `control: the clip ended by itself and the player says ${ended}, not advanced (advance-on-end does not work in this deck)`)
    need(await until(async () => (await slideNo(control)) === 8, 20000), `control: the clip ended by itself and the slide is ${await slideNo(control)}, not 8`)
    await control.close()
    const page = await open(ctx, '/7')
    need(await playing(page, 'clip'), 'the clip is not playing')
    need(await page.evaluate(SEEK_LANDS, 2), 'the seek to 2 s before the end did not land in 20 s')
    need(await page.evaluate(() => document.querySelector('.slidev-page-7 .video-player')?.dataset.videoEnd ?? null) === null, 'the end mark is set before the clip ended')
    // the clip's `ended` heard as it comes (a deck that went on would take slide 7's element out of its ended state)
    await page.evaluate(() => { window.__ended7 = false; document.querySelector('.slidev-page-7 video').addEventListener('ended', () => { window.__ended7 = true }, { once: true }) })
    await page.keyboard.press(']')
    need(await until(() => page.evaluate(() => window.__ended7), 20000), 'the clip did not reach its end within 20 s of ]')
    need(await until(() => page.evaluate(END_OF), 20000), 'the player\'s end logic did not run within 20 s of the clip\'s end')
    const end = await page.evaluate(END_OF)
    need(/^held \(pressed\)$/.test(end), `] at the end of the clip: the player says ${end}, not held (pressed)`)
    need(await slideNo(page) === 7, `] at the end of the clip went to slide ${await slideNo(page)}`)
  } finally { await ctx.close() }
})

// The takeover element (elements/takeover, slide 9): live, the clip's last frame becomes grains in the stage's own
// scene, drawn by its renderer (no WebGL context besides the stage's), and the still lets go of them; with no WebGL2
// the slide's plate plays and the still fades onto it (plates first, never a bare still).
// (rc.3: in the stage's overlay, drawn after the post chain; a builder from rc.2 put them in the scene.)
// rc.5: the same on slide 11, the 'world' look (rc.2's path): the grains in the stage's scene, under the post chain.
// rc.6: and on slide 12, 'seamless': at the pose its overlay set (the still) in the overlay, its world set placed in the
// scene and not drawn until the camera leaves the pose (the slide's path holds it here for a minute).
// The takeover's scenarios take the slide (9: 'overlay', 11: 'world', 12: 'seamless'); the slide before it is a world slide.
const TAKEOVER_GRAINS = (no = 9) => {
  const h = window.__stage?.probe
  const p = h?.overlay?.getObjectByName('takeover:' + no) || h?.scene?.getObjectByName('takeover:' + no)
  return p && p.visible ? { n: p.geometry.getAttribute('position').count, reveal: p.material.uniforms.uReveal.value, tier: window.__stage?.tier ?? 0, overlay: p.parent === h.overlay, scene: p.parent === h.scene } : null
}
// the takeover's grains revealed and its still gone: the hand-over done. The grains first: before the slide's component
// has mounted there is no still to be gone either (up to rc.10 takeover-shots-and-plate's check left the still's
// promise unawaited, so it held whenever the grains did)
const grainsNoStill = async (page, no) => {
  const g = await page.evaluate(TAKEOVER_GRAINS, no)
  return !!g && g.reveal >= 1 && await page.evaluate((q) => !document.querySelector(q), STILL(no))
}
const LOOK_AT = { 9: 'overlay', 11: 'world', 12: 'seamless' }
const PREFIX = { 9: 'takeover', 11: 'takeover-world', 12: 'takeover-seamless' }
// 'seamless': its world set, in the scene: placed (its count) and whether any of it is drawn (rc.7: in the scene from its
// placing on; its grains not yet started, at the pose all of them, are clipped)
const WORLD_PART = (no) => { const p = window.__stage?.probe?.scene?.getObjectByName(`takeover:${no}:world`); return p ? { n: p.geometry.getAttribute('position').count, drawn: p.visible && p.material.uniforms.uGrow.value > 0, inScene: true } : null }
const STILL = (no) => `.slidev-page-${no} .st-still`
scenario('takeover-grains-and-plate', {}, () => takeoverGrainsAndPlate(9))
scenario('takeover-world-grains-and-plate', {}, () => takeoverGrainsAndPlate(11))
scenario('takeover-seamless-grains-and-plate', {}, () => takeoverGrainsAndPlate(12))
async function takeoverGrainsAndPlate(no) {
  const name = `${PREFIX[no]}-grains-and-plate`
  const ctx = await context()
  await ctx.addInitScript(() => {
    window.__glCanvases = []
    const get = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...a) {
      const c = get.call(this, type, ...a)
      if (c && /webgl/i.test(type) && !window.__glCanvases.includes(this)) window.__glCanvases.push(this)
      return c
    }
  })
  try {
    const page = await open(ctx, `/${no - 1}`)
    need(await waitLayer(page, 'world', 30000), `slide ${no - 1}: layer ${await layer(page)}, not world`)
    const before = await page.evaluate(() => window.__glCanvases.length)
    await page.keyboard.press('ArrowRight')
    need(await until(async () => (await slideNo(page)) === no, 5000), `→ from slide ${no - 1} went to ${await slideNo(page)}`)
    const t0 = Date.now()
    const got = await until(async () => { const g = await page.evaluate(TAKEOVER_GRAINS, no); return g && g.reveal >= 1 ? g : null }, 30000, 100)
    need(got, `no takeover grains revealed in the stage's scene within 30 s (${JSON.stringify(await page.evaluate(TAKEOVER_GRAINS, no))})`)
    // the tier's share of 140 000 (one grain a pixel of a grid of about that many cells: a little slack for the grid's rounding)
    const share = Math.round(140000 * [1, 0.7, 0.4, 0.25][Math.min(3, got.tier)]) - 2000
    need(got.n > share, `${got.n} grains at tier ${got.tier}: fewer than the tier's share of 140 000 (${share})`)
    if (LOOK_AT[no] === 'world') need(got.scene && !got.overlay, 'the \'world\' look\'s grains are not in the stage\'s scene')
    else need(got.overlay, 'the takeover\'s grains are not in the stage\'s overlay')
    need(await until(() => page.evaluate((q) => !document.querySelector(q), STILL(no)), 10000), 'the still stays over the grains')
    if (LOOK_AT[no] === 'seamless') {
      // the still gone, the camera at the pose (the path holds it): the overlay set alone is drawn
      await sleep(1000)
      const w = await page.evaluate(WORLD_PART, no)
      const depart = await page.evaluate((n) => window.__stage.probe.overlay.getObjectByName('takeover:' + n)?.material.uniforms.uDepart.value, no)
      need(w && w.n > 0, `'seamless': no world set placed in the scene (${JSON.stringify(w)})`)
      need(!w.drawn, `'seamless': the world set is drawn at the pose (uDepart ${depart})`)
      console.log(`     ${name}: the world set placed in the scene (${w.n} grains), not drawn at the pose (uDepart ${depart})`)
    }
    console.log(`     ${name}: ${got.n} grains revealed ${((Date.now() - t0) / 1000).toFixed(1)} s after the step, tier ${await page.evaluate(() => window.__stage?.tier)}`)
    const extra = await page.evaluate((n) => window.__glCanvases.slice(n).filter((c) => !c.closest('.stage')).length, before)
    need(extra === 0, `${extra} WebGL context(s) besides the stage's made on the takeover slide`)
    need(!page.errors.length, `page errors: ${page.errors.join('; ')}`)
    await page.close()
    const plate = await open(ctx, `/${no}`, 'stage-force=no-webgl2')
    need(await waitLayer(plate, 'plate', 10000), `no-webgl2: layer ${await layer(plate)}, not plate`)
    const t = await until(() => plate.evaluate(() => Math.max(0, ...[...document.querySelectorAll('.stage .plate video')].map((v) => v.currentTime))), 5000)
    need(t > 0, 'no-webgl2: the plate is not playing')
    need(await until(() => plate.evaluate((q) => { const s = document.querySelector(q); return !s || s.classList.contains('fading') }, STILL(no)), 8000),
      'no-webgl2: the still does not fade onto the plate')
    need(!(await plate.evaluate(TAKEOVER_GRAINS, no)), 'no-webgl2: takeover grains with no world')
  } finally { await ctx.close() }
}

// Without WebGL2 the plates stand in for the world, but a slide a clip fills has none to ask for: the clip is its picture
// (MasterTalk, Dec 2026: a stale 17 MB plate of a clip slide downloaded and played hidden under the clip). Through
// slides 2 → 6 under ?stage-force=no-webgl2: no request for slide 3's or 5's plate (clips), slide 4's asked for and played.
const PLATE_AT = (no) => Math.max(0, ...[...document.querySelectorAll('.stage .plate video')].filter((v) => (v.currentSrc || v.src).includes(`${String(no).padStart(2, '0')}-plate.mp4`)).map((v) => v.currentTime))
scenario('plates-skip-clip-slides', {}, async () => {
  const ctx = await context()
  const asked = []
  ctx.on('request', (r) => { const m = r.url().match(/\/(\d\d)-plate\.mp4/); if (m) asked.push(Number(m[1])) })
  let played4 = 0
  try {
    const page = await open(ctx, '/2', 'stage-force=no-webgl2')
    need(await waitLayer(page, 'plate', 10000), `no-webgl2, slide 2: layer ${await layer(page)}, not plate`)
    for (const n of [3, 4, 5, 6]) {
      await page.evaluate((k) => { location.hash = `#/${k}` }, n)
      need(await until(async () => (await slideNo(page)) === n, 5000), `#/${n} went to slide ${await slideNo(page)}`)
      await sleep(2500)
      if (n === 4) played4 = await page.evaluate(PLATE_AT, 4)
    }
    const seen = [...new Set(asked)].sort((a, b) => a - b)
    console.log(`     plates-skip-clip-slides: plates asked for ${seen.join(', ')}`)
    need(!asked.includes(3) && !asked.includes(5), `a clip slide's plate was asked for (slides ${seen.join(', ')})`)
    need(asked.includes(4), `slide 4's plate was not asked for (slides ${seen.join(', ')})`)
    need(played4 > 0, `slide 4's plate was not played (at ${played4} s after 2.5 s on the slide)`)
    need(!page.errors.length, `page errors: ${page.errors.join('; ')}`)
  } finally { await ctx.close() }
})

// rc.9 (E5): plates per click. With the plate index, slide 16 has its own plate and one of its first click (a step: the world
// changes); its second click brings only text and has none. Under ?stage-force=no-webgl2, opened on 16 (mid-deck: the
// plate holds its settled world), the first click plays 16-c1 from its start, the second keeps it, a click back to 1
// keeps it, a click back to 0 shows 16's own plate at its last frame with 16-c1 hidden; 16-c2 is never asked for, nor
// slide 15's (not in the index: a clip slide's), whose layer goes to the living still at once on the step back.
const PLATE_NOW = () => {
  const h = document.documentElement.dataset
  const v = [...document.querySelectorAll('.stage .plate video')].find((x) => x.dataset.slide === h.stagePlateSlide && x.dataset.click === h.stagePlateClick)
  return { state: h.stagePlate ?? null, slide: Number(h.stagePlateSlide), click: Number(h.stagePlateClick), src: v ? (v.currentSrc || v.src).split('/').pop() : null,
    t: v ? v.currentTime : null, d: v ? v.duration : null, paused: v ? v.paused : null, seen: v ? getComputedStyle(v).visibility : null }
}
const C1_SEEN = () => { const v = document.querySelector('.stage .plate video[data-slide="16"][data-click="1"]'); return v ? getComputedStyle(v).visibility : null }
// the plates StagePlate marks current (data-current): "slide/click" of each, joined
const CURRENT_PLATE = () => [...document.querySelectorAll('.plate video[data-current]')].map((v) => `${v.dataset.slide}/${v.dataset.click}`).join(',') || 'none'
scenario('no-webgl2-click-plate', {}, async () => {
  const ctx = await context()
  await withIndex(ctx)
  const asked = platesAsked(ctx)
  try {
    const page = await open(ctx, '/16', 'stage-force=no-webgl2')
    const now = () => page.evaluate(PLATE_NOW)
    const clicks = () => page.evaluate(() => window.__stage.state().clicks)
    const press = async (key, want) => { await page.keyboard.press(key); need(await until(async () => (await clicks()) === want, 5000), `${key}: the slide is at click ${await clicks()}, not ${want}`) }
    need(await waitLayer(page, 'plate', 10000), `no-webgl2, slide 16: layer ${await layer(page)}, not plate`)
    need(await until(async () => { const p = await now(); return p.state === 'held' && p.click === 0 && p.src === '16-plate.mp4' }, 10000), `slide 16 opened mid-deck: not its own plate held (${JSON.stringify(await now())})`)
    await press('ArrowRight', 1)
    const c1 = await until(async () => { const p = await now(); return p.click === 1 && p.src === '16-c1-plate.mp4' && p.state === 'playing' && p.t > 0 && p.seen === 'visible' ? p : null }, 5000)
    need(c1 && c1.t < c1.d - 0.5, `the world click did not play 16-c1 from its start within 5 s (${JSON.stringify(await now())})`)
    // the element a music-synced plate slide keeps on the music (Stage.vue syncedVideo): the click's plate, marked alone
    need(await page.evaluate(CURRENT_PLATE) === '16/1', `the current plate's element is ${await page.evaluate(CURRENT_PLATE)}, not 16-c1's`)
    need(await until(async () => (await now()).state === 'held', 10000), `16-c1 did not come to hold its last frame (${JSON.stringify(await now())})`)
    await press('ArrowRight', 2)
    await sleep(500)
    const text = await now()
    need(text.click === 1 && text.src === '16-c1-plate.mp4' && text.state === 'held', `the text-only click changed the plate (${JSON.stringify(text)})`)
    need(await page.evaluate(() => !!document.querySelector('.slidev-page-16 .venue-text-click') && getComputedStyle(document.querySelector('.slidev-page-16 .venue-text-click')).opacity === '1'), 'the second click did not bring its text in')
    await press('ArrowLeft', 1)
    await sleep(500)
    need((await now()).click === 1 && (await now()).state === 'held', `a click back to 1 changed the plate (${JSON.stringify(await now())})`)
    await press('ArrowLeft', 0)
    const back = await until(async () => { const p = await now(); return p.click === 0 && p.src === '16-plate.mp4' && p.state === 'held' && p.t >= p.d - 0.06 ? p : null }, 5000)
    need(back, `a click back to 0 did not hold 16's own plate at its last frame (${JSON.stringify(await now())})`)
    need(await page.evaluate(C1_SEEN) === 'hidden', `16-c1 is still seen over the plate of click 0 (${await page.evaluate(C1_SEEN)})`)
    need(await page.evaluate(CURRENT_PLATE) === '16/0', `back on click 0 the current plate's element is ${await page.evaluate(CURRENT_PLATE)}, not 16's own`)
    // the step back to slide 15: not in the index, never asked for, the living still at once
    await page.keyboard.press('ArrowLeft')
    need(await until(async () => (await slideNo(page)) === 15, 5000), `ArrowLeft went to slide ${await slideNo(page)}, not 15`)
    need(await waitLayer(page, 'living', 2000), `slide 15 (not in the index) layer ${await layer(page)}, not living within 2 s`)
    const seen = [...new Set(asked)].sort()
    console.log(`     no-webgl2-click-plate: plates asked for ${seen.join(', ')}; 16-c1 from ${c1.t.toFixed(2)} s of ${c1.d.toFixed(2)}`)
    need(seen.includes('16') && seen.includes('16-c1'), `16's plates were not asked for (${seen.join(', ')})`)
    need(!seen.some((n) => n === '16-c2' || n === '15'), `a plate the index does not list was asked for (${seen.join(', ')})`)
    need(!page.errors.length, `page errors: ${page.errors.join('; ')}`)
  } finally { await ctx.close() }
})

// Review L2: a plate index taken before slides moved. It lists slides 3 and 5 (clip slides now: an index of a deck whose
// clips came later) and slide 4 with a world it no longer has (stage/fallback.js slideWorld: a plate of another slide).
// Under ?stage-force=no-webgl2, slides 2 → 6: no plate is asked for under a clip (the page's veto holds with an index,
// MasterTalk's bandwidth failure), none of slide 4 (stale: its layer is the living still), slides 2's and 6's are.
const STALE_INDEX = { version: 1, plates: [2, 3, 4, 5, 6].map((n) => ({ slide: n, click: 0, file: `0${n}-plate.mp4`, seconds: 4, fingerprint: null, world: n === 4 ? 'deadbeef' : null })) }
scenario('stale-index-asks-no-clip-plate', {}, async () => {
  const ctx = await context()
  await ctx.route(/\/plates\.json(\?|$)/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(STALE_INDEX) }))
  const asked = platesAsked(ctx)
  try {
    const page = await open(ctx, '/2', 'stage-force=no-webgl2')
    need(await waitLayer(page, 'plate', 10000), `no-webgl2, slide 2: layer ${await layer(page)}, not plate`)
    let four = null
    for (const n of [3, 4, 5, 6]) {
      await page.evaluate((k) => { location.hash = `#/${k}` }, n)
      need(await until(async () => (await slideNo(page)) === n, 5000), `#/${n} went to slide ${await slideNo(page)}`)
      await sleep(2500)
      if (n === 4) four = await layer(page)
    }
    const seen = [...new Set(asked)].sort()
    console.log(`     stale-index-asks-no-clip-plate: plates asked for ${seen.join(', ')}; slide 4's layer ${four}`)
    need(!seen.some((x) => x === '03' || x === '05'), `a clip slide's plate was asked for (${seen.join(', ')})`)
    need(!seen.includes('04'), `slide 4's stale plate was asked for (${seen.join(', ')})`)
    need(four === 'living', `slide 4 (a stale entry) layer ${four}, not living`)
    need(seen.includes('02') && seen.includes('06'), `slides 2's and 6's plates were not asked for (${seen.join(', ')})`)
    need(!page.errors.length, `page errors: ${page.errors.join('; ')}`)
  } finally { await ctx.close() }
})

// rc.9 (E5): the recorder films a click's plate where the world changes on it and none where the click only brings text,
// and writes the plate index: slidev-stage-record --plate-only of slide 16 (opened on itself) into a copy of an index
// that lists slide 2 and an older take of 16. The take writes 16-plate.mp4 and 16-c1-plate.mp4 and no 16-c2; the index
// keeps slide 2's entry and replaces 16's with the take's, each with its seconds and the fingerprint given.
scenario('record-click-plates', { ms: 600000 }, async () => {
  const out = scratchDir('stage-venue-clicks-')
  try {
    const index = join(out, 'public', 'plates.json')
    await mkdir(dirname(index), { recursive: true })
    await writeFile(index, JSON.stringify({ version: 1, plates: [
      { slide: 2, click: 0, file: '02-plate.mp4', seconds: 4, fingerprint: 'kept' },
      { slide: 16, click: 0, file: '16-plate.mp4', seconds: 1, fingerprint: 'old' },
      { slide: 16, click: 2, file: '16-c2-plate.mp4', seconds: 1, fingerprint: 'old' },
    ] }))
    const rec = spawnSync(process.execPath, [join(STAGE, 'bin/record.mjs'), served, join(out, 'rec'), '--slides', '16', '--cold', '16', '--plate-only', '--fps', '10', '--hold', '1', '--max', '8',
      '--size', '960x540', '--plate-index', index, '--fingerprint', '{"16":"f16"}'], { encoding: 'utf8', timeout: 600000 })
    need(rec.status === 0, `slidev-stage-record --plate-only --plate-index failed (${rec.status}): ${(rec.stderr || rec.stdout || '').slice(-600)}`)
    const files = (await readdir(join(out, 'rec'))).filter((f) => f.endsWith('.mp4')).sort()
    need(files.join(' ') === '16-c1-plate.mp4 16-plate.mp4', `the take wrote ${files.join(', ') || 'nothing'}, not 16-plate.mp4 and 16-c1-plate.mp4 (a step's click a plate, a text-only click none)`)
    const ix = JSON.parse(await readFile(index, 'utf8'))
    const rows = ix.plates.map((e) => `${e.slide}:${e.click}:${e.file}:${e.fingerprint}`).join(' ')
    console.log(`     record-click-plates: ${files.join(', ')}; index ${rows}`)
    need(ix.version === 1 && rows === '2:0:02-plate.mp4:kept 16:0:16-plate.mp4:f16 16:1:16-c1-plate.mp4:f16', `the plate index is ${rows}`)
    need(ix.plates.filter((e) => e.slide === 16).every((e) => e.seconds > 0 && e.seconds <= 8), `the take's seconds: ${ix.plates.map((e) => e.seconds).join(', ')}`)
    const report = JSON.parse(await readFile(join(out, 'rec', 'index.json'), 'utf8'))
    need(report.segments.some((x) => x.slide === 16 && x.clicks === 2 && x.textOnly && !x.plate), 'the edit list does not name click 2 as text only')
  } finally { await rm(out, { recursive: true, force: true }) }
})

// A slide whose page never draws a .slidev-layout (Slidev's `layout: none`, a custom layout without the class) is not
// known to have no clip; StagePlate asks for its plate after its wait (1.5 s), and from then on keeps it: rc.4 dropped
// it at every step and made it again 1.5 s later, so on each arrival under no-WebGL2 there was no plate for 1.5 s
// and a load. Under ?stage-force=no-webgl2, on slide 9 the next slide's (10's) <video> is there and marked; stepping
// to 10, then back to 9 and to 10 again, it is the same element at every look, and it plays within a second.
scenario('plates-layout-none-keeps-its-plate', {}, async () => {
  const ctx = await context()
  const OF10 = "[...document.querySelectorAll('.stage .plate video')].find((v) => (v.currentSrc || v.src).includes('10-plate.mp4'))"
  try {
    const page = await open(ctx, '/9', 'stage-force=no-webgl2')
    need(await waitLayer(page, 'plate', 10000), `no-webgl2, slide 9: layer ${await layer(page)}, not plate`)
    need(await until(() => page.evaluate(`!!${OF10}`), 5000), 'slide 10\'s plate is not preloaded under slide 9 (past its wait)')
    // every frame from here: is slide 10's element there, and is it the one marked now
    await page.evaluate(`(() => {
      ${OF10}.dataset.venueMark = 'kept'
      const m = window.__plate10 = { frames: 0, lost: 0, other: 0 }
      const tick = () => { const v = ${OF10}; m.frames++; if (!v) m.lost++; else if (v.dataset.venueMark !== 'kept') m.other++; requestAnimationFrame(tick) }
      requestAnimationFrame(tick)
    })()`)
    const arrivals = []
    for (const n of [10, 9, 10]) {
      await page.evaluate((k) => { location.hash = `#/${k}` }, n)
      need(await until(async () => (await slideNo(page)) === n, 5000), `#/${n} went to slide ${await slideNo(page)}`)
      if (n === 10) {
        const t0 = Date.now()
        const t = await until(() => page.evaluate(PLATE_AT, 10), 1000, 20)
        arrivals.push(t ? Date.now() - t0 : null)
        need(t > 0, `slide 10's plate is not playing within 1 s of the step (layer ${await layer(page)})`)
      }
      await sleep(2000)
    }
    const m = await page.evaluate(() => window.__plate10)
    console.log(`     plates-layout-none-keeps-its-plate: ${m.frames} frames, slide 10's element gone in ${m.lost}, another in ${m.other}; playing ${arrivals.map((v) => `${v} ms`).join(', ')} after the steps to 10`)
    need(m.lost === 0 && m.other === 0, `slide 10's plate element was dropped (${m.lost} frames without it) or made again (${m.other} frames another)`)
    need(!page.errors.length, `page errors: ${page.errors.join('; ')}`)
  } finally { await ctx.close() }
})

// The world taking slide 9 back (a rebuilt world, a late one) before its grains stand must not show the
// world without the picture (rc.3 did, for the time it took to load, sample and place them: black, then a
// pop). In the page, every frame from `on`: the layer, whether the still is up (opacity > 0.9) and whether
// the grains are revealed in the world; a frame with the world as the layer and neither is a missing
// picture. `back` counts the layer turning to the world from the plate or the still, `fadingAfter` the
// frames the still dissolves once it has (a still that came back to cover must go at once, not dissolve), `coverOut`
// the cover going over a short fade instead (rc.6, the 'world' look's 500 ms: its grains are not the still).
// Frames count from when the slide's takeover is in the page: before it, at the page's start (CI's software
// renderer: 257 ms in, before the slide's component had mounted, rc.5 run 47290890650), the slide has nothing yet.
const MISSING_MONITOR = (no = 9) => {
  const m = window.__missing = { on: false, frames: 0, worldFrames: 0, back: 0, fadingAfter: 0, coverOut: null, prev: null, log: [], drawn: false }
  const tick = () => {
    const l = document.documentElement.dataset.stageLayer
    m.drawn ||= !!document.querySelector(`.slidev-page-${no} .stage-takeover`)
    if (m.on && m.drawn) {
      const world = l === 'world' || l === 'world-floor'
      if (world && m.prev !== null && m.prev !== 'world' && m.prev !== 'world-floor') m.back++
      const s = document.querySelector(`.slidev-page-${no} .st-still`)
      if (m.back && s && s.classList.contains('fading')) {
        // the 'world' cover goes over 500 ms (rc.6): a short fade, not the dissolve (`ms`) again
        const dur = parseFloat(getComputedStyle(s).transitionDuration) || 0
        if (dur > 0 && dur <= 0.6) { const t = performance.now(); m.coverOut ||= { from: t, to: t, dur, frames: 0 }; m.coverOut.to = t; m.coverOut.frames++ }
        else m.fadingAfter++
      }
      if (world) {
        m.worldFrames++
        const up = !!s && s.complete !== false && Number(getComputedStyle(s).opacity) > 0.9
        const h = window.__stage?.probe, p = h?.overlay?.getObjectByName('takeover:' + no) || h?.scene?.getObjectByName('takeover:' + no)
        // the grains count where they are drawn and the canvas they are drawn in is there (a booted world fades in)
        const c = document.querySelector('.stage canvas'), seen = c ? Number(getComputedStyle(document.querySelector('.stage canvas')).opacity) : 0
        const grains = !!p && p.visible && p.material.uniforms.uReveal.value >= 1 && seen > 0.9
        if (!up && !grains) { m.frames++; if (m.log.length < 6) m.log.push(`${Math.round(performance.now())} ms: still ${s ? getComputedStyle(s).opacity : 'none'}, grains ${p ? (p.visible ? p.material.uniforms.uReveal.value : 'hidden') : 'none'}, canvas ${seen.toFixed(2)}`) }
      }
      m.prev = l
    }
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}
// A few pictures of the hand-back (as soon as the world has the slide again, one after another): their mean
// luma against the settled slide's. The monitor above is the frame-by-frame check; these are what was seen.
// (VENUE_SHOTS=dir keeps them, with the layer and the still's state at each)
async function handBackLuma(page, n = 3, no = 9) {
  const out = []
  for (let i = 0; i < n; i++) {
    const png = await page.screenshot({ type: 'png' })
    if (process.env.VENUE_SHOTS) {
      const how = await page.evaluate((q) => { const s = document.querySelector(q); return `${document.documentElement.dataset.stageLayer}-${s ? (s.complete ? 'still' : 'still-loading') + getComputedStyle(s).opacity : 'nostill'}` }, STILL(no))
      await mkdir(process.env.VENUE_SHOTS, { recursive: true })
      await writeFile(join(process.env.VENUE_SHOTS, `${Date.now()}-${i}-${how}.png`), png)
    }
    const { l } = pngLuma(png); let t = 0; for (const v of l) t += v; out.push(t / l.length)
  }
  return out
}
// the cover's going: 'world' fades it over 500 ms (rc.6), the looks whose grains are the still take it at once
function coverOutOk(no, m) {
  const c = m.coverOut
  if (LOOK_AT[no] === 'world') {
    need(c && c.frames > 0, 'the \'world\' cover did not fade (it went at once)')
    const span = c.to - c.from
    console.log(`     the cover faded over ${c.dur * 1000} ms (${c.frames} frames seen fading, ${Math.round(span)} ms)`)
    need(span <= 900, `the 'world' cover took ${Math.round(span)} ms to go`)
  } else need(!c, `the cover faded (${JSON.stringify(c)}): it goes at once where the grains are the still`)
}
const meanLuma = async (page) => { const { l } = pngLuma(await page.screenshot({ type: 'png' })); let t = 0; for (const v of l) t += v; return t / l.length }

// A world rebuilt on the takeover's slide once its still has gone (a watchdog's tier step; here the check's choice of
// another tier, which takes the same road: the slide's plate over the rebuild, the world given the slide back,
// `slidev-stage:rebuilt`): the grains come back in the new world, revealed, and the still does not dissolve again
// (rc.2 brought it back at full opacity and dissolved it again). rc.4: while the new world places its grains, the
// still covers the hand-back (back at once, gone at once two frames after the grains): no frame without the picture.
scenario('takeover-rebuild-keeps-still-gone', {}, () => takeoverRebuild(9))
scenario('takeover-world-rebuild-keeps-still-gone', {}, () => takeoverRebuild(11))
scenario('takeover-seamless-rebuild-keeps-still-gone', {}, () => takeoverRebuild(12))
async function takeoverRebuild(no) {
  const name = `${PREFIX[no]}-rebuild-keeps-still-gone`
  const ctx = await context()
  await ctx.addInitScript(() => { window.__rebuilt = []; window.addEventListener('slidev-stage:rebuilt', (e) => window.__rebuilt.push(e.detail?.tier)) })
  await ctx.addInitScript(MISSING_MONITOR, no)
  try {
    const page = await open(ctx, `/${no - 1}`)
    need(await waitLayer(page, 'world', 30000), `slide ${no - 1}: layer ${await layer(page)}, not world`)
    await page.keyboard.press('ArrowRight')
    need(await until(async () => (await slideNo(page)) === no, 5000), `→ from slide ${no - 1} went to ${await slideNo(page)}`)
    // the grains revealed, then the still gone: before the slide's component has mounted (its chunk late on a slow
    // runner) there is no still to be gone, and 'settled' was taken of the still (CI run 50943850260/1: 149.7, where
    // the 'world' look settles at 42.7; locally with slide 11's chunk held to the arrival: 148.9, the still at 0.996)
    need(await until(() => grainsNoStill(page, no), 40000), 'the still did not let go of the grains')
    await sleep(500)
    const settled = await meanLuma(page)
    // from here on: no frame without the picture, and the still never dissolves again
    await page.evaluate(() => { window.__missing.on = true })
    const was = await page.evaluate(() => window.__stage.tier)
    const want = was === 2 ? 1 : 2
    await page.evaluate((t) => window.dispatchEvent(new CustomEvent('slidev-stage:check-choice', { detail: { mode: 'live', tier: t } })), want)
    need(await until(() => page.evaluate(() => window.__rebuilt.length > 0), 30000), `the world was not rebuilt at tier ${want} (tier ${await page.evaluate(() => window.__stage.tier)})`)
    need(await until(() => page.evaluate(() => window.__missing.back > 0), 10000, 10), `the world did not take the slide back (layer ${await layer(page)})`)
    const lumas = await handBackLuma(page, 3, no)
    const got = await until(async () => { const g = await page.evaluate(TAKEOVER_GRAINS, no); return g && g.reveal >= 1 && g.tier === want ? g : null }, 30000, 100)
    need(got, `no takeover grains revealed in the rebuilt world (${JSON.stringify(await page.evaluate(TAKEOVER_GRAINS, no))})`)
    need(await until(() => page.evaluate((q) => !document.querySelector(q), STILL(no)), 2000, 20), 'the still that covered the hand-back stays over the grains')
    await sleep(1500)
    const m = await page.evaluate(() => window.__missing)
    console.log(`     ${name}: tier ${was} → ${want}, ${got.n} grains revealed; ${m.worldFrames} frames of the world, ${m.frames} without the picture, ${m.fadingAfter} of the still dissolving again; mean luma settled ${settled.toFixed(1)}, at the hand-back ${lumas.map((v) => v.toFixed(1)).join(', ')}`)
    need(m.frames === 0, `${m.frames} frame(s) of the world without the picture at the hand-back: ${m.log.join('; ')}`)
    need(m.fadingAfter === 0, `the still dissolved again after the rebuild (${m.fadingAfter} frames)`)
    coverOutOk(no, m)
    need(lumas.every((v) => v >= 0.6 * settled), `the hand-back went dark: mean luma ${lumas.map((v) => v.toFixed(1)).join(', ')} against ${settled.toFixed(1)} settled`)
    need(!page.errors.length, `page errors: ${page.errors.join('; ')}`)
  } finally { await ctx.close() }
}

// A world that boots late (a slow machine's first load; here its data held back 12 s in the page): at 8 s the
// takeover asks for the slide's plate, which plays under the still while the world boots, and the still fades onto
// it; once the world runs it takes the slide back, the still covering it until the grains stand, and then it goes
// at once (no second dissolve), with no frame without the picture.
scenario('takeover-late-boot-plate', {}, () => takeoverLateBoot(9))
scenario('takeover-world-late-boot-plate', {}, () => takeoverLateBoot(11))
scenario('takeover-seamless-late-boot-plate', {}, () => takeoverLateBoot(12))
async function takeoverLateBoot(no) {
  const name = `${PREFIX[no]}-late-boot-plate`
  const ctx = await context()
  await ctx.addInitScript(MISSING_MONITOR, no)
  await ctx.addInitScript((ms) => {
    const f = window.fetch
    window.fetch = function (u, ...a) { return /space\.json/.test(String(u?.url ?? u)) ? new Promise((r) => setTimeout(r, ms)).then(() => f.call(this, u, ...a)) : f.call(this, u, ...a) }
  }, 12000)
  try {
    const page = await open(ctx, `/${no}`)
    const t0 = Date.now()
    await page.evaluate(() => { window.__missing.on = true })
    need(await waitLayer(page, 'plate', 12000), `no plate while the world boots: layer ${await layer(page)} ${((Date.now() - t0) / 1000).toFixed(1)} s after the slide opened`)
    const plateAt = (Date.now() - t0) / 1000
    need(await page.evaluate(() => !window.__stage.probe), 'the world was up before the plate: the boot was not held back')
    const t = await until(() => page.evaluate(() => Math.max(0, ...[...document.querySelectorAll('.stage .plate video')].map((v) => v.currentTime))), 5000)
    need(t > 0, 'the plate is not playing')
    need(await until(() => page.evaluate((q) => { const s = document.querySelector(q); return !s || s.classList.contains('fading') }, STILL(no)), 5000),
      'the still does not fade onto the plate')
    need(await until(() => page.evaluate(() => window.__missing.back > 0), 30000, 10), `the world did not take the slide back from the plate (layer ${await layer(page)})`)
    const backAt = (Date.now() - t0) / 1000
    const lumas = await handBackLuma(page, 3, no)
    const got = await until(async () => { const g = await page.evaluate(TAKEOVER_GRAINS, no); return g && g.reveal >= 1 ? g : null }, 30000, 100)
    need(got, `no takeover grains revealed once the world ran (${JSON.stringify(await page.evaluate(TAKEOVER_GRAINS, no))})`)
    need(await until(() => page.evaluate((q) => !document.querySelector(q), STILL(no)), 2000, 20), 'the still that covered the hand-back stays over the grains')
    await sleep(1000)
    const settled = await meanLuma(page)
    const m = await page.evaluate(() => window.__missing)
    console.log(`     ${name}: the plate at ${plateAt.toFixed(1)} s, the world back at ${backAt.toFixed(1)} s, ${got.n} grains at tier ${got.tier}; ${m.worldFrames} frames of the world, ${m.frames} without the picture, ${m.fadingAfter} of the still dissolving again; mean luma at the hand-back ${lumas.map((v) => v.toFixed(1)).join(', ')}, settled ${settled.toFixed(1)}`)
    need(m.frames === 0, `${m.frames} frame(s) of the world without the picture at the hand-back: ${m.log.join('; ')}`)
    need(m.fadingAfter === 0, `the still dissolved again once the world ran (${m.fadingAfter} frames)`)
    coverOutOk(no, m)
    need(lumas.every((v) => v >= 0.6 * settled), `the hand-back went dark: mean luma ${lumas.map((v) => v.toFixed(1)).join(', ')} against ${settled.toFixed(1)} settled`)
    need(!page.errors.length, `page errors: ${page.errors.join('; ')}`)
  } finally { await ctx.close() }
}

// <StageSoundtrack :clip-at="0"> on a recorded clip slide (the owner, 4 Dec, on the deployed preview in Safari: silent;
// the music started on the next slide). rc.6 started the cue's music from an animation frame, outside the press that
// brought the slide, and a browser that wants a gesture for sound refused it. The headless browsers here let any
// play() through (headless Chromium ignores --autoplay-policy=user-gesture-required: measured), so the page gets
// Safari's rule (GESTURE_RULE): an unmuted play() is refused unless it runs within a press (the press's own task:
// its handlers and their microtasks, not a later frame or timer) or the element has already played within one.
// From slide 12, → : slide 13's track is playing within 1 s of the press. Run in the WebKit job too.
const GESTURE_RULE = () => {
  let pressed = false
  // the press holds until the end of its task: the first timer or animation frame after it is no longer the press
  const press = () => { pressed = true; const off = () => { pressed = false }; setTimeout(off, 0); requestAnimationFrame(off) }
  for (const t of ['keydown', 'pointerdown', 'mousedown', 'touchstart']) addEventListener(t, press, true)
  const unlocked = new WeakSet(), play = HTMLMediaElement.prototype.play
  window.__refused = []
  window.__isUnlocked = (e) => unlocked.has(e)
  window.__presses = 0
  // a trace for a failure's message: each press, each slide change, each play() and what the rule made of it
  const t0 = performance.now(), at = () => Math.round(performance.now() - t0)
  window.__trace = []
  addEventListener('keydown', (e) => { window.__presses++; window.__trace.push(`${at()} keydown ${e.key}`) }, true)
  addEventListener('hashchange', () => window.__trace.push(`${at()} hash ${location.hash}${pressed ? ' (in the press)' : ''}`))
  HTMLMediaElement.prototype.play = function (...a) {
    const name = (this.currentSrc || this.src || '').split('/').pop() || '(no src)'
    const refuse = !this.muted && !pressed && !unlocked.has(this)
    window.__trace.push(`${at()} play ${name}${this.muted ? ' muted' : ''} v${this.volume} ${pressed ? 'in the press' : unlocked.has(this) ? 'unlocked' : 'no press'}${refuse ? ' REFUSED' : ''}`)
    if (refuse) {
      window.__refused.push(this.currentSrc || this.src)
      return Promise.reject(new DOMException('play() with no press (the venue suite\'s gesture rule)', 'NotAllowedError'))
    }
    if (pressed && !this.muted) unlocked.add(this)   // a muted play does not unlock sound (Safari)
    return play.apply(this, a)
  }
}
// the music's own state, for a failure's message: its tracks, the cues the soundtrack knows, the trace above
const MUSIC_STATE = () => {
  const m = globalThis[Symbol.for('slidev-addon-stage/music')]?.m, g = globalThis[Symbol.for('slidev-addon-stage/soundtrack')]
  const tracks = m ? m.tracks().map((t) => ({ src: t.src, loaded: t.loaded, parked: t.parked, unlocked: t.unlocked, priming: t.priming, paused: t.e.paused, attr: t.e.getAttribute('src'), current: m.current === t })) : null
  const cues = g ? [...g.cues].map(([s, p]) => `${s}@${[...p].join(',')}`) : null
  return JSON.stringify({ tracks, cues, buffering: document.documentElement.dataset.videoBuffering ?? null, presses: g?.presses ?? null, trace: (window.__trace || []).map((l) => l.replace(/data:audio\/wav;base64,[A-Za-z0-9+/=]+|wav;base64,[A-Za-z0-9+/=]+/g, 'silence.wav')) })
}
// For the trace (after GESTURE_RULE): the slide's changes, the soundtracks mounted, and the main thread held past 80 ms
const PAGE_WATCH = () => {
  const t0 = performance.now(), at = () => Math.round(performance.now() - t0)
  let slide = null, tracks = -1, last = performance.now()
  setInterval(() => {
    const now = performance.now(), tr = window.__trace
    if (!tr) return
    if (now - last > 80) tr.push(`${at()} main thread held ${Math.round(now - last)} ms`)
    last = now
    const s = window.__stage?.state?.()?.slide ?? null, n = document.querySelectorAll('.stage-soundtrack').length
    if (s !== slide) { slide = s; tr.push(`${at()} slide ${s}`) }
    if (n !== tracks) { tracks = n; tr.push(`${at()} soundtracks mounted ${n}`) }
  }, 10)
}
// E11 (LPPM's harvest, rc.10): an iPhone opening straight onto a clip slide, no gesture yet on the page. iOS refuses a
// play() without one, muted too (Low Power Mode); IPHONE_RULE gives the page that rule (presses: the events iOS starts
// sound in; an element played within one may play again, as iOS keeps it). Opened on slide 3 (its clip autoplays): the clip is refused and stays stopped, the player marks
// html[data-video-tap-to-play]; one → press starts the clip with its sound and is used up by it (still slide 3); the next
// press is the deck's again. Run in the WebKit job too.
const IPHONE_RULE = () => {
  let pressed = false
  const press = () => { pressed = true; const off = () => { pressed = false }; setTimeout(off, 0); requestAnimationFrame(off) }
  for (const t of ['keydown', 'pointerup', 'touchend', 'click', 'mouseup']) addEventListener(t, press, true)
  const play = HTMLMediaElement.prototype.play, unlocked = new WeakSet()
  window.__refusedClips = 0
  window.__plays = []
  HTMLMediaElement.prototype.play = function (...a) {
    // an element that has played within a press may play again (iOS keeps it unlocked: a new load does not lock it)
    const refuse = !pressed && this.tagName === 'VIDEO' && !unlocked.has(this)
    if (pressed && this.tagName === 'VIDEO') unlocked.add(this)
    window.__plays.push(`${Math.round(performance.now())} ${this.tagName} ${this.muted ? 'muted' : 'sound'}${pressed ? ' in a press' : ''}${refuse ? ' REFUSED' : ''}`)
    if (refuse) { window.__refusedClips++; return Promise.reject(new DOMException('play() with no press (the venue suite\'s iPhone rule)', 'NotAllowedError')) }
    const p = play.apply(this, a)
    p.catch((e) => window.__plays.push(`${Math.round(performance.now())} ${this.tagName} rejected ${e.name}`))
    return p
  }
}
scenario('clip-tap-starts-on-cold-open', {}, async () => {
  const ctx = await context()
  await ctx.addInitScript(IPHONE_RULE)
  try {
    const page = await open(ctx, '/3')
    const clip = () => page.evaluate(() => { const v = document.querySelector('.slidev-page-3 .video-player video') || [...document.querySelectorAll('.video-player video')].find((e) => e.closest('[data-slidev-no="3"]')); return v ? { paused: v.paused, muted: v.muted, t: v.currentTime } : null })
    need(await until(() => page.evaluate(() => document.documentElement.dataset.videoTapToPlay === '1'), 20000), `the refused clip armed no tap: ${JSON.stringify(await clip())}, refused ${await page.evaluate(() => window.__refusedClips)}`)
    const before = await clip()
    need(before && before.paused, `the clip plays without a press: ${JSON.stringify(before)}`)
    await page.keyboard.press('ArrowRight')
    need(await until(async () => { const c = await clip(); return c && !c.paused && !c.muted && c.t > 0.1 }, 10000), `one press did not start the clip with its sound: ${JSON.stringify(await clip())}; plays ${JSON.stringify(await page.evaluate(() => window.__plays))}, armed ${await page.evaluate(() => document.documentElement.dataset.videoTapToPlay ?? null)}`)
    await sleep(800)
    need(await slideNo(page) === 3, `the press that started the clip went on to slide ${await slideNo(page)}`)
    need(await page.evaluate(() => !document.documentElement.dataset.videoTapToPlay), 'the tap is still armed after it started the clip')
    await page.keyboard.press('ArrowRight')
    need(await until(async () => (await slideNo(page)) !== 3, 5000), 'the next press did not go on: the deck lost its keys')
    need(!page.errors.length, `page errors: ${page.errors.join('; ')}`)
  } finally { await ctx.close() }
})
scenario('music-clip-at-on-arrival', {}, async () => {
  const ctx = await context()
  await ctx.addInitScript(GESTURE_RULE)
  await ctx.addInitScript(PAGE_WATCH)
  try {
    const page = await open(ctx, '/12')
    const refused = await page.evaluate(async () => { const a = new Audio('audio/venue_cue.ogg'); try { await a.play(); a.pause(); return false } catch (e) { return e.name } })
    need(refused, 'the gesture rule is not on: a play() with no press was allowed')
    // the press comes once slide 13 is mounted beside 12 and its cue is known: what this scenario is about is the entry's
    // play inside the press that brings the slide. A fixed 1.5 s came before that mount in WebKit on a loaded runner (CI
    // 49779544247: the press at 2.2 s, slide 13 mounted at 3.0 s after the main thread was held, its music begun there on
    // an element the press had unlocked, and not yet moving 1 s on)
    need(await until(() => page.evaluate(() => !!globalThis[Symbol.for('slidev-addon-stage/soundtrack')]?.cues?.get('audio/venue_cue.ogg')?.has(13)), 20000), 'slide 13\'s cue is not known 20 s after opening slide 12')
    await sleep(300)
    await page.keyboard.press('ArrowRight')
    const t0 = Date.now()
    need(await until(async () => (await slideNo(page)) === 13, 5000), `→ from slide 12 went to ${await slideNo(page)}`)
    const CUE = () => { const e = [...window.__media].find((m) => (m.currentSrc || m.src).includes('venue_cue.ogg')); return e ? { paused: e.paused, muted: e.muted, t: e.currentTime, refused: window.__refused.filter((s) => s.includes('venue_cue')).length } : null }
    const got = await until(async () => { const c = await page.evaluate(CUE); return c && !c.paused && !c.muted && c.t > 0.05 ? c : null }, 1000, 20)
    const ms = Date.now() - t0
    console.log(`     music-clip-at-on-arrival: ${got ? `slide 13's music playing ${ms} ms after the press (at ${got.t.toFixed(2)} s; plays refused on the way: ${got.refused})` : `not playing: ${JSON.stringify(await page.evaluate(CUE))}`}`)
    if (process.env.VENUE_TRACE || WEBKIT || !got) console.log(`     music-clip-at-on-arrival: ${await page.evaluate(MUSIC_STATE)}; page errors: ${JSON.stringify(page.errors)}`)
    need(got, `slide 13's music is not playing 1 s after the press: ${JSON.stringify(await page.evaluate(CUE))}; ${await page.evaluate(MUSIC_STATE)}`)
    need(!page.errors.length, `page errors: ${page.errors.join('; ')}`)
  } finally { await ctx.close() }
})

// rc.8's review (HIGH): rc.8 had a press in the audience's window unlock only the current and the next slide's clipAt
// tracks. A talk driven from the presenter's window (or a clicker focused on it) brings a slide with no press in the
// audience's window, and Safari refuses that entry's own unlock: the music waited for good. Under Safari's rule
// (GESTURE_RULE), one press in the audience's window on slide 2 unlocks every cue in the deck (slides 13 and 14):
// each played inside the press (a twentieth of a second of silence, at volume 0), paused, and given no file: of slide
// 14's four-minute track (~2.4 MB, served at 48 KB/s) nothing comes. Then the presenter's window alone goes on to 13 and 14:
// each one's music plays on arriving. Run in the WebKit job too.
const LOUD = () => {
  // an element that sounds above 0 and is not the music's current track: every playing / volumechange / timeupdate
  window.__loud = []
  const seen = new WeakSet(), play = HTMLMediaElement.prototype.play
  HTMLMediaElement.prototype.play = function (...a) {
    if (this.tagName === 'AUDIO' && !seen.has(this)) {
      seen.add(this)
      const look = () => {
        const v = this.__nativeVolume ?? this.volume, m = globalThis[Symbol.for('slidev-addon-stage/music')]?.m
        if (window.__cuesQuiet && !this.paused && !this.muted && v > 0 && m?.current?.e !== this) window.__loud.push(`${(this.currentSrc || this.src).slice(0, 40)} at ${v}`)
      }
      for (const k of ['playing', 'volumechange', 'timeupdate']) this.addEventListener(k, look)
    }
    return play.apply(this, a)
  }
}
// what the music says of itself (stage/sound-status.js's report: playing, refused, stalled …)
const SOUND_REPORT = () => globalThis[Symbol.for('slidev-addon-stage/sound-status')]?.report?.music ?? null
// the music's cue tracks (slides 13 and 14), as its player holds them
const CUES = () => (globalThis[Symbol.for('slidev-addon-stage/music')]?.m?.tracks() || []).filter((t) => /venue_cue2?\.ogg$/.test(t.src)).map(({ src, e, unlocked, loaded }) =>
  ({ cue: src.split('/').pop(), paused: e.paused, volume: e.__nativeVolume ?? e.volume, loaded, src: (e.getAttribute('src') || '').slice(0, 30), unlocked: unlocked && window.__isUnlocked(e) }))
scenario('music-cues-unlocked-on-first-press', {}, async () => {
  const was = root
  root = SHAPED
  shape({ re: /venue_cue2\.ogg$/, bps: 48 * 1024 })
  const ctx = await context()
  await ctx.addInitScript(GESTURE_RULE)
  await ctx.addInitScript(LOUD)
  try {
    const audience = await open(ctx, '/2'), presenter = await open(ctx, '/presenter/2')
    await sleep(4000)   // every slide mounted (Slidev mounts the rest after 3 s)
    await audience.evaluate(() => { window.__cuesQuiet = true })
    await audience.keyboard.press('Shift')   // a press that goes nowhere
    const cues = await until(async () => { const c = await audience.evaluate(CUES); return c.length === 2 && c.every((x) => x.unlocked && x.paused) ? c : null }, 8000)
    need(cues, `one press did not unlock both cues: ${JSON.stringify(await audience.evaluate(CUES))}`)
    const size = (await stat(join(served, 'audio', 'venue_cue2.ogg'))).size
    const b1 = sentOf('venue_cue2.ogg')
    await sleep(4000)
    const b2 = sentOf('venue_cue2.ogg')
    console.log(`     music-cues-unlocked-on-first-press: ${JSON.stringify(cues)}; slide 14's track: ${b1} B sent by the unlock, ${b2} B 4 s on, of ${size} B`)
    need(b2 - b1 < 16 * 1024, `slide 14's track went on loading after its unlock: ${b1} → ${b2} B in 4 s (of ${size})`)
    need(b2 < size * 0.25, `slide 14's track was loaded (${b2} of ${size} B) by a press on slide 2`)
    need(cues.every((c) => !c.loaded && !c.src), `a cue was given its file by a press two slides and more away: ${JSON.stringify(cues)}`)
    const loud = await audience.evaluate(() => window.__loud)
    need(!loud.length, `an element other than the music sounded while the tracks were unlocked: ${loud.join('; ')}`)
    await audience.evaluate(() => { window.__cuesQuiet = false })
    // the presenter's window alone takes the deck on: no press in the audience's
    const presses = await audience.evaluate(() => window.__presses)
    for (let n = 3; n <= 13; n++) {
      await presenter.keyboard.press('ArrowRight')
      need(await until(async () => (await slideNo(audience)) === n, 5000), `the presenter's → did not bring the audience to ${n} (on ${await slideNo(audience)})`)
      await sleep(n === 13 ? 0 : 250)
    }
    const CUE = (name) => audience.evaluate((nm) => { const e = [...window.__media].find((m) => (m.currentSrc || m.src || '').includes(nm)); return e ? { paused: e.paused, t: e.currentTime, volume: e.__nativeVolume ?? e.volume, refused: window.__refused.filter((s) => s.includes(nm)).length } : null }, name)
    const at13 = await until(async () => { const c = await CUE('venue_cue.ogg'); return c && !c.paused && c.t > 0.05 && c.volume > 0 ? c : null }, 3000)
    need(at13, `slide 13's music is not playing, brought from the presenter's window: ${JSON.stringify(await CUE('venue_cue.ogg'))}`)
    await sleep(1000)
    await presenter.keyboard.press('ArrowRight')
    need(await until(async () => (await slideNo(audience)) === 14, 5000), `the presenter's → did not bring the audience to 14 (on ${await slideNo(audience)})`)
    const sounds14 = async () => { const c = await CUE('venue_cue2.ogg'); return c && !c.paused && c.t > 0.05 && c.volume > 0 ? c : null }
    let at14 = await until(sounds14, 4000)
    // (rc.11) WebKit's player can stand with its data loaded and never play (CI 22 Dec: 2 in 30 on an EPYC 7763
    // runner, 1 in 26 on others): the music's watch says `stalled` and reloads it, and WebKit buffers some 14 s again
    // before it starts. Only then is it given longer, and the line says so; a late start the watch did not see fails.
    // In Chromium the watch has no stall to see here: no extra time, and (the runner) a `stalled` fails the scenario
    if (!at14 && WEBKIT) {
      let saw = false
      at14 = await until(async () => { if ((await audience.evaluate(SOUND_REPORT)) === 'stalled') saw = true; return saw ? sounds14() : null }, 14000, 100)
      if (at14) console.log(`     music-cues-unlocked-on-first-press: slide 14's music stalled; the watch reloaded it (playing at ${at14.t.toFixed(2)} s)`)
    }
    need(at14, `slide 14's music is not playing, brought from the presenter's window: ${JSON.stringify(await CUE('venue_cue2.ogg'))}, the music says ${await audience.evaluate(SOUND_REPORT)}`)
    need(await audience.evaluate(() => window.__presses) === presses, 'a press reached the audience\'s window')
    console.log(`     music-cues-unlocked-on-first-press: from the presenter's window, slide 13's music at ${at13.t.toFixed(2)} s, slide 14's at ${at14.t.toFixed(2)} s`)
    need(!audience.errors.length, `page errors: ${audience.errors.join('; ')}`)
  } finally { await ctx.close(); unshape(); root = was }
})

// rc.11: the music's watch (stage/soundtrack.js createMusic). WebKit on Linux, CI 22 Dec 2026: slide 14's track said
// `playing` and its clock stood at 0.003 s for good with a minute of the file buffered; LPPM's music was not heard and
// nothing said so. A track that should play and whose clock stands still is loaded again at its second and played on.
// Here every response for slide 14's track is held after 48 KB (about 6 s of it) but the reload's: a load() on its
// element while it plays (the watch's; the engine's own first load is of a paused element) sets a cookie, and a request
// with it comes whole. Chromium plays those seconds and stands; WebKit (which starts a stream once it has some 14 s)
// never starts. The music reports `stalled`, and the reload goes on past where it stood, from that second, the report
// back to `playing`. Without the watch the clock stands for good. Run in the WebKit job too.
const RELOAD_COOKIE = () => {
  const load = HTMLMediaElement.prototype.load
  HTMLMediaElement.prototype.load = function (...a) {
    if (!this.paused && /venue_cue2/.test(this.currentSrc || this.getAttribute('src') || '')) document.cookie = 'venue_reload=1; path=/'
    return load.apply(this, a)
  }
}
scenario('music-stall-reloads', { stalls: true }, async () => {
  const was = root
  root = SHAPED
  shape({ re: /venue_cue2\.ogg$/, bps: 64 * 1024, cutAt: 48 * 1024, unlessCookie: 'venue_reload=1' })
  const ctx = await context()
  await ctx.addInitScript(RELOAD_COOKIE)
  try {
    const page = await open(ctx, '/14')
    const cue = () => page.evaluate(() => { const e = [...window.__media].find((m) => (m.currentSrc || m.src || '').includes('venue_cue2')); return e ? { t: e.currentTime, paused: e.paused, rs: e.readyState, ns: e.networkState } : null })
    let stood = 0
    const stalled = await until(async () => { const c = await cue(); if (c) stood = Math.max(stood, c.t); return (await page.evaluate(SOUND_REPORT)) === 'stalled' }, 30000, 100)
    need(stalled, `the music did not say stalled: ${await page.evaluate(SOUND_REPORT)}, ${JSON.stringify(await cue())}`)
    // played on from its second: the first reading past 0.05 s after the reload's reset is not back at the top
    let reset = false, first = null
    const on = await until(async () => {
      const c = await cue(); if (!c) return null
      if (c.t < 0.05) reset = true; else if (reset && first == null) first = c.t
      return !c.paused && c.t > stood + 1 ? c : null
    }, 20000, 100)
    need(on, `the music stood at ${stood.toFixed(2)} s after its reload: ${JSON.stringify(await cue())}`)
    if (stood > 1 && first != null) need(first >= stood - 0.5, `the reload played from ${first.toFixed(2)} s, not from ${stood.toFixed(2)} s`)
    need(await until(async () => (await page.evaluate(SOUND_REPORT)) === 'playing', 3000), `the report after the reload: ${await page.evaluate(SOUND_REPORT)}`)
    console.log(`     music-stall-reloads: stood at ${stood.toFixed(2)} s; ${on.t.toFixed(2)} s after its reload${first != null ? ` (first reading ${first.toFixed(2)} s)` : ''}`)
    need(!page.errors.length, `page errors: ${page.errors.join('; ')}`)
  } finally { await ctx.close(); unshape(); root = was }
})

// rc.11's review: the watch's other path. A track whose clock stands with its data there (readyState 4, the file whole)
// is reloaded 1.5 s on, not 6 (WebKit stood so with 14 s buffered, CI 22 Dec 2026). Here the track's playbackRate is
// set to 0 once it has played a second: not paused, its clock still; a load() sets it back to its default (1), as a
// reload of a stuck WebKit player starts it again.
const RATE_ZERO = () => {
  const iv = setInterval(() => {
    const e = [...(window.__media || [])].find((m) => (m.currentSrc || m.src || '').includes('venue_cue2'))
    if (e && !e.paused && e.currentTime > 1) { e.playbackRate = 0; window.__stoodAt = e.currentTime; clearInterval(iv) }
  }, 50)
}
scenario('music-stall-ready-reloads', { stalls: true }, async () => {
  const ctx = await context()
  await ctx.addInitScript(RATE_ZERO)
  try {
    const page = await open(ctx, '/14')
    const cue = () => page.evaluate(() => { const e = [...window.__media].find((m) => (m.currentSrc || m.src || '').includes('venue_cue2')); return e ? { t: e.currentTime, paused: e.paused, rate: e.playbackRate, rs: e.readyState } : null })
    need(await until(() => page.evaluate(() => window.__stoodAt), 30000), `slide 14's music never played a second: ${JSON.stringify(await cue())}`)
    const stoodAt = await page.evaluate(() => window.__stoodAt), t0 = Date.now()
    const report = () => page.evaluate(() => globalThis[Symbol.for('slidev-addon-stage/sound-status')]?.report ?? null)
    need(await until(async () => (await report())?.music === 'stalled', 12000, 50), `the music did not say stalled: ${JSON.stringify(await report())}, ${JSON.stringify(await cue())}`)
    const said = Date.now() - t0, r = await report()
    need(said < 5500, `stalled said ${said} ms after the clock stood: the 6 s path, not the 1.5 s one (its data was there)`)
    need(r.data === true && r.press === false, `the report: ${JSON.stringify(r)}`)
    // played on from its second (seekable said so): the first reading past 0.05 s after the reload's reset is not its top
    let reset = false, first = null
    const on = await until(async () => {
      const c = await cue(); if (!c) return null
      if (c.t < 0.05) reset = true; else if (reset && first == null) first = c.t
      return !c.paused && c.rate === 1 && c.t > stoodAt + 1 ? c : null
    }, 10000, 50)
    need(on, `the music stood at ${stoodAt.toFixed(2)} s after its reload: ${JSON.stringify(await cue())}`)
    if (first != null) need(first >= stoodAt - 0.5, `the reload played from ${first.toFixed(2)} s, not from ${stoodAt.toFixed(2)} s`)
    need(await until(async () => (await report())?.music === 'playing', 3000), `the report after the reload: ${JSON.stringify(await report())}`)
    console.log(`     music-stall-ready-reloads: stood at ${stoodAt.toFixed(2)} s; stalled said ${said} ms on; playing on at ${on.t.toFixed(2)} s`)
    need(!page.errors.length, `page errors: ${page.errors.join('; ')}`)
  } finally { await ctx.close() }
})

// rc.11's review, blockers 1 and 3: the line drops mid-play and the watch's reloads get no answer. Up to the review a
// failed reload said `paused` for good, and after three reloads nothing tried again while the line said it did; LPPM's
// setup (presenter view, the presses in the presenter's window) then had silent music until a press in the audience's.
// Here slide 14's track is held after 48 KB and its reloads (the cookie, as music-stall-reloads) are refused while
// `down`: the presenter's line must turn to "still trying; click once in the audience window" and the audience's
// window show its hint; then the line comes back and the music plays on by itself, with no press anywhere.
scenario('music-outage-recovers', { stalls: true, ms: 150000 }, async () => {
  const was = root
  root = SHAPED
  let down = true
  shape({ re: /venue_cue2\.ogg$/, bps: 64 * 1024, cutAt: 48 * 1024, unlessCookie: 'venue_reload=1', down: () => down })
  const ctx = await context()
  await ctx.addInitScript(RELOAD_COOKIE)
  try {
    const audience = await open(ctx, '/14'), presenter = await open(ctx, '/presenter/14')
    for (const [who, page] of [['audience', audience], ['presenter', presenter]]) need(await worldDrawn(page), `the ${who} window's world was not drawn in 60 s`)
    const cue = () => audience.evaluate(() => { const e = [...window.__media].find((m) => (m.currentSrc || m.src || '').includes('venue_cue2')); return e ? { t: e.currentTime, paused: e.paused } : null })
    const hint = () => audience.evaluate(() => { const h = document.querySelector('.stage-sound-hint'); return h && h.style.display !== 'none' ? h.textContent : null })
    const line = () => presenter.evaluate(() => { const l = document.querySelector('.stage-sound-status'); return l ? { state: l.dataset.state, text: l.textContent } : null })
    // the track's reloads, as the engine counts them (WebKit does not ask the server again for every load())
    const tries = () => audience.evaluate(() => (globalThis[Symbol.for('slidev-addon-stage/music')]?.m?.tracks() || []).find((t) => /venue_cue2/.test(t.src))?.tries ?? 0)
    const t0 = Date.now()
    const asks = await until(async () => { const l = await line(); return l?.state === 'stalled' && /click once in the audience window/.test(l.text) ? l : null }, 70000, 200)
    need(asks, `the presenter's line did not ask for a press: ${JSON.stringify(await line())}; ${shaping.refused} reloads refused; ${await audience.evaluate(MUSIC_STATE)}`)
    need(shaping.refused >= 1 && (await tries()) >= 3, `before the line asked for a press: ${await tries()} reloads, ${shaping.refused} requests refused`)
    need(await until(async () => (await hint()) === 'Click once to start the music again', 5000), `the audience's hint: ${await hint()}`)
    const tried = await tries()
    await presenter.keyboard.press('Shift')   // a press in the presenter's window helps nothing, and breaks nothing
    need(await until(async () => (await tries()) > tried, 20000, 200), `no more tries once the quick ones were spent (${await tries()} reloads)`)
    console.log(`     music-outage-recovers: "${asks.text}" ${((Date.now() - t0) / 1000).toFixed(1)} s on; ${await tries()} reloads, ${shaping.refused} requests refused`)
    down = false   // the line is back
    const t1 = Date.now()
    const on = await until(async () => { const c = await cue(); return c && !c.paused && c.t > 1 ? c : null }, 30000, 200)
    need(on, `the music did not come back by itself once the line was: ${JSON.stringify(await cue())}; ${await audience.evaluate(MUSIC_STATE)}`)
    need(await until(async () => (await line())?.state === 'playing', 10000), `the presenter's line after: ${JSON.stringify(await line())}`)
    need(await until(async () => !(await hint()), 5000), `the hint stayed: ${await hint()}`)
    console.log(`     music-outage-recovers: playing again ${((Date.now() - t1) / 1000).toFixed(1)} s after the line came back, at ${on.t.toFixed(2)} s`)
    need(!audience.errors.length, `page errors: ${audience.errors.join('; ')}`)
  } finally { await ctx.close(); unshape(); root = was }
})

// rc.8's review (MEDIUM): a slide's drop and click files waited for the clip, but every slide's at once (all slides
// mount within ~3 s), and the next slide's clipAt track loaded on arrival only when the press found the clip still
// buffering. Now a slide's files load while it is the current slide or the next, once no clip is buffering: on slide 2,
// nothing of slides 13–15; on 12, slide 13's track with no press; on 13, whose clip comes slowly (40 KB/s), slide 14's
// track not before the clip settles, and within a second of it; slide 15's click file once the deck is on 14.
scenario('music-loads-ahead-lazily', {}, async () => {
  const was = root
  root = SHAPED
  shape({ re: /clip_venue_b\.webm$/, bps: 40 * 1024 })
  const ctx = await context()
  try {
    const asked = new Map()   // file -> ms of its first request
    const t0 = Date.now()
    const page = await ctx.newPage()
    page.errors = []
    page.on('pageerror', (e) => { if (!WAKE_LOCK.test(e.message)) page.errors.push(e.message.slice(0, 200)) })
    page.on('request', (r) => { const m = /(venue_cue2?\.ogg|venue_click\.ogg)/.exec(r.url()); if (m && !asked.has(m[1])) asked.set(m[1], Date.now() - t0) })
    await page.goto(url('/2'), { waitUntil: 'load' })
    await page.waitForFunction(() => window.__stage?.state?.().slide > 0, null, { timeout: 60000 })
    await sleep(5000)
    need(!asked.size, `on slide 2, asked for: ${[...asked.keys()].join(', ')}`)
    // a hash change: no press (a press unlocks every cue, which asks for its metadata)
    const go = (n) => page.evaluate((k) => { location.hash = `#/${k}` }, n)
    await go(12)
    need(await until(async () => (await slideNo(page)) === 12, 5000), 'not on slide 12')
    need(await until(() => asked.has('venue_cue.ogg'), 3000), `on slide 12 slide 13's track was not asked for (asked: ${[...asked.keys()].join(', ') || 'none'})`)
    need(!asked.has('venue_cue2.ogg') && !asked.has('venue_click.ogg'), `on slide 12, asked for: ${[...asked.keys()].join(', ')}`)
    const flag = () => page.evaluate(() => document.documentElement.dataset.videoBuffering ?? null)
    await go(13)
    need(await until(async () => (await slideNo(page)) === 13, 5000), 'not on slide 13')
    const on = await until(async () => (await flag()) === '1', 3000, 20)
    need(on, 'on slide 13, with its clip coming at 40 KB/s, html[data-video-buffering] is not set')
    let off = null
    for (const end = Date.now() + 20000; Date.now() < end; await sleep(20)) {
      if ((await flag()) === null) { off = Date.now() - t0; break }
      need(!asked.has('venue_cue2.ogg'), `slide 14's track was asked for at ${asked.get('venue_cue2.ogg')} ms, while slide 13's clip was still buffering`)
    }
    need(off !== null, 'slide 13\'s clip did not settle in 20 s')
    need(await until(() => asked.has('venue_cue2.ogg'), 1500), `slide 14's track not asked for within 1.5 s of slide 13's clip settling (at ${off} ms)`)
    console.log(`     music-loads-ahead-lazily: slide 13's clip settled at ${off} ms, slide 14's track asked for at ${asked.get('venue_cue2.ogg')} ms`)
    need(!asked.has('venue_click.ogg'), 'slide 15\'s click file was asked for from slide 13')
    await go(14)
    need(await until(() => asked.has('venue_click.ogg'), 5000), 'slide 15\'s click file was not asked for from slide 14')
    need(!page.errors.length, `page errors: ${page.errors.join('; ')}`)
  } finally { await ctx.close(); unshape(); root = was }
})

// rc.8's review (MEDIUM-LOW): a clip that could not get its buffer kept html[data-video-buffering] set, and the next
// clips and the music waiting, until its slide was left. Slide 7's clip, its fetch held for good past its first 150 KB
// (its first frame, then nothing: no buffer, no `suspend` while idle, no error; Chromium retries a dropped connection
// for good as well): the flag is set, and goes at the cap, 20 s after the slide became the current one. (An error after
// `loadeddata` settles a clip too, VideoPlayer's onError → onBroke; no served file here makes this Chromium fail one:
// a WebM's demuxer reads past damaged bytes, and a dropped connection is retried.)
const FLAG_LOG = () => {
  window.__flagLog = []
  const t0 = performance.now()
  new MutationObserver(() => window.__flagLog.push([Math.round(performance.now() - t0), document.documentElement.dataset.videoBuffering ?? null]))
    .observe(document, { subtree: true, attributes: true, attributeFilter: ['data-video-buffering'] })   // no documentElement yet
  // what the clip says meanwhile (media events do not bubble; a capture listener on the document sees them)
  window.__clipEvents = []
  for (const k of ['loadeddata', 'suspend', 'abort', 'error', 'stalled', 'emptied'])
    document.addEventListener(k, (e) => { const v = e.target; if (v.tagName === 'VIDEO' && (v.currentSrc || '').includes('clip_venue_long')) window.__clipEvents.push(`${Math.round(performance.now() - t0)} ${k} rs${v.readyState} ns${v.networkState}`) }, true)
}
scenario('clip-flag-cleared-at-the-cap', {}, async () => {
  const was = root
  root = SHAPED
  shape({ re: /clip_venue_long\.webm$/, bps: 400 * 1024, cutAt: 150 * 1024 })
  const ctx = await context()
  await ctx.addInitScript(FLAG_LOG)
  try {
    const page = await open(ctx, '/7')
    const state = () => page.evaluate(() => ({ log: window.__flagLog, events: window.__clipEvents, err: document.querySelector('.slidev-page-7 video')?.error?.code ?? null }))
    need(await until(() => page.evaluate(() => (document.querySelector('.slidev-page-7 video')?.readyState ?? 0) >= 2), 15000), 'slide 7\'s clip has no first frame')
    need(await until(() => page.evaluate(() => document.documentElement.dataset.videoBuffering === '1'), 3000),
      `html[data-video-buffering] is not set while slide 7's clip is short of its buffer: ${JSON.stringify(await state())}`)
    const cleared = await until(() => page.evaluate(() => { const l = window.__flagLog; return l.length && l[l.length - 1][1] === null ? l : null }), 30000, 100)
    const st = await state()
    console.log(`     clip-flag-cleared-at-the-cap: flag ${JSON.stringify(st.log)} (ms since load), clip ${JSON.stringify(st.events)}`)
    need(cleared, `the flag is still set 30 s on (${JSON.stringify(st)})`)
    const at = cleared[cleared.length - 1][0], first = cleared.find(([, v]) => v === '1')?.[0] ?? 0
    need(at >= 19000 && at - first >= 15000 && at <= 25000, `the flag went at ${at} ms (set at ${first}), not at the 20 s cap`)
  } finally { await ctx.close(); unshape(); root = was }
})

// rc.8's review (LOW): only the players' watchers cleared html[data-video-buffering]; the current slide's player going
// (a v-if player, a `preload: false` slide) with no other player in the page left it set. Slide 15's player
// (v-if="$clicks < 1"), its fetch held past its first frame, and the page's only player: Slidev mounts the slides
// beside the current one at once (14 has no clip) and the rest 3 s on, which is held off here (NEAR_ONLY), as a deck
// whose clip slides are `preload: false` has it. The flag is set; the click that takes the player away clears it.
const NEAR_ONLY = () => {
  const st = window.setTimeout
  window.setTimeout = function (f, ms, ...a) { return ms === 3000 && typeof f === 'function' && /forEach/.test(String(f)) ? 0 : st.call(this, f, ms, ...a) }
}
scenario('clip-flag-cleared-on-unmount', {}, async () => {
  const was = root
  root = SHAPED
  shape({ re: /clip_venue_slow\.webm$/, bps: 400 * 1024, cutAt: 150 * 1024 })
  const ctx = await context()
  await ctx.addInitScript(NEAR_ONLY)
  try {
    const page = await open(ctx, '/15')
    const flag = () => page.evaluate(() => document.documentElement.dataset.videoBuffering ?? null)
    need(await until(async () => (await flag()) === '1', 8000), 'html[data-video-buffering] is not set while slide 15\'s clip is short of its buffer')
    await sleep(4000)   // past Slidev's 3 s: the rest of the deck stays unmounted
    const players = await page.evaluate(() => [...document.querySelectorAll('.slidev-page video')].map((v) => v.closest('.slidev-page')?.className.match(/slidev-page-(\d+)/)?.[1]))
    need(players.length === 1 && players[0] === '15', `slide 15's player is not the page's only one: players on ${players.join(', ')}`)
    need((await flag()) === '1', 'the flag went before the click')
    await page.keyboard.press('ArrowRight')
    need(await until(() => page.evaluate(() => !document.querySelector('.slidev-page-15 video')), 3000), 'slide 15\'s player is still there after its click')
    const gone = await until(async () => (await flag()) === null, 1000, 20)
    need(gone, 'the flag is still set after slide 15\'s player, the page\'s only one, went')
    need(await slideNo(page) === 15, `the click left slide 15 (on ${await slideNo(page)})`)
    need(!page.errors.length, `page errors: ${page.errors.join('; ')}`)
  } finally { await ctx.close(); unshape(); root = was }
})

// rc.8's second review: under Safari's rule a talk driven from the presenter's window may give the audience's window
// one press (to go full screen) and no more. Every track then has to play without a press of its own: a `start` track,
// a slide's clipAt track though its slide mounted after the press, a drop's file (crossfaded from an animation frame)
// and a click's file (the click taken in another window). Each press unlocks every track there is, and spare elements
// that the tracks made later are made on (music.unlockAll). One press on slide 1 (Shift); then, by the hash alone,
// slides 2, 12, 13, 14 and 15, and slide 15's click: each one's music plays, and the rule refuses none of it. The
// slides beyond the next are not mounted before their turn (NEAR_ONLY), so 13's and 14's cues register after the press.
// A track plays: its element has had a `playing` event of its own file since it last paused (PLAYING_SEEN,
// scripts/venue-page.mjs; review L6: a spare's silent unlock no longer counts; rc.9: the event, not a currentTime reached within a
// few seconds, which a loaded runner's fetch and decode of a cue registered after the hash change outlasted), is not paused
// or muted, has moved and sounds above 0; 15 s for each.
const TRACK_PLAYS = (name) => {
  const t = (globalThis[Symbol.for('slidev-addon-stage/music')]?.m?.tracks() || []).find((x) => x.src.endsWith(name))
  const v = t && (t.e.__nativeVolume ?? t.e.volume)
  return t && t.e.__playedAt != null && !t.e.paused && !t.e.muted && t.e.currentTime > 0 && v > 0 ? { t: t.e.currentTime, v } : null
}
scenario('music-after-one-early-press', {}, async () => {
  const ctx = await context()
  await ctx.addInitScript(GESTURE_RULE)
  await ctx.addInitScript(NEAR_ONLY)
  await ctx.addInitScript(PLAYING_SEEN)
  try {
    const page = await open(ctx, '/1')
    // the press comes once the deck listens for one: the stage installs the listener at its boot (rc.9; before, slide 2's
    // soundtrack, mounted beside slide 1, did. A fixed 1.5 s: under load it came before that, and nothing was unlocked.)
    need(await until(() => page.evaluate(() => !!globalThis[Symbol.for('slidev-addon-stage/soundtrack')]?.press), 15000), 'nothing listens for a press 15 s after opening slide 1')
    await page.keyboard.press('Shift')   // the one press: a full screen's
    await sleep(500)
    const go = async (hash, n) => {
      await page.evaluate((h) => { location.hash = `#/${h}` }, hash)
      need(await until(async () => (await slideNo(page)) === n, 5000), `the hash did not bring slide ${n} (on ${await slideNo(page)})`)
    }
    const hear = async (name, what, ms) => {
      const got = await until(() => page.evaluate(TRACK_PLAYS, name), ms, 50)
      if (!got) console.log(`     music-after-one-early-press: ${await page.evaluate(MUSIC_STATE)}`)
      need(got, `${what} (${name}) is not playing ${ms / 1000} s on`)
      return got
    }
    await go('2', 2); await hear('venue.ogg', 'slide 2\'s `start` music', 15000)
    await go('12', 12); await go('13', 13); await hear('venue_cue.ogg', 'slide 13\'s clipAt music, its slide mounted after the press', 15000)
    await go('14', 14); await hear('venue_cue2.ogg', 'slide 14\'s clipAt music, its slide mounted after the press', 15000)
    await go('15', 15); await hear('venue_drop.ogg', 'slide 15\'s drop, crossfaded from an animation frame', 15000)
    await go('15?clicks=1', 15); await hear('venue_click.ogg', 'slide 15\'s click file, the click not a press here', 15000)
    const st = JSON.parse(await page.evaluate(MUSIC_STATE))
    const refused = st.trace.filter((l) => / REFUSED$/.test(l) && /venue/.test(l))
    console.log(`     music-after-one-early-press: one press, five tracks played; refused: ${refused.length ? refused.join('; ') : 'none'}`)
    need(!refused.length, `plays refused after the press: ${refused.join('; ')}`)
    need(await page.evaluate(() => window.__presses) === 1, 'more than one press reached the page')
    need(!page.errors.length, `page errors: ${page.errors.join('; ')}`)
  } finally { await ctx.close() }
})

// rc.9: the press that unlocks the music listens from the stage's boot. Up to rc.9 the first <StageSoundtrack> to mount
// installed it, so a talk opened on a slide with no music near it got its one press (to go full screen) there, before any
// soundtrack had mounted: the press unlocked nothing, and under Safari's rule every track after it was refused (the venue
// rules: Licėjus; MasterTalk, "one press in the audience window must unlock every music track"). Slide 7 opened (6, 7 and
// 8 mounted, none with a soundtrack, the rest of the deck held back by NEAR_ONLY), one press there (Shift); then by the
// hash alone slide 2's `start` music and slide 13's clipAt music play, none refused, and the page saw one press.
scenario('music-press-before-any-soundtrack', {}, async () => {
  const ctx = await context()
  await ctx.addInitScript(GESTURE_RULE)
  await ctx.addInitScript(NEAR_ONLY)
  await ctx.addInitScript(PLAYING_SEEN)
  try {
    const page = await open(ctx, '/7')
    need(await until(() => page.evaluate(() => document.documentElement.dataset.stage === '1'), 15000), 'the stage did not boot 15 s after opening slide 7')
    await sleep(1500)   // the slides beside 7 mounted
    const mounted = await page.evaluate(() => document.querySelectorAll('.stage-soundtrack').length)
    need(mounted === 0, `${mounted} soundtrack(s) mounted on opening slide 7: the press would not come before the first`)
    await page.keyboard.press('Shift')   // the one press: a full screen's
    await sleep(500)
    const go = async (hash, n) => {
      await page.evaluate((h) => { location.hash = `#/${h}` }, hash)
      need(await until(async () => (await slideNo(page)) === n, 5000), `the hash did not bring slide ${n} (on ${await slideNo(page)})`)
    }
    const hear = async (name, what, ms) => {
      const got = await until(() => page.evaluate(TRACK_PLAYS, name), ms, 50)
      if (!got) console.log(`     music-press-before-any-soundtrack: ${await page.evaluate(MUSIC_STATE)}`)
      need(got, `${what} (${name}) is not playing ${ms / 1000} s on`)
    }
    await go('2', 2); await hear('venue.ogg', 'slide 2\'s `start` music, its soundtrack mounted after the press', 15000)
    await go('12', 12); await go('13', 13); await hear('venue_cue.ogg', 'slide 13\'s clipAt music, its soundtrack mounted after the press', 15000)
    const st = JSON.parse(await page.evaluate(MUSIC_STATE))
    const refused = st.trace.filter((l) => / REFUSED$/.test(l) && /venue/.test(l))
    console.log(`     music-press-before-any-soundtrack: one press before any soundtrack, two tracks played; refused: ${refused.length ? refused.join('; ') : 'none'}`)
    need(!refused.length, `plays refused after the press: ${refused.join('; ')}`)
    need(await page.evaluate(() => window.__presses) === 1, 'more than one press reached the page')
    need(!page.errors.length, `page errors: ${page.errors.join('; ')}`)
  } finally { await ctx.close() }
})

// LPPM, 21 Dec 2026: the clips sounded and the music did not, and nothing said why. Under the gesture rule, the
// audience's window opened on slide 2 (its `start` music) and the presenter's beside it, no press in the audience's: the
// music is refused, the audience's window shows "Click once to enable sound" and the presenter's line says the music is
// refused (stage/sound-status.js). One press in the audience's window: the music plays, the hint goes, the line says
// playing. A press in the presenter's window alone does not count (the music plays in the audience's). Run in the WebKit
// job too.
scenario('music-refused-shown', {}, async () => {
  const ctx = await context()
  await ctx.addInitScript(GESTURE_RULE)
  await ctx.addInitScript(PLAYING_SEEN)
  try {
    const audience = await open(ctx, '/2'), presenter = await open(ctx, '/presenter/2')
    // The presenter's line follows the audience's reports, which the presenter's window takes only between its own tasks;
    // its world's first frames are one long task on llvmpipe (10-13 s on two cores). CI run 51054398465/1 failed the 8 s
    // wait below with the line reading 'refused' a moment later; traced locally, the line stayed 'absent' through a 10 s
    // task and one wait took 12.6 s. Both worlds drawn first: 8 waits of 0-21 ms.
    for (const [who, page] of [['audience', audience], ['presenter', presenter]]) need(await worldDrawn(page), `the ${who} window's world was not drawn in 60 s (layer ${await layer(page)})`)
    const hint = () => audience.evaluate(() => { const h = document.querySelector('.stage-sound-hint'); return h && h.style.display !== 'none' ? h.textContent : null })
    const line = () => presenter.evaluate(() => { const l = document.querySelector('.stage-sound-status'); return l ? { state: l.dataset.state, text: l.textContent } : null })
    need(await until(hint, 15000), `no hint in the audience window 15 s after its music was refused (${await audience.evaluate(MUSIC_STATE)})`)
    need(await hint() === 'Click once to enable sound', `the hint reads "${await hint()}"`)
    need(await until(async () => (await line())?.state === 'refused', 8000), `the presenter's line: ${JSON.stringify(await line())}`)
    await presenter.keyboard.press('Shift')
    await sleep(1000)
    need(!(await audience.evaluate(TRACK_PLAYS, 'venue.ogg')), 'a press in the presenter window started the music in the audience window')
    await audience.keyboard.press('Shift')   // the one press: a full screen's
    const heard = await until(() => audience.evaluate(TRACK_PLAYS, 'venue.ogg'), 8000, 50)
    if (!heard) console.log(`     music-refused-shown: ${await audience.evaluate(MUSIC_STATE)}`)
    need(heard, 'one press in the audience window did not start the music')
    need(await until(async () => !(await hint()), 3000), 'the hint stayed after the press')
    need(await until(async () => (await line())?.state === 'playing', 8000), `the presenter's line after the press: ${JSON.stringify(await line())}`)
    console.log(`     music-refused-shown: presenter line "${(await line()).text}"`)
    need(!audience.errors.length, `page errors: ${audience.errors.join('; ')}`)
  } finally { await ctx.close() }
})

// LPPM, 21 Dec 2026 (after the talk): in the presenter view each clip played with sound in both windows, and the
// presenter's copy hid an audience window that had had no press (its music refused, its clips paused on their sound).
// The audience's report says whether it has had a press (`armed`); with none the presenter's line says so and the
// audience's window shows the hint while the presenter's is open; once it has, the presenter's window plays its clip
// muted (components/video-dust/sound-owner.js). navigator.userActivation stands in for the browser's record of a press,
// as GESTURE_RULE does for its rule: to Chromium a page.evaluate is a gesture.
const ACTIVATION_RULE = () => {
  let active = false
  for (const t of ['keydown', 'pointerdown', 'mousedown', 'touchstart']) addEventListener(t, () => { active = true }, true)
  const ua = { get hasBeenActive() { return active }, get isActive() { return active } }
  try { Object.defineProperty(Navigator.prototype, 'userActivation', { configurable: true, get: () => ua }) } catch { /* a browser without it */ }
}
// Whether each media element's latest play() has settled (`__playSettled`). The player starts a clip muted and gives it
// its sound once play() resolves (components/VideoPlayer.vue), and starts it again on `loadeddata`: a clip looked at
// between the two is muted in any window. CI run 50958842655 attempt 2 failed clips-heard-once on such a look (local
// repeat, sampled every 1 ms: muted at 0.001 s with play() pending, its sound on 4 ms later). This then() is attached
// ahead of the player's, and both run in one microtask checkpoint, so a page.evaluate that sees it settled sees the
// player's too.
const PLAY_SETTLED = () => {
  const play = HTMLMediaElement.prototype.play
  HTMLMediaElement.prototype.play = function (...a) {
    const p = play.apply(this, a)
    this.__playSettled = false
    const done = () => { this.__playSettled = true }
    p.then(done, done)
    return p
  }
}
scenario('clips-heard-once', {}, async () => {
  const ctx = await context()
  await ctx.addInitScript(GESTURE_RULE)
  await ctx.addInitScript(ACTIVATION_RULE)
  await ctx.addInitScript(PLAY_SETTLED)
  try {
    const audience = await open(ctx, '/1'), presenter = await open(ctx, '/presenter/1')
    const line = () => presenter.evaluate(() => { const l = document.querySelector('.stage-sound-status'); return l ? { state: l.dataset.state, text: l.textContent } : null })
    const hint = () => audience.evaluate(() => { const h = document.querySelector('.stage-sound-hint'); return h && h.style.display !== 'none' ? h.textContent : null })
    // a clip playing, as the player set it: its latest play() settled (PLAY_SETTLED)
    const clip = (page) => page.evaluate(() => { const v = [...document.querySelectorAll('video')].find((e) => /clip_venue\.webm/.test(e.currentSrc || '') && !e.paused && e.currentTime > 0 && e.__playSettled); return v ? { muted: v.muted, t: v.currentTime } : null })
    // both windows' worlds up and drawn first (the presenter's window draws one of its own). Its first frames link the
    // shaders, on llvmpipe in one long task: that window answers nothing meanwhile, the reports wait, and the line is
    // drawn late (CI run 50892945984/1; locally on one core the presenter's window was busy from 6.6 s to 26.8 s, its
    // layer 'world' already set, and every report of the audience's came at once after it)
    for (const [who, page] of [['audience', audience], ['presenter', presenter]]) need(await worldDrawn(page), `the ${who} window's world was not drawn in 60 s: layer ${await layer(page)}`)
    need(await until(async () => (await line())?.state === 'unarmed', 8000), `on the cover with no press in the audience window the presenter's line is ${JSON.stringify(await line())}, not unarmed`)
    need(await until(hint, 8000), 'no hint in the audience window while the presenter\'s is open and no press came there')
    // one slide a press, each waited for (WebKit, CI run 50887283782: two presses at once moved the audience window one slide)
    for (const to of [2, 3]) {
      await presenter.keyboard.press('ArrowDown')
      need(await until(async () => (await slideNo(audience)) === to, 8000), `the audience window is on slide ${await slideNo(audience)}, not ${to}`)
    }
    const before = await until(() => clip(presenter), 15000)
    need(before, 'the presenter window\'s clip does not play')
    need(before.muted === false, 'with no press in the audience window the presenter\'s clip was muted: the room would hear nothing')
    await audience.keyboard.press('Shift')   // the one press: a full screen's
    need(await until(async () => (await clip(presenter))?.muted === true, 6000), `after the press in the audience window the presenter's clip still sounds: ${JSON.stringify(await clip(presenter))}`)
    need(await until(async () => (await clip(audience))?.muted === false, 8000), `the audience window's clip does not play with sound: ${JSON.stringify(await clip(audience))}`)
    need(await until(async () => !(await hint()), 3000), 'the hint stayed after the press')
    need(await until(async () => (await line())?.state === 'playing', 8000), `the presenter's line after the press: ${JSON.stringify(await line())}, not playing`)
    console.log(`     clips-heard-once: presenter line "${(await line()).text}"`)
    need(!audience.errors.length && !presenter.errors.length, `page errors: ${[...audience.errors, ...presenter.errors].join('; ')}`)
  } finally { await ctx.close() }
})

// The headless tools on the takeover's slides (rc.7: with 'seamless' MasterTalk's slide came out black in
// slidev-stage-shots, mean luma 2.7, while live it was right; 'world' was black too, the shot taken mid hand-over).
// slidev-stage-shots of slides 9, 11 and 12 ('overlay', 'world', 'seamless'): each frame settled, and its mean luma
// at least TOOL_SHARE of the live page's at the same pose (slide 12's path ends turned 25°: live is turned there too).
// slidev-stage-record --plate-only of the same slides (10 fps, 8 s at most, 1 s held): a plate each, whose last
// frame is the live pose's world: mean luma within the same share, SSIM ≥ PLATE_SSIM on 8×8-block luma (the plate is
// encoded at 4 Mbit/s and has no scrim or paper grain; each grain's twinkle and the film grain differ by frame; and
// the station's own bodies move on the world's clock, which stands elsewhere in the plate: 'world', where they show
// through, measures ~0.65, 'overlay' ~0.9; a black plate ~0).
const TOOL_SHARE = 0.75, PLATE_SSIM = 0.5
const TOOL_SLIDES = [9, 11, 12]
const TURNED_AT = { 12: { at: 'far', yaw: 25 } }   // where slide 12's path ends (example/venue.md)
scenario('takeover-shots-and-plate', { ms: 900000 }, async () => {
  const out = process.env.VENUE_KEEP_TOOLS ? await mkdtemp(join(tmpdir(), 'stage-venue-tools-')) : scratchDir('stage-venue-tools-')
  const size = `${VIEWPORT.width}x${VIEWPORT.height}`, nn = (n) => String(n).padStart(2, '0')
  // the live page at a slide, its still gone, at its pose (or turned where the path ends): a picture
  const live = async (no, turned) => {
    const ctx = await context()
    try {
      const page = await open(ctx, `/${no}`)
      // (the grains revealed first: before the slide's component has mounted there is no still to be gone)
      need(await until(() => grainsNoStill(page, no), 40000), `slide ${no}: the still did not let go of the grains (live)`)
      if (turned) await page.evaluate((p) => document.querySelector('.stage').__space.setPose({ ...p, dim: 0, path: [[0, p]] }, { immediate: true, key: 'turned' }), turned)
      await sleep(1500)
      return await page.screenshot({ type: 'png' })
    } finally { await ctx.close() }
  }
  const mean = (png) => { const { l } = pngLuma(png); let t = 0; for (const v of l) t += v; return t / l.length }
  // luma averaged over 8×8 blocks: the picture's structure, not each grain's twinkle and film grain (which differ
  // from frame to frame, and the plate's encoding smooths)
  const box8 = ({ w, h, l }) => { const W = Math.floor(w / 8), H = Math.floor(h / 8), o = new Float32Array(W * H); for (let y = 0; y < H * 8; y++) for (let x = 0; x < W * 8; x++) o[((y >> 3) * W) + (x >> 3)] += l[y * w + x] / 64; return { w: W, h: H, l: o } }
  try {
    const shots = spawnSync(process.execPath, [join(STAGE, 'bin/shots.mjs'), served, join(out, 'shots'), '--slides', TOOL_SLIDES.join(','), '--no-lock', '--size', size], { encoding: 'utf8', timeout: 600000 })
    need(shots.status === 0 || shots.status === 3, `slidev-stage-shots failed (${shots.status}): ${(shots.stderr || shots.stdout || '').slice(-600)}`)
    const rows = (await readFile(join(out, 'shots', 'shots.ndjson'), 'utf8')).trim().split('\n').map((l) => JSON.parse(l))
    const rec = spawnSync(process.execPath, [join(STAGE, 'bin/record.mjs'), served, join(out, 'rec'), '--slides', TOOL_SLIDES.join(','), '--plate-only', '--fps', '10', '--hold', '1', '--max', '8', '--size', size], { encoding: 'utf8', timeout: 900000 })
    need(rec.status === 0, `slidev-stage-record --plate-only failed (${rec.status}): ${(rec.stderr || rec.stdout || '').slice(-600)}`)
    for (const no of TOOL_SLIDES) {
      const r = rows.find((x) => x.slide === no)
      need(r && r.png, `slidev-stage-shots made no frame of slide ${no}`)
      const shot = await readFile(r.png), atPose = await live(no), atShot = TURNED_AT[no] ? await live(no, TURNED_AT[no]) : atPose
      const ls = mean(shot), lw = mean(atShot)
      // the plate's last frame
      const plate = join(out, 'rec', `${nn(no)}-plate.mp4`), last = join(out, `last-${no}.png`)
      need(ffmpeg(['-sseof', '-0.3', '-i', plate, '-frames:v', '1', '-update', '1', last]) === 0, `slide ${no}: no plate, or no last frame in it (${plate})`)
      const pl = await readFile(last), A = pngLuma(pl), B = pngLuma(atPose)
      if (process.env.VENUE_KEEP_TOOLS) await writeFile(join(out, `live-${no}.png`), atPose)
      const a8 = box8(A), b8 = box8(B)
      const lp = mean(pl), lpose = mean(atPose), sim = A.w === B.w && A.h === B.h ? ssim(a8.l, b8.l, a8.w, a8.h) : NaN
      console.log(`     ${LOOK_AT[no]} (slide ${no}): shots ${ls.toFixed(1)} against live ${lw.toFixed(1)}${TURNED_AT[no] ? ' (turned where its path ends)' : ''}, settled ${r.settled}; the plate's last frame ${lp.toFixed(1)} against live at the pose ${lpose.toFixed(1)}, SSIM ${sim.toFixed(3)}`)
      need(r.settled !== false, `slide ${no}: slidev-stage-shots did not settle`)
      need(ls >= TOOL_SHARE * lw && ls <= lw / TOOL_SHARE, `slide ${no} ('${LOOK_AT[no]}'): the shot's mean luma ${ls.toFixed(1)} is not the live page's ${lw.toFixed(1)} (within ${TOOL_SHARE})`)
      need(lp >= TOOL_SHARE * lpose && lp <= lpose / TOOL_SHARE, `slide ${no} ('${LOOK_AT[no]}'): the plate's last frame, mean luma ${lp.toFixed(1)}, is not the live pose's ${lpose.toFixed(1)} (within ${TOOL_SHARE})`)
      need(sim >= PLATE_SSIM, `slide ${no} ('${LOOK_AT[no]}'): the plate's last frame against the live pose: SSIM ${sim.toFixed(3)} (want ≥ ${PLATE_SSIM})`)
    }
  } finally { if (!process.env.VENUE_KEEP_TOOLS) await rm(out, { recursive: true, force: true }); else console.log(`     kept ${out}`) }
})

// The zip a venue opens from a double-click on a Mac: `slidev-videos venue` builds the deck (VIDEOS_VENUE_FILE: the
// code inlined, public/ in venue-assets.js), zips it; here the zip is unzipped, the clips the manifest would bring
// are put beside the deck, and four scenarios run over file:// as they do over http (the takeover's frame rides in the sidecar);
// slide 8's image, written from the root (/figures/…), loads from the folder. The CLI is this checkout's
// ($SLIDEV_VIDEOS_PYTHON or python3, with src/ on PYTHONPATH).
const REPO = fileURLToPath(new URL('../../../', import.meta.url))
const STAGE = fileURLToPath(new URL('../', import.meta.url))
scenario('zip-parity', { ms: 900000 }, async () => {
  const talk = process.env.VENUE_KEEP_ZIP ? await mkdtemp(join(tmpdir(), 'stage-venue-zip-')) : scratchDir('stage-venue-zip-')
  const run = (cmd, args, opts = {}) => {
    const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 << 20, ...opts })
    need(r.status === 0, `${cmd} ${args.slice(0, 4).join(' ')} exited ${r.status}: ${(r.stderr || r.stdout || r.error?.message || '').slice(-600)}`)
    return r.stdout
  }
  try {
    // a talk of its own: a project (videos.toml, an empty manifest) whose build:portable builds the venue deck
    await mkdir(join(talk, 'videos'), { recursive: true })
    await mkdir(join(talk, 'example'), { recursive: true })
    await writeFile(join(talk, 'videos.toml'), '[defaults]\nshared = false\n')
    await writeFile(join(talk, 'videos', 'manifest.toml'), '')
    await symlink(join(STAGE, 'example', 'venue.md'), join(talk, 'example', 'venue.md'))   // for the CLI's routerMode check
    const dist = join(talk, 'dist-portable')
    await writeFile(join(talk, 'package.json'), JSON.stringify({ name: 'venue-zip', private: true, scripts: {
      'build:portable': `pnpm --dir "${STAGE}" exec slidev build example/venue.md --out "${dist}" --base ./`,
    } }))
    const py = process.env.SLIDEV_VIDEOS_PYTHON || 'python3'
    const out = run(py, ['-c', 'from slidev_videos.cli import main; main()', '--project', talk, 'venue', '--skip-pull'],
      { env: { ...process.env, PYTHONPATH: join(REPO, 'src') }, cwd: talk })
    need(/Done: .*-venue\.zip/.test(out), `the CLI did not finish the zip:\n${out.slice(-400)}`)
    const zip = join(talk, `${talk.split('/').pop()}-venue.zip`)
    await access(zip)
    const unzipped = join(talk, 'unzipped')
    run(py, ['-m', 'zipfile', '-e', zip, unzipped])
    const [top] = await readdir(unzipped)
    const bundle = join(unzipped, top)
    for (const f of ['index.html', 'venue-assets.js', 'RUN_ME.txt']) await access(join(bundle, f)).catch(() => need(false, `the zip has no ${f}`))
    // what the manifest's clips would be: files beside the deck; the music rides in the sidecar like the build's own public/ files
    await cp(join(served, 'videos'), join(bundle, 'videos'), { recursive: true })
    const side = await readFile(join(bundle, 'venue-assets.js'), 'utf8')
    const assets = JSON.parse(side.slice(side.indexOf('{'), side.lastIndexOf('}') + 1))
    assets['audio/venue.ogg'] = ['audio/ogg', (await readFile(join(served, 'audio', 'venue.ogg'))).toString('base64')]
    assets['figures/venue_last.png'] = ['image/png', (await readFile(join(served, 'figures', 'venue_last.png'))).toString('base64')]
    await writeFile(join(bundle, 'venue-assets.js'), `window.__venueAssets = ${JSON.stringify(assets)}\n`)
    // `root` is the suite's one global the scenarios read; this scenario is the last registered and sets it back, so nothing after it sees file://
    const was = root
    root = pathToFileURL(join(bundle, 'index.html')).href
    try {
      for (const name of ['master-keys-every-slide', 'recorded-key', 'check-opens-on-key', 'takeover-grains-and-plate', 'takeover-world-grains-and-plate', 'takeover-seamless-grains-and-plate']) {
        const s = scenarios.find((x) => x.name === name)
        const t0 = Date.now()
        try { await s.fn() } catch (e) { throw new Error(`over file://, ${name}: ${e.message}`) }
        console.log(`     zip-parity: ${name} over file:// [${((Date.now() - t0) / 1000).toFixed(1)} s]`)
      }
      // a public file written from the root (slide 8: <img src="/figures/venue_mark.png">, as decks write them) loads from
      // the deck's folder (rc.3's zip pointed it at the folder above: black over file://)
      const ctx = await context()
      try {
        const page = await open(ctx, '/8')
        const img = await until(() => page.evaluate(() => { const i = document.querySelector('.slidev-page-8 .venue-root-path'); return i && i.complete ? { w: i.naturalWidth, src: i.currentSrc || i.src } : null }), 10000)
        need(img && img.w > 0, `over file://, slide 8's /figures/venue_mark.png did not load (${JSON.stringify(img)})`)
        console.log(`     zip-parity: /figures/venue_mark.png over file:// loads (${img.w} px wide, from ${img.src.slice(0, 40)}…)`)
        // … and from the slide's stylesheet (url(/figures/…), which the zip inlines into index.html): in the deck's folder, and it loads
        const css = await page.evaluate(() => { const d = document.querySelector('.slidev-page-8 .venue-css-path'); return d ? getComputedStyle(d).backgroundImage : null })
        const at = css && (css.match(/url\("?([^")]+)"?\)/) || [])[1]
        const dir = new URL('.', root).href
        need(at && at.startsWith(dir), `over file://, slide 8's stylesheet url(/figures/venue_mark.png) is ${css}, not in the deck's folder ${dir}`)
        const w = await page.evaluate((u) => new Promise((res) => { const i = document.createElement('img'); i.onload = () => res(i.naturalWidth); i.onerror = () => res(0); i.src = u }), at)
        need(w > 0, `over file://, slide 8's stylesheet image ${at} does not load`)
        console.log(`     zip-parity: the stylesheet's url(/figures/venue_mark.png) over file:// is the deck folder's and loads (${w} px wide)`)
      } finally { await ctx.close() }
    } finally { root = was }
  } finally {
    // VENUE_KEEP_ZIP=1: keep the unzipped bundle to open by hand
    if (process.env.VENUE_KEEP_ZIP) console.log(`     zip-parity: kept ${talk}`)
    else await rm(talk, { recursive: true, force: true })
  }
})

// ---- run ---------------------------------------------------------------------------------
for (const n of only) if (!scenarios.some((s) => s.name === n)) {
  console.error(`no scenario ${n}; they are: ${scenarios.map((s) => s.name).join(', ')}`)
  await browser.close(); server.close(); shapedServer.close(); await rm(served, { recursive: true, force: true }); process.exit(2)
}
// the flaky list (scripts/flaky.json, scripts/flaky.mjs): a listed scenario that fails runs once more; a todo never does
const flaky = activeList(readList(), { suite: 'venue', browser: browserName, known: scenarios.map((s) => s.name) })
warnAll(flaky.warnings, { suite: 'venue', browser: browserName })
const force = forcedFailures()
let failures = 0
const counts = { pass: 0, todo: 0, retried: 0, onRetry: 0 }
const runOnce = async (s) => {
  let err = null
  opened.length = 0
  stallsSeen.length = 0
  closed = false
  try {
    await Promise.race([s.fn(), new Promise((_, rej) => setTimeout(() => rej(new Error(`over ${s.ms / 1000} s`)), s.ms).unref())])
  } catch (e) { err = e.message ?? String(e) }
  closed = true
  await Promise.all(opened.map((c) => c.close().catch(() => {})))
  if (!err && !s.stalls && !WEBKIT && stallsSeen.length) err = `the music's watch said stalled on healthy playback (${stallsSeen.join('; ')})`
  return err
}
const chosen = scenarios.filter((x) => !only.length || only.includes(x.name))
for (const s of Array.from({ length: repeat }, () => chosen).flat()) {
  const t0 = Date.now()
  let t1 = t0
  const entry = flaky.active.get(s.name)
  const { err, retried, first } = await withRetry(s.name, () => runOnce(s), {
    active: s.todo ? new Map() : flaky.active,
    force,
    onRetry: (e) => {
      console.log(`RETRY ${s.name} — on the flaky list (${entry.issue}, until ${entry.until}); the first attempt: ${e} [${((Date.now() - t0) / 1000).toFixed(1)} s]`)
      t1 = Date.now()
    },
  })
  const secs = `${((Date.now() - t1) / 1000).toFixed(1)} s`
  if (retried) {
    counts.retried++
    report(retryLine({ suite: 'venue', browser: browserName, scenario: s.name, entry, first, err }))
  }
  if (s.todo) { counts.todo++; console.log(`TODO ${s.name} (${s.todo}) — ${err ? `would fail: ${err}` : 'passes already: remove its todo'} [${secs}]`) }
  else if (err) { failures++; console.log(`FAIL ${s.name}${retried ? ' (failed twice: on the flaky list, it fails the suite)' : ''} — ${err} [${secs}]`) }
  else if (retried) { counts.pass++; counts.onRetry++; console.log(`PASS ${s.name} (passed on retry) [${secs}]`) }
  else { counts.pass++; console.log(`PASS ${s.name} [${secs}]`) }
}
console.log(`${counts.pass} passed${counts.onRetry ? ` (${counts.onRetry} on retry)` : ''}, ${counts.todo} todo, ${failures} failed; ${retries(counts.retried)}`)
await browser.close()
unshape(); shapedServer.close()
server.close()
await rm(served, { recursive: true, force: true })
process.exit(failures ? 1 : 0)
