// The overlay: what the stage draws after its post chain, on its one renderer (spec 6.2: no
// second context). The world goes through bloom, tone mapping and the finish (vignette, film
// grain); what is in the overlay does not. It is for a picture that has to stay itself in the
// world: <StageTakeover>'s grains, which from where they were made must be the still they take
// over from (MasterTalk, 3 Dec 2026: drawn in the scene, the world's bloom and vignette made the
// grains brighter and more saturated than the still, SSIM 0.53).
//
// An object in the overlay writes premultiplied light and its weight: rgb = light × w, a = w
// (additive, One/One, into a half-float target: blending into 32-bit float wants EXT_float_blend,
// which Apple GPUs and some integrated ones may not have, and without it the grains would vanish). The composite adds to each pixel of the world the
// grains' light divided by their weight where they overlap (a ≥ 1): the weighted mean of the
// grains over the pixel, so grains three spacings wide make the picture with no noise; where
// they are sparse (a < 1, the camera has moved) each adds its own light, as grains do.
//
//   new OverlayPass(scene, camera, { vignette })   the composer's last pass (after the finish);
//                    vignette: the finish's uVignette uniform, for an object that asks for it
//                    (overlayVignette, 0 … 1: the takeover's `turned: 'cloud'` once off its pose)
//   .active          something in the overlay shows (the composer skips the pass otherwise:
//                    no cost on a slide without one)
//   .drawDirect(r)   post off (light mode, ?stage-post=off): the overlay straight onto the
//                    screen after the scene; overlayDirect.value is 1 meanwhile, and a material
//                    then writes its light divided by its expected weight (no target to divide in)
import { WebGLRenderTarget, ShaderMaterial, Color, HalfFloatType } from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

// 1 while the overlay is drawn straight onto the screen (a material's uniform: share this object)
export const overlayDirect = { value: 0 };
// the weight under which a pixel is no longer a mean but its grains' own light (1: the mean
// wherever grains cover a pixel once). An object may lower it while it shows (the takeover, once
// the camera has left its pose: the gaps its depth opens between grains read as specks at 1)
export const overlayFloor = { value: 1 };
// how much of the finish's vignette the overlay's light takes (0: none, the still's own light; 1: as
// the world's). An object may raise it while it shows (the takeover's 'cloud', with its turn)
export const overlayVignette = { value: 0 };

const COMPOSITE = {
  vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse, tAcc; uniform float uFloor, uVignette, uVigAmt; varying vec2 vUv;
void main() {
  vec3 w = texture2D(tDiffuse, vUv).rgb;
  vec4 a = texture2D(tAcc, vUv);
  vec2 d = vUv - 0.5;
  float v = 1.0 - uVignette * smoothstep(0.15, 0.75, dot(d, d) * 2.0);   // the finish's (space.js FinishShader)
  gl_FragColor = vec4(w + a.rgb / max(a.a, uFloor) * mix(1.0, v, uVigAmt), 1.0);
}`,
};

const keep = new Color();
export class OverlayPass extends Pass {
  constructor(scene, camera, opts = {}) {
    super();
    this.scene = scene;
    this.camera = camera;
    const vignette = (opts && typeof opts === 'object' && opts.vignette) || { value: 0 };
    // half-float whatever the stage's own targets are (see above)
    this.acc = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
    this.quad = new FullScreenQuad(new ShaderMaterial({ ...COMPOSITE, uniforms: { tDiffuse: { value: null }, tAcc: { value: null }, uFloor: overlayFloor, uVignette: vignette, uVigAmt: overlayVignette }, depthTest: false, depthWrite: false }));
  }
  get active() { return this.scene.children.some((o) => o.visible); }
  setSize(w, h) { this.acc.setSize(w, h); }
  render(renderer, writeBuffer, readBuffer) {
    renderer.getClearColor(keep);
    const alpha = renderer.getClearAlpha(), auto = renderer.autoClear;
    renderer.setRenderTarget(this.acc);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, false, false);
    renderer.autoClear = false;
    renderer.render(this.scene, this.camera);
    renderer.setClearColor(keep, alpha);
    const u = this.quad.material.uniforms;
    u.tDiffuse.value = readBuffer.texture; u.tAcc.value = this.acc.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
    renderer.autoClear = auto;
  }
  drawDirect(renderer) {
    if (!this.active) return;
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    overlayDirect.value = 1;
    renderer.setRenderTarget(null);
    renderer.render(this.scene, this.camera);
    overlayDirect.value = 0;
    renderer.autoClear = auto;
  }
  dispose() { this.acc.dispose(); this.quad.material.dispose(); this.quad.dispose(); }
}
