// A slide as its recording (stage/recorded.js): `space.recorded: plate | clip`. Over a
// running world the slide's plate plays (or its clip stands), the world rests under it,
// and with `music` the video keeps the music's time. From Innoday's close, recorded and
// slaved to the music, which played whole where Užsikrauk karjerai's live one did not.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { recordedOf, layerNow, slaveRate, syncedVideo } from '../stage/recorded.js';
import { plateFor, plateKey } from '../stage/fallback.js';
import { SPACE_KEYS } from '../stage/types.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const none = new Set();

test('recordedOf reads the three forms and nothing else', () => {
  assert.equal(recordedOf(null), null); assert.equal(recordedOf({}), null); assert.equal(recordedOf({ recorded: 'nope' }), null);
  assert.equal(recordedOf({ recorded: false }), null);
  assert.deepEqual(recordedOf({ recorded: 'plate' }), { kind: 'plate', sync: null });
  assert.deepEqual(recordedOf({ recorded: 'clip' }), { kind: 'clip', sync: null });
  assert.deepEqual(recordedOf({ recorded: { kind: 'clip', music: 'starfire', at: 13.5 } }), { kind: 'clip', sync: { track: 'starfire', at: 13.5 } });
  assert.deepEqual(recordedOf({ recorded: { music: 'starfire' } }), { kind: 'plate', sync: { track: 'starfire', at: 0 } });
  assert.deepEqual(recordedOf({ recorded: { kind: 'plate', at: 3 } }), { kind: 'plate', sync: null });   // no music: nothing to keep time with
});

test('a recorded slide plays its plate over a running world', () => {
  assert.equal(layerNow({ base: 'world', slide: 30, recorded: { kind: 'plate' }, plateMissing: none }), 'plate');
});

test('a recorded slide whose plate is missing runs the world', () => {
  assert.equal(layerNow({ base: 'world', slide: 30, recorded: { kind: 'plate' }, plateMissing: new Set([30]) }), 'world');
});

test('plates off: a recorded slide runs the world', () => {
  assert.equal(layerNow({ base: 'world', slide: 30, recorded: { kind: 'plate' }, plateMissing: none, plates: false }), 'world');
});

test('a recorded clip slide keeps the world layer (the clip covers it)', () => {
  assert.equal(layerNow({ base: 'world', slide: 4, recorded: { kind: 'clip' }, plateMissing: none }), 'world');
});

test('the watchdog’s slide plays its plate too', () => {
  assert.equal(layerNow({ base: 'world', slide: 7, recorded: null, slowSlide: 7, plateMissing: none }), 'plate');
  assert.equal(layerNow({ base: 'world', slide: 8, recorded: null, slowSlide: 7, plateMissing: none }), 'world');
});

test('a fallback layer stands whatever the slide asks; a fallback plate that is missing is the living still', () => {
  assert.equal(layerNow({ base: 'still', slide: 3, recorded: { kind: 'plate' }, plateMissing: none }), 'still');
  assert.equal(layerNow({ base: 'plate', slide: 3, recorded: null, plateMissing: new Set([3]) }), 'living');
  assert.equal(layerNow({ base: 'plate', slide: 3, recorded: null, plateMissing: none }), 'plate');
  assert.equal(layerNow({ base: 'world-floor', slide: 3, recorded: null, plateMissing: none }), 'world-floor');
});

test('slaveRate: behind hurries, ahead slows, far off seeks', () => {
  assert.deepEqual(slaveRate(10, 23.5, 13.5), { rate: 1, seek: null });
  assert.ok(slaveRate(9.9, 23.5, 13.5).rate > 1); assert.ok(slaveRate(10.1, 23.5, 13.5).rate < 1);
  assert.equal(slaveRate(10.5, 23.5, 13.5).rate, 0.9);
  assert.equal(slaveRate(9.5, 23.5, 13.5).rate, 1.1);
  assert.deepEqual(slaveRate(14, 23.5, 13.5), { rate: 1, seek: 10 });
});

