// E4 (LPPM, 16 Dec 2026): hex-board reached the stage's composer through canvas.__space, scanning every canvas on the
// page for the one whose scene held its group, watched html[data-stage-layer] and [data-space-paused] by
// MutationObserver and wrote inline styles on the stage's .grain. The engine owns the picture layer now:
// ctx.layer(name) gives a builder a scene drawn after the post chain, once a frame, with the world's camera.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Mesh, PlaneGeometry, MeshBasicMaterial, PerspectiveCamera, Vector2 } from 'three';
import { createLayers, PICTURE_BLEND, LAYER_SAMPLES } from '../stage/layers.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

function stubs({ maxSamples = 4 } = {}) {
  const calls = { render: [], target: [], init: 0 };
  let rt = null;
  const renderer = {
    capabilities: { maxSamples }, autoClear: true,
    initTexture() { calls.init++; },
    getRenderTarget: () => rt, setRenderTarget(t) { rt = t; calls.target.push(t); },
    getClearColor(c) { return c; }, getClearAlpha: () => 1, setClearColor() {},
    render(scene, camera) { calls.render.push({ scene, camera, target: rt }); },
    getDrawingBufferSize(v) { return v.set(640, 360); },
  };
  const finish = { name: 'finish' }, overlay = { name: 'overlay' };
  const composer = {
    passes: [finish, overlay], _width: 320, _height: 180, _pixelRatio: 2,
    addPass(p) { this.passes.push(p); p.setSize?.(this._width * this._pixelRatio, this._height * this._pixelRatio); },
    removePass(p) { const i = this.passes.indexOf(p); if (i >= 0) this.passes.splice(i, 1); },
  };
  return { renderer, composer, calls, finish, overlay };
}
const picture = () => new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ ...PICTURE_BLEND }));

test('E4: ctx.layer gives one handle per name, one pass after finish, removed with its last user', () => {
  const { renderer, composer, overlay } = stubs();
  const camera = new PerspectiveCamera();
  const layers = createLayers({ renderer, camera, tier: 0 });
  const a = layers.get('picture');                  // before the composer: attached when it comes
  layers.attach(composer);
  const b = layers.get('picture');
  assert.equal(a.scene, b.scene);
  assert.equal(a.camera, camera);
  const added = composer.passes.filter((p) => p.isPictureLayer);
  assert.equal(added.length, 1);
  assert.equal(composer.passes.at(-1), added[0]);    // after the finish and the overlay
  assert.ok(composer.passes.indexOf(overlay) < composer.passes.indexOf(added[0]));
  assert.equal(added[0].layer.target.width, 640);    // sized as the composer sizes its passes
  const c = layers.get('other');
  assert.notEqual(c.scene, a.scene);
  assert.equal(composer.passes.filter((p) => p.isPictureLayer).length, 2);
  assert.deepEqual(layers.names, ['picture', 'other']);
  a.release();
  assert.equal(composer.passes.filter((p) => p.isPictureLayer).length, 2);   // b still holds it
  b.release(); b.release();                                                  // a second release is nothing
  assert.deepEqual(layers.names, ['other']);
  assert.equal(composer.passes.filter((p) => p.isPictureLayer).length, 1);
  // a layer made after a pass the stage added later is still drawn last
  const late = { name: 'late' }; composer.passes.push(late);
  layers.get('third');
  assert.ok(composer.passes.at(-1).isPictureLayer && composer.passes.at(-2).isPictureLayer && composer.passes.includes(late));
  assert.ok(composer.passes.indexOf(late) < composer.passes.findIndex((p) => p.isPictureLayer));
  layers.dispose();
  assert.equal(composer.passes.filter((p) => p.isPictureLayer).length, 0);
});

