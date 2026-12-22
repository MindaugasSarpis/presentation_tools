// The escape of pet-scanner's scene spec (scene.yaml, part `ring`, form gltf-builder): World of Particles' pet-ring
// on the body scene's cradle, with its story's pieces and the two bakes, written into the Scienced model after the
// draft is merged (lib/engine/targets/scienced.mjs, scienced.layout: bare). This is pet-scanner 1.0.0's build.mjs,
// lines 69-551, moved as it was, so the model keeps its bytes: its nodes, meshes, materials, textures and clips are
// made in the same order. What build.mjs did around it is the spec's now: the body draft (its parts and motions,
// body/make_draft.py's numbers, and its steps, whose framed cameras six steps take), the ring's cameras, the show and
// play lists, the toggle list and the text.
//
// What it cannot say declaratively yet, and why it is code: hand-built glTF (6720 crystals as 47 instances of one
// 140-crystal mesh with per-vertex shade, the hero module's chamfered clear crystals with per-face colour, boards with
// several materials, the gantry as a lathe), glow beads and halos with vertex alpha, ribbons that share one accessor,
// two baked WebP textures (JS splats of 6000 lines and 4 million pairs, then lib/bake.py's numpy FFT and Pillow's
// WebP, tool-pinned below), the lecture's seeded events (lib/pet-ring.mjs), and clips keyed by hand (on/off scales in
// STEP, eased slides held to 3600 s). None of these is a solid part, a draft motion or a grain form.
//
// From build.mjs's header: one world, two models. The ring is the lecture scene pet-ring.js (lib/pet-ring.mjs keeps
// its numbers and its events): 6720 crystals in 48 modules of 4 blocks of 7 x 5, the photosensor boards and the gantry
// shell, built here as glTF (PBR and unlit materials, clips) and set on the body scene's cradle, round its axis. A
// module's 140 crystals are one mesh; 47 instances of it (EXT_mesh_gpu_instancing, used, never required) and the
// story's own module make the ring.
//
// Light. Scienced's stage lights with a bright room and one sun, and has no bloom and no additive blending. So
// everything that glows is unlit and alpha-blended, and the lines of response and the image are drawn on a dark
// screen that stands in the ring, as the lecture draws them on black. That reads the same on the cream page and the
// dark one. Nothing in the ring casts a shadow (`castShadow: false`): the stage's shadow map is too coarse for
// crystals 7 mm across.
//
// Scale. The body scene is 1.2195 times life size (its crystals' faces are 0.50 m from the axis; the lecture's, and a
// real scanner's, 0.41 m). The ring is built in the lecture's metres under one node `pet` that carries that scale, so
// every proportion inside it is the lecture's. A 5.8 mm crystal is 7 mm of scene; the closest camera stands 6 cm from
// its subject, above the viewer's 1 cm near plane. `pet` is also turned half round: the ring is looked at from the
// patient's head end, and the lecture's x then runs to the right as it does on its slide.
//
// What is a symbol, not to scale: the photons (short blue pulses), the glow of a hit crystal, the thickness of a line
// of response, the light inside a crystal and the pulse on the board.
//
//   build(g, ctx) → { clips, anchors, stats }
//     g     the model (lib/scienced/gltf.mjs), the draft already merged
//     ctx   { params: { tex, q, fbp } (the bakes' sizes and WebP quality, scene.yaml), work (a folder for the bakes), log }
//     clips { name: channels }, in the order made; the target adds them, then the cameras
//     stats (out) → stats.json: what the model spends and draws (out: toGlb's result, the steps and the toggle list)
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { homedir } from 'node:os';
import { Geo, v3, quat, linRgb, lin, TAU } from '../lib/scienced/shapes.mjs';
import * as R from './lib/pet-ring.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ENV_BIN = join(homedir(), 'micromamba/envs/outreach_talks/bin');
const env = { ...process.env, PATH: `${ENV_BIN}:${process.env.PATH}` };
// lib/bake.py's output (numpy's FFT, Pillow's WebP) depends on these versions: the pins hold only with them
// (visual.json bake.tools); SLIDEV_VISUALS_ANY_TOOLS=1 builds anyway, and the bytes will then differ from the pins
export const PINNED = 'numpy 2.5.0, Pillow 12.2.0, libwebp 1.6.0';

