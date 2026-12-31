// node --test test/   — slidev-stage-check over a deck that is mostly `src:` includes (the CERN course's
// generated entries, 31 Dec 2026: deck.01-…md holds a headmatter and two `src:` lines, and the check said
// "0 pose(s) and 0 stop(s) resolve" and passed). The check reads the slides as Slidev loads them
// (@slidev/parser fs.ts load()), and a deck with no slide at all fails.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { main } from '../bin/check.mjs';

const DIR = fileURLToPath(new URL('./fixtures/src-deck/', import.meta.url));

// main(--json) with its stdout caught: [exit code, the report]
function check(deck) {
  const out = [], log = console.log, err = console.error;
  console.log = (s) => out.push(String(s));
  console.error = () => {};
  try {
    const code = main([DIR, '--deck', deck, '--json']);
    return [code, JSON.parse(out.join('\n'))];
  } finally { console.log = log; console.error = err; }
}

test('a generated entry: the check reads the slides its src: lines pull in, as Slidev does', () => {
  const [code, r] = check('deck.gen.md');
  // opening 1, part 1 + its nested sub/inner.md 2 (the hidden one dropped), plain.md 3 (each taking the including
  // slide's `space: { at: hub }`), two.md#2 1
  assert.equal(r.stats.slides, 8);
  assert.equal(r.stats.poses, 7);
  assert.equal(r.stats.stops, 4);
  assert.deepEqual(r.problems.filter((p) => p.level === 'error'), []);   // two.md's first slide and inner's hidden one name `nowhere`: not taken
  assert.equal(code, 0);
});

test('a deck in which no slide was found fails, and says why', () => {
  // its only include names no file
  const [code, r] = check('deck.empty.md');
  assert.equal(code, 1);
  assert.equal(r.ok, false);
  const codes = r.problems.map((p) => p.code);
  assert.ok(codes.includes('no-slides'), codes.join(', '));
  assert.ok(codes.includes('missing-page'), codes.join(', '));
  assert.match(r.problems.find((p) => p.code === 'missing-page').msg, /src: \.\/pages\/gone\.md names no file \(pages\/gone\.md\)/);
  // every slide hidden or disabled, the including ones with what they pull in
  const [hidden, h] = check('deck.hidden.md');
  assert.equal(hidden, 1);
  assert.deepEqual(h.problems.map((p) => p.code), ['no-slides']);
  assert.equal(h.stats.slides, 0);
});

test('an include that includes itself again is an error, and the slides before the loop still count', () => {
  const [code, r] = check('deck.loop.md');
  assert.equal(code, 1);
  const loop = r.problems.find((p) => p.code === 'page-loop');
  assert.ok(loop, JSON.stringify(r.problems));
  assert.equal(loop.file, 'pages/loop-b.md');
  assert.match(loop.msg, /the deck → pages\/loop-a\.md → pages\/loop-b\.md → pages\/loop-a\.md/);
  assert.equal(r.stats.slides, 2);   // Loop A, Loop B
  assert.equal(r.stats.poses, 1);
});

test('loadDeck: frontmatter merged outermost-first, each slide naming its file and line', async () => {
  const { loadDeck } = await import('../bin/check.mjs');
  const d = loadDeck(`${DIR}deck.gen.md`);
  assert.deepEqual(d.errors, []);
  assert.deepEqual(d.slides.map((s) => s.file), ['pages/opening.md', 'pages/part.md', 'pages/sub/inner.md', 'pages/sub/inner.md', 'pages/plain.md', 'pages/plain.md', 'pages/plain.md', 'pages/two.md']);
  assert.deepEqual(d.slides.map((s) => s.no), [1, 2, 3, 4, 5, 6, 7, 8]);
  // the headmatter is the entry's own first frontmatter; Slidev merges it over the first slide it pulls in
  assert.equal(d.head.src, './pages/opening.md');
  assert.equal(d.slides[0].fm.stage.space, 'data/space.json');
  assert.equal(d.slides[0].fm.src, undefined);
  // the including slide's `space:` replaces the included slide's whole (a shallow merge, as Slidev's)
  assert.deepEqual(d.slides[4].fm.space, { at: 'hub' });
  assert.equal(d.slides[7].line, 7);          // two.md's second slide opens on its line 7
  assert.equal(d.files.length, 6);            // the entry and five pages, each read once
  assert.equal(d.files[0].file, null);
});

// A tag is named by the slide whose text holds it, in its own file: pages/tags.md is taken as #2 (deck slide 1),
// then as #1-3 (slides 5 and 6, its third slide hidden by `hide: 1`); its fourth no range takes. The headmatter's
// own problems are at its line in the entry, though its slide is an included one.
test('tags in an included page: the deck slide they show on, the page and its line; none from slides Slidev never shows', () => {
  const [code, r] = check('deck.tags.md');
  assert.equal(code, 1);
  assert.equal(r.stats.slides, 6);
  const bad = r.problems.filter((p) => p.code === 'bad-prop').map((p) => [p.slide, p.file, p.line, /not '([\w-]+)'/.exec(p.msg)[1]]);
  assert.deepEqual(bad, [[1, 'pages/tags.md', 13, 'second-bad'], [5, 'pages/tags.md', 7, 'first-bad'], [6, 'pages/tags.md', 13, 'second-bad']]);
  const key = r.problems.find((p) => p.code === 'unknown-key');
  assert.deepEqual([key.slide, key.line, key.file], [1, 1, undefined]);
});

test('a slide is hidden on any true hide or disabled, as Slidev reads them', async () => {
  const { deckSlides } = await import('../bin/check.mjs');
  const deck = '---\ntheme: x\n---\n# a\n---\nhide: 1\n---\n# b\n---\ndisabled: yes\n---\n# c\n---\nhide: false\n---\n# d\n';
  assert.deepEqual(deckSlides(deck).map((s) => s.body.trim()), ['# a', '# d']);
});
