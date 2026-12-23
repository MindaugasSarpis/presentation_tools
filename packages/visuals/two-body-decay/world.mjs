// The escape of two-body-decay's scene spec (scene.yaml, part `world`, form gltf-builder): everything the explainer
// draws. Pieces, each under its own node at the origin (a step shows only its own, so they may overlap):
//
//   carts    two carts on a rail pushed apart by a spring, 1 kg and 2 kg, in metres at life size (clip carts_push)
//   fly      a B0 at rest falling into K+ and pi- (clip b_decays)
//   rest     the same decay's momenta as arrows, to scale (1 m of scene a GeV/c)
//   energy   each daughter's energy as the long side of a right triangle (pc and mc² the short sides), and the
//            parent's mass shared between the two energies as bars, to scale (1 m a GeV)
//   compare  three decays at rest, their momenta to the same scale as `rest`
//   iso      many B0 -> K+ pi- decays at rest, the arrows in every direction (computed, seeded; clips iso_fill, iso_turn)
//   lab      one decay of a moving B0, its momentum and the daughters' as arrows, to scale (0.05 m a GeV/c)
//   det      the same decay as a detector records it: the collision point, the B0's unseen flight to its mean
//            distance, the two tracks, a few tracks from the collision, planes that hint at a tracking detector
//   minv     four computed B0 decays at different momenta and directions, their daughters' momenta to scale
//   jpsi     a J/psi at rest falling into mu+ mu- (clip jpsi_decays), the arrows to scale
//   peak     the invariant mass of a computed sample of muon pairs: a stacked histogram (clip peak_fill)
//   ee       a J/psi at rest falling into e+ e- (clip ee_decays), the arrows to scale
//   higgs    a Higgs boson at rest falling into two photons (clip h_decays), the arrows to scale (0.04 m a GeV/c)
//
// Every number is computed in lib/kinematics.mjs from the PDG 2026 masses (exact two-body formulas and Lorentz
// boosts). What is this model's own (facts.md, "Choices"): the colours, the sizes of the spheres (they grow with the
// cube root of the mass and are not to scale), every scale of arrows, the directions of the decays drawn, the B0's
// direction in `lab` and `det` and the kaon's angle in its frame, the planes of `det` and their spacing, the prompt
// tracks, the sample sizes, the seeds, the spread of the J/psi momenta in the peak's sample, the cart masses and
// speeds, and the time everything takes.
//
// Light. Scienced's stage has no bloom: everything is unlit (KHR_materials_unlit), a glow is alpha-blended shells.
// Nothing casts a shadow.
//
//   build(g, ctx) → { clips, anchors, stats }
import { createHash } from 'node:crypto';
import { Geo, v3, quat, linRgb, TAU } from '../lib/scienced/shapes.mjs';
import { MASS, pstar, estar, decay, invariantMass, meanFlight, mulberry32, isotropic, gauss } from './lib/kinematics.mjs';

const rad = (d) => (d * Math.PI) / 180;
const GeV = 1000;

// ---------------------------------------------------------------- the decays drawn (the model's choices)
/**
 * `lab` and `det`: the B0's lab momentum, MeV/c (LHCb's review: "an expected average B-meson momentum of around
 * 100 GeV"), its angle to the beam in `det`, and the kaon's angle to the B0's flight in the B0's own frame.
 */
export const LAB = Object.freeze({ P: 100 * GeV, beamDeg: 10, thetaStarDeg: 50 });
/** `minv`: for each of four decays the B0's momentum (MeV/c), its direction (degrees in the picture's plane, up from +x), and the kaon's direction in the B0's frame (degrees from the B0's flight, in the same plane, tilted 20° out of it). */
export const MINV = Object.freeze({ P: [0, 20 * GeV, 50 * GeV, 120 * GeV], dirDeg: [0, 28, 6, -16], thetaStarDeg: [35, 70, 110, 140], tiltDeg: 20 });
/**
 * `peak`: the J/psi decays (momenta uniform in pMin..pMax, within `cone` rad of one axis, decays isotropic), each muon's
 * momentum measured with LHCb's relative resolution (about 0.5 % below 20 GeV/c, about 0.8 % near 100 GeV/c: taken
 * as linear between, flat outside), its direction exact; random pairs: a mu+ of one decay with the mu- of `mixed`
 * others. The window and the bins of the histogram, MeV/c².
 */
export const PEAK = Object.freeze({ seed: 1974, decays: 4000, pMin: 20 * GeV, pMax: 100 * GeV, cone: 0.25, mixed: 30, lo: 2950, hi: 3250, bin: 5 });
export const resolution = (p) => 0.005 + 0.003 * Math.min(1, Math.max(0, (p - 20 * GeV) / (80 * GeV)));
/** `det`: 0.1 m of scene a millimetre (mmPerScene millimetres a metre), the planes' places along the beam (mm), their half size, the prompt tracks and their seed. */
export const DET = Object.freeze({ mmPerScene: 10, planes: [20, 35, 50, 65, 80], half: 26, prompt: 7, seed: 31 });

/** `carts`: kg and m/s; mA vA = mB vB = 0.6 kg m/s. */
export const CARTS = Object.freeze({ mA: 1, mB: 2, vA: 0.6, vB: 0.3 });
/** `iso`: the decays drawn, their seed, and the groups that appear one after another. */
export const ISO = Object.freeze({ seed: 2026, decays: 240, groups: 8 });

