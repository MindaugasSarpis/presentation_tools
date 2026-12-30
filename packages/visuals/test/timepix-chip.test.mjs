// The Timepix explainer (the Scienced unit timepix-chip, a scene spec since 1.0.1): its chip is the lecture's, its
// particles are seeded, its words (the presets' text in scene.yaml) keep Scienced's rules and name their sources, and
// the build's helpers write what they say. No browser and no Scienced checkout (the build itself is `visuals check
// timepix-chip`; test/scienced-bare.test.mjs builds it where the checkout is).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, loadVisuals } from '../lib/manifest.mjs';
import { encodePng, decodePng } from '../lib/png.mjs';
import { Gltf, readGlb } from '../lib/scienced/gltf.mjs';
import { Geo } from '../lib/scienced/shapes.mjs';
import { compileScene } from '../lib/engine/compile.mjs';
import * as T from '../timepix-chip/lib/timepix.mjs';
import { ZLIB } from '../timepix-chip/world.mjs';

const unit = loadVisuals(ROOT, { kind: 'scienced' }).find((v) => v.id === 'timepix-chip');
// the words, from the spec: the title, summary and sources, and a step a preset (labels by the node they name)
const { scene } = compileScene(join(ROOT, 'timepix-chip'));
const { title: TITLE, summary: SUMMARY, sources: SOURCES } = scene.scienced;
const STEPS = Object.entries(scene.presets).map(([id, p]) => ({ id, ...p.text, facts: p.text.facts || [], labels: p.text.labels.map((l) => ({ anchor: `label_${l.part ?? l.anchor}`, text: l.text })) }));
const YAML = readFileSync(join(ROOT, 'timepix-chip', 'scene.yaml'), 'utf8');

test('the explainer\'s chip is the lecture scene\'s: the same sizes as the timepix core', () => {
  const core = readFileSync(join(ROOT, 'timepix', 'timepix.js'), 'utf8');
  const num = (name) => { const m = core.match(new RegExp(`\\b${name} = (-?[0-9.]+)`)); assert.ok(m, `timepix.js has ${name}`); return Number(m[1]); };
  for (const k of ['N', 'PITCH', 'SENSOR', 'SENSOR_T', 'CHIP_T', 'CHIP_Z0', 'CHIP_Z1']) assert.equal(T[k], num(k), k);
  assert.equal(T.WIRES, num('WIRES'));
  assert.equal(T.HALF, (T.N * T.PITCH) / 2);
  // the numbers the lecture writes in place, each read from its own line of timepix.js
  const lit = (re, what) => { const m = core.match(re); assert.ok(m, `timepix.js: ${what}`); return m.slice(1).map(Number); };
  assert.deepEqual(lit(/const CHIP_TOP = -\(SENSOR_T \+ ([0-9.]+)\)/, 'the gap under the sensor'), [T.GAP]);
  assert.deepEqual(lit(/const x0 = -([0-9.]+) \+ \(([0-9.]+) \* i\) \/ \(WIRES - 1\), x1 = x0 \* ([0-9.]+)/, 'the wire bonds\' span'), [T.WIRE_X, 2 * T.WIRE_X, 1.06]);
  assert.deepEqual(lit(/new THREE\.PlaneGeometry\(([0-9.]+), ([0-9.]+)\)\)\n\s+padGeo/, 'a bond pad'), T.PAD);
  assert.deepEqual(lit(/const zc = CHIP_Z1 - ([0-9.]+), zb = CHIP_Z1 \+ ([0-9.]+)/, 'the pads\' rows'), [T.CHIP_Z1 - T.PAD_CHIP_Z, T.PAD_BOARD_Z - T.CHIP_Z1].map((v) => Math.round(v * 1e6) / 1e6));
  assert.deepEqual(lit(/abs\(dOut - ([0-9.]+)\)\) \+ smoothstep\([^)]*, abs\(dOut - ([0-9.]+)\)\)/, 'the guard ring'), T.GUARD);
  assert.deepEqual(lit(/wire\[k\+\+\] = lerp\(CHIP_TOP, BOARD_Y, s \* s\) \+ ([0-9.]+) \+ ([0-9.]+) \* 4 \* s \* \(1 - s\)/, 'a wire\'s arch'), [0.01, 0.2]);
  // and a wire bond drawn from them: from its pad on the chip, over an arch, to its pad on the board
  const w = T.wire(0, 0, -T.CHIP_T, 8);
  assert.deepEqual(w.pts[0], [-T.WIRE_X, 0.01, T.PAD_CHIP_Z]);
  assert.ok(Math.abs(w.pts.at(-1)[0] + T.WIRE_X * 1.06) < 1e-12 && Math.abs(w.pts.at(-1)[1] - (-T.CHIP_T + 0.01)) < 1e-12 && Math.abs(w.pts.at(-1)[2] - T.PAD_BOARD_Z) < 1e-12);
  assert.ok(Math.abs(w.pts[4][1] - (-T.CHIP_T * 0.25 + 0.01 + 0.2)) < 1e-12, 'the arch is 0.2 mm high at its middle');
});

