#!/usr/bin/env node
/**
 * build-all.mjs — build every deck in decks.json to <out>/<slug>/, then emit
 * the landing page at <out>/index.html.
 *
 * Each deck is an independent Slidev SPA at base `<prefix>/<slug>/`, so a
 * visitor loads only that lecture (the mobile-load fix). `--out` is passed to
 * Slidev as an ABSOLUTE path (Slidev resolves a relative --out against the
 * entry file's dir, which is not what we want).
 *
 * Usage:
 *   node scripts/build-all.mjs [--out dist] [--base <prefix>] [--only a,b]
 *     --out <dir>     output root (default: dist), relative to repo root
 *     --base <prefix> URL prefix; per-deck base is `<prefix>/<slug>/`
 *                     (default '' → '/<slug>/'; Pages uses '/<repo>')
 *     --only a,b      build only these slugs (landing still lists all)
 *     --previous <url>  with --edition: the list names the edition before it, at <url>
 *     --edition 2027  only the decks with that `edition` in decks.json, drafts or not,
 *                     with a front page and a ☰ menu of these decks (scripts/preview.mjs)
 *     --include-drafts also build decks marked `draft: true` in decks.json
 *     --all <dir>     also the page <out>/<dir>/ that links every deck, drafts
 *                     built again into <out>/<dir>/<slug>/ (gen-landing.mjs, opts.all);
 *                     the deploy build passes `--all all`
 *     --no-prune      keep every figure in every deck (default: prune-figures.mjs leaves
 *                     in each deck only the figures its built files name)
 *   Decks marked `draft: true` are skipped by default (not deployed, not linked;
 *   the landing lists them greyed as "coming soon"). `--flat-base` (QA) always
 *   builds them so parked lectures keep passing the overflow gate.
 *   Exit non-zero if any deck build fails.
 */
import { readFile, writeFile, rm, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildLanding } from './build-landing.mjs';
import { colourWorkbook, prepareWorkbook } from './workbook.mjs';
import { genLanding } from './gen-landing.mjs';
import { pruneDeck } from './prune-figures.mjs';
import { ROOT, CONTENT, WORKBOOK, script, builtManifest } from './root.mjs';


const argv = process.argv.slice(2);
const opt = (name, def) => { const i = argv.indexOf(name); return i > -1 ? argv[i + 1] : def; };
const OUT = resolve(ROOT, opt('--out', 'dist'));
const PREFIX = opt('--base', '').replace(/\/$/, ''); // no trailing slash
const ONLY = argv.includes('--only') ? new Set(opt('--only').split(',')) : null;
const KEEP_VIDEOS = argv.includes('--keep-videos');
const PRUNE = !argv.includes('--no-prune');
const INCLUDE_DRAFTS = argv.includes('--include-drafts');
// --flat-base: build every deck at base '/' (each served standalone at root),
// which is what the headless overflow checker needs. No landing page in this mode.
const FLAT = argv.includes('--flat-base');
const ALL = FLAT ? '' : opt('--all', '');

let manifest = builtManifest(await readFile(join(CONTENT, 'decks.json'), 'utf8'));
const EDITION = opt('--edition', '');
if (EDITION) {
  const decks = manifest.decks.filter((d) => String(d.edition) === EDITION).map((d) => ({ ...d, draft: false, allOnly: false }));
  if (!decks.length) { console.error(`no deck with "edition": ${EDITION} in decks.json`); process.exit(2); }
  manifest = { ...manifest, decks };
}

// Always regenerate entries first so manifest edits propagate.
const gen = spawnSync('node', [script('gen-entries.mjs')], { stdio: 'inherit', env: { ...process.env, EDITION } });
if (gen.status !== 0) process.exit(gen.status ?? 1);

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });

// Build the landing (Vite assets + index.html) FIRST so a static server
// pointed at OUT stays valid during rebuilds — otherwise a mid-build refresh
// shows a bare directory listing. Skipped in flat-base/QA mode.
if (!FLAT) await buildLanding(OUT, PREFIX);
if (EDITION && !FLAT) {
  await genLanding(manifest, OUT, PREFIX, { edition: EDITION, previous: opt('--previous', '') });
  await rm(join(OUT, '404.html'), { force: true }); // the public site's redirects
}

