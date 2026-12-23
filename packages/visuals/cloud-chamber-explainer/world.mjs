// The escape of cloud-chamber-explainer's scene spec (scene.yaml, part `world`, form gltf-builder): everything the
// explainer draws but the lamp's housing (the spec's one solid part). Pieces, each under its own node, apart:
//
//   chamber   a tabletop diffusion cloud chamber at life size (metres): a clear box upside down on a black metal
//             plate, the plate on dry ice in a foam box, felt soaked in alcohol under the box's upturned floor, an LED
//             rod lamp whose light grazes the plate. Tracks of mist appear in the thin layer just above the plate,
//             spread, sink and are gone, in loops: all kinds mixed (overview), then thick short alpha tracks, thin
//             straight muon tracks and thin wandering electron tracks, each on its own.
//   micro     what happens along a track, magnified and not to scale: gas molecules, a fast charged particle that
//             knocks electrons out of some of them (ions), and alcohol droplets that grow on the ions.
//   magnet    the plate and its box inside a coil: tracks bend, one way for positive charge, the other for negative.
//   wilson    C. T. R. Wilson's expansion chamber of 1912; anderson, nedd: the upright chambers of 1932 and 1937 with a
//             plate across; compare: a cloud chamber's track beside a bubble chamber's.
//
// The look: isolated objects on black, dim as in a darkened room, so that the mist is the brightest thing. Every
// track lies over a black surface of the model's own (the plate, a blackened floor, a chamber's back, a dark panel),
// so it also reads where a viewer draws the page's colour behind the model instead of the model's backdrop.
//
// A track is drawn without grain clouds (the released iPhone app has none), as plain triangles in one mesh: two
// crossed ribbons whose alpha falls to nothing at their edges, many small soft discs over them (the mist's grain) and
// small solid specks (droplets). Scienced plays only node clips (no material animation), so a track's life is told
// with scales and places: it is drawn along its length, then its core thins to nothing while a faint, wider haze
// sinks through the plate, which hides it bit by bit. Tracks of one shape share their meshes.
//
// Light. Scienced's stage has no bloom and no additive blending, so mist and light are unlit, alpha blended.
// Nothing casts a shadow (`castShadow: false`). Black surfaces are unlit, so the stage's room light does not grey them.
//
//   build(g, ctx) → { clips, anchors, stats }
import { createHash } from 'node:crypto';
import { Geo, v3, quat, linRgb, TAU } from '../lib/scienced/shapes.mjs';

const rad = (d) => (d * Math.PI) / 180;
const mulberry32 = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const r4 = (v) => Math.round(v * 10000) / 10000;
const lerp = (a, b, k) => a + (b - a) * k;
// positions on a grid of 2^-k m: the floats' low bytes are then zero and the buffers compress well
const grid = (k) => { const m = 2 ** k; return (v) => Math.round(v * m) / m; };
// the rotation whose columns are the unit vectors x, y, z
const quatOfBasis = (x, y, z) => {
  const m00 = x[0], m10 = x[1], m20 = x[2], m01 = y[0], m11 = y[1], m21 = y[2], m02 = z[0], m12 = z[1], m22 = z[2], tr = m00 + m11 + m22;
  let q;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; q = [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, s / 4]; }
  else if (m00 > m11 && m00 > m22) { const s = Math.sqrt(1 + m00 - m11 - m22) * 2; q = [s / 4, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; }
  else if (m11 > m22) { const s = Math.sqrt(1 + m11 - m00 - m22) * 2; q = [(m01 + m10) / s, s / 4, (m12 + m21) / s, (m02 - m20) / s]; }
  else { const s = Math.sqrt(1 + m22 - m00 - m11) * 2; q = [(m02 + m20) / s, (m12 + m21) / s, s / 4, (m10 - m01) / s]; }
  const l = Math.hypot(...q); return q.map((v) => v / l);
};

export async function build(g, ctx) {
const anchors = [];
const NOSHADOW = { castShadow: false };

// ---------------------------------------------------------------- materials
const pbr = (name, rgb, metallic, roughness, more = {}) => g.material({ name, pbrMetallicRoughness: { baseColorFactor: rgb.length === 4 ? rgb : [...rgb, 1], metallicFactor: metallic, roughnessFactor: roughness }, ...more });
const unlit = (name, rgba, more = {}) => g.material({
  name, pbrMetallicRoughness: { baseColorFactor: rgba.length === 4 ? rgba : [...rgba, 1], metallicFactor: 0, roughnessFactor: 1 },
  extensions: { KHR_materials_unlit: {} }, ...more,
});
const BLEND = { alphaMode: 'BLEND' }, BOTH = { doubleSided: true };
const MIST = linRgb(0.93, 0.96, 1.0), WHITE = [1, 1, 1], AZURE = linRgb(0.30, 0.62, 0.98);
const COLD = linRgb(0.26, 0.56, 1.0), HOT = linRgb(1.0, 0.46, 0.20), LAMPC = linRgb(1.0, 0.95, 0.84);
const GLASS = linRgb(0.34, 0.47, 0.60), EDGE = linRgb(0.44, 0.61, 0.76);
const M = {
  // the dark things: lit, low in tone, as in a darkened room
  plate: pbr('plate_anodised', linRgb(0.10, 0.10, 0.11), 0.7, 0.42),
  felt: pbr('felt', linRgb(0.43, 0.42, 0.39), 0, 0.95),
  foam: pbr('foam', linRgb(0.24, 0.25, 0.27), 0, 0.9),
  iceBed: pbr('dry_ice_bed', linRgb(0.30, 0.35, 0.42), 0, 0.8),
  ice: pbr('dry_ice', linRgb(0.47, 0.52, 0.59), 0, 0.55),
  gunmetal: pbr('gunmetal', linRgb(0.20, 0.21, 0.24), 0.6, 0.45, BOTH),
  copper: pbr('copper', linRgb(0.56, 0.29, 0.15), 1, 0.46),
  copperFar: pbr('copper_behind', linRgb(0.36, 0.19, 0.10), 1, 0.6),   // the coils behind the upright chambers, lower in tone
  lead: pbr('lead', linRgb(0.36, 0.37, 0.41), 0.5, 0.55),
  platinum: pbr('platinum', linRgb(0.78, 0.78, 0.80), 1, 0.32),
  brass: pbr('brass', linRgb(0.44, 0.35, 0.19), 0.85, 0.5),
  // the unlit ones
  black: unlit('black_surface', [1, 1, 1, 1], BOTH),                // vertex colours: the plate's top, blackened floors
  // the panel behind a view, one-sided: after the stage's tone curve this is the stage's own backdrop (#050507), so the
  // panel is not seen on it, and is a dark ground on a light page
  panel: unlit('dark_panel', [4 / 255, 4 / 255, 0.01628, 1]),
  glass: unlit('clear_wall', [1, 1, 1, 1], { ...BLEND, ...BOTH }),  // vertex colours and alpha
  edge: unlit('clear_edge', [...EDGE, 1], BOTH),
  lens: unlit('lamp_lens', [...LAMPC, 1]),
  mist: unlit('mist', [1, 1, 1, 1], { ...BLEND, ...BOTH }),         // vertex colours and alpha: tracks, light, glows, arrows
  drop: unlit('droplet', [...MIST, 1]),
};
const mesh = (name, geo, material, { lit = false, q = 15 } = {}) => {
  const f = grid(q), n = grid(7);
  for (let i = 0; i < geo.P.length; i++) geo.P[i] = f(geo.P[i]);
  if (lit) for (let i = 0; i < geo.N.length; i++) geo.N[i] = n(geo.N[i]);
  return g.mesh(name, [{ geo: geo.out({ unlit: !lit }), material }]);
};
const part = (name, parent, geo, material, opt = {}, node = {}) => g.node({ name, parent, mesh: mesh(name, geo, material, opt), extras: NOSHADOW, ...node });
const empty = (name, parent, t) => { anchors.push(name); return g.node({ name, parent, t: t.map(r4) }); };

// ---------------------------------------------------------------- clips
const clips = {};
const track = (clip, node, path, keys, step = false) => {
  const times = [], values = [];
  for (const [t, ...v] of keys) {
    let tt = Math.round(t * 1000) / 1000;
    if (times.length && tt <= times[times.length - 1]) tt = Math.round((times[times.length - 1] + 0.001) * 1000) / 1000;
    times.push(tt); values.push(...v.flat().map((x) => Math.round(x * 1e5) / 1e5));
  }
  (clips[clip] ??= []).push({ node, path, times, values, step });
};
/**
 * Keys told from a start, placed in a clip that loops after `end` seconds. `keys`: [[seconds after t0, x, y, z], …],
 * the first and the last with the same value (what the node has while nothing happens). A life that runs past the
 * clip's end goes on from its start.
 */
const life = (clip, node, path, t0, keys, end) => {
  const abs = keys.map(([t, ...v]) => [t0 + t, ...v]), off = abs[0].slice(1), last = abs[abs.length - 1][0];
  let out;
  if (last <= end) out = [[0, ...off], ...abs, [end, ...off]];
  else {
    const a = abs.filter((k) => k[0] <= end), b = abs.filter((k) => k[0] > end);
    const p = a[a.length - 1], q = b[0], w = (end - p[0]) / (q[0] - p[0]), atEnd = p.slice(1).map((x, i) => x + (q[i + 1] - x) * w);
    out = [[0, ...atEnd], ...b.map(([t, ...v]) => [t - end, ...v]), ...a, [end, ...atEnd]];
  }
  const kept = [];
  for (const k of out) { if (kept.length && k[0] - kept[kept.length - 1][0] < 0.0015) { if (k[0] >= end - 1e-9) kept[kept.length - 1] = [end, ...kept[kept.length - 1].slice(1)]; continue; } kept.push(k); }
  track(clip, node, path, kept);
};
/** Shown at the scale `full` in the given intervals, gone otherwise; `end` is the clip's length. */
const onOff = (clip, node, intervals, end, full = 1) => {
  const f = typeof full === 'number' ? [full, full, full] : full;
  const keys = [[0, 0, 0, 0]];
  for (const [a, b] of intervals) { keys.push([a, ...f]); if (b < end) keys.push([b, 0, 0, 0]); }
  keys.push([end, ...(intervals.length && intervals[intervals.length - 1][1] >= end ? f : [0, 0, 0])]);
  if (intervals.length && intervals[0][0] <= 0) keys.shift();
  track(clip, node, 'scale', keys, true);
};
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
const glide = (t0, t1, a, b, n = 6) => Array.from({ length: n + 1 }, (_, k) => [t0 + (t1 - t0) * k / n, ...v3.lerp(a, b, ease(k / n))]);

// ---------------------------------------------------------------- small shapes
const UP = [0, 1, 0];
/** A soft round spot in the plane of U and V: full at its centre, nothing at its rim. */
const puff = (geo, c, r, a, rgb, U, V, rings = 1, seg = 6) => {
  const i0 = geo.count;
  geo.vert(c, UP, [...rgb, a]);
  for (const [k, al] of rings === 2 ? [[0.52, a * 0.5], [1, 0]] : [[1, 0]]) for (let s = 0; s < seg; s++) {
    const t = (s / seg) * TAU, cu = Math.cos(t) * r * k, sv = Math.sin(t) * r * k;
    geo.vert([c[0] + U[0] * cu + V[0] * sv, c[1] + U[1] * cu + V[1] * sv, c[2] + U[2] * cu + V[2] * sv], UP, [...rgb, al]);
  }
  for (let s = 0; s < seg; s++) geo.I.push(i0, i0 + 1 + s, i0 + 1 + (s + 1) % seg);
  if (rings === 2) for (let s = 0; s < seg; s++) { const a0 = i0 + 1 + s, a1 = i0 + 1 + (s + 1) % seg; geo.I.push(a0, a0 + seg, a1, a1, a0 + seg, a1 + seg); }
  return geo;
};
/** A droplet as a speck: an octahedron. */
const speck = (geo, c, r, rgba) => {
  const i0 = geo.count;
  for (const d of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) geo.vert([c[0] + d[0] * r, c[1] + d[1] * r, c[2] + d[2] * r], UP, rgba);
  for (const [a, b, d] of [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]]) geo.I.push(i0 + a, i0 + b, i0 + d);
  return geo;
};
/** Bands of a surface of revolution about +y: profile [[r, y], …], each of its segments flat across (hard edges),
 *  from the angle a0 to a1. A profile that runs counter-clockwise in (r, y) faces outward. */
