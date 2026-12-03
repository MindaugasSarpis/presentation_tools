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

// ---- installMasterSound on fake media -------------------------------------------------------------------
class FakeMedia {
  constructor(music) { this._v = 1; this.dataset = music ? { stageMusic: '1' } : {}; }
  get volume() { return this._v; }
  set volume(v) { this._v = v; }
  play() { return Promise.resolve(); }
}
class FakeChannel {
  static all = [];
  constructor() { this.onmessage = null; FakeChannel.all.push(this); }
  postMessage(data) { for (const c of FakeChannel.all) if (c !== this && c.onmessage) c.onmessage({ data }); }
  close() { FakeChannel.all = FakeChannel.all.filter((c) => c !== this); }
}
function rig(els) {
  const handlers = [];
  Object.assign(globalThis, {
    HTMLMediaElement: FakeMedia, BroadcastChannel: FakeChannel,
    document: { querySelectorAll: () => els, createElement: () => ({ style: {}, setAttribute() {}, remove() {}, get isConnected() { return true; } }), body: { appendChild() {} } },
    addEventListener: (t, f) => handlers.push(f), removeEventListener: (t, f) => handlers.splice(handlers.indexOf(f), 1),
    localStorage: { _m: {}, getItem(k) { return this._m[k] ?? null; }, setItem(k, v) { this._m[k] = v; } },
  });
  return { press: (key) => handlers.forEach((f) => f({ key, preventDefault() {}, stopImmediatePropagation() {} })) };
}
const real = (el) => Object.getOwnPropertyDescriptor(FakeMedia.prototype, '__nativeVolume')?.get.call(el);

test('an element the page never wrote to does not compound', async () => {
  const el = new FakeMedia(false);
  const { press } = rig([el]);
  const { installMasterSound } = await import('../stage/master-sound.js');
  const un = installMasterSound();
  for (let i = 0; i < 3; i++) press('-');
  assert.equal(real(el), 0.7);
  un();
  assert.equal(el.volume, 1); assert.equal(el._v, 1);   // uninstall puts back what the page left
});
test('mute crosses to another window, + unmutes, - stays muted', async () => {
  const el = new FakeMedia(true);
  const { press } = rig([el]);
  const { installMasterSound } = await import('../stage/master-sound.js');
  const un = installMasterSound();
  const other = new FakeChannel();   // another window's channel
  let got = null; other.onmessage = (m) => { got = m.data; };
  press('0');
  assert.deepEqual(got, { muted: true }); assert.equal(real(el), 0); assert.equal(globalThis[Symbol.for('slidev-stage/master-sound')].muted(), true);
  press('-');
  assert.equal(globalThis[Symbol.for('slidev-stage/master-sound')].muted(), true); assert.equal(real(el), 0);
  press('+');
  assert.equal(globalThis[Symbol.for('slidev-stage/master-sound')].muted(), false); assert.ok(real(el) > 0);
  // a mute from another window reaches this one
  // (every channel of this window hears it: the level's, stage/sound-level.js, takes only { level })
  for (const c of FakeChannel.all) if (c !== other) c.onmessage?.({ data: { muted: true } });
  assert.equal(real(el), 0);
  un(); other.close();
});

test('an output change shows the badge in this window, in the deck’s words; not under the recorder', async () => {
  const shown = [];
  const badgeEl = { style: {}, setAttribute() {}, remove() {}, get isConnected() { return true; }, set textContent(v) { shown.push(v); } };
  rig([]);
  globalThis.document.createElement = () => badgeEl;
  const md = new EventTarget(); let devs = [{ kind: 'audiooutput', deviceId: 'default', label: 'Default - Speakers' }];
  md.enumerateDevices = async () => devs;
  const { installMasterSound, outputText } = await import('../stage/master-sound.js');
  const un = installMasterSound({ labels: { output: 'Garsas: {name}', outputChanged: 'Garso išvestis pakeista' }, mediaDevices: md });
  await new Promise((r) => setTimeout(r, 5));
  devs = [{ kind: 'audiooutput', deviceId: 'default', label: 'Default - HDMI' }, { kind: 'audiooutput', deviceId: 'h', label: 'HDMI' }];
  md.dispatchEvent(new Event('devicechange')); await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(shown, ['Garsas: HDMI']);
  globalThis.__stageMaxDt = 1 / 50;
  devs = [{ kind: 'audiooutput', deviceId: 'default', label: 'Default - Speakers' }];
  md.dispatchEvent(new Event('devicechange')); await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(shown, ['Garsas: HDMI'], 'the recorder: no badge');
  delete globalThis.__stageMaxDt;
  un();
  assert.equal(outputText('', {}), 'Sound output changed'); assert.equal(outputText('TV', {}), 'Sound: TV');
});
