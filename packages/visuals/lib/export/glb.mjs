// A minimal, deterministic GLB writer for the exporter: nodes, meshes of POINTS or TRIANGLES,
// EXT_mesh_gpu_instancing, KHR_mesh_quantization and EXT_meshopt_compression. Node built-ins and the
// meshoptimizer encoder only. The same input gives the same bytes: keys in a fixed order, buffers
// laid out in call order, no clock, no random numbers.
import { MeshoptEncoder } from 'meshoptimizer';

const GL = { BYTE: 5120, UBYTE: 5121, SHORT: 5122, USHORT: 5123, UINT: 5125, FLOAT: 5126 };
const SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const COMPS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const pad4 = (n) => (n + 3) & ~3;

export async function ready() { await MeshoptEncoder.ready; }

export class Glb {
  constructor({ meshopt = true } = {}) {
    this.meshopt = meshopt;
    this.json = { asset: { version: '2.0', generator: 'slidev-addon-visuals export' }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: [] };
    this.chunks = []; this.length = 0;
    this.used = new Set(); this.required = new Set();
  }
  ext(name, required = false) { this.used.add(name); if (required) this.required.add(name); }
  push(bytes) {
    const off = this.length;
    this.chunks.push(bytes);
    const padded = pad4(bytes.length);
    if (padded > bytes.length) this.chunks.push(new Uint8Array(padded - bytes.length));
    this.length = off + padded;
    return off;
  }
  // An accessor over typed data: { array, type: 'VEC3', normalized?, min?, max? }; attribute data is
  // laid out with a stride that is a multiple of 4 (padding 3 shorts to 4, 3 bytes to 4).
  accessor({ array, type, normalized = false, min, max, attribute = true }) {
    const comps = COMPS[type];
    const ctype = array instanceof Float32Array ? GL.FLOAT : array instanceof Int16Array ? GL.SHORT : array instanceof Uint16Array ? GL.USHORT
      : array instanceof Int8Array ? GL.BYTE : array instanceof Uint8Array ? GL.UBYTE : array instanceof Uint32Array ? GL.UINT : null;
    if (!ctype) throw new Error('unsupported array type');
    const count = array.length / comps;
    const esize = SIZE[ctype] * comps, stride = attribute ? pad4(esize) : esize;
    const raw = new Uint8Array(count * stride);
    const src = new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
    if (stride === esize) raw.set(src);
    else for (let i = 0; i < count; i++) raw.set(src.subarray(i * esize, (i + 1) * esize), i * stride);
    // buffer 0 is the GLB's BIN chunk; buffer 1, when meshopt is used, the fallback (declared, no bytes:
    // the extension is required, so a loader never reads it)
    const view = { buffer: 0, byteLength: raw.length };
    if (attribute) view.byteStride = stride;
    if (this.meshopt && attribute) {
      const enc = MeshoptEncoder.encodeGltfBuffer(raw, count, stride, 'ATTRIBUTES');
      view.buffer = 1;
      view.byteOffset = this.fallbackLength || 0;
      this.fallbackLength = view.byteOffset + pad4(raw.length);
      view.extensions = { EXT_meshopt_compression: { buffer: 0, byteOffset: this.push(enc), byteLength: enc.length, byteStride: stride, mode: 'ATTRIBUTES', count } };
      this.ext('EXT_meshopt_compression', true);
    } else view.byteOffset = this.push(raw);
    const bv = this.json.bufferViews.push(view) - 1;
    const acc = { bufferView: bv, componentType: ctype, count, type };
    if (normalized) acc.normalized = true;
    if (min) acc.min = min; if (max) acc.max = max;
    return this.json.accessors.push(acc) - 1;
  }
  material(m) { return this.json.materials.push(m) - 1; }
  mesh(m) { return this.json.meshes.push(m) - 1; }
  node(n, parent = null) {
    const i = this.json.nodes.push(n) - 1;
    if (parent == null) this.json.scenes[0].nodes.push(i);
    else (this.json.nodes[parent].children ||= []).push(i);
    return i;
  }
  bytes() {
    const bin = new Uint8Array(this.length);
    let o = 0; for (const c of this.chunks) { bin.set(c, o); o += c.length; }
    const buffers = [{ byteLength: bin.length }];
    if (this.fallbackLength) buffers.push({ byteLength: this.fallbackLength, extensions: { EXT_meshopt_compression: { fallback: true } } });
    this.json.buffers = buffers;
    if (this.used.size) this.json.extensionsUsed = [...this.used].sort();
    if (this.required.size) this.json.extensionsRequired = [...this.required].sort();
    for (const k of ['materials', 'meshes']) if (!this.json[k].length) delete this.json[k];
    let text = JSON.stringify(this.json);
    const n8 = Buffer.byteLength(text, 'utf8');   // pad the UTF-8 bytes, not the string's UTF-16 units
    text += ' '.repeat(pad4(n8) - n8);
    const jsonBytes = Buffer.from(text, 'utf8');
    const total = 12 + 8 + jsonBytes.length + 8 + bin.length;
    const out = Buffer.alloc(total);
    out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(total, 8);
    out.writeUInt32LE(jsonBytes.length, 12); out.writeUInt32LE(0x4e4f534a, 16); jsonBytes.copy(out, 20);
    const b = 20 + jsonBytes.length;
    out.writeUInt32LE(bin.length, b); out.writeUInt32LE(0x004e4942, b + 4); Buffer.from(bin.buffer, bin.byteOffset, bin.byteLength).copy(out, b + 8);
    return out;
  }
}

// Quantise positions (Float32, xyz) to normalised int16 with a node transform that restores them
// (KHR_mesh_quantization): q = round((p - centre) / half * 32767), node: translation centre, scale half.
export function quantise(pos) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], pos[i + k]); hi[k] = Math.max(hi[k], pos[i + k]); }
  const c = [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2), h = [0, 1, 2].map((k) => Math.max((hi[k] - lo[k]) / 2, 1e-6));
  const q = new Int16Array(pos.length);
  const qmin = [32767, 32767, 32767], qmax = [-32767, -32767, -32767];
  for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) {
    const v = Math.max(-32767, Math.min(32767, Math.round((pos[i + k] - c[k]) / h[k] * 32767)));
    q[i + k] = v; qmin[k] = Math.min(qmin[k], v); qmax[k] = Math.max(qmax[k], v);
  }
  // min and max in the component type's own values (a loader scales a normalised accessor's by 1/32767 itself)
  return { q, translation: c.map(r6), scale: h.map(r6), min: qmin, max: qmax };
}
const r6 = (x) => Math.round(x * 1e6) / 1e6;
export { r6 };

// Morton order of quantised positions (21 bits an axis would overflow; 10 bits is enough to group neighbours)
export function mortonOrder(q, idx) {
  const part = (v) => { v = (v + 32768) >> 6; v &= 1023; v = (v | (v << 16)) & 0x030000ff; v = (v | (v << 8)) & 0x0300f00f; v = (v | (v << 4)) & 0x030c30c3; v = (v | (v << 2)) & 0x09249249; return v; };
  const key = new Map();
  for (const i of idx) key.set(i, ((part(q[i * 3]) | (part(q[i * 3 + 1]) << 1) | (part(q[i * 3 + 2]) << 2)) >>> 0));
  return idx.slice().sort((a, b) => key.get(a) - key.get(b) || a - b);
}

// mulberry32: the exporter's only randomness, seeded
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
