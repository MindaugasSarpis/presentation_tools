// Modes (stage/modes.js): live | recorded | light | print, the cross-window store, the R / L keys,
// the plates probe and the frame cap. Page-level behaviour (the badge, the keys in a real browser,
// the presenter window) is the venue suite's `recorded-key`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MODES, modeLayer, createModeStore, modeKey, frameSkip, guardSlow, pressMode, probePlates, modeLabel } from '../stage/modes.js';
import { layerNow } from '../stage/recorded.js';
import { createWatchdog } from '../stage/watchdog.js';
import { createHeatMeter } from '../stage/heat.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const none = new Set();

test('modeLayer table', () => {
  assert.deepEqual(MODES, ['live', 'recorded', 'light', 'print']);
  assert.equal(modeLayer({ mode: 'live', base: 'world', hasPlate: true }), 'world');
  assert.equal(modeLayer({ mode: 'recorded', base: 'world', hasPlate: true }), 'plate');
  assert.equal(modeLayer({ mode: 'recorded', base: 'world', hasPlate: false }), 'world-floor');
  assert.equal(modeLayer({ mode: 'light', base: 'world', hasPlate: true }), 'plate');
  assert.equal(modeLayer({ mode: 'light', base: 'world', hasPlate: false }), 'living');
  assert.equal(modeLayer({ mode: 'print', base: 'world', hasPlate: true }), 'still');
  assert.equal(modeLayer({ mode: 'live', base: 'plate', hasPlate: true }), 'plate');
  // a fallback base wins over live and recorded
  assert.equal(modeLayer({ mode: 'recorded', base: 'living', hasPlate: true }), 'living');
  assert.equal(modeLayer({ mode: 'live', base: 'still', hasPlate: false }), 'still');
  assert.equal(modeLayer({ mode: 'nope', base: 'world', hasPlate: true }), 'world');
});

test('layerNow reads the mode when no slide-level reason applies', () => {
  const at = (mode, extra = {}) => layerNow({ base: 'world', slide: 4, mode, plateMissing: none, ...extra });
  assert.equal(at('live'), 'world');
  assert.equal(at(undefined), 'world');
  assert.equal(at('recorded'), 'plate');
  assert.equal(at('recorded', { plateMissing: new Set([4]) }), 'world-floor');
  assert.equal(at('recorded', { plates: false }), 'world-floor');
  assert.equal(at('light'), 'plate');
  assert.equal(at('light', { plateMissing: new Set([4]) }), 'living');
  assert.equal(at('print'), 'still');
  // a slide-level reason still gives the plate; a fallback base stands whatever the mode
  assert.equal(at('live', { recorded: { kind: 'plate' } }), 'plate');
  assert.equal(layerNow({ base: 'still', slide: 4, mode: 'recorded', plateMissing: none }), 'still');
  assert.equal(layerNow({ base: 'plate', slide: 4, mode: 'live', plateMissing: new Set([4]) }), 'living');
});

test('the store survives blocked storage and crosses windows', async () => {
  const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  const a = createModeStore({ storage: blocked }), b = createModeStore({ storage: blocked });
  assert.equal(a.get(), 'live');
  const seen = [];
  b.on((m, why) => seen.push([m, why]));
  a.set('recorded', 'key'); await sleep(20);
  assert.equal(b.get(), 'recorded');
  assert.deepEqual(seen, [['recorded', 'key']]);
  a.close(); b.close();
});

test('a window opened later asks the others and takes their mode', async () => {
  const a = createModeStore({ storage: null });
  a.set('light', 'check');
  const b = createModeStore({ storage: null });
  await sleep(30);
  assert.equal(b.get(), 'light');
  a.close(); b.close();
});

test('storage is the fallback with no channel: written, read once if fresh, never a stale one', () => {
  const mem = new Map();
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) };
  const a = createModeStore({ channel: null, storage });
  a.set('recorded', 'heat');
  assert.match(mem.get('slidev-stage:mode'), /^recorded\|\d+$/);
  assert.equal(createModeStore({ channel: null, storage }).get(), 'recorded');
  mem.set('slidev-stage:mode', `recorded|${Date.now() - 3 * 3600e3}`);
  assert.equal(createModeStore({ channel: null, storage }).get(), 'live');
  mem.set('slidev-stage:mode', 'nonsense');
  assert.equal(createModeStore({ channel: null, storage }).get(), 'live');
});

