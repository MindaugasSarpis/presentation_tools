// The Scienced target for a scene spec (docs/superpowers/specs/2026-12-16-visual-engine-spec-design.md §6, §6.1):
// one scene.yaml → a Scienced explainer folder, from the grains the compiler draws in Node (the ones the stage
// draws and scene.lock.json pins) and the solid parts Scienced's own compiler builds from a draft.
//
//   buildSpec(unitDir, opts) → { bytes, json, stats, steps, toggles, draft, motions, … }   the model and the steps
//   exportSpec(unitDir, { theme, route, out, slug, presets, maxGrains, mobileGrains, ffmpeg }) → { dir, manifest, contract, scene }
//   draftOf(R, opts) → the draft of the solid parts (Explainer Draft format 1), or null
//   sciencedLimits({ bytes, toggles, steps, names }) → [problem, …]     Scienced's limits, worded
//   pinSpec(unitDir, key, sha256)                                        the export's pin into scene.yaml, recompiled
//
// The model, one world in two parts ("one world, two models", as pet-scanner and timepix-chip build theirs):
//   <unit>                  the root: extras { visual, stageBackground, fog: false, toneMapping, exposure } (dark)
//     <unit>_swing          a state's `swing` as a clip `swing_<step>` about the vertical through its pivot (when one swings)
//       <unit>_body         back from the pivot: everything below turns with the swing
//         <unit>_grains     the grain parts, encoded by lib/export/scienced.mjs (its routes, themes, LOD chunks and
//           <unit>_<part>   mobile prefix): a POINTS node a part, COLOR_0, quantised, extras.grains for the hook
//         <unit>_<part>     a solid part, from the draft (<id>.draft.json) compiled by the pinned Scienced checkout
//         label_<anchor>    an anchor, for a step's labels
//   cam_<preset>, look_<preset>   each step's camera, outside the swing
// Everything is compressed once, at the end (EXT_meshopt_compression), by lib/scienced/gltf.mjs.
//
// Steps: a step a preset (scienced.presets, or every preset), at the bus value the preset sets (its `steps`), showing
// the parts that state shows; the camera at the preset's pose (a path's last key) with Scienced's 16:10 fov; the
// preset's `text` (title, body, facts, labels), or TODO placeholders that Scienced's publish check refuses; then a
// closing credits step. What the viewer cannot draw is exported at rest and listed in the contract (`motions`).
// Deterministic: the same scene.yaml, options and Scienced checkout give the same bytes.
//
// scienced.compile: draft (docs/visual-engine/scienced-migration.md, "What the target needs" 1): the spec is one whole
// Scienced draft. Its parts (all solid) in spec order, its `motions` as they stand, and a step a preset: the preset's
// camera (placed or framed), its text's title, body, facts, labels on parts, show and play. Scienced's compiler at the
// pinned checkout writes explainer.json and scene.glb, and the target adds nothing to either:
//   wholeDraft(R, scene) → the draft · draftText(draft) → its JSON (indent 1, −0 kept as −0.0)
//   buildDraft(unitDir) → { draft, text, glb, explainer, … } · writeDraftBuild(unitDir, outDir): draft.json,
//   explainer.json and scene.glb (a kind-scienced unit's bake: `node lib/engine/targets/scienced.mjs <unit> <out>`)
// With scienced.round: n, every number of a part is rounded to n decimals as Python's round() does (geometry.js
// pyRound), so a draft ported from a Python generator holds its values; motions and cameras are written as worked out.
import { mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir, homedir } from 'node:os'
import { execFileSync } from 'node:child_process'
import { MeshoptEncoder } from 'meshoptimizer'
import { compileScene, writeCompiled } from '../compile.mjs'
import { resolve } from '../scene.js'
import { MOTION } from '../grainset.js'
import { encodeScene, grainMetres, camPoint, STEP_FOV, FOV, BACKGROUND, stepIds, sha, jpeg } from '../../export/scienced.mjs'
import { Gltf, readGlb, writeGlb } from '../../scienced/gltf.mjs'
import { sciencedCheckout } from '../../scienced/checkout.mjs'
import { pyRound } from '../recipes/geometry.js'
import { fileURLToPath } from 'node:url'

// Scienced's limits (packages/core/src/explainers at the pinned checkout: index.ts, manifest-limits.ts, studio.ts)
export const LIMITS = { toggles: 32, labels: 8, facts: 4, steps: 40, show: 32, play: 16, bytes: 12 * 1024 * 1024, title: 120, summary: 500, body: 4000, label: 80 }
export const NODE = /^[A-Za-z0-9_-]{1,64}$/   // a node name Scienced and three both keep ('.' is stripped by three)
const ENV_BIN = join(homedir(), 'micromamba', 'envs', 'outreach_talks', 'bin')
const r6 = (x) => { const r = Math.round(x * 1e6) / 1e6; return r === 0 ? 0 : r }
const D2R = Math.PI / 180

