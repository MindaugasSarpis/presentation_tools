// The check (Shift+C, `?check`): stage/check-run.js scores what StageCheck.vue measured and holds
// every word of it, in English and Lithuanian. The page's behaviour (the overlay in both windows,
// the tone in the audience's) is the venue suite's `check-opens-on-key`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { scoreCheck, STRINGS, heaviestSlide, checkInAddress, checkKey, median, checkStrings, gpuShort, recommendText, CHECK_CHANNEL } from '../stage/check-run.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('a fast GPU on the web: live, tier as probed', () => {
  const r = scoreCheck({ gl: { webgl2: true, tier: 1 }, frames: Array(300).fill(14), tone: 'heard', clips: { bytesPerS: 8e6, local: false }, screen: { width: 1920, height: 1080, hz: 60 }, hasPlates: true });
  assert.equal(r.recommend, 'live'); assert.equal(r.tier, 1); assert.ok(r.lines.every((l) => l.status === 'ok'));
});
test('a slow GPU with plates: recorded; without plates: light', () => {
  const base = { gl: { webgl2: true, tier: 0 }, frames: Array(300).fill(60), tone: 'heard', clips: { bytesPerS: null, local: true }, screen: { width: 1920, height: 1080, hz: 60 } };
  assert.equal(scoreCheck({ ...base, hasPlates: true }).recommend, 'recorded');
  assert.equal(scoreCheck({ ...base, hasPlates: false }).recommend, 'light');
});
test('no WebGL2 never recommends live', () => {
  assert.notEqual(scoreCheck({ gl: { webgl2: false }, frames: [], tone: 'skipped', clips: { bytesPerS: null, local: true }, screen: { width: 1366, height: 768, hz: 60 }, hasPlates: true }).recommend, 'live');
});
test('the tone not heard fails the sound line', () => {
  const r = scoreCheck({ gl: { webgl2: true, tier: 0 }, frames: Array(300).fill(14), tone: 'not-heard', clips: { bytesPerS: 8e6, local: false }, screen: { width: 1920, height: 1080, hz: 60 }, hasPlates: true });
  assert.equal(r.lines.find((l) => l.key === 'sound').status, 'failed');
});
test('every string exists in both languages', () => { assert.deepEqual(Object.keys(STRINGS.lt).sort(), Object.keys(STRINGS.en).sort()); });

// ---- beyond the brief's five ---------------------------------------------------------------
const ok = { gl: { webgl2: true, tier: 0, float: true }, frames: Array(300).fill(14), tone: 'heard', clips: { bytesPerS: 8e6, local: false }, screen: { width: 1920, height: 1080, hz: 60 }, hasPlates: true };

test('the lines: five, in order, each with a status and a text', () => {
  const r = scoreCheck(ok);
  assert.deepEqual(r.lines.map((l) => l.key), ['gpu', 'speed', 'sound', 'clips', 'screen']);
  for (const l of r.lines) { assert.ok(['ok', 'weak', 'failed'].includes(l.status)); assert.ok(l.text.length > 0); }
});

test('the frame-time thresholds: 20 ms live as probed, 40 ms live one tier down, beyond that no live', () => {
  const at = (ms, tier = 1, hasPlates = true) => scoreCheck({ ...ok, gl: { webgl2: true, tier }, frames: Array(100).fill(ms), hasPlates });
  assert.deepEqual([at(20).recommend, at(20).tier], ['live', 1]);
  assert.deepEqual([at(21).recommend, at(21).tier], ['live', 2]);
  assert.deepEqual([at(40).recommend, at(40).tier], ['live', 2]);
  assert.equal(at(40).lines.find((l) => l.key === 'speed').status, 'weak');
  assert.equal(at(41).recommend, 'recorded');
  assert.equal(at(41, 1, false).recommend, 'light');
  assert.equal(at(41).lines.find((l) => l.key === 'speed').status, 'failed');
  // one tier down from the floor is still the floor
  assert.equal(at(30, 3).tier, 3);
  // the median, not the mean: a few long frames (the flight's first) do not decide
  assert.equal(scoreCheck({ ...ok, frames: [...Array(90).fill(15), ...Array(10).fill(300)] }).recommend, 'live');
});

