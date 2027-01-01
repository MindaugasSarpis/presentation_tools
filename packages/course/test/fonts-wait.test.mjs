// The slide gate's wait for fonts (slides/fonts-wait.mjs), on a page in the state a fresh page of a stage deck is in: the
// slide's text is there, but nothing has asked for its faces, and a face takes 6 s to arrive (14–23 s there).
import test from 'node:test'; import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'; import http from 'node:http'; import { createRequire } from 'node:module'
import { chromium } from 'playwright-chromium'
import { fontsSettled, FONTS_FRESH_MS, FONTS_MS } from '../slides/fonts-wait.mjs'

const font = readFileSync(createRequire(import.meta.url).resolve('katex/dist/fonts/KaTeX_Main-Regular.woff2'))
const face = (name, url, range = '') => `@font-face { font-family: ${name}; src: url(${url}) format('woff2'); ${range} }`
// display: none: the text is in the document, and no face is asked for
const page = `<!doctype html><meta charset="utf-8"><style>
${face('Late', '/late.woff2', 'unicode-range: U+0-7F;')} ${face('Late', '/late-greek.woff2', 'unicode-range: U+370-3FF;')}
${face('Other', '/other.woff2')} ${face('Gone', '/gone.woff2')}</style>
<div class="slidev-page" data-slidev-no="1" style="display: none"><p style="font: 40px Late, serif">${'x = 1 '.repeat(100)}<b>α</b></p></div>
<div class="slidev-page" data-slidev-no="2" style="display: none"><p style="font: 40px Other, serif">y</p></div>
<div class="slidev-page" data-slidev-no="3" style="display: none"><p style="font: 40px Gone, serif">z</p></div>`

test('the faces of the slide are asked for and waited for, where fonts.ready resolves at once', async () => {
  assert.ok(FONTS_FRESH_MS >= 25000 && FONTS_MS <= 5000)
  const server = http.createServer((q, r) => {
    if (q.url === '/gone.woff2') return r.writeHead(404).end()
    if (q.url.endsWith('.woff2')) return setTimeout(() => r.writeHead(200, { 'content-type': 'font/woff2' }).end(font), 6000)
    r.writeHead(200, { 'content-type': 'text/html' }).end(page)
  }).listen(0)
  const browser = await chromium.launch()
  try {
    const p = await browser.newPage()
    await p.goto(`http://localhost:${server.address().port}/`)
    const faces = () => p.evaluate(() => [...document.fonts].map((f) => `${f.family} ${f.status}`))
    // the wait as it was: over at once, no face asked for
    const before = Date.now()
    assert.equal(await p.evaluate(() => document.fonts.ready.then(() => document.fonts.status)), 'loaded')
    assert.ok(Date.now() - before < 2000)
    assert.deepEqual(await faces(), ['Late unloaded', 'Late unloaded', 'Other unloaded', 'Gone unloaded'])

    const t0 = Date.now()
    assert.equal(await p.evaluate(fontsSettled, { slide: 1, cap: FONTS_MS }), 'loading', 'asked for, still on its way after the short wait')
    assert.equal(await p.evaluate(fontsSettled, { slide: 1, cap: FONTS_FRESH_MS }), 'loaded')
    assert.ok(Date.now() - t0 < FONTS_FRESH_MS - 5000, 'the faces end the wait, not the cap')
    // both ranges of the face (the α is past the 400th character); another slide's face is not asked for
    assert.deepEqual(await faces(), ['Late loaded', 'Late loaded', 'Other unloaded', 'Gone unloaded'])
    assert.equal(await p.evaluate(fontsSettled, { slide: 3, cap: FONTS_MS }), 'failed', 'a face that is not there is said')
  } finally { await browser.close(); server.close() }
})
