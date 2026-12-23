// The escape of lhc-dipole's scene spec (scene.yaml, part `world`, form gltf-builder): everything the explainer draws
// but the bypass diode of the circuit diagram (the spec's one solid part). The geometry and the field of the cut are
// the `dipole` core's (packages/visuals/dipole/dipole.js 1.1.0: its radii, its coil blocks, its traceField), checked
// against the LHC Design Report (facts.md). The pieces, each under its own node:
//
//   magnet   one LHC main dipole at life size (metres): the cold mass and its cryostat, cut across at z = 0, 14.6 m
//            long behind the cut. Its parts are built as solids from their cross-sections (the cut face to scale) and
//            run the length of the magnet. `lid` is the upper half of its first LID metres: hidden, it opens the
//            magnet along the beams. Overlays on the cut face: the field lines (field), the current's direction in
//            the coil (current), the ideal cos-theta layer (costheta), the forces on the coil (forces), the bunches
//            in the two pipes (beams), the normal zone of a quench and the heaters (quench).
//   arc      the neighbouring magnets along the ring, at life size, on the bending radius.
//   push     the force on a moving charge: a proton crossing a field that points up, bent sideways.
//   ring     the LHC at 1:100: eight arcs of 154 dipoles each and eight straight sections, one beam going round.
//   cable    the Rutherford cable of the inner layer at 10 times life size: 28 strands, flattened and transposed.
//   strand   one strand of that cable cut across at 100 times life size: niobium-titanium filaments in copper.
//   circuit  a schematic of the dipole circuit of one sector: magnets in series, a diode across each.
//
// Colour is kept for two things: the two field directions and the two beams. A beam and the field that bends it share
// a colour: blue where the field points up and for the beam in that pipe, orange where it points down and for the
// other beam. Everything else is in neutral tones (steels by their lightness, the cable's copper a warm grey).
//
//   build(g, ctx) → { clips, anchors, stats }
import { createHash } from 'node:crypto';
import { Geo, v3, quat, linRgb, TAU } from '../lib/scienced/shapes.mjs';

const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;
const smooth = (k) => k * k * (3 - 2 * k);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const mulberry32 = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// ---- the machine (metres): the dipole core's numbers, facts.md checks each against the Design Report -------------
const N_DIP = 1232;
const AP = 0.097;                                   // an aperture's centre from the magnet's axis (194 mm apart)
const R_VES = 0.457, R_VES_IN = 0.445;              // the vacuum vessel (914 mm outside)
const R_SH0 = 0.372, R_SH1 = 0.377;                 // the thermal shield
const R_CM = 0.285, R_YOKE = 0.275;                 // the cold mass's shell (570 mm), the iron yoke inside (550 mm)
const COLLAR = 0.100;                               // the collars: a stadium round both apertures
const R_COL = 0.0605;                               // the collars' hole round a coil
const R_COIL0 = 0.028, R_COIL1 = 0.0434, R_COIL2 = 0.0439, R_COIL3 = 0.0593;   // inner layer, outer layer
const R_BORE = 0.025, R_TUBE = 0.0265;              // the beam pipe (the cold bore)
const HX_Y = 0.18, HX_R0 = 0.027, HX_R1 = 0.030;    // the heat exchanger tube
const LEN = 14.6;                                   // the cut magnet, behind the cut
const LID = 3.6;                                    // the lid: the upper half of the first metres
// a coil quadrant, degrees from the midplane: [from, to, turns] (15 turns inner, 25 outer)
const INNER = [[0.4, 18, 5], [21, 38.6, 5], [47, 57.6, 3], [65, 72, 2]];
const OUTER = [[0.5, 31.5, 16], [35, 52.5, 9]];
const PITCH = 15;                                   // a dipole's slot along the ring (the core's)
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
const WHITE = linRgb(0.92, 0.93, 0.95), GREY = linRgb(0.55, 0.56, 0.58);
// neutral steels, told apart by lightness as the core's cut face is
const T = {
  vessel: linRgb(0.40, 0.41, 0.43), shield: linRgb(0.62, 0.63, 0.65), shell: linRgb(0.50, 0.51, 0.53),
  yoke: linRgb(0.25, 0.255, 0.27), collar: linRgb(0.70, 0.71, 0.73), pipe: linRgb(0.80, 0.81, 0.83),
  hx: linRgb(0.60, 0.61, 0.63), cable: linRgb(0.66, 0.60, 0.55), wedge: linRgb(0.48, 0.47, 0.46), ins: linRgb(0.12, 0.12, 0.12),
};
const M = {
  steel: pbr('steel', [1, 1, 1], 0.35, 0.5, BOTH),               // vertex colours: each part its tone
  cable: pbr('cable', [1, 1, 1], 0.55, 0.42, BOTH),
  marks: unlit('marks', [1, 1, 1, 1], BOTH),                     // turn lines and the like: vertex colours
  glow: unlit('glow', [1, 1, 1, 1], { ...BLEND, ...BOTH }),      // vertex colours and alpha
  solidGlow: unlit('light', [1, 1, 1, 1], BOTH),
  filament: pbr('filament', T.yoke.map((c) => c * 1.6), 0.2, 0.6, BOTH),
  copper: pbr('strand_copper', T.cable, 0.6, 0.4, BOTH),
};
const mesh = (name, geo, material, unlitGeo = false) => g.mesh(name, [{ geo: geo.out({ unlit: unlitGeo }), material }]);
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

