// What the port recipes share: glTF-native stand-ins for the cores' shader looks.
//
// Colours: the cores write gl_FragColor without a colour-space conversion, so their numbers are display
// (sRGB-encoded) values. Material colours and vertex colours in glTF are linear, so every colour a recipe
// takes from a core goes through disp() / dispArr().
//
// Additive light on black (the cores' glows) has no glTF form. Over a black backdrop, normal blending of
// colour C at opacity a gives a·C, the same as adding it, so a glow of display colour g becomes
// a = max(g) and C = g / a (glow()).
import * as THREE from 'three'

export const nodeId = (s) => String(s).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 60)

const tmp = new THREE.Color()
export function disp(r, g, b) { return new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace) }
// display rgb → linear rgb, as an array
export function dispArr(r, g, b) { tmp.setRGB(r, g, b, THREE.SRGBColorSpace); return [tmp.r, tmp.g, tmp.b] }
// an additive glow of display colour (r, g, b) · k, as a colour and an opacity
export function glow(r, g, b, k = 1) {
  const R = r * k, G = g * k, B = b * k, a = Math.min(1, Math.max(R, G, B, 1e-6))
  return { color: disp(Math.min(1, R / a), Math.min(1, G / a), Math.min(1, B / a)), opacity: a }
}

// Shared geometry and materials: the exporter writes one accessor per geometry attribute and one material
// per material object, so a hundred dots share one sphere and a few materials.
const geoCache = new Map(), matCache = new Map()
export function shared(key, make) { if (!geoCache.has(key)) geoCache.set(key, make()); return geoCache.get(key) }
export function unitSphere(seg = 12, rings = 8) {
  return shared(`sphere_${seg}_${rings}`, () => { const g = new THREE.SphereGeometry(1, seg, rings); g.deleteAttribute('uv'); g.deleteAttribute('normal'); return g })
}
// an unlit glow material, its opacity rounded to 1/64 and its colour to 8 bits, shared
export function glowMat(gl, name = 'glow') {
  const o = Math.max(1, Math.round(gl.opacity * 64)) / 64
  const key = `${gl.color.getHexString()}_${o}_${name}`
  if (!matCache.has(key)) matCache.set(key, unlit({ color: new THREE.Color().setHex(gl.color.getHex()), opacity: o, transparent: true, name: `${name}_${gl.color.getHexString()}_${Math.round(o * 64)}` }))
  return matCache.get(key)
}

export function unlit({ color = 0xffffff, opacity = 1, transparent = opacity < 1, vertexColors = false, map = null, side = THREE.FrontSide, name } = {}) {
  const m = new THREE.MeshBasicMaterial({ color, opacity, transparent, vertexColors, map, side, depthWrite: !transparent })
  if (name) m.name = name
  return m
}
export function pbr(o = {}) {
  const { name, ...rest } = o
  const m = new THREE.MeshStandardMaterial(rest)
  if (name) m.name = name
  return m
}