const sweep = (geo, profile, seg, { a0 = 0, a1 = TAU, col } = {}) => {
  for (let k = 0; k < profile.length - 1; k++) {
    const [r0, y0] = profile[k], [r1, y1] = profile[k + 1], dr = r1 - r0, dy = y1 - y0, l = Math.hypot(dr, dy) || 1, nr = dy / l, ny = -dr / l;
    const i0 = geo.count;
    for (let s = 0; s <= seg; s++) {
      const a = a0 + (a1 - a0) * s / seg, c = Math.cos(a), sn = Math.sin(a), fn = typeof col === 'function';
      geo.vert([r0 * c, y0, r0 * sn], [nr * c, ny, nr * sn], fn ? col(a, y0, r0) : col);
      geo.vert([r1 * c, y1, r1 * sn], [nr * c, ny, nr * sn], fn ? col(a, y1, r1) : col);
    }
    for (let s = 0; s < seg; s++) { const b = i0 + s * 2; geo.I.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); }
  }
  return geo;
};
/** A flat sheet of nx × nz cells in the plane y, coloured by place. */
const sheet = (geo, x0, x1, z0, z1, y, nx, nz, col) => {
  const i0 = geo.count;
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = lerp(x0, x1, i / nx), z = lerp(z0, z1, j / nz); geo.vert([x, y, z], UP, col(x, z)); }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = i0 + j * (nx + 1) + i, b = a + nx + 1; geo.I.push(a, b, a + 1, a + 1, b, b + 1); }
  return geo;
};
/**
 * A panel with round corners in the plane z, facing +z, in its material's one colour. The views that stand before one
 * look from straight in front and 14° up, and the panel is turned to face them (FACING): on a light page it is then a
 * level dark band, wider than the picture. It is kept near the view's middle, where the page's fog does not reach it.
 */
const FACING = quat.axis([1, 0, 0], -rad(14));
const darkPanel = (w, h, r, z) => {
  const geo = new Geo(), pts = [], n = 7;
  for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, 0.25], [-1, -1, 0.5], [1, -1, 0.75]]) for (let k = 0; k <= n; k++) { const a = (a0 + 0.25 * k / n) * TAU; pts.push([sx * (w / 2 - r) + r * Math.cos(a), sy * (h / 2 - r) + r * Math.sin(a)]); }
  const c = geo.vert([0, 0, z], [0, 0, 1], [1, 1, 1, 1]), i0 = geo.count;
  pts.forEach(([x, y]) => geo.vert([x, y, z], [0, 0, 1], [1, 1, 1, 1]));
  pts.forEach((_, k) => geo.I.push(c, i0 + k, i0 + (k + 1) % pts.length));
  return geo;
};
const boxEdges = (geo, c, s, e) => {
  // the twelve edges of a box as thin bars
  for (const sy of [-1, 1]) for (const sz of [-1, 1]) geo.boxFlat([c[0], c[1] + sy * (s[1] - e) / 2, c[2] + sz * (s[2] - e) / 2], [s[0], e, e]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) geo.boxFlat([c[0] + sx * (s[0] - e) / 2, c[1], c[2] + sz * (s[2] - e) / 2], [e, s[1], e]);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) geo.boxFlat([c[0] + sx * (s[0] - e) / 2, c[1] + sy * (s[1] - e) / 2, c[2]], [e, e, s[2]]);
  return geo;
};
const arrowGeo = (geo, a, b, w, col, n = [0, 0, 1]) => {
  // a flat arrow from a to b in the plane with normal n; its tail starts from nothing
  const d = v3.norm(v3.sub(b, a)), side = v3.norm(v3.cross(n, d)), head = Math.min(v3.len(v3.sub(b, a)) * 0.35, w * 4.5);
  const c = v3.sub(b, v3.mul(d, head)), c0 = [col[0], col[1], col[2], 0];
  geo.poly([v3.add(a, v3.mul(side, w / 2)), v3.sub(a, v3.mul(side, w / 2)), v3.sub(c, v3.mul(side, w / 2)), v3.add(c, v3.mul(side, w / 2))].reverse(), [col, col, c0, c0], n);
  geo.poly([v3.add(c, v3.mul(side, w * 1.7)), v3.sub(c, v3.mul(side, w * 1.7)), b].reverse(), col, n);
  return geo;
};
// spheres of one material: one mesh, placed by nodes or as instances (EXT_mesh_gpu_instancing, used, not required)
const ballMesh = {};
const ballOf = (mat, fine = false) => (ballMesh[`${mat}${fine}`] ??= mesh(`ball_${mat}${fine ? '_fine' : ''}`, new Geo().sphere([0, 0, 0], 1, fine ? 24 : 14, fine ? 14 : 9), mat, { lit: true, q: 10 }));
const balls = (name, parent, centres, radii, mat, node = {}) => g.node({
  name, parent, mesh: ballOf(mat), extras: NOSHADOW, ...node,
  instances: { translation: Float32Array.from(centres.flat().map((v) => r4(v))), scale: Float32Array.from(radii.flatMap((r) => [r, r, r]).map((v) => r4(v * 10) / 10)) },
});

// ---------------------------------------------------------------- paths
const pathOf = (pts) => {
  const cum = [0]; for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + v3.len(v3.sub(pts[k], pts[k - 1])));
  const L = cum[cum.length - 1];
  const at = (s) => { s = Math.min(L, Math.max(0, s)); let k = 1; while (k < pts.length - 1 && cum[k] < s) k++; return v3.lerp(pts[k - 1], pts[k], (s - cum[k - 1]) / Math.max(1e-12, cum[k] - cum[k - 1])); };
  const dir = (s) => v3.norm(v3.sub(at(Math.min(L, s + 0.0005)), at(Math.max(0, s - 0.0005))));
  return { L, at, dir };
};
// a path that turns about the axis n at the curvature 1/r (r < 0 turns the other way; r may change along it: rOf(s))
function arcPts(p0, dir, n, rOf, len, ds = 0.001) {
  const pts = [p0]; let d = v3.norm(dir), p = p0;
  for (let s = ds; s <= len + 1e-9; s += ds) {
    const r = rOf(s), q = quat.axis(n, ds / r);
    d = v3.norm(quat.rotate(q, d)); p = v3.add(p, v3.mul(d, ds)); pts.push(p);
  }
  return pts;
}

// ---------------------------------------------------------------- tracks of mist
// A track's mesh, in its own frame: x along the path from its start at the origin, y toward the usual viewer (up from
// the plate, or out of an upright chamber's face), z across. The kinds (widths, densities and alphas in metres and
// per metre, all the model's own; facts.md says what they rest on): an alpha particle's thick and short, densest
// toward its end; a muon's thin and faint with beads along it; an electron's thin, thicker toward its end; `thin`,
// the even line of the fast particles in the historical chambers.
const KINDS = {
  alpha: {
    step: 0.0012, w: (u) => (0.0032 + 0.0017 * u * u) * Math.min(1, 0.3 + u / 0.02, 0.5 + (1 - u) / 0.03), a: (u) => 0.42 + 0.26 * u, grain: 0.3, bias: 0.8,
    puffs: 3200, puffR: [0.0008, 0.0018], puffA: [0.22, 0.58], specks: 4200, speckR: [0.00011, 0.00026], spread: 0.6, halo: [2.3, 0.13],
    haze: 950, hazeR: [0.0022, 0.0040], hazeA: [0.05, 0.10], hazeSpread: 0.0022, hazeSpecks: 1200,
  },
  muon: {
    step: 0.005, w: () => 0.0016, a: () => 0.58, grain: 0.5, bias: 1,
    puffs: 520, puffR: [0.0006, 0.0012], puffA: [0.3, 0.65], specks: 1700, speckR: [0.00011, 0.00026], spread: 0.5, halo: [2.6, 0.12],
    haze: 260, hazeR: [0.0014, 0.0026], hazeA: [0.04, 0.08], hazeSpread: 0.0012, hazeSpecks: 300,
  },
  electron: {
    step: 0.0015, w: (u) => 0.0012 + 0.0010 * u * u, a: (u) => 0.46 + 0.34 * u, grain: 0.4, bias: 0.85,
    puffs: 800, puffR: [0.0006, 0.0012], puffA: [0.28, 0.6], specks: 1500, speckR: [0.0001, 0.00022], spread: 0.5, halo: [2.5, 0.12],
    haze: 500, hazeR: [0.0014, 0.0028], hazeA: [0.04, 0.085], hazeSpread: 0.0013, hazeSpecks: 500,
  },
  thin: {
    step: 0.002, w: () => 0.0015, a: () => 0.62, grain: 0.4, bias: 1,
    puffs: 650, puffR: [0.0006, 0.0011], puffA: [0.3, 0.6], specks: 1300, speckR: [0.0001, 0.00021], spread: 0.5, halo: [2.8, 0.14],
  },
};
function coreGeo(pts, K, seed) {
  const rnd = mulberry32(seed), path = pathOf(pts), L = path.L, geo = new Geo();
  const n = Math.max(2, Math.round(L / K.step) + 1), noise = Array.from({ length: 29 }, () => rnd());
  // how dense the mist is along the path: it comes in clumps a few millimetres long
  const dens = (s) => { const x = s / 0.0035, i = Math.floor(x), k = x - i; return 1 - K.grain * (1 - lerp(noise[i % 29], noise[(i + 1) % 29], k)); };
  const frame = (s) => { const d = path.dir(s); let h = v3.cross(d, UP); h = v3.len(h) < 1e-6 ? [0, 0, 1] : v3.norm(h); return { p: path.at(s), d, h, v: v3.norm(v3.cross(h, d)) }; };
  const st = Array.from({ length: n }, (_, k) => { const s = L * k / (n - 1); return { ...frame(s), u: k / (n - 1), s }; });
  const ribbon = (key, wk, ak, prof) => {
    const i0 = geo.count, m = prof.length;
    for (const f of st) { const half = K.w(f.u) * wk / 2, al = K.a(f.u) * ak * dens(f.s); for (const [o, a] of prof) geo.vert(v3.add(f.p, v3.mul(f[key], o * half)), UP, [...MIST, a * al]); }
    for (let k = 0; k < n - 1; k++) for (let j = 0; j < m - 1; j++) { const b = i0 + k * m + j; geo.I.push(b, b + m, b + 1, b + 1, b + m, b + m + 1); }
  };
  if (K.halo) ribbon('h', K.halo[0], K.halo[1], [[-1, 0], [0, 1], [1, 0]]);
  const flat = [[-1, 0], [-0.4, 1], [0.4, 1], [1, 0]];
  ribbon('h', 1, 1, flat); ribbon('v', 0.8, 0.8, flat);
  const along = () => { const u = rnd() ** K.bias, f = frame(u * L); return { ...f, u, w: K.w(u) }; };
  for (let i = Math.round(K.puffs * L); i > 0; i--) {
    const f = along(), oh = (rnd() + rnd() - 1) * f.w * K.spread, ov = (rnd() + rnd() - 1) * f.w * K.spread * 0.6;
    const c = v3.add(v3.add(f.p, v3.mul(f.h, oh)), v3.mul(f.v, ov)), wr = f.w / K.w(0.5);
    puff(geo, c, lerp(K.puffR[0], K.puffR[1], rnd()) * wr, lerp(K.puffA[0], K.puffA[1], rnd()) * dens(f.u * L), MIST, f.d, rnd() < 0.72 ? f.h : f.v);
  }
  for (let i = Math.round(K.specks * L); i > 0; i--) {
    const f = along(), oh = (rnd() + rnd() - 1) * f.w * K.spread * 1.5, ov = (rnd() + rnd() - 1) * f.w * K.spread;
    speck(geo, v3.add(v3.add(f.p, v3.mul(f.h, oh)), v3.mul(f.v, ov)), lerp(K.speckR[0], K.speckR[1], rnd() ** 2), [...WHITE, 1]);
  }
  return geo;
}
// the faint, wide mist a track leaves as its droplets fall
function hazeGeo(pts, K, seed) {
  const rnd = mulberry32(seed), path = pathOf(pts), L = path.L, geo = new Geo();
  const at = () => { const s = rnd() ** K.bias * L, d = path.dir(s); let h = v3.cross(d, UP); h = v3.len(h) < 1e-6 ? [0, 0, 1] : v3.norm(h); return { p: path.at(s), d, h }; };
  for (let i = Math.max(4, Math.round(K.haze * L)); i > 0; i--) {
    const f = at(), c = v3.add(v3.add(f.p, v3.mul(f.h, (rnd() + rnd() - 1) * K.hazeSpread)), [0, (rnd() - 0.5) * 0.004, 0]);
    puff(geo, c, lerp(K.hazeR[0], K.hazeR[1], rnd()), lerp(K.hazeA[0], K.hazeA[1], rnd()), MIST, f.d, rnd() < 0.8 ? f.h : UP, 2, 8);
  }
  for (let i = Math.round(K.hazeSpecks * L); i > 0; i--) {
    const f = at();
    speck(geo, v3.add(v3.add(f.p, v3.mul(f.h, (rnd() + rnd() - 1) * K.hazeSpread * 1.6)), [0, (rnd() - 0.5) * 0.004, 0]), lerp(0.00009, 0.00017, rnd()), [...MIST, 0.8]);
  }
  return geo;
}
const TRACK_Q = { q: 17 };
// a whole track's meshes (its core and two hazes), made once a shape
const SHAPES = {};
const shapeOf = (key, kind, pts, seed) => (SHAPES[key] ??= {
  pts, L: pathOf(pts).L,
  core: mesh(`trk_${key}`, coreGeo(pts, KINDS[kind], seed), M.mist, TRACK_Q),
  hazes: [1, 2].map((k) => mesh(`trk_${key}_haze${k}`, hazeGeo(pts, KINDS[kind], seed + 7 * k), M.mist, TRACK_Q)),
});
// the alpha particles' ranges in air (NIST ASTAR, facts.md): radon-222, polonium-218, polonium-214; straight, with a
// small turn in the last millimetres (the turn's size is the model's own)
const ALPHA_RANGE = { rn222: 0.0418, po218: 0.0479, po214: 0.0709 };
const alphaShape = (which) => { const L = ALPHA_RANGE[which], k = rad({ rn222: 11, po218: -9, po214: 13 }[which]); return shapeOf(`alpha_${which}`, 'alpha', [[0, 0, 0], [L * 0.93, 0, 0], [L * 0.93 + L * 0.07 * Math.cos(k), 0, L * 0.07 * Math.sin(k)]], 300 + Math.round(L * 1e4)); };
const MUON_L = 0.34;
const muonShape = () => shapeOf('muon', 'muon', [[0, 0, 0], [MUON_L, 0, 0]], 400);
// an electron: steps of 2 mm, turned a little at each and now and then sharply, more as it slows
function electronPath(seed, L) {
  const rnd = mulberry32(seed), n = Math.round(L / 0.002), pts = [[0, 0, 0]];
  let ang = 0, curl = (rnd() < 0.5 ? -1 : 1) * 0.05;
  for (let k = 1; k <= n; k++) {
    const u = k / n;
    curl = curl * 0.985 + (rnd() - 0.5) * 0.08;
    ang += curl * (0.6 + 2.2 * u) + (rnd() - 0.5) * (0.15 + 0.9 * u * u) + (rnd() < 0.03 ? (rnd() - 0.5) * 1.5 : 0);
    const p = pts[k - 1]; pts.push([p[0] + 0.002 * Math.cos(ang), Math.max(-0.0015, Math.min(0.0015, p[1] + (rnd() - 0.5) * 0.0005)), p[2] + 0.002 * Math.sin(ang)]);
  }
  return pts;
}
const electronShape = (i) => { const [seed, L] = [[511, 0.10], [512, 0.062], [527, 0.085], [533, 0.05]][i]; return shapeOf(`electron_${i}`, 'electron', electronPath(seed, L), 500 + i); };

