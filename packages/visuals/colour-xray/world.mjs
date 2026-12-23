// The escape of colour-xray's scene spec (scene.yaml, part `world`, form gltf-builder): everything the explainer draws
// but the X-ray tube's housing (the spec's one solid part). Pieces, each under its own node:
//
//   xray     the set-up at ten times life size (1 unit = 1 mm under a node scaled 0.01): the tube's window and the
//            beam, a hand lying on a detector of pixel chips, and the pictures that detector gives (lib/*.png, baked by
//            bake/xray.py from the same meshes, NIST's attenuation and a spectrum of this model's).
//   chart    how strongly soft tissue, bone, iodine and gadolinium absorb X-rays, per gram, from 20 to 120 keV
//            (data/nist-xcom.csv, log-log between NIST's rows; the K edges as NIST gives them).
//   atom     an iodine atom as shells: why its absorption jumps at 33.2 keV.
//   pulses   a pixel's pulses against four thresholds, and the four counters.
//   ct       the tube and a camera turning round the wrist, and the hand in colour.
//
// What is drawn from a source: the curves (NIST), the K-edge energies (NIST), the hand's skin and bones (lib/hand.mesh,
// see bake/hand.py for where they come from), the pictures (computed from those). What is this model's own (facts.md,
// "The model's own choices"): the spectrum, the thresholds, the contrast-filled vessels, the colours, the sizes of
// the tube and detector, the pulses' shapes and every speed.
//
// Light. Scienced's stage has no bloom and no additive blending, so what glows is unlit, some of it alpha blended.
// Nothing casts a shadow.
//
//   build(g, ctx) → { clips, anchors, stats }
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { Geo, v3, quat, linRgb, TAU } from '../lib/scienced/shapes.mjs';
import { runs, widthOf } from './lib/font5x7.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const rad = (d) => (d * Math.PI) / 180;
const smooth = (k) => k * k * (3 - 2 * k);
const r4 = (v) => Math.round(v * 10000) / 10000;

// data/nist-xcom.csv → { material: [[keV, mu/rho, edge]...] }; log-log between rows, the edge kept as a step
export function readNist(file = join(HERE, 'data/nist-xcom.csv')) {
  const out = {};
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (!line || line.startsWith('#') || line.startsWith('material')) continue;
    const [m, e, edge, mu] = line.split(',');
    (out[m] ??= []).push([Number(e), Number(mu), edge]);
  }
  return out;
}
/** mu/rho of a material at E keV: log-log between the tabulated rows; at an edge's energy, the value above it. */
export function muRho(rows, E) {
  for (let i = 0; i < rows.length - 1; i++) {
    const [e0, m0] = rows[i], [e1, m1] = rows[i + 1];
    if (e1 === e0) continue;                                   // the two rows of an edge
    if (E >= e0 && E < e1) return Math.exp(Math.log(m0) + (Math.log(m1) - Math.log(m0)) * (Math.log(E) - Math.log(e0)) / (Math.log(e1) - Math.log(e0)));
  }
  return rows[rows.length - 1][1];
}

// lib/hand.mesh: 'MESH', uint32 header length, JSON header, then per part float32 positions, uint16 indices, a byte of
// occlusion a vertex (the header's `parts` say how many of each, in order)
function readMesh(file) {
  const b = readFileSync(file);
  if (b.subarray(0, 4).toString() !== 'MESH') throw new Error(`${file}: not a mesh`);
  const hl = b.readUInt32LE(4), head = JSON.parse(b.subarray(8, 8 + hl).toString());
  let o = 8 + hl;
  const parts = {};
  for (const p of head.parts) {
    const P = new Float32Array(p.vertices * 3), I = new Uint16Array(p.triangles * 3);
    for (let i = 0; i < P.length; i++, o += 4) P[i] = Math.round(b.readFloatLE(o) * 16384) / 16384;
    for (let i = 0; i < I.length; i++, o += 2) I[i] = b.readUInt16LE(o);
    if (p.ao) { parts[p.name] = { P, I, AO: new Uint8Array(b.subarray(o, o + p.vertices)) }; o += p.vertices; }
    else parts[p.name] = { P, I };
    o += (4 - (o % 4)) % 4;
  }
  return { head, parts };
}
function normalsOf(P, I) {
  const N = new Float64Array(P.length);
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3;
    const n = v3.cross([P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]]);
    for (const k of [a, b, c]) { N[k] += n[0]; N[k + 1] += n[1]; N[k + 2] += n[2]; }
  }
  const out = new Float32Array(P.length);
  for (let i = 0; i < N.length; i += 3) { const n = v3.norm([N[i], N[i + 1], N[i + 2]]); for (let k = 0; k < 3; k++) out[i + k] = Math.round(n[k] * 256) / 256; }
  return out;
}

