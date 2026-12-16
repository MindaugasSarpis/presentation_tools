// The stage's clocks (stage/clock.js): rate ramps and the timed camera path.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rampKeys, rampAt, rampLeft, pathAt, readPath, BUDGETS, MAX_RATE, stepReal } from '../stage/clock.js';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);

test('a number eases from the rate in force over `over` seconds, then holds', () => {
  const k = rampKeys(0.08, 1, 1.5);
  assert.deepEqual(k, [[0, 1], [1.5, 0.08]]);
  near(rampAt(k, 0), 1);
  near(rampAt(k, 0.75), (1 + 0.08) / 2);
  near(rampAt(k, 9), 0.08);
  near(rampLeft(k, 0.5), 1);
  near(rampLeft(k, 2), 0);
  assert.deepEqual(rampKeys(3, 1, 0), [[0, 3]]);           // no ease: at once
});

test('keyframes: from the rate in force to a later first key, eased between, the last holds; clamped', () => {
  const k = rampKeys([[1.5, 0.05], [5, 3], [4, 0.05]], 0.5);
  assert.deepEqual(k, [[0, 0.5], [1.5, 0.05], [4, 0.05], [5, 3]]);
  near(rampAt(k, 3), 0.05);
  assert.ok(rampAt(k, 4.5) > 0.05 && rampAt(k, 4.5) < 3);
  near(rampAt(k, 60), 3);
  assert.deepEqual(rampKeys([[0, -2], [1, 99]], 1), [[0, 0], [1, MAX_RATE]]);
  assert.deepEqual(rampKeys([[0, 1], ['x', 2]], 1), [[0, 1]]);
  assert.deepEqual(rampKeys(undefined, 0.2, 0), [[0, 1]]);  // no rate: back to 1
});

test('the camera path passes through its keys, eases in and out, and holds at the last', () => {
  const keys = [
    { t: 0, pos: [0, 0, 10], look: [0, 0, 0] },
    { t: 2, pos: [10, 0, 0], look: [0, 1, 0] },
    { t: 5, pos: [0, 0, -10], look: [0, 0, 0] },
  ];
  assert.deepEqual(pathAt(keys, -1).pos, [0, 0, 10]);
  for (const [i, k] of keys.entries()) {
    const p = pathAt(keys, k.t);
    k.pos.forEach((v, j) => near(p.pos[j], v, 1e-6));
    assert.equal(p.done, i === keys.length - 1);
  }
  const a = pathAt(keys, 0.01), b = pathAt(keys, 1);
  assert.ok(Math.hypot(...a.pos.map((v, j) => v - keys[0].pos[j])) < 0.05);     // eased in: barely moved
  assert.ok(b.pos[0] > 1 && b.pos[0] < 10 && b.pos.every(Number.isFinite));
  assert.equal(pathAt(keys, 99).done, true);
  assert.equal(pathAt([], 1), null);
});

test('a slide path reads as sorted keys; budgets per tier', () => {
  assert.deepEqual(readPath([[2.4, { at: 'b' }], [0, { at: 'a' }], ['x', {}], [3]]), [[0, { at: 'a' }], [2.4, { at: 'b' }]]);
  assert.equal(readPath('no'), null);
  assert.equal(readPath([]), null);
  assert.deepEqual(BUDGETS, [300000, 160000, 60000, 30000]);
});

// ---- an external clock (a slide's `clock: music`) --------------------------------------
test('stepReal: an external clock’s step, capped; wall time otherwise', () => {
  assert.deepEqual(stepReal(null, 5, 0.016, 1 / 12), { rd: 0.016, prev: 5 });   // its first reading: wall time
  const slow = stepReal(5, 5.2, 0.2, 1 / 12);
  assert.ok(Math.abs(slow.rd - 0.2) < 1e-9); assert.equal(slow.prev, 5.2);    // a 200 ms frame keeps the music's pace
  assert.equal(stepReal(5, 9, 0.016, 1 / 12).rd, 0.5);                         // a jump is capped
  assert.equal(stepReal(5, 4, 0.016, 1 / 12).rd, 0);                           // a seek back stands still
  assert.deepEqual(stepReal(5, null, 0.2, 1 / 12), { rd: 1 / 12, prev: null }); // no music: wall time, clamped as before
});

