// The escape of how-the-web-works' scene spec (scene.yaml, part `world`, form gltf-builder): everything the explainer
// draws but the NeXT computer's case (the spec's one solid part). Isolated objects on the model's black backdrop, each
// piece under its own node, far enough from the others that a step's camera sees only the one it shows:
//
//   laptop   a laptop at life size, its screen showing a page with a link (screen_a), the browser just after the
//            click (screen_c: the new address in its bar, the page not yet there) and the first web page,
//            info.cern.ch/hypertext/WWW/TheProject.html as CERN serves it (screen_b); a pointer; the address taken
//            apart into its scheme, host and path (url)
//   dns      the name looked up: the laptop, a resolver and the three name servers it asks (the root, ch, cern.ch),
//            the question and the answers as plates that go from one to the next, the address beside the laptop
//   packet   one request packet taken apart (IP header, TCP header, the request) and the two packets of the answer
//   ladder   a time diagram between the laptop in Vilnius and the server at CERN: the handshake, the request, the
//            answer, on the times measured on 23 December 2026; and how long light takes in a straight fibre
//   route    the routers that answered a trace from Vilnius to CERN, in a row bent round, a packet going along it
//   cable    a fibre-optic cable cut open (a loose-tube cable, 20 times life size)
//   fibre    one fibre, 1000 times life size: coating, cladding, core, and pulses of light in it
//   server   a rack of servers, one answering: the request in, the answer out
//   files    the first page on a laptop (one file) beside a page of today on another, its 72 files above it in
//            five decks by kind
//   tls      the same request as plain text and encrypted, its addresses readable in both
//   layers   the internet (computers, routers, cables, packets that say what they carry) and the Web above it
//            (pages and links)
//   next     the NeXT computer's ribs, edges and sticker (its case is the draft's part), the proposal of March 1989
//   freed    CERN's statement of 30 April 1993, and many pages joined by links
//
// What is drawn from a source: the first page's text and links (CERN's restored copy), the addresses and the times
// (our own measurement, 23 Dec 2026), the fibre's sizes (Corning SMF-28 Ultra), the cable's make-up (Corning PGS067),
// the number of routers that answered, the NeXT computer's size and its sticker's words, the proposal's title.
// What is this model's own (facts.md): the laptop, the rack servers, the routers (a home router with two antennas),
// every layout, colour and speed of motion, the look of the page of today, the five kinds its files are sorted into
// and how many of each, the four kinds of packet named on the internet's cables, the line breaks of the words drawn
// on the packets, the sticker, the proposal and the statement, and the first page's text re-flowed to a narrower
// window (as a browser does). No object here is drawn from a photograph.
//
// Reading sizes. Scienced fits a step's 16:10 frame into the window, so on a phone held upright the frame is the
// window's width (390 px) and a fourth of a desktop's. Words drawn into textures are therefore few and large: a
// character's advance is about 2 % of the frame's width where the camera frames it. Words stand on dark plates or on
// the objects themselves (never free light letters), so they also read where a viewer draws the page's own colour.
//
// Labels. Scienced's label is a chip of a fixed size in pixels that hangs to the right of and below its anchor; on
// a phone a chip of twenty letters is two thirds of the frame wide and a ninth of it high. So what has a long name
// stands in the left half of its frame, an anchor sits at the lower edge or the right end of the thing it names
// (the chip then covers nothing of it), and where there is no room beside a thing its anchor stands apart, a thin
// line going from it to the thing.
//
// Light. Scienced's stage has no bloom and no additive blending, so whatever glows is unlit, some of it alpha
// blended. Nothing casts a shadow (`castShadow: false`). Dark hardware has lighter chamfers, so its edges show on
// the black backdrop.
//
//   build(g, ctx) → { clips, anchors, stats }
import { createHash } from 'node:crypto';
import { Geo, v3, quat, lin, TAU } from '../lib/scienced/shapes.mjs';
import { encodePng } from '../lib/png.mjs';
import { drawGlyph, ROWS, ADV, LINE } from './lib/font.mjs';

const rad = (d) => (d * Math.PI) / 180;
const mulberry32 = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const rgba8 = (hex, a = 255) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255, a]; };
// a colour made darker or lighter: each sRGB channel times f
const shade = (hex, f) => `#${[1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * f))).toString(16).padStart(2, '0')).join('')}`;

// ---------------------------------------------------------------- the pieces' places (metres)
export const AT = {
  laptop: [0, 0, 0], dns: [20, 0, 0], packet: [40, 0, 0], ladder: [60, 0, 0], route: [80, 0, 0], cable: [100, 0, 0],
  fibre: [120, 0, 0], server: [140, 0, 0], files: [160, 0, 0], tls: [180, 0, 0], layers: [200, 0, 0], next: [220, 0, 0],
  freed: [240, 0, 0],
};

// ---------------------------------------------------------------- the palette (sRGB hex; the stage is #050507)
const C = {
  paper: '#c9d2de', ink: '#2a2f38', link: '#4fa3ff', linkLit: '#9fd0ff', linkPale: '#86b4ea',
  amber: '#f0a640', amberDeep: '#b8731c', orange: '#e58f45', green: '#7ddc9a', cyan: '#8fd4ff', blue: '#6aa8d8', fibre: '#6f93c9',
  screenBg: '#f4f6f9', chrome: '#dfe3ea', bar: '#ffffff', grey: '#9aa3b0', white: '#f2f4f7', payload: '#d7dce4',
  caseDark: '#1d2026', caseMid: '#2c3037', caseEdge: '#5d6570', alu: '#9aa0a8', key: '#1b1d22', led: '#5fe08a', ledBlue: '#58a8ff',
  jacket: '#15171b', member: '#c9c4b4', violet: '#c39bea', mail: '#e6e2d0',
  plate: '#0d1015', plateEdge: '#3a424e',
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
  vcGloss: pbr('gloss', '#ffffff', 0, 0.28),
  light: unlitM('light', [1, 1, 1, 1], BOTH),                       // vertex colours, unlit, opaque
  glow: unlitM('glow', [1, 1, 1, 1], { ...BLEND, ...BOTH }),         // vertex colours and alpha, unlit
};
// a vertex colour: '#hex' → linear rgba
const col = (hex, a = 1) => [...lin(hex), a];

// ---------------------------------------------------------------- text into textures
// A page of text drawn with lib/font.mjs (Noto Sans Mono from its baked atlas, smooth at any size) at k pixels a
// cell: lines of [text, '#rgb'] runs; rects; the PNG.
class Raster {
  constructor(w, h, bg) { this.w = w; this.h = h; this.px = new Uint8Array(w * h * 4); this.fill(0, 0, w, h, bg); }
  fill(x, y, w, h, c) {
    const x0 = Math.max(0, Math.round(x)), y0 = Math.max(0, Math.round(y)), x1 = Math.min(this.w, Math.round(x + w)), y1 = Math.min(this.h, Math.round(y + h));
    for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) this.px.set(c, (j * this.w + i) * 4);
  }
  frame(x, y, w, h, t, c) { this.fill(x, y, w, t, c); this.fill(x, y + h - t, w, t, c); this.fill(x, y, t, h, c); this.fill(x + w - t, y, t, h, c); }
  // text at (x, y) (top left of the first cell), k pixels a cell, in the bold weight if asked; returns the width in pixels
  text(x, y, str, c, k, bold = false) {
    [...str].forEach((ch, ci) => drawGlyph(this.px, this.w, this.h, ch, x + ci * ADV * k, y, k, c, bold));
    return ([...str].length * ADV - 1) * k;
  }
  // runs: [[text, color], ...] on one line
  runs(x, y, runs, k, bold = false) { let cx = x; for (const [t, c] of runs) { this.text(cx, y, t, c, k, bold); cx += [...t].length * ADV * k; } return cx - x; }
  ring(cx, cy, r, w, c) { for (let j = Math.floor(cy - r - w); j <= cy + r + w; j++) for (let i = Math.floor(cx - r - w); i <= cx + r + w; i++) { const d = Math.hypot(i + 0.5 - cx, j + 0.5 - cy); if (Math.abs(d - r) < w / 2 && i >= 0 && j >= 0 && i < this.w && j < this.h) this.px.set(c, (j * this.w + i) * 4); } }
  line(x0, y0, x1, y1, w, c) { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0)); for (let s = 0; s <= n; s++) { const t = s / Math.max(1, n); this.fill(x0 + (x1 - x0) * t - w / 2, y0 + (y1 - y0) * t - w / 2, w, w, c); } }
  png() { return encodePng(this.w, this.h, this.px); }
}
// a texture's material: unlit (a screen, a plate that is read) or lit (paper, a packet's face)
const textured = (name, raster, { unlit = true, sampler = 'clamp', rough = 0.85 } = {}) => {
  const t = g.texturePng(raster.png(), name, sampler);
  return g.material({
    name, pbrMetallicRoughness: { baseColorTexture: { index: t }, metallicFactor: 0, roughnessFactor: unlit ? 1 : rough },
    ...(unlit ? { extensions: { KHR_materials_unlit: {} } } : {}),
  });
};
// a flat quad w × h, centred, facing +z, its texture upright
const quadGeo = (w, h, z = 0) => {
  const geo = new Geo();
  const P = [[-w / 2, -h / 2, z], [w / 2, -h / 2, z], [w / 2, h / 2, z], [-w / 2, h / 2, z]], UV = [[0, 1], [1, 1], [1, 0], [0, 0]];
  const i0 = geo.count; P.forEach((p, k) => geo.vert(p, [0, 0, 1], null, UV[k])); geo.I.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
  return geo;
};
const quadMesh = (name, w, h, material, isLit = false) => g.mesh(name, [{ geo: quadGeo(w, h).out({ unlit: !isLit }), material }]);

// A card: lines of text on a coloured ground, `cell` metres a font cell, k pixels a cell. Returns { mesh, w, h }.
// k is the texture's sharpness only (the card's size is cells × `cell`): 6 is about 1.7 texture pixels a screen pixel
// where a step frames its cards in a frame 1200 pixels wide (a phone's 390 points at 3 pixels a point); the cards a
// step comes closer to say more.
// lines: [{ runs: [[text, '#hex']], big?: n }], arrays of runs, or plain strings (in `fg`). The ground is as wide and
// high as the text and its padding, or `cols` × `rows` cells (the text then stands centred in the height).
function card(name, lines, { cell = 0.004, fg = C.white, bg = C.plate, pad = 3, padX, padY, k = 6, unlit = true, border = null, cols = null, rows = null, center = false } = {}) {
  const L = lines.map((l) => (typeof l === 'string' ? { runs: [[l, fg]] } : Array.isArray(l) ? { runs: l } : l));
  const px = padX ?? pad, py = padY ?? pad;
  const colsOf = (l) => l.runs.reduce((a, [t]) => a + [...t].length, 0) * ADV * (l.big ?? 1) - 1;
  const textH = L.reduce((a, l) => a + LINE * (l.big ?? 1), 0) - (LINE - ROWS);
  const wc = cols ?? Math.max(...L.map(colsOf)) + 2 * px, hc = rows ?? textH + 2 * py;
  const ras = new Raster(wc * k, hc * k, rgba8(bg));
  if (border) ras.frame(0, 0, wc * k, hc * k, k, rgba8(border));
  let y = rows ? Math.floor((hc - textH) / 2) : py;
  for (const l of L) {
    const x = center ? Math.floor((wc - colsOf(l)) / 2) : px;
    ras.runs(x * k, y * k, l.runs.map(([t, c]) => [t, rgba8(c)]), k * (l.big ?? 1)); y += LINE * (l.big ?? 1);
  }
  const m = textured(name, ras, { unlit });
  return { mesh: quadMesh(name, wc * cell, hc * cell, m, !unlit), w: wc * cell, h: hc * cell };
}
// a dark plate with a thin edge, for words that stand free
const plate = (name, lines, o = {}) => card(name, lines, { border: C.plateEdge, ...o });
const place = (name, parent, made, t, r, s) => g.node({ name, parent, t, r, s, mesh: made.mesh, extras: NOSHADOW });
const empty = (name, parent, t) => { anchors.push(name); return g.node({ name, parent, t }); };
const meshOf = (name, geo, material, opts = {}) => g.mesh(name, [{ geo: geo.out(opts), material }]);
const solid = (name, parent, geo, material, t, r, s) => g.node({ name, parent, t, r, s, mesh: meshOf(name, geo, material), extras: NOSHADOW });
const unlitNode = (name, parent, geo, material, t, r, s) => g.node({ name, parent, t, r, s, mesh: meshOf(name, geo, material, { unlit: true }), extras: NOSHADOW });
const yaw = (deg) => quat.axis([0, 1, 0], rad(deg));
const pitch = (deg) => quat.axis([1, 0, 0], rad(deg));

