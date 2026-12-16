// gltf-builder: the escape for the Scienced target (scienced.layout: bare, ../targets/scienced.mjs). A module of the
// unit's writes glTF into the model with lib/scienced/gltf.mjs after the draft is merged; it has no grains. A spec
// with one targets Scienced only (the schema), so the stage never draws it; here it is an empty set, as a solid part
// is, so the lock and the budget count nothing for it and a shared stream is not moved by it.
import { grainSet } from '../grainset.js'

export default function gltfBuilder() { return grainSet(0) }
