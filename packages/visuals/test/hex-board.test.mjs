// hex-board: its test pictures are the same bytes everywhere, and its layout holds in every state. No browser, no
// GPU (the frames are `visuals shot hex-board`, the colours `hex-board/check/fidelity.mjs`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { ROOT } from '../lib/manifest.mjs';
import { testPicture, TEST_PICTURES } from '../hex-board/pictures.js';
import { makeModel, plan, compactPatch, assign, lattice, arriveWait, LAYOUT_DEFAULTS, HEX } from '../hex-board/layout.js';
import { SAMPLE } from '../hex-board/sample.js';
import { objectPosition, textureCap, capped, boardFields, panelFields, PANEL_DEFAULTS, TEX_CAP } from '../hex-board/fields.js';
import { framing, BOX } from '../hex-board/tile.js';
import { Layer } from '../hex-board/layer.js';
import { Scene, Mesh, PlaneGeometry, MeshBasicMaterial, PerspectiveCamera } from 'three';

const meta = JSON.parse(readFileSync(join(ROOT, 'hex-board', 'visual.json'), 'utf8'));

// the pictures the preview, the goldens and the fidelity check draw: pinned (an edit of pictures.js that moves a
// pixel is a new version, with new goldens)
const PINS = {
  'test:chart': [720, 720, '54650383f1274bf69c60bf79ddf8d0b673033530206733ae8dc3c441c38a263d'],
  'test:portrait': [720, 720, '759b563a6b8e02b5d78e5c5aeb144679820e918ca1b70173e4ad70ff99a2ac8b'],
  'test:wide': [1440, 1080, '0ce8255ee494b5ac398f51e1fafa59c4ec023a5264660e124c0c0603d5107521'],
  'test:wide2': [1440, 1080, 'fed8e68653447c338260256734f687f04dc0dc45837cf37c48d4c8ccb9789f5f'],
};

test('hex-board: the test pictures are the pinned bytes, made twice the same', () => {
  assert.deepEqual(TEST_PICTURES.slice().sort(), Object.keys(PINS).sort());
  for (const [name, [w, h, sha]] of Object.entries(PINS)) {
    const a = testPicture(name), b = testPicture(name);
    assert.equal(a.width, w); assert.equal(a.height, h);
    const hash = (p) => createHash('sha256').update(Buffer.from(p.data.buffer)).digest('hex');
    assert.equal(hash(a), hash(b), `${name}: two makes differ`);
    assert.equal(hash(a), sha, `${name} is not the pinned picture`);
    for (let i = 3; i < a.data.length; i += 4 * 9973) assert.equal(a.data[i], 255, `${name} has a hole`);
  }
  assert.throws(() => testPicture('test:none'));
});

const model = () => makeModel({ ...SAMPLE, size: meta.object.size, gap: meta.object.gap });
const plans = (m) => { const out = []; let prev = null; for (let k = 0; k < m.states.length; k++) { prev = plan(m, k, LAYOUT_DEFAULTS, prev); out.push(prev); } return out; };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

test('hex-board: the sample board is whole', () => {
  const ids = SAMPLE.tiles.map((t) => t.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const s of SAMPLE.states) for (const id of s.focus || []) assert.ok(ids.includes(id), `focus names ${id}`);
  const slots = [...SAMPLE.tiles.map((t) => t.slot.join()), ...SAMPLE.open.map((s) => s.join())];
  assert.equal(new Set(slots).size, slots.length, 'two tiles share a slot');
  for (const t of SAMPLE.tiles) if (t.photo) assert.match(t.photo, /^test:/, 'the library holds no photograph of its own');
});

test('hex-board: who is on the board in each state, and in which group', () => {
  const m = model(), P = plans(m);
  m.states.forEach((st, k) => {
    for (const t of m.items) {
      const g = P[k].get(t.id);
      assert.equal(!!g.show, t.from <= st.year, `${t.id} in state ${k}`);
      assert.equal(g.grey, t.left <= st.year ? 1 : 0);
      if (!g.show) { assert.equal(g.group, 'away'); continue; }
      if (st.part) assert.equal(g.group, 'part');
      else if (st.focus) assert.equal(g.group, st.focus.includes(t.id) ? 'front' : 'back', `${t.id} in state ${k}`);
      else assert.equal(g.group, 'board');
      assert.ok(g.dim > 0 && g.dim <= 1);
      if (g.group === 'front' || g.group === 'board') assert.equal(g.dim, 1);
    }
  });
});