// geometry helpers
const rect = (geo, x0, y0, x1, y1, z, c) => geo.poly([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], c, [0, 0, 1]);
// a tube along a polyline (round, seg sides), radius r; c: rgba or function of 0..1 along it
const tubePath = (geo, pts, r, seg, c) => {
  const i0 = geo.count, n = pts.length;
  let prevN = null;
  pts.forEach((p, k) => {
    const a = pts[Math.max(0, k - 1)], b = pts[Math.min(n - 1, k + 1)], d = v3.norm(v3.sub(b, a));
    const nn = prevN ? v3.norm(v3.sub(prevN, v3.mul(d, v3.dot(prevN, d)))) : v3.norm(v3.cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
    prevN = nn; const bb = v3.cross(d, nn);
    const cc = typeof c === 'function' ? c(k / (n - 1)) : c, rr = typeof r === 'function' ? r(k / (n - 1)) : r;
    for (let s = 0; s <= seg; s++) { const ang = (s / seg) * TAU, o = v3.add(v3.mul(nn, Math.cos(ang)), v3.mul(bb, Math.sin(ang))); geo.vert(v3.add(p, v3.mul(o, rr)), o, cc); }
  });
  for (let k = 0; k < n - 1; k++) for (let s = 0; s < seg; s++) { const a = i0 + k * (seg + 1) + s, b = a + seg + 1; geo.I.push(a, b, a + 1, a + 1, b, b + 1); }
  return geo;
};
// a quadratic Bézier sampled at n+1 points
const bez = (a, m, b, n) => Array.from({ length: n + 1 }, (_, k) => { const t = k / n, u = 1 - t; return [u * u * a[0] + 2 * u * t * m[0] + t * t * b[0], u * u * a[1] + 2 * u * t * m[1] + t * t * b[1], u * u * a[2] + 2 * u * t * m[2] + t * t * b[2]]; });
// a round arrow from a to b: a shaft of radius r and a cone
const arrow3 = (geo, a, b, r, c, head = 2.8) => {
  const d = v3.sub(b, a), L = v3.len(d), hl = Math.min(L * 0.4, r * head * 2.6);
  const t = new Geo(); t.tubeX(0, L - hl, r, r, 10, c, c, true); t.tubeX(L - hl, L, r * head, 0, 12, c, c, true);
  t.rotate(quat.fromX(v3.norm(d))).translate(a); geo.merge(t);
  return geo;
};
// a dashed thin line from a to b
const dashes = (geo, a, b, r, c, dash = 0.03, gap = 0.03) => {
  const L = v3.len(v3.sub(b, a)), n = Math.max(1, Math.floor((L + gap) / (dash + gap)));
  for (let i = 0; i < n; i++) { const u0 = (i * (dash + gap)) / L, u1 = Math.min(1, u0 + dash / L); tubePath(geo, [v3.lerp(a, b, u0), v3.lerp(a, b, u1)], r, 5, c); }
  return geo;
};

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
const TINY = [0.001, 0.001, 0.001];
/** Shown (at `full`) in the given intervals, gone otherwise; `end` is the clip's length. */
const onOff = (clip, node, intervals, end, full = 1) => {
  const f = typeof full === 'number' ? [full, full, full] : full;
  const keys = [[0, ...(intervals.length && intervals[0][0] <= 0 ? f : TINY)]];
  for (const [a, b] of intervals) { if (a > 0) keys.push([a, ...f]); if (b < end) keys.push([b, ...TINY]); }
  keys.push([end, ...(intervals.length && intervals[intervals.length - 1][1] >= end ? f : TINY)]);
  track(clip, node, 'scale', keys, true);
};
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
/** Keys of an eased move from a to b between t0 and t1. */
const glide = (t0, t1, a, b, n = 6) => Array.from({ length: n + 1 }, (_, k) => [t0 + (t1 - t0) * k / n, ...v3.lerp(a, b, ease(k / n))]);
/** Legs [t0, t1, from, to], eased; between two legs the thing waits where the first ended, then is at the next one's start. */
const legs = (list, end) => {
  const keys = [[0, ...list[0][2]]];
  list.forEach(([t0, t1, a, b], i) => {
    if (i && t0 - 0.01 > list[i - 1][1]) keys.push([t0 - 0.01, ...list[i - 1][3]]);
    keys.push(...glide(t0, t1, a, b, 6));
  });
  keys.push([end, ...list[list.length - 1][3]]);
  return keys;
};

const piece = (name) => g.node({ name, t: AT[name] });

// ================================================================ the hardware the pieces share
// A laptop at life size: base 312 × 221 × 15 mm, a lid opened 110° (a screen of 286 × 179 mm, 16:10). +z toward the
// reader, the hinge at z = 0. The screen's pictures are textures of 1280 × 800 pixels.
const LAP = { w: 0.312, d: 0.221, t: 0.0155, lid: 0.006, sw: 0.286, sh: 0.179, open: 110 };
const SCR = { w: 1280, h: 800 };
const laptopMeshes = (() => {
  const base = new Geo(); base.chamferBox([0, LAP.t / 2, LAP.d / 2], [LAP.w, LAP.t, LAP.d], 0.003, col(C.alu), col('#c6ccd4'));
  // the keyboard: 6 rows of keys in a well, a trackpad
  const keys = new Geo(), kw = 0.0158, gap = 0.0026, y = LAP.t + 0.0004;
  rect(keys, -0.135, 0.02, 0.135, 0.125, 0, col('#5d636c'));                                   // the well
  keys.transform((p) => [p[0], y - 0.0002, LAP.d - p[1]]);   // laid flat (x, z), rows from the hinge
  const keyRows = [[14, 0], [14, 0], [14, 0], [13, 0.5], [12, 1], [11, 1.5]];
  keyRows.forEach(([n, off], r) => {
    const z = 0.03 + r * (kw + gap) + kw / 2;
    for (let i = 0; i < n; i++) {
      const x = -0.135 + gap + (off + i) * (kw + gap) + kw / 2;
      if (x + kw / 2 > 0.135) continue;
      keys.box([x, y + 0.0007, z], [kw, 0.0014, kw], col(C.key));
    }
  });
  const pad = new Geo(); rect(pad, -0.06, 0, 0.06, 0.075, 0, col('#8b9199')); pad.transform((p) => [p[0], LAP.t + 0.0002, 0.215 - p[1] - 0.005]);
  keys.merge(pad);
  const lid = new Geo(); lid.chamferBox([0, LAP.sh / 2 + 0.012, -LAP.lid / 2], [LAP.w, LAP.sh + 0.034, LAP.lid], 0.002, col(C.alu), col('#c6ccd4'));
  const bezel = new Geo(); rect(bezel, -LAP.w / 2 + 0.004, 0.004, LAP.w / 2 - 0.004, LAP.sh + 0.024, 0.0002, col('#0b0c0e'));
  return {
    base: meshOf('laptop_base', base, M.vcSatin), keys: meshOf('laptop_keys', keys, M.vc),
    lid: meshOf('laptop_lid', lid, M.vcSatin), bezel: meshOf('laptop_bezel', bezel, M.vc),
  };
})();
/** A laptop under `parent`: nodes name, name_lid (turned open), name_screen (the screen's plane: +z out of it). */
function laptop(name, parent, t, r, s) {
  const n = g.node({ name, parent, t, r, s });
  g.node({ name: `${name}_base`, parent: n, mesh: laptopMeshes.base, extras: NOSHADOW });
  g.node({ name: `${name}_keys`, parent: n, mesh: laptopMeshes.keys, extras: NOSHADOW });
  const lid = g.node({ name: `${name}_lid`, parent: n, t: [0, LAP.t, 0.002], r: quat.axis([1, 0, 0], rad(LAP.open - 90) * -1) });
  g.node({ name: `${name}_shell`, parent: lid, mesh: laptopMeshes.lid, extras: NOSHADOW });
  g.node({ name: `${name}_bezel`, parent: lid, mesh: laptopMeshes.bezel, extras: NOSHADOW });
  return g.node({ name: `${name}_screen`, parent: lid, t: [0, 0.012 + LAP.sh / 2 + 0.0015, 0.0004] });
}
const screenQuad = (name, parent, mat, z = 0) => g.node({ name, parent, t: [0, 0, z], mesh: quadMesh(name, LAP.sw, LAP.sh, mat), extras: NOSHADOW });

// A rack server u units high (the model's): 440 mm wide, `depth` deep, a dark case with lighter chamfers, a front of
// drive bays between two ears, two lights. Its origin is the middle of its front.
const UNIT = 0.04445;
const serverMeshes = (u, depth, key) => {
  const h = u * UNIT - 0.003;
  const box = new Geo(); box.chamferBox([0, 0, -depth / 2], [0.44, h, depth], 0.003, col(C.caseMid), col(C.caseEdge));
  const fr = new Geo(); rect(fr, -0.214, -h / 2 + 0.003, 0.214, h / 2 - 0.003, 0.0004, col('#111317'));
  const rows = u, perRow = 6, bw = 0.052, bh = (h - 0.012) / rows - 0.004;
  for (let r = 0; r < rows; r++) for (let i = 0; i < perRow; i++) {
    const x0 = -0.196 + i * (bw + 0.004), y0 = -h / 2 + 0.008 + r * (bh + 0.004);
    rect(fr, x0, y0, x0 + bw, y0 + bh, 0.0007, col('#343a44'));
    rect(fr, x0 + 0.004, y0 + bh * 0.3, x0 + bw * 0.45, y0 + bh * 0.7, 0.001, col('#1a1d22'));
    rect(fr, x0 + bw - 0.008, y0 + bh * 0.35, x0 + bw - 0.004, y0 + bh * 0.65, 0.001, col('#6f7986'));
  }
  for (const sx of [-1, 1]) rect(fr, sx * 0.2195 - 0.0045, -h / 2, sx * 0.2195 + 0.0045, h / 2, 0.0005, col('#4a515c'));
  const leds = new Geo(); leds.box([0.158, h / 2 - 0.012, 0.0012], [0.007, 0.006, 0.0016], col(C.led)); leds.box([0.172, h / 2 - 0.012, 0.0012], [0.007, 0.006, 0.0016], col(C.ledBlue));
  return { h, box: meshOf(`server_${key}_case`, box, M.vcSatin), front: meshOf(`server_${key}_front`, fr, M.vc), leds: meshOf(`server_${key}_leds`, leds, M.light, { unlit: true }) };
};
const SRV2 = serverMeshes(2, 0.5, '2u'), SRV2DEEP = serverMeshes(2, 0.76, '2u_deep');
function server(name, parent, t, r, s, kind = SRV2) {
  const n = g.node({ name, parent, t, r, s });
  g.node({ name: `${name}_case`, parent: n, mesh: kind.box, extras: NOSHADOW });
  g.node({ name: `${name}_front`, parent: n, mesh: kind.front, extras: NOSHADOW });
  g.node({ name: `${name}_leds`, parent: n, mesh: kind.leds, extras: NOSHADOW });
  return n;
}

// A router (the model's): a flat case 250 × 45 × 180 mm, eight sockets and a row of lights on its front. And a
// a home router: a white case with two antennas. Their origins are the middles of their undersides.
const routerMeshes = (() => {
  const box = new Geo(); box.chamferBox([0, 0.0225, 0], [0.25, 0.045, 0.18], 0.004, col(C.caseMid), col(C.caseEdge));
  const fr = new Geo();
  for (let k = 0; k < 8; k++) { const x0 = -0.108 + k * 0.022; rect(fr, x0, 0.008, x0 + 0.017, 0.024, 0.0903, col('#0c0d10')); rect(fr, x0 + 0.003, 0.021, x0 + 0.014, 0.024, 0.0906, col('#6f7986')); }
  const leds = new Geo(); for (let k = 0; k < 8; k++) leds.box([-0.0995 + k * 0.022, 0.033, 0.0905], [0.006, 0.004, 0.0016], col(k % 3 ? C.led : '#b9f2c9'));
  box.merge(fr);
  const home = new Geo(); home.chamferBox([0, 0.02, 0], [0.22, 0.04, 0.15], 0.006, col('#d5dae1'), col('#f2f4f7'));
  for (const sx of [-1, 1]) home.box([sx * 0.085, 0.11, -0.06], [0.012, 0.15, 0.008], col('#c4cad2'));
  const hl = new Geo(); for (let k = 0; k < 5; k++) hl.box([-0.06 + k * 0.022, 0.022, 0.0755], [0.008, 0.004, 0.0016], col(k === 4 ? C.ledBlue : C.led));
  return {
    box: meshOf('router_case', box, M.vcSatin), leds: meshOf('router_lights', leds, M.light, { unlit: true }),
    home: meshOf('home_router_case', home, M.vcSatin), homeLeds: meshOf('home_router_lights', hl, M.light, { unlit: true }),
  };
})();
function router(name, parent, t, r, s, home = false) {
  const n = g.node({ name, parent, t, r, s, mesh: home ? routerMeshes.home : routerMeshes.box, extras: NOSHADOW });
  g.node({ name: `${name}_l`, parent: n, mesh: home ? routerMeshes.homeLeds : routerMeshes.leds, extras: NOSHADOW });
  return n;
}

// A packet as a small thing: a block in three bands, the IP header, the TCP header and what it carries (the same
// colours as the packet taken apart: a request amber, an answer blue). Along +x, its origin its middle.
const packetGeo = (w, h, d, bands) => {
  const geo = new Geo(); let x = -w / 2;
  for (const [share, hex] of bands) { geo.chamferBox([x + (share * w) / 2, 0, 0], [share * w - 0.0015, h, d], Math.min(h, d) * 0.12, col(hex), col(shade(hex, 1.18))); x += share * w; }
  return geo;
};
const REQ_BANDS = [[0.22, C.amber], [0.2, C.orange], [0.58, C.payload]], ANS_BANDS = [[0.22, C.cyan], [0.2, C.blue], [0.58, C.payload]];

// A slab with words on its face: a chamfered block w × h × d, its front a lit texture (ground `hex`, words in `ink`).
function slab(name, parent, t, { w, h, d = 0.06, hex, ink = '#1a1208', lines, cell, k = 6, padX = 4 }) {
  const n = g.node({ name, parent, t });
  const body = new Geo(); body.chamferBox([0, 0, -d / 2], [w, h, d], 0.006, col(shade(hex, 0.7)), col(shade(hex, 0.92)));
  g.node({ name: `${name}_block`, parent: n, mesh: meshOf(`${name}_block`, body, M.vc), extras: NOSHADOW });
  const c = card(`${name}_face`, lines, { cell, k, fg: ink, bg: hex, cols: Math.round((w - 0.012) / cell), rows: Math.round((h - 0.012) / cell), padX, unlit: false });
  g.node({ name: `${name}_face`, parent: n, t: [0, 0, 0.0008], mesh: c.mesh, extras: NOSHADOW });
  return n;
}

// ================================================================ the browser's pictures
const BAR = 84;   // pixels of the browser's bar
function browser(ras, address) {
  ras.fill(0, 0, SCR.w, BAR, rgba8(C.chrome));
  ras.fill(0, BAR - 2, SCR.w, 2, rgba8('#b8bec8'));
  for (const [i, c] of [[0, '#e8665a'], [1, '#e8b84a'], [2, '#62c25a']]) ras.fill(14 + i * 22, 35, 14, 14, rgba8(c));
  ras.fill(84, 14, SCR.w - 92, BAR - 30, rgba8(C.bar));
  ras.runs(92, 26, address.map(([t, c]) => [t, rgba8(c)]), 4);
}
const ADDR = { x: 92, k: 4 };   // where the address starts in the bar, and its pixels a cell
// the page before the click: a page of our own (example.org is reserved for examples), one link in it
const screenA = (() => {
  const ras = new Raster(SCR.w, SCR.h, rgba8(C.screenBg));
  browser(ras, [['https://', C.grey], ['example.org', '#30353d'], ['/history-of-the-web', C.grey]]);
  const ink = rgba8('#3a404a'), soft = rgba8('#a3abb7');
  ras.text(80, 122, 'A short history of the Web', ink, 6, true);
  const rnd = mulberry32(11);
  let y = 208;
  const para = (rows) => { for (let r = 0; r < rows; r++) { let x = 80; const end = r === rows - 1 ? 520 + rnd() * 300 : 1180; while (x < end) { const w = 50 + rnd() * 140; ras.fill(x, y, Math.min(w, end - x), 16, soft); x += w + 22; } y += 36; } y += 26; };
  para(3); para(2);
  // words of text, then the link in blue, underlined, on two lines (a browser breaks a long address)
  ras.text(80, y, 'The first web page is still online:', ink, 5);
  y += 66;
  const linkLines = ['info.cern.ch/hypertext/', 'WWW/TheProject.html'], y0 = y;
  for (const l of linkLines) { const w = ras.text(80, y, l, rgba8(C.link), 6); ras.fill(80, y + 51, w, 4, rgba8(C.link)); y += 74; }
  const linkBox = { x: 80, y: y0 - 8, w: 23 * ADV * 6, h: 2 * 74 + 4, endX: 80 + 19 * ADV * 6, endY: y0 + 74 + 24 };
  y += 20; para(2);
  return { ras, linkBox };
})();
// just after the click: the new address in the bar, its three parts in three colours, the page not yet there
const screenC = (() => {
  const ras = new Raster(SCR.w, SCR.h, rgba8('#e9edf2'));
  browser(ras, [['http://', C.amberDeep], ['info.cern.ch', '#1f8a4c'], ['/hypertext/WWW/TheProject.html', '#1b6fb8']]);
  ras.fill(0, BAR, 470, 7, rgba8(C.link));   // a bar that grows while the page loads
  return ras;
})();
// The first web page, as info.cern.ch serves it (TheProject.html, restored by CERN in 2013): its heading, then its
// text and links, blocks of [words, link?, no space before?] runs. A browser breaks the lines to the window's width.
const PROJECT = [
  { runs: [['The WorldWideWeb (W3) is a wide-area'], ['hypermedia', 1], ['information retrieval initiative aiming to give universal access to a large universe of documents.']] },
  null,
  { runs: [['Everything there is online about W3 is linked directly or indirectly to this document, including an'], ['executive summary', 1], ['of the project,'], ['Mailing lists', 1], [','], ['Policy', 1], [", November's"], ['W3 news', 1], [','], ['Frequently Asked Questions', 1], ['.']] },
  null,
  { runs: [["What's out there?", 1]] },
  { indent: 4, runs: [["Pointers to the world's online information,"], ['subjects', 1], [','], ['W3 servers', 1], [', etc.', 0, 1]] },
  { runs: [['Help', 1]] },
  { indent: 4, runs: [['on the browser you are using']] },
  { runs: [['Software Products', 1]] },
  { indent: 4, runs: [['A list of W3 project components and their current state. (e.g.'], ['Line Mode', 1], [',X11'], ['Viola', 1], [','], ['NeXTStep', 1], [','], ['Servers', 1], [','], ['Tools', 1], [','], ['Mail robot', 1], [','], ['Library', 1], [')']] },
  { runs: [['Technical', 1]] },
  { indent: 4, runs: [['Details of protocols, formats, program internals etc']] },
  { runs: [['Bibliography', 1]] },
  { indent: 4, runs: [['Paper documentation on W3 and references.']] },
];
/** The first page drawn from (x0, y0), `cols` characters a line at k pixels a cell, down to maxY. */
const drawProject = (ras, x0, y0, k, { heading = 6, cols = 47, maxY = Infinity, lineH = 13 } = {}) => {
  ras.text(x0, y0, 'World Wide Web', rgba8('#111318'), heading, true);
  let y = y0 + heading * 13;
  const ink = rgba8('#1b1e24'), blue = rgba8('#1a55c8');
  for (const block of PROJECT) {
    if (y + lineH * k > maxY) return;
    if (!block) { y += lineH * k * 0.7; continue; }
    const indent = block.indent ?? 0;
    let cx = indent, prev = null;
    block.runs.forEach(([text, isLink, glue], ri) => {
      text.split(' ').forEach((word, wi) => {
        const n = [...word].length, space = cx > indent && !(glue && wi === 0) ? 1 : 0;
        if (cx + space + n > cols) { y += lineH * k; cx = indent; prev = null; }
        const sp = cx > indent && !(glue && wi === 0) ? 1 : 0;
        if (y + ROWS * k > maxY) return;
        const x = x0 + (cx + sp) * ADV * k;
        ras.text(x, y, word, isLink ? blue : ink, k);
        if (isLink) { const from = prev === ri && sp ? x - ADV * k : x; ras.fill(from, y + 8.5 * k, x + (n * ADV - 1) * k - from, Math.max(1, k / 2), blue); }
        cx += sp + n; prev = ri;
      });
    });
    y += lineH * k;
  }
};
const screenB = (() => {
  const ras = new Raster(SCR.w, SCR.h, rgba8('#ffffff'));
  browser(ras, [['http://', C.grey], ['info.cern.ch', '#30353d'], ['/hypertext/WWW/TheProject.html', C.grey]]);
  drawProject(ras, 70, BAR + 34, 4, { heading: 7, cols: 47, maxY: SCR.h - 6 });
  return ras;
})();
const screenMatA = textured('screen_page_a', screenA.ras);
const screenMatB = textured('screen_first_page', screenB);
const screenMatC = textured('screen_loading', screenC);
// the same page as a sheet: the file's name, then the page (its end runs off the sheet)
const SHEET = { w: 1000, h: 1290 };
const sheetMat = (() => {
  const ras = new Raster(SHEET.w, SHEET.h, rgba8('#f1f3f6'));
  ras.fill(0, 0, SHEET.w, 92, rgba8('#cfd6df'));
  ras.text(44, 26, 'TheProject.html', rgba8('#2a2f38'), 5);
  drawProject(ras, 44, 130, 4, { heading: 9, cols: 38, maxY: SHEET.h - 30 });
  ras.frame(0, 0, SHEET.w, SHEET.h, 5, rgba8('#aab3bf'));
  return textured('first_page_sheet', ras);
})();

// ================================================================ the laptop, the click, the address
{
  const P = piece('laptop');
  const scr = laptop('lap', P, [0, 0, 0]);
  const S = { w: LAP.sw, h: LAP.sh };
  screenQuad('screen_a', scr, screenMatA); screenQuad('screen_b', scr, screenMatB, 0.00015); screenQuad('screen_c', scr, screenMatC, 0.0003);
  // screen pixels → the screen's metres
  const px = (x, y) => [(x / SCR.w - 0.5) * S.w, (0.5 - y / SCR.h) * S.h];
  const lb = screenA.linkBox, [lx0, ly0] = px(lb.x - 10, lb.y), [lx1, ly1] = px(lb.x + lb.w + 10, lb.y + lb.h);
  // the link, lit while the pointer presses it
  const hl = new Geo(); rect(hl, lx0, ly1, lx1, ly0, 0, col(C.linkLit, 0.45));
  unlitNode('link_lit', scr, hl, M.glow, [0, 0, 0.0006]);
  // the pointer: an arrow, white with a dark edge, its tip at its origin
  const ptr = new Geo(), pts = [[0, 0], [0, -0.0176], [0.0042, -0.0136], [0.0072, -0.0206], [0.0098, -0.0194], [0.0068, -0.0126], [0.0124, -0.0124]].map(([x, y]) => [x * 1.5, y * 1.5]);
  const grow = (s) => pts.map(([x, y]) => [x * s - 0.0009 * (s - 1) * 10, y * s + 0.0012 * (s - 1) * 10]);
  const fan = (geo, P2, z, c) => { const cx = P2.reduce((a, p) => a + p[0], 0) / P2.length, cy = P2.reduce((a, p) => a + p[1], 0) / P2.length; for (let i = 0; i < P2.length; i++) { const a = P2[i], b = P2[(i + 1) % P2.length]; geo.poly([[cx, cy, z], [a[0], a[1], z], [b[0], b[1], z]].reverse(), c, [0, 0, 1]); } };
  fan(ptr, grow(1.14), 0, col('#111111')); fan(ptr, pts, 0.0003, col('#ffffff'));
  const [ex, ey] = px(lb.endX, lb.endY);
  const linkAt = [ex - 0.05, ey - 0.002, 0.0012];
  unlitNode('pointer', scr, ptr, M.light, linkAt);
  empty('label_link', scr, [ex + 0.008, ey + 0.004, 0.001]);
  // the address's name stands above the lid (on a phone a label is as high as the browser's bar): a thin line down to the bar
  const AX = -S.w / 2 + 0.024, AY = S.h / 2 + 0.052;
  { const lead = new Geo(); tubePath(lead, [[AX, AY - 0.004, 0.002], [AX, S.h / 2 - 16 / SCR.h * S.h, 0.002]], 0.0006, 5, col('#aeb7c2')); unlitNode('address_lead', 'screen_a', lead, M.light); }
  empty('label_address', scr, [AX, AY, 0.002]);
  empty('label_laptop', P, [0.12, 0.016, 0.16]);
  // click: the pointer comes to the link and presses (the link lights); the browser asks for the new page (its
  // address in the bar, the page empty); then the loop starts again
  const from = [0.1, -0.075, 0.0012], E = 7;
  track('click', 'pointer', 'translation', [...glide(0, 1.2, from, linkAt, 8), [5.6, ...linkAt], ...glide(5.7, E, linkAt, from, 5)]);
  onOff('click', 'link_lit', [[1.4, 2.6]], E);
  onOff('click', 'screen_c', [[2.6, 5.6]], E);
  // the address taken apart: three plates in front of the screen, each from its part of the address in the bar
  const U = g.node({ name: 'url', parent: scr });
  const barY = S.h / 2 - (BAR / 2 + 1) / SCR.h * S.h, segX = (c0, n) => px(ADDR.x + (c0 + n / 2) * ADV * ADDR.k, 0)[0];
  const parts = [
    ['url_scheme', 'http://', C.amber, [-0.103, 0.045], segX(0, 7)],
    ['url_host', 'info.cern.ch', C.green, [-0.052, 0.010], segX(7, 12)],
    ['url_path', '/hypertext/WWW/TheProject.html', C.cyan, [0, -0.020], segX(19, 30)],
  ];
  const leads = new Geo(), Z = 0.03;
  for (const [name, text, c, [x, y], sx] of parts) {
    const made = card(name, [[[text, c]]], { cell: 0.0015, border: shade(c, 0.55), k: 8 });
    const at = [x, y, Z], from2 = [sx, barY, 0.002];
    place(name, U, made, at);
    track('url_split', name, 'translation', [[0, ...from2], ...glide(0.3, 1.5, from2, at, 8), [6, ...at]]);
    track('url_split', name, 'scale', [[0, 0.5, 0.5, 0.5], ...glide(0.3, 1.5, [0.5, 0.5, 0.5], [1, 1, 1], 8), [6, 1, 1, 1]]);
    // a thin line from the address's part to its plate
    const top = [Math.max(x - made.w / 2 + 0.01, Math.min(x + made.w / 2 - 0.01, sx)), y + made.h / 2, Z];
    tubePath(leads, [[sx, barY - 0.008, 0.001], top], 0.0005, 5, col(c));
    if (name === 'url_path') empty(`label_${name}`, U, [x - made.w / 2 + 0.004, y - made.h / 2 - 0.007, Z]);
    else empty(`label_${name}`, U, [x + made.w / 2 + 0.008, y + 0.001, Z]);
  }
  unlitNode('url_leads', U, leads, M.light);
}

// ================================================================ the name looked up (DNS)
// The laptop, the resolver it asks (its network's or its provider's), and three name servers: the root, the servers
// of ch, the servers of cern.ch, each a step down and nearer. The question goes from the resolver to each in turn;
// each answers with the next to ask, cern.ch's with the address, which ends beside the laptop.
// Drawn at three quarters of life size, so the plates that carry the words can be read beside them.
{
  const P = piece('dns'), S = 0.75, HW = 0.165;
  const LAPT = [-0.56, -0.445, 0.05];
  laptop('dns_lap', P, LAPT, yaw(24), S);
  screenQuad('dns_lap_page', 'dns_lap_screen', screenMatA);
  const RES = [-0.4, 0.05, 0], ROOT = [0.33, 0.31, 0], TLD = [0.25, 0.035, 0], AUTH = [0.04, -0.24, 0];
  server('resolver', P, RES, yaw(-14), S);
  server('ns_root', P, ROOT, yaw(-20), S); server('ns_ch', P, TLD, yaw(-20), S); server('ns_cern', P, AUTH, yaw(-20), S);
  // who talks to whom: thin lines from the laptop to the resolver, and from the resolver to each name server
  const wires = new Geo();
  const lapOut = v3.add(LAPT, [0.05, 0.03, -0.06]), resIn = v3.add(RES, [-HW + 0.02, 0, -0.06]), resOut = v3.add(RES, [HW, 0, -0.04]);
  tubePath(wires, bez(lapOut, [lapOut[0] - 0.02, RES[1] - 0.1, -0.1], resIn, 14), 0.0035, 6, col(C.fibre));
  for (const srv of [ROOT, TLD, AUTH]) { const to = v3.add(srv, [-HW, 0, -0.03]); tubePath(wires, bez(resOut, [(resOut[0] + to[0]) / 2, to[1], -0.06], to, 14), 0.0035, 6, col(C.fibre)); }
  unlitNode('dns_wires', P, wires, M.light);
  // the plates: the question, and each server's answer; a plate rests over the machine it is at
  const CELL = 0.0046;
  const Q = card('dns_q', [[['info.cern.ch ?', C.amber]]], { cell: CELL, bg: '#1a140a', border: C.amber });
  const A1 = card('dns_a1', [[['ask ch.', C.white]]], { cell: CELL, bg: '#12151b', border: C.grey });
  const A2 = card('dns_a2', [[['ask cern.ch.', C.white]]], { cell: CELL, bg: '#12151b', border: C.grey });
  const A3 = card('dns_a3', [[['188.184.67.127', C.green]]], { cell: CELL, bg: '#0c1a10', border: C.green });
  const over = (srv, made) => [srv[0] - HW + made.w / 2, srv[1] + 0.08, 0.07];
  // Where the answer ends: beside the laptop, no empty plate waiting for it. The model at rest (no clip playing: a
  // viewer that has stopped the time, the first frames of a step) is the lookup done: the question at the resolver,
  // the address beside the laptop, its name on it. The clip starts there and holds it (a still of the step is taken
  // in that time), then asks again from the laptop; while it asks, the address is away and the anchor of its name
  // is far under the frame, where the viewer draws no label. The answer lands as the clip ends.
  const slotAt = [LAPT[0] + 0.21 + A3.w / 2, LAPT[1] + 0.035, 0.12], lapAt = [LAPT[0] + 0.02, LAPT[1] + 0.2, 0.12];
  const answerAt = [slotAt[0] + A3.w / 2 + 0.02, slotAt[1] + 0.012, 0.12];
  const HOLD = 3.35, E = HOLD + 10.65, T = (t) => HOLD + t;
  place('dns_q', P, Q, over(RES, Q)); place('dns_a1', P, A1, over(ROOT, A1), null, TINY); place('dns_a2', P, A2, over(TLD, A2), null, TINY);
  place('dns_a3', P, A3, over(AUTH, A3), null, TINY); place('dns_a3_lap', P, A3, slotAt);
  track('dns_lookup', 'dns_q', 'translation', [[0, ...over(RES, Q)], [HOLD - 0.15, ...over(RES, Q)], [HOLD - 0.1, ...lapAt],
    ...legs([[T(0.2), T(1.0), lapAt, over(RES, Q)], [T(2.1), T(2.9), over(RES, Q), over(ROOT, Q)], [T(4.7), T(5.5), over(RES, Q), over(TLD, Q)], [T(7.2), T(8.0), over(RES, Q), over(AUTH, Q)]], E).slice(1)]);
  onOff('dns_lookup', 'dns_q', [[0, HOLD - 0.2], [T(0), T(3.3)], [T(4.5), T(5.9)], [T(7.0), T(8.4)]], E);
  track('dns_lookup', 'dns_a1', 'translation', legs([[T(3.5), T(4.3), over(ROOT, A1), over(RES, A1)]], E));
  onOff('dns_lookup', 'dns_a1', [[T(3.3), T(4.6)]], E);
  track('dns_lookup', 'dns_a2', 'translation', legs([[T(6.1), T(6.9), over(TLD, A2), over(RES, A2)]], E));
  onOff('dns_lookup', 'dns_a2', [[T(5.9), T(7.1)]], E);
  track('dns_lookup', 'dns_a3', 'translation', legs([[T(8.6), T(9.4), over(AUTH, A3), over(RES, A3)], [T(9.7), T(10.6), over(RES, A3), slotAt]], E));
  onOff('dns_lookup', 'dns_a3', [[T(8.4), E]], E);
  onOff('dns_lookup', 'dns_a3_lap', [[0, HOLD]], E);
  const under = (srv) => [srv[0] - HW + 0.005, srv[1] - 0.045, 0.04];
  empty('label_resolver', P, under(RES));
  empty('label_ns_root', P, v3.add(under(ROOT), [-0.022, 0, 0]));
  empty('label_ns_ch', P, under(TLD));
  empty('label_ns_cern', P, under(AUTH));
  empty('label_dns_lap', P, [LAPT[0] - 0.12, LAPT[1] + 0.245, 0.05]);
  empty('label_dns_answer', P, answerAt);
  track('dns_lookup', 'label_dns_answer', 'translation', [[0, ...answerAt], [HOLD, ...v3.add(answerAt, [0, -40, 0])], [E, ...v3.add(answerAt, [0, -40, 0])]], true);
}

// ================================================================ a packet taken apart
// The request in one IP packet: the IP header (from, to, time to live, protocol), the TCP header (ports, sequence
// number), the request's text. Under it the two packets of the answer (2217 bytes of page and a header, in packets
// of at most 1500 bytes), as long as the bytes they carry. 192.0.2.10 is an address reserved for examples (RFC
// 5737), in place of the laptop's.
{
  const P = piece('packet');
  const W = 0.71, X0 = -0.6, XM = X0 + W / 2, CELL = 0.0039, H3 = 0.152, H2 = 0.113, GAP = 0.03;
  const TCPY = 0, IPY = H2 / 2 + GAP + H3 / 2, BODYY = -H2 / 2 - GAP - H3 / 2;
  const req = g.node({ name: 'pkt_req', parent: P });
  slab('pkt_ip', req, [XM, IPY, 0], { w: W, h: H3, hex: C.amber, lines: ['from 192.0.2.10', 'to 188.184.67.127', 'time to live 64, protocol TCP'], cell: CELL });
  slab('pkt_tcp', req, [XM, TCPY, 0], { w: W, h: H2, hex: C.orange, lines: ['port 51234 → port 80', 'sequence number 1, ack 1'], cell: CELL });
  slab('pkt_body', req, [XM, BODYY, 0], { w: W, h: H3, hex: C.payload, ink: '#14171c', lines: ['GET /hypertext/WWW/', 'TheProject.html HTTP/1.1', 'Host: info.cern.ch'], cell: CELL });
  // the two packets of the answer, whole: two short header bands and the bytes, as long as the bytes they carry
  const AY = BODYY - H3 / 2 - 0.105;
  const A = g.node({ name: 'pkt_answer', parent: P, t: [0, AY, 0] });
  const L1 = 0.44, L2 = (L1 * 990) / 1460, HEAD = 0.06;
  [[X0, L1, '1460 bytes'], [X0 + L1 + 0.02, L2, '990 bytes']].forEach(([x0, w, text], i) => {
    const hb = new Geo(); hb.merge(packetGeo(HEAD, 0.085, 0.05, [[0.5, C.cyan], [0.5, C.blue]]));
    solid(`pkt_ans${i + 1}_head`, A, hb, M.vc, [x0 + HEAD / 2, 0, -0.025]);
    slab(`pkt_ans${i + 1}`, A, [x0 + HEAD + (w - HEAD) / 2, 0, 0], { w: w - HEAD, h: 0.085, d: 0.05, hex: C.payload, ink: '#14171c', lines: [text], cell: CELL, padX: 3 });
  });
  // the parts close into one packet and come apart again
  const E = 8;
  for (const [n, y] of [['pkt_ip', IPY], ['pkt_tcp', TCPY], ['pkt_body', BODYY]]) {
    const open = [XM, y, 0], shut = [XM, y - Math.sign(y) * (GAP - 0.002), 0];
    track('packet_open', n, 'translation', [[0, ...open], [4.4, ...open], ...glide(4.4, 5.2, open, shut, 6), [6.2, ...shut], ...glide(6.2, 7.0, shut, open, 6), [E, ...open]]);
  }
  empty('label_pkt_ip', P, [X0 + W + 0.014, IPY + 0.02, 0]);
  empty('label_pkt_tcp', P, [X0 + W + 0.014, TCPY + 0.02, 0]);
  empty('label_pkt_body', P, [X0 + W + 0.014, BODYY + 0.02, 0]);
  empty('label_pkt_answer', P, [X0 + 0.01, AY - 0.085 / 2 - 0.03, 0.002]);
}

// ================================================================ the time diagram
// Two rails down the page, the laptop's (in Vilnius) and the server's (at CERN); time runs down. The times are those
// measured on 23 December 2026 (facts.md): a round trip of 42 ms. A packet's arrow takes half of that each way.
// Beside them, the time light needs in a straight fibre from Vilnius to CERN: 8.1 ms each way. The rails keep to the
// left of the frame: what is named at the server's rail has its words to the right of it.
const MS = 0.0108;
{
  const P = piece('ladder');
  const XL = -0.8, XR = 0.29, Y0 = 0.283, y = (ms) => Y0 - ms * MS;
  const rails = new Geo();
  for (const x of [XL, XR]) { const t = new Geo(); t.tubeX(y(90), y(-4.5), 0.007, 0.007, 10, col('#7d8794'), col('#7d8794'), true); t.rotate(quat.axis([0, 0, 1], rad(90))).translate([x, 0, 0]); rails.merge(t); }
  solid('lad_rails', P, rails, M.vcSatin);
  // what stands at the head of each rail: the laptop, the server
  laptop('lad_lap', P, [XL, y(-4.5), -0.06], yaw(14), 0.8);
  screenQuad('lad_lap_page', 'lad_lap_screen', screenMatA);
  server('lad_srv', P, [XR, y(-4.5) + 0.035, 0.06], yaw(-16), 0.75);
  const half = 21;   // ms one way (half the round trip measured)
  const msgs = [
    // [toggle group, name, from side, t0 (ms), colour]
    ['lad_tcp', 'lad_syn', 'L', 0, C.amber],
    ['lad_tcp', 'lad_synack', 'R', 21, C.cyan],
    ['lad_tcp', 'lad_ack', 'L', 42, C.amber],
    ['lad_http', 'lad_get', 'L', 42.6, C.amber],
    ['lad_http', 'lad_ans1', 'R', 63.4, C.cyan],
    ['lad_http', 'lad_ans2', 'R', 64.2, C.cyan],
  ];
  const groups = { lad_tcp: g.node({ name: 'lad_tcp', parent: P }), lad_http: g.node({ name: 'lad_http', parent: P }) };
  const ends = {};
  for (const [grp, name, side, t0, c] of msgs) {
    const a = [side === 'L' ? XL : XR, y(t0), 0], b = [side === 'L' ? XR : XL, y(t0 + half), 0];
    const geo = new Geo(); arrow3(geo, a, b, 0.0055, col(c));
    unlitNode(name, groups[grp], geo, M.light);
    ends[name] = [a, b, side];
  }
  // a packet running along each arrow, at the diagram's pace: 1 s of clip for 20 ms
  const E = 6;
  const pk = { L: meshOf('lad_pk_req', packetGeo(0.085, 0.036, 0.03, REQ_BANDS), M.light, { unlit: true }), R: meshOf('lad_pk_ans', packetGeo(0.085, 0.036, 0.03, ANS_BANDS), M.light, { unlit: true }) };
  for (const [grp, name, side, t0] of msgs) {
    const [a, b] = ends[name], n = `${name}_dot`, up = [0, 0, 0.02];
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    g.node({ name: n, parent: groups[grp], t: v3.add(a, up), r: quat.axis([0, 0, 1], side === 'L' ? ang : ang + Math.PI), s: TINY, mesh: pk[side], extras: NOSHADOW });
    const s0 = (t0 / 90) * 4.5, s1 = ((t0 + half) / 90) * 4.5;
    track('handshake', n, 'translation', [[0, ...v3.add(a, up)], [s0, ...v3.add(a, up)], [s1, ...v3.add(b, up)], [E, ...v3.add(b, up)]]);
    onOff('handshake', n, [[s0, s1]], E);
  }
  // the packets' names (the handshake step): plates along their arrows, the request's to the right of the server
  const NM = g.node({ name: 'lad_names', parent: P });
  const along = (name, text, c, u, cell = 0.008) => {
    const [a, b, side] = ends[name], made = plate(`${name}_t`, [[[text, c]]], { cell });
    const L2R = side === 'L', p0 = L2R ? a : b, p1 = L2R ? b : a, ang = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);
    const nrm = [-Math.sin(ang), Math.cos(ang), 0];
    place(`${name}_t`, NM, made, v3.add(v3.add(v3.lerp(p0, p1, u), v3.mul(nrm, made.h / 2 + 0.02)), [0, 0, 0.012]), quat.axis([0, 0, 1], ang));
  };
  along('lad_syn', 'SYN', C.amber, 0.4);
  along('lad_synack', 'SYN-ACK', C.cyan, 0.36);
  along('lad_ack', 'ACK', C.amber, 0.74);
  along('lad_ans1', 'HTTP/1.1 200 OK', C.cyan, 0.4, 0.007);
  const get = plate('lad_get_t', [[['GET /hypertext/WWW/', C.amber]], [['TheProject.html', C.amber]]], { cell: 0.0068 });
  place('lad_get_t', NM, get, [XR + 0.06 + get.w / 2, y(63.5) - 0.01, 0.012]);
  // the times, and the light in a straight fibre
  const T = g.node({ name: 'lad_times', parent: P });
  const marks = new Geo();
  const tick = (side, ms, text, c = '#d5dbe3') => {
    const made = plate(`lad_ms_${String(ms).replace('.', '_')}`, [[[text, c]]], { cell: 0.0072 });
    const x = side === 'L' ? XL - 0.062 - made.w / 2 : XR + 0.062 + made.w / 2;
    place(`lad_ms_${String(ms).replace('.', '_')}`, T, made, [x, y(ms), 0.012]);
    rect(marks, side === 'L' ? XL - 0.06 : XR + 0.012, y(ms) - 0.004, side === 'L' ? XL - 0.012 : XR + 0.06, y(ms) + 0.004, 0.004, col(c === C.green ? C.green : '#aeb7c2'));
  };
  tick('L', 0, '0 ms'); tick('L', 42, '42 ms'); tick('L', 84, '84 ms'); tick('R', 21, '21 ms'); tick('R', 63, '63 ms');
  tick('R', 8.1, '8.1 ms each way', C.green);
  // light in a straight fibre, there and back: two thick green arrows; a thin line up to where its name stands
  const LX = -0.6, LY = 0.705, uL = (LX - XL) / (XR - XL);
  rect(marks, LX - 0.003, y(8.1 * uL) + 0.012, LX + 0.003, LY - 0.03, 0.004, col(C.green));
  unlitNode('lad_marks', T, marks, M.light);
  const fib = new Geo();
  arrow3(fib, [XL, y(0), 0.01], [XR, y(8.1), 0.01], 0.0085, col(C.green), 2.4);
  arrow3(fib, [XR, y(8.1), 0.01], [XL, y(16.2), 0.01], 0.0085, col(C.green), 2.4);
  unlitNode('lad_light', T, fib, M.light);
  empty('label_lad_l', P, [-1.06, 0.665, 0]);
  empty('label_lad_r', P, [0.085, 0.292, 0.01]);
  empty('label_lad_syn', P, [XR + 0.036, y(21) - 0.03, 0.01]);
  empty('label_lad_get', P, [XL + 0.03, y(84.4) - 0.04, 0.01]);
  empty('label_lad_light', P, [LX, LY, 0.01]);
  empty('label_lad_rtt', P, [-0.155, y(42) + 0.055, 0.02]);
  empty('label_lad_end', P, [XL + 0.03, y(84.4) - 0.04, 0.02]);
}

