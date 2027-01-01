#!/usr/bin/env node
/**
 * gen-landing.mjs — emit the course-home landing page (<out>/index.html +
 * <out>/404.html) from decks.json. References the landing enhancement bundle
 * at `./assets/landing.css` + `./assets/landing.js` (built by
 * build-landing.mjs / build:landing:assets) — it does not build that bundle
 * itself. Decks are grouped by block; each links to its own deck at
 * `<prefix>/<slug>/`. Decks with `draft: true`
 * render in place as a greyed, unlinked "coming soon" row (staged release
 * during the semester: flip the flag on delivery day and redeploy).
 *
 * `opts.all` (build-all.mjs --all <dir>): the same page with every deck
 * linked, drafts included: a released deck links to its course address
 * `<prefix>/<slug>/`, a draft to its copy `<prefix>/<dir>/<slug>/`; written to
 * <out>/<dir>/index.html with the landing assets of <out>/assets (no 404.html).
 * Lecturer, 8 Dec 2026: "Want a separate url (page) with all of the slides
 * released. This should always be updated in sync with the live course one."
 * "I mean all 16 weeks": decks marked `allOnly: true` in decks.json (the
 * lectures not taught in 2026) are listed here and left off the course page.
 * Every deck there is listed alike, with no draft tag (lecturer, 14 Dec 2026:
 * all lectures available), and the tab title starts "All lectures · ".
 *
 * Exported as genLanding() for build-landing.mjs; also runnable standalone
 * (assumes ./assets/* already exist next to the output):
 *   node scripts/gen-landing.mjs [--out dist] [--base <prefix>]
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT, MANIFEST, CONFIG, LOOK } from './root.mjs';
import { courseLook, style } from './look.mjs';

// The colours of the page: the course's look; without one the look course-2027, which the plain page was drawn for; without
// presentation-style black and white. `ground` and `text` are the first paint, before the stylesheet arrives.
const look = courseLook(LOOK ? undefined : 'course-2027');
const PAGE = look
  ? { ground: look.slides.bg, text: look.slides.fg, accent: look.slides.accent, vars: style.pageVars(look).join(' ') }
  : { ground: '#000000', text: '#ffffff', accent: '#ffffff', vars: '--bg: #000; --fg: #fff; --fg-2: #ccc; --dim: #999; --hair: #333; --hair-strong: #555; --accent: #fff; --backdrop: var(--bg);' };
// The look's values. They replace those of the page's own stylesheet; in a course that names no look, its stylesheet wins.
const lookStyle = `<style>/* the look${look?.name ? ` ${look.name}` : ''} */ :root { ${PAGE.vars} }</style>\n`;
// A folder of old copies of the decks (`slides.reportDir` in course.yml): a 404 there sends on to the deck.
const REVIEW_DIR = CONFIG.slides?.reportDir ?? null;
// The list page's words (course.yml `slides.landingText`), each with {n} decks, {blocks}, {edition}, {previous}.
const TEXT = {
  description: 'Lecture slides: {n} lectures in {blocks} blocks.',
  descriptionEdition: 'Lecture slides, {edition}: {n} lectures.',
  corner: '',
  term: '{edition}',
  editionLine: 'The {edition} edition.',
  previousLine: 'The {previous} edition:',
  ...(CONFIG.slides?.landingText ?? {}),
};
const say = (key, vars) => TEXT[key].replace(/\{(\w+)\}/g, (a, k) => (vars[k] ?? a));

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export async function genLanding(manifest, outDir, prefix = '', opts = {}) {
  const base = prefix.replace(/\/$/, '');
  const all = opts.all || '';          // '' = the course page; else the folder of the all-decks page
  const href = (d) => (all && d.draft ? `${base}/${all}/${d.slug}/` : `${base}/${d.slug}/`);
  const assets = all ? '../assets' : './assets';
  const fullManifest = manifest;
  // `allOnly` decks (decks.json) appear on the all-decks page only, never on the course page
  manifest = { ...manifest, decks: all ? manifest.decks : manifest.decks.filter((d) => !d.allOnly) };
  const byBlock = new Map(Object.keys(manifest.blocks).map((k) => [k, []]));
  for (const d of manifest.decks) (byBlock.get(d.block) || byBlock.set(d.block, []).get(d.block)).push(d);

  // Hero title lines: art-directed via manifest.titleLines when present,
  // else split the course title into ~equal lines.
  let lines = manifest.titleLines;
  if (!Array.isArray(lines) || !lines.length) {
    const words = manifest.course.split(' ');
    const per = Math.ceil(words.length / 3);
    lines = [];
    for (let i = 0; i < words.length; i += per) lines.push(words.slice(i, i + per).join(' '));
  }

  const titleHtml = lines.map((l, i) =>
    `<span class="line-wrap"><span class="line" style="--i:${i}">${esc(l)}</span></span>`).join('\n        ');

  let rowIdx = 0;
  const row = (d) => d.draft && !all ? `
          <li class="reveal" style="--i:${rowIdx++ % 8}">
            <span class="row soon" data-slug="${esc(d.slug)}">
              <span class="num">${esc(d.slug.split('-')[0])}</span>
              <span class="rt">${esc(d.title)}</span>
              <span class="tag">coming soon</span>
            </span>
          </li>` : `
          <li class="reveal" style="--i:${rowIdx++ % 8}">
            <a class="row" href="${href(d)}">
              <span class="num">${esc(d.slug.split('-')[0])}</span>
              <span class="rt">${esc(d.title)}</span>
              <span class="arrow" aria-hidden="true">&#8594;</span>
            </a>
          </li>`;

  const blockSections = [...byBlock.entries()]
    .filter(([, decks]) => decks.length)
    .map(([key, decks]) => {
      rowIdx = 0;
      return `
      <section class="block">
        <h2 class="block-head reveal" style="--i:0">
          <span class="block-key">Block ${esc(key)}</span>
          <span class="block-name">${esc(manifest.blocks[key])}</span>
          ${key === 'E' ? '<span class="tag">drop if short on time</span>' : ''}
        </h2>
        <ol class="rows">${decks.map(row).join('')}
        </ol>
      </section>`;
    }).join('');


  // Social/SEO metadata — emitted only when the canonical site URL is known.
  const descr = say(opts.edition ? 'descriptionEdition' : 'description', { n: manifest.decks.length, blocks: [...byBlock.values()].filter((d) => d.length).length, edition: opts.edition });
  // an edition's page stands in its own folder: <site>/<edition>/
  const siteUrl = manifest.site && manifest.site.url ? manifest.site.url.replace(/\/$/, '') + (opts.edition ? `/${opts.edition}` : '') : '';
  const metaTags = siteUrl ? `
