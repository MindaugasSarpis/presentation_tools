// Clip controls on demand (stage/clip-keys.js): the keys and the seek arithmetic.
// The page-level behaviour (capture phase, cross-window, the control bar) is the venue suite's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { clipKey, seekBy, CLIP_STEP_S } from '../stage/clip-keys.js';

test('keys', () => {
  assert.equal(clipKey({ key: 'v' }), 'toggle'); assert.equal(clipKey({ key: 'V' }), 'toggle');
  assert.equal(clipKey({ key: '[' }), 'back'); assert.equal(clipKey({ key: ']' }), 'forward');
  assert.equal(clipKey({ key: 'v', ctrlKey: true }), null); assert.equal(clipKey({ key: 'ArrowLeft' }), null);
  assert.equal(clipKey({ key: ']', target: { tagName: 'TEXTAREA' } }), null);
  assert.equal(CLIP_STEP_S, 5);
});
test('seeks clamp to the clip', () => {
  assert.equal(seekBy(3, 20, -5), 0); assert.equal(seekBy(10, 20, 5), 15); assert.equal(seekBy(18, 20, 5), 19.95);
  assert.equal(seekBy(3, NaN, 5), 8);
});

import { readFileSync } from 'node:fs';
import { pickClip, installClipKeys, CLIP_PLAYERS_SLOT } from '../stage/clip-keys.js';

const fake = (o = {}) => {
  const v = { paused: false, currentTime: 10, duration: 40, ...o.video };
  const p = { v, shownNow: false, seeks: [], video: () => v, active: () => o.active ?? true, shown() { return this.shownNow; }, toggle(on) { this.shownNow = on; }, seek(t) { this.seeks.push(t); } };
  return p;
};
const winWith = (...players) => ({ [Symbol.for(CLIP_PLAYERS_SLOT)]: new Set(players) });

test('the target: the playing clip of the current slide, else the first', () => {
  const a = fake({ video: { paused: true } }), b = fake(), c = fake({ active: false });
  assert.equal(pickClip(winWith(a, b, c)), b);
  assert.equal(pickClip(winWith(a, fake({ video: { paused: true } }))), a);
  assert.equal(pickClip(winWith(c)), null);
  assert.equal(pickClip({}), null);
});

test('VideoPlayer registers in the slot and with the shape clip-keys.js reads', () => {
  const src = readFileSync(new URL('../../../components/VideoPlayer.vue', import.meta.url), 'utf8');
  assert.ok(src.includes(`Symbol.for('${CLIP_PLAYERS_SLOT}')`), 'VideoPlayer.vue names another slot');
  const shape = /const clipPlayer = \{([\s\S]*?)\n\}/.exec(src)?.[1] || '';
  for (const k of ['video', 'active', 'shown', 'toggle', 'seek']) assert.match(shape, new RegExp(`\\b${k}:`), `VideoPlayer's clipPlayer has no ${k}`);
});

test('installed keys act on a player registered the way VideoPlayer does', () => {
  const w = globalThis, was = { add: w.addEventListener, rem: w.removeEventListener, slot: w[Symbol.for(CLIP_PLAYERS_SLOT)] };
  let onKey;
  w.addEventListener = (t, f) => { if (t === 'keydown') onKey = f; };
  w.removeEventListener = () => {};
  const p = fake();
  w[Symbol.for(CLIP_PLAYERS_SLOT)] = new Set([p]);   // what VideoPlayer's registration makes
  const off = installClipKeys();
  try {
    const press = (key, extra = {}) => { const e = { key, repeat: false, prevented: false, preventDefault() { this.prevented = true; }, stopImmediatePropagation() {}, ...extra }; onKey(e); return e; };
    assert.equal(press(']').prevented, true);
    assert.deepEqual(p.seeks, [15]);
    press('[');
    assert.deepEqual(p.seeks, [15, 5]);
    press('v'); assert.equal(p.shownNow, true);
    press('v', { repeat: true }); assert.equal(p.shownNow, true, 'V repeats');
    press('V'); assert.equal(p.shownNow, false);
    press(']', { repeat: true }); assert.equal(p.seeks.length, 3, ']  repeats');
    p.active = () => false;   // a slide with no clip
    assert.equal(press('v').prevented, false);
  } finally { off(); w.addEventListener = was.add; w.removeEventListener = was.rem; w[Symbol.for(CLIP_PLAYERS_SLOT)] = was.slot; }
});