// ================================================================ the routers on the way
// The laptop, a home router, then the routers that answered a trace to info.cern.ch from Vilnius on 23 Dec 2026
// (13 answered in all; those inside CERN's network did not answer), and CERN's server. One
// row, bent round so it fits the frame: out along the back, round the bend, back along the front. A packet goes from
// one to the next. Their spacing says nothing about distance: it is a row, not a map.
{
  const P = piece('route');
  const N = 13, R = 0.7;
  // five along the back, four round the bend, four along the front
  const spots = [];
  for (let i = 0; i < 5; i++) spots.push([-0.78 + i * 0.3, 0, -R]);
  for (const a of [-54, -18, 18, 54]) spots.push([0.5 + 0.5 * Math.cos(rad(a)), 0, R * Math.sin(rad(a))]);
  for (let i = 0; i < 4; i++) spots.push([0.46 - i * 0.29, 0, R]);
  const LAPT = [-1.17, 0, -R], SRV = [-0.79, 0.043, R + 0.04];
  laptop('rt_lap', P, LAPT, yaw(22));
  screenQuad('rt_lap_page', 'rt_lap_screen', screenMatA);
  server('rt_cern', P, SRV, yaw(-14), 0.8);
  for (let i = 0; i < N; i++) router(`rt_${i + 1}`, P, spots[i], i >= 5 && i < 9 ? yaw([-20, -8, 8, 20][i - 5]) : null, null, i === 0);
  // the links between them: one thin fibre along the row, through every router
  const pts = [v3.add(LAPT, [0.1, 0.012, -0.02]), ...spots.map((p) => v3.add(p, [0, 0.012, 0])), v3.add(SRV, [0.14, -0.03, -0.05])];
  const smooth = []; for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < 6; k++) smooth.push(v3.lerp(pts[i], pts[i + 1], k / 6)); smooth.push(pts[pts.length - 1]);
  const links = new Geo(); tubePath(links, smooth, 0.0055, 6, col(C.fibre));
  unlitNode('rt_links', P, links, M.light);
  // the packet, hopping from one to the next along the row
  const UP = [0, 0.115, 0];
  g.node({ name: 'rt_packet', parent: P, t: v3.add(LAPT, [0, 0.26, 0]), mesh: meshOf('rt_packet', packetGeo(0.16, 0.06, 0.045, REQ_BANDS), M.light, { unlit: true }), extras: NOSHADOW });
  const hop = 0.5, stops = [v3.add(LAPT, [0, 0.26, 0]), ...spots.map((p) => v3.add(p, UP)), v3.add(SRV, [0, 0.13, -0.1])];
  const keys = [[0, ...stops[0]]];
  for (let i = 0; i < stops.length - 1; i++) {
    const t0 = 0.3 + i * hop;
    for (let k = 1; k <= 5; k++) keys.push([t0 + (hop - 0.14) * k / 5, ...v3.lerp(stops[i], stops[i + 1], ease(k / 5))]);
  }
  const E = 0.3 + (stops.length - 1) * hop + 1.6;
  keys.push([E - 0.4, ...stops[stops.length - 1]], [E, ...stops[stops.length - 1]]);
  track('hops', 'rt_packet', 'translation', keys);
  onOff('hops', 'rt_packet', [[0, E - 0.4]], E);
  // each router's lights go out for a moment as it reads the packet's address
  for (let i = 0; i < N; i++) { const t = 0.3 + (i + 1) * hop - 0.14; onOff('hops', `rt_${i + 1}_l`, [[0, t], [t + 0.12, E]], E); }
  empty('label_rt_lap', P, v3.add(LAPT, [-0.17, 0, 0.3]));
  empty('label_rt_home', P, v3.add(spots[0], [0.16, 0, 0.3]));
  empty('label_rt_mid', P, v3.add(spots[5], [-0.2, 0, 0.26]));
  empty('label_rt_last', P, v3.add(spots[N - 1], [-0.13, 0, 0.2]));
  empty('label_rt_cern', P, v3.add(SRV, [-0.2, 0.05, -0.4]));
}

