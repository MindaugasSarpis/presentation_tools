// E11 (LPPM's harvest, rc.10): a clip slide opened straight on an iPhone stays stopped, and a tap did not start it.
// A refused start arms one press that starts the clip inside it and is used up by it (components/video-dust/tap.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { armTapToPlay, TAP_EVENTS } from '../components/video-dust/tap.js';

// a window whose capture listeners run first, as the browser's: then Slidev's own (the bubble phase)
function fakeWin() {
  const cap = new Map(), later = [];
  return {
    addEventListener(t, f, c) { if (c) (cap.get(t) || cap.set(t, new Set()).get(t)).add(f); else later.push([t, f]); },
    removeEventListener(t, f, c) { if (c) cap.get(t)?.delete(f); },
    fire(type, o = {}) {
      let stopped = false, prevented = false;
      const e = { type, button: 0, ...o, preventDefault() { prevented = true; }, stopImmediatePropagation() { stopped = true; }, stopPropagation() { stopped = true; } };
      for (const f of [...(cap.get(type) || [])]) { f(e); if (stopped) break; }
      if (!stopped) for (const [t, f] of later) if (t === type) f(e);
      return { stopped, prevented };
    },
    listening: () => [...cap.values()].reduce((n, s) => n + s.size, 0),
  };
}

test('one press starts the clip and is used up: Slidev does not see it, the next press is Slidev’s', () => {
  const win = fakeWin();
  let starts = 0, slidev = 0;
  win.addEventListener('keydown', () => slidev++);
  armTapToPlay(() => starts++, { win });
  assert.deepEqual(TAP_EVENTS, ['pointerup', 'keydown']);
  const r = win.fire('keydown', { key: 'ArrowRight' });
  assert.equal(starts, 1); assert.equal(slidev, 0, 'the press did not go on to the next slide'); assert.ok(r.prevented && r.stopped);
  win.fire('keydown', { key: 'ArrowRight' });
  assert.equal(starts, 1); assert.equal(slidev, 1, 'the next press is Slidev’s');
  assert.equal(win.listening(), 0);
});

test('a tap (pointerup) starts it; a right button, a modifier chord, a held key or a lone modifier do not', () => {
  const win = fakeWin();
  let starts = 0;
  armTapToPlay(() => starts++, { win });
  win.fire('pointerup', { button: 2 });
  win.fire('keydown', { key: 'r', metaKey: true });
  win.fire('keydown', { key: ' ', repeat: true });
  win.fire('keydown', { key: 'Shift' });
  assert.equal(starts, 0);
  win.fire('pointerup', { button: 0 });
  assert.equal(starts, 1);
});

test('disarmed (the slide went, the player let go): no press is taken', () => {
  const win = fakeWin();
  let starts = 0;
  const disarm = armTapToPlay(() => starts++, { win });
  disarm();
  const r = win.fire('keydown', { key: 'ArrowRight' });
  assert.equal(starts, 0); assert.ok(!r.stopped); assert.equal(win.listening(), 0);
  assert.doesNotThrow(() => armTapToPlay(() => {}, { win: null })());
});

test('VideoPlayer arms it on a refused start and on a clip paused as its sound came on, in the audience window only', () => {
  const src = readFileSync(new URL('../components/VideoPlayer.vue', import.meta.url), 'utf8');
  // only a refusal for want of a gesture: an AbortError is the page's own pause (the venue suite's P, a seek)
  assert.match(src, /\.catch\(\(err\) => \{ try \{ v\.volume = targetVolume\(\) \} catch \{\} ; if \(id === run && refused\(err\)\) tapToPlay\(v\) \}\)/);
  assert.match(src, /\}\)\.catch\(\(err\) => \{ if \(refused\(err\)\) tapToPlay\(video\) \}\)/);
  assert.match(src, /const refused = \(err\) => err\?\.name === 'NotAllowedError'/);
  // a clip paused as its sound came on is taken for a refusal only on a page with no gesture yet
  assert.match(src, /if \(props\.muted \|\| typeof navigator === 'undefined' \|\| !navigator\.userActivation \|\| navigator\.userActivation\.hasBeenActive\) return/);
  assert.match(src, /if \(\$renderContext\.value !== 'slide' \|\| PRINTING \|\| !isActive\.value \|\| !v \|\| !v\.paused \|\| v\.ended\) return/);
  assert.match(src, /async function exit\(\) \{\n  untap\(\)/);
  assert.match(src, /onUnmounted\(\(\) => \{\n  unregisterClip\?\.\(\)\n  untap\(\)/);
});

test('rc.10 review: the key it uses goes to the music press first; a used tap takes the click after it', () => {
  const win = fakeWin();
  const key = Symbol.for('slidev-addon-stage/soundtrack');
  const had = globalThis[key];
  const pressed = [];
  globalThis[key] = { pressNow: (e) => pressed.push(e.type) };
  try {
    let clicks = 0;
    win.addEventListener('click', () => clicks++);
    armTapToPlay(() => {}, { win });
    win.fire('keydown', { key: 'ArrowRight' });
    assert.deepEqual(pressed, ['keydown'], 'the music heard the key Slidev did not');
    armTapToPlay(() => {}, { win });
    win.fire('pointerup');
    assert.deepEqual(pressed, ['keydown'], 'a pointerup\'s pointerdown reached the music already');
    const c = win.fire('click');
    assert.ok(c.stopped && c.prevented); assert.equal(clicks, 0, 'the ▶ does not pause what the tap started');
    win.fire('click');
    assert.equal(clicks, 1, 'one click only');
  } finally { globalThis[key] = had; }
});
