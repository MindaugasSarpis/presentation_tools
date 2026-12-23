// The depth-dose curves of proton-therapy's block and graph, in centimetres of water. The X-ray curve and the proton
// curve are the bragg-peak core's (bragg-peak.js doseCurves, 1.1.0): the same formulas and parameters, sampled where
// this model asks. The energies, the spread-out peak and the carbon sketch are this module's, built from the same
// proton curve. Every curve is relative: 1 at its own maximum (or, for the spread-out peak, on its flat top).
//
//   xray(d)            a 6 MV photon beam: (1 − 0.85 e^(−d/0.45)) e^(−0.0554 d), normalised; its maximum near 1.5 cm
//   bragg(R, σ)        → (d) Bortfeld's analytic Bragg curve (Med. Phys. 24 (1997) 2024: p = 1.77, β = 0.012 /cm,
//                      γ = 0.6) for a residual range R, folded with a Gaussian of σ for straggling and energy spread
//   sigmaOf(R)         the σ this model gives a range R: the core's 0.34 cm at 16.08 cm, in proportion
//   sobp(R0, R1, n)    → { d → dose, peaks: [{ R, w, f }] }: n pristine peaks between ranges R0 and R1, weighted
//                      (deepest first) so that their sum is 1 at every peak's maximum
//   carbon(R)          → (d) a sketch of a carbon-ion curve: a narrower peak on a lower plateau, primaries lost to
//                      nuclear reactions along the way, and the fragments' tail past the peak. Its shape is this
//                      model's (facts.md says which numbers are sourced)

const P = 1.77, BETA = 0.012, GAMMA = 0.6;

export function xray(d) {
  const f = (x) => (1 - 0.85 * Math.exp(-x / 0.45)) * Math.exp(-0.0554 * x);
  return f(Math.max(0, d)) / XRAY_MAX;
}
const XRAY_MAX = (() => { let m = 0; for (let i = 0; i <= 24000; i++) m = Math.max(m, (1 - 0.85 * Math.exp(-i / 1000 / 0.45)) * Math.exp(-0.0554 * i / 1000)); return m; })();

export const sigmaOf = (R) => 0.34 * R / 16.08;

// the unstraggled curve as a function of the residual range r = R − d (cm), as the core writes it
const rawBragg = (r) => (r > 0 ? r ** (1 / P - 1) + (BETA + GAMMA * BETA * P) * r ** (1 / P) : 0);

const cache = new Map();
export function bragg(R, sigma = sigmaOf(R)) {
  const key = `${R}:${sigma}`;
  if (cache.has(key)) return cache.get(key);
  // folded on a fine grid, as the core folds it (h = 0.004 cm, ±5σ), then normalised to its maximum
  const h = 0.004, half = Math.ceil((5 * sigma) / h);
  const g = []; let gs = 0;
  for (let j = -half; j <= half; j++) { const w = Math.exp(-0.5 * ((j * h) / sigma) ** 2); g.push(w); gs += w; }
  const m = Math.ceil((R + 6 * sigma) / h);
  const raw = new Float64Array(m);
  for (let j = 0; j < m; j++) raw[j] = rawBragg(R - (j + 0.5) * h);
  const at = (d) => {
    const c = Math.round(d / h - 0.5);
    let s = 0;
    for (let j = -half; j <= half; j++) { const q = Math.min(m - 1, c + j); s += g[j + half] * (q < 0 ? raw[0] : raw[q]); }
    return s / gs;
  };
  // the maximum, and where it stands
  let mx = 0, dPeak = 0;
  for (let d = Math.max(0, R - 3); d <= R + 1; d += 0.002) { const v = at(d); if (v > mx) { mx = v; dPeak = d; } }
  const f = (d) => (d < 0 ? at(0) / mx : at(d) / mx);
  f.peak = dPeak; f.R = R; f.sigma = sigma;
  cache.set(key, f);
  return f;
}

export function sobp(R0, R1, n) {
  const peaks = Array.from({ length: n }, (_, i) => { const R = R1 - (i * (R1 - R0)) / (n - 1); return { R, f: bragg(R), w: 0 }; });
  // least squares on the flat top (from the shallowest peak to the deepest, 0.05 cm apart), weights kept positive:
  // start from the deepest-first estimate, then multiplicative updates (Lee and Seung), a fixed number of rounds
  const zs = []; for (let z = peaks[n - 1].f.peak; z <= peaks[0].f.peak + 1e-9; z += 0.05) zs.push(z);
  const A = peaks.map((p) => zs.map((z) => p.f(z)));
  for (let i = 0; i < n; i++) {
    const k = zs.length - 1 - Math.round(((peaks[0].f.peak - peaks[i].f.peak) / 0.05));
    let s = 0; for (let j = 0; j < i; j++) s += peaks[j].w * A[j][Math.max(0, k)];
    peaks[i].w = Math.max(0.02, (1 - s) / A[i][Math.max(0, k)]);
  }
  for (let it = 0; it < 4000; it++) {
    const sum = zs.map((_, m) => peaks.reduce((a, p, j) => a + p.w * A[j][m], 0));
    for (let j = 0; j < n; j++) {
      let num = 0, den = 0;
      for (let m = 0; m < zs.length; m++) { num += A[j][m]; den += A[j][m] * sum[m]; }
      peaks[j].w *= num / den;
    }
  }
  const f = (d) => peaks.reduce((a, p) => a + p.w * p.f(d), 0);
  f.peaks = peaks; f.top = [peaks[n - 1].f.peak, peaks[0].f.peak];
  return f;
}

// The carbon sketch. The peak: the proton curve's shape with a third of the straggling (a heavier ion straggles
// less), its plateau lowered so that the peak stands higher above it; the primaries fall off along the way; past the
// peak, the fragments' tail: a step down to TAIL of the peak, then a slow fall.
export const CARBON = { straggle: 1 / 3, plateau: 0.85, lost: 0.6, tail: 0.07, tailFall: 0.1 };
export function carbon(R) {
  const b = bragg(R, sigmaOf(R) * CARBON.straggle);
  const e0 = b(0);
  const surv = (d) => 1 - (1 - CARBON.lost) * Math.min(1, d / R);   // primaries left at depth d (sketch: linear)
  const fr = (d) => CARBON.tail * Math.min(1, d / R) ** 1.4;        // the fragments' dose, growing with depth
  const raw = (d) => {
    const peakPart = (b(d) - e0) / (1 - e0);                       // 0 on the plateau, 1 at the peak
    const c0 = CARBON.plateau * e0;
    const prim = surv(d) * (d <= b.peak ? c0 + (1 - c0) * Math.max(0, peakPart) : b(d));
    const beyond = d > b.peak ? Math.exp(-(d - b.peak) * CARBON.tailFall) : 1;
    return prim + fr(Math.min(d, b.peak)) * beyond;
  };
  let mx = 0; for (let d = 0; d <= R + 1; d += 0.002) mx = Math.max(mx, raw(d));
  const f = (d) => raw(Math.max(0, d)) / mx;
  f.peak = b.peak; f.R = R;
  return f;
}

// The colour of a dose (the core's doseColour, without its brightness): a cool blue, paler toward the top, warm at
// the peak. Linear rgb. The brightness goes into the alpha.
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function doseTint(v) {
  const k = sm(0.2, 0.8, v), w = 0.55 * sm(0.78, 1.02, v);
  const c = [0.48 + (0.88 - 0.48) * k, 0.73 + (0.95 - 0.73) * k, 1.0];
  return [c[0] + (1.0 - c[0]) * w, c[1] + (0.80 - c[1]) * w, c[2] + (0.58 - c[2]) * w];
}
