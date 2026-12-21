// augustas-flow: its input, its places and its story (layout.js is plain functions: no browser, no three).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { ROOT, loadVisuals } from '../lib/manifest.mjs';
import { previewDeck } from '../bin/visuals.mjs';
import { layout, labels, placeAt, toObject, stateAt, round, trunk, fields, TIMING, PLACES, GEO, wordAnchors, PART_LINES } from '../augustas-flow/layout.js';
import { project, stageFov } from '../lib/engine/labels.js';
import { layout as fieldLayout } from '../pentaquark-channels/layout.js';

const v = loadVisuals(ROOT).find((x) => x.id === 'augustas-flow');
const flow = JSON.parse(readFileSync(join(v.dir, 'input', 'flow.json'), 'utf8'));
const L = layout(flow);

test('augustas-flow: the input is the figure: three layers of four parts, the input, the output, the log, no numbers', () => {
  assert.deepEqual(flow.layers.map((l) => l.id), ['tools', 'agent', 'physicists']);
  for (const l of flow.layers) assert.equal(l.nodes.length, 4, l.id);
  assert.deepEqual(flow.layers[1].nodes.map((n) => n.label), ['Plan', 'Call tools', 'Verify', 'Document']);
  assert.deepEqual(flow.layers[2].nodes.map((n) => n.label), ['Strategy', 'Blind results', 'Unblinding', 'Publication']);
  assert.equal(flow.output.observed.peaks.length, 3);
  assert.equal(flow.output.predicted.peaks.length, 4);
  // the name is the capitals of its spelt-out form
  assert.equal(flow.spelt.split(' ').filter((w) => /^[A-Z]/.test(w)).map((w) => w[0]).join(''), flow.name);
  // no word on screen carries a digit
  const words = labels(flow).map((x) => x.text);
  assert.equal(words.length, 3 + 12 + 5);
  for (const w of [...words, flow.name, flow.spelt]) assert.ok(!/\d/.test(w), w);
});

test('augustas-flow: every word has its place, and no two parts stand on one', () => {
  for (const x of labels(flow)) assert.ok(Array.isArray(L.anchors[x.id]) && L.anchors[x.id].every(Number.isFinite), x.id);
  assert.ok(L.anchors.tag, 'the name\'s place once the form has drawn back');
  const parts = [...L.tools, ...L.nodes, ...L.gates].map((n) => n.p.map((c) => c.toFixed(2)).join());
  assert.equal(new Set(parts).size, 12);
  // the terraces rise away from the viewer: the tools lowest and in front, the physicists on top at the back
  const [T, A, P] = L.levels;
  assert.ok(T.y < A.y && A.y < P.y && T.z > A.z && A.z > P.z);
});

test('augustas-flow: the story is a pure function of time; the log only grows; a result is out within a plate\'s 30 s', () => {
  const S = TIMING.loop;
  // before the loop starts nothing is lit and nothing moves
  const idle = stateAt(-1, L);
  assert.ok(idle.lit.every((x) => x === 0) && idle.runs.length === 0 && idle.log === 0);
  // the same moment gives the same state
  assert.deepEqual(stateAt(12.34, L), stateAt(12.34, L));
  let last = -1, tools = new Set(), gates = new Set(), parts = new Set(), sawBack = false, sawRing = false, firstOut = null, maxDrops = 0;
  for (let e = 0; e <= 9 * S * 2 + 2; e += 0.05) {
    const s = stateAt(e, L);
    assert.ok(s.log >= last - 1e-9, `the log shrank at ${e.toFixed(2)} s`);
    last = s.log;
    s.lit.slice(0, 4).forEach((x, k) => { if (x > 0.5) tools.add(k) });
    s.lit.slice(4, 8).forEach((x, k) => { if (x > 0.5) parts.add(k) });
    s.lit.slice(8, 12).forEach((x, k) => { if (x > 0.5) gates.add(k) });
    if (s.back > 0.5) sawBack = true;
    if (firstOut == null && s.lit[12] > 0.5) firstOut = e;
    for (const x of s.lit) assert.ok(x >= 0 && x <= 1.0001);
    // one result at a time; what travels fits the builder's slots (a call, an answer, the result, four entries)
    assert.ok(s.runs.filter((m) => m.kind === 'result').length <= 1, `two results at ${e.toFixed(2)} s`);
    assert.ok(s.runs.filter((m) => m.kind === 'call').length <= 1 && s.runs.filter((m) => m.kind === 'answer').length <= 1);
    const drops = s.runs.filter((m) => m.kind === 'drop').length; maxDrops = Math.max(maxDrops, drops);
    for (const m of s.runs) assert.ok(m.p.every(Number.isFinite) && m.path.length === 4 && m.level > 0 && m.level <= 1.0001 && m.h >= 0 && m.h <= 1 + m.tail + 1e-9, m.kind);
    for (const x of s.rings) assert.ok(x >= 0 && x < 1);
    if (s.rings.some((x) => x > 0)) sawRing = true;
    // a gate that routes back sends no ring
    if (s.back > 0.99) assert.ok(s.rings[2] === 0);
  }
  assert.ok(maxDrops <= 4, `${maxDrops} entries falling at once`);
  assert.equal(tools.size, 4); assert.equal(gates.size, 4); assert.equal(parts.size, 4);
  assert.ok(sawBack, 'a result is routed back');
  assert.ok(sawRing, 'a gate that releases sends out a ring');
  // six entries a round; a tenth of the row's places are taken 3 s into the loop, a quarter by 8 s
  assert.ok(stateAt(3, L).log >= 3 && stateAt(8, L).log >= L.log.n / 4);
  assert.ok(Math.abs(stateAt(9 * S - 0.001, L).log - 54) < 0.01);
  // the first result reaches the spectrum (the first predicted peak fills) inside a plate, the build included
  assert.ok(firstOut != null && TIMING.build + firstOut < 30, `first result out at ${firstOut} s after the build`);
  // two results in nine rounds: the first routed back once at the third gate, the second straight through
  assert.deepEqual(Array.from({ length: 9 }, (_, n) => round(n).g), [0, 1, 2, 2, 3, 0, 1, 2, 3]);
  assert.equal(round(2).back, true); assert.equal(round(3).rework, true); assert.equal(round(13).result, 2);
});

