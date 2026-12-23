// The letters how-the-web-works draws into its textures: Noto Sans Mono (SIL Open Font License 1.1, OFL.txt), baked
// once by bake/font-atlas.py into font-atlas.png (how much of each atlas pixel a glyph covers, two weights) and
// font-atlas.json (where each glyph is). FONT.md says which font file (and that the two arrows are the bake's own
// drawing). Nothing here reads a font file: a glyph is drawn by averaging the atlas over each pixel of the picture,
// so the same atlas gives the same bytes.
//
// The layout keeps the cells of the dot-matrix font this replaces: a character's advance is ADV cells, a line is
// LINE cells, a line's letters stand in its first ROWS cells (the baseline 7 cells under the line's top; what hangs
// under the baseline reaches about 2.4 cells under it, into the space between two lines). A cell is a tenth of
// the font's em, so the font's own advance (600 of 1000 units) is ADV.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { decodePng } from '../../lib/png.mjs';

export const COLS = 5, ROWS = 8, ADV = 6, LINE = 11;
export const LEVELS = 16;

export const FONT = JSON.parse(readFileSync(new URL('./font-atlas.json', import.meta.url), 'utf8'));
const S = FONT.pixelsPerCell;
const AW = FONT.atlas.width, AH = FONT.atlas.height;
// the atlas as a summed-area table: T[y][x] is the sum of the pixels left of x and above y, so the sum over any
// rectangle, whole pixels or parts of them, is four reads (between whole pixels the table is bilinear, exactly)
const T = (() => {
  const bytes = readFileSync(new URL(`./${FONT.atlas.file}`, import.meta.url));
  const sha = createHash('sha256').update(bytes).digest('hex');
  if (sha !== FONT.atlas.sha256) throw new Error(`font: ${FONT.atlas.file} (${sha.slice(0, 12)}…) is not the atlas font-atlas.json describes (${FONT.atlas.sha256.slice(0, 12)}…): bake both again (bake/font-atlas.py)`);
  const { w, h, ch, px } = decodePng(bytes);
  if (w !== AW || h !== AH || ch !== 1) throw new Error(`font: ${FONT.atlas.file} is ${w}x${h}, ${ch} channel(s): font-atlas.json says ${AW}x${AH}, grey`);
  const t = new Uint32Array((AW + 1) * (AH + 1));
  for (let y = 0; y < AH; y++) {
    let row = 0;
    for (let x = 0; x < AW; x++) { row += px[y * AW + x]; t[(y + 1) * (AW + 1) + x + 1] = t[y * (AW + 1) + x + 1] + row; }
  }
  return t;
})();

/** Has the atlas this character (in both weights)? */
export const hasGlyph = (ch) => Object.values(FONT.glyphs).every((set) => Object.hasOwn(set, ch));
/** The characters the atlas has. */
export const CHARS = Object.keys(FONT.glyphs.regular).filter(hasGlyph);
export const widthOf = (text) => [...text].length * ADV - 1;

/**
 * One character into an RGBA picture (px, w × h): the top left corner of its cell at (x, y), k pixels a cell (both
 * may be fractions), in the colour rgba, laid over what is there. Each pixel takes the atlas's mean over the square
 * it covers (never less than one atlas pixel, so a glyph drawn larger than the atlas is smooth too); colours are
 * mixed as light is (their squares: a gamma of 2), so thin strokes keep their weight on a dark ground and on a
 * light one. An edge has LEVELS shades from the ground to the letter, even steps as the eye sees them (in the
 * picture's own values): with every shade there is, the PNG textures are twice the bytes for no difference seen.
 */