// ================================================================ a fibre-optic cable cut open
// A gel-free loose-tube cable for outdoor use, at 20 times life size, after Corning's generic specification PGS067:
// a black polyethylene jacket, six buffer tubes 2.5 mm across stranded round a central rod of glass-reinforced
// plastic (turning one way and then the other, "S-Z"), up to twelve fibres loose in each tube, tubes and fibres in
// the TIA-598 colours. The jacket's thickness and the cable's size are the model's (the specification gives a jacket
// of at least 1.3 mm), and so is how far the tubes turn. The layers are cut back one after another along +x, as an
// installer strips a cable; the first tube's twelve fibres are spread in a fan, in the order of their colours.
{
  const P = piece('cable');
  const S = 20, mm = (v) => (v / 1000) * S;
  const R_T = mm(1.25), R_RING = mm(2.55), R_M = mm(1.2), R_JI = mm(3.9), R_J = mm(5.4), R_F = mm(0.125);
  const seg = 48;
  const X0 = -1.1, XJ = 0.0, XT = 0.4;
  // the jacket: a tube with its cut face and its inner wall
  const geo = new Geo();
  geo.tubeX(X0, XJ, R_J, R_J, seg, col(C.jacket), col(C.jacket));
  const inner = new Geo(); inner.tubeX(XJ - 0.12, XJ, R_JI, R_JI, seg, col('#0c0d0f'), col('#0c0d0f')); inner.transform((p) => p, (n) => [-n[0], -n[1], -n[2]]);
  inner.I = inner.I.map((_, i, I) => I[i - (i % 3) + [0, 2, 1][i % 3]]); geo.merge(inner);
  const cut = new Geo(); cut.annulus(R_JI, R_J, 0, seg, col('#3a3e46')); cut.rotate(yaw(90)).translate([XJ, 0, 0]);
  geo.merge(cut);
  solid('cab_jacket', P, geo, M.vcSatin);
  // the central rod and the six tubes round it
  const core = new Geo(); core.tubeX(XJ - 0.1, XT + 0.1, R_M, R_M, 20, col(C.member), col(C.member), true);
  const phi = (k, x) => (k / 6) * TAU + rad(90) + rad(42) * Math.sin((x - XJ) * 6.2 + 0.5);
  const tubeAt = (k, x) => [x, Math.cos(phi(k, x)) * R_RING, Math.sin(phi(k, x)) * R_RING];
  const tubes = new Geo(), fibres = new Geo(), rnd = mulberry32(19);
  let fanPath = null;
  const anchorFan = [];
  for (let k = 0; k < 6; k++) {
    const path = Array.from({ length: 29 }, (_, i) => tubeAt(k, XJ - 0.1 + ((XT - XJ + 0.1) * i) / 28));
    tubePath(tubes, path, R_T, 20, col(TIA[k]));
    const end = path[28], dir = v3.norm(v3.sub(end, path[27])), q = quat.mul(quat.fromX(dir), yaw(90));
    // the tube's cut end: its wall, and the dark inside the fibres come out of
    const wall = new Geo(); wall.annulus(R_T * 0.74, R_T, 0, 20, col(shade(TIA[k], 0.8))); wall.disc(R_T * 0.74, -0.0005, 20, col('#101114'));
    wall.rotate(q).translate(end); tubes.merge(wall);
    const side = v3.norm(v3.cross(dir, [0, 0, 1])), up2 = v3.cross(side, dir);
    for (let f = 0; f < 12; f++) {
      const fa = (f / 12) * TAU, r0 = R_T * (f < 9 ? 0.5 : 0.18), p0 = v3.add(v3.add(end, v3.mul(side, Math.cos(fa) * r0)), v3.mul(up2, Math.sin(fa) * r0));
      let pth;
      if (k === 0) {
        // the fan: in the plane that faces the reader, blue uppermost, then the order of the colours
        const a = rad(44 - f * 6.2), L = 0.62 - 0.012 * Math.abs(f - 4);
        const p2 = v3.add(end, [L * Math.cos(a), L * Math.sin(a), 0.03 + 0.004 * f]);
        pth = bez(v3.sub(p0, v3.mul(dir, 0.02)), v3.add(end, v3.mul(dir, 0.26)), p2, 16);
        if (f === 0) fanPath = pth;
        if (f === 3) anchorFan.push(pth[10]);
      } else {
        const L = 0.2 + 0.12 * rnd(), sp = 0.035 + 0.05 * rnd();
        const p2 = v3.add(v3.add(v3.add(end, v3.mul(dir, L)), v3.mul(side, Math.cos(fa) * sp)), v3.add(v3.mul(up2, Math.sin(fa) * sp), [0, -0.035 * L / 0.3, 0]));
        pth = bez(v3.sub(p0, v3.mul(dir, 0.02)), v3.add(p0, v3.mul(dir, L * 0.55)), p2, 6);
      }
      tubePath(fibres, pth, R_F, 6, col(TIA[f]));
    }
  }
  solid('cab_core', P, core, M.vc); solid('cab_tubes', P, tubes, M.vcSatin); solid('cab_fibres', P, fibres, M.vcSatin);
  // light in one fibre (the blue one of the fan): pulses along it, out of the tube and off its far end
  const pulse = new Geo(); pulse.sphere([0, 0, 0], R_F * 2.6, 10, 6, col('#d6efff'));
  const pm = meshOf('cab_pulse', pulse, M.light, { unlit: true });
  const E = 3.2, NP = 4, K = 16;
  for (let j = 0; j < NP; j++) {
    const n = `cab_pulse_${j}`; g.node({ name: n, parent: P, t: fanPath[1 + j * 4], mesh: pm, extras: NOSHADOW });
    // one run along the fibre takes E; pulse j starts j/NP of the way on. It shrinks to nothing at the far end
    // and is at the tube's mouth a millisecond later, so the way back is never drawn
    const tk = [], sk = [], off = j / NP;
    const at = (u) => { const f = u * K, i0 = Math.min(K - 1, Math.floor(f)); return v3.lerp(fanPath[i0], fanPath[i0 + 1], f - i0); };
    const size = (u) => { const s = Math.min(1, u / 0.06, (1 - u) / 0.06); return [s, s, s].map((v) => Math.max(0.001, v)); };
    const wrapT = (1 - off) * E;
    for (let s = 0; s <= 24; s++) {
      const tt = (s / 24) * E, u = (s / 24 + off) % 1;
      if (off > 0 && tt > wrapT && tk.length && tk[tk.length - 1][0] < wrapT) { tk.push([wrapT - 0.001, ...at(1)], [wrapT, ...at(0)]); sk.push([wrapT - 0.001, ...size(1)], [wrapT, ...size(0)]); }
      if (Math.abs(tt - wrapT) < 1e-6 && off > 0) continue;
      tk.push([tt, ...at(s === 24 && off === 0 ? 1 : u)]); sk.push([tt, ...size(s === 24 && off === 0 ? 1 : u)]);
    }
    track('cable_light', n, 'translation', tk); track('cable_light', n, 'scale', sk);
  }
  empty('label_cab_jacket', P, [-0.43, -R_J * 0.62, R_J * 0.78]);
  empty('label_cab_tube', P, v3.add(tubeAt(1, 0.1), [0, -R_T * 0.4, R_T]));
  empty('label_cab_member', P, [XT + 0.036, -R_M * 0.6, R_M]);
  empty('label_cab_fibres', P, v3.add(anchorFan[0], [-0.05, 0.0, 0.01]));
}

