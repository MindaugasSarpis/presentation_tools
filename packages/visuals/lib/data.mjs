// The visuals' data files, kept out of git: each visual.json's `data` names its
// files with the release they are on and their sha256. They are fetched at dev and
// build time (under Node: a browser cannot fetch a release asset), checked against
// the pin, cached, and served or emitted at visual-data/<file>. The same scheme as
// slidev-addon-stage's stage/data.mjs (geometry-lhcb), over the library's manifests.
//
// Which files a deck gets: this version's files of every visual whose builder type
// the deck names (`type: lis-module`), and any file, of any published version, it
// names as visual-data/<file>. Where it looks: the markdown at the deck's root (not
// CLAUDE.md or README.md: notes are not slides), the JSON under public/ (two levels
// deep), and setup/ (a type registered or placed from code). The dev server serves
// only what that finds, so dev and the build agree.
//
// The cache: $SLIDEV_VISUALS_CACHE, else $XDG_CACHE_HOME/slidev-visuals, else
// ~/.cache/slidev-visuals, a file stored as <sha256[0:16]>-<file>. `visuals bake`
// writes there too, so a fresh bake previews before it is published. A file that
// cannot be found or does not match fails the build, naming it and the cache.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { loadVisuals, dataFiles } from './manifest.mjs';

export const RELEASE = 'https://github.com/MindaugasSarpis/slidev-videos/releases/download';
export const PREFIX = 'visual-data/';

export const cacheDir = (env = process.env) =>
  env.SLIDEV_VISUALS_CACHE || join(env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'slidev-visuals');
export const sha = (buf) => createHash('sha256').update(buf).digest('hex');
export const cachedName = (file, sha256) => `${sha256.slice(0, 16)}-${file}`;

// The files a deck uses, from its markdown and the JSON under public/ (two levels deep).
export function usedFiles(root, visuals = loadVisuals()) {
  const files = dataFiles(visuals);
  const byType = new Map();
  for (const v of visuals) for (const b of v.builders || []) byType.set(b, Object.keys(v.data || {}));   // this version's
  const found = new Set();
  const types = /["']?type["']?\s*:\s*["']?([a-z][a-z0-9-]*)["']?/g;
  const named = /visual-data\/([\w.-]+)/g;
  const scan = (text) => {
    for (const m of text.matchAll(types)) for (const f of byType.get(m[1]) || []) found.add(f);
    for (const m of text.matchAll(named)) if (files[m[1]]) found.add(m[1]);
  };
  const walk = (dir, depth) => {
    let names = [];
    try { names = readdirSync(dir); } catch { return; }
    for (const n of names) {
      if (n === 'node_modules' || n.startsWith('.')) continue;
      const p = join(dir, n);
      let st; try { st = statSync(p); } catch { continue; }
      if (st.isDirectory()) { if (depth > 0) walk(p, depth - 1); }
      else if (/\.json$/.test(n) && st.size < 5e6) scan(readFileSync(p, 'utf8'));
    }
  };
  const ls = (d) => { try { return readdirSync(d); } catch { return []; } };
  for (const n of ls(root)) if (/\.md$/.test(n) && !['readme.md', 'CLAUDE.md'.toLowerCase()].includes(n.toLowerCase())) scan(readFileSync(join(root, n), 'utf8'));
  walk(join(root, 'public'), 2);
  for (const n of ls(join(root, 'setup'))) if (/\.(ts|js|mjs|vue)$/.test(n)) scan(readFileSync(join(root, 'setup', n), 'utf8'));
  return [...found].sort();
}

// The file's bytes from the cache, fetching it first if need be. Throws a clear error.
export async function ensure(file, { files = dataFiles(), dir = cacheDir(), fetchImpl = globalThis.fetch, base = RELEASE, tries = 2 } = {}) {
  const meta = files[file];
  if (!meta) throw new Error(`slidev-addon-visuals: no data file named ${file}`);
  const path = join(dir, cachedName(file, meta.sha256));
  if (existsSync(path)) {
    const buf = readFileSync(path);
    if (sha(buf) === meta.sha256) return buf;
  }
  const url = `${base}/${meta.release}/${file}`;
  let why = '';
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetchImpl(url, { redirect: 'follow', signal: AbortSignal.timeout(120000) });
      if (!r.ok) { why = `HTTP ${r.status}`; continue; }
      const buf = Buffer.from(await r.arrayBuffer());
      const got = sha(buf);
      if (got !== meta.sha256) { why = `sha256 ${got.slice(0, 12)}…, pinned ${meta.sha256.slice(0, 12)}…`; continue; }
      mkdirSync(dir, { recursive: true });
      writeFileSync(path + '.part', buf); renameSync(path + '.part', path);
      return buf;
    } catch (e) { why = e?.message || String(e); }
  }
  throw new Error(`slidev-addon-visuals: could not get ${file} of visual ${meta.visual} (${why}) from ${url}. ` +
    `The cache is ${dir}: run a build once with the network on, bake it (visuals bake ${meta.visual}), ` +
    `or put the file there as ${cachedName(file, meta.sha256)}.`);
}

// Put bytes into the cache under their pin (the bake's output, before it is published).
export function store(file, buf, dir = cacheDir()) {
  mkdirSync(dir, { recursive: true });
  const path = join(dir, cachedName(file, sha(buf)));
  writeFileSync(path + '.part', buf); renameSync(path + '.part', path);
  return path;
}

// The vite plugin: fetch what the deck uses before the build; serve it in dev; emit
// it into the build at visual-data/.
export function visualData() {
  let root = process.cwd(), base = '/', files = [], bytes = new Map();
  const load = async () => {
    files = usedFiles(root);
    for (const f of files) if (!bytes.has(f)) bytes.set(f, await ensure(f));
  };
  return {
    name: 'slidev-addon-visuals:data',
    configResolved(c) { root = c.root || root; base = c.base || '/'; },
    async buildStart() { await load(); },
    configureServer(server) {
      const prefix = (base.endsWith('/') ? base : base + '/') + PREFIX;
      server.middlewares.use(async (req, res, next) => {
        const url = (req.url || '').split('?')[0];
        if (!url.startsWith(prefix) && !url.startsWith('/' + PREFIX)) return next();
        const f = decodeURIComponent(url.slice(url.lastIndexOf('/') + 1));
        if (!dataFiles()[f]) return next();
        if (!usedFiles(root).includes(f)) {   // what a build would not carry is not served in dev either
          res.statusCode = 404;
          res.end(`slidev-addon-visuals: ${f} is not used by this deck as the build sees it (name its type in the deck's markdown, public/ JSON or setup/, or write visual-data/${f})`);
          return;
        }
        try {
          const buf = bytes.get(f) || await ensure(f);
          bytes.set(f, buf);
          res.setHeader('Content-Type', /\.json$/.test(f) ? 'application/json' : f.endsWith('.txt') ? 'text/plain; charset=utf-8' : 'application/octet-stream');
          res.end(buf);
        } catch (e) { res.statusCode = 502; res.end(String(e.message || e)); server.config.logger.error(String(e.message || e)); }
      });
    },
    generateBundle() {
      for (const f of files) this.emitFile({ type: 'asset', fileName: PREFIX + f, source: bytes.get(f) });
    },
  };
}
