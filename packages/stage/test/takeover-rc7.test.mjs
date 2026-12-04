// rc.7: rc.6's review. I1: the 'seamless' world set was made visible from the overlay's onBeforeRender, after the
// scene pass, so on an abrupt departure (a path's snap, setPose immediate, a scrub, recorded mode's jump) one frame
// had the overlay already thinned and dimmed and the world set not yet drawn: a dim frame. Now the world set stays in
// the scene from its placing on, and its grains not yet started are clipped (aRank ≥ uGrow: at the pose, all of them),
// so its own onBeforeRender reads the camera before the scene pass every frame. I2: drawn straight onto the screen
// (post off: the light mode), the overlay's light was a sum over a fixed expected weight, so thinning it (uKeep)
// darkened it on top of uMix; it now divides by the share kept. M6: the deck check reads a whole <StageTakeover …>
// tag (over lines, a `>` inside an attribute) and says when it cannot read `n`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera } from 'three';
import { buildTakeover, takeoverPlan, crossOf, crossShares } from '../elements/takeover/index.js';
import { samplePixels } from '../stage/depth-grains.js';
import { takeoverTags, takeoverGrains } from '../stage/budget.js';
import { checkStage } from '../bin/check.mjs';

const RECT = { left: 0, top: 0, width: 1920, height: 1080 };
const PATH = [[0, { at: [0, 0, 0], dist: 30 }], [6, { at: [0, 0, 0], dist: 30, yaw: 38 }]];
const R = { getRenderTarget: () => null, getDrawingBufferSize: (v) => v.set(1600, 900), domElement: { height: 900, getBoundingClientRect: () => ({ height: 900 }) } };
function picture(w, h) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) { const x = i % w, y = (i / w) | 0; data.set([(x * 53 + y * 7) % 256, (x * 11 + y * 29) % 256, (x * 3 + y * 61) % 256, 255], i * 4); }
  return data;
}
const camAt = () => { const c = new PerspectiveCamera(50, 16 / 9, 0.1, 1000); c.updateMatrixWorld(); return c; };
function seamless() {
  const plan = takeoverPlan({ look: 'seamless', n: 400, size: 2.2, gain: 0.42 }, { tier: 0, rect: RECT, path: PATH });
  const px = picture(48, 27);
  const sample = samplePixels(px, 48, 27, { ...plan.sample, w: 48, h: 27 });
  const world = { ...plan.world.build, sample: samplePixels(px, 48, 27, { ...plan.world.sample, w: 48, h: 27 }) };
  return buildTakeover({ sample, ...plan.build, world, name: 'takeover:3' }, {});
}
// one frame as the renderer draws it, recording what each set drew with: the scene pass (each visible part), then the overlay
function frame(b, cam) {
  const drew = {};
  for (const p of b.parts ?? []) if (p.group.visible) { p.group.onBeforeRender(R, null, cam); drew.world = { grow: p.group.material.uniforms.uGrow.value, fade: p.group.material.uniforms.uFade.value }; }
  if (b.group.visible) { b.group.onBeforeRender(R, null, cam); const u = b.group.material.uniforms; drew.overlay = { mix: u.uMix.value, keep: u.uKeep.value }; }
  return drew;
}

// ---- I1 -------------------------------------------------------------------------------------------------
test('I1: the camera jumps half way out in one frame: that frame draws the world grains with the overlay\'s share, no dim frame', () => {
  const b = seamless(), w = b.parts[0];
  const no = b.group.geometry.getAttribute('position').count, nw = w.group.geometry.getAttribute('position').count;
  const cam = camAt();
  b.place(cam, RECT, RECT); b.reveal(1);
  // at the pose: the world set is in the scene, every grain of it clipped (none started)
  let d = frame(b, cam);
  assert.ok(d.world, 'the world set is in the scene pass from its placing on');
  assert.equal(d.world.grow, 0, 'at the pose: no world grain started (all clipped)');
  assert.equal(d.overlay.mix, 1);
  // one frame: from the pose to 1.5° (uDepart 0.5)
  cam.rotation.y = (1.5 * Math.PI) / 180; cam.updateMatrixWorld();
  d = frame(b, cam);
  const k = crossShares(crossOf(0.5), no, nw);
  assert.ok(d.world, 'the world set drawn in the same frame');
  assert.ok(Math.abs(d.world.grow - k.grow) < 1e-9, `the world grains at this frame's share: ${d.world.grow} vs ${k.grow}`);
  assert.ok(Math.abs(d.overlay.mix - k.mix) < 1e-9 && Math.abs(d.overlay.keep - k.keep) < 1e-9, 'the overlay at the same frame\'s share');
  b.dispose();
});