test('hex-board: at rest no tile stands on another, in any state', () => {
  const m = model(), P = plans(m), L = m.L;
  P.forEach((p, k) => {
    const shown = [...p.entries()].filter(([, g]) => g.show);
    for (let i = 0; i < shown.length; i++) for (let j = i + 1; j < shown.length; j++) {
      const [a, ga] = shown[i], [b, gb] = shown[j];
      if (ga.group !== gb.group) continue;
      // neighbours on the lattice are a tile's height and a gap apart at the least (the parted ring: further)
      assert.ok(dist(ga.pos, gb.pos) > L.H + 0.5 * (L.dy - L.H), `${a} and ${b} overlap in state ${k} (${dist(ga.pos, gb.pos).toFixed(3)})`);
    }
  });
});

test('hex-board: a focus brings its people together in front; whoever is in the next one too stays there', () => {
  const m = model(), P = plans(m);
  m.states.forEach((st, k) => {
    if (!st.focus || st.part) return;
    const front = [...P[k].values()].filter((g) => g.group === 'front'), back = [...P[k].values()].filter((g) => g.group === 'back');
    assert.equal(front.length, st.focus.length);
    const zf = front[0].pos[2];
    for (const g of front) assert.equal(g.pos[2], zf, 'the group stands on one plane');
    for (const g of back) assert.ok(g.pos[2] < zf - 1, 'the rest stands behind it');
    // together: nobody further from the group's middle than two tiles and a bit
    const cx = front.reduce((s, g) => s + g.pos[0], 0) / front.length, cy = front.reduce((s, g) => s + g.pos[1], 0) / front.length;
    for (const g of front) assert.ok(Math.hypot(g.pos[0] - cx, g.pos[1] - cy) < 2.2 * m.L.W);
    // to the left of the board that stepped back
    assert.ok(Math.max(...front.map((g) => g.pos[0])) < Math.min(...back.map((g) => g.pos[0])) + m.L.W);
    const next = m.states[k + 1];
    if (next?.focus && !next.part) for (const id of st.focus.filter((x) => next.focus.includes(x))) {
      assert.equal(P[k + 1].get(id).group, 'front');
      // and does not cross the group to get to its new place
      assert.ok(dist(P[k].get(id).pos, P[k + 1].get(id).pos) < 3.2 * m.L.W, `${id} travels far between two groups it is in`);
    }
  });
});

test('hex-board: parted, every tile is clear of the line the camera flies along', () => {
  const m = model(), P = plans(m), k = m.states.findIndex((s) => s.part);
  assert.ok(k >= 0);
  const o = LAYOUT_DEFAULTS.part;
  for (const [id, g] of P[k]) {
    if (!g.show) continue;
    assert.ok(Math.hypot(g.pos[0] / Math.min(...o.rx), g.pos[1] / Math.min(...o.ry)) >= 1 - 1e-9, `${id} is inside the ring`);
    assert.ok(g.pos[2] < 0, 'behind the board\'s plane, toward what the camera flies to');
    // turned in toward the line: its normal's share along the way to the axis
    const n = [Math.sin(g.rot[1]) * Math.cos(g.rot[0]), -Math.sin(g.rot[0])];
    assert.ok(n[0] * g.pos[0] + n[1] * g.pos[1] < 0, `${id} faces away from the line`);
  }
});

test('hex-board: compact patches and the assignment', () => {
  const L = lattice(2, 0.108);
  for (let n = 1; n <= 14; n++) {
    const c = compactPatch(L, n);
    assert.equal(c.length, n);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) assert.ok(Math.hypot(c[i][0] - c[j][0], c[i][1] - c[j][1]) > L.H, `patch of ${n}: two cells coincide`);
    // about its own middle
    const xs = c.map((p) => p[0]), ys = c.map((p) => p[1]);
    assert.ok(Math.abs(Math.max(...xs) + Math.min(...xs)) < 1e-9 && Math.abs(Math.max(...ys) + Math.min(...ys)) < 1e-9);
    // every cell touches another (one patch, not two)
    if (n > 1) for (let i = 0; i < n; i++) assert.ok(c.some((q, j) => j !== i && Math.hypot(c[i][0] - q[0], c[i][1] - q[1]) < L.dy * 1.05 + 0.2));
  }
  assert.deepEqual(compactPatch(L, 0), []);
  const of = assign([[0, 0], [5, 0], [0, 5]], [[5, 0.1], [0.1, 5], [0.1, 0]]);
  assert.deepEqual(of, [2, 0, 1]);
  assert.ok(Math.abs(HEX - Math.sqrt(3) / 2) < 1e-12);
});

