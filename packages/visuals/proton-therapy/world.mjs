// The escape of proton-therapy's scene spec (scene.yaml, part `world`, form gltf-builder): everything the explainer
// draws but the treatment couch (the draft's solid parts). Six pieces, each under its own node, apart from each other
// so that a step's camera sees one:
//
//   patient   (world metres, at the origin) the patient on the couch: the realistic body of Blender Studio's Human
//             Base Meshes (CC0) as pet-scanner 1.1.0 bakes it (lib/body.mesh, copied), solid and as glass with a
//             tumour inside, and an X-ray beam through the chest (photons going down, the dose along their way).
//   block     (centimetres, a node scaled 0.01) the bragg-peak core's block of tissue: 24 cm along the beam, a tumour
//             2.5 cm across at 16 cm depth in two lanes, X-rays in the upper and protons in the lower; the dose in each
//             lane as a glow as bright as the depth-dose curve (lib/dose.mjs: the core's curves), the particles as
//             streaks as long as the way each covers in a fixed exposure (the core's motion: a proton's streak
//             shortens as it slows). Under it a graph on the same depth axis. The block is lower than the core's (9 cm
//             against 13) so that block and graph together fill a 16:10 frame. Variants: the energies one after
//             another, the spread-out peak, carbon ions in the upper lane.
//   slices    (metres) a slab of the body across the chest, twice (lib/body-cut.mesh), one above the other, each cut
//             face carrying a dose map baked here: a sketch of an X-ray plan of seven beams and of a proton plan of two.
//   scan      (centimetres) pencil-beam scanning: a block, a tumour, two scanning magnets, the beam put spot by spot,
//             layer by layer, the deepest first.
//   timeline  (metres) an upright axis from 1900 to 2000, a mark an event in the story, a lead to each label.
//   sync      (metres, life size) a sketch of a synchrotron for protons and carbon ions with its beam lines and
//             treatment rooms, a patient in one for scale.
//
// Light. As pet-scanner and touch-screen: Scienced's stage lights with a room and one sun and has no bloom, so what
// glows is unlit and alpha-blended (the dose, the streaks, the beams) and reads the same on the cream page and the
// dark one; the backdrop is the model's own black (scienced.stage). Nothing that glows casts a shadow.
//
// What is a symbol, not to scale: the streaks (their length is the way covered in 0.075 s of a slowed-down clock),
// the glow's width (the beam's), the dose maps on the slices (a sketch of a plan, not a calculation of one).
//
//   build(g, ctx) → { clips, anchors, stats }
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { Geo, v3, quat, linRgb, TAU } from '../lib/scienced/shapes.mjs';
import { encodePng } from '../lib/png.mjs';
import * as D from './lib/dose.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
// the slices' dose maps are PNGs deflated by Node's own zlib (lib/png.mjs): their bytes, and the glb's pin, hold only
// with the zlib they were pinned with (visual.json bake.tools.node). SLIDEV_VISUALS_ANY_TOOLS=1 builds anyway.
export const ZLIB = '1.3.2';
const smooth = (k) => { const t = Math.min(1, Math.max(0, k)); return t * t * (3 - 2 * t); };
const mulberry32 = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const gauss = (rnd) => Math.sqrt(-2 * Math.log(Math.max(rnd(), 1e-6))) * Math.cos(TAU * rnd());
const erfc = (x) => { const z = Math.abs(x), t = 1 / (1 + 0.5 * z); const r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277))))))))); return x >= 0 ? r : 2 - r; };

