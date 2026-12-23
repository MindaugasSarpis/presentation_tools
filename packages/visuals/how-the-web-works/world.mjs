// The escape of how-the-web-works' scene spec (scene.yaml, part `world`, form gltf-builder): everything the explainer
// draws but the NeXT computer's case (the spec's one solid part). Isolated objects on the model's black backdrop, each
// piece under its own node, far enough from the others that a step's camera sees only the one it shows:
//
//   laptop   a laptop at life size, its screen showing a page with a link (screen_a) and, after the click, the first
//            web page, info.cern.ch/hypertext/WWW/TheProject.html as CERN serves it (screen_b); a pointer; the address
//            taken apart into its scheme, host and path (url)
//   dns      the name looked up: the laptop, a resolver and the three name servers it asks (the root, ch, cern.ch)
//   packet   one request packet taken apart (IP header, TCP header, the request) and the two packets of the answer
//   ladder   a time diagram between the laptop in Vilnius and the server at CERN: the handshake, the request, the
//            answer, on the times measured on 23 December 2026; and how long light takes in a straight fibre
//   route    the routers that answered a trace from Vilnius to CERN, in a row, a packet going from one to the next
//   cable    a fibre-optic cable cut open (a loose-tube cable, 20 times life size)
//   fibre    one fibre, 1000 times life size: coating, cladding, core, and pulses of light in it
//   server   a rack of servers, one answering: the request in, the answer out
//   files    the page of 1992 (one file) beside a page of today made of many files
//   tls      the same request as plain text and encrypted, its addresses readable in both
//   layers   the internet (cables, routers, packets of all kinds) and the Web above it (pages and links)
//   next     the NeXT computer's ribs and sticker (its case is the draft's part), the proposal of March 1989
//   freed    CERN's statement of 30 April 1993, and many pages joined by links
//
// What is drawn from a source: the first page's text and links (CERN's restored copy), the addresses and the times
// (our own measurement, 23 Dec 2026), the fibre's sizes (Corning SMF-28 Ultra), the number of routers that answered,
// the NeXT computer's size and its sticker's words, the proposal's title. What is this model's own (facts.md): the
// laptop, the rack, the cable's make-up (a typical loose-tube cable), every layout, colour and speed of motion, the
// look of the pages of today and the names of their files.
//
// Light. Scienced's stage has no bloom and no additive blending, so whatever glows is unlit, some of it alpha
// blended. Nothing casts a shadow (`castShadow: false`).
//
//   build(g, ctx) → { clips, anchors, stats }
import { createHash } from 'node:crypto';
import { Geo, v3, quat, lin, TAU } from '../lib/scienced/shapes.mjs';
import { encodePng } from '../lib/png.mjs';
import { lit, COLS, ROWS, ADV, LINE } from './lib/font.mjs';

const rad = (d) => (d * Math.PI) / 180;
const smooth = (k) => k * k * (3 - 2 * k);
const mulberry32 = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const rgba8 = (hex, a = 255) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255, a]; };

// ---------------------------------------------------------------- the pieces' places (metres)
export const AT = {
  laptop: [0, 0, 0], dns: [20, 0, 0], packet: [40, 0, 0], ladder: [60, 0, 0], route: [80, 0, 0], cable: [100, 0, 0],
  fibre: [120, 0, 0], server: [140, 0, 0], files: [160, 0, 0], tls: [180, 0, 0], layers: [200, 0, 0], next: [220, 0, 0],
  freed: [240, 0, 0],
};

// ---------------------------------------------------------------- the palette (sRGB hex; the stage is #050507)
const C = {
  paper: '#c9d2de', paperDim: '#8e98a6', ink: '#2a2f38', link: '#4fa3ff', linkLit: '#9fd0ff',
  amber: '#f0a640', amberDeep: '#b8731c', green: '#7ddc9a', cyan: '#8fd4ff', blue: '#5b8fd6', fibre: '#6f93c9',
  red: '#e0503c', screenBg: '#f4f6f9', chrome: '#dfe3ea', bar: '#ffffff', grey: '#9aa3b0', white: '#f2f4f7',
  caseDark: '#1d2026', caseMid: '#30343c', alu: '#9aa0a8', key: '#1b1d22', led: '#5fe08a', ledBlue: '#58a8ff',
  jacket: '#15171b', aramid: '#d9b54a', gel: '#cfd8e0', member: '#c9c4b4',
};
// the TIA-598 colour code of fibres and buffer tubes, in order
const TIA = ['#2f6fdf', '#f08a24', '#3bb54a', '#8a5a2b', '#8c959e', '#f2f2f2', '#e03030', '#222222', '#f2d230', '#8a4fd0', '#f2a0b8', '#3fd6d0'];

export async function build(g, ctx) {
const anchors = [];
const NOSHADOW = { castShadow: false };

// ---------------------------------------------------------------- materials
const pbr = (name, hex, metallic, roughness, more = {}, alpha = 1) => g.material({ name, pbrMetallicRoughness: { baseColorFactor: [...lin(hex), alpha], metallicFactor: metallic, roughnessFactor: roughness }, ...more });
const unlitM = (name, rgba, more = {}) => g.material({ name, pbrMetallicRoughness: { baseColorFactor: rgba, metallicFactor: 0, roughnessFactor: 1 }, extensions: { KHR_materials_unlit: {} }, ...more });
const BLEND = { alphaMode: 'BLEND' }, BOTH = { doubleSided: true };
const M = {
  vc: pbr('painted', '#ffffff', 0, 0.62),                         // vertex colours, lit
  vcSatin: pbr('satin', '#ffffff', 0.25, 0.42),
  vcMetal: pbr('metal', '#ffffff', 0.7, 0.36),
  light: unlitM('light', [1, 1, 1, 1], BOTH),                       // vertex colours, unlit, opaque
  glow: unlitM('glow', [1, 1, 1, 1], { ...BLEND, ...BOTH }),         // vertex colours and alpha, unlit
  glass: pbr('glass', '#cfe6ee', 0, 0.08, { ...BLEND, ...BOTH }, 0.16),
  paper: pbr('paper_plain', C.paper, 0, 0.8, BOTH),
};
// a vertex colour: '#hex' → linear rgba
const col = (hex, a = 1) => [...lin(hex), a];

// ---------------------------------------------------------------- text into textures
// A page of text drawn with lib/font.mjs at k pixels a cell: lines of [text, '#rgb'] runs; rects; the PNG.
class Raster {
  constructor(w, h, bg) { this.w = w; this.h = h; this.px = new Uint8Array(w * h * 4); this.fill(0, 0, w, h, bg); }
  fill(x, y, w, h, c) {
    const x0 = Math.max(0, Math.round(x)), y0 = Math.max(0, Math.round(y)), x1 = Math.min(this.w, Math.round(x + w)), y1 = Math.min(this.h, Math.round(y + h));
    for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) this.px.set(c, (j * this.w + i) * 4);
  }
  // text at (x, y) (top left of the first cell), k pixels a cell; returns the width in pixels
  text(x, y, str, c, k) {
    [...str].forEach((ch, ci) => {
      for (let r = 0; r < ROWS; r++) for (let q = 0; q < COLS; q++) if (lit(ch, q, r)) this.fill(x + (ci * ADV + q) * k, y + r * k, k, k, c);
    });
    return ([...str].length * ADV - 1) * k;
  }
  // runs: [[text, color], ...] on one line
  runs(x, y, runs, k) { let cx = x; for (const [t, c] of runs) { this.text(cx, y, t, c, k); cx += [...t].length * ADV * k; } return cx - x; }
  ring(cx, cy, r, w, c) { for (let j = Math.floor(cy - r - w); j <= cy + r + w; j++) for (let i = Math.floor(cx - r - w); i <= cx + r + w; i++) { const d = Math.hypot(i + 0.5 - cx, j + 0.5 - cy); if (Math.abs(d - r) < w / 2 && i >= 0 && j >= 0 && i < this.w && j < this.h) this.px.set(c, (j * this.w + i) * 4); } }
  line(x0, y0, x1, y1, w, c) { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0)); for (let s = 0; s <= n; s++) { const t = s / Math.max(1, n); this.fill(x0 + (x1 - x0) * t - w / 2, y0 + (y1 - y0) * t - w / 2, w, w, c); } }
  png() { return encodePng(this.w, this.h, this.px); }
}
const texMat = new Map();
// a texture's material: unlit (a screen, a card that is read) or lit (paper); MASK where the raster is transparent
const textured = (name, raster, { unlit = true, mask = false, sampler = 'clamp' } = {}) => {
  const t = g.texturePng(raster.png(), name, sampler);
  const m = g.material({
    name, pbrMetallicRoughness: { baseColorTexture: { index: t }, metallicFactor: 0, roughnessFactor: unlit ? 1 : 0.85 },
    ...(unlit ? { extensions: { KHR_materials_unlit: {} } } : {}), ...(mask ? { alphaMode: 'MASK', alphaCutoff: 0.5 } : {}),
  });
  texMat.set(name, m);
  return m;
};
// a flat quad w × h, centred, facing +z, its texture upright
const quadGeo = (w, h, z = 0) => {
  const geo = new Geo();
  const P = [[-w / 2, -h / 2, z], [w / 2, -h / 2, z], [w / 2, h / 2, z], [-w / 2, h / 2, z]], UV = [[0, 1], [1, 1], [1, 0], [0, 0]];
  const i0 = geo.count; P.forEach((p, k) => geo.vert(p, [0, 0, 1], null, UV[k])); geo.I.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
  return geo;
};
const quadMesh = (name, w, h, material, lit = false) => g.mesh(name, [{ geo: quadGeo(w, h).out({ unlit: !lit }), material }]);

// A card: lines of text on a coloured ground (or none: mask), `cell` metres a font cell. Returns { mesh, w, h }.
// lines: [{ runs: [[text, '#hex']], big?: n }] or plain strings (in `fg`)
function card(name, lines, { cell = 0.004, fg = C.white, bg = null, pad = 2, k = 4, unlit = true, border = null, minCols = 0 } = {}) {
  const L = lines.map((l) => (typeof l === 'string' ? { runs: [[l, fg]] } : Array.isArray(l) ? { runs: l } : l));
  const colsOf = (l) => l.runs.reduce((a, [t]) => a + [...t].length, 0) * ADV * (l.big ?? 1);
  const wc = Math.max(minCols, ...L.map(colsOf)) - 1 + 2 * pad;
  const hc = L.reduce((a, l) => a + LINE * (l.big ?? 1), 0) - (LINE - ROWS) + 2 * pad;
  const ras = new Raster(wc * k, hc * k, bg ? rgba8(bg) : [0, 0, 0, 0]);
  if (border) { const b = rgba8(border); ras.fill(0, 0, wc * k, k, b); ras.fill(0, (hc - 1) * k, wc * k, k, b); ras.fill(0, 0, k, hc * k, b); ras.fill((wc - 1) * k, 0, k, hc * k, b); }
  let y = pad;
  for (const l of L) { ras.runs(pad * k, y * k, l.runs.map(([t, c]) => [t, rgba8(c)]), k * (l.big ?? 1)); y += LINE * (l.big ?? 1); }
  const m = textured(name, ras, { unlit, mask: !bg });
  return { mesh: quadMesh(name, wc * cell, hc * cell, m, !unlit), w: wc * cell, h: hc * cell };
}
const place = (name, parent, made, t, r) => g.node({ name, parent, t, r, mesh: made.mesh, extras: NOSHADOW });
const empty = (name, parent, t) => { anchors.push(name); return g.node({ name, parent, t }); };
const meshOf = (name, geo, material, opts = {}) => g.mesh(name, [{ geo: geo.out(opts), material }]);
const solid = (name, parent, geo, material, t, r) => g.node({ name, parent, t, r, mesh: meshOf(name, geo, material), extras: NOSHADOW });
const unlitNode = (name, parent, geo, material, t, r) => g.node({ name, parent, t, r, mesh: meshOf(name, geo, material, { unlit: true }), extras: NOSHADOW });

