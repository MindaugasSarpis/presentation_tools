// course look pages|deck|site: pictures of the built pages or slides in each view (desktop and phone, light and dark),
// what can be measured on them (wider than the screen, text outside its slide, low contrast, figure text too small as
// shown, a figure on a box of its own, a side menu cutting a line, blank bands, errors in the console, files that did
// not load), and a comparison with the pictures accepted last. The result is a short list and
// one contact sheet of the pictures that changed or look wrong.
import { cpSync, existsSync, globSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import { createRequire } from 'node:module'
import { extname, join, relative } from 'node:path'
import { at, topicDir, topicVars, fill } from './config.mjs'
import { topicPages } from './brief.mjs'

const TYPES = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf', ico: 'image/x-icon', mp4: 'video/mp4', webm: 'video/webm', m4a: 'audio/mp4', mp3: 'audio/mpeg', wasm: 'application/wasm', txt: 'text/plain', xml: 'application/xml', pdf: 'application/pdf' }
export const VIEWS = { desktop: { width: 1360, height: 900 }, phone: { width: 390, height: 844 } }
const MAX_TILES = 12, MAX_HEIGHT = 16000

/** Playwright from the project (playwright-chromium, -core, or playwright), else this package's own. */
export function playwright(root) {
  for (const from of [join(root, 'package.json'), import.meta.filename])
    for (const name of ['playwright-chromium', 'playwright-core', 'playwright']) {
      try { return createRequire(from)(name) } catch {}
    }
  throw new Error('no Playwright: add playwright-chromium to the project')
}

/** A static server of `dir` under `base`; /__look/ serves the pictures. A path without a file falls back to `fallback`. */
export function serve(dir, { base = '', pictures, fallback } = {}) {
  const server = http.createServer((q, r) => {
    let p = decodeURIComponent(q.url.split(/[?#]/)[0]), root = dir
    if (pictures && p.startsWith('/__look/')) { root = pictures; p = p.slice(7) } else if (base && p.startsWith(base)) p = p.slice(base.length) || '/'
    let f = join(root, p)
    if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html')
    if (!existsSync(f) && fallback && !extname(p)) f = join(dir, fallback)
    if (!existsSync(f)) return r.writeHead(404).end()
    r.writeHead(200, { 'content-type': TYPES[extname(f).slice(1).toLowerCase()] ?? 'application/octet-stream' }).end(readFileSync(f))
  })
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok({ server, url: `http://127.0.0.1:${server.address().port}` })))
}

// measured in the page: wider than the screen, text outside the slide, contrast of text against what is behind it
function measure({ deck, tolerance }) {
  const out = { wide: 0, outside: [], contrast: [], images: [] }
  const rgb = (c) => { const m = /rgba?\(([^)]+)\)/.exec(c); if (!m) return null; const [r, g, b, a = 1] = m[1].split(/[\s,/]+/).filter(Boolean).map(Number); return { r, g, b, a } }
  const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b) }
  // what to name a box by: the TeX of a formula, else its text
  const name = (e) => (e.querySelector?.('annotation[encoding="application/x-tex"]')?.textContent ?? e.innerText ?? e.textContent ?? e.tagName).replace(/\s+/g, ' ').trim().slice(0, 40)
  const behind = (e) => {
    for (let x = e; x; x = x.parentElement) {
      const s = getComputedStyle(x); if (s.backgroundImage !== 'none' && !/gradient/.test(s.backgroundImage)) return null
      const c = rgb(s.backgroundColor); if (c && c.a > 0.9) return c
      if (/gradient/.test(s.backgroundImage)) return null
    }
    return rgb(getComputedStyle(document.documentElement).backgroundColor)?.a ? rgb(getComputedStyle(document.documentElement).backgroundColor) : { r: 255, g: 255, b: 255, a: 1 }
  }
  const slide = deck ? [...document.querySelectorAll('.slidev-page')].find((p) => p.offsetParent !== null && getComputedStyle(p).display !== 'none') : null
  const box = slide?.getBoundingClientRect()
  if (!deck) out.wide = Math.max(0, document.documentElement.scrollWidth - innerWidth)
  const walk = document.createTreeWalker(slide ?? document.body, NodeFilter.SHOW_TEXT)
  const seen = new Set(); let n = 0, t
  while ((t = walk.nextNode()) && n < 4000) {
    const s = t.data.replace(/[\u200b\s]+/g, ' ').trim(), e = t.parentElement
    if (!s || !e || seen.has(e) || e.closest('script,style,noscript,.katex-mathml,.sr-only,[aria-hidden="true"]')) continue
    seen.add(e); n++
    const q = document.createRange(); q.selectNodeContents(t); const c = q.getBoundingClientRect()
    if (!c.width || !c.height || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue
    if (box && (c.right > box.right + tolerance || c.bottom > box.bottom + tolerance || c.left < box.left - tolerance)) out.outside.push(s.slice(0, 40))
    const st = getComputedStyle(e), fg = rgb(st.color), bg = behind(e)
    if (!fg || !bg || fg.a < 0.5) continue
    const a = lum(fg), b = lum(bg), ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), size = parseFloat(st.fontSize), bold = +st.fontWeight >= 700
    const need = size >= 24 || (bold && size >= 18.66) ? 3 : 4.5
    if (ratio < need) out.contrast.push({ text: s.slice(0, 40), ratio: Math.round(ratio * 10) / 10, y: Math.round(c.top + scrollY), x: Math.round(c.left + scrollX) })
  }
  // boxes whose content is wider than they are and scrolls inside them: a formula cut at the edge of its column
  out.cut = []
  for (const e of (slide ?? document.body).querySelectorAll('*')) {
    if (out.cut.length >= 20 || e.closest('nav,aside,header,footer,[role=navigation]')) continue
    const o = getComputedStyle(e).overflowX
    if ((o === 'auto' || o === 'scroll') && e.scrollWidth > e.clientWidth + 2 && e.clientWidth > 0 && e.checkVisibility()) { const b = e.getBoundingClientRect(); out.cut.push({ text: name(e), by: e.scrollWidth - e.clientWidth, y: Math.round(b.top + scrollY), x: Math.round(b.left + scrollX) }) }
  }
  // a side menu that scrolls and cuts a line through the middle at its lower edge
  const menu = (e) => e.closest('nav,aside,[role=navigation]') || e.querySelector('nav,[role=navigation]')
  if (!deck) for (const e of document.querySelectorAll('nav,aside,[role=navigation],nav *,aside *,:has(> nav)')) {
    const o = getComputedStyle(e).overflowY
    if (out.menu || !(o === 'auto' || o === 'scroll') || e.scrollHeight <= e.clientHeight + 2 || !e.checkVisibility() || !menu(e)) continue
    const edge = Math.min(e.getBoundingClientRect().bottom, innerHeight), w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT)
    for (let t; (t = w.nextNode()) && !out.menu;) {
      const q = document.createRange(); q.selectNodeContents(t)
      for (const r of q.getClientRects()) if (r.height > 4 && r.top < edge && r.bottom > edge) { const seen = (edge - r.top) / r.height; if (seen > 0.2 && seen < 0.8) { out.menu = { text: t.data.replace(/\s+/g, ' ').trim().slice(0, 40), y: Math.round(edge + scrollY), x: Math.round(r.left + scrollX) }; break } }
    }
  }
  for (const i of (slide ?? document).querySelectorAll('img')) if (i.complete && !i.naturalWidth && i.checkVisibility()) out.images.push(i.getAttribute('src'))
  return out
}

