// The sound's state where the presenter sees it (stage/sound-status.js), and the music's reports
// (stage/soundtrack.js createMusic `report`). LPPM, 21 Dec 2026: the music was refused and nothing said so.
// The page's behaviour (two windows, the gesture rule) is the venue suite's music-refused-shown.
import test from 'node:test';
import assert from 'node:assert/strict';
import { statusText, followMedia, installSoundStatus, reportMusic, soundReport, STALE_MS, SOUND_CHANNEL } from '../stage/sound-status.js';
import { createMusic } from '../stage/soundtrack.js';
import { autoplayArgs, COMMON } from '../bin/lib/chromium.mjs';

test('the presenter\'s line says what the music does, the effects held and the output', () => {
  const now = 1e6;
  assert.equal(statusText(null, {}, now).state, 'none');
  assert.match(statusText(null, {}, now).text, /no audience window/);
  assert.equal(statusText({ music: 'playing', track: 'audio/bed.m4a?v=2', level: 0.15, at: now - STALE_MS - 1 }, {}, now).state, 'none', 'a report older than 5 s is no report');
  const p = statusText({ music: 'playing', track: '/base/audio/bed.m4a?v=2', level: 0.15, effects: 'running', output: 'HDMI', at: now }, {}, now);
  assert.equal(p.state, 'playing');
  assert.equal(p.text, 'Music: bed.m4a, 15 % · output HDMI');
  const r = statusText({ music: 'refused', track: 'a.m4a', effects: 'suspended', at: now }, {}, now);
  assert.equal(r.state, 'refused');
  assert.equal(r.text, 'Music refused by the browser: click once in the audience window · effects held until a press in the audience window');
  assert.equal(statusText({ music: 'held', at: now }, {}, now).text, 'Music: held with the clip');
  assert.equal(statusText({ music: 'none', effects: 'none', at: now }, {}, now).text, 'Music: none');
  assert.equal(statusText({ music: 'paused', at: now }, { musicPaused: 'Muzika: sustabdyta' }, now).text, 'Muzika: sustabdyta', 'stage.sound.labels words it');
});

function media({ paused = false, sink = true, t = 12.5 } = {}) {
  const e = { paused, ended: false, currentTime: t, loads: 0, plays: 0, sinks: [], on: {} };
  if (sink) e.setSinkId = (id) => { e.sinks.push(id); return Promise.resolve(); };
  e.load = () => { e.loads++; e.currentTime = 0; };
  e.play = () => { e.plays++; e.paused = false; return Promise.resolve(); };
  e.addEventListener = (k, f) => { (e.on[k] ||= []).push(f); };
  e.removeEventListener = (k, f) => { e.on[k] = (e.on[k] || []).filter((x) => x !== f); };
  e.fire = (k) => { for (const f of [...(e.on[k] || [])]) f(); };
  return e;
}

test('an output change moves what plays: setSinkId(\'\'), else the music loaded again at its time', () => {
  const a = media(), b = media({ paused: true }), c = media({ sink: false }), d = media({ sink: false });
  assert.equal(followMedia([a, b, c]), 1, 'only a: b is paused, c has no setSinkId and is not to be reloaded');
  assert.deepEqual(a.sinks, ['']); assert.deepEqual(b.sinks, []); assert.equal(c.loads, 0);
  assert.equal(followMedia([d], { reload: true }), 1);
  assert.equal(d.loads, 1);
  d.fire('loadedmetadata');
  assert.equal(d.currentTime, 12.5, 'plays on from where it was');
  assert.equal(d.plays, 1);
  assert.equal((d.on.loadedmetadata || []).length, 0, 'once');
});

test('the music reports: playing as the current track sounds, refused for want of a press, held, paused; not an unlock', async () => {
  const said = [];
  const fake = () => {
    const e = { currentTime: 0, paused: true, ended: false, volume: 1, src: '', on: {}, dataset: {}, refuse: false };
    e.play = () => { if (e.refuse) return Promise.reject(Object.assign(new Error('no press'), { name: 'NotAllowedError' })); e.paused = false; return Promise.resolve(); };
    e.pause = () => { e.paused = true; e.fire('pause'); };
    e.load = () => {};
    e.removeAttribute = () => {};
    e.addEventListener = (k, f) => { (e.on[k] ||= []).push(f); };
    e.fire = (k) => { for (const f of e.on[k] || []) f(); };
    return e;
  };
  const els = [];
  const m = createMusic({ context: () => null, audio: () => { const e = fake(); els.push(e); return e; }, report: (p) => said.push(p) });
  const t = m.track('audio/bed.m4a');
  t.e.refuse = true;
  m.begin('audio/bed.m4a', 0.15);
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(said.pop(), { music: 'refused', track: 'audio/bed.m4a' });
  t.e.refuse = false;
  m.pending();
  t.e.fire('playing');
  assert.deepEqual(said.pop(), { music: 'playing', track: 'audio/bed.m4a', level: 0.15 });
  m.hold();
  assert.equal(said.pop().music, 'held');
  // another track's unlock (a silent play and pause) says nothing
  const n = said.length;
  const u = m.track('audio/other.m4a');
  u.priming = true; u.e.fire('playing'); u.e.fire('pause'); u.priming = false;
  assert.equal(said.length, n);
});

