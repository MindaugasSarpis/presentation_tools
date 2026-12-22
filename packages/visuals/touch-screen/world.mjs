// The escape of touch-screen's scene spec (scene.yaml, part `world`, form gltf-builder): everything the explainer
// draws but the controller chip of the modern panel (the spec's one solid part). Five pieces, each under its own node:
//
//   cern     CERN's touch screen of 1973 at ten times life size (1 unit = 1 mm under a node scaled 0.01): the sheet of
//            glass, sixteen button positions (4 x 4, as planned in CERN 73-6 and used on the SPS consoles), the cathode-ray
//            tube behind it with its legends, a pointing hand. From far the copper is a faint tint, as the report says
//            the lines are "effectively invisible"; round the button the story follows the lines are drawn one by
//            one: 80 µm wide and 80 µm apart, two interleaved combs between two bus bars, the earthed lines round
//            them, after the report's Fig. 1a.
//   section  a cut through six pairs of those lines at 400 times life size (1 unit = 1 µm): glass, copper, the plastic
//            sheet, the field between neighbouring lines, and a piece of fingertip that comes down on it.
//   detect   how the touch was detected: the reference oscillator's wave, the button's own, the phase between them,
//            the error voltage against its threshold, the output, and the sixteen bits of the register.
//   xy       Stumpe's proposal of March 1977: two planes of lines, a touch that lights several of each, the point
//            worked out from them.
//   modern   a projected-capacitive panel of today, in the layout Barrett and Omote give for the first iPhone: ten
//            columns 1 mm wide and 5 mm apart over fifteen rows 5 mm high, under a cover glass.
//
// The panels stand upright and are looked at from a little above.
//
// What is drawn from a source: the button and its lines (width, spacing, count: measured on CERN 73-6, Fig. 1a), the
// hand, the modern panel's rows and columns. What is this model's own (facts.md, item 6): the size of the CERN sheet
// of glass and the spacing of its buttons, the legends (examples), the routing of the leads, the thickness of the
// glass and of the plastic sheet, every field line (a symbol: a few arcs where the field is), the waves' shapes and
// the time everything takes. The text says so of the legends, the field lines and the speeds.
//
// Light. Scienced's stage has no bloom and no additive blending, so everything that glows is unlit, some of it alpha
// blended. Nothing casts a shadow (`castShadow: false`): the stage's shadow map is too coarse for lines 0.8 mm wide.
//
// The hand is lib/hand.mesh, baked by bake/hand.py from Blender Studio's Human Base Meshes (CC0).
//
//   build(g, ctx) → { clips, anchors, stats }
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { Geo, v3, quat, linRgb, TAU } from '../lib/scienced/shapes.mjs';
import { runs, widthOf } from './lib/font5x7.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const rad = (d) => (d * Math.PI) / 180;
const smooth = (k) => k * k * (3 - 2 * k);
const mulberry32 = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const r3 = (v) => Math.round(v * 1000) / 1000;

// lib/hand.mesh: 'MESH', uint32 header length, JSON header, float32 positions, uint16 indices, a byte of occlusion a vertex
function readMesh(file) {
  const b = readFileSync(file);
  if (b.subarray(0, 4).toString() !== 'MESH') throw new Error(`${file}: not a mesh`);
  const hl = b.readUInt32LE(4), head = JSON.parse(b.subarray(8, 8 + hl).toString());
  const P = new Float32Array(head.vertices * 3), I = new Uint16Array(head.triangles * 3);
  let o = 8 + hl;
  for (let i = 0; i < P.length; i++, o += 4) P[i] = Math.round(b.readFloatLE(o) * 16384) / 16384;   // on a binary grid (1/16384 m): such floats pack well
  for (let i = 0; i < I.length; i++, o += 2) I[i] = b.readUInt16LE(o);
  const AO = new Uint8Array(b.subarray(o, o + head.vertices));
  if (AO.length !== head.vertices) throw new Error(`${file}: no occlusion bytes`);
  return { head, P, I, AO };
}
// smooth normals, weighted by the triangles' areas, on a binary grid (1/256) so they pack well
function normalsOf(P, I) {
  const N = new Float64Array(P.length);
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3;
    const u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], w = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
    const n = v3.cross(u, w);
    for (const k of [a, b, c]) { N[k] += n[0]; N[k + 1] += n[1]; N[k + 2] += n[2]; }
  }
  const out = new Float32Array(P.length);
  for (let i = 0; i < N.length; i += 3) { const n = v3.norm([N[i], N[i + 1], N[i + 2]]); for (let k = 0; k < 3; k++) out[i + k] = Math.round(n[k] * 256) / 256; }
  return out;
}

