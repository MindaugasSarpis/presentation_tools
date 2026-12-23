// The escape of colour-xray's scene spec (scene.yaml, part `world`, form gltf-builder): everything the explainer draws
// but the X-ray tube's housing (the spec's one solid part). Pieces, each under its own node:
//
//   xray     the set-up at ten times life size (1 unit = 1 mm under a node scaled 0.01): the tube's window and the
//            beam, a hand lying on a detector of pixel chips, and the pictures that detector gives (lib/*.png, baked by
//            bake/xray.py from the same meshes, NIST's attenuation and a spectrum of this model's), each on a board.
//   spectrum the tube's spectrum, as bars.
//   chart    how strongly soft tissue, bone, iodine and gadolinium absorb X-rays, per gram, from 20 to 120 keV
//            (data/nist-xcom.csv, log-log between NIST's rows; the K edges as NIST gives them).
//   atom     an iodine atom as shells: why its absorption jumps at 33.2 keV.
//   pulses   a pixel's pulses against four thresholds, and the four counters.
//   ct       the tube and a camera turning round the wrist, and the hand in colour.
//
// Laid out for a phone. Scienced fits a step's 16:10 view into the window's width and draws each label as a chip of
// a fixed size in pixels, to the right of its anchor, so on a phone 390 px wide a long label has to start at the left
// edge. Every flat piece (the diagrams and the pictures) is therefore drawn on a board 390 x 243.75 units, a unit a
// phone's pixel, which its step's camera fills; the four steps that look at the set-up have an overlay of the same
// kind, square to their camera. Where a label cannot stand on the thing it names, a leader is drawn in the model from
// the thing to the label's dot. A flat diagram has a dark plate behind it, which is the backdrop's own colour on the
// model's black stage and a dark card on a light page (a viewer that does not read the model's backdrop).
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
import { inflateSync } from 'node:zlib';
import { Geo, v3, quat, lin, linRgb, TAU } from '../lib/scienced/shapes.mjs';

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
// the palette: the materials' colours (chosen, as the text says) and the photons'. Every colour has to read on the
// model's black and on Scienced's cream page (a viewer that does not read the model's backdrop draws the page).
const C = {
  tissue: linRgb(0.93, 0.50, 0.40), bone: linRgb(0.94, 0.91, 0.82), iodine: linRgb(0.98, 0.76, 0.20), gad: linRgb(0.45, 0.78, 1.0),
  photon: linRgb(0.80, 0.90, 1.0), deep: linRgb(0.30, 0.52, 0.95), axis: linRgb(0.66, 0.70, 0.76), grid: linRgb(0.36, 0.39, 0.45), ink: linRgb(0.90, 0.92, 0.95),
  warm: linRgb(0.98, 0.66, 0.24), pale: linRgb(0.90, 0.95, 1.0), dim: linRgb(0.40, 0.44, 0.50), lead: linRgb(0.52, 0.60, 0.74),
  ray: linRgb(0.36, 0.64, 1.0),
};
// The diagrams' plate is the backdrop's colour as the viewer's tone curve leaves it: Khronos's neutral curve takes an
// offset from dark colours (x - 6.25 x² of the smallest channel), so the plate is written that much lighter and comes
// out as the backdrop itself, #050507. On the cream page it is a dark card.
const BACK = lin('#050507'), PLATE_X = Math.sqrt(Math.min(...BACK) / 6.25), PLATE = BACK.map((c) => c + PLATE_X - Math.min(...BACK));
const M = {
  glow: unlit('glow', [1, 1, 1, 1], { ...BLEND, ...BOTH }),      // vertex colours and alpha: beams, marks
  solidGlow: unlit('light', [1, 1, 1, 1], BOTH),                 // the same, opaque
  plate: unlit('plate', PLATE, BOTH),
  steel: pbr('steel', linRgb(0.46, 0.50, 0.56), 0.85, 0.36),
  shell: pbr('shell', linRgb(0.62, 0.66, 0.72), 0.15, 0.42),
  dark: pbr('dark_metal', linRgb(0.10, 0.11, 0.13), 0.5, 0.5),
  board: pbr('board', linRgb(0.05, 0.20, 0.14), 0.1, 0.6),
  sensor: pbr('sensor', linRgb(0.30, 0.33, 0.40), 0.55, 0.34),
};
const mesh = (name, geo, material, unlitGeo = true) => g.mesh(name, [{ geo: geo.out({ unlit: unlitGeo }), material }]);
const empty = (name, parent, t) => { anchors.push(name); return g.node({ name, parent, t }); };

