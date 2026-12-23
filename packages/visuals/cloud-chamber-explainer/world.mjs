// The escape of cloud-chamber-explainer's scene spec (scene.yaml, part `world`, form gltf-builder): everything the
// explainer draws but the lamp's housing (the spec's one solid part). Pieces, each under its own node, apart:
//
//   chamber   a tabletop diffusion cloud chamber at life size (metres): a clear tank upside down on a black metal
//             plate, the plate on dry ice in an insulated tray, a felt strip soaked in alcohol along the top inside, a
//             lamp at one end whose light grazes the plate. Tracks of mist appear in the thin layer just above the
//             plate, spread, sink and fade, in loops: all kinds mixed (overview), then thick short alpha tracks,
//             thin straight muon tracks and thin wandering electron tracks, each on its own.
//   micro     what happens along a track, magnified and not to scale: gas molecules, a fast charged particle that
//             knocks electrons out of some of them (ions), and alcohol droplets that grow on the ions.
//   magnet    the chamber between the poles of a magnet: tracks bend, one way for positive charge, the other for
//             negative.
//   (history and the comparison with the bubble chamber come with the facts)
//
// A track is drawn without grain clouds (the released iPhone app has none): two crossed ribbons along the path whose
// alpha falls to nothing at their edges, so from any side it reads as a soft line of mist, and in its first second
// the droplets themselves, small spheres along the path. It appears, spreads and dims in four stages (one mesh a
// stage, switched by a clip) while its node sinks a little.
//
// Light. Scienced's stage has no bloom and no additive blending, so mist and light are unlit, alpha blended.
// Nothing casts a shadow (`castShadow: false`). The plate is black, as a real chamber's is: the tracks are seen
// against it, on the dark backdrop and on the cream page of a viewer without the stage reader alike.
//
//   build(g, ctx) → { clips, anchors, stats }
import { createHash } from 'node:crypto';
import { Geo, v3, quat, linRgb, TAU } from '../lib/scienced/shapes.mjs';

const rad = (d) => (d * Math.PI) / 180;
const mulberry32 = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const r4 = (v) => Math.round(v * 10000) / 10000;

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
const MIST = linRgb(0.93, 0.96, 1.0), AZURE = linRgb(0.26, 0.58, 0.95), WARM = linRgb(0.95, 0.62, 0.20), ICE = linRgb(0.78, 0.86, 0.95);
const COLD = linRgb(0.30, 0.62, 1.0), HOT = linRgb(1.0, 0.55, 0.25);
const M = {
  plate: pbr('plate_black', linRgb(0.018, 0.018, 0.02), 0.2, 0.55),
  alu: pbr('aluminium', linRgb(0.62, 0.64, 0.67), 1, 0.38),
  tank: pbr('acrylic', [...linRgb(0.80, 0.88, 0.95), 0.07], 0, 0.08, { ...BLEND, ...BOTH }),
  edge: unlit('acrylic_edge', [...linRgb(0.55, 0.72, 0.85), 0.55], BLEND),
  felt: pbr('felt', linRgb(0.86, 0.85, 0.80), 0, 0.95),
  tray: pbr('insulation', linRgb(0.80, 0.80, 0.78), 0, 0.9),
  trayCut: pbr('insulation_cut', linRgb(0.62, 0.62, 0.60), 0, 0.95),
  ice: pbr('dry_ice', linRgb(0.86, 0.89, 0.92), 0, 0.7),
  lens: unlit('lamp_lens', linRgb(1.0, 0.97, 0.88)),
  beam: unlit('lamp_light', [1, 1, 1, 1], { ...BLEND, ...BOTH }),   // vertex colours and alpha
  mist: unlit('mist', [1, 1, 1, 1], { ...BLEND, ...BOTH }),         // vertex colours and alpha: tracks, the layer, arrows
  drop: unlit('droplet', [...MIST, 1]),
  glow: unlit('glow', [1, 1, 1, 1], { ...BLEND, ...BOTH }),
  solid: unlit('flat', [1, 1, 1, 1], BOTH),                          // vertex colours, opaque: arrows, marks
};
const mesh = (name, geo, material, unlitGeo = true) => g.mesh(name, [{ geo: geo.out({ unlit: unlitGeo }), material }]);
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
  if (intervals.length && intervals[0][0] <= 0) keys.shift();
  track(clip, node, 'scale', keys, true);
};

const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
const glide = (t0, t1, a, b, n = 6) => Array.from({ length: n + 1 }, (_, k) => [t0 + (t1 - t0) * k / n, ...v3.lerp(a, b, ease(k / n))]);

// ---------------------------------------------------------------- tracks of mist
// Ribbons: `pts` a polyline; at each point a width w(k) and an alpha a(k) (k from 0 to 1 along it). Two ribbons cross
// along the path (one flat, one upright), each three vertices across with the alpha 0 at the edges.
const UP = [0, 1, 0];
function mistRibbons(geo, pts, w, a, rgb) {
  const n = pts.length;
  const frames = pts.map((p, k) => {
    const d = v3.norm(v3.sub(pts[Math.min(n - 1, k + 1)], pts[Math.max(0, k - 1)]));
    let h = v3.cross(d, UP); if (v3.len(h) < 1e-6) h = [1, 0, 0]; h = v3.norm(h);
    return { h, v: v3.norm(v3.cross(h, d)) };
  });
  for (const key of ['h', 'v']) {
    const i0 = geo.count;
    pts.forEach((p, k) => {
      const u = k / (n - 1), half = w(u) / 2, al = a(u), side = frames[k][key];
      geo.vert(v3.sub(p, v3.mul(side, half)), [0, 1, 0], [...rgb, 0]);
      geo.vert(p, [0, 1, 0], [...rgb, al]);
      geo.vert(v3.add(p, v3.mul(side, half)), [0, 1, 0], [...rgb, 0]);
    });
    for (let k = 0; k < n - 1; k++) { const b = i0 + k * 3; geo.I.push(b, b + 3, b + 1, b + 1, b + 3, b + 4, b + 1, b + 4, b + 2, b + 2, b + 4, b + 5); }
  }
  return geo;
}
// one droplet, drawn as instances (EXT_mesh_gpu_instancing, used, not required): an icosahedron of radius 1
const DROP = (() => {
  const t = (1 + Math.sqrt(5)) / 2, V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(v3.norm);
  const F = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1];
  const geo = new Geo(); V.forEach((v) => geo.vert(v, v)); geo.I.push(...F); return geo;
})();
let dropMesh = null;
const dropMeshOf = () => (dropMesh ??= mesh('droplet', DROP, M.drop));
// resample a polyline at a fixed spacing
function resample(pts, step) {
  const out = [pts[0]]; let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], L = v3.len(v3.sub(b, a));
    let s = step - carry;
    while (s <= L) { out.push(v3.lerp(a, b, s / L)); s += step; }
    carry = L - (s - step);
  }
  if (v3.len(v3.sub(out[out.length - 1], pts[pts.length - 1])) > step * 0.3) out.push(pts[pts.length - 1]);
  return out;
}
const lengthOf = (pts) => pts.reduce((s, p, i) => (i ? s + v3.len(v3.sub(p, pts[i - 1])) : 0), 0);

