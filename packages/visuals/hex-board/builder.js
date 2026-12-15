// hex-board: a group of people as a honeycomb of photo tiles, live in the world, and plain photographs that
// stand in it. After LDFK's and LPPM's <HexTeam> (CSS 3D), for LPPM's slides 7 and 8 (15 Dec 2026).
//
//   { type: hex-board, name, pos, board?: <name in the deck's options>, tiles?, open?, openFrom?, states?, photos?: 'team/',
//     size?: 2 (a tile's width), gap?, thick?: 0.18 (of the width), tilt?: [-6, -4] (degrees about x and y at rest),
//     sway?: [2, 3] and swayPeriod?: 26, layout?: { front, back, dim, part, away } (layout.js), passed?: 1.2, sharp?: 0.5, far?: 90,
//     arrive?: 0 (s the first tiles wait, shown from hidden while the camera still pans to the board) }
//   { type: photo-panel, name, pos, src, width?: 4, height?: 3, radius?, fit?: '50% 50%', push?: 0.06, pushOver?: 30,
//     origin?: [0.5, 0.5], delay?: 0, breathe?: [0.012, 53], slide?: [0, 0, 71], fade?: 0.9, wait?: 0.3, leave?: 13, linger?: 2.4, far?: 90 }
//
// The people. A deck's team is code (LPPM's setup/team.ts, which its DOM fallback draws too), so it is handed in
// from the deck's setup, not written a second time into space.json:
//
//   installVisuals(registerBuilder, { only: ['hex-board'], options: { 'hex-board': { boards: { team: {
//     tiles: members, open: openSlots, openFrom, photos: 'team/', states: [{ year: 2024 }, …] } } } } })
//
// and the object says `board: team` (or is named so). A tile is { id, name, photo?, pos?, zoom?, slot: [column,
// row], from, left?, lead? } (HexTeam's Member). An object's own fields win over the options; with neither, the
// library's sample board stands (sample.js). `photos` is the folder under the deck's public/ the photo names are in.
//
// Steps, on the object's `name`: 0 hidden; k ≥ 1 the deck's state k − 1 (layout.js: a year, a year with a focus,
// the board parted). Forward, back, or entered at any step, the tiles go from where they stand to where the
// state has them; whoever was not there flies in from behind the board, turning. `arrive` (s, default 0): shown
// from hidden by a step while the world runs, forward, the tiles wait that long before they fly in (the slide's camera
// pans to the board meanwhile); not when the board is built with its step on, not when the camera jumped to it,
// not when it comes back to a state at or before the one it last stood at (a back-step; layout.js arriveWait). A step back to 0 in the wait ends it; a step on
// keeps what is left of it.
// photo-panel: 0 hidden; ≥ 1 shown (it fades in, then the photo pushes in slowly inside its frame and drifts).
//
// Drawn in the picture layer (layer.js), after the stage's post-processing, so a face keeps the photograph's
// colours: the slide wants `dim: 0` (the stage's scrim is laid over the whole canvas). Nothing is drawn while
// the step is 0 or the camera is further than `far`.
import { Group, Mesh, PlaneGeometry, Texture, DataTexture, CanvasTexture, RGBAFormat, UnsignedByteType, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, Vector3, Quaternion, Euler } from 'three'
import { stepper, whenGateOpen } from 'slidev-addon-stage'
import meta from './visual.json'
import { withDefaults } from '../lib/defaults.js'
import { layerOf } from './layer.js'
import { makeModel, plan, away, arriveWait } from './layout.js'
import { tileGeometry, tileMaterial, panelMaterial, framing, BOX, LIGHT } from './tile.js'
import { testPicture, isTestPicture, initialCanvas, namesAtlas, slideFont } from './pictures.js'
import { SAMPLE } from './sample.js'
import { textureCap, capped, boardFields, panelFields } from './fields.js'

export const VERSION = meta.version
const { type: _type, ...DEFAULTS } = meta.object
let OPTIONS = {}

