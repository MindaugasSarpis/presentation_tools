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
// Where the pieces stand: every step shows its own pieces and hides the rest (scene.yaml, show), so pieces that are
// never seen together stand in the same place and the camera hardly moves from step to step. A plot is always on the
// left of its frame; what goes with it (the triangle, the labels' chips, which run to the right of their marks) on the
// right, so that a 390 px wide frame holds them too.
//
// Light: the plots are unlit, flat colours on the model's black (scienced.stage); the momenta are rods lit by the
// viewer's lamp and from inside. Each plot stands on a card of the stage's own black: on the stage it does not show,
// and a viewer without the stage reader (cream page) still shows the plot on dark. The numbers on the axes are
// single strokes (lib/strokefont.mjs). Computed decays are amber wherever they are drawn; the edge is pale.
//
//   build(g, ctx) → { clips, anchors, stats }
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Geo, v3, quat, lin, linRgb, TAU } from '../lib/scienced/shapes.mjs';
import { pathsOf, widthOf } from './lib/strokefont.mjs';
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
/** Where each piece stands (metres; a plot's place is the middle of its frame). Pieces of different steps share places. */
export const PLACE = {
  two: [-1.75, 1.3, 0], star: [0.75, 1.3, 0], closed: [0, 1.3, 0],
  ds: [-0.95, 1.3, 0], tri: [1.6, 1.3, 0],
  band: [-1.6, 1.5, 0], spin: [[-1.6, 1.5, 0], [1.4, 1.5, 0], [4.4, 1.5, 0]], cross: [[4.4, 1.5, 0], [7.0, 1.5, 0]],
};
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

// ---------------------------------------------------------------- materials
const unlit = (name, rgba, more = {}) => g.material({
  name, pbrMetallicRoughness: { baseColorFactor: rgba.length === 4 ? rgba : [...rgba, 1], metallicFactor: 0, roughnessFactor: 1 },
  extensions: { KHR_materials_unlit: {} }, ...more,
});
const BOTH = { doubleSided: true };
const FLAT = unlit('flat', [1, 1, 1, 1], BOTH);              // unlit, vertex colours: the plots
// The momenta: lit by the viewer's lamp and room, and lit from inside, so a rod shows its round and keeps its colour.
const solid = (name, rgb) => g.material({ name, pbrMetallicRoughness: { baseColorFactor: [...rgb.map((v) => r6(v * 0.85)), 1], metallicFactor: 0, roughnessFactor: 0.55 }, emissiveFactor: rgb.map((v) => r6(v * 0.12)) });
// The card behind a plot is the stage's own black (#050507), so on the stage it does not show. Scienced's viewer tone-maps
// every drawn colour but not the backdrop (three's Neutral: under 0.08 it takes x − 6.25 x² off each channel, x the
// smallest), so the card's colour is the one that comes out as the backdrop's.
const STAGE = lin('#050507'), CARD_X = Math.sqrt(STAGE[0] / 6.25);
const CARD = unlit('card', [r6(CARD_X), r6(CARD_X), r6(CARD_X + STAGE[2] - STAGE[0]), 1], BOTH);
const mesh = (name, geo, material = FLAT) => g.mesh(name, [{ geo: geo.out({ unlit: true }), material }]);
const empty = (name, parent, t) => { anchors.push(name); return g.node({ name, parent, t: t.map(r6) }); };
const node = (name, parent, more = {}) => g.node({ name, parent, ...more });

