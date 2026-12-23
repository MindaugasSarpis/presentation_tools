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
const LEN = 15.0;                                   // the cut magnet's vessel, behind the cut (the model's length)
const LID = 3.6;                                    // the lid: the upper half of the first metres
// a coil quadrant, degrees from the midplane: [from, to, turns] (15 turns inner, 25 outer)
const INNER = [[0.4, 18, 5], [21, 38.6, 5], [47, 57.6, 3], [65, 72, 2]];
const OUTER = [[0.5, 31.5, 16], [35, 52.5, 9]];
// the arc's half cell (JINST §2.1): 53.45 m, three dipoles and a short straight section in a 6.63 m cryostat; the
// slots' split and the vessels' lengths in them are the model's
const HALF_CELL = 53.45, SSS = 6.63, PITCH = (HALF_CELL - SSS) / 3, GAP = 0.6;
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
    // the beam screen inside the cold bore: a tube 46.5 mm across with flats 36.9 mm apart (bare, inside), 1 mm wall
    // (the wall is the model's)
    const sOut = (rr, f) => (a) => Math.min(rr, f / Math.max(1e-9, Math.abs(Math.sin(a))));
    const fb = (rr, f) => { const k = Math.asin(f / rr); return [k, Math.PI - k, Math.PI + k, TAU - k]; };
    parts.push({ part: `screen${sx > 0 ? 'R' : 'L'}`, tone: T.pipe, cells: [LOWER, UPPER].map(([a0, a1], h) => ({ half: h ? 'upper' : 'lower', cell: { c, a0, a1, rin: sOut(0.02325, 0.01845), rout: sOut(0.02425, 0.01945), n: 48, breaks: [...fb(0.02325, 0.01845), ...fb(0.02425, 0.01945)] } })) });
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