// lib/body.mesh, lib/body-cut.mesh (pet-scanner 1.1.0's bake/body.py): 'MESH', uint32 header length, JSON header,
// float32 positions, uint16 indices, a byte of occlusion a vertex
function readMesh(file) {
  const b = readFileSync(file);
  if (b.subarray(0, 4).toString() !== 'MESH') throw new Error(`${file}: not a mesh`);
  const hl = b.readUInt32LE(4), head = JSON.parse(b.subarray(8, 8 + hl).toString());
  const P = new Float32Array(head.vertices * 3), I = new Uint16Array(head.triangles * 3);
  let o = 8 + hl;
  for (let i = 0; i < P.length; i++, o += 4) P[i] = Math.round(b.readFloatLE(o) * 8192) / 8192;
  for (let i = 0; i < I.length; i++, o += 2) I[i] = b.readUInt16LE(o);
  const AO = new Uint8Array(b.subarray(o, o + head.vertices));
  if (AO.length !== head.vertices) throw new Error(`${file}: no occlusion bytes`);
  return { head, P, I, AO };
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

// ---------------------------------------------------------------- the story's numbers
// the block (cm): 24 cm along the beam, a tumour 2.5 cm across at 16 cm, as the core has it (its RANGE = 8.04,
// TUMOUR = 7.9, S0 = 0.3 in units of 2 cm). The lanes stand closer than the core's (±2.25 cm, the block 9 cm high, the
// core's ±3.56 and 13.2): with the graph under it the picture is then as wide as a step's 16:10 frame, which on a
// phone is 390 px across.
const BL = 24, HY = 4.5, HZ = 3.2, LANE = 2.25, RANGE = 16.08, TUM = 15.8, RT = 1.25, S0 = 0.6;
// the energies step: ranges in water (cm) of 70, 100, 150 and 180 MeV protons (facts.md: NIST PSTAR, CSDA range)
export const ENERGIES = [[70, 4.08], [100, 7.72], [150, 15.77], [180, 21.65]];
// the spread-out peak over the tumour: ranges from 13.6 to 17.6 cm, eleven energies
const SOBP = [13.6, 17.6, 11];
// the clip of the beams, the core's periods: a photon every 1.533 s a streak, a proton every 2.3 s
const CLIP = 4.6, EXPO = 0.075;
// the patient: the tumour in the body's frame (metres; the couch's frame of lib/body.mesh), at the cut's plane
const TUMOUR_BODY = [0.05, 0.0, 0.03], RT_BODY = 0.022;

export async function build(g, ctx) {
if (process.versions.zlib !== ZLIB && !process.env.SLIDEV_VISUALS_ANY_TOOLS) throw new Error(`proton-therapy's pinned bytes need Node's zlib ${ZLIB} (Node 24 of the outreach_talks env); this node ${process.version} has zlib ${process.versions.zlib} (put ~/micromamba/envs/outreach_talks/bin first on PATH, or SLIDEV_VISUALS_ANY_TOOLS=1)`);
const anchors = [];
const NOSHADOW = { castShadow: false };

// ---------------------------------------------------------------- materials
const pbr = (name, rgb, metallic, roughness, more = {}) => g.material({ name, pbrMetallicRoughness: { baseColorFactor: rgb.length === 4 ? rgb : [...rgb, 1], metallicFactor: metallic, roughnessFactor: roughness }, ...more });
const unlit = (name, rgba, more = {}) => g.material({
  name, pbrMetallicRoughness: { baseColorFactor: rgba.length === 4 ? rgba : [...rgba, 1], metallicFactor: 0, roughnessFactor: 1, ...(more.tex != null ? { baseColorTexture: { index: more.tex } } : {}) },
  extensions: { KHR_materials_unlit: {} }, ...Object.fromEntries(Object.entries(more).filter(([k]) => k !== 'tex')),
});
const BLEND = { alphaMode: 'BLEND' }, BOTH = { doubleSided: true };
const PALE = linRgb(0.88, 0.95, 1.0), EDGE = linRgb(0.62, 0.74, 0.90), XRAY = linRgb(0.48, 0.73, 1.0), WARM = linRgb(0.98, 0.70, 0.30);
const PROTON = linRgb(0.93, 0.96, 1.0), CARBON = linRgb(1.0, 0.62, 0.30), GRID = linRgb(0.34, 0.40, 0.48), FAINT = linRgb(0.42, 0.48, 0.56);
const ROSE = linRgb(0.90, 0.47, 0.42), HOT = linRgb(...D.doseTint(1.0));
const M = {
  patient: pbr('patient', [1, 1, 1], 0, 0.72),
  patientClear: g.material({ name: 'patient_clear', pbrMetallicRoughness: { baseColorFactor: [...linRgb(0.50, 0.74, 1.0), 0.3], metallicFactor: 0, roughnessFactor: 0.25 }, alphaMode: 'BLEND' }),
  // the slices' cut faces: darker than pet-scanner's section, so that the dose map on it reads
  section: pbr('patient_section', linRgb(0.47, 0.40, 0.385), 0, 0.9),
  // a tumour: a rose lump, clear enough that the dose shows through it
  tumour: pbr('tumour', [...linRgb(0.86, 0.40, 0.36), 0.62], 0, 0.6, { ...BLEND, emissiveFactor: linRgb(0.26, 0.07, 0.06) }),
  wall: unlit('block_wall', [0.035, 0.035, 0.035, 1]),                  // vertex colours times this: the block's far walls, nearly black
  edge: unlit('block_edge', [...EDGE, 0.62], BLEND),
  glow: unlit('dose', [1, 1, 1, 1], { ...BLEND, ...BOTH }),          // vertex colours and alpha: dose, streaks, beams
  line: unlit('graph_line', [1, 1, 1, 1], BOTH),                     // vertex colours, opaque: curves, axes, ticks
  spot: unlit('spot', [...HOT, 1]),
  steel: pbr('magnet_yoke', linRgb(0.34, 0.37, 0.42), 0.55, 0.5),
  coil: pbr('magnet_coil', linRgb(0.74, 0.44, 0.22), 1, 0.42),
  pipe: pbr('beam_pipe', linRgb(0.66, 0.68, 0.72), 1, 0.34),
  dipole: pbr('dipole', linRgb(0.27, 0.37, 0.50), 0.15, 0.55),
  quad: pbr('quadrupole', linRgb(0.66, 0.54, 0.31), 0.2, 0.55),
  couch: pbr('room_couch', linRgb(0.20, 0.22, 0.25), 0, 0.7),
};
const mesh = (name, geo, material, unlitGeo = true) => g.mesh(name, [{ geo: geo.out({ unlit: unlitGeo }), material }]);
const empty = (name, parent, t) => { anchors.push(name); return g.node({ name, parent, t }); };
const rgba = (rgb, a) => [rgb[0], rgb[1], rgb[2], a];
// positions on a binary grid (1/k of the unit): such floats pack well
const snap = (geo, k) => { for (let i = 0; i < geo.P.length; i++) geo.P[i] = Math.round(geo.P[i] * k) / k; return geo; };
// a flat face through pts, turned so that it faces `out`
// (col: none, one rgba, or a function of the corner)
const face = (geo, pts, out, col = null) => { const n = v3.cross(v3.sub(pts[1], pts[0]), v3.sub(pts[2], pts[0])), q = v3.dot(n, out) < 0 ? [...pts].reverse() : pts; return geo.poly(q, typeof col === 'function' ? q.map(col) : col); };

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
const onOff = (clip, node, intervals, end, full = 1) => {
  const f = typeof full === 'number' ? [full, full, full] : full;
  const keys = [[0, 0, 0, 0]];
  for (const [a, b] of intervals) { keys.push([a, ...f]); if (b < end) keys.push([b, 0, 0, 0]); }
  keys.push([end, ...(intervals.length && intervals[intervals.length - 1][1] >= end ? f : [0, 0, 0])]);
  track(clip, node, 'scale', keys, true);
};

// A glow along an axis, without a shader: ribbons through the axis, a plane each (four, 45° apart), every ribbon
// brightest on the axis and gone at its edge. Seen from the side they add up to a soft beam with no step in it,
// where nested shells show their rims. A ribbon seen along its plane is a bright line, so the planes are turned
// (`turn`, of the first from the u axis) to stand 22.5° off the step's line of sight at the least.
// samples: [{ s (along the axis), w (the half width), rgb, a (the opacity on the axis, all ribbons together) }];
// at(s, u, v) → the point (u, v across the axis); profile: [[across −1…1, alpha]].
const SOFT = [[-1, 0], [-0.62, 0.3], [-0.3, 0.78], [0, 1], [0.3, 0.78], [0.62, 0.3], [1, 0]];       // a Gaussian to 2.4 σ
const FLAT = [[-1, 0], [-0.82, 0.45], [-0.62, 0.92], [0, 1], [0.62, 0.92], [0.82, 0.45], [1, 0]];   // a field with a soft edge
const ribbons = (geo, samples, at, { planes = 4, profile = SOFT, turn = Math.PI / 8 } = {}) => {
  const n = profile.length, perPlane = (a) => 1 - (1 - Math.min(0.97, Math.max(0, a))) ** (1 / planes);   // all of them deep at the axis
  for (let p = 0; p < planes; p++) {
    const th = turn + (p / planes) * Math.PI, cu = Math.cos(th), cv = Math.sin(th), i0 = geo.count;
    for (const { s, w, rgb, a } of samples) { const ap = perPlane(a); for (const [u, k] of profile) geo.vert(at(s, u * w * cu, u * w * cv), [0, 0, 1], rgba(rgb, ap * k)); }
    for (let i = 0; i < samples.length - 1; i++) for (let j = 0; j < n - 1; j++) { const q = i0 + i * n + j; geo.I.push(q, q + n, q + 1, q + 1, q + n, q + n + 1); }
  }
  return geo;
};
// how opaque a relative dose v is drawn, and in which tint (the core's doseColour: cool, paler upward, warm at the peak)
const doseA = (v) => 0.9 * Math.min(1.05, Math.max(0, v)) ** 0.85;
const doseRgb = (v) => linRgb(...D.doseTint(Math.min(1.05, Math.max(0, v))));

// A streak: two crossed blades along −x from its head (0) to its tail (−1), bright at the head and along its middle,
// gone at the tail and at the blades' edges; a node scales it: x its length, y and z its width.
const streakMesh = (name, rgb) => {
  const geo = new Geo();
  for (const [ay, az] of [[1, 0], [0, 1]]) {
    const i0 = geo.count, X = [[-1, 0], [-0.62, 0.3], [-0.22, 0.75], [0, 1]];
    for (const [x, a] of X) for (const s of [-0.5, 0, 0.5]) geo.vert([x, s * ay, s * az], [0, 0, 1], rgba(s === 0 ? v3.lerp(rgb, [1, 1, 1], 0.35 * a) : rgb, s === 0 ? a : 0));
    for (let k = 0; k < X.length - 1; k++) for (let j = 0; j < 2; j++) { const q = i0 + k * 3 + j; geo.I.push(q, q + 1, q + 3, q + 1, q + 4, q + 3); }
  }
  return mesh(name, geo, M.glow);
};
// The keys of a streak node from its flights. A flight: { t0, t1, at(tl) → [x, y, z] head, len(tl), w(tl) }, its own
// time tl = t − t0. Keys at each flight's samples; hidden (scale 0) between flights, in place. The clip loops: the
// flights are laid out so the state at 0 is the state at the end.
function streakTrack(clip, node, flights, samples, end) {
  const T = [], P = [], S = [];
  const add = (t, p, s) => { if (t < 0 || t > end) return; T.push(t); P.push(p); S.push(s); };
  const live = flights.filter((f) => f.t1 > 0 && f.t0 < end).sort((a, b) => a.t0 - b.t0);
  const at = (t) => { for (const f of live) if (t >= f.t0 && t <= f.t1) return f; return null; };
  const state = (f, t) => { const tl = t - f.t0; const w = f.w(tl); return [f.at(tl), [f.len(tl), w, w]]; };
  // the start of the clip
  { const f = at(0); if (f) { const [p, s] = state(f, 0); add(0, p, s); } else add(0, live[0] ? live[0].at(0) : [0, 0, 0], [0, 0, 0]); }
  for (const f of live) {
    const n = samples(f);
    if (f.t0 > 0) { add(f.t0 - 0.001, f.at(0), [0, 0, 0]); }
    for (let k = 0; k <= n; k++) { const t = f.t0 + (f.t1 - f.t0) * (k / n) ** 0.85; if (t > 0 && t < end) { const [p, s] = state(f, t); add(t, p, s); } }
    if (f.t1 < end) add(f.t1 + 0.001, f.at(f.t1 - f.t0), [0, 0, 0]);
  }
  { const f = at(end); if (f) { const [p, s] = state(f, end); add(end, p, s); } else add(end, P[P.length - 1], [0, 0, 0]); }
  const order = T.map((t, i) => [t, i]).sort((a, b) => a[0] - b[0]).map(([, i]) => i);
  track(clip, node, 'translation', order.map((i) => [T[i], ...P[i]]));
  track(clip, node, 'scale', order.map((i) => [T[i], ...S[i]]));
}

// the core's motion (bragg-peak.js STREAK_VERT), in cm and seconds: a photon crosses at 28 cm/s; a proton enters at
// 14 cm/s and slows as Bragg and Kleeman's range rule has it, its residual range falling as (1 − t/T)^(1/0.72).
// They start 4.6 cm before the block (the core: 6.4), which leaves the frame to the block.
const X0 = -4.6, VPH = 28, VPR = 14, XOUT = 28.6;
const xPhoton = (tl) => X0 + VPH * tl;
const xProton = (tl, range) => {
  const te = -X0 / VPR;
  if (tl < te) return X0 + VPR * tl;
  const u = Math.min(1, Math.max(0, (tl - te) * 0.72 * VPR / range));
  return range * (1 - (1 - u) ** 1.389);
};
const tStop = (range) => -X0 / VPR + range / (0.72 * VPR);

// A lane of streaks (the block's frame, cm): `kind` photon or ion; per launch a range (ions) or a stopping depth
// (photons, exponential); lateral offsets Gaussian, ions widening toward the end of their range by `spread`.
// Widths: a blade is clear at its edges, so what shows is half of w; 0.3 cm is 1.7 px of a phone's frame.
function laneFlights(kind, { y0, n, seed, period, rangeOf, spread = 0.28, end = CLIP }) {
  const rnd = mulberry32(seed), nodes = [];
  for (let i = 0; i < n; i++) {
    const ph = rnd() * period, flights = [];
    for (let k = -1; ph + k * period < end; k++) {
      const t0 = ph + k * period, ly = gauss(rnd) * S0 * 0.9, lz = gauss(rnd) * S0 * 0.9;
      if (kind === 'photon') {
        const stop = Math.min(-Math.log(Math.max(rnd(), 1e-5)) / 0.0554, 1e3);
        const xEnd = Math.min(stop, XOUT), t1 = (xEnd - X0) / VPH;
        flights.push({ t0, t1: t0 + t1, at: (tl) => [xPhoton(tl), y0 + ly, lz], len: (tl) => Math.max(0.05, Math.min(VPH * EXPO, xPhoton(tl) - X0)), w: () => 0.22 });
      } else {
        const range = rangeOf(rnd), ts = tStop(range);
        const wid = (x) => 1 + spread * Math.min(1, Math.max(0, x / range)) ** 2;
        flights.push({ t0, t1: t0 + ts, at: (tl) => { const x = xProton(tl, range); return [x, y0 + ly * wid(x), lz * wid(x)]; },
          len: (tl) => Math.max(0.2, xProton(tl, range) - xProton(Math.max(0, tl - EXPO), range)), w: (tl) => (tl > ts - 0.12 ? 0.34 : 0.27) });
      }
    }
    nodes.push(flights);
  }
  return nodes;
}

// ================================================================ the patient
const BODY = readMesh(join(HERE, 'lib/body.mesh')), CUT = readMesh(join(HERE, 'lib/body-cut.mesh'));
const TONE = linRgb(0.80, 0.77, 0.73), DEEP = linRgb(0.36, 0.33, 0.33);
const toneOf = (m) => { const c = new Uint8Array(m.head.vertices * 4);
  for (let v = 0; v < m.head.vertices; v++) { const k = Math.min(1, m.AO[v] / 255 / 0.66) ** 1.3, c3 = v3.mul(v3.lerp(DEEP, TONE, k), 0.45 + 0.55 * k);
    c.set([Math.round(c3[0] * 255), Math.round(c3[1] * 255), Math.round(c3[2] * 255), 255], v * 4); }
  return c; };
// the couch's top is at y = 0.84 (the draft's couch_top); the mesh's back lies at y = −0.14 of its frame
const BODY_AT = [0, 0.98, 0];
const TB = v3.add(BODY_AT, TUMOUR_BODY);
// the section at the cut's plane: a mask of what is inside the body there, from the cap's triangles (1 mm a texel)
const SEC = (() => {
  const { index0 } = CUT.head.cap, px = 0.001, x0 = -0.32, y0 = -0.16, W = 640, H = 320;
  const inside = new Uint8Array(W * H);
  for (let i = index0; i < CUT.I.length; i += 3) {
    const p = [0, 1, 2].map((k) => [CUT.P[CUT.I[i + k] * 3], CUT.P[CUT.I[i + k] * 3 + 1]]);
    const [a, b, c] = p, den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    if (Math.abs(den) < 1e-14) continue;
    const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
    for (let y = Math.max(0, Math.floor((Math.min(...ys) - y0) / px)); y <= Math.min(H - 1, Math.ceil((Math.max(...ys) - y0) / px)); y++)
      for (let x = Math.max(0, Math.floor((Math.min(...xs) - x0) / px)); x <= Math.min(W - 1, Math.ceil((Math.max(...xs) - x0) / px)); x++) {
        const X = x0 + (x + 0.5) * px, Y = y0 + (y + 0.5) * px;
        const l1 = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / den, l2 = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / den;
        if (l1 >= -1e-9 && l2 >= -1e-9 && l1 + l2 <= 1 + 1e-9) inside[y * W + x] = 1;
      }
  }
  const isIn = (X, Y) => { const x = Math.floor((X - x0) / px), y = Math.floor((Y - y0) / px); return x >= 0 && y >= 0 && x < W && y < H && inside[y * W + x] === 1; };
  return { px, x0, y0, W, H, inside, isIn };
})();
// along a ray through (x, y) of the section, going in direction u: how far back the skin is (cm)
const depthIn = (x, y, u) => { let d = 0; while (d < 0.6 && SEC.isIn(x - u[0] * d, y - u[1] * d)) d += 0.001; return d * 100; };

{ const N = normalsOf(BODY.P, BODY.I);
  const whole = g.mesh('patient', [{ geo: { position: BODY.P, normal: N, color: toneOf(BODY), index: BODY.I }, material: M.patient }]);
  g.node({ name: 'body_solid', t: [0, 0, 0] });
  g.node({ name: 'patient_solid', parent: 'body_solid', t: BODY_AT, mesh: whole });
  g.node({ name: 'body_glass', t: [0, 0, 0] });
  g.json.meshes.push({ name: 'patient_clear', primitives: [{ ...g.json.meshes[whole].primitives[0], material: M.patientClear }] });
  g.node({ name: 'patient_glass', parent: 'body_glass', t: BODY_AT, mesh: g.json.meshes.length - 1, extras: NOSHADOW });
  g.patientMesh = whole;
}
// a tumour: a lump with an uneven surface (seeded), radius r
const lump = (name, parent, c, r, seed, seg = 24, grid = 256) => {
  const geo = new Geo(), rnd = mulberry32(seed), bumps = Array.from({ length: 7 }, () => [v3.norm([gauss(rnd), gauss(rnd), gauss(rnd)]), 0.07 + 0.08 * rnd()]);
  geo.sphere([0, 0, 0], 1, seg, Math.round(seg * 0.6), null);
  geo.transform((p) => { const n = v3.norm(p); let k = 1; for (const [d, a] of bumps) k += a * Math.max(0, v3.dot(n, d)) ** 3 - a * 0.25; return v3.mul(n, r * k * (1 + 0.04 * Math.sin(7 * n[0] + 3 * n[1]) * Math.cos(5 * n[2]))); });
  snap(geo, grid);
  // normals again, from the faces
  const P = Float32Array.from(geo.P), N = normalsOf(P, geo.I);
  return g.node({ name, parent, t: c, mesh: g.mesh(name, [{ geo: { position: P, normal: N, index: geo.I }, material: M.tumour }]), extras: NOSHADOW });
};
lump('tumour_body', 'body_glass', TB, RT_BODY, 11, 24, 8192);
empty('label_patient', 'body_glass', v3.add(BODY_AT, [0.0, 0.12, 0.62]));
empty('label_tumour_body', 'body_glass', v3.add(TB, [0, 0.0, -0.03]));
empty('label_patient_solid', 'body_solid', v3.add(BODY_AT, [0.0, 0.12, 0.62]));

// ---- the X-ray beam through the chest, from above (an anterior field, 6 cm across): the photons come down through
// the tumour, most go on through the back and the couch; the dose all along their way inside the body
{ const xr = g.node({ name: 'xr_body' });
  const x = TB[0], z = TB[2];
  // the skin above and below the tumour, on the section's mask (the beam's axis)
  let yTop = TUMOUR_BODY[1]; while (SEC.isIn(TUMOUR_BODY[0], yTop + 0.001)) yTop += 0.001;
  let yBot = TUMOUR_BODY[1]; while (SEC.isIn(TUMOUR_BODY[0], yBot - 0.001)) yBot -= 0.001;
  const top = BODY_AT[1] + yTop, bot = BODY_AT[1] + yBot, W = 0.03, COUCH = 0.78;
  const at = (s, u, v) => [x + u, s, z + v], TURN = { profile: FLAT, turn: (12 + 22.5) * Math.PI / 180 };   // the step looks 12° off the x axis
  // the dose: a column of glow from the skin down to the back, as bright as the 6 MV curve at each depth
  { const geo = new Geo(), S = [];
    for (let k = 0; k <= 44; k++) { const d = k < 12 ? k * 0.0025 : 0.03 + (k - 12) * (top - bot - 0.03) / 32, v = D.xray(d * 100); S.push({ s: top - d, w: W * 1.25, rgb: doseRgb(v), a: doseA(v) }); }
    ribbons(geo, S, at, TURN);
    g.node({ name: 'xr_body_dose', parent: xr, mesh: mesh('xr_body_dose', snap(geo, 4096), M.glow), extras: NOSHADOW }); }
  // the beam in the air: faint, from above the body to the skin, and weaker from under the couch on down
  { const geo = new Geo(), out = D.xray((top - bot) * 100);
    ribbons(geo, [[top + 1.0, 0], [top + 0.7, 0.13], [top, 0.13]].map(([s, a]) => ({ s, w: W * 1.25, rgb: XRAY, a })), at, TURN);
    ribbons(geo, [[COUCH, 0.13 * out], [COUCH - 0.3, 0.13 * out], [COUCH - 0.62, 0]].map(([s, a]) => ({ s, w: W * 1.25, rgb: XRAY, a })), at, TURN);
    g.node({ name: 'xr_body_air', parent: xr, mesh: mesh('xr_body_air', snap(geo, 4096), M.glow), extras: NOSHADOW }); }
  // the photons: streaks going down (−y), 1.2 m/s of scene; a few stop where they interact, most leave
  const sm = streakMesh('photon_streak', XRAY), rnd = mulberry32(5), DOWN = quat.axis([0, 0, 1], -Math.PI / 2);
  const yStart = top + 0.9, yEnd = 0.2, v = 1.2, per = 1.0, endT = 4.0;
  for (let i = 0; i < 20; i++) {
    const node = `xr_body_ph${i}`, ph = rnd() * per, flights = [];
    for (let k = -1; ph + k * per < endT; k++) {
      const t0 = ph + k * per, ox = (rnd() * 2 - 1) * W * 0.85, oz = (rnd() * 2 - 1) * W * 0.85;
      const depth = -Math.log(Math.max(rnd(), 1e-5)) / 5.54;            // metres: 0.0554 /cm
      const yStop = depth < top - bot ? top - depth : yEnd, t1 = (yStart - yStop) / v;
      flights.push({ t0, t1: t0 + t1, at: (tl) => [x + ox, yStart - v * tl, z + oz], len: () => 0.075, w: () => 0.011 });
    }
    g.node({ name: node, parent: xr, r: DOWN, s: [0, 0, 0], mesh: sm, extras: NOSHADOW });
    streakTrack('xr_body_beam', node, flights, () => 2, endT);
  }
  empty('label_xr_in', xr, [x, top + 0.17, z - W * 1.3]);
  empty('label_xr_out', xr, [x, COUCH - 0.14, z - W * 1.3]);
  empty('label_xr_dose', xr, [x, (top + bot) / 2 + 0.04, z - W * 1.3]);
}

// ================================================================ the block (the core's)
const BLOCK = g.node({ name: 'block', t: [4, 1.0, 0], s: 0.01 });
// a block of tissue as the core draws its gel: nearly black, a little lighter toward the top, its edges pale lines.
// The far walls are an opaque box seen from inside; the near faces are not drawn, so the inside shows.
// `open`: walls left out ('+x': the far end, where the X-rays leave and their glow goes on past the block).
const tissue = (name, parent, c, s, open = []) => {
  const walls = new Geo(), lo = v3.sub(c, v3.mul(s, 0.5)), hi = v3.add(c, v3.mul(s, 0.5));
  const col = (p) => { const k = (p[1] - lo[1]) / s[1]; return [0.12 + 0.16 * k, 0.16 + 0.20 * k, 0.22 + 0.26 * k, 1]; };
  for (const ax of [0, 1, 2]) for (const sg of [-1, 1]) {
    if (open.includes(`${sg < 0 ? '-' : '+'}${'xyz'[ax]}`)) continue;
    const b = (ax + 1) % 3, d = (ax + 2) % 3, inward = [0, 0, 0]; inward[ax] = -sg;
    face(walls, [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, w]) => { const q = [0, 0, 0]; q[ax] = sg < 0 ? lo[ax] : hi[ax]; q[b] = u ? hi[b] : lo[b]; q[d] = w ? hi[d] : lo[d]; return q; }), inward, col);
  }
  g.node({ name: `${name}_walls`, parent, mesh: mesh(`${name}_walls`, walls, M.wall), extras: NOSHADOW });
  const edges = new Geo(), e = 0.075;
  for (const sy of [-1, 1]) for (const sz of [-1, 1]) edges.box([c[0], c[1] + sy * s[1] / 2, c[2] + sz * s[2] / 2], [s[0] + e, e, e], null);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) edges.box([c[0] + sx * s[0] / 2, c[1], c[2] + sz * s[2] / 2], [e, s[1] - e, e], null);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) edges.box([c[0] + sx * s[0] / 2, c[1] + sy * s[1] / 2, c[2]], [e, e, s[2] - e], null);
  g.node({ name: `${name}_edges`, parent, mesh: mesh(`${name}_edges`, edges, M.edge), extras: NOSHADOW });
};
tissue('block', BLOCK, [BL / 2, 0, 0], [BL, 2 * HY, 2 * HZ], ['+x']);
{ // a ruler along the bottom front edge: a tick a centimetre, longer each 5 cm
  const ruler = new Geo();
  for (let k = 0; k <= BL; k++) { const h = k % 5 === 0 ? 0.75 : 0.34; ruler.box([k, -HY - h / 2 - 0.12, HZ], [0.08, h, 0.02], rgba(EDGE, 1)); }
  g.node({ name: 'block_ruler', parent: BLOCK, mesh: mesh('block_ruler', ruler, M.line), extras: NOSHADOW });
  lump('tum_up', BLOCK, [TUM, LANE, 0], RT, 3);
  lump('tum_low', BLOCK, [TUM, -LANE, 0], RT, 3);
  empty('label_block', BLOCK, [1, HY + 0.7, HZ]);
  // The labels' places are set for a phone: its frame is 390 px wide (12 px a centimetre here), and a chip, 26 px high
  // and 16 px + 11 px a letter wide, hangs to the right of its anchor and below it. So an anchor is the top left corner
  // of its chip: long chips start on the left, and none starts where it would run past x = 28.
  empty('label_tum_up', BLOCK, [9.5, 0.75, 0]);
  empty('label_tum_low', BLOCK, [TUM + 1.5, 0.75, 0]);
  empty('label_depth0', BLOCK, [0, -HY - 0.4, HZ]);
  empty('label_depth16', BLOCK, [16, -HY - 0.4, HZ]);
  empty('label_depth24', BLOCK, [20.9, -HY - 0.4, HZ]);
}
// a dose band along a lane: ribbons as bright as f(x) (relative dose), the beam widening by `spread` toward `range`
// (ions scatter). Samples every 0.5 cm, and closer where the curve turns fast: `fine` [[centre, half width, step]].
const band = (name, parent, y0, f, { range = RANGE, spread = 0.28, x1 = BL, fine = [] } = {}) => {
  const X = new Set(); for (let x = 0; x <= x1 + 1e-9; x += 0.5) X.add(Math.round(x * 1000) / 1000);
  X.add(x1);
  for (const [c, h, st] of fine) for (let x = c - h; x <= c + h + 1e-9; x += st) if (x > 0 && x < x1) X.add(Math.round(x * 1000) / 1000);
  const S = [...X].sort((a, b) => a - b).map((x) => { const v = Math.max(0, f(x)); return { s: x, w: 2.4 * S0 * (1 + spread * Math.min(1, x / range) ** 2), rgb: doseRgb(v), a: doseA(v) }; });
  const geo = ribbons(new Geo(), S, (s, u, v) => [s, y0 + u, v]);
  return g.node({ name, parent, mesh: mesh(name, snap(geo, 256), M.glow), extras: NOSHADOW });
};
const P16 = D.bragg(RANGE), SO = D.sobp(...SOBP), C16 = D.carbon(RANGE);
const peakFine = (f) => [[f.peak, 1.3, 0.1]];
g.node({ name: 'xr_lane', parent: BLOCK }); band('xr_band', 'xr_lane', LANE, D.xray, { spread: 0, fine: [[1.2, 1.2, 0.15]] });
// the X-rays leave the block: a faint continuation in the air past its far side
{ const out = doseA(D.xray(BL)) * 0.55;
  const geo = ribbons(new Geo(), [[BL, out], [BL + 1.5, out * 0.7], [BL + 5.2, 0]].map(([s, a]) => ({ s, w: 2.4 * S0, rgb: XRAY, a })), (s, u, v) => [s, LANE + u, v]);
  g.node({ name: 'xr_exit', parent: 'xr_lane', mesh: mesh('xr_exit', snap(geo, 256), M.glow), extras: NOSHADOW });
}
g.node({ name: 'p_lane', parent: BLOCK }); band('p_band', 'p_lane', -LANE, P16, { fine: peakFine(P16) });
g.node({ name: 'p_sobp', parent: BLOCK }); band('sobp_band', 'p_sobp', -LANE, SO, { fine: [[SO.top[0] - 0.6, 1.0, 0.15], [SO.top[1] + 0.3, 1.0, 0.1]] });
g.node({ name: 'c_lane', parent: BLOCK }); band('c_band', 'c_lane', LANE, C16, { spread: 0.08, fine: [[C16.peak, 0.9, 0.06]] });
g.node({ name: 'p_energies', parent: BLOCK });
const EN = ENERGIES.map(([E, R], i) => { const f = D.bragg(R); band(`e_band${i}`, 'p_energies', -LANE, f, { range: R, x1: Math.min(BL, R + 1.6), fine: peakFine(f) }); return { E, R, f }; });
const ECYCLE = 2.6, EEND = ECYCLE * EN.length;
EN.forEach((e, i) => { g.json.nodes[g.id(`e_band${i}`)].scale = [0, 0, 0]; onOff('energies_cycle', `e_band${i}`, [[i * ECYCLE, (i + 1) * ECYCLE]], EEND); });
// where each of the four stops: a thin mark across the lane, there all the time, drawn on to where its label stands.
// The labels step down from left to right, each in a row of its own (on a phone a label is a third of the frame wide,
// and two side by side would print over each other); the fourth has no room on its right, so its mark turns under
// the lane and its label stands left of it.
const EROW = [LANE + 3.0, LANE + 0.6, -LANE + 2.7];
{ const geo = new Geo(), col = rgba(PALE, 0.5), y0 = -LANE - 1.5;
  EN.forEach((e, i) => {
    const y1 = i < 3 ? Math.min(HY - 0.12, EROW[i] - 0.35) : -LANE + 1.5;
    geo.box([e.R, (y0 + y1) / 2, 0], [0.07, y1 - y0, 0.07], col);
    if (i === 3) { geo.box([e.R, y0 - 0.3, 0], [0.07, 0.6, 0.07], col); geo.box([(e.R + 16.5) / 2, y0 - 0.6, 0], [e.R - 16.5, 0.07, 0.07], col); }
  });
  g.node({ name: 'e_marks', parent: 'p_energies', mesh: mesh('e_marks', geo, M.glow), extras: NOSHADOW });
}

