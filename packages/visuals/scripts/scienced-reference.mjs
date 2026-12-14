#!/usr/bin/env node
// The exporter's reference render (run it under the render lock: flock /tmp/slidev-stage-shots.lock node …): an exported Scienced folder drawn by three.js with the grains hook as
// docs/visuals/scienced-export.md specifies it (round point sprites sized in metres, capped at maxSize px on
// a frame 900 high, additive or normal, brightness = COLOR_0.a × alphaScale, the near fade, cover; no
// twinkle), from each step's cam_/look_ empties at its fov, on stageBackground, accumulated in linear light
// and tone-mapped once (the root's toneMapping/exposure), as Scienced's hook does. Not Scienced's stage (no
// fog, no environment): a check that the glb carries the talks' picture.
//
//   node scripts/scienced-reference.mjs <export-dir> <out-dir> [--gl d3d12] [--size 1600x900]
//
// Writes <out-dir>/<step>.png and reference.json (renderer).
import { createServer } from 'node:http';
import { readFileSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, extname, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const req = createRequire(join(ROOT, 'package.json'));
const [dir, out] = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && !(all[i - 1] || '').startsWith('--'));
const opt = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
if (!dir || !out) { console.error('usage: scienced-reference.mjs <export-dir> <out-dir> [--gl d3d12] [--size 1600x900]'); process.exit(2); }
const [W, H] = opt('--size', '1600x900').split('x').map(Number);
const threeDir = resolve(dirname(req.resolve('three')), '..');   // three's build/three.cjs → its package folder
const manifest = JSON.parse(readFileSync(join(dir, 'explainer.json'), 'utf8'));

const PAGE = `<!doctype html><html><body style="margin:0;overflow:hidden;background:#000">
<canvas id="c" width="${W}" height="${H}"></canvas>
<script type="importmap">{ "imports": { "three": "/three/build/three.module.js", "three/addons/": "/three/examples/jsm/" } }</script>
<script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
const FOV_DEFAULT = 45;
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(${W}, ${H}, false);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(FOV_DEFAULT, ${W} / ${H}, 0.01, 500);
const VERT = \`
attribute vec4 color;
uniform float uSize, uMaxSize, uAlphaScale, uNear0, uNear1, uCover, uFocal, uH, uTw;
varying vec3 vColor; varying float vAlpha;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float ps = uTw * uSize * uFocal / max(-mv.z, 1e-3);    // the grain's diameter on screen, px (twinkle held still: 1 - amplitude)
  gl_PointSize = clamp(ps, 1.0, max(uMaxSize * uH / 900.0, 1.0));
  vColor = color.rgb;
  vAlpha = uTw * color.a * uAlphaScale * smoothstep(uNear0, uNear1, -mv.z) * mix(1.0, min(1.0, ps * ps), uCover);
}\`;
const FRAG_ADD = \`varying vec3 vColor; varying float vAlpha;
void main() { float d = length(gl_PointCoord - 0.5); float a = (1.0 - smoothstep(0.04, 0.5, d)) * vAlpha; gl_FragColor = vec4(pow(vColor * a, vec3(2.2)), 1.0); }\`;
const FRAG_NORMAL = \`varying vec3 vColor; varying float vAlpha;
void main() { float d = length(gl_PointCoord - 0.5); float a = (1.0 - smoothstep(0.04, 0.5, d)) * vAlpha; gl_FragColor = vec4(vColor, min(1.0, a)); }\`;
window.run = async (steps) => {
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/scene.glb');
  scene.add(gltf.scene);
  let bg = null;
  gltf.scene.traverse((o) => { if (o.userData?.stageBackground) bg = o.userData.stageBackground; });
  scene.background = new THREE.Color(bg || '#faf7f0');
  const mats = [];
  gltf.scene.traverse((o) => {
    if (!o.isPoints) return;
    const g = o.userData.grains || o.parent?.userData?.grains;
    if (!g || g.sizeUnit !== 'm') return;
    const add = g.blend === 'additive';
    const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: add ? FRAG_ADD : FRAG_NORMAL, transparent: true, depthWrite: false, depthTest: true,
      blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uSize: { value: g.size }, uMaxSize: { value: g.maxSize ?? 10 }, uAlphaScale: { value: g.alphaScale ?? 1 }, uNear0: { value: g.near?.[0] ?? 0 }, uNear1: { value: g.near?.[1] ?? 0 }, uCover: { value: g.cover === false ? 0 : 1 }, uFocal: { value: 1 }, uH: { value: ${H} }, uTw: { value: 1 - (g.twinkle ?? 0) } } });
    o.material = m; mats.push(m); o.frustumCulled = true;
  });
  let tm = null, exposure = 1;
  gltf.scene.traverse((o) => { if (o.userData?.toneMapping) { tm = o.userData.toneMapping; exposure = o.userData.exposure ?? 1; } });
  const rt = new THREE.WebGLRenderTarget(${W}, ${H}, { type: THREE.HalfFloatType, samples: 4 });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = tm === 'aces' ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
  renderer.toneMappingExposure = exposure;
  const post = new THREE.Scene(), postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  post.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: rt.texture, toneMapped: true })));
  const shots = [];
  for (const s of steps) {
    const show = new Set(s.show), toggle = new Set(s.toggle);
    gltf.scene.traverse((o) => { if (toggle.has(o.name)) o.visible = show.has(o.name); });
    const p = gltf.scene.getObjectByName(s.position).getWorldPosition(new THREE.Vector3());
    const t = gltf.scene.getObjectByName(s.target).getWorldPosition(new THREE.Vector3());
    // a step's fov is vertical in Scienced's 16:10 frame; this frame is ${W}:${H}, the same width
    const h = Math.tan((s.fov ?? FOV_DEFAULT) * Math.PI / 360) * 1.6;
    camera.fov = Math.atan(h / (${W} / ${H})) * 360 / Math.PI; camera.position.copy(p); camera.lookAt(t); camera.updateProjectionMatrix();
    const focal = ${H} / (2 * Math.tan(camera.fov * Math.PI / 360));
    for (const m of mats) m.uniforms.uFocal.value = focal;
    // as Scienced's grains hook: additive grains accumulate in linear light in a HalfFloat target (4x MSAA);
    // tone mapping (the root's toneMapping/exposure, else none) and sRGB happen once, on a full-screen quad
    renderer.setRenderTarget(rt); renderer.render(scene, camera); renderer.setRenderTarget(null);
    renderer.render(post, postCam);
    shots.push(renderer.domElement.toDataURL('image/png'));
  }
  return { shots, renderer: renderer.getContext().getParameter(renderer.getContext().getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? 0x1F01) };
};
window.ready = true;
</script></body></html>`;

