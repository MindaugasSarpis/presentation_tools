// The forms: (params, rng, env) → GrainSet (../grainset.js). Pure JS, no three.js: the stage, the compiler and
// the checks run the same code. env: { thin, count(n, factor = 1), place(u, v, y) → [x, y, z], scale }.
// A new form: a module here, its entry below, its parameters in ../scene.schema.json ($defs/form-<name>), a row in
// the README's table.
import polylines from './polylines.js'
import discFill from './disc-fill.js'
import ring from './ring.js'
import column from './column.js'
import cluster from './cluster.js'
import points from './points.js'
import limb from './limb.js'
import nodes from './nodes.js'
import sparks from './sparks.js'
import arc from './arc.js'
import arcEnds from './arc-ends.js'

export const FORMS = { polylines, 'disc-fill': discFill, ring, column, cluster }
Object.assign(FORMS, { points, limb, nodes, sparks, arc, 'arc-ends': arcEnds })   // globe 2.0.1's (a form may also give anchors(params, place) and duration(params))
