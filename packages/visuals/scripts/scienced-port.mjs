#!/usr/bin/env node
// Port a scene core (a talk's framework-free 3D explainer, `kind: "core"` in its visual.json) to a
// Scienced explainer folder, and photograph the core itself at the same story moments.
//
//   flock /tmp/slidev-stage-shots.lock node scripts/scienced-port.mjs <id> [--out DIR] [--gl auto|d3d12|swiftshader]
//       [--render] [--scienced /tmp/scienced-main] [--steps a,b]
//
// → DIR (default <repo>/scienced/port/<id>/):
//     explainer.json   manifest format 1: a step per story moment (visual.json export.scienced.steps)
//     scene.glb        the static parts once; per step a group `s_<step>` and a backdrop `bg_<step>`
//                      (toggled by `show`), `cam_<step>` / `look_<step>` empties, clips where a recipe
//                      bakes motion; meshopt-compressed
//     port.json        what was captured: story times, counts, sizes, sha256, the core's provenance
//     original/<step>.png   the core's own frame at that moment (its renderer, 1600x900, 16:9)
//     renders/<step>.jpg    with --render: Scienced's share-image of that step (its real runtime)
//
// The core runs in Chromium with Math.random seeded and its clock advanced in ticks of 1/60 s through
// its capture hook, so the same core version gives the same story. The recipe (<id>/scienced-port.js)
// turns each moment into glTF-native parts: PBR or unlit materials, no shaders.
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname, resolve, extname } from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { ROOT, loadVisuals } from '../lib/manifest.mjs';
import { meshoptGlb, checkGlb } from '../lib/port/meshopt-glb.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const flag = (n) => args.includes(n);
const id = args.find((a, i) => !a.startsWith('--') && !(args[i - 1] || '').startsWith('--'));
if (!id) { console.error('usage: scienced-port.mjs <id> [--out DIR] [--gl auto|d3d12|swiftshader] [--render] [--steps a,b]'); process.exit(2); }
const v = loadVisuals(ROOT, { kind: 'core' }).find((x) => x.id === id);
if (!v) { console.error(`no core '${id}'`); process.exit(2); }
const port = v.export?.scienced;
if (!port) { console.error(`${id}: no export.scienced block`); process.exit(2); }
const REPO = resolve(ROOT, '..', '..');
const OUT = resolve(opt('--out', join(REPO, 'scienced', 'port', id)));
const only = opt('--steps') ? opt('--steps').split(',') : null;
const steps = port.steps.filter((s) => !only || only.includes(s.id));
const W = 1600, H = 900;