// The kinds of track (widths in metres, the model's own; facts.md says what they rest on): an alpha particle's thick
// and short, densest toward its end; a muon's thin and faint, the whole way across; an electron's thin and wandering.
const KINDS = {
  alpha: { step: 0.0015, w: (u) => 0.0026 + 0.0012 * u, a: (u) => Math.min(1, u * 12) * 0.95, drops: 260, dropR: [0.00028, 0.00045], spread: 0.0011 },
  muon: { step: 0.006, w: () => 0.0011, a: (u) => Math.min(1, u * 30, (1 - u) * 30) * 0.42, drops: 24, dropR: [0.00022, 0.0003], spread: 0.0005 },
  electron: { step: 0.002, w: (u) => 0.0012 + 0.0006 * u, a: (u) => Math.min(1, u * 25) * (0.5 + 0.25 * u), drops: 60, dropR: [0.00022, 0.0003], spread: 0.0005 },
};
const STAGES = [
  // name, width ×, alpha ×, how long (s)
  ['fresh', 1, 1, 1.1],
  ['spread', 1.9, 0.5, 1.0],
  ['fade', 3.0, 0.2, 1.3],
];
const LIFE = STAGES.reduce((s, x) => s + x[3], 0);
const SINK = 0.003;                                          // how far a track sinks while it fades, m (the model's own)

/** A track's nodes under `parent`: `name` (it sinks), and one child a stage, plus `name_drops`. */
function mistTrack(name, parent, pts, kind, seed) {
  const K = KINDS[kind], rnd = mulberry32(seed);
  const P = resample(pts, K.step), L = lengthOf(P);
  g.node({ name, parent, extras: NOSHADOW });
  for (const [st, wk, ak] of STAGES) {
    const geo = mistRibbons(new Geo(), P, (u) => K.w(u) * wk, (u) => K.a(u) * ak, MIST);
    g.node({ name: `${name}_${st}`, parent: name, mesh: mesh(`${name}_${st}`, geo, M.mist), extras: NOSHADOW });
  }
  // droplets along the path: as many as the kind has a metre of track (more where it ionises more)
  const n = Math.max(6, Math.round(K.drops * L / 0.05)), T = new Float32Array(n * 3), S = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const u = rnd() ** (kind === 'alpha' ? 0.8 : 1), s = u * L;
    let acc = 0, p = P[0];
    for (let k = 1; k < P.length; k++) { const l = v3.len(v3.sub(P[k], P[k - 1])); if (acc + l >= s) { p = v3.lerp(P[k - 1], P[k], (s - acc) / l); break; } acc += l; }
    const off = [(rnd() - 0.5) * 2 * K.spread, (rnd() - 0.5) * K.spread, (rnd() - 0.5) * 2 * K.spread];
    const r = K.dropR[0] + (K.dropR[1] - K.dropR[0]) * rnd(), q = v3.add(p, off);
    T.set([r4(q[0] * 10) / 10, r4(q[1] * 10) / 10, r4(q[2] * 10) / 10], i * 3); S.set([r, r, r].map((x) => r4(x * 100) / 100), i * 3);
  }
  g.node({ name: `${name}_drops`, parent: name, mesh: dropMeshOf(), instances: { translation: T, scale: S }, extras: NOSHADOW });
  return { name, length: L };
}
/** The track's life in a clip: it appears at t0, then each stage in turn; the drops show while it is fresh. */
function trackLife(clip, t, end, stretch = 1) {
  const { name } = t, t0 = t.t0, LIFE = STAGES.reduce((a, x) => a + x[3], 0) * stretch;
  let s = t0;
  const wrap = (a, b) => (b <= end ? [[a, b]] : [[a, end], [0, b - end]].filter(([x, y]) => y > x));
  for (const [st, , , d0] of STAGES) {
    const d = d0 * stretch, iv = wrap(s, s + d).sort((p, q) => p[0] - q[0]);
    onOff(clip, `${name}_${st}`, iv, end);
    if (st === 'fresh') onOff(clip, `${name}_drops`, iv, end);
    s += d;
  }
  // it sinks from where it formed while it fades, and is back at the top when it is gone
  const keys = [];
  const y = (tt) => { const k = Math.min(1, Math.max(0, (tt - t0) / LIFE)); return -SINK * k * k; };
  if (t0 + LIFE <= end) {
    keys.push([0, 0, 0, 0]);
    if (t0 > 0) keys.push([t0, 0, 0, 0]);
    for (let k = 1; k <= 6; k++) { const tt = t0 + LIFE * k / 6; keys.push([tt, 0, y(tt), 0]); }
    keys.push([Math.min(end, t0 + LIFE + 0.001), 0, 0, 0]);
    if (t0 + LIFE + 0.001 < end) keys.push([end, 0, 0, 0]);
    track(clip, name, 'translation', keys, false);
  }
}

