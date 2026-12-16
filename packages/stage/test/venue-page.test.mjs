// The venue suite's page scripts (scripts/venue-page.mjs), run against a fake media element.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PLAYING_SEEN } from '../scripts/venue-page.mjs';

// Review L6: music-after-one-early-press counts a track as playing only after a `playing` event of its own file since
// it last paused. A spare's silent unlock (a data: WAV) and a priming play paused at once do not count.
test('PLAYING_SEEN: a playing event counts for the track\'s own file, not a spare\'s silence, and a pause takes it back (review L6)', () => {
  const saved = globalThis.HTMLMediaElement;
  class Fake {
    constructor(src) { this.src = src; this.currentSrc = src; this.on = {}; }
    addEventListener(t, f) { (this.on[t] ??= []).push(f); }
    fire(t) { for (const f of this.on[t] || []) f(); }
    play() { return Promise.resolve(); }
  }
  globalThis.HTMLMediaElement = Fake;
  try {
    PLAYING_SEEN();
    // a spare: its unlock plays SILENCE, then a track takes it and gives it its own file
    const spare = new Fake('data:audio/wav;base64,UklGRg==');
    spare.play(); spare.fire('playing');
    assert.equal(spare.__playedAt ?? null, null, 'the silent unlock is no play of the track');
    spare.fire('pause');
    spare.src = spare.currentSrc = 'http://x/audio/venue.ogg';
    spare.play(); spare.fire('playing');
    assert.ok(spare.__playedAt > 0, 'its own file, playing');
    // a priming play of the track's own file, paused at once: no longer counts after the pause
    const primed = new Fake('http://x/audio/venue_cue.ogg');
    primed.play(); primed.fire('playing');
    assert.ok(primed.__playedAt > 0);
    primed.fire('pause');
    assert.equal(primed.__playedAt, null);
    // one listener each, however often play() is called
    primed.play(); primed.play();
    assert.equal(primed.on.playing.length, 1);
  } finally { globalThis.HTMLMediaElement = saved; }
  // the suite uses this one, not a copy of its own
  const venue = readFileSync(new URL('../scripts/venue.mjs', import.meta.url), 'utf8');
  assert.match(venue, /import \{ PLAYING_SEEN \} from '\.\/venue-page\.mjs'/);
  assert.doesNotMatch(venue, /const PLAYING_SEEN = /);
});
