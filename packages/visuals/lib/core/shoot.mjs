// The scene cores' shots (`kind: "core"` units): each core mounted alone in a page at the frame's size,
// driven frame by frame to each preset on the page's clock (clock.mjs), and photographed. Node built-ins,
// the stage's Chromium launcher and Playwright.
//
//   shootCores(list, { gl, out, probe, seed, fps, width, height, log }) → { frames, harness, renderer, backend }
//     list    core manifests (loadVisuals(ROOT, { kind: 'core' }))
//     out     frames land as out/<id>/<preset>.png
//     gl      the stage tools' backend (d3d12 on this workstation; $SLIDEV_STAGE_GL)
//     probe   time the last `probe` frames before each preset, one by one, waiting for the GPU after each
//             (the budget's frameMs). It does not change what is drawn
//     capture 'screenshot' (the page's picture of the box, what the goldens are) or 'canvas' (the drawing
//             buffer itself, read in the task that drew it: the same pixels, without the page's compositing)
//
// A preset is { t, note }: t in seconds of the story, shot at frame round(t * fps) after restart() and
// setPaused(false). Cores whose loop starts with a frame of dt 0 are one frame behind that on their own
// clock; the frame number is what repeats.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync, rmSync } from 'node:fs';
import { join, dirname, resolve, extname, sep } from 'node:path';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { ROOT } from '../manifest.mjs';
import { installClock } from './clock.mjs';

export const FRAME = { width: 1600, height: 900 };
export const FPS = 60;
export const SEED = 1;
const MIME = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.json': 'application/json' };

export const frameOf = (t, fps = FPS) => Math.round(t * fps);

// The order a core's presets are shot in (by time; a tie keeps the manifest's order).
export function presetOrder(v) {
  return Object.entries(v.presets || {}).map(([id, p], i) => ({ id, ...p, i })).sort((a, b) => a.t - b.t || a.i - b.i);
}

// the stage's Chromium launcher: the package's own install, else the workspace's sibling package
export function chromiumLib() {
  const c = [join(ROOT, 'node_modules', 'slidev-addon-stage', 'bin', 'lib', 'chromium.mjs'), join(ROOT, '..', 'stage', 'bin', 'lib', 'chromium.mjs')];
  const f = c.find((p) => existsSync(p));
  if (!f) throw new Error(`no slidev-addon-stage beside slidev-addon-visuals (looked in ${c.join(', ')}): pnpm install`);
  return f;
}

function threeDir() {
  const req = createRequire(join(ROOT, 'package.json'));
  return resolve(dirname(req.resolve('three')), '..');
}

// a file server over two roots, nothing outside them
function serve(roots) {
  const server = createServer((req, res) => {
    const url = decodeURIComponent((req.url || '/').split('?')[0]);
    let file = null;
    for (const [prefix, dir] of roots) {
      if (!url.startsWith(prefix)) continue;
      const f = resolve(dir, '.' + url.slice(prefix.length - 1));
      if (f === dir || f.startsWith(dir + sep)) file = f;
      break;
    }
    if (!file || !existsSync(file) || !statSync(file).isFile()) { res.statusCode = 404; return res.end(); }
    res.setHeader('Content-Type', MIME[extname(file)] || 'application/octet-stream');
    res.setHeader('Cache-Control', 'no-store');
    res.end(readFileSync(file));
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok({ server, origin: `http://127.0.0.1:${server.address().port}` })));
}

const sha = (b) => createHash('sha256').update(b).digest('hex');

export async function shootCores(list, { gl, out, probe = 0, capture = 'screenshot', seed = SEED, fps = FPS, width = FRAME.width, height = FRAME.height, log = (s) => console.log(s) } = {}) {
  const three = threeDir();
  const threeVersion = JSON.parse(readFileSync(join(three, 'package.json'), 'utf8')).version;
  const { server, origin } = await serve([['/three/', three], ['/', ROOT]]);
  const { launch, loadPlaywright } = await import(chromiumLib());
  const chromium = loadPlaywright('visuals shot', [ROOT]).chromium;
  const launched = await launch({ chromium, backend: gl || process.env.SLIDEV_STAGE_GL || 'auto', tool: 'visuals shot' });
  const frames = [], harness = {};
  try {
    for (const v of list) {
      const ctx = await launched.browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      await page.addInitScript(installClock, { seed, fps });
      await page.goto(`${origin}/lib/core/page.html`);
      await page.waitForFunction(() => window.__coreReady === true);
      const mounted = await page.evaluate((o) => window.H.mount(o), { module: `/${v.id}/${v.module}`, entry: v.entry, width, height });
      mkdirSync(join(out, v.id), { recursive: true });
      for (const p of presetOrder(v)) {
        const n = frameOf(p.t, fps);
        const r = await page.evaluate(([k, m, g]) => window.H.run(k, m, g), [n, probe, capture === 'canvas']);
        if (r.lost) throw new Error(`${v.id}: the WebGL context was lost before ${p.id}`);
        const file = `${v.id}/${p.id}.png`;
        let png;
        if (capture === 'canvas') { png = Buffer.from(r.png.split(',')[1], 'base64'); writeFileSync(join(out, file), png); }
        else png = await page.locator('#box').screenshot({ path: join(out, file), animations: 'disabled', caret: 'hide' });
        const ms = r.ms.slice().sort((a, b) => a - b);
        const timing = ms.length ? { frames: ms.length, median: +ms[ms.length >> 1].toFixed(2), p95: +ms[Math.min(ms.length - 1, Math.floor(ms.length * 0.95))].toFixed(2), max: +ms[ms.length - 1].toFixed(2) } : null;
        frames.push({
          id: v.id, version: v.version, preset: p.id, file, kind: 'core', t: p.t, frame: r.frame, time: r.time,
          renderer: launched.renderer, backend: launched.backend, sha256: sha(png), calls: r.calls, ...(timing ? { ms: timing } : {}),
        });
        log(`  ${file}  t ${p.t} s, frame ${r.frame}${r.time != null ? ` (its clock ${r.time.toFixed(3)} s)` : ''}, ${r.calls.draws} draw calls${timing ? `, ${timing.median} ms a frame (p95 ${timing.p95})` : ''}`);
      }
      const st = await page.evaluate(() => window.H.stats());
      await page.evaluate(() => window.H.dispose());
      await ctx.close();
      if (errors.length) throw new Error(`${v.id}: page errors: ${errors.join(' | ')}`);
      harness[v.id] = {
        kind: 'core', version: v.version, module: v.module, moduleSha256: sha(readFileSync(join(v.dir, v.module))),
        entry: v.entry, seed, fps, frame: [width, height], canvas: mounted.canvas, three: threeVersion,
        maxCalls: st.max, page: 'lib/core/page.html', clock: 'lib/core/clock.mjs',
      };
    }
  } finally {
    await launched.browser.close().catch(() => {});
    server.close();
  }
  return { frames, harness, renderer: launched.renderer, backend: launched.backend };
}

