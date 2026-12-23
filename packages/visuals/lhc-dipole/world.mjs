// The escape of lhc-dipole's scene spec (scene.yaml, part `world`, form gltf-builder): everything the explainer draws
// but the power converter of the circuit diagram (the spec's one solid part). The geometry and the field of the cut
// are the `dipole` core's (packages/visuals/dipole/dipole.js 1.1.0: its radii, its coil blocks, its traceField),
// checked against the LHC Design Report (facts.md). The pieces, each under its own node:
//
//   magnet   one LHC main dipole at life size (metres): the cold mass and its cryostat, cut across at z = 0, 15 m
//            long behind the cut. Its parts are built from their cross-sections (the cut face to scale) and run the
//            length of the magnet. `lid` is the upper half of its first LID metres: hidden, it opens the magnet along
//            the beams. Overlays on the cut face: the field lines (field), the current's direction in the coil
//            (current), the ideal cos-theta layer (costheta), the forces on the coil (forces), the bunches in the two
//            pipes (beams), the normal zone of a quench (quench).
//   arc      the neighbouring magnets along the ring, at life size, on the bending radius.
//   push     the force on a moving charge: a proton crossing a field that points up, bent sideways.
//   ring     the LHC at 1:100: eight arcs of 154 dipoles each and eight straight sections, one beam going round.
//   cable    the Rutherford cable of the inner layer at 10 times life size: 28 strands, flattened and transposed.
//   strand   one strand of that cable cut across at 100 times life size, beside the cable: niobium-titanium
//            filaments in copper.
//   circuit  a schematic of the dipole circuit of one sector: magnets in series, a diode across each.
//
// Colour is kept for two things: the two field directions and the two beams. A beam and the field that bends it share
// a colour: blue where the field points up and for the beam in that pipe, orange where it points down and for the
// other beam. Everything else is in neutral tones (steels by their lightness, the cable's copper a warm grey; white
// for vectors, the current's symbols and the circuit).
//
// The look (the visual pass of 23 Dec 2026). Scienced's viewer lights a model with one sun, a studio room for
// reflections and the Khronos neutral tone map, which crushes tones under about 0.08 (linear) and lets a light steel
// clip to white. So:
//   - a cut surface is unlit (material `flat`) and its tone is the part's: the yoke darkest, then the vessel, the
//     shell, the collars, the shield, the pipes; a pool of light on the cold mass (the core's 1.1.0), as a factor on
//     the tones that falls off toward the vessel's rim;
//   - what lies behind a cut (the inside of the vessel, of the shield, of a pipe) is unlit too and dark, its shading
//     drawn in, so the face reads flat. Unlit faces and insides cost a phone little: with them lit, and the model
//     casting shadows, the software-GL proxy drew a face-on step in 70 to 230 ms a frame. Nothing casts a shadow now;
//     the vessels seen from outside (material `steel`) and the cable are still lit;
//     the face-on cameras of scene.yaml stay within the cold mass's radius of the magnet's axis, since from outside
//     it the lit outer wall of the shell shows beside the face;
//   - overlays (field lines, arrows, symbols) lie on a dark casing, so they hold on any tone under them;
//   - positions are on a binary grid a piece (they pack well), normals on 1/127.
//
//   build(g, ctx) → { clips, anchors, stats }
import { createHash } from 'node:crypto';
import { Geo, v3, quat, linRgb, TAU } from '../lib/scienced/shapes.mjs';

const rad = (d) => (d * Math.PI) / 180;
const smooth = (k) => k * k * (3 - 2 * k);
const clamp01 = (x) => Math.min(1, Math.max(0, x));

// ---- the machine (metres): the dipole core's numbers, facts.md checks each against the Design Report -------------
const AP = 0.097;                                   // an aperture's centre from the magnet's axis (194 mm apart)
const R_VES = 0.457, R_VES_IN = 0.445;              // the vacuum vessel (914 mm outside)
const R_SH0 = 0.372, R_SH1 = 0.377;                 // the thermal shield
const R_CM = 0.285, R_YOKE = 0.275;                 // the cold mass's shell (570 mm), the iron yoke inside (550 mm)
const COLLAR = 0.100;                               // the collars: a stadium round both apertures
const R_COL = 0.0605;                               // the collars' hole round a coil
const R_COIL0 = 0.028, R_COIL1 = 0.0434, R_COIL2 = 0.0439, R_COIL3 = 0.0593;   // inner layer, outer layer
const R_BORE = 0.025, R_TUBE = 0.0265;              // the beam pipe (the cold bore)
const HX_Y = 0.18, HX_R0 = 0.027, HX_R1 = 0.030;    // the heat exchanger tube
const LEN = 15.0;                                   // the cut magnet's vessel, behind the cut (the model's length)
const LID = 3.0;                                    // the lid: the upper half of the first metres
// a coil quadrant, degrees from the midplane: [from, to, turns] (15 turns inner, 25 outer)
const INNER = [[0.4, 18, 5], [21, 38.6, 5], [47, 57.6, 3], [65, 72, 2]];
const OUTER = [[0.5, 31.5, 16], [35, 52.5, 9]];
// the arc's half cell (JINST §2.1): 53.45 m, three dipoles and a short straight section in a 6.63 m cryostat; the
// slots' split and the vessels' lengths in them are the model's
const HALF_CELL = 53.45, SSS = 6.63, PITCH = (HALF_CELL - SSS) / 3;
const JOIN = PITCH - LEN;                           // the join between two vessels: what a dipole's slot leaves
const R_BEND = 2803.95;                             // the bending radius
const BUNCH_GAP = 7.5;                              // 25 ns

export async function build(g, ctx) {
const anchors = [];
const NOSHADOW = { castShadow: false };

// ---------------------------------------------------------------- materials
const pbr = (name, rgb, metallic, roughness, more = {}) => g.material({ name, pbrMetallicRoughness: { baseColorFactor: rgb.length === 4 ? rgb : [...rgb, 1], metallicFactor: metallic, roughnessFactor: roughness }, ...more });
const unlit = (name, rgba, more = {}) => g.material({
  name, pbrMetallicRoughness: { baseColorFactor: rgba.length === 4 ? rgba : [...rgba, 1], metallicFactor: 0, roughnessFactor: 1 },
  extensions: { KHR_materials_unlit: {} }, ...more,
});
const BLEND = { alphaMode: 'BLEND' }, BOTH = { doubleSided: true };
// the two colours: up (and the beam bent by it) and down (and the other beam)
const UP = linRgb(0.30, 0.64, 1.0), DOWN = linRgb(1.0, 0.52, 0.16);
const WHITE = linRgb(0.92, 0.93, 0.95), GREY = linRgb(0.55, 0.56, 0.58), DIM = linRgb(0.30, 0.305, 0.32);
const INK = [0.004, 0.004, 0.005];                  // the casing under an overlay
// neutral steels, told apart by lightness as the core's cut face is; the tones are for the matte cut, which the viewer's
// light about doubles (a tone of 0.35 is drawn at about 0.44)
const T = {
  vessel: linRgb(0.285, 0.29, 0.305), shield: linRgb(0.45, 0.455, 0.47), shell: linRgb(0.315, 0.32, 0.335),
  yoke: linRgb(0.215, 0.22, 0.235), collar: linRgb(0.355, 0.36, 0.375), pipe: linRgb(0.53, 0.535, 0.55),
  hx: linRgb(0.39, 0.395, 0.41), cable: linRgb(0.505, 0.445, 0.385), wedge: linRgb(0.33, 0.31, 0.29), ins: linRgb(0.14, 0.14, 0.145),
  paint: linRgb(0.40, 0.405, 0.42), sleeve: linRgb(0.62, 0.625, 0.64), foot: linRgb(0.22, 0.222, 0.23),
};
// A cut face is unlit, so its tone is drawn as the viewer's light gave it on a matte face toward the viewer (measured
// on the stills of the lit version: 1.82 x the tone plus 0.037 of reflection; the reflection varied across a face).
const faceOf = (tone, k = 1) => [tone[0] * k * 1.9 + 0.03, tone[1] * k * 1.9 + 0.03, tone[2] * k * 1.9 + 0.03];
// Behind a cut (the inside of a vessel, a shield, a pipe): dark, shaded by where the wall faces, as one fixed light
// from the upper right front and a sky would shade it
const INSIDE = [0.068, 0.068, 0.074];
const SUN = v3.norm([5, 9, 4]);
const shadeOf = (n) => 0.45 + 0.35 * (0.5 + 0.5 * n[1]) + 0.35 * Math.max(0, v3.dot(n, SUN));
const M = {
  flat: unlit('flat', [1, 1, 1, 1], BOTH),                       // cut faces and what lies behind them: vertex colours, the shading drawn in
  steel: pbr('steel', [1, 1, 1], 0.3, 0.55, BOTH),               // walls, vessels, fittings: vertex colours
  cable: pbr('cable', [1, 1, 1], 0.55, 0.42, BOTH),
  marks: unlit('marks', [1, 1, 1, 1], BOTH),                     // turn lines and the like: vertex colours
  glow: unlit('glow', [1, 1, 1, 1], { ...BLEND, ...BOTH }),      // vertex colours and alpha
  solidGlow: unlit('light', [1, 1, 1, 1], BOTH),
};
// a mesh's arrays on a binary grid: positions on 1/grid, normals on 1/127 (such floats pack well)
const out = (geo, grid, opts) => {
  const o = geo.out(opts);
  for (let i = 0; i < o.position.length; i++) o.position[i] = Math.round(o.position[i] * grid) / grid;
  if (o.normal) for (let i = 0; i < o.normal.length; i++) o.normal[i] = Math.round(o.normal[i] * 127) / 127;
  return o;
};
const snapped = (list, grid) => Float32Array.from(list, (x) => Math.round(x * grid) / grid);
const G_MAG = 32768, G_ARC = 1024, G_RING = 8, G_PUSH = 4096, G_CABLE = 1048576, G_CIRCUIT = 4096;
const empty = (name, parent, t) => { anchors.push(name); return g.node({ name, parent, t }); };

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

// ---------------------------------------------------------------- flat marks (in a plane z)
const ringMark = (geo, [x, y], r0, r1, z, col, n = 28) => { const i0 = geo.count; for (let s = 0; s <= n; s++) { const a = (s / n) * TAU; geo.vert([x + r0 * Math.cos(a), y + r0 * Math.sin(a), z], [0, 0, 1], col); geo.vert([x + r1 * Math.cos(a), y + r1 * Math.sin(a), z], [0, 0, 1], col); } for (let s = 0; s < n; s++) { const a = i0 + s * 2; geo.I.push(a, a + 1, a + 3, a, a + 3, a + 2); } };
const bar = (geo, p0, p1, w, z, col) => { const d = v3.norm([p1[0] - p0[0], p1[1] - p0[1], 0]), n = [-d[1] * w / 2, d[0] * w / 2]; geo.poly([[p0[0] - n[0], p0[1] - n[1], z], [p1[0] - n[0], p1[1] - n[1], z], [p1[0] + n[0], p1[1] + n[1], z], [p0[0] + n[0], p0[1] + n[1], z]], col, [0, 0, 1]); };
const arrow2d = (geo, p0, p1, w, head, z, col) => {
  const d = v3.norm([p1[0] - p0[0], p1[1] - p0[1], 0]), n = [-d[1], d[0]], b = [p1[0] - d[0] * head, p1[1] - d[1] * head];
  bar(geo, p0, b, w, z, col);
  geo.poly([[b[0] - n[0] * head * 0.55, b[1] - n[1] * head * 0.55, z], [p1[0], p1[1], z], [b[0] + n[0] * head * 0.55, b[1] + n[1] * head * 0.55, z]], col, [0, 0, 1]);
};
// a ribbon along a polyline in the plane z, w wide; col: rgba or a function of the point
const ribbonZ = (geo, pts, w, z, col) => {
  const i0 = geo.count;
  pts.forEach((p, k) => {
    const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)];
    const t = v3.norm([b[0] - a[0], b[1] - a[1], 0]), n = [-t[1] * w / 2, t[0] * w / 2], c = typeof col === 'function' ? col(p) : col;
    geo.vert([p[0] - n[0], p[1] - n[1], z], [0, 0, 1], c); geo.vert([p[0] + n[0], p[1] + n[1], z], [0, 0, 1], c);
  });
  for (let k = 0; k < pts.length - 1; k++) { const a = i0 + k * 2; geo.I.push(a, a + 1, a + 3, a, a + 3, a + 2); }
};
// a ring along x from x0 to x1, between the radii r0 and r1: its outer wall and its two flat sides
const ringX = (geo, x0, x1, r0, r1, seg, col) => {
  geo.tubeX(x0, x1, r1, r1, seg, col, col);
  for (const [x, up] of [[x0, -1], [x1, 1]]) {
    const i0 = geo.count;
    for (let s = 0; s <= seg; s++) { const a = (s / seg) * TAU, ca = Math.cos(a), sa = Math.sin(a); geo.vert([x, r0 * ca, r0 * sa], [up, 0, 0], col); geo.vert([x, r1 * ca, r1 * sa], [up, 0, 0], col); }
    for (let s = 0; s < seg; s++) { const a = i0 + s * 2; if (up > 0) geo.I.push(a, a + 1, a + 3, a, a + 3, a + 2); else geo.I.push(a, a + 3, a + 1, a, a + 2, a + 3); }
  }
  return geo;
};

