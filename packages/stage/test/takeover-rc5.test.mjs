// rc.5: the owner's look for the takeover (4 Dec 2026, look A of the comparison): `look: 'world'` is rc.2's
// path, the brightness-weighted cloud drawn in the world under the post chain, with rc.2's sampling and its
// size/gain meaning; `look: 'overlay'` (the default) is rc.3/rc.4's, the grains that are the still. And the
// review of rc.4: a plate slide whose page never draws as a layout keeps its plate across steps; the slide
// warnings read the values the stage uses. Pure maths and source reads, no WebGL (the looks on screen: the
// venue suite and the comparison renders in the rc.5 report).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PerspectiveCamera, AdditiveBlending } from 'three';
import { buildTakeover, placeAlongRays, takeoverPlan, TAKEOVER, TAKEOVER_WORLD, LOOKS, slideWarnings } from '../elements/takeover/index.js';
import { samplePixels, makeDepthGrains } from '../stage/depth-grains.js';
import { plateSlots } from '../stage/fallback.js';
import { scrimDim } from '../stage/scrim.js';

const here = (p) => new URL(p, import.meta.url);
const read = (p) => readFileSync(here(p), 'utf8');

function picture(w, h) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const x = i % w, y = (i / w) | 0;
    data.set([(x * 53 + y * 7) % 256, (x * 11 + y * 29) % 256, (x * 3 + y * 61) % 256, 255], i * 4);
  }
  return data;
}
const camAt = () => { const c = new PerspectiveCamera(50, 16 / 9, 0.1, 1000); c.position.set(-600, 120, 0); c.updateMatrixWorld(); return c; };
const RECT = { left: 0, top: 0, width: 1920, height: 1080 };

// rc.2's builder (tag v1.0.0-rc.2, elements/takeover/index.js), as it was: the engine's depth grains at a fixed
// scale, each grain's own size times its depth over the reference, placed along the rays
function rc2Takeover(s, { size, gain }) {
  const n = s.n;
  const blank = { pos: new Float32Array(n * 3), keep: new Float32Array(n).fill(1), flag: new Float32Array(n), edge: new Float32Array(n).fill(1) };
  const pts = makeDepthGrains(s, blank, { s0: 1, size, gain, name: 'takeover' });
  const base = pts.geometry.getAttribute('aSize').array.slice();
  return {
    pts,
    place(camera, rect, view) {
      const p = placeAlongRays(s, camera, rect, view, {});
      pts.geometry.getAttribute('position').array.set(p.pos);
      pts.geometry.getAttribute('aEdge').array.set(p.edge);
      const sz = pts.geometry.getAttribute('aSize');
      for (let k = 0; k < n; k++) sz.array[k] = base[k] * p.size[k];
    },
  };
}

// ---- the look ---------------------------------------------------------------------------------------
test('two looks, \'overlay\' the default; an unknown one is refused', () => {
  assert.deepEqual(LOOKS.slice(0, 2), ['overlay', 'world']);   // rc.6 adds 'seamless' (takeover-rc6.test.mjs)
  assert.equal(TAKEOVER.look, 'overlay');
  const s = samplePixels(picture(8, 4), 8, 4, { n: 20 });
  assert.throws(() => buildTakeover({ sample: s, look: 'cloud' }, {}), /look/);
  assert.throws(() => takeoverPlan({ look: 'cloud' }, { tier: 0, rect: RECT }), /look/);
});

