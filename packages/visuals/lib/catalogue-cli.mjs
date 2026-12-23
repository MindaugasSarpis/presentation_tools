// `visuals catalogue …`: list, search, show, build. Reads shots, sounds, units and the talks' manifests;
// writes only in `build` (catalogue/ and the cache).
import { collect, search, oneLine, detail } from './catalogue.mjs';
import { build, counts } from './catalogue-build.mjs';

export function main(args, say, fail, { root } = {}) {
  const [sub = 'list', ...rest] = args;
  const words = rest.filter((a) => !a.startsWith('--'));
  if (sub === 'build') {
    if (root) return fail(`catalogue build writes the package's catalogue/: run it without --root (list, search and show read ${root})`, 2);
    const i = rest.indexOf('--fetch');
    const fetch = rest.includes('--no-fetch') ? 'none' : i >= 0 ? rest[i + 1] : 'curated';
    if (!['none', 'curated', 'all'].includes(fetch)) return fail('--fetch is curated or all');
    const r = build({ fetch });
    say(`catalogue: ${r.index.entries.length} entries (${Object.entries(r.index.counts).map(([k, v]) => `${k} ${v}`).join(', ')})`);
    say(`fetched: ${r.fetched.length ? r.fetched.join(', ') : 'nothing'}`);
    if (r.skipped.length) say(`no clip file for a still (${r.skipped.length}): run with --fetch all to fetch them`);
    if (r.big.length) say(`thumbnails over 60 KB, kept in the cache only: ${r.big.join(', ')}`);
    for (const p of r.problems) say(`problem: ${p}`);
    return r.problems.length ? 1 : 0;
  }
  const { entries } = collect(root ? { root, talks: false } : {});
  if (sub === 'list') {
    const type = words[0];
    for (const e of entries) if (!type || e.type === type || e.kind === type) say(oneLine(e));
    say(`${entries.length} entries: ${Object.entries(counts(entries)).map(([k, v]) => `${k} ${v}`).join(', ')}`);
    return 0;
  }
  if (sub === 'search') {
    if (!words.length) return fail('catalogue search WORDS');
    const hits = search(entries, words);
    for (const e of hits) say(oneLine(e));
    say(`${hits.length} of ${entries.length}`);
    return hits.length ? 0 : 1;
  }
  if (sub === 'show') {
    const q = words[0];
    if (!q) return fail('catalogue show ID');
    const hit = entries.find((e) => e.id === q) || entries.filter((e) => e.id.replace(/^\w+:/, '') === q || e.file === q);
    const list = [].concat(hit || []);
    if (!list.length) return fail(`no entry '${q}' (visuals catalogue search WORDS)`);
    for (const e of list) say(detail(e));
    return 0;
  }
  return fail(`unknown catalogue verb '${sub}': list, search WORDS, show ID, build`, 2);
}