export async function build(g, ctx) {
const anchors = [];
const NOSHADOW = { castShadow: false };
const S10 = 0.01;                                       // ten times life size: a millimetre is a centimetre of scene
const UPRIGHT = [0, 0, 0, 1];                            // the panels stand upright; a step's camera looks down on them

// ---------------------------------------------------------------- materials
const pbr = (name, rgb, metallic, roughness, more = {}) => g.material({ name, pbrMetallicRoughness: { baseColorFactor: rgb.length === 4 ? rgb : [...rgb, 1], metallicFactor: metallic, roughnessFactor: roughness }, ...more });
const unlit = (name, rgba, more = {}) => g.material({
  name, pbrMetallicRoughness: { baseColorFactor: rgba.length === 4 ? rgba : [...rgba, 1], metallicFactor: 0, roughnessFactor: 1 },
  extensions: { KHR_materials_unlit: {} }, ...more,
});
const BLEND = { alphaMode: 'BLEND' }, BOTH = { doubleSided: true };
const AZURE = linRgb(0.26, 0.58, 0.95), PALE = linRgb(0.88, 0.96, 1.0), CYAN = linRgb(0.58, 0.86, 1.0), WARM = linRgb(0.95, 0.66, 0.11);
const PHOSPHOR = linRgb(0.72, 1.0, 0.80);
// the copper, gold-plated; the two combs of a button are told apart by a redder and a paler gold
const COMB_A = linRgb(0.98, 0.58, 0.30), COMB_B = linRgb(1.0, 0.88, 0.52), EARTH = linRgb(0.50, 0.42, 0.27), FLOAT = linRgb(0.36, 0.37, 0.40), GOLD = linRgb(0.95, 0.74, 0.36);
const SKIN = linRgb(0.78, 0.57, 0.47), SKIN_DEEP = linRgb(0.50, 0.25, 0.20);
const M = {
  glass: pbr('glass', [...linRgb(0.80, 0.90, 0.90), 0.06], 0, 0.14, BLEND),
  glassEdge: unlit('glass_edge', [...linRgb(0.50, 0.80, 0.72), 0.5], BLEND),
  metal: unlit('copper_lines', [1, 1, 1, 1], BOTH),             // vertex colours: the combs, the earthed lines, the leads
  tint: unlit('copper_tint', [1, 1, 1, 1], BLEND),              // the same from far: a faint tint
  pad: pbr('solder_pad', GOLD, 1, 0.36),
  crtFace: pbr('tube_face', linRgb(0.03, 0.038, 0.042), 0, 0.5),
  crtBody: pbr('tube_body', linRgb(0.20, 0.205, 0.22), 0, 0.6),
  phosphor: unlit('legend', [...PHOSPHOR, 1]),
  phosphorDim: unlit('legend_frame', [...linRgb(0.30, 0.50, 0.38), 1]),
  skin: pbr('skin', [1, 1, 1], 0, 0.56),                        // vertex colours: the skin's tone, shaded by lib/hand.mesh's occlusion
  skinCut: pbr('skin_cut', [1, 1, 1, 1], 0, 0.7, { ...BLEND, ...BOTH }),   // the cut faces of the piece of fingertip: vertex colours and alpha
  glow: unlit('glow', [1, 1, 1, 1], { ...BLEND, ...BOTH }),     // vertex colours and alpha: field lines, lit lines
  solidGlow: unlit('light', [1, 1, 1, 1], BOTH),                // the same, opaque
  plastic: pbr('plastic_sheet', [...linRgb(0.95, 0.93, 0.86), 0.26], 0, 0.25, BLEND),
  sectionGlass: pbr('glass_cut', [...linRgb(0.62, 0.80, 0.80), 0.42], 0, 0.2, BLEND),
  screen: unlit('display_off', linRgb(0.027, 0.035, 0.052)),
  ito: unlit('ito', [1, 1, 1, 1], BLEND),
  detector: pbr('detector', linRgb(0.16, 0.17, 0.2), 0.2, 0.5),
};
const mesh = (name, geo, material, unlitGeo = true) => g.mesh(name, [{ geo: geo.out({ unlit: unlitGeo }), material }]);
const rect = (geo, x0, y0, x1, y1, z, col) => geo.poly([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], col, [0, 0, 1]);
// a ribbon along `pts`, its width `w` along the unit vector `wv`; col: rgba, or a function of 0..1 along it
const ribbon = (geo, pts, wv, w, col) => {
  const i0 = geo.count, h = v3.mul(wv, w / 2);
  pts.forEach((p, k) => { const c = typeof col === 'function' ? col(k / (pts.length - 1)) : col; geo.vert(v3.sub(p, h), [0, 0, 1], c); geo.vert(v3.add(p, h), [0, 0, 1], c); });
  for (let k = 0; k < pts.length - 1; k++) { const a = i0 + k * 2; geo.I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  return geo;
};
// a line drawn in a plane of constant z, `w` wide
const stroke = (geo, pts, w, col, z = 0) => {
  const i0 = geo.count;
  pts.forEach((p, k) => {
    const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)], d = v3.norm([b[0] - a[0], b[1] - a[1], 0]), n = [-d[1] * w / 2, d[0] * w / 2];
    const c = typeof col === 'function' ? col(k / (pts.length - 1)) : col;
    geo.vert([p[0] - n[0], p[1] - n[1], z], [0, 0, 1], c); geo.vert([p[0] + n[0], p[1] + n[1], z], [0, 0, 1], c);
  });
  for (let k = 0; k < pts.length - 1; k++) { const a = i0 + k * 2; geo.I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  return geo;
};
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
/** Shown (at `full`) in the given intervals, gone otherwise; `end` is the clip's length. */
const onOff = (clip, node, intervals, end, full = 1) => {
  const f = typeof full === 'number' ? [full, full, full] : full;
  const keys = [[0, 0, 0, 0]];
  for (const [a, b] of intervals) { keys.push([a, ...f]); if (b < end) keys.push([b, 0, 0, 0]); }
  keys.push([end, ...(intervals.length && intervals[intervals.length - 1][1] >= end ? f : [0, 0, 0])]);
  track(clip, node, 'scale', keys, true);
};
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
/** Keys of an eased move from a to b between t0 and t1. */
const glide = (t0, t1, a, b, n = 6) => Array.from({ length: n + 1 }, (_, k) => [t0 + (t1 - t0) * k / n, ...v3.lerp(a, b, ease(k / n))]);

// ---------------------------------------------------------------- the hand
const HAND = readMesh(join(HERE, 'lib/hand.mesh'));
// Its colour a vertex: the skin's tone, darker and redder where the baked occlusion says little light reaches (between
// the fingers, in the folds), and fading to black over the last of the forearm, where the model ends.
const handColor = new Uint8Array(HAND.head.vertices * 4);
{ let far = 0; for (let i = 0; i < HAND.P.length; i += 3) far = Math.max(far, Math.hypot(HAND.P[i], HAND.P[i + 1], HAND.P[i + 2]));
  for (let v = 0; v < HAND.head.vertices; v++) {
    const ao = HAND.AO[v] / 255, k = Math.min(1, ao / 0.62) ** 1.35;
    const d = Math.hypot(HAND.P[v * 3], HAND.P[v * 3 + 1], HAND.P[v * 3 + 2]), fade = smooth(Math.min(1, Math.max(0, (far - d) / 0.09)));
    const c = v3.mul(v3.lerp(SKIN_DEEP, SKIN, k), (0.42 + 0.58 * k) * fade);
    handColor.set([Math.round(c[0] * 255), Math.round(c[1] * 255), Math.round(c[2] * 255), 255], v * 4);
  } }
const handMesh = g.mesh('hand', [{ geo: { position: HAND.P, normal: normalsOf(HAND.P, HAND.I), color: handColor, index: HAND.I }, material: M.skin }]);
/**
 * A pointing hand whose index finger touches `at` (the panel's millimetres; the panel's +z is toward the viewer). The
 * finger stands `tilt` degrees off the surface and the arm comes from below, turned `yaw` degrees about the normal.
 * Nodes: `name` (place it, slide it), `name_lift` (clips lift it off the surface), `name_mesh`.
 */
function hand(name, parent, at, { tilt = 38, yaw = 28, mirror = false, lifted = false } = {}) {
  // hand frame (x across, y back along the finger, z the nail's side) → panel frame
  const q = quat.mul(quat.axis([0, 0, 1], rad(yaw)), [0, Math.sin(rad(tilt) / 2), Math.cos(rad(tilt) / 2), 0]);
  // the vertex that touches: the lowest along the panel's normal within 12 mm of the index finger's pad
  let low = Infinity, contact = [0, 0, 0];
  for (let i = 0; i < HAND.P.length; i += 3) {
    const p = [HAND.P[i] * (mirror ? -1 : 1), HAND.P[i + 1], HAND.P[i + 2]];
    if (Math.hypot(p[0], p[1], p[2]) > 0.012) continue;                       // the pad is the mesh's origin
    const w = quat.rotate(q, p);
    if (w[2] < low) { low = w[2]; contact = w; }
  }
  const back = quat.rotate(q, [0, 1, 0]);                                   // back along the finger, in the panel's frame
  const up = v3.add(v3.mul(back, 14), [0, 0, 20]);                          // where a lifted hand is: 2 cm off, drawn back
  g.node({ name, parent, t: at });
  g.node({ name: `${name}_lift`, parent: name, t: lifted ? up : [0, 0, 0] });
  g.node({ name: `${name}_mesh`, parent: `${name}_lift`, t: v3.add(v3.mul(contact, -1000), [0, 0, 0.06]), r: q, s: [mirror ? -1000 : 1000, 1000, 1000], mesh: handMesh, extras: NOSHADOW });
  return { up, back };
}

// ================================================================ cern: the touch screen of 1973
const GW = 230, GH = 180, GT = 3;                        // the sheet of glass, mm (its thickness is this model's)
const BW = 15, BH = 16;                                  // a button's capacitor (Fig. 1a, "enlargement about six times")
const PITCH = 0.16, LINE = 0.08;                         // 80 µm lines, 80 µm apart
const BX = (i) => (i - 1.5) * 50, BY = (j) => (1.5 - j) * 38;
const HERO = { i: 1, j: 1 }, HX = BX(HERO.i), HY = BY(HERO.j);
const NEAR = { x0: HX - 24, x1: HX + 24, y0: HY - 18.08, y1: HY + 18.08 };  // where the lines are drawn one by one
// the leads (this model's routing): from the left bus bar down to the lower edge, from the right one up to the upper
const leadL = (i, j) => BX(i) - BW / 2 - 1.3 - 0.9 * (3 - j), leadR = (i, j) => BX(i) + BW / 2 + 1.3 + 0.9 * j;
const Y_PAD = GH / 2 - 4, JOG = 0.9;
const Z_CU = 0.02;
const cern = g.node({ name: 'cern', t: [0, 1.25, 0], r: UPRIGHT, s: S10 });
{
  g.node({ name: 'glass', parent: cern, mesh: mesh('glass', new Geo().box([0, 0, -GT / 2], [GW, GH, GT]), M.glass, false), extras: NOSHADOW });
  const edge = new Geo(), e = 0.5;
  for (const s of [-1, 1]) edge.box([0, s * (GH / 2 - e / 2), -GT / 2], [GW, e, GT]).box([s * (GW / 2 - e / 2), 0, -GT / 2], [e, GH - 2 * e, GT]);
  const edgeMesh = mesh('glass_edge', edge, M.glassEdge);
  g.node({ name: 'glass_edge', parent: cern, mesh: edgeMesh, extras: NOSHADOW });

  // ---- from far: the copper as a tint. The earthed pattern, the buttons, their bus bars and leads, the pads
  const T_EARTH = [...EARTH, 0.07], T_BTN = [...GOLD, 0.15], T_BUS = [...GOLD, 0.42], T_LEAD = [...GOLD, 0.24];
  const farButton = (geo, i, j) => {
    const x = BX(i), y = BY(j), z = Z_CU + 0.01;
    rect(geo, x - BW / 2, y - BH / 2, x + BW / 2, y + BH / 2, z, T_BTN);
    rect(geo, x - BW / 2 - 0.44, y - BH / 2, x - BW / 2, y + BH / 2, z, T_BUS); rect(geo, x + BW / 2, y - BH / 2, x + BW / 2 + 0.44, y + BH / 2, z, T_BUS);
    const xl = leadL(i, j), xr = leadR(i, j), w = 0.24, yb = y - BH / 2 - JOG, yt = y + BH / 2 + JOG;
    rect(geo, x - BW / 2 - 0.44, yb - w, x - BW / 2, y - BH / 2, z, T_LEAD); rect(geo, xl - w, yb - w, x - BW / 2 - 0.44, yb + w, z, T_LEAD); rect(geo, xl - w, -Y_PAD, xl + w, yb - w, z, T_LEAD);
    rect(geo, x + BW / 2, y + BH / 2, x + BW / 2 + 0.44, yt + w, z, T_LEAD); rect(geo, x + BW / 2 + 0.44, yt - w, xr + w, yt + w, z, T_LEAD); rect(geo, xr - w, yt + w, xr + w, Y_PAD, z, T_LEAD);
  };
  const rest = new Geo(), far = new Geo(), pads = new Geo();
  const X0 = -GW / 2 + 2, X1 = GW / 2 - 2, Y0 = -GH / 2 + 2, Y1 = GH / 2 - 2;
  rect(rest, X0, Y0, X1, NEAR.y0, Z_CU, T_EARTH); rect(rest, X0, NEAR.y1, X1, Y1, Z_CU, T_EARTH);
  rect(rest, X0, NEAR.y0, NEAR.x0, NEAR.y1, Z_CU, T_EARTH); rect(rest, NEAR.x1, NEAR.y0, X1, NEAR.y1, Z_CU, T_EARTH);
  rect(far, NEAR.x0, NEAR.y0, NEAR.x1, NEAR.y1, Z_CU, T_EARTH);
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
    // a lead that crosses the near region is drawn there line by line, so it is cut out of the far tint
    farButton(i === HERO.i ? far : rest, i, j);
    pads.box([leadL(i, j), -Y_PAD - 1.4, 0.06], [0.7, 2.8, 0.12]).box([leadR(i, j), Y_PAD + 1.4, 0.06], [0.7, 2.8, 0.12]);
  }
  const restMesh = mesh('copper_far', rest, M.tint), farMesh = mesh('copper_far_hero', far, M.tint), padMesh = mesh('pads', pads, M.pad, false);
  g.node({ name: 'copper_rest', parent: cern, mesh: restMesh, extras: NOSHADOW });
  g.node({ name: 'pads', parent: cern, mesh: padMesh, extras: NOSHADOW });
  g.node({ name: 'far', parent: cern, mesh: farMesh, extras: NOSHADOW });

  // ---- from near: every line round the story's button (Fig. 1a)
  const L = new Geo(), z = Z_CU;
  const line = (x0, y, x1, col) => rect(L, x0, y - LINE / 2, x1, y + LINE / 2, z, [...col, 1]);
  const vline = (x, y0, y1, col) => rect(L, x - LINE / 2, y0, x + LINE / 2, y1, z, [...col, 1]);
  // three lines side by side with cross-connections ("in triplicate with frequent cross-connections")
  const triple = (x, y0, y1, col) => {
    for (const d of [-PITCH, 0, PITCH]) vline(x + d, y0, y1, col);
    for (let y = y0 + 0.6, k = 0; y < y1 - 0.2; y += 1.3, k++) rect(L, x - (k % 2 ? 0 : PITCH), y, x + (k % 2 ? PITCH : 0), y + LINE, z, [...col, 1]);
  };
  const tripleH = (x0, x1, y, col) => { for (const d of [-PITCH, 0, PITCH]) line(x0, y + d, x1, col); };
  // the story's button: two bus bars, each feeding every other line
  const bx0 = HX - BW / 2, bx1 = HX + BW / 2, by0 = HY - BH / 2, by1 = HY + BH / 2;
  const busL = bx0 - 0.2, busR = bx1 + 0.2;
  triple(busL, by0, by1, COMB_A); triple(busR, by0, by1, COMB_B);
  const nComb = Math.round(BH / PITCH);
  for (let k = 0; k < nComb; k++) {
    const y = by0 + PITCH / 2 + k * PITCH;
    if (k % 2 === 0) line(bx0 - 0.04, y, bx1 - 0.42, COMB_A); else line(bx0 + 0.42, y, bx1 + 0.04, COMB_B);
  }
  // its leads, and the leads of the other buttons of its column that pass by
  const passing = [];                                     // { x, y0, y1 }: where the earthed lines make room
  for (let j = 0; j < 4; j++) {
    const yb = BY(j) - BH / 2 - JOG, yt = BY(j) + BH / 2 + JOG, xl = leadL(HERO.i, j), xr = leadR(HERO.i, j);
    const a = [Math.max(NEAR.y0, -Y_PAD), Math.min(NEAR.y1, yb)], b = [Math.max(NEAR.y0, yt), Math.min(NEAR.y1, Y_PAD)];
    if (a[1] > a[0]) { triple(xl, a[0], a[1] + (j === HERO.j ? PITCH : 0), COMB_A); passing.push({ x: xl, y0: a[0], y1: a[1] + 0.4 }); }
    if (b[1] > b[0]) { triple(xr, b[0] - (j === HERO.j ? PITCH : 0), b[1], COMB_B); passing.push({ x: xr, y0: b[0] - 0.4, y1: b[1] }); }
  }
  { // the story's button's own jogs: bus bar → lead
    const yb = by0 - JOG, yt = by1 + JOG, xl = leadL(HERO.i, HERO.j), xr = leadR(HERO.i, HERO.j);
    triple(busL, yb - PITCH, by0, COMB_A); tripleH(xl - PITCH, busL + PITCH, yb, COMB_A);
    triple(busR, by1, yt + PITCH, COMB_B); tripleH(busR - PITCH, xr + PITCH, yt, COMB_B);
  }
  // unconnected wires between the button and the earthed lines
  for (const s of [-1, 1]) for (const k of [0, 1]) line(bx0 + 0.6, (s < 0 ? by0 : by1) + s * (0.2 + k * PITCH), bx1 - 0.6, FLOAT);
  for (const k of [0, 1]) { vline(busL - 0.42 - k * PITCH, by0 + 0.3, by1 + 0.3, FLOAT); vline(busR + 0.42 + k * PITCH, by0 - 0.3, by1 - 0.3, FLOAT); }
  // the earthed lines over everything else, cross-connected here and there
  const rnd = mulberry32(73);
  const nEarth = Math.round((NEAR.y1 - NEAR.y0) / PITCH);
  for (let k = 0; k < nEarth; k++) {
    const y = NEAR.y0 + PITCH / 2 + k * PITCH;
    const cuts = [];
    if (y > by0 - 0.62 && y < by1 + 0.62) cuts.push([busL - 0.84, busR + 0.84]);
    for (const p of passing) if (y > p.y0 - 0.1 && y < p.y1 + 0.1) cuts.push([p.x - 0.42, p.x + 0.42]);
    if (Math.abs(y - (by0 - JOG)) < 0.42) cuts.push([leadL(HERO.i, HERO.j) - 0.42, busL + 0.42]);
    if (Math.abs(y - (by1 + JOG)) < 0.42) cuts.push([busR - 0.42, leadR(HERO.i, HERO.j) + 0.42]);
    cuts.sort((a, b) => a[0] - b[0]);
    let x = NEAR.x0;
    for (const [a, b] of cuts) { if (a > x) line(x, y, a, EARTH); x = Math.max(x, b); }
    if (x < NEAR.x1) line(x, y, NEAR.x1, EARTH);
    // a cross-connection to the next line, at a few places
    for (let n = 0; n < 3; n++) {
      const cx = NEAR.x0 + 1 + rnd() * (NEAR.x1 - NEAR.x0 - 2);
      if (cuts.some(([a, b]) => cx > a - 0.3 && cx < b + 0.3) || k === nEarth - 1) continue;
      rect(L, cx, y, cx + LINE, y + PITCH, z, [...EARTH, 1]);
    }
  }
  g.node({ name: 'near', parent: cern, mesh: mesh('copper_lines', L, M.metal), extras: NOSHADOW });

  // ---- the cathode-ray tube behind the glass: its face, the funnel and the neck (a superellipse that turns round)
  const Z_FACE = -9, FA = 111, FB = 86;
  const sup = (a, b, n, th) => { const c = Math.cos(th), s = Math.sin(th); return [a * Math.sign(c) * Math.abs(c) ** (2 / n), b * Math.sign(s) * Math.abs(s) ** (2 / n)]; };
  const SEG = 56;
  const face = new Geo();
  { const i0 = face.count; face.vert([0, 0, Z_FACE], [0, 0, 1]);
    for (let s = 0; s < SEG; s++) { const [x, y] = sup(FA, FB, 7, (s / SEG) * TAU); face.vert([x, y, Z_FACE], [0, 0, 1]); }
    for (let s = 0; s < SEG; s++) face.I.push(i0, i0 + 1 + s, i0 + 1 + ((s + 1) % SEG)); }
  const body = new Geo();
  { const rings = [];
    const add = (zz, a, b, n) => rings.push(Array.from({ length: SEG }, (_, s) => { const [x, y] = sup(a, b, n, (s / SEG) * TAU); return [x, y, zz]; }));
    add(Z_FACE, FA, FB, 7); add(Z_FACE - 9, FA + 1.5, FB + 1.5, 7);
    for (let k = 1; k <= 9; k++) { const u = k / 9, f = 1 - smooth(u) ** 0.85; add(Z_FACE - 9 - 150 * u, 19 + (FA - 17.5) * f, 19 + (FB - 17.5) * f, 2 + 5 * (1 - u) ** 1.5); }
    add(Z_FACE - 235, 19, 19, 2);
    const i0 = body.count;
    for (const r of rings) for (const p of r) body.vert(p, [0, 0, 0]);
    for (let k = 0; k < rings.length - 1; k++) for (let s = 0; s < SEG; s++) {
      const a = i0 + k * SEG + s, b = i0 + k * SEG + ((s + 1) % SEG), c = a + SEG, d = b + SEG;
      body.I.push(a, c, b, b, c, d);
    }
    const e0 = body.count; body.vert([0, 0, Z_FACE - 235], [0, 0, -1]);       // the neck's end
    const last = i0 + (rings.length - 1) * SEG;
    for (let s = 0; s < SEG; s++) body.I.push(e0, last + ((s + 1) % SEG), last + s);
    body.N = Array.from(normalsOf(Float32Array.from(body.P), body.I));
  }
  const faceMesh = mesh('tube_face', face, M.crtFace, false), bodyMesh = mesh('tube_body', body, M.crtBody, false);
  g.node({ name: 'tube_face', parent: cern, mesh: faceMesh, extras: NOSHADOW });
  g.node({ name: 'tube_body', parent: cern, mesh: bodyMesh, extras: NOSHADOW });

  // ---- the legends the tube writes: a box and two rows of eight characters a button (the legends are examples)
  const DP = 0.60, Z_LEG = Z_FACE + 0.12;
  const FW = 40, FH = 22;
  const frames = new Geo();
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
    const x = BX(i), y = BY(j), w = 0.4;
    rect(frames, x - FW / 2, y + FH / 2 - w, x + FW / 2, y + FH / 2, Z_LEG); rect(frames, x - FW / 2, y - FH / 2, x + FW / 2, y - FH / 2 + w, Z_LEG);
    rect(frames, x - FW / 2, y - FH / 2 + w, x - FW / 2 + w, y + FH / 2 - w, Z_LEG); rect(frames, x + FW / 2 - w, y - FH / 2 + w, x + FW / 2, y + FH / 2 - w, Z_LEG);
  }
  const legend = (list) => {
    const geo = new Geo();
    list.forEach((rows, n) => {
      const cx = BX(n % 4), cy = BY(Math.floor(n / 4)), h = rows.length * 7 + (rows.length - 1) * 2;
      rows.forEach((text, r) => {
        const x0 = cx - widthOf(text) * DP / 2, yTop = cy + h * DP / 2 - r * 9 * DP;
        for (const u of runs(text)) rect(geo, x0 + u.x0 * DP, yTop - (u.row + 0.86) * DP, x0 + u.x1 * DP - 0.1 * DP, yTop - u.row * DP, Z_LEG);
      });
    });
    return geo;
  };
  const SETS = {
    a: [['RF', 'CAVITIES'], ['VACUUM'], ['BEAM', 'MONITORS'], ['TIMING'], ['INJECT'], ['MAGNETS'], ['EXTRACT'], ['POWER', 'SUPPLIES'],
      ['COOLING', 'WATER'], ['ACCESS'], ['ALARMS'], ['LOGBOOK'], ['NORTH', 'AREA'], ['WEST', 'AREA'], ['HELP'], ['MAIN', 'MENU']],
    b: [['MAIN', 'BENDS'], ['MAIN', 'QUADS'], ['SEXTU-', 'POLES'], ['CORREC-', 'TORS'], ['SEXTANT', '1'], ['SEXTANT', '2'], ['SEXTANT', '3'], ['SEXTANT', '4'],
      ['SEXTANT', '5'], ['SEXTANT', '6'], ['ALL', 'SEXTANTS'], ['STATUS'], ['SET', 'CURRENT'], ['RAMP'], ['BACK'], ['MAIN', 'MENU']],
    c: [['ION', 'PUMPS'], ['GAUGES'], ['VALVES'], ['LEAK', 'CHECK'], ['SECTOR', '1'], ['SECTOR', '2'], ['SECTOR', '3'], ['SECTOR', '4'],
      ['SECTOR', '5'], ['SECTOR', '6'], ['ALL', 'SECTORS'], ['STATUS'], ['PLOT'], ['LIMITS'], ['BACK'], ['MAIN', 'MENU']],
  };
  const frameMesh = mesh('legend_frames', frames, M.phosphorDim);
  const legMesh = Object.fromEntries(Object.entries(SETS).map(([k, list]) => [k, mesh(`legends_${k}`, legend(list), M.phosphor)]));
  g.node({ name: 'legends', parent: cern });
  g.node({ name: 'leg_frames', parent: 'legends', mesh: frameMesh, extras: NOSHADOW });
  g.node({ name: 'leg_a', parent: 'legends', mesh: legMesh.a, extras: NOSHADOW });
  g.node({ name: 'leg_b', parent: 'legends', s: 0, mesh: legMesh.b, extras: NOSHADOW });

  // ---- the hand, and the press that changes the legends
  const H = hand('hand_cern', cern, [HX + 1.5, HY - 1, 0.1], { lifted: true });
  {
    const END = 7.2, T_DOWN = 1.6, T_UP = 3.3, T_BACK = 5.6;
    track('press_button', 'hand_cern_lift', 'translation', [[0, ...H.up], [0.7, ...H.up], ...glide(0.7, T_DOWN, H.up, [0, 0, 0]).slice(1), [T_UP - 0.5, 0, 0, 0], ...glide(T_UP - 0.5, T_UP + 0.5, [0, 0, 0], H.up).slice(1), [END, ...H.up]]);
    onOff('press_button', 'leg_a', [[0, T_DOWN + 0.05], [T_BACK, END]], END);
    onOff('press_button', 'leg_b', [[T_DOWN + 0.05, T_BACK]], END);
    // a finger that rests on the button, for the steps that look at the lines
    track('finger_rests', 'hand_cern_lift', 'translation', [[0, 0, 0, 0], [3600, 0, 0, 0]]);
  }

  // ---- two more consoles (the SPS control room had three): the same meshes
  g.node({ name: 'consoles', parent: cern });
  for (const [k, x, set] of [['l', -292, 'c'], ['r', 292, 'b']]) {
    const c = g.node({ name: `console_${k}`, parent: 'consoles', t: [x, 0, 0] });
    for (const [n, m] of [['glass', g.json.nodes[g.id('glass')].mesh], ['edge', edgeMesh], ['rest', restMesh], ['hero', farMesh], ['pads', padMesh], ['face', faceMesh], ['body', bodyMesh], ['frames', frameMesh], ['legend', legMesh[set]]]) {
      g.node({ name: `console_${k}_${n}`, parent: c, mesh: m, extras: NOSHADOW });
    }
  }

  empty('label_glass', cern, [-GW / 2 + 6, GH / 2 - 4, 0]);
  empty('label_tube', cern, [GW / 2 - 22, -GH / 2 + 14, Z_FACE]);
  empty('label_legend', cern, [BX(2), BY(0) + FH / 2, Z_FACE]);
  empty('label_button', cern, [BX(3), BY(1), 0]);
  empty('label_hero', cern, [HX + BW / 2, HY + BH / 2, 0]);
  empty('label_lead', cern, [leadL(HERO.i, HERO.j), -Y_PAD + 6, 0]);
  empty('label_pad', cern, [leadR(3, 3), Y_PAD + 2, 0]);
  empty('label_comb_a', cern, [bx0 + 2.2, by1 - 3.1, 0]);
  empty('label_comb_b', cern, [bx1 - 2.2, by0 + 3.1, 0]);
  empty('label_bus', cern, [busL, HY + 1.5, 0]);
  empty('label_earth', cern, [bx1 + 3.6, by0 - 2.4, 0]);
  empty('label_float', cern, [HX, by1 + 0.3, 0]);
  empty('label_console_l', cern, [-292, GH / 2 + 4, 0]);
  empty('label_console_m', cern, [0, GH / 2 + 4, 0]);
  empty('label_console_r', cern, [292, GH / 2 + 4, 0]);
}