// ---------------------------------------------------------------- boards
// A flat diagram is drawn on a board: a node whose unit is one pixel of a phone held upright. Scienced fits the authored
// 16:10 view into the window's width, 390 px on such a phone, so a board is 390 x 243.75 px, x to the right and y down
// from its top left corner, and its camera (scene.yaml, the same for every board) stands 454.84 px in front of its
// middle with a field of 30 degrees. A label is a dot and a chip 29 px high hanging to the dot's right; the chip's
// width is fixed in pixels, so on the phone a long label has to start near the left edge. `tag` places a label by the
// middle of its row; where its dot cannot sit on the thing it names, `lead` draws a line from the thing to the dot.
const BW = 390, BH = 243.75;
const B = (x, y, z = 0) => [x - BW / 2, BH / 2 - y, z];
const PXM = 4 / BW;                                       // the diagrams' boards are 4 m wide
const K_PX = BH / 2 / Math.tan(rad(15));               // a board's camera stands this far from it (454.84), px
const TAG_UP = 9.5;                                       // the anchor is this far above the dot's middle (Scienced's CSS)
const tag = (name, parent, x, yc) => empty(name, parent, B(x, yc - TAG_UP, 2));
const box2 = (geo, x0, y0, x1, y1, z, col) => geo.poly([B(x0, y1, z), B(x1, y1, z), B(x1, y0, z), B(x0, y0, z)], col, [0, 0, 1]);
// a line of straight pieces with square ends, each piece its own quad (opaque lines: the ends overlap at a corner)
const seg = (geo, pts, w, col, z = 0) => {
  for (let k = 0; k < pts.length - 1; k++) {
    const a = pts[k], b = pts[k + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
    if (l < 1e-9) continue;
    const ux = (dx / l) * w / 2, uy = (dy / l) * w / 2;
    geo.poly([[a[0] - ux + uy, a[1] - uy - ux], [b[0] + ux + uy, b[1] + uy - ux], [b[0] + ux - uy, b[1] + uy + ux], [a[0] - ux - uy, a[1] - uy + ux]].map(([x, y]) => B(x, y, z)), col, [0, 0, 1]);
  }
  return geo;
};
// a smooth ribbon through the points; col: rgba, or a function of 0..1 along it (for lines that fade)
const line = (geo, pts, w, col, z = 0) => {
  const i0 = geo.count, P = pts.map(([x, y]) => B(x, y, z));
  P.forEach((p, k) => {
    const a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)], d = v3.norm([b[0] - a[0], b[1] - a[1], 0]), n = [-d[1] * w / 2, d[0] * w / 2];
    const c = typeof col === 'function' ? col(k / (P.length - 1)) : col;
    geo.vert([p[0] - n[0], p[1] - n[1], z], [0, 0, 1], c); geo.vert([p[0] + n[0], p[1] + n[1], z], [0, 0, 1], c);
  });
  for (let k = 0; k < P.length - 1; k++) { const a = i0 + k * 2; geo.I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  return geo;
};
const dash = (geo, p0, p1, w, col, on = 3, off = 2.4, z = 0) => {
  const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  for (let s = 0; s < L - 1e-9; s += on + off) { const a = s / L, b = Math.min(L, s + on) / L; seg(geo, [[p0[0] + (p1[0] - p0[0]) * a, p0[1] + (p1[1] - p0[1]) * a], [p0[0] + (p1[0] - p0[0]) * b, p0[1] + (p1[1] - p0[1]) * b]], w, col, z); }
  return geo;
};
const ring = (geo, c, r0, r1, col, z = 0, n = 72) => {
  const i0 = geo.count, [cx0, cy0] = B(c[0], c[1]);
  for (let s = 0; s <= n; s++) { const a = (s / n) * TAU; geo.vert([cx0 + r0 * Math.cos(a), cy0 + r0 * Math.sin(a), z], [0, 0, 1], col); geo.vert([cx0 + r1 * Math.cos(a), cy0 + r1 * Math.sin(a), z], [0, 0, 1], col); }
  for (let s = 0; s < n; s++) { const a = i0 + s * 2; geo.I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  return geo;
};
const outline = (geo, x0, y0, x1, y1, w, col, z = 0) => seg(geo, [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]], w, col, z);
// Figures drawn as lines, on a cell 4 wide and 7 high (y up); `num` writes them `h` px high with their foot on y.
const FIG = {
  0: [[[2, 7], [3.1, 6.6], [3.8, 5.5], [4, 3.5], [3.8, 1.5], [3.1, 0.4], [2, 0], [0.9, 0.4], [0.2, 1.5], [0, 3.5], [0.2, 5.5], [0.9, 6.6], [2, 7]]],
  1: [[[0.9, 5.5], [2.4, 7], [2.4, 0]]],
  2: [[[0.2, 5.3], [0.6, 6.3], [1.4, 6.9], [2.4, 6.95], [3.3, 6.5], [3.75, 5.5], [3.5, 4.3], [2.6, 3.2], [0.1, 0], [3.95, 0]]],
  3: [[[0.3, 6], [1, 6.75], [2, 7], [3.1, 6.7], [3.7, 5.7], [3.4, 4.5], [2.4, 3.8], [1.5, 3.75]], [[2.4, 3.8], [3.5, 3.2], [3.95, 2], [3.5, 0.7], [2.5, 0.05], [1.4, 0.05], [0.5, 0.5], [0.1, 1.3]]],
  4: [[[3, 0], [3, 7], [0, 2.1], [4, 2.1]]],
  5: [[[3.7, 7], [0.8, 7], [0.4, 3.9], [1.3, 4.5], [2.3, 4.6], [3.3, 4.1], [3.9, 3], [3.9, 1.9], [3.3, 0.6], [2.2, 0.02], [1.1, 0.2], [0.2, 1.1]]],
  6: [[[3.5, 6.4], [2.6, 7], [1.6, 6.8], [0.7, 5.9], [0.15, 4.2], [0.1, 2.3], [0.5, 0.9], [1.4, 0.1], [2.4, 0.05], [3.4, 0.7], [3.9, 2], [3.6, 3.4], [2.7, 4.2], [1.7, 4.2], [0.7, 3.5], [0.15, 2.4]]],
  7: [[[0.1, 7], [3.9, 7], [1.6, 0]]],
  8: [[[2, 3.75], [3.1, 4.3], [3.55, 5.3], [3.2, 6.4], [2, 7], [0.8, 6.4], [0.45, 5.3], [0.9, 4.3], [2, 3.75], [3.3, 3.1], [3.9, 1.9], [3.4, 0.6], [2, 0], [0.6, 0.6], [0.1, 1.9], [0.7, 3.1], [2, 3.75]]],
};
FIG[9] = FIG[6].map((p) => p.map(([x, y]) => [4 - x, 7 - y]));
const numWidth = (s, h) => [...s].reduce((a, ch) => a + (ch === '.' ? 2.2 : 5.5), -1.5) * (h / 7);
const num = (geo, s, x, y, h, col, { align = 'left', z = 0 } = {}) => {
  const k = h / 7, w = Math.max(0.9, 0.13 * h);
  let x0 = align === 'centre' ? x - numWidth(s, h) / 2 : align === 'right' ? x - numWidth(s, h) : x;
  for (const ch of String(s)) {
    if (ch === '.') { box2(geo, x0 - 0.1 * k, y - 1.1 * k, x0 + 1.0 * k, y, z, col); x0 += 2.2 * k; continue; }
    for (const path of FIG[ch]) seg(geo, path.map(([px, py]) => [x0 + px * k, y - py * k]), w, col, z);
    x0 += 5.5 * k;
  }
  return geo;
};
// the plate behind a diagram: the board, less a margin, its corners rounded
const plateMesh = (() => {
  const geo = new Geo(), m = 4, r = 9, pts = [];
  for (const [cx0, cy0, a0] of [[BW - m - r, m + r, -90], [BW - m - r, BH - m - r, 0], [m + r, BH - m - r, 90], [m + r, m + r, 180]]) for (let k = 0; k <= 6; k++) { const a = rad(a0 + k * 15); pts.push(B(cx0 + r * Math.cos(a), cy0 + r * Math.sin(a), -3)); }
  geo.poly(pts.reverse(), null, [0, 0, 1]);
  return mesh('plate', geo, M.plate);
})();
const plate = (name, parent) => g.node({ name, parent, mesh: plateMesh, extras: NOSHADOW });
// the same plate behind a step of the set-up: under the node of the step's leaders (on its overlay, 0.3 of the way to
// what the camera looks at), 1.35 times as far as that, where it fills the view as the overlay does
const backPlate = (name, parent) => g.node({ name, parent, t: [0, 0, -((1.35 - 0.3) / 0.3) * K_PX], s: 1.35 / 0.3, mesh: plateMesh, extras: NOSHADOW });
const LEAD = [...C.lead, 1];
// a leader: from the thing (a small square marks it) through the points to the label's dot at (x, yc)
const lead = (geo, pts, x, yc, z = 1.2) => {
  const last = pts[pts.length - 1];
  const end = last[1] < yc - TAG_UP ? [[x, yc - TAG_UP], [x, yc]] : [[x, yc], [x, yc - TAG_UP]];
  seg(geo, [...pts, ...end], 0.8, LEAD, z);
  box2(geo, pts[0][0] - 1.4, pts[0][1] - 1.4, pts[0][0] + 1.4, pts[0][1] + 1.4, z, LEAD);
  return geo;
};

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
// A board. x: the energy from 20 to 120 keV, y: mu/rho from 0.04 to 60 cm2/g, both logarithmic. The labels of the
// curves stand in the free places of the plot, each with a leader; the two K edges are marked down through the axis
// to their labels' rows under it.
const EDGE_I = 33.1694, EDGE_GD = 50.2391;             // NIST
{
  const chart = g.node({ name: 'chart', t: [40, 1.6, 0], s: PXM });
  const X0 = 36, X1 = 366, Y0 = 172, Y1 = 38, E0 = 20, E1 = 120, M0 = 0.04, M1 = 60;
  const cx = (E) => X0 + (X1 - X0) * Math.log(E / E0) / Math.log(E1 / E0);
  const cy = (m) => Y0 + (Y1 - Y0) * Math.log(m / M0) / Math.log(M1 / M0);
  const ax = new Geo(), grid = new Geo();
  const AXC = [...C.axis, 1];
  seg(ax, [[X0, Y0], [X1 + 5, Y0]], 1.1, AXC); seg(ax, [[X0, Y0], [X0, Y1 - 6]], 1.1, AXC);
  for (const E of [20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120]) {
    const x = cx(E), major = [20, 30, 40, 60, 80, 100, 120].includes(E);          // 50 is left to gadolinium's edge
    if (major && E > 20) seg(grid, [[x, Y0], [x, Y1]], 0.5, [...C.grid, 0.8], -1);
    seg(ax, [[x, Y0], [x, Y0 + (major ? 4 : 2.5)]], 0.9, AXC);
    if (major) num(ax, String(E), x, Y0 + 16, 9.5, AXC, { align: 'centre' });
  }
  for (const m of [0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50]) {
    const y = cy(m), major = [0.1, 1, 10].includes(m);
    if (major) seg(grid, [[X0, y], [X1, y]], 0.5, [...C.grid, 0.8], -1);
    seg(ax, [[X0 - (major ? 4 : 2.5), y], [X0, y]], 0.9, AXC);
    if (major) num(ax, String(m), X0 - 6.5, y + 4.6, 9.5, AXC, { align: 'right' });
  }
  g.node({ name: 'chart_axes', parent: chart, mesh: mesh('chart_axes', ax, M.solidGlow), extras: NOSHADOW });
  plate('chart_plate', 'chart_axes');
  g.node({ name: 'chart_grid', parent: chart, mesh: mesh('chart_grid', grid, M.glow), extras: NOSHADOW });
  // the curves, sampled every 0.25 keV; at an edge, a vertical step
  const curve = (rows, col, edge) => {
    const geo = new Geo(), pts = [];
    for (let E = E0; E <= E1 + 1e-9; E = Math.round((E + 0.25) * 100) / 100) {
      if (edge && E > edge && E - 0.25 <= edge) { pts.push([cx(edge), cy(muRho(rows, edge - 1e-6))]); pts.push([cx(edge), cy(muRho(rows, edge))]); }
      const m = muRho(rows, E);
      if (m <= M1 && m >= M0) pts.push([cx(E), cy(m)]);
    }
    return seg(geo, pts, 2.2, [...col, 1], 0.6);
  };
  const yOn = (rows, x) => cy(muRho(rows, E0 * (E1 / E0) ** ((x - X0) / (X1 - X0))));       // the curve's height at a board x
  const T = NIST.soft_tissue_icru44, Bn = NIST.bone_cortical_icru44, I = NIST.iodine, Gd = NIST.gadolinium;
  // soft tissue: its label under the curve's start, on the axis; bone: in the gap between bone and the agents' curves
  const LT = [44, Y0 - 15], LB = [240, 114.5], LI = [136, 22.5], LG = [240, 44.5];
  g.node({ name: 'curve_tissue', parent: chart, mesh: mesh('curve_tissue', lead(curve(T, C.tissue), [[LT[0], yOn(T, LT[0]) + 1.5]], ...LT), M.solidGlow), extras: NOSHADOW });
  g.node({ name: 'curve_bone', parent: chart, mesh: mesh('curve_bone', lead(curve(Bn, C.bone), [[LB[0], yOn(Bn, LB[0]) - 1.5]], ...LB), M.solidGlow), extras: NOSHADOW });
  g.node({ name: 'chart_agents', parent: chart });
  g.node({ name: 'curve_iodine', parent: 'chart_agents', mesh: mesh('curve_iodine', lead(curve(I, C.iodine, EDGE_I), [[LI[0], yOn(I, LI[0]) - 1.5]], ...LI), M.solidGlow), extras: NOSHADOW });
  g.node({ name: 'curve_gad', parent: 'chart_agents', mesh: mesh('curve_gad', lead(curve(Gd, C.gad, EDGE_GD), [[LG[0], yOn(Gd, LG[0]) - 1.5]], ...LG), M.solidGlow), extras: NOSHADOW });
  // the edges: a dashed mark from each step down to the axis, and on to its label under the axis. Gadolinium's label
  // is too wide to start under its edge on a phone: it starts to the left, and the mark comes down onto its chip.
  const marks = new Geo(), xi = cx(EDGE_I), xg = cx(EDGE_GD), ROW1 = 203, ROW2 = 234, GX = 158;
  dash(marks, [xi, cy(muRho(I, EDGE_I - 1e-6))], [xi, Y0], 1, [...C.iodine, 1], 3, 2.4, 0.4);
  dash(marks, [xg, cy(muRho(Gd, EDGE_GD - 1e-6))], [xg, Y0], 1, [...C.gad, 1], 3, 2.4, 0.4);
  seg(marks, [[xi, Y0 + 1], [xi, ROW2]], 0.8, LEAD, 1.2); seg(marks, [[xi, ROW2], [xi, ROW2 - TAG_UP]], 0.8, LEAD, 1.2);
  seg(marks, [[xg, Y0 + 1], [xg, ROW1 - TAG_UP], [GX, ROW1 - TAG_UP], [GX, ROW1]], 0.8, LEAD, 1.2);
  g.node({ name: 'chart_edges', parent: 'chart_agents', mesh: mesh('chart_edges', marks, M.solidGlow), extras: NOSHADOW });
  // the four energy ranges of the detector (this model's thresholds), as bands behind the curves
  const bands = new Geo(), edges = [...THRESHOLDS, E1];
  for (let k = 0; k < 4; k++) {
    box2(bands, cx(edges[k]) + 0.4, Y1, cx(edges[k + 1]) - 0.4, Y0, -1.6, [...(k % 2 ? C.dim : C.pale), k % 2 ? 0.14 : 0.10]);
    num(bands, String(k + 1), (cx(edges[k]) + cx(edges[k + 1])) / 2, Y1 + 13, 9.5, [...C.pale, 0.85], { align: 'centre', z: -1.4 });
  }
  g.node({ name: 'chart_bins', parent: chart, mesh: mesh('chart_bins', bands, M.glow), extras: NOSHADOW });
  tag('label_c_tissue', chart, ...LT); tag('label_c_bone', chart, ...LB); tag('label_c_iodine', chart, ...LI); tag('label_c_gad', chart, ...LG);
  tag('label_c_edge_i', chart, xi, ROW2); tag('label_c_edge_gd', chart, GX, ROW1);
  tag('label_c_x', chart, 10, ROW1); tag('label_c_y', chart, 7, 20);
  tag('label_c_bins', chart, (cx(33) + cx(50)) / 2, Y1 + 20);
}

