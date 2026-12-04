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
// that talk's own and stay there. The sampler is the engine's (stage/depth-grains.js:
// sampleFrame, as <StageDepthGrains> uses it); the grains' drawing is the element's own.
//
// The hand-over is the still (rc.3): the frame is sampled one grain a pixel ('even' layout),
// each grain its pixel's colour, three spacings wide, and drawn in the stage's overlay
// (stage/overlay.js: after the post chain, no bloom, tone mapping or vignette), where each
// pixel is the weighted mean of the grains over it. From where they were made the grains add
// up to the picture (SSIM 0.97 against the still on MasterTalk's cosmic web, 1920×1080:
// scripts/takeover-fidelity.mjs); once the camera moves they part, and each adds its own light.
// As it leaves the pose they were made from, the picture's border feathers and the grains
// take the deck's twinkle; back at the pose, it is the picture again. That is `look: 'overlay'`,
// the default.
//
// `look: 'world'` (rc.5) is rc.2's path, the look the owner chose for MasterTalk's Act 1 (4 Dec
// 2026): the frame sampled where it is bright (rc.2's 'density' sampler and numbers), the grains
// drawn in the stage's scene, under its bloom, tone mapping and vignette, each grain adding its
// light: a bright 3D cloud as the camera turns. It is not the still, so the still's dissolve onto
// it shows; `size` and `gain` mean what they meant on rc.2 (a grain's size at the reference depth,
// in world units; the light the grains add).
//
// `look: 'seamless'` (rc.6): invisible at the pose, the bright cloud as the camera moves. The 'overlay' grains and,
// when the slide has a path, the 'world' grains, both placed from the same frame and camera; at the pose only the
// first are drawn (the still), and as the camera leaves it they cross-fade into the second (buildSeamless below).
//
// The grains are drawn by the stage's renderer: the element makes no WebGL context of its own
// (spec 6.2). It registers a builder, `takeover`, which is what the component builds: a talk
// that needs a variant registers its own `takeover` first (its setup/main.ts) and
// <StageTakeover> builds that one. The builder's contract:
//
//   buildTakeover({ sample, look?, size?, gain?, turned?, near?, far?, relief?, jitter?, lift?, seed?, name?, world? }, ctx)
//     → { group, grains, layer, parts?, shows?(), place(camera, rect, view), reveal(k), fade(k), stop(), dispose() }
//
//   group     the grains (three.js Points), hidden until placed
//   grains    what it draws (its cost for the grain budget): the sample's count
//   layer     'overlay': the component adds the group to the stage's overlay; 'scene' (the
//             'world' look), or none (a talk's builder from rc.2): the stage's scene
//   place     each grain on its pixel's ray from `camera`; rect is where the picture is on
//             the page, view the canvas the world is drawn in (client rects); shows it
//   reveal    0 … 1: each grain lights at its own moment as the still lets go
//   fade      1 … 0: the grains go (the slide left)
//   stop      clears what it shows: hidden, unrevealed, unfaded (the next arrival starts clean)
//   dispose   frees its geometry and material and leaves the scene
//   parts     ('seamless') more groups, each { group, layer }: the component adds each to its layer
//   shows     ('seamless') whether anything is drawn (its group may be dropped while its parts show)
//
// Without a world its plate plays (the slide's recorded plate, made like any slide's:
// fallback.json); see README.md.
import { Points, BufferGeometry, BufferAttribute, ShaderMaterial, CustomBlending, OneFactor, AddEquation } from 'three';
import { registerBuilder, hasBuilder } from '../../stage/builders.js';
import { sampleFrame, makeDepthGrains } from '../../stage/depth-grains.js';
import { twinkleUniform } from '../../stage/twinkle.js';
import { worldTime } from '../../stage/steps.js';
import { overlayDirect, overlayFloor, overlayVignette } from '../../stage/overlay.js';
import { LOOKS, lookOf as lookOfPlain } from './looks.js';

export { sampleFrame };