// ================================================================ section: a cut through the lines, 400 times life size
// 1 unit = 1 µm. x across the lines, y out of the screen, z along the lines; the cut faces the viewer at z = ZC.
{
  const sec = g.node({ name: 'section', t: [-9, 1.15, 0], s: 0.0004 });
  const NL = 12, XW = (NL / 2) * 160 + 80, ZC = 600, CU = 10, PL = 40, GD = 620;
  const X = (k) => (k - (NL - 1) / 2) * 160;
  // the glass: its top carries the lines; it fades downward, where it goes on for millimetres
  const glassGeo = new Geo();
  const GA = [...linRgb(0.62, 0.80, 0.80), 1], G0 = [...linRgb(0.62, 0.80, 0.80), 0];
  glassGeo.poly([[-XW, 0, ZC], [XW, 0, ZC], [XW, 0, -ZC], [-XW, 0, -ZC]], GA);
  glassGeo.poly([[-XW, -GD, ZC], [XW, -GD, ZC], [XW, 0, ZC], [-XW, 0, ZC]], [G0, G0, GA, GA]);
  glassGeo.poly([[XW, -GD, ZC], [XW, -GD, -ZC], [XW, 0, -ZC], [XW, 0, ZC]], [G0, G0, GA, GA]);
  glassGeo.poly([[-XW, -GD, -ZC], [-XW, -GD, ZC], [-XW, 0, ZC], [-XW, 0, -ZC]], [G0, G0, GA, GA]);
  g.node({ name: 'sec_glass', parent: sec, mesh: g.mesh('sec_glass', [{ geo: glassGeo.out(), material: pbr('glass_section', [1, 1, 1, 0.5], 0, 0.2, { ...BLEND, ...BOTH }) }]), extras: NOSHADOW });
  // the lines: comb A and comb B by turns, gold-plated copper 10 µm thick
  const cu = new Geo();
  for (let k = 0; k < NL; k++) cu.box([X(k), CU / 2, 0], [80, CU, ZC * 2], [...(k % 2 ? COMB_B : COMB_A), 1]);
  g.node({ name: 'sec_lines', parent: sec, mesh: g.mesh('sec_lines', [{ geo: cu.out(), material: pbr('copper_section', [1, 1, 1], 0.85, 0.38) }]), extras: NOSHADOW });
  // the plastic sheet over them
  g.node({ name: 'sec_plastic', parent: sec, mesh: mesh('sec_plastic', new Geo().box([0, CU + PL / 2, 0], [XW * 2, PL, ZC * 2]), M.plastic, false), extras: NOSHADOW });
  // the field between neighbours: arcs over the lines (through the plastic into the air) and under them (in the glass)
  const arcs = new Geo();
  const arc = (geo, x0, x1, y0, h, zz, a0 = 0.95) => {
    const pts = Array.from({ length: 15 }, (_, i) => { const u = i / 14; return [x0 + (x1 - x0) * (1 - Math.cos(Math.PI * u)) / 2, y0 + h * Math.sin(Math.PI * u), zz]; });
    stroke(geo, pts, 7, (u) => [...v3.lerp(AZURE, PALE, Math.sin(Math.PI * u) * 0.6), a0], zz);
  };
  for (const [zz, a0] of [[ZC + 2, 0.95], [0, 0.32], [-ZC + 40, 0.2]]) for (let k = 0; k < NL - 1; k++) {
    for (const [d, h] of [[26, 34], [0, 70], [-26, 108]]) { arc(arcs, X(k) + d, X(k + 1) - d, CU, h, zz, a0); arc(arcs, X(k) + d, X(k + 1) - d, 0, -h * 0.9, zz, a0 * 0.8); }
  }
  g.node({ name: 'sec_field', parent: sec, mesh: mesh('sec_field', arcs, M.glow), extras: NOSHADOW });

  // ---- a piece of the fingertip: skin with its ridges, curved as a fingertip 14 mm across is
  const fing = g.node({ name: 'sec_finger', parent: sec });
  const R_TIP = 7000, RIDGE = 450, DEEP = 34, TOP = 700;
  const yb = (x, zz) => (x * x + zz * zz) / (2 * R_TIP) + DEEP * (1 + Math.cos(TAU * (x * 0.94 + zz * 0.34) / RIDGE)) / 2;
  const skin = new Geo(), cutGeo = new Geo(), NX = 104, NZ = 40, OUT = [...SKIN, 1], EPI = 150;
  const xi = (i) => -XW + (2 * XW * i) / NX, zi = (j) => -ZC + (2 * ZC * j) / NZ;
  { const i0 = skin.count;
    for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) skin.vert([xi(i), yb(xi(i), zi(j)), zi(j)], [0, -1, 0], OUT);
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = i0 + j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1; skin.I.push(a, b, c, b, d, c); }
    const N = normalsOf(Float32Array.from(skin.P), skin.I); skin.N = Array.from(N); }
  // the cut faces: the outer layer of the skin pale, what lies under it darker, fading out where the finger goes on
  const C_OUT = [...linRgb(0.86, 0.68, 0.58), 1], C_EPI = [...linRgb(0.80, 0.56, 0.47), 1], C_IN = [...linRgb(0.62, 0.30, 0.26), 0.95], C_TOP = [...linRgb(0.45, 0.18, 0.16), 0];
  const wall = (pts, n) => { for (let k = 0; k < pts.length - 1; k++) { const a = pts[k], b = pts[k + 1];
    cutGeo.poly([[a[0], a[1], a[2]], [b[0], b[1], b[2]], [b[0], b[1] + EPI, b[2]], [a[0], a[1] + EPI, a[2]]], [C_OUT, C_OUT, C_EPI, C_EPI], n);
    cutGeo.poly([[a[0], a[1] + EPI, a[2]], [b[0], b[1] + EPI, b[2]], [b[0], b[1] + EPI + 14, b[2]], [a[0], a[1] + EPI + 14, a[2]]], [C_EPI, C_EPI, C_IN, C_IN], n);
    cutGeo.poly([[a[0], a[1] + EPI + 14, a[2]], [b[0], b[1] + EPI + 14, b[2]], [b[0], TOP, b[2]], [a[0], TOP, a[2]]], [C_IN, C_IN, C_TOP, C_TOP], n); } };
  wall(Array.from({ length: NX + 1 }, (_, i) => [xi(i), yb(xi(i), ZC), ZC]), [0, 0, 1]);
  wall(Array.from({ length: NX + 1 }, (_, i) => [xi(NX - i), yb(xi(NX - i), -ZC), -ZC]), [0, 0, -1]);
  wall(Array.from({ length: NZ + 1 }, (_, j) => [XW, yb(XW, zi(NZ - j)), zi(NZ - j)]), [1, 0, 0]);
  wall(Array.from({ length: NZ + 1 }, (_, j) => [-XW, yb(-XW, zi(j)), zi(j)]), [-1, 0, 0]);
  const Y_ON = CU + PL + 1, Y_OFF = Y_ON + 760;
  g.node({ name: 'sec_skin', parent: fing, t: [0, Y_OFF, 0], mesh: g.mesh('sec_skin', [{ geo: skin.out(), material: pbr('skin_piece', [1, 1, 1], 0, 0.56, BOTH) }, { geo: cutGeo.out(), material: M.skinCut }]), extras: NOSHADOW });
  // with the finger on: the field also ends on the skin, a second way from one comb to the other
  const tf = new Geo();
  for (let k = 0; k < NL; k++) for (const d of [-22, 0, 22]) {
    const x = X(k) + d, y1 = Y_ON + yb(x, ZC) - 2;
    stroke(tf, [[x, CU, 0], [x, y1, 0]], 7, (u) => [...v3.lerp(AZURE, PALE, 0.4), 0.95], ZC + 3);
  }
  g.node({ name: 'sec_touchfield', parent: fing, s: 0, mesh: mesh('sec_touchfield', tf, M.glow), extras: NOSHADOW });
  const END = 6.4, T0 = 0.9, T1 = 2.1, T2 = 4.5, T3 = 5.5;
  track('finger_down', 'sec_skin', 'translation', [[0, 0, Y_OFF, 0], ...glide(T0, T1, [0, Y_OFF, 0], [0, Y_ON, 0], 8), [T2, 0, Y_ON, 0], ...glide(T2, T3, [0, Y_ON, 0], [0, Y_OFF, 0], 8).slice(1), [END, 0, Y_OFF, 0]]);
  onOff('finger_down', 'sec_touchfield', [[T1 - 0.08, T2 + 0.08]], END);
  empty('label_sec_glass', sec, [XW - 160, -260, ZC]);
  empty('label_sec_line', sec, [X(3), CU, ZC]);
  empty('label_sec_line_b', sec, [X(4), CU, ZC]);
  empty('label_sec_plastic', sec, [-XW + 60, CU + PL, ZC]);
  empty('label_sec_field', sec, [(X(7) + X(8)) / 2, CU + 108, ZC]);
  empty('label_sec_skin', sec, [XW - 360, Y_ON + 330, ZC]);
  empty('label_sec_ridge', sec, [-RIDGE * 1.06, Y_ON + 60, ZC]);
}

