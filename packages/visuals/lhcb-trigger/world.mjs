// The escape of lhcb-trigger's scene spec (scene.yaml, part `world`, form gltf-builder): everything the explainer draws
// but the beam pipe of the collision region (the spec's one solid part). Four pieces, each under its own node:
//
//   det    LHCb as a schematic outline at its real size (metres, the beam along +x): boxes and planes of light where
//          the sub-detectors stand, the magnet's yoke and coils cut open along the beam (its far half only, as a side
//          view cuts it), the muon filters, and one bunch crossing's tracks through it, the example decay's three
//          among them. The outline is a sketch after the side view of the Upgrade I paper (Fig. 1); the LHCb
//          detector explainer (lhcb-mesh) has the real geometry.
//   bunch  the two beams at LHCb's collision point (metres, true spacing): bunch slots 7.5 m apart (25 ns), some
//          empty (the outline of a bunch); a flash where two full bunches meet. The beams cross at an angle drawn
//          much larger than it is.
//   vtx    the collision region at its true geometry (millimetres under a node scaled 0.05): the beam line, the
//          collisions of one crossing spread along it, their tracks, the first planes of the vertex locator with
//          the tracks' hits, and the example: a B+ meson that flies 9 mm and decays to J/psi K+, J/psi -> mu+ mu-.
//          Three track widths (thick, mid, fine) for three camera distances; the impact parameters and the
//          momentum across the beam as overlays.
//   flow   the data path, schematic and not to scale (metres): the detector underground, the fibres to the
//          surface, the event builders, the first trigger stage (the core's filter plane), the disk buffer,
//          alignment and calibration, the second stage and its farm, and storage; events as small packets (the
//          core's), most ending on each plane as dust. The cabinets are drawn as real ones, alone: no room.
//
// What is drawn from a source: the example's masses and lifetime (PDG), the decay kinematics worked out from them,
// the bunch spacing, the rates in the labels (facts.md). What is this model's own (facts.md, "the model's own
// choices"): the outline's boxes and the magnet's gap, the filling pattern of the bunch slots and the beams' crossing
// angle as drawn, the B+'s momentum and decay angles and every other track, the flow's layout, sizes, speeds and the
// packets' spacing, the cabinets and what stands in them, the picture of alignment (planes that shift until their
// hits lie on a track).
//
// Light. Scienced's stage has no bloom and no additive blending, so everything that glows is unlit, most of it
// alpha blended. Nothing casts a shadow. A viewer that does not read the model's black backdrop draws the page's
// cream behind it: the lights are blue with a white heart, and what is white has a dark edge, so both read there.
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
export function exampleDecay({ pB = 100000, thB = 0.072, phB = rad(38), thJ = 1.2, phJ = rad(240), thMu = 2.1, phMu = rad(60), flight = 9.0 } = {}) {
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
// the trigger core's colours: cool white and pale blue for tracks and packets, its plane's steel blue. The pale
// is a blue with some depth, so that a track still reads where a viewer draws the page's cream behind the model
const PALE = linRgb(0.72, 0.84, 1.0), BLUE = linRgb(0.36, 0.62, 0.96), STEEL = linRgb(0.42, 0.56, 0.78), DEEP = linRgb(0.16, 0.30, 0.56);
const RIM = linRgb(0.42, 0.72, 1.0);                       // the core's plane: its rim and the faint light of its pane
// the example decay: the muons amber, the kaon a rose, the B+ before it decays white-gold
const AMBER = linRgb(0.98, 0.64, 0.14), ROSE = linRgb(0.95, 0.40, 0.50), GOLD = linRgb(1.0, 0.86, 0.52);
const WHITE = linRgb(0.96, 0.97, 1.0), GREEN = linRgb(0.40, 0.86, 0.56);
const GREY = (v) => linRgb(v, v * 1.03, v * 1.08);         // the cabinets' cool greys
const M = {
  glow: unlit('glow', [1, 1, 1, 1], { ...BLEND, ...BOTH }),     // vertex colours and alpha: tracks, packets, light
  solid: unlit('light', [1, 1, 1, 1], BOTH),                    // the same, opaque
  hull: unlit('hull', [1, 1, 1, 1], BLEND),                     // one-sided: a dark edge round something white (see edged())
  iron: pbr('iron', linRgb(0.23, 0.25, 0.28), 0.25, 0.7, BOTH),
  cut: pbr('iron_cut', linRgb(0.40, 0.43, 0.48), 0.1, 0.8, BOTH),      // where the outline is cut open along the beam
  coil: pbr('coil', linRgb(0.72, 0.73, 0.74), 0.35, 0.45, BOTH),       // the magnet's coils are aluminium
  plate: pbr('velo_plate', [...linRgb(0.40, 0.46, 0.56), 0.22], 0.1, 0.5, { ...BLEND, ...BOTH }),
  rack: pbr('rack', [1, 1, 1], 0.35, 0.6),                      // vertex colours: the cabinets and what stands in them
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
const dashed = (geo, a, b, r, col, on, off, sides = 5) => {
  const L = v3.len(v3.sub(b, a)), d = v3.norm(v3.sub(b, a));
  for (let s = 0; s < L; s += on + off) tube(geo, [v3.add(a, v3.mul(d, s)), v3.add(a, v3.mul(d, Math.min(L, s + on)))], r, col, sides);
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
// a box of light: its faces across the beam (x) denser than its top and its sides, so that it reads as a volume
const ghost = (geo, c, s, rgb, a) => {
  const [hx, hy, hz] = [s[0] / 2, s[1] / 2, s[2] / 2], P = (x, y, z) => [c[0] + x * hx, c[1] + y * hy, c[2] + z * hz];
  geo.poly([P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), P(1, -1, 1)], [...rgb, a]).poly([P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), P(-1, -1, -1)], [...rgb, a]);
  geo.poly([P(-1, 1, -1), P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1)], [...rgb, a * 0.8]).poly([P(-1, -1, 1), P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1)], [...rgb, a * 0.5]);
  geo.poly([P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)], [...rgb, a * 0.45]).poly([P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1)], [...rgb, a * 0.45]);
  return geo;
};
// a polygon in the plane (x, y), counter-clockwise seen from +z, drawn out from z0 to z1 (z0 < z1), with both ends
const prism = (geo, pts, z0, z1, col) => {
  geo.poly(pts.map((p) => [p[0], p[1], z1]), col).poly(pts.map((p) => [p[0], p[1], z0]).reverse(), col);
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; geo.poly([[p[0], p[1], z0], [q[0], q[1], z0], [q[0], q[1], z1], [p[0], p[1], z1]], col); });
  return geo;
};
// a ring of a thin tube: centre c, radii ru along u and rv along v (unit vectors), the tube's radius r
const loop = (geo, c, u, ru, v, rv, r, col, n = 32, sides = 5) =>
  tube(geo, Array.from({ length: n + 3 }, (_, k) => { const a = ((k - 1) / n) * TAU; return v3.add(c, v3.add(v3.mul(u, ru * Math.cos(a)), v3.mul(v, rv * Math.sin(a)))); }), r, col, sides);
