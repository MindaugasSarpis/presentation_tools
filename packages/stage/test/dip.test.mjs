// E7 (LPPM, 16 Dec 2026): a fade through black for a change of place was page CSS the engine did not know of
// (<BlackDip>, from MasterTalk). Each such slide copied the previous slide's last pose three times as hold keys, delayed
// its words by CSS (.after-dip) and kept a form's step on so it would not vanish before the black covered it.
// `space.dip: { down, hold, up }` (or `dip: true`): the stage draws the black, holds the camera where it is until the
// page is black, applies the slide's steps then, and marks html[data-stage-dip] (down, hold, open) for words.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dipOf, dipPhase, DIP } from '../stage/dip.js';
import { setStep, setSteps, stepOf, deferSteps, releaseSteps, discardSteps, leaveDeferred, stepsDeferred, _resetSteps } from '../stage/steps.js';
import { SPACE_KEYS } from '../stage/types.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('E7: dip: true is 0.5 s down, 1.1 s held, 1.6 s up; an object sets each; anything else is none', () => {
  assert.deepEqual(DIP, { down: 0.5, hold: 1.1, up: 1.6 });
  assert.deepEqual(dipOf(true), { down: 0.5, hold: 1.1, up: 1.6 });
  assert.deepEqual(dipOf({ down: 0.7, hold: 0.9 }), { down: 0.7, hold: 0.9, up: 1.6 });
  assert.deepEqual(dipOf({ down: '0.3', hold: -1, up: 'x' }), { down: 0.3, hold: 1.1, up: 1.6 });
  for (const v of [false, null, undefined, 0, 'yes', [], 2]) assert.equal(dipOf(v), null, String(v));
  assert.ok(SPACE_KEYS.includes('dip'));
});

test('E7: the phase of a dip, seconds after entry', () => {
  const d = dipOf(true);
  assert.equal(dipPhase(d, 0), 'down');
  assert.equal(dipPhase(d, 0.49), 'down');
  assert.equal(dipPhase(d, 0.5), 'hold');
  assert.equal(dipPhase(d, 1.59), 'hold');
  assert.equal(dipPhase(d, 1.6), 'open');
  assert.equal(dipPhase(d, 99), 'open');
  assert.equal(dipPhase(null, 0), null);
});

test('E7: steps set while deferred land when the page is black, the last value of each; a release lands them at once', async () => {
  _resetSteps();
  setSteps({ globe: 2, team: 1 });
  deferSteps(0.15);
  assert.equal(stepsDeferred(), true);
  setSteps({ globe: 0, aug: 1 });
  setStep('aug', 2);
  assert.equal(stepOf('globe'), 2);                  // still on under the black's coming
  assert.equal(stepOf('aug'), undefined);
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(stepOf('globe'), 2);                  // at down - 0.09
  await new Promise((r) => setTimeout(r, 140));
  assert.equal(stepOf('globe'), 0);                  // past down
  assert.equal(stepOf('aug'), 2);
  assert.equal(stepOf('team'), 1);
  assert.equal(stepsDeferred(), false);
  // a slide left before its page is black: what it set lands as it is left
  deferSteps(5);
  setStep('team', 0);
  assert.equal(stepOf('team'), 1);
  releaseSteps();
  assert.equal(stepOf('team'), 0);
  assert.equal(stepsDeferred(), false);
  setStep('team', 3);
  assert.equal(stepOf('team'), 3);
  _resetSteps();
});

test('E7: the engine holds the camera until the page is black, then cuts to the slide\'s pose or path; no flight, no key at 0', () => {
  const src = read('../stage/space.js');
  assert.match(src, /const dip = fresh && !\(immediate \|\| firstFrame\) \? dipOf\(p\.dip\) : null;/);
  assert.match(src, /if \(pathKeys\[0\]\.t > 0 && !\(immediate \|\| firstFrame\) && !dip\) pathKeys\.unshift/);
  assert.match(src, /get flying\(\) \{ return flightT0 >= 0 \|\| !pathDone \|\| dipHeld; \}/);
});

