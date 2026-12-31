// cosmos: the web's grains are the same for the same fields (pinned), spread as the talk's review left them, and
// the builder's steps, fades, hand-over at the pose, flare and tiers. No browser, no GPU (the frames are
// `visuals shot cosmos`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
import { ROOT } from '../lib/manifest.mjs';
import { cosmicWeb, paletteSample, fields, mulberry, DEFAULTS, spacingIn, MAX_NODES } from '../cosmos/layout.js';
import { powFindings } from '../lib/shader-lint.mjs';

const url = (p) => pathToFileURL(join(ROOT, p)).href;
register(url('test/helpers/stage-hooks.mjs'), { data: { stub: url('test/helpers/stage-stub.mjs'), three: import.meta.resolve('three') } });
const { install, VERSION, flare, tierGrains, webPoints, SHARE } = await import('../cosmos/builder.js');
const { setStep, resetSteps } = await import('./helpers/stage-stub.mjs');
const { PerspectiveCamera, Vector3 } = await import('three');

const meta = JSON.parse(readFileSync(join(ROOT, 'cosmos', 'visual.json'), 'utf8'));
const sha = (...arrays) => { const h = createHash('sha256'); for (const a of arrays) h.update(new Uint8Array(a.buffer, a.byteOffset, a.byteLength)); return h.digest('hex'); };
const builder = () => { let reg = null; install((type, build, opts) => { reg = { type, build, opts }; }); return reg; };

test('cosmos: the manifest, the version and the registration', () => {
  assert.equal(VERSION, meta.version);
  const reg = builder();
  assert.equal(reg.type, 'cosmos');
  assert.deepEqual(reg.opts, { fields: ['pos'] }, 'a deck must give a place, nothing more');
  assert.deepEqual(meta.builders, ['cosmos']);
  assert.equal(meta.steps.cosmos, 2, 'the preview shows it whole');
  // no talk in the defaults: no picture, the pose at the object's own place
  assert.equal(meta.object.src, undefined);
  assert.deepEqual(meta.object.pose.at, [0, 0, 0]);
});

test('cosmos: the same web for the same fields, and another for another seed', () => {
  const s = paletteSample();
  const a = cosmicWeb(s, { n: 40000 }), b = cosmicWeb(paletteSample(), { n: 40000 });
  assert.equal(a.n, 40000);
  assert.equal(sha(a.pos, a.col, a.size, a.seed, a.kind, a.dist), sha(b.pos, b.col, b.size, b.seed, b.kind, b.dist));
  // pinned: an edit of layout.js that moves a grain is a new version, with new goldens. At the lift (31 Dec 2026)
  // these were MasterTalk's buildCosmos grains bit for bit (280 000 of them compared, every array)
  assert.equal(sha(a.pos, a.col, a.size, a.seed, a.kind, a.dist), PIN);
  const c = cosmicWeb(s, { n: 40000, seed: 8 });
  assert.notEqual(sha(c.pos), sha(a.pos));
  // the generator is the talk's: mulberry32's first values for seed 7
  const r = mulberry(7);
  assert.deepEqual([r(), r(), r()].map((x) => x.toFixed(6)), MULBERRY7);
});
const PIN = '174c6c10e63733e9dd4481a4eebf1cbb22d0afb1602e3d63dfe419a5acc753b7';
const MULBERRY7 = ['0.011705', '0.061958', '0.976908'];

test('cosmos: a lattice of nodes inside the box, every grain a kind, its distance from the hub', () => {
  const w = cosmicWeb(paletteSample(), { n: 60000 });
  const cells = DEFAULTS.box.map(([a, b]) => Math.round((b - a) / DEFAULTS.spacing));
  assert.ok(w.nodes > 0.9 * cells[0] * cells[1] * cells[2] && w.nodes <= cells[0] * cells[1] * cells[2] + 1, `${w.nodes} nodes`);
  assert.ok(w.strands > w.nodes, 'more strands than nodes: a web, not a tree of twos');
  const kinds = { 1: 0, 0.35: 0, 0: 0 };
  let far = 0;
  for (let k = 0; k < w.n; k++) {
    const kd = Math.round(w.kind[k] * 100) / 100;
    assert.ok(kd in kinds, `kind ${kd}`); kinds[kd]++;
    const d = Math.hypot(w.pos[k * 3] - DEFAULTS.hub[0], w.pos[k * 3 + 1] - DEFAULTS.hub[1], w.pos[k * 3 + 2] - DEFAULTS.hub[2]);
    assert.ok(Math.abs(d - w.dist[k]) < 1e-3);
    far = Math.max(far, d);
    assert.ok(w.seed[k] >= 0 && w.seed[k] < 1 && w.size[k] > 0);
    for (let q = 0; q < 3; q++) assert.ok(w.col[k * 3 + q] >= 0 && w.col[k * 3 + q] <= 1);
  }
  // strands 52 % and knots 18 % (kind 1), haze 20 % (0.35), the rest warm gas (0)
  assert.equal(kinds[1], Math.round(60000 * 0.52) + Math.round(60000 * 0.18));
  assert.equal(kinds[0.35], Math.round(60000 * 0.2));
  assert.equal(kinds[0], 60000 - kinds[1] - kinds[0.35]);
  assert.ok(far > 100 && far < 260, `the farthest grain ${far.toFixed(0)} units from the hub`);
});

