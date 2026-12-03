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
