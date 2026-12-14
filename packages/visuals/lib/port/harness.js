// The page side of the core port (scripts/scienced-port.mjs drives it with Playwright).
//
// It mounts a scene core (a talk's framework-free 3D explainer) in a 16:9 box, seeds Math.random, drives
// the core's story clock through its capture hook in fixed ticks, lets the driver photograph the core's
// own frame at each story moment, and asks the visual's port recipe (<id>/scienced-port.js) for the
// glTF-native picture of the same moment. At the end it exports one glb with three's GLTFExporter:
// the static parts once, each moment's dynamic parts as a group the manifest's `show` toggles.
import * as THREE from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import * as kit from './kit.js'

const DT = 1 / 60

function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// WebP through the exporter, which calls canvas.toBlob(cb, type) without a quality: lossless (quality 1
// in Chromium) up to 512 x 512, where the textures are pixel-exact (a frame of a pixel chip, tiles),
// else webpQuality.
let webpQuality = 0.9
const toBlob = HTMLCanvasElement.prototype.toBlob
HTMLCanvasElement.prototype.toBlob = function (cb, type, q) {
  if (type === 'image/webp' && q === undefined) q = this.width * this.height <= 512 * 512 ? 1 : webpQuality
  return toBlob.call(this, cb, type, q)
}

// The core's story draws from Math.random; so does three (an id for every object it makes). The core
// gets its own seeded stream, and everything the harness and the recipes do runs on another, so the
// story does not depend on how many objects a recipe makes.
let coreRandom = null
const ownRandom = mulberry32(0x5eed)
function own(fn) {
  const saved = Math.random
  Math.random = ownRandom
  try { return fn() } finally { Math.random = saved }
}
async function ownAsync(fn) {
  const saved = Math.random
  Math.random = ownRandom
  try { return await fn() } finally { Math.random = saved }
}

const state = { core: null, cap: null, recipe: null, root: null, steps: [], clips: [], ctx: null }

window.H = {
  async init({ id, module, entry, recipe, seed = 1, width = 1600, height = 900, options = {} }) {
    coreRandom = mulberry32(seed)
    Math.random = coreRandom
    const box = document.getElementById('box')
    box.style.width = width + 'px'; box.style.height = height + 'px'
    const mod = await import(module)
    state.recipe = await import(recipe)
    const canvas = document.getElementById('cv')
    state.core = mod[entry](canvas, box, { sound: false, onLost: () => { window.__lost = true }, ...options })
    state.core.restart()
    state.cap = state.core.capture ?? canvas.__capture   // 1.0.0's hook: a handle on the canvas
    if (!state.cap) throw new Error(`${id}: the core has no capture hook`)
    state.ctx = { THREE, kit, id, width, height, scale: state.recipe.SCALE ?? 1 }
    return own(() => this._initStatic(id))
  },
  _initStatic(id) {
    state.root = new THREE.Scene()
    state.root.name = id
    const port = new THREE.Group()
    port.name = 'port'
    port.userData = { castShadow: false }
    state.root.add(port)
    state.port = port
    const stat = state.recipe.buildStatic(state.cap, state.ctx)
    stat.name = 'static'
    port.add(stat)
    return { t: state.cap.t }
  },
  // run the story to time t in fixed ticks (the last one partial)
  goto(t) {
    const cap = state.cap
    let n = 0
    while (cap.t < t - 1e-9) { cap.advance(Math.min(DT, t - cap.t)); n++ }
    return { t: cap.t, ticks: n }
  },
  renderOriginal() { state.cap.render(); return true },
  // the recipe's picture of this moment: a group (toggled), the camera, labels and clips
  captureStep(step) {
    const cap = state.cap, ctx = state.ctx
    cap.render()      // the core's camera and uniforms as they are drawn at this moment
    return own(() => this._captureStep(cap, ctx, step))
  },
  _captureStep(cap, ctx, step) {
    const r = state.recipe.buildStep(cap, step, ctx)
    const g = r.group
    g.name = `s_${kit.nodeId(step.id)}`
    state.port.add(g)
    const { position, target, fov } = r.camera
    const cam = new THREE.Object3D(); cam.name = `cam_${kit.nodeId(step.id)}`; cam.position.copy(position)
    const look = new THREE.Object3D(); look.name = `look_${kit.nodeId(step.id)}`; look.position.copy(target)
    state.port.add(cam, look)
    const toggles = [g.name]
    if (r.backdrop !== false) {
      const bd = kit.backdrop(`bg_${kit.nodeId(step.id)}`, position, target, r.backdropK ?? 1.75, r.backdropFade || {})
      state.port.add(bd)
      toggles.push(bd.name)
    }
    for (const c of r.clips || []) state.clips.push(c)
    const info = {
      id: step.id, t: cap.t, toggles, camera: { position: cam.name, target: look.name, fov: +fov.toFixed(2) },
      play: (r.clips || []).map((c) => c.name), labels: r.labels || [], stats: r.stats || {},
      cameraVec: { position: position.toArray().map((v) => +v.toFixed(4)), target: target.toArray().map((v) => +v.toFixed(4)) },
    }
    state.steps.push(info)
    return info
  },
  exportGlb() { return ownAsync(() => this._exportGlb()) },
  async _exportGlb() {
    const exporter = new GLTFExporter()
    const glb = await exporter.parseAsync(state.root, { binary: true, onlyVisible: false, animations: state.clips, maxTextureSize: 4096 })
    const bytes = new Uint8Array(glb)
    let s = ''
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000))
    return { glb: btoa(s), steps: state.steps }
  },
  setWebpQuality(q) { webpQuality = q },
}
window.__harnessReady = true
