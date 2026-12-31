// The compiler (design §4): <unit>/scene.yaml → scene.json (what the browser imports), scene.lock.json (every
// part's grains at every tier, by sha256: a golden that needs no GPU) and a generated visual.json (what the
// library's verbs and tests read). Node only.
//
//   loadSpec(unitDir) → { dir, file, text, source, spec }           source: sha256 of scene.yaml's bytes
//   validateSpec(spec) → [problem, …]                                  the schema (scene.schema.json), worded for a person
//   compileScene(unitDir) → { scene, lock, visual, grains }            throws a CompileError (.problems) on any problem
//   compiledFiles(result) → { 'scene.json': text, 'scene.lock.json': text, 'visual.json': text }
//   writeCompiled(unitDir, result) · checkCompiled(unitDir) → { ok, files: { name: 'same' | 'differs' | 'missing' } }
//   lockOf(scene, data?) → lock                                        the lock of a normalised scene (scene.json); data: its
//                                                                      data files, decoded (inputs.js), by input name
//   setHash(set) → sha256 hex of a GrainSet's arrays (grainset.js ARRAYS order, then its extras by name)
//   fetchFiles(dir) → the unit's data files into the visuals cache (lib/data.mjs ensure; async: the CLI's compile)
//   isSpecUnit(dir) · SPEC_FILES · STAGE_BUDGETS (the stage's FORM_BUDGET, read from slidev-addon-stage)
// Recipes (`use:`, recipes.mjs) are expanded before the schema; a problem in what one added names it.
//
// A data file (inputs.<k>: { file, release, sha256, size, layout, … }, inputs.js) is read from the visuals cache,
// checked against its sha256 and decoded; it is not written into scene.json (the stage fetches it), and visual.json's
// `data` lists it. A spec's `visual: { object?, inputs?, bake?, export?, published? }` goes into visual.json as it is:
// a baked unit's bake and its inputs, its Scienced recipe, its earlier files, and the object it has always shown
// (every key of which must be `type` or a param, at the param's default).
// `visual.kind: scienced` (with bake, build, scienced and goldens) makes a Scienced explainer's visual.json instead: no
// builder, object or bus (a spec that targets Scienced only, built by its bake: a whole draft, targets/scienced.mjs).
import { readFileSync, writeFileSync, existsSync, statSync } from 'node:fs'
import { join, basename } from 'node:path'
import { createHash } from 'node:crypto'
import { parse } from 'yaml'
import Ajv2020 from 'ajv/dist/2020.js'
import { resolve, grainsOf, thinOf, selection } from './scene.js'
import { FORMS } from './forms/index.js'
import { labelsOf } from './labels.js'
import { setBytes } from './grainset.js'
import { expandPresets } from './paths.js'
import { SpecError } from './expr.js'
import { isFile, decode } from './inputs.js'
import { cacheDir, cachedName, ensure } from '../data.mjs'
import { expandRecipes, nameRecipe } from './recipes.mjs'
import { engineTiers } from './tiers.mjs'

export const SPEC_FILES = ['scene.json', 'scene.lock.json', 'visual.json']
export const EMBED_LIMIT = 256 * 1024   // an input up to this size is written into scene.json
const SCHEMA = JSON.parse(readFileSync(new URL('./scene.schema.json', import.meta.url), 'utf8'))
// the grains one builder may draw at tiers 0..3, the stage's own (stage/budget.js FORM_BUDGET): the lock's tiers
export const STAGE_BUDGETS = await engineTiers()
const sha = (b) => createHash('sha256').update(b).digest('hex')

export class CompileError extends Error {
  constructor(id, problems) { super(`${id}: ${problems.length} problem(s)\n  ${problems.join('\n  ')}`); this.problems = problems }
}

export const isSpecUnit = (dir) => existsSync(join(dir, 'scene.yaml'))

export function loadSpec(unitDir) {
  const file = join(unitDir, 'scene.yaml')
  const text = readFileSync(file)
  let spec
  try { spec = parse(text.toString('utf8')) } catch (e) { throw new CompileError(basename(unitDir), [`scene.yaml is not YAML: ${e.message.split('\n')[0]}`]) }
  return { dir: unitDir, file, text, source: sha(text), spec }
}

// ---- the schema, worded ----------------------------------------------------------------------------

let validator = null
const validate = () => (validator ||= new Ajv2020({ allErrors: true, verbose: true, strict: true, strictTypes: false, strictTuples: false, strictRequired: false }).compile(SCHEMA))

function where(path, spec) {
  const segs = path.split('/').slice(1).map((s) => s.replace(/~1/g, '/').replace(/~0/g, '~'))
  let out = '', v = spec
  for (const s of segs) {
    const parent = v; v = v?.[s]
    if (Array.isArray(parent)) out += `[${s}]${v && typeof v === 'object' && typeof v.id === 'string' ? ` (${v.id})` : ''}`
    else out += (out ? '.' : '') + s
  }
  return out || 'the spec'
}