// the streaks: three lanes of nodes; clips move them (the upper: X-rays, or carbon ions; the lower: protons of one
// range, or of the spread-out peak's ranges)
{ const phM = streakMesh('xray_streak', XRAY), prM = streakMesh('ion_streak', PROTON), cM = streakMesh('carbon_streak', v3.lerp(CARBON, [1, 1, 1], 0.25));
  g.node({ name: 'up_streaks', parent: BLOCK }); g.node({ name: 'low_streaks', parent: BLOCK }); g.node({ name: 'c_streaks', parent: BLOCK });
  const NUP = 34, NLOW = 44, NC = 26;
  for (let i = 0; i < NUP; i++) g.node({ name: `up${i}`, parent: 'up_streaks', s: [0, 0, 0], mesh: phM, extras: NOSHADOW });
  for (let i = 0; i < NLOW; i++) g.node({ name: `low${i}`, parent: 'low_streaks', s: [0, 0, 0], mesh: prM, extras: NOSHADOW });
  for (let i = 0; i < NC; i++) g.node({ name: `c${i}`, parent: 'c_streaks', s: [0, 0, 0], mesh: cM, extras: NOSHADOW });
  const ionSamples = () => 12, phSamples = () => 2;
  laneFlights('photon', { y0: LANE, n: NUP, seed: 21, period: CLIP / 3 }).forEach((fl, i) => streakTrack('xr_beam', `up${i}`, fl, phSamples, CLIP));
  // the core's range straggling: σ 0.26 cm on a 16 cm range
  laneFlights('ion', { y0: -LANE, n: NLOW, seed: 22, period: CLIP / 2, rangeOf: (r) => RANGE + 0.26 * gauss(r) }).forEach((fl, i) => streakTrack('p_beam', `low${i}`, fl, ionSamples, CLIP));
  // the spread-out peak: each proton's range drawn from the eleven energies, as often as their weights say
  const WS = SO.peaks.reduce((a, p) => a + p.w, 0);
  const pick = (r) => { let u = r() * WS; for (const p of SO.peaks) { u -= p.w; if (u <= 0) return p.R + 0.26 * gauss(r) * p.R / RANGE; } return SO.peaks[0].R; };
  laneFlights('ion', { y0: -LANE, n: NLOW, seed: 23, period: CLIP / 2, rangeOf: pick }).forEach((fl, i) => streakTrack('sobp_beam', `low${i}`, fl, ionSamples, CLIP));
  // carbon ions in the upper lane: less straggling, less widening
  laneFlights('ion', { y0: LANE, n: NC, seed: 24, period: CLIP / 2, rangeOf: (r) => RANGE + 0.09 * gauss(r), spread: 0.08 }).forEach((fl, i) => streakTrack('c_beam', `c${i}`, fl, ionSamples, CLIP));
}
// Labels. A chip stands to the right of its anchor and is as large on a phone as on a desk: 2.4 cm of this block
// high there, and 3 cm for the mark and the frame plus 0.94 cm a letter long (the step's frame, 36.5 cm, is 390 px).
// So the anchors stand where that leaves the dose free, and far enough left for the words to end inside the frame:
// in the air before the block, between the lanes, under the block's floor, above the graph.
empty('label_xr_lane', BLOCK, [-3.0, LANE + 3.0, 0]);
empty('label_p_lane', BLOCK, [-3.0, 0.75, 0]);
empty('label_peak', BLOCK, [16.3, -HY - 0.2, 0]);
empty('label_plateau', BLOCK, [-3.0, -HY - 0.2, 0]);
empty('label_xr_max', BLOCK, [1.5, LANE + 1.6, 0]);
empty('label_xr_beyond', BLOCK, [17.2, LANE + 1.6, 0]);
empty('label_p_beyond', BLOCK, [15.2, 0.55, 0]);
empty('label_sobp_top', BLOCK, [7.6, -HY - 0.2, 0]);
empty('label_sobp_entry', BLOCK, [-3.0, 0.9, 0]);
empty('label_c_peak', BLOCK, [-3.0, LANE + 3.0, 0]);
empty('label_c_tail', BLOCK, [12.2, LANE + 3.0, 0]);
EN.forEach((e, i) => empty(`label_e${i}`, BLOCK, i < 3 ? [e.R + 0.25, EROW[i], 0] : [16.0, -LANE - 1.4, 0]));

