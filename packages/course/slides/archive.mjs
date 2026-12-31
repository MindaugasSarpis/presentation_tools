#!/usr/bin/env node
/**
 * archive.mjs (`course site archive`): a frozen part of the site (course.yml
 * site.frozen) as one archive, built once: the part at the root (an old edition)
 * or one at a folder (`at:`). Each part names its release, its asset and the
 * file with its SHA-256 (`release`, `asset`, `sha256`). How the course made its
 * 2026 archive: its docs/site-editions.md.
 *
 *   course site archive pack <site-dir> [--part <name>] [--out <asset>] [--video-base <url>]
 *       a reproducible tar.gz of <site-dir> (sorted names, time 0, owner 0), its SHA-256
 *       written to the part's sha256 file. --video-base <url> first replaces the
 *       address of the videos in every file of <site-dir>, for a move of the videos:
 *       a new archive, a new checksum, a new release asset.
 *   course site archive fetch <dest-dir> [--part <name>] [--file <tar.gz>]
 *       download the release asset (gh, or --file a local copy), check its SHA-256,
 *       unpack it into <dest-dir>.
 *   course site archive verify <site-dir> <archive-dir> [--part <name>] [--own …]
 *       every file of the archive stands in the built site with the same bytes, and no
 *       file of the site outside the archive lies outside the folders --own names.
 *       After the switch of the front page (decks.json `front`, edition-switch.mjs) the
 *       files it changes must have the bytes it gives them, and with the old edition
 *       hidden (decks.json `showPrevious` not true) a part with `hideWithPrevious`
 *       has its pages marked noindex. Exit 1 on the first difference, listing them all.
 */
import { readFile, writeFile, readdir, stat } from 'node:fs/promises';
import { existsSync, mkdirSync, createReadStream } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expected2026, added2026, hiddenFolderPage, SWITCHED, FRONT, OLD } from './edition-switch.mjs';
import { ROOT, SITE, ROOT_PART } from './root.mjs';

const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf(n); return i > -1 ? argv[i + 1] : d; };
// the frozen part (course.yml site.frozen): --part <name>, else the one at the site's root
const PART = opt('--part', '') ? SITE.frozen.find((p) => p.name === opt('--part') || p.edition === opt('--part')) : ROOT_PART;
if (!PART) { console.error(`no frozen part ${opt('--part', '(at the root)')} in course.yml site.frozen`); process.exit(2); }
const SUMFILE = PART.sha256;
const ASSET = PART.asset;
const RELEASE = PART.release;
const REPO = SITE.repo;
const LABEL = PART.edition ? `the ${PART.edition} archive` : `the archive of /${PART.at}/`;
export const VIDEO_BASE_2026 = `https://github.com/${REPO}/releases/download/videos`;
const run = (cmd, args, o = {}) => {
  const r = spawnSync(cmd, args, { stdio: 'inherit', ...o });
  if (r.status !== 0) { console.error(`✗ ${cmd} ${args.join(' ')}`); process.exit(1); }
  return r;
};
const fileSha = (f) => new Promise((ok, no) => {
  const h = createHash('sha256');
  createReadStream(f).on('data', (d) => h.update(d)).on('end', () => ok(h.digest('hex'))).on('error', no);
});

async function* walk(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) yield* walk(p);
    else if (e.isFile()) yield p;
  }
}

async function pack(site, out, videoBase) {
  if (videoBase) {
    let n = 0;
    for await (const f of walk(site)) {
      if (!/\.(js|html|css|json)$/.test(f)) continue;
      const s = await readFile(f, 'utf8');
      if (s.includes(VIDEO_BASE_2026)) { await writeFile(f, s.split(VIDEO_BASE_2026).join(videoBase.replace(/\/$/, ''))); n++; }
    }
    console.log(`videos: ${VIDEO_BASE_2026} → ${videoBase} in ${n} files`);
  }
  // GNU tar: the same tree gives the same bytes (names sorted, times and owners fixed)
  const tar = spawnSync('tar', ['--sort=name', '--mtime=@0', '--owner=0', '--group=0', '--numeric-owner',
    '--format=gnu', '-C', site, '-cf', '-', '.'], { maxBuffer: 4e9 });
  if (tar.status !== 0) { console.error(String(tar.stderr)); process.exit(1); }
  const gz = spawnSync('gzip', ['-n', '-9'], { input: tar.stdout, maxBuffer: 4e9 });
  if (gz.status !== 0) { console.error(String(gz.stderr)); process.exit(1); }
  await writeFile(out, gz.stdout);
  const sum = await fileSha(out);
  await writeFile(SUMFILE, `${sum}  ${ASSET}\n`);
  console.log(`✓ ${out}: ${(gz.stdout.length / 1e6).toFixed(1)} MB, sha256 ${sum} → ${relative(ROOT, SUMFILE)}`);
}

