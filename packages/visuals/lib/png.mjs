// A PNG's luma, and how far two frames are apart: enough for the golden checks of
// Chromium's screenshots (8-bit greyscale, RGB or RGBA, not interlaced). Node built-ins only.
import { inflateSync } from 'node:zlib';

export function decodePng(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  let off = 8, w = 0, h = 0, depth = 0, type = 0, interlace = 0;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off), kind = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (kind === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); depth = data[8]; type = data[9]; interlace = data[12]; }
    else if (kind === 'IDAT') idat.push(data);
    else if (kind === 'IEND') break;
    off += 12 + len;
  }
  const ch = { 0: 1, 2: 3, 4: 2, 6: 4 }[type];
  if (depth !== 8 || !ch || interlace) throw new Error(`PNG kind not read here (depth ${depth}, type ${type}, interlace ${interlace})`);
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * ch, px = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const row = px.subarray(y * stride, (y + 1) * stride), up = y ? px.subarray((y - 1) * stride, y * stride) : null;
    for (let i = 0; i < stride; i++) {
      const a = i >= ch ? row[i - ch] : 0, b = up ? up[i] : 0, c = up && i >= ch ? up[i - ch] : 0;
      let v = src[i];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      row[i] = v & 255;
    }
  }
  const l = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const p = i * ch;
    l[i] = ch < 3 ? px[p] : 0.2126 * px[p] + 0.7152 * px[p + 1] + 0.0722 * px[p + 2];
  }
  return { w, h, l, ch, px };
}

// the same picture, channel for channel (a PNG's encoding may differ where its pixels do not)
export function samePixels(a, b) {
  if (a.w !== b.w || a.h !== b.h) return false;
  if (a.ch === b.ch) return a.px.equals(b.px);
  for (let i = 0; i < a.w * a.h; i++) for (let c = 0; c < 3; c++) if (a.px[i * a.ch + Math.min(c, a.ch - 1)] !== b.px[i * b.ch + Math.min(c, b.ch - 1)]) return false;
  return true;
}

// { mean: mean |Δluma| over the frame (0-255), share: the share of pixels off by more than `tol` }
export function lumaDiff(a, b, tol = 24) {
  if (a.w !== b.w || a.h !== b.h) return { mean: 255, share: 1, why: `sizes differ: ${a.w}x${a.h} and ${b.w}x${b.h}` };
  let s = 0, n = 0;
  for (let i = 0; i < a.l.length; i++) { const d = Math.abs(a.l[i] - b.l[i]); s += d; if (d > tol) n++; }
  return { mean: s / a.l.length, share: n / a.l.length };
}

// how far apart two pictures are, channel by channel: the pixels that differ at all and the largest step
export function pixelDelta(a, b) {
  if (a.w !== b.w || a.h !== b.h) return { count: a.w * a.h, max: 255 };
  let count = 0, max = 0;
  for (let i = 0; i < a.w * a.h; i++) {
    let d = 0;
    for (let c = 0; c < 3; c++) d = Math.max(d, Math.abs(a.px[i * a.ch + Math.min(c, a.ch - 1)] - b.px[i * b.ch + Math.min(c, b.ch - 1)]));
    if (d) { count++; if (d > max) max = d; }
  }
  return { count, max };
}