// the defaults: 140 000 grains at tier 0 (fewer on a lower tier: the grid is coarser and each
// grain larger), sampled 'even' (one a pixel of a grid of about n cells, `jitter` 0.6 of a cell
// off its centre), each its pixel's colour (sat 1, norm 0) at the still's light (gain 1), a
// grain 3 spacings wide on screen from where it was made; the depth 14–46 camera units.
// `gamma` and a `floor` are the 'density' layout's (grains where the frame is bright, as
// <StageDepthGrains>): a talk can choose it, at the cost of the hand-over (noise: SSIM ~0.5).
// Chosen on MasterTalk's cosmic web (3 Dec 2026), simulated and measured in the browser:
// jitter 0.6 and size 3 keep every pixel covered (weight ≥ 1) with the grains still irregular
// when the camera turns; larger is blurrier, smaller leaves gaps (SSIM 0.97 → 0.95 at size 2.5).
// `turned` (rc.4) is how the grains look once the camera has left that pose: 'sheet' (rc.3) every
// grain as at the pose, a dense sheet of the picture's light; 'cloud' the dimmer grains go and the
// world's vignette comes onto them as the camera turns (a brightness-weighted cloud, as rc.2's).
export const TAKEOVER = { grains: 140000, size: 3, gain: 1, near: 14, far: 46, zref: 27, layout: 'even', jitter: 0.6, gamma: 1.7, floor: 0, sat: 1, norm: 0, turned: 'sheet', look: 'overlay' };
export const TURNED = ['sheet', 'cloud'];
// 'overlay' (rc.3/rc.4: the grains are the still, after the post chain), 'world' (rc.2's: a cloud in the world) or
// 'seamless' (rc.6: 'overlay' at the pose, cross-faded into 'world' as the camera leaves it); looks.js, plain for the deck check
export { LOOKS };
// the 'world' look's numbers, rc.2's: a grain 0.5 units at the reference depth, the frame's light at 1.3; the
// sampler's (samplePixels' own defaults, as rc.2 called it): grains ~ (luminance − 0.035)^1.7 on a 960-wide frame,
// each a little more saturated than its pixel (1.35) and carrying 0.55 of its full hue
export const TAKEOVER_WORLD = { size: 0.5, gain: 1.3, w: 960, gamma: 1.7, floor: 0.035, sat: 1.35, norm: 0.55 };
// the share of `n` at tiers 0–3 (a rebuilt world comes back a tier lower)
export const SHARE = [1, 0.7, 0.4, 0.25];
export const lookOf = (look) => lookOfPlain(look, TAKEOVER.look);

// 'seamless': how far the cross-fade from the overlay grains to the world grains is, from how far the camera has
// left the pose they were made from (uDepart, 0 … 1: full at 3° or 1.6 units): a smoothstep, so the light
// changes with no kink as the camera starts and stops leaving (crossShares: what each set draws and its light at c).
export const crossOf = (d) => { const x = clamp01(d); return x * x * (3 - 2 * x); };

// What <StageTakeover> samples and builds, from its props, at a tier, for the picture's rect on the page:
// → { look, sample (sampleFrame's options), build (the builder's, but the sample and the name), world? }. A prop
// left unset takes its look's number. 'world' is rc.2's: 960 wide at the picture's shape, sized 1/√share larger on
// a lower tier; 'overlay' rc.4's: an 'even' grid of about n cells (a 'density' one 960 wide). 'seamless' is
// 'overlay' on its own numbers (size, gain: the still's) and, when the slide has a `path` (the camera leaves the
// pose), `world`: the 'world' look's { sample, build } on the slide's size, gain and sampler numbers (rc.2's units);
// without a path, world is null and the slide keeps the overlay only.
export function takeoverPlan(p = {}, { tier = 0, rect, path = null } = {}) {
  const look = lookOf(p.look);
  if (look === 'seamless') {
    const own = { ...p, look: 'overlay', size: undefined, gain: undefined, gamma: undefined, floor: undefined, sat: undefined, norm: undefined };
    const ov = takeoverPlan(own, { tier, rect });
    const wd = path ? takeoverPlan({ ...p, look: 'world' }, { tier, rect }) : null;
    return { look, sample: ov.sample, build: { ...ov.build, look }, world: wd && { sample: wd.sample, build: wd.build } };
  }
  const k = SHARE[Math.min(SHARE.length - 1, Math.max(0, tier))];
  const n = Math.round((p.n ?? TAKEOVER.grains) * k);
  const width = rect?.width || 1, height = rect?.height || 1;
  const depth = {};
  for (const key of ['near', 'far', 'relief']) if (p[key] != null) depth[key] = p[key];
  if (look === 'world') {
    const D = TAKEOVER_WORLD, w = D.w, h = Math.max(1, Math.round(w * height / Math.max(1, width)));
    return {
      look,
      sample: { n, w, h, layout: 'density', gamma: p.gamma ?? D.gamma, floor: p.floor ?? D.floor, sat: p.sat ?? D.sat, norm: p.norm ?? D.norm },
      build: { look, size: (p.size ?? D.size) / Math.sqrt(k), gain: p.gain ?? D.gain, ...depth },
    };
  }
  const layout = p.layout ?? TAKEOVER.layout, ar = width / Math.max(1, height);
  const w = layout === 'even' ? Math.max(1, Math.round(Math.sqrt(n * ar))) : 960;
  const h = Math.max(1, Math.round(w / ar));
  return {
    look,
    sample: { n, w, h, layout, jitter: p.jitter ?? TAKEOVER.jitter, gamma: p.gamma ?? TAKEOVER.gamma, floor: p.floor ?? TAKEOVER.floor, sat: p.sat ?? TAKEOVER.sat, norm: p.norm ?? TAKEOVER.norm },
    build: { look, size: p.size ?? TAKEOVER.size, gain: p.gain ?? TAKEOVER.gain, turned: p.turned ?? TAKEOVER.turned, ...depth },
  };
}