// lib/body.mesh, lib/body-cut.mesh (bake/body.py): 'MESH', uint32 header length, JSON header, float32 positions, uint16
// indices, a byte of occlusion a vertex
function readMesh(file) {
  const b = readFileSync(file);
  if (b.subarray(0, 4).toString() !== 'MESH') throw new Error(`${file}: not a mesh`);
  const hl = b.readUInt32LE(4), head = JSON.parse(b.subarray(8, 8 + hl).toString());
  const P = new Float32Array(head.vertices * 3), I = new Uint16Array(head.triangles * 3);
  let o = 8 + hl;
  for (let i = 0; i < P.length; i++, o += 4) P[i] = Math.round(b.readFloatLE(o) * 8192) / 8192;   // on a binary grid (1/8192 m): such floats pack well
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
const BAKE = ctx.work;
const anchors = [];
// ---------------------------------------------------------------- the world
const CY = 1.30, S = 0.50 / R.R_IN;
const PET = g.node({ name: 'pet', t: [0, CY, 0], r: [0, 1, 0, 0], s: S });
const NOSHADOW = { castShadow: false };

// ---------------------------------------------------------------- materials
const pbr = (name, rgb, metallic, roughness, more = {}) => g.material({ name, pbrMetallicRoughness: { baseColorFactor: [...rgb, 1], metallicFactor: metallic, roughnessFactor: roughness }, ...more });
const unlit = (name, rgba, more = {}) => g.material({
  name, pbrMetallicRoughness: { baseColorFactor: rgba.length === 4 ? rgba : [...rgba, 1], metallicFactor: 0, roughnessFactor: 1 },
  extensions: { KHR_materials_unlit: {} }, ...more,
});
const BLEND = { alphaMode: 'BLEND' };
const COBALT = lin('#1746A2'), AZURE = linRgb(0.26, 0.58, 0.95), PALE = linRgb(0.88, 0.96, 1.0), CYAN = linRgb(0.58, 0.86, 1.0), WARM = lin('#F2A81D');
const M = {
  // LYSO-like glass as the lecture's shader has it: nearly black inside, with a strong reflection (index 1.8)
  crystal: pbr('crystal', [0.085, 0.13, 0.19], 0, 0.1, { extensions: { KHR_materials_ior: { ior: 1.8 } }, emissiveFactor: [0.004, 0.008, 0.014] }),
  // the same crystals from close by: clear, so the photodetectors show through; the cut edges catch the light
  glass: unlit('crystal_clear', [1, 1, 1, 1], BLEND),
  shell: pbr('gantry_shell', [0.19, 0.215, 0.26], 1, 0.4),
  carrier: pbr('carrier', [0.42, 0.45, 0.50], 1, 0.42),
  pcb: pbr('board', [0.008, 0.045, 0.06], 0, 0.45),
  silicon: pbr('silicon', [0.03, 0.035, 0.085], 0.55, 0.22),
  pack: pbr('sensor_package', [0.42, 0.41, 0.38], 0, 0.6),
  chip: pbr('chip', [0.012, 0.013, 0.016], 0, 0.3),
  brass: pbr('contact', [0.56, 0.36, 0.11], 1, 0.35),
  screen: unlit('screen', linRgb(0.027, 0.035, 0.052)),
  // light: unlit, so it reads the same on the cream page and the dark one
  glow: unlit('glow', [1, 1, 1, 1], BLEND),
  lit: unlit('scintillation', [...linRgb(0.72, 0.92, 1.0), 1]),
  litSoft: unlit('scintillation_inside', [...linRgb(0.62, 0.88, 1.0), 0.6], BLEND),
  line: unlit('line_of_response', [...linRgb(0.62, 0.86, 1.0), 0.92], BLEND),
  lineHalo: unlit('line_halo', [...linRgb(0.30, 0.62, 0.97), 0.16], BLEND),
  origin: unlit('likely_origin', [...PALE, 1]),
};

// ---------------------------------------------------------------- the patient
// A person's shape, not a figure of capsules: Blender Studio's Human Base Meshes (CC0), laid on its back by
// bake/body.py. Life size in the mesh; the body scene is S times life size, as the ring is. Three of it, under the
// draft's groups, which the steps toggle: whole and solid (body_solid), whole and clear with the tumour inside
// (body_glass), and in the scanner what lies beyond the ring's plane toward the feet, the cut closed (couch_in).
// One even tone, shaded by the mesh's occlusion: the model shows a body's shape, and no skin or clothes.
{ const BODY = readMesh(join(HERE, 'lib/body.mesh')), CUT = readMesh(join(HERE, 'lib/body-cut.mesh'));
  const TONE = linRgb(0.80, 0.77, 0.73), DEEP = linRgb(0.36, 0.33, 0.33), SECTION = linRgb(0.62, 0.50, 0.47);
  const toneOf = (m) => { const c = new Uint8Array(m.head.vertices * 4);
    for (let v = 0; v < m.head.vertices; v++) { const k = Math.min(1, m.AO[v] / 255 / 0.66) ** 1.3, rgb = v3.mul(v3.lerp(DEEP, TONE, k), 0.45 + 0.55 * k);
      c.set([Math.round(rgb[0] * 255), Math.round(rgb[1] * 255), Math.round(rgb[2] * 255), 255], v * 4); }
    return c; };
  const mSolid = pbr('patient', [1, 1, 1], 0, 0.72), mClear = g.material({ name: 'patient_clear', pbrMetallicRoughness: { baseColorFactor: [...linRgb(0.50, 0.74, 1.0), 0.3], metallicFactor: 0, roughnessFactor: 0.25 }, alphaMode: 'BLEND' });
  const mSection = pbr('patient_section', SECTION, 0, 0.9);
  const N = normalsOf(BODY.P, BODY.I);
  const at = { t: [0, -0.1402 - S * BODY.head.bbox[0][1], 0], s: S };       // its back on the pallet's top
  const whole = g.mesh('patient', [{ geo: { position: BODY.P, normal: N, color: toneOf(BODY), index: BODY.I }, material: mSolid }]);
  g.node({ name: 'patient_solid', parent: 'body_solid', ...at, mesh: whole });
  // the clear one is the same primitive (its accessors shared) with the clear material: the tone shows through the tint
  g.json.meshes.push({ name: 'patient_clear', primitives: [{ ...g.json.meshes[whole].primitives[0], material: mClear }] });
  g.node({ name: 'patient_glass', parent: 'body_glass', ...at, mesh: g.json.meshes.length - 1, extras: NOSHADOW });
  // the cut body: the skin, and the cut's flat face with vertices of its own (cap.vertex0, cap.index0)
  const { vertex0, index0 } = CUT.head.cap, colC = toneOf(CUT);
  const skinP = CUT.P.subarray(0, vertex0 * 3), skinI = CUT.I.subarray(0, index0);
  const capP = CUT.P.subarray(vertex0 * 3), capI = Uint16Array.from(CUT.I.subarray(index0), (i) => i - vertex0);
  const capN = new Float32Array(capP.length); for (let i = 2; i < capN.length; i += 3) capN[i] = -1;
  g.node({ name: 'patient_scan', parent: 'couch_in', ...at, mesh: g.mesh('patient_cut', [
    { geo: { position: skinP, normal: normalsOf(skinP, skinI), color: colC.subarray(0, vertex0 * 4), index: skinI }, material: mSolid },
    { geo: { position: capP, normal: capN, index: capI }, material: mSection },
  ]) });

  // ---- the mouse of the 1977 image (the draft's group `mouse`, on the bench): a body lofted through its sections,
  // ears, eyes, feet and a tail, in the patient's tone. Head toward +z; the bench's top is FLOOR below the group.
  const SEG = 20, MP = [], MI = [], dark = [], FLOOR = -0.1425;
  const ringOf = (c, ax, ay, rx, ry) => Array.from({ length: SEG }, (_, k) => { const a = (k / SEG) * TAU; const p = v3.add(c, v3.add(v3.mul(ax, rx * Math.cos(a)), v3.mul(ay, ry * Math.sin(a)))); return [p[0], Math.max(p[1], FLOOR + 0.002), p[2]]; });
  // rings in the order they follow one another (ax x ay points that way), closed by a point at either end
  const loft = (rings, tipA, tipB, isDark = false) => {
    const i0 = MP.length / 3;
    for (const r of rings) for (const q of r) { MP.push(...q); dark.push(isDark); }
    for (let r = 0; r < rings.length - 1; r++) for (let k = 0; k < SEG; k++) { const a = i0 + r * SEG + k, b = i0 + r * SEG + ((k + 1) % SEG); MI.push(a, b, a + SEG, b, b + SEG, a + SEG); }
    const ia = MP.length / 3; MP.push(...tipA); dark.push(isDark); const ib = ia + 1; MP.push(...tipB); dark.push(isDark);
    const last = i0 + (rings.length - 1) * SEG;
    for (let k = 0; k < SEG; k++) { MI.push(ia, i0 + ((k + 1) % SEG), i0 + k); MI.push(ib, last + k, last + ((k + 1) % SEG)); }
  };
  const ellipsoid = (c, n, r, rx, ry, isDark = false) => {
    const ax = v3.norm(v3.cross(Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], n)), ay = v3.cross(n, ax), rings = [];
    for (let j = 1; j < 8; j++) { const th = (j / 8) * Math.PI; rings.push(ringOf(v3.add(c, v3.mul(n, -r * Math.cos(th))), ax, ay, rx * Math.sin(th), ry * Math.sin(th))); }
    loft(rings, v3.add(c, v3.mul(n, -r)), v3.add(c, v3.mul(n, r)), isDark);
  };
  // the body's sections, tail end to nose: [z, centre's height, half width, half height]
  const ST = [[-0.292, -0.050, 0.050, 0.046], [-0.24, -0.026, 0.108, 0.100], [-0.14, -0.004, 0.142, 0.134], [-0.02, 0, 0.150, 0.140], [0.09, -0.010, 0.136, 0.126],
    [0.17, -0.026, 0.106, 0.102], [0.23, -0.034, 0.086, 0.088], [0.29, -0.038, 0.078, 0.078], [0.35, -0.050, 0.058, 0.058], [0.41, -0.070, 0.034, 0.034], [0.452, -0.086, 0.014, 0.014]];
  const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  const body = [];
  for (let i = 0; i < ST.length - 1; i++) for (let j = 0; j < (i === ST.length - 2 ? 5 : 4); j++) {
    const t = j / 4, q = [0, 1, 2, 3].map((k) => cr(ST[Math.max(0, i - 1)][k], ST[i][k], ST[i + 1][k], ST[Math.min(ST.length - 1, i + 2)][k], t));
    body.push(ringOf([0, q[1], q[0]], [1, 0, 0], [0, 1, 0], q[2], q[3]));
  }
  loft(body, [0, -0.056, -0.302], [0, -0.09, 0.462]);
  for (const sx of [-1, 1]) {
    ellipsoid([sx * 0.064, 0.050, 0.236], v3.norm([sx * 0.78, 0.10, 0.62]), 0.009, 0.044, 0.050);         // an ear
    ellipsoid([sx * 0.037, -0.010, 0.362], v3.norm([sx * 0.7, 0.5, 0.5]), 0.005, 0.008, 0.008, true);      // an eye
    ellipsoid([sx * 0.088, FLOOR + 0.012, 0.19], [0, 0, 1], 0.05, 0.026, 0.012);                           // a forefoot
    ellipsoid([sx * 0.105, FLOOR + 0.012, -0.15], [0, 0, 1], 0.065, 0.030, 0.012);                         // a hind foot
  }
  { const A = [0, -0.085, -0.285], B = [-0.14, FLOOR + 0.016, -0.52], C = [0.14, FLOOR + 0.012, -0.80], rings = [], N = 26;   // the tail, lying on the bench
    const at = (t) => v3.add(v3.add(v3.mul(A, (1 - t) * (1 - t)), v3.mul(B, 2 * t * (1 - t))), v3.mul(C, t * t));
    for (let j = 0; j <= N; j++) { const t = j / N, tan = v3.norm(v3.sub(at(Math.min(1, t + 0.01)), at(Math.max(0, t - 0.01)))), ax = v3.norm(v3.cross([0, 1, 0], tan)), ay = v3.cross(tan, ax), r = 0.022 - 0.017 * t;
      rings.push(ringOf(at(t), ax, ay, r, r)); }
    loft(rings, A, v3.add(C, [0.004, 0, -0.008])); }
  const mP = Float32Array.from(MP, (x) => Math.round(x * 8192) / 8192), mI = Uint16Array.from(MI), mN = normalsOf(mP, mI), mC = new Uint8Array((mP.length / 3) * 4);
  for (let v = 0; v < mP.length / 3; v++) {
    // no baked occlusion here: lighter where it faces up, darker toward the bench
    const k = dark[v] ? 0 : Math.min(1, (0.56 + 0.44 * (mN[v * 3 + 1] * 0.5 + 0.5)) * (0.72 + 0.28 * Math.min(1, (mP[v * 3 + 1] - FLOOR) / 0.07)));
    const rgb = dark[v] ? [0.012, 0.012, 0.014] : v3.mul(v3.lerp(DEEP, TONE, k), 0.45 + 0.55 * k);
    mC.set([Math.round(rgb[0] * 255), Math.round(rgb[1] * 255), Math.round(rgb[2] * 255), 255], v * 4);
  }
  g.node({ name: 'mouse_body', parent: 'mouse', mesh: g.mesh('mouse', [{ geo: { position: mP, normal: mN, color: mC, index: mI }, material: mSolid }]) });
}

