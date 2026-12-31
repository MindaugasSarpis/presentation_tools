// rc.10, for `visuals render` (the LPPM finale study, docs/visual-engine/finale/finale-study.md §3.8 on
// feat/shot-render): the stage's event log, steps at a world time, and seeded asynchronous builds. The finale's
// crossing was found from a step in the frames' mean luma (up to five frames late in slow motion), its collision was
// started by a 50 ms poll on a fallback timer, and two takes differed (SSIM 0.75 at 3 s) where a build drew its grains
// from Math.random whenever its data came.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

if (typeof globalThis.window === 'undefined') {
  const et = new EventTarget();
  globalThis.window = { dispatchEvent: (e) => et.dispatchEvent(e), addEventListener: (...a) => et.addEventListener(...a), removeEventListener: (...a) => et.removeEventListener(...a) };
}
const { emitEvent, stageEvents, clearEvents, setEventWhere, EVENT } = await import('../stage/event-log.js');
const { setStep, setStepAt, setStepLater, tickSteps, stepper, _resetSteps } = await import('../stage/steps.js');
const { seededRandom, withRandom, objectKey } = await import('../stage/random.js');
const lhcb = await import('../stage/plugins/lhcb.js');
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('emitEvent records { name, world, slide, click, detail }, dispatches slidev-stage:event, and the log clears', () => {
  clearEvents(); _resetSteps();
  setEventWhere(() => ({ slide: 4, click: 1 }));
  const seen = [];
  const on = (e) => seen.push(e.detail);
  window.addEventListener(EVENT, on);
  tickSteps(12.5);
  const a = emitEvent('crossing', { name: 'det' });
  const b = emitEvent('bloom', null, { world: 12.62 });
  window.removeEventListener(EVENT, on);
  assert.deepEqual(a, { name: 'crossing', world: 12.5, slide: 4, click: 1, detail: { name: 'det' } });
  assert.deepEqual(b, { name: 'bloom', world: 12.62, slide: 4, click: 1, detail: null });
  assert.deepEqual(stageEvents(), [a, b]);
  assert.deepEqual(seen, [a, b]);
  clearEvents(); assert.deepEqual(stageEvents(), []);
  setEventWhere(null);
  assert.equal(emitEvent('x').slide, null);
  clearEvents();
});