<meta name="description" content="${esc(descr)}">
<meta property="og:title" content="${esc(manifest.course)}">
<meta property="og:description" content="${esc(descr)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${esc(siteUrl)}/">
<meta property="og:image" content="${esc(siteUrl)}/assets/og.png">
<meta name="twitter:card" content="summary_large_image">` : '';

  const html = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${all ? 'All lectures · ' : opts.edition ? `${esc(say('term', { edition: opts.edition }))} · ` : ''}${esc(manifest.course)}</title>${metaTags}
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Ccircle cx='8' cy='8' r='5' fill='${PAGE.accent.replace('#', '%23')}'/%3E%3C/svg%3E">
<style>
  /* Critical: correct first paint before landing.css arrives. */
  :root { color-scheme: dark; }
  html { background: ${PAGE.ground}; color: ${PAGE.text}; }
  body { margin: 0; font-family: 'Space Grotesk', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; }
</style>
${LOOK ? '' : lookStyle}<link rel="stylesheet" href="${assets}/landing.css">${LOOK ? `\n${lookStyle.trimEnd()}` : ''}${all ? '\n<meta name="robots" content="noindex">' : ''}
</head><body>
  <canvas id="field" aria-hidden="true"></canvas>
  <div class="grain" aria-hidden="true"></div>
  <main class="wrap">
    <header class="hero">
      <div class="corner corner-tr" aria-hidden="true">${all ? 'All lectures' : esc(say(opts.edition ? 'term' : 'corner', { edition: opts.edition }))}</div>
      <div class="corner corner-br" aria-hidden="true">${manifest.decks.length} lectures</div>
      <p class="kicker">${esc(manifest.presenter)}</p>
      <h1 class="title">
        ${titleHtml}
      </h1>
      <p class="sub">${manifest.decks.length} lectures in ${[...byBlock.values()].filter((d) => d.length).length} blocks.</p>${opts.edition ? `
      <p class="sub">${esc(say('editionLine', { edition: opts.edition }))}</p>` : ''}${opts.edition && opts.previous ? `
      <p class="sub">${esc(say('previousLine', { edition: opts.edition, previous: Number(opts.edition) - 1 }))} <a href="${esc(opts.previous)}">${esc(opts.previous.replace(/^.*?([^/]+\/)$/, '/$1'))}</a>.</p>` : ''}
      <div class="scroll-hint" aria-hidden="true"><span class="shline"></span><span class="shlabel">Scroll</span></div>
    </header>
    ${blockSections}
    <footer class="foot">
      <p>Lecture notes are in the <a href="${base}/workbook/">workbook &#8594;</a>.</p>
    </footer>
  </main>
  <script type="module" src="${assets}/landing.js"></script>
</body></html>`;

  const dir = all ? join(outDir, all) : outDir;
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'index.html'), html, 'utf8');
  // one edition on its own (opts.edition, the preview) has no old addresses to send on
  if (!all && !opts.edition) await writeFile(join(outDir, '404.html'), gen404(fullManifest, base, opts.allDir || 'all'), 'utf8');
  return join(dir, 'index.html');
}