// ---------------------------------------------------------------- shared meshes
const mesh = (name, geo, material, unlitGeo = false, flat = false) => g.mesh(name, [{ geo: geo.out({ unlit: unlitGeo, flat }), material }]);
// a crystal: darker toward the board, as the gaps between crystals are
const shade = (p) => { const k = (p[0] + R.DEPTH / 2) / R.DEPTH; const v = 1 - 0.62 * k * k; return [v, v, v, 1]; };
// A clear crystal's faces, lit from above and in front once and for all (the material is unlit, so a screen
// full of crystals seen through one another costs a weak device little): top light, front mid, below dark.
const glassFace = (p) => {
  const ax = Math.abs(p[0]) / (R.DEPTH / 2), ay = Math.abs(p[1]) / (R.CRY / 2), az = Math.abs(p[2]) / (R.CRY / 2);
  const rgb = ax >= ay && ax >= az ? (p[0] < 0 ? [0.80, 0.90, 1.0] : [0.5, 0.62, 0.8])
    : ay >= az ? (p[1] > 0 ? [0.88, 0.95, 1.0] : [0.50, 0.66, 0.90]) : (p[2] > 0 ? [0.66, 0.80, 0.98] : [0.56, 0.72, 0.94]);
  return [...linRgb(...rgb), 0.46];
};
// A photon, in units of its head's radius: a trail that thins and fades behind a bright head. Cobalt outside
// and near white inside, so it shows on the cream page, on the patient and on the dark screen alike.
const photonGeo = new Geo().tubeX(-12, 0, 0.05, 0.5, 8, [...COBALT, 0], [...AZURE, 0.9]);
for (const [r, c, a] of [[1, COBALT, 0.34], [0.74, AZURE, 0.62], [0.5, AZURE, 0.95], [0.3, PALE, 1]]) photonGeo.sphere([0, 0, 0], r, 12, 6, [...c, a]);
const MESH = {
  crystalCut: mesh('crystal_cut', new Geo().chamferBox([0, 0, 0], [R.DEPTH, R.CRY, R.CRY], 0.00022, glassFace, [...linRgb(0.93, 0.97, 1.0), 0.9]), M.glass, true),
  lit: mesh('lit_crystal', new Geo().box([0, 0, 0], [R.DEPTH * 1.02, R.CRY * 1.08, R.CRY * 1.08]), M.lit, true),
  litSoft: mesh('lit_inside', new Geo().box([0, 0, 0], [R.DEPTH * 0.985, R.CRY * 0.93, R.CRY * 0.93]), M.litSoft, true),
  photon: mesh('photon', photonGeo, M.glow, true),
  halo: mesh('halo', new Geo().glow([0, 0, 0], 1, CYAN, { shells: 5, core: 0.85, edge: 0.04, white: 0.8 }), M.glow, true),
  bead: mesh('light', new Geo().glow([0, 0, 0], 1, CYAN, { shells: 3, core: 1, edge: 0.25, white: 0.9, seg: 8, rings: 5 }), M.glow, true),
  warm: mesh('pulse_bead', new Geo().glow([0, 0, 0], 1, WARM, { shells: 4, core: 1, edge: 0.1, white: 0.6, seg: 10, rings: 6 }), M.glow, true),
  line: mesh('line', new Geo().tubeX(0, 1, 1, 1, 6), M.line, true),
  lineHalo: mesh('line_halo', new Geo().tubeX(0, 1, 1, 1, 8), M.lineHalo, true),
};

// ---------------------------------------------------------------- the ring (lib/pet-ring.mjs: the lecture's placement)
const CR = R.crystals();
const HERO_M = 0;
const HERO = CR[R.crystalId(HERO_M, R.NC - 1, R.N_ROWS - 1)];      // the crystal the story follows: a corner of the module at 3 o'clock
const MOD_AT = [R.R_IN + R.DEPTH / 2, 0, 0];                       // the middle of that module's crystals
const f32 = (a) => Float32Array.from(a);
const modQ = (m) => quat.axis([0, 0, 1], m * R.D_ANG);
const others = { t: [], r: [] };                                   // the 47 modules that stay in the ring
for (let m = 0; m < R.N_MOD; m++) if (m !== HERO_M) { others.t.push(0, 0, 0); others.r.push(...modQ(m)); }
{
  // One module's 140 crystals as one mesh, in the lecture's placement, and the ring as 47 instances of it
  // (one draw call) plus the story's module. Each crystal has 8 corners and no normals (the viewer shades
  // its faces flat). Its brightness is the lecture's own per-crystal one,
  // 0.92 + 0.16 · fract(seed · 7.31) with seeds from mulberry32(7); the first module's 140 values serve
  // every module, where the lecture drew 6720.
  const seedRnd = R.mulberry32(7), far = new Geo(), cut = { t: [] };
  for (const c of CR) {
    if (c.m !== HERO_M) break;
    const seed = seedRnd() * 100, j = (0.92 + 0.16 * ((seed * 7.31) % 1)) / 1.08;
    // its front face, and its sides where they are on the outside of its block; the sides inside the
    // 1.2 mm gaps and the face against the board are never seen from the ring's distance
    const row = c.r % R.NR, faces = ['-x'];
    if (c.i === 0) faces.push('-y'); if (c.i === R.NC - 1) faces.push('+y');
    if (row === 0) faces.push('-z'); if (row === R.NR - 1) faces.push('+z');
    far.boxFlat(c.centre, [R.DEPTH, R.CRY, R.CRY], (p) => { const v = shade([p[0] - c.centre[0]])[0] * j; return [v, v, v, 1]; }, faces);
    cut.t.push(...v3.sub(c.centre, MOD_AT));
  }
  const moduleMesh = mesh('module_crystals', far, M.crystal, false, true);
  g.node({ name: 'crystals', parent: PET, mesh: moduleMesh, extras: NOSHADOW, instances: { translation: f32(others.t), rotation: f32(others.r) } });
  g.node({ name: 'module_hero', parent: PET, t: [0, 0, 0] });
  g.node({ name: 'hero_far', parent: 'module_hero', mesh: moduleMesh, extras: NOSHADOW });
  g.node({ name: 'hero_near', parent: 'module_hero', t: MOD_AT, mesh: MESH.crystalCut, extras: NOSHADOW, instances: { translation: f32(cut.t) } });
}