export const THRESHOLDS = [20, 33, 50, 70];             // keV, this model's; the last range ends at the tube's 120 kV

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
// the palette: the materials' colours (chosen, as the text says) and the photons'
const C = {
  tissue: linRgb(0.93, 0.50, 0.40), bone: linRgb(0.94, 0.91, 0.82), iodine: linRgb(0.98, 0.76, 0.20), gad: linRgb(0.45, 0.78, 1.0),
  photon: linRgb(0.80, 0.90, 1.0), axis: linRgb(0.62, 0.66, 0.72), grid: linRgb(0.30, 0.33, 0.38), ink: linRgb(0.86, 0.89, 0.93),
  warm: linRgb(0.98, 0.66, 0.24), pale: linRgb(0.90, 0.95, 1.0), dim: linRgb(0.40, 0.44, 0.50),
};
const M = {
  glow: unlit('glow', [1, 1, 1, 1], { ...BLEND, ...BOTH }),      // vertex colours and alpha: curves, beams, marks
  solidGlow: unlit('light', [1, 1, 1, 1], BOTH),                 // the same, opaque
  steel: pbr('steel', linRgb(0.30, 0.32, 0.35), 0.9, 0.35),
  dark: pbr('dark_metal', linRgb(0.07, 0.075, 0.085), 0.5, 0.5),
  board: pbr('board', linRgb(0.03, 0.10, 0.07), 0.1, 0.6),
  sensor: pbr('sensor', linRgb(0.18, 0.19, 0.21), 0.6, 0.32),
};
const mesh = (name, geo, material, unlitGeo = true) => g.mesh(name, [{ geo: geo.out({ unlit: unlitGeo }), material }]);
const rect = (geo, x0, y0, x1, y1, z, col) => geo.poly([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], col, [0, 0, 1]);
// a line drawn in a plane of constant z, `w` wide; col: rgba, or a function of 0..1 along it
const stroke = (geo, pts, w, col, z = 0) => {
  const i0 = geo.count;
  pts.forEach((p, k) => {
    const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)], d = v3.norm([b[0] - a[0], b[1] - a[1], 0]), n = [-d[1] * w / 2, d[0] * w / 2];
    const c = typeof col === 'function' ? col(k / (pts.length - 1)) : col;
    geo.vert([p[0] - n[0], p[1] - n[1], z], [0, 0, 1], c); geo.vert([p[0] + n[0], p[1] + n[1], z], [0, 0, 1], c);
  });
  for (let k = 0; k < pts.length - 1; k++) { const a = i0 + k * 2; geo.I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  return geo;
};
const dashed = (geo, p0, p1, w, col, on = 0.05, off = 0.04, z = 0) => {
  const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  for (let s = 0; s < L - 1e-9; s += on + off) { const a = s / L, b = Math.min(L, s + on) / L; stroke(geo, [v3.lerp(p0, p1, a), v3.lerp(p0, p1, b)], w, col, z); }
  return geo;
};
// text in the 5 x 7 dot-matrix font, its left edge at x (or centred), cell size d
const text = (geo, s, x, y, d, col, { centre = false, right = false, z = 0 } = {}) => {
  const w = widthOf(s) * d, x0 = centre ? x - w / 2 : right ? x - w : x;
  for (const u of runs(s)) rect(geo, x0 + u.x0 * d, y - (u.row + 0.9) * d, x0 + u.x1 * d, y - u.row * d, z, col);
  return geo;
};
const ring = (geo, c, r0, r1, col, z = 0, n = 64) => {
  const i0 = geo.count;
  for (let s = 0; s <= n; s++) { const a = (s / n) * TAU; geo.vert([c[0] + r0 * Math.cos(a), c[1] + r0 * Math.sin(a), z], [0, 0, 1], col); geo.vert([c[0] + r1 * Math.cos(a), c[1] + r1 * Math.sin(a), z], [0, 0, 1], col); }
  for (let s = 0; s < n; s++) { const a = i0 + s * 2; geo.I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  return geo;
};
const empty = (name, parent, t) => { anchors.push(name); return g.node({ name, parent, t }); };

// ---------------------------------------------------------------- clips
const clips = {};
const track = (clip, node, path, keys, step = false) => {
  const times = [], values = [];
  for (const [t, ...v] of keys) {
    let tt = Math.round(t * 1000) / 1000;
    if (times.length && tt <= times[times.length - 1]) tt = Math.round((times[times.length - 1] + 0.001) * 1000) / 1000;
    times.push(tt); values.push(...v.flat());
  }
  (clips[clip] ??= []).push({ node, path, times, values, step });
};
/** Shown (at `full`) in the given intervals, gone otherwise; `end` is the clip's length. */
const onOff = (clip, node, intervals, end, full = 1) => {
  const f = typeof full === 'number' ? [full, full, full] : full;
  const keys = [[0, 0, 0, 0]];
  for (const [a, b] of intervals) { keys.push([a, ...f]); if (b < end) keys.push([b, 0, 0, 0]); }
  keys.push([end, ...(intervals.length && intervals[intervals.length - 1][1] >= end ? f : [0, 0, 0])]);
  track(clip, node, 'scale', keys, true);
};
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
const glide = (t0, t1, a, b, n = 6) => Array.from({ length: n + 1 }, (_, k) => [t0 + (t1 - t0) * k / n, ...v3.lerp(a, b, ease(k / n))]);

const NIST = readNist();

// ================================================================ chart: absorption per gram against energy
// metres, in the plane z = 0. x: log10 of the energy from 20 to 120 keV; y: log10 of mu/rho from 0.1 to 60 cm2/g.
const CH = { x0: -1.9, x1: 1.9, y0: -1.15, y1: 1.15, e0: 20, e1: 120, m0: 0.1, m1: 60 };
const cx = (E) => CH.x0 + (CH.x1 - CH.x0) * Math.log(E / CH.e0) / Math.log(CH.e1 / CH.e0);
const cy = (m) => CH.y0 + (CH.y1 - CH.y0) * Math.log(m / CH.m0) / Math.log(CH.m1 / CH.m0);
const EDGE_I = 33.1694, EDGE_GD = 50.2391;             // NIST
{
  const chart = g.node({ name: 'chart', t: [40, 1.6, 0] });
  const ax = new Geo(), grid = new Geo(), ticks = new Geo();
  const AXC = [...C.axis, 1], GRC = [...C.grid, 1];
  stroke(ax, [[CH.x0, CH.y0, 0], [CH.x1 + 0.08, CH.y0, 0]], 0.012, AXC);
  stroke(ax, [[CH.x0, CH.y0, 0], [CH.x0, CH.y1 + 0.08, 0]], 0.012, AXC);
  for (const E of [20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120]) {
    const x = cx(E), major = [20, 30, 50, 100].includes(E);
    stroke(grid, [[x, CH.y0, -0.002], [x, CH.y1, -0.002]], major ? 0.005 : 0.003, [...C.grid, major ? 0.9 : 0.45], -0.002);
    stroke(ax, [[x, CH.y0 - (major ? 0.05 : 0.03), 0], [x, CH.y0, 0]], 0.01, AXC);
    if (major || E === 120) text(ticks, String(E), x, CH.y0 - 0.08, 0.012, AXC, { centre: true });
  }
  for (const m of [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50]) {
    const y = cy(m), major = [0.1, 1, 10].includes(m);
    stroke(grid, [[CH.x0, y, -0.002], [CH.x1, y, -0.002]], major ? 0.005 : 0.003, [...C.grid, major ? 0.9 : 0.45], -0.002);
    stroke(ax, [[CH.x0 - (major ? 0.05 : 0.03), y, 0], [CH.x0, y, 0]], 0.01, AXC);
    if (major || m === 50) text(ticks, String(m), CH.x0 - 0.08, y + 0.042, 0.012, AXC, { right: true });
  }
  g.node({ name: 'chart_axes', parent: chart, mesh: mesh('chart_axes', ax.merge(ticks), M.solidGlow), extras: NOSHADOW });
  g.node({ name: 'chart_grid', parent: chart, mesh: mesh('chart_grid', grid, M.glow), extras: NOSHADOW });
  // the curves, sampled every 0.25 keV; at an edge, a vertical step
  const curve = (name, rows, col, edge) => {
    const geo = new Geo(), pts = [];
    for (let E = CH.e0; E <= CH.e1 + 1e-9; E = Math.round((E + 0.25) * 100) / 100) {
      if (edge && E > edge && E - 0.25 <= edge) { pts.push([cx(edge), cy(muRho(rows, edge - 1e-6)), 0]); pts.push([cx(edge), cy(muRho(rows, edge)), 0]); }
      const m = muRho(rows, E);
      if (m <= CH.m1 && m >= CH.m0) pts.push([cx(E), cy(m), 0]);
    }
    stroke(geo, pts, 0.022, [...col, 1], 0.004);
    g.node({ name, parent: chart, mesh: mesh(name, geo, M.solidGlow), extras: NOSHADOW });
    return pts;
  };
  curve('curve_tissue', NIST.soft_tissue_icru44, C.tissue);
  curve('curve_bone', NIST.bone_cortical_icru44, C.bone);
  g.node({ name: 'chart_agents', parent: chart });
  const pi = curve('curve_iodine', NIST.iodine, C.iodine, EDGE_I);
  const pg = curve('curve_gad', NIST.gadolinium, C.gad, EDGE_GD);
  // the curves of the agents go under chart_agents (a toggle)
  for (const n of ['curve_iodine', 'curve_gad']) {
    const i = g.id(n), j = g.id('chart');
    g.json.nodes[j].children = g.json.nodes[j].children.filter((c) => c !== i);
    (g.json.nodes[g.id('chart_agents')].children ??= []).push(i);
  }
  // the edges: a dashed mark from the axis up to the step
  const marks = new Geo();
  dashed(marks, [cx(EDGE_I), CH.y0, 0.002], [cx(EDGE_I), cy(muRho(NIST.iodine, EDGE_I - 1e-6)), 0.002], 0.008, [...C.iodine, 0.7]);
  dashed(marks, [cx(EDGE_GD), CH.y0, 0.002], [cx(EDGE_GD), cy(muRho(NIST.gadolinium, EDGE_GD - 1e-6)), 0.002], 0.008, [...C.gad, 0.7]);
  g.node({ name: 'chart_edges', parent: 'chart_agents', mesh: mesh('chart_edges', marks, M.glow), extras: NOSHADOW });
  // the four energy ranges of the detector (this model's thresholds), as bands behind the curves
  const bands = new Geo(), edges = [...THRESHOLDS, CH.e1];
  for (let k = 0; k < 4; k++) {
    rect(bands, cx(edges[k]) + 0.004, CH.y0, cx(edges[k + 1]) - 0.004, CH.y1, -0.004, [...(k % 2 ? C.dim : C.pale), k % 2 ? 0.10 : 0.07]);
    dashed(bands, [cx(edges[k]), CH.y0, -0.003], [cx(edges[k]), CH.y1, -0.003], 0.007, [...C.pale, 0.55]);
    text(bands, String(k + 1), (cx(edges[k]) + cx(edges[k + 1])) / 2, CH.y1 - 0.04, 0.016, [...C.pale, 0.8], { centre: true, z: -0.002 });
  }
  g.node({ name: 'chart_bins', parent: chart, mesh: mesh('chart_bins', bands, M.glow), extras: NOSHADOW });
  const at = (pts, E) => pts.reduce((b, p) => (Math.abs(p[0] - cx(E)) < Math.abs(b[0] - cx(E)) ? p : b), pts[0]);
  empty('label_c_tissue', chart, v3.add(at(curvePts(NIST.soft_tissue_icru44), 100), [0, -0.02, 0]));
  empty('label_c_bone', chart, at(curvePts(NIST.bone_cortical_icru44), 26));
  empty('label_c_iodine', chart, at(pi, 70));
  empty('label_c_gad', chart, at(pg, 100));
  empty('label_c_edge_i', chart, [cx(EDGE_I), cy(muRho(NIST.iodine, EDGE_I)), 0]);
  empty('label_c_edge_gd', chart, [cx(EDGE_GD), cy(muRho(NIST.gadolinium, EDGE_GD)), 0]);
  empty('label_c_x', chart, [CH.x1 - 0.2, CH.y0 - 0.14, 0]);
  empty('label_c_y', chart, [CH.x0 + 0.05, CH.y1 + 0.06, 0]);
  empty('label_c_bins', chart, [(cx(33) + cx(50)) / 2, CH.y1, 0]);
}
function curvePts(rows) { const out = []; for (let E = CH.e0; E <= CH.e1; E += 1) out.push([cx(E), cy(muRho(rows, E)), 0]); return out; }

// ================================================================ atom: an iodine atom as shells
// metres, the plane z = 0. Shells by number of electrons: K 2, L 8, M 18, then N and O (25) as one faint ring.
{
  const atom = g.node({ name: 'atom', t: [50, 1.6, 0] });
  const R = { K: 0.32, L: 0.62, M: 0.92, O: 1.22 };
  const geo = new Geo(), el = new Geo();
  ring(geo, [0, 0], R.K - 0.004, R.K + 0.004, [...C.iodine, 0.9]);
  ring(geo, [0, 0], R.L - 0.003, R.L + 0.003, [...C.axis, 0.6]);
  ring(geo, [0, 0], R.M - 0.003, R.M + 0.003, [...C.axis, 0.45]);
  ring(geo, [0, 0], R.O - 0.003, R.O + 0.003, [...C.axis, 0.22], 0, 96);
  g.node({ name: 'atom_shells', parent: atom, mesh: mesh('atom_shells', geo, M.glow), extras: NOSHADOW });
  const nucleus = new Geo().sphere([0, 0, 0], 0.085, 20, 12, [...C.warm, 1]);
  g.node({ name: 'atom_nucleus', parent: atom, mesh: mesh('atom_nucleus', nucleus, M.solidGlow), extras: NOSHADOW });
  const eMesh = mesh('electron', new Geo().sphere([0, 0, 0], 0.028, 12, 8, [...C.photon, 1]), M.solidGlow);
  const place = (n, r, a0) => Array.from({ length: n }, (_, k) => { const a = a0 + (k / n) * TAU; return [r * Math.cos(a), r * Math.sin(a), 0]; });
  const others = [...place(8, R.L, 0.2), ...place(18, R.M, 0.05)];
  g.node({ name: 'atom_electrons', parent: atom, mesh: eMesh, extras: NOSHADOW, instances: { translation: Float32Array.from(others.flat()) } });
  const k1 = [R.K * Math.cos(rad(160)), R.K * Math.sin(rad(160)), 0], k2 = [R.K * Math.cos(rad(-20)), R.K * Math.sin(rad(-20)), 0];
  g.node({ name: 'atom_k1', parent: atom, t: k1, mesh: eMesh, extras: NOSHADOW });
  g.node({ name: 'atom_k2', parent: atom, t: k2, mesh: eMesh, extras: NOSHADOW });
  // two photons from the left: one below the edge (passes), one above it (takes out a K electron and is gone)
  const photon = (name, col) => {
    const p = new Geo(), n = 40;
    stroke(p, Array.from({ length: n + 1 }, (_, i) => { const u = i / n; return [-0.5 + 0.5 * u, 0.035 * Math.sin(u * 5 * TAU), 0]; }), 0.016, (u) => [...col, u ** 1.5], 0.01);
    return g.node({ name, parent: atom, t: [-2.4, 0, 0], s: 0, mesh: mesh(name, p, M.glow), extras: NOSHADOW });
  };
  const YA = 0.58, YB = k1[1];
  photon('atom_ph_low', C.pale);
  photon('atom_ph_high', C.iodine);
  const END = 9;
  // the low one: across the atom and out, untouched
  track('k_edge', 'atom_ph_low', 'translation', [[0, -2.4, YA, 0], [0.4, -2.4, YA, 0], [3.0, 2.6, YA, 0], [END, 2.6, YA, 0]]);
  onOff('k_edge', 'atom_ph_low', [[0.4, 3.0]], END);
  // the high one: to the K electron, gone; the electron leaves
  const T_HIT = 5.6;
  track('k_edge', 'atom_ph_high', 'translation', [[0, -2.4, YB, 0], [4.0, -2.4, YB, 0], [T_HIT, k1[0], YB, 0], [END, k1[0], YB, 0]]);
  onOff('k_edge', 'atom_ph_high', [[4.0, T_HIT]], END);
  const out = v3.add(k1, v3.mul(v3.norm([-0.5, 1, 0]), 1.6));
  track('k_edge', 'atom_k1', 'translation', [[0, ...k1], [T_HIT, ...k1], ...glide(T_HIT, T_HIT + 1.6, k1, out, 8).slice(1), [END - 0.6, ...out], [END, ...k1]]);
  const hole = new Geo(); ring(hole, [0, 0], 0.03, 0.038, [...C.iodine, 0.9], 0.005, 24);
  g.node({ name: 'atom_hole', parent: atom, t: k1, s: 0, mesh: mesh('atom_hole', hole, M.glow), extras: NOSHADOW });
  onOff('k_edge', 'atom_hole', [[T_HIT + 0.1, END - 0.6]], END);
  empty('label_a_nucleus', atom, [0.06, -0.08, 0]);
  empty('label_a_k', atom, [R.K * Math.cos(rad(60)), R.K * Math.sin(rad(60)), 0]);
  empty('label_a_l', atom, [R.L * Math.cos(rad(-55)), R.L * Math.sin(rad(-55)), 0]);
  empty('label_a_outer', atom, [R.O * Math.cos(rad(40)), R.O * Math.sin(rad(40)), 0]);
  empty('label_a_low', atom, [-1.9, YA + 0.06, 0]);
  empty('label_a_high', atom, [-1.9, YB - 0.06, 0]);
  empty('label_a_out', atom, out);
}

// ================================================================ pulses: a pixel's pulses and its four thresholds
// metres, the plane z = 0. y: the pulse's height, proportional to the photon's energy (0 to 120 keV over 2 m); x: time.
{
  const pul = g.node({ name: 'pulses', t: [60, 1.6, 0] });
  const Y0 = -1.0, KEV = 2.0 / 120, X0 = -2.0, X1 = 0.9;
  const ey = (E) => Y0 + E * KEV;
  const base = new Geo();
  stroke(base, [[X0, Y0, 0], [X1, Y0, 0]], 0.012, [...C.axis, 1]);
  stroke(base, [[X0, Y0, 0], [X0, ey(120), 0]], 0.012, [...C.axis, 1]);
  for (const E of [0, 20, 40, 60, 80, 100, 120]) { stroke(base, [[X0 - 0.04, ey(E), 0], [X0, ey(E), 0]], 0.01, [...C.axis, 1]); text(base, String(E), X0 - 0.07, ey(E) + 0.042, 0.012, [...C.axis, 1], { right: true }); }
  g.node({ name: 'pulse_axes', parent: pul, mesh: mesh('pulse_axes', base, M.solidGlow), extras: NOSHADOW });
  const thr = new Geo();
  THRESHOLDS.forEach((E) => dashed(thr, [X0, ey(E), -0.002], [X1 + 0.55, ey(E), -0.002], 0.009, [...C.pale, 0.75], 0.06, 0.04));
  g.node({ name: 'pulse_thresholds', parent: pul, mesh: mesh('pulse_thresholds', thr, M.glow), extras: NOSHADOW });
  // eight photons; the pulse rises fast and falls slower (the shape is this model's)
  const E8 = [26, 44, 71, 38, 58, 23, 90, 35], T8 = E8.map((_, i) => X0 + 0.25 + i * 0.33);
  const shape = (u) => (u < 0 ? 0 : u < 0.18 ? Math.sin((u / 0.18) * Math.PI / 2) : Math.exp(-(((u - 0.18) / 0.32) ** 2) * 2.2));
  E8.forEach((E, i) => {
    const pts = [], n = 36;
    for (let k = 0; k <= n; k++) { const u = -0.05 + (k / n) * 0.75; pts.push([T8[i] + u * 0.3, Y0 + shape(u) * E * KEV, 0.004]); }
    const p = stroke(new Geo(), pts, 0.016, [...C.photon, 1], 0.004);
    g.node({ name: `pulse_${i}`, parent: pul, s: 0, mesh: mesh(`pulse_${i}`, p, M.solidGlow), extras: NOSHADOW });
  });
  // four counters, one a threshold: each counts the pulses that reach it. Digits 0..8, shown one at a time.
  const CXc = X1 + 1.05, cyk = (k) => ey(THRESHOLDS[k]) + 0.06;
  const frame = new Geo();
  for (let k = 0; k < 4; k++) {
    const y = cyk(k), w = 0.36, h = 0.2, c = [...C.axis, 1], s = 0.006;
    rect(frame, CXc - w / 2, y - h / 2, CXc + w / 2, y - h / 2 + s, 0, c); rect(frame, CXc - w / 2, y + h / 2 - s, CXc + w / 2, y + h / 2, 0, c);
    rect(frame, CXc - w / 2, y - h / 2, CXc - w / 2 + s, y + h / 2, 0, c); rect(frame, CXc + w / 2 - s, y - h / 2, CXc + w / 2, y + h / 2, 0, c);
  }
  g.node({ name: 'pulse_counters', parent: pul, mesh: mesh('pulse_counters', frame, M.solidGlow), extras: NOSHADOW });
  const digitMesh = Array.from({ length: 9 }, (_, n) => mesh(`digit_${n}`, text(new Geo(), String(n), 0, 0.045, 0.016, [...C.ink, 1], { centre: true }), M.solidGlow));
  const END = 0.6 + E8.length * 0.75 + 2.4;
  const tOf = (i) => 0.6 + i * 0.75;
  for (let k = 0; k < 4; k++) {
    const hits = E8.map((E, i) => (E >= THRESHOLDS[k] ? tOf(i) + 0.25 : null)).filter((t) => t != null);
    for (let n = 0; n <= hits.length; n++) {
      const name = `count_${k}_${n}`, a = n === 0 ? 0 : hits[n - 1], b = n < hits.length ? hits[n] : END;
      g.node({ name, parent: pul, t: [CXc, cyk(k), 0.002], s: n === hits.length ? 1 : 0, mesh: digitMesh[n], extras: NOSHADOW });
      onOff('sorting', name, [[a, b]], END);
    }
  }
  E8.forEach((_, i) => onOff('sorting', `pulse_${i}`, [[tOf(i), END]], END));
  empty('label_p_axis', pul, [X0 + 0.04, ey(116), 0]);
  empty('label_p_thr', pul, [X1 + 0.1, ey(THRESHOLDS[1]), 0]);
  empty('label_p_pulse', pul, [T8[2] + 0.06, ey(E8[2]), 0]);
  empty('label_p_low', pul, [T8[5] + 0.06, ey(E8[5]), 0]);
  empty('label_p_counters', pul, [CXc, cyk(3) + 0.12, 0]);
}

// ================================================================ xray: the set-up, ten times life size
// 1 unit = 1 mm under a node scaled 0.01. The detector's top is the plane y = 0; the hand lies on it palm down, its long
// axis along +x (lib/hand.json gives its frame); the tube's focal spot is 700 mm above. The pictures (lib/img-*.png)
// cover the area XR of the hand's frame, 1 mm a pixel (bake/xray.py).
const XJ = JSON.parse(readFileSync(join(HERE, 'lib/xray.json'), 'utf8'));
const [AX0, AX1, AZ0, AZ1] = XJ.area_mm;
const AW = AX1 - AX0, AD = AZ1 - AZ0, ACX = (AX0 + AX1) / 2, ACZ = (AZ0 + AZ1) / 2;
const FOCUS = [ACX, 700, 0];
const HANDM = readMesh(join(HERE, 'lib/hand.mesh'));
const S10 = 0.01;
{
  const xr = g.node({ name: 'xray', s: S10 });
  // ---- the detector: a plate tiled with chips the size of a Medipix3 (14.08 mm), on a board
  const TILE = 14.08, GAP = 0.3, DW = AW + 12, DD = AD + 12, DT = 2.0;
  const nTx = Math.ceil(DW / (TILE + GAP)), nTz = Math.ceil(DD / (TILE + GAP));
  const tiles = new Geo();
  for (let i = 0; i < nTx; i++) for (let k = 0; k < nTz; k++) {
    const x = ACX - (nTx * (TILE + GAP)) / 2 + (i + 0.5) * (TILE + GAP), z = ACZ - (nTz * (TILE + GAP)) / 2 + (k + 0.5) * (TILE + GAP);
    tiles.box([x, -DT / 2 - 0.05, z], [TILE, DT, TILE]);
  }
  g.node({ name: 'det_tiles', parent: xr, mesh: mesh('det_tiles', tiles, M.sensor, false), extras: NOSHADOW });
  const boardW = nTx * (TILE + GAP) + 16, boardD = nTz * (TILE + GAP) + 16;
  g.node({ name: 'det_board', parent: xr, mesh: mesh('det_board', new Geo().box([ACX, -DT - 4, ACZ], [boardW, 8, boardD]), M.board, false), extras: NOSHADOW });
  // ---- the beam: from the focal spot to the detector's corners, a faint pyramid with brighter edges
  const beam = new Geo(), corners = [[AX0, AZ0], [AX1, AZ0], [AX1, AZ1], [AX0, AZ1]].map(([x, z]) => [x, 0.2, z]);
  for (let c = 0; c < 4; c++) {
    const a = corners[c], b = corners[(c + 1) % 4];
    beam.poly([FOCUS, a, b], [[...C.photon, 0.10], [...C.photon, 0.02], [...C.photon, 0.02]]);
    beam.poly([FOCUS, b, a], [[...C.photon, 0.10], [...C.photon, 0.02], [...C.photon, 0.02]]);
  }
  g.node({ name: 'beam', parent: xr, mesh: mesh('beam', beam, M.glow), extras: NOSHADOW });
  // the tube's window, under the housing (the spec's solid part)
  g.node({ name: 'tube_window', parent: xr, t: [FOCUS[0], FOCUS[1] + 2, FOCUS[2]], mesh: mesh('tube_window', new Geo().disc(18, 0, 40, [...C.photon, 0.9]).rotate(quat.axis([1, 0, 0], rad(90))), M.solidGlow), extras: NOSHADOW });

  // ---- the hand: skin (opaque, then as glass), bones, and the contrast-filled arteries
  const SKIN = linRgb(0.80, 0.60, 0.50), SKIN_DEEP = linRgb(0.50, 0.27, 0.22);
  const sk = HANDM.parts.skin;
  const skinColor = new Uint8Array(sk.P.length / 3 * 4);
  for (let v = 0; v < sk.P.length / 3; v++) {
    const k = Math.min(1, sk.AO[v] / 255 / 0.62) ** 1.35, x = sk.P[v * 3];
    const fade = smooth(Math.min(1, Math.max(0, (x - (AX0 + 4)) / 26)));      // the forearm fades out where the picture ends
    const c = v3.mul(v3.lerp(SKIN_DEEP, SKIN, k), (0.42 + 0.58 * k) * fade);
    skinColor.set([Math.round(c[0] * 255), Math.round(c[1] * 255), Math.round(c[2] * 255), Math.round(255 * fade)], v * 4);
  }
  const shared = (P, I) => ({ pos: g.accessor(P, 'VEC3', { minmax: true, target: 34962 }), nrm: g.accessor(normalsOf(P, I), 'VEC3', { target: 34962 }), idx: g.accessor(I, 'SCALAR', { target: 34963 }) });
  const sharedMesh = (name, acc, material, color) => {
    const attributes = { POSITION: acc.pos, NORMAL: acc.nrm };
    if (color) attributes.COLOR_0 = color;
    g.json.meshes.push({ name, primitives: [{ attributes, indices: acc.idx, material }] });
    return g.json.meshes.length - 1;
  };
  const skinAcc = shared(sk.P, sk.I), skinCol = g.accessor(skinColor, 'VEC4', { normalized: true, target: 34962 });
  const mSkin = sharedMesh('skin', skinAcc, pbr('skin', [1, 1, 1, 1], 0, 0.55, BLEND), skinCol);
  const mGlass = sharedMesh('skin_glass', skinAcc, pbr('skin_glass', [...linRgb(0.95, 0.62, 0.52), 0.16], 0, 0.3, { ...BLEND, ...BOTH }));
  const mGlassRed = sharedMesh('skin_colour', skinAcc, pbr('skin_colour', [...C.tissue, 0.30], 0, 0.4, { ...BLEND, ...BOTH }));
  const boneParts = Object.keys(HANDM.parts).filter((k) => k !== 'skin');
  const boneAcc = boneParts.map((k) => shared(HANDM.parts[k].P, HANDM.parts[k].I));
  const mBone = boneAcc.map((a, i) => sharedMesh(`bone_${boneParts[i]}`, a, pbr('bone', linRgb(0.86, 0.83, 0.74), 0, 0.62)));
  const mBoneW = boneAcc.map((a, i) => sharedMesh(`bone_${boneParts[i]}_colour`, a, pbr('bone_colour', C.bone, 0, 0.5)));
  // the arteries: round tubes along lib/vessels.json
  const VJ = JSON.parse(readFileSync(join(HERE, 'lib/vessels.json'), 'utf8')).vessels;
  const tubes = new Geo();
  for (const { points, radius } of VJ) {
    const n = 8, i0s = [];
    points.forEach((p, k) => {
      const a = points[Math.max(0, k - 1)], b = points[Math.min(points.length - 1, k + 1)], d = v3.norm(v3.sub(b, a));
      const u = v3.norm(v3.cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), w = v3.cross(d, u);
      i0s.push(tubes.count);
      for (let s = 0; s < n; s++) { const t = (s / n) * TAU, nr = v3.add(v3.mul(u, Math.cos(t)), v3.mul(w, Math.sin(t))); tubes.vert(v3.add(p, v3.mul(nr, radius)), nr); }
    });
    for (let k = 0; k < points.length - 1; k++) for (let s = 0; s < n; s++) {
      const a = i0s[k] + s, b = i0s[k] + ((s + 1) % n), c = i0s[k + 1] + s, d = i0s[k + 1] + ((s + 1) % n);
      tubes.I.push(a, b, c, b, d, c);
    }
  }
  const vesselMesh = mesh('arteries', tubes, pbr('iodine_blood', C.iodine, 0, 0.4, { emissiveFactor: v3.mul(C.iodine, 0.35) }), false);
  const hand = g.node({ name: 'hand', parent: xr });
  g.node({ name: 'hand_skin', parent: hand, mesh: mSkin, extras: NOSHADOW });
  g.node({ name: 'hand_inside', parent: hand });
  g.node({ name: 'hand_glass', parent: 'hand_inside', mesh: mGlass, extras: NOSHADOW });
  boneParts.forEach((k, i) => g.node({ name: `hand_bone_${k}`, parent: 'hand_inside', mesh: mBone[i], extras: NOSHADOW }));
  g.node({ name: 'hand_arteries', parent: xr, mesh: vesselMesh, extras: NOSHADOW });

  // ---- the photons: a sample from bake/xray.py, straight down from the focal spot's height; each ends at the detector
  // or where it was absorbed. Drawn as short streaks that fly in turn (the clip `photons_fly`).
  const streakMesh = mesh('photon', stroke(new Geo(), [[0, 0, 0], [0, 40, 0]], 1.6, (u) => [...C.photon, (1 - u) ** 1.6], 0).rotate(quat.axis([0, 1, 0], rad(0))), M.glow);
  const streakMesh2 = mesh('photon_b', stroke(new Geo(), [[0, 0, 0], [0, 40, 0]], 1.6, (u) => [...C.photon, (1 - u) ** 1.6], 0).rotate(quat.axis([0, 1, 0], rad(90))), M.glow);
  const ph = g.node({ name: 'photons', parent: xr });
  const PH_END = 12, FLY = 1.1;
  const hits = new Geo();
  XJ.photons.slice(0, 60).forEach(([x, z, stop, E], i) => {
    const name = `ph_${i}`, t0 = 0.3 + (i * (PH_END - FLY - 1.2)) / 60, yEnd = stop > 0 ? stop : 0.4, top = 640;
    const p0 = [x + (FOCUS[0] - x) * (top / 700), top, z + (FOCUS[2] - z) * (top / 700)];
    g.node({ name, parent: ph, t: p0, s: 0 });
    g.node({ name: `${name}_a`, parent: name, mesh: streakMesh, extras: NOSHADOW });
    g.node({ name: `${name}_b`, parent: name, mesh: streakMesh2, extras: NOSHADOW });
    track('photons_fly', name, 'translation', [[0, ...p0], [t0, ...p0], [t0 + FLY * (top - yEnd) / top, x, yEnd, z], [PH_END, x, yEnd, z]]);
    onOff('photons_fly', name, [[t0, t0 + FLY * (top - yEnd) / top + 0.05]], PH_END);
    if (!(stop > 0)) rect(hits, x - 1.2, z - 1.2, x + 1.2, z + 1.2, 0, [...C.photon, 0.0]);
  });

  // ---- the pictures, lying flat; `pic` beside the detector, the four ranges and the three materials further on
  const picMat = (file) => g.material({ name: `pic_${file}`, pbrMetallicRoughness: { baseColorTexture: { index: g.texturePng(readFileSync(join(HERE, `lib/${file}.png`)), file) }, metallicFactor: 0, roughnessFactor: 1 }, extensions: { KHR_materials_unlit: {} } });
  const quad = new Geo();
  for (const [x, z, u, v] of [[AX0, AZ1, 0, 0], [AX1, AZ1, 1, 0], [AX1, AZ0, 1, 1], [AX0, AZ0, 0, 1]]) quad.vert([x - ACX, 0, z - ACZ], [0, 1, 0], null, [u, v]);
  quad.I.push(0, 2, 1, 0, 3, 2);
  const frameGeo = new Geo(), fw = 1.2;
  for (const [x0, z0, x1, z1] of [[-AW / 2 - fw, -AD / 2 - fw, AW / 2 + fw, -AD / 2], [-AW / 2 - fw, AD / 2, AW / 2 + fw, AD / 2 + fw], [-AW / 2 - fw, -AD / 2, -AW / 2, AD / 2], [AW / 2, -AD / 2, AW / 2 + fw, AD / 2]]) frameGeo.poly([[x0, 0, z0], [x0, 0, z1], [x1, 0, z1], [x1, 0, z0]], [...C.axis, 1], [0, 1, 0]);
  const frameMesh = mesh('pic_frame', frameGeo, M.solidGlow);
  const picture = (name, file, parent, t) => {
    const n = g.node({ name, parent, t });
    g.node({ name: `${name}_img`, parent: n, mesh: g.mesh(`${name}_img`, [{ geo: quad.out({ unlit: true }), material: picMat(file) }]), extras: NOSHADOW });
    g.node({ name: `${name}_frame`, parent: n, t: [0, -0.2, 0], mesh: frameMesh, extras: NOSHADOW });
    return n;
  };
  const PX0 = AX1 + 60 + AW / 2;
  picture('pic_grey', 'img-grey', xr, [PX0, 0, ACZ]);
  g.node({ name: 'pics_ranges', parent: xr, t: [PX0 + AW + 120, 0, ACZ] });
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz], k) => picture(`pic_bin${k + 1}`, `img-bin${k + 1}`, 'pics_ranges', [sx * (AW / 2 + 12), 0, sz * (AD / 2 + 12)]));
  g.node({ name: 'pics_materials', parent: xr, t: [PX0 + AW + 120, 0, ACZ + 2 * AD + 160] });
  ['soft', 'bone', 'iodine'].forEach((m, k) => picture(`pic_${m}`, `img-${m}`, 'pics_materials', [0, 0, (k - 1) * (AD + 24)]));
  picture('pic_colour', 'img-colour', xr, [PX0, 0, ACZ + AD + 60]);
  empty('label_x_tube', xr, [FOCUS[0] + 60, FOCUS[1] + 20, 0]);
  empty('label_x_beam', xr, v3.lerp(FOCUS, corners[2], 0.5));
  empty('label_x_det', xr, [AX1 - 10, -2, AZ1]);
  empty('label_x_hand', xr, [ACX + 40, 30, AZ0 + 30]);
  empty('label_x_pic', xr, [PX0 - AW / 2 + 20, 0, ACZ + AD / 2]);
  empty('label_x_colour', xr, [PX0 - AW / 2 + 20, 0, ACZ + AD + 60 + AD / 2]);
  ['1', '2', '3', '4'].forEach((k, i) => empty(`label_x_bin${k}`, `pic_bin${k}`, [-AW / 2 + 30, 0, -AD / 2]));
  ['soft', 'bone', 'iodine'].forEach((m) => empty(`label_x_${m}`, `pic_${m}`, [-AW / 2 + 30, 0, -AD / 2]));

  // ================================================================ ct: the tube and a camera turning round the wrist
  // In the xray frame: a ring about the x axis at the wrist; the hand in the colours of the pictures.
  const LM = JSON.parse(readFileSync(join(HERE, 'lib/hand.json'), 'utf8'));
  const ctAt = [LM.wrist.centre[0] + 10, 0, 0];
  const ct = g.node({ name: 'ct', parent: xr, t: [0, 0, -420] });
  const ctHand = g.node({ name: 'ct_hand', parent: ct });
  g.node({ name: 'ct_skin', parent: ctHand, mesh: mGlassRed, extras: NOSHADOW });
  boneParts.forEach((k, i) => g.node({ name: `ct_bone_${k}`, parent: ctHand, mesh: mBoneW[i], extras: NOSHADOW }));
  g.node({ name: 'ct_arteries', parent: ctHand, mesh: vesselMesh, extras: NOSHADOW });
  const ringY = 32, RR = 95;
  const gantry = g.node({ name: 'ct_gantry', parent: ct, t: [ctAt[0], ringY, 0] });
  const ringGeo = new Geo();
  { const n = 72, w = 16, d = 9;
    for (let s = 0; s <= n; s++) { const a = (s / n) * TAU, c = Math.cos(a), sn = Math.sin(a);
      for (const [r, x] of [[RR, -w / 2], [RR, w / 2], [RR + d, w / 2], [RR + d, -w / 2]]) ringGeo.vert([x, r * c, r * sn], [0, c, sn]); }
    for (let s = 0; s < n; s++) for (let q = 0; q < 4; q++) { const a = s * 4 + q, b = s * 4 + ((q + 1) % 4), c2 = a + 4, d2 = b + 4; ringGeo.I.push(a, c2, b, b, c2, d2); } }
  g.node({ name: 'ct_ring', parent: gantry, mesh: mesh('ct_ring', ringGeo, M.dark, false), extras: NOSHADOW });
  const rot = g.node({ name: 'ct_rotor', parent: gantry });
  g.node({ name: 'ct_tube', parent: rot, t: [0, RR - 14, 0], mesh: mesh('ct_tube', new Geo().box([0, 0, 0], [26, 22, 34]), M.steel, false), extras: NOSHADOW });
  g.node({ name: 'ct_camera', parent: rot, t: [0, -RR + 10, 0], mesh: mesh('ct_camera', new Geo().box([0, 0, 0], [14, 8, 60]), M.sensor, false), extras: NOSHADOW });
  const fan = new Geo(); fan.poly([[0, RR - 26, 0], [0, -RR + 14, -30], [0, -RR + 14, 30]], [[...C.photon, 0.35], [...C.photon, 0.05], [...C.photon, 0.05]]);
  fan.poly([[0, RR - 26, 0], [0, -RR + 14, 30], [0, -RR + 14, -30]], [[...C.photon, 0.35], [...C.photon, 0.05], [...C.photon, 0.05]]);
  g.node({ name: 'ct_fan', parent: rot, mesh: mesh('ct_fan', fan, M.glow), extras: NOSHADOW });
  { const END = 8, n = 32; track('ct_turn', 'ct_rotor', 'rotation', Array.from({ length: n + 1 }, (_, k) => [END * k / n, ...quat.axis([1, 0, 0], (TAU * k) / n)])); }
  { const END = 24, n = 48; track('ct_spin', 'ct_hand', 'rotation', Array.from({ length: n + 1 }, (_, k) => [END * k / n, ...quat.axis([1, 0, 0], rad(-35 + 70 * (0.5 - 0.5 * Math.cos((TAU * k) / n))))])); }
  empty('label_ct_ring', gantry, [0, RR + 9, 0]);
  empty('label_ct_camera', rot, [0, -RR + 6, 30]);
  empty('label_ct_bone', ctHand, LM.digits.middle.joints.mcp);
  empty('label_ct_vessel', ctHand, VJ[0].points[Math.floor(VJ[0].points.length / 2)]);
  empty('label_ct_skin', ctHand, [LM.digits.index.skin_tip[0] - 10, 20, LM.digits.index.skin_tip[2]]);
}

