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
//             shortens as it slows). Under it a graph on the same depth axis. Variants: the energies one after
//             another, the spread-out peak, carbon ions in the upper lane.
//   slices    (metres) the body cut across the chest twice (lib/body-cut.mesh), each cut face carrying a dose map
//             baked here: a sketch of an X-ray plan of seven beams and of a proton plan of two.
//   scan      (centimetres) pencil-beam scanning: a block, a tumour, two scanning magnets, the beam put spot by spot,
//             layer by layer, the deepest first.
//   timeline  (metres) 1900 to 2030, a mark a year in the story.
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
// the block (cm): the core's L = 12, HY = 3.3, HZ = 1.6, LANE = 1.78, RANGE = 8.04, TUMOUR = 7.9, S0 = 0.3, in its
// units of 2 cm
const BL = 24, HY = 6.6, HZ = 3.2, LANE = 3.56, RANGE = 16.08, TUM = 15.8, RT = 1.25, S0 = 0.6;
// the energies step: ranges in water (cm) of 70, 100, 150 and 180 MeV protons (facts.md: NIST PSTAR, CSDA range)
export const ENERGIES = [[70, 4.08], [100, 7.72], [150, 15.77], [180, 21.66]];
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
const PROTON = linRgb(0.93, 0.96, 1.0), CARBON = linRgb(1.0, 0.62, 0.30), GRID = linRgb(0.30, 0.36, 0.44);
const M = {
  patient: pbr('patient', [1, 1, 1], 0, 0.72),
  patientClear: g.material({ name: 'patient_clear', pbrMetallicRoughness: { baseColorFactor: [...linRgb(0.50, 0.74, 1.0), 0.3], metallicFactor: 0, roughnessFactor: 0.25 }, alphaMode: 'BLEND' }),
  section: pbr('patient_section', linRgb(0.62, 0.50, 0.47), 0, 0.9),
  tumour: pbr('tumour', linRgb(0.80, 0.34, 0.28), 0, 0.55, { emissiveFactor: linRgb(0.22, 0.05, 0.03) }),
  tumourClear: pbr('tumour_clear', [...linRgb(0.86, 0.36, 0.30), 0.42], 0, 0.5, { ...BLEND, emissiveFactor: linRgb(0.20, 0.05, 0.03) }),
  wall: unlit('block_wall', [1, 1, 1, 1]),                          // vertex colours: the block's far walls, opaque
  edge: unlit('block_edge', [...EDGE, 0.75], BLEND),
  glow: unlit('dose', [1, 1, 1, 1], { ...BLEND, ...BOTH }),          // vertex colours and alpha: dose, streaks, beams
  line: unlit('graph_line', [1, 1, 1, 1], BOTH),                     // vertex colours, opaque: curves, axes, ticks
  spot: unlit('spot', [...PALE, 1]),
  steel: pbr('magnet_yoke', linRgb(0.30, 0.32, 0.36), 0.6, 0.45),
  coil: pbr('magnet_coil', linRgb(0.72, 0.42, 0.20), 1, 0.38),
  floor: pbr('room_floor', linRgb(0.16, 0.17, 0.19), 0, 0.85),
  room: pbr('room_wall', linRgb(0.30, 0.31, 0.33), 0, 0.8),
  pipe: pbr('beam_pipe', linRgb(0.62, 0.64, 0.68), 1, 0.3),
  dipole: pbr('dipole', linRgb(0.18, 0.32, 0.58), 0.2, 0.5),
  quad: pbr('quadrupole', linRgb(0.78, 0.62, 0.16), 0.2, 0.5),
};
const mesh = (name, geo, material, unlitGeo = true) => g.mesh(name, [{ geo: geo.out({ unlit: unlitGeo }), material }]);
const empty = (name, parent, t) => { anchors.push(name); return g.node({ name, parent, t }); };
const rgba = (rgb, a) => [rgb[0], rgb[1], rgb[2], a];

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