// Behind each block, in the lecture's 14 mm board: the photodetectors, their board and its parts; behind a
// module's four blocks, the plate that carries them. Radii from the axis, in a module at angle 0.
const X_PAD = R.R_IN + R.DEPTH + 0.0004, X_PACK = X_PAD + 0.0005, X_PCB = X_PACK + 0.0004, X_BACK = X_PCB + 0.0016;
const X_CARRIER = 0.4418, X_END = R.R_BOARD + R.BOARD_T / 2;
const PCB_W = R.NC * R.PITCH + 0.002, PCB_L = R.BLK_LEN - 0.0006;
function backing(detail) {
  if (!detail) {
    // from the ring's distance, a whole module's: the sensors and their board as one dark slab per block,
    // the connectors, and the carrier plate
    const slab = new Geo(), conn = new Geo();
    for (let k = 0; k < R.N_BLK; k++) {
      const z = R.blockZ(k);
      slab.boxFlat([(X_PAD + X_BACK) / 2, 0, z], [X_BACK - X_PAD, PCB_W, PCB_L]);
      conn.boxFlat([X_BACK - 0.0002, PCB_W / 2 + 0.0012, z], [0.004, 0.0034, 0.016]).boxFlat([X_BACK + 0.0019, 0, z + 0.0115], [0.0038, 0.03, 0.0045]);
    }
    const plate = new Geo().boxFlat([(X_CARRIER + X_END) / 2, 0, 0], [X_END - X_CARRIER, PCB_W, R.HALF_Z * 2]);
    return g.mesh('module_boards', [{ geo: slab.out({ flat: true }), material: M.pcb }, { geo: conn.out({ flat: true }), material: M.chip }, { geo: plate.out({ flat: true }), material: M.carrier }]);
  }
  const pads = new Geo(), pack = new Geo(), pcb = new Geo(), dark = new Geo(), metal = new Geo();
  for (let i = 0; i < R.NC; i++) for (let j = 0; j < R.NR; j++) {
    const y = (i - (R.NC - 1) / 2) * R.PITCH, z = (j - (R.NR - 1) / 2) * R.PITCH;
    pads.box([(X_PAD + X_PACK) / 2, y, z], [X_PACK - X_PAD, 0.0060, 0.0060]);
    pack.box([(X_PACK + X_PCB) / 2, y, z], [X_PCB - X_PACK, 0.0067, 0.0067]);
  }
  pcb.box([(X_PCB + X_BACK) / 2, 0, 0], [X_BACK - X_PCB, PCB_W, PCB_L]);
  for (const y of [-0.012, 0.012]) dark.box([X_BACK + 0.0007, y, -0.004], [0.0014, 0.011, 0.011]);
  dark.box([X_BACK + 0.0019, 0, 0.0115], [0.0038, 0.03, 0.0045]);
  dark.box([X_BACK - 0.0002, PCB_W / 2 + 0.0012, 0], [0.004, 0.0034, 0.016]);          // the edge connector the pulse leaves by
  for (const [y, z] of [[-0.021, 0.005], [-0.021, 0.0005], [0.0, -0.013], [0.004, -0.013], [0.021, 0.004], [-0.004, -0.013], [0.019, -0.012], [-0.019, -0.012]]) metal.box([X_BACK + 0.0004, y, z], [0.0008, 0.0016, 0.0009]);
  for (const y of [-0.0225, 0.0225]) for (const z of [-0.0145, 0.0145]) metal.box([(X_BACK + X_CARRIER) / 2, y, z], [X_CARRIER - X_BACK, 0.0026, 0.0026]);
  for (let k = 0; k < 8; k++) metal.box([X_BACK - 0.0002, PCB_W / 2 + 0.0012, (k - 3.5) * 0.0018], [0.0041, 0.0035, 0.0007]);
  return g.mesh('block_board_near', [{ geo: pads.out(), material: M.silicon }, { geo: pcb.out(), material: M.pcb }, { geo: dark.out(), material: M.chip }, { geo: pack.out(), material: M.pack }, { geo: metal.out(), material: M.brass }]);
}
{
  const hero = { t: [] };
  for (let k = 0; k < R.N_BLK; k++) hero.t.push(0, 0, R.blockZ(k));
  const carrier = new Geo().chamferBox([(X_CARRIER + X_END) / 2, 0, 0], [X_END - X_CARRIER, PCB_W, R.HALF_Z * 2], 0.0006);
  for (const y of [-0.014, 0, 0.014]) carrier.box([X_END + 0.0004, y, 0], [0.0012, 0.0036, R.HALF_Z * 2 - 0.006]);   // ribs on its back
  g.node({ name: 'boards', parent: PET, mesh: backing(false), extras: NOSHADOW, instances: { translation: f32(others.t), rotation: f32(others.r) } });
  g.node({ name: 'hero_boards', parent: 'module_hero', mesh: backing(true), extras: NOSHADOW, instances: { translation: f32(hero.t) } });
  g.node({ name: 'hero_carrier', parent: 'module_hero', mesh: mesh('carrier', carrier, M.carrier), extras: NOSHADOW });
  // the gantry ring that carries the modules: two tubes and their end rings, the outer edges eased
  const H = R.SHELL_HALF, e = 0.0025, shell = new Geo();
  shell.lathe([[R.R_SHELL_OUT - e, -H], [R.R_SHELL_OUT, -H + e], [R.R_SHELL_OUT, H - e], [R.R_SHELL_OUT - e, H]], 96);
  shell.lathe([[R.R_SHELL_IN, -H], [R.R_SHELL_IN, H]], 96, undefined, { flip: true });
  shell.annulus(R.R_SHELL_IN, R.R_SHELL_OUT - e, H, 96, undefined, 1).annulus(R.R_SHELL_IN, R.R_SHELL_OUT - e, -H, 96, undefined, -1);
  g.node({ name: 'shell', parent: PET, mesh: mesh('gantry_shell', shell, M.shell), extras: NOSHADOW });
}

// ---------------------------------------------------------------- pieces of the story
const empty = (name, parent, t) => { anchors.push(name); return g.node({ name, parent, t }); };
/** A photon at `at`, turned to fly along `dir`; `size` is its head's radius. Clips move it and switch it on. */
const photon = (name, parent, at, dir, size, rest = 0) => { g.node({ name, parent, t: at, r: quat.fromX(v3.norm(dir)), s: rest * size, mesh: MESH.photon, extras: NOSHADOW }); return size; };
/** A hit crystal: the crystal lit (the lecture's flash), optionally with a soft glow in front of it. */
function hit(name, parent, c, { rest = 0, halo = null } = {}) {
  g.node({ name, parent, t: c.centre, r: quat.axis([0, 0, 1], c.angle), s: rest, mesh: MESH.lit, extras: NOSHADOW });
  if (halo != null) g.node({ name: `${name}_glow`, parent, t: c.front, s: halo, extras: NOSHADOW, mesh: MESH.halo });
}
/** A line between two points: a unit tube stretched along it. */
const segScale = (a, b, radius, k = 1) => [v3.len(v3.sub(b, a)), radius * k, radius * k];
const segment = (name, parent, a, b, radius, meshId, rest = 1) => g.node({ name, parent, t: a, r: quat.fromX(v3.norm(v3.sub(b, a))), s: rest ? segScale(a, b, radius) : 0, mesh: meshId, extras: NOSHADOW });