/**
 * A track in the layer over the plate, in the clip `clip` (a loop of `end` seconds): the nodes `name` (it sinks) with
 * its core `name_c` and hazes `name_h1`, `name_h2`. It starts `at` and heads along `yaw` (degrees from +x toward +z).
 * At t0 it is drawn in a moment; after `hold` more seconds its core thins to nothing while the haze widens and sinks
 * through the plate. `fat` widens it (the overview's tracks, seen from far), `mz: -1` mirrors it.
 */
function mistTrack(clip, set, name, sh, { at, yaw = 0, pitch = 0, len, t0, hold = 0, stretch = 1, fat = 1, mz = 1, end }) {
  const sx = len ? len / sh.L : 1, F = fat, Fz = fat * mz;
  g.node({ name, parent: set, t: at, r: quat.mul(quat.axis(UP, -rad(yaw)), quat.axis([0, 0, 1], pitch)), extras: NOSHADOW });
  g.node({ name: `${name}_c`, parent: name, s: 0, mesh: sh.core });
  sh.hazes.forEach((m, k) => g.node({ name: `${name}_h${k + 1}`, parent: name, s: 0, mesh: m }));
  const T1 = 0.12, T2 = 1.0 + hold, T3 = T2 + 1.5 * stretch, H = [T2 + 2.4 * stretch, T2 + 1.6 * stretch], O = [0, 0, 0];
  life(clip, `${name}_c`, 'scale', t0, [[0, ...O], [T1, sx, F, Fz], [T2, sx, F, Fz], [T3, sx, 0, 0], [T3 + 0.03, ...O]], end);
  life(clip, `${name}_h1`, 'scale', t0, [[0, ...O], [0.2, sx, F, Fz], [H[0], sx, 1.5 * F, 2.4 * Fz], [H[0] + 0.04, ...O]], end);
  life(clip, `${name}_h2`, 'scale', t0, [[0, ...O], [0.2, sx, F, Fz], [H[1], sx, 1.3 * F, 1.9 * Fz], [H[1] + 0.04, ...O]], end);
  // the droplets fall: the whole track sinks until the plate has hidden all of it
  const sink = at[1] + 0.003 + 0.004 * fat;
  life(clip, name, 'translation', t0, [[0, ...at], [T2 * 0.9, ...at], [H[0], at[0], at[1] - sink, at[2]], [H[0] + 0.04, ...at]], end);
  return { name, life: H[0] + 0.04 };
}

/**
 * A track that is drawn as the particle goes, along any path (`pts`, in `parent`'s frame; `up` points at the usual
 * viewer). The path is cut into pieces a centimetre or so long; each is a node at its start, turned along it, whose
 * scale along the path grows from nothing while the particle crosses it. Pieces of the same shape (every piece of a
 * straight line or of a circle) share two meshes. From `hold` the track thins to nothing in `fade` seconds.
 */
const PIECES = new Map();
function drawnPath(clip, name, parent, pts, up, kind, { t0, t1, hold, fade = 1.0, end, seg = 0.012, fat = 1, dot = true }) {
  const path = pathOf(pts), L = path.L, n = Math.max(1, Math.round(L / seg)), K = KINDS[kind];
  g.node({ name, parent, extras: NOSHADOW });
  for (let i = 0; i < n; i++) {
    const a = (i / n) * L, b = ((i + 1) / n) * L, p0 = path.at(a), X = path.dir(a + 0.0005);
    const Y = v3.norm(v3.sub(up, v3.mul(X, v3.dot(up, X)))), Z = v3.cross(X, Y);
    const local = []; for (let k = 0, m = Math.max(1, Math.round((b - a) / 0.001)); k <= m; k++) { const q = v3.sub(path.at(a + (b - a) * k / m), p0); local.push([v3.dot(q, X), v3.dot(q, Y), v3.dot(q, Z)].map((v) => Math.round(v * 2e5) / 2e5)); }
    const key = `${kind}:${i % 2}:${local.map((p) => p.join(',')).join(';')}`;
    if (!PIECES.has(key)) PIECES.set(key, mesh(`piece_${PIECES.size}`, coreGeo(local, K, 9000 + PIECES.size * 13), M.mist, TRACK_Q));
    g.node({ name: `${name}_${i}`, parent: name, t: p0, r: quatOfBasis(X, Y, Z), s: 0, mesh: PIECES.get(key) });
    const ts = t0 + (t1 - t0) * a / L, te = t0 + (t1 - t0) * b / L;
    track(clip, `${name}_${i}`, 'scale', [[0, 0, 0, 0], [ts - 0.002, 0, 0, 0], [ts, 0.001, fat, fat], [te, 1, fat, fat], [hold, 1, fat, fat], [hold + fade, 1, 0, 0], [end, 1, 0, 0]]);
  }
  if (dot) {
    g.node({ name: `${name}_dot`, parent, t: pts[0], s: 0, mesh: headMesh(), extras: NOSHADOW });
    const keys = []; for (let k = 0, m = Math.max(2, Math.round(L / 0.008)); k <= m; k++) keys.push([t0 + (t1 - t0) * k / m, ...path.at(L * k / m)]);
    track(clip, `${name}_dot`, 'translation', [[0, ...pts[0]], ...keys, [end, ...pts[pts.length - 1]]]);
    track(clip, `${name}_dot`, 'scale', [[0, 0, 0, 0], [t0 - 0.03, 0, 0, 0], [t0, 1, 1, 1], [t1, 1, 1, 1], [t1 + 0.06, 0, 0, 0], [end, 0, 0, 0]]);
  }
  return { L, path };
}
// the particle itself, where it is shown: a bright point in a soft glow
let head = null;
const headMesh = () => (head ??= mesh('particle_head', new Geo().glow([0, 0, 0], 0.0048, linRgb(1, 0.95, 0.82), { shells: 4, seg: 12, rings: 7, core: 1, edge: 0.06, white: 0.9 }), M.mist, TRACK_Q));
/** A straight track drawn in one stroke from its node's place (its mesh starts at the origin, along +x). */
const stroke = (clip, node, { sx = 1, fat = 1, ts, te, hold, fade, end }) => track(clip, node, 'scale', [[0, 0, 0, 0], [ts - 0.002, 0, 0, 0], [ts, 0.001, fat, fat], [te, sx, fat, fat], [hold, sx, fat, fat], [hold + fade, sx, 0, 0], [end, sx, 0, 0]]);