// What on the slide keeps the grains from being the still (the component warns once a slide): the
// stage's scrim (`space.dim`; a content slide's default is 0.6) lies over the world and under the
// slide, so it darkens the grains and not the still; the idle sway (default 2.5°) moves the camera
// off the pose they were made from. A path drives the camera itself, so sway is not asked for then.
// `eff`: the values the stage uses, where the component knows them (the scrim: the slide's, the layout's,
// the deck's, stage/scrim.js; the sway: the slide's, its station's or named pose's look, space.js swayOf);
// else the slide's own. (The 'overlay' look's: the 'world' look is not the still, the component asks only for 'overlay'.)
export function slideWarnings(sp = {}, eff = {}) {
  const out = [];
  const dim = eff.dim ?? sp?.dim, sway = eff.sway ?? sp?.sway;
  if (dim == null || Number(dim) !== 0) out.push(`the slide's scrim (space.dim ${dim ?? 'unset: the layout\'s'}) darkens the grains and not the still: give the slide dim: 0`);
  if (!sp?.path && (sway == null || Number(sway) !== 0)) out.push(`the idle sway (space.sway ${sway ?? 'unset: 2.5°'}) moves the camera off the pose the grains are made from: give the slide sway: 0`);
  return out;
}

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

// ---- drawing ------------------------------------------------------------------------------------
// Each grain a soft disc, aSize / depth CSS px across (so as wide on screen as size × spacing
// from where it was made), writing its light × weight and its weight (stage/overlay.js divides).
// Under 1.5 px a disc keeps 1.5 px and its weight shrinks with its area. uDepart: 0 at the
// pose the grains were made from, 1 once the camera has left it (1.6 units or 3°); the
// border's feather and the twinkle come in with it, and a near-black grain goes (seen from
// the side it would darken the bright grains it lands on: black specks), so at the pose it
// is the still. uMix: the share of its light it gives (1; less while 'seamless' cross-fades it into the world
// grains); uKeep the share of its grains drawn (1; less while 'seamless' cross-fades, aRank a random order so
// the share left is spread evenly over the picture: the composite's weighted mean keeps the picture as it thins).
// uCloud (turned: 'cloud'): as the camera turns, a grain's light goes with its
// brightness (the threshold under which it is dark rises from 0.06 to 0.45 of its brightest
// channel), so off the pose the brighter structure stands as a cloud, and overlay.js puts the
// world's vignette on it, as much as uDepart: continuous, no step.
const VERT = /* glsl */ `
attribute vec3 aColor;
attribute float aSize, aSeed, aEdge, aPeak, aRank;
uniform float uTime, uReveal, uGain, uFade, uTwinkle, uDepart, uPx, uCloud, uMix, uKeep;
varying vec3 vLight; varying float vW, vQ;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float ps = aSize * uPx / max(-mv.z, 1e-3);
  float k = 1.0;
  if (ps < 1.5) { k = ps * ps / 2.25; ps = 1.5; }
  gl_PointSize = min(ps, 128.0);
  // thinned ('seamless', as the world grains come in): a grain past the share kept is not drawn at all (outside the clip)
  if (aRank >= uKeep) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vLight = vec3(0.0); vW = 0.0; vQ = 0.0; return; }
  float r = clamp(uReveal * 1.35 - aSeed * 0.35, 0.0, 1.0);
  float tw = 1.0 + 0.15 * uTwinkle * uDepart * sin(uTime * (0.8 + aSeed * 1.9) + aSeed * 40.0);
  vLight = aColor * uGain * r * tw * mix(1.0, aEdge, uDepart) * uFade * uMix;
  vW = k * smoothstep(0.05, 0.4, -mv.z);
  vQ = mix(1.0, smoothstep(0.01, 0.06, aPeak), uDepart);
  // 'cloud': a grain's light by its brightness, as much as the camera has turned (its weight stays, so a
  // pixel of dim grains goes dark with them instead of keeping their mean)
  float c = uCloud * uDepart;
  vLight *= mix(1.0, smoothstep(0.06, 0.45, aPeak), c);
}`;
const FRAG = /* glsl */ `
uniform float uDirect, uDen0, uKeep;
varying vec3 vLight; varying float vW, vQ;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float w = (1.0 - smoothstep(0.05, 0.5, d)) * vW;
  if (w <= 0.0) discard;
  // straight onto the screen (post off) the light is a sum over the expected weight: a share uKeep of the grains
  // drawn ('seamless' thinning) sums to that share of it, so it is divided out (the composite's mean needs no help)
  gl_FragColor = uDirect > 0.5 ? vec4(vLight * w / (uDen0 * max(uKeep, 1e-3)), 1.0) : vec4(vLight * w, w) * vQ;
}`;
// the disc's weight over its square (∫ 1 − smoothstep(0.05, 0.5, d)), for the expected weight a
// pixel gets from the pose (size² × this × the sizes' spread): what post-off divides by
const DISC = (() => { let a = 0; const N = 200; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const d = Math.hypot((i + 0.5) / N - 0.5, (j + 0.5) / N - 0.5); const t = Math.min(1, Math.max(0, (d - 0.05) / 0.45)); a += 1 - t * t * (3 - 2 * t); } return a / (N * N); })();

