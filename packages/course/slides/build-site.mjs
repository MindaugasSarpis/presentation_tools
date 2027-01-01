#!/usr/bin/env node
/**
 * build-site.mjs — the deploy build: the 2026 edition from its archive, the 2027
 * edition under /2027/, the student projects under /ff2026/, then the checks
 * (docs/site-editions.md; plan 2026-12-22-course-2027-site-switch-plan.md).
 *
 *   node scripts/build-site.mjs [--out dist] [--base /CERN_lessons_on_data_analysis]
 *                               [--archive-file edition-2026.tar.gz] [--part-file ff2026=ff2026.tar.gz]
 *
 *   1. <out>/: the release asset edition-2026.tar.gz, its SHA-256 checked against
 *      scripts/archive-2026.sha256 (archive-2026.mjs): /, /0N-…/, /all/, /workbook/,
 *      /ataskaita/, /404.html, /assets/ exactly as deployed from 81fee1b.
 *   2. <out>/2027/: build-all.mjs --edition 2027: every 2027 deck at /2027/<slug>/
 *      (none a draft), the list at /2027/, the workbook at /2027/workbook/.
 *   2b. with `front: 2027` in decks.json (the switch, edition-switch.mjs): / the 2027 list,
 *      /2026/ the 2026 front page, a line on the 2026 front page, /all/ and workbook pages
 *      naming the present course; every other 2026 file keeps its bytes.
 *   3. <out>/ff2026/: scripts/build-ff2026.py, the pinned commit of the students' repository.
 *   4. check-site.mjs on <out>: every 2026 address with its title and anchors, every
 *      archive file unchanged, nothing new outside /2027/ and /ff2026/, every 2027
 *      deck and workbook page, the size (fails above 0.9 GB unpacked).
 *   Exit 1 if any part fails: CI then uploads nothing and the site stays as it was.
 *   The archive is kept unpacked in .site-cache/edition-2026/ for the check.
 */
import { rm, mkdir, cp, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expected2026, added2026, hiddenFolderPage, SWITCHED, SHOW_OLD, FRONT, OLD } from './edition-switch.mjs';
import { findMkdocs } from './mkdocs.mjs';
import { ROOT, script, SITE, ROOT_PART, SUB_PARTS, WORKBOOK } from './root.mjs';

const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf(n); return i > -1 ? argv[i + 1] : d; };
const OUT = resolve(ROOT, opt('--out', 'dist'));
const BASE = opt('--base', SITE.base ?? '').replace(/\/$/, '');
const EDITION = SITE.edition;
const CACHE = join(ROOT, '.site-cache');
// the frozen part at the root (the earlier edition) and the frozen folders (course.yml site.frozen)
const ARCHIVE = ROOT_PART ? join(CACHE, ROOT_PART.name) : null;

async function htmlUnder(dir, rel) {
  const { readdir } = await import('node:fs/promises');
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if (e.isDirectory()) out.push(...await htmlUnder(join(dir, e.name), `${rel}/${e.name}`));
    else if (e.name.endsWith('.html')) out.push(`${rel}/${e.name}`);
  }
  return out;
}

const step = (title, cmd, args, env = {}) => {
  console.log(`\n━━ ${title}\n$ ${cmd} ${args.join(' ')}`);
  const r = spawnSync(cmd, args, { cwd: ROOT, stdio: 'inherit', env: { ...process.env, ...env } });
  if (r.status !== 0) { console.error(`\n✗ ${title} failed`); process.exit(1); }
};

// what the last steps need is looked for before the first: a missing mkdocs used to show after all decks were built
if (existsSync(join(WORKBOOK, 'mkdocs.yml'))) { const mk = findMkdocs(); if (mk.error) { console.error(`✗ the workbook: ${mk.error}`); process.exit(2); } }
for (const p of SITE.frozen) if (p.sha256 && !existsSync(resolve(ROOT, p.sha256))) { console.error(`✗ ${p.name ?? p.edition}: no ${p.sha256} (course.yml site.frozen)`); process.exit(2); }

