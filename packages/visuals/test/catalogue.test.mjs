// The catalogue: list, search, the curated list and the index schema. No network, no fetch, no ffmpeg:
// the talks' manifests are read from a throwaway git repo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseToml, collect, search, loadAccepted, mergeAccepted, indexProblems, talkClips, oneLine, detail, playerSrcs, tagAttrs } from '../lib/catalogue.mjs';
import { html, counts } from '../lib/catalogue-build.mjs';
import { ROOT, loadVisuals } from '../lib/manifest.mjs';

const sh = (cwd, ...a) => { const r = spawnSync('git', ['-C', cwd, ...a], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); };
function fakeTalks(deck = '<VideoPlayer src="lib_clip.mp4" />\n<VideoPlayer src="finale_x.mp4" />\n') {
  const repo = mkdtempSync(join(tmpdir(), 'cat-'));
  sh(repo, 'init', '-q', '-b', 'main');
  const d = join(repo, 'talks', '2026_01_01_Demo');
  mkdirSync(join(d, 'videos'), { recursive: true });
  writeFileSync(join(d, 'videos.toml'), '[defaults]\nrelease_tag = "videos-2026-01-01-demo"\n');
  writeFileSync(join(d, 'videos', 'manifest.toml'), `# c\n[defaults]\n[[videos]]\nname = "finale_x.mp4"\nprofile = "remux"\nused_in = ["deck"]\nnotes = """\\\nA finale,\\\n 12 s. © Someone."""\n\n[[videos]]\nname = "01-plate.mp4"\nnotes = "a plate"\n`);
  writeFileSync(join(d, 'deck.md'), deck);
  sh(repo, 'add', '-A'); sh(repo, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '-q', '-m', 'x');
  sh(repo, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
  return repo;
}

test('the toml reader keeps strings, continuations and arrays', () => {
  const t = parseToml('[[videos]]\nname = "a.mp4"\nused_in = ["deck", "slide 3"]\ngenerated = true\nnotes = """\\\nOne \\\n two"""\n');
  assert.equal(t.videos[0].name, 'a.mp4'); assert.deepEqual(t.videos[0].used_in, ['deck', 'slide 3']);
  assert.equal(t.videos[0].generated, true); assert.equal(t.videos[0].notes, 'One two');
});

test('clips: manifest entries with release and talks, library clips from the deck, no plates', () => {
  const { clips } = talkClips(fakeTalks(), 'origin/main');
  const names = clips.map((c) => c.name);
  assert.deepEqual(names, ['finale_x.mp4', 'lib_clip.mp4']);
  const f = clips[0];
  assert.deepEqual(f.talks, ['2026_01_01_Demo']); assert.equal(f.releases[0].tag, 'videos-2026-01-01-demo');
  assert.match(f.notes, /A finale,\s*12 s/);
  assert.equal(clips[1].library, true); assert.equal(clips[1].releases[0].tag, 'videos-shared');
});

test('a deck\'s player tags: a credit with a `>` before src, the attribute named src only, a stray quote', () => {
  const credit = 'credit="CERN > ATLAS — © «Le LHC» : l’anneau, Vilniaus universitetas"';
  assert.deepEqual(playerSrcs(`<VideoPlayer ${credit} src="a.mp4" />\n<StageVideoPlayer src='b.mp4' ${credit} />\n<VideoPlayer src=c.mp4 />`), ['a.mp4', 'b.mp4', 'c.mp4']);
  // `:src` and `data-src` are not the file; a src="…" inside another value is text
  assert.deepEqual(playerSrcs('<VideoPlayer :src="clip" /><VideoPlayer data-src="x.mp4" /><VideoPlayer credit=\'see src="y.mp4"\' />'), []);
  // an unquoted value with an apostrophe fails its own tag, not the slides after it
  assert.deepEqual(playerSrcs(`<VideoPlayer src="a.mp4" credit=l'anneau />\n\n---\n\nIt's next.\n\n<VideoPlayer src="b.mp4" />`), ['b.mp4']);
  assert.deepEqual(playerSrcs('<MyVideoPlayer src="z.mp4" />'), []);
  assert.deepEqual(tagAttrs('<VideoPlayer src="a.mp4" hq :volume="0.4" credit="A > B" loop/>'), { src: 'a.mp4', hq: null, ':volume': '0.4', credit: 'A > B', loop: null });
  // one reading a character: an unclosed tag and an unclosed quote over a long deck come back at once
  const t0 = performance.now();
  playerSrcs('<VideoPlayer credit="' + '<VideoPlayer '.repeat(30000)); playerSrcs('<VideoPlayer '.repeat(30000)); playerSrcs(`<VideoPlayer src="a.mp4" credit="${'x'.repeat(400000)} />`);
  assert.ok(performance.now() - t0 < 1000);
});

test('clips: a library clip whose tag has a credit with a `>` before its src is found', () => {
  const { clips } = talkClips(fakeTalks('<VideoPlayer credit="CERN > ATLAS" src="lib_clip.mp4" />\n<VideoPlayer :src="bound" data-src="no.mp4" />\n'), 'origin/main');
  assert.deepEqual(clips.map((c) => c.name), ['finale_x.mp4', 'lib_clip.mp4']);
  assert.equal(clips[1].library, true);
});

const index = collect({ talks: false });

test('units: every visual.json is an entry with version, kind, licence and its goldens', () => {
  const units = index.entries.filter((e) => e.type === 'unit');
  assert.equal(units.length, loadVisuals(ROOT, { kind: 'all' }).length);
  const pq = units.find((e) => e.id === 'pentaquark');
  assert.equal(pq.kind, 'stage'); assert.ok(pq.version); assert.ok(pq.licence); assert.ok(pq.goldens.includes('cover.png'));
  assert.ok(pq.budget.grains > 0); assert.ok(pq.usedBy.length);
});

test('search: every word must match; id and title outrank notes; no match is empty', () => {
  const hits = search(index.entries, ['pet']);
  assert.ok(hits.some((e) => e.id === 'pet-ring') && hits.some((e) => e.id === 'pet-scanner'));
  assert.deepEqual(search(index.entries, ['pet', 'zzzznope']), []);
  assert.equal(search(index.entries, ['PET-RING'])[0].id, 'pet-ring');
  assert.match(oneLine(hits[0]), /\[/); assert.match(detail(hits[0]), /licence:/);
});

test('accepted.yaml: the finale takes and the boom versions, each with a status and a date', () => {
  const acc = loadAccepted();
  const files = acc.map((a) => a.file);
  for (const n of ['lhcb_to_fcc2.mp4', 'lhcb_to_fcc3.mp4', 'lhcb_to_fcc4.mp4', 'lhcb_to_fcc5.mp4', 'lhcb_to_fcc6.mp4', 'starfire_lhcb.m4a']) assert.ok(files.includes(n), n);
  assert.ok(files.filter((f) => f.startsWith('lhcb_boom@')).length >= 3);
  for (const a of acc) { assert.ok(['accepted', 'superseded', 'current'].includes(a.status), a.file); assert.match(String(a.date), /^\d{4}-\d\d-\d\d$/); assert.ok(a.note, a.file); }
  const merged = mergeAccepted([{ id: 'clip:lhcb_to_fcc6.mp4', type: 'clip', file: 'lhcb_to_fcc6.mp4', tags: ['clip'], usedBy: ['x'], releases: [], notes: 'manifest note', title: 't' }], acc);
  const e = merged.find((m) => m.id === 'clip:lhcb_to_fcc6.mp4');
  assert.equal(e.status, 'accepted'); assert.ok(e.usedBy.includes('x') && e.usedBy.includes('2026_12_21_LPPM')); assert.match(e.notes, /manifest note/);
});

test('the index schema: required fields, licence on every entry, unique ids; the html carries every entry', () => {
  const full = { schema: 1, entries: index.entries.map(({ dir, thumbSource, ...e }) => e) };
  mergeAccepted(full.entries, loadAccepted());
  assert.deepEqual(indexProblems(full), []);
  assert.ok(indexProblems({ schema: 1, entries: [{ id: 'a', type: 'unit' }] }).length);
  const page = html({ ...full, counts: counts(full.entries) });
  assert.equal((page.match(/<article /g) || []).length, full.entries.length);
  assert.match(page, /licence: /); assert.ok(!/<script>[^]*<script>/.test(page));
});

test('shots and sounds folders are read when they exist and ignored when not', () => {
  const root = mkdtempSync(join(tmpdir(), 'cat-root-'));
  mkdirSync(join(root, 'shots', 'finale'), { recursive: true }); mkdirSync(join(root, 'sounds', 'boom'), { recursive: true });
  writeFileSync(join(root, 'shots', 'finale', 'shot.yaml'), 'id: finale\ntitle: The finale\nlicence: MIT\ntags: [lppm]\n');
  writeFileSync(join(root, 'sounds', 'boom', 'sound.yaml'), 'title: A boom\nlicence: MIT\n');
  const e = collect({ root, talks: false, acceptedFile: join(root, 'none.yaml') }).entries;
  assert.deepEqual(e.map((x) => `${x.type}:${x.id}`), ['shot:finale', 'sound:boom']);
  assert.deepEqual(collect({ root: mkdtempSync(join(tmpdir(), 'cat-empty-')), talks: false, acceptedFile: '/nonexistent' }).entries, []);
});