test('no frames (the world did not run) is not live, and says so', () => {
  const r = scoreCheck({ ...ok, frames: [] });
  assert.equal(r.recommend, 'recorded');
  assert.equal(r.lines.find((l) => l.key === 'speed').status, 'failed');
  assert.equal(scoreCheck({ ...ok, frames: [], hasPlates: false }).recommend, 'light');
});

test('WebGL2 without float targets is no world either', () => {
  const r = scoreCheck({ ...ok, gl: { webgl2: true, float: false, halfFloat: false, tier: 0 } });
  assert.notEqual(r.recommend, 'live');
  assert.equal(r.lines.find((l) => l.key === 'gpu').status, 'failed');
  const none = scoreCheck({ ...ok, gl: { webgl2: false }, frames: [] });
  assert.equal(none.lines.find((l) => l.key === 'gpu').status, 'failed');
  assert.equal(none.tier, 3);
});

test('a software renderer is a weak GPU line', () => {
  const r = scoreCheck({ ...ok, gl: { webgl2: true, tier: 0, gpu: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)' } });
  assert.equal(r.lines.find((l) => l.key === 'gpu').status, 'weak');
});

test('the sound line names the output, and the not-heard text says what to do', () => {
  const r = scoreCheck({ ...ok, tone: 'not-heard', output: 'HDMI (Intel Display Audio)' });
  const s = r.lines.find((l) => l.key === 'sound');
  assert.match(s.text, /HDMI \(Intel Display Audio\)/);
  assert.match(s.text, /check the sound output, then press Shift\+C again/);
  assert.match(scoreCheck({ ...ok, tone: 'heard' }).lines.find((l) => l.key === 'sound').text, /system default/);
  assert.equal(scoreCheck({ ...ok, tone: 'skipped' }).lines.find((l) => l.key === 'sound').status, 'weak');
  // the tone does not decide the mode: the world does
  assert.equal(r.recommend, 'live');
});

test('clips: local files are ok, slow or unreachable on the web is weak with the zip', () => {
  assert.equal(scoreCheck({ ...ok, clips: { bytesPerS: null, local: true } }).lines.find((l) => l.key === 'clips').status, 'ok');
  const slow = scoreCheck({ ...ok, clips: { bytesPerS: 1.4e6, local: false } }).lines.find((l) => l.key === 'clips');
  assert.equal(slow.status, 'weak'); assert.match(slow.text, /zip/);
  assert.equal(scoreCheck({ ...ok, clips: { bytesPerS: 1.5e6, local: false } }).lines.find((l) => l.key === 'clips').status, 'ok');
  const none = scoreCheck({ ...ok, clips: { bytesPerS: null, local: false } }).lines.find((l) => l.key === 'clips');
  assert.equal(none.status, 'weak'); assert.match(none.text, /zip/);
});

test('the screen line: ok at 1920 × 1080 or more, smaller says what the deck is made for; under 50 Hz weak', () => {
  const s = (screen, lang = 'en') => scoreCheck({ ...ok, screen, lang }).lines.find((l) => l.key === 'screen');
  assert.equal(s({ width: 1920, height: 1080, hz: 60 }).status, 'ok');
  assert.equal(s({ width: 1920, height: 1080, hz: 60 }).text, '1920 × 1080, 60 Hz');
  assert.equal(s({ width: 3840, height: 2160, hz: 60 }).status, 'ok');
  for (const small of [{ width: 1366, height: 768, hz: 60 }, { width: 1280, height: 720, hz: 60 }, { width: 1920, height: 1000, hz: 60 }]) assert.equal(s(small).status, 'weak', JSON.stringify(small));
  assert.equal(s({ width: 1366, height: 768, hz: 60 }).text, '1366 × 768, 60 Hz — the deck is made for 1920 × 1080');
  assert.equal(s({ width: 1366, height: 768, hz: 60 }, 'lt').text, '1366 × 768, 60\u00a0Hz – pranešimas sukurtas 1920 × 1080 ekranui');
  assert.equal(s({ width: 1366, height: 768, hz: null }).text, '1366 × 768 — the deck is made for 1920 × 1080');
  assert.equal(s({ width: 1920, height: 1080, hz: 30 }).status, 'weak');
  assert.equal(s({ width: 1920, height: 1080, hz: 30 }).text, '1920 × 1080, 30 Hz');
});

test('Lithuanian: the lines in Lithuanian, decimals with a comma, no English left', () => {
  const r = scoreCheck({ ...ok, lang: 'lt', frames: Array(10).fill(14.5), clips: { bytesPerS: 2.25e6, local: false }, tone: 'not-heard' });
  const speed = r.lines.find((l) => l.key === 'speed').text;
  assert.match(speed, /14,5 ms/);
  assert.match(r.lines.find((l) => l.key === 'clips').text, /2,3 MB\/s/);
  assert.match(r.lines.find((l) => l.key === 'sound').text, /C/);
  for (const l of r.lines) assert.doesNotMatch(l.text, /\b(the|and|frame|heard|check)\b/i, l.text);
});

test('the strings: no emoji, no straight quotes in Lithuanian, plain words', () => {
  for (const lang of ['en', 'lt']) for (const [k, v] of Object.entries(STRINGS[lang])) {
    assert.equal(typeof v, 'string', `${lang}.${k}`);
    assert.doesNotMatch(v, /\p{Extended_Pictographic}/u, `${lang}.${k}`);
    assert.doesNotMatch(v, /!/, `${lang}.${k}`);
  }
  for (const [k, v] of Object.entries(STRINGS.lt)) assert.doesNotMatch(v, /"/, `lt.${k}`);
  assert.equal(STRINGS.lt.title, 'Patikra');
  assert.equal(STRINGS.lt.question, 'Girdite abu? Y – taip, 1 – tik pirmą, 2 – tik antrą, N – nė vieno');
  // an unknown language is English; a deck's mode labels win for the mode names
  assert.equal(checkStrings('fr').title, STRINGS.en.title);
  assert.equal(checkStrings('lt', { recorded: 'Įrašas' }).recorded, 'Įrašas');
});

test('the texts, whole: each unit once', () => {
  const r = scoreCheck({ ...ok, gl: { webgl2: true, tier: 0, gpu: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002503) Direct3D11 vs_5_0 ps_5_0, D3D11)' }, frames: Array(10).fill(16.7), clips: { bytesPerS: 1.2e6, local: false } });
  const t = Object.fromEntries(r.lines.map((l) => [l.key, l.text]));
  assert.equal(t.gpu, 'WebGL2 · NVIDIA GeForce RTX 3060');
  assert.equal(t.speed, '16.7 ms per frame at full quality');
  assert.equal(t.sound, 'Heard on system default');
  assert.equal(t.clips, '1.2 MB/s: slow, use the zip');
  assert.equal(t.screen, '1920 × 1080, 60 Hz');
  const lt = Object.fromEntries(scoreCheck({ ...ok, lang: 'lt', frames: Array(10).fill(16.7), clips: { bytesPerS: 8e6, local: false } }).lines.map((l) => [l.key, l.text]));
  assert.equal(lt.speed, '16,7\u00a0ms vienam kadrui, pilna kokybė');
  assert.equal(lt.sound, 'Girdimas per numatytąją sistemos išvestį');
  assert.equal(lt.clips, '8\u00a0MB/s');
  assert.equal(lt.screen, '1920 × 1080, 60\u00a0Hz');
});

test('the GPU name without ANGLE\'s wrapping', () => {
  assert.equal(gpuShort('ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00005917) Direct3D11 vs_5_0 ps_5_0, D3D11)'), 'Intel(R) UHD Graphics 620');
  assert.equal(gpuShort('ANGLE (Microsoft Corporation, D3D12 (NVIDIA GeForce RTX 5080), OpenGL 4.6)'), 'NVIDIA GeForce RTX 5080');
  assert.equal(gpuShort('Apple GPU'), 'Apple GPU');
  assert.equal(gpuShort(''), '');
  // the software check reads the whole name
  const sw = scoreCheck({ ...ok, gl: { webgl2: true, tier: 0, gpu: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)' } });
  assert.equal(sw.lines[0].status, 'weak');
});

test('the tone the browser held (a suspended context): weak, says what to do, no Y/N', () => {
  const s = scoreCheck({ ...ok, tone: 'blocked' }).lines.find((l) => l.key === 'sound');
  assert.equal(s.status, 'weak');
  assert.equal(s.text, 'The browser holds the sound: press a key in the projected window, then Shift+C');
  assert.match(scoreCheck({ ...ok, lang: 'lt', tone: 'blocked' }).lines.find((l) => l.key === 'sound').text, /Shift\+C$/);
});

test('the frame guard stepping in during the render: the one-step-lighter band', () => {
  const r = scoreCheck({ ...ok, gl: { webgl2: true, tier: 1 }, frames: Array(100).fill(15), guardStepped: true });
  assert.equal(r.recommend, 'live'); assert.equal(r.tier, 2);
  const sp = r.lines.find((l) => l.key === 'speed');
  assert.equal(sp.status, 'weak');
  assert.equal(sp.text, '15 ms per frame at step 1 of 3, after the frame guard lowered the resolution: one step lighter');
  // slower than 40 ms stays slow
  assert.equal(scoreCheck({ ...ok, frames: Array(100).fill(50), guardStepped: true }).recommend, 'recorded');
});

test('the recommended tier is never above the tier measured', () => {
  for (const t of [0, 1, 2, 3]) for (const ms of [10, 30]) {
    const r = scoreCheck({ ...ok, gl: { webgl2: true, tier: t }, frames: Array(50).fill(ms) });
    assert.ok(r.tier >= t, `measured at ${t}, ${ms} ms: ${r.tier}`);
  }
  assert.equal(scoreCheck({ ...ok, gl: { webgl2: true, tier: 2 }, frames: Array(50).fill(12) }).lines.find((l) => l.key === 'speed').text, '12 ms per frame at step 2 of 3');
});

test('clips: the clip host refused a timed read, the deck\'s own server answered; offline', () => {
  const site = scoreCheck({ ...ok, clips: { bytesPerS: 9e6, local: false, via: 'site' } }).lines.find((l) => l.key === 'clips');
  assert.equal(site.status, 'ok'); assert.doesNotMatch(site.text, /zip/); assert.match(site.text, /^9 MB\/s from the deck’s own server/);
  const slow = scoreCheck({ ...ok, clips: { bytesPerS: 1e6, local: false, via: 'site' } }).lines.find((l) => l.key === 'clips');
  assert.equal(slow.status, 'weak'); assert.match(slow.text, /zip/);
  const off = scoreCheck({ ...ok, clips: { bytesPerS: null, local: false, offline: true } }).lines.find((l) => l.key === 'clips');
  assert.equal(off.status, 'weak'); assert.equal(off.text, 'Offline: use the zip');
});

test('the recommendation in words, no tier numbers', () => {
  const S = checkStrings('en'), L = checkStrings('lt');
  assert.equal(recommendText({ recommend: 'live', tier: 0 }, S), 'Recommended: Live, full quality');
  assert.equal(recommendText({ recommend: 'live', tier: 2 }, S), 'Recommended: Live, lighter (step 2 of 3)');
  assert.equal(recommendText({ recommend: 'recorded', tier: 3 }, S), 'Recommended: Recorded');
  assert.equal(recommendText({ recommend: 'light', tier: 3 }, S), 'Recommended: Light');
  assert.equal(recommendText({ recommend: 'live', tier: 0 }, L), 'Rekomenduojama: Gyvai, pilna kokybė');
  assert.equal(recommendText({ recommend: 'live', tier: 1 }, L), 'Rekomenduojama: Gyvai, lengvesnė (pakopa 1 iš 3)');
  assert.doesNotMatch(recommendText({ recommend: 'live', tier: 1 }, S), /tier/);
});

test('the median', () => {
  assert.equal(median([]), null);
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 3, 2]), 2.5);
});

test('the heaviest slide: the most declared grains at the station a slide stands at, carried forward', () => {
  const space = {
    poses: { far: { station: 'ring' } },
    stations: [
      { id: 'hero', objects: [{ type: 'constellation' }] },
      { id: 'galaxy', objects: [{ type: 'galaxy', grains: 120000 }] },
      { id: 'ring', objects: [{ type: 'mine', grains: 200000 }] },
    ],
  };
  // slide 1 hero, 2 galaxy, 3 (no space: still galaxy), 4 far → ring
  assert.equal(heaviestSlide(space, [{ at: 'hero' }, { at: 'galaxy' }, null, { at: 'far' }]), 4);
  assert.equal(heaviestSlide(space, [{ at: 'hero' }, { at: 'galaxy' }, null]), 2);
  // nothing declares grains: null (the caller uses the current slide)
  assert.equal(heaviestSlide({ stations: [{ id: 'a', objects: [{ type: 'mine' }] }] }, [{ at: 'a' }]), null);
  assert.equal(heaviestSlide(null, [{ at: 'a' }]), null);
});

test('?check in the address, before or after the #', () => {
  assert.equal(checkInAddress({ search: '?check', hash: '' }), true);
  assert.equal(checkInAddress({ search: '', hash: '#/3?check=1' }), true);
  assert.equal(checkInAddress({ search: '?stage-debug', hash: '#/3' }), false);
  assert.equal(checkInAddress({ search: '?checked', hash: '' }), false);
  assert.equal(checkInAddress({ search: '?check=0', hash: '' }), false);
  assert.equal(checkInAddress(null), false);
});

test('the keys: Shift+C opens (never plain c), the answers and choices by phase', () => {
  const k = (key, extra = {}) => ({ key, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, repeat: false, target: null, ...extra });
  assert.equal(checkKey(k('C', { shiftKey: true }), 'closed'), 'open');
  assert.equal(checkKey(k('c'), 'closed'), null);
  assert.equal(checkKey(k('c', { shiftKey: true }), 'closed'), 'open');   // Caps Lock on: Shift+C reads 'c'
  assert.equal(checkKey(k('C', { shiftKey: true, ctrlKey: true }), 'closed'), null);
  assert.equal(checkKey(k('C', { shiftKey: true, repeat: true }), 'closed'), null);
  assert.equal(checkKey(k('C', { shiftKey: true, target: { tagName: 'TEXTAREA' } }), 'closed'), null);
  assert.equal(checkKey(k('y'), 'closed'), null);
  assert.equal(checkKey(k('y'), 'tone'), 'heard');
  assert.equal(checkKey(k('N'), 'tone'), 'not-heard');
  assert.equal(checkKey(k('1'), 'tone'), 'music-only');
  assert.equal(checkKey(k('2'), 'tone'), 'effects-only');
  assert.equal(checkKey(k('3'), 'tone'), 'swallow');
  assert.equal(checkKey(k('Enter'), 'result'), 'accept');
  assert.equal(checkKey(k('1'), 'result'), 'live');
  assert.equal(checkKey(k('2'), 'result'), 'recorded');
  assert.equal(checkKey(k('3'), 'result'), 'light');
  assert.equal(checkKey(k('Enter'), 'ready'), 'start');
  assert.equal(checkKey(k('1'), 'measuring'), 'swallow');
  for (const ph of ['ready', 'measuring', 'tone', 'result']) assert.equal(checkKey(k('Escape'), ph), 'close');
  // a slide key closes it and goes on to the deck; a modifier alone does nothing
  assert.equal(checkKey(k('ArrowRight'), 'result'), 'pass');
  assert.equal(checkKey(k('Shift', { shiftKey: true }), 'result'), null);
  // Shift+C while it is open runs it again
  assert.equal(checkKey(k('C', { shiftKey: true }), 'result'), 'open');
  assert.equal(CHECK_CHANNEL, 'slidev-stage:check');
});

// ---- the wiring ----------------------------------------------------------------------------
test('Stage.vue mounts the check and keeps the probed tier for L and the check (Task 7 carried ruling)', () => {
  const src = read('../components/Stage.vue');
  assert.match(src, /import StageCheck from '\.\/StageCheck\.vue'/);
  assert.match(src, /<StageCheck\b/);
  assert.match(src, /CFG\.check/);
  assert.match(src, /let probedTier = null/);
  assert.match(src, /tierFromMode = false/);
  // every non-mode step clears the flag: a slow or a stall, a heat step, a lost context
  for (const fn of ['onSlow', 'onHeat', 'onContextLost']) {
    const body = src.slice(src.indexOf(`${fn === 'onContextLost' ? 'const onContextLost' : `function ${fn}`}`));
    assert.match(body.slice(0, 1600), /tierFromMode = false/, fn);
  }
  // the 'mode' road rebuilds at its target, not one step on
  assert.match(src, /status\.reason === 'mode' && modeTarget != null \? modeTarget/);
  // L builds again the tier the world had before the mode floored it (a tier the machine lowered before R stays),
  // the probed tier for a deck that booted in recorded; the check measures that same tier
  assert.match(src, /function floorForRecorded\(\) \{[\s\S]{0,120}const was = tier\n  if \(retier\(MAX_TIER\)\) \{ tierFromMode = true; liveTier = was \}/);
  assert.match(src, /if \(tierFromMode && liveTier != null\) \{ tierFromMode = false; retier\(liveTier\) \}/);
  assert.doesNotMatch(src, /retier\(probedTier\)/);
  assert.match(src, /if \(first\) \{ tierFromMode = true; liveTier = probedTier \}/);
  assert.match(src, /if \(tierFromMode && liveTier != null && liveTier < tier\)/);
  const types = read('../stage/types.js');
  assert.match(types, /STAGE_KEYS = \[[^\]]*'check'/);
});

test('rc.10: the music\'s tone beside the effects\': one heard, the other not, or the music refused, each says what to do', () => {
  const line = (tone, lang = 'en') => scoreCheck({ ...ok, tone, output: 'HDMI', lang }).lines.find((l) => l.key === 'sound');
  assert.equal(line('heard').status, 'ok');
  assert.equal(line('music-only').status, 'weak');
  assert.match(line('music-only').text, /^Music heard, effects not, on HDMI: .*Shift\+C$/);
  assert.equal(line('effects-only').status, 'failed');
  assert.match(line('effects-only').text, /^Effects heard, music not, on HDMI/);
  assert.equal(line('music-refused').status, 'weak');
  assert.match(line('music-refused').text, /refused the music: click once in the projected window/);
  for (const t of ['music-only', 'effects-only', 'music-refused']) assert.match(line(t, 'lt').text, /Shift\+C$/);
  // the tones do not decide the mode
  assert.equal(scoreCheck({ ...ok, tone: 'effects-only' }).recommend, scoreCheck({ ...ok, tone: 'heard' }).recommend);
});