// ================================================================ overlays on the cut: the current, cos θ, the forces
// The current in the coil runs along the magnet: toward the viewer (a dot) on one side of an aperture and away (a
// cross) on the other. For the right aperture's field to point up, its coil's current comes toward the viewer on the
// left side and goes away on the right; the left aperture's is the reverse.
const ringMark = (geo, [x, y], r0, r1, z, col, n = 28) => { const i0 = geo.count; for (let s = 0; s <= n; s++) { const a = (s / n) * TAU; geo.vert([x + r0 * Math.cos(a), y + r0 * Math.sin(a), z], [0, 0, 1], col); geo.vert([x + r1 * Math.cos(a), y + r1 * Math.sin(a), z], [0, 0, 1], col); } for (let s = 0; s < n; s++) { const a = i0 + s * 2; geo.I.push(a, a + 1, a + 3, a, a + 3, a + 2); } };
const bar = (geo, p0, p1, w, z, col) => { const d = v3.norm([p1[0] - p0[0], p1[1] - p0[1], 0]), n = [-d[1] * w / 2, d[0] * w / 2]; geo.poly([[p0[0] - n[0], p0[1] - n[1], z], [p1[0] - n[0], p1[1] - n[1], z], [p1[0] + n[0], p1[1] + n[1], z], [p0[0] + n[0], p0[1] + n[1], z]], col, [0, 0, 1]); };
const arrow2d = (geo, p0, p1, w, head, z, col) => {
  const d = v3.norm([p1[0] - p0[0], p1[1] - p0[1], 0]), n = [-d[1], d[0]], b = [p1[0] - d[0] * head, p1[1] - d[1] * head];
  bar(geo, p0, b, w, z, col);
  geo.poly([[b[0] - n[0] * head * 0.55, b[1] - n[1] * head * 0.55, z], [p1[0], p1[1], z], [b[0] + n[0] * head * 0.55, b[1] + n[1] * head * 0.55, z]], col, [0, 0, 1]);
};
{
  const cur = new Geo(), Z = 0.0008, C = [...WHITE, 1];
  for (const sx of [1, -1]) {
    const c = [sx * AP, 0];
    for (const [r0, r1, blocks] of [[R_COIL0, R_COIL1, INNER], [R_COIL2, R_COIL3, OUTER]]) for (const [b0, b1] of blocks) for (const q of [0, 1, 2, 3]) {
      const d = rad((b0 + b1) / 2), a = q === 0 ? d : q === 1 ? Math.PI - d : q === 2 ? Math.PI + d : TAU - d;
      const r = (r0 + r1) / 2, p = [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)];
      const rr = Math.min(0.0034, (r1 - r0) * 0.3, r * rad(b1 - b0) * 0.32);
      ringMark(cur, p, rr * 0.78, rr, Z, C);
      const toward = (Math.cos(a) < 0) === (sx > 0);            // right aperture: toward the viewer on its left side
      if (toward) ringMark(cur, p, 0, rr * 0.32, Z, C, 12);
      else { const k = rr * 0.62; bar(cur, [p[0] - k, p[1] - k], [p[0] + k, p[1] + k], rr * 0.2, Z, C); bar(cur, [p[0] - k, p[1] + k], [p[0] + k, p[1] - k], rr * 0.2, Z, C); }
    }
  }
  g.node({ name: 'current', parent: magnet, mesh: mesh('current', cur, M.solidGlow, true), extras: NOSHADOW });
  empty('label_current_toward', 'current', [AP - R_COIL2 - 0.006, 0.03, 0]);
  empty('label_current_away', 'current', [AP + R_COIL2 + 0.006, 0.03, 0]);
  // the ideal: a current density J0·cos θ round the aperture, as bars outside the coil whose length is |cos θ|
  const ct = new Geo(), R0 = R_COIL3 + 0.0035, L = 0.024;
  for (let k = 0; k < 72; k++) {
    const a = (k + 0.5) / 72 * TAU, cc = Math.cos(a);
    if (Math.abs(cc) < 0.03) continue;
    const u = [Math.cos(a), Math.sin(a)], p0 = [AP + u[0] * R0, u[1] * R0], p1 = [AP + u[0] * (R0 + L * Math.abs(cc)), u[1] * (R0 + L * Math.abs(cc))];
    bar(ct, p0, p1, 0.0016, Z + 0.0004, [...WHITE, 0.9]);
  }
  ringMark(ct, [AP, 0], R0 - 0.0004, R0, Z + 0.0004, [...GREY, 0.8], 96);
  g.node({ name: 'costheta', parent: magnet, mesh: mesh('costheta', ct, M.glow, true), extras: NOSHADOW });
  empty('label_costheta', 'costheta', [AP + R0 + L + 0.002, 0.0, 0]);
  // the forces on the coil at full field, per quadrant: 1.8 MN/m outward sideways, 0.81 MN/m toward the midplane
  const fo = new Geo(), F = [...WHITE, 1];
  for (const sx of [1, -1]) for (const sxx of [1, -1]) for (const sy of [1, -1]) {
    const c = [sx * AP + sxx * (R_COIL0 + R_COIL3) / 2 * Math.cos(rad(28)), sy * (R_COIL0 + R_COIL3) / 2 * Math.sin(rad(28))];
    const dir = v3.norm([sxx * 1.8, -sy * 0.81, 0]), len = 0.045;   // outward sideways, toward the midplane (Fy < 0 above it)
    arrow2d(fo, [c[0] - dir[0] * 0.004, c[1] - dir[1] * 0.004], [c[0] + dir[0] * len, c[1] + dir[1] * len], 0.0026, 0.009, Z + 0.0006, F);
  }
  g.node({ name: 'forces', parent: magnet, mesh: mesh('forces', fo, M.solidGlow, true), extras: NOSHADOW });
  empty('label_force', 'forces', [AP + 0.075, 0.035, 0]);
}

// ================================================================ a quench: a normal zone in the right coil, spreading
// In the opened magnet: the coil's cut along the midplane (y = 0) glows where it has turned resistive. It starts in a
// short stretch and spreads both ways along the coil; the speeds are the model's.
{
  const qn = g.node({ name: 'quench', parent: magnet });
  const geo = new Geo();
  for (const [x0, x1] of [[AP - R_COIL3, AP - R_COIL0], [AP + R_COIL0, AP + R_COIL3]]) {
    const L = 1, y = 0.0006;
    for (const [w, a] of [[1, 0.9], [1.25, 0.35], [1.6, 0.15]]) {
      const xm = (x0 + x1) / 2, hw = (x1 - x0) / 2 * w;
      geo.poly([[xm - hw, y, L / 2], [xm + hw, y, L / 2], [xm + hw, y, -L / 2], [xm - hw, y, -L / 2]], [1, 0.97, 0.9, a], [0, 1, 0]);
    }
  }
  const zone = g.node({ name: 'quench_zone', parent: qn, t: [0, 0, -1.8], s: [1, 1, 0.02] });
  g.node({ name: 'quench_glow', parent: zone, mesh: mesh('quench_glow', geo, M.glow, true), extras: NOSHADOW });
  track('quench_spreads', 'quench_zone', 'scale', [[0, 1, 1, 0.02], [0.6, 1, 1, 0.02], [3.2, 1, 1, 3.4], [4.6, 1, 1, 3.4], [4.601, 1, 1, 0.02]]);
  empty('label_quench', qn, [AP + (R_COIL0 + R_COIL3) / 2, 0.004, -1.8]);
}

