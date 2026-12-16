// rc.4 (MasterTalk's review): without WebGL2 the stage asked for NN-plate.mp4 for every slide in its window,
// clip slides included: a slide a full-bleed clip covers downloaded a plate (a stale 17 MB one, after a
// slide was inserted) and played it hidden under the clip. A slide whose clip covers it asks for no plate:
// what tells is the same as what rests the world (a <VideoPlayer> that fills the slide, fit cover; and
// slidev-videos:cover on the slide on screen). Fake documents and source reads (the requests: the venue suite).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { clipCovers } from '../stage/fallback.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

function doc(pages) {
  // pages: { no: [fit, …] } (one entry a <VideoPlayer> on that slide; null: a player without the mark, an older addon)
  const players = (fits) => fits.map((f) => ({ fit: f }));
  return {
    querySelector(q) {
      const m = q.match(/^\.slidev-page-(\d+)$/);
      if (!m || !(m[1] in pages)) return null;
      const list = players(pages[m[1]]);
      return { querySelector: (sel) => (sel === '.video-player:not([data-video-fit="contain"])' ? list.find((p) => p.fit !== 'contain') || null
        : sel === '.slidev-layout, .video-player' ? (pages[m[1]].drawn === false ? null : {}) : null) };
    },
  };
}

test('clipCovers: true on a slide a clip fills, false on one without (or with a letterboxed clip), null before its page is in', () => {
  const undrawn = Object.assign([], { drawn: false });
  const d = doc({ 2: [], 3: ['cover'], 4: ['contain'], 5: [null], 6: ['contain', 'cover'], 8: undrawn });
  assert.equal(clipCovers(2, d), false);
  assert.equal(clipCovers(3, d), true);
  assert.equal(clipCovers(4, d), false);
  assert.equal(clipCovers(5, d), true, 'a player without the mark is the default fit, cover');
  assert.equal(clipCovers(6, d), true);
  assert.equal(clipCovers(7, d), null, 'not mounted yet: unknown');
  assert.equal(clipCovers(8, d), null, 'its page in, its slide not drawn yet (an async component): unknown');
});

test('the player marks its fit on its root, for the stage to read', () => {
  assert.match(read('../../../components/VideoPlayer.vue'), /class="video-player"[^>]*:data-video-fit="effFit"/);
});

test('StagePlate asks for no plate where a clip covers the slide, and waits to know before it asks', () => {
  const src = read('../components/StagePlate.vue');
  assert.match(src, /import \{[^}]*clipCovers[^}]*\} from '\.\.\/stage\/fallback\.js'/);
  // a slide in the window is asked for only once its page has drawn with no covering clip (or after a wait)
  // (rc.5: plateSlots, stage/fallback.js; the wait is per slide and sticks: takeover-rc5.test.mjs)
  assert.match(src, /plateSlots\(windowOf\(\), \{ dead, urls: \(n\) => urlsOf\(\{ no: n, k: 0 \}\), clipOf, past \}\)/);   // the rule without a plate index
  assert.match(read('../stage/fallback.js'), /!dead\[n\] && urls\(n\)\.length && \(clipOf\(n\) === false \|\| \(clipOf\(n\) === null && !!past\[n\]\)\)/);
  // a covering clip (its page's player, whose fit the cover signal carries): given up as a missing plate is, never requested
  // (with an index: a slide it does not list, at once, E16)
  assert.match(src, /if \(dead\[n\]\) continue\n\s+if \(ix \? plateFor\(ix, n, 0\) == null \|\| clipOf\(n\) === true \|\| indexStale\(ix, n, deckWorld\) : clipOf\(n\) === true\) \{ dead\[n\] = true; emit\('exhausted', n\) \}/);   // with an index the clip still vetoes (review L2)
});

test('the venue suite checks it under no-webgl2: no request for slides 3 and 5 (clips), slide 4\'s plate asked for', () => {
  assert.match(read('../scripts/venue.mjs'), /scenario\('plates-skip-clip-slides'/);
});

// After the rc.9 review's merge the venue suite once found slide 16's plate never asked for (no-webgl2-click-plate:
// state none for 10 s). StagePlate's page observer recomputed the slots only while some slide in its window still read
// null (page not drawn) at the mutation. When `slots` last read a slide as null and the mutation that drew its layout
// was the next one, the slide already read false there: nothing was recomputed, and the late timer marks only pages
// still null, so the slide stayed out for good. Now it recomputes when a slide's page reads otherwise than `slots` last
// read it (pagesMoved).
test('the page observer recomputes when a page drawn since the last read (null → false), not only while one is null', async () => {
  const { pagesMoved } = await import('../stage/fallback.js');
  const now = (m) => (n) => m[n];
  // the race: read null, then drawn (false) by the next mutation; the old rule (some page still null) said no
  assert.equal(pagesMoved([15, 16], { dead: {}, seen: { 16: null }, now: now({ 15: false, 16: false }) }), true);
  assert.equal([15, 16].some((n) => now({ 15: false, 16: false })(n) === null), false, 'the old rule missed it');
  // drawn with a clip, a page gone again: changes too
  assert.equal(pagesMoved([16], { dead: {}, seen: { 16: null }, now: now({ 16: true }) }), true);
  assert.equal(pagesMoved([16], { dead: {}, seen: { 16: false }, now: now({ 16: null }) }), true);
  // nothing new: no recompute (a page never drawn is the late timer's)
  assert.equal(pagesMoved([15, 16], { dead: {}, seen: { 15: false, 16: null }, now: now({ 15: false, 16: null }) }), false);
  // a slide given up, or never read by the slots (not in the index): not watched
  assert.equal(pagesMoved([16], { dead: { 16: true }, seen: { 16: null }, now: now({ 16: false }) }), false);
  assert.equal(pagesMoved([17], { dead: {}, seen: {}, now: now({ 17: false }) }), false);
  // StagePlate keeps what clipOf last read and asks pagesMoved
  const src = read('../components/StagePlate.vue');
  assert.match(src, /const clipOf = \(n\) => \{ pages\.value; const v = clipCovers\(n\); seenPages\[n\] = v; return v \}/);
  assert.match(src, /if \(pagesRaf \|\| !pagesMoved\(windowOf\(\), \{ dead, seen: seenPages, now: clipCovers \}\)\) return/);
});
