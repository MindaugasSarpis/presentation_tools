// The looks: how a part's grains are drawn on the stage. A look gives the GLSL that defines
// `place(p, size, alpha, color, seed)` (and uTime, uPixelRatio), and a material for a vertex shader the engine
// writes round it (stage.js: the motions in use, the step's show). One draw call per look in use.
//
//   grains   soft additive disc, slow shallow twinkle, near fade: lib/grains.js PLACE and material, as every
//            hand-written grain builder of the library draws (lhc-fcc-rings 1.0.0 among them)
//   tower    a crisper disc (its edge from 0.22 of the radius), the stage's grain (GRAIN_GLSL: the deck's twinkle),
//            faded within 1 to 3 units of the camera and at most 14 px a grain at 900 high; lit grains: a grain with a
//            normal is shaded by a key light (`shade` the share of light a face turned away keeps; `key` the light's
//            direction), dimmed where its face turns edge-on to the camera, and an edge grain gains `edge`. The
//            light's numbers are the spec's `looks: { tower: { shade, edge, key } }` (defaults 0.35, 0.8,
//            [0.45, 0.6, 0.66]). pentaquark-channels 1.0.0's material; the shading is drawn by the rise motion
//            (motions/rise.js) for a tower's walls
//
//   crisp    a small disc with a one-pixel edge, sub-pixel coverage, on a sphere frame: a baked surface's grains in
//            groups, the limb (looks/crisp.js; globe 2.0.0's earth program)
//   glow     nodes with a core, a halo and a ring, and comets on lifted arcs (looks/glow.js; globe 2.0.0's node and
//            light programs)
//
// A look with a `program(parts, { tier })` writes its whole vertex and fragment shader for the parts that use it and
// names the extra attributes it reads (stage-forming.js draws it): { vertexShader, fragmentShader, uniforms,
// attributes }; its `drawOrder` (by form) sorts its parts within its one call, else the spec's order. One with a `header` defines place() for the vertex shader the engine writes round it (stage.js).
// A new look (schematic: the design's §3.3): an entry here, its name in scene.schema.json's $defs/look, a row in the
// README's table, and goldens of a scene that uses it.
// material(vertexShader, uniforms, params) → a three.js material; params: the look's entry in the spec's `looks`.
import { Vector3 } from 'three'
import { GRAIN_GLSL, grainMaterial } from 'slidev-addon-stage'
import { material, PLACE } from '../grains.js'
import { crispProgram } from './looks/crisp.js'
import { glowProgram, DRAW_ORDER } from './looks/glow.js'

export const LOOKS = {
  grains: { header: PLACE, material: (vertexShader, uniforms) => material(vertexShader, uniforms) },
}
LOOKS.tower = {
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
}
Object.assign(LOOKS, { crisp: { program: crispProgram, sphere: true }, glow: { program: glowProgram, sphere: true, drawOrder: DRAW_ORDER } })