// ================================================================ arc: the neighbouring magnets along the ring, life size
// The ring's own coordinates (the core's): x outward, y up, the beam along -z behind the cut, the ring's centre at
// x = -R_BEND. Back from the cut: the half cells' pattern, three dipoles and a short straight section; each vessel
// stops GAP short of its slot and a sleeve covers each join.
{
  const arc = g.node({ name: 'arc' });
  const ringPos = (s, x, y) => { const a = s / R_BEND, h = Math.sin(a / 2); return [x * Math.cos(a) - 2 * R_BEND * h * h, y, -(R_BEND + x) * Math.sin(a)]; };
  const turn = (s) => quat.mul(quat.axis([0, 1, 0], s / R_BEND), quat.axis([0, 1, 0], Math.PI / 2));   // +x of the tube along the beam (−z at the cut)
  const D = { tr: [], ro: [] }, Q = { tr: [], ro: [] }, J = { tr: [], ro: [] };
  // the slots behind the cut magnet: the cut magnet is the last dipole of its half cell (so a short straight section
  // follows it), its slot from s = 0 to s = PITCH (s counts back from the cut)
  let s = PITCH, k = 0;
  J.tr.push(...ringPos(s, 0, 0)); J.ro.push(...turn(s));
  while (s < 330) {
    const isQ = k % 4 === 0, len = isQ ? SSS : PITCH - GAP / 4;
    const mid = s + len / 2;
    const into = isQ ? Q : D;
    into.tr.push(...ringPos(mid, 0, 0)); into.ro.push(...turn(mid));
    s += len; k++;
    J.tr.push(...ringPos(s, 0, 0)); J.ro.push(...turn(s));
  }
  const tubeD = new Geo().tubeX(-(PITCH - GAP / 4 - GAP) / 2, (PITCH - GAP / 4 - GAP) / 2, R_VES, R_VES, 48, [...T.vessel, 1], [...T.vessel, 1], true);
  const tubeQ = new Geo().tubeX(-(SSS - GAP) / 2, (SSS - GAP) / 2, R_VES, R_VES, 48, [...T.shell, 1], [...T.shell, 1], true);
  const sleeve = new Geo().tubeX(-GAP / 2 - 0.05, GAP / 2 + 0.05, 0.40, 0.40, 40, [...T.yoke, 1], [...T.yoke, 1], false);
  const inst = (o) => ({ translation: Float32Array.from(o.tr), rotation: Float32Array.from(o.ro) });
  g.node({ name: 'arc_dipoles', parent: arc, mesh: g.mesh('arc_dipole', [{ geo: tubeD.out(), material: M.steel }]), instances: inst(D) });
  g.node({ name: 'arc_sss', parent: arc, mesh: g.mesh('arc_sss', [{ geo: tubeQ.out(), material: M.steel }]), instances: inst(Q) });
  g.node({ name: 'arc_joins', parent: arc, mesh: g.mesh('arc_join', [{ geo: sleeve.out(), material: M.steel }]), instances: inst(J) });
  empty('label_neighbour', arc, ringPos(PITCH + SSS + PITCH * 1.5, 0, R_VES));
  empty('label_sss', arc, ringPos(PITCH + SSS / 2, 0, R_VES));
  empty('label_arc', arc, ringPos(200, 0, R_VES));
  empty('label_hero', magnet, [0, R_VES, -LEN / 2]);
}