// ---- the graph under the block, on the same depth axis: relative dose, 0 to 100 % of each curve's maximum
const GH = 6.2, GY0 = -HY - 2.5 - GH, GZ = HZ;
const gy = (v) => GY0 + GH * v;
{ const ax = new Geo(), z = GZ, w = 0.09;
  ax.box([BL / 2, GY0, z], [BL + w, w, 0.02], rgba(EDGE, 1));                       // the depth axis
  ax.box([0, GY0 + GH / 2 + 0.2, z], [w, GH + 0.4, 0.02], rgba(EDGE, 1));           // the dose axis
  for (const v of [0.5, 1]) { for (let x = 0.3; x < BL; x += 0.8) ax.box([x + 0.2, gy(v), z - 0.01], [0.4, 0.05, 0.01], rgba(GRID, 1)); ax.box([-0.3, gy(v), z], [0.6, w, 0.02], rgba(EDGE, 1)); }
  for (let k = 0; k <= BL; k += 5) ax.box([k, GY0 - 0.3, z], [w, 0.6, 0.02], rgba(EDGE, 1));
  g.node({ name: 'graph_axes', parent: BLOCK, mesh: mesh('graph_axes', ax, M.line), extras: NOSHADOW });
  // the tumour's depth: a faint band from the block's floor down through the graph, its edges a little brighter
  const tb = new Geo(), x0 = TUM - RT, x1 = TUM + RT, yT = -HY - 0.06;
  face(tb, [[x0, GY0, z - 0.03], [x1, GY0, z - 0.03], [x1, yT, z - 0.03], [x0, yT, z - 0.03]], [0, 0, 1], rgba(ROSE, 0.13));
  for (const x of [x0, x1]) face(tb, [[x - 0.03, GY0, z - 0.02], [x + 0.03, GY0, z - 0.02], [x + 0.03, yT, z - 0.02], [x - 0.03, yT, z - 0.02]], [0, 0, 1], rgba(ROSE, 0.42));
  g.node({ name: 'g_tumour', parent: BLOCK, mesh: mesh('g_tumour', tb, M.glow), extras: NOSHADOW });
  empty('label_graph', BLOCK, [0.6, gy(1) + 1.0, z]);
  empty('label_g100', BLOCK, [-0.2, gy(1), z]);
  empty('label_g_tumour', BLOCK, [x1, GY0 - 1.0, z]);
}
// a curve on the graph: a stroke of width w (cm) through f over [x0, x1], in the plane z
const curve = (geo, f, col, { x0 = 0, x1 = BL, w = 0.15, dz = 0, step = 0.15, xs = [] } = {}) => {
  // every `step` cm, and every 0.03 cm within 1.5 cm of each peak (and of 0, where the X-rays build up)
  const X = new Set(); for (let x = x0; x <= x1 + 1e-9; x += step) X.add(Math.round(x * 1000) / 1000);
  X.add(x1);
  for (const p of [...xs, 0]) for (let x = p - 1.5; x <= p + 1.5; x += 0.03) if (x >= x0 && x <= x1) X.add(Math.round(x * 1000) / 1000);
  const pts = [...X].sort((a, b) => a - b).map((x) => [x, gy(Math.max(0, Math.min(1.08, f(x))))]);
  const i0 = geo.count;
  pts.forEach((p, k) => {
    const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)], d = v3.norm([b[0] - a[0], b[1] - a[1], 0]);
    geo.vert([p[0] + d[1] * w / 2, p[1] - d[0] * w / 2, GZ + 0.02 + dz], [0, 0, 1], col); geo.vert([p[0] - d[1] * w / 2, p[1] + d[0] * w / 2, GZ + 0.02 + dz], [0, 0, 1], col);
  });
  for (let k = 0; k < pts.length - 1; k++) { const a = i0 + k * 2; geo.I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  return geo;
};
const curveNode = (name, make, parent = BLOCK, s) => { const geo = new Geo(); make(geo); return g.node({ name, parent, s, mesh: mesh(name, snap(geo, 512), M.line), extras: NOSHADOW }); };
curveNode('g_xray', (geo) => curve(geo, D.xray, rgba(XRAY, 1)));
curveNode('g_proton', (geo) => curve(geo, P16, rgba(PROTON, 1), { dz: 0.03, xs: [P16.peak] }));
curveNode('g_sobp', (geo) => { for (const p of SO.peaks) curve(geo, (x) => p.w * p.f(x), rgba(FAINT, 1), { w: 0.07, dz: -0.005, step: 0.3, x1: Math.min(BL, p.R + 1.2), xs: [p.f.peak] }); curve(geo, SO, rgba(PROTON, 1), { dz: 0.03, xs: [SO.top[0], SO.top[1]] }); });
curveNode('g_carbon', (geo) => curve(geo, C16, rgba(CARBON, 1), { dz: 0.06, xs: [C16.peak] }));
g.node({ name: 'g_energies', parent: BLOCK });
curveNode('g_energies_all', (geo) => EN.forEach((e) => curve(geo, e.f, rgba(FAINT, 1), { w: 0.08, dz: -0.005, x1: Math.min(BL, e.R + 1.5), xs: [e.f.peak] })), 'g_energies');
EN.forEach((e, i) => { curveNode(`g_e${i}`, (geo) => curve(geo, e.f, rgba(PROTON, 1), { x1: Math.min(BL, e.R + 1.5), xs: [e.f.peak] }), 'g_energies', [0, 0, 0]); onOff('energies_cycle', `g_e${i}`, [[i * ECYCLE, (i + 1) * ECYCLE]], EEND); });
empty('label_g_xray', BLOCK, [6.6, gy(1) - 0.4, GZ]);
empty('label_g_proton', BLOCK, [0.6, gy(0.62), GZ]);
empty('label_g_carbon', BLOCK, [-3.0, gy(0.72), GZ]);
empty('label_g_sobp', BLOCK, [0.5, gy(0.48), GZ]);
// behind the tumour: a bracket over the last part of each lane
{ const geo = new Geo(), x0 = TUM + RT + 0.55, x1 = BL - 0.35, col = rgba(WARM, 0.95), t = 0.09;
  for (const sg of [1, -1]) {                                                         // over the upper lane, under the lower one
    const y = sg * LANE;
    geo.box([(x0 + x1) / 2, y + sg * 1.7, 0], [x1 - x0 + t, t, t], col);
    geo.box([x0, y + sg * 1.42, 0], [t, 0.56, t], col); geo.box([x1, y + sg * 1.42, 0], [t, 0.56, t], col);
  }
  g.node({ name: 'behind', parent: BLOCK, mesh: mesh('behind', geo, M.glow), extras: NOSHADOW });
  empty('label_behind_up', 'behind', [14.9, LANE + 3.0, 0]);
  empty('label_behind_low', 'behind', [13.1, -LANE - 1.5, 0]);
}