// ================================================================ atom: an iodine atom as shells
// A board. Shells by number of electrons: K 2, L 8, M 18, then N and O (25) as one faint ring; not to scale. Two photons
// come from the left: one below the K edge (it passes), one above it (it frees a K electron and is gone; an L electron
// then fills the gap). The shells' labels stand in a column to the right, the photons' in the corners.
{
  const atom = g.node({ name: 'atom', t: [50, 1.6, 0], s: PXM });
  const AC = [118, 122], R = { K: 28, L: 47, M: 66, O: 84 };
  const on = (r, deg) => [AC[0] + r * Math.cos(rad(deg)), AC[1] - r * Math.sin(rad(deg))];
  const geo = new Geo();
  ring(geo, AC, R.K - 0.6, R.K + 0.6, [...C.iodine, 1]);
  ring(geo, AC, R.L - 0.45, R.L + 0.45, [...C.axis, 0.75]);
  ring(geo, AC, R.M - 0.45, R.M + 0.45, [...C.axis, 0.6]);
  ring(geo, AC, R.O - 0.45, R.O + 0.45, [...C.axis, 0.34], 0, 96);
  g.node({ name: 'atom_shells', parent: atom, mesh: mesh('atom_shells', geo, M.glow), extras: NOSHADOW });
  plate('atom_plate', 'atom_shells');
  g.node({ name: 'atom_nucleus', parent: atom, t: B(...AC), mesh: mesh('atom_nucleus', new Geo().sphere([0, 0, 0], 8, 24, 12, [...C.warm, 1]), M.solidGlow), extras: NOSHADOW });
  const eMesh = mesh('electron', new Geo().sphere([0, 0, 0], 2.3, 12, 8, [...C.photon, 1]), M.solidGlow);
  const kMesh = mesh('electron_k', new Geo().sphere([0, 0, 0], 3.3, 14, 8, [...C.pale, 1]), M.solidGlow);
  const LA = Array.from({ length: 8 }, (_, k) => 11.5 + k * 45), MA = Array.from({ length: 18 }, (_, k) => 3 + k * 20);
  const FILL = 5;                                          // the L electron (at 236.5 degrees) that drops into the gap
  const others = [...LA.filter((_, k) => k !== FILL).map((a) => on(R.L, a)), ...MA.map((a) => on(R.M, a))];
  g.node({ name: 'atom_electrons', parent: atom, mesh: eMesh, extras: NOSHADOW, instances: { translation: Float32Array.from(others.flatMap((p) => B(...p))) } });
  const k1 = on(R.K, 240), k2 = on(R.K, 110), lf = on(R.L, LA[FILL]);
  g.node({ name: 'atom_k1', parent: atom, t: B(...k1), mesh: kMesh, extras: NOSHADOW });
  g.node({ name: 'atom_k2', parent: atom, t: B(...k2), mesh: kMesh, extras: NOSHADOW });
  g.node({ name: 'atom_lfill', parent: atom, t: B(...lf), mesh: eMesh, extras: NOSHADOW });
  // a photon: a wave 46 px long, its head at the node's place, fading to its tail; more waves in it at the higher energy
  const photon = (name, col, waves) => {
    const p = new Geo(), n = 60;
    line(p, Array.from({ length: n + 1 }, (_, i) => { const u = i / n; return [BW / 2 - 46 + 46 * u, BH / 2 - 3.2 * Math.sin(u * waves * TAU)]; }), 1.5, (u) => [...col, u ** 1.5], 1);
    return g.node({ name, parent: atom, t: B(0, 0), s: 0, mesh: mesh(name, p, M.glow), extras: NOSHADOW });
  };
  const YA = 104, YB = k1[1], XIN = 14, XOUT = 204;        // the two lanes, where the photons come in and the low one ends
  photon('atom_ph_low', C.pale, 5);
  photon('atom_ph_high', C.iodine, 6);
  const END = 9.4, T_HIT = 5.6, T_OUT = 7.2, T_FILL = 8.0;
  // the low one: across the atom and out, untouched
  track('k_edge', 'atom_ph_low', 'translation', [[0, ...B(XIN, YA, 1)], [0.4, ...B(XIN, YA, 1)], [3.0, ...B(XOUT + 46, YA, 1)], [END, ...B(XOUT + 46, YA, 1)]]);
  onOff('k_edge', 'atom_ph_low', [[0.4, 3.0]], END);
  // the high one: to the K electron, gone; the electron leaves, and an L electron drops into its place
  track('k_edge', 'atom_ph_high', 'translation', [[0, ...B(XIN, YB, 1)], [4.0, ...B(XIN, YB, 1)], [T_HIT, ...B(k1[0], YB, 1)], [END, ...B(k1[0], YB, 1)]]);
  onOff('k_edge', 'atom_ph_high', [[4.0, T_HIT]], END);
  const OUT = [203, 184];
  track('k_edge', 'atom_k1', 'translation', [[0, ...B(...k1)], [T_HIT, ...B(...k1)], ...glide(T_HIT, T_OUT, B(...k1), B(...OUT), 8).slice(1), [END, ...B(...OUT)]]);
  track('k_edge', 'atom_lfill', 'translation', [[0, ...B(...lf)], [T_OUT + 0.1, ...B(...lf)], ...glide(T_OUT + 0.1, T_FILL, B(...lf), B(...k1), 6).slice(1), [END, ...B(...k1)]]);
  const hole = new Geo(); ring(hole, [BW / 2, BH / 2], 2.7, 3.7, [...C.iodine, 1], 0.5, 24);
  g.node({ name: 'atom_hole', parent: atom, t: B(...k1), s: 0, mesh: mesh('atom_hole', hole, M.solidGlow), extras: NOSHADOW });
  onOff('k_edge', 'atom_hole', [[T_HIT + 0.15, T_FILL - 0.1]], END);
  // labels: the column to the right, in the order of the shells, then the nucleus and the freed electron
  const COL = 208, ROWS = { outer: 60, l: 91, k: 122, nucleus: 153, out: 184 }, marks = new Geo();
  const reach = (r, yc) => [AC[0] + Math.sqrt(r * r - (yc - AC[1]) ** 2), yc];
  lead(marks, [reach(R.O, ROWS.outer)], COL, ROWS.outer);
  lead(marks, [reach(R.L, ROWS.l)], COL, ROWS.l);
  lead(marks, [[AC[0] + 5, AC[1] + 3.5], [170, ROWS.nucleus]], COL, ROWS.nucleus);
  lead(marks, [[XIN, YA], [6, YA]], 6, 20);
  lead(marks, [[XIN, YB], [6, YB]], 6, 226);
  // the photons' lanes and the freed electron's way out, faint and dashed, so that a still shows where they go
  dash(marks, [XIN, YA], [XOUT, YA], 0.9, [...C.pale.map((c) => c * 0.4), 1], 3, 3);           // a solid material: dimmed by colour
  dash(marks, [XIN, YB], [k1[0] - 4, YB], 0.9, [...C.iodine.map((c) => c * 0.45), 1], 3, 3);
  dash(marks, [k1[0] + 3, k1[1] + 3], [OUT[0] - 4, OUT[1]], 0.9, [...C.pale.map((c) => c * 0.4), 1], 2, 2.5);
  g.node({ name: 'atom_marks', parent: 'atom_shells', mesh: mesh('atom_marks', marks, M.solidGlow), extras: NOSHADOW });
  tag('label_a_outer', atom, COL, ROWS.outer); tag('label_a_l', atom, COL, ROWS.l);
  tag('label_a_k', atom, AC[0] + R.K, ROWS.k);                         // its dot on the K shell
  tag('label_a_nucleus', atom, COL, ROWS.nucleus); tag('label_a_out', atom, COL, ROWS.out);
  tag('label_a_low', atom, 6, 20); tag('label_a_high', atom, 6, 226);
}