// Old deck addresses → the deck that holds that content now: decks.json `redirects`,
// { "<old slug>": "<slug>" } or { "<old slug>": ["<slug>", true] }, where `true` keeps the
// slide number (the same deck under a new name). Root-level addresses of `allOnly` decks
// (`/<slug>/`) are added below and go to `all/<slug>/`.

// Root-level 404.html — the only 404 page GitHub Pages honors (per-deck copies
// in subdirectories are ignored). Decks use hash routing, but links shared
// before the switch look like `<base>/<slug>/5`; rewrite those to
// `<base>/<slug>/#/5` so they keep working. Old slugs and root-level allOnly
// slugs are sent on (decks.json `redirects`). Anything else (including a not-yet-released
// draft deck) gets a link home.
function gen404(manifest, base, allDir) {
  const slugs = manifest.decks.filter((d) => !d.draft).map((d) => d.slug);
  const where = new Map(manifest.decks.map((d) => [d.slug, d.allOnly ? `${allDir}/${d.slug}` : d.draft ? null : d.slug]));
  const map = {};
  for (const [from, value] of Object.entries(manifest.redirects ?? {})) {
    const [to, keep] = [].concat(value);
    if (!where.has(to)) throw new Error(`gen-landing: redirect ${from} → ${to}, but ${to} is not in decks.json`);
    if (where.get(to)) map[from] = [where.get(to), !!keep];
  }
  for (const d of manifest.decks) if (d.allOnly) map[d.slug] = [`${allDir}/${d.slug}`, true];
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Page not found — ${esc(manifest.course)}</title>
<script>
(function () {
  var base = ${JSON.stringify(base)};
  var slugs = ${JSON.stringify(slugs)};
  var map = ${JSON.stringify(map)};
  var path = location.pathname;
  if (base && path.indexOf(base) === 0) path = path.slice(base.length);
  var m = path.match(/^\\/([^/]+)\\/?(.*)$/);
${REVIEW_DIR ? `  // the report page once kept its own copies of the drafts: ${REVIEW_DIR}/<slug>/
  if (m && m[1] === ${JSON.stringify(REVIEW_DIR)} && m[2]) m = ('/' + m[2]).match(/^\\/([^/]+)\\/?(.*)$/);
` : ''}  if (m && slugs.indexOf(m[1]) !== -1) {
    if (!m[2]) return;                 // the deck itself is missing: no loop, show the link home
    var rest = '#/' + m[2];
    location.replace(base + '/' + m[1] + '/' + location.search + rest);
  } else if (m && map.hasOwnProperty(m[1])) {
    var to = map[m[1]];
    var keep = to[1] ? (m[2] ? '#/' + m[2].replace(/\\/$/, '') : location.hash) : '';
    location.replace(base + '/' + to[0] + '/' + location.search + keep);
  }
})();
</script>
<style>
  :root { color-scheme: dark; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center;
         font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
         background: ${PAGE.ground}; color: ${PAGE.text}; }
  a { color: ${PAGE.accent}; }
</style>
</head><body>
  <p>Page not found — <a href="${esc(base)}/">go to the course home</a>.</p>
</body></html>`;
}

// Standalone runner
if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2);
  const opt = (n, d) => { const i = argv.indexOf(n); return i > -1 ? argv[i + 1] : d; };
  const manifest = JSON.parse(await readFile(MANIFEST, 'utf8'));
  const out = resolve(ROOT, opt('--out', 'dist'));
  const p = await genLanding(manifest, out, opt('--base', ''));
  console.log(`Landing → ${p}`);
}