// ================================================================ chamber: a tabletop diffusion cloud chamber
// S'Cool LAB's design (facts.md, items 82 to 85): a clear container 35.6 × 23.4 × 22.8 cm, open side down, with 5 mm
// of white felt on its upturned floor; a black anodised plate 370 × 250 × 5 mm; a foam box for the dry ice 450 × 350 ×
// 100 mm; an LED rod lamp 260 mm long. The wall thicknesses, the lamp's place and its light, the tones (everything but
// the light is dim, as in the darkened room the chamber is watched in: the felt and the foam are drawn grey, the dry
// ice dimmer than it is) and the foam box's near wall, cut low to show the dry ice, are this model's.
const TW = 0.356, TD = 0.234, TH = 0.228, PW = 0.37, PD = 0.25, PT = 0.005, WALL = 0.003;
const BW = 0.45, BD = 0.35, BH = 0.10, BWALL = 0.03, BRIM = 0.005;   // the foam box; its rim 5 mm over the plate's top
const LAMP = { len: 0.26, r: 0.012, z: -(TD / 2 + 0.045), y: BRIM + 0.011 };   // the housing is the spec's part `lamp`
const LAYER = 0.01;                                          // the sensitive layer, "approx. 1 cm above the metal plate"
const clearBox = (c, s) => {
  // five walls of a box open below: a faint tint, a little stronger toward the top
  const geo = new Geo(), [hx, hy, hz] = s.map((v) => v / 2), lo = [...GLASS, 0.035], hi = [...GLASS, 0.075];
  const P = (x, y, z) => [c[0] + x * hx, c[1] + y * hy, c[2] + z * hz];
  for (const [a, b] of [[[-1, 1], [1, 1]], [[1, 1], [1, -1]], [[1, -1], [-1, -1]], [[-1, -1], [-1, 1]]]) geo.poly([P(a[0], -1, a[1]), P(b[0], -1, b[1]), P(b[0], 1, b[1]), P(a[0], 1, a[1])], [lo, lo, hi, hi]);
  geo.poly([P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1)], [...GLASS, 0.05]);
  return geo;
};
function chamberPiece(root, prefix, { tray = true, lamp = true, felt = true } = {}) {
  const P = (s) => `${prefix}${s}`;
  // the plate: black on top (unlit, with the lamp's light dying away across it), dark metal at its edges
  part(P('plate_edge'), root, new Geo().box([0, -PT / 2, 0], [PW, PT, PD]), M.plate, { lit: true });
  const pool = (x, z) => { const k = lamp ? 0.05 * Math.exp(-(z + PD / 2) / 0.08) * (1 - 0.6 * (x / (PW / 2)) ** 2) : 0; return [0.0045 + k, 0.0045 + k * 0.96, 0.006 + k * 0.88, 1]; };
  part(P('plate'), root, sheet(new Geo(), -PW / 2 + 0.0015, PW / 2 - 0.0015, -PD / 2 + 0.0015, PD / 2 - 0.0015, 0.0003, 14, 10, pool), M.black);
  // the container, upside down on the plate: clear walls, and their edges as lines
  part(P('tank'), root, clearBox([0, TH / 2, 0], [TW, TH, TD]), M.glass);
  part(P('tank_edge'), root, boxEdges(new Geo(), [0, TH / 2, 0], [TW, TH, TD], 0.0018), M.edge);
  // the felt under the container's upturned floor
  if (felt) part(P('felt'), root, new Geo().box([0, TH - WALL - 0.0025, 0], [TW - 2 * WALL - 0.002, 0.005, TD - 2 * WALL - 0.002]), M.felt, { lit: true });
  if (tray) {
    // the foam box: 10 cm high, 5 cm of foam under the dry ice; its near wall cut low
    const y0 = BRIM - BH, box = new Geo(), low = 0.012;
    box.box([0, y0 + 0.025, 0], [BW, 0.05, BD]);
    for (const s of [-1, 1]) box.box([s * (BW / 2 - BWALL / 2), y0 + 0.05 + (BH - 0.05) / 2, 0], [BWALL, BH - 0.05, BD]);
    box.box([0, y0 + 0.05 + (BH - 0.05) / 2, -BD / 2 + BWALL / 2], [BW - 2 * BWALL, BH - 0.05, BWALL]);
    box.box([0, y0 + 0.05 + low / 2, BD / 2 - BWALL / 2], [BW - 2 * BWALL, low, BWALL]);
    part(P('tray'), root, box, M.foam, { lit: true });
    // the dry ice between the foam and the plate: a bed, and pellets where it shows (round the plate, and in front)
    const iw = BW - 2 * BWALL, id = BD - 2 * BWALL, top = -PT - 0.0005;
    part(P('ice_bed'), root, new Geo().box([0, (y0 + 0.05 + top - 0.009) / 2, -0.01], [iw - 0.004, top - 0.009 - (y0 + 0.05), id - 0.024]), M.iceBed, { lit: true });
    const rnd = mulberry32(11), T = [], R = [], S = [];
    const pellet = (x, y, z, yaw) => {
      const q = quat.mul(quat.axis(UP, yaw), quat.axis([0, 0, 1], (rnd() - 0.5) * 0.5));
      T.push(x, y, z); R.push(...q); S.push(0.013 + rnd() * 0.012, 0.0042 + rnd() * 0.0012, 0.0042 + rnd() * 0.0012);
    };
    // along the front, where the low wall shows the bed's whole height: rows lying mostly along the wall
    for (let row = 0; row < 4; row++) for (let x = -iw / 2 + 0.012; x < iw / 2 - 0.008; x += 0.013 + rnd() * 0.009) for (const z of [id / 2 - 0.006, id / 2 - 0.015]) pellet(x, top - 0.005 - row * 0.0088 + (rnd() - 0.5) * 0.002, z + (rnd() - 0.5) * 0.004, (rnd() - 0.5) * 1.1);
    // the top row at the sides and the back
    for (const sx of [-1, 1]) for (let z = -id / 2 + 0.01; z < id / 2 - 0.02; z += 0.012 + rnd() * 0.008) pellet(sx * (iw / 2 - 0.006), top - 0.005 + (rnd() - 0.5) * 0.002, z, Math.PI / 2 + (rnd() - 0.5) * 0.9);
    for (let x = -iw / 2 + 0.012; x < iw / 2 - 0.008; x += 0.014 + rnd() * 0.009) pellet(x, top - 0.005 + (rnd() - 0.5) * 0.002, -id / 2 + 0.009 + (rnd() - 0.5) * 0.006, (rnd() - 0.5) * 1.1);
    g.node({
      name: P('ice'), parent: root, extras: NOSHADOW,
      mesh: mesh(P('pellet'), new Geo().tubeX(-0.5, 0.5, 1, 1, 8, null, null, true), M.ice, { lit: true, q: 10 }),
      instances: { translation: Float32Array.from(T.map(r4)), rotation: Float32Array.from(R.map(r4)), scale: Float32Array.from(S.map(r4)) },
    });
    if (!prefix) empty('label_ice', root, [-0.165, top - 0.02, id / 2 - 0.004]);
  }
  if (lamp) {
    // the lamp's lit face (the housing is the draft's part `lamp`), the glow round it, and its light: thin sheets
    // that graze the plate and die away across it
    const zf = LAMP.z + LAMP.r + 0.0008, hx = LAMP.len / 2 - 0.006, hh = 0.0048;
    part(P('lens'), root, new Geo().boxFlat([0, LAMP.y, zf - 0.0004], [2 * hx, 2 * hh, 0.0012]), M.lens);
    const light = new Geo(), on = (a) => [...LAMPC, a];
    // the glow: a frame of quads round the face, fading outward
    { const pad = 0.014, z = zf + 0.0006, X = [-hx - pad, -hx, hx, hx + pad], Y = [LAMP.y - hh - pad, LAMP.y - hh, LAMP.y + hh, LAMP.y + hh + pad];
      const A = (i, j) => (i === 0 || i === 3 || j === 0 || j === 3 ? 0 : 0.34);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { if (i === 1 && j === 1) continue; light.poly([[X[i], Y[j], z], [X[i + 1], Y[j], z], [X[i + 1], Y[j + 1], z], [X[i], Y[j + 1], z]], [on(A(i, j)), on(A(i + 1, j)), on(A(i + 1, j + 1)), on(A(i, j + 1))], [0, 0, 1]); } }
    // three sheets from the face down to the plate's far edge and on across it, each dying away toward the front and the sides
    const z1 = TD / 2 - 0.004, xw = TW / 2 - 0.004, nx = 10, nz = 9;
    for (const [y1, a0] of [[0.0025, 0.07], [0.008, 0.05], [0.015, 0.035]]) {
      const i0 = light.count;
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
        const v = j / nz, u = i / nx * 2 - 1, z = lerp(zf, z1, v), x = u * lerp(hx, xw, Math.min(1, v * 3));
        light.vert([x, lerp(LAMP.y, y1, Math.min(1, v * 1.6)), z], UP, on(a0 * Math.exp(-v * 2.6) * (1 - v) * (1 - u * u) ** 0.7));
      }
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = i0 + j * (nx + 1) + i, b2 = a + nx + 1; light.I.push(a, b2, a + 1, a + 1, b2, b2 + 1); }
    }
    part(P('light'), root, light, M.mist);
    empty('label_lamp', root, [LAMP.len / 2 - 0.03, LAMP.y + 0.012, LAMP.z]);
  }
  if (!prefix) {
    // the labels' places: toward the left of what they name, since a label's words run to the right of its mark
    empty('label_plate', root, [-PW / 2 + 0.025, 0.0, PD / 2]);
    empty('label_tank', root, [-TW / 2, TH * 0.5, -TD / 2]);
    empty('label_plate_near', root, [-0.09, 0.0, PD / 2 - 0.03]);   // for the close step, whose frame is narrower than the plate
    empty('label_felt', root, [-TW / 2 + 0.012, TH - WALL - 0.005, 0]);
    empty('label_felt_front', root, [-TW / 2 + 0.012, TH - WALL - 0.005, TD / 2 - 0.012]);   // for the step seen from the right
  }
}

const chamber = g.node({ name: 'chamber', t: [0, 0, 0] });
chamberPiece(chamber, '');
// the sensitive layer (shown on the step about the vapour): thin sheets of haze, densest at the plate
{
  const layer = new Geo(), x = TW / 2 - WALL - 0.001, z = TD / 2 - WALL - 0.001, n = 6;
  for (let k = 0; k < n; k++) { const y = 0.0012 + (LAYER + 0.001) * k / (n - 1), a = 0.085 * (1 - k / n) ** 1.3; layer.poly([[-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z]], [...AZURE, a], UP); }
  const lo = [...AZURE, 0.22], hi = [...AZURE, 0], top = LAYER + 0.003;
  for (const [a, b] of [[[-x, z], [x, z]], [[x, z], [x, -z]], [[x, -z], [-x, -z]], [[-x, -z], [-x, z]]]) layer.poly([[a[0], 0.0008, a[1]], [b[0], 0.0008, b[1]], [b[0], top, b[1]], [a[0], top, a[1]]], [lo, lo, hi, hi]);
  part('layer', chamber, layer, M.mist);
  empty('label_layer', chamber, [-TW / 2 + 0.012, LAYER, TD / 2 - WALL]);
}

// the tracks of the overview: a loop of all kinds, about one a second and unevenly, as they come, each placed by hand
// (the same every build)
const LOOP = 10;
const inLayer = (x, z, y = 0.006) => [x, y, z];
{
  g.node({ name: 'tracks_mix', parent: chamber });
  const A = (which, t0, x, z, yaw, mz = 1) => ['a', alphaShape(which), { at: inLayer(x, z, 0.0055), yaw, t0, mz }];
  const Mu = (t0, cx, cz, yaw, len, pitch = 0.012) => ['m', muonShape(), { at: inLayer(cx - Math.cos(rad(yaw)) * len / 2, cz - Math.sin(rad(yaw)) * len / 2, 0.0045), yaw, len, pitch, t0 }];
  const E = (i, t0, x, z, yaw, mz = 1) => ['e', electronShape(i), { at: inLayer(x, z, 0.006), yaw, t0, mz }];
  const plan = [
    A('rn222', 0.75, -0.125, 0.035, 22), Mu(1.1, 0.0, -0.035, -12, 0.30), E(1, 1.5, 0.055, 0.05, 150), A('po214', 2.6, 0.075, -0.07, 172), Mu(3.2, -0.03, 0.015, 62, 0.19, -0.01), E(2, 4.4, -0.115, -0.065, 35),
    A('po218', 5.1, 0.11, 0.045, -72, -1), A('rn222', 6.0, -0.04, -0.045, 105), Mu(7.1, 0.02, 0.06, 8, 0.285), E(3, 7.6, -0.02, -0.07, -20, -1), A('po214', 8.6, -0.14, 0.085, -18, -1), E(1, 9.4, 0.12, -0.03, 100, -1),
  ];
  plan.forEach(([, sh, o], i) => mistTrack('tracks_mix', 'tracks_mix', `mix_${i}`, sh, { ...o, fat: 1.8, end: LOOP }));
}
// each kind on its own (its step): a track that stays most of the loop, and others round it. In these steps the
// tracks stay longer than real ones do (the text says so).
{
  g.node({ name: 'tracks_alpha', parent: chamber });
  // the three ranges side by side: radon-222's 4.18 cm, polonium-218's 4.79 cm, polonium-214's 7.09 cm
  const set = [['rn222', [-0.03, 0.01], 20, 0.3, 5.2, 1], ['po214', [0.078, -0.03], 196, 1.4, 3.4, 1], ['po218', [-0.085, 0.072], -34, 3.0, 2.4, -1], ['rn222', [0.058, 0.078], 152, 5.0, 1.2, -1]];
  set.forEach(([which, [x, z], yaw, t0, hold, mz], i) => mistTrack('tracks_alpha', 'tracks_alpha', i ? `alpha_${i}` : 'alpha_hero', alphaShape(which), { at: inLayer(x, z, 0.0055), yaw, t0, hold, mz, stretch: 1.3, end: LOOP }));
  empty('label_alpha', chamber, [-0.03 + 0.0418 * Math.cos(rad(20)) / 2, 0.008, 0.01 + 0.0418 * Math.sin(rad(20)) / 2]);
}
{
  g.node({ name: 'tracks_muon', parent: chamber });
  const set = [[[0, 0], -15, 0.34, 0.3, 5.4], [[0.03, 0.035], 52, 0.2, 2.4, 2.2], [[-0.07, -0.02], -74, 0.17, 5.2, 1.2]];
  set.forEach(([[cx, cz], yaw, len, t0, hold], i) => mistTrack('tracks_muon', 'tracks_muon', i ? `muon_${i}` : 'muon_hero', muonShape(), { at: inLayer(cx - Math.cos(rad(yaw)) * len / 2, cz - Math.sin(rad(yaw)) * len / 2, 0.005), yaw, len, pitch: 0.01, t0, hold, stretch: 1.3, end: LOOP }));
  empty('label_muon', chamber, [-0.06, 0.008, 0.06 * Math.tan(rad(15))]);
}
{
  g.node({ name: 'tracks_electron', parent: chamber });
  const set = [[0, [-0.035, 0.0], 10, 0.3, 5.2, 1], [1, [0.07, 0.06], 200, 1.6, 3.0, 1], [2, [-0.09, -0.04], -40, 3.2, 2.2, 1], [3, [0.085, -0.045], 120, 5.2, 1.2, -1]];
  set.forEach(([shape, [x, z], yaw, t0, hold, mz], i) => mistTrack('tracks_electron', 'tracks_electron', i ? `electron_${i}` : 'electron_hero', electronShape(shape), { at: inLayer(x, z, 0.006), yaw, t0, hold, mz, stretch: 1.3, end: LOOP }));
  empty('label_electron', chamber, [-0.035, 0.008, 0.0]);
}