test('hex-board: the manifest\'s presets step within the sample\'s states', () => {
  const n = SAMPLE.states.length;
  for (const [id, p] of Object.entries(meta.presets)) {
    const k = p.steps?.[meta.name] ?? meta.steps[meta.name];
    assert.ok(k >= 0 && k <= n, `${id}: step ${k} of ${n} states`);
  }
  assert.deepEqual(meta.builders, ['hex-board', 'photo-panel']);
  assert.deepEqual(meta.data, {});
});

// The library holds no one's name: a focus list anywhere in the package (code, docs, the check deck, the preview)
// names the sample board's places, and the check deck writes none of its own (it takes the sample's states, or the
// caller's file). The sample's ids are particles, so the list below is not a list of people.
test('hex-board: every focus list in the package names the sample\'s places, and the check deck hard-codes none', () => {
  const ids = new Set(SAMPLE.tiles.map((t) => t.id));
  const skip = new Set(['node_modules', 'golden', 'shots', 'dist', 'input']);
  const files = [];
  const walk = (d) => { for (const f of readdirSync(d)) { if (skip.has(f) || f.startsWith('.')) continue; const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.(m?js|ts|vue|md|json)$/.test(f)) files.push(p); } };
  // where a board's states are written: the unit, its docs, the preview, the components (pet-scanner's `focus` is
  // another thing)
  for (const d of ['hex-board', 'preview', 'components']) walk(join(ROOT, d));
  files.push(join(ROOT, 'README.md'), join(ROOT, 'CHANGELOG.md'));
  let seen = 0;
  for (const f of files) {
    const src = readFileSync(f, 'utf8');
    for (const m of src.matchAll(/["']?focus["']?\s*:\s*\[([^\]]*)\]/g)) {
      for (const q of m[1].matchAll(/["']([^"']+)["']/g)) { seen++; assert.ok(ids.has(q[1]), `${relative(ROOT, f)}: focus names "${q[1]}", not a place of the sample board`); }
    }
  }
  assert.ok(seen >= 10, 'the sample and the README name their focus ids');
  const deck = readFileSync(join(ROOT, 'hex-board', 'check', 'deck.mjs'), 'utf8');
  assert.doesNotMatch(deck, /focus\s*:\s*\[\s*['"]/, 'check/deck.mjs writes a focus list of its own');
  assert.doesNotMatch(deck, /\{\{\s*\[\s*'[A-Z]/, 'check/deck.mjs writes labels of its own');
});

test('hex-board: object-position as CSS reads it; none keeps the tile\'s 50% 22%', () => {
  const T = [0.5, 0.22];
  const cases = [
    [undefined, T], [null, T], ['', T], ['  ', T], ['50% 22%', [0.5, 0.22]], ['-37% 40%', [-0.37, 0.4]], ['50% 100%', [0.5, 1]],
    ['30%', [0.3, 0.5]], ['0', [0, 0.5]], ['left', [0, 0.5]], ['right', [1, 0.5]], ['top', [0.5, 0]], ['bottom', [0.5, 1]], ['center', [0.5, 0.5]],
    ['center top', [0.5, 0]], ['top center', [0.5, 0]], ['left top', [0, 0]], ['top left', [0, 0]], ['bottom right', [1, 1]], ['right bottom', [1, 1]],
    ['left 30%', [0, 0.3]], ['30% top', [0.3, 0]], ['center 25%', [0.5, 0.25]], ['Center Top', [0.5, 0]],
    ['right 10% bottom 20%', [0.9, 0.8]], ['left 10% top', [0.1, 0]], ['top 20% right', [1, 0.2]], ['bottom 10% center', [0.5, 0.9]],
    // slips: the default
    ['top 30%', T], ['left right', T], ['top bottom', T], ['30px 20%', T], ['wide', T], ['10% 20% 30%', T], ['center 10% top', T],
  ];
  for (const [pos, want] of cases) {
    const got = objectPosition(pos, T);
    assert.ok(Math.abs(got[0] - want[0]) < 1e-12 && Math.abs(got[1] - want[1]) < 1e-12, `${JSON.stringify(pos)} → ${got}, not ${want}`);
  }
  // the tile's framing: one value centres y (CSS), none keeps HexTile's default
  const f = framing(720, 960, BOX, '30%'), g = framing(720, 960, BOX, undefined), h = framing(720, 960, BOX, '50% 22%');
  assert.deepEqual(f.origin, [0.3 * BOX[0], 0.5 * BOX[1]]);
  assert.deepEqual(g, h);
  assert.equal(framing(720, 960, BOX, '50% 50%', null).zoom, 1); assert.equal(framing(720, 960, BOX, '50% 50%', 0).zoom, 1);
});

test('hex-board: a photograph\'s cap by tier, the stage\'s own; a 720 px portrait goes up as it is at tiers 0 and 1', () => {
  // stage/space.js TIERS[].placeTex
  const stage = readFileSync(join(ROOT, '..', 'stage', 'stage', 'space.js'), 'utf8');
  const placeTex = [...stage.matchAll(/placeTex:\s*(\d+)/g)].map((m) => Number(m[1]));
  assert.deepEqual(TEX_CAP.photo, placeTex);
  assert.deepEqual([0, 1, 2, 3].map((k) => textureCap('photo', k)), [2048, 1536, 1024, 640]);
  for (const k of [0, 1]) { assert.ok(textureCap('portrait', k) >= 720); assert.equal(capped(720, 720, textureCap('portrait', k)), null); assert.equal(capped(720, 960, textureCap('portrait', k)), null); }
  for (const k of [0, 1, 2, 3]) assert.ok(textureCap('portrait', k) <= textureCap('photo', k));
  assert.equal(textureCap('photo', undefined), 2048); assert.equal(textureCap('photo', 9), 640); assert.equal(textureCap('photo', -1), 2048); assert.equal(textureCap('nothing', 2), 1024);
  assert.deepEqual(capped(4000, 3000, 2048), [2048, 1536]);
  assert.deepEqual(capped(3000, 4000, 640), [480, 640]);
  assert.equal(capped(2048, 1000, 2048), null);
});

test('hex-board: a deck\'s slip (null, a short array, a word) takes the default once at build; the defaults come through as they are', () => {
  const { type: _t, ...D } = meta.object;
  const o = boardFields({ ...D, tilt: null, sway: [5], swayPeriod: 'slow', passed: NaN, layout: { front: { at: null }, back: null } }, D, 0.5);
  assert.deepEqual(o.tilt, D.tilt); assert.deepEqual(o.sway, [5, D.sway[1]]); assert.equal(o.swayPeriod, D.swayPeriod); assert.equal(o.passed, D.passed);
  assert.deepEqual(o.layout.front, LAYOUT_DEFAULTS.front); assert.deepEqual(o.layout.back, LAYOUT_DEFAULTS.back); assert.equal(o.sharp, 0.5);
  const d = boardFields({ ...D }, D, 0.5);
  for (const [k, x] of Object.entries(D)) assert.deepEqual(d[k], x);
  assert.deepEqual(d.layout, LAYOUT_DEFAULTS);
  const p = panelFields({ origin: null, breathe: [0.02], slide: 'x', fade: null, fit: 'center top', sharp: 'x' }, 0.5);
  assert.deepEqual(p.origin, PANEL_DEFAULTS.origin); assert.deepEqual(p.breathe, [0.02, PANEL_DEFAULTS.breathe[1]]); assert.deepEqual(p.slide, PANEL_DEFAULTS.slide);
  assert.equal(p.fade, PANEL_DEFAULTS.fade); assert.deepEqual(p.fitAt, [0.5, 0]); assert.equal(p.sharp, 0.5);
  const q = panelFields({ src: 'a.jpg' }, 0.5);
  for (const [k, x] of Object.entries(PANEL_DEFAULTS)) assert.deepEqual(q[k], x);
  assert.deepEqual(q.fitAt, [0.5, 0.5]); assert.equal(q.src, 'a.jpg');
});

// The picture layer with a stand-in for the stage's handle (no GPU): its scene drawn once a frame however many users
// set what it shows, and the stage's paper grain given back, inline styles and all, when nothing asks for a frame
// any more and when the layer is released.
test('hex-board: the picture layer draws once a frame, and gives the grain back', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  const style = { transition: '', opacity: '', removeProperty(k) { this[k] = ''; } };
  const grain = { style };
  let draws = 0;
  const renderer = {
    capabilities: { maxSamples: 4 }, domElement: { parentElement: { querySelector: (q) => (/grain/.test(q) ? grain : null), dataset: {} } },
    autoClear: false, getRenderTarget: () => null, getClearAlpha: () => 1, getClearColor: (c) => c, setRenderTarget() {}, setClearColor() {},
    render() { draws++; }, getDrawingBufferSize: (v) => v.set(160, 90), initTexture() {},
  };
  const overlay = new Scene();
  const h = { renderer, composer: { passes: [{ camera: new PerspectiveCamera() }], addPass() {}, removePass() {} }, overlay, tier: 0, post: false };
  const layer = new Layer(new Scene(), h);
  layer.users = 3;
  layer.scene.add(new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial()));
  // post off: the stage draws its overlay straight onto the screen, once a frame, after every builder's update
  const stageFrame = () => { for (const o of overlay.children) if (o.visible) o.onBeforeRender(renderer, overlay, layer.camera, o.geometry, o.material, null); };
  for (let f = 1; f <= 3; f++) { for (let u = 0; u < 3; u++) layer.frame(); stageFrame(); assert.equal(draws, f, `frame ${f}: ${draws} draws`); }
  assert.equal(style.opacity, '0'); assert.match(style.transition, /opacity/);
  // nothing shows: the grain comes back, and its transition goes once it has
  layer.scene.children[0].visible = false; layer.frame(); stageFrame();
  assert.equal(draws, 3); assert.equal(style.opacity, '');
  t.mock.timers.tick(500); assert.equal(style.transition, '');
  // a picture shows, then the frames stop (a paused world): within 1.5 s and a tick the grain is back
  layer.scene.children[0].visible = true; layer.frame(); assert.equal(style.opacity, '0');
  layer.seen -= 2000; t.mock.timers.tick(500); assert.equal(style.opacity, '');
  // post on: the composer's pass draws it, the overlay mesh rests
  h.post = true; layer.frame(); assert.equal(layer.pass.enabled, true); assert.equal(layer.direct.visible, false);
  // released while a picture shows: the grain as the stage left it
  layer.frame(); style.opacity = '0'; style.transition = 'opacity 0.4s linear';
  layer.users = 1; layer.release();
  assert.equal(style.opacity, ''); assert.equal(style.transition, '');
});

test('hex-board: `arrive` holds the first tiles back only for a forward step from hidden while the world runs', () => {
  const go = { arrive: 2.2, running: true, hidden: true, to: 1, lastShown: 0, jumped: false };
  assert.equal(arriveWait(go), 2.2);
  assert.equal(arriveWait({ ...go, arrive: 0 }), 0, 'the default: as before');
  assert.equal(arriveWait({ ...go, arrive: -1 }), 0);
  assert.equal(arriveWait({ ...go, running: false }), 0, 'built with its step on');
  assert.equal(arriveWait({ ...go, jumped: true }), 0, 'a direct entry stands at once');
  assert.equal(arriveWait({ ...go, hidden: false }), 0, 'a step between states');
  assert.equal(arriveWait({ ...go, to: 0 }), 0, 'a step to hidden');
  assert.equal(arriveWait({ ...go, to: 7, lastShown: 8 }), 0, 'a back-step from a later state');
  assert.equal(arriveWait({ ...go, to: 8, lastShown: 8 }), 0, 'back to the state it was hidden from');
  assert.equal(arriveWait({ ...go, to: 2, lastShown: 1 }), 2.2, 'on, past where it stood');
  assert.equal(arriveWait(), 0);
  // the field is normalised with the others, and the default draws as before
  const { type: _t, ...D } = meta.object;
  assert.equal(D.arrive, 0);
  assert.equal(boardFields({ ...D, arrive: null }, D).arrive, 0);
  assert.equal(boardFields({ ...D, arrive: 'soon' }, D).arrive, 0);
  assert.equal(boardFields({ ...D, arrive: 2.2 }, D).arrive, 2.2);
});
