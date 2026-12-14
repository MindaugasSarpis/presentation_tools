// timepix → Scienced: the port recipe (scripts/scienced-port.mjs; lib/port/harness.js calls it).
//
// Reused as they are: the core's geometry (sensor, readout chip, carrier board, the 220 bond pads and
// 110 wires), its camera at each moment, its charge frame (the 256 x 256 array the story fills) and
// its particle streaks (their ends and timing), all read through the capture hook.
// Changed: every ShaderMaterial becomes PBR or unlit (below); the charge frame becomes a texture per
// moment; a streak becomes a tube whose opacity follows the core's fade; the dark room the core's
// envLight() stands for becomes a room with lamps that Scienced's reflection probe captures.
// Units stay millimetres (the core's): Scienced reads them as metres, a chip 14 m across.

const N = 256, PITCH = 0.055, HALF = (N * PITCH) / 2, SENSOR = 14.9, SENSOR_T = 0.3
const FOV = 30
const SCRIPT = { gamma: 0.7, electron: 2.3, muon: 4.3, alpha: 6.4 }

// the pixel pad tile: pads (metal), the gaps between them, a bump-bond bulge in the middle; 32 x 32
// texels a pixel, repeated 256 times across the matrix (the shader's pad/gap/bump, without its
// per-pad jitter)
function tiles(kit) {
  const S = 32, col = new Uint8Array(S * S * 4), mr = new Uint8Array(S * S * 4)
  const pad = [0.85, 0.90, 1.0].map((c) => c * 0.50), gap = [0.04, 0.045, 0.055]
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const fx = (i + 0.5) / S, fy = (j + 0.5) / S
    const e = Math.min(fx, 1 - fx, fy, 1 - fy)
    const onPad = e > 0.075
    const r = Math.hypot(fx - 0.5, fy - 0.5)
    const bump = onPad && r < 0.19
    const c = onPad ? pad.map((v) => v * (bump ? 1.08 - 0.25 * (r / 0.19) ** 4 : 1)) : gap
    const k = (j * S + i) * 4
    col[k] = Math.round(c[0] * 255); col[k + 1] = Math.round(c[1] * 255); col[k + 2] = Math.round(c[2] * 255); col[k + 3] = 255
    // glTF metallicRoughness: G roughness, B metalness
    mr[k] = 255; mr[k + 1] = Math.round((onPad ? (bump ? 0.30 : 0.38) : 0.6) * 255); mr[k + 2] = onPad ? 255 : 0; mr[k + 3] = 255
  }
  const o = { repeat: true, mipmaps: true }
  return { color: kit.texture(S, S, col, o), mr: kit.texture(S, S, mr, o) }
}