test('cosmos: no bulge at the hub (the talk\'s review of 7 Dec 2026)', () => {
  // the grains within 20 units of the hub against those round ordinary inner nodes of the lattice's mean mass: the
  // talk measured 1.02–1.07x after its fix (1.83x within 5 units before); here the count round the hub must stay
  // within a factor 1.6 of the median round 40 random places on strands
  const w = cosmicWeb(paletteSample(), { n: 120000 });
  const within = (c, R) => { let m = 0; for (let k = 0; k < w.n; k++) if (Math.hypot(w.pos[k * 3] - c[0], w.pos[k * 3 + 1] - c[1], w.pos[k * 3 + 2] - c[2]) < R) m++; return m; };
  const hubCount = within(DEFAULTS.hub, 20);
  const r = mulberry(3), counts = [];
  for (let i = 0; i < 40; i++) {
    const k = Math.floor(r() * w.n), c = [w.pos[k * 3], w.pos[k * 3 + 1], w.pos[k * 3 + 2]];
    // inner places only: a place near the box's wall has fewer neighbours
    if (DEFAULTS.box.every(([a, b], q) => c[q] > a + 30 && c[q] < b - 30)) counts.push(within(c, 20));
  }
  counts.sort((a, b) => a - b);
  const median = counts[counts.length >> 1];
  assert.ok(counts.length >= 8, `${counts.length} inner places`);
  assert.ok(hubCount < 1.6 * median && hubCount > median / 2.5, `the hub ${hubCount}, the median place ${median}`);
});

test('cosmos: a palette in place of a picture, and a picture\'s colours split cool and warm', () => {
  const d = paletteSample();
  let warm = 0; for (let k = 0; k < d.n; k++) if (d.col[k * 3] > d.col[k * 3 + 2] * 1.05) warm++;
  assert.equal(warm, d.n / 5, 'a fifth warm');
  const p = paletteSample(['#ff0000', '#0000ff', 'not a colour']);
  assert.ok(p.col[0] > 0.5 && p.col[2] === 0 && p.col[3] === 0 && p.col[5] > 0.5, 'the two colours in turn, the slip left out');
  // a sample with no warm colour: the gas takes the cool ones (no throw, every grain drawn)
  const w = cosmicWeb(paletteSample(['#8fb0ff']), { n: 5000 });
  assert.equal(w.n, 5000);
  for (let k = 0; k < w.n; k++) assert.ok(w.col[k * 3 + 2] >= w.col[k * 3], 'blue throughout');
});

test('cosmos: a deck\'s slips take the defaults', () => {
  const f = fields({ pose: { at: [1, 2], dist: 'far', yaw: 10 }, box: [[0, 1], [2, 1], [0, 1]], n: 5e9, size: null, hub: 'x', flare: { speed: 0 }, leave: null, src: 7 }, meta.object);
  assert.deepEqual(f.pose, { at: [0, 0, 0], dist: 18, yaw: 10, pitch: 0 });
  assert.deepEqual(f.box, meta.object.box);
  assert.equal(f.n, 600000); assert.equal(f.size, meta.object.size); assert.deepEqual(f.hub, meta.object.hub);
  assert.equal(f.flare.speed, 0.1); assert.deepEqual(f.leave, meta.object.leave); assert.equal(f.src, null);
  assert.equal(f.name, 'cosmos');
});

test('cosmos: tiers draw 1, 0.7, 0.4, 0.25 of n, never over the tier\'s budget', () => {
  assert.deepEqual(SHARE, [1, 0.7, 0.4, 0.25]);
  assert.equal(tierGrains(280000, 0, 300000).n, 280000);
  assert.equal(tierGrains(280000, 1, 160000).n, 160000);
  assert.equal(tierGrains(280000, 2, 60000).n, 60000);
  assert.equal(tierGrains(280000, 3, 30000).n, 30000);
  assert.equal(tierGrains(100000, 1, 160000).n, 70000, 'under the budget: the tier\'s share');
  assert.equal(tierGrains(100000, 9).n, 25000, 'a tier past the last is the last');
});

