// Serve example/dist and assert, in a headless browser, that each piece of the addon renders and answers:
//   1. FormulaSteps: the first step at once, the next on a click; the figure's URL carries its content hash;
//   2. QuickCheck: the task, the answer on the next click, the slide's corner tag;
//   3. DataCard: the five rows from the deck's datasets.json and the file's row;
//   4. the demo (DemoFrame, DemoPlot, DemoSlider, DemoButtons, DemoReadout, useData): drawn from data/line.json,
//      the slider and a button change the readout;
//   5. Mermaid: the diagram drawn, the semantic classDef recoloured (no inline fill);
//   6. the Python runner block: an editor with its run button;
//   7. MCQ: a wrong answer then the right one;
//   8. the ⌂/☰ overlay on every slide; ☰ lists lectures.json, a draft unlinked;
//   9. nothing on the page threw or logged an error.
// Each check polls for the state it expects, so a slow runner is only slow.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { chromium } from 'playwright-chromium'

const DIST = new URL('../example/dist', import.meta.url).pathname
// figure-look.css once in the build (the theme's copy; a second one after the demo kit's rules won their ties: review M6)
{
  const { readdirSync, readFileSync } = await import('node:fs')
  const css = readdirSync(DIST, { recursive: true }).filter((f) => f.endsWith('.css')).map((f) => readFileSync(join(DIST, f), 'utf8')).join('\n')
  const copies = css.split('.ixf-tl{').length - 1
  if (copies !== 1) { console.error(`✗ figure-look.css is in the build ${copies} times, not once`); process.exit(1) }
  console.log('✓ figure-look.css once in the build')
}
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.png': 'image/png', '.ico': 'image/x-icon', '.wasm': 'application/wasm' }
const server = createServer(async (req, res) => {
  // the deck is served at /example/, as one deck of a course (the ⌂ link is then /, and the ☰ menu marks "example")
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/example(?=\/|$)/, '')
  const file = join(DIST, path.endsWith('/') ? `${path}index.html` : path)
  try {
    const body = await readFile(file.startsWith(DIST) ? file : join(DIST, 'index.html'))
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }).end(body)
  } catch { res.writeHead(404).end() }
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const base = `http://127.0.0.1:${server.address().port}`

let failures = 0
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'ok ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`)
  if (!ok) failures++
}
const until = async (fn, ms = 20000) => {
  const t0 = Date.now()
  for (;;) {
    const v = await fn().catch(() => null)
    if (v || Date.now() - t0 > ms) return v
    await new Promise((r) => setTimeout(r, 100))
  }
}

const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
const errors = []
const page = await context.newPage()
page.on('pageerror', (e) => errors.push(`pageerror: ${e}`))
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`) })
// Slidev asks for a screen wake lock in play mode; headless Chromium refuses it (not the addon's)
const own = () => errors.filter((e) => !/Wake Lock permission request denied/.test(e))
// the shown slide
const S = (no) => `#slideshow .slidev-page-${no}`
const go = async (no) => {
  await page.evaluate((n) => { location.hash = `#/${n}` }, no)
  await until(async () => page.locator(S(no)).isVisible())
}
const text = (sel) => page.locator(sel).first().innerText()
const words = async (sel) => (await page.locator(sel).first().textContent()).trim()

