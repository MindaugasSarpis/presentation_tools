// The master sound control (stage/master-sound.js): the keys, and what a media element sounds at.
// The page-level behaviour (capture phase, cross-window, the badge) is the venue suite's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { masterKey, mediaVolume } from '../stage/master-sound.js';

test('keys', () => {
  assert.equal(masterKey({ key: '+' }), 'up'); assert.equal(masterKey({ key: '=' }), 'up');
  assert.equal(masterKey({ key: '-' }), 'down'); assert.equal(masterKey({ key: '_' }), 'down');
  assert.equal(masterKey({ key: '0' }), 'mute');
  assert.equal(masterKey({ key: '+', metaKey: true }), null);
  assert.equal(masterKey({ key: '0', target: { tagName: 'INPUT' } }), null);
});
test('a clip caps at full volume, the music goes to 2×', () => {
  assert.equal(mediaVolume(0.8, 1.5, false, 'clip'), 0.8);
  assert.equal(mediaVolume(0.8, 0.5, false, 'clip'), 0.4);
  assert.equal(mediaVolume(0.4, 1.5, false, 'music'), 0.6);
  assert.equal(mediaVolume(0.5, 2, false, 'music'), 1);
  assert.equal(mediaVolume(0.8, 1, true, 'clip'), 0);
});