// ================================================================ one fibre, 1000 times life size
// Corning SMF-28 Ultra's sizes: core 8.2 µm across, cladding 125 µm, coating 242 µm. Light travels in the core and
// a little round it (the mode field, 10.4 µm across at 1550 nm). Drawn: the coating cut back, the cladding as clear
// glass with its cut end, the core a thin brighter glass inside it, and pulses of light as soft glows that fill the
// mode field. The two streaks along the glass are a drawn highlight (no stage light makes them).
{
  const P = piece('fibre');
  const S = 1000, um = (v) => (v / 1e6) * S;
  const R_CO = um(242 / 2), R_CL = um(125 / 2), R_CORE = um(8.2 / 2), R_MODE = um(10.4 / 2);
  const X0 = -0.95, XC = -0.22, X1 = 0.62, seg = 48;
  const coat = new Geo(); coat.tubeX(X0, XC, R_CO, R_CO, seg, col('#2a63c6'), col('#2f6fdf'));
  const cface = new Geo(); cface.annulus(R_CL, R_CO, 0, seg, col('#86abe6')); cface.rotate(yaw(90)).translate([XC, 0, 0]); coat.merge(cface);
  solid('fib_coating', P, coat, M.vcSatin);
  const clad = new Geo(); clad.tubeX(XC - 0.01, X1, R_CL, R_CL, seg, col('#d5edf5'), col('#d5edf5'));
  g.node({ name: 'fib_cladding', parent: P, mesh: meshOf('fib_cladding', clad, g.material({ name: 'fibre_glass', pbrMetallicRoughness: { baseColorFactor: [0.62, 0.82, 0.96, 0.24], metallicFactor: 0, roughnessFactor: 0.04 }, alphaMode: 'BLEND', doubleSided: true })), extras: NOSHADOW });
  // the cut end: a ring where the glass ends, a faint face, the core's bright dot; and the drawn highlights
  const lightG = new Geo();
  const ring = new Geo(); ring.annulus(R_CL * 0.955, R_CL, 0, seg, col('#b9dcf2', 0.9)); ring.disc(R_CL * 0.955, -0.0003, seg, col('#bfe2f2', 0.13));
  ring.rotate(yaw(90)).translate([X1, 0, 0]); lightG.merge(ring);
  for (const [a0, a1, al] of [[52, 62, 0.34], [-38, -32, 0.16]]) {
    const i0 = lightG.count, n = 6;
    for (let s = 0; s <= n; s++) { const a = rad(a0 + ((a1 - a0) * s) / n), edge = s === 0 || s === n ? 0 : al, yy = Math.sin(a) * R_CL * 1.003, zz = Math.cos(a) * R_CL * 1.003; lightG.vert([XC + 0.02, yy, zz], [0, 0, 1], col('#ffffff', edge)); lightG.vert([X1 - 0.01, yy, zz], [0, 0, 1], col('#ffffff', edge)); }
    for (let s = 0; s < n; s++) { const a = i0 + s * 2; lightG.I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  }
  const core = new Geo(); core.tubeX(XC - 0.01, X1, R_CORE, R_CORE, 16, col('#9fd8ff', 0.6), col('#9fd8ff', 0.6));
  const coreEnd = new Geo(); coreEnd.disc(R_CORE * 1.15, 0, 16, col('#e6f6ff', 1)); coreEnd.rotate(yaw(90)).translate([X1 + 0.0006, 0, 0]); core.merge(coreEnd);
  unlitNode('fib_core', P, core, M.glow);
  unlitNode('fib_shine', P, lightG, M.glow);
  // pulses: glows drawn out along x. One run takes E; at the cut end a pulse shrinks to nothing and is back under
  // the coating (where nothing of it shows) a millisecond later
  const gl = new Geo(); gl.glow([0, 0, 0], R_MODE * 2.1, lin('#9fd8ff'), { shells: 5, seg: 16, rings: 8, core: 0.95, edge: 0.05, white: 0.8 });
  gl.transform((p) => [p[0] * 7, p[1], p[2]]);
  const gm = meshOf('fib_pulse', gl, M.glow, { unlit: true });
  const E = 3.6, n = 4, XS = XC - 0.3, len = X1 + 0.03 - XS;
  for (let j = 0; j < n; j++) {
    const name = `fib_pulse_${j}`, off = j / n, wrapT = (1 - off) * E;
    g.node({ name, parent: P, t: [XS + off * len, 0, 0], mesh: gm, extras: NOSHADOW });
    const xs = (u) => [XS + u * len, 0, 0], size = (u) => { const s = Math.max(0.001, Math.min(1, (1 - u) / 0.035)); return [s, s, s]; };
    const tk = [], sk = [];
    for (let s = 0; s <= 30; s++) {
      const tt = (s / 30) * E, u = (s / 30 + off) % 1;
      if (off > 0 && tt > wrapT && tk.length && tk[tk.length - 1][0] < wrapT) { tk.push([wrapT - 0.001, ...xs(1)], [wrapT, ...xs(0)]); sk.push([wrapT - 0.001, ...size(1)], [wrapT, ...size(0)]); }
      if (Math.abs(tt - wrapT) < 1e-6 && off > 0) continue;
      tk.push([tt, ...xs(s === 30 && off === 0 ? 1 : u)]); sk.push([tt, ...size(s === 30 && off === 0 ? 1 : u)]);
    }
    track('fibre_light', name, 'translation', tk); track('fibre_light', name, 'scale', sk);
  }
  // a scale: 100 µm
  const SC = g.node({ name: 'fib_scale_at', parent: P, t: [0.4, -0.31, 0.1], r: yaw(-30) });
  const bar = new Geo(), bc = col('#9fb0c4');
  rect(bar, -0.003, 0, 0.003, um(100), 0, bc);
  rect(bar, -0.014, 0, 0.014, 0.004, 0, bc); rect(bar, -0.014, um(100) - 0.004, 0.014, um(100), 0, bc);
  unlitNode('fib_scale', SC, bar, M.light);
  { const made = plate('fib_scale_t', ['100 µm'], { cell: 0.0046 }); place('fib_scale_t', SC, made, [0.03 + made.w / 2, um(50), 0]); }
  // the pulse's name stands under the glass: a thin line from it up to the core
  const PX = 0.215, PY = -R_CL - 0.035, PZ = R_CL * 0.2;
  const lead = new Geo(); tubePath(lead, [[PX, PY + 0.008, PZ], [PX, -R_CORE, 0]], 0.0016, 5, col('#8fb8d0'));
  unlitNode('fib_lead', P, lead, M.light);
  empty('label_fib_core', P, [X1 + 0.012, -R_CORE, 0]);
  empty('label_fib_cladding', P, [-0.2, -R_CL * 0.98, R_CL * 0.2]);
  empty('label_fib_coating', P, [-0.4, -R_CO * 0.97, R_CO * 0.25]);
  empty('label_fib_pulse', P, [PX, PY, PZ]);
}

// ================================================================ the server at CERN
// A rack (600 mm wide, 42 units high) of 2U servers, one of them answering: the request comes in, the answer goes
// out: a status line and headers, and the page. The rack and the servers are the model's; info.cern.ch's machine is
// not drawn from life. The plates face the reader (the rack is seen from its left).
{
  const P = piece('server');
  const U = UNIT, W = 0.6, H = 42 * U + 0.1, D = 1.0;
  const frame = new Geo();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) frame.chamferBox([sx * (W / 2 - 0.02), H / 2, sz * (D / 2 - 0.02) - D / 2], [0.04, H, 0.04], 0.004, col('#23262c'), col('#4d545e'));
  for (const yy of [0.02, H - 0.02]) frame.chamferBox([0, yy, -D / 2], [W, 0.04, D], 0.004, col('#23262c'), col('#4d545e'));
  solid('srv_frame', P, frame, M.vcSatin);
  const HERO = 9, yOf = (i) => 0.06 + U + i * 2 * U + (i > 8 ? 2 * U : 0);
  for (let i = 0; i < 18; i++) server(`srv_${i}`, P, [0, yOf(i), 0], null, null, SRV2DEEP);
  const heroY = yOf(HERO), hh = SRV2DEEP.h / 2;
  // the one that answers: a lit edge round its front
  const edge = new Geo();
  for (const [x0, y0, x1, y1] of [[-0.224, hh, 0.224, hh + 0.005], [-0.224, -hh - 0.005, 0.224, -hh], [-0.229, -hh - 0.005, -0.224, hh + 0.005], [0.224, -hh - 0.005, 0.229, hh + 0.005]]) rect(edge, x0, y0, x1, y1, 0.002, col(C.cyan));
  unlitNode('srv_hero_edge', P, edge, M.light, [0, heroY, 0]);
  const ld = new Geo(); ld.box([0.19, 0, 0.002], [0.012, 0.012, 0.003], col('#bfe6ff'));
  unlitNode('srv_hero_led', P, ld, M.light, [0, heroY, 0]);
  // the plates, in a frame that faces the reader (the camera looks from the rack's left): the request up on the
  // left, the answer's two parts on the right
  const V = g.node({ name: 'srv_view', parent: P, t: [0, heroY, 0.02], r: yaw(-16) });
  const CELL = 0.0058;
  const req = card('srv_req', [[['GET /hypertext/WWW/', C.amber]], [['TheProject.html', C.amber]]], { cell: CELL, bg: '#1a140a', border: C.amber });
  const hdr = card('srv_hdr', [[['HTTP/1.1 200 OK', C.cyan]], [['Content-Type: text/html', '#b5c7da']], [['Content-Length: 2217', '#b5c7da']]], { cell: CELL, bg: '#0b1520', border: C.cyan });
  const SW = 0.4, SH = SW * SHEET.h / SHEET.w;
  const inAt = [-0.24 + req.w / 2, 0.31, 0.06], inFrom = [-1.3, 0.5, 0.2], door = [0.1, 0, 0.0], outHdr = [0.31 + hdr.w / 2, -0.325, 0.06], outPage = [0.87, 0.22, 0.06];
  place('srv_req', V, req, inAt);
  place('srv_hdr', V, hdr, outHdr);
  g.node({ name: 'srv_page', parent: V, t: outPage, mesh: quadMesh('srv_page', SW, SH, sheetMat), extras: NOSHADOW });
  // thin lines: from the request to the server, from the server to what it sends
  const leadIn = new Geo(), leadOut = new Geo();
  tubePath(leadIn, [[inAt[0] - req.w / 2 + 0.05, inAt[1] - req.h / 2, inAt[2]], [inAt[0] - req.w / 2 + 0.05, 0.05, 0.0]], 0.003, 5, col(C.amber));
  tubePath(leadOut, [[0.24, -0.04, 0.0], [outHdr[0] - hdr.w / 2 + 0.06, outHdr[1] + hdr.h / 2, outHdr[2]]], 0.003, 5, col(C.cyan));
  tubePath(leadOut, [[0.24, 0.02, 0.0], [outPage[0] - SW / 2, outPage[1] - 0.12, outPage[2]]], 0.003, 5, col(C.cyan));
  const LD = g.node({ name: 'srv_leads', parent: V });
  unlitNode('srv_lead_in', LD, leadIn, M.light); unlitNode('srv_lead_out', LD, leadOut, M.light);
  const E = 8;
  onOff('serve', 'srv_lead_in', [[0.8, 7.0]], E); onOff('serve', 'srv_lead_out', [[1.65, 7.0]], E);
  track('serve', 'srv_req', 'translation', [[0, ...inFrom], ...glide(0, 0.8, inFrom, inAt, 8).slice(1), [7.0, ...inAt], ...glide(7.0, 7.5, inAt, inFrom, 4).slice(1), [E, ...inFrom]]);
  track('serve', 'srv_hero_led', 'scale', [[0, 1, 1, 1], [0.8, 1, 1, 1], [0.85, ...TINY], [0.93, 1, 1, 1], [1.0, ...TINY], [1.08, 1, 1, 1], [E, 1, 1, 1]], true);
  for (const [n, at] of [['srv_hdr', outHdr], ['srv_page', outPage]]) {
    track('serve', n, 'translation', [[0, ...door], [1.0, ...door], ...glide(1.0, 1.65, door, at, 8).slice(1), [7.0, ...at], ...glide(7.0, 7.5, at, door, 4).slice(1), [E, ...door]]);
    track('serve', n, 'scale', [[0, ...TINY], [0.99, ...TINY], [1.0, 0.15, 0.15, 0.15], ...glide(1.0, 1.65, [0.15, 0.15, 0.15], [1, 1, 1], 8).slice(1), [7.0, 1, 1, 1], [7.5, 0.15, 0.15, 0.15], [7.51, ...TINY], [E, ...TINY]]);
  }
  empty('label_srv_rack', P, [-W / 2, H * 0.85, 0]);
  empty('label_srv_hero', V, [-0.2, -hh - 0.03, 0.01]);
  empty('label_srv_req', V, [inAt[0] - req.w / 2 + 0.1, inAt[1] - req.h / 2 - 0.035, inAt[2]]);
  empty('label_srv_hdr', V, [outHdr[0] - hdr.w / 2 + 0.01, outHdr[1] - hdr.h / 2 - 0.03, outHdr[2]]);
  empty('label_srv_page', V, [outPage[0] - SW / 2 + 0.01, outPage[1] - SH / 2 - 0.03, outPage[2]]);
}