test('augustas-flow: the form\'s two places, and the companion field\'s `from` is its output at step 2', () => {
  assert.deepEqual(placeAt(0), { pos: PLACES.work.pos, lean: PLACES.work.lean, yaw: PLACES.work.yaw, scale: PLACES.work.scale });
  const B = placeAt(1);
  assert.ok(Math.abs(B.scale - PLACES.aside.scale) < 1e-9 && B.pos.every((x, k) => Math.abs(x - PLACES.aside.pos[k]) < 1e-9));
  // it stands on the field's ground, clear of the field's tiles
  assert.equal(PLACES.aside.pos[1], 0);
  const F = fieldLayout(JSON.parse(readFileSync(join(ROOT, 'pentaquark-channels', 'input', 'channels.json'), 'utf8')), {});
  const corners = [[L.G.dataFrom, 0, L.levels[2].z - 1.3], [L.spectrum.x1, 0, L.levels[2].z - 1.3], [L.G.dataFrom, 0, L.log.p[2]], [L.spectrum.x1, 0, L.log.p[2]]].map((p) => toObject(p, B));
  // the stream's trunk runs right of every tile
  for (const t of F.towers) assert.ok(t.x + 0.4 < trunk(L).x - 0.3, `${t.id} stands in the stream's trunk`);
  const box = { x0: Math.min(...corners.map((c) => c[0])), x1: Math.max(...corners.map((c) => c[0])), z0: Math.min(...corners.map((c) => c[2])), z1: Math.max(...corners.map((c) => c[2])) };
  for (const t of F.towers) assert.ok(t.x + 0.4 < box.x0 || t.x - 0.4 > box.x1 || t.z + 0.4 < box.z0 || t.z - 0.4 > box.z1, `${t.id} stands under the form`);
  const from = v.companions.find((c) => c.type === 'pentaquark-channels').from, out = toObject(L.outNode, B);
  from.forEach((x, k) => assert.ok(Math.abs(x - out[k]) < 0.02, `from[${k}] ${x} is not the output's ${out[k].toFixed(2)}`));
});

test('augustas-flow: the preview shows the click as a talk has it (one click, both units, their words)', () => {
  const { md, space, index } = previewDeck([v]);
  assert.deepEqual(index.map((e) => e.preset), ['look', 'drift', 'field', 'click', 'still']);
  assert.ok(space.stations[0].objects.some((o) => o.type === 'pentaquark-channels'));
  const blocks = md.split(/^---$/m), at = blocks.findIndex((b) => /^clicks: 1$/m.test(b));
  assert.ok(at > 0, 'a slide with one click');
  const body = blocks[at + 1];
  // the last slide is the picture without words
  assert.ok(!/<AugustasLabels|<PentaquarkChannelLabels/.test(blocks.at(-1)));
  assert.match(body, /<StageSteps :set='\{"aug":1,"augfield":0\}' :clicks='\{"1":\{"aug":2,"augfield":1\}\}' \/>/);
  assert.match(body, /<AugustasLabels /); assert.match(body, /<PentaquarkChannelLabels /);
});

test('augustas-flow: a deck\'s slip (null, a short array, a word) takes the default once at build, and nothing in a frame throws', () => {
  const o = fields({ work: { pos: null, lean: 'x' }, aside: { pos: [1] , scale: NaN }, timing: { loop: null, build: 3 }, geo: null, field: [2] });
  assert.deepEqual(o.work, PLACES.work);
  assert.deepEqual(o.aside, { ...PLACES.aside, pos: [1, PLACES.aside.pos[1], PLACES.aside.pos[2]] });
  assert.equal(o.timing.loop, TIMING.loop); assert.equal(o.timing.build, 3);
  assert.deepEqual(o.geo, GEO); assert.deepEqual(o.field, [2, 0, 0]);
  // the defaults come through as they are: a deck that sets nothing draws what it drew
  const d = fields({});
  assert.deepEqual(d.work, PLACES.work); assert.deepEqual(d.aside, PLACES.aside); assert.deepEqual(d.timing, TIMING); assert.deepEqual(d.geo, GEO);
  const Lo = layout(flow, o);
  for (const u of [0, 0.5, 1]) { const P = placeAt(u, o); assert.ok(P.pos.every(Number.isFinite) && Number.isFinite(P.scale)); toObject(Lo.outNode, P) }
  assert.ok(Number.isFinite(trunk(Lo, o).x));
  stateAt(10, Lo, o.timing);
});

