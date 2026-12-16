// The gate of the visual engine (lib/engine/checks/): the style lint, the budget, the probe's reading of shots.json,
// and gateUnit's verdict and review rule. No browser and no GPU: the shots are a stand-in `run`, the compiler and
// the schema are stand-ins under test/fixtures/engine/compiler/ (the interface the gate assumes of lib/engine/).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { parse } from 'yaml';
import { encodePng } from '../lib/png.mjs';
import { lintSpec, lintStatus, sceneryWord, lumaOf, LIMITS } from '../lib/engine/checks/lint.mjs';
import { checkBudget, engineTiers, looksInUse } from '../lib/engine/checks/budget.mjs';
import { readProbe, judgeLeg, probeUnit, LEGS, proxyOf } from '../lib/engine/checks/probe.mjs';
import { gateUnit, printGate, isSpecBuilder, canonical } from '../lib/engine/checks/gate.mjs';
import { ROOT } from '../lib/manifest.mjs';

const FIX = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'engine');
const COMPILER = join(FIX, 'compiler');
const tmp = () => mkdtempSync(join(tmpdir(), 'visuals-gate-'));
const yamlOf = (f) => parse(readFileSync(join(FIX, f), 'utf8'));
const jsonOf = (f) => JSON.parse(readFileSync(join(FIX, f), 'utf8'));
const clean = () => yamlOf('clean/scene.yaml');
const cleanLock = () => jsonOf('clean/scene.lock.json');
const TIERS = [300000, 160000, 60000, 30000];
const only = (findings, level) => findings.filter((f) => f.level === level);

// a w × h PNG, each pixel's grey level from fn(x, y)
function png(w, h, fn) {
  const px = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = fn(x, y), i = (y * w + x) * 4; px[i] = px[i + 1] = px[i + 2] = v; px[i + 3] = 255; }
  return encodePng(w, h, px);
}
// a golden/ folder: a dark frame for `look`, and labels.json with the ring's label on it
function goldens({ frame = png(100, 60, () => 12), labels = { look: [{ anchor: 'ring', x: 50, y: 30, w: 40, h: 16 }] } } = {}) {
  const d = tmp();
  writeFileSync(join(d, 'look.png'), frame);
  if (labels) writeFileSync(join(d, 'labels.json'), JSON.stringify(labels));
  return d;
}

// ---- the style lint ------------------------------------------------------------------------------

test('lint: the clean spec passes every rule, with its lock and goldens', () => {
  const f = lintSpec(clean(), { lock: cleanLock(), goldens: goldens() });
  assert.deepEqual(f.filter((x) => x.level !== 'info'), []);
  assert.equal(lintStatus(f), 'pass');
});

test('lint: without goldens or labels.json the image rules say they did not run, not that they passed', () => {
  const f = lintSpec(clean(), { lock: cleanLock() });
  assert.deepEqual(only(f, 'skipped').map((x) => x.rule).sort(), ['busy-behind-label', 'glare']);
  const g = lintSpec(clean(), { lock: cleanLock(), goldens: goldens({ labels: null }) });
  assert.deepEqual(only(g, 'skipped').map((x) => x.rule), ['busy-behind-label']);
  const h = lintSpec(clean(), { goldens: goldens() });
  assert.deepEqual(only(h, 'skipped').map((x) => x.rule), ['context-share']);
});

test('lint: role atmosphere (or none) is an error', () => {
  const f = lintSpec(yamlOf('atmosphere.yaml'));
  const e = only(f, 'error');
  assert.equal(e.length, 1);
  assert.equal(e[0].rule, 'role'); assert.equal(e[0].part, 'glow_field');
  assert.match(e[0].message, /atmosphere/);
  const s = clean(); delete s.parts[2].role;
  assert.deepEqual(only(lintSpec(s), 'error').map((x) => [x.rule, x.part]), [['role', 'ground']]);
  assert.equal(lintStatus(f), 'fail');
});

