// The escape of dalitz-plot's scene spec (scene.yaml, part `world`, form gltf-builder): the whole model. Pieces, each
// under its own node, upright in the plane z = 0 and looked at from the front (+z), in metres:
//
//   two, star   a parent at rest and its daughters' momenta as arrows, to scale (1.6 m for 1 GeV/c): two daughters
//               (D_s+ → φ π+, the same length in every decay) and three (D_s+ → K+ K− π+, another set each decay)
//   closed, tri, flat
//               the three momenta of one decay head to tail (a closed triangle), or from the parent (on the edge they
//               lie on one line); tri and flat follow a point that moves on the plot
//   ds          the Dalitz plot of D_s+ → K+ K− π+ (1 m for 1 GeV²): its card, frame, axes and numbers, its edge, the
//               six lines of the pair masses' ranges, computed decays without and with the φ(1020)
//   band, s0, s1, s2, i0, i1
//               plots of D0 → K0S π+ π− with computed decays through short-lived particles of the model's own (800 MeV,
//               50 MeV, after the A1 notes): one in each pair; spin 0, 1 and 2; two whose amplitudes add
//   lhcb15, lhcb19
//               the Dalitz plots LHCb published for Λb0 → J/ψ p K− (2015, 2019), as pictures (CC BY 4.0, figures/)
//
// What is computed (lib/kin.mjs, lib/samples.mjs, from the PDG 2026 masses in lib/pdg2026.mjs): every arrow's length
// and direction, every edge, line, touching point and curve, every computed decay (seeded). What is the model's own
// (facts.md): the scales, the sample sizes and seeds, the toy particles' masses, widths and sizes, the colours, the
// orientation of each decay in space, the paths the moving points take and the times.
//
// Light: everything is unlit, flat colours on the model's black (scienced.stage). Each plot stands on a dark card of
// its own, so that a viewer without the stage reader (cream page) still shows the plot on dark.
//
//   build(g, ctx) → { clips, anchors, stats }
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Geo, v3, quat, linRgb, TAU } from '../lib/scienced/shapes.mjs';
import { runs, widthOf } from './lib/font5x7.mjs';
import { M, WIDTH } from './lib/pdg2026.mjs';
import * as K from './lib/kin.mjs';
import * as S from './lib/samples.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));

// ---------------------------------------------------------------- the decays and the model's choices
export const DS = { M: M.Ds, m: [M.K, M.K, M.pi] };          // 1 = K+, 2 = K−, 3 = π+: x = m²(K+K−), y = m²(K−π+)
export const D0 = { M: M.D0, m: [M.pi, M.pi, M.KS] };        // 1 = π+, 2 = π−, 3 = K0S: x = m²(π+π−), y = m²(π−K0S)
export const LB = { M: M.Lb, m: [M.K, M.p, M.Jpsi] };        // 1 = K−, 2 = p, 3 = J/ψ: x = m²(K−p), y = m²(J/ψ p)
export const TOY = { mR: 0.8, G: 0.05 };                     // GeV: the A1 notes' toy particle (checks/compute_numbers.py, TOY)
export const TOY2 = { mR: 1.0, G: 0.05 };                    // GeV: a second one, in π− K0S, for the crossing (this model's)
export const PHI = { mR: M.phi, G: WIDTH.phi, J: 1 };
export const SAMPLES = {                                     // [count, seed]
  flat: [3000, 11], phi: [1500, 12],
  band12: [1000, 21], band23: [1000, 22], band13: [1000, 23],
  spin0: [1500, 30], spin1: [1500, 31], spin2: [1500, 32],
  same: [2500, 40], opposite: [2500, 41],
  star: [8, 50],
};
export const ARROW = 1.6;                                    // metres for 1 GeV/c
/** The two spin-0 amplitudes of the crossing: each c = mR Γ, so that |c BW| is 1 at its own peak; `phase` between them. */
export const crossing = (phase) => [{ pair: '12', ...TOY, c: TOY.mR * TOY.G, phase: 0 }, { pair: '23', ...TOY2, c: TOY2.mR * TOY2.G, phase }];

export function samples() {
  const f = (k) => SAMPLES[k];
  const out = {
    flat: S.flat(DS.M, DS.m, ...f('flat')),
    phi: S.resonance(DS.M, DS.m, PHI, ...f('phi')),
    band12: S.resonance(D0.M, D0.m, { ...TOY, J: 0, pair: '12' }, ...f('band12')),
    band23: S.resonance(D0.M, D0.m, { ...TOY, J: 0, pair: '23' }, ...f('band23')),
    band13: S.resonance(D0.M, D0.m, { ...TOY, J: 0, pair: '13' }, ...f('band13')),
  };
  for (const J of [0, 1, 2]) out[`spin${J}`] = S.resonance(D0.M, D0.m, { ...TOY, J }, ...f(`spin${J}`));
  out.same = S.twoAmplitudes(D0.M, D0.m, crossing(0), ...f('same'));
  out.opposite = S.twoAmplitudes(D0.M, D0.m, crossing(Math.PI), ...f('opposite'));
  return out;
}