// tracks
const clips = {};
const track = (clip, node, path, keys, step = false) => {
  // keys: [[t, value...], ...]; the same time twice is spread by a millisecond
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
const swell = (clip, node, t, size, fade, end) => track(clip, node, 'scale', [[0, 0, 0, 0], [t - 0.02, 0, 0, 0], [t + 0.04, size, size, size], [t + fade, 0, 0, 0], [end, 0, 0, 0]]);
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);

// ---- the event the story follows: a decay in the tumour whose photons stop in HERO and in the crystal opposite
const O = [R.HOT.x, R.HOT.y, 0];
const HERO_FACE = [R.R_IN, HERO.centre[1], HERO.centre[2]];
const D1 = v3.norm(v3.sub(HERO_FACE, O));
const [S1, S2] = R.reach(O, D1);
const FAR_FACE = v3.sub(O, v3.mul(D1, S2));
const FAR = CR[R.crystalAt(...FAR_FACE)];
const LINE_A = HERO.end, LINE_B = FAR.end;

// ---- step photodetector: one photon stops in HERO; its light reaches the photodetector; a pulse leaves
{
  const sig = g.node({ name: 'sig', parent: 'module_hero' });
  const [, cy, cz] = HERO.centre, xa = R.R_IN + 0.0105;                // where the photon stops
  const from = [R.R_IN - 0.05, cy, cz], T0 = 1.1, T1 = 1.5, END = 5.4;
  const size = photon('sig_photon', sig, from, [1, 0, 0], 0.0019);
  track('scintillate', 'sig_photon', 'translation', [[0, ...from], [T0, ...from], [T1, xa, cy, cz], [END, xa, cy, cz]]);
  onOff('scintillate', 'sig_photon', [[T0, T1]], END, size);
  g.node({ name: 'sig_flash', parent: sig, t: [xa, cy, cz], s: 0, mesh: MESH.halo, extras: NOSHADOW });
  swell('scintillate', 'sig_flash', T1, 0.0048, 0.9, END);
  g.node({ name: 'sig_lit', parent: sig, t: HERO.centre, s: 0, mesh: MESH.litSoft, extras: NOSHADOW });
  onOff('scintillate', 'sig_lit', [[T1, T1 + 1.3]], END);
  // the light: a few beads that bounce off the crystal's walls down to the photodetector
  const padAt = [(X_PAD + X_PACK) / 2, cy, cz];
  const w = R.CRY / 2 - 0.0008, rnd = R.mulberry32(5);
  for (let k = 0; k < 5; k++) {
    const name = `sig_light_${k}`, n = 4 + (k % 2), dur = 0.36 + 0.05 * k;
    g.node({ name, parent: sig, t: [xa, cy, cz], s: 0, mesh: MESH.bead, extras: NOSHADOW });
    const keys = [[0, xa, cy, cz], [T1, xa, cy, cz]];
    for (let i = 1; i <= n; i++) {
      const u = i / n, x = i === 1 && k === 3 ? xa - 0.006 : xa + (padAt[0] - 0.0006 - xa) * u;   // one goes toward the front face first
      keys.push([T1 + dur * u, x, cy + (i === n ? 0 : (rnd() * 2 - 1) * w), cz + (i === n ? 0 : (rnd() * 2 - 1) * w)]);
    }
    keys.push([END, ...keys[keys.length - 1].slice(1)]);
    track('scintillate', name, 'translation', keys);
    onOff('scintillate', name, [[T1 + 0.01, T1 + dur]], END, 0.00045);
  }
  const T2 = T1 + 0.38;
  g.node({ name: 'sig_pad', parent: sig, t: [padAt[0] - 0.00008, cy, cz], s: 0, extras: NOSHADOW, mesh: mesh('lit_pad', new Geo().box([0, 0, 0], [X_PACK - X_PAD + 0.0002, 0.0062, 0.0062]), M.lit, true) });
  onOff('scintillate', 'sig_pad', [[T2, T2 + 1.0]], END);
  // the pulse: along the board's edge to its connector
  const yEdge = PCB_W / 2 + 0.0005, zc = R.blockZ(R.N_BLK - 1);
  const path = [[X_PCB + 0.0003, cy + 0.0034, cz], [X_PCB + 0.0008, yEdge, cz], [X_PCB + 0.0008, yEdge, zc + 0.0088], [X_PCB + 0.0004, yEdge + 0.0026, zc + 0.0066]];
  g.node({ name: 'sig_pulse', parent: sig, t: path[0], s: 0, mesh: MESH.warm, extras: NOSHADOW });
  const T3 = T2 + 0.08, DUR = 1.05;
  const lens = path.slice(1).map((p, i) => v3.len(v3.sub(p, path[i]))), total = lens.reduce((a, b) => a + b, 0);
  const keys = [[0, ...path[0]], [T3, ...path[0]]]; let acc = 0;
  path.slice(1).forEach((p, i) => { acc += lens[i]; keys.push([T3 + DUR * acc / total, ...p]); });
  keys.push([END, ...path[path.length - 1]]);
  track('scintillate', 'sig_pulse', 'translation', keys);
  onOff('scintillate', 'sig_pulse', [[T3, T3 + DUR + 0.3]], END, 0.00095);
  empty('label_sig_photon', sig, [R.R_IN - 0.016, cy + 0.0045, cz]);
  empty('label_sig_light', sig, [xa + 0.003, cy + 0.003, cz]);
  empty('label_sig_sipm', sig, [padAt[0], cy - R.PITCH * 2, cz + R.PITCH / 2]);
  empty('label_sig_pulse', sig, [X_PCB + 0.0008, yEdge + 0.003, zc + 0.008]);
}

// ---- step annihilation: the two photons leave the tumour and stop in two crystals, which flash
const V_PHOTON = 0.38;                                   // the lecture's slow first events, metres a second
{
  const pair = g.node({ name: 'pair', parent: PET });
  const size = photon('ev_photon_a', pair, O, D1, 0.0135); photon('ev_photon_b', pair, O, v3.mul(D1, -1), 0.0135);
  const T0 = 1.0, ta = T0 + S1 / V_PHOTON, tb = T0 + S2 / V_PHOTON, END = 4.4;
  track('pair_flies', 'ev_photon_a', 'translation', [[0, ...O], [T0, ...O], [ta, ...HERO_FACE], [END, ...HERO_FACE]]);
  track('pair_flies', 'ev_photon_b', 'translation', [[0, ...O], [T0, ...O], [tb, ...FAR_FACE], [END, ...FAR_FACE]]);
  onOff('pair_flies', 'ev_photon_a', [[T0, ta]], END, size);
  onOff('pair_flies', 'ev_photon_b', [[T0, tb]], END, size);
  g.node({ name: 'ev_flash', parent: pair, t: [O[0], O[1], 0.014], s: 0, mesh: MESH.halo, extras: NOSHADOW });
  swell('pair_flies', 'ev_flash', T0, 0.034, 0.7, END);
  hit('ev_hit_b', pair, FAR, { halo: 0 });
  onOff('pair_flies', 'ev_hit_b', [[tb, tb + 1.1]], END);
  swell('pair_flies', 'ev_hit_b_glow', tb, 0.032, 1.6, END);
  hit('ev_hit_a', 'module_hero', HERO, { halo: 0 });                       // rides with its module
  onOff('pair_flies', 'ev_hit_a', [[ta, ta + 1.1]], END);
  swell('pair_flies', 'ev_hit_a_glow', ta, 0.032, 1.6, END);
  empty('label_photon_a', PET, v3.add(v3.lerp(O, HERO_FACE, 0.42), [0, 0.085, 0]));
  empty('label_photon_b', PET, v3.add(v3.lerp(O, FAR_FACE, 0.8), [0, 0.085, 0]));
}

