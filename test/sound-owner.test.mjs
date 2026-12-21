// LPPM, 21 Dec 2026: in the presenter view each clip played with sound in both windows, and the presenter's copy hid an
// audience window with no press. The presenter's window plays its clips muted while an armed audience window reports
// over the stage's sound channel (components/video-dust/sound-owner.js; the reports: slidev-addon-stage's
// stage/sound-status.js). The two windows in a browser: the venue suite's clips-heard-once.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { audienceOwns, watchAudience, SOUND_CHANNEL, STALE_MS } from '../components/video-dust/sound-owner.js';

class FakeChannel {
  static all = [];
  constructor(name) { this.name = name; this.onmessage = null; FakeChannel.all.push(this); }
  postMessage(data) { for (const c of FakeChannel.all) if (c !== this && c.name === this.name && c.onmessage) c.onmessage({ data: structuredClone(data) }); }
  close() { FakeChannel.all = FakeChannel.all.filter((c) => c !== this); }
}

test('the audience has the sound only with a fresh report that says armed', () => {
  const now = 1e6;
  assert.equal(audienceOwns(null, now), false);
  assert.equal(audienceOwns({ armed: true, at: now }, now), true);
  assert.equal(audienceOwns({ armed: false, at: now }, now), false, 'no press there: the presenter keeps the sound');
  assert.equal(audienceOwns({ armed: null, at: now }, now), false, 'a browser that does not say: as before');
  assert.equal(audienceOwns({ at: now }, now), false, 'a report from before rc.10 has no armed');
  assert.equal(audienceOwns({ armed: true, at: now - STALE_MS - 1 }, now), false, 'the audience window gone quiet');
});

test('the watcher asks, follows the reports and lets a quiet audience go', async () => {
  let t = 1e6;
  const audience = new FakeChannel(SOUND_CHANNEL), asked = [];
  audience.onmessage = (m) => asked.push(m.data);
  const seen = [];
  const w = watchAudience({ win: { BroadcastChannel: FakeChannel }, onChange: (o) => seen.push(o), now: () => t });
  assert.deepEqual(asked, [{ type: 'ask' }], 'it asks, so it hears at once');
  assert.equal(w.owns(), false);
  audience.postMessage({ type: 'report', report: { music: 'none', armed: false, at: t } });
  assert.deepEqual(seen, [], 'no press there: nothing changes');
  audience.postMessage({ type: 'report', report: { music: 'playing', armed: true, at: t } });
  assert.deepEqual(seen, [true]);
  assert.equal(w.owns(), true);
  audience.postMessage({ type: 'report', report: { music: 'playing', armed: true, at: t } });
  assert.deepEqual(seen, [true], 'once a change');
  t += STALE_MS + 1;
  await new Promise((r) => setTimeout(r, 1100));   // its check, every second
  assert.deepEqual(seen, [true, false], 'the audience window closed: the presenter has the sound again');
  w.stop(); audience.close();
  assert.equal(FakeChannel.all.length, 0, 'stop closes its channel');
});

test('without BroadcastChannel the presenter keeps the sound', () => {
  const w = watchAudience({ win: {} });
  assert.equal(w.owns(), false);
  w.stop();
});

test('the player mutes only its presenter copy, at every place it turns the sound on', () => {
  const src = readFileSync(new URL('../components/VideoPlayer.vue', import.meta.url), 'utf8');
  assert.match(src, /const soundMuted = \(\) => props\.muted \|\| \(presenterCopy\(\) && audienceHasSound\.value\)/);
  assert.match(src, /const presenterCopy = \(\) => \$renderContext\.value === 'presenter'/);
  // the audience window's own tap-to-play keeps props.muted; every other unmute asks soundMuted()
  const unmutes = src.match(/if \(!(props\.muted|soundMuted\(\))\) (v|video)\.muted = false/g);
  assert.ok(unmutes.length >= 2 && unmutes.every((u) => u.includes('soundMuted()')), unmutes.join(' | '));
  assert.doesNotMatch(src, /video\.muted = props\.muted/, 'the manual start and P use soundMuted()');
});
