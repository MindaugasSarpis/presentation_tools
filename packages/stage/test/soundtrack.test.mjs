// The deck's music (stage/soundtrack.js, components/StageSoundtrack.vue): one player
// per page, its clock read off the AudioContext, its fades and accents scheduled
// there rather than stepped on animation frames. From Užsikrauk karjerai's finale
// (Oct 2026): an accent timed off the world's clock missed the music whenever a
// frame ran long. Web Audio is faked here: a context whose time the test moves, gain
// params that record what was scheduled, audio elements with a settable time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createMusic, equalPower, anchorOf, needsReanchor, trackClock, outputDelay, arrivalOf, applyArrival, cuesToPrime, clipsBuffering, afterClips, leavesForward, loadsAhead, SILENCE, UNLOCK_MS, SPARES, installMusicPress, soundtrackState, bufferedAhead, STUCK_MS, WAIT_MS, FIRST_WAIT_MS, RELOADS } from '../stage/soundtrack.js';
import { SPACE_KEYS } from '../stage/types.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

function fakeContext(t = 100) {
  const c = {
    currentTime: t, state: 'running', destination: {}, mediaSources: 0,
    createGain() { return { gain: { value: 1 }, connect() {} }; },
    createMediaElementSource() { c.mediaSources++; return { connect() {} }; },
  };
  return c;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// an element whose `playing` comes when the test says (fire), as a real one's comes once its first sample sounds
function fakeAudio() {
  const e = { currentTime: 0, paused: true, ended: false, volume: 1, src: '', plays: 0, loads: 0, on: {}, dataset: {}, sounded: [] };
  // the volume each play() starts at, and the volume whenever it plays (a blip is a play above 0 that the page did not ask for)
  e.play = () => { e.paused = false; e.plays++; e.sounded.push(e.volume); return Promise.resolve(); };
  e.pause = () => { e.paused = true; };
  e.load = () => { e.loads++; };
  e.removeAttribute = (k) => { if (k === 'src') e.src = ''; };
  e.addEventListener = (k, f) => { (e.on[k] ||= []).push(f); };
  e.fire = (k) => { for (const f of [...(e.on[k] || [])]) f(); };
  return e;
}
function rig({ ctx = fakeContext(), level = () => 1, ios = false, ...opts } = {}) {
  const made = [];
  const m = createMusic({ context: () => ctx, audio: (url) => {
    const e = fakeAudio(); e.src = url ?? ''; made.push(e);
    // iOS and iPadOS: an element's volume cannot be set (it reads 1 whatever was written)
    if (ios) Object.defineProperty(e, 'volume', { get: () => 1, set: () => {} });
    return e;
  }, level, ...opts });
  return { m, ctx, made };
}
// begun and sounding
const playing = (m, src, lvl) => { const t = m.begin(src, lvl); t.e.fire('playing'); return t; };

test('equalPower keeps the loudness of a cross-fade', () => {
  const up = equalPower(0, 1, 33), down = equalPower(1, 0, 33);
  assert.equal(up[0], 0); assert.equal(up[32], 1); assert.equal(down[32], 0);
  assert.ok(Math.abs(up[16] ** 2 + down[16] ** 2 - 1) < 1e-6);
});

test('the anchor and when to take it again', () => {
  assert.equal(anchorOf(100, 12), 88);
  assert.ok(!needsReanchor(12.2, 12)); assert.ok(needsReanchor(12.5, 12)); assert.ok(needsReanchor(11.6, 12));
});

test('no clock without a playing track', () => {
  const { m } = rig();
  assert.equal(m.musicClock(), null);
  const t = m.track('audio/a.m4a');
  assert.equal(m.musicClock(), null);                 // loaded, not begun
  m.begin('audio/a.m4a', 0.5);
  assert.notEqual(m.musicClock(), null);
  t.e.pause(); assert.equal(m.musicClock(), null);    // paused
  t.e.paused = false; t.e.ended = true; assert.equal(m.musicClock(), null);   // ended
});

test('musicClock runs on the context’s time between element updates', () => {
  const { m, ctx } = rig();
  const t = playing(m, 'audio/a.m4a', 0.5);
  t.e.currentTime = 12;
  assert.equal(m.musicClock(), 12);
  ctx.currentTime = 100.2;                              // the element has not moved yet
  assert.ok(Math.abs(m.musicClock() - 12.2) < 1e-9);
  t.e.currentTime = 30; ctx.currentTime = 100.6;        // a seek: taken again from the element
  assert.equal(m.musicClock(), 30);
});

test('musicClock(src) names a playing track by its path', () => {
  const { m } = rig();
  playing(m, 'audio/starfire_finale.m4a', 0.5).e.currentTime = 4;
  assert.equal(m.musicClock('starfire_finale'), 4);
  assert.equal(m.musicClock('aphelion'), null);
});

test('a suspended context: the element’s own time', () => {
  const ctx = fakeContext(); ctx.state = 'suspended';
  const { m } = rig({ ctx });
  m.begin('audio/a.m4a', 0.5).e.currentTime = 7;
  assert.equal(m.musicClock(), 7);
});

test('a track never goes through a MediaElementSource', () => {
  const { m, ctx } = rig();
  const t = m.begin('a.mp3', 0.8);
  assert.equal(ctx.mediaSources, 0); assert.equal(t.e.dataset.stageMusic, '1');
});

test('a fade moves the element volume and lands on the level', async () => {
  const { m } = rig({ ctx: null });
  const t = m.begin('a.mp3', 0, { fade: 0 });
  m.fadeTo(0.6, 120); await sleep(60);
  assert.ok(t.e.volume > 0 && t.e.volume < 0.6, `mid-fade volume ${t.e.volume}`);
  await sleep(140); assert.equal(t.e.volume, 0.6);
});

test('the level on the element is the written level once (the master control multiplies, not the music)', () => {
  const { m } = rig();                                  // elementLevel defaults to level(): 1
  assert.equal(m.begin('a.mp3', 0.5, { fade: 0 }).e.volume, 0.5);
  const made = [];
  const m2 = createMusic({ context: () => null, audio: () => { const e = fakeAudio(); made.push(e); return e; }, level: () => 1.5, elementLevel: () => 1 });
  m2.begin('a.mp3', 0.5, { fade: 0 });
  assert.equal(made[0].volume, 0.5);
});

test('a cross-fade takes the old track down and pauses it after', async () => {
  const { m } = rig();
  const a = m.begin('audio/a.m4a', 0.5, { fade: 0 });
  const b = m.crossfade('audio/b.m4a', 0.6, 40);
  assert.equal(m.current, b); assert.equal(b.e.currentTime, 0); assert.ok(!b.e.paused);
  await sleep(120);
  assert.equal(a.e.volume, 0); assert.ok(a.e.paused); assert.equal(b.e.volume, 0.6);
});

test('an accent lands at its music second by the track’s clock, and sets the level', async () => {
  const { m, ctx } = rig();
  const t = playing(m, 'audio/a.m4a', 0.4); m.set(t, 0.4);
  t.e.currentTime = 12;
  m.accent('audio/a.m4a', 12.05, { level: 1 });
  assert.equal(t.level, 0.4);
  ctx.currentTime = 100.08; await sleep(120);            // the audio clock has passed it
  assert.equal(t.level, 1); assert.equal(t.e.volume, 1); assert.equal(t.accent, null);
});

test('an accent waits for its track to play, and follows a seek', async () => {
  const { m, ctx } = rig();
  const t = m.begin('audio/peak.m4a', 0.4);             // play() called, no sample yet
  const cancel = m.accent('audio/peak.m4a', 16.02, { level: 1 });
  assert.equal(t.accent, null);
  ctx.currentTime = 100.2; t.e.currentTime = 0.05; t.e.fire('playing'); await sleep(60);
  assert.ok(t.accent, 'armed once it sounds');
  cancel(); assert.equal(t.accent, null);
});

test('a fade before an accent drops it', () => {
  const { m } = rig();
  const t = playing(m, 'audio/a.m4a', 0.4); t.e.currentTime = 12;
  m.accent('audio/a.m4a', 16.02, { level: 1 });
  assert.ok(t.accent);
  m.fadeTo(0, 100); assert.equal(t.accent, null);
});

test('+ / - mid-fade keeps fading, to the new level; an accent ahead survives', async () => {
  const L = { v: 1 };
  const { m, ctx } = rig({ level: () => L.v });
  const t = playing(m, 'audio/a.m4a', 0.5);             // a 2 s fade-in
  t.e.currentTime = 1;
  const cancel = m.accent('audio/a.m4a', 30, { level: 0.8 });
  L.v = 1.5; m.relevel();
  assert.ok(t.accent, 'the accent stays');
  assert.equal(t.level, 0.5);
  m.set(t, 0.5); assert.equal(t.e.volume, 0.75);
  cancel();
});

test('the presenter’s pause holds the music, its play lets it go on', () => {
  const { m } = rig();
  const t = playing(m, 'audio/a.m4a', 0.5);
  m.hold(); assert.ok(t.e.paused); assert.equal(m.held, t);
  m.hold(); assert.equal(m.held, t);                     // twice is once
  m.unhold(); assert.ok(!t.e.paused); assert.equal(m.held, null);
  m.unhold(); assert.equal(t.e.plays, 2);                // nothing held: nothing played
});

test('StageSoundtrack plays only in the audience window, enters by whenEntered', () => {
  const src = read('../components/StageSoundtrack.vue');
  assert.match(src, /\$renderContext\?\.value === 'slide'/);
  assert.match(src, /whenEntered\(useIsSlideActive\(\)/);
  assert.doesNotMatch(src, /requestAnimationFrame\(step\)/);   // no rAF fades
  assert.match(src, /music\.accent\(/);
});

test('clock: music is a slide key the stage wires to the engine', () => {
  assert.ok(SPACE_KEYS.includes('clock'));
  assert.match(read('../components/Stage.vue'), /setClockSource\(/);
  assert.match(read('../stage/space.js'), /stepReal\(/);
});

test('review #16: a drop counts on the slide’s clip when it has one, else on the music (the talks’ default kept)', () => {
  assert.match(read('../components/StageSoundtrack.vue'), /const mode = d\.clock \|\| \(clipOf\(\) \? 'clip' : 'music'\)/);
});

test('an accent does not land while its track is held; it is armed again on playing', async () => {
  const { m, ctx } = rig();
  const t = playing(m, 'audio/a.m4a', 0.4); m.set(t, 0.4); t.e.currentTime = 12;
  m.accent('audio/a.m4a', 12.05, { level: 1 });
  m.hold(); t.e.fire('pause');                          // paused: no clock
  await sleep(120);
  assert.equal(t.level, 0.4); assert.ok(t.accent, 'still pending');
  m.unhold(); t.e.fire('playing'); ctx.currentTime = 100.2; await sleep(100);
  assert.equal(t.level, 1);
});

test('a hold is let go when the slide is left, and on arriving', () => {
  const src = read('../components/StageSoundtrack.vue');
  assert.match(src, /onSlideLeave\(\(\) => \{[^}]*music\.unhold\(\)/);
  assert.match(src, /function arrive\(\) \{\n  unlock\(\)\n  music\.unhold\(\)/);
});

test('StageSoundtrack holds the music with the presenter’s pause, not the clip’s end', () => {
  const src = read('../components/StageSoundtrack.vue');
  assert.match(src, /!e\.target\.ended/); assert.match(src, /music\.hold\(\)/); assert.match(src, /music\.unhold\(\)/);
});

// A held track and a slide with no soundtrack: the slide's leave (unhold, which plays) and the page-wide watch
// (the fade out) run in the order of the components that made them. Either order ends with the track faded to 0
// and paused (the watch counts a held track as playing).
test('held, then a slide without music: faded out and paused, whichever runs first', async () => {
  const fadeOut = (m, t) => { if (t && (m.playing() || m.held === t)) m.fade(t, 0, 60, () => t.e.pause()); };
  for (const order of ['watch-first', 'leave-first']) {
    const { m } = rig();
    const t = playing(m, 'audio/a.m4a', 0.5);
    m.hold(); assert.ok(t.e.paused);
    if (order === 'watch-first') { fadeOut(m, m.current); m.unhold(); } else { m.unhold(); fadeOut(m, m.current); }
    await sleep(120);
    assert.ok(t.e.paused, `${order}: paused`); assert.equal(t.e.volume, 0, `${order}: at 0`); assert.equal(t.level, 0);
  }
  const src = read('../components/StageSoundtrack.vue');
  assert.match(src, /!G\.pages\.has\(n\) && t && \(music\.live\(\) \|\| music\.held === t \|\| t\.refused\)\) music\.fade\(t, 0, 1500/);
});

// rc.6 (review): the call of an accent (`call`, StageSoundtrack's cue) fired at once when the track was held before its
// second: the close-in found no clock (a paused track has none) and took that for "past it". No clock now means wait,
// as the level's landing does (rc.4): armed again on `playing`, the call comes at its second on the music's clock.
test('an accent\'s call does not fire while its track is held; let go, it fires at its second on the music clock', async () => {
  const { m, ctx } = rig();
  const t = playing(m, 'audio/a.m4a', 0.4); t.e.currentTime = 12;
  let calls = 0;
  m.accent('audio/a.m4a', 12.05, { call: () => calls++ });
  m.hold(); t.e.fire('pause');                          // held before 12.05: no clock
  await sleep(150);
  assert.equal(calls, 0, 'fired while held');
  m.unhold(); t.e.fire('playing');                      // the music goes on from 12.00
  await sleep(80);
  assert.equal(calls, 0, 'fired before its second');
  ctx.currentTime = 100.08; await sleep(80);            // the audio clock has passed 12.05
  assert.equal(calls, 1);
});

test('an accent with a level and a call, held and let go: the level lands once, the call fires once', async () => {
  const { m, ctx } = rig();
  const t = playing(m, 'audio/a.m4a', 0.4); m.set(t, 0.4); t.e.currentTime = 12;
  let calls = 0;
  m.accent('audio/a.m4a', 12.05, { level: 1, call: () => calls++ });
  m.hold(); t.e.fire('pause');
  await sleep(120);
  assert.equal(calls, 0); assert.equal(t.level, 0.4);
  m.unhold(); t.e.fire('playing'); ctx.currentTime = 100.2; await sleep(120);
  assert.equal(calls, 1); assert.equal(t.level, 1); assert.equal(t.accent, null);
});

// rc.7 (the owner, on the deployed preview, Safari): <StageSoundtrack :clip-at="0"> over a clip slide stayed silent.
// The music was started from an animation-frame tick, outside the presenter's key press, and a browser that wants a
// gesture for sound refused it. Now the slide's entry (inside the press) unlocks the track (a muted play, then a
// pause), starts it there when clipAt is 0, and every press unlocks the tracks a clipAt waits on.
test('prime: an ordinary play at volume 0 and a pause unlock the track (Safari does not count a muted play); once unlocked, nothing more; a track begun meanwhile keeps playing', async () => {
  const { m } = rig();
  const t = m.prime('audio/cue.ogg');
  assert.equal(t.e.plays, 1); assert.ok(!t.e.muted, 'not a muted play: Safari does not count one'); assert.equal(t.e.volume, 0);
  await sleep(5);
  assert.equal(t.e.paused, true, 'paused again'); assert.equal(t.unlocked, true);
  m.prime('audio/cue.ogg'); assert.equal(t.e.plays, 1, 'once unlocked, not again');
  // primed and begun at once (clipAt 0): the prime's pause does not stop it
  const u = m.prime('audio/cue2.ogg'); m.begin('audio/cue2.ogg', 0.5);
  await sleep(5);
  assert.equal(u.e.paused, false, 'the begun track plays on'); assert.ok(!u.e.muted);
  // a refused prime (no gesture): not unlocked, tried again on the next prime
  const v = m.track('audio/cue3.ogg'); v.e.play = () => { v.e.plays++; return Promise.reject(Object.assign(new Error('no press'), { name: 'NotAllowedError' })); };
  m.prime('audio/cue3.ogg'); await sleep(5);
  assert.equal(v.unlocked, false); assert.ok(!v.e.muted);
  m.prime('audio/cue3.ogg'); assert.equal(v.e.plays, 2);
});
test('StageSoundtrack, clipAt: the entry unlocks the track and starts it at 0 s; a press primes the tracks a clipAt on this slide or (no clip buffering, or the press leaves for it) the next waits on, and unlocks every other (rc.8)', () => {
  const src = read('../components/StageSoundtrack.vue');
  assert.match(src, /if \(props\.clipAt != null\) \{\n(\s*\/\/[^\n]*\n)*\s*unlock\(\); music\.prime\(props\.src\)/);
  assert.match(src, /if \(props\.clipAt <= 0\) \{ if \(!\(music\.live\(\) && music\.current === music\.track\(props\.src\)\)\) music\.begin\(props\.src, props\.level\) \}/);
  // the press (rc.9: stage/soundtrack.js installMusicPress, from the stage's boot)
  const press = read('../stage/soundtrack.js');
  assert.match(press, /const slide = nav\?\.currentSlideNo\?\.value, buffering = clipsBuffering\(\), primed = cuesToPrime\(G\.cues, slide, leaves \|\| !buffering\);\n\s*for \(const s of primed\) m\.prime\(s\)/);
  assert.match(press, /leavesForward\(\{ key: ev\.key, code: ev\.code, shiftKey: ev\.shiftKey, clicks: nav\?\.clicks\?\.value, clicksTotal: nav\?\.clicksTotal\?\.value \}\)/);
  assert.match(press, /for \(const s of G\.cues\.keys\(\)\) m\.track\(s, \{ load: false \}\);\n\s*m\.unlockAll\(\)/, 'every press makes each mounted cue, unloaded, and unlocks every track and the spares');
  assert.match(src, /G\.cues\.get\(props\.src\)\.add\(page\(\)\)/);
  assert.doesNotMatch(press, /for \(const s of G\.cues(\.keys\(\))?\) m\.prime/, 'no press primes (loads) every cue in the deck');
  // a slide's drop, click and clipAt files load ahead only while it is the current slide or the next, after the clip
  assert.match(src, /if \(live\(\) && loadsAhead\(n, page\(\)\) && ahead\(\)\.length\) offAfter = afterClips\(\(\) => \{ for \(const f of ahead\(\)\) music\.track\(f\) \}\)/);
  assert.match(src, /const ahead = \(\) => \[props\.drop\?\.file, props\.onClick\?\.file, props\.clipAt != null \? props\.src : null\]/);
  assert.doesNotMatch(src, /onMounted\(\(\) => \{[^}]*afterClips/, 'nothing loads on mounting');
});

// rc.8's review (HIGH): a press in the audience's window unlocked only the current and the next slide's clipAt tracks
// (rc.7: every one). A talk driven from the presenter's window, or a clicker focused on it, brings a slide with no press
// in the audience's window: Safari refuses that entry's own unlock, and the music waited forever. Each press unlocks
// every track again, without loading any (a play of SILENCE), and spare elements for the tracks made after it.
const silent = (e) => e.src === SILENCE;
test('unlock (rc.8 review): an unloaded track plays SILENCE inside the press, at volume 0, its file never asked for; a later track() gives it its file, unlocked', async () => {
  const { m, made } = rig();
  const t = m.unlock('audio/far.m4a');
  assert.equal(made.length, 1);
  assert.ok(silent(t.e), 'silence, not its file'); assert.equal(t.e.plays, 1); assert.ok(!t.e.muted, 'not muted: Safari does not count a muted play');
  assert.deepEqual(t.e.sounded, [0], 'at volume 0');
  await sleep(5);
  assert.equal(t.unlocked, true); assert.equal(t.e.paused, true);
  assert.equal(t.e.src, '', 'no file: let go of the silence, its own never asked for'); assert.equal(t.parked, true); assert.equal(t.loaded, false);
  m.unlock('audio/far.m4a'); assert.equal(t.e.plays, 1, 'once unlocked, nothing more');
  const loads = t.e.loads;
  assert.equal(m.track('audio/far.m4a'), t);
  assert.equal(t.e.preload, 'auto'); assert.equal(t.e.src, 'audio/far.m4a'); assert.equal(t.e.loads, loads + 1); assert.equal(t.loaded, true);
  m.begin('audio/far.m4a', 0.5); assert.equal(t.e.paused, false);
  assert.equal(made.length, 1, 'one element a track, all along');
});
test('prime (rc.8 review): a loaded track plays its own file at volume 0; on iOS (no volume) SILENCE, and then its file again', async () => {
  const a = rig();
  const t = a.m.prime('audio/next.m4a');
  assert.equal(t.e.src, 'audio/next.m4a'); assert.deepEqual(t.e.sounded, [0]);
  await sleep(5);
  assert.equal(t.unlocked, true); assert.equal(t.e.src, 'audio/next.m4a', 'its file kept loading'); assert.equal(t.e.paused, true);
  const b = rig({ ios: true });
  const u = b.m.prime('audio/next.m4a');
  assert.ok(silent(u.e), 'iOS ignores the volume: silence, so nothing is heard');
  await sleep(5);
  assert.equal(u.unlocked, true); assert.equal(u.e.src, 'audio/next.m4a', 'its file back'); assert.equal(u.e.preload, 'auto'); assert.equal(u.e.paused, true);
});
test('unlock (rc.8 review): begun while it plays silence, the track gets its own file and plays on; a cut-short play counts, a refused one (NotAllowedError) does not', async () => {
  const { m } = rig();
  const t = m.unlock('audio/cue.m4a');
  m.begin('audio/cue.m4a', 0.5);
  assert.equal(t.e.src, 'audio/cue.m4a', 'its own file at once');
  await sleep(5);
  assert.equal(t.e.paused, false, 'plays on'); assert.equal(t.unlocked, true);
  const u = m.track('audio/c.m4a', { load: false });
  u.e.play = () => { u.e.plays++; return Promise.reject(Object.assign(new Error('cut short'), { name: 'AbortError' })); };
  m.unlock('audio/c.m4a'); await sleep(5); assert.equal(u.unlocked, true, 'AbortError: the play was called in the press');
  const w = m.track('audio/w.m4a', { load: false });
  w.e.play = () => { w.e.plays++; return Promise.reject(Object.assign(new Error('wav'), { name: 'NotSupportedError' })); };
  m.unlock('audio/w.m4a'); await sleep(5); assert.equal(w.unlocked, true, 'any end but a refusal: called in the press');
  const v = m.track('audio/d.m4a', { load: false });
  v.e.play = () => { v.e.plays++; return Promise.reject(Object.assign(new Error('no'), { name: 'NotAllowedError' })); };
  m.unlock('audio/d.m4a'); await sleep(5);
  assert.equal(v.unlocked, false); assert.equal(v.e.src, '', 'let go of the silence');
  m.unlock('audio/d.m4a'); assert.equal(v.e.plays, 2, 'tried again on the next press');
});
test('unlock (rc.8 review): the playing, the current and the held tracks are left as they are', () => {
  const { m } = rig();
  const cur = playing(m, 'audio/now.m4a', 0.6);
  m.unlock('audio/now.m4a'); m.unlockAll();
  assert.equal(cur.e.plays, 1); assert.equal(cur.level, 0.6, 'the music playing keeps its level');
  cur.e.pause(); m.held = cur;
  m.unlockAll(); assert.equal(cur.e.plays, 1, 'nor a held track'); assert.equal(cur.e.src, 'audio/now.m4a');
});
test('unlock (rc.8 review): a play that never settles (a stalled fetch) is given up after unlockMs: paused, let go, tried again', async () => {
  assert.equal(UNLOCK_MS, 3000);
  const { m } = rig({ unlockMs: 20 });
  const t = m.track('audio/stall.m4a', { load: false });
  t.e.play = () => { t.e.plays++; t.e.paused = false; return new Promise(() => {}); };
  m.unlock('audio/stall.m4a');
  assert.equal(t.priming, true);
  await sleep(40);
  assert.equal(t.priming, false); assert.equal(t.unlocked, false); assert.equal(t.e.paused, true); assert.equal(t.e.src, '', 'let go');
  m.unlock('audio/stall.m4a'); assert.equal(t.e.plays, 2);
});
test('unlockAll (rc.8 review): every track, and SPARES elements for the tracks made after the press (a late slide, a drop, a click, `start`)', async () => {
  assert.equal(SPARES, 12);
  const { m, made } = rig({ spareCount: 3 });
  const early = m.track('audio/drop.m4a');   // a drop's file, loaded ahead before any press
  m.unlockAll();
  assert.equal(made.length, 4, 'the track, and three spares');
  assert.deepEqual(made.slice(1).map((e) => [silent(e), e.sounded[0]]), [[true, 0], [true, 0], [true, 0]], 'each spare plays silence at volume 0');
  assert.equal(m.spares(), 3, 'ready as soon as their play is called (WebKit may take a while to start one)');
  await sleep(5);
  assert.equal(early.unlocked, true); assert.equal(m.spares(), 3);
  assert.ok(made.slice(1).every((e) => e.paused && e.src === ''), 'spares paused, no source');
  m.unlockAll(); assert.equal(made.length, 4, 'topped up only');
  // made after the press: a spare, unlocked, with its own file
  const late = m.track('audio/late-cue.m4a');
  assert.equal(late.unlocked, true); assert.equal(late.e, made[1 + 2], 'the last spare'); assert.equal(late.e.src, 'audio/late-cue.m4a'); assert.equal(late.e.preload, 'auto');
  assert.equal(late.e.dataset.stageMusic, '1');
  const far = m.track('audio/far.m4a', { load: false });
  assert.equal(far.unlocked, true); assert.equal(far.e.src, '', 'a spare with no file yet');
  m.begin('audio/far.m4a', 0.5); assert.equal(far.e.src, 'audio/far.m4a'); assert.equal(far.e.paused, false);
  assert.equal(m.spares(), 1); m.unlockAll(); assert.equal(made.length, 6, 'the next press tops them up');
});
test('unlockAll (rc.8 review): a spare taken before its play settles keeps the track; a refusal that comes late takes the unlock back; other ends count', async () => {
  const settle = [];
  const { m, made } = rig({ spareCount: 2 });
  const hold = (e) => { e.play = () => { e.plays++; e.paused = false; return new Promise((ok, no) => settle.push({ e, ok, no })); }; };
  // the spares' plays are held: made by unlockAll, so patch the factory's next elements through made[]
  const orig = made.push.bind(made);
  made.push = (e) => { hold(e); return orig(e); };
  m.unlockAll();
  assert.equal(m.spares(), 2);
  const t = m.track('audio/now.m4a');   // taken while its silence still plays
  assert.equal(t.unlocked, true); assert.equal(t.e.src, 'audio/now.m4a');
  settle.find((x) => x.e === t.e).no(Object.assign(new Error('no'), { name: 'NotAllowedError' }));
  await sleep(5);
  assert.equal(t.unlocked, false, 'refused after all: the track is locked, the next press unlocks it');
  const other = settle.find((x) => x.e !== t.e);
  other.no(Object.assign(new Error('wav'), { name: 'NotSupportedError' }));
  await sleep(5);
  assert.equal(m.spares(), 1, 'a source the browser will not decode: the unlock stands (it was called in the press)');
});
test('leavesForward (rc.8 review): the press that goes on to the next slide, by Slidev\'s own keys', () => {
  assert.equal(leavesForward({ key: 'ArrowRight', clicks: 2, clicksTotal: 2 }), true);
  assert.equal(leavesForward({ key: 'ArrowRight', clicks: 1, clicksTotal: 2 }), false, 'a click within the slide');
  assert.equal(leavesForward({ key: 'ArrowRight', shiftKey: true, clicks: 0, clicksTotal: 3 }), true, '⇧→: the next slide');
  assert.equal(leavesForward({ key: 'ArrowDown', clicks: 0, clicksTotal: 3 }), true, '↓: the next slide');
  assert.equal(leavesForward({ key: ' ', code: 'Space' }), true);
  assert.equal(leavesForward({ key: ' ', code: 'Space', shiftKey: true }), false, '⇧Space goes back');
  assert.equal(leavesForward({ key: 'PageDown' }), true, 'a clicker');
  for (const key of ['ArrowLeft', 'ArrowUp', 'PageUp', 'p', '+', 'Shift']) assert.equal(leavesForward({ key }), false, key);
  assert.equal(leavesForward(), false);
});
test('loadsAhead (rc.8 review): a slide\'s files load while it is the current slide or the next, never deck-wide', () => {
  assert.equal(loadsAhead(5, 5), true); assert.equal(loadsAhead(4, 5), true);
  assert.equal(loadsAhead(3, 5), false); assert.equal(loadsAhead(6, 5), false); assert.equal(loadsAhead(1, 13), false);
});
test('cuesToPrime (rc.8): the current slide\'s cues always, the next slide\'s only with no clip buffering, none further', () => {
  const cues = new Map([['a.m4a', new Set([5])], ['b.m4a', new Set([6, 9])], ['c.m4a', new Set([2])], ['d.m4a', new Set([3])]]);
  assert.deepEqual(cuesToPrime(cues, 2, false), ['c.m4a']);
  assert.deepEqual(cuesToPrime(cues, 2, true), ['c.m4a', 'd.m4a']);
  assert.deepEqual(cuesToPrime(cues, 5, true), ['a.m4a', 'b.m4a']);
  assert.deepEqual(cuesToPrime(cues, 5, false), ['a.m4a']);
  assert.deepEqual(cuesToPrime(cues, 7, true), []);
  assert.deepEqual(cuesToPrime(new Map(), 1, true), []);
});
test('clipsBuffering / afterClips (rc.8): read html[data-video-buffering]; a load waits until it goes', () => {
  const doc = { documentElement: { dataset: {} } };
  assert.equal(clipsBuffering(doc), false);
  let ran = 0;
  afterClips(() => ran++, doc); assert.equal(ran, 1, 'nothing buffering: at once');
  doc.documentElement.dataset.videoBuffering = '1';
  assert.equal(clipsBuffering(doc), true);
  assert.equal(clipsBuffering(null), false);
  // a MutationObserver stand-in: the callback runs when the attribute changes
  const obs = [];
  globalThis.MutationObserver = class { constructor(f) { this.f = f; obs.push(this); } observe() {} disconnect() { this.off = true; } };
  try {
    const cancel = afterClips(() => ran++, doc);
    assert.equal(ran, 1, 'held while the clip buffers');
    obs[0].f(); assert.equal(ran, 1, 'still buffering: still held');
    delete doc.documentElement.dataset.videoBuffering; obs[0].f();
    assert.equal(ran, 2); assert.ok(obs[0].off, 'observer let go');
    doc.documentElement.dataset.videoBuffering = '1';
    const c2 = afterClips(() => ran++, doc); c2(); assert.ok(obs[1].off, 'cancelled'); assert.equal(ran, 2);
    cancel();
  } finally { delete globalThis.MutationObserver; }
});

// rc.9: the press that unlocks the music listens from the stage's boot, not from the first <StageSoundtrack>'s mount:
// a full-screen press on a slide far from the music, then the talk driven from the presenter's window, left Safari
// refusing every track (the venue suite's music-press-before-any-soundtrack)
test('installMusicPress: a press before any soundtrack unlocks the spares; once a window; nothing in the presenter\'s window', () => {
  const G = soundtrackState();
  G.press?.(); G.cues.clear();
  const on = {};
  const win = { addEventListener(t, f) { (on[t] ||= []).push(f); }, removeEventListener(t, f) { on[t] = (on[t] || []).filter((x) => x !== f); } };
  const calls = [];
  const m = { pending: () => calls.push('pending'), prime: (s) => calls.push(`prime ${s}`), track: (s, o) => calls.push(`track ${s} ${o?.load}`), unlockAll: () => calls.push('unlockAll') };
  const nav = { currentSlideNo: { value: 9 }, clicks: { value: 0 }, clicksTotal: { value: 0 } };
  let presenter = false;
  const off = installMusicPress({ nav, win, m, live: () => !presenter });
  assert.equal(typeof G.press, 'function');
  assert.equal(installMusicPress({ nav, win, m }), off);                        // a second install (a soundtrack's) is the same one
  assert.equal(on.keydown.length, 1); assert.equal(on.pointerdown.length, 1);
  // the first press, no soundtrack mounted, no cue known: what was asked to play plays, and the spares are unlocked
  on.keydown[0]({ type: 'keydown', key: 'Shift' });
  assert.deepEqual(calls, ['pending', 'unlockAll']);
  assert.equal(m.pending, null);
  // a cue registered later: the press on its slide primes it, the others are made without loading
  G.cues.set('audio/cue.ogg', new Set([9])); G.cues.set('audio/far.ogg', new Set([20]));
  calls.length = 0;
  on.pointerdown[0]({ type: 'pointerdown' });
  assert.deepEqual(calls, ['prime audio/cue.ogg', 'track audio/cue.ogg false', 'track audio/far.ogg false', 'unlockAll']);
  // the presenter's window (and print): a press unlocks nothing
  presenter = true; calls.length = 0;
  on.keydown[0]({ type: 'keydown', key: 'ArrowRight' });
  assert.deepEqual(calls, []);
  off();
  assert.equal(G.press, null);
  assert.equal(on.keydown.length, 0); assert.equal(on.pointerdown.length, 0);
  G.cues.clear();
  // the stage installs it at its boot, outside print; a soundtrack only where there is no stage, and no longer its own
  const stage = read('../components/Stage.vue'), track = read('../components/StageSoundtrack.vue');
  assert.match(stage, /if \(!printing\.value\) installMusicPress\(\{ nav, live: \(\) => !printing\.value && !nav\.isPrintMode\?\.value && !nav\.isPresenter\?\.value \}\)/);
  assert.ok(stage.indexOf('installMusicPress({') < stage.indexOf("if (still) { staticBg.value = true"), 'installed before a still stage returns');
  assert.match(track, /installMusicPress\(\{ nav, live: /);
  assert.doesNotMatch(track, /addEventListener\('keydown'/);
});

// rc.10, from LPPM's finale (16 Dec 2026): slide 14 is <StageSoundtrack src="audio/starfire_lhcb.m4a" :level="0.85"
// :drop="{ clock: 'clip', at: 18.05, file: 'audio/starfire_lhcb.m4a', hit: 11.86, duck: 5.5, out: 0, … }" />, the
// Starfire bed playing at 0.15 from the slides before. The tag's arrive() faded whatever played to its own level, so
// the bed rose toward 0.85 at the slide's entry, while the drop, counted on the clip's clock (which starts only when the
// clip plays, up to ~1.5 s later), was to take it at 5.5 s: the bed played loud through the clip's opening until the
// duck. The talk held it with a second tag (src bed, level 0.15) whose arrive came after. On a slide with a drop the
// level is the drop's (its file at the peak, and the duck's `out` of it): a track playing that is not the tag's own
// `src` keeps its level until the drop takes it.
test('arrivalOf (rc.10): on a drop slide another piece playing keeps its level until the drop takes it; the tag’s own piece and a slide without a drop as before', () => {
  const lppm = { src: 'audio/starfire_lhcb.m4a', level: 0.85, drop: { clock: 'clip', at: 18.05, file: 'audio/starfire_lhcb.m4a', hit: 11.86, duck: 5.5, out: 0, fade: 3000, xfade: 5000, quiet: 1 } };
  const bed = { forward: true, playing: true, current: 'audio/starfire_bed.m4a', currentTime: 400 };
  assert.equal(arrivalOf(lppm, bed), null, 'the bed is not raised to the drop file’s level');
  // the tag's own piece playing (a step back from slide 15): its level on this slide
  assert.deepEqual(arrivalOf(lppm, { ...bed, current: 'audio/starfire_lhcb.m4a' }), { fadeTo: 0.85, ms: 1200 });
  // Tokyo's finale: src is the bed, the drop's file another: the bed's level on this slide
  const tokyo = { src: 'audio/wonder_bed.m4a', level: 0.46, start: true, drop: { at: 14.3, file: 'audio/starfire_finale_tokyo_d.m4a', hit: 10.3, duck: 0, out: 0 } };
  assert.deepEqual(arrivalOf(tokyo, { ...bed, current: 'audio/wonder_bed.m4a' }), { fadeTo: 0.46, ms: 1200 });
  assert.deepEqual(arrivalOf(tokyo, { forward: true, playing: false, current: null, currentTime: 0 }), { begin: 'audio/wonder_bed.m4a', level: 0.46 });
  // no drop: whatever plays goes to the slide's level, as up to rc.9 (Innoday's and Karjera's slides)
  assert.deepEqual(arrivalOf({ src: 'audio/starfire_bed.m4a', level: 0.15 }, { ...bed, current: 'audio/starfire_lhcb.m4a' }), { fadeTo: 0.15, ms: 1200 });
  assert.equal(arrivalOf({ src: 'audio/starfire_bed.m4a', level: 0.15 }, { ...bed, playing: false }), null);
  // start only forward and with nothing playing; resync's two files
  assert.equal(arrivalOf({ src: 'a.m4a', level: 0.3, start: true }, { forward: false, playing: false, current: null, currentTime: 0 }), null);
  const fin = { src: 'a.m4a', tail: 'b.m4a', tailAt: 20, level: 0.5, resync: true };
  assert.deepEqual(arrivalOf(fin, { forward: true, playing: false, current: null, currentTime: 0 }), { begin: 'b.m4a', level: 0.5 });
  assert.deepEqual(arrivalOf(fin, { forward: true, playing: true, current: 'a.m4a', currentTime: 12 }), { crossfade: 'b.m4a', level: 0.5, ms: 1500 });
  assert.deepEqual(arrivalOf(fin, { forward: true, playing: true, current: 'a.m4a', currentTime: 25 }), { fadeTo: 0.5, ms: 1200 });
});
test('arrivalOf (rc.10), as the music hears it: LPPM’s bed stays at 0.15 through the clip’s opening, then the drop’s duck takes it', () => {
  const { m } = rig();
  const t = playing(m, 'audio/starfire_bed.m4a', 0.15); m.set(t, 0.15);
  const a = arrivalOf({ src: 'audio/starfire_lhcb.m4a', level: 0.85, drop: { clock: 'clip', duck: 5.5, out: 0 } }, { forward: true, playing: m.playing(), current: m.current.src, currentTime: 400 });
  applyArrival(m, a);
  assert.equal(t.level, 0.15); assert.equal(t.e.volume, 0.15);
  // the duck (StageSoundtrack's drop at 5.5 s of the clip): out 0 of the level
  m.fadeTo(0.85 * 0, 3000); assert.equal(t.level, 0);
});
test('StageSoundtrack’s arrive() goes through arrivalOf (rc.10)', () => {
  const src = read('../components/StageSoundtrack.vue');
  assert.match(src, /applyArrival\(music, arrivalOf\(props, \{ forward: prev == null \|\| prev < page\(\), playing: music\.live\(\), current: music\.current\?\.src \?\? null, currentTime: music\.current\?\.e\?\.currentTime \?\? 0 \}\)\)/);
  assert.doesNotMatch(src, /if \(music\.playing\(\)\) music\.fadeTo\(props\.level, 1200\)/);
});

// rc.10: musicClock ran ahead of the music as heard. Found by LPPM's finale (16 Dec 2026): the boom, played as a Web
// Audio voice on the music's clock, came 33-39 ms before the music's arrival in a headless walk. Measured again here with
// this module in Chromium (a click in the track, a Web Audio click scheduled on musicClock, the machine's output
// recorded): musicClock ran 87-106 ms ahead of the element's currentTime for the whole track, and crossed a second
// 93-123 ms before that second was heard; the Web Audio voice, itself heard the context's output latency (~0.1 s) after
// it was scheduled, came 1-22 ms early. The clock's anchor (context time minus element time) was taken from one
// reading, the first after `playing`, when the element's time is least like its sound (its output is starting: the
// time crawls, then catches up), and taken again only when 0.3 s off. Now the anchor is the median of the readings over
// the last 2 s (those of the first 0.3 s after `playing` only while there are no others), follows them at once for the
// first 1.5 s, and after that moves at most 2 % of the time elapsed, so the clock stays smooth; a jump past 0.3 s (a
// seek, a stall) is taken at once.
test('trackClock (rc.10): an element whose time crawls while its output starts: the clock is on the sound once it runs, not 0.1 s ahead for the track', () => {
  const c = trackClock(); c.reset(100);
  // heard: the track's second s at context time 100.135 + s; the element's time crawls for 0.15 s, then runs, and its
  // reading carries ±10 ms of jitter (Chromium's interpolated currentTime)
  const heard = (now) => Math.max(0, now - 100.135);
  const elem = (now, i) => (now < 100.15 ? (now - 100) * 0.1 : Math.max(0, heard(now) + 0.01 * Math.sin(i * 1.7)));
  let worst = 0, last = -1, back = 0;
  for (let i = 0; i < 600; i++) {                       // 10 s of frames, one reading each
    const now = 100 + i / 60, t = c.read(now, elem(now, i));
    if (now > 102) worst = Math.max(worst, Math.abs(t - heard(now)));
    if (now > 101.5 && t < last) back++;
    last = t;
  }
  assert.ok(worst < 0.006, `off the sound by ${(worst * 1000).toFixed(1)} ms after 2 s`);
  assert.equal(back, 0, 'after the first 1.5 s it never steps back');
  // the rc.9 clock: one anchor from the first reading
  const old = (now) => now - (100 + 1 / 60 - elem(100 + 1 / 60, 1));
  assert.ok(Math.abs(old(105) - heard(105)) > 0.1, 'rc.9 was 0.1 s ahead');
});
test('trackClock (rc.10): a seek or a stall is taken at once; a small change of the output’s delay is followed smoothly', () => {
  const c = trackClock(); c.reset(0);
  let t = 0;
  for (let i = 0; i < 300; i++) t = c.read(i / 60, i / 60);
  assert.ok(Math.abs(t - 299 / 60) < 1e-9);
  // a seek to 40 s
  assert.ok(Math.abs(c.read(5.01, 40) - 40) < 1e-9);
  // the output's delay grows by 40 ms (a new device): the element's time steps back 40 ms; the clock follows at ≤ 2 %
  const base = 5.01 - 40, ts = [];
  for (let i = 1; i <= 360; i++) { const now = 5.01 + i / 60; ts.push([now, c.read(now, now - base - 0.04)]); }
  for (let i = 1; i < ts.length; i++) {
    const rate = (ts[i][1] - ts[i - 1][1]) / (ts[i][0] - ts[i - 1][0]);
    assert.ok(rate >= 0.98 - 1e-9 && rate <= 1.02 + 1e-9, `rate ${rate} at ${i}`);
  }
  const [now, last] = ts[ts.length - 1];
  assert.ok(Math.abs(last - (now - base - 0.04)) < 0.002, 'on the new delay within 6 s');
});
test('musicClock (rc.10): the context’s time between readings, the median anchor, the element’s own time while it waits for data', () => {
  const { m, ctx } = rig();
  const t = playing(m, 'audio/a.m4a', 0.5);
  t.e.currentTime = 12; assert.equal(m.musicClock(), 12);
  ctx.currentTime = 100.2; assert.ok(Math.abs(m.musicClock() - 12.2) < 1e-9);
  // a stall (waiting for data): the element's own time, and from the next `playing` the clock is taken afresh
  t.e.fire('waiting'); ctx.currentTime = 101; assert.equal(m.musicClock(), 12);
  t.e.currentTime = 12.01; t.e.fire('playing'); assert.ok(Math.abs(m.musicClock() - 12.01) < 1e-9);
});

// The music's sound and the effects' context leave the machine with a delay: what the context renders at its
// currentTime is heard baseLatency + outputLatency later (Chromium and Firefox report both; Safari only baseLatency and
// getOutputTimestamp). A Web Audio voice (a deck's ctx.audio(), a sample) that should sound on a second of the music
// starts that much before it: music.voiceAt(src, s). Where the platform reports nothing usable, no correction.
test('outputDelay (rc.10): baseLatency + outputLatency where reported, else the output timestamp, else 0; never more than 0.5 s', () => {
  assert.ok(Math.abs(outputDelay({ baseLatency: 0.0116, outputLatency: 0.08, currentTime: 10 }) - 0.0916) < 1e-9);
  // Safari: no outputLatency; the output timestamp says which context second is being heard
  assert.ok(Math.abs(outputDelay({ baseLatency: 0.005, currentTime: 10, getOutputTimestamp: () => ({ contextTime: 9.97, performanceTime: 1 }) }) - 0.03) < 1e-9);
  assert.equal(outputDelay({ currentTime: 10, getOutputTimestamp: () => ({ contextTime: 0, performanceTime: 0 }) }), 0, 'not running yet');
  assert.equal(outputDelay({ currentTime: 10 }), 0);
  assert.equal(outputDelay({ outputLatency: 3, currentTime: 10 }), 0, 'nonsense: none');
  assert.equal(outputDelay({ outputLatency: NaN, baseLatency: -1, currentTime: 10 }), 0);
  assert.equal(outputDelay(null), 0);
});
test('music.voiceAt (rc.10): the context time at which a voice sounds on a second of the music', () => {
  const ctx = Object.assign(fakeContext(), { baseLatency: 0.01, outputLatency: 0.09 });
  const { m } = rig({ ctx });
  assert.equal(m.voiceAt('audio/a.m4a', 2), null, 'no track playing');
  const t = playing(m, 'audio/a.m4a', 0.5); t.e.currentTime = 1.5;
  // the music is heard at 1.5 s now (context 100): its 2.0 s in 0.5 s, so the voice starts 0.1 s before that
  assert.ok(Math.abs(m.voiceAt('audio/a.m4a', 2) - 100.4) < 1e-9);
  assert.ok(Math.abs(m.musicLatency() - 0.1) < 1e-9);
});

// (rc.11) The watch. CI 22 Dec 2026, WebKit on Linux: slide 14's track said `playing`, play() resolved, and its clock
// stood at 0.003 s for good with 0-65 s of the file buffered (readyState back to 2, `waiting`); LPPM's music was not
// heard on a Mac and nothing said so. An element as a real one is around a load(): paused, its time back to 0.
function stuckRig(opts = {}) {
  const reports = [];
  const r = rig({ stuckMs: 60, waitMs: 300, firstWaitMs: 300, watchMs: 10, report: (x) => reports.push({ ...x }), ...opts });
  const t = playing(r.m, 'a.ogg', 0.5);
  const e = t.e;
  e.ranges = []; e.readyState = 4; e.networkState = 1;
  e.buffered = { get length() { return e.ranges.length; }, start: (i) => e.ranges[i][0], end: (i) => e.ranges[i][1] };
  e.load = () => { e.loads++; e.paused = true; e.currentTime = 0; };
  e.loads = 0;   // the track's own load when it was made
  return { ...r, t, e, reports, said: (k) => (k ? reports.filter((x) => x.music === k) : reports) };
}
test('bufferedAhead (rc.11): the seconds buffered past a second, 0 outside every range', () => {
  const e = { buffered: { length: 2, start: (i) => [0, 239][i], end: (i) => [13.7, 240][i] } };
  assert.equal(bufferedAhead(e, 0.003).toFixed(3), '13.697');
  assert.equal(bufferedAhead(e, 20), 0);
  assert.equal(bufferedAhead({}, 1), 0);
  assert.ok(STUCK_MS <= 2000 && WAIT_MS > STUCK_MS && RELOADS >= 1);
});
test('the watch (rc.11): WebKit buffering a stream (readyState 2, fetching) with 13 s buffered is not stalled before waitMs: a reload would start its wait again', async () => {
  const { e, said } = stuckRig();
  e.currentTime = 0; e.ranges = [[0, 13.2]]; e.readyState = 2; e.networkState = 2;
  await sleep(150);
  assert.equal(said('stalled').length, 0);
  assert.equal(e.loads, 0);
  e.readyState = 4; e.networkState = 1;   // its fetch stops with 14 s, and still it does not play: stuckMs from now
  await sleep(30);
  assert.equal(e.loads, 0, 'not at once');
  await sleep(80);
  assert.equal(e.loads, 1);
  assert.equal(said('stalled')[0].data, true);
});
test('the watch (rc.11): playing, its clock still with its data there: stalled said after stuckMs, reloaded at its second, played on; playing once it moves', async () => {
  const { m, e, said } = stuckRig();
  e.currentTime = 5.2; e.ranges = [[0, 18]];
  await sleep(30);
  assert.equal(said('stalled').length, 0, 'not before stuckMs');
  await sleep(80);
  assert.equal(said('stalled').length, 1);
  assert.deepEqual({ ...said('stalled')[0] }, { music: 'stalled', track: 'a.ogg', stalledAt: 5.2, data: true, press: false });
  assert.equal(e.loads, 1, 'reloaded');
  const plays = e.plays;
  e.fire('loadedmetadata');
  assert.equal(e.currentTime, 5.2, 'at the second it stood at');
  assert.equal(e.plays, plays + 1, 'played again');
  e.fire('playing');
  assert.equal(m.current.stalled, true);
  await sleep(30);   // its first reading after the play: where it took up
  e.currentTime = 5.9;
  await sleep(40);
  assert.equal(m.current.stalled, false);
  assert.equal(said('playing').at(-1)?.track, 'a.ogg', 'the line says playing again');
});
test('the watch (rc.11): no data past its second (a slow start, a stalled fetch): nothing before waitMs, then the same reload', async () => {
  const { e, said } = stuckRig();
  e.currentTime = 0; e.ranges = [];
  await sleep(150);
  assert.equal(said('stalled').length, 0, 'a slow start is no stall');
  assert.equal(e.loads, 0);
  await sleep(250);
  assert.equal(said('stalled').length, 1);
  assert.equal(said('stalled')[0].data, false);
  assert.equal(e.loads, 1);
});
test('the watch (rc.11): a track paused, held, ended or going out is not watched', async () => {
  for (const how of ['paused', 'held', 'ended', 'out']) {
    const { m, e, said } = stuckRig();
    e.currentTime = 3; e.ranges = [[0, 20]];
    if (how === 'paused') e.paused = true;
    if (how === 'held') m.hold();
    if (how === 'ended') e.ended = true;
    if (how === 'out') m.set(m.current, 0);
    await sleep(120);
    assert.equal(said('stalled').length, 0, how);
    assert.equal(e.loads, 0, how);
  }
});
test('the watch (rc.11): RELOADS at most while the clock stands; then the next press tries again', async () => {
  const { m, e, said } = stuckRig({ reloads: 2 });
  e.currentTime = 4; e.ranges = [[0, 30]];
  for (let k = 1; k <= 2; k++) {
    for (let i = 0; i < 40 && e.loads < k; i++) await sleep(10);
    assert.equal(e.loads, k);
    e.fire('loadedmetadata'); e.fire('playing');   // plays, and stands again at 4
    e.ranges = [[0, 30]];
  }
  await sleep(200);
  assert.equal(e.loads, 2, 'no third reload while it stands');
  assert.equal(said('stalled').at(-1).press, true, 'the line says to press');
  assert.equal(typeof m.pending, 'function');
  m.pending(); m.pending = null;
  assert.equal(e.loads, 3, 'the press reloads it');
});
test('the watch (rc.11): a reload whose play is refused says so and waits for the next press', async () => {
  const { m, e, said } = stuckRig();
  e.currentTime = 2; e.ranges = [[0, 9]];
  await sleep(110);
  assert.equal(e.loads, 1);
  e.play = () => Promise.reject(Object.assign(new Error('no gesture'), { name: 'NotAllowedError' }));
  e.fire('loadedmetadata');
  await sleep(5);
  assert.equal(said('refused').length, 1);
  assert.equal(typeof m.pending, 'function');
});

// ---- (rc.11 review) the five blockers and the smaller points ----
const until = async (f, ms = 1000) => { for (let i = 0; i < ms / 5; i++) { if (f()) return true; await sleep(5); } return !!f(); };
const fast = { retryMs: 80, slowMs: 300, answerMs: 200 };
test('blocker 1 (rc.11 review): a reload that fails stays stalled (red), is tried again by itself, and plays on once the line is back', async () => {
  const { m, e, said } = stuckRig(fast);
  e.currentTime = 7; e.ranges = [[0, 30]];
  assert.ok(await until(() => e.loads === 1), 'the watch reloads it');
  e.fire('error');   // the line is down
  assert.equal(said('stalled').at(-1).data, false, 'still stalled, no data');
  assert.equal(said('paused').length, 0, 'not a plain "paused" that no press helps');
  assert.equal(typeof m.pending, 'function', 'a press tries at once');
  assert.ok(await until(() => e.loads === 2), 'tried again without a press');
  e.fire('error');
  assert.ok(await until(() => e.loads === 3));
  // the line is back: its metadata, played on from its second
  e.fire('loadedmetadata');
  assert.equal(e.currentTime, 7); assert.equal(e.paused, false);
  e.fire('playing'); await sleep(30); e.currentTime = 7.8;
  assert.ok(await until(() => said('playing').length && said('playing').at(-1) === said().at(-1)), 'the line says playing');
  assert.equal(m.current.stalled, false);
});
test('blocker 1 (rc.11 review): a reload with no answer is given up after answerMs and tried again', async () => {
  const { e, said } = stuckRig(fast);
  e.currentTime = 3; e.ranges = [[0, 30]];
  assert.ok(await until(() => e.loads === 1));
  // nothing comes: no metadata, no error
  assert.ok(await until(() => e.loads === 2, 1000), 'tried again after answerMs');
  assert.equal((e.on.loadedmetadata || []).length <= 2, true, 'the first try\'s listeners let go');
  assert.ok(said('stalled').length >= 1);
  assert.equal(said('paused').length, 0);
});
test('blocker 2 (rc.11 review): a leave during a reload: the track is live, faded out, and not played when its metadata comes', async () => {
  const { m, e, said } = stuckRig(fast);
  e.currentTime = 5; e.ranges = [[0, 30]];
  assert.ok(await until(() => e.loads === 1));
  assert.equal(m.playing(), false, 'paused while it loads');
  assert.equal(m.live(), true, 'but live: a leave fades it out');
  m.fade(m.current, 0, 0, () => e.pause());   // StageSoundtrack's leave
  const plays = e.plays;
  e.fire('loadedmetadata');
  assert.equal(e.plays, plays, 'not played on the slide without music');
  assert.equal(e.currentTime, 5, 'stopped where it was');
  assert.equal(said().at(-1).music, 'paused');
  await sleep(400);
  assert.equal(e.loads, 1, 'no more tries');
});
test('blocker 2 (rc.11 review): a level change during a reload is kept', async () => {
  const { m, e } = stuckRig({ ...fast, answerMs: 5000 });
  e.currentTime = 5; e.ranges = [[0, 30]];
  assert.ok(await until(() => e.loads === 1));
  applyArrival(m, arrivalOf({ src: 'a.ogg', level: 0.1 }, { playing: m.live(), current: 'a.ogg' }));
  await sleep(1300);
  e.fire('loadedmetadata');
  assert.equal(e.paused, false);
  assert.ok(Math.abs(e.volume - 0.1) < 1e-9, `at the slide's level, not 0.5: ${e.volume}`);
});
test('blocker 2 (rc.11 review): StageSoundtrack asks music.live() for a leave, an arrival and a cue', () => {
  const vue = read('../components/StageSoundtrack.vue');
  assert.match(vue, /playing: music\.live\(\)/);
  assert.match(vue, /!G\.pages\.has\(n\) && t && \(music\.live\(\)/);
  assert.doesNotMatch(vue, /music\.playing\(\)/, 'no caller left on music.playing()');
});
test('blocker 2 (rc.11 review): a hold during a reload: not played when its metadata comes; the unhold plays it from its second', async () => {
  const { m, e, said } = stuckRig(fast);
  e.currentTime = 6; e.ranges = [[0, 30]];
  assert.ok(await until(() => e.loads === 1));
  m.hold();
  assert.equal(said().at(-1).music, 'held');
  e.fire('loadedmetadata');
  assert.equal(e.paused, true);
  m.unhold();
  assert.equal(e.paused, false); assert.equal(e.currentTime, 6);
});
test('blocker 3 (rc.11 review): after RELOADS it goes on trying every slowMs without a press, and says to press', async () => {
  const { m, e, said } = stuckRig({ ...fast, reloads: 2 });
  e.currentTime = 4; e.ranges = [[0, 30]];
  for (let k = 1; k <= 2; k++) {
    assert.ok(await until(() => e.loads === k));
    e.fire('loadedmetadata'); e.fire('playing');
  }
  assert.ok(await until(() => said('stalled').at(-1)?.press === true), 'the line says to press');
  assert.equal(said('stalled').at(-1).stalledAt, 4);
  assert.ok(await until(() => e.loads === 3, 1500), 'tried again without a press');
  e.fire('error');
  assert.ok(await until(() => e.loads === 4, 1500), 'and again');
  assert.equal(said('stalled').at(-1).press, true);
  // the press: at once, and quick tries again
  m.pending(); m.pending = null;
  assert.equal(e.loads, 5);
});
test('blocker 4 (rc.11 review): begun again during a reload: no jump to the old second, the stall and its tries forgotten', async () => {
  const { m, e, t } = stuckRig({ ...fast, reloads: 1 });
  e.currentTime = 60; e.ranges = [[0, 90]];
  assert.ok(await until(() => e.loads === 1));
  m.begin('a.ogg', 0.5);   // a slide's start: from its top
  assert.equal(t.stalled, false); assert.equal(t.reloads, 0); assert.equal(t.reloading, null); assert.equal(m.pending, null);
  e.paused = false; e.fire('loadedmetadata');   // the old reload's answer
  assert.equal(e.currentTime, 0, 'not moved to 60 s');
  e.fire('playing'); e.currentTime = 10;
  await sleep(50);
  assert.equal(m.pending, null, 'no press left to reload it');
  assert.equal(e.currentTime, 10);
});
test('blocker 4 (rc.11 review): a track that stood through its reloads, begun again, plays and is watched afresh', async () => {
  const { m, e, t, said } = stuckRig({ ...fast, reloads: 1 });
  e.currentTime = 60; e.ranges = [[0, 90]];
  assert.ok(await until(() => e.loads === 1));
  e.fire('loadedmetadata'); e.fire('playing');
  assert.ok(await until(() => said('stalled').at(-1)?.press === true));
  m.fade(t, 0, 0, () => e.pause()); e.pause();   // left, and back: begun from its top
  m.begin('a.ogg', 0.5); e.fire('playing');
  assert.equal(t.stalled, false); assert.equal(t.reloads, 0);
  for (let s = 0.2; s < 2; s += 0.2) { e.currentTime = s; await sleep(15); }
  assert.equal(e.loads, 1, 'no reload of a healthy track');
  assert.equal(said().at(-1).music, 'playing');
});
test('blocker 5 (rc.11 review): under the recorder (__stageMaxDt) and in print nothing is watched or reloaded', async () => {
  globalThis.__stageMaxDt = 1 / 30;
  try {
    const { e, said } = stuckRig();
    e.currentTime = 2; e.ranges = [[0, 30]];
    await sleep(500);
    assert.equal(e.loads, 0); assert.equal(said('stalled').length, 0);
  } finally { delete globalThis.__stageMaxDt; }
  const { e, said } = stuckRig({ quiet: () => true });   // print: the page's quiet says so
  e.currentTime = 2; e.ranges = [[0, 30]];
  await sleep(500);
  assert.equal(e.loads, 0); assert.equal(said('stalled').length, 0);
  assert.match(read('../stage/soundtrack.js'), /quiet: \(\) => !!globalThis\.__stageMaxDt \|\| printing\(\)/);
});
test('(rc.11 review) a download still arriving is no stall; a track not heard yet waits firstWaitMs for data', async () => {
  const { e, said } = stuckRig({ waitMs: 100, firstWaitMs: 100 });
  e.currentTime = 2; e.ranges = [[0, 2.2]]; e.readyState = 2; e.networkState = 2;
  for (let k = 0; k < 30; k++) { e.ranges = [[0, 2.2 + k * 0.1]]; await sleep(10); }   // 300 ms of data coming
  assert.equal(e.loads, 0, 'not while data comes');
  assert.ok(await until(() => e.loads === 1), 'once it stops');
  assert.equal(said('stalled').length, 1);
  const s = stuckRig({ waitMs: 50, firstWaitMs: 400 });
  s.e.currentTime = 0; s.e.ranges = []; s.e.readyState = 1; s.e.networkState = 2;
  await sleep(200);
  assert.equal(s.e.loads, 0, 'a slow first start is not cut short');
  assert.ok(await until(() => s.e.loads === 1));
  assert.ok(FIRST_WAIT_MS > WAIT_MS);
});
test('(rc.11 review) a clock jump (a laptop waking) is not a stand', async () => {
  let clock = 1e6;
  const { e } = stuckRig({ now: () => clock });
  e.currentTime = 3; e.ranges = [[0, 30]];
  await sleep(30);
  clock += 60000;   // asleep a minute
  e.currentTime = 3;
  await sleep(30);
  e.currentTime = 3.2;
  await sleep(30);
  assert.equal(e.loads, 0);
});
test('(rc.11 review) the reload count starts again once the clock has moved a second', async () => {
  const { e, said } = stuckRig({ reloads: 1 });
  e.currentTime = 4; e.ranges = [[0, 30]];
  assert.ok(await until(() => e.loads === 1));
  e.fire('loadedmetadata'); e.fire('playing');
  for (let s = 4; s <= 5.4; s += 0.2) { e.currentTime = s; await sleep(15); }   // it plays on, then stands again
  assert.ok(await until(() => e.loads === 2), 'a fresh quick try, not the slow one');
  assert.equal(said('stalled').at(-1).press, false);
});
test('(rc.11 review) a stall is said once, not on every look', async () => {
  const { e, said } = stuckRig({ reloads: 0 });
  e.currentTime = 4; e.ranges = [[0, 30]];
  await sleep(300);
  assert.equal(said('stalled').length, 1);
});
test('(rc.11 review) a reload of a track that never started leaves no press behind (the AbortError)', async () => {
  const { m, made } = rig();
  const t = m.track('a.ogg');
  t.e.play = () => { t.e.paused = false; return Promise.reject(Object.assign(new Error('cut'), { name: 'AbortError' })); };
  m.begin('a.ogg', 0.5);
  await sleep(5);
  assert.equal(m.pending, null);
  assert.ok(made.length);
});
test('(rc.11 review) with PLENTY_S buffered past a clock that stands, data still coming is no excuse: WebKit\'s stall with 65 s there', async () => {
  const { e, said } = stuckRig({ waitMs: 100, firstWaitMs: 2000 });
  e.currentTime = 0.0033; e.readyState = 2; e.networkState = 2;
  for (let k = 0; k < 40 && !e.loads; k++) { e.ranges = [[0, 20 + k]]; await sleep(10); }
  assert.equal(e.loads, 1, 'reloaded after waitMs, not after the whole file or firstWaitMs');
  assert.equal(said('stalled')[0].data, true);
});

// ---- (rc.11, second review) ----
test('F1: a late first byte with 15 s and more at once is not reloaded the look it comes', async () => {
  const { e, said } = stuckRig({ waitMs: 100, firstWaitMs: 400 });
  e.currentTime = 0; e.ranges = []; e.readyState = 1; e.networkState = 2;
  await sleep(200);   // past waitMs, short of firstWaitMs: no data yet
  e.ranges = [[0, 20]]; e.readyState = 2;   // a burst (WebKit buffers before it starts)
  await sleep(40);
  e.currentTime = 0.4; e.readyState = 4;   // and it sounds
  await sleep(60);
  assert.equal(e.loads, 0, 'healthy music reloaded');
  assert.equal(said('stalled').length, 0);
});
test('F2: a reload whose seek cannot reach the second: playing on from near its top ends the stall, and a press does not reload it', async () => {
  const { m, e, said } = stuckRig({ answerMs: 5000 });
  e.currentTime = 60; e.ranges = [[0, 90]];
  assert.ok(await until(() => e.loads === 1));
  e.fire('loadedmetadata'); e.currentTime = 0;   // the seek did not take (no byte ranges)
  e.fire('playing');
  for (let s = 0; s <= 1.2; s += 0.2) { e.currentTime = s; await sleep(15); }
  assert.equal(m.current.stalled, false);
  assert.equal(said().at(-1).music, 'playing');
  m.pending?.();
  assert.equal(e.loads, 1, 'the press did not send it back');
});
test('F3: data arriving before its second (a refill from the top, a seek pending) is not a stall', async () => {
  const { e } = stuckRig({ waitMs: 100, answerMs: 5000 });
  e.currentTime = 8; e.ranges = [[0, 30]];
  assert.ok(await until(() => e.loads === 1));
  e.fire('loadedmetadata'); e.fire('playing');
  e.currentTime = 8; e.seeking = true; e.readyState = 1; e.networkState = 2;
  for (let k = 1; k <= 30; k++) { e.ranges = [[0, k * 0.25]]; await sleep(10); }   // 300 ms of a refill
  assert.equal(e.loads, 1, 'reloaded while its data came');
});
test('F4: a reload with bytes arriving is not given up; one given up is tried again retryMs after, the next given longer', async () => {
  const { m, e } = stuckRig({ ...fast, answerMs: 100, retryMs: 150 });
  e.currentTime = 3; e.ranges = [[0, 30]];
  assert.ok(await until(() => e.loads === 1));
  for (let k = 0; k < 8; k++) { e.fire('progress'); await sleep(40); }   // 320 ms of bytes, answerMs 100
  assert.equal(e.loads, 1, 'given up while bytes came');
  assert.ok(await until(() => m.current.reloading == null, 500), 'given up once they stop');
  await sleep(80);
  assert.equal(e.loads, 1, 'not tried again at once');
  assert.ok(await until(() => e.loads === 2, 500));
  assert.equal(m.current.reloading.limit, 200, 'the next one waits longer');
});
test('F5, T1: a leave during an unanswered reload says paused at once; one between tries is live, faded out, not tried again', async () => {
  const a = stuckRig({ ...fast, answerMs: 5000 });
  a.e.currentTime = 5; a.e.ranges = [[0, 30]];
  assert.ok(await until(() => a.e.loads === 1));
  a.m.fade(a.m.current, 0, 0);
  assert.equal(a.said().at(-1).music, 'paused', 'no "stalled" left asking for a press');
  a.m.pending?.(); assert.equal(a.e.loads, 1);
  const b = stuckRig({ ...fast, retryMs: 300 });
  b.e.currentTime = 5; b.e.ranges = [[0, 30]];
  assert.ok(await until(() => b.e.loads === 1));
  b.e.fire('error');   // between tries: paused, stalled, no reload under way
  assert.equal(b.m.live(), true, 'live: StageSoundtrack fades it out');
  b.m.fade(b.m.current, 0, 0);
  assert.equal(b.said().at(-1).music, 'paused');
  await sleep(500);
  assert.equal(b.e.loads, 1, 'not tried again on the slide without music');
});
test('T1: a reload that fails after a leave says paused, not stalled', async () => {
  const { m, e, said } = stuckRig({ ...fast, answerMs: 5000 });
  e.currentTime = 5; e.ranges = [[0, 30]];
  assert.ok(await until(() => e.loads === 1));
  m.set(m.current, 0);
  e.fire('error');
  assert.equal(said().at(-1).music, 'paused');
  assert.equal(m.current.stalled, false);
});
test('F6: a track begun while another stood: the line no longer names the old one', async () => {
  const { m, e, said } = stuckRig({ ...fast, answerMs: 5000 });
  e.currentTime = 5; e.ranges = [[0, 30]];
  assert.ok(await until(() => e.loads === 1));
  const old = m.current;
  m.crossfade('b.ogg', 0.5);
  assert.deepEqual({ ...said().at(-1) }, { music: 'paused', track: 'a.ogg' });
  assert.equal(old.stalled, false); assert.equal(old.reloading, null);
});
test('F7: a hidden window (1 s timers) counts its gaps in full; a visible one with a long task, and a sleep, do not', async () => {
  let clock = 1e6;
  const h = stuckRig({ waitMs: 3000, firstWaitMs: 3000, stuckMs: 1500, hidden: () => true, now: () => (clock += 1000) });
  h.e.currentTime = 3; h.e.ranges = [[0, 30]];
  assert.ok(await until(() => h.e.loads === 1, 300), 'the stall seen after ~2 s of 1 s looks');
  let c2 = 1e6;
  const v = stuckRig({ waitMs: 3000, firstWaitMs: 3000, stuckMs: 1500, hidden: () => false, now: () => (c2 += 3000) });   // each look after a 3 s task
  v.e.currentTime = 3; v.e.ranges = [[0, 30]];
  await sleep(100);
  assert.equal(v.e.loads, 0, 'a held main thread counted as a stand');
});test('F8: WebKit\'s 3 ms crawl is not "heard": a track that never sounded keeps firstWaitMs', async () => {
  const { e } = stuckRig({ waitMs: 60, firstWaitMs: 400 });
  e.currentTime = 0; e.ranges = []; e.readyState = 1; e.networkState = 2;
  await sleep(30); e.currentTime = 0.0033;
  await sleep(200);
  assert.equal(e.loads, 0);
  assert.ok(await until(() => e.loads === 1));
});
test('F9: the watch stops while nothing should play, and starts again with the next play', async () => {
  let looks = 0;
  const { m, e } = stuckRig({ now: () => { looks++; return Date.now(); } });
  e.currentTime = 1; e.ranges = [[0, 30]];
  for (let s = 1; s < 1.5; s += 0.1) { e.currentTime = s; await sleep(15); }
  m.fade(m.current, 0, 0); e.pause();
  await sleep(40); const n = looks; await sleep(100);
  assert.equal(looks, n, 'no look while it is paused and let go');
  m.begin('a.ogg', 0.5);
  await sleep(50);
  assert.ok(looks > n, 'watched again');
});
test('T1: a slow reload\'s answer is watched afresh, not called stalled at once', async () => {
  const { m, e, said } = stuckRig({ waitMs: 200, firstWaitMs: 200, answerMs: 5000 });
  e.currentTime = 4; e.ranges = [];
  assert.ok(await until(() => e.loads === 1, 1000));
  await sleep(300);   // the answer comes late (past waitMs)
  e.fire('loadedmetadata'); e.fire('playing');
  e.currentTime = 4; e.readyState = 1; e.networkState = 2;
  await sleep(100);
  assert.equal(e.loads, 1, 'called stalled again at once');
  assert.equal(said('stalled').length, 1);
  assert.ok(m.current);
});
test('T1: a stall is said once while it waits for its next try', async () => {
  const { e, said } = stuckRig({ reloads: 0, slowMs: 1000 });
  e.currentTime = 4; e.ranges = [[0, 30]];
  assert.ok(await until(() => e.loads === 1));
  e.fire('error');
  await sleep(200);   // some 20 looks
  assert.equal(said('stalled').length, 2, 'the stall (data) and the failed try (no data), each once');
});
test('T1: the unhold of a stalled track tries again', async () => {
  const { m, e } = stuckRig({ ...fast, retryMs: 5000 });
  e.currentTime = 4; e.ranges = [[0, 30]];
  assert.ok(await until(() => e.loads === 1));
  e.fire('error');
  m.hold(); m.unhold();
  assert.equal(e.loads, 2);
});
test('(rc.11, second review) a reload from a server without byte ranges plays from the top, not stuck at a second it cannot reach', async () => {
  const { m, e, said } = stuckRig({ answerMs: 5000 });
  e.currentTime = 8; e.ranges = [[0, 30]];
  assert.ok(await until(() => e.loads === 1));
  e.seekable = { length: 1, start: () => 0, end: () => 0 };   // Chromium, no Accept-Ranges
  e.fire('loadedmetadata');
  assert.equal(e.currentTime, 0, 'not sent to 8 s');
  assert.equal(e.paused, false);
  e.fire('playing');
  for (let s = 0; s <= 1; s += 0.2) { e.currentTime = s; await sleep(15); }
  assert.equal(m.current.stalled, false);
  assert.equal(said().at(-1).music, 'playing');
  e.seekable = { length: 1, start: () => 0, end: () => 240 };
  const b = stuckRig({ answerMs: 5000 });
  b.e.currentTime = 8; b.e.ranges = [[0, 30]];
  assert.ok(await until(() => b.e.loads === 1));
  b.e.seekable = { length: 1, start: () => 0, end: () => 240 };
  b.e.fire('loadedmetadata');
  assert.equal(b.e.currentTime, 8, 'a seekable one goes back to its second');
});
test('(rc.11, second review) `progress` is data arriving: a refill Chromium does not show in `buffered` is not a stall', async () => {
  const { e } = stuckRig({ waitMs: 100, firstWaitMs: 100 });
  e.currentTime = 8; e.ranges = []; e.readyState = 1; e.networkState = 2;
  for (let k = 0; k < 30; k++) { e.fire('progress'); await sleep(10); }   // 300 ms of bytes, nothing buffered to see
  assert.equal(e.loads, 0, 'reloaded while bytes came');
  assert.ok(await until(() => e.loads === 1), 'once they stop');
});

test('(rc.11, review of the fixes) a refused track a press plays is watched: its clock standing then is reloaded', async () => {
  const { m, made } = rig({ stuckMs: 60, waitMs: 300, firstWaitMs: 300, watchMs: 10 });
  const t = m.track('a.ogg'); const e = t.e;
  e.ranges = [[0, 30]]; e.readyState = 4; e.networkState = 1;
  e.buffered = { get length() { return e.ranges.length; }, start: (i) => e.ranges[i][0], end: (i) => e.ranges[i][1] };
  const play = e.play;
  e.play = () => { e.paused = true; return Promise.reject(Object.assign(new Error('no gesture'), { name: 'NotAllowedError' })); };
  m.begin('a.ogg', 0.5);
  await sleep(60);   // refused: the watch stops
  e.play = play; e.load = () => { e.loads++; e.paused = true; }; e.loads = 0;   // (its own first load not counted)
  m.pending(); m.pending = null;   // the press in the audience's window
  e.fire('playing'); e.currentTime = 2;   // and it stands
  assert.ok(await until(() => e.loads >= 1), 'not watched after the press');
  assert.ok(made.length);
});
test('(rc.11, review of the fixes) F3: growth of what is buffered anywhere alone keeps it from a stall; a pending seek is not ready', async () => {
  const a = stuckRig({ waitMs: 100, firstWaitMs: 100 });
  a.e.currentTime = 8; a.e.ranges = [[0, 0.5]]; a.e.readyState = 1; a.e.networkState = 2;
  for (let k = 1; k <= 30; k++) { a.e.ranges = [[0, 0.5 + k * 0.2]]; await sleep(10); }
  assert.equal(a.e.loads, 0, 'a refill from the top called a stall');
  const b = stuckRig({ stuckMs: 40, waitMs: 400, firstWaitMs: 400 });
  b.e.currentTime = 8; b.e.ranges = [[0, 30]]; b.e.seeking = true;
  await sleep(200);
  assert.equal(b.e.loads, 0, 'a pending seek taken for a player that has what it needs');
});
test('(rc.11, review of the fixes) a clipAt track primed and begun in one tick: the line says it plays', async () => {
  const said = [];
  const { m } = rig({ report: (x) => said.push({ ...x }) });
  const t = m.track('c.ogg');
  m.prime('c.ogg'); m.begin('c.ogg', 0.5); t.e.fire('playing');
  await sleep(5);
  assert.equal(said.at(-1)?.music, 'playing');
});
