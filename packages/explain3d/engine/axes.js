// The box of a scene: its twelve edges, and for each axis the edge it is read
// on, with ticks and a name on the side away from the box.
import { boxCorners, toScreen, clamp } from './camera.js';
import { LOOK } from './palette.js';

export const fmt = (v, d = 0) => {
  const s = Number(v).toFixed(d);
  return (/^-0\.?0*$/.test(s) ? s.slice(1) : s).replace('-', '−');
};

/** A data value of an axis { lo, hi, len } in box units. */
export const axisMap = (a) => (v) => ((v - a.lo) / (a.hi - a.lo) - 0.5) * a.len;

// About the width of a text in the figures' serif face (STIX General), in em:
// rather more than less.
const EM = [[/[0-9]/, 0.5], [/[ .,:;'!|]/, 0.28], [/[()[\]ijlrtf/]/, 0.34], [/°/, 0.4], [/[MW]/, 0.95], [/[mw]/, 0.78],
  [/[−+=±×÷<>≈~]/, 0.7], [/[⁰¹²³⁴-⁹₀-₉]/, 0.32], [/[A-ZΑ-Ω]/, 0.7]];
export function textWidth(text, size) {
  let em = 0;
  for (const ch of String(text)) { const hit = EM.find(([re]) => re.test(ch)); em += hit ? hit[1] : 0.5; }
  return em * size;
}

// The room a label takes: its width, and of its line the part the ink fills
// (digits, 0.72 em; a name with its descenders and brackets, 0.9 em).
const TICK_H = 0.72, NAME_H = 0.9;
const GAP = 8;                    // px kept clear between a name and the tick labels of its axis
const GAP_OTHER = 4;              // … and between a name and the labels of the other axes
const rectOf = (x, y, anchor, w, h) => {
  const l = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
  return [[l, y - h / 2], [l + w, y - h / 2], [l + w, y + h / 2], [l, y + h / 2]];
};
/** The four corners of a name: w × h, centred on (x, y), turned by `rotate` degrees. */
const nameQuad = (n, w, h) => {
  const a = ((n.rotate || 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([u, v]) => [n.x + u * c - v * s, n.y + u * s + v * c]);
};
/** The distance between two convex quadrilaterals; 0 when they overlap. */
function quadGap(P, Q) {
  let apart = false;
  for (const A of [P, Q]) {
    for (let i = 0; i < 4 && !apart; i++) {
      const nx = A[(i + 1) % 4][1] - A[i][1], ny = A[i][0] - A[(i + 1) % 4][0];
      const span = (S) => { let lo = Infinity, hi = -Infinity; for (const [x, y] of S) { const d = x * nx + y * ny; if (d < lo) lo = d; if (d > hi) hi = d; } return [lo, hi]; };
      const [a0, a1] = span(P), [b0, b1] = span(Q);
      if (a1 < b0 || b1 < a0) apart = true;
    }
  }
  if (!apart) return 0;
  const toSeg = (p, a, b) => {
    const vx = b[0] - a[0], vy = b[1] - a[1];
    const t = clamp(((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / (vx * vx + vy * vy || 1), 0, 1);
    return Math.hypot(p[0] - a[0] - t * vx, p[1] - a[1] - t * vy);
  };
  let best = Infinity;
  for (const [A, B] of [[P, Q], [Q, P]]) for (const p of A) for (let i = 0; i < 4; i++) best = Math.min(best, toSeg(p, B[i], B[(i + 1) % 4]));
  return best;
}

/**
 * axes: three of { lo, hi, len, ticks, label, decimals }. Returns the edges in
 * pixels, and for every axis its ticks and name; the height axis is left
 * out when the scene is seen from above (a tilt over 75°), and any axis seen end-on.
 *
 * A name keeps clear of the tick labels at every view. The name of a floor
 * axis is set along its edge, beyond the tick labels, as the label of an
 * axis is set in a paper (name.rotate, in degrees, about (name.x, name.y));
 * it needs the tick labels' width and its own height beside the edge, not its
 * own width. The name of the height axis stands above the edge's upper end,
 * over the highest tick label (the scene keeps that room above the box:
 * NAME_T in scene.js). The height axis is read on the leftmost upright edge;
 * when a floor axis seen nearly end-on has its labels there, on the rightmost
 * one. A floor axis with no room beside its labels has its
 * name upright beyond one end of the edge. A name that still lies on a label
 * of another axis moves further out.
 */
/** The geometry boxFrame keeps names clear with, for the tests. */
export const geometry = { quadGap, nameQuad, rectOf, textWidth, TICK_H, NAME_H, GAP };

export function boxFrame(axes, cam, vp, size) {
  const lens = axes.map((a) => a.len);
  const corners = boxCorners(lens);
  const pc = corners.map((c) => toScreen(cam, vp, c[0], c[1], c[2]));
  const edges = [];
  for (let i = 0; i < 8; i++) {
    for (let j = i + 1; j < 8; j++) {
      let diff = 0;
      for (let k = 0; k < 3; k++) if (corners[i][k] !== corners[j][k]) diff++;
      if (diff === 1) edges.push({ x1: pc[i].x, y1: pc[i].y, x2: pc[j].x, y2: pc[j].y });
    }
  }
  const centre = toScreen(cam, vp, 0, 0, 0);
  const h = lens.map((l) => l / 2);
  const fromAbove = cam.v[2] > 0.966;                        // tilted more than 75°
  const nameH = NAME_H * LOOK.name;
  const settle = (L) => {                                    // inside the picture, 4 px from its sides
    const a = ((L.name.rotate || 0) * Math.PI) / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
    const hx = (c * L.w + s * nameH) / 2, hy = (s * L.w + c * nameH) / 2;
    L.name.x = clamp(L.name.x, 4 + hx, Math.max(4 + hx, size.width - 4 - hx));
    L.name.y = clamp(L.name.y, 4 + hy, Math.max(4 + hy, size.height - 4 - hy));
  };
  const pick = (k, right = false) => {
    let best = null;
    const others = [0, 1, 2].filter((q) => q !== k);
    for (const s1 of [-1, 1]) {
      for (const s2 of [-1, 1]) {
        const at = (t) => { const p = [0, 0, 0]; p[k] = t; p[others[0]] = s1 * h[others[0]]; p[others[1]] = s2 * h[others[1]]; return p; };
        const a = toScreen(cam, vp, ...at(-h[k]));
        const b = toScreen(cam, vp, ...at(h[k]));
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: (a.d + b.d) / 2 };
        // the two floor axes: a bottom edge in front; the height: the leftmost upright edge (or the rightmost)
        // (seen from above, a top edge: the floor's edges lie inside the picture of the top)
        const score = k < 2 ? ((at(0)[2] < 0) !== fromAbove ? 1000 : 0) + mid.d * 10 + (mid.y - centre.y) * 0.001 : right ? mid.x : -mid.x;
        if (!best || score > best.score) best = { score, at, a, b, mid };
      }
    }
    if (k === 2 && fromAbove) return null;
    const edgeLen = Math.hypot(best.b.x - best.a.x, best.b.y - best.a.y);
    if (edgeLen < 60) return null;                           // an axis seen end-on
    // outward: the edge's normal on the screen, on the side away from the centre
    let ox = -(best.b.y - best.a.y), oy = best.b.x - best.a.x;
    const n = Math.hypot(ox, oy) || 1;
    ox /= n; oy /= n;
    if ((best.mid.x - centre.x) * ox + (best.mid.y - centre.y) * oy < 0) { ox = -ox; oy = -oy; }
    if (k === 2) { ox = right ? 1 : -1; oy = 0; }
    const anchor = ox < -0.45 ? 'end' : ox > 0.45 ? 'start' : 'middle';
    const ax = axes[k];
    const map = axisMap(ax);
    const ticks = (ax.ticks || []).map((t) => {
      const p = toScreen(cam, vp, ...best.at(map(t)));
      return { text: fmt(t, ax.decimals ?? 0), x: p.x, y: p.y, x2: p.x + ox * LOOK.tickLen, y2: p.y + oy * LOOK.tickLen, lx: p.x + ox * LOOK.tickOff, ly: p.y + oy * LOOK.tickOff };
    });
    // … or nearly: its tick labels would lie on one another
    for (let t = 1; t < ticks.length; t++) if (Math.hypot(ticks[t].x - ticks[t - 1].x, ticks[t].y - ticks[t - 1].y) < 17) return null;
    const rects = ticks.map((t) => rectOf(t.lx, t.ly, anchor, textWidth(t.text, LOOK.tick), TICK_H * LOOK.tick));
    // how far the tick labels reach from the edge, and how high
    let reach = LOOK.tickLen, top = Infinity;
    ticks.forEach((t, i) => { for (const [x, y] of rects[i]) { reach = Math.max(reach, (x - t.x) * ox + (y - t.y) * oy); top = Math.min(top, y); } });
    const label = ax.label || '';
    const w = textWidth(label, LOOK.name);
    let name, out;
    if (k === 2) {
      name = { x: best.b.x, y: Math.min(best.b.y - 18, top - GAP - nameH / 2), anchor: 'middle' };
      out = [0, -1];
    } else {
      let deg = (Math.atan2(best.b.y - best.a.y, best.b.x - best.a.x) * 180) / Math.PI;
      if (deg >= 90) deg -= 180; else if (deg < -90) deg += 180;   // read from the left, or from below
      if (Math.abs(deg) < 2) deg = 0;
      const far = Math.max(LOOK.nameOff, reach + GAP + nameH / 2);
      name = { x: best.mid.x + ox * far, y: best.mid.y + oy * far, anchor: 'middle' };
      if (deg) name.rotate = Math.round(deg * 10) / 10;
      out = [ox, oy];
    }
    name.text = label;
    const L = { k, ticks, anchor, name, rects, w, out, ends: [best.a, best.b], col: (LOOK.tickOff + reach) / 2 };
    settle(L);
    return L;
  };
  const quadOf = (L) => nameQuad(L.name, L.w, nameH);
  const lay = [pick(0), pick(1), pick(2)];
  // the height axis and a floor axis with their labels on one another: the height axis on the other side
  const clash = (z) => [lay[0], lay[1]].some((f) => f && [...z.rects, quadOf(z)].some((p) => [...f.rects, quadOf(f)].some((q) => quadGap(p, q) < 2)));
  if (lay[2] && clash(lay[2])) {
    const alt = pick(2, true);
    if (alt && !clash(alt)) lay[2] = alt;
  }
  // A floor axis whose edge lies at the picture's side has no room beside its
  // labels (the picture's side pushes the name back onto them): its name stands
  // upright beyond one end of the edge, in line with the labels; of an upright
  // edge the upper end first, of a level one the right end.
  const room = (L) => {
    const q = quadOf(L);
    const own = Math.min(Infinity, ...L.rects.map((r) => quadGap(r, q))) - GAP;
    const rest = Math.min(Infinity, ...lay.filter((M) => M && M.k !== L.k).flatMap((M) => [...M.rects, quadOf(M)]).map((p) => quadGap(p, q))) - GAP_OTHER;
    return Math.min(own, rest);
  };
  for (const k of [0, 1]) {
    const L = lay[k];
    if (!L || !L.rects.length || Math.min(...L.rects.map((r) => quadGap(r, quadOf(L)))) >= GAP - 0.5) continue;
    const [a, b] = L.ends;
    const upright = Math.abs(b.y - a.y) > Math.abs(b.x - a.x);
    const first = (upright ? a.y < b.y : a.x > b.x) ? [[a, b], [b, a]] : [[b, a], [a, b]];
    let best = { L, room: room(L) };
    search: for (const [e, f] of first) {
      const len = Math.hypot(e.x - f.x, e.y - f.y) || 1, ux = (e.x - f.x) / len, uy = (e.y - f.y) / len;
      for (let d = nameH / 2 + 4; d <= 120; d += 3) {
        const alt = { ...L, out: [ux, uy], name: { x: e.x + L.out[0] * L.col + ux * d, y: e.y + L.out[1] * L.col + uy * d, anchor: 'middle', text: L.name.text } };
        settle(alt);
        const r = room(alt);
        if (r > best.room + 0.01) best = { L: alt, room: r };
        if (r >= -0.5) break search;
      }
    }
    lay[k] = best.L;
  }
  // a name on a label of another axis moves further out, while there is room
  for (const L of lay) {
    if (!L) continue;
    const crowded = () => {
      const q = quadOf(L);
      return lay.some((M) => M && M !== L && ([...M.rects, quadOf(M)].some((p) => quadGap(p, q) < GAP_OTHER)));
    };
    for (let n = 0; n < 16 && crowded(); n++) {
      const { x, y } = L.name;
      L.name.x += L.out[0] * 5; L.name.y += L.out[1] * 5;
      settle(L);
      if (L.name.x === x && L.name.y === y) break;
    }
  }
  return { edges, axes: lay.filter(Boolean).map(({ k, ticks, anchor, name }) => ({ k, ticks, anchor, name })) };
}
