// rc.4: the review of rc.3 (the takeover). The world's hand-back on a slow machine never shows a
// picture missing (the still covers until the grains stand); the overlay's accumulator is
// half-float (blending into 32-bit float wants EXT_float_blend, which Apple GPUs may lack); a
// 'density' sample is sized by its grains' mean spacing, not a grid's; a gain tuned on rc.2 is
// warned about; `turned: 'cloud'` for the look off the pose. Pure maths, fake observers and
// source reads, no WebGL (the hand-back itself: the venue suite).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PerspectiveCamera, Scene, FloatType, HalfFloatType } from 'three';
import { buildTakeover, TAKEOVER, slideWarnings } from '../elements/takeover/index.js';
import { samplePixels } from '../stage/depth-grains.js';
import { OverlayPass, overlayVignette, overlayFloor } from '../stage/overlay.js';
import { whenWorldShows, worldLayer, canvasShown } from '../stage/hand-over.js';

const here = (p) => new URL(p, import.meta.url);
const read = (p) => readFileSync(here(p), 'utf8');

function grey(w, h, f = (i) => (i * 37) % 256) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) { const v = f(i); data.set([v, v, v, 255], i * 4); }
  return data;
}
const camAt = () => { const c = new PerspectiveCamera(50, 16 / 9, 0.1, 1000); c.position.set(0, 0, 30); c.updateMatrixWorld(); return c; };
const RECT = { left: 0, top: 0, width: 1600, height: 900 };

// ---- I2: the accumulator ----------------------------------------------------------------------
test('the overlay\'s accumulator is half-float, whatever float the stage\'s own targets use', () => {
  const pass = new OverlayPass(new Scene(), new PerspectiveCamera());
  assert.equal(pass.acc.texture.type, HalfFloatType);
  pass.dispose();
  // one handed a float type (rc.3's call) still takes half-float: One/One into RGBA32F needs EXT_float_blend
  const p2 = new OverlayPass(new Scene(), new PerspectiveCamera(), FloatType);
  assert.equal(p2.acc.texture.type, HalfFloatType);
  p2.dispose();
  assert.doesNotMatch(read('../stage/space.js'), /new OverlayPass\([^)]*\btype\b/);
});

// ---- I3: a density sample's grain size ----------------------------------------------------------
test('only the even layout is a grid; a density sample\'s grains are sized by their mean spacing', () => {
  const even = samplePixels(grey(8, 4), 8, 4, { layout: 'even', floor: 0 });
  assert.equal(even.grid, true);
  const dens = samplePixels(grey(8, 4), 8, 4, { n: 50 });
  assert.ok(!dens.grid, 'a density sample is not a grid');
  const b = buildTakeover({ sample: dens, size: 3 }, {});
  const p = b.place(camAt(), RECT, RECT);
  const spacing = Math.sqrt((RECT.width * RECT.height) / dens.n);   // ~170 px, not 1600 / 8 = 200
  const a = b.group.geometry.getAttribute('aSize').array;
  for (let k = 0; k < dens.n; k++) {
    const px = a[k] / (p.size[k] * p.zref);
    assert.ok(px >= 0.79 * 3 * spacing && px <= 1.21 * 3 * spacing, `grain ${k}: ${px} px, spacing ${spacing}`);
  }
  b.dispose();
});

// ---- M10: rc.2's gain on rc.3's layout ---------------------------------------------------------
test('a gain under 0.8 with the even layout is warned about (rc.2\'s tuning carried over)', () => {
  const warned = [];
  const was = console.warn;
  console.warn = (...a) => warned.push(a.join(' '));
  try {
    const even = samplePixels(grey(4, 4), 4, 4, { layout: 'even', floor: 0 });
    buildTakeover({ sample: even, gain: 0.42 }, {}).dispose();
    assert.equal(warned.length, 1);
    assert.match(warned[0], /gain 0\.42/);
    buildTakeover({ sample: even, gain: 1 }, {}).dispose();
    buildTakeover({ sample: samplePixels(grey(4, 4), 4, 4, { n: 20 }), gain: 0.42 }, {}).dispose();   // density: its own light
    assert.equal(warned.length, 1);
  } finally { console.warn = was; }
});

