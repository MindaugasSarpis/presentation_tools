// The clip being watched loads first (rc.8, components/video-dust/buffer.js): the next clips and
// the soundtrack's later tracks wait until it has AHEAD_S s buffered, or the browser stopped
// fetching it of its own accord. MasterTalk's zoom stalled on a 12–20 Mbit/s line under the loads
// beside it (7 Dec 2026).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AHEAD_S, bufferedAhead, hasBuffer, toRanges, videoHasBuffer, BUFFERING_ATTR } from '../components/video-dust/buffer.js';

test('bufferedAhead: the range holding the playhead, from it on', () => {
  assert.equal(bufferedAhead([[0, 20]], 5), 15);
  assert.equal(bufferedAhead([[0, 4], [10, 30]], 12), 18);
  assert.equal(bufferedAhead([[0, 4], [10, 30]], 6), 0, 'in a gap: nothing');
  assert.equal(bufferedAhead([[10.1, 30]], 10), 20, 'a hair before the range counts');
  assert.equal(bufferedAhead([], 0), 0);
});

test('hasBuffer: first frame alone is not enough; AHEAD_S ahead, or all that is left, is', () => {
  assert.equal(AHEAD_S, 12);
  const base = { readyState: 4, duration: 253.45, currentTime: 0 };
  assert.equal(hasBuffer({ ...base, readyState: 1, ranges: [[0, 100]] }), false, 'no data yet');
  assert.equal(hasBuffer({ ...base, ranges: [[0, 0.5]] }), false, 'loadeddata: not settled (before rc.8 it was)');
  assert.equal(hasBuffer({ ...base, ranges: [[0, 11.9]] }), false);
  assert.equal(hasBuffer({ ...base, ranges: [[0, 12]] }), true);
  assert.equal(hasBuffer({ ...base, currentTime: 250, ranges: [[240, 253.45]] }), true, 'near the end: to the end is enough');
  assert.equal(hasBuffer({ ...base, duration: 4, ranges: [[0, 4]] }), true, 'a short clip, whole');
  assert.equal(hasBuffer({ ...base, duration: NaN, ranges: [[0, 12]] }), true, 'no duration yet: AHEAD_S');
  assert.equal(hasBuffer({ ...base, ranges: [[0, 5]] }, 5), true, 'ahead is a parameter');
});

test('hasBuffer: a browser that stops fetching of its own accord with future data has its buffer', () => {
  assert.equal(hasBuffer({ readyState: 3, ranges: [[0, 6]], duration: 200, currentTime: 0, suspended: true }), true);
  assert.equal(hasBuffer({ readyState: 2, ranges: [[0, 6]], duration: 200, currentTime: 0, suspended: true }), false, 'a suspend with only the current frame is not');
});

test('toRanges / videoHasBuffer read a <video>', () => {
  const tr = { length: 2, start: (i) => [0, 30][i], end: (i) => [10, 50][i] };
  assert.deepEqual(toRanges(tr), [[0, 10], [30, 50]]);
  assert.deepEqual(toRanges(null), []);
  assert.equal(videoHasBuffer({ buffered: tr, currentTime: 31, duration: 100, readyState: 4 }), true);
  assert.equal(videoHasBuffer({ buffered: tr, currentTime: 1, duration: 100, readyState: 4 }), false);
  assert.equal(videoHasBuffer(null), false);
});

test('VideoPlayer: a clip settles on its buffer, not its first frame, and flags the page while short of it', () => {
  const src = readFileSync(new URL('../components/VideoPlayer.vue', import.meta.url), 'utf8');
  assert.equal(BUFFERING_ATTR, 'videoBuffering');
  assert.match(src, /setCounted\(loadedPages, on && \(st === 'error' \|\| \(st === 'ready' && buf\)\)\)/);
  assert.match(src, /if \(ok\) delete d\[BUFFERING_ATTR\]; else d\[BUFFERING_ATTR\] = '1'/);
  for (const ev of ['progress', 'timeupdate', 'canplaythrough']) assert.match(src, new RegExp(`@${ev}="checkBuffer"`));
  assert.match(src, /@suspend="onSuspend"/);
  assert.match(src, /:preload="!attached && autoplay \? 'none' : gated \? 'metadata' : 'auto'"/, 'the gate itself unchanged');
});