// ---- installSoundStatus on a fake window ---------------------------------------------------------------
class FakeChannel {
  static all = [];
  constructor(name) { this.name = name; this.onmessage = null; FakeChannel.all.push(this); }
  postMessage(data) { for (const c of FakeChannel.all) if (c !== this && c.name === this.name && c.onmessage) c.onmessage({ data: structuredClone(data) }); }
  close() { FakeChannel.all = FakeChannel.all.filter((c) => c !== this); }
}
function fakeWindow() {
  const body = { kids: [], appendChild(e) { this.kids.push(e); e.isConnected = true; } };
  const document = { body, createElement: () => ({ style: {}, dataset: {}, textContent: '', isConnected: false, remove() { this.isConnected = false; } }), querySelectorAll: () => [] };
  const on = {};
  return { document, BroadcastChannel: FakeChannel, addEventListener: (k, f) => { (on[k] ||= []).push(f); }, removeEventListener: () => {}, press: (k) => { for (const f of on[k] || []) f({}); } };
}

test('the audience\'s window says the music is refused: its hint shows, the presenter\'s line turns, a press takes the hint away', async () => {
  // two windows in one process: the module's state is one per page, so the presenter's is driven by its channel alone
  const aud = fakeWindow(), pre = fakeWindow();
  const offA = installSoundStatus({ win: aud, isPresenter: () => false, mediaDevices: null });
  reportMusic({ music: 'refused', track: 'audio/bed.m4a' });
  const hint = aud.document.body.kids.find((e) => e.className === 'stage-sound-hint');
  assert.ok(hint && hint.style.display === '', 'the hint stands');
  assert.equal(hint.textContent, 'Click once to enable sound');
  aud.press('pointerdown');
  assert.equal(hint.style.display, 'none', 'a press takes it away');
  // the presenter's window hears the next report over the channel
  const pch = new FakeChannel(SOUND_CHANNEL);
  const got = [];
  pch.onmessage = (m) => got.push(m.data);
  reportMusic({ music: 'refused' });
  assert.equal(got.at(-1).type, 'report');
  assert.equal(got.at(-1).report.music, 'refused');
  assert.equal(soundReport().track, 'audio/bed.m4a');
  pch.close(); offA();
  // the presenter's window alone: its line from a report on the channel
  const offP = installSoundStatus({ win: pre, isPresenter: () => true, mediaDevices: null });
  const ach = new FakeChannel(SOUND_CHANNEL);
  ach.postMessage({ type: 'report', report: { music: 'playing', track: 'audio/bed.m4a', level: 0.15, effects: 'running', output: '', at: Date.now() } });
  const line = pre.document.body.kids.find((e) => e.className === 'stage-sound-status');
  assert.ok(line, 'the line stands in the presenter\'s window');
  assert.equal(line.textContent, 'Music: bed.m4a, 15 %');
  assert.equal(line.dataset.state, 'playing');
  ach.close(); offP();
});

test('under the recorder neither the hint nor the line shows', () => {
  const w = fakeWindow(); w.__stageMaxDt = 0.02;
  const off = installSoundStatus({ win: w, isPresenter: () => false, mediaDevices: null });
  reportMusic({ music: 'refused' });
  assert.ok(!w.document.body.kids.some((e) => e.className === 'stage-sound-hint' && e.style.display === ''));
  off();
  reportMusic({ music: 'none' });
});

test('SLIDEV_STAGE_AUTOPLAY=gesture: Chrome\'s own rule in place of no-user-gesture-required', () => {
  assert.deepEqual(autoplayArgs(COMMON, undefined), COMMON);
  const g = autoplayArgs(['--x', ...COMMON], 'gesture');
  assert.ok(g.includes('--autoplay-policy=document-user-activation-required'));
  assert.ok(!g.includes('--autoplay-policy=no-user-gesture-required'));
  assert.ok(g.includes('--x') && g.includes('--mute-audio'));
});
