// The picture layer: where hex-board draws photographs so that they stay the photographs.
//
// The stage's world goes through bloom, ACES tone mapping at the deck's exposure, a vignette and film grain. A
// portrait drawn there comes out with other colours, a haze over bright skin and darker toward the frame's
// corners. What must stay itself is drawn after all of that. The stage has such a place, its overlay
// (stage/overlay.js), but that one adds light to the world (a still's grains) and has no depth: tiles that
// pass one another, and a world of dust behind them, want a picture laid over the world, in order of depth.
//
// So the layer keeps a scene of its own. Each frame it is drawn with the world's camera into a multisampled
// target (its own depth buffer, antialiased edges, colours as written: display values, no conversion), and a
// last pass of the stage's composer lays that over the finished frame as a page lays an <img> over a canvas:
//
//   out = world × (1 − a) + picture        (the picture's colour premultiplied by its coverage a)
//
// A pixel a tile covers is the tile's own colour, whatever the world or its post-processing put there.
// With post-processing off (?stage-post=off, the stage's light mode) the same target is laid over the screen
// from the stage's overlay scene, which the stage then draws straight onto it. Either way the layer's scene is drawn
// once a frame, as the frame is drawn (the pass's render, or the overlay mesh's onBeforeRender), whichever of its
// users last set what it shows: never once per user.
//
//   const layer = layerOf(group)        once `group` is in the world's scene (a builder's first update); null until then
//   layer.scene.add(object)             what to draw; object.visible says whether it shows
//   layer.frame()                       each frame, after the visibilities are set (any number of users: it draws once)
//   layer.upload(texture)               upload a texture now (ahead of the frame that first shows it)
//   layer.warm()                        draw everything once, hidden, so programs compile and buffers upload
//   layer.release()                     a builder's dispose
//
// What it reads of the stage beyond the builder contract: the handle Stage.vue leaves on its canvas
// (`canvas.__space`: scene, overlay, composer, renderer, tier, post), as <StageTakeover> does, and the stage's
// paper-grain element beside the canvas (rest()), with the marks that say the world is not what shows:
// html[data-stage-layer] (stage/fallback.js), the stage's [data-space-paused] (space.js setPaused) and the
// `slidev-stage:fallback` event. The engine has no hook for any of them; a `ctx.layer('picture')` of its own would
// replace this file's lookups.
import { Scene, WebGLRenderTarget, ShaderMaterial, UnsignedByteType, LinearFilter, NoColorSpace, Color, Mesh, PlaneGeometry, CustomBlending, OneFactor, OneMinusSrcAlphaFactor, Vector2 } from 'three'
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'

const layers = new WeakMap()   // the world's scene → its layer
const SAMPLES = [4, 4, 2, 2]   // by the stage's tier

const VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`
const OVER = /* glsl */ `
uniform sampler2D tDiffuse, tPic; varying vec2 vUv;
void main() { vec4 p = texture2D(tPic, vUv); gl_FragColor = vec4(texture2D(tDiffuse, vUv).rgb * (1.0 - p.a) + p.rgb, 1.0); }`
const DIRECT = /* glsl */ `
uniform sampler2D tPic; varying vec2 vUv;
void main() { gl_FragColor = texture2D(tPic, vUv); }`

const keep = new Color(), size = new Vector2()

class PicturePass extends Pass {
  constructor(layer) {
    super()
    this.layer = layer
    this.quad = new FullScreenQuad(new ShaderMaterial({ vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`, fragmentShader: OVER, uniforms: { tDiffuse: { value: null }, tPic: { value: null } }, depthTest: false, depthWrite: false, toneMapped: false }))
  }
  setSize(w, h) { this.layer.resize(w, h) }
  render(renderer, writeBuffer, readBuffer) {
    this.layer.draw(renderer)
    const u = this.quad.material.uniforms
    u.tDiffuse.value = readBuffer.texture; u.tPic.value = this.layer.target.texture
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer)
    this.quad.render(renderer)
  }
  dispose() { this.quad.material.dispose(); this.quad.dispose() }
}