// ---- the dark screen behind the ring, on which the lines and the picture are drawn
{
  g.node({ name: 'screen', parent: PET, t: [0, 0, -(R.HALF_Z + 0.006)], mesh: mesh('screen', new Geo().disc(R.R_SHELL_IN - 0.0005, 0, 72), M.screen, true), extras: NOSHADOW });
  // when the story goes back to the scanner room it closes like an iris
  track('screen_closes', 'screen', 'scale', [[0, 1, 1, 1], [0.1, 1, 1, 1], ...[0.25, 0.5, 0.75].map((k) => [0.1 + 0.5 * k, 1 - ease(k), 1 - ease(k), 1 - ease(k)]), [0.6, 0, 0, 0], [3600, 0, 0, 0]]);
}

// ---- step coincidence: the two crystals, and the line between them
{
  const lor = g.node({ name: 'lor', parent: PET });
  segment('lor_line', lor, LINE_A, LINE_B, 0.0013, MESH.line);
  segment('lor_halo', lor, LINE_A, LINE_B, 0.0042, MESH.lineHalo);
  empty('label_lor', lor, v3.add(v3.lerp(LINE_A, LINE_B, 0.7), [0, 0.012, 0]));
  const hits = g.node({ name: 'hits', parent: PET });
  hit('hit_a', hits, HERO, { rest: 1, halo: 0.026 });
  hit('hit_b', hits, FAR, { rest: 1, halo: 0.026 });
  empty('label_hit_a', hits, v3.add(HERO.centre, [0.02, 0.035, 0]));
  empty('label_hit_b', hits, v3.add(FAR.centre, [-0.02, 0.035, 0]));
  // both glows beat together: the two hits belong to one moment
  for (const n of ['hit_a_glow', 'hit_b_glow']) {
    const keys = [];
    for (let k = 0; k <= 12; k++) { const u = k / 12, s = 0.026 * (1 + 0.6 * Math.max(0, Math.sin(u * TAU)) ** 2); keys.push([u * 2.4, s, s, s]); }
    track('hits_pulse', n, 'scale', keys);
  }
}

// ---- step time-of-flight: the stretch of the line the two arrival times allow
const TOF_PS = 214, TOF_HALF = 0.5 * 0.2998 * (TOF_PS / 1000) / 2;       // half of c·Δt/2, metres
{
  const tof = g.node({ name: 'tof', parent: PET });
  const dir = v3.norm(v3.sub(LINE_A, LINE_B));
  const mid = v3.add(LINE_B, v3.mul(dir, v3.dot(v3.sub(O, LINE_B), dir)));          // the point of the line nearest the decay
  g.node({ name: 'tof_segment', parent: tof, t: v3.sub(mid, v3.mul(dir, TOF_HALF)), r: quat.fromX(dir), s: [TOF_HALF * 2, 0.0042, 0.0042], extras: NOSHADOW, mesh: mesh('tof_segment', new Geo().tubeX(0, 1, 1, 1, 10, undefined, undefined, true), M.origin, true) });
  g.node({ name: 'tof_glow', parent: tof, t: mid, r: quat.fromX(dir), s: [TOF_HALF * 2.1, 0.011, 0.011], mesh: MESH.halo, extras: NOSHADOW });
  empty('label_tof', tof, v3.add(mid, [0, 0.014, 0]));
}

// ---------------------------------------------------------------- step many-lines: the lecture's events
// Event 0 is the story's own; the rest are the lecture's, in its order and with its random numbers.
const next = R.eventStream(511);
const N_ONE = 22, N_FLY = 8, N_MAX = 6000;
const RIBBONS = [44, 88, 176, 352, 704, 1408];           // then the first n lines as one mesh of thin ribbons
const lineOf = (e) => [CR[e.id1].end, CR[e.id2].end];
const events = [{ o: O, d: D1, s1: S1, s2: S2, id1: HERO.id, id2: FAR.id, hot: true }];
while (events.length < N_MAX) events.push(next());
const TEX = ctx.params.tex, HALF = R.R_IN;
const gain = (n) => 0.55 / Math.pow(1 + n / 40, 0.73);            // the lecture's exposure for n lines
const LINE_W = 1.15 * TEX / 1024;                                 // gaussian width in texels: 0.92 mm (the lecture: about 0.8 mm)
function addLine(acc, p0, p1) {
  const k = TEX / (2 * HALF);
  const x0 = (p0[0] + HALF) * k, y0 = (HALF - p0[1]) * k, x1 = (p1[0] + HALF) * k, y1 = (HALF - p1[1]) * k;
  const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy), nx = -dy / len, ny = dx / len, R3 = Math.ceil(LINE_W * 3);
  if (Math.abs(dx) >= Math.abs(dy)) {
    const a = Math.max(0, Math.ceil(Math.min(x0, x1))), b = Math.min(TEX - 1, Math.floor(Math.max(x0, x1)));
    for (let x = a; x <= b; x++) {
      const yc = y0 + (x + 0.5 - x0) * dy / dx, j0 = Math.max(0, Math.floor(yc - R3)), j1 = Math.min(TEX - 1, Math.ceil(yc + R3));
      for (let y = j0; y <= j1; y++) { const d = (x + 0.5 - x0) * nx + (y + 0.5 - y0) * ny; acc[y * TEX + x] += Math.exp(-d * d / (LINE_W * LINE_W)); }
    }
  } else {
    const a = Math.max(0, Math.ceil(Math.min(y0, y1))), b = Math.min(TEX - 1, Math.floor(Math.max(y0, y1)));
    for (let y = a; y <= b; y++) {
      const xc = x0 + (y + 0.5 - y0) * dx / dy, i0 = Math.max(0, Math.floor(xc - R3)), i1 = Math.min(TEX - 1, Math.ceil(xc + R3));
      for (let x = i0; x <= i1; x++) { const d = (x + 0.5 - x0) * nx + (y + 0.5 - y0) * ny; acc[y * TEX + x] += Math.exp(-d * d / (LINE_W * LINE_W)); }
    }
  }
}
const bake = { items: [] };
{
  // all 6000 lines summed, as the lecture's last picture
  const acc = new Float32Array(TEX * TEX);
  for (let n = 0; n < N_MAX; n++) addLine(acc, ...lineOf(events[n]));
  writeFileSync(join(BAKE, 'sum.f32'), Buffer.from(acc.buffer, 0, acc.byteLength));
  bake.items.push({ kind: 'sum', file: 'sum.f32', out: 'sum.webp', size: TEX, gain: gain(N_MAX), quality: ctx.params.q });
}
// ---- step reconstruction: four million pairs from the same tracer, kept only in the ring's plane (see
// sliceStream), as a sinogram for filtered back-projection
const N_FBP = 4_000_000, N_PHI = 360, N_S = 512;
{
  const sino = new Float32Array(N_PHI * N_S), jit = R.mulberry32(77);
  const gen = R.sliceStream(2026);
  const put = (p0, p1) => {
    const dx = p1[0] - p0[0], dy = p1[1] - p0[1], l = Math.hypot(dx, dy);
    const nx = -dy / l, ny = dx / l;
    let s = p0[0] * nx + p0[1] * ny, phi = Math.atan2(ny, nx);
    if (phi < 0) { phi += Math.PI; s = -s; }
    if (phi >= Math.PI) { phi -= Math.PI; s = -s; }
    const fp = phi / Math.PI * N_PHI - 0.5, fs = (s + HALF) / (2 * HALF) * N_S - 0.5;
    const ip = Math.floor(fp), is = Math.floor(fs), tp = fp - ip, ts = fs - is;
    for (const [kp, wp] of [[ip, 1 - tp], [ip + 1, tp]]) for (const [ks, ws] of [[is, 1 - ts], [is + 1, ts]]) {
      let a = kp, b = ks;
      if (a < 0) { a += N_PHI; b = N_S - 1 - b; } else if (a >= N_PHI) { a -= N_PHI; b = N_S - 1 - b; }   // phi wraps with s mirrored
      if (b >= 0 && b < N_S) sino[a * N_S + b] += wp * ws;
    }
  };
  // Each end is where the photon meets the bore, known only to the width of a crystal (a crystal's pitch,
  // spread evenly), so neither the crystals' pitch nor the gaps between modules print through.
  const end = (o, d, s) => {
    const x = o[0] + d[0] * s, y = o[1] + d[1] * s, r = Math.hypot(x, y), u = (jit() - 0.5) * R.PITCH;
    return [x - y / r * u, y + x / r * u];
  };
  for (let k = 0; k < N_FBP; k++) { const e = gen(); put(end(e.o, e.d, e.s1), end(e.o, e.d, -e.s2)); }
  writeFileSync(join(BAKE, 'sinogram.f32'), Buffer.from(sino.buffer, 0, sino.byteLength));
  bake.items.push({ kind: 'fbp', file: 'sinogram.f32', out: 'fbp.webp', size: ctx.params.fbp, n_phi: N_PHI, n_s: N_S, half: HALF, cutoff: 0.42, window: 3.2, body: R.BODY, hot: R.HOT, quality: 72 });
}
writeFileSync(join(BAKE, 'bake.json'), JSON.stringify(bake, null, 1));
// lib/bake.py's numpy, Pillow and libwebp: the pins hold only with PINNED (above)
{
  const have = execFileSync('python3', ['-c', "import numpy, PIL, PIL.features as F; print(f'numpy {numpy.__version__}, Pillow {PIL.__version__}, libwebp {F.version(\"webp\")}')"], { env }).toString().trim();
  if (have !== PINNED && !process.env.SLIDEV_VISUALS_ANY_TOOLS) throw new Error(`lib/bake.py needs ${PINNED} for the pinned bytes; this python3 has ${have} (put ~/micromamba/envs/outreach_talks/bin first on PATH, or SLIDEV_VISUALS_ANY_TOOLS=1)`);
}
ctx.log(execFileSync('python3', [join(HERE, 'lib/bake.py'), BAKE], { env }).toString().trim());