// ---------------------------------------------------------------- solids from cross-sections
// A cell: a region of the cut in polar terms round a centre c, between the angles a0 and a1 (radians,
// counter-clockwise), from rin(a) to rout(a). `breaks` are angles the sampling must hit (corners, tangents).
// Extruded along z from z0 to z1. What is drawn of it:
//   face   its cut surface at z1, into F (unlit), in the part's tone under the pool of light;
//   outer, inner   its walls along rout and rin: 'tone' (seen from outside, into Wt, lit) or 'dark' (behind the cut,
//          into F.dark, unlit: a little of the part's tone at the rim, dark from RIM metres in, shaded by where it
//          faces). F.dark is drawn after F's faces, which hide most of it. Walls no view can reach are not drawn;
//   mid    [from, to]: where an end of the cell lies on the midplane (y = 0), that surface between two z, into F.
function angles(a0, a1, n, breaks = []) {
  const s = new Set();
  for (let i = 0; i <= n; i++) s.add(+(a0 + (a1 - a0) * i / n).toFixed(9));
  for (const b of breaks) if (b > a0 && b < a1) s.add(+b.toFixed(9));
  return [...s].sort((x, y) => x - y);
}
const pool = (x, y) => 1 - 0.38 * smooth(clamp01((Math.hypot(x, y) - 0.10) / (R_VES - 0.10)));
const RIM = 0.15;
function cell(F, Wt, { c = [0, 0], a0 = 0, a1 = TAU, rin, rout, n = 64, breaks = [] }, z0, z1, tone, { face = true, outer = null, inner = null, mid = null } = {}) {
  const A = angles(a0, a1, n, breaks);
  const ri = typeof rin === 'function' ? rin : () => rin, ro = typeof rout === 'function' ? rout : () => rout;
  const P = (a, r, z) => [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a), z];
  const lit = (p) => [...faceOf(tone, pool(p[0], p[1])), 1];
  if (face) {
    const i0 = F.count;
    for (const a of A) { const p = P(a, ri(a), z1), q = P(a, ro(a), z1); F.vert(p, [0, 0, 1], lit(p)); F.vert(q, [0, 0, 1], lit(q)); }
    for (let k = 0; k < A.length - 1; k++) { const a = i0 + k * 2; F.I.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  }
  // a wall along the curve r(a), outward (sgn 1) or toward the centre (sgn -1)
  const wall = (r, sgn, mode) => {
    const pts = A.map((a) => P(a, r(a), 0));
    const dark = mode === 'dark';
    const zs = dark && z1 - z0 > RIM ? [z1, z1 - RIM, z0] : [z1, z0], m = zs.length;
    // (no rim where the cut is not at z = 0: behind the lid such a rim would show through the gaps as a lighter band)
    const rim = z1 < -1e-6 ? INSIDE : v3.lerp(INSIDE, faceOf(tone), 0.3), cols = dark ? [rim, INSIDE, INSIDE] : [tone, tone];
    const Wg = dark ? F.dark : Wt, i0 = Wg.count;
    pts.forEach((p, k) => {
      const pa = pts[Math.max(0, k - 1)], pb = pts[Math.min(pts.length - 1, k + 1)];
      const t = v3.norm([pb[0] - pa[0], pb[1] - pa[1], 0]), nn = [t[1] * sgn, -t[0] * sgn, 0], sh = dark ? shadeOf(nn) : 1;
      zs.forEach((z, j) => Wg.vert([p[0], p[1], z], nn, [cols[j][0] * sh, cols[j][1] * sh, cols[j][2] * sh, 1]));
    });
    for (let k = 0; k < A.length - 1; k++) for (let j = 0; j < m - 1; j++) {
      const a = i0 + k * m + j, b = a + m;                       // a: (k, nearer the cut), a + 1: (k, further), b: (k + 1, ...)
      if (sgn > 0) Wg.I.push(a + 1, b + 1, b, a + 1, b, a); else Wg.I.push(a + 1, b, b + 1, a + 1, a, b);
    }
  };
  if (outer) wall(ro, 1, outer);
  if (inner && ri(A[0]) > 1e-6) wall(ri, -1, inner);
  if (mid && Math.abs(c[1]) < 1e-9) for (const a of [a0, a1]) {
    if (Math.abs(Math.sin(a)) > 1e-7) continue;
    const xa = P(a, ri(a), 0)[0], xb = P(a, ro(a), 0)[0], x0 = Math.min(xa, xb), x1 = Math.max(xa, xb);
    const q = [[x0, 0, mid[1]], [x1, 0, mid[1]], [x1, 0, mid[0]], [x0, 0, mid[0]]];
    F.poly(q, q.map(lit), [0, 1, 0]);
  }
}
// a ring round the magnet's axis from z0 to z1 between two radii and two angles: its outer wall and its two sides
function ringZ(geo, z0, z1, r0, r1, a0, a1, n, col) {
  const A = angles(a0, a1, n);
  let i0 = geo.count;
  for (const a of A) { const u = [Math.cos(a), Math.sin(a), 0]; geo.vert([r1 * u[0], r1 * u[1], z1], u, col); geo.vert([r1 * u[0], r1 * u[1], z0], u, col); }
  for (let k = 0; k < A.length - 1; k++) { const a = i0 + k * 2; geo.I.push(a + 1, a + 3, a + 2, a + 1, a + 2, a); }
  for (const [z, up] of [[z1, 1], [z0, -1]]) {
    i0 = geo.count;
    for (const a of A) { geo.vert([r0 * Math.cos(a), r0 * Math.sin(a), z], [0, 0, up], col); geo.vert([r1 * Math.cos(a), r1 * Math.sin(a), z], [0, 0, up], col); }
    for (let k = 0; k < A.length - 1; k++) { const a = i0 + k * 2; if (up > 0) geo.I.push(a, a + 1, a + 3, a, a + 3, a + 2); else geo.I.push(a, a + 3, a + 1, a, a + 2, a + 3); }
  }
}

// ---- the parts of the cut, as cells. Each is split at the midplane (y = 0) into a lower and an upper half, so the
// upper half of the first LID metres can be lifted off. A cell's halves: angles [π, 2π] and [0, π] round its centre.
const LOWER = [Math.PI, TAU], UPPER = [0, Math.PI];
// the collars: round an aperture centred at (sx·AP, 0), out to the stadium (a circle of COLLAR on the outer side;
// the lines y = ±COLLAR and the midline x = 0 on the inner side)
const collarOut = (sx) => (a) => {
  const ca = Math.cos(a) * sx, sa = Math.abs(Math.sin(a));
  if (ca >= 0) return COLLAR;
  return Math.min(sa > 1e-9 ? COLLAR / sa : Infinity, AP / -ca);
};
const collarBreaks = (sx) => { const k = Math.atan2(COLLAR, AP); return sx > 0 ? [Math.PI / 2, Math.PI - k, Math.PI + k, 1.5 * Math.PI] : [Math.PI / 2, k, TAU - k, 1.5 * Math.PI]; };
// the yoke: from the stadium (seen from the magnet's axis) out to R_YOKE, round the heat exchanger's hole
const stadiumR = (a) => {
  const ca = Math.abs(Math.cos(a)), sa = Math.abs(Math.sin(a));
  // the ray from the origin meets the flat (y = COLLAR, |x| < AP) or the round end (|x| > AP)
  const tFlat = sa > 1e-9 ? COLLAR / sa : Infinity;
  if (tFlat * ca <= AP) return tFlat;
  // |(t·ca - AP, t·sa)| = COLLAR  →  t² - 2·t·ca·AP + AP² - COLLAR² = 0
  return ca * AP + Math.sqrt(Math.max(0, ca * ca * AP * AP - (AP * AP - COLLAR * COLLAR)));
};
const HX_HALF = Math.asin(HX_R1 / HX_Y);                    // the hole's half width, seen from the axis
const hxNear = (a) => HX_Y * Math.sin(a) - Math.sqrt(Math.max(0, HX_R1 * HX_R1 - (HX_Y * Math.cos(a)) ** 2));
const hxFar = (a) => HX_Y * Math.sin(a) + Math.sqrt(Math.max(0, HX_R1 * HX_R1 - (HX_Y * Math.cos(a)) ** 2));
const kS = Math.atan2(COLLAR, AP);
const yokeBreaks = [kS, Math.PI - kS, Math.PI + kS, TAU - kS];
const quadrant = (q, b0, b1) => (q === 0 ? [rad(b0), rad(b1)] : q === 1 ? [Math.PI - rad(b1), Math.PI - rad(b0)] : q === 2 ? [Math.PI + rad(b0), Math.PI + rad(b1)] : [TAU - rad(b1), TAU - rad(b0)]);

