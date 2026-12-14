// The library's plumbing: every manifest whole, the data a deck gets, the pinned fetch, the
// preview deck, the golden diff. No network, no browser, no bake (those are `visuals check` and
// `visuals shot`, which need the tools and the GPU).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { loadVisuals, problems, dataFiles, ROOT } from '../lib/manifest.mjs';
import { usedFiles, ensure, cachedName, store } from '../lib/data.mjs';
import { decodePng, lumaDiff } from '../lib/png.mjs';
import { previewDeck } from '../bin/visuals.mjs';

const tmp = () => mkdtempSync(join(tmpdir(), 'visuals-'));
const visuals = loadVisuals();

test('every visual.json is whole', () => {
  assert.ok(visuals.length >= 3);
  for (const v of visuals) assert.deepEqual(problems(v), [], v.id);
});

test('every data file carries its visual and version in its name, and its object names it', () => {
  for (const v of visuals) {
    for (const f of Object.keys(v.data)) assert.ok(f.startsWith(`${v.id}-${v.version}`), f);
    const named = JSON.stringify(v.object).match(/visual-data\/[\w.-]+/g) || [];
    for (const n of named) assert.ok(v.data[n.slice('visual-data/'.length)], `${v.id}: ${n} is not one of its data files`);
  }
});

test('every committed input is the file its sha256 says', () => {
  for (const v of visuals) for (const i of v.inputs) if (i.path) {
    const got = createHash('sha256').update(readFileSync(join(v.dir, i.path))).digest('hex');
    assert.equal(got, i.sha256, `${v.id}/${i.path}`);
  }
});

test('index.js and package.json export every visual', () => {
  const index = readFileSync(join(ROOT, 'index.js'), 'utf8');
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  for (const v of visuals) {
    assert.ok(index.includes(`./${v.id}/builder.js`), `index.js imports ${v.id}`);
    assert.equal(pkg.exports[`./${v.id}`], `./${v.id}/builder.js`);
    assert.ok(existsSync(join(v.dir, 'CHANGELOG.md')), `${v.id}/CHANGELOG.md`);
    assert.match(readFileSync(join(v.dir, 'CHANGELOG.md'), 'utf8'), new RegExp(`## ${v.version.replace(/\./g, '\\.')}`), `${v.id}'s CHANGELOG has ${v.version}`);
  }
});

test('a deck gets the data of the types it uses, and the files it names', () => {
  const root = tmp();
  mkdirSync(join(root, 'public', 'data'), { recursive: true });
  writeFileSync(join(root, 'public', 'data', 'space.json'), JSON.stringify({ stations: [{ objects: [{ type: 'globe' }, { type: 'detector', src: 'lhcb' }] }] }));
  writeFileSync(join(root, 'deck.md'), '---\n---\n');
  const globe = visuals.find((v) => v.id === 'globe');
  assert.deepEqual(usedFiles(root), Object.keys(globe.data).sort());
  writeFileSync(join(root, 'deck.md'), '---\n---\n\n<img src="visual-data/lis-module-1.0.0.bin">\n');
  assert.ok(usedFiles(root).includes('lis-module-1.0.0.bin'));
  assert.deepEqual(usedFiles(tmp()), []);
});

test('ensure: the cache first, then the release, checked by sha256; a clear failure', async () => {
  const dir = tmp();
  const bytes = Buffer.from('grains');
  const files = { 'x-1.0.0.bin': { release: 'r', size: 6, sha256: createHash('sha256').update(bytes).digest('hex'), visual: 'x' } };
  let calls = 0;
  const ok = async () => { calls++; return new Response(bytes); };
  assert.deepEqual(await ensure('x-1.0.0.bin', { files, dir, fetchImpl: ok }), bytes);
  assert.ok(existsSync(join(dir, cachedName('x-1.0.0.bin', files['x-1.0.0.bin'].sha256))));
  await ensure('x-1.0.0.bin', { files, dir, fetchImpl: ok });
  assert.equal(calls, 1, 'the second read is the cache');
  const bad = async () => new Response(Buffer.from('other'));
  await assert.rejects(ensure('x-1.0.0.bin', { files, dir: tmp(), fetchImpl: bad }), /sha256 .* pinned .*visuals bake x/);
  // a bake's store() is what ensure() then finds
  const d2 = tmp(); store('x-1.0.0.bin', bytes, d2);
  assert.deepEqual(await ensure('x-1.0.0.bin', { files, dir: d2, fetchImpl: bad }), bytes);
});

