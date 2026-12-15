// The lecture scene's chip and its particles, taken from the World of Particles core timepix.js (this
// package's timepix 1.0.0: outreach_talks talk/smarttech, components/scenes/timepix.js): the chip's sizes and
// the four kinds of hit (which pixels a gamma, an electron, a muon and an alpha light, and with how much
// charge), with the rendering and the camera left out. Units: millimetres, as there; the matrix lies in
// the x-z plane with its centre at the origin. Random numbers come from the generator handed in (the
// lecture draws Math.random; here every draw is seeded).

// ---- the chip ----
export const N = 256;
export const PITCH = 0.055;
export const HALF = (N * PITCH) / 2;          // 7.04
export const SENSOR = 14.9;                   // sensor edge, guard ring included
export const SENSOR_T = 0.3;
export const GAP = 0.02;                      // between the sensor and the readout chip: the bump bonds
export const GUARD = [0.13, 0.26];            // the guard ring's two lines, from the matrix's edge
export const CHIP_T = 0.5;
export const CHIP_W = 14.3;
export const CHIP_Z0 = -7.3, CHIP_Z1 = 9.2;   // the readout chip's periphery sticks out on +z
export const WIRES = 110;                     // wire bonds from the periphery to the carrier board
export const WIRE_X = 6.6;                    // they span ±6.6 mm
export const PAD = [0.075, 0.16];             // a bond pad
export const PAD_CHIP_Z = CHIP_Z1 - 0.3, PAD_BOARD_Z = CHIP_Z1 + 0.85;
export const Q_MAX = 1.6;                     // a pixel's charge saturates here (the lecture's units)

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A wire bond's path, as the lecture draws it: from its pad on the chip up and over to its pad on the board. */
export function wire(i, chipTop, boardTop, seg = 8) {
  const x0 = -WIRE_X + (2 * WIRE_X * i) / (WIRES - 1), x1 = x0 * 1.06;
  const pts = [];
  for (let j = 0; j <= seg; j++) {
    const s = j / seg;
    pts.push([x0 + (x1 - x0) * s, chipTop + (boardTop - chipTop) * s * s + 0.01 + 0.2 * 4 * s * (1 - s), PAD_CHIP_Z + (PAD_BOARD_Z - PAD_CHIP_Z) * s]);
  }
  return { x0, x1, pts };
}

/**
 * The lecture's particles. hits(kind, x, y) gives what one particle leaves at pixel (x, y) (fractional pixel
 * coordinates from the matrix's corner): { kind, groups: [{ delay, pixels: [[ix, iy, dq], ...] }], path },
 * where a group's pixels light together `delay` seconds after the particle arrives (a muon's line grows
 * along its path; the lecture's streak travels 60 mm/s) and path is { from, to } in millimetres.
 */
