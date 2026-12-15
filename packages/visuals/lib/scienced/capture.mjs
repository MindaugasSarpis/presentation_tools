#!/usr/bin/env node
// Stills, clips and frame times of an explainer folder (explainer.json + scene.glb) in Scienced's own runtime,
// on the GPU (the stage tools' launcher: d3d12 here), for comparisons. Run it under the render lock.
//   node scienced/tools/capture.mjs <folder> --steps a,b --out DIR [--mode still|clip|fps] [--size 1600x1000]
//        [--theme light|dark] [--seconds 6] [--gl d3d12]
// still → DIR/<step>.png; clip → DIR/<step>.mp4 (H.264); fps → DIR/fps.json (median and p95 frame ms, vsync off)
import { readFileSync, writeFileSync, mkdirSync, cpSync, rmSync, readdirSync, renameSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { createRequire } from 'node:module';
import { tmpdir, homedir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
import { sciencedCheckout } from './checkout.mjs';
const { dir: SCI, commit: SCI_COMMIT } = sciencedCheckout();   // the pinned Scienced, as the builds use
const WEB = join(SCI, 'apps/web');
const TOOLKIT = resolve(HERE, '../../..');   // packages/
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const folder = resolve(args[0]);
const steps = (opt('--steps', '') || '').split(',').filter(Boolean);
const out = resolve(opt('--out', join(folder, 'capture')));
const mode = opt('--mode', 'still'), theme = opt('--theme', 'light'), seconds = Number(opt('--seconds', 6));
const [W, H] = opt('--size', '1600x1000').split('x').map(Number);
mkdirSync(out, { recursive: true });

// the page lives in the checkout (Vite resolves Scienced's ~/ imports from there); copied fresh each run
const page = join(WEB, 'scripts/live-preview');
rmSync(page, { recursive: true, force: true }); cpSync(join(HERE, 'live-preview'), page, { recursive: true });
const source = JSON.parse(readFileSync(join(folder, 'explainer.json'), 'utf8'));
const MODEL = '/explainers/live.glb';
const manifest = { ...source, scene: { ...source.scene, model: MODEL } };
const model = readFileSync(join(folder, source.scene?.model?.replace(/^\.\//, '') || 'scene.glb'));
const { createServer } = await import(createRequire(join(WEB, 'package.json')).resolve('vite'));
const server = await createServer({
  configFile: false, root: page, cacheDir: join(tmpdir(), 'scienced-live-preview'), logLevel: 'error',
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
const chromium = loadPlaywright('capture', [join(TOOLKIT, 'stage'), join(TOOLKIT, 'visuals')]).chromium;
const launched = await launch({ chromium, backend: opt('--gl', 'd3d12'), tool: 'capture', args: mode === 'fps' ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [] });
const report = { folder, scienced: SCI_COMMIT, renderer: launched.renderer, backend: launched.backend, size: [W, H], theme, steps: {} };
try {
  for (const step of steps.length ? steps : [source.steps[0].id]) {
    const ctxOpts = { viewport: { width: W, height: H }, deviceScaleFactor: 1 };
    const vidDir = join(out, `.video-${step}`);
    if (mode === 'clip') ctxOpts.recordVideo = { dir: vidDir, size: { width: W, height: H } };
    const ctx = await launched.browser.newContext(ctxOpts);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => console.error('page error:', e.message));
    await p.goto(`${origin}?step=${encodeURIComponent(step)}&theme=${theme}`);
    await p.waitForFunction(() => window.live?.ready || window.live?.error, undefined, { timeout: 180000 });
    const err = await p.evaluate(() => window.live.error); if (err) throw new Error(err);
    await p.waitForTimeout(1800);   // the camera's 1.4 s ease, and the first loop of motions
    if (mode === 'still') await p.screenshot({ path: join(out, `${step}.png`) });
    if (mode === 'fps') {
      await p.evaluate(() => { window.live.frames.length = 0; });
      await p.waitForTimeout(seconds * 1000);
      const f = (await p.evaluate(() => window.live.frames.slice())).sort((a, b) => a - b);
      report.steps[step] = { frames: f.length, medianMs: +f[Math.floor(f.length / 2)].toFixed(2), p95Ms: +f[Math.floor(f.length * 0.95)].toFixed(2) };
    }
    if (mode === 'clip') await p.waitForTimeout(seconds * 1000);
    await ctx.close();
    if (mode === 'clip') {
      const webm = readdirSync(vidDir).find((f) => f.endsWith('.webm'));
      const ff = join(homedir(), 'micromamba/envs/outreach_talks/bin/ffmpeg');
      // drop the first 1.8 s (load and the camera's ease), keep `seconds`
      spawnSync(ff, ['-hide_banner', '-loglevel', 'error', '-y', '-ss', '1.8', '-i', join(vidDir, webm), '-t', String(seconds), '-c:v', 'libx264', '-crf', '22', '-pix_fmt', 'yuv420p', '-an', join(out, `${step}.mp4`)], { stdio: 'inherit' });
      rmSync(vidDir, { recursive: true, force: true });
    }
    console.log(`${mode} ${step} → ${out}`);
  }
} finally { await launched.browser.close(); await server.close(); }
writeFileSync(join(out, `${mode}.json`), JSON.stringify(report, null, 2) + '\n');
console.log(`${launched.backend}: ${launched.renderer}`);