// ---------------------------------------------------------------- solids from cross-sections
// A cell: a region of the cut in polar terms round a centre c, between the angles a0 and a1 (radians,
// counter-clockwise), from rin(a) to rout(a). `breaks` are angles the sampling must hit (corners, tangents).
// Extruded along z from z0 to z1: the face at z1, the walls along rin and rout, and the end walls at a0 and a1 when
// the cell is not a whole ring (`endZ`: the z range of the end walls, if it is not [z0, z1]).
function angles(a0, a1, n, breaks = []) {
  const s = new Set();
  for (let i = 0; i <= n; i++) s.add(+(a0 + (a1 - a0) * i / n).toFixed(9));
  for (const b of breaks) if (b > a0 && b < a1) s.add(+b.toFixed(9));
  return [...s].sort((x, y) => x - y);
}
function cell(geo, { c = [0, 0], a0 = 0, a1 = TAU, rin, rout, n = 64, breaks = [] }, z0, z1, col, { face = true, walls = true, endZ = null, inner = true, outer = true } = {}) {
  const A = angles(a0, a1, n, breaks);
  const ri = typeof rin === 'function' ? rin : () => rin, ro = typeof rout === 'function' ? rout : () => rout;
  const P = (a, r, z) => [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a), z];
  const whole = Math.abs(a1 - a0 - TAU) < 1e-9;
  if (face) {
    const i0 = geo.count;
    for (const a of A) { geo.vert(P(a, ri(a), z1), [0, 0, 1], col); geo.vert(P(a, ro(a), z1), [0, 0, 1], col); }
    for (let k = 0; k < A.length - 1; k++) { const a = i0 + k * 2; geo.I.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  }
  if (!walls) return geo;
  // a wall along the curve r(a), outward (sgn 1) or toward the centre (sgn -1)
  const wall = (r, sgn) => {
    const pts = A.map((a) => P(a, r(a), 0));
    const i0 = geo.count;
    pts.forEach((p, k) => {
      const pa = pts[Math.max(0, k - 1)], pb = pts[Math.min(pts.length - 1, k + 1)];
      const t = v3.norm([pb[0] - pa[0], pb[1] - pa[1], 0]);
      const nn = [t[1] * sgn, -t[0] * sgn, 0];
      geo.vert([p[0], p[1], z0], nn, col); geo.vert([p[0], p[1], z1], nn, col);
    });
    for (let k = 0; k < A.length - 1; k++) { const a = i0 + k * 2; if (sgn > 0) geo.I.push(a, a + 2, a + 3, a, a + 3, a + 1); else geo.I.push(a, a + 3, a + 2, a, a + 1, a + 3); }
  };
  if (outer) wall(ro, 1);
  if (inner && ri(A[0]) > 1e-6) wall(ri, -1);
  if (!whole) {
    const [e0, e1] = endZ ?? [z0, z1];
    for (const [a, sgn] of [[a0, -1], [a1, 1]]) {
      const nn = [-Math.sin(a) * sgn, Math.cos(a) * sgn, 0];
      const p0 = P(a, ri(a), 0), p1 = P(a, ro(a), 0);
      const q = [[p0[0], p0[1], e0], [p1[0], p1[1], e0], [p1[0], p1[1], e1], [p0[0], p0[1], e1]];
      geo.poly(sgn > 0 ? q : q.slice().reverse(), col, nn);
    }
  }
  return geo;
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

/** The cut's parts, a list of { part, tone, cells: [{ cell, half }] }; half 'lower' or 'upper'. */
function cutParts() {
  const parts = [];
  const ring = (part, tone, r0, r1, c = [0, 0], n = 96) => parts.push({ part, tone, cells: [LOWER, UPPER].map(([a0, a1], h) => ({ half: h ? 'upper' : 'lower', cell: { c, a0, a1, rin: r0, rout: r1, n: n / 2 } })) });
  ring('vessel', T.vessel, R_VES_IN, R_VES, [0, 0], 128);
  ring('shield', T.shield, R_SH0, R_SH1, [0, 0], 128);
  ring('shell', T.shell, R_YOKE, R_CM, [0, 0], 128);
  // the yoke: lower half whole; upper half in three angular pieces round the heat exchanger's hole
  const yoke = { part: 'yoke', tone: T.yoke, cells: [] };
  yoke.cells.push({ half: 'lower', cell: { a0: Math.PI, a1: TAU, rin: stadiumR, rout: R_YOKE, n: 96, breaks: yokeBreaks } });
  yoke.cells.push({ half: 'upper', cell: { a0: 0, a1: Math.PI / 2 - HX_HALF, rin: stadiumR, rout: R_YOKE, n: 40, breaks: yokeBreaks } });
  yoke.cells.push({ half: 'upper', cell: { a0: Math.PI / 2 + HX_HALF, a1: Math.PI, rin: stadiumR, rout: R_YOKE, n: 40, breaks: yokeBreaks } });
  yoke.cells.push({ half: 'upper', cell: { a0: Math.PI / 2 - HX_HALF, a1: Math.PI / 2 + HX_HALF, rin: stadiumR, rout: hxNear, n: 16, endsOff: true } });
  yoke.cells.push({ half: 'upper', cell: { a0: Math.PI / 2 - HX_HALF, a1: Math.PI / 2 + HX_HALF, rin: hxFar, rout: R_YOKE, n: 16, endsOff: true } });
  parts.push(yoke);
  ring('hx', T.hx, HX_R0, HX_R1, [0, HX_Y], 48);
  for (const sx of [1, -1]) {
    const c = [sx * AP, 0];
    parts.push({ part: `collar${sx > 0 ? 'R' : 'L'}`, tone: T.collar, cells: [LOWER, UPPER].map(([a0, a1], h) => ({ half: h ? 'upper' : 'lower', cell: { c, a0, a1, rin: R_COL, rout: collarOut(sx), n: 64, breaks: collarBreaks(sx) } })) });
    // the coil: each block an annular sector, in every quadrant; the gaps between blocks are the copper wedges and the
    // collars' poles, drawn as the insulation round the coil
    const coil = { part: `coil${sx > 0 ? 'R' : 'L'}`, tone: T.cable, cells: [] };
    for (const [r0, r1, blocks] of [[R_COIL0, R_COIL1, INNER], [R_COIL2, R_COIL3, OUTER]]) {
      for (const [b0, b1] of blocks) for (const q of [0, 1, 2, 3]) {
        // quadrant q: 0 upper right, 1 upper left, 2 lower left, 3 lower right (round the aperture)
        const [a0, a1] = q === 0 ? [rad(b0), rad(b1)] : q === 1 ? [Math.PI - rad(b1), Math.PI - rad(b0)] : q === 2 ? [Math.PI + rad(b0), Math.PI + rad(b1)] : [TAU - rad(b1), TAU - rad(b0)];
        coil.cells.push({ half: q < 2 ? 'upper' : 'lower', cell: { c, a0, a1, rin: r0, rout: r1, n: Math.max(4, Math.round((b1 - b0) / 2)) } });
      }
    }
    parts.push(coil);
    // between the coil and the collars, and between the layers: insulation and the poles, a dark fill
    for (const [r0, r1] of [[R_COIL1, R_COIL2], [R_COIL3, R_COL]]) ring(`ins${sx > 0 ? 'R' : 'L'}${r0}`, T.ins, r0, r1, c, 64);
    // the wedges and poles inside the layers: the angular gaps between blocks
    const wedge = { part: `wedge${sx > 0 ? 'R' : 'L'}`, tone: T.wedge, cells: [] };
    for (const [r0, r1, blocks, top] of [[R_COIL0, R_COIL1, INNER, 90], [R_COIL2, R_COIL3, OUTER, 90]]) {
      const gaps = [[0, blocks[0][0]]];
      for (let i = 0; i < blocks.length - 1; i++) gaps.push([blocks[i][1], blocks[i + 1][0]]);
      gaps.push([blocks[blocks.length - 1][1], top]);
      for (const [b0, b1] of gaps) for (const q of [0, 1, 2, 3]) {
        if (b1 - b0 < 0.05) continue;
        const [a0, a1] = q === 0 ? [rad(b0), rad(b1)] : q === 1 ? [Math.PI - rad(b1), Math.PI - rad(b0)] : q === 2 ? [Math.PI + rad(b0), Math.PI + rad(b1)] : [TAU - rad(b1), TAU - rad(b0)];
        wedge.cells.push({ half: q < 2 ? 'upper' : 'lower', cell: { c, a0, a1, rin: r0, rout: r1, n: Math.max(2, Math.round((b1 - b0) / 3)) } });
      }
    }
    parts.push(wedge);
    ring(`ins${sx > 0 ? 'R' : 'L'}bore`, T.ins, R_TUBE, R_COIL0, c, 64);
    ring(`pipe${sx > 0 ? 'R' : 'L'}`, T.pipe, R_BORE, R_TUBE, c, 64);
  }
  return parts;
}

// ================================================================ magnet: the cut, life size
const magnet = g.node({ name: 'magnet' });
{
  const PARTS = cutParts();
  const body = new Geo(), lid = new Geo(), cables = new Geo(), lidCables = new Geo();
  for (const { part, tone, cells } of PARTS) {
    const isCable = part.startsWith('coil');
    const col = [...tone, 1];
    for (const { half, cell: cl } of cells) {
      const opt = cl.endsOff ? { endZ: [0, 0] } : {};
      if (half === 'lower') cell(isCable ? cables : body, cl, -LEN, 0, col, { ...opt, endZ: cl.endsOff ? [0, 0] : [-LID, 0] });
      else {
        // the upper half: behind the lid, with its face at -LID; and the lid itself, from -LID to 0
        cell(isCable ? cables : body, cl, -LEN, -LID, col, { ...opt, endZ: cl.endsOff ? [0, 0] : [-LID, -LID] });
        cell(isCable ? lidCables : lid, cl, -LID, 0, col, { ...opt, endZ: cl.endsOff ? [0, 0] : [-LID, 0] });
      }
    }
  }
  g.node({ name: 'magnet_body', parent: magnet, mesh: g.mesh('magnet_body', [{ geo: body.out(), material: M.steel }, { geo: cables.out(), material: M.cable }]) });
  g.node({ name: 'lid', parent: magnet, mesh: g.mesh('lid', [{ geo: lid.out(), material: M.steel }, { geo: lidCables.out(), material: M.cable }]) });

  // the turns on the cut face: a dark line between two turns of a block (the turns' broad faces are radial)
  const marks = new Geo(), lidMarks = new Geo();
  const Z = 0.0004, W = 0.00045, DARK = [...T.ins, 1];
  for (const sx of [1, -1]) {
    const c = [sx * AP, 0];
    for (const [r0, r1, blocks] of [[R_COIL0, R_COIL1, INNER], [R_COIL2, R_COIL3, OUTER]]) {
      for (const [b0, b1, nt] of blocks) for (let k = 1; k < nt; k++) for (const q of [0, 1, 2, 3]) {
        const d = rad(b0 + (b1 - b0) * k / nt);
        const a = q === 0 ? d : q === 1 ? Math.PI - d : q === 2 ? Math.PI + d : TAU - d;
        const u = [Math.cos(a), Math.sin(a)], nrm = [-u[1] * W / 2, u[0] * W / 2];
        const p0 = [c[0] + u[0] * r0, c[1] + u[1] * r0], p1 = [c[0] + u[0] * r1, c[1] + u[1] * r1];
        const z = q < 2 ? Z : Z, geo = q < 2 ? lidMarks : marks;
        geo.poly([[p0[0] - nrm[0], p0[1] - nrm[1], z], [p1[0] - nrm[0], p1[1] - nrm[1], z], [p1[0] + nrm[0], p1[1] + nrm[1], z], [p0[0] + nrm[0], p0[1] + nrm[1], z]], DARK, [0, 0, 1]);
      }
    }
  }
  g.node({ name: 'turns_lower', parent: magnet, mesh: mesh('turns_lower', marks, M.marks, true), extras: NOSHADOW });
  g.node({ name: 'turns_upper', parent: 'lid', mesh: mesh('turns_upper', lidMarks, M.marks, true), extras: NOSHADOW });

  empty('label_vessel', magnet, [-0.33, 0.33, 0]);
  empty('label_shield', magnet, [0.27, -0.27, 0]);
  empty('label_shell', magnet, [-0.198, -0.198, 0]);
  empty('label_yoke', magnet, [0.0, -0.21, 0]);
  empty('label_collar', magnet, [AP + 0.083, -0.05, 0]);
  empty('label_coil', magnet, [AP + 0.036, 0.036, 0]);
  empty('label_coil_left', magnet, [-AP - 0.036, 0.036, 0]);
  empty('label_pipe_r', magnet, [AP, -0.0258, 0]);
  empty('label_pipe_l', magnet, [-AP, -0.0258, 0]);
  empty('label_hx', magnet, [0, HX_Y + HX_R1, 0]);
  empty('label_aperture_r', magnet, [AP, 0, 0]);
  empty('label_aperture_l', magnet, [-AP, 0, 0]);
  empty('label_magnet', magnet, [0, R_VES, -6]);
  empty('label_magnet_end', magnet, [0, R_VES, -LEN]);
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
  const geo = new Geo(), arrows = new Geo(), Z = 0.0012, W = 0.0014;
  // colour by the field's direction: blue where it points up, orange where down, white across; dimmer in the iron
  const colAt = (x, y) => {
    const [bx, by] = Bxy(x, y), m = Math.hypot(bx, by) || 1, u = by / m;
    const k = clamp01(Math.abs(u) * 1.25);
    const base = v3.lerp(WHITE, u > 0 ? UP : DOWN, smooth(k));
    const iron = Math.hypot(Math.abs(x) - AP, y) > R_COL && Math.hypot(x, y) < R_YOKE;
    return [...base, iron ? 0.55 : 0.95];
  };
  for (const pts of lines) {
    const i0 = geo.count;
    pts.forEach((p, k) => {
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)];
      const t = v3.norm([b[0] - a[0], b[1] - a[1], 0]), n = [-t[1] * W / 2, t[0] * W / 2];
      const c = colAt(p[0], p[1]);
      geo.vert([p[0] - n[0], p[1] - n[1], Z], [0, 0, 1], c); geo.vert([p[0] + n[0], p[1] + n[1], Z], [0, 0, 1], c);
    });
    for (let k = 0; k < pts.length - 1; k++) { const a = i0 + k * 2; geo.I.push(a, a + 1, a + 3, a, a + 3, a + 2); }
    // an arrowhead where the line crosses the midplane inside an aperture, pointing along it
    for (let k = 1; k < pts.length; k++) {
      const [x0, y0] = pts[k - 1], [x1, y1] = pts[k];
      if ((y0 < 0) === (y1 < 0) || !inAperture(x1, y1)) continue;
      const t = v3.norm([x1 - x0, y1 - y0, 0]), nn = [-t[1], t[0]], L = 0.0065, H = 0.0032, c = colAt(x1, y1);
      const tip = [x1 + t[0] * L / 2, y1 + t[1] * L / 2, Z + 0.0002], back = [x1 - t[0] * L / 2, y1 - t[1] * L / 2];
      arrows.poly([[back[0] - nn[0] * H, back[1] - nn[1] * H, Z + 0.0002], tip, [back[0] + nn[0] * H, back[1] + nn[1] * H, Z + 0.0002]], [c[0], c[1], c[2], 1], [0, 0, 1]);
    }
  }
  g.node({ name: 'field_lines', parent: field, mesh: mesh('field_lines', geo, M.glow, true), extras: NOSHADOW });
  g.node({ name: 'field_arrows', parent: field, mesh: mesh('field_arrows', arrows, M.solidGlow, true), extras: NOSHADOW });
  empty('label_field_up', field, [AP + 0.006, 0.012, 0]);
  empty('label_field_down', field, [-AP - 0.006, 0.012, 0]);
  empty('label_field_iron', field, [0, -0.15, 0]);
}