test('cosmos: the steps, the fades and the hand-over at the pose', () => {
  resetSteps();
  const reg = builder();
  const obj = reg.build({ type: 'cosmos', pos: [10, 0, -5], n: 6000 }, { tier: 0 });
  const pts = obj.group.children[0], u = pts.material.uniforms;
  assert.deepEqual(obj.group.position.toArray(), [10, 0, -5]);
  assert.equal(obj.group.userData.grains, 6000);
  assert.equal(pts.geometry.getAttribute('position').count, 6000);
  // hidden until a step shows it
  // and the first three frames draw it with nothing on screen (compile and upload before a hand-over, not on it)
  obj.update(0);
  assert.equal(u.uFade.value, 0); assert.equal(pts.visible, true, 'the warm-up frames are drawn');
  obj.update(0.3); obj.update(0.6); obj.update(1);
  assert.equal(u.uFade.value, 0); assert.equal(pts.visible, false); assert.equal(obj.api.busy(), false);
  // step 2 from hidden: in over 1.5 s
  setStep('cosmos', 2);
  obj.update(1.0); obj.update(1.2); obj.update(1.4); obj.update(1.6); obj.update(1.75);
  assert.ok(u.uFade.value > 0.2 && u.uFade.value < 0.8, `half way ${u.uFade.value}`); assert.ok(obj.api.busy()); assert.ok(pts.visible);
  for (let t = 1.9; t < 3.2; t += 0.2) obj.update(t);
  assert.equal(u.uFade.value, 1); assert.equal(obj.api.busy(), false);
  // the hand-over (step 1): nothing at the pose, whole once the camera has left it
  obj.group.updateMatrixWorld(true);
  const cam = new PerspectiveCamera(50, 16 / 9, 0.1, 400);
  const at = (x, y, z, look) => { cam.position.set(x, y, z); cam.lookAt(new Vector3(...look)); cam.updateMatrixWorld(); pts.onBeforeRender({ getRenderTarget: () => ({ height: 900 }) }, null, cam); return u.uAway.value; };
  assert.equal(at(10, 0, 13, [10, 0, -5]), 1, 'step 2: whole wherever the camera stands');
  setStep('cosmos', 1); obj.update(3.3);
  assert.equal(u.uFade.value, 1, 'step 1: there at once');
  assert.ok(at(10, 0, 13, [10, 0, -5]) < 1e-6, 'at the pose (the object\'s place + 18 back): hidden');
  const part = at(10, 0, 10, [10, 0, -5]);
  assert.ok(part > 0.2 && part < 0.8, `3 of 6 units in: ${part}`);
  assert.equal(at(10, 0, 5, [10, 0, -5]), 1, '8 units in: whole');
  assert.equal(at(10, 0, 13, [14, 0, -5]), 1, 'turned 0.22 rad away at the pose: whole');
  assert.equal(u.uView.value, 1, 'the frame scale from the target drawn (900 high)');
  // step 0: out over 1 s
  setStep('cosmos', 0);
  obj.update(3.5); obj.update(3.7); obj.update(3.9);
  assert.ok(u.uFade.value > 0 && u.uFade.value < 1);
  for (let t = 4.1; t < 5.0; t += 0.2) obj.update(t);
  assert.equal(u.uFade.value, 0); assert.equal(pts.visible, false);
  obj.dispose();
});