// ---- I4: the turned look ------------------------------------------------------------------------
function departed(b, deg) {
  // the grains made from the camera at the origin looking down −z; then the camera turned by `deg`
  const cam = camAt();
  b.place(cam, RECT, RECT);
  cam.rotation.y = (deg * Math.PI) / 180; cam.updateMatrixWorld();
  const el = { height: 900, getBoundingClientRect: () => ({ height: 900 }) };
  b.group.onBeforeRender({ getRenderTarget: () => null, domElement: el }, null, cam);
}
test('turned: \'sheet\' (rc.3, the default) and \'cloud\': the vignette and the brighter grains come in with the turn', () => {
  assert.equal(TAKEOVER.turned, 'sheet');
  const s = samplePixels(grey(8, 4), 8, 4, { layout: 'even', floor: 0 });
  const sheet = buildTakeover({ sample: s }, {});
  assert.equal(sheet.group.material.uniforms.uCloud.value, 0);
  departed(sheet, 20);
  assert.equal(overlayVignette.value, 0, 'sheet: no vignette on the grains, turned or not');
  sheet.dispose();
  const cloud = buildTakeover({ sample: s, turned: 'cloud' }, {});
  assert.equal(cloud.group.material.uniforms.uCloud.value, 1);
  departed(cloud, 0);
  assert.equal(overlayVignette.value, 0, 'cloud at the pose: the still, no vignette');
  departed(cloud, 1.5);
  assert.ok(overlayVignette.value > 0.4 && overlayVignette.value < 0.6, `half way (1.5° of 3°): ${overlayVignette.value}`);
  departed(cloud, 20);
  assert.equal(overlayVignette.value, 1);
  cloud.stop();
  assert.equal(overlayVignette.value, 0, 'stop() takes the vignette off');
  cloud.dispose();
  assert.equal(overlayFloor.value, 1);
  assert.throws(() => buildTakeover({ sample: s, turned: 'fog' }, {}), /turned/);
  // the light's threshold rises with the turn, on 'cloud' only (continuous: no step); the weight is rc.3's
  const vert = cloud.group.material.vertexShader;
  assert.match(vert, /vQ = mix\(1\.0, smoothstep\(0\.01, 0\.06, aPeak\), uDepart\);/);   // rc.3's: near-black grains out of the mean
  assert.match(vert, /float c = uCloud \* uDepart;\n\s*vLight \*= mix\(1\.0, smoothstep\(0\.06, 0\.45, aPeak\), c\);/);
});

test('the overlay\'s composite applies the finish\'s vignette by overlayVignette (0 … 1)', () => {
  const vig = { value: 0.7 };
  const pass = new OverlayPass(new Scene(), new PerspectiveCamera(), { vignette: vig });
  const u = pass.quad.material.uniforms, f = pass.quad.material.fragmentShader;
  assert.equal(u.uVignette, vig, 'the finish\'s own uniform, shared');
  assert.equal(u.uVigAmt, overlayVignette);
  assert.match(f, /1\.0 - uVignette \* smoothstep\(0\.15, 0\.75, dot\(d, d\) \* 2\.0\)/);
  assert.match(f, /a\.rgb \/ max\(a\.a, uFloor\) \* mix\(1\.0, v, uVigAmt\)/);
  // the finish's own vignette is the same curve
  assert.match(read('../stage/space.js'), /uVignette \* smoothstep\(0\.15, 0\.75, r2 \* 2\.0\)/);
  assert.match(read('../stage/space.js'), /new OverlayPass\(overlay, camera, \{ vignette: finish\.uniforms\.uVignette \}\)/);
  pass.dispose();
});

