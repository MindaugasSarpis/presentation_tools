// elements/takeover: a clip's last frame becomes grains in the world. The sampler, the
// placement along each pixel's line of sight, the builder in the stage's registry and
// its contract (stop clears, dispose frees, a declared grain cost), and the rule that
// the element draws in the stage's renderer. Pure maths and source reads, no WebGL.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { PerspectiveCamera, Vector3 } from 'three';
import { hasBuilder, builderFields, builderOf } from '../stage/builders.js';
import { sampleFrame, placeAlongRays, buildTakeover, isClip, TAKEOVER } from '../elements/takeover/index.js';

const here = (p) => new URL(p, import.meta.url);
const read = (p) => readFileSync(here(p), 'utf8');

// a 4 × 4 picture, luminance per pixel (grey: r = g = b), as ImageData has it
const LUM = [
  0, 0.1, 0.5, 0.9,
  0.15, 0, 0.6, 0,
  0, 0.18, 0, 0.3,
  0.8, 0, 0.05, 0,
];
function picture(lum = LUM) {
  const data = new Uint8ClampedArray(16 * 4);
  lum.forEach((l, i) => { const v = Math.round(l * 255); data.set([v, v, v, 255], i * 4); });
  return { data, width: 4, height: 4 };
}

test('sampleFrame: on a 4 × 4 picture, grains only where the luminance is above `floor`', () => {
  const floor = 0.2;
  const s = sampleFrame(picture(), { n: 2000, floor, gamma: 1, seed: 3 });
  assert.equal(s.n, 2000);
  const hit = new Set();
  for (let k = 0; k < s.n; k++) {
    const x = Math.floor(s.uv[k * 2] * 4), y = Math.floor(s.uv[k * 2 + 1] * 4);
    assert.ok(LUM[y * 4 + x] > floor, `grain ${k} on pixel (${x}, ${y}), luminance ${LUM[y * 4 + x]}`);
    hit.add(y * 4 + x);
  }
  // every pixel above the floor gets some: 0.5, 0.9, 0.6, 0.3, 0.8
  assert.deepEqual([...hit].sort((a, b) => a - b), [2, 3, 6, 11, 12]);
  // a picture all under the floor gives none
  assert.equal(sampleFrame(picture(LUM.map(() => 0.1)), { n: 50, floor }).n, 0);
});

test('sampleFrame: the same seed gives the same grains; another seed others', () => {
  const a = sampleFrame(picture(), { n: 500, seed: 7 }), b = sampleFrame(picture(), { n: 500, seed: 7 });
  assert.deepEqual([...a.uv], [...b.uv]);
  assert.deepEqual([...a.col], [...b.col]);
  const c = sampleFrame(picture(), { n: 500, seed: 8 });
  assert.notDeepEqual([...a.uv], [...c.uv]);
});

// the camera that stands where the picture was: each grain lies on its pixel's ray, so seen from
// there the grains are the picture; their depth lies between near and far
test('placeAlongRays: each grain on its own pixel\'s line of sight, between near and far', () => {
  const cam = new PerspectiveCamera(50, 16 / 9, 0.1, 1000);
  cam.position.set(3, -2, 10); cam.lookAt(5, 0, -20); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  const rect = { left: 0, top: 0, width: 1600, height: 900 }, view = rect;
  const s = sampleFrame(picture(), { n: 400, seed: 2 });
  const near = 14, far = 46;
  const p = placeAlongRays(s, cam, rect, view, { near, far });
  assert.equal(p.pos.length, s.n * 3);
  const v = new Vector3();
  for (let k = 0; k < s.n; k++) {
    v.fromArray(p.pos, k * 3);
    const z = -v.clone().applyMatrix4(cam.matrixWorldInverse).z;
    assert.ok(z >= near - 1e-3 && z <= far + 1e-3, `grain ${k} at depth ${z}`);
    v.project(cam);   // back to the screen: its pixel's uv
    assert.ok(Math.abs((v.x + 1) / 2 - s.uv[k * 2]) < 1e-4 && Math.abs((1 - v.y) / 2 - s.uv[k * 2 + 1]) < 1e-4, `grain ${k} off its ray`);
    assert.equal(p.keep[k], 1);
    // drawn the same size on screen from where it was made: its size goes with its depth
    assert.ok(Math.abs(p.size[k] - z / p.zref) < 1e-3);
  }
  // the picture's border is feathered: a grain at the very edge is dimmer than one inside
  const edge = placeAlongRays({ n: 2, uv: new Float32Array([0.001, 0.5, 0.5, 0.5]), lum: new Float32Array(2) }, cam, rect, view);
  assert.ok(edge.edge[0] < 0.1 && edge.edge[1] === 1);
  // the same seed places the same
  assert.deepEqual([...placeAlongRays(s, cam, rect, view, { seed: 4 }).pos], [...placeAlongRays(s, cam, rect, view, { seed: 4 }).pos]);
});

