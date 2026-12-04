// rc.3: the takeover's hand-over is the still. The frame is sampled one grain a pixel ('even'),
// each grain its pixel's colour; the grains are drawn after the post chain (the stage's overlay:
// no bloom, tone mapping or vignette), each pixel the weighted mean of the grains over it, so
// from where they were made they add up to the picture. The slow-machine cases: a rebuild keeps
// a still that has gone, a world that boots late gets the plate meanwhile and is waited for.
// Pure maths and source reads, no WebGL (the picture itself: scripts/takeover-fidelity.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PerspectiveCamera, Scene, Mesh, HalfFloatType, PerspectiveCamera as Cam } from 'three';
import { sampleFrame, buildTakeover, TAKEOVER } from '../elements/takeover/index.js';
import { samplePixels, boxResample } from '../stage/depth-grains.js';

const here = (p) => new URL(p, import.meta.url);
const read = (p) => readFileSync(here(p), 'utf8');

// a 4 × 4 picture in colour: a pixel's (r, g, b) as ImageData has it
const RGB = [
  [0, 0, 0], [40, 10, 90], [200, 120, 30], [250, 250, 250],
  [10, 10, 10], [0, 0, 0], [90, 160, 220], [0, 0, 0],
  [0, 0, 0], [60, 60, 130], [0, 0, 0], [120, 30, 30],
  [210, 200, 190], [0, 0, 0], [20, 15, 18], [0, 0, 0],
];
function picture(rgb = RGB) {
  const data = new Uint8ClampedArray(rgb.length * 4);
  rgb.forEach((p, i) => data.set([...p, 255], i * 4));
  return { data, width: 4, height: 4 };
}
const lum = ([r, g, b]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

test('samplePixels layout "even": one grain a pixel above the floor, its own colour, in its own cell', () => {
  const floor = 0.05;
  const s = samplePixels(picture().data, 4, 4, { layout: 'even', floor, sat: 1, norm: 0, jitter: 0.6, seed: 3 });
  const above = RGB.map((p, i) => [i, p]).filter(([, p]) => lum(p) > floor);
  assert.equal(s.n, above.length);
  assert.equal(s.w, 4); assert.equal(s.h, 4);
  above.forEach(([i, p], k) => {
    const x = s.uv[k * 2] * 4, y = s.uv[k * 2 + 1] * 4;
    assert.equal(Math.floor(x) + 4 * Math.floor(y), i, `grain ${k} off its pixel`);
    // jitter 0.6: within 0.3 of the cell's centre
    assert.ok(Math.abs(x - Math.floor(x) - 0.5) <= 0.3 + 1e-6 && Math.abs(y - Math.floor(y) - 0.5) <= 0.3 + 1e-6);
    for (let c = 0; c < 3; c++) assert.ok(Math.abs(s.col[k * 3 + c] - p[c] / 255) < 1e-6, `grain ${k} channel ${c}`);
  });
  // jitter 0: every grain at its cell's centre
  const c0 = samplePixels(picture().data, 4, 4, { layout: 'even', floor, jitter: 0 });
  for (let k = 0; k < c0.n; k++) assert.equal((c0.uv[k * 2] * 4) % 1, 0.5);
  // the density layout (StageDepthGrains') is unchanged: the default
  const d = samplePixels(picture().data, 4, 4, { n: 300 });
  assert.equal(d.n, 300);
});

test('boxResample: a frame made smaller keeps its light (each cell the mean of its pixels)', () => {
  // 4 × 2 → 2 × 1: each cell the mean of a 2 × 2 block
  const px = new Uint8ClampedArray([
    10, 0, 0, 255, 20, 0, 0, 255, 100, 50, 0, 255, 101, 50, 0, 255,
    30, 0, 0, 255, 40, 0, 0, 255, 102, 50, 9, 255, 103, 50, 9, 255,
  ]);
  assert.deepEqual([...boxResample(px, 4, 2, 2, 1)], [25, 0, 0, 255, 102, 50, 5, 255]);
  // the same size: the same pixels
  assert.deepEqual([...boxResample(px, 4, 2, 4, 2)], [...px]);
});

test('sampleFrame passes the layout through, on pixels already read', () => {
  const s = sampleFrame(picture(), { layout: 'even', floor: 0 });
  assert.equal(s.n, 16);
});

test('the takeover\'s defaults draw the still: even, its colours, its light, grains three spacings wide', () => {
  assert.equal(TAKEOVER.layout, 'even');
  assert.equal(TAKEOVER.sat, 1);
  assert.equal(TAKEOVER.norm, 0);
  assert.equal(TAKEOVER.gain, 1);
  assert.equal(TAKEOVER.size, 3);
  assert.ok(TAKEOVER.floor >= 0 && TAKEOVER.floor < 0.02);
  assert.ok(TAKEOVER.jitter > 0 && TAKEOVER.jitter <= 0.7);
  // the density layout's knobs are there for a talk to choose it
  assert.ok(TAKEOVER.gamma > 0);
});

test('the builder draws in the overlay: the weighted mean of its grains, the same size on screen from where they were made', () => {
  const s = samplePixels(picture().data, 4, 4, { layout: 'even', floor: 0 });
  const b = buildTakeover({ sample: s }, {});
  assert.equal(b.layer, 'overlay');
  const cam = new PerspectiveCamera(50, 16 / 9, 0.1, 1000); cam.position.set(1, 2, 3); cam.updateMatrixWorld();
  const rect = { left: 0, top: 0, width: 1600, height: 900 };
  const p = b.place(cam, rect, rect);
  // a grain's size on screen is size × the grains' spacing (rect width / the sample's columns), whatever its depth
  const spacing = 1600 / 4, size = b.group.geometry.getAttribute('aSize').array;
  for (let k = 0; k < s.n; k++) {
    const onScreen = size[k] / (p.size[k] * p.zref);   // aSize / depth = CSS px
    assert.ok(onScreen >= 0.79 * 3 * spacing && onScreen <= 1.21 * 3 * spacing, `grain ${k}: ${onScreen} px`);
  }
  const m = b.group.material;
  // each grain adds its light times its weight, and its weight to alpha: the composite divides
  assert.match(m.fragmentShader, /vec4\(vLight \* w, w\) \* vQ/);
  assert.equal(m.depthTest, false); assert.equal(m.depthWrite, false);
  // revealed under the still: the still fades onto the picture itself
  b.reveal(1);
  assert.equal(m.uniforms.uReveal.value, 1);
  b.dispose();
});

import { OverlayPass } from '../stage/overlay.js';
test('the overlay pass is on only while something in the overlay shows', () => {
  const scene = new Scene();
  const pass = new OverlayPass(scene, new Cam());
  assert.equal(pass.active, false);
  const m = new Mesh(); scene.add(m);
  assert.equal(pass.active, true);
  m.visible = false;
  assert.equal(pass.active, false);
  // the composite: the world as the post chain left it, plus the grains' mean where they cover a pixel
  assert.match(pass.quad.material.fragmentShader, /a\.rgb \/ max\(a\.a, uFloor\)/);
  pass.dispose();
});

test('the stage draws the overlay after its finish: grains spared bloom, tone mapping and the vignette', () => {
  const src = read('../stage/space.js');
  const finish = src.indexOf('composer.addPass(finish)'), over = src.indexOf('composer.addPass(overlayPass)');
  assert.ok(finish > 0 && over > finish, 'the overlay pass comes after the finish');
  assert.match(src, /overlayPass\.enabled = overlayPass\.active/);
  assert.match(src, /canvas\.__space = \{ scene, overlay,/);
  // post off (light mode, ?stage-post=off): the overlay straight onto the screen after the scene
  assert.match(src, /overlayPass\.drawDirect\(renderer\)/);
  // the component puts the builder's group where it says
  assert.match(read('../components/StageTakeover.vue'), /part\.layer === 'overlay' && s\.h\.overlay/);   // (rc.6: each part of the builder's, 'seamless' has two)
});

test('StageTakeover exposes the sampler: layout, gamma, sat, norm, floor, jitter (with n, size, gain)', () => {
  const src = read('../components/StageTakeover.vue');
  for (const k of ['layout', 'gamma', 'sat', 'norm', 'floor', 'jitter', 'n', 'size', 'gain']) {
    assert.match(src, new RegExp(`\\n  ${k}: \\{ type: (Number|String)`), `prop ${k}`);
  }
  // (rc.5: through the element's plan, which reads them off the props; takeover-rc5.test.mjs)
  assert.match(src, /const plan = takeoverPlan\(\{ \.\.\.props, look \}, \{ tier, rect, path: readPath\(sp\?\.path\) \}\)\n\s*const sample = sampleFrame\(frame, plan\.sample\)/);
  const el = read('../elements/takeover/index.js');
  for (const k of ['layout', 'jitter', 'gamma', 'floor', 'sat', 'norm']) assert.match(el, new RegExp(`p\\.${k} \\?\\? TAKEOVER\\.${k}`), k);
});

// --- the slow machine's cases ------------------------------------------------------------------

import { waitForStage } from '../stage/hand-over.js';
function fakeDoc() {
  const html = { dataset: {} };
  const camera = {}, scene = {};
  let up = false;
  const canvas = { __space: { scene, composer: { passes: [{ camera }] } } };
  const rootEl = { dataset: {}, __space: {}, querySelector: () => (up ? canvas : null) };
  return { doc: { querySelector: (q) => (q === '.stage' ? rootEl : null), documentElement: html }, boot: () => { up = true }, fall: () => { html.dataset.stageFallback = 'init'; rootEl.dataset.stageFallback = 'init' } };
}
test('waitForStage waits past the late mark for a world that boots late, and says once when it is late', async () => {
  const f = fakeDoc();
  let late = 0;
  setTimeout(f.boot, 400);
  const s = await waitForStage(() => true, { doc: f.doc, lateMs: 100, everyMs: 20, onLate: () => late++ });
  assert.ok(s && s.h.scene, 'the handles once the world is up');
  assert.equal(late, 1);
  // a stage that falls back while waited for: none
  const g = fakeDoc();
  setTimeout(g.fall, 150);
  assert.equal(await waitForStage(() => true, { doc: g.doc, lateMs: 50, everyMs: 20 }), null);
  // the slide left: none
  const h = fakeDoc();
  let on = true; setTimeout(() => { on = false }, 100);
  assert.equal(await waitForStage(() => on, { doc: h.doc, everyMs: 20 }), null);
  // the 8 s mark is the default
  assert.match(read('../stage/hand-over.js'), /lateMs = 8000/);
});

test('both hand-overs ask for the slide\'s plate when the world is late, and the stage plays it while it boots', () => {
  for (const f of ['../components/StageTakeover.vue', '../components/StageDepthGrains.vue']) {
    const src = read(f);
    assert.match(src, /onLate:/, f);
    assert.match(src, /wantPlate\(/, f);
  }
  assert.match(read('../stage/hand-over.js'), /'slidev-stage:plate-wanted'/);
  const stage = read('../components/Stage.vue');
  assert.match(stage, /addEventListener\('slidev-stage:plate-wanted', onPlateWanted\)/);
  assert.match(stage, /slowSlide: slowSlide\.value \?\? bootSlide\.value/);
  // the world that boots takes the slide back
  assert.match(stage, /status\.status = 'running'\n\s*bootSlide\.value = null/);
});

test('a rebuild keeps a still that has gone (or is going): the grains placed again, revealed', () => {
  const src = read('../components/StageTakeover.vue');
  assert.match(src, /const keep = rebuilt && \(!still\.value \|\| fading\.value\)/);
  assert.match(src, /if \(!keep\) \{ still\.value = true; fading\.value = false; instant\.value = false \}/);
  // (rc.4: a still that covered the world's hand-back goes at once; takeover-rc4.test.mjs)
  assert.match(src, /going = !still\.value \|\| fading\.value\n\s*b\.reveal\(world && !covered && !going \? 0 : 1\)\n[\s\S]{0,900}if \(going\) \{/);
  assert.match(src, /const onRebuilt = \(\) => \{\n\s*drop\(\)\n\s*if \(live\.value && nav\.currentSlideNo\?\.value === page\(\)\) takeOver\(\{ rebuilt: true \}\)/);
});

test('a load that failed is not kept: the next arrival tries again (both hand-overs)', () => {
  for (const f of ['../components/StageTakeover.vue', '../components/StageDepthGrains.vue']) {
    assert.match(read(f), /if \(!v\) loading = null/, f);
  }
});

test('the venue suite counts the takeover\'s grains against the tier\'s share', () => {
  assert.match(read('../scripts/venue.mjs'), /Math\.round\(140000 \* \[1, 0\.7, 0\.4, 0\.25\]\[/);
});

// the gate's own measure (scripts/takeover-fidelity.mjs): SSIM 1 for the same picture, less for a noisy one
import { ssim } from '../scripts/takeover-fidelity.mjs';
test('the fidelity gate\'s SSIM: 1 for the same picture, lower with noise, lower still with more', () => {
  const w = 64, h = 48, a = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) a[i] = 40 + 30 * Math.sin(i * 0.37) + 20 * Math.cos((i % w) * 0.2);
  let seed = 5; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
  const noisy = (k) => a.map((v) => v + k * rnd());
  assert.ok(Math.abs(ssim(a, a, w, h) - 1) < 1e-6);
  const s1 = ssim(a, noisy(10), w, h), s2 = ssim(a, noisy(40), w, h);
  assert.ok(s1 < 1 && s2 < s1, `${s1} ${s2}`);
});