// geometry helpers
const rect = (geo, x0, y0, x1, y1, z, c) => geo.poly([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], c, [0, 0, 1]);
// a flat arrow from a to b (in the plane z), shaft width w, head length hl and width hw
const arrow = (geo, a, b, w, hl, hw, c, z = 0) => {
  const d = v3.norm([b[0] - a[0], b[1] - a[1], 0]), n = [-d[1], d[0], 0], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const s = [a[0] + d[0] * (L - hl), a[1] + d[1] * (L - hl)];
  geo.poly([[a[0] + n[0] * w / 2, a[1] + n[1] * w / 2, z], [a[0] - n[0] * w / 2, a[1] - n[1] * w / 2, z], [s[0] - n[0] * w / 2, s[1] - n[1] * w / 2, z], [s[0] + n[0] * w / 2, s[1] + n[1] * w / 2, z]].reverse(), c, [0, 0, 1]);
  geo.poly([[s[0] + n[0] * hw / 2, s[1] + n[1] * hw / 2, z], [s[0] - n[0] * hw / 2, s[1] - n[1] * hw / 2, z], [b[0], b[1], z]].reverse(), c, [0, 0, 1]);
  return geo;
};
// a tube along a polyline (round, seg sides), radius r; c: rgba or function of 0..1 along it
const tubePath = (geo, pts, r, seg, c) => {
  const i0 = geo.count, n = pts.length;
  let prevN = null;
  pts.forEach((p, k) => {
    const a = pts[Math.max(0, k - 1)], b = pts[Math.min(n - 1, k + 1)], d = v3.norm(v3.sub(b, a));
    let nn = prevN ? v3.norm(v3.sub(prevN, v3.mul(d, v3.dot(prevN, d)))) : v3.norm(v3.cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
    prevN = nn; const bb = v3.cross(d, nn);
    const cc = typeof c === 'function' ? c(k / (n - 1)) : c;
    for (let s = 0; s <= seg; s++) { const ang = (s / seg) * TAU, o = v3.add(v3.mul(nn, Math.cos(ang)), v3.mul(bb, Math.sin(ang))); geo.vert(v3.add(p, v3.mul(o, r)), o, cc); }
  });
  for (let k = 0; k < n - 1; k++) for (let s = 0; s < seg; s++) { const a = i0 + k * (seg + 1) + s, b = a + seg + 1; geo.I.push(a, b, a + 1, a + 1, b, b + 1); }
  return geo;
};
// a quadratic Bézier sampled at n+1 points
const bez = (a, m, b, n) => Array.from({ length: n + 1 }, (_, k) => { const t = k / n, u = 1 - t; return [u * u * a[0] + 2 * u * t * m[0] + t * t * b[0], u * u * a[1] + 2 * u * t * m[1] + t * t * b[1], u * u * a[2] + 2 * u * t * m[2] + t * t * b[2]]; });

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
  const keys = [[0, ...(intervals.length && intervals[0][0] <= 0 ? f : [0, 0, 0])]];
  for (const [a, b] of intervals) { if (a > 0) keys.push([a, ...f]); if (b < end) keys.push([b, 0, 0, 0]); }
  keys.push([end, ...(intervals.length && intervals[intervals.length - 1][1] >= end ? f : [0, 0, 0])]);
  track(clip, node, 'scale', keys, true);
};
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
/** Keys of an eased move from a to b between t0 and t1. */
const glide = (t0, t1, a, b, n = 6) => Array.from({ length: n + 1 }, (_, k) => [t0 + (t1 - t0) * k / n, ...v3.lerp(a, b, ease(k / n))]);
/** A path of [t, point] stops, eased between stops, held at each; returns translation keys. */
const route = (stops, n = 5) => { const keys = []; for (let i = 0; i < stops.length - 1; i++) { const [t0, a] = stops[i], [t1, b] = stops[i + 1]; const k = glide(t0, t1, a, b, n); keys.push(...(i ? k.slice(1) : k)); } return keys; };

const piece = (name) => g.node({ name, t: AT[name] });

// ================================================================ the laptop and its screens
// A laptop at life size: base 312 × 221 × 15 mm, a lid opened 110° (a screen of 286 × 179 mm, 16:10). +z toward the
// reader, the hinge at z = 0. The screen's two pictures are textures of 1280 × 800 pixels.
const LAP = { w: 0.312, d: 0.221, t: 0.0155, lid: 0.006, sw: 0.286, sh: 0.179, open: 110 };
const SCR = { w: 1280, h: 800 };
const laptopMeshes = (() => {
  const base = new Geo(); base.chamferBox([0, LAP.t / 2, LAP.d / 2], [LAP.w, LAP.t, LAP.d], 0.003, col(C.alu));
  // the keyboard: 6 rows of keys in a well, a trackpad
  const keys = new Geo(), kw = 0.0158, gap = 0.0026, y = LAP.t + 0.0004;
  rect(keys, -0.135, 0.02, 0.135, 0.125, 0, col('#5d636c'));                                   // the well
  keys.transform((p) => [p[0], y - 0.0002, LAP.d - p[1] + 0.0]);   // laid flat (x, z), rows from the hinge
  const keyRows = [[14, 0], [14, 0], [14, 0], [13, 0.5], [12, 1], [11, 1.5]];
  keyRows.forEach(([n, off], r) => {
    const z = 0.03 + r * (kw + gap) + kw / 2;
    for (let i = 0; i < n; i++) {
      const x = -0.135 + gap + (off + i) * (kw + gap) + kw / 2 + (r === 5 ? 0 : 0);
      if (x + kw / 2 > 0.135) continue;
      keys.box([x, y + 0.0007, z], [kw, 0.0014, kw], col(C.key));
    }
  });
  keys.box([0, y + 0.0007, 0.03 + 6 * (kw + gap) - gap - 0.003 + 0.0], [0.09, 0.0014, kw], col(C.key));   // the space bar row's long key
  const pad = new Geo(); rect(pad, -0.06, 0, 0.06, 0.075, 0, col('#8b9199')); pad.transform((p) => [p[0], LAP.t + 0.0002, 0.215 - p[1] - 0.005]);
  keys.merge(pad.transform((p) => p));
  const lid = new Geo(); lid.chamferBox([0, LAP.sh / 2 + 0.012, -LAP.lid / 2], [LAP.w, LAP.sh + 0.034, LAP.lid], 0.002, col(C.alu));
  const bezel = new Geo(); rect(bezel, -LAP.w / 2 + 0.004, 0.004, LAP.w / 2 - 0.004, LAP.sh + 0.024, 0.0002, col('#0b0c0e'));
  return {
    base: meshOf('laptop_base', base, M.vcSatin), keys: meshOf('laptop_keys', keys, M.vc),
    lid: meshOf('laptop_lid', lid, M.vcSatin), bezel: meshOf('laptop_bezel', bezel, M.vc),
  };
})();
/** A laptop under `parent`: nodes name, name_lid (turned open), name_screen (the screen's plane: +z out of it). */
function laptop(name, parent, t, r) {
  const n = g.node({ name, parent, t, r });
  g.node({ name: `${name}_base`, parent: n, mesh: laptopMeshes.base, extras: NOSHADOW });
  g.node({ name: `${name}_keys`, parent: n, mesh: laptopMeshes.keys, extras: NOSHADOW });
  const lid = g.node({ name: `${name}_lid`, parent: n, t: [0, LAP.t, 0.002], r: quat.axis([1, 0, 0], rad(LAP.open - 90) * -1) });
  g.node({ name: `${name}_shell`, parent: lid, mesh: laptopMeshes.lid, extras: NOSHADOW });
  g.node({ name: `${name}_bezel`, parent: lid, mesh: laptopMeshes.bezel, extras: NOSHADOW });
  return g.node({ name: `${name}_screen`, parent: lid, t: [0, 0.012 + LAP.sh / 2 + 0.0015, 0.0004] });
}