export async function build(g) {
const anchors = [];
const NOSHADOW = { castShadow: false };
const r6 = (v) => Math.round(v * 1e6) / 1e6;

// ---------------------------------------------------------------- materials (unlit, vertex colours)
const unlit = (name, rgba, more = {}) => g.material({
  name, pbrMetallicRoughness: { baseColorFactor: rgba.length === 4 ? rgba : [...rgba, 1], metallicFactor: 0, roughnessFactor: 1 },
  extensions: { KHR_materials_unlit: {} }, ...more,
});
const BOTH = { doubleSided: true };
const FLAT = unlit('flat', [1, 1, 1, 1], BOTH);
const mesh = (name, geo, material = FLAT) => g.mesh(name, [{ geo: geo.out({ unlit: true }), material }]);
const empty = (name, parent, t) => { anchors.push(name); return g.node({ name, parent, t: t.map(r6) }); };
const node = (name, parent, more = {}) => g.node({ name, parent, ...more });

// colours (linear): each daughter its own; the edge; computed decays; the card, the frame, the numbers
const C = {
  kp: linRgb(0.98, 0.58, 0.20), km: linRgb(0.86, 0.36, 0.72), pi: linRgb(0.30, 0.68, 1.0), phi: linRgb(0.55, 0.85, 0.45),
  parent: linRgb(0.92, 0.92, 0.88), edge: linRgb(0.34, 0.80, 1.0), dot: linRgb(1.0, 0.74, 0.30), card: linRgb(0.028, 0.032, 0.040),
  frame: linRgb(0.46, 0.50, 0.56), text: linRgb(0.70, 0.74, 0.80), limit: linRgb(0.62, 0.62, 0.66), mark: linRgb(1.0, 0.95, 0.80),
  b12: linRgb(1.0, 0.74, 0.30), b23: linRgb(0.40, 0.80, 1.0), b13: linRgb(0.86, 0.50, 0.95), zero: linRgb(1.0, 0.36, 0.30),
};
const A = (c, a = 1) => [...c, a];

// ---------------------------------------------------------------- geometry in a piece's own plane (z toward the viewer)
const rect = (geo, x0, y0, x1, y1, z, col) => geo.poly([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], col, [0, 0, 1]);
/** A line `w` wide through `pts`; closed joins its ends. */
const stroke = (geo, pts, w, col, z = 0, closed = false) => {
  const n = pts.length, i0 = geo.count, at = (k) => pts[closed ? (k + n) % n : Math.max(0, Math.min(n - 1, k))];
  const count = closed ? n + 1 : n;
  for (let k = 0; k < count; k++) {
    const a = at(k - 1), b = at(k + 1), p = at(k);
    const d = v3.norm([b[0] - a[0], b[1] - a[1], 0]), nn = [-d[1] * w / 2, d[0] * w / 2];
    geo.vert([p[0] - nn[0], p[1] - nn[1], z], [0, 0, 1], col); geo.vert([p[0] + nn[0], p[1] + nn[1], z], [0, 0, 1], col);
  }
  for (let k = 0; k < count - 1; k++) { const a = i0 + k * 2; geo.I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  return geo;
};
const dashed = (geo, p0, p1, w, col, z, dash, gap) => {
  const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), d = [(p1[0] - p0[0]) / L, (p1[1] - p0[1]) / L];
  for (let s = 0; s < L; s += dash + gap) { const e = Math.min(L, s + dash); stroke(geo, [[p0[0] + d[0] * s, p0[1] + d[1] * s], [p0[0] + d[0] * e, p0[1] + d[1] * e]], w, col, z); }
  return geo;
};
const ring = (geo, [x, y], r0, r1, col, z, n = 32) => {
  const i0 = geo.count;
  for (let s = 0; s <= n; s++) { const a = (s / n) * TAU; geo.vert([x + r0 * Math.cos(a), y + r0 * Math.sin(a), z], [0, 0, 1], col); geo.vert([x + r1 * Math.cos(a), y + r1 * Math.sin(a), z], [0, 0, 1], col); }
  for (let s = 0; s < n; s++) { const a = i0 + s * 2; geo.I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  return geo;
};
/** Text as geometry, 5×7 cells `px` wide: its left (align 0), middle (0.5) or right (1) at x, its middle at y. */
const text = (geo, s, x, y, px, col, z, align = 0) => {
  const x0 = x - widthOf(s) * px * align, top = y + 3.5 * px;
  for (const u of runs(s)) rect(geo, x0 + u.x0 * px, top - (u.row + 1) * px, x0 + u.x1 * px, top - u.row * px, z, col);
  return geo;
};

// ---------------------------------------------------------------- dots: one small hexagon, instanced
const DOT = new Geo();
DOT.vert([0, 0, 0], [0, 0, 1]);
for (let s = 0; s < 6; s++) DOT.vert([Math.cos(s * TAU / 6 + Math.PI / 6), Math.sin(s * TAU / 6 + Math.PI / 6), 0], [0, 0, 1]);
for (let s = 0; s < 6; s++) DOT.I.push(0, 1 + s, 1 + ((s + 1) % 6));
const dotMeshes = new Map();
const dotMesh = (rgb) => {
  const key = rgb.join(',');
  if (!dotMeshes.has(key)) { const k = dotMeshes.size; dotMeshes.set(key, g.mesh(`dot_${k}`, [{ geo: DOT.out({ unlit: true }), material: unlit(`dot_${k}`, [...rgb, 1], BOTH) }])); }
  return dotMeshes.get(key);
};
/** Computed decays as dots `r` across (the plot's units, GeV²): one instanced node under a holder that scales the hexagon. */
const dots = (name, parent, pts, rgb, r, z = 0.004) => {
  const t = new Float32Array(pts.length * 3);
  pts.forEach(([x, y], i) => { t[i * 3] = x / r; t[i * 3 + 1] = y / r; t[i * 3 + 2] = z; });
  node(name, parent, { s: [r, r, 1] });
  node(`${name}_d`, name, { mesh: dotMesh(rgb), extras: NOSHADOW, instances: { translation: t } });
};

// ---------------------------------------------------------------- a plot: card, frame, ticks and numbers, its edge
/** A Dalitz plot centred at `at` (world metres), 1 GeV² = S m, the frame [xa, xb] × [ya, yb] in GeV². */
const plot = (name, decay, { at, S = 1, xa, xb, ya, yb, xt, yt, px = 0.017, card = [0.30, 0.24, 0.12, 0.12], d = 1 }) => {
  node(name, null, { t: at, s: S });
  const P = `${name}_plot`;
  node(P, name, { t: [-(xa + xb) / 2, -(ya + yb) / 2, 0] });
  const geo = new Geo(), z = 0, fw = 0.006;
  rect(geo, xa - card[0], ya - card[1], xb + card[2], yb + card[3], -0.01, A(C.card));
  stroke(geo, [[xa, ya], [xb, ya], [xb, yb], [xa, yb]], fw, A(C.frame), z, true);
  for (const v of xt) { stroke(geo, [[v, ya], [v, ya + 0.04]], fw, A(C.frame), z); text(geo, v.toFixed(d), v, ya - 0.07, px, A(C.text), z, 0.5); }
  for (const v of yt) { stroke(geo, [[xa, v], [xa + 0.04, v]], fw, A(C.frame), z); text(geo, v.toFixed(d), xa - 0.035, v, px, A(C.text), z, 1); }
  text(geo, 'GeV\u00b2', xb, ya - 0.23, px, A(C.text), z, 1);
  text(geo, 'GeV\u00b2', xa - 0.035, yb + 0.1, px, A(C.text), z, 1);
  node(`${name}_frame`, P, { mesh: mesh(`${name}_frame`, geo), extras: NOSHADOW });
  const loop = K.edgeLoop(decay.M, decay.m, 240);
  node(`${name}_edge`, P, { mesh: mesh(`${name}_edge`, stroke(new Geo(), loop, 0.016, A(C.edge), 0.002, true)), extras: NOSHADOW });
  empty(`label_${name}`, P, [(xa + xb) / 2, yb + 0.06, 0]);
  empty(`label_${name}_x`, P, [(xa + xb) / 2, ya - 0.36, 0]);
  empty(`label_${name}_y`, P, [xa - 0.24, (ya + yb) / 2, 0]);
  return { node: P, loop };
};

// ---------------------------------------------------------------- arrows (momenta), to scale
const SHAFT = 0.022, HEAD_L = 0.13, HEAD_R = 0.06;
const arrowMesh = {};
const arrowMeshes = (key, rgb) => {
  arrowMesh[key] ??= [mesh(`shaft_${key}`, new Geo().tubeX(0, 1, SHAFT, SHAFT, 14, A(rgb), A(rgb), true)), mesh(`head_${key}`, new Geo().tubeX(0, HEAD_L, HEAD_R, 0, 18, A(rgb), A(rgb), true))];
  return arrowMesh[key];
};
/** An arrow's transforms for a 2-vector v (GeV/c) from `from` (metres): its place and turn, the shaft's length, the head. */
const arrowPose = (v, from = [0, 0]) => {
  const L = Math.hypot(v[0], v[1]) * ARROW, ang = Math.atan2(v[1], v[0]);
  const head = Math.min(1, L / HEAD_L), shaft = Math.max(1e-4, L - HEAD_L * head);
  return { t: [r6(from[0]), r6(from[1]), 0], r: quat.axis([0, 0, 1], ang).map(r6), shaft: [r6(shaft), 1, 1], headT: [r6(shaft), 0, 0], headS: [r6(head), r6(head), r6(head)] };
};
const arrow = (name, parent, key, rgb, pose) => {
  const [sm, hm] = arrowMeshes(key, rgb);
  node(name, parent, { t: pose.t, r: pose.r });
  node(`${name}_shaft`, name, { s: pose.shaft, mesh: sm, extras: NOSHADOW });
  node(`${name}_head`, name, { t: pose.headT, s: pose.headS, mesh: hm, extras: NOSHADOW });
};

// ---------------------------------------------------------------- clips
const clips = {};
const track = (clip, nodeName, path, keys, step = false) => {
  const times = [], values = [];
  for (const [t, ...v] of keys) {
    let tt = Math.round(t * 1000) / 1000;
    if (times.length && tt <= times[times.length - 1]) tt = Math.round((times[times.length - 1] + 0.001) * 1000) / 1000;
    times.push(tt); values.push(...v.flat());
  }
  (clips[clip] ??= []).push({ node: nodeName, path, times, values, step });
};
const arrowTrack = (clip, name, keys, step = false) => {
  track(clip, name, 'translation', keys.map(([t, p]) => [t, p.t]), step);
  track(clip, name, 'rotation', keys.map(([t, p]) => [t, p.r]), step);
  track(clip, `${name}_shaft`, 'scale', keys.map(([t, p]) => [t, p.shaft]), step);
  track(clip, `${name}_head`, 'translation', keys.map(([t, p]) => [t, p.headT]), step);
  track(clip, `${name}_head`, 'scale', keys.map(([t, p]) => [t, p.headS]), step);
};

const DAUGHTER = [['kp', C.kp], ['km', C.km], ['pi', C.pi]];
const parentSphere = mesh('parent', new Geo().sphere([0, 0, 0], 0.085, 24, 14, A(C.parent)));
const smp = samples();
const [NSTAR, SEED_STAR] = SAMPLES.star, DT = 1.6;
const starDecays = smp.flat.points.slice(0, NSTAR);       // the first decays of the flat sample

// ================================================================ two and three daughters
{
  const r = S.rng(SEED_STAR);
  // each decay turned at random in space: a uniform random rotation (Shoemake's method)
  const turns = starDecays.map(() => { const u1 = r(), u2 = r(), u3 = r(); const a = Math.sqrt(1 - u1), b = Math.sqrt(u1); return [a * Math.sin(TAU * u2), a * Math.cos(TAU * u2), b * Math.sin(TAU * u3), b * Math.cos(TAU * u3)].map(r6); });
  const GROW = 0.45, END = NSTAR * DT;
  // two daughters: D_s+ → φ π+, |p| = λ^½(M², mφ², mπ²) / 2M in every decay, back to back
  const p2 = K.twoBody(M.Ds, M.phi, M.pi);
  node('two', null, { t: [-9.0, 1.3, 0] });
  // its parent is the draft's one part, two_parent (scene.yaml)
  node('two_rot', 'two', { r: turns[0] });
  const twoPose = (k, f) => [arrowPose([p2 * f, 0]), arrowPose([-p2 * f, 0])];
  arrow('two_phi', 'two_rot', 'phi', C.phi, twoPose(0, 1)[0]);
  arrow('two_pi', 'two_rot', 'pi', C.pi, twoPose(0, 1)[1]);
  empty('label_two_phi', 'two_phi_head', [HEAD_L, 0, 0]);
  empty('label_two_pi', 'two_pi_head', [HEAD_L, 0, 0]);
  empty('label_two', 'two', [0, 1.5, 0]);
  // three daughters: D_s+ → K+ K− π+
  node('star', null, { t: [-5.0, 1.3, 0] });
  node('star_parent', 'star', { mesh: parentSphere, extras: NOSHADOW });
  node('star_rot', 'star', { r: turns[0] });
  const starPose = (k, f) => K.inPlane(DS.M, DS.m, ...starDecays[k], 0).vecs.map((v) => arrowPose([v[0] * f, v[1] * f]));
  DAUGHTER.forEach(([key, rgb], i) => arrow(`star_${key}`, 'star_rot', key, rgb, starPose(0, 1)[i]));
  DAUGHTER.forEach(([key]) => empty(`label_star_${key}`, `star_${key}_head`, [HEAD_L, 0, 0]));
  empty('label_star', 'star', [0, 1.5, 0]);
  // decay after decay, each turned its own way, the arrows growing out of the parent
  const keysOf = (poseOf, i) => { const ks = []; for (let k = 0; k < NSTAR; k++) for (const [dt, f] of [[0, 0.001], [GROW * 0.5, 0.6], [GROW, 1], [DT - 0.02, 1]]) ks.push([k * DT + dt, poseOf(k, f)[i]]); ks.push([END, poseOf(0, 0.001)[i]]); return ks; };
  for (let i = 0; i < 3; i++) arrowTrack('decays', `star_${DAUGHTER[i][0]}`, keysOf(starPose, i));
  arrowTrack('decays', 'two_phi', keysOf(twoPose, 0)); arrowTrack('decays', 'two_pi', keysOf(twoPose, 1));
  const turnKeys = [...turns.map((q, k) => [k * DT, q]), [END, turns[0]]];
  track('decays', 'star_rot', 'rotation', turnKeys, true);
  track('decays', 'two_rot', 'rotation', turnKeys, true);
}

// ================================================================ the plot of D_s+ → K+ K− π+
const DSF = { xa: 0.8, xb: 3.5, ya: 0.25, yb: 2.35 };
const ds = plot('ds', DS, { at: [1.9, 1.3, 0], ...DSF, xt: [1.0, 1.5, 2.0, 2.5, 3.0, 3.5], yt: [0.5, 1.0, 1.5, 2.0] });
const dsLoop = ds.loop;
// the six lines m_ij = m_i + m_j and m_ij = M − m_k, and the one point where the edge touches each
{
  const geo = new Geo(), marks = new Geo(), Sum = K.massSum(DS.M, DS.m), z = 0.001;
  const [x0, x1] = K.range(DS.M, DS.m, '12'), [y0, y1] = K.range(DS.M, DS.m, '23'), [z0, z1] = K.range(DS.M, DS.m, '13');
  // a line x + y = c inside the frame
  const diag = (c) => { const pts = []; for (const x of [DSF.xa, DSF.xb]) { const y = c - x; if (y >= DSF.ya && y <= DSF.yb) pts.push([x, y]); } for (const y of [DSF.ya, DSF.yb]) { const x = c - y; if (x > DSF.xa && x < DSF.xb) pts.push([x, y]); } return pts.sort((a, b) => a[0] - b[0]); };
  const L = A(C.limit, 0.9);
  for (const x of [x0, x1]) dashed(geo, [x, DSF.ya], [x, DSF.yb], 0.007, L, z, 0.05, 0.035);
  for (const y of [y0, y1]) dashed(geo, [DSF.xa, y], [DSF.xb, y], 0.007, L, z, 0.05, 0.035);
  for (const zz of [z0, z1]) { const [a, b] = diag(Sum - zz); dashed(geo, a, b, 0.007, L, z, 0.05, 0.035); }
  for (const pair of ['12', '23', '13']) {
    const { m, toPlot } = K.relabel(DS.M, DS.m, pair), [lo, hi] = K.range(DS.M, m, '12');
    for (const s of [lo, hi]) ring(marks, toPlot(s, K.edge(DS.M, m, s)[0]), 0.028, 0.040, A(C.mark), 0.003);
  }
  node('ds_limits', ds.node, { mesh: mesh('ds_limits', geo), extras: NOSHADOW });
  node('ds_touch', ds.node, { mesh: mesh('ds_touch', marks), extras: NOSHADOW });
  empty('label_ds_xlo', ds.node, [x0, DSF.yb - 0.1, 0]);
  empty('label_ds_xhi', ds.node, [x1, DSF.yb - 0.1, 0]);
  empty('label_ds_ylo', ds.node, [DSF.xb - 0.25, y0, 0]);
  empty('label_ds_diag', ds.node, [1.5, Sum - z1 - 1.5, 0]);   // on the line m13 = M − m2, below the edge
  empty('label_ds_edge', ds.node, dsLoop[Math.round(dsLoop.length * 0.62)]);
}
// computed decays: flat, and through the φ(1020)
dots('ds_flat', ds.node, smp.flat.points, C.dot, 0.012);
dots('ds_phi', ds.node, smp.phi.points, C.phi, 0.0065);
{
  const xf = PHI.mR ** 2, [lo, hi] = K.edge(DS.M, DS.m, xf);
  empty('label_phi_low', ds.node, [xf, lo, 0]);
  empty('label_phi_high', ds.node, [xf, hi, 0]);
  empty('label_phi_mid', ds.node, [xf + 0.03, (lo + hi) / 2, 0]);
  empty('label_ds_flat', ds.node, [2.3, 1.0, 0]);
}

// ================================================================ the triangle, and a point that moves on the plot
const TRI_AT = [-2.2, 1.3, 0];
const centroid = (() => { let a = 0, cx = 0, cy = 0; for (let i = 0; i < dsLoop.length; i++) { const [x0, y0] = dsLoop[i], [x1, y1] = dsLoop[(i + 1) % dsLoop.length], c = x0 * y1 - x1 * y0; a += c; cx += (x0 + x1) * c; cy += (y0 + y1) * c; } return [cx / (3 * a), cy / (3 * a)]; })();
const DOWN = -Math.PI / 2;                                   // the pion's momentum points down
/** Head to tail, the triangle's centroid on the piece's origin. */
const headToTail = (x, y) => {
  const { vecs } = K.inPlane(DS.M, DS.m, x, y, DOWN), s = ARROW;
  const P1 = [vecs[0][0] * s, vecs[0][1] * s], P2 = [P1[0] + vecs[1][0] * s, P1[1] + vecs[1][1] * s];
  const c = [(P1[0] + P2[0]) / 3, (P1[1] + P2[1]) / 3];
  return [arrowPose(vecs[0], [-c[0], -c[1]]), arrowPose(vecs[1], [P1[0] - c[0], P1[1] - c[1]]), arrowPose(vecs[2], [P2[0] - c[0], P2[1] - c[1]])];
};
const fromParent = (x, y) => K.inPlane(DS.M, DS.m, x, y, DOWN).vecs.map((v) => arrowPose(v));
const pointMesh = mesh('point', ring(new Geo(), [0, 0], 0.045, 0.062, A(C.mark), 0.006).merge(new Geo().disc(0.024, 0.006, 20, A(C.mark))));
const gx = mesh('guide_x', dashed(new Geo(), [0, 0], [0, -1], 0.006, A(C.mark, 0.8), 0.005, 0.03, 0.025));
const gy = mesh('guide_y', dashed(new Geo(), [0, 0], [-1, 0], 0.006, A(C.mark, 0.8), 0.005, 0.03, 0.025));
/** A set of arrows (`group`) and a point on the plot (`group`_pt, with lines to both axes) moving together along `path`. */
const follow = (group, clip, layout, path, dt) => {
  node(group, null, { t: TRI_AT });
  if (layout === fromParent) node(`${group}_parent`, group, { mesh: parentSphere, extras: NOSHADOW });
  const poses = path.map(([x, y]) => layout(x, y));
  DAUGHTER.forEach(([key, rgb], i) => arrow(`${group}_${key}`, group, key, rgb, poses[0][i]));
  DAUGHTER.forEach(([key]) => empty(`label_${group}_${key}`, `${group}_${key}_head`, [HEAD_L, 0, 0]));
  const pt = `${group}_pt`;
  node(pt, ds.node, { t: [r6(path[0][0]), r6(path[0][1]), 0], mesh: pointMesh, extras: NOSHADOW });
  node(`${pt}_gx`, pt, { s: [1, r6(path[0][1] - DSF.ya), 1], mesh: gx, extras: NOSHADOW });
  node(`${pt}_gy`, pt, { s: [r6(path[0][0] - DSF.xa), 1, 1], mesh: gy, extras: NOSHADOW });
  empty(`label_${pt}`, pt, [0.06, 0.06, 0]);
  const T = path.map((_, k) => k * dt);
  DAUGHTER.forEach(([key], i) => arrowTrack(clip, `${group}_${key}`, T.map((t, k) => [t, poses[k][i]])));
  track(clip, pt, 'translation', T.map((t, k) => [t, [r6(path[k][0]), r6(path[k][1]), 0]]));
  track(clip, `${pt}_gx`, 'scale', T.map((t, k) => [t, [1, r6(path[k][1] - DSF.ya), 1]]));
  track(clip, `${pt}_gy`, 'scale', T.map((t, k) => [t, [r6(path[k][0] - DSF.xa), 1, 1]]));
};
const at = (loop, f) => loop[Math.round(f * loop.length) % loop.length];
// inside: a loop 0.62 of the way from the middle to the edge (the plot is convex, so it stays inside; tested)
const NIN = 120, inner = Array.from({ length: NIN + 1 }, (_, k) => { const p = at(dsLoop, (k % NIN) / NIN); return [centroid[0] + 0.62 * (p[0] - centroid[0]), centroid[1] + 0.62 * (p[1] - centroid[1])]; });
follow('tri', 'one_point', headToTail, inner, 0.1);
// on the edge: the momenta on one line
const NE = 160, rim = Array.from({ length: NE + 1 }, (_, k) => at(dsLoop, (k % NE) / NE));
follow('flat', 'along_edge', fromParent, rim, 0.08);
// the first decays of the first step again, now head to tail
{
  node('closed', null, { t: TRI_AT });
  const poses = starDecays.map(([x, y]) => headToTail(x, y));
  DAUGHTER.forEach(([key, rgb], i) => arrow(`closed_${key}`, 'closed', key, rgb, poses[0][i]));
  DAUGHTER.forEach(([key]) => empty(`label_closed_${key}`, `closed_${key}_head`, [HEAD_L, 0, 0]));
  DAUGHTER.forEach(([key], i) => {
    const ks = []; poses.forEach((ps, k) => { ks.push([k * DT, ps[i]]); ks.push([k * DT + 1.0, ps[i]]); }); ks.push([NSTAR * DT, poses[0][i]]);
    arrowTrack('closing', `closed_${key}`, ks);
  });
}

// ================================================================ D0 → K0S π+ π−
const D0F = { xa: 0.0, xb: 2.0, ya: 0.3, yb: 3.1, xt: [0, 0.5, 1.0, 1.5, 2.0], yt: [0.5, 1.0, 1.5, 2.0, 2.5, 3.0], px: 0.02 };
const XR = TOY.mR ** 2;
// one plot, a band in each pair
const band = plot('band', D0, { at: [7.6, 1.6, 0], ...D0F });
dots('band_12', band.node, smp.band12.points, C.b12, 0.013);
dots('band_23', band.node, smp.band23.points, C.b23, 0.013);
dots('band_13', band.node, smp.band13.points, C.b13, 0.013);
{
  empty('label_band_12', band.node, [XR, K.edge(D0.M, D0.m, XR)[1], 0]);
  const r23 = K.relabel(D0.M, D0.m, '23'), r13 = K.relabel(D0.M, D0.m, '13');
  empty('label_band_23', band.node, r23.toPlot(XR, K.edge(D0.M, r23.m, XR)[0]));
  empty('label_band_13', band.node, r13.toPlot(XR, K.edge(D0.M, r13.m, XR)[1]));
}
// spin 0, 1, 2: one particle, one place; beside each plot, |P_J(cos θ)|² along the band's middle line
const PROF = 0.55;                                           // the profile's width in GeV² where |P_J|² = 1
for (const J of [0, 1, 2]) {
  const sp = plot(`s${J}`, D0, { at: [11.6 + 3.3 * J, 1.6, 0], ...D0F, card: [0.30, 0.24, 0.22 + PROF, 0.12] });
  dots(`s${J}_dots`, sp.node, smp[`spin${J}`].points, C.dot, 0.013);
  const [lo, hi] = K.edge(D0.M, D0.m, XR), x0 = D0F.xb + 0.1, N = 160;
  const prof = new Geo();
  stroke(prof, [[x0, lo], [x0, hi]], 0.006, A(C.frame), 0.001);
  stroke(prof, Array.from({ length: N + 1 }, (_, k) => { const y = lo + (hi - lo) * k / N; return [x0 + PROF * K.legendre(J, K.cosTheta12(D0.M, D0.m, XR, y)) ** 2, y]; }), 0.012, A(C.dot), 0.002);
  dashed(prof, [XR, lo], [x0, lo], 0.005, A(C.frame, 0.8), 0.001, 0.03, 0.03); dashed(prof, [XR, hi], [x0, hi], 0.005, A(C.frame, 0.8), 0.001, 0.03, 0.03);
  node(`s${J}_profile`, sp.node, { mesh: mesh(`s${J}_profile`, prof), extras: NOSHADOW });
  empty(`label_s${J}_title`, sp.node, [XR, D0F.yb + 0.04, 0]);
  empty(`label_s${J}_profile`, sp.node, [x0 + PROF * 0.5, hi + 0.05, 0]);
  if (J === 2) {
    // the zeros, cos θ12 = ±1/√3: across the band (m12 from mR − 2Γ to mR + 2Γ) and on the profile
    const zg = new Geo(), c0 = 1 / Math.sqrt(3);
    for (const c of [c0, -c0]) {
      stroke(zg, Array.from({ length: 21 }, (_, k) => { const xx = (TOY.mR - 2 * TOY.G + 4 * TOY.G * k / 20) ** 2; return [xx, K.yAtCos(D0.M, D0.m, xx, c)]; }), 0.012, A(C.zero), 0.006);
      const y = K.yAtCos(D0.M, D0.m, XR, c);
      stroke(zg, [[x0 - 0.04, y], [x0 + 0.12, y]], 0.012, A(C.zero), 0.006);
    }
    node('s2_zeros', sp.node, { mesh: mesh('s2_zeros', zg), extras: NOSHADOW });
    empty('label_s2_zero_hi', sp.node, [XR + 0.12, K.yAtCos(D0.M, D0.m, XR, -c0), 0]);
    empty('label_s2_zero_lo', sp.node, [XR + 0.12, K.yAtCos(D0.M, D0.m, XR, c0), 0]);
    empty('label_s2_mid', sp.node, [x0 + PROF * 0.25, K.yAtCos(D0.M, D0.m, XR, 0), 0]);
    empty('label_s2_end', sp.node, [x0 + PROF, K.yAtCos(D0.M, D0.m, XR, 1), 0]);
  }
}
// two amplitudes that add: the same two bands, in phase and opposite
for (const [k, key] of [[0, 'same'], [1, 'opposite']]) {
  const ip = plot(`i${k}`, D0, { at: [22.6 + 3.0 * k, 1.6, 0], ...D0F });
  dots(`i${k}_dots`, ip.node, smp[key].points, C.dot, 0.012);
  empty(`label_i${k}_cross`, ip.node, [XR + 0.1, TOY2.mR ** 2 + 0.1, 0]);
  empty(`label_i${k}_top`, ip.node, [1.0, D0F.yb + 0.04, 0]);
}

// ================================================================ LHCb's published Dalitz plots of Λb0 → J/ψ p K−
const FIGS = JSON.parse(readFileSync(join(HERE, 'figures', 'figures.json'), 'utf8'));
for (const f of FIGS.figures) {
  const bytes = readFileSync(join(HERE, 'figures', f.file));
  if (createHash('sha256').update(bytes).digest('hex') !== f.sha256) throw new Error(`figures/${f.file}: not the pinned bytes`);
  const tex = g.texture(bytes, f.id);
  const mat = g.material({ name: `fig_${f.id}`, pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], baseColorTexture: { index: tex }, metallicFactor: 0, roughnessFactor: 1 }, extensions: { KHR_materials_unlit: {} }, doubleSided: true });
  const W = f.width_m, H = W * f.pixels[1] / f.pixels[0];
  const geo = new Geo();
  geo.vert([-W / 2, -H / 2, 0], [0, 0, 1], null, [0, 1]); geo.vert([W / 2, -H / 2, 0], [0, 0, 1], null, [1, 1]);
  geo.vert([W / 2, H / 2, 0], [0, 0, 1], null, [1, 0]); geo.vert([-W / 2, H / 2, 0], [0, 0, 1], null, [0, 0]);
  geo.I.push(0, 1, 2, 0, 2, 3);
  node(f.id, null, { t: f.at });
  node(`${f.id}_figure`, f.id, { mesh: g.mesh(`${f.id}_figure`, [{ geo: geo.out({ unlit: true }), material: mat }]), extras: NOSHADOW });
  node(`${f.id}_frame`, f.id, { mesh: mesh(`${f.id}_frame`, stroke(new Geo(), [[-W / 2, -H / 2], [W / 2, -H / 2], [W / 2, H / 2], [-W / 2, H / 2]], 0.012, A(C.frame), -0.001, true)), extras: NOSHADOW });
  // a point of the figure's axes (GeV²) → the piece's metres, through the ticks measured in figures.json
  const lin = (v, [a, b], [pa, pb]) => pa + (pb - pa) * (v - a) / (b - a);
  const place = (x, y) => [W * (lin(x, f.axes.x.values, f.axes.x.pixels) / f.pixels[0] - 0.5), H * (0.5 - lin(y, f.axes.y.values, f.axes.y.pixels) / f.pixels[1]), 0.01];
  for (const [name, p] of Object.entries(f.places)) empty(`label_${f.id}_${name}`, f.id, place(...p));
  empty(`label_${f.id}`, f.id, [0, H / 2 + 0.05, 0]);
}

// ---------------------------------------------------------------- what the model spends and draws (stats.json)
const statsOf = ({ glb, json, compressed, raw, spend, steps, toggle }) => {
  let tris = 0, inst = 0, drawn = 0;
  const meshTris = json.meshes.map((m) => m.primitives.reduce((a, p) => a + json.accessors[p.indices].count / 3, 0));
  const count = (n) => (n.extensions?.EXT_mesh_gpu_instancing ? json.accessors[Object.values(n.extensions.EXT_mesh_gpu_instancing.attributes)[0]].count : 1);
  for (const n of json.nodes) { if (n.mesh == null) continue; const k = count(n); if (k > 1) inst += k; tris += meshTris[n.mesh] * k; drawn++; }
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
    clips: json.animations.map((a) => `${a.name}:${a.channels.length}`), instances: inst, trianglesIfAllShown: Math.round(tris), trianglesByStep: perStep, meshoptViews: compressed,
    samples: Object.fromEntries(Object.entries(smp).map(([k, v]) => [k, { points: v.points.length, tries: v.tries }])),
    extensionsUsed: json.extensionsUsed, extensionsRequired: json.extensionsRequired || [],
    steps: steps.length, toggled: toggle.length,
  };
};
return { clips, anchors, stats: statsOf };
}
