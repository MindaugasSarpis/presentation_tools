// The helpers the Scienced explainers' world.mjs repeat (lib/scienced/kit.mjs): materials, meshes, nodes and anchors,
// clips (track, onOff), seeded random numbers, easing, meshes from the units' .mesh files, flat strokes and rings, and
// stats.json. Each helper is the units' own code, the same arithmetic in the same order, so a unit that takes it keeps
// its scene.glb and stats.json byte for byte (checked on 23 Dec 2026 for the eleven explainers then built). Options
// exist only where a unit's own copy differs in output; each names the unit it reproduces (tbd two-body-decay, cc
// cloud-chamber-explainer, cx colour-xray, dp dalitz-plot, web how-the-web-works, dip lhc-dipole, trig lhcb-trigger,
// pt one more unit of the explainers repository, pet pet-scanner, tpx timepix-chip, ts touch-screen).
//
// Every published model's bytes go through this file: an existing helper's arithmetic, defaults and key order never
// change. New behaviour is a new option (its default the old behaviour) or a new function, with a test.
//
//   import { scene, statsOf, rad, mulberry32, ease, glide, smooth, smoothClamp, roundTo, readMesh, normalsOf, rect,
//            stroke, ring, NOSHADOW, BLEND, BOTH } from 'slidev-addon-visuals/lib/scienced/kit.mjs';
//   export async function build(g, ctx) {
//     const { anchors, clips, pbr, unlit, mesh, put, empty, track, onOff } = scene(g);
//     ...
//     return { clips, anchors, stats: (o) => statsOf(o, { mid: { hand: { ... } } }) };
//   }
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { v3, TAU } from './shapes.mjs';

// ---------------------------------------------------------------- shared objects
// Spread into a material (pbr/unlit copy them) or written as a node's extras (JSON: the same text). Frozen, so a unit
// that ever wrote into one would fail loudly instead of changing every unit's bytes.
export const NOSHADOW = Object.freeze({ castShadow: false });
export const BLEND = Object.freeze({ alphaMode: 'BLEND' });
export const BOTH = Object.freeze({ doubleSided: true });

// ---------------------------------------------------------------- pure helpers (identical in every unit that has them)
export const rad = (d) => (d * Math.PI) / 180;
// the form of tbd/cc/web/trig/pt/ts; pet's and tpx's `let a = seed >>> 0` form gives the same numbers for every seed
// (ToInt32 and ToUint32 agree modulo 2^32, and `(a + 0x6d2b79f5) | 0` reads a only modulo 2^32)
export const mulberry32 = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
/** Keys of an eased move from a to b between t0 and t1. */
export const glide = (t0, t1, a, b, n = 6) => Array.from({ length: n + 1 }, (_, k) => [t0 + (t1 - t0) * k / n, ...v3.lerp(a, b, ease(k / n))]);
// two smoothsteps: cx/dip/ts do not clamp, trig/pt do (they differ outside 0..1, so both stay)
export const smooth = (k) => k * k * (3 - 2 * k);
export const smoothClamp = (k) => { const t = Math.min(1, Math.max(0, k)); return t * t * (3 - 2 * t); };
/** v rounded to 1/k: roundTo(1000) is trig's and ts's r3, roundTo(10000) cc's and cx's r4, roundTo(1e6) dp's r6. */
export const roundTo = (k) => (v) => Math.round(v * k) / k;
/** Box–Muller as tbd's lib/kinematics.mjs and tpx's lib/timepix.mjs draw it (pt, pet and trig draw theirs otherwise). */
export const gauss = (rnd) => { const u = 1 - rnd(), v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

// ---------------------------------------------------------------- meshes from files
// 'MESH', uint32 header length, JSON header, float32 positions, uint16 indices, a byte of occlusion a vertex.
// grid: the positions' binary grid, 8192 (pt, pet) or 16384 (ts). cx's file has parts and stays cx's own.
export function readMesh(file, { grid = 8192 } = {}) {
  const b = readFileSync(file);
  if (b.subarray(0, 4).toString() !== 'MESH') throw new Error(`${file}: not a mesh`);
  const hl = b.readUInt32LE(4), head = JSON.parse(b.subarray(8, 8 + hl).toString());
  const P = new Float32Array(head.vertices * 3), I = new Uint16Array(head.triangles * 3);
  let o = 8 + hl;
  for (let i = 0; i < P.length; i++, o += 4) P[i] = Math.round(b.readFloatLE(o) * grid) / grid;
  for (let i = 0; i < I.length; i++, o += 2) I[i] = b.readUInt16LE(o);
  const AO = new Uint8Array(b.subarray(o, o + head.vertices));
  if (AO.length !== head.vertices) throw new Error(`${file}: no occlusion bytes`);
  return { head, P, I, AO };
}
// smooth normals, weighted by the triangles' areas, on a binary grid (1/256) so they pack well (cx, pt, pet, ts)
export function normalsOf(P, I) {
  const N = new Float64Array(P.length);
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3;
    const n = v3.cross([P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]]);
    for (const k of [a, b, c]) { N[k] += n[0]; N[k + 1] += n[1]; N[k + 2] += n[2]; }
  }
  const out = new Float32Array(P.length);
  for (let i = 0; i < N.length; i += 3) { const n = v3.norm([N[i], N[i + 1], N[i + 2]]); for (let k = 0; k < 3; k++) out[i + k] = Math.round(n[k] * 256) / 256; }
  return out;
}

