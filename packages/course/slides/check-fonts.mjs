#!/usr/bin/env node
/**
 * check-fonts.mjs: the 2027 decks draw their text with the course's own font
 * files, on every computer.
 *
 * On 31 Dec 2026 every 2027 slide was drawn in the computer's own sans-serif:
 * two `@font-face` rules for the extra signs had `font-weight: 400 700`, the
 * rules of the letters a single weight each, and Chromium then matched only
 * the two sign files for the whole family. Nothing failed: the build passes,
 * `document.fonts.check()` answers true, and the overflow gate measures
 * whatever font is drawn. So this check asks Chromium which font file drew
 * each piece of text (CSS.getPlatformFontsForNode).
 *
 * For each deck marked `"style": 2027` in decks.json (or --only a,b), built in
 * .qa-dist/<slug>:
 *   1. Declarations: within one family no rule gives a weight range while
 *      another gives a single weight.
 *   2. A test line in each declared weight and style of Lecture Sans and
 *      Lecture Mono: every sign of it comes from a file of the course, its
 *      letters and digits from the family itself, the minus sign too.
 *   3. The text of a sample of slides (the first, and --slides more spread
 *      over the deck): where a rule names Lecture Sans or Lecture Mono first,
 *      no letter, digit or punctuation mark of U+0020–U+017F is drawn by a
 *      font of the computer. (An emoji or a rare sign may be.)
 *
 *   node scripts/check-fonts.mjs [--only slug,slug] [--dist .qa-dist] [--slides 8]
 *     --at 07:20-25,03:4   these slides in place of the sample
 *   exit 0 = every deck draws with its own files; 1 = a failure; 2 = nothing built
 */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { chromium } from 'playwright-chromium';
import { ROOT, CONTENT, builtManifest } from './root.mjs';
import { atOf } from './changed-slides.mjs';
import { fontsSettled, readMarked, textFonts, FONTS_FRESH_MS, FONTS_MS } from './fonts-wait.mjs';

// The faces of the look course-2027: presentation-style's (slidev/looks/course-2027/), resolved from the course;
// a course that still has its own theme folder (before the move to the package) is read there.
const OWN = join(CONTENT, 'theme', 'styles');
const STYLES = existsSync(join(OWN, 'fonts-2027-faces.css')) ? OWN
  : dirname(createRequire(join(ROOT, 'package.json')).resolve('presentation-style/slidev/looks/course-2027/fonts-2027-faces.css'));
const argv = process.argv.slice(2);
const opt = (name, def) => { const i = argv.indexOf(name); return i > -1 ? argv[i + 1] : def; };
const only = argv.includes('--only') ? opt('--only').split(',') : null;
const DIST = join(ROOT, opt('--dist', '.qa-dist'));
const SLIDES = Number(opt('--slides', 8));
const AT = opt('--at');
const FAMILIES = ['Lecture Sans', 'Lecture Mono'];

const manifest = builtManifest(readFileSync(join(CONTENT, 'decks.json'), 'utf8'));
const at = atOf(AT, manifest.decks);
const decks = manifest.decks.filter((d) => d.style === 2027 && (!only || only.includes(d.slug)) && at(d.slug) !== undefined);
if (!decks.length) { console.log('▶ fonts: no 2027 deck in this run'); process.exit(0); }

