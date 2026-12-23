// The escape of lhcb-trigger's scene spec (scene.yaml, part `world`, form gltf-builder): everything the explainer draws
// but the beam pipe of the collision region (the spec's one solid part). Four pieces, each under its own node:
//
//   det    LHCb as a schematic outline at its real size (metres, the beam along +x): flat slabs where the
//          sub-detectors stand, the magnet's yoke, the muon filters, and one bunch crossing's tracks through it, the
//          example decay's three among them. The outline is a sketch after the side view of the Upgrade I paper
//          (Fig. 1); the LHCb detector explainer (lhcb-mesh) has the real geometry.
//   bunch  the two beams at LHCb's collision point (metres, true spacing): bunch slots 7.5 m apart (25 ns), some
//          empty; a flash where two full bunches meet.
//   vtx    the collision region at its true geometry (millimetres under a node scaled 0.05): the beam line, the
//          collisions of one crossing spread along it, their tracks, the first planes of the vertex locator with
//          the tracks' hits, and the example: a B+ meson that flies 9 mm and decays to J/psi K+, J/psi -> mu+ mu-.
//          Three track widths (thick, mid, fine) for three camera distances; the impact parameters and the
//          momentum across the beam as overlays.
//   flow   the data path, schematic and not to scale (metres): the detector in its cavern, the fibres to the
//          surface, the event builder, the first trigger stage (the core's filter plane), the disk buffer,
//          alignment and calibration, the second stage, and storage; events as small packets (the core's), most
//          ending on each plane.
//
// What is drawn from a source: the example's masses and lifetime (PDG), the decay kinematics worked out from them,
// the bunch spacing, the rates in the labels (facts.md). What is this model's own (facts.md, "the model's own
// choices"): the outline's slabs, the filling pattern of the bunch slots, the B+'s momentum and decay angles and
// every other track, the flow's layout, sizes, speeds and the packets' spacing, the racks.
//
// Light. Scienced's stage has no bloom and no additive blending, so everything that glows is unlit, most of it
// alpha blended. Nothing casts a shadow.
//
//   build(g, ctx) → { clips, anchors, stats }
import { createHash } from 'node:crypto';
import { Geo, v3, quat, linRgb, TAU } from '../lib/scienced/shapes.mjs';

const rad = (d) => (d * Math.PI) / 180;
const smooth = (k) => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); };
const mulberry32 = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const r3 = (v) => Math.round(v * 1000) / 1000;

// ---------------------------------------------------------------- the example decay, worked out
// Masses in MeV/c^2 and the B+ lifetime from the PDG (facts.md, "the example decay"). The B+'s momentum and every
// angle are this model's choice; the daughters' momenta follow from them by energy and momentum conservation.
export const PDG = { mB: 5279.41, mJpsi: 3096.9, mK: 493.677, mMu: 105.6584, ctauB: 0.4908 /* mm: PDG 2026 Summary Table, cτ = 490.8 µm */ };
const p4 = (m, p) => [Math.hypot(m, p[0], p[1], p[2]), p[0], p[1], p[2]];
function boost(q, b) {                                     // q = [E, px, py, pz]; b = velocity of the frame
  const b2 = v3.dot(b, b); if (b2 === 0) return q.slice();
  const gam = 1 / Math.sqrt(1 - b2), bp = v3.dot(b, [q[1], q[2], q[3]]);
  const k = ((gam - 1) * bp) / b2 + gam * q[0];
  return [gam * (q[0] + bp), q[1] + k * b[0], q[2] + k * b[1], q[3] + k * b[2]];
}
const twoBody = (M, m1, m2) => Math.sqrt((M * M - (m1 + m2) ** 2) * (M * M - (m1 - m2) ** 2)) / (2 * M);
const dirOf = (th, ph) => [Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th)];
export function exampleDecay({ pB = 100000, thB = 0.072, phB = rad(38), thJ = 1.95, phJ = rad(250), thMu = 1.25, phMu = rad(20), flight = 9.0 } = {}) {
  // LHCb's frame: z along the beam, y up, x across (the magnet bends in x)
  const B = p4(PDG.mB, v3.mul(dirOf(thB, phB), pB));
  const bB = [B[1] / B[0], B[2] / B[0], B[3] / B[0]];
  const pstar = twoBody(PDG.mB, PDG.mJpsi, PDG.mK);
  const dJ = dirOf(thJ, phJ);
  const Jr = p4(PDG.mJpsi, v3.mul(dJ, pstar)), Kr = p4(PDG.mK, v3.mul(dJ, -pstar));
  const J = boost(Jr, bB), K = boost(Kr, bB);
  const bJ = [J[1] / J[0], J[2] / J[0], J[3] / J[0]];
  const qstar = twoBody(PDG.mJpsi, PDG.mMu, PDG.mMu), dM = dirOf(thMu, phMu);
  const muP = boost(p4(PDG.mMu, v3.mul(dM, qstar)), bJ), muM = boost(p4(PDG.mMu, v3.mul(dM, -qstar)), bJ);
  const dB = v3.norm([B[1], B[2], B[3]]), DV = v3.mul(dB, flight);
  const track = (name, q, charge) => {
    const p = [q[1], q[2], q[3]], d = v3.norm(p);
    const ip = v3.len(v3.cross(DV, d));                     // the distance of the extrapolated track from the PV
    return { name, p, d, charge, P: v3.len(p), pT: Math.hypot(p[0], p[1]), ip };
  };
  const daughters = [track('mu_plus', muP, 1), track('mu_minus', muM, -1), track('k_plus', K, 1)];
  const sum = [muP, muM, K].reduce((a, q) => a.map((v, i) => v + q[i]), [0, 0, 0, 0]);
  const mass = Math.sqrt(sum[0] ** 2 - sum[1] ** 2 - sum[2] ** 2 - sum[3] ** 2);
  const mumu = [muP, muM].reduce((a, q) => a.map((v, i) => v + q[i]), [0, 0, 0, 0]);
  const massMuMu = Math.sqrt(mumu[0] ** 2 - mumu[1] ** 2 - mumu[2] ** 2 - mumu[3] ** 2);
  const betaGamma = pB / PDG.mB;
  return { B: { p: [B[1], B[2], B[3]], d: dB, P: pB, pT: Math.hypot(B[1], B[2]), betaGamma, meanFlight: betaGamma * PDG.ctauB }, DV, flight, daughters, mass, massMuMu };
}
// LHCb (x across, y up, z along the beam) → this model (x along the beam, y up, z across); right-handed both
const toScene = (p) => [p[2], p[1], -p[0]];