const FORM_KEYS = Object.fromEntries(Object.keys(SCHEMA.$defs).filter((k) => k.startsWith('form-')).map((k) => [k.slice(5), Object.keys(SCHEMA.$defs[k].properties)]))
const COMMON_KEYS = Object.keys(SCHEMA.$defs.partBody.properties)

export function validateSpec(spec) {
  const v = validate()
  if (v(spec)) return []
  const errs = v.errors
  // an anyOf that failed speaks for the alternatives inside it; an if/then speaks through what failed in `then`
  const anyOfs = errs.filter((e) => e.keyword === 'anyOf' || e.keyword === 'oneOf')
  const inside = (e) => anyOfs.some((a) => a !== e && e.schemaPath.startsWith(a.schemaPath + '/') && (e.instancePath === a.instancePath || e.instancePath.startsWith(a.instancePath + '/')))
  const badForm = new Set(errs.filter((e) => /^\/parts\/\d+\/form$/.test(e.instancePath) && e.keyword === 'enum').map((e) => e.instancePath.replace(/\/form$/, '')))
  const out = new Set()
  for (const e of errs) {
    if (e.keyword === 'if' || inside(e)) continue
    if (e.propertyName) {   // a key that is not a valid name (propertyNames)
      if (e.keyword === 'pattern') out.add(`${where(e.instancePath, spec)}: '${e.propertyName}' is not a valid name (${e.schema})`)
      if (e.keyword === 'not') out.add(`${where(e.instancePath, spec)}: '${e.propertyName}' is a reserved name`)
      continue
    }
    const at = where(e.instancePath, spec)
    const desc = e.parentSchema?.description
    switch (e.keyword) {
      case 'oneOf': if (e.schema.every((b) => Object.keys(b).join() === 'required')) { out.add(`${at}: needs one of ${e.schema.map((b) => b.required.join(' and ')).join(', or ')} (not both)`); break } // falls through
      case 'anyOf': out.add(`${at}: ${JSON.stringify(e.data)} is not ${desc ? desc : 'one of the shapes it may take'}`); break
      case 'enum': out.add(`${at}: '${e.data}' is not one of ${e.schema.join(', ')}${desc ? ` (${desc})` : ''}`); break
      case 'const': out.add(`${at}: must be ${JSON.stringify(e.schema)}${desc ? ` (${desc})` : ''}`); break
      case 'pattern': out.add(`${at}: '${e.data}' is not ${desc || `of the form ${e.schema}`}`); break
      case 'required': out.add(`${at}: missing '${e.params.missingProperty}'`); break
      case 'additionalProperties': out.add(`${at}: unknown field '${e.params.additionalProperty}'${desc ? ` (${desc})` : ''}`); break
      case 'unevaluatedProperties': {
        if (badForm.has(e.instancePath)) break   // its form is unknown: that is the problem
        const form = /^\/parts\/\d+$/.test(e.instancePath) ? e.data?.form : null
        const takes = form && FORM_KEYS[form] ? ` (form ${form} takes ${FORM_KEYS[form].join(', ')}; every part ${COMMON_KEYS.join(', ')})` : ''
        out.add(`${at}: unknown field '${e.params.unevaluatedProperty}'${takes}`); break
      }
      case 'propertyNames': break   // the pattern error under it says which
      case 'type': out.add(`${at}: must be ${e.params.type}${desc ? ` (${desc})` : ''}`); break
      default: out.add(`${at}: ${e.message}${desc ? ` (${desc})` : ''}`)
    }
  }
  return [...out]
}

// ---- what the schema cannot say ---------------------------------------------------------------------

function semantic(spec) {
  const p = []
  const ids = spec.parts.map((x) => x.id), known = new Set(ids)
  for (const [i, id] of ids.entries()) if (ids.indexOf(id) !== i) p.push(`parts[${i}]: the id '${id}' is used twice`)
  for (const part of spec.parts) if (part.motion?.orbit && part.form !== 'ring') p.push(`parts (${part.id}): motion orbit is for form ring (round a ring, by lane)`)
  for (const part of spec.parts) if (part.motion?.flow && part.form !== 'polylines') p.push(`parts (${part.id}): motion flow is for form polylines (light along its lines)`)
  if ((spec.targets || []).includes('scienced')) for (const part of spec.parts) if (part.motion?.flow) p.push(`parts (${part.id}): motion flow is the stage's: the Scienced target does not carry it (targets: [stage])`)
  // a part that rises in its order is drawn by the tower look (its light); one such part a look (one set of rise uniforms)
  const risers = new Map()
  for (const part of spec.parts.filter((x) => FORMS[x.form]?.reveal)) {
    if ((part.look ?? 'grains') !== 'tower') p.push(`parts (${part.id}): a ${part.form} is drawn with look: tower`)
    const look = part.look ?? 'grains'
    if (risers.has(look)) p.push(`parts (${part.id}): look ${look} already draws ${risers.get(look)}, which rises in its order: one such part a look`)
    else risers.set(look, part.id)
  }
  const byId = new Map(spec.parts.map((x) => [x.id, x]))
  const anchors = new Set(Object.keys(spec.anchors || {}))
  for (const [k, s] of Object.entries(spec.steps || {})) {
    for (const id of Array.isArray(s.show) ? s.show : []) if (!known.has(id)) p.push(`steps.${k}.show: no part '${id}'`)
    for (const [j, e] of (s.timeline || []).entries()) {
      for (const x of Array.isArray(e.show) ? e.show : [e.show]) {
        const sel = selection(x)
        if (!sel || !known.has(sel.part)) p.push(`steps.${k}.timeline[${j}]: no part '${x}'`)
        else if (sel.where && !FORMS[byId.get(sel.part).form]?.reveal) p.push(`steps.${k}.timeline[${j}]: '${x}' selects by class, which a ${byId.get(sel.part).form} part has not (a tower-field has)`)
      }
    }
    if (typeof s.swing?.pivot === 'string' && !s.swing.pivot.startsWith('$') && !anchors.has(s.swing.pivot)) p.push(`steps.${k}.swing.pivot: no anchor '${s.swing.pivot}'`)
  }
  // a form's own anchors (a tower-field's) are known only once it is laid out: compileScene checks those labels
  const formAnchors = spec.parts.some((x) => FORMS[x.form]?.anchors)
  for (const [j, l] of (spec.labels || []).entries()) {
    if (l.anchor != null && !anchors.has(l.anchor) && !formAnchors) p.push(`labels[${j}]: no anchor '${l.anchor}'`)
    if (l['rise-with'] && !known.has(l['rise-with'])) p.push(`labels[${j}]: rise-with names no part '${l['rise-with']}'`)
    if (l.each) { const id = String(l.each).split('.')[0]; if (!known.has(id)) p.push(`labels[${j}]: each names no part '${id}'`); else if (!FORMS[byId.get(id).form]?.layout) p.push(`labels[${j}]: each names ${id}, a ${byId.get(id).form}, which lays out no items (a tower-field does)`) }
  }
  for (const k of Object.keys(spec.let || {})) if (k in (spec.params || {})) p.push(`let.${k}: shadows the param of the same name`)
  for (const [k, v] of Object.entries(spec.off || {})) {
    const d = spec.params?.[k]
    if (!(k in (spec.params || {}))) p.push(`off.${k}: no param '${k}'`)
    else if (!(d && typeof d === 'object')) p.push(`off.${k}: the param's default is not an object or a list (null or false takes the default there)`)
    else if (Array.isArray(d) !== Array.isArray(v)) p.push(`off.${k}: ${Array.isArray(d) ? 'a list' : 'an object'}, as the param's default is`)
  }
  for (const a of spec.lint?.allow || []) if (a.part && !known.has(a.part)) p.push(`lint.allow: no part '${a.part}'`)
  // a sequence's clocks and channels (sequence.js)
  const clocks = Object.keys(spec.sequence?.clocks || {})
  const levels = new Set(['rise', 'reveal', 'lit', 'dim', ...clocks.map((c) => `${c}.fade`)])
  for (const [k, s] of Object.entries(spec.steps || {})) for (const c of s.run || []) {
    if (!clocks.includes(c)) p.push(`steps.${k}.run: no clock '${c}' in sequence.clocks`)
    else if (spec.sequence.clocks[c].fade == null) p.push(`sequence.clocks.${c}: a clock a step runs needs a fade`)
  }
  if (spec.sequence?.lit && !clocks.includes(spec.sequence.lit.clock)) p.push(`sequence.lit.clock: no clock '${spec.sequence.lit.clock}'`)
  for (const [c, x] of Object.entries(spec.sequence?.clocks || {})) if (x.busy?.part && !known.has(x.busy.part)) p.push(`sequence.clocks.${c}.busy: no part '${x.busy.part}'`)
  for (const part of spec.parts) {
    const c = part.channels || {}
    if (Object.keys(c).length && !spec.sequence) p.push(`parts (${part.id}): channels are a sequence's: the spec has no sequence`)
    for (const key of ['level', 'dim', 'lit']) if (c[key] != null && !levels.has(c[key])) p.push(`parts (${part.id}).channels.${key}: no level '${c[key]}' (${[...levels].join(', ')})`)
    if (c.clock != null && !clocks.includes(c.clock)) p.push(`parts (${part.id}).channels.clock: no clock '${c.clock}'`)
    if (part.of != null && !known.has(part.of)) p.push(`parts (${part.id}).of: no part '${part.of}'`)
  }
  if (spec.sequence && !Object.values(spec.frame || {}).some((f) => f.sphere)) p.push('sequence: a forming sequence draws on a sphere frame (frame.<name>.sphere)')
  if ((spec.targets || []).includes('scienced')) {
    // the spec route cannot carry a sphere frame's looks or a forming sequence (targets/scienced.mjs UNMAPPED)
    for (const part of spec.parts) if (['crisp', 'glow'].includes(part.look)) p.push(`parts (${part.id}): look ${part.look} has no Scienced mapping (its grains are placed by its shader on a sphere frame): drop scienced from targets and export by the data route`)
    if (spec.sequence) p.push('sequence: a forming sequence has no Scienced mapping (its clocks and turn are the stage\'s): drop scienced from targets')
  }
  p.push(...draftProblems(spec, known))
  for (const k of Object.keys(spec.visual?.object || {})) if (k !== 'type' && !(k in (spec.params || {}))) p.push(`visual.object.${k}: not a param (visual.json's object shows the params, at their defaults)`)
  for (const [k, v] of Object.entries(spec.visual?.object || {})) if (k !== 'type' && k in (spec.params || {}) && JSON.stringify(v) !== JSON.stringify(spec.params[k])) p.push(`visual.object.${k}: not the param's default`)
  if (spec.visual?.object && spec.visual.object.type !== spec.type) p.push(`visual.object.type: '${spec.visual.object.type}' is not the spec's type '${spec.type}'`)
  return p
}