// ================================================================ a page of 1992 and a page of today
// Left, the laptop with the first page on its screen: one file of 2217 bytes, its name on a card above it. Right, a
// page of today on another: the HTML and the files it names (style sheets, scripts, images and others), 72 of them,
// standing in five decks by kind above it, the front card of each saying the kind; they come in kind after kind, and
// the page's parts appear as their files arrive. The number of files is the median of the HTTP Archive's Web Almanac
// (facts.md); the five kinds, how many there are of each and the page's look are the model's.
{
  const P = piece('files');
  const LX = -0.365, RX = 0.16;
  laptop('files_lap_old', P, [LX, 0, 0], yaw(7));
  screenQuad('files_old_page', 'files_lap_old_screen', screenMatB);
  laptop('files_lap_new', P, [RX, 0, 0], yaw(-7));
  // the page of today: a layout of blocks; grey shapes stand in for each part until its files are there
  const LW = 640, LH = 400;
  const layout = new Raster(LW, LH, rgba8('#ffffff'));
  layout.fill(0, 0, LW, 34, rgba8('#e6e9ee'));
  for (const [i, c] of [[0, '#e8665a'], [1, '#e8b84a'], [2, '#62c25a']]) layout.fill(8 + i * 12, 13, 8, 8, rgba8(c));
  layout.fill(48, 7, LW - 56, 20, rgba8('#ffffff'));
  const blocks = [
    ['css', '#26323f', 0, 34, 640, 50], ['img', '#d9a35c', 24, 104, 380, 150], ['img', '#7fa4c8', 420, 104, 196, 70], ['img', '#8fbf8a', 420, 184, 196, 70],
    ['other', '#59616d', 24, 274, 380, 12], ['other', '#59616d', 24, 296, 360, 12], ['other', '#59616d', 24, 318, 372, 12], ['other', '#59616d', 24, 340, 300, 12], ['js', '#b07fc8', 420, 274, 196, 100],
  ];
  for (const [, c, x, y, w, h] of blocks) layout.fill(x, y, w, h, rgba8(c));
  layout.text(36, 47, 'example.org', rgba8('#ffffff'), 3);
  const scrN = 'files_lap_new_screen';
  screenQuad('files_new_page', scrN, textured('files_new_page', layout));
  const spx = (x, y) => [(x / LW - 0.5) * LAP.sw, (0.5 - y / LH) * LAP.sh];
  // the files: five kinds, a deck of cards for each, one behind the other; the front card says the kind
  const KINDS = [
    ['html', 'html', C.white, 1], ['css', 'css', C.cyan, 7], ['js', 'js', C.amber, 22],
    ['img', 'img', C.green, 19], ['other', 'other', C.violet, 23],
  ];
  const total = KINDS.reduce((a, k) => a + k[3], 0);
  const rnd = mulberry32(5), E = 10, CELL = 0.0034, CY = 0.272;
  const cardOf = (name, label, c) => card(name, [[[label, c]]], { cell: CELL, bg: '#12151b', border: c, pad: 3 });
  const arrive = { html: [3.7, 4.4], css: [4.5, 5.4], js: [5.3, 6.6], img: [6.3, 7.6], other: [7.3, 8.6] };
  const NEW = g.node({ name: 'files_new', parent: P });
  let cx = RX - LAP.w / 2;
  KINDS.forEach(([kind, label, c, count]) => {
    const made = cardOf(`file_${kind}`, label, c), [a0, a1] = arrive[kind];
    // the cards behind the front one are plain: the kind's colour, a little darker each
    const backM = meshOf(`file_${kind}_back`, (() => { const q = new Geo(); rect(q, -made.w / 2, -made.h / 2, made.w / 2, made.h / 2, 0, col(shade(c, 0.5))); rect(q, -made.w / 2, made.h / 2 - 0.0035, made.w / 2, made.h / 2, 0.0002, col(c)); return q; })(), M.light, { unlit: true });
    for (let i = 0; i < count; i++) {
      const at = [cx + made.w / 2 + i * 0.0022, CY + i * 0.0042, 0.02 - i * 0.006];
      const from = [RX + 0.6 + rnd() * 0.3, 0.15 + rnd() * 0.45, 0.1 + rnd() * 0.2];
      const n = `files_${kind}_${i}`;
      g.node({ name: n, parent: NEW, t: at, mesh: i ? backM : made.mesh, extras: NOSHADOW });
      const t0 = a0 + (count > 1 ? (i / (count - 1)) * (a1 - a0 - 0.5) : 0), t1 = t0 + 0.5;
      track('fetch', n, 'translation', [[0, ...at], [3.2, ...at], [3.21, ...from], [t0, ...from], ...glide(t0, t1, from, at, 5).slice(1), [E, ...at]]);
      track('fetch', n, 'scale', [[0, 1, 1, 1], [3.0, 1, 1, 1], [3.2, ...TINY], [t0, ...TINY], [t0 + 0.01, 1, 1, 1], [E, 1, 1, 1]]);
    }
    cx += made.w + 0.008;
    // the grey shapes over this kind's parts of the page, gone when its files are there
    const cover = new Geo();
    const boxes = kind === 'html' ? [[0, 34, LW, LH - 34]] : blocks.filter((b) => b[0] === kind).map((b) => b.slice(2));
    for (const [x, y, w, h] of boxes) { const [x0, y0] = spx(x, y + h), [x1, y1] = spx(x + w, y); rect(cover, x0, y0, x1, y1, 0, col(kind === 'html' || kind === 'other' ? '#ffffff' : '#d4d8de')); }
    unlitNode(`files_wait_${kind}`, scrN, cover, M.light, [0, 0, kind === 'html' ? 0.0005 : 0.0003], null, TINY);
    onOff('fetch', `files_wait_${kind}`, [[3.2, a1]], E);
  });
  // the one file of the first page, by its name; and how many files each page is
  const one = cardOf('file_first', 'TheProject.html', C.white);
  place('files_old_file', P, one, [LX - LAP.w / 2 + one.w / 2, CY, 0.02]);
  const oldT = plate('files_old_t', [[['1 file', C.white]], [['2217 bytes', '#b5bec9']]], { cell: 0.004 });
  place('files_old_t', P, oldT, [LX - LAP.w / 2 + oldT.w / 2, CY + one.h / 2 + 0.02 + oldT.h / 2, 0.02]);
  const newT = plate('files_new_t', [[[`${total} files`, C.white]]], { cell: 0.004 });
  place('files_new_t', P, newT, [RX - LAP.w / 2 + newT.w / 2, CY + 0.13 + newT.h / 2, 0.02]);
  empty('label_files_old', P, [LX - LAP.w / 2 + 0.005, -0.012, 0.235]);
  empty('label_files_new', P, [RX - LAP.w / 2 - 0.02, -0.012, 0.235]);
  empty('label_files_cards', P, [RX - LAP.w / 2 + 0.005, CY + 0.13 + newT.h + 0.085, 0.02]);
}

// ================================================================ encryption
// The same request twice, as it crosses the network: with http, its words readable; with https, the bytes after the
// headers enciphered (drawn as random hex digits). The IP addresses (and the ports) are readable in both: the
// routers need them. The long lines are broken to fit the packets side by side.
{
  const P = piece('tls');
  const W = 0.66, CELL = 0.0044;
  const mk = (name, x, plain) => {
    const n = g.node({ name, parent: P, t: [x, 0, 0] });
    slab(`${name}_ip`, n, [0, 0.185, 0], { w: W, h: 0.13, hex: C.amber, lines: ['from 192.0.2.10', 'to 188.184.67.127'], cell: CELL });
    slab(`${name}_tcp`, n, [0, 0.067, 0], { w: W, h: 0.082, hex: C.orange, lines: [plain ? 'port 51234 → port 80' : 'port 51234 → port 443'], cell: CELL });
    let lines;
    if (plain) lines = ['GET /hypertext/WWW/', 'TheProject.html HTTP/1.1', 'Host: info.cern.ch'];
    else { const r = mulberry32(77), hex = '0123456789abcdef'; lines = [0, 1, 2].map(() => [[Array.from({ length: 24 }, () => hex[Math.floor(r() * 16)]).join(''), '#9fe0b0']]); }
    slab(`${name}_body`, n, [0, -0.076, 0], { w: W, h: 0.18, hex: plain ? C.payload : '#262b35', ink: '#14171c', lines, cell: CELL });
    return n;
  };
  mk('tls_plain', -0.37, true);
  mk('tls_secret', 0.37, false);
  place('tls_plain_t', P, plate('tls_plain_t', [[['http://', C.white]]], { cell: 0.007, k: 8 }), [-0.37 - W / 2 + 0.165, 0.462, 0]);
  place('tls_secret_t', P, plate('tls_secret_t', [[['https://', C.green]]], { cell: 0.007, k: 8 }), [0.37 - W / 2 + 0.185, 0.462, 0]);
  empty('label_tls_addr', P, [-0.44, 0.352, 0.002]);
  empty('label_tls_plain', P, [-0.37 - W / 2 - 0.078, -0.195, 0.002]);
  // the label of the enciphered bytes hangs a row lower, on a thin leader: on a phone the two chips do not fit side by side
  const BX = 0.17, BY = -0.345;
  { const lead = new Geo(); tubePath(lead, [[BX, BY + 0.008, 0.002], [BX, -0.168, 0.002]], 0.002, 5, col('#8fb8a0')); unlitNode('tls_lead', P, lead, M.light); }
  empty('label_tls_body', P, [BX, BY, 0.002]);
}

