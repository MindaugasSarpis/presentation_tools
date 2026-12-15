// pentaquark: the gathering's order, and the cover preset held to the frame (no browser: layout.js is plain,
// and the camera's path is the stage's own pathAt).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../lib/manifest.mjs';
import { pathAt } from '../../stage/stage/clock.js';   // the stage's own curve through a path's keys (the workspace's copy)
import { PAIRS, GATHER, BOUND, shape, quarksAt, tumbleAt, gatherAt, gatheredQuarks, fields, COLOURS, KEY } from '../pentaquark/layout.js';

const v = JSON.parse(readFileSync(join(ROOT, 'pentaquark', 'visual.json'), 'utf8'));
const D2R = Math.PI / 180;

test('pentaquark: the gathering is one movement in the order told, and ends bound', () => {
  assert.ok(GATHER.dur >= 5 && GATHER.dur <= 8, 'about 5 to 8 s');
  let prev = gatherAt(0);
  assert.equal(prev.cloud, 0);
  assert.deepEqual(prev.q, [0, 0, 0, 0, 0]);
  const lit = [], strung = [];
  for (let s = 0.01; s <= GATHER.dur + 0.5; s += 0.01) {
    const st = gatherAt(s);
    // nothing goes back: a grain's way from the cloud to its place is one way
    st.q.forEach((q, i) => { assert.ok(q >= prev.q[i]); if (q >= GATHER.light && lit[i] == null) lit[i] = s; });
    st.g.forEach((g, i) => { assert.ok(g >= prev.g[i]); if (g > 0 && strung[i] == null) strung[i] = s; });
    const E = 1e-9;   // (the ease's rounding)
    assert.ok(st.skin >= prev.skin - E && st.taut >= prev.taut - E && st.sea >= prev.sea - E && st.wide <= prev.wide + E && st.wind <= prev.wind + E, `at ${s.toFixed(2)} s`);
    prev = st;
  }
  // the quarks light in turn; a gluon only between two lit quarks; the skin closes after the last quark has lit
  for (let i = 1; i < 5; i++) assert.ok(lit[i] > lit[i - 1], `quark ${i} lights after quark ${i - 1}`);
  PAIRS.forEach(([a, b], i) => assert.ok(strung[i] >= Math.max(lit[a], lit[b]) - 0.2, `gluon ${a}-${b} after its quarks`));
  assert.ok(GATHER.skin[1] > lit[4] && GATHER.skin[1] >= Math.max(...strung) + GATHER.gluon - 0.01, 'the skin closes last');
  const end = gatherAt(GATHER.dur);
  assert.ok(end.done);
  for (const k of ['taut', 'sea', 'skin', 'wide']) assert.ok(Math.abs(end[k] - BOUND[k]) < 1e-9, k);
  assert.ok(end.q.every((q) => q === 1) && end.g.every((g) => g === 1) && end.wind < 1e-9 && end.bind < 1 && end.flash.every((f) => f < 0.01));
});