// a square across the bore that carries one of the textures
function plane(name, parent, file, z, rest) {
  const tex = g.texture(readFileSync(join(BAKE, file)), file.replace('.webp', ''));
  const mat = g.material({ name: `image_${file.replace('.webp', '')}`, pbrMetallicRoughness: { baseColorTexture: { index: tex }, metallicFactor: 0, roughnessFactor: 1 }, alphaMode: 'BLEND', extensions: { KHR_materials_unlit: {} } });
  const geo = new Geo().poly([[-HALF, -HALF, 0], [HALF, -HALF, 0], [HALF, HALF, 0], [-HALF, HALF, 0]], undefined, [0, 0, 1]);
  geo.UV = [0, 1, 1, 1, 1, 0, 0, 0];
  return g.node({ name, parent, t: [0, 0, z], s: rest, mesh: g.mesh(name, [{ geo: geo.out({ unlit: true }), material: mat }]), extras: NOSHADOW });
}
{
  const lines = g.node({ name: 'lines', parent: PET });
  // when each event happens: singly at first, then faster and faster
  const te = [0]; let t = 1.7;
  for (let k = 1; k < N_ONE; k++) { te.push(t); t += 0.92 * Math.pow(0.86, k); }
  const T_TAKE = t + 0.2, STAGE_DT = 0.58, T_FULL = T_TAKE + STAGE_DT * RIBBONS.length, END = T_FULL + 7;
  const R_NEW = 0.0021, R_OLD = 0.0008;
  for (let k = 0; k < N_ONE; k++) {
    const e = events[k], [a, b] = lineOf(e);
    const fly = k === 0 ? 1 : Math.min(1.1, 0.55 * (te[Math.min(k + 1, N_ONE - 1)] - te[k]) + 0.3);
    const v = Math.max(e.s1, e.s2) / fly, t1 = te[k] + e.s1 / v, t2 = te[k] + e.s2 / v, tl = Math.max(t1, t2) + 0.04;
    // a line is bright while it is new, then thin; event 0 is there from the start (the line of the step before)
    const full = segScale(a, b, R_NEW), thin = segScale(a, b, R_OLD), life = Math.max(0.3, 0.9 * Math.pow(0.92, k));
    const node = segment(`ln_${k}`, lines, a, b, R_NEW, MESH.line, k === 0 ? 1 : 0);
    track('lines_build', node, 'scale', k === 0
      ? [[0, ...full], [0.6, ...full], [1.6, ...thin], [T_TAKE - 0.001, ...thin], [T_TAKE, 0, 0, 0], [END, 0, 0, 0]]
      : [[0, 0, 0, 0], [tl - 0.001, 0, 0, 0], [tl, ...full], [tl + life, ...thin], [T_TAKE - 0.001, ...thin], [T_TAKE, 0, 0, 0], [END, 0, 0, 0]]);
    if (k === 0) continue;
    if (k < N_FLY) {
      const fa = v3.add(e.o, v3.mul(e.d, e.s1)), fb = v3.sub(e.o, v3.mul(e.d, e.s2));
      const size = photon(`ln_${k}_pa`, lines, e.o, e.d, 0.0056); photon(`ln_${k}_pb`, lines, e.o, v3.mul(e.d, -1), 0.0056);
      track('lines_build', `ln_${k}_pa`, 'translation', [[0, ...e.o], [te[k], ...e.o], [t1, ...fa], [END, ...fa]]);
      track('lines_build', `ln_${k}_pb`, 'translation', [[0, ...e.o], [te[k], ...e.o], [t2, ...fb], [END, ...fb]]);
      onOff('lines_build', `ln_${k}_pa`, [[te[k], t1]], END, size); onOff('lines_build', `ln_${k}_pb`, [[te[k], t2]], END, size);
    }
    const flash = Math.max(0.18, 0.6 * Math.pow(0.92, k));
    for (const [tag, id, th] of [['ha', e.id1, t1], ['hb', e.id2, t2]]) {
      hit(`ln_${k}_${tag}`, lines, CR[id]);
      onOff('lines_build', `ln_${k}_${tag}`, [[th, th + flash]], END);
    }
  }
  // Then the lines come too fast to follow one by one: the first n as one mesh of thin ribbons, each stage
  // fainter per line, as the lecture turns its exposure down. The ribbons share one set of corners.
  {
    const nAll = RIBBONS[RIBBONS.length - 1], pos = new Float32Array(nAll * 12), W = 0.00075;
    for (let k = 0; k < nAll; k++) {
      const [a, b] = lineOf(events[k]), d = v3.norm(v3.sub(b, a)), w = v3.mul(v3.norm([-d[1], d[0], 0]), W);
      [v3.sub(a, w), v3.add(a, w), v3.add(b, w), v3.sub(b, w)].forEach((p, i) => pos.set(p, k * 12 + i * 3));
    }
    const positionAccessor = g.accessor(pos, 'VEC3', { minmax: true, target: 34962 });
    RIBBONS.forEach((n, i) => {
      const index = [];
      for (let k = 0; k < n; k++) index.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3);
      // one line's brightness under the lecture's exposure for n lines, lifted so single lines still read
      const one = 1 - Math.exp(-gain(n)), alpha = Math.min(0.55, 1.9 * Math.pow(one, 1.1));
      const mat = unlit(`lines_${n}`, [...linRgb(0.36, 0.67, 0.98), Math.round(alpha * 1000) / 1000], { ...BLEND, doubleSided: true });
      const m = g.mesh(`lines_${n}`, [{ geo: { positionAccessor, vertexCount: nAll * 4, index }, material: mat }]);
      const node = g.node({ name: `lines_${n}`, parent: lines, s: 0, mesh: m, extras: NOSHADOW });
      onOff('lines_build', node, [[T_TAKE + STAGE_DT * i, T_TAKE + STAGE_DT * (i + 1)]], END);
    });
  }
  // and at last all 6000 summed, as the lecture draws them
  const sum = plane('sum', lines, 'sum.webp', -0.0006, 0);
  onOff('lines_build', sum, [[T_FULL, END]], END);
  // while they come fast, crystals flash all round the ring
  const rnd = R.mulberry32(99);
  for (let i = 0; i < 26; i++) {
    const blinks = []; let tb = T_TAKE - 0.5 + rnd() * 0.6;
    while (tb < END - 0.3) { blinks.push([tb, tb + 0.11 + rnd() * 0.08]); tb += (tb < T_FULL ? 0.42 : 1.5) * (0.5 + rnd()); }
    hit(`spark_${i}`, lines, CR[events[RIBBONS[0] + i][i % 2 ? 'id1' : 'id2']]);
    onOff('lines_build', `spark_${i}`, blinks, END);
  }
  empty('label_lines', lines, [0.19, 0.21, 0]);
  empty('label_hot', lines, [R.HOT.x + 0.004, R.HOT.y + 0.034, 0]);
  ctx.log(`lines: ${N_ONE} one by one until ${T_TAKE.toFixed(1)} s, ribbons to ${RIBBONS[RIBBONS.length - 1]}, all ${N_MAX} at ${T_FULL.toFixed(1)} s, loop ${END.toFixed(1)} s`);
  // ---- step reconstruction: the plain sum, then the filtered image
  const recon = g.node({ name: 'recon', parent: PET });
  g.node({ name: 'recon_sum', parent: recon, t: [0, 0, -0.0006], mesh: g.json.nodes[sum].mesh, extras: NOSHADOW });
  plane('recon_fbp', recon, 'fbp.webp', -0.0006, 0);
  const RE = 9;
  track('recon_swap', 'recon_sum', 'scale', [[0, 1, 1, 1], [1.45, 0, 0, 0], [RE - 0.9, 1, 1, 1], [RE, 1, 1, 1]], true);
  track('recon_swap', 'recon_fbp', 'scale', [[0, 0, 0, 0], [1.45, 1, 1, 1], [RE - 0.9, 0, 0, 0], [RE, 0, 0, 0]], true);
  empty('label_recon_hot', recon, [R.HOT.x + 0.004, R.HOT.y + 0.034, 0]);
  empty('label_recon_body', recon, [R.BODY.x + 0.09, R.BODY.y - 0.07, 0]);
  empty('label_recon', recon, [0, 0.3, 0]);
}