/** The cut's parts, a list of { part, tone, outer, inner, cells: [{ cell, half }] }; half 'lower' or 'upper'. */
function cutParts() {
  const parts = [];
  const halves = (cl) => [LOWER, UPPER].map(([a0, a1], h) => ({ half: h ? 'upper' : 'lower', cell: { ...cl, a0, a1, n: cl.n / 2 } }));
  const ring = (part, tone, r0, r1, c = [0, 0], n = 96, walls = {}) => parts.push({ part, tone, ...walls, cells: halves({ c, rin: r0, rout: r1, n }) });
  ring('vessel', T.vessel, R_VES_IN, R_VES, [0, 0], 128, { outer: 'tone', inner: 'dark' });
  ring('shield', T.shield, R_SH0, R_SH1, [0, 0], 128, { outer: 'dark', inner: 'dark' });
  ring('shell', T.shell, R_YOKE, R_CM, [0, 0], 128, { outer: 'dark' });
  // the yoke: lower half whole; upper half in three angular pieces round the heat exchanger's hole
  const yoke = { part: 'yoke', tone: T.yoke, cells: [] };
  yoke.cells.push({ half: 'lower', cell: { a0: Math.PI, a1: TAU, rin: stadiumR, rout: R_YOKE, n: 96, breaks: yokeBreaks } });
  yoke.cells.push({ half: 'upper', cell: { a0: 0, a1: Math.PI / 2 - HX_HALF, rin: stadiumR, rout: R_YOKE, n: 40, breaks: yokeBreaks } });
  yoke.cells.push({ half: 'upper', cell: { a0: Math.PI / 2 + HX_HALF, a1: Math.PI, rin: stadiumR, rout: R_YOKE, n: 40, breaks: yokeBreaks } });
  yoke.cells.push({ half: 'upper', cell: { a0: Math.PI / 2 - HX_HALF, a1: Math.PI / 2 + HX_HALF, rin: stadiumR, rout: hxNear, n: 16 } });
  yoke.cells.push({ half: 'upper', cell: { a0: Math.PI / 2 - HX_HALF, a1: Math.PI / 2 + HX_HALF, rin: hxFar, rout: R_YOKE, n: 16 } });
  parts.push(yoke);
  // the heat exchanger tube lies above the midplane: all of it goes with the upper half
  parts.push({ part: 'hx', tone: T.hx, inner: 'dark', cells: [{ half: 'upper', cell: { c: [0, HX_Y], a0: 0, a1: TAU, rin: HX_R0, rout: HX_R1, n: 48 } }] });
  for (const sx of [1, -1]) {
    const c = [sx * AP, 0], S = sx > 0 ? 'R' : 'L';
    parts.push({ part: `collar${S}`, tone: T.collar, cells: halves({ c, rin: R_COL, rout: collarOut(sx), n: 64, breaks: collarBreaks(sx) }) });
    // the coil: each block an annular sector, in every quadrant. The first block is drawn from the midplane (it
    // starts 0.4° or 0.5° off it: the insulation between the two halves), so the opened magnet shows cable there.
    // Between the blocks of a layer: the copper wedges; from the last block to the pole: the collar's nose.
    const coil = { part: `coil${S}`, tone: T.cable, cells: [] }, wedge = { part: `wedge${S}`, tone: T.wedge, cells: [] }, pole = { part: `pole${S}`, tone: T.collar, cells: [] };
    for (const [r0, r1, blocks] of [[R_COIL0, R_COIL1, INNER], [R_COIL2, R_COIL3, OUTER]]) for (const q of [0, 1, 2, 3]) {
      blocks.forEach(([b0, b1], i) => {
        const [a0, a1] = quadrant(q, i ? b0 : 0, b1);
        coil.cells.push({ half: q < 2 ? 'upper' : 'lower', cell: { c, a0, a1, rin: r0, rout: r1, n: Math.max(4, Math.round((b1 - b0) / 2)) } });
        const next = i < blocks.length - 1 ? blocks[i + 1][0] : 90, [g0, g1] = quadrant(q, b1, next);
        (i < blocks.length - 1 ? wedge : pole).cells.push({ half: q < 2 ? 'upper' : 'lower', cell: { c, a0: g0, a1: g1, rin: r0, rout: r1, n: Math.max(2, Math.round((next - b1) / 3)) } });
      });
    }
    parts.push(coil, wedge, pole);
    // between the layers, between the coil and the collars, between the coil and the pipe: insulation, a dark fill
    for (const [r0, r1] of [[R_COIL1, R_COIL2], [R_COIL3, R_COL], [R_TUBE, R_COIL0]]) ring(`ins${S}${r0}`, T.ins, r0, r1, c, 64);
    ring(`pipe${S}`, T.pipe, R_BORE, R_TUBE, c, 64, { inner: 'dark' });
    // the beam screen inside the cold bore: a tube 46.5 mm across with flats 36.9 mm apart (bare, inside), 1 mm wall
    // (the wall is the model's)
    const sOut = (rr, f) => (a) => Math.min(rr, f / Math.max(1e-9, Math.abs(Math.sin(a))));
    const fb = (rr, f) => { const k = Math.asin(f / rr); return [k, Math.PI - k, Math.PI + k, TAU - k]; };
    parts.push({ part: `screen${S}`, tone: T.pipe, outer: 'dark', inner: 'dark', cells: halves({ c, rin: sOut(0.02325, 0.01845), rout: sOut(0.02425, 0.01945), n: 96, breaks: [...fb(0.02325, 0.01845), ...fb(0.02425, 0.01945)] }) });
  }
  return parts;
}

// ================================================================ magnet: the cut, life size
const magnet = g.node({ name: 'magnet' });
{
  const face = new Geo(), wall = new Geo(), lidFace = new Geo(), lidWall = new Geo();
  face.dark = new Geo(); lidFace.dark = new Geo();
  for (const { tone, cells, outer = null, inner = null } of cutParts()) {
    for (const { half, cell: cl } of cells) {
      if (half === 'lower') cell(face, wall, cl, -LEN, 0, tone, { outer, inner, mid: [-LID, 0] });
      else {
        // the upper half: behind the lid, with its face at -LID; and the lid itself, from -LID to 0
        cell(face, wall, cl, -LEN, -LID, tone, { outer, inner });
        cell(lidFace, lidWall, cl, -LID, 0, tone, { outer, inner });
      }
    }
  }
  // the vessel from outside: stiffening rings where it stands on its three feet, a flange at its far end (their
  // sizes and places are the model's)
  const PAINT = [...T.paint, 1], FOOT = [...T.foot, 1];
  for (const zc of [-2.1, -7.5, -12.9]) {
    if (zc > -LID) { ringZ(wall, zc - 0.05, zc + 0.05, R_VES, R_VES + 0.02, Math.PI, TAU, 64, PAINT); ringZ(lidWall, zc - 0.05, zc + 0.05, R_VES, R_VES + 0.02, 0, Math.PI, 64, PAINT); }
    else ringZ(wall, zc - 0.05, zc + 0.05, R_VES, R_VES + 0.02, 0, TAU, 128, PAINT);
    wall.box([0, -R_VES - 0.085, zc], [0.52, 0.19, 0.22], FOOT).box([0, -R_VES - 0.195, zc], [0.72, 0.03, 0.32], FOOT);
  }
  ringZ(wall, -LEN, -LEN + 0.07, 0.40, 0.495, 0, TAU, 128, PAINT);
  face.merge(face.dark); lidFace.merge(lidFace.dark);             // the faces first: they hide most of what is behind
  g.node({ name: 'magnet_body', parent: magnet, mesh: g.mesh('magnet_body', [{ geo: out(face, G_MAG, { unlit: true }), material: M.flat }, { geo: out(wall, G_MAG), material: M.steel }]), extras: NOSHADOW });
  g.node({ name: 'lid', parent: magnet, mesh: g.mesh('lid', [{ geo: out(lidFace, G_MAG, { unlit: true }), material: M.flat }, { geo: out(lidWall, G_MAG), material: M.steel }]), extras: NOSHADOW });

  // marks on the cut face: a line between two turns of a block (the turns' broad faces are radial), soft enough
  // that a coil a few pixels across is a tone and not a pattern; and the gap between the yoke's two halves
  const marks = new Geo(), lidMarks = new Geo();
  const Z = 0.0003, W = 0.00036, LINE = [...v3.mul(T.cable, 0.42), 1], GAPLINE = [...v3.mul(T.yoke, 0.3), 1];
  for (const sx of [1, -1]) {
    const c = [sx * AP, 0];
    for (const [r0, r1, blocks] of [[R_COIL0, R_COIL1, INNER], [R_COIL2, R_COIL3, OUTER]]) {
      for (const [b0, b1, nt] of blocks) for (let k = 1; k < nt; k++) for (const q of [0, 1, 2, 3]) {
        const d = rad(b0 + (b1 - b0) * k / nt);
        const a = q === 0 ? d : q === 1 ? Math.PI - d : q === 2 ? Math.PI + d : TAU - d, u = [Math.cos(a), Math.sin(a)];
        bar(q < 2 ? lidMarks : marks, [c[0] + u[0] * r0, c[1] + u[1] * r0], [c[0] + u[0] * r1, c[1] + u[1] * r1], W, Z, LINE);
      }
    }
  }
  bar(marks, [0, -COLLAR], [0, -R_YOKE], 0.0014, Z, GAPLINE);
  bar(lidMarks, [0, COLLAR], [0, HX_Y - HX_R1], 0.0014, Z, GAPLINE); bar(lidMarks, [0, HX_Y + HX_R1], [0, R_YOKE], 0.0014, Z, GAPLINE);
  g.node({ name: 'turns_lower', parent: magnet, mesh: g.mesh('turns_lower', [{ geo: out(marks, G_MAG, { unlit: true }), material: M.marks }]), extras: NOSHADOW });
  g.node({ name: 'turns_upper', parent: 'lid', mesh: g.mesh('turns_upper', [{ geo: out(lidMarks, G_MAG, { unlit: true }), material: M.marks }]), extras: NOSHADOW });

  // a label's anchor is its dot; its chip lies to the right of it
  // (on a phone a chip is a third or more of the frame's width, so the long ones start on the magnet's left)
  empty('label_vessel', magnet, [0.451 * Math.cos(rad(150)), 0.451 * Math.sin(rad(150)), 0]);
  empty('label_shield', magnet, [0.3745 * Math.cos(rad(205)), 0.3745 * Math.sin(rad(205)), 0]);
  empty('label_shell', magnet, [0.28 * Math.cos(rad(238)), 0.28 * Math.sin(rad(238)), 0]);
  empty('label_yoke', magnet, [-0.075, -0.175, 0]);
  empty('label_yoke_right', magnet, [0.2, -0.1, 0]);
  empty('label_collar', magnet, [-0.03, -0.079, 0]);
  empty('label_coil', magnet, [AP + 0.0516, 0, 0]);
  empty('label_coil_left', magnet, [-AP - 0.0516, 0, 0]);
  empty('label_pipe_r', magnet, [AP + 0.018, -0.018, 0]);
  empty('label_pipe_l', magnet, [-AP + 0.018, -0.018, 0]);
  empty('label_hx', magnet, [-HX_R0 * 0.75, HX_Y + 0.016, 0]);
  // the anchors of `the-cut`: eight labels, a chip's height apart on a phone's screen so the viewer need not stack them
  empty('label_cut_vessel', magnet, [0.451 * Math.cos(rad(135.5)), 0.451 * Math.sin(rad(135.5)), 0]);
  empty('label_cut_shield', magnet, [0.3745 * Math.cos(rad(141.7)), 0.3745 * Math.sin(rad(141.7)), 0]);
  empty('label_cut_hx', magnet, [0, HX_Y - (HX_R0 + HX_R1) / 2, 0]);
  empty('label_cut_coil', magnet, [-AP - 0.03, 0.045, 0]);
  empty('label_cut_pipe', magnet, [AP + 0.024, 0.01, 0]);
  empty('label_cut_collar', magnet, [0.01, -0.09, 0]);
  empty('label_cut_yoke', magnet, [-0.075, -0.18, 0]);
  empty('label_cut_shell', magnet, [0.28 * Math.cos(rad(256.5)), 0.28 * Math.sin(rad(256.5)), 0]);
  // the anchors of `cold`, whose long labels start at the frame's left so that a phone's width holds them
  empty('label_cold_vessel', magnet, [0.451 * Math.cos(rad(143)), 0.451 * Math.sin(rad(143)), 0]);
  empty('label_shield_left', magnet, [0.3745 * Math.cos(rad(195)), 0.3745 * Math.sin(rad(195)), 0]);
  empty('label_coldmass', magnet, [-0.15, -0.19, 0]);
  empty('label_hx_left', magnet, [-HX_R0, HX_Y, 0]);
  empty('label_aperture_r', magnet, [AP, 0, 0]);
  empty('label_aperture_l', magnet, [-AP, 0, 0]);
  empty('label_magnet', magnet, [0, R_VES, -6]);
  empty('label_magnet_end', magnet, [0, R_VES, -LEN]);
  empty('label_hero', magnet, [0, R_VES, -3.2]);
  // in the opened magnet (the lid off): on the midplane
  empty('label_open_pipe', magnet, [AP, 0.003, -0.55]);
  empty('label_open_coil', magnet, [AP + 0.045, 0.003, -0.22]);
  empty('label_open_yoke', magnet, [0.2, 0.003, -1.0]);
}