// ---- the builder ---------------------------------------------------------------------------------
export function buildTakeover(o = {}) {
  const s = o.sample;
  if (!s || !(s.n >= 0)) throw new TypeError('takeover: needs `sample` (sampleFrame of the clip\'s last frame)');
  const look = lookOf(o.look);
  if (look === 'world') return buildWorld(o);
  if (look === 'seamless') return buildSeamless(o);
  return buildOverlay(o);
}

// ---- look 'overlay': the grains are the still (rc.3/rc.4) -------------------------------------------------
function buildOverlay(o) {
  const s = o.sample;
  const n = s.n, size = o.size ?? TAKEOVER.size, gain = o.gain ?? TAKEOVER.gain, turned = o.turned ?? TAKEOVER.turned;
  if (!TURNED.includes(turned)) throw new TypeError(`takeover: turned is ${TURNED.map((t) => `'${t}'`).join(' or ')}, not '${turned}'`);
  // rc.2's gain (MasterTalk: 0.42) on rc.3's layout: the grains hand over far darker than the still
  if (s.grid && gain < 0.8) console.warn(`takeover: gain ${gain} with the 'even' layout: 1 is the still's light (rc.2's tuning carried over? drop size and gain)`);
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3));
  geo.setAttribute('aColor', new BufferAttribute(s.col, 3));
  geo.setAttribute('aEdge', new BufferAttribute(new Float32Array(n).fill(1), 1));
  // a grain's brightest channel (a deep blue is dark in luminance and still a colour)
  const peak = new Float32Array(n);
  for (let k = 0; k < n; k++) peak[k] = Math.max(s.col[k * 3], s.col[k * 3 + 1], s.col[k * 3 + 2]);
  geo.setAttribute('aPeak', new BufferAttribute(peak, 1));
  const sz = new Float32Array(n), sd = new Float32Array(n), spread = new Float32Array(n);
  const rnd = mulberry(7);
  let sq = 0;
  for (let k = 0; k < n; k++) { sd[k] = rnd(); spread[k] = 0.8 + 0.4 * rnd(); sq += spread[k] * spread[k]; }
  geo.setAttribute('aSize', new BufferAttribute(sz, 1));
  geo.setAttribute('aSeed', new BufferAttribute(sd, 1));
  geo.setAttribute('aRank', new BufferAttribute(rankOrder(n, 11), 1));
  const u = {
    uTime: { value: 0 }, uTwinkle: twinkleUniform, uReveal: { value: 0 }, uGain: { value: gain },
    uFade: { value: 1 }, uDepart: { value: 0 }, uPx: { value: 1 }, uDirect: overlayDirect, uCloud: { value: turned === 'cloud' ? 1 : 0 }, uMix: { value: 1 }, uKeep: { value: 1 },
    uDen0: { value: Math.max(1e-3, size * size * DISC * (n ? sq / n : 1)) },
  };
  const mat = new ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, uniforms: u,
    transparent: true, depthWrite: false, depthTest: false,
    blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneFactor,
  });
  const pts = new Points(geo, mat);
  pts.frustumCulled = false;
  pts.name = o.name || 'takeover';
  pts.visible = false;
  const placing = { near: o.near, far: o.far, relief: o.relief, jitter: o.jitter, lift: o.lift, seed: o.seed };
  for (const k of Object.keys(placing)) if (placing[k] == null) delete placing[k];
  // where the grains were made from: the camera's place and its forward
  const from = { pos: [0, 0, 0], fwd: [0, 0, -1], zref: TAKEOVER.zref };
  const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
  const seen = { h: -1, css: 1 };
  // how far the camera has left that pose: 0 there, 1 once it has moved 0.06 of the reference depth (1.6 units) or turned 3°
  const departure = (cam) => departOf(cam, from);
  pts.onBeforeRender = (r, _s, cam) => {
    u.uTime.value = worldTime() || (performance.now() - t0) / 1000;
    // page px → buffer px: the target drawn into (the overlay's) over the canvas as it stands on the
    // page (its client rect: a deck scales its slides, and the stage, with a transform)
    const t = r.getRenderTarget(), el = r.domElement;
    const hpx = t ? t.height : el.height;
    if (el.height !== seen.h) { seen.h = el.height; seen.css = el.getBoundingClientRect?.().height || el.clientHeight || el.height; }
    u.uPx.value = hpx / Math.max(1, seen.css);
    u.uDepart.value = departure(cam);
    // seen from elsewhere, a pixel half covered is a grain's edge, not a gap to darken (overlay.js)
    overlayFloor.value = 1 - 0.65 * u.uDepart.value;
    overlayVignette.value = turned === 'cloud' ? u.uDepart.value : 0;
  };
  return {
    group: pts,
    grains: n,
    layer: 'overlay',
    place(camera, rect, view) {
      const p = placeAlongRays(s, camera, rect, view, placing);
      const set = (name, arr) => { const a = geo.getAttribute(name); a.array.set(arr); a.needsUpdate = true; };
      set('position', p.pos);
      set('aEdge', p.edge);
      // the grains' spacing on the page: the picture's width over the grid's columns (a
      // 'density' sample has no grid: the mean spacing of its grains)
      const spacing = s.grid && s.w ? rect.width / s.w : Math.sqrt((rect.width * rect.height) / Math.max(1, n));
      const a = geo.getAttribute('aSize');
      for (let k = 0; k < n; k++) a.array[k] = size * spacing * spread[k] * p.size[k] * p.zref;
      a.needsUpdate = true;
      geo.computeBoundingSphere();
      Object.assign(from, poseOf(camera, p.zref));
      u.uReveal.value = 0; u.uFade.value = 1; u.uDepart.value = 0;
      seen.h = -1;   // the page's size read again
      pts.visible = true;
      return p;
    },
    reveal(k) { u.uReveal.value = k; },
    fade(k) { u.uFade.value = k; },
    stop() { pts.visible = false; u.uReveal.value = 0; u.uFade.value = 1; u.uMix.value = 1; u.uKeep.value = 1; overlayFloor.value = 1; overlayVignette.value = 0; },
    dispose() { pts.parent?.remove(pts); geo.dispose(); mat.dispose(); overlayFloor.value = 1; overlayVignette.value = 0; },
    departure,
    mix(k, keep = 1) { u.uMix.value = k; u.uKeep.value = keep; },
  };
}