// The browser drawn into the screen: a bar with the address, then the page.
const BAR = 64;   // pixels of the browser's bar
function browser(ras, address, { lit: litAddr = false } = {}) {
  ras.fill(0, 0, SCR.w, BAR, rgba8(C.chrome));
  ras.fill(0, BAR - 2, SCR.w, 2, rgba8('#b8bec8'));
  for (const [i, c] of [[0, '#e8665a'], [1, '#e8b84a'], [2, '#62c25a']]) ras.fill(22 + i * 26, 24, 14, 14, rgba8(c));
  ras.fill(120, 12, SCR.w - 150, BAR - 26, rgba8(litAddr ? '#ffffff' : C.bar));
  ras.runs(138, 24, address.map(([t, c]) => [t, rgba8(c)]), 3);
}
// the page before the click: a page of our own (example.org is reserved for examples), one link in it
const screenA = (() => {
  const ras = new Raster(SCR.w, SCR.h, rgba8(C.screenBg));
  browser(ras, [['https://', C.grey], ['example.org', '#30353d'], ['/history-of-the-web', C.grey]]);
  const ink = rgba8('#3a404a'), soft = rgba8('#9aa2ae');
  ras.text(80, 110, 'A short history of the Web', ink, 5);
  const rnd = mulberry32(11);
  let y = 190;
  const para = (rows) => { for (let r = 0; r < rows; r++) { let x = 80; const end = r === rows - 1 ? 520 + rnd() * 300 : 1180; while (x < end) { const w = 40 + rnd() * 120; ras.fill(x, y, Math.min(w, end - x), 12, soft); x += w + 18; } y += 30; } y += 24; };
  para(4); para(3);
  // the link: words of text, then the link in blue, underlined
  ras.text(80, y, 'The first web page is still online:', ink, 4);
  y += 52;
  ras.text(80, y, 'info.cern.ch/hypertext/WWW/TheProject.html', rgba8(C.link), 4);
  ras.fill(80, y + 36, 42 * ADV * 4 - 4, 4, rgba8(C.link));
  const linkBox = { x: 80, y, w: 42 * ADV * 4, h: 40 };
  y += 80; para(3); para(2);
  return { ras, linkBox };
})();
// the first web page, as info.cern.ch serves it (TheProject.html, restored by CERN in 2013), in a browser of today
const PROJECT = [
  [['The WorldWideWeb (W3) is a wide-area '], ['hypermedia', 1], [' information retrieval']],
  [['initiative aiming to give universal access to a large universe of documents.']],
  [],
  [['Everything there is online about W3 is linked directly or indirectly to this']],
  [['document, including an '], ['executive summary', 1], [' of the project, '], ['Mailing lists', 1], [' , '], ['Policy', 1], [' ,']],
  [["November's "], ['W3 news', 1], [' , '], ['Frequently Asked Questions', 1], [' .']],
  [],
  [['What\'s out there?', 1]],
  [['      Pointers to the world\'s online information,'], [' subjects', 1], [' , '], ['W3 servers', 1], [', etc.']],
  [['Help', 1]],
  [['      on the browser you are using']],
  [['Software Products', 1]],
  [['      A list of W3 project components and their current state. (e.g. '], ['Line Mode', 1]],
  [['      ,X11 '], ['Viola', 1], [' , '], ['NeXTStep', 1], [' , '], ['Servers', 1], [' , '], ['Tools', 1], [' , '], ['Mail robot', 1], [' , '], ['Library', 1], [' )']],
  [['Technical', 1]],
  [['      Details of protocols, formats, program internals etc']],
  [['Bibliography', 1]],
  [['      Paper documentation on W3 and references.']],
];
const drawProject = (ras, x0, y0, k, { heading = 6, lineH = 13 } = {}) => {
  ras.text(x0, y0, 'World Wide Web', rgba8('#111318'), heading);
  let y = y0 + heading * 14;
  for (const line of PROJECT) {
    let x = x0;
    for (const [t, isLink] of line) {
      const c = rgba8(isLink ? '#1a55c8' : '#1b1e24');
      const w = ras.text(x, y, t, c, k);
      if (isLink) ras.fill(x + (t.startsWith(' ') ? ADV * k : 0), y + 9 * k, w - (t.startsWith(' ') ? ADV * k : 0), Math.max(1, k / 2), c);
      x += [...t].length * ADV * k;
    }
    y += lineH * k;
  }
};
const screenB = (() => {
  const ras = new Raster(SCR.w, SCR.h, rgba8('#ffffff'));
  browser(ras, [['http://', C.grey], ['info.cern.ch', '#30353d'], ['/hypertext/WWW/TheProject.html', C.grey]]);
  drawProject(ras, 60, 96, 2, { heading: 5, lineH: 14 });
  return ras;
})();
const screenMatA = textured('screen_page_a', screenA.ras);
const screenMatB = textured('screen_first_page', screenB);

// ---- the piece
{
  const P = piece('laptop');
  const scr = laptop('lap', P, [0, 0, 0]);
  const S = { w: LAP.sw, h: LAP.sh };
  g.node({ name: 'screen_a', parent: scr, mesh: quadMesh('screen_a', S.w, S.h, screenMatA), extras: NOSHADOW });
  g.node({ name: 'screen_b', parent: scr, mesh: quadMesh('screen_b', S.w, S.h, screenMatB), extras: NOSHADOW });
  // screen pixels → the screen's metres
  const px = (x, y) => [(x / SCR.w - 0.5) * S.w, (0.5 - y / SCR.h) * S.h];
  const lb = screenA.linkBox, [lx0, ly0] = px(lb.x, lb.y - 6), [lx1, ly1] = px(lb.x + lb.w, lb.y + lb.h + 4);
  // the link, lit while the pointer presses it
  const hl = new Geo(); rect(hl, lx0 - 0.002, ly1, lx1 + 0.002, ly0, 0, col(C.linkLit, 0.42));
  unlitNode('link_lit', scr, hl, M.glow, [0, 0, 0.0006]);
  // the pointer: an arrow, white with a dark edge, its tip at its origin
  const ptr = new Geo(), pts = [[0, 0], [0, -0.0176], [0.0042, -0.0136], [0.0072, -0.0206], [0.0098, -0.0194], [0.0068, -0.0126], [0.0124, -0.0124]];
  const grow = (s) => pts.map(([x, y]) => [x * s - 0.0006 * (s - 1) * 10, y * s + 0.0008 * (s - 1) * 10]);
  const fan = (geo, P2, z, c) => { const cx = P2.reduce((a, p) => a + p[0], 0) / P2.length, cy = P2.reduce((a, p) => a + p[1], 0) / P2.length; for (let i = 0; i < P2.length; i++) { const a = P2[i], b = P2[(i + 1) % P2.length]; geo.poly([[cx, cy, z], [a[0], a[1], z], [b[0], b[1], z]].reverse(), c, [0, 0, 1]); } };
  fan(ptr, grow(1.14), 0, col('#111111')); fan(ptr, pts, 0.0003, col('#ffffff'));
  const linkAt = [lx0 + (lx1 - lx0) * 0.62, (ly0 + ly1) / 2 - 0.002, 0.0012];
  const ptrNode = unlitNode('pointer', scr, ptr, M.light, linkAt);
  empty('label_link', scr, [lx0 + 0.02, ly0 + 0.006, 0.001]);
  empty('label_address', scr, [-0.06, S.h / 2 - 0.006, 0.001]);
  empty('label_laptop', P, [0.12, 0.016, 0.16]);
  // click: the pointer comes to the link, presses (the link lights), the page changes
  const from = [0.09, -0.07, 0.0012], E = 6;
  track('click', 'pointer', 'translation', [...glide(0, 1.4, from, linkAt, 8), [3.2, ...linkAt], ...glide(4.6, E, linkAt, from, 4)]);
  onOff('click', 'link_lit', [[1.6, 2.2]], E);
  onOff('click', 'pointer', [[0, E]], E);
  // the address taken apart: three cards over the laptop, each from the address bar
  const U = g.node({ name: 'url', parent: scr, t: [0, 0, 0.0] });
  const part = [
    ['url_scheme', [['http://', C.amber]], 'the scheme: how to ask', -0.150],
    ['url_host', [['info.cern.ch', C.green]], 'the host: which computer', -0.035],
    ['url_path', [['/hypertext/WWW/TheProject.html', C.cyan]], 'the path: which file there', 0.138],
  ];
  const barY = S.h / 2 - (BAR / 2) / SCR.h * S.h;
  const startX = { url_scheme: px(138 + 3.5 * 18, 0)[0], url_host: px(138 + 7 * 18 + 6 * 18, 0)[0], url_path: px(138 + 19 * 18 + 15 * 18, 0)[0] };
  for (const [name, runs, , x] of part) {
    const c = card(name, [runs], { cell: 0.0016, bg: '#101318', border: '#2c323c', k: 4, pad: 3 });
    const n = place(name, U, c, [x, barY + 0.06, 0.05]);
    const at = [x, barY + 0.06, 0.05], from2 = [startX[name], barY, 0.002];
    track('url_split', name, 'translation', [[0, ...from2], ...glide(0.4, 1.8, from2, at, 8), [6, ...at]]);
    track('url_split', name, 'scale', [[0, 0.35, 0.35, 0.35], ...glide(0.4, 1.8, [0.35, 0.35, 0.35], [1, 1, 1], 8).map(([t, a, b, c2]) => [t, a, b, c2]), [6, 1, 1, 1]]);
    empty(`label_${name}`, U, [x, barY + 0.06 + c.h / 2 + 0.008, 0.05]);
    void n;
  }
}