// ================================================================ push: the force on a moving charge
// Metres. A square region of field pointing up (blue arrows); a proton comes in straight, is bent on a circle while
// in the field, and leaves straight. The grey line is where it would have gone with no field. The radius is the
// model's (a symbol: a real proton of 7 TeV in 8.33 T bends on a radius of 2.8 km).
const PUSH = [40, 0, 0];
{
  const push = g.node({ name: 'push', t: PUSH });
  const H = 1.2, Rc = 1.6, z0 = -0.8;
  // the region: its outline on the floor of the field, faint
  const reg = new Geo(), Y = -0.32, edge = [...GREY, 0.7];
  for (const [p0, p1] of [[[-H, -H], [H, -H]], [[H, -H], [H, H]], [[H, H], [-H, H]], [[-H, H], [-H, -H]]]) {
    const d = v3.norm([p1[0] - p0[0], 0, p1[1] - p0[1]]), n = [-d[2] * 0.008, 0, d[0] * 0.008];
    reg.poly([[p0[0] - n[0], Y, p0[1] - n[2]], [p0[0] + n[0], Y, p0[1] + n[2]], [p1[0] + n[0], Y, p1[1] + n[2]], [p1[0] - n[0], Y, p1[1] - n[2]]], edge, [0, 1, 0]);
  }
  reg.poly([[-H, Y - 0.001, -H], [-H, Y - 0.001, H], [H, Y - 0.001, H], [H, Y - 0.001, -H]], [...UP, 0.06], [0, 1, 0]);
  g.node({ name: 'push_region', parent: push, mesh: mesh('push_region', reg, M.glow, true), extras: NOSHADOW });
  // the field: a grid of arrows pointing up
  const arr = new Geo();
  const shaft = new Geo().tubeX(0, 0.48, 0.012, 0.012, 10, [...UP, 1], [...UP, 1]), head = new Geo().tubeX(0.48, 0.62, 0.04, 0, 12, [...UP, 1], [...UP, 1]);
  const upArrow = new Geo().merge(shaft).merge(head).rotate(quat.axis([0, 0, 1], Math.PI / 2));
  for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) arr.merge(new Geo().merge(upArrow).translate([-H + (i + 0.5) * 2 * H / 5, Y, -H + (j + 0.5) * 2 * H / 5]));
  g.node({ name: 'push_field', parent: push, mesh: g.mesh('push_field', [{ geo: arr.out({ unlit: true }), material: M.solidGlow }]), extras: NOSHADOW });
  // the path: straight in, on the circle, straight out
  const pts = [];
  for (let x = -2.6; x < -H; x += 0.1) pts.push([x, 0, z0]);
  const phiEnd = Math.acos((z0 + Rc - H) / Rc);                 // where the circle leaves the region at z = H
  for (let k = 0; k <= 48; k++) { const f = phiEnd * k / 48; pts.push([-H + Rc * Math.sin(f), 0, z0 + Rc - Rc * Math.cos(f)]); }
  const dirOut = [Math.cos(phiEnd), 0, Math.sin(phiEnd)], pe = pts[pts.length - 1];
  for (let k = 1; k <= 10; k++) pts.push(v3.add(pe, v3.mul(dirOut, k * 0.12)));
  const path = new Geo(), ghost = new Geo();
  const ribbonY = (geo, P, w, col) => { const i0 = geo.count; P.forEach((p, k) => { const a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)], d = v3.norm(v3.sub(b, a)), n = [-d[2] * w / 2, 0, d[0] * w / 2]; geo.vert(v3.sub(p, n), [0, 1, 0], col); geo.vert(v3.add(p, n), [0, 1, 0], col); }); for (let k = 0; k < P.length - 1; k++) { const a = i0 + k * 2; geo.I.push(a, a + 1, a + 3, a, a + 3, a + 2); } };
  ribbonY(path, pts, 0.03, [...UP, 0.9]);
  ribbonY(ghost, [[-H, 0, z0], [2.6, 0, z0]], 0.018, [...GREY, 0.55]);
  g.node({ name: 'push_path', parent: push, mesh: mesh('push_path', path, M.glow, true), extras: NOSHADOW });
  g.node({ name: 'push_straight', parent: push, mesh: mesh('push_straight', ghost, M.glow, true), extras: NOSHADOW });
  // the velocity and the force at one point on the circle
  const f = phiEnd * 0.45, P = [-H + Rc * Math.sin(f), 0, z0 + Rc - Rc * Math.cos(f)];
  const vdir = [Math.cos(f), 0, Math.sin(f)], fdir = [-Math.sin(f), 0, Math.cos(f)];
  const vecs = new Geo();
  const arrow3 = (from, dir, len, col) => { const a = new Geo().tubeX(0, len - 0.12, 0.014, 0.014, 10, col, col).merge(new Geo().tubeX(len - 0.12, len, 0.045, 0, 12, col, col)); a.rotate(quat.fromX(dir)).translate(from); vecs.merge(a); };
  arrow3(v3.add(P, [0, 0.02, 0]), vdir, 0.7, [...WHITE, 1]);
  arrow3(v3.add(P, [0, 0.02, 0]), fdir, 0.55, [...WHITE, 1]);
  g.node({ name: 'push_vectors', parent: push, mesh: g.mesh('push_vectors', [{ geo: vecs.out({ unlit: true }), material: M.solidGlow }]), extras: NOSHADOW });
  // the proton
  const pr = new Geo().glow([0, 0, 0], 0.09, UP, { shells: 4, seg: 14, rings: 8, core: 0.95, edge: 0.1, white: 0.7 });
  g.node({ name: 'proton', parent: push, t: pts[0] });
  g.node({ name: 'proton_glow', parent: 'proton', mesh: mesh('proton_glow', pr, M.glow, true), extras: NOSHADOW });
  let len = 0; const cum = [0]; for (let k = 1; k < pts.length; k++) { len += v3.len(v3.sub(pts[k], pts[k - 1])); cum.push(len); }
  const RUN = 4.2, keys = pts.map((p, k) => [cum[k] / len * RUN, ...p]);
  keys.push([RUN + 0.6, ...pts[pts.length - 1]], [RUN + 0.601, ...pts[0]]);
  track('proton_bends', 'proton', 'translation', keys);
  empty('label_push_v', push, v3.add(P, v3.mul(vdir, 0.75)));
  empty('label_push_f', push, v3.add(P, v3.mul(fdir, 0.6)));
  empty('label_push_b', push, [H - 0.24, Y + 0.62, -H + 0.24]);
  empty('label_push_straight', push, [2.2, 0, z0]);
  empty('label_push_proton', push, [-2.2, 0, z0]);
}

