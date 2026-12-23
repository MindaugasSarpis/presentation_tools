// Numerals and the unit GeV² as single-stroke outlines, for the plots' axes: each glyph a few open or closed paths in
// a box one cap height tall, drawn by world.mjs as lines of one width with round joins and ends. Only what the axes
// write: 0–9, the full stop, G, e, V and a raised 2.
const arc = (cx, cy, rx, ry, a0, a1, n) => Array.from({ length: n + 1 }, (_, k) => { const a = (a0 + (a1 - a0) * k / n) * Math.PI / 180; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });
const loop = (cx, cy, rx, ry, n) => ({ pts: arc(cx, cy, rx, ry, 90, 450, n).slice(0, -1), closed: true });
const six = [...arc(0.62, 0.34, 0.58, 0.66, 97, 180, 8), ...arc(0.31, 0.31, 0.27, 0.31, 180, -180, 20).slice(1)];
const two = [...arc(0.30, 0.72, 0.255, 0.28, 165, -48, 12), [0.045, 0], [0.58, 0]];
const G = {
  0: { w: 0.62, paths: [loop(0.31, 0.5, 0.27, 0.5, 24)] },
  1: { w: 0.62, paths: [{ pts: [[0.13, 0.76], [0.37, 1], [0.37, 0]] }] },
  2: { w: 0.62, paths: [{ pts: two }] },
  3: { w: 0.62, paths: [{ pts: [...arc(0.29, 0.75, 0.235, 0.25, 150, -100, 10), ...arc(0.29, 0.25, 0.26, 0.25, 100, -150, 11).slice(1)] }] },
  4: { w: 0.62, paths: [{ pts: [[0.47, 0], [0.47, 1], [0.03, 0.3], [0.60, 0.3]] }] },
  5: { w: 0.62, paths: [{ pts: [[0.54, 1], [0.15, 1], [0.123, 0.594], ...arc(0.28, 0.325, 0.28, 0.325, 124, -150, 13).slice(1)] }] },
  6: { w: 0.62, paths: [{ pts: six }] },
  7: { w: 0.62, paths: [{ pts: [[0.04, 1], [0.58, 1], [0.24, 0]] }] },
  8: { w: 0.62, paths: [loop(0.31, 0.755, 0.215, 0.245, 18), loop(0.31, 0.262, 0.265, 0.262, 20)] },
  9: { w: 0.62, paths: [{ pts: six.map(([x, y]) => [0.62 - x, 1 - y]) }] },
  '.': { w: 0.30, paths: [{ pts: [[0.15, 0.07]] }] },
  G: { w: 0.74, paths: [{ pts: [...arc(0.36, 0.5, 0.32, 0.5, 48, 360, 18), [0.42, 0.5]] }] },
  e: { w: 0.62, paths: [{ pts: [[0.07, 0.36], [0.55, 0.36], ...arc(0.31, 0.35, 0.25, 0.35, 2, 318, 16)] }] },
  V: { w: 0.66, paths: [{ pts: [[0.02, 1], [0.33, 0], [0.64, 1]] }] },
  '\u00b2': { w: 0.38, paths: [{ pts: two.map(([x, y]) => [x * 0.55, 0.50 + y * 0.55]) }] },
};
const GAP = 0.14;
/** The width of `s` in cap heights. */
export const widthOf = (s) => [...s].reduce((a, ch, i) => { if (!G[ch]) throw new Error(`strokefont: no glyph '${ch}'`); return a + G[ch].w + (i ? GAP : 0); }, 0);
/** The paths of `s`, its left end at x = 0 and its baseline at y = 0, in cap heights: [{ pts, closed }]. */
export const pathsOf = (s) => {
  const out = []; let x = 0;
  for (const ch of s) { for (const p of G[ch].paths) out.push({ pts: p.pts.map(([px, py]) => [x + px, py]), closed: !!p.closed }); x += G[ch].w + GAP; }
  return out;
};