// ================================================================ detect: how the touch was detected
// A diagram in the plane z = 0, metres; at its left a button on a piece of glass, ten times life size, and the hand.
{
  const det = g.node({ name: 'detect', t: [9, 1.3, 0] });
  const XA = -1.5, XB = 1.5, PER = 0.42, AMP = 0.13, W = 0.016;
  const Y_REF = 0.66, Y_BTN = 0.2, Y_ERR = -0.44, Y_OUT = -0.92, Y_REG = -1.42;
  const wave = (col) => {
    const geo = new Geo(), n = 220;
    stroke(geo, Array.from({ length: n + 1 }, (_, i) => { const x = XA + (XB - XA) * i / n; return [x, AMP * Math.sin(TAU * x / PER), 0]; }), W, (u) => [...col, Math.min(1, 9 * u, 9 * (1 - u))], 0);
    return geo;
  };
  const LAG0 = 0.035, LAG1 = 0.125;                       // the button's wave trails the reference: locked, then touched
  g.node({ name: 'det_ref', parent: det, t: [0, Y_REF, 0], mesh: mesh('wave_ref', wave(PHOSPHOR), M.glow), extras: NOSHADOW });
  g.node({ name: 'det_btn', parent: det, t: [LAG0, Y_BTN, 0], mesh: mesh('wave_btn', wave(COMB_A), M.glow), extras: NOSHADOW });
  // the phase between them, marked at one crest of each
  const XC = PER / 4 - PER;                               // a crest of the reference
  const mark = new Geo(); stroke(mark, [[0, -AMP - 0.06, 0], [0, AMP + 0.06, 0]], 0.008, [...linRgb(0.95, 1.0, 0.95), 0.9], 0.002);
  const markMesh = mesh('crest_mark', mark, M.glow);
  g.node({ name: 'det_mark_ref', parent: det, t: [XC, Y_REF, 0], mesh: markMesh, extras: NOSHADOW });
  g.node({ name: 'det_mark_btn', parent: det, t: [XC + LAG0, Y_BTN, 0], mesh: markMesh, extras: NOSHADOW });
  const band = new Geo(); rect(band, 0, Y_BTN - AMP - 0.06, 1, Y_REF + AMP + 0.06, -0.004, [...WARM, 0.34]);
  g.node({ name: 'det_phase', parent: det, t: [XC, 0, 0], s: [LAG0, 1, 1], mesh: mesh('phase_band', band, M.glow), extras: NOSHADOW });
  // the error voltage and the reference voltage it is compared with
  const level = (col, w = W) => { const geo = new Geo(); stroke(geo, [[XA, 0, 0], [XA + 0.3, 0, 0], [XB - 0.3, 0, 0], [XB, 0, 0]], w, (u) => [...col, u === 0 || u === 1 ? 0 : 1], 0); return geo; };
  const dashes = new Geo(); for (let x = XA + 0.05; x < XB - 0.1; x += 0.11) stroke(dashes, [[x, 0, 0], [x + 0.06, 0, 0]], 0.008, [...PHOSPHOR, 0.7], 0);
  const E0 = Y_ERR - 0.09, E1 = Y_ERR + 0.09;
  g.node({ name: 'det_threshold', parent: det, t: [0, Y_ERR, 0], mesh: mesh('threshold', dashes, M.glow), extras: NOSHADOW });
  g.node({ name: 'det_error', parent: det, t: [0, E0, 0], mesh: mesh('error_voltage', level(COMB_A), M.glow), extras: NOSHADOW });
  // the output: low, high while the button is touched
  const O0 = Y_OUT - 0.07, O1 = Y_OUT + 0.07;
  g.node({ name: 'det_out', parent: det, t: [0, O0, 0], mesh: mesh('output', level(PHOSPHOR), M.glow), extras: NOSHADOW });
  // the register: sixteen bits, one a button; the story's button is the sixth
  const cells = new Geo(), ones = new Geo(), zeros = new Geo(), CW = 0.16, CG = 0.03, DPB = 0.016, BIT = HERO.j * 4 + HERO.i;
  const cellX = (k) => (k - 7.5) * (CW + CG);
  const digit = (geo, ch, cx, col) => { for (const u of runs(ch)) rect(geo, cx + (u.x0 - 2.5) * DPB, 3.5 * DPB - (u.row + 0.9) * DPB, cx + (u.x1 - 2.5) * DPB, 3.5 * DPB - u.row * DPB, 0.002, col); };
  for (let k = 0; k < 16; k++) {
    const x = cellX(k), h = CW / 2, w = 0.006, c = [...linRgb(0.30, 0.50, 0.38), 1];
    rect(cells, x - h, h - w, x + h, h, 0, c); rect(cells, x - h, -h, x + h, -h + w, 0, c); rect(cells, x - h, -h + w, x - h + w, h - w, 0, c); rect(cells, x + h - w, -h + w, x + h, h - w, 0, c);
    if (k !== BIT) digit(cells, '0', x, [...linRgb(0.42, 0.66, 0.50), 1]);
  }
  digit(zeros, '0', cellX(BIT), [...linRgb(0.42, 0.66, 0.50), 1]);
  rect(ones, cellX(BIT) - CW / 2, -CW / 2, cellX(BIT) + CW / 2, CW / 2, 0.001, [...PHOSPHOR, 0.95]); digit(ones, '1', cellX(BIT), [0.01, 0.02, 0.04, 1]);
  g.node({ name: 'det_register', parent: det, t: [0, Y_REG, 0], mesh: mesh('register', cells, M.solidGlow), extras: NOSHADOW });
  g.node({ name: 'det_bit0', parent: det, t: [0, Y_REG, 0], mesh: mesh('bit_zero', zeros, M.solidGlow), extras: NOSHADOW });
  g.node({ name: 'det_bit1', parent: det, t: [0, Y_REG, 0], s: 0, mesh: mesh('bit_one', ones, M.glow), extras: NOSHADOW });
  // the button on its piece of glass, and the hand
  const tile = g.node({ name: 'det_tile', parent: det, t: [-2.42, -0.3, 0], r: quat.axis([1, 0, 0], rad(-58)), s: S10 });
  { const TW = 46, geo = new Geo(), z = Z_CU;
    g.node({ name: 'det_glass', parent: tile, mesh: mesh('tile_glass', new Geo().box([0, 0, -GT / 2], [TW, TW, GT]), M.glass, false), extras: NOSHADOW });
    rect(geo, -TW / 2 + 1, -TW / 2 + 1, TW / 2 - 1, TW / 2 - 1, z, [...EARTH, 0.2]);
    rect(geo, -BW / 2, -BH / 2, BW / 2, BH / 2, z + 0.01, [...GOLD, 0.5]);
    rect(geo, -BW / 2 - 0.44, -BH / 2, -BW / 2, BH / 2, z + 0.01, [...COMB_A, 0.9]); rect(geo, BW / 2, -BH / 2, BW / 2 + 0.44, BH / 2, z + 0.01, [...COMB_B, 0.9]);
    rect(geo, -BW / 2 - 0.44, -TW / 2 + 1, -BW / 2, -BH / 2, z + 0.01, [...COMB_A, 0.7]); rect(geo, BW / 2, BH / 2, BW / 2 + 0.44, TW / 2 - 1, z + 0.01, [...COMB_B, 0.7]);
    g.node({ name: 'det_copper', parent: tile, mesh: mesh('tile_copper', geo, M.tint), extras: NOSHADOW });
  }
  const H = hand('det_hand', tile, [1, -1, 0.1], { tilt: 36, yaw: -62, lifted: true });
  const END = 6.6, TD = 2.0, TU = 4.4;
  track('touch_detected', 'det_hand_lift', 'translation', [[0, ...H.up], [1.0, ...H.up], ...glide(1.0, TD, H.up, [0, 0, 0]).slice(1), [TU, 0, 0, 0], ...glide(TU, TU + 1.0, [0, 0, 0], H.up).slice(1), [END, ...H.up]]);
  const lagKeys = (f) => [[0, ...f(LAG0)], [TD - 0.05, ...f(LAG0)], [TD + 0.35, ...f(LAG1)], [TU + 0.05, ...f(LAG1)], [TU + 0.45, ...f(LAG0)], [END, ...f(LAG0)]];
  track('touch_detected', 'det_btn', 'translation', lagKeys((l) => [l, Y_BTN, 0]));
  track('touch_detected', 'det_mark_btn', 'translation', lagKeys((l) => [XC + l, Y_BTN, 0]));
  track('touch_detected', 'det_phase', 'scale', lagKeys((l) => [l, 1, 1]));
  track('touch_detected', 'det_error', 'translation', lagKeys((l) => [0, E0 + (E1 - E0) * (l - LAG0) / (LAG1 - LAG0), 0]));
  const T_ON = TD + 0.2, T_OFF = TU + 0.25;                // the error voltage crosses the threshold half-way
  track('touch_detected', 'det_out', 'translation', [[0, 0, O0, 0], [T_ON, 0, O1, 0], [T_OFF, 0, O0, 0], [END, 0, O0, 0]], true);
  onOff('touch_detected', 'det_bit1', [[T_ON, T_OFF]], END);
  track('touch_detected', 'det_bit0', 'scale', [[0, 1, 1, 1], [T_ON, 0, 0, 0], [T_OFF, 1, 1, 1], [END, 1, 1, 1]], true);
  empty('label_det_button', tile, [-BW / 2, BH / 2 + 4, 0]);
  empty('label_det_ref', det, [XB - 0.5, Y_REF + AMP, 0]);
  empty('label_det_btn', det, [XB - 0.5, Y_BTN + AMP, 0]);
  empty('label_det_phase', det, [XC + 0.06, (Y_REF + Y_BTN) / 2, 0]);
  empty('label_det_error', det, [XA + 0.5, E0, 0]);
  empty('label_det_threshold', det, [XB - 0.5, Y_ERR, 0]);
  empty('label_det_out', det, [XA + 0.5, O0, 0]);
  empty('label_det_bit', det, [cellX(BIT), Y_REG + CW / 2, 0]);
}

