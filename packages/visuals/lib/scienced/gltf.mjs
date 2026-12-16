// A small glTF 2.0 writer for the Scienced explainers built in their units (pet-scanner, timepix-chip): named
// nodes, instanced meshes (EXT_mesh_gpu_instancing, used but never required), clips, embedded WebP and PNG
// textures, and another glb merged in whole. The last step
// compresses every vertex, instance, index and animation buffer view with EXT_meshopt_compression.
// Deterministic: the same calls give the same bytes.

const pad4 = (n) => (n + 3) & ~3;
const COMPS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const round = (v, d = 6) => { const k = 10 ** d; const r = Math.round(v * k) / k; return r === 0 ? 0 : r; };
const NAME = /^[A-Za-z0-9_-]{1,64}$/;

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
  out.writeUInt32LE(bl, b); out.writeUInt32LE(0x004e4942, b + 4); Buffer.from(bin.buffer, bin.byteOffset, bin.length).copy(out, b + 8);
  return out;
}

export class Gltf {
  constructor(generator) {
    this.json = {
      asset: { version: '2.0', generator }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], materials: [],
      accessors: [], bufferViews: [], buffers: [], animations: [],
    };
    this.chunks = []; this.length = 0;
    this.used = new Set(); this.names = new Map(); this.matIndex = new Map(); this.shared = new Map();
  }

  // ---- data ----
  view(bytes, extra = {}) {
    const u8 = new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const off = this.length;
    this.chunks.push(u8);
    const p = pad4(u8.length);
    if (p > u8.length) this.chunks.push(new Uint8Array(p - u8.length));
    this.length = off + p;
    this.json.bufferViews.push({ buffer: 0, byteOffset: off, byteLength: u8.length, ...extra });
    return this.json.bufferViews.length - 1;
  }
  accessor(array, type, { minmax = false, normalized = false, target, share = false } = {}) {
    // the same bytes used twice (a clip's on/off values, mostly) are stored once
    let key = null;
    if (share) {
      key = `${type}:${array.constructor.name}:${Buffer.from(array.buffer, array.byteOffset, array.byteLength).toString('base64')}`;
      if (this.shared.has(key)) return this.shared.get(key);
    }
    const ct = array instanceof Float32Array ? 5126 : array instanceof Uint16Array ? 5123 : array instanceof Uint32Array ? 5125
      : array instanceof Uint8Array ? 5121 : array instanceof Int8Array ? 5120 : array instanceof Int16Array ? 5122 : null;
    if (!ct) throw new Error('accessor: array type');
    const n = COMPS[type], count = array.length / n;
    const a = { bufferView: this.view(array, target ? { target } : {}), componentType: ct, count, type };
    if (normalized) a.normalized = true;
    if (minmax) {
      const min = new Array(n).fill(Infinity), max = new Array(n).fill(-Infinity);
      for (let i = 0; i < array.length; i++) { const k = i % n, v = array[i]; if (v < min[k]) min[k] = v; if (v > max[k]) max[k] = v; }
      a.min = min.map((v) => Math.fround(v)); a.max = max.map((v) => Math.fround(v));
    }
    this.json.accessors.push(a);
    if (key) this.shared.set(key, this.json.accessors.length - 1);
    return this.json.accessors.length - 1;
  }

  // ---- materials, textures ----
  material(def) {
    if (this.matIndex.has(def.name)) return this.matIndex.get(def.name);
    for (const e of Object.keys(def.extensions || {})) this.used.add(e);
    this.json.materials.push(def);
    this.matIndex.set(def.name, this.json.materials.length - 1);
    return this.json.materials.length - 1;
  }
  // The samplers a texture may name: 'clamp' (linear, mipmapped, clamped), 'repeat' (the same, tiled) and
  // 'nearest' (each texel a hard square from close by, clamped). Each is written once, when first used.
  sampler(kind = 'clamp') {
    const defs = {
      clamp: { magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 },
      repeat: { magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 },
      nearest: { magFilter: 9728, minFilter: 9987, wrapS: 33071, wrapT: 33071 },
    };
    if (!defs[kind]) throw new Error(`sampler '${kind}'`);
    this.samplerIndex ??= new Map();
    if (!this.samplerIndex.has(kind)) { (this.json.samplers ??= []).push(defs[kind]); this.samplerIndex.set(kind, this.json.samplers.length - 1); }
    return this.samplerIndex.get(kind);
  }
  texture(webp, name) {
    const j = this.json;
    j.images ??= []; j.textures ??= [];
    j.images.push({ name, mimeType: 'image/webp', bufferView: this.view(webp) });
    j.textures.push({ sampler: this.sampler('clamp'), extensions: { EXT_texture_webp: { source: j.images.length - 1 } } });
    this.used.add('EXT_texture_webp'); this.required ??= new Set(); this.required.add('EXT_texture_webp');
    return j.textures.length - 1;
  }
  // A PNG (glTF's own image format: no extension), with one of the samplers above.
  texturePng(png, name, sampler = 'clamp') {
    const j = this.json;
    const si = this.sampler(sampler);
    j.images ??= []; j.textures ??= [];
    j.images.push({ name, mimeType: 'image/png', bufferView: this.view(png) });
    j.textures.push({ sampler: si, source: j.images.length - 1 });
    return j.textures.length - 1;
  }

  // ---- meshes ----
  // prims: [{ geo: { position, normal?, color? (Uint8 rgba), uv?, index }, material: index }]
  mesh(name, prims) {
    const primitives = prims.map(({ geo, material }) => {
      const attributes = { POSITION: geo.positionAccessor ?? this.accessor(geo.position, 'VEC3', { minmax: true, target: 34962 }) };
      if (geo.normal) attributes.NORMAL = this.accessor(geo.normal, 'VEC3', { target: 34962 });
      if (geo.uv) attributes.TEXCOORD_0 = this.accessor(geo.uv, 'VEC2', { target: 34962 });
      if (geo.color) attributes.COLOR_0 = this.accessor(geo.color, 'VEC4', { normalized: true, target: 34962 });
      const nv = geo.vertexCount ?? geo.position.length / 3;
      const idx = nv > 65535 ? Uint32Array.from(geo.index) : Uint16Array.from(geo.index);
      return { attributes, indices: this.accessor(idx, 'SCALAR', { target: 34963 }), material };
    });
    this.json.meshes.push({ name, primitives });
    return this.json.meshes.length - 1;
  }

  // ---- nodes ----
  node({ name, parent = null, t, r, s, mesh, extras, instances }) {
    if (!NAME.test(name)) throw new Error(`node name '${name}'`);
    if (this.names.has(name)) throw new Error(`duplicate node name '${name}'`);
    const n = { name };
    if (t) n.translation = t.map((v) => round(v, 7));
    if (r) n.rotation = r.map((v) => round(v, 7));
    if (s != null) n.scale = (typeof s === 'number' ? [s, s, s] : s).map((v) => round(v, 7));
    if (mesh != null) n.mesh = mesh;
    if (extras) n.extras = extras;
    if (instances) {
      const attributes = {};
      if (instances.translation) attributes.TRANSLATION = this.accessor(instances.translation, 'VEC3', { minmax: true });
      if (instances.rotation) attributes.ROTATION = this.accessor(instances.rotation, 'VEC4');
      if (instances.scale) attributes.SCALE = this.accessor(instances.scale, 'VEC3');
      if (instances.color) attributes._COLOR_0 = this.accessor(instances.color, 'VEC4', { normalized: true });
      n.extensions = { EXT_mesh_gpu_instancing: { attributes } };
      this.used.add('EXT_mesh_gpu_instancing');
    }
    const i = this.json.nodes.length;
    this.json.nodes.push(n);
    this.names.set(name, i);
    if (parent == null) this.json.scenes[0].nodes.push(i);
    else { const p = this.json.nodes[typeof parent === 'number' ? parent : this.id(parent)]; (p.children ??= []).push(i); }
    return i;
  }
  id(name) { const i = this.names.get(name); if (i == null) throw new Error(`no node '${name}'`); return i; }
  has(name) { return this.names.has(name); }

  // ---- clips ----
  // channels: [{ node (name or index), path: 'translation'|'rotation'|'scale', times: number[], values: number[] (flat), step?: bool }]
  clip(name, channels) {
    if (!NAME.test(name)) throw new Error(`clip name '${name}'`);
    const samplers = [], chans = [];
    for (const c of channels) {
      const n = c.path === 'rotation' ? 4 : 3;
      if (c.values.length !== c.times.length * n) throw new Error(`clip ${name}: ${c.node} ${c.path} has ${c.values.length} values for ${c.times.length} keys`);
      for (let i = 1; i < c.times.length; i++) if (!(c.times[i] > c.times[i - 1])) throw new Error(`clip ${name}: ${c.node} ${c.path} times not increasing at ${i}: ${c.times[i - 1]} ${c.times[i]}`);
      samplers.push({
        input: this.accessor(Float32Array.from(c.times), 'SCALAR', { minmax: true, share: true }),
        output: this.accessor(Float32Array.from(c.values), n === 4 ? 'VEC4' : 'VEC3', { share: true }), interpolation: c.step ? 'STEP' : 'LINEAR',
      });
      chans.push({ sampler: samplers.length - 1, target: { node: typeof c.node === 'number' ? c.node : this.id(c.node), path: c.path } });
    }
    this.json.animations.push({ name, samplers, channels: chans });
  }

  // ---- another glb, whole ----
  // Its nodes keep their names (they must not clash), or take `rename`'s. A model that requires an extension is
  // refused, unless it is one of `allowRequired` (the Scienced target's grains: KHR_mesh_quantization), which the
  // merged model then requires too.
  merge(glb, { parent = null, rename = (n) => n, allowRequired = [] } = {}) {
    const { json: g, bin } = readGlb(glb);
    const refused = (g.extensionsRequired || []).filter((e) => !allowRequired.includes(e));
    if (refused.length) throw new Error(`merge: the model requires ${refused}`);
    for (const e of g.extensionsRequired || []) { this.required ??= new Set(); this.required.add(e); }
    // images, textures and samplers are not carried over (their indices would have to be moved, as the meshes' are)
    if (g.images?.length || g.textures?.length || g.samplers?.length) throw new Error('merge: the model has textures, which merge() does not carry over');
    for (const e of g.extensionsUsed || []) this.used.add(e);
    const j = this.json;
    const bv0 = j.bufferViews.length, ac0 = j.accessors.length, ma0 = j.materials.length, me0 = j.meshes.length, no0 = j.nodes.length;
    for (const v of g.bufferViews) {
      const { buffer, byteOffset = 0, byteLength, ...rest } = v;
      const src = bin.subarray(byteOffset, byteOffset + byteLength);
      this.view(new Uint8Array(src), rest);
    }
    for (const a of g.accessors) j.accessors.push({ ...a, bufferView: a.bufferView + bv0 });
    for (const m of g.materials || []) { if (this.matIndex.has(m.name)) throw new Error(`merge: material '${m.name}' exists`); this.matIndex.set(m.name, j.materials.length); j.materials.push(m); }
    for (const m of g.meshes || []) j.meshes.push({ ...m, primitives: m.primitives.map((p) => ({ ...p, attributes: Object.fromEntries(Object.entries(p.attributes).map(([k, v]) => [k, v + ac0])), indices: p.indices != null ? p.indices + ac0 : undefined, material: p.material != null ? p.material + ma0 : undefined })) });
    g.nodes.forEach((n, i) => {
      const name = rename(n.name || `merged_${i}`);
      if (!NAME.test(name)) throw new Error(`merge: node name '${name}'`);
      if (this.names.has(name)) throw new Error(`merge: duplicate node name '${name}'`);
      const c = { ...n, name };
      if (c.mesh != null) c.mesh += me0;
      if (c.children) c.children = c.children.map((k) => k + no0);
      const inst = c.extensions?.EXT_mesh_gpu_instancing;
      if (inst) c.extensions = { ...c.extensions, EXT_mesh_gpu_instancing: { ...inst, attributes: Object.fromEntries(Object.entries(inst.attributes).map(([k, v]) => [k, v + ac0])) } };
      j.nodes.push(c); this.names.set(name, no0 + i);
    });
    const roots = g.scenes[g.scene || 0].nodes.map((k) => k + no0);
    if (parent == null) j.scenes[0].nodes.push(...roots);
    else { const p = j.nodes[this.id(parent)]; (p.children ??= []).push(...roots); }
    for (const a of g.animations || []) {
      j.animations.push({ name: a.name, samplers: a.samplers.map((s) => ({ ...s, input: s.input + ac0, output: s.output + ac0 })), channels: a.channels.map((c) => ({ ...c, target: { ...c.target, node: c.target.node + no0 } })) });
    }
    return { nodeOffset: no0 };
  }

  // ---- out ----
  async toGlb({ MeshoptEncoder, compress = true } = {}) {
    const j = JSON.parse(JSON.stringify(this.json));
    if (!j.animations.length) delete j.animations;
    const bin = new Uint8Array(this.length);
    { let o = 0; for (const c of this.chunks) { bin.set(c, o); o += c.length; } }
    const used = new Set(this.used), req = new Set(this.required || []);
    let outBin = bin, compressed = 0;
    if (compress) {
      await MeshoptEncoder.ready;
      const acc = j.accessors;
      const role = new Map();
      const mark = (ai, r) => { if (ai == null) return; const bv = acc[ai].bufferView; if (bv != null && !role.has(bv)) role.set(bv, r); };
      for (const m of j.meshes) for (const p of m.primitives) {
        for (const ai of Object.values(p.attributes)) mark(ai, 'ATTRIBUTES');
        if (p.indices != null) mark(p.indices, (p.mode ?? 4) === 4 && acc[p.indices].count % 3 === 0 ? 'TRIANGLES' : 'INDICES');
      }
      for (const n of j.nodes) { const inst = n.extensions?.EXT_mesh_gpu_instancing; if (inst) for (const ai of Object.values(inst.attributes)) mark(ai, 'ATTRIBUTES'); }
      for (const a of j.animations || []) for (const s of a.samplers) { mark(s.input, 'ATTRIBUTES'); mark(s.output, 'ATTRIBUTES'); }
      const users = new Map();
      acc.forEach((a) => { if (a.bufferView != null) (users.get(a.bufferView) ?? users.set(a.bufferView, []).get(a.bufferView)).push(a); });
      const chunks = []; let length = 0, fallback = 0;
      const push = (bytes) => { const off = length; chunks.push(bytes); const p = pad4(bytes.length); if (p > bytes.length) chunks.push(new Uint8Array(p - bytes.length)); length = off + p; return off; };
      j.bufferViews.forEach((view, i) => {
        const src = bin.subarray(view.byteOffset || 0, (view.byteOffset || 0) + view.byteLength);
        const r = role.get(i), on = users.get(i) || [];
        let mode = null, stride = 0, count = 0;
        if (r && on.length === 1 && !(on[0].byteOffset > 0)) {
          const a = on[0], esize = SIZE[a.componentType] * COMPS[a.type];
          stride = view.byteStride || esize; count = a.count;
          if (r === 'ATTRIBUTES' && stride % 4 === 0 && stride <= 256 && stride * count === view.byteLength && count >= 8) mode = 'ATTRIBUTES';
          if ((r === 'TRIANGLES' || r === 'INDICES') && (stride === 2 || stride === 4) && stride * count === view.byteLength && count >= 24) mode = r;
        }
        if (!mode) { view.byteOffset = push(new Uint8Array(src)); view.buffer = 0; return; }
        const enc = MeshoptEncoder.encodeGltfBuffer(new Uint8Array(src), count, stride, mode);
        if (enc.length >= view.byteLength) { view.byteOffset = push(new Uint8Array(src)); view.buffer = 0; return; }
        const ext = { buffer: 0, byteOffset: push(enc), byteLength: enc.length, byteStride: stride, mode, count };
        view.buffer = 1; view.byteOffset = fallback; fallback += pad4(view.byteLength);
        view.extensions = { EXT_meshopt_compression: ext };
        compressed++;
      });
      outBin = new Uint8Array(length); let o = 0; for (const c of chunks) { outBin.set(c, o); o += c.length; }
      j.buffers = [{ byteLength: outBin.length }];
      if (fallback) j.buffers.push({ byteLength: fallback, extensions: { EXT_meshopt_compression: { fallback: true } } });
      if (compressed) { used.add('EXT_meshopt_compression'); req.add('EXT_meshopt_compression'); }
    } else j.buffers = [{ byteLength: bin.length }];
    if (used.size) j.extensionsUsed = [...used].sort();
    if (req.size) j.extensionsRequired = [...req].sort();
    // what the bytes are spent on
    const sizeOf = (ai) => { const v = j.bufferViews[j.accessors[ai].bufferView]; return v.extensions?.EXT_meshopt_compression?.byteLength ?? v.byteLength; };
    const seen = new Set(), spend = { meshes: 0, instances: 0, clips: 0, images: 0, json: Buffer.byteLength(JSON.stringify(j)) };
    const add = (k, ai) => { if (ai == null) return; const bv = j.accessors[ai].bufferView; if (seen.has(bv)) return; seen.add(bv); spend[k] += sizeOf(ai); };
    for (const m of j.meshes) for (const p of m.primitives) { for (const ai of Object.values(p.attributes)) add('meshes', ai); add('meshes', p.indices); }
    for (const n of j.nodes) { const inst = n.extensions?.EXT_mesh_gpu_instancing; if (inst) for (const ai of Object.values(inst.attributes)) add('instances', ai); }
    for (const a of j.animations || []) for (const s of a.samplers) { add('clips', s.input); add('clips', s.output); }
    for (const im of j.images || []) spend.images += j.bufferViews[im.bufferView].byteLength;
    return { glb: writeGlb(j, outBin), json: j, compressed, raw: bin.length, spend };
  }
}
