// The effects' context follows the output (stage/sound.js), after Licėjus, 2 Dec 2026.
import test from 'node:test';
import assert from 'node:assert/strict';
import { followOutput } from '../stage/sound.js';

const fakeContext = ({ sink }) => {
  const c = { state: 'suspended', sinks: [], resumes: 0, resume() { c.resumes++; c.state = 'running'; return Promise.resolve(); } };
  if (sink) c.setSinkId = (id) => { c.sinks.push(id); return Promise.resolve(); };
  return c;
};

test('device change: setSinkId where it exists, else a new context', () => {
  const md = new EventTarget(), a = fakeContext({ sink: true }), b = fakeContext({ sink: false }), made = [];
  followOutput({ mediaDevices: md, contexts: () => [a, b], recreate: (c) => made.push(c) });
  md.dispatchEvent(new Event('devicechange'));
  assert.deepEqual(a.sinks, ['']); assert.deepEqual(made, [b]);
  assert.equal(a.resumes, 1);                           // and every context resumed
});

test('stopped, a device change does nothing; closed contexts are left alone', () => {
  const md = new EventTarget(), a = fakeContext({ sink: true }), z = fakeContext({ sink: true }); z.state = 'closed';
  const stop = followOutput({ mediaDevices: md, contexts: () => [a, z], recreate() {} });
  md.dispatchEvent(new Event('devicechange')); assert.deepEqual(z.sinks, []);
  stop(); md.dispatchEvent(new Event('devicechange')); assert.deepEqual(a.sinks, ['']);
});

test('no mediaDevices: nothing to follow, no throw', () => {
  assert.doesNotThrow(() => followOutput({ mediaDevices: undefined, contexts: () => [], recreate() {} })());
});

test('a camera or Bluetooth change (same audio outputs) does not re-create; an output change does', async () => {
  const md = new EventTarget(); let devs = [{ kind: 'audiooutput', deviceId: 'a' }, { kind: 'videoinput', deviceId: 'v' }];
  md.enumerateDevices = async () => devs;
  const b = fakeContext({ sink: false }), made = [];
  followOutput({ mediaDevices: md, contexts: () => [b], recreate: (c) => made.push(c) });
  await new Promise((r) => setTimeout(r, 5));           // the first listing
  devs = [...devs, { kind: 'videoinput', deviceId: 'v2' }];
  md.dispatchEvent(new Event('devicechange')); await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(made, []);
  devs = [...devs, { kind: 'audiooutput', deviceId: 'hdmi' }];
  md.dispatchEvent(new Event('devicechange')); await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(made, [b]);
});

test('after a re-creation the next press makes a new context and starts the hum again', async () => {
  const deep = new Proxy(function () {}, { get: () => deep, apply: () => deep, set: () => true });
  const made = [];
  class AC {
    constructor() {
      const base = { state: 'running', currentTime: 0, sampleRate: 48000, destination: {}, resume: async () => {}, close: async () => { base.state = 'closed'; } };
      made.push(base);
      return new Proxy(base, { get: (t, k) => (k in t ? t[k] : k === 'setSinkId' || k === 'then' ? undefined : deep) });
    }
  }
  const md = new EventTarget(); let devs = [{ kind: 'audiooutput', deviceId: 'a' }]; md.enumerateDevices = async () => devs;
  const win = new EventTarget(); Object.assign(win, { AudioContext: AC, navigator: { mediaDevices: md } });
  globalThis.window = win;
  const snd = await import('../stage/sound.js?hum');
  snd.startHum(); await new Promise((r) => setTimeout(r, 5)); assert.equal(made.length, 1); assert.equal(snd.humProbe().playing !== false, true);
  devs = [...devs, { kind: 'audiooutput', deviceId: 'hdmi' }];
  md.dispatchEvent(new Event('devicechange')); await new Promise((r) => setTimeout(r, 5));
  assert.equal(made[0].state, 'closed'); assert.equal(snd.effectsContext(), null);
  assert.equal(snd.humProbe().playing, false);
  win.dispatchEvent(new Event('keydown'));              // a press: a new context, the hum again
  assert.equal(made.length, 2); assert.ok(snd.effectsContext());
  assert.notEqual(snd.humProbe().playing, false);
  delete globalThis.window;
});

