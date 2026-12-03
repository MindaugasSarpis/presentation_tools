// The heat meter (stage/heat.js): a laptop that slows over minutes (Užsikrauk karjerai's MacBook
// overheated: choppy sound, then a white slide). Baseline median over the first 120 s, then the
// last 60 s against it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHeatMeter, HEAT } from '../stage/heat.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
// frames of `ms` for `seconds`, in order: the last non-ok answer, or 'ok'
function feedRun(meter, runs, t0 = 0) {
  let t = t0, out = 'ok';
  for (const [ms, seconds] of runs) {
    const end = t + seconds;
    while (t < end) { t += ms / 1000; const r = meter.feed(ms, t); if (r !== 'ok') out = r; }
  }
  return out;
}

test('the numbers', () => { assert.deepEqual(HEAT, { baselineS: 120, windowS: 60, ratio: 1.6, floorMs: 20, gapMs: 1000 }); });
test('steady 60 fps for 90 minutes is never hot', () => { assert.equal(feedRun(createHeatMeter(), [[16.7, 5400]]), 'ok'); });
test('16 → 30 ms over twenty minutes is hot', () => { assert.equal(feedRun(createHeatMeter(), [[16, 300], [30, 120]]), 'hot'); });
test('a rise that stays under the floor is not hot', () => { assert.equal(feedRun(createHeatMeter(), [[8, 300], [14, 120]]), 'ok'); });
test('gaps do not count', () => {
  assert.equal(feedRun(createHeatMeter(), [[16, 300], [5000, 1], [16, 120]]), 'ok');
  // over the gap limit: skipped, so a window of 1100 ms frames says nothing; at 900 ms they count
  assert.equal(feedRun(createHeatMeter(), [[16, 200], [1100, 70]]), 'ok');
  assert.equal(feedRun(createHeatMeter(), [[16, 200], [900, 70]]), 'hot');
});
test('the panel reading stays current after hot', () => {
  const m = createHeatMeter();
  feedRun(m, [[16, 200], [30, 70], [60, 70]]);
  assert.ok(Math.abs(m.state().nowMs - 60) < 1, JSON.stringify(m.state()));
});

test('hot is said once per reset; a reset starts a new baseline', () => {
  const m = createHeatMeter();
  let hots = 0;
  let t = 0;
  const run = (ms, s) => { const end = t + s; while (t < end) { t += ms / 1000; if (m.feed(ms, t) === 'hot') hots++; } };
  run(16, 200); run(30, 200);
  assert.equal(hots, 1);
  m.reset(t);
  run(30, 200);          // 30 ms is the new normal
  assert.equal(hots, 1);
  run(60, 120);
  assert.equal(hots, 2);
});

test('a slow baseline is not hot until it rises against itself', () => {
  assert.equal(feedRun(createHeatMeter(), [[40, 600]]), 'ok');
});

test('memory stays bounded over a 90-minute run', () => {
  const m = createHeatMeter();
  feedRun(m, [[16.7, 5400]]);
  assert.ok(m.size() <= HEAT.windowS + 2, `size ${m.size()}`);
  const before = m.size();
  feedRun(m, [[16.7, 600]], 5400);
  assert.equal(m.size(), before);
});

test('the state reads for the debug panel', () => {
  const m = createHeatMeter();
  assert.equal(m.state().baselineMs, null);
  feedRun(m, [[16, 200], [30, 70]]);
  const s = m.state();
  assert.ok(Math.abs(s.baselineMs - 16) < 1, JSON.stringify(s));
  assert.ok(Math.abs(s.nowMs - 30) < 1, JSON.stringify(s));
});

test('wiring: space.js feeds the meter beside the watchdog; Stage.vue steps down once, then says so', () => {
  const space = read('../stage/space.js'), vue = read('../components/Stage.vue');
  assert.match(space, /createHeatMeter/);
  assert.match(space, /heat\.feed\(/);
  assert.match(space, /dogOn[^\n]*__stageMaxDt|__stageMaxDt[^\n]*heat/);
  assert.match(space, /onEvent\?\.\('heat'/);
  assert.match(vue, /e === 'heat'\) onHeat/);
  assert.match(vue, /slidev-stage:heat/);
  assert.match(vue, /const count = tier >= MAX_TIER \? 2 : heatCount \+ 1/);
  assert.match(vue, /detail: \{ \.\.\.d, tier, count \}/);
  assert.match(vue, /heatStep\) \{ slowSlide\.value = null/);
  assert.match(vue, /heat: baseline/);
});
