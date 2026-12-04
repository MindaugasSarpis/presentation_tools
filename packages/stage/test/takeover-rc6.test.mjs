// rc.6: `look: 'seamless'`: invisible at the pose (the 'overlay' grains, the still), the owner's bright cloud (the
// 'world' grains, rc.2's look A) once the camera moves. Both sets are placed from the same frame and camera; as the
// camera leaves the pose (uDepart 0 → 1) the overlay's light goes down as the world's comes up, and once it is gone
// the overlay set is dropped. A path-less slide keeps the overlay only. And the review of rc.5: the 'world' cover
// fades over 500 ms on a slow machine's hand-back; a mistyped `look` warns with the real message, and the deck
// check refuses it. Pure maths, a fake renderer and source reads (the look on screen: scripts/takeover-fidelity.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PerspectiveCamera } from 'three';
import { buildTakeover, takeoverPlan, crossOf, crossShares, worldLight, rankOrder, lookOf, CROSS, TAKEOVER, TAKEOVER_WORLD, LOOKS } from '../elements/takeover/index.js';
import { LOOKS as PLAIN_LOOKS } from '../elements/takeover/looks.js';
import { samplePixels } from '../stage/depth-grains.js';
import { overlayFloor, overlayVignette } from '../stage/overlay.js';
import { checkStage } from '../bin/check.mjs';

const here = (p) => new URL(p, import.meta.url);
const read = (p) => readFileSync(here(p), 'utf8');
const RECT = { left: 0, top: 0, width: 1920, height: 1080 };
const PATH = [[0, { at: [0, 0, 0], dist: 30 }], [6, { at: [0, 0, 0], dist: 30, yaw: 38 }]];

function picture(w, h) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const x = i % w, y = (i / w) | 0;
    data.set([(x * 53 + y * 7) % 256, (x * 11 + y * 29) % 256, (x * 3 + y * 61) % 256, 255], i * 4);
  }
  return data;
}
const camAt = () => { const c = new PerspectiveCamera(50, 16 / 9, 0.1, 1000); c.updateMatrixWorld(); return c; };
const R = { getRenderTarget: () => null, getDrawingBufferSize: (v) => v.set(1600, 900), domElement: { height: 900, getBoundingClientRect: () => ({ height: 900 }) } };
// one frame as the stage draws it: the scene (the world set, when shown), then the overlay (the overlay set, when shown)
function frame(b, cam) {
  for (const p of b.parts ?? []) if (p.group.visible) p.group.onBeforeRender(R, null, cam);
  if (b.group.visible) b.group.onBeforeRender(R, null, cam);
}
function seamless(extra = {}) {
  const plan = takeoverPlan({ look: 'seamless', n: 400, size: 2.2, gain: 0.42, ...extra }, { tier: 0, rect: RECT, path: PATH });
  const px = picture(48, 27);
  const sample = samplePixels(px, 48, 27, { ...plan.sample, w: 48, h: 27 });
  const world = plan.world && { ...plan.world.build, sample: samplePixels(px, 48, 27, { ...plan.world.sample, w: 48, h: 27 }) };
  return buildTakeover({ sample, ...plan.build, world, name: 'takeover:3' }, {});
}

// ---- the look and its plan ------------------------------------------------------------------------------
test('three looks; \'seamless\' named in the plain list the deck check reads', () => {
  assert.deepEqual(LOOKS, ['overlay', 'world', 'seamless']);
  assert.deepEqual(PLAIN_LOOKS, LOOKS);
  assert.equal(TAKEOVER.look, 'overlay');
  assert.equal(lookOf('seamless'), 'seamless');
  assert.throws(() => lookOf('wrold'), /look is 'overlay', 'world' or 'seamless', not 'wrold'/);
});