// A sphere centred on a step's camera that hides everything further than k times the step's distance
// to its target: Scienced fades the scene into the page colour from 1.8 times that distance (with an
// environment probe), and the cores fade into black instead. Faces point inwards. Before it, thin black
// shells (one mesh, normal blending) darken what lies further than `fade[0]` times the distance, step by
// step, so the scene fades into the black instead of ending at an edge.
export function backdrop(name, camPos, target, k = 1.75, { fade = [1.2, 1.7], shells = 6, opacity = 0.27 } = {}) {
  const d = camPos.distanceTo(target)
  const g = shared('backdrop', () => { const b = flip(new THREE.SphereGeometry(1, 48, 24)); b.deleteAttribute('uv'); b.deleteAttribute('normal'); return b })
  const mat = matCache.get('backdrop') || matCache.set('backdrop', unlit({ color: 0x000000, name: 'backdrop' })).get('backdrop')
  const m = new THREE.Mesh(g, mat)
  m.name = name
  m.position.copy(camPos)
  m.scale.setScalar(d * k)
  if (shells > 0) {
    const key = `fade_${k}_${fade}_${shells}`
    const fg = shared(key, () => {
      const pos = [], idx = []
      for (let i = 0; i < shells; i++) {
        const r = (fade[0] + (fade[1] - fade[0]) * (shells === 1 ? 0 : i / (shells - 1))) / k
        const sg = flip(new THREE.SphereGeometry(r, 32, 16))
        const base = pos.length / 3
        pos.push(...sg.attributes.position.array)
        for (const j of sg.index.array) idx.push(base + j)
      }
      const b = new THREE.BufferGeometry()
      b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      b.setIndex(idx)
      return b
    })
    const fk = `fade_${opacity}`
    const fm = matCache.get(fk) || matCache.set(fk, unlit({ color: 0x000000, opacity, transparent: true, name: 'backdrop_fade' })).get(fk)
    const f = new THREE.Mesh(fg, fm)
    f.name = `${name}_fade`
    // three draws transparent objects back to front by where their origin projects; an origin a hair
    // behind the camera projects beyond the far plane, so the shells are drawn first and darken only the
    // opaque scene behind them, never a glow in front of them
    f.position.copy(camPos).sub(target).normalize().multiplyScalar(0.01 / k)
    m.add(f)
  }
  return m
}
export function flip(g) {
  const idx = g.index.array
  for (let i = 0; i < idx.length; i += 3) { const a = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = a }
  return g
}

// The dark room the core's own environment light stands for: a black sphere with soft lamps where the
// core's shader puts its highlights, and the probe Scienced captures its reflections from (the
// `environmentProbe` extra). It is never seen directly: every step's backdrop hides it.
// lamps: [{ dir: [x, y, z] (from the centre), angle: degrees across, color: display rgb, intensity }]
export function room({ radius, centre = new THREE.Vector3(), probe = centre, lamps = [], wall = [0.02, 0.025, 0.03] }) {
  const g = new THREE.Group()
  g.name = 'room'
  const sg = flip(new THREE.SphereGeometry(radius, 32, 16))
  sg.deleteAttribute('uv')
  const walls = new THREE.Mesh(sg, unlit({ color: disp(...wall), name: 'room_wall' }))
  walls.name = 'room_wall'
  walls.position.copy(centre)
  g.add(walls)
  lamps.forEach((l, i) => {
    const d = new THREE.Vector3(...l.dir).normalize()
    const rr = radius * 0.97, size = rr * Math.tan((l.angle * Math.PI / 180) / 2)
    const lg = new THREE.CircleGeometry(size, 32)
    const lamp = new THREE.Mesh(lg, pbr({ name: `lamp_${i}`, color: 0x000000, roughness: 1, metalness: 0, emissive: disp(...l.color), emissiveIntensity: l.intensity }))
    lamp.name = `room_lamp_${i}`
    lamp.position.copy(centre).addScaledVector(d, rr)
    lamp.lookAt(centre)
    g.add(lamp)
  })
  const p = new THREE.Object3D()
  p.name = 'env_probe'
  p.position.copy(probe)
  p.userData = { environmentProbe: true }
  g.add(p)
  return g
}

// A data texture (RGBA8, display colours) the exporter writes as WebP.
export function texture(w, h, data, { nearest = false, mipmaps = true, repeat = false } = {}) {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.UnsignedByteType)
  t.colorSpace = THREE.SRGBColorSpace
  t.magFilter = nearest ? THREE.NearestFilter : THREE.LinearFilter
  t.minFilter = mipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping
  t.flipY = false
  t.generateMipmaps = mipmaps
  t.userData.mimeType = 'image/webp'
  t.needsUpdate = true
  return t
}

// A flat rectangle in the xz plane at height y, facing +y; u runs with x, v with z (texel row j is
// at z0 + (j + 0.5) / h · (z1 − z0)). uvScale repeats a tile.
export function quadXZ(x0, x1, z0, z1, y, uvScale = 1) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1], 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, uvScale, 0, uvScale, uvScale, 0, uvScale], 2))
  g.setIndex([0, 2, 1, 0, 3, 2])
  return g
}
// The same in the xy plane at depth z, facing +z; u with x, v with y.
export function quadXY(x0, x1, y0, y1, z) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z], 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2))
  g.setIndex([0, 1, 2, 0, 2, 3])
  return g
}