test('cosmos: a flare by name, by the bus and for every cosmos; it ends', () => {
  resetSteps();
  const reg = builder();
  setStep('a', 2); setStep('b', 2);
  const A = reg.build({ type: 'cosmos', name: 'a', pos: [0, 0, 0], n: 4000 }, {}), B = reg.build({ type: 'cosmos', name: 'b', pos: [0, 0, 0], n: 4000 }, {});
  const ua = A.group.children[0].material.uniforms, ub = B.group.children[0].material.uniforms;
  const tick = (t) => { A.update(t); B.update(t); };
  tick(0); tick(1);
  assert.ok(ua.uFlareT.value > 1e8 && ub.uFlareT.value > 1e8, 'none yet');
  flare(0.8, 'a'); tick(2);
  assert.equal(ua.uFlareT.value, 2); assert.ok(Math.abs(ua.uFlareK.value - 0.8) < 1e-6); assert.ok(ub.uFlareT.value > 1e8, 'not the other');
  setStep('b-flare', 1); tick(3);
  assert.equal(ub.uFlareT.value, 3); assert.equal(ub.uFlareK.value, 1);
  setStep('b-flare', 0); tick(3.5);
  assert.equal(ub.uFlareT.value, 3, 'back to 0 sends none');
  A.api.flare(0.5); tick(4);
  assert.equal(ua.uFlareT.value, 4); assert.equal(ua.uFlareK.value, 0.5);
  // the front reaches the farthest grain, rises and falls; a second later nothing carries on
  const end = 4 + A.group.children[0].userData.reach / 40 + 0.6 + 6 + 1;
  for (let t = 4.2; t < end + 0.5; t += 0.2) tick(t);
  assert.ok(ua.uFlareT.value > 1e8, 'ended');
  flare(); tick(end + 1);
  assert.equal(ua.uFlareT.value, ub.uFlareT.value, 'one for all');
  assert.deepEqual(ua.uFlare.value.toArray(), [40, 0.6, 6, 0.6], 'the flare\'s numbers are the object\'s fields');
  A.dispose(); B.dispose();
});

test('cosmos: busy through a flare; a value the bus held before the build sends none', () => {
  resetSteps();
  const reg = builder();
  setStep('c', 2); setStep('c-flare', 1);   // set on an earlier slide; the world is built after (a rebuild, a cold open)
  const C = reg.build({ type: 'cosmos', name: 'c', pos: [0, 0, 0], n: 4000 }, {});
  const u = C.group.children[0].material.uniforms;
  for (let t = 0; t < 2.4; t += 0.2) C.update(t);
  assert.ok(u.uFlareT.value > 1e8, 'no flare from the old value');
  assert.equal(C.api.busy(), false, 'shown, nothing running');
  setStep('c-flare', 2); C.update(2.4);
  assert.equal(u.uFlareT.value, 2.4, 'a change after the build sends one');
  assert.equal(C.api.busy(), true, 'busy while the light runs');
  const end = 2.4 + C.group.children[0].userData.reach / 40 + 0.6 + 6 + 1;
  for (let t = 2.6; t < end + 0.5; t += 0.2) C.update(t);
  assert.equal(C.api.busy(), false, 'and not after');
  C.api.flare(1);
  assert.equal(C.api.busy(), true, 'asked for: busy before the frame that starts it');
  C.dispose();
});

test('cosmos: a small spacing or a large box keeps the lattice bounded', () => {
  assert.equal(spacingIn(DEFAULTS.box, 24), 24, 'the default is as asked');
  for (const [box, sp] of [[DEFAULTS.box, 2], [[[-1000, 1000], [-1000, 1000], [-1, 1]], 4], [[[-500, 500], [-500, 500], [-500, 500]], 24]]) {
    const got = spacingIn(box, sp);
    const cells = box.map(([a, b]) => Math.max(1, Math.round((b - a) / got)));
    assert.ok(cells[0] * cells[1] * cells[2] <= MAX_NODES, `${JSON.stringify(box)} at ${sp}: ${cells}`);
    assert.ok(got >= sp);
  }
  const t0 = performance.now();
  const web = cosmicWeb(paletteSample(), { n: 2000, spacing: 2 });
  assert.equal(web.n, 2000);
  assert.ok(performance.now() - t0 < 5000, 'built in seconds, not minutes');
});

test('cosmos: placed in the picture\'s camera frame, relative to the object', () => {
  // a grain at the hub in the camera's frame stands 34 units ahead of a camera 18 back from the pose's `at`
  const web = { n: 1, pos: new Float32Array([0.5, 0.8, -34]), col: new Float32Array(3), size: new Float32Array([1]), seed: new Float32Array(1), kind: new Float32Array(1), dist: new Float32Array(1) };
  const cam = new PerspectiveCamera(50, 16 / 9, 0.1, 400);
  cam.position.set(0, 0, 18); cam.lookAt(new Vector3(0, 0, 0)); cam.updateMatrixWorld();
  const p = webPoints(web, cam.matrixWorld).geometry.getAttribute('position');
  assert.deepEqual([p.getX(0), p.getY(0), p.getZ(0)].map((x) => Math.round(x * 1e4) / 1e4), [0.5, 0.8, -16]);
  // the preset `knot` looks at that place
  assert.deepEqual(meta.presets.knot.at, [0.5, 0.8, -16]);
});

test('cosmos: its shaders pass the pow lint', () => {
  for (const f of ['builder.js', 'layout.js']) assert.deepEqual(powFindings(readFileSync(join(ROOT, 'cosmos', f), 'utf8')), [], f);
});