test('the preview deck: a station per visual, a slide per preset, only that visual lit', () => {
  const { md, space, index } = previewDeck(visuals);
  assert.equal(space.stations.length, visuals.length);
  const presets = visuals.reduce((n, v) => n + Object.keys(v.presets).length, 0);
  assert.equal(index.length, presets);
  assert.equal((md.match(/^steps: /gm) || []).length, presets);
  assert.match(md, /addons:\n {2}- slidev-addon-stage\n {2}- \.\//);
  const lis = index.find((e) => e.id === 'lis-module' && e.preset === 'end');
  const block = md.split(/^---$/m).filter((b) => b.includes('steps:'))[lis.slide - 1];
  const steps = JSON.parse(block.match(/^steps: (.*)$/m)[1]);
  assert.equal(steps.lis, 1); assert.equal(steps.globe, 0); assert.equal(steps.det, 0);
  const st = space.stations.find((s) => s.id === 'lis-module');
  assert.equal(st.objects[0].type, 'lis-module');
  assert.ok(st.objects.some((o) => o.type === 'lis-module-pulse'));
});

// a w×h greyscale PNG of one value, or of a function of (x, y)
function png(w, h, f) {
  const raw = Buffer.alloc(h * (w + 1));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw[y * (w + 1) + 1 + x] = typeof f === 'function' ? f(x, y) : f;
  const chunk = (kind, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    return Buffer.concat([len, Buffer.from(kind, 'ascii'), data, Buffer.alloc(4)]);   // the CRC is not read here
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

test('the golden diff: the same frame is 0 apart; a changed corner shows as a share', () => {
  const a = decodePng(png(10, 10, 100)), b = decodePng(png(10, 10, (x, y) => (x < 5 && y < 2 ? 200 : 100)));
  assert.deepEqual(lumaDiff(a, a), { mean: 0, share: 0 });
  const d = lumaDiff(a, b);
  assert.equal(d.share, 0.1);
  assert.equal(d.mean, 10);
  assert.equal(lumaDiff(a, decodePng(png(5, 5, 0))).share, 1);
});

test('an earlier version stays reachable by name, never by type; notes and setup/ are read as the build reads them', () => {
  const v = structuredClone(visuals.find((x) => x.id === 'globe'));
  v.published = { 'globe-0.9.0.json': { release: 'visuals-data', size: 1, sha256: 'a'.repeat(64) } };
  const root = tmp();
  mkdirSync(join(root, 'setup'), { recursive: true });
  writeFileSync(join(root, 'slides.md'), '---\n---\n');
  writeFileSync(join(root, 'CLAUDE.md'), 'notes: { type: globe }\n');
  assert.deepEqual(usedFiles(root, [v]), [], 'a note in CLAUDE.md pulls nothing in');
  writeFileSync(join(root, 'setup', 'main.ts'), "space.add({ type: 'globe' })\n");
  assert.deepEqual(usedFiles(root, [v]), Object.keys(v.data).sort(), 'a type in setup/ counts');
  writeFileSync(join(root, 'slides.md'), '---\n---\n<!-- visual-data/globe-0.9.0.json -->\n');
  assert.ok(usedFiles(root, [v]).includes('globe-0.9.0.json'), 'an older file by name');
  assert.equal(dataFiles([v])['globe-0.9.0.json'].current, false);
});

test('a deck object over a visual\'s defaults: its fields win, objects merge a level down', async () => {
  const { withDefaults } = await import('../lib/defaults.js');
  const d = { size: 1, parts: { a: { c: 1 }, b: { c: 2 } }, person: { gain: 1, color: 'x' }, arr: [1, 2] };
  const o = withDefaults(d, { size: 2, parts: { a: { c: 9 } }, person: { gain: 0.5 }, arr: [3] });
  assert.deepEqual(o, { size: 2, parts: { a: { c: 9 }, b: { c: 2 } }, person: { gain: 0.5, color: 'x' }, arr: [3] });
  assert.deepEqual(d.parts.a, { c: 1 }, 'the defaults are not changed');
});

test('no library type is one a talk registers for itself', () => {
  const talkTypes = ['lis-pulse', 'pentaquark', 'pentaquark-cc', 'interior', 'collab-globe', 'idetector', 'detector', 'kpentaquark'];
  for (const v of visuals) for (const b of v.builders) assert.ok(!talkTypes.includes(b), `${v.id}: ${b}`);
});
