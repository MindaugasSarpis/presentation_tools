// The CDN tier in a browser (Cloudflare review 16). example/dist-cdn is the example deck built with
// VITE_VIDEO_CDN=http://127.0.0.1:$CDN_PORT/media (pnpm build:example:cdn; CDN_PORT defaults to 47811:
// give both the build and this script another one to run two side by side). Its one real clip,
// clip_dust.webm on slide 4, has the chain: the CDN, the GitHub release, the local copy.
// A stand-in CDN on 127.0.0.1:$CDN_PORT answers in one of these ways, one browser context each:
//   works    206 with CORS: the clip plays from the CDN, asked with crossorigin=anonymous;
//            the release is never asked
//   404      the player moves on to the release (served here by a route), which plays without CORS
//   no-cors  200 without Access-Control-Allow-Origin: the same
//   hang     accepts the connection and never answers: the watchdog (video-dust/sources.js
//            sourceHung, HANG_MS) moves on to the release after about 6 s, not before 5 s
//   slow     answers at once and sends a few bytes every half second: it is kept, never skipped
//   hidden   hangs as above in a page that reads as hidden: the watchdog holds its clock, so no skip
// Then the rewrite script (docs/cloudflare/rewrite-release-urls.mjs) must leave this CDN-aware
// build alone, which also checks that its marker survives minification.
import { createServer } from 'node:http'
import { readFile, cp, rm, mkdtemp } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { extname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { chromium } from 'playwright-chromium'
import { rewriteDir } from '../docs/cloudflare/rewrite-release-urls.mjs'

const ROOT = new URL('../example/dist-cdn', import.meta.url).pathname
const CLIP = 'clip_dust.webm'
const CDN_PORT = Number(process.env.CDN_PORT || 47811)
const CDN_PATH = `/media/example-repo/videos-example/${CLIP}`
const RELEASE = `https://github.com/ExampleOwner/example-repo/releases/download/videos-example/${CLIP}`
if (!existsSync(join(ROOT, 'videos', CLIP))) {
  console.error(`no ${CLIP} in ${ROOT}: run pnpm make:clip and pnpm build:example:cdn first`)
  process.exit(1)
}
const clip = await readFile(join(ROOT, 'videos', CLIP))

let failures = 0
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'ok ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`)
  if (!ok) failures++
}

const MIME = { '.webm': 'video/webm', '.jpg': 'image/jpeg', '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' }
const ranged = (req, res, body, type, extra = {}) => {
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '')
  if (!m) { res.writeHead(200, { 'content-type': type, 'accept-ranges': 'bytes', 'content-length': body.length, ...extra }); res.end(body); return }
  const start = m[1] ? Number(m[1]) : 0
  const end = m[2] ? Math.min(Number(m[2]), body.length - 1) : body.length - 1
  res.writeHead(206, { 'content-type': type, 'accept-ranges': 'bytes', 'content-range': `bytes ${start}-${end}/${body.length}`, 'content-length': end - start + 1, ...extra })
  res.end(body.subarray(start, end + 1))
}
// the deck; its local copy of the clip is withheld, so a clip that plays came from a remote tier
const site = createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  if (p.endsWith('/')) p += 'index.html'
  if (p === `/videos/${CLIP}`) { res.writeHead(404); res.end(); return }
  try { ranged(req, res, await readFile(join(ROOT, p)), MIME[extname(p)] || 'application/octet-stream') } catch { res.writeHead(404); res.end() }
})
await new Promise((r) => site.listen(0, '127.0.0.1', r))

let mode = 'works'
const cdnSeen = []
const hanging = new Set()
const cdn = createServer((req, res) => {
  cdnSeen.push({ path: new URL(req.url, 'http://x').pathname, origin: req.headers.origin || null, at: Date.now() })
  if (mode === 'hang') { hanging.add(res); return }
  if (mode === '404') { res.writeHead(404, { 'access-control-allow-origin': '*' }); res.end(); return }
  if (mode === 'slow') {
    res.writeHead(200, { 'content-type': 'video/webm', 'content-length': clip.length, 'access-control-allow-origin': '*' })
    let at = 0
    const t = setInterval(() => { if (at >= clip.length || res.destroyed) { clearInterval(t); res.end(); return } res.write(clip.subarray(at, at + 48)); at += 48 }, 500)
    hanging.add(res)
    return
  }
  ranged(req, res, clip, 'video/webm', mode === 'works' ? { 'access-control-allow-origin': '*' } : {})
})
await new Promise((r) => cdn.listen(CDN_PORT, '127.0.0.1', r))

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] })

