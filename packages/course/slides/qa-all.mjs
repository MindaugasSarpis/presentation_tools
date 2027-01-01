#!/usr/bin/env node
/**
 * qa-all.mjs — build every deck at base '/' into .qa-dist/<slug>, then run the
 * overflow checker on each. Aggregate: non-zero exit if ANY deck overflows or
 * has an unrendered slide. This is the per-deck replacement for the old
 * single-entry `pnpm qa`.
 *
 * Usage: node scripts/qa-all.mjs [--only a,b | --changed-since <ref>] [--shots]
 *   --only a,b            QA only these slugs
 *   --changed-since <ref> QA only the decks whose slide sources changed vs <ref>
 *                         (working tree vs merge-base; see scripts/changed-decks.mjs).
 *                         A change to what every deck shares (theme, look, addons, dependencies) or an
 *                         unknown ref is every deck; a change to the gates is one deck. Zero affected
 *                         decks still smoke-tests the landing.
 *                         CI passes the last green `main` commit (or the PR base).
 *   --jobs <n>            decks checked at the same time (default: half the processors, at most 3)
 *   --shots               also write .qa-shots/<slug>/slide-NNN.png for review
 */
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { cpus } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decideFor } from './changed-decks.mjs';
import { ROOT, CONTENT, script, builtManifest, needDecks } from './root.mjs';

const QA_DIST = join(ROOT, '.qa-dist');

const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf(n); return i > -1 ? argv[i + 1] : d; };
const ONLY = argv.includes('--only') ? opt('--only') : null;
const SINCE = argv.includes('--changed-since') ? opt('--changed-since') : null;
const SHOTS = argv.includes('--shots');
const JOBS = Math.max(1, Number(opt('--jobs', Math.min(3, Math.ceil(cpus().length / 2)))));
if (ONLY && SINCE) { console.error('error: pass either --only or --changed-since, not both'); process.exit(2); }

const manifest = builtManifest(await readFile(join(CONTENT, 'decks.json'), 'utf8'));

// Which slugs to QA: all (default), --only's list, or the decks --changed-since touches.
let only = ONLY ? ONLY.split(',') : null;
needDecks(only, manifest.decks);
let everySource = false;   // the gates that read only the sources go over every deck
if (SINCE) {
  const pick = decideFor(SINCE, ROOT);
  console.log(`▶ --changed-since ${SINCE}: ${pick.all ? 'every deck' : `${pick.slugs.length} deck(s)`} — ${pick.reason}`);
  only = pick.all ? null : pick.slugs;
  everySource = pick.source;
}
const decks = manifest.decks.filter((d) => !only || only.includes(d.slug));

// 1) Build the selected decks flat (base '/') into .qa-dist/<slug>.
if (decks.length) {
  const buildArgs = [script('build-all.mjs'), '--flat-base', '--out', '.qa-dist'];
  if (only) buildArgs.push('--only', only.join(','));
  const build = spawnSync('node', buildArgs, { cwd: ROOT, stdio: 'inherit' });
  if (build.status !== 0) { console.error('❌ build phase failed'); process.exit(1); }
}