test('Stage.vue: __stage.events(), cleared when the world is built, a `slide` event at each opening', () => {
  const src = read('../components/Stage.vue');
  assert.match(src, /events: \(\) => stageEvents\(\)/);
  assert.match(src, /async function boot\(\) \{\n  if \(space \|\| staticBg\.value \|\| !canvas\.value\) return\n  clearEvents\(\)/);
  assert.match(src, /emitEvent\('slide', \{ from: was \?\? null \}\)/);
  const idx = read('../index.js');
  for (const k of ['emitEvent', 'stageEvents', 'setStepAt', 'seededRandom', 'withRandom']) assert.match(idx, new RegExp(`\\b${k}\\b,`), k);
});

test('setStepAt: due at a world time, landing on the first frame at or past it and carrying that time', () => {
  _resetSteps();
  const s = stepper('col');
  tickSteps(3);
  const cancel = setStepAt('col', 1, 14.92);
  setStepLater('later', 1, 2);                     // relative: 5
  tickSteps(14.9); assert.equal(s.step, 0);
  tickSteps(14.94);
  assert.equal(s.step, 1); assert.equal(s.at, 14.92, 'the step carries its due time, not the frame’s');
  cancel();
  // a plain step carries none
  setStep('col', 2); assert.equal(s.at, null);
  s.off();
});

test('StageSteps :at schedules steps in world seconds from the slide’s entry, and drops them on leaving', () => {
  const src = read('../components/StageSteps.vue');
  assert.match(src, /at: \{ type: Object, default: \(\) => \(\{\}\) \}/);
  assert.match(src, /later\.push\(setStepLater\(name, step, t\)\)/);
  // scheduled on every entry when no at-click is given (rc.10's rule)
  assert.match(src, /whenEntered\(active, \(\) => \{[^\n]*\n\s+apply\(\)\n\s+const e = atClickEntry\(props\.atClick, \$clicks\.value\)\n\s+armed = e\.armed\n\s+if \(e\.schedule\) schedule\(\)/);
  assert.match(src, /onSlideLeave\(drop\)/);
});

// The detector, built in node from a synthetic .bin (no WebGL: its update runs, its shader does not)
const bin = () => {
  const n = 200, a = new Int16Array(n * 4);
  for (let i = 0; i < n; i++) { a[i * 4] = (i % 7) * 100; a[i * 4 + 1] = (i % 5) * 100; a[i * 4 + 2] = 1000 + i * 90; a[i * 4 + 3] = i % 10; }
  return a.buffer;
};
async function detector(o = {}, rate = () => 1) {
  const made = new Map();
  lhcb.install({ registerBuilder: (t, fn) => made.set(t, fn) });
  const was = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, arrayBuffer: async () => bin() });
  const b = made.get('detector')({ type: 'detector', name: 'det', pos: [0, 0, 0], sweep: 3.5, ...o }, { asset: (s) => s, tier: 0, budget: 300000, rate });
  await new Promise((r) => setTimeout(r, 10));
  globalThis.fetch = was;
  return b;
}

test('the detector emits start, cross (crossing), flyout, bloom, cascade and let-go at the world times its shader uses', async () => {
  clearEvents(); _resetSteps();
  const d = await detector();
  const u = d.group.children[0]?.material?.uniforms;
  assert.ok(u, 'grains built');
  const run = (from, to, dt = 0.02) => { for (let t = from; t <= to + 1e-9; t += dt) { tickSteps(t); d.update(t); } };
  run(0, 1);
  setStepAt('det', 1, 1.234);
  run(1.02, 4);
  setStepAt('det', 2, 5.011);
  run(4.02, 6);
  setStepAt('det', 0, 8.5);
  run(6.02, 9);
  const ev = stageEvents().map((e) => [e.name, +e.world.toFixed(6)]);
  // the front: since / uSweep · uLen; nearest grain aX = z·S = 1.0 · 0.5 = 0.5; first light at d = -0.4
  const bloom = 1.234 + (0.5 - 0.4) / (19.5 * 0.5) * 3.5;
  // flyout: the first frame after the crossing on which the world runs at more than 0.6 (here at once: 1.24)
  assert.deepEqual(ev, [['start', 1.234], ['cross', 1.234], ['crossing', 1.234], ['flyout', 1.24], ['bloom', +bloom.toFixed(6)], ['cascade', 5.011], ['let-go', 8.5]]);
  const st = stageEvents().find((e) => e.name === 'start');
  assert.deepEqual(st.detail, { name: 'det', at: 1.234, cross: 1.234 });
  assert.equal(u.uShowT.value === 1e9 || u.uShowT.value === 1.234, true);
  const cas = stageEvents().find((e) => e.name === 'cascade');
  assert.equal(cas.detail.every, 3.4); assert.equal(cas.detail.name, 'det');
  d.dispose();
  clearEvents(); _resetSteps();
});

test('a detector shown whole (a later step arrived at directly) emits nothing', async () => {
  clearEvents(); _resetSteps();
  const d = await detector();
  tickSteps(1); d.update(1);
  setStep('det', 2); tickSteps(1.02); d.update(1.02);
  assert.deepEqual(stageEvents().map((e) => e.name), []);
  d.dispose(); _resetSteps();
});

test('seeded builds: the same key and seed draw the same; another key or seed, another stream; Math.random put back', () => {
  const a = seededRandom('detector:det:[0,0,0]'), b = seededRandom('detector:det:[0,0,0]'), c = seededRandom('emblem:flag:[0,0,0]');
  const xs = Array.from({ length: 5 }, a), ys = Array.from({ length: 5 }, b), zs = Array.from({ length: 5 }, c);
  assert.deepEqual(xs, ys); assert.notDeepEqual(xs, zs);
  assert.notDeepEqual(Array.from({ length: 5 }, seededRandom('k', 2)), Array.from({ length: 5 }, seededRandom('k', 1)));
  const was = Math.random;
  const got = withRandom(seededRandom('k'), () => [Math.random(), Math.random()]);
  assert.deepEqual(got, Array.from({ length: 2 }, seededRandom('k')));
  assert.equal(Math.random, was);
  assert.throws(() => withRandom(seededRandom('k'), () => { throw new Error('x'); }));
  assert.equal(Math.random, was, 'put back after a throw');
  assert.equal(objectKey('detector', { name: 'det', pos: [1, 2, 3] }), 'detector:det:[1,2,3]');
});

test('the detector’s grains do not depend on when its data came (two builds, Math.random stirred between)', async () => {
  const seedsOf = async () => { const d = await detector(); const s = [...d.group.children[0].geometry.attributes.aSeed.array.slice(0, 20)]; d.dispose(); return s; };
  const one = await seedsOf();
  for (let i = 0; i < 37; i++) Math.random();
  const two = await seedsOf();
  assert.deepEqual(one, two);
  assert.match(read('../stage/space.js'), /random: \(key\) => seededRandom\(key\),\n\s*seeded: \(key, fn\) => withRandom\(seededRandom\(key\), fn\)/);
});

test('flyout waits for the world to run again after a slow-motion crossing', async () => {
  clearEvents(); _resetSteps();
  let rate = 1 / 12;
  const d = await detector({}, () => rate);
  for (let t = 0; t <= 2; t += 0.02) { tickSteps(t); d.update(t); if (t > 1.0 && t < 1.02) setStepAt('det', 1, 1.1); }
  rate = 1;
  tickSteps(2.02); d.update(2.02);
  const ev = Object.fromEntries(stageEvents().map((e) => [e.name, +e.world.toFixed(4)]));
  assert.equal(ev.cross, 1.1); assert.equal(ev.flyout, 2.02);
  d.dispose(); clearEvents(); _resetSteps();
});

test('an object’s own tier: built at it or fuller, whatever the deck’s', async () => {
  const { objectCtx } = await import('../stage/builders.js');
  const deck = { tier: 2, budget: 60000, palette: 1 };
  const rec = { recording: true };
  assert.deepEqual(objectCtx({ tier: 0 }, deck, rec), { tier: 0, budget: 300000, palette: 1 });
  assert.equal(objectCtx({ tier: 3 }, deck, rec), deck, 'a leaner tier than the deck’s: the deck’s');
  assert.equal(objectCtx({}, deck, rec), deck);
  assert.equal(objectCtx({ tier: 'x' }, deck, rec), deck);
  assert.equal(objectCtx({ tier: 0 }, deck, { recording: false }), deck, 'live, the machine\'s tier stands (rc.10 review)');
});

test('under the recorder the world steps once a frame of the take’s, by its frame time, from when the recorder lets it go (rc.10)', () => {
  const src = read('../stage/space.js');
  assert.match(src, /const recStep = globalThis\.__stageMaxDt \? globalThis\.__stageMaxDt \* 1000 : 0;/);
  assert.match(src, /if \(!globalThis\.__stageRecGo\) \{ lastT = t; return 0; \}\n\s*t = recSlot \* recStep;/);
  assert.match(src, /const slot = Math\.floor\(performance\.now\(\) \/ recStep \+ 1e-6\);\n\s*if \(slot === recSlot\) return false;/);
  assert.match(src, /if \(!recTick\(\)\) return;/);
  assert.match(read('../bin/record.mjs'), /if \(t % 100\) await page\.clock\.fastForward\(100 - \(t % 100\)\);\n.*\n\s*await page\.evaluate\(\(\) => \{ globalThis\.__stageRecGo = true; \}\);/);
});