// 1. the 2026 edition, unpacked once into the cache, copied into <out>
await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
if (ROOT_PART) {
  await rm(ARCHIVE, { recursive: true, force: true });
  const file = opt('--archive-file', '');
  step(`${ROOT_PART.edition}: the archive`, process.execPath, [script('archive.mjs'), 'fetch', ARCHIVE, ...(file ? ['--file', resolve(file)] : [])]);
  await cp(ARCHIVE, OUT, { recursive: true });
}

// 2. the 2027 edition under /2027/ (build-all empties its own --out only)
step(`${EDITION}: decks, list, workbook`, process.execPath,
  [script('build-all.mjs'), '--edition', EDITION, '--out', join(OUT, EDITION), '--need-workbook', '--base', `${BASE}/${EDITION}`,
    ...(SWITCHED && SHOW_OLD ? ['--previous', `${BASE}/${OLD}/`] : [])]);
if (!existsSync(join(OUT, EDITION, 'workbook', 'index.html'))) { console.error(`✗ the ${EDITION} workbook was not built (mkdocs with mkdocs-material on PATH, or $MKDOCS)`); process.exit(1); }
// gen-entries.mjs wrote the ☰ menu of 2027; back to the tree's own list for the next build
spawnSync(process.execPath, [script('gen-entries.mjs')], { cwd: ROOT, stdio: 'ignore', env: { ...process.env, EDITION: '' } });

// 2b. the switch of the front page (decks.json `front`; edition-switch.mjs): / the 2027
//     list, /2026/ the 2026 front page, the line on the 2026 pages naming the present course
if (SWITCHED && ARCHIVE) {
  let n = 0;
  // every page of the archive (the noindex line while the old edition is hidden) and the workbook's sitemaps
  const rels = [...(await htmlUnder(ARCHIVE, '')).map((r) => r.replace(/^\//, '')), 'workbook/sitemap.xml', 'workbook/sitemap.xml.gz']
    .filter((r) => existsSync(join(ARCHIVE, r)));
  for (const rel of rels) {
    const orig = await readFile(join(ARCHIVE, rel));
    const want = expected2026(rel, orig, OUT);
    if (want !== orig) { await writeFile(join(OUT, rel), want); n++; }
  }
  for (const [rel, buf] of Object.entries(added2026(ARCHIVE))) { await mkdir(dirname(join(OUT, rel)), { recursive: true }); await writeFile(join(OUT, rel), buf); }
  console.log(`\n━━ the front page: ${FRONT}; ${n} files of ${OLD} changed by the switch, the ${OLD} front page at /${OLD}/`);
}

// 3. the frozen folders (the student projects of autumn 2026 at /ff2026/): each its archive, as it is
for (const p of SUB_PARTS) {
  const dir = join(CACHE, p.name);
  await rm(dir, { recursive: true, force: true });
  // --part-file <name>=<tar.gz>: a local copy of the asset (offline, or before its release exists)
  const local = argv.flatMap((a, i) => (argv[i - 1] === '--part-file' && a.startsWith(`${p.name}=`) ? [resolve(a.slice(p.name.length + 1))] : []))[0];
  step(`/${p.at}/: the archive`, process.execPath, [script('archive.mjs'), '--part', p.name, 'fetch', dir, ...(local ? ['--file', local] : [])]);
  await cp(dir, join(OUT, p.at), { recursive: true });
  // hidden with the old edition (decks.json `showPrevious` off): its pages stay, out of search indexes
  if (p.hideWithPrevious && SWITCHED && !SHOW_OLD) {
    let n = 0;
    for (const f of await htmlUnder(join(OUT, p.at), '')) {
      const file = join(OUT, p.at, f), orig = await readFile(file), want = hiddenFolderPage(orig);
      if (want !== orig) { await writeFile(file, want); n++; }
    }
    console.log(`/${p.at}/: ${n} pages marked noindex`);
  }
}

// 4. the checks
step('checks', process.execPath, [script('check-site.mjs'), OUT, ...(ARCHIVE ? ['--archive', ARCHIVE] : [])]);
console.log(`\n✅ site → ${OUT}`);
