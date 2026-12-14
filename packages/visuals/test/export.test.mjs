// The Scienced exporter: the GLB it writes is well formed and as Scienced accepts it (only allowed
// extensions required; quantised bounds in the component's own values, or three's bounding sphere shrinks
// and the cloud is culled), and each visual's export gives the bytes pinned in its visual.json. The data
// comes from the cache or the visuals-data release (the same fetch a build does).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Glb, quantise, ready } from '../lib/export/glb.mjs';
import { buildScene, exportScienced } from '../lib/export/scienced.mjs';
import { loadVisuals } from '../lib/manifest.mjs';
import { ensure } from '../lib/data.mjs';
import { createRequire } from 'node:module';
const validator = createRequire(import.meta.url)('gltf-validator');

// Scienced's server accepts only these in extensionsRequired (packages/server/src/explainers/studio/model.ts)
const ALLOWED_REQUIRED = /^(KHR_materials_\w+|KHR_mesh_quantization|KHR_texture_transform|EXT_meshopt_compression|EXT_texture_webp)$/;
const NAME = /^[A-Za-z0-9_.-]{1,64}$/;

function parseGlb(buf) {
  assert.equal(buf.readUInt32LE(0), 0x46546c67, 'glTF magic');
  assert.equal(buf.readUInt32LE(8), buf.length, 'the length in the header');
  const jl = buf.readUInt32LE(12);
  assert.equal(buf.readUInt32LE(16), 0x4e4f534a);
  const json = JSON.parse(buf.subarray(20, 20 + jl).toString('utf8'));
  const bl = buf.readUInt32LE(20 + jl);
  assert.equal(buf.readUInt32LE(24 + jl), 0x004e4942);
  return { json, binLength: bl };
}

test('quantise keeps min and max in int16 units, and the node transform restores the positions', () => {
  const p = new Float32Array([0, 0, 0, 2, 4, -6, 1, 2, -3]);
  const q = quantise(p);
  assert.deepEqual(q.min, [-32767, -32767, -32767]);
  assert.deepEqual(q.max, [32767, 32767, 32767]);
  for (let i = 0; i < p.length; i++) {
    const a = i % 3, back = q.q[i] / 32767 * q.scale[a] + q.translation[a];
    assert.ok(Math.abs(back - p[i]) < 1e-3, `${i}: ${back} vs ${p[i]}`);
  }
});

test('a GLB of meshopt-compressed, quantised points is well formed', async () => {
  await ready();
  const g = new Glb();
  g.ext('KHR_mesh_quantization', true);
  const q = quantise(new Float32Array([0, 0, 0, 1, 1, 1, 2, 0, 1, 0.5, 0.5, 0.5]));
  const P = g.accessor({ array: q.q, type: 'VEC3', normalized: true, min: q.min, max: q.max });
  const C = g.accessor({ array: new Uint8Array(16).fill(200), type: 'VEC4', normalized: true });
  const mesh = g.mesh({ name: 'm', primitives: [{ attributes: { POSITION: P, COLOR_0: C }, mode: 0 }] });
  g.node({ name: 'n', mesh, translation: q.translation, scale: q.scale });
  const { json, binLength } = parseGlb(g.bytes());
  assert.equal(json.buffers[0].byteLength, binLength, 'buffer 0 is the BIN chunk');
  assert.equal(json.buffers[1].extensions.EXT_meshopt_compression.fallback, true);
  for (const v of json.bufferViews) if (v.extensions?.EXT_meshopt_compression) {
    assert.equal(v.buffer, 1); assert.equal(v.extensions.EXT_meshopt_compression.buffer, 0);
    assert.equal(v.byteStride % 4, 0);
  }
  assert.deepEqual(json.extensionsRequired, ['EXT_meshopt_compression', 'KHR_mesh_quantization']);
  assert.equal(json.accessors[P].componentType, 5122);
  assert.equal(json.accessors[P].normalized, true);
});

const visuals = loadVisuals().filter((v) => v.export?.scienced);
const bytes = new Map();
const data = (name) => bytes.get(String(name).replace(/^\/?visual-data\//, ''));

for (const v of visuals) {
  test(`${v.id}: every export matches its pin, and is a glb Scienced accepts`, async () => {
    for (const f of Object.keys(v.data)) bytes.set(f, await ensure(f));
    for (const [key, pin] of Object.entries(v.export.scienced.sha256 || {})) {
      const [route, theme, nofocus] = key.split('-');
      const scene = await buildScene(v, { data, route, theme, focus: nofocus !== 'nofocus', maxGrains: route === 'instanced' ? 36000 : Infinity });
      assert.equal(createHash('sha256').update(scene.bytes).digest('hex'), pin, `${v.id} ${key}`);
      const { json } = parseGlb(scene.bytes);
      for (const e of json.extensionsRequired || []) assert.match(e, ALLOWED_REQUIRED, `${key}: ${e} must not be required`);
      const names = json.nodes.map((n) => n.name).filter(Boolean);
      assert.equal(new Set(names).size, names.length, `${key}: node names are unique`);
      for (const n of names) assert.match(n, NAME);
      for (const a of json.accessors) if (a.normalized && a.componentType === 5122 && a.min) assert.ok(Math.max(...a.max.map(Math.abs)) > 1, `${key}: quantised bounds are raw int16`);
      assert.ok(scene.bytes.length < 12 * 1024 * 1024, 'under Scienced\'s 12 MB');
      const report = await validator.validateBytes(new Uint8Array(scene.bytes));
      assert.equal(report.issues.numErrors, 0, `${key}: the Khronos validator: ${report.issues.messages.filter((m) => m.severity === 0).map((m) => m.code + ' ' + m.pointer).slice(0, 3).join('; ')}`);
      assert.equal(report.issues.numWarnings, 0, `${key}: validator warnings`);
    }
  });
}

test('the folder: a format-1 manifest whose names are all in the glb', async () => {
  const v = visuals.find((x) => x.id === 'globe');
  for (const f of Object.keys(v.data)) bytes.set(f, await ensure(f));
  const out = mkdtempSync(join(tmpdir(), 'visuals-export-'));
  const res = await exportScienced(v, { data, out, route: 'points', ffmpeg: 'true' });   // `true`: no stills in a test
  const m = JSON.parse(readFileSync(join(res.dir, 'explainer.json'), 'utf8'));
  const { json } = parseGlb(readFileSync(join(res.dir, 'scene.glb')));
  const names = new Set(json.nodes.map((n) => n.name));
  assert.equal(m.format, 1);
  assert.ok(m.title.length >= 3 && m.title.length <= 120 && m.summary.length >= 10);
  assert.ok(m.steps.length >= 1 && m.steps.length <= 40 && m.scene.toggle.length <= 32);
  for (const t of m.scene.toggle) assert.ok(names.has(t), `toggle ${t}`);
  for (const s of m.steps) {
    assert.match(s.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/); assert.ok(s.id.length >= 3);
    assert.ok(names.has(s.camera.position) && names.has(s.camera.target), s.id);
    assert.ok(s.camera.fov >= 15 && s.camera.fov <= 90);
    for (const x of s.show) assert.ok(m.scene.toggle.includes(x), `${s.id} shows ${x}`);
  }
  for (const src of m.sources) assert.match(src.url, /^https:\/\//);
  assert.equal(m.steps.at(-1).id, 'credits');
});