test('slaveRate before the recording starts on the music holds it at its top', () => {
  assert.deepEqual(slaveRate(2, 5, 13.5), { rate: 1, seek: 0 });
});

test('recorded is a slide key; Stage.vue wires the layer, rests the world, slaves the video', () => {
  assert.ok(SPACE_KEYS.includes('recorded'));
  const src = read('../components/Stage.vue');
  assert.match(src, /layerNow\(/); assert.match(src, /recordedOf\(/); assert.match(src, /slaveRate\(/);
  // mounted for a fallback's whole run (a missing plate is the living still, the element window kept), and over the world for its slide
  assert.ok(src.includes(`<StagePlate v-if="!printing && (layerBase === 'plate' || layer === 'plate')"`));
  assert.match(src, /recordedRest/);
});

test('StageSoundtrack’s clip drop keeps time through slaveRate', () => {
  assert.match(read('../components/StageSoundtrack.vue'), /slaveRate\(/);
});

test('under the recorder a recorded slide is the world (it films what the plate will be)', () => {
  assert.match(read('../components/Stage.vue'), /const recordedNow = \(\) => \(printing\.value \|\| globalThis\.__stageMaxDt/);
});

// ---- the review's findings (v0.11 fix pass) ---------------------------------------------------
test('review #7: before the world rests under a recorded plate it stands at the slide’s settled pose', () => {
  assert.match(read('../components/Stage.vue'), /watch\(recordedRest, \(on\) => \{ if \(on\) apply\(true\); rest\(\) \}\)/);
});

test('review #8: over a running world only the current slide’s plate shows', () => {
  const src = read('../components/StagePlate.vue');
  assert.match(src, /away: from != null && s\.key !== currentKey/);   // the current plate alone (a click's plate, too)
  assert.match(src, /\.plate video\.away \{ visibility: hidden; \}/);
});

// rc.9: a music-synced plate slide kept the slide's first plate on the music (`.plate video[data-slide=N]`), so on a
// slide with click plates the plate on screen (the click's) ran free while its own plate, hidden, was steered. The
// element is the one StagePlate marks current: plateFor's, the highest click at or below the deck's with a plate.
test('syncedVideo: a plate slide\'s current plate (the click\'s, as StagePlate picks it), a clip slide\'s clip', () => {
  // StagePlate's elements for slide 16 with plates at clicks 0 and 1 (and the slide before's, the next's), marked as its
  // template marks them: data-current on the one whose key is plateKey(slide, plateFor(index, slide, click))
  const index = { slides: { 15: [0], 16: [0, 1], 17: [0] } };
  const els = (slide, click) => {
    const cur = plateKey(slide, plateFor(index, slide, click));
    return [[15, 0], [16, 0], [16, 1], [17, 0]].map(([no, k]) => ({ no, k, current: plateKey(no, k) === cur }));
  };
  const root = (list) => ({ querySelector(sel) {
    const m = sel.match(/^\.plate video\[data-slide="(\d+)"\](\[data-current\])?$/);
    if (!m) return null;
    return list.find((e) => e.no === Number(m[1]) && (!m[2] || e.current)) || null;
  } });
  const r = recordedOf({ recorded: { kind: 'plate', music: 'finale', at: 2 } });
  assert.equal(syncedVideo(r, 16, { plates: root(els(16, 0)) }).k, 0);
  assert.equal(syncedVideo(r, 16, { plates: root(els(16, 1)) }).k, 1, 'click 1: its plate, not the slide\'s first');
  assert.equal(syncedVideo(r, 16, { plates: root(els(16, 2)) }).k, 1, 'a text-only click keeps the plate before it');
  assert.equal(syncedVideo(r, 16, { plates: root(els(16, 1).map((e) => ({ ...e, current: false }))) }), null, 'none current: none steered');
  assert.equal(syncedVideo(null, 16, { plates: root(els(16, 0)) }), null);
  const clip = { tag: 'clip' };
  const doc = { querySelector: (sel) => (sel === '.slidev-page-13 .video-player video' ? clip : null) };
  assert.equal(syncedVideo(recordedOf({ recorded: { kind: 'clip', music: 'cue' } }), 13, { doc }), clip);
  // StagePlate marks the current plate's element; Stage.vue steers what syncedVideo gives
  assert.match(read('../components/StagePlate.vue'), /:data-current="s\.key === currentKey \? '' : null"/);
  assert.match(read('../components/StagePlate.vue'), /const currentK = computed\(\(\) => \(index\.value === undefined \? null : index\.value \? plateFor\(index\.value, props\.slide, click\.value, isDead\) : 0\)\)/);
  assert.match(read('../components/Stage.vue'), /const videoOf = \(r, no\) => syncedVideo\(r, no, \{ plates: root\.value, doc: document \}\)/);
});

// Review S1: a click's plate starts at 0 on its click, but the tick steered it by the slide's origin (the music's
// second at the slide's start, `at`): a click 20 s into the music asked a 6 s click plate for 18 s, seeked it to its end
// and the click's change was never seen. A click's plate (data-click above 0) takes its own origin: the music's second
// less the plate's own time when it is first seen playing (the click's second, however late that look came), kept while
// it stays the one steered; the slide's own plate and a clip keep `at`.
test('syncOrigin: a music-synced click plate counts from its click, not from the slide (review S1)', async () => {
  const { syncOrigin } = await import('../stage/recorded.js');
  const el = (click, t, paused = false) => ({ dataset: { click: String(click) }, currentTime: t, paused });
  const at = 2;
  // the review's case: the click 20 s into the music; the plate seen first 0.1 s in
  const c1 = el(1, 0.1);
  let s = syncOrigin(null, c1, 20.1, at);
  assert.equal(s.el, c1);
  assert.ok(Math.abs(s.at - 20) < 1e-9);
  const onTime = slaveRate(c1.currentTime, 20.1, s.at);
  assert.equal(onTime.seek, null);                                                     // on time: no seek
  assert.ok(Math.abs(onTime.rate - 1) < 1e-9);
  assert.equal(slaveRate(c1.currentTime, 20.1, at).seek.toFixed(1), '18.1');          // the slide's origin: past a 6 s plate's end
  // kept while it is the one steered: the plate 1 s behind the music hurries, it is not seeked
  c1.currentTime = 2.1;
  s = syncOrigin(s, c1, 23.0, at);
  assert.ok(Math.abs(s.at - 20) < 1e-9);
  assert.ok(slaveRate(c1.currentTime, 23.0, s.at).rate > 1);
  // the slide's own plate, and a clip (no data-click): the slide's origin
  const c0 = el(0, 5);
  assert.deepEqual(syncOrigin(s, c0, 7, at), { el: c0, at });
  const clip = { currentTime: 3, paused: false };
  assert.deepEqual(syncOrigin(null, clip, 5, at), { el: clip, at });
  // not playing yet (held, loading): no origin until it plays; a click back and forward again takes a new one
  const held = el(1, 0, true);
  assert.deepEqual(syncOrigin(null, held, 30, at), { el: held, at: null });
  s = syncOrigin(syncOrigin(s, c0, 40, at), el(1, 0.05), 41, at);
  assert.ok(Math.abs(s.at - 40.95) < 1e-9);
  assert.deepEqual(syncOrigin(s, null, 41, at), { el: null, at });
  // Stage.vue's tick takes the origin from syncOrigin, on every look, and steers only with one
  const vue = read('../components/Stage.vue');
  assert.match(vue, /sync = syncOrigin\(sync, v, m, r\.sync\.at\)\n\s+if \(v && m != null && !v\.paused && sync\.at != null\) \{\n\s+const k = slaveRate\(v\.currentTime, m, sync\.at\)/);
  assert.doesNotMatch(vue, /slaveRate\(v\.currentTime, m, r\.sync\.at\)/);
});