// figures: the smallest text of each figure at the size it is shown, and a background of its own that stands out
// from the page behind it. Matplotlib writes its text as paths in groups text_N scaled by size/100; other SVG has <text>.
async function figures({ deck, minText }) {
  const out = { small: [], ground: [] }
  const rgb = (c) => { const m = /rgba?\(([^)]+)\)/.exec(c); if (!m) return null; const [r, g, b, a = 1] = m[1].split(/[\s,/]+/).filter(Boolean).map(Number); return { r, g, b, a } }
  const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b) }
  const hex = ({ r, g, b }) => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`
  // CIE76 colour difference in Lab: about 2 is just seen side by side, above 4 a box shows at a glance
  const lab = ({ r, g, b }) => {
    const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }, [R, G, B] = [f(r), f(g), f(b)]
    const t = (v) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116), X = t((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047), Y = t(0.2126 * R + 0.7152 * G + 0.0722 * B), Z = t((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883)
    return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)]
  }
  const deltaE = (u, v) => { const a = lab(u), b = lab(v); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) }
  const behind = (e) => {
    for (let x = e.parentElement; x; x = x.parentElement) { const s = getComputedStyle(x); if (s.backgroundImage !== 'none') return null; const c = rgb(s.backgroundColor); if (c && c.a > 0.9) return c }
    const c = rgb(getComputedStyle(document.documentElement).backgroundColor); return c?.a ? c : { r: 255, g: 255, b: 255, a: 1 }
  }
  const slide = deck ? [...document.querySelectorAll('.slidev-page')].find((p) => p.offsetParent !== null && getComputedStyle(p).display !== 'none') : null
  const scope = slide ?? document.body
  const sizes = (svg, k) => {
    const s = []
    for (const t of svg.querySelectorAll('text')) { if (t.closest('defs')) continue; const f = parseFloat(t.getAttribute('font-size') ?? /font-size:\s*([\d.]+)/.exec(t.getAttribute('style') ?? '')?.[1] ?? t.closest('[font-size]')?.getAttribute('font-size') ?? 16); if (f) s.push(f * k) }
    for (const g of svg.querySelectorAll('g[id^="text_"]')) { const m = /scale\(([\d.]+)/.exec(g.querySelector('[transform*="scale"]')?.getAttribute('transform') ?? ''); if (m) s.push(+m[1] * 100 * k) }
    return s
  }
  const named = (e, src) => { const n = /^(?:Figure|Fig\.|Pav\.)\s*[\w.]+/i.exec(e.closest('figure')?.querySelector('figcaption')?.innerText?.trim() ?? '')?.[0]; const f = (e.getAttribute('data-canonical-url') ?? src ?? '').split(/[?#]/)[0].split('/').pop().replace(/-[0-9a-f]{16,}(?=\.)/, ''); return [n, f].filter(Boolean).join(' ') || e.tagName.toLowerCase() }
  const where = (e) => { const b = e.getBoundingClientRect(); return { y: Math.round(b.top + scrollY), x: Math.round(b.left + scrollX) } }
  // readable: at least two thirds of the size of the running text, unless the project names a size
  const tally = new Map(); for (const e of [...scope.querySelectorAll('p')].slice(0, 60)) { const f = parseFloat(getComputedStyle(e).fontSize); tally.set(f, (tally.get(f) ?? 0) + 1) }
  const body = [...tally].sort((a, b) => b[1] - a[1])[0]?.[0] || parseFloat(getComputedStyle(scope).fontSize) || 16
  out.min = minText ? +minText : Math.round(body * 20 / 3) / 10
  const cache = new Map()
  for (const img of scope.querySelectorAll('img')) {
    if (!img.naturalWidth || !img.checkVisibility() || img.clientWidth < 40) continue
    const src = img.currentSrc || img.src
    // text: in an SVG file, at the scale it is drawn
    if (/\.svg(?:[?#]|$)/i.test(src)) {
      if (!cache.has(src)) cache.set(src, await fetch(src).then((r) => r.text()).then((t) => new DOMParser().parseFromString(t, 'image/svg+xml').documentElement).catch(() => null))
      const svg = cache.get(src)
      if (svg?.tagName === 'svg') {
        const vb = (svg.getAttribute('viewBox') ?? '').split(/[\s,]+/).map(Number), w = vb[2] || parseFloat(svg.getAttribute('width')), k = w ? img.clientWidth / w : 0
        const s = k ? sizes(svg, k) : [], low = s.filter((v) => v < out.min - 0.05)
        if (low.length) out.small.push({ text: named(img, src), px: Math.round(Math.min(...low) * 10) / 10, n: low.length, of: s.length, ...where(img) })
      }
    }
    // a background of its own: drawn as the reader sees it (on the page's colour, through the page's filter, such as
    // the invert of a dark theme), the largest connected area that is not the page's colour covers 40% of the picture
    // and fills its bounding box: a box on the page, where lines and labels are thin
    try {
      const page = behind(img); if (!page) continue
      const c = document.createElement('canvas'), N = 128; c.width = N; c.height = N
      const g = c.getContext('2d', { willReadFrequently: true }), f = getComputedStyle(img).filter
      g.fillStyle = hex(page); g.fillRect(0, 0, N, N); if (f && f !== 'none') g.filter = f; g.drawImage(img, 0, 0, N, N)
      const p = g.getImageData(0, 0, N, N).data, off = new Uint8Array(N * N), seen = new Uint8Array(N * N)
      for (let i = 0; i < N * N; i++) off[i] = Math.abs(p[4 * i] - page.r) + Math.abs(p[4 * i + 1] - page.g) + Math.abs(p[4 * i + 2] - page.b) > 15
      let best = null
      for (let i = 0; i < N * N; i++) {
        if (!off[i] || seen[i]) continue
        const stack = [i], part = { n: 0, x0: N, x1: 0, y0: N, y1: 0, edge: [0, 0, 0, 0] }; seen[i] = 1
        while (stack.length) {
          const j = stack.pop(), x = j % N, y = (j / N) | 0; part.n++
          part.x0 = Math.min(part.x0, x); part.x1 = Math.max(part.x1, x); part.y0 = Math.min(part.y0, y); part.y1 = Math.max(part.y1, y)
          for (const k of [x > 0 && j - 1, x < N - 1 && j + 1, y > 0 && j - N, y < N - 1 && j + N]) if (k !== false && off[k] && !seen[k]) { seen[k] = 1; stack.push(k) }
        }
        if (!best || part.n > best.n) best = part
      }
      const area = best ? (best.x1 - best.x0 + 1) * (best.y1 - best.y0 + 1) : 0
      if (best && area >= 0.4 * N * N && best.n >= 0.7 * area) {
        // and its rim, the outer two pixels of the area, is of one colour that differs from the page's by more than 4 in Lab
        const rim = [[], [], []]
        for (let y = best.y0; y <= best.y1; y++) for (let x = best.x0; x <= best.x1; x++) {
          const i = y * N + x; if (!off[i] || Math.min(x - best.x0, best.x1 - x, y - best.y0, best.y1 - y) > 1) continue
          for (let k = 0; k < 3; k++) rim[k].push(p[4 * i + k])
        }
        const mid = (v) => [...v].sort((a, b) => a - b)[v.length >> 1], own = { r: mid(rim[0]), g: mid(rim[1]), b: mid(rim[2]) }
        // of one colour: most of the rim is near its median (hatching or a plot reaching the edge is not)
        const even = rim[0].filter((r, i) => deltaE({ r, g: rim[1][i], b: rim[2][i] }, own) < 5).length / rim[0].length
        if (even > 0.6 && deltaE(own, page) > 4) out.ground.push({ text: named(img, src), own: hex(own), page: hex(page), ...where(img) })
      }
    } catch {}
  }
  return out
}

// in a page at the server: compare two pictures, find blank bands; all in canvas
async function pictures({ now, old, blankMin }) {
  const load = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src })
  const pixels = (img) => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0); return g.getImageData(0, 0, c.width, c.height).data }
  const a = await load(now); if (!a) return { error: 'no picture' }
  const p = pixels(a), w = a.width, h = a.height, out = { width: w, height: h }
  // blank: rows of one colour; the longest run that is not at the end of the page
  let run = 0, best = { from: 0, length: 0 }
  for (let y = 0; y < h; y++) {
    const o = y * w * 4; let same = true
    for (let x = 4; x < w * 4; x += 16) if (Math.abs(p[o + x] - p[o]) + Math.abs(p[o + x + 1] - p[o + 1]) + Math.abs(p[o + x + 2] - p[o + 2]) > 12) { same = false; break }
    run = same ? run + 1 : 0
    if (run > best.length && y < h - 1) best = { from: y - run + 1, length: run }
  }
  if (best.length >= blankMin && best.from + best.length < h - 8) out.blank = best
  let ink = 0; for (let i = 0; i < p.length; i += 64) if (Math.abs(p[i] - p[0]) + Math.abs(p[i + 1] - p[1]) + Math.abs(p[i + 2] - p[2]) > 30) ink++
  out.ink = ink / (p.length / 64)
  if (old) {
    const b = await load(old)
    if (b) {
      const q = pixels(b), H = Math.min(h, b.height), W = Math.min(w, b.width); let diff = 0, top = -1, bottom = -1
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x += 2) {
        const i = (y * w + x) * 4, j = (y * b.width + x) * 4
        if (Math.abs(p[i] - q[j]) + Math.abs(p[i + 1] - q[j + 1]) + Math.abs(p[i + 2] - q[j + 2]) > 40) { diff++; if (top < 0) top = y; bottom = y }
      }
      if (b.height !== h || b.width !== w) { out.changed = { share: Math.max(diff / (W * H / 2), 0.0001), top: top < 0 ? H : top, bottom: Math.max(bottom, h - 1), size: `${b.width}×${b.height} → ${w}×${h}` } }
      else if (diff / (W * H / 2) > 0.0005) out.changed = { share: diff / (W * H / 2), top, bottom }
    }
  }
  return out
}

// the contact sheet: tiles of the given pictures, each cut to the region named, with its caption
async function sheet({ tiles, width }) {
  const load = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src })
  document.body.style.cssText = 'margin:0;background:#fff;font:13px/1.3 system-ui,sans-serif;color:#111'
  const grid = document.createElement('div'); grid.style.cssText = `display:grid;grid-template-columns:repeat(3,${width}px);gap:10px;padding:10px`; document.body.append(grid)
  for (const t of tiles) {
    const img = await load(t.src), cell = document.createElement('div'), cap = document.createElement('div'), c = document.createElement('canvas')
    cap.textContent = t.caption; cap.style.cssText = 'padding:3px 0 5px;font-weight:600'
    if (img) {
      const top = Math.max(0, Math.min(t.top, img.height - 1)), h = Math.max(1, Math.min(t.height, img.height - top))
      const left = Math.max(0, Math.min(t.left ?? 0, img.width - 1)), w = t.width ? Math.min(t.width, img.width - left) : img.width, k = width / w
      c.width = width; c.height = Math.round(h * k); c.style.cssText = 'outline:1px solid #999;display:block'
      const g = c.getContext('2d'); g.drawImage(img, left, top, w, h, 0, 0, width, c.height)
      if (t.mark) { g.strokeStyle = '#e00'; g.lineWidth = 3; g.strokeRect(1, Math.max(1, (t.mark[0] - top) * k), width - 2, Math.max(4, (t.mark[1] - t.mark[0]) * k)) }
    }
    cell.append(cap, c); grid.append(cell)
  }
  return document.documentElement.scrollHeight
}

const slug = (s) => s.replace(/^\/+|\/+$/g, '').replace(/[^\w.-]+/g, '-') || 'index'

/** What to take: { kind, root, base, fallback, targets: [{ name, path }], views: [[view, mode]] } */
export function targets(config, kind, args, opt = {}) {
  const look = config.look ?? {}, modes = (m) => (opt.views ? opt.views.split(',') : m)
  const all = (list) => list.flatMap((v) => (v.includes('-') ? [v.split('-')] : ['light', 'dark'].map((m) => [v, m])))
  if (kind === 'deck') {
    const [id, n] = args
    if (!id) throw new Error('course look deck <topic> [n] or <folder of a built deck>')
    const folders = existsSync(join(config.root, id)) && statSync(join(config.root, id)).isDirectory() ? [join(config.root, id)]
      : look.decks ? globSync(fill(look.decks, { ...topicVars(id), n: n ?? '*' }), { cwd: config.root }).map((d) => join(config.root, d)).filter((d) => existsSync(join(d, 'index.html'))) : []
    if (!folders.length) throw new Error(`no built deck for ${id}${n ? ` ${n}` : ''}${look.decks ? ` at ${fill(look.decks, { ...topicVars(id), n: n ?? '*' })}` : ': set look.decks in course.yml'}`)
    // deckBase: the address a deck was built for, as Slidev's --base ('/{id}/'); its own folder is served there
    return folders.sort().map((root) => ({ kind, root, base: fill(look.deckBase ?? '', { ...topicVars(id), n: n ?? '' }).replace(/\/$/, ''), fallback: 'index.html', name: relative(config.root, root), views: all(modes(look.deckViews ?? ['deck-light'])) }))
  }
  const root = at(config, look.root ?? '_build/html'), base = (look.base ?? '').replace(/\/$/, '')
  if (!existsSync(root)) throw new Error(`${relative(config.root, root)}: no built site (build first)`)
  let paths
  if (kind === 'site') {
    paths = Array.isArray(look.site) ? look.site : globSync('**/index.html', { cwd: root }).map((f) => `/${f.replace(/index\.html$/, '')}`).sort()
  } else if (kind === 'pages') {
    if (!args.length) throw new Error('course look pages <topic> | </address> …')
    paths = args.flatMap((a) => {
      if (a.startsWith('/')) return [a]
      const dir = topicDir(config, a), list = look.topic ?? ['/{lower}/', '/{lower}/{page}/']
      const pages = dir ? topicPages(dir).pages.filter((p) => !p.missing).map((p) => p.file.replace(/\.md$/, '')) : []
      return list.flatMap((p) => (p.includes('{page}') ? pages.map((page) => fill(p, { ...topicVars(a), page })) : [fill(p, topicVars(a))]))
    })
  } else throw new Error(`course look pages|deck|site, not "${kind}"`)
  return [{ kind, root, base, name: kind, paths: [...new Set(paths)], views: all(modes(look.views ?? ['desktop', 'phone'])) }]
}

/**
 * Take the pictures, measure, compare. opt: { accept, views, out, sheet, workers }.
 * Returns { lines, sheet, counts }.
 */
export async function look(config, kind, args, opt = {}) {
  // errors a headless browser gives and a reader's does not; look.ignore adds patterns of the project
  const lc = config.look ?? {}, ignores = [/Wake Lock permission/i, ...[lc.ignore ?? []].flat().map((p) => new RegExp(p))], ignore = (t) => ignores.some((r) => r.test(t)), home = at(config, lc.folder ?? '.course/look'), accepted = join(home, 'accepted'), now = join(home, 'now')
  const sets = targets(config, kind, args, opt), shots = [], faults = []
  const { chromium } = playwright(config.root), browser = await chromium.launch()
  const size = lc.deckSize ? { width: lc.deckSize[0], height: lc.deckSize[1] } : { width: 980, height: 551 }
  rmSync(now, { recursive: true, force: true }); mkdirSync(now, { recursive: true })
  try {
    for (const set of sets) {
      const { server, url } = await serve(set.root, { base: set.base, fallback: set.fallback, pictures: home })
      try {
        // a deck: its slides, in hash or history mode
        let jobs = []
        if (set.kind === 'deck') {
          const probe = await browser.newPage({ viewport: size }); await probe.goto(`${url}${set.base}/`, { waitUntil: 'networkidle' }).catch(() => {})
          // the number of slides: step the route, without a reload, until a slide does not appear
          const hash = await probe.evaluate(() => location.hash.startsWith('#/')).catch(() => false), total = await probe.evaluate(async ({ hash, base }) => {
            const wait = async (sel, ms) => { for (let t = 0; t < ms; t += 50) { if (document.querySelector(sel)) return true; await new Promise((r) => setTimeout(r, 50)) } return false }
            if (!(await wait('.slidev-page', 5000))) return 0
            let n = 0
            for (let i = 1; i <= 500; i++) {
              if (hash) location.hash = `#/${i}`; else { history.pushState({}, '', `${base}/${i}`); dispatchEvent(new PopStateEvent('popstate')) }
              if (!(await wait(`.slidev-page-${i}`, 1500))) break
              n = i
            }
            return n
          }, { hash, base: set.base }).catch(() => 0)
          await probe.close()
          for (let i = 1; i <= Math.max(total, 1); i++) for (const [, mode] of set.views) jobs.push({ name: `${set.name}/${i}`, path: `${set.base}${hash ? `/#/${i}?clicks=99` : `/${i}?clicks=99`}`, view: 'deck', mode, viewport: size, slide: i })
        } else for (const p of set.paths) for (const [view, mode] of set.views) jobs.push({ name: p, path: `${set.base}${p}`, view, mode, viewport: VIEWS[view] ?? VIEWS.desktop })
        const one = async (j) => {
          const ctx = await browser.newContext({ viewport: j.viewport, deviceScaleFactor: 1, colorScheme: j.mode === 'dark' ? 'dark' : 'light', reducedMotion: 'reduce' })
          if (lc.theme?.storage) await ctx.addInitScript(([k, v]) => { try { localStorage.setItem(k, v) } catch {} }, [lc.theme.storage, lc.theme[j.mode] ?? j.mode])
          const page = await ctx.newPage(), bad = []
          page.on('console', (m) => m.type() === 'error' && !/^Failed to load resource/.test(m.text()) && !ignore(m.text()) && bad.push(`console: ${m.text().slice(0, 160)}`))
          page.on('pageerror', (e) => !ignore(e.message) && bad.push(`error: ${e.message.split('\n')[0].slice(0, 160)}`))
          page.on('response', (r) => r.status() >= 400 && bad.push(`missing: ${new URL(r.url()).pathname} (${r.status()})`))
          page.on('requestfailed', (r) => !/ERR_ABORTED/.test(r.failure()?.errorText ?? '') && bad.push(`failed: ${r.url().slice(0, 120)} (${r.failure()?.errorText})`))
          if (lc.offline) page.on('request', (r) => !r.url().startsWith(url) && !/^(data|blob):/.test(r.url()) && bad.push(`outside: ${r.url().slice(0, 120)}`))
          // a video or a long request keeps the network busy: at most 5 s of waiting for it to go quiet
          const r = await page.goto(`${url}${j.path}`, { waitUntil: 'load', timeout: 60000 }).catch((e) => (bad.push(`load: ${e.message.split('\n')[0]}`), null))
          await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {})
          if (r && r.status() >= 400) bad.push(`missing: ${j.path} (${r.status()})`)
          if (j.slide) await page.waitForSelector(`.slidev-page-${j.slide}`, { timeout: 8000 }).catch(() => bad.push('the slide did not show'))
          await page.evaluate(() => document.fonts?.ready).catch(() => {}); await page.waitForTimeout(lc.wait ?? 400)
          const m = await page.evaluate(measure, { deck: !!j.slide, tolerance: 6 }).catch((e) => ({ wide: 0, outside: [], contrast: [], images: [], cut: [], error: e.message }))
          if (lc.figures !== false) Object.assign(m, await page.evaluate(figures, { deck: !!j.slide, minText: lc.figureText }).catch(() => ({})))
          const file = `${slug(`${j.name}`)}@${j.view}-${j.mode}.png`
          const height = j.slide ? j.viewport.height : await page.evaluate(() => document.documentElement.scrollHeight), width = j.slide ? j.viewport.width : await page.evaluate(() => document.documentElement.scrollWidth)
          const shot = j.slide ? {} : { fullPage: true, clip: { x: 0, y: 0, width, height: Math.min(height, MAX_HEIGHT) } }
          await page.screenshot({ path: join(now, file), ...shot, animations: 'disabled', timeout: 60000 }).catch((e) => bad.push(`picture: ${e.message.split('\n')[0]}`))
          // a finding below what the picture holds: a picture of the screen at it
          const first = m.cut?.[0] ?? m.small?.[0] ?? m.ground?.[0] ?? m.contrast?.[0]
          if (first && first.y > MAX_HEIGHT - j.viewport.height) {
            const top = Math.max(0, first.y - Math.round(j.viewport.height / 3))
            await page.screenshot({ path: join(now, file.replace(/\.png$/, '.at.png')), fullPage: true, clip: { x: 0, y: top, width, height: Math.min(j.viewport.height, height - top) }, animations: 'disabled', timeout: 60000 }).catch(() => {})
            m.at = top
          }
          await ctx.close()
          shots.push({ ...j, file, m, bad: [...new Set(bad)] })
        }
        const queue = [...jobs], workers = Array.from({ length: Math.min(opt.workers ?? 4, queue.length) }, async () => { while (queue.length) await one(queue.shift()) })
        await Promise.all(workers)
        // compare and look for blank bands, in a page at the same server
        const cmp = await browser.newPage(); await cmp.goto(`${url}/__look/`).catch(() => {})
        for (const s of shots.filter((x) => !x.p)) {
          const old = existsSync(join(accepted, s.file)) ? `/__look/accepted/${s.file}?${Date.now()}` : null
          s.p = existsSync(join(now, s.file)) ? await cmp.evaluate(pictures, { now: `/__look/now/${s.file}`, old, blankMin: Math.round(s.viewport.height * (s.slide ? 0.9 : 0.6)) }) : { error: 'no picture' }
          s.isNew = !old
        }
        if (opt.accept) {
          mkdirSync(accepted, { recursive: true })
          for (const s of shots.filter((x) => !x.done)) if (existsSync(join(now, s.file))) cpSync(join(now, s.file), join(accepted, s.file))
        }
        // the faults of each picture, in words
        for (const s of shots.filter((x) => !x.done)) {
          s.done = true
          const why = [...s.bad]
          if (s.m.wide > 1) why.push(`${s.m.wide} px wider than the screen`)
          if (s.m.outside.length) why.push(`text outside the slide: "${s.m.outside[0]}"${s.m.outside.length > 1 ? ` and ${s.m.outside.length - 1} more` : ''}`)
          if (s.m.cut?.length) why.push(`${s.m.cut.length} ${s.m.cut.length === 1 ? 'box' : 'boxes'} cut at the edge, scrolling inside (${s.m.cut[0].by} px: "${s.m.cut[0].text}")`)
          if (s.m.small?.length) why.push(`figure text ${s.m.small[0].px} px, below ${s.m.min}${lc.figureText ? '' : ' (2/3 of the text)'}: ${s.m.small[0].text} (${s.m.small[0].n} of ${s.m.small[0].of} labels)${s.m.small.length > 1 ? ` and ${s.m.small.length - 1} more ${s.m.small.length === 2 ? 'figure' : 'figures'}` : ''}`)
          if (s.m.ground?.length) why.push(`figure on a background of its own, ${s.m.ground[0].own} on the page's ${s.m.ground[0].page}: ${s.m.ground[0].text}${s.m.ground.length > 1 ? ` and ${s.m.ground.length - 1} more` : ''}`)
          if (s.m.menu) why.push(`side menu cuts a line at its lower edge: "${s.m.menu.text}"`)
          if (s.m.images.length) why.push(`picture not loaded: ${s.m.images.slice(0, 2).join(', ')}`)
          if (s.m.contrast.length) why.push(`low contrast ${s.m.contrast[0].ratio}:1 "${s.m.contrast[0].text}"${s.m.contrast.length > 1 ? ` and ${s.m.contrast.length - 1} more` : ''}`)
          if (s.p?.blank) why.push(`blank band ${s.p.blank.length} px at y ${s.p.blank.from}`)
          if (s.slide && s.p?.ink !== undefined && s.p.ink < 0.001) why.push('the slide is empty')
          if (s.p?.error) why.push(s.p.error)
          s.why = why
          s.changed = s.p?.changed && !opt.accept ? s.p.changed : null
        }
      } finally { server.close() }
    }
    // the list and the sheet
    const lines = [], show = shots.filter((s) => s.why.length || s.changed)
    const group = new Map()
    for (const s of show) {
      const text = [s.changed && `changed ${(s.changed.share * 100).toFixed(s.changed.share < 0.01 ? 2 : 0)}%${s.changed.size ? ` (${s.changed.size})` : ''} at y ${s.changed.top}–${s.changed.bottom}`, ...s.why].filter(Boolean).join('; ')
      const key = `${s.name}: ${text}`; group.set(key, [...(group.get(key) ?? []), `${s.view}-${s.mode}`])
    }
    for (const [k, v] of group) { const [name, ...rest] = k.split(': '); lines.push(`${name} ${v.join(',')}: ${rest.join(': ')}`) }
    let sheetFile = null
    if (show.length && opt.sheet !== false) {
      const groups = [...new Map(show.map((s) => [`${s.name}|${s.changed ? 'c' : ''}${s.why.map((w) => w.replace(/\d+/g, '')).join()}`, s])).values()]
      const tiles = groups.slice(0, MAX_TILES).map((s) => {
        const views = show.filter((x) => x.name === s.name && x.why.length === s.why.length && !!x.changed === !!s.changed).map((x) => `${x.view}-${x.mode}`).join(',')
        const f = s.m.cut?.[0] ?? s.m.small?.[0] ?? s.m.ground?.[0] ?? s.m.menu ?? s.m.contrast?.[0], x = f && !s.changed ? Math.max(0, f.x - 60) : 0, w = f && !s.changed ? 760 : 0
        if (s.m.at !== undefined && !s.changed) return { src: `/__look/now/${s.file.replace(/\.png$/, '.at.png')}`, top: 0, left: x, width: w, height: s.viewport.height, mark: null, caption: `${s.name} · ${views} · ${s.why[0]}`.slice(0, 110) }
        const h = s.viewport.height, y = s.changed ? Math.max(0, s.changed.top - 40) : s.m.cut?.[0] ? Math.max(0, s.m.cut[0].y - h / 3) : f && f !== s.m.contrast?.[0] ? Math.max(0, f.y - h / 3) : s.p?.blank ? Math.max(0, s.p.blank.from - h / 4) : s.m.contrast[0] ? Math.max(0, s.m.contrast[0].y - h / 3) : 0
        return { src: `/__look/now/${s.file}`, top: Math.round(y), height: Math.round(Math.min(h * 1.2, s.changed ? Math.max(h / 2, s.changed.bottom - y + 40) : h)), mark: s.changed ? [s.changed.top, Math.min(s.changed.bottom, y + h * 1.2)] : s.p?.blank ? [s.p.blank.from, s.p.blank.from + s.p.blank.length] : null, left: x, width: w, caption: `${s.name} · ${views} · ${s.changed ? 'changed' : s.why[0]}`.slice(0, 110) }
      })
      const { server, url } = await serve(home, { pictures: home })
      try {
        const page = await browser.newPage({ viewport: { width: 3 * 420 + 40, height: 600 }, deviceScaleFactor: 1 }); await page.goto(`${url}/__look/`).catch(() => {})
        const height = await page.evaluate(sheet, { tiles, width: 420 }); await page.setViewportSize({ width: 3 * 420 + 40, height: Math.min(height, 12000) })
        sheetFile = opt.sheet ?? join(home, 'sheet.png'); await page.screenshot({ path: sheetFile, fullPage: true })
      } finally { server.close() }
    }
    const counts = { pictures: shots.length, changed: shots.filter((s) => s.changed).length, suspect: shots.filter((s) => s.why.length).length, new: shots.filter((s) => s.isNew).length }
    return { lines, sheet: sheetFile, counts, more: Math.max(0, new Set(show.map((s) => s.name + s.why.length + !!s.changed)).size - MAX_TILES), shots, home }
  } finally { await browser.close() }
}