const MIME = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = createServer((r, res) => {
  const url = decodeURIComponent((r.url || '/').split('?')[0]);
  let file = null;
  if (url === '/') { res.setHeader('Content-Type', 'text/html'); return res.end(PAGE); }
  if (url === '/scene.glb') file = join(dir, 'scene.glb');
  else if (url.startsWith('/three/')) file = join(threeDir, url.slice(7));
  if (!file || !existsSync(file)) { res.statusCode = 404; return res.end(); }
  res.setHeader('Content-Type', MIME[extname(file)] || 'application/octet-stream');
  res.end(readFileSync(file));
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const { launch, loadPlaywright } = await import(join(ROOT, 'node_modules', 'slidev-addon-stage', 'bin', 'lib', 'chromium.mjs'));
// the stage tools' GPU settings from the talks' settings file, unless the environment sets them (as bin/visuals.mjs)
const SETTINGS = join(process.env.XDG_CONFIG_HOME || join(process.env.HOME || '', '.config'), 'outreach_talks', 'env');
if (existsSync(SETTINGS)) for (const line of readFileSync(SETTINGS, 'utf8').split('\n')) {
  const m = line.match(/^\s*(?:export\s+)?(SLIDEV_STAGE_[A-Z0-9_]+)=(['"]?)(.*)\2\s*$/);
  if (m && process.env[m[1]] == null) process.env[m[1]] = m[3];
}
const chromium = loadPlaywright('scienced-reference', [ROOT]).chromium;
const launched = await launch({ chromium, backend: opt('--gl', process.env.SLIDEV_STAGE_GL || 'auto'), tool: 'scienced-reference' });
let code = 0;
try {
  const page = await launched.browser.newPage({ viewport: { width: W, height: H } });
  page.on('pageerror', (e) => { console.error('page error:', e.message); code = 1; });
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.ready === true);
  const steps = manifest.steps.filter((s) => s.id !== 'credits').map((s) => ({ id: s.id, position: s.camera.position, target: s.camera.target, fov: s.camera.fov, show: s.show, toggle: manifest.scene.toggle }));
  const res = await page.evaluate((st) => window.run(st), steps);
  mkdirSync(out, { recursive: true });
  steps.forEach((s, k) => writeFileSync(join(out, `${s.id}.png`), Buffer.from(res.shots[k].split(',')[1], 'base64')));
  writeFileSync(join(out, 'reference.json'), JSON.stringify({ dir, renderer: res.renderer, backend: launched.backend, size: [W, H], steps: steps.map((s) => s.id) }, null, 2) + '\n');
  console.log(`${steps.length} frames → ${out} (${launched.backend}: ${res.renderer})`);
} finally { await launched.browser.close(); server.close(); }
process.exit(code);