export function buildStatic(cap, { THREE, kit }) {
  const g = new THREE.Group()
  const kids = cap.scene.children
  const sensor = kids.find((o) => o.material?.uniforms?.uCharge)
  const chip = kids.find((o) => o.isMesh && !o.isInstancedMesh && o !== sensor && o.geometry.type === 'BoxGeometry')
  const board = kids.find((o) => o.isMesh && o.geometry.type === 'PlaneGeometry')
  const pads = kids.find((o) => o.isInstancedMesh)
  const wires = kids.find((o) => o.isLineSegments)

  // the sensor: silicon edges, the guard-ring area (the shader's F0 0.30 outside the matrix)
  const s = new THREE.Mesh(sensor.geometry.clone(), kit.pbr({ name: 'sensor', color: kit.disp(0.30, 0.33, 0.38), metalness: 0.75, roughness: 0.32 }))
  s.position.copy(sensor.position); s.name = 'sensor'
  g.add(s)
  // the matrix: 256 x 256 pads of 55 um
  const t = tiles(kit)
  const m = new THREE.Mesh(kit.quadXZ(-HALF, HALF, -HALF, HALF, 0.0005, N), kit.pbr({ name: 'pixels', color: 0xffffff, map: t.color, metalnessMap: t.mr, roughnessMap: t.mr, metalness: 1, roughness: 1 }))
  m.name = 'pixel_matrix'
  g.add(m)
  // the guard ring: two darker lines 0.13 and 0.26 mm outside the matrix
  const ringMat = kit.pbr({ name: 'guard_ring', color: kit.disp(0.06, 0.065, 0.075), metalness: 0.4, roughness: 0.5 })
  for (const [d, w] of [[0.13, 0.07], [0.26, 0.04]]) {
    const a = HALF + d
    for (const [x0, x1, z0, z1] of [[-a - w / 2, a + w / 2, -a - w / 2, -a + w / 2], [-a - w / 2, a + w / 2, a - w / 2, a + w / 2], [-a - w / 2, -a + w / 2, -a + w / 2, a - w / 2], [a - w / 2, a + w / 2, -a + w / 2, a - w / 2]]) {
      const r = new THREE.Mesh(kit.quadXZ(x0, x1, z0, z1, 0.0004), ringMat)
      g.add(r)
    }
  }
  const c = new THREE.Mesh(chip.geometry.clone(), kit.pbr({ name: 'readout_chip', color: kit.disp(0.8 * 0.55, 0.9 * 0.55, 0.55), metalness: 1, roughness: 0.3 }))
  c.position.copy(chip.position); c.name = 'readout_chip'
  g.add(c)
  // the carrier board, lit only around the chip (the shader's exp(-r^2 / 150)): vertex colours on a grid
  const bg = new THREE.PlaneGeometry(90, 90, 60, 60)
  bg.rotateX(-Math.PI / 2)
  const p = bg.attributes.position, colr = []
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), r2 = x * x + (z - 1.2) * (z - 1.2), f = Math.exp(-r2 / 150)
    colr.push(f, f, f)
  }
  bg.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3))
  bg.deleteAttribute('uv')
  const b = new THREE.Mesh(bg, kit.pbr({ name: 'board', color: kit.disp(0.75 * 0.14, 0.95 * 0.14, 0.95 * 0.14), metalness: 0, roughness: 0.5, vertexColors: true }))
  b.position.copy(board.position); b.name = 'carrier_board'
  g.add(b)
  // bond pads and wires
  const pm = new THREE.InstancedMesh(pads.geometry.clone(), kit.pbr({ name: 'bond_pads', color: kit.disp(0.9, 0.9, 0.9), metalness: 1, roughness: 0.25 }), pads.count)
  for (let i = 0; i < pads.count; i++) { const mm = new THREE.Matrix4(); pads.getMatrixAt(i, mm); pm.setMatrixAt(i, mm) }
  pm.name = 'bond_pads'
  g.add(pm)
  const w = new THREE.LineSegments(wires.geometry.clone(), new THREE.LineBasicMaterial({ color: kit.disp(0.15, 0.17, 0.2) }))
  w.name = 'bond_wires'
  g.add(w)
  // the room the shader's envLight() describes: a soft box low beyond the chip (seen in the grazing
  // close-up), a weaker light overhead, a dim room
  g.add(kit.room({
    radius: 150, probe: new THREE.Vector3(0, 6, 2), wall: [0.025, 0.028, 0.032],
    lamps: [
      { dir: [0.837, 0.342, -0.427], angle: 12, color: [0.80, 0.89, 1.0], intensity: 4 },
      { dir: [0.837, 0.342, -0.427], angle: 40, color: [0.80, 0.89, 1.0], intensity: 0.5 },
      { dir: [0.30, 0.93, -0.25], angle: 50, color: [0.80, 0.89, 1.0], intensity: 0.45 },
    ],
  }))
  return g
}

// the shader's ramp(): cool blue to white with the charge a pixel holds
function ramp(q, far) {
  const s = q <= 0.05 ? 0 : q >= 0.9 ? 1 : ((q - 0.05) / 0.85) ** 2 * (3 - 2 * (q - 0.05) / 0.85)
  const k = Math.pow(q, 0.45) * 1.25 * (1 + 0.2 * far)
  const a = [0.40, 0.73, 1.0], b = [0.90, 0.98, 1.0], cap = [0.90, 0.975, 1.0]
  return [0, 1, 2].map((i) => Math.min((a[i] + (b[i] - a[i]) * s) * k, cap[i] * (1 + 0.2 * far)))
}