test('look \'world\' samples as rc.2 did: 960 wide at the picture\'s shape, by brightness, rc.2\'s gamma, floor, sat and norm', () => {
  const plan = takeoverPlan({ look: 'world', n: 500000, size: 2.2, gain: 0.42 }, { tier: 0, rect: RECT });
  assert.deepEqual(plan.sample, { n: 500000, w: 960, h: 540, layout: 'density', gamma: 1.7, floor: 0.035, sat: 1.35, norm: 0.55 });
  assert.equal(plan.build.look, 'world');
  assert.equal(plan.build.size, 2.2);
  assert.equal(plan.build.gain, 0.42);
  // the sample is rc.2's: sampleFrame(frame, { n, w, h }) on samplePixels' own defaults
  const px = picture(96, 54);
  const a = samplePixels(px, 96, 54, plan.sample), b = samplePixels(px, 96, 54, { n: 500000 });
  assert.deepEqual([...a.uv.subarray(0, 4000)], [...b.uv.subarray(0, 4000)]);
  assert.deepEqual([...a.col.subarray(0, 6000)], [...b.col.subarray(0, 6000)]);
  // a lower tier: fewer grains, each larger by 1/√share (rc.2's)
  const t2 = takeoverPlan({ look: 'world', n: 500000, size: 2.2, gain: 0.42 }, { tier: 2, rect: RECT });
  assert.equal(t2.sample.n, 200000);
  assert.ok(Math.abs(t2.build.size - 2.2 / Math.sqrt(0.4)) < 1e-12);
  // rc.2's h: round(960 × height / width)
  assert.equal(takeoverPlan({ look: 'world' }, { tier: 0, rect: { width: 1000, height: 333 } }).sample.h, Math.round(960 * 333 / 1000));
  // its defaults are rc.2's (a grain 0.5 units at the reference depth, the frame's light at 1.3)
  const d = takeoverPlan({ look: 'world' }, { tier: 0, rect: RECT });
  assert.equal(d.sample.n, TAKEOVER.grains);
  assert.equal(d.build.size, TAKEOVER_WORLD.size);
  assert.equal(d.build.gain, TAKEOVER_WORLD.gain);
  assert.equal(TAKEOVER_WORLD.size, 0.5);
  assert.equal(TAKEOVER_WORLD.gain, 1.3);
});

test('look \'overlay\' plans as rc.4 did (one grain a pixel of a grid of about n cells)', () => {
  const plan = takeoverPlan({ n: 500000 }, { tier: 0, rect: RECT });
  const ar = 1920 / 1080, w = Math.round(Math.sqrt(500000 * ar));
  assert.deepEqual(plan.sample, { n: 500000, w, h: Math.round(w / ar), layout: 'even', jitter: TAKEOVER.jitter, gamma: TAKEOVER.gamma, floor: TAKEOVER.floor, sat: TAKEOVER.sat, norm: TAKEOVER.norm });
  assert.equal(plan.build.look, 'overlay');
  assert.equal(plan.build.size, TAKEOVER.size);
  assert.equal(plan.build.gain, TAKEOVER.gain);
  assert.equal(plan.build.turned, 'sheet');
  assert.equal(takeoverPlan({ n: 500000, layout: 'density' }, { tier: 1, rect: RECT }).sample.w, 960);
});

test('the \'world\' builder is rc.2\'s: the same grains, sizes, colours and shader, in the scene, under the post chain', () => {
  const s = samplePixels(picture(96, 54), 96, 54, { n: 3000 });
  const warned = [], was = console.warn;
  console.warn = (...a) => warned.push(a.join(' '));
  let b;
  try { b = buildTakeover({ sample: s, look: 'world', size: 2.2, gain: 0.42 }, {}); } finally { console.warn = was; }
  assert.deepEqual(warned, [], 'rc.2\'s numbers on the world look: no warning');
  assert.notEqual(b.layer, 'overlay');
  assert.equal(b.grains, s.n);
  assert.equal(b.group.visible, false);
  const ref = rc2Takeover(s, { size: 2.2, gain: 0.42 });
  b.place(camAt(), RECT, RECT);
  ref.place(camAt(), RECT, RECT);
  assert.equal(b.group.visible, true);
  for (const name of ['position', 'aColor', 'aSize', 'aSeed', 'aEdge', 'aKeep', 'aFlag']) {
    assert.deepEqual([...b.group.geometry.getAttribute(name).array], [...ref.pts.geometry.getAttribute(name).array], name);
  }
  const m = b.group.material, r = ref.pts.material;
  // (rc.6: rc.2's with the border's fray as the camera leaves the pose, off at it: takeover-rc6.test.mjs)
  assert.equal(m.vertexShader.replace('attribute float aFray;\nuniform float uDepart;\n', '').replace('  vAlpha *= mix(1.0, aFray, uDepart);\n', ''), r.vertexShader);
  assert.equal(m.uniforms.uDepart.value, 0);
  assert.equal(m.fragmentShader, r.fragmentShader);
  assert.equal(m.blending, AdditiveBlending);
  assert.equal(m.uniforms.uGain.value, 0.42);
  assert.equal(m.uniforms.uS0.value, 1);
  // the contract: reveal, fade, stop, dispose
  b.reveal(0.5); assert.equal(m.uniforms.uReveal.value, 0.5);
  b.fade(0.25); assert.equal(m.uniforms.uFade.value, 0.25);
  b.stop(); assert.equal(b.group.visible, false); assert.equal(m.uniforms.uReveal.value, 0); assert.equal(m.uniforms.uFade.value, 1);
  b.dispose();
});