test('E4: samples by tier, at most what the renderer has; a layer draws once a frame, whoever asked', () => {
  assert.deepEqual(LAYER_SAMPLES, [4, 4, 2, 2]);
  const { renderer, composer, calls } = stubs({ maxSamples: 2 });
  const layers = createLayers({ renderer, camera: new PerspectiveCamera(), tier: 0 });
  layers.attach(composer);
  const a = layers.get('picture'), b = layers.get('picture');
  assert.equal(a.samples, 2);
  const m = picture(); a.scene.add(m);
  a.frame(); b.frame(); layers.endFrame();
  const pass = composer.passes.at(-1);
  assert.equal(pass.enabled, true);
  calls.render.length = 0;
  pass.render(renderer, { texture: 'write' }, { texture: 'read' });
  assert.equal(calls.render.filter((r) => r.scene === a.scene).length, 1);   // the layer's scene, once
  assert.equal(calls.render.filter((r) => r.scene === a.scene)[0].target, pass.layer.target);
  // a frame where nobody asked: not drawn
  layers.endFrame();
  assert.equal(pass.enabled, false);
  // nothing visible: not drawn either
  m.visible = false; a.frame(); layers.endFrame();
  assert.equal(pass.enabled, false);
  m.visible = true;
  // upload and warm go to the renderer
  a.upload({ isTexture: true }); assert.equal(calls.init, 1);
  m.visible = false; calls.render.length = 0; a.warm();
  assert.equal(calls.render.length, 1); assert.equal(m.visible, false);   // drawn once with everything shown, put back
});

test('E4: away follows setPaused and the layer mark; a picture showing is said once each way', () => {
  const { renderer, composer } = stubs();
  const said = [];
  const layers = createLayers({ renderer, camera: new PerspectiveCamera(), tier: 1, onShows: (on) => said.push(on) });
  layers.attach(composer);
  const L = layers.get('picture');
  const heard = [];
  const off = L.on('away', (v) => heard.push(v));
  L.scene.add(picture());
  L.frame(); layers.endFrame();
  L.frame(); layers.endFrame();
  assert.deepEqual(said, [true]);
  layers.setPaused(true);
  assert.equal(L.away, true);
  assert.deepEqual(said, [true, false]);              // a paused world: the grain comes back at once
  layers.setAway(true);                               // a plate over it as well: still away, nothing new
  layers.setPaused(false);
  assert.equal(L.away, true);
  layers.setAway(false);
  assert.equal(L.away, false);
  assert.deepEqual(heard, [true, false]);
  L.frame(); layers.endFrame();
  assert.deepEqual(said, [true, false, true]);
  // away: the frame asks, the picture is not said to show (the world is not what shows)
  layers.setAway(true);
  L.frame(); layers.endFrame();
  assert.deepEqual(said, [true, false, true, false]);
  off();
  layers.setAway(false);
  assert.deepEqual(heard, [true, false, true]);
  // the last user gone: nothing shows
  L.frame(); layers.endFrame();
  L.release();
  assert.equal(said.at(-1), false);
});

test('E4: post off lays the layer over the screen after the scene', () => {
  const { renderer, composer, calls } = stubs();
  const layers = createLayers({ renderer, camera: new PerspectiveCamera(), tier: 0 });
  layers.attach(composer);
  const L = layers.get('picture');
  L.scene.add(picture());
  L.frame(); layers.endFrame({ post: false });
  assert.equal(composer.passes.at(-1).enabled, false);   // no pass: the composer does not run
  calls.render.length = 0;
  layers.drawDirect(renderer);
  const target = composer.passes.at(-1).layer.target;
  assert.equal(target.width, 640);                       // the drawing buffer's size
  assert.equal(calls.render[0].scene, L.scene);
  assert.equal(calls.render[0].target, target);
  assert.equal(calls.render.length, 2);                   // the layer into its target, its quad onto the screen
  assert.equal(calls.render[1].target, null);
});

test('E4: the engine wires ctx.layer, the composer, the rest, resize and dispose; Stage.vue sets away and rests its grain', () => {
  const src = read('../stage/space.js');
  assert.match(src, /layer: \(name, o\) => layers\.get\(name, o\)/);
  assert.match(src, /layers\.attach\(composer\);/);
  assert.match(src, /layers\.endFrame\(\{ post: opt\.post !== false \}\);/);
  assert.match(src, /overlayPass\.drawDirect\(renderer\); layers\.drawDirect\(renderer\);/);
  assert.match(src, /layers\.setPaused\(p\);/);
  assert.match(src, /setAway\(a\) \{ layers\.setAway\(!!a\); \}/);
  assert.match(src, /layers\.dispose\(\);\n\s*composer\.dispose/);
  const vue = read('../components/Stage.vue');
  assert.match(vue, /e === 'picture'/);
  assert.match(vue, /space\?\.setAway\?\.\(/);
  assert.match(vue, /'picture-on': pictureGrain === 'on'/);
});