/** The decay of `lab` and `det`: the B0 along +x, the kaon at thetaStar from +x in the x-y plane of the B0's rest frame. */
export function labDecay() {
  const t = rad(LAB.thetaStarDeg);
  return decay(MASS.B0, MASS['K+'], MASS['pi+'], [LAB.P, 0, 0], [Math.cos(t), Math.sin(t), 0]);
}
/** The decays of `minv`: [{ P, dir, u, lab: [kaon, pion] 4-vectors, m }]. */
export function minvDecays() {
  return MINV.P.map((P, i) => {
    const a = rad(MINV.dirDeg[i]), Pv = [P * Math.cos(a), P * Math.sin(a), 0];
    const t = a + rad(MINV.thetaStarDeg[i]), w = rad(MINV.tiltDeg);
    const u = [Math.cos(t) * Math.cos(w), Math.sin(t) * Math.cos(w), Math.sin(w)];
    const d = decay(MASS.B0, MASS['K+'], MASS['pi+'], Pv, u);
    return { P, dir: MINV.dirDeg[i], u, lab: d.lab, m: invariantMass(d.lab[0].slice(1), MASS['K+'], d.lab[1].slice(1), MASS['pi+']) };
  });
}
/** The peak's sample: muon pairs from one J/psi and random pairs, their masses (MeV/c²) after the momenta's errors; histograms. */
export function peakSample() {
  const rnd = mulberry32(PEAK.seed), m = MASS.mu, M = MASS['J/psi'];
  const plus = [], minus = [];
  for (let i = 0; i < PEAK.decays; i++) {
    const P = PEAK.pMin + (PEAK.pMax - PEAK.pMin) * rnd();
    const th = PEAK.cone * Math.sqrt(rnd()), ph = TAU * rnd();
    const Pv = [P * Math.sin(th) * Math.cos(ph), P * Math.sin(th) * Math.sin(ph), P * Math.cos(th)];
    const d = decay(M, m, m, Pv, isotropic(rnd));
    const meas = d.lab.map((q) => { const p = Math.hypot(q[1], q[2], q[3]), k = 1 + resolution(p) * gauss(rnd); return [q[1] * k, q[2] * k, q[3] * k]; });
    plus.push(meas[0]); minus.push(meas[1]);
  }
  const signal = plus.map((p, i) => invariantMass(p, m, minus[i], m));
  const random = [];
  for (let k = 1; k <= PEAK.mixed; k++) for (let i = 0; i < plus.length; i++) random.push(invariantMass(plus[i], m, minus[(i + k * 997) % plus.length], m));
  const nb = Math.round((PEAK.hi - PEAK.lo) / PEAK.bin);
  const hist = (xs) => { const h = new Array(nb).fill(0); for (const x of xs) { const b = Math.floor((x - PEAK.lo) / PEAK.bin); if (b >= 0 && b < nb) h[b]++; } return h; };
  return { signal, random, hs: hist(signal), hr: hist(random), nb };
}

export async function build(g) {
const anchors = [];
const NOSHADOW = { castShadow: false };

// ---------------------------------------------------------------- colours (sRGB → linear) and materials
const C = {
  B0: linRgb(0.66, 0.50, 1.0), K: linRgb(1.0, 0.56, 0.16), pi: linRgb(0.22, 0.66, 1.0), K0: linRgb(1.0, 0.80, 0.25),
  jpsi: linRgb(0.25, 0.86, 0.50), Dstar: linRgb(1.0, 0.42, 0.60), D0: linRgb(0.16, 0.82, 0.76), mu: linRgb(0.95, 0.38, 0.86),
  e: linRgb(0.74, 0.94, 0.26), gamma: linRgb(1.0, 0.86, 0.22), H: linRgb(1.0, 0.36, 0.34),
  grey: linRgb(0.55, 0.58, 0.63), dim: linRgb(0.38, 0.41, 0.46), steel: linRgb(0.60, 0.65, 0.72), brass: linRgb(0.86, 0.66, 0.30),
  wheel: linRgb(0.30, 0.31, 0.34), spring: linRgb(0.72, 0.75, 0.80), random: linRgb(0.42, 0.47, 0.56),
};
const unlit = (name, more = {}) => g.material({
  name, pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: 1 },
  extensions: { KHR_materials_unlit: {} }, ...more,
});
const BLEND = { alphaMode: 'BLEND' }, BOTH = { doubleSided: true };
const M = { solid: unlit('solid', BOTH), glow: unlit('glow', { ...BLEND, ...BOTH }) };
const mesh = (name, geo, material = M.solid) => g.mesh(name, [{ geo: geo.out({ unlit: true }), material }]);
const put = (name, parent, geo, { t, r, s, material } = {}) => g.node({ name, parent, t, r, s, mesh: mesh(name, geo, material), extras: NOSHADOW });
const empty = (name, parent, t) => { anchors.push(name); return g.node({ name, parent, t }); };
const rgba = (c, a = 1) => [c[0], c[1], c[2], a];
const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k, 1];

