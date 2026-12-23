import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rewrite } from '../docs/cloudflare/rewrite-release-urls.mjs';

// the template as v0.3.3 … rc.8 builds minify it (seen on the live pages, 23 Dec 2026): the player's dl(),
// the stage's plateRelease, and rc.8's inline one with the file name after it
const player = '(e,a)=>e?`https://github.com/${e}/releases/download/${a}`:""';
const stage = '(l,c)=>l&&c?`https://github.com/${l}/releases/download/${c}`:""';
const inline = '(s,r,e)=>s&&r?`https://github.com/${s}/releases/download/${r}/${e.src}`:""';
const fn = (src) => new Function(`return ${src}`)();

test('every template is swapped for valid JS giving <cdn>/<repo name>/<tag>', () => {
  const { out, n } = rewrite(`const ye=${player};const i=${stage};const c=${inline};`, { cdn: 'https://media.example.org' });
  assert.equal(n, 3);
  assert.doesNotMatch(out, /releases\/download\/\$\{/);
  assert.doesNotThrow(() => new Function(out));
  assert.equal(fn(rewrite(player, { cdn: 'https://media.example.org' }).out)('o/cern_outreach_talks', 'videos-x'),
    'https://media.example.org/cern_outreach_talks/videos-x');
  assert.equal(fn(rewrite(inline, { cdn: 'https://media.example.org' }).out)('o/talks', 't', { src: 'a.mp4' }),
    'https://media.example.org/talks/t/a.mp4');
});

test('--repos: listed repos go to the CDN, others keep GitHub; a second run changes nothing', () => {
  const { out } = rewrite(stage, { cdn: 'https://media.example.org/', repos: ['o/cern_outreach_talks'] });
  assert.equal(fn(out)('o/cern_outreach_talks', 't'), 'https://media.example.org/cern_outreach_talks/t');
  assert.equal(fn(out)('o/slidev-videos', 'videos-shared'), 'https://github.com/o/slidev-videos/releases/download/videos-shared');
  assert.equal(rewrite(out, { cdn: 'https://media.example.org' }).n, 0);
});

import { mkdtempSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { rewriteDir } from '../docs/cloudflare/rewrite-release-urls.mjs';

const site = (files) => {
  const d = mkdtempSync(join(tmpdir(), 'rw-'));
  mkdirSync(join(d, 'assets'));
  for (const [n, s] of Object.entries(files)) writeFileSync(join(d, 'assets', n), s);
  return d;
};
const CDN = 'https://media.example.org';

test('(review 1) without --drop-github nothing is rewritten: an old engine has one remote tier per release, and GitHub stays it', () => {
  const d = site({ 'a.js': `export const ye=${player};` });
  const r = rewriteDir(d, { cdn: CDN });
  assert.equal(r.exit, 0);
  assert.equal(r.rewritten, 0);
  assert.equal(r.found, 1);
  assert.match(r.lines.join('\n'), /--drop-github/);
  assert.equal(readFileSync(join(d, 'assets', 'a.js'), 'utf8'), `export const ye=${player};`);
});

test('(review 1) a CDN-aware build (sources.js, plateRemotes) is never rewritten: it is set at build time', () => {
  const aware = `const e=${player};function g(c,o){return o.VITE_VIDEO_GITHUB!=="0"}export{e,g};`;
  const d = site({ 'new.js': aware, 'old.js': `export const i=${stage};` });
  const r = rewriteDir(d, { cdn: CDN, dropGithub: true });
  assert.equal(readFileSync(join(d, 'assets', 'new.js'), 'utf8'), aware);
  assert.notEqual(readFileSync(join(d, 'assets', 'old.js'), 'utf8'), `export const i=${stage};`);
  assert.equal(r.rewritten, 1);
  assert.match(r.lines.join('\n'), /new\.js.*CDN-aware/);
  assert.equal(r.exit, 0);
});

test('(review 8) a second run, or a site with no template, is exit 0 with a note', () => {
  const d = site({ 'old.js': `export const i=${stage};` });
  assert.equal(rewriteDir(d, { cdn: CDN, dropGithub: true }).exit, 0);
  const again = rewriteDir(d, { cdn: CDN, dropGithub: true });
  assert.equal(again.exit, 0);
  assert.equal(again.rewritten, 0);
  assert.equal(rewriteDir(site({ 'x.js': 'export const a=1;' }), { cdn: CDN, dropGithub: true }).exit, 0);
});

test('(review 9) a rewrite that would not parse is refused and nothing is written', () => {
  const good = `export const i=${stage};`;
  const bad = 'export const t="see https://github.com/${o}/releases/download/${t} for the files";';
  const d = site({ 'good.js': good, 'bad.js': bad });
  const r = rewriteDir(d, { cdn: CDN, dropGithub: true });
  assert.equal(r.exit, 1);
  assert.equal(r.rewritten, 0);
  assert.match(r.lines.join('\n'), /bad\.js/);
  assert.equal(readFileSync(join(d, 'assets', 'good.js'), 'utf8'), good, 'all or nothing');
  assert.equal(readFileSync(join(d, 'assets', 'bad.js'), 'utf8'), bad);
});

import { spawnSync } from 'node:child_process';
const CLI = new URL('../docs/cloudflare/rewrite-release-urls.mjs', import.meta.url).pathname;
const cli = (...a) => spawnSync(process.execPath, [CLI, ...a], { encoding: 'utf8' });

test('(second review 8) the CLI refuses an unknown flag, --repos without a value and a missing directory (exit 2)', () => {
  const d = site({ 'old.js': `export const i=${stage};` });
  assert.equal(cli(d, '--cdn', CDN, '--drop-gitub').status, 2);
  assert.equal(cli(d, '--cdn', CDN, '--drop-github', '--repos').status, 2);
  assert.equal(cli(d, '--cdn', CDN, '--drop-github', '--repos', '--check').status, 2);
  assert.equal(cli(join(d, 'nowhere'), '--cdn', CDN).status, 2);
  assert.equal(readFileSync(join(d, 'assets', 'old.js'), 'utf8'), `export const i=${stage};`);
  assert.equal(cli(d, '--cdn', CDN, '--drop-github', '--check').status, 0);
});

test('(second review 8) --repos matches the repository name in any case', () => {
  const { out } = rewrite(stage, { cdn: CDN, repos: ['mindaugassarpis/CERN_OUTREACH_TALKS'] });
  assert.equal(fn(out)('MindaugasSarpis/cern_outreach_talks', 't'), `${CDN}/cern_outreach_talks/t`);
  assert.equal(fn(out)('o/slidev-videos', 'v'), 'https://github.com/o/slidev-videos/releases/download/v');
});

test('(third look G) --repos with an empty list, a bad name, or given twice is refused', () => {
  const d = site({ 'old.js': `export const i=${stage};` });
  for (const v of [',', ' ', 'justaname']) assert.equal(cli(d, '--cdn', CDN, '--drop-github', '--repos', v).status, 2, v);
  assert.equal(cli(d, '--cdn', CDN, '--drop-github', '--repos', 'o/a', '--repos', 'o/b').status, 2);
  assert.equal(readFileSync(join(d, 'assets', 'old.js'), 'utf8'), `export const i=${stage};`);
});