// ================================================================ the name looked up (DNS)
// The laptop, the resolver it asks (its network's or its provider's), and three name servers: the root, the servers
// of ch, the servers of cern.ch. Each answers with the next to ask, cern.ch's with the address. Cards travel.
const rackUnit = (() => {
  // a 1U server: 440 × 44 × 600 mm, a dark front with a grille, two lights
  const box = new Geo(); box.chamferBox([0, 0, -0.3], [0.44, 0.0445, 0.6], 0.002, col(C.caseMid));
  const front = new Geo(); rect(front, -0.2, -0.016, 0.2, 0.016, 0.0002, col('#14161a'));
  for (let i = 0; i < 26; i++) rect(front, -0.19 + i * 0.0108, -0.012, -0.19 + i * 0.0108 + 0.006, 0.012, 0.0004, col('#262a31'));
  rect(front, -0.215, -0.019, -0.205, 0.019, 0.0003, col('#3a3f48')); rect(front, 0.205, -0.019, 0.215, 0.019, 0.0003, col('#3a3f48'));
  const leds = new Geo(); leds.box([0.13, 0, 0.0008], [0.005, 0.005, 0.0016], col(C.led)); leds.box([0.145, 0, 0.0008], [0.005, 0.005, 0.0016], col(C.ledBlue));
  return { box: meshOf('server_1u_case', box, M.vcSatin), front: meshOf('server_1u_front', front, M.vc), leds: meshOf('server_1u_leds', leds, M.light, { unlit: true }) };
})();
function server1u(name, parent, t, r) {
  const n = g.node({ name, parent, t, r });
  g.node({ name: `${name}_case`, parent: n, mesh: rackUnit.box, extras: NOSHADOW });
  g.node({ name: `${name}_front`, parent: n, mesh: rackUnit.front, extras: NOSHADOW });
  g.node({ name: `${name}_leds`, parent: n, mesh: rackUnit.leds, extras: NOSHADOW });
  return n;
}
{
  const P = piece('dns');
  const turn = quat.axis([0, 1, 0], rad(-35));
  laptop('dns_lap', P, [-1.05, -0.06, 0.15], quat.axis([0, 1, 0], rad(28)));
  g.node({ name: 'dns_lap_page', parent: 'dns_lap_screen', mesh: quadMesh('dns_lap_page', LAP.sw, LAP.sh, screenMatA), extras: NOSHADOW });
  const RES = [-0.32, 0.0, 0.0], ROOT = [0.62, 0.52, -0.25], TLD = [0.62, 0.0, -0.25], AUTH = [0.62, -0.52, -0.25];
  server1u('resolver', P, RES, quat.axis([0, 1, 0], rad(12)));
  server1u('ns_root', P, ROOT, turn); server1u('ns_ch', P, TLD, turn); server1u('ns_cern', P, AUTH, turn);
  const tag = (name, text, t) => place(name, P, card(name, [[[text, C.white]]], { cell: 0.0042, bg: '#0d0f13', border: '#3a404a', pad: 2 }), t, turn);
  tag('tag_root', 'root  .', v3.add(ROOT, [0.02, 0.075, 0.08]));
  tag('tag_ch', 'ch.', v3.add(TLD, [0.02, 0.075, 0.08]));
  tag('tag_cern', 'cern.ch.', v3.add(AUTH, [0.02, 0.075, 0.08]));
  place('tag_resolver', P, card('tag_resolver', [[['resolver', C.white]]], { cell: 0.0042, bg: '#0d0f13', border: '#3a404a', pad: 2 }), v3.add(RES, [0, 0.075, 0.05]), quat.axis([0, 1, 0], rad(12)));
  // the cards: the question, and each server's answer
  const Q = card('dns_q', [[['info.cern.ch ?', C.amber]]], { cell: 0.0042, bg: '#1a140a', border: C.amber, pad: 2 });
  const A1 = card('dns_a1', [[['ask ch.', C.white]]], { cell: 0.0042, bg: '#12151b', border: C.grey, pad: 2 });
  const A2 = card('dns_a2', [[['ask cern.ch.', C.white]]], { cell: 0.0042, bg: '#12151b', border: C.grey, pad: 2 });
  const A3 = card('dns_a3', [[['188.184.67.127', C.green]]], { cell: 0.0042, bg: '#0c1a10', border: C.green, pad: 2 });
  const lapAt = [-1.0, 0.22, 0.2], resAt = v3.add(RES, [0, 0.12, 0.1]);
  const near = (p) => v3.add(p, [-0.24, 0.0, 0.18]);
  place('dns_q', P, Q, lapAt); place('dns_a1', P, A1, near(ROOT)); place('dns_a2', P, A2, near(TLD)); place('dns_a3', P, A3, near(AUTH));
  place('dns_a3_lap', P, A3, lapAt);
  const E = 12;
  track('dns_lookup', 'dns_q', 'translation', route([[0, lapAt], [0.4, lapAt], [1.4, resAt], [1.8, resAt], [2.8, near(ROOT)], [3.4, near(ROOT)], [4.2, near(TLD)], [5.6, near(TLD)], [6.4, near(AUTH)], [7.4, near(AUTH)]]));
  onOff('dns_lookup', 'dns_q', [[0, 7.4]], E);
  track('dns_lookup', 'dns_a1', 'translation', route([[3.0, near(ROOT)], [3.4, near(ROOT)], [4.2, resAt]]).concat([[E, ...resAt]]).map((k, i) => (i === 0 ? [0, ...near(ROOT)] : k)));
  onOff('dns_lookup', 'dns_a1', [[3.0, 4.6]], E);
  track('dns_lookup', 'dns_a2', 'translation', [[0, ...near(TLD)], ...route([[5.0, near(TLD)], [5.6, near(TLD)], [6.4, resAt]]), [E, ...resAt]]);
  onOff('dns_lookup', 'dns_a2', [[5.0, 6.8]], E);
  track('dns_lookup', 'dns_a3', 'translation', [[0, ...near(AUTH)], ...route([[7.4, near(AUTH)], [7.8, near(AUTH)], [8.8, resAt], [9.2, resAt], [10.2, lapAt]]), [E, ...lapAt]]);
  onOff('dns_lookup', 'dns_a3', [[7.4, 10.2]], E);
  onOff('dns_lookup', 'dns_a3_lap', [[10.2, E]], E);
  empty('label_resolver', P, v3.add(RES, [-0.12, -0.06, 0.1]));
  empty('label_ns_root', P, v3.add(ROOT, [0.24, -0.04, 0.1]));
  empty('label_ns_ch', P, v3.add(TLD, [0.24, -0.04, 0.1]));
  empty('label_ns_cern', P, v3.add(AUTH, [0.24, -0.04, 0.1]));
  empty('label_dns_lap', P, [-1.05, -0.04, 0.3]);
  empty('label_dns_answer', P, v3.add(lapAt, [0, 0.05, 0]));
}

