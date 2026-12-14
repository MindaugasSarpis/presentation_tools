// The lecture scene's scanner and tracer, taken from outreach_talks talk/smarttech
// components/scenes/pet-ring.js (the constants, the crystal placement, crystalAt, the event generator
// and its random numbers) with the rendering left out. Units: metres; the scanner's axis is z.

export const TAU = Math.PI * 2;

// ---- the scanner ----
export const R_IN = 0.41;                        // bore radius: the crystals' front faces
export const DEPTH = 0.024, PITCH = 0.007, CRY = 0.0058;
export const N_MOD = 48, NC = 7;                 // modules around, crystals across one
export const N_BLK = 4, NR = 5, BLK_GAP = 0.004;
export const BLK_LEN = NR * PITCH, N_ROWS = N_BLK * NR;
export const HALF_Z = (N_BLK * BLK_LEN + (N_BLK - 1) * BLK_GAP) / 2;
export const N_CRY = N_MOD * NC * N_ROWS;
export const D_ANG = TAU / N_MOD;
export const R_BOARD = R_IN + DEPTH + 0.0015 + 0.007, BOARD_T = 0.014;
export const R_SHELL_IN = 0.454, R_SHELL_OUT = 0.476, SHELL_HALF = HALF_Z + 0.012;

// ---- the tracer (never drawn in the lecture) ----
export const HOT = { x: -0.055, y: 0.032, s: 0.006 };          // a small tumour: sigma 6 mm
export const BODY = { x: 0, y: -0.008, a: 0.17, b: 0.115 };    // the faint background: a body's cross-section
export const HOT_FRAC = 0.42;
// the lecture's first events: where from, and the in-plane angle of the photon pair
export const SCRIPT = [
  { hot: true, phi: 0.55 }, { hot: true, phi: 2.45 }, { hot: false, phi: 1.35 },
  { hot: true, phi: 1.62 }, { hot: true, phi: 3.02 }, { hot: false, phi: 0.2 },
];

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const rowZ = new Float32Array(N_ROWS);
for (let b = 0; b < N_BLK; b++) for (let j = 0; j < NR; j++) rowZ[b * NR + j] = -HALF_Z + b * (BLK_LEN + BLK_GAP) + (j + 0.5) * PITCH;
export const blockZ = (b) => -HALF_Z + b * (BLK_LEN + BLK_GAP) + BLK_LEN / 2;

/** Every crystal: its centre, its module's angle, and the middle of its front face (where a line of response ends). */
export function crystals() {
  const out = new Array(N_CRY);
  for (let m = 0; m < N_MOD; m++) {
    const ca = Math.cos(m * D_ANG), sa = Math.sin(m * D_ANG);
    for (let i = 0; i < NC; i++) {
      const u = (i - (NC - 1) / 2) * PITCH, rad = R_IN + DEPTH / 2;
      for (let r = 0; r < N_ROWS; r++) {
        const id = (m * NC + i) * N_ROWS + r;
        const x = ca * rad - sa * u, y = sa * rad + ca * u, z = rowZ[r];
        out[id] = {
          id, m, i, r, angle: m * D_ANG, centre: [x, y, z],
          end: [x - ca * (DEPTH / 2 + 0.001), y - sa * (DEPTH / 2 + 0.001), z],
          front: [x - ca * (DEPTH / 2 + 0.004), y - sa * (DEPTH / 2 + 0.004), z],
        };
      }
    }
  }
  return out;
}
export const crystalId = (m, i, r) => (m * NC + i) * N_ROWS + r;

/** The crystal a photon stops in, from where it meets the bore. */
export function crystalAt(x, y, z) {
  let ang = Math.atan2(y, x);
  if (ang < 0) ang += TAU;
  const m = Math.round(ang / D_ANG) % N_MOD;
  const da = ang - Math.round(ang / D_ANG) * D_ANG;
  const i = Math.min(NC - 1, Math.max(0, Math.round(R_IN * Math.tan(da) / PITCH + (NC - 1) / 2)));
  const zz = z + HALF_Z;
  const b = Math.min(N_BLK - 1, Math.max(0, Math.floor(zz / (BLK_LEN + BLK_GAP))));
  const j = Math.min(NR - 1, Math.max(0, Math.floor((zz - b * (BLK_LEN + BLK_GAP)) / PITCH)));
  return (m * NC + i) * N_ROWS + b * NR + j;
}