// 1) The declarations.
const faces = [];
for (const file of ['fonts-2027-signs.css', 'fonts-2027-faces.css']) {
  const css = readFileSync(join(STYLES, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of css.matchAll(/@font-face\s*\{([^}]*)\}/g)) {
    const get = (p) => (m[1].match(new RegExp(`${p}\\s*:\\s*([^;]+);`)) || [])[1]?.trim();
    faces.push({ file, family: get('font-family')?.replace(/['"]/g, ''), weight: get('font-weight'), style: get('font-style') || 'normal', src: get('src') });
  }
}
let failures = 0;
let shown = 0; // lines printed for the deck in hand: the first few say what is wrong, the count says how much
const SHOW = 8;
const fail = (msg) => { failures++; if (++shown <= SHOW) console.error(`  ✗ ${msg}`); };
console.log(`\n▶ fonts check (${decks.length} deck(s), ${faces.length} @font-face rules) …`);
for (const family of FAMILIES) {
  const own = faces.filter((f) => f.family === family);
  if (!own.length) { fail(`no @font-face rule for ${family}`); continue; }
  const ranged = own.filter((f) => /\s/.test(f.weight));
  const single = own.filter((f) => !/\s/.test(f.weight));
  if (ranged.length && single.length) {
    for (const f of ranged) fail(`${f.file}: ${family} has a rule with the weight range "${f.weight}" beside rules of a single weight: Chromium then draws the letters in the computer's own font. Write one rule per weight.`);
  }
}
// One test line per weight and style a rule of the family's own files declares.
const probes = [];
for (const f of faces.filter((x) => x.file === 'fonts-2027-faces.css' && FAMILIES.includes(x.family))) {
  if (/\s/.test(f.weight)) continue;
  if (!probes.some((p) => p.family === f.family && p.weight === f.weight && p.style === f.style)) probes.push({ family: f.family, weight: f.weight, style: f.style });
}

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.ico': 'image/x-icon' };
function serve(dir) {
  const server = createServer(async (req, res) => {
    try {
      const url = decodeURIComponent(req.url.split('?')[0]);
      let fp = normalize(join(dir, url));
      if (!fp.startsWith(normalize(dir))) { res.statusCode = 403; return res.end(); }
      let s = await stat(fp).catch(() => null);
      if (s && s.isDirectory()) { fp = join(fp, 'index.html'); s = await stat(fp).catch(() => null); }
      if (!s) fp = join(dir, 'index.html');
      res.setHeader('Content-Type', MIME[extname(fp)] || 'application/octet-stream');
      res.end(await readFile(fp));
    } catch (e) { res.statusCode = 500; res.end(String(e)); }
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server)));
}

const LETTERS = 'Hamburgefonstiv 0123456789';
const browser = await chromium.launch();
let built = 0;
for (const d of decks) {
  const dir = join(DIST, d.slug);
  if (!existsSync(join(dir, 'index.html'))) { console.error(`  – ${d.slug}: not built in ${DIST} (build it first: node scripts/build-all.mjs --flat-base --out .qa-dist --only ${d.slug})`); continue; }
  built++;
  const before = failures;
  shown = 0;
  const server = await serve(dir);
  const base = `http://127.0.0.1:${server.address().port}`;
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.route('**/*', (route) => (route.request().resourceType() === 'media' || /\.(mp4|webm|mov)(\?|$)/i.test(route.request().url()) ? route.abort() : route.continue()));
  await page.goto(`${base}/1`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.slidev-layout', { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(800);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('DOM.enable'); await cdp.send('CSS.enable');
  const fontsOf = async (selector) => {
    const { root } = await cdp.send('DOM.getDocument', { depth: 0 });
    const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector });
    const out = [];
    for (const nodeId of nodeIds) out.push((await cdp.send('CSS.getPlatformFontsForNode', { nodeId })).fonts);
    return out;
  };

  // 2) The test lines.
  await page.evaluate(async ({ probes, LETTERS }) => {
    const box = document.createElement('div');
    box.id = 'font-probe';
    box.style.cssText = 'position:fixed;left:0;top:0;font-size:16px;white-space:nowrap;opacity:0.01;pointer-events:none;z-index:99999';
    for (const p of probes) {
      for (const [kind, text] of [['letters', LETTERS], ['minus', '\u2212'], ['signs', '\u21D2\u221D\u2208x\u1D62']]) {
        if (kind === 'signs' && p.family !== 'Lecture Sans') continue;
        const s = document.createElement('span');
        s.dataset.probe = `${p.family}|${p.weight}|${p.style}|${kind}`;
        s.style.cssText = `display:block;font-family:'${p.family}';font-weight:${p.weight};font-style:${p.style}`;
        s.textContent = text;
        box.appendChild(s);
      }
    }
    document.body.appendChild(box);
    await Promise.all(probes.map((p) => document.fonts.load(`${p.style} ${p.weight} 16px '${p.family}'`, LETTERS + '\u2212\u21D2\u221D\u2208\u1D62').catch(() => {})));
    await document.fonts.ready;
  }, { probes, LETTERS });
  await page.waitForTimeout(400);
  const labels = await page.evaluate(() => [...document.querySelectorAll('#font-probe span')].map((s) => s.dataset.probe));
  const drawn = await fontsOf('#font-probe span');
  labels.forEach((label, i) => {
    const [family, weight, style, kind] = label.split('|');
    const fonts = drawn[i] || [];
    const system = fonts.filter((f) => !f.isCustomFont);
    const what = `${family} ${weight}${style === 'italic' ? ' italic' : ''}`;
    if (system.length) fail(`${d.slug}: ${what}, the ${kind} of the test line are drawn by the computer's font ${system.map((f) => f.familyName).join(', ')}`);
    else if (kind !== 'signs' && !fonts.some((f) => f.familyName === family)) fail(`${d.slug}: ${what}, the ${kind} of the test line are not drawn by ${family} (${fonts.map((f) => f.familyName).join(', ') || 'nothing drawn'})`);
  });
  await page.evaluate(() => document.getElementById('font-probe')?.remove());

  // 3) The text of a sample of slides.
  const total = await page.evaluate(() => {
    for (const el of document.querySelectorAll('*')) {
      if (el.children.length) continue;
      const m = (el.textContent || '').trim().match(/^(\d+)\s*\/\s*(\d+)$/);
      if (m) return Number(m[2]);
    }
    const bm = document.body.innerText.match(/\b\d+\s*\/\s*(\d+)\b/);
    return bm ? Number(bm[1]) : (window.__slidev__?.nav?.total ?? 1);
  });
  if (total < 2) fail(`${d.slug}: could not read the number of slides, so only slide 1 was looked at`);
  const outside = at(d.slug)?.filter((n) => n > total) ?? [];
  if (outside.length) fail(`${d.slug} has ${total} slides: no slide ${outside.join(', ')}`);
  const sample = at(d.slug) ?? (AT ? Array.from({ length: total }, (_, i) => i + 1) : null) ?? [...new Set([1, ...Array.from({ length: SLIDES }, (_, i) => Math.max(1, Math.round(((i + 1) * total) / (SLIDES + 1))))])];
  const hashNav = await page.evaluate(() => location.hash.startsWith('#/'));
  let texts = 0;
  for (const n of sample) {
    await page.evaluate(({ n, hashNav }) => {
      if (hashNav) location.hash = '#/' + n;
      else { history.pushState({}, '', '/' + n); window.dispatchEvent(new PopStateEvent('popstate')); }
    }, { n, hashNav });
    const there = await page.waitForSelector(`.slidev-page[data-slidev-no="${n}"] .slidev-layout`, { timeout: 8000 }).then(() => true).catch(() => false);
    if (!there) { fail(`${d.slug} slide ${n} did not load`); continue; }
    await page.waitForTimeout(500);
    await page.evaluate(fontsSettled, { slide: n, cap: n === sample[0] ? FONTS_FRESH_MS : FONTS_MS });
    // Mark each element whose own text is set in one of the two families.
    const mark = () => page.evaluate(({ n, FAMILIES }) => {
      const pg = document.querySelector(`.slidev-page[data-slidev-no="${n}"] .slidev-layout`);
      if (!pg) return [];
      document.querySelectorAll('[data-font-check]').forEach((e) => e.removeAttribute('data-font-check'));
      const out = [];
      for (const el of pg.querySelectorAll('*')) {
        const parts = [...el.childNodes].filter((c) => c.nodeType === 3), own = parts.map((c) => c.textContent).join('');
        if (!/[A-Za-z0-9]/.test(own)) continue;
        const cs = getComputedStyle(el);
        const first = cs.fontFamily.split(',')[0].trim().replace(/['"]/g, '');
        if (!FAMILIES.includes(first) || cs.display === 'none' || cs.visibility === 'hidden' || !el.getClientRects().length) continue;
        el.setAttribute('data-font-check', String(out.length));
        // signs outside U+0020–U+017F may come from a font of the computer (an emoji, a rare sign)
        out.push({ tag: el.tagName.toLowerCase(), text: own.trim().slice(0, 40), parts: parts.filter((c) => /[^ \t\r\n]/.test(c.textContent)).length, other: [...own].filter((ch) => ch.codePointAt(0) > 0x17f).length });
        if (out.length >= 40) break;
      }
      return out;
    }, { n, FAMILIES });
    // A slide that draws itself again between the two steps (a demo, a running clip) loses the marked elements: once more.
    const { marked, read: fonts } = await readMarked({ mark, pause: () => page.waitForTimeout(300),
      read: async (marked) => {
        // the element's own pieces of text: what stands in an element inside it has a face of its own
        const all = await textFonts(cdp), out = [];
        if (all.length !== marked.reduce((sum, m) => sum + m.parts, 0)) return null;   // drawn again in between
        for (const m of marked) out.push(all.splice(0, m.parts).flat());
        return out;
      } });
    if (!fonts) { fail(`${d.slug} slide ${n}: its text is drawn again each time it is read, so its fonts are not known`); continue; }
    marked.forEach((m, i) => {
      texts++;
      const system = (fonts[i] || []).filter((f) => !f.isCustomFont);
      const glyphs = system.reduce((a, f) => a + f.glyphCount, 0);
      if (glyphs > m.other) fail(`${d.slug} slide ${n}: <${m.tag}> "${m.text}" is drawn by the computer's font ${system.map((f) => f.familyName).join(', ')} (${glyphs} signs)`);
    });
  }
  await page.close();
  server.close();
  if (shown > SHOW) console.error(`    … and ${shown - SHOW} more in ${d.slug}`);
  if (failures === before) console.log(`  ✓ ${d.slug}: ${labels.length} test lines, ${texts} texts on ${sample.length} slides`);
}
await browser.close();
if (!built) { console.error('❌ fonts: no 2027 deck is built'); process.exit(2); }
if (failures) { console.error(`❌ fonts: ${failures} failure(s)`); process.exit(1); }
console.log('✅ fonts: the 2027 decks draw their text with the course\'s own files');
