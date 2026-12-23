// Three-body kinematics for the Dalitz plot, in GeV (masses), GeV² (squared masses) and GeV/c (momenta).
// A parent of mass M at rest decays to daughters 1, 2, 3 of masses m = [m1, m2, m3]; x = m12², y = m23², z = m13².
// Every formula is named with its source: PDG 2026, review "Kinematics" (chapter 49), section 49.4.3 (facts.md quotes it).
//
//   sum rule            x + y + z = M² + m1² + m2² + m3²                                  (49.4.3, unnumbered, p. 3)
//   energies            E_k = (M² + m_k² − m_ij²) / 2M, in the parent's rest frame        (49.4.3, m12² = M² + m3² − 2 M E3)
//   pair frame          E2* = (x − m1² + m2²) / 2√x,  E3* = (M² − x − m3²) / 2√x           (below 49.23)
//   the edge            y_min,max = (E2* + E3*)² − (√(E2*² − m2²) ± √(E3*² − m3²))²         (49.23a, b)
//   the edge, symmetric λ(|p1|², |p2|², |p3|²) ≤ 0, with equality on the edge (Heron: 16 F² = −λ(a², b², c²))
//   helicity angle      cos θ12 = (m2² + m3² + 2 E2* E3* − y) / (2 q p3*), q = √(E2*² − m2²), p3* = √(E3*² − m3²)
//
// The last is m23² = (p2 + p3)² written in the (12) rest frame, with θ12 the angle between p2* and p3* there (equivalently
// between daughter 1 and the pair's direction of flight). It is +1 on the lower edge and −1 on the upper edge.

/** Källén's function λ(a, b, c) = a² + b² + c² − 2ab − 2bc − 2ca. */
export const lam = (a, b, c) => a * a + b * b + c * c - 2 * a * b - 2 * b * c - 2 * c * a;

/** M² + m1² + m2² + m3²: the sum of the three squared pair masses, the same in every decay. */
export const massSum = (M, [m1, m2, m3]) => M * M + m1 * m1 + m2 * m2 + m3 * m3;

/** The third squared pair mass, m13², from the sum rule. */
export const third = (M, m, x, y) => massSum(M, m) - x - y;

/** [lo, hi] of a pair mass squared: (m_i + m_j)² to (M − m_k)². pair: '12', '23' or '13'. */
export function range(M, [m1, m2, m3], pair) {
  const [a, b, k] = pair === '12' ? [m1, m2, m3] : pair === '23' ? [m2, m3, m1] : [m1, m3, m2];
  return [(a + b) ** 2, (M - k) ** 2];
}

/** The three energies in the parent's rest frame. */
export function energies(M, m, x, y) {
  const [m1, m2, m3] = m, z = third(M, m, x, y);
  return [(M * M + m1 * m1 - y) / (2 * M), (M * M + m2 * m2 - z) / (2 * M), (M * M + m3 * m3 - x) / (2 * M)];
}

/** The squared momenta |p_k|² = E_k² − m_k² in the parent's rest frame (negative outside the plot). */
export function momenta2(M, m, x, y) {
  return energies(M, m, x, y).map((E, k) => E * E - m[k] * m[k]);
}

/** In the rest frame of the pair (12): E2*, E3*, q = |p2*| = |p1*|, p3* = |p3*|. */
export function pairFrame(M, [m1, m2, m3], x) {
  const r = Math.sqrt(x);
  const E2s = (x - m1 * m1 + m2 * m2) / (2 * r), E3s = (M * M - x - m3 * m3) / (2 * r);
  return { E2s, E3s, q: Math.sqrt(Math.max(0, E2s * E2s - m2 * m2)), p3s: Math.sqrt(Math.max(0, E3s * E3s - m3 * m3)) };
}

/** [y_min, y_max] at x: PDG (49.23). */
export function edge(M, m, x) {
  const { E2s, E3s, q, p3s } = pairFrame(M, m, x);
  const s = (E2s + E3s) ** 2;
  return [s - (q + p3s) ** 2, s - (q - p3s) ** 2];
}

/** λ(|p1|², |p2|², |p3|²): ≤ 0 inside the plot, 0 on its edge. */
export const triangle = (M, m, x, y) => lam(...momenta2(M, m, x, y));

/** Inside the plot (or on its edge, to a tolerance in GeV⁶ … ): every |p_k|² ≥ 0 and the momenta close a triangle. */
export function inside(M, m, x, y, tol = 0) {
  const p2 = momenta2(M, m, x, y);
  return p2.every((v) => v >= -tol) && lam(...p2) <= tol;
}