// ================================================================ the field in the plane of the cut
// From the coils' own currents: each cable block as a few line currents, and for each its mirror current at the
// yoke's outer radius, which keeps the flux inside the iron (the core's traceField). Lines are followed from points
// across one aperture until they close; a line that stays on its own side has a twin in the other aperture.
const fil = [];
for (const ap of [1, -1]) {
  for (const [r0, r1, blocks] of [[R_COIL0, R_COIL1, INNER], [R_COIL2, R_COIL3, OUTER]]) {
    for (const [a0, a1] of blocks) {
      const na = Math.max(2, Math.round((a1 - a0) / 3));
      for (let i = 0; i < na; i++) for (let j = 0; j < 2; j++) {
        const th = rad(a0 + (i + 0.5) * (a1 - a0) / na), r = r0 + (j + 0.5) * (r1 - r0) / 2;
        const w = (a1 - a0) / na * r;
        for (const sx of [1, -1]) for (const sy of [1, -1]) {
          const x = ap * AP + sx * r * Math.cos(th), y = sy * r * Math.sin(th);
          const I = -ap * sx * w;                     // the right (outer) aperture's field points up, the left's down
          const k = R_YOKE * R_YOKE / (x * x + y * y);
          fil.push(x, y, I, x * k, y * k, -I);
        }
      }
    }
  }
}
const Bxy = (x, y) => {
  let bx = 0, by = 0;
  for (let i = 0; i < fil.length; i += 3) { const dx = x - fil[i], dy = y - fil[i + 1], q = fil[i + 2] / (dx * dx + dy * dy); bx -= dy * q; by += dx * q; }
  return [bx, by];
};
function traceField() {
  const lines = [], h = 0.0015;
  const unit = (x, y) => { const [bx, by] = Bxy(x, y), m = Math.hypot(bx, by) || 1; return [bx / m, by / m]; };
  for (const dx of [-0.0185, -0.0095, 0, 0.0095, 0.0185]) {
    const x0 = AP + dx;
    let x = x0, y = 0, minX = x0;
    const pts = [[x, y]];
    for (let n = 0; n < 6000; n++) {
      let b = unit(x, y);
      const mx = x + b[0] * h / 2, my = y + b[1] * h / 2;
      b = unit(mx, my);
      x += b[0] * h; y += b[1] * h;
      if (Math.hypot(x, y) > R_YOKE - 0.002) break;
      if (n > 20 && Math.hypot(x - x0, y) < h * 1.1) break;
      pts.push([x, y]); minX = Math.min(minX, x);
    }
    pts.push([x0, 0]);
    lines.push(pts);
    if (minX > 0) lines.push(pts.slice().reverse().map(([px, py]) => [-px, py]));   // the twin, mirrored, run backwards
  }
  return lines;
}
const inAperture = (x, y) => Math.hypot(Math.abs(x) - AP, y) < R_COIL0;
{
  const field = g.node({ name: 'field', parent: magnet });
  const lines = traceField();
  const geo = new Geo(), arrows = new Geo(), Z = 0.0012;
  const inIron = (x, y) => Math.hypot(Math.abs(x) - AP, y) > R_COL;
  // colour by the field's direction: blue where it points up, orange where down, white across; fainter in the iron
  const colAt = ([x, y]) => {
    const [bx, by] = Bxy(x, y), m = Math.hypot(bx, by) || 1, u = by / m;
    const base = v3.lerp(WHITE, u > 0 ? UP : DOWN, smooth(clamp01(Math.abs(u) * 1.25)));
    return [...base, inIron(x, y) ? 0.62 : 1];
  };
  const head = (at, t, L, H, c) => {
    const nn = [-t[1], t[0]], tip = [at[0] + t[0] * L / 2, at[1] + t[1] * L / 2], back = [at[0] - t[0] * L / 2, at[1] - t[1] * L / 2];
    const V = [[back[0] - nn[0] * H, back[1] - nn[1] * H], tip, [back[0] + nn[0] * H, back[1] + nn[1] * H]];
    const cen = [(V[0][0] + V[1][0] + V[2][0]) / 3, (V[0][1] + V[1][1] + V[2][1]) / 3];
    const tri = (k, z, col) => arrows.poly(V.map((v) => [cen[0] + (v[0] - cen[0]) * k, cen[1] + (v[1] - cen[1]) * k, z]), col, [0, 0, 1]);
    tri(1.55, Z + 0.0002, [...INK, 1]); tri(1, Z + 0.0004, [c[0], c[1], c[2], 1]);
  };
  // every third point of a traced line is enough for a smooth ribbon (4.5 mm apart)
  const thin = lines.map((pts) => pts.filter((_, k) => k % 3 === 0 || k === pts.length - 1));
  for (const pts of thin) ribbonZ(geo, pts, 0.0042, Z - 0.0003, [...INK, 0.5]);      // the casing first: it is drawn under
  thin.forEach((pts, li) => {
    ribbonZ(geo, pts, 0.0022, Z, colAt);
    // an arrowhead where the line crosses the midplane inside an aperture, and every so often on its way through
    // the iron, pointing along it
    const full = lines[li];
    let run = 0, last = -1;
    for (let k = 1; k < full.length; k++) {   // the last point closes the loop on the midplane, where the line began
      const [x0, y0] = full[k - 1], [x1, y1] = full[k];
      const t = v3.norm([x1 - x0, y1 - y0, 0]);
      run += Math.hypot(x1 - x0, y1 - y0);
      if ((y0 < 0) !== (y1 < 0) && inAperture(x1, y1)) { head([x1, y1], t, 0.0085, 0.0042, colAt([x1, y1])); last = run; continue; }
      const deep = Math.hypot(Math.abs(x1) - AP, y1) > R_COL + 0.025 && Math.hypot(x1, y1) < R_YOKE - 0.012 && Math.abs(y1) > 0.02;
      if (deep && run - last > 0.16 && run > 0.09) { const c = colAt([x1, y1]); head([x1, y1], t, 0.0095, 0.0046, [c[0], c[1], c[2]]); last = run; }
    }
  });
  g.node({ name: 'field_lines', parent: field, mesh: g.mesh('field_lines', [{ geo: out(geo, G_MAG, { unlit: true }), material: M.glow }]), extras: NOSHADOW });
  g.node({ name: 'field_arrows', parent: field, mesh: g.mesh('field_arrows', [{ geo: out(arrows, G_MAG, { unlit: true }), material: M.solidGlow }]), extras: NOSHADOW });
  // the two labels sit on the middle line of each aperture where it has left the coil: above the right one (the field
  // points up there), below the left one. Apart in height, their chips do not meet on a phone's screen.
  { let x = AP, y = 0; for (let n = 0; n < 400 && y < 0.085; n++) { const [bx, by] = Bxy(x, y), m = Math.hypot(bx, by) || 1; x += bx / m * 0.001; y += by / m * 0.001; }
    empty('label_field_up', field, [x, y, 0]); empty('label_field_down', field, [-x, -y, 0]); }
  empty('label_field_iron', field, [-0.045, -0.2, 0]);
}

// ================================================================ the bunches, in the two pipes
// Bunches 7.5 m apart (25 ns), each a glow about as long as a real bunch (σ ≈ 7.5 cm) and drawn far wider than a beam
// (a fraction of a millimetre). The right pipe's run toward the cut, the left pipe's away from it, and on past the
// cut, as the beams do in the rest of the ring. A faint line marks each beam's path where the magnet is open. Slowed
// down: one bunch spacing every PERIOD seconds.
{
  const beams = g.node({ name: 'beams', parent: magnet });
  const PERIOD = 3.2;
  for (const [sx, col, dir, nm] of [[1, UP, 1, 'beam_r'], [-1, DOWN, -1, 'beam_l']]) {
    const geo = new Geo();
    // a bunch: nested ellipsoids, stretched along z
    const one = new Geo().glow([0, 0, 0], 1, col, { shells: 5, seg: 14, rings: 8, core: 0.95, edge: 0.07, white: 0.85 });
    one.transform((p) => [p[0] * 0.023, p[1] * 0.023, p[2] * 0.22]);
    for (let k = -1; k < 2; k++) geo.merge(new Geo().merge(one).translate([0, 0, -k * BUNCH_GAP]));
    // the train moves one spacing a period and jumps back, so the next bunch takes the place of the one before: toward
    // the cut from z -7.5 to 0, away from it from 0 to -7.5
    // The two trains are out of step, so that one bunch or the other is in the opened part most of the time: the
    // right pipe's crosses it from 1.0 s, the left pipe's from 2.45 s. At rest a bunch is in each.
    const [zA, zB] = dir > 0 ? [-BUNCH_GAP, 0] : [0, -BUNCH_GAP], V = BUNCH_GAP / PERIOD;
    const z0 = dir > 0 ? -LID - V * 1.0 : -BUNCH_GAP + V * 2.45, tWrap = Math.abs(zB - z0) / V;
    const train = g.node({ name: nm, parent: beams, t: [sx * AP, 0, dir > 0 ? -1.1 : -1.9] });
    g.node({ name: `${nm}_bunches`, parent: train, mesh: g.mesh(`${nm}_bunches`, [{ geo: out(geo, G_MAG, { unlit: true }), material: M.glow }]), extras: NOSHADOW });
    track('bunches_run', nm, 'translation', [[0, sx * AP, 0, z0], [tWrap, sx * AP, 0, zB], [tWrap + 0.001, sx * AP, 0, zA], [PERIOD, sx * AP, 0, z0]]);
    // the path: a thin line on the midplane, fading out in front of the cut; and chevrons along it that point the
    // way the beam goes (a still has no motion to show it)
    const path = new Geo(), y = 0.0008, w = 0.0024;
    const zs = [-LID, -0.05, 0.45], al = [0.62, 0.62, 0];
    for (let k = 0; k < zs.length - 1; k++) path.poly([[sx * AP - w, y, zs[k + 1]], [sx * AP + w, y, zs[k + 1]], [sx * AP + w, y, zs[k]], [sx * AP - w, y, zs[k]]], [[...col, al[k + 1]], [...col, al[k + 1]], [...col, al[k]], [...col, al[k]]], [0, 1, 0]);
    for (let z = -LID + 0.45; z < -0.2; z += 0.6) {
      const tip = z + dir * 0.075, back = z - dir * 0.075, h = 0.016;
      path.poly(dir > 0 ? [[sx * AP - h, y, back], [sx * AP + h, y, back], [sx * AP, y, tip]] : [[sx * AP + h, y, back], [sx * AP - h, y, back], [sx * AP, y, tip]], [...col, 0.9], [0, 1, 0]);
    }
    g.node({ name: `${nm}_path`, parent: beams, mesh: g.mesh(`${nm}_path`, [{ geo: out(path, G_MAG, { unlit: true }), material: M.glow }]), extras: NOSHADOW });
    empty(`label_${nm}`, magnet, [sx * AP, 0.004, sx > 0 ? -1.45 : -2.75]);
  }
}