// ================================================================ a packet taken apart
// The request in one IP packet: the IP header (from, to, time to live, protocol), the TCP header (ports, sequence
// number), the request's text. Behind it the two packets of the answer (2217 bytes of page and a header, in packets
// of at most 1500 bytes). 192.0.2.10 is an address reserved for examples (RFC 5737), in place of the laptop's.
{
  const P = piece('packet');
  const slab = (geo, x0, x1, y0, y1, z0, z1, c) => geo.chamferBox([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [x1 - x0, y1 - y0, z1 - z0], 0.004, col(c));
  // the request packet, taken apart along y: IP header on top, TCP header, the request
  const ip = new Geo(); slab(ip, -0.42, 0.42, 0.0, 0.10, -0.03, 0.0, C.amber);
  const tcp = new Geo(); slab(tcp, -0.42, 0.42, 0.0, 0.10, -0.03, 0.0, '#d98a3a');
  const body = new Geo(); slab(body, -0.42, 0.42, 0.0, 0.16, -0.03, 0.0, '#d7dce4');
  const IPY = 0.30, TCPY = 0.14, BODYY = -0.08;
  const req = g.node({ name: 'pkt_req', parent: P, t: [0, 0, 0] });
  solid('pkt_ip', req, ip, M.vc, [0, IPY, 0]); solid('pkt_tcp', req, tcp, M.vc, [0, TCPY, 0]); solid('pkt_body', req, body, M.vc, [0, BODYY, 0]);
  const ipCard = card('pkt_ip_text', [[['from ', '#3a2408'], ['192.0.2.10', '#1a1005'], ['   to ', '#3a2408'], ['188.184.67.127', '#1a1005']], [['time to live 64    protocol TCP', '#3a2408']]], { cell: 0.0034, pad: 1 });
  place('pkt_ip_text', req, ipCard, [0, IPY + 0.05, 0.001]);
  const tcpCard = card('pkt_tcp_text', [[['port 51234 → port 80', '#2a1604']], [['sequence number 1    ack 1', '#2a1604']]], { cell: 0.0034, pad: 1 });
  place('pkt_tcp_text', req, tcpCard, [0, TCPY + 0.05, 0.001]);
  const bodyCard = card('pkt_body_text', [[['GET /hypertext/WWW/TheProject.html HTTP/1.1', '#14171c']], [['Host: info.cern.ch', '#14171c']], [['User-Agent: (the browser\'s name)', '#5a616c']]], { cell: 0.0030, pad: 1 });
  place('pkt_body_text', req, bodyCard, [0, BODYY + 0.08, 0.001]);
  // the two packets of the answer, whole, behind
  const ans = new Geo();
  for (const [i, x] of [[0, -0.24], [1, 0.24]]) {
    slab(ans, x - 0.2, x + 0.2, 0.06, 0.1, -0.02, 0, C.cyan);
    slab(ans, x - 0.2, x + 0.2, 0.02, 0.055, -0.02, 0, '#6aa8d8');
    slab(ans, x - 0.2, x + 0.2, i ? -0.06 : -0.17, 0.015, -0.02, 0, '#d7dce4');
  }
  const A = g.node({ name: 'pkt_answer', parent: P, t: [0, -0.62, -0.25] });
  solid('pkt_answer_body', A, ans, M.vc);
  place('pkt_ans1', A, card('pkt_ans1', [[['1 of 2: 1460 bytes', '#14171c']]], { cell: 0.0026, pad: 1 }), [-0.24, -0.08, 0.001]);
  place('pkt_ans2', A, card('pkt_ans2', [[['2 of 2: 990 bytes', '#14171c']]], { cell: 0.0026, pad: 1 }), [0.24, -0.02, 0.001]);
  // the parts come apart and back together
  const E = 8;
  for (const [n, y] of [['pkt_ip', IPY], ['pkt_tcp', TCPY], ['pkt_body', BODYY]]) {
    const shut = [0, (y - TCPY) * 0.32 + TCPY * 0.32, 0];
    track('packet_open', n, 'translation', [[0, ...shut], ...glide(0.6, 2.2, shut, [0, y, 0], 8), ...glide(6.4, 7.6, [0, y, 0], shut, 6), [E, ...shut]]);
  }
  for (const [n, y] of [['pkt_ip_text', IPY + 0.05], ['pkt_tcp_text', TCPY + 0.05], ['pkt_body_text', BODYY + 0.08]]) {
    const base = y - (y < 0 ? BODYY + 0.08 : y > 0.3 ? IPY + 0.05 : TCPY + 0.05);
    const yy = { pkt_ip_text: IPY, pkt_tcp_text: TCPY, pkt_body_text: BODYY }[n];
    const shut = [0, (yy - TCPY) * 0.32 + TCPY * 0.32 + (y - yy) + base, 0.001];
    track('packet_open', n, 'translation', [[0, ...shut], ...glide(0.6, 2.2, shut, [0, y, 0.001], 8), ...glide(6.4, 7.6, [0, y, 0.001], shut, 6), [E, ...shut]]);
  }
  empty('label_pkt_ip', P, [-0.42, IPY + 0.1, 0]);
  empty('label_pkt_tcp', P, [-0.42, TCPY + 0.1, 0]);
  empty('label_pkt_body', P, [-0.42, BODYY + 0.16, 0]);
  empty('label_pkt_answer', P, [-0.44, -0.52, -0.25]);
}

// ================================================================ the time diagram
// Two lines down the page, the laptop's (Vilnius) and the server's (CERN); time runs down, 20 mm a millisecond.
// The times are those measured on 23 December 2026 (facts.md): a round trip of 42 ms. A packet's arrow takes half
// of that each way. Beside them, the time light needs in a straight fibre from Vilnius to CERN: 8.1 ms each way.
const MS = 0.02;
{
  const P = piece('ladder');
  const XL = -0.62, XR = 0.62, Y0 = 0.95, y = (ms) => Y0 - ms * MS;
  const posts = new Geo();
  for (const x of [XL, XR]) rect(posts, x - 0.004, y(96), x + 0.004, Y0 + 0.02, 0, col('#5d6673'));
  unlitNode('lad_posts', P, posts, M.light);
  place('lad_head_l', P, card('lad_head_l', ['laptop, Vilnius'], { cell: 0.0045, fg: C.white }), [XL, Y0 + 0.09, 0]);
  place('lad_head_r', P, card('lad_head_r', ['server, CERN'], { cell: 0.0045, fg: C.white }), [XR, Y0 + 0.09, 0]);
  const half = 21;   // ms one way (half the round trip measured)
  const msgs = [
    // [toggle group, name, from side, t0 (ms), text, colour]
    ['lad_tcp', 'lad_syn', 'L', 0, 'SYN', C.amber],
    ['lad_tcp', 'lad_synack', 'R', 21, 'SYN-ACK', C.cyan],
    ['lad_tcp', 'lad_ack', 'L', 42, 'ACK', C.amber],
    ['lad_http', 'lad_get', 'L', 42.6, 'GET /hypertext/WWW/TheProject.html', C.amber],
    ['lad_http', 'lad_ans1', 'R', 63.4, 'HTTP/1.1 200 OK  (1 of 2)', C.cyan],
    ['lad_http', 'lad_ans2', 'R', 64.2, '(2 of 2)', C.cyan],
  ];
  const groups = { lad_tcp: g.node({ name: 'lad_tcp', parent: P }), lad_http: g.node({ name: 'lad_http', parent: P }) };
  const dots = [];
  for (const [grp, name, side, t0, text, c] of msgs) {
    const a = [side === 'L' ? XL : XR, y(t0), 0], b = [side === 'L' ? XR : XL, y(t0 + half), 0];
    const geo = new Geo(); arrow(geo, a, b, 0.006, 0.04, 0.03, col(c));
    unlitNode(name, groups[grp], geo, M.light);
    if (name !== 'lad_ans2') {
      const cc = card(`${name}_t`, [[[text, c]]], { cell: 0.0036 });
      const mid = v3.lerp(a, b, 0.5), ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const r = quat.axis([0, 0, 1], side === 'L' ? ang : ang + Math.PI);
      const off = v3.mul([-Math.sin(side === 'L' ? ang : ang + Math.PI), Math.cos(side === 'L' ? ang : ang + Math.PI), 0], 0.03);
      place(`${name}_t`, groups[grp], cc, v3.add(mid, off), r);
    }
    dots.push([grp, name, a, b, t0]);
  }
  // a packet running along each arrow, at the diagram's pace: 1 s of clip for 20 ms
  const dot = new Geo(); dot.sphere([0, 0, 0], 0.016, 14, 8, col('#ffffff'));
  const dotMesh = meshOf('lad_dot', dot, M.light, { unlit: true });
  const E = 6;
  for (const [grp, name, a, b, t0] of dots) {
    const n = `${name}_dot`; g.node({ name: n, parent: groups[grp], t: a, mesh: dotMesh, extras: NOSHADOW });
    const s0 = (t0 / 90) * 4.5, s1 = ((t0 + half) / 90) * 4.5;
    track('handshake', n, 'translation', [[0, ...a], [s0, ...a], [s1, ...b], [E, ...b]]);
    onOff('handshake', n, [[s0, s1]], E);
  }
  // the times, and the light in a straight fibre
  const T = g.node({ name: 'lad_times', parent: P });
  const ticks = new Geo();
  for (const ms of [0, 21, 42, 63, 84]) {
    rect(ticks, XL - 0.06, y(ms) - 0.0025, XL, y(ms) + 0.0025, 0, col('#8f99a6'));
    place(`lad_ms_${ms}`, T, card(`lad_ms_${ms}`, [`${ms} ms`], { cell: 0.0038, fg: '#c3cad4' }), [XL - 0.16, y(ms), 0]);
  }
  unlitNode('lad_ticks', T, ticks, M.light);
  const fib = new Geo(); arrow(fib, [XL, y(0), 0.002], [XR, y(8.1), 0.002], 0.004, 0.035, 0.024, col(C.green));
  arrow(fib, [XR, y(8.1), 0.002], [XL, y(16.2), 0.002], 0.004, 0.035, 0.024, col(C.green));
  unlitNode('lad_light', T, fib, M.light);
  place('lad_light_t', T, card('lad_light_t', [[['light, straight fibre: 8.1 ms each way', C.green]]], { cell: 0.0034 }), [0.0, y(-4.5), 0]);
  place('lad_page_t', T, card('lad_page_t', [[['page complete: 84 ms', C.white]]], { cell: 0.0042 }), [XL + 0.38, y(90), 0]);
  empty('label_lad_l', P, [XL, Y0 + 0.14, 0]);
  empty('label_lad_r', P, [XR, Y0 + 0.14, 0]);
  empty('label_lad_syn', P, [0, y(10.5) + 0.05, 0]);
  empty('label_lad_get', P, [0, y(53) + 0.05, 0]);
  empty('label_lad_light', P, [XR - 0.05, y(8.1), 0]);
  empty('label_lad_rtt', P, [XL - 0.1, y(42), 0]);
  empty('label_lad_end', P, [XL, y(84), 0]);
}

// ================================================================ the routers on the way
// The laptop, the home router, then the routers that answered a trace to info.cern.ch from Vilnius on 23 Dec 2026
// (13 answered in all, the home router among them; those inside CERN's network did not answer), and CERN's server.
// A packet goes from one to the next. Their spacing says nothing about distance: it is a row, not a map.
{
  const P = piece('route');
  const N = 13, span = 6.4, x = (i) => -span / 2 + (i / (N - 1)) * span, yOf = (i) => 0.25 * Math.sin((i / (N - 1)) * Math.PI);
  laptop('rt_lap', P, [x(0) - 0.75, -0.02, 0.05], quat.axis([0, 1, 0], rad(25)));
  g.node({ name: 'rt_lap_page', parent: 'rt_lap_screen', mesh: quadMesh('rt_lap_page', LAP.sw, LAP.sh, screenMatA), extras: NOSHADOW });
  // a router: a flat box 250 × 45 × 180 mm with a row of lights (the model's)
  const rb = new Geo(); rb.chamferBox([0, 0, 0], [0.25, 0.045, 0.18], 0.003, col(C.caseMid));
  const rl = new Geo(); for (let k = 0; k < 6; k++) rl.box([-0.08 + k * 0.022, 0.004, 0.0905], [0.008, 0.006, 0.002], col(k % 2 ? C.led : '#9fe8b4'));
  const rbm = meshOf('router_case', rb, M.vcSatin), rlm = meshOf('router_lights', rl, M.light, { unlit: true });
  const pts = [];
  for (let i = 0; i < N; i++) {
    const t = [x(i), yOf(i), 0];
    const n = g.node({ name: `rt_${i + 1}`, parent: P, t, mesh: rbm, extras: NOSHADOW });
    g.node({ name: `rt_${i + 1}_l`, parent: n, mesh: rlm, extras: NOSHADOW });
    pts.push(t);
  }
  // CERN: a server at the end
  server1u('rt_cern', P, [x(N - 1) + 0.75, 0.05, 0.1], quat.axis([0, 1, 0], rad(-25)));
  // the links between them: thin fibres
  const links = new Geo();
  const all = [[x(0) - 0.6, 0.06, 0.1], ...pts, [x(N - 1) + 0.6, 0.06, 0.1]];
  for (let i = 0; i < all.length - 1; i++) tubePath(links, [v3.add(all[i], [0, -0.01, 0]), v3.add(all[i + 1], [0, -0.01, 0])], 0.004, 6, col(C.fibre));
  solid('rt_links', P, links, M.light);
  // the packet
  const pk = new Geo(); pk.chamferBox([0, 0, 0], [0.12, 0.05, 0.03], 0.004, col(C.amber));
  g.node({ name: 'rt_packet', parent: P, t: all[0], mesh: meshOf('rt_packet', pk, M.light, { unlit: true }), extras: NOSHADOW });
  const hop = 0.42, stops = [];
  all.forEach((p, i) => { const q = v3.add(p, [0, 0.07, 0]); stops.push([i * hop, q]); stops.push([i * hop + 0.16, q]); });
  const E = all.length * hop + 1.2;
  track('hops', 'rt_packet', 'translation', [...route(stops, 3), [E, ...v3.add(all[all.length - 1], [0, 0.07, 0])]]);
  onOff('hops', 'rt_packet', [[0, all.length * hop + 0.3]], E);
  // each router's lights blink as the packet passes
  for (let i = 0; i < N; i++) onOff('hops', `rt_${i + 1}_l`, [[0, (i + 1) * hop], [(i + 1) * hop + 0.18, E]], E);
  place('rt_from', P, card('rt_from', ['Vilnius'], { cell: 0.009, fg: C.white }), [x(0) - 0.75, -0.2, 0.2]);
  place('rt_to', P, card('rt_to', ['CERN, Meyrin'], { cell: 0.009, fg: C.white }), [x(N - 1) + 0.75, -0.17, 0.2]);
  empty('label_rt_home', P, v3.add(pts[0], [0, 0.06, 0]));
  empty('label_rt_mid', P, v3.add(pts[6], [0, 0.06, 0]));
  empty('label_rt_cern', P, [x(N - 1) + 0.75, 0.12, 0.1]);
  empty('label_rt_lap', P, [x(0) - 0.75, 0.2, 0.05]);
  empty('label_rt_last', P, v3.add(pts[N - 1], [0, 0.06, 0]));
}

// ================================================================ a fibre-optic cable cut open
// A gel-free loose-tube cable for outdoor use, at 20 times life size, after Corning's generic specification PGS067:
// a black polyethylene jacket, six buffer tubes 2.5 mm across stranded round a central rod of glass-reinforced
// plastic, up to twelve fibres loose in each tube, tubes and fibres in the TIA-598 colours. The jacket's thickness
// and the cable's size are the model's (the specification gives a jacket of at least 1.3 mm). The layers are cut back
// one after another along +x, as an installer strips a cable.
{
  const P = piece('cable');
  const S = 20, mm = (v) => (v / 1000) * S;
  const R_T = mm(1.25), R_RING = mm(2.55), R_M = mm(1.2), R_JI = mm(3.9), R_J = mm(5.4);
  const geo = new Geo(), seg = 48;
  const X0 = -0.9, XJ = 0.0, XT = 0.36, XF = 0.95;
  // the jacket: a tube with its cut face and its inner wall
  geo.tubeX(X0, XJ, R_J, R_J, seg, col(C.jacket), col(C.jacket));
  const inner = new Geo(); inner.tubeX(XJ - 0.12, XJ, R_JI, R_JI, seg, col('#0c0d0f'), col('#0c0d0f')); inner.transform((p) => p, (n) => [-n[0], -n[1], -n[2]]);
  inner.I = inner.I.map((_, i, I) => I[i - (i % 3) + [0, 2, 1][i % 3]]); geo.merge(inner);
  const cut = new Geo(); cut.annulus(R_JI, R_J, 0, seg, col('#2a2d33')); cut.rotate(quat.axis([0, 1, 0], rad(90))).translate([XJ, 0, 0]);
  geo.merge(cut);
  const capL = new Geo(); capL.annulus(0, R_J, 0, seg, col('#24272c'), -1); capL.rotate(quat.axis([0, 1, 0], rad(90))).translate([X0, 0, 0]); geo.merge(capL);
  solid('cab_jacket', P, geo, M.vcSatin);
  // the central rod and the six tubes, each with its cut end
  const core = new Geo(); core.tubeX(XJ - 0.1, XT + 0.12, R_M, R_M, 20, col(C.member), col(C.member), true);
  const tubes = new Geo(), fibres = new Geo();
  const tubeAt = (k) => { const a = (k / 6) * TAU + rad(90); return [Math.cos(a) * R_RING, Math.sin(a) * R_RING]; };
  for (let k = 0; k < 6; k++) {
    const [cy, cz] = tubeAt(k);
    const t = new Geo(); t.tubeX(XJ - 0.1, XT, R_T, R_T, 24, col(TIA[k]), col(TIA[k]), true); t.translate([0, cy, cz]); tubes.merge(t);
    // twelve fibres out of the first two tubes, fanning out
    if (k < 2) for (let f = 0; f < 12; f++) {
      const fa = (f / 12) * TAU, r0 = R_T * 0.55, p0 = [XT - 0.01, cy + Math.cos(fa) * r0, cz + Math.sin(fa) * r0];
      const spread = 0.04 + 0.025 * (f % 3), dir = [Math.cos(fa), Math.sin(fa)];
      const p2 = [XF - 0.018 * f, cy * 1.6 + dir[0] * spread, cz * 2.2 + dir[1] * spread];
      const m = [(XT + XF) / 2, (p0[1] + p2[1]) / 2 + 0.015 * dir[0], (p0[2] + p2[2]) / 2];
      tubePath(fibres, bez(p0, m, p2, 10), mm(0.125), 8, col(TIA[f]));
    }
  }
  solid('cab_core', P, core, M.vc); solid('cab_tubes', P, tubes, M.vcSatin); solid('cab_fibres', P, fibres, M.vcSatin);
  // light in one fibre (the blue one of the first tube): pulses along it
  const pulse = new Geo(); pulse.sphere([0, 0, 0], mm(0.42), 10, 6, col('#bfe6ff'));
  const pm = meshOf('cab_pulse', pulse, M.light, { unlit: true });
  const [cy0, cz0] = tubeAt(0), r0 = R_T * 0.55;
  const fp0 = [XT - 0.01, cy0 + r0, cz0], fp2 = [XF, cy0 * 1.6 + 0.04, cz0 * 2.2], fm = [(XT + XF) / 2, (fp0[1] + fp2[1]) / 2 + 0.015, (fp0[2] + fp2[2]) / 2];
  const path = bez(fp0, fm, fp2, 10);
  const E = 2.4;
  for (let j = 0; j < 4; j++) {
    const n = `cab_pulse_${j}`; g.node({ name: n, parent: P, t: path[0], mesh: pm, extras: NOSHADOW });
    const keys = []; for (let s = 0; s <= 20; s++) { const u = ((s / 20) + j / 4) % 1, tt = (s / 20) * E; const f = u * 10, i0 = Math.min(9, Math.floor(f)); keys.push([tt, ...v3.lerp(path[i0], path[i0 + 1], f - i0)]); }
    track('cable_light', n, 'translation', keys);
  }
  empty('label_cab_jacket', P, [X0 + 0.3, R_J, 0]);
  empty('label_cab_tube', P, [XT - 0.06, tubeAt(0)[0] + R_T, tubeAt(0)[1]]);
  empty('label_cab_member', P, [XT + 0.11, 0, R_M]);
  empty('label_cab_fibres', P, [XF - 0.12, 0.1, 0.08]);
}

// ================================================================ one fibre, 1000 times life size
// Corning SMF-28 Ultra's sizes: core 8.2 µm across, cladding 125 µm, coating 242 µm. Light travels in the core and
// a little round it (the mode field, 10.4 µm across at 1550 nm). Drawn: the coating cut back, the cladding as clear
// glass, the core a thin brighter glass inside it, and pulses of light as soft glows that fill the mode field.
{
  const P = piece('fibre');
  const S = 1000, um = (v) => (v / 1e6) * S;
  const R_CO = um(242 / 2), R_CL = um(125 / 2), R_CORE = um(8.2 / 2), R_MODE = um(10.4 / 2);
  const X0 = -0.75, XC = -0.2, X1 = 0.75, seg = 48;
  const coat = new Geo(); coat.tubeX(X0, XC, R_CO, R_CO, seg, col('#2e6bd0'), col('#2e6bd0'));
  const cface = new Geo(); cface.annulus(R_CL, R_CO, 0, seg, col('#7fa6e0')); cface.rotate(quat.axis([0, 1, 0], rad(90))).translate([XC, 0, 0]); coat.merge(cface);
  const cap = new Geo(); cap.annulus(0, R_CO, 0, seg, col('#1f4f9e'), -1); cap.rotate(quat.axis([0, 1, 0], rad(90))).translate([X0, 0, 0]); coat.merge(cap);
  solid('fib_coating', P, coat, M.vcSatin);
  const clad = new Geo(); clad.tubeX(XC - 0.01, X1, R_CL, R_CL, seg, col('#cfe9f2'), col('#cfe9f2'));
  const cend = new Geo(); cend.annulus(R_CORE, R_CL, 0, seg, col('#cfe9f2')); cend.rotate(quat.axis([0, 1, 0], rad(90))).translate([X1, 0, 0]); clad.merge(cend);
  g.node({ name: 'fib_cladding', parent: P, mesh: meshOf('fib_cladding', clad, g.material({ name: 'fibre_glass', pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 0.2], metallicFactor: 0, roughnessFactor: 0.05 }, alphaMode: 'BLEND', doubleSided: true })), extras: NOSHADOW });
  const core = new Geo(); core.tubeX(XC - 0.01, X1, R_CORE, R_CORE, 16, col('#9fd8ff', 0.55), col('#9fd8ff', 0.55));
  const coreEnd = new Geo(); coreEnd.disc(R_CORE, 0, 16, col('#cfeeff', 0.9)); coreEnd.rotate(quat.axis([0, 1, 0], rad(90))).translate([X1 + 0.0005, 0, 0]); core.merge(coreEnd);
  unlitNode('fib_core', P, core, M.glow);
  // pulses: glows elongated along x
  const gl = new Geo(); gl.glow([0, 0, 0], R_MODE * 1.6, lin('#8fd0ff'), { shells: 5, seg: 16, rings: 8, core: 0.85, edge: 0.04, white: 0.6 });
  gl.transform((p) => [p[0] * 6, p[1], p[2]]);
  const gm = meshOf('fib_pulse', gl, M.glow, { unlit: true });
  const E = 3, n = 5, len = X1 - (XC - 0.6);
  for (let j = 0; j < n; j++) {
    const name = `fib_pulse_${j}`; g.node({ name, parent: P, mesh: gm, extras: NOSHADOW });
    const xs = (u) => [XC - 0.6 + ((u + j / n) % 1) * len, 0, 0];
    const keys = []; for (let s = 0; s <= 30; s++) keys.push([(s / 30) * E, ...xs(s / 30)]);
    track('fibre_light', name, 'translation', keys);
    const k = ((1 - j / n) % 1) * E;   // where it wraps from the far end to the near: hidden while behind the coating
    void k;
  }
  // a scale: 100 µm
  const bar = new Geo(); rect(bar, 0.25, -0.16, 0.25 + um(100), -0.155, 0, col('#c3cad4'));
  rect(bar, 0.25, -0.168, 0.2515, -0.147, 0, col('#c3cad4')); rect(bar, 0.25 + um(100) - 0.0015, -0.168, 0.25 + um(100), -0.147, 0, col('#c3cad4'));
  unlitNode('fib_scale', P, bar, M.light);
  place('fib_scale_t', P, card('fib_scale_t', ['100 µm'], { cell: 0.0032, fg: '#c3cad4' }), [0.25 + um(50), -0.19, 0]);
  empty('label_fib_core', P, [X1 - 0.05, R_CORE, 0]);
  empty('label_fib_cladding', P, [0.35, R_CL, 0]);
  empty('label_fib_coating', P, [-0.5, R_CO, 0]);
  empty('label_fib_pulse', P, [0.05, 0.02, 0]);
}

