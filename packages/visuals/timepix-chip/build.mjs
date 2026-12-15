#!/usr/bin/env node
// Builds the Timepix explainer for Scienced: OUT/explainer.json (manifest format 1), OUT/scene.glb and
// OUT/stats.json.
//
//   node timepix-chip/build.mjs [--out DIR] [--skip-draft] [--no-compress]
//
// One world, two models:
// - draft/ is a Scienced draft (make_draft.py → draft.json), compiled by Scienced's own compiler into its
//   palette: the pulse graph behind the magnified pixel, the five chips of the family, the capsule and
//   LHCb's pixel modules. Diagrams and stand-ins.
// - The module is the lecture scene timepix.js (lib/timepix.mjs keeps its sizes and its particles): the
//   sensor with its 256 x 256 matrix and guard ring on the readout chip, the chip's periphery with its 110
//   wire bonds, the carrier board. Built here as glTF (PBR and unlit materials, five small PNG textures,
//   clips), 125 times life size: 1 mm is 0.125 m, the 14.08 mm matrix is 1.76 m, a 55 um pixel is 6.9 mm
//   and the 300 um sensor is 37.5 mm thick. The reader's camera really goes in: from the module (5 m away)
//   to the pixels (0.4 m) to the charge in three pixels (0.1 m), above the viewer's 1 cm near plane.
//
// The cut. From the step where a particle crosses, the module is drawn without the strip beyond pixel
// column 216 (the node `slice`), so the cut shows the layers; seven pixels by three at the cut are clear
// instead of solid, with their implants, their bump bonds and the charge inside.
//
// Light. Scienced's stage lights with a bright room and one sun, and has no bloom and no additive
// blending. So everything that glows (the particle, the charge, a lit pixel) is unlit, and the hits are
// drawn on the sensor's dark top, as the lecture draws them. That reads the same on the cream page and
// the dark one.
//
// What is a symbol, not to scale: the particle's bead and trail, the beads of charge (a real track frees
// some 23,000 pairs), the signal's beads, the lit pixels drawn on the sensor's top (the pixels are on its
// underside), the circuit on the magnified pixel, and time (everything is slowed by many orders).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { homedir } from 'node:os';
import { Gltf } from '../lib/scienced/gltf.mjs';
import { Geo, v3, quat, linRgb, lin, TAU } from '../lib/scienced/shapes.mjs';
import { encodePng } from '../lib/png.mjs';
import { sciencedCheckout } from '../lib/scienced/checkout.mjs';
import * as T from './lib/timepix.mjs';
import { TITLE, SUMMARY, SOURCES, STEPS } from './text.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const OUT = resolve(opt('--out', join(HERE, 'build')));
const ENV_BIN = join(homedir(), 'micromamba/envs/outreach_talks/bin');
const env = { ...process.env, PATH: `${ENV_BIN}:${process.env.PATH}` };
const req = createRequire(resolve(HERE, '../package.json'));
const { MeshoptEncoder } = await import(req.resolve('meshoptimizer'));
mkdirSync(join(OUT, '.draft'), { recursive: true });
// The five textures are PNGs deflated by Node's own zlib (lib/png.mjs), so their bytes, and the glb's pin, hold
// only with the zlib they were pinned with (visual.json bake.tools.node). SLIDEV_VISUALS_ANY_TOOLS=1 builds
// anyway; the picture is the same and the bytes differ from the pins.
{
  const PINNED = '1.3.2';
  if (process.versions.zlib !== PINNED && !process.env.SLIDEV_VISUALS_ANY_TOOLS) throw new Error(`timepix-chip's pinned bytes need Node's zlib ${PINNED} (Node 24 of the outreach_talks env); this node ${process.version} has zlib ${process.versions.zlib} (put ~/micromamba/envs/outreach_talks/bin first on PATH, or SLIDEV_VISUALS_ANY_TOOLS=1)`);
}

// ---------------------------------------------------------------- the diagram half, compiled by Scienced
if (!flag('--skip-draft') || !existsSync(join(OUT, '.draft/scene.glb'))) {
  const SCIENCED = sciencedCheckout().dir;   // SLIDEV_VISUALS_SCIENCED, default ~/.cache/slidev-visuals/scienced-prod, at the pinned commit
  execFileSync('python3', [join(HERE, 'draft/make_draft.py'), join(OUT, '.draft', 'draft.json')], { env, stdio: ['ignore', 'pipe', 'inherit'] });
  const log = execFileSync('pnpm', ['-s', 'explainer:compile', join(OUT, '.draft', 'draft.json'), '--out', join(OUT, '.draft')], { cwd: SCIENCED, env }).toString();
  console.log(log.trim().split('\n').pop());
}

// ---------------------------------------------------------------- sizes (metres of scene; the module's own frame)
const K = 0.125;                                   // metres of scene to a millimetre of chip
const P = T.PITCH * K;                             // a pixel: 6.875 mm
const HM = T.HALF * K;                             // half the matrix: 0.88
const SH = (T.SENSOR / 2) * K;                     // half the sensor
const CW2 = (T.CHIP_W / 2) * K, CZ0 = T.CHIP_Z0 * K, CZ1 = T.CHIP_Z1 * K;
const BOARD_TOP = 0.12;
const CHIP_TOP = BOARD_TOP + T.CHIP_T * K;
const BUMP_D = 0.030 * K, GAP = T.GAP * K;         // a 30 um bump, squashed into the lecture's 20 um between the two chips
const S0 = CHIP_TOP + GAP, S1 = S0 + T.SENSOR_T * K;
const X = (i) => (i - T.N / 2) * P, Z = (j) => (j - T.N / 2) * P;   // a pixel boundary
const IC = 216, XC = X(IC);                        // the cut
const J0 = 150, HR = 3, HD = 3;                    // the clear pixels: rows J0-3..J0+3, three columns deep
const HZ0 = Z(J0 - HR), HZ1 = Z(J0 + HR + 1), HX0 = X(IC - HD);
const TPX = [0, 0, -0.1];                          // where the module stands in the world
const W = (p) => v3.add(p, TPX);
const PXC = [-6.6, 0, 0.4];                        // the magnified pixel (draft/make_draft.py: PX)
const SL = 0.2;                                    // the top of its slab

const g = new Gltf('outreach talks, slidev-addon-visuals timepix-chip/build.mjs (Scienced Explainer Studio for the diagram half)');
g.merge(readFileSync(join(OUT, '.draft/scene.glb')));
const NOSHADOW = { castShadow: false };
const TP = g.node({ name: 'tpx', t: TPX });

// ---------------------------------------------------------------- materials
const pbr = (name, rgb, metallic, roughness, more = {}) => g.material({ name, pbrMetallicRoughness: { baseColorFactor: [...rgb, 1], metallicFactor: metallic, roughnessFactor: roughness }, ...more });
const unlit = (name, rgba, more = {}) => g.material({
  name, pbrMetallicRoughness: { baseColorFactor: rgba.length === 4 ? rgba : [...rgba, 1], metallicFactor: 0, roughnessFactor: 1 },
  extensions: { KHR_materials_unlit: {} }, ...more,
});
const BLEND = { alphaMode: 'BLEND' };
const VERM = lin('#D2421A'), VERM_HOT = linRgb(1.0, 0.62, 0.42), COBALT = lin('#1746A2'), AZURE = linRgb(0.30, 0.56, 0.95);
const SKY = lin('#7FA6E8'), AMBER = lin('#E8A317'), PALE = linRgb(1.0, 0.95, 0.82), INK = lin('#141414');

// ---- textures: a pixel of the sensor's matrix, a pixel of the readout chip with its bump, each tiled 256 x 256
const tex = {};
{
  const n = 32, px = new Uint8Array(n * n * 4);
  // the sensor's pixel as the lecture draws it: a pad and the gap round it
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const e = Math.min(x, n - 1 - x, y, n - 1 - y), pad = e >= 2;
    const c = pad ? [34, 44, 60] : [9, 12, 18];
    px.set([...c, 255], (y * n + x) * 4);
  }
  tex.sensor = g.texturePng(encodePng(n, n, px), 'sensor_pixel', 'repeat');
}
{
  const n = 128, px = new Uint8Array(n * n * 4), R = (BUMP_D / P) * n / 2 * 1.08;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const e = Math.min(x, n - 1 - x, y, n - 1 - y);
    let c = e < 4 ? [96, 108, 128] : [22, 26, 34];                    // the cell and the line round it
    const dx = x + 0.5 - n / 2, dy = y + 0.5 - n / 2, r = Math.hypot(dx, dy);
    if (r < R + 5) c = [72, 62, 44];                                   // the pad under the bump
    if (r < R) {                                                       // the bump, lit from the upper left
      const h = Math.max(0, 1 - Math.hypot(dx + R * 0.3, dy + R * 0.3) / (R * 1.25));
      c = [Math.round(128 + 110 * h), Math.round(92 + 100 * h), Math.round(38 + 80 * h)];
    }
    px.set([...c, 255], (y * n + x) * 4);
  }
  tex.chip = g.texturePng(encodePng(n, n, px), 'readout_pixel', 'repeat');
}
const textured = (name, texture, metallic, roughness) => g.material({ name, pbrMetallicRoughness: { baseColorTexture: { index: texture }, metallicFactor: metallic, roughnessFactor: roughness } });