// W2 (LPPM, 16 Dec 2026): one hold key before a far key made the camera swing back about 7 % before leaving, so the
// deck wrote the hold pose three times. A segment whose two keys are equal (pos and look within 1e-6) is constant now,
// and the segments either side of it meet it at rest, as a path's own start and end do.
const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const HOLD = { pos: [0, 0, 10], look: [0, 0, 0] };
const FAR = { pos: [40, 4, -6], look: [40, 0, -16] };
const FAR2 = { pos: [44, 5, -8], look: [41, 0, -17] };
test('W2: a single hold key: no motion before it', () => {
  // the key at 0 is the pose the slide found (space.js puts it there), the one at 0.25 the deck's hold key
  const keys = [{ t: 0, ...HOLD }, { t: 0.25, ...HOLD }, { t: 1.5, ...FAR }, { t: 3, ...FAR2 }];
  for (let t = 0; t <= 0.25; t += 0.005) {
    const p = pathAt(keys, t);
    assert.deepEqual(p.pos, HOLD.pos, `t=${t.toFixed(3)} pos ${p.pos}`);
    assert.deepEqual(p.look, HOLD.look, `t=${t.toFixed(3)} look ${p.look}`);
  }
});
test('W2: leaving a hold: distance from the hold grows monotonically, from rest', () => {
  const keys = [{ t: 0, ...HOLD }, { t: 0.25, ...HOLD }, { t: 1.5, ...FAR }, { t: 3, ...FAR2 }];
  let prev = 0;
  for (let t = 0.25; t <= 1.5 + 1e-9; t += 0.005) {
    const d = dist3(pathAt(keys, t).pos, HOLD.pos);
    assert.ok(d >= prev - 1e-9, `t=${t.toFixed(3)}: ${d} after ${prev} (a swing back)`);
    prev = d;
  }
  // from rest: the first 1 % of the segment covers far less than 1 % of the way (eased in)
  const seg = 1.25, way = dist3(FAR.pos, HOLD.pos);
  assert.ok(dist3(pathAt(keys, 0.25 + 0.01 * seg).pos, HOLD.pos) < 0.001 * way, 'the camera leaves the hold at speed');
  // and it still passes through the far key
  assert.ok(dist3(pathAt(keys, 1.5).pos, FAR.pos) < 1e-9);
});
test('W2: a hold in the middle of a path: arrived at rest, held, left from rest; a path with no equal keys is as before', () => {
  const A = { pos: [0, 0, 10], look: [0, 0, 0] }, B = { pos: [10, 2, 8], look: [9, 0, 0] }, C = { pos: [20, 0, 4], look: [18, 0, 0] };
  const keys = [{ t: 0, ...A }, { t: 1, ...B }, { t: 2, ...B }, { t: 3, ...C }];
  for (let t = 1; t <= 2; t += 0.01) assert.deepEqual(pathAt(keys, t).pos, B.pos, `t=${t.toFixed(2)}`);
  const way = dist3(A.pos, B.pos);
  assert.ok(dist3(pathAt(keys, 0.99).pos, B.pos) < 0.001 * way, 'arrives at the hold at speed');
  assert.ok(dist3(pathAt(keys, 2.01).pos, B.pos) < 0.001 * dist3(B.pos, C.pos), 'leaves the hold at speed');
  // keys that only differ by more than the tolerance are not a hold
  const near = { pos: [10, 2, 8.01], look: [9, 0, 0] };
  const moving = [{ t: 0, ...A }, { t: 1, ...B }, { t: 2, ...near }, { t: 3, ...C }];
  assert.notDeepEqual(pathAt(moving, 1.5).pos, B.pos);
});
