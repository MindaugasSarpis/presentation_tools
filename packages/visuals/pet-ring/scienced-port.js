// pet-ring → Scienced: the port recipe (scripts/scienced-port.mjs; lib/port/harness.js calls it).
//
// Reused as they are: the core's ring (6720 crystal placements, the 192 photosensor boards, the gantry
// shell), its camera at each moment, and its story state read through the capture hook: the crystals'
// hit times and the flash constants, the lines of response, the photons, the dots and the line just
// drawn, the exposure (gain) the core is at.
// Changed: every ShaderMaterial becomes PBR or unlit; a photon is a tube whose opacity follows the
// shader's tail and a soft dot for its head; a dot (positron, annihilation, crystal light) is a sphere
// with two fainter shells; up to TUBES lines of response are thin tubes, whose opacity stacks as the
// core's summed lines do (1 − e^(−n·gain)); past that, the core's accumulation (lines summed in a float
// target and tone-mapped) is computed on the CPU with the same gaussian and the same curve, seen along the
// scanner's axis, and baked into a texture on a plane across the bore. The first event's flight is a clip.
// Units: metres (the core's).

const TAU = Math.PI * 2
const R_IN = 0.41, DEPTH = 0.024, CRY = 0.0058, HALF_Z = 0.076
const FOV = 40
const TUBES = 400
const HOT = { x: -0.055, y: 0.032 }

export function buildStatic(cap, { THREE, kit }) {
  const g = new THREE.Group()
  const ring = cap.scenes.ring.children
  const crystals = ring.find((o) => o.isInstancedMesh && o.geometry.attributes.aHit)
  const boards = ring.find((o) => o.isInstancedMesh && o !== crystals)
  const shell = ring.filter((o) => o.isMesh && !o.isInstancedMesh)

  // the crystals: LYSO-like glass, its colour jittered per crystal as the shader does (0.92 + 0.16 · fract)
  const cg = new THREE.BoxGeometry(DEPTH, CRY, CRY)
  cg.deleteAttribute('uv')
  const cm = new THREE.InstancedMesh(cg, kit.pbr({ name: 'crystal', color: kit.disp(0.40, 0.50, 0.62), metalness: 0, roughness: 0.2 }), crystals.count)
  const seed = crystals.geometry.attributes.aSeed.array, m4 = new THREE.Matrix4(), c = new THREE.Color()
  for (let i = 0; i < crystals.count; i++) {
    crystals.getMatrixAt(i, m4); cm.setMatrixAt(i, m4)
    const j = 0.92 + 0.16 * ((seed[i] * 7.31) % 1)
    cm.setColorAt(i, c.setRGB(j, j, j))
  }
  cm.name = 'crystals'
  g.add(cm)
  const bm = new THREE.InstancedMesh(boards.geometry.clone(), kit.pbr({ name: 'photosensor_board', color: kit.disp(0.45, 0.47, 0.5), metalness: 1, roughness: 0.5 }), boards.count)
  for (let i = 0; i < boards.count; i++) { boards.getMatrixAt(i, m4); bm.setMatrixAt(i, m4) }
  bm.name = 'photosensor_boards'
  g.add(bm)
  const shellMat = kit.pbr({ name: 'gantry', color: kit.disp(0.55, 0.57, 0.6), metalness: 1, roughness: 0.55, side: THREE.DoubleSide })
  shell.forEach((o, i) => {
    const m = new THREE.Mesh(o.geometry.clone(), shellMat)
    m.geometry.deleteAttribute('uv')
    m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale)
    m.name = `gantry_${i}`
    g.add(m)
  })
  // the room of the shaders' env(): four soft lamps in a dark room
  g.add(kit.room({
    radius: 20, probe: new THREE.Vector3(0, 1.5, 1.6), wall: [0.022, 0.031, 0.044],
    lamps: [
      { dir: [0.3020, 0.8054, 0.5034], angle: 70, color: [0.86, 0.93, 1.0], intensity: 3.2 },
      { dir: [-0.4003, 0.2502, 0.8806], angle: 60, color: [0.80, 0.90, 1.0], intensity: 2.2 },
      { dir: [-0.8433, 0.1054, -0.5270], angle: 70, color: [0.55, 0.75, 1.0], intensity: 2.0 },
      { dir: [0.2507, 0.3510, -0.9022], angle: 60, color: [0.70, 0.85, 1.0], intensity: 2.0 },
    ],
  }))
  return g
}