const M = {
  board: pbr('carrier_board', lin('#1E5148'), 0, 0.55),
  gold: pbr('gold_pad', [0.62, 0.42, 0.13], 1, 0.3),
  wire: pbr('bond_wire', [0.72, 0.52, 0.2], 1, 0.28),
  trace: pbr('trace', lin('#2F7D6C'), 0, 0.5),
  housing: pbr('connector_housing', [0.02, 0.024, 0.03], 0, 0.5),
  steel: pbr('connector_shell', [0.55, 0.57, 0.6], 1, 0.35),
  chip: pbr('readout_silicon', [0.022, 0.026, 0.036], 0.35, 0.3),
  chipTop: textured('readout_matrix', tex.chip, 0, 0.5),
  chipBlock: pbr('readout_periphery', [0.05, 0.062, 0.085], 0.5, 0.35),
  sensorTop: textured('sensor_matrix', tex.sensor, 0.6, 0.26),
  sensor: pbr('sensor_silicon', [0.03, 0.038, 0.052], 0.6, 0.26),
  guard: pbr('guard_ring', [0.2, 0.24, 0.3], 0.9, 0.3),
  cut: g.material({ name: 'cut_face', pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: 0.7 } }),
  implant: pbr('pixel_implant', [0.36, 0.42, 0.5], 0.8, 0.35),
  bump: pbr('bump_bond', [0.58, 0.37, 0.11], 1, 0.3),
  ink: unlit('mark', [...INK, 1]),
  markLight: unlit('mark_light', [...linRgb(0.96, 0.95, 0.9), 1]),
  glass: unlit('sensor_clear', [1, 1, 1, 1], BLEND),
  glow: unlit('glow', [1, 1, 1, 1], BLEND),
  hits: unlit('hit_pixels', [1, 1, 1, 1], BLEND),
  lit: unlit('lit_pixel', [...linRgb(1.0, 0.72, 0.2), 1]),
  slab: pbr('pixel_silicon', [0.03, 0.036, 0.05], 0.3, 0.4),
  block: pbr('circuit_block', lin('#BDB8AA'), 0, 0.6),
  copper: pbr('copper_trace', [0.45, 0.14, 0.04], 1, 0.35),
  bitOff: pbr('counter_bit', [0.08, 0.09, 0.11], 0, 0.5),
};

// ---------------------------------------------------------------- shapes this model adds to the Geo
// a flat quad facing +y, with texture coordinates in pixels of the matrix when `uv`
function top(geo, x0, x1, z0, z1, y, { uv = false, col } = {}) {
  const pts = [[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]];
  const i0 = geo.count;
  for (const p of pts) geo.vert(p, [0, 1, 0], col, uv ? [(p[0] + HM) / P, (p[2] + HM) / P] : null);
  geo.I.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
  return geo;
}
// the top of a slab of the sensor or the chip: the matrix part textured (into `mat`), the rest plain (into `rim`)
function matrixTop(mat, rim, x0, x1, z0, z1, y) {
  const mx0 = Math.max(x0, -HM), mx1 = Math.min(x1, HM), mz0 = Math.max(z0, -HM), mz1 = Math.min(z1, HM);
  if (mx0 >= mx1 || mz0 >= mz1) { top(rim, x0, x1, z0, z1, y); return; }
  top(mat, mx0, mx1, mz0, mz1, y, { uv: true });
  if (x0 < mx0) top(rim, x0, mx0, z0, z1, y);
  if (mx1 < x1) top(rim, mx1, x1, z0, z1, y);
  if (z0 < mz0) top(rim, mx0, mx1, z0, mz0, y);
  if (mz1 < z1) top(rim, mx0, mx1, mz1, z1, y);
}
// the upright faces of a box; col: rgba or a function of the corner
function walls(geo, x0, x1, z0, z1, y0, y1, faces, col) {
  const F = {
    '+x': [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], '-x': [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]],
    '+z': [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], '-z': [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]],
  };
  for (const f of faces) geo.poly(F[f], typeof col === 'function' ? F[f].map(col) : col);
  return geo;
}
// Turn every triangle added since vertex `i0` / index `k0` to face the way its vertices' normals point.
function faceOut(geo, k0) {
  const I = geo.I, Pp = geo.P, N = geo.N, at = (a, i) => [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]];
  for (let k = k0; k < I.length; k += 3) {
    const [a, b, c] = [I[k], I[k + 1], I[k + 2]];
    const n = v3.cross(v3.sub(at(Pp, b), at(Pp, a)), v3.sub(at(Pp, c), at(Pp, a)));
    const m = v3.add(v3.add(at(N, a), at(N, b)), at(N, c));
    if (v3.dot(n, m) < 0) { I[k + 1] = c; I[k + 2] = b; }
  }
  return geo;
}
// a tube along a path of points: `sides` round, its ends closed with a point
function tube(geo, pts, r, sides = 5, col) {
  const n = pts.length, i0 = geo.count, k0 = geo.I.length;
  let up = [0, 1, 0];
  for (let k = 0; k < n; k++) {
    const d = v3.norm(v3.sub(pts[Math.min(n - 1, k + 1)], pts[Math.max(0, k - 1)]));
    if (Math.abs(v3.dot(d, up)) > 0.95) up = [1, 0, 0];
    const a = v3.norm(v3.cross(d, up)), b = v3.cross(d, a);
    up = b;
    for (let s = 0; s < sides; s++) {
      const th = (s / sides) * TAU, nn = v3.add(v3.mul(a, Math.cos(th)), v3.mul(b, Math.sin(th)));
      geo.vert(v3.add(pts[k], v3.mul(nn, r)), nn, col);
    }
  }
  for (let k = 0; k < n - 1; k++) for (let s = 0; s < sides; s++) {
    const a = i0 + k * sides + s, b = i0 + k * sides + (s + 1) % sides;
    geo.I.push(a, b, a + sides, b, b + sides, a + sides);
  }
  return faceOut(geo, k0);
}
// a flat strip on a surface (a trace): a path in x-z at height y, `w` wide, `h` thick
function strip(geo, pts, w, y, h = 0.003) {
  for (let k = 0; k < pts.length - 1; k++) {
    const a = pts[k], b = pts[k + 1], d = v3.norm([b[0] - a[0], 0, b[1] - a[1]]), n = [-d[2] * w / 2, 0, d[0] * w / 2];
    const q = [[a[0] + n[0], a[1] + n[2]], [b[0] + n[0], b[1] + n[2]], [b[0] - n[0], b[1] - n[2]], [a[0] - n[0], a[1] - n[2]]];
    const i0 = geo.count, k0 = geo.I.length;
    for (const c of q) geo.vert([c[0], y + h, c[1]], [0, 1, 0]);
    geo.I.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
    faceOut(geo, k0);
  }
  return geo;
}
// a prism: a convex polygon in x-z, from y0 to y1 (its top and its sides)
function prism(geo, poly, y0, y1, col) {
  const cx = poly.reduce((a, p) => a + p[0], 0) / poly.length, cz = poly.reduce((a, p) => a + p[1], 0) / poly.length;
  const facing = (pts, out) => { const n = v3.cross(v3.sub(pts[1], pts[0]), v3.sub(pts[2], pts[0])); geo.poly(v3.dot(n, out) < 0 ? pts.slice().reverse() : pts, col); };
  facing(poly.map(([x, z]) => [x, y1, z]), [0, 1, 0]);
  for (let k = 0; k < poly.length; k++) {
    const a = poly[k], b = poly[(k + 1) % poly.length];
    facing([[a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]], [b[0], y0, b[1]]], [(a[0] + b[0]) / 2 - cx, 0, (a[1] + b[1]) / 2 - cz]);
  }
  return geo;
}
const yUp = quat.axis([1, 0, 0], -Math.PI / 2);     // turns a Geo made round +z to stand on +y
const mesh = (name, geo, material, o = {}) => g.mesh(name, [{ geo: geo.out(o), material }]);
const empty = (name, parent, t) => g.node({ name, parent, t });