const D2R = Math.PI / 180
const SWING = 78 * D2R              // how far a tile turns on its way between the board and the group
const SHARP = 0.5                   // tile.js `uSharp`: what the taps' softness takes, given back (check/fidelity.mjs)
const clamp01 = (x) => Math.min(1, Math.max(0, x))
const smoother = (x) => { x = clamp01(x); return x * x * x * (x * (x * 6 - 15) + 10) }
// a CSS cubic-bezier(x1, y1, x2, y2) at x
function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by
  return (x) => {
    x = clamp01(x)
    let t = x
    for (let i = 0; i < 6; i++) { const f = ((ax * t + bx) * t + cx) * t - x, d = (3 * ax * t + 2 * bx) * t + cx; if (Math.abs(d) < 1e-6) break; t -= f / d }
    t = clamp01(t)
    return ((ay * t + by) * t + cy) * t
  }
}
const ARRIVE = bezier(0.18, 0.84, 0.24, 1)     // HexTeam's flight
const EASE = bezier(0.25, 0.1, 0.25, 1)        // CSS `ease`
const INOUT = bezier(0.42, 0, 0.58, 1)         // CSS `ease-in-out`
// a CSS `alternate` animation's share at t seconds, each leg `period` long, eased in and out
const alternate = (t, period) => { if (t <= 0) return 0; const k = t / period, n = Math.floor(k), f = k - n; return INOUT(n % 2 ? 1 - f : f) }

