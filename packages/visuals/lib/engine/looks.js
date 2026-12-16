// The looks: how a part's grains are drawn on the stage. A look gives the GLSL that defines
// `place(p, size, alpha, color, seed)` (and uTime, uPixelRatio), and a material for a vertex shader the engine
// writes round it (stage.js: the motions in use, the step's show). One draw call per look in use.
//
//   grains   soft additive disc, slow shallow twinkle, near fade: lib/grains.js PLACE and material, as every
//            hand-written grain builder of the library draws (lhc-fcc-rings 1.0.0 among them)
//
// A new look (crisp, schematic, glow: the design's §3.3): an entry here with its `header` and `material`, its name
// in scene.schema.json's $defs/look, a row in the README's table, and goldens of a scene that uses it.
import { material, PLACE } from '../grains.js'

export const LOOKS = {
  grains: { header: PLACE, material: (vertexShader, uniforms) => material(vertexShader, uniforms) },
}