// (exported for the tests: a builder takes its layer from layerOf)
export class Layer {
  constructor(world, h) {
    this.world = world; this.h = h
    this.renderer = h.renderer
    this.camera = h.composer.passes[0].camera
    this.scene = new Scene()
    this.users = 0
    const samples = Math.min(this.renderer.capabilities.maxSamples || 0, SAMPLES[h.tier] ?? 4)
    // (its depth is for the tiles' order within the frame only: not resolved out of the samples, never read)
    this.target = new WebGLRenderTarget(4, 4, { samples, depthBuffer: true, resolveDepthBuffer: false, type: UnsignedByteType, minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false })
    this.target.texture.colorSpace = NoColorSpace
    this.samples = samples
    this.pass = new PicturePass(this); this.pass.enabled = false
    h.composer.addPass(this.pass)
    // post off: the same picture, laid over the screen by the stage's own direct draw of its overlay
    this.direct = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
      vertexShader: VERT, fragmentShader: DIRECT, uniforms: { tPic: { value: this.target.texture } }, toneMapped: false,
      depthTest: false, depthWrite: false, transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor,
    }))
    this.direct.frustumCulled = false; this.direct.visible = false; this.direct.renderOrder = 1e6
    // drawn as the stage draws its overlay onto the screen, once a frame, after every user has had its update
    // (three keeps the outer render's state across a render nested here, as its Reflector does)
    this.direct.onBeforeRender = (renderer) => { renderer.getDrawingBufferSize(size); this.resize(size.x, size.y); this.draw(renderer) }
    h.overlay.add(this.direct)
    this.drawn = 0; this.quiet = false; this.warned = false; this.seen = 0; this.watch = 0
    this.watchWorld()
  }
  // The world is not what shows (a plate or a still stands in, the world is paused: the stage's watchdog, a lost
  // context, recorded mode), or the stage says it fell back: the pictures are not drawn, and the grain comes back.
  // Kept by observers and an event, never read in a frame
  watchWorld() {
    if (typeof document === 'undefined') return
    const html = document.documentElement, stage = this.renderer.domElement.parentElement
    const look = () => {
      const l = html.dataset.stageLayer
      this.away = (l != null && l !== 'world' && l !== 'world-floor') || stage?.dataset.spacePaused === '1'
      if (this.away) this.rest(false)
    }
    this.onFallback = () => this.rest(false)
    try {
      this.marks = new MutationObserver(look)
      this.marks.observe(html, { attributes: true, attributeFilter: ['data-stage-layer'] })
      if (stage) this.marks.observe(stage, { attributes: true, attributeFilter: ['data-space-paused'] })
      window.addEventListener('slidev-stage:fallback', this.onFallback)
    } catch { /* no DOM to watch */ }
    look()
  }
  grain() { try { return this.renderer.domElement.parentElement?.querySelector(':scope > .grain') || null } catch { return null } }
  // the stage's paper grain is a DOM layer over its whole canvas (Stage.vue `.grain`, 5 % of a noise tile times the
  // slide's `ambient`): about a level of noise on everything under it, a face included. While a picture shows, it
  // rests; it is given back (its inline styles gone, as the stage left it) when none shows, when the layer is
  // released, when the world stops showing, and when no frame has asked for the pictures for 1.5 s (a paused world
  // runs no frames: nothing else would bring it back)
  rest(on, { now = false } = {}) {
    if (on === this.quiet && !now) return
    this.quiet = on
    clearInterval(this.watch); this.watch = 0
    clearTimeout(this.settle)
    const g = this.grain()
    if (on) {
      if (g) { g.style.transition = 'opacity 0.4s linear'; g.style.opacity = '0' }
      this.watch = setInterval(() => { if (performance.now() - this.seen > 1500) this.rest(false) }, 500)
    } else if (g) {
      if (now) { g.style.removeProperty('transition'); g.style.removeProperty('opacity') }
      else {
        g.style.opacity = ''
        this.settle = setTimeout(() => { if (!this.quiet) g.style.removeProperty('transition') }, 450)
      }
    }
  }
  get shows() { return this.scene.children.some((o) => o.visible) }
  resize(w, h) { w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h)); if (this.target.width !== w || this.target.height !== h) this.target.setSize(w, h) }
  // the layer's scene into its target, with the world's camera as it stands for this frame
  draw(renderer = this.renderer) {
    const was = renderer.getRenderTarget(), auto = renderer.autoClear, alpha = renderer.getClearAlpha()
    renderer.getClearColor(keep)
    renderer.setRenderTarget(this.target)
    renderer.setClearColor(0x000000, 0)
    renderer.autoClear = true
    renderer.render(this.scene, this.camera)
    renderer.setClearColor(keep, alpha)
    renderer.autoClear = auto
    renderer.setRenderTarget(was)
    this.drawn++
  }
  frame() {
    const on = this.shows, post = this.h.post !== false
    this.seen = performance.now()
    if (on && !this.away) {
      if (!this.quiet) this.rest(true)
    } else if (this.quiet) this.rest(false)
    if (on && !this.warned && !this.warnAt) {
      // the scrim is the deck's own (a slide's `dim`), and it lies over the pictures too: say so, once
      this.warnAt = setTimeout(() => {
        this.warnAt = 0
        const sc = this.renderer.domElement.parentElement?.querySelector(':scope > .scrim')
        const o = sc ? Number(getComputedStyle(sc).opacity) : 0
        if (this.quiet && o > 0.02 && !this.warned) { this.warned = true; console.warn(`hex-board: the stage's scrim lies over this slide's pictures at ${o.toFixed(2)}: give the slide \`space: { dim: 0 }\``) }
      }, 1500)
    }
    // drawn when the frame is: the pass (post on) or the overlay mesh (post off), each once a frame
    this.pass.enabled = on && post
    this.direct.visible = on && !post
  }
  upload(texture) { try { this.renderer.initTexture(texture) } catch { /* drawn when first shown */ } }
  warm() {
    // every object once, whatever its visibility (their own alpha is 0 while hidden): programs and buffers
    const hidden = []
    this.scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true } })
    try { this.draw() } catch { /* a lost context: the stage rebuilds */ }
    for (const o of hidden) o.visible = false
  }
  release() {
    if (--this.users > 0) return
    try { this.rest(false, { now: true }) } catch { /* the page is gone */ }
    clearTimeout(this.warnAt)
    try { this.marks?.disconnect(); window.removeEventListener('slidev-stage:fallback', this.onFallback) } catch { /* no DOM */ }
    try { this.h.composer.removePass(this.pass) } catch { /* the composer is gone with its world */ }
    this.pass.dispose()
    this.h.overlay.remove(this.direct); this.direct.geometry.dispose(); this.direct.material.dispose()
    this.target.dispose()
    layers.delete(this.world)
  }
}

// the handle of the world `group` is in: the stage's canvas whose scene is the group's root
function handleOf(root) {
  if (typeof document === 'undefined') return null
  for (const c of document.querySelectorAll('canvas')) { const h = c.__space; if (h?.scene === root && h.composer?.passes?.[0]?.camera && h.renderer && h.overlay) return h }
  return null
}

export function layerOf(group) {
  let root = group
  while (root.parent) root = root.parent
  if (!root.isScene) return null
  let layer = layers.get(root)
  if (!layer) {
    const h = handleOf(root)
    if (!h) return null
    layer = new Layer(root, h); layers.set(root, layer)
  }
  layer.users++
  return layer
}

// what a picture's material shares: drawn as written (display values), premultiplied by its coverage
export const PICTURE_BLEND = { transparent: true, depthTest: true, depthWrite: true, toneMapped: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor }
