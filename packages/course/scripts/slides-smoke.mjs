// The example course (example-course/: two decks, content only) built by `course slides build`
// with the style theme and slidev-addon-course, then opened in Chromium: the list of
// lectures links both decks, each deck shows its cover on the 2027 look and its slides,
// the addon's components render, the workbook has the step view and the look, and no page throws
// or asks another host. The commands run from the packed package (pnpm pack, unpacked into
// example-course/.packed/), so a file the package does not ship fails here and not only in a course.
// The workbook needs MkDocs with mkdocs-material (slides/mkdocs.mjs): required on CI, else left out.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import { dirname, extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-chromium'
import { scratchDir } from '../lib/tmp.mjs'
import { findMkdocs } from '../slides/mkdocs.mjs'

const pkg = join(dirname(fileURLToPath(import.meta.url)), '..'), course = join(pkg, 'example-course')
const out = scratchDir('course-example-'), BASE = '/example-course'
const packed = join(course, '.packed'), mk = findMkdocs()
rmSync(packed, { recursive: true, force: true })
const tgz = scratchDir('course-pack-')
assert.equal(spawnSync('pnpm', ['pack', '--pack-destination', tgz], { cwd: pkg, stdio: 'ignore' }).status, 0, 'pnpm pack failed')
mkdirSync(packed)
assert.equal(spawnSync('sh', ['-c', `tar -xzf "${tgz}"/*.tgz -C "${packed}"`]).status, 0, 'unpacking the package failed')
const hasMkdocs = !mk.error
if (!hasMkdocs && process.env.CI) throw new Error(`on CI: ${mk.error}`)
if (!hasMkdocs) console.log(`— ${mk.error}: the workbook is left out of this run`)
const cli = (...args) => {
  const r = spawnSync('node', [join(packed, 'package', 'bin', 'course.mjs'), ...args], { cwd: course, stdio: 'inherit', env: { ...process.env, COURSE_CONFIG: '', COURSE_ROOT: '', CI: process.env.CI ?? '' } })
  assert.equal(r.status, 0, `course ${args.join(' ')} failed`)
}
// a course's own copy of figure-look.css beside the theme's fails the build (review M6)
{
  const at = join(course, 'content', 'styles')
  assert.ok(!existsSync(at), `${at} is this check's own`)
  mkdirSync(at)
  try {
    writeFileSync(join(at, 'index.css'), readFileSync(join(pkg, '..', 'style', 'slidev', 'figure-look', 'figure-look.css'), 'utf8').replace(/url\([^)]*\)/g, 'local("x")').replace(/\.ixf-tl\s*\{/, '$& letter-spacing: 0.1px;'))  // an exact copy is merged by the minifier
    const r = spawnSync('node', [join(packed, 'package', 'bin', 'course.mjs'), 'slides', 'build', '--flat-base', '--only', '01-numbers', '--out', join(out, '.doubled')], { cwd: course, encoding: 'utf8', env: { ...process.env, COURSE_CONFIG: '', COURSE_ROOT: '' } })
    assert.equal(r.status, 1, r.stdout + r.stderr); assert.match(r.stdout, /figure-look\.css is in the deck 2 times/)
  } finally { rmSync(at, { recursive: true, force: true }); rmSync(join(out, '.doubled'), { recursive: true, force: true }) }
}
cli('slides', 'entries')
for (const slug of ['01-numbers', '02-files']) {
  const entry = readFileSync(join(course, 'content', `deck.${slug}.md`), 'utf8')
  // the theme's real folder, not the node_modules link (a build drops the layouts' scoped CSS through the link)
  assert.match(entry, /^theme: \.\.\/(\.\.\/)*style\/slidev$/m)
  assert.match(entry, /^look: course-2027$/m)
  assert.match(entry, /^ {2}- slidev-addon-course$/m)
}
cli('slides', 'build', '--edition', '2027', '--out', out, '--base', BASE)
// the layouts' scoped CSS is in the build (review M1: through a node_modules link it was dropped). On the 2027 look the
// unscoped rules override it on the page, so the CSS text is what shows it: cover, quote and section of the base look.
{
  const css = readdirSync(join(out, '02-files'), { recursive: true }).filter((f) => f.endsWith('.css')).map((f) => readFileSync(join(out, '02-files', f), 'utf8')).join('\n')  // deck 02 has all three layouts
  for (const cls of ['cover-root', 'quote-hero', 'section-hero']) assert.match(css, new RegExp(`\\.${cls}\\[data-v-[0-9a-f]+\\]`), `the scoped CSS of .${cls} is in the build`)
}
// the fonts gate finds the look's faces in the installed package, and the decks draw with them (review M4)
cli('slides', 'build', '--flat-base', '--out', '.qa-dist')
cli('slides', 'fonts')
// the short ways: the gates on two slides, the look gate, and the preview of a second look with the course's files untouched
cli('check', '--slides', '01:1-2', '--skip', 'style,timing')  // a deck of three slides is no lecture to those two
cli('look', 'check')
{
  const looks = join(course, 'content', 'looks'), had = existsSync(looks)
  mkdirSync(looks, { recursive: true })
  try {
    writeFileSync(join(looks, 'smoke.json'), readFileSync(join(pkg, '..', 'style', 'example', 'looks', 'deep.json'), 'utf8'))
    cli('look', 'preview', '--look', 'course-2027,smoke', '--slides', 'cover,landing', '--out', join(out, '.look'))
    for (const f of ['course-2027.png', 'smoke.png', 'compare.png']) assert.ok(existsSync(join(out, '.look', f)), `look preview wrote no ${f}`)
    assert.notDeepEqual(readFileSync(join(out, '.look', 'course-2027.png')), readFileSync(join(out, '.look', 'smoke.png')))
  } finally { rmSync(join(looks, 'smoke.json'), { force: true }); if (!had) rmSync(looks, { recursive: true, force: true }); rmSync(join(out, '.look'), { recursive: true, force: true }) }
}
// the package's plain list page (no landing/ app here) passes the landing check: its sound passes are skipped (review S4)
cli('landing', 'build', '--out', join(out, '.landing-check'))
cli('landing', 'check', join(out, '.landing-check'))
// the list of one edition has its own title, and every deck of it linked
cli('landing', 'build', '--out', join(out, '.landing-2027'), '--edition', '2027')
cli('landing', 'check', join(out, '.landing-2027'), '--edition', '2027')
if (hasMkdocs) {
  for (const f of ['index.html', 'javascripts/steps.js', 'stylesheets/course.css']) assert.ok(existsSync(join(out, 'workbook', f)), `workbook/${f} not built`)
  cli('slides', 'workbook-check')
}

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
  assert.deepEqual(await page.locator('.block-name').allInnerTexts(), ['Basics'], 'the block named from decks.json blocks')
  assert.doesNotMatch(await page.locator('body').innerText(), /undefined/)

  await page.goto(`${at}${BASE}/01-numbers/#/1`)
  await page.locator('.slidev-layout.cover').first().waitFor()
  assert.ok(await page.evaluate(() => document.documentElement.classList.contains('course-2027')), 'the 2027 look is on')
  assert.match(await page.locator('.slidev-layout.cover').first().innerText(), /Numbers in a Computer/)
  await page.goto(`${at}${BASE}/01-numbers/#/2`)
  await page.locator('.slidev-page-2 .fs-now').first().waitFor({ state: 'attached' })  // FormulaSteps: the first step shown
  assert.match(await page.locator('.slidev-page-2').innerText(), /0\.1\s*\+\s*0\.2/)
  await page.goto(`${at}${BASE}/01-numbers/#/3`)
  await page.locator('.slidev-page-3 h1').first().waitFor()  // the slide before fades out first
  assert.match(await page.locator('.slidev-page-3').innerText(), /Is\s0\.1\s\+\s0\.2\sequal\sto\s0\.3/)
  await page.goto(`${at}${BASE}/02-files/#/2`)
  await page.locator('.slidev-page-2 pre.shiki').first().waitFor()  // the code block, highlighted
  assert.match(await page.locator('.slidev-page-2').innerText(), /ls data\/2027\//)
  if (hasMkdocs) {
    await page.goto(`${at}${BASE}/workbook/`)
    assert.match(await page.locator('article').innerText(), /why 0\.1 \+ 0\.2 is not 0\.3/)
    assert.ok(await page.evaluate(() => [...document.scripts].some((x) => x.src.endsWith('/javascripts/steps.js'))), 'the step view is on the page')
  }
  await page.waitForTimeout(500)
  assert.deepEqual(faults, [])
  console.log(`example course, from the packed package: the list of lectures, both decks${hasMkdocs ? ' and the workbook' : ''} in order`)
} catch (e) { console.error(faults.join('\n')); throw e } finally { await browser.close(); server.close(); rmSync(out, { recursive: true, force: true }); rmSync(tgz, { recursive: true, force: true }) }
