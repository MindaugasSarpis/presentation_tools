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
// from the stage's overlay scene, which the stage then draws straight onto it.
//
//   const layer = layerOf(group)        once `group` is in the world's scene (a builder's first update); null until then
//   layer.scene.add(object)             what to draw; object.visible says whether it shows
//   layer.frame()                       each frame, after the visibilities are set
//   layer.upload(texture)               upload a texture now (ahead of the frame that first shows it)
//   layer.warm()                        draw everything once, hidden, so programs compile and buffers upload
//   layer.release()                     a builder's dispose
//
// What it reads of the stage beyond the builder contract: the handle Stage.vue leaves on its canvas
// (`canvas.__space`: scene, overlay, composer, renderer, tier, post), as <StageTakeover> does, and the stage's
// paper-grain element beside the canvas (frame()). The engine has no hook for either; a `ctx.layer('picture')`
// of its own would replace this file's lookups.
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

class Layer {
  constructor(world, h) {
    this.world = world; this.h = h
    this.renderer = h.renderer
    this.camera = h.composer.passes[0].camera
    this.scene = new Scene()
    this.users = 0
    const samples = Math.min(this.renderer.capabilities.maxSamples || 0, SAMPLES[h.tier] ?? 4)
    this.target = new WebGLRenderTarget(4, 4, { samples, depthBuffer: true, type: UnsignedByteType, minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false })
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
    h.overlay.add(this.direct)
    this.drawn = 0; this.quiet = false; this.warned = false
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
    // the stage's paper grain is a DOM layer over its whole canvas (Stage.vue `.grain`, 5 % of a noise tile times
    // the slide's `ambient`): about a level of noise on everything under it, a face included. While a picture
    // shows, it rests
    if (on !== this.quiet) {
      this.quiet = on
      const g = this.renderer.domElement.parentElement?.querySelector(':scope > .grain')
      if (g) { g.style.transition = 'opacity 0.4s linear'; g.style.opacity = on ? '0' : '' }
      // the scrim is the deck's own (a slide's `dim`), and it lies over the pictures too: say so, once
      if (on && !this.warned) setTimeout(() => {
        const sc = this.renderer.domElement.parentElement?.querySelector(':scope > .scrim')
        const o = sc ? Number(getComputedStyle(sc).opacity) : 0
        if (this.quiet && o > 0.02 && !this.warned) { this.warned = true; console.warn(`hex-board: the stage's scrim lies over this slide's pictures at ${o.toFixed(2)}: give the slide \`space: { dim: 0 }\``) }
      }, 1500)
    }
    this.pass.enabled = on && post
    this.direct.visible = on && !post
    if (on && !post) { this.renderer.getDrawingBufferSize(size); this.resize(size.x, size.y); this.draw() }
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
    try { const g = this.renderer.domElement.parentElement?.querySelector(':scope > .grain'); if (g) g.style.opacity = '' } catch { /* the page is gone */ }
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