// The effects' output follows the master control (stage/master-sound.js, stage/sound-level.js): `+` / `-` scale
// it (capped at what was written), `0` silences it and back; a context made again after an output change starts there.
test('the effects follow the master level and the mute, after a re-creation too', async () => {
  const made = [];
  class AC {
    constructor() {
      const c = { state: 'running', currentTime: 0, destination: {}, gains: [], resume: async () => {}, close: async () => { c.state = 'closed'; } };
      c.createGain = () => { const g = { gain: { value: 1 }, connect() {} }; c.gains.push(g); return g; };
      made.push(c);
      return c;
    }
  }
  const md = new EventTarget(); let devs = [{ kind: 'audiooutput', deviceId: 'a' }]; md.enumerateDevices = async () => devs;
  const win = new EventTarget(); Object.assign(win, { AudioContext: AC, navigator: { mediaDevices: md } });
  globalThis.window = win;
  const SLOT = Symbol.for('slidev-stage/master-sound');
  let muted = false;
  globalThis[SLOT] = { muted: () => muted, uninstall() {} };
  try {
    const lvl = await import('../stage/sound-level.js');
    const snd = await import('../stage/sound.js?level');
    lvl.setSoundLevel(1);
    const out = snd.stageOut(0.8);
    assert.equal(out.gain.value, 0.8);
    lvl.setSoundLevel(0.5); assert.equal(out.gain.value, 0.4);           // `-` five times
    lvl.setSoundLevel(1.5); assert.equal(out.gain.value, 0.8);           // past 100 %: not past what was written
    muted = true; lvl.refreshSound(); assert.equal(out.gain.value, 0);   // `0`
    muted = false; lvl.refreshSound(); assert.equal(out.gain.value, 0.8);
    lvl.setSoundLevel(0.5); muted = true; lvl.refreshSound();
    // an output change on a browser without setSinkId: the context made again; its gain starts muted, then follows
    await new Promise((r) => setTimeout(r, 5));
    devs = [...devs, { kind: 'audiooutput', deviceId: 'hdmi' }];
    md.dispatchEvent(new Event('devicechange')); await new Promise((r) => setTimeout(r, 5));
    assert.equal(made[0].state, 'closed');
    const again = snd.stageOut();
    assert.notEqual(again, out); assert.equal(again.gain.value, 0);
    muted = false; lvl.refreshSound(); assert.equal(again.gain.value, 0.4);
    assert.equal(snd.outGain(1, 2, false), 1); assert.equal(snd.outGain(0.5, 0.3, false), 0.15); assert.equal(snd.outGain(1, 1, true), 0);
    lvl.setSoundLevel(1);
  } finally { delete globalThis.window; delete globalThis[SLOT]; }
});

// Spec §6.4: an output change → the sound re-routed and a badge says which output. Only a change of the outputs:
// a camera, a Bluetooth input, the same list again say nothing.
test('watchOutputs: a change of the outputs names the output; other devices and the same list say nothing', async () => {
  const { watchOutputs, outputName } = await import('../stage/sound.js');
  const md = new EventTarget();
  let devs = [{ kind: 'audiooutput', deviceId: 'default', label: 'Default - MacBook Pro Speakers' }, { kind: 'audiooutput', deviceId: 'a', label: 'MacBook Pro Speakers' }, { kind: 'videoinput', deviceId: 'cam', label: 'FaceTime' }];
  md.enumerateDevices = async () => devs;
  const said = [];
  const stop = watchOutputs({ mediaDevices: md, onChange: (n) => said.push(n) });
  const change = async () => { md.dispatchEvent(new Event('devicechange')); await new Promise((r) => setTimeout(r, 5)); };
  await new Promise((r) => setTimeout(r, 5));
  devs = [...devs, { kind: 'videoinput', deviceId: 'cam2', label: 'USB camera' }, { kind: 'audioinput', deviceId: 'bt', label: 'AirPods' }];
  await change();
  assert.deepEqual(said, []);
  await change();
  assert.deepEqual(said, []);
  devs = [{ kind: 'audiooutput', deviceId: 'default', label: 'Default - LG TV (HDMI)' }, ...devs.slice(1), { kind: 'audiooutput', deviceId: 'h', label: 'LG TV (HDMI)' }];
  await change();
  assert.deepEqual(said, ['LG TV (HDMI)']);
  // no labels (no media permission): the change is seen by its ids, the name is empty
  devs = [{ kind: 'audiooutput', deviceId: 'x1', label: '' }];
  await change();
  devs = [{ kind: 'audiooutput', deviceId: 'x1', label: '' }, { kind: 'audiooutput', deviceId: 'x2', label: '' }];
  await change();
  assert.deepEqual(said.slice(1), ['', '']);
  stop();
  devs = [{ kind: 'audiooutput', deviceId: 'y', label: 'Y' }];
  await change();
  assert.equal(said.length, 3);
  // a listing that fails: nothing said; no mediaDevices: nothing to watch
  const bad = new EventTarget(); bad.enumerateDevices = async () => { throw new Error('denied'); };
  const quiet = []; watchOutputs({ mediaDevices: bad, onChange: (n) => quiet.push(n) });
  bad.dispatchEvent(new Event('devicechange')); await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(quiet, []);
  assert.doesNotThrow(() => watchOutputs({ mediaDevices: undefined, onChange() {} })());
  // the name: the default's label, else an output that came
  assert.equal(outputName([{ deviceId: 'default', label: 'Default - Speakers' }]), 'Speakers');
  assert.equal(outputName([{ deviceId: 'a', label: 'A' }, { deviceId: 'b', label: 'B' }], [{ deviceId: 'a' }]), 'B');
  assert.equal(outputName([{ deviceId: 'a', label: '' }], []), '');
});