// ---------------------------------------------------------------- shapes
/** An arrow from a to b: a shaft of radius r and a cone (its length at most 0.45 of the arrow's). */
function arrow(geo, a, b, r, col) {
  const d = v3.sub(b, a), L = v3.len(d);
  if (L === 0) return geo;
  const hl = Math.min(9 * r, 0.45 * L), hr = Math.min(3.2 * r, hl * 0.36), q = quat.fromX(v3.norm(d));
  const part = new Geo().tubeX(0, L - hl, Math.min(r, hr * 0.5), Math.min(r, hr * 0.5), 10, rgba(col), rgba(col), true).tubeX(L - hl, L, hr, 0, 16, rgba(col), rgba(col), true);
  return geo.merge(part.rotate(q).translate(a));
}
/** A thin line from a to b (a tube of radius r). */
const line = (geo, a, b, r, col, seg = 6) => {
  const d = v3.sub(b, a), L = v3.len(d);
  return geo.merge(new Geo().tubeX(0, L, r, r, seg, rgba(col), rgba(col)).rotate(quat.fromX(v3.norm(d))).translate(a));
};
/** A dashed line from a to b. */
const dashed = (geo, a, b, r, col, dash, gap) => {
  const L = v3.len(v3.sub(b, a));
  for (let s = 0; s < L; s += dash + gap) line(geo, v3.lerp(a, b, s / L), v3.lerp(a, b, Math.min(L, s + dash) / L), r, col);
  return geo;
};
/** A particle: a bright core and a soft glow round it. */
const ball = (core, glow, c, r, col) => { core.sphere(c, r, 18, 12, rgba(v3.lerp(col, [1, 1, 1], 0.18))); glow.glow(c, r * 2.3, col, { shells: 4, seg: 16, rings: 8, core: 0.55, edge: 0.05, white: 0.2 }); };
/** The radius of a particle's sphere, m: it grows with the cube root of the mass (not to scale; massless ones get the smallest). */
const radiusOf = (m, k = 1) => k * Math.max(0.055, 0.085 * Math.cbrt(Math.max(m, 1) / MASS['pi+']));
/** A wavy line (a photon) from a to b, in the plane spanned by the line and `side`. */
const wave = (geo, a, b, amp, waves, r, col, side = [0, 1, 0]) => {
  const d = v3.sub(b, a), u = v3.norm(d), n = v3.norm(v3.sub(side, v3.mul(u, v3.dot(side, u))));
  const N = Math.max(16, Math.round(waves * 14)), pts = [];
  for (let k = 0; k <= N; k++) { const s = k / N, env = Math.min(1, s * 6, (1 - s) * 6); pts.push(v3.add(v3.add(a, v3.mul(d, s)), v3.mul(n, amp * env * Math.sin(TAU * waves * s)))); }
  for (let k = 0; k < N; k++) line(geo, pts[k], pts[k + 1], r, col, 5);
  return geo;
};
/** A scale bar of `len` metres along +x from `at`, with end ticks. */
const scaleBar = (geo, at, len, col, r = 0.012) => {
  line(geo, at, v3.add(at, [len, 0, 0]), r, col);
  for (const x of [0, len]) line(geo, v3.add(at, [x, -0.06, 0]), v3.add(at, [x, 0.06, 0]), r, col);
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
/** Shown (scale 1) in the given intervals, gone (scale 0) otherwise; `end` is the clip's length. */
const onOff = (clip, node, intervals, end) => {
  const on = [1, 1, 1], off = [0, 0, 0];
  const keys = [[0, ...(intervals.length && intervals[0][0] <= 0 ? on : off)]];
  for (const [a, b] of intervals) { if (a > 0) keys.push([a, ...on]); if (b < end) keys.push([b, ...off]); }
  keys.push([end, ...(intervals.length && intervals[intervals.length - 1][1] >= end ? on : off)]);
  track(clip, node, 'scale', keys, true);
};

// ---------------------------------------------------------------- a decay at rest, animated, and its arrows to scale
/**
 * The piece `name`: the parent sits, vanishes in a flash, the daughters fly out back to back at their speeds (β = p/E;
 * the faster reaches `reach` m) drawing trails, and go; the clip `clip` lasts T s and repeats.
 */
function decayAtRest(name, { M: Mp, m1, m2, cP, c1, c2, dir, clip, reach = 2.9, T = 4.4, photon = false }) {
  const node = g.node({ name });
  const p = pstar(Mp, m1, m2), E1 = (Mp * Mp + m1 * m1 - m2 * m2) / (2 * Mp), b1 = p / E1, b2 = p / (Mp - E1), bmax = Math.max(b1, b2);
  const u = v3.norm(dir);
  { const core = new Geo(), glow = new Geo(); ball(core, glow, [0, 0, 0], radiusOf(Mp), cP);
    g.node({ name: `${name}_parent`, parent: node });
    put(`${name}_parent_core`, `${name}_parent`, core); put(`${name}_parent_glow`, `${name}_parent`, glow, { material: M.glow }); }
  const t0 = 1.1, t1 = t0 + 1.9, t2 = T - 0.5;
  onOff(clip, `${name}_parent`, [[0, t0]], T);
  { const f = new Geo().glow([0, 0, 0], radiusOf(Mp) * 3, v3.lerp(cP, [1, 1, 1], 0.4), { shells: 5, seg: 18, rings: 10, core: 0.7, edge: 0.04, white: 0.6 });
    g.node({ name: `${name}_flash`, parent: node, s: 0, mesh: mesh(`${name}_flash`, f, M.glow), extras: NOSHADOW });
    track(clip, `${name}_flash`, 'scale', [[0, 0, 0, 0], [t0 - 0.001, 0, 0, 0], [t0, 0.4, 0.4, 0.4], [t0 + 0.12, 1.1, 1.1, 1.1], [t0 + 0.45, 0, 0, 0], [T, 0, 0, 0]]); }
  for (const [k, m, c, beta, sgn] of [['a', m1, c1, b1, 1], ['b', m2, c2, b2, -1]]) {
    const len = reach * beta / bmax, far = v3.mul(u, sgn * len);
    const core = new Geo(), glow = new Geo(); ball(core, glow, [0, 0, 0], radiusOf(m), c);
    g.node({ name: `${name}_${k}`, parent: node, s: 0 });
    put(`${name}_${k}_core`, `${name}_${k}`, core); put(`${name}_${k}_glow`, `${name}_${k}`, glow, { material: M.glow });
    track(clip, `${name}_${k}`, 'translation', [[0, 0, 0, 0], [t0, 0, 0, 0], [t1, ...far], [T, ...far]]);
    onOff(clip, `${name}_${k}`, [[t0, t2]], T);
    const tr = new Geo();
    if (photon) wave(tr, [0, 0, 0], [1, 0, 0], 0.07, 6, 0.012, c); else line(tr, [0, 0, 0], [1, 0, 0], 0.014, v3.mul(c, 0.8), 8);
    // the trail: a unit line scaled along the flight as the daughter flies (the wave's height scales with its length)
    g.node({ name: `${name}_${k}_trail`, parent: node, r: quat.fromX(v3.mul(u, sgn)), s: [len, 1, 1], mesh: mesh(`${name}_${k}_trail`, tr), extras: NOSHADOW });
    track(clip, `${name}_${k}_trail`, 'scale', [[0, 0, 0, 0], [t0, 0.001, 0, 0], [t0 + 0.001, 0.001, 1, 1], [t1, len, 1, 1], [t2, len, 1, 1], [t2 + 0.001, 0, 0, 0], [T, 0, 0, 0]]);
  }
  empty(`label_${name}_parent`, node, [0, radiusOf(Mp) + 0.25, 0]);
  empty(`label_${name}_a`, node, v3.add(v3.mul(u, reach * b1 / bmax * 0.8), [0, 0.32, 0]));
  empty(`label_${name}_b`, node, v3.add(v3.mul(u, -reach * b2 / bmax * 0.8), [0, 0.32, 0]));
  return { node, p };
}
/** The pair's momenta as arrows from the origin, to scale (S metres a MeV/c), the daughters' spheres at the tips. */
function arrowsAtRest(name, parentNode, { M: Mp, m1, m2, c1, c2, dir, S, r = 0.035, balls = true, cP = null, photon = false }) {
  const node = g.node({ name, parent: parentNode });
  const p = pstar(Mp, m1, m2), u = v3.norm(dir), a = v3.mul(u, p * S), b = v3.mul(u, -p * S);
  const geo = new Geo(), core = new Geo(), glow = new Geo();
  if (photon) { wave(geo, [0, 0, 0], v3.mul(a, 0.86), 0.07, 7, r * 0.4, c1); wave(geo, [0, 0, 0], v3.mul(b, 0.86), 0.07, 7, r * 0.4, c2); }
  else { arrow(geo, [0, 0, 0], a, r, c1); arrow(geo, [0, 0, 0], b, r, c2); }
  if (photon) { arrow(geo, v3.mul(a, 0.8), a, r, c1); arrow(geo, v3.mul(b, 0.8), b, r, c2); }
  if (balls) { ball(core, glow, a, radiusOf(m1, 0.8), c1); ball(core, glow, b, radiusOf(m2, 0.8), c2); }
  if (cP) { const pc = new Geo(); pc.glow([0, 0, 0], radiusOf(Mp) * 1.4, cP, { shells: 4, seg: 16, rings: 8, core: 0.3, edge: 0.03, white: 0 }); put(`${name}_ghost`, name, pc, { material: M.glow }); }
  put(`${name}_arrows`, name, geo);
  if (balls) { put(`${name}_core`, name, core); put(`${name}_glow`, name, glow, { material: M.glow }); }
  return { node, p, a, b };
}

// ================================================================ carts: momentum before and after, in ordinary mechanics
{
  const node = g.node({ name: 'carts' });
  const { mA, mB, vA, vB } = CARTS;
  const W = 0.24, Hc = 0.07, D = 0.12, wr = 0.022, y0 = wr * 2;        // a cart: its body, its wheels
  const cart = (key, x, load) => {
    const geo = new Geo();
    geo.box([0, y0 + Hc / 2, 0], [W, Hc, D], (p) => shade(C.steel, p[1] > y0 + Hc * 0.99 ? 1 : 0.62));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      geo.merge(new Geo().tubeX(-0.01, 0.01, wr, wr, 16, rgba(C.wheel), rgba(C.wheel), true).rotate(quat.axis([0, 1, 0], Math.PI / 2)).translate([sx * W * 0.32, wr, sz * (D / 2 + 0.006)]));
    }
    if (load) geo.box([0, y0 + Hc + 0.03, 0], [W * 0.62, 0.06, D * 0.8], (p) => shade(C.brass, p[1] > y0 + Hc + 0.059 ? 1 : 0.7));
    g.node({ name: `cart_${key}`, parent: node, t: [x, 0, 0] });
    put(`cart_${key}_body`, `cart_${key}`, geo);
  };
  const xA = -(W / 2 + 0.05), xB = W / 2 + 0.05;
  cart('a', xA, false); cart('b', xB, true);
  { const r = new Geo(); for (const z of [-0.035, 0.035]) line(r, [-2.1, -0.004, z], [1.5, -0.004, z], 0.004, C.dim); put('rail', node, r); }
  // the spring on cart a's right side: held at 0.1 m between the carts, then at its own length, 0.18 m
  { const s = new Geo(), turns = 7, N = turns * 24, Rs = 0.022, pts = [];
    for (let k = 0; k <= N; k++) { const a = (k / N) * turns * TAU; pts.push([k / N, Rs * Math.cos(a), Rs * Math.sin(a)]); }
    for (let k = 0; k < N; k++) line(s, pts[k], pts[k + 1], 0.0035, C.spring, 5);
    g.node({ name: 'spring', parent: 'cart_a', t: [W / 2, y0 + Hc / 2, 0], s: [0.1, 1, 1], mesh: mesh('spring', s), extras: NOSHADOW }); }
  // the momentum arrows, 1 m of scene a kg m/s, shown once the carts move
  { const a = new Geo(), b = new Geo(), yA = y0 + Hc + 0.08, yB = y0 + Hc + 0.14;
    arrow(a, [0, yA, 0], [-mA * vA, yA, 0], 0.011, C.pi); arrow(b, [0, yB, 0], [mB * vB, yB, 0], 0.011, C.K);
    g.node({ name: 'cart_a_p', parent: 'cart_a', s: 0, mesh: mesh('cart_a_p', a), extras: NOSHADOW });
    g.node({ name: 'cart_b_p', parent: 'cart_b', s: 0, mesh: mesh('cart_b_p', b), extras: NOSHADOW });
    empty('label_cart_a_p', 'cart_a', [-mA * vA * 0.6, yA + 0.07, 0]);
    empty('label_cart_b_p', 'cart_b', [mB * vB * 0.6, yB + 0.07, 0]); }
  empty('label_cart_a', 'cart_a', [0, -0.05, 0]);
  empty('label_cart_b', 'cart_b', [0, -0.05, 0]);
  // the clip: held together 1.2 s, released, rolling apart 2.6 s at constant speeds, held, back
  const T = 5.0, t0 = 1.2, t1 = 3.8;
  track('carts_push', 'cart_a', 'translation', [[0, xA, 0, 0], [t0, xA, 0, 0], [t1, xA - vA * (t1 - t0), 0, 0], [T, xA - vA * (t1 - t0), 0, 0]]);
  track('carts_push', 'cart_b', 'translation', [[0, xB, 0, 0], [t0, xB, 0, 0], [t1, xB + vB * (t1 - t0), 0, 0], [T, xB + vB * (t1 - t0), 0, 0]]);
  track('carts_push', 'spring', 'scale', [[0, 0.1, 1, 1], [t0, 0.1, 1, 1], [t0 + 0.25, 0.18, 1, 1], [T, 0.18, 1, 1]]);
  onOff('carts_push', 'cart_a_p', [[t0 + 0.25, T]], T); onOff('carts_push', 'cart_b_p', [[t0 + 0.25, T]], T);
}