// colours (linear): each daughter its own; computed decays amber wherever they are drawn; the edge pale
const dim = (c, k) => c.map((v) => v * k);
const C = {
  kp: linRgb(1.0, 0.46, 0.20), km: linRgb(0.93, 0.38, 0.72), pi: linRgb(0.30, 0.66, 1.0), phi: linRgb(0.38, 0.84, 0.52),
  parent: linRgb(0.94, 0.93, 0.88), edge: linRgb(0.88, 0.94, 1.0), halo: [0.050, 0.056, 0.064], region: [8 / 255, 8 / 255, 8 / 255],
  dot: linRgb(1.0, 0.72, 0.24), core: linRgb(1.0, 0.97, 0.90), axis: linRgb(0.50, 0.53, 0.58), text: linRgb(0.80, 0.82, 0.86),
  unit: linRgb(0.58, 0.61, 0.66), rim: [0.12, 0.12, 0.125], limit: linRgb(0.62, 0.64, 0.68), guide: linRgb(0.72, 0.62, 0.42),
  b12: linRgb(1.0, 0.72, 0.24), b23: linRgb(0.36, 0.76, 1.0), b13: linRgb(0.95, 0.48, 0.78), zero: linRgb(1.0, 0.34, 0.26),
};
const A = (c, a = 1) => [...c, a];