// ================================================================ the server at CERN
// A rack (600 mm wide, 42 units high) of 2U servers, one of them answering: the request comes in, the answer goes
// out: a header and the page. The rack and the servers are the model's; info.cern.ch's machine is not drawn from life.
{
  const P = piece('server');
  const U = 0.04445, W = 0.6, H = 42 * U + 0.1, D = 1.0;
  const frame = new Geo();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) frame.box([sx * (W / 2 - 0.02), H / 2, sz * (D / 2 - 0.02) - D / 2], [0.04, H, 0.04], col('#26292f'));
  for (const yy of [0.02, H - 0.02]) frame.box([0, yy, -D / 2], [W, 0.04, D], col('#26292f'));
  solid('srv_frame', P, frame, M.vcSatin);
  // 2U servers: a dark case, a front of drive bays, two lights
  const box = new Geo(); box.chamferBox([0, 0, -0.38], [0.44, 2 * U - 0.003, 0.76], 0.002, col('#2b2f36'));
  const fr = new Geo(); rect(fr, -0.215, -U + 0.004, 0.215, U - 0.004, 0.0003, col('#15171b'));
  for (let i = 0; i < 12; i++) rect(fr, -0.2 + i * 0.026, -U + 0.012, -0.2 + i * 0.026 + 0.022, U - 0.024, 0.0006, col('#2f343c'));
  for (let i = 0; i < 12; i++) rect(fr, -0.2 + i * 0.026 + 0.017, U - 0.022, -0.2 + i * 0.026 + 0.02, U - 0.017, 0.0008, col('#4a5a52'));
  const bm = meshOf('srv_case', box, M.vcSatin), fm = meshOf('srv_front', fr, M.vc);
  const ld = new Geo(); ld.box([0.19, U - 0.018, 0.001], [0.006, 0.006, 0.002], col(C.led)); const lm = meshOf('srv_led', ld, M.light, { unlit: true });
  const ldb = new Geo(); ldb.box([0.2, U - 0.018, 0.001], [0.006, 0.006, 0.002], col(C.ledBlue)); const lbm = meshOf('srv_led_blue', ldb, M.light, { unlit: true });
  const HERO = 9;
  for (let i = 0; i < 18; i++) {
    const yy = 0.06 + U + i * 2 * U + (i > 8 ? 2 * U : 0);
    const n = g.node({ name: `srv_${i}`, parent: P, t: [0, yy, 0], mesh: bm, extras: NOSHADOW });
    g.node({ name: `srv_${i}_front`, parent: n, mesh: fm, extras: NOSHADOW });
    g.node({ name: `srv_${i}_led`, parent: n, mesh: lm, extras: NOSHADOW });
    if (i === HERO) g.node({ name: 'srv_hero_led', parent: n, mesh: lbm, extras: NOSHADOW });
  }
  const heroY = 0.06 + U + HERO * 2 * U + 2 * U;
  // the request in, the answer out
  const req = card('srv_req', [[['GET /hypertext/WWW/TheProject.html', C.amber]]], { cell: 0.0024, bg: '#1a140a', border: C.amber, pad: 2 });
  const hdr = card('srv_hdr', [[['HTTP/1.1 200 OK', C.cyan]], [['Content-Type: text/html', '#9fb3c8']], [['Content-Length: 2217', '#9fb3c8']]], { cell: 0.0024, bg: '#0b1520', border: C.cyan, pad: 2 });
  const page = g.mesh('srv_page', [{ geo: quadGeo(0.21, 0.21 * SCR.h / SCR.w).out({ unlit: true }), material: screenMatB }]);
  const inAt = [-0.9, heroY + 0.15, 0.5], door = [0, heroY, 0.03], outHdr = [0.75, heroY + 0.32, 0.35], outPage = [0.75, heroY + 0.12, 0.35];
  place('srv_req', P, req, inAt);
  place('srv_hdr', P, hdr, outHdr);
  g.node({ name: 'srv_page', parent: P, t: outPage, mesh: page, extras: NOSHADOW });
  const E = 7;
  track('serve', 'srv_req', 'translation', [[0, ...inAt], ...glide(0.3, 1.8, inAt, door, 8), [E, ...door]]);
  track('serve', 'srv_req', 'scale', [[0, 1, 1, 1], [1.5, 1, 1, 1], [1.8, 0.2, 0.2, 0.2], [1.81, 0, 0, 0], [E, 0, 0, 0]]);
  track('serve', 'srv_hero_led', 'scale', [[0, 1, 1, 1], [1.9, 1, 1, 1], [1.95, 0, 0, 0], [2.05, 1, 1, 1], [2.15, 0, 0, 0], [2.25, 1, 1, 1], [2.35, 0, 0, 0], [2.45, 1, 1, 1], [E, 1, 1, 1]], true);
  for (const [n, at] of [['srv_hdr', outHdr], ['srv_page', outPage]]) {
    track('serve', n, 'translation', [[0, ...door], [2.4, ...door], ...glide(2.4, 4.0, door, at, 8), [E, ...at]]);
    track('serve', n, 'scale', [[0, 0, 0, 0], [2.39, 0, 0, 0], [2.4, 0.2, 0.2, 0.2], ...glide(2.4, 4.0, [0.2, 0.2, 0.2], [1, 1, 1], 8).slice(1), [E, 1, 1, 1]]);
  }
  empty('label_srv_rack', P, [-W / 2, H * 0.85, 0]);
  empty('label_srv_hero', P, [0.22, heroY, 0.02]);
  empty('label_srv_req', P, v3.add(inAt, [0, 0.04, 0]));
  empty('label_srv_hdr', P, v3.add(outHdr, [0, 0.05, 0]));
  empty('label_srv_page', P, v3.add(outPage, [0.1, -0.05, 0]));
}