// ================================================================ ring: the LHC at 1:100
// Eight straight sections of about 528 m and eight arcs between them, 26.7 km round: drawn as a rounded octagon,
// each arc a circle's eighth with its 154 dipoles spread evenly along it (the real arc has its magnets in cells,
// with quadrupoles between). The dipoles are drawn ten times thicker than they are, the tunnel as a line.
const RING_AT = [400, 0, 0], RS = 0.01;
const C_LHC = 26659, S_LSS = 528, A_ARC = C_LHC / 8 - S_LSS, R_ARC = A_ARC / (Math.PI / 4);
{
  const ring = g.node({ name: 'ring', t: RING_AT, s: RS });
  // walk the outline: straight, arc, eight times, counter-clockwise seen from above (+y)
  const pts = [], dips = { tr: [], ro: [] };
  let p = [0, 0, 0], h = 0;                               // heading: the angle from +x toward -z
  const dirOf = (a) => [Math.cos(a), 0, -Math.sin(a)];
  for (let o = 0; o < 8; o++) {
    for (let k = 0; k < 8; k++) { pts.push(p); p = v3.add(p, v3.mul(dirOf(h), S_LSS / 8)); }
    const c = v3.add(p, v3.mul(dirOf(h + Math.PI / 2), R_ARC));
    for (let k = 0; k < 40; k++) { pts.push(p); const a = (k + 1) / 40 * Math.PI / 4; p = v3.add(c, v3.mul(dirOf(h + a - Math.PI / 2), R_ARC)); }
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
  const line = new Geo(), W = 14;
  { const i0 = line.count; [...P, P[0]].forEach((q, k, A) => { const a = A[Math.max(0, k - 1)], b = A[Math.min(A.length - 1, k + 1)], d = v3.norm(v3.sub(b, a)), n = [-d[2] * W / 2, 0, d[0] * W / 2]; line.vert(v3.sub(q, n), [0, 1, 0], [...GREY, 1]); line.vert(v3.add(q, n), [0, 1, 0], [...GREY, 1]); }); for (let k = 0; k < P.length; k++) { const a = i0 + k * 2; line.I.push(a, a + 1, a + 3, a, a + 3, a + 2); } }
  g.node({ name: 'ring_tunnel', parent: ring, mesh: mesh('ring_tunnel', line, M.solidGlow, true), extras: NOSHADOW });
  const dip = new Geo().box([0, 0, 0], [14.3, 5.7, 5.7], [...T.collar, 1]);
  g.node({ name: 'ring_dipoles', parent: ring, mesh: g.mesh('ring_dipole', [{ geo: dip.out(), material: M.steel }]), instances: { translation: Float32Array.from(dips.tr), rotation: Float32Array.from(dips.ro), scale: Float32Array.from(dips.tr.map(() => 1)).map((v, i) => (i % 3 === 0 ? 1 : 10)) } });
  // one bunch going round (one of the two beams; the other runs the other way, 0.194 m away: one line at this scale)
  const b = new Geo().glow([0, 0, 0], 90, UP, { shells: 4, seg: 12, rings: 6, core: 0.95, edge: 0.1, white: 0.6 });
  g.node({ name: 'ring_bunch', parent: ring, t: P[0] });
  g.node({ name: 'ring_bunch_glow', parent: 'ring_bunch', mesh: mesh('ring_bunch_glow', b, M.glow, true), extras: NOSHADOW });
  const LOOP = 9, keys = [];
  for (let k = 0; k <= P.length; k++) keys.push([k / P.length * LOOP, ...P[k % P.length]]);
  track('bunch_goes_round', 'ring_bunch', 'translation', keys);
  const far = P.reduce((m, q) => (q[2] > m[2] ? q : m), P[0]);
  empty('label_ring', ring, [far[0], 0, far[2] + 300]);
  empty('label_ring_arc', ring, [dips.tr[3 * 77], 0, dips.tr[3 * 77 + 2]]);
  empty('label_ring_straight', ring, P[4]);
  // FCC-hh, for scale: a ring 90.7 km round beside it (its shape drawn as a circle; the study's is not one)
  const fcc = g.node({ name: 'fcc', parent: ring });
  const RF = 90700 / TAU, fc = new Geo(), off = [-(RF + 4600), 0, 0];
  { const n = 240, i0 = fc.count; for (let k = 0; k <= n; k++) { const a = k / n * TAU, u = [Math.cos(a), 0, Math.sin(a)]; fc.vert(v3.add(off, v3.mul(u, RF - W)), [0, 1, 0], [...GREY, 0.8]); fc.vert(v3.add(off, v3.mul(u, RF + W)), [0, 1, 0], [...GREY, 0.8]); } for (let k = 0; k < n; k++) { const a = i0 + k * 2; fc.I.push(a, a + 1, a + 3, a, a + 3, a + 2); } }
  g.node({ name: 'fcc_ring', parent: fcc, mesh: mesh('fcc_ring', fc, M.glow, true), extras: NOSHADOW });
  empty('label_fcc', fcc, [off[0], 0, off[2] + RF]);
  empty('label_ring_centre', ring, [0, 0, 0]);
}

// ================================================================ cable: the inner layer's cable, ten times life size
// 28 strands of 1.065 mm in two rows, 15.1 mm wide, thicker on one edge (keystoned: 1.736 to 2.064 mm). Each strand
// runs round the flat cable as it goes along, from the top row to the bottom row and back: every strand takes every
// place in turn. The lay length is the model's (about 110 mm).
const CABLE_AT = [-40, 0, 0];
{
  const cab = g.node({ name: 'cable', t: CABLE_AT, s: 10 });
  const N = 28, d = 0.001065, r = d / 2 * 0.96, Wc = 0.0151, t0 = 0.001736, t1 = 0.002064, LP = 0.110, LEN_C = 0.07;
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
  const geo = new Geo(), SIDES = 7, STEPS = 70, col = [...T.cable, 1];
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
    const c0 = geo.vert(P[0], [0, 0, 1], [...T.cable.map((v) => v * 1.12), 1]);
    for (let s = 0; s < SIDES; s++) { const an = s / SIDES * TAU; geo.vert(v3.add(P[0], [Math.cos(an) * r, Math.sin(an) * r, 0.00001]), [0, 0, 1], [...T.cable.map((v) => v * 1.12), 1]); }
    for (let s = 0; s < SIDES; s++) geo.I.push(c0, c0 + 1 + s, c0 + 1 + (s + 1) % SIDES);
  }
  g.node({ name: 'cable_strands', parent: cab, mesh: g.mesh('cable_strands', [{ geo: geo.out(), material: M.cable }]) });
  empty('label_cable_strand', cab, loop(3 / N).map((v, i) => (i === 2 ? -0.004 : v)));
  empty('label_cable_width', cab, [0, -half(0), 0]);
  empty('label_cable', cab, [0, half(0) + 0.002, -0.03]);
}