async function fetchArchive(dest, file) {
  const want = (await readFile(SUMFILE, 'utf8')).split(/\s+/)[0];
  if (!file) {
    file = join(dest + '.download', ASSET);
    mkdirSync(dirname(file), { recursive: true });
    if (!existsSync(file)) run('gh', ['release', 'download', RELEASE, '-R', REPO, '-p', ASSET, '-D', dirname(file), '--clobber']);
  }
  const got = await fileSha(file);
  if (got !== want) { console.error(`✗ ${file}: sha256 ${got}, ${relative(ROOT, SUMFILE)} says ${want}`); process.exit(1); }
  mkdirSync(dest, { recursive: true });
  run('tar', ['-xzf', file, '-C', dest]);
  console.log(`✓ ${LABEL} (sha256 ${want.slice(0, 12)}…) unpacked into ${dest}`);
}

async function verify(site, archive, own) {
  if (PART.at) site = join(site, PART.at);
  const P = PART.at ? `/${PART.at}` : '';  // the folder of the part, in messages
  const sw = !PART.at;  // the switch of the front page touches the root part only
  const fails = [];
  let n = 0, switched = 0;
  const inArchive = new Set();
  for await (const f of walk(archive)) {
    const rel = relative(archive, f);
    inArchive.add(rel);
    n++;
    const g = join(site, rel);
    if (!existsSync(g)) { fails.push(`missing  ${P}/${rel}`); continue; }
    const hidden = !sw && PART.hideWithPrevious && rel.endsWith('.html');
    if ((sw && (rel.endsWith('.html') || /^workbook\/sitemap\.xml(\.gz)?$/.test(rel))) || hidden) {
      // an HTML page (or the old workbook's sitemap, emptied while the old edition is hidden): the bytes of the
      // archive, or what the switch of the front page (or the hiding of a frozen folder) makes of them
      const orig = await readFile(f);
      const want = sw ? expected2026(rel, orig, site) : hiddenFolderPage(orig);
      if (want !== orig) switched++;
      if (!want.equals(await readFile(g))) fails.push(`changed  ${P}/${rel}${want !== orig ? ' (not as the switch makes it)' : ''}`);
      continue;
    }
    const [a, b] = await Promise.all([stat(f), stat(g)]);
    if (a.size !== b.size || await fileSha(f) !== await fileSha(g)) fails.push(`changed  ${P}/${rel}`);
  }
  // the files the switch adds (the 2026 front page at /2026/), byte for byte
  const added = sw ? added2026(archive) : {};
  for (const [rel, want] of Object.entries(added)) {
    const g = join(site, rel);
    if (!existsSync(g)) fails.push(`missing  ${P}/${rel}`);
    else if (!want.equals(await readFile(g))) fails.push(`changed  /${rel} (not the old front page as the switch makes it)`);
  }
  let extra = 0;
  for await (const f of walk(site)) {
    const rel = relative(site, f);
    if (inArchive.has(rel) || rel in added) continue;
    extra++;
    if (PART.at || !own.includes(rel.split('/')[0])) fails.push(`outside  /${rel} (not in the archive, not under ${own.map((o) => `/${o}/`).join(' or ')})`);
  }
  if (fails.length) {
    console.error(`✗ ${fails.length} differences from ${LABEL}:\n  ${fails.slice(0, 200).join('\n  ')}${fails.length > 200 ? `\n  … ${fails.length - 200} more` : ''}`);
    process.exit(1);
  }
  console.log(`✓ all ${n} files of ${LABEL} stand in ${site}: ${n - switched} unchanged${!sw && switched ? `, ${switched} pages marked noindex (hidden with ${OLD})` : ''}${sw && SWITCHED ? `, ${switched} as the switch of the front page to ${FRONT} makes them (/, /all/, the workbook's line), and /${OLD}/ the ${OLD} front page` : ''}; the ${extra} other files are under ${own.map((o) => `/${o}/`).join(', ')}`);
}

const [cmd, a, b] = argv.filter((x, i) => !x.startsWith('--') && !(i > 0 && argv[i - 1].startsWith('--')));
if (cmd === 'pack' && a) await pack(resolve(a), resolve(opt('--out', ASSET)), opt('--video-base', ''));
else if (cmd === 'fetch' && a) await fetchArchive(resolve(a), opt('--file', '') && resolve(opt('--file')));
else if (cmd === 'verify' && a && b) await verify(resolve(a), resolve(b), opt('--own', [SITE.edition, ...SITE.frozen.filter((p) => p.at).map((p) => p.at)].join(',')).split(','));
else { console.error('usage: [--part name] pack <site> [--out f] [--video-base url] | fetch <dest> [--file f] | verify <site> <archive> [--own a,b]'); process.exit(2); }