// ================================================================ spectrum: the tube's photons by energy
// metres, the plane z = 0; bars of 1 keV from bake/xray.py's spectrum (a smooth one of this model's, 120 kV).
{
  const sp = g.node({ name: 'spectrum', t: [70, 1.6, 0] });
  const E = XJ.spectrum_keV, N = XJ.spectrum_photons, top = Math.max(...N);
  const SX0 = -1.9, SX1 = 1.9, SY0 = -1.0, SY1 = 1.0, sx = (e) => SX0 + (SX1 - SX0) * e / 120;
  const geo = new Geo(), ax = new Geo();
  E.forEach((e, i) => { const h = (N[i] / top) * (SY1 - SY0); rect(geo, sx(e - 0.5) + 0.002, SY0, sx(e + 0.5) - 0.002, SY0 + h, 0, [...C.photon, e < 20 ? 0.35 : 0.9]); });
  stroke(ax, [[SX0, SY0, 0], [SX1 + 0.08, SY0, 0]], 0.012, [...C.axis, 1]);
  for (const e of [0, 20, 40, 60, 80, 100, 120]) { stroke(ax, [[sx(e), SY0 - 0.05, 0], [sx(e), SY0, 0]], 0.01, [...C.axis, 1]); text(ax, String(e), sx(e), SY0 - 0.08, 0.012, [...C.axis, 1], { centre: true }); }
  g.node({ name: 'spec_bars', parent: sp, mesh: mesh('spec_bars', geo, M.glow), extras: NOSHADOW });
  g.node({ name: 'spec_axes', parent: sp, mesh: mesh('spec_axes', ax, M.solidGlow), extras: NOSHADOW });
  const peak = E[N.indexOf(top)];
  empty('label_s_peak', sp, [sx(peak), SY1, 0]);
  empty('label_s_max', sp, [sx(119), SY0 + 0.05, 0]);
  empty('label_s_x', sp, [SX1 - 0.2, SY0 - 0.14, 0]);
  empty('label_s_low', sp, [sx(17), SY0 + 0.3, 0]);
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
    extensionsUsed: json.extensionsUsed, extensionsRequired: json.extensionsRequired || [],
    steps: steps.length, toggled: toggle.length,
  };
};
return { clips, anchors, stats: statsOf };
}