const req = createRequire(join(ROOT, 'package.json'));
const threeDir = resolve(dirname(req.resolve('three')), '..');
const MIME = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.json': 'application/json' };
const server = createServer((r, res) => {
  const url = decodeURIComponent((r.url || '/').split('?')[0]);
  let file = null;
  if (url === '/') file = join(ROOT, 'lib', 'port', 'harness.html');
  else if (url.startsWith('/port/')) file = join(ROOT, 'lib', 'port', url.slice(6));
  else if (url.startsWith('/three/')) file = join(threeDir, url.slice(7));
  else if (url.startsWith('/v/')) file = join(ROOT, url.slice(3));
  if (!file || !existsSync(file)) { res.statusCode = 404; return res.end(); }
  res.setHeader('Content-Type', MIME[extname(file)] || 'application/octet-stream');
  res.end(readFileSync(file));
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const origin = `http://127.0.0.1:${server.address().port}`;

const { launch, loadPlaywright } = await import(join(ROOT, 'node_modules', 'slidev-addon-stage', 'bin', 'lib', 'chromium.mjs'));
const chromium = loadPlaywright('scienced-port', [ROOT]).chromium;
const launched = await launch({ chromium, backend: opt('--gl', process.env.SLIDEV_STAGE_GL || 'swiftshader'), tool: 'scienced-port' });
let code = 0;
const sha = (b) => createHash('sha256').update(b).digest('hex');
try {
  const page = await launched.browser.newPage({ viewport: { width: W, height: H } });
  page.on('pageerror', (e) => { console.error('page error:', e.message); code = 1; });
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.error(`[page ${m.type()}]`, m.text()); });
  await page.goto(origin + '/');
  await page.waitForFunction(() => window.__harnessReady === true);
  await page.evaluate((o) => window.H.init(o), {
    id, module: `/v/${id}/${v.module}`, entry: v.entry, recipe: `/v/${id}/${port.recipe}`, seed: port.seed ?? 1, width: W, height: H,
  });
  mkdirSync(join(OUT, 'original'), { recursive: true });
  const captured = [];
  for (const s of [...steps].sort((a, b) => a.t - b.t)) {
    await page.evaluate((t) => window.H.goto(t), s.t);
    await page.evaluate(() => window.H.renderOriginal());
    await page.locator('#box').screenshot({ path: join(OUT, 'original', `${s.id}.png`) });
    const info = await page.evaluate((st) => window.H.captureStep(st), s);
    captured.push(info);
    console.log(`${s.id} @ ${info.t.toFixed(2)} s ${JSON.stringify(info.stats)}`);
  }
  const res = await page.evaluate(() => window.H.exportGlb());
  const raw = Buffer.from(res.glb, 'base64');
  const { glb, json, compressed } = await meshoptGlb(raw);
  const bad = checkGlb(json);
  if (bad.length) { console.error('glb problems:', bad.join('; ')); code = 1; }
  writeFileSync(join(OUT, 'scene.glb'), glb);

  // the manifest: steps in the order visual.json lists them
  const byId = new Map(captured.map((c) => [c.id, c]));
  const toggle = steps.flatMap((s) => byId.get(s.id).toggles);
  if (toggle.length > 32) { console.error(`${toggle.length} toggled nodes (Scienced allows 32)`); code = 1; }
  const manifest = {
    format: 1,
    title: port.title,
    summary: port.summary,
    scene: { model: './scene.glb', toggle },
    steps: steps.map((s) => {
      const c = byId.get(s.id);
      const step = { id: s.id, title: s.title, body: s.body, camera: c.camera, show: c.toggles };
      if (c.play.length) step.play = c.play;
      const labels = [...(s.labels || []), ...c.labels].slice(0, 8);
      if (labels.length) step.labels = labels;
      if (s.facts?.length) step.facts = s.facts;
      return step;
    }),
    sources: port.sources || [],
  };
  writeFileSync(join(OUT, 'explainer.json'), JSON.stringify(manifest, null, 2) + '\n');
  const report = {
    visual: `${v.id}@${v.version}`, provenance: v.provenance, harness: { seed: port.seed ?? 1, dt: '1/60 s', backend: launched.backend, frame: [W, H] },
    glb: { bytes: glb.length, sha256: sha(glb), raw_bytes: raw.length, meshopt_views: compressed, extensionsUsed: json.extensionsUsed, extensionsRequired: json.extensionsRequired || [] },
    steps: captured.map((c) => ({ id: c.id, t: +c.t.toFixed(3), camera: c.cameraVec, fov: c.camera.fov, show: c.toggles, play: c.play, stats: c.stats })),
  };
  writeFileSync(join(OUT, 'port.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(`scene.glb ${(glb.length / 1e6).toFixed(2)} MB (raw ${(raw.length / 1e6).toFixed(2)} MB), ${steps.length} steps, ${toggle.length} toggled → ${OUT}`);
} finally { await launched.browser.close(); server.close(); }

if (flag('--render') && !code) {
  const SC = opt('--scienced', '/tmp/scienced-main');
  const env = { ...process.env };
  env.SHARE_CHROME ||= join(process.env.HOME, '.cache/ms-playwright/chromium-1217/chrome-linux64/chrome');
  env.SHARE_CHROME_ARGS ||= '--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader';
  mkdirSync(join(OUT, 'renders'), { recursive: true });
  for (const s of steps) {
    try {
      const o = execFileSync('pnpm', ['-s', 'explainer:share-image', OUT, '--step', s.id, '--out', join(OUT, 'renders', `${s.id}.jpg`)], { cwd: SC, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
      console.log(o.trim().split('\n').pop());
    } catch (e) { console.error(`render ${s.id} failed:`, (e.stderr || e.message).toString().slice(-2000)); code = 1; }
  }
}
process.exit(code);