// A Scienced draft (scienced.compile: draft, targets/scienced.mjs): every part a solid, the motions on parts, the
// presets' steps naming parts and motions that are there, within the draft's limits (Scienced's draft.ts at the
// pinned checkout: 24 steps, 32 toggled parts). The merged route in its bare layout (scienced.layout: bare) takes the
// draft's own fields too (motions, a placed camera, a step's show, play and a label on a part), with its draft steps
// in scienced.draft.steps and its gltf-builder parts (bareProblems). The merged route's own layout refuses them: it
// places cam_<preset> from the preset's pose and shows the state's parts.
const DRAFT_STEPS = 24, DRAFT_TOGGLED = 32
function draftProblems(spec, known) {
  const p = [], sc = spec.scienced || {}, targets = spec.targets ?? ['stage']
  const presets = Object.entries(spec.presets || {})
  if (spec.visual?.kind === 'scienced') {
    if (!(targets.length === 1 && targets[0] === 'scienced')) p.push('visual.kind: a Scienced explainer (kind scienced) targets Scienced only (targets: [scienced])')
    for (const k of ['bake', 'build', 'scienced']) if (!spec.visual[k]) p.push(`visual.${k}: a Scienced explainer (kind scienced) needs it (lib/manifest.mjs problems)`)
  }
  const bareOnly = ['generator', 'cameraIds', 'toggle', 'words', 'draft'].filter((k) => sc[k] != null)
  if (sc.layout !== 'bare' && bareOnly.length) p.push(`scienced.${bareOnly.join(', scienced.')}: with scienced.layout: bare only`)
  for (const part of spec.parts) if (part.form === 'gltf-builder' && sc.layout !== 'bare') p.push(`parts (${part.id}): a gltf-builder writes into the bare layout only (scienced.layout: bare)`)
  if (sc.layout === 'bare') return sc.compile === 'draft' ? [...p, 'scienced.layout: bare lays out the merged route; a whole draft (scienced.compile: draft) is laid out by Scienced\'s compiler'] : [...p, ...bareProblems(spec, known)]
  if (sc.compile !== 'draft') {
    if (spec.motions?.length) p.push('motions: a draft\'s motions go to Scienced with scienced.compile: draft or scienced.layout: bare (the merged route\'s own layout does not carry them)')
    for (const [id, x] of presets) {
      if (x.camera) p.push(`presets.${id}.camera: a placed or framed camera goes to Scienced with scienced.compile: draft or scienced.layout: bare (the merged route places cam_${id} from the preset's pose)`)
      for (const k of ['show', 'play']) if (x.text?.[k]) p.push(`presets.${id}.text.${k}: with scienced.compile: draft or scienced.layout: bare only (the merged route shows the state's parts)`)
      for (const l of x.text?.labels || []) if (l.part != null) p.push(`presets.${id}.text.labels: a label on a part ('${l.part}') goes with scienced.compile: draft or scienced.layout: bare; here a label names an anchor`)
    }
    return p
  }
  if (!(targets.length === 1 && targets[0] === 'scienced')) p.push('scienced.compile: draft is for a spec that targets Scienced only (targets: [scienced])')
  if (sc.unit != null && sc.unit !== 1) p.push('scienced.unit: a whole draft is in metres (leave unit at 1)')
  for (const part of spec.parts) {
    if (part.form !== 'solid') p.push(`parts (${part.id}): scienced.compile: draft takes solid parts only (a draft has no grains)`)
    else if (part.parent != null && !known.has(part.parent)) p.push(`parts (${part.id}).parent: no part '${part.parent}'`)
  }
  if (Object.keys(spec.anchors || {}).length) p.push('anchors: a whole draft labels parts (an empty group part, shape: group, is a place for a label), not anchors')
  const motions = (spec.motions || []).map((m) => m.id), played = new Set(motions)
  for (const [i, m] of (spec.motions || []).entries()) {
    if (motions.indexOf(m.id) !== i) p.push(`motions[${i}]: the id '${m.id}' is used twice`)
    if (known.has(m.id)) p.push(`motions[${i}]: the id '${m.id}' is also a part's`)
    for (const [j, t] of m.tracks.entries()) if (!known.has(t.part)) p.push(`motions[${i}] (${m.id}).tracks[${j}]: no part '${t.part}'`)
  }
  const order = sc.presets || presets.map(([id]) => id)
  if (order.length > DRAFT_STEPS) p.push(`${order.length} steps: a Scienced draft takes at most ${DRAFT_STEPS}`)
  const toggled = new Set()
  for (const [id, x] of presets) {
    const t = x.text || {}
    for (const n of t.show || []) { toggled.add(n); if (!known.has(n)) p.push(`presets.${id}.text.show: no part '${n}'`) }
    for (const n of t.play || []) if (!played.has(n)) p.push(`presets.${id}.text.play: no motion '${n}'`)
    for (const l of t.labels || []) {
      if (l.anchor != null) p.push(`presets.${id}.text.labels: '${l.anchor}' is an anchor; a whole draft labels a part (part: <id>)`)
      else if (!known.has(l.part)) p.push(`presets.${id}.text.labels: no part '${l.part}'`)
    }
    const c = x.camera
    if (c?.draft != null || c?.parent != null) p.push(`presets.${id}.camera: ${c.draft != null ? 'draft' : 'parent'} is for scienced.layout: bare (here the presets are the draft's steps)`)
    if (isPartName(c?.target) && !known.has(c.target)) p.push(`presets.${id}.camera.target: no part '${c.target}'`)
    for (const n of c?.focus || []) if (!known.has(n)) p.push(`presets.${id}.camera.focus: no part '${n}'`)
  }
  if (toggled.size > DRAFT_TOGGLED) p.push(`the steps show ${toggled.size} parts in all: a Scienced draft toggles at most ${DRAFT_TOGGLED}`)
  return p
}

