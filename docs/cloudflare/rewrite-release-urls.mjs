#!/usr/bin/env node
// Points a deck built on an older engine at the CDN, on the day its release stops answering, without an engine change.
//
//   node rewrite-release-urls.mjs <dist dir> --cdn https://media.example.org --drop-github [--repos o/a,o/b] [--check]
//
// An engine before the CDN-aware one builds each release address from one template literal,
//   `https://github.com/${repo}/releases/download/${tag}`
// (the player's dl(), the stage's plateRelease), and tries it once: one remote tier per release.
// Pointing that tier at the CDN therefore REPLACES the GitHub release, it does not add a tier. So:
//
//   - without --drop-github nothing is changed: while the release answers the old decks keep
//     playing from GitHub (the report says how many templates it found);
//   - --drop-github swaps each template for an expression giving <cdn>/<repo name>/<tag> for the
//     repos in --repos (default: every repo) and the GitHub address for any other (a library that
//     stays public). Use it when the GitHub release stops answering, after
//     `slidev-videos r2-check --public` says every file is on the CDN;
//   - a CDN-aware build (sources.js / plateRemotes: it reads VITE_VIDEO_GITHUB) is never changed:
//     it tries the CDN and then the release by itself; set VITE_VIDEO_CDN (and later
//     VITE_VIDEO_GITHUB=0) when it is built instead.
//
// All or nothing: every changed file must still parse (node --check) before any is written.
// Idempotent: a rewritten file has no template left. --check: report only. Exit 0 unless a
// rewrite would not parse (1) or the arguments are wrong (2).
import { readdirSync, readFileSync, writeFileSync, statSync, mkdtempSync, rmSync } from 'node:fs';
import { join, relative } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const TEMPLATE = /https:\/\/github\.com\/\$\{([\w$]+)\}\/releases\/download\/\$\{([\w$]+)\}/g;
// a chunk with the CDN-aware chain reads this env name (components/video-dust/sources.js githubOn,
// packages/stage/stage/fallback.js plateRemotes); property names survive minification
const CDN_AWARE = /VITE_VIDEO_GITHUB/;
const q = JSON.stringify;

export function rewrite(src, { cdn, repos = [] }) {
  cdn = String(cdn).replace(/\/+$/, "");
  let n = 0;
  const out = src.replace(TEMPLATE, (_, r, t) => {
    n += 1;
    const toCdn = `${q(cdn + '/')}+String(${r}).split("/").pop()+"/"+${t}`;
    const toGh = `"https://github.com/"+${r}+"/releases/download/"+${t}`;
    const expr = repos.length ? `(${q(repos)}.includes(${r})?${toCdn}:${toGh})` : `(${toCdn})`;
    return '${' + expr + '}';
  });
  return { out, n };
}

function* files(d) {
  for (const name of readdirSync(d)) {
    const p = join(d, name);
    if (statSync(p).isDirectory()) yield* files(p);
    else if (/\.m?js$/.test(name)) yield p;
  }
}

// whether a module still parses (no import is resolved)
function parses(src) {
  const d = mkdtempSync(join(tmpdir(), 'rewrite-check-'));
  try {
    const f = join(d, 'chunk.mjs');
    writeFileSync(f, src);
    const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
    return r.status === 0 ? '' : (r.stderr.split('\n').find((l) => /Error/.test(l)) || 'does not parse');
  } finally { rmSync(d, { recursive: true, force: true }); }
}

export function rewriteDir(dir, { cdn, repos = [], dropGithub = false, check = false } = {}) {
  const lines = [];
  const changes = [];
  let found = 0, aware = 0;
  for (const p of files(dir)) {
    const src = readFileSync(p, 'utf8');
    const hits = (src.match(TEMPLATE) || []).length;
    if (!hits) continue;
    const at = relative(dir, p);
    if (CDN_AWARE.test(src)) {
      aware += 1;
      lines.push(`left ${at}: CDN-aware (it tries the CDN, then the release): set VITE_VIDEO_CDN / VITE_VIDEO_GITHUB when it is built`);
      continue;
    }
    found += hits;
    if (!dropGithub) continue;
    const { out } = rewrite(src, { cdn, repos });
    changes.push({ p, at, out, hits });
  }
  if (!dropGithub) {
    lines.push(`${found} release address template(s) of an older engine under ${dir}: left as they are. Pointing them at the CDN `
      + 'replaces the GitHub release (they have one remote tier): run with --drop-github on the day the release stops answering.');
    return { exit: 0, found, aware, rewritten: 0, lines };
  }
  const broken = changes.map((c) => [c, parses(c.out)]).filter(([, e]) => e);
  if (broken.length) {
    for (const [c, e] of broken) lines.push(`refused ${c.at}: the rewritten file would not parse (${e})`);
    lines.push('nothing written: a template sits somewhere a plain swap breaks (a string, a comment); fix the script for this build');
    return { exit: 1, found, aware, rewritten: 0, lines };
  }
  let rewritten = 0;
  for (const c of changes) {
    lines.push(`${check ? 'would rewrite' : 'rewrote'} ${c.hits}× ${c.at}`);
    if (!check) writeFileSync(c.p, c.out);
    rewritten += c.hits;
  }
  lines.push(found ? `${rewritten} release address template(s)${check ? ' would be' : ''} rewritten under ${dir}`
    : `no release address template of an older engine under ${dir}: nothing to do`);
  return { exit: 0, found, aware, rewritten: check ? 0 : rewritten, lines };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const args = process.argv.slice(2);
  const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
  const values = new Set(['--cdn', '--repos'].map((k) => args.indexOf(k) + 1).filter((i) => i > 0));
  const dir = args.find((a, i) => !a.startsWith('--') && !values.has(i));
  const cdn = String(opt('--cdn') || '').replace(/\/+$/, '');
  const repos = (opt('--repos') || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!dir || !/^https?:\/\/[^/]+/.test(cdn)) {
    console.error('usage: rewrite-release-urls.mjs <dist dir> --cdn https://host[/path] [--drop-github] [--repos owner/repo,...] [--check]');
    process.exit(2);
  }
  const r = rewriteDir(dir, { cdn, repos, dropGithub: args.includes('--drop-github'), check: args.includes('--check') });
  for (const l of r.lines) (r.exit ? console.error : console.log)(l);
  process.exit(r.exit);
}
