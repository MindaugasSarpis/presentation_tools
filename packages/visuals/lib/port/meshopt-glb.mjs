// The core port's last step: three's GLTFExporter writes plain buffers; this compresses every vertex,
// instance, index and animation buffer view with EXT_meshopt_compression (required) and leaves images
// as they are. It also drops EXT_mesh_gpu_instancing from extensionsRequired (the exporter marks it
// required; Scienced allows it only as used). Deterministic: the same glb in gives the same bytes out.
import { MeshoptEncoder } from 'meshoptimizer';

const pad4 = (n) => (n + 3) & ~3;
const COMPS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };

export function readGlb(buf) {
  const b = Buffer.from(buf);
  if (b.readUInt32LE(0) !== 0x46546c67) throw new Error('not a glb');
  const jl = b.readUInt32LE(12);
  const json = JSON.parse(b.subarray(20, 20 + jl).toString('utf8'));
  const o = 20 + jl;
  const bin = o < b.length ? b.subarray(o + 8, o + 8 + b.readUInt32LE(o)) : Buffer.alloc(0);
  return { json, bin };
}

export function writeGlb(json, bin) {
  let text = JSON.stringify(json);
  const n8 = Buffer.byteLength(text, 'utf8');
  text += ' '.repeat(pad4(n8) - n8);
  const jb = Buffer.from(text, 'utf8');
  const bl = pad4(bin.length);
  const total = 12 + 8 + jb.length + 8 + bl;
  const out = Buffer.alloc(total);
  out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(total, 8);
  out.writeUInt32LE(jb.length, 12); out.writeUInt32LE(0x4e4f534a, 16); jb.copy(out, 20);
  const b = 20 + jb.length;
  out.writeUInt32LE(bl, b); out.writeUInt32LE(0x004e4942, b + 4); Buffer.from(bin).copy(out, b + 8);
  return out;
}

export async function meshoptGlb(input) {
  await MeshoptEncoder.ready;
  const { json, bin } = readGlb(input);
  // the exporter appends each image's buffer view when its blob resolves, in whatever order the encoder
  // finishes: put them back in image order, so the bytes do not depend on that race
  const imgs = (json.images || []).map((im, i) => ({ i, bv: im.bufferView })).filter((x) => x.bv != null);
  const slots = imgs.map((x) => x.bv).sort((a, b) => a - b);
  const views = json.bufferViews.slice();
  imgs.forEach((x, k) => { json.bufferViews[slots[k]] = views[x.bv]; json.images[x.i].bufferView = slots[k]; });
  // what each buffer view holds: 'ATTRIBUTES', 'TRIANGLES' or 'INDICES', or nothing (left as is)
  const role = new Map();
  const acc = json.accessors || [];
  const mark = (ai, r) => { if (ai == null) return; const bv = acc[ai].bufferView; if (bv != null && !role.has(bv)) role.set(bv, r); };
  for (const m of json.meshes || []) for (const p of m.primitives) {
    for (const ai of Object.values(p.attributes)) mark(ai, 'ATTRIBUTES');
    for (const t of p.targets || []) for (const ai of Object.values(t)) mark(ai, 'ATTRIBUTES');
    if (p.indices != null) mark(p.indices, (p.mode ?? 4) === 4 && acc[p.indices].count % 3 === 0 ? 'TRIANGLES' : 'INDICES');
  }
  for (const n of json.nodes || []) {
    const inst = n.extensions?.EXT_mesh_gpu_instancing;
    if (inst) for (const ai of Object.values(inst.attributes)) mark(ai, 'ATTRIBUTES');
  }
  for (const a of json.animations || []) for (const s of a.samplers) { mark(s.input, 'ATTRIBUTES'); mark(s.output, 'ATTRIBUTES'); }

  const chunks = []; let length = 0, fallback = 0;
  const push = (bytes) => { const off = length; chunks.push(bytes); const p = pad4(bytes.length); if (p > bytes.length) chunks.push(new Uint8Array(p - bytes.length)); length = off + p; return off; };
  let compressed = 0;
  json.bufferViews.forEach((view, i) => {
    const src = bin.subarray(view.byteOffset || 0, (view.byteOffset || 0) + view.byteLength);
    const r = role.get(i);
    // the accessors on this view, for the element size and count
    const on = acc.filter((a) => a.bufferView === i);
    let mode = null, stride = 0, count = 0;
    if (r && on.length === 1 && !(on[0].byteOffset > 0)) {
      const a = on[0], esize = SIZE[a.componentType] * COMPS[a.type];
      stride = view.byteStride || esize;
      count = a.count;
      if (r === 'ATTRIBUTES' && stride % 4 === 0 && stride <= 256 && stride * count === view.byteLength) mode = 'ATTRIBUTES';
      if ((r === 'TRIANGLES' || r === 'INDICES') && (stride === 2 || stride === 4) && stride * count === view.byteLength) mode = r;
    }
    if (!mode) { view.byteOffset = push(new Uint8Array(src)); view.buffer = 0; return; }
    const raw = new Uint8Array(src);
    const enc = MeshoptEncoder.encodeGltfBuffer(raw, count, stride, mode);
    const ext = { buffer: 0, byteOffset: push(enc), byteLength: enc.length, byteStride: stride, mode, count };
    view.buffer = 1; view.byteOffset = fallback; fallback += pad4(view.byteLength);
    view.extensions = { ...(view.extensions || {}), EXT_meshopt_compression: ext };
    compressed++;
  });
  const out = new Uint8Array(length); let o = 0; for (const c of chunks) { out.set(c, o); o += c.length; }
  json.buffers = [{ byteLength: out.length }];
  if (fallback) json.buffers.push({ byteLength: fallback, extensions: { EXT_meshopt_compression: { fallback: true } } });
  const used = new Set(json.extensionsUsed || []), req = new Set(json.extensionsRequired || []);
  if (compressed) { used.add('EXT_meshopt_compression'); req.add('EXT_meshopt_compression'); }
  req.delete('EXT_mesh_gpu_instancing');
  json.extensionsUsed = [...used].sort();
  if (req.size) json.extensionsRequired = [...req].sort(); else delete json.extensionsRequired;
  json.asset = { version: '2.0', generator: 'slidev-addon-visuals core port (three GLTFExporter + meshopt)' };
  return { glb: writeGlb(json, out), json, compressed };
}

// What Scienced's viewer allows a glb to require, and the node-name rule (no dots).
export const ALLOWED_REQUIRED = ['EXT_meshopt_compression', 'KHR_mesh_quantization', 'KHR_texture_transform', 'EXT_texture_webp'];
export function checkGlb(json) {
  const p = [];
  for (const e of json.extensionsRequired || []) if (!ALLOWED_REQUIRED.includes(e) && !e.startsWith('KHR_materials_')) p.push(`requires ${e}`);
  const names = new Set();
  for (const n of json.nodes || []) {
    if (!n.name) continue;
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(n.name)) p.push(`node name '${n.name}'`);
    if (names.has(n.name)) p.push(`duplicate node name '${n.name}'`);
    names.add(n.name);
  }
  return p;
}