test('lint: a part named starfield, or drawn as terrain, is scenery: an error; a cloud chamber is not', () => {
  const e = only(lintSpec(yamlOf('starfield.yaml')), 'error');
  assert.deepEqual(e.map((x) => [x.rule, x.part]), [['scenery', 'starfield'], ['scenery', 'ground']]);
  assert.match(e[1].message, /form 'terrain'/);
  assert.equal(sceneryWord('sky_dome'), 'sky');
  assert.equal(sceneryWord('back-trees'), 'tree');
  assert.equal(sceneryWord('fogLayer'), 'fog');
  assert.equal(sceneryWord('skyline'), null);
  assert.equal(sceneryWord('starting_ring'), null);
  assert.equal(sceneryWord('cloud_chamber_tracks'), null);
  assert.equal(sceneryWord('cloud_chamber_cloud'), 'cloud');
});

test('lint: context parts over 40 % of the tier-0 grains warn', () => {
  const f = lintSpec(clean(), { lock: jsonOf('context-heavy.lock.json'), goldens: goldens() });
  const w = only(f, 'warning');
  assert.deepEqual(w.map((x) => x.rule), ['context-share']);
  assert.match(w[0].message, /65\.2 %/);
  assert.equal(lintStatus(f), 'warn');
});

test('lint: a context part brighter than the dimmest principle part warns; colours by $param, hex, short hex', () => {
  assert.ok(Math.abs(lumaOf('#ffffff') - 1) < 1e-9);
  assert.equal(lumaOf('#fff'), lumaOf('#ffffff'));
  assert.equal(lumaOf('cobalt'), null);
  const s = clean(); s.parts[2].alpha = 1; s.parts[2].color = '#ffffff';
  const w = only(lintSpec(s, { lock: cleanLock(), goldens: goldens() }), 'warning');
  assert.deepEqual(w.map((x) => [x.rule, x.part]), [['context-bright', 'ground']]);
  // a swatch is not read: said so (info), nothing follows
  s.parts[2].color = 'steel';
  const f = lintSpec(s, { lock: cleanLock(), goldens: goldens() });
  assert.deepEqual(only(f, 'warning'), []);
  assert.deepEqual(only(f, 'info').map((x) => [x.rule, x.part]), [['context-bright', 'ground']]);
});

test('lint: lint.allow silences a warning only with a why, and never an error', () => {
  const f = lintSpec(yamlOf('allow.yaml'), { goldens: goldens({ labels: null }) });
  const bright = f.filter((x) => x.rule === 'context-bright');
  assert.deepEqual(bright.map((x) => [x.part, !!x.allowed]), [['coast', true], ['border', false]]);
  assert.match(bright[0].why, /lake/);
  const allowErrors = f.filter((x) => x.rule === 'allow');
  assert.equal(allowErrors.length, 2);
  assert.ok(allowErrors.every((x) => x.level === 'error'));
  assert.match(allowErrors[0].message, /no why/);
  assert.match(allowErrors[1].message, /'scenery' is an error/);
  assert.equal(lintStatus(f), 'fail');
  // an allow of an error's rule leaves the error standing
  const s = yamlOf('atmosphere.yaml'); s.lint = { allow: [{ rule: 'role', part: 'glow_field', why: 'it looks nice' }] };
  assert.deepEqual(only(lintSpec(s), 'error').map((x) => x.rule).sort(), ['allow', 'role']);
  // with a why, the warning is allowed and the lint passes
  const t = clean(); t.parts[2].alpha = 1; t.parts[2].color = '#ffffff';
  t.lint = { allow: [{ rule: 'context-bright', part: 'ground', why: 'the ground line is the reference the ring is read against' }] };
  assert.equal(lintStatus(lintSpec(t, { lock: cleanLock(), goldens: goldens() })), 'pass');
});

test('lint: more than 12 parts warn', () => {
  const s = clean();
  for (let i = 0; i < 10; i++) s.parts.push({ id: `bead_${i}`, role: 'principle', form: 'cluster', count: 100, color: '#ffffff' });
  assert.deepEqual(only(lintSpec(s, { lock: cleanLock(), goldens: goldens() }), 'warning').map((x) => x.rule), ['part-count']);
});

test('lint: a golden with over 6 % of its pixels near white is glare', () => {
  // 10 of 100 rows white: 10 %
  const blown = png(100, 100, (x, y) => (y < 10 ? 250 : 10));
  const w = only(lintSpec(clean(), { lock: cleanLock(), goldens: goldens({ frame: blown, labels: null }) }), 'warning');
  assert.deepEqual(w.map((x) => [x.rule, x.preset]), [['glare', 'look']]);
  assert.match(w[0].message, /10\.0 %/);
  // 5 rows: 5 %, under the limit; 236 counts, 235 does not
  const some = png(100, 100, (x, y) => (y < 5 ? 255 : y < 50 ? 235 : 10));
  assert.deepEqual(only(lintSpec(clean(), { lock: cleanLock(), goldens: goldens({ frame: some, labels: null }) }), 'warning'), []);
  assert.equal(LIMITS.glareLuma, 235);
});