// ================================================================ fly, rest, energy: B0 → K+ π− at rest
const DIR = [1, 0, 0];
const S_REST = 1 / GeV;                                                 // 1 m of scene a GeV/c (and a GeV)
decayAtRest('fly', { M: MASS.B0, m1: MASS['K+'], m2: MASS['pi+'], cP: C.B0, c1: C.K, c2: C.pi, dir: DIR, clip: 'b_decays' });
{
  const node = g.node({ name: 'rest' });
  const { a, b } = arrowsAtRest('rest_pair', node, { M: MASS.B0, m1: MASS['K+'], m2: MASS['pi+'], c1: C.K, c2: C.pi, dir: DIR, S: S_REST, cP: C.B0 });
  const bar = new Geo(); scaleBar(bar, [-0.5, -0.75, 0], 1, C.grey); put('rest_scale', node, bar);
  empty('label_rest_k', node, v3.add(v3.mul(a, 0.55), [0, 0.2, 0]));
  empty('label_rest_pi', node, v3.add(v3.mul(b, 0.55), [0, 0.2, 0]));
  empty('label_rest_scale', node, [0, -0.88, 0]);
  empty('label_rest_b0', node, [0, -0.3, 0]);
}
{
  const node = g.node({ name: 'energy' });
  const p = pstar(MASS.B0, MASS['K+'], MASS['pi+']), EK = estar(MASS.B0, MASS['K+'], MASS['pi+']), Epi = MASS.B0 - EK;
  const S = S_REST, geo = new Geo(), legs = new Geo();
  // the triangles: pc along the arrow, mc² up from its tip, E from the origin to the top of mc²
  for (const [sgn, m, col] of [[1, MASS['K+'], C.K], [-1, MASS['pi+'], C.pi]]) {
    const tip = [sgn * p * S, 0, 0], top = [sgn * p * S, m * S, 0];
    arrow(geo, [0, 0, 0], tip, 0.03, col);
    line(legs, tip, top, 0.016, C.grey);
    line(geo, [0, 0, 0], top, 0.018, v3.lerp(col, [1, 1, 1], 0.45));
  }
  // the bars: Mc² above, E_K and E_π end to end below it, to the same scale
  const yM = -0.75, yE = -1.0, h = 0.12, x0 = -MASS.B0 * S / 2;
  const bars = new Geo();
  bars.box([0, yM, 0], [MASS.B0 * S, h, 0.04], rgba(C.B0));
  bars.box([x0 + EK * S / 2, yE, 0], [EK * S - 0.012, h, 0.04], rgba(C.K));
  bars.box([x0 + EK * S + Epi * S / 2, yE, 0], [Epi * S - 0.012, h, 0.04], rgba(C.pi));
  put('energy_lines', node, geo); put('energy_legs', node, legs); put('energy_bars', node, bars);
  empty('label_energy_EK', node, [p * S * 0.45, MASS['K+'] * S * 0.45 + 0.14, 0]);
  empty('label_energy_mK', node, [p * S + 0.1, MASS['K+'] * S * 0.55, 0]);
  empty('label_energy_Epi', node, [-p * S * 0.45, MASS['pi+'] * S * 0.45 + 0.14, 0]);
  empty('label_energy_M', node, [0, yM + 0.08, 0]);
  empty('label_energy_sumK', node, [x0 + EK * S / 2, yE - 0.08, 0]);
  empty('label_energy_sumpi', node, [x0 + EK * S + Epi * S / 2, yE - 0.08, 0]);
}