test('a mode the table does not know is refused; the same mode says nothing', () => {
  const s = createModeStore({ channel: null, storage: null });
  const seen = [];
  const off = s.on((m) => seen.push(m));
  s.set('bogus', 'key'); s.set('live', 'key');
  assert.deepEqual(seen, []);
  s.set('light', 'check'); off(); s.set('live', 'key');
  assert.deepEqual(seen, ['light']);
});

test('the keys: R and L, plain presses, not typing, not C', () => {
  assert.equal(modeKey({ key: 'r' }), 'r'); assert.equal(modeKey({ key: 'R' }), 'r');
  assert.equal(modeKey({ key: 'l' }), 'l'); assert.equal(modeKey({ key: 'L' }), 'l');
  assert.equal(modeKey({ key: 'c' }), null); assert.equal(modeKey({ key: 'C', shiftKey: true }), null);
  assert.equal(modeKey({ key: 'r', ctrlKey: true }), null);
  assert.equal(modeKey({ key: 'r', metaKey: true }), null);
  assert.equal(modeKey({ key: 'l', target: { tagName: 'TEXTAREA' } }), null);
});

test('labels: the defaults, and the deck’s own over them', () => {
  assert.equal(modeLabel('live'), 'Live');
  assert.equal(modeLabel('recorded'), 'Recorded');
  assert.equal(modeLabel('light'), 'Light');
  assert.equal(modeLabel('noPlates'), 'No recordings in this deck');
  assert.equal(modeLabel('recorded', { recorded: 'Įrašas' }), 'Įrašas');
  assert.equal(modeLabel('noPlates', { noPlates: 'Šioje prezentacijoje įrašų nėra' }), 'Šioje prezentacijoje įrašų nėra');
});

test('plates probe: off is none; a release is taken as there; local files answer for themselves', async () => {
  const asked = [];
  const fetchOk = (ok) => async (u, o) => { asked.push([u, o?.method]); return { ok, headers: { get: () => 'video/mp4' } }; };
  assert.equal(await probePlates({ dir: '', total: 5, fetch: fetchOk(true) }), false);
  assert.equal(await probePlates({ dir: 'videos', total: 5, remote: 'https://x/y', fetch: fetchOk(false) }), true);
  assert.equal(asked.length, 0);
  assert.equal(await probePlates({ dir: 'videos', total: 3, base: '/', fetch: fetchOk(false) }), false);
  assert.deepEqual(asked.map((a) => a[0]), ['/videos/01-plate.mp4', '/videos/02-plate.mp4', '/videos/03-plate.mp4']);
  asked.length = 0;
  const second = async (u) => { asked.push(u); return { ok: /02-plate/.test(u), headers: { get: () => 'video/mp4' } }; };
  assert.equal(await probePlates({ dir: 'videos', total: 6, base: '/', fetch: second }), true);
  assert.equal(asked.length, 2, 'stops at the first plate that answers');
  // a server that answers every path with its page is not a plate
  const spa = async () => ({ ok: true, headers: { get: () => 'text/html' } });
  assert.equal(await probePlates({ dir: 'videos', total: 3, base: '/', fetch: spa }), false);
  // a throwing fetch is a no
  assert.equal(await probePlates({ dir: 'videos', total: 2, base: '/', fetch: async () => { throw new Error('offline'); } }), false);
  // from file:// fetch is not asked: each plate is tried as a video until one loads
  const tried = [];
  const loads = async (u) => { tried.push(u); return /02-plate/.test(u); };
  const noFetch = async () => { throw new Error('fetch must not be asked from file://'); };
  assert.equal(await probePlates({ dir: 'videos', total: 6, base: './', fetch: noFetch, fromFile: true, loads }), true);
  assert.deepEqual(tried, ['./videos/01-plate.mp4', './videos/02-plate.mp4']);
  assert.equal(await probePlates({ dir: 'videos', total: 2, base: './', fetch: noFetch, fromFile: true, loads: async () => false }), false);
});