test('lint: a bright picture inside a label\'s box is busy-behind-label', () => {
  // the middle of the frame bright (where the ring's label sits), the rest dark: no glare (under 6 % at > 235)
  const busy = png(100, 60, (x, y) => (Math.abs(x - 50) < 25 && Math.abs(y - 30) < 10 ? 120 : 8));
  const w = only(lintSpec(clean(), { lock: cleanLock(), goldens: goldens({ frame: busy }) }), 'warning');
  assert.deepEqual(w.map((x) => [x.rule, x.preset, x.label]), [['busy-behind-label', 'look', 'ring']]);
  // the label moved to the dark corner: fine
  const f = lintSpec(clean(), { lock: cleanLock(), goldens: goldens({ frame: busy, labels: { look: [{ anchor: 'ring', x: 10, y: 8 }] } }) });
  assert.deepEqual(only(f, 'warning'), []);
});

// ---- the budget ----------------------------------------------------------------------------------

test('budget: the engine\'s tier budgets are the stage\'s FORM_BUDGET, read from slidev-addon-stage', async () => {
  const pkg = createRequire(import.meta.url).resolve('slidev-addon-stage/package.json');
  const { FORM_BUDGET } = await import(pathToFileURL(join(dirname(pkg), 'stage', 'budget.js')).href);
  assert.deepEqual(await engineTiers(), FORM_BUDGET);
  assert.deepEqual(await engineTiers(), TIERS);
});

test('budget: the clean spec is within its grains, the tiers and its draw calls (one per look, labels none)', () => {
  const b = checkBudget(clean(), cleanLock(), TIERS);
  assert.equal(b.status, 'pass', b.problems.join('; '));
  assert.deepEqual(b.drawCalls, { used: 2, budget: 2, looks: ['glow', 'grains'] });
  assert.deepEqual(b.grains, { tier0: 40000, budget: 40000 });
  assert.deepEqual(looksInUse({ parts: [{ id: 'a', role: 'principle', form: 'builder' }, { id: 'b', role: 'label', form: 'label' }] }), { looks: [], builders: ['a'] });
});