// ================================================================ the vapour falling from the felt (the vapour step)
// Small arrows that drift down from the felt to the plate, slowing as they near it, where they flatten into the
// layer: the model's picture of the vapour (the text says so). Six groups, a sixth of the way apart.
{
  const fall = g.node({ name: 'vapour', parent: chamber });
  const rnd = mulberry32(77), N = 6, PER = 6, D = 4.2, col = [...linRgb(0.80, 0.88, 1.0), 0.6];
  const yTop = TH - 0.024, yLow = 0.012, yAt = (u) => yTop - (yTop - yLow) * (1 - (1 - u) ** 1.6);
  for (let i = 0; i < N; i++) {
    const geo = new Geo();
    for (let k = 0; k < PER; k++) {
      // spread evenly over the floor, a different cell a group
      const cell = (i * 7 + k * 5) % 36, x = (((cell % 9) + 0.2 + rnd() * 0.6) / 9 - 0.5) * (TW - 0.05), z = ((Math.floor(cell / 9) + 0.2 + rnd() * 0.6) / 4 - 0.5) * (TD - 0.05), y = (rnd() - 0.5) * 0.03;
      for (const n of [[0, 0, 1], [1, 0, 0]]) arrowGeo(geo, [x, y + 0.012, z], [x, y - 0.006, z], 0.0022, col, n);
    }
    const name = `vap_${i}`, ph = (i + 0.5) / N, tw = (1 - ph) * D, pos = [], scl = [];
    g.node({ name, parent: fall, t: [0, yAt(ph), 0], mesh: mesh(name, geo, M.mist), extras: NOSHADOW });
    const sOf = (u) => Math.min(1, u / 0.07, (1 - u) / 0.16);
    for (let k = 0; k <= 16; k++) { const t = (k / 16) * D; if (Math.abs(t - tw) < 0.02) continue; const u = ((t / D) + ph) % 1; pos.push([t, 0, yAt(u), 0]); scl.push([t, 1, sOf(u), 1]); }
    if (tw > 0.02 && tw < D - 0.02) { pos.push([tw - 0.002, 0, yAt(1), 0], [tw, 0, yAt(0), 0]); scl.push([tw - 0.002, 1, 0, 1], [tw, 1, 0, 1]); }
    pos.sort((p, q) => p[0] - q[0]); scl.sort((p, q) => p[0] - q[0]);
    track('vapour', name, 'translation', pos); track('vapour', name, 'scale', scl);
  }
  empty('label_vapour', chamber, [-0.145, TH * 0.6, 0.02]);
}

// ================================================================ micro: along a track, magnified (not to scale)
// Molecules of air and of alcohol vapour as balls (dimmer the farther back); a fast charged particle crosses along x
// and knocks an electron out of some of the molecules near its path (ionise); each electron ends on another molecule;
// alcohol then condenses on the ions, positive and negative, and each carries a droplet (condense). Sizes, distances,
// times, the molecules' slow drift and the signs drawn on the ions are the model's own, chosen to be seen. A dark
// panel stands behind (the model's own: a viewer that draws a light page behind the model still shows the droplets).
const MICRO_LOOP = 6;
{
  const micro = g.node({ name: 'micro', t: [1.4, 0.1, 0] });
  const rnd = mulberry32(5150), X = 0.17, Y = 0.068, Z = 0.05;
  part('micro_panel', micro, darkPanel(1.3, 0.32, 0.02, -Z - 0.035).rotate(FACING), M.panel);
  const MM = {
    air: [0.45, 0.7, 1].map((k, i) => pbr(`air_molecule_${i}`, linRgb(0.33, 0.38, 0.48).map((c) => c * k), 0, 0.5)),
    vapour: [0.5, 1].map((k, i) => pbr(`alcohol_molecule_${i}`, linRgb(0.70, 0.56, 0.32).map((c) => c * k), 0, 0.45)),
    plus: pbr('positive_ion', HOT, 0, 0.4, { emissiveFactor: HOT.map((c) => c * 0.55) }),
    minus: pbr('negative_ion', COLD, 0, 0.4, { emissiveFactor: COLD.map((c) => c * 0.55) }),
    electron: unlit('electron', linRgb(0.62, 0.86, 1.0)),
  };
  const RA = 0.0038, RV = 0.0054, RI = 0.0050;
  // where the particle ionises: a molecule near its path (the positive ion), and the one its electron ends on
  const sites = [];
  for (let k = 0; k < 9; k++) {
    const x = -0.14 + k * 0.035 + (rnd() - 0.5) * 0.01, a = (k % 2 ? Math.PI : 0) + Math.PI / 2 + (rnd() - 0.5) * 1.1, r = 0.007 + rnd() * 0.008;
    const ion = [x, r * Math.sin(a), r * Math.cos(a) * 0.7], away = v3.add(ion, [(rnd() - 0.5) * 0.016, Math.sin(a) * (0.028 + rnd() * 0.008), Math.cos(a) * 0.012]);
    sites.push({ ion, away });
  }
  const refAir = [-0.13, -0.05, 0.02], refVap = [-0.05, -0.058, 0.03];
  const clear = (p, d) => sites.every((s) => v3.len(v3.sub(p, s.ion)) > d && v3.len(v3.sub(p, s.away)) > d) && v3.len(v3.sub(p, refAir)) > 0.018 && v3.len(v3.sub(p, refVap)) > 0.018 && Math.hypot(p[1], p[2]) > 0.007;
  const scatter = (n, d) => { const out = []; for (let i = 0; i < n * 6 && out.length < n; i++) { const p = [(rnd() - 0.5) * 2 * X, (rnd() - 0.5) * 2 * Y, (rnd() - 0.5) * 2 * Z]; if (clear(p, d) && out.every((q) => v3.len(v3.sub(p, q)) > 0.011)) out.push(p); } return out; };
  const air = scatter(112, 0.013), vap = scatter(38, 0.015);
  // by depth, each group drifting a little on its own way round
  const drift = (name, i) => {
    const A = 0.0035, ph = i * 2.1, keys = [];
    for (let k = 0; k <= 8; k++) { const a = ph + (k / 8) * TAU * (i % 2 ? -1 : 1); keys.push([MICRO_LOOP * k / 8, A * Math.cos(a) - A * Math.cos(ph), 0.7 * A * Math.sin(a) - 0.7 * A * Math.sin(ph), 0]); }
    for (const clip of ['ionise', 'condense']) track(clip, name, 'translation', keys);
  };
  [0, 1, 2].forEach((b) => { const set = air.filter((p) => Math.min(2, Math.floor((p[2] + Z) / (2 * Z / 3))) === b); balls(`micro_air_${b}`, micro, set, set.map(() => RA), MM.air[b]); drift(`micro_air_${b}`, b); });
  [0, 1].forEach((b) => { const set = vap.filter((p) => (p[2] > 0 ? 1 : 0) === b); balls(`micro_vapour_${b}`, micro, set, set.map(() => RV), MM.vapour[b]); drift(`micro_vapour_${b}`, b + 3); });
  g.node({ name: 'micro_air_ref', parent: micro, t: refAir, s: RA, mesh: ballOf(MM.air[2]), extras: NOSHADOW });
  g.node({ name: 'micro_vapour_ref', parent: micro, t: refVap, s: RV, mesh: ballOf(MM.vapour[1]), extras: NOSHADOW });
  // an ion: its ball, a glow round it and its sign, which faces the steps' cameras (+z, a little up)
  const ionMesh = (name, mat, rgb, plus) => {
    const body = new Geo().sphere([0, 0, 0], RI, 16, 10), glow = new Geo().glow([0, 0, 0], RI * 2.5, rgb, { shells: 4, seg: 12, rings: 7, core: 0.3, edge: 0.03, white: 0 });
    const sign = new Geo(), w = RI * 0.62, t = RI * 0.17, z = RI * 1.04;
    sign.poly([[-w, -t, z], [w, -t, z], [w, t, z], [-w, t, z]], [1, 1, 1, 1], [0, 0, 1]);
    if (plus) sign.poly([[-t, -w, z], [t, -w, z], [t, w, z], [-t, w, z]], [1, 1, 1, 1], [0, 0, 1]);
    sign.rotate(quat.axis([1, 0, 0], -rad(14))); glow.merge(sign);
    const f = grid(17); for (const geo of [body, glow]) for (let i = 0; i < geo.P.length; i++) geo.P[i] = f(geo.P[i]);
    return g.mesh(name, [{ geo: body.out(), material: mat }, { geo: glow.out({ unlit: true }), material: M.mist }]);
  };
  const ionPlus = ionMesh('ion_plus', MM.plus, HOT, true), ionMinus = ionMesh('ion_minus', MM.minus, COLD, false);
  // the particle (gone while `ionise` is not playing) and its short trail
  g.node({ name: 'micro_particle', parent: micro, t: [X + 0.06, 0, 0], s: 0, extras: NOSHADOW });
  { const p = new Geo(), trail = [[-0.11, 0, 0], [0, 0, 0]], warm = linRgb(1, 0.95, 0.82), n = 10;
    for (const side of [[0, 1, 0], [0, 0, 1]]) { const i0 = p.count; for (let k = 0; k <= n; k++) { const u = k / n, x = lerp(trail[0][0], 0, u), hw = 0.0012 + 0.0032 * u, a = 0.75 * u ** 1.6; p.vert(v3.add([x, 0, 0], v3.mul(side, -hw)), UP, [...warm, 0]); p.vert([x, 0, 0], UP, [...warm, a]); p.vert(v3.add([x, 0, 0], v3.mul(side, hw)), UP, [...warm, 0]); }
      for (let k = 0; k < n; k++) { const b = i0 + k * 3; p.I.push(b, b + 3, b + 1, b + 1, b + 3, b + 4, b + 1, b + 4, b + 2, b + 2, b + 4, b + 5); } }
    p.glow([0, 0, 0], 0.0105, warm, { shells: 5, seg: 14, rings: 8, core: 1, edge: 0.05, white: 0.9 });
    part('micro_particle_glow', 'micro_particle', p, M.mist, TRACK_Q); }
  const x0 = -X - 0.06, x1 = X + 0.06, tA = 0.5, tB = 3.0, tx = (x) => tA + (tB - tA) * (x - x0) / (x1 - x0), END = MICRO_LOOP;
  track('ionise', 'micro_particle', 'translation', [[0, x0, 0, 0], [tA, x0, 0, 0], [tB, x1, 0, 0], [END, x1, 0, 0]]);
  onOff('ionise', 'micro_particle', [[tA, tB]], END);
  // a faint line where the particle has been (the model's own mark, not something in the gas): it grows behind the
  // particle and stays until the loop starts again
  { const line = new Geo(), Lx = x1 - x0, warm = linRgb(1, 0.95, 0.82), hw = 0.0011;
    for (const side of [[0, 1, 0], [0, 0, 1]]) { const i0 = line.count; for (const x of [0, Lx]) { line.vert(v3.add([x, 0, 0], v3.mul(side, -hw)), UP, [...warm, 0]); line.vert([x, 0, 0], UP, [...warm, 0.3]); line.vert(v3.add([x, 0, 0], v3.mul(side, hw)), UP, [...warm, 0]); } line.I.push(i0, i0 + 3, i0 + 1, i0 + 1, i0 + 3, i0 + 4, i0 + 1, i0 + 4, i0 + 2, i0 + 2, i0 + 4, i0 + 5); }
    part('micro_path', micro, line, M.mist, TRACK_Q, { t: [x0, 0, 0], s: 0 });
    track('ionise', 'micro_path', 'scale', [[0, 0, 0, 0], [tA - 0.002, 0, 0, 0], [tA, 0.001, 1, 1], [tB, 1, 1, 1], [END - 0.45, 1, 1, 1], [END - 0.15, 1, 0, 0], [END, 1, 0, 0]]); }
  g.node({ name: 'micro_drops', parent: micro });
  // a droplet: clear in the middle and bright at its rim as the steps' cameras see it (they look along −z, a little
  // down), with a glint; drawn so and not with a clear material, which the stage cannot draw
  const dropMesh = (() => {
    const geo = new Geo(), seg = 28, rings = 16, V = v3.norm([0, Math.sin(rad(14)), Math.cos(rad(14))]), Hl = v3.norm([-0.45, 0.62, 0.64]);
    for (let j = 0; j <= rings; j++) { const th = (j / rings) * Math.PI; for (let s = 0; s <= seg; s++) { const a = (s / seg) * TAU, nn = [Math.sin(th) * Math.cos(a), Math.cos(th), Math.sin(th) * Math.sin(a)];
      const rim = (1 - Math.abs(v3.dot(nn, V))) ** 2.4, gl = Math.max(0, v3.dot(nn, Hl)) ** 42, al = Math.min(1, 0.045 + 0.72 * rim + 0.85 * gl);
      geo.vert(nn, nn, [lerp(MIST[0], 1, gl), lerp(MIST[1], 1, gl), 1, al]); } }
    for (let j = 0; j < rings; j++) for (let s = 0; s < seg; s++) { const a = j * (seg + 1) + s, b = a + seg + 1; if (j > 0) geo.I.push(a, a + 1, b); if (j < rings - 1) geo.I.push(a + 1, b + 1, b); }
    return mesh('droplet_clear', geo, M.mist, { q: 10 });
  })();
  sites.forEach((st, k) => {
    // where the particle passes: a neutral molecule until then, a positive ion after; its electron flies off to
    // another molecule, which becomes a negative ion. Before the loop starts again the two are molecules once more.
    const t = tx(st.ion[0]), back = END - 0.45, pop = (ta, tb) => [[0, 0, 0, 0], [ta, 0, 0, 0], [ta + 0.07, 1.3, 1.3, 1.3], [ta + 0.2, 1, 1, 1], [tb, 1, 1, 1], [tb + 0.3, 0, 0, 0], [END, 0, 0, 0]];
    const neutral = (name, at, until) => { g.node({ name, parent: micro, t: at, s: 0, mesh: ballOf(MM.air[2]), extras: NOSHADOW }); track('ionise', name, 'scale', [[0, RA, RA, RA], [until, RA, RA, RA], [until + 0.05, 0, 0, 0], [back + 0.1, 0, 0, 0], [back + 0.4, RA, RA, RA], [END, RA, RA, RA]]); };
    neutral(`micro_n_${k}`, st.ion, t); neutral(`micro_m_${k}`, st.away, t + 0.9);
    g.node({ name: `micro_ion_${k}`, parent: micro, t: st.ion, mesh: ionPlus, extras: NOSHADOW }); track('ionise', `micro_ion_${k}`, 'scale', pop(t, back));
    g.node({ name: `micro_neg_${k}`, parent: micro, t: st.away, mesh: ionMinus, extras: NOSHADOW }); track('ionise', `micro_neg_${k}`, 'scale', pop(t + 0.9, back));
    g.node({ name: `micro_e_${k}`, parent: micro, t: st.away, s: 0, mesh: ballOf(MM.electron), extras: NOSHADOW });
    onOff('ionise', `micro_e_${k}`, [[t, t + 0.9]], END, 0.0019);
    track('ionise', `micro_e_${k}`, 'translation', [[0, ...st.ion], ...glide(t, t + 0.9, st.ion, st.away), [END, ...st.away]]);
    // the droplets: alcohol condenses on both ions; a molecule of alcohol nearby is drawn going in
    for (const [j, c] of [[0, st.ion], [1, st.away]]) {
      const name = `micro_drop_${k}_${j}`, R = 0.0105 + 0.003 * ((k + j) % 3) / 2, t0 = 0.4 + 0.12 * k + 0.2 * j;
      g.node({ name, parent: 'micro_drops', t: c, s: R, mesh: dropMesh, extras: NOSHADOW });
      const keys = [[0, 0, 0, 0], [t0, 0, 0, 0]];
      for (let q = 1; q <= 6; q++) { const u = q / 6, r = R * (0.12 + 0.88 * (1 - (1 - u) ** 2)); keys.push([t0 + 2.4 * u, r, r, r]); }
      keys.push([5.4, R, R, R], [5.75, 0, 0, 0], [END, 0, 0, 0]);
      track('condense', name, 'scale', keys);
      const a = rnd() * TAU, from = v3.add(c, [Math.cos(a) * 0.03, Math.sin(a) * 0.026, (rnd() - 0.5) * 0.02]), mv = `micro_in_${k}_${j}`;
      g.node({ name: mv, parent: micro, t: from, s: RV, mesh: ballOf(MM.vapour[1]), extras: NOSHADOW });
      track('condense', mv, 'translation', [[0, ...from], ...glide(t0 + 0.2, t0 + 1.7, from, c), [END - 0.3, ...c], [END - 0.29, ...from], [END, ...from]]);
      track('condense', mv, 'scale', [[0, RV, RV, RV], [t0 + 1.3, RV, RV, RV], [t0 + 1.7, 0, 0, 0], [END - 0.25, 0, 0, 0], [END, RV, RV, RV]]);
    }
  });
  empty('label_m_particle', micro, [-X + 0.01, 0.013, 0]);
  empty('label_m_ion', micro, v3.add(sites[2].ion, [0, 0, RI]));
  empty('label_m_neg', micro, v3.add(sites[4].away, [0, 0, RI]));
  empty('label_m_air', micro, v3.add(refAir, [0, 0, RA]));
  empty('label_m_vapour', micro, v3.add(refVap, [0, 0, RV]));
  empty('label_m_drop', micro, v3.add(sites[3].ion, [0, 0.011, 0]));
}

