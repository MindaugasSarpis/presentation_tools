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
  felt: pbr('felt', linRgb(0.34, 0.10, 0.12), 0, 0.95),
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
function trackLife(clip, t, end) {
  const { name } = t, t0 = t.t0;
  let s = t0;
  const wrap = (a, b) => (b <= end ? [[a, b]] : [[a, end], [0, b - end]].filter(([x, y]) => y > x));
  for (const [st, , , d] of STAGES) {
    const iv = wrap(s, s + d).sort((p, q) => p[0] - q[0]);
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
// Sizes are this model's own (facts.md: what is drawn from a source and what is not): a tank 30 × 20 cm and 15 cm
// high on a plate 34 × 24 cm, a tray of dry ice below it, the felt strip along the top inside, a lamp at one end.
const TW = 0.30, TD = 0.20, TH = 0.15, PW = 0.34, PD = 0.24, PT = 0.006, GLASS = 0.004;
const LAYER = 0.012;                                         // the sensitive layer above the plate, m (facts.md)
function chamberPiece(root, prefix, { tray = true, lamp = true } = {}) {
  const P = (s) => `${prefix}${s}`;
  // the plate: black on top, bare metal at its edges
  const plate = new Geo().box([0, -PT / 2, 0], [PW, PT, PD]);
  g.node({ name: P('plate_edge'), parent: root, mesh: mesh(P('plate_edge'), plate, M.alu, false), extras: NOSHADOW });
  const top = new Geo().poly([[-PW / 2 + 0.003, 0.0002, PD / 2 - 0.003], [PW / 2 - 0.003, 0.0002, PD / 2 - 0.003], [PW / 2 - 0.003, 0.0002, -PD / 2 + 0.003], [-PW / 2 + 0.003, 0.0002, -PD / 2 + 0.003]], undefined, [0, 1, 0]);
  g.node({ name: P('plate'), parent: root, mesh: mesh(P('plate'), top, M.plate, false), extras: NOSHADOW });
  // the tank, upside down on the plate: five clear walls and their edges
  const tank = new Geo();
  tank.box([0, TH - GLASS / 2, 0], [TW, GLASS, TD]);
  for (const s of [-1, 1]) { tank.box([s * (TW / 2 - GLASS / 2), TH / 2, 0], [GLASS, TH - GLASS, TD]); tank.box([0, TH / 2, s * (TD / 2 - GLASS / 2)], [TW - 2 * GLASS, TH - GLASS, GLASS]); }
  g.node({ name: P('tank'), parent: root, mesh: mesh(P('tank'), tank, M.tank, false), extras: NOSHADOW });
  const e = 0.0016, edges = new Geo();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) edges.box([sx * (TW / 2 - e / 2), TH / 2, sz * (TD / 2 - e / 2)], [e, TH, e]);
  for (const y of [e / 2, TH - e / 2]) for (const s of [-1, 1]) { edges.box([0, y, s * (TD / 2 - e / 2)], [TW, e, e]); edges.box([s * (TW / 2 - e / 2), y, 0], [e, e, TD]); }
  g.node({ name: P('tank_edge'), parent: root, mesh: mesh(P('tank_edge'), edges, M.edge), extras: NOSHADOW });
  // the felt strip round the top inside
  const felt = new Geo(), fh = 0.025, ft = 0.005, fy = TH - GLASS - fh / 2;
  for (const s of [-1, 1]) { felt.box([s * (TW / 2 - GLASS - ft / 2), fy, 0], [ft, fh, TD - 2 * GLASS]); felt.box([0, fy, s * (TD / 2 - GLASS - ft / 2)], [TW - 2 * GLASS - 2 * ft, fh, ft]); }
  g.node({ name: P('felt'), parent: root, mesh: mesh(P('felt'), felt, M.felt, false), extras: NOSHADOW });
  if (tray) {
    // the insulated tray, its near side cut away to show the dry ice under the plate
    const TY = 0.05, tw = 0.36, td = 0.26, wall = 0.02, trayG = new Geo(), cut = new Geo();
    trayG.box([0, -PT - TY + wall / 2, 0], [tw, wall, td]);
    trayG.box([-tw / 2 + wall / 2, -PT - TY / 2, 0], [wall, TY, td]).box([tw / 2 - wall / 2, -PT - TY / 2, 0], [wall, TY, td]);
    trayG.box([0, -PT - TY / 2, -td / 2 + wall / 2], [tw - 2 * wall, TY, wall]);
    cut.box([0, -PT - TY + 0.008, td / 2 - wall / 2], [tw - 2 * wall, 0.016, wall]);
    g.node({ name: P('tray'), parent: root, mesh: mesh(P('tray'), trayG, M.tray, false), extras: NOSHADOW });
    g.node({ name: P('tray_cut'), parent: root, mesh: mesh(P('tray_cut'), cut, M.trayCut, false), extras: NOSHADOW });
    // pellets of dry ice: short cylinders, lying in the tray
    const rnd = mulberry32(11), ice = new Geo();
    for (let i = 0; i < 150; i++) {
      const x = (rnd() - 0.5) * (tw - 2 * wall - 0.02), z = (rnd() - 0.5) * (td - 2 * wall - 0.02), y = -PT - TY + wall + 0.006 + rnd() * 0.022;
      const L = 0.012 + rnd() * 0.012, r = 0.0045 + rnd() * 0.0015;
      const c = new Geo().tubeX(-L / 2, L / 2, r, r, 7, [1, 1, 1, 1], [1, 1, 1, 1], true);
      c.C = null;
      const q = quat.mul(quat.axis([0, 1, 0], rnd() * TAU), quat.axis([0, 0, 1], (rnd() - 0.5) * 0.6));
      c.rotate(q).translate([x, y, z]); ice.merge(c);
    }
    g.node({ name: P('ice'), parent: root, mesh: mesh(P('ice'), ice, M.ice, false), extras: NOSHADOW });
    empty(P('label_ice'), root, [0.06, -PT - 0.03, td / 2]);
    empty(P('label_tray'), root, [-tw / 2, -PT - 0.04, td / 2]);
  }
  if (lamp) {
    // the lamp's lens (the housing is the draft's part `lamp`), and its light: a flat fan just above the plate
    const lens = new Geo().disc(0.014, 0, 20, null).rotate(quat.axis([0, 1, 0], -Math.PI / 2)).translate([-TW / 2 - 0.021, 0.022, 0]);
    g.node({ name: P('lens'), parent: root, mesh: mesh(P('lens'), lens, M.lens), extras: NOSHADOW });
    const beam = new Geo(), x0 = -TW / 2 - 0.02, x1 = TW / 2 - GLASS, y0 = 0.022;
    const fan = (y, a) => beam.poly([[x0, y0, -0.012], [x1, y, -TD / 2 + GLASS], [x1, y, TD / 2 - GLASS], [x0, y0, 0.012]], [[1, 0.97, 0.88, a], [1, 0.97, 0.88, 0], [1, 0.97, 0.88, 0], [1, 0.97, 0.88, a]], [0, 1, 0]);
    fan(0.004, 0.16); fan(0.03, 0.08);
    g.node({ name: P('light'), parent: root, mesh: mesh(P('light'), beam, M.beam), extras: NOSHADOW });
    empty(P('label_lamp'), root, [-TW / 2 - 0.03, 0.05, 0]);
  }
  empty(P('label_plate'), root, [TW / 2 - 0.03, 0.0, TD / 2]);
  empty(P('label_tank'), root, [TW / 2, TH * 0.7, TD / 2]);
  empty(P('label_felt'), root, [-TW / 4, TH - GLASS - 0.012, TD / 2 - GLASS]);
}

// random tracks in the layer, the same each build
function trackPath(kind, rnd, { at, heading, len } = {}) {
  const h = rad(heading ?? rnd() * 360), d = [Math.cos(h), 0, Math.sin(h)];
  const y = 0.003 + rnd() * (LAYER - 0.006);
  const p0 = at ? [at[0], y, at[1]] : [(rnd() - 0.5) * (TW - 0.06), y, (rnd() - 0.5) * (TD - 0.06)];
  if (kind === 'alpha') {
    const L = len ?? 0.035 + rnd() * 0.012, pts = [p0];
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
function kindSet(kind, seed, hero, others) {
  const set = `tracks_${kind}`;
  g.node({ name: set, parent: chamber });
  const rnd = mulberry32(seed);
  const h = mistTrack(`${kind}_hero`, set, trackPath(kind, rnd, hero), kind, seed + 1);
  h.t0 = 0.3; trackLife(set, h, LOOP);
  others.forEach((t0, i) => { const t = mistTrack(`${kind}_${i}`, set, trackPath(kind, rnd), kind, seed + 10 + i); t.t0 = t0; trackLife(set, t, LOOP); });
  return h;
}
kindSet('alpha', 300, { at: [-0.03, 0.01], heading: 20, len: 0.042 }, [2.1, 4.6, 7.2]);
kindSet('muon', 400, { at: [0.0, 0.0], heading: -15, len: 0.28 }, [3.4, 6.8]);
kindSet('electron', 500, { at: [-0.02, 0.0], heading: 10, len: 0.10 }, [2.5, 5.2, 7.9]);
empty('label_alpha', chamber, [-0.03 + 0.042 * Math.cos(rad(20)) / 2, 0.01, 0.01 + 0.042 * Math.sin(rad(20)) / 2]);
empty('label_muon', chamber, [0.08, 0.01, -0.02]);
empty('label_electron', chamber, [-0.02, 0.01, 0.0]);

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