/** cos θ12 at (x, y): +1 on the lower edge, −1 on the upper. */
export function cosTheta12(M, m, x, y) {
  const [, m2, m3] = m, { E2s, E3s, q, p3s } = pairFrame(M, m, x);
  return (m2 * m2 + m3 * m3 + 2 * E2s * E3s - y) / (2 * q * p3s);
}

/** y on the vertical line x where cos θ12 = c (the inverse of cosTheta12). */
export function yAtCos(M, m, x, c) {
  const [, m2, m3] = m, { E2s, E3s, q, p3s } = pairFrame(M, m, x);
  return m2 * m2 + m3 * m3 + 2 * E2s * E3s - 2 * q * p3s * c;
}

/** The length of the vertical line through the plot at x: y_max − y_min = 4 q p3*. */
export const lineLength = (M, m, x) => { const { q, p3s } = pairFrame(M, m, x); return 4 * q * p3s; };

/** Legendre polynomials P_0, P_1, P_2. */
export const legendre = (J, c) => (J === 0 ? 1 : J === 1 ? c : J === 2 ? (3 * c * c - 1) / 2 : NaN);

/** The Breit–Wigner amplitude of constant width, 1 / (mR² − s − i mR Γ): [re, im]. */
export function breitWigner(s, mR, G) {
  const a = mR * mR - s, b = mR * G, d = a * a + b * b;
  return [a / d, b / d];
}

/**
 * Relabelling: the same decay with the daughters taken in another order. A function of the pair (12) applied to the
 * pair (23) or (13) works in relabelled masses; `toPlot` takes its (x', y') back to the plot's (x, y).
 *   '12': (1, 2, 3)   x' = m12², y' = m23²
 *   '23': (2, 3, 1)   x' = m23², y' = m31²
 *   '13': (3, 1, 2)   x' = m31², y' = m12²
 */
export function relabel(M, [m1, m2, m3], pair) {
  const S = massSum(M, [m1, m2, m3]);
  if (pair === '12') return { m: [m1, m2, m3], toPlot: (a, b) => [a, b] };
  if (pair === '23') return { m: [m2, m3, m1], toPlot: (a, b) => [S - a - b, a] };
  if (pair === '13') return { m: [m3, m1, m2], toPlot: (a, b) => [b, S - a - b] };
  throw new Error(`pair '${pair}'`);
}

/**
 * The momenta of one decay in its own plane (the parent's rest frame): three 2-vectors that add to zero, the pion's
 * (daughter 3) along `angle`. Daughter 1 turns counter-clockwise from 3 by the angle between them.
 */
export function inPlane(M, m, x, y, angle = 0) {
  const p = momenta2(M, m, x, y).map((v) => Math.sqrt(Math.max(0, v)));
  const [p1, p2, p3] = p;
  // |p2|² = |p1 + p3|² = p1² + p3² + 2 p1 p3 cos a13
  const c13 = p1 > 0 && p3 > 0 ? Math.max(-1, Math.min(1, (p2 * p2 - p1 * p1 - p3 * p3) / (2 * p1 * p3))) : 1;
  const a3 = angle, a1 = angle + Math.acos(c13);
  const v3 = [p3 * Math.cos(a3), p3 * Math.sin(a3)], v1 = [p1 * Math.cos(a1), p1 * Math.sin(a1)];
  return { p, vecs: [v1, [-v1[0] - v3[0], -v1[1] - v3[1]], v3] };
}

/** Two-body decay momentum: |p*| = λ^½(M², m1², m2²) / 2M (PDG 49.17, 49.21). */
export const twoBody = (M, m1, m2) => Math.sqrt(lam(M * M, m1 * m1, m2 * m2)) / (2 * M);

/**
 * The plot's edge as one closed loop of points, counter-clockwise: the lower branch left to right, the upper right to
 * left; x spaced as (1 − cos) so the points crowd where the edge turns at either end of the range.
 */
export function edgeLoop(M, m, n = 240) {
  const [lo, hi] = range(M, m, '12'), xs = [];
  for (let i = 0; i <= n; i++) xs.push(lo + (hi - lo) * (1 - Math.cos(Math.PI * i / n)) / 2);
  const low = xs.map((x) => [x, edge(M, m, x)[0]]), up = xs.map((x) => [x, edge(M, m, x)[1]]).reverse();
  return [...low, ...up.slice(1, -1)];
}

/** The area of the plot in GeV⁴, ∫ 4 q p3* dx (the midpoint rule in m12, as A1's kin.py dalitz_area). */
export function area(M, m, n = 20000) {
  const [lo, hi] = range(M, m, '12').map(Math.sqrt);
  let s = 0;
  for (let i = 0; i < n; i++) { const u = lo + (hi - lo) * (i + 0.5) / n; s += lineLength(M, m, u * u) * 2 * u * (hi - lo) / n; }
  return s;
}
