#!/usr/bin/env node
/**
 * build-landing.mjs — build the landing enhancement bundle (Vite) and emit the
 * landing page: <out>/assets/* + <out>/index.html + <out>/404.html.
 * Used by build-all.mjs (normal builds) and qa-all.mjs (landing smoke test).
 *
 * Standalone: node scripts/build-landing.mjs [--out dist] [--base <prefix>] [--edition 2027] (default: the one edition of course.yml `editions`)
 */
import { readFile, mkdir, cp } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { genLanding } from './gen-landing.mjs';
import { ROOT, MANIFEST, LANDING, ONE_EDITION } from './root.mjs';


// A course without landing/vite.config.mjs gets the package's plain list (no build step).
const DEFAULT_ASSETS = join(dirname(fileURLToPath(import.meta.url)), 'landing-default');

export async function buildLanding(outDir, prefix = '') {
  await mkdir(join(outDir, 'assets'), { recursive: true });
  if (existsSync(join(LANDING, 'vite.config.mjs'))) {
    const r = spawnSync('pnpm', ['exec', 'vite', 'build', '--config', join(LANDING, 'vite.config.mjs')],
      { cwd: ROOT, stdio: 'inherit' });
    if (r.status !== 0) throw new Error('vite build (landing) failed');
    await cp(join(LANDING, 'dist-assets', 'assets'), join(outDir, 'assets'),
      { recursive: true, filter: (src) => !src.endsWith('.woff') });
  } else {
    await cp(DEFAULT_ASSETS, join(outDir, 'assets'), { recursive: true });
  }
  // Social-preview image (committed, generated from a hero screenshot).
  const og = join(LANDING, 'og.png');
  if (existsSync(og)) await cp(og, join(outDir, 'assets', 'og.png'));
  return genLanding(JSON.parse(await readFile(MANIFEST, 'utf8')), outDir, prefix);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2);
  const opt = (n, d) => { const i = argv.indexOf(n); return i > -1 ? argv[i + 1] : d; };
  const out = resolve(ROOT, opt('--out', 'dist')), base = opt('--base', ''), edition = opt('--edition', ONE_EDITION);
  let p = await buildLanding(out, base);
  // the list of one edition, as build-all.mjs --edition writes it
  if (edition) {
    const m = JSON.parse(await readFile(MANIFEST, 'utf8'));
    p = await genLanding({ ...m, decks: m.decks.filter((d) => String(d.edition) === edition).map((d) => ({ ...d, draft: false, allOnly: false })) }, out, base, { edition });
  }
  console.log(`Landing → ${p}`);
}
