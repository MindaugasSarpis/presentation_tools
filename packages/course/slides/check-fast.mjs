#!/usr/bin/env node
/**
 * check-fast.mjs — `course check --changed [<ref>]` and `course check --slides 07:20-25`: the gates on the slides that changed.
 *
 *   --changed [<ref>]   the slides changed since <ref> (default HEAD: what is not committed yet), from changed-slides.mjs:
 *                       a slide's own lines, and the components, figures and data files followed to the slides that use them
 *   --slides <list>     these slides: 07:20-25,03:4 or 07: for a whole deck (a deck by its number or a part of its slug)
 *   --plan              print the slides and stop
 *   --no-build          use the decks in .qa-dist as they are
 *   --skip a,b          leave gates out: overflow, fonts, style, fidelity, look, timing, demos, landing
 *   --workers <n>       demo slides worked at the same time (default 4; one in a deck with the stage)
 *
 * The gates: overflow (check-slides.mjs), fonts, the style guide, the look (no typed colour), the timing of the decks touched, every control of the demo
 * slides among them, and the list page when its files changed. A change to what every deck shares (the theme, a look, an addon,
 * course.yml) is every slide; a change to the gates is one deck. Not here: fidelity, the overview, the workbook
 * (`course slides qa`, `course slides workbook-check`).
 *
 * Exit 0 = all pass; 1 = a gate failed; 2 = a setup error. A heavy render: run it as one job (render-slot).
 */
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { slidesSince, writeEntries } from './changed-decks.mjs';
import { atText, deckOf, deckSlides, isDemo, slidesAt } from './changed-slides.mjs';
import { builtManifest, CONTENT, MANIFEST, ROOT, script } from './root.mjs';

const argv = process.argv.slice(2);
const value = (name) => { const i = argv.indexOf(name); const v = i > -1 ? argv[i + 1] : undefined; return v && !v.startsWith('--') ? v : undefined; };
const fail = (m) => { console.error(m); process.exit(2); };
const KNOWN = ['--changed', '--slides', '--plan', '--no-build', '--skip', '--workers'];
for (const a of argv) if (a.startsWith('--') && !KNOWN.includes(a)) fail(`unknown option ${a} (${KNOWN.join(', ')})`);
const SKIP = new Set((value('--skip') ?? '').split(',').filter(Boolean));
const t0 = Date.now();
const secs = (t) => `${((Date.now() - t) / 1000).toFixed(0)} s`;

const { decks } = builtManifest(readFileSync(MANIFEST, 'utf8'));
let pick;
if (argv.includes('--slides')) {
  if (!value('--slides')) fail('--slides has no value: 07:20-25,03:4');
  writeEntries();
  pick = { slides: new Map(), all: new Map(), why: [], unused: [] };
  try {
    for (const [name, numbers] of slidesAt(value('--slides'), decks)) {
      if (name === '*') fail('--slides: name the deck, 07:20-25');
      const deck = deckOf(name, decks), all = deckSlides(deck, CONTENT);
      const wrong = (numbers ?? []).filter((n) => n < 1 || n > all.length);
      if (wrong.length) fail(`${deck.slug} has ${all.length} slides: no ${wrong.join(', ')}`);
      pick.all.set(deck.slug, all);
      pick.slides.set(deck.slug, [...new Set(numbers ?? all.map((s) => s.n))].sort((a, b) => a - b));
    }
  } catch (e) { fail(e.message); }
} else {
  const ref = value('--changed') ?? 'HEAD';
  pick = slidesSince(ref);
  if (!pick) fail(`git does not know "${ref}"`);
  console.log(`changed since ${ref}:`);
}
for (const w of pick.why.slice(0, 20)) console.log(`  ${w}`);
if (pick.why.length > 20) console.log(`  … and ${pick.why.length - 20} more`);
for (const p of pick.unused) console.log(`  ${p}: no slide names it, not checked`);