// ================================================================ the bunches, in the two pipes
// Bunches 7.5 m apart (25 ns), each a glow about as long as a real bunch (σ ≈ 7.5 cm) and drawn far wider than a beam
// (a fraction of a millimetre). The right pipe's run toward the cut, the left pipe's away from it. Slowed down: one
// bunch spacing every 2.5 s.
{
  const beams = g.node({ name: 'beams', parent: magnet });
  const PERIOD = 2.5;
  for (const [sx, col, dir, nm] of [[1, UP, 1, 'beam_r'], [-1, DOWN, -1, 'beam_l']]) {
    const geo = new Geo();
    // a bunch: nested ellipsoids, stretched along z
    const one = new Geo().glow([0, 0, 0], 1, col, { shells: 4, seg: 14, rings: 7, core: 0.85, edge: 0.08, white: 0.6 });
    one.transform((p) => [p[0] * 0.006, p[1] * 0.006, p[2] * 0.15]);
    for (let k = 0; k < 2; k++) geo.merge(new Geo().merge(one).translate([0, 0, -k * BUNCH_GAP]));
    // the train moves one spacing a period and jumps back, so the next bunch takes the place of the one before: toward
    // the cut from z -7.5 to 0 (its lead bunch reaches the cut), away from it from 0 to -7.5
    const [zA, zB] = dir > 0 ? [-BUNCH_GAP, 0] : [0, -BUNCH_GAP];
    const train = g.node({ name: nm, parent: beams, t: [sx * AP, 0, zA] });
    g.node({ name: `${nm}_bunches`, parent: train, mesh: mesh(`${nm}_bunches`, geo, M.glow, true), extras: NOSHADOW });
    track('bunches_run', nm, 'translation', [[0, sx * AP, 0, zA], [PERIOD, sx * AP, 0, zB], [PERIOD + 0.001, sx * AP, 0, zA]]);
    empty(`label_${nm}`, magnet, [sx * AP, 0.004, -1.6]);
  }
}