// ---------------------------------------------------------------- flat marks in a plane z, facing +z
export const rect = (geo, x0, y0, x1, y1, z, c) => geo.poly([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], c, [0, 0, 1]);
/** A line `w` wide through pts (only x, y read); col: rgba or a function of 0..1 along it; closed joins its ends.
 *  ts's stroke, dp's stroke; cx's line is stroke(geo, pts.map(([x, y]) => B(x, y, z)), w, col, z). */
export const stroke = (geo, pts, w, col, z = 0, closed = false) => {
  const n = pts.length, i0 = geo.count, at = (k) => pts[closed ? (k + n) % n : Math.max(0, Math.min(n - 1, k))];
  const count = closed ? n + 1 : n;
  for (let k = 0; k < count; k++) {
    const a = at(k - 1), b = at(k + 1), p = at(k);
    const d = v3.norm([b[0] - a[0], b[1] - a[1], 0]), nn = [-d[1] * w / 2, d[0] * w / 2];
    const c = typeof col === 'function' ? col(k / (n - 1)) : col;
    geo.vert([p[0] - nn[0], p[1] - nn[1], z], [0, 0, 1], c); geo.vert([p[0] + nn[0], p[1] + nn[1], z], [0, 0, 1], c);
  }
  for (let k = 0; k < count - 1; k++) { const a = i0 + k * 2; geo.I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  return geo;
};
/** A flat ring round [x, y]: dp's ring (n 32); ts's is ring(..., z, 40), cx's ring(geo, B(c[0], c[1]), r0, r1, col, z, 72). */
export const ring = (geo, [x, y], r0, r1, col, z, n = 32) => {
  const i0 = geo.count;
  for (let s = 0; s <= n; s++) { const a = (s / n) * TAU; geo.vert([x + r0 * Math.cos(a), y + r0 * Math.sin(a), z], [0, 0, 1], col); geo.vert([x + r1 * Math.cos(a), y + r1 * Math.sin(a), z], [0, 0, 1], col); }
  for (let s = 0; s < n; s++) { const a = i0 + s * 2; geo.I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  return geo;
};

// ---------------------------------------------------------------- the helpers that write into g
/**
 * scene(g, opts) → the closures a build makes on g, and the anchors and clips it returns.
 *   unlitGeo   mesh()'s default for leaving normals out: true (most units), false (pet, tpx, web's meshOf)
 *   material   mesh()'s default material, a value or a function read at the call (tbd: () => M.solid, dp: () => FLAT)
 *   anchorGrid empty()'s rounding of t: 1e4 (cc's r4), 1e6 (dp's r6); none by default
 *   valueGrid  track()'s rounding of the values: 1e5 (cc); none by default
 *   onOffStart what onOff() does with an interval that starts at 0: 'bump' (a key off at 0, on at 0.001: cx, trig, pt,
 *              pet, tpx, ts) or 'on' (one key on at 0: tbd, web; cc's own shift() gives this too)
 *   off        onOff()'s scale when gone: [0, 0, 0], or web's TINY [0.001, 0.001, 0.001]
 */
export function scene(g, { unlitGeo = true, material, anchorGrid = null, valueGrid = null, onOffStart = 'bump', off = [0, 0, 0] } = {}) {
  const anchors = [], clips = {};
  const defaultMaterial = typeof material === 'function' ? material : () => material;

  // materials: the arguments' fields in the units' order (name, pbrMetallicRoughness, extensions, then `more`)
  const pbr = (name, rgb, metallic, roughness, more = {}) => g.material({ name, pbrMetallicRoughness: { baseColorFactor: rgb.length === 4 ? rgb : [...rgb, 1], metallicFactor: metallic, roughnessFactor: roughness }, ...more });
  // pt's form: more.tex becomes the base colour texture; without a `tex` key it writes what the other units' unlit writes
  const unlit = (name, rgba, more = {}) => g.material({
    name, pbrMetallicRoughness: { baseColorFactor: rgba.length === 4 ? rgba : [...rgba, 1], metallicFactor: 0, roughnessFactor: 1, ...(more.tex != null ? { baseColorTexture: { index: more.tex } } : {}) },
    extensions: { KHR_materials_unlit: {} }, ...Object.fromEntries(Object.entries(more).filter(([k]) => k !== 'tex')),
  });

  // meshes and nodes. how: true/false (normals left out or not, flat as the 5th argument: pet), or Geo.out's options (tpx, web)
  const mesh = (name, geo, mat = defaultMaterial(), how = unlitGeo, flat = false) =>
    g.mesh(name, [{ geo: geo.out(typeof how === 'object' ? how : { unlit: how, flat }), material: mat }]);
  /** tbd's put: a node with its own mesh, casting no shadow. The mesh is written before the node, as in tbd. */
  const put = (name, parent, geo, { t, r, s, material: mat } = {}) => g.node({ name, parent, t, r, s, mesh: mesh(name, geo, mat), extras: NOSHADOW });
  const empty = anchorGrid
    ? (name, parent, t) => { anchors.push(name); return g.node({ name, parent, t: t.map((v) => Math.round(v * anchorGrid) / anchorGrid) }); }
    : (name, parent, t) => { anchors.push(name); return g.node({ name, parent, t }); };

  // clips: times on a millisecond, the same time twice spread by a millisecond
  const track = (clip, node, path, keys, step = false) => {
    const times = [], values = [];
    for (const [t, ...v] of keys) {
      let tt = Math.round(t * 1000) / 1000;
      if (times.length && tt <= times[times.length - 1]) tt = Math.round((times[times.length - 1] + 0.001) * 1000) / 1000;
      times.push(tt); values.push(...(valueGrid ? v.flat().map((x) => Math.round(x * valueGrid) / valueGrid) : v.flat()));
    }
    (clips[clip] ??= []).push({ node, path, times, values, step });
  };
  /** Shown (at `full`) in the given intervals, gone otherwise; `end` is the clip's length. */
  const onOff = (clip, node, intervals, end, full = 1) => {
    const f = typeof full === 'number' ? [full, full, full] : full;
    const keys = onOffStart === 'on' ? [[0, ...(intervals.length && intervals[0][0] <= 0 ? f : off)]] : [[0, ...off]];
    for (const [a, b] of intervals) { if (onOffStart !== 'on' || a > 0) keys.push([a, ...f]); if (b < end) keys.push([b, ...off]); }
    keys.push([end, ...(intervals.length && intervals[intervals.length - 1][1] >= end ? f : off)]);
    track(clip, node, 'scale', keys, true);
  };

  return { anchors, clips, NOSHADOW, BLEND, BOTH, pbr, unlit, mesh, put, empty, track, onOff };
}

// ---------------------------------------------------------------- stats.json
/**
 * statsOf(out, opts) → what the model spends and draws; out is toGlb's result with the steps and the toggle list.
 *   omit  keys the unit's stats do not have: tbd ['nodesWithMesh', 'textures', 'instances'], cc ['instances'],
 *         tpx ['trianglesIfAllShown']
 *   mid   the unit's own keys, after meshoptViews (dp samples, tbd peakSample, trig example+colliding, pt body+scan+
 *         synchrotron, pet crystals, ts hand)
 *   tail  the unit's own keys at the very end (pet hero, tpx wireBonds+scale)
 * A node's instances are counted by its first instancing attribute (cc reads TRANSLATION: the first one when present).
 */
export function statsOf({ glb, json, compressed, raw, spend, steps, toggle }, { omit = [], mid = {}, tail = {} } = {}) {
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
  const all = {
    bytes: glb.length, sha256: createHash('sha256').update(glb).digest('hex'), rawBufferBytes: raw,
    spendKB: Object.fromEntries(Object.entries(spend).map(([k, v]) => [k, kb(v)])),
    nodes: json.nodes.length, nodesWithMesh: drawn, meshes: json.meshes.length, materials: json.materials.length, textures: (json.textures || []).length,
    clips: json.animations.map((a) => `${a.name}:${a.channels.length}`), instances: inst, trianglesIfAllShown: Math.round(tris), trianglesByStep: perStep, meshoptViews: compressed,
  };
  for (const k of omit) delete all[k];
  return {
    ...all, ...mid,
    extensionsUsed: json.extensionsUsed, extensionsRequired: json.extensionsRequired || [],
    steps: steps.length, toggled: toggle.length, ...tail,
  };
}