// ---------------------------------------------------------------- geometry in a piece's own plane (z toward the viewer)
const UP = [0, 0, 1];
const rect = (geo, x0, y0, x1, y1, z, col) => geo.poly([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], col, UP);
/** A line `w` wide through `pts`; closed joins its ends. */
const stroke = (geo, pts, w, col, z = 0, closed = false) => {
  const n = pts.length, i0 = geo.count, at = (k) => pts[closed ? (k + n) % n : Math.max(0, Math.min(n - 1, k))];
  const count = closed ? n + 1 : n;
  for (let k = 0; k < count; k++) {
    const a = at(k - 1), b = at(k + 1), p = at(k);
    const d = v3.norm([b[0] - a[0], b[1] - a[1], 0]), nn = [-d[1] * w / 2, d[0] * w / 2];
    geo.vert([p[0] - nn[0], p[1] - nn[1], z], UP, col); geo.vert([p[0] + nn[0], p[1] + nn[1], z], UP, col);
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
  for (let s = 0; s <= n; s++) { const a = (s / n) * TAU; geo.vert([x + r0 * Math.cos(a), y + r0 * Math.sin(a), z], UP, col); geo.vert([x + r1 * Math.cos(a), y + r1 * Math.sin(a), z], UP, col); }
  for (let s = 0; s < n; s++) { const a = i0 + s * 2; geo.I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  return geo;
};
const dot = (geo, [x, y], r, col, z, n = 8) => {
  const i0 = geo.count;
  for (let s = 0; s < n; s++) { const a = (s / n) * TAU; geo.vert([x + r * Math.cos(a), y + r * Math.sin(a), z], UP, col); }
  for (let s = 1; s < n - 1; s++) geo.I.push(i0, i0 + s, i0 + s + 1);
  return geo;
};
/** A line of one width with round ends and round joins at its sharp corners (the numerals' strokes). */
const line = (geo, pts, w, col, z = 0, closed = false) => {
  if (pts.length === 1) return dot(geo, pts[0], w * 0.62, col, z);
  if (closed) return stroke(geo, pts, w, col, z, true);
  const dir = (a, b) => v3.norm([b[0] - a[0], b[1] - a[1], 0]);
  const runs = []; let run = [pts[0]];
  for (let k = 1; k < pts.length; k++) {
    run.push(pts[k]);
    if (k < pts.length - 1) { const d0 = dir(pts[k - 1], pts[k]), d1 = dir(pts[k], pts[k + 1]); if (d0[0] * d1[0] + d0[1] * d1[1] < 0.5) { runs.push(run); run = [pts[k]]; } }
  }
  runs.push(run);
  for (const r of runs) {
    const i0 = geo.count, n = r.length;
    for (let k = 0; k < n; k++) {
      const d0 = dir(r[Math.max(0, k - 1)], r[Math.max(1, k)]), d1 = dir(r[Math.min(n - 2, k)], r[Math.min(n - 1, k + 1)]);
      const b = v3.norm([-(d0[1] + d1[1]), d0[0] + d1[0], 0]), m = (w / 2) / Math.max(0.5, -b[0] * d0[1] + b[1] * d0[0]);
      geo.vert([r[k][0] - b[0] * m, r[k][1] - b[1] * m, z], UP, col); geo.vert([r[k][0] + b[0] * m, r[k][1] + b[1] * m, z], UP, col);
    }
    for (let k = 0; k < n - 1; k++) { const a = i0 + k * 2; geo.I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    dot(geo, r[0], w / 2, col, z);
  }
  dot(geo, pts[pts.length - 1], w / 2, col, z);
  return geo;
};
/** Text as lines, `h` its cap height: its left (align 0), middle (0.5) or right (1) at x, its middle at y. */
const text = (geo, s, x, y, h, col, z, align = 0) => {
  const x0 = x - widthOf(s) * h * align, y0 = y - h / 2;
  for (const p of pathsOf(s)) line(geo, p.pts.map(([px, py]) => [x0 + px * h, y0 + py * h]), 0.14 * h, col, z, p.closed);
  return geo;
};

// ---------------------------------------------------------------- dots: one small hexagon (four triangles) a decay, merged
// One mesh a sample, not instancing: on the phone proxy (SwiftShader) instanced dots cost 37–50 ms a frame on the
// busiest steps and the merged ones 9–10 ms, for the same pixels (1.1.2). One material a colour, so the renderer
// draws the colours in the same order as before (where two bands overlap, the same one lies on top).
const HEX = Array.from({ length: 6 }, (_, s) => [Math.cos(s * TAU / 6 + Math.PI / 6), Math.sin(s * TAU / 6 + Math.PI / 6)]);
const dotMaterials = new Map();
const dotMaterial = (rgb) => {
  const key = rgb.join(',');
  if (!dotMaterials.has(key)) dotMaterials.set(key, unlit(`dot_${dotMaterials.size}`, [...rgb, 1], BOTH));
  return dotMaterials.get(key);
};
/** Computed decays as dots `r` across (the plot's units, GeV²): one merged mesh under a holder that scales the hexagons. */
const dots = (name, parent, pts, rgb, r, z = 0.004) => {
  const geo = new Geo();
  pts.forEach(([x, y], i) => {
    const cx = Math.fround(x / r), cy = Math.fround(y / r), cz = Math.fround(z); // the instanced build's float32 centres
    for (const [hx, hy] of HEX) geo.vert([cx + hx, cy + hy, cz], UP);
    for (let s = 1; s < 5; s++) geo.I.push(i * 6, i * 6 + s, i * 6 + s + 1);
  });
  node(name, parent, { s: [r, r, 1] });
  node(`${name}_d`, name, { mesh: g.mesh(`dots_${name}`, [{ geo: geo.out({ unlit: true }), material: dotMaterial(rgb) }]), extras: NOSHADOW });
};
/** A sample in two nodes: its first half under `parent`, the rest under the node `more` (shown or hidden on its own:
 *  the last step, three plots at once, shows the first halves only). The first half of a seeded sample is the sample
 *  half as long. */
const dotsInHalves = (name, parent, more, pts, rgb, r) => {
  const n = pts.length >> 1;
  dots(name, parent, pts.slice(0, n), rgb, r); dots(`${name}_rest`, more, pts.slice(n), rgb, r);
};

// ---------------------------------------------------------------- a plot: card, allowed region, axes and numbers, its edge
/** A Dalitz plot centred at `at` (world metres), 1 GeV² = S m, drawn over [xa, xb] × [ya, yb] in GeV²: numbers at xt
 *  and yt, short ticks at xm and ym; `h` the numerals' height; `pad` the card's margins (left, below, right, above). */
const plot = (name, decay, { at, S = 1, xa, xb, ya, yb, xt, yt, xm = [], ym = [], h = 0.10, pad = [0.42, 0.46, 0.16, 0.34], d = 1 }) => {
  node(name, null, { t: at, s: S });
  const P = `${name}_plot`;
  node(P, name, { t: [-(xa + xb) / 2, -(ya + yb) / 2, 0] });
  node(`${name}_card`, P, { mesh: mesh(`${name}_card`, rect(new Geo(), xa - pad[0], ya - pad[1], xb + pad[2], yb + pad[3], -0.012), CARD), extras: NOSHADOW });
  const loop = K.edgeLoop(decay.M, decay.m, 240);
  const geo = new Geo(), z = 0, aw = 0.008, TL = 0.05, TS = 0.028, hu = 0.9 * h;
  // the allowed region, a shade above the black
  { const i0 = geo.count, n = loop.length; let cx = 0, cy = 0; for (const p of loop) { cx += p[0] / n; cy += p[1] / n; }
    geo.vert([cx, cy, -0.006], UP, A(C.region)); for (const p of loop) geo.vert([p[0], p[1], -0.006], UP, A(C.region));
    for (let k = 0; k < n; k++) geo.I.push(i0, i0 + 1 + k, i0 + 1 + ((k + 1) % n)); }
  // two axes, ticks outward, numbers and the unit
  stroke(geo, [[xa, ya - aw / 2], [xa, yb]], aw, A(C.axis), z); stroke(geo, [[xa - aw / 2, ya], [xb, ya]], aw, A(C.axis), z);
  for (const v of xt) { stroke(geo, [[v, ya], [v, ya - TL]], aw, A(C.axis), z); text(geo, v.toFixed(d), v, ya - TL - 0.045 - h / 2, h, A(C.text), z, 0.5); }
  for (const v of yt) { stroke(geo, [[xa, v], [xa - TL, v]], aw, A(C.axis), z); text(geo, v.toFixed(d), xa - TL - 0.04, v, h, A(C.text), z, 1); }
  for (const v of xm) stroke(geo, [[v, ya], [v, ya - TS]], aw, A(C.axis), z);
  for (const v of ym) stroke(geo, [[xa, v], [xa - TS, v]], aw, A(C.axis), z);
  text(geo, 'GeV\u00b2', xb, ya - TL - 0.045 - h - 0.075 - hu / 2, hu, A(C.unit), z, 1);
  text(geo, 'GeV\u00b2', xa, yb + 0.10 + hu / 2, hu, A(C.unit), z, 1);
  node(`${name}_frame`, P, { mesh: mesh(`${name}_frame`, geo), extras: NOSHADOW });
  // the edge: a pale line on a faint wider one
  node(`${name}_edge`, P, { mesh: mesh(`${name}_edge`, stroke(stroke(new Geo(), loop.filter((_, k) => k % 4 === 0), 0.05, A(C.halo), 0.0005, true), loop, 0.014, A(C.edge), 0.002, true)), extras: NOSHADOW });
  empty(`label_${name}`, P, [xa + 0.10, yb + 0.18, 0]);
  empty(`label_${name}_x`, P, [xa + 0.25, ya - 0.56, 0]);
  empty(`label_${name}_y`, P, [xa - 0.20, yb + 0.40, 0]);
  return { node: P, loop };
};

// ---------------------------------------------------------------- arrows (momenta), to scale
const SHAFT = 0.026, HEAD_L = 0.15, HEAD_R = 0.066;
const arrowMesh = {};
const arrowMeshes = (key, rgb) => {
  if (!arrowMesh[key]) {
    const m = solid(`arrow_${key}`, rgb), lit = (name, geo) => g.mesh(name, [{ geo: geo.out(), material: m }]);
    arrowMesh[key] = [lit(`shaft_${key}`, new Geo().tubeX(0, 1, SHAFT, SHAFT, 16, null, null, true)), lit(`head_${key}`, new Geo().tubeX(0, HEAD_L, HEAD_R, 0, 20, null, null, true))];
  }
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
/** A label's place on an arrow: at its tip, or halfway along its shaft (where arrows meet head to tail). */
const arrowLabel = (label, name, where = 'tip') => (where === 'tip' ? empty(label, `${name}_head`, [HEAD_L, 0, 0]) : empty(label, `${name}_shaft`, [0.5, 0, 0]));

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
// a grey rim round a parent, so that it shows on a cream page too: a disc through the sphere's middle, so the ring
// stays even wherever the camera stands
const parentRim = mesh('parent_rim', dot(new Geo(), [0, 0], 0.104, A(C.rim), 0, 28));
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
  node('two', null, { t: PLACE.two });
  // its parent is the draft's one part, two_parent (scene.yaml)
  node('two_rim', 'two', { mesh: parentRim, extras: NOSHADOW });
  node('two_rot', 'two', { r: turns[0] });
  const twoPose = (k, f) => [arrowPose([p2 * f, 0]), arrowPose([-p2 * f, 0])];
  arrow('two_phi', 'two_rot', 'phi', C.phi, twoPose(0, 1)[0]);
  arrow('two_pi', 'two_rot', 'pi', C.pi, twoPose(0, 1)[1]);
  arrowLabel('label_two_phi', 'two_phi'); arrowLabel('label_two_pi', 'two_pi');
  empty('label_two', 'two', [-1.13, 1.5, 0]);
  // three daughters: D_s+ → K+ K− π+
  node('star', null, { t: PLACE.star });
  node('star_parent', 'star', { mesh: parentSphere, extras: NOSHADOW });
  node('star_rim', 'star', { mesh: parentRim, extras: NOSHADOW });
  node('star_rot', 'star', { r: turns[0] });
  const starPose = (k, f) => K.inPlane(DS.M, DS.m, ...starDecays[k], 0).vecs.map((v) => arrowPose([v[0] * f, v[1] * f]));
  DAUGHTER.forEach(([key, rgb], i) => arrow(`star_${key}`, 'star_rot', key, rgb, starPose(0, 1)[i]));
  DAUGHTER.forEach(([key]) => arrowLabel(`label_star_${key}`, `star_${key}`));
  empty('label_star', 'star', [-0.77, 1.5, 0]);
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
const ds = plot('ds', DS, { at: PLACE.ds, ...DSF, xt: [1.0, 2.0, 3.0], xm: [1.5, 2.5, 3.5], yt: [0.5, 1.0, 1.5, 2.0] });
const dsLoop = ds.loop;
// the six lines m_ij = m_i + m_j and m_ij = M − m_k, and the one point where the edge touches each
{
  const geo = new Geo(), marks = new Geo(), Sum = K.massSum(DS.M, DS.m), z = 0.0012;
  const [x0, x1] = K.range(DS.M, DS.m, '12'), [y0, y1] = K.range(DS.M, DS.m, '23'), [z0, z1] = K.range(DS.M, DS.m, '13');
  // a line x + y = c inside the frame
  const diag = (c) => { const pts = []; for (const x of [DSF.xa, DSF.xb]) { const y = c - x; if (y >= DSF.ya && y <= DSF.yb) pts.push([x, y]); } for (const y of [DSF.ya, DSF.yb]) { const x = c - y; if (x > DSF.xa && x < DSF.xb) pts.push([x, y]); } return pts.sort((a, b) => a[0] - b[0]); };
  const L = A(C.limit);
  for (const x of [x0, x1]) dashed(geo, [x, DSF.ya], [x, DSF.yb], 0.007, L, z, 0.05, 0.035);
  for (const y of [y0, y1]) dashed(geo, [DSF.xa, y], [DSF.xb, y], 0.007, L, z, 0.05, 0.035);
  for (const zz of [z0, z1]) { const [a, b] = diag(Sum - zz); dashed(geo, a, b, 0.007, L, z, 0.05, 0.035); }
  const touch = {};
  for (const pair of ['12', '23', '13']) {
    const { m, toPlot } = K.relabel(DS.M, DS.m, pair), [lo, hi] = K.range(DS.M, m, '12');
    touch[pair] = [lo, hi].map((s) => toPlot(s, K.edge(DS.M, m, s)[0]));
    for (const p of touch[pair]) ring(marks, p, 0.030, 0.044, A(C.dot), 0.003);
  }
  node('ds_limits', ds.node, { mesh: mesh('ds_limits', geo), extras: NOSHADOW });
  node('ds_touch', ds.node, { mesh: mesh('ds_touch', marks), extras: NOSHADOW });
  // each label beside the ring where its own line touches the edge
  const beside = ([x, y], dx, dy) => [x + dx, y + dy, 0];
  empty('label_ds_xlo', ds.node, beside(touch['12'][0], 0.09, 0));       // m(K+K−) = 2 mK: the kaons move together
  empty('label_ds_xhi', ds.node, beside(touch['12'][1], 0.09, 0.02));    // m(K+K−) = M − mπ: the pion at rest
  empty('label_ds_ylo', ds.node, beside(touch['23'][0], 0, -0.10));      // m(K−π+) = mK + mπ: K− and the pion move together
  empty('label_ds_diag', ds.node, beside(touch['13'][1], 0.08, 0.05));   // m(K+π+) = M − mK: the K− at rest
  empty('label_ds_edge', ds.node, [2.45, K.edge(DS.M, DS.m, 2.45)[1], 0]);
}
// computed decays: flat, and through the φ(1020)
dots('ds_flat', ds.node, smp.flat.points, C.dot, 0.012);
dots('ds_phi', ds.node, smp.phi.points, C.phi, 0.010);
{
  const xf = PHI.mR ** 2, [lo, hi] = K.edge(DS.M, DS.m, xf);
  empty('label_phi_low', ds.node, [xf + 0.06, lo + 0.04, 0]);
  empty('label_phi_high', ds.node, [xf + 0.06, hi - 0.04, 0]);
  empty('label_phi_mid', ds.node, [xf + 0.06, (lo + hi) / 2, 0]);
  empty('label_ds_flat', ds.node, [2.25, K.edge(DS.M, DS.m, 2.25)[1], 0]);
  // the x title for the steps with a long caption (flat, phi): just above the x axis, right of the y axis, below the
  // edge (whose lowest point is at 0.401 GeV²), so that a phone's caption leaves it clear
  empty('label_ds_xaxis', ds.node, [1.05, 0.31, 0]);
}

// ================================================================ the triangle, and a point that moves on the plot
const TRI_AT = PLACE.tri;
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
// the moving point: an amber ring with a pale middle, and dashed lines to both axes
const pointMesh = mesh('point', dot(ring(new Geo(), [0, 0], 0.048, 0.068, A(C.dot), 0.006), [0, 0], 0.026, A(C.core), 0.0065, 16));
const gx = mesh('guide_x', dashed(new Geo(), [0, 0], [0, -1], 0.007, A(C.guide), 0.005, 0.03, 0.025));
const gy = mesh('guide_y', dashed(new Geo(), [0, 0], [-1, 0], 0.007, A(C.guide), 0.005, 0.03, 0.025));
/** A set of arrows (`group`) and a point on the plot (`group`_pt, with lines to both axes) moving together along `path`. */
const follow = (group, clip, layout, path, dt) => {
  node(group, null, { t: TRI_AT });
  if (layout === fromParent) { node(`${group}_parent`, group, { mesh: parentSphere, extras: NOSHADOW }); node(`${group}_rim`, group, { mesh: parentRim, extras: NOSHADOW }); }
  const poses = path.map(([x, y]) => layout(x, y));
  DAUGHTER.forEach(([key, rgb], i) => arrow(`${group}_${key}`, group, key, rgb, poses[0][i]));
  DAUGHTER.forEach(([key]) => arrowLabel(`label_${group}_${key}`, `${group}_${key}`, layout === fromParent ? 'tip' : 'middle'));
  const pt = `${group}_pt`;
  node(pt, ds.node, { t: [r6(path[0][0]), r6(path[0][1]), 0], mesh: pointMesh, extras: NOSHADOW });
  node(`${pt}_gx`, pt, { s: [1, r6(path[0][1] - DSF.ya), 1], mesh: gx, extras: NOSHADOW });
  node(`${pt}_gy`, pt, { s: [r6(path[0][0] - DSF.xa), 1, 1], mesh: gy, extras: NOSHADOW });
  empty(`label_${pt}`, pt, [0.10, 0.10, 0]);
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
  node('closed', null, { t: PLACE.closed });
  const poses = starDecays.map(([x, y]) => headToTail(x, y));
  DAUGHTER.forEach(([key, rgb], i) => arrow(`closed_${key}`, 'closed', key, rgb, poses[0][i]));
  DAUGHTER.forEach(([key]) => arrowLabel(`label_closed_${key}`, `closed_${key}`, 'middle'));
  DAUGHTER.forEach(([key], i) => {
    const ks = []; poses.forEach((ps, k) => { ks.push([k * DT, ps[i]]); ks.push([k * DT + 1.0, ps[i]]); }); ks.push([NSTAR * DT, poses[0][i]]);
    arrowTrack('closing', `closed_${key}`, ks);
  });
}

// ================================================================ D0 → K0S π+ π−
const D0F = { xa: 0.0, xb: 2.0, ya: 0.3, yb: 3.1, xt: [0, 1.0, 2.0], xm: [0.5, 1.5], yt: [1.0, 2.0, 3.0], ym: [0.5, 1.5, 2.5] };
const XR = TOY.mR ** 2;
// one plot, a band in each pair
const band = plot('band', D0, { at: PLACE.band, ...D0F });
node('band_more', band.node);
dotsInHalves('band_12', band.node, 'band_more', smp.band12.points, C.b12, 0.013);
dotsInHalves('band_23', band.node, 'band_more', smp.band23.points, C.b23, 0.013);
dotsInHalves('band_13', band.node, 'band_more', smp.band13.points, C.b13, 0.013);
{
  // each band's label outside the edge, to the right of the band's own end (12, 23) or middle (13)
  const r23 = K.relabel(D0.M, D0.m, '23'), r13 = K.relabel(D0.M, D0.m, '13');
  empty('label_band_12', band.node, [XR + 0.05, K.edge(D0.M, D0.m, XR)[1] + 0.09, 0]);
  const ends = K.edge(D0.M, r23.m, XR).map((v) => r23.toPlot(XR, v)).sort((a, b) => b[0] - a[0]);
  empty('label_band_23', band.node, [ends[0][0] + 0.06, ends[0][1], 0]);
  const mid = r13.toPlot(XR, K.yAtCos(D0.M, r13.m, XR, 0));
  empty('label_band_13', band.node, [mid[0] + 0.10, mid[1] + 0.10, 0]);
}
// spin 0, 1, 2: one particle, one place; beside each plot, |P_J(cos θ)|² along the band's middle line
const PROF = 0.5, PROF_X = D0F.xb + 0.14;                    // the profile's width in GeV² where |P_J|² = 1, and its foot
for (const J of [0, 1, 2]) {
  const sp = plot(`s${J}`, D0, { at: PLACE.spin[J], ...D0F, pad: [0.42, 0.46, 0.14 + PROF + 0.14, 0.34] });
  if (J === 1) { node('s1_more', sp.node); dotsInHalves('s1_dots', sp.node, 's1_more', smp.spin1.points, C.dot, 0.013); }
  else dots(`s${J}_dots`, sp.node, smp[`spin${J}`].points, C.dot, 0.013);
  const [lo, hi] = K.edge(D0.M, D0.m, XR), x0 = PROF_X, N = 160;
  const prof = new Geo();
  const curve = Array.from({ length: N + 1 }, (_, k) => { const y = lo + (hi - lo) * k / N; return [x0 + PROF * K.legendre(J, K.cosTheta12(D0.M, D0.m, XR, y)) ** 2, y]; });
  for (let k = 0; k < N; k++) prof.poly([[x0, curve[k][1], 0.0005], [curve[k][0], curve[k][1], 0.0005], [curve[k + 1][0], curve[k + 1][1], 0.0005], [x0, curve[k + 1][1], 0.0005]], A(dim(C.dot, 0.045)), UP);
  stroke(prof, [[x0, lo], [x0, hi]], 0.008, A(C.axis), 0.001);
  stroke(prof, curve, 0.014, A(C.dot), 0.002);
  dashed(prof, [XR, lo], [x0, lo], 0.006, A(C.axis), 0.001, 0.03, 0.03); dashed(prof, [XR, hi], [x0, hi], 0.006, A(C.axis), 0.001, 0.03, 0.03);
  node(`s${J}_profile`, sp.node, { mesh: mesh(`s${J}_profile`, prof), extras: NOSHADOW });
  empty(`label_s${J}_profile`, sp.node, [x0 - 0.06, D0F.ya - 0.62, 0]);
  if (J === 2) {
    // the zeros, cos θ12 = ±1/√3: across the band (m12 from mR − 2Γ to mR + 2Γ) and on the profile
    const zg = new Geo(), c0 = 1 / Math.sqrt(3);
    for (const c of [c0, -c0]) {
      stroke(zg, Array.from({ length: 21 }, (_, k) => { const xx = (TOY.mR - 2 * TOY.G + 4 * TOY.G * k / 20) ** 2; return [xx, K.yAtCos(D0.M, D0.m, xx, c)]; }), 0.014, A(C.zero), 0.006);
      const y = K.yAtCos(D0.M, D0.m, XR, c);
      stroke(zg, [[x0 - 0.05, y], [x0 + 0.13, y]], 0.014, A(C.zero), 0.006);
    }
    node('s2_zeros', sp.node, { mesh: mesh('s2_zeros', zg), extras: NOSHADOW });
    empty('label_s2_zero_hi', sp.node, [XR + 0.16, K.yAtCos(D0.M, D0.m, XR, -c0), 0]);
    empty('label_s2_zero_lo', sp.node, [XR + 0.16, K.yAtCos(D0.M, D0.m, XR, c0), 0]);
    empty('label_s2_mid', sp.node, [x0 + PROF * 0.25 + 0.05, K.yAtCos(D0.M, D0.m, XR, 0), 0]);
    empty('label_s2_end', sp.node, [x0 + PROF + 0.05, K.yAtCos(D0.M, D0.m, XR, 1) + 0.02, 0]);
  }
}
// two amplitudes that add: the same two bands, in phase and opposite
for (const [k, key] of [[0, 'same'], [1, 'opposite']]) {
  const ip = plot(`i${k}`, D0, { at: PLACE.cross[k], ...D0F });
  if (k === 0) { node('i0_more', ip.node); dotsInHalves('i0_dots', ip.node, 'i0_more', smp[key].points, C.dot, 0.012); }
  else dots(`i${k}_dots`, ip.node, smp[key].points, C.dot, 0.012);
  empty(`label_i${k}_cross`, ip.node, [XR + 0.16, TOY2.mR ** 2 - 0.22, 0]);
  empty(`label_i${k}_top`, ip.node, [D0F.xa + 0.10, D0F.yb + 0.18, 0]);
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
  // a point of the figure's axes (GeV²) → the piece's metres, through the ticks measured in figures.json
  const lin1 = (v, [a, b], [pa, pb]) => pa + (pb - pa) * (v - a) / (b - a);
  const place = (x, y) => [W * (lin1(x, f.axes.x.values, f.axes.x.pixels) / f.pixels[0] - 0.5), H * (0.5 - lin1(y, f.axes.y.values, f.axes.y.pixels) / f.pixels[1]), 0.01];
  for (const [name, p] of Object.entries(f.places)) empty(`label_${f.id}_${name}`, f.id, place(...p));
  empty(`label_${f.id}`, f.id, [-W / 2 + 0.02, H / 2 + 0.16, 0]);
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