// ================================================================ pulses: a pixel's pulses and its four thresholds
// A board. y: the pulse's height, proportional to the photon's energy (0 to 120 keV); x: time.
{
  const pul = g.node({ name: 'pulses', t: [60, 1.6, 0], s: PXM });
  const X0 = 36, YB0 = 198, KEV = 1.2, XT = 300, BX0 = 326, BX1 = 378;
  const ey = (E) => YB0 - E * KEV;
  const AXC = [...C.axis, 1], base = new Geo();
  seg(base, [[X0, YB0], [XT - 30, YB0]], 1.1, AXC); seg(base, [[X0, YB0], [X0, ey(120) - 8]], 1.1, AXC);
  for (const E of [0, 20, 40, 60, 80, 100, 120]) { seg(base, [[X0 - 4, ey(E)], [X0, ey(E)]], 0.9, AXC); num(base, String(E), X0 - 6.5, ey(E) + 4.6, 9.5, AXC, { align: 'right' }); }
  // four counters, one a threshold, each joined to its threshold's line
  const CY = [177, 158, 138, 114], BH2 = 17;
  const thr = new Geo();
  THRESHOLDS.forEach((E, k) => { dash(thr, [X0, ey(E)], [XT, ey(E)], 0.9, [...C.pale, 0.9], 4, 3, -0.5); seg(thr, [[XT, ey(E)], [XT + 12, CY[k]], [BX0, CY[k]]], 0.9, [...C.pale, 0.9], -0.5); });
  for (let k = 0; k < 4; k++) outline(base, BX0, CY[k] - BH2 / 2, BX1, CY[k] + BH2 / 2, 0.9, AXC);
  // labels: the thresholds are bracketed where their lines end; the counters' label stands under them
  const TB = 282, ROW_B = 227;
  seg(base, [[TB - 3, ey(70)], [TB, ey(70)], [TB, ey(20)], [TB - 3, ey(20)]], 0.8, LEAD, 1.2);
  lead(base, [[TB, ey(70) - 2], [TB, ey(70) - 6]], 246, 82);
  lead(base, [[(BX0 + BX1) / 2, CY[0] + BH2 / 2 + 1.5], [(BX0 + BX1) / 2, 206], [264, 206]], 264, ROW_B);
  g.node({ name: 'pulse_axes', parent: pul, mesh: mesh('pulse_axes', base, M.solidGlow), extras: NOSHADOW });
  plate('pulse_plate', 'pulse_axes');
  g.node({ name: 'pulse_thresholds', parent: pul, mesh: mesh('pulse_thresholds', thr, M.glow), extras: NOSHADOW });
  // eight photons; the pulse rises fast and falls slower (the shape is this model's). Where a pulse crosses a threshold
  // on its way up, a mark: that threshold's counter counts it.
  const E8 = [26, 44, 71, 38, 58, 23, 90, 35], T8 = E8.map((_, i) => 64 + i * 26);
  const shape = (u) => (u < 0 ? 0 : u < 0.18 ? Math.sin((u / 0.18) * Math.PI / 2) : Math.exp(-(((u - 0.18) / 0.32) ** 2) * 2.2));
  const PW = 30;                                           // px of board for one unit of the shape's time
  E8.forEach((E, i) => {
    const pts = [], n = 40, p = new Geo();
    for (let k = 0; k <= n; k++) { const u = -0.2 + (k / n) * 0.95; pts.push([T8[i] + (u - 0.18) * PW, YB0 - shape(u) * E * KEV]); }
    line(p, pts, 1.7, [...C.photon, 1], 0.6);
    for (const th of THRESHOLDS) if (E >= th) { const u = 0.18 * Math.asin(th / E) / (Math.PI / 2), x = T8[i] + (u - 0.18) * PW; box2(p, x - 1.7, ey(th) - 1.7, x + 1.7, ey(th) + 1.7, 0.8, [...C.warm, 1]); }
    g.node({ name: `pulse_${i}`, parent: pul, s: 0, mesh: mesh(`pulse_${i}`, p, M.solidGlow), extras: NOSHADOW });
  });
  // the counters' figures, 0..8, shown one at a time
  const digitMesh = Array.from({ length: 9 }, (_, n) => mesh(`digit_${n}`, num(new Geo(), String(n), BW / 2, BH / 2 + 5.5, 11, [...C.ink, 1], { align: 'centre' }), M.solidGlow));
  const END = 0.6 + E8.length * 0.75 + 2.6;
  const tOf = (i) => 0.6 + i * 0.75;
  for (let k = 0; k < 4; k++) {
    const hits = E8.map((E, i) => (E >= THRESHOLDS[k] ? tOf(i) + 0.2 : null)).filter((t) => t != null);
    for (let n = 0; n <= hits.length; n++) {
      const name = `count_${k}_${n}`, a = n === 0 ? 0 : hits[n - 1], b = n < hits.length ? hits[n] : END;
      g.node({ name, parent: pul, t: B((BX0 + BX1) / 2, CY[k], 0.5), s: n === hits.length ? 1 : 0, mesh: digitMesh[n], extras: NOSHADOW });
      onOff('sorting', name, [[a, b]], END);
    }
  }
  E8.forEach((_, i) => onOff('sorting', `pulse_${i}`, [[tOf(i), END]], END));
  // labels: the axis's name on top of it; a high pulse named from above (the third, 71 keV), a low one from below (the first, 26 keV)
  const marks = new Geo();
  lead(marks, [[T8[2], ey(E8[2]) - 3]], T8[2], 51);
  lead(marks, [[T8[0] - 4, YB0 + 3], [12, ROW_B - TAG_UP - 6]], 12, ROW_B);
  g.node({ name: 'pulse_marks', parent: 'pulse_axes', mesh: mesh('pulse_marks', marks, M.solidGlow), extras: NOSHADOW });
  tag('label_p_axis', pul, X0, 20); tag('label_p_pulse', pul, T8[2], 51); tag('label_p_thr', pul, 246, 82);
  tag('label_p_low', pul, 12, ROW_B); tag('label_p_counters', pul, 264, ROW_B);
}

// ================================================================ spectrum: the tube's photons by energy
// A board: bars of 2 keV from bake/xray.py's spectrum (a smooth one of this model's, 120 kV; its 1 keV steps taken in
// pairs and averaged, so that a phone shows the bars apart; the first step, 15 to 16 keV, is a bar on its own).
{
  const sp = g.node({ name: 'spectrum', t: [70, 1.6, 0], s: PXM });
  const XJ0 = JSON.parse(readFileSync(join(HERE, 'lib/xray.json'), 'utf8'));
  const E = XJ0.spectrum_keV, N = XJ0.spectrum_photons;
  const SX0 = 24, SX1 = 370, SY0 = 196, SYT = 72, sx = (e) => SX0 + (SX1 - SX0) * e / 120;
  const bars = [];
  for (let e0 = 14; e0 < 120; e0 += 2) { const k = E.map((e, i) => (e > e0 && e < e0 + 2 ? i : -1)).filter((i) => i >= 0); if (k.length) bars.push([E[k[0]] - 0.5, E[k[k.length - 1]] + 0.5, k.reduce((a, i) => a + N[i], 0) / k.length]); }
  const top = Math.max(...bars.map((b) => b[2])), peakBar = bars.find((b) => b[2] === top), peak = (peakBar[0] + peakBar[1]) / 2;
  const geo = new Geo(), ax = new Geo(), AXC = [...C.axis, 1];
  for (const [e0, e1, v] of bars) { const h = (v / top) * (SY0 - SYT), x0 = sx(e0) + 0.5, x1 = sx(e1) - 0.5;
    geo.poly([B(x0, SY0, 0), B(x1, SY0, 0), B(x1, SY0 - h, 0), B(x0, SY0 - h, 0)], [[...C.deep, 1], [...C.deep, 1], [...v3.lerp(C.deep, C.photon, v / top), 1], [...v3.lerp(C.deep, C.photon, v / top), 1]], [0, 0, 1]); }
  seg(ax, [[SX0, SY0 + 0.6], [SX1 + 5, SY0 + 0.6]], 1.1, AXC); seg(ax, [[SX0, SY0], [SX0, SYT - 6]], 1.1, AXC);
  for (const e of [0, 20, 40, 60, 80, 100, 120]) { seg(ax, [[sx(e), SY0], [sx(e), SY0 + 4.5]], 0.9, AXC); num(ax, String(e), sx(e), SY0 + 16.5, 9.5, AXC, { align: 'centre' }); }
  // the tube's limit: a dashed mark up from 120 keV to the label's row, and along it to the label's dot
  dash(ax, [sx(120), SY0], [sx(120), 20], 1, [...C.pale, 1], 3, 2.4, 0.4);
  lead(ax, [[sx(120), 20]], 5, 20);
  lead(ax, [[sx(peak), SYT - 2.5]], sx(peak), 51);
  g.node({ name: 'spec_bars', parent: sp, mesh: mesh('spec_bars', geo, M.solidGlow), extras: NOSHADOW });
  g.node({ name: 'spec_axes', parent: sp, mesh: mesh('spec_axes', ax, M.solidGlow), extras: NOSHADOW });
  plate('spec_plate', sp);
  tag('label_s_peak', sp, sx(peak), 51); tag('label_s_max', sp, 5, 20); tag('label_s_x', sp, 10, 229);
  tag('label_s_low', sp, sx(17), SY0 - 30);
}