// ---------------------------------------------------------------- the module leaves the ring
const SLIDE = 0.25;
{
  const keys = [[0, 0, 0, 0], [0.12, 0, 0, 0]];
  for (let k = 1; k <= 8; k++) keys.push([0.12 + 1.15 * k / 8, 0, 0, SLIDE * ease(k / 8)]);
  keys.push([3600, 0, 0, SLIDE]);
  track('module_out', 'module_hero', 'translation', keys);
}

// ---------------------------------------------------------------- label anchors on the ring
empty('label_ring', PET, [0, R.R_SHELL_OUT, 0]);
empty('label_ring_module', 'module_hero', [R.R_SHELL_OUT, 0.0, R.SHELL_HALF]);
empty('label_ring_patient', PET, [R.BODY.x + 0.06, R.BODY.y + 0.03, 0.03]);
empty('label_ring_tumour', PET, [R.HOT.x - 0.01, R.HOT.y - 0.075, 0.02]);
empty('label_ring_far', PET, v3.add(FAR.centre, [-0.01, -0.075, 0]));
empty('label_ring_hero', 'module_hero', v3.add(HERO.centre, [0.03, -0.07, 0]));
empty('label_mod_block', 'module_hero', [R.R_IN + 0.004, PCB_W / 2 - 0.004, R.blockZ(2)]);
empty('label_mod_board', 'module_hero', [X_PCB + 0.001, PCB_W / 2 + 0.001, R.blockZ(0) + 0.004]);
empty('label_mod_carrier', 'module_hero', [X_END - 0.002, PCB_W / 2, R.blockZ(1)]);
empty('label_blk_crystal', 'module_hero', [R.R_IN, HERO.centre[1] - R.PITCH * 3, HERO.centre[2] - R.PITCH]);
empty('label_blk_sipm', 'module_hero', [X_PAD, PCB_W / 2 - 0.001, R.blockZ(3) - 0.012]);


// ---------------------------------------------------------------- what the model spends and draws (stats.json)
// build.mjs's own, from toGlb's result and the steps: out { glb, json, compressed, raw, spend, steps, toggle }
const statsOf = ({ glb, json, compressed, raw, spend, steps, toggle }) => {
let tris = 0, inst = 0, drawn = 0;
const meshTris = json.meshes.map((m) => m.primitives.reduce((a, p) => a + json.accessors[p.indices].count / 3, 0));
for (const n of json.nodes) {
  if (n.mesh == null) continue;
  const k = n.extensions?.EXT_mesh_gpu_instancing ? json.accessors[Object.values(n.extensions.EXT_mesh_gpu_instancing.attributes)[0]].count : 1;
  if (k > 1) inst += k;
  tris += meshTris[n.mesh] * k; drawn++;
}
// what each step draws: triangles of the nodes its show list leaves visible (instances counted)
const parentOf = new Map(); json.nodes.forEach((n, i) => { for (const c of n.children || []) parentOf.set(c, i); });
const toggledSet = new Set(toggle);
const perStep = Object.fromEntries(steps.map((s) => {
  let t = 0;
  json.nodes.forEach((n, i) => {
    if (n.mesh == null) return;
    for (let k = i; k != null; k = parentOf.get(k)) { const nm = json.nodes[k].name; if (toggledSet.has(nm) && !s.show.includes(nm)) return; }
    const k = n.extensions?.EXT_mesh_gpu_instancing ? json.accessors[Object.values(n.extensions.EXT_mesh_gpu_instancing.attributes)[0]].count : 1;
    t += meshTris[n.mesh] * k;
  });
  return [s.id, Math.round(t)];
}));
const kb = (v) => Math.round(v / 102.4) / 10;
const stats = {
  bytes: glb.length, sha256: createHash('sha256').update(glb).digest('hex'), rawBufferBytes: raw,
  spendKB: Object.fromEntries(Object.entries(spend).map(([k, v]) => [k, kb(v)])),
  nodes: json.nodes.length, nodesWithMesh: drawn, meshes: json.meshes.length, materials: json.materials.length, textures: (json.textures || []).length,
  clips: json.animations.map((a) => `${a.name}:${a.channels.length}`), instances: inst, trianglesIfAllShown: Math.round(tris), trianglesByStep: perStep, meshoptViews: compressed,
  crystals: { all: R.N_CRY, ring: R.N_CRY - R.NC * R.N_ROWS, heroModule: R.NC * R.N_ROWS },
  extensionsUsed: json.extensionsUsed, extensionsRequired: json.extensionsRequired || [],
  steps: steps.length, toggled: toggle.length,
  hero: { crystal: HERO.id, opposite: FAR.id, paths_m: [S1, S2].map((v) => Math.round(v * 1e4) / 1e4), tofHalf_m: TOF_HALF },
};
  return stats;
};
return { clips, anchors, stats: statsOf };
}
