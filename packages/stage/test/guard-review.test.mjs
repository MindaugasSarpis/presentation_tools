// The rc.9 review's guard findings, driven as its simulations drove them (/tmp/rc9-check/sim.mjs, sim3.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createFrameGuard, GUARD } from '../stage/guard.js';
import { createHeatMeter } from '../stage/heat.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// B2: a 120 Hz laptop, the first 40 s on heavy slides, the rest on lighter ones, no heat at all. The guard steps down
// in the heat meter's 120 s baseline and back up after it: measured against a baseline taken at half resolution, the
// step back up read as heat at 180 s (a rebuild a tier lower; a second time, recorded mode to the end).
function laptop({ resetOnStep, heating = false }) {
  const frameMs = (t, level) => {
    const base = t < 40 ? [40, 28, 8.3][level] : [21, 12.5, 8.3][level];
    return heating && t > 300 ? base * Math.min(2, 1 + (t - 300) / 200) : base;
  };
  const g = createFrameGuard(), h = createHeatMeter();
  let level = 0, t = 0;
  const log = [];
  while (t < 900) {
    const ms = frameMs(t, level);
    const v = g.feed(ms / 1000, null, level);
    let stepped = false;
    if (v === 'down' && level < 2) { level++; stepped = true; log.push([+t.toFixed(0), `down ${level}`]); }
    else if (v === 'up' && level > 0) { level--; stepped = true; log.push([+t.toFixed(0), `up ${level}`]); }
    if (stepped && resetOnStep) h.reset(t);       // what space.js setGuard does
    if (h.feed(ms, t) === 'hot') log.push([+t.toFixed(0), 'HEAT']);
    t += ms / 1000;
  }
  return log;
}
test('B2: the review\'s laptop reads a guard step up as heat when the baseline outlives the step', () => {
  assert.ok(laptop({ resetOnStep: false }).some(([, e]) => e === 'HEAT'));
});
test('B2: with a new heat baseline on every guard step, the step back up is not heat', () => {
  const log = laptop({ resetOnStep: true });
  assert.ok(log.some(([, e]) => e.startsWith('up')), JSON.stringify(log));
  assert.ok(!log.some(([, e]) => e === 'HEAT'), JSON.stringify(log));
});
test('B2: a laptop that really heats up is still caught', () => {
  // frames from 12 ms (well under the guard's 25 ms line: no step) rising to 24 ms over minutes
  const g = createFrameGuard(), h = createHeatMeter();
  let level = 0, t = 0, hot = null, steps = 0;
  while (t < 900 && hot == null) {
    const ms = 12 * (1 + Math.min(1, Math.max(0, (t - 200) / 200)));
    const v = g.feed(ms / 1000, null, level);
    if (v === 'down' && level < 2) { level++; steps++; h.reset(t); } else if (v === 'up' && level > 0) { level--; steps++; h.reset(t); }
    if (h.feed(ms, t) === 'hot') hot = t;
    t += ms / 1000;
  }
  assert.equal(steps, 0);
  assert.ok(hot != null && hot < 600, String(hot));
});
test('B2: space.js starts a new heat baseline on every guard step', () => {
  const src = read('../stage/space.js');
  const body = src.slice(src.indexOf('function setGuard(s) {'), src.indexOf('function setGuard(s) {') + 1200);
  assert.match(body, /heat\.reset\(performance\.now\(\) \/ 1000\);/);
});