// The merged route laid out bare (scienced.layout: bare, targets/scienced.mjs buildBare): solid parts (the draft, with
// the motions and scienced.draft.steps) and gltf-builder parts (the escape: a module of the unit's), nothing with
// grains. A preset is a step: its show names nodes of the toggle list (solid parts and the builders' toggles), its play
// motions or a builder's clips (those are checked at the build, as are labels on a builder's anchors and a camera's
// parent), a label on a part names one a draft step labels (its label_<part> is the compiler's), and its camera is
// placed or a draft step's. The draft's own steps are within its limits and name its parts and motions.
function bareProblems(spec, known) {
  const p = [], sc = spec.scienced, targets = spec.targets ?? ['stage']
  if (!(targets.length === 1 && targets[0] === 'scienced')) p.push('scienced.layout: bare is for a spec that targets Scienced only (targets: [scienced])')
  if (sc.unit != null && sc.unit !== 1) p.push('scienced.unit: the bare layout is in metres, as the draft is (leave unit at 1)')
  if (Object.keys(spec.anchors || {}).length) p.push('anchors: the bare layout labels a solid part (label_<part>, which a draft step places) or a gltf-builder\'s anchor (label_<anchor>)')
  const solid = new Set(spec.parts.filter((x) => x.form === 'solid').map((x) => x.id))
  const toggles = new Set(solid)
  for (const part of spec.parts) {
    if (part.form === 'solid') { if (part.parent != null && !solid.has(part.parent)) p.push(`parts (${part.id}).parent: no solid part '${part.parent}'`) }
    else if (part.form === 'gltf-builder') for (const t of part.toggles || []) { if (toggles.has(t)) p.push(`parts (${part.id}).toggles: '${t}' is also a part's or another builder's`); toggles.add(t) }
    else p.push(`parts (${part.id}): the bare layout takes solid and gltf-builder parts only (grains need the merged route's own layout)`)
  }
  const motions = (spec.motions || []).map((m) => m.id), played = new Set(motions)
  for (const [i, m] of (spec.motions || []).entries()) {
    if (motions.indexOf(m.id) !== i) p.push(`motions[${i}]: the id '${m.id}' is used twice`)
    if (known.has(m.id)) p.push(`motions[${i}]: the id '${m.id}' is also a part's`)
    for (const [j, t] of m.tracks.entries()) if (!solid.has(t.part)) p.push(`motions[${i}] (${m.id}).tracks[${j}]: no solid part '${t.part}'`)
  }
  // the draft's own steps
  const dsteps = sc.draft?.steps || [], dids = dsteps.map((s) => s.id), labelled = new Set()
  for (const [i, s] of dsteps.entries()) {
    const at = `scienced.draft.steps[${i}] (${s.id})`
    if (dids.indexOf(s.id) !== i) p.push(`${at}: the id is used twice`)
    for (const n of s.show || []) if (!solid.has(n)) p.push(`${at}.show: no solid part '${n}'`)
    for (const n of s.play || []) if (!played.has(n)) p.push(`${at}.play: no motion '${n}'`)
    for (const n of s.labels || []) { if (!solid.has(n)) p.push(`${at}.labels: no solid part '${n}'`); labelled.add(n) }
    for (const n of s.camera?.focus || []) if (!solid.has(n)) p.push(`${at}.camera.focus: no solid part '${n}'`)
    if (isPartName(s.camera?.target) && !solid.has(s.camera.target)) p.push(`${at}.camera.target: no solid part '${s.camera.target}'`)
  }
  const draftToggled = new Set(dsteps.flatMap((s) => s.show || []))
  if (draftToggled.size > DRAFT_TOGGLED) p.push(`scienced.draft.steps show ${draftToggled.size} parts in all: a Scienced draft toggles at most ${DRAFT_TOGGLED}`)
  // the toggle list and the steps
  for (const n of sc.toggle || []) if (!toggles.has(n)) p.push(`scienced.toggle: '${n}' is no solid part and no gltf-builder's toggle`)
  const toggled = new Set(sc.toggle || presets(spec).flatMap(([, x]) => x.text?.show || []))
  for (const n of sc.presets || []) if (!spec.presets?.[n]) p.push(`scienced.presets: no preset '${n}'`)
  for (const [id, x] of presets(spec)) {
    const t = x.text || {}
    for (const n of t.show || []) { if (!toggles.has(n)) p.push(`presets.${id}.text.show: '${n}' is no solid part and no gltf-builder's toggle`); else if (!toggled.has(n)) p.push(`presets.${id}.text.show: '${n}' is not in scienced.toggle`) }
    for (const l of t.labels || []) if (l.part != null && !labelled.has(l.part)) p.push(`presets.${id}.text.labels: no scienced.draft step labels '${l.part}', so the compiler places no label_${l.part}`)
    const c = x.camera
    if (c?.focus || c?.view) p.push(`presets.${id}.camera: a framed camera is the draft's (a scienced.draft step's camera, taken with camera: { draft: <its id> })`)
    if (c?.draft != null && !dids.includes(c.draft)) p.push(`presets.${id}.camera.draft: no scienced.draft step '${c.draft}'`)
    if (isPartName(c?.target)) p.push(`presets.${id}.camera.target: a point (the bare layout places the camera itself), not a part`)
  }
  if (sc.words && sc.words[0] > sc.words[1]) p.push(`scienced.words: [${sc.words}] is not [fewest, most]`)
  return p
}
const presets = (spec) => Object.entries(spec.presets || {})
// a camera's target that names a part (a string that is no reference: '$name' is a let)
const isPartName = (v) => typeof v === 'string' && !/^-?\$/.test(v)