test('StageTakeover: the prop `look`, the plan the element makes, the gain warning and slide warnings for \'overlay\' only', () => {
  const src = read('../components/StageTakeover.vue');
  // (rc.6: no Vue validator; the component warns with the element's message: takeover-rc6.test.mjs)
  assert.match(src, /\n  look: \{ type: String, default: TAKEOVER\.look \},/);
  // size, gain and the sampler's numbers mean what the look says: no default of their own on the component
  for (const k of ['size', 'gain', 'gamma', 'floor', 'sat', 'norm']) assert.match(src, new RegExp(`\\n  ${k}: \\{ type: Number \\},`), k);
  assert.match(src, /const plan = takeoverPlan\(\{ \.\.\.props, look \}, \{ tier, rect, path: readPath\(sp\?\.path\) \}\)/);
  assert.match(src, /sampleFrame\(frame, plan\.sample\)/);
  assert.match(src, /build\(\{ sample, \.\.\.plan\.build, world: [^\n]*, name: 'takeover:' \+ page\(\) \}, \{\}\)/);
  // (rc.6: and 'seamless', whose hand-over is the overlay's)
  assert.match(src, /if \(!warned && look !== 'world'\)/);
});

test('StageTakeover, look \'world\': the grains light as the still lets go (rc.2); a hand-back or a rebuild reveals them whole', () => {
  const src = read('../components/StageTakeover.vue');
  assert.match(src, /b\.reveal\(world && !covered && !going \? 0 : 1\)/);
  assert.match(src, /if \(world\) ramp\(id, b\)/);
  assert.match(src, /b\.reveal\(Math\.min\(1, k \* 1\.3\)\)/);
});

// ---- the review of rc.4 -------------------------------------------------------------------------------
test('plateSlots: a slide is asked for once its page has drawn with no covering clip, or once it is past its wait (and stays so)', () => {
  const urls = () => ['x'];
  const clip = { 1: false, 2: null, 3: true, 4: null };
  const of = (n) => clip[n];
  assert.deepEqual(plateSlots([1, 2, 3, 4], { dead: {}, urls, clipOf: of, past: {} }), [1]);
  assert.deepEqual(plateSlots([1, 2, 3, 4], { dead: {}, urls, clipOf: of, past: { 2: true, 3: true } }), [1, 2]);
  assert.deepEqual(plateSlots([1, 2, 3, 4], { dead: { 1: true }, urls, clipOf: of, past: { 2: true } }), [2]);
  assert.deepEqual(plateSlots([1, 2], { dead: {}, urls: () => [], clipOf: of, past: { 2: true } }), []);
});