// S3 (the rc.9 review): the cut ran on the world's clock (realT, at most 1/12 s a frame), the black and the steps on
// wall timers: at 3 fps the cut came when the black had opened to 75 %. One clock now: Stage.vue's timer at `down`
// marks the page black, lands the steps and tells the engine to cut, in one callback; the engine's own bound is wall
// time too (down + hold), for a window that has no timer.
test('S3: the dip\'s black, steps and cut are one callback on one clock', () => {
  const vue = read('../components/Stage.vue');
  assert.match(vue, /html\.dataset\.stageDip = 'hold'; releaseSteps\(\); space\?\.cutDip\?\.\(\)/);
  assert.match(vue, /deferSteps\(\)/);
  const src = read('../stage/space.js');
  assert.doesNotMatch(src, /realT < dipUntil/);
  assert.match(src, /if \(dipHeld && performance\.now\(\) < dipBound\) \{/);
  assert.match(src, /if \(dip\) \{ dipHeld = true; dipBound = performance\.now\(\) \+ \(dip\.down \+ dip\.hold\) \* 1000; \}/);
  assert.match(src, /cutDip\(\) \{ if \(dipHeld\) dipBound = 0; \}/);
});

// L4: a click in a dip's first seconds set a flight that ran at the cut from the pose before the dip: the camera
// crossed the world as the black opened. While a dip holds, a new pose on the slide is taken at the cut, not flown to.
test('L4: a pose set while a dip holds is cut to, not flown to', () => {
  const src = read('../stage/space.js');
  assert.match(src, /if \(dip \|\| dipHeld\) \{ flightT0 = -1; flightU = 0; arrived = false; return; \}/);
});

// L3: leaving a dip slide before its page was black landed its deferred steps, then the next slide's: builders saw the
// dip slide's values for a moment, and a quick back-press re-grew forms. They are dropped now.
test('L3: a dip slide left before its black drops what it deferred', () => {
  _resetSteps();
  setSteps({ team: 1 });
  deferSteps();
  setStep('team', 0);
  setStep('aug', 2);
  discardSteps();
  assert.equal(stepOf('team'), 1);
  assert.equal(stepOf('aug'), undefined);
  assert.equal(stepsDeferred(), false);
  setStep('team', 3);
  assert.equal(stepOf('team'), 3);
  // deferSteps() with no time waits for its release
  deferSteps();
  setStep('team', 4);
  assert.equal(stepOf('team'), 3);
  releaseSteps();
  assert.equal(stepOf('team'), 4);
  _resetSteps();
});

test('E7: Stage.vue defers the slide\'s steps under the dip, marks html[data-stage-dip], and the black is drawn over the slides', () => {
  const vue = read('../components/Stage.vue');
  assert.match(vue, /leaveDeferred\(was == null \|\| n > was\)/);
  assert.match(vue, /html\.dataset\.stageDip = /);
  assert.match(vue, /delete document\.documentElement\.dataset\.stageDip/);
  const top = read('../global-top.vue');
  assert.match(top, /<StageDip v-if="dipOn" \/>/);
  const dip = read('../components/StageDip.vue');
  assert.match(dip, /html\[data-stage-dip="down"\] \.stage-dip/);
  assert.match(dip, /html\[data-stage-dip="open"\] \.stage-dip/);
  assert.match(dip, /\.stage-after-dip/);
});

// The L3 fix dropped what a dip slide deferred on every slide change: a quick forward press off it within `down` lost
// its <StageSteps> values (its frontmatter's come back through stepsAt). Forward lands them; back drops them.
test('L3: a dip slide left forward before its black lands its <StageSteps> values; left back, drops them', () => {
  _resetSteps();
  // forward: the dip slide's frontmatter set team 0 (stepsAt) and its <StageSteps> set board 2, both deferred
  setSteps({ team: 1, board: 0 });
  deferSteps();
  setSteps({ team: 0 }); setStep('board', 2);
  leaveDeferred(true);
  assert.equal(stepOf('board'), 2);
  assert.equal(stepOf('team'), 0);
  assert.equal(stepsDeferred(), false);
  // back: dropped, the slide before's stand
  _resetSteps();
  setSteps({ team: 1, board: 0 });
  deferSteps();
  setSteps({ team: 0 }); setStep('board', 2);
  leaveDeferred(false);
  assert.equal(stepOf('board'), 0);
  assert.equal(stepOf('team'), 1);
  assert.equal(stepsDeferred(), false);
  _resetSteps();
});