// ================================================================ magnet: the chamber in a magnetic field
// The plate and its clear box inside one flat coil, whose field through the box points up; the tracks in the layer
// bend about it. The coil, its field's strength and the tracks' radii are the model's own (a picture of the rule, not
// of an instrument; a tabletop chamber has no magnet): the felt, the foam box and the lamp are left out.
{
  const mag = g.node({ name: 'magnet', t: [-1.4, 0, 0] });
  chamberPiece(mag, 'mag_', { tray: false, lamp: false, felt: false });
  // the coil: a ring of copper turns round the plate
  const r0 = 0.236, r1 = 0.278, yb = -0.034, yt = 0.002, turns = 7, prof = [[r0, yb], [r1, yb], [r1, yt]];
  for (let k = 0; k < turns; k++) { const ra = r1 - (r1 - r0) * k / turns, rb = r1 - (r1 - r0) * (k + 1) / turns; prof.push([ra - 0.0012, yt], [(ra + rb) / 2, yt - 0.0028], [rb + 0.0012, yt]); }
  prof.push([r0, yt], [r0, yb]);
  part('mag_coil', mag, sweep(new Geo(), prof, 72), M.copper, { lit: true });
  // the field: upright arrows through the box
  const arrows = new Geo();
  for (const [x, z] of [[-0.14, -0.085], [0, -0.085], [0.14, -0.085], [-0.14, 0.085], [0.14, 0.085]]) for (const n of [[0, 0, 1], [1, 0, 0]]) arrowGeo(arrows, [x, 0.012, z], [x, 0.2, z], 0.0032, [...AZURE, 0.6], n);
  part('mag_field', mag, arrows, M.mist);
  g.node({ name: 'tracks_magnet', parent: mag });
  const y = 0.006;
  // with the field up, a positive particle moving along +x turns toward +z and a negative one toward −z (v × B); the
  // negative one here has less momentum and bends more; the slow electron curls in as it loses energy
  const pos = arcPts([-0.166, y, 0.018], [1, 0, 0], UP, () => -0.34, 0.25), neg = arcPts([-0.166, y, -0.022], [1, 0, 0], UP, () => 0.22, 0.19);
  const spiral = arcPts([0.088, y, 0.05], [1, 0, 0], UP, (s) => 0.044 * Math.max(0.2, 1 - s / 0.30), 0.24);
  const o = { hold: 7.6, fade: 1.2, end: LOOP, fat: 1.25 };
  drawnPath('tracks_magnet', 'mag_pos', 'tracks_magnet', pos, UP, 'thin', { ...o, t0: 0.4, t1: 1.1, seg: 0.02 });
  drawnPath('tracks_magnet', 'mag_neg', 'tracks_magnet', neg, UP, 'thin', { ...o, t0: 0.4, t1: 0.95, seg: 0.02 });
  drawnPath('tracks_magnet', 'mag_spiral', 'tracks_magnet', spiral, UP, 'thin', { ...o, t0: 1.5, t1: 3.3, seg: 0.012 });
  empty('label_mag_pos', mag, pos[150]);
  empty('label_mag_neg', mag, neg[90]);
  empty('label_mag_spiral', mag, spiral[0]);
  empty('label_mag_field', mag, [-0.14, 0.2, 0.085]);
  empty('label_mag_coil', mag, [-0.1, yt, Math.sqrt(((r0 + r1) / 2) ** 2 - 0.01)]);
}

