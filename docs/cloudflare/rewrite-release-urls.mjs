#!/usr/bin/env node
// Points a built deck (any engine version) at the CDN without an engine change.
//
//   node rewrite-release-urls.mjs <dist dir> --cdn https://media.example.org [--repos o/a,o/b] [--check]
//
// Every engine since v0.3 builds a release address from one template literal,
//   `https://github.com/${repo}/releases/download/${tag}`
// (the player's dl(), the stage's plateRelease). In the built JS this stays a template with two
// minified names. The script swaps that part for an expression that gives
//   <cdn>/<repo name>/<tag>          for the repos in --repos (default: every repo)
//   the GitHub address as before     for any other repo (e.g. a library that stays public)
// so the keys mirror the release (docs/cloudflare/plan.md). Idempotent: a rewritten file has no
// template left. --check: count only, change nothing. Exit 1 when no file had the template.
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const TEMPLATE = /https:\/\/github\.com\/\$\{([\w$]+)\}\/releases\/download\/\$\{([\w$]+)\}/g;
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

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main();

function main() {
const args = process.argv.slice(2);
const dir = args.find((a) => !a.startsWith('--'));
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const cdn = String(opt('--cdn') || '').replace(/\/+$/, '');
const repos = (opt('--repos') || '').split(',').map((s) => s.trim()).filter(Boolean);
const check = args.includes('--check');
if (!dir || !/^https?:\/\/[^/]+/.test(cdn)) {
  console.error('usage: rewrite-release-urls.mjs <dist dir> --cdn https://host[/path] [--repos owner/repo,...] [--check]');
  process.exit(2);
}

function* files(d) {
  for (const name of readdirSync(d)) {
    const p = join(d, name);
    if (statSync(p).isDirectory()) yield* files(p);
    else if (/\.(m?js|html)$/.test(name)) yield p;
  }
}

let total = 0;
for (const p of files(dir)) {
  const src = readFileSync(p, 'utf8');
  const { out, n } = rewrite(src, { cdn, repos });
  if (!n) continue;
  total += n;
  console.log(`${check ? 'would rewrite' : 'rewrote'} ${n}× ${p}`);
  if (!check) writeFileSync(p, out);
}
console.log(`${total} release address template(s)${check ? ' found' : ' rewritten'} under ${dir}`);
process.exit(total ? 0 : 1);
}