// augustas-flow reads pentaquark-channels' layout.js, its table and its visual.json (the stream runs to that field's
// tiles, in their order and at their times) with no version check of its own. This pair is what the stream's targets
// were made against: a new pentaquark-channels, or another table, wants the stream looked at (the field's `from`,
// the trunk clear of the tiles, the runs' timing against the field's own), then the pins here moved.
// pentaquark-channels 1.0.1 (a spec) keeps layout.js and the table as 1.0.0 had them, and its visual.json's object
// gains only dim, key and from (layout.js reads none of them); test/channels.test.mjs holds the form's layout to
// layout.js's, and the shots of augustas-flow (its companion field drawn by the spec) to its goldens.
test('augustas-flow: made against pentaquark-channels 1.0.1 and its table as pinned', () => {
  const fv = JSON.parse(readFileSync(join(ROOT, 'pentaquark-channels', 'visual.json'), 'utf8')).version;
  const sha = createHash('sha256').update(readFileSync(join(ROOT, 'pentaquark-channels', 'input', 'channels.json'))).digest('hex');
  const why = 'pentaquark-channels moved under augustas-flow: check augustas-flow\'s stream to the field (builder.js, its companion\'s `from`), then pin the pair here';
  assert.equal(fv, '1.0.1', why);
  assert.equal(sha, 'f4a325f213988875f1f2666d01c41c5f6ae55236f30ebe8484b759c9aa14f7c1', why);
});

test('augustas-flow: each part\'s name hangs where the 18 px floor has room (a gate\'s and an agent part\'s under its terrace\'s front edge, a tool\'s in front of it), off the terrace anchors', () => {
  const flow = JSON.parse(readFileSync(join(ROOT, 'augustas-flow/input/flow.json'), 'utf8'));
  const L = layout(flow), W = wordAnchors(L), [T, A, P] = L.levels;
  const ids = flow.layers.flatMap((l) => l.nodes.map((n) => n.id));
  assert.deepEqual(Object.keys(W).sort(), [...ids].sort(), 'one name place per part');
  for (const n of L.gates) assert.deepEqual(W[n.id], [n.p[0], P.y, P.z + GEO.depth / 2]);
  for (const n of L.nodes) assert.deepEqual(W[n.id], [n.p[0], A.y, A.z + GEO.depth / 2]);
  for (const n of L.tools) assert.deepEqual(W[n.id], [n.p[0], T.y, T.z + GEO.node + 0.72]);
  for (const id of ids) assert.notDeepEqual(W[id], L.anchors[id], `${id}: not on the terrace anchor`);
  for (const id of Object.keys(PART_LINES)) assert.ok(ids.includes(id), `PART_LINES names a part: ${id}`);
});

test('augustas-flow: the builder pins each part\'s name and sends the parts\' lights and the flash; <AugustasLabels> reads them and projects with the shared camera', () => {
  const b = readFileSync(join(ROOT, 'augustas-flow/builder.js'), 'utf8');
  assert.match(b, /wordAnchors\(L\)\)\.map\(\(\[id, p\]\) => \[`w-\$\{id\}`, p\]\)/);
  assert.match(b, /lit: Array\.from\(u\.uLit\.value\.slice\(0, 12\)\), flash: u\.uFlash\.value/);
  const c = readFileSync(join(ROOT, 'components/AugustasLabels.vue'), 'utf8');
  assert.ok(!/function project\(/.test(c), 'no projector of its own');
  assert.match(c, /import \{ project, stageFov \} from '\.\.\/lib\/engine\/labels\.js'/);
  assert.match(c, /d\.lit/); assert.match(c, /'w-' \+ p\.id/);
});

test('stageFov: the running stage\'s camera, else 50; project() follows it', () => {
  const doc = (fov) => ({ querySelectorAll: () => [{}, { __space: { options: { fov } } }] });
  assert.equal(stageFov(doc(40)), 40);
  assert.equal(stageFov(doc(undefined)), 50);
  assert.equal(stageFov({ querySelectorAll: () => [] }), 50);
  assert.equal(stageFov(undefined), 50);
  const pose = { at: [0, 0, 0], dist: 10, yaw: 0, pitch: 0 }, p = [1, 1, 0];
  const a = project(p, pose, { fov: 40 }), b = project(p, pose, { fov: 60 });
  assert.ok(Math.abs(a[0] - 0.5) > Math.abs(b[0] - 0.5), 'a narrower camera puts the point further from the middle');
});
