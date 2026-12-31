// The presenter's `+` / `-` level in this browser (components/video-dust/volume.js): the addon's key, and the course
// decks' old key as the fallback when the addon's is absent, so a browser that set its level in those decks keeps it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readStoredVolume, storeVolume, VOLUME_KEY, OLD_VOLUME_KEY } from '../components/video-dust/volume.js';

function store(init = {}) {
  const m = new Map(Object.entries(init));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
    dump: () => Object.fromEntries(m),
  };
}

test('the keys', () => {
  assert.equal(VOLUME_KEY, 'slidev-addon-videos:volume');
  assert.equal(OLD_VOLUME_KEY, 'video-player:volume');
});

test('the addon\'s key wins over the old one', () => {
  assert.equal(readStoredVolume(store({ [VOLUME_KEY]: '0.3', [OLD_VOLUME_KEY]: '0.8' })), 0.3);
  assert.equal(readStoredVolume(store({ [VOLUME_KEY]: '0', [OLD_VOLUME_KEY]: '0.8' })), 0, 'silent is a level');
});

test('the old key is read when the addon\'s is absent', () => {
  assert.equal(readStoredVolume(store({ [OLD_VOLUME_KEY]: '0.2' })), 0.2);
  assert.equal(readStoredVolume(store({ [OLD_VOLUME_KEY]: '1' })), 1);
  assert.equal(readStoredVolume(store({ [OLD_VOLUME_KEY]: '0' })), 0);
  assert.equal(readStoredVolume(store()), null, 'neither: none (the clip\'s own volume)');
});

test('a bad value is none, under either key', () => {
  for (const bad of ['', 'loud', 'NaN', 'Infinity', '-0.1', '1.1', '2']) {
    assert.equal(readStoredVolume(store({ [OLD_VOLUME_KEY]: bad })), null, `old ${JSON.stringify(bad)}`);
    assert.equal(readStoredVolume(store({ [VOLUME_KEY]: bad })), null, `new ${JSON.stringify(bad)}`);
  }
  // a bad value under the addon's key is not absent: the old key is not read in its place
  assert.equal(readStoredVolume(store({ [VOLUME_KEY]: 'loud', [OLD_VOLUME_KEY]: '0.4' })), null);
});

test('only the addon\'s key is written; the old key stays', () => {
  const s = store({ [OLD_VOLUME_KEY]: '0.2' });
  assert.equal(readStoredVolume(s), 0.2);
  storeVolume(0.3, s);
  assert.deepEqual(s.dump(), { [OLD_VOLUME_KEY]: '0.2', [VOLUME_KEY]: '0.3' });
  assert.equal(readStoredVolume(s), 0.3, 'the new level from then on');
});

test('a storage that throws or is missing: none read, no write, no throw', () => {
  const throwing = { getItem() { throw new Error('SecurityError'); }, setItem() { throw new Error('QuotaExceeded'); } };
  assert.equal(readStoredVolume(throwing), null);
  assert.doesNotThrow(() => storeVolume(0.5, throwing));
  assert.equal(readStoredVolume(null), null);
  assert.doesNotThrow(() => storeVolume(0.5, null));
  // in node there is no localStorage (or one that throws without a file): the default reads as none
  assert.doesNotThrow(() => readStoredVolume());
});

test('the player reads and writes its level through volume.js', () => {
  const src = readFileSync(new URL('../components/VideoPlayer.vue', import.meta.url), 'utf8');
  assert.match(src, /import \{ readStoredVolume, storeVolume \} from '\.\/video-dust\/volume\.js'/);
  assert.match(src, /const sessionVolume = ref\(readStoredVolume\(\)\)/);
  assert.match(src, /function setSessionVolume\(v\) \{\n {2}sessionVolume\.value = v\n {2}storeVolume\(v\)\n\}/);
  assert.doesNotMatch(src, /localStorage\.|slidev-addon-videos:volume'|video-player:volume'/, 'no other read or write of the key');
});
