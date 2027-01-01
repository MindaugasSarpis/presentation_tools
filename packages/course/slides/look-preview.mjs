#!/usr/bin/env node
/**
 * look-preview.mjs — `course look preview`: a few slides in one or more looks, side by side.
 *
 *   --look a,b        the looks (default: the course's, then every look in <content>/looks/)
 *   --slides <list>   kinds and slides: cover, section, text, demo, figure, code, diagram, table, formula, landing (the list
 *                     page), or 07:22 (default cover,section,text,demo,figure,landing). Of a kind, the first slide of that
 *                     kind is taken, from as few decks as will do
 *   --out <dir>       default .qa-look
 *   --no-build        shoot what an earlier run built
 *
 * Only the decks needed are built, once per look and side by side; $PRESENTATION_LOOK gives each build its look, and no file of
 * the course changes. Writes <out>/<look>.png (one sheet a look), <out>/compare.png (a row a slide, a column a look) and the
 * single pictures in <out>/shots/<look>/. On each sheet and in the output: the contrast of the accent and of the text on the
 * ground, and series colours too close to each other. A heavy render: run it as one job (render-slot).
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { deckOf, deckSlides, isDemo, parseAt } from './changed-slides.mjs';
import { courseLook, LOOK_DIRS, style } from './look.mjs';
import { builtManifest, CONTENT, LOOK, MANIFEST, ROOT, script } from './root.mjs';

const argv = process.argv.slice(2);
const value = (name, d) => { const i = argv.indexOf(name); if (i < 0) return d; const v = argv[i + 1]; if (!v || v.startsWith('--')) fail(`${name} has no value`); return v; };
function fail(m) { console.error(m); process.exit(2); }
for (const a of argv) if (a.startsWith('--') && !['--look', '--slides', '--out', '--no-build'].includes(a)) fail(`unknown option ${a}`);
if (!style) fail('the looks are presentation-style\'s: add it to the course\'s package.json');
const t0 = Date.now(), secs = (t) => `${((Date.now() - t) / 1000).toFixed(0)} s`;
const OUT = resolve(ROOT, value('--out', '.qa-look'));

// ---- the looks ----
const own = Object.entries(style.lookFiles(LOOK_DIRS)).filter(([, f]) => LOOK_DIRS.some((d) => f.startsWith(d))).map(([n]) => n);
const names = value('--look') ? value('--look').split(',') : [...new Set([LOOK, ...own].filter(Boolean))];
if (!names.length) fail('no look: give --look a,b, or `look:` under `slides:` in course.yml');
const looks = names.map((name) => { try { const look = courseLook(name); return { name, look, ...style.report(look) }; } catch (e) { return fail(e.message); } });

// ---- the slides ----
const plain = (s) => s.layout === 'default' && !isDemo(s);
const KINDS = {
  cover: (s) => s.n === 1,
  section: (s) => s.layout === 'section',
  text: (s) => plain(s) && !/<[A-Z]|<img|!\[|```|^\||\$\$/m.test(s.content) && s.content.replace(/<!--[\s\S]*?-->/g, '').split('\n').filter((l) => l.trim()).length >= 4,
  demo: isDemo,
  figure: (s) => plain(s) && /(src="|\]\()\/figures\/[^"')]+\.svg/.test(s.content),
  code: (s) => plain(s) && /^```(python|bash|sh|ts|js|yaml)/m.test(s.content),
  diagram: (s) => plain(s) && /^```mermaid/m.test(s.content),
  table: (s) => plain(s) && /^\|[\s:|-]+\|\s*$/m.test(s.content),
  formula: (s) => plain(s) && /\$\$/.test(s.content),
};
const { decks } = builtManifest(await readFile(MANIFEST, 'utf8'));
const newest = [...decks].filter((d) => !d.gallery).sort((a, b) => Number(b.edition ?? 0) - Number(a.edition ?? 0) || Number(!!a.head) - Number(!!b.head));
const all = new Map(newest.map((d) => [d.slug, deckSlides(d, CONTENT)]));
const wanted = value('--slides', 'cover,section,text,demo,figure,landing').split(',').filter(Boolean);
const shots = [];   // { label, slug, n } or { label, landing: true }
const kinds = wanted.filter((w) => KINDS[w]);
// the deck with the most of the kinds first, then the decks for the rest: of the newest edition first, and a deck with a head
// file last (a deck with settings, and often a palette, of its own)
const taken = new Map();
for (let left = [...kinds]; left.length;) {
  const best = newest.map((d) => ({ d, has: left.filter((k) => all.get(d.slug).some(KINDS[k])) })).reduce((a, b) => (b.has.length > a.has.length ? b : a));
  if (!best.has.length) fail(`no slide of the kind ${left.join(', ')} in the decks`);
  for (const k of best.has) taken.set(k, { slug: best.d.slug, n: all.get(best.d.slug).find(KINDS[k]).n });
  left = left.filter((k) => !best.has.includes(k));
}
for (const w of wanted) {
  if (w === 'landing') shots.push({ label: 'list page', landing: true });
  else if (KINDS[w]) { const s = taken.get(w); shots.push({ label: `${w}: ${s.slug.slice(0, 2)}:${s.n}`, ...s }); }
  else {
    try {
      for (const [name, numbers] of parseAt(w)) {
        if (name === '*' || !numbers) fail(`--slides: "${w}" is neither a kind (${Object.keys(KINDS).join(', ')}, landing) nor a slide (07:22)`);
        const d = deckOf(name, decks), list = deckSlides(d, CONTENT);
        for (const n of numbers) { if (!list[n - 1]) fail(`${d.slug} has ${list.length} slides`); shots.push({ label: `${d.slug.slice(0, 2)}:${n}`, slug: d.slug, n }); }
      }
    } catch (e) { fail(e.message); }
  }
}
const slugs = [...new Set(shots.filter((s) => s.slug).map((s) => s.slug))];
console.log(`▶ ${looks.length} look(s): ${names.join(', ')}; ${shots.length} slide(s): ${shots.map((s) => s.label).join(', ')}`);

const sh = (args, look) => new Promise((done) => {
  const p = spawn(process.execPath, [script(args[0]), ...args.slice(1)], { cwd: ROOT, env: { ...process.env, ...(look ? { PRESENTATION_LOOK: look } : {}) }, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { out += d; });
  p.on('error', (e) => done({ code: 2, out: String(e) }));
  p.on('close', (code) => done({ code: code ?? 2, out }));
});
async function pool(n, list) { const q = [...list]; await Promise.all(Array.from({ length: Math.min(n, q.length) }, async () => { for (let f = q.shift(); f; f = q.shift()) await f(); })); }
const dist = (name) => join(OUT, 'dist', name);
let bad = 0;

// ---- build ----
if (!argv.includes('--no-build')) {
  const t = Date.now();
  const e = await sh(['gen-entries.mjs']);
  if (e.code) fail(e.out);
  await pool(4, looks.flatMap(({ name }) => slugs.map((slug) => async () => {
    const r = await sh(['build-all.mjs', '--no-entries', '--flat-base', '--jobs', '1', '--out', join(dist(name), slug), '--only', slug], name);
    if (r.code) { console.error(r.out); fail(`${slug} does not build in the look ${name}`); }
  })));
  // the list page's bundle is written into the course's landing/ first: one look after the other
  if (shots.some((s) => s.landing)) for (const { name } of looks) { const r = await sh(['build-landing.mjs', '--out', join(dist(name), 'landing'), ...(newest[0]?.edition ? ['--edition', String(newest[0].edition)] : [])], name); if (r.code) { console.error(r.out); fail('the list page does not build'); } }
  console.log(`  built in ${secs(t)}`);
}

// ---- shoot ----
const t1 = Date.now();
const file = (name, s) => join(OUT, 'shots', name, s.landing ? 'landing.png' : `${s.slug}-${String(s.n).padStart(3, '0')}.png`);
for (const { name } of looks) await rm(join(OUT, 'shots', name), { recursive: true, force: true });
await pool(3, looks.flatMap(({ name }) => slugs.map((slug) => async () => {
  const dir = join(OUT, 'shots', name, slug), mine = shots.filter((s) => s.slug === slug);
  const built = join(dist(name), slug, slug);
  if (!existsSync(built)) fail(`${slug} is not built in the look ${name} (run without --no-build)`);
  const r = await sh(['check-slides.mjs', built, '--workers', String(Math.min(3, mine.length)), '--only', [...new Set(mine.map((s) => s.n))].join(','), '--shots', dir]);
  for (const l of r.out.split('\n')) if (/^\s*(✗|⚠)/.test(l)) console.log(`  ${name}, ${slug}:${l}`);
  if (r.code) bad++;
  for (const s of mine) if (existsSync(join(dir, `slide-${String(s.n).padStart(3, '0')}.png`))) await rename(join(dir, `slide-${String(s.n).padStart(3, '0')}.png`), file(name, s));
  await rm(dir, { recursive: true, force: true });
})));
const { chromium } = await import('playwright-chromium');
const browser = await chromium.launch();
if (shots.some((s) => s.landing)) {
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };
  for (const { name } of looks) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.route('http://look.preview/**', async (route) => {
      const p = decodeURIComponent(new URL(route.request().url()).pathname), f = join(dist(name), 'landing', p === '/' ? 'index.html' : p);
      try { await route.fulfill({ body: await readFile(f), contentType: TYPES[extname(f)] ?? 'application/octet-stream' }); } catch { await route.fulfill({ status: 404, body: '' }); }
    });
    await page.goto('http://look.preview/', { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(2500);  // the scene fades in
    await mkdir(join(OUT, 'shots', name), { recursive: true });
    await page.screenshot({ path: file(name, { landing: true }) });
    await page.close();
  }
}
console.log(`  shot in ${secs(t1)}`);

// ---- the sheets ----
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ratio = (r) => `${r.ratio.toFixed(1)} : 1${r.ratio < 4.5 ? ' (low: text needs 4.5)' : ''}`;
const head = ({ name, look, rows, near }) => `<header><i style="background:${look.slides.bg}"><b style="background:${look.slides.accent}"></b></i><div><h2>${esc(name)}</h2>
  <p>accent ${look.slides.accent} on ${look.slides.bg}: <strong>${ratio(rows[0])}</strong>; text ${ratio(rows.find((r) => r.what === 'text'))}</p>
  ${near.map((n) => `<p class="warn">${esc(n.a)} and ${esc(n.b)} are ${n.distance.toFixed(1)} apart (least ${n.floor})</p>`).join('')}</div></header>`;
const cell = (name, s) => `<figure><img src="${existsSync(file(name, s)) ? pathToFileURL(file(name, s)) : ''}" alt="no picture"><figcaption>${esc(s.label)}</figcaption></figure>`;
const sheet = (cols, body) => `<!doctype html><meta charset="utf-8"><style>
  body { margin: 0; padding: 20px; background: #1c1c1e; color: #eee; font: 15px/1.4 system-ui, sans-serif; width: max-content }
  main { display: grid; grid-template-columns: repeat(${cols}, 640px); gap: 14px 16px; align-items: start }
  header { display: flex; gap: 12px } header i { width: 52px; height: 52px; display: grid; place-items: center; border: 1px solid #555 } header b { width: 26px; height: 26px }
  h2 { margin: 0; font-size: 19px } p { margin: 0; color: #bbb } strong { color: #fff } .warn { color: #f0b429 }
  figure { margin: 0 } img { width: 640px; height: 360px; display: block; background: #333 } figcaption { color: #aaa; padding-top: 3px }</style><main>${body}</main>`;
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
async function write(name, html) {
  const f = join(OUT, `${name}.html`);
  await writeFile(f, html);
  await page.goto(String(pathToFileURL(f)), { waitUntil: 'load' });
  await page.locator('body').screenshot({ path: join(OUT, `${name}.png`) });
  await rm(f);
  return join(OUT, `${name}.png`);
}
const written = [];
for (const l of looks) written.push(await write(l.name, sheet(Math.min(3, shots.length), `<div style="grid-column:1/-1">${head(l)}</div>${shots.map((s) => cell(l.name, s)).join('')}`)));
if (looks.length > 1) written.push(await write('compare', sheet(looks.length, looks.map(head).join('') + shots.map((s) => looks.map((l) => cell(l.name, s)).join('')).join(''))));
await browser.close();

for (const { name, look, rows, near } of looks) {
  console.log(`${name}: accent ${look.slides.accent} on ${look.slides.bg} ${ratio(rows[0])}; in the workbook ${ratio(rows.find((r) => r.what === 'accent in the workbook'))}`);
  for (const n of near) console.log(`  CLOSE: ${n.a} ${n.colours[0]} and ${n.b} ${n.colours[1]} are ${n.distance.toFixed(1)} apart, the least is ${n.floor}`);
}
console.log(`${written.join('\n')}\n${bad ? `⚠ ${bad} deck(s) with a fault on these slides (above); ` : ''}done in ${secs(t0)}`);