const slugs = [...pick.slides.keys()], count = [...pick.slides.values()].reduce((n, l) => n + l.length, 0);
const at = atText(pick.slides);
const demos = new Map(slugs.map((s) => [s, pick.slides.get(s).filter((n) => isDemo(pick.all.get(s)[n - 1]))]).filter(([, l]) => l.length));
if (count) console.log(`▶ ${count} slide(s) in ${slugs.length} deck(s)${demos.size ? `, ${[...demos.values()].reduce((n, l) => n + l.length, 0)} of them demos` : ''}: ${at.length > 300 ? slugs.join(', ') : at}`);
if (!count && !pick.source && !pick.landing) { console.log(pick.unused.length ? `no slide changed: nothing checked (${pick.unused.length} changed file(s) no slide names)` : 'no slide changed: nothing to check'); process.exit(0); }
if (argv.includes('--plan')) process.exit(0);

/** A script of this folder; its output is kept. */
const sh = (args) => new Promise((done) => {
  const t = Date.now(), p = spawn(process.execPath, [script(args[0]), ...args.slice(1)], { cwd: ROOT, env: process.env, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { out += d; });
  p.on('error', (e) => done({ code: 2, out: String(e), t }));
  p.on('close', (code) => done({ code: code ?? 2, out, t }));
});
const bad = [];
/** One gate: its line, and its output when it fails or warns. */
async function gate(name, kind, args) {
  if (SKIP.has(kind)) return true;
  const r = await sh(args);
  console.log(`${r.code ? '✗' : '✓'} ${name} (${secs(r.t)})`);
  if (r.code) { bad.push(name); console.log(r.out.trim().split('\n').map((l) => `    ${l}`).join('\n')); }
  else for (const l of r.out.split('\n')) if (/⚠/.test(l)) console.log(`    ${l.trim()}`);
  return !r.code;
}
/** At most `n` at a time. */
async function pool(n, list) { const q = [...list]; await Promise.all(Array.from({ length: Math.min(n, q.length) }, async () => { for (let f = q.shift(); f; f = q.shift()) await f(); })); }

const from = [];
if (pick.source) from.push(gate('style, every deck (what the gates read changed)', 'style', ['check-style.mjs', '--quiet']), gate('fidelity, every deck', 'fidelity', ['check-fidelity.mjs']));
else if (count) from.push(gate('style', 'style', ['check-style.mjs', '--quiet', '--at', at]));
if (count || pick.landing) from.push(gate('look', 'look', ['check-look.mjs']));
if (count) from.push(gate('timing of the decks touched', 'timing', ['timing-report.mjs', '--check', '--only', slugs.join(',')]));
if (count) {
  let built = true;
  if (!argv.includes('--no-build')) {
    const r = await sh(['build-all.mjs', '--flat-base', '--quiet', '--out', '.qa-dist', '--only', slugs.join(',')]);
    built = r.code === 0;
    console.log(`${built ? '✓' : '✗'} build of ${slugs.length} deck(s) (${secs(r.t)})`);
    if (!built) { bad.push('build'); console.log(r.out.trim().split('\n').slice(-60).map((l) => `    ${l}`).join('\n')); }
  }
  if (built) {
    const jobs = slugs.map((s) => () => gate(`overflow ${s}`, 'overflow', ['check-slides.mjs', join('.qa-dist', s), '--workers', String(Math.min(6, Math.ceil(pick.slides.get(s).length / 2))), '--only', pick.slides.get(s).join(',')]));
    jobs.push(() => gate('fonts', 'fonts', ['check-fonts.mjs', '--at', at]));
    await pool(3, jobs);
    // after the others: a demo is a live page, and a machine at its limit makes it late
    if (demos.size) await gate('demos', 'demos', ['check-demos.mjs', '--no-build', '--workers', value('--workers') ?? '4', '--at', atText(demos)]);
  }
}
if (pick.landing && !SKIP.has('landing')) {
  const r = await sh(['build-landing.mjs', '--out', join('.qa-dist', '__landing__')]);
  if (r.code) { bad.push('list page'); console.log(`✗ build of the list page\n${r.out}`); }
  else await gate('list page', 'landing', ['check-landing.mjs', join('.qa-dist', '__landing__')]);
}
await Promise.all(from);
console.log(bad.length ? `❌ ${bad.length} failed in ${secs(t0)}: ${bad.join(', ')}` : `✅ all pass in ${secs(t0)}`);
process.exit(bad.length ? 1 : 0);