test('\'seamless\' plans the overlay\'s grains (the still) and, with a path, the world\'s (rc.2\'s, with the slide\'s size and gain)', () => {
  const plan = takeoverPlan({ look: 'seamless', n: 500000, size: 2.2, gain: 0.42 }, { tier: 0, rect: RECT, path: PATH });
  const ov = takeoverPlan({ n: 500000 }, { tier: 0, rect: RECT });
  const wd = takeoverPlan({ look: 'world', n: 500000, size: 2.2, gain: 0.42 }, { tier: 0, rect: RECT });
  assert.equal(plan.look, 'seamless');
  // the overlay part is rc.4's, on its own numbers (size 3, gain 1: the still), whatever size and gain the slide gives
  assert.deepEqual(plan.sample, ov.sample);
  assert.deepEqual(plan.build, { ...ov.build, look: 'seamless' });
  // the world part is rc.5's 'world', on the slide's size and gain
  assert.deepEqual(plan.world.sample, wd.sample);
  assert.deepEqual(plan.world.build, wd.build);
  assert.equal(plan.world.build.size, 2.2);
  assert.equal(plan.world.build.gain, 0.42);
  // a lower tier: both shares
  const t2 = takeoverPlan({ look: 'seamless', n: 500000, size: 2.2, gain: 0.42 }, { tier: 2, rect: RECT, path: PATH });
  assert.equal(t2.world.sample.n, 200000);
  assert.equal(t2.sample.n, 200000);
  // a slide without a path keeps the overlay only (the camera does not leave the pose)
  assert.equal(takeoverPlan({ look: 'seamless', n: 500000 }, { tier: 0, rect: RECT }).world, null);
  assert.equal(takeoverPlan({ look: 'seamless', n: 500000 }, { tier: 0, rect: RECT, path: null }).world, null);
});

test('crossOf: 0 at the pose, 1 once departed, continuous and rising, flat at both ends', () => {
  assert.equal(crossOf(0), 0);
  assert.equal(crossOf(1), 1);
  assert.equal(crossOf(-1), 0);
  assert.equal(crossOf(2), 1);
  let last = 0;
  for (let i = 1; i <= 100; i++) {
    const c = crossOf(i / 100);
    assert.ok(c >= last, `rising at ${i}`);
    assert.ok(c - last < 0.02, `no step at ${i}: ${c - last}`);
    last = c;
  }
  assert.ok(crossOf(0.01) < 0.001 && crossOf(0.99) > 0.999, 'flat at both ends');
});

// ---- the builder ----------------------------------------------------------------------------------------
test('\'seamless\': the overlay set in the overlay, the world set in the scene, both placed from the same camera', () => {
  const warned = [], was = console.warn;
  console.warn = (...a) => warned.push(a.join(' '));
  let b;
  try { b = seamless(); } finally { console.warn = was; }
  assert.deepEqual(warned, [], 'rc.2\'s numbers on the world part: no warning');
  assert.equal(b.layer, 'overlay');
  assert.equal(b.parts.length, 1);
  const w = b.parts[0];
  assert.equal(w.layer, 'scene');
  assert.equal(b.group.name, 'takeover:3');
  assert.equal(w.group.name, 'takeover:3:world');
  // its cost: the larger set (the two together never draw more: crossShares)
  assert.equal(b.grains, Math.max(b.group.geometry.getAttribute('position').count, w.group.geometry.getAttribute('position').count));
  // the world part is the 'world' builder: its shader, rc.2's size and gain
  assert.equal(w.group.material.uniforms.uGain.value, 0.42);
  assert.equal(b.shows(), false);
  const cam = camAt();
  b.place(cam, RECT, RECT);
  b.reveal(1);
  // at the pose: the overlay alone (the still); the world set placed, none of its grains started (rc.7: in the scene, all clipped)
  assert.equal(b.group.visible, true);
  assert.equal(w.group.material.uniforms.uGrow.value, 0);
  assert.equal(b.group.material.uniforms.uMix.value, 1);
  assert.equal(b.group.material.uniforms.uKeep.value, 1);
  assert.equal(w.group.material.uniforms.uGrow.value, 0);
  // both sets from the same pixels and the same camera: the first grain of each on its pixel's ray, in front of the camera
  const p = b.group.geometry.getAttribute('position').array, q = w.group.geometry.getAttribute('position').array;
  assert.ok(p[2] < 0 && q[2] < 0);
  frame(b, cam);
  assert.equal(b.group.material.uniforms.uMix.value, 1, 'still at the pose: no cross-fade');
  cam.rotation.y = 1e-6; cam.updateMatrixWorld(); frame(b, cam);   // 0.00006°: rounding, not a move
  assert.equal(w.group.material.uniforms.uGrow.value, 0, 'a rounding error\'s departure starts no world grain (not even the first)');
  assert.equal(b.group.material.uniforms.uKeep.value, 1);
  b.dispose();
});

