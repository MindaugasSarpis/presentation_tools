// visuals export scienced: a library visual as a Scienced explainer folder (content/explainers/<slug>/ form):
// explainer.json (manifest format 1), scene.glb, scene-contract.json, share.jpg, fallback/<preset>.jpg,
// NOTICE.txt. The glb holds the grains the stage draws: this version's data, the stage's mapping, its
// colours (linear, as glTF wants them) and each grain's brightness (its shader's alpha, lhcb-shaded's
// lighting baked in), in metres, +Y up. docs/visuals/scienced-export.md is the contract with Scienced.
//
// Routes for the grains (Scienced's stock viewer has no point sprites):
//   points     glTF POINTS, a node per group; extras.grains (size, sizeUnit, maxSize, blend, alphaScale,
//              near, twinkle, cover, lod, mobile) for the viewer's grains hook; a viewer without the hook
//              draws 1 px dots
//   instanced  EXT_mesh_gpu_instancing (used, not required) of a small octahedron a grain, coloured per
//              instance: the stock viewer, thinned to --max-grains
// Themes: dark (default): additive grains on extras.stageBackground, as the talks draw them; light:
// normal blending on the page's colour, the colours darkened (a different picture: say so to readers).
// Deterministic: grains thinned and ordered by a seeded generator, positions quantised, the glb laid out
// in a fixed order; the same visual version and options give the same bytes.
import { mkdirSync, writeFileSync, existsSync, rmSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { Glb, quantise, mortonOrder, rng, ready, r6 } from './glb.mjs';

export const FOV = 50;            // the stage's vertical field of view (its frames are 16:9)
// Scienced frames 16:10 and keeps a step's fov vertical: the fov that keeps the stage's 16:9 width
export const STEP_FOV = Math.round(2 * Math.atan(Math.tan(FOV / 2 * Math.PI / 180) * (16 / 9) / (16 / 10)) * 180 / Math.PI * 10) / 10;
export const BACKGROUND = '#050507';   // the stage's blue palette's base (stage/palette.js), behind the goldens
const LIGHT_BODY = '#ece6da';         // the globe's inner sphere on the light theme: a shade under Scienced's cream page
const CHUNKS = 16;                // LOD chunks: any prefix of a primitive at a chunk boundary is a uniform thinning
const PARTS = ['velo', 'pipe', 'rich1', 'ut', 'magnet', 'scifi', 'rich2', 'ecal', 'hcal', 'muon'];
const D2R = Math.PI / 180;
const hex = (h) => { const n = parseInt(String(h).replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
// three's Color(hex) under colour management: sRGB → linear
const lin = (h) => hex(h).map((c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const mix3 = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
// the shaders' hash(aSeed * 9.0) with aSeed a uniform random number: here, a seeded one
const hashOf = (random) => () => { const x = Math.sin(random() * 9 * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };

// Int16 [x, y, z, part] in mm (the lhcb plugin's format; `unit` mm a count: lis-module 1.1.0 stores tenths)
// → the stage's frame in metres: the stage draws W(x, y, z) = [z·S, y·S·T, x·S·T] in its units (S units a
// metre); divided by S that is [z, y·T, x·T] m.
function readBin(buf, T, unit = 1) {
  const raw = new Int16Array(buf.buffer, buf.byteOffset, buf.byteLength / 2), n = raw.length / 4, U = unit / 1000;
  const pos = new Float32Array(n * 3), part = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const x = raw[i * 4] * U, y = raw[i * 4 + 1] * U, z = raw[i * 4 + 2] * U;
    pos[i * 3] = z; pos[i * 3 + 1] = y * T; pos[i * 3 + 2] = x * T; part[i] = raw[i * 4 + 3];
  }
  return { n, pos, part };
}

// A grain's diameter in metres that matches the stage's look: the stage draws a grain size·72·(H/900)/depth
// px wide; a world diameter d at that depth is d·H/(2·tan(fov/2)·depth) px, so d = size·72/900·2·tan(fov/2)
// stage units, over S for metres.
export const grainMetres = (size, S) => r6(size * 72 / 900 * 2 * Math.tan(FOV / 2 * D2R) / S);

// A recipe returns { S, pos (Float32, metres), groups, body? }. A group: { name, subs: [{ suffix, idx, size (m),
// rgb(i) → linear [r, g, b], bright(i) → the shader's alpha (may pass 1) }], look: { maxSize, near (m), twinkle, cover } }.
export const RECIPES = {
  // lis-module/builder.js's MODULE_VERT at rest (step 1, the front long past), without what depends on the
  // view (a sheet seen edge-on stepping back, the lamp's glint, the far end's fog: Scienced's camera moves
  // on its own): a = alpha·(0.86 + 0.14·hash)·partAlpha, times mix(shade, 1, |n·key|)·(1 + edge·rim) on a
  // sheet with col·mix(0.82, 1.05, |n·key|), times (1 + 0.5·edge) on a line, times 0.62 where a grain has no
  // face; size·partSize; cap 14 px, near fade 1-3 units, twinkle 0.14. A file without shapes (1.0.0's) is
  // drawn as grains without faces.
  'lis-module': (v, data) => {
    const o = v.object, S = o.scale ?? 8, T = o.stretch ?? 1, h = hashOf(rng(7));
    const { n, pos, part } = readBin(data(o.src), T, o.unit ?? 1);
    const shape = o.shape ? data(o.shape) : null;
    const seed = Float32Array.from({ length: n }, h);
    // the builder's `dither` (a file in whole millimetres: each grain spread within its face's plane, an edge's
    // across its mean normal; here in metres, from a seeded generator, so the export stays the same bytes)
    const Dm = (Number(o.dither) || 0) / 1000;
    if (Dm > 0 && shape) {
      const rd = rng(11);
      for (let i = 0; i < n; i++) {
        if (shape[i * 4 + 3] === 255) continue;
        const nx = shape[i * 4 + 2] / 127.5 - 1, ny = shape[i * 4 + 1] / 127.5 - 1, nz = shape[i * 4] / 127.5 - 1;
        if (nx * nx + ny * ny + nz * nz <= 0.25) continue;
        const ax = Math.abs(nx) <= Math.abs(ny) && Math.abs(nx) <= Math.abs(nz) ? [1, 0, 0] : Math.abs(ny) <= Math.abs(nz) ? [0, 1, 0] : [0, 0, 1];
        let ux = ny * ax[2] - nz * ax[1], uy = nz * ax[0] - nx * ax[2], uz = nx * ax[1] - ny * ax[0];
        const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
        const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux;
        const a = (rd() * 2 - 1) * Dm, b = (rd() * 2 - 1) * Dm;
        pos[i * 3] += a * ux + b * vx; pos[i * 3 + 1] += (a * uy + b * vy) * T; pos[i * 3 + 2] += (a * uz + b * vz) * T;
      }
    }
    const K = o.key || [0.5, 0.45, -0.74], kl = Math.hypot(...K), Kn = K.map((x) => x / kl);
    const shade = o.shade ?? 0.3, edge = o.edge ?? 0.9, alpha = o.alpha ?? 0.5;
    // → [gain, colour factor]: the shape's x, y, z are the stage's z, y, x (as the positions)
    const face = (i) => {
      if (!shape) return [0.62, 1];
      const rim = shape[i * 4 + 3] / 255;
      if (rim > 0.998) return [1 + 0.5 * edge, 1];
      const nx = shape[i * 4 + 2] / 255 * 2 - 1, ny = shape[i * 4 + 1] / 255 * 2 - 1, nz = shape[i * 4] / 255 * 2 - 1, nn = nx * nx + ny * ny + nz * nz;
      if (nn <= 0.25) return [0.62, 1];
      const lit = Math.abs((nx * Kn[0] + ny * Kn[1] + nz * Kn[2]) / Math.sqrt(nn));
      return [(shade + (1 - shade) * lit) * (1 + edge * rim), 0.82 + 0.23 * lit];
    };
    const look = { maxSize: o.near?.size ?? 14, near: [(o.near?.from ?? 1) / S, (o.near?.to ?? 3) / S], twinkle: 0.14, cover: false };
    const groups = new Map();
    for (const [slot, g] of Object.entries(v.export.scienced.groups)) {
      const k = PARTS.indexOf(slot), p = o.parts[slot] || {};
      const base = lin(p.color || o.color || '#9cc4ff'), pa = p.alpha ?? 1;
      groups.set(k, { name: g.name, look,
        subs: [{ suffix: '', idx: [], size: grainMetres((o.size ?? 0.55) * (p.size ?? 1), S), rgb: (i) => { const f = face(i)[1]; return base.map((c) => Math.min(1, c * f)); }, bright: (i) => alpha * (0.86 + 0.14 * seed[i]) * pa * face(i)[0] }] });
    }
    for (let i = 0; i < n; i++) groups.get(part[i])?.subs[0].idx.push(i);
    const out = [...groups.values()];
    // the light injection system's light at rest (lis-module-pulse, step 1: the block and its fibre a faint
    // white line, base 0.07 times its alpha; cap 20 px, near 1-3 units)
    const pulse = v.companions?.find((c) => c.type === 'lis-module-pulse');
    if (pulse) {
      const idx = []; for (let i = 0; i < n; i++) if (part[i] === 5 || part[i] === 7) idx.push(i);
      const pa = pulse.alpha ?? 0.8;
      out.push({ name: 'lis_light', look: { maxSize: 20, near: [1 / S, 3 / S], twinkle: 0.14, cover: false },
        subs: [{ suffix: '', idx, size: grainMetres(pulse.size ?? 0.7, S), rgb: () => lin(pulse.color || '#ffffff'), bright: () => pa * 0.07 }] });
    }
    return { S, pos, groups: out };
  },
  // lhcb-shaded/builder.js's DET_VERT at rest (step 1, no collision): a = alpha·(0.55 + 0.45·hash)·w(part)
  // (the person: gain·(1 − 0.6·edge)), lit: a·mix(shade, 1, |n·L|)·(1 + edgeGain·edge), col·mix(0.8, 1.05, |n·L|);
  // edge grains 0.75 the size (a sub-node of their own); cap 10 px, near fade 2.5-7 units, twinkle 0.14, cover
  'lhcb-shaded': (v, data, opts = {}) => {
    const o = v.object, S = o.scale ?? 1.2, T = o.stretch ?? 1, h = hashOf(rng(7));
    const { n, pos, part } = readBin(data(o.src), T);
    const shape = data(o.shape), seed = Float32Array.from({ length: n }, h);
    const L = o.light3 || [-0.35, 0.75, 0.55], ll = Math.hypot(...L), Ln = L.map((x) => x / ll);
    const shade = o.shade ?? 0.45, edgeGain = o.edgeGain ?? 0.8, alpha = o.alpha ?? 0.5, person = o.person || {};
    const lit = (i) => {
      const nx = shape[i * 4 + 2] / 255 * 2 - 1, ny = shape[i * 4 + 1] / 255 * 2 - 1, nz = shape[i * 4] / 255 * 2 - 1, nn = nx * nx + ny * ny + nz * nz;
      return nn > 0.25 ? Math.abs((nx * Ln[0] + ny * Ln[1] + nz * Ln[2]) / Math.sqrt(nn)) : null;
    };
    const edge = (i) => shape[i * 4 + 3] / 255;
    const groups = new Map();
    for (const [slot, g] of Object.entries(v.export.scienced.groups)) {
      const k = slot === 'person' ? 10 : PARTS.indexOf(slot);
      const w = k === 10 ? 1 : k === 1 ? 0 : k === 0 ? 0.25 : k >= 7 ? 1.4 : 1;
      if (w === 0) continue;   // the beam pipe: not drawn (the builder's w = 0)
      const base = lin(k === 10 ? (person.color || '#d6e8ff') : (o.parts?.[k] || o.color || '#5b93ff'));
      const rgb = (i) => { const l = lit(i); return l == null ? base : base.map((c) => Math.min(1, c * (0.8 + 0.25 * l))); };
      const bright = (i) => {
        let a = alpha * (0.55 + 0.45 * seed[i]) * (k === 10 ? (person.gain ?? 1) * (1 - 0.6 * edge(i)) : w);
        const l = lit(i);
        if (l != null) a *= (shade + (1 - shade) * l) * (1 + edgeGain * edge(i) * (k === 10 ? 0 : 1));
        return a;
      };
      const size = grainMetres(o.size ?? 1, S);
      groups.set(k, { name: g.name, look: { maxSize: 10, near: [2.5 / S, 7 / S], twinkle: 0.14, cover: true },
        subs: [{ suffix: '_faces', idx: [], size, rgb, bright }, { suffix: '_edges', idx: [], size: r6(size * 0.75), rgb, bright }] });
    }
    for (let i = 0; i < n; i++) { const g = groups.get(part[i]); if (g) g.subs[edge(i) > 0.5 ? 1 : 0].idx.push(i); }
    const out = [...groups.values()];
    // The step that focuses one part (LPPM's click, the builder's uFocus = 1; lhcb-shaded 1.1.0's `focus`): that
    // part white, weighed by focus.gain, a face seen edge-on from the focus preset's camera left focus.graze
    // of its light (the builder takes each frame's view; an export is one set of colours, so it takes the
    // preset's), its edges × (1 + focus.edge), its grains focus.size the size; every other part × focus.rest,
    // the person × focus.person. Scienced shows and hides nodes but cannot change a node's colour, so the focus
    // is nodes of its own, hidden on the other steps: `<part>_focus`, `context` (every 8th grain of the rest at
    // rest · 8^(1/2.2): a grain emits (rgb·a)^2.2, so the same light from fewer grains) and `person_dim`.
    const fx = opts.focus === false ? null : v.export.scienced.focus;
    if (fx) {
      const k0 = PARTS.indexOf(fx.part), fg = groups.get(k0), pg = groups.get(10), look = fg.look;
      const sub = (suffix, idx, size, rgb, bright) => ({ suffix, idx, size, rgb, bright });
      const white = () => [1, 1, 1];
      const F = { gain: 1, size: 0.5, graze: 0.3, edge: 1.2, rest: 0.12, person: 0.5, ...(o.focus || {}) };
      const cam = v.presets[fx.preset] || {}, cy = (cam.yaw || 0) * D2R, cp = (cam.pitch || 0) * D2R;
      const view = [Math.cos(cp) * Math.sin(cy), Math.sin(cp), Math.cos(cp) * Math.cos(cy)];
      const smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
      const facing = (i) => {
        const nx = shape[i * 4 + 2] / 255 * 2 - 1, ny = shape[i * 4 + 1] / 255 * 2 - 1, nz = shape[i * 4] / 255 * 2 - 1, nn = nx * nx + ny * ny + nz * nz;
        return nn > 0.25 ? Math.abs((nx * view[0] + ny * view[1] + nz * view[2]) / Math.sqrt(nn)) : 1;
      };
      out.push({ name: `${fx.part}_focus`, hidden: true, look, subs: fg.subs.map((s0) => sub(s0.suffix, s0.idx, r6(s0.size * F.size), white,
        (i) => s0.bright(i) * F.gain * (F.graze + (1 - F.graze) * smooth(facing(i) / 0.6)) * (1 + F.edge * edge(i)))) });
      const ctx = [[], []];
      for (const [k, g] of groups) if (k !== k0 && k !== 10) g.subs.forEach((s0, e) => { for (const i of s0.idx) if (i % 8 === 0) ctx[e].push(i); });
      const brightOf = (i) => groups.get(part[i]).subs[edge(i) > 0.5 ? 1 : 0].bright(i);
      const rgbOf = (i) => groups.get(part[i]).subs[0].rgb(i);
      out.push({ name: 'context', hidden: true, look, subs: fg.subs.map((s0, e) => sub(s0.suffix, ctx[e], s0.size, rgbOf, (i) => brightOf(i) * F.rest * 8 ** (1 / 2.2))) });   // 1 grain in 8 carries the 8 grains' light: (a·k)^2.2 = 8·a^2.2
      if (pg) out.push({ name: 'person_dim', hidden: true, look, subs: pg.subs.map((s0) => sub(s0.suffix, s0.idx, s0.size, s0.rgb, (i) => s0.bright(i) * F.person)) });
    }
    return { S, pos, groups: out };
  },
  // The globe as globe/builder.js draws it at rest on step 1 at tier 0, on a sphere of the object's radius in
  // metres (S = 1), turned as the stage has it once its turn has settled (Rz(roll)·Rx(tilt)·Ry(−(lon − turn))).
  // Since 2.0.0 the grains are the bake's (globe-2.0.0.bin: places, kinds, the land's height and shade); the
  // shader's alpha and width per kind are EARTH_VERT's at the close view (uZ0 from the camera). Left out: what
  // depends on the view (the limb's fade and its halo, the day side, the gains by a line's spacing on screen)
  // and what moves (the sparks, the rings, the packets). The stage hides the far side in its shader, here a
  // dark inner sphere (`globe_body`) does. A width d px at uZ0 is the old size d·uZ0/72; cap 1.6 d, near fade
  // 0.5-1.5 units, no twinkle, coverage.
  globe: (v, data) => {
    const o = v.object, S = 1, R = o.radius ?? 3.8;
    const buf = data(o.src);
    if (buf.readUInt32LE(0) !== 0x45424c47) throw new Error('globe: not a globe 2 file: ' + o.src);
    const hn = buf.readUInt32LE(4), head = JSON.parse(buf.subarray(8, 8 + hn).toString('utf8')), at = 8 + hn;
    const dir = (lon, lat) => { const a = lon * D2R, b = lat * D2R; return [Math.cos(b) * Math.sin(a), Math.sin(b), Math.cos(b) * Math.cos(a)]; };
    const tilt = (o.tilt ?? 26) * D2R, roll = (o.roll ?? -8) * D2R, C = ((o.lon ?? 30) - (o.turn ?? 14)) * D2R;
    const rot = ([x, y, z]) => {
      [x, z] = [x * Math.cos(-C) + z * Math.sin(-C), -x * Math.sin(-C) + z * Math.cos(-C)];
      [y, z] = [y * Math.cos(tilt) - z * Math.sin(tilt), y * Math.sin(tilt) + z * Math.cos(tilt)];
      [x, y] = [x * Math.cos(roll) - y * Math.sin(roll), x * Math.sin(roll) + y * Math.cos(roll)];
      return [x, y, z];
    };
    const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
    const sm = (om) => { const k = clamp((om - 0.3) / 0.7, 0, 1); return k * k * (3 - 2 * k); };   // a long arc rises later (the builder's)
    const all = [];   // [x, y, z, rgb, bright]
    const kinds = {};
    const put = (kind, q, scale, rgb, bright) => { const r = rot(q); (kinds[kind] ||= []).push(all.length); all.push([r[0] * R * scale, r[1] * R * scale, r[2] * R * scale, rgb, bright]); };
    const color = lin(o.color || '#c4dcff'), hot = lin(o.hot || '#eef3ff'), lit = lin(o.lit || '#ffffff');
    const width = { coast: 2.0, lakes: 1.5, land: 1.6, land_mid: 1.6 * (0.28 / 0.155) ** 0.4, land_far: 1.6 * (0.42 / 0.155) ** 0.4, lithuania_land: 1.4, graticule: 1.2, outline: 2.4, cores: o.instCore ?? 3.8, arcs: 1.8 * (o.arcSize ?? 1) };
    for (let i = 0; i < head.count; i++) {
      const p = at + i * 8, q = dir(buf.readInt16LE(p) / 100, buf.readInt16LE(p + 2) / 100), kind = buf[p + 4] & 7, w = (buf[p + 4] >> 3) * 0.015;
      if (kind === 0) put('coast', q, 1.002, color, 0.85 * (o.coast ?? 1));
      else if (kind === 7) put('lakes', q, 1.002, color, 0.5 * (o.lakes ?? 1));
      else if (kind === 2) put('graticule', q, 1, color, 0.3 * (o.graticule ?? 1));
      else if (kind === 5) put('outline', q, 1.004, lit, 1.15 * (o.outlineGain ?? 1));
      else if (kind === 1 || kind === 6) {
        const e = buf[p + 5] / 255, sh = buf[p + 6] / 255;
        const tone = clamp(0.4 + 0.5 * e + (o.relief ?? 1) * 1.5 * (sh - 0.707), 0.12, 1), rgb = mix3(color, hot, clamp(1.15 * e + (sh - 0.707), 0, 1));
        if (kind === 6) put('lithuania_land', q, 1, mix3(rgb, lit, 0.8), 0.42 * (o.lithuania ?? 1));
        // the builder draws a land grain 1.6·(w/0.155)^0.4 px wide, w its spacing: here three widths (Europe's,
        // Eurasia's, the rest's), a node one width
        else put(w < 0.22 ? 'land' : w < 0.35 ? 'land_mid' : 'land_far', q, 1, rgb, (o.land ?? 1) * tone);
      }
    }
    // the institutes: a grain each, a place's about it in a sunflower (the builder's layout)
    const GA = Math.PI * (3 - Math.sqrt(5));
    for (const p of head.inst) {
      const d = dir(p.p[0] / 100, p.p[1] / 100), n = p.n || 1, vil = p.v ? 1 : 0;
      const e1 = Math.abs(d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0];
      const tx = [e1[1] * d[2] - e1[2] * d[1], e1[2] * d[0] - e1[0] * d[2], e1[0] * d[1] - e1[1] * d[0]], tl = Math.hypot(...tx);
      const ty = [d[1] * tx[2] - d[2] * tx[1], d[2] * tx[0] - d[0] * tx[2], d[0] * tx[1] - d[1] * tx[0]];
      // Vilnius, 2.3 times the others' width on the stage: here a knot of seven grains of their width (a node is
      // one width, and a node of one grain has no extent to quantise)
      const m = vil ? 7 : n, step = vil ? 0.0015 : 0.0036;
      for (let k = 0; k < m; k++) {
        const rr = m > 1 ? step * Math.sqrt(k + (vil ? 0 : 0.6)) : 0, ph = k * GA + 1;
        const q = [0, 1, 2].map((c) => d[c] + (tx[c] / tl * Math.cos(ph) + ty[c] / tl * Math.sin(ph)) * rr), l = Math.hypot(...q);
        put(vil ? 'vilnius' : 'cores', q.map((x) => x / l), 1.006, mix3(hot, lit, 0.75 + 0.25 * vil), 1);
      }
    }
    // the arcs' tracks, drawn whole; a dashed one's dashes where they stand at the start
    if (o.arcs?.length) {
      const A = dir(...(o.from || [25.28, 54.69]));
      for (const arc of o.arcs) {
        const B = dir(...arc.to), om = Math.max(1e-3, Math.acos(Math.min(1, A[0] * B[0] + A[1] * B[1] + A[2] * B[2]))), so = Math.sin(om);
        const N = Math.round(Math.max(110, Math.min(1300, om / D2R * 14))), dashes = Math.max(3, Math.round(om / D2R / 0.8));
        let nx = A[1] * B[2] - A[2] * B[1], ny = A[2] * B[0] - A[0] * B[2], nz = A[0] * B[1] - A[1] * B[0];
        const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
        for (let k = 0; k < N; k++) {
          const s = (k + 0.5) / N, ph = (s * dashes) % 1;
          if (arc.dash && ph > 0.55) continue;
          const wa = Math.sin((1 - s) * om) / so, wb = Math.sin(s * om) / so, bell = Math.sin(Math.PI * s), side = arc.side ?? 0;
          const q = [A[0] * wa + B[0] * wb + nx * side * bell, A[1] * wa + B[1] * wb + ny * side * bell, A[2] * wa + B[2] * wb + nz * side * bell], l = Math.hypot(...q);
          put('arcs', q.map((x) => x / l), 1.004 + (arc.lift ?? 0.16) * Math.pow(bell, 0.85 + 0.6 * sm(om)), lit, (arc.dash ? 0.9 : 0.8) * (1 - 0.45 * clamp((s - 0.9) / 0.1, 0, 1)));
        }
      }
    }
    width.vilnius = width.cores;
    const Z0 = 0.9 * R;
    const groups = Object.entries(kinds).map(([kind, idx]) => ({
      name: v.export.scienced.groups[kind]?.name || kind,
      look: { maxSize: Math.round(width[kind] * 1.6 * 10) / 10, near: [0.5 / S, 1.5 / S], twinkle: 0, cover: true },
      subs: [{ suffix: '', idx, size: grainMetres(width[kind] * (o.size ?? 1) * Z0 / 72, S), rgb: (i) => all[i][3], bright: (i) => all[i][4] }],
    }));
    const pos = new Float32Array(all.length * 3);
    all.forEach((g, i) => pos.set(g.slice(0, 3), i * 3));
    return { S, pos, groups, body: { name: 'globe_body', radius: R * 0.99 } };
  },
};

export const camPoint = (p, S) => {
  const at = p.at || [0, 0, 0], yaw = (p.yaw ?? 0) * D2R, pitch = (p.pitch ?? 0) * D2R, d = p.dist ?? 10;
  const eye = [at[0] + d * Math.sin(yaw) * Math.cos(pitch), at[1] + d * Math.sin(pitch), at[2] + d * Math.cos(yaw) * Math.cos(pitch)];
  return { eye: eye.map((x) => r6(x / S)), look: at.map((x) => r6(x / S)) };
};

// ---- the scene ------------------------------------------------------------------------------------

// A scene spec's unit (visual.json `spec`: generated from scene.yaml) goes through the engine's Scienced target
// (lib/engine/targets/scienced.mjs), which takes its grains from the compiler and encodes them here.
const specTarget = () => import('../engine/targets/scienced.mjs');
// A spec unit goes through the spec route (lib/engine/targets/scienced.mjs) when its scene names scienced in its
// targets; one that does not and keeps a data-route recipe (globe 2.0.1: visual.export.scienced from 2.0.0, read
// from its data file) is exported by that recipe as before.
const viaSpec = (v) => {
  if (!v.spec) return false;
  const f = join(v.dir, 'scene.json');
  const targets = existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')).targets || ['stage'] : ['stage'];
  return targets.includes('scienced') || !RECIPES[v.id];
};

export async function buildScene(v, opts) {
  if (viaSpec(v)) return (await specTarget()).buildSpec(v.dir, opts);
  return encodeScene(v, opts);
}

// `made`: a recipe's result handed in whole (the spec target's grains) in place of RECIPES[v.id]; `meshopt: false`
// leaves the buffers plain (the spec target merges this glb into its own, which compresses it all once).
export async function encodeScene(v, { data, route = 'points', theme = 'dark', maxGrains = Infinity, mobileGrains = 120000, seed = 7, presets, focus = true, made = null, meshopt = true }) {
  await ready();
  const recipe = made ? () => made : RECIPES[v.id];
  if (!recipe) throw new Error(`${v.id}: no Scienced route (procedural, or not written yet); its fallback stills are what there is`);
  const { S, pos, groups, body } = recipe(v, data, { focus });
  const total = groups.reduce((s, g) => s + g.subs.reduce((t, x) => t + x.idx.length, 0), 0);
  const keep = Math.min(1, maxGrains / total);
  const mobileShare = Math.min(1, mobileGrains / Math.max(1, Math.min(total, maxGrains)));
  const dark = theme !== 'light';
  const glb = new Glb({ meshopt });
  if (route === 'points') glb.ext('KHR_mesh_quantization', true);
  glb.ext('KHR_materials_unlit');
  const root = glb.node({ name: v.id.replace(/-/g, '_'), extras: dark ? { visual: `${v.id}@${v.version}`, castShadow: false, stageBackground: BACKGROUND, fog: false, toneMapping: 'aces', exposure: 1.05 } : { visual: `${v.id}@${v.version}`, castShadow: false } });
  const random = rng(seed);
  const stats = { points: 0, groups: [] };
  const octa = new Map();
  for (const g of groups) {
    const subs = g.subs.filter((s) => s.idx.length);
    if (!subs.length) continue;
    const parent = subs.length > 1 ? glb.node({ name: g.name }, root) : root;
    let gm = 0, gmobile = 0;
    const cen = [0, 0, 0];
    for (const sub of subs) {
      // a seeded shuffle, the kept share, then LOD chunks each Morton-sorted: a prefix at a chunk boundary is uniform
      const idx = sub.idx.slice();
      for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
      const m = Math.max(1, Math.round(idx.length * keep)), kept = idx.slice(0, m);
      const sp = new Float32Array(m * 3);
      kept.forEach((i, j) => sp.set(pos.subarray(i * 3, i * 3 + 3), j * 3));
      const qz = quantise(sp);
      const order = [], lod = [];
      for (let c = 0; c < CHUNKS; c++) {
        const a = Math.floor(m * c / CHUNKS), b = Math.floor(m * (c + 1) / CHUNKS);
        if (b > a) order.push(...mortonOrder(qz.q, Array.from({ length: b - a }, (_, k) => a + k)));
        lod.push(b);
      }
      // brightness over alphaScale in COLOR_0.a: an additive grain may be brighter than 1
      let top = 0; for (const i of kept) top = Math.max(top, sub.bright(i));
      const alphaScale = dark ? Math.max(1, Math.ceil(top * 100) / 100) : 1;
      const q = new Int16Array(m * 3), col = new Uint8Array(m * 4);
      const to8 = (x) => Math.round(Math.max(0, Math.min(1, x)) * 255);
      order.forEach((j, k) => {
        const i = kept[j], c = sub.rgb(i), b = sub.bright(i);
        q.set(qz.q.subarray(j * 3, j * 3 + 3), k * 3);
        // the instanced route draws opaque octahedra and three's instanceColor drops alpha: the brightness goes
        // into the colour (an approximation of added light: the stage's overlapping grains sum)
        if (route === 'instanced') { const f = dark ? Math.min(1, b) : 0.35; col.set([to8(c[0] * f), to8(c[1] * f), to8(c[2] * f), 255], k * 4); }
        else col.set(dark ? [to8(c[0]), to8(c[1]), to8(c[2]), to8(b / alphaScale)] : [to8(c[0] * 0.35), to8(c[1] * 0.35), to8(c[2] * 0.35), to8(Math.min(1, b * 1.6))], k * 4);
      });
      // the mobile prefix: the last chunk boundary within the budget's share (at least the first chunk)
      const mobile = mobileShare >= 1 ? m : ([...lod].reverse().find((b) => b > 0 && b <= m * mobileShare) ?? lod.find((b) => b > 0) ?? m);
      const name = subs.length > 1 ? g.name + sub.suffix : g.name;
      const grains = { size: sub.size, sizeUnit: 'm', maxSize: g.look.maxSize, blend: dark ? 'additive' : 'normal', alphaScale, near: g.look.near.map(r6), twinkle: g.look.twinkle, cover: g.look.cover, lod, mobile };
      const material = glb.material({ name, pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: 1 }, ...(route === 'points' ? { alphaMode: 'BLEND' } : {}), extensions: { KHR_materials_unlit: {} } });
      if (route === 'points') {
        const P = glb.accessor({ array: q, type: 'VEC3', normalized: true, min: qz.min, max: qz.max });
        const Cc = glb.accessor({ array: col, type: 'VEC4', normalized: true });
        const mesh = glb.mesh({ name, primitives: [{ attributes: { POSITION: P, COLOR_0: Cc }, mode: 0, material }] });
        glb.node({ name, mesh, translation: qz.translation, scale: qz.scale, extras: { grains } }, parent);
      } else {
        // a small octahedron (the grain's diameter) per grain; translations float in metres (an instance
        // takes no node dequantisation), compressed by meshopt
        if (!octa.has(sub.size)) {
          const r = sub.size / 2;
          octa.set(sub.size, { P: glb.accessor({ array: new Float32Array([r, 0, 0, -r, 0, 0, 0, r, 0, 0, -r, 0, 0, 0, r, 0, 0, -r]), type: 'VEC3', min: [-r, -r, -r], max: [r, r, r] }),
            I: glb.accessor({ array: new Uint16Array([0, 2, 4, 2, 1, 4, 1, 3, 4, 3, 0, 4, 2, 0, 5, 1, 2, 5, 3, 1, 5, 0, 3, 5]), type: 'SCALAR', attribute: false }) });
        }
        const o8 = octa.get(sub.size);
        const t = new Float32Array(m * 3);
        for (let k = 0; k < m; k++) for (let a = 0; a < 3; a++) t[k * 3 + a] = qz.q[order[k] * 3 + a] / 32767 * qz.scale[a] + qz.translation[a];
        const Tt = glb.accessor({ array: t, type: 'VEC3' });
        const Cc = glb.accessor({ array: col, type: 'VEC4', normalized: true });
        const mesh = glb.mesh({ name, primitives: [{ attributes: { POSITION: o8.P }, indices: o8.I, material }] });
        glb.ext('EXT_mesh_gpu_instancing');
        glb.node({ name, mesh, extensions: { EXT_mesh_gpu_instancing: { attributes: { TRANSLATION: Tt, _COLOR_0: Cc } } }, extras: { grains } }, parent);
      }
      for (let a = 0; a < 3; a++) { let s = 0; for (let k = 0; k < m; k++) s += sp[k * 3 + a]; cen[a] += s; }
      gm += m; gmobile += mobile;
      stats.groups.push({ name, points: m, mobile, alphaScale });
    }
    // an empty at the group's centre, for a label an author adds in Scienced
    glb.node({ name: `label_${g.name}`, translation: cen.map((s) => r6(s / gm)) }, root);
    stats.points += gm;
  }
  // a dark inner sphere where the stage hides the far side in its shader (the globe)
  if (body) {
    const seg = 48, rings = 24, vtx = [], nrm = [], tri = [], r = body.radius;
    for (let j = 0; j <= rings; j++) for (let i = 0; i <= seg; i++) {
      const th = j / rings * Math.PI, ph = i / seg * Math.PI * 2, n3 = [Math.sin(th) * Math.sin(ph), Math.cos(th), Math.sin(th) * Math.cos(ph)];
      vtx.push(...n3.map((x) => r6(x * r))); nrm.push(...n3.map(r6));
    }
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; tri.push(a, b, a + 1, b, b + 1, a + 1); }
    const P = glb.accessor({ array: new Float32Array(vtx), type: 'VEC3', min: [-r, -r, -r], max: [r, r, r] });
    const N = glb.accessor({ array: new Float32Array(nrm), type: 'VEC3' });
    const I = glb.accessor({ array: new Uint16Array(tri), type: 'SCALAR', attribute: false });
    const material = glb.material({ name: body.name, pbrMetallicRoughness: { baseColorFactor: [...lin(dark ? BACKGROUND : LIGHT_BODY).map(r6), 1], metallicFactor: 0, roughnessFactor: 1 }, extensions: { KHR_materials_unlit: {} } });
    glb.node({ name: body.name, mesh: glb.mesh({ name: body.name, primitives: [{ attributes: { POSITION: P, NORMAL: N }, indices: I, material }] }), extras: { castShadow: false } }, root);
    stats.groups.push({ name: body.name, points: 0, mobile: 0, mesh: true });
  }
  const shots = [];
  for (const [pid, p] of Object.entries(v.presets)) {
    if (presets && !presets.includes(pid)) continue;
    const { eye, look } = camPoint(p, S);
    const id = pid.replace(/[^A-Za-z0-9_-]/g, '_');   // no '.': three's sanitizeNodeName strips it
    glb.node({ name: `cam_${id}`, translation: eye }, root);
    glb.node({ name: `look_${id}`, translation: look }, root);
    shots.push({ preset: pid, id });
  }
  const live = groups.filter((g) => g.subs.some((s) => s.idx.length));
  const toggles = live.map((g) => g.name).concat(body ? [body.name] : []);
  const shown = live.filter((g) => !g.hidden).map((g) => g.name).concat(body ? [body.name] : []);
  return { bytes: glb.bytes(), stats, shots, toggles, shown, extensions: [...glb.used].sort(), S, size: groups[0]?.subs[0]?.size };
}

// ---- the folder -----------------------------------------------------------------------------------

// Step ids: slugs of the preset names (Scienced's: lower case, digits and hyphens, 3 to 80), unique, never `credits`.
export function stepIds() {
  const ids = new Set(['credits']);
  return (s) => {
    let x = s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'view';
    while (x.length < 3) x += 'x';
    x = x.slice(0, 80);
    let y = x, k = 2; while (ids.has(y)) y = `${x.slice(0, 76)}-${k++}`;
    ids.add(y); return y;
  };
}

export const sha = (b) => createHash('sha256').update(b).digest('hex');
const focusOff = (opts) => opts.focus === false;

export async function exportScienced(v, opts) {
  if (viaSpec(v)) return (await specTarget()).exportSpec(v.dir, opts);
  const { out, route = 'points', theme = 'dark', ffmpeg = 'ffmpeg' } = opts;
  const scene = await buildScene(v, opts);
  const ex = v.export?.scienced || {};
  const slug = opts.slug || ex.slug || v.id;
  const dir = join(out, slug);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(join(dir, 'fallback'), { recursive: true });
  writeFileSync(join(dir, 'scene.glb'), scene.bytes);
  const groupNames = scene.toggles;
  const stepId = stepIds();
  const steps = scene.shots.map(({ preset, id }) => {
    const p = v.presets[preset];
    const show = (focusOff(opts) && ex.focus?.preset === preset ? null : ex.show?.[preset]) || scene.shown;
    return {
      id: stepId(preset),
      title: `TODO: ${p.note ? p.note.split(/[:(;]/)[0].trim().slice(0, 100) : preset}`,
      body: `TODO: the text for this view (preset \`${preset}\` of ${v.id}@${v.version}).`,
      camera: { position: `cam_${id}`, target: `look_${id}`, fov: STEP_FOV },
      show: show.filter((s) => groupNames.includes(s)), play: [], labels: [], facts: [],
    };
  });
  steps.push({
    id: 'credits', title: 'Credits', body: [ex.credits || v.credit || v.licence, `Made with slidev-addon-visuals ${v.id}@${v.version}.`].filter(Boolean).join('\n\n'),
    camera: steps[0].camera, show: steps[0].show, play: [], labels: [], facts: [],
  });
  const manifest = {
    format: 1,
    title: ex.title || `TODO: ${v.title}`.slice(0, 120),
    summary: ex.summary || `TODO: ${v.title}`.slice(0, 500).padEnd(10, '.'),
    shareStep: steps[0].id,
    scene: { model: './scene.glb', toggle: groupNames },
    steps,
    sources: (ex.sources || []).slice(0, 20),
  };
  writeFileSync(join(dir, 'explainer.json'), JSON.stringify(manifest, null, 2) + '\n');
  const contract = {
    file: 'scene.glb', units: 'metres', upAxis: '+Y (glTF)',
    camera: { verticalFovDeg: FOV, aspect: '16:9 (the stage\'s framing; Scienced letterboxes into 16:10)', note: 'Each step has cam_<id> (camera position) and look_<id> (target point) empties.' },
    stats: { bytes: scene.bytes.length, sha256: sha(scene.bytes), points: scene.stats.points, groups: scene.stats.groups, route, theme, extensions: scene.extensions },
    hints: {
      grains: 'node extras.grains { size (m), sizeUnit "m", maxSize (px at 900 high), blend, alphaScale (brightness = COLOR_0.a × alphaScale), near [m0, m1] (fade-in by camera distance), twinkle (tw = 1 − twinkle + twinkle·sin, held at 1 − twinkle when still; scales size and brightness), cover, lod (counts at the LOD chunk boundaries), mobile (a count to draw on a weak device) }; depthTest on, depthWrite off: the viewer\'s grains hook draws them; without it, POINTS are 1 px dots and instances flat octahedra',
      stageBackground: 'root extras (dark theme): the colour the talks draw the grains on; fog: false; toneMapping "aces" and exposure 1.05, the stage\'s',
      labels: 'label_<group> empties at each group\'s centre, for anchors',
    },
    toggleNodes: groupNames,
    steps: scene.shots.map(({ preset, id }, k) => ({ id: steps[k].id, preset, cam: `cam_${id}`, look: `look_${id}`, show: steps[k].show })),
    source: { visual: v.id, version: v.version, data: v.data, inputs: (v.inputs || []).map(({ name, sha256, url, licence }) => ({ name, sha256, url, licence })) },
  };
  writeFileSync(join(dir, 'scene-contract.json'), JSON.stringify(contract, null, 2) + '\n');
  // the stills: share.jpg (1200x630, the first preset) and fallback/<preset>.jpg (1600x900) from the goldens
  for (const { preset } of scene.shots) {
    const png = join(v.dir, 'golden', `${preset}.png`);
    if (!existsSync(png)) continue;
    jpeg(ffmpeg, png, join(dir, 'fallback', `${preset}.jpg`), null);
    if (preset === scene.shots[0].preset) jpeg(ffmpeg, png, join(dir, 'share.jpg'), 'crop=iw:iw*630/1200,scale=1200:630');
  }
  const notice = Object.keys(v.data || {}).find((f) => /NOTICE/.test(f));
  if (notice && opts.data) writeFileSync(join(dir, 'NOTICE.txt'), opts.data(notice));
  return { dir, manifest, contract, scene };
}

export function jpeg(ffmpeg, src, dst, vf) {
  const args = ['-hide_banner', '-loglevel', 'error', '-y', '-i', src, ...(vf ? ['-vf', vf] : []), '-q:v', '3', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:v', '+bitexact', dst];
  const r = spawnSync(ffmpeg, args, { stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`ffmpeg failed on ${src}`);
}
