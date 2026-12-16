// Picture layers: what the stage draws after its whole post chain, for pictures that must keep their own colours
// (a photograph, a portrait on a tile, a chart). The world goes through bloom, ACES tone mapping, the vignette and
// film grain; a face drawn there comes out with other colours, a haze over bright skin and darker toward the frame's
// corners. The overlay (stage/overlay.js) adds light to the world and has no depth; a picture layer is laid over the
// finished frame as a page lays an <img> over a canvas, with a depth buffer of its own for things that pass one another:
//
//   out = world × (1 − a) + picture        (the picture's colour premultiplied by its coverage a: PICTURE_BLEND)
//
// A builder takes one from its ctx (any number of builders share a name; one layer per name):
//
//   const L = ctx.layer('picture', { samples })   samples: the multisampling (default by tier, LAYER_SAMPLES)
//   L.scene        what to draw; object.visible says whether it shows
//   L.camera       the world's camera
//   L.frame()      in update(), each frame the layer should draw: it draws once a frame, whoever asked; a frame
//                  where no user asks (or nothing in it is visible) draws nothing and costs nothing
//   L.upload(tex)  upload a texture now (ahead of the frame that first shows it)
//   L.warm()       draw everything once, hidden or not, so programs compile and buffers upload
//   L.away         true while the world is not what shows (paused: a covering clip, a rest, a hidden tab; a plate,
//                  a still or the fallback stands in)
//   L.on('away', fn) → off()    fn(away) on each change
//   L.release()    in the builder's dispose (once per ctx.layer() call; the last one removes the layer)
//
// With post-processing on, each layer is a pass at the end of the composer (after the finish and the overlay, kept
// last); off (`?stage-post=off`, light mode) it is laid over the screen after the scene and the overlay. While a
// picture shows, the engine says so (onShows, Stage.vue's `picture` event) and the stage's paper grain, a DOM layer
// over the whole canvas, fades out: a level of noise on a face otherwise. From visuals' hex-board/layer.js
// (visuals-v0.9.0), which did all this against the stage's internals (canvas.__space, MutationObservers, inline
// styles on .grain).
import { Scene, WebGLRenderTarget, ShaderMaterial, UnsignedByteType, LinearFilter, NoColorSpace, Color, CustomBlending, OneFactor, OneMinusSrcAlphaFactor, Vector2 } from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

export const LAYER_SAMPLES = [4, 4, 2, 2];   // by the stage's tier

// what a picture's material shares: drawn as written (display values), premultiplied by its coverage
export const PICTURE_BLEND = { transparent: true, depthTest: true, depthWrite: true, toneMapped: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor };

const QUAD_VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const OVER = /* glsl */ `
uniform sampler2D tDiffuse, tPic; varying vec2 vUv;
void main() { vec4 p = texture2D(tPic, vUv); gl_FragColor = vec4(texture2D(tDiffuse, vUv).rgb * (1.0 - p.a) + p.rgb, 1.0); }`;
const DIRECT = /* glsl */ `
uniform sampler2D tPic; varying vec2 vUv;
void main() { gl_FragColor = texture2D(tPic, vUv); }`;

const keep = new Color(), size = new Vector2();

class PicturePass extends Pass {
  constructor(layer) {
    super();
    this.isPictureLayer = true;
    this.layer = layer;
    this.enabled = false;
    this.quad = new FullScreenQuad(new ShaderMaterial({ vertexShader: QUAD_VERT, fragmentShader: OVER, uniforms: { tDiffuse: { value: null }, tPic: { value: null } }, depthTest: false, depthWrite: false, toneMapped: false }));
  }
  setSize(w, h) { this.layer.resize(w, h); }
  render(renderer, writeBuffer, readBuffer) {
    this.layer.draw(renderer);
    const u = this.quad.material.uniforms;
    u.tDiffuse.value = readBuffer.texture; u.tPic.value = this.layer.target.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }
  dispose() { this.quad.material.dispose(); this.quad.dispose(); }
}

class Layer {
  constructor(name, { renderer, camera, samples }) {
    this.name = name; this.renderer = renderer; this.camera = camera;
    this.scene = new Scene();
    this.users = 0; this.asked = false; this.on = false; this.direct = false;
    this.samples = samples;
    // (its depth is for the pictures' order within the frame only: not resolved out of the samples, never read)
    this.target = new WebGLRenderTarget(4, 4, { samples, depthBuffer: true, resolveDepthBuffer: false, type: UnsignedByteType, minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false });
    this.target.texture.colorSpace = NoColorSpace;
    this.pass = new PicturePass(this);
    // post off: the target laid over the screen, premultiplied
    this.overScreen = new FullScreenQuad(new ShaderMaterial({ ...PICTURE_BLEND, vertexShader: QUAD_VERT, fragmentShader: DIRECT, uniforms: { tPic: { value: this.target.texture } }, depthTest: false, depthWrite: false }));
  }
  get shows() { return this.scene.children.some((o) => o.visible); }
  resize(w, h) { w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h)); if (this.target.width !== w || this.target.height !== h) this.target.setSize(w, h); }
  // the layer's scene into its target, with the world's camera as it stands for this frame
  draw(renderer = this.renderer) {
    const was = renderer.getRenderTarget(), auto = renderer.autoClear, alpha = renderer.getClearAlpha();
    renderer.getClearColor(keep);
    renderer.setRenderTarget(this.target);
    renderer.setClearColor(0x000000, 0);
    renderer.autoClear = true;
    renderer.render(this.scene, this.camera);
    renderer.setClearColor(keep, alpha);
    renderer.autoClear = auto;
    renderer.setRenderTarget(was);
  }
  dispose() {
    this.pass.dispose();
    this.overScreen.material.dispose(); this.overScreen.dispose();
    this.target.dispose();
  }
}

