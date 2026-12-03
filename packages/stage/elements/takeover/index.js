// takeover: a clip's last frame becomes grains in the world.
//
//   <StageTakeover src="figures/opener_last.jpg" :n="140000" />     on the slide after the clip
//
// The slide opens on the clip's last frame (a still, or the clip itself held at its end),
// so nothing changes when the clip goes. Under it the frame is already grains: every
// bright pixel is one, placed on its own pixel's line of sight from the camera as it
// stands on this slide, at a depth that varies smoothly across the picture. Seen from
// there the grains are the picture; the still fades into them, and once the camera moves
// (the slide's `space: path`) the picture has depth. Lifted from Innoday's
// setup/takeover.js (sampleFrame, placeAlongRays) and setup/WebTakeover.vue (Oct 2026);
// Innoday's cosmic-web placement, the procedural web round it and the funnel morph were
// that talk's own and stay there. The sampler and the grains' drawing are the engine's
// (stage/depth-grains.js: sampleFrame, makeDepthGrains, as <StageDepthGrains> uses them).
//
// The grains are drawn by the stage's renderer, in its scene: the element makes no WebGL
// context of its own (spec 6.2). It registers a builder, `takeover`, which is what the
// component builds: a talk that needs a variant registers its own `takeover` first (its
// setup/main.ts) and <StageTakeover> builds that one. The builder's contract:
//
//   buildTakeover({ sample, size?, gain?, near?, far?, relief?, jitter?, lift?, seed?, name? }, ctx)
//     → { group, grains, place(camera, rect, view), reveal(k), fade(k), stop(), dispose() }
//
//   group     the grains (three.js Points), hidden until placed
//   grains    what it draws (its cost for the grain budget): the sample's count
//   place     each grain on its pixel's ray from `camera`; rect is where the picture is on
//             the page, view the canvas the world is drawn in (client rects); shows it
//   reveal    0 … 1: each grain lights at its own moment as the still lets go
//   fade      1 … 0: the grains go (the slide left)
//   stop      clears what it shows: hidden, unrevealed, unfaded (the next arrival starts clean)
//   dispose   frees its geometry and material and leaves the scene
//
// Without a world its plate plays (the slide's recorded plate, made like any slide's:
// fallback.json); see README.md.
import { registerBuilder, hasBuilder } from '../../stage/builders.js';
import { sampleFrame, makeDepthGrains } from '../../stage/depth-grains.js';

export { sampleFrame };

// the defaults: 140 000 grains at tier 0 (fewer on a lower tier, each a little larger), a
// grain 0.5 units at the reference depth, the frame's light at 1.3, the depth 14–46 camera units
export const TAKEOVER = { grains: 140000, size: 0.5, gain: 1.3, near: 14, far: 46, zref: 27 };