// ================================================================ chamber: a tabletop diffusion cloud chamber
// S'Cool LAB's design (facts.md, items 82 to 85): a clear container 35.6 × 23.4 × 22.8 cm, open side down, with 5 mm
// of white felt on its upturned floor; a black anodised plate 370 × 250 × 5 mm; a foam box for the dry ice 450 × 350 ×
// 100 mm; an LED rod lamp 260 mm long. The wall thicknesses, the lamp's place and its light are this model's.
const TW = 0.356, TD = 0.234, TH = 0.228, PW = 0.37, PD = 0.25, PT = 0.005, GLASS = 0.003;
const BW = 0.45, BD = 0.35, BH = 0.10, BWALL = 0.03, BRIM = 0.005;   // the foam box; its rim 5 mm over the plate's top
const LAMP = { len: 0.26, r: 0.011, z: -(TD / 2 + 0.045), y: BRIM + 0.011 };
const LAYER = 0.01;                                          // the sensitive layer, "approx. 1 cm above the metal plate"
function chamberPiece(root, prefix, { tray = true, lamp = true } = {}) {
  const P = (s) => `${prefix}${s}`;
  // the plate: black on top, bare metal at its edges
  const plate = new Geo().box([0, -PT / 2, 0], [PW, PT, PD]);
  g.node({ name: P('plate_edge'), parent: root, mesh: mesh(P('plate_edge'), plate, M.alu, false), extras: NOSHADOW });
  const top = new Geo().poly([[-PW / 2 + 0.002, 0.0002, PD / 2 - 0.002], [PW / 2 - 0.002, 0.0002, PD / 2 - 0.002], [PW / 2 - 0.002, 0.0002, -PD / 2 + 0.002], [-PW / 2 + 0.002, 0.0002, -PD / 2 + 0.002]], undefined, [0, 1, 0]);
  g.node({ name: P('plate'), parent: root, mesh: mesh(P('plate'), top, M.plate, false), extras: NOSHADOW });
  // the container, upside down on the plate: five clear walls and their edges
  const tank = new Geo();
  tank.box([0, TH - GLASS / 2, 0], [TW, GLASS, TD]);
  for (const s of [-1, 1]) { tank.box([s * (TW / 2 - GLASS / 2), TH / 2, 0], [GLASS, TH - GLASS, TD]); tank.box([0, TH / 2, s * (TD / 2 - GLASS / 2)], [TW - 2 * GLASS, TH - GLASS, GLASS]); }
  g.node({ name: P('tank'), parent: root, mesh: mesh(P('tank'), tank, M.tank, false), extras: NOSHADOW });
  const e = 0.0018, edges = new Geo();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) edges.box([sx * (TW / 2 - e / 2), TH / 2, sz * (TD / 2 - e / 2)], [e, TH, e]);
  for (const y of [e / 2, TH - e / 2]) for (const s of [-1, 1]) { edges.box([0, y, s * (TD / 2 - e / 2)], [TW, e, e]); edges.box([s * (TW / 2 - e / 2), y, 0], [e, e, TD]); }
  g.node({ name: P('tank_edge'), parent: root, mesh: mesh(P('tank_edge'), edges, M.edge), extras: NOSHADOW });
  // the felt on the container's upturned floor, held by split pins
  const felt = new Geo().box([0, TH - GLASS - 0.0025, 0], [TW - 2 * GLASS - 0.002, 0.005, TD - 2 * GLASS - 0.002]);
  g.node({ name: P('felt'), parent: root, mesh: mesh(P('felt'), felt, M.felt, false), extras: NOSHADOW });
  if (tray) {
    // the foam box: 10 cm high, 5 cm of foam under the dry ice; its near wall cut down to show the ice under the plate
    const y0 = BRIM - BH, box = new Geo(), cut = new Geo();
    box.box([0, y0 + 0.025, 0], [BW, 0.05, BD]);
    for (const s of [-1, 1]) box.box([s * (BW / 2 - BWALL / 2), y0 + BH / 2, 0], [BWALL, BH, BD]);
    box.box([0, y0 + BH / 2, -BD / 2 + BWALL / 2], [BW - 2 * BWALL, BH, BWALL]);
    box.box([0, y0 + 0.035, BD / 2 - BWALL / 2], [BW - 2 * BWALL, 0.07, BWALL]);
    cut.poly([[-BW / 2 + BWALL, y0 + 0.0701, BD / 2], [BW / 2 - BWALL, y0 + 0.0701, BD / 2], [BW / 2 - BWALL, y0 + 0.0701, BD / 2 - BWALL], [-BW / 2 + BWALL, y0 + 0.0701, BD / 2 - BWALL]], undefined, [0, 1, 0]);
    g.node({ name: P('tray'), parent: root, mesh: mesh(P('tray'), box, M.tray, false), extras: NOSHADOW });
    g.node({ name: P('tray_cut'), parent: root, mesh: mesh(P('tray_cut'), cut, M.trayCut, false), extras: NOSHADOW });
    // pellets of dry ice between the foam and the plate
    const rnd = mulberry32(11), ice = new Geo();
    for (let i = 0; i < 260; i++) {
      const x = (rnd() - 0.5) * (BW - 2 * BWALL - 0.02), z = (rnd() - 0.5) * (BD - 2 * BWALL - 0.02), y = y0 + 0.056 + rnd() * 0.03;
      const L = 0.012 + rnd() * 0.014, r = 0.0045 + rnd() * 0.0015;
      const c = new Geo().tubeX(-L / 2, L / 2, r, r, 7, null, null, true);
      const q = quat.mul(quat.axis([0, 1, 0], rnd() * TAU), quat.axis([0, 0, 1], (rnd() - 0.5) * 0.6));
      c.rotate(q).translate([x, y, z]); ice.merge(c);
    }
    g.node({ name: P('ice'), parent: root, mesh: mesh(P('ice'), ice, M.ice, false), extras: NOSHADOW });
    empty(P('label_ice'), root, [0.08, y0 + 0.07, BD / 2 - 0.02]);
    empty(P('label_tray'), root, [-BW / 2 + 0.03, y0 + 0.03, BD / 2]);
  }
  if (lamp) {
    // the lamp's lit face (the housing is the draft's part `lamp`), and its light: a sheet across the plate
    const lens = new Geo().box([0, LAMP.y, LAMP.z + LAMP.r + 0.0005], [LAMP.len - 0.01, LAMP.r * 1.1, 0.001]);
    g.node({ name: P('lens'), parent: root, mesh: mesh(P('lens'), lens, M.lens), extras: NOSHADOW });
    const beam = new Geo(), z0 = LAMP.z + LAMP.r, z1 = TD / 2 - GLASS, hx = LAMP.len / 2 - 0.005;
    const sheet = (y, a) => beam.poly([[-hx, LAMP.y, z0], [hx, LAMP.y, z0], [TW / 2 - GLASS, y, z1], [-TW / 2 + GLASS, y, z1]], [[1, 0.97, 0.88, a], [1, 0.97, 0.88, a], [1, 0.97, 0.88, 0], [1, 0.97, 0.88, 0]], [0, 1, 0]);
    sheet(0.003, 0.13); sheet(0.016, 0.07);
    g.node({ name: P('light'), parent: root, mesh: mesh(P('light'), beam, M.beam), extras: NOSHADOW });
    empty(P('label_lamp'), root, [LAMP.len / 2 - 0.02, LAMP.y + 0.01, LAMP.z]);
  }
  empty(P('label_plate'), root, [TW / 2 - 0.03, 0.0, PD / 2]);
  empty(P('label_tank'), root, [TW / 2, TH * 0.75, TD / 2]);
  empty(P('label_felt'), root, [-TW / 4, TH - GLASS - 0.005, TD / 2 - GLASS]);
}

// random tracks in the layer, the same each build
function trackPath(kind, rnd, { at, heading, len } = {}) {
  const h = rad(heading ?? rnd() * 360), d = [Math.cos(h), 0, Math.sin(h)];
  const y = 0.003 + rnd() * (LAYER - 0.006);
  const p0 = at ? [at[0], y, at[1]] : [(rnd() - 0.5) * (TW - 0.06), y, (rnd() - 0.5) * (TD - 0.06)];
  if (kind === 'alpha') {
    const L = len ?? [0.0418, 0.0479, 0.0709][Math.floor(rnd() * 3)], pts = [p0];
    // straight, with a small turn in its last millimetres (the model's own)
    const kink = rad((rnd() - 0.5) * 30), turn = [Math.cos(h + kink), 0, Math.sin(h + kink)];
    pts.push(v3.add(p0, v3.mul(d, L * 0.92))); pts.push(v3.add(pts[1], v3.mul(turn, L * 0.08)));
    return pts;
  }
  if (kind === 'muon') {
    // straight across the whole layer, rising or falling through it a little
    const L = len ?? 0.22 + rnd() * 0.06, c = p0, slope = (rnd() - 0.5) * 0.02;
    const a = v3.add(c, v3.mul(d, -L / 2)), b = v3.add(c, v3.mul(d, L / 2));
    a[1] = Math.min(LAYER - 0.002, Math.max(0.002, y - slope)); b[1] = Math.min(LAYER - 0.002, Math.max(0.002, y + slope));
    const clip = (p) => [Math.max(-TW / 2 + 0.01, Math.min(TW / 2 - 0.01, p[0])), p[1], Math.max(-TD / 2 + 0.01, Math.min(TD / 2 - 0.01, p[2]))];
    return [clip(a), clip(b)];
  }
  // electron: steps of 2 mm whose turns grow as it slows
  const L = len ?? 0.05 + rnd() * 0.06, n = Math.round(L / 0.002), pts = [p0];
  let ang = h, curl = (rnd() < 0.5 ? -1 : 1) * 0.05;
  for (let k = 1; k <= n; k++) {
    const u = k / n;
    curl += (rnd() - 0.5) * 0.08;
    ang += curl * (0.6 + 2.2 * u) + (rnd() - 0.5) * (0.15 + 0.9 * u * u);
    const p = pts[k - 1], q = [p[0] + 0.002 * Math.cos(ang), Math.min(LAYER - 0.002, Math.max(0.002, p[1] + (rnd() - 0.5) * 0.0006)), p[2] + 0.002 * Math.sin(ang)];
    if (Math.abs(q[0]) > TW / 2 - 0.01 || Math.abs(q[2]) > TD / 2 - 0.01) break;
    pts.push(q);
  }
  return pts;
}

const chamber = g.node({ name: 'chamber', t: [0, 0, 0] });
chamberPiece(chamber, '');
// the sensitive layer, a faint sheet over the plate (shown on the steps about the vapour)
{
  const layer = new Geo(), x = TW / 2 - GLASS, z = TD / 2 - GLASS;
  for (const [y, a] of [[0.0015, 0.22], [LAYER * 0.5, 0.16], [LAYER, 0.08]]) layer.poly([[-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z]], [...AZURE, a], [0, 1, 0]);
  g.node({ name: 'layer', parent: chamber, mesh: mesh('layer', layer, M.mist), extras: NOSHADOW });
  empty('label_layer', chamber, [TW / 2 - GLASS, LAYER, 0.02]);
}

