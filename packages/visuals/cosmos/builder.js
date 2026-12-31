// cosmos: the cosmic web as grains, standing round the view a picture was made from: nodes on a jittered lattice,
// bowed filaments between them, knots, a faint haze and warm clumps of gas, in the picture's own colours. A zoom
// that ends on a frame of the web (a clip's last frame, a still) can hand over to it: seen from the picture's
// camera it is hidden, and it comes in as the camera leaves that view; the camera then flies on through it.
//
//   { type: cosmos, name?: 'cosmos', pos,
//     src?: a picture whose colours the web takes (the clip's last frame; a path under the deck's public/, or a URL);
//           none, or one that cannot be read: `palette`, else cool blues and a warm orange
//     palette?: ['#rrggbb', …]   colours in place of a picture
//     pose?: { at: [0, 0, 0], dist: 18, yaw: 0, pitch: 0 }   the camera the picture was made from, relative to the
//           object (as a visual's presets are); the web is built in that camera's frame
//     hub?: [0.5, 0.8, -34]   the picture's own knot, in that camera's frame (x right, y up, −z ahead)
//     box?: [[-110, 90], [-62, 62], [-190, 30]]   the web's extent, the same frame
//     spacing?: 24 (units between nodes; raised where the box would hold over 3 000 nodes), seed?: 7,
//     n?: 280000 (grains at tier 0), size?: 1.35, gain?: 2.2,
//     leave?: { dist: 6, angle: 0.15 }   step 1: whole once the camera is `dist` units, or `angle` rad, off the pose
//     flare?: { speed: 40 (units a second), rise: 0.6, fall: 6 (s), gain: 0.6 } }
// Steps on its name: 0 hidden (out over 1 s); 1 shown, coming in as the camera leaves the pose (the slide a
// picture or a clip's last frame stands on: at the pose nothing of it is drawn, so the picture stays the picture);
// 2 shown whole (from hidden: in over 1.5 s).
// A flare: light runs out from the hub through the strands and the knots (each grain up in `rise` s, down over
// `fall`), the haze a little, the warm gas not. `flare(k?, name?)` from a deck's code, or the bus
// `<name>-flare`: every change to a value above 0 sends one (`steps: { cosmos-flare: 1 }` on a slide, a click's
// <StageSteps :clicks="{ 1: { 'cosmos-flare': 2 } }">). A value the bus already held when the world was built sends
// none (a rebuild after a lost context, a deck opened on a later slide): a flare is an event, not a state.
// `api.busy()` is true through a fade and through a flare.
// A lower tier draws fewer grains (1, 0.7, 0.4, 0.25 of `n`, never over the tier's budget), each larger.
//
// Provenance: MasterTalk's `cosmos` (talks/2026_00_00_MasterTalk/setup/cosmos.js @ outreach_talks e7647a8, 7 Dec
// 2026: the web round its zoom's last frame; the web itself is Užsikrauk karjerai's takeover.js @ 9ee4187, 24 Oct).
// Lifted 31 Dec 2026. What changed: `pose` is relative to the object (the talk gave world coordinates and moved
// the group back by its station's place); the web without a picture is built at once (the talk waited for its
// picture's decode even to fall back); the flare is per object, by name or by bus, and its timings are fields (the
// talk's: one pending flare for the page, fixed numbers); `spacing`, `seed`, `palette` and `leave` are fields; the
// grain count keeps to the tier's budget. Left in the talk: Act 2's morph into its funnel (the grains' targets,
// the swirl, the disk check, the hand-over), which is the funnel's, and the talk's sound.
import { Group, Points, BufferGeometry, BufferAttribute, ShaderMaterial, AdditiveBlending, Vector3, Vector4, PerspectiveCamera } from 'three'
import * as stage from 'slidev-addon-stage'
import { POINT_GLSL, viewScale } from '../lib/view.js'
import { withDefaults } from '../lib/defaults.js'
import { cosmicWeb, paletteSample, fields } from './layout.js'
import meta from './visual.json'

export const VERSION = meta.version
export { cosmicWeb, paletteSample } from './layout.js'
const { type: _type, ...DEFAULTS } = meta.object
const { stepper, twinkleUniform } = stage

const OFF = 1e9
export const SHARE = [1, 0.7, 0.4, 0.25]   // the share of `n` a tier draws
const pending = new Map()   // name → a flare's strength, taken by that object on its next frame
const forAll = { k: 0, id: 0 }   // the last flare sent to every cosmos: each object takes it once

// A flare through the strands, k its strength (1: the full one); `name`: one object's, none: every cosmos'.
export function flare(k = 1, name = null) {
  if (name == null) { forAll.k = Number(k) || 0; forAll.id++ } else pending.set(String(name), Number(k) || 0)
}

// How many grains a tier draws of `n`, and how much larger each is
export function tierGrains(n, tier = 0, budget = null) {
  const t = Math.max(0, Math.min(SHARE.length - 1, Math.round(tier) || 0))
  const share = Math.min(SHARE[t], (budget || 300000) / n)
  return { n: Math.round(n * share), share }
}

// The camera a pose stands for (relative to the object), fov 50° as the stage's: its place, look and matrix
function poseFrame(pose) {
  const r = Math.PI / 180, y = pose.yaw * r, p = pose.pitch * r
  const at = new Vector3().fromArray(pose.at)
  const eye = new Vector3(at.x + pose.dist * Math.sin(y) * Math.cos(p), at.y + pose.dist * Math.sin(p), at.z + pose.dist * Math.cos(y) * Math.cos(p))
  const cam = new PerspectiveCamera(50, 16 / 9, 0.1, 400)
  cam.position.copy(eye); cam.lookAt(at); cam.updateMatrixWorld()
  return { eye, dir: at.clone().sub(eye).normalize(), matrix: cam.matrixWorld }
}

function build(o, ctx = {}) {
  const f = fields(withDefaults(DEFAULTS, o), DEFAULTS)
  const group = new Group(); group.name = `cosmos:${f.name}`
  group.position.set(...f.pos)
  const s = stepper(f.name), fl = stepper(`${f.name}-flare`)
  const { n, share } = tierGrains(f.n, ctx.tier ?? 0, ctx.budget)
  const size = f.size / Math.sqrt(share)
  const P = poseFrame(f.pose)
  const eyeW = new Vector3(), dir = new Vector3()
  let pts = null, fade = 0, lastT = null, from0 = false, alive = true, taken = forAll.id, warm = 0
  fl.fresh = false   // what the bus held before this build is not an event

  const draw = (sample) => {
    if (!alive || pts) return
    const web = cosmicWeb(sample, { n, hub: f.hub, box: f.box, spacing: f.spacing, seed: f.seed })
    pts = webPoints(web, P.matrix, { gain: f.gain, size, flare: f.flare })
    pts.userData.frame = (r, camera) => {
      const u = pts.material.uniforms
      if (s.step >= 2) { u.uAway.value = 1; return }
      // seen from the picture's viewpoint the picture stays the picture: in as the camera leaves it
      eyeW.copy(P.eye).applyMatrix4(group.matrixWorld)
      const a = camera.position.distanceTo(eyeW) / f.leave.dist + Math.acos(Math.min(1, Math.max(-1, camera.getWorldDirection(dir).dot(P.dir)))) / f.leave.angle
      const x = Math.min(1, a)
      u.uAway.value = x * x * (3 - 2 * x)
    }
    group.add(pts)
    group.userData.grains = web.n
    // three frames drawn with nothing on screen (uFade 0 puts every grain outside the view): the shader's compile
    // and the buffers' upload happen here, not on the frame a clip hands over to the web
    warm = 3
  }

  const fallback = () => paletteSample(f.palette)
  if (!f.src || typeof Image === 'undefined') draw(fallback())
  else {
    const src = /^(https?|blob|data):/.test(f.src) ? f.src : (ctx.asset ? ctx.asset('/' + f.src.replace(/^\//, '')) : f.src)
    const img = new Image()
    img.decoding = 'async'
    img.crossOrigin = 'anonymous'
    img.src = src
    img.decode().catch(() => null).then(() => {
      let sample = null
      try { if (img.naturalWidth) sample = stage.sampleFrame(img, { n: 40000, w: 960, h: 540, gamma: 1.0 }) } catch { /* a tainted canvas (file://, a host without CORS): the palette */ }
      draw(sample && sample.n ? sample : fallback())
    })
  }

  return {
    group,
    update(t) {
      const dt = lastT == null ? 0 : Math.max(0, Math.min(0.25, t - lastT))
      lastT = t
      if (s.fresh) {
        s.fresh = false
        if (s.step >= 2 && s.prev === 0) { fade = 0; from0 = true }   // from hidden: up from black
        else if (s.step === 1) { fade = 1; from0 = false }            // the picture's slide: there at once (hidden at the pose)
      }
      if (fl.fresh) { fl.fresh = false; if (fl.step > 0) pending.set(f.name, 1) }
      const goal = s.step > 0 ? 1 : 0
      if (fade < goal) fade = Math.min(goal, fade + dt / (from0 ? 1.5 : 0.3))
      else if (fade > goal) fade = Math.max(goal, fade - dt / 1.0)
      if (fade >= 1) from0 = false
      if (!pts) return
      const u = pts.material.uniforms
      u.uTime.value = t
      const e = fade * fade * (3 - 2 * fade)
      u.uFade.value = e
      pts.visible = e > 0.001 || warm > 0
      if (warm > 0) warm--
      let k = pending.get(f.name)
      pending.delete(f.name)
      if (taken !== forAll.id) { taken = forAll.id; k ??= forAll.k }
      if (k > 0) { u.uFlareT.value = t; u.uFlareK.value = k }
      // the event ends: nothing carries on (the farthest grain's turn, its rise and fall, and a second)
      if (u.uFlareT.value < OFF && t - u.uFlareT.value > pts.userData.reach / f.flare.speed + f.flare.rise + f.flare.fall + 1) u.uFlareT.value = OFF
    },
    api: { busy: () => (fade > 0 && fade < 1) || (pts ? pending.has(f.name) || taken !== forAll.id || pts.material.uniforms.uFlareT.value < OFF : false), flare: (k = 1) => pending.set(f.name, Number(k) || 0) },
    dispose() { alive = false; s.off(); fl.off(); pending.delete(f.name) },
  }
}

// ---- drawing: grains of light (the talk's FRAG and CVERT without the morph; the flare's numbers as a uniform) ----
// (7 Dec 2026, the owner: sharper galaxies, "hubble deep field like") a crisp grain: full to 0.08 of the sprite, out
// by 0.36 (a soft 0.05 → 0.5 falloff put half its light in a halo that piled up into blooms at the knots)
const FRAG = /* glsl */ `
varying vec3 vColor; varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = (1.0 - smoothstep(0.08, 0.36, d)) * vAlpha;
  gl_FragColor = vec4(pow(max(vColor * a, 0.0), vec3(2.2)), 1.0);
}`
const VERT = /* glsl */ `
attribute vec3 aColor; attribute float aSize, aSeed, aKind, aDist;
uniform float uTime, uGain, uAway, uFade, uTwinkle, uFlareT, uFlareK;
uniform vec4 uFlare;   // speed (units a second), rise, fall (s), gain
varying vec3 vColor; varying float vAlpha;
${POINT_GLSL}
void main() {
  float on = clamp(uAway * 1.4 - aSeed * 0.4, 0.0, 1.0) * uFade;
  if (on < 0.002) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vAlpha = 0.0; vColor = vec3(0.0); return; }
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float tw = mix(0.9, 0.8 + 0.2 * sin(uTime * (0.6 + aSeed * 1.7) + aSeed * 50.0), uTwinkle);
  // the flare: a front from the hub; each grain up in rise s, down over fall s (at 40 units a second the light is
  // seen travelling; at 80 it was a whole-frame pump: MasterTalk's visual fixes of 4 Dec)
  float e = uTime - uFlareT - aDist / uFlare.x;
  float fl = uFlareK * aKind * smoothstep(0.0, uFlare.y, e) * (1.0 - smoothstep(uFlare.y, uFlare.y + uFlare.z, e));
  float ps = uView * aSize * (1.0 + 0.15 * fl) * (72.0 / max(-mv.z, 0.1));
  gl_PointSize = pointSize(ps, 40.0);
  float near = smoothstep(0.6, 1.5 + 5.0 * aSize, -mv.z);
  vColor = aColor * uGain * (1.0 + uFlare.w * fl);   // gain 0.6: the strands lit, not a haze (1.6 washed the frame white under the bloom)
  vAlpha = on * tw * coverage(ps) * near;
}`

// The web's grains (layout.js cosmicWeb, in the picture's camera frame) as Points in the object's frame.
// matrix: the picture's camera (its matrixWorld, relative to the object).
export function webPoints(web, matrix, { gain = 1.3, size = 1, flare: fl = { speed: 40, rise: 0.6, fall: 6, gain: 0.6 } } = {}) {
  const geo = new BufferGeometry()
  const pos = new Float32Array(web.n * 3), v = new Vector3()
  let reach = 0
  for (let k = 0; k < web.n; k++) { v.fromArray(web.pos, k * 3).applyMatrix4(matrix); v.toArray(pos, k * 3); if (web.dist[k] > reach) reach = web.dist[k] }
  geo.setAttribute('position', new BufferAttribute(pos, 3))
  geo.setAttribute('aColor', new BufferAttribute(web.col, 3))
  geo.setAttribute('aSize', new BufferAttribute(size === 1 ? web.size : web.size.map((x) => x * size), 1))
  geo.setAttribute('aSeed', new BufferAttribute(web.seed, 1))
  geo.setAttribute('aKind', new BufferAttribute(web.kind, 1))
  geo.setAttribute('aDist', new BufferAttribute(web.dist, 1))
  const mat = new ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG,
    uniforms: {
      uTime: { value: 0 }, uView: { value: 1 }, uGain: { value: gain }, uAway: { value: 0 }, uFade: { value: 0 },
      uTwinkle: twinkleUniform, uFlareT: { value: OFF }, uFlareK: { value: 0 },
      uFlare: { value: new Vector4(fl.speed, fl.rise, fl.fall, fl.gain) },
    },
    transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending,
  })
  const pts = new Points(geo, mat)
  pts.frustumCulled = false
  pts.visible = false
  pts.name = 'cosmos'
  pts.userData.reach = reach
  pts.onBeforeRender = (r, scene, camera) => {
    mat.uniforms.uView.value = viewScale(r)
    pts.userData.frame?.(r, camera)
  }
  return pts
}

export function install(registerBuilder) {
  registerBuilder('cosmos', build, { fields: ['pos'] })
}
