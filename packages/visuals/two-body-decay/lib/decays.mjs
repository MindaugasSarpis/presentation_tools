// The decays two-body-decay draws, computed: the model's choices of momenta, directions, seeds and samples, and the
// numbers that follow from them through lib/kinematics.mjs. No drawing here: world.mjs draws these, and
// test/two-body-decay.test.mjs checks them (and the numbers the steps' text quotes) against independent formulas.
import { MASS, decay, invariantMass, mulberry32, isotropic, gauss } from './kinematics.mjs';

const rad = (d) => (d * Math.PI) / 180;
const TAU = 2 * Math.PI;
export const GeV = 1000;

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

/** `carts`: kg and m/s; mA vA = mB vB = 0.6 kg m/s. */
export const CARTS = Object.freeze({ mA: 1, mB: 2, vA: 0.6, vB: 0.3 });
/** `iso`: the decays drawn, their seed, and the groups that appear one after another. */
export const ISO = Object.freeze({ seed: 2026, decays: 240, groups: 8 });
/** The kaons' directions of `iso` (unit vectors, all directions equally likely); each pion flies opposite. */
export function isoDirections() { const rnd = mulberry32(ISO.seed); return Array.from({ length: ISO.decays }, () => isotropic(rnd)); }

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