// ---------------------------------------------------------------- the carrier board
{
  const BZ = 0.45, BW = 3.0, BL = 3.4, e = 0.012;
  const board = new Geo().chamferBox([0, BOARD_TOP / 2, BZ], [BW, BOARD_TOP, BL], e);
  // four mounting holes: a plated ring and a dark hole
  const ring = new Geo(), hole = new Geo();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const c = [sx * (BW / 2 - 0.2), BOARD_TOP + 0.0015, BZ + sz * (BL / 2 - 0.2)];
    ring.merge(new Geo().annulus(0.06, 0.1, 0, 28).rotate(yUp).translate(c));
    hole.merge(new Geo().disc(0.06, 0, 28).rotate(yUp).translate(v3.add(c, [0, 0.0004, 0])));
  }
  // the pads the wire bonds land on, and a pad for the sensor's bias wire
  const pads = new Geo();
  for (let i = 0; i < T.WIRES; i++) {
    const w = T.wire(i, 0, 0);
    top(pads, w.x1 * K - T.PAD[0] * K / 2, w.x1 * K + T.PAD[0] * K / 2, T.PAD_BOARD_Z * K - T.PAD[1] * K / 2, T.PAD_BOARD_Z * K + T.PAD[1] * K / 2, BOARD_TOP + 0.0015);
  }
  top(pads, 1.14, 1.26, -0.94, -0.82, BOARD_TOP + 0.0015);
  // traces from the bond pads to the connector, in bundles
  const traces = new Geo(), zp = T.PAD_BOARD_Z * K + 0.012, CONN_Z = 1.86;
  const NT = 36;
  for (let k = 0; k < NT; k++) {
    const u = k / (NT - 1) - 0.5, x0 = u * 2 * T.WIRE_X * K * 1.04, x1 = u * 1.02;
    strip(traces, [[x0, zp], [x0, zp + 0.07 + 0.12 * Math.abs(u)], [x1, CONN_Z - 0.26 + 0.1 * Math.abs(u)], [x1, CONN_Z - 0.1]], 0.012, BOARD_TOP, 0.0012);
  }
  // the connector: a housing, a steel shell and its pins
  const housing = new Geo().chamferBox([0, BOARD_TOP + 0.085, CONN_Z + 0.06], [1.24, 0.17, 0.3], 0.012);
  const shell = new Geo().chamferBox([0, BOARD_TOP + 0.1, CONN_Z + 0.19], [1.3, 0.2, 0.1], 0.01);
  const pins = new Geo();
  for (let k = 0; k < NT; k++) { const x = (k / (NT - 1) - 0.5) * 1.02; pins.box([x, BOARD_TOP + 0.012, CONN_Z - 0.1], [0.012, 0.024, 0.05]); }
  g.node({
    name: 'board', parent: TP, mesh: g.mesh('carrier_board', [
      { geo: board.out(), material: M.board }, { geo: ring.out(), material: M.gold }, { geo: hole.out(), material: M.housing },
      { geo: pads.out(), material: M.gold }, { geo: traces.out(), material: M.trace }, { geo: housing.out(), material: M.housing },
      { geo: shell.out(), material: M.steel }, { geo: pins.out(), material: M.gold },
    ]),
  });
  // 14 millimetres: a mark beside the matrix
  const DX = -1.16, y = BOARD_TOP + 0.004, dim = new Geo();
  dim.box([DX, y, 0], [0.012, 0.006, 2 * HM]).box([DX, y, -HM], [0.12, 0.006, 0.012]).box([DX, y, HM], [0.12, 0.006, 0.012]);
  g.node({ name: 'dim_14', parent: TP, mesh: mesh('dim_14', dim, M.ink, { unlit: true }), extras: NOSHADOW });
  empty('label_dim14', TP, [DX, BOARD_TOP + 0.03, 0.1]);
  empty('label_connector', TP, [0.3, BOARD_TOP + 0.22, CONN_Z + 0.1]);
}

// ---------------------------------------------------------------- the readout chip, with its periphery and wire bonds
const LAYERS = 0.003;                                // the pixels' electronics at the chip's top, as the cut shows them
const cutShade = (y0, y1, a, b) => (p) => { const k = (p[1] - y0) / (y1 - y0); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, 1]; };
function chipPart(name, parent, x0, x1, faces, cutFace) {
  const mat = new Geo(), rim = new Geo(), side = new Geo(), pads = new Geo(), blocks = new Geo(), cut = new Geo(), wires = new Geo();
  matrixTop(mat, rim, x0, x1, CZ0, CZ1, CHIP_TOP);
  walls(side, x0, x1, CZ0, CZ1, BOARD_TOP, CHIP_TOP, faces);
  // the cut: silicon, and at the top the thin layers of the pixels' electronics
  if (cutFace) {
    walls(cut, x0, x1, CZ0, CZ1, BOARD_TOP, CHIP_TOP - LAYERS, ['+x'], cutShade(BOARD_TOP, CHIP_TOP, [0.05, 0.06, 0.075], [0.11, 0.13, 0.16]));
    walls(cut, x0, x1, CZ0, CZ1, CHIP_TOP - LAYERS, CHIP_TOP, ['+x'], [0.2, 0.13, 0.07, 1]);
  }
  for (let i = 0; i < T.WIRES; i++) {
    const w = T.wire(i, CHIP_TOP / K, BOARD_TOP / K, 6), xa = w.x0 * K;
    if (xa < x0 || xa >= x1) continue;
    top(pads, xa - T.PAD[0] * K / 2, xa + T.PAD[0] * K / 2, T.PAD_CHIP_Z * K - T.PAD[1] * K / 2, T.PAD_CHIP_Z * K + T.PAD[1] * K / 2, CHIP_TOP + 0.0012);
    tube(wires, w.pts.map((p) => [p[0] * K, p[1] * K, p[2] * K]), 0.0026, 4);
  }
  // the periphery's blocks (its converters and readout logic), as a real chip shows them: a few plain rectangles
  for (const [a, b, c, d] of [[-0.86, -0.42, 0.9, 1.04], [-0.38, 0.1, 0.9, 1.04], [0.14, 0.5, 0.9, 1.04], [0.54, 0.86, 0.9, 1.04], [-0.86, 0.86, 1.06, 1.085]]) {
    const xa = Math.max(a, x0), xb = Math.min(b, x1);
    if (xa < xb) top(blocks, xa, xb, c, d, CHIP_TOP + 0.0008);
  }
  const prims = [{ geo: mat.out(), material: M.chipTop }, { geo: rim.out(), material: M.chip }, { geo: side.out(), material: M.chip }];
  if (pads.count) prims.push({ geo: pads.out(), material: M.gold }, { geo: wires.out(), material: M.wire });
  if (blocks.count) prims.push({ geo: blocks.out(), material: M.chipBlock });
  if (cutFace) prims.push({ geo: cut.out(), material: M.cut });
  return g.node({ name, parent, mesh: g.mesh(name, prims) });
}
chipPart('chip_main', TP, -CW2, XC, ['-x', '+z', '-z'], true);
const SLICE = g.node({ name: 'slice', parent: TP });
chipPart('chip_slice', SLICE, XC, CW2, ['+x', '+z', '-z'], false);
empty('label_chip', TP, [-0.55, CHIP_TOP + 0.02, 0.98]);
empty('label_bonds', TP, [0.1, CHIP_TOP + 0.05, T.PAD_CHIP_Z * K + 0.07]);
empty('label_chip_matrix', TP, [-0.3, CHIP_TOP + 0.01, 0.55]);
empty('label_bumps', TP, [0.35, CHIP_TOP + 0.01, 0.1]);
empty('label_matrix', TP, [X(203), CHIP_TOP + 0.002, Z(146)]);

