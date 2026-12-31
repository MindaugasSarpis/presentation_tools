// spark: one thing as one dot (a collision, an event, a file): a white point with a soft glow, at a place a step,
// gliding from one to the next.
//
// Lifted 2026-12-31 from outreach_talks talks/2026_00_00_MasterTalk/setup/route.js @ d98d0a0 (`spark`: the one
// collision as one dot). The shaders are the talk's, but for a max() round the fragment's pow() base. Changed: the
// grains from the object's `seed`, a pin that follows the dot.
//
//   { type: spark, name, pos, steps: [null | { at: [x, y, z], from?: [x, y, z], glide?: s }, …], size?: 1, color?,
//     seed?: 3 }
// Step k on the object's `name` is `steps[k]` (the last entry for a larger k): null hides the dot; { at } stands it
// there, gliding from where it stood over `glide` s (2.5); a step with a `from` always plays its move from there,
// however the slide was reached. Reached by a jump of more than one step, or from hidden, it stands at once.
// The pin `at` follows the dot (<VisualPin of="<name>" anchor="at">).
import { Group, Color, Vector3, ShaderMaterial, AdditiveBlending } from 'three'
import { stepper } from 'slidev-addon-stage'
import meta from './visual.json'
import { withDefaults, sane } from '../lib/defaults.js'
import { pinEvents } from '../lib/pins.js'
import { seeded, at3, points, geometry } from '../lib/form.js'

export const VERSION = meta.version
const { type: _type, steps: _steps, ...DEFAULTS } = meta.object   // the places are a deck's own

const VERT = /* glsl */ `
attribute float aSeed;
uniform float uTime, uPixelRatio, uShow, uSize;
uniform vec3 uAt, uColor;
varying vec3 vColor; varying float vAlpha;
float hash(float n) { return fract(sin(n * 12.9898 + 78.233) * 43758.5453); }
void main() {
  float core = step(length(position), 0.0001);
  vec3 p = uAt + position * (1.0 + 0.2 * sin(uTime * 1.7 + aSeed * 6.0));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float pulse = 0.85 + 0.15 * sin(uTime * 2.4);
  gl_PointSize = min(uPixelRatio * uSize * (core > 0.5 ? 5.0 : 1.2) * (72.0 / max(-mv.z, 0.05)), 220.0 * uPixelRatio);
  vColor = uColor;
  vAlpha = uShow * (core > 0.5 ? pulse : 0.35 * (0.5 + 0.5 * hash(aSeed * 4.0)));
}`
const FRAG = /* glsl */ `
varying vec3 vColor; varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = (exp(-d * d * 28.0) + 0.25 * exp(-d * d * 6.0)) * vAlpha;
  gl_FragColor = vec4(pow(max(vColor * a, 0.0), vec3(2.2)), 1.0);
}`

// The object's steps made whole: [null | { at, from: [x, y, z] | null, glide }] (tests read it too).
export function stepsOf(o = {}) {
  const list = Array.isArray(o.steps) && o.steps.length ? o.steps : [null, { at: [0, 0, 0] }]
  return list.map((st) => (st && Array.isArray(st.at) ? { at: at3(st.at), from: Array.isArray(st.from) ? at3(st.from) : null, glide: Math.max(0.01, sane(st.glide, 2.5)) } : null))
}
// What a step change does: null (the dot goes), or { from, to, glide } given where it stands and how it shows.
export function move(st, { cur, show, jump }) {
  if (!st) return null
  return { to: st.at, from: st.from || (show > 0.05 ? cur : st.at), glide: st.from ? st.glide : jump || show < 0.05 ? 0.01 : st.glide }
}

function build(o = {}, ctx = {}) {
  const f = withDefaults(DEFAULTS, o)
  const name = o.name || meta.name
  const g = new Group(); g.position.set(...at3(o.pos))
  const mat = new ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uPixelRatio: { value: 1 }, uShow: { value: 0 }, uSize: { value: Math.max(0, sane(f.size, 1)) }, uAt: { value: new Vector3() }, uColor: { value: new Color(f.color || '#ffffff') } },
  })
  const u = mat.uniforms
  const n = 90, pos = new Float32Array(n * 3), sd = new Float32Array(n)
  const { random, gauss } = seeded(sane(f.seed, 3))
  for (let i = 1; i < n; i++) { pos.set([gauss() * 0.05, gauss() * 0.05, gauss() * 0.05], i * 3); sd[i] = random() }
  const form = points(geometry(n, { position: pos, aSeed: [sd, 1] }), mat)
  g.add(form)
  const steps = stepsOf(o)
  const of = (k) => steps[Math.max(0, Math.min(steps.length - 1, k | 0))]
  const s = stepper(name)
  let now = 0, show = 0, t0 = -1e9, glide = 0.01
  const from = new Vector3(), to = new Vector3()
  pinEvents(form, g, name, [['at', u.uAt.value]], () => show > 0.02)
  const apply = () => {
    const m = move(of(s.step), { cur: u.uAt.value.toArray(), show, jump: Math.abs(s.step - s.prev) > 1 })
    if (!m) return
    to.set(...m.to); from.set(...m.from); glide = m.glide; t0 = Number.isFinite(s.at) ? s.at : now   // a scheduled step says when it was due
  }
  return {
    group: g, labels: [], frameScale: u.uPixelRatio,
    api: { busy: () => now - t0 < glide || (show > 0 && show < 1) },
    update(t) {
      const dt = Math.min(Math.max(t - now, 0), 0.1); now = t; u.uTime.value = t
      if (s.fresh) { s.fresh = false; apply() }
      const want = of(s.step) ? 1 : 0
      show += Math.sign(want - show) * Math.min(Math.abs(want - show), dt / 0.8); u.uShow.value = show
      const k = Math.min(1, Math.max(0, (t - t0) / glide)), e = k * k * (3 - 2 * k)
      u.uAt.value.lerpVectors(from, to, e)
    },
    dispose() { s.off() },
  }
}

export function install(registerBuilder) {
  registerBuilder('spark', build, { fields: ['pos', 'name'] })
}
export { build }
