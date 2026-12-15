#!/usr/bin/env node
// The explainer stepped through as a reader steps through it, in Scienced's own runtime on the GPU: one
// page, each step entered from the one before (so the camera's ease and the show/hide swaps are in the
// clip), recorded as one MP4; or stills of single steps at a chosen moment of their clips.
// Run it under the render lock.
//
//   flock /tmp/slidev-stage-shots.lock node scienced/pet-zoom/journey.mjs <folder> --out DIR
//        [--mode clip|stills|bench] [--steps a,b] [--dwell 3.4] [--dwells id=8,id2=5] [--at id=12.5,id2=2]
//        [--theme light|dark] [--size 1600x1000] [--caption] [--name journey] [--gl d3d12]
//
// clip   → DIR/<name>.mp4: the steps in order, each held for its dwell (seconds, from the moment it is entered)
// stills → DIR/<step>.png: each step entered on its own, photographed `at` seconds in (default 1.8)
// bench  → DIR/bench-<gl>-<theme>-<size>.json: per step, the median and 95th-centile frame time in ms over
//          --frames frames (default 90) once the step has settled, vsync off, each frame waited for by
//          reading a pixel back. With --gl swiftshader this is the weak-device proxy.
import { readFileSync, mkdirSync, cpSync, rmSync, readdirSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { createRequire } from 'node:module';
import { tmpdir, homedir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
import { sciencedCheckout } from '../lib/scienced/checkout.mjs';
const SCI = sciencedCheckout().dir;   // the pinned Scienced (lib/scienced/checkout.mjs)
const WEB = join(SCI, 'apps/web');
const TOOLKIT = resolve(HERE, '../..');   // packages/ (library unit packages/visuals/pet-scanner)
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const pairs = (s) => Object.fromEntries((s || '').split(',').filter(Boolean).map((p) => { const [k, v] = p.split('='); return [k, Number(v)]; }));
const folder = resolve(args[0]);
const out = resolve(opt('--out', join(folder, 'journey')));
const mode = opt('--mode', 'clip'), theme = opt('--theme', 'light'), name = opt('--name', 'journey');
const dwell = Number(opt('--dwell', 3.4)), dwells = pairs(opt('--dwells')), at = pairs(opt('--at'));
const [W, H] = opt('--size', '1600x1000').split('x').map(Number);
mkdirSync(out, { recursive: true });

const page = join(WEB, 'scripts/pet-journey');
rmSync(page, { recursive: true, force: true }); cpSync(join(HERE, 'journey-page'), page, { recursive: true });
const source = JSON.parse(readFileSync(join(folder, 'explainer.json'), 'utf8'));
const ids = (opt('--steps', '') || '').split(',').filter(Boolean);
const steps = ids.length ? ids : source.steps.map((s) => s.id);
const MODEL = '/explainers/live.glb';
const manifest = { ...source, scene: { ...source.scene, model: MODEL } };
const model = readFileSync(join(folder, 'scene.glb'));
const { createServer } = await import(createRequire(join(WEB, 'package.json')).resolve('vite'));
const server = await createServer({
  configFile: false, root: page, cacheDir: join(tmpdir(), 'scienced-pet-journey'), logLevel: 'error',
  resolve: { alias: [{ find: /^~\//, replacement: `${join(WEB, 'src')}/` }] },
  server: { host: '127.0.0.1', fs: { allow: [SCI] } },
  plugins: [{ name: 'explainer-source', configureServer(dev) { dev.middlewares.use((req, res, next) => {
    if (req.url === '/__explainer/manifest.json') { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(manifest)); }
    else if (req.url === MODEL) { res.setHeader('content-type', 'model/gltf-binary'); res.end(model); }
    else next(); }); } }],
});
await server.listen();
const origin = server.resolvedUrls.local[0];
const { launch, loadPlaywright } = await import(join(TOOLKIT, 'stage/bin/lib/chromium.mjs'));
const SETTINGS = join(homedir(), '.config/outreach_talks/env');
try { for (const l of readFileSync(SETTINGS, 'utf8').split('\n')) { const m = l.match(/^\s*(?:export\s+)?(SLIDEV_STAGE_[A-Z0-9_]+)=(['"]?)(.*)\2\s*$/); if (m && process.env[m[1]] == null) process.env[m[1]] = m[3]; } } catch {}
const chromium = loadPlaywright('journey', [join(TOOLKIT, 'stage'), join(TOOLKIT, 'visuals')]).chromium;
const launched = await launch({ chromium, backend: opt('--gl', 'd3d12'), tool: 'journey', args: mode === 'bench' ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [] });
const ff = join(homedir(), 'micromamba/envs/outreach_talks/bin/ffmpeg');
const url = (step) => `${origin}?step=${encodeURIComponent(step)}&theme=${theme}${args.includes('--caption') ? '&caption=1' : ''}`;
const ready = async (p) => {
  await p.waitForFunction(() => window.journey?.ready || window.journey?.error, undefined, { timeout: 180000 });
  const err = await p.evaluate(() => window.journey.error); if (err) throw new Error(err);
};
try {
  if (mode === 'bench') {
    const { writeFileSync } = await import('node:fs');
    const report = { folder, renderer: launched.renderer, backend: launched.backend, size: [W, H], theme, frames: Number(opt('--frames', 90)), steps: {} };
    for (const step of steps) {
      const ctx = await launched.browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
      const p = await ctx.newPage();
      p.on('pageerror', (e) => console.error('page error:', e.message));
      await p.goto(url(step)); await ready(p);
      await p.waitForTimeout((at[step] ?? 2.5) * 1000);          // shaders compiled, the clips under way
      const t = (await p.evaluate((n) => window.journey.bench(n), report.frames)).sort((a, b) => a - b);
      report.steps[step] = { medianMs: +t[Math.floor(t.length / 2)].toFixed(1), p95Ms: +t[Math.floor(t.length * 0.95)].toFixed(1) };
      await ctx.close();
      console.log(`bench ${step}: ${report.steps[step].medianMs} ms (p95 ${report.steps[step].p95Ms})`);
    }
    writeFileSync(join(out, `bench-${launched.backend}-${theme}-${W}x${H}.json`), JSON.stringify(report, null, 2) + '\n');
  } else if (mode === 'stills') {
    for (const step of steps) {
      const ctx = await launched.browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
      const p = await ctx.newPage();
      p.on('pageerror', (e) => console.error('page error:', e.message));
      await p.goto(url(step)); await ready(p);
      await p.waitForTimeout((at[step] ?? 1.8) * 1000);
      await p.screenshot({ path: join(out, `${step}.png`) });
      await ctx.close();
      console.log(`still ${step} at ${at[step] ?? 1.8} s`);
    }
  } else {
    const vidDir = join(out, `.video-${name}`);
    const started = Date.now();
    const ctx = await launched.browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, recordVideo: { dir: vidDir, size: { width: W, height: H } } });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => console.error('page error:', e.message));
    await p.goto(url(steps[0])); await ready(p);
    // the first step again, so its clips start with the recording's first kept frame
    await p.evaluate((id) => window.journey.go(id, true), steps[0]);
    const lead = (Date.now() - started) / 1000;
    let total = 0;
    for (const [i, step] of steps.entries()) {
      if (i > 0) await p.evaluate((id) => window.journey.go(id, false), step);
      const d = dwells[step] ?? dwell; total += d;
      await p.waitForTimeout(d * 1000);
    }
    await ctx.close();
    const webm = readdirSync(vidDir).find((f) => f.endsWith('.webm'));
    spawnSync(ff, ['-hide_banner', '-loglevel', 'error', '-y', '-ss', lead.toFixed(2), '-i', join(vidDir, webm), '-t', total.toFixed(2), '-c:v', 'libx264', '-crf', '20', '-pix_fmt', 'yuv420p', '-an', join(out, `${name}.mp4`)], { stdio: 'inherit' });
    rmSync(vidDir, { recursive: true, force: true });
    console.log(`clip ${name}.mp4: ${steps.length} steps, ${total.toFixed(1)} s`);
  }
} finally { await launched.browser.close(); await server.close(); rmSync(page, { recursive: true, force: true }); }
console.log(`${launched.backend}: ${launched.renderer}`);