test('the particles are the lecture\'s four kinds, and seeded: the same seed, the same hits', () => {
  const make = (seed) => { const p = T.particles(T.mulberry32(seed)); return ['gamma', 'electron', 'muon', 'alpha'].map((k) => p.hits(k, 128.5, 128.5)); };
  const a = make(2006), b = make(2006), c = make(7);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
  const [gamma, electron, muon, alpha] = a;
  const n = (h) => h.groups.reduce((s, g) => s + g.pixels.length, 0);
  assert.ok(n(gamma) >= 1 && n(gamma) <= 3, 'a gamma lights a few pixels');
  assert.ok(n(electron) >= 30, 'an electron leaves a track');
  assert.ok(muon.groups.length > 3 && muon.groups.at(-1).delay > muon.groups[0].delay, 'a muon\'s line grows along its path');
  // an alpha is a round blob: its pixels lie within a few pixels of where it landed, the middle saturated
  for (const [ix, iy] of alpha.groups[0].pixels) assert.ok(Math.hypot(ix + 0.5 - 128.5, iy + 0.5 - 128.5) < 8);
  const f = T.frame([alpha]);
  assert.equal(f[128 * T.N + 128], Math.fround(T.Q_MAX));
  assert.equal(f.length, T.N * T.N);
  // every pixel a particle names is on the matrix
  for (const h of [...a, ...c]) for (const g of h.groups) for (const [ix, iy, dq] of g.pixels) assert.ok(ix >= 0 && iy >= 0 && ix < T.N && iy < T.N && dq > 0);
});

