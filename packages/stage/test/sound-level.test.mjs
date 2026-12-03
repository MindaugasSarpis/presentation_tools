// The master level crosses windows (stage/sound-level.js): through the `storage` event, and where storage is
// blocked through the BroadcastChannel `slidev-stage:master`. Two windows are two module copies here, each with
// its own page state (stage/shared.js keeps it on globalThis: swapped between the imports).
import test from 'node:test';
import assert from 'node:assert/strict';

class FakeChannel {
  static all = [];
  constructor(name) { this.name = name; this.onmessage = null; this.sent = []; FakeChannel.all.push(this); }
  postMessage(data) { this.sent.push(data); for (const c of FakeChannel.all) if (c !== this && c.name === this.name && c.onmessage) c.onmessage({ data }); }
  close() { FakeChannel.all = FakeChannel.all.filter((c) => c !== this); }
}
const STATE = Symbol.for('slidev-addon-stage/sound-level');

test('blocked storage: a level set in one window reaches the other through the channel, once, no echo', async () => {
  const saved = { BroadcastChannel: globalThis.BroadcastChannel, localStorage: Object.getOwnPropertyDescriptor(globalThis, 'localStorage'), addEventListener: globalThis.addEventListener, window: globalThis.window };
  const listeners = [];
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { return { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } }; } });
  globalThis.BroadcastChannel = FakeChannel;
  globalThis.window = globalThis;
  globalThis.addEventListener = (t, f) => listeners.push([t, f]);
  delete globalThis[STATE];
  try {
    const a = await import('../stage/sound-level.js?window-a');
    a.installSoundKeys();
    delete globalThis[STATE];
    const b = await import('../stage/sound-level.js?window-b');
    b.installSoundKeys();
    const seenA = [], seenB = [];
    a.onSoundLevel((v) => seenA.push(v)); b.onSoundLevel((v) => seenB.push(v));
    assert.equal(a.soundLevel(), 1); assert.equal(b.soundLevel(), 1);
    a.setSoundLevel(0.7);
    assert.equal(a.soundLevel(), 0.7); assert.equal(b.soundLevel(), 0.7);
    assert.deepEqual(seenA, [0.7]); assert.deepEqual(seenB, [0.7]);
    // b only received: it posted nothing (no loop)
    const chB = FakeChannel.all.find((c) => c.name === 'slidev-stage:master' && c.sent.length === 0 && c.onmessage);
    assert.ok(chB);
    // and back the other way
    b.setSoundLevel(1.2);
    assert.equal(a.soundLevel(), 1.2);
    assert.equal(seenB.filter((v) => v === 1.2).length, 1);
    assert.equal(seenA.filter((v) => v === 1.2).length, 1);
    // a message that is not a level (the mute's) is ignored
    for (const c of FakeChannel.all) c.onmessage?.({ data: { muted: true } });
    assert.equal(a.soundLevel(), 1.2); assert.equal(b.soundLevel(), 1.2);
  } finally {
    if (saved.localStorage) Object.defineProperty(globalThis, 'localStorage', saved.localStorage); else delete globalThis.localStorage;
    globalThis.BroadcastChannel = saved.BroadcastChannel;
    globalThis.addEventListener = saved.addEventListener;
    if (saved.window === undefined) delete globalThis.window; else globalThis.window = saved.window;
    delete globalThis[STATE];
    FakeChannel.all = [];
  }
});

test('the storage event and the channel bringing one change apply it once', async () => {
  const mem = new Map();
  const listeners = [];
  const saved = { BroadcastChannel: globalThis.BroadcastChannel, localStorage: Object.getOwnPropertyDescriptor(globalThis, 'localStorage'), addEventListener: globalThis.addEventListener, window: globalThis.window };
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { return { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) }; } });
  globalThis.window = globalThis;
  globalThis.BroadcastChannel = FakeChannel;
  globalThis.addEventListener = (t, f) => listeners.push([t, f]);
  delete globalThis[STATE];
  try {
    const a = await import('../stage/sound-level.js?window-c');
    a.installSoundKeys();
    const seen = [];
    a.onSoundLevel((v) => seen.push(v));
    // another window wrote 0.4 and posted it: both paths arrive
    mem.set('slidev-stage:sound', '0.4');
    for (const [t, f] of listeners) if (t === 'storage') f({ key: 'slidev-stage:sound' });
    new FakeChannel('slidev-stage:master').postMessage({ level: 0.4 });
    assert.equal(a.soundLevel(), 0.4); assert.deepEqual(seen, [0.4]);
  } finally {
    if (saved.localStorage) Object.defineProperty(globalThis, 'localStorage', saved.localStorage); else delete globalThis.localStorage;
    globalThis.BroadcastChannel = saved.BroadcastChannel;
    globalThis.addEventListener = saved.addEventListener;
    if (saved.window === undefined) delete globalThis.window; else globalThis.window = saved.window;
    delete globalThis[STATE];
    FakeChannel.all = [];
  }
});