// ================================================================ compare: three decays, one scale
{
  const node = g.node({ name: 'compare' });
  const rows = [
    ['cmp_bkpi', MASS.B0, MASS['K+'], MASS['pi+'], C.B0, C.K, C.pi, 1.5],
    ['cmp_bjk', MASS.B0, MASS['J/psi'], MASS.K0, C.B0, C.jpsi, C.K0, 0],
    ['cmp_dstar', MASS['D*+'], MASS.D0, MASS['pi+'], C.Dstar, C.D0, C.pi, -1.5],
  ];
  for (const [name, Mp, m1, m2, cP, c1, c2, y] of rows) {
    const row = g.node({ name, parent: node, t: [0, y, 0] });
    const p = pstar(Mp, m1, m2), big = p * S_REST > 0.6;
    arrowsAtRest(`${name}_pair`, row, { M: Mp, m1, m2, c1, c2, dir: DIR, S: S_REST, cP, balls: big, r: 0.03 });
    if (!big) { const core = new Geo(), glow = new Geo(); ball(core, glow, [0.09, 0, 0], radiusOf(m1, 0.55), c1); ball(core, glow, [-0.07, 0, 0], radiusOf(m2, 0.55), c2); put(`${name}_core`, row, core); put(`${name}_glow`, row, glow, { material: M.glow }); }
    empty(`label_${name}`, row, [0, 0.42, 0]);
  }
  const bar = new Geo(); scaleBar(bar, [-0.5, -2.25, 0], 1, C.grey); put('compare_scale', node, bar);
  empty('label_compare_scale', node, [0, -2.38, 0]);
}