// ================================================================ the slices: two plans, sketched
// A slab of the chest each, 12 cm thick, its cut face toward the reader: lib/body-cut.mesh (the body beyond the
// cut, its cap) clipped again 12 cm on, the far side left open (the camera looks at the cut).
const SLICES = g.node({ name: 'slices', t: [-4, 0.5, 0] });
{ const { vertex0, index0 } = CUT.head.cap, colC = toneOf(CUT), Z1 = CUT.head.cut_z + 0.12;
  const slab = (() => {
    const P = [], C = [], I = [], kept = new Map(), made = new Map(), r = (v) => Math.round(v * 8192) / 8192;
    const keep = (i) => { if (!kept.has(i)) { kept.set(i, P.length / 3); P.push(CUT.P[i * 3], CUT.P[i * 3 + 1], CUT.P[i * 3 + 2]); C.push(colC[i * 4], colC[i * 4 + 1], colC[i * 4 + 2], 255); } return kept.get(i); };
    const cut = (a, b) => {                                                         // a on this side of Z1, b beyond
      const key = a < b ? a * 65536 + b : b * 65536 + a;
      if (!made.has(key)) { const k = (Z1 - CUT.P[a * 3 + 2]) / (CUT.P[b * 3 + 2] - CUT.P[a * 3 + 2]); made.set(key, P.length / 3);
        P.push(r(CUT.P[a * 3] + (CUT.P[b * 3] - CUT.P[a * 3]) * k), r(CUT.P[a * 3 + 1] + (CUT.P[b * 3 + 1] - CUT.P[a * 3 + 1]) * k), r(Z1));
        C.push(...[0, 1, 2].map((q) => Math.round(colC[a * 4 + q] + (colC[b * 4 + q] - colC[a * 4 + q]) * k)), 255); }
      return made.get(key);
    };
    for (let i = 0; i < index0; i += 3) {
      let t = [CUT.I[i], CUT.I[i + 1], CUT.I[i + 2]];
      const inn = t.map((v) => CUT.P[v * 3 + 2] <= Z1), n = inn.filter(Boolean).length;
      if (n === 0) continue;
      if (n === 3) { I.push(keep(t[0]), keep(t[1]), keep(t[2])); continue; }
      if (n === 1) { while (!(CUT.P[t[0] * 3 + 2] <= Z1)) t = [t[1], t[2], t[0]]; I.push(keep(t[0]), cut(t[0], t[1]), cut(t[0], t[2])); continue; }
      while (CUT.P[t[2] * 3 + 2] <= Z1) t = [t[1], t[2], t[0]];
      const bc = cut(t[1], t[2]), ac = cut(t[0], t[2]);
      I.push(keep(t[0]), keep(t[1]), bc, keep(t[0]), bc, ac);
    }
    return { P: Float32Array.from(P), C: Uint8Array.from(C), I };
  })();
  const capP = CUT.P.subarray(vertex0 * 3), capI = Uint16Array.from(CUT.I.subarray(index0), (i) => i - vertex0);
  const capN = new Float32Array(capP.length); for (let i = 2; i < capN.length; i += 3) capN[i] = -1;
  const cutMesh = g.mesh('patient_slab', [
    { geo: { position: slab.P, normal: normalsOf(slab.P, slab.I), color: slab.C, index: slab.I }, material: M.patient },
    { geo: { position: capP, normal: capN, index: capI }, material: M.section },
  ]);
  const T = [TUMOUR_BODY[0], TUMOUR_BODY[1]];
  // beams: their directions (where they go), in the section's plane; the X-ray plan's seven come from the front and
  // the back (none through the arms), the proton plan's two from the front, obliquely
  const dir = (deg) => [Math.sin(deg * Math.PI / 180), -Math.cos(deg * Math.PI / 180)];   // 0°: from the front, down
  const XB = [-60, -30, 0, 30, 60, 155, 205].map(dir), PB = [-35, 40].map(dir);
  const RTc = RT_BODY * 100, MARGIN = 0.4;
  const plan = (beams, kind) => {
    const { W, H, x0, y0, px } = SEC, val = new Float64Array(W * H);
    for (const u of beams) {
      const n = [-u[1], u[0]];
      // per lateral offset (1 mm bins): the skin's place along the beam, measured back from the tumour's centre
      const entry = new Map();
      const entryOf = (l) => { const key = Math.round(l * 1000); if (!entry.has(key)) { const px0 = T[0] + n[0] * key / 1000, py0 = T[1] + n[1] * key / 1000; entry.set(key, SEC.isIn(px0, py0) ? depthIn(px0, py0, u) : 0); } return entry.get(key); };
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        if (!SEC.inside[j * W + i]) continue;
        const X = x0 + (i + 0.5) * px, Y = y0 + (j + 0.5) * px, dx = X - T[0], dy = Y - T[1];
        const s = (dx * u[0] + dy * u[1]) * 100, l = (dx * n[0] + dy * n[1]) * 100;   // cm along the beam (0 at the tumour's centre), across it
        const e = entryOf(l / 100);                                                  // cm from the skin to the centre's plane
        const d = s + e;                                                              // depth below the skin
        let v;
        if (kind === 'x') {
          v = D.xray(d) * 0.5 * erfc((Math.abs(l) - (RTc + MARGIN)) / (Math.SQRT2 * 0.35));
        } else {
          const h = Math.sqrt(Math.max(0, (RTc + MARGIN) ** 2 - l * l)), prox = -h, dist = h;
          if (h <= 0) { v = 0; } else {
            const eFrac = 0.52 + 0.3 * Math.min(1, (dist - prox) / (e + dist));
            v = s < prox ? eFrac + (1 - eFrac) * smooth((s - prox + 2.5) / 2.5) ** 2 : s <= dist ? 1 : 0.5 * erfc((s - dist) / (Math.SQRT2 * 0.28));
            v *= 0.5 * erfc((Math.abs(l) - (RTc + MARGIN)) / (Math.SQRT2 * 0.4)) / (0.5 * erfc(-(RTc + MARGIN) / (Math.SQRT2 * 0.4)));
          }
        }
        val[j * W + i] += v;
      }
    }
    // normalised to the tumour's centre
    const c = val[Math.floor((T[1] - y0) / px) * W + Math.floor((T[0] - x0) / px)];
    const rgbaPx = new Uint8Array(W * H * 4);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const k = j * W + i; if (!SEC.inside[k]) continue;
      const v = val[k] / c, tint = D.doseTint(Math.min(1.05, v)), a = v < 0.015 ? 0 : Math.min(1, 0.22 + 0.78 * v) * smooth(v / 0.06);
      // the texture's rows run from the top (+y) down
      const o = ((H - 1 - j) * W + i) * 4;
      rgbaPx.set([Math.round(tint[0] * 255), Math.round(tint[1] * 255), Math.round(tint[2] * 255), Math.round(a * 255)], o);
    }
    return rgbaPx;
  };
  const ZF = CUT.head.cut_z;
  const quadOn = (name, parent, tex) => {
    const { W, H, x0, y0, px } = SEC, z = ZF - 0.0008, geo = new Geo();
    geo.vert([x0, y0, z], [0, 0, -1], null, [0, 1]); geo.vert([x0 + W * px, y0, z], [0, 0, -1], null, [1, 1]);
    geo.vert([x0 + W * px, y0 + H * px, z], [0, 0, -1], null, [1, 0]); geo.vert([x0, y0 + H * px, z], [0, 0, -1], null, [0, 0]);
    geo.I.push(0, 2, 1, 0, 3, 2);
    const m = unlit(`${name}_map`, [1, 1, 1, 1], { ...BLEND, tex });
    return g.node({ name, parent, mesh: g.mesh(name, [{ geo: geo.out({ unlit: true }), material: m }]), extras: NOSHADOW });
  };
  // an arrow a beam, just outside the skin where the beam's axis enters
  const arrows = (name, parent, beams, col) => {
    const geo = new Geo(), z = ZF - 0.0012;
    for (const u of beams) {
      const n = [-u[1], u[0]], at = (s, l) => [T[0] + u[0] * s + n[0] * l, T[1] + u[1] * s + n[1] * l, z];
      const tip = -(depthIn(T[0], T[1], u) / 100 + 0.012), neck = tip - 0.03, tail = tip - 0.085;
      face(geo, [at(tail, -0.0042), at(neck, -0.0042), at(neck, 0.0042), at(tail, 0.0042)], [0, 0, -1], col);
      face(geo, [at(neck, -0.016), at(tip, 0), at(neck, 0.016)], [0, 0, -1], col);
    }
    return g.node({ name, parent, mesh: mesh(name, geo, M.line), extras: NOSHADOW });
  };
  const ring = (name, parent) => {
    const geo = new Geo(), z = ZF - 0.0011, n = 48, r0 = RT_BODY - 0.0006, r1 = RT_BODY + 0.0028, col = rgba(ROSE, 1);
    for (let s = 0; s <= n; s++) { const a = (s / n) * TAU; geo.vert([T[0] + r0 * Math.cos(a), T[1] + r0 * Math.sin(a), z], [0, 0, -1], col); geo.vert([T[0] + r1 * Math.cos(a), T[1] + r1 * Math.sin(a), z], [0, 0, -1], col); }
    for (let s = 0; s < n; s++) { const a = s * 2; geo.I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    return g.node({ name, parent, mesh: mesh(name, geo, M.line), extras: NOSHADOW });
  };
  // One above the other, the X-ray plan on top: a phone's frame is 390 px wide and a label half of that, so the
  // slabs stand on the left (the camera looks from the head end, −z: +x is on its left) and their labels beside them.
  const sides = [['x', 0.25, XB, XRAY], ['p', -0.27, PB, PROTON]];
  for (const [k, dy, beams, col] of sides) {
    const root = g.node({ name: `slice_${k}`, parent: SLICES, t: [0, dy, 0] });
    g.node({ name: `slice_${k}_body`, parent: root, mesh: cutMesh });
    const png = encodePng(SEC.W, SEC.H, plan(beams, k));
    quadOn(`slice_${k}_dose`, root, g.texturePng(png, `dose_${k}`));
    arrows(`slice_${k}_beams`, root, beams, rgba(col, 1));
    ring(`slice_${k}_tumour`, root);
    empty(`label_slice_${k}`, root, [-0.335, 0.10, ZF]);
    empty(`label_slice_${k}_tumour`, root, [T[0] - RT_BODY * 0.75, T[1] - RT_BODY * 0.75, ZF]);
  }
  empty('label_bath', 'slice_x', [-0.155, -0.065, ZF]);
  empty('label_spared', 'slice_p', [-0.15, -0.065, ZF]);
}

