// The kinematics of two-body-decay, exact, in MeV with c = 1 (momenta in MeV/c, masses in MeV/c², energies in MeV).
// world.mjs draws from these numbers and the steps' text quotes them; test/two-body-decay.test.mjs computes the key
// ones again by other formulas.
//
// The masses are the 2026 edition of the Review of Particle Physics, from the Particle Data Group's machine-readable
// table https://pdg.lbl.gov/2026/mcdata/mass_width_2026.txt (columns 34-51, in GeV there), copied digit for digit. The
// widths are from the same table; a mean life is hbar / width, with hbar from the PDG's table of physical constants
// (2026, CODATA 2022; exact in the SI since 2019).

/** Masses, MeV/c² (PDG 2026 table: B0 511, K+ 321, pi+ 211, K0 311, J/psi(1S) 443, D*(2010)+ 413, D0 421, mu 13, e 11, H 25). */
export const MASS = Object.freeze({
  B0: 5279.72, 'K+': 493.677, 'pi+': 139.57039, K0: 497.611, 'J/psi': 3096.9, 'D*+': 2010.27, D0: 1864.84,
  mu: 105.6583755, e: 0.51099895069, H: 125130, gamma: 0,
});
/** Full widths, MeV (the same table: B0 4.355e-13 GeV, J/psi(1S) 9.26e-05 GeV). */
export const WIDTH = Object.freeze({ B0: 4.355e-10, 'J/psi': 0.0926 });
export const HBAR_MEV_S = 6.582119569e-22;          // hbar, MeV s
export const C_M_PER_S = 299792458;                  // c, m/s (exact)
/** Mean life, s: hbar / width. */
export const meanLife = (name) => HBAR_MEV_S / WIDTH[name];

/** Källén's function λ(x, y, z) = x² + y² + z² − 2xy − 2yz − 2zx. */
export const kallen = (x, y, z) => x * x + y * y + z * z - 2 * x * y - 2 * y * z - 2 * z * x;
/** The daughters' momentum in the parent's rest frame: √([M² − (m1+m2)²][M² − (m1−m2)²]) / 2M (PDG review "Kinematics", eq. 49.17). */
export function pstar(M, m1, m2) {
  if (M < m1 + m2) throw new Error(`no decay: M = ${M} is below m1 + m2 = ${m1 + m2}`);
  return Math.sqrt((M * M - (m1 + m2) ** 2) * (M * M - (m1 - m2) ** 2)) / (2 * M);
}
/** The first daughter's energy in the parent's rest frame: (M² + m1² − m2²) / 2M (eq. 49.16). */
export const estar = (M, m1, m2) => (M * M + m1 * m1 - m2 * m2) / (2 * M);
/** E = √(p² + m²). */
export const energy = (p, m) => Math.sqrt(p * p + m * m);

// 4-vectors [E, px, py, pz]
export const add4 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2], a[3] + b[3]];
export const mass4 = (a) => Math.sqrt(Math.max(0, a[0] * a[0] - a[1] * a[1] - a[2] * a[2] - a[3] * a[3]));
/** The invariant mass of two particles from their momenta and assigned masses: m² = (E1 + E2)² − |p1 + p2|². */
export function invariantMass(p1, m1, p2, m2) {
  const E1 = Math.hypot(m1, p1[0], p1[1], p1[2]), E2 = Math.hypot(m2, p2[0], p2[1], p2[2]);
  const s = [p1[0] + p2[0], p1[1] + p2[1], p1[2] + p2[2]];
  return Math.sqrt((E1 + E2) ** 2 - (s[0] * s[0] + s[1] * s[1] + s[2] * s[2]));
}

/**
 * The Lorentz boost of the 4-vector q = [E, px, py, pz] from the rest frame of a particle of mass M to the frame in
 * which that particle has the momentum P (a 3-vector): E' = γ(E + β·p), p' = p + [(γ − 1)(β̂·p) + γβE] β̂.
 */
export function boost(q, M, P) {
  const Pm = Math.hypot(P[0], P[1], P[2]);
  if (Pm === 0) return [...q];
  const EP = Math.hypot(M, Pm), g = EP / M, b = Pm / EP, n = [P[0] / Pm, P[1] / Pm, P[2] / Pm];
  const along = n[0] * q[1] + n[1] * q[2] + n[2] * q[3];
  const k = (g - 1) * along + g * b * q[0];
  return [g * (q[0] + b * along), q[1] + k * n[0], q[2] + k * n[1], q[3] + k * n[2]];
}

/**
 * A parent of mass M and lab momentum P (3-vector) decays to m1 and m2, the first daughter flying along the unit
 * vector u in the parent's rest frame. Returns both daughters' 4-vectors in the rest frame and in the lab.
 */
export function decay(M, m1, m2, P, u) {
  const p = pstar(M, m1, m2), E1 = estar(M, m1, m2), E2 = M - E1;
  const rest1 = [E1, p * u[0], p * u[1], p * u[2]], rest2 = [E2, -p * u[0], -p * u[1], -p * u[2]];
  return { pstar: p, rest: [rest1, rest2], lab: [boost(rest1, M, P), boost(rest2, M, P)] };
}

/** βγ = p / m, and the mean flight distance βγcτ in metres. */
export const betaGamma = (p, m) => p / m;
export const meanFlight = (p, name) => betaGamma(p, MASS[name]) * C_M_PER_S * meanLife(name);

/** A seeded generator, uniform in [0, 1) (mulberry32). */
export const mulberry32 = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** A unit vector uniform on the sphere (all directions equally likely, as for a spinless parent). */
export const isotropic = (rnd) => { const z = 2 * rnd() - 1, a = 2 * Math.PI * rnd(), s = Math.sqrt(1 - z * z); return [s * Math.cos(a), s * Math.sin(a), z]; };
/** A standard normal deviate (Box–Muller). */
export const gauss = (rnd) => { const u = 1 - rnd(), v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
