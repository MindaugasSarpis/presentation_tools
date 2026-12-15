// The scene cores (`kind: "core"`): each the talk's module byte for byte (but a marked capture hook), its
// manifest whole, its exports, its goldens as golden.json says, and the page clock that drives the captures.
// No browser (the captures are `visuals shot` and `visuals check`, which need the GPU).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';
import { loadVisuals, problems, stripCaptureHook, importsOf, ROOT } from '../lib/manifest.mjs';
import { decodePng, samePixels, pixelDelta } from '../lib/png.mjs';
import { installClock } from '../lib/core/clock.mjs';
import { frameOf, presetOrder, FRAME } from '../lib/core/shoot.mjs';

const sha = (b) => createHash('sha256').update(b).digest('hex');
const cores = loadVisuals(ROOT, { kind: 'core' });
const stage = loadVisuals();
const IDS = ['bragg-peak', 'cloud-chamber', 'dipole', 'magnetic-tracks', 'pet-ring', 'spectral-xray', 'timepix', 'touch', 'trigger', 'web'];

test('the ten scene cores, each manifest whole; none among the stage visuals', () => {
  assert.deepEqual(cores.map((v) => v.id), IDS);
  for (const v of cores) assert.deepEqual(problems(v), [], v.id);
  for (const v of stage) assert.ok(v.kind === undefined || v.kind === 'stage', `${v.id} is loaded as a stage visual`);
  // every unit is one of the three kinds: stage, core, scienced (an explainer built for Scienced)
  assert.deepEqual(loadVisuals(ROOT, { kind: 'all' }).length, cores.length + stage.length + loadVisuals(ROOT, { kind: 'scienced' }).length);
});