// ================================================================ pencil-beam scanning
// The beam comes along +x through two scanning magnets (a steel frame and two coils each, the second turned a
// quarter round) and is put on the tumour spot by spot, a layer of one depth after another, the deepest first.
const SCAN = g.node({ name: 'scan', t: [4, 1.0, -3], s: 0.01 });
{ const L2 = 19, H2 = 6.2, TC = [10.6, 0, 0], TR = 3.5;
  tissue('scan', SCAN, [L2 / 2, 0, 0], [L2, 2 * H2, 2 * H2]);
  lump('scan_tumour', SCAN, TC, TR, 7, 32);
  const MAG = [-19, -11];
  for (const [i, mx] of MAG.entries()) {
    const y = new Geo(), c = new Geo();
    // the frame: four slabs round the beam; the coils: two flat windings on the poles, longer than the frame
    for (const sg of [-1, 1]) { y.chamferBox([0, sg * 2.45, 0], [4.2, 1.1, 6.0], 0.12, null); y.chamferBox([0, 0, sg * 2.45], [4.2, 3.8, 1.1], 0.12, null); c.chamferBox([0, sg * 1.45, 0], [5.6, 0.7, 3.5], 0.2, null); }
    if (i === 1) for (const q of [y, c]) q.rotate(quat.axis([1, 0, 0], Math.PI / 2));
    for (const q of [y, c]) q.translate([mx, 0, 0]);
    g.node({ name: `scan_yoke${i}`, parent: SCAN, mesh: g.mesh(`scan_yoke${i}`, [{ geo: y.out(), material: M.steel }]) });
    g.node({ name: `scan_coil${i}`, parent: SCAN, mesh: g.mesh(`scan_coil${i}`, [{ geo: c.out(), material: M.coil }]) });
  }
  // The camera looks from the far side (−z), so the block is on its left and the magnets on its right: a label hangs
  // to the right of its anchor, and the long ones are the tumour's. Each anchor is its chip's top left corner.
  empty('label_scan_magnets', SCAN, [-1.8, 5.8, 0]);
  empty('label_scan_tumour', SCAN, [TC[0] - 1.6, -TR - 0.8, 0]);
  // the beam before the magnets: a straight pencil
  const P0 = [MAG[1], 0, 0];
  { const geo = new Geo(); geo.tubeX(-34, -31, 0.17, 0.17, 8, rgba(PALE, 0), rgba(PALE, 0.8)); geo.tubeX(-31, MAG[1], 0.17, 0.17, 8, rgba(PALE, 0.8), rgba(PALE, 0.8));
    g.node({ name: 'scan_beam_in', parent: SCAN, mesh: mesh('scan_beam_in', geo, M.glow), extras: NOSHADOW }); }
  // the spots: layers, the deepest first; in each layer, rows; a spot every 1 cm inside the tumour's section
  const layers = [13.2, 11.9, 10.6, 9.3, 8.0], SP = 1.0, spots = [], radii = [];
  for (const x of layers) {
    const r = Math.sqrt(Math.max(0, TR * TR - (x - TC[0]) ** 2)) * 0.93;
    const rows = [];
    for (let yi = -Math.floor(r / SP); yi <= Math.floor(r / SP); yi++) {
      const y = yi * SP, row = [];
      const half = Math.sqrt(Math.max(0, r * r - y * y));
      for (let zi = -Math.floor(half / SP); zi <= Math.floor(half / SP); zi++) row.push([x, y, (yi % 2 ? -1 : 1) * zi * SP]);
      if (row.length) rows.push(row);
    }
    spots.push(rows); radii.push(r + 0.35);
  }
  // the clip: 0.1 s a spot, 0.7 s between layers (the energy changes), 1.8 s held at the end, then again
  const DWELL = 0.1, GAP = 0.7, HOLD = 1.8;
  let t = 0.5; const seq = [], span = [];
  spots.forEach((rows, li) => { const t0 = t; rows.forEach((row, ri) => { row.forEach((p) => { seq.push({ t, p, li }); t += DWELL; }); seq.push({ rowDone: [li, ri], t }); }); span.push([t0 - 0.25, t + 0.1]); t += GAP; });
  const END = t - GAP + HOLD;
  spots.forEach((rows, li) => rows.forEach((row, ri) => {
    const name = `spot_${li}_${ri}`, geo = new Geo(); for (const p of row) geo.sphere(p, 0.3, 8, 5, null);
    g.node({ name, parent: SCAN, s: [0, 0, 0], mesh: g.mesh(name, [{ geo: geo.out({ unlit: true }), material: M.spot }]), extras: NOSHADOW });
    const done = seq.find((s) => s.rowDone && s.rowDone[0] === li && s.rowDone[1] === ri);
    onOff('scan_paint', name, [[done.t, END - 0.25]], END);
  }));
  // each layer's outline: faint all the time, bright while the beam is on that layer
  { const all = new Geo(), hoop = (geo, x, r, w, col) => { const i0 = geo.count, n = 40; for (let s = 0; s <= n; s++) { const a = (s / n) * TAU; geo.vert([x, (r - w) * Math.cos(a), (r - w) * Math.sin(a)], [1, 0, 0], col); geo.vert([x, (r + w) * Math.cos(a), (r + w) * Math.sin(a)], [1, 0, 0], col); } for (let s = 0; s < n; s++) { const a = i0 + s * 2; geo.I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } };
    layers.forEach((x, li) => {
      hoop(all, x, radii[li], 0.045, rgba(PALE, 0.3));
      const now = new Geo(); hoop(now, x, radii[li], 0.09, rgba(PALE, 0.95));
      g.node({ name: `scan_layer${li}`, parent: SCAN, s: [0, 0, 0], mesh: mesh(`scan_layer${li}`, now, M.glow), extras: NOSHADOW });
      onOff('scan_paint', `scan_layer${li}`, [span[li]], END);
    });
    const lead = rgba(PALE, 0.45), line = (a, b) => { const d = v3.sub(b, a), l = v3.len(d), t = new Geo(); t.box([l / 2, 0, 0], [l, 0.07, 0.07], lead); t.rotate(quat.fromX(v3.norm(d))); t.translate(a); all.merge(t); };
    // leads to the labels that stand away from their things: the middle layer's (over the block), the magnets', the beam's
    line([layers[2], radii[2], 0], [layers[2], 8.5, 0]); line([-1.6, 4.95, 0], [-9.6, 3.15, 0]); line([-3.25, -4.0, 0], [-3.25, -0.3, 0]);
    g.node({ name: 'scan_layers', parent: SCAN, mesh: mesh('scan_layers', all, M.glow), extras: NOSHADOW });
  }
  // the beam from the second magnet to the spot: a node at P0 turned toward the spot and as long as the way to it
  const bm = new Geo(); bm.tubeX(0, 1, 0.17, 0.17, 8, rgba(PALE, 0.8), rgba(PALE, 0.8));
  g.node({ name: 'scan_beam', parent: SCAN, t: P0, s: [0, 0, 0], mesh: mesh('scan_beam', bm, M.glow), extras: NOSHADOW });
  const hit = new Geo(); hit.glow([0, 0, 0], 1.0, WARM, { shells: 5, core: 0.95, seg: 10, rings: 5 });
  g.node({ name: 'scan_hit', parent: SCAN, s: [0, 0, 0], mesh: mesh('scan_hit', hit, M.glow), extras: NOSHADOW });
  const rot = [[0, 0, 0, 0, 1]], scl = [[0, 0, 0, 0]], pos = [[0, ...P0]], hs = [[0, 0, 0, 0]];
  for (const s of seq) if (s.p) {
    const d = v3.sub(s.p, P0), q = quat.fromX(v3.norm(d));
    rot.push([s.t, ...q]); scl.push([s.t, v3.len(d), 1, 1]); pos.push([s.t, ...s.p]); hs.push([s.t, 1, 1, 1]);
  }
  const off = END - HOLD + 0.1;
  rot.push([off, 0, 0, 0, 1]); scl.push([off, 0, 0, 0]); pos.push([off, ...P0]); hs.push([off, 0, 0, 0]);
  rot.push([END, 0, 0, 0, 1]); scl.push([END, 0, 0, 0]); pos.push([END, ...P0]); hs.push([END, 0, 0, 0]);
  track('scan_paint', 'scan_beam', 'rotation', rot, true); track('scan_paint', 'scan_beam', 'scale', scl, true);
  track('scan_paint', 'scan_hit', 'translation', pos, true); track('scan_paint', 'scan_hit', 'scale', hs, true);
  empty('label_scan_layer', SCAN, [layers[2], 9.2, 0]);
  empty('label_scan_beam', SCAN, [-3.5, -3.5, 0]);
  g.scanStats = { spots: seq.filter((s) => s.p).length, layers: layers.length, clip: END };
}