// ================================================================ overlays on the cut: the current, cos θ, the forces
// The current in the coil runs along the magnet: toward the viewer (a dot) on one side of an aperture and away (a
// cross) on the other. For the right aperture's field to point up, its coil's current comes toward the viewer on the
// left side and goes away on the right; the left aperture's is the reverse.
{
  const cur = new Geo(), back = new Geo(), Z = 0.0008, C = [...WHITE, 1];
  for (const sx of [1, -1]) {
    const c = [sx * AP, 0];
    for (const [r0, r1, blocks] of [[R_COIL0, R_COIL1, INNER], [R_COIL2, R_COIL3, OUTER]]) for (const [b0, b1] of blocks) for (const q of [0, 1, 2, 3]) {
      const d = rad((b0 + b1) / 2), a = q === 0 ? d : q === 1 ? Math.PI - d : q === 2 ? Math.PI + d : TAU - d;
      const r = (r0 + r1) / 2, p = [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)];
      const rr = Math.min(0.0042, (r1 - r0) * 0.36, r * rad(b1 - b0) * 0.4);
      ringMark(back, p, 0, rr * 1.12, Z - 0.0002, [...INK, 0.62], 20);
      ringMark(cur, p, rr * 0.8, rr, Z, C);
      const toward = (Math.cos(a) < 0) === (sx > 0);            // right aperture: toward the viewer on its left side
      if (toward) ringMark(cur, p, 0, rr * 0.34, Z, C, 12);
      else { const k = rr * 0.6; bar(cur, [p[0] - k, p[1] - k], [p[0] + k, p[1] + k], rr * 0.22, Z, C); bar(cur, [p[0] - k, p[1] + k], [p[0] + k, p[1] - k], rr * 0.22, Z, C); }
    }
  }
  g.node({ name: 'current', parent: magnet, mesh: g.mesh('current', [{ geo: out(back, G_MAG, { unlit: true }), material: M.glow }, { geo: out(cur, G_MAG, { unlit: true }), material: M.solidGlow }]), extras: NOSHADOW });
  empty('label_current_toward', 'current', [AP - 0.0357 * Math.cos(rad(29.8)), 0.0357 * Math.sin(rad(29.8)), 0]);   // the dot of the inner layer's second block, upper left
  empty('label_current_away', 'current', [AP + 0.0516, -0.0142, 0]);
  // the ideal: a current density J0·cos θ round the aperture, as bars outside the coil whose length is |cos θ|
  const ct = new Geo(), R0 = R_COIL3 + 0.0035, L = 0.026;
  for (let k = 0; k < 72; k++) {
    const a = (k + 0.5) / 72 * TAU, cc = Math.abs(Math.cos(a));
    if (cc < 0.03) continue;
    const u = [Math.cos(a), Math.sin(a)], p0 = [AP + u[0] * R0, u[1] * R0], p1 = [AP + u[0] * (R0 + L * cc), u[1] * (R0 + L * cc)];
    bar(ct, [p0[0] - u[0] * 0.0004, p0[1] - u[1] * 0.0004], [p1[0] + u[0] * 0.0006, p1[1] + u[1] * 0.0006], 0.0032, Z, [...INK, 0.5]);
  }
  for (let k = 0; k < 72; k++) {
    const a = (k + 0.5) / 72 * TAU, cc = Math.abs(Math.cos(a));
    if (cc < 0.03) continue;
    const u = [Math.cos(a), Math.sin(a)];
    bar(ct, [AP + u[0] * R0, u[1] * R0], [AP + u[0] * (R0 + L * cc), u[1] * (R0 + L * cc)], 0.002, Z + 0.0003, [...WHITE, 1]);
  }
  ringMark(ct, [AP, 0], R0 - 0.0005, R0 + 0.0001, Z + 0.0003, [...WHITE, 0.9], 96);
  g.node({ name: 'costheta', parent: magnet, mesh: g.mesh('costheta', [{ geo: out(ct, G_MAG, { unlit: true }), material: M.glow }]), extras: NOSHADOW });
  { const a = rad(230), r = R0 + L * Math.abs(Math.cos(a)) * 0.5; empty('label_costheta', 'costheta', [AP + r * Math.cos(a), r * Math.sin(a), 0]); }   // lower left: a long label, and it runs to the right
  // the forces on the coil at full field, per quadrant: 1.8 MN/m outward sideways, 0.81 MN/m toward the midplane
  const fo = new Geo(), fb = new Geo(), F = [...WHITE, 1];
  let tipR = null;
  for (const sx of [1, -1]) for (const sxx of [1, -1]) for (const sy of [1, -1]) {
    const c = [sx * AP + sxx * (R_COIL0 + R_COIL3) / 2 * Math.cos(rad(30)), sy * (R_COIL0 + R_COIL3) / 2 * Math.sin(rad(30))];
    const dir = v3.norm([sxx * 1.8, -sy * 0.81, 0]), len = 0.04;   // outward sideways, toward the midplane (Fy < 0 above it)
    const p0 = [c[0] - dir[0] * 0.006, c[1] - dir[1] * 0.006], p1 = [c[0] + dir[0] * len, c[1] + dir[1] * len];
    arrow2d(fb, [p0[0] - dir[0] * 0.0012, p0[1] - dir[1] * 0.0012], [p1[0] + dir[0] * 0.0022, p1[1] + dir[1] * 0.0022], 0.0056, 0.0128, Z + 0.0004, [...INK, 0.6]);
    arrow2d(fo, p0, p1, 0.0034, 0.0105, Z + 0.0007, F);
    ringMark(fo, c, 0, 0.0026, Z + 0.0007, F, 16);
    if (sx > 0 && sxx > 0 && sy > 0) tipR = p1;
  }
  g.node({ name: 'forces', parent: magnet, mesh: g.mesh('forces', [{ geo: out(fb, G_MAG, { unlit: true }), material: M.glow }, { geo: out(fo, G_MAG, { unlit: true }), material: M.solidGlow }]), extras: NOSHADOW });
  empty('label_force', 'forces', [tipR[0] + 0.004, tipR[1], 0]);
}

// ================================================================ a quench: a normal zone in the right coil, spreading
// In the opened magnet: the coil's cut along the midplane (y = 0) glows where it has turned resistive. It starts in a
// short stretch and spreads both ways along the coil; the speeds are the model's. A neutral warm white, no hue.
{
  const qn = g.node({ name: 'quench', parent: magnet });
  const geo = new Geo(), HOT = [1, 0.955, 0.86], ZC = -LID / 2;
  for (const [x0, x1] of [[AP - R_COIL3, AP - R_COIL0], [AP + R_COIL0, AP + R_COIL3]]) {
    const xm = (x0 + x1) / 2, hw = (x1 - x0) / 2;
    // a halo round the zone, then the zone itself; each strip fades over its last tenth at both ends
    for (const [w, a, y] of [[2.6, 0.10, 0.0005], [1.7, 0.22, 0.0007], [1.0, 1, 0.0009]]) {
      const xs = [xm - hw * w, xm + hw * w], zs = [0.5, 0.42, -0.42, -0.5], as = [0, a, a, 0];
      for (let k = 0; k < 3; k++) geo.poly([[xs[0], y, zs[k]], [xs[1], y, zs[k]], [xs[1], y, zs[k + 1]], [xs[0], y, zs[k + 1]]], [[...HOT, as[k]], [...HOT, as[k]], [...HOT, as[k + 1]], [...HOT, as[k + 1]]], [0, 1, 0]);
    }
  }
  const zone = g.node({ name: 'quench_zone', parent: qn, t: [0, 0, ZC], s: [1, 1, 0.06] });
  g.node({ name: 'quench_glow', parent: zone, mesh: g.mesh('quench_glow', [{ geo: out(geo, G_MAG, { unlit: true }), material: M.glow }]), extras: NOSHADOW });
  track('quench_spreads', 'quench_zone', 'scale', [[0, 1, 1, 0.06], [0.7, 1, 1, 0.06], [4.2, 1, 1, LID - 0.25], [5.8, 1, 1, LID - 0.25], [5.801, 1, 1, 0.06]]);
  empty('label_quench', qn, [AP + R_COIL3, 0.004, ZC]);
}

// ================================================================ arc: the neighbouring magnets along the ring, life size
// The ring's own coordinates (the core's): x outward, y up, the beam along -z behind the cut, the ring's centre at
// x = -R_BEND. Back from the cut: the half cells' pattern, three dipoles and a short straight section; a vessel is
// JOIN shorter than its slot and a sleeve covers each join. The cut magnet is the last dipole of its half cell, so a
// short straight section follows it. A vessel has what the cut magnet's has: a flange at each end, three stiffening
// rings, a foot under each; the short straight section two rings, and the neck of its service module on top (the
// fittings' sizes are the model's). Far along the arc the vessels are plain tubes in dimmer tones: depth, with no fog.
{
  const arc = g.node({ name: 'arc' });
  const ringPos = (s, x, y) => { const a = s / R_BEND, h = Math.sin(a / 2); return [x * Math.cos(a) - 2 * R_BEND * h * h, y, -(R_BEND + x) * Math.sin(a)]; };
  const turn = (s) => quat.mul(quat.axis([0, 1, 0], s / R_BEND), quat.axis([0, 1, 0], Math.PI / 2));   // +x of the tube along the beam (−z at the cut)
  const LD = LEN, LQ = SSS - JOIN, S_END = 470, TIERS = [[125, 1], [270, 0.74], [Infinity, 0.5]];
  const vessel = (len, tone, k, rings, neck) => {
    const geo = new Geo(), c = [...v3.mul(tone, k), 1], f = [...v3.mul(T.foot, k), 1], detail = k === 1, seg = detail ? 40 : 20;
    geo.tubeX(-len / 2, len / 2, R_VES, R_VES, seg, c, c, true);
    if (!detail) return geo;
    ringX(geo, -len / 2, -len / 2 + 0.07, R_VES, 0.495, seg, c); ringX(geo, len / 2 - 0.07, len / 2, R_VES, 0.495, seg, c);
    for (const x of rings) { ringX(geo, x - 0.05, x + 0.05, R_VES, R_VES + 0.02, seg, c); geo.box([x, -R_VES - 0.085, 0], [0.22, 0.19, 0.52], f).box([x, -R_VES - 0.195, 0], [0.32, 0.03, 0.72], f); }
    if (neck != null) { const n = new Geo().tubeX(0, 0.36, 0.2, 0.2, 24, c, c, true); ringX(n, 0.3, 0.36, 0.2, 0.245, 24, c); geo.merge(n.rotate(quat.axis([0, 0, 1], Math.PI / 2)).translate([neck, R_VES - 0.05, 0])); }
    return geo;
  };
  const sleeveOf = (k) => { const c = [...v3.mul(T.sleeve, k), 1], geo = new Geo().tubeX(-JOIN / 2 - 0.02, JOIN / 2 + 0.02, 0.43, 0.43, k === 1 ? 40 : 16, c, c); if (k === 1) for (const x of [-0.17, 0.17]) ringX(geo, x - 0.02, x + 0.02, 0.43, 0.447, 40, c); return geo; };
  const sets = TIERS.map(() => ({ D: { tr: [], ro: [] }, Q: { tr: [], ro: [] }, J: { tr: [], ro: [] } }));
  const tierOf = (s) => TIERS.findIndex(([to]) => s < to);
  const put = (o, s) => { o.tr.push(...ringPos(s, 0, 0)); o.ro.push(...turn(s)); };
  let s = LEN, k = 0, firstQ = null, firstD = null;
  while (s < S_END) {
    put(sets[tierOf(s)].J, s + JOIN / 2); s += JOIN;
    const isQ = k % 4 === 0, len = isQ ? LQ : LD, mid = s + len / 2;
    put(sets[tierOf(mid)][isQ ? 'Q' : 'D'], mid);
    if (isQ) firstQ ??= mid; else firstD ??= mid;
    s += len; k++;
  }
  const inst = (o) => ({ translation: snapped(o.tr, 4096), rotation: snapped(o.ro, 32768) });
  TIERS.forEach(([, tone], i) => {
    const { D, Q, J } = sets[i], id = ['near', 'mid', 'far'][i];
    if (D.tr.length) g.node({ name: `arc_dipoles_${id}`, parent: arc, mesh: g.mesh(`arc_dipole_${id}`, [{ geo: out(vessel(LD, T.paint, tone, [-5.4, 0, 5.4]), G_ARC), material: M.steel }]), instances: inst(D), extras: NOSHADOW });
    if (Q.tr.length) g.node({ name: `arc_sss_${id}`, parent: arc, mesh: g.mesh(`arc_sss_${id}`, [{ geo: out(vessel(LQ, v3.lerp(T.paint, T.sleeve, 0.45), tone, [-1.9, 1.9], -LQ / 2 + 1.15), G_ARC), material: M.steel }]), instances: inst(Q), extras: NOSHADOW });
    if (J.tr.length) g.node({ name: `arc_joins_${id}`, parent: arc, mesh: g.mesh(`arc_join_${id}`, [{ geo: out(sleeveOf(tone), G_ARC), material: M.steel }]), instances: inst(J), extras: NOSHADOW });
  });
  empty('label_neighbour', arc, ringPos(firstD + 2 * PITCH, 0, R_VES));
  empty('label_sss', arc, ringPos(firstQ - 2.7, 0, R_VES));
  empty('label_arc', arc, ringPos(200, 0, R_VES));
}