// ---- the inputs -------------------------------------------------------------------------------------

function loadInputs(dir, spec, problems, data = {}) {
  const out = {}
  for (const [k, i] of Object.entries(spec.inputs || {})) {
    if (i.data !== undefined) { out[k] = { ...i }; continue }
    if (isFile(i)) {
      out[k] = { ...i }
      const f = join(cacheDir(), cachedName(i.file, i.sha256))
      if (!existsSync(f)) { problems.push(`inputs.${k}: ${i.file} is not in the visuals cache (${cacheDir()}): visuals compile ${spec.id} fetches it from the ${i.release} release`); continue }
      const bytes = readFileSync(f)
      if (sha(bytes) !== i.sha256) { problems.push(`inputs.${k}: the cached ${i.file} is not the file its sha256 pins`); continue }
      if (i.size != null && bytes.length !== i.size) { problems.push(`inputs.${k}: ${i.file} is ${bytes.length} bytes, its size says ${i.size}`); continue }
      try { data[k] = decode(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength), i.layout, `inputs.${k} (${i.file})`) } catch (e) { problems.push(e.message) }
      continue
    }
    const f = join(dir, i.path)
    if (!existsSync(f)) { problems.push(`inputs.${k}: ${i.path} is missing`); continue }
    const bytes = readFileSync(f)
    if (sha(bytes) !== i.sha256) { problems.push(`inputs.${k}: ${i.path} is not the file its sha256 pins (${sha(bytes).slice(0, 12)}…, pinned ${i.sha256.slice(0, 12)}…)`); continue }
    if (!/\.json$/i.test(i.path)) { problems.push(`inputs.${k}: only JSON inputs are read so far (${i.path})`); continue }
    if (statSync(f).size > EMBED_LIMIT) { problems.push(`inputs.${k}: ${i.path} is over ${EMBED_LIMIT / 1024} KB, too big to go into scene.json (large data goes on the visuals-data release)`); continue }
    out[k] = { ...i, data: JSON.parse(bytes.toString('utf8')) }
  }
  return out
}