// ================================================================ wilson: C. T. R. Wilson's expansion chamber of 1912
// After his paper of 1912 (facts.md, item 60): a glass cylinder 16.5 cm across and 3.4 cm high, its floor glass
// blackened with Indian ink, on a brass plunger 10 cm high. Opening a valve to an evacuated vessel makes the floor
// drop; the cooled air is supersaturated for a moment and the tracks form. The housing round the plunger (cut open
// toward the viewer), the plunger's turned grooves and the source's holder are the model's own; the drop (8 mm) is
// worked from the paper's final volume and the ratio 1.25-1.38.
const WIL_LOOP = 6, DROP_MM = 0.008;
{
  const wil = g.node({ name: 'wilson', t: [0, 0, 1.4] });
  const R = 0.0825, H = 0.034;
  // the glass: the wall with two glints, the roof, their rims as lines
  const glint = (a, at, w) => Math.exp(-((((a - at + Math.PI * 3) % TAU - Math.PI) / w) ** 2));
  const wallCol = (a) => { const k = Math.min(1, 0.9 * glint(a, rad(62), 0.07) + 0.55 * glint(a, rad(150), 0.05) + 0.3 * glint(a, rad(292), 0.09)); return [lerp(GLASS[0], 0.75, k), lerp(GLASS[1], 0.88, k), lerp(GLASS[2], 1, k), 0.045 + 0.3 * k]; };
  const glassGeo = sweep(new Geo(), [[R, 0], [R, H]], 96, { col: wallCol });
  { const i0 = glassGeo.count, c = [...GLASS, 0.04]; glassGeo.vert([0, H, 0], UP, c); for (let s = 0; s <= 48; s++) { const a = (s / 48) * TAU; glassGeo.vert([R * Math.cos(a), H, R * Math.sin(a)], UP, c); } for (let s = 0; s < 48; s++) glassGeo.I.push(i0, i0 + 2 + s, i0 + 1 + s); }
  part('wil_wall', wil, glassGeo, M.glass);
  const rims = new Geo(); for (const y of [H, 0.0006]) sweep(rims, [[R + 0.0013, y], [R - 0.0013, y]], 72);
  part('wil_rim', wil, rims, M.edge);
  // the moving part: the blackened floor on the brass plunger
  g.node({ name: 'wil_piston', parent: wil });
  { const floor = new Geo(), rf = R - 0.0012, ink = (r) => { const k = 0.0045 + 0.012 * (r / rf) ** 3; return [k, k, k * 1.15, 1]; };
    const i0 = floor.vert([0, -0.0004, 0], UP, ink(0));
    for (const r of [rf * 0.6, rf]) for (let s = 0; s < 48; s++) { const a = (s / 48) * TAU; floor.vert([r * Math.cos(a), -0.0004, r * Math.sin(a)], UP, ink(r)); }
    for (let s = 0; s < 48; s++) { const a = i0 + 1 + s, b = i0 + 1 + (s + 1) % 48; floor.I.push(i0, b, a, a, b, a + 48, b, b + 48, a + 48); }
    part('wil_floor', 'wil_piston', floor, M.black); }
  { const rp = R - 0.004, prof = [[0.0001, -0.1], [rp, -0.1]];
    for (const y of [-0.074, -0.05, -0.026]) prof.push([rp, y - 0.004], [rp - 0.0035, y - 0.002], [rp - 0.0035, y + 0.002], [rp, y + 0.004]);
    prof.push([rp, -0.007], [R - 0.0014, -0.005], [R - 0.0014, -0.0008], [0.0001, -0.0008]);
    part('wil_plunger', 'wil_piston', sweep(new Geo(), prof, 64), M.brass, { lit: true }); }
  // the housing the plunger slides in, cut open toward the viewer, on its base
  { const house = new Geo(), a0 = rad(184), a1 = rad(398), ri = R + 0.0015, ro = R + 0.013, yb = -0.132, yt = -0.004, rect = [[ri, yb], [ro, yb], [ro, yt], [ri, yt], [ri, yb]];
    sweep(house, rect, 56, { a0, a1 });
    for (const [a, flip] of [[a0, false], [a1, true]]) { const q = rect.slice(0, 4).map(([r, yy]) => [r * Math.cos(a), yy, r * Math.sin(a)]); house.poly(flip ? q.reverse() : q); }
    sweep(house, [[0.0001, yb - 0.012], [ro + 0.008, yb - 0.012], [ro + 0.008, yb], [0.0001, yb]], 64);
    part('wil_house', wil, house, M.gunmetal, { lit: true }); }
  // the clip: up (compressed), a sudden drop, tracks, back up slowly
  track('expand', 'wil_piston', 'translation', [[0, 0, DROP_MM, 0], [1.0, 0, DROP_MM, 0], [1.06, 0, 0, 0], [3.9, 0, 0, 0], [5.5, 0, DROP_MM, 0], [WIL_LOOP, 0, DROP_MM, 0]]);
  // alpha tracks fanning out from a source near the wall, and one thin track of a fast electron (a beta ray)
  g.node({ name: 'wil_tracks', parent: wil });
  const src = [-R + 0.011, 0.013, 0.008], rnd = mulberry32(1912), o = { hold: 3.7, fade: 0.9, end: WIL_LOOP };
  { const holder = new Geo().sphere(src, 0.0024, 12, 8).merge(new Geo().tubeX(-R + 0.0005, src[0], 0.0011, 0.0011, 8).translate([0, src[1], src[2]]));
    part('wil_source', wil, holder, M.brass, { lit: true, q: 17 }); }
  const sh = alphaShape('po218');
  for (let k = 0; k < 7; k++) {
    const yaw = -48 + k * 16 + (rnd() - 0.5) * 6, L = 0.043 + rnd() * 0.018, ts = 1.1 + rnd() * 0.5;
    g.node({ name: `wil_a${k}`, parent: 'wil_tracks', t: v3.add(src, [0.003 * Math.cos(rad(yaw)), 0, 0.003 * Math.sin(rad(yaw))]), r: quat.mul(quat.axis(UP, -rad(yaw)), quat.axis([0, 0, 1], (rnd() - 0.5) * 0.06)), s: 0, mesh: sh.core, extras: NOSHADOW });
    stroke('expand', `wil_a${k}`, { sx: L / sh.L, ts, te: ts + 0.07, ...o });
  }
  { const pts = [[0, 0, 0]], n = 46; let ang = 0; for (let k = 1; k <= n; k++) { ang += (rnd() - 0.5) * 0.1 + (rnd() < 0.06 ? (rnd() - 0.5) * 0.5 : 0); const p = pts[k - 1]; pts.push([p[0] + 0.002 * Math.cos(ang), 0, p[2] + 0.002 * Math.sin(ang)]); }
    g.node({ name: 'wil_b', parent: 'wil_tracks', t: [0.018, 0.013, 0.062], r: quat.axis(UP, rad(72)), s: 0, mesh: mesh('trk_beta', coreGeo(pts, KINDS.thin, 1913), M.mist, TRACK_Q), extras: NOSHADOW });
    stroke('expand', 'wil_b', { ts: 1.25, te: 1.4, ...o }); }
  empty('label_wil_glass', wil, [R * Math.cos(rad(170)), H, R * Math.sin(rad(170))]);
  empty('label_wil_plunger', wil, [(R - 0.004) * Math.cos(rad(176)), -0.062, (R - 0.004) * Math.sin(rad(176))]);
  empty('label_wil_source', wil, src);
  empty('label_wil_floor', wil, [-0.052, 0.001, 0.036]);
}

// ================================================================ the upright chambers of 1932 and 1937
// After Anderson's Nobel lecture (facts.md, items 63 to 65): a chamber 17 × 17 × 3 cm standing upright, looked at
// through its face, in a magnet's field into the picture, with a plate across it. The chamber's back is black, as
// the photographs' is. The frame, the coil behind it (a ring of turns round the field's axis, drawn plain) and the
// marks for the field are the model's own.
function uprightChamber(root, prefix, plate, plateMat, fieldMarks) {
  const A = 0.17, D = 0.03, P = (s) => `${prefix}${s}`, f = 0.008;
  // the coil first: behind the chamber, its axis toward the viewer
  const r0 = 0.122, r1 = 0.146, zb = -0.075, zf = -0.022, turns = 5, prof = [[r0, zb], [r1, zb], [r1, zf]];
  for (let k = 0; k < turns; k++) { const ra = r1 - (r1 - r0) * k / turns, rb = r1 - (r1 - r0) * (k + 1) / turns; prof.push([ra - 0.0012, zf], [(ra + rb) / 2, zf - 0.003], [rb + 0.0012, zf]); }
  prof.push([r0, zf], [r0, zb]);
  part(P('coil'), root, sweep(new Geo(), prof, 72).rotate(quat.axis([1, 0, 0], Math.PI / 2)), M.copperFar, { lit: true });
  // the back, black; the frame round the gas; the glass in front
  const back = new Geo(), bz = -D / 2, ink = (x, y) => { const k = 0.0035 + 0.011 * Math.max(0, 1 - (x * x + y * y) / 0.012); return [k, k, k * 1.2, 1]; };
  { const n = 6, i0 = back.count; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = lerp(-A / 2, A / 2, i / n), y = lerp(-A / 2, A / 2, j / n); back.vert([x, y, bz], [0, 0, 1], ink(x, y)); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = i0 + j * (n + 1) + i, b = a + n + 1; back.I.push(a, a + 1, b, a + 1, b + 1, b); } }
  part(P('back'), root, back, M.black);
  const frame = new Geo();
  for (const s of [-1, 1]) frame.chamferBox([s * (A / 2 + f / 2), 0, 0], [f, A + 2 * f, D + 0.008], 0.0012).chamferBox([0, s * (A / 2 + f / 2), 0], [A, f, D + 0.008], 0.0012);
  part(P('frame'), root, frame, M.gunmetal, { lit: true });
  const glass = new Geo(), gz = D / 2, lo = [...GLASS, 0.03], hi = [...GLASS, 0.085];
  glass.poly([[-A / 2, -A / 2, gz], [A / 2, -A / 2, gz], [A / 2, A / 2, gz], [-A / 2, A / 2, gz]], [lo, lo, lo, hi], [0, 0, 1]);
  part(P('glass'), root, glass, M.glass);
  part(P('glass_edge'), root, boxEdges(new Geo(), [0, 0, gz], [A, A, 0.0016], 0.0016), M.edge);
  part(P('plate'), root, new Geo().chamferBox([0, 0, 0], [A, plate, D - 0.001], Math.min(0.001, plate / 5)), plateMat, { lit: true });
  // the field into the picture: a cross in a circle, where the tracks leave room
  const marks = new Geo(), z = D / 2 + 0.0025, col = [...AZURE, 0.75];
  for (const [x, y] of fieldMarks) {
    const r = 0.0055, n = 28, i0 = marks.count, t = 0.0009;
    for (let k = 0; k <= n; k++) { const a = (k / n) * TAU; marks.vert([x + r * Math.cos(a), y + r * Math.sin(a), z], [0, 0, 1], col); marks.vert([x + (r - t) * Math.cos(a), y + (r - t) * Math.sin(a), z], [0, 0, 1], col); }
    for (let k = 0; k < n; k++) { const b = i0 + k * 2; marks.I.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
    const c = 0.0034, w = 0.00045;
    marks.poly([[x - c - w, y - c + w, z], [x - c + w, y - c - w, z], [x + c + w, y + c - w, z], [x + c - w, y + c + w, z]], col, [0, 0, 1]);
    marks.poly([[x + c - w, y - c - w, z], [x + c + w, y - c + w, z], [x - c + w, y + c + w, z], [x - c - w, y + c - w, z]], col, [0, 0, 1]);
  }
  part(P('field'), root, marks, M.mist);
  return { A, D };
}
const OUT = [0, 0, 1];                                   // toward the viewer of an upright chamber

// ---------------------------------------------------------------- anderson: the positron, 1932
// The photograph, drawn (facts.md, item 65): field 15 000 gauss (1.5 T) into the picture; a lead plate 6 mm thick; a
// positron comes up from below with 63 MeV (radius about 14 cm) and leaves the plate with 23 MeV (about 5.1 cm),
// bending to the viewer's left. Where the track enters and how long it is above the plate (over 5 cm, as Anderson
// says) are the model's.
const AND_LOOP = 7;
{
  const and = g.node({ name: 'anderson', t: [1.4, 0.12, 1.4] });
  uprightChamber(and, 'and_', 0.006, M.lead, [[-0.07, 0.07], [0.062, 0.06], [-0.062, -0.06], [0.062, -0.06]]);
  // turning about +z by a positive angle turns "up" into "left": B into the picture, positive charge, v × B to the left
  // it enters at the bottom, left of the middle (so that the label of the part above the plate has room to its right),
  // heading up and a little to the right, and is going nearly straight up at the plate
  const below = arcPts([-0.036, -0.0845, 0], [0.4695, 0.8829, 0], OUT, () => 0.14, 0.11).filter((p) => p[1] < -0.0032);
  const p1 = below[below.length - 1], d1 = v3.norm(v3.sub(p1, below[below.length - 2]));
  const above = arcPts(v3.add(p1, v3.mul(d1, (0.0032 - p1[1]) / d1[1])), d1, OUT, () => 0.051, 0.062);
  const o = { hold: 5.6, fade: 1.0, end: AND_LOOP };
  drawnPath('positron', 'and_below', and, below, OUT, 'thin', { ...o, t0: 0.5, t1: 1.5 });
  drawnPath('positron', 'and_above', and, above, OUT, 'thin', { ...o, t0: 1.56, t1: 2.25, seg: 0.01 });
  empty('label_and_plate', and, [-0.08, 0.003, 0.016]);
  empty('label_and_below', and, v3.add(below[Math.floor(below.length * 0.42)], [0, 0, 0.002]));
  empty('label_and_above', and, v3.add(above[Math.floor(above.length * 0.88)], [0, 0, 0.002]));
  empty('label_and_field', and, [-0.062, -0.06, 0.018]);
}