const assetOf = (ctx, src) => ctx.asset('/' + String(src).replace(/^\//, ''))
// Decoded as a page's <img> shows it: turned as its EXIF says (`imageOrientation: 'from-image'`), its colour profile
// (a phone's Display P3, say) converted to the page's sRGB (`colorSpaceConversion: 'default'`, what an <img> gets;
// 'none' would hand on the file's numbers as if they were sRGB), and not premultiplied (the texture is not: three
// leaves a bitmap's pixels as the bitmap has them). A browser that does not know an option throws a TypeError:
// then the browser's own defaults.
const DECODE = { imageOrientation: 'from-image', colorSpaceConversion: 'default', premultiplyAlpha: 'none' }
const decode = (src, more = {}) => createImageBitmap(src, { ...DECODE, ...more }).catch((err) => {
  if (err?.name !== 'TypeError') throw err
  const { resizeWidth, resizeHeight, resizeQuality } = more
  return createImageBitmap(src, resizeWidth ? { resizeWidth, resizeHeight, resizeQuality } : undefined)
})
// over `cap` (its longest side), made smaller as it is decoded, so the GPU only ever gets the smaller one
async function bitmapOf(url, cap) {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`${r.status} ${url}`)
  const blob = await r.blob()
  const bmp = await decode(blob)
  const to = capped(bmp.width, bmp.height, cap)
  if (!to) return bmp
  const small = await decode(bmp, { resizeWidth: to[0], resizeHeight: to[1], resizeQuality: 'high' })
  bmp.close?.()
  return small
}
// a picture as the layer draws it: the image's own values, mipmapped, sharp when turned
function pictureTexture(image, ctx, { mip = true } = {}) {
  const t = image.data ? new DataTexture(new Uint8Array(image.data.buffer), image.width, image.height, RGBAFormat, UnsignedByteType)
    : image instanceof HTMLCanvasElement ? new CanvasTexture(image) : new Texture(image)
  t.flipY = false; t.colorSpace = NoColorSpace; t.premultiplyAlpha = false
  t.generateMipmaps = mip; t.minFilter = mip ? LinearMipmapLinearFilter : LinearFilter; t.magFilter = LinearFilter
  t.anisotropy = Math.min(8, ctx.anisotropy || 1)
  t.needsUpdate = true
  return t
}
// a picture by its name: a test picture, or a file under the deck's public/ (kind: 'portrait' on a tile, 'photo'
// on a panel: its cap by the stage's tier, fields.js)
async function loadPicture(src, ctx, kind = 'photo') {
  if (isTestPicture(src)) return testPicture(src)
  return bitmapOf(assetOf(ctx, src), textureCap(kind, ctx.tier))
}
const sizeOf = (im) => [im.width, im.height]

// the loads wait for the stage's gate, and for a clip that is still short of its buffer (the clip being watched
// loads first), then go one after another
function whenQuiet(fn) {
  let off = () => {}, stop = false
  const go = () => {
    if (stop) return
    if (typeof document !== 'undefined' && document.documentElement.dataset.videoBuffering != null) { setTimeout(go, 400); return }
    fn()
  }
  off = whenGateOpen(go)
  return () => { stop = true; off?.() }
}

// ---- the board ----------------------------------------------------------------------------------
function buildBoard(o, ctx) {
  const named = OPTIONS.boards?.[o.board || o.name]
  // every number and list a frame reads made whole once (fields.js): a slip in a deck takes the default
  o = boardFields(withDefaults(DEFAULTS, { ...(named || (o.tiles ? {} : (OPTIONS.tiles ? OPTIONS : SAMPLE))), ...o }), DEFAULTS, SHARP)
  const lay = o.layout
  const people = o.tiles || []
  const model = makeModel({ tiles: people, open: o.open || [], openFrom: o.openFrom ?? Infinity, states: o.states || [{ year: Infinity }], size: o.size, gap: o.gap, until: o.until })
  const byId = new Map(people.map((m) => [String(m.id), m]))

  const group = new Group(); group.position.set(o.pos?.[0] || 0, o.pos?.[1] || 0, o.pos?.[2] || 0)   // the stage's handle: where the board is
  const root = new Group(); root.matrixAutoUpdate = false; root.visible = false                        // what is drawn, in the picture layer
  const swayG = new Group(); root.add(swayG)

  // the names, and each person's tile
  const font = o.font || slideFont()
  let atlas = namesAtlas(people.map((m) => m.name || ''), { font, weight: o.nameWeight || 400 })
  const names = pictureTexture(atlas.canvas, ctx); names.premultiplyAlpha = true
  const geo = tileGeometry({ thick: o.thick })
  const textures = [names]
  const uploads = [names]           // textures to hand to the GPU, one a frame
  const e = new Euler(0, 0, 0, 'YXZ')
  const poseOf = (g) => ({ p: new Vector3(...g.pos), q: new Quaternion().setFromEuler(e.set(g.rot[0], g.rot[1], g.rot[2], 'YXZ')) })
  const tiles = model.items.map((item) => {
    const m = byId.get(item.id)
    const mat = tileMaterial({ names, light: LIGHT })
    const u = mat.uniforms
    u.uLead.value = item.lead ? 1 : 0; u.uOpen.value = item.open ? 1 : 0; u.uThick.value = item.open ? 0.12 : 1; u.uSharp.value = o.sharp
    let init = null
    if (m) {
      const i = people.indexOf(m)
      u.uName.value.set(...atlas.cells[i]); u.uHasName.value = m.name ? 1 : 0
      // until the photo is here (or with none): the initial
      init = pictureTexture(initialCanvas((m.name || '?').slice(0, 1), { aspect: BOX[0] / BOX[1], font }), ctx)
      textures.push(init); uploads.push(init)
      u.uPhoto.value = init
    } else u.uPhoto.value = names
    const mesh = new Mesh(geo, mat); mesh.scale.setScalar(o.size); mesh.visible = false; mesh.frustumCulled = false
    swayG.add(mesh)
    const a = poseOf(away(model, item, lay))
    return { item, m, mesh, u, init, p: a.p, q: a.q, a: 0, dim: 1, grey: 0, dimT: 1, greyT: 0, seg: null }
  })
  const setFraming = (T, im) => {
    const f = framing(im.width, im.height, BOX, T.m.pos, T.m.zoom)
    T.u.uImg.value.set(...f.img); T.u.uOff.value.set(...f.off); T.u.uOrigin.value.set(...f.origin); T.u.uZoom.value = f.zoom
  }
  // the photos: one after another, decoded off the frame, uploaded ahead of the slide
  let disposed = false, readyBy = Infinity
  const withPhoto = tiles.filter((T) => T.m?.photo)
  let pending = withPhoto.length
  const stopLoads = whenQuiet(async () => {
    for (const T of withPhoto) {
      if (disposed) return
      try {
        const src = isTestPicture(T.m.photo) ? T.m.photo : `${o.photos || ''}${T.m.photo}`
        const im = await loadPicture(src, ctx, 'portrait')
        if (disposed) { im.close?.(); return }
        const tex = pictureTexture(im, ctx)
        textures.push(tex); uploads.push(tex)
        T.next = { tex, im }
      } catch (err) { console.warn(`hex-board: ${T.m.photo} could not be loaded; ${T.m.name}'s initial stands in —`, err?.message || err) }
      pending--
    }
  })
  // the names again once the deck's type is in, in the slide's own type (slideFont() is read again: at build the
  // slide may not stand yet, and the page's body has another). `document.fonts.ready` alone does not do it: a web
  // font the page has not used yet is not loaded at all, and the names would stay in the fallback. So the face is
  // asked for, for these very letters (a font split by unicode-range loads the parts they need), and given 3 s: a
  // font that does not come cannot hold the board. The new atlas goes to the GPU through the upload queue, ahead of
  // the board's first shown frame where there is time for that. (The initials stay as drawn at build.)
  const text = [...new Set(people.map((m) => m.name || '').join(''))].join('') || ' '
  let atlasFont = font
  // was the face in when the names were first drawn? If not, that atlas is in the fallback and is drawn again once
  // the face is there, also when the family's name has not changed (1.0.1: 1.0.0 skipped that, and a deck whose web
  // font came after the build kept its names in the fallback)
  const faceIn = (f) => { try { return typeof document !== 'undefined' && !!document.fonts?.check?.(`${o.nameWeight || 400} 48px ${f}`, text) } catch { return false } }
  let drawnIn = faceIn(font)
  const redraw = (f) => {
    if (disposed) return
    atlasFont = f; drawnIn = faceIn(f)
    atlas = namesAtlas(people.map((m) => m.name || ''), { font: f, weight: o.nameWeight || 400 })
    names.image = atlas.canvas; names.needsUpdate = true
    if (!uploads.includes(names)) uploads.push(names)
  }
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    document.fonts.ready.then(() => {
      if (disposed) return
      const f = o.font || slideFont(), face = `${o.nameWeight || 400} 48px ${f}`
      let have = false
      try { have = document.fonts.check(face, text) } catch { /* a font list check() cannot read */ }
      if (have) { if (f !== atlasFont || !drawnIn) redraw(f); return }
      const wait = new Promise((r) => setTimeout(r, 3000))
      return Promise.race([document.fonts.load(face, text), wait]).catch(() => {}).then(() => redraw(f))
    }).catch(() => {})
  }

  const s = stepper(o.name)
  let layer = null, last = null, cur = null, curK = -1, held = null, flat = 1, flatT = 1, warmed = 0, moving = false, shownOnce = false
  // `arrive`: until when the first tiles wait (world time), the step the board last stood at before it was hidden,
  // whether a frame has run, and where the camera stood on the last frame (a jump is a direct entry)
  let waitUntil = -Infinity, lastShown = 0, ran = false
  const camWas = new Vector3()
  let camKnown = false
  const far2 = (o.far || 90) ** 2
  const origin = new Vector3(), spinQ = new Quaternion(), Y = new Vector3(0, 1, 0)

  function go(step, t, wait = 0) {
    if (step <= 0) {
      for (const T of tiles) if (T.a > 0.001 || T.seg) T.seg = { p0: T.p.clone(), q0: T.q.clone(), a0: T.a, p1: T.p.clone(), q1: T.q.clone(), a1: 0, t0: t, dur: 0.5, kind: 'fade' }
      cur = null; waitUntil = -Infinity
      return
    }
    // a wait under way goes on (a step on in the wait keeps what is left of it)
    waitUntil = Math.max(t + wait, waitUntil)
    const t1 = Math.max(t, waitUntil)
    const k = Math.min(step, model.states.length) - 1, st = model.states[k]
    const next = plan(model, k, lay, cur)
    flatT = st.part ? 0 : 1
    let arrivals = 0
    // those who change group go a beat apart, in the order they stand in across the frame
    const rank = new Map(tiles.filter((T) => next.get(T.item.id).show && cur && cur.get(T.item.id)?.group !== next.get(T.item.id).group)
      .sort((a, b) => a.p.x - b.p.x || a.item.i - b.item.i).map((T, i) => [T, i]))
    for (const T of tiles) {
      const g = next.get(T.item.id), was = cur?.get(T.item.id), to = poseOf(g)
      T.dimT = g.dim; T.greyT = g.grey
      // (a tile still waiting to fly in, unseen, is planned again as one that has not come yet)
      const waiting = T.seg?.kind === 'arrive' && t < T.seg.t0 && T.a <= 0.001
      const seen = !waiting && (T.a > 0.001 || (T.seg && T.seg.a1 > 0))
      if (!g.show) {
        if (seen) T.seg = { p0: T.p.clone(), q0: T.q.clone(), a0: T.a, p1: to.p, q1: to.q, a1: 0, t0: t, dur: 0.9, kind: 'leave' }
        else { T.p.copy(to.p); T.q.copy(to.q); T.seg = null }
        continue
      }
      if (!seen) {
        T.dim = g.dim; T.grey = g.grey
        if (st.part) { T.p.copy(to.p); T.q.copy(to.q); T.seg = { p0: to.p.clone(), q0: to.q.clone(), a0: 0, p1: to.p, q1: to.q, a1: 1, t0: t1, dur: 0.4, kind: 'fade' }; continue }
        // from behind the board, turning (HexTeam's `away`), one after another
        const a = poseOf(away(model, T.item, lay))
        T.p.copy(a.p); T.q.copy(a.q)
        T.seg = { p0: a.p, q0: a.q, a0: 0, p1: to.p, q1: to.q, a1: 1, t0: t1 + 0.06 * arrivals++, dur: 1.35, kind: 'arrive' }
        continue
      }
      const end = T.seg
      const same = (end ? end.p1 : T.p).distanceToSquared(to.p) < 1e-8 && Math.abs((end ? end.q1 : T.q).dot(to.q)) > 1 - 1e-8 && (end ? end.a1 : T.a) > 0.999
      if (same) continue
      const hop = was && was.group !== g.group
      const parting = g.group === 'part' || was?.group === 'part'
      // it turns on its own upright as it changes between the board and the group in front: out to nearly edge on at
      // the middle of the way (its side and the light on its rim are seen), and back; the face is never lost
      const spin = hop && !parting && (g.group === 'front' || was.group === 'front') ? (g.group === 'front' ? 1 : -1) : 0
      const beat = parting ? 0.012 * (rank.get(T) || 0) : hop ? 0.035 * (rank.get(T) || 0) : 0.02 * Math.abs(T.item.slot[0] - 3)
      T.seg = { p0: T.p.clone(), q0: T.q.clone(), a0: T.a, p1: to.p, q1: to.q, a1: 1, t0: t1 + beat, dur: parting ? 1.7 : spin ? 1.45 : 1.25, spin, lift: spin ? 0.9 : 0, kind: 'move' }
    }
    cur = next
  }

  function animate(t, dt) {
    moving = false
    for (const T of tiles) {
      const sg = T.seg
      if (sg) {
        const x = (t - sg.t0) / sg.dur
        if (x >= 1) { T.p.copy(sg.p1); T.q.copy(sg.q1); T.a = sg.a1; T.seg = null }
        else if (x > 0) {
          moving = true
          if (sg.kind === 'arrive') {
            const k = ARRIVE(x)
            T.p.lerpVectors(sg.p0, sg.p1, k); T.q.slerpQuaternions(sg.q0, sg.q1, k); T.a = sg.a0 + (sg.a1 - sg.a0) * clamp01(x / 0.42)
          } else if (sg.kind === 'leave') {
            const k = smoother(x)
            T.p.lerpVectors(sg.p0, sg.p1, k); T.q.slerpQuaternions(sg.q0, sg.q1, k); T.a = sg.a0 * (1 - smoother(x / 0.7))
          } else if (sg.kind === 'fade') {
            T.a = sg.a0 + (sg.a1 - sg.a0) * smoother(x)
          } else {
            const k = smoother(x)
            T.p.lerpVectors(sg.p0, sg.p1, k); T.q.slerpQuaternions(sg.q0, sg.q1, k)
            if (sg.lift) T.p.z += sg.lift * Math.sin(Math.PI * k)
            if (sg.spin) T.q.multiply(spinQ.setFromAxisAngle(Y, SWING * sg.spin * Math.sin(Math.PI * k)))
            T.a = sg.a0 + (sg.a1 - sg.a0) * clamp01(x / 0.4)
          }
        } else moving = true
      }
      const step = dt / 0.9
      if (T.dim !== T.dimT) { T.dim += Math.sign(T.dimT - T.dim) * Math.min(Math.abs(T.dimT - T.dim), step); moving = true }
      if (T.grey !== T.greyT) { T.grey += Math.sign(T.greyT - T.grey) * Math.min(Math.abs(T.greyT - T.grey), step); moving = true }
      T.mesh.visible = T.a > 0.002
      if (T.mesh.visible) {
        T.mesh.position.copy(T.p); T.mesh.quaternion.copy(T.q)
        T.u.uAlpha.value = T.a; T.u.uDim.value = T.dim; T.u.uGrey.value = T.grey
      }
    }
    if (flat !== flatT) { flat += Math.sign(flatT - flat) * Math.min(Math.abs(flatT - flat), dt / 1.4); moving = true }
  }

  return {
    group,
    // true while tiles fly, and (for the tools that wait on a settled world) while the photos of a shown board load
    api: { busy: () => s.step > 0 && (moving || s.fresh || !!held || (pending > 0 && performance.now() < readyBy) || uploads.length > 0 || tiles.some((T) => T.next)) },
    update(t, camPos) {
      if (!layer) {
        layer = layerOf(group)
        if (!layer) return
        layer.scene.add(root)
      }
      const dt = last == null ? 0 : Math.min(0.1, Math.max(0, t - last)); last = t
      // a photo that has arrived takes its tile once the GPU has it: one upload a frame
      if (uploads.length) layer.upload(uploads.shift())
      else {
        for (const T of tiles) if (T.next) { T.u.uPhoto.value = T.next.tex; setFraming(T, T.next.im); T.next.im.close?.(); T.next = null; T.init?.dispose(); T.init = null }   // its initial has done its part
        if (warmed < 2 && (warmed === 0 || pending === 0)) { warmed = pending === 0 ? 2 : 1; layer.warm() }
      }
      group.getWorldPosition(origin)
      // the camera jumped since the last frame (a direct entry, not a pan or a flight setting out)
      const jumped = !!camPos && camKnown && camPos.distanceToSquared(camWas) > 1
      if (camPos) { camWas.copy(camPos); camKnown = true }
      // a wait under way and the camera has jumped to the board: the tiles go now
      if (jumped && t < waitUntil && s.step > 0 && !s.fresh) { waitUntil = -Infinity; go(s.step, t) }
      if (s.fresh) {
        s.fresh = false
        // back from the parted board (the slide after, left by a back-step): the tiles close only once the camera
        // has come back out through them, so the way back is the way in, reversed
        const parted = cur && model.states[curK]?.part && s.step > 0 && !model.states[Math.min(s.step, model.states.length) - 1]?.part
        if (parted && camPos && camPos.z - origin.z < o.passed) held = { step: s.step, by: t + 4 }
        else {
          held = null
          const k = Math.min(s.step, model.states.length)
          const seen = tiles.some((T) => T.a > 0.001)
          if (k <= 0 && cur && seen) lastShown = curK + 1   // (hidden in the wait, before anything showed: not a stand)
          const wait = arriveWait({ arrive: o.arrive, running: ran, hidden: !cur && !seen, to: k, lastShown, jumped })
          curK = k - 1; go(s.step, t, wait)
        }
        if (s.step > 0 && !shownOnce) { shownOnce = true; readyBy = performance.now() + 8000 }
      }
      if (held && (t >= held.by || !camPos || camPos.z - origin.z >= o.passed)) { curK = Math.min(held.step, model.states.length) - 1; go(held.step, t); held = null }
      ran = true
      animate(t, dt)
      const near = !camPos || camPos.distanceToSquared(origin) < far2
      root.visible = near && tiles.some((T) => T.mesh.visible)
      if (root.visible) {
        group.updateWorldMatrix(true, false)
        root.matrix.copy(group.matrixWorld); root.matrixWorldNeedsUpdate = true
        const w = 2 * Math.PI / (o.swayPeriod || 26)
        swayG.rotation.set((o.tilt[0] + o.sway[0] * Math.sin(w * t)) * D2R * flat, (o.tilt[1] + o.sway[1] * Math.sin(w * t + 1.1)) * D2R * flat, 0)
      }
      layer.frame()
    },
    dispose() {
      disposed = true; stopLoads(); s.off()
      root.removeFromParent()
      geo.dispose()
      for (const T of tiles) T.mesh.material.dispose()
      for (const tx of textures) tx.dispose()
      layer?.release(); layer = null
    },
  }
}