test('problems() still holds a stage visual to its own rules, and a core to its', () => {
  const s = structuredClone(stage.find((v) => v.id === 'globe'));
  assert.deepEqual(problems(s), []);
  for (const k of ['builders', 'object', 'presets', 'budget']) { const x = structuredClone(s); delete x[k]; assert.ok(problems(x).length, `a stage visual without ${k}`); }
  assert.ok(problems({ ...s, kind: 'scene' }).some((p) => /is not stage, core or scienced/.test(p)));
  const c = structuredClone(cores.find((v) => v.id === 'touch'));
  assert.ok(problems({ ...c, object: { type: 'touch' } }).some((p) => /no builders and no object/.test(p)), 'a core has no object');
  // a core still at the talk's version is held to the talk's bytes (pet-ring); a later version is the library's own,
  // held to its own pin instead
  const talk = structuredClone(cores.find((v) => v.version === v.provenance.version));
  assert.ok(talk, 'a core is still at its talk\'s version');
  assert.ok(problems({ ...talk, provenance: { ...talk.provenance, sha256: 'f'.repeat(64) } }).some((p) => /not the talk's file/.test(p)), 'its bytes are checked');
  assert.ok(problems({ ...c, sha256: 'f'.repeat(64) }).some((p) => /is not the module of/.test(p)), 'a later version is checked against its own pin');
  assert.ok(problems({ ...c, imports: ['three'] }).some((p) => /imports are/.test(p)), 'its imports are read from the module');
  assert.ok(problems({ ...c, presets: { field: { t: -1, note: 'x' } } }).some((p) => /t \(seconds/.test(p)));
  assert.ok(problems({ ...c, usedBy: [] }).some((p) => /usedBy/.test(p)));
  assert.ok(problems({ ...c, budget: { drawCalls: 1 } }).some((p) => /budget\.instances/.test(p)));
});

test('each module is the talk\'s file: byte for byte, or but for one marked capture hook; and pinned', () => {
  for (const v of cores) {
    const src = readFileSync(join(v.dir, v.module), 'utf8');
    assert.equal(sha(src), v.sha256, `${v.id}: the module as pinned at ${v.version}`);
    if (v.version !== v.provenance.version) continue;   // a later version is the library's own
    assert.equal(sha(stripCaptureHook(src)), v.provenance.sha256, v.id);
    const hooked = src.includes('---- capture hook');
    assert.equal(hooked, ['pet-ring', 'timepix'].includes(v.id), `${v.id}: only the parked Scienced port's two cores carry a hook`);
    if (!hooked) assert.equal(sha(src), v.provenance.sha256, `${v.id} is the talk's file as it is`);
    else {
      // the hook only adds lines, and only a handle on the canvas
      const added = src.split('\n').length - stripCaptureHook(src).split('\n').length;
      assert.ok(added > 0 && added <= 14, `${v.id}: ${added} lines`);
      assert.match(src, /canvas(El)?\.__capture = \{/);
      assert.match(v.provenance.changes, /capture hook/);
    }
    assert.equal(v.provenance.commit, 'f20af9ed20c926ec4e99360ce964f586eeae2d23');
    assert.equal(v.provenance.path, `components/scenes/${v.id}.js`);
  }
  // the strip takes the block and nothing else
  assert.equal(stripCaptureHook('a\n  // ---- capture hook (x) ----\n  h = 1\n  // ---- end of the capture hook ----\nb'), 'a\nb');
  assert.equal(stripCaptureHook('a\nb\n'), 'a\nb\n');
});

test('the cores import only three and the kit\'s sound, which is the talk\'s file', () => {
  const kit = JSON.parse(readFileSync(join(ROOT, 'kit', 'kit.json'), 'utf8'));
  const users = [];
  for (const v of cores) {
    const got = importsOf(readFileSync(join(v.dir, v.module), 'utf8'));
    assert.equal(got[0], 'three', v.id);
    for (const i of got.slice(1)) { assert.equal(i, '../kit/sound.js', v.id); assert.ok(existsSync(join(v.dir, i)), `${v.id}: ${i}`); }
    if (got.includes('../kit/sound.js')) users.push(v.id);
  }
  assert.equal(sha(readFileSync(join(ROOT, 'kit', 'sound.js'))), kit.files['sound.js'].sha256);
  assert.deepEqual(kit.files['sound.js'].usedBy, users);
});

test('package.json and index.js export each core by path, and nothing registers it with the stage', () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  const index = readFileSync(join(ROOT, 'index.js'), 'utf8');
  const setup = readFileSync(join(ROOT, 'setup', 'main.ts'), 'utf8');
  for (const v of cores) {
    assert.equal(pkg.exports[`./${v.id}`], `./${v.id}/${v.module}`, v.id);
    assert.ok(pkg.files.includes(`${v.id}/${v.module}`), `${v.id}: in the package's files`);
    // CORES: its version and entry as the manifest says; a path, not an import
    const m = index.match(new RegExp(`'?${v.id}'?: \\{ version: '([^']+)', entry: '([^']+)', module: '([^']+)' \\}`));
    assert.ok(m, `index.js CORES has ${v.id}`);
    assert.deepEqual(m.slice(1), [v.version, v.entry, `slidev-addon-visuals/${v.id}`]);
    assert.ok(!index.includes(`./${v.id}/`), `index.js imports nothing of ${v.id}`);
    assert.ok(!setup.includes(v.id), `setup/main.ts names no ${v.id}`);
    assert.ok(existsSync(join(v.dir, 'CHANGELOG.md')) && readFileSync(join(v.dir, 'CHANGELOG.md'), 'utf8').includes(`## ${v.version}`), `${v.id}'s CHANGELOG has ${v.version}`);
  }
  assert.equal(pkg.exports['./kit/sound'], './kit/sound.js');
  for (const f of ['kit/sound.js', 'kit/kit.json']) assert.ok(pkg.files.includes(f), f);
  // the stage's list of the addon's visuals and builder types is the stage visuals only
  const VISUALS = index.slice(index.indexOf('export const VISUALS'), index.indexOf('export const CORES'));
  for (const v of cores) assert.ok(!VISUALS.includes(`'${v.id}'`) && !VISUALS.includes(` ${v.id}:`), `VISUALS has no ${v.id}`);
  const types = spawnSync(process.execPath, [join(ROOT, 'bin', 'visuals.mjs'), 'types'], { encoding: 'utf8' }).stdout.trim().split(',');
  assert.deepEqual(types, stage.flatMap((v) => v.builders));
});

test('the stage\'s verbs refuse a core; validate takes it', () => {
  const run = (...a) => spawnSync(process.execPath, [join(ROOT, 'bin', 'visuals.mjs'), ...a], { encoding: 'utf8' });
  for (const a of [['pose', 'pet-ring', 'ring'], ['bake', 'web'], ['inputs', 'web'], ['publish', 'web'], ['export', 'scienced', 'web']]) {
    const r = run(...a);
    assert.equal(r.status, 2, a.join(' '));
    assert.match(r.stderr, /is a scene core/);
  }
  const r = run('validate');
  assert.equal(r.status, 0, r.stdout);
  for (const v of cores) assert.match(r.stdout, new RegExp(`${v.id}@${v.version} \\(core\\): ok`));
});

test('each core\'s golden is every preset, shot by this version of its module, as golden.json says', () => {
  for (const v of cores) {
    const gdir = join(v.dir, 'golden');
    assert.ok(existsSync(join(gdir, 'golden.json')), `${v.id} has a golden`);
    const g = JSON.parse(readFileSync(join(gdir, 'golden.json'), 'utf8'));
    assert.equal(g.id, v.id); assert.equal(g.version, v.version); assert.equal(g.kind, 'core');
    assert.equal(g.harness.moduleSha256, sha(readFileSync(join(v.dir, v.module))), `${v.id}: shot by the module as it is`);
    assert.equal(g.harness.moduleSha256, v.sha256, `${v.id}: shot by the module as pinned`);
    assert.deepEqual(g.harness.frame, [FRAME.width, FRAME.height]);
    assert.equal(g.harness.seed, 1); assert.equal(g.harness.fps, 60);
    const pngs = readdirSync(gdir).filter((f) => f.endsWith('.png')).sort();
    assert.deepEqual(pngs, Object.keys(v.presets).map((p) => `${p}.png`).sort(), `${v.id}: a frame a preset`);
    for (const f of pngs) {
      const fr = g.frames[f];
      assert.equal(sha(readFileSync(join(gdir, f))), fr.sha256, `${v.id}/${f}`);
      assert.equal(fr.backend, 'd3d12'); assert.match(fr.renderer, /D3D12/);
      const p = v.presets[f.slice(0, -4)];
      assert.equal(fr.t, p.t); assert.equal(fr.frame, frameOf(p.t));
      const img = decodePng(readFileSync(join(gdir, f)));
      assert.deepEqual([img.w, img.h], [FRAME.width, FRAME.height], `${v.id}/${f}`);
    }
  }
});

test('a preset is a frame number: round(t · 60), shot in time order', () => {
  assert.equal(frameOf(0), 0); assert.equal(frameOf(1.3), 78); assert.equal(frameOf(23.5), 1410); assert.equal(frameOf(0.5, 30), 15);
  assert.deepEqual(presetOrder({ presets: { b: { t: 2 }, a: { t: 1 }, c: { t: 2 } } }).map((p) => p.id), ['a', 'b', 'c']);
  for (const v of cores) {
    const ts = presetOrder(v).map((p) => frameOf(p.t));
    assert.equal(new Set(ts).size, ts.length, `${v.id}: two presets on one frame`);
  }
});

test('the page clock: seeded randomness, frames on a clock that moves only when ticked, draw calls counted', () => {
  // run the init script as Playwright does: its source, in a page-like global of its own
  const calls = [];
  class WebGL2RenderingContext {}
  WebGL2RenderingContext.prototype.drawArrays = function () { calls.push('a'); };
  WebGL2RenderingContext.prototype.drawElementsInstanced = function () { calls.push('ei'); };
  const ctx = { performance: { now: () => 12345 }, WebGL2RenderingContext };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(`(${installClock.toString()})(${JSON.stringify({ seed: 1, fps: 60 })})`, ctx);
  // mulberry32(1), as the stage's shots tool seeds it
  const want = (() => { let s = 1; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();
  const got = Array.from(vm.runInContext('[Math.random(), Math.random(), Math.random()]', ctx));   // (another realm's array)
  assert.deepEqual(got, [want(), want(), want()]);
  const c = ctx.__coreClock;
  assert.equal(ctx.performance.now(), 0); assert.equal(c.frame, 0);
  const seen = [];
  const loop = (ts) => { seen.push(ts); ctx.requestAnimationFrame(loop); new WebGL2RenderingContext().drawArrays(); };
  ctx.requestAnimationFrame(loop);
  const gone = ctx.requestAnimationFrame(() => seen.push('cancelled'));
  ctx.cancelAnimationFrame(gone);
  c.tick(3);
  assert.deepEqual(seen, [1000 / 60, 2000 / 60, 3000 / 60]);
  assert.equal(ctx.performance.now(), 50); assert.equal(c.frame, 3);
  assert.equal(vm.runInContext('Date.now()', ctx) - vm.runInContext('Date.now()', ctx), 0, 'Date.now stands still between ticks');
  c.tick(57);
  assert.equal(ctx.performance.now(), 1000, 'frame 60 is exactly 1 s: computed from the frame, never summed');
  assert.deepEqual({ ...c.last }, { draws: 1, instances: 1 });
  ctx.requestAnimationFrame(() => new WebGL2RenderingContext().drawElementsInstanced(0, 6, 0, 0, 40));
  c.tick(1);
  assert.deepEqual({ ...c.last }, { draws: 2, instances: 41 }, 'an instanced draw counts its instances');
  c.tick(1);
  assert.deepEqual({ ...c.last }, { draws: 1, instances: 1 });
  assert.deepEqual({ ...c.max }, { draws: 2, instances: 41 });
  assert.deepEqual(calls.length, 63);
});

test('samePixels and pixelDelta: the picture, not the encoding', () => {
  const a = { w: 2, h: 1, ch: 3, px: Buffer.from([1, 2, 3, 4, 5, 6]) };
  assert.ok(samePixels(a, { ...a, px: Buffer.from(a.px) }));
  assert.ok(samePixels(a, { w: 2, h: 1, ch: 4, px: Buffer.from([1, 2, 3, 255, 4, 5, 6, 255]) }));
  assert.ok(!samePixels(a, { ...a, px: Buffer.from([1, 2, 3, 4, 5, 7]) }));
  assert.ok(!samePixels(a, { ...a, w: 1, h: 2 }));
  assert.deepEqual(pixelDelta(a, a), { count: 0, max: 0 });
  assert.deepEqual(pixelDelta(a, { ...a, px: Buffer.from([1, 2, 4, 4, 5, 9]) }), { count: 2, max: 3 });
});
