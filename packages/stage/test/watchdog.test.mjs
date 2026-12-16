// The frame-time watchdog (stage/watchdog.js): a machine still slow once the frame
// guard has done what it can hands the slide to its plate and the world is built
// again a tier lower. From Užsikrauk karjerai's finale on an M2 (Oct 2026): the
// guard only lowers the pixel ratio, and the close went white under ~1.1M grains.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWatchdog } from '../stage/watchdog.js';
import { createFrameGuard, slowFrameS } from '../stage/guard.js';
import { PLATE_REASONS, fallbackLayer } from '../stage/fallback.js';
import { FALLBACK_REASONS } from '../stage/diagnose.js';
import { OPTION_KEYS } from '../stage/types.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
// frames of `ms` for `seconds`, from t0 (wall seconds): where it said slow, if it did
function run(w, ms, seconds, t0 = 10) {
  let t = t0, r = 'ok';
  while (t < t0 + seconds) { t += ms / 1000; r = w.feed(ms, t); if (r === 'slow') break; }
  return { r, t };
}

test('60 fps is never slow', () => { assert.equal(run(createWatchdog(), 16.7, 30).r, 'ok'); });

test('30 fps is not slow', () => { assert.equal(run(createWatchdog(), 33.3, 30).r, 'ok'); });

test('10 fps is slow within about two seconds of the grace', () => {
  const { r, t } = run(createWatchdog(), 100, 20, 0);
  assert.equal(r, 'slow'); assert.ok(t > 4 && t < 4 + 2.5, String(t));
});

test('one shader-compile hitch is not slow', () => {
  const w = createWatchdog(); let t = 10;
  for (let i = 0; i < 300; i++) { t += 0.0167; assert.equal(w.feed(16.7, t), 'ok'); }   // past the grace
  t += 0.4; assert.equal(w.feed(400, t), 'ok');
  assert.equal(run(w, 16.7, 10, t).r, 'ok');
});

test('three hitches in two seconds are', () => {
  const w = createWatchdog(); let t = 10, r = 'ok';
  run(w, 16.7, 5, t); t += 5;                          // past the grace
  for (let i = 0; i < 3; i++) { t += 0.3; r = w.feed(300, t); t += 0.2; if (r !== 'slow') r = w.feed(16.7, t); }
  assert.equal(r, 'slow');
});

test('grace after start and after reset', () => {
  const w = createWatchdog();
  assert.equal(run(w, 100, 3.9, 0).r, 'ok');          // the first 4 s: shaders compile, data comes in
  w.reset(10);
  assert.equal(run(w, 100, 3.9, 10).r, 'ok');
});

test('a resume gap is not a slow frame', () => {
  const w = createWatchdog(); let t = 10;
  run(w, 16.7, 1, t); t += 1;
  t += 5; assert.equal(w.feed(5000, t), 'ok');        // a hidden tab, a covered world resuming
  assert.equal(run(w, 16.7, 10, t).r, 'ok');
});

test('slow is said once, until reset', () => {
  const w = createWatchdog();
  assert.equal(run(w, 100, 20, 0).r, 'slow');
  assert.equal(run(w, 100, 10, 30).r, 'ok');
  w.reset(50);
  assert.equal(run(w, 100, 20, 50).r, 'slow');
});

test('slow is a plate reason and a fallback reason', () => {
  assert.ok(PLATE_REASONS.includes('slow')); assert.ok(FALLBACK_REASONS.includes('slow'));
  assert.equal(fallbackLayer('slow', { plates: 'videos' }), 'plate');
  assert.equal(fallbackLayer('slow', { plates: false }), 'living');
});

test('watchdog is an option, on by default', async () => {
  const { DEFAULTS } = await import('../stage/space.js');
  assert.equal(DEFAULTS.watchdog, true); assert.ok(OPTION_KEYS.includes('watchdog'));
});