export async function build(g, ctx) {
const anchors = [];
const NOSHADOW = { castShadow: false };

// ---------------------------------------------------------------- materials and colours
const pbr = (name, rgb, metallic, roughness, more = {}) => g.material({ name, pbrMetallicRoughness: { baseColorFactor: rgb.length === 4 ? rgb : [...rgb, 1], metallicFactor: metallic, roughnessFactor: roughness }, ...more });
const unlit = (name, rgba, more = {}) => g.material({
  name, pbrMetallicRoughness: { baseColorFactor: rgba.length === 4 ? rgba : [...rgba, 1], metallicFactor: 0, roughnessFactor: 1 },
  extensions: { KHR_materials_unlit: {} }, ...more,
});
const BLEND = { alphaMode: 'BLEND' }, BOTH = { doubleSided: true };
// the trigger core's colours: cool white and pale blue for tracks and packets, its plane's steel blue
const PALE = linRgb(0.80, 0.88, 0.98), BLUE = linRgb(0.36, 0.62, 0.96), STEEL = linRgb(0.42, 0.56, 0.78), DEEP = linRgb(0.16, 0.30, 0.56);
// the example decay: the muons amber, the kaon a rose, the B+ before it decays white-gold
const AMBER = linRgb(0.98, 0.64, 0.14), ROSE = linRgb(0.95, 0.40, 0.50), GOLD = linRgb(1.0, 0.86, 0.52);
const WHITE = linRgb(0.96, 0.97, 1.0), GREEN = linRgb(0.40, 0.86, 0.56);
const M = {
  glow: unlit('glow', [1, 1, 1, 1], { ...BLEND, ...BOTH }),     // vertex colours and alpha: tracks, packets, light
  solid: unlit('light', [1, 1, 1, 1], BOTH),                    // the same, opaque
  slab: pbr('slab', [...linRgb(0.30, 0.36, 0.46), 0.16], 0, 0.6, { ...BLEND, ...BOTH }),
  edge: unlit('slab_edge', [...linRgb(0.40, 0.52, 0.70), 0.75], BLEND),
  iron: pbr('iron', linRgb(0.20, 0.21, 0.23), 0.3, 0.7),
  coil: pbr('coil', linRgb(0.62, 0.48, 0.30), 0.6, 0.45),
  plate: pbr('velo_plate', [...linRgb(0.40, 0.46, 0.56), 0.22], 0.1, 0.5, { ...BLEND, ...BOTH }),
  plane: pbr('plane', [...linRgb(0.10, 0.16, 0.26), 0.30], 0, 0.4, { ...BLEND, ...BOTH }),
  rack: pbr('rack', linRgb(0.10, 0.11, 0.13), 0.4, 0.55),
  rackFace: pbr('rack_face', linRgb(0.17, 0.18, 0.21), 0.5, 0.45),
};
const mesh = (name, geo, material, unlitGeo = true) => g.mesh(name, [{ geo: geo.out({ unlit: unlitGeo }), material }]);
const empty = (name, parent, t) => { anchors.push(name); return g.node({ name, parent, t }); };

// a tube of `sides` faces along the polyline pts, radius r; col: rgba, or a function of 0..1 along it
const tube = (geo, pts, r, col, sides = 6) => {
  const n = pts.length, i0 = geo.count;
  let ref = [0, 1, 0];
  for (let k = 0; k < n; k++) {
    const a = pts[Math.max(0, k - 1)], b = pts[Math.min(n - 1, k + 1)], t = v3.norm(v3.sub(b, a));
    if (Math.abs(v3.dot(t, ref)) > 0.95) ref = [0, 0, 1];
    const u = v3.norm(v3.cross(t, ref)), w = v3.cross(t, u);
    const c = typeof col === 'function' ? col(k / (n - 1)) : col;
    for (let s = 0; s < sides; s++) {
      const ang = (s / sides) * TAU, nrm = v3.add(v3.mul(u, Math.cos(ang)), v3.mul(w, Math.sin(ang)));
      geo.vert(v3.add(pts[k], v3.mul(nrm, r)), nrm, c);
    }
  }
  for (let k = 0; k < n - 1; k++) for (let s = 0; s < sides; s++) {
    const a = i0 + k * sides + s, b = i0 + k * sides + ((s + 1) % sides), c = a + sides, d = b + sides;
    geo.I.push(a, c, b, b, c, d);
  }
  return geo;
};
// a dashed tube along a straight line from a to b: dashes `on` long, `off` apart
const dashed = (geo, a, b, r, col, on, off) => {
  const L = v3.len(v3.sub(b, a)), d = v3.norm(v3.sub(b, a));
  for (let s = 0; s < L; s += on + off) tube(geo, [v3.add(a, v3.mul(d, s)), v3.add(a, v3.mul(d, Math.min(L, s + on)))], r, col, 5);
  return geo;
};
// the twelve edges of a box, as thin square bars
const boxEdges = (geo, c, s, w, col) => {
  const [hx, hy, hz] = [s[0] / 2, s[1] / 2, s[2] / 2];
  for (const y of [-1, 1]) for (const z of [-1, 1]) geo.box([c[0], c[1] + y * hy, c[2] + z * hz], [s[0] + w, w, w], col);
  for (const x of [-1, 1]) for (const z of [-1, 1]) geo.box([c[0] + x * hx, c[1], c[2] + z * hz], [w, s[1], w], col);
  for (const x of [-1, 1]) for (const y of [-1, 1]) geo.box([c[0] + x * hx, c[1] + y * hy, c[2]], [w, w, s[2]], col);
  return geo;
};
// an arrow in the plane through `at` spanned by its direction `dir` and `side`: shaft `w` wide, head `hw` wide, `hl` long
const arrow = (geo, at, dir, side, len, w, hw, hl, col) => {
  const d = v3.norm(dir), s = v3.norm(side), P = (u, v) => v3.add(at, v3.add(v3.mul(d, u), v3.mul(s, v)));
  const L = Math.max(0, len - hl), n = v3.cross(d, s);
  geo.poly([P(0, -w / 2), P(L, -w / 2), P(L, w / 2), P(0, w / 2)], col, n);
  geo.poly([P(L, -hw / 2), P(len, 0), P(L, hw / 2)], col, n);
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
/** A node that runs from a to b in `period` seconds, again and again, starting `offset` seconds into its run. */
const conveyor = (clip, node, a, b, period, offset, end) => {
  const at = (u) => v3.lerp(a, b, u), keys = [];
  let t = 0, u = (offset % period) / period;
  keys.push([0, ...at(u)]);
  while (t < end - 1e-9) {
    const left = (1 - u) * period;
    if (t + left >= end - 1e-9) { keys.push([end, ...at(u + (end - t) / period)]); break; }
    t += left; keys.push([t - 0.002, ...at(1)], [t, ...at(0)]); u = 0;
  }
  track(clip, node, 'translation', keys);
};
/** Its scale: whole, shrinking over the last `fade` seconds of each run, gone at its end (a packet ending on a plane). */
const fadeOut = (clip, node, period, offset, end, fade, full = 1) => {
  const keys = [];
  const runStart = (k) => k * period - (offset % period);
  for (let k = 0; runStart(k) < end; k++) {
    const s = runStart(k), e = s + period;
    for (const [t, v] of [[s, full], [e - fade, full], [e - 0.004, 0.15 * full]]) if (t >= 0 && t <= end) keys.push([t, v, v, v]);
  }
  keys.sort((p, q) => p[0] - q[0]);
  if (!keys.length || keys[0][0] > 0) keys.unshift([0, full, full, full]);
  if (keys[keys.length - 1][0] < end) keys.push([end, ...keys[keys.length - 1].slice(1)]);
  track(clip, node, 'scale', keys);
};
/** Shown (at `full`) in the given intervals, gone otherwise; `end` is the clip's length. */
const onOff = (clip, node, intervals, end, full = 1) => {
  const f = typeof full === 'number' ? [full, full, full] : full;
  const keys = [[0, 0, 0, 0]];
  for (const [a, b] of intervals) { keys.push([a, ...f]); if (b < end) keys.push([b, 0, 0, 0]); }
  keys.push([end, ...(intervals.length && intervals[intervals.length - 1][1] >= end ? f : [0, 0, 0])]);
  track(clip, node, 'scale', keys, true);
};

// ---------------------------------------------------------------- the example and the crossing's other tracks
const EX = exampleDecay();
const rnd = mulberry32(2305);
// The other collisions of the crossing: their places along the beam (mm from the example's collision) and their
// tracks (LHCb frame: direction, momentum in MeV/c, charge). Chosen here, not from data.
const N_PV = 6;
const PVS = [[-38.5, 0.012, -0.018], [-21.0, -0.02, 0.006], [0, 0, 0], [14.2, 0.008, 0.022], [33.0, -0.015, -0.01], [56.5, 0.02, 0.012]].slice(0, N_PV);
const PV_B = 2;                                            // the example's collision
const prompt = [];
PVS.forEach((pv, i) => {
  const n = [17, 12, 22, 15, 19, 11][i];
  for (let k = 0; k < n; k++) {
    const back = rnd() < 0.14;                            // a few go backwards: the vertex locator sees those too
    const th = 0.03 + 0.31 * rnd() ** 1.4, ph = TAU * rnd(), P = 2000 + 38000 * rnd() ** 2.2;
    const d = dirOf(back ? Math.PI - th : th, ph);
    prompt.push({ pv: i, d, P, pT: P * Math.sin(th), charge: rnd() < 0.5 ? -1 : 1, back });
  }
});

// ================================================================ det: LHCb as a schematic outline
// Positions along the beam (x, m from the collision point) and sizes (height y, width z): a sketch after the side
// view in the Upgrade I paper, Fig. 1. Not the detector's dimensions; the lhcb-mesh explainer has those.
const SLABS = [
  // name,       x0,    x1,   height, width
  ['velo',      -0.30,  0.75,  0.30,  0.30],
  ['rich1',      1.00,  2.20,  1.40,  1.60],
  ['ut',         2.30,  2.60,  1.40,  1.80],
  ['scifi1',     7.85,  7.95,  5.00,  6.20],
  ['scifi2',     8.55,  8.65,  5.00,  6.20],
  ['scifi3',     9.25,  9.35,  5.00,  6.20],
  ['rich2',      9.60, 11.60,  7.20,  7.20],
  ['ecal',      12.30, 13.10,  6.30,  7.80],
  ['hcal',      13.20, 14.90,  6.80,  8.40],
  ['m2',        15.10, 15.30,  8.00, 10.00],
  ['m3',        16.30, 16.50,  8.60, 10.80],
  ['m4',        17.50, 17.70,  9.20, 11.60],
  ['m5',        18.70, 18.90,  9.80, 12.40],
];
const MAG = { x0: 3.00, x1: 7.60, h: 8.4, w: 11.0, ah: 3.6, aw: 4.6 };    // the magnet's yoke and its aperture
const FILTERS = [[14.95, 15.08], [15.35, 16.25], [16.55, 17.45], [17.75, 18.65]];   // iron between the muon stations
const XC = (s) => (s[1] + s[2]) / 2;
const det = g.node({ name: 'det' });
const outline = g.node({ name: 'det_outline', parent: det });
{
  const slabs = new Geo(), edges = new Geo(), iron = new Geo(), coil = new Geo();
  for (const s of SLABS) {
    const c = [XC(s), 0, 0], sz = [s[2] - s[1], s[3], s[4]];
    slabs.box(c, sz);
    boxEdges(edges, c, sz, 0.035, [1, 1, 1, 1]);
  }
  // the magnet: a window frame of iron round the aperture, two coils inside it
  const mx = (MAG.x0 + MAG.x1) / 2, ml = MAG.x1 - MAG.x0;
  iron.box([mx, (MAG.h + MAG.ah) / 4, 0], [ml, (MAG.h - MAG.ah) / 2, MAG.w]).box([mx, -(MAG.h + MAG.ah) / 4, 0], [ml, (MAG.h - MAG.ah) / 2, MAG.w]);
  iron.box([mx, 0, (MAG.w + MAG.aw) / 4], [ml, MAG.ah, (MAG.w - MAG.aw) / 2]).box([mx, 0, -(MAG.w + MAG.aw) / 4], [ml, MAG.ah, (MAG.w - MAG.aw) / 2]);
  for (const sy of [-1, 1]) coil.box([mx, sy * (MAG.ah / 2 - 0.25), 0], [ml + 0.5, 0.5, MAG.aw - 0.1]);
  for (const [a, b] of FILTERS) iron.box([(a + b) / 2, 0, 0], [b - a, 8.0, 10.0]);
  g.node({ name: 'det_slabs', parent: outline, mesh: mesh('det_slabs', slabs, M.slab, false), extras: NOSHADOW });
  g.node({ name: 'det_edges', parent: outline, mesh: mesh('det_edges', edges, M.edge), extras: NOSHADOW });
  g.node({ name: 'det_iron', parent: outline, mesh: mesh('det_iron', iron, M.iron, false), extras: NOSHADOW });
  g.node({ name: 'det_coil', parent: outline, mesh: mesh('det_coil', coil, M.coil, false), extras: NOSHADOW });
  const beam = new Geo(); tube(beam, [[-3, 0, 0], [21, 0, 0]], 0.012, [...STEEL, 0.6], 6);
  g.node({ name: 'det_beam', parent: outline, mesh: mesh('det_beam', beam, M.glow), extras: NOSHADOW });
}
// the crossing's tracks through it: straight to the magnet, bent across (z) in it, straight again
const KICK = 1260;                                         // MeV/c across the beam: the magnet's bending power, this model's round value
const pathThrough = (d, P, charge, xEnd, from = [0, 0, 0]) => {
  const tx0 = d[0] / d[2], ty = d[1] / d[2], dtx = (charge * KICK) / (P * d[2]);
  const pts = []; let x = 0, zLhcb = 0;
  for (let s = 0; s <= xEnd + 1e-9; s += 0.25) {
    const k = smooth((s - MAG.x0) / (MAG.x1 - MAG.x0));
    const tx = tx0 + dtx * k;
    if (s > 0) zLhcb += tx * 0.25;
    x = s;
    const p = toScene([zLhcb, ty * s, s]);
    pts.push(v3.add(from, p));
    if (Math.abs(ty * s) > 4.5 || Math.abs(zLhcb) > 6) break;     // out of the drawn detector
  }
  return pts;
};
{
  const ev = g.node({ name: 'det_event', parent: det });
  const others = new Geo();
  for (const t of prompt) {
    if (t.back) continue;
    const reach = t.P < 3500 ? 6.5 : rnd() < 0.85 ? 12.6 : 14.4;   // swept out by the magnet, or stopped in the calorimeters
    tube(others, pathThrough(t.d, t.P, t.charge, reach), 0.014, (u) => [...PALE, 0.42 * (1 - 0.6 * u)], 5);
  }
  g.node({ name: 'det_others', parent: ev, mesh: mesh('det_others', others, M.glow), extras: NOSHADOW });
  const ours = new Geo();
  for (const dgt of EX.daughters) {
    const col = dgt.name === 'k_plus' ? ROSE : AMBER;
    const reach = dgt.name === 'k_plus' ? 14.0 : 18.9;      // the kaon ends in the hadron calorimeter, the muons pass the iron
    tube(ours, pathThrough(dgt.d, dgt.P / 1, dgt.charge, reach), 0.03, [...col, 1], 6);
  }
  g.node({ name: 'det_ours', parent: ev, mesh: mesh('det_ours', ours, M.solid), extras: NOSHADOW });
  const flash = new Geo().glow([0, 0, 0], 0.35, WHITE, { shells: 5, core: 0.85 });
  g.node({ name: 'det_flash', parent: ev, mesh: mesh('det_flash', flash, M.glow), extras: NOSHADOW });
}
empty('label_det_velo', det, [0.2, 0.2, 0]);
empty('label_det_magnet', det, [(MAG.x0 + MAG.x1) / 2, MAG.h / 2, 0]);
empty('label_det_rich1', det, [1.6, 0.7, 0]);
empty('label_det_scifi', det, [8.6, 2.5, 0]);
empty('label_det_calo', det, [13.6, 3.4, 0]);
empty('label_det_muon', det, [17.0, 4.5, 0]);
empty('label_det_muons', det, pathThrough(EX.daughters[0].d, EX.daughters[0].P, 1, 17.0).at(-1));
empty('label_det_kaon', det, pathThrough(EX.daughters[2].d, EX.daughters[2].P, 1, 13.6).at(-1));
empty('label_det_ip', det, [0, 0, 0]);

// ================================================================ bunch: the beams at the collision point
// Slots 7.5 m apart (25 ns at the speed of light). The filling pattern is this model's: of 16 slots in a cycle, the
// crossings at the collision point find two full bunches in 12. The bunches are drawn thicker than they are.
const D_SLOT = 7.5, K_CYC = 16, W_VIS = 6, T_SLOT = 0.75, END_X = K_CYC * T_SLOT;
const FILL1 = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0];
const FILL2 = [1, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1];
const mod = (a, n) => ((a % n) + n) % n;
// at crossing n, beam 1's slot -n and beam 2's slot n are at the point
const COLLIDING = Array.from({ length: K_CYC }, (_, n) => FILL1[mod(-n, K_CYC)] && FILL2[mod(n, K_CYC)]);
{
  const bn = g.node({ name: 'bunch', t: [0, 0, 120] });
  const blob = new Geo().glow([0, 0, 0], 1, PALE, { shells: 5, seg: 14, rings: 7, core: 0.95, edge: 0.06, white: 0.6 });
  blob.transform((p) => [p[0] * 0.45, p[1] * 0.11, p[2] * 0.11]);
  const blobMesh = mesh('bunch', blob, M.glow);
  // an empty slot: a faint ring where a bunch could be
  const slot = new Geo(); { const n = 24, i0 = slot.count, r0 = 0.15, r1 = 0.19; for (let s = 0; s <= n; s++) { const a = (s / n) * TAU; slot.vert([0, r0 * Math.cos(a), r0 * Math.sin(a)], [1, 0, 0], [...STEEL, 0.5]); slot.vert([0, r1 * Math.cos(a), r1 * Math.sin(a)], [1, 0, 0], [...STEEL, 0.5]); } for (let s = 0; s < n; s++) { const a = i0 + s * 2; slot.I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } }
  const slotMesh = mesh('empty_slot', slot, M.glow);
  const Y1 = 0.35, Y2 = -0.35;                            // the two beams drawn a little apart, to tell them from each other
  for (const [beam, fill, dir, y] of [[1, FILL1, 1, Y1], [2, FILL2, -1, Y2]]) {
    const full = [], none = [];
    for (let i = -(W_VIS + K_CYC); i <= W_VIS; i++) {
      const slotIdx = dir > 0 ? i : -i, x = i * D_SLOT * dir;
      (fill[mod(slotIdx, K_CYC)] ? full : none).push(x, 0, 0);
    }
    const train = g.node({ name: `beam${beam}`, parent: bn, t: [0, y, 0] });
    g.node({ name: `beam${beam}_full`, parent: train, mesh: blobMesh, extras: NOSHADOW, instances: { translation: Float32Array.from(full) } });
    g.node({ name: `beam${beam}_empty`, parent: train, mesh: slotMesh, extras: NOSHADOW, instances: { translation: Float32Array.from(none) } });
    track('crossings', `beam${beam}`, 'translation', [[0, 0, y, 0], [END_X, dir * K_CYC * D_SLOT, y, 0]]);
    const line = new Geo(); tube(line, [[-60, 0, 0], [60, 0, 0]], 0.02, (u) => [...STEEL, 0.5 * Math.sin(Math.PI * u) ** 0.5], 6);
    g.node({ name: `beam${beam}_line`, parent: bn, t: [0, y, 0], mesh: mesh(`beam${beam}_line`, line, M.glow), extras: NOSHADOW });
  }
  // the beams are brought together at the point: two short bends, drawn
  const joins = new Geo();
  for (const s of [-1, 1]) tube(joins, Array.from({ length: 9 }, (_, k) => { const u = k / 8; return [s * u * 6, Y1 * smooth(u) , 0]; }), 0.02, [...STEEL, 0.5], 6);
  // the flash of a crossing's collisions, and its spray forward into LHCb
  const flash = new Geo().glow([0, 0, 0], 0.9, WHITE, { shells: 6, core: 0.95, white: 0.8 });
  g.node({ name: 'ip_flash', parent: bn, s: 0, mesh: mesh('ip_flash', flash, M.glow), extras: NOSHADOW });
  const spray = new Geo(), rs = mulberry32(40);
  for (let k = 0; k < 40; k++) { const th = 0.04 + 0.3 * rs(), ph = TAU * rs(), d = toScene(dirOf(th, ph)); tube(spray, [[0, 0, 0], v3.mul(d, 3 + 4 * rs())], 0.012, (u) => [...PALE, 0.8 * (1 - u)], 4); }
  g.node({ name: 'ip_spray', parent: bn, s: 0, mesh: mesh('ip_spray', spray, M.glow), extras: NOSHADOW });
  const hits = [];
  for (let n = 0; n < K_CYC; n++) {
    if (!COLLIDING[n]) continue;
    const t = n * T_SLOT;
    hits.push(t);
  }
  const pulse = (node, up, hold, down) => {
    const keys = [[0, 0, 0, 0]];
    for (const t of hits) { keys.push([Math.max(0.001, t - 0.01), 0, 0, 0], [t + up, 1, 1, 1], [t + up + hold, 1, 1, 1], [t + up + hold + down, 0, 0, 0]); }
    keys.push([END_X, 0, 0, 0]);
    track('crossings', node, 'scale', keys);
  };
  pulse('ip_flash', 0.04, 0.05, 0.3);
  pulse('ip_spray', 0.06, 0.12, 0.3);
  empty('label_bunch_full', 'beam1', [-3 * D_SLOT, 0.2, 0]);
  empty('label_bunch_empty', bn, [-8.5, Y1 + 0.2, 0]);
  empty('label_bunch_ip', bn, [0, 0.9, 0]);
  empty('label_bunch_b1', bn, [-30, Y1, 0]);
  empty('label_bunch_b2', bn, [30, Y2, 0]);
  empty('label_bunch_gap', bn, [D_SLOT / 2, Y1 + 0.5, 0]);
}

// ================================================================ vtx: the collision region, true geometry
// 1 unit = 1 mm (a node scaled 0.05). x along the beam, the example's collision at the origin.
const S_VTX = 0.05;
const VELO_Z = Array.from({ length: 13 }, (_, k) => -62.5 + 25 * k);    // the first planes drawn, 25 mm apart (UP1 §3.2.3); where they stand is this model's
const VELO_IN = 5.1, VELO_OUT = 34;                                     // the sensors' inner edge from the beam (mm), and how far out they are drawn
const X_END = 260;                                                     // the drawn region ends here (mm)
{
  const vtx = g.node({ name: 'vtx', t: [0, 0, 240], s: S_VTX });
  // the beam line and the planes of the vertex locator: two halves each, a square gap round the beam
  const beam = new Geo(); tube(beam, [[-140, 0, 0], [X_END + 20, 0, 0]], 0.08, (u) => [...STEEL, 0.55], 6);
  g.node({ name: 'vtx_beam', parent: vtx, mesh: mesh('vtx_beam', beam, M.glow), extras: NOSHADOW });
  const plates = new Geo();
  for (const x of VELO_Z) {
    // a square plate round the beam with a square gap of half-width VELO_IN: a sketch of the sensors round the beam,
    // not their tiling (the real modules are two L-shaped halves that close round it)
    const m = (VELO_IN + VELO_OUT) / 2, w = VELO_OUT - VELO_IN;
    plates.box([x, m, 0], [0.4, w, 2 * VELO_OUT]).box([x, -m, 0], [0.4, w, 2 * VELO_OUT]);
    plates.box([x, 0, m], [0.4, 2 * VELO_IN, w]).box([x, 0, -m], [0.4, 2 * VELO_IN, w]);
  }
  g.node({ name: 'vtx_plates', parent: vtx, mesh: mesh('vtx_plates', plates, M.plate, false), extras: NOSHADOW });
  // every track of the crossing, from its collision; the example's from its decay point
  const PV = PVS.map((p) => p), DVs = toScene(EX.DV);
  const lineTo = (from, d, xEnd) => { const ds = toScene(d), k = (xEnd - from[0]) / ds[0]; return v3.add(from, v3.mul(ds, k)); };
  const otherSegs = prompt.map((t) => ({ a: PV[t.pv], b: lineTo(PV[t.pv], t.d, t.back ? -140 : X_END), t }));
  const ourSegs = EX.daughters.map((dg) => ({ a: DVs, b: lineTo(DVs, dg.d, X_END), dg }));
  const colOf = (dg) => (dg.name === 'k_plus' ? ROSE : AMBER);
  for (const [name, r, rOurs, near] of [['thick', 0.16, 0.26, null], ['mid', 0.028, 0.045, 60], ['fine', 0.0035, 0.006, 3]]) {
    const others = new Geo(), ours = new Geo();
    for (const s of otherSegs) {
      if (near != null && s.t.pv !== PV_B && name === 'fine') continue;
      let b = s.b;
      if (near != null) { const L = Math.min(v3.len(v3.sub(s.b, s.a)), near * 4); b = v3.add(s.a, v3.mul(v3.norm(v3.sub(s.b, s.a)), L)); }
      tube(others, [s.a, b], r, (u) => [...PALE, (name === 'fine' ? 0.75 : 0.5) * (1 - 0.5 * u)], 6);
    }
    for (const s of ourSegs) {
      let b = s.b;
      if (near != null) b = v3.add(s.a, v3.mul(v3.norm(v3.sub(s.b, s.a)), near * 4));
      tube(ours, [s.a, b], rOurs, [...colOf(s.dg), 1], 6);
    }
    // the B+'s flight: dashed, from its collision to its decay
    dashed(ours, [0, 0, 0], DVs, rOurs * 0.8, [...GOLD, 1], Math.max(0.1, EX.flight / 14), Math.max(0.06, EX.flight / 28));
    const grp = g.node({ name: `vtx_${name}`, parent: vtx });
    g.node({ name: `vtx_${name}_others`, parent: grp, mesh: mesh(`vtx_${name}_others`, others, M.glow), extras: NOSHADOW });
    g.node({ name: `vtx_${name}_ours`, parent: grp, mesh: mesh(`vtx_${name}_ours`, ours, M.solid), extras: NOSHADOW });
    // the collisions: a small bright point each
    const pvs = new Geo(); for (const p of PV) pvs.sphere(p, r * 3.2, 10, 6, [...WHITE, 1]);
    g.node({ name: `vtx_${name}_pvs`, parent: grp, mesh: mesh(`vtx_${name}_pvs`, pvs, M.solid), extras: NOSHADOW });
  }
  // the hits: where each track crosses a plane's sensors (a small square on the plane)
  const hits = new Geo(), H = 0.55;
  const hitOn = (a, b, col) => {
    for (const x of VELO_Z) {
      if ((x - a[0]) * (x - b[0]) > 0) continue;
      const k = (x - a[0]) / (b[0] - a[0]), p = v3.lerp(a, b, k), rr = Math.max(Math.abs(p[1]), Math.abs(p[2]));
      if (rr < VELO_IN || rr > VELO_OUT) continue;
      hits.box([x + 0.3, p[1], p[2]], [0.15, H, H], col);
    }
  };
  for (const s of otherSegs) hitOn(s.a, s.b, [...BLUE, 1]);
  for (const s of ourSegs) hitOn(s.a, s.b, [...colOf(s.dg), 1]);
  g.node({ name: 'vtx_hits', parent: vtx, mesh: mesh('vtx_hits', hits, M.solid), extras: NOSHADOW });

  // ---- the decay as it happens: the B+ leaves its collision, flies, and its three daughters set off
  const anim = g.node({ name: 'vtx_decay', parent: vtx });
  const bBall = new Geo().glow([0, 0, 0], 0.35, GOLD, { shells: 4, core: 1, white: 0.4 });
  g.node({ name: 'vtx_b', parent: anim, mesh: mesh('vtx_b', bBall, M.glow), extras: NOSHADOW });
  const END_D = 7.0, T_GO = 0.8, T_DEC = 2.6, T_OUT = 4.2;
  track('b_decay', 'vtx_b', 'translation', [[0, 0, 0, 0], [T_GO, 0, 0, 0], [T_DEC, ...DVs], [END_D, ...DVs]]);
  track('b_decay', 'vtx_b', 'scale', [[0, 1, 1, 1], [T_DEC - 0.01, 1, 1, 1], [T_DEC + 0.25, 0, 0, 0], [END_D, 0, 0, 0]]);
  // the flight line grows behind it: a dashed line scaled along its length
  const fl = new Geo(), L = v3.len(DVs);
  dashed(fl, [0, 0, 0], [L, 0, 0], 0.036, [...GOLD, 1], L / 14, L / 28);
  const qB = quat.fromX(v3.norm(DVs));
  g.node({ name: 'vtx_flight', parent: anim, r: qB, s: [0.001, 1, 1], mesh: mesh('vtx_flight', fl, M.solid), extras: NOSHADOW });
  track('b_decay', 'vtx_flight', 'scale', [[0, 0.001, 1, 1], [T_GO, 0.001, 1, 1], [T_DEC, 1, 1, 1], [END_D, 1, 1, 1]]);
  EX.daughters.forEach((dg, i) => {
    const len = 240, geo = new Geo(); tube(geo, [[0, 0, 0], [len, 0, 0]], 0.045, [...colOf(dg), 1], 6);
    const q = quat.fromX(v3.norm(toScene(dg.d)));
    const name = `vtx_d_${dg.name}`;
    g.node({ name, parent: anim, t: DVs, r: q, s: [0.001, 1, 1], mesh: mesh(name, geo, M.solid), extras: NOSHADOW });
    track('b_decay', name, 'scale', [[0, 0.001, 1, 1], [T_DEC, 0.001, 1, 1], [T_OUT, 1, 1, 1], [END_D, 1, 1, 1]]);
  });
  const burst = new Geo().glow([0, 0, 0], 0.6, WHITE, { shells: 4, core: 0.9, white: 0.8 });
  g.node({ name: 'vtx_burst', parent: anim, t: DVs, s: 0, mesh: mesh('vtx_burst', burst, M.glow), extras: NOSHADOW });
  track('b_decay', 'vtx_burst', 'scale', [[0, 0, 0, 0], [T_DEC - 0.02, 0, 0, 0], [T_DEC + 0.08, 1, 1, 1], [T_DEC + 0.6, 0, 0, 0], [END_D, 0, 0, 0]]);
  // the static picture of the decay for the steps that do not play it: the mid tracks do that (vtx_mid)

  // ---- the impact parameters: each daughter traced back past the collision, and its distance from it
  const ip = g.node({ name: 'vtx_ip', parent: vtx });
  { const back = new Geo(), bars = new Geo();
    for (const dg of EX.daughters) {
      const d = v3.norm(toScene(dg.d)), k = -v3.dot(DVs, d);              // the closest point to the origin on the line
      const close = v3.add(DVs, v3.mul(d, k));
      dashed(back, DVs, v3.add(close, v3.mul(d, -0.6)), 0.0025, [...colOf(dg), 0.85], 0.12, 0.08);
      tube(bars, [[0, 0, 0], close], 0.004, [...WHITE, 1], 6);
      empty(`label_ip_${dg.name}`, ip, v3.lerp([0, 0, 0], close, 0.5));
    }
    g.node({ name: 'vtx_ip_back', parent: ip, mesh: mesh('vtx_ip_back', back, M.glow), extras: NOSHADOW });
    g.node({ name: 'vtx_ip_bars', parent: ip, mesh: mesh('vtx_ip_bars', bars, M.solid), extras: NOSHADOW });
  }
  // ---- the momentum across the beam: an arrow for each track in the plane across the beam at its start,
  // 1 GeV/c = 2 mm; the example's at its decay point, a few others' at their collision
  const ptG = g.node({ name: 'vtx_pt', parent: vtx });
  { const arrows = new Geo(), MM_PER_GEV = 2.0;
    const across = (from, d, P, col) => {
      const s = toScene(d), tr = v3.norm([0, s[1], s[2]]), pt = (P * Math.hypot(d[0], d[1])) / 1000;
      arrow(arrows, v3.add(from, [0.05, 0, 0]), tr, [1, 0, 0], pt * MM_PER_GEV, 0.07, 0.22, 0.28, col);
      arrow(arrows, v3.add(from, [-0.05, 0, 0]), tr, [-1, 0, 0], pt * MM_PER_GEV, 0.07, 0.22, 0.28, col);   // both faces
    };
    for (const dg of EX.daughters) across(DVs, dg.d, dg.P, [...colOf(dg), 1]);
    for (const t of prompt.filter((p) => p.pv === PV_B && !p.back).slice(0, 12)) across([0, 0, 0], t.d, t.P, [...PALE, 0.9]);
    g.node({ name: 'vtx_pt_arrows', parent: ptG, mesh: mesh('vtx_pt_arrows', arrows, M.glow), extras: NOSHADOW });
    // a ring of 1 GeV/c round each start, for scale
    const rings = new Geo();
    for (const c of [DVs, [0, 0, 0]]) { const n = 48, i0 = rings.count; for (let s = 0; s <= n; s++) { const a = (s / n) * TAU; for (const rr of [MM_PER_GEV - 0.03, MM_PER_GEV + 0.03]) rings.vert(v3.add(c, [0, rr * Math.cos(a), rr * Math.sin(a)]), [1, 0, 0], [...STEEL, 0.9]); } for (let s = 0; s < n; s++) { const a = i0 + s * 2; rings.I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } }
    g.node({ name: 'vtx_pt_rings', parent: ptG, mesh: mesh('vtx_pt_rings', rings, M.glow), extras: NOSHADOW });
    empty('label_pt_ring', ptG, v3.add(DVs, [0, MM_PER_GEV, 0]));
    EX.daughters.forEach((dg) => { const s = toScene(dg.d), tr = v3.norm([0, s[1], s[2]]); empty(`label_pt_${dg.name}`, ptG, v3.add(DVs, v3.mul(tr, (dg.pT / 1000) * MM_PER_GEV))); });
    empty('label_pt_prompt', ptG, [0, -0.8, 0]);
  }
  // ---- what the second stage finds: the three tracks fitted to one point, the candidate
  const cand = g.node({ name: 'vtx_candidate', parent: vtx });
  { const ring = new Geo(); const n = 40, i0 = ring.count; for (let s = 0; s <= n; s++) { const a = (s / n) * TAU; for (const rr of [0.42, 0.5]) ring.vert(v3.add(DVs, [0, rr * Math.cos(a), rr * Math.sin(a)]), [1, 0, 0], [...GREEN, 1]); } for (let s = 0; s < n; s++) { const a = i0 + s * 2; ring.I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    g.node({ name: 'vtx_cand_ring', parent: cand, mesh: mesh('vtx_cand_ring', ring, M.glow), extras: NOSHADOW }); }
  empty('label_vtx_pv', vtx, [0, 0, 0]);
  empty('label_vtx_dv', vtx, DVs);
  empty('label_vtx_pvs', vtx, PV[0]);
  empty('label_vtx_plate', vtx, [VELO_Z[8], VELO_OUT, 0]);
  empty('label_vtx_beam', vtx, [-120, 0, 0]);
  empty('label_vtx_hit', vtx, [VELO_Z[6], 12, 0]);
  EX.daughters.forEach((dg) => empty(`label_vtx_${dg.name}`, vtx, lineTo(DVs, dg.d, 40)));
  empty('label_vtx_b', 'vtx_b', [0, 0.5, 0]);
}

// ================================================================ flow: the data path, schematic
// Metres in flow's frame, not to scale. y up; the stream runs along +x at height Y_S.
const Y_S = 6.0;
const F = { eb: [-0.6, 0.4], s0: 0.55, p1: 3.55, b0: 6.55, b1: 8.55, p2: 11.55, sx: 14.55 };
const T_RUN = 3.0, END_F = 6.0, V_F = (F.p1 - F.s0) / T_RUN;   // a packet's run to the plane; every run is this speed
{
  const flow = g.node({ name: 'flow', t: [0, 0, 380] });
  // ---- the detector in its cavern: the outline's meshes again, small
  const fdet = g.node({ name: 'flow_det', parent: flow, t: [-8.2, 1.2, 0], s: 0.16 });
  for (const n of ['det_slabs', 'det_edges', 'det_iron', 'det_coil']) g.node({ name: `flow_${n}`, parent: fdet, mesh: g.json.nodes[g.id(n)].mesh, extras: NOSHADOW });
  // ---- the fibres up to the surface: a bundle from the detector's top to the event builder
  const FIB = [[-6.6, 2.0, 0], [-6.6, Y_S - 0.3, 0], [-5.9, Y_S, 0], [F.eb[0], Y_S, 0]];
  const fib = new Geo();
  for (let k = 0; k < 5; k++) { const o = (k - 2) * 0.05; tube(fib, FIB.map((p) => [p[0] + (p[1] < Y_S - 0.2 ? o : 0), p[1] + (p[1] >= Y_S - 0.2 ? o : 0), p[2] + o * 0.6]), 0.018, [...STEEL, 0.8], 5); }
  g.node({ name: 'fibres', parent: flow, mesh: mesh('fibres', fib, M.glow), extras: NOSHADOW });
  // light pulses along them: the whole detector's data, every crossing
  const pulse = new Geo().glow([0, 0, 0], 0.12, BLUE, { shells: 3, core: 1, white: 0.6 }), pulseMesh = mesh('pulse', pulse, M.glow);
  const segL = FIB.slice(1).map((p, i) => v3.len(v3.sub(p, FIB[i]))), totL = segL.reduce((a, b) => a + b, 0);
  const along = (u) => { let s = u * totL; for (let i = 0; i < segL.length; i++) { if (s <= segL[i] || i === segL.length - 1) return v3.lerp(FIB[i], FIB[i + 1], Math.min(1, s / segL[i])); s -= segL[i]; } return FIB.at(-1); };
  const NPUL = 14, T_FIB = 3.0;
  for (let k = 0; k < NPUL; k++) {
    const name = `pulse_${k}`;
    g.node({ name, parent: 'fibres', mesh: pulseMesh, extras: NOSHADOW });
    const keys = [], off = (k / NPUL) * T_FIB;
    for (let t = 0; t <= END_F + 1e-9; t += 0.25) keys.push([t, ...along(((t + off) % T_FIB) / T_FIB)]);
    // the wrap: snap back at the end of each run
    const fixed = [];
    for (let i = 0; i < keys.length; i++) {
      if (i > 0 && (keys[i][0] + off) % T_FIB < (keys[i - 1][0] + off) % T_FIB) { const tw = keys[i][0] - ((keys[i][0] + off) % T_FIB); fixed.push([tw - 0.002, ...along(1)], [tw, ...along(0)]); }
      fixed.push(keys[i]);
    }
    track('readout', name, 'translation', fixed);
  }
  // ---- racks: the event builder (its servers hold the first stage's graphics cards), the disk buffer, the second
  // stage's farm. Cabinets with a front face of units; their number and size are this model's.
  const rack = (geo, face, x, z, h, units, unitCol) => {
    geo.box([x, h / 2, z], [0.8, h, 1.1]);
    const uh = (h - 0.2) / units;
    for (let k = 0; k < units; k++) face.box([x + 0.41, 0.1 + uh * (k + 0.5), z], [0.02, uh * 0.78, 0.96], unitCol(k));
  };
  const ebG = new Geo(), ebF = new Geo();
  for (const z of [-1.3, 0, 1.3]) rack(ebG, ebF, F.eb[0], z, 2.2, 14, (k) => [...(k % 2 ? linRgb(0.20, 0.22, 0.26) : linRgb(0.22, 0.30, 0.20)), 1]);
  const eb = g.node({ name: 'eb', parent: flow, t: [0, Y_S - 1.1, 0] });
  g.node({ name: 'eb_racks', parent: eb, mesh: mesh('eb_racks', ebG, M.rack, false), extras: NOSHADOW });
  g.node({ name: 'eb_faces', parent: eb, mesh: mesh('eb_faces', ebF, M.rackFace, false), extras: NOSHADOW });
  // their front lights: the graphics cards at work, green
  const leds = new Geo(); for (const z of [-1.3, 0, 1.3]) for (let k = 0; k < 14; k++) leds.box([F.eb[0] + 0.43, 0.1 + (2.0 / 14) * (k + 0.5), z + 0.38], [0.02, 0.03, 0.06], [...GREEN, 1]);
  g.node({ name: 'eb_leds', parent: eb, mesh: mesh('eb_leds', leds, M.solid), extras: NOSHADOW });
  // ---- the planes: the core's filter plane, a dark pane with a steel rim
  const planeGeo = (w, h) => { const p = new Geo(); p.box([0, 0, 0], [0.02, h, w]); return p; };
  const rimGeo = (w, h) => boxEdges(new Geo(), [0, 0, 0], [0.02, h, w], 0.05, [...STEEL, 1]);
  const mkPlane = (name, x) => {
    const n = g.node({ name, parent: flow, t: [x, Y_S, 0] });
    g.node({ name: `${name}_pane`, parent: n, mesh: mesh(`${name}_pane`, planeGeo(3.2, 3.2), M.plane, false), extras: NOSHADOW });
    g.node({ name: `${name}_rim`, parent: n, mesh: mesh(`${name}_rim`, rimGeo(3.2, 3.2), M.glow), extras: NOSHADOW });
    // the dust of the events that end here: specks that drift down the pane
    const dust = new Geo(), rd = mulberry32(x * 100 | 0);
    for (let k = 0; k < 260; k++) { const y = -1.5 * rd() ** 0.6, z = (rd() - 0.5) * 0.9 * (1 + 1.2 * -y), s = 0.018 + 0.02 * rd(); dust.box([-0.04 - 0.08 * rd(), y + 0.05, z], [s, s, s], [...BLUE, 0.85 * (1 + y / 1.6)]); }
    g.node({ name: `${name}_dust`, parent: n, mesh: mesh(`${name}_dust`, dust, M.glow), extras: NOSHADOW });
    return n;
  };
  mkPlane('hlt1', F.p1); mkPlane('hlt2', F.p2);
  // ---- the disk buffer: a row of cabinets of disks
  const bufG = new Geo(), bufF = new Geo();
  for (const z of [-1.0, 0, 1.0]) { bufG.box([(F.b0 + F.b1) / 2, 1.1, z], [F.b1 - F.b0 - 0.1, 2.2, 0.9]); for (let r = 0; r < 12; r++) for (let c = 0; c < 10; c++) bufF.box([F.b0 + 0.15 + c * 0.17, 0.2 + r * 0.16, z + 0.46], [0.13, 0.12, 0.02], [...linRgb(0.24, 0.26, 0.30), 1]); }
  const buffer = g.node({ name: 'buffer', parent: flow, t: [0, Y_S - 1.1, 0] });
  g.node({ name: 'buffer_body', parent: buffer, mesh: mesh('buffer_body', bufG, M.rack, false), extras: NOSHADOW });
  g.node({ name: 'buffer_disks', parent: buffer, mesh: mesh('buffer_disks', bufF, M.rackFace, false), extras: NOSHADOW });
  // its fill: a column of light that stands for the events waiting (its height is not a measure)
  const fill = new Geo(); fill.box([(F.b0 + F.b1) / 2, 0.75, 0.47 + 1.0], [F.b1 - F.b0 - 0.3, 1.3, 0.02], [...BLUE, 0.35]);
  g.node({ name: 'buffer_fill', parent: buffer, mesh: mesh('buffer_fill', fill, M.glow), extras: NOSHADOW });
  // ---- the second stage's farm: CPU servers in racks behind its plane
  const farmG = new Geo(), farmF = new Geo();
  for (let i = 0; i < 4; i++) for (const z of [-2.2, 2.2]) rack(farmG, farmF, F.p2 + 0.8 + i * 0.85 - 1.7, z, 2.2, 18, () => [...linRgb(0.22, 0.24, 0.28), 1]);
  const farm = g.node({ name: 'farm', parent: flow, t: [0, Y_S - 1.1, 0] });
  g.node({ name: 'farm_racks', parent: farm, mesh: mesh('farm_racks', farmG, M.rack, false), extras: NOSHADOW });
  g.node({ name: 'farm_faces', parent: farm, mesh: mesh('farm_faces', farmF, M.rackFace, false), extras: NOSHADOW });
  // ---- alignment and calibration: a loop from the stream after the first stage, up to a box, down to the second
  const cal = g.node({ name: 'calib', parent: flow });
  const CAL = [[F.b0 - 1.2, Y_S + 0.3, 0], [F.b0 - 1.2, Y_S + 2.6, 0], [(F.b0 + F.b1) / 2 - 0.9, Y_S + 3.2, 0]], CAL2 = [[(F.b0 + F.b1) / 2 + 0.9, Y_S + 3.2, 0], [F.p2 - 0.6, Y_S + 2.6, 0], [F.p2 - 0.6, Y_S + 0.5, 0]];
  { const loop = new Geo();
    tube(loop, CAL, 0.03, [...GREEN, 0.9], 6); tube(loop, CAL2, 0.03, [...GREEN, 0.9], 6);
    arrow(loop, CAL2[2], [0, -1, 0], [1, 0, 0], 0.4, 0.0, 0.3, 0.4, [...GREEN, 1]);
    loop.box([(F.b0 + F.b1) / 2, Y_S + 3.2, 0], [1.8, 0.8, 1.0], [...linRgb(0.10, 0.22, 0.16), 0.9]);
    boxEdges(loop, [(F.b0 + F.b1) / 2, Y_S + 3.2, 0], [1.8, 0.8, 1.0], 0.03, [...GREEN, 1]);
    g.node({ name: 'calib_loop', parent: cal, mesh: mesh('calib_loop', loop, M.glow), extras: NOSHADOW });
    const dot = mesh('calib_dot', new Geo().glow([0, 0, 0], 0.11, GREEN, { shells: 3, core: 1, white: 0.5 }), M.glow);
    for (let k = 0; k < 4; k++) {
      const name = `calib_dot_${k}`; g.node({ name, parent: cal, mesh: dot, extras: NOSHADOW });
      const path = [...CAL, ...CAL2], seg = path.slice(1).map((p, i) => v3.len(v3.sub(p, path[i])));
      const tot = seg.reduce((a, b) => a + b, 0), at = (u) => { let s = u * tot; for (let i = 0; i < seg.length; i++) { if (s <= seg[i] || i === seg.length - 1) return v3.lerp(path[i], path[i + 1], Math.min(1, s / seg[i])); s -= seg[i]; } return path.at(-1); };
      const off = k * 1.5, keys = [];
      for (let t = 0; t <= END_F + 1e-9; t += 0.2) { const u = ((t + off) % END_F) / END_F; keys.push([t, ...at(u)]); }
      const fixed = []; for (let i = 0; i < keys.length; i++) { if (i > 0 && (keys[i][0] + off) % END_F < (keys[i - 1][0] + off) % END_F) { const tw = keys[i][0] - ((keys[i][0] + off) % END_F); fixed.push([tw - 0.002, ...at(1)], [tw, ...at(0)]); } fixed.push(keys[i]); }
      track('calibration', name, 'translation', fixed);
    }
  }
  // ---- storage: the core's store, cells in rows; three groups for the three kinds of output
  const store = g.node({ name: 'store', parent: flow, t: [F.sx + 0.4, Y_S, 0] });
  { const cells = new Geo(), lit = new Geo(), rs = mulberry32(77);
    const groups = [['turbo', -1.25, 7], ['full', 0.15, 4], ['turcal', 1.25, 2]];
    for (const [, z0, cols] of groups) for (let r = 0; r < 10; r++) for (let c = 0; c < cols; c++) {
      const y = -1.35 + r * 0.3, z = z0 + (c - (cols - 1) / 2) * 0.16;
      (rs() < 0.7 ? lit : cells).box([0, y, z], [0.04, 0.2, 0.11], rs() < 0.7 ? [...PALE, 0.9] : [...STEEL, 0.35]);
    }
    g.node({ name: 'store_cells', parent: store, mesh: mesh('store_cells', cells, M.glow), extras: NOSHADOW });
    g.node({ name: 'store_lit', parent: store, mesh: mesh('store_lit', lit, M.glow), extras: NOSHADOW });
    for (const [n, z0] of groups) empty(`label_store_${n}`, store, [0, 1.6, z0]);
  }

  // ---- the packets: an event each, the core's small cluster of tracks
  const packetGeo = (col, n, len, spread, seed, ours = false) => {
    const p = new Geo(), rp = mulberry32(seed);
    p.sphere([0, 0, 0], 0.035, 8, 5, [...WHITE, 1]);
    for (let k = 0; k < n; k++) { const th = spread * rp() ** 0.7, ph = TAU * rp(), d = [Math.cos(th), Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph)]; tube(p, [[0, 0, 0], v3.mul(d, len * (0.6 + 0.4 * rp()))], 0.008, (u) => [...col, 0.95 * (1 - 0.7 * u)], 4); }
    if (ours) for (const dg of EX.daughters) tube(p, [[0, 0, 0], v3.mul(v3.norm(toScene(dg.d)), len * 1.05).map((v, i) => (i ? v * 5 : v))], 0.016, [...(dg.name === 'k_plus' ? ROSE : AMBER), 1], 4);
    return p;
  };
  const pkt = mesh('packet', packetGeo(BLUE, 7, 0.26, 0.5, 11), M.glow);
  const kept = mesh('packet_kept', packetGeo(PALE, 7, 0.26, 0.5, 12), M.glow);
  const ours = mesh('packet_ours', packetGeo(PALE, 7, 0.26, 0.5, 13, true), M.glow);
  const turbo = mesh('packet_turbo', (() => { const p = new Geo(); p.sphere([0, 0, 0], 0.035, 8, 5, [...WHITE, 1]); for (const dg of EX.daughters) tube(p, [[0, 0, 0], v3.mul(v3.norm(toScene(dg.d)), 0.27).map((v, i) => (i ? v * 5 : v))], 0.016, [...(dg.name === 'k_plus' ? ROSE : AMBER), 1], 4); return p; })(), M.glow);
  const jit = mulberry32(5);
  const lane = () => [0, (jit() - 0.5) * 0.7, (jit() - 0.5) * 0.9];
  // stream 1: from the event builder to the first plane, ten a second as drawn; all end on the plane
  const N1 = 30;
  const s1 = g.node({ name: 'stream1', parent: flow, t: [0, Y_S, 0] });
  for (let k = 0; k < N1; k++) {
    const name = `p1_${k}`, o = lane(), a = [F.s0, o[1], o[2]], b = [F.p1 - 0.05, o[1] * 0.7, o[2] * 0.7];
    g.node({ name, parent: s1, t: a, mesh: pkt, extras: NOSHADOW });
    conveyor('stream', name, a, b, T_RUN, (k / N1) * T_RUN, END_F); fadeOut('stream', name, T_RUN, (k / N1) * T_RUN, END_F, 0.35);
  }
  // the few the first stage keeps: through the plane, on to the buffer; the first is the example's
  const keptPath = (x0, x1, k, name, m, parent, clip) => {
    const o = [0, 0.18 * (k ? -1 : 1), 0.12 * (k ? 1 : -1)], a = [x0, o[1], o[2]], b = [x1, o[1], o[2]];
    g.node({ name, parent, t: a, mesh: m, extras: NOSHADOW });
    conveyor(clip, name, a, b, END_F, k * (END_F / 2), END_F);
  };
  keptPath(F.s0, F.b0 + 0.1, 0, 'k1_ours', ours, s1, 'stream');
  keptPath(F.s0, F.b0 + 0.1, 1, 'k1_1', kept, s1, 'stream');
  // stream 2: out of the buffer to the second plane; drawn as dense as stream 1 (the rates are in the labels)
  const s2 = g.node({ name: 'stream2', parent: flow, t: [0, Y_S, 0] });
  for (let k = 0; k < 20; k++) {
    const name = `p2_${k}`, o = lane(), a = [F.b1 + 0.05, o[1], o[2]], b = [F.p2 - 0.05, o[1] * 0.7, o[2] * 0.7];
    g.node({ name, parent: s2, t: a, mesh: kept, extras: NOSHADOW });
    conveyor('stream', name, a, b, T_RUN, (k / 20) * T_RUN, END_F); fadeOut('stream', name, T_RUN, (k / 20) * T_RUN, END_F, 0.35);
  }
  keptPath(F.b1 + 0.05, F.sx + 0.35, 0, 'k2_ours', turbo, s2, 'stream');
  keptPath(F.b1 + 0.05, F.sx + 0.35, 1, 'k2_1', kept, s2, 'stream');
  empty('label_k1_ours', 'k1_ours', [0, 0.3, 0]);
  empty('label_k2_ours', 'k2_ours', [0, 0.3, 0]);

  // ---- a single event, whole and then as Turbo keeps it: the other tracks and the raw hits go
  const strip = g.node({ name: 'strip', parent: flow, t: [F.sx + 0.4, Y_S + 2.9, 0], s: 3 });
  { const whole = new Geo(), rs = mulberry32(31);
    for (let k = 0; k < 26; k++) { const th = 0.6 * rs() ** 0.7, ph = TAU * rs(), d = [Math.cos(th), Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph)]; tube(whole, [[0, 0, 0], v3.mul(d, 0.3 + 0.25 * rs())], 0.008, (u) => [...PALE, 0.9 * (1 - 0.6 * u)], 4); }
    for (let k = 0; k < 90; k++) { const d = v3.norm([0.6 + rs(), (rs() - 0.5) * 1.4, (rs() - 0.5) * 1.4]); whole.box(v3.mul(d, 0.12 + 0.45 * rs()), [0.012, 0.012, 0.012], [...BLUE, 0.9]); }
    g.node({ name: 'strip_rest', parent: strip, mesh: mesh('strip_rest', whole, M.glow), extras: NOSHADOW });
    g.node({ name: 'strip_ours', parent: strip, mesh: turbo, extras: NOSHADOW });
    const END_S = 5.0;
    track('to_turbo', 'strip_rest', 'scale', [[0, 1, 1, 1], [1.6, 1, 1, 1], [2.6, 0.001, 0.001, 0.001], [4.4, 0.001, 0.001, 0.001], [END_S, 1, 1, 1]]);
    empty('label_strip_ours', strip, [0.28, 0.06, 0]);
    empty('label_strip_rest', strip, [0.35, -0.2, 0.1]);
  }

  empty('label_f_det', flow, [-8.2, 2.4, 0]);
  empty('label_f_fibres', flow, [-6.6, 3.8, 0]);
  empty('label_f_eb', flow, [F.eb[0], Y_S + 1.2, 1.3]);
  empty('label_f_hlt1', 'hlt1', [0, 1.6, 0]);
  empty('label_f_hlt2', 'hlt2', [0, 1.6, 0]);
  empty('label_f_buffer', flow, [(F.b0 + F.b1) / 2, Y_S + 1.2, 1.0]);
  empty('label_f_farm', flow, [F.p2 + 1.0, Y_S + 1.2, -2.2]);
  empty('label_f_calib', flow, [(F.b0 + F.b1) / 2, Y_S + 3.6, 0]);
  empty('label_f_store', 'store', [0, -1.6, 0]);
  empty('label_f_in1', flow, [(F.s0 + F.p1) / 2, Y_S - 0.6, 0]);
  empty('label_f_out1', flow, [(F.p1 + F.b0) / 2, Y_S - 0.4, 0]);
  empty('label_f_out2', flow, [(F.p2 + F.sx) / 2, Y_S - 0.4, 0]);
  empty('label_f_dust1', 'hlt1', [-0.05, -1.0, 0.3]);
  empty('label_f_dust2', 'hlt2', [-0.05, -1.0, 0.3]);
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
    example: {
      pB_MeV: EX.B.P, betaGamma: r3(EX.B.betaGamma), meanFlight_mm: r3(EX.B.meanFlight), flight_mm: EX.flight, mass_MeV: r3(EX.mass), massMuMu_MeV: r3(EX.massMuMu),
      daughters: EX.daughters.map((d) => ({ name: d.name, p_MeV: Math.round(d.P), pT_MeV: Math.round(d.pT), ip_mm: r3(d.ip) })),
    },
    colliding: `${COLLIDING.filter(Boolean).length} of ${K_CYC}`,
    extensionsUsed: json.extensionsUsed, extensionsRequired: json.extensionsRequired || [],
    steps: steps.length, toggled: toggle.length,
  };
};
return { clips, anchors, stats: statsOf };
}
