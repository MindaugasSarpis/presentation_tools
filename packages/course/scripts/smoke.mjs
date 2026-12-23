// The self-test in a browser: right, wrong with a link to the section, a number with a comma, kept after a reload,
// start again, a 360 px screen, no request to another host.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import http from 'node:http'
import { dirname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-chromium'
import { parse } from 'yaml'
import { compile, labels, readSite } from '../index.js'

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), fix = join(root, 'test/fixtures')
const test = compile(parse(readFileSync(join(fix, 'selftest.yml'), 'utf8')), { labels: labels(readSite(join(fix, 'site'))) })
const page = '<!doctype html><meta name=viewport content="width=device-width"><body style="font:18px sans-serif"><self-test src="g1.json" base="/notes"></self-test><script type=module>import { define } from "/selftest/element.mjs"; define()</script>'
const server = http.createServer((q, r) => {
  const p = new URL(q.url, 'http://x').pathname, send = (type, body) => r.writeHead(200, { 'content-type': type }).end(body)
  if (p === '/') return send('text/html; charset=utf-8', page)
  if (p === '/g1.json') return send('application/json', JSON.stringify(test))
  if (/^\/selftest\/[a-z]+\.mjs$/.test(normalize(p))) return send('text/javascript', readFileSync(join(root, p)))
  r.writeHead(404).end()
}).listen(0)
const at = `http://localhost:${server.address().port}`, browser = await chromium.launch()
try {
  const g = await browser.newPage({ viewport: { width: 360, height: 700 } }), faults = []
  g.on('pageerror', (e) => faults.push(e.message)); g.on('request', (r) => { if (!r.url().startsWith(at)) faults.push(r.url()) })
  await g.goto(at); await g.locator('fieldset').first().waitFor()
  const say = (i) => g.locator('.say').nth(i).innerText(), total = () => g.locator('[role=status]').innerText()
  assert.equal(await total(), '0 of 2 right')
  await g.locator('input[type=radio]').nth(1).check()
  assert.match(await say(0), /^Not right\. .*The squares add, not the sides\. Read again: \(G1\.1\)\.$/s)
  assert.equal(await g.locator('.say a').first().getAttribute('href'), '/notes/g1/triangles#eq-g1-pythagoras')
  await g.locator('input[type=radio]').nth(0).check(); assert.match(await say(0), /^Right\./)
  const box = g.locator('input[type=text]')
  await box.fill('six'); await box.press('Enter'); assert.match(await say(1), /^Type a number/)
  await box.fill('7'); await box.press('Enter'); assert.match(await say(1), /^Not right\./)
  await box.fill('6,0'); await g.locator('button', { hasText: 'Check' }).click(); assert.match(await say(1), /^Right\./)
  assert.equal(await total(), '2 of 2 right')
  assert.ok(await g.locator('math').count() > 3, 'formulas are MathML')
  assert.ok(await g.evaluate(() => document.documentElement.scrollWidth <= 360), 'wider than the screen')
  if (process.argv[2]) await g.screenshot({ path: process.argv[2], fullPage: true })
  await g.reload(); await g.locator('fieldset').first().waitFor()
  assert.equal(await total(), '2 of 2 right'); assert.equal(await g.locator('input[type=text]').inputValue(), '6,0')
  await g.locator('button', { hasText: 'Start again' }).click(); assert.equal(await total(), '0 of 2 right'); assert.equal(await g.locator('input:checked').count(), 0)
  assert.deepEqual(faults, [])
  console.log('self-test in the browser: in order')
} finally { await browser.close(); server.close() }