// ================================================================ iso: many decays at rest, all directions
{
  const node = g.node({ name: 'iso' });
  g.node({ name: 'iso_spin', parent: node });
  const rnd = mulberry32(ISO.seed), p = pstar(MASS.B0, MASS['K+'], MASS['pi+']) * S_REST;
  const groups = Array.from({ length: ISO.groups }, () => ({ lines: new Geo(), tips: new Geo() }));
  for (let i = 0; i < ISO.decays; i++) {
    const u = isotropic(rnd), gr = groups[i % ISO.groups];
    line(gr.lines, [0, 0, 0], v3.mul(u, p), 0.006, v3.mul(C.K, 0.7), 4); line(gr.lines, [0, 0, 0], v3.mul(u, -p), 0.006, v3.mul(C.pi, 0.7), 4);
    gr.tips.sphere(v3.mul(u, p), 0.035, 8, 5, rgba(C.K)); gr.tips.sphere(v3.mul(u, -p), 0.03, 8, 5, rgba(C.pi));
  }
  const T = 40, dt = 0.45;
  groups.forEach((gr, k) => {
    const n = `iso_g${k}`; g.node({ name: n, parent: 'iso_spin' });
    put(`${n}_lines`, n, gr.lines); put(`${n}_tips`, n, gr.tips);
    onOff('iso_fill', n, [[0.3 + k * dt, T]], T);
  });
  { const core = new Geo(), glow = new Geo(); ball(core, glow, [0, 0, 0], radiusOf(MASS.B0, 0.5), C.B0); put('iso_core', node, core); put('iso_glow', node, glow, { material: M.glow }); }
  track('iso_turn', 'iso_spin', 'rotation', Array.from({ length: 9 }, (_, k) => [k * T / 8, ...quat.axis([0, 1, 0], (k / 8) * TAU)]));
  empty('label_iso_k', node, [p * 0.66, p * 0.7, 0]);
  empty('label_iso_pi', node, [-p * 0.66, -p * 0.7, 0]);
}

// ================================================================ lab: a moving B0 and its daughters, to scale
const LD = labDecay();
const S_LAB = 0.05 / GeV;                                               // 0.05 m of scene a GeV/c
{
  const node = g.node({ name: 'lab' });
  const [k, pi] = LD.lab, P = [LAB.P * S_LAB, 0, 0];
  const pk = [k[1] * S_LAB, k[2] * S_LAB, 0], ppi = [pi[1] * S_LAB, pi[2] * S_LAB, 0];
  const geo = new Geo(), faint = new Geo();
  arrow(geo, [0, 0, 0.02], v3.add(P, [0, 0, 0.02]), 0.03, C.B0);
  arrow(geo, [0, 0, 0], pk, 0.024, C.K);
  arrow(geo, [0, 0, 0], ppi, 0.024, C.pi);
  // the pion's arrow again from the kaon's tip: the two add up to the B0's
  arrow(faint, pk, v3.add(pk, ppi), 0.013, v3.mul(C.pi, 0.55));
  put('lab_arrows', node, geo); put('lab_sum', node, faint);
  { const core = new Geo(), glow = new Geo(); ball(core, glow, [0, 0, 0], radiusOf(MASS.B0, 0.5), C.B0); put('lab_core', node, core); put('lab_glow', node, glow, { material: M.glow }); }
  const bar = new Geo(); scaleBar(bar, [0, -0.55, 0], 10 * GeV * S_LAB, C.grey); put('lab_scale', node, bar);
  empty('label_lab_b0', node, [P[0] * 0.8, -0.16, 0]);
  empty('label_lab_k', node, v3.add(v3.mul(pk, 0.45), [0, 0.22, 0]));
  empty('label_lab_pi', node, v3.add(ppi, [0.1, -0.2, 0]));
  empty('label_lab_scale', node, [0.25, -0.68, 0]);
}