// a clip (its last frame is the picture) or a still
export const isClip = (src) => /\.(mp4|webm|m4v|mov|mkv)(?:[?#].*)?$/i.test(String(src));

// ---- placing: along each pixel's ray from the live camera -------------------------------------
// `rect` is where the picture is on screen, `view` the canvas the world is drawn in (both
// client rects). Depth runs from `near` to `far` (camera units), set by a smooth noise over
// the picture so a filament stays one curve in space. `jitter` and `lift` (bright grains a
// little nearer) stay small: more of either and a filament seen from the side is a smear, not
// a strand. Returns the positions, `keep` (1: every grain is on the picture), `edge` (the
// picture's border feathered, so seen from the side it is not a block with straight edges),
// `size` (its depth over `zref`: every grain the same size on screen from where it was made)
// and `zref`.
export function placeAlongRays(s, camera, rect, view, { near = TAKEOVER.near, far = TAKEOVER.far, relief = 0.85, jitter = 0.03, lift = 0.05, seed = 2, zref = TAKEOVER.zref } = {}) {
  camera.updateMatrixWorld();
  const m = camera.matrixWorld.elements;
  const tanH = Math.tan((camera.fov * Math.PI) / 360), aspect = camera.aspect;
  const rnd = mulberry(seed);
  const pos = new Float32Array(s.n * 3), keep = new Float32Array(s.n).fill(1), flag = new Float32Array(s.n);
  const edge = new Float32Array(s.n), size = new Float32Array(s.n);
  const ar = rect.width / Math.max(1, rect.height);
  for (let k = 0; k < s.n; k++) {
    const u = s.uv[k * 2], w = s.uv[k * 2 + 1];
    const sx = rect.left + u * rect.width, sy = rect.top + w * rect.height;
    const nx = ((sx - view.left) / view.width) * 2 - 1;
    const ny = 1 - ((sy - view.top) / view.height) * 2;
    const d = clamp01(0.5 + relief * (fbm(u * 2.2, w * 2.2 / ar * 1.78) - 0.5) + jitter * (rnd() - 0.5) - lift * (s.lum?.[k] ?? 0));
    const z = near + (far - near) * d;
    // the camera's frame (x right, y up, looking down −z) into the world: matrixWorld × (x, y, −z, 1)
    const x = nx * tanH * aspect * z, y = ny * tanH * z;
    pos[k * 3] = m[0] * x + m[4] * y - m[8] * z + m[12];
    pos[k * 3 + 1] = m[1] * x + m[5] * y - m[9] * z + m[13];
    pos[k * 3 + 2] = m[2] * x + m[6] * y - m[10] * z + m[14];
    edge[k] = Math.min(1, Math.min(u * ar, (1 - u) * ar, w, 1 - w) / 0.05);
    size[k] = z / zref;
  }
  return { pos, keep, flag, edge, size, zref };
}

// ---- the builder ---------------------------------------------------------------------------------
export function buildTakeover(o = {}) {
  const s = o.sample;
  if (!s || !(s.n >= 0)) throw new TypeError('takeover: needs `sample` (sampleFrame of the clip\'s last frame)');
  const n = s.n;
  const blank = { pos: new Float32Array(n * 3), keep: new Float32Array(n).fill(1), flag: new Float32Array(n), edge: new Float32Array(n).fill(1) };
  // the engine's depth grains at a fixed scale (s0 1: a grain's place is its world position)
  const pts = makeDepthGrains(s, blank, { s0: 1, size: o.size ?? TAKEOVER.size, gain: o.gain ?? TAKEOVER.gain, name: o.name || 'takeover' });
  pts.visible = false;
  const geo = pts.geometry, u = pts.material.uniforms;
  const base = geo.getAttribute('aSize').array.slice();   // each grain's own size before its depth
  const placing = { near: o.near, far: o.far, relief: o.relief, jitter: o.jitter, lift: o.lift, seed: o.seed };
  for (const k of Object.keys(placing)) if (placing[k] == null) delete placing[k];
  return {
    group: pts,
    grains: n,
    place(camera, rect, view) {
      const p = placeAlongRays(s, camera, rect, view, placing);
      const set = (name, arr) => { const a = geo.getAttribute(name); a.array.set(arr); a.needsUpdate = true; };
      set('position', p.pos);
      set('aEdge', p.edge);
      const sz = geo.getAttribute('aSize');
      for (let k = 0; k < n; k++) sz.array[k] = base[k] * p.size[k];
      sz.needsUpdate = true;
      geo.computeBoundingSphere();
      u.uReveal.value = 0; u.uFade.value = 1;
      pts.visible = true;
      return p;
    },
    reveal(k) { u.uReveal.value = k; },
    fade(k) { u.uFade.value = k; },
    stop() { pts.visible = false; u.uReveal.value = 0; u.uFade.value = 1; },
    dispose() { pts.parent?.remove(pts); geo.dispose(); pts.material.dispose(); },
  };
}

// a talk that registered its own `takeover` first (an eject) keeps it
if (!hasBuilder('takeover')) registerBuilder('takeover', buildTakeover, { fields: ['sample'] });

// ---- the frame ---------------------------------------------------------------------------------
// A still is decoded as an image (over file:// the venue zip hands it to <img> as a blob,
// so the canvas can read it). A clip is loaded muted and held at its last frame; a clip
// from another origin without CORS, or from file://, cannot be read back (the canvas is
// tainted): sampleFrame then throws, and a talk passes the clip's last frame as a still.
export async function loadFrame(url, { timeout = 15000 } = {}) {
  if (!isClip(url)) {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return img;
  }
  const v = document.createElement('video');
  v.muted = true; v.playsInline = true; v.preload = 'auto';
  try { if (/^https?:/.test(url) && new URL(url).origin !== location.origin) v.crossOrigin = 'anonymous'; } catch { /* a relative URL */ }
  const once = (type) => new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`takeover: ${url}: no ${type} in ${timeout / 1000} s`)), timeout);
    v.addEventListener(type, () => { clearTimeout(t); resolve(); }, { once: true });
    v.addEventListener('error', () => { clearTimeout(t); reject(new Error(`takeover: ${url} cannot be loaded`)); }, { once: true });
  });
  const meta = once('loadedmetadata');
  v.src = url;
  await meta;
  const seeked = once('seeked');
  v.currentTime = Math.max(0, (Number.isFinite(v.duration) ? v.duration : 0) - 0.04);
  await seeked;
  return v;
}

// ---- small helpers ---------------------------------------------------------------------------------
const clamp01 = (x) => Math.min(1, Math.max(0, x));
function mulberry(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function hash2(x, y) { const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); }
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y) { return 0.55 * vnoise(x, y) + 0.3 * vnoise(x * 2.1 + 5.2, y * 2.1 + 1.3) + 0.15 * vnoise(x * 4.3 + 9.7, y * 4.3 + 3.1); }