// a polyline with its corners rounded to radius rr (n points a corner)
const rounded = (pts, rr, n = 6) => {
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1], b = pts[i], c = pts[i + 1], la = v3.len(v3.sub(a, b)), lc = v3.len(v3.sub(c, b)), k = Math.min(rr, la / 2, lc / 2);
    const p0 = v3.add(b, v3.mul(v3.norm(v3.sub(a, b)), k)), p1 = v3.add(b, v3.mul(v3.norm(v3.sub(c, b)), k));
    for (let j = 0; j <= n; j++) { const u = j / n; out.push(v3.add(v3.add(v3.mul(p0, (1 - u) ** 2), v3.mul(b, 2 * u * (1 - u))), v3.mul(p1, u * u))); }
  }
  out.push(pts.at(-1));
  return out;
};
// the point a fraction u (0..1) of the way along a polyline, by length
const alongPath = (pts) => {
  const seg = pts.slice(1).map((p, i) => v3.len(v3.sub(p, pts[i]))), tot = seg.reduce((a, b) => a + b, 0);
  return (u) => { let s = Math.min(1, Math.max(0, u)) * tot; for (let i = 0; i < seg.length; i++) { if (s <= seg[i] || i === seg.length - 1) return v3.lerp(pts[i], pts[i + 1], Math.min(1, s / seg[i])); s -= seg[i]; } return pts.at(-1); };
};
// an arrow in the plane through `at` spanned by its direction `dir` and `side`: shaft `w` wide, head `hw` wide, `hl` long
const arrow = (geo, at, dir, side, len, w, hw, hl, col) => {
  const d = v3.norm(dir), s = v3.norm(side), P = (u, v) => v3.add(at, v3.add(v3.mul(d, u), v3.mul(s, v)));
  const L = Math.max(0, len - hl), n = v3.cross(d, s);
  if (w > 0) geo.poly([P(0, -w / 2), P(L, -w / 2), P(L, w / 2), P(0, w / 2)], col, n);
  geo.poly([P(L, -hw / 2), P(len, 0), P(L, hw / 2)], col, n);
  return geo;
};
// A dark edge round a white line or point, so that it still reads where the page behind the model is cream: the
// same shape a little larger, turned inside out and drawn one-sided, so only its far wall shows, behind the white.
const edged = (geo) => {
  for (let i = 0; i < geo.I.length; i += 3) {
    const [a, b, c] = [geo.I[i], geo.I[i + 1], geo.I[i + 2]], p = (k) => [geo.P[k * 3], geo.P[k * 3 + 1], geo.P[k * 3 + 2]];
    const n = v3.cross(v3.sub(p(b), p(a)), v3.sub(p(c), p(a))), out = [geo.N[a * 3], geo.N[a * 3 + 1], geo.N[a * 3 + 2]];
    if (v3.dot(n, out) > 0) { geo.I[i + 1] = c; geo.I[i + 2] = b; }
  }
  return geo;
};
const EDGE = [...linRgb(0.10, 0.22, 0.46), 0.8];
// a soft light of many thin shells: smoother than Geo.glow's five where it is drawn large
const halo = (geo, c, r, rgb, { shells = 9, core = 0.9, edge = 0.03, white = 0.6, seg = 14, rings = 7 } = {}) => geo.glow(c, r, rgb, { shells, core, edge, white, seg, rings });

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
// The sub-detectors are boxes and planes of light; the iron (the magnet's yoke, the muon filters) is drawn as
// material. The iron is cut open along the beam, as that figure cuts it: only its far half is drawn, so that the
// tracks through the magnet's gap and the muons through the filters are seen. The gap opens along the beam, as the
// real one does; the slope is this model's.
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
// the magnet's yoke; its gap is 2·a0 high where the particles enter and 2·a1 where they leave, 2·aw wide
const MAG = { x0: 3.00, x1: 7.60, h: 8.4, w: 11.0, a0: 1.25, a1: 2.10, aw: 2.4 };
const gapAt = (x) => MAG.a0 + ((MAG.a1 - MAG.a0) * (x - MAG.x0)) / (MAG.x1 - MAG.x0);
const FILTERS = [[14.95, 15.08], [15.35, 16.25], [16.55, 17.45], [17.75, 18.65]];   // iron between the muon stations
const XC = (s) => (s[1] + s[2]) / 2;
const det = g.node({ name: 'det' });
const outline = g.node({ name: 'det_outline', parent: det });
{
  const slabs = new Geo(), edges = new Geo(), iron = new Geo(), cut = new Geo(), coil = new Geo(), filt = new Geo();
  const TINT = linRgb(0.32, 0.47, 0.74), LINE = [...linRgb(0.46, 0.63, 0.90), 0.85];
  for (const s of SLABS) {
    const c = [XC(s), 0, 0], sz = [s[2] - s[1], s[3], s[4]], [hy, hz] = [sz[1] / 2, sz[2] / 2];
    if (sz[0] < 0.35) {
      // a tracking or muon station: one plane of light and its frame
      slabs.poly([[c[0], -hy, hz], [c[0], hy, hz], [c[0], hy, -hz], [c[0], -hy, -hz]], [...TINT, c[0] > 15 ? 0.08 : 0.14]);
      for (const y of [-1, 1]) edges.box([c[0], y * hy, 0], [0.035, 0.035, sz[2] + 0.035], LINE);
      for (const z of [-1, 1]) edges.box([c[0], 0, z * hz], [0.035, sz[1], 0.035], LINE);
    } else { ghost(slabs, c, sz, TINT, 0.11); boxEdges(edges, c, sz, 0.028, LINE); }
  }
  // the magnet, its far half: the wall beyond the gap, the beams above and below it, the cut faces, the two coils
  const { x0, x1, h, w, a0, a1, aw } = MAG, mx = (x0 + x1) / 2, ml = x1 - x0;
  iron.box([mx, 0, -(w / 2 + aw) / 2], [ml, h, w / 2 - aw]);
  const TOP = [[x0, a0], [x1, a1], [x1, h / 2], [x0, h / 2]], BOT = [[x0, -h / 2], [x1, -h / 2], [x1, -a1], [x0, -a0]];
  for (const sec of [TOP, BOT]) {
    sec.forEach((p, i) => { const q = sec[(i + 1) % 4]; iron.poly([[p[0], p[1], -aw], [q[0], q[1], -aw], [q[0], q[1], 0], [p[0], p[1], 0]]); });
    cut.poly(sec.map((p) => [p[0], p[1], 0]));
  }
  const xa = x0 - 0.42, xb = x1 + 0.42, ga = gapAt(xa), gb = gapAt(xb), CZ = -(aw - 0.15);
  for (const sy of [1, -1]) {
    const up = (pts) => (sy > 0 ? pts : pts.map((p) => [p[0], -p[1]]).reverse());
    prism(coil, up([[xa, ga - 0.42], [xb, gb - 0.42], [xb, gb - 0.06], [xa, ga - 0.06]]), CZ, 0);
    prism(coil, up([[xa, ga - 0.06], [xa + 0.36, gapAt(xa + 0.36) - 0.06], [xa + 0.36, ga + 0.95], [xa, ga + 0.95]]), CZ, 0);      // the coil's ends turn away from the beam
    prism(coil, up([[xb - 0.36, gapAt(xb - 0.36) - 0.06], [xb, gb - 0.06], [xb, gb + 1.15], [xb - 0.36, gb + 1.15]]), CZ, 0);
  }
  // the muon filters: iron, cut open along the beam like the magnet (the far half only) and drawn thin, so that the
  // muons keep their colour on the way through
  const IRON = linRgb(0.40, 0.43, 0.50);
  for (const [a, b] of FILTERS) { ghost(filt, [(a + b) / 2, 0, -2.5], [b - a, 8.0, 5.0], IRON, 0.12); boxEdges(edges, [(a + b) / 2, 0, -2.5], [b - a, 8.0, 5.0], 0.022, [...linRgb(0.50, 0.55, 0.64), 0.6]); }
  g.node({ name: 'det_slabs', parent: outline, mesh: mesh('det_slabs', slabs, M.glow), extras: NOSHADOW });
  g.node({ name: 'det_filters', parent: outline, mesh: mesh('det_filters', filt, M.glow), extras: NOSHADOW });
  g.node({ name: 'det_edges', parent: outline, mesh: mesh('det_edges', edges, M.glow), extras: NOSHADOW });
  g.node({ name: 'det_iron', parent: outline, mesh: mesh('det_iron', iron, M.iron, false), extras: NOSHADOW });
  g.node({ name: 'det_cut', parent: outline, mesh: mesh('det_cut', cut, M.cut, false), extras: NOSHADOW });
  g.node({ name: 'det_coil', parent: outline, mesh: mesh('det_coil', coil, M.coil, false), extras: NOSHADOW });
  const beam = new Geo(); tube(beam, [[-3, 0, 0], [21, 0, 0]], 0.012, [...STEEL, 0.6], 6);
  g.node({ name: 'det_beam', parent: outline, mesh: mesh('det_beam', beam, M.glow), extras: NOSHADOW });
}
// the crossing's tracks through it: straight to the magnet, bent across (z) in it, straight again
const KICK = 1260;                                         // MeV/c across the beam: the magnet's bending power, this model's round value
// whether a particle at (x, y, z) is inside what is drawn: the magnet's gap, and the detectors' growing sizes
const inside = (x, y, z) => (x > MAG.x0 - 0.45 && x < MAG.x1 + 0.45 ? Math.abs(y) < gapAt(x) - 0.48 && Math.abs(z) < MAG.aw - 0.2 : Math.abs(y) < 0.27 * x + 0.12 && Math.abs(z) < 0.33 * x + 0.12);
const pathThrough = (d, P, charge, xEnd) => {
  const tx0 = d[0] / d[2], ty = d[1] / d[2], dtx = (charge * KICK) / (P * d[2]), ML = MAG.x1 - MAG.x0;
  // the bend grows smoothly through the magnet: the integral of smooth() along it
  const bent = (s) => { const u = Math.min(1, Math.max(0, (s - MAG.x0) / ML)); return ML * (u ** 3 - u ** 4 / 2) + Math.max(0, s - MAG.x1); };
  const at = (s) => toScene([tx0 * s + dtx * bent(s), ty * s, s]);
  let end = xEnd;
  for (let s = 0.1; s <= xEnd + 1e-9; s += 0.1) { const p = at(s); if (!inside(p[0], p[1], p[2])) { end = s - 0.1; break; } }
  const xs = [0];
  for (let k = 0; k <= 8; k++) { const s = MAG.x0 + (ML * k) / 8; if (s < end - 1e-6) xs.push(s); }
  if (end > 0) xs.push(end);
  return xs.map(at);
};
{
  const ev = g.node({ name: 'det_event', parent: det });
  const others = new Geo();
  for (const t of prompt) {
    if (t.back) continue;
    const reach = t.P < 3500 ? 6.5 : rnd() < 0.85 ? 12.6 : 14.4;   // swept out by the magnet, or stopped in the calorimeters
    const pts = pathThrough(t.d, t.P, t.charge, reach);
    if (pts.length > 1) tube(others, pts, 0.016, (u) => [...PALE, 0.55 * (1 - 0.55 * u)], 5);
  }
  g.node({ name: 'det_others', parent: ev, mesh: mesh('det_others', others, M.glow), extras: NOSHADOW });
  const ours = new Geo(), marks = new Geo();
  for (const dgt of EX.daughters) {
    const kaon = dgt.name === 'k_plus', col = kaon ? ROSE : AMBER;
    const reach = kaon ? 14.0 : 19.2;                       // the kaon ends in the hadron calorimeter, the muons pass the iron
    const pts = pathThrough(dgt.d, dgt.P, dgt.charge, reach);
    tube(ours, pts, 0.05, [...col, 1], 6);
    if (kaon) halo(marks, pts.at(-1), 0.3, ROSE, { shells: 5, core: 0.9, white: 0.3 });
    // a muon's hits: a small square on each muon station
    else for (const s of SLABS.filter((x) => x[0][0] === 'm')) ours.box(pathThrough(dgt.d, dgt.P, dgt.charge, XC(s)).at(-1), [0.05, 0.22, 0.22], [...col, 1]);
  }
  g.node({ name: 'det_ours', parent: ev, mesh: mesh('det_ours', ours, M.solid), extras: NOSHADOW });
  g.node({ name: 'det_marks', parent: ev, mesh: mesh('det_marks', marks, M.glow), extras: NOSHADOW });
  const flash = halo(new Geo(), [0, 0, 0], 0.32, BLUE, { shells: 6, core: 0.9, white: 0.95 });
  g.node({ name: 'det_flash', parent: ev, mesh: mesh('det_flash', flash, M.glow), extras: NOSHADOW });
}
{
  const end = (i, x) => pathThrough(EX.daughters[i].d, EX.daughters[i].P, EX.daughters[i].charge, x).at(-1);
  empty('label_det_velo', det, [0.2, 0.2, 0]);
  empty('label_det_magnet', det, [(MAG.x0 + MAG.x1) / 2, MAG.h / 2, -MAG.aw]);
  empty('label_det_rich1', det, [1.6, 0.7, 0]);
  empty('label_det_scifi', det, [8.6, 2.5, 0]);
  empty('label_det_calo', det, [13.6, 3.4, 0]);
  empty('label_det_muon', det, [17.6, 4.6, 0]);
  empty('label_det_muons', det, v3.lerp(end(0, 17.0), end(1, 17.0), 0.5));
  empty('label_det_kaon', det, end(2, 13.4));
  empty('label_det_ip', det, [0, 0, 0]);
}