// Where the five balls are on a 16:9 frame (fov 50°, the stage's) as the preset's camera sees them: every
// quark whole inside the frame and right of the title's part of it (LPPM's cover: its text holds the left 42 %),
// from the moment a quark is a ball, for an hour of turning, tumbling and drifting.
test('pentaquark: on the cover preset no quark, and not the skin, leaves the frame or reaches the title', () => {
  const o = v.object, sh = shape(o), bob = o.bob ?? 0.18, dur = o.dur ?? GATHER.dur;
  const cam = (k) => { const y = k.yaw * D2R, q = k.pitch * D2R, a = k.at; return { pos: [a[0] + k.dist * Math.sin(y) * Math.cos(q), a[1] + k.dist * Math.sin(q), a[2] + k.dist * Math.cos(y) * Math.cos(q)], look: a }; };
  const p = v.presets.cover;
  const keys = p.path.map(([t, k]) => ({ t, ...cam({ at: k.at || p.at, dist: k.dist ?? p.dist, yaw: k.yaw ?? p.yaw, pitch: k.pitch ?? p.pitch }) }));
  const sub = (a, b) => a.map((x, i) => x - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const nrm = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); };
  const rot = ([rx, ry, rz], q) => {   // three's Euler XYZ
    let [x, y, z] = q, c = Math.cos(rz), s = Math.sin(rz); [x, y] = [c * x - s * y, s * x + c * y];
    c = Math.cos(ry); s = Math.sin(ry); [x, z] = [c * x + s * z, -s * x + c * z];
    c = Math.cos(rx); s = Math.sin(rx); [y, z] = [c * y - s * z, s * y + c * z];
    return [x, y, z];
  };
  const th = Math.tan(25 * D2R), asp = 16 / 9;
  let left = 9, right = -9, top = 9, bottom = -9;
  const skin = { left: 9, right: -9, top: 9, bottom: -9 }, SR = sh.skin * 1.05;   // the skin, its ripple's crest included
  // a sphere's outline on the frame: the tangents from the eye, across and up
  const outline = (lat, dep) => { const a = Math.atan2(lat, dep), b = Math.asin(SR / Math.hypot(lat, dep)); return [Math.tan(a - b), Math.tan(a + b)]; };
  for (let t = 0; t <= 3600; t += 0.1) {
    const pp = pathAt(keys, t), f = nrm(sub(pp.look, pp.pos)), r = nrm(cross(f, [0, 1, 0])), up = cross(r, f);
    const s = t / dur * GATHER.dur, st = s >= GATHER.dur ? BOUND : gatherAt(s);
    const e = tumbleAt(t, o), g = [bob * Math.sin(t * 0.17), bob * 0.8 * Math.sin(t * 0.118 + 1.1), bob * Math.sin(t * 0.083 + 2.3)];
    if (st.skin >= 1) {
      const d = sub(sh.mid.map((x, k) => x + g[k]), pp.pos), [x0, x1] = outline(dot(d, r), dot(d, f)), [y0, y1] = outline(dot(d, up), dot(d, f));
      skin.left = Math.min(skin.left, x0 / (th * asp) / 2 + 0.5); skin.right = Math.max(skin.right, x1 / (th * asp) / 2 + 0.5);
      skin.top = Math.min(skin.top, 0.5 - y1 / th / 2); skin.bottom = Math.max(skin.bottom, 0.5 - y0 / th / 2);
    }
    gatheredQuarks(quarksAt(t, sh), sh, st).forEach((q, i) => {
      if (st.q[i] < 0.9) return;   // still cloud
      const w = rot(e, sub(q, sh.mid)).map((x, k) => x + sh.mid[k] + g[k]);
      const d = sub(w, pp.pos), z = dot(d, f), x = dot(d, r) / (z * th * asp), y = dot(d, up) / (z * th);
      const rx = sh.radii[i] / (z * th * asp), ry = sh.radii[i] / (z * th);
      left = Math.min(left, (x - rx) / 2 + 0.5); right = Math.max(right, (x + rx) / 2 + 0.5);
      top = Math.min(top, 0.5 - (y + ry) / 2); bottom = Math.max(bottom, 0.5 - (y - ry) / 2);
    });
  }
  assert.ok(left >= 0.43, `a quark reaches ${left.toFixed(3)} of the width (the title holds the left 0.42)`);
  assert.ok(skin.left >= 0.43 && skin.right <= 0.99 && skin.top >= 0.01 && skin.bottom <= 0.99, `the skin is cut by the frame or reaches the title: ${JSON.stringify(skin)}`);
  assert.ok(right <= 0.995 && top >= 0.005 && bottom <= 0.995, `a quark leaves the frame: right ${right.toFixed(3)}, top ${top.toFixed(3)}, bottom ${bottom.toFixed(3)}`);
  // a plate is 30 s: by then the approach is over (the camera within a tenth of where it rests)
  const at30 = pathAt(keys, 30), end = keys.at(-1);
  assert.ok(Math.hypot(...sub(at30.pos, end.pos)) < 0.25 * Math.hypot(...sub(keys[0].pos, end.pos)) && Math.hypot(...sub(pathAt(keys, 12).pos, end.pos)) < 0.3 * Math.hypot(...sub(keys[0].pos, end.pos)));
});

test('pentaquark: a deck\'s slip takes the default once at build; the defaults come through as they are', () => {
  const { type: _t, ...D } = v.object;
  const o = fields({ ...D, spin: null, spread: 'wide', colors: ['#fff', null], key: [1], delay: null }, D);
  assert.equal(o.spin, D.spin); assert.equal(o.spread, D.spread); assert.equal(o.delay, 0);
  assert.deepEqual(o.colors, ['#fff', ...COLOURS.slice(1)]);
  assert.deepEqual(o.key, [1, KEY[1], KEY[2]]);
  assert.ok(tumbleAt(3, o).every(Number.isFinite));
  const d = fields({ ...D }, D);
  for (const [k, x] of Object.entries(D)) assert.deepEqual(d[k], x);
  assert.deepEqual(d.colors, COLOURS); assert.deepEqual(d.key, KEY);
});