// ---------------------------------------------------------------- the sensor
// `sensor` (and `sensor_slice`, in step with it) is what the lift clips move.
const CUT_LO = [0.17, 0.23, 0.32], CUT_HI = [0.26, 0.33, 0.44], IN_LO = [0.075, 0.1, 0.15], IN_HI = [0.12, 0.16, 0.23];
const SENSOR = g.node({ name: 'sensor', parent: TP, extras: NOSHADOW });
function sensorPart(name, parent, rects, sideFaces, cutFace) {
  const mat = new Geo(), rim = new Geo(), side = new Geo(), ring = new Geo(), cut = new Geo();
  for (const [x0, x1, z0, z1] of rects) matrixTop(mat, rim, x0, x1, z0, z1, S1);
  for (const [x0, x1, z0, z1, faces] of sideFaces) walls(side, x0, x1, z0, z1, S0, S1, faces);
  // the guard ring: two lines round the matrix, clipped to this part
  const [xa, xb] = [Math.min(...rects.map((r) => r[0])), Math.max(...rects.map((r) => r[1]))];
  for (const d of T.GUARD) {
    const r = HM + d * K, w = 0.004, y = S1 + 0.0006;
    for (const [a, b, c, e] of [[-r, r, -r - w, -r + w], [-r, r, r - w, r + w], [-r - w, -r + w, -r, r], [r - w, r + w, -r, r]]) {
      const x0 = Math.max(a, xa), x1 = Math.min(b, xb);
      if (x0 < x1) top(ring, x0, x1, c, e, y);
    }
  }
  if (cutFace) for (const [x0, x1, z0, z1, faces, a, b] of cutFace) walls(cut, x0, x1, z0, z1, S0, S1, faces, cutShade(S0, S1, a, b));
  const prims = [{ geo: mat.out(), material: M.sensorTop }, { geo: rim.out(), material: M.sensor }, { geo: side.out(), material: M.sensor }];
  if (ring.count) prims.push({ geo: ring.out(), material: M.guard });
  if (cut.count) prims.push({ geo: cut.out(), material: M.cut });
  return g.node({ name, parent, mesh: g.mesh(name, prims), extras: NOSHADOW });
}
sensorPart('sensor_main', SENSOR,
  [[-SH, HX0, -SH, SH], [HX0, XC, -SH, SH]],                                  // its top is whole: the clear pixels keep their back contact
  [[-SH, XC, -SH, SH, ['-x', '+z', '-z']]],
  [[HX0, XC, -SH, HZ0, ['+x'], CUT_LO, CUT_HI], [HX0, XC, HZ1, SH, ['+x'], CUT_LO, CUT_HI],   // the cut's face, but for the clear pixels,
    [-SH, HX0, HZ0, HZ1, ['+x'], IN_LO, IN_HI], [HX0, XC, -SH, HZ0, ['+z'], IN_LO, IN_HI], [HX0, XC, HZ1, SH, ['-z'], IN_LO, IN_HI]]);   // and the silicon round them, seen through them
const SENSOR_SLICE = g.node({ name: 'sensor_slice', parent: SLICE, extras: NOSHADOW });
sensorPart('sensor_slice_mesh', SENSOR_SLICE, [[XC, SH, -SH, SH]], [[XC, SH, -SH, SH, ['+x', '+z', '-z']]], null);
empty('label_sensor', SENSOR, [-0.25, S1 + 0.01, -0.3]);
empty('label_sensor_up', SENSOR, [0.2, S1 + 0.01, 0.75]);
{
  // the wire that brings the bias voltage to the sensor's back
  const arc = [];
  for (let k = 0; k <= 12; k++) { const u = k / 12; arc.push([1.2 - 0.31 * u, BOARD_TOP + (S1 + 0.003 - BOARD_TOP) * u + 0.2 * 4 * u * (1 - u) * (1 - 0.35 * u), -0.88 + 0.05 * u]); }
  const wire = tube(new Geo(), arc, 0.006, 6);
  const pad = top(new Geo(), 0.86, 0.92, -0.86, -0.8, S1 + 0.0012);
  g.node({ name: 'bias', parent: TP, mesh: g.mesh('bias_wire', [{ geo: wire.out(), material: M.housing }, { geo: pad.out(), material: M.gold }]), extras: NOSHADOW });
}

// the lift: 0 on the chip, UP above it, AWAY out of the frame
const UP = 0.4, AWAY = 2.2;
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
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
{
  const rise = (clip, from, to, t0, dur) => {
    const keys = [[0, 0, from, 0], [t0, 0, from, 0]];
    for (let k = 1; k <= 10; k++) keys.push([t0 + dur * k / 10, 0, from + (to - from) * ease(k / 10), 0]);
    keys.push([3600, 0, to, 0]);
    for (const n of ['sensor', 'sensor_slice']) track(clip, n, 'translation', keys);
  };
  rise('sensor_lifts', 0, UP, 0.7, 2.2);
  rise('sensor_away', UP, AWAY, 0.05, 1.1);
}

// ---------------------------------------------------------------- bump bonds
const bumpGeo = (seg, rings) => new Geo().sphere([0, 0, 0], BUMP_D / 2, seg, rings).transform((p) => [p[0], p[1] * (GAP / BUMP_D), p[2]], (n) => v3.norm([n[0], n[1] * (BUMP_D / GAP), n[2]]));
const f32 = (a) => Float32Array.from(a);
const bumpAt = (i, j) => [X(i) + P / 2, CHIP_TOP + GAP / 2, Z(j) + P / 2];
{
  // where the sensor is lifted and the reader looks at the pixels: 55 micrometres, one pixel's width, marked on
  // the chip between two rows of bumps (the bumps there are the chip's texture: a bump painted on every pixel)
  const MARKS = g.node({ name: 'pixel_marks', parent: TP, extras: NOSHADOW });
  const zc = Z(151), x0 = X(205), y = CHIP_TOP + 0.0007, dim = new Geo();
  dim.box([x0 + P / 2, y, zc], [P, 0.0008, 0.0011]).box([x0, y, zc], [0.0011, 0.0008, 0.0042]).box([x0 + P, y, zc], [0.0011, 0.0008, 0.0042]);
  g.node({ name: 'dim_55', parent: MARKS, mesh: mesh('dim_55', dim, M.markLight, { unlit: true }), extras: NOSHADOW });
  empty('label_px55', MARKS, [x0 + P / 2, CHIP_TOP + 0.002, zc]);
  empty('label_bump_one', MARKS, [bumpAt(207, 152)[0], CHIP_TOP + 0.001, bumpAt(207, 152)[2]]);
}
const CUT = g.node({ name: 'cutaway', parent: TP, extras: NOSHADOW });
{
  // along the cut: the row of bumps under the sensor's edge, and under the clear pixels every bump in full
  const far = [], near = new Geo(), fine = bumpGeo(14, 8);
  for (let j = 0; j < T.N; j++) for (const i of [IC - 1, IC - 2]) {
    const hero = j >= J0 - 9 && j <= J0 + 9;
    if (!hero) { if (i === IC - 1) far.push(...bumpAt(i, j)); continue; }
    near.merge(new Geo().merge(fine).translate(bumpAt(i, j)));
  }
  for (let j = J0 - HR; j <= J0 + HR; j++) near.merge(new Geo().merge(fine).translate(bumpAt(IC - 3, j)));
  g.node({ name: 'bumps_row', parent: CUT, mesh: mesh('bump_far', bumpGeo(8, 4), M.bump), extras: NOSHADOW, instances: { translation: f32(far) } });
  g.node({ name: 'bumps_hero', parent: CUT, mesh: mesh('bump_near', near, M.bump), extras: NOSHADOW });
}