// A look on the stage → the hook's extras.grains. `grains` (lib/grains.js PLACE): px = size·72/depth on a frame 900
// high, capped at 48 px, faded in over 1.5–5 units from the camera, twinkle 0.86 + 0.14·sin, no sub-pixel dimming.
const LOOKS = {
  grains: (unit) => ({ maxSize: 48, near: [1.5 * unit, 5 * unit], twinkle: 0.14, cover: false }),
}
// `tower` (looks.js): the stage's grain capped at 14 px, faded in over 1–3 units. Its key light, edge gain and a tile's
// light are drawn by the rise motion's shader on the stage; the export carries each grain's own alpha only (the
// contract lists the rise as exported at rest).
LOOKS.tower = (unit) => ({ maxSize: 14, near: [1 * unit, 3 * unit], twinkle: 0.14, cover: false })
// `crisp` and `glow` (looks/crisp.js, glow.js) are not mapped: their grains are places on a sphere frame that the
// shader turns, lifts and scales (a limb grain is even placed from the camera), and their light runs on a sequence's
// clocks (sequence.js). At rest they would be unit vectors at the origin: refused by name, here and at compile.
export const UNMAPPED = { crisp: 'its grains are places on a sphere frame that its shader turns and scales', glow: 'its nodes and comets are placed and lit by its shader on a sequence\'s clocks' }
// the orbit's flicker as the stage's vertex shader has it: alpha × (base + gain · fract(sin(seed · 91.7) · 43758.5))
const flickerHash = (seed) => { const x = Math.sin(seed * 91.7) * 43758.5; return x - Math.floor(x) }
const MAX_SIZES = 8   // a part's grains of more sizes than this are put into this many (log-spaced) sizes

export const sciencedOf = (scene) => ({ unit: 1, ground: 'none', sources: [], sha256: {}, ...(scene.scienced || {}) })
const prefix = (id) => id.replace(/-/g, '_')

// ---- the grains --------------------------------------------------------------------------------------------

// The compiler's tier-0 grains as lib/export/scienced.mjs's recipe result: positions in metres, a group a part, a
// sub-node a size (the hook draws a node at one size).
function grainsMade(parts, unit, U) {
  const live = parts.filter((p) => p.set.count > 0)
  const n = live.reduce((s, p) => s + p.set.count, 0)
  const pos = new Float32Array(3 * n), col = new Float32Array(3 * n), bri = new Float32Array(n)
  const groups = []
  let o = 0
  for (const p of live) {
    const look = LOOKS[p.look]
    if (!look && UNMAPPED[p.look]) throw new Error(`parts (${p.id}): the look '${p.look}' cannot go to Scienced: ${UNMAPPED[p.look]} (export it by the data route, visual.export.scienced, as globe does)`)
    if (!look) throw new Error(`parts (${p.id}): the look '${p.look}' has no Scienced mapping yet (lib/engine/targets/scienced.mjs LOOKS)`)
    const st = p.set, orbit = st.orbit
    for (let i = 0; i < st.count; i++) {
      for (let k = 0; k < 3; k++) { pos[3 * (o + i) + k] = st.position[3 * i + k] * unit; col[3 * (o + i) + k] = st.color[3 * i + k] }
      let a = st.alpha[i]
      if (st.motion[i] === MOTION.orbit && orbit) a *= orbit.flicker[0] + orbit.flicker[1] * flickerHash(st.seed[i])
      bri[o + i] = a
    }
    const sizes = [...new Set(st.size)].sort((a, b) => a - b)
    let sizeOf = (s) => s
    if (sizes.length > MAX_SIZES) {
      const lo = Math.log(sizes[0]), hi = Math.log(sizes.at(-1))
      const steps = Array.from({ length: MAX_SIZES }, (_, k) => Math.exp(lo + (hi - lo) * k / (MAX_SIZES - 1)))
      sizeOf = (s) => steps.reduce((b, x) => (Math.abs(Math.log(x / s)) < Math.abs(Math.log(b / s)) ? x : b), steps[0])
    }
    const bySize = new Map()
    for (let i = 0; i < st.count; i++) { const s = sizeOf(st.size[i]); if (!bySize.has(s)) bySize.set(s, []); bySize.get(s).push(o + i) }
    const keys = [...bySize.keys()].sort((a, b) => a - b)
    groups.push({
      name: `${U}_${p.id}`, part: p.id, look: look(unit),
      subs: keys.map((s, k) => ({ suffix: keys.length > 1 ? `_s${k}` : '', idx: bySize.get(s), size: grainMetres(s, 1 / unit),
        rgb: (i) => [Math.min(1, col[3 * i]), Math.min(1, col[3 * i + 1]), Math.min(1, col[3 * i + 2])], bright: (i) => bri[i] })),
    })
    o += st.count
  }
  return { S: 1 / unit, pos, groups }
}

// ---- the solid parts: a draft for Scienced's compiler ----------------------------------------------------