// ================================================================ det: the decay in a detector, schematic
{
  const S = 1 / DET.mmPerScene;                                         // 0.1 m of scene a millimetre
  const node = g.node({ name: 'det' });
  const L = meanFlight(LAB.P, 'B0') * 1000;                             // mm, the mean flight distance at LAB.P
  const beam = rad(LAB.beamDeg), rot = (v) => [v[0] * Math.cos(beam) - v[1] * Math.sin(beam), v[0] * Math.sin(beam) + v[1] * Math.cos(beam), v[2]];
  const sv = rot([L * S, 0, 0]);
  const [k, pi] = LD.lab, uk = v3.norm(rot([k[1], k[2], 0])), upi = v3.norm(rot([pi[1], pi[2], 0]));
  const zEnd = DET.planes[DET.planes.length - 1] + 6;
  const toPlane = (o, u, x) => v3.add(o, v3.mul(u, (x * S - o[0]) / u[0]));
  { const b = new Geo(); line(b, [-1.5, 0, 0], [zEnd * S + 0.4, 0, 0], 0.006, C.dim); put('det_beam', node, b);
    const core = new Geo(), glow = new Geo(); ball(core, glow, [0, 0, 0], 0.05, C.grey); put('det_pv_core', node, core); put('det_pv_glow', node, glow, { material: M.glow }); }
  // the planes: squares across the beam (their places are this model's)
  { const pl = new Geo(), edge = new Geo(), h = DET.half * S;
    for (const x of DET.planes) {
      pl.poly([[x * S, -h, -h], [x * S, h, -h], [x * S, h, h], [x * S, -h, h]], rgba(C.steel, 0.07), [1, 0, 0]);
      for (const [a, b] of [[[-h, -h], [h, -h]], [[h, -h], [h, h]], [[h, h], [-h, h]], [[-h, h], [-h, -h]]]) line(edge, [x * S, a[0], a[1]], [x * S, b[0], b[1]], 0.006, C.dim, 4);
    }
    put('det_planes', node, pl, { material: M.glow }); put('det_plane_edges', node, edge); }
  // the B0's flight, dashed: it is neutral and leaves no track
  { const f = new Geo(); dashed(f, [0, 0, 0], sv, 0.009, C.B0, 0.05, 0.04); put('det_flight', node, f);
    const core = new Geo(), glow = new Geo(); ball(core, glow, sv, 0.03, C.B0); put('det_sv_core', node, core); put('det_sv_glow', node, glow, { material: M.glow }); }
  // tracks: lines from their origin to the last plane, grown by scaling a node along the track; hits where they cross a plane
  const trackNode = (name, o, u, col, r) => {
    const end = toPlane(o, u, zEnd), len = v3.len(v3.sub(end, o));
    const geo = new Geo(); line(geo, [0, 0, 0], [len, 0, 0], r, col, 6);
    g.node({ name, parent: node, t: o, r: quat.fromX(u), mesh: mesh(name, geo), extras: NOSHADOW });
    const hits = new Geo();
    for (const x of DET.planes) hits.box(toPlane(o, u, x), [0.012, 0.06, 0.06], rgba(v3.lerp(col, [1, 1, 1], 0.3)));
    put(`${name}_hits`, node, hits);
    return { end, len };
  };
  const tk = trackNode('det_k', sv, uk, C.K, 0.012), tp = trackNode('det_pi', sv, upi, C.pi, 0.012);
  const rnd = mulberry32(DET.seed);
  for (let i = 0; i < DET.prompt; i++) {
    const a = rad(-24 + 48 * rnd()), b = rad(-20 + 40 * rnd());
    trackNode(`det_prompt${i}`, [0, 0, 0], v3.norm([Math.cos(a) * Math.cos(b), Math.sin(a), Math.cos(a) * Math.sin(b)]), C.grey, 0.006);
  }
  // the clip: tracks from the collision grow, the B0 flies (a mark), the daughters' tracks grow, all hold, repeat
  const T = 6, tA = 0.3, tB = 1.3, tC = 1.9, tD = 2.9;
  for (let i = 0; i < DET.prompt; i++) track('det_event', `det_prompt${i}`, 'scale', [[0, 0, 1, 1], [tA, 0.001, 1, 1], [tA + 0.6, 1, 1, 1], [T, 1, 1, 1]]);
  for (const n of ['det_k', 'det_pi']) track('det_event', n, 'scale', [[0, 0, 1, 1], [tC, 0.001, 1, 1], [tD, 1, 1, 1], [T, 1, 1, 1]]);
  { const m = new Geo(); m.sphere([0, 0, 0], 0.035, 12, 8, rgba(C.B0)); g.node({ name: 'det_b0_mark', parent: node, s: 0, mesh: mesh('det_b0_mark', m), extras: NOSHADOW });
    track('det_event', 'det_b0_mark', 'translation', [[0, 0, 0, 0], [tA + 0.3, 0, 0, 0], [tB + 0.5, ...sv], [T, ...sv]]);
    onOff('det_event', 'det_b0_mark', [[tA + 0.3, tB + 0.55]], T); }
  for (const n of ['det_k_hits', 'det_pi_hits']) onOff('det_event', n, [[tD, T]], T);
  for (let i = 0; i < DET.prompt; i++) onOff('det_event', `det_prompt${i}_hits`, [[tA + 0.6, T]], T);
  empty('label_det_pv', node, [-0.2, -0.16, 0]);
  empty('label_det_flight', node, v3.add(v3.mul(sv, 0.5), [-0.05, 0.14, 0]));
  empty('label_det_sv', node, v3.add(sv, [0.12, -0.12, 0]));
  empty('label_det_k', node, v3.add(sv, v3.mul(uk, tk.len * 0.85)));
  empty('label_det_pi', node, v3.add(sv, v3.mul(upi, tp.len * 0.85)));
  empty('label_det_planes', node, [DET.planes[1] * S, DET.half * S + 0.15, 0]);
}

// ================================================================ minv: four decays, one mass
const MD = minvDecays();
const S_MINV = 0.04 / GeV;                                              // 0.04 m of scene a GeV/c
{
  const node = g.node({ name: 'minv' });
  const origins = [[-3.2, 1.95, 0], [-3.2, 0.75, 0], [-3.2, -0.35, 0], [-3.2, -1.45, 0]];
  MD.forEach((d, i) => {
    const row = `minv_${i}`;
    g.node({ name: row, parent: node, t: origins[i] });
    const geo = new Geo(), core = new Geo(), glow = new Geo();
    const S = i === 0 ? S_MINV * 6 : S_MINV;                            // the decay at rest is drawn 6 times larger (its arrows are 2.6 GeV/c)
    const off = i === 0 ? [0.8, 0, 0] : [0, 0, 0];
    const pk = v3.add(off, d.lab[0].slice(1).map((x) => x * S)), ppi = v3.add(off, d.lab[1].slice(1).map((x) => x * S));
    arrow(geo, off, pk, 0.022, C.K); arrow(geo, off, ppi, 0.022, C.pi);
    ball(core, glow, off, 0.045, C.B0);
    put(`${row}_arrows`, row, geo); put(`${row}_core`, row, core); put(`${row}_glow`, row, glow, { material: M.glow });
    empty(`label_minv_${i}`, row, v3.add(off, [i === 0 ? 1.6 : 2.6, 0.32, 0]));
  });
  const bar = new Geo(); scaleBar(bar, [1.6, -2.15, 0], 10 * GeV * S_MINV, C.grey); put('minv_scale', node, bar);
  empty('label_minv_scale', node, [1.8, -2.3, 0]);
}

// ================================================================ jpsi, ee, higgs: decays at rest
const DJ = [1, 0.18, 0], DE = [1, -0.25, 0.3], DH = [1, 0.3, -0.2];
decayAtRest('jpsi_fly', { M: MASS['J/psi'], m1: MASS.mu, m2: MASS.mu, cP: C.jpsi, c1: C.mu, c2: C.mu, dir: DJ, clip: 'jpsi_decays', reach: 2.2 });
{ const n = g.node({ name: 'jpsi' });
  arrowsAtRest('jpsi_pair', n, { M: MASS['J/psi'], m1: MASS.mu, m2: MASS.mu, c1: C.mu, c2: C.mu, dir: DJ, S: S_REST, balls: false, r: 0.026 });
  const bar = new Geo(); scaleBar(bar, [-0.5, -0.75, 0], 1, C.grey); put('jpsi_scale', n, bar);
  empty('label_jpsi_scale', n, [0, -0.88, 0]); }