export function buildStep(cap, step, { THREE, kit }) {
  const g = new THREE.Group()
  const t = cap.t
  const cam = cap.camera.position.clone()
  const target = new THREE.Vector3(cap.cam.tx, 0, cap.cam.tz)
  const fov = kit.fov1610(FOV)
  const d = cam.distanceTo(target)
  // pads per screen pixel (1080 high): the shader's lod, which blends squares into the filtered frame
  const lod = kit.pxAt(d, FOV) / PITCH
  const far = kit.smoothstep(0.15, 0.5, lod)

  // the charge frame: a square per pixel (nearest when close, mipmapped when far), as the shader's ramp
  const ch = cap.charge
  const data = new Uint8Array(N * N * 4)
  let lit = 0
  for (let i = 0; i < N * N; i++) {
    const q = Math.min(ch[i], 1)
    if (q <= 0) continue
    lit++
    const c = ramp(q, far), a = Math.min(1, Math.max(...c))
    data[i * 4] = Math.round(Math.min(1, c[0] / a) * 255); data[i * 4 + 1] = Math.round(Math.min(1, c[1] / a) * 255)
    data[i * 4 + 2] = Math.round(Math.min(1, c[2] / a) * 255); data[i * 4 + 3] = Math.round(a * 255)
  }
  const tex = kit.texture(N, N, data, { nearest: true, mipmaps: false })
  const frame = new THREE.Mesh(kit.quadXZ(-HALF, HALF, -HALF, HALF, 0.0015), kit.unlit({ map: tex, transparent: true, name: `charge_${step.id}` }))
  frame.name = `charge_${kit.nodeId(step.id)}`
  g.add(frame)

  // the glow the shader takes from the frame's own mip levels (2 and 3.5), at 64 x 64
  const sq = new Float32Array(N * N)
  for (let i = 0; i < N * N; i++) sq[i] = Math.sqrt(Math.min(Math.max(ch[i], 0), 1))
  const box = (src, n, f) => {           // f x f box average → n/f
    const m = n / f, out = new Float32Array(m * m)
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) out[((y / f) | 0) * m + ((x / f) | 0)] += src[y * n + x] / (f * f)
    return out
  }
  const m2 = box(sq, N, 4), m3 = box(m2, 64, 2), m4 = box(m3, 32, 2)
  const sample = (src, n, x, y) => {     // bilinear, x, y in 0..1
    const fx = Math.min(Math.max(x * n - 0.5, 0), n - 1), fy = Math.min(Math.max(y * n - 0.5, 0), n - 1)
    const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(x0 + 1, n - 1), y1 = Math.min(y0 + 1, n - 1), ax = fx - x0, ay = fy - y0
    return (src[y0 * n + x0] * (1 - ax) + src[y0 * n + x1] * ax) * (1 - ay) + (src[y1 * n + x0] * (1 - ax) + src[y1 * n + x1] * ax) * ay
  }
  const G = 64, gd = new Uint8Array(G * G * 4), gk = 0.35 + 0.6 * far
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
    const u = (x + 0.5) / G, v = (y + 0.5) / G
    const v35 = 0.5 * sample(m3, 32, u, v) + 0.5 * sample(m4, 16, u, v)
    const gg = (m2[y * G + x] * 0.7 + v35 * 0.5) * gk
    const c = [0.25 * gg, 0.62 * gg, 1.0 * gg], a = Math.min(1, Math.max(...c))
    if (a < 1 / 255) continue
    const k = (y * G + x) * 4
    gd[k] = Math.round(c[0] / a * 255); gd[k + 1] = Math.round(c[1] / a * 255); gd[k + 2] = Math.round(c[2] / a * 255); gd[k + 3] = Math.round(a * 255)
  }
  const glowTex = kit.texture(G, G, gd, { mipmaps: true })
  const glowMesh = new THREE.Mesh(kit.quadXZ(-HALF, HALF, -HALF, HALF, 0.001), kit.unlit({ map: glowTex, transparent: true, name: `glow_${step.id}` }))
  glowMesh.name = `glow_${kit.nodeId(step.id)}`
  g.add(glowMesh)

  // the streaks: the part the particle has passed, its opacity the shader's fade behind the head
  const streaks = cap.scene.children.find((o) => o.geometry?.attributes?.aP)
  const { aA, aB, aP } = streaks.geometry.attributes
  const labels = [], clips = []
  let nStreak = 0
  // the streak of this moment's scripted particle: the one born nearest its time
  let scripted = -1
  if (SCRIPT[step.id] != null) {
    let best = 0.05
    for (let i = 0; i < aP.count; i++) { const e = Math.abs(aP.getX(i) - SCRIPT[step.id]); if (e < best) { best = e; scripted = i } }
  }
  for (let i = 0; i < aP.count; i++) {
    const t0 = aP.getX(i), dur = aP.getY(i), amp = aP.getZ(i)
    if (t0 < -1e3 || t - t0 < 0) continue
    const uh = Math.min(1, (t - t0) / dur)
    const A = new THREE.Vector3(aA.getX(i), aA.getY(i), aA.getZ(i)), B = new THREE.Vector3(aB.getX(i), aB.getY(i), aB.getZ(i))
    const alphaAt = (u) => {
      const age = t - (t0 + u * dur)
      const s3 = Math.min(1, Math.max(0, u / 0.3))
      return amp * (Math.exp(-age / 0.6) * 0.6 + Math.exp(-age / 0.05) * 0.6) * s3 * s3 * (3 - 2 * s3)
    }
    if (alphaAt(uh) < 0.012) continue
    const n = 40, pts = [], rgba = []
    for (let k = 0; k < n; k++) {
      const u = uh * Math.sqrt(k / (n - 1))
      pts.push(A.clone().lerp(B, u))
      rgba.push([0.70, 0.86, 1.0, Math.min(1, alphaAt(u))])
    }
    const tg = kit.tube(pts, rgba, (k) => kit.pxAt(pts[k].distanceTo(cam), FOV) * 1.25, 6)
    const tm = new THREE.Mesh(tg, kit.unlit({ vertexColors: true, transparent: true, name: `streak_${step.id}_${i}` }))
    tm.name = `streak_${kit.nodeId(step.id)}_${i}`
    g.add(tm)
    nStreak++
    // the scripted particle of this moment: a label where it meets the chip, and its flight as a clip
    if (i === scripted) {
      const kind = step.id
      const yc = A.y > 0 && B.y < 0 ? A.y / (A.y - B.y) : 1     // where it crosses the sensor's top
      const hitP = A.clone().lerp(B, Math.min(1, yc))
      const an = new THREE.Object3D(); an.name = `at_${kit.nodeId(step.id)}`; an.position.copy(hitP)
      g.add(an)
      labels.push({ anchor: an.name, text: kind })
      // the head: hidden at rest (the moment's picture); in the clip it flies the core's path at the
      // core's speed, then a flash where it lands, every 2.5 s
      const r = kit.pxAt(d, FOV) * 3.2
      const head = kit.dot(`head_${kit.nodeId(step.id)}`, A, r, [0.88, 0.96, 1.0], 1.2)
      head.scale.setScalar(1e-4)
      const flash = kit.dot(`flash_${kit.nodeId(step.id)}`, hitP, r * 2.2, [0.66, 0.86, 1.0], 1.0)
      flash.scale.setScalar(1e-4)
      g.add(head, flash)
      const T0 = 0.4, TA = T0 + dur * Math.min(1, yc), P = 2.5, z = 1e-4
      const pos = new THREE.VectorKeyframeTrack(`${head.name}.position`, [0, T0, TA, P], [...A.toArray(), ...A.toArray(), ...hitP.toArray(), ...hitP.toArray()])
      const hs = new THREE.VectorKeyframeTrack(`${head.name}.scale`, [0, T0 - 0.01, T0, TA, TA + 0.01, P], [z, z, z, 1, 1, 1, 1, 1, 1, z, z, z, z, z, z, z, z, z])
      const fs = new THREE.VectorKeyframeTrack(`${flash.name}.scale`, [0, TA, TA + 0.04, TA + 0.7, P], [z, z, z, z, z, z, 1, 1, 1, z, z, z, z, z, z])
      clips.push(new THREE.AnimationClip(`${kit.nodeId(step.id)}_hit`, P, [pos, hs, fs]))
    }
  }
  return { group: g, camera: { position: cam, target, fov }, labels, clips, stats: { lit, streaks: nStreak, d: +d.toFixed(2), far: +far.toFixed(2) } }
}
