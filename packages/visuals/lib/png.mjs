// A PNG's luma, and how far two frames are apart: enough for the golden checks of
// Chromium's screenshots (8-bit greyscale, RGB or RGBA, not interlaced); and a plain encoder for the small
// textures a Scienced explainer's build embeds. Node built-ins only.
import { inflateSync, deflateSync } from 'node:zlib';

// CRC-32 as PNG chunks carry it (zlib.crc32 exists only from Node 20.15 and 22.2; the CLI imports this file)
const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function crc32(buf) { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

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

// An 8-bit RGBA picture as a PNG: no filter, zlib at level 9, one IDAT. The same pixels give the same bytes
// under the same zlib (Node's own, process.versions.zlib: a unit that pins such bytes names it in bake.tools
// and its build refuses another).
export function encodePng(w, h, rgba) {
  if (rgba.BYTES_PER_ELEMENT !== 1 || rgba.length !== w * h * 4) throw new Error(`encodePng: ${w}x${h} wants ${w * h * 4} bytes (a Uint8Array or a Buffer), got ${rgba.length} elements of ${rgba.BYTES_PER_ELEMENT} byte(s)`);
  const raw = Buffer.alloc(h * (w * 4 + 1));
  for (let y = 0; y < h; y++) Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  const chunk = (kind, data) => {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0); out.write(kind, 4, 'ascii'); data.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)) >>> 0, 8 + data.length);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