// ================================================================ push: the force on a moving charge
// Metres. A square region of field pointing up (blue arrows); a proton comes in straight, is bent on a circle while
// in the field, and leaves straight. The grey line is where it would have gone with no field. The radius is the
// model's (a symbol: a real proton of 7 TeV in 8.33 T bends on a radius of 2.8 km).
const PUSH = [40, 0, 0];
{
  const push = g.node({ name: 'push', t: PUSH });
  const H = 1.2, Rc = 1.6, z0 = -0.8;
  // the region: its outline, and a faint neutral floor under the arrows' feet
  const reg = new Geo(), Y = -0.32, edge = [...GREY, 0.8];
  const ribbonY = (geo, P, w, col, y = null) => { const i0 = geo.count; P.forEach((p, k) => { const a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)], d = v3.norm(v3.sub(b, a)), n = [-d[2] * w / 2, 0, d[0] * w / 2], q = y == null ? p : [p[0], y, p[2]]; geo.vert(v3.sub(q, n), [0, 1, 0], col); geo.vert(v3.add(q, n), [0, 1, 0], col); }); for (let k = 0; k < P.length - 1; k++) { const a = i0 + k * 2; geo.I.push(a, a + 1, a + 3, a, a + 3, a + 2); } };
  reg.poly([[-H, Y - 0.002, -H], [-H, Y - 0.002, H], [H, Y - 0.002, H], [H, Y - 0.002, -H]], [...GREY, 0.07], [0, 1, 0]);
  for (const [p0, p1] of [[[-H, -H], [H, -H]], [[H, -H], [H, H]], [[H, H], [-H, H]], [[-H, H], [-H, -H]]]) {
    const d = v3.norm([p1[0] - p0[0], 0, p1[1] - p0[1]]), n = [-d[2] * 0.009, 0, d[0] * 0.009], e = [d[0] * 0.009, 0, d[2] * 0.009];
    reg.poly([[p0[0] - n[0] - e[0], Y, p0[1] - n[2] - e[2]], [p0[0] + n[0] - e[0], Y, p0[1] + n[2] - e[2]], [p1[0] + n[0] + e[0], Y, p1[1] + n[2] + e[2]], [p1[0] - n[0] + e[0], Y, p1[1] - n[2] + e[2]]], edge, [0, 1, 0]);
  }
  // the path: straight in, on the circle, straight out
  const pts = [];
  for (let x = -2.6; x < -H; x += 0.1) pts.push([x, 0, z0]);
  const phiEnd = Math.acos((z0 + Rc - H) / Rc);                 // where the circle leaves the region at z = H
  for (let k = 0; k <= 48; k++) { const f = phiEnd * k / 48; pts.push([-H + Rc * Math.sin(f), 0, z0 + Rc - Rc * Math.cos(f)]); }
  const dirOut = [Math.cos(phiEnd), 0, Math.sin(phiEnd)], pe = pts[pts.length - 1];
  for (let k = 1; k <= 10; k++) pts.push(v3.add(pe, v3.mul(dirOut, k * 0.12)));
  // the path's shadow on the floor ties it to the region: where it is above the floor, it is in the field
  ribbonY(reg, pts.filter((p) => Math.abs(p[0]) <= H + 1e-9 && Math.abs(p[2]) <= H + 1e-9), 0.03, [...GREY, 0.28], Y + 0.001);
  g.node({ name: 'push_region', parent: push, mesh: g.mesh('push_region', [{ geo: out(reg, G_PUSH, { unlit: true }), material: M.glow }]), extras: NOSHADOW });
  // the field: a grid of arrows pointing up, away from the path's own line so that they do not hide it
  const arr = new Geo(), FB = [...v3.mul(UP, 0.8), 1];
  const shaft = new Geo().tubeX(0, 0.5, 0.016, 0.016, 10, FB, FB), head = new Geo().tubeX(0.5, 0.66, 0.05, 0, 14, FB, FB, true);
  const upArrow = new Geo().merge(shaft).merge(head).rotate(quat.axis([0, 0, 1], Math.PI / 2));
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) arr.merge(new Geo().merge(upArrow).translate([-H + (i + 0.5) * 2 * H / 4, Y, -H + (j + 0.5) * 2 * H / 4]));
  g.node({ name: 'push_field', parent: push, mesh: g.mesh('push_field', [{ geo: out(arr, G_PUSH, { unlit: true }), material: M.solidGlow }]), extras: NOSHADOW });
  const path = new Geo(), ghost = new Geo();
  ribbonY(path, pts, 0.085, [...UP, 0.16]); ribbonY(path, pts, 0.036, [...v3.lerp(UP, [1, 1, 1], 0.25), 1]);
  // where it would have gone: dashes
  for (let x = -H; x < 2.6; x += 0.2) ribbonY(ghost, [[x, 0, z0], [Math.min(2.6, x + 0.12), 0, z0]], 0.022, [...GREY, 0.85]);
  g.node({ name: 'push_path', parent: push, mesh: g.mesh('push_path', [{ geo: out(path, G_PUSH, { unlit: true }), material: M.glow }]), extras: NOSHADOW });
  g.node({ name: 'push_straight', parent: push, mesh: g.mesh('push_straight', [{ geo: out(ghost, G_PUSH, { unlit: true }), material: M.glow }]), extras: NOSHADOW });
  // the velocity and the force at one point on the circle
  const f = phiEnd * 0.5, P = [-H + Rc * Math.sin(f), 0, z0 + Rc - Rc * Math.cos(f)];
  const vdir = [Math.cos(f), 0, Math.sin(f)], fdir = [-Math.sin(f), 0, Math.cos(f)];
  const vecs = new Geo();
  const arrow3 = (from, dir, len, col) => { const a = new Geo().tubeX(0, len - 0.15, 0.02, 0.02, 10, col, col).merge(new Geo().tubeX(len - 0.15, len, 0.058, 0, 14, col, col, true)); a.rotate(quat.fromX(dir)).translate(from); vecs.merge(a); };
  arrow3(v3.add(P, [0, 0.025, 0]), vdir, 0.78, [...WHITE, 1]);
  arrow3(v3.add(P, [0, 0.025, 0]), fdir, 0.6, [...WHITE, 1]);
  vecs.sphere(v3.add(P, [0, 0.025, 0]), 0.034, 12, 8, [...WHITE, 1]);
  g.node({ name: 'push_vectors', parent: push, mesh: g.mesh('push_vectors', [{ geo: out(vecs, G_PUSH, { unlit: true }), material: M.solidGlow }]), extras: NOSHADOW });
  // the proton
  const pr = new Geo().glow([0, 0, 0], 0.13, UP, { shells: 5, seg: 16, rings: 10, core: 0.95, edge: 0.08, white: 0.9 });
  g.node({ name: 'proton', parent: push, t: pts[0] });
  g.node({ name: 'proton_glow', parent: 'proton', mesh: g.mesh('proton_glow', [{ geo: out(pr, G_PUSH, { unlit: true }), material: M.glow }]), extras: NOSHADOW });
  let len = 0; const cum = [0]; for (let k = 1; k < pts.length; k++) { len += v3.len(v3.sub(pts[k], pts[k - 1])); cum.push(len); }
  const RUN = 5, keys = pts.map((p, k) => [cum[k] / len * RUN, ...p]);
  keys.push([RUN + 0.7, ...pts[pts.length - 1]], [RUN + 0.701, ...pts[0]]);
  track('proton_bends', 'proton', 'translation', keys);
  empty('label_push_v', push, v3.add(P, v3.mul(vdir, 1.0)));
  empty('label_push_f', push, v3.add(P, v3.mul(fdir, 0.75)));
  empty('label_push_b', push, [-H + 3.5 * 2 * H / 4, Y + 0.7, -H + 0.5 * 2 * H / 4]);
  empty('label_push_straight', push, [-0.05, 0, z0]);   // on the dashed line, past where the path has left it
  empty('label_push_proton', push, [-1.95, 0.06, z0]);
}

// ================================================================ ring: the LHC at 1:100
// Eight straight sections of about 528 m and eight arcs between them, 26.7 km round: drawn as a rounded octagon,
// each arc a circle's eighth with its 154 dipoles spread evenly along it (the real arc has its magnets in cells,
// with quadrupoles between). The dipoles are drawn far thicker than they are (THICK m across), on a darker band that
// stands for the rest of the arc's cryostat; the straight sections are the tunnel's line alone.
const RING_AT = [400, 0, 0], RS = 0.01;
const C_LHC = 26659, S_LSS = 528, A_ARC = C_LHC / 8 - S_LSS, R_ARC = A_ARC / (Math.PI / 4);
{
  const ring = g.node({ name: 'ring', t: RING_AT, s: RS });
  const THICK = 57, TALL = 26, W = 22;
  // walk the outline: straight, arc, eight times, counter-clockwise seen from above (+y)
  const pts = [], dips = { tr: [], ro: [] }, arcs = [];
  let p = [0, 0, 0], h = 0;                               // heading: the angle from +x toward -z
  const dirOf = (a) => [Math.cos(a), 0, -Math.sin(a)];
  for (let o = 0; o < 8; o++) {
    for (let k = 0; k < 8; k++) { pts.push(p); p = v3.add(p, v3.mul(dirOf(h), S_LSS / 8)); }
    const c = v3.add(p, v3.mul(dirOf(h + Math.PI / 2), R_ARC)), one = [];
    for (let k = 0; k < 40; k++) { pts.push(p); one.push(p); const a = (k + 1) / 40 * Math.PI / 4; p = v3.add(c, v3.mul(dirOf(h + a - Math.PI / 2), R_ARC)); }
    one.push(p); arcs.push(one);
    for (let d = 0; d < 154; d++) {
      const a = (d + 0.5) / 154 * Math.PI / 4, q = v3.add(c, v3.mul(dirOf(h + a - Math.PI / 2), R_ARC));
      dips.tr.push(...q); dips.ro.push(...quat.axis([0, 1, 0], h + a));
    }
    h += Math.PI / 4;
  }
  // centre it
  const cen = pts.reduce((s, q) => v3.add(s, q), [0, 0, 0]).map((v) => v / pts.length);
  const P = pts.map((q) => v3.sub(q, cen));
  for (let i = 0; i < dips.tr.length; i += 3) { dips.tr[i] -= cen[0]; dips.tr[i + 2] -= cen[2]; }
  const band = (geo, Q, w, y, col) => { const i0 = geo.count; Q.forEach((q, k) => { const a = Q[Math.max(0, k - 1)], b = Q[Math.min(Q.length - 1, k + 1)], d = v3.norm(v3.sub(b, a)), n = [-d[2] * w / 2, 0, d[0] * w / 2]; geo.vert([q[0] - n[0], y, q[2] - n[2]], [0, 1, 0], col); geo.vert([q[0] + n[0], y, q[2] + n[2]], [0, 1, 0], col); }); for (let k = 0; k < Q.length - 1; k++) { const a = i0 + k * 2; geo.I.push(a, a + 1, a + 3, a, a + 3, a + 2); } };
  const line = new Geo();
  band(line, [...P, P[0], P[1]], W, 0, [...GREY, 1]);
  for (const one of arcs) band(line, one.map((q) => v3.sub(q, cen)), THICK * 0.8, 1, [...DIM, 1]);
  g.node({ name: 'ring_tunnel', parent: ring, mesh: g.mesh('ring_tunnel', [{ geo: out(line, G_RING, { unlit: true }), material: M.solidGlow }]), extras: NOSHADOW });
  const dip = new Geo().box([0, TALL / 2, 0], [14.3, TALL, THICK], [...T.shield, 1]);
  g.node({ name: 'ring_dipoles', parent: ring, mesh: g.mesh('ring_dipole', [{ geo: out(dip, G_RING), material: M.steel }]), instances: { translation: snapped(dips.tr, 8), rotation: snapped(dips.ro, 32768) }, extras: NOSHADOW });
  // one bunch going round (one of the two beams; the other runs the other way, 0.194 m away: one line at this scale)
  const b = new Geo().glow([0, 0, 0], 130, UP, { shells: 5, seg: 14, rings: 8, core: 0.95, edge: 0.07, white: 0.85 });
  g.node({ name: 'ring_bunch', parent: ring, t: [P[0][0], 30, P[0][2]] });
  g.node({ name: 'ring_bunch_glow', parent: 'ring_bunch', mesh: g.mesh('ring_bunch_glow', [{ geo: out(b, G_RING, { unlit: true }), material: M.glow }]), extras: NOSHADOW });
  const LOOP = 10, keys = [];
  for (let k = 0; k <= P.length; k++) keys.push([k / P.length * LOOP, P[k % P.length][0], 30, P[k % P.length][2]]);
  track('bunch_goes_round', 'ring_bunch', 'translation', keys);
  const far = P.reduce((m, q) => (q[2] > m[2] ? q : m), P[0]);
  const dipAt = (i) => [dips.tr[3 * i], 0, dips.tr[3 * i + 2]];
  empty('label_ring', ring, [far[0], 0, far[2]]);
  empty('label_ring_arc', ring, dipAt(77));
  empty('label_ring_arc_near', ring, dipAt(154 * 5 + 77));
  empty('label_ring_straight', ring, P[4]);
  empty('label_ring_straight_near', ring, P[48 * 5 + 4]);
  // FCC-hh, for scale: a ring 90.7 km round beside it (its shape drawn as a circle; the study's is not one)
  const fcc = g.node({ name: 'fcc', parent: ring });
  const RF = 90700 / TAU, fc = new Geo(), off = [-(RF + 5400), 0, 0], WF = 60;
  { const n = 360, i0 = fc.count; for (let k = 0; k <= n; k++) { const a = k / n * TAU, u = [Math.cos(a), 0, Math.sin(a)]; fc.vert(v3.add(off, v3.mul(u, RF - WF)), [0, 1, 0], [...GREY, 1]); fc.vert(v3.add(off, v3.mul(u, RF + WF)), [0, 1, 0], [...GREY, 1]); } for (let k = 0; k < n; k++) { const a = i0 + k * 2; fc.I.push(a, a + 1, a + 3, a, a + 3, a + 2); } }
  // beside it the LHC is redrawn as one line of the same weight, so the two outlines compare as sizes alone
  band(fc, [...P, P[0], P[1]], 2 * WF, 170, [...GREY, 1]);   // above the parked bunch, which this step does not show
  g.node({ name: 'fcc_ring', parent: fcc, mesh: g.mesh('fcc_ring', [{ geo: out(fc, G_RING, { unlit: true }), material: M.solidGlow }]), extras: NOSHADOW });
  empty('label_fcc', fcc, [off[0] + RF, 0, 0]);
  empty('label_ring_centre', ring, [0, 0, 0]);
  { let m = 0; for (let i = 1; i < dips.tr.length / 3; i++) if (dips.tr[3 * i] > dips.tr[3 * m]) m = i; empty('label_ring_side', ring, dipAt(m)); }
}

// ================================================================ cable: the inner layer's cable, ten times life size
// 28 strands of 1.065 mm in two rows, 15.1 mm wide, thicker on one edge (keystoned: 1.736 to 2.064 mm). Each strand
// runs round the flat cable as it goes along, from the top row to the bottom row and back: every strand takes every
// place in turn. The lay length is the model's (about 110 mm). Its cut end faces the viewer (+z).
const CABLE_AT = [-40, 0, 0];
const STRAND_IN_CABLE = [-0.17, -0.012, 0.07], STRAND_TURN = -20;   // and turned to face the step's camera       // the strand's place beside the cable's cut end (metres, in the cable's piece)
let strandEnd = null;                               // the cut end of the strand the enlarged one stands for
{
  const cab = g.node({ name: 'cable', t: CABLE_AT, s: 10 });
  const N = 28, d = 0.001065, r = d / 2 * 0.96, Wc = 0.0151, t0 = 0.001736, t1 = 0.002064, LP = 0.110, LEN_C = 0.075;
  const half = (x) => (t0 + (t1 - t0) * (x / Wc + 0.5)) / 2;    // half the thickness at x across the width
  // the loop a strand's centre follows: along the top row, round an edge, back along the bottom row, round the other
  const xr = Wc / 2 - d / 2;
  const loop = (u) => {
    u = ((u % 1) + 1) % 1;
    const run = 2 * xr, edge = Math.PI * d / 2 * 0.9, per = 2 * run + 2 * edge, s = u * per;
    if (s < run) { const x = -xr + s; return [x, half(x) - d / 2, 0]; }
    if (s < run + edge) { const a = (s - run) / edge * Math.PI; const hh = half(xr) - d / 2; return [xr + Math.sin(a) * d * 0.25, hh * Math.cos(a), 0]; }
    if (s < 2 * run + edge) { const x = xr - (s - run - edge); return [x, -(half(x) - d / 2), 0]; }
    const a = (s - 2 * run - edge) / edge * Math.PI, hh = half(-xr) - d / 2;
    return [-xr - Math.sin(a) * d * 0.25, -hh * Math.cos(a), 0];
  };
  const geo = new Geo(), SIDES = 10, STEPS = 48, col = [...T.cable, 1], END = [...v3.mul(T.cable, 1.25), 1];
  let best = null;
  for (let k = 0; k < N; k++) {
    const P = [];
    for (let i = 0; i <= STEPS; i++) { const z = -LEN_C * i / STEPS; const q = loop(k / N - z / LP); P.push([q[0], q[1], z]); }
    const i0 = geo.count;
    P.forEach((p, i) => {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], tz = v3.norm(v3.sub(b, a));
      const ux = v3.norm(v3.cross([0, 1, 0], tz)), uy = v3.cross(tz, ux);
      for (let s = 0; s < SIDES; s++) { const an = s / SIDES * TAU, n = v3.add(v3.mul(ux, Math.cos(an)), v3.mul(uy, Math.sin(an))); geo.vert(v3.add(p, v3.mul(n, r)), n, col); }
    });
    for (let i = 0; i < STEPS; i++) for (let s = 0; s < SIDES; s++) { const a = i0 + i * SIDES + s, b = i0 + i * SIDES + (s + 1) % SIDES; geo.I.push(a, b, b + SIDES, a, b + SIDES, a + SIDES); }
    // the cut end, toward the viewer
    const c0 = geo.vert(P[0], [0, 0, 1], END);
    for (let s = 0; s < SIDES; s++) { const an = s / SIDES * TAU; geo.vert(v3.add(P[0], [Math.cos(an) * r, Math.sin(an) * r, 0.00001]), [0, 0, 1], END); }
    for (let s = 0; s < SIDES; s++) geo.I.push(c0, c0 + 1 + s, c0 + 1 + (s + 1) % SIDES);
    if (P[0][1] > 0 && (!best || P[0][0] < best[0])) best = P[0];          // the top row's strand nearest the enlarged one
  }
  strandEnd = best;
  g.node({ name: 'cable_strands', parent: cab, mesh: g.mesh('cable_strands', [{ geo: out(geo, G_CABLE), material: M.cable }]), extras: NOSHADOW });
  empty('label_cable_strand', cab, [loop(10 / N)[0], loop(10 / N)[1] + r, 0]);
  empty('label_cable_width', cab, [0, -half(0), 0]);
  empty('label_cable', cab, [-Wc * 0.3, half(-Wc * 0.3), -0.052]);
}