// ================================================================ xy: the proposal of March 1977
{
  const xy = g.node({ name: 'xy', t: [-4.5, 1.25, 0], r: UPRIGHT, s: S10 });
  const W = 124, Hh = 100, T = 2, P = 1.92, NXL = 62, NYL = 50, SW = 0.42;
  const XL = (k) => (k - (NXL - 1) / 2) * P, YL = (k) => (k - (NYL - 1) / 2) * P;
  const xa = XL(0) - 1.2, xb = XL(NXL - 1) + 1.2, ya = YL(0) - 1.2, yb = YL(NYL - 1) + 1.2;
  g.node({ name: 'xy_glass', parent: xy, mesh: mesh('xy_glass', new Geo().box([0, 0, -T / 2 - 0.02], [W, Hh, T]), M.glass, false), extras: NOSHADOW });
  g.node({ name: 'xy_display', parent: xy, mesh: mesh('xy_display', new Geo().box([0, 0, -T - 2.2], [W, Hh, 3]), M.screen), extras: NOSHADOW });
  const planes = new Geo(), CX = [...COMB_B, 0.5], CY = [...COMB_A, 0.5];
  for (let k = 0; k < NYL; k++) rect(planes, xa, YL(k) - SW / 2, xb, YL(k) + SW / 2, 0.0, CY);       // the y plane, underneath
  for (let k = 0; k < NXL; k++) rect(planes, XL(k) - SW / 2, ya, XL(k) + SW / 2, yb, 0.03, CX);      // the x plane, 11 µm above it
  g.node({ name: 'xy_lines', parent: xy, mesh: mesh('xy_lines', planes, M.tint), extras: NOSHADOW });
  // a detector at the end of every line, on the border
  const dets = new Geo();
  for (let k = 0; k < NXL; k++) dets.box([XL(k), yb + 1.6, 0.4], [1.1, 2.2, 0.8]);
  for (let k = 0; k < NYL; k++) dets.box([xb + 1.6, YL(k), 0.4], [2.2, 1.1, 0.8]);
  g.node({ name: 'xy_detectors', parent: xy, mesh: mesh('xy_detectors', dets, M.detector, false), extras: NOSHADOW });
  // two touches: the lines each one activates, their detectors, and the point worked out from them
  const TOUCH = [[-21.5, 11.2], [24.6, -14.1]], SIG = 2.3;
  TOUCH.forEach(([tx, ty], n) => {
    const lit = new Geo(), z = 0.06;
    for (let k = 0; k < NXL; k++) { const w = Math.exp(-((XL(k) - tx) ** 2) / (2 * SIG * SIG)); if (w < 0.12) continue; rect(lit, XL(k) - SW * 0.8, ya, XL(k) + SW * 0.8, yb, z, [...PALE, 0.25 + 0.75 * w]); lit.box([XL(k), yb + 1.6, 0.86], [1.1, 2.2, 0.1], [...CYAN, 1]); }
    for (let k = 0; k < NYL; k++) { const w = Math.exp(-((YL(k) - ty) ** 2) / (2 * SIG * SIG)); if (w < 0.12) continue; rect(lit, xa, YL(k) - SW * 0.8, xb, YL(k) + SW * 0.8, z, [...PALE, 0.25 + 0.75 * w]); lit.box([xb + 1.6, YL(k), 0.86], [2.2, 1.1, 0.1], [...CYAN, 1]); }
    // the point: a cross and a ring, and marks on the border
    const pt = new Geo(), zz = 0.1, c = [...WARM, 1];
    rect(pt, tx - 0.22, ya, tx + 0.22, yb + 3.4, zz, c); rect(pt, xa, ty - 0.22, xb + 3.4, ty + 0.22, zz, c);
    pt.poly([[tx, yb + 3.2, zz], [tx + 1.5, yb + 6, zz], [tx - 1.5, yb + 6, zz]], c, [0, 0, 1]); pt.poly([[xb + 3.2, ty, zz], [xb + 6, ty - 1.5, zz], [xb + 6, ty + 1.5, zz]], c, [0, 0, 1]);
    g.node({ name: `xy_lit_${n}`, parent: xy, s: n === 0 ? 1 : 0, mesh: mesh(`xy_lit_${n}`, lit, M.glow), extras: NOSHADOW });
    g.node({ name: `xy_point_${n}`, parent: xy, s: n === 0 ? 1 : 0, mesh: mesh(`xy_point_${n}`, pt, M.solidGlow), extras: NOSHADOW });
  });
  const H = hand('xy_hand', xy, [TOUCH[0][0], TOUCH[0][1], 0.1], { tilt: 40, yaw: 24 });
  const END = 9, A = [TOUCH[0][0], TOUCH[0][1], 0.1], B = [TOUCH[1][0], TOUCH[1][1], 0.1];
  track('xy_touches', 'xy_hand', 'translation', [[0, ...A], [2.6, ...A], ...glide(2.6, 4.0, A, B).slice(1), [6.9, ...B], ...glide(6.9, 8.3, B, A).slice(1), [END, ...A]]);
  const hop = (t) => [[t, 0, 0, 0], ...glide(t, t + 0.45, [0, 0, 0], H.up, 4).slice(1), [t + 1.25, ...H.up], ...glide(t + 1.25, t + 1.7, H.up, [0, 0, 0], 4).slice(1)];
  track('xy_touches', 'xy_hand_lift', 'translation', [[0, 0, 0, 0], ...hop(2.45), ...hop(6.75), [END, 0, 0, 0]]);
  onOff('xy_touches', 'xy_lit_0', [[0, 2.5], [8.4, END]], END); onOff('xy_touches', 'xy_point_0', [[0.35, 2.5], [8.7, END]], END);
  onOff('xy_touches', 'xy_lit_1', [[4.1, 6.8]], END); onOff('xy_touches', 'xy_point_1', [[4.45, 6.8]], END);
  empty('label_xy_x', xy, [XL(8), yb - 6, 0]);
  empty('label_xy_y', xy, [xa + 6, YL(6), 0]);
  empty('label_xy_det', xy, [XL(40), yb + 3, 0.8]);
  empty('label_xy_point', xy, [xb + 6, TOUCH[0][1], 0]);
  empty('label_xy_glass', xy, [-W / 2 + 4, -Hh / 2 + 3, 0]);
  empty('label_xy_active', xy, [TOUCH[0][0], yb, 0]);
}