// ================================================================ the timeline (metres: a century is 1.2 m, downward)
// An upright axis, a tick a decade, a mark each event; a thin lead from each mark to where its label stands, the
// labels one under another at even steps (two events six years apart would otherwise print over each other). Upright,
// because a phone's frame is 390 px wide and a label is half of that.
const TL = g.node({ name: 'timeline', t: [0, 1.0, -8] });
const EVENTS = [['bragg', 1904, 0.56], ['wilson', 1946, 0.13], ['berkeley', 1954, -0.05], ['harvard', 1961, -0.23], ['loma', 1990, -0.44], ['psi', 1996, -0.62]];
{ const AX = -0.5, yOf = (y) => (1950 - y) * 0.012, geo = new Geo(), w = 0.007, z = 0;
  geo.box([AX, 0, z], [w, yOf(1900) - yOf(2000) + w, 0.002], rgba(EDGE, 1));
  for (let y = 1900; y <= 2000; y += 10) { const l = y % 50 === 0 ? 0.075 : 0.034; geo.box([AX - l / 2, yOf(y), z], [l, w, 0.002], rgba(EDGE, 1)); }
  g.node({ name: 'timeline_axis', parent: TL, mesh: mesh('timeline_axis', geo, M.line), extras: NOSHADOW });
  const marks = new Geo(), lead = rgba(FAINT, 1), lw = 0.0042;
  const stroke = (a, b) => { const d = v3.norm(v3.sub(b, a)), n = [-d[1] * lw / 2, d[0] * lw / 2, 0]; face(marks, [v3.sub(a, n), v3.sub(b, n), v3.add(b, n), v3.add(a, n)], [0, 0, 1], lead); };
  for (const [id, year, slot] of EVENTS) {
    const y = yOf(year), x1 = AX + 0.05, x2 = AX + 0.16, x3 = AX + 0.2;
    stroke([AX, y, z], [x1, y, z]); stroke([x1, y, z], [x2, slot, z]); stroke([x2, slot, z], [x3, slot, z]);
    const dot = new Geo(); dot.disc(0.017, z + 0.001, 20, rgba(WARM, 1)); dot.translate([AX, y, 0]); marks.merge(dot);
    empty(`label_t_${id}`, TL, [x3 + 0.025, slot, z]);
  }
  g.node({ name: 'timeline_marks', parent: TL, mesh: mesh('timeline_marks', marks, M.line), extras: NOSHADOW });
}