// ---- a photograph -------------------------------------------------------------------------------
function buildPanel(o, ctx) {
  o = panelFields(o, SHARP)   // every number and list a frame reads whole, `fit` read as object-position (fields.js)
  const group = new Group(); group.position.set(o.pos?.[0] || 0, o.pos?.[1] || 0, o.pos?.[2] || 0)
  const mat = panelMaterial(), u = mat.uniforms
  u.uSize.value.set(o.width, o.height); u.uRadius.value = o.radius; u.uSharp.value = o.sharp
  const mesh = new Mesh(new PlaneGeometry(o.width, o.height), mat); mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.frustumCulled = false
  let tex = null, disposed = false, loaded = false, failed = false, uploaded = false
  const stopLoad = whenQuiet(async () => {
    try {
      const im = await loadPicture(o.src, ctx)
      if (disposed) { im.close?.(); return }
      tex = pictureTexture(im, ctx)
      u.uPhoto.value = tex
      // object-fit: cover in the frame, at `fit`
      const [iw, ih] = sizeOf(im), k = Math.max(o.width / iw, o.height / ih), w = iw * k / o.width, h = ih * k / o.height
      u.uFit.value.set(w, h); u.uFitOff.value.set((1 - w) * o.fitAt[0], (1 - h) * o.fitAt[1])
      loaded = true
    } catch (err) { failed = true; console.warn(`photo-panel: ${o.src} could not be loaded —`, err?.message || err) }
  })
  const s = stepper(o.name)
  let layer = null, last = null, want = 0, show = 0, t0 = null, offAt = null, readyBy = Infinity
  const far2 = (o.far || 90) ** 2, origin = new Vector3()
  return {
    group,
    api: { busy: () => s.fresh || (s.step > 0 ? show < 1 && !failed && performance.now() < readyBy : show > 0) },
    update(t, camPos) {
      if (!layer) { layer = layerOf(group); if (!layer) return; layer.scene.add(mesh) }
      const dt = last == null ? 0 : Math.min(0.1, Math.max(0, t - last)); last = t
      if (loaded && !uploaded) { uploaded = true; layer.upload(tex); layer.warm() }
      if (s.fresh) {
        s.fresh = false; want = s.step > 0 ? 1 : 0
        if (want) { if (show <= 0.001) t0 = t; readyBy = performance.now() + 8000 }
      }
      // it comes in a moment after its step (the board has to give way first), and only once the photo is here
      const since = t0 == null ? 0 : t - t0
      if (want && loaded && since >= o.wait) show = Math.min(1, show + dt / o.fade)
      group.getWorldPosition(origin)
      // let go once the camera has drawn back from it (or after `linger` s where the camera stays): it is still there,
      // smaller and smaller, as the way in is flown back
      if (!want && show > 0) {
        if (offAt == null) offAt = t
        if (!camPos || camPos.distanceTo(origin) > o.leave || t - offAt > o.linger) show = Math.max(0, show - dt / Math.min(0.6, o.fade))
      } else offAt = null
      mesh.visible = show > 0.002 && loaded && (!camPos || camPos.distanceToSquared(origin) < far2)
      if (mesh.visible) {
        group.updateWorldMatrix(true, false); mesh.matrix.copy(group.matrixWorld); mesh.matrixWorldNeedsUpdate = true
        u.uAlpha.value = smoother(show)
        // <SlowDrift>: a push toward a point that comes to rest, then a drift on two slow eases
        const tt = since - o.wait - o.delay
        u.uKen.value.set(1 + o.push * EASE(tt / o.pushOver), o.origin[0], o.origin[1], 0)
        const late = tt - o.pushOver
        u.uDrift.value.set(1 + o.breathe[0] * alternate(late, o.breathe[1]), o.slide[0] * alternate(late, o.slide[2]), o.slide[1] * alternate(late, o.slide[2]), 0)
      }
      layer.frame()
    },
    dispose() {
      disposed = true; stopLoad(); s.off()
      mesh.removeFromParent(); mesh.geometry.dispose(); mat.dispose(); tex?.dispose()
      layer?.release(); layer = null
    },
  }
}

// install(registerBuilder, { boards?: { <name>: { tiles, open, openFrom, states, photos } }, tiles?, … })
export function install(registerBuilder, options = {}) {
  OPTIONS = options || {}
  registerBuilder('hex-board', buildBoard, { fields: ['pos', 'name'] })
  registerBuilder('photo-panel', buildPanel, { fields: ['pos', 'name', 'src'] })
}