// ================================================================ bunch: the beams at the collision point
// Slots 7.5 m apart (25 ns at the speed of light). The filling pattern is this model's: of 16 slots in a cycle, the
// crossings at the collision point find two full bunches in 12. The bunches are drawn thicker than they are, and
// the two beams cross at an angle a hundred times the real one, so that they can be told apart on either side.
const D_SLOT = 7.5, K_CYC = 16, W_VIS = 9, T_SLOT = 0.75, END_X = K_CYC * T_SLOT;
const FILL1 = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0];
const FILL2 = [1, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1];
const mod = (a, n) => ((a % n) + n) % n;
// at crossing n, beam 1's slot -n and beam 2's slot n are at the point
const COLLIDING = Array.from({ length: K_CYC }, (_, n) => FILL1[mod(-n, K_CYC)] && FILL2[mod(n, K_CYC)]);
{
  const bn = g.node({ name: 'bunch', t: [0, 0, 120] });
  const TILT = Math.atan(0.03);                           // each beam's slope to the axis, drawn
  // a bunch: a streak of light, drawn about 1.2 m long and 0.5 m thick
  const blob = halo(new Geo(), [0, 0, 0], 1, BLUE, { shells: 5, seg: 8, rings: 5, core: 0.95, edge: 0.07, white: 0.9 });
  blob.transform((p) => [p[0] * 0.6, p[1] * 0.25, p[2] * 0.25]);
  const blobMesh = mesh('bunch', blob, M.glow);
  // an empty slot: the outline of a bunch that is not there
  const slot = new Geo();
  loop(slot, [0, 0, 0], [1, 0, 0], 0.45, [0, 1, 0], 0.17, 0.018, [...STEEL, 0.85], 20, 4);
  loop(slot, [0, 0, 0], [1, 0, 0], 0.45, [0, 0, 1], 0.17, 0.018, [...STEEL, 0.85], 20, 4);
  const slotMesh = mesh('empty_slot', slot, M.glow);
  const LEN = (W_VIS + 0.6) * D_SLOT;
  for (const [beam, fill, dir] of [[1, FILL1, 1], [2, FILL2, -1]]) {
    const full = [], none = [];
    for (let i = -(W_VIS + K_CYC); i <= W_VIS; i++) {
      const slotIdx = dir > 0 ? i : -i, x = i * D_SLOT * dir;
      (fill[mod(slotIdx, K_CYC)] ? full : none).push(x, 0, 0);
    }
    // beam 1 comes from the left a little above the axis and leaves below it; beam 2 the same from the right
    const q = quat.axis([0, 0, 1], -dir * TILT), u = quat.rotate(q, [dir, 0, 0]);
    const train = g.node({ name: `beam${beam}`, parent: bn, r: q });
    g.node({ name: `beam${beam}_full`, parent: train, mesh: blobMesh, extras: NOSHADOW, instances: { translation: Float32Array.from(full) } });
    g.node({ name: `beam${beam}_empty`, parent: train, mesh: slotMesh, extras: NOSHADOW, instances: { translation: Float32Array.from(none) } });
    track('crossings', `beam${beam}`, 'translation', [[0, 0, 0, 0], [END_X, ...v3.mul(u, K_CYC * D_SLOT)]]);
    const line = new Geo(); tube(line, [[-LEN, 0, 0], [-LEN * 0.6, 0, 0], [LEN * 0.6, 0, 0], [LEN, 0, 0]], 0.014, (k) => [...STEEL, k === 0 || k === 1 ? 0 : 0.55], 5);
    g.node({ name: `beam${beam}_line`, parent: bn, r: q, mesh: mesh(`beam${beam}_line`, line, M.glow), extras: NOSHADOW });
  }
  // the collision point: a ring across the beams
  const ring = loop(new Geo(), [0, 0, 0], [0, 1, 0], 0.62, [0, 0, 1], 0.62, 0.012, [...STEEL, 0.9], 40, 4);
  g.node({ name: 'ip_ring', parent: bn, mesh: mesh('ip_ring', ring, M.glow), extras: NOSHADOW });
  // the flash of a crossing's collisions, and its spray forward into LHCb
  const flash = halo(new Geo(), [0, 0, 0], 1.0, BLUE, { shells: 14, seg: 16, rings: 8, core: 0.9, edge: 0.015, white: 0.9 });
  g.node({ name: 'ip_flash', parent: bn, s: 0, mesh: mesh('ip_flash', flash, M.glow), extras: NOSHADOW });
  const spray = new Geo(), rs = mulberry32(40);
  for (let k = 0; k < 40; k++) { const th = 0.04 + 0.3 * rs(), ph = TAU * rs(), d = toScene(dirOf(th, ph)); tube(spray, [[0, 0, 0], v3.mul(d, 3 + 4 * rs())], 0.016, (u) => [...PALE, 0.85 * (1 - u)], 4); }
  g.node({ name: 'ip_spray', parent: bn, s: 0, mesh: mesh('ip_spray', spray, M.glow), extras: NOSHADOW });
  const hits = [];
  for (let n = 0; n < K_CYC; n++) if (COLLIDING[n]) hits.push(n * T_SLOT);
  const pulse = (node, up, hold, down) => {
    const keys = [[0, 0, 0, 0]];
    for (const t of hits) { keys.push([Math.max(0.001, t - 0.01), 0, 0, 0], [t + up, 1, 1, 1], [t + up + hold, 1, 1, 1], [t + up + hold + down, 0, 0, 0]); }
    keys.push([END_X, 0, 0, 0]);
    track('crossings', node, 'scale', keys);
  };
  pulse('ip_flash', 0.04, 0.05, 0.3);
  pulse('ip_spray', 0.06, 0.12, 0.3);
  const on1 = (x, up = 0) => [x, -x * Math.tan(TILT) + up, 0], on2 = (x, up = 0) => [x, x * Math.tan(TILT) + up, 0];
  empty('label_bunch_full', 'beam1', [-3 * D_SLOT, 0.2, 0]);
  empty('label_bunch_empty', bn, on1(-8.5, 0.2));
  empty('label_bunch_ip', bn, [0, 0.62, 0]);
  empty('label_bunch_b1', bn, on1(-11, 0.3));
  empty('label_bunch_b2', bn, on2(6.5, 0.3));
  empty('label_bunch_gap', bn, [D_SLOT / 2, 0.6, 0]);
}