// ================================================================ strand: one strand cut across, a hundred times life size
// 1.065 mm across; about 8900 filaments of niobium-titanium, 7 µm each, in copper (1.65 times as much copper as
// superconductor by area). Drawn spread evenly in a ring round a copper core, inside a copper skin: the real strand
// has them in hexagonal groups; their number, size and the copper's share are the source's. It stands beside the
// cable's cut end, and two thin lines run to it from the strand it enlarges.
const STRAND_AT = v3.add(CABLE_AT, STRAND_IN_CABLE);
{
  const st = g.node({ name: 'strand', t: STRAND_AT, r: quat.axis([0, 1, 0], rad(STRAND_TURN)), s: 100 });
  const R = 0.0005325, TH = 0.00016, Rin = 0.000146, Rout = 0.00047, FD = 0.000007, PIT = 0.000009;
  const cu = new Geo(), n = 128, CU = [...faceOf(T.cable, 1.1), 1], SIDE = [...faceOf(T.cable, 0.8), 1];
  cu.disc(R, 0, n, CU, 1);
  { const i0 = cu.count; for (let s = 0; s <= n; s++) { const a = (s / n) * TAU, u = [Math.cos(a), Math.sin(a), 0]; cu.vert([R * u[0], R * u[1], 0], u, SIDE); cu.vert([R * u[0], R * u[1], -TH], u, SIDE); } for (let s = 0; s < n; s++) { const a = i0 + s * 2; cu.I.push(a, a + 1, a + 3, a, a + 3, a + 2); } }
  g.node({ name: 'strand_copper', parent: st, mesh: g.mesh('strand_copper', [{ geo: out(cu, G_CABLE * 16, { unlit: true }), material: M.flat }]), extras: NOSHADOW });
  const hex = new Geo(); { const pts = []; for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + Math.PI / 6; pts.push([Math.cos(a) * FD / Math.sqrt(3), Math.sin(a) * FD / Math.sqrt(3), 0.0000025]); } hex.poly(pts, [...faceOf(linRgb(0.2, 0.2, 0.21)), 1], [0, 0, 1]); }
  const tr = [];
  const rowH = PIT * Math.sqrt(3) / 2;
  for (let j = -Math.ceil(Rout / rowH); j <= Math.ceil(Rout / rowH); j++) for (let i = -Math.ceil(Rout / PIT) - 1; i <= Math.ceil(Rout / PIT) + 1; i++) {
    const x = (i + (j & 1) * 0.5) * PIT, y = j * rowH, rr = Math.hypot(x, y);
    if (rr > Rin && rr < Rout) tr.push(x, y, 0);
  }
  // one mesh, not 8958 instances of one hexagon: a software renderer (the phone proxy) spends about 100 ms a frame
  // on the instances and about 30 ms on the merged mesh; the picture is the same
  const all = new Geo(); for (let i = 0; i < tr.length; i += 3) all.merge(new Geo().merge(hex).translate([tr[i], tr[i + 1], 0]));
  g.node({ name: 'strand_filaments', parent: st, mesh: g.mesh('strand_filament', [{ geo: out(all, G_CABLE * 64, { unlit: true }), material: M.flat }]), extras: NOSHADOW });
  ctx.log?.(`strand: ${tr.length / 3} filaments drawn`);
  // the two lines from the cable's strand to its enlarged cut (in the cable's piece, at its ten times)
  const lead = new Geo(), from = v3.mul(strandEnd, 10), rs = 0.0053, Rs = R * 100;
  const tube = (p0, p1, w, col) => { const dd = v3.sub(p1, p0), L = v3.len(dd); lead.merge(new Geo().tubeX(0, L, w, w, 5, col, col).rotate(quat.fromX(v3.norm(dd))).translate(p0)); };
  for (const sy of [1, -1]) tube([from[0], from[1] + sy * rs, from[2] + 0.002], [STRAND_IN_CABLE[0], STRAND_IN_CABLE[1] + sy * Rs, STRAND_IN_CABLE[2]], 0.0007, [...GREY, 1]);
  g.node({ name: 'strand_leads', parent: 'cable', s: 0.1, mesh: g.mesh('strand_leads', [{ geo: out(lead, 65536, { unlit: true }), material: M.solidGlow }]), extras: NOSHADOW });
  empty('label_strand_copper', st, [-Rin * 0.5, -Rin * 0.15, 0]);
  empty('label_strand_filaments', st, [-Rout * 0.66, Rout * 0.6, 0]);
  empty('label_strand_core', st, [0, 0, 0]);
  empty('label_strand', st, [0, R + 0.00008, 0]);
}

// ================================================================ circuit: one sector's dipoles in series
// A schematic (metres, its sizes the model's): magnets in a row, joined in series; across each a diode, which stays
// shut while the magnet is superconducting; a power converter and an energy-extraction resistor. The third magnet has
// quenched: the current goes round it through its diode, while the resistor takes the energy out of the circuit. The
// path the current takes is white; the branches it does not take (the other diodes, the quenched magnet) are dim.
const CIRCUIT_AT = [0, 8, 0];
{
  const ci = g.node({ name: 'circuit', t: CIRCUIT_AT });
  const NM = 6, SP = 1.62, MW = 1.1, MR = 0.2, X0 = -(NM - 1) * SP / 2, YT = 0.66, YB = -1.2, QM = 2;
  const mag = new Geo(), wire = new Geo(), sym = new Geo(), LIVE = [...linRgb(0.74, 0.75, 0.77), 1], IDLE = [...linRgb(0.33, 0.335, 0.35), 1], WL = 0.034, WI = 0.022;
  const wbar = (p0, p1, live) => { const w = live ? WL : WI, d = v3.norm([p1[0] - p0[0], p1[1] - p0[1], 0]); bar(wire, [p0[0] - d[0] * w / 2, p0[1] - d[1] * w / 2], [p1[0] + d[0] * w / 2, p1[1] + d[1] * w / 2], w, live ? 0.002 : 0, live ? LIVE : IDLE); };
  for (let m = 0; m < NM; m++) {
    const x = X0 + m * SP, q = m === QM, c = [...T.paint, 1];
    // a magnet: a short length of the arc's vessel, a flange at each end
    mag.tubeX(x - MW / 2, x + MW / 2, MR, MR, 28, c, c, true);
    ringX(mag, x - MW / 2, x - MW / 2 + 0.05, MR, MR + 0.03, 28, c); ringX(mag, x + MW / 2 - 0.05, x + MW / 2, MR, MR + 0.03, 28, c);
    // the wires: into the magnet, out of it, and the diode's branch above it
    wbar([x - SP / 2, 0], [x - MW / 2, 0], !q); wbar([x + MW / 2, 0], [x + SP / 2, 0], !q);
    wbar([x - SP / 2, 0], [x - SP / 2, YT], q); wbar([x - SP / 2, YT], [x - 0.13, YT], q);
    wbar([x + 0.13, YT], [x + SP / 2, YT], q); wbar([x + SP / 2, YT], [x + SP / 2, 0], q);
    // a diode symbol: a triangle pointing along the current, and a bar
    const dc = q ? [...WHITE, 1] : IDLE;
    sym.poly([[x - 0.13, YT - 0.12, 0.003], [x + 0.09, YT, 0.003], [x - 0.13, YT + 0.12, 0.003]], dc, [0, 0, 1]);
    bar(sym, [x + 0.11, YT - 0.13], [x + 0.11, YT + 0.13], 0.04, 0.003, dc);
  }
  // round the ends: down to the return line, the power converter on it (the draft's part) and the resistor
  const xl = X0 - SP / 2, xr = X0 + (NM - 1) * SP + SP / 2;
  wbar([xl, 0], [xl, YB], true); wbar([xr, 0], [xr, YB], true);
  wbar([xl, YB], [-3.0, YB], true); wbar([-2.0, YB], [-0.45, YB], true); wbar([0.45, YB], [xr, YB], true);
  // the resistor: a zigzag
  { const zz = []; for (let k = 0; k <= 8; k++) zz.push([-3.0 + k * 0.125, YB + (k === 0 || k === 8 ? 0 : (k % 2 ? 0.15 : -0.15))]); for (let k = 0; k < 8; k++) bar(sym, zz[k], zz[k + 1], 0.04, 0.003, [...WHITE, 1]); }
  g.node({ name: 'circuit_magnets', parent: ci, mesh: g.mesh('circuit_magnets', [{ geo: out(mag, G_CIRCUIT), material: M.steel }]), extras: NOSHADOW });
  g.node({ name: 'circuit_wires', parent: ci, mesh: g.mesh('circuit_wires', [{ geo: out(wire, G_CIRCUIT, { unlit: true }), material: M.solidGlow }]), extras: NOSHADOW });
  g.node({ name: 'circuit_symbols', parent: ci, mesh: g.mesh('circuit_symbols', [{ geo: out(sym, G_CIRCUIT, { unlit: true }), material: M.solidGlow }]), extras: NOSHADOW });
  // the quenched magnet glows: a neutral warm white
  const q = new Geo().glow([0, 0, 0], 1, [1, 0.955, 0.86], { shells: 5, seg: 16, rings: 8, core: 0.5, edge: 0.035, white: 0.6 });
  q.transform((p) => [p[0] * MW * 0.66, p[1] * MR * 2.1, p[2] * MR * 2.1]);
  g.node({ name: 'circuit_quench', parent: ci, t: [X0 + QM * SP, 0, 0], mesh: g.mesh('circuit_quench', [{ geo: out(q, G_CIRCUIT, { unlit: true }), material: M.glow }]), extras: NOSHADOW });
  // the current: dots along the path, round the quenched magnet through its diode
  const path = [[xl, YB], [xl, 0]];
  for (let m = 0; m < NM; m++) {
    const x = X0 + m * SP;
    if (m === QM) path.push([x - SP / 2, YT], [x + SP / 2, YT], [x + SP / 2, 0]);
    else path.push([x + SP / 2, 0]);
  }
  path.push([xr, YB], [xl, YB]);
  const segs = []; let tot = 0; for (let k = 1; k < path.length; k++) { const l = Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1]); segs.push(l); tot += l; }
  const ZD = MR + 0.08;                                          // in front of the magnets it passes through
  const at = (s) => { s = ((s % tot) + tot) % tot; for (let k = 0; k < segs.length; k++) { if (s <= segs[k]) { const f = s / segs[k]; return [path[k][0] + (path[k + 1][0] - path[k][0]) * f, path[k][1] + (path[k + 1][1] - path[k][1]) * f, ZD]; } s -= segs[k]; } return [...path[0], ZD]; };
  const dot = new Geo().sphere([0, 0, 0], 0.07, 14, 8, [1, 1, 1, 1]);
  const dotMesh = g.mesh('current_dot', [{ geo: out(dot, G_CIRCUIT, { unlit: true }), material: M.solidGlow }]);
  const ND = 20, LOOP = 9;
  for (let k = 0; k < ND; k++) {
    const nm = `current_dot_${k}`, s0 = k / ND * tot;
    g.node({ name: nm, parent: ci, t: at(s0), mesh: dotMesh, extras: NOSHADOW });
    const keys = [];
    // a key at every corner of the path and a few between, so the dot keeps to the wire
    const stops = new Set([0, tot]); let acc = 0; for (const l of segs) { acc += l; stops.add(+(((acc - s0) % tot + tot) % tot).toFixed(6)); }
    for (let i = 0; i <= 24; i++) stops.add(+(i / 24 * tot).toFixed(6));
    for (const ds of [...stops].sort((a, b) => a - b)) keys.push([ds / tot * LOOP, ...at(s0 + ds)]);
    track('current_flows', nm, 'translation', keys);
  }
  empty('label_circuit_magnet', ci, [X0 - MW * 0.3, -MR - 0.16, 0]);
  empty('label_circuit_quench', ci, [X0 + QM * SP - MW * 0.3, -MR - 0.16, 0]);
  empty('label_circuit_diode', ci, [X0 + QM * SP + 0.13, YT + 0.2, 0]);
  empty('label_circuit_resistor', ci, [-2.95, YB - 0.28, 0]);
  empty('label_circuit_converter', ci, [-0.4, YB - 0.38, 0]);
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
    extensionsUsed: json.extensionsUsed, extensionsRequired: json.extensionsRequired || [],
    steps: steps.length, toggled: toggle.length,
  };
};
return { clips, anchors, stats: statsOf };
}