export function particles(rnd) {
  const gauss = () => { const u = 1 - rnd(), v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const lerp = (a, b, s) => a + (b - a) * s;
  const world = (px) => px * PITCH - HALF;
  const SPEED = 60;
  const put = (g, x, y, dq) => {
    const ix = Math.floor(x), iy = Math.floor(y);
    if (ix < 0 || iy < 0 || ix >= N || iy >= N) return;
    g.pixels.push([ix, iy, dq]);
  };
  // an electron scattering to a stop: more charge and more turns towards the end
  function electronPath(g, x, y, th, n, q0, q1) {
    let k = gauss() * 0.06;
    for (let i = 0; i < n; i++) {
      const s = i / n;
      k = k * 0.92 + gauss() * 0.05;
      th += k + gauss() * 0.09 * (1 + 2.5 * s);
      if (rnd() < 0.035) th += (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 0.8);
      x += Math.cos(th) * 0.5; y += Math.sin(th) * 0.5;
      put(g, x, y, lerp(q0, q1, s * s) * (0.75 + 0.5 * rnd()));
    }
    put(g, x, y, q1 * 1.2);
  }
  // from above, stopping in the sensor at pixel (x, y), `depth` mm under its top
  function fromAbove(x, y, depth) {
    const zen = rnd() * 0.9, phi = rnd() * 2 * Math.PI, L = 11;
    const wx = world(x), wz = world(y);
    return { from: [wx + Math.sin(zen) * Math.cos(phi) * L, Math.cos(zen) * L, wz + Math.sin(zen) * Math.sin(phi) * L], to: [wx, -depth, wz] };
  }
  function hits(kind, x, y, o = {}) {
    if (kind === 'gamma') {
      const path = fromAbove(x, y, 0.12), g = { delay: 0, pixels: [] };
      put(g, x, y, 0.3 + rnd() * 0.45);
      if (o.share ?? rnd() < 0.55) {
        const d = rnd() < 0.5 ? [rnd() < 0.5 ? -1 : 1, 0] : [0, rnd() < 0.5 ? -1 : 1];
        put(g, x + d[0], y + d[1], 0.15 + rnd() * 0.3);
        if (o.share ?? rnd() < 0.4) put(g, x + d[1], y + d[0], 0.1 + rnd() * 0.2);
      }
      return { kind, groups: [g], path };
    }
    if (kind === 'electron') {
      const path = fromAbove(x, y, 0.05), g = { delay: 0, pixels: [] };
      electronPath(g, x, y, o.th ?? rnd() * 2 * Math.PI, o.n ?? 30 + Math.floor(rnd() * 80), 0.15, 0.42);
      return { kind, groups: [g], path };
    }
    if (kind === 'alpha') {
      const path = fromAbove(x, y, 0.02), g = { delay: 0, pixels: [] };
      const sg = o.sigma ?? 1.25 + rnd() * 0.6, r = Math.ceil(sg * 2.8);
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
        const dx = Math.floor(x) + i + 0.5 - x, dy = Math.floor(y) + j + 0.5 - y;
        const q = 2.4 * Math.exp(-(dx * dx + dy * dy) / (2 * sg * sg));
        if (q > 0.04) put(g, x + i, y + j, q);
      }
      return { kind, groups: [g], path };
    }
    // muon: nearly parallel to the surface, in at the top face, out at the bottom
    const th = o.th ?? rnd() * 2 * Math.PI, c = Math.cos(th), s = Math.sin(th);
    const Lpx = o.length ?? 90 + rnd() * 170, back = Lpx * (o.back ?? 0.3 + rnd() * 0.4);
    const x0 = x - c * back, y0 = y - s * back;
    const Lmm = Lpx * PITCH, lead = 14, slope = SENSOR_T / Lmm;
    const path = {
      from: [world(x0) - c * lead, slope * lead, world(y0) - s * lead],
      to: [world(x0) + c * (Lmm + 0.6), -SENSOR_T - slope * 0.6, world(y0) + s * (Lmm + 0.6)],
      lead: lead / SPEED,
    };
    const steps = Math.floor(Lpx * 2), per = 24, groups = [];
    for (let i = 0; i < steps; i += per) {
      const g = { delay: (i * 0.5 * PITCH) / SPEED, pixels: [] };
      for (let j = i; j < Math.min(i + per, steps); j++) {
        const mx = x0 + c * j * 0.5, my = y0 + s * j * 0.5;
        put(g, mx, my, 0.2 * (0.7 + 0.6 * rnd()));
        if (rnd() < 0.012) electronPath(g, mx, my, th + (rnd() < 0.5 ? -1 : 1) * (0.6 + rnd()), 6 + Math.floor(rnd() * 12), 0.14, 0.3);
      }
      groups.push(g);
    }
    return { kind, groups, path };
  }
  // the lecture's mix of random particles: half gammas, then electrons, a few muons and alphas
  const any = () => { const r = rnd(); return r < 0.50 ? 'gamma' : r < 0.88 ? 'electron' : r < 0.94 ? 'muon' : 'alpha'; };
  return { hits, any };
}

/** The charge each pixel holds after these particles: a Float32Array(N * N), a pixel saturating at Q_MAX. */
export function frame(list, into = new Float32Array(N * N)) {
  for (const p of list) for (const g of p.groups) for (const [ix, iy, dq] of g.pixels) into[iy * N + ix] = Math.min(into[iy * N + ix] + dq, Q_MAX);
  return into;
}