// ---- look 'seamless' (rc.6): invisible at the pose, the bright cloud as the camera moves ------------------------
// The 'overlay' grains (the still, at the pose) and, given `world` ({ sample, size, gain, … }: the 'world' look's,
// rc.2's), the 'world' grains, placed from the same frame and the same camera, so from the pose both stand on the
// same rays. At the pose only the overlay set is drawn (the world set waits, not drawn). As the camera leaves the
// pose (uDepart 0 → 1), c = crossOf(uDepart):
//   - the world grains come in each at its own moment, in a random order (aRank): grain k lights over a window of
//     CROSS.ramp of the cross-fade, from c(1 + ramp) = rank to rank + ramp, so none pops; a grain not yet started is
//     not drawn. The share of the world's light that is in is worldLight(c(1 + ramp));
//   - the overlay's light is the rest, 1 − that share (its uMix), so the two always make one look's worth of light;
//   - the budget: the two sets together never draw more grains than the larger alone (`grains`, what the slide's
//     budget and slidev-stage-check count): the overlay set thins (its uKeep, a random order too) as the world set's
//     drawn grains come in. The overlay's composite is the weighted mean of its grains, so thinned it keeps the
//     picture; its light is going anyway.
// The world set is in the scene from its placing on (its grains not yet started are clipped: at the pose, all of them),
// and the scene is drawn before the overlay, so each frame the world set reads the camera first and both take the
// same c, also on the frame an abrupt move (a path's snap, setPose immediate, a scrub) takes the camera far out at once. Once c is 1, or the overlay has no grain left, the overlay set is dropped (not drawn, the overlay
// pass rests) and the slide is the world look until it is placed again. Without `world` (a slide without a path:
// the camera never leaves the pose) it is the overlay builder alone.
// → the overlay builder's object with parts: [{ group, layer: 'scene' }] (the world set), shows(), and `cross`,
// `drawn` (the cross-fade now, the grains drawn now) for the probes.
export const CROSS = { on: 1e-4, ramp: 0.2 };
// what each set draws at c: the world's growth (uGrow: grains of rank < uGrow are drawn, each lit over `ramp`), the
// overlay's light and the share of its grains kept so the sum is at most the larger set: { grow, mix, keep, drawn }
export function crossShares(c, no, nw, ramp = CROSS.ramp) {
  const grow = c * (1 + ramp), started = Math.min(1, grow) * nw, cap = Math.max(no, nw);
  const keep = c > 0 ? Math.min(1, Math.max(0, (cap - started) / Math.max(1, no))) : 1;
  return { grow, mix: 1 - worldLight(grow, ramp), keep, drawn: Math.ceil(keep * no) + Math.ceil(started) };
}
// the share of the world grains' light that is in at uGrow g: the mean over ranks u (0 … 1) of clamp((g − u) / ramp)
export function worldLight(g, ramp = CROSS.ramp) {
  const P = (x) => (x <= 0 ? 0 : x < 1 ? x * x / 2 : x - 0.5);   // ∫0^1 max(0, x − u) du
  if (g >= 1 + ramp - 1e-9) return 1;
  return Math.min(1, Math.max(0, (P(g) - P(g - ramp)) / ramp));
}
// the 'world' look's grain shader (rc.2's), with each grain's own moment in the cross-fade: lit over uRamp from
// uGrow = its rank, not drawn before (outside the clip). At uGrow ≥ 1 + uRamp every grain is as in 'world'.
const growShader = (vs) => vs.replace(/\}\s*$/, `  vAlpha *= clamp((uGrow - aRank) / uRamp, 0.0, 1.0);
  if (aRank >= uGrow) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; }
}`).replace('void main() {', 'attribute float aRank;\nuniform float uGrow, uRamp;\nvoid main() {');
function buildSeamless(o) {
  const ov = buildOverlay({ ...o, look: 'overlay' });
  if (!o.world?.sample) return ov;
  const name = o.name || 'takeover';
  const wd = buildWorld({ ...o.world, name: name + ':world' });
  const og = ov.group, wg = wd.group, wm = wg.material, wu = wm.uniforms;
  const no = ov.grains, nw = wd.grains;
  wg.geometry.setAttribute('aRank', new BufferAttribute(rankOrder(nw, 13), 1));
  wu.uGrow = { value: 0 }; wu.uRamp = { value: CROSS.ramp };
  wm.vertexShader = growShader(wm.vertexShader); wm.needsUpdate = true;
  const st = { c: 0, fade: 1, dropped: false, drawn: no };
  const mix = (c0) => {
    // under CROSS.on the camera is at the pose (a departure of 1e-10 is rounding): no world grain, not even the first
    const c = c0 > CROSS.on ? c0 : 0;
    st.c = c;
    const k = crossShares(c, no, nw);
    ov.mix(k.mix, k.keep);
    wu.uGrow.value = k.grow; wu.uFade.value = st.fade;
    st.drawn = (st.dropped ? 0 : Math.ceil(k.keep * no)) + (c > CROSS.on ? Math.ceil(Math.min(1, k.grow) * nw) : 0);
    return k;
  };
  const wOwn = wg.onBeforeRender, oOwn = og.onBeforeRender;
  wg.onBeforeRender = (r, sc, cam, ...a) => {
    if (!st.dropped) mix(crossOf(ov.departure(cam)));
    wOwn.call(wg, r, sc, cam, ...a);
  };
  og.onBeforeRender = (r, sc, cam, ...a) => {
    oOwn.call(og, r, sc, cam, ...a);
    if (st.dropped) return;
    const k = mix(crossOf(og.material.uniforms.uDepart.value));
    if (st.c >= 1 || k.keep <= 0) {
      // departed: the overlay set is dropped; what it set for the overlay's composite is given back
      st.dropped = true; og.visible = false; overlayFloor.value = 1; overlayVignette.value = 0;
      wu.uGrow.value = 1 + CROSS.ramp; st.drawn = nw;
    }
  };
  return {
    group: og,
    parts: [{ group: wg, layer: 'scene' }],
    grains: Math.max(no, nw),
    layer: 'overlay',
    get cross() { return st.c; },
    get drawn() { return st.drawn; },
    shows: () => og.visible || wg.visible,
    place(camera, rect, view) {
      const p = ov.place(camera, rect, view);
      wd.place(camera, rect, view);
      st.dropped = false; st.fade = 1; mix(0);
      // (rc.7) in the scene from here on: its own onBeforeRender reads the camera before the scene pass each frame, so
      // the frame the camera leaves the pose draws the world grains already (rc.6 showed them a frame late, after the
      // overlay had thinned: a dim frame on an abrupt departure). At uGrow 0 every grain is clipped: nothing is drawn.
      wg.visible = true;
      return p;
    },
    reveal(k) { ov.reveal(k); wd.reveal(k); },
    fade(k) { st.fade = k; ov.fade(k); wu.uFade.value = k; },
    stop() { ov.stop(); wd.stop(); st.dropped = false; st.fade = 1; mix(0); },
    dispose() { ov.dispose(); wd.dispose(); },
    departure: ov.departure,
  };
}

