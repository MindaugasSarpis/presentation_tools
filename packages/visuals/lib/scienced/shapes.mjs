// Meshes by hand for the Scienced explainers built in their units: boxes (plain and chamfered), tubes, discs, spheres, soft glows.
// A Geo collects positions, normals, optional rgba vertex colours and uvs, and triangle indices.

export const TAU = Math.PI * 2;
export const v3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k],
};
export const quat = {
  axis: (ax, ang) => { const a = v3.norm(ax), s = Math.sin(ang / 2); return [a[0] * s, a[1] * s, a[2] * s, Math.cos(ang / 2)]; },
  mul: (a, b) => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]],
  rotate: (q, v) => {
    const u = [q[0], q[1], q[2]], t = v3.mul(v3.cross(u, v), 2);
    return v3.add(v3.add(v, v3.mul(t, q[3])), v3.cross(u, t));
  },
  // the rotation that takes +x to the unit vector d
  fromX: (d) => {
    const c = d[0];
    if (c < -0.999999) return [0, 0, 1, 0];
    const ax = [0, -d[2], d[1]];            // x cross d
    const q = [ax[0], ax[1], ax[2], 1 + c], l = Math.hypot(...q);
    return q.map((v) => v / l);
  },
};
const srgb = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
/** '#rrggbb' → linear rgb, for glTF factors and vertex colours. */
export const lin = (hex) => { const n = parseInt(hex.slice(1), 16); return [srgb((n >> 16) / 255), srgb(((n >> 8) & 255) / 255), srgb((n & 255) / 255)]; };
export const linRgb = (r, g, b) => [srgb(r), srgb(g), srgb(b)];

// The bytes of a model made with these colours hold only on the V8 they were pinned with. V8 12.4 (Node 22) and 13.6
// (Node 24, the outreach_talks env) round `** 2.4` differently in the last place: srgb(0.67) is 0.406448301146754 on the
// one and 0.40644830114675407 on the other, and pet-scanner's and timepix-chip's materials and vertex colours move by
// an ulp (pet-scanner's glb 5809510e… on Node 22, 3576adf3… pinned). checkMath() refuses another V8's answer, as
// timepix-chip's world.mjs refuses another zlib; SLIDEV_VISUALS_ANY_TOOLS=1 builds anyway (the picture is the same and
// the bytes differ from the pins). The probe goes through srgb itself, at run time.
export const MATH_PROBE = { input: 0.67, value: 0.40644830114675407 };
export const mathProbe = () => srgb(MATH_PROBE.input);
export function checkMath({ probe = mathProbe(), env = process.env, what = 'the pinned bytes' } = {}) {
  if (probe === MATH_PROBE.value || env.SLIDEV_VISUALS_ANY_TOOLS) return;
  throw new Error(`${what} need the V8 they were pinned with (Node 24 of the outreach_talks env): srgb(${MATH_PROBE.input}) is ${probe} on this node ${process.version} (V8 ${process.versions.v8}), not ${MATH_PROBE.value} (put ~/micromamba/envs/outreach_talks/bin first on PATH, or SLIDEV_VISUALS_ANY_TOOLS=1)`);
}