// ================================================================ arc: the neighbours along the ring, life size
// The ring's own coordinates (the core's): x outward, y up, s along the beam; the cut at s = 0, the ring's centre at
// x = -R_BEND. A magnet's slot is PITCH long; the vessel stops short of its ends and a sleeve covers each join.
{
  const arc = g.node({ name: 'arc' });
  const ringPos = (s, x, y) => { const a = s / R_BEND, h = Math.sin(a / 2); return [x * Math.cos(a) - 2 * R_BEND * h * h, y, (R_BEND + x) * Math.sin(a)]; };
  // in glTF the beam runs along -z at the cut (the magnet lies behind it): s maps to z = s
  const tube = new Geo().tubeX(-(PITCH - 0.8) / 2, (PITCH - 0.8) / 2, R_VES, R_VES, 48, [...T.vessel, 1], [...T.vessel, 1], true);
  const sleeve = new Geo().tubeX(-0.25, 0.25, 0.468, 0.468, 48, [...T.shell, 1], [...T.shell, 1], false);
  const tr = [], ro = [], st = [], sr = [];
  for (let k = 1; k <= 24; k++) {
    const sMid = -PITCH * k + 0.4 - (PITCH - 0.8) / 2 - 0.4 + PITCH / 2;      // the slot's middle
    const s = -PITCH * (k + 0.5);
    const p = ringPos(s, 0, 0), a = s / R_BEND;
    // the tube lies along x in its own frame; turn it to the beam's direction at s (z rotated by the angle a about y)
    const q = quat.mul(quat.axis([0, 1, 0], -a), quat.axis([0, 1, 0], -Math.PI / 2));
    tr.push(...p); ro.push(...q);
    const ps = ringPos(-PITCH * k, 0, 0), as = -PITCH * k / R_BEND;
    st.push(...ps); sr.push(...quat.mul(quat.axis([0, 1, 0], -as), quat.axis([0, 1, 0], -Math.PI / 2)));
    void sMid;
  }
  const tubeMesh = g.mesh('arc_vessel', [{ geo: tube.out(), material: M.steel }]);
  const sleeveMesh = g.mesh('arc_sleeve', [{ geo: sleeve.out(), material: M.steel }]);
  g.node({ name: 'arc_vessels', parent: arc, mesh: tubeMesh, instances: { translation: Float32Array.from(tr), rotation: Float32Array.from(ro) } });
  g.node({ name: 'arc_sleeves', parent: arc, mesh: sleeveMesh, instances: { translation: Float32Array.from(st), rotation: Float32Array.from(sr) } });
  empty('label_neighbour', arc, ringPos(-PITCH * 1.5, 0, R_VES));
  empty('label_arc', arc, ringPos(-PITCH * 12, 0, R_VES));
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