// ---- look 'world': rc.2's builder (tag v1.0.0-rc.2), unchanged ---------------------------------------
// The engine's depth grains (stage/depth-grains.js makeDepthGrains, additive, in the scene under the post
// chain) at a fixed scale (s0 1: a grain's place is its world position); each grain's own size times its
// depth over the reference, so every grain is as large on screen from where it was made.
// rc.6: and, as the camera leaves the pose (uDepart, as the overlay's), the picture's border frays (frayOf): seen from
// the side its straight edge was a cut against the grains round it (MasterTalk, 4 Dec). At the pose it is rc.2's.
function buildWorld(o) {
  const s = o.sample, n = s.n;
  const blank = { pos: new Float32Array(n * 3), keep: new Float32Array(n).fill(1), flag: new Float32Array(n), edge: new Float32Array(n).fill(1) };
  const pts = makeDepthGrains(s, blank, { s0: 1, size: o.size ?? TAKEOVER_WORLD.size, gain: o.gain ?? TAKEOVER_WORLD.gain, name: o.name || 'takeover' });
  pts.visible = false;
  const geo = pts.geometry, u = pts.material.uniforms;
  geo.setAttribute('aFray', new BufferAttribute(new Float32Array(n).fill(1), 1));
  u.uDepart = { value: 0 };
  pts.material.vertexShader = frayShader(pts.material.vertexShader);
  const from = { pos: [0, 0, 0], fwd: [0, 0, -1], zref: TAKEOVER.zref };
  const own = pts.onBeforeRender;
  pts.onBeforeRender = (r, sc, cam, ...a) => { u.uDepart.value = departOf(cam, from); own.call(pts, r, sc, cam, ...a); };
  const base = geo.getAttribute('aSize').array.slice();   // each grain's own size before its depth
  const placing = { near: o.near, far: o.far, relief: o.relief, jitter: o.jitter, lift: o.lift, seed: o.seed };
  for (const k of Object.keys(placing)) if (placing[k] == null) delete placing[k];
  return {
    group: pts,
    grains: n,
    layer: 'scene',
    place(camera, rect, view) {
      const p = placeAlongRays(s, camera, rect, view, placing);
      const set = (name, arr) => { const a = geo.getAttribute(name); a.array.set(arr); a.needsUpdate = true; };
      set('position', p.pos);
      set('aEdge', p.edge);
      set('aFray', frayOf(s, rect));
      pts.userData.uv = s.uv;   // (the probes: which grains are the border's)
      const sz = geo.getAttribute('aSize');
      for (let k = 0; k < n; k++) sz.array[k] = base[k] * p.size[k];
      sz.needsUpdate = true;
      geo.computeBoundingSphere();
      Object.assign(from, poseOf(camera, p.zref));
      u.uReveal.value = 0; u.uFade.value = 1; u.uDepart.value = 0;
      pts.visible = true;
      return p;
    },
    reveal(k) { u.uReveal.value = k; },
    fade(k) { u.uFade.value = k; },
    stop() { pts.visible = false; u.uReveal.value = 0; u.uFade.value = 1; },
    dispose() { pts.parent?.remove(pts); geo.dispose(); pts.material.dispose(); },
  };
}