test('I1: the world grains not started are clipped in the vertex shader (no fragment), so at the pose the set draws nothing', () => {
  const b = seamless(), vs = b.parts[0].group.material.vertexShader;
  assert.match(vs, /if \(aRank >= uGrow\) \{ gl_Position = vec4\(2\.0, 2\.0, 2\.0, 1\.0\); gl_PointSize = 0\.0; \}/);
  const r = b.parts[0].group.geometry.getAttribute('aRank').array;
  assert.ok(Math.min(...r) >= 0, 'every rank ≥ 0 = uGrow at the pose');
  b.dispose();
});

// ---- I2 -------------------------------------------------------------------------------------------------
test('I2: drawn straight onto the screen, the overlay\'s light is divided by the share of its grains kept', () => {
  const b = seamless(), fs = b.group.material.fragmentShader;
  assert.match(fs, /uniform float uDirect, uDen0, uKeep;/);
  assert.match(fs, /vec4\(vLight \* w \/ \(uDen0 \* max\(uKeep, 1e-3\)\), 1\.0\)/);
  // its light then: uMix × (the kept grains' sum ≈ keep × the full sum) / keep = uMix × the full sum, as through the composite
  const no = b.group.geometry.getAttribute('position').count, nw = b.parts[0].group.geometry.getAttribute('position').count;
  for (const c of [0.25, 0.5, 0.75]) {
    const k = crossShares(c, no, nw), direct = k.mix * (k.keep * 1) / Math.max(k.keep, 1e-3);
    assert.ok(Math.abs(direct - k.mix) < 1e-9);
  }
  b.dispose();
});

// ---- M6 -------------------------------------------------------------------------------------------------
test('M6: takeoverTags reads a whole tag: over lines, with a `>` inside an attribute; `n` literal or not', () => {
  const body = `<StageTakeover
  src="figures/a.jpg"
  alt="a > b"
  look="seamless"
  :n="300000"
/>
<StageTakeover src="b.jpg" :n="grains" />
<StageTakeover src="c.jpg" n="200000" />
<StageTakeover src="d.jpg" />`;
  const t = takeoverTags(body);
  assert.equal(t.length, 4);
  assert.deepEqual(t.map((x) => [x.look, x.n, x.nText, x.line]), [['seamless', 300000, '300000', 1], [null, null, 'grains', 7], [null, 200000, '200000', 8], [null, null, null, 9]]);
  // counted: a literal n by the share; an n it cannot read as the default
  assert.equal(takeoverGrains(body, 0), 300000 + 140000 + 200000 + 140000);
  assert.equal(takeoverTags('<!-- <StageTakeover src="a.jpg" :n="1" /> -->').length, 0);
});

const SPACE = { stations: [{ id: 'far', pos: [0, 0, 0], look: { dist: 30 } }] };
test('M6: slidev-stage-check refuses a bad look in a tag over lines, and warns when it cannot read `n`', () => {
  const deck = `---\ntitle: x\n---\n\n# one\n\n---\nspace: { at: far }\n---\n\n<StageTakeover\n  src="figures/a.jpg"\n  alt="x > y"\n  look="wrold"\n/>\n\n---\n\n<StageTakeover src="figures/a.jpg" :n="grains" />\n`;
  const r = checkStage({ space: SPACE, deck });
  const bad = r.issues.filter((p) => p.code === 'bad-prop');
  assert.equal(bad.length, 2, JSON.stringify(r.issues));
  assert.equal(bad[0].slide, 2); assert.equal(bad[0].level, 'error'); assert.match(bad[0].msg, /not 'wrold'/);
  assert.equal(bad[0].line, 11);
  assert.equal(bad[1].slide, 3); assert.equal(bad[1].level, 'warning');
  assert.match(bad[1].msg, /:n="grains" is not a number the check can read: counted as 140 000/);
});