async function run(m, { holdMs = 0, hidden = false } = {}) {
  mode = m
  cdnSeen.length = 0
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const page = await ctx.newPage()
  if (hidden) await page.addInitScript(() => {
    Object.defineProperty(Document.prototype, 'hidden', { configurable: true, get: () => true })
    Object.defineProperty(Document.prototype, 'visibilityState', { configurable: true, get: () => 'hidden' })
  })
  const release = []
  await page.route('https://github.com/**', (route) => {
    release.push({ url: route.request().url(), at: Date.now() })
    return route.fulfill({ status: 200, contentType: 'video/webm', body: clip })
  })
  await page.goto(`http://127.0.0.1:${site.address().port}/#/4`, { waitUntil: 'load' })
  await page.waitForSelector('.slidev-page[data-slidev-no="4"] video', { state: 'attached', timeout: 30000 })
  const deadline = Date.now() + (holdMs || 25000)
  let v = null
  while (Date.now() < deadline) {
    v = await page.evaluate(() => {
      const el = document.querySelector('.slidev-page[data-slidev-no="4"] video')
      return el && { src: el.currentSrc, ready: el.readyState, net: el.networkState, cors: el.getAttribute('crossorigin'), error: !!document.querySelector('.slidev-page[data-slidev-no="4"] .video-error') }
    })
    if (v && v.ready >= 2 && !holdMs) break
    await page.waitForTimeout(100)
  }
  const firstCdn = cdnSeen.find((r) => r.path === CDN_PATH)
  await ctx.close()
  for (const res of hanging) res.destroy()
  hanging.clear()
  return { v, release, firstCdn }
}

{
  const { v, release, firstCdn } = await run('works')
  check('works: the clip plays from the CDN', v?.ready >= 2 && v.src.endsWith(CDN_PATH) && v.src.startsWith(`http://127.0.0.1:${CDN_PORT}/`), JSON.stringify(v))
  check('works: asked with CORS (crossorigin=anonymous, an Origin header)', v?.cors === 'anonymous' && !!firstCdn?.origin, JSON.stringify({ cors: v?.cors, origin: firstCdn?.origin }))
  check('works: the release is never asked', release.length === 0, `${release.length} request(s)`)
}
for (const m of ['404', 'no-cors']) {
  const { v, release, firstCdn } = await run(m)
  check(`${m}: the CDN was tried first`, !!firstCdn)
  check(`${m}: the clip plays from the release`, v?.ready >= 2 && v.src === RELEASE, JSON.stringify(v))
  check(`${m}: the release is asked without CORS`, v?.cors === null, `crossorigin=${v?.cors}`)
}
{
  const { v, release, firstCdn } = await run('hang')
  const waited = firstCdn && release[0] ? release[0].at - firstCdn.at : -1
  check('hang: the CDN was tried first', !!firstCdn)
  check('hang: the watchdog moves on to the release', v?.ready >= 2 && v.src === RELEASE, JSON.stringify(v))
  check('hang: not before 5 s, by 12 s', waited >= 5000 && waited <= 12000, `${waited} ms from the CDN request to the release's`)
}

{
  const { v, release, firstCdn } = await run('slow', { holdMs: 12000 })
  check('slow: the CDN was tried first', !!firstCdn)
  check('slow: a CDN that keeps sending is kept for 12 s, never skipped', release.length === 0 && v?.src.endsWith(CDN_PATH), JSON.stringify({ v, release: release.length }))
}

{
  mode = 'hang'
  const { release, firstCdn } = await run('hang', { holdMs: 12000, hidden: true })
  check('hidden: the CDN was tried first', !!firstCdn)
  check('hidden: a hung CDN in a hidden page is not skipped (the clock holds)', release.length === 0, `${release.length} release request(s)`)
}

// the rewrite script leaves a CDN-aware build alone
const copy = await mkdtemp(join(tmpdir(), 'cdn-build-'))
await cp(ROOT, copy, { recursive: true })
const r = rewriteDir(copy, { cdn: 'https://media.example.org', dropGithub: true })
check('rewrite: a CDN-aware build is left as it is', r.exit === 0 && r.rewritten === 0 && r.aware >= 1 && r.found === 0, JSON.stringify({ ...r, lines: undefined }))
await rm(copy, { recursive: true, force: true })

await browser.close()
site.close()
cdn.close()
console.log(failures ? `${failures} check(s) failed` : 'smoke-cdn: all checks passed')
process.exit(failures ? 1 : 0)