// ---------------------------------------------------------------- the clear pixels at the cut
const XQ = XC - P / 2;                              // the particle's plane: the middle of the first column
{
  // the sensor there as clear silicon: faces tinted, edges brighter, nothing on top (the back contact is the sensor's own top)
  const e = 0.0002;
  const face = (p) => {
    const onX = Math.abs(p[0] - XC) < 0.001, k = (p[1] - S0) / (S1 - S0);
    return onX ? [...linRgb(0.62 + 0.2 * k, 0.76 + 0.14 * k, 0.95), 0.2] : [...linRgb(0.5, 0.64, 0.86), 0.26];
  };
  const glass = new Geo();
  walls(glass, HX0 + e, XC - e, HZ0 + e, HZ1 - e, S0 + e, S1 - e, ['+x'], face);
  // the pixels' boundaries inside it, faint, and its edges
  const lines = new Geo(), lc = [...linRgb(0.86, 0.93, 1.0), 0.5], w = 0.00016;
  for (let j = J0 - HR; j <= J0 + HR + 1; j++) lines.box([XC - e, (S0 + S1) / 2, Z(j)], [w, S1 - S0, w * 2], j === J0 - HR || j === J0 + HR + 1 ? [...linRgb(0.92, 0.97, 1.0), 0.95] : lc);
  for (const y of [S0 + w, S1 - w]) lines.box([XC - e, y, (HZ0 + HZ1) / 2], [w, w * 2, HZ1 - HZ0], [...linRgb(0.92, 0.97, 1.0), 0.95]);
  glass.merge(lines);
  g.node({ name: 'hero_glass', parent: SENSOR, mesh: mesh('sensor_clear', glass, M.glass, { unlit: true }), extras: NOSHADOW });
  // each pixel's implant and pad on the sensor's underside, and its pad on the chip
  const imp = new Geo(), ubm = new Geo();
  for (let j = J0 - HR; j <= J0 + HR; j++) for (let i = IC - HD; i < IC; i++) {
    const [x, , z] = bumpAt(i, j);
    imp.chamferBox([x, S0 + 0.0005, z], [P * 0.8, 0.001, P * 0.8], 0.0003);
    ubm.box([x, CHIP_TOP + 0.0002, z], [BUMP_D * 1.25, 0.0004, BUMP_D * 1.25]);
  }
  g.node({ name: 'hero_pixels', parent: SENSOR, mesh: g.mesh('sensor_pixels', [{ geo: imp.out(), material: M.implant }]), extras: NOSHADOW });
  g.node({ name: 'hero_pads', parent: CUT, mesh: g.mesh('chip_pads', [{ geo: ubm.out(), material: M.gold }]), extras: NOSHADOW });
  // 300 micrometres: the sensor's thickness, marked beside the clear pixels
  const zd = HZ1 + 0.006, xd = XC + 0.0004, dim = new Geo();
  dim.box([xd, (S0 + S1) / 2, zd], [0.0006, S1 - S0, 0.0006]).box([xd, S0, zd], [0.0006, 0.0006, 0.004]).box([xd, S1, zd], [0.0006, 0.0006, 0.004]);
  g.node({ name: 'dim_300', parent: TP, mesh: mesh('dim_300', dim, M.ink, { unlit: true }), extras: NOSHADOW });
  empty('label_300', 'dim_300', [xd, S1 - 0.006, zd + 0.002]);
  empty('label_cut_sensor', CUT, [XC, S1 - 0.004, HZ0 - 0.03]);
  empty('label_cut_chip', CUT, [XC, CHIP_TOP - 0.02, HZ0 - 0.02]);
  empty('label_back', CUT, [XC - 0.003, S1 + 0.0005, Z(J0 - 2)]);
  empty('label_spx', CUT, [XC, S0 + 0.0012, Z(J0 - 2) + P / 2]);
  empty('label_bump', CUT, [XC, CHIP_TOP + GAP / 2, Z(J0 + 2) + P / 2]);
  empty('label_rpx', CUT, [XC, CHIP_TOP - 0.003, Z(J0 - 3) + P / 2]);
}

// ---------------------------------------------------------------- the particle, its charge, the signal
// One clip, `crossing` (4.6 s), for the three steps that show it: the particle crosses at T_IN..T_OUT, the
// charge drifts, the pixels answer, then the picture clears. One clip and not three, because Scienced leaves
// a clip that is already playing where it is when the next step plays it too: three clips would start at
// three different moments as the reader steps on, and the charge would no longer follow the particle. Each
// step shows its share through the toggles `particle`, `charge` and `signal`.
const LOOP = 4.6, T_IN = 0.55, T_OUT = 0.95;
// a bead that glows; a particle or a photon: a bright head and a trail behind it (along -x, turned into its flight)
const beadMesh = (name, rgb, o) => mesh(name, new Geo().glow([0, 0, 0], 1, rgb, { shells: 4, core: 1, edge: 0.16, white: 0.75, seg: 10, rings: 6, ...o }), M.glow, { unlit: true });
const flyer = (name, rgb, hot, tail = 26) => {
  const geo = new Geo().tubeX(-tail, 0, 0.04, 0.42, 8, [...rgb, 0], [...hot, 0.9]);
  for (const [r, c, a] of [[1, rgb, 0.4], [0.72, hot, 0.7], [0.46, hot, 0.95], [0.26, PALE, 1]]) geo.sphere([0, 0, 0], r, 12, 6, [...c, a]);
  return mesh(name, geo, M.glow, { unlit: true });
};
const MESH = {
  particle: flyer('particle', VERM, VERM_HOT),
  hole: beadMesh('charge_bead', COBALT, { white: 0.55 }),
  electron: beadMesh('electron_bead', SKY, { white: 0.5, core: 0.9 }),
  signal: beadMesh('signal_bead', AMBER, { white: 0.6 }),
  blue: beadMesh('charge_in', AZURE, { white: 0.6 }),
};
const fly = (name, parent, at, dir) => g.node({ name, parent, t: at, r: quat.fromX(v3.norm(dir)), s: 0, mesh: MESH.particle, extras: NOSHADOW });
const A_TOP = [XQ, S1, Z(J0 - 1) + 0.16 * P], B_BOT = [XQ, S0, Z(J0 + 1) + 0.84 * P];
const DIR = v3.norm(v3.sub(B_BOT, A_TOP));
const along = (y) => v3.add(A_TOP, v3.mul(DIR, (y - S1) / DIR[1]));
{
  const part = g.node({ name: 'particle', parent: TP, extras: NOSHADOW });
  // It goes on through the bump bonds, the readout chip and the board. Inside the sensor it is seen through the
  // clear pixels; below, where the chip is solid, its line and its head are drawn on the cut's face.
  const onFace = (y) => { const p = along(y); return [XC + 0.0005, p[1], p[2]]; };
  const from = along(S1 + 0.16), out = onFace(BOARD_TOP + 0.002);
  const path = tube(new Geo(), [along(S1 + 0.2), along(S0)], 0.0003, 5, [...VERM, 0.6]);
  tube(path, [onFace(S0), out], 0.0003, 5, [...VERM, 0.6]);
  g.node({ name: 'particle_path', parent: part, mesh: mesh('particle_path', path, M.glow, { unlit: true }), extras: NOSHADOW });
  fly('particle_head', part, from, DIR);
  const SIZE = 0.003, t0 = T_IN - 0.4, T_END = T_OUT + (T_OUT - T_IN) * (S0 - BOARD_TOP) / (S1 - S0);
  track('crossing', 'particle_head', 'translation', [[0, ...from], [t0, ...from], [T_IN, ...A_TOP], [T_OUT, ...B_BOT], [T_OUT + 0.002, ...onFace(S0)], [T_END, ...out], [LOOP, ...out]]);
  onOff('crossing', 'particle_head', [[t0, T_END]], LOOP, SIZE);
  empty('label_particle', part, v3.add(along(S1 + 0.022), [0.001, 0, 0]));
}
const HIT_ROWS = [J0 - 1, J0, J0 + 1];
{
  // the charge: holes (cobalt) down to the pixels, electrons (sky) up to the back; a little sideways as they go
  const ch = g.node({ name: 'charge', parent: TP, extras: NOSHADOW });
  const rnd = T.mulberry32(1997);
  const NH = 21, NE = 10, R_H = 0.0019, R_E = 0.0015;
  let lastArrive = 0;
  const arrive = {};
  for (let k = 0; k < NH + NE; k++) {
    const hole = k < NH, f = hole ? (k + 0.5) / NH : (k - NH + 0.5) / NE;
    const born = along(S1 - (0.04 + 0.92 * f) * (S1 - S0)), tb = T_IN + (T_OUT - T_IN) * (0.04 + 0.92 * f) + 0.03;
    const name = `${hole ? 'q' : 'e'}_${hole ? k : k - NH}`;
    g.node({ name, parent: ch, t: born, s: 0, mesh: hole ? MESH.hole : MESH.electron, extras: NOSHADOW });
    const yEnd = hole ? S0 + 0.0011 + R_H : S1 - R_E - 0.0004;
    const dist = Math.abs(born[1] - yEnd), dur = 0.5 + 1.75 * dist / (S1 - S0) * (hole ? 1 : 0.7);
    const dz = (rnd() - 0.5) * 0.0022 * Math.sqrt(dist / (S1 - S0)), dx = (rnd() - 0.5) * 0.0016 * Math.sqrt(dist / (S1 - S0));
    // a hole lands on the pixel under it, never on the gap between two
    let zEnd = born[2] + dz;
    if (hole) { const j = Math.floor(zEnd / P + T.N / 2), c = Z(j) + P / 2; zEnd = c + Math.max(-P * 0.36, Math.min(P * 0.36, zEnd - c)); arrive[j] = Math.min(arrive[j] ?? 9, tb + dur); }
    const end = [born[0] + dx, yEnd, zEnd], hold = 0.18;
    const keys = [[0, ...born], [tb + hold, ...born]];
    for (let s = 1; s <= 4; s++) { const u = s / 4, e = u * u * (3 - 2 * u) * 0.35 + u * 0.65; keys.push([tb + hold + dur * u, ...v3.lerp(born, end, e)]); }
    keys.push([LOOP, ...end]);
    track('crossing', name, 'translation', keys);
    const size = hole ? R_H : R_E;
    track('crossing', name, 'scale', [[0, 0, 0, 0], [tb, 0, 0, 0], [tb + 0.06, size, size, size], [tb + hold + dur - 0.05, size, size, size], [tb + hold + dur + 0.08, 0, 0, 0], [LOOP, 0, 0, 0]]);
    if (hole) lastArrive = Math.max(lastArrive, tb + hold + dur);
  }
  // the pixels that collected charge: their implants lit from the first hole's arrival to the loop's end
  HIT_ROWS.forEach((j, k) => {
    const [x, , z] = bumpAt(IC - 1, j);
    g.node({ name: `hit_${k}`, parent: ch, t: [x, S0 + 0.00056, z], s: 0, extras: NOSHADOW, mesh: mesh(`hit_${k}`, new Geo().chamferBox([0, 0, 0], [P * 0.84, 0.0013, P * 0.84], 0.0003), M.lit, { unlit: true }) });
    onOff('crossing', `hit_${k}`, [[(arrive[j] ?? lastArrive) + 0.18, LOOP - 0.25]], LOOP);
  });
  empty('label_holes', 'q_12', [0, 0, 0]);          // each label rides one of the carriers it names
  empty('label_electrons', 'e_5', [0, 0, 0]);
  empty('label_hit', ch, [XC, S0 + 0.0014, Z(J0 + 1) + P / 2]);
  // ---- the signal: through each hit pixel's bump into the readout pixel under it
  const sig = g.node({ name: 'signal', parent: TP, extras: NOSHADOW });
  HIT_ROWS.forEach((j, k) => {
    const [x, y, z] = bumpAt(IC - 1, j), t0 = (arrive[j] ?? lastArrive) + 0.3;
    // the bump swells as the charge passes
    g.node({ name: `sig_bump_${k}`, parent: sig, t: [x, y, z], mesh: mesh(`sig_bump_${k}`, bumpGeo(14, 8), M.bump), extras: NOSHADOW });
    const keys = [[0, 1, 1, 1], [t0, 1, 1, 1]];
    for (let s = 1; s <= 8; s++) { const u = s / 8, v = 1 + 0.34 * Math.sin(u * Math.PI) ** 2; keys.push([t0 + 0.7 * u, v, 1, v]); }
    keys.push([LOOP, 1, 1, 1]);
    track('crossing', `sig_bump_${k}`, 'scale', keys);
    // a bead of signal from the sensor's pixel down through the bump into the chip
    const a = [XC + 0.0003, S0 + 0.0004, z], b = [XC + 0.0003, CHIP_TOP - LAYERS / 2, z];
    g.node({ name: `sig_bead_${k}`, parent: sig, t: a, s: 0, mesh: MESH.signal, extras: NOSHADOW });
    track('crossing', `sig_bead_${k}`, 'translation', [[0, ...a], [t0, ...a], [t0 + 0.7, ...b], [LOOP, ...b]]);
    onOff('crossing', `sig_bead_${k}`, [[t0, t0 + 0.74]], LOOP, 0.00085);
    // the readout pixel answers: its strip of electronics, at the cut, lit
    g.node({ name: `cell_${k}`, parent: sig, t: [XC + 0.00012, CHIP_TOP - LAYERS / 2, z], s: 0, extras: NOSHADOW, mesh: mesh(`cell_${k}`, new Geo().box([0, 0, 0], [0.0002, LAYERS, P * 0.9]), M.lit, { unlit: true }) });
    onOff('crossing', `cell_${k}`, [[t0 + 0.7, LOOP - 0.25]], LOOP);
  });
}