// ---- the frame cap -------------------------------------------------------------------------------
// space.setMaxFps: frames are skipped in the rAF loop, the clock steps by wall time, and the guards
// (watchdog, heat meter) are fed on rendered frames only, with the wall time since the last rendered one.
function runLoop({ seconds, hz = 60, fps = 30, jitter = 0 }) {
  const dog = createWatchdog({ graceS: 0 }), heat = createHeatMeter();
  let lastT = 0, rendered = 0, skipped = 0, verdict = 'ok', heatVerdict = 'ok', maxDt = 0, clock = 0, aliveAt = 0, maxAliveGap = 0;
  for (let i = 1; i <= seconds * hz; i++) {
    const now = i * (1000 / hz) + (jitter ? ((i * 7919) % 5) - 2 : 0) * jitter;
    maxAliveGap = Math.max(maxAliveGap, now - aliveAt); aliveAt = now;   // the loop is alive on every rAF
    if (frameSkip(now - lastT, fps)) { skipped++; continue; }
    const dt = now - lastT; lastT = now; rendered++; maxDt = Math.max(maxDt, dt); clock += dt;
    if (dog.feed(dt, now / 1000) === 'slow') verdict = 'slow';
    if (heat.feed(dt, now / 1000) === 'hot') heatVerdict = 'hot';
  }
  return { rendered, skipped, verdict, heatVerdict, maxDt, clock, maxAliveGap };
}
test('a capped loop skips frames without the guards reading them as slow frames or gaps', () => {
  const r = runLoop({ seconds: 20, fps: 30 });
  assert.ok(Math.abs(r.rendered - 600) <= 2, `rendered ${r.rendered}`);
  assert.ok(r.skipped >= 590);
  assert.equal(r.verdict, 'ok'); assert.equal(r.heatVerdict, 'ok');
  assert.ok(r.maxDt < 40, `the widest fed frame is ${r.maxDt} ms (not a gap)`);
  assert.ok(Math.abs(r.clock - 20000) < 50, 'the clock still steps by wall time');
  assert.ok(r.maxAliveGap < 20, 'the stall guard sees the loop alive on skipped frames too');
  const j = runLoop({ seconds: 20, fps: 30, jitter: 1 });
  assert.equal(j.verdict, 'ok'); assert.ok(j.maxDt < 60, `a vsync that lands early costs one more frame, not a hitch (${j.maxDt} ms)`);
  const off = runLoop({ seconds: 5, fps: null });
  assert.equal(off.skipped, 0);
});