test('crossShares: the world grains start in order as the overlay thins; together never more than the larger set', () => {
  for (const [no, nw] of [[500202, 500000], [500202, 200000], [140219, 300000], [1296, 400]]) {
    let lastKeep = 1, lastGrow = 0, lastMix = 1
    for (let i = 0; i <= 200; i++) {
      const c = i / 200, k = crossShares(c, no, nw);
      assert.ok(k.drawn <= Math.max(no, nw) + 2, `${no}/${nw} at c ${c}: ${k.drawn} drawn`);
      assert.ok(k.keep <= lastKeep + 1e-12 && k.grow >= lastGrow, 'the overlay only thins, the world only grows');
      // the overlay's light is what the world's grains have not yet taken: the two make one look's worth
      assert.ok(Math.abs(k.mix + worldLight(k.grow) - 1) < 1e-12);
      assert.ok(k.mix <= lastMix + 1e-12 && lastMix - k.mix < 0.02, `the overlay's light goes with no step at c ${c}`);
      lastKeep = k.keep; lastGrow = k.grow; lastMix = k.mix;
    }
    assert.equal(crossShares(1, no, nw).mix, 0);
    assert.equal(crossShares(0, no, nw).keep, 1, 'at the pose: the overlay whole');
    assert.equal(crossShares(0, no, nw).grow, 0, 'at the pose: no world grain');
    assert.ok(crossShares(1, no, nw).grow >= 1 + CROSS.ramp - 1e-12, 'departed: every world grain whole');
  }
});

test('worldLight: the mean of the world grains\' own ramps, 0 before any started, 1 once all are whole', () => {
  assert.equal(worldLight(0), 0);
  assert.equal(worldLight(1 + CROSS.ramp), 1);
  assert.ok(Math.abs(worldLight(0.6) - 0.5) < 1e-12);
  // against a count over many ranks
  for (const g of [0.05, 0.3, 0.7, 1.1]) {
    let t = 0; const N = 20000;
    for (let k = 0; k < N; k++) t += Math.min(1, Math.max(0, (g - (k + 0.5) / N) / CROSS.ramp));
    assert.ok(Math.abs(worldLight(g) - t / N) < 1e-4, `${g}`);
  }
});

test('rankOrder: a random order, each rank once; any first share is spread over the grains', () => {
  const r = rankOrder(1000, 5);
  assert.deepEqual([...r].map((v) => Math.round(v * 1000)).sort((a, b) => a - b), Array.from({ length: 1000 }, (_, k) => k));
  // the first tenth of the order: about a tenth of each quarter of the grains
  for (let q = 0; q < 4; q++) { const n = [...r.subarray(q * 250, q * 250 + 250)].filter((v) => v < 0.1).length; assert.ok(n > 10 && n < 40, `quarter ${q}: ${n}`); }
  assert.deepEqual([...rankOrder(50, 5)], [...rankOrder(50, 5)]);
});

test('\'seamless\': as the camera leaves the pose the overlay\'s light goes as the world\'s grains come in, and the overlay set is dropped', () => {
  const b = seamless(), w = b.parts[0];
  const ou = b.group.material.uniforms, wu = w.group.material.uniforms;
  const no = b.group.geometry.getAttribute('position').count, nw = w.group.geometry.getAttribute('position').count;
  // the world part's shader is rc.2's with each grain's moment in the cross-fade
  assert.match(w.group.material.vertexShader, /vAlpha \*= clamp\(\(uGrow - aRank\) \/ uRamp, 0\.0, 1\.0\);/);
  assert.equal(w.group.geometry.getAttribute('aRank').count, nw);
  const cam = camAt();
  b.place(cam, RECT, RECT);
  b.reveal(1);
  const turn = (deg) => { cam.rotation.y = (deg * Math.PI) / 180; cam.updateMatrixWorld(); frame(b, cam); };
  const at = (d) => crossShares(crossOf(d), no, nw);
  turn(0.75);   // a quarter of the way (uDepart 0.25)
  let k = at(0.25);
  assert.ok(Math.abs(ou.uMix.value - k.mix) < 1e-6, `overlay light ${ou.uMix.value}`);
  assert.ok(Math.abs(ou.uKeep.value - k.keep) < 1e-6, `overlay kept ${ou.uKeep.value}`);
  assert.equal(w.group.visible, true, 'the world set in the scene');
  turn(1.5);    // half way
  k = at(0.5);
  assert.ok(Math.abs(ou.uMix.value - 0.5) < 1e-6);
  assert.ok(Math.abs(wu.uGrow.value - k.grow) < 1e-6);
  assert.equal(wu.uFade.value, 1, 'each world grain at its own light once it has started');
  assert.ok(b.drawn <= b.grains + 2, `${b.drawn} drawn of ${b.grains}`);
  assert.ok(ou.uKeep.value < 1, 'the overlay thins');
  turn(3.2);   // departed: the world alone, the overlay set dropped (not drawn: the overlay pass rests)
  assert.ok(wu.uGrow.value >= 1 + CROSS.ramp - 1e-9);
  assert.equal(b.group.visible, false);
  assert.equal(w.group.visible, true);
  assert.equal(b.shows(), true);
  assert.equal(b.drawn, nw);
  assert.equal(overlayFloor.value, 1, 'the overlay\'s floor given back');
  assert.equal(overlayVignette.value, 0);
  // back at the pose: it stays the world (dropped is dropped until the next placing)
  turn(0);
  assert.ok(wu.uGrow.value >= 1 + CROSS.ramp - 1e-9);
  assert.equal(b.group.visible, false);
  // leaving the slide: the world grains go with fade()
  b.fade(0.4);
  assert.ok(Math.abs(wu.uFade.value - 0.4) < 1e-6);
  // stop() and a new placing start clean: the overlay again, whole; the world not drawn
  b.stop();
  assert.equal(b.shows(), false);
  assert.equal(ou.uMix.value, 1);
  assert.equal(ou.uKeep.value, 1);
  b.place(cam, RECT, RECT);
  assert.equal(b.group.visible, true);
  assert.equal(wu.uGrow.value, 0);
  assert.equal(wu.uFade.value, 1);
  b.dispose();
});