// ---------------------------------------------------------------- the magnified pixel: one readout pixel's circuit, as a diagram
{
  const px = g.node({ name: 'pxcell', t: PXC });
  const slab = new Geo().chamferBox([0, SL / 2, -0.2], [3.9, SL, 2.9], 0.02).chamferBox([2.42, SL / 2, 0], [0.96, SL, 0.5], 0.02);
  const y = SL;
  // the bump bond on its pad
  const pad = prism(new Geo(), Array.from({ length: 8 }, (_, k) => { const a = -(k + 0.5) / 8 * TAU; return [-1.5 + 0.44 * Math.cos(a), 0.44 * Math.sin(a)]; }), y, y + 0.02);
  const bump = new Geo().sphere([-1.5, y + 0.02 + 0.2, 0], 0.3, 28, 14).transform((p) => [p[0], y + 0.02 + (p[1] - y - 0.02) * 0.8, p[2]]);
  // amplifier and comparator: the triangle of a circuit diagram, lying on the silicon
  const blocks = new Geo(), tri = (x0, x1, h) => [[x0, -h], [x0, h], [x1, 0]];
  prism(blocks, tri(-0.95, -0.3, 0.38), y, y + 0.15);
  prism(blocks, tri(0.1, 0.72, 0.38), y, y + 0.15);
  blocks.chamferBox([-0.1, y + 0.075, 0.9], [0.44, 0.15, 0.44], 0.015);            // the threshold's setting
  blocks.chamferBox([1.35, y + 0.1, 0], [0.8, 0.2, 0.84], 0.015);                  // the counter
  // the wiring
  const traces = new Geo();
  strip(traces, [[-1.1, 0], [-0.95, 0]], 0.07, y, 0.03);
  strip(traces, [[-0.3, 0], [0.1, -0.16]], 0.07, y, 0.03);
  strip(traces, [[-0.1, 0.68], [-0.1, 0.2], [0.1, 0.2]], 0.06, y, 0.03);
  strip(traces, [[0.72, 0], [0.95, 0]], 0.07, y, 0.03);
  strip(traces, [[1.75, 0], [2.85, 0]], 0.07, y, 0.03);
  // the counter's bits: two rows of seven on its top
  const off = new Geo(), bitAt = (k) => [1.35 + ((k % 7) - 3) * 0.1, y + 0.2, (k < 7 ? -0.16 : 0.16)];
  for (let k = 0; k < 14; k++) off.box(v3.add(bitAt(k), [0, 0.006, 0]), [0.07, 0.012, 0.2]);
  g.node({ name: 'pxcell_body', parent: px, mesh: g.mesh('pixel_cell', [{ geo: slab.out(), material: M.slab }, { geo: pad.out(), material: M.gold }, { geo: bump.out(), material: M.bump }, { geo: blocks.out(), material: M.block }, { geo: traces.out(), material: M.copper }, { geo: off.out(), material: M.bitOff }]) });
  // the three lowest bits can light: a bit that is 1 is lit, a bit that is 0 is dark (scale 0 hides its light)
  const bit = mesh('bit_lit', new Geo().box([0, 0, 0], [0.074, 0.02, 0.204]), M.lit, { unlit: true });
  for (let k = 0; k < 3; k++) g.node({ name: `px_bit_${k}`, parent: px, t: v3.add(bitAt(k), [0, 0.01, 0]), s: 0, mesh: bit, extras: NOSHADOW });
  // the charge comes in from the bump, the amplifier's pulse goes on to the comparator and the counter
  const E = 3.6, yb = y + 0.11;
  g.node({ name: 'px_q', parent: px, t: [-1.16, yb, 0], s: 0, mesh: MESH.blue, extras: NOSHADOW });
  track('signal_flows', 'px_q', 'translation', [[0, -1.16, yb, 0], [0.3, -1.16, yb, 0], [1.1, -0.9, yb, 0], [E, -0.9, yb, 0]]);
  onOff('signal_flows', 'px_q', [[0.3, 1.1]], E, 0.085);
  g.node({ name: 'px_sig', parent: px, t: [-0.3, yb, 0], s: 0, mesh: MESH.signal, extras: NOSHADOW });
  track('signal_flows', 'px_sig', 'translation', [[0, -0.3, yb + 0.06, 0], [1.1, -0.3, yb + 0.06, 0], [1.7, 0.1, yb, -0.16], [1.72, 0.72, yb, 0], [2.3, 0.95, yb, 0], [E, 0.95, yb, 0]]);
  onOff('signal_flows', 'px_sig', [[1.1, 1.7], [1.72, 2.3]], E, 0.085);
  // Counting hits (the one-pixel step): the pulse reaches the counter, which then reads 1 until the loop ends.
  onOff('signal_flows', 'px_bit_0', [[2.3, E - 0.3]], E);
  for (const k of [1, 2]) onOff('signal_flows', `px_bit_${k}`, [], E);
  // Time over threshold: the counter counts the clock's ticks only while the pulse's bead is above the
  // threshold, then holds the count until the loop ends. The draft says where on its path the bead is above
  // (draft.info.json); the clock's bead ticks `clockPeriods` times a loop, and both loops are one length.
  const info = JSON.parse(readFileSync(join(OUT, '.draft/draft.info.json'), 'utf8'));
  const tick = info.loop / info.clockPeriods, [ta, tb] = info.above.map((u) => u * info.loop);
  const ticks = []; for (let k = 0; k < info.clockPeriods; k++) if (k * tick >= ta && k * tick <= tb) ticks.push(k * tick);
  if (ticks.length < 2 || ticks.length > 7) throw new Error(`time over threshold: ${ticks.length} clock ticks above the threshold (the three bits count 2 to 7)`);
  for (let k = 0; k < 3; k++) {
    const on = []; let from = null;
    ticks.forEach((t, i) => { const lit = ((i + 1) >> k) & 1; if (lit && from == null) from = t; if (!lit && from != null) { on.push([from, t]); from = null; } });
    if (from != null) on.push([from, info.loop - 0.35]);
    onOff('bits_count', `px_bit_${k}`, on, info.loop);
  }
  console.log(`time over threshold: above from ${ta.toFixed(2)} to ${tb.toFixed(2)} s of ${info.loop} s, ${ticks.length} ticks counted`);
  empty('label_px_bump', px, [-1.5, y + 0.52, 0]);
  empty('label_px_amp', px, [-0.62, y + 0.17, -0.1]);
  empty('label_px_thr', px, [-0.1, y + 0.17, 0.9]);
  empty('label_px_comp', px, [0.4, y + 0.17, -0.1]);
  empty('label_px_counter', px, [1.35, y + 0.23, -0.3]);
}