// ---- the headless tools (rc.7, top priority): a takeover slide came out black in slidev-stage-shots ------------------
// (a) 'seamless': the world grains were switched on after the scene pass (I1 above); shots draws one frame after an
// undrawn run, so they were never drawn. (b) every look: shots photographed as soon as the world had settled, mid
// hand-over, and its finish() jumped the still's dissolve to its end ('world': uReveal 0.09 at the shot). The takeover
// now holds the page busy (stage/busy.js) from its arrival until its grains stand revealed and the still has gone.
import { readFileSync } from 'node:fs';
import { holdBusy, pageBusy } from '../stage/busy.js';
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
test('holdBusy: busy until released, or until its cap', async () => {
  assert.equal(pageBusy(), false);
  const a = holdBusy(), b = holdBusy({ maxMs: 30 });
  assert.equal(pageBusy(), true);
  a(); assert.equal(pageBusy(), true, 'b still holds');
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(pageBusy(), false, 'b let go at its cap');
  a(); // twice is harmless
});
test('the space counts the page busy as a form still moving; the recorder reads the space\'s busy', () => {
  assert.match(read('../stage/space.js'), /if \(pageBusy\(\)\) return true;/);
  assert.match(read('../bin/lib/record-page.mjs'), /assembled: !st \|\| \(document\.documentElement\.hasAttribute\('data-space-assembled'\) && !\(sp && sp\.busy\)\)/);
  // shots' state already reads it: assembled && !api.busy
  assert.match(read('../bin/shots.mjs'), /!read\(\(\) => api\?\.busy, false\)/);
});
test('StageTakeover holds the page busy from its arrival until the hand-over is done, and lets go on every other way out', () => {
  const src = read('../components/StageTakeover.vue');
  assert.match(src, /import \{ holdBusy \} from '\.\.\/stage\/busy\.js'/);
  // held on a live arrival (and a rebuild), let go when the hand-over ends
  assert.match(src, /if \(live\.value\) busy = holdBusy\(\)/);
  const takeOver = src.slice(src.indexOf('async function takeOver('), src.indexOf('\nfunction ramp('));
  // each way the hand-over ends: grains revealed and the still gone, or no grains (fallback, no world, no frame, an error)
  assert.ok((takeOver.match(/settled\(\)/g) || []).length >= 7, `settled() on every way out: ${(takeOver.match(/settled\(\)/g) || []).length}`);
  assert.match(src, /function leave\(\) \{\n  settled\(\)/);
  assert.match(src, /run\+\+; clear\(\); drop\(\); settled\(\)/);
});

// ---- a root-absolute src under a base (GitHub Pages: /<repo>/<talk>/; the venue zip: ./) -------------------------------
import { publicUrl } from '../stage/asset-url.js';
test('publicUrl: a deck\'s public path against the base it was built for (dev /, Pages a sub-path, the venue zip ./)', () => {
  for (const [base, root, rel] of [['/', '/figures/a.jpg', '/figures/a.jpg'], ['/repo/talk/', '/repo/talk/figures/a.jpg', '/repo/talk/figures/a.jpg'], ['./', './figures/a.jpg', './figures/a.jpg']]) {
    assert.equal(publicUrl('/figures/a.jpg', base), root, `root-absolute under ${base}`);
    assert.equal(publicUrl('figures/a.jpg', base), rel, `relative under ${base}`);
  }
  // already under the base, a full URL, blob, data, //host: as they are
  assert.equal(publicUrl('/repo/talk/figures/a.jpg', '/repo/talk/'), '/repo/talk/figures/a.jpg');
  for (const u of ['https://x.org/a.jpg', 'blob:null/1', 'data:image/png;base64,AA', '//cdn.x/a.jpg']) assert.equal(publicUrl(u, '/repo/talk/'), u);
  assert.equal(publicUrl('/figures/a.jpg', '/repo/talk'), '/repo/talk/figures/a.jpg', 'a base without its slash');
});
test('StageTakeover and StageDepthGrains resolve their sources with publicUrl', () => {
  for (const f of ['../components/StageTakeover.vue', '../components/StageDepthGrains.vue']) {
    const src = read(f);
    assert.match(src, /import \{ publicUrl \} from '\.\.\/stage\/asset-url\.js'/, f);
    assert.match(src, /const url = \(p\) => publicUrl\(p, base\)/, f);
  }
});