// A core's story as a clip: the same page and clock as the shots, a picture every `60 / fps` frames of the
// story, encoded as H.264. The pictures are the drawing buffer itself (read in the task that drew it), so a
// clip's k-th picture (from 1) is the story's frame k · 60 / fps, whatever the machine's speed.
//   clipCores(list, { gl, out, seconds, fps, ffmpeg, crf, log }) → [{ id, file, seconds, frames, renderer }]
//     out      clips land as out/<id>.mp4
//     seconds  the clip's length (default: 4 s past the core's last preset)
//     fps      30 (a divisor of 60)
export async function clipCores(list, { gl, out, seconds, fps = 30, ffmpeg = 'ffmpeg', crf = 18, seed = SEED, width = FRAME.width, height = FRAME.height, log = (s) => console.log(s) } = {}) {
  if (!Number.isInteger(fps) || fps <= 0 || FPS % fps) throw new Error(`--fps ${fps}: a whole number that divides ${FPS}`);
  const three = threeDir();
  const { server, origin } = await serve([['/three/', three], ['/', ROOT]]);
  const { launch, loadPlaywright } = await import(chromiumLib());
  const chromium = loadPlaywright('visuals clip', [ROOT]).chromium;
  const launched = await launch({ chromium, backend: gl || process.env.SLIDEV_STAGE_GL || 'auto', tool: 'visuals clip' });
  const done = [];
  mkdirSync(out, { recursive: true });
  try {
    for (const v of list) {
      const len = seconds || Math.max(...Object.values(v.presets || {}).map((p) => p.t), 0) + 4;
      const n = Math.round(len * fps), step = FPS / fps, file = join(out, `${v.id}.mp4`);
      const ctx = await launched.browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      await page.addInitScript(installClock, { seed, fps: FPS });
      await page.goto(`${origin}/lib/core/page.html`);
      await page.waitForFunction(() => window.__coreReady === true);
      await page.evaluate((o) => window.H.mount(o), { module: `/${v.id}/${v.module}`, entry: v.entry, width, height });
      const enc = spawn(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png', '-i', '-',
        '-c:v', 'libx264', '-preset', 'slow', '-crf', String(crf), '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', file], { stdio: ['pipe', 'inherit', 'inherit'] });
      // how the encoder ended, whichever way: it could not start, it closed, or its pipe broke under a write
      let failed = null;
      const ended = new Promise((ok) => {
        enc.on('error', (e) => { failed ??= e.code === 'ENOENT' ? `no ffmpeg (${ffmpeg})` : `ffmpeg: ${e.message}`; ok(); });
        enc.on('close', (code) => { if (code) failed ??= `ffmpeg exited ${code}`; ok(); });
      });
      enc.stdin.on('error', (e) => { failed ??= `ffmpeg closed its input (${e.code || e.message})`; });
      try {
        for (let k = 1; k <= n && !failed; k++) {
          const r = await page.evaluate(([f]) => window.H.run(f, 0, true), [k * step]);
          if (r.lost) throw new Error(`the WebGL context was lost at frame ${k * step}`);
          if (errors.length) throw new Error(`page errors: ${errors.join(' | ')}`);
          if (!enc.stdin.write(Buffer.from(r.png.split(',')[1], 'base64')) && !failed) await Promise.race([once(enc.stdin, 'drain'), ended]);
        }
        enc.stdin.end();
        await ended;
        if (failed) throw new Error(failed);
      } catch (e) {
        // no half-written clip is left behind under the name of a whole one
        enc.stdin.destroy(); enc.kill(); await ended;
        rmSync(file, { force: true });
        throw new Error(`${v.id}: ${failed || e.message}`);
      } finally {
        await page.evaluate(() => window.H.dispose()).catch(() => {});
        await ctx.close().catch(() => {});
      }
      done.push({ id: v.id, version: v.version, file, seconds: len, frames: n, fps, renderer: launched.renderer, backend: launched.backend });
      log(`  ${file}  ${len} s, ${n} frames at ${fps} a second`);
    }
  } finally {
    await launched.browser.close().catch(() => {});
    server.close();
  }
  return done;
}