// ---- the outputs ------------------------------------------------------------------------------------

// The normalised spec the stage imports: the defaults filled in, the presets' paths expanded, the inputs inline;
// `$param` references and expressions are kept, so a talk's own fields still count (scene.js resolves them at build).
function normalise(spec, source, inputs) {
  const out = {}
  for (const [k, v] of Object.entries(spec)) {
    if (k === 'usedBy' || k === 'recipes' || k === 'visual') continue
    out[k] = v
    if (k === 'spec') out.source = source
  }
  out.rng = spec.rng ?? 'part'
  out.thin = spec.thin ?? { ref: STAGE_BUDGETS[0], power: 1 }
  out.defaultStep = spec.defaultStep ?? 1
  out.targets = spec.targets ?? ['stage']
  out.inputs = inputs
  out.parts = spec.parts.map((p) => ({ ...p, look: p.look ?? 'grains' }))
  out.presets = expandPresets(spec.presets)
  return out
}

export const setHash = (set) => { const h = createHash('sha256'); for (const b of setBytes(set)) h.update(b); return h.digest('hex') }

export function lockOf(scene, data = {}) {
  const R = resolve(scene, {}, { data })
  const tiers = {}, grains = {}
  STAGE_BUDGETS.forEach((budget, tier) => {
    const parts = grainsOf(R, { budget })
    grains[tier] = parts
    tiers[tier] = { total: parts.reduce((s, x) => s + x.set.count, 0), parts: Object.fromEntries(parts.map((x) => [x.id, { grains: x.set.count, sha256: setHash(x.set) }])) }
  })
  return { lock: { source: scene.source, tiers }, grains }
}

// visual.json for a spec unit: every field the library's manifest checks and verbs read, from the spec.
function visualOf(spec, scene, source) {
  const V = spec.visual || {}
  // a Scienced explainer (kind scienced): no builder, object or bus; its build, pins and publications as the spec has them
  if (V.kind === 'scienced') {
    return {
      id: spec.id, version: spec.version, kind: 'scienced', spec: 'scene.yaml', source,
      title: spec.title, licence: spec.licence, credit: spec.credit, inputs: V.inputs || [],
      bake: V.bake, data: {}, build: V.build, scienced: V.scienced,
      presets: scene.presets, ...(V.goldens ? { goldens: V.goldens } : {}), budget: spec.budget, usedBy: spec.usedBy || [],
    }
  }
  let object = V.object
  if (!object) { object = { type: spec.type, ...(spec.params || {}) }; if (!('seed' in object)) object.seed = spec.seed }
  const inputs = V.inputs || Object.entries(spec.inputs || {}).filter(([, i]) => i.path).map(([, i]) => ({ name: basename(i.path), sha256: i.sha256, path: i.path, licence: i.licence, provenance: i.provenance }))
  const data = Object.fromEntries(Object.values(spec.inputs || {}).filter(isFile).map((i) => [i.file, { release: i.release, size: i.size, sha256: i.sha256, ...(i.from ? { from: i.from } : {}) }]))
  return {
    id: spec.id, version: spec.version, spec: 'scene.yaml', source,
    title: spec.title, builders: [spec.type], licence: spec.licence, credit: spec.credit, inputs,
    bake: V.bake || { seed: spec.seed, note: 'Nothing to bake: a scene spec (scene.yaml). The builder draws the grains at build time from the spec\'s forms with a seeded generator; `visuals compile` draws them in Node and pins every part at every tier in scene.lock.json. The checks are the lock and the goldens.' },
    data, object, steps: { [spec.name]: scene.defaultStep }, name: spec.name,
    presets: scene.presets, budget: spec.budget, usedBy: spec.usedBy || [],
    // the Scienced target's block (its slug, text and pins), where `visuals export scienced` reads a visual's; a unit
    // exported by the data route keeps its recipe in `visual.export`
    ...(spec.scienced ? { export: { scienced: spec.scienced } } : V.export ? { export: V.export } : {}), ...(V.published ? { published: V.published } : {}),
  }
}