// The border, turned: each grain's light by how far it is from the picture's border, over a width that changes along
// the border (FRAY.width × least … most, by a smooth noise) and with each grain its own threshold, so the edge thins
// out grain by grain into the space round it instead of ending on a straight line. 1 inside the widest fray.
export const FRAY = { width: 0.3, least: 0.5, most: 1.5, seed: 17 };
export function frayOf(s, rect, { width = FRAY.width, least = FRAY.least, most = FRAY.most, seed = FRAY.seed } = {}) {
  const n = s.n, out = new Float32Array(n), ar = (rect?.width || 1) / Math.max(1, rect?.height || 1), rnd = mulberry(seed);
  for (let k = 0; k < n; k++) {
    const u = s.uv[k * 2], w = s.uv[k * 2 + 1], r = rnd();
    const d = Math.min(u * ar, (1 - u) * ar, w, 1 - w);
    const wl = width * (least + (most - least) * Math.min(1, Math.max(0, fbm(u * 3.3 + 7.1, w * 3.3 + 2.9))));
    out[k] = d >= wl ? 1 : clamp01((d / wl - 0.85 * r) / 0.15);
  }
  return out;
}
// the 'world' grain shader (rc.2's) with the fray, as much as the camera has left the pose
const frayShader = (vs) => vs.replace(/\}\s*$/, `  vAlpha *= mix(1.0, aFray, uDepart);
}`).replace('void main() {', 'attribute float aFray;\nuniform float uDepart;\nvoid main() {');
// where the grains were made from (the camera's place and forward, the reference depth), and how far a camera has
// left it: 0 there, 1 once it has moved 0.06 of the reference depth (1.6 units) or turned 3°
function poseOf(camera, zref) {
  camera.updateMatrixWorld();
  const e = camera.matrixWorld.elements, l = Math.hypot(e[8], e[9], e[10]) || 1;
  return { pos: [e[12], e[13], e[14]], fwd: [-e[8] / l, -e[9] / l, -e[10] / l], zref };
}
function departOf(cam, from) {
  const e = cam.matrixWorld.elements;
  const moved = Math.hypot(e[12] - from.pos[0], e[13] - from.pos[1], e[14] - from.pos[2]);
  const cos = -(e[8] * from.fwd[0] + e[9] * from.fwd[1] + e[10] * from.fwd[2]) / Math.max(1e-6, Math.hypot(e[8], e[9], e[10]));
  const deg = Math.acos(Math.min(1, Math.max(-1, cos))) * 180 / Math.PI;
  return clamp01(Math.max(moved / (0.06 * from.zref), deg / 3));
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
// each of n grains its place in a random order, over n (0 … (n−1)/n): the first share s of the order is spread evenly
export function rankOrder(n, seed) {
  const idx = new Uint32Array(n); for (let k = 0; k < n; k++) idx[k] = k;
  const rnd = mulberry(seed);
  for (let k = n - 1; k > 0; k--) { const j = Math.floor(rnd() * (k + 1)); const t = idx[k]; idx[k] = idx[j]; idx[j] = t; }
  const r = new Float32Array(n); for (let k = 0; k < n; k++) r[idx[k]] = k / Math.max(1, n);
  return r;
}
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