// ================================================================ xray: the set-up, ten times life size
// 1 unit = 1 mm under a node scaled 0.01. The detector's top is the plane y = 0; the hand lies on it palm down, its long
// axis along +x (lib/hand.json gives its frame); the tube's focal spot is FH above it (a schematic distance: the bake's
// beam is parallel). The pictures (lib/img-*.png) cover the area XR of the hand's frame, 1 mm a pixel (bake/xray.py).
const XJ = JSON.parse(readFileSync(join(HERE, 'lib/xray.json'), 'utf8'));
const [AX0, AX1, AZ0, AZ1] = XJ.area_mm;
const AW = AX1 - AX0, AD = AZ1 - AZ0, ACX = (AX0 + AX1) / 2, ACZ = (AZ0 + AZ1) / 2;
const FH = 200, FOCUS = [ACX, FH, ACZ];
const HANDM = readMesh(join(HERE, 'lib/hand.mesh'));
const LM = JSON.parse(readFileSync(join(HERE, 'lib/hand.json'), 'utf8'));
const S10 = 0.01;
// a rod between two points, square in section: a leader or an edge that reads from any side
const rod = (geo, a, b, w, col) => {
  const d = v3.norm(v3.sub(b, a)), u = v3.norm(v3.cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), v = v3.cross(d, u);
  const c = (p, su, sv) => v3.add(p, v3.add(v3.mul(u, su * w / 2), v3.mul(v, sv * w / 2)));
  for (const [s0, t0, s1, t1] of [[1, 1, -1, 1], [-1, 1, -1, -1], [-1, -1, 1, -1], [1, -1, 1, 1]]) geo.poly([c(a, s0, t0), c(a, s1, t1), c(b, s1, t1), c(b, s0, t0)], col);
  return geo;
};
const rods = (geo, pts, w, col) => { for (let k = 0; k < pts.length - 1; k++) rod(geo, pts[k], pts[k + 1], w, col); return geo; };
// A view of the set-up: one of scene.yaml's lets (its step's camera is made from the same one), and an overlay for it, a
// board square to the camera and in front of everything it sees, on which a pixel is a pixel as on the diagrams' boards.
// The step's labels and their leaders are laid out on the overlay; `px` gives where a point of the set-up shows on it.
const viewOf = (name) => {
  const v = ctx.vars[name];
  if (!v) throw new Error(`colour-xray: scene.yaml has no let '${name}'`);
  const az = rad(v.az), el = rad(v.el), t = v.target;
  const pos = [t[0] + v.d * Math.sin(az) * Math.cos(el), t[1] + v.d * Math.sin(el), t[2] + v.d * Math.cos(az) * Math.cos(el)];
  const f = v3.norm(v3.sub(t, pos)), r = v3.norm(v3.cross(f, [0, 1, 0])), u = v3.cross(r, f);
  return {
    px: (p) => { const d = v3.sub(p, pos), z = v3.dot(d, f); return [BW / 2 + (v3.dot(d, r) * K_PX) / z, BH / 2 - (v3.dot(d, u) * K_PX) / z]; },
    // `depth`: how far from the camera the board stands, as a part of the way to what the camera looks at
    over: (nm, parent, depth = 0.3) => g.node({ name: nm, parent, t: v3.add(pos, v3.mul(f, v.d * depth)), r: quat.mul(quat.axis([0, 1, 0], az), quat.axis([1, 0, 0], -el)), s: (v.d * depth) / K_PX }),
  };
};
// the pictures' pixels (8-bit grey PNGs as Pillow writes them: one IDAT stream, filters 0 to 4)
const readGrey = (file) => {
  const b = readFileSync(file), idat = [];
  let o = 8, w = 0, h = 0;
  while (o < b.length) { const l = b.readUInt32BE(o), t = b.toString('latin1', o + 4, o + 8); if (t === 'IHDR') { w = b.readUInt32BE(o + 8); h = b.readUInt32BE(o + 12); if (b[o + 16] !== 8 || b[o + 17] !== 0) throw new Error(`${file}: not 8-bit grey`); } else if (t === 'IDAT') idat.push(b.subarray(o + 8, o + 8 + l)); o += 12 + l; }
  const raw = inflateSync(Buffer.concat(idat)), px = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) { const f = raw[y * (w + 1)];
    for (let x = 0; x < w; x++) { const a = x ? px[y * w + x - 1] : 0, u = y ? px[(y - 1) * w + x] : 0, c = x && y ? px[(y - 1) * w + x - 1] : 0;
      let p = 0; if (f === 1) p = a; else if (f === 2) p = u; else if (f === 3) p = (a + u) >> 1; else if (f === 4) { const pa = Math.abs(u - c), pb = Math.abs(a - c), pc = Math.abs(a + u - 2 * c); p = pa <= pb && pa <= pc ? a : pb <= pc ? u : c; }
      px[y * w + x] = (raw[y * (w + 1) + 1 + x] + p) & 255; } }
  return { w, h, px };
};
{
  const xr = g.node({ name: 'xray', s: S10 });
  // ---- the detector: a plate tiled with chips the size of a Medipix3 (14.08 mm), on a board. The gaps are drawn wide
  // (1.2 mm) and the chips in two tones, so that the tiling shows from far.
  const TILE = 14.08, GAP = 1.2, DW = AW + 8, DD = AD + 8, DT = 2.4, PITCH = TILE + GAP;
  const nTx = Math.ceil(DW / PITCH), nTz = Math.ceil(DD / PITCH);
  const tiles = new Geo();
  for (let i = 0; i < nTx; i++) for (let k = 0; k < nTz; k++) {
    const x = ACX - (nTx * PITCH) / 2 + (i + 0.5) * PITCH, z = ACZ - (nTz * PITCH) / 2 + (k + 0.5) * PITCH, tone = (i + k) % 2 ? 1 : 0.8;
    tiles.box([x, -DT / 2 - 0.05, z], [TILE, DT, TILE], [tone, tone, tone, 1]);
  }
  g.node({ name: 'det_tiles', parent: xr, mesh: mesh('det_tiles', tiles, M.sensor, false), extras: NOSHADOW });
  const boardW = nTx * PITCH + 10, boardD = nTz * PITCH + 10, DX0 = ACX - boardW / 2, DX1 = ACX + boardW / 2, DZ1 = ACZ + boardD / 2;
  g.node({ name: 'det_board', parent: xr, mesh: mesh('det_board', new Geo().box([ACX, -DT - 4, ACZ], [boardW, 8, boardD]), M.board, false), extras: NOSHADOW });
  // ---- the beam: from the focal spot to the corners of the pictures' area, a faint pyramid with brighter edges
  const beam = new Geo(), corners = [[AX0, AZ0], [AX1, AZ0], [AX1, AZ1], [AX0, AZ1]].map(([x, z]) => [x, 0.3, z]);
  const RAY0 = [...C.ray, 0.26], RAY1 = [...C.ray, 0.09];
  for (let c = 0; c < 4; c++) beam.poly([FOCUS, corners[c], corners[(c + 1) % 4]], [RAY0, RAY1, RAY1]);
  for (let c = 0; c < 4; c++) { const a = v3.lerp(FOCUS, corners[c], 0.04), col = [[...C.ray, 0.8], [...C.ray, 0.8], [...C.ray, 0.35], [...C.ray, 0.35]];
    const d = v3.norm(v3.sub(corners[c], a)), u = v3.norm(v3.cross(d, [0, 0, 1])), w = 0.9;
    beam.poly([v3.add(a, v3.mul(u, w)), v3.sub(a, v3.mul(u, w)), v3.sub(corners[c], v3.mul(u, w)), v3.add(corners[c], v3.mul(u, w))], col); }
  g.node({ name: 'beam', parent: xr, mesh: mesh('beam', beam, M.glow), extras: NOSHADOW });
  // the tube's window, in a collar under the housing (the spec's solid part)
  const collar = new Geo();
  collar.lathe([[30, 0], [30, 22], [22, 30], [0, 30]], 28).rotate(quat.axis([1, 0, 0], rad(-90)));
  g.node({ name: 'tube_window', parent: xr, t: [FOCUS[0], FOCUS[1] - 18, FOCUS[2]], mesh: mesh('tube_collar', collar, M.dark, false), extras: NOSHADOW });
  g.node({ name: 'tube_glow', parent: 'tube_window', t: [0, -0.6, 0], mesh: mesh('tube_glow', new Geo().disc(20, 0, 32, [...C.ray, 1]).rotate(quat.axis([1, 0, 0], rad(90))), M.solidGlow), extras: NOSHADOW });

  // ---- the hand: skin (opaque, then as glass), bones, and the contrast-filled arteries. The forearm fades out where
  // the pictures end: the part that fades is drawn blended, the rest opaque.
  const SKIN = linRgb(0.86, 0.66, 0.56), SKIN_DEEP = linRgb(0.52, 0.29, 0.24);
  const fadeAt = (x) => smooth(Math.min(1, Math.max(0, (x - (AX0 + 3)) / 30)));
  const FADE_X = AX0 + 33.5;
  const split = (P, I) => { const solid = [], fade = []; for (let i = 0; i < I.length; i += 3) (Math.min(P[I[i] * 3], P[I[i + 1] * 3], P[I[i + 2] * 3]) >= FADE_X ? solid : fade).push(I[i], I[i + 1], I[i + 2]); return [Uint16Array.from(solid), Uint16Array.from(fade)]; };
  const sk = HANDM.parts.skin, nSk = sk.P.length / 3;
  const skinColor = new Uint8Array(nSk * 4), glassColor = new Uint8Array(nSk * 4);
  for (let v = 0; v < nSk; v++) {
    const k = Math.min(1, sk.AO[v] / 255 / 0.62) ** 1.35, fade = fadeAt(sk.P[v * 3]);
    const c = v3.mul(v3.lerp(SKIN_DEEP, SKIN, k), 0.42 + 0.58 * k);
    skinColor.set([Math.round(c[0] * 255), Math.round(c[1] * 255), Math.round(c[2] * 255), Math.round(255 * fade)], v * 4);
    glassColor.set([255, 255, 255, Math.round(255 * fade)], v * 4);
  }
  const V3 = (P, I) => ({ pos: g.accessor(P, 'VEC3', { minmax: true, target: 34962 }), nrm: g.accessor(normalsOf(P, I), 'VEC3', { target: 34962 }) });
  const IDX = (I) => g.accessor(I, 'SCALAR', { target: 34963 });
  const COL = (c) => g.accessor(c, 'VEC4', { normalized: true, target: 34962 });
  const meshOf = (name, acc, prims) => {
    g.json.meshes.push({ name, primitives: prims.filter((p) => p.idxCount !== 0).map(({ idx, material, color }) => ({ attributes: { POSITION: acc.pos, NORMAL: acc.nrm, ...(color != null ? { COLOR_0: color } : {}) }, indices: idx, material })) });
    return g.json.meshes.length - 1;
  };
  const skinAcc = V3(sk.P, sk.I), [skSolid, skFade] = split(sk.P, sk.I), skAll = IDX(sk.I), skinCol = COL(skinColor), glassCol = COL(glassColor);
  const mSkin = meshOf('skin', skinAcc, [
    { idx: IDX(skSolid), material: pbr('skin', [1, 1, 1, 1], 0, 0.58), color: skinCol },
    { idx: IDX(skFade), material: pbr('skin_fade', [1, 1, 1, 1], 0, 0.58, BLEND), color: skinCol }]);
  const GLASS = [...linRgb(0.96, 0.66, 0.56), 0.20], GLASS_RED = [...linRgb(0.86, 0.34, 0.26), 0.32];
  const mGlass = meshOf('skin_glass', skinAcc, [{ idx: skAll, material: pbr('skin_glass', GLASS, 0, 0.3, { ...BLEND, ...BOTH }), color: glassCol }]);
  const mGlassRed = meshOf('skin_colour', skinAcc, [{ idx: skAll, material: pbr('skin_colour', GLASS_RED, 0, 0.4, { ...BLEND, ...BOTH }), color: glassCol }]);
  // the bones: the hand's 27 in one mesh; the radius and the ulna fade with the forearm
  const hb = HANDM.parts.bones, fb = HANDM.parts.forearm;
  const handAcc = V3(hb.P, hb.I), handIdx = IDX(hb.I), armAcc = V3(fb.P, fb.I), [fbSolid, fbFade] = split(fb.P, fb.I);
  const armColor = new Uint8Array(fb.P.length / 3 * 4);
  for (let v = 0; v < fb.P.length / 3; v++) armColor.set([255, 255, 255, Math.round(255 * fadeAt(fb.P[v * 3]))], v * 4);
  const armCol = COL(armColor), armSolid = IDX(fbSolid), armFade = IDX(fbFade);
  // The part of a bone that fades is blended, and the viewer draws it after the glass skin, not through it: it is given
  // the colour the rest of the bone has seen through that skin, so that no seam shows where the fading starts.
  const boneMeshes = (suffix, rgb, rough, glass) => [
    meshOf(`bones${suffix}`, handAcc, [{ idx: handIdx, material: pbr(`bone${suffix}`, rgb, 0, rough) }]),
    meshOf(`forearm${suffix}`, armAcc, [{ idx: armSolid, material: pbr(`bone${suffix}`, rgb, 0, rough), color: armCol }, { idx: armFade, material: pbr(`bone${suffix}_fade`, v3.lerp(rgb, glass.slice(0, 3), glass[3]), 0, rough, BLEND), color: armCol }])];
  const mBone = boneMeshes('', linRgb(0.88, 0.85, 0.76), 0.6, GLASS), mBoneW = boneMeshes('_colour', C.bone, 0.5, GLASS_RED);
  // the arteries: round tubes along lib/vessels.json, at the radii the bake counts with; they thin out to nothing
  // where the forearm fades
  const VJ = JSON.parse(readFileSync(join(HERE, 'lib/vessels.json'), 'utf8')).vessels;
  const tubes = new Geo();
  for (const { points, radius } of VJ) {
    const n = 8, i0s = [];
    points.forEach((p, k) => {
      const a = points[Math.max(0, k - 1)], b = points[Math.min(points.length - 1, k + 1)], d = v3.norm(v3.sub(b, a));
      const u = v3.norm(v3.cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), w = v3.cross(d, u), r = radius * fadeAt(p[0]);
      i0s.push(tubes.count);
      for (let s = 0; s < n; s++) { const t = (s / n) * TAU, nr = v3.add(v3.mul(u, Math.cos(t)), v3.mul(w, Math.sin(t))); tubes.vert(v3.add(p, v3.mul(nr, r)), nr); }
    });
    for (let k = 0; k < points.length - 1; k++) for (let s = 0; s < n; s++) {
      const a = i0s[k] + s, b = i0s[k] + ((s + 1) % n), c = i0s[k + 1] + s, d = i0s[k + 1] + ((s + 1) % n);
      tubes.I.push(a, b, c, b, d, c);
    }
  }
  const vesselMesh = mesh('arteries', tubes, pbr('iodine_blood', C.iodine, 0, 0.4, { emissiveFactor: v3.mul(C.iodine, 0.55) }), false);
  const hand = g.node({ name: 'hand', parent: xr });
  g.node({ name: 'hand_skin', parent: hand, mesh: mSkin, extras: NOSHADOW });
  g.node({ name: 'hand_inside', parent: hand });
  g.node({ name: 'hand_bones', parent: 'hand_inside', mesh: mBone[0], extras: NOSHADOW });
  g.node({ name: 'hand_forearm', parent: 'hand_inside', mesh: mBone[1], extras: NOSHADOW });
  g.node({ name: 'hand_arteries', parent: xr, mesh: vesselMesh, extras: NOSHADOW });
  g.node({ name: 'hand_glass', parent: 'hand_inside', mesh: mGlass, extras: NOSHADOW });

  // ---- the photons: a sample from bake/xray.py; each ends at the detector or where it was absorbed. Drawn as short
  // streaks that fly in turn (the clip `photons_fly`); one that arrives leaves a mark on its chip, which stays: a count.
  const streak = (turn) => { const s = new Geo(), W = 1.5, L = 44;
    s.poly([[-W, 0, 0], [W, 0, 0], [W, L, 0], [-W, L, 0]], [[...C.ray, 1], [...C.ray, 1], [...C.ray, 0], [...C.ray, 0]]);
    return s.rotate(quat.axis([0, 1, 0], rad(turn))); };
  const streakMesh = mesh('photon', streak(0).merge(streak(90)), M.glow);
  const hitMesh = mesh('photon_hit', new Geo().poly([[-2.2, 0, 2.2], [2.2, 0, 2.2], [2.2, 0, -2.2], [-2.2, 0, -2.2]], [...C.pale, 1], [0, 1, 0]), M.solidGlow);
  const ph = g.node({ name: 'photons', parent: xr });
  const PH_END = 12, FLY = 0.9, PH_TOP = FH - 36;
  XJ.photons.slice(0, 60).forEach(([x, z, stop], i) => {
    const name = `ph_${i}`, t0 = 0.3 + (i * (PH_END - FLY - 1.2)) / 60, yEnd = stop > 0 ? stop : 0.5, t1 = t0 + FLY * (PH_TOP - yEnd) / PH_TOP;
    const p0 = [x + (FOCUS[0] - x) * (PH_TOP / FH), PH_TOP, z + (FOCUS[2] - z) * (PH_TOP / FH)];
    g.node({ name, parent: ph, t: p0, s: 0, mesh: streakMesh, extras: NOSHADOW });
    track('photons_fly', name, 'translation', [[0, ...p0], [t0, ...p0], [t1, x, yEnd, z], [PH_END, x, yEnd, z]]);
    onOff('photons_fly', name, [[t0, t1 + 0.04]], PH_END);
    if (!(stop > 0)) { g.node({ name: `hit_${i}`, parent: ph, t: [x, 0.25, z], s: 0, mesh: hitMesh, extras: NOSHADOW }); onOff('photons_fly', `hit_${i}`, [[t1, PH_END]], PH_END); }
  });

  // ---- the pictures, each on a board that stands upright and faces +z. A picture is shown as the hand is seen from
  // above with the fingers to the right: the thumb's side, the PNG's last row, on top.
  const texIndex = new Map();
  const tex = (file) => { if (!texIndex.has(file)) texIndex.set(file, g.texturePng(readFileSync(join(HERE, `lib/${file}.png`)), file)); return texIndex.get(file); };
  const picMat = (file, tint = [1, 1, 1], tag2 = '') => g.material({ name: `pic_${file}${tag2}`, pbrMetallicRoughness: { baseColorFactor: [...tint, 1], baseColorTexture: { index: tex(file) }, metallicFactor: 0, roughnessFactor: 1 }, extensions: { KHR_materials_unlit: {} }, doubleSided: true });
  const quad = new Geo();
  for (const [x, y, u, v] of [[-0.5, -0.5, 0, 0], [0.5, -0.5, 1, 0], [0.5, 0.5, 1, 1], [-0.5, 0.5, 0, 1]]) quad.vert([x, y, 0], [0, 0, 1], null, [u, v]);
  quad.I.push(0, 1, 2, 0, 2, 3);
  const quadGeo = quad.out({ unlit: true });
  const quadMesh = new Map();
  // a picture on a board: its left, top and width in px (its height follows); returns its box
  const picture = (name, file, parent, x, y, w, { tint, key = '' } = {}) => {
    const h = w * AD / AW, k = `${file}${key}`;
    if (!quadMesh.has(k)) quadMesh.set(k, g.mesh(`img_${k}`, [{ geo: quadGeo, material: picMat(file, tint, key) }]));
    g.node({ name, parent, t: B(x + w / 2, y + h / 2, 0), s: [w, h, 1], mesh: quadMesh.get(k), extras: NOSHADOW });
    return { x0: x, y0: y, x1: x + w, y1: y + h };
  };
  const FRAME = [...C.axis, 1];
  const framed = (geo, b) => outline(geo, b.x0 - 0.5, b.y0 - 0.5, b.x1 + 0.5, b.y1 + 0.5, 1, FRAME, 0.2);

  // the grey picture: beside the detector in the first step, alone with a few of its pixels drawn large in the third
  // Its board is square to the first step's camera, at the depth that camera looks at, so the picture shows there
  // flat, beside the set-up: PIC1 is its left, top and width on that step's picture, px.
  const V1 = viewOf('shadowView'), PIC1 = { x: 220, y: 60, w: 162 }, GS = PIC1.w / 280, GTOP = 200 - 280 * AD / AW;
  const grey = g.node({ name: 'board_grey', parent: V1.over('shadow_plane', xr, 1), t: [PIC1.x - BW / 2 - (8 - BW / 2) * GS, BH / 2 - PIC1.y - (BH / 2 - GTOP) * GS, 0], s: GS });
  const pg = g.node({ name: 'pic_grey', parent: grey });
  const gb = picture('pic_grey_img', 'img-grey', pg, 8, GTOP, 280);
  g.node({ name: 'pic_grey_frame', parent: pg, mesh: mesh('pic_grey_frame', framed(new Geo(), gb), M.solidGlow), extras: NOSHADOW });
  {
    // three by three pixels drawn large, each with its number: the energy that arrived there as a percentage of the
    // open beam's (the picture's grey, read back through bake/xray.py's scale: grey = (-ln T / top) ^ 0.8). Which
    // pixels: among the fingers (the picture's right two fifths), the nine that differ most and are all grey enough
    // to show as pixels (40 of 255 or more).
    const im = readGrey(join(HERE, 'lib/img-grey.png'));
    let best = -1, row0 = 0, col0 = 0;
    for (let r = 0; r + 3 <= im.h; r++) for (let c = Math.round(im.w * 0.6); c + 3 <= im.w; c++) { let lo = 255, hi = 0; for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const v = im.px[(r + j) * im.w + c + i]; lo = Math.min(lo, v); hi = Math.max(hi, v); } if (lo >= 40 && hi - lo > best) { best = hi - lo; row0 = r; col0 = c; } }
    const pix = new Geo(), CELL = 27, IX = 300, IY = 116;
    const mx = gb.x0 + (col0 + 1.5) / im.w * (gb.x1 - gb.x0), my = gb.y1 - (row0 + 1.5) / im.h * (gb.y1 - gb.y0);
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
      const v = im.px[(row0 + 2 - j) * im.w + col0 + i], T = Math.exp(-XJ.grey_scale_top * (v / 255) ** 1.25), x = IX + i * CELL, y = IY + j * CELL;
      box2(pix, x + 0.5, y + 0.5, x + CELL - 0.5, y + CELL - 0.5, 0.3, [...linRgb(v / 255, v / 255, v / 255), 1]);
      num(pix, String(Math.round(T * 100)), x + CELL / 2, y + CELL / 2 + 5, 10, v > 140 ? [0.01, 0.01, 0.012, 1] : [...C.ink, 1], { align: 'centre', z: 0.6 });
    }
    outline(pix, IX, IY, IX + 3 * CELL, IY + 3 * CELL, 1, [...C.pale, 1], 0.4);
    outline(pix, mx - 4, my - 4, mx + 4, my + 4, 1, [...C.pale, 1], 0.4);
    seg(pix, [[mx + 4, my - 4], [IX, IY]], 0.7, [...C.pale, 1], 0.4); seg(pix, [[mx + 4, my + 4], [IX, IY + 3 * CELL]], 0.7, [...C.pale, 1], 0.4);
    lead(pix, [[14, gb.y1 + 2]], 14, 226);
    g.node({ name: 'pic_pixels', parent: grey, mesh: mesh('pic_pixels', pix, M.solidGlow), extras: NOSHADOW });
    plate('grey_plate', 'pic_pixels');
    tag('label_x_number', grey, 14, 226);
  }
  // the four ranges, two by two
  const PICS = 1.0;                                        // the other pictures' boards: a pixel is a millimetre
  const ranges = g.node({ name: 'pics_ranges', parent: xr, t: [1100, 120, 0], s: PICS });
  {
    const fr = new Geo(), W4 = 172, H4 = W4 * AD / AW, XA = 21, XB = 197, YA = 3, YB = BH - 3 - H4;
    [[XA, YA], [XB, YA], [XA, YB], [XB, YB]].forEach(([x, y], k) => { framed(fr, picture(`pic_bin${k + 1}`, `img-bin${k + 1}`, ranges, x, y, W4)); tag(`label_x_bin${k + 1}`, ranges, x + 9, y + 18.5); });
    g.node({ name: 'ranges_frames', parent: ranges, mesh: mesh('ranges_frames', fr, M.solidGlow), extras: NOSHADOW });
    plate('ranges_plate', ranges);
  }
  // the three materials: soft tissue and bone above, iodine below
  const materials = g.node({ name: 'pics_materials', parent: xr, t: [1700, 120, 0], s: PICS });
  {
    const fr = new Geo(), W4 = 172, H4 = W4 * AD / AW, YA = 3, YB = BH - 3 - H4;
    [['soft', 21, YA], ['bone', 197, YA], ['iodine', (BW - W4) / 2, YB]].forEach(([m, x, y]) => { framed(fr, picture(`pic_${m}`, `img-${m}`, materials, x, y, W4)); tag(`label_x_${m}`, materials, x + 9, y + 18.5); });
    g.node({ name: 'materials_frames', parent: materials, mesh: mesh('materials_frames', fr, M.solidGlow), extras: NOSHADOW });
    plate('materials_plate', materials);
  }
  // the colour picture, and to its left the three maps in the colours it gives them
  const colour = g.node({ name: 'pic_colour', parent: xr, t: [2300, 120, 0], s: PICS });
  {
    const fr = new Geo(), WT = 84, HT = WT * AD / AW, WC = 272, YT = 8, GAPT = (WC * AD / AW - 3 * HT) / 2;
    const cb = picture('pic_colour_img', 'img-colour', colour, 112, YT, WC);
    framed(fr, cb);
    [['soft', v3.mul(C.tissue, 0.62)], ['bone', C.bone], ['iodine', C.iodine]].forEach(([m, tint], k) => {
      const b = picture(`pic_tint_${m}`, `img-${m}`, colour, 6, YT + k * (HT + GAPT), WT, { tint, key: '_tint' });
      framed(fr, b);
      seg(fr, [[b.x1 + 1, (b.y0 + b.y1) / 2], [101, (b.y0 + b.y1) / 2]], 0.9, LEAD, 0.2);
    });
    seg(fr, [[101, YT + HT / 2], [101, cb.y1 - HT / 2]], 0.9, LEAD, 0.2); seg(fr, [[101, (cb.y0 + cb.y1) / 2], [111, (cb.y0 + cb.y1) / 2]], 0.9, LEAD, 0.2);
    lead(fr, [[48, YT + 3 * HT + 2 * GAPT + 2], [48, 208], [42, 208]], 42, 226);
    g.node({ name: 'colour_frames', parent: colour, mesh: mesh('colour_frames', fr, M.solidGlow), extras: NOSHADOW });
    plate('colour_plate', colour);
    tag('label_x_colour', colour, 42, 226);
  }

  // ---- labels of the set-up, on overlays. The first step's (tube, beam, hand on the detector, the picture beside it):
  const HOUSE = ctx.vars.housing;                           // the housing's right end, from the spec's part (metres)
  {
    const V = V1, ov = V.over('shadow_over', xr), m = new Geo();
    const pT = V.px([HOUSE.end[0] * 100, HOUSE.end[1] * 100, ACZ]); tag('label_x_tube', ov, pT[0] + 9, pT[1]);
    const pB = V.px(v3.lerp(FOCUS, corners[2], 0.2)); lead(m, [pB], pB[0] + 13, pB[1]); tag('label_x_beam', ov, pB[0] + 13, pB[1]);
    const k = LM.digits.middle.joints.mcp, pH = V.px([k[0] - 22, k[1] + 12, k[2]]); lead(m, [pH, [pH[0], pH[1] - 20]], pH[0] - 30, pH[1] - 32); tag('label_x_hand', ov, pH[0] - 30, pH[1] - 32);
    const pD = V.px([DX1, -DT, DZ1]); tag('label_x_det', ov, pD[0] + 9, pD[1] + 5);
    const pP = [PIC1.x + PIC1.w * 0.86, PIC1.y + PIC1.w * AD / AW]; lead(m, [[pP[0], pP[1] + 3], [pP[0], 240], [11, 240]], 11, 226); tag('label_x_pic', ov, 11, 226);
    g.node({ name: 'shadow_marks', parent: ov, mesh: mesh('shadow_marks', m, M.solidGlow), extras: NOSHADOW }); backPlate('shadow_back', 'shadow_marks');
  }
  // the counting step's (the hand as glass on the tiles): both labels are nearly as wide as a phone
  {
    const V = viewOf('countView'), ov = V.over('count_over', xr), m = new Geo();
    const k = LM.digits.index.joints.mcp, pH = V.px([k[0] - 30, k[1] + 12, k[2]]); lead(m, [pH, [pH[0], 40], [11, 40]], 11, 20); tag('label_x_inside', ov, 11, 20);
    const pD = V.px([DX0 + PITCH * 2.5, 0, DZ1 - 4]); lead(m, [pD, [pD[0], 206], [11, 206]], 11, 226); tag('label_x_tiles', ov, 11, 226);
    g.node({ name: 'count_marks', parent: ov, mesh: mesh('count_marks', m, M.solidGlow), extras: NOSHADOW }); backPlate('count_back', 'count_marks');
  }

  // ================================================================ ct: the tube and a camera turning round the wrist
  // In the xray frame: a ring about the x axis at the wrist; the hand in the colours of the pictures.
  const ctAt = [LM.wrist.centre[0] + 6, 0, 0];
  const ct = g.node({ name: 'ct', parent: xr, t: [0, 0, -520] });
  // the hand turns (the last step) about a line along its middle
  const PIVOT = [0, 25, -25];
  g.node({ name: 'ct_hand', parent: ct, t: PIVOT });
  const ctHand = g.node({ name: 'ct_hand_in', parent: 'ct_hand', t: v3.mul(PIVOT, -1) });
  g.node({ name: 'ct_bones', parent: ctHand, mesh: mBoneW[0], extras: NOSHADOW });
  g.node({ name: 'ct_forearm', parent: ctHand, mesh: mBoneW[1], extras: NOSHADOW });
  g.node({ name: 'ct_arteries', parent: ctHand, mesh: vesselMesh, extras: NOSHADOW });
  g.node({ name: 'ct_skin', parent: ctHand, mesh: mGlassRed, extras: NOSHADOW });
  const ringY = LM.wrist.centre[1] + 2, RR = 92, toX = quat.axis([0, 1, 0], rad(90));       // +z of a lathe to +x
  const gantry = g.node({ name: 'ct_gantry', parent: ct, t: [ctAt[0], ringY, ctAt[2]] });
  // the fixed ring: a band with chamfered edges
  const ringGeo = new Geo().lathe([[RR + 12, -12], [RR + 14, -10], [RR + 14, 10], [RR + 12, 12], [RR + 2, 12], [RR, 10], [RR, -10], [RR + 2, -12], [RR + 12, -12]], 80).rotate(toX);
  g.node({ name: 'ct_ring', parent: gantry, mesh: mesh('ct_ring', ringGeo, M.shell, false), extras: NOSHADOW });
  // the rotor: the tube above, the camera (an arc of nine chips on a carrier) below, the fan of X-rays between them
  const rot = g.node({ name: 'ct_rotor', parent: gantry });
  const tubeGeo = new Geo().tubeX(-17, 17, 13, 13, 24, null, null, true); tubeGeo.box([0, -13, 0], [16, 8, 16]);
  g.node({ name: 'ct_tube', parent: rot, t: [0, RR - 15, 0], mesh: mesh('ct_tube', tubeGeo, M.steel, false), extras: NOSHADOW });
  const camGeo = new Geo(), carrier = new Geo(), NCH = 9, RC = RR - 7, STEP = 9.6, FY = RR - 32;
  for (let k = 0; k < NCH; k++) { const a = rad((k - (NCH - 1) / 2) * STEP), q = quat.axis([1, 0, 0], a), tone = k % 2 ? 1 : 0.8;
    camGeo.merge(new Geo().box([0, -RC, 0], [14.08, 2.4, 14.08], [tone, tone, tone, 1]).rotate(q));
    carrier.merge(new Geo().box([0, -RC - 3.2, 0], [20, 4, 16.4]).rotate(q)); }
  g.node({ name: 'ct_camera', parent: rot, mesh: mesh('ct_camera', camGeo, M.sensor, false), extras: NOSHADOW });
  g.node({ name: 'ct_carrier', parent: rot, mesh: mesh('ct_carrier', carrier, M.board, false), extras: NOSHADOW });
  const fan = new Geo(), HALF = rad((NCH / 2) * STEP), F0 = [0, FY, 0], nf = 12;
  for (let k = 0; k < nf; k++) { const a0 = -HALF + (2 * HALF * k) / nf, a1 = -HALF + (2 * HALF * (k + 1)) / nf;
    fan.poly([F0, [0, -(RC - 1.4) * Math.cos(a0), (RC - 1.4) * Math.sin(a0)], [0, -(RC - 1.4) * Math.cos(a1), (RC - 1.4) * Math.sin(a1)]], [[...C.ray, 0.5], [...C.ray, 0.12], [...C.ray, 0.12]]); }
  g.node({ name: 'ct_fan', parent: rot, mesh: mesh('ct_fan', fan, M.glow), extras: NOSHADOW });
  // a rest with the tube on top (where the labels point), one turn, a rest: 2.2 s, 6.6 s, 2.2 s
  { const END = 11, T0 = 2.2, T1 = 8.8, n = 40, keys = [[0, ...quat.axis([1, 0, 0], 0)]];
    for (let k = 0; k <= n; k++) { const u = k / n, e = u < 0.15 ? (u * u) / 0.255 : u > 0.85 ? 1 - ((1 - u) * (1 - u)) / 0.255 : (u - 0.075) / 0.85; keys.push([T0 + (T1 - T0) * u, ...quat.axis([1, 0, 0], TAU * e)]); }
    keys.push([END, ...quat.axis([1, 0, 0], TAU)]);
    track('ct_turn', 'ct_rotor', 'rotation', keys); }
  // the last step: the hand rocks slowly about its long axis, from rest
  { const END = 24, n = 48; track('ct_spin', 'ct_hand', 'rotation', Array.from({ length: n + 1 }, (_, k) => [END * k / n, ...quat.axis([1, 0, 0], rad(12 * Math.sin((TAU * k) / n)))])); }
  // labels of the scanner's step and of the last one, on overlays
  const CT = (p) => [p[0], p[1], p[2] - 520];
  const mid = LM.digits.middle;
  // the artery's point nearest the line the hand turns about: it stays in place while the hand rocks
  let VNEAR = null, vBest = 1e9;
  for (const { points } of VJ) for (const q of points) { const d = Math.hypot(q[1] - PIVOT[1], q[2] - PIVOT[2]); if (q[0] > 45 && q[0] < 115 && d < vBest) { vBest = d; VNEAR = q; } }
  {
    const V = viewOf('scanView'), ov = V.over('scan_over', xr), m = new Geo();
    const G = (y, z) => CT([ctAt[0], ringY + y, z]);
    const pR = V.px(G((RR + 13) * Math.cos(rad(38)), -(RR + 13) * Math.sin(rad(38)))); lead(m, [pR, [pR[0] + 16, 24]], 172, 24); tag('label_ct_ring', ov, 172, 24);
    const pC = V.px(G(-(RC + 5) * Math.cos(rad(30)), -(RC + 5) * Math.sin(rad(30)))); lead(m, [pC, [pC[0] + 8, 226]], 132, 226); tag('label_ct_camera', ov, 132, 226);
    const pV = V.px(CT(VNEAR)); lead(m, [pV, [pV[0], 66]], 166, 66); tag('label_ct_vessel', ov, 166, 66);
    const pBn = V.px(CT(v3.add(mid.centreline[6], [0, 3, 0]))); lead(m, [pBn, [pBn[0] + 14, pBn[1] + 30]], pBn[0] + 26, pBn[1] + 30); tag('label_ct_bone', ov, pBn[0] + 26, pBn[1] + 30);
    g.node({ name: 'ct_marks', parent: ov, mesh: mesh('ct_marks', m, M.solidGlow), extras: NOSHADOW }); backPlate('scan_back', 'ct_marks');
  }
  {
    const V = viewOf('handView'), ov = V.over('today_over', xr), m = new Geo();
    const pV = V.px(CT(VNEAR)); lead(m, [pV, [pV[0], 40], [11, 40]], 11, 20); tag('label_t_vessel', ov, 11, 20);
    const pBn = V.px(CT(v3.add(mid.centreline[2], [0, 5, 0]))); lead(m, [pBn, [pBn[0], 206], [11, 206]], 11, 226); tag('label_t_bone', ov, 11, 226);
    const tip = mid.skin_tip, pS = V.px(CT([tip[0] - 3, tip[1] + 3, tip[2]])); lead(m, [pS, [pS[0], 206], [250, 206]], 250, 226); tag('label_ct_skin', ov, 250, 226);
    g.node({ name: 'today_marks', parent: ov, mesh: mesh('today_marks', m, M.solidGlow), extras: NOSHADOW }); backPlate('today_back', 'today_marks');
  }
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