// a node with a unit tube along +x (0..1) carrying the photon's tail-to-head gradient; its position,
// rotation and x scale put it between tail and head, so a clip can move it
function unitPulse(THREE, kit, name, radius, bright) {
  const b = Math.max(1, Math.round(bright * 16)) / 16
  const tg = kit.shared(`pulse_${b}`, () => {
    const pts = [], rgba = []
    for (let k = 0; k < 16; k++) {
      const u = k / 15
      pts.push(new THREE.Vector3(u, 0, 0))
      rgba.push([0.42, 0.70, 1.0, Math.min(1, (0.08 + 0.92 * u * u) * b)])
    }
    return kit.tube(pts, rgba, 1, 6)
  })
  const mk = `pulse_mat`
  const mat = kit.shared(mk, () => kit.unlit({ vertexColors: true, transparent: true, name: 'photon_trail' }))
  const node = new THREE.Object3D()
  node.name = name
  const m = new THREE.Mesh(tg, mat)
  m.scale.set(1, radius, radius)
  node.add(m)
  return node
}
function placeAlong(THREE, node, a, b) {
  const d = new THREE.Vector3().subVectors(b, a)
  const L = Math.max(d.length(), 1e-5)
  node.position.copy(a)
  node.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), d.clone().divideScalar(L))
  node.scale.set(L, 1, 1)
}

