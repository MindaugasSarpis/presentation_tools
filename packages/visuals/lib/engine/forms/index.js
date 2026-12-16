// The forms: (params, rng, env) → GrainSet (../grainset.js). Pure JS, no three.js: the stage, the compiler and
// the checks run the same code. env: { thin, count(n, factor = 1), place(u, v, y) → [x, y, z], scale }.
// A form asks for every grain it draws through env.count: one call per group of grains it draws (a column of a
// `column` part each), the grains it draws being the sum of what those calls return. The tier's thinning and cap
// live there; scene.js capOf runs the form once with a count that returns 0 to sum what it would draw. A new form: a module here, its entry below, its parameters in ../scene.schema.json ($defs/form-<name>), a row in
// the README's table.
import polylines from './polylines.js'
import discFill from './disc-fill.js'
import ring from './ring.js'
import column from './column.js'
import cluster from './cluster.js'
import solid from './solid.js'
import towerField from './tower-field.js'
import points from './points.js'
import limb from './limb.js'
import nodes from './nodes.js'
import sparks from './sparks.js'
import arc from './arc.js'
import arcEnds from './arc-ends.js'
import gltfBuilder from './gltf-builder.js'

export const FORMS = { polylines, 'disc-fill': discFill, ring, column, cluster, solid }
FORMS['tower-field'] = towerField
Object.assign(FORMS, { points, limb, nodes, sparks, arc, 'arc-ends': arcEnds })   // globe 2.0.1's (a form may also give anchors(params, reveal, place) and duration(params, place))
FORMS['gltf-builder'] = gltfBuilder   // the Scienced target's escape (no grains: targets/scienced.mjs runs its module)