// A streak: two crossed quads along −x from its head (0) to its tail (−1), bright at the head and gone at the tail;
// a node scales it: x its length, y and z its width.
const streakMesh = (name, rgb) => {
  const geo = new Geo();
  for (const [ay, az] of [[1, 0], [0, 1]]) {
    const i0 = geo.count;
    for (const [x, a] of [[-1, 0], [-0.7, 0.25], [-0.25, 0.7], [0, 1]]) for (const s of [-0.5, 0.5]) geo.vert([x, s * ay, s * az], [0, 0, 1], rgba(rgb, a));
    for (let k = 0; k < 3; k++) { const a = i0 + k * 2; geo.I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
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
// 14 cm/s and slows as Bragg and Kleeman's range rule has it, its residual range falling as (1 − t/T)^(1/0.72)
const X0 = -6.4, VPH = 28, VPR = 14;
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
function laneFlights(kind, { y0, n, seed, period, rangeOf, spread = 0.28, end = CLIP }) {
  const rnd = mulberry32(seed), nodes = [];
  for (let i = 0; i < n; i++) {
    const ph = rnd() * period, flights = [];
    for (let k = -1; ph + k * period < end; k++) {
      const t0 = ph + k * period, ly = gauss(rnd) * S0 * 0.9, lz = gauss(rnd) * S0 * 0.9;
      if (kind === 'photon') {
        const stop = Math.min(-Math.log(Math.max(rnd(), 1e-5)) / 0.0554, 1e3);
        const xEnd = Math.min(stop, 34), t1 = (xEnd - X0) / VPH;
        flights.push({ t0, t1: t0 + t1, at: (tl) => [xPhoton(tl), y0 + ly, lz], len: (tl) => Math.max(0.05, Math.min(VPH * EXPO, xPhoton(tl) - X0)), w: (tl) => (stop < 34 && tl > t1 - 0.04 ? 0.05 : 0.075) });
      } else {
        const range = rangeOf(rnd), ts = tStop(range);
        const wid = (x) => 1 + spread * Math.min(1, Math.max(0, x / range)) ** 2;
        flights.push({ t0, t1: t0 + ts, at: (tl) => { const x = xProton(tl, range); return [x, y0 + ly * wid(x), lz * wid(x)]; },
          len: (tl) => Math.max(0.06, xProton(tl, range) - xProton(Math.max(0, tl - EXPO), range)), w: (tl) => (tl > ts - 0.12 ? 0.11 : 0.085) });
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
  const { vertex0, index0 } = CUT.head.cap, px = 0.001, x0 = -0.32, y0 = -0.16, W = 640, H = 320;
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
  void vertex0;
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
// a tumour: a lump with an uneven surface (seeded), radius r, in the material given
const lump = (name, parent, c, r, material, seed, seg = 28) => {
  const geo = new Geo(), rnd = mulberry32(seed), bumps = Array.from({ length: 7 }, () => [v3.norm([gauss(rnd), gauss(rnd), gauss(rnd)]), 0.07 + 0.08 * rnd()]);
  geo.sphere([0, 0, 0], 1, seg, Math.round(seg * 0.6), null);
  geo.transform((p) => { const n = v3.norm(p); let k = 1; for (const [d, a] of bumps) k += a * Math.max(0, v3.dot(n, d)) ** 3 - a * 0.25; return v3.mul(n, r * k * (1 + 0.04 * Math.sin(7 * n[0] + 3 * n[1]) * Math.cos(5 * n[2]))); });
  // normals again, from the faces
  const P = Float32Array.from(geo.P), N = normalsOf(P, geo.I);
  return g.node({ name, parent, t: c, mesh: g.mesh(name, [{ geo: { position: P, normal: N, index: geo.I }, material }]), extras: NOSHADOW });
};
lump('tumour_body', 'body_glass', TB, RT_BODY, M.tumour, 11);
empty('label_patient', 'body_glass', v3.add(BODY_AT, [0.0, 0.10, 0.55]));
empty('label_tumour_body', 'body_glass', v3.add(TB, [0, 0.02, 0]));
empty('label_patient_solid', 'body_solid', v3.add(BODY_AT, [0.0, 0.10, 0.55]));

// ---- the X-ray beam through the chest, from above (an anterior field): the photons come down through the tumour,
// most go on through the back and the couch; the dose all along their way inside the body
{ const xr = g.node({ name: 'xr_body' });
  const x = TB[0], z = TB[2];
  // the skin above and below the tumour, on the section's mask (the beam's axis)
  let yTop = TUMOUR_BODY[1]; while (SEC.isIn(TUMOUR_BODY[0], yTop + 0.001)) yTop += 0.001;
  let yBot = TUMOUR_BODY[1]; while (SEC.isIn(TUMOUR_BODY[0], yBot - 0.001)) yBot -= 0.001;
  const top = BODY_AT[1] + yTop, bot = BODY_AT[1] + yBot, W = 0.024;          // the field: 4.8 cm across
  // the dose: a column of glow from the skin down to the back, as bright as the 6 MV curve at each depth
  const geo = new Geo(), n = 48, seg = 14;
  for (const [rr, a0] of [[1.0, 0.22], [0.6, 0.38], [0.3, 0.6]]) {
    const i0 = geo.count;
    for (let k = 0; k <= n; k++) {
      const y = top - (top - bot) * k / n, v = D.xray((top - y) * 100);
      for (let s = 0; s <= seg; s++) { const a = (s / seg) * TAU; geo.vert([x + W * rr * Math.cos(a), y, z + W * rr * Math.sin(a)], [0, 1, 0], rgba(linRgb(...D.doseTint(v)), a0 * v)); }
    }
    for (let k = 0; k < n; k++) for (let s = 0; s < seg; s++) { const a = i0 + k * (seg + 1) + s, b = a + seg + 1; geo.I.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  g.node({ name: 'xr_body_dose', parent: xr, mesh: mesh('xr_body_dose', geo, M.glow), extras: NOSHADOW });
  // the beam's edges, faint, from above the body to below the couch
  const edges = new Geo();
  for (const dx of [-W, W]) for (const dz of [-W, W]) {
    const i0 = edges.count, y1 = top + 0.42, y2 = 0.5;
    for (const [y, a] of [[y1, 0], [top + 0.25, 0.22], [y2 + 0.1, 0.22], [y2, 0]]) for (const s of [-1, 1]) edges.vert([x + dx + s * 0.0015, y, z + dz], [0, 0, 1], rgba(XRAY, a));
    for (let k = 0; k < 3; k++) { const a = i0 + k * 2; edges.I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  g.node({ name: 'xr_body_edges', parent: xr, mesh: mesh('xr_body_edges', edges, M.glow), extras: NOSHADOW });
  // the photons: streaks going down (−y), 1.2 m/s of scene; a few stop where they interact, most leave
  const sm = streakMesh('photon_streak', XRAY), rnd = mulberry32(5), DOWN = quat.axis([0, 0, 1], -Math.PI / 2);
  const yStart = top + 0.45, yEnd = 0.45, v = 1.2, per = 1.0, endT = 4.0;
  for (let i = 0; i < 24; i++) {
    const node = `xr_body_ph${i}`, ph = rnd() * per, flights = [];
    for (let k = -1; ph + k * per < endT; k++) {
      const t0 = ph + k * per, ox = (rnd() * 2 - 1) * W * 0.9, oz = (rnd() * 2 - 1) * W * 0.9;
      const depth = -Math.log(Math.max(rnd(), 1e-5)) / 5.54;            // metres: 0.0554 /cm
      const yStop = Math.max(yEnd, top - depth), t1 = (yStart - yStop) / v;
      flights.push({ t0, t1: t0 + t1, at: (tl) => [x + ox, yStart - v * tl, z + oz], len: () => 0.06, w: () => 0.003 });
    }
    g.node({ name: node, parent: xr, r: DOWN, s: [0, 0, 0], mesh: sm, extras: NOSHADOW });
    streakTrack('xr_body_beam', node, flights, () => 2, endT);
  }
  empty('label_xr_in', xr, [x + W, top + 0.12, z]);
  empty('label_xr_out', xr, [x + W, 0.62, z]);
  empty('label_xr_dose', xr, [x - W * 0.6, (top + bot) / 2 + 0.02, z]);
}

// ================================================================ the block (the core's)
const BLOCK = g.node({ name: 'block', t: [4, 1.0, 0], s: 0.01 });
{ // the far walls: an opaque box seen from inside, darker below; the near faces are not drawn, so the inside shows
  const walls = new Geo(), col = (p) => { const k = (p[1] + HY) / (2 * HY); return [0.030 + 0.030 * k, 0.040 + 0.038 * k, 0.055 + 0.048 * k, 1]; };
  const c = [BL / 2, 0, 0], s = [BL, 2 * HY, 2 * HZ];
  walls.box(c, s, (p) => col(p));
  // inward: flip every triangle
  for (let i = 0; i < walls.I.length; i += 3) { const t = walls.I[i + 1]; walls.I[i + 1] = walls.I[i + 2]; walls.I[i + 2] = t; }
  g.node({ name: 'block_walls', parent: BLOCK, mesh: mesh('block_walls', walls, M.wall), extras: NOSHADOW });
  // the edges: twelve thin bars
  const edges = new Geo(), e = 0.05, ex = [0, BL], ey = [-HY, HY], ez = [-HZ, HZ];
  for (const y of ey) for (const z of ez) edges.box([BL / 2, y, z], [BL + e, e, e], null);
  for (const x of ex) for (const z of ez) edges.box([x, 0, z], [e, 2 * HY + e, e], null);
  for (const x of ex) for (const y of ey) edges.box([x, y, 0], [e, e, 2 * HZ + e], null);
  g.node({ name: 'block_edges', parent: BLOCK, mesh: mesh('block_edges', edges, M.edge), extras: NOSHADOW });
  // a ruler along the bottom front edge: a tick a centimetre, longer each 5 cm
  const ruler = new Geo();
  for (let k = 0; k <= BL; k++) { const h = k % 5 === 0 ? 0.7 : 0.32; ruler.box([k, -HY - h / 2 - 0.1, HZ], [0.06, h, 0.02], rgba(EDGE, 1)); }
  g.node({ name: 'block_ruler', parent: BLOCK, mesh: mesh('block_ruler', ruler, M.line), extras: NOSHADOW });
  lump('tum_up', BLOCK, [TUM, LANE, 0], RT, M.tumour, 3);
  lump('tum_low', BLOCK, [TUM, -LANE, 0], RT, M.tumour, 3);
  empty('label_block', BLOCK, [2, HY, HZ]);
  empty('label_tum_up', BLOCK, [TUM, LANE + RT, 0]);
  empty('label_tum_low', BLOCK, [TUM, -LANE - RT, 0]);
  empty('label_depth0', BLOCK, [0, -HY - 0.9, HZ]);
  empty('label_depth16', BLOCK, [16, -HY - 0.9, HZ]);
  empty('label_depth24', BLOCK, [BL, -HY - 0.9, HZ]);
}
// a dose band along a lane: nested glow shells, as bright as f(x) (relative dose), the beam widening by `spread`
// toward `range` (ions scatter). Samples denser where the curve changes fast.
const band = (name, parent, y0, f, { range = RANGE, spread = 0.28, x1 = BL, xs = null } = {}) => {
  const geo = new Geo(), seg = 8;
  // the depths: every 0.4 cm, every 0.08 cm round each peak
  const X = new Set(); for (let x = 0; x <= x1 + 1e-9; x += 0.4) X.add(Math.round(x * 1000) / 1000);
  X.add(x1);
  for (const p of xs || []) for (let x = p - 1.2; x <= p + 1.2; x += 0.08) if (x > 0 && x < x1) X.add(Math.round(x * 1000) / 1000);
  const xsSorted = [...X].sort((a, b) => a - b);
  for (const [rr, a0] of [[2.3, 0.16], [1.35, 0.30], [0.65, 0.55]]) {
    const i0 = geo.count;
    for (const x of xsSorted) {
      const v = Math.max(0, f(x)), r = S0 * rr * (1 + spread * Math.min(1, x / range) ** 2), tint = linRgb(...D.doseTint(Math.min(1.05, v)));
      for (let s = 0; s <= seg; s++) { const a = (s / seg) * TAU; geo.vert([x, y0 + r * Math.cos(a), r * Math.sin(a)], [0, 0, 1], rgba(tint, Math.min(1, a0 * v))); }
    }
    for (let k = 0; k < xsSorted.length - 1; k++) for (let s = 0; s < seg; s++) { const a = i0 + k * (seg + 1) + s, b = a + seg + 1; geo.I.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  return g.node({ name, parent, mesh: mesh(name, geo, M.glow), extras: NOSHADOW });
};
const P16 = D.bragg(RANGE), SO = D.sobp(...SOBP), C16 = D.carbon(RANGE);
g.node({ name: 'xr_lane', parent: BLOCK }); band('xr_band', 'xr_lane', LANE, D.xray, { spread: 0 });
// the X-rays leave the block: a faint continuation in the air past its far side
{ const geo = new Geo(), seg = 12;
  for (const [rr, a0] of [[1.35, 0.10], [0.65, 0.22]]) { const i0 = geo.count;
    for (const [x, k] of [[BL, 1], [BL + 6, 0]]) for (let s = 0; s <= seg; s++) { const a = (s / seg) * TAU, r = S0 * rr; geo.vert([x, LANE + r * Math.cos(a), r * Math.sin(a)], [0, 0, 1], rgba(XRAY, a0 * D.xray(BL) * k)); }
    for (let s = 0; s < seg; s++) { const a = i0 + s, b = a + seg + 1; geo.I.push(a, b, a + 1, a + 1, b, b + 1); } }
  g.node({ name: 'xr_exit', parent: 'xr_lane', mesh: mesh('xr_exit', geo, M.glow), extras: NOSHADOW });
}
g.node({ name: 'p_lane', parent: BLOCK }); band('p_band', 'p_lane', -LANE, P16, { xs: [P16.peak] });
g.node({ name: 'p_sobp', parent: BLOCK }); band('sobp_band', 'p_sobp', -LANE, SO, { xs: [SO.top[1]] });
g.node({ name: 'c_lane', parent: BLOCK }); band('c_band', 'c_lane', LANE, C16, { spread: 0.08, xs: [C16.peak] });
g.node({ name: 'p_energies', parent: BLOCK });
const EN = ENERGIES.map(([E, R], i) => { const f = D.bragg(R); band(`e_band${i}`, 'p_energies', -LANE, f, { range: R, xs: [f.peak] }); return { E, R, f }; });
const ECYCLE = 2.6, EEND = ECYCLE * EN.length;
EN.forEach((e, i) => { g.json.nodes[g.id(`e_band${i}`)].scale = [0, 0, 0]; onOff('energies_cycle', `e_band${i}`, [[i * ECYCLE, (i + 1) * ECYCLE]], EEND); });

// the streaks: two lanes of nodes; clips move them (the upper: X-rays, or carbon ions; the lower: protons of one
// range, or of the spread-out peak's ranges)
{ const phM = streakMesh('xray_streak', XRAY), prM = streakMesh('ion_streak', PROTON);
  g.node({ name: 'up_streaks', parent: BLOCK }); g.node({ name: 'low_streaks', parent: BLOCK });
  const NUP = 40, NLOW = 48;
  for (let i = 0; i < NUP; i++) g.node({ name: `up${i}`, parent: 'up_streaks', s: [0, 0, 0], mesh: phM, extras: NOSHADOW });
  for (let i = 0; i < NLOW; i++) g.node({ name: `low${i}`, parent: 'low_streaks', s: [0, 0, 0], mesh: prM, extras: NOSHADOW });
  const ionSamples = () => 12, phSamples = () => 2;
  laneFlights('photon', { y0: LANE, n: NUP, seed: 21, period: CLIP / 3 }).forEach((fl, i) => streakTrack('xr_beam', `up${i}`, fl, phSamples, CLIP));
  // the core's range straggling: σ 0.26 cm on a 16 cm range
  laneFlights('ion', { y0: -LANE, n: NLOW, seed: 22, period: CLIP / 2, rangeOf: (r) => RANGE + 0.26 * gauss(r) }).forEach((fl, i) => streakTrack('p_beam', `low${i}`, fl, ionSamples, CLIP));
  // the spread-out peak: each proton's range drawn from the eleven energies, as often as their weights say
  const W = SO.peaks.map((p) => p.w), WS = W.reduce((a, b) => a + b, 0);
  const pick = (r) => { let u = r() * WS; for (const p of SO.peaks) { u -= p.w; if (u <= 0) return p.R + 0.26 * gauss(r) * p.R / RANGE; } return SO.peaks[0].R; };
  laneFlights('ion', { y0: -LANE, n: NLOW, seed: 23, period: CLIP / 2, rangeOf: pick }).forEach((fl, i) => streakTrack('sobp_beam', `low${i}`, fl, ionSamples, CLIP));
  // carbon ions in the upper lane: less straggling, less widening
  laneFlights('ion', { y0: LANE, n: NUP, seed: 24, period: CLIP / 2, rangeOf: (r) => RANGE + 0.09 * gauss(r), spread: 0.08 }).forEach((fl, i) => streakTrack('c_beam', `up${i}`, fl, ionSamples, CLIP));
}
empty('label_xr_lane', BLOCK, [3, LANE + 1.6, 0]);
empty('label_p_lane', BLOCK, [3, -LANE + 1.6, 0]);
empty('label_peak', BLOCK, [P16.peak, -LANE + 0.9, 0]);
empty('label_plateau', BLOCK, [6, -LANE + 0.8, 0]);
empty('label_xr_max', BLOCK, [1.5, LANE + 0.9, 0]);
empty('label_xr_beyond', BLOCK, [21, LANE + 0.8, 0]);
empty('label_p_beyond', BLOCK, [21, -LANE + 0.6, 0]);
empty('label_sobp_top', BLOCK, [SO.top[0] + 0.5, -LANE + 1.1, 0]);
empty('label_sobp_entry', BLOCK, [4, -LANE + 0.9, 0]);
empty('label_c_peak', BLOCK, [C16.peak, LANE + 0.8, 0]);
empty('label_c_tail', BLOCK, [19.5, LANE + 0.5, 0]);
EN.forEach((e, i) => empty(`label_e${i}`, BLOCK, [e.f.peak, -LANE + 1.0, 0]));

// ---- the graph under the block, on the same depth axis: relative dose, 0 to 100 % of each curve's maximum
const GY0 = -HY - 11.0, GH = 8.4, GZ = HZ;
const gy = (v) => GY0 + GH * v;
{ const ax = new Geo(), z = GZ;
  ax.box([BL / 2, GY0, z], [BL + 0.6, 0.07, 0.02], rgba(EDGE, 1));                  // the depth axis
  ax.box([0, GY0 + GH / 2 + 0.3, z], [0.07, GH + 0.6, 0.02], rgba(EDGE, 1));         // the dose axis
  for (const v of [0.5, 1]) for (let x = 0.0; x < BL; x += 0.6) ax.box([x + 0.15, gy(v), z - 0.01], [0.3, 0.03, 0.01], rgba(GRID, 1));
  for (let k = 0; k <= BL; k += 1) { const h = k % 5 === 0 ? 0.5 : 0.24; ax.box([k, GY0 - h / 2, z], [0.05, h, 0.02], rgba(EDGE, 1)); }
  // the tumour's depth, a faint band across the graph
  ax.box([TUM, GY0 + GH / 2, z - 0.02], [2 * RT, GH, 0.01], rgba(linRgb(0.16, 0.08, 0.08), 1));
  g.node({ name: 'graph_axes', parent: BLOCK, mesh: mesh('graph_axes', ax, M.line), extras: NOSHADOW });
  empty('label_graph', BLOCK, [0, gy(1) + 0.4, z]);
  empty('label_g100', BLOCK, [-0.2, gy(1), z]);
  empty('label_g_tumour', BLOCK, [TUM, GY0 - 0.6, z]);
}
// a curve on the graph: a stroke of width w (cm) through f over [x0, x1], in the plane z
const curve = (geo, f, col, { x0 = 0, x1 = BL, w = 0.14, dz = 0, step = 0.15, xs = [] } = {}) => {
  // every `step` cm, and every 0.03 cm within 1.5 cm of each peak (and of 0, where the X-rays build up)
  const X = new Set(); for (let x = x0; x <= x1 + 1e-9; x += step) X.add(Math.round(x * 1000) / 1000);
  X.add(x1);
  for (const p of [...xs, 0]) for (let x = p - 1.5; x <= p + 1.5; x += 0.03) if (x >= x0 && x <= x1) X.add(Math.round(x * 1000) / 1000);
  const pts = [...X].sort((a, b) => a - b).map((x) => [x, gy(Math.max(0, Math.min(1.25, f(x))))]);
  const i0 = geo.count;
  pts.forEach((p, k) => {
    const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)], d = v3.norm([b[0] - a[0], b[1] - a[1], 0]);
    geo.vert([p[0] + d[1] * w / 2, p[1] - d[0] * w / 2, GZ + 0.02 + dz], [0, 0, 1], col); geo.vert([p[0] - d[1] * w / 2, p[1] + d[0] * w / 2, GZ + 0.02 + dz], [0, 0, 1], col);
  });
  for (let k = 0; k < pts.length - 1; k++) { const a = i0 + k * 2; geo.I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  return geo;
};
const curveNode = (name, build) => { const geo = new Geo(); build(geo); return g.node({ name, parent: BLOCK, mesh: mesh(name, geo, M.line), extras: NOSHADOW }); };
curveNode('g_xray', (geo) => curve(geo, D.xray, rgba(XRAY, 1)));
curveNode('g_proton', (geo) => curve(geo, P16, rgba(PROTON, 1), { xs: [P16.peak] }));
curveNode('g_sobp', (geo) => { for (const p of SO.peaks) curve(geo, (x) => p.w * p.f(x), rgba(linRgb(0.42, 0.48, 0.56), 1), { w: 0.06, dz: -0.005, x0: Math.max(0, p.f.peak - 9), xs: [p.f.peak] }); curve(geo, SO, rgba(PROTON, 1), { xs: [SO.top[1]] }); });
curveNode('g_carbon', (geo) => curve(geo, C16, rgba(CARBON, 1), { xs: [C16.peak] }));
g.node({ name: 'g_energies', parent: BLOCK });
{ const faint = new Geo(); EN.forEach((e) => curve(faint, e.f, rgba(linRgb(0.40, 0.46, 0.54), 1), { w: 0.08, dz: -0.005, xs: [e.f.peak] }));
  g.node({ name: 'g_energies_all', parent: 'g_energies', mesh: mesh('g_energies_all', faint, M.line), extras: NOSHADOW });
  EN.forEach((e, i) => { const geo = curve(new Geo(), e.f, rgba(PROTON, 1), { xs: [e.f.peak] }); g.node({ name: `g_e${i}`, parent: 'g_energies', s: [0, 0, 0], mesh: mesh(`g_e${i}`, geo, M.line), extras: NOSHADOW }); onOff('energies_cycle', `g_e${i}`, [[i * ECYCLE, (i + 1) * ECYCLE]], EEND); });
}
empty('label_g_xray', BLOCK, [9, gy(D.xray(9)) + 0.4, GZ]);
empty('label_g_proton', BLOCK, [8, gy(P16(8)) + 0.3, GZ]);
empty('label_g_carbon', BLOCK, [C16.peak + 0.3, gy(1) - 0.2, GZ]);
empty('label_g_sobp', BLOCK, [SO.top[0], gy(1) + 0.3, GZ]);
// behind the tumour: a faint bracket over the last part of each lane
{ const geo = new Geo(), x0 = TUM + RT + 0.6, x1 = BL - 0.3, col = rgba(WARM, 0.9);
  for (const y of [LANE, -LANE]) {
    geo.box([(x0 + x1) / 2, y + 2.0, 0], [x1 - x0, 0.06, 0.06], col);
    geo.box([x0, y + 1.75, 0], [0.06, 0.5, 0.06], col); geo.box([x1, y + 1.75, 0], [0.06, 0.5, 0.06], col);
  }
  g.node({ name: 'behind', parent: BLOCK, mesh: mesh('behind', geo, M.glow), extras: NOSHADOW });
  empty('label_behind_up', 'behind', [(x0 + x1) / 2, LANE + 2.1, 0]);
  empty('label_behind_low', 'behind', [(x0 + x1) / 2, -LANE + 2.1, 0]);
}

// ================================================================ the slices: two plans, sketched
const SLICES = g.node({ name: 'slices', t: [-4, 0.5, 0] });
{ const { vertex0, index0 } = CUT.head.cap, colC = toneOf(CUT);
  const skinP = CUT.P.subarray(0, vertex0 * 3), skinI = CUT.I.subarray(0, index0);
  const capP = CUT.P.subarray(vertex0 * 3), capI = Uint16Array.from(CUT.I.subarray(index0), (i) => i - vertex0);
  const capN = new Float32Array(capP.length); for (let i = 2; i < capN.length; i += 3) capN[i] = -1;
  const cutMesh = g.mesh('patient_cut', [
    { geo: { position: skinP, normal: normalsOf(skinP, skinI), color: colC.subarray(0, vertex0 * 4), index: skinI }, material: M.patient },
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
      const v = val[k] / c, tint = D.doseTint(Math.min(1.05, v)), a = v < 0.015 ? 0 : Math.min(1, 0.18 + 0.82 * v) * smooth(v / 0.06);
      // the texture's rows run from the top (+y) down
      const o = ((H - 1 - j) * W + i) * 4;
      rgbaPx.set([Math.round(tint[0] * 255), Math.round(tint[1] * 255), Math.round(tint[2] * 255), Math.round(a * 255)], o);
    }
    return rgbaPx;
  };
  const quadOn = (name, parent, tex) => {
    const { W, H, x0, y0, px } = SEC, z = 0.03 - 0.0008, geo = new Geo();
    geo.vert([x0, y0, z], [0, 0, -1], null, [0, 1]); geo.vert([x0 + W * px, y0, z], [0, 0, -1], null, [1, 1]);
    geo.vert([x0 + W * px, y0 + H * px, z], [0, 0, -1], null, [1, 0]); geo.vert([x0, y0 + H * px, z], [0, 0, -1], null, [0, 0]);
    geo.I.push(0, 2, 1, 0, 3, 2);
    const m = unlit(`${name}_map`, [1, 1, 1, 1], { ...BLEND, tex });
    return g.node({ name, parent, mesh: g.mesh(name, [{ geo: geo.out({ unlit: true }), material: m }]), extras: NOSHADOW });
  };
  const arrows = (name, parent, beams, col) => {
    const geo = new Geo(), z = 0.03 - 0.0012;
    for (const u of beams) {
      const n = [-u[1], u[0]], at = (s, l) => [T[0] + u[0] * s + n[0] * l, T[1] + u[1] * s + n[1] * l, z];
      geo.poly([at(-0.42, -0.003), at(-0.30, -0.003), at(-0.30, 0.003), at(-0.42, 0.003)], col, [0, 0, -1]);
      geo.poly([at(-0.30, -0.012), at(-0.275, 0), at(-0.30, 0.012)], col, [0, 0, -1]);
    }
    for (let i = 0; i < geo.I.length; i += 3) { const t = geo.I[i + 1]; geo.I[i + 1] = geo.I[i + 2]; geo.I[i + 2] = t; }
    return g.node({ name, parent, mesh: mesh(name, geo, M.line), extras: NOSHADOW });
  };
  const ring = (name, parent) => {
    const geo = new Geo(), z = 0.03 - 0.0011, n = 48, r0 = RT_BODY, r1 = RT_BODY + 0.0016, col = rgba(linRgb(0.95, 0.42, 0.32), 1);
    for (let s = 0; s <= n; s++) { const a = (s / n) * TAU; geo.vert([T[0] + r0 * Math.cos(a), T[1] + r0 * Math.sin(a), z], [0, 0, -1], col); geo.vert([T[0] + r1 * Math.cos(a), T[1] + r1 * Math.sin(a), z], [0, 0, -1], col); }
    for (let s = 0; s < n; s++) { const a = s * 2; geo.I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    return g.node({ name, parent, mesh: mesh(name, geo, M.line), extras: NOSHADOW });
  };
  const sides = [['x', -0.42, XB, XRAY], ['p', 0.42, PB, PROTON]];
  for (const [k, dx, beams, col] of sides) {
    const root = g.node({ name: `slice_${k}`, parent: SLICES, t: [dx, 0, 0] });
    g.node({ name: `slice_${k}_body`, parent: root, mesh: cutMesh });
    const png = encodePng(SEC.W, SEC.H, plan(beams, k));
    quadOn(`slice_${k}_dose`, root, g.texturePng(png, `dose_${k}`));
    arrows(`slice_${k}_beams`, root, beams, rgba(col, 1));
    ring(`slice_${k}_tumour`, root);
    empty(`label_slice_${k}`, root, [0, 0.20, 0.03]);
    empty(`label_slice_${k}_tumour`, root, [T[0] + RT_BODY, T[1] + RT_BODY, 0.03]);
  }
  empty('label_bath', 'slice_x', [-0.10, 0.06, 0.03]);
  empty('label_spared', 'slice_p', [-0.11, -0.06, 0.03]);
}

// ================================================================ pencil-beam scanning
const SCAN = g.node({ name: 'scan', t: [4, 1.0, -3], s: 0.01 });
{ const L2 = 20, H2 = 6.5, TC = [12, 0, 0], TR = 3.2;
  const walls = new Geo(); walls.box([L2 / 2, 0, 0], [L2, 2 * H2, 2 * H2], (p) => { const k = (p[1] + H2) / (2 * H2); return [0.030 + 0.030 * k, 0.040 + 0.038 * k, 0.055 + 0.048 * k, 1]; });
  for (let i = 0; i < walls.I.length; i += 3) { const t = walls.I[i + 1]; walls.I[i + 1] = walls.I[i + 2]; walls.I[i + 2] = t; }
  g.node({ name: 'scan_walls', parent: SCAN, mesh: mesh('scan_walls', walls, M.wall), extras: NOSHADOW });
  const edges = new Geo(), e = 0.05;
  for (const y of [-H2, H2]) for (const z of [-H2, H2]) edges.box([L2 / 2, y, z], [L2 + e, e, e], null);
  for (const x of [0, L2]) for (const z of [-H2, H2]) edges.box([x, 0, z], [e, 2 * H2 + e, e], null);
  for (const x of [0, L2]) for (const y of [-H2, H2]) edges.box([x, y, 0], [e, e, 2 * H2 + e], null);
  g.node({ name: 'scan_edges', parent: SCAN, mesh: mesh('scan_edges', edges, M.edge), extras: NOSHADOW });
  lump('scan_tumour', SCAN, TC, TR, M.tumourClear, 7, 36);
  // the scanning magnets: one pair bends the beam up and down, the next left and right (yokes and coils, schematic)
  const MAG = [-26, -19];
  for (const [i, mx] of MAG.entries()) {
    const y = new Geo(), c = new Geo(), vert = i === 0;
    for (const sgn of [-1, 1]) {
      const at = vert ? [mx, sgn * 1.6, 0] : [mx, 0, sgn * 1.6], sz = vert ? [3, 1.2, 3.6] : [3, 3.6, 1.2];
      y.box(at, sz, null);
      c.box(vert ? [mx, sgn * 0.9, 0] : [mx, 0, sgn * 0.9], vert ? [3.4, 0.3, 4.0] : [3.4, 4.0, 0.3], null);
    }
    g.node({ name: `scan_yoke${i}`, parent: SCAN, mesh: g.mesh(`scan_yoke${i}`, [{ geo: y.out(), material: M.steel }]) });
    g.node({ name: `scan_coil${i}`, parent: SCAN, mesh: g.mesh(`scan_coil${i}`, [{ geo: c.out(), material: M.coil }]) });
  }
  empty('label_scan_magnets', SCAN, [MAG[0] + 3.5, 3.0, 0]);
  empty('label_scan_tumour', SCAN, [TC[0], TC[1] + TR, 0]);
  // the beam before the magnets: a straight pencil
  const P0 = [MAG[1], 0, 0];
  { const geo = new Geo(); geo.tubeX(-40, MAG[1], 0.16, 0.16, 10, rgba(PALE, 0.55), rgba(PALE, 0.75));
    g.node({ name: 'scan_beam_in', parent: SCAN, mesh: mesh('scan_beam_in', geo, M.glow), extras: NOSHADOW }); }
  // the spots: layers, the deepest first; in each layer, rows; a spot every 0.9 cm inside the tumour's section
  const layers = [14.6, 13.4, 12.2, 11.0, 9.8], SP = 0.9, spots = [];
  for (const [li, x] of layers.entries()) {
    const r = Math.sqrt(Math.max(0, TR * TR - (x - TC[0]) ** 2)) * 0.92;
    const rows = [];
    for (let yi = -Math.floor(r / SP); yi <= Math.floor(r / SP); yi++) {
      const y = yi * SP, row = [];
      const half = Math.sqrt(Math.max(0, r * r - y * y));
      for (let zi = -Math.floor(half / SP); zi <= Math.floor(half / SP); zi++) row.push([x, y, (yi % 2 ? -1 : 1) * zi * SP]);
      if (row.length) rows.push(row);
    }
    spots.push(rows);
  }
  // the clip: 0.11 s a spot, 0.6 s between layers (the energy changes), 1.6 s held at the end, then again
  const DWELL = 0.11, GAP = 0.6;
  let t = 0.4; const seq = [];
  spots.forEach((rows, li) => { rows.forEach((row, ri) => { const t0 = t; row.forEach((p) => { seq.push({ t, p, li }); t += DWELL; }); seq.push({ rowDone: [li, ri], t, t0 }); }); t += GAP; });
  const END = t + 1.6;
  const spotGeo = (row) => { const geo = new Geo(); for (const p of row) geo.sphere(p, 0.26, 10, 6, null); return geo; };
  spots.forEach((rows, li) => rows.forEach((row, ri) => {
    const name = `spot_${li}_${ri}`, geo = spotGeo(row);
    g.node({ name, parent: SCAN, s: [0, 0, 0], mesh: g.mesh(name, [{ geo: geo.out({ unlit: true }), material: M.spot }]), extras: NOSHADOW });
    const done = seq.find((s) => s.rowDone && s.rowDone[0] === li && s.rowDone[1] === ri);
    onOff('scan_paint', name, [[done.t, END - 0.3]], END);
  }));
  // the beam from the second magnet to the spot: a node at P0 turned toward the spot and as long as the way to it
  const bm = new Geo(); bm.tubeX(0, 1, 0.13, 0.13, 10, rgba(PALE, 0.85), rgba(PALE, 0.85));
  g.node({ name: 'scan_beam', parent: SCAN, t: P0, s: [0, 0, 0], mesh: mesh('scan_beam', bm, M.glow), extras: NOSHADOW });
  const hit = new Geo(); hit.glow([0, 0, 0], 0.9, WARM, { shells: 4, core: 0.95 });
  g.node({ name: 'scan_hit', parent: SCAN, s: [0, 0, 0], mesh: mesh('scan_hit', hit, M.glow), extras: NOSHADOW });
  const rot = [[0, 0, 0, 0, 1]], scl = [[0, 0, 0, 0]], pos = [[0, ...P0]], hs = [[0, 0, 0, 0]];
  for (const s of seq) if (s.p) {
    const d = v3.sub(s.p, P0), q = quat.fromX(v3.norm(d));
    rot.push([s.t, ...q]); scl.push([s.t, v3.len(d), 1, 1]); pos.push([s.t, ...s.p]); hs.push([s.t, 1, 1, 1]);
  }
  rot.push([END - 1.6, 0, 0, 0, 1]); scl.push([END - 1.6, 0, 0, 0]); pos.push([END - 1.6, ...P0]); hs.push([END - 1.6, 0, 0, 0]);
  rot.push([END, 0, 0, 0, 1]); scl.push([END, 0, 0, 0]); pos.push([END, ...P0]); hs.push([END, 0, 0, 0]);
  track('scan_paint', 'scan_beam', 'rotation', rot, true); track('scan_paint', 'scan_beam', 'scale', scl, true);
  track('scan_paint', 'scan_hit', 'translation', pos, true); track('scan_paint', 'scan_hit', 'scale', hs, true);
  empty('label_scan_layer', SCAN, [layers[0], 3.4, 0]);
  empty('label_scan_beam', SCAN, [-8, 0.6, 0]);
  g.scanStats = { spots: seq.filter((s) => s.p).length, layers: layers.length, clip: END };
}

// ================================================================ the timeline (metres: a decade is 0.5 m)
const TL = g.node({ name: 'timeline', t: [0, 1.0, -8] });
const EVENTS = [['bragg', 1904], ['wilson', 1946], ['berkeley', 1954], ['uppsala', 1957], ['harvard', 1961], ['loma', 1990], ['himac', 1994], ['psi', 1996]];
{ const yx = (y) => (y - 1965) * 0.05, geo = new Geo(), z = 0;
  geo.box([yx(1965), 0, z], [yx(2030) - yx(1900), 0.012, 0.012], rgba(EDGE, 1));
  for (let y = 1900; y <= 2030; y += 10) { const h = y % 50 === 0 ? 0.09 : 0.05; geo.box([yx(y), -h / 2, z], [0.008, h, 0.008], rgba(EDGE, 1)); }
  g.node({ name: 'timeline_axis', parent: TL, mesh: mesh('timeline_axis', geo, M.line), extras: NOSHADOW });
  const marks = new Geo();
  EVENTS.forEach(([, y], i) => { const up = i % 2 === 0 ? 1 : -1, h = 0.10 + 0.05 * (i % 3); marks.box([yx(y), up * h / 2, z], [0.006, h, 0.006], rgba(WARM, 1)); marks.sphere([yx(y), 0, z], 0.022, 14, 8, rgba(WARM, 1)); empty(`label_t_${EVENTS[i][0]}`, TL, [yx(y), up * h, z]); });
  g.node({ name: 'timeline_marks', parent: TL, mesh: mesh('timeline_marks', marks, M.line), extras: NOSHADOW });
}

// ================================================================ the synchrotron (metres, life size; a sketch)
const SYNC = g.node({ name: 'sync', t: [0, 0, 40] });
{ const R = 12.2, NDIP = 16;
  const dip = new Geo(), qd = new Geo(), pipe = new Geo();
  for (let k = 0; k < NDIP; k++) {
    const a = ((k + 0.5) / NDIP) * TAU, c = [R * Math.cos(a), 1.2, R * Math.sin(a)];
    const b = new Geo(); b.chamferBox([0, 0, 0], [1.1, 0.9, 3.2], 0.08, null); b.rotate(quat.axis([0, 1, 0], -a)); b.translate(c); dip.merge(b);
    const a2 = (k / NDIP) * TAU, c2 = [R * Math.cos(a2), 1.2, R * Math.sin(a2)];
    const q = new Geo(); q.chamferBox([0, 0, 0], [0.8, 0.8, 0.6], 0.06, null); q.rotate(quat.axis([0, 1, 0], -a2)); q.translate(c2); qd.merge(q);
  }
  const ringGeo = new Geo(); ringGeo.lathe([[R - 0.05, -0.05], [R + 0.05, -0.05], [R + 0.05, 0.05], [R - 0.05, 0.05], [R - 0.05, -0.05]], 96, null);
  ringGeo.rotate(quat.axis([1, 0, 0], -Math.PI / 2)); ringGeo.translate([0, 1.2, 0]); pipe.merge(ringGeo);
  // the injector, outside the ring, and its line in; the extraction line out to three rooms
  const inj = new Geo(); inj.chamferBox([-R - 7, 1.2, -6.5], [8, 1.0, 1.0], 0.1, null);
  const lineIn = new Geo(); lineIn.tubeX(0, 1, 0.05, 0.05, 10, null, null); lineIn.transform((p) => [p[0] * 6.3 - R - 3, p[1] + 1.2, p[2] - 6.5]);
  pipe.merge(lineIn);
  g.node({ name: 'sync_dipoles', parent: SYNC, mesh: g.mesh('sync_dipoles', [{ geo: dip.out(), material: M.dipole }]) });
  g.node({ name: 'sync_quads', parent: SYNC, mesh: g.mesh('sync_quads', [{ geo: qd.out(), material: M.quad }]) });
  g.node({ name: 'sync_injector', parent: SYNC, mesh: g.mesh('sync_injector', [{ geo: inj.out(), material: M.steel }]) });
  // rooms: floors and low walls, beyond the ring on +x; the extraction line splits to each
  const rooms = new Geo(), walls = new Geo(), lines = new Geo();
  const RX = R + 14, ROOM = 6, ZR = [-8, 0, 8];
  for (const z of ZR) {
    rooms.box([RX, 0.05, z], [ROOM, 0.1, ROOM - 0.6], null);
    walls.box([RX + ROOM / 2, 1.0, z], [0.3, 2.0, ROOM - 0.6], null);
    walls.box([RX, 1.0, z - (ROOM - 0.6) / 2], [ROOM, 2.0, 0.3], null);
  }
  // the line: tangent at the ring's +x side (z from 0), then straight on +x, splitting with bends to each room
  const seg = (a, b) => { const d = v3.sub(b, a), l = v3.len(d), t = new Geo(); t.tubeX(0, l, 0.06, 0.06, 8, null, null); t.rotate(quat.fromX(v3.norm(d))); t.translate(a); lines.merge(t); };
  seg([R, 1.2, -3], [R + 6, 1.2, -3]); seg([R + 6, 1.2, -3], [R + 9, 1.2, 0]);
  for (const z of ZR) { seg([R + 9, 1.2, 0], [R + 10.5, 1.2, z]); seg([R + 10.5, 1.2, z], [RX - 0.6, 1.2, z]); }
  pipe.merge(lines);
  g.node({ name: 'sync_pipe', parent: SYNC, mesh: g.mesh('sync_pipe', [{ geo: pipe.out(), material: M.pipe }]) });
  g.node({ name: 'sync_rooms', parent: SYNC, mesh: g.mesh('sync_rooms', [{ geo: rooms.out(), material: M.floor }, { geo: walls.out(), material: M.room }]) });
  // a patient on a couch in the middle room, for scale: the same body mesh, head toward the beam
  const couch = new Geo(); couch.box([RX - 0.4, 0.45, 0], [1.9, 0.08, 0.55], null); couch.box([RX - 0.4, 0.22, 0], [0.4, 0.44, 0.35], null);
  g.node({ name: 'sync_couch', parent: SYNC, mesh: g.mesh('sync_couch', [{ geo: couch.out(), material: M.room }]) });
  g.node({ name: 'sync_patient', parent: SYNC, t: [RX - 0.4 - 0.32, 0.63, 0], r: quat.axis([0, 1, 0], Math.PI / 2), mesh: g.patientMesh });
  // the beam: a glow going round, and lit along the line to the middle room
  const orbit = g.node({ name: 'sync_orbit', parent: SYNC, t: [0, 1.2, 0] });
  const bunch = new Geo(); bunch.glow([R, 0, 0], 0.45, PALE, { shells: 4 });
  g.node({ name: 'sync_bunch', parent: orbit, mesh: mesh('sync_bunch', bunch, M.glow), extras: NOSHADOW });
  const lit = new Geo(); const litSeg = (a, b) => { const d = v3.sub(b, a), l = v3.len(d), t = new Geo(); t.tubeX(0, l, 0.12, 0.12, 8, rgba(PALE, 0.5), rgba(PALE, 0.5)); t.rotate(quat.fromX(v3.norm(d))); t.translate(a); lit.merge(t); };
  litSeg([R, 1.2, -3], [R + 6, 1.2, -3]); litSeg([R + 6, 1.2, -3], [R + 9, 1.2, 0]); litSeg([R + 9, 1.2, 0], [R + 10.5, 1.2, 0]); litSeg([R + 10.5, 1.2, 0], [RX - 0.6, 1.2, 0]);
  g.node({ name: 'sync_extracted', parent: SYNC, mesh: mesh('sync_extracted', lit, M.glow), extras: NOSHADOW });
  const turn = (k) => quat.axis([0, 1, 0], -k * TAU / 4);
  track('sync_orbit_spin', 'sync_orbit', 'rotation', [0, 1, 2, 3, 4].map((k) => [k * 0.4, ...turn(k)]));
  empty('label_sync_ring', SYNC, [-R * 0.7, 2.4, -R * 0.7]);
  empty('label_sync_injector', SYNC, [-R - 7, 2.0, -6.5]);
  empty('label_sync_line', SYNC, [R + 5, 2.0, -3]);
  empty('label_sync_room', SYNC, [RX, 2.4, 0]);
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
