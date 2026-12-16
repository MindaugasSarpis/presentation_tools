// E3 (LPPM, 16 Dec 2026): a slide whose picture is the page's own rests the world under it. LPPM's RestWorld.vue did
// it by sending the videos addon's cover event from a 0 ms timeout, so it landed after the clip slide's own uncover;
// the engine has the key now (`space: { rest: true }`, `<StageRest />`), with no event and no ordering to get right.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { restOf, claimRest, restClaimed, onRestChange, restReady, REST_AFTER_S, REST_RAMP_MAX_S } from '../stage/rest.js';
import { SPACE_KEYS } from '../stage/types.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('E3: space.rest: true rests after the hand-over time, a number after that many seconds, anything else not', () => {
  assert.equal(restOf(true), REST_AFTER_S);
  assert.equal(REST_AFTER_S, 0.6);   // as a covering clip: the picture is fully up before the world stops under it
  assert.equal(restOf(0), 0);
  assert.equal(restOf(1.5), 1.5);
  assert.equal(restOf('2'), 2);
  for (const r of [false, null, undefined, '', 'yes', -1, NaN]) assert.equal(restOf(r), null, String(r));
  assert.ok(SPACE_KEYS.includes('rest'));
});

test('E3: the rest waits for the camera to land and the ramps to run out, two seconds past its wait at most', () => {
  assert.equal(restReady({ sinceS: 0.5, after: 0.6 }), false);
  assert.equal(restReady({ sinceS: 0.6, after: 0.6 }), true);
  assert.equal(restReady({ sinceS: 0.7, after: 0.6, flying: true }), false);
  assert.equal(restReady({ sinceS: 0.7, after: 0.6, rampsLeft: 0.4 }), false);   // an ambient easing to 0: rest black
  assert.equal(restReady({ sinceS: 2.6, after: 0.6, flying: true, rampsLeft: 9 }), true);
  assert.equal(REST_RAMP_MAX_S, 2);
  assert.equal(restReady({ sinceS: 3, after: 3 }), true);
});

test('E3: <StageRest> claims are counted, released once each, and heard', () => {
  const heard = [];
  const off = onRestChange((on) => heard.push(on));
  assert.equal(restClaimed(), false);
  const a = claimRest(), b = claimRest();
  assert.equal(restClaimed(), true);
  a(); a();                                           // a second release of one claim does nothing
  assert.equal(restClaimed(), true);
  b();
  assert.equal(restClaimed(), false);
  off();
  claimRest()();
  assert.deepEqual(heard, [true, true, true, false]);
});

test('E3: Stage.vue rests the world on a rest slide, wakes it on the next at once, never under the recorder', () => {
  const vue = read('../components/Stage.vue');
  assert.match(vue, /const rest = \(\) => space\?\.setPaused\(!checking\.value && \(document\.hidden \|\| covered\.value \|\| recordedRest\.value \|\| restSlide\.value \|\| status\.status === 'fallback'\)\)/);
  assert.match(vue, /restOf\(frontmatterSpace\.value\?\.rest\) != null \|\| restClaim\.value/);
  assert.match(vue, /if \(restSlide\.value\) \{ restSlide\.value = false; rest\(\) \}/);
  assert.match(vue, /if \(!want \|\| globalThis\.__stageMaxDt\) return/);
  assert.match(vue, /rest: restSlide\.value,/);        // the probe says it
  const src = read('../stage/space.js');
  assert.match(src, /get rampsLeft\(\)/);
});

test('E3: <StageRest /> claims the rest while its slide is the live one', () => {
  const p = new URL('../components/StageRest.vue', import.meta.url);
  assert.ok(existsSync(p));
  const src = readFileSync(p, 'utf8');
  assert.match(src, /claimRest\(\)/);
  assert.match(src, /\['slide', 'presenter'\]\.includes\(\$renderContext\?\.value\)/);
  assert.match(src, /onBeforeUnmount\(/);
});