decayAtRest('ee_fly', { M: MASS['J/psi'], m1: MASS.e, m2: MASS.e, cP: C.jpsi, c1: C.e, c2: C.e, dir: DE, clip: 'ee_decays', reach: 2.2 });
{ const n = g.node({ name: 'ee' });
  arrowsAtRest('ee_pair', n, { M: MASS['J/psi'], m1: MASS.e, m2: MASS.e, c1: C.e, c2: C.e, dir: DE, S: S_REST, balls: false, r: 0.026 }); }
const S_H = 0.04 / GeV;                                                 // 0.04 m of scene a GeV/c
decayAtRest('h_fly', { M: MASS.H, m1: 0, m2: 0, cP: C.H, c1: C.gamma, c2: C.gamma, dir: DH, clip: 'h_decays', reach: 2.4, photon: true });
{ const n = g.node({ name: 'higgs' });
  arrowsAtRest('h_pair', n, { M: MASS.H, m1: 0, m2: 0, c1: C.gamma, c2: C.gamma, dir: DH, S: S_H, balls: false, r: 0.03, photon: true });
  const bar = new Geo(); scaleBar(bar, [-1.0, -1.0, 0], 50 * GeV * S_H, C.grey); put('h_scale', n, bar);
  empty('label_h_scale', n, [0, -1.13, 0]); }

// ================================================================ peak: the invariant mass of muon pairs
const PS = peakSample();
{
  const node = g.node({ name: 'peak' });
  g.node({ name: 'peak_bars', parent: node });
  const wx = 0.01, maxH = 1.6, top = Math.max(...PS.hs.map((s, i) => s + PS.hr[i]));
  const X = (m) => (m - 3100) * wx, Hh = (n) => (n / top) * maxH, bw = PEAK.bin * wx;
  const sig = new Geo(), bg = new Geo();
  for (let i = 0; i < PS.nb; i++) {
    const x = X(PEAK.lo + (i + 0.5) * PEAK.bin), hr = Hh(PS.hr[i]), hs = Hh(PS.hs[i]);
    if (hr > 0) bg.box([x, hr / 2, 0], [bw * 0.86, hr, 0.05], (p) => shade(C.random, p[1] > hr * 0.999 ? 1 : 0.8));
    if (hs > 0) sig.box([x, hr + hs / 2, 0], [bw * 0.86, hs, 0.05], (p) => shade(C.jpsi, p[1] > (hr + hs) * 0.999 ? 1 : 0.82));
  }
  put('peak_signal', 'peak_bars', sig); put('peak_random', 'peak_bars', bg);
  const ax = new Geo(), x0 = X(PEAK.lo), x1 = X(PEAK.hi);
  line(ax, [x0, -0.015, 0], [x1, -0.015, 0], 0.008, C.grey);
  for (const m of [3000, 3100, 3200]) line(ax, [X(m), -0.015, 0], [X(m), -0.08, 0], 0.006, C.grey);
  dashed(ax, [X(MASS['J/psi']), 0, -0.04], [X(MASS['J/psi']), maxH + 0.15, -0.04], 0.004, C.grey, 0.04, 0.03);
  put('peak_axis', node, ax);
  for (const m of [3000, 3100, 3200]) empty(`label_peak_${m}`, node, [X(m), -0.17, 0]);
  empty('label_peak_mass', node, [X(MASS['J/psi']), maxH + 0.22, 0]);
  const iPk = PS.hs.indexOf(Math.max(...PS.hs));
  empty('label_peak_signal', node, [X(PEAK.lo + (iPk + 0.5) * PEAK.bin) + 0.3, Hh(PS.hs[iPk]) * 0.55, 0]);
  const iR = Math.round((3215 - PEAK.lo) / PEAK.bin);
  empty('label_peak_random', node, [X(3215), Hh(PS.hr[iR]) + 0.15, 0]);
  track('peak_fill', 'peak_bars', 'scale', [[0, 1, 0.001, 1], [0.3, 1, 0.001, 1], [3.3, 1, 1, 1], [30, 1, 1, 1]]);
}

// ---------------------------------------------------------------- what the model spends and draws (stats.json)
const statsOf = ({ glb, json, compressed, raw, spend, steps, toggle }) => {
  let tris = 0;
  const meshTris = json.meshes.map((m) => m.primitives.reduce((a, p) => a + json.accessors[p.indices].count / 3, 0));
  for (const n of json.nodes) if (n.mesh != null) tris += meshTris[n.mesh];
  const parentOf = new Map(); json.nodes.forEach((n, i) => { for (const c of n.children || []) parentOf.set(c, i); });
  const toggled = new Set(toggle);
  const perStep = Object.fromEntries(steps.map((s) => {
    let t = 0;
    json.nodes.forEach((n, i) => {
      if (n.mesh == null) return;
      for (let k = i; k != null; k = parentOf.get(k)) { const nm = json.nodes[k].name; if (toggled.has(nm) && !s.show.includes(nm)) return; }
      t += meshTris[n.mesh];
    });
    return [s.id, Math.round(t)];
  }));
  const kb = (v) => Math.round(v / 102.4) / 10;
  return {
    bytes: glb.length, sha256: createHash('sha256').update(glb).digest('hex'), rawBufferBytes: raw,
    spendKB: Object.fromEntries(Object.entries(spend).map(([k, v]) => [k, kb(v)])),
    nodes: json.nodes.length, meshes: json.meshes.length, materials: json.materials.length,
    clips: json.animations.map((a) => `${a.name}:${a.channels.length}`), trianglesIfAllShown: Math.round(tris), trianglesByStep: perStep, meshoptViews: compressed,
    peakSample: { decays: PEAK.decays, randomPairs: PS.random.length, inWindow: { signal: PS.hs.reduce((a, b) => a + b, 0), random: PS.hr.reduce((a, b) => a + b, 0) } },
    extensionsUsed: json.extensionsUsed, extensionsRequired: json.extensionsRequired || [],
    steps: steps.length, toggled: toggle.length,
  };
};
return { clips, anchors, stats: statsOf };
}