test('the engine wires the cap before its clock and its guards, and setMaxFps / setPost exist', () => {
  const src = read('../stage/space.js');
  const frame = src.slice(src.indexOf('function frame()'));
  const skip = frame.indexOf('frameSkip(');
  assert.ok(skip > 0, 'frame() asks frameSkip');
  assert.ok(frame.indexOf('lastFrameAt = performance.now()') < skip, 'the stall guard’s clock is kept on skipped frames');
  assert.ok(skip < frame.indexOf('const wallDt = getDelta()'), 'skipped frames never step the clock');
  assert.ok(skip < frame.indexOf('dog.feed('), 'skipped frames never reach the watchdog');
  assert.ok(skip < frame.indexOf('heat.feed('), 'skipped frames never reach the heat meter');
  assert.match(src, /setMaxFps\(/); assert.match(src, /setPost\(/);
});

test('the pieces are wired: setup installs the keys, the stage reads the mode, light is a fade', () => {
  assert.match(read('../setup/main.ts'), /installModes\(/);
  const stage = read('../components/Stage.vue');
  assert.match(stage, /mode: mode\.value/);
  assert.match(stage, /setMaxFps/);
  assert.match(read('../../../components/VideoDust.vue'), /stageMode/);
});

test('the frame guard does not read the cap as slow; the guards start afresh when the cap changes', () => {
  assert.equal(guardSlow(30, null), true);          // uncapped, 30 fps is slow
  assert.equal(guardSlow(30, 30), false);           // capped at 30, 30 fps is the cap
  assert.equal(guardSlow(29, 30), false);
  assert.equal(guardSlow(20, 30), true);            // …but 20 under a 30 cap is slow
  assert.equal(guardSlow(50, 60), false); assert.equal(guardSlow(39, 60), true);
  // heat: 130 s live at 60 fps, then capped at 30: without a reset at the change the capped frames read as hot
  const run = (resetAtCap) => {
    const heat = createHeatMeter(); let t = 0, verdict = 'ok';
    for (; t < 130; t += 1 / 60) heat.feed(1000 / 60, t);
    if (resetAtCap) heat.reset(t);
    for (const end = t + 70; t < end; t += 1 / 30) if (heat.feed(1000 / 30, t) === 'hot') verdict = 'hot';
    return verdict;
  };
  assert.equal(run(false), 'hot');
  assert.equal(run(true), 'ok');
  const src = read('../stage/space.js');
  assert.match(src, /setMaxFps\(fps\) \{[\s\S]*?heat\.reset\([\s\S]*?guard\.reset\(\); dog\.reset\(/);
  assert.match(src, /guard\.feed\(wallDt, maxFps(, guardStage)?\)/);   // stage/guard.js judges a window with guardSlow (test/watchdog.test.mjs)
});

test('a reduced-motion world-floor base is a running world: the mode reads it', () => {
  assert.equal(modeLayer({ mode: 'recorded', base: 'world-floor', hasPlate: true }), 'plate');
  assert.equal(modeLayer({ mode: 'light', base: 'world-floor', hasPlate: false }), 'living');
  assert.equal(modeLayer({ mode: 'live', base: 'world-floor', hasPlate: true }), 'world-floor');
  assert.equal(layerNow({ base: 'world-floor', slide: 4, mode: 'recorded', plateMissing: none }), 'plate');
});

test('R: the probe runs once; a later press wins over one made while it ran; repeats are ignored', async () => {
  const store = createModeStore({ channel: null, storage: null });
  let asked = 0, release;
  const gate = new Promise((r) => { release = r; });
  const hasPlates = async () => { asked++; await gate; return true; };
  const a = pressMode('r', { store, hasPlates }), b = pressMode('r', { store, hasPlates });
  release(); await Promise.all([a, b]);
  assert.equal(asked, 1); assert.equal(store.get(), 'recorded');
  // an L pressed while R's probe ran is not overwritten
  const s2 = createModeStore({ channel: null, storage: null });
  let go; const g2 = new Promise((r) => { go = r; });
  const slow = async () => { await g2; return true; };
  const r1 = pressMode('r', { store: s2, hasPlates: slow }), l1 = pressMode('l', { store: s2, hasPlates: slow });
  go(); await Promise.all([r1, l1]);
  assert.equal(s2.get(), 'live');
  assert.equal(modeKey({ key: 'r', repeat: true }), null);
  const none = await pressMode('r', { store: createModeStore({ channel: null, storage: null }), hasPlates: async () => false });
  assert.deepEqual(none, { mode: 'live', noPlates: true });
});

test('the mode survives a reload mid-talk (the tab’s sessionStorage, whatever its age), and a new tab falls back to the 30-minute one', () => {
  const store = () => { const m = new Map(); return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
  const local = store(), tab = store();
  let t = 1_000_000;
  const now = () => t;
  const a = createModeStore({ channel: null, storage: local, session: tab, now });
  a.set('recorded', 'key');
  assert.match(tab.m.get('slidev-stage:mode'), /^recorded\|/);
  t += 3 * 3600e3;   // three hours on: the shared entry is stale, the tab's is not
  assert.equal(createModeStore({ channel: null, storage: local, session: tab, now }).get(), 'recorded');
  // a new tab (its own empty session) gets nothing from a stale shared entry
  assert.equal(createModeStore({ channel: null, storage: local, session: store(), now }).get(), 'live');
  // the tab's own choice wins over a fresh shared one
  const b = createModeStore({ channel: null, storage: local, session: tab, now });
  b.set('live', 'key');
  local.setItem('slidev-stage:mode', `light|${t}`);
  assert.equal(createModeStore({ channel: null, storage: local, session: tab, now }).get(), 'live');
  // a new tab takes the fresh shared one
  assert.equal(createModeStore({ channel: null, storage: local, session: store(), now }).get(), 'light');
  // blocked session storage: the shared fallback still works
  const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  const c = createModeStore({ channel: null, storage: local, session: blocked, now });
  assert.equal(c.get(), 'light');
  assert.doesNotThrow(() => c.set('recorded', 'key'));
});

test('a mode taken from another window is kept for this tab too', async () => {
  const store = () => { const m = new Map(); return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
  const tabA = store(), tabB = store();
  const a = createModeStore({ storage: null, session: tabA }), b = createModeStore({ storage: null, session: tabB });
  a.set('recorded', 'key'); await sleep(20);
  assert.equal(b.get(), 'recorded');
  assert.match(tabB.m.get('slidev-stage:mode') || '', /^recorded\|/);
  a.close(); b.close();
});

test('(Cloudflare review 5) plates probe: an empty list of remotes is no remote, as an empty string was', async () => {
  const asked = [];
  const no = async (u) => { asked.push(u); return { ok: false, headers: { get: () => 'video/mp4' } }; };
  // plateRemotes() gives [] for a deck with no release or platesRelease: false
  assert.equal(await probePlates({ dir: 'videos', total: 2, base: '/', remote: [], fetch: no }), false);
  assert.equal(asked.length, 2, 'the local files were asked, not taken as there');
  assert.equal(await probePlates({ dir: 'videos', total: 2, base: '/', remote: ['', ''], fetch: no }), false);
  assert.equal(await probePlates({ dir: 'videos', total: 2, base: '/', remote: ['https://m.example.org/t/v'], fetch: no }), true);
});