// the tracks of the overview: a loop of all kinds
const LOOP = 10;
{
  const set = g.node({ name: 'tracks_mix', parent: chamber });
  const rnd = mulberry32(2024);
  const plan = [['alpha', 0.2], ['electron', 0.9], ['muon', 1.6], ['alpha', 2.4], ['electron', 3.3], ['alpha', 4.1], ['muon', 5.0], ['electron', 5.8], ['alpha', 6.6], ['alpha', 7.5], ['electron', 8.3], ['muon', 9.1]];
  plan.forEach(([kind, t0], i) => { const t = mistTrack(`mix_${i}`, 'tracks_mix', trackPath(kind, rnd), kind, 100 + i); t.t0 = t0; trackLife('tracks_mix', t, LOOP); });
}
// each kind on its own (its step): a hero track that holds most of the loop, and others round it
function kindSet(kind, seed, hero, others, stretch = 2) {
  const set = `tracks_${kind}`;
  g.node({ name: set, parent: chamber });
  const rnd = mulberry32(seed);
  const h = mistTrack(`${kind}_hero`, set, trackPath(kind, rnd, hero), kind, seed + 1);
  h.t0 = 0.3; trackLife(set, h, LOOP, stretch);
  others.forEach((t0, i) => { const t = mistTrack(`${kind}_${i}`, set, trackPath(kind, rnd), kind, seed + 10 + i); t.t0 = t0; trackLife(set, t, LOOP); });
  return h;
}
kindSet('alpha', 300, { at: [-0.03, 0.01], heading: 20, len: 0.0418 }, [2.1, 4.6, 7.2]);
kindSet('muon', 400, { at: [0.0, 0.0], heading: -15, len: 0.34 }, [3.4, 6.8]);
kindSet('electron', 500, { at: [-0.02, 0.0], heading: 10, len: 0.10 }, [2.5, 5.2, 7.9]);
empty('label_alpha', chamber, [-0.03 + 0.0418 * Math.cos(rad(20)) / 2, 0.008, 0.01 + 0.0418 * Math.sin(rad(20)) / 2]);
empty('label_muon', chamber, [0.08, 0.01, -0.02]);
empty('label_electron', chamber, [-0.02, 0.01, 0.0]);

// ---------------------------------------------------------------- shared pieces for the other views
// a path that turns about the axis n at the curvature 1/r (r < 0 turns the other way; r may change along it: rOf(s))
function arcPts(p0, dir, n, rOf, len, ds = 0.002) {
  const pts = [p0]; let d = v3.norm(dir), p = p0;
  for (let s = ds; s <= len + 1e-9; s += ds) {
    const r = rOf(s), q = quat.axis(n, ds / r);
    d = v3.norm(quat.rotate(q, d)); p = v3.add(p, v3.mul(d, ds)); pts.push(p);
  }
  return pts;
}
const ball = (() => { const geo = new Geo().sphere([0, 0, 0], 1, 14, 9); return geo; })();
const ballMesh = {};
const ballOf = (mat) => (ballMesh[mat] ??= g.mesh(`ball_${mat}`, [{ geo: ball.out(), material: mat }]));
// many spheres of one material as instances
const balls = (name, parent, centres, radii, mat) => g.node({
  name, parent, mesh: ballOf(mat), extras: NOSHADOW,
  instances: { translation: Float32Array.from(centres.flat().map((v) => r4(v))), scale: Float32Array.from(radii.flatMap((r) => [r, r, r]).map((v) => r4(v * 10) / 10)) },
});
const sphereNode = (name, parent, c, r, mat, s) => g.node({ name, parent, t: c, s: s ?? r, mesh: ballOf(mat), extras: NOSHADOW });
const MM = {
  air: pbr('air_molecule', linRgb(0.42, 0.47, 0.56), 0, 0.5),
  vapour: pbr('alcohol_molecule', linRgb(0.80, 0.70, 0.46), 0, 0.45),
  ionPlus: pbr('positive_ion', HOT, 0, 0.4),
  ionMinus: pbr('negative_ion', COLD, 0, 0.4),
  electron: unlit('electron', linRgb(0.55, 0.80, 1.0)),
  particle: unlit('particle', linRgb(1.0, 0.98, 0.92)),
  droplet: pbr('droplet_near', [...MIST, 0.42], 0, 0.12, BLEND),
  copper: pbr('copper', linRgb(0.78, 0.42, 0.24), 1, 0.35),
  lead: pbr('lead', linRgb(0.30, 0.31, 0.34), 0.6, 0.55),
  platinum: pbr('platinum', linRgb(0.72, 0.72, 0.74), 1, 0.3),
  brass: pbr('brass', linRgb(0.72, 0.58, 0.30), 1, 0.35),
  ink: pbr('blackened_floor', linRgb(0.012, 0.012, 0.014), 0, 0.7),
  liquid: pbr('liquid', [...linRgb(0.30, 0.52, 0.80), 0.32], 0, 0.1, { ...BLEND, ...BOTH }),
  bubble: pbr('bubble', [...linRgb(0.85, 0.92, 1.0), 0.75], 0.2, 0.08, BLEND),
};
const arrowGeo = (geo, a, b, w, col, n = [0, 0, 1]) => {
  // a flat arrow from a to b in the plane with normal n
  const d = v3.norm(v3.sub(b, a)), side = v3.norm(v3.cross(n, d)), head = Math.min(v3.len(v3.sub(b, a)) * 0.35, w * 4);
  const c = v3.sub(b, v3.mul(d, head));
  geo.poly([v3.add(a, v3.mul(side, w / 2)), v3.sub(a, v3.mul(side, w / 2)), v3.sub(c, v3.mul(side, w / 2)), v3.add(c, v3.mul(side, w / 2))].reverse(), col, n);
  geo.poly([v3.add(c, v3.mul(side, w * 1.6)), v3.sub(c, v3.mul(side, w * 1.6)), b].reverse(), col, n);
  return geo;
};

// ================================================================ the vapour falling from the felt (the vapour step)
{
  const fall = g.node({ name: 'vapour', parent: chamber });
  const rnd = mulberry32(77), N = 36, D = 4;
  // chevrons that drift down from the felt to the plate, slowing and fading as they near it (the model's picture)
  for (let i = 0; i < N; i++) {
    const x = (rnd() - 0.5) * (TW - 0.06), z = (rnd() - 0.5) * (TD - 0.06), geo = new Geo(), w = 0.008;
    geo.poly([[-w, 0.004, 0], [0, 0, 0], [0, 0.0025, 0], [-w, 0.0065, 0]], [0.85, 0.85, 0.85, 0.7], [0, 0, 1]);
    geo.poly([[0, 0, 0], [w, 0.004, 0], [w, 0.0065, 0], [0, 0.0025, 0]], [0.85, 0.85, 0.85, 0.7], [0, 0, 1]);
    const name = `vap_${i}`;
    g.node({ name, parent: fall, t: [x, TH - 0.02, z] });
    g.node({ name: `${name}_m`, parent: name, mesh: mesh(`vap_${i}`, geo, M.mist), extras: NOSHADOW });
    // u = how far down it has come, 0 at the felt, 1 at the plate; it starts again at the top when it arrives
    const ph = i / N, yAt = (u) => TH - 0.02 - (TH - 0.03) * (1 - (1 - u) ** 1.6), keys = [];
    const tw = (1 - ph) * D;                          // when it reaches the plate and starts again
    for (let k = 0; k <= 16; k++) { const t = (k / 16) * D; if (Math.abs(t - tw) < 1e-6) continue; const u = ((t / D) + ph) % 1; keys.push([t, x, yAt(u), z]); }
    if (tw > 0 && tw < D) keys.push([tw - 0.001, x, yAt(1), z], [tw, x, yAt(0), z]);
    keys.sort((p, q) => p[0] - q[0]);
    track('vapour', name, 'translation', keys, false);
  }
  empty('label_vapour', chamber, [TW / 2 - 0.05, TH * 0.55, 0]);
}