// ---------------------------------------------------------------- nedd: the muon, 1937
// After Neddermeyer and Anderson (facts.md, items 69 to 74): a platinum plate 1 cm thick across the chamber. Two kinds
// of particle: shower particles, absorbed in the plate, and single particles that lose little of their energy in it.
// The two events and their curvatures are the model's pictures of the two groups, not tracks from their photographs:
// a shower of four from above, of which one comes out of the plate, slow and curling; and one particle that goes
// through and bends only a little more below.
const NED_LOOP = 9;
{
  const ned = g.node({ name: 'nedd', t: [-1.4, 0.12, 1.4] });
  uprightChamber(ned, 'ned_', 0.01, M.platinum, [[-0.02, 0.062], [-0.012, -0.062], [0.064, -0.06]]);
  const o = { hold: 7.5, fade: 1.0, end: NED_LOOP }, top = 0.0845, face = 0.0052;
  const inFrom = (x, dx, r) => arcPts([x, top, 0], [dx, -1, 0], OUT, () => r, 0.12).filter((p) => p[1] > face && Math.abs(p[0]) < 0.084);
  // event 1: a shower from above, spreading from one point over the chamber; the plate takes nearly all of it
  [[0.060, -0.02, 0.5], [0.052, -0.14, -0.26], [0.043, -0.25, 0.2], [0.034, -0.36, -0.34]].forEach(([x, dx, r], k) => drawnPath('penetrate', `ned_s${k}`, ned, inFrom(x, dx, r), OUT, 'thin', { ...o, t0: 0.3, t1: 0.95, dot: k === 1 }));
  const sh3 = inFrom(0.034, -0.36, -0.34);   // the shower's track farthest to the left, for its label
  drawnPath('penetrate', 'ned_out', ned, arcPts([0.03, -face, 0], [-0.3, -1, 0], OUT, (s) => 0.03 * Math.max(0.35, 1 - s / 0.07), 0.05), OUT, 'thin', { ...o, t0: 1.0, t1: 1.5, seg: 0.008, dot: false });
  // event 2: a single particle that crosses the plate and loses little
  const m1 = inFrom(-0.072, -0.03, 0.6), e1 = m1[m1.length - 1], d1 = v3.norm(v3.sub(e1, m1[m1.length - 2]));
  const m2 = arcPts(v3.add(e1, v3.mul(d1, (-face - e1[1]) / d1[1])), d1, OUT, () => 0.5, 0.12).filter((p) => p[1] > -top);
  drawnPath('penetrate', 'ned_m1', ned, m1, OUT, 'thin', { ...o, t0: 3.0, t1: 3.6 });
  drawnPath('penetrate', 'ned_m2', ned, m2, OUT, 'thin', { ...o, t0: 3.68, t1: 4.28 });
  empty('label_ned_plate', ned, [-0.08, 0.005, 0.016]);
  empty('label_ned_shower', ned, v3.add(sh3[Math.floor(sh3.length * 0.8)], [0, 0, 0.002]));
  empty('label_ned_single', ned, v3.add(m2[Math.floor(m2.length * 0.5)], [0, 0, 0.002]));
}

// ================================================================ compare: a cloud chamber and a bubble chamber
// Side by side, schematic: droplets of liquid in a gas (cloud chamber) and bubbles of vapour in a liquid (bubble
// chamber), each drawn along the path as the particle goes. The bubble chamber's track also shows an interaction in
// the liquid, which is far denser. The two vessels, the tracks and the dark panel behind are the model's own picture.
// The bubble chamber stands on the left: its label is the longer one, and a label's words run to the right of its mark.
const CMP_LOOP = 7;
{
  const cmp = g.node({ name: 'compare', t: [0, 0.1, -1.4] });
  const R = 0.05, H = 0.15, XL = -0.058, XG = 0.058, rnd = mulberry32(1952), TILT = quat.axis([1, 0, 0], -Math.PI / 2);
  part('cmp_panel', cmp, darkPanel(1.1, 0.25, 0.02, -R - 0.03).rotate(FACING), M.panel);
  const liquid = pbr('liquid', [...linRgb(0.30, 0.52, 0.80), 0.32], 0, 0.1, { ...BLEND, ...BOTH });
  const bubbleRim = (() => {
    // a bubble: a ball, clear in the middle and bright at its rim as the step's camera sees it
    const geo = new Geo(), seg = 12, rings = 8, V = v3.norm([0, 0.24, 0.97]);
    for (let j = 0; j <= rings; j++) { const th = (j / rings) * Math.PI; for (let s = 0; s <= seg; s++) { const a = (s / seg) * TAU, nn = [Math.sin(th) * Math.cos(a), Math.cos(th), Math.sin(th) * Math.sin(a)]; geo.vert(nn, nn, [0.86, 0.94, 1, Math.min(1, 0.16 + 0.84 * (1 - Math.abs(v3.dot(nn, V))) ** 1.6)]); } }
    for (let j = 0; j < rings; j++) for (let s = 0; s < seg; s++) { const a = j * (seg + 1) + s, b = a + seg + 1; if (j > 0) geo.I.push(a, a + 1, b); if (j < rings - 1) geo.I.push(a + 1, b + 1, b); }
    return mesh('bubble', geo, M.mist, { q: 10 });
  })();
  for (const [x, name, wet] of [[XG, 'cmp_gas', false], [XL, 'cmp_liquid', true]]) {
    if (wet) {
      const geo = new Geo().lathe([[R, -H / 2], [R, H / 2]], 40).rotate(TILT).translate([x, 0, 0]);
      geo.merge(new Geo().disc(R, 0, 40, null).rotate(TILT).translate([x, H / 2, 0]));
      part(name, cmp, geo, liquid, { lit: true });
    } else {
      const geo = sweep(new Geo(), [[R, -H / 2], [R, H / 2]], 48, { col: [...GLASS, 0.06] }).translate([x, 0, 0]);
      part(name, cmp, geo, M.glass);
    }
    const rim = new Geo(); for (const y of [-H / 2, H / 2]) sweep(rim, [[R + 0.001, y], [R - 0.001, y]], 48);
    part(`${name}_rim`, cmp, rim.translate([x, 0, 0]), M.edge);
  }
  // the pieces of a track appear one after the other from t0 to t1, and go together
  const pieces = (name, pts, radii, mesh0, t0, t1, n) => {
    const per = Math.ceil(pts.length / n);
    for (let i = 0; i < n; i++) {
      const P = pts.slice(i * per, (i + 1) * per), Rr = radii.slice(i * per, (i + 1) * per); if (!P.length) continue;
      g.node({ name: `${name}_${i}`, parent: cmp, mesh: mesh0, extras: NOSHADOW, instances: { translation: Float32Array.from(P.flat().map((v) => r4(v))), scale: Float32Array.from(Rr.flatMap((r) => [r, r, r]).map((v) => r4(v * 10) / 10)) } });
      const ts = t0 + (t1 - t0) * i / n;
      track('compare', `${name}_${i}`, 'scale', [[0, 0, 0, 0], [ts, 0, 0, 0], [ts + 0.004, 1, 1, 1], [6.3, 1, 1, 1], [6.304, 0, 0, 0], [CMP_LOOP, 0, 0, 0]]);
    }
  };
  // the cloud chamber's track: fine droplets
  const gasPts = arcPts([XG - 0.025, 0.066, 0.0], [0.35, -1, 0.1], [0, 0, 1], () => 0.5, 0.136, 0.0016);
  const drops = [], dropR = [];
  for (const p of gasPts) for (let k = 0; k < 2; k++) { drops.push(v3.add(p, [(rnd() + rnd() - 1) * 0.0022, (rnd() - 0.5) * 0.0016, (rnd() + rnd() - 1) * 0.0022])); dropR.push(0.0006 + rnd() ** 2 * 0.0008); }
  pieces('cmp_drops', drops, dropR, ballOf(M.drop), 0.5, 1.7, 10);
  // the bubble chamber's track: bubbles, and an interaction that sends out two more tracks
  const liqA = arcPts([XL - 0.025, 0.066, 0.0], [0.35, -1, 0.1], [0, 0, 1], () => 0.5, 0.07, 0.0034);
  const v = liqA[liqA.length - 1], d = v3.norm(v3.sub(v, liqA[liqA.length - 2]));
  const liqB = arcPts(v, quat.rotate(quat.axis([0, 0, 1], 0.45), d), [0, 0, 1], () => 0.12, 0.06, 0.0034).slice(1);
  const liqC = arcPts(v, quat.rotate(quat.axis([0, 0, 1], -0.5), d), [0, 0, 1], () => -0.09, 0.06, 0.0034).slice(1);
  const inside = (p) => Math.hypot(p[0] - XL, p[2]) < R - 0.004 && Math.abs(p[1]) < H / 2 - 0.004, bubR = (P) => P.map(() => 0.0015 + rnd() * 0.0007);
  const A = liqA.filter(inside), B = liqB.filter(inside), C = liqC.filter(inside);
  pieces('cmp_bub_a', A, bubR(A), bubbleRim, 0.5, 1.12, 5); pieces('cmp_bub_b', B, bubR(B), bubbleRim, 1.12, 1.7, 4); pieces('cmp_bub_c', C, bubR(C), bubbleRim, 1.12, 1.7, 4);
  empty('label_cmp_gas', cmp, [XG - R * 0.97, H / 2 - 0.004, R * 0.25]);
  empty('label_cmp_liquid', cmp, [XL - R * 0.97, H / 2 - 0.03, R * 0.25]);
  empty('label_cmp_drops', cmp, gasPts[Math.floor(gasPts.length * 0.62)]);
  empty('label_cmp_bubbles', cmp, v);
}

// ---------------------------------------------------------------- what the model spends and draws (stats.json)
const statsOf = ({ glb, json, compressed, raw, spend, steps, toggle }) => {
  let tris = 0, drawn = 0;
  const meshTris = json.meshes.map((m) => m.primitives.reduce((a, p) => a + json.accessors[p.indices].count / 3, 0));
  const count = (n) => (n.extensions?.EXT_mesh_gpu_instancing ? json.accessors[n.extensions.EXT_mesh_gpu_instancing.attributes.TRANSLATION].count : 1);
  for (const n of json.nodes) { if (n.mesh == null) continue; tris += meshTris[n.mesh] * count(n); drawn++; }
  const parentOf = new Map(); json.nodes.forEach((n, i) => { for (const c of n.children || []) parentOf.set(c, i); });
  const toggled = new Set(toggle);
  const perStep = Object.fromEntries(steps.map((s) => {
    let t = 0;
    json.nodes.forEach((n, i) => {
      if (n.mesh == null) return;
      for (let k = i; k != null; k = parentOf.get(k)) { const nm = json.nodes[k].name; if (toggled.has(nm) && !s.show.includes(nm)) return; }
      t += meshTris[n.mesh] * count(n);
    });
    return [s.id, Math.round(t)];
  }));
  const kb = (v) => Math.round(v / 102.4) / 10;
  return {
    bytes: glb.length, sha256: createHash('sha256').update(glb).digest('hex'), rawBufferBytes: raw,
    spendKB: Object.fromEntries(Object.entries(spend).map(([k, v]) => [k, kb(v)])),
    nodes: json.nodes.length, nodesWithMesh: drawn, meshes: json.meshes.length, materials: json.materials.length, textures: (json.textures || []).length,
    clips: json.animations.map((a) => `${a.name}:${a.channels.length}`), trianglesIfAllShown: Math.round(tris), trianglesByStep: perStep, meshoptViews: compressed,
    extensionsUsed: json.extensionsUsed, extensionsRequired: json.extensionsRequired || [],
    steps: steps.length, toggled: toggle.length,
  };
};
return { clips, anchors, stats: statsOf };
}