// the unit's data files into the cache (fetched from their release when they are not there yet)
export async function fetchFiles(unitDir) {
  const { spec } = loadSpec(unitDir)
  for (const i of Object.values(spec?.inputs || {})) if (isFile(i)) await ensure(i.file, { files: { [i.file]: { release: i.release, sha256: i.sha256, visual: spec.id } } })
}

export function compileScene(unitDir) {
  const loaded = loadSpec(unitDir), source = loaded.source
  const id = loaded.spec?.id || basename(unitDir)
  const { spec, origins, problems: used } = expandRecipes(loaded.spec)
  if (used.length) throw new CompileError(id, used)
  const named = (list) => list.map((p) => nameRecipe(p, origins))
  let problems = named(validateSpec(spec))
  if (problems.length) throw new CompileError(id, problems)
  problems = named(semantic(spec))
  if (spec.id !== basename(unitDir)) problems.push(`id '${spec.id}' is not the folder's name '${basename(unitDir)}'`)
  const data = {}
  const inputs = loadInputs(unitDir, spec, problems, data)
  if (problems.length) throw new CompileError(id, problems)
  let scene, lock, grains
  try {
    scene = normalise(spec, source, inputs)
    ;({ lock, grains } = lockOf(scene, data))
    const R = resolve(scene, {}, { data })
    for (const [k, s] of Object.entries(R.steps)) if (typeof s.swing?.pivot === 'string' && !(s.swing.pivot in R.anchors)) problems.push(`steps.${k}.swing.pivot: no anchor '${s.swing.pivot}'`)
    for (const [j, l] of (scene.labels || []).entries()) if (l.anchor != null && !(l.anchor in R.anchors)) problems.push(`labels[${j}]: no anchor '${l.anchor}'`)
    try { labelsOf(R) } catch (e) { problems.push(e.message) }
  } catch (e) {
    if (e instanceof SpecError || /^presets\./.test(e.message)) throw new CompileError(id, named([e.message]))
    throw e
  }
  if (problems.length) throw new CompileError(id, named(problems))
  return { scene, lock, visual: visualOf(spec, scene, source), grains, data, thin: STAGE_BUDGETS.map((b) => thinOf(scene, b)) }
}

// JSON with lists of numbers (points, colours, keys' at) on one line, so scene.json and the lock stay readable.
function pretty(v, ind = '') {
  if (Array.isArray(v)) {
    if (v.every((x) => x === null || typeof x !== 'object')) return `[${v.map((x) => JSON.stringify(x)).join(', ')}]`
    if (v.every((x) => Array.isArray(x) && x.every((y) => y === null || typeof y !== 'object'))) return `[\n${v.map((x) => ind + '  ' + pretty(x)).join(',\n')}\n${ind}]`
    return `[\n${v.map((x) => ind + '  ' + pretty(x, ind + '  ')).join(',\n')}\n${ind}]`
  }
  if (v && typeof v === 'object') {
    const e = Object.entries(v).filter(([, x]) => x !== undefined)
    if (!e.length) return '{}'
    const flat = e.every(([, x]) => x === null || typeof x !== 'object' || (Array.isArray(x) && x.every((y) => y === null || typeof y !== 'object')))
    const line = flat ? `{ ${e.map(([k, x]) => `${JSON.stringify(k)}: ${pretty(x)}`).join(', ')} }` : ''
    if (flat && line.length <= 100) return line
    return `{\n${e.map(([k, x]) => `${ind}  ${JSON.stringify(k)}: ${pretty(x, ind + '  ')}`).join(',\n')}\n${ind}}`
  }
  return JSON.stringify(v)
}

export const compiledFiles = (res) => ({
  'scene.json': pretty(res.scene) + '\n',
  'scene.lock.json': pretty(res.lock) + '\n',
  'visual.json': JSON.stringify(res.visual, null, 2) + '\n',
})

export function writeCompiled(unitDir, res) {
  for (const [f, text] of Object.entries(compiledFiles(res))) writeFileSync(join(unitDir, f), text)
}

export function checkCompiled(unitDir, res = compileScene(unitDir)) {
  const files = {}
  for (const [f, text] of Object.entries(compiledFiles(res))) {
    const p = join(unitDir, f)
    files[f] = !existsSync(p) ? 'missing' : readFileSync(p, 'utf8') === text ? 'same' : 'differs'
  }
  return { ok: Object.values(files).every((x) => x === 'same'), files, res }
}