// ================================================================ micro: along a track, magnified (not to scale)
// Molecules of air and of alcohol vapour as balls; a fast charged particle crosses along x and knocks an electron out of
// some of the molecules near its path (ionise); the electrons stick to other molecules; alcohol droplets then grow on the
// ions, positive and negative (condense). Sizes, distances and times are the model's own, chosen to be seen.
const MICRO_LOOP = 6;
{
  const micro = g.node({ name: 'micro', t: [1.4, 0.1, 0] });
  const rnd = mulberry32(5150), X = 0.17, Y = 0.07, Z = 0.05;
  const sites = [];
  for (let k = 0; k < 9; k++) {
    const x = -0.14 + k * 0.035 + (rnd() - 0.5) * 0.01, a = rnd() * TAU, r = 0.006 + rnd() * 0.01;
    sites.push({ ion: [x, r * Math.cos(a), r * Math.sin(a)], away: v3.add([x, r * Math.cos(a), r * Math.sin(a)], v3.mul(v3.norm([0, Math.cos(a), Math.sin(a)]), 0.028 + rnd() * 0.01)) });
  }
  const air = [], airR = [], vap = [], vapR = [];
  const free = (p) => sites.every((s) => v3.len(v3.sub(p, s.ion)) > 0.012 && v3.len(v3.sub(p, s.away)) > 0.012);
  for (let i = 0; i < 260 && air.length < 150; i++) { const p = [(rnd() - 0.5) * 2 * X, (rnd() - 0.5) * 2 * Y, (rnd() - 0.5) * 2 * Z]; if (free(p) && Math.hypot(p[1], p[2]) > 0.005) { air.push(p); airR.push(0.0038); } }
  for (let i = 0; i < 160 && vap.length < 60; i++) { const p = [(rnd() - 0.5) * 2 * X, (rnd() - 0.5) * 2 * Y, (rnd() - 0.5) * 2 * Z]; if (free(p) && Math.hypot(p[1], p[2]) > 0.005) { vap.push(p); vapR.push(0.0052); } }
  balls('micro_air', 'micro', air, airR, MM.air);
  balls('micro_vapour', 'micro', vap, vapR, MM.vapour);
  // the particle and its short trail
  g.node({ name: 'micro_particle', parent: 'micro', t: [X + 0.04, 0, 0] });
  sphereNode('micro_particle_ball', 'micro_particle', [0, 0, 0], 0.005, MM.particle);
  const trail = mistRibbons(new Geo(), [[-0.09, 0, 0], [0, 0, 0]], () => 0.007, (u) => u * 0.8, linRgb(1, 0.97, 0.9));
  g.node({ name: 'micro_trail', parent: 'micro_particle', mesh: mesh('micro_trail', trail, M.glow), extras: NOSHADOW });
  const x0 = -X - 0.06, x1 = X + 0.06, tA = 0.4, tB = 1.9, tx = (x) => tA + (tB - tA) * (x - x0) / (x1 - x0);
  track('ionise', 'micro_particle', 'translation', [[0, x0, 0, 0], [tA, x0, 0, 0], [tB, x1, 0, 0], [MICRO_LOOP, x1, 0, 0]]);
  onOff('ionise', 'micro_particle', [[tA, tB]], MICRO_LOOP);
  g.node({ name: 'micro_drops', parent: 'micro' });
  sites.forEach((st, k) => {
    // where the particle passes: a neutral molecule until then, a positive ion after; its electron flies off and sticks
    g.node({ name: `micro_n_${k}`, parent: 'micro', t: st.ion, s: 0, mesh: ballOf(MM.air), extras: NOSHADOW });
    sphereNode(`micro_ion_${k}`, 'micro', st.ion, 0.0042, MM.ionPlus);
    sphereNode(`micro_neg_${k}`, 'micro', st.away, 0.0042, MM.ionMinus);
    g.node({ name: `micro_e_${k}`, parent: 'micro', t: st.away, s: 0, mesh: ballOf(MM.electron), extras: NOSHADOW });
    const t = tx(st.ion[0]);
    onOff('ionise', `micro_n_${k}`, [[0, t]], MICRO_LOOP, 0.0038);
    onOff('ionise', `micro_ion_${k}`, [[t, MICRO_LOOP]], MICRO_LOOP, 0.0042);
    onOff('ionise', `micro_e_${k}`, [[t, t + 0.9]], MICRO_LOOP, 0.0018);
    track('ionise', `micro_e_${k}`, 'translation', [[0, ...st.ion], ...glide(t, t + 0.9, st.ion, st.away)]);
    onOff('ionise', `micro_neg_${k}`, [[t + 0.9, MICRO_LOOP]], MICRO_LOOP, 0.0042);
    // the droplets: alcohol condenses on both ions
    for (const [j, c] of [[0, st.ion], [1, st.away]]) {
      const name = `micro_drop_${k}_${j}`, R = 0.013 + 0.004 * ((k + j) % 3) / 2, t0 = 0.4 + 0.12 * k + 0.2 * j;
      sphereNode(name, 'micro_drops', c, R, MM.droplet);
      const keys = [[0, 0, 0, 0], [t0, 0, 0, 0]];
      for (let q = 1; q <= 6; q++) { const u = q / 6, r = R * (0.12 + 0.88 * (1 - (1 - u) ** 2)); keys.push([t0 + 2.4 * u, r, r, r]); }
      keys.push([5.4, R, R, R], [5.7, 0, 0, 0], [MICRO_LOOP, 0, 0, 0]);
      track('condense', name, 'scale', keys);
    }
  });
  empty('label_m_particle', 'micro', [X - 0.03, 0.012, 0]);
  empty('label_m_ion', 'micro', sites[2].ion);
  empty('label_m_neg', 'micro', sites[5].away);
  empty('label_m_air', 'micro', air[0]);
  empty('label_m_vapour', 'micro', vap[1]);
  empty('label_m_drop', 'micro', v3.add(sites[4].ion, [0, 0.014, 0]));
}