test('\'seamless\' without a path: the overlay builder alone', () => {
  const plan = takeoverPlan({ look: 'seamless', n: 400 }, { tier: 0, rect: RECT });
  const sample = samplePixels(picture(48, 27), 48, 27, { ...plan.sample, w: 48, h: 27 });
  const b = buildTakeover({ sample, ...plan.build, world: null }, {});
  assert.equal(b.layer, 'overlay');
  assert.equal(b.parts, undefined);
  b.dispose();
});

test('the overlay\'s light carries uMix (1 but in a \'seamless\' cross-fade)', () => {
  const s = samplePixels(picture(8, 4), 8, 4, { layout: 'even', floor: 0 });
  const b = buildTakeover({ sample: s }, {});
  assert.match(b.group.material.vertexShader, /uniform float [^;]*uMix/);
  assert.match(b.group.material.vertexShader, /\* uFade \* uMix;/);
  assert.equal(b.group.material.uniforms.uMix.value, 1);
  // and a thinning (uKeep: the share of its grains drawn, in a random order; 1 but in the cross-fade)
  assert.match(b.group.material.vertexShader, /if \(aRank >= uKeep\) \{ gl_Position = vec4\(2\.0, 2\.0, 2\.0, 1\.0\); gl_PointSize = 0\.0;/);
  assert.equal(b.group.material.uniforms.uKeep.value, 1);
  assert.equal(b.group.geometry.getAttribute('aRank').count, s.n);
  b.dispose();
});

// ---- the component ---------------------------------------------------------------------------------------
test('StageTakeover: \'seamless\' samples both sets, places both, reveals them as \'overlay\' and warns as \'overlay\'', () => {
  const src = read('../components/StageTakeover.vue');
  assert.match(src, /const plan = takeoverPlan\(\{ \.\.\.props, look \}, \{ tier, rect, path: readPath\(sp\?\.path\) \}\)/);
  assert.match(src, /world: plan\.world && \{ \.\.\.plan\.world\.build, sample: sampleFrame\(frame, plan\.world\.sample\) \}/);
  // every part in its layer
  assert.match(src, /for \(const part of \[b, \.\.\.\(b\.parts \?\? \[\]\)\]\)/);
  // the slide warnings for the looks whose hand-over is the still
  assert.match(src, /if \(!warned && look !== 'world'\)/);
  // leaving: what the builder shows (a 'seamless' set past its cross-fade has dropped its overlay set)
  assert.match(src, /if \(!b \|\| !\(b\.shows \? b\.shows\(\) : b\.group\.visible\)\) return/);
});

test('StageTakeover: a mistyped look warns with the real message and the slide takes \'overlay\'', () => {
  const src = read('../components/StageTakeover.vue');
  // no Vue validator for `look` (its message says only "custom validator check failed"): the component's own
  assert.match(src, /\n  look: \{ type: String, default: TAKEOVER\.look \},/);
  assert.match(src, /try \{ return lookOf\(props\.look\) \} catch \(e\) \{/);
  assert.match(src, /console\.warn\(`StageTakeover \(slide \$\{page\(\)\}\): \$\{e\.message\}: the slide takes '\$\{TAKEOVER\.look\}'`\)/);
  // a frame the canvas cannot read is told apart from any other error
  assert.match(src, /e\?\.name === 'SecurityError'/);
});

test('StageTakeover, look \'world\': on a slow machine\'s hand-back the cover fades over 500 ms', () => {
  const src = read('../components/StageTakeover.vue');
  assert.match(src, /const COVER_OUT_MS = 500/);
  assert.match(src, /transitionDuration: \(instant \? 0 : coverOut \? COVER_OUT_MS : ms\) \+ 'ms'/);
  assert.match(src, /if \(look === 'world'\) \{\n\s*coverOut\.value = true; instant\.value = false; fading\.value = true\n\s*later\(COVER_OUT_MS, \(\) => \{ if \(id === run\) \{ still\.value = false; settled\(\) \} \}\)\n\s*\} else \{ still\.value = false; settled\(\) \}/);
});

// ---- the deck check -----------------------------------------------------------------------------------------
const SPACE = { stations: [{ id: 'far', pos: [0, 0, 0], look: { dist: 30 } }] };
test('slidev-stage-check: a <StageTakeover> look that is none of the three is an error, on its slide', () => {
  const deck = '---\ntitle: x\n---\n\n# one\n\n---\nspace: { at: far }\n---\n\n<StageTakeover src="figures/a.jpg" look="wrold" :n="500000" />\n\n---\n\n<StageTakeover src="figures/a.jpg" look="seamless" />\n<StageTakeover src="figures/a.jpg" :look="\'world\'" />\n<StageTakeover src="figures/a.jpg" :look="\'sheet\'" />\n';
  const r = checkStage({ space: SPACE, deck });
  const bad = r.issues.filter((p) => p.code === 'bad-prop');
  assert.equal(bad.length, 2, JSON.stringify(r.issues));
  assert.equal(bad[0].level, 'error');
  assert.equal(bad[0].slide, 2);
  assert.match(bad[0].msg, /look is 'overlay', 'world' or 'seamless', not 'wrold'/);
  assert.equal(bad[1].slide, 3);
  assert.match(bad[1].msg, /not 'sheet'/);
});

// ---- the budget: a takeover's grains count on its slide (the rc.3 review's M5: declared, never summed) ----------------
import { takeoverGrains, litGrains } from '../stage/budget.js';
test('takeoverGrains: a slide\'s <StageTakeover> grains at a tier: its n (140 000 unset) by the tier\'s share, once for \'seamless\'', () => {
  assert.equal(takeoverGrains('<StageTakeover src="a.jpg" />', 0), 140000);
  assert.equal(takeoverGrains('<StageTakeover src="a.jpg" :n="500000" />', 0), 500000);
  assert.equal(takeoverGrains('<StageTakeover src="a.jpg" look="seamless" :n="300000" :size="2.2" />', 0), 300000);
  assert.equal(takeoverGrains('<StageTakeover src="a.jpg" :n="500000" />', 2), 200000);
  assert.equal(takeoverGrains('<!-- <StageTakeover src="a.jpg" :n="500000" /> -->', 0), 0);
  assert.equal(takeoverGrains('# no takeover', 0), 0);
  const lit = litGrains({ objects: [], tier: 0, extra: [{ name: 'takeover', grains: 300000 }] });
  assert.equal(lit.top[0].name, 'takeover');
  assert.ok(lit.total > 300000);
});

test('slidev-stage-check: a takeover beside a talk\'s builder counts against the slide\'s budget', () => {
  const space = { stations: [{ id: 'far', pos: [0, 0, 0], look: { dist: 30 }, objects: [{ type: 'mine', name: 'web', pos: [0, 0, 0], grains: 280000 }] }] };
  const deck = (n) => `---\ntitle: x\n---\n\n# one\n\n---\nspace: { at: far }\n---\n\n<StageTakeover src="figures/a.jpg" look="seamless" :n="${n}" :size="2.2" :gain="0.42" />\n`;
  const over = checkStage({ space, deck: deck(300000), deckOwn: { mine: ['pos'] } }).issues.filter((i) => i.code === 'grain-budget');
  assert.equal(over.length, 1, JSON.stringify(over));
  assert.equal(over[0].slide, 2);
  assert.match(over[0].msg, /takeover 300k, web 280k/);
  const under = checkStage({ space, deck: deck(100000), deckOwn: { mine: ['pos'] } }).issues.filter((i) => i.code === 'grain-budget');
  assert.deepEqual(under, []);
});

import { TAKEOVER_N, TAKEOVER_SHARE } from '../stage/budget.js';
import { SHARE } from '../elements/takeover/index.js';
test('the check\'s takeover numbers are the element\'s', () => {
  assert.equal(TAKEOVER_N, TAKEOVER.grains);
  assert.deepEqual(TAKEOVER_SHARE, SHARE);
});

// ---- the 'world' grains' border, turned (MasterTalk, 4 Dec: seen from the side, 40–52 s into the flight, the
// picture's straight edge read as a cut against the talk's own grains round it) ------------------------------------
import { frayOf, FRAY } from '../elements/takeover/index.js';
test('frayOf: 1 inside, thinning to 0 at the border over an uneven width, grain by grain (no straight line)', () => {
  const n = 20000, uv = new Float32Array(n * 2);
  let a = 3; const rnd = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
  for (let k = 0; k < n; k++) { uv[k * 2] = rnd(); uv[k * 2 + 1] = rnd(); }
  const f = frayOf({ n, uv }, { width: 1920, height: 1080 });
  const ar = 1920 / 1080, d = (k) => Math.min(uv[k * 2] * ar, (1 - uv[k * 2]) * ar, uv[k * 2 + 1], 1 - uv[k * 2 + 1]);
  for (let k = 0; k < n; k++) {
    assert.ok(f[k] >= 0 && f[k] <= 1);
    if (d(k) >= FRAY.width * FRAY.most) assert.equal(f[k], 1, 'inside the widest fray: whole');
  }
  // at the border nearly nothing; at the same distance from it, grains differ (a ragged edge, not a line)
  const at = (lo, hi) => [...f].filter((_, k) => d(k) >= lo && d(k) < hi);
  const edge = at(0, 0.01), mid = at(0.06, 0.08);
  assert.ok(edge.reduce((s, v) => s + v, 0) / edge.length < 0.1, 'at the border: nearly none');
  const m = mid.reduce((s, v) => s + v, 0) / mid.length, sd = Math.sqrt(mid.reduce((s, v) => s + (v - m) ** 2, 0) / mid.length);
  assert.ok(m > 0.15 && m < 0.85 && sd > 0.25, `ragged: mean ${m.toFixed(2)}, spread ${sd.toFixed(2)}`);
  assert.deepEqual([...frayOf({ n: 50, uv: uv.subarray(0, 100) }, { width: 1920, height: 1080 })], [...frayOf({ n: 50, uv: uv.subarray(0, 100) }, { width: 1920, height: 1080 })]);
});

test('\'world\': the border frays as the camera leaves the pose (uDepart), nothing at the pose', () => {
  const s = samplePixels(picture(96, 54), 96, 54, { n: 3000 });
  const b = buildTakeover({ sample: s, look: 'world', size: 2.2, gain: 0.42 }, {});
  const m = b.group.material;
  assert.match(m.vertexShader, /vAlpha \*= mix\(1\.0, aFray, uDepart\);/);
  const cam = camAt();
  b.place(cam, RECT, RECT);
  const fr = b.group.geometry.getAttribute('aFray');
  assert.equal(fr.count, s.n);
  assert.ok([...fr.array].some((v) => v < 0.5), 'grains at the border fray');
  b.group.onBeforeRender(R, null, cam);
  assert.equal(m.uniforms.uDepart.value, 0, 'at the pose: rc.2\'s border');
  cam.rotation.y = (1.5 * Math.PI) / 180; cam.updateMatrixWorld(); b.group.onBeforeRender(R, null, cam);
  assert.ok(Math.abs(m.uniforms.uDepart.value - 0.5) < 0.01, `half way at 1.5°: ${m.uniforms.uDepart.value}`);
  cam.rotation.y = (20 * Math.PI) / 180; cam.updateMatrixWorld(); b.group.onBeforeRender(R, null, cam);
  assert.equal(m.uniforms.uDepart.value, 1);
  b.dispose();
});