test('budget: a tier over the engine\'s budget fails, as do tier-0 grains over budget.grains and draw calls over', () => {
  const s = clean(); s.budget.grains = 90000;
  const b = checkBudget(s, jsonOf('over-tier.lock.json'), TIERS);
  assert.equal(b.status, 'fail');
  assert.equal(b.problems.length, 1);
  assert.match(b.problems[0], /^tier 2: 90 000 grains, over the engine's 60 000/);
  const t = clean(); t.budget.grains = 30000; t.budget.drawCalls = 1;
  const c = checkBudget(t, cleanLock(), TIERS);
  assert.deepEqual(c.problems.map((p) => p.split(':')[0]), ['tier 0', '2 draw calls (looks in use']);
  assert.equal(checkBudget(clean(), null, TIERS).status, 'fail');
  const bad = cleanLock(); bad.tiers['1'].total = 1;
  assert.match(checkBudget(clean(), bad, TIERS).problems[0], /not the sum of its parts/);
});

// ---- the probe -----------------------------------------------------------------------------------

const stageShots = (id, rows, backend) => ({ frames: [], report: rows.map((fps, i) => ({ visual: id, slide: i + 1, probe: true, fps, renderer: `fake ${backend}`, backend })) });

test('probe: the stage\'s fps become frame times; at the display\'s rate a smaller budget passes with a note', () => {
  const r = readProbe(stageShots('u', [60, 20], 'd3d12'), { id: 'u', presets: ['look', 'after'] });
  assert.deepEqual(Object.keys(r.presets), ['look', 'after']);
  assert.equal(r.presets.look.capped, true); assert.equal(r.presets.after.meanMs, 50);
  const strong = judgeLeg(LEGS[0], readProbe(stageShots('u', [60, 59.5], 'd3d12'), { id: 'u', presets: ['look', 'after'] }), 1);
  assert.equal(strong.status, 'pass');
  assert.match(strong.notes.join(' '), /display's rate/);
  const weak = judgeLeg(LEGS[1], r, 4);
  assert.equal(weak.status, 'fail');
  assert.match(weak.problems[0], /after: mean 50 ms, over budget\.frameMs\.proxy 4 ms/);
  const hung = judgeLeg(LEGS[1], readProbe(stageShots('u', [8], 'llvmpipe'), { id: 'u', presets: ['look'] }), null);
  assert.match(hung.problems[0], /125 ms, over 100 ms \(the hang rule\)/);
  // a core's frames: its worst frame is judged
  const core = readProbe({ frames: [{ id: 'c', preset: 'p', ms: { frames: 30, median: 3, p95: 9, max: 140 }, backend: 'llvmpipe' }] }, { id: 'c' });
  assert.deepEqual(judgeLeg(LEGS[1], core, 10).problems, ['p: a frame of 140 ms, over 100 ms (the hang rule)']);
});

// a stand-in for `visuals shot` and `visuals diff`: d3d12 reached or not, the fps each backend gives
function fakeRun({ d3d12 = true, fps = { d3d12: 60, llvmpipe: 300 }, diffOk = true, id = 'clean-rings', presets = ['look'] } = {}) {
  const calls = [];
  const run = (args) => {
    calls.push(args);
    const out = args[args.indexOf('--out') + 1], gl = args[args.indexOf('--gl') + 1];
    if (args[0] === 'diff') return { status: diffOk ? 0 : 1, stdout: presets.map((p) => `${id}/${p}.png: mean |Δluma| ${diffOk ? '0.10' : '9.00'}, 0.00 % of pixels off by > 24 ${diffOk ? '  ok' : '  OVER'}`).join('\n'), stderr: '' };
    if (gl === 'd3d12' && !d3d12) return { status: 1, stdout: '', stderr: 'slidev-stage-shots: no browser reached d3d12 (d3d12: no /dev/dxg)\n' };
    const frames = args.includes('--probe') ? [] : presets.map((p) => ({ id, preset: p, file: `${id}/${p}.png`, renderer: `fake ${gl}`, backend: gl }));
    const report = args.includes('--probe') ? presets.map((p, i) => ({ visual: id, slide: i + 1, probe: true, fps: fps[gl], renderer: `fake ${gl}`, backend: gl })) : [];
    writeFileSync(join(out, 'shots.json'), JSON.stringify({ gl, frames, report }));
    return { status: args.includes('--probe') ? 1 : 0, stdout: '', stderr: '' };   // a stage probe takes no photographs: shot counts the frames missing
  };
  return { run, calls };
}

test('probe: d3d12 not reached is skipped, not passed; both legs run at their tiers', () => {
  const unit = { id: 'clean-rings', presets: { look: {} } };
  const ok = fakeRun();
  const p = probeUnit(unit, { run: ok.run, budget: clean().budget });
  assert.equal(p.status, 'pass');
  assert.deepEqual(ok.calls.map((a) => [a[a.indexOf('--gl') + 1], a[a.indexOf('--tier') + 1]]), [['d3d12', '0'], ['llvmpipe', '2']]);
  const none = probeUnit(unit, { run: fakeRun({ d3d12: false }).run, budget: clean().budget });
  assert.equal(none.status, 'skipped');
  assert.equal(none.legs.strong.status, 'skipped'); assert.match(none.legs.strong.why, /not reached/);
  assert.equal(none.legs.weak.status, 'pass');
  const slow = probeUnit(unit, { run: fakeRun({ d3d12: false, fps: { llvmpipe: 30 } }).run, budget: clean().budget });
  assert.equal(slow.status, 'fail');
});

test('probe: the weak leg is gated by the measured proxy; without one it is skipped as uncalibrated, with its numbers', () => {
  const unit = { id: 'clean-rings', presets: { look: {} } };
  const budget = { frameMs: { weak: 4, strong: 1 } };
  const p = probeUnit(unit, { run: fakeRun({ fps: { d3d12: 60, llvmpipe: 20 } }).run, budget });
  assert.equal(p.status, 'skipped');
  const w = p.legs.weak;
  assert.equal(w.status, 'skipped');
  assert.equal(w.why, 'uncalibrated: run visuals gate clean-rings --calibrate');
  assert.equal(w.measuredMs, 50); assert.equal(w.presets.look.meanMs, 50);
  assert.equal(w.estimateMs, 4);   // the laptop estimate: reported, 50 ms over it fails nothing
  assert.deepEqual(w.problems, []);
  // within its proxy it passes; past it, it fails; the hang rule fails it uncalibrated too
  assert.equal(probeUnit(unit, { run: fakeRun({ fps: { d3d12: 60, llvmpipe: 20 } }).run, budget: { frameMs: { ...budget.frameMs, proxy: 63 } } }).status, 'pass');
  assert.equal(probeUnit(unit, { run: fakeRun({ fps: { d3d12: 60, llvmpipe: 20 } }).run, budget: { frameMs: { ...budget.frameMs, proxy: 40 } } }).status, 'fail');
  assert.equal(probeUnit(unit, { run: fakeRun({ fps: { d3d12: 60, llvmpipe: 5 } }).run, budget }).legs.weak.status, 'fail');
  assert.equal(proxyOf(50), 63); assert.equal(proxyOf(3.33), 5);
});

// ---- the gate ------------------------------------------------------------------------------------

// a spec unit in a temp folder: the clean spec, its lock as the stand-in compiler writes it, scene.json, visual.json,
// a golden of one dark frame with labels.json; and an earlier gate.json that reviewed commit `base`
async function unitDir({ yaml = join(FIX, 'clean', 'scene.yaml'), base = 'c0ffee', builder = null } = {}) {
  const d = join(tmp(), 'clean-rings');
  mkdirSync(join(d, 'golden'), { recursive: true });
  cpSync(yaml, join(d, 'scene.yaml'));
  const { compileScene } = await import(pathToFileURL(join(COMPILER, 'compile.mjs')).href);
  const c = compileScene(d);
  writeFileSync(join(d, 'scene.lock.json'), JSON.stringify(c.lock, null, 2));
  writeFileSync(join(d, 'scene.json'), JSON.stringify(c.scene, null, 2));
  writeFileSync(join(d, 'visual.json'), JSON.stringify(c.visual, null, 2));
  writeFileSync(join(d, 'golden', 'look.png'), png(100, 60, () => 12));
  writeFileSync(join(d, 'golden', 'labels.json'), JSON.stringify({ look: [{ anchor: 'ring', x: 50, y: 30 }] }));
  writeFileSync(join(d, 'golden', 'golden.json'), JSON.stringify({ id: 'clean-rings', version: '1.0.0', frames: {} }));
  writeFileSync(join(d, 'builder.js'), builder ?? "import scene from './scene.json'\nimport { specUnit } from '../lib/engine/stage.js'\nexport const { install, VERSION, layout } = specUnit(scene)\n");
  if (base) writeFileSync(join(d, 'gate.json'), JSON.stringify({ unit: 'clean-rings', git: { head: base, base } }));
  return d;
}
const gitAt = (head, changed = []) => ({ head: () => head, changedSince: () => changed });
const opts = (o = {}) => ({ engineDir: COMPILER, tiers: TIERS, git: gitAt('c0ffee'), now: new Date('2026-12-16T12:00:00Z'), ...o });

test('gate: a clean spec unit with every check run passes and needs no review', async () => {
  const d = await unitDir();
  const f = fakeRun();
  const g = await gateUnit(d, opts({ run: f.run }));
  for (const n of ['schema', 'compile', 'budget', 'probe', 'golden', 'lint']) assert.equal(g.checks[n].status, 'pass', `${n}: ${g.checks[n].summary}`);
  assert.equal(g.verdict, 'pass');
  assert.equal(g.needsReview, false, g.review.reasons.join('; '));
  const j = JSON.parse(readFileSync(join(d, 'gate.json'), 'utf8'));
  assert.deepEqual(Object.keys(j).slice(0, 6), ['unit', 'version', 'at', 'checks', 'verdict', 'needsReview']);
  assert.equal(j.unit, 'clean-rings'); assert.equal(j.version, '1.0.0'); assert.equal(j.at, '2026-12-16T12:00:00.000Z');
  assert.deepEqual(j.git, { head: 'c0ffee', base: 'c0ffee' });
  assert.match(printGate(g), /^gate clean-rings@1\.0\.0: PASS, no review needed\n {2}schema {3}pass/);
  assert.ok(f.calls.some((a) => a[0] === 'diff'));
});

test('gate: --no-render skips the probe and the golden, says so, and sends the unit to review', async () => {
  const d = await unitDir(), earlier = readFileSync(join(d, 'gate.json'), 'utf8')
  const g = await gateUnit(d, opts({ render: false, run: () => assert.fail('no shots with --no-render') }));
  assert.equal(g.verdict, 'pass');
  assert.equal(g.checks.probe.status, 'skipped'); assert.equal(g.checks.golden.status, 'skipped');
  assert.equal(g.checks.probe.summary, '--no-render');
  assert.equal(g.needsReview, true);
  assert.deepEqual(g.review.reasons, ['probe skipped: --no-render', 'golden skipped: --no-render']);
  // a partial run leaves the full run's gate.json as it was and writes gate.partial.json
  assert.equal(readFileSync(join(d, 'gate.json'), 'utf8'), earlier); assert.equal(JSON.parse(readFileSync(join(d, 'gate.partial.json'), 'utf8')).render, false)
  const full = await gateUnit(d, opts({ run: fakeRun().run })), before = readFileSync(join(d, 'gate.json'), 'utf8')
  assert.equal(full.file, 'gate.json')
  await gateUnit(d, opts({ render: false, run: () => assert.fail('no shots') }))
  assert.equal(readFileSync(join(d, 'gate.json'), 'utf8'), before, 'gate.json is the full run\'s')
});

test('gate: a golden off its tolerances, or a probe over budget, fails the verdict', async () => {
  const g = await gateUnit(await unitDir(), opts({ run: fakeRun({ diffOk: false }).run }));
  assert.equal(g.checks.golden.status, 'fail'); assert.equal(g.verdict, 'fail');
  const h = await gateUnit(await unitDir(), opts({ run: fakeRun({ fps: { d3d12: 60, llvmpipe: 40 } }).run }));
  assert.equal(h.checks.probe.status, 'fail'); assert.equal(h.verdict, 'fail');
  const k = await gateUnit(await unitDir(), opts({ run: fakeRun({ d3d12: false }).run }));
  assert.equal(k.checks.probe.status, 'skipped'); assert.equal(k.checks.golden.status, 'skipped');
  assert.equal(k.verdict, 'pass'); assert.equal(k.needsReview, true);
});

test('gate: the compile check wants two equal compiles, equal to the committed lock', async () => {
  const d = await unitDir();
  const lock = JSON.parse(readFileSync(join(d, 'scene.lock.json'), 'utf8'));
  lock.tiers['0'].parts.ring.grains += 1; lock.tiers['0'].total += 1;
  writeFileSync(join(d, 'scene.lock.json'), JSON.stringify(lock));
  const g = await gateUnit(d, opts({ render: false }));
  assert.equal(g.checks.compile.status, 'fail');
  assert.match(g.checks.compile.summary, /committed scene\.lock\.json is not what the compiler gives/);
  assert.equal(g.verdict, 'fail');
  globalThis.__gateFlaky = true;
  try {
    const h = await gateUnit(await unitDir(), opts({ render: false }));
    assert.match(h.checks.compile.summary, /two compiles gave different locks/);
  } finally { delete globalThis.__gateFlaky; }
  // a spec edited after its compile: the lock's source is not the yaml's
  const e = await unitDir();
  writeFileSync(join(e, 'scene.yaml'), readFileSync(join(e, 'scene.yaml'), 'utf8') + '\n# edited\n');
  assert.match((await gateUnit(e, opts({ render: false }))).checks.compile.summary, /committed scene\.lock\.json/);
});

test('gate: a spec with role atmosphere fails the schema and the lint', async () => {
  const d = await unitDir({ yaml: join(FIX, 'atmosphere.yaml') });
  const g = await gateUnit(d, opts({ render: false }));
  assert.equal(g.checks.schema.status, 'fail');
  assert.match(g.checks.schema.summary, /\/parts\/1\/role must be equal to one of the allowed values/);
  assert.equal(g.checks.lint.status, 'fail');
  assert.equal(g.verdict, 'fail');
});

test('gate: without the compiler and the schema (this branch alone) both are skipped, the rest still runs', async () => {
  const d = await unitDir();
  const g = await gateUnit(d, opts({ render: false, engineDir: tmp() }));
  assert.equal(g.checks.schema.status, 'skipped'); assert.equal(g.checks.compile.status, 'skipped');
  assert.equal(g.checks.budget.status, 'pass'); assert.equal(g.checks.lint.status, 'pass');
  assert.ok(g.review.reasons.some((r) => r.startsWith('compile skipped: no lib/engine/compile.mjs')));
});

test('gate: code changed since the reviewed commit needs review until --reviewed; a first gate does too', async () => {
  const d = await unitDir();
  const run = fakeRun().run;
  const g = await gateUnit(d, opts({ run, git: gitAt('beef01', ['packages/visuals/lib/engine/forms/ring.mjs']) }));
  assert.equal(g.verdict, 'pass'); assert.equal(g.needsReview, true);
  assert.deepEqual(g.review.reasons, ['code changed since c0ffee: packages/visuals/lib/engine/forms/ring.mjs']);
  assert.deepEqual(g.git, { head: 'beef01', base: 'c0ffee' });   // the base stays: a second run still sees the change
  const again = await gateUnit(d, opts({ run, git: gitAt('beef01', ['packages/visuals/lib/engine/forms/ring.mjs']) }));
  assert.equal(again.needsReview, true);
  const r = await gateUnit(d, opts({ run, reviewed: true, git: gitAt('beef01', ['packages/visuals/lib/engine/forms/ring.mjs']) }));
  assert.equal(r.needsReview, false); assert.deepEqual(r.git, { head: 'beef01', base: 'beef01' });
  // nothing changed since the base: it moves to HEAD
  const n = await gateUnit(d, opts({ run, git: gitAt('cafe02', []) }));
  assert.equal(n.needsReview, false); assert.equal(n.git.base, 'cafe02');
  // no earlier gate.json
  const first = await gateUnit(await unitDir({ base: null }), opts({ run }));
  assert.equal(first.needsReview, true); assert.match(first.review.reasons[0], /no earlier gate records a reviewed commit/);
  assert.equal(first.git.base, null);
});

test('gate: --calibrate writes proxy = ceil(measured × 1.25) into scene.yaml, comments kept, and asks for a compile', async () => {
  const d = await unitDir();
  const src = readFileSync(join(d, 'scene.yaml'), 'utf8');
  writeFileSync(join(d, 'scene.yaml'), src.replace(', proxy: 5', ''));
  const { compileScene } = await import(pathToFileURL(join(COMPILER, 'compile.mjs')).href);
  writeFileSync(join(d, 'scene.lock.json'), JSON.stringify(compileScene(d).lock));
  const before = await gateUnit(d, opts({ run: fakeRun({ fps: { d3d12: 60, llvmpipe: 20 } }).run }));
  assert.equal(before.checks.probe.status, 'skipped');
  assert.match(before.checks.probe.summary, /weak skipped \(mean 50 ms; worst-frame needs the shots tool's per-frame timing; estimate 4 ms, not gated\): uncalibrated: run visuals gate clean-rings --calibrate/);
  assert.equal(before.checks.probe.details.legs.weak.measuredMs, 50);
  const g = await gateUnit(d, opts({ calibrate: true, run: fakeRun({ fps: { d3d12: 60, llvmpipe: 20 } }).run }));
  assert.deepEqual(g.calibrated, { proxyMs: 63, measuredMs: 50, renderer: 'fake llvmpipe' });
  const after = readFileSync(join(d, 'scene.yaml'), 'utf8');
  assert.match(after, /frameMs: \{ weak: 4, strong: 1, proxy: 63 \}/);
  assert.equal(after.split('\n').filter((l) => l.startsWith('#')).length, src.split('\n').filter((l) => l.startsWith('#')).length);
  assert.equal(after.replace(', proxy: 63', ''), src.replace(', proxy: 5', ''));
  assert.equal(g.checks.probe.status, 'pass');
  assert.equal(g.checks.compile.status, 'fail');   // the lock was made from the yaml before: visuals compile again
  assert.match(printGate(g), /calibrated: budget\.frameMs\.proxy 63 ms written to scene\.yaml/);
  await assert.rejects(gateUnit(d, opts({ calibrate: true, render: false })), /does not go with --no-render/);
});

test('gate: setProxy edits scene.yaml in place: flow or block, new or existing, comments and spacing kept', async () => {
  const y = await import('yaml');
  const { setProxy } = await import('../lib/engine/checks/gate.mjs');
  assert.equal(setProxy('p: [0, 1]\nbudget: { grains: 1, frameMs: { weak: 4 } }  # b\n', 63, y), 'p: [0, 1]\nbudget: { grains: 1, frameMs: { weak: 4, proxy: 63 } }  # b\n');
  assert.equal(setProxy('budget:\n  grains: 1\n  frameMs:\n    weak: 4   # est\nnext: 2\n', 63, y), 'budget:\n  grains: 1\n  frameMs:\n    weak: 4   # est\n    proxy: 63\nnext: 2\n');
  assert.equal(setProxy('budget: { frameMs: { proxy: 9 } }\n', 63, y), 'budget: { frameMs: { proxy: 63 } }\n');
  assert.equal(setProxy('budget:\n  grains: 1\n', 63, y), 'budget:\n  grains: 1\n  frameMs: { proxy: 63 }\n');
  assert.equal(setProxy('budget: { frameMs: {} }\n', 63, y), 'budget: { frameMs: { proxy: 63 } }\n');
  assert.throws(() => setProxy('budget: { frameMs: 4 }\n', 63, y), /not a mapping/);
});

test('gate: a builder.js in the three-line specUnit form is not code; any other is', async () => {
  assert.equal(isSpecBuilder("import scene from './scene.json'\nimport { specUnit } from '../lib/engine/stage.js'\nexport const { install, VERSION, layout } = specUnit(scene)\n"), true);
  assert.equal(isSpecBuilder('// the rings\nimport scene from "./scene.json";\nimport {specUnit} from "../lib/engine/stage.js";\n\nexport const { install, VERSION, layout } = specUnit(scene);\n'), true);
  assert.equal(isSpecBuilder("import scene from './scene.json'\nimport { specUnit } from '../lib/engine/stage.js'\nscene.parts.pop()\nexport const { install, VERSION, layout } = specUnit(scene)\n"), false);
  // what the gate asks git about: the unit's code and the engine's forms, looks and motions
  const d = await unitDir({ builder: "import { Group } from 'three'\nexport const install = () => {}\n" });
  const engine = tmp(); for (const s of ['forms', 'looks']) mkdirSync(join(engine, s));
  cpSync(join(COMPILER, 'compile.mjs'), join(engine, 'compile.mjs')); cpSync(join(COMPILER, 'scene.schema.json'), join(engine, 'scene.schema.json'));
  let asked = null;
  await gateUnit(d, opts({ render: false, engineDir: engine, git: { head: () => 'c0ffee', changedSince: (base, paths) => { asked = paths; return []; } } }));
  assert.deepEqual(asked, [join(d, 'builder.js'), join(engine, 'forms'), join(engine, 'looks')]);
  const spec = await unitDir();
  await gateUnit(spec, opts({ render: false, engineDir: engine, git: { head: () => 'c0ffee', changedSince: (base, paths) => { asked = paths; return []; } } }));
  assert.deepEqual(asked, [join(engine, 'forms'), join(engine, 'looks')]);
});

test('gate: canonical JSON ignores key order only', () => {
  assert.equal(canonical({ b: 1, a: { d: [2, 1], c: 0 } }), canonical({ a: { c: 0, d: [2, 1] }, b: 1 }));
  assert.notEqual(canonical({ a: [1, 2] }), canonical({ a: [2, 1] }));
});

test('gate verb: a unit without scene.yaml is a usage error; the usage is in --help', () => {
  const bin = join(ROOT, 'bin', 'visuals.mjs');
  const r = spawnSync(process.execPath, [bin, 'gate', 'lis-module', '--no-render'], { encoding: 'utf8' });
  assert.equal(r.status, 2); assert.match(r.stderr, /no spec unit 'lis-module'/);
  assert.equal(spawnSync(process.execPath, [bin, 'gate'], { encoding: 'utf8' }).status, 2);
  assert.match(spawnSync(process.execPath, [bin, '--help'], { encoding: 'utf8' }).stdout, /visuals gate ID \[--no-render\] \[--reviewed\]/);
  assert.ok(!existsSync(join(ROOT, 'lis-module', 'gate.json')));
});
