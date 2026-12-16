// E7 (LPPM, 16 Dec 2026): a fade through black for a change of place was page CSS the engine did not know of
// (<BlackDip>, from MasterTalk). Each such slide copied the previous slide's last pose three times as hold keys, delayed
// its words by CSS (.after-dip) and kept a form's step on so it would not vanish before the black covered it.
// `space.dip: { down, hold, up }` (or `dip: true`): the stage draws the black, holds the camera where it is until the
// page is black, applies the slide's steps then, and marks html[data-stage-dip] (down, hold, open) for words.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dipOf, dipPhase, DIP } from '../stage/dip.js';
import { setStep, setSteps, stepOf, deferSteps, releaseSteps, stepsDeferred, _resetSteps } from '../stage/steps.js';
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
  assert.match(src, /if \(dipUntil >= 0 && realT < dipUntil\) \{/);
  assert.match(src, /get flying\(\) \{ return flightT0 >= 0 \|\| !pathDone \|\| dipUntil >= 0; \}/);
});

test('E7: Stage.vue defers the slide\'s steps under the dip, marks html[data-stage-dip], and the black is drawn over the slides', () => {
  const vue = read('../components/Stage.vue');
  assert.match(vue, /releaseSteps\(\)/);
  assert.match(vue, /deferSteps\(d\.down\)/);
  assert.match(vue, /html\.dataset\.stageDip = /);
  assert.match(vue, /delete document\.documentElement\.dataset\.stageDip/);
  const top = read('../global-top.vue');
  assert.match(top, /<StageDip v-if="dipOn" \/>/);
  const dip = read('../components/StageDip.vue');
  assert.match(dip, /html\[data-stage-dip="down"\] \.stage-dip/);
  assert.match(dip, /html\[data-stage-dip="open"\] \.stage-dip/);
  assert.match(dip, /\.stage-after-dip/);
});