// ---------------------------------------------------------------- what the chip records: the lecture's particles
// A pixel's light by its charge, as the lecture's ramp but in the explainer's amber (the signal): [r, g, b, a], sRGB 0..1
const ramp = (q) => {
  const v = Math.min(q, 1), s = Math.min(1, Math.max(0, (v - 0.05) / 0.85)), k = s * s * (3 - 2 * s), w = 0.62 + 0.38 * v ** 0.45;
  const lo = [0.86, 0.47, 0.04], hi = [1.0, 0.9, 0.62];
  return [...lo.map((c, i) => Math.min(1, (c + (hi[i] - c) * k) * w)), Math.min(1, 0.42 + 0.75 * v ** 0.45)];
};
const rnd = T.mulberry32(2006), PT = T.particles(rnd);
// the four the story shows one by one, where the close camera sees them: the lecture's order
const SHOWN = [
  { id: 'gamma', at: 0.9, hit: PT.hits('gamma', 123.4, 117.6, { share: true }) },
  { id: 'electron', at: 2.5, hit: PT.hits('electron', 139.2, 121.4, { th: 2.2, n: 58 }) },
  { id: 'muon', at: 4.4, hit: PT.hits('muon', 130.5, 130.5, { th: 0.47, length: 170, back: 0.5 }) },
  { id: 'alpha', at: 6.7, hit: PT.hits('alpha', 122.5, 138.5, { sigma: 1.7 }) },
];
const Y_HIT = S1 + 0.0015;                         // clear of the sensor's top from the farthest camera too
{
  const trk = g.node({ name: 'trk', parent: TP, extras: NOSHADOW });
  const END = 10, CLEAR = 9.3, SLOW = 4;                       // the lecture's streak, four times slower
  const quads = (pixels) => {
    const geo = new Geo(), sum = new Map();
    for (const [ix, iy, dq] of pixels) sum.set(iy * T.N + ix, Math.min((sum.get(iy * T.N + ix) || 0) + dq, T.Q_MAX));
    for (const [id, q] of sum) {
      const ix = id % T.N, iy = (id - ix) / T.N, c = ramp(q), m = P * 0.07;
      top(geo, X(ix) + m, X(ix + 1) - m, Z(iy) + m, Z(iy + 1) - m, Y_HIT, { col: [...linRgb(c[0], c[1], c[2]), c[3]] });
    }
    return geo;
  };
  for (const s of SHOWN) {
    const from = s.hit.path.from.map((v) => v * K), to = s.hit.path.to.map((v) => v * K);
    from[1] += S1; to[1] += S1;
    const len = v3.len(v3.sub(to, from)), lead = s.hit.path.lead ? s.hit.path.lead * SLOW : 0.5;
    const tIn = s.at, flight = s.id === 'muon' ? (len / K / 60) * SLOW : lead;
    const t0 = s.id === 'muon' ? tIn - lead : tIn - flight;
    fly(`trk_${s.id}_p`, trk, from, v3.sub(to, from));
    track('tracks_arrive', `trk_${s.id}_p`, 'translation', [[0, ...from], [t0, ...from], [t0 + flight, ...to], [END, ...to]]);
    onOff('tracks_arrive', `trk_${s.id}_p`, [[t0, t0 + flight]], END, s.id === 'muon' ? 0.0026 : 0.0022);
    s.hit.groups.forEach((grp, k) => {
      const name = `trk_${s.id}_${k}`;
      g.node({ name, parent: trk, s: 0, mesh: mesh(name, quads(grp.pixels), M.hits, { unlit: true }), extras: NOSHADOW });
      onOff('tracks_arrive', name, [[tIn + grp.delay * SLOW, CLEAR]], END);
    });
    const first = s.hit.groups[0].pixels[0];
    empty(`label_trk_${s.id}`, trk, s.id === 'muon' ? [X(136.5), Y_HIT + 0.002, Z(133.5)] : [X(first[0] + 0.5), Y_HIT + 0.002, Z(first[1] + 0.5)]);
  }
}
{
  // a frame: the same four and then more and more of the lecture's random particles, as textures of the
  // whole matrix (a texel a pixel), one stage after another, then cleared
  const frame = g.node({ name: 'frame', parent: TP, extras: NOSHADOW });
  const STAGES = [22, 80, 230], list = SHOWN.map((s) => s.hit), END = 9.6;
  // the random particles' own seed: one whose long muon lines do not happen to cross at one point (which would
  // read as particles coming from a vertex)
  const rndF = T.mulberry32(37), PF = T.particles(rndF);
  const quad = top(new Geo(), -HM, HM, -HM, HM, 0, {});
  quad.UV = [0, 1, 1, 1, 1, 0, 0, 0];
  const stageAt = [0.5, 2.9, 5.4];
  STAGES.forEach((n, k) => {
    while (list.length < 4 + n) list.push(PF.hits(PF.any(), 3 + rndF() * (T.N - 6), 3 + rndF() * (T.N - 6)));
    const q = T.frame(list), px = new Uint8Array(T.N * T.N * 4);
    for (let i = 0; i < q.length; i++) {
      const c = ramp(Math.max(q[i], 0.0001));
      px.set([Math.round(c[0] * 255), Math.round(c[1] * 255), Math.round(c[2] * 255), q[i] > 0 ? Math.round(c[3] * 255) : 0], i * 4);
    }
    const t = g.texturePng(encodePng(T.N, T.N, px), `frame_${k}`, 'nearest');
    const mat = g.material({ name: `frame_${k}`, pbrMetallicRoughness: { baseColorTexture: { index: t }, metallicFactor: 0, roughnessFactor: 1 }, alphaMode: 'BLEND', extensions: { KHR_materials_unlit: {} } });
    g.node({ name: `frame_${k}`, parent: frame, t: [0, Y_HIT + 0.0006 * k, 0], s: 0, mesh: g.mesh(`frame_${k}`, [{ geo: quad.out({ unlit: true }), material: mat }]), extras: NOSHADOW });
    onOff('frame_fills', `frame_${k}`, [[stageAt[k], k + 1 < STAGES.length ? stageAt[k + 1] : END - 0.5]], END);
  });
  empty('label_frame', frame, [0.2, S1 + 0.01, -0.35]);
  console.log(`frame: ${list.length} particles in the last stage`);
}