// ================================================================ a page of 1992 and a page of today
// Left, the first page: one file of 2217 bytes. Right, a page of today: the HTML and the files it names (style
// sheets, scripts, images, fonts), coming in and taking their places. The number of files is the median of the
// HTTP Archive's Web Almanac (facts.md); their names and the page's look are the model's.
{
  const P = piece('files');
  const sheet = (name, parent, w, h, mat, t) => g.node({ name, parent, t, mesh: g.mesh(name, [{ geo: quadGeo(w, h).out({ unlit: true }), material: mat }]), extras: NOSHADOW });
  const old = g.node({ name: 'files_old', parent: P, t: [-0.62, 0.05, 0] });
  sheet('files_old_page', old, 0.48, 0.3, screenMatB, [0, 0, 0]);
  place('files_old_t', old, card('files_old_t', [[['TheProject.html', C.white]], [['1 file, 2217 bytes', '#aab3bf']]], { cell: 0.0042 }), [0, -0.21, 0]);
  // the page of today: a layout of blocks the files fill
  const NEW = g.node({ name: 'files_new', parent: P, t: [0.45, 0.05, 0] });
  const layout = new Raster(640, 400, rgba8('#ffffff'));
  layout.fill(0, 0, 640, 34, rgba8('#e6e9ee'));
  const blocks = [['#26323f', 0, 34, 640, 46], ['#d9a35c', 24, 100, 380, 150], ['#7fa4c8', 420, 100, 196, 70], ['#8fbf8a', 420, 180, 196, 70], ['#c8ccd3', 24, 270, 380, 10], ['#c8ccd3', 24, 290, 360, 10], ['#c8ccd3', 24, 310, 372, 10], ['#c8ccd3', 24, 330, 300, 10], ['#b07fc8', 420, 270, 196, 100]];
  for (const [c, x, y, w, h] of blocks) layout.fill(x, y, w, h, rgba8(c));
  layout.text(36, 48, 'example.org', rgba8('#ffffff'), 3);
  sheet('files_new_page', NEW, 0.48, 0.3, textured('files_new_page', layout), [0, 0, 0]);
  // the files: five kinds, cards that fly in from the right in waves
  const KINDS = [
    ['html', 'page.html', C.white, 1], ['css', 'style.css', C.cyan, 7], ['js', 'script.js', C.amber, 22],
    ['img', 'photo.jpg', C.green, 19], ['other', 'font.woff2', '#c39bea', 23],
  ];
  const total = KINDS.reduce((a, k) => a + k[3], 0);
  const rnd = mulberry32(5);
  const E = 9;
  KINDS.forEach(([kind, label, c, count], ki) => {
    const cc = card(`file_${kind}`, [[[label, c]]], { cell: 0.0019, bg: '#101318', border: c, pad: 2 });
    const grp = g.node({ name: `files_${kind}`, parent: NEW });
    for (let i = 0; i < count; i++) {
      const at = [-0.2 + rnd() * 0.4, -0.12 + rnd() * 0.24, 0.002 + 0.0004 * i];
      const from = [0.55 + rnd() * 0.5, -0.3 + rnd() * 0.6, 0.2 + rnd() * 0.3];
      const n = `files_${kind}_${i}`;
      g.node({ name: n, parent: grp, t: from, mesh: cc.mesh, extras: NOSHADOW });
      const t0 = 0.5 + ki * 0.9 + rnd() * 0.8, t1 = t0 + 1.2;
      track('fetch', n, 'translation', [[0, ...from], [t0, ...from], ...glide(t0, t1, from, at, 5).slice(1), [E - 1, ...at], [E, ...from]]);
      track('fetch', n, 'scale', [[0, 1, 1, 1], [t1, 1, 1, 1], [t1 + 0.3, 0.001, 0.001, 0.001], [E, 0.001, 0.001, 0.001]].map((k, j) => (j === 3 ? [E - 0.01, ...k.slice(1)] : k)).concat([[E, 1, 1, 1]]));
    }
  });
  place('files_new_t', NEW, card('files_new_t', [[['a page of today', C.white]], [[`${total} files`, '#aab3bf']]], { cell: 0.0042 }), [0, -0.21, 0]);
  empty('label_files_old', P, [-0.62, 0.21, 0]);
  empty('label_files_new', P, [0.45, 0.21, 0]);
  empty('label_files_cards', P, [0.95, 0.12, 0.2]);
  void total;
}

// ================================================================ encryption
// The same request twice, as it crosses the network: with http, its words readable; with https, the bytes after the
// headers enciphered. The IP addresses (and the ports) are readable in both: the routers need them.
{
  const P = piece('tls');
  const slab = (geo, y0, y1, c) => geo.chamferBox([0, (y0 + y1) / 2, -0.015], [0.84, y1 - y0, 0.03], 0.004, col(c));
  const mk = (name, x, plain) => {
    const n = g.node({ name, parent: P, t: [x, 0, 0] });
    const geo = new Geo(); slab(geo, 0.2, 0.3, C.amber); slab(geo, 0.08, 0.18, '#d98a3a'); slab(geo, -0.16, 0.06, plain ? '#d7dce4' : '#3a3f4a');
    solid(`${name}_slabs`, n, geo, M.vc);
    place(`${name}_ip`, n, card(`${name}_ip`, [[['from ', '#3a2408'], ['192.0.2.10', '#1a1005'], ['   to ', '#3a2408'], ['188.184.67.127', '#1a1005']]], { cell: 0.0034, pad: 1 }), [0, 0.25, 0.001]);
    place(`${name}_tcp`, n, card(`${name}_tcp`, [[[plain ? 'port 51234 → port 80' : 'port 51234 → port 443', '#2a1604']]], { cell: 0.0034, pad: 1 }), [0, 0.13, 0.001]);
    let lines;
    if (plain) lines = [[['GET /hypertext/WWW/TheProject.html HTTP/1.1', '#14171c']], [['Host: info.cern.ch', '#14171c']], [['Cookie: (what the site stored)', '#5a616c']]];
    else {
      const r = mulberry32(77), hex = '0123456789abcdef';
      lines = [0, 1, 2].map(() => [[Array.from({ length: 42 }, () => hex[Math.floor(r() * 16)]).join(''), '#9fe0b0']]);
    }
    place(`${name}_body`, n, card(`${name}_body`, lines, { cell: 0.003, pad: 1 }), [0, -0.05, 0.001]);
    return n;
  };
  mk('tls_plain', -0.5, true);
  mk('tls_secret', 0.5, false);
  place('tls_plain_t', P, card('tls_plain_t', [[['http://', C.white]]], { cell: 0.006 }), [-0.5, 0.42, 0]);
  place('tls_secret_t', P, card('tls_secret_t', [[['https://', C.green]]], { cell: 0.006 }), [0.5, 0.42, 0]);
  empty('label_tls_addr', P, [0.5, 0.31, 0]);
  empty('label_tls_body', P, [0.5, -0.17, 0]);
  empty('label_tls_plain', P, [-0.5, -0.17, 0]);
}

