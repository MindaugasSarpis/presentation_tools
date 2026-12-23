// The sound's state where the presenter sees it (stage/sound-status.js), and the music's reports
// (stage/soundtrack.js createMusic `report`). LPPM, 21 Dec 2026: the music was refused and nothing said so.
// The page's behaviour (two windows, the gesture rule) is the venue suite's music-refused-shown.
import test from 'node:test';
import assert from 'node:assert/strict';
import { statusText, followMedia, installSoundStatus, reportMusic, soundReport, refreshSoundStatus, STALE_MS, SOUND_CHANNEL } from '../stage/sound-status.js';
import { createMusic } from '../stage/soundtrack.js';
import { autoplayArgs, COMMON } from '../bin/lib/chromium.mjs';
import { readFileSync } from 'node:fs';

test('the presenter\'s line says what the music does, the effects held and the output', () => {
  const now = 1e6;
  assert.equal(statusText(null, {}, now).state, 'absent');
  assert.match(statusText(null, {}, now).text, /no audience window/);
  assert.equal(statusText({ music: 'playing', track: 'audio/bed.m4a?v=2', level: 0.15, at: now - STALE_MS - 1 }, {}, now).state, 'absent', 'a report older than 5 s is no report');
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

const tick = () => new Promise((r) => setTimeout(r, 0));

test('an output change moves what plays: to the default device and back, else loaded again at its time', async () => {
  const a = media(), b = media({ paused: true }), c = media({ sink: false }), d = media({ sink: false });
  assert.equal(followMedia([a, b, c]), 1, 'only a: b is paused, c has no setSinkId and is not to be reloaded');
  await tick();
  assert.deepEqual(a.sinks, ['default', ''], 'a detour: a setSinkId to the sink it has does nothing'); assert.deepEqual(b.sinks, []); assert.equal(c.loads, 0);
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

// ---- the review's (rc.10): the music follows, the refusal goes, the line's colour, the words, print ----
function fakeEl({ sink = false } = {}) {
  const e = { currentTime: 0, paused: true, ended: false, volume: 1, src: '', on: {}, dataset: {}, refuse: false, fail: null, loads: 0, sinks: [] };
  e.play = () => {
    if (e.refuse) return Promise.reject(Object.assign(new Error('no press'), { name: 'NotAllowedError' }));
    if (e.fail) return Promise.reject(Object.assign(new Error('bad'), { name: e.fail }));
    e.paused = false; return Promise.resolve();
  };
  e.pause = () => { const was = e.paused; e.paused = true; if (!was) e.fire('pause'); };
  e.load = () => { e.loads++; };
  e.removeAttribute = () => {};
  e.addEventListener = (k, f) => { (e.on[k] ||= []).push(f); };
  e.removeEventListener = (k, f) => { e.on[k] = (e.on[k] || []).filter((x) => x !== f); };
  e.fire = (k) => { for (const f of [...(e.on[k] || [])]) f(); };
  if (sink) { e.sinkId = ''; e.setSinkId = (id) => { e.sinks.push(id); e.sinkId = id; return Promise.resolve(); }; }
  return e;
}
const musicWith = (opts = {}) => {
  const said = [];
  const m = createMusic({ context: () => null, audio: () => fakeEl(opts), report: (p) => said.push(p) });
  return { m, said };
};

test('follow: the current playing track only; a reload plays on through m.play, a failed one is stalled and tried again (rc.11 review)', async () => {
  const { m, said } = musicWith();
  const t = m.begin('audio/bed.m4a', 0.5);
  await tick(); t.e.fire('playing');
  t.e.currentTime = 42;
  assert.equal(m.follow(), 1);
  assert.equal(t.e.loads >= 1, true);
  t.e.paused = true;   // a load stops it
  t.e.currentTime = 0; t.e.fire('loadedmetadata');
  assert.equal(t.e.currentTime, 42, 'from where it was');
  assert.equal(t.e.paused, false, 'played again');
  // refused after the reload: said, and the next press plays it
  t.e.refuse = true; m.follow(); t.e.paused = true; t.e.fire('loadedmetadata'); await tick();
  assert.equal(said.at(-1).music, 'refused');
  assert.equal(typeof m.pending, 'function');
  // a load that fails: stalled (red), not "playing" and not a plain "paused" no press helps; a press tries again
  t.e.refuse = false; t.e.paused = false; m.follow(); t.e.fire('error');
  assert.equal(said.at(-1).music, 'stalled');
  assert.equal(said.at(-1).data, false);
  assert.equal(typeof m.pending, 'function');
  assert.equal((t.e.on.loadedmetadata || []).length, 0, 'its listeners let go');
});

test('follow leaves alone a track going out, held, or being primed; with setSinkId it detours', async () => {
  const { m } = musicWith();
  const t = m.begin('audio/a.m4a', 0.5); await tick(); t.e.fire('playing');
  m.fade(t, 0, 1500, () => t.e.pause());
  assert.equal(m.follow(), 0, 'level 0: a leave\'s fade');
  const u = m.begin('audio/b.m4a', 0.5); await tick(); u.e.fire('playing');
  assert.equal(m.current, u);
  m.hold();
  assert.equal(m.follow(), 0, 'held with the clip');
  m.unhold();
  u.priming = true; assert.equal(m.follow(), 0, 'being primed'); u.priming = false;
  // gone between the load and its metadata: stays stopped
  assert.equal(m.follow(), 1);
  m.fade(u, 0, 0); u.e.paused = true; u.e.fire('loadedmetadata');
  assert.equal(u.e.paused, true);
  const s = musicWith({ sink: true });
  const v = s.m.begin('audio/c.m4a', 0.5); await tick(); v.e.fire('playing');
  assert.equal(s.m.follow(), 1); await tick();
  assert.deepEqual(v.e.sinks, ['default', '']);
  assert.equal(v.e.loads, 1, 'not reloaded (the one load is the track\'s own)');
});

test('a refused track the deck lets go says paused, and the next press does not start it', async () => {
  const { m, said } = musicWith();
  const t = m.track('audio/bed.m4a'); t.e.refuse = true;
  m.begin('audio/bed.m4a', 0.3); await tick();
  assert.equal(said.at(-1).music, 'refused');
  m.fade(t, 0, 1500, () => t.e.pause());   // the leave's fade (StageSoundtrack)
  assert.equal(said.at(-1).music, 'paused', 'the hint goes');
  t.e.refuse = false; m.pending();
  assert.equal(t.e.paused, true, 'not started at level 0');
  // a play that fails for another reason than a press: paused
  const u = m.track('audio/x.m4a'); u.e.fail = 'NotSupportedError';
  m.begin('audio/x.m4a', 0.3); await tick();
  assert.deepEqual(said.at(-1), { music: 'paused', track: 'audio/x.m4a' });
  const n = said.length; const w = m.track('audio/y.m4a'); w.e.fail = 'AbortError'; m.begin('audio/y.m4a', 0.3); await tick();
  assert.equal(said.length, n, 'an AbortError is the page\'s own cut');
});

test('the line: no music is not red, a refusal and no audience window are; Lithuanian words by lang', () => {
  const pre = fakeWindow();
  const off = installSoundStatus({ win: pre, isPresenter: () => true, mediaDevices: null, lang: 'lt' });
  const ch = new FakeChannel(SOUND_CHANNEL);
  ch.postMessage({ type: 'report', report: { music: 'none', effects: 'running', output: '', at: Date.now() } });
  const line = pre.document.body.kids.find((e) => e.className === 'stage-sound-status');
  assert.equal(line.textContent, 'Muzikos nėra');
  assert.equal(line.style.background, 'rgba(0,0,0,0.72)');
  ch.postMessage({ type: 'report', report: { music: 'refused', effects: 'running', output: '', at: Date.now() } });
  assert.match(line.textContent, /projektoriaus lange/);
  assert.equal(line.style.background, 'rgba(150,20,20,0.85)');
  ch.close(); off();
  assert.equal(statusText({ music: 'paused', at: 1 }, { musicPaused: 'X' }, 1, 'lt').text, 'X', 'the deck\'s labels over the language\'s');
  assert.equal(statusText(null, {}, 1, 'lt').state, 'absent');
});

test('print: a rule hides both; a route change draws them again', () => {
  const w = fakeWindow();
  w.document.head = { kids: [], appendChild(e) { this.kids.push(e); } };
  let presenter = false;
  const off = installSoundStatus({ win: w, isPresenter: () => presenter, mediaDevices: null });
  assert.match(w.document.head.kids[0]?.textContent || '', /@media print/);
  reportMusic({ music: 'refused' });
  const hint = w.document.body.kids.find((e) => e.className === 'stage-sound-hint');
  assert.equal(hint.style.display, '');
  presenter = true; refreshSoundStatus();
  assert.equal(hint.style.display, 'none', 'the window became the presenter\'s: no hint');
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

// ---- after LPPM (rc.10): the audience window says whether it has had a press ----
test('armed: the line says no press in the audience window yet, in red; music playing or refused says itself', () => {
  const now = 1e6;
  const u = statusText({ music: 'none', armed: false, at: now }, {}, now);
  assert.equal(u.state, 'unarmed');
  assert.equal(u.text, 'No press in the audience window yet: click once there');
  assert.equal(statusText({ music: 'paused', armed: false, at: now }, {}, now).state, 'unarmed');
  assert.equal(statusText({ music: 'refused', armed: false, at: now }, {}, now).state, 'refused', 'the refusal says it first');
  assert.equal(statusText({ music: 'playing', track: 'a.m4a', level: 0.15, armed: false, at: now }, {}, now).state, 'playing', 'a browser that lets it play anyway');
  assert.equal(statusText({ music: 'none', armed: null, at: now }, {}, now).state, 'none', 'a browser that does not say: as before');
  assert.match(statusText({ music: 'none', armed: false, at: now }, {}, now, 'lt').text, /Projektoriaus lange dar nespustelėta/);
  const pre = fakeWindow();
  const off = installSoundStatus({ win: pre, isPresenter: () => true, mediaDevices: null });
  const ch = new FakeChannel(SOUND_CHANNEL);
  ch.postMessage({ type: 'report', report: { music: 'none', effects: 'running', output: '', armed: false, at: Date.now() } });
  const line = pre.document.body.kids.find((e) => e.className === 'stage-sound-status');
  assert.equal(line.dataset.state, 'unarmed');
  assert.equal(line.style.background, 'rgba(150,20,20,0.85)');
  ch.close(); off();
});

test('armed: the audience window reports it, shows the hint while a presenter window is open, and a press sends at once', () => {
  let active = false;
  const aud = fakeWindow();
  aud.navigator = { userActivation: { get hasBeenActive() { return active; } } };
  const pch = new FakeChannel(SOUND_CHANNEL), got = [];
  pch.onmessage = (m) => got.push(m.data);
  const off = installSoundStatus({ win: aud, isPresenter: () => false, mediaDevices: null });
  reportMusic({ music: 'none', track: null });
  assert.equal(got.filter((d) => d.type === 'report').at(-1).report.armed, false);
  const hint = () => aud.document.body.kids.find((e) => e.className === 'stage-sound-hint');
  assert.ok(!hint() || hint().style.display === 'none', 'one window, no presenter: no hint before the first press');
  pch.postMessage({ type: 'ask', from: 'presenter' });
  assert.ok(hint() && hint().style.display === '', 'a presenter window open and no press here: the hint');
  assert.equal(hint().textContent, 'Click once to enable sound');
  active = true; aud.press('pointerdown');
  assert.equal(hint().style.display, 'none');
  assert.equal(got.filter((d) => d.type === 'report').at(-1).report.armed, true, 'the press is reported at once');
  pch.postMessage({ type: 'ask', from: 'presenter' });
  assert.equal(hint().style.display, 'none', 'armed: the presenter\'s asks bring no hint back');
  pch.close(); off();
  reportMusic({ music: 'none' });
});

test('the presenter\'s line says a stalled music (rc.11): where it stopped, the track, whether data came; red', () => {
  const now = 1e6;
  const a = statusText({ music: 'stalled', track: 'audio/venue_cue2.ogg', stalledAt: 65.4, data: true, at: now }, {}, now);
  assert.equal(a.state, 'stalled');
  assert.equal(a.text, 'Music stopped at 1:05 (venue_cue2.ogg): loading it again');
  assert.match(statusText({ music: 'stalled', track: 'a.ogg', stalledAt: 0.003, data: false, at: now }, {}, now).text, /stopped at 0:00 \(a\.ogg\), no data/);
  assert.match(statusText({ music: 'stalled', track: 'a.ogg', stalledAt: 3, at: now }, {}, now, 'lt').text, /^Muzika sustojo ties 0:03/);
  assert.match(readFileSync(new URL('../stage/sound-status.js', import.meta.url), 'utf8'), /state === 'unarmed' \|\| state === 'stalled' \? 'rgba\(150,20,20/);
});

test('blocker 3 (rc.11 review): its quick tries spent, the line says to press in the audience window (English, Lithuanian) and the audience\'s window shows a hint', () => {
  const now = 1e6;
  const r = { music: 'stalled', track: 'audio/venue_cue2.ogg', stalledAt: 2.4, at: now };
  assert.equal(statusText({ ...r, data: true, press: true }, {}, now).text, 'Music stopped at 0:02 (venue_cue2.ogg): still trying; click once in the audience window');
  assert.equal(statusText({ ...r, data: false, press: true }, {}, now).text, 'Music stopped at 0:02 (venue_cue2.ogg), no data: still trying; click once in the audience window');
  assert.equal(statusText({ ...r, data: false, press: true }, {}, now, 'lt').text, 'Muzika sustojo ties 0:02 (venue_cue2.ogg), nėra duomenų: vis dar bandoma; spustelėkite kartą projektoriaus lange');
  assert.equal(statusText({ ...r, data: false }, {}, now, 'lt').text, 'Muzika sustojo ties 0:02 (venue_cue2.ogg), nėra duomenų: įkeliama iš naujo');
  assert.equal(statusText({ ...r, data: true, press: true }, {}, now).state, 'stalled');
  const w = fakeWindow();
  const off = installSoundStatus({ win: w, isPresenter: () => false, mediaDevices: null });
  // (a failed assert must not leave the status's 2 s timer holding the run open: the second review's T2)
  try {
    const hint = () => w.document.body.kids.find((e) => e.className === 'stage-sound-hint');
    reportMusic({ music: 'stalled', track: 'audio/a.ogg', stalledAt: 2, data: true, press: false });
    assert.ok(!hint() || hint().style.display === 'none', 'no hint while the quick tries run');
    reportMusic({ music: 'stalled', track: 'audio/a.ogg', stalledAt: 2, data: true, press: true });
    assert.equal(hint().style.display, '');
    assert.equal(hint().textContent, 'Click once to start the music again');
    w.press('pointerdown');
    assert.equal(hint().style.display, 'none', 'the press takes it away');
    reportMusic({ music: 'playing', track: 'audio/a.ogg', level: 0.5 });
    assert.equal(hint().style.display, 'none');
  } finally {
    off();
    reportMusic({ music: 'none', press: false });
  }
});
