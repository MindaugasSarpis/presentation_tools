// The stall guard (stage/stall.js): a visible, running world that stops drawing, or draws
// blank, goes to its plate as the watchdog's `slow` does. From Užsikrauk karjerai's slide 16
// (26 Oct 2026, MacBook M2): the GPU process failed, no `webglcontextlost` fired, the page went
// white, and the watchdog (which reads frame times only) never spoke.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createStallGuard, isBlank, STALL } from '../stage/stall.js';
import { PLATE_REASONS } from '../stage/fallback.js';
import { FALLBACK_REASONS, stageOverrides } from '../stage/diagnose.js';

test('a running, visible world without a frame for over 1 s stalls', () => {
  const g = createStallGuard(); g.reset(0);
  assert.equal(g.tick(900, { lastFrameMs: 0, visible: true, paused: false }), 'ok');
  assert.equal(g.tick(1100, { lastFrameMs: 0, visible: true, paused: false }), 'stall');
});

test('hidden, paused or a wake from sleep is not a stall', () => {
  const g = createStallGuard(); g.reset(0);
  assert.equal(g.tick(5000, { lastFrameMs: 0, visible: false, paused: false }), 'ok');
  assert.equal(g.tick(9000, { lastFrameMs: 0, visible: true, paused: true }), 'ok');
  // first tick after becoming visible restarts the clock
  assert.equal(g.tick(9500, { lastFrameMs: 0, visible: true, paused: false }), 'ok');
  // …and a second without a frame past the gap is one
  assert.equal(g.tick(10100, { lastFrameMs: 0, visible: true, paused: false }), 'stall');
});

test('a world that keeps drawing never stalls', () => {
  const g = createStallGuard(); g.reset(0);
  for (let t = 500; t < 20000; t += 500) assert.equal(g.tick(t, { lastFrameMs: t - 16, visible: true, paused: false }), 'ok');
});

test('white or transparent samples are blank; a drawn world is not', () => {
  assert.equal(isBlank(new Uint8Array(20).fill(255), true), true);
  assert.equal(isBlank(new Uint8Array(20), true), true);
  assert.equal(isBlank(Uint8Array.from({ length: 20 }, (_, i) => (i % 4 === 3 ? 255 : 12)), true), false);
  assert.equal(isBlank(new Uint8Array(20), false), false);
  assert.equal(isBlank(null, true), false);
});

test('the numbers', () => { assert.deepEqual(STALL, { gapMs: 1000, everyMs: 500, blankEveryS: 2 }); });

test('stall is a plate reason and a forceable one', () => {
  assert.ok(FALLBACK_REASONS.includes('stall')); assert.ok(PLATE_REASONS.includes('stall'));
  assert.equal(stageOverrides({ search: '?stage-force=stall', hash: '' }).force, 'stall');
});

test('wiring: Stage.vue runs the guard from a timer on onSlow\'s road; the engine exposes its eyes and follows the watchdog gate', async () => {
  const { readFileSync } = await import('node:fs');
  const vue = readFileSync(new URL('../components/Stage.vue', import.meta.url), 'utf8');
  assert.match(vue, /stallTimer = setInterval\(stallTick, STALL\.everyMs\)/);
  assert.match(vue, /onSlow\(\{ reason: 'stall'/);
  assert.match(vue, /if \(!space\.stallGuardOn\) return/);
  assert.match(vue, /get tier\(\) \{ return tier \}/);
  const space = readFileSync(new URL('../stage/space.js', import.meta.url), 'utf8');
  assert.match(space, /lastFrameAt\(\) \{ return lastFrameAt; \}/);
  assert.match(space, /get stallGuardOn\(\) \{ return dogOn; \}/);
  assert.match(space, /readBlank\(\)/);
});

test('a late tick (the main thread was blocked) is not a stall; the next on-time one past the gap is', () => {
  const g = createStallGuard(); g.reset(0);
  assert.equal(g.tick(500, { lastFrameMs: 400, visible: true, paused: false }), 'ok');
  assert.equal(g.tick(2000, { lastFrameMs: 400, visible: true, paused: false }), 'ok');   // 1.5 s since the last tick
  assert.equal(g.tick(2500, { lastFrameMs: 400, visible: true, paused: false }), 'ok');   // 0.5 s past the restart
  assert.equal(g.tick(3100, { lastFrameMs: 400, visible: true, paused: false }), 'stall');
});

test('wiring: two blank samples in a row, sampling gated on dogOn, the hold timer cleared, no timer on a print page', async () => {
  const { readFileSync } = await import('node:fs');
  const vue = readFileSync(new URL('../components/Stage.vue', import.meta.url), 'utf8');
  assert.match(vue, /blankRun >= 2/);
  assert.match(vue, /if \(!printing\.value\) stallTimer = setInterval/);
  const space = readFileSync(new URL('../stage/space.js', import.meta.url), 'utf8');
  assert.match(space, /if \(dogOn && performance\.now\(\) - blankAt/);
  assert.match(space, /clearTimeout\(holdTimer\)/);
});