export function buildStep(cap, step, { THREE, kit }) {
  const g = new THREE.Group()
  const t = cap.t
  const cam = cap.camera.position.clone(), target = new THREE.Vector3(0, 0, 0)
  const fov = kit.fov1610(FOV)
  const dcam = cam.distanceTo(target)
  const px = kit.pxAt(dcam, FOV)                     // a 1080p pixel at the ring's centre
  const id = kit.nodeId(step.id)
  const ring = cap.scenes.ring.children
  const crystals = ring.find((o) => o.isInstancedMesh && o.geometry.attributes.aHit)
  const cu = crystals.material.uniforms
  const [fresh, pulses, points] = cap.scenes.fx.children
  const lines = cap.scenes.lines.children[0]
  const labels = [], clips = [], stats = {}

  // flashing crystals: the shader's exp(−age / uTau) · uFlash, the whole crystal lit
  const hitT = crystals.geometry.attributes.aHit.array
  const lit = []
  for (let i = 0; i < hitT.length; i++) {
    const age = t - hitT[i]
    if (age < 0) continue
    const f = Math.exp(-age / cu.uTau.value) * cu.uFlash.value
    if (f > 0.04) lit.push([i, f])
  }
  stats.flashing = lit.length
  if (lit.length) {
    const fg = new THREE.BoxGeometry(DEPTH * 1.04, CRY * 1.08, CRY * 1.08)
    fg.deleteAttribute('uv'); fg.deleteAttribute('normal')
    const fm = new THREE.InstancedMesh(fg, kit.unlit({ name: `flash_${id}` }), lit.length)
    const m4 = new THREE.Matrix4(), col = new THREE.Color()
    lit.forEach(([i, f], k) => {
      crystals.getMatrixAt(i, m4); fm.setMatrixAt(k, m4)
      const base = [0.13, 0.17, 0.22]
      const rgb = [0.66, 0.90, 1.0].map((v, n) => Math.min(1, base[n] + v * f))
      fm.setColorAt(k, col.setRGB(rgb[0], rgb[1], rgb[2], THREE.SRGBColorSpace))
    })
    fm.name = `flash_${id}`
    g.add(fm)
  }

  // the lines of response
  const n = cap.lineCount
  stats.lines = n
  const P0 = lines.geometry.attributes.aP0.array, P1 = lines.geometry.attributes.aP1.array
  const gain = cap.gain
  stats.gain = +gain.toFixed(4)
  if (n > 0 && n <= TUBES) {
    const pairs = []
    for (let i = 0; i < n; i++) pairs.push([new THREE.Vector3(P0[i * 3], P0[i * 3 + 1], P0[i * 3 + 2]), new THREE.Vector3(P1[i * 3], P1[i * 3 + 1], P1[i * 3 + 2])])
    // a line alone: the curve at one line, 1 − e^(−gain); n stacked at opacity a give 1 − (1 − a)^n, the
    // core's 1 − e^(−n·gain)
    const a = 1 - Math.exp(-gain)
    const gl = kit.glow(0.52, 0.74, 0.97, 1)
    const lm = new THREE.Mesh(kit.segments(pairs, px * 0.75, 4), kit.unlit({ color: gl.color, opacity: Math.min(1, a * 1.15), transparent: true, name: `lines_${id}` }))
    lm.name = `lines_${id}`
    g.add(lm)
  } else if (n > TUBES) {
    // the core's sum of lines along the axis: each line a gaussian exp(−d²/w²) of its width, summed,
    // then 1 − e^(−a·gain), coloured blue to white, ^1.25 (COMP_FS); w is the core's 0.72 px at 1080p,
    // in texels of a 1024² square across the bore
    const T = 1024, span = 2 * R_IN, texel = span / T
    const w = Math.max(0.6, 0.72 * px / texel), w2 = w * w, reach = Math.ceil(w * 3)
    const acc = new Float32Array(T * T)
    const count = Math.min(n, P0.length / 3)
    for (let i = 0; i < count; i++) {
      const ax = (P0[i * 3] + R_IN) / texel, ay = (P0[i * 3 + 1] + R_IN) / texel, bx = (P1[i * 3] + R_IN) / texel, by = (P1[i * 3 + 1] + R_IN) / texel
      const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - reach)), x1 = Math.min(T - 1, Math.ceil(Math.max(ax, bx) + reach))
      const y0 = Math.max(0, Math.floor(Math.min(ay, by) - reach)), y1 = Math.min(T - 1, Math.ceil(Math.max(ay, by) + reach))
      // walk the line's bounding box row by row, only near the line
      for (let y = y0; y <= y1; y++) {
        const cy = y + 0.5
        // the x range where the row is within reach of the infinite line
        let xa = x0, xb = x1
        if (Math.abs(dy) > 1e-6) {
          const xc = ax + dx * (cy - ay) / dy, half = reach * Math.sqrt(L2) / Math.abs(dy)
          xa = Math.max(x0, Math.floor(xc - half)); xb = Math.min(x1, Math.ceil(xc + half))
        }
        for (let x = xa; x <= xb; x++) {
          const cx = x + 0.5
          let s = ((cx - ax) * dx + (cy - ay) * dy) / L2
          s = s < 0 ? 0 : s > 1 ? 1 : s
          const ex = ax + dx * s - cx, ey = ay + dy * s - cy, d2 = ex * ex + ey * ey
          if (d2 < reach * reach) acc[y * T + x] += Math.exp(-d2 / w2)
        }
      }
    }
    // opaque: the sum on black, as the core adds it to its black frame (an alpha texture would lose the
    // faint lines to 8-bit premultiplied storage). It stands just behind the bore's contents, scaled so
    // that from the camera on the axis it covers what the lines at z = 0 cover.
    const data = new Uint8Array(T * T * 4)
    let amax = 0
    for (let k = 0; k < T * T; k++) {
      const a = acc[k]
      data[k * 4 + 3] = 255
      if (a <= 0) continue
      amax = Math.max(amax, a)
      const i = 1 - Math.exp(-a * gain)
      const m = i <= 0.3 ? 0 : i >= 0.95 ? 1 : ((i - 0.3) / 0.65) ** 2 * (3 - 2 * (i - 0.3) / 0.65)
      const p = Math.pow(i, 1.25)
      const c = [0.26 + (0.93 - 0.26) * m, 0.58 + (0.98 - 0.58) * m, 0.95 + (1.0 - 0.95) * m].map((v) => v * p)
      data[k * 4] = Math.round(Math.min(1, c[0]) * 255); data[k * 4 + 1] = Math.round(Math.min(1, c[1]) * 255); data[k * 4 + 2] = Math.round(Math.min(1, c[2]) * 255)
    }
    stats.maxSum = +amax.toFixed(1)
    const tex = kit.texture(T, T, data, { mipmaps: true })
    const zb = -(HALF_Z + 0.012), sc = (cam.z - zb) / cam.z
    const plane = new THREE.Mesh(kit.quadXY(-R_IN * sc, R_IN * sc, -R_IN * sc, R_IN * sc, zb), kit.unlit({ map: tex, side: THREE.DoubleSide, name: `image_${id}` }))
    plane.name = `image_${id}`
    g.add(plane)
    stats.texture = `${T}x${T}, w ${w.toFixed(2)} texels`
  }

  // the line just drawn, bright for a moment (FRESH_FS)
  {
    const { aP0, aP1, aT } = fresh.geometry.attributes
    let k = 0
    for (let i = 0; i < aT.count; i++) {
      const age = t - aT.getX(i)
      if (age < 0) continue
      const vA = aT.getY(i) * Math.exp(-age / aT.getZ(i))
      if (vA < 0.02) continue
      const gl = kit.glow(0.62, 0.86, 1.0, vA)
      const a = new THREE.Vector3(aP0.getX(i), aP0.getY(i), aP0.getZ(i)), b = new THREE.Vector3(aP1.getX(i), aP1.getY(i), aP1.getZ(i))
      const m = new THREE.Mesh(kit.segments([[a, b]], px * 1.0, 6), kit.unlit({ color: gl.color, opacity: gl.opacity, transparent: true, name: `fresh_${id}_${k}` }))
      m.name = `fresh_${id}_${k}`
      g.add(m)
      if (k === 0 && n <= 3) {
        const an = new THREE.Object3D(); an.name = `at_${id}_line`; an.position.copy(a).lerp(b, 0.3)
        g.add(an); labels.push({ anchor: an.name, text: 'line of response' })
      }
      k++
    }
    stats.fresh = k
  }

  // the photons in flight (PULSE_VS / PULSE_FS): tail to head, the head a soft dot
  const pO = pulses.geometry.attributes.aO, pD = pulses.geometry.attributes.aD, pT = pulses.geometry.attributes.aT, pB = pulses.geometry.attributes.aB
  const flying = []
  for (let i = 0; i < pT.count; i++) {
    const born = pT.getX(i), speed = pT.getY(i), dist = pT.getZ(i), len = pT.getW(i)
    if (born > 1e8) continue
    const s = (t - born) * speed
    const head = Math.min(s, dist), tail = Math.min(Math.max(s - len, 0), dist)
    if (s < 0 || tail >= dist) continue
    const O = new THREE.Vector3(pO.getX(i), pO.getY(i), pO.getZ(i)), D = new THREE.Vector3(pD.getX(i), pD.getY(i), pD.getZ(i))
    const vB = pB.getX(i)
    flying.push({ i, O, D, born, speed, dist, len, vB })
    const node = unitPulse(THREE, kit, `photon_${id}_${i}`, px * 1.8 * (0.6 + 0.4 * vB) * 0.55, vB)
    placeAlong(THREE, node, O.clone().addScaledVector(D, tail), O.clone().addScaledVector(D, head))
    g.add(node)
    const hd = kit.dot(`photon_head_${id}_${i}`, O.clone().addScaledVector(D, head), px * 4.5 * (0.3 + 0.7 * vB * vB) * 0.5, [0.88, 0.96, 1.0], vB)
    g.add(hd)
    if (labels.length < 2 && vB > 0.5) { const an = new THREE.Object3D(); an.name = `at_${id}_photon${labels.length}`; an.position.copy(hd.position); g.add(an); labels.push({ anchor: an.name, text: '511 keV photon' }) }
  }
  stats.photons = flying.length

  // the dots (POINT_FS): positron (warm), annihilation, the light of a hit crystal
  const pp = points.geometry.attributes.position, pA = points.geometry.attributes.aA, pBr = points.geometry.attributes.aB
  let nd = 0
  for (let i = 0; i < pA.count; i++) {
    const born = pA.getX(i), lasts = pA.getY(i), size = pA.getZ(i), kind = pA.getW(i)
    if (born > 1e8) continue
    const age = (t - born) / lasts
    if (age < 0 || age > 1) continue
    let a, col, r = size * 0.2
    if (kind < 0.5) { a = kit.smoothstep(0, 0.12, age) * (1 - kit.smoothstep(0.94, 1, age)); col = [1, 0.72, 0.56]; r = size * 0.16 }
    else if (kind < 1.5) { a = (1 - age) * (1 - age); col = [0.90, 0.97, 1.0] }
    else { a = Math.exp(-age * 4.5); col = [0.58, 0.86, 1.0] }
    const k = a * pBr.getX(i)
    if (k < 0.03) continue
    const P = new THREE.Vector3(pp.getX(i), pp.getY(i), pp.getZ(i))
    g.add(kit.dot(`dot_${id}_${i}`, P, Math.max(r, px * 1.5), col, k))
    if (kind < 0.5) { const an = new THREE.Object3D(); an.name = `at_${id}_positron`; an.position.copy(P); g.add(an); labels.push({ anchor: an.name, text: 'positron' }) }
    nd++
  }
  stats.dots = nd

  // the image step: where the lines cross (the tracer itself is never drawn)
  if (n > TUBES) { const an = new THREE.Object3D(); an.name = `at_${id}_hot`; an.position.set(HOT.x, HOT.y, 0); g.add(an); labels.push({ anchor: an.name, text: 'where the lines cross' }) }

  // the first event's flight as a clip: the positron, the annihilation, two photons back to back at the
  // core's speed, the two crystals flashing, the line between them; then again
  if (step.clip === 'first-event' && flying.length >= 2) {
    const [p1, p2] = flying
    const O = p1.O, v = p1.speed, len = p1.len
    const tA = 0.9                     // the positron's 0.75 s, then the annihilation
    const arr1 = tA + p1.dist / v, arr2 = tA + p2.dist / v, tl = Math.max(arr1, arr2) + 0.12, P = tl + 1.8
    const z = 1e-4
    const tracks = []
    const pos = new THREE.Object3D(); pos.name = `clip_${id}_positron`; pos.position.copy(O); pos.scale.setScalar(z)
    pos.add(kit.dot(`clip_${id}_positron_dot`, new THREE.Vector3(), 0.024 * 0.16, [1, 0.72, 0.56], 1))
    const ann = new THREE.Object3D(); ann.name = `clip_${id}_annihilation`; ann.position.copy(O); ann.scale.setScalar(z)
    ann.add(kit.dot(`clip_${id}_annihilation_dot`, new THREE.Vector3(), 0.034 * 0.2, [0.90, 0.97, 1.0], 1))
    g.add(pos, ann)
    tracks.push(new THREE.VectorKeyframeTrack(`${pos.name}.scale`, [0, 0.15, tA - 0.1, tA, P], [z, z, z, 1, 1, 1, 1, 1, 1, z, z, z, z, z, z]))
    tracks.push(new THREE.VectorKeyframeTrack(`${ann.name}.scale`, [0, tA, tA + 0.05, tA + 0.55, P], [z, z, z, z, z, z, 1.3, 1.3, 1.3, z, z, z, z, z, z]))
    const crystalsHit = []
    for (const [k, p] of [[0, p1], [1, p2]]) {
      // the photon: its tail-to-head tube and its head, sampled along the flight
      const tubeN = unitPulse(THREE, kit, `clip_${id}_photon${k}`, px * 1.8 * 0.55, 1)
      tubeN.scale.set(z, z, z)
      const head = kit.dot(`clip_${id}_head${k}`, O, px * 4.5 * 0.5, [0.88, 0.96, 1.0], 1)
      head.scale.setScalar(z)
      g.add(tubeN, head)
      const times = [0, tA - 0.001], tp = [...O.toArray(), ...O.toArray()], ts = [z, z, z, z, z, z], tq = []
      const hp = [...O.toArray(), ...O.toArray()], hs = [z, z, z, z, z, z]
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), p.D)
      const arr = tA + p.dist / v
      for (let j = 0; j <= 24; j++) {
        const tt = tA + (arr + len / v - tA) * (j / 24)
        const s = (tt - tA) * v, hd = Math.min(s, p.dist), tl2 = Math.min(Math.max(s - len, 0), p.dist)
        times.push(tt)
        tp.push(...O.clone().addScaledVector(p.D, tl2).toArray())
        const L = Math.max(hd - tl2, 1e-5); ts.push(L, 1, 1)
        hp.push(...O.clone().addScaledVector(p.D, hd).toArray()); hs.push(...(s < p.dist ? [1, 1, 1] : [z, z, z]))
      }
      times.push(P); tp.push(...tp.slice(-3)); ts.push(z, z, z); hp.push(...hp.slice(-3)); hs.push(z, z, z)
      for (let j = 0; j < times.length; j++) tq.push(q.x, q.y, q.z, q.w)
      tubeN.quaternion.copy(q)
      tracks.push(new THREE.VectorKeyframeTrack(`${tubeN.name}.position`, times, tp))
      tracks.push(new THREE.VectorKeyframeTrack(`${tubeN.name}.scale`, times, ts))
      tracks.push(new THREE.VectorKeyframeTrack(`${head.name}.position`, times, hp))
      tracks.push(new THREE.VectorKeyframeTrack(`${head.name}.scale`, times, hs))
      // the crystal it stops in: the front face nearest the photon's end
      const end = O.clone().addScaledVector(p.D, p.dist)
      let best = -1, bd = Infinity
      const le = cap.lineEnds
      for (let c = 0; c < le.length / 3; c++) { const dd = (le[c * 3] - end.x) ** 2 + (le[c * 3 + 1] - end.y) ** 2 + (le[c * 3 + 2] - end.z) ** 2; if (dd < bd) { bd = dd; best = c } }
      crystalsHit.push(best)
      const m4 = new THREE.Matrix4(); crystals.getMatrixAt(best, m4)
      const fl = new THREE.Mesh(new THREE.BoxGeometry(DEPTH * 1.04, CRY * 1.08, CRY * 1.08), kit.unlit({ color: kit.disp(0.79, 1, 1), name: `clip_${id}_flash${k}` }))
      fl.geometry.deleteAttribute('uv'); fl.geometry.deleteAttribute('normal')
      const fn = new THREE.Object3D(); fn.name = `clip_${id}_crystal${k}`
      m4.decompose(fn.position, fn.quaternion, fn.scale); fn.scale.setScalar(z)
      fl.name = `clip_${id}_flashbox${k}`
      fn.add(fl)
      g.add(fn)
      tracks.push(new THREE.VectorKeyframeTrack(`${fn.name}.scale`, [0, arr - 0.001, arr, arr + 0.45, arr + 0.46, P], [z, z, z, z, z, z, 1, 1, 1, 1, 1, 1, z, z, z, z, z, z]))
    }
    // the line between the two crystals, from when both are in
    const le = cap.lineEnds
    const a = new THREE.Vector3(le[crystalsHit[0] * 3], le[crystalsHit[0] * 3 + 1], le[crystalsHit[0] * 3 + 2])
    const b = new THREE.Vector3(le[crystalsHit[1] * 3], le[crystalsHit[1] * 3 + 1], le[crystalsHit[1] * 3 + 2])
    const ln = new THREE.Mesh(kit.segments([[new THREE.Vector3(0, 0, 0), new THREE.Vector3(1, 0, 0)]], 1, 6), kit.unlit({ color: kit.glow(0.62, 0.86, 1.0, 0.6).color, opacity: 0.6, transparent: true, name: `clip_${id}_line` }))
    const lnode = new THREE.Object3D(); lnode.name = `clip_${id}_line`
    placeAlong(THREE, lnode, a, b)
    ln.scale.set(1, px * 1.0, px * 1.0)
    ln.name = `clip_${id}_linemesh`
    lnode.add(ln)
    const Lab = lnode.scale.x
    lnode.scale.set(z, z, z)
    g.add(lnode)
    tracks.push(new THREE.VectorKeyframeTrack(`${lnode.name}.scale`, [0, tl - 0.001, tl, P - 0.05, P], [z, z, z, z, z, z, Lab, 1, 1, Lab, 1, 1, z, z, z]))
    clips.push(new THREE.AnimationClip(`${id}_event`, P, tracks))
    stats.clip = `${P.toFixed(2)} s`
  }
  return { group: g, camera: { position: cam, target, fov }, labels: labels.slice(0, 8), clips, stats }
}
