// Computed decays: points (m12², m23²) drawn at random, from a seed, with the density |amplitude|² times flat phase
// space (PDG 2026, Kinematics, eq. 49.22: dΓ ∝ |M|² dm12² dm23²). Exact sampling, no approximation beyond the
// generator's 32-bit numbers: accept–reject against a bound that is never below the density.
import { range, edge, inside, cosTheta12, yAtCos, lineLength, legendre, breitWigner, relabel, pairFrame } from './kin.mjs';

/** mulberry32: a small seeded generator of uniform numbers in [0, 1). */
export const rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

/** Constant |M|²: points uniform in the rectangle of the ranges, kept when inside the edge (49.23). */
export function flat(M, m, n, seed) {
  const r = rng(seed), [x0, x1] = range(M, m, '12'), [y0, y1] = range(M, m, '23'), out = [];
  let tries = 0;
  while (out.length < n) {
    const x = x0 + (x1 - x0) * r(), y = y0 + (y1 - y0) * r(); tries++;
    const [lo, hi] = edge(M, m, x);
    if (y >= lo && y <= hi) out.push([x, y]);
  }
  return { points: out, tries };
}

/** The largest line length 4 q p3* over the range, from a fine grid and 1 % above it (a bound, checked in the tests). */
export function lineBound(M, m) {
  const [x0, x1] = range(M, m, '12');
  let best = 0;
  for (let i = 0; i <= 4000; i++) best = Math.max(best, lineLength(M, m, x0 + (x1 - x0) * i / 4000));
  return best * 1.01;
}

/**
 * One resonance R of mass mR, width G and spin J in the pair `pair`, P → R k, R → i j, every other particle without
 * spin: |M|² = |BW(m_ij²)|² |P_J(cos θ)|² (A1 resonances.md; PDG 2012 "Dalitz plot analysis formalism", Table 1, for
 * the angular factor). Drawn in three exact steps:
 *   1. s = m_ij² from |BW(s)|² (a Cauchy density in s) cut to the pair's range, by inverting its distribution function;
 *   2. kept with probability L(s) / L_max, L = 4 q p3* the length of the line at s (flat phase space along it);
 *   3. c = cos θ uniform in [−1, 1], kept with probability P_J(c)² (≤ 1), and y from c (cos θ is linear in y).
 */
export function resonance(M, mm, { mR, G, J, pair = '12' }, n, seed) {
  const r = rng(seed), { m, toPlot } = relabel(M, mm, pair);
  const [s0, s1] = range(M, m, '12'), a = Math.atan((s0 - mR * mR) / (mR * G)), b = Math.atan((s1 - mR * mR) / (mR * G));
  const Lmax = lineBound(M, m), out = [];
  let tries = 0;
  while (out.length < n) {
    tries++;
    const s = mR * mR + mR * G * Math.tan(a + (b - a) * r());
    if (r() * Lmax > lineLength(M, m, s)) continue;
    let c;
    do { c = 2 * r() - 1; } while (r() > legendre(J, c) ** 2);
    out.push(toPlot(s, yAtCos(M, m, s, c)));
  }
  return { points: out, tries };
}

/**
 * Two resonances of spin 0 in two pairs, their amplitudes added: |c1 BW1 + c2 BW2|². Points uniform in the rectangle,
 * inside the edge, kept with probability |M|² / bound, the bound (|c1| / m1Γ1 + |c2| / m2Γ2)² (|BW| ≤ 1 / mRΓ).
 */
export function twoAmplitudes(M, m, terms, n, seed) {
  const r = rng(seed), [x0, x1] = range(M, m, '12'), [y0, y1] = range(M, m, '23'), out = [];
  const bound = terms.reduce((acc, t) => acc + t.c / (t.mR * t.G), 0) ** 2;
  let tries = 0;
  while (out.length < n) {
    const x = x0 + (x1 - x0) * r(), y = y0 + (y1 - y0) * r(); tries++;
    const [lo, hi] = edge(M, m, x);
    if (y < lo || y > hi) continue;
    const w = density2(M, m, terms, x, y);
    if (r() * bound <= w) out.push([x, y]);
  }
  return { points: out, tries, bound };
}

/** |Σ c e^{iφ} BW(m²_pair)|² at (x, y), for spin-0 terms { pair: '12' | '23', mR, G, c, phase }. */
export function density2(M, m, terms, x, y) {
  let re = 0, im = 0;
  for (const t of terms) {
    const s = t.pair === '12' ? x : y, [br, bi] = breitWigner(s, t.mR, t.G), cr = t.c * Math.cos(t.phase), ci = t.c * Math.sin(t.phase);
    re += cr * br - ci * bi; im += cr * bi + ci * br;
  }
  return re * re + im * im;
}

export { inside, cosTheta12, pairFrame };
