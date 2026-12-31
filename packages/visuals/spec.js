// slidev-addon-visuals/spec: what a deck needs at run time to show a scene spec of its own, compiled outside this
// package (README, "A deck's own spec"). Browser-safe: three, slidev-addon-stage and the engine's pure modules, no
// Node imports. The compiler is slidev-addon-visuals/compile (Node), or `visuals compile --root DIR ID`.
//
//   installSpec(registerBuilder, scene, { looks, machine }?) → { VERSION, layout }
//       registers the scene's builder under scene.type, fields ['pos', 'name'] (specUnit(scene).install)
//   specUnit(scene, { looks, machine }?) → { install(registerBuilder), VERSION, layout(object), build(object, ctx) }
//       the stage builder of a compiled scene.json (lib/engine/stage.js), as the package's own spec units use it
//   resolve(scene, object?) → R           the scene with the object's fields over its params (lib/engine/scene.js)
//   labelsOf(R) → { labels, legend, … }   its words, as <VisualLabels> lays them out (lib/engine/labels.js)
//   FETCH                                 { timeoutMs }: how long the stage waits for a scene's data files
//   LOOKS                                 the looks a scene's parts may name (lib/engine/looks.js), for specUnit's `looks`
//   machineOf(R)                          the state machine a scene runs by default (steps, or its forming sequence)
//
// In a deck's setup/main.ts:
//   import { registerBuilder } from 'slidev-addon-stage'
//   import { installSpec } from 'slidev-addon-visuals/spec'
//   import scene from '../visuals/<id>/scene.json'
//   export default () => { installSpec(registerBuilder, scene) }
import { specUnit, FETCH, machineOf } from './lib/engine/stage.js'
import { LOOKS } from './lib/engine/looks.js'
import { resolve } from './lib/engine/scene.js'
import { labelsOf } from './lib/engine/labels.js'

export { specUnit, FETCH, machineOf, LOOKS, resolve, labelsOf }

export function installSpec(registerBuilder, scene, opts) {
  if (typeof registerBuilder !== 'function') throw new Error('installSpec(registerBuilder, scene): registerBuilder is slidev-addon-stage\'s')
  if (!scene || typeof scene !== 'object' || typeof scene.type !== 'string' || !Array.isArray(scene.parts)) {
    throw new Error('installSpec: not a compiled scene (scene.json, with a type and parts): compile its scene.yaml with `visuals compile --root DIR ID`')
  }
  const unit = specUnit(scene, opts)
  unit.install(registerBuilder)
  return { VERSION: unit.VERSION, layout: unit.layout }
}
