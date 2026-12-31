// The theme in a built deck, opened in Chromium: the cover, the presenter view, the equations and figures of the notes.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { spawnSync } from 'node:child_process'
import { ROOT } from '../gen/index.mjs'
import { withoutStop } from '../slidev/notes.mjs'

test('only the stop that ends an equation is left out', () => {
  for (const [a, b] of [['a = b.', 'a = b'], ['a = b ,', 'a = b'], ['a = b', 'a = b'], ['\\left. a \\right.', '\\left. a \\right.'], ['a\\,', 'a\\,'], ['a\\,.', 'a\\,']])
    assert.equal(withoutStop(a), b, a)
})

test('a built deck', { timeout: 240000 }, async (t) => {
  const repo = path.join(ROOT, '../..'), out = fs.mkdtempSync(path.join(os.tmpdir(), 'style-deck-'))
  t.after(() => fs.rmSync(out, { recursive: true, force: true }))
  const b = spawnSync(path.join(repo, 'node_modules/.bin/slidev'), ['build', 'slides.md', '--out', out, '--base', '/'], { cwd: `${ROOT}/example`, encoding: 'utf8', env: { ...process.env, NOTES_MACROS: `${ROOT}/example/macros.json` } })
  assert.equal(b.status, 0, b.stdout + b.stderr)
  const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
  const server = http.createServer((q, r) => {
    const f = path.join(out, decodeURIComponent(new URL(q.url, 'http://x').pathname)), hit = fs.existsSync(f) && fs.statSync(f).isFile() ? f : path.join(out, 'index.html')
    r.writeHead(200, { 'content-type': TYPE[path.extname(hit)] ?? 'application/octet-stream' }); r.end(fs.readFileSync(hit))
  })
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  const { chromium } = createRequire(path.join(repo, 'package.json'))('playwright-chromium')
  const browser = await chromium.launch()
  t.after(async () => { await browser.close(); server.close() })
  const page = await browser.newPage(), errors = []
  page.on('pageerror', (e) => { if (!/Wake Lock/.test(e.message)) errors.push(e.message) }) // refused without a screen
  const open = async (at) => { await page.goto(`http://127.0.0.1:${server.address().port}/${at}`); await page.waitForSelector('.slidev-page:visible'); await page.waitForTimeout(500) }
  const shown = (sel) => page.locator(`.slidev-page:visible ${sel}`)

  await open('1')
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains('course-2027')), false, 'no look: no class of a look')
  const superscripts = () => page.evaluate(() => [...document.fonts].some((f) => /Space (Grotesk|Mono)/.test(f.family) && f.unicodeRange === 'U+2070, U+2074-207B, U+207F'))  // the faces of styles/superscripts/ (inlined as data: URLs)
  assert.equal(await superscripts(), false, 'the base look keeps the exponents of the signs (no superscripts: true)')
  assert.equal(await page.locator('.lecture-axis').count(), 0)
  const cover = await shown('.cover-root').innerText()
  assert.match(cover, /Example lectures\s+P2 Kinematics/i); assert.match(cover, /energy · momentum/); assert.match(cover, /Draft/i)
  assert.doesNotMatch(cover, /true|Not shown/i)
  assert.equal((await shown('.cover-content h2').innerText()).replace(/\s+/g, ' ').toLowerCase(), 'relativistic kinematics')
  await open('2')
  const second = (await shown('.cover-root').innerText()).replace(/\s+/g, ' ')
  assert.match(second, /Part two/i); assert.match(second, /The second cover/i); assert.doesNotMatch(second, /Example lectures|Draft/i)
  await open('3')
  assert.equal(await shown('.note-eq .katex').count(), 2)
  assert.deepEqual((await shown('.note-eq .num').allInnerTexts()).map((s) => s.trim()), ['(P2.1)', '(P2.2)'])
  await open('4')
  const missing = await shown('.missing').allInnerTexts()
  assert.match(missing[0], /Equation "eq-broken": KaTeX parse error/); assert.match(missing[1], /No equation "eq-none"/)
  assert.equal(await shown('.nf img').count(), 1)
  await open('5')
  assert.match(await shown('h2').innerText(), /^Problem 2 \(C\)$/i)
  assert.match(await shown('p').innerText(), /^Parts \(c\), \(r\), \(R\), \(tm\) and \(p\), 3 \+- 1, 2 -- 4, [\u201c"]quoted[\u201d"]\.$/)
  await open('6')
  assert.equal(await page.locator('.where:visible').innerText(), 'P2 · 3')
  const box = (l) => l.evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); const { top, bottom } = r.getBoundingClientRect(); return { top, bottom } })
  assert.ok((await box(page.locator('.where:visible'))).bottom <= (await box(shown('h1'))).top + 6, 'the topic and section stand above the title')
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme), await page.evaluate(() => (document.documentElement.classList.contains('dark') ? 'dark' : 'normal')))
  assert.equal(await shown('.katex-error').count(), 0); assert.doesNotMatch(await shown('.katex-display .katex-html').first().innerText(), /\\E/)
  // every sign of the text is drawn by a font of the theme, none by one of the computer
  const c = await page.context().newCDPSession(page); await c.send('DOM.enable'); await c.send('CSS.enable')
  const { root } = await c.send('DOM.getDocument'), ids = (await c.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: '.signs, h1' })).nodeIds
  for (const nodeId of ids) for (const f of (await c.send('CSS.getPlatformFontsForNode', { nodeId })).fonts) assert.ok(f.isCustomFont, `${f.familyName} is not a font of the theme`)
  await page.goto(`http://127.0.0.1:${server.address().port}/presenter/1`); await page.waitForTimeout(1500)
  assert.ok(await page.locator('.grid-container').count() > 0, 'the presenter view opens')
  assert.match(page.url(), /\/presenter\/1/)
  assert.deepEqual(errors, [])
})

test('a deck in the look course-2027', { timeout: 240000 }, async (t) => {
  const repo = path.join(ROOT, '../..'), out = fs.mkdtempSync(path.join(os.tmpdir(), 'style-look-'))
  t.after(() => fs.rmSync(out, { recursive: true, force: true }))
  const b = spawnSync(path.join(repo, 'node_modules/.bin/slidev'), ['build', 'course-2027.md', '--out', out, '--base', '/'], { cwd: `${ROOT}/example`, encoding: 'utf8' })
  assert.equal(b.status, 0, b.stdout + b.stderr)
  const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
  const server = http.createServer((q, r) => {
    const f = path.join(out, decodeURIComponent(new URL(q.url, 'http://x').pathname)), hit = fs.existsSync(f) && fs.statSync(f).isFile() ? f : path.join(out, 'index.html')
    r.writeHead(200, { 'content-type': TYPE[path.extname(hit)] ?? 'application/octet-stream' }); r.end(fs.readFileSync(hit))
  })
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  const { chromium } = createRequire(path.join(repo, 'package.json'))('playwright-chromium')
  const browser = await chromium.launch()
  t.after(async () => { await browser.close(); server.close() })
  const page = await browser.newPage({ viewport: { width: 980, height: 552 } }), errors = []
  page.on('pageerror', (e) => { if (!/Wake Lock/.test(e.message)) errors.push(e.message) })
  const open = async (at) => { await page.goto(`http://127.0.0.1:${server.address().port}/${at}`); await page.waitForSelector('.slidev-page:visible'); await page.waitForTimeout(800) }
  const shown = (sel) => page.locator(`.slidev-page:visible ${sel}`)

  await open('1')
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains('course-2027')), true)
  const superscripts = () => page.evaluate(() => [...document.fonts].some((f) => /Space (Grotesk|Mono)/.test(f.family) && f.unicodeRange === 'U+2070, U+2074-207B, U+207F'))  // the faces of styles/superscripts/ (inlined as data: URLs)
  assert.equal(await superscripts(), true, 'the look course-2027 loads the superscripts of Space Grotesk and Space Mono')
  const cover = (await shown('.cover-2027').innerText()).replace(/\s+/g, ' ')
  assert.match(cover, /^Example course Autumn 2027 Lecture 3 Describing Data Aims: reproducibility, efficient work with data and files/)
  assert.match(cover, /Example lecturer$/)
  assert.equal(await shown('.c27-tick').count(), 5)
  assert.equal(await shown('.c27-tick.now').innerText(), '3')
  assert.equal(await shown('.c27-tick.past').count(), 2)
  assert.equal(await page.locator('.lecture-axis').count(), 0, 'no axis at the foot of the cover')
  await open('2')
  assert.match((await shown('.section-2027 .s27-head').innerText()).replace(/\s+/g, ' '), /^Lecture 3 Describing Data$/)
  assert.deepEqual(await shown('.s27-name').allTextContents(), ['Mean', 'Spread'])
  await open('3')
  assert.equal(await page.locator('.lecture-axis').count(), 1, 'the axis of the lecture at the foot of a plain slide')
  const fit = await shown('.slidev-layout').evaluate((e) => e.style.getPropertyValue('--fit'))
  assert.ok(Number(fit) > 1, `the text of a slide with two short cards is enlarged (--fit ${fit})`)
  assert.equal(await shown('.slidev-layout').evaluate((e) => getComputedStyle(e).fontFamily.split(',')[0].trim()), '"Lecture Sans"')

  // A part shown on a click: once it has faded in, the fit is at rest (a size still moving refitted the slide every frame).
  await open('4')
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(800)
  await page.setViewportSize({ width: 1280, height: 720 }); await page.waitForTimeout(1500)   // a second fit, at another size
  const layout = shown('.slidev-layout')
  const watched = await layout.evaluate((e) => new Promise((done) => {
    let n = 0; const before = e.style.getPropertyValue('--fit')
    const o = new MutationObserver(() => n++); o.observe(e, { attributes: true, attributeFilter: ['style'], subtree: true })
    setTimeout(() => { o.disconnect(); done({ n, before, after: e.style.getPropertyValue('--fit') }) }, 1200)
  }))
  assert.ok(Number(watched.before) >= 1, `the quick check is fitted (--fit ${watched.before})`)
  assert.equal(watched.after, watched.before); assert.equal(watched.n, 0, `${watched.n} changes of the fit in 1.2 s at rest`)
  assert.deepEqual(errors, [])
})