// ================================================================ strand: one strand cut across, a hundred times life size
// 1.065 mm across; about 8900 filaments of niobium-titanium, 7 µm each, in copper (1.65 times as much copper as
// superconductor by area). Drawn spread evenly in a ring round a copper core, inside a copper skin: the real strand
// has them in hexagonal groups; their number, size and the copper's share are the source's.
const STRAND_AT = [-40, 0, 4];
{
  const st = g.node({ name: 'strand', t: STRAND_AT, s: 100 });
  const R = 0.0005325, TH = 0.0002, Rin = 0.000146, Rout = 0.00047, FD = 0.000007, PIT = 0.000009;
  const cu = new Geo();
  cell(cu, { a0: 0, a1: TAU, rin: 0, rout: R, n: 128 }, -TH, 0, [...T.cable, 1], { inner: false });
  g.node({ name: 'strand_copper', parent: st, mesh: g.mesh('strand_copper', [{ geo: cu.out(), material: M.copper }]) });
  const hex = new Geo(); { const pts = []; for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + Math.PI / 6; pts.push([Math.cos(a) * FD / Math.sqrt(3), Math.sin(a) * FD / Math.sqrt(3), 0.000004]); } hex.poly(pts, [...T.yoke.map((v) => v * 1.3), 1], [0, 0, 1]); }
  const tr = [];
  const rowH = PIT * Math.sqrt(3) / 2;
  for (let j = -Math.ceil(Rout / rowH); j <= Math.ceil(Rout / rowH); j++) for (let i = -Math.ceil(Rout / PIT) - 1; i <= Math.ceil(Rout / PIT) + 1; i++) {
    const x = (i + (j & 1) * 0.5) * PIT, y = j * rowH, rr = Math.hypot(x, y);
    if (rr > Rin && rr < Rout) tr.push(x, y, 0);
  }
  g.node({ name: 'strand_filaments', parent: st, mesh: g.mesh('strand_filament', [{ geo: hex.out(), material: M.filament }]), instances: { translation: Float32Array.from(tr) } });
  ctx.log?.(`strand: ${tr.length / 3} filaments drawn`);
  empty('label_strand_copper', st, [R * 0.72, -R * 0.62, 0]);
  empty('label_strand_filaments', st, [Rout * 0.62, Rout * 0.62, 0]);
  empty('label_strand_core', st, [0, 0, 0]);
  empty('label_strand', st, [0, R + 0.00008, 0]);
}

