// The clip being watched loads first (rc.8, components/video-dust/buffer.js): the next clips and
// the soundtrack's later tracks wait until it has AHEAD_S s buffered, or the browser stopped
// fetching it of its own accord. MasterTalk's zoom stalled on a 12–20 Mbit/s line under the loads
// beside it (7 Dec 2026).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AHEAD_S, bufferedAhead, hasBuffer, toRanges, videoHasBuffer, BUFFERING_ATTR, SETTLE_CAP_MS, SUSPEND_HOLD_MS, clipSettled, pageSettled } from '../components/video-dust/buffer.js';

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
  // a suspend counts only while the element is idle: one read while it is loading again is Chromium's seek to a WebM's cues
  const short = { buffered: { length: 1, start: () => 0, end: () => 4 }, currentTime: 0, duration: 40, readyState: 3 };
  assert.equal(videoHasBuffer({ ...short, networkState: 1 }, true), true, 'suspended and idle: the browser chose to stop');
  assert.equal(videoHasBuffer({ ...short, networkState: 2 }, true), false, 'suspended, but loading again (rc.8 review)');
  assert.equal(videoHasBuffer({ ...short, networkState: 1 }, false), false);
});

test('VideoPlayer: a clip settles on its buffer, not its first frame, and flags the page while short of it', () => {
  const src = readFileSync(new URL('../components/VideoPlayer.vue', import.meta.url), 'utf8');
  assert.equal(BUFFERING_ATTR, 'videoBuffering');
  assert.match(src, /setCounted\(loadedPages, on && clipSettled\(\{ status: st, buffered: buf, broke: br, capped: cap \}\)\)/);
  assert.match(src, /const currentSettled = computed\(\(\) => pageSettled\(clipPages, loadedPages, currentPage\?\.value\)\)/);
  assert.match(src, /if \(ok\) delete d\[BUFFERING_ATTR\]; else d\[BUFFERING_ATTR\] = '1'/);
  for (const ev of ['timeupdate', 'canplaythrough']) assert.match(src, new RegExp(`@${ev}="checkBuffer"`));
  // (rc.8 review) a suspend counts after SUSPEND_HOLD_MS idle with no data since: a progress takes it back
  assert.equal(SUSPEND_HOLD_MS, 1000);
  assert.match(src, /@progress="onProgress"/);
  assert.match(src, /function onSuspend\(\) \{ clearTimeout\(suspendTimer\); suspended = false; suspendTimer = setTimeout\(\(\) => \{ suspended = true; checkBuffer\(\) \}, SUSPEND_HOLD_MS\) \}/);
  assert.match(src, /function onProgress\(\) \{ (?:touchSource\(\); )?clearTimeout\(suspendTimer\); suspended = false; checkBuffer\(\) \}/);
  assert.match(src, /@suspend="onSuspend"/);
  assert.match(src, /:preload="!attached && autoplay \? 'none' : gated \? 'metadata' : 'auto'"/, 'the gate itself unchanged');
});

// rc.8's review: a clip that cannot get its buffer held the next clips and the music back until its slide was left.
test('clipSettled (rc.8 review): its buffer, a spent chain, a break after the first frame, or the cap', () => {
  assert.equal(SETTLE_CAP_MS, 20000);
  assert.equal(clipSettled({ status: 'loading' }), false);
  assert.equal(clipSettled({ status: 'ready' }), false, 'its first frame alone: not settled');
  assert.equal(clipSettled({ status: 'ready', buffered: true }), true);
  assert.equal(clipSettled({ status: 'loading', buffered: true }), false, 'a buffer before its first frame is not read');
  assert.equal(clipSettled({ status: 'error' }), true, 'the chain spent');
  assert.equal(clipSettled({ status: 'ready', broke: true }), true, 'an error or abort after loadeddata (networkState IDLE)');
  assert.equal(clipSettled({ status: 'ready', capped: true }), true, 'a fetch stalled for good: the cap');
  assert.equal(clipSettled({ status: 'loading', capped: true }), true, 'the cap, whatever it has');
});

test('pageSettled (rc.8 review): every player on the page settled; none there, nothing to wait for', () => {
  const clips = new Map([[3, 2], [5, 1]]), loaded = new Map([[3, 1], [5, 1]]);
  assert.equal(pageSettled(clips, loaded, 3), false);
  assert.equal(pageSettled(clips, loaded, 5), true);
  assert.equal(pageSettled(clips, loaded, 4), true, 'no clip on the page');
  loaded.set(3, 2); assert.equal(pageSettled(clips, loaded, 3), true);
  // the last player on the page goes (a v-if player): its counts go with it, the page is settled
  clips.delete(5); loaded.delete(5); assert.equal(pageSettled(clips, loaded, 5), true);
});

test('VideoPlayer (rc.8 review): an error or abort after the first frame, or SETTLE_CAP_MS on the slide, settles the clip; the last player going clears the flag', () => {
  const src = readFileSync(new URL('../components/VideoPlayer.vue', import.meta.url), 'utf8');
  assert.match(src, /if \(video\?\.error\) onBroke\(\)\n\s*if \(video && video\.networkState !== HTMLMediaElement\.NETWORK_NO_SOURCE\) return/, 'read before the early return');
  assert.match(src, /@abort="onBroke"/);
  assert.match(src, /if \(on && live\) capTimer = setTimeout\(\(\) => \{ capped\.value = true \}, SETTLE_CAP_MS\)/);
  assert.match(src, /\}, \{ immediate: true \}\)/, 'the cap is armed for a player mounted on the current slide');
  const unmount = src.slice(src.indexOf('onUnmounted(() => {\n  unregisterClip'));
  assert.match(unmount.slice(0, 900), /clearTimeout\(capTimer\)/);
  assert.match(unmount.slice(0, 900), /pageSettled\(clipPages, loadedPages, currentPage\?\.value\)\) delete document\.documentElement\.dataset\[BUFFERING_ATTR\]/);
});