let webPageMat = null;   // a web page's picture, shared by the last two pieces
// ================================================================ the internet and the Web
// Below, the internet: five computers and four routers joined by cables, packets on them, each a small block that
// says what it carries (mail, a call, a file, a page). Above, the Web: a page over each computer that holds it, the
// pages joined by links. The layout and the four kinds are the model's.
{
  const P = piece('layers');
  const rnd = mulberry32(31), FACE = yaw(-14);
  const HOSTS = [[-1.0, 0, 0.3], [-0.7, 0, -0.42], [0.1, 0, -0.44], [1.12, 0, -0.3], [0.32, 0, 0.47]];
  const ROUTERS = [[-0.44, 0, -0.04], [0.08, 0, -0.14], [0.62, 0, -0.08], [-0.16, 0, 0.3]];
  const net = g.node({ name: 'lay_net', parent: P });
  HOSTS.forEach((p, i) => server(`lay_h${i}`, net, [p[0], 0.043, p[2] + 0.19], FACE, 0.8));
  ROUTERS.forEach((p, i) => router(`lay_r${i}`, net, p, FACE));
  const H = (i) => v3.add(HOSTS[i], [0, 0.012, 0]), R = (i) => v3.add(ROUTERS[i], [0, 0.012, 0]);
  const edges = [[H(0), R(0)], [H(1), R(0)], [R(0), R(1)], [H(2), R(1)], [R(1), R(2)], [H(3), R(2)], [H(4), R(2)], [R(0), R(3)], [R(3), R(2)], [H(4), R(3)]];
  const cables = new Geo(); for (const [a, b] of edges) tubePath(cables, [a, b], 0.006, 6, col(C.fibre));
  unlitNode('lay_cables', net, cables, M.light);
  // packets of four kinds on the cables, each a small block that says what it carries, turned to the reader
  const kinds = [['mail', C.mail], ['call', C.green], ['file', C.violet], ['page', C.amber]];
  const pkm = kinds.map(([k, c]) => {
    const made = card(`lay_pk_${k}`, [[[k, '#14171c']]], { cell: 0.0078, bg: c, pad: 2, unlit: true });
    const back = new Geo(); back.chamferBox([0, 0, -0.022], [made.w + 0.008, made.h + 0.008, 0.04], 0.005, col(shade(c, 0.6)), col(shade(c, 0.85)));
    return { face: made.mesh, back: meshOf(`lay_pk_${k}_b`, back, M.light, { unlit: true }) };
  });
  const E = 8, runs = [[0, 0, 0.0], [2, 1, 0.55], [5, 2, 0.2], [9, 3, 0.7], [3, 0, 0.4], [8, 2, 0.9], [6, 3, 0.1]];
  runs.forEach(([e, kind, ph], j) => {
    const [a, b] = edges[e], n = `lay_pk${j}`, up = [0, 0.1, 0.02];
    const A = v3.add(j % 2 ? b : a, up), B = v3.add(j % 2 ? a : b, up);
    const at = (u) => v3.lerp(A, B, 0.1 + 0.8 * u), wrapT = (1 - ph) * E;
    const node = g.node({ name: n, parent: net, t: at(ph), r: FACE });
    g.node({ name: `${n}_b`, parent: node, mesh: pkm[kind].back, extras: NOSHADOW });
    g.node({ name: `${n}_f`, parent: node, t: [0, 0, 0.0008], mesh: pkm[kind].face, extras: NOSHADOW });
    const tk = [], sk = [[0, 1, 1, 1]];
    for (let s2 = 0; s2 <= 12; s2++) {
      const tt = (s2 / 12) * E, u = (s2 / 12 + ph) % 1;
      if (ph > 0 && tt > wrapT && tk.length && tk[tk.length - 1][0] < wrapT) { tk.push([wrapT - 0.001, ...at(1)], [wrapT, ...at(0)]); sk.push([wrapT - 0.15, 1, 1, 1], [wrapT - 0.001, ...TINY], [wrapT, ...TINY], [wrapT + 0.15, 1, 1, 1]); }
      if (ph > 0 && Math.abs(tt - wrapT) < 1e-6) continue;
      tk.push([tt, ...at(s2 === 12 && ph === 0 ? 1 : u)]);
    }
    if (ph === 0) { sk.length = 0; sk.push([0, ...TINY], [0.15, 1, 1, 1], [E - 0.15, 1, 1, 1], [E, ...TINY]); } else sk.push([E, 1, 1, 1]);
    track('traffic', n, 'translation', tk);
    track('traffic', n, 'scale', sk);
  });
  // the Web: a page over each computer, links from page to page
  const WEB = g.node({ name: 'lay_web', parent: P });
  const PW = 0.27, PHH = 0.35, PY = 0.87;
  const pageRas = (() => {
    const r = new Raster(216, 280, rgba8(C.paper)); const q = mulberry32(3);
    r.fill(18, 18, 96, 14, rgba8('#3a404a'));
    for (let y = 52; y < 262; y += 20) { let x = 18; const end = y > 240 ? 120 : 198; while (x < end) { const w = 16 + q() * 46; r.fill(x, y, Math.min(w, end - x), 8, rgba8(q() < 0.16 ? C.link : '#59616d')); x += w + 9; } }
    r.frame(0, 0, 216, 280, 3, rgba8('#8e98a6'));
    return r;
  })();
  webPageMat = textured('lay_page', pageRas);
  const pageM = quadMesh('lay_page', PW, PHH, webPageMat);
  const pageAt = HOSTS.map((p, i) => [p[0], PY + [0.05, 0, 0.02, 0, 0.06][i], p[2]]);
  pageAt.forEach((p, i) => g.node({ name: `lay_p${i}`, parent: WEB, t: p, r: quat.mul(FACE, yaw([6, -5, 3, -8, 4][i])), mesh: pageM, extras: NOSHADOW }));
  const threads = new Geo(), drops = new Geo();
  // [from, to, how far the link rises on its way]
  const pairs = [[0, 1, 0.08], [1, 2, 0.1], [2, 3, 0.26], [4, 3, 0.06], [2, 4, 0.05]];
  const mids = [];
  for (const [a, b, rise] of pairs) {
    const A = v3.add(pageAt[a], [0.04, 0.03 - 0.06 * rnd(), 0.004]), B = v3.add(pageAt[b], [-PW / 2 + 0.02, rise < 0 ? -PHH / 2 + 0.03 : PHH / 2 - 0.03, 0.004]);
    const m = v3.add(v3.lerp(A, B, 0.5), [0, rise * 2, 0.05]), pth = bez(A, m, B, 20);
    tubePath(threads, pth, 0.0036, 6, col(C.linkPale));
    threads.sphere(B, 0.011, 8, 5, col(C.linkPale)); threads.sphere(A, 0.008, 8, 5, col(C.link));
    mids.push(pth[10]);
  }
  HOSTS.forEach((p, i) => dashes(drops, [p[0], 0.1, p[2] + 0.02], [p[0], pageAt[i][1] - PHH / 2 - 0.01, p[2]], 0.0028, col('#6b7480'), 0.03, 0.035));
  unlitNode('lay_threads', WEB, threads, M.light);
  unlitNode('lay_drops', WEB, drops, M.light);
  empty('label_lay_net', P, [-1.37, 0.03, 0.5]);
  empty('label_lay_traffic', P, [-1.3, 0.56, 0.0]);
  empty('label_lay_web', P, [-1.3, 1.265, 0]);
  empty('label_lay_link', P, v3.add(mids[2], [0, 0.012, 0]));
}

// ================================================================ CERN, 1989-1990
// The NeXT computer's case is the draft's part (a black cube, 1 foot = 305 mm on a side; scene.yaml); here, its
// ribs on the sides and the label on it, and to its left the proposal of March 1989 on its title page, with the
// words written on it by Mike Sendall, Berners-Lee's group leader. The label's and the pages' words are broken into
// short lines so they can be read; the originals are handwritten (the label, the note) and typed.
{
  const P = piece('next');
  const E = 0.305, h = E / 2;
  const ribs = new Geo();
  for (let k = 1; k < 12; k++) {
    const yy = -h + k * (E / 12);
    for (const sx of [-1, 1]) ribs.box([sx * (h + 0.0006), yy, 0], [0.0012, 0.0018, E - 0.01], col('#4a4f58'));
    ribs.box([0, yy, -h - 0.0006], [E - 0.01, 0.0018, 0.0012], col('#4a4f58'));
  }
  // the cube's edges, a little lighter than its faces, so its shape shows on the black backdrop
  { const c = col('#3d424b'), w = 0.0022, o = h + 0.0004;
    for (const a of [-1, 1]) for (const b of [-1, 1]) { ribs.box([0, a * o, b * o], [E, w, w], c); ribs.box([a * o, 0, b * o], [w, E, w], c); ribs.box([a * o, b * o, 0], [w, w, E], c); } }
  const NX = g.node({ name: 'next_ribs_at', parent: P, t: [0, h, 0] });
  solid('next_ribs', NX, ribs, M.vcSatin);
  // the status light
  const led = new Geo(); led.box([h - 0.03, -h + 0.03, h + 0.0012], [0.008, 0.004, 0.002], col(C.led));
  unlitNode('next_led', NX, led, M.light);
  // the label: white, red ink, on the front
  const st = card('next_sticker', [[['This machine', '#c8231d']], [['is a server.', '#c8231d']], [['DO NOT POWER', '#c8231d']], [['IT DOWN!!', '#c8231d']]], { cell: 0.00225, bg: '#f2f0ea', pad: 4, unlit: false });
  place('next_sticker', NX, st, [-0.035, 0.035, h + 0.001], quat.axis([0, 0, 1], rad(-2)));
  // the proposal: an A4 title page, standing, turned a little to the reader
  const doc = new Raster(840, 1188, rgba8('#efece4'));
  const ink = rgba8('#22252b'), pen = rgba8('#2f4fb0');
  doc.text(250, 56, 'Vague but', pen, 8); doc.text(250, 144, 'exciting ...', pen, 8);
  ['Information', 'Management:', 'A Proposal'].forEach((l, i) => doc.text(70, 300 + i * 112, l, ink, 10, true));
  ['Tim Berners-Lee,', 'CERN', 'March 1989'].forEach((l, i) => doc.text(70, 650 + i * 78, l, ink, 7));
  // a sketch of a diagram of bubbles and arrows, as the proposal has (not a copy of it: no words)
  const B = [[230, 950], [560, 925], [420, 1040], [660, 1095], [220, 1110]];
  for (const [i, j] of [[0, 1], [0, 2], [2, 3], [2, 4], [1, 3]]) doc.line(B[i][0], B[i][1], B[j][0], B[j][1], 4, rgba8('#6a707a'));
  for (const [x, y] of B) { doc.fill(x - 46, y - 26, 92, 52, rgba8('#efece4')); doc.ring(x, y, 40, 4, rgba8('#6a707a')); for (let k = 0; k < 2; k++) doc.fill(x - 22, y - 9 + k * 14, 44 - k * 14, 5, rgba8('#8a909a')); }
  doc.frame(0, 0, 840, 1188, 4, rgba8('#b9b4a6'));
  const docM = textured('proposal_page', doc, { unlit: false });
  const DX = -0.42, DY = 0.156, DZ = 0.05;
  g.node({ name: 'next_doc', parent: P, t: [DX, DY, DZ], r: quat.mul(yaw(-14), pitch(-8)), mesh: g.mesh('next_doc', [{ geo: quadGeo(0.21, 0.297).out({}), material: docM }]), extras: NOSHADOW });
  empty('label_next_case', P, [-h, E + 0.002, h - 0.16]);
  empty('label_next_sticker', P, [-0.035 - st.w / 2, h + 0.035 - st.h / 2 - 0.008, h + 0.002]);
  empty('label_next_doc', P, [DX - 0.1, DY - 0.156, DZ + 0.03]);
  empty('label_next_note', P, [DX - 0.1, DY + 0.19, DZ - 0.03]);
}

// ================================================================ 30 April 1993, and the Web since
// CERN's statement putting the WWW software in the public domain, on its page; beside and behind it, pages joined
// by links, more and smaller into the distance.
{
  const P = piece('freed');
  const doc = new Raster(840, 1188, rgba8('#efece4'));
  const ink = rgba8('#22252b');
  // the words CERN quotes from it, in short lines; the layout is the model's, not a copy of the page
  doc.text(60, 56, 'CERN', ink, 10, true);
  doc.text(60, 164, '30 April 1993', ink, 6);
  doc.text(60, 250, 'To whom it may concern', ink, 5);
  const said = ['CERN relinquishes', 'all intellectual', 'property rights to', 'this code, both', 'source and binary', 'form, and permission', 'is granted for', 'anyone to use,', 'duplicate, modify', 'and redistribute it.'];
  said.forEach((l, i) => doc.text(60, 336 + i * 66, l, ink, 6));
  doc.fill(60, 1066, 320, 4, ink); doc.fill(460, 1066, 320, 4, ink);
  doc.text(60, 1088, 'W. Hoogland', ink, 5); doc.text(460, 1088, 'H. Weber', ink, 5);
  doc.frame(0, 0, 840, 1188, 4, rgba8('#b9b4a6'));
  const docM = textured('statement_page', doc, { unlit: false });
  const DX = -0.115, DY = 0.2, DZ = 0.25;
  g.node({ name: 'freed_doc', parent: P, t: [DX, DY, DZ], r: yaw(5), mesh: g.mesh('freed_doc', [{ geo: quadGeo(0.21, 0.297).out({}), material: docM }]), extras: NOSHADOW });
  // pages and links: the core's picture, pages beside the statement and away behind it
  const rnd = mulberry32(44);
  const pts = [];
  let guard = 0;
  while (pts.length < 44 && guard++ < 4000) {
    const z = 0.15 - rnd() ** 1.3 * 2.6, spread = 0.3 + (0.25 - z) * 0.42;
    const p = [0.06 + rnd() * spread * 1.5 - (z < -0.5 ? rnd() * spread * 1.2 : 0), 0.2 + (rnd() - 0.5) * spread * 1.15, z];
    if (p[0] < 0.03 && z > -0.35) continue;
    if (pts.every((o) => v3.len(v3.sub(o, p)) > 0.11 + (0.25 - z) * 0.07)) pts.push(p);
  }
  const pageM = quadMesh('freed_page', 0.07, 0.091, webPageMat);
  const W = g.node({ name: 'freed_web', parent: P });
  pts.forEach((p, i) => g.node({ name: `freed_p${i}`, parent: W, t: p, r: yaw(-22 + 44 * rnd()), mesh: pageM, extras: NOSHADOW }));
  const th = new Geo();
  const used = new Set();
  pts.forEach((p, i) => {
    const near = pts.map((o, j) => [v3.len(v3.sub(o, p)) + rnd() * 0.25, j]).filter(([, j]) => j !== i).sort((a, b) => a[0] - b[0]).slice(0, 2);
    for (const [, j] of near) {
      const key = i < j ? `${i}-${j}` : `${j}-${i}`; if (used.has(key)) continue; used.add(key);
      const d = v3.len(v3.sub(pts[j], p)), m = v3.add(v3.lerp(p, pts[j], 0.5), [0, d * (0.12 + 0.2 * rnd()), 0]);
      tubePath(th, bez(p, m, pts[j], 12), 0.0011, 5, col('#6f93c9'));
    }
  });
  unlitNode('freed_threads', W, th, M.light);
  empty('label_freed_doc', P, [DX + 0.097, DY + 0.125, DZ]);
  empty('label_freed_web', P, [0, 0.085, 0.2]);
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