// ================================================================ circuit: one sector's dipoles in series
// A schematic (metres, its sizes the model's): magnets in a row, joined in series; across each a diode, which stays
// shut while the magnet is superconducting; a power converter and an energy-extraction resistor. The third magnet has
// quenched: the current goes round it through its diode, while the resistor takes the energy out of the circuit.
const CIRCUIT_AT = [0, 8, 0];
{
  const ci = g.node({ name: 'circuit', t: CIRCUIT_AT });
  const NM = 6, SP = 1.9, MW = 1.3, MH = 0.42, X0 = -(NM - 1) * SP / 2, YT = 0.62, YB = -1.2;
  const mag = new Geo(), wire = new Geo(), dio = new Geo(), WC = [...GREY, 1], DC = [...WHITE, 1];
  const wbar = (geo, p0, p1, w, col) => bar(geo, p0, p1, w, 0, col);
  for (let m = 0; m < NM; m++) {
    const x = X0 + m * SP;
    mag.chamferBox([x, 0, 0], [MW, MH, MH], 0.05, [...T.vessel, 1]);
    // the wires: into the magnet, out of it, and the diode's branch above it
    wbar(wire, [x - SP / 2, 0], [x - MW / 2, 0], 0.03, WC);
    wbar(wire, [x - SP / 2, 0], [x - SP / 2, YT], 0.03, WC); wbar(wire, [x - SP / 2, YT], [x - 0.12, YT], 0.03, WC);
    wbar(wire, [x + 0.12, YT], [x + SP / 2, YT], 0.03, WC); wbar(wire, [x + SP / 2, YT], [x + SP / 2, 0], 0.03, WC);
    wbar(wire, [x + MW / 2, 0], [x + SP / 2, 0], 0.03, WC);
    // a diode symbol: a triangle pointing along the current, and a bar
    dio.poly([[x - 0.12, YT - 0.11, 0.001], [x + 0.08, YT, 0.001], [x - 0.12, YT + 0.11, 0.001]], DC, [0, 0, 1]);
    bar(dio, [x + 0.1, YT - 0.12], [x + 0.1, YT + 0.12], 0.035, 0.001, DC);
  }
  // round the ends: down to the return line, the power converter on it (the draft's part) and the resistor
  const xl = X0 - SP / 2, xr = X0 + (NM - 1) * SP + SP / 2;
  wbar(wire, [xl, 0], [xl, YB], 0.03, WC); wbar(wire, [xr, 0], [xr, YB], 0.03, WC);
  wbar(wire, [xl, YB], [-0.5, YB], 0.03, WC); wbar(wire, [0.5, YB], [2.0, YB], 0.03, WC); wbar(wire, [3.0, YB], [xr, YB], 0.03, WC);
  // the resistor: a zigzag
  { const zz = []; for (let k = 0; k <= 8; k++) zz.push([2.0 + k * 0.125, YB + (k === 0 || k === 8 ? 0 : (k % 2 ? 0.14 : -0.14))]); for (let k = 0; k < 8; k++) wbar(dio, zz[k], zz[k + 1], 0.035, DC); }
  g.node({ name: 'circuit_magnets', parent: ci, mesh: g.mesh('circuit_magnets', [{ geo: mag.out(), material: M.steel }]) });
  g.node({ name: 'circuit_wires', parent: ci, mesh: mesh('circuit_wires', wire, M.solidGlow, true), extras: NOSHADOW });
  g.node({ name: 'circuit_symbols', parent: ci, mesh: mesh('circuit_symbols', dio, M.solidGlow, true), extras: NOSHADOW });
  // the quenched magnet glows
  const q = new Geo().glow([0, 0, 0], 1, [1, 0.96, 0.88], { shells: 4, seg: 16, rings: 8, core: 0.55, edge: 0.05, white: 0.8 });
  q.transform((p) => [p[0] * MW * 0.62, p[1] * MH * 1.1, p[2] * MH * 1.1]);
  g.node({ name: 'circuit_quench', parent: ci, t: [X0 + 2 * SP, 0, 0], mesh: mesh('circuit_quench', q, M.glow, true), extras: NOSHADOW });
  // the current: dots along the path, round magnet 3 through its diode
  const path = [[xl, YB], [xl, 0]];
  for (let m = 0; m < NM; m++) {
    const x = X0 + m * SP;
    if (m === 2) path.push([x - SP / 2, YT], [x + SP / 2, YT], [x + SP / 2, 0]);
    else path.push([x + SP / 2, 0]);
  }
  path.push([xr, YB], [xl, YB]);
  const segs = []; let tot = 0; for (let k = 1; k < path.length; k++) { const l = Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1]); segs.push(l); tot += l; }
  const at = (s) => { s = ((s % tot) + tot) % tot; for (let k = 0; k < segs.length; k++) { if (s <= segs[k]) { const f = s / segs[k]; return [path[k][0] + (path[k + 1][0] - path[k][0]) * f, path[k][1] + (path[k + 1][1] - path[k][1]) * f, 0.06]; } s -= segs[k]; } return [...path[0], 0.06]; };
  const dot = new Geo().sphere([0, 0, 0], 0.055, 12, 8, [...WHITE, 1]);
  const dotMesh = g.mesh('current_dot', [{ geo: dot.out({ unlit: true }), material: M.solidGlow }]);
  const ND = 18, LOOP = 7;
  for (let k = 0; k < ND; k++) {
    const nm = `current_dot_${k}`, s0 = k / ND * tot;
    g.node({ name: nm, parent: ci, t: at(s0), mesh: dotMesh, extras: NOSHADOW });
    const keys = [];
    for (let i = 0; i <= 48; i++) keys.push([i / 48 * LOOP, ...at(s0 + i / 48 * tot)]);
    // every key is on the path; the loop's last key is its first, so the dot does not jump
    track('current_flows', nm, 'translation', keys);
  }
  empty('label_circuit_magnet', ci, [X0, -MH / 2 - 0.1, 0]);
  empty('label_circuit_quench', ci, [X0 + 2 * SP, -MH / 2 - 0.1, 0]);
  empty('label_circuit_diode', ci, [X0 + 2 * SP, YT + 0.16, 0]);
  empty('label_circuit_resistor', ci, [2.5, YB - 0.2, 0]);
  empty('label_circuit_converter', ci, [0, YB - 0.3, 0]);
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