export class Geo {
  constructor() { this.P = []; this.N = []; this.C = null; this.UV = null; this.I = []; }
  get count() { return this.P.length / 3; }
  vert(p, n, c, uv) {
    this.P.push(p[0], p[1], p[2]); this.N.push(n[0], n[1], n[2]);
    if (c) { this.C ??= []; this.C.push(c[0], c[1], c[2], c[3] ?? 1); }
    if (uv) { this.UV ??= []; this.UV.push(uv[0], uv[1]); }
    return this.count - 1;
  }
  // a flat polygon, counter-clockwise seen from its normal; colours: one rgba or one per corner
  poly(pts, c, n) {
    n ??= v3.norm(v3.cross(v3.sub(pts[1], pts[0]), v3.sub(pts[2], pts[0])));
    const per = c && Array.isArray(c[0]);
    const i0 = this.count;
    pts.forEach((p, k) => this.vert(p, n, per ? c[k] : c));
    for (let k = 1; k < pts.length - 1; k++) this.I.push(i0, i0 + k, i0 + k + 1);
    return this;
  }
  // a box centred at c, sizes s; col: rgba, or a function of the corner position → rgba
  box(c, s, col) {
    const [hx, hy, hz] = [s[0] / 2, s[1] / 2, s[2] / 2];
    const P = (x, y, z) => [c[0] + x * hx, c[1] + y * hy, c[2] + z * hz];
    const faces = [
      [P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), P(1, -1, 1)], [P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), P(-1, -1, -1)],
      [P(-1, 1, -1), P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1)], [P(-1, -1, 1), P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1)],
      [P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)], [P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1)],
    ];
    for (const f of faces) this.poly(f, typeof col === 'function' ? f.map(col) : col);
    return this;
  }
  // a box of 8 shared corners, for a mesh written without normals (the viewer then shades each face flat)
  // faces: which to draw, of '-x', '+x', '-y', '+y', '-z', '+z' (all by default)
  boxFlat(c, s, col, faces) {
    const i0 = this.count;
    for (const z of [-1, 1]) for (const y of [-1, 1]) for (const x of [-1, 1]) {
      const p = [c[0] + x * s[0] / 2, c[1] + y * s[1] / 2, c[2] + z * s[2] / 2];
      this.vert(p, [0, 0, 0], typeof col === 'function' ? col(p) : col);
    }
    const quads = { '+x': [1, 3, 7, 5], '-x': [2, 0, 4, 6], '+y': [2, 6, 7, 3], '-y': [0, 1, 5, 4], '+z': [4, 5, 7, 6], '-z': [1, 0, 2, 3] };
    for (const f of faces ?? Object.keys(quads)) { const [a, b, d, e] = quads[f]; this.I.push(i0 + a, i0 + b, i0 + d, i0 + a, i0 + d, i0 + e); }
    return this;
  }
  // a box with every edge cut by a flat chamfer of width ch
  // col: the faces' rgba (or a function of the position); edgeCol: the chamfers' and corners', if they differ
  chamferBox(c, s, ch, col, edgeCol) {
    const h = [s[0] / 2, s[1] / 2, s[2] / 2];
    let f = (p) => (typeof col === 'function' ? col(p) : col);
    const at = (v) => [c[0] + v[0], c[1] + v[1], c[2] + v[2]];
    const axes = [0, 1, 2];
    // faces
    for (const a of axes) for (const sgn of [1, -1]) {
      const b = (a + 1) % 3, d = (a + 2) % 3;
      const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, w]) => { const v = [0, 0, 0]; v[a] = sgn * h[a]; v[b] = u * (h[b] - ch); v[d] = w * (h[d] - ch); return at(v); });
      if (sgn < 0) q.reverse();
      this.poly(q, col ? q.map(f) : undefined);
    }
    if (edgeCol) f = (p) => (typeof edgeCol === 'function' ? edgeCol(p) : edgeCol);
    // edges: along axis a, at the corner (sb, sd) of the other two
    for (const a of axes) for (const sb of [1, -1]) for (const sd of [1, -1]) {
      const b = (a + 1) % 3, d = (a + 2) % 3;
      const mk = (ua, onB) => { const v = [0, 0, 0]; v[a] = ua * (h[a] - ch); v[b] = sb * (onB ? h[b] : h[b] - ch); v[d] = sd * (onB ? h[d] - ch : h[d]); return at(v); };
      let q = [mk(-1, true), mk(1, true), mk(1, false), mk(-1, false)];
      if (sb * sd > 0) q.reverse();
      this.poly(q, col ? q.map(f) : undefined);
    }
    // corners
    for (const sx of [1, -1]) for (const sy of [1, -1]) for (const sz of [1, -1]) {
      const sg = [sx, sy, sz];
      let q = axes.map((a) => { const v = [0, 0, 0]; for (const k of axes) v[k] = sg[k] * (k === a ? h[k] : h[k] - ch); return at(v); });
      if (sx * sy * sz < 0) q.reverse();
      this.poly(q, col ? q.map(f) : undefined);
    }
    return this;
  }
  // a surface of revolution about +z through the origin: profile [[r, z], ...]; smooth normals; closed around
  lathe(profile, seg, col, { flip = false } = {}) {
    const n = profile.length;
    const nrm = profile.map((_, k) => {
      const a = profile[Math.max(0, k - 1)], b = profile[Math.min(n - 1, k + 1)];
      const dr = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dr, dz) || 1;
      return [dz / l, -dr / l];             // outward for a profile running up +z
    });
    const i0 = this.count;
    for (let s = 0; s <= seg; s++) {
      const a = (s / seg) * TAU, ca = Math.cos(a), sa = Math.sin(a);
      profile.forEach(([r, z], k) => {
        const m = flip ? -1 : 1;
        this.vert([r * ca, r * sa, z], [m * nrm[k][0] * ca, m * nrm[k][0] * sa, m * nrm[k][1]], typeof col === 'function' ? col(r, z) : col, null);
      });
    }
    for (let s = 0; s < seg; s++) for (let k = 0; k < n - 1; k++) {
      const a = i0 + s * n + k, b = a + n;
      if (flip) this.I.push(a, a + 1, b, b, a + 1, b + 1); else this.I.push(a, b, a + 1, a + 1, b, b + 1);
    }
    return this;
  }
  // a flat ring in the plane z, normal ±z
  annulus(r0, r1, z, seg, col, up = 1) {
    const i0 = this.count;
    for (let s = 0; s <= seg; s++) {
      const a = (s / seg) * TAU, ca = Math.cos(a), sa = Math.sin(a);
      this.vert([r0 * ca, r0 * sa, z], [0, 0, up], col); this.vert([r1 * ca, r1 * sa, z], [0, 0, up], col);
    }
    for (let s = 0; s < seg; s++) { const a = i0 + s * 2; if (up > 0) this.I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); else this.I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    return this;
  }
  disc(r, z, seg, col, up = 1, uv = false) {
    const i0 = this.count;
    this.vert([0, 0, z], [0, 0, up], col, uv ? [0.5, 0.5] : null);
    for (let s = 0; s <= seg; s++) { const a = (s / seg) * TAU; this.vert([r * Math.cos(a), r * Math.sin(a), z], [0, 0, up], col, uv ? [0.5 + 0.5 * Math.cos(a), 0.5 - 0.5 * Math.sin(a)] : null); }
    for (let s = 0; s < seg; s++) { if (up > 0) this.I.push(i0, i0 + 1 + s, i0 + 2 + s); else this.I.push(i0, i0 + 2 + s, i0 + 1 + s); }
    return this;
  }
  // a tube along +x from x0 to x1 with radii r0, r1 (0 closes it to a point) and rgba at each end
  tubeX(x0, x1, r0, r1, seg, c0, c1, caps = false) {
    const i0 = this.count;
    for (let s = 0; s <= seg; s++) {
      const a = (s / seg) * TAU, ca = Math.cos(a), sa = Math.sin(a);
      this.vert([x0, r0 * ca, r0 * sa], [0, ca, sa], c0); this.vert([x1, r1 * ca, r1 * sa], [0, ca, sa], c1);
    }
    for (let s = 0; s < seg; s++) { const a = i0 + s * 2; this.I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    if (caps) {
      for (const [x, r, c, up] of [[x0, r0, c0, -1], [x1, r1, c1, 1]]) {
        if (r <= 0) continue;
        const j0 = this.count; this.vert([x, 0, 0], [up, 0, 0], c);
        for (let s = 0; s <= seg; s++) { const a = (s / seg) * TAU; this.vert([x, r * Math.cos(a), r * Math.sin(a)], [up, 0, 0], c); }
        for (let s = 0; s < seg; s++) { if (up > 0) this.I.push(j0, j0 + 1 + s, j0 + 2 + s); else this.I.push(j0, j0 + 2 + s, j0 + 1 + s); }
      }
    }
    return this;
  }
  sphere(c, r, seg, rings, col) {
    const i0 = this.count;
    for (let j = 0; j <= rings; j++) {
      const th = (j / rings) * Math.PI, st = Math.sin(th), ct = Math.cos(th);
      for (let s = 0; s <= seg; s++) {
        const a = (s / seg) * TAU, n = [st * Math.cos(a), ct, st * Math.sin(a)];
        this.vert([c[0] + r * n[0], c[1] + r * n[1], c[2] + r * n[2]], n, col);
      }
    }
    for (let j = 0; j < rings; j++) for (let s = 0; s < seg; s++) {
      const a = i0 + j * (seg + 1) + s, b = a + seg + 1;
      if (j > 0) this.I.push(a, a + 1, b);
      if (j < rings - 1) this.I.push(a + 1, b + 1, b);
    }
    return this;
  }
  // a soft glow: nested shells, faint outside and dense inside (alpha blended, no depth write)
  glow(c, r, rgb, { shells = 5, seg = 12, rings = 6, core = 0.9, edge = 0.05, white = 0.5 } = {}) {
    for (let k = 0; k < shells; k++) {
      const u = k / (shells - 1);                       // 0 outermost, 1 innermost
      const rad = r * (1 - 0.82 * u), a = edge + (core - edge) * u ** 2.2;
      const w = white * u ** 3;
      this.sphere(c, rad, seg, rings, [rgb[0] + (1 - rgb[0]) * w, rgb[1] + (1 - rgb[1]) * w, rgb[2] + (1 - rgb[2]) * w, a]);
    }
    return this;
  }
  transform(fn, fnN) {
    for (let i = 0; i < this.P.length; i += 3) {
      const p = fn([this.P[i], this.P[i + 1], this.P[i + 2]]); this.P[i] = p[0]; this.P[i + 1] = p[1]; this.P[i + 2] = p[2];
      if (fnN) { const n = fnN([this.N[i], this.N[i + 1], this.N[i + 2]]); this.N[i] = n[0]; this.N[i + 1] = n[1]; this.N[i + 2] = n[2]; }
    }
    return this;
  }
  rotate(q) { return this.transform((p) => quat.rotate(q, p), (n) => quat.rotate(q, n)); }
  translate(t) { return this.transform((p) => v3.add(p, t)); }
  merge(o) {
    const i0 = this.count;
    if ((this.C && !o.C && o.count) || (!this.C && o.C && this.count)) throw new Error('merge: colours on one side only');
    this.P.push(...o.P); this.N.push(...o.N);
    if (o.C) { this.C ??= []; this.C.push(...o.C); }
    if (o.UV) { this.UV ??= []; this.UV.push(...o.UV); }
    for (const i of o.I) this.I.push(i + i0);
    return this;
  }
  get tris() { return this.I.length / 3; }
  // unlit: true leaves the normals out (an unlit material does not read them); so does flat: true, for a
  // mesh of flat faces on shared corners (glTF: no normals means flat shading)
  out({ unlit = false, flat = false } = {}) {
    const g = { position: Float32Array.from(this.P), index: this.I };
    if (!unlit && !flat) g.normal = Float32Array.from(this.N);
    if (this.C) { if (this.C.length !== this.count * 4) throw new Error('colours on some vertices only'); g.color = Uint8Array.from(this.C.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255))); }
    if (this.UV) { if (this.UV.length !== this.count * 2) throw new Error('uvs on some vertices only'); g.uv = Float32Array.from(this.UV); }
    return g;
  }
}