try {
  await page.goto(`${base}/example/#/1`)

  // 1. FormulaSteps
  await until(async () => (await page.locator(`${S(1)} .fs`).count()) > 0)
  const lhs = `${S(1)} .fs-lhs`
  check('FormulaSteps: three steps parsed', (await page.locator(lhs).count()) === 3)
  check('FormulaSteps: the first step shown, the others to come', await until(async () => (await page.locator(`${S(1)} .fs-now`).count()) > 0 && (await page.locator(`${S(1)} .fs-future`).count()) === 4))
  await page.keyboard.press('ArrowRight')
  check('FormulaSteps: a click shows the next step', await until(async () => (await page.locator(`${S(1)} .fs-future`).count()) === 2))
  const src = await page.locator(`${S(1)} img.example-figure`).getAttribute('src')
  check('the figure URL carries its content hash', /\/figures\/viz_example\.svg\?v=[0-9a-f]{8}$/.test(src ?? ''), src)

  // 8. the overlay
  check('the ⌂ and ☰ buttons', (await page.locator('.deck-nav .deck-nav-btn').count()) === 2)
  check('⌂ links the course\'s page', (await page.locator('.deck-nav a.deck-nav-btn').getAttribute('href')) === '/')
  await page.locator('.deck-nav button.deck-nav-btn').click()
  check('☰ lists lectures.json', await until(async () => (await page.locator('.deck-nav-panel a.dn-item').count()) === 1 && (await page.locator('.deck-nav-panel span.dn-item.soon').count()) === 1))
  check('☰ marks the deck shown', (await page.locator('.deck-nav-panel .dn-item.current').count()) === 1)
  await page.locator('.deck-nav button.deck-nav-btn').click()

  // 2. QuickCheck
  await go(2)
  check('QuickCheck: the task', (await text(`${S(2)} .quick-check-task`)).includes('their mean'))
  check('QuickCheck: the corner tag on the slide', await until(async () => (await page.locator(`${S(2)} .slidev-layout.quick-check`).count()) === 1))
  const answer = page.locator(`${S(2)} .quick-check-answer`)
  check('QuickCheck: the answer waits for a click', await until(async () => (await answer.getAttribute('class')).includes('slidev-vclick-hidden')))
  await page.evaluate(() => document.activeElement?.blur())
  await page.keyboard.press('ArrowRight')
  check('QuickCheck: the click shows it', await until(async () => !(await answer.getAttribute('class')).includes('slidev-vclick-hidden')))

  // 3. DataCard
  await go(3)
  await until(async () => (await page.locator(`${S(3)} .data-card tr`).count()) > 0)
  check('DataCard: five rows from datasets.json', (await page.locator(`${S(3)} .data-card tr`).count()) === 5)
  check('DataCard: the entry found', (await page.locator(`${S(3)} .data-card-missing`).count()) === 0 && (await text(`${S(3)} .data-card`)).includes('five points that lie close'))
  check('DataCard: the row of the file', (await text(`${S(3)} .data-card-row`)).includes('1,2.1'))

  // 4. the demo
  await go(4)
  const frame = `${S(4)} .demo-frame`
  check('demo: the data loaded (data-ready)', await until(async () => (await page.locator(frame).getAttribute('data-ready')) === 'yes'))
  check('demo: five points drawn as SVG', await until(async () => (await page.locator(`${frame} circle.dm-point`).count()) === 5))
  check('demo: the axes in the figures\' look', (await page.locator(`${frame} .ixf-frame`).count()) === 1)
  const readout = () => page.locator(`${frame} .demo-readout`).innerText()
  const before = await readout()
  check('demo: the readout', /1\.50/.test(before), before.replace(/\s+/g, ' '))
  const slider = page.locator(`${frame} input[type=range]`).first()
  await slider.focus()
  await page.keyboard.press('ArrowRight')
  check('demo: the slider moves the slope', await until(async () => /1\.55/.test(await readout())))
  await page.locator(`${frame} button`, { hasText: /^2$/ }).click()
  check('demo: a button sets it', await until(async () => /2\.00/.test(await readout())))

  // 5. Mermaid
  await go(5)
  const mermaid = await until(async () => page.evaluate((sel) => {
    const host = [...document.querySelectorAll(`${sel} *`)].find((e) => e.shadowRoot?.querySelector('svg'))
    const svg = host?.shadowRoot.querySelector('svg')
    if (!svg) return null
    const node = svg.querySelector('.node.input')
    const shape = node?.querySelector('rect, path, polygon')
    return { nodes: svg.querySelectorAll('.node').length, inline: shape?.getAttribute('style') ?? '' }
  }, S(5)))
  check('Mermaid: the diagram drawn', mermaid?.nodes === 3, JSON.stringify(mermaid))
  check('Mermaid: the classDef has no inline fill', mermaid && !/fill:#123/.test(mermaid.inline))

  // 6. the runner block
  await go(6)
  check('Python runner: the editor', await until(async () => (await page.locator(`${S(6)} .monaco-editor`).count()) > 0, 30000))
  check('Python runner: its run button', await until(async () => (await page.locator(`${S(6)} .slidev-monaco-container, ${S(6)} [class*="runner"]`).count()) > 0))

  // 7. MCQ
  await go(7)
  await page.locator(`${S(7)} .mcq-btn`).nth(1).click()
  check('MCQ: a wrong answer', await until(async () => (await words(`${S(7)} .mcq-result`)) === 'Try again'))
  await page.locator(`${S(7)} .mcq-btn`).nth(0).click()
  check('MCQ: the right one', await until(async () => (await words(`${S(7)} .mcq-result`)) === 'Correct'))
  check('the overlay on the last slide too', (await page.locator('.deck-nav .deck-nav-btn').count()) === 2)

  // 9.
  check('nothing threw or logged an error', own().length === 0, own().slice(0, 5).join(' | '))
} finally {
  await browser.close()
  server.close()
}
console.log(failures ? `${failures} failed` : 'all passed')
process.exit(failures ? 1 : 0)