/** How far a photon from o along ±d travels to the bore: [s1 along +d, s2 along -d]. */
export function reach(o, d) {
  const a = d[0] * d[0] + d[1] * d[1], b = o[0] * d[0] + o[1] * d[1], c = o[0] * o[0] + o[1] * o[1] - R_IN * R_IN;
  const root = Math.sqrt(b * b - a * c);
  return [(-b + root) / a, (b + root) / a];
}

/**
 * The lecture's events, in its order and with its random numbers (seed 511): the six scripted ones, then
 * hot-spot and body decays at random. Each: where the positron stops (o), the unit direction of one photon
 * (d), the path lengths to the bore (s1, s2) and the two crystals (id1, id2).
 */
export function eventStream(seed = 511) {
  const rnd = mulberry32(seed);
  let spare = null, n = 0;
  const gauss = () => {
    if (spare !== null) { const s = spare; spare = null; return s; }
    let u, v, s;
    do { u = rnd() * 2 - 1; v = rnd() * 2 - 1; s = u * u + v * v; } while (s >= 1 || s === 0);
    const k = Math.sqrt(-2 * Math.log(s) / s);
    spare = v * k;
    return u * k;
  };
  return function next() {
    for (;;) {
      const script = SCRIPT[n];
      n++;
      let ox, oy, oz;
      const hot = script ? script.hot : rnd() < HOT_FRAC;
      if (hot) {
        ox = HOT.x + gauss() * HOT.s; oy = HOT.y + gauss() * HOT.s; oz = gauss() * HOT.s;
      } else {
        let x, y;
        do { x = rnd() * 2 - 1; y = rnd() * 2 - 1; } while (x * x + y * y > 1);
        ox = BODY.x + x * BODY.a; oy = BODY.y + y * BODY.b; oz = (rnd() * 2 - 1) * HALF_Z * 0.8;
      }
      let dx = 1, dy = 0, dz = 0, s1 = 0, s2 = 0, ok = false;
      for (let k = 0; k < 40 && !ok; k++) {
        const phi = script && k === 0 ? script.phi : rnd() * TAU;
        dz = (script ? 0.25 : 1) * (rnd() * 2 - 1) * 0.2;
        const q = Math.sqrt(1 - dz * dz);
        dx = Math.cos(phi) * q; dy = Math.sin(phi) * q;
        [s1, s2] = reach([ox, oy], [dx, dy]);
        ok = Math.abs(oz + dz * s1) < HALF_Z && Math.abs(oz - dz * s2) < HALF_Z;
      }
      if (!ok) continue;                       // the lecture drops such a decay too
      const id1 = crystalAt(ox + dx * s1, oy + dy * s1, oz + dz * s1), id2 = crystalAt(ox - dx * s2, oy - dy * s2, oz - dz * s2);
      return { o: [ox, oy, oz], d: [dx, dy, dz], s1, s2, id1, id2, hot };
    }
  };
}

/**
 * The same tracer seen by a ring that keeps only pairs in its own plane (as a scanner with septa between
 * its crystal rings does): each decay's pair flies at a random angle in the slice and is always caught.
 * Not the lecture's: it is what the reconstruction step back-projects. Each: o and d as above, s1, s2.
 */
export function sliceStream(seed = 2026) {
  const rnd = mulberry32(seed);
  let spare = null;
  const gauss = () => {
    if (spare !== null) { const s = spare; spare = null; return s; }
    let u, v, s;
    do { u = rnd() * 2 - 1; v = rnd() * 2 - 1; s = u * u + v * v; } while (s >= 1 || s === 0);
    const k = Math.sqrt(-2 * Math.log(s) / s);
    spare = v * k;
    return u * k;
  };
  return function next() {
    let ox, oy;
    if (rnd() < HOT_FRAC) { ox = HOT.x + gauss() * HOT.s; oy = HOT.y + gauss() * HOT.s; } else {
      let x, y;
      do { x = rnd() * 2 - 1; y = rnd() * 2 - 1; } while (x * x + y * y > 1);
      ox = BODY.x + x * BODY.a; oy = BODY.y + y * BODY.b;
    }
    const phi = rnd() * TAU, d = [Math.cos(phi), Math.sin(phi)];
    const [s1, s2] = reach([ox, oy], d);
    return { o: [ox, oy], d, s1, s2 };
  };
}