test('the element registers `takeover` with the stage\'s builder registry, and the registered one is what the component builds', () => {
  assert.ok(hasBuilder('takeover'));
  assert.deepEqual(builderFields('takeover'), ['sample']);
  assert.equal(builderOf('takeover'), buildTakeover);
  const comp = read('../components/StageTakeover.vue');
  assert.match(comp, /builderOf\('takeover'\)/);
  // a talk that registered its own first (an eject) keeps it: the element registers only where none is
  assert.match(read('../elements/takeover/index.js'), /if \(!hasBuilder\('takeover'\)\) registerBuilder\('takeover', buildTakeover/);
});

test('the builder\'s contract: a declared grain cost, stop() clears its state, dispose() frees its GPU memory', () => {
  const s = sampleFrame(picture(), { n: 300, seed: 1 });
  const b = buildTakeover({ sample: s }, {});
  assert.equal(b.grains, 300);
  assert.equal(TAKEOVER.grains, 140000);
  assert.equal(b.group.name, 'takeover');
  assert.equal(b.group.visible, false);   // nothing shows before it is placed
  const cam = new PerspectiveCamera(50, 16 / 9, 0.1, 1000); cam.updateMatrixWorld();
  const r = { left: 0, top: 0, width: 1600, height: 900 };
  b.place(cam, r, r);
  assert.equal(b.group.visible, true);
  b.reveal(0.6); b.fade(0.5);
  assert.equal(b.group.material.uniforms.uReveal.value, 0.6);
  b.stop();
  assert.equal(b.group.visible, false);
  assert.equal(b.group.material.uniforms.uReveal.value, 0);
  assert.equal(b.group.material.uniforms.uFade.value, 1);
  let freed = 0;
  b.group.geometry.addEventListener('dispose', () => freed++);
  b.group.material.addEventListener('dispose', () => freed++);
  b.dispose();
  assert.equal(freed, 2);
});

test('a clip or a still: the last frame of a clip, the picture of a still', () => {
  for (const s of ['videos/a.mp4', 'clip.webm', 'x/y.MOV', 'a.m4v?x=1', 'b.mp4#t=3']) assert.ok(isClip(s), s);
  for (const s of ['figures/a.jpg', 'b.png', 'c.webp', 'mp4.jpg']) assert.ok(!isClip(s), s);
});

// spec 6.2: one renderer. The element and its component draw into the stage's; neither makes a
// WebGL context of its own
test('the element draws in the stage\'s renderer: no WebGLRenderer, no WebGL context of its own', () => {
  const files = readdirSync(here('../elements/takeover/')).filter((f) => /\.(js|vue|mjs)$/.test(f)).map((f) => `../elements/takeover/${f}`);
  for (const f of [...files, '../components/StageTakeover.vue']) {
    const src = read(f);
    assert.doesNotMatch(src, /new WebGLRenderer\b/, f);
    assert.doesNotMatch(src, /getContext\(\s*['"](webgl|webgl2|experimental-webgl)['"]/, f);
  }
});

// spec 6.6: an element is a folder with its index.js, fallback.json (its plate recipe), README.md
// with a working example slide, and a test
test('the element\'s folder: index.js, fallback.json, README.md with a working slide; exported from the package', () => {
  const fb = JSON.parse(read('../elements/takeover/fallback.json'));
  assert.equal(fb.plate, true);
  assert.ok(fb.hold > 0 && fb.fps > 0);
  const readme = read('../elements/takeover/README.md');
  // (rc.4: the example asks for 500 000, what a detailed full frame wants; the default stays 140 000)
  assert.match(readme, /<StageTakeover src="[^"]+" :n="500000" \/>/);
  assert.match(readme, /dim: 0/);
  assert.match(read('../index.js'), /from '\.\/elements\/takeover\/index\.js'/);
  const pkg = JSON.parse(read('../package.json'));
  assert.ok(pkg.files.includes('elements'));
});

// Without a world the slide's plate plays under the still, which fades onto it as the live hand-over
// does (fallback.js handOverWithout): plates first, never a bare still where a plate exists
test('StageTakeover follows the layer and the plate off <html> where the world cannot run', () => {
  const src = read('../components/StageTakeover.vue');
  assert.match(src, /import \{[^}]*\bhandOverWithout\b[^}]*\} from '\.\.\/stage\/fallback\.js'/);
  assert.match(src, /attributeFilter: \['data-stage-layer', 'data-stage-plate'\]/);
  assert.match(src, /whenEntered\((useIsSlideActive\(\)|active)/);
  if (!/whenEntered\(useIsSlideActive/.test(src)) assert.match(src, /const active = useIsSlideActive\(\)/);
  assert.doesNotMatch(src, /\bonSlideEnter\(/);
  assert.match(src, /addEventListener\('slidev-stage:fallback', onFallback\)/);
  assert.match(src, /addEventListener\('slidev-stage:rebuilt', onRebuilt\)/);
  assert.match(src, /whenGateOpen\(/);
  // no advance of its own: the slide goes on when the presenter presses
  assert.doesNotMatch(src, /\bnext\(\)|advance/);
});

test('the venue deck carries the takeover as slide 9; slides 1–8 stay where they are (rc.5: 10 layout none, 11 the world look; rc.6: 12 seamless; rc.8: 14 a second clipAt track, 15 a player that goes on a click; rc.9: 16 a world click and a text click)', () => {
  const deck = read('../example/venue.md');
  const slides = deck.split(/^---$/m);
  // headmatter (2 parts: the open and the close), then each slide's frontmatter and body
  assert.match(deck, /^# The venue deck: sixteen slides/m);
  assert.match(deck, /<StageTakeover src="[^"]+" :n="140000" \/>/);
  const bodies = [];
  for (let i = 2; i < slides.length; i += 2) bodies.push(slides[i]);
  assert.match(bodies[0], /# Venue/);
  assert.match(bodies[6], /advance-on-end/);
  assert.match(bodies[7], /# After the long clip/);
  assert.match(bodies[8], /<StageTakeover /);
  assert.match(slides[19], /\nlayout: none\n/);
  assert.match(bodies[10], /<StageTakeover [^>]*look="world"/);
  assert.match(bodies[11], /<StageTakeover [^>]*look="seamless"/);
  assert.match(bodies[12], /<StageSoundtrack [^>]*:clip-at="0"/);
  assert.match(bodies[13], /<StageSoundtrack src="audio\/venue_cue2\.ogg" [^>]*:clip-at="0"/);
  assert.doesNotMatch(bodies[13], /<VideoPlayer/, 'slide 14 has no clip: slide 15\'s player is the only one near it');
  assert.match(bodies[14], /<VideoPlayer v-if="\$clicks < 1"/);
  // rc.9: 16, a click that changes the world (a step) and one that brings only text
  assert.match(slides[31], /\nclicks: 2\n/);
  assert.match(bodies[15], /<StageSteps :clicks="\{ 1: \{ venueMark: 1 \} \}" \/>/);
  assert.match(bodies[15], /<div v-click="2" class="venue-text-click">/);
  assert.equal(bodies.length, 16);
});

// the plumbing <StageDepthGrains> and <StageTakeover> share (stage/hand-over.js): the world's handles
// as Stage.vue leaves them on the page, none once the stage has fallen back
import { stageHandles, fellBack } from '../stage/hand-over.js';
test('stageHandles: the engine, its scene and the camera the render pass draws with; none once fallen back', () => {
  const camera = {}, scene = {};
  const canvas = { __space: { scene, composer: { passes: [{ camera }] }, tier: 1 } };
  const rootEl = { dataset: {}, __space: { setPose() {} }, querySelector: () => canvas };
  const html = { dataset: {} };
  const doc = { querySelector: (q) => (q === '.stage' ? rootEl : null), documentElement: html };
  const s = stageHandles(doc);
  assert.equal(s.camera, camera); assert.equal(s.h.scene, scene); assert.equal(s.canvas, canvas); assert.equal(s.api, rootEl.__space);
  assert.equal(fellBack(doc), false);
  rootEl.dataset.stageFallback = 'no-webgl2'; html.dataset.stageFallback = 'no-webgl2';
  assert.equal(stageHandles(doc), null);
  assert.equal(fellBack(doc), true);
  assert.equal(stageHandles({ querySelector: () => null, documentElement: { dataset: {} } }), null);
  assert.match(read('../components/StageDepthGrains.vue'), /from '\.\.\/stage\/hand-over\.js'/);
  assert.match(read('../components/StageTakeover.vue'), /from '\.\.\/stage\/hand-over\.js'/);
});
