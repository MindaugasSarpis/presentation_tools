// The looks: how a part's grains are drawn on the stage, one draw call per look in use. Each is a program the shell
// (stage.js) draws the same way:
//   look.program(parts, env) → { material, attributes: [name, …], arrays?: { name: [array, size] }, frame?(out) }
//     parts: the look's, in its draw order ({ id, form, params, set, reveal }). env: { tier, shared (the shell's
//     uniforms: uTime, uPixelRatio, uView, uFar, uMaxPS, uTwinkle; on a sphere frame uRot, uR, uZ0), channels ({ uLevel,
//     uClock, uDim, uLitOn }: a value a part, from the machine), show (one level for all, when the machine has none a
//     part), perPart, params (the spec's `looks.<name>`), what }. An attribute is the program's own (arrays), aPart (the
//     part's index in the look), a form's extra, or a GrainSet's field (aCol, aSeed, aSize, aAlpha, aM, aN: the normal,
//     aMotion). frame(out): its own uniforms from the machine's out, each frame.
//   look.drawOrder (by form) sorts its parts, else the spec's order; look.layer: its first renderOrder; look.sphere: it
//   draws on a sphere frame
//
//   grains   lib/grains.js PLACE and material: a soft additive disc, a slow shallow twinkle, a near fade (lhc-fcc-rings)
//   tower    a crisper disc (edge from 0.22 of the radius), the stage's grain (GRAIN_GLSL), faded 1–3 units from the
//            camera, at most 14 px at 900 high; a grain with a normal is shaded by a key light (`shade`: the light a face
//            turned away keeps, `key`: its direction), dimmed edge-on, an edge grain gains `edge`: the spec's `looks:
//            { tower: { shade, edge, key } }` (0.35, 0.8, [0.45, 0.6, 0.66]); pentaquark-channels 1.0.0's material
//   (both: looks/grain.js writes the vertex shader round the look's `header` for its parts' motions)
//   crisp    a small disc with a one-pixel edge on a sphere frame: a baked surface in groups, the limb (looks/crisp.js)
//   glow     nodes with a core, a halo and a ring, comets on lifted arcs (looks/glow.js)
//   (both globe 2.0.0's programs, drawn additively by onSphere below)
// A new look (schematic: the design's §3.3): an entry here, its name in scene.schema.json's $defs/look, a row in the
// README's table, and goldens of a scene that uses it.
import { Vector3, ShaderMaterial, AdditiveBlending } from 'three'
import { GRAIN_GLSL, grainMaterial } from 'slidev-addon-stage'
import { material, PLACE } from '../grains.js'
import { grainProgram } from './looks/grain.js'
import { crispProgram } from './looks/crisp.js'
import { glowProgram, DRAW_ORDER } from './looks/glow.js'

// a look with a header and material(vertexShader, uniforms, params)
const grain = (look) => Object.assign(look, { program: (parts, env) => grainProgram(look, parts, env) })

// a look on a sphere frame: its GLSL in one additive material with the shared uniforms it reads and its parts' channels
const SPHERE = ['uTime', 'uView', 'uRot', 'uR', 'uFar', 'uZ0', 'uTwinkle', 'uMaxPS']
const onSphere = (write, more = {}) => ({
  sphere: true, layer: 10, ...more,
  program(parts, env) {
    if (!env.shared.uRot) throw new Error(`${env.what} draws on a sphere frame (frame: { <name>: { sphere: { radius } } })`)
    const prog = write(parts, env)
    return {
      material: new ShaderMaterial({
        vertexShader: prog.vertexShader, fragmentShader: prog.fragmentShader, transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending,
        uniforms: { ...Object.fromEntries(SPHERE.map((k) => [k, env.shared[k]])), ...env.channels, ...prog.uniforms },
      }),
      attributes: [...(parts.length > 1 ? ['aPart'] : []), ...prog.attributes],
    }
  },
})

export const LOOKS = {
  grains: grain({ header: PLACE, material: (vertexShader, uniforms) => material(vertexShader, uniforms) }),
  tower: grain({
    header: GRAIN_GLSL + 'uniform float uShade, uEdge;\nuniform vec3 uKey;\n',
    material: (vertexShader, uniforms, o = {}) => grainMaterial(vertexShader, {
      ...uniforms, uShade: { value: o.shade ?? 0.35 }, uEdge: { value: o.edge ?? 0.8 }, uKey: { value: new Vector3(...(o.key || [0.45, 0.6, 0.66])).normalize() },
    }, { near: { size: 14, from: 1, to: 3 }, fragmentShader: /* glsl */ `
varying vec3 vColor; varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = (1.0 - smoothstep(0.22, 0.5, d)) * vAlpha;
  gl_FragColor = vec4(pow(max(vColor * a, 0.0), vec3(2.2)), 1.0);   // max: a deck's negative gain gives no NaN
}` }),
  }),
  crisp: onSphere(crispProgram),
  glow: onSphere(glowProgram, { drawOrder: DRAW_ORDER }),
}