// ================================================================ magnet: the chamber in a magnetic field
// A coil wound round the container makes a field along its axis (upward); the tracks in the layer bend about it. The
// coil, its strength and the tracks' radii are the model's own (a picture of the rule, not of an instrument).
{
  const mag = g.node({ name: 'magnet', t: [-1.4, 0, 0] });
  chamberPiece(mag, 'mag_', { tray: true, lamp: false });
  const coil = new Geo();
  for (let k = 0; k < 7; k++) {
    const y = 0.03 + k * 0.028, hw = TW / 2 + 0.006, hd = TD / 2 + 0.006, t = 0.008, h = 0.012;
    coil.box([0, y, hd + t / 2], [2 * hw + 2 * t, h, t]).box([0, y, -hd - t / 2], [2 * hw + 2 * t, h, t]);
    coil.box([hw + t / 2, y, 0], [t, h, 2 * hd]).box([-hw - t / 2, y, 0], [t, h, 2 * hd]);
  }
  g.node({ name: 'mag_coil', parent: mag, mesh: mesh('mag_coil', coil, MM.copper, false), extras: NOSHADOW });
  // the field: upright arrows through the container
  const arrows = new Geo();
  for (const x of [-0.12, 0, 0.12]) for (const z of [-0.07, 0.07]) {
    arrowGeo(arrows, [x, 0.03, z], [x, 0.2, z], 0.004, [...AZURE, 0.55], [0, 0, 1]);
    arrowGeo(arrows, [x, 0.03, z], [x, 0.2, z], 0.004, [...AZURE, 0.55], [1, 0, 0]);
  }
  g.node({ name: 'mag_field', parent: mag, mesh: mesh('mag_field', arrows, M.mist), extras: NOSHADOW });
  g.node({ name: 'tracks_magnet', parent: mag });
  const y = 0.006, up = [0, 1, 0];
  // with the field up, a positive particle moving along +x turns toward +z, a negative one toward -z (seen from above,
  // positive turns clockwise): v × B
  const paths = [
    ['mag_pos', arcPts([-0.16, y, -0.06], [1, 0, 0], up, () => -0.16, 0.25), 'muon', 0.3],
    ['mag_neg', arcPts([-0.16, y, 0.06], [1, 0, 0], up, () => 0.16, 0.25), 'muon', 0.3],
    ['mag_spiral', arcPts([0.02, y, -0.03], [0, 0, 1], up, (s) => 0.035 * Math.max(0.18, 1 - s / 0.26), 0.25, 0.0015), 'electron', 0.5],
  ];
  paths.forEach(([name, pts, kind, t0], i) => { const t = mistTrack(name, 'tracks_magnet', pts, kind, 900 + i); t.t0 = t0; trackLife('tracks_magnet', t, LOOP, 2.4); });
  empty('label_mag_pos', mag, [0.0, y, -0.075]);
  empty('label_mag_neg', mag, [0.0, y, 0.075]);
  empty('label_mag_spiral', mag, [0.05, y, -0.03]);
  empty('label_mag_field', mag, [0.12, 0.2, 0.07]);
  empty('label_mag_coil', mag, [TW / 2 + 0.014, 0.13, TD / 2]);
}

// ================================================================ wilson: C. T. R. Wilson's expansion chamber of 1912
// After his paper of 1912 (facts.md, item 60): a glass cylinder 16.5 cm across and 3.4 cm high, its floor glass
// blackened with Indian ink, on a brass plunger 10 cm high. Opening a valve to an evacuated vessel makes the floor
// drop; the cooled air is supersaturated for a moment and the tracks form. The housing round the
// plunger is drawn plain and cut open; the drop (8 mm) is worked from the paper's final volume and the ratio 1.25-1.38.
const WIL_LOOP = 6, DROP_MM = 0.008;
{
  const wil = g.node({ name: 'wilson', t: [0, 0, 1.4] });
  const R = 0.0825, H = 0.034, lathe = (prof, mat, name, seg = 48) => g.node({ name, parent: wil, r: quat.axis([1, 0, 0], -Math.PI / 2), mesh: mesh(name, new Geo().lathe(prof, seg), mat, false), extras: NOSHADOW });
  // the glass: wall and roof (a ring and a disc), the roof at H over the expanded floor
  lathe([[R, 0], [R, H]], M.tank, 'wil_wall');
  g.node({ name: 'wil_roof', parent: wil, mesh: mesh('wil_roof', new Geo().disc(R, 0, 48, null).rotate(quat.axis([1, 0, 0], -Math.PI / 2)).translate([0, H, 0]), M.tank, false), extras: NOSHADOW });
  const rim = new Geo().annulus(R - 0.0015, R + 0.0015, 0, 64, [...linRgb(0.55, 0.72, 0.85), 0.55]).rotate(quat.axis([1, 0, 0], -Math.PI / 2));
  const rims = new Geo().merge(new Geo().merge(rim).translate([0, H, 0])).merge(new Geo().merge(rim).translate([0, 0.0005, 0]));
  g.node({ name: 'wil_rim', parent: wil, mesh: mesh('wil_rim', rims, M.edge), extras: NOSHADOW });
  // the moving part: the blackened floor on the brass plunger
  g.node({ name: 'wil_piston', parent: wil });
  g.node({ name: 'wil_floor', parent: 'wil_piston', mesh: mesh('wil_floor', new Geo().disc(R - 0.001, -0.0005, 48, null).rotate(quat.axis([1, 0, 0], -Math.PI / 2)), MM.ink, false), extras: NOSHADOW });
  g.node({ name: 'wil_plunger', parent: 'wil_piston', r: quat.axis([1, 0, 0], -Math.PI / 2), mesh: mesh('wil_plunger', new Geo().lathe([[R - 0.002, -0.1], [R - 0.002, -0.001]], 48), MM.brass, false), extras: NOSHADOW });
  // the housing below, cut open toward the viewer (the model's own)
  const houseG = new Geo(); { const seg = 48, a0 = 0.62 * Math.PI, a1 = 2.38 * Math.PI, rr = R + 0.012, i0 = houseG.count;
    for (let k = 0; k <= seg; k++) { const a = a0 + (a1 - a0) * k / seg, n = [Math.cos(a), 0, Math.sin(a)]; houseG.vert([rr * n[0], -0.13, rr * n[2]], n); houseG.vert([rr * n[0], -0.004, rr * n[2]], n); }
    for (let k = 0; k < seg; k++) { const b = i0 + k * 2; houseG.I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } }
  g.node({ name: 'wil_house', parent: wil, mesh: mesh('wil_house', houseG, pbr('housing', linRgb(0.22, 0.23, 0.25), 0.3, 0.6, BOTH), false), extras: NOSHADOW });
  // the clip: up (compressed), a sudden drop, tracks, back up slowly
  track('expand', 'wil_piston', 'translation', [[0, 0, DROP_MM, 0], [1.0, 0, DROP_MM, 0], [1.06, 0, 0, 0], [3.6, 0, 0, 0], [5.4, 0, DROP_MM, 0], [WIL_LOOP, 0, DROP_MM, 0]]);
  // alpha tracks fanning out from a source near the wall, and a beta track
  g.node({ name: 'wil_tracks', parent: wil });
  const src = [-R + 0.008, 0.017, 0.01], rnd = mulberry32(1912);
  sphereNode('wil_source', 'wilson', src, 0.002, MM.brass);
  const wt = [];
  for (let k = 0; k < 7; k++) { const a = rad(-48 + k * 16 + (rnd() - 0.5) * 6), L = 0.045 + rnd() * 0.02; wt.push([`wil_a${k}`, [src, v3.add(src, [L * Math.cos(a), (rnd() - 0.5) * 0.004, L * Math.sin(a)])], 'alpha']); }
  wt.push(['wil_b', arcPts([-0.05, 0.02, -0.07], [0.5, 0, 1], [0, 1, 0], (s) => 0.3 - s, 0.15, 0.003), 'electron']);
  wt.forEach(([name, pts, kind], i) => { const t = mistTrack(name, 'wil_tracks', pts, kind, 1912 + i); t.t0 = 1.1; trackLife('expand', t, WIL_LOOP, 1); });
  empty('label_wil_glass', 'wilson', [R * 0.7, H, R * 0.7]);
  empty('label_wil_plunger', 'wilson', [0, -0.06, R + 0.003]);
  empty('label_wil_source', 'wilson', src);
  empty('label_wil_floor', 'wilson', [R * 0.4, 0.001, R * 0.6]);
}