// renderer, camera: the world's; tier: the stage's (the samples); onShows(bool): a picture shows over a world that
// shows, or no longer (said once each way)
export function createLayers({ renderer, camera, tier = 0, onShows } = {}) {
  const layers = new Map();   // name → Layer, in the order they were made
  let composer = null, paused = false, marked = false, shown = false, disposed = false;
  const listeners = new Set();   // [handle, fn]
  const away = () => paused || marked;
  const say = (on) => { if (on === shown) return; shown = on; try { onShows?.(on); } catch { /* the stage's */ } };
  const tellAway = (was) => {
    const now = away();
    if (now === was) return;
    if (now) say(false);
    for (const [, fn] of listeners) { try { fn(now); } catch { /* a builder's */ } }
  };
  // the layers' passes after everything else the composer has, in the order they were made
  const keepLast = () => {
    if (!composer) return;
    const mine = [...layers.values()].map((l) => l.pass);
    const rest = composer.passes.filter((p) => !mine.includes(p));
    composer.passes.length = 0;
    composer.passes.push(...rest, ...mine.filter((p) => p.attached));
  };
  const attachPass = (l) => {
    if (!composer || l.pass.attached) return;
    composer.addPass(l.pass);   // sizes it as the composer sizes its passes
    l.pass.attached = true;
  };
  const drop = (l) => {
    if (composer && l.pass.attached) { try { composer.removePass(l.pass); } catch { /* gone with its world */ } }
    l.pass.attached = false;
    l.dispose();
    layers.delete(l.name);
  };
  function get(name = 'picture', opts = {}) {
    name = String(name);
    let l = layers.get(name);
    if (!l) {
      const want = Number.isFinite(opts?.samples) ? Math.max(0, Math.round(opts.samples)) : (LAYER_SAMPLES[tier] ?? 4);
      l = new Layer(name, { renderer, camera, samples: Math.min(renderer?.capabilities?.maxSamples || 0, want) });
      layers.set(name, l);
      attachPass(l);
      keepLast();
    }
    l.users++;
    let held = true;
    const handle = {
      get name() { return name; },
      get scene() { return l.scene; },
      get camera() { return camera; },
      get samples() { return l.samples; },
      get target() { return l.target; },
      get away() { return away(); },
      frame() { if (held) l.asked = true; },
      upload(texture) { try { renderer.initTexture(texture); } catch { /* drawn when first shown */ } },
      warm() {
        // every object once, whatever its visibility: programs and buffers
        const hidden = [];
        l.scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
        try { l.draw(); } catch { /* a lost context: the stage rebuilds */ }
        for (const o of hidden) o.visible = false;
      },
      on(kind, fn) {
        if (kind !== 'away' || typeof fn !== 'function') return () => {};
        const entry = [handle, fn];
        listeners.add(entry);
        return () => listeners.delete(entry);
      },
      release() {
        if (!held) return;
        held = false;
        for (const e of [...listeners]) if (e[0] === handle) listeners.delete(e);
        if (--l.users > 0 || disposed) return;
        drop(l);
        if (![...layers.values()].some((x) => x.on)) say(false);
      },
    };
    return handle;
  }
  return {
    get,
    get names() { return [...layers.keys()]; },
    get away() { return away(); },
    get shows() { return shown; },
    // the composer, once the engine has made it: the passes of the layers made before it
    attach(c) { composer = c; for (const l of layers.values()) attachPass(l); keepLast(); },
    // after the builders' updates, before the frame is drawn: what each layer draws this frame
    endFrame({ post = true } = {}) {
      if (composer && layers.size && !composer.passes.at(-1)?.isPictureLayer) keepLast();   // a pass added since: still last
      let any = false;
      for (const l of layers.values()) {
        l.on = l.asked && l.users > 0 && l.shows;
        l.pass.enabled = l.on && post;
        l.direct = l.on && !post;
        l.asked = false;
        if (l.on) any = true;
      }
      say(any && !away());
    },
    // post off: after the scene and the overlay, each layer that draws this frame laid over the screen
    drawDirect(r = renderer) {
      for (const l of layers.values()) {
        if (!l.direct) continue;
        r.getDrawingBufferSize(size); l.resize(size.x, size.y);
        l.draw(r);
        const auto = r.autoClear;
        r.autoClear = false;
        r.setRenderTarget(null);
        l.overScreen.render(r);
        r.autoClear = auto;
      }
    },
    setPaused(p) { const was = away(); paused = !!p; tellAway(was); },
    setAway(a) { const was = away(); marked = !!a; tellAway(was); },
    dispose() {
      disposed = true;
      for (const l of [...layers.values()]) drop(l);
      listeners.clear();
      say(false);
    },
  };
}
