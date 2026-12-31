// The slide gate's wait for fonts (slides/fonts-wait.mjs): a font that arrives 6 s after the page, as on a fresh page of a
// stage deck (13–18 s there), is still loading after the old 4 s cap and loaded within the fresh-page cap.
import test from 'node:test'; import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'; import http from 'node:http'; import { createRequire } from 'node:module'
import { chromium } from 'playwright-chromium'
import { fontsSettled, FONTS_FRESH_MS, FONTS_MS } from '../slides/fonts-wait.mjs'

const font = readFileSync(createRequire(import.meta.url).resolve('katex/dist/fonts/KaTeX_Main-Regular.woff2'))
const page = `<!doctype html><style>@font-face { font-family: Late; src: url(/late.woff2) format('woff2') }</style>
<p style="font: 40px Late, serif">x = 1</p>`

test('a fresh page waits for a late font; a later slide keeps the short wait', async () => {
  assert.ok(FONTS_FRESH_MS >= 20000 && FONTS_MS <= 5000)
  const server = http.createServer((q, r) => {
    if (q.url === '/late.woff2') return setTimeout(() => r.writeHead(200, { 'content-type': 'font/woff2' }).end(font), 6000)
    r.writeHead(200, { 'content-type': 'text/html' }).end(page)
  }).listen(0)
  const browser = await chromium.launch()
  try {
    const p = await browser.newPage()
    const asked = p.waitForRequest((q) => q.url().endsWith('/late.woff2'))
    await p.goto(`http://localhost:${server.address().port}/`, { waitUntil: 'domcontentloaded' })  // 'load' would wait for the font
    await asked
    const t0 = Date.now()
    assert.equal(await p.evaluate(fontsSettled, FONTS_MS), 'loading', 'the font is still on its way after the short wait')
    assert.equal(await p.evaluate(fontsSettled, FONTS_FRESH_MS), 'loaded')
    assert.ok(Date.now() - t0 < FONTS_FRESH_MS, 'ready ends the wait, not the cap')
    assert.ok(await p.evaluate(() => document.fonts.check('40px Late')))
  } finally { await browser.close(); server.close() }
})