// ================================================================ the internet and the Web
// Below: routers joined by cables, packets of all kinds on them (mail, a call, a file, a page). Above: pages, each
// over the computer that holds it, joined by links. The layout is the model's.
{
  const P = piece('layers');
  const rnd = mulberry32(31);
  const nodes = [];
  while (nodes.length < 16) {
    const p = [-1.3 + rnd() * 2.6, 0, -0.8 + rnd() * 1.6];
    if (nodes.every((q) => Math.hypot(q[0] - p[0], q[2] - p[2]) > 0.5)) nodes.push(p);
  }
  const edges = [];
  nodes.forEach((p, i) => {
    const near = nodes.map((q, j) => [Math.hypot(q[0] - p[0], q[2] - p[2]), j]).filter(([, j]) => j !== i).sort((a, b) => a[0] - b[0]).slice(0, 2);
    for (const [, j] of near) if (!edges.some(([a, b]) => (a === i && b === j) || (a === j && b === i))) edges.push([i, j]);
  });
  const rb = new Geo(); rb.chamferBox([0, 0, 0], [0.16, 0.035, 0.12], 0.003, col(C.caseMid));
  const rbm = meshOf('lay_router', rb, M.vcSatin);
  const net = g.node({ name: 'lay_net', parent: P });
  nodes.forEach((p, i) => g.node({ name: `lay_r${i}`, parent: net, t: p, mesh: rbm, extras: NOSHADOW }));
  const cables = new Geo(); for (const [a, b] of edges) tubePath(cables, [nodes[a], nodes[b]], 0.0035, 6, col(C.fibre));
  solid('lay_cables', net, cables, M.light);
  // packets of four kinds on the cables
  const kinds = [['mail', '#e6e2d0'], ['call', C.green], ['file', '#c39bea'], ['page', C.amber]];
  const pkm = kinds.map(([k, c]) => { const geo = new Geo(); geo.chamferBox([0, 0, 0], [0.07, 0.025, 0.04], 0.003, col(c)); return meshOf(`lay_pk_${k}`, geo, M.light, { unlit: true }); });
  const E = 6;
  for (let j = 0; j < 14; j++) {
    const [a, b] = edges[(j * 5) % edges.length], kind = j % 4, n = `lay_pk${j}`;
    const A = v3.add(nodes[a], [0, 0.03, 0]), B = v3.add(nodes[b], [0, 0.03, 0]);
    g.node({ name: n, parent: net, t: A, mesh: pkm[kind], extras: NOSHADOW });
    const ph = rnd(), keys = [];
    for (let s = 0; s <= 12; s++) { const u = (s / 12 + ph) % 1; keys.push([(s / 12) * E, ...v3.lerp(A, B, u)]); }
    track('traffic', n, 'translation', keys);
  }
  place('lay_mail_t', net, card('lay_mail_t', [[['mail', '#e6e2d0'], ['  call', C.green], ['  file', '#c39bea'], ['  page', C.amber]]], { cell: 0.006 }), [0, -0.12, 1.0], quat.axis([1, 0, 0], rad(-20)));
  // the Web: pages over 9 of the computers, links between them
  const WEB = g.node({ name: 'lay_web', parent: P });
  const host = [0, 2, 3, 5, 7, 9, 11, 12, 14].map((i) => nodes[i]);
  const PH = 0.85;
  const sheetGeo = quadGeo(0.2, 0.26);
  const pageM = g.mesh('lay_page', [{ geo: sheetGeo.out({ unlit: true }), material: textured('lay_page', (() => { const r = new Raster(160, 208, rgba8('#c9d2de')); const q = mulberry32(3); for (let y = 24; y < 196; y += 14) { let x = 14; while (x < 140) { const w = 10 + q() * 36; r.fill(x, y, Math.min(w, 146 - x), 5, rgba8(q() < 0.12 ? C.link : '#59616d')); x += w + 6; } } r.fill(14, 10, 60, 8, rgba8('#3a404a')); return r; })()) }]);
  host.forEach((p, i) => g.node({ name: `lay_p${i}`, parent: WEB, t: [p[0], PH + 0.1 * Math.sin(i * 1.7), p[2]], r: quat.axis([0, 1, 0], rad(-10 + 20 * rnd())), mesh: pageM, extras: NOSHADOW }));
  const threads = new Geo(), drops = new Geo();
  const pairs = [[0, 3], [3, 1], [1, 5], [5, 2], [2, 7], [7, 4], [4, 0], [6, 8], [8, 3], [6, 1], [5, 8], [2, 4]];
  for (const [a, b] of pairs) {
    const A = [host[a][0], PH + 0.1 * Math.sin(a * 1.7), host[a][2]], B = [host[b][0], PH + 0.1 * Math.sin(b * 1.7), host[b][2]];
    const m = v3.add(v3.lerp(A, B, 0.5), [0, 0.35, 0]);
    tubePath(threads, bez(A, m, B, 16), 0.004, 5, col(C.link));
  }
  for (const p of host) for (let k = 0; k < 8; k++) { const y0 = 0.05 + k * 0.1; drops.box([p[0], y0 + 0.025, p[2]], [0.004, 0.05, 0.004], col('#59616d')); }
  unlitNode('lay_threads', WEB, threads, M.light);
  unlitNode('lay_drops', WEB, drops, M.light);
  empty('label_lay_net', P, [nodes[1][0], 0.05, nodes[1][2]]);
  empty('label_lay_web', P, [host[3][0], PH + 0.15, host[3][2]]);
  empty('label_lay_traffic', P, [0, -0.1, 1.0]);
  empty('label_lay_link', P, [(host[0][0] + host[3][0]) / 2, PH + 0.3, (host[0][2] + host[3][2]) / 2]);
}

// ================================================================ CERN, 1989-1990
// The NeXT computer's case is the draft's part (a black cube, 1 foot = 305 mm on a side; scene.yaml); here, its
// ribs on the sides and the sticker on it, and the proposal of March 1989 on its title page, with the words written
// on it by Mike Sendall, Berners-Lee's group leader.
{
  const P = piece('next');
  const E = 0.305, h = E / 2;
  const ribs = new Geo();
  for (let k = 1; k < 12; k++) {
    const yy = -h + k * (E / 12);
    for (const sx of [-1, 1]) ribs.box([sx * (h + 0.0006), yy, 0], [0.0012, 0.0016, E - 0.01], col('#3b3f46'));
    ribs.box([0, yy, -h - 0.0006], [E - 0.01, 0.0016, 0.0012], col('#3b3f46'));
  }
  const NX = g.node({ name: 'next_ribs_at', parent: P, t: [0, h, 0] });
  solid('next_ribs', NX, ribs, M.vcSatin);
  // the status light
  const led = new Geo(); led.box([h - 0.03, -h + 0.03, h + 0.0012], [0.008, 0.004, 0.002], col(C.led));
  unlitNode('next_led', NX, led, M.light);
  // the sticker: white with red hand lettering, on the front
  const st = card('next_sticker', [[['This machine is a server.', '#c8231d']], [['DO NOT POWER IT DOWN!!', '#c8231d']]], { cell: 0.0011, bg: '#f2f0ea', pad: 3, k: 4, unlit: false });
  place('next_sticker', NX, st, [-0.03, 0.06, h + 0.001]);
  // the proposal: an A4 title page, tilted toward the reader
  const doc = new Raster(840, 1188, rgba8('#efece4'));
  const ink = rgba8('#22252b'), pen = rgba8('#3150a8');
  doc.text(80, 300, 'Information Management:', ink, 5);
  doc.text(80, 360, 'A Proposal', ink, 5);
  doc.text(80, 460, 'Tim Berners-Lee, CERN', ink, 3);
  doc.text(80, 500, 'March 1989', ink, 3);
  doc.text(330, 196, 'Vague but exciting ...', pen, 4);
  // the proposal's diagram, drawn as rings and lines (a few of its bubbles)
  // a sketch of a diagram of bubbles and arrows, as the proposal has (not a copy of it: no words)
  const B = [[230, 760], [560, 700], [420, 900], [660, 980], [220, 1030]];
  for (const [i, j] of [[0, 1], [0, 2], [2, 3], [2, 4], [1, 3]]) doc.line(B[i][0], B[i][1], B[j][0], B[j][1], 3, rgba8('#6a707a'));
  for (const [x, y] of B) { doc.fill(x - 64, y - 30, 128, 60, rgba8('#efece4')); doc.ring(x, y, 52, 3, rgba8('#6a707a')); for (let k = 0; k < 2; k++) doc.fill(x - 30, y - 10 + k * 16, 60 - k * 18, 6, rgba8('#8a909a')); }
  const docM = textured('proposal_page', doc, { unlit: false });
  g.node({ name: 'next_doc', parent: P, t: [0.42, 0.005, 0.1], r: quat.mul(quat.axis([0, 1, 0], rad(-18)), quat.axis([1, 0, 0], rad(-78))), mesh: g.mesh('next_doc', [{ geo: quadGeo(0.21, 0.297).out({}), material: docM }]), extras: NOSHADOW });
  empty('label_next_case', P, [-h, E * 0.8, 0]);
  empty('label_next_sticker', P, [-0.03, h + 0.09, h + 0.002]);
  empty('label_next_doc', P, [0.42, 0.04, -0.02]);
  empty('label_next_note', P, [0.52, 0.03, 0.04]);
}

// ================================================================ 30 April 1993, and the Web since
// CERN's statement putting the WWW software in the public domain, on its page; behind it, pages joined by links.
{
  const P = piece('freed');
  const doc = new Raster(840, 1188, rgba8('#efece4'));
  const ink = rgba8('#22252b');
  // the words CERN quotes from it; the layout is the model's, not a copy of the page
  doc.text(80, 90, 'CERN', ink, 6);
  doc.text(80, 200, '30 April 1993', ink, 3);
  doc.text(80, 290, 'To whom it may concern', ink, 4);
  const said = ['CERN relinquishes all intellectual', 'property rights to this code, both', 'source and binary form, and', 'permission is granted for anyone to', 'use, duplicate, modify and', 'redistribute it.'];
  said.forEach((l, i) => doc.text(80, 380 + i * 52, l, ink, 3));
  const q = mulberry32(9);
  for (let y = 720; y < 900; y += 34) { let x = 80; const end = y > 860 ? 420 : 760; while (x < end) { const w = 30 + q() * 90; doc.fill(x, y, Math.min(w, end - x), 10, rgba8('#9a9fa8')); x += w + 14; } }
  doc.fill(80, 1010, 260, 3, ink); doc.fill(470, 1010, 260, 3, ink);
  doc.text(80, 1030, 'W. Hoogland', ink, 3); doc.text(470, 1030, 'H. Weber', ink, 3);
  const docM = textured('statement_page', doc, { unlit: false });
  g.node({ name: 'freed_doc', parent: P, t: [0, 0.2, 0.25], r: quat.axis([0, 1, 0], rad(8)), mesh: g.mesh('freed_doc', [{ geo: quadGeo(0.21, 0.297).out({}), material: docM }]), extras: NOSHADOW });
  // pages and links: the core's picture, a cloud of pages behind the statement
  const rnd = mulberry32(44);
  const pts = [];
  while (pts.length < 46) { const p = [-1.9 + rnd() * 3.8, -0.6 + rnd() * 1.6, -2.4 + rnd() * 1.8]; if (pts.every((o) => v3.len(v3.sub(o, p)) > 0.42)) pts.push(p); }
  const pageM = g.mesh('freed_page', [{ geo: quadGeo(0.12, 0.156).out({ unlit: true }), material: texMat.get('lay_page') }]);
  const W = g.node({ name: 'freed_web', parent: P });
  pts.forEach((p, i) => g.node({ name: `freed_p${i}`, parent: W, t: p, r: quat.axis([0, 1, 0], rad(-25 + 50 * rnd())), mesh: pageM, extras: NOSHADOW }));
  const th = new Geo();
  const used = new Set();
  pts.forEach((p, i) => {
    const near = pts.map((o, j) => [v3.len(v3.sub(o, p)) + rnd() * 0.6, j]).filter(([, j]) => j !== i).sort((a, b) => a[0] - b[0]).slice(0, 2);
    for (const [, j] of near) { const key = i < j ? `${i}-${j}` : `${j}-${i}`; if (used.has(key)) continue; used.add(key); const m = v3.add(v3.lerp(p, pts[j], 0.5), [0, 0.12 + 0.2 * rnd(), 0]); tubePath(th, bez(p, m, pts[j], 12), 0.0035, 5, col(C.link, 1)); }
  });
  unlitNode('freed_threads', W, th, M.light);
  empty('label_freed_doc', P, [0, 0.36, 0.25]);
  empty('label_freed_web', P, [1.2, 0.8, -1.5]);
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