test('the engine feeds the watchdog the wall frame time and says slow once; never under the recorder', () => {
  const src = read('../stage/space.js');
  assert.match(src, /dog\.feed\(wallDt \* 1000, /);
  assert.match(src, /onEvent\?\.\('slow', /);
  assert.match(src, /if \(dogOn && \(guardStage >= 2 \|\| opt\.guard === false\) && !globalThis\.__stageMaxDt && !saidSlow && dog\.feed\(/);
});

test('Stage.vue hands the slide to its plate and rebuilds a tier lower; never in print or the presenter window', () => {
  const src = read('../components/Stage.vue');
  assert.match(src, /e === 'slow'/);
  assert.match(src, /function onSlow\(/);
  assert.match(src, /slowSlide\.value = nav\.currentSlideNo\.value/);
  assert.match(src, /if \(printing\.value \|\| nav\.isPresenter\?\.value\) return/);
  assert.match(src, /slidev-stage:slow/);
});

test('the headless tools never trip it: holdQuality silences it, an automated browser never feeds it', () => {
  const src = read('../stage/space.js');
  assert.match(src, /holdQuality\(\) \{ qualityHeld = true; saidSlow = true; if \(guardStage\) setGuard\(0\); \}/);
  assert.match(src, /const dogOn = opt\.watchdog !== false && !\(typeof navigator !== 'undefined' && navigator\.webdriver\)/);
});

// ---- the review's findings (v0.11 fix pass) ---------------------------------------------------
test('review #1: the watchdog is the watchdog option’s alone — a broadcast look (guard: false) keeps it', () => {
  const src = read('../stage/space.js');
  assert.match(src, /const dogOn = opt\.watchdog !== false && !\(typeof navigator/);
});

test('review #2: it judges only once the guard has done what it can, and the guard’s steps give no new grace', () => {
  const src = read('../stage/space.js');
  assert.match(src, /\(guardStage >= 2 \|\| opt\.guard === false\)/);
  assert.match(src, /dog\.reset\(performance\.now\(\) \/ 1000, \{ grace: 0 \}\)/);
  const w = createWatchdog();
  run(w, 16.7, 6, 0);                                // past the first grace
  w.reset(10, { grace: 0 });
  const { r, t } = run(w, 100, 5, 10);
  assert.equal(r, 'slow'); assert.ok(t < 12.5, String(t));   // the window, no grace
});

test('review #3: a world fallen back for slowness rests, and a fallback keeps it resting', () => {
  const src = read('../components/Stage.vue');
  assert.match(src, /if \(tier >= MAX_TIER\) \{ space\?\.setPaused\(true\); return fallback\(why/);
  // (the check's 5 s render keeps it drawing for its length: Task 8)
  assert.match(src, /const rest = \(\) => space\?\.setPaused\(!checking\.value && \(document\.hidden \|\| covered\.value \|\| recordedRest\.value \|\| (restSlide\.value \|\| )?status\.status === 'fallback'\)\)/);
});

// The frame guard (stage/guard.js): wall time, so a 3 fps machine steps down in seconds, not half a minute (Task 8);
// a window is slow when slow frames fill half its wall time, so a fast machine's few long frames (first-visit
// compiles, uploads, a decoder starting) do not step it down for good, and a machine whose few slow frames take most
// of the time does. Each long-frame case at 40 alignments of the long frames against the windows.
// the step downs' times; the level is followed as space.js follows it (0 … 2, a step down at 2 is none)
const runGuard = (frames, maxFps = null) => {
  const g = createFrameGuard();
  let t = 0, level = 0;
  const steps = [];
  for (const dt of frames) {
    t += dt;
    const v = g.feed(dt, maxFps, level);
    if (v === 'down') { steps.push(+t.toFixed(2)); level = Math.min(2, level + 1); }
    else if (v === 'up') level = Math.max(0, level - 1);
  }
  return steps;
};
const steady = (fps, seconds) => Array(Math.round(fps * seconds)).fill(1 / fps);
test('the guard: one 900 ms frame on a 60 fps machine never steps it down', () => {
  for (let k = 0; k < 40; k++) {
    const at = 6 + k * 0.05;   // after the warm-up, across two windows' alignments
    const frames = [...steady(60, at), 0.9, ...steady(60, 12 - at)];
    assert.deepEqual(runGuard(frames), [], `900 ms frame at ${at.toFixed(2)} s`);
  }
});
test('the guard: three 250 ms frames in 1.4 s on a 60 fps machine never step it down', () => {
  for (let k = 0; k < 40; k++) {
    const at = 6 + k * 0.05;
    const frames = [...steady(60, at), 0.25, ...steady(60, 0.3), 0.25, ...steady(60, 0.3), 0.25, ...steady(60, 12 - at - 1.35)];
    assert.deepEqual(runGuard(frames), [], `250 ms frames from ${at.toFixed(2)} s`);
  }
});
test('the guard: a steady 3 fps steps down twice within 9 s', () => {
  const steps = runGuard(steady(3, 12));
  assert.ok(steps.length >= 2 && steps[1] <= 9, JSON.stringify(steps));
});
test('the guard: two 16 ms frames to one 120 ms frame (79 % of the time slow) steps down', () => {
  for (let k = 0; k < 40; k++) {
    const lead = steady(60, 0.05 * k)
    const cycle = [0.016, 0.016, 0.12]
    const frames = [...lead, ...Array(Math.ceil(12 / 0.152)).fill(cycle).flat()]
    const steps = runGuard(frames)
    assert.ok(steps.length >= 2 && steps[1] <= 9 + 0.05 * k, `offset ${k}: ${JSON.stringify(steps)}`)
  }
  // the median of such a window is 16 ms: the median rule (fix round 2) missed it
});
test('the guard: the slow-frame line is the 40 fps line, or 80 % of a lower cap', () => {
  assert.equal(slowFrameS(null), 1 / 40);
  assert.equal(slowFrameS(60), 1 / 40);
  assert.equal(+slowFrameS(30).toFixed(4), +(1 / 24).toFixed(4));
});
test('the guard: 30 fps under a 30 fps cap never steps; 30 fps uncapped does; a gap is not a frame', () => {
  assert.deepEqual(runGuard(steady(30, 12), 30), []);
  assert.ok(runGuard(steady(30, 12)).length >= 1);
  assert.deepEqual(runGuard([...steady(60, 7), 5, ...steady(60, 5)]), []);   // a hidden tab's 5 s
  const src = read('../stage/space.js');
  assert.match(src, /const v = guard\.feed\(wallDt, maxFps, guardStage\);/);
});

// ---- E1 (LPPM, 16 Dec 2026): the guard steps back up, with hysteresis ----------------------------
// LPPM's slide 3 (four looping videos over a black world) held frames near 30 a second; the guard stepped 1, 0.7, 0.5
// within about 5 s and kept 0.5 and half the dust for every later slide. Now: a window is down (slow frames fill half
// of it), up-worthy (under 10 %) or neither; four good windows in a row step up, never sooner than 10 s after a step
// down; a step down within 6 s of a step up backs the next step up off 30 s, then 120 s, then holds for good.
// Each case runs the guard's verdicts against the level as space.js keeps it: [{ t, v, level }].
function walk(segments, { maxFps = null, g = createFrameGuard() } = {}) {
  let t = 0, level = 0;
  const out = [];
  for (const [ms, seconds] of segments) {
    const dt = ms / 1000, end = t + seconds;
    while (t < end - 1e-9) {
      t += dt;
      const v = g.feed(dt, maxFps, level);
      if (v === 'down' && level < 2) level++;
      else if (v === 'up' && level > 0) level--;
      if (v) out.push({ t: +t.toFixed(2), v, level });
    }
  }
  return { out, level, g };
}
test('E1: the guard steps back up after 4 good windows, not within 10 s of a step down', () => {
  // 30 fps uncapped for 8 s: down at 6 s and 8 s (both windows after the 4 s warm-up are slow)
  const { out, level } = walk([[33.3, 8], [16.7, 40]]);
  const downs = out.filter((e) => e.v === 'down'), ups = out.filter((e) => e.v === 'up');
  assert.equal(downs.length, 2, JSON.stringify(out));
  assert.ok(ups.length === 2, JSON.stringify(out));
  const lastDown = downs[1].t;
  // the first step up: four good windows (8 s) have passed, and 10 s since the last step down
  assert.ok(ups[0].t - lastDown >= 10 - 0.05, `first up ${ups[0].t} s, ${(ups[0].t - lastDown).toFixed(2)} s after the last down`);
  assert.ok(ups[0].t - lastDown <= 12.1, `first up ${ups[0].t} s: no later than the window after the cool-down`);
  // the second: four more good windows after the first (a step up starts the count again)
  assert.ok(ups[1].t - ups[0].t >= 8 - 0.05 && ups[1].t - ups[0].t <= 8.1, JSON.stringify(ups));
  assert.equal(level, 0);
});
test('E1: no step up while windows are not good (10 % or more of a window slow)', () => {
  // three 16.7 ms frames, then a 40 ms one: the slow frame fills about 44 % of the time (not down, not good)
  const cycle = [[16.7, 0.0501], [40, 0.04]];
  const segs = [[33.3, 8]];
  for (let i = 0; i < 300; i++) segs.push(...cycle);
  const { out, level } = walk(segs);
  assert.deepEqual(out.map((e) => e.v), ['down', 'down'], JSON.stringify(out));
  assert.equal(level, 2);
});
test('E1: a step down within 6 s of a step up backs off 30 s, 120 s, then holds', () => {
  // a machine fast at 0.5 and slow at 0.7: every step up brings the slowness back at once
  const g = createFrameGuard();
  let t = 0, level = 0;
  const ups = [], downs = [];
  const frameMs = () => (level >= 2 ? 16.7 : 40);
  while (t < 400) {
    const dt = frameMs() / 1000;
    t += dt;
    const v = g.feed(dt, null, level);
    if (v === 'down' && level < 2) { level++; downs.push(+t.toFixed(2)); }
    else if (v === 'up' && level > 0) { level--; ups.push(+t.toFixed(2)); }
  }
  // the first two downs: from 0 to 2; then each up (to 1) is followed by a down (back to 2) within 6 s
  assert.equal(ups.length, 3, `ups ${JSON.stringify(ups)} downs ${JSON.stringify(downs)}`);
  assert.equal(downs.length, 5, `downs ${JSON.stringify(downs)}`);
  for (let i = 0; i < 3; i++) assert.ok(downs[i + 2] - ups[i] < 6, `up ${ups[i]} → down ${downs[i + 2]}`);
  // the waits: 10 s after the first downs, then 30 s, then 120 s, then never again (400 s)
  assert.ok(ups[0] - downs[1] >= 10 - 0.05 && ups[0] - downs[1] < 12.1, `first up ${ups[0]}`);
  assert.ok(ups[1] - downs[2] >= 30 - 0.05 && ups[1] - downs[2] < 32.1, `second up ${ups[1]} after ${downs[2]}`);
  assert.ok(ups[2] - downs[3] >= 120 - 0.05 && ups[2] - downs[3] < 122.1, `third up ${ups[2]} after ${downs[3]}`);
  assert.equal(level, 2);
});
test('E1: one step up fails once, however many steps down follow it', () => {
  // slow at 0 to start, fast at 1 and 2 until the guard is back at 0; from then on slow at 0 and 1, fast at 2
  const g = createFrameGuard();
  let t = 0, level = 0, probed = false;
  const seen = [];
  while (t < 120) {
    const slow = level === 0 || (probed && level === 1);
    const dt = (slow ? 40 : 16.7) / 1000;
    t += dt;
    const v = g.feed(dt, null, level);
    if (v === 'down' && level < 2) level++;
    else if (v === 'up' && level > 0) { level--; if (level === 0) probed = true; }
    if (v) seen.push([+t.toFixed(2), v, level]);
  }
  // up to 0, then two steps down (to 1, to 2) within 6 s of it: one failed probe, so the next step up waits 30 s, not 120
  const k = seen.findIndex(([, v, l]) => v === 'up' && l === 0);
  assert.ok(k > 0 && seen[k + 1]?.[1] === 'down' && seen[k + 2]?.[1] === 'down', JSON.stringify(seen));
  assert.ok(seen[k + 2][0] - seen[k][0] < 6, JSON.stringify(seen));
  const next = seen[k + 3];
  assert.ok(next && next[1] === 'up', JSON.stringify(seen));
  const wait = next[0] - seen[k + 2][0];
  assert.ok(wait >= 30 - 0.05 && wait < 32.1, `waited ${wait.toFixed(2)} s: ${JSON.stringify(seen)}`);
});
test('E1: LPPM slide 3: 8 s at 33 ms, then 60 s at 16.7 ms, ends at stage 0', () => {
  const { out, level } = walk([[33.3, 8], [16.7, 60]]);
  assert.equal(level, 0, JSON.stringify(out));
  assert.ok(out.some((e) => e.v === 'down' && e.level === 2), JSON.stringify(out));
});
test('E1: a level of 0 never steps up, and a level of 2 never steps down', () => {
  const g = createFrameGuard();
  const verdicts = new Set();
  for (let i = 0; i < 60 * 30; i++) verdicts.add(g.feed(1 / 60, null, 0));
  assert.deepEqual([...verdicts], [null]);
  const h = createFrameGuard();
  const hv = new Set();
  for (let i = 0; i < 3 * 30; i++) hv.add(h.feed(1 / 3, null, 2));
  assert.deepEqual([...hv], [null]);
});
test('E1: reset() drops the window and the good count, not the warm-up', () => {
  // at level 1 with no step down seen: three good windows (6, 8, 10 s), a reset, then four more (12 … 18 s)
  const g = createFrameGuard();
  let t = 0;
  const ups = [];
  for (let i = 0; i < 600; i++) { t += 1 / 60; if (g.feed(1 / 60, null, 1) === 'up') ups.push(+t.toFixed(2)); }
  assert.deepEqual(ups, []);
  g.reset();
  for (let i = 0; i < 486; i++) { t += 1 / 60; if (g.feed(1 / 60, null, 1) === 'up') ups.push(+t.toFixed(2)); }
  // the fourth good window after the reset (no second warm-up: that would put it at 22 s)
  assert.ok(ups.length === 1 && ups[0] > 17.8 && ups[0] < 18.2, JSON.stringify(ups));
});
test('E1: space.js steps up and down through one setter; holdQuality holds at full; a rest starts a new window', () => {
  const src = read('../stage/space.js');
  assert.match(src, /if \(v === 'down' && guardStage < 2\) setGuard\(guardStage \+ 1\);/);
  assert.match(src, /else if \(v === 'up' && guardStage > 0\) setGuard\(guardStage - 1\);/);
  assert.match(src, /if \(opt\.guard !== false && !qualityHeld\)/);
  assert.match(src, /qualityHeld = opt\.guard === 'hold'/);
  // the watchdog is armed only at stage 2, and judges a step down afresh; a step up disarms it
  assert.match(src, /if \(s > was\) dog\.reset\(performance\.now\(\) \/ 1000, \{ grace: 0 \}\);/);
  // setPaused(false): the guard's window starts over beside the watchdog's
  assert.match(src, /guard\.reset\(\); dog\.reset\(performance\.now\(\) \/ 1000\); frame\(\);/);
  // Stage.vue marks the step on its root for the tools
  const vue = read('../components/Stage.vue');
  assert.match(vue, /e === 'guard'/);
  assert.match(vue, /dataset\.stageGuard = String\(/);
});