// A thin tube along a polyline, with a display colour and an opacity per point (vertex colours with
// alpha). radius: a number or a function of the point's index.
export function tube(points, rgba, radius, sides = 6) {
  const n = points.length
  const pos = [], col = [], idx = []
  const T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0)
  for (let i = 0; i < n; i++) {
    const a = points[Math.max(0, i - 1)], b = points[Math.min(n - 1, i + 1)]
    T.subVectors(b, a)
    if (T.lengthSq() < 1e-20) T.set(1, 0, 0)
    T.normalize()
    if (i === 0 || N.lengthSq() < 1e-12) {
      const ref = Math.abs(T.y) < 0.9 ? up : new THREE.Vector3(1, 0, 0)
      N.crossVectors(T, ref).normalize()
    } else N.sub(T.clone().multiplyScalar(N.dot(T))).normalize()
    B.crossVectors(T, N)
    const r = typeof radius === 'function' ? radius(i) : radius
    const [cr, cg, cb] = dispArr(rgba[i][0], rgba[i][1], rgba[i][2])
    for (let k = 0; k < sides; k++) {
      const th = (k / sides) * Math.PI * 2, c = Math.cos(th) * r, s = Math.sin(th) * r
      pos.push(points[i].x + N.x * c + B.x * s, points[i].y + N.y * c + B.y * s, points[i].z + N.z * c + B.z * s)
      col.push(cr, cg, cb, rgba[i][3])
    }
  }
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < sides; k++) {
    const a = i * sides + k, b = i * sides + ((k + 1) % sides), c = a + sides, d = b + sides
    idx.push(a, c, b, b, c, d)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4))
  g.setIndex(idx)
  return g
}

// Many straight tubes (lines of response) in one geometry, one display colour, one opacity.
export function segments(pairs, radius, sides = 4) {
  const pos = [], idx = []
  const T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), ref = new THREE.Vector3()
  let base = 0
  for (const [a, b] of pairs) {
    T.subVectors(b, a).normalize()
    ref.set(0, 0, 1); if (Math.abs(T.z) > 0.9) ref.set(1, 0, 0)
    N.crossVectors(T, ref).normalize(); B.crossVectors(T, N)
    for (const p of [a, b]) for (let k = 0; k < sides; k++) {
      const th = (k / sides) * Math.PI * 2, c = Math.cos(th) * radius, s = Math.sin(th) * radius
      pos.push(p.x + N.x * c + B.x * s, p.y + N.y * c + B.y * s, p.z + N.z * c + B.z * s)
    }
    for (let k = 0; k < sides; k++) {
      const i0 = base + k, i1 = base + ((k + 1) % sides), j0 = i0 + sides, j1 = i1 + sides
      idx.push(i0, j0, i1, i1, j0, j1)
    }
    base += sides * 2
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  return g
}

// A soft dot: a bright core and two fainter shells (no sprites in glTF; the cores' dots are gaussians).
// color: display rgb, k: its brightness (may pass 1), r: the visible radius.
export function dot(name, pos, r, color, k = 1, { shells = [[0.45, 1], [1, 0.32], [1.9, 0.09]] } = {}) {
  const g = new THREE.Group()
  g.name = name
  g.position.copy(pos)
  shells.forEach(([rs, ks], i) => {
    const gl = glow(color[0], color[1], color[2], k * ks)
    if (gl.opacity < 0.008) return
    const m = new THREE.Mesh(unitSphere(), glowMat(gl, 'dot'))
    m.scale.setScalar(r * rs)
    g.add(m)
  })
  return g
}

// World size of a screen pixel at distance d, for a vertical fov (degrees) and a frame h pixels high.
export const pxAt = (d, fovDeg, h = 1080) => (2 * d * Math.tan((fovDeg * Math.PI / 180) / 2)) / h

// The vertical fov on Scienced's 16:10 frame that keeps a 16:9 frame's width.
export const fov1610 = (fov169) => 2 * Math.atan(Math.tan((fov169 * Math.PI / 180) / 2) * (16 / 9) / 1.6) * 180 / Math.PI

export const smoothstep = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u) }