test('StagePlate: the wait is per slide and sticks (a page without .slidev-layout keeps its plate across steps)', () => {
  const src = read('../components/StagePlate.vue');
  // without a plate index (with one, the index says which slides have plates: no wait at all)
  assert.match(src, /return plateSlots\(windowOf\(\), \{ dead, urls: \(n\) => urlsOf\(\{ no: n, k: 0 \}\), clipOf, past \}\)/);
  assert.match(src, /for \(const n of windowOf\(\)\) if \(clipCovers\(n\) === null\) past\[n\] = true/);
  assert.doesNotMatch(src, /late\.value = false/);
  assert.match(read('../scripts/venue.mjs'), /scenario\('plates-layout-none-keeps-its-plate'/);
  assert.match(read('../example/venue.md'), /\nlayout: none\n/);
});

test('scrimDim: the slide\'s, else the layout\'s (the deck\'s layoutDim over the defaults), else the deck\'s dim, else 0.6', () => {
  assert.equal(scrimDim({ space: { dim: 0 }, layout: 'default' }), 0);
  assert.equal(scrimDim({ space: { dim: 0.3 }, layout: 'cover' }), 0.3);
  assert.equal(scrimDim({ layout: 'cover' }), 0.15);
  assert.equal(scrimDim({ layout: 'default' }), 0.6);
  assert.equal(scrimDim({}), 0.6);
  assert.equal(scrimDim({ layout: 'default', stage: { dim: 0 } }), 0);
  assert.equal(scrimDim({ layout: 'mine', stage: { layoutDim: { mine: 0 } } }), 0);
  assert.equal(scrimDim({ layout: 'cover', stage: { layoutDim: { cover: 0.4 } } }), 0.4);
  assert.equal(scrimDim({ layout: 'default', stop: true }), 0);
  assert.equal(scrimDim({ space: { dim: 2 } }), 1);
  assert.match(read('../components/Stage.vue'), /scrimDim\(\{ space: frontmatterSpace\.value, layout: frontmatter\.value\.layout, stage: CFG, stop: !!stopId\.value \}\)/);
});

test('slideWarnings reads the values the stage uses: the deck\'s dim or layoutDim, a station\'s sway', () => {
  // as the stage has them: no warning
  assert.deepEqual(slideWarnings({ at: 'far' }, { dim: 0, sway: 0 }), []);
  // the slide's own still count when nothing else is known (rc.4's call)
  assert.deepEqual(slideWarnings({ dim: 0, sway: 0 }), []);
  assert.equal(slideWarnings({ at: 'far' }).length, 2);
  // the effective values win over the slide's frontmatter
  assert.equal(slideWarnings({ dim: 0, sway: 0 }, { dim: 0.6, sway: 2.5 }).length, 2);
  assert.match(slideWarnings({}, { dim: 0.6, sway: 0 })[0], /space\.dim 0\.6/);
  assert.deepEqual(slideWarnings({ path: [[0, {}]] }, { dim: 0, sway: 2.5 }), []);   // a path: no sway asked for
  const comp = read('../components/StageTakeover.vue');
  assert.match(comp, /slideWarnings\(sp, \{ dim: scrimDim\(\{ space: sp, layout: fm\?\.layout, stage: configs\?\.stage \}\), sway: s\.api\.swayOf\?\.\(sp\) \}\)/);
  assert.match(read('../stage/space.js'), /swayOf\(p\) \{ return resolve\(\{ at: 'wide', \.\.\.\(p \|\| \{\}\) \}\)\.sway \?\? 2\.5; \}/);
});

test('the venue suite asserts slide 4\'s plate plays, and runs the takeover\'s scenarios on the world look too', () => {
  const v = read('../scripts/venue.mjs');
  assert.match(v, /slide 4's plate was not played/);
  for (const n of ['takeover-world-grains-and-plate', 'takeover-world-rebuild-keeps-still-gone', 'takeover-world-late-boot-plate']) assert.match(v, new RegExp(`'${n}'`));
  assert.match(read('../example/venue.md'), /<StageTakeover src="figures\/venue_last\.png" look="world" /);
});

test('the element README: both looks, in the comparison\'s words; the turned row says where uDepart starts', () => {
  const r = read('../elements/takeover/README.md');
  assert.match(r, /`look`/);
  assert.match(r, /bright cloud/);
  assert.match(r, /visible switch/);
  assert.match(r, /invisible switch/);
  assert.doesNotMatch(r, /\(from 3°\)/);
});