// ================================================================ the synchrotron (metres, life size; a sketch)
// A ring 24.4 m across (76.7 m round): sixteen bending magnets with two focusing magnets between each pair, an
// accelerating cavity, the beam pipe through them. The injector (two ion sources, a linear accelerator) stands
// outside and joins the ring along a tangent at the back; the beam leaves along a tangent at the front, into a line
// with three branches, a treatment room each, a patient on a couch in the middle one. No hall, no walls: the rooms
// are outlines on the floor. A generic layout, neither CNAO's nor MedAustron's. It is laid out with the rooms toward
// +x and then mirrored (MIR), so that the rooms and the injector stand on the reader's left and their labels, which
// run to the right of their anchors, end inside a phone's frame.
const SYNC = g.node({ name: 'sync', t: [0, 0, 40] });
{ const R = 12.2, YB = 1.2, NDIP = 16, DEG = Math.PI / 180;
  const pt = (r, y, a) => [r * Math.cos(a), y, r * Math.sin(a)];
  // a box bent along the ring: radii r0…r1, heights y0…y1, angles a0…a1
  const arcBox = (geo, r0, r1, y0, y1, a0, a1, seg) => {
    for (let k = 0; k < seg; k++) {
      const A = a0 + (a1 - a0) * k / seg, B = a0 + (a1 - a0) * (k + 1) / seg, m = (A + B) / 2, rad = [Math.cos(m), 0, Math.sin(m)];
      face(geo, [pt(r1, y0, A), pt(r1, y0, B), pt(r1, y1, B), pt(r1, y1, A)], rad);
      face(geo, [pt(r0, y0, A), pt(r0, y0, B), pt(r0, y1, B), pt(r0, y1, A)], v3.mul(rad, -1));
      face(geo, [pt(r0, y1, A), pt(r1, y1, A), pt(r1, y1, B), pt(r0, y1, B)], [0, 1, 0]);
      face(geo, [pt(r0, y0, A), pt(r1, y0, A), pt(r1, y0, B), pt(r0, y0, B)], [0, -1, 0]);
    }
    for (const [a, sg] of [[a0, -1], [a1, 1]]) face(geo, [pt(r0, y0, a), pt(r1, y0, a), pt(r1, y1, a), pt(r0, y1, a)], [-sg * Math.sin(a), 0, sg * Math.cos(a)]);
  };
  // a box set on the ring at angle a, or anywhere, its x along `along`
  const boxAt = (geo, c, s, along) => { const b = new Geo(); b.box([0, 0, 0], s, null); b.rotate(quat.fromX(v3.norm(along))); b.translate(c); geo.merge(b); };
  const tan = (a) => [Math.sin(a), 0, -Math.cos(a)];                                // the way the beam goes round
  const MIR = (geo) => { for (let i = 0; i < geo.P.length; i += 3) { geo.P[i] = -geo.P[i]; geo.N[i] = -geo.N[i]; } for (let i = 0; i < geo.I.length; i += 3) { const t = geo.I[i + 1]; geo.I[i + 1] = geo.I[i + 2]; geo.I[i + 2] = t; } return geo; };
  const mir = (p) => [-p[0], p[1], p[2]];
  const dip = new Geo(), coil = new Geo(), qd = new Geo(), pipe = new Geo(), steel = new Geo();
  for (let k = 0; k < NDIP; k++) {
    const a = k * 22.5 * DEG;
    arcBox(dip, R - 0.5, R + 0.5, YB - 0.42, YB + 0.42, a - 5 * DEG, a + 5 * DEG, 3);
    for (const sg of [-1, 1]) arcBox(coil, R - 0.36, R + 0.36, YB - 0.2, YB + 0.2, a + sg * 5 * DEG, a + sg * 5.9 * DEG, 1);
    // between this magnet and the next: two focusing magnets; the cavity in one gap; nothing where the beam comes in
    // (the gap before the magnet at the back, 270°) and goes out (the gap after the magnet at the front, 90°)
    if (k === 3 || k === 12) continue;
    if (k === 8) { const c = new Geo(); c.tubeX(-0.75, 0.75, 0.42, 0.42, 16, null, null, true); c.rotate(quat.fromX(tan(a + 11.25 * DEG))); c.translate(pt(R, YB, a + 11.25 * DEG)); steel.merge(c); continue; }
    for (const da of [8.6, 13.9]) boxAt(qd, pt(R, YB, a + da * DEG), [0.5, 0.62, 0.62], tan(a + da * DEG));
  }
  { const ringGeo = new Geo(), prof = []; for (let s = 0; s <= 8; s++) { const b = (s / 8) * TAU; prof.push([R + 0.075 * Math.cos(b), 0.075 * Math.sin(b)]); }
    ringGeo.lathe(prof, 96, null); ringGeo.rotate(quat.axis([1, 0, 0], -Math.PI / 2)); ringGeo.translate([0, YB, 0]); pipe.merge(ringGeo); }
  const seg = (geo, a, b, r, c0 = null, c1 = c0) => { const d = v3.sub(b, a), l = v3.len(d), t = new Geo(); t.tubeX(0, l, r, r, 8, c0, c1); t.rotate(quat.fromX(v3.norm(d))); t.translate(a); geo.merge(t); };
  // the injector, at the back: two sources, their lines joining, a linear accelerator, the line into the ring
  const ZI = -R, src = new Geo();
  for (const dz of [-0.9, 0.9]) { src.chamferBox([17.6, YB, ZI + dz], [1.5, 1.0, 0.9], 0.08, null); seg(pipe, [16.85, YB, ZI + dz], [15.6, YB, ZI], 0.06); }
  seg(pipe, [15.6, YB, ZI], [14.6, YB, ZI], 0.06);
  { const c = new Geo(); c.tubeX(8.4, 14.6, 0.42, 0.42, 16, null, null, true); c.translate([0, YB, ZI]); steel.merge(c);
    for (const x of [9.2, 10.75, 12.3, 13.85]) { const f = new Geo(); f.tubeX(x - 0.07, x + 0.07, 0.5, 0.5, 16, null, null, true); f.translate([0, YB, ZI]); steel.merge(f); } }
  seg(pipe, [8.4, YB, ZI], [1.1, YB, ZI], 0.06);
  for (const x of [6.9, 5.4]) boxAt(qd, [x, YB, ZI], [0.4, 0.5, 0.5], [1, 0, 0]);
  // the way out, at the front: along the tangent, past three branches; each branch bends into a room
  const ZE = R, ROOMS = [17.6, 23.2, 28.8], ZISO = R - 4.6;
  seg(pipe, [1.1, YB, ZE], [ROOMS[2], YB, ZE], 0.06);
  for (const x of [5.2, 6.4, 10.6, 11.8, 14.6, 20.4, 26.0]) boxAt(qd, [x, YB, ZE], [0.4, 0.5, 0.5], [1, 0, 0]);
  const floor = new Geo(), couch = new Geo(), FL = rgba(FAINT, 1);
  for (const [i, x] of ROOMS.entries()) {
    boxAt(dip, [x, YB, ZE], [1.0, 0.7, 0.9], [1, 0, 0]);
    seg(pipe, [x, YB, ZE], [x, YB, ZISO + 0.7], 0.06);
    boxAt(qd, [x, YB, ZE - 1.5], [0.4, 0.5, 0.5], [0, 0, 1]);
    // the room: its outline on the floor, open where the beam comes in
    const x0 = x - 2.4, x1 = x + 2.4, z0 = ZISO - 3.2, z1 = ZE - 1.0, w = 0.14, y = 0.02;
    const strip = (a, b) => { const d = v3.norm(v3.sub(b, a)), n = [-d[2] * w / 2, 0, d[0] * w / 2]; face(floor, [v3.sub(a, n), v3.sub(b, n), v3.add(b, n), v3.add(a, n)], [0, 1, 0], FL); };
    strip([x0, y, z0], [x1, y, z0]); strip([x0, y, z0 - w / 2], [x0, y, z1 + w / 2]); strip([x1, y, z0 - w / 2], [x1, y, z1 + w / 2]);
    strip([x0, y, z1], [x - 0.7, y, z1]); strip([x + 0.7, y, z1], [x1, y, z1]);
    couch.chamferBox([x + 0.3, YB - 0.17, ZISO], [2.1, 0.06, 0.56], 0.02, null); couch.box([x + 0.75, (YB - 0.2) / 2, ZISO], [0.5, YB - 0.2, 0.4], null);
    void i;
  }
  const lay = (geo) => snap(MIR(geo), 1024).out();
  g.node({ name: 'sync_dipoles', parent: SYNC, mesh: g.mesh('sync_dipoles', [{ geo: lay(dip), material: M.dipole }, { geo: lay(coil), material: M.coil }]) });
  g.node({ name: 'sync_quads', parent: SYNC, mesh: g.mesh('sync_quads', [{ geo: lay(qd), material: M.quad }]) });
  g.node({ name: 'sync_injector', parent: SYNC, mesh: g.mesh('sync_injector', [{ geo: lay(steel), material: M.pipe }, { geo: lay(src), material: M.steel }]) });
  g.node({ name: 'sync_pipe', parent: SYNC, mesh: g.mesh('sync_pipe', [{ geo: lay(pipe), material: M.pipe }]) });
  g.node({ name: 'sync_rooms', parent: SYNC, mesh: mesh('sync_rooms', MIR(floor), M.line), extras: NOSHADOW });
  g.node({ name: 'sync_couch', parent: SYNC, mesh: g.mesh('sync_couch', [{ geo: lay(couch), material: M.couch }]) });
  // a patient on the couch in the middle room, life size: the same body, its chest in the beam's way
  g.node({ name: 'sync_patient', parent: SYNC, t: mir([ROOMS[1], YB, ZISO]), r: quat.axis([0, 1, 0], -Math.PI / 2), mesh: g.patientMesh });
  // the beam: a bunch going round, and the extracted beam along the line to the middle room
  const orbit = g.node({ name: 'sync_orbit', parent: SYNC, t: [0, YB, 0] });
  const bunch = new Geo(); bunch.glow([R, 0, 0], 0.62, PALE, { shells: 5, seg: 10, rings: 5 });
  g.node({ name: 'sync_bunch', parent: orbit, mesh: mesh('sync_bunch', bunch, M.glow), extras: NOSHADOW });
  const lit = new Geo(), LC = rgba(PALE, 0.75);
  seg(lit, [1.1, YB, ZE], [ROOMS[1], YB, ZE], 0.13, rgba(PALE, 0), LC); seg(lit, [ROOMS[1], YB, ZE], [ROOMS[1], YB, ZISO + 0.2], 0.13, LC);
  g.node({ name: 'sync_extracted', parent: SYNC, mesh: mesh('sync_extracted', MIR(lit), M.glow), extras: NOSHADOW });
  const turn = (k) => quat.axis([0, 1, 0], -k * TAU / 4);                            // the way of tan(), mirrored: at the front toward −x
  track('sync_orbit_spin', 'sync_orbit', 'rotation', [0, 1, 2, 3, 4].map((k) => [k * 0.6, ...turn(k)]));
  empty('label_sync_ring', SYNC, mir(pt(R + 0.5, YB + 0.4, 28 * DEG)));
  empty('label_sync_injector', SYNC, mir([17.6, YB + 4.6, ZI]));
  empty('label_sync_line', SYNC, mir([13.6, 0.2, ZE + 1.5]));
  empty('label_sync_room', SYNC, mir([ROOMS[1] + 2.4, 3.4, ZISO - 3.5]));
  g.syncSize = { R, circumference: TAU * R };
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
    body: { vertices: BODY.head.vertices, triangles: BODY.head.triangles, source: BODY.head.source },
    scan: g.scanStats, synchrotron: { radius_m: g.syncSize.R, circumference_m: Math.round(g.syncSize.circumference * 10) / 10 },
    extensionsUsed: json.extensionsUsed, extensionsRequired: json.extensionsRequired || [],
    steps: steps.length, toggled: toggle.length,
  };
};
return { clips, anchors, stats: statsOf };
}