test('StageTakeover has the prop `turned` and hands it to the builder', () => {
  const src = read('../components/StageTakeover.vue');
  assert.match(src, /\n  turned: \{ type: String, default: TAKEOVER\.turned, validator: /);
  // (rc.5: through the element's plan, takeoverPlan, which hands `turned` to the 'overlay' builder)
  assert.match(src, /build\(\{ sample, \.\.\.plan\.build, /);
  assert.match(read('../elements/takeover/index.js'), /turned: p\.turned \?\? TAKEOVER\.turned/);
});

// ---- I1: the world's hand-back ------------------------------------------------------------------
function fakeHtml(layer) {
  const html = { dataset: { stageLayer: layer } };
  const obs = [];
  class Observer { constructor(fn) { this.fn = fn; obs.push(this); } observe() { this.on = true; } disconnect() { this.on = false; } }
  const set = (l) => { html.dataset.stageLayer = l; for (const o of obs) if (o.on) o.fn(); };
  return { doc: { documentElement: html }, Observer, set, obs };
}
test('whenWorldShows: called as the world takes the slide (a plate, the still → the world), not while it stays', () => {
  assert.ok(worldLayer('world') && worldLayer('world-floor'));
  assert.ok(!worldLayer('plate') && !worldLayer('still') && !worldLayer('living') && !worldLayer(undefined));
  const f = fakeHtml('world');
  let n = 0;
  const stop = whenWorldShows(() => n++, { doc: f.doc, Observer: f.Observer });
  assert.equal(n, 0, 'already the world: only a change calls');
  f.set('world'); assert.equal(n, 0);
  f.set('plate'); assert.equal(n, 0);
  f.set('world'); assert.equal(n, 1);
  f.set('world-floor'); assert.equal(n, 1);
  f.set('still'); f.set('world'); assert.equal(n, 2);
  stop();
  f.set('plate'); f.set('world'); assert.equal(n, 2, 'stopped');
  // now: true calls at once when the world is the layer already
  const g = fakeHtml('world');
  let m = 0;
  whenWorldShows(() => m++, { doc: g.doc, Observer: g.Observer, now: true });
  assert.equal(m, 1);
  const h = fakeHtml('plate');
  let k = 0;
  whenWorldShows(() => k++, { doc: h.doc, Observer: h.Observer, now: true });
  assert.equal(k, 0);
  h.set('world'); assert.equal(k, 1);
});

test('StageTakeover: a still that has gone covers the world\'s hand-back at once, and goes at once two frames after the grains', () => {
  const src = read('../components/StageTakeover.vue');
  // the cover: no transition, the still back, not fading; the plate's follower stopped
  assert.match(src, /const coverUp = \(\) => \{ if \(id !== run\) return; unfollow\(\); instant\.value = true; still\.value = true; fading\.value = false \}/);
  assert.match(src, /if \(keep\) cover = whenWorldShows\(coverUp, \{ now: true \}\)/);
  assert.match(src, /onLate: \(\) => \{ waited = true; wantPlate\(page\(\)\); without\(id\); cover \|\|= whenWorldShows\(coverUp\) \}/);
  // revealed, then two frames, then gone at once
  // (rc.5: 'overlay' reveals whole at placement; 'world' whole too when covering: takeover-rc5.test.mjs)
  assert.match(src, /const covered = instant\.value && still\.value, going = !still\.value \|\| fading\.value\n\s*b\.reveal\(world && !covered && !going \? 0 : 1\)\n\s*if \(covered\) \{\n(\s*\/\/[^\n]*\n)?\s*await frames\(2\)\n\s*await canvasShown\(s\.canvas\)\n\s*if \(id !== run\) return\n\s*uncover\(\)\n(\s*\/\/[^\n]*\n)?\s*if \(look === 'world'\) \{[^\n]*\n[^\n]*\n[^\n]*\n\s*\} else \{ still\.value = false; settled\(\) \}/);
  // (rc.6: the 'world' cover fades over 500 ms: takeover-rc6.test.mjs)
  assert.match(src, /transitionDuration: \(instant \? 0 : coverOut \? COVER_OUT_MS : ms\) \+ 'ms'/);
  assert.match(src, /decoding="sync"/);
  // a fresh arrival and a fallback dissolve as before
  assert.match(src, /if \(!keep\) \{ still\.value = true; fading\.value = false; instant\.value = false \}/);
});

test('M2: the plate\'s follower and its hold timer stop when the world arrives after a late boot (both hand-overs)', () => {
  for (const f of ['../components/StageTakeover.vue', '../components/StageDepthGrains.vue']) {
    const src = read(f);
    assert.match(src, /const unfollow = \(\) => \{ marks\?\.disconnect\(\); marks = null; clearTimeout\(holdTimer\); holdTimer = 0 \}/, f);
    assert.match(src, /if \(waited\) unfollow\(\)/, f);
    assert.doesNotMatch(src, /let played = false, holdTimer = 0/, f);
  }
});

test('M1: StageDepthGrains on a rebuild keeps a still that has gone; the grains placed revealed; the hand-back covered', () => {
  const src = read('../components/StageDepthGrains.vue');
  assert.match(src, /if \(n === page\(\)\) takeOver\(\{ rebuilt: true \}\)/);
  assert.match(src, /const keep = rebuilt && \(!still\.value \|\| fading\.value\)/);
  assert.match(src, /if \(!keep\) \{ still\.value = true; fading\.value = false; word\.value = false; instant\.value = false \}/);
  assert.match(src, /if \(keep\) cover = whenWorldShows\(coverUp, \{ now: true \}\)/);
  // its grains are not the still: the cover dissolves onto them (`fade`), once they stand revealed
  assert.match(src, /const going = !still\.value \|\| fading\.value\n/);
  assert.match(src, /transitionDuration: \(instant \? 0 : fade\) \+ 'ms'/);
});

test('the venue suite: the hand-back after a rebuild and after a late boot never shows the picture missing', () => {
  const v = read('../scripts/venue.mjs');
  assert.match(v, /scenario\('takeover-rebuild-keeps-still-gone'/);
  assert.match(v, /scenario\('takeover-late-boot-plate'/);
  assert.match(v, /MISSING_MONITOR/);
  assert.match(v, /pngLuma/);
});

test('canvasShown: resolves once the world\'s canvas is all there (a booted world fades in), or at the cap', async () => {
  let o = 0, frames = 0;
  const raf = (f) => setTimeout(() => { frames++; o = Math.min(1, o + 0.25); f(); }, 1);
  await canvasShown({}, { raf, style: () => ({ opacity: String(o) }) });
  assert.equal(o, 1);
  assert.equal(frames, 4);
  // already there: at once
  let n = 0;
  await canvasShown({}, { raf: (f) => { n++; setTimeout(f, 1); }, style: () => ({ opacity: '1' }) });
  assert.equal(n, 0);
  // never there: the cap
  const t0 = Date.now();
  await canvasShown({}, { raf: (f) => setTimeout(f, 5), style: () => ({ opacity: '0.2' }), timeout: 60 });
  assert.ok(Date.now() - t0 >= 55);
});

test('the cover stays until the world\'s canvas is all there (both hand-overs), and the suite counts a faded canvas as no grains', () => {
  assert.match(read('../components/StageTakeover.vue'), /await frames\(2\)\n\s*await canvasShown\(s\.canvas\)\n\s*if \(id !== run\) return\n\s*uncover\(\)/);
  assert.match(read('../components/StageDepthGrains.vue'), /frames\(2\)\.then\(\(\) => canvasShown\(s\.canvas\)\)\.then\(/);
  assert.match(read('../components/Stage.vue'), /\.field \{[^}]*opacity: 0; transition: opacity 1\.2s ease; \}/);
  assert.match(read('../scripts/venue.mjs'), /getComputedStyle\(document\.querySelector\('\.stage canvas'\)\)\.opacity/);
});

test('a takeover slide with a scrim or idle sway is warned about: the grains are under the scrim and off the pose, the still is not', () => {
  assert.deepEqual(slideWarnings({ dim: 0, sway: 0 }), []);
  assert.deepEqual(slideWarnings({ dim: 0, sway: 0, path: [[0, {}]] }), []);
  const w = slideWarnings({ at: 'far' });
  assert.equal(w.length, 2);
  assert.match(w[0], /dim: 0/);
  assert.match(w[1], /sway: 0/);
  assert.deepEqual(slideWarnings({ dim: 0.3, sway: 0 }).length, 1);
  assert.match(read('../components/StageTakeover.vue'), /for \(const w of slideWarnings\(sp, [^\n]*\)\) console\.warn\(`StageTakeover \(slide \$\{page\(\)\}\): \$\{w\}`\)/);
  // venue slide 9 holds still and has no scrim, as the README's example
  assert.match(read('../example/venue.md'), /space: \{ at: far, dim: 0, sway: 0 \}\n---\n\n<StageTakeover/);
});
