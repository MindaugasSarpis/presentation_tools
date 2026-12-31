// The example course (example-course/: two decks, content only) built by `course slides build`
// with the style theme and slidev-addon-course, then opened in Chromium: the list of
// lectures links both decks, each deck shows its cover on the 2027 look and its slides,
// the addon's components render, and no page throws or asks another host.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import http from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-chromium'

const pkg = join(dirname(fileURLToPath(import.meta.url)), '..'), course = join(pkg, 'example-course')
const out = mkdtempSync(join(tmpdir(), 'course-example-')), BASE = '/example-course'
const cli = (...args) => {
  const r = spawnSync('node', [join(pkg, 'bin/course.mjs'), ...args], { cwd: course, stdio: 'inherit', env: { ...process.env, COURSE_CONFIG: '', COURSE_ROOT: '' } })
  assert.equal(r.status, 0, `course ${args.join(' ')} failed`)
}
cli('slides', 'entries')
for (const slug of ['01-numbers', '02-files']) {
  const entry = readFileSync(join(course, 'content', `deck.${slug}.md`), 'utf8')
  assert.match(entry, /^theme: \.\.\/node_modules\/presentation-style\/slidev$/m)
  assert.match(entry, /^look: course-2027$/m)
  assert.match(entry, /^ {2}- slidev-addon-course$/m)
}
cli('slides', 'build', '--edition', '2027', '--out', out, '--base', BASE)

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png' }
const server = http.createServer((q, r) => {
  let p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname))
  if (!p.startsWith(BASE + '/') && p !== BASE) return r.writeHead(404).end()
  p = join(out, p.slice(BASE.length))
  if (existsSync(join(p, 'index.html'))) p = join(p, 'index.html')
  if (!existsSync(p)) return r.writeHead(404).end()
  r.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' }).end(readFileSync(p))
}).listen(0)
const at = `http://localhost:${server.address().port}`, browser = await chromium.launch(), faults = []
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', (e) => { if (!/Wake Lock permission request denied/.test(e.message)) faults.push(`${page.url()}: ${e.message}`) })  // headless Chromium refuses the screen lock
  page.on('request', (q) => { if (!q.url().startsWith(at) && !q.url().startsWith('data:')) faults.push(`another host: ${q.url()}`) })
  page.on('response', (s) => { if (s.status() >= 400) faults.push(`${s.status()} ${s.url()}`) })

  await page.goto(`${at}${BASE}/`)
  const rows = await page.locator('a.row').evaluateAll((as) => as.map((a) => new URL(a.href).pathname))
  assert.deepEqual(rows, [`${BASE}/01-numbers/`, `${BASE}/02-files/`])
  assert.match(await page.locator('body').innerText(), /Numbers in a Computer[\s\S]*Files and Folders/)

  await page.goto(`${at}${BASE}/01-numbers/#/1`)
  await page.locator('.slidev-layout.cover').first().waitFor()
  assert.ok(await page.evaluate(() => document.documentElement.classList.contains('course-2027')), 'the 2027 look is on')
  assert.match(await page.locator('.slidev-layout.cover').first().innerText(), /Numbers in a Computer/)
  await page.goto(`${at}${BASE}/01-numbers/#/2`)
  await page.locator('.slidev-page-2 .fs-now').first().waitFor({ state: 'attached' })  // FormulaSteps: the first step shown
  assert.match(await page.locator('.slidev-page-2').innerText(), /0\.1\s*\+\s*0\.2/)
  await page.goto(`${at}${BASE}/01-numbers/#/3`)
  assert.match(await page.locator('.slidev-page-3').innerText(), /Is\s0\.1\s\+\s0\.2\sequal\sto\s0\.3/)
  await page.goto(`${at}${BASE}/02-files/#/2`)
  await page.locator('.slidev-page-2 pre.shiki').first().waitFor()  // the code block, highlighted
  assert.match(await page.locator('.slidev-page-2').innerText(), /ls data\/2027\//)
  await page.waitForTimeout(500)
  assert.deepEqual(faults, [])
  console.log('example course: the list of lectures and both decks in order')
} catch (e) { console.error(faults.join('\n')); throw e } finally { await browser.close(); server.close(); rmSync(out, { recursive: true, force: true }) }