// ---------------------------------------------------------------- cameras
// az from the +z axis toward +x, el up, d from the target; world metres
const orbit = (target, azDeg, elDeg, d) => {
  const az = azDeg * Math.PI / 180, el = elDeg * Math.PI / 180;
  return [target[0] + d * Math.sin(az) * Math.cos(el), target[1] + d * Math.sin(el), target[2] + d * Math.cos(az) * Math.cos(el)];
};
const cam = (target, az, el, d, fov = 40) => ({ target, pos: orbit(target, az, el, d), fov });
const HERO = W([XC, (S0 + S1) / 2, Z(J0) + P / 2]);
const CAMS = {
  overview: cam(W([0.05, 0.12, 0.45]), 34, 30, 5.2),
  'two-layers': cam(W([0.2, 0.32, 0.25]), 50, 19, 3.3),
  pixels: cam(W([X(205) + P / 2, CHIP_TOP, Z(151)]), 52, 50, 0.3, 34),
  'a-particle-crosses': cam(v3.add(HERO, [0, 0.022, 0]), 78, 15, 0.25, 34),
  'charge-drifts': cam(v3.add(HERO, [0, -0.002, 0]), 97, 8, 0.115, 34),
  'bump-bonds': cam(W([XC, CHIP_TOP + 0.006, Z(J0) + P / 2]), 82, 5, 0.066, 34),
  'one-pixel': cam(v3.add(PXC, [0.25, 0.25, -0.1]), -24, 36, 6.2),
  'time-over-threshold': cam(v3.add(PXC, [0.1, 1.45, -0.9]), 8, 10, 6.4),
  'time-of-arrival': cam(v3.add(PXC, [0.5, 1.15, -0.5]), -16, 20, 6.8),
  tracks: cam(W([X(130), S1, Z(129)]), 20, 40, 0.46, 34),
  'a-frame': cam(W([0, S1, 0.06]), 12, 56, 3.5),
  'medipix-family': cam([0, 0.1, 3.2], -25, 38, 6.6),
  'in-space': cam([3.75, 1.5, -3.4], 6, 10, 4.6),
  'lhcb-velopix': cam([-4.9, 1.15, -3.7], 36, 22, 6.6),
  today: cam([-0.5, 0.5, -0.1], -10, 36, 12.6),
};

// ---------------------------------------------------------------- the steps
const WHOLE = ['tpx', 'slice', 'bias'];
const TOGGLES = ['tpx', 'slice', 'bias', 'dim_14', 'pixel_marks', 'cutaway', 'dim_300', 'particle', 'charge', 'signal', 'pxcell', 'graph', 'toa', 'trk', 'frame', 'family', 'space', 'velo'];
const SHOW = {
  overview: [...WHOLE, 'dim_14'],
  'two-layers': ['tpx', 'slice'],
  pixels: ['tpx', 'slice', 'pixel_marks'],
  'a-particle-crosses': ['tpx', 'cutaway', 'dim_300', 'particle'],
  'charge-drifts': ['tpx', 'cutaway', 'particle', 'charge'],
  'bump-bonds': ['tpx', 'cutaway', 'particle', 'charge', 'signal'],
  'one-pixel': ['pxcell'],
  'time-over-threshold': ['pxcell', 'graph'],
  'time-of-arrival': ['pxcell', 'graph', 'toa'],
  tracks: [...WHOLE, 'trk'],
  'a-frame': [...WHOLE, 'frame'],
  'medipix-family': [...WHOLE, 'family'],
  'in-space': [...WHOLE, 'space'],
  'lhcb-velopix': [...WHOLE, 'velo'],
  today: [...WHOLE, 'frame', 'family', 'space', 'velo'],
};
const PLAY = {
  'two-layers': ['sensor_lifts'], pixels: ['sensor_away'],
  'a-particle-crosses': ['crossing'], 'charge-drifts': ['crossing'], 'bump-bonds': ['crossing'],
  'one-pixel': ['signal_flows'], 'time-over-threshold': ['pixel_pulse', 'clock_ticks', 'bits_count'], 'time-of-arrival': ['clock_ticks', 'packet_leaves'],
  tracks: ['tracks_arrive'], 'a-frame': ['frame_fills'], 'in-space': ['cosmic_rays'], 'lhcb-velopix': ['velo_tracks'],
  today: ['frame_fills', 'cosmic_rays', 'velo_tracks'],
};
for (const [name, channels] of Object.entries(clips)) g.clip(name, channels);

const steps = STEPS.map((s) => {
  const c = CAMS[s.id];
  if (!c) throw new Error(`step ${s.id}: no camera`);
  empty(`cam_${s.id.replace(/-/g, '_')}`, null, c.pos); empty(`look_${s.id.replace(/-/g, '_')}`, null, c.target);
  for (const l of s.labels) if (!g.has(l.anchor)) throw new Error(`step ${s.id}: no anchor ${l.anchor}`);
  return {
    id: s.id, title: s.title, body: s.body,
    camera: { position: `cam_${s.id.replace(/-/g, '_')}`, target: `look_${s.id.replace(/-/g, '_')}`, fov: c.fov },
    show: [...SHOW[s.id]], play: PLAY[s.id] || [], labels: s.labels, facts: s.facts || [],
  };
});
for (const s of steps) {
  const words = s.body.split(/\s+/).filter(Boolean).length;
  if (words < 40 || words > 110) throw new Error(`step ${s.id}: ${words} words (Scienced asks for 40 to 110)`);
  if (s.labels.length > 8 || s.facts.length > 4) throw new Error(`step ${s.id}: too many labels or facts`);
  for (const f of s.facts) if (f.label.length > 40 || f.value.length > 60) throw new Error(`step ${s.id}: fact too long: ${f.label}`);
}
const manifest = { format: 1, title: TITLE, summary: SUMMARY, scene: { model: './scene.glb', toggle: TOGGLES }, steps, sources: SOURCES };
for (const s of steps) for (const n of s.show) if (!TOGGLES.includes(n)) throw new Error(`step ${s.id}: ${n} is not toggled`);
for (const n of TOGGLES) g.id(n);
const clipNames = new Set(g.json.animations.map((a) => a.name));
for (const s of steps) for (const c of s.play) if (!clipNames.has(c)) throw new Error(`step ${s.id}: no clip ${c}`);

// ---------------------------------------------------------------- write
const { glb, json, compressed, raw, spend } = await g.toGlb({ MeshoptEncoder, compress: !flag('--no-compress') });
writeFileSync(join(OUT, 'scene.glb'), glb);
writeFileSync(join(OUT, 'explainer.json'), JSON.stringify(manifest, null, 2) + '\n');
const count = (n) => (n.extensions?.EXT_mesh_gpu_instancing ? json.accessors[Object.values(n.extensions.EXT_mesh_gpu_instancing.attributes)[0]].count : 1);
const meshTris = json.meshes.map((m) => m.primitives.reduce((a, p) => a + json.accessors[p.indices].count / 3, 0));
let inst = 0, drawn = 0;
for (const n of json.nodes) if (n.mesh != null) { drawn++; if (count(n) > 1) inst += count(n); }
// what each step draws: triangles of the nodes its show list leaves visible (instances counted)
const parentOf = new Map(); json.nodes.forEach((n, i) => { for (const c of n.children || []) parentOf.set(c, i); });
const perStep = Object.fromEntries(steps.map((s) => {
  let t = 0;
  json.nodes.forEach((n, i) => {
    if (n.mesh == null) return;
    for (let k = i; k != null; k = parentOf.get(k)) { const nm = json.nodes[k].name; if (TOGGLES.includes(nm) && !s.show.includes(nm)) return; }
    t += meshTris[n.mesh] * count(n);
  });
  return [s.id, Math.round(t)];
}));
const kb = (v) => Math.round(v / 102.4) / 10;
const stats = {
  bytes: glb.length, sha256: createHash('sha256').update(glb).digest('hex'), rawBufferBytes: raw,
  spendKB: Object.fromEntries(Object.entries(spend).map(([k, v]) => [k, kb(v)])),
  nodes: json.nodes.length, nodesWithMesh: drawn, meshes: json.meshes.length, materials: json.materials.length, textures: (json.textures || []).length,
  clips: json.animations.map((a) => `${a.name}:${a.channels.length}`), instances: inst, trianglesByStep: perStep, meshoptViews: compressed,
  extensionsUsed: json.extensionsUsed, extensionsRequired: json.extensionsRequired || [],
  steps: steps.length, toggled: TOGGLES.length, wireBonds: { all: T.WIRES, leftOfTheCut: Array.from({ length: T.WIRES }, (_, i) => T.wire(i, 0, 0).x0 * K).filter((x) => x < XC).length }, scale: { metresPerMillimetre: K, pixel_m: P, sensor_m: S1 - S0, cutAtColumn: IC, clearPixels: [2 * HR + 1, HD] },
};
writeFileSync(join(OUT, 'stats.json'), JSON.stringify(stats, null, 2) + '\n');
console.log(`scene.glb ${kb(glb.length)} KB: ${Object.entries(stats.spendKB).map(([k, v]) => `${k} ${v}`).join(', ')} KB; ${json.nodes.length} nodes (${drawn} with a mesh), ${inst} instances, ${Math.min(...Object.values(perStep))}–${Math.max(...Object.values(perStep))} triangles a step, ${steps.length} steps, ${TOGGLES.length} toggled`);