// ================================================================ modern: a projected-capacitive panel
{
  const mod = g.node({ name: 'modern', t: [2.4, 1.25, 0], r: UPRIGHT, s: S10 });
  const NC = 10, NR = 15, P = 5, CWD = 1, ZR = -1.6, ZCOL = -1.0, PW = 62, PH = 80;
  const XC = (c) => (c - (NC - 1) / 2) * P, YR = (r) => ((NR - 1) / 2 - r) * P;
  const xa = -NC * P / 2, xb = NC * P / 2, ya = -NR * P / 2, yb = NR * P / 2;
  // the layers (their thicknesses are this model's): the display, the rows under a sheet of glass, the columns on it,
  // a cover glass
  g.node({ name: 'm_display', parent: mod, mesh: mesh('display_off', new Geo().box([0, 0, ZR - 1.3], [PW - 2, PH - 2, 2.2]), M.screen), extras: NOSHADOW });
  g.node({ name: 'm_cover', parent: mod, mesh: mesh('cover_glass', new Geo().box([0, 0, ZCOL / 2 + 0.02], [PW, PH, -ZCOL - 0.04]), M.glass, false), extras: NOSHADOW });
  g.node({ name: 'm_sensor', parent: mod, mesh: mesh('sensor_glass', new Geo().box([0, 0, (ZR + ZCOL) / 2], [PW, PH, ZCOL - ZR - 0.04]), M.glass, false), extras: NOSHADOW });
  const edge = new Geo(), e = 0.3;
  for (const s of [-1, 1]) edge.box([0, s * (PH / 2 - e / 2), ZR / 2], [PW, e, -ZR]).box([s * (PW / 2 - e / 2), 0, ZR / 2], [e, PH - 2 * e, -ZR]);
  g.node({ name: 'm_edge', parent: mod, mesh: mesh('panel_edge', edge, M.glassEdge), extras: NOSHADOW });
  const ito = new Geo(), ROWC = [...linRgb(0.50, 0.62, 0.74), 0.15], COLC = [...linRgb(0.86, 0.86, 0.78), 0.40], FLOATC = [...linRgb(0.86, 0.86, 0.78), 0.07];
  for (let r = 0; r < NR; r++) rect(ito, xa, YR(r) - P / 2 + 0.1, xb, YR(r) + P / 2 - 0.1, ZR, ROWC);
  for (let c = 0; c < NC; c++) {
    rect(ito, XC(c) - CWD / 2, ya, XC(c) + CWD / 2, yb, ZCOL, COLC);
    rect(ito, XC(c) + CWD / 2 + 0.15, ya, XC(c) + P - CWD / 2 - 0.15, yb, ZCOL, FLOATC);
  }
  rect(ito, xa, ya, XC(0) - CWD / 2 - 0.15, yb, ZCOL, FLOATC);
  g.node({ name: 'm_ito', parent: mod, mesh: mesh('rows_and_columns', ito, M.ito), extras: NOSHADOW });
  // The traces (this model's routing): from the rows' ends down the border, from the columns' ends, all to a tail of
  // flexible circuit below the glass, where the controller sits (the spec's solid part `controller`).
  const tr = new Geo(), TC = [...GOLD, 0.8], TW = 0.07, YT = -PH / 2 - 9;
  for (let r = 0; r < NR; r++) {
    const x = xb + 0.9 + 0.24 * r, yEnd = ya - 0.7 - 0.2 * r, xEnd = 5.5 - 0.24 * r;
    rect(tr, xb, YR(r) - TW, x + TW, YR(r) + TW, ZR, TC); rect(tr, x - TW, yEnd - TW, x + TW, YR(r) - TW, ZR, TC);
    rect(tr, xEnd - TW, yEnd - TW, x - TW, yEnd + TW, ZR, TC); rect(tr, xEnd - TW, YT + 3.4, xEnd + TW, yEnd - TW, ZR, TC);
  }
  for (let c = 0; c < NC; c++) {
    const xEnd = -5.5 + 0.34 * c, yJ = ya - 0.7 - 0.2 * (NC - 1 - c);
    rect(tr, XC(c) - TW, yJ - TW, XC(c) + TW, ya, ZCOL, TC);
    rect(tr, Math.min(XC(c), xEnd) - TW, yJ - TW, Math.max(XC(c), xEnd) + TW, yJ + TW, ZCOL, TC); rect(tr, xEnd - TW, YT + 3.4, xEnd + TW, yJ - TW, ZCOL, TC);
  }
  g.node({ name: 'm_traces', parent: mod, mesh: mesh('panel_traces', tr, M.tint), extras: NOSHADOW });
  g.node({ name: 'm_tail', parent: mod, mesh: mesh('flex_tail', new Geo().box([0, (YT - 5 - PH / 2 + 1) / 2, ZR - 0.06], [17, -PH / 2 + 1 - (YT - 5), 0.1]), pbr('flex_circuit', linRgb(0.42, 0.25, 0.08), 0, 0.5), false), extras: NOSHADOW });
  empty('label_m_controller', mod, [3.5, YT + 3.5, 0]);

  // ---- the field at a crossing: from the row, out through the cover glass, back onto the column. Two arcs a side
  // at two places along the row; the outer ones leave the glass, and those are what a finger takes.
  const arcGeo = (outer) => {
    const geo = new Geo();
    for (const dy of [-1.25, 1.25]) for (const s of [-1, 1]) {
      const [x0, x1, h] = outer ? [s * 2.05, s * 0.34, 2.55] : [s * 1.15, s * 0.16, 1.2];
      const pts = Array.from({ length: 11 }, (_, i) => { const u = i / 10; return [x0 + (x1 - x0) * (1 - Math.cos(Math.PI * u)) / 2, dy, (ZCOL - ZR) * u + h * Math.sin(Math.PI * u) ** 0.9]; });
      ribbon(geo, pts, [0, 1, 0], 0.22, (u) => [...v3.lerp(AZURE, PALE, 0.25 + 0.6 * Math.sin(Math.PI * u)), outer ? 0.9 : 0.6]);
    }
    return geo;
  };
  const innerMesh = mesh('field_inner', arcGeo(false), M.glow), outerMesh = mesh('field_outer', arcGeo(true), M.glow);
  // the finger's two places, and what it does to each crossing
  const T1 = [-6.4, 6.1], T2 = [8.2, -9.3], SIG = 4.8;
  const wOf = (c, r, [tx, ty]) => Math.exp(-((XC(c) - tx) ** 2 + (YR(r) - ty) ** 2) / (2 * SIG * SIG));
  const END_S = 9;                                        // the slide: T1, to T2, and back
  const posAt = (t) => { const k = t < 1 ? 0 : t < 4 ? ease((t - 1) / 3) : t < 5 ? 1 : t < 8 ? 1 - ease((t - 5) / 3) : 0; return [T1[0] + (T2[0] - T1[0]) * k, T1[1] + (T2[1] - T1[1]) * k]; };
  const TS = Array.from({ length: Math.round(END_S / 0.25) + 1 }, (_, i) => i * 0.25);
  const nearSet = [];
  for (let c = 0; c < NC; c++) for (let r = 0; r < NR; r++) if (TS.some((t) => wOf(c, r, posAt(t)) > 0.05)) nearSet.push([c, r]);
  const isNear = (c, r) => nearSet.some(([a, b]) => a === c && b === r);
  const field = g.node({ name: 'field', parent: mod });
  { const all = [], far = [];
    for (let c = 0; c < NC; c++) for (let r = 0; r < NR; r++) { all.push(XC(c), YR(r), ZR); if (!isNear(c, r)) far.push(XC(c), YR(r), ZR); }
    g.node({ name: 'field_inner', parent: field, mesh: innerMesh, extras: NOSHADOW, instances: { translation: Float32Array.from(all) } });
    g.node({ name: 'field_outer', parent: field, mesh: outerMesh, extras: NOSHADOW, instances: { translation: Float32Array.from(far) } });
    for (const [c, r] of nearSet) g.node({ name: `fo_${c}_${r}`, parent: field, t: [XC(c), YR(r), ZR], mesh: outerMesh, extras: NOSHADOW });
  }
  // ---- the scan: one row driven at a time, each column read
  { const scan = g.node({ name: 'scan', parent: mod });
    const head = new Geo();
    rect(head, xa, -P / 2 + 0.09, xb, P / 2 - 0.09, ZR + 0.02, [...AZURE, 0.62]);
    rect(head, xb, -0.3, xb + 3.2, 0.3, ZR + 0.02, [...CYAN, 1]);
    g.node({ name: 'scan_head', parent: scan, t: [0, YR(0), 0], mesh: mesh('driven_row', head, M.glow), extras: NOSHADOW });
    const inst = []; for (let c = 0; c < NC; c++) inst.push(XC(c), 0, ZR);
    g.node({ name: 'scan_inner', parent: 'scan_head', mesh: innerMesh, extras: NOSHADOW, instances: { translation: Float32Array.from(inst) } });
    g.node({ name: 'scan_outer', parent: 'scan_head', mesh: outerMesh, extras: NOSHADOW, instances: { translation: Float32Array.from(inst) } });
    // the columns being read: a mark at the lower end of each
    const read = new Geo(); for (let c = 0; c < NC; c++) rect(read, XC(c) - 0.45, ya - 3.2, XC(c) + 0.45, ya - 0.2, ZCOL + 0.02, [...PALE, 1]);
    g.node({ name: 'scan_read', parent: scan, mesh: mesh('columns_read', read, M.glow), extras: NOSHADOW });
    const DT = 0.34, END = NR * DT;
    track('scan_rows', 'scan_head', 'translation', [...Array.from({ length: NR }, (_, r) => [r * DT, 0, YR(r), 0]), [END, 0, YR(NR - 1), 0]], true);
    const blink = []; for (let r = 0; r < NR; r++) blink.push([r * DT + 0.08, r * DT + DT - 0.04]);
    onOff('scan_rows', 'scan_read', blink, END);
    empty('label_scan_row', 'scan_head', [xa + 4, 0, ZR]);
    empty('label_scan_field', 'scan_head', [XC(6), 0, 1.0]);
    empty('label_scan_read', mod, [XC(2), ya - 3.2, ZCOL]);
  }
  // ---- the finger, and the crossings that lose field to it
  const H = hand('m_hand', mod, [T1[0], T1[1], 0.06], { tilt: 40, yaw: 26 });
  const kOf = (w) => 1 - 0.86 * w;                        // what is left of a crossing's outer arcs under a finger
  { const END = 6.4, TD = 1.9, TU = 4.4;
    track('finger_takes_field', 'm_hand_lift', 'translation', [[0, ...H.up], [0.9, ...H.up], ...glide(0.9, TD, H.up, [0, 0, 0]).slice(1), [TU, 0, 0, 0], ...glide(TU, TU + 1.0, [0, 0, 0], H.up).slice(1), [END, ...H.up]]);
    for (const [c, r] of nearSet) {
      const w = wOf(c, r, T1); if (w < 0.03) continue;
      const k = kOf(w);
      track('finger_takes_field', `fo_${c}_${r}`, 'scale', [[0, 1, 1, 1], [TD - 0.45, 1, 1, 1], [TD, 1, 1, k], [TU, 1, 1, k], [TU + 0.5, 1, 1, 1], [END, 1, 1, 1]]);
    }
  }
  // ---- the signal at each crossing, and the point worked out from them; the finger slides and the point follows
  { const heat = g.node({ name: 'heat', parent: mod });
    const sq = new Geo(); rect(sq, -2.2, -2.2, 2.2, 2.2, 0, [...CYAN, 0.8]);
    const sqMesh = mesh('signal', sq, M.glow);
    for (const [c, r] of nearSet) {
      const name = `sig_${c}_${r}`;
      g.node({ name, parent: heat, t: [XC(c), YR(r), 0.03], s: 0, mesh: sqMesh, extras: NOSHADOW });
      const size = (w) => { const v = w < 0.04 ? 0 : Math.round(Math.sqrt(w) * 1000) / 1000; return [v, v, 1]; };
      track('finger_slides', name, 'scale', TS.map((t) => [t, ...size(wOf(c, r, posAt(t)))]));
      track('finger_slides', `fo_${c}_${r}`, 'scale', TS.map((t) => [t, 1, 1, Math.round(kOf(wOf(c, r, posAt(t))) * 1000) / 1000]));
    }
    const lx = new Geo(), ly = new Geo(), col = [...WARM, 1], z = 0.05;
    rect(lx, -0.2, ya - 2.4, 0.2, yb, z, col); lx.poly([[0, ya - 2.2, z], [-1.5, ya - 5, z], [1.5, ya - 5, z]], col, [0, 0, 1]);
    rect(ly, xa - 2.4, -0.2, xb, 0.2, z, col); ly.poly([[xa - 2.2, 0, z], [xa - 5, 1.5, z], [xa - 5, -1.5, z]], col, [0, 0, 1]);
    g.node({ name: 'point_x', parent: heat, t: [T1[0], 0, 0], mesh: mesh('point_x', lx, M.solidGlow), extras: NOSHADOW });
    g.node({ name: 'point_y', parent: heat, t: [0, T1[1], 0], mesh: mesh('point_y', ly, M.solidGlow), extras: NOSHADOW });
    track('finger_slides', 'm_hand', 'translation', TS.map((t) => [t, ...posAt(t), 0.06]));
    track('finger_slides', 'point_x', 'translation', TS.map((t) => [t, posAt(t)[0], 0, 0]));
    track('finger_slides', 'point_y', 'translation', TS.map((t) => [t, 0, posAt(t)[1], 0]));
    empty('label_point', 'point_x', [0, ya - 5, 0]);
    empty('label_signal', heat, [T1[0] - 7, T1[1] + 6.5, 0]);
  }
  // ---- two fingers: two blobs of signal, two points; and the two places that rows and columns alone could not rule out
  { const two = g.node({ name: 'two', parent: mod });
    const A = [-12.4, 20.8], B = [10.6, 4.2];
    hand('two_hand_a', two, [A[0], A[1], 0.06], { tilt: 46, yaw: -92, mirror: true });    // a left hand, from the left
    hand('two_hand_b', two, [B[0], B[1], 0.06], { tilt: 46, yaw: 92 });                    // a right hand, from the right
    const blobs = new Geo(), marks = new Geo(), ghosts = new Geo(), z = 0.03;
    for (let c = 0; c < NC; c++) for (let r = 0; r < NR; r++) {
      const w = Math.max(wOf(c, r, A), wOf(c, r, B)); if (w < 0.04) continue;
      const h = 2.2 * Math.sqrt(w); rect(blobs, XC(c) - h, YR(r) - h, XC(c) + h, YR(r) + h, z, [...CYAN, 0.8]);
    }
    const ring = (geo, [x, y], r0, r1, col, zz) => { const n = 40, i0 = geo.count; for (let s = 0; s <= n; s++) { const a = (s / n) * TAU; geo.vert([x + r0 * Math.cos(a), y + r0 * Math.sin(a), zz], [0, 0, 1], col); geo.vert([x + r1 * Math.cos(a), y + r1 * Math.sin(a), zz], [0, 0, 1], col); } for (let s = 0; s < n; s++) { const a = i0 + s * 2; geo.I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } };
    for (const p of [A, B]) {
      rect(marks, p[0] - 0.2, ya - 2.4, p[0] + 0.2, yb, 0.05, [...WARM, 1]); rect(marks, xa - 2.4, p[1] - 0.2, xb, p[1] + 0.2, 0.05, [...WARM, 1]);
      marks.poly([[p[0], ya - 2.2, 0.05], [p[0] - 1.5, ya - 5, 0.05], [p[0] + 1.5, ya - 5, 0.05]], [...WARM, 1], [0, 0, 1]); marks.poly([[xa - 2.2, p[1], 0.05], [xa - 5, p[1] + 1.5, 0.05], [xa - 5, p[1] - 1.5, 0.05]], [...WARM, 1], [0, 0, 1]);
    }
    for (const p of [[A[0], B[1]], [B[0], A[1]]]) ring(ghosts, p, 2.6, 3.2, [...WARM, 1], 0.06);
    g.node({ name: 'two_signal', parent: two, mesh: mesh('two_signal', blobs, M.glow), extras: NOSHADOW });
    g.node({ name: 'two_points', parent: two, mesh: mesh('two_points', marks, M.solidGlow), extras: NOSHADOW });
    g.node({ name: 'two_ghosts', parent: two, mesh: mesh('two_ghosts', ghosts, M.solidGlow), extras: NOSHADOW });
    empty('label_two_a', two, [A[0] - 6, A[1] + 6, 0]);
    empty('label_two_b', two, [B[0] - 6.5, B[1] + 5.5, 0]);
    empty('label_ghost_a', two, [A[0] - 3.2, B[1], 0]);
    empty('label_ghost_b', two, [B[0], A[1] + 3.2, 0]);
  }
  empty('label_m_row', mod, [xa + 3, YR(11), ZR]);
  empty('label_m_column', mod, [XC(7), yb - 4, ZCOL]);
  empty('label_m_cover', mod, [-PW / 2 + 2, PH / 2 - 2, 0]);
  empty('label_m_float', mod, [XC(3) + P / 2, YR(4), ZCOL]);
  empty('label_m_field', mod, [XC(8), YR(3), 1.0]);
  empty('label_m_finger', 'm_hand_lift', [4, -16, 14]);
  empty('label_m_weak', mod, [T1[0] - 6, T1[1] + 5.5, 0.5]);
  empty('label_m_panel', mod, [0, PH / 2 + 3, 0]);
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
    hand: { vertices: HAND.head.vertices, triangles: HAND.head.triangles, source: HAND.head.source },
    extensionsUsed: json.extensionsUsed, extensionsRequired: json.extensionsRequired || [],
    steps: steps.length, toggled: toggle.length,
  };
};
return { clips, anchors, stats: statsOf };
}