test('the words: Scienced\'s rules, every step sourced, no credits step', () => {
  assert.equal(STEPS.length, 15);
  assert.ok(TITLE.length >= 3 && TITLE.length <= 120 && SUMMARY.length >= 10 && SUMMARY.length <= 500);
  assert.deepEqual(STEPS.map((s) => s.id), Object.keys(unit.presets), 'a preset a step, in order');
  const facts = readFileSync(join(ROOT, 'timepix-chip', 'facts.md'), 'utf8');
  // concise text (1.2.0, the owner's word of 30 Dec 2026): a body is one short sentence or two
  assert.deepEqual(scene.scienced.words, [3, 20]);
  for (const s of STEPS) {
    assert.match(s.id, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    const words = s.body.split(/\s+/).filter(Boolean).length;
    assert.ok(words >= 3 && words <= 20, `${s.id}: ${words} words`);
    assert.ok(s.labels.length >= 1 && s.labels.length <= 8 && s.facts.length <= 4, s.id);
    for (const l of s.labels) { assert.match(l.anchor, /^label_[a-z0-9_]+$/); assert.ok(!/µ|[0-9] ?[mun]m\b/.test(l.text), `${s.id}: a label spells its unit out (${l.text})`); }
    assert.ok(!/[!?]|\byou\b|TODO/i.test(s.title + s.body), `${s.id}: no exclamation, question, "you" or TODO`);
    assert.ok(!/credit|licen[cs]e|acknowledg/i.test(s.id + s.title), `${s.id} is not a credits step`);
    // the comment above its body names the facts it rests on, and facts.md has each
    const m = YAML.match(new RegExp(`^  ${s.id}:\\n(?:    .*\\n)*?      # the facts it rests on \\(facts\\.md\\): ([0-9, ]+)`, 'm'));
    assert.ok(m, `${s.id}: its facts are named`);
    for (const k of m[1].split(',').map((x) => Number(x.trim()))) assert.match(facts, new RegExp(`^${k}\\. `, 'm'), `${s.id}: fact ${k}`);
  }
  assert.ok(SOURCES.length >= 5);
  for (const x of SOURCES) { assert.match(x.url, /^https:\/\//); assert.ok(facts.includes(x.url), `facts.md quotes ${x.url}`); }
  // the charge goes where the source says: p-type pixels collect the holes
  const drift = STEPS.find((s) => s.id === 'charge-drifts').body;
  assert.match(drift, /In a sensor with p-type pixels in n-type silicon, as drawn here, the holes drift down to the pixels/);
  assert.match(facts, /p-type sensor pixels are embedded in an n-type electrode/); assert.match(facts, /Electron or hole collection/);
  // what is true of one chip is not said of another: the first Timepix measures charge or time, Timepix3 both
  assert.match(STEPS[0].body, /count hits, measure the charge a particle leaves, or record when/);
  assert.match(SUMMARY, /the charge a particle leaves or the time it arrived/);
});

test('the unit is built, and published as version 1 from 1.1.0 (22 Dec 2026)', () => {
  assert.equal(unit.kind, 'scienced');
  assert.deepEqual(unit.scienced.published.map((x) => [x.version, x.visual]), [[1, '1.1.0']]);
  assert.equal(unit.scienced.url, 'https://scienced.org/@mindaugas/explainers/timepix-chip');
  assert.equal(unit.scienced.status, undefined, 'no "not published" left behind');
  for (const s of unit.goldens) assert.ok(unit.presets[s], s);
  const glb = unit.build.outputs[`timepix-chip-${unit.version}.glb`];
  assert.ok(glb.size <= 1.5e6, `the model is ${glb.size} B (the explainers' own limit: 1.5 MB)`);
  assert.equal(unit.budget.bytes, glb.size);
  assert.match(unit.budget.notes, /SwiftShader/, 'the phone proxy is measured and said');
  // the textures are deflated by Node's zlib: the manifest names the one the pins hold with, and the build refuses another
  const z = unit.bake.tools.node.match(/zlib ([0-9.]+)/);
  assert.ok(z, 'bake.tools.node names the zlib');
  assert.equal(ZLIB, z[1], 'world.mjs pins the same zlib');
});

test('the build: one clip for the crossing, the counter follows the pulse, no dead marks', () => {
  const src = readFileSync(join(ROOT, 'timepix-chip', 'world.mjs'), 'utf8');
  // Scienced does not restart a clip that is already playing, so the three crossing steps share one clip
  for (const s of ['a-particle-crosses', 'charge-drifts', 'bump-bonds']) assert.deepEqual(scene.presets[s].text.play, ['crossing'], s);
  assert.ok(!/particle_crosses|charge_drifts|bump_signal/.test(src), 'no separate clips for the particle, the charge and the signal');
  // the draft's pulse and clock share one period (let loop), which the counter's bits read (the escape's params.info)
  for (const m of ['pixel_pulse', 'clock_ticks']) assert.equal(scene.motions.find((x) => x.id === m).duration, '$loop', m);
  assert.equal(scene.parts.find((p) => p.id === 'world').params.info.loop, '$loop');
  assert.match(src, /const info = ctx\.params\.info;/);
});

test('a PNG the build writes is read back the same; the writer tiles and samples it as asked', async () => {
  const w = 5, h = 3, px = new Uint8Array(w * h * 4).map((_, i) => (i * 37) % 256);
  const png = encodePng(w, h, px), back = decodePng(png);
  assert.deepEqual([back.w, back.h, back.ch], [w, h, 4]);
  assert.ok(Buffer.from(px).equals(back.px));
  assert.ok(encodePng(w, h, px).equals(png), 'the same pixels, the same bytes');
  assert.throws(() => encodePng(w, h, px.subarray(4)));
  assert.throws(() => encodePng(w, h, new Float32Array(w * h * 4)), 'bytes only: a wider array of the right length is not pixels');
  assert.ok(encodePng(w, h, Buffer.from(px)).equals(png), 'a Buffer is bytes too');
  const g = new Gltf('test');
  const a = g.texturePng(png, 'a'), b = g.texturePng(png, 'b', 'repeat'), c = g.texturePng(png, 'c', 'nearest'), d = g.texturePng(png, 'd', 'repeat');
  assert.deepEqual([a, b, c, d], [0, 1, 2, 3]);
  const j = g.json;
  assert.deepEqual(j.textures.map((t) => t.sampler), [0, 1, 2, 1]);
  assert.deepEqual(j.samplers.map((s) => [s.magFilter, s.wrapS]), [[9729, 33071], [9729, 10497], [9728, 33071]]);
  assert.ok(j.images.every((i) => i.mimeType === 'image/png'));
  assert.throws(() => g.texturePng(png, 'e', 'mirror'));
  // and it stays a glb a reader can open, with no extension required for a PNG
  const m = g.material({ name: 'm', pbrMetallicRoughness: { baseColorTexture: { index: a } } });
  g.node({ name: 'n', mesh: g.mesh('q', [{ geo: new Geo().box([0, 0, 0], [1, 1, 1]).out(), material: m }]) });
  const { MeshoptEncoder } = await import('meshoptimizer');
  const out = await g.toGlb({ MeshoptEncoder });
  const read = readGlb(out.glb);
  assert.equal(read.json.images.length, 4);
  assert.ok(!(read.json.extensionsRequired || []).includes('EXT_texture_webp'));
});