const LENGTHS = ['radius', 'radiusTop', 'height', 'tube']
export function draftOf(R, { unit = 1, ground = 'none' } = {}) {
  const solids = R.parts.filter((p) => p.form === 'solid')
  if (!solids.length) return null
  const ids = new Set(solids.map((p) => p.id))
  const L = (x) => r6(x * unit), P = (v) => v.map(L)
  const parts = solids.map(({ id, params: q }) => {
    if (q.parent != null && !ids.has(q.parent)) throw new Error(`parts (${id}): parent '${q.parent}' is not a solid part`)
    const d = { id, shape: q.shape }
    if (q.parent != null) d.parent = q.parent
    d.at = P(q.at ?? [0, 0, 0])
    if (q.turn) d.turn = q.turn.map(r6)
    if (q.scale != null) d.scale = Array.isArray(q.scale) ? q.scale.map(r6) : r6(q.scale)
    if (q.shape !== 'group') { d.color = q.color ?? 'paper'; d.finish = q.finish ?? 'satin' }
    if (q.size) d.size = P(q.size)
    for (const k of LENGTHS) if (q[k] != null) d[k] = L(q[k])
    if (q.path) d.path = q.path.map(P)
    if (q.straight != null) d.straight = q.straight
    if (q.from) d.from = P(q.from)
    if (q.to) d.to = P(q.to)
    return d
  })
  // The draft's title, summary and step are fixed words: only the parts reach the model, so editing a spec's text
  // never changes the model's bytes.
  const id = R.scene.id
  return {
    draft: 1, title: `${id}: solid parts`, summary: `The solid parts of the scene spec ${id}, for the Scienced target.`,
    scene: { ground, parts, motions: [] },
    steps: [{ id: 'model', title: 'The model', body: `The solid parts of ${id}.` }],
    sources: [],
  }
}

// Scienced's own compiler on the draft, from the pinned checkout (lib/scienced/checkout.mjs): the model's bytes
// (and, for a whole draft, the explainer.json it writes beside them).
function compileDraft(draft, { text = JSON.stringify(draft, null, 2) + '\n', what = 'the draft of the solid parts' } = {}) {
  const { dir: SCI } = sciencedCheckout()
  const work = mkdtempSync(join(tmpdir(), 'visuals-draft-'))
  try {
    const f = join(work, 'draft.json')
    writeFileSync(f, text)
    const env = { ...process.env, PATH: `${ENV_BIN}:${process.env.PATH}` }
    try { execFileSync('pnpm', ['-s', 'explainer:compile', f, '--out', join(work, 'out')], { cwd: SCI, env, stdio: ['ignore', 'pipe', 'pipe'] }) } catch (e) {
      throw new Error(`Scienced's compiler refused ${what}:\n${String(e.stderr || e.stdout || e.message).trim()}`)
    }
    return { glb: readFileSync(join(work, 'out', 'scene.glb')), explainer: readFileSync(join(work, 'out', 'explainer.json')) }
  } finally { rmSync(work, { recursive: true, force: true }) }
}

// ---- the whole draft (scienced.compile: draft) ---------------------------------------------------------------

const deep = (v, f) => (Array.isArray(v) ? v.map((x) => deep(x, f)) : typeof v === 'number' ? f(v) : v)

// The draft of a whole explainer: the parts as the spec writes them (its keys in its order, but the engine's), the
// motions, the presets as steps. Nothing is added that the spec does not say: Scienced fills its own defaults.
export function wholeDraft(R, scene) {
  const sc = sciencedOf(scene)
  const round = sc.round == null ? (x) => x : (x) => pyRound(x, sc.round)
  const parts = R.parts.map(({ id, form, params }) => {
    if (form !== 'solid') throw new Error(`parts (${id}): scienced.compile: draft takes solid parts only`)
    const d = { id }
    for (const [k, v] of Object.entries(params)) if (v !== undefined) d[k] = deep(v, round)
    return d
  })
  const order = sc.presets || Object.keys(scene.presets)
  const steps = order.map((pid) => {
    const p = scene.presets[pid]
    if (!p) throw new Error(`scienced.presets: no preset '${pid}'`)
    const t = p.text || {}
    let camera = p.camera
    if (!camera && p.dist != null) { const { eye, look } = camPoint(poseOf(p), 1); camera = { position: eye, target: look, fov: STEP_FOV } }
    return {
      id: pid,
      title: t.title ?? `TODO: ${p.note.split(/[:(;]/)[0].trim().slice(0, 100)}`,
      body: t.body ?? `TODO: the text for this view (preset \`${pid}\` of ${scene.id}@${scene.version}).`,
      ...(camera ? { camera } : {}),
      show: t.show ?? [], play: t.play ?? [],
      labels: (t.labels ?? []).map((l) => ({ part: l.part, text: l.text })),
      facts: t.facts ?? [],
    }
  })
  return {
    draft: 1, title: sc.title || `TODO: ${scene.title}`.slice(0, 120), summary: sc.summary || `TODO: ${scene.title}`.slice(0, 500).padEnd(10, '.'),
    scene: { ground: sc.ground, parts, motions: R.motions || [] },
    steps, sources: sc.sources,
  }
}