// 2) Overflow-check each deck's output dir, a few decks at a time; a deck's lines are printed together.
let bad = 0;
const summary = [];
const results = new Map(), queue = [...decks];
const overflow = (d) => new Promise((done) => {
  const checkArgs = [script('check-slides.mjs'), join(QA_DIST, d.slug)];
  if (SHOTS) checkArgs.push('--shots', join(ROOT, '.qa-shots', d.slug));
  const p = spawn('node', checkArgs, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  for (const s of [p.stdout, p.stderr]) s.on('data', (x) => { out += x; });
  p.on('error', (e) => { results.set(d.slug, 1); console.error(String(e)); done(); });
  p.on('close', (code) => { results.set(d.slug, code); process.stdout.write(`\n▶ ${d.slug}\n${out}`); done(); });
});
await Promise.all(Array.from({ length: Math.min(JOBS, queue.length) }, async () => { for (let d = queue.shift(); d; d = queue.shift()) await overflow(d); }));
for (const d of decks) {
  if (results.get(d.slug) !== 0) { bad++; summary.push(`✗ ${d.slug}`); }
  else summary.push(`✓ ${d.slug}`);
}

// 2b) Fidelity gate (scripts/check-fidelity.mjs): every figure the decks show
//     is vector; a bitmap only when scripts/fidelity-allow.json says why.
const sourceOnly = everySource ? [] : ['--only', decks.map((d) => d.slug).join(',')];
if (decks.length || everySource) {
  const fid = spawnSync('node', [script('check-fidelity.mjs'), ...sourceOnly], { cwd: ROOT, stdio: 'inherit' });
  if (fid.status !== 0) { bad++; summary.push('✗ fidelity'); } else summary.push('✓ fidelity');
}

// 2c) Style gate (scripts/check-style.mjs, docs/style-guide.md): a deck marked
//     `"style": 2027` in decks.json fails on any finding; the 2026 decks report only.
if (decks.length || everySource) {
  const st = spawnSync('node', [script('check-style.mjs'), ...sourceOnly, '--quiet'], { cwd: ROOT, stdio: 'inherit' });
  if (st.status !== 0) { bad++; summary.push('✗ style'); } else summary.push('✓ style');
}

// 2c') Look gate (check-look.mjs), always: no colour typed by hand, every shown picture follows a new look.
{
  const lo = spawnSync('node', [script('check-look.mjs')], { cwd: ROOT, stdio: 'inherit' });
  if (lo.status !== 0) { bad++; summary.push('✗ look'); } else summary.push('✓ look');
}

// 2d) Fonts gate (scripts/check-fonts.mjs): a deck marked `"style": 2027` draws
//     its text with the course's own font files, not a font of the computer.
if (decks.some((d) => d.style === 2027)) {
  const fo = spawnSync('node', [script('check-fonts.mjs'), '--only', decks.map((d) => d.slug).join(',')], { cwd: ROOT, stdio: 'inherit' });
  if (fo.status !== 0) { bad++; summary.push('✗ fonts'); } else summary.push('✓ fonts');
}

// 3) Overview gate (scripts/check-overview.mjs) — once per run, on the first
//    deck under QA that embeds videos (else the first deck): proves the theme +
//    VideoPlayer keep Slidev's all-slides overview cheap on phones.
const hasVideo = async (d) => {
  for (const src of d.srcs) {
    if ((await readFile(join(CONTENT, 'slides', src), 'utf8')).includes('<VideoPlayer')) return true;
  }
  return false;
};
let ovDeck = null;
for (const d of decks) if (await hasVideo(d)) { ovDeck = d; break; }
ovDeck ??= decks[0];
if (ovDeck) {
  process.stdout.write(`\n▶ overview check (${ovDeck.slug}) …\n`);
  const ov = spawnSync('node', [script('check-overview.mjs'), join(QA_DIST, ovDeck.slug)], { cwd: ROOT, stdio: 'inherit' });
  if (ov.status !== 0) { bad++; summary.push(`✗ overview (${ovDeck.slug})`); } else summary.push(`✓ overview (${ovDeck.slug})`);
}

// 4) Landing smoke test (decks build --flat-base with no landing, so build one).
const LAND = join(QA_DIST, '__landing__');
process.stdout.write('\n▶ landing smoke test …\n');
const lb = spawnSync('node', [script('build-landing.mjs'), '--out', LAND], { cwd: ROOT, stdio: 'inherit' });
const lc = lb.status === 0
  ? spawnSync('node', [script('check-landing.mjs'), LAND], { cwd: ROOT, stdio: 'inherit' })
  : lb;
if (lc.status !== 0) { bad++; summary.push('✗ landing'); } else summary.push('✓ landing');

console.log(`\n=== QA summary ===\n${summary.join('\n')}`);
if (bad) { console.error(`\n❌ ${bad} QA target(s) failed.`); process.exit(1); }
console.log(`\n✅ All ${decks.length} deck(s) + landing pass QA.`);
