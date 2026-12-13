// The grain helpers the library's builders share: a grain's place, twinkle and size
// (PLACE), the additive point material, and the kit's step bus under the names the
// talks' forms use. Lifted 2026-12-13 from talks/2026_12_21_LPPM/setup/kgrains.js
// @ bbc3b18 (lines 56-115; itself MasterTalk's kgrains.js @ 9ea9c10, Užsikrauk
// karjerai's grains.js of 26 Oct), unchanged but for this header and the imports.
import { stepOf as kitStepOf, hasStep, onStep } from 'slidev-addon-stage'
import { ShaderMaterial, AdditiveBlending } from 'three'

// the kit's step bus (slidev-addon-stage): a deck's `steps:` and <StageSteps> set it
export const state = { get: (name) => kitStepOf(name), has: (name) => hasStep(name) }
export const listen = onStep
export const stepOf = (name) => kitStepOf(name)

// A grain's twinkle, size from distance, and the engine's linear-light point.
export const PLACE = /* glsl */ `
uniform float uTime, uPixelRatio;
varying vec3 vColor; varying float vAlpha;
void place(vec3 p, float size, float alpha, vec3 color, float seed) {
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float tw = 0.86 + 0.14 * sin(uTime * (0.6 + seed * 1.2) + seed * 40.0);   // a slow, shallow twinkle: a stream encoder smears fast sparkle
  // capped, and faded out within a few units of the camera: a flight that passes through a
  // scattered form must not fill the frame with huge additive sprites (a flash, and a fill-rate spike)
  gl_PointSize = min(uPixelRatio * size * tw * (72.0 / max(-mv.z, 0.1)), 48.0 * uPixelRatio);
  vColor = color;
  vAlpha = alpha * tw * smoothstep(1.5, 5.0, -mv.z);
}
void hide() { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0; vColor = vec3(0.0); vAlpha = 0.0; }
float hash(float n) { return fract(sin(n * 12.9898 + 78.233) * 43758.5453); }
float ease(float x) { x = clamp(x, 0.0, 1.0); return x * x * x * (x * (x * 6.0 - 15.0) + 10.0); }
vec3 turnY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z); }
`
const FRAG = /* glsl */ `
varying vec3 vColor; varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = (1.0 - smoothstep(0.04, 0.5, d)) * vAlpha;
  gl_FragColor = vec4(pow(vColor * a, vec3(2.2)), 1.0);
}`

// `crisp` (Tokyo's, 14 Nov; MasterTalk Act 4 for the copied `pentaquark-cc`): a grain with an edge, not a soft disc
export function material(vertexShader, uniforms, { crisp = false } = {}) {
  return new ShaderMaterial({
    vertexShader, fragmentShader: crisp ? FRAG.replace('smoothstep(0.04, 0.5, d)', 'smoothstep(0.32, 0.5, d)') : FRAG, transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending,
    // uPixelRatio carries the frame scale (the buffer's height / 900; each builder returns it as
    // `frameScale`), so a grain is the same share of the picture at 1600×900 and on a phone
    uniforms: { uTime: { value: 0 }, uPixelRatio: { value: 1 }, ...uniforms },
  })
}