// ================================================================ anderson: the positron, 1932
// After Anderson's photograph (facts.md, items 63 to 65): a chamber 17 × 17 × 3 cm standing upright, looked at through
// its face, in a field of 15 000 gauss (1.5 T) into the picture; a lead plate 6 mm thick across it. A positron comes
// up from below with 63 MeV (radius about 14 cm) and leaves the plate with 23 MeV (about 5 cm). The coil round it is
// drawn plain; the track's place and its length above the plate (over 5 cm, as Anderson says) are the model's.
const AND_LOOP = 7;
function uprightChamber(root, prefix, plate, plateMat) {
  const A = 0.17, D = 0.03, P = (s) => `${prefix}${s}`;
  const glass = new Geo().box([0, 0, D / 2], [A, A, 0.002]).box([0, 0, -D / 2], [A, A, 0.002]);
  g.node({ name: P('glass'), parent: root, mesh: mesh(P('glass'), glass, M.tank, false), extras: NOSHADOW });
  const back = new Geo().poly([[-A / 2, -A / 2, -D / 2 - 0.0015], [A / 2, -A / 2, -D / 2 - 0.0015], [A / 2, A / 2, -D / 2 - 0.0015], [-A / 2, A / 2, -D / 2 - 0.0015]], undefined, [0, 0, 1]);
  g.node({ name: P('back'), parent: root, mesh: mesh(P('back'), back, MM.ink, false), extras: NOSHADOW });
  const frame = new Geo(), f = 0.012;
  for (const s of [-1, 1]) frame.box([s * (A / 2 + f / 2), 0, 0], [f, A + 2 * f, D + 0.006]).box([0, s * (A / 2 + f / 2), 0], [A, f, D + 0.006]);
  g.node({ name: P('frame'), parent: root, mesh: mesh(P('frame'), frame, M.alu, false), extras: NOSHADOW });
  // the magnet's coil round the chamber, its axis toward the viewer
  const coil = new Geo().lathe([[0.135, -0.03], [0.175, -0.03], [0.175, 0.03], [0.135, 0.03], [0.135, -0.03]], 64);
  g.node({ name: P('coil'), parent: root, t: [0, 0, -0.045], mesh: mesh(P('coil'), coil, MM.copper, false), extras: NOSHADOW });
  g.node({ name: P('plate'), parent: root, mesh: mesh(P('plate'), new Geo().box([0, 0, 0], [A, plate, D]), plateMat, false), extras: NOSHADOW });
  // the field into the picture: crosses in circles, faint
  const marks = new Geo(), z = D / 2 + 0.002;
  for (const x of [-0.06, 0.06]) for (const y of [-0.06, 0.06]) {
    const r = 0.006, n = 24, i0 = marks.count;
    for (let k = 0; k <= n; k++) { const a = (k / n) * TAU; marks.vert([x + r * Math.cos(a), y + r * Math.sin(a), z], [0, 0, 1], [...AZURE, 0.6]); marks.vert([x + (r - 0.0012) * Math.cos(a), y + (r - 0.0012) * Math.sin(a), z], [0, 0, 1], [...AZURE, 0.6]); }
    for (let k = 0; k < n; k++) { const b = i0 + k * 2; marks.I.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
    const c = 0.0034, w = 0.0006;
    marks.poly([[x - c - w, y - c + w, z], [x - c + w, y - c - w, z], [x + c + w, y + c - w, z], [x + c - w, y + c + w, z]], [...AZURE, 0.6], [0, 0, 1]);
    marks.poly([[x + c - w, y - c - w, z], [x + c + w, y - c + w, z], [x - c + w, y + c + w, z], [x - c - w, y + c - w, z]], [...AZURE, 0.6], [0, 0, 1]);
  }
  g.node({ name: P('field'), parent: root, mesh: mesh(P('field'), marks, M.mist), extras: NOSHADOW });
  return { A, D };
}
// a track that is drawn as the particle goes: `pieces` segments, each shown when the particle reaches it
function drawnTrack(clip, name, parent, pts, kind, { t0, t1, hold, end, seed, dot = true }) {
  const P = resample(pts, 0.002), L = lengthOf(P), n = Math.max(4, Math.round(L / 0.008));
  g.node({ name, parent });
  const cum = [0]; for (let k = 1; k < P.length; k++) cum.push(cum[k - 1] + v3.len(v3.sub(P[k], P[k - 1])));
  const at = (s) => { let k = 1; while (k < P.length - 1 && cum[k] < s) k++; return v3.lerp(P[k - 1], P[k], (s - cum[k - 1]) / Math.max(1e-9, cum[k] - cum[k - 1])); };
  for (let i = 0; i < n; i++) {
    const a = (i / n) * L, b = ((i + 1) / n) * L, seg = [];
    for (let k = 0; k < P.length; k++) if (cum[k] >= a && cum[k] <= b) seg.push(P[k]);
    seg.unshift(at(a)); seg.push(at(b));
    const t = mistTrack(`${name}_${i}`, name, seg, kind, seed + i);
    const ts = t0 + (t1 - t0) * (i + 0.5) / n;
    onOff(clip, `${name}_${i}_fresh`, [[ts, hold]], end); onOff(clip, `${name}_${i}_drops`, [[ts, hold]], end);
    onOff(clip, `${name}_${i}_spread`, [[hold, hold + 0.6]], end); onOff(clip, `${name}_${i}_fade`, [[hold + 0.6, hold + 1.2]], end);
  }
  if (dot) {
    sphereNode(`${name}_dot`, parent, P[0], 0.0025, MM.particle);
    const keys = []; for (let k = 0; k <= 24; k++) keys.push([t0 + (t1 - t0) * k / 24, ...at(L * k / 24)]);
    track(clip, `${name}_dot`, 'translation', [[0, ...P[0]], ...keys, [end, ...P[P.length - 1]]]);
    onOff(clip, `${name}_dot`, [[t0, t1]], end, 0.0025);
  }
  return { L, P };
}
{
  const and = g.node({ name: 'anderson', t: [1.4, 0.12, 1.4] });
  uprightChamber(and, 'and_', 0.006, MM.lead);
  // up from below with radius 0.14 m, curving to the left (B into the picture, positive charge: v × B points left)
  const into = [0, 0, -1], n = [0, 0, 1];             // turning about +z by a positive angle turns up into left
  const below = arcPts([0.05, -0.084, 0], [-0.18, 1, 0], n, () => 0.14, 0.095);
  const p1 = below[below.length - 1];
  // the part in the plate is hidden by the plate; continue from its top face
  const d1 = v3.norm(v3.sub(p1, below[below.length - 2]));
  const yTop = 0.003, s = (yTop - p1[1]) / d1[1], p2 = v3.add(p1, v3.mul(d1, Math.max(0, s)));
  const yBot = -0.003, sb = (yBot - below[0][1]);
  void into; void sb;
  const belowCut = below.filter((p) => p[1] < yBot);
  const above = arcPts(p2, d1, n, () => 0.051, 0.06);
  drawnTrack('positron', 'and_below', 'anderson', belowCut, 'electron', { t0: 0.5, t1: 1.6, hold: 5.6, end: AND_LOOP, seed: 3200 });
  drawnTrack('positron', 'and_above', 'anderson', above, 'electron', { t0: 1.65, t1: 2.4, hold: 5.6, end: AND_LOOP, seed: 3300 });
  empty('label_and_plate', 'anderson', [0.07, 0.003, 0.015]);
  empty('label_and_below', 'anderson', belowCut[Math.floor(belowCut.length * 0.4)]);
  empty('label_and_above', 'anderson', above[Math.floor(above.length * 0.6)]);
  empty('label_and_field', 'anderson', [0.06, -0.06, 0.017]);
  empty('label_and_coil', 'anderson', [0.155, 0.08, -0.015]);
}

// ================================================================ neddermeyer: the muon, 1937
// After Neddermeyer and Anderson (facts.md, items 69 to 74): a platinum plate 1 cm thick across the chamber. Two kinds of
// particle: shower particles, absorbed in the plate, and single particles that lose little of their energy in it. The
// two events and their curvatures are the model's pictures of the two groups, not tracks from their photographs.
const NED_LOOP = 9;
{
  const ned = g.node({ name: 'nedd', t: [-1.4, 0.12, 1.4] });
  uprightChamber(ned, 'ned_', 0.01, MM.platinum);
  const n = [0, 0, 1], rnd = mulberry32(1937);
  // event 1: an electron from above makes a shower in the plate: several short tracks spray out below
  const e1 = arcPts([-0.06, 0.084, 0], [0.12, -1, 0], n, () => -0.3, 0.079);
  drawnTrack('penetrate', 'ned_e', 'nedd', e1, 'electron', { t0: 0.3, t1: 1.0, hold: 3.6, end: NED_LOOP, seed: 3700 });
  const top = e1[e1.length - 1];
  for (let k = 0; k < 6; k++) {
    const a = rad(-90 + (k - 2.5) * 11 + (rnd() - 0.5) * 6), L = 0.02 + rnd() * 0.05;
    const p0 = [top[0] + (rnd() - 0.5) * 0.006, -0.0055, 0];
    const pts = arcPts(p0, [Math.cos(a), Math.sin(a), 0], n, () => (k % 2 ? 0.06 : -0.06) * (1 + rnd()), L);
    drawnTrack('penetrate', `ned_s${k}`, 'nedd', pts.filter((p) => Math.abs(p[0]) < 0.083 && p[1] > -0.084), 'electron', { t0: 1.05, t1: 1.35 + 0.05 * k, hold: 3.6, end: NED_LOOP, seed: 3710 + k * 20, dot: false });
  }
  // event 2: a single particle that crosses the plate and loses little
  const m1 = arcPts([0.05, 0.084, 0], [-0.08, -1, 0], n, () => 0.6, 0.079);
  const m2 = arcPts([m1[m1.length - 1][0] - 0.001, -0.0055, 0], v3.norm(v3.sub(m1[m1.length - 1], m1[m1.length - 2])), n, () => 0.55, 0.079);
  drawnTrack('penetrate', 'ned_m1', 'nedd', m1, 'muon', { t0: 4.6, t1: 5.2, hold: 8.2, end: NED_LOOP, seed: 3800 });
  drawnTrack('penetrate', 'ned_m2', 'nedd', m2, 'muon', { t0: 5.25, t1: 5.85, hold: 8.2, end: NED_LOOP, seed: 3900 });
  empty('label_ned_plate', 'nedd', [0.07, 0.005, 0.015]);
  empty('label_ned_shower', 'nedd', [top[0], -0.04, 0]);
  empty('label_ned_single', 'nedd', [0.045, -0.045, 0]);
}

// ================================================================ compare: a cloud chamber and a bubble chamber
// Side by side, schematic: droplets of liquid in a gas (cloud chamber) and bubbles of gas in a liquid (bubble chamber).
// The bubble chamber's track also shows an interaction in the liquid, which is far denser. The model's own picture.
{
  const cmp = g.node({ name: 'compare', t: [0, 0.1, -1.4] });
  const R = 0.05, H = 0.15, rnd = mulberry32(1952);
  for (const [x, name, mat] of [[-0.075, 'cmp_gas', M.tank], [0.075, 'cmp_liquid', MM.liquid]]) {
    const geo = new Geo().lathe([[R, -H / 2], [R, H / 2]], 40).rotate(quat.axis([1, 0, 0], -Math.PI / 2)).translate([x, 0, 0]);
    geo.merge(new Geo().disc(R, 0, 40, null).rotate(quat.axis([1, 0, 0], -Math.PI / 2)).translate([x, H / 2, 0]));
    g.node({ name, parent: cmp, mesh: mesh(name, geo, mat, false), extras: NOSHADOW });
    const rim = new Geo();
    for (const y of [-H / 2, H / 2]) rim.merge(new Geo().annulus(R - 0.001, R + 0.001, 0, 48, [...linRgb(0.55, 0.72, 0.85), 0.6]).rotate(quat.axis([1, 0, 0], -Math.PI / 2)).translate([x, y, 0]));
    g.node({ name: `${name}_rim`, parent: cmp, mesh: mesh(`${name}_rim`, rim, M.edge), extras: NOSHADOW });
  }
  // the cloud chamber's track: droplets
  const gasPts = arcPts([-0.1, 0.065, 0.0], [0.35, -1, 0.1], [0, 0, 1], () => 0.5, 0.135, 0.003);
  const drops = [], dropR = [];
  for (const p of gasPts) for (let k = 0; k < 2; k++) { drops.push(v3.add(p, [(rnd() - 0.5) * 0.002, (rnd() - 0.5) * 0.002, (rnd() - 0.5) * 0.002])); dropR.push(0.0011 + rnd() * 0.0005); }
  balls('cmp_drops', 'compare', drops, dropR, M.drop);
  // the bubble chamber's track: bubbles, and an interaction that sends out two more tracks
  const liqA = arcPts([0.05, 0.065, 0.0], [0.35, -1, 0.1], [0, 0, 1], () => 0.5, 0.07, 0.003);
  const v = liqA[liqA.length - 1], d = v3.norm(v3.sub(v, liqA[liqA.length - 2]));
  const liqB = arcPts(v, quat.rotate(quat.axis([0, 0, 1], 0.45), d), [0, 0, 1], () => 0.12, 0.06, 0.003);
  const liqC = arcPts(v, quat.rotate(quat.axis([0, 0, 1], -0.5), d), [0, 0, 1], () => -0.09, 0.06, 0.003);
  const bub = [], bubR = [];
  for (const p of [...liqA, ...liqB, ...liqC]) if (Math.hypot(p[0] - 0.075, p[2]) < R - 0.004 && Math.abs(p[1]) < H / 2 - 0.004) { bub.push(p); bubR.push(0.0016 + rnd() * 0.0006); }
  balls('cmp_bubbles', 'compare', bub, bubR, MM.bubble);
  empty('label_cmp_gas', 'compare', [-0.075, H / 2, 0]);
  empty('label_cmp_liquid', 'compare', [0.075, H / 2, 0]);
  empty('label_cmp_drops', 'compare', gasPts[Math.floor(gasPts.length * 0.6)]);
  empty('label_cmp_bubbles', 'compare', v);
}

// ---------------------------------------------------------------- what the model spends and draws (stats.json)
const statsOf = ({ glb, json, compressed, raw, spend, steps, toggle }) => {
  let tris = 0, drawn = 0;
  const meshTris = json.meshes.map((m) => m.primitives.reduce((a, p) => a + json.accessors[p.indices].count / 3, 0));
  for (const n of json.nodes) { if (n.mesh == null) continue; tris += meshTris[n.mesh]; drawn++; }
  const parentOf = new Map(); json.nodes.forEach((n, i) => { for (const c of n.children || []) parentOf.set(c, i); });
  const toggled = new Set(toggle);
  const perStep = Object.fromEntries(steps.map((s) => {
    let t = 0;
    json.nodes.forEach((n, i) => {
      if (n.mesh == null) return;
      for (let k = i; k != null; k = parentOf.get(k)) { const nm = json.nodes[k].name; if (toggled.has(nm) && !s.show.includes(nm)) return; }
      t += meshTris[n.mesh];
    });
    return [s.id, Math.round(t)];
  }));
  const kb = (v) => Math.round(v / 102.4) / 10;
  return {
    bytes: glb.length, sha256: createHash('sha256').update(glb).digest('hex'), rawBufferBytes: raw,
    spendKB: Object.fromEntries(Object.entries(spend).map(([k, v]) => [k, kb(v)])),
    nodes: json.nodes.length, nodesWithMesh: drawn, meshes: json.meshes.length, materials: json.materials.length, textures: (json.textures || []).length,
    clips: json.animations.map((a) => `${a.name}:${a.channels.length}`), trianglesIfAllShown: Math.round(tris), trianglesByStep: perStep, meshoptViews: compressed,
    extensionsUsed: json.extensionsUsed, extensionsRequired: json.extensionsRequired || [],
    steps: steps.length, toggled: toggle.length,
  };
};
return { clips, anchors, stats: statsOf };
}