export function drawGlyph(px, w, h, ch, x, y, k, rgba, bold = false) {
  const g = FONT.glyphs[bold ? 'bold' : 'regular'][ch];
  if (!g) throw new Error(`font: no glyph for '${ch}' (U+${ch.codePointAt(0).toString(16).padStart(4, '0')}): add it to CHARS in bake/font-atlas.py and bake again`);
  const [ax, ay, gw, gh, ox, oy] = g;
  if (!gw || !gh) return;
  const s = k / S;                              // picture pixels an atlas pixel
  const half = Math.max(1 / s, 1) / 2;          // half the side of the square averaged, in atlas pixels
  const X = x + ox * s, Y = y + oy * s;         // the crop's top left corner in the picture
  const i0 = Math.max(0, Math.floor(X - 1)), i1 = Math.min(w, Math.ceil(X + gw * s + 1));
  const j0 = Math.max(0, Math.floor(Y - 1)), j1 = Math.min(h, Math.ceil(Y + gh * s + 1));
  if (i1 <= i0 || j1 <= j0) return;
  // each column's and each row's span in the crop: [whole pixel, fraction] of its two ends
  const span = (n, from, origin, size) => {
    const out = new Float64Array(n * 4);
    for (let q = 0; q < n; q++) {
      const c = (from + q + 0.5 - origin) / s;
      const a = Math.min(size, Math.max(0, c - half)), b = Math.min(size, Math.max(0, c + half));
      const fa = Math.min(size - 1, Math.floor(a)), fb = Math.min(size - 1, Math.floor(b));
      out[q * 4] = fa; out[q * 4 + 1] = a - fa; out[q * 4 + 2] = fb; out[q * 4 + 3] = b - fb;
    }
    return out;
  };
  const cols = span(i1 - i0, i0, X, gw), rows = span(j1 - j0, j0, Y, gh);
  const W1 = AW + 1, norm = 1 / (4 * half * half * 255);
  const alpha = rgba[3] / 255, fr = rgba[0] * rgba[0], fg = rgba[1] * rgba[1], fb = rgba[2] * rgba[2];
  const F = fr + fg + fb, d1 = Math.sqrt(F), steps = LEVELS - 1;
  // the table at crop x = xi + fx, between the table rows r0 and r1 (fy of the way)
  const at = (xi, fx, r0, r1, fy) => {
    const p = r0 + ax + xi, q = r1 + ax + xi;
    const top = T[p] + (T[p + 1] - T[p]) * fx, bottom = T[q] + (T[q + 1] - T[q]) * fx;
    return top + (bottom - top) * fy;
  };
  for (let j = j0; j < j1; j++) {
    const r = (j - j0) * 4;
    const ya = rows[r], yaf = rows[r + 1], yb = rows[r + 2], ybf = rows[r + 3];
    if (yb + ybf <= ya + yaf) continue;
    const a0 = (ay + ya) * W1, a1 = a0 + W1, b0 = (ay + yb) * W1, b1 = b0 + W1;
    for (let i = i0; i < i1; i++) {
      const c = (i - i0) * 4;
      const xa = cols[c], xaf = cols[c + 1], xb = cols[c + 2], xbf = cols[c + 3];
      if (xb + xbf <= xa + xaf) continue;
      const sum = at(xb, xbf, b0, b1, ybf) - at(xa, xaf, b0, b1, ybf) - at(xb, xbf, a0, a1, yaf) + at(xa, xaf, a0, a1, yaf);
      let cover = Math.min(1, Math.max(0, sum * norm));
      if (cover <= 0) continue;
      const o = (j * w + i) * 4;
      if (cover < 1) {
        // the shade nearest to it of the LEVELS between the ground (d0) and the letter (d1)
        const B = px[o] * px[o] + px[o + 1] * px[o + 1] + px[o + 2] * px[o + 2], d0 = Math.sqrt(B);
        if (F !== B) {
          const d = d0 + (Math.round(((Math.sqrt(cover * F + (1 - cover) * B) - d0) / (d1 - d0)) * steps) / steps) * (d1 - d0);
          cover = Math.min(1, Math.max(0, (d * d - B) / (F - B)));
        }
      }
      cover *= alpha;
      if (cover <= 0) continue;
      const keep = 1 - cover;
      px[o] = Math.round(Math.sqrt(cover * fr + keep * px[o] * px[o]));
      px[o + 1] = Math.round(Math.sqrt(cover * fg + keep * px[o + 1] * px[o + 1]));
      px[o + 2] = Math.round(Math.sqrt(cover * fb + keep * px[o + 2] * px[o + 2]));
    }
  }
}
