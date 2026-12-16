// The looks: how a part's grains are drawn on the stage. A look gives the GLSL that defines
// `place(p, size, alpha, color, seed)` (and uTime, uPixelRatio), and a material for a vertex shader the engine
// writes round it (stage.js: the motions in use, the step's show). One draw call per look in use.
//
//   grains   soft additive disc, slow shallow twinkle, near fade: lib/grains.js PLACE and material, as every
//            hand-written grain builder of the library draws (lhc-fcc-rings 1.0.0 among them)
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
import { material, PLACE } from '../grains.js'
import { crispProgram } from './looks/crisp.js'
import { glowProgram, DRAW_ORDER } from './looks/glow.js'

export const LOOKS = {
  grains: { header: PLACE, material: (vertexShader, uniforms) => material(vertexShader, uniforms) },
}
Object.assign(LOOKS, { crisp: { program: crispProgram, sphere: true }, glow: { program: glowProgram, sphere: true, drawOrder: DRAW_ORDER } })