// Drafts: skipped in a deploy build, always built for QA (--flat-base), and
// built when named explicitly via --only (explicit intent wins).
const buildDrafts = FLAT || INCLUDE_DRAFTS;
const targets = manifest.decks.filter((d) => ONLY ? ONLY.has(d.slug) : (buildDrafts || !d.draft));
// --all: the drafts again, under <dir>/, for the all-decks page
const allTargets = ALL ? manifest.decks.filter((d) => d.draft && (!ONLY || ONLY.has(d.slug))) : [];
const skipped = ONLY ? [] : manifest.decks.filter((d) => d.draft && !buildDrafts);
if (skipped.length) console.log(`— skipping ${skipped.length} draft deck(s) (not deployed): ${skipped.map((d) => d.slug).join(', ')}`);
let failed = 0;
const jobs = [
  ...targets.map((deck) => ({ deck, base: FLAT ? '/' : `${PREFIX}/${deck.slug}/`, outDir: join(OUT, deck.slug) })),
  ...allTargets.map((deck) => ({ deck, base: `${PREFIX}/${ALL}/${deck.slug}/`, outDir: join(OUT, ALL, deck.slug) })),
];
for (const { deck, base, outDir } of jobs) {
  process.stdout.write(`\n▶ building ${deck.slug} (base ${base}) …\n`);
  const r = spawnSync(
    'pnpm',
    ['exec', 'slidev', 'build', join(CONTENT, `deck.${deck.slug}.md`),
      '--out', outDir, '--base', base],
    { stdio: 'inherit', env: { ...process.env, NODE_OPTIONS: '--max-old-space-size=4096' } },
  );
  if (r.status !== 0) { console.error(`✗ ${deck.slug} FAILED`); failed++; }
  else {
    // Videos are served from the GitHub-release remote fallback (they are
    // gitignored and absent in CI). Slidev copies any LOCAL videos into every
    // deck's public/ — strip them so output stays small and matches production.
    if (!KEEP_VIDEOS) {
      await rm(join(outDir, 'videos'), { recursive: true, force: true });
      await rm(join(outDir, 'videos-hq'), { recursive: true, force: true });
    }
    // Slidev copies all of public/figures/ into every deck: keep the ones it names
    if (PRUNE) {
      const p = await pruneDeck(outDir);
      console.log(`  figures: kept ${p.kept} (${(p.keptBytes / 1e6).toFixed(1)} MB), deleted ${p.removed} (${(p.bytes / 1e6).toFixed(1)} MB)`);
    }
    console.log(`✓ ${deck.slug}`);
  }
}

// Workbook (MkDocs) → <out>/workbook/. Built when `mkdocs` is on PATH (or
// $MKDOCS points at one); CI installs it. Skipped in flat-base/QA mode.
if (!FLAT && !existsSync(join(WORKBOOK, 'mkdocs.yml'))) console.log('— no workbook (no mkdocs.yml in the workbook folder)');
else if (!FLAT) {
  prepareWorkbook();
  const mk = process.env.MKDOCS || 'mkdocs';
  const wb = spawnSync(mk, ['build', '--strict', '-q', '-f', join(WORKBOOK, 'mkdocs.yml'), '-d', join(OUT, 'workbook')], { stdio: 'inherit' });
  if (wb.error) console.log('— workbook skipped (mkdocs not found; set $MKDOCS or install mkdocs + mkdocs-material)');
  else if (wb.status !== 0) {
    // Fatal in CI (which installs mkdocs + mkdocs-material); a warning locally, so a
    // machine with a bare `mkdocs` (no Material theme) can still build the decks.
    if (process.env.CI) { console.error('✗ workbook (mkdocs --strict) FAILED'); failed++; }
    else console.log('— workbook skipped (mkdocs failed — needs mkdocs-material; set $MKDOCS to a suitable mkdocs, or ignore locally)');
  }
  else { colourWorkbook(join(OUT, 'workbook')); console.log(`✓ workbook → ${join(OUT, 'workbook')}`); }
}

if (ALL) {
  await genLanding(manifest, OUT, PREFIX, { all: ALL });
  console.log(`✓ ${ALL}/index.html (every deck; ${allTargets.length} draft deck(s) under ${ALL}/)`);
}

if (!FLAT) console.log(`\nLanding page → ${join(OUT, 'index.html')}`);

if (failed) { console.error(`\n❌ ${failed}/${jobs.length} deck(s) failed to build.`); process.exit(1); }
console.log(`\n✅ Built ${jobs.length} deck(s) → ${OUT}`);