// The draft as JSON, as make_draft.py's json.dump(indent=1) writes it where JSON can say the same: one space an
// indent, every character past ASCII as \uXXXX (Python's ensure_ascii), and −0 as -0.0 (JSON.stringify writes 0, and
// a −0 in a part's place is a −0 in the model's bytes). A number is written as JavaScript writes it: 2, where Python
// wrote 2.0 for a float.
export function draftText(draft) {
  const NEG0 = '\u0000-0\u0000'
  return JSON.stringify(draft, (_, v) => (Object.is(v, -0) ? NEG0 : v), 1).replaceAll(JSON.stringify(NEG0), '-0.0')
    .replace(/[\u007f-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)
}

// The whole draft compiled: { draft, text, glb, explainer (Scienced's explainer.json, its bytes), manifest, scene, sc }
export function buildDraft(unitDir) {
  const res = compileScene(unitDir)
  const { scene } = res
  const sc = sciencedOf(scene)
  if (sc.compile !== 'draft') throw new Error(`${scene.id}: not a whole draft (scienced.compile: draft)`)
  const R = resolve(scene)
  const draft = wholeDraft(R, scene)
  const text = draftText(draft)
  const { glb, explainer } = compileDraft(draft, { text, what: `the draft of ${scene.id}` })
  const manifest = JSON.parse(explainer.toString('utf8'))
  const problems = sciencedLimits({ bytes: glb.length, toggles: manifest.scene?.toggle || [], steps: manifest.steps.map((x) => ({ ...x, labels: x.labels || [], facts: x.facts || [], show: x.show || [], play: x.play || [] })) })
  if (problems.length) throw new Error(`${scene.id}: ${problems.join('; ')}`)
  return { mode: 'draft', draft, text, glb, bytes: glb, explainer, manifest, scene, sc, visual: res.visual, json: readGlb(glb).json }
}

// A kind-scienced unit's bake (visual.json bake.cmd): draft.json, explainer.json and scene.glb into outDir.
export function writeDraftBuild(unitDir, outDir) {
  const b = buildDraft(unitDir)
  mkdirSync(outDir, { recursive: true })
  writeFileSync(join(outDir, 'draft.json'), b.text)
  writeFileSync(join(outDir, 'explainer.json'), b.explainer)
  writeFileSync(join(outDir, 'scene.glb'), b.glb)
  return b
}

// ---- steps ----------------------------------------------------------------------------------------------

// The parts a state shows at bus value k (steps.js: the state with the largest key ≤ k; a part's own `show` narrows).
function visibleAt(R, k) {
  let at = null
  for (const key of Object.keys(R.steps).map(Number).sort((a, b) => a - b)) if (key <= k) at = key
  if (at == null) return { at, ids: [] }
  const st = R.steps[at]
  return { at, ids: R.parts.filter((p) => (!Array.isArray(p.show) || p.show.includes(at)) && (st.show === 'all' || (Array.isArray(st.show) && st.show.includes(p.id)))).map((p) => p.id) }
}

// A preset's pose: its own, or its path's last key over it (Scienced eases 1.4 s between steps; it has no paths).
function poseOf(p) {
  const last = Array.isArray(p.path) && p.path.length ? p.path.at(-1)[1] : {}
  return { at: last.at ?? p.at ?? [0, 0, 0], dist: last.dist ?? p.dist ?? 10, yaw: last.yaw ?? p.yaw ?? 0, pitch: last.pitch ?? p.pitch ?? 0 }
}

// ---- limits ---------------------------------------------------------------------------------------------

export function sciencedLimits({ bytes = 0, toggles = [], steps = [], names = [] }) {
  const p = []
  if (toggles.length > LIMITS.toggles) p.push(`${toggles.length} toggled nodes: Scienced takes at most ${LIMITS.toggles} (fewer parts, or parts under one)`)
  if (steps.length > LIMITS.steps) p.push(`${steps.length} steps: Scienced takes at most ${LIMITS.steps}`)
  for (const n of names) if (!NODE.test(n)) p.push(`node name '${n}' is not ${NODE} (a shorter unit or part id)`)
  for (const s of steps) {
    if (s.labels.length > LIMITS.labels) p.push(`step ${s.id}: ${s.labels.length} labels, at most ${LIMITS.labels}`)
    if (s.facts.length > LIMITS.facts) p.push(`step ${s.id}: ${s.facts.length} facts, at most ${LIMITS.facts}`)
    if (s.show.length > LIMITS.show) p.push(`step ${s.id}: shows ${s.show.length} nodes, at most ${LIMITS.show}`)
    if (s.play.length > LIMITS.play) p.push(`step ${s.id}: plays ${s.play.length} clips, at most ${LIMITS.play}`)
    if (s.title.length > LIMITS.title) p.push(`step ${s.id}: a title of ${s.title.length} characters, at most ${LIMITS.title}`)
    if (s.body.length > LIMITS.body) p.push(`step ${s.id}: a body of ${s.body.length} characters, at most ${LIMITS.body}`)
    for (const l of s.labels) if (!l.text || l.text.length > LIMITS.label) p.push(`step ${s.id}: label '${l.text}' is not 1 to ${LIMITS.label} characters`)
  }
  if (bytes > LIMITS.bytes) p.push(`the model is ${(bytes / 1024 / 1024).toFixed(2)} MB: Scienced takes at most ${LIMITS.bytes / 1024 / 1024} MB (--max-grains, fewer grains)`)
  return p
}

// The Scienced limits as a gate's budget check, for a spec that targets Scienced only (checks/gate.mjs): the model is
// built (a whole draft by Scienced's compiler; else the merged route) and held to Scienced's limits (the build refuses
// what Scienced would) and to the spec's own budget (parts, motions, triangles, bytes; for the merged route, bytes).
// Skipped, with the reason, where the pinned Scienced checkout is not.
//   → { status: pass | fail | skipped, summary, details }
export async function sciencedBudget(unitDir, budget = {}) {
  try { sciencedCheckout() } catch (e) { return { status: 'skipped', summary: `the model is not built: ${e.message}` } }
  let b
  try { b = await buildSpec(unitDir) } catch (e) { return { status: 'fail', summary: `the build stopped: ${String(e.message || e).split('\n')[0]}` } }
  const triangles = trianglesOf(b.json)
  const used = b.mode === 'draft'
    ? { parts: b.draft.scene.parts.length, motions: b.draft.scene.motions.length, triangles, bytes: b.glb.length, steps: b.manifest.steps.length, toggles: b.manifest.scene?.toggle?.length ?? 0 }
    : { triangles, bytes: b.bytes.length, steps: b.steps.length, toggles: b.toggles.length }
  const problems = []
  for (const k of ['parts', 'motions', 'triangles', 'bytes']) if (budget[k] != null && used[k] != null && used[k] > budget[k]) problems.push(`${k}: ${used[k]}, over budget.${k} ${budget[k]}`)
  const said = Object.entries(used).map(([k, v]) => `${v} ${k}${budget[k] != null ? ` (budget ${budget[k]})` : ''}`).join(', ')
  return { status: problems.length ? 'fail' : 'pass', summary: problems.length ? problems.join('; ') : `within Scienced's limits and the budget: ${said}`, details: { route: b.mode === 'draft' ? 'draft' : 'merged', used, budget, problems } }
}
// the triangles the model draws: every node's mesh, its primitives' indices (or vertices) / 3
function trianglesOf(json) {
  let t = 0
  for (const n of json.nodes || []) if (n.mesh != null) for (const p of json.meshes[n.mesh].primitives) if ((p.mode ?? 4) === 4) t += json.accessors[p.indices ?? p.attributes.POSITION].count / 3
  return t
}

// ---- the model ------------------------------------------------------------------------------------------

export async function buildSpec(unitDir, { route = 'points', theme = 'dark', maxGrains = Infinity, mobileGrains = 120000, seed = 7, presets: only } = {}) {
  const res = compileScene(unitDir)
  const { scene } = res
  if (!scene.targets.includes('scienced')) throw new Error(`${scene.id}: targets ${scene.targets.join(', ')}; the Scienced export is for a spec that names scienced in its targets (and so keeps Scienced's limits)`)
  const sc = sciencedOf(scene), unit = sc.unit, U = prefix(scene.id), dark = theme !== 'light'
  if (sc.compile === 'draft') return buildDraft(unitDir)
  const R = resolve(scene)
  const parts = res.grains[0]
  const problems = []

  // the swing: one pivot, a clip per (deg, period)
  const swings = Object.entries(R.steps).filter(([, s]) => s.swing && Number(s.swing.deg)).map(([k, s]) => {
    const pv = s.swing.pivot, pivot = Array.isArray(pv) ? pv : typeof pv === 'string' ? R.anchors[pv] : null
    return { key: Number(k), deg: Number(s.swing.deg), period: Number(s.swing.period) || 96, ease: Number(s.swing.ease) || 12, pivot: pivot || [0, 0, 0] }
  })
  if (new Set(swings.map((s) => s.pivot.join())).size > 1) problems.push('steps: the states swing about different pivots; the Scienced export turns the scene about one')
  const clipOf = new Map()
  for (const s of swings) { const same = swings.find((x) => x.deg === s.deg && x.period === s.period); clipOf.set(s.key, `swing_${same.key}`) }

  const g = new Gltf(`slidev-addon-visuals, the Scienced target of ${scene.id}@${scene.version} (lib/engine/targets/scienced.mjs)`)
  g.node({ name: U, extras: dark ? { visual: `${scene.id}@${scene.version}`, stageBackground: BACKGROUND, fog: false, toneMapping: 'aces', exposure: 1.05 } : { visual: `${scene.id}@${scene.version}` } })
  let body = U
  if (swings.length) {
    const pv = swings[0].pivot.map((x) => x * unit)
    g.node({ name: `${U}_swing`, parent: U, t: pv })
    g.node({ name: `${U}_body`, parent: `${U}_swing`, t: pv.map((x) => -x) })
    body = `${U}_body`
  }

  // the grains, encoded as the data-route export encodes a visual's, then merged here whole
  let grain = { stats: { points: 0, groups: [] }, toggles: [] }
  const made = grainsMade(parts, unit, U)
  if (made.groups.length) {
    grain = await encodeScene({ id: `${U}_grains`, version: scene.version, presets: {} }, { made, meshopt: false, presets: [], route, theme, maxGrains, mobileGrains, seed })
    const { json, bin } = readGlb(grain.bytes)
    json.nodes[json.scenes[0].nodes[0]].extras = { castShadow: false }   // the stage's look is on the model's root
    g.merge(writeGlb(json, bin), { parent: body, allowRequired: ['KHR_mesh_quantization'] })
  }

  // the solid parts, compiled by Scienced, merged under the same body
  const draft = draftOf(R, { unit, ground: sc.ground })
  if (draft) g.merge(compileDraft(draft).glb, { parent: body, rename: (n) => (/^label_/.test(n) ? n : `${U}_${n}`) })

  // the anchors, for labels
  for (const [a, p] of Object.entries(R.anchors)) {
    const name = `label_${a}`
    if (!NODE.test(name)) { problems.push(`anchors.${a}: the node name '${name}' is not ${NODE}`); continue }
    g.node({ name, parent: body, t: p.map((x) => r6(x * unit)) })
  }

  // the steps: a preset each
  const presetIds = (sc.presets || Object.keys(scene.presets)).filter((p) => !only || only.includes(p))
  for (const pid of presetIds) if (!scene.presets[pid]) problems.push(`scienced.presets: no preset '${pid}'`)
  if (!presetIds.length) problems.push('no preset becomes a step (scienced.presets, --presets)')
  if (problems.length) throw new Error(`${scene.id}: ${problems.join('; ')}`)
  const nodeOf = new Map(R.parts.map((p) => [p.id, `${U}_${p.id}`]))
  const toggles = R.parts.map((p) => p.id).filter((id) => g.has(nodeOf.get(id))).map((id) => nodeOf.get(id))
  const stepId = stepIds()
  const steps = presetIds.map((pid) => {
    const p = scene.presets[pid], text = p.text || {}
    const { eye, look } = camPoint(poseOf(p), 1 / unit)
    const nid = pid.replace(/[^A-Za-z0-9_-]/g, '_')
    g.node({ name: `cam_${nid}`, t: eye }); g.node({ name: `look_${nid}`, t: look })
    const k = p.steps?.[scene.name] ?? scene.defaultStep
    const { at, ids } = visibleAt(R, k)
    const labels = (text.labels ?? scene.labels ?? []).map((l) => {
      if (!(l.anchor in R.anchors)) problems.push(`presets.${pid}: a label on '${l.anchor}', which is no anchor`)
      return { anchor: `label_${l.anchor}`, text: l.text }
    })
    return {
      preset: pid, bus: k, state: at,
      step: {
        id: stepId(pid),
        title: text.title ?? `TODO: ${p.note ? p.note.split(/[:(;]/)[0].trim().slice(0, 100) : pid}`,
        body: text.body ?? `TODO: the text for this view (preset \`${pid}\` of ${scene.id}@${scene.version}).`,
        camera: { position: `cam_${nid}`, target: `look_${nid}`, fov: STEP_FOV },
        show: ids.map((id) => nodeOf.get(id)).filter((n) => toggles.includes(n)),
        play: clipOf.has(at) ? [clipOf.get(at)] : [],
        labels, facts: text.facts ?? [],
      },
    }
  })

  // the swing as clips: ±deg about the vertical, one period, from rest (sin 0)
  for (const name of [...new Set(clipOf.values())]) {
    const s = swings.find((x) => `swing_${x.key}` === name), N = 48, times = [], values = []
    for (let i = 0; i <= N; i++) { const t = s.period * i / N, a = s.deg * D2R * Math.sin(2 * Math.PI * i / N); times.push(r6(t)); values.push(0, r6(Math.sin(a / 2)), 0, r6(Math.cos(a / 2))) }
    g.clip(name, [{ node: `${U}_swing`, path: 'rotation', times, values }])
  }

  const out = await g.toGlb({ MeshoptEncoder })
  const names = out.json.nodes.map((n) => n.name)
  problems.push(...sciencedLimits({ bytes: out.glb.length, toggles, steps: steps.map((s) => s.step), names }))
  if (problems.length) throw new Error(`${scene.id}: ${problems.join('; ')}`)

  // what the viewer cannot draw, and how it is exported instead
  const motions = []
  for (const p of R.parts) {
    const m = p.params.motion
    if (m && m !== 'still') for (const kind of Object.keys(m)) motions.push({ part: p.id, motion: kind, exported: 'at rest: each grain where it stands at t = 0 (the stage moves grains in its shader; a glTF clip moves nodes, not grains)' })
    if (p.reveal) motions.push({ part: p.id, motion: 'rise', exported: 'at rest: the tiles landed and every tower at its height, each grain at its own alpha; the order, the key light, the edge gain and a tile\'s light are the stage\'s shader and are left out' })
  }
  for (const s of swings) motions.push({ step: s.key, motion: 'swing', exported: `clip ${clipOf.get(s.key)}: ±${s.deg}° about the vertical through [${s.pivot.map((x) => r6(x)).join(', ')}] once in ${s.period} s, from rest; the stage's ease-in (${s.ease} s) and its settle are left out` })
  for (const [k, s] of Object.entries(R.steps)) {
    if (s.timeline?.length) motions.push({ step: Number(k), motion: 'timeline', exported: 'not exported: the parts show whole on arrival' })
    if (s.snap) motions.push({ step: Number(k), motion: 'snap', exported: 'not exported: Scienced shows and hides a step\'s nodes at once' })
  }
  motions.push({ motion: 'fade', exported: 'not exported: Scienced shows and hides a step\'s nodes at once, and eases its camera 1.4 s between steps' })
  for (const pid of presetIds) if (Array.isArray(scene.presets[pid].path) && scene.presets[pid].path.length > 1) motions.push({ preset: pid, motion: 'path', exported: 'its last key (Scienced has no camera paths)' })

  return {
    bytes: out.glb, json: out.json, spend: out.spend, scene, sc, unit, draft, motions, toggles,
    steps: steps.map((s) => s.step), stepPresets: steps.map(({ preset, bus, state, step }) => ({ id: step.id, preset, bus, state })),
    stats: { points: grain.stats.points, groups: grain.stats.groups }, extensions: out.json.extensionsUsed || [],
  }
}

// ---- the folder ---------------------------------------------------------------------------------------------

export async function exportSpec(unitDir, opts = {}) {
  const { out, route = 'points', theme = 'dark', ffmpeg = 'ffmpeg' } = opts
  if (!out) throw new Error('exportSpec: no out folder')
  const built = await buildSpec(unitDir, opts)
  const { scene, sc } = built
  const slug = opts.slug || sc.slug || scene.id
  const dir = join(out, slug)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(join(dir, 'fallback'), { recursive: true })
  if (built.mode === 'draft') return exportDraft(unitDir, built, { dir, ffmpeg })
  writeFileSync(join(dir, 'scene.glb'), built.bytes)
  if (built.draft) writeFileSync(join(dir, `${scene.id}.draft.json`), JSON.stringify(built.draft, null, 2) + '\n')
  const steps = built.steps.slice()
  steps.push({
    id: 'credits', title: 'Credits', body: [sc.credits || scene.credit, scene.licence, `Made with slidev-addon-visuals ${scene.id}@${scene.version}.`].filter(Boolean).join('\n\n'),
    camera: steps[0].camera, show: steps[0].show, play: [], labels: [], facts: [],
  })
  const manifest = {
    format: 1,
    title: sc.title || `TODO: ${scene.title}`.slice(0, 120),
    summary: sc.summary || `TODO: ${scene.title}`.slice(0, 500).padEnd(10, '.'),
    shareStep: steps[0].id,
    scene: { model: './scene.glb', toggle: built.toggles },
    steps,
    sources: sc.sources.slice(0, 20),
  }
  writeFileSync(join(dir, 'explainer.json'), JSON.stringify(manifest, null, 2) + '\n')
  const contract = {
    file: 'scene.glb', units: 'metres', unit: `${built.unit} m an object unit (scene.yaml scienced.unit; not life size unless the spec's frame is in metres)`, upAxis: '+Y (glTF)',
    camera: { verticalFovDeg: FOV, stepFovDeg: STEP_FOV, aspect: '16:9 (the stage\'s framing; Scienced keeps a 16:10 frame\'s vertical fov, 54.8° keeps the width)', note: 'Each step has cam_<preset> (camera position) and look_<preset> (target point) empties, at the root (outside the swing).' },
    stats: { bytes: built.bytes.length, sha256: sha(built.bytes), points: built.stats.points, groups: built.stats.groups, nodes: built.json.nodes.length, clips: (built.json.animations || []).map((a) => a.name), spendKB: Object.fromEntries(Object.entries(built.spend).map(([k, v]) => [k, Math.round(v / 102.4) / 10])), route, theme, extensions: built.extensions, required: built.json.extensionsRequired || [] },
    hints: {
      grains: 'node extras.grains { size (m), sizeUnit "m", maxSize (px at 900 high), blend, alphaScale (brightness = COLOR_0.a × alphaScale), near [m0, m1], twinkle, cover, lod, mobile }: docs/visuals/scienced-export.md; Scienced\'s grains hook draws them',
      stageBackground: 'root extras (dark theme): the colour the talks draw the grains on; fog: false; toneMapping "aces", exposure 1.05',
      labels: 'label_<anchor> empties at the spec\'s anchors (they turn with the swing), and label_<unit>_<part> at each grain part\'s centre',
      solids: built.draft ? `the solid parts: ${scene.id}.draft.json, compiled by Scienced's own compiler at the pinned checkout and merged under <unit>_body` : 'none',
    },
    toggleNodes: built.toggles,
    steps: built.stepPresets.map((s, k) => ({ ...s, cam: steps[k].camera.position, look: steps[k].camera.target, show: steps[k].show, play: steps[k].play })),
    motions: built.motions,
    source: { visual: scene.id, version: scene.version, spec: 'scene.yaml', specSha256: scene.source, inputs: Object.entries(scene.inputs || {}).filter(([, i]) => i.path).map(([k, i]) => ({ name: k, path: i.path, sha256: i.sha256, licence: i.licence })) },
  }
  writeFileSync(join(dir, 'scene-contract.json'), JSON.stringify(contract, null, 2) + '\n')
  // the stills, from the goldens (the stage's render on the GPU): share.jpg (1200x630) and fallback/<preset>.jpg
  const golden = join(unitDir, 'golden')
  for (const [k, s] of built.stepPresets.entries()) {
    const png = join(golden, `${s.preset}.png`)
    if (!existsSync(png)) continue
    jpeg(ffmpeg, png, join(dir, 'fallback', `${s.preset}.jpg`), null)
    if (k === 0) jpeg(ffmpeg, png, join(dir, 'share.jpg'), 'crop=iw:iw*630/1200,scale=1200:630')
  }
  return { dir, manifest, contract, scene: built }
}

// A whole draft's folder: Scienced's explainer.json and scene.glb as its compiler wrote them, the draft beside them,
// the contract (the build's files and their sha256, against the unit's pins), and the stills from the goldens.
function exportDraft(unitDir, built, { dir, ffmpeg }) {
  const { scene, manifest } = built
  const files = { 'scene.glb': built.glb, 'explainer.json': built.explainer, [`${scene.id}.draft.json`]: Buffer.from(built.text) }
  for (const [f, b] of Object.entries(files)) writeFileSync(join(dir, f), b)
  // the unit's pins (visual.build.outputs) by the bake's names: draft.json, explainer.json, scene.glb
  const outputs = built.visual?.bake?.outputs || {}
  const pins = built.visual?.build?.outputs || {}
  const pinOf = (bakeName) => { const name = outputs[bakeName]?.replace('{version}', scene.version); return name ? { name, ...(pins[name] || {}) } : null }
  const build = Object.fromEntries([['scene.glb', built.glb, 'scene.glb'], ['explainer.json', built.explainer, 'explainer.json'], [`${scene.id}.draft.json`, Buffer.from(built.text), 'draft.json']].map(([f, b, bakeName]) => {
    const pin = pinOf(bakeName)
    return [f, { bytes: b.length, sha256: sha(b), pinned: pin?.sha256 ? { name: pin.name, sha256: pin.sha256, same: pin.sha256 === sha(b) } : null }]
  }))
  const contract = {
    file: 'scene.glb', route: 'draft', units: 'metres (a Scienced draft)', upAxis: '+Y (glTF)',
    build, stats: { bytes: built.glb.length, sha256: sha(built.glb), nodes: built.json.nodes.length, clips: (built.json.animations || []).map((a) => a.name), parts: built.draft.scene.parts.length, motions: built.draft.scene.motions.length, steps: manifest.steps.length, toggles: manifest.scene?.toggle?.length ?? 0 },
    hints: { draft: `${scene.id}.draft.json is the whole explainer as one Scienced draft; Scienced's compiler (the pinned checkout) wrote explainer.json and scene.glb from it, and nothing was added to either` },
    source: { visual: scene.id, version: scene.version, spec: 'scene.yaml', specSha256: scene.source },
  }
  writeFileSync(join(dir, 'scene-contract.json'), JSON.stringify(contract, null, 2) + '\n')
  const golden = join(unitDir, 'golden')
  for (const [k, s] of manifest.steps.entries()) {
    const png = join(golden, `${s.id}.png`)
    if (!existsSync(png)) continue
    jpeg(ffmpeg, png, join(dir, 'fallback', `${s.id}.jpg`), null)
    if (k === 0) jpeg(ffmpeg, png, join(dir, 'share.jpg'), 'crop=iw:iw*630/1200,scale=1200:630')
  }
  return { dir, manifest, contract, scene: built }
}

// ---- the pin ------------------------------------------------------------------------------------------------

// The export's pin goes into scene.yaml (scienced.sha256), and the unit is compiled again, so visual.json's
// export.scienced carries it as a data-route visual's does. The model does not depend on it. The file is edited by
// line (a YAML library would reflow every flow list and move the comments): the key's line under `  sha256:` in the
// top-level `scienced:` block is replaced or added; the block and its `sha256:` are added when missing.
export function pinSpec(unitDir, key, sha256) {
  if (!/^(points|instanced)-(dark|light)$/.test(key) || !/^[0-9a-f]{64}$/.test(sha256)) throw new Error(`pinSpec: '${key}' ${sha256}`)
  const f = join(unitDir, 'scene.yaml')
  const lines = readFileSync(f, 'utf8').split('\n')
  const top = (l) => /^[A-Za-z]/.test(l)
  if (!lines.some((l) => /^spec:/.test(l))) throw new Error(`${f}: not a block-style YAML file (one top-level key a line): pin by hand under scienced.sha256`)
  let a = lines.findIndex((l) => /^scienced:\s*(#.*)?$/.test(l))
  if (a < 0) {
    if (lines.some((l) => /^scienced:/.test(l))) throw new Error(`${f}: write scienced: as a block (one key a line) to pin into it`)
    while (lines.length && lines.at(-1) === '') lines.pop()
    lines.push('', 'scienced:', '')
    a = lines.length - 2
  }
  let b = a + 1; while (b < lines.length && !top(lines[b])) b++
  while (b > a + 1 && lines[b - 1].trim() === '') b--   // the block ends at its last line, not at the blank lines after it
  let s = lines.slice(a + 1, b).findIndex((l) => /^ {2}sha256:\s*(#.*)?$/.test(l))
  if (s < 0) {
    if (lines.slice(a + 1, b).some((l) => /^ {2}sha256:/.test(l))) throw new Error(`${f}: write scienced.sha256 as a block to pin into it`)
    lines.splice(b, 0, '  sha256:'); s = b; b++
  } else s += a + 1
  let e = s + 1; while (e < b && /^ {4}/.test(lines[e])) e++
  const at = lines.slice(s + 1, e).findIndex((l) => l.trim().startsWith(`${key}:`))
  const line = `    ${key}: ${sha256}`
  if (at >= 0) lines[s + 1 + at] = line; else lines.splice(e, 0, line)
  writeFileSync(f, lines.join('\n'))
  writeCompiled(unitDir, compileScene(unitDir))
}

// `node lib/engine/targets/scienced.mjs <unitDir> <outDir>`: a whole draft's build (a kind-scienced unit's bake.cmd)
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [unitDir, outDir] = process.argv.slice(2)
  if (!unitDir || !outDir) { process.stderr.write('usage: node lib/engine/targets/scienced.mjs <unitDir> <outDir>\n'); process.exit(2) }
  try {
    const b = writeDraftBuild(unitDir, outDir)
    process.stdout.write(`${b.scene.id}@${b.scene.version}: ${b.draft.scene.parts.length} parts, ${b.draft.scene.motions.length} motions, ${b.draft.steps.length} steps → draft.json, explainer.json, scene.glb (${b.glb.length} B)\n`)
  } catch (e) { process.stderr.write(`${e.message}\n`); process.exit(1) }
}