// L1: a load that turns heavy a few seconds after each step up (a periodic heavy phase). Windows end at 2, 4 and 6 s
// after the step, so a 6 s blame window missed the heaviness that came in its third window: the guard flipped 0↔1
// 37 times in 300 s. A step down now blames the step up until the new step has had its four good windows, and the
// failures decay (one per GUARD.decayS without a blame), so three chance blames do not hold low resolution for good.
function periodic(D, seconds = 300, g = createFrameGuard()) {
  let level = 0, t = 0, sinceUp = 999;
  const log = [];
  while (t < seconds) {
    const dt = level === 0 && sinceUp > D ? 0.040 : 0.0167;
    const v = g.feed(dt, null, level);
    t += dt; sinceUp += dt;
    if (v === 'down' && level < 2) { level++; log.push([+t.toFixed(1), 'down', level]); }
    else if (v === 'up' && level > 0) { level--; sinceUp = 0; log.push([+t.toFixed(1), 'up', level]); }
  }
  return log;
}
test('L1: heaviness a few seconds after each step up is blamed on the step up, and backs off', () => {
  for (const D of [3.5, 4.5, 6.5, 7.5]) {
    const log = periodic(D);
    assert.ok(log.length <= 8, `D=${D}: ${log.length} steps: ${JSON.stringify(log)}`);
    // after the third failure it holds: nothing more in the rest of the 300 s
    assert.ok(!log.some(([t]) => t > 200), `D=${D}: ${JSON.stringify(log)}`);
  }
});
test('L1: failures decay: a held step is probed again after GUARD.decayS without a blame', () => {
  assert.equal(GUARD.decayS, 300);
  const log = periodic(3.5, 900);
  const ups = log.filter(([, k]) => k === 'up').map(([t]) => t);
  // the held step is tried again once the third failure has decayed (300 s), not never
  assert.ok(ups.some((t) => t > 400), JSON.stringify(log));
  // and backs off again: at most a probe every few minutes, not a flip every few seconds
  assert.ok(log.length <= 16, `${log.length} steps in 900 s: ${JSON.stringify(log)}`);
});
test('L1: a step up that has had its four good windows is not blamed for a later step down', () => {
  // heavy at 0 and 1 for the first 8 s (down, down), light after; heavy again at 0 for 4 s, 30 s after coming back to 0
  const g = createFrameGuard();
  let level = 0, t = 0, atZero = null;
  const log = [];
  while (t < 160) {
    const heavy = (t < 8 && level < 2) || (atZero != null && level === 0 && t > atZero + 30 && t < atZero + 34);
    const dt = heavy ? 0.040 : 0.0167;
    const v = g.feed(dt, null, level);
    t += dt;
    if (v === 'down' && level < 2) { level++; log.push([+t.toFixed(1), 'down', level]); }
    else if (v === 'up' && level > 0) { level--; log.push([+t.toFixed(1), 'up', level]); if (level === 0 && atZero == null) atZero = t; }
  }
  const i = log.findIndex(([tt, k]) => k === 'down' && tt > atZero + 30);
  assert.ok(i > 0 && log[i + 1]?.[1] === 'up', JSON.stringify(log));
  // not blamed: the next step up waits the 10 s cool-down and its good windows, not a 30 s back-off
  assert.ok(log[i + 1][0] - log[i][0] < 14, JSON.stringify(log));
});

// S7 on CI: a shared runner's rate is noise (llvmpipe drew the smoke's 320x180 floor-tier page at 15, 12, 5.5 and 5
// fps on four runs): a fixed cap, or a cap from a separate measuring page, left the page under its own cap and the step
// up never came. The smoke measures the rate on the test page at the guard's second step and caps it: 2 fps under 15
// fps measured, else half the rate (1.5 at least). Under a cap the slow line is 0.8 x cap.
test('S7: the smoke\'s cap keeps a page\'s steady frames good, and its 100 ms slow frames step the guard down uncapped', async () => {
  const vue = read('../components/Stage.vue');
  assert.match(vue, /maxFps: \(n\) => \{ space\?\.setMaxFps\?\.\(/);
  const { slowFrameS, GUARD } = await import('../stage/guard.js');
  const capOf = (rate) => (rate < 15 ? 2 : Math.max(1.5, Math.floor(0.5 * rate * 10) / 10));
  for (const rate of [3, 5, 5.5, 12, 15, 30, 60, 120]) {
    const cap = capOf(rate);
    // a steady frame (the cap's interval or the page's own, the longer) is under the slow line, even if the page
    // later draws at 0.6 x what was measured (down to 1.6 fps under the 2 fps cap)
    const frame = Math.max(1 / cap, 1 / (rate < 15 ? Math.min(rate, 1.6) : 0.6 * rate));
    assert.ok(frame <= slowFrameS(cap) + 1e-9, `${rate} fps: frame ${frame} vs line ${slowFrameS(cap)}`);
  }
  assert.ok(0.1 > slowFrameS(null) && 0.1 < GUARD.gapS);
  const smoke = read('../scripts/smoke.mjs');
  assert.match(smoke, /const cap18 = rate18 < 15 \? 2 : Math\.max\(1\.5, Math\.floor\(0\.5 \* rate18 \* 10\) \/ 10\)/);
  assert.match(smoke, /if \(process\.env\.CI && end18 < 3\)/);
});
