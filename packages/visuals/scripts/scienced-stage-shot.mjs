#!/usr/bin/env node
// Full-frame stills of a Scienced explainer folder through Scienced's own stage: its
// packages/explainer-scene/src/stage.ts, imported unchanged from a checkout of Scienced (default
// /tmp/scienced-main) and served by that checkout's Vite, with what the web viewer's scene-runtime adds
// (GLTFLoader + MeshoptDecoder, OrbitControls). The share-image card frames a step into a window under
// its title band; this gives the whole 16:10 frame, at the original's size, on either page colour.
//
//   flock /tmp/slidev-stage-shots.lock node scripts/scienced-stage-shot.mjs <folder> [--out DIR] [--theme light|dark]
//       [--size 1600x1000] [--steps a,b] [--scienced /tmp/scienced-main]
// → DIR (default <folder>/stage-<theme>/)<step>.png
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir, homedir } from 'node:os';
import { scratchDir } from '../lib/tmp.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const dir = resolve(args.find((a, i) => !a.startsWith('--') && !(args[i - 1] || '').startsWith('--')) || '');
const SC = resolve(opt('--scienced', '/tmp/scienced-main'));
const theme = opt('--theme', 'light');
const [W, H] = opt('--size', '1600x1000').split('x').map(Number);
const OUT = resolve(opt('--out', join(dir, `stage-${theme}`)));
const manifest = JSON.parse(readFileSync(join(dir, 'explainer.json'), 'utf8'));
const only = opt('--steps') ? opt('--steps').split(',') : null;
const steps = manifest.steps.filter((s) => !only || only.includes(s.id));
const BG = theme === 'dark' ? '#12110e' : '#faf7f0';

const root = scratchDir('scienced-stage-shot-');
writeFileSync(join(root, 'index.html'), `<!doctype html><html><body style="margin:0;background:${BG}">
<canvas id="c" style="width:${W}px;height:${H}px;display:block"></canvas><script type="module" src="./main.js"></script></body></html>`);
writeFileSync(join(root, 'main.js'), `
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createExplainerStage } from '${SC}/packages/explainer-scene/src/stage.ts';
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
const labels = { setLabels() {}, measure() { return { width: 0, height: 0 }; }, place() {} };
const manifest = await (await fetch('/__explainer/manifest.json')).json();
const stage = createExplainerStage({ renderer, labels, background: '${BG}', toggle: manifest.scene.toggle, reducedMotion: true, interactive: false,
  createControls(camera) { return new OrbitControls(camera, canvas); } });
stage.setSize(${W}, ${H});
const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/__explainer/scene.glb');
stage.setModel(gltf);
stage.setTimeScale(0);
window.shot = async (id) => {
  const step = manifest.steps.find((s) => s.id === id);
  stage.setStep({ ...step, labels: [] }, true);
  for (let i = 0; i < 6; i++) { await new Promise((r) => requestAnimationFrame(r)); stage.render(performance.now()); }
  return canvas.toDataURL('image/png');
};
window.ready = true;
`);
const { createServer } = await import(join(SC, 'node_modules', 'vite', 'dist', 'node', 'index.js'));
const server = await createServer({
  configFile: false, root, logLevel: 'error', cacheDir: join(tmpdir(), 'scienced-stage-shot-cache'),
  resolve: { alias: [{ find: /^three(\/.*)?$/, replacement: join(SC, 'node_modules', 'three') + '$1' }] },
  server: { host: '127.0.0.1', fs: { allow: [root, SC, dir] } },
  plugins: [{ name: 'explainer', configureServer(dev) {
    dev.middlewares.use((req, res, next) => {
      if (req.url === '/__explainer/manifest.json') { res.setHeader('content-type', 'application/json'); return res.end(readFileSync(join(dir, 'explainer.json'))); }
      if (req.url === '/__explainer/scene.glb') { res.setHeader('content-type', 'model/gltf-binary'); return res.end(readFileSync(join(dir, 'scene.glb'))); }
      next();
    });
  } }],
});
await server.listen();
const { chromium } = await import(join(SC, 'node_modules', 'playwright-core', 'index.mjs'));
const browser = await chromium.launch({
  executablePath: process.env.SHARE_CHROME || join(homedir(), '.cache/ms-playwright/chromium-1217/chrome-linux64/chrome'),
  args: (process.env.SHARE_CHROME_ARGS || '--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader').split(' '),
});
let code = 0;
try {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('pageerror', (e) => { console.error('page error:', e.message); code = 1; });
  page.on('console', (m) => { if (m.type() === 'error') console.error('[page]', m.text()); });
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForFunction(() => window.ready === true, undefined, { timeout: 180000 });
  mkdirSync(OUT, { recursive: true });
  for (const s of steps) {
    const url = await page.evaluate((id) => window.shot(id), s.id);
    writeFileSync(join(OUT, `${s.id}.png`), Buffer.from(url.split(',')[1], 'base64'));
  }
  console.log(`${steps.length} frames (${W}x${H}, ${theme}) → ${OUT}`);
} finally { await browser.close(); await server.close(); }
process.exit(code);
