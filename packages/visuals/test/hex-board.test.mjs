// hex-board: its test pictures are the same bytes everywhere, and its layout holds in every state. No browser, no
// GPU (the frames are `visuals shot hex-board`, the colours `hex-board/check/fidelity.mjs`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../lib/manifest.mjs';
import { testPicture, TEST_PICTURES } from '../hex-board/pictures.js';
import { makeModel, plan, compactPatch, assign, lattice, LAYOUT_DEFAULTS, HEX } from '../hex-board/layout.js';
import { SAMPLE } from '../hex-board/sample.js';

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