// ================================================================ vtx: the collision region, true geometry
// 1 unit = 1 mm (a node scaled 0.05). x along the beam, the example's collision at the origin.
const S_VTX = 0.05;
const VELO_Z = Array.from({ length: 13 }, (_, k) => -62.5 + 25 * k);    // the first planes drawn, 25 mm apart (UP1 §3.2.3); where they stand is this model's
const VELO_IN = 5.1, VELO_OUT = 34;                                     // the sensors' inner edge from the beam (mm), and how far out they are drawn
const X_END = 260;                                                     // the drawn region ends here (mm)
{
  const vtx = g.node({ name: 'vtx', t: [0, 0, 240], s: S_VTX });
  // the planes of the vertex locator: a square plate round the beam with a square gap of half-width VELO_IN: a
  // sketch of the sensors round the beam, not their tiling (the real modules are two L-shaped halves that close
  // round it). A thin line marks each plate's edges.
  const plates = new Geo(), rims = new Geo();
  for (const x of VELO_Z) {
    const m = (VELO_IN + VELO_OUT) / 2, w = VELO_OUT - VELO_IN;
    plates.box([x, m, 0], [0.4, w, 2 * VELO_OUT]).box([x, -m, 0], [0.4, w, 2 * VELO_OUT]);
    plates.box([x, 0, m], [0.4, 2 * VELO_IN, w]).box([x, 0, -m], [0.4, 2 * VELO_IN, w]);
    for (const [hh, a] of [[VELO_OUT, 0.55], [VELO_IN, 0.7]]) {
      for (const s of [-1, 1]) rims.box([x, s * hh, 0], [0.22, 0.22, 2 * hh + 0.22], [...STEEL, a]).box([x, 0, s * hh], [0.22, 2 * hh, 0.22], [...STEEL, a]);
    }
  }
  const platesNode = g.node({ name: 'vtx_plates', parent: vtx, mesh: mesh('vtx_plates', plates, M.plate, false), extras: NOSHADOW });
  g.node({ name: 'vtx_plates_rim', parent: platesNode, mesh: mesh('vtx_plates_rim', rims, M.glow), extras: NOSHADOW });
  // every track of the crossing, from its collision; the example's from its decay point
  const PV = PVS.map((p) => p), DVs = toScene(EX.DV);
  const lineTo = (from, d, xEnd) => { const ds = toScene(d), k = (xEnd - from[0]) / ds[0]; return v3.add(from, v3.mul(ds, k)); };
  const otherSegs = prompt.map((t) => ({ a: PV[t.pv], b: lineTo(PV[t.pv], t.d, t.back ? -140 : X_END), t }));
  const ourSegs = EX.daughters.map((dg) => ({ a: DVs, b: lineTo(DVs, dg.d, X_END), dg }));
  const colOf = (dg) => (dg.name === 'k_plus' ? ROSE : AMBER);
  // three widths for three distances of the camera: the whole region (thick), the decay (mid), the collision point
  // (fine). Each has the beam line and the collision points at its own width.
  for (const [name, r, rOurs, near, rBeam, rPv] of [['thick', 0.14, 0.3, null, 0.09, 2.3], ['mid', 0.022, 0.05, 60, 0.02, 0.32], ['fine', 0.0035, 0.009, 3, 0.0016, 0.045]]) {
    const others = new Geo(), ours = new Geo();
    for (const s of otherSegs) {
      const same = s.t.pv === PV_B;
      if (name === 'fine' && !same) continue;
      let b = s.b;
      if (near != null) { const L = Math.min(v3.len(v3.sub(s.b, s.a)), near * 4); b = v3.add(s.a, v3.mul(v3.norm(v3.sub(s.b, s.a)), L)); }
      // at the decay's scale the tracks of the other collisions are fainter: they only pass by
      const a0 = name === 'fine' ? 0.8 : name === 'mid' ? (same ? 0.55 : 0.2) : 0.55;
      tube(others, [s.a, b], r, (u) => [...PALE, a0 * (1 - 0.5 * u)], 6);
    }
    for (const s of ourSegs) {
      let b = s.b;
      if (near != null) b = v3.add(s.a, v3.mul(v3.norm(v3.sub(s.b, s.a)), near * 4));
      tube(ours, [s.a, b], rOurs, [...colOf(s.dg), 1], 6);
    }
    // the B+'s flight: dashed, from its collision to its decay
    dashed(ours, [0, 0, 0], DVs, rOurs * 0.8, [...GOLD, 1], Math.max(0.1, EX.flight / 14), Math.max(0.06, EX.flight / 28));
    tube(others, [[-140, 0, 0], [X_END + 20, 0, 0]], rBeam, [...STEEL, 0.5], 6);
    const grp = g.node({ name: `vtx_${name}`, parent: vtx });
    g.node({ name: `vtx_${name}_others`, parent: grp, mesh: mesh(`vtx_${name}_others`, others, M.glow), extras: NOSHADOW });
    g.node({ name: `vtx_${name}_ours`, parent: grp, mesh: mesh(`vtx_${name}_ours`, ours, M.solid), extras: NOSHADOW });
    // the collisions: a small bright point each
    const pvs = new Geo(); for (const p of PV) { const own = p === PV[PV_B]; if (name === 'fine' && !own) continue; halo(pvs, p, name === 'mid' && !own ? rPv * 0.6 : rPv, BLUE, { shells: 5, core: name === 'mid' && !own ? 0.5 : 1, edge: 0.08, white: 0.9, seg: 10, rings: 6 }); }
    g.node({ name: `vtx_${name}_pvs`, parent: grp, mesh: mesh(`vtx_${name}_pvs`, pvs, M.glow), extras: NOSHADOW });
  }
  // the hits: where each track crosses a plane's sensors (a small square on the plane)
  const hits = new Geo(), H = 1.25;
  let hitAt = null;
  const hitOn = (a, b, col, mark = false) => {
    for (const x of VELO_Z) {
      if ((x - a[0]) * (x - b[0]) > 0) continue;
      const k = (x - a[0]) / (b[0] - a[0]), p = v3.lerp(a, b, k), rr = Math.max(Math.abs(p[1]), Math.abs(p[2]));
      if (rr < VELO_IN || rr > VELO_OUT) continue;
      hits.box([x, p[1], p[2]], [0.7, H, H], col);
      if (mark && !hitAt && x === VELO_Z[6] && p[1] > 8) hitAt = [x, p[1], p[2]];
    }
  };
  for (const s of otherSegs) hitOn(s.a, s.b, [...PALE, 1], true);
  for (const s of ourSegs) hitOn(s.a, s.b, [...colOf(s.dg), 1]);
  g.node({ name: 'vtx_hits', parent: vtx, mesh: mesh('vtx_hits', hits, M.solid), extras: NOSHADOW });

  // ---- the decay as it happens: the B+ leaves its collision, flies, and its three daughters set off
  const anim = g.node({ name: 'vtx_decay', parent: vtx });
  const bBall = halo(new Geo(), [0, 0, 0], 0.42, GOLD, { shells: 6, core: 1, white: 0.5 });
  g.node({ name: 'vtx_b', parent: anim, mesh: mesh('vtx_b', bBall, M.glow), extras: NOSHADOW });
  const END_D = 7.0, T_GO = 0.8, T_DEC = 2.6, T_OUT = 4.2;
  track('b_decay', 'vtx_b', 'translation', [[0, 0, 0, 0], [T_GO, 0, 0, 0], [T_DEC, ...DVs], [END_D, ...DVs]]);
  track('b_decay', 'vtx_b', 'scale', [[0, 1, 1, 1], [T_DEC - 0.01, 1, 1, 1], [T_DEC + 0.25, 0, 0, 0], [END_D, 0, 0, 0]]);
  // the flight line grows behind it: a dashed line scaled along its length
  const fl = new Geo(), L = v3.len(DVs);
  dashed(fl, [0, 0, 0], [L, 0, 0], 0.04, [...GOLD, 1], L / 14, L / 28);
  const qB = quat.fromX(v3.norm(DVs));
  g.node({ name: 'vtx_flight', parent: anim, r: qB, s: [0.001, 1, 1], mesh: mesh('vtx_flight', fl, M.solid), extras: NOSHADOW });
  track('b_decay', 'vtx_flight', 'scale', [[0, 0.001, 1, 1], [T_GO, 0.001, 1, 1], [T_DEC, 1, 1, 1], [END_D, 1, 1, 1]]);
  EX.daughters.forEach((dg) => {
    const len = 240, geo = new Geo(); tube(geo, [[0, 0, 0], [len, 0, 0]], 0.05, [...colOf(dg), 1], 6);
    const q = quat.fromX(v3.norm(toScene(dg.d)));
    const name = `vtx_d_${dg.name}`;
    g.node({ name, parent: anim, t: DVs, r: q, s: [0.001, 1, 1], mesh: mesh(name, geo, M.solid), extras: NOSHADOW });
    track('b_decay', name, 'scale', [[0, 0.001, 1, 1], [T_DEC, 0.001, 1, 1], [T_OUT, 1, 1, 1], [END_D, 1, 1, 1]]);
  });
  const burst = halo(new Geo(), [0, 0, 0], 0.7, BLUE, { shells: 7, core: 0.9, white: 0.95 });
  g.node({ name: 'vtx_burst', parent: anim, t: DVs, s: 0, mesh: mesh('vtx_burst', burst, M.glow), extras: NOSHADOW });
  track('b_decay', 'vtx_burst', 'scale', [[0, 0, 0, 0], [T_DEC - 0.02, 0, 0, 0], [T_DEC + 0.08, 1, 1, 1], [T_DEC + 0.6, 0, 0, 0], [END_D, 0, 0, 0]]);
  // the static picture of the decay for the steps that do not play it: the mid tracks do that (vtx_mid)

  // ---- the impact parameters: each daughter traced back past the collision (dashed), and the shortest way from
  // the collision to that line (a white bar, a dot in the track's colour where it meets the line)
  const ip = g.node({ name: 'vtx_ip', parent: vtx });
  { const back = new Geo(), bars = new Geo(), hull = new Geo();
    for (const dg of EX.daughters) {
      const d = v3.norm(toScene(dg.d)), k = -v3.dot(DVs, d);              // the closest point to the origin on the line
      const close = v3.add(DVs, v3.mul(d, k));
      dashed(back, DVs, v3.add(close, v3.mul(d, -1.2)), 0.0042, [...colOf(dg), 0.95], 0.1, 0.06, 4);
      tube(bars, [[0, 0, 0], close], 0.0055, [...WHITE, 1], 6);
      tube(hull, [[0, 0, 0], close], 0.0105, EDGE, 8);
      bars.sphere(close, 0.016, 10, 6, [...colOf(dg), 1]);
      empty(`label_ip_${dg.name}`, ip, close);
    }
    g.node({ name: 'vtx_ip_back', parent: ip, mesh: mesh('vtx_ip_back', back, M.glow), extras: NOSHADOW });
    g.node({ name: 'vtx_ip_bars', parent: ip, mesh: mesh('vtx_ip_bars', bars, M.solid), extras: NOSHADOW });
    g.node({ name: 'vtx_ip_edge', parent: ip, mesh: mesh('vtx_ip_edge', edged(hull), M.hull), extras: NOSHADOW });
  }
  // a flat ring across the beam at c: radii r0..r1
  const ringX = (geo, c, r0, r1, col, n = 56) => {
    const i0 = geo.count;
    for (let s = 0; s <= n; s++) { const a = (s / n) * TAU; for (const rr of [r0, r1]) geo.vert(v3.add(c, [0, rr * Math.cos(a), rr * Math.sin(a)]), [1, 0, 0], col); }
    for (let s = 0; s < n; s++) { const a = i0 + s * 2; geo.I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    return geo;
  };
  // ---- the momentum across the beam: an arrow for each track in the plane across the beam at its start,
  // 1 GeV/c = 2 mm; the example's at its decay point, a few others' at their collision. A faint disc is that plane.
  const ptG = g.node({ name: 'vtx_pt', parent: vtx });
  { const arrows = new Geo(), discs = new Geo(), MM_PER_GEV = 2.0, R_DISC = 7.6;
    const across = (from, d, P, col, w) => {
      const s = toScene(d), tr = v3.norm([0, s[1], s[2]]), pt = (P * Math.hypot(d[0], d[1])) / 1000;
      arrow(arrows, from, tr, v3.cross([1, 0, 0], tr), pt * MM_PER_GEV, w, w * 3.2, Math.min(w * 4.2, pt * MM_PER_GEV * 0.6), col);
    };
    for (const t of prompt.filter((p) => p.pv === PV_B && !p.back).slice(0, 12)) across([0, 0, 0], t.d, t.P, [...PALE, 0.95], 0.1);
    for (const dg of EX.daughters) across(DVs, dg.d, dg.P, [...colOf(dg), 1], 0.16);
    for (const c of [[0, 0, 0], DVs]) {
      ringX(discs, c, 0, R_DISC, [...STEEL, 0.085], 48);
      ringX(discs, c, R_DISC - 0.05, R_DISC, [...STEEL, 0.4], 48);
      ringX(discs, c, MM_PER_GEV - 0.05, MM_PER_GEV + 0.05, [...RIM, 0.95]);     // 1 GeV/c, for scale
    }
    g.node({ name: 'vtx_pt_rings', parent: ptG, mesh: mesh('vtx_pt_rings', discs, M.glow), extras: NOSHADOW });
    g.node({ name: 'vtx_pt_arrows', parent: ptG, mesh: mesh('vtx_pt_arrows', arrows, M.glow), extras: NOSHADOW });
    empty('label_pt_ring', ptG, v3.add(DVs, [0, -MM_PER_GEV * Math.SQRT1_2, MM_PER_GEV * Math.SQRT1_2]));
    EX.daughters.forEach((dg) => { const s = toScene(dg.d), tr = v3.norm([0, s[1], s[2]]); empty(`label_pt_${dg.name}`, ptG, v3.add(DVs, v3.mul(tr, (dg.pT / 1000) * MM_PER_GEV))); });
    empty('label_pt_prompt', ptG, [0, -1.2, 0.6]);
  }
  // ---- what the second stage finds: the three tracks fitted to one point, the candidate
  const cand = g.node({ name: 'vtx_candidate', parent: vtx });
  { const ring = new Geo();
    loop(ring, DVs, [0, 1, 0], 0.85, [0, 0, 1], 0.85, 0.035, [...GREEN, 1], 36, 5);
    loop(ring, DVs, [1, 0, 0], 0.85, [0, 1, 0], 0.85, 0.035, [...GREEN, 1], 36, 5);
    loop(ring, DVs, [1, 0, 0], 0.85, [0, 0, 1], 0.85, 0.035, [...GREEN, 1], 36, 5);
    ring.sphere(DVs, 0.13, 10, 6, [...GREEN, 1]);
    g.node({ name: 'vtx_cand_ring', parent: cand, mesh: mesh('vtx_cand_ring', ring, M.solid), extras: NOSHADOW }); }
  empty('label_vtx_pv', vtx, [0, 0, 0]);
  empty('label_vtx_dv', vtx, DVs);
  empty('label_vtx_pvs', vtx, PV[4]);
  empty('label_vtx_plate', vtx, [VELO_Z[9], VELO_OUT, 0]);
  empty('label_vtx_beam', vtx, [-55, 0, 0]);
  empty('label_vtx_hit', vtx, hitAt ?? [VELO_Z[6], 12, 0]);
  EX.daughters.forEach((dg) => empty(`label_vtx_${dg.name}`, vtx, lineTo(DVs, dg.d, dg.name === 'mu_minus' ? 20 : dg.name === 'mu_plus' ? 22 : 17)));
  empty('label_vtx_b', 'vtx_b', [0, 0.5, 0]);
}

// ================================================================ flow: the data path, schematic
// Metres in flow's frame, not to scale. y up; the stream runs along +x at height Y_S. The cabinets stand in rows
// along the stream with their fronts to +z, where the steps' cameras are.
const Y_S = 6.0;
const F = { eb: [-2.25, -0.3], s0: 0.55, p1: 3.55, b0: 6.55, b1: 8.55, p2: 11.55, sx: 14.55 };
const T_RUN = 3.0, END_F = 6.0;                            // a packet's run to the plane; the clips' length
// a node that follows a polyline at constant speed, once a `period`, `offset` seconds into its run at the start
const follow = (clip, node, pts, period, offset, end) => {
  const seg = pts.slice(1).map((p, i) => v3.len(v3.sub(p, pts[i]))), tot = seg.reduce((a, b) => a + b, 0);
  const f = [0]; for (const s of seg) f.push(f.at(-1) + s / tot);
  const at = alongPath(pts), keys = [];
  for (let k = 0; k * period - offset < end; k++) pts.forEach((p, i) => { const t = k * period - offset + f[i] * period - (i === pts.length - 1 ? 0.002 : 0); if (t > 1e-6 && t < end - 1e-6) keys.push([t, ...p]); });
  const u0 = (offset % period) / period;
  keys.unshift([0, ...at(u0)]); keys.push([end, ...at(u0)]);
  track(clip, node, 'translation', keys);
};
// a value that runs through `frames` ([[u, ...value]], u from 0 to 1) once a `period`
const periodic = (clip, node, path, frames, period, offset, end) => {
  const val = (u) => { let i = 0; while (i < frames.length - 2 && frames[i + 1][0] <= u) i++; const [ua, ...a] = frames[i], [ub, ...b] = frames[i + 1], q = ub > ua ? Math.min(1, Math.max(0, (u - ua) / (ub - ua))) : 0; return a.map((x, j) => x + (b[j] - x) * q); };
  const keys = [];
  for (let k = 0; k * period - offset < end; k++) frames.forEach(([u, ...v], i) => { const t = k * period - offset + u * period - (i === frames.length - 1 ? 0.002 : 0); if (t > 1e-6 && t < end - 1e-6) keys.push([t, ...v]); });
  keys.sort((a, b) => a[0] - b[0]);
  const u0 = (offset % period) / period;
  keys.unshift([0, ...val(u0)]); keys.push([end, ...val(u0)]);
  track(clip, node, path, keys);
  return val(u0);
};
{
  const flow = g.node({ name: 'flow', t: [0, 0, 380] });
  // ---- the detector, underground: the outline's meshes again, small
  const fdet = g.node({ name: 'flow_det', parent: flow, t: [-8.2, 1.2, 0], s: 0.16 });
  for (const n of ['det_slabs', 'det_filters', 'det_edges', 'det_iron', 'det_cut', 'det_coil']) g.node({ name: `flow_${n}`, parent: fdet, mesh: g.json.nodes[g.id(n)].mesh, extras: NOSHADOW });
  // ---- the fibres up to the surface: a ribbon from the detector to the event builders' row
  const EB_END = F.eb[0] - 0.3;
  const fibre = (k) => { const o = (k - 3) * 0.04; return rounded([[-6.6 + o, 2.05, 0], [-6.6 + o, Y_S + 0.5 - o, 0], [EB_END, Y_S + 0.5 - o, 0]], 0.8 - o, 8); };   // seven, side by side
  const fib = new Geo();
  for (let k = 0; k < 7; k++) tube(fib, fibre(k), 0.011, [...STEEL, 0.85], 4);
  // the ground between them, a dashed line: the detector is about 100 m below the data centre
  dashed(fib, [-10.4, 4.0, 0], [-3.3, 4.0, 0], 0.012, [...STEEL, 0.5], 0.2, 0.16, 4);
  g.node({ name: 'fibres', parent: flow, mesh: mesh('fibres', fib, M.glow), extras: NOSHADOW });
  // light pulses along them: the whole detector's data, every crossing
  const pulseMesh = mesh('pulse', halo(new Geo(), [0, 0, 0], 0.075, BLUE, { shells: 4, core: 1, white: 0.8, seg: 8, rings: 5 }), M.glow);
  const NPUL = 14, T_FIB = 3.0;
  for (let k = 0; k < NPUL; k++) {
    const name = `pulse_${k}`;
    g.node({ name, parent: 'fibres', mesh: pulseMesh, extras: NOSHADOW });
    follow('readout', name, fibre((k * 3) % 7), T_FIB, (k / NPUL) * T_FIB, END_F);
  }
  // ---- cabinets: the event builders (their servers hold the first stage's graphics cards), the disk buffer, the
  // second stage's farm. A 19-inch cabinet 0.6 m wide, 1 m deep and 2 m high, open at the front, with what stands
  // in it: servers two units high, shelves of disks four units high. How many and which is this model's.
  const RW = 0.6, RD = 1.0, RH = 2.0, UNIT = 0.0445, PITCH = 0.65;
  const rackGeo = (kind, seed) => {
    const body = new Geo(), lights = new Geo(), rr = mulberry32(seed);
    const SHELL = [...GREY(0.19), 1], POST = [...GREY(0.34), 1], DARK = [...GREY(0.05), 1];
    body.box([-RW / 2 + 0.012, RH / 2, 0], [0.024, RH, RD], SHELL).box([RW / 2 - 0.012, RH / 2, 0], [0.024, RH, RD], SHELL);
    body.box([0, RH / 2, -RD / 2 + 0.012], [RW - 0.048, RH, 0.024], SHELL);
    body.box([0, RH - 0.02, 0.006], [RW - 0.048, 0.04, RD - 0.036], SHELL).box([0, 0.04, 0.006], [RW - 0.048, 0.08, RD - 0.036], SHELL);
    body.box([0, RH / 2, RD / 2 - 0.2], [RW - 0.05, RH - 0.12, 0.02], DARK);
    for (const sx of [-1, 1]) body.box([sx * (RW / 2 - 0.04), RH / 2, RD / 2 - 0.03], [0.03, RH - 0.12, 0.05], POST);
    const ZF = RD / 2 - 0.06, x0 = -RW / 2 + 0.06, W = RW - 0.12;
    const face = (ya, yb, col) => body.box([0, (ya + yb) / 2, ZF - 0.05], [W, yb - ya, 0.1], col);
    const quad = (xa, xb, ya, yb, col) => body.poly([[xa, ya, ZF + 0.015], [xb, ya, ZF + 0.015], [xb, yb, ZF + 0.015], [xa, yb, ZF + 0.015]], col);
    const led = (xa, xb, ya, yb, col) => lights.poly([[xa, ya, ZF + 0.03], [xb, ya, ZF + 0.03], [xb, yb, ZF + 0.03], [xa, yb, ZF + 0.03]], col);
    let y = 0.12;
    if (kind === 'disk') {
      // nine shelves of 24 disks; a strip of light under a disk in use (the light is a symbol: the lower shelves lit)
      for (let s = 0; s < 9; s++) {
        const ya = y + 0.008, yb = y + 4 * UNIT - 0.008, rh = (yb - ya) / 4, cw = W / 6;
        face(ya, yb, [...GREY(0.13), 1]);
        for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) {
          const xa = x0 + c * cw + 0.008, xb = x0 + (c + 1) * cw - 0.008, qa = ya + r * rh + 0.012, qb = ya + (r + 1) * rh - 0.004;
          quad(xa, xb, qa, qb, [...GREY(0.30 + 0.05 * rr()), 1]);
          const lit = s < 5 || (s === 5 && rr() < 0.55);
          if (lit) led(xa, xb, qa - 0.011, qa - 0.002, [...BLUE, 1]);
        }
        y += 4 * UNIT;
      }
    } else {
      // servers two units high: a grille, two bays, a status light (green: at work)
      const n = kind === 'gpu' ? 17 : 19;
      for (let s = 0; s < n; s++) {
        const ya = y + 0.006, yb = y + 2 * UNIT - 0.006;
        face(ya, yb, [...GREY(kind === 'gpu' ? 0.27 : 0.23), 1]);
        if (kind === 'gpu') {
          quad(x0 + 0.02, x0 + W * 0.62, ya + 0.014, yb - 0.014, [...GREY(0.09), 1]);
          for (let b = 0; b < 2; b++) quad(x0 + W * (0.67 + 0.13 * b), x0 + W * (0.78 + 0.13 * b), ya + 0.014, yb - 0.014, [...GREY(0.16), 1]);
          led(x0 + W - 0.03, x0 + W - 0.012, yb - 0.03, yb - 0.014, [...GREEN, 1]);
          if (rr() < 0.8) led(x0 + W - 0.03, x0 + W - 0.012, ya + 0.014, ya + 0.03, [...GREEN, 1]);
        } else {
          for (let b = 0; b < 2; b++) { const xa = x0 + 0.015 + b * (W / 2); quad(xa, xa + W / 2 - 0.07, ya + 0.012, yb - 0.012, [...GREY(0.10), 1]); led(xa + W / 2 - 0.055, xa + W / 2 - 0.035, ya + 0.02, ya + 0.036, rr() < 0.85 ? [...GREEN, 1] : [...GREY(0.2), 1]); }
        }
        y += 2 * UNIT;
      }
      if (kind === 'gpu') { face(y + 0.01, y + 2 * UNIT, [...GREY(0.15), 1]); for (let c = 0; c < 12; c++) quad(x0 + 0.02 + c * (W - 0.04) / 12, x0 + 0.02 + (c + 0.7) * (W - 0.04) / 12, y + 0.03, y + 0.06, [...GREY(0.04), 1]); }   // a patch panel: where the fibres end
    }
    return { body, lights };
  };
  const row = (name, parent, kind, seed, xs, z) => {
    const { body, lights } = rackGeo(kind, seed), tr = Float32Array.from(xs.flatMap((x) => [x, 0, z]));
    g.node({ name: `${name}_racks`, parent, mesh: mesh(`${name}_racks`, body, M.rack, false), extras: NOSHADOW, instances: { translation: tr } });
    g.node({ name: `${name}_lights`, parent, mesh: mesh(`${name}_lights`, lights, M.solid), extras: NOSHADOW, instances: { translation: tr } });
  };
  const eb = g.node({ name: 'eb', parent: flow, t: [0, Y_S - RH / 2, 0] });
  const EB_X = Array.from({ length: 4 }, (_, k) => F.eb[0] + k * PITCH);
  row('eb', eb, 'gpu', 21, EB_X, 0);
  // ---- the planes: the core's filter plane, a faint pane, brighter just inside its edge, and a thin rim
  const PS = 1.6;                                           // half its side
  const mkPlane = (name, x) => {
    const n = g.node({ name, parent: flow, t: [x, Y_S, 0] });
    const pane = new Geo(), IN = PS - 0.3, cI = [...RIM, 0.075], cO = [...RIM, 0.3], P = (y, z) => [0, y, z];
    pane.poly([P(-IN, -IN), P(-IN, IN), P(IN, IN), P(IN, -IN)], cI);
    for (const [a, b] of [[[-1, -1], [-1, 1]], [[-1, 1], [1, 1]], [[1, 1], [1, -1]], [[1, -1], [-1, -1]]])
      pane.poly([P(a[0] * IN, a[1] * IN), P(b[0] * IN, b[1] * IN), P(b[0] * PS, b[1] * PS), P(a[0] * PS, a[1] * PS)], [cI, cI, cO, cO]);
    const rim = new Geo();
    for (const s of [-1, 1]) rim.box([0, s * PS, 0], [0.024, 0.024, 2 * PS + 0.024], [...RIM, 1]).box([0, 0, s * PS], [0.024, 2 * PS, 0.024], [...RIM, 1]);
    g.node({ name: `${name}_pane`, parent: n, mesh: mesh(`${name}_pane`, pane, M.glow), extras: NOSHADOW });
    g.node({ name: `${name}_rim`, parent: n, mesh: mesh(`${name}_rim`, rim, M.glow), extras: NOSHADOW });
    // the dust of the events that end here: specks that sink down the pane and thin out. What has settled at its
    // foot stays; six clouds of it fall in turn while the stream runs.
    const rd = mulberry32((x * 100) | 0);
    const speck = (geo, y, z, s, a) => geo.poly([[-0.035, y - s, z - s], [-0.035, y - s, z + s], [-0.035, y + s, z + s], [-0.035, y + s, z - s]], [...BLUE, a]);
    const gauss = () => (rd() + rd() + rd() - 1.5) / 1.5;
    const pile = new Geo();
    for (let k = 0; k < 150; k++) { const u = rd() ** 1.8; speck(pile, -PS + 0.06 + 0.5 * u, 1.15 * gauss() * (1 - 0.5 * u), 0.008 + 0.01 * rd(), 0.75 * (1 - 0.7 * u)); }
    g.node({ name: `${name}_dust`, parent: n, mesh: mesh(`${name}_dust`, pile, M.glow), extras: NOSHADOW });
    const NF = 6;
    for (let k = 0; k < NF; k++) {
      const cloud = new Geo();
      for (let j = 0; j < 46; j++) speck(cloud, 0.3 * gauss(), 0.42 * gauss(), 0.008 + 0.012 * rd(), 0.9);
      const nm = `${name}_fall_${k}`, off = (k / NF) * END_F;
      const t0 = periodic('stream', nm, 'translation', [[0, 0, 0, 0], [0.25, 0, -0.2, 0], [0.6, 0, -0.75, 0], [1, 0, -1.4, 0]], END_F, off, END_F);
      const s0 = periodic('stream', nm, 'scale', [[0, 1, 0.1, 0.1], [0.06, 1, 1, 1], [0.5, 1, 1.05, 1.5], [0.85, 1, 0.8, 2.0], [1, 1, 0.02, 2.2]], END_F, off, END_F);
      g.node({ name: nm, parent: n, t: t0, s: s0, mesh: mesh(nm, cloud, M.glow), extras: NOSHADOW });
    }
    return n;
  };
  mkPlane('hlt1', F.p1); mkPlane('hlt2', F.p2);
  // ---- the disk buffer: three cabinets of disk shelves
  const buffer = g.node({ name: 'buffer', parent: flow, t: [0, Y_S - RH / 2, 0] });
  const BUF_X = [0, 1, 2].map((k) => (F.b0 + F.b1) / 2 + (k - 1) * PITCH);
  row('buffer', buffer, 'disk', 22, BUF_X, 0);
  // ---- the second stage's farm: a row of cabinets of CPU servers behind its plane
  const farm = g.node({ name: 'farm', parent: flow, t: [0, Y_S - RH / 2, 0] });
  const FARM_Z = -(PS + 0.25 + RD / 2), FARM_X = Array.from({ length: 8 }, (_, k) => F.p2 + (k - 3.5) * PITCH);
  row('farm', farm, 'cpu', 23, FARM_X, FARM_Z);
  // ---- alignment and calibration: selected events go up from the buffer to a small picture of what is done with
  // them (planes shifted until their hits lie on one straight track), and the result goes on to the second stage
  const cal = g.node({ name: 'calib', parent: flow });
  const BX = (F.b0 + F.b1) / 2, CY = Y_S + 2.7, BW = 2.1, BH = 0.95, BD = 0.6;
  const UP = [[BX, Y_S + RH / 2 + 0.04, 0], [BX, CY - BH / 2, 0]], OUT = rounded([[BX + BW / 2, CY, 0], [F.p2, CY, 0], [F.p2, Y_S + PS + 0.1, 0]], 0.7, 8);
  { const lines = new Geo();
    tube(lines, [UP[0], v3.add(UP[1], [0, -0.16, 0])], 0.018, [...GREEN, 0.95], 5); tube(lines, [...OUT.slice(0, -1), v3.add(OUT.at(-1), [0, 0.16, 0])], 0.018, [...GREEN, 0.95], 5);
    arrow(lines, v3.add(UP[1], [0, -0.2, 0]), [0, 1, 0], [1, 0, 0], 0.2, 0, 0.16, 0.2, [...GREEN, 1]);
    arrow(lines, v3.add(OUT.at(-1), [0, 0.2, 0]), [0, -1, 0], [1, 0, 0], 0.2, 0, 0.16, 0.2, [...GREEN, 1]);
    ghost(lines, [BX, CY, 0], [BW, BH, BD], linRgb(0.16, 0.42, 0.30), 0.1);
    boxEdges(lines, [BX, CY, 0], [BW, BH, BD], 0.018, [...GREEN, 0.95]);
    tube(lines, [[BX - 0.92, CY - 0.1, 0], [BX + 0.92, CY + 0.1, 0]], 0.009, [...PALE, 0.95], 5);       // a track
    g.node({ name: 'calib_loop', parent: cal, mesh: mesh('calib_loop', lines, M.glow), extras: NOSHADOW });
    const SHIFT = [0.13, -0.1, 0.07, -0.14, 0.1];
    SHIFT.forEach((dy, k) => {
      const px = BX + (k - 2) * 0.36, hy = ((px - BX) / 0.92) * 0.1, plate = new Geo();
      plate.poly([[0, -0.26, -0.2], [0, 0.26, -0.2], [0, 0.26, 0.2], [0, -0.26, 0.2]], [...STEEL, 0.4]);
      for (const s of [-1, 1]) plate.box([0, s * 0.26, 0], [0.012, 0.012, 0.412], [...STEEL, 1]).box([0, 0, s * 0.2], [0.012, 0.52, 0.012], [...STEEL, 1]);
      plate.box([0, hy, 0], [0.03, 0.05, 0.05], [...WHITE, 1]);                                     // its hit
      const nm = `calib_plate_${k}`;
      g.node({ name: nm, parent: cal, t: [px, CY, 0], mesh: mesh(nm, plate, M.glow), extras: NOSHADOW });
      periodic('calibration', nm, 'translation', [[0, px, CY + dy, 0], [0.2, px, CY + dy, 0], [0.32, px, CY + dy * 0.5, 0], [0.45, px, CY, 0], [0.9, px, CY, 0], [1, px, CY + dy, 0]], END_F, 0, END_F);
    });
    const dot = mesh('calib_dot', halo(new Geo(), [0, 0, 0], 0.1, GREEN, { shells: 4, core: 1, white: 0.5, seg: 8, rings: 5 }), M.glow);
    for (let k = 0; k < 4; k++) {
      const name = `calib_dot_${k}`; g.node({ name, parent: cal, mesh: dot, extras: NOSHADOW });
      follow('calibration', name, k % 2 ? UP : OUT, END_F / 2, (k >> 1) * (END_F / 4), END_F);
    }
  }
  // ---- storage: the core's store, a light an event, in rows; three groups for the three kinds of output, as
  // wide as their shares of the events in the design (68, 26 and 6 %: 11, 4 and 1 of 16 columns)
  const store = g.node({ name: 'store', parent: flow, t: [F.sx + 0.4, Y_S, 0] });
  { const cells = new Geo(), lit = new Geo(), rs = mulberry32(77), CP = 0.17, ROWS = 16, GAP = 0.24;
    const groups = [['turbo', 11], ['full', 4], ['turcal', 1]], width = 16 * CP + 2 * GAP;
    let z = -width / 2;
    const disc = (geo, y, zz, r, col) => geo.poly(Array.from({ length: 8 }, (_, k) => [0, y + r * Math.sin((k / 8) * TAU + TAU / 16), zz + r * Math.cos((k / 8) * TAU + TAU / 16)]), col);
    for (const [n, cols] of groups) {
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < cols; c++) {
        const y = (r - (ROWS - 1) / 2) * CP, zz = z + (c + 0.5) * CP, full = r < 10 || (r === 10 && rs() < 0.5);
        if (full) { disc(lit, y, zz, 0.062, [...BLUE, 0.8]); disc(lit, y, zz, 0.045, [...(rs() < 0.25 ? WHITE : PALE), 1]); } else disc(cells, y, zz, 0.03, [...STEEL, 0.45]);
      }
      empty(`label_store_${n}`, store, [0, (ROWS / 2) * CP + 0.12, z + (cols * CP) / 2]);
      z += cols * CP + GAP;
    }
    g.node({ name: 'store_cells', parent: store, mesh: mesh('store_cells', cells, M.glow), extras: NOSHADOW });
    g.node({ name: 'store_lit', parent: store, mesh: mesh('store_lit', lit, M.glow), extras: NOSHADOW });
  }

  // ---- the packets: an event each, the core's small cluster of tracks
  const oursIn = (p, len, r) => { for (const dg of EX.daughters) tube(p, [[0, 0, 0], v3.mul(v3.norm(toScene(dg.d)), len).map((v, i) => (i ? v * 5 : v))], r, [...(dg.name === 'k_plus' ? ROSE : AMBER), 1], 5); return p; };
  const packetGeo = (col, n, len, spread, seed, ours = false) => {
    const p = new Geo(), rp = mulberry32(seed);
    p.sphere([0, 0, 0], 0.032, 8, 5, [...WHITE, 1]);
    for (let k = 0; k < n; k++) { const th = spread * rp() ** 0.7, ph = TAU * rp(), d = [Math.cos(th), Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph)]; tube(p, [[0, 0, 0], v3.mul(d, len * (0.6 + 0.4 * rp()))], 0.007, (u) => [...col, 0.95 * (1 - 0.7 * u)], 4); }
    if (ours) oursIn(p, len * 1.15, 0.017);
    return p;
  };
  const pkt = mesh('packet', packetGeo(BLUE, 7, 0.26, 0.5, 11), M.glow);
  const kept = mesh('packet_kept', packetGeo(PALE, 7, 0.26, 0.5, 12), M.glow);
  const ours = mesh('packet_ours', packetGeo(PALE, 7, 0.26, 0.5, 13, true), M.glow);
  const turbo = mesh('packet_turbo', oursIn(new Geo().sphere([0, 0, 0], 0.032, 8, 5, [...WHITE, 1]), 0.3, 0.017), M.glow);
  const jit = mulberry32(5);
  const lane = () => [0, (jit() - 0.5) * 0.7, (jit() - 0.5) * 0.9];
  // stream 1: from the event builders to the first plane, ten a second as drawn; all end on the plane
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
  keptPath(F.s0, F.b0 - 0.05, 0, 'k1_ours', ours, s1, 'stream');
  keptPath(F.s0, F.b0 - 0.05, 1, 'k1_1', kept, s1, 'stream');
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
  const strip = g.node({ name: 'strip', parent: flow, t: [F.sx - 1.5, Y_S + 2.55, 0], s: 2.6 });
  { const whole = new Geo(), rs = mulberry32(31);
    for (let k = 0; k < 26; k++) { const th = 0.6 * rs() ** 0.7, ph = TAU * rs(), d = [Math.cos(th), Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph)]; tube(whole, [[0, 0, 0], v3.mul(d, 0.3 + 0.25 * rs())], 0.005, (u) => [...PALE, 0.9 * (1 - 0.6 * u)], 5); }
    for (let k = 0; k < 90; k++) { const d = v3.norm([0.6 + rs(), (rs() - 0.5) * 1.4, (rs() - 0.5) * 1.4]); whole.box(v3.mul(d, 0.12 + 0.45 * rs()), [0.011, 0.011, 0.011], [...BLUE, 0.9]); }
    g.node({ name: 'strip_rest', parent: strip, mesh: mesh('strip_rest', whole, M.glow), extras: NOSHADOW });
    g.node({ name: 'strip_ours', parent: strip, mesh: turbo, extras: NOSHADOW });
    const END_S = 5.0;
    track('to_turbo', 'strip_rest', 'scale', [[0, 1, 1, 1], [1.6, 1, 1, 1], [2.6, 0.001, 0.001, 0.001], [4.4, 0.001, 0.001, 0.001], [END_S, 1, 1, 1]]);
    empty('label_strip_ours', strip, [0.3, 0.07, 0]);
    empty('label_strip_rest', strip, [0.38, -0.2, 0.1]);
  }

  empty('label_f_det', flow, [-6.9, 2.15, 0]);
  empty('label_f_fibres', flow, [-6.6, 3.3, 0]);
  empty('label_f_surface', flow, [-9.6, 4.0, 0]);
  empty('label_f_eb', flow, [(F.eb[0] + F.eb[1]) / 2, Y_S + RH / 2, RD / 2]);
  empty('label_f_hlt1', 'hlt1', [0, PS, 0]);
  empty('label_f_hlt2', 'hlt2', [0, PS, 0]);
  empty('label_f_buffer', flow, [BX, Y_S + RH / 2, RD / 2]);
  empty('label_f_farm', flow, [FARM_X[5], Y_S + RH / 2, FARM_Z + RD / 2]);
  empty('label_f_calib', flow, [BX, CY + BH / 2, 0]);
  empty('label_f_store', 'store', [0, -1.45, 0]);
  empty('label_f_in1', flow, [(F.s0 + F.p1) / 2 - 0.4, Y_S - 0.6, 0]);
  empty('label_f_out1', flow, [(F.p1 + F.b0) / 2, Y_S - 0.4, 0]);
  empty('label_f_out2', flow, [(F.p2 + F.sx) / 2, Y_S - 0.4, 0]);
  empty('label_f_dust1', 'hlt1', [-0.035, -1.3, 0.25]);
  empty('label_f_dust2', 'hlt2', [-0.035, -1.3, 0.25]);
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
